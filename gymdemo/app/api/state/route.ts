/**
 * The signed-in user's whole AppState.
 *
 * GET returns the stored blob plus its revision; PUT writes a new one. This is
 * the server side of the PersistenceAdapter contract, so the shape it speaks
 * is exactly the shape lib/storage.ts already speaks.
 */

import { sql, accountsEnabled } from "@/lib/db";
import { readSession } from "@/lib/auth";
import type { AppState } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Guards against a runaway client posting something enormous. */
const MAX_BYTES = 4 * 1024 * 1024;

export async function GET() {
  if (!accountsEnabled) return Response.json({ error: "No accounts here." }, { status: 503 });

  const session = await readSession();
  if (!session) return Response.json({ error: "Not signed in." }, { status: 401 });

  const rows = await sql<{ state: AppState; revision: string }[]>`
    SELECT state, revision FROM user_state WHERE user_id = ${session.userId}`;

  if (rows.length === 0) return Response.json({ state: null, revision: 0 });
  return Response.json({ state: rows[0].state, revision: Number(rows[0].revision) });
}

export async function PUT(req: Request) {
  if (!accountsEnabled) return Response.json({ error: "No accounts here." }, { status: 503 });

  const session = await readSession();
  if (!session) return Response.json({ error: "Not signed in." }, { status: 401 });

  const raw = await req.text();
  if (raw.length > MAX_BYTES) {
    return Response.json({ error: "That is too much data to store." }, { status: 413 });
  }

  let body: { state?: AppState; revision?: number };
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Expected JSON." }, { status: 400 });
  }

  const state = body.state;
  if (!state || typeof state !== "object" || typeof state.version !== "number") {
    return Response.json({ error: "That does not look like app state." }, { status: 400 });
  }

  /**
   * Optimistic concurrency. The client sends the revision it last read; if the
   * stored revision has moved on, another device wrote in between and this
   * write would silently discard it.
   *
   * The client's debounced save makes this reachable in ordinary use — phone
   * and laptop open at once is not an edge case for a gym app.
   */
  const expected = Number(body.revision ?? 0);

  const written = await sql<{ revision: string }[]>`
    INSERT INTO user_state (user_id, version, state, revision, updated_at)
    VALUES (${session.userId}, ${state.version}, ${sql.json(state as never)}, 1, now())
    ON CONFLICT (user_id) DO UPDATE
      SET state = EXCLUDED.state,
          version = EXCLUDED.version,
          revision = user_state.revision + 1,
          updated_at = now()
      WHERE user_state.revision = ${expected}
    RETURNING revision`;

  if (written.length === 0) {
    const current = await sql<{ state: AppState; revision: string }[]>`
      SELECT state, revision FROM user_state WHERE user_id = ${session.userId}`;
    return Response.json(
      {
        error: "conflict",
        state: current[0]?.state ?? null,
        revision: Number(current[0]?.revision ?? 0),
      },
      { status: 409 },
    );
  }

  return Response.json({ ok: true, revision: Number(written[0].revision) });
}

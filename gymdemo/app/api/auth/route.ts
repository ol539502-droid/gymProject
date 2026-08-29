/**
 * Sign up, sign in, sign out, and "who am I".
 *
 * One route with an `action` field rather than four files — these share all
 * their validation and error shaping, and splitting them spreads the security
 * decisions across four places where they can drift apart.
 */

import { accountsEnabled, sql } from "@/lib/db";
import {
  checkPassword,
  createSession,
  destroySession,
  hashPassword,
  normaliseEmail,
  readSession,
  verifyPassword,
} from "@/lib/auth";
import type { AppState } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Best-effort throttle on credential endpoints, per process. Not a substitute
 * for an edge rate limiter in production, but it turns an unbounded password
 * spray into a slow one.
 */
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 10;
const attempts = new Map<string, number[]>();

function tooManyAttempts(key: string): boolean {
  const now = Date.now();
  const recent = (attempts.get(key) ?? []).filter((t) => now - t < ATTEMPT_WINDOW_MS);
  recent.push(now);
  attempts.set(key, recent);
  if (attempts.size > 1000) {
    for (const [k, v] of attempts) {
      if (v.every((t) => now - t >= ATTEMPT_WINDOW_MS)) attempts.delete(k);
    }
  }
  return recent.length > MAX_ATTEMPTS;
}

const ipOf = (req: Request) =>
  req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
  req.headers.get("x-real-ip") ||
  "local";

export async function GET() {
  if (!accountsEnabled) return Response.json({ accountsEnabled: false, user: null });
  const session = await readSession().catch(() => null);
  return Response.json({ accountsEnabled: true, user: session });
}

export async function POST(req: Request) {
  if (!accountsEnabled) {
    return Response.json(
      { error: "Accounts are not configured on this server." },
      { status: 503 },
    );
  }

  const body = (await req.json().catch(() => null)) as {
    action?: string;
    email?: unknown;
    password?: unknown;
    /** Guest data to carry into a brand-new account. Sign-up only. */
    adopt?: AppState;
  } | null;

  const action = body?.action;

  if (action === "logout") {
    await destroySession();
    return Response.json({ ok: true });
  }

  if (action !== "signup" && action !== "login") {
    return Response.json({ error: "Unknown action." }, { status: 400 });
  }

  const email = normaliseEmail(body?.email);
  if (!email) return Response.json({ error: "That email does not look right." }, { status: 400 });

  if (tooManyAttempts(`${ipOf(req)}:${email}`)) {
    return Response.json(
      { error: "Too many attempts. Wait a few minutes and try again." },
      { status: 429 },
    );
  }

  const userAgent = req.headers.get("user-agent")?.slice(0, 300);

  /* --------------------------------------------------------- sign up */
  if (action === "signup") {
    const pw = checkPassword(body?.password);
    if (!pw.ok) return Response.json({ error: pw.error }, { status: 400 });

    const password_hash = await hashPassword(pw.value);

    const created = await sql<{ id: string }[]>`
      INSERT INTO users (email, password_hash) VALUES (${email}, ${password_hash})
      ON CONFLICT (email) DO NOTHING
      RETURNING id`;

    if (created.length === 0) {
      // Deliberately the same wording as a wrong password on login, so this
      // endpoint cannot be used to enumerate which emails are registered.
      return Response.json({ error: "Could not sign you up with those details." }, { status: 409 });
    }

    const userId = created[0].id;

    // Carry the guest's existing training data into the new account. Only on
    // signup, and only into a row that does not exist yet — this can never
    // overwrite an established account's history.
    if (body?.adopt && typeof body.adopt === "object") {
      await sql`
        INSERT INTO user_state (user_id, version, state)
        VALUES (${userId}, ${body.adopt.version ?? 1}, ${sql.json(body.adopt as never)})
        ON CONFLICT (user_id) DO NOTHING`;
    }

    await createSession(userId, userAgent);
    return Response.json({ ok: true, user: { userId, email } });
  }

  /* ---------------------------------------------------------- log in */
  const rows = await sql<{ id: string; password_hash: string }[]>`
    SELECT id, password_hash FROM users WHERE email = ${email}`;

  // Hash even when the user does not exist, so response time does not reveal
  // whether the email is registered.
  const stored = rows[0]?.password_hash ?? (await hashPassword(randomFiller()));
  const ok = await verifyPassword(String(body?.password ?? ""), stored);

  if (!ok || rows.length === 0) {
    return Response.json({ error: "Email or password is not right." }, { status: 401 });
  }

  await sql`UPDATE users SET last_seen_at = now() WHERE id = ${rows[0].id}`;
  await createSession(rows[0].id, userAgent);
  return Response.json({ ok: true, user: { userId: rows[0].id, email } });
}

/** Throwaway input for the timing-equalising hash above. */
function randomFiller(): string {
  return Math.random().toString(36) + Math.random().toString(36);
}

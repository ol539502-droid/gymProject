/**
 * Coach knowledge fallback.
 *
 * The browser never sees the API key: the client posts a question here, this
 * route calls the provider, and only prose plus citations come back.
 *
 * This route is reached *only* when lib/assistant.ts matched nothing — see the
 * assistant page. Everything about the user's own training is answered locally
 * from their logged data and never leaves the device.
 *
 * The medical check runs again here even though the client already ran it.
 * That is not redundancy for its own sake: the provider accepts no system
 * prompt and will name a probable injury if asked, so the rule has to hold at
 * the network boundary regardless of what the caller did.
 */

import { isMedical, MEDICAL_REFERRAL } from "@/lib/assistant";
import { KnowledgeError, provider, TIMEOUT_MS } from "@/lib/knowledge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Long enough for a real question, short enough to bound cost and abuse. */
const MAX_QUESTION = 400;

/**
 * Best-effort throttle, per process. A serverless deployment runs several
 * instances and each keeps its own map, so this is a speed bump against a
 * runaway client rather than real abuse protection — put a proper limiter in
 * front of the deployment if this ever faces the open internet.
 */
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 20;
const hits = new Map<string, number[]>();

function rateLimited(ip: string, now: number): boolean {
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);

  // Keep the map from growing without bound on a long-lived server.
  if (hits.size > 500) {
    for (const [k, v] of hits) {
      if (v.every((t) => now - t >= WINDOW_MS)) hits.delete(k);
    }
  }
  return recent.length > MAX_PER_WINDOW;
}

function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  return fwd?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Expected a JSON body." }, { status: 400 });
  }

  const question =
    typeof body === "object" && body !== null && "question" in body
      ? String((body as { question: unknown }).question ?? "").trim()
      : "";

  if (!question) {
    return Response.json({ error: "Ask a question first." }, { status: 400 });
  }
  if (question.length > MAX_QUESTION) {
    return Response.json(
      { error: `Keep it under ${MAX_QUESTION} characters so I can answer well.` },
      { status: 400 },
    );
  }

  // Safety gate, before anything leaves the server.
  if (isMedical(question)) {
    return Response.json({ text: MEDICAL_REFERRAL, citations: [], refused: "medical" });
  }

  if (!provider.isConfigured()) {
    return Response.json(
      { error: "Web answers are not configured on this server.", kind: "unconfigured" },
      { status: 503 },
    );
  }

  if (rateLimited(clientIp(req), Date.now())) {
    return Response.json(
      { error: "That is a lot of questions at once. Give it a minute." },
      { status: 429 },
    );
  }

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const answer = await provider.answer(question, ctl.signal);
    return Response.json({ ...answer, source: provider.id });
  } catch (err) {
    const kind = err instanceof KnowledgeError ? err.kind : "upstream";
    // Upstream error bodies can echo the key back, so nothing from the
    // provider's response is forwarded — only our own classification.
    console.error(`[coach] ${kind}:`, err instanceof Error ? err.message : err);
    return Response.json(
      {
        error:
          kind === "timeout"
            ? "That took too long to look up. Try again, or ask me something about your own training."
            : "I could not reach the reference sources just now.",
        kind,
      },
      { status: 502 },
    );
  } finally {
    clearTimeout(timer);
  }
}

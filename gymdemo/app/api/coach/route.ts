/**
 * Coach knowledge fallback.
 *
 * The browser never sees the API key: the client posts a question here, this
 * route calls the provider, and only prose plus citations come back.
 *
 * Reached only when lib/assistant.ts matched nothing — see the assistant page.
 * Everything about the user's own training is answered locally from their
 * logged data and never leaves the device.
 *
 * Step order is deliberate. Shape is checked before identity because it is
 * free; safety runs before the gate so nobody is ever charged quota for a
 * referral, and no medical text reaches a provider that has no system prompt.
 */

import { isMedical, MEDICAL_REFERRAL } from "@/lib/assistant";
import { readSession } from "@/lib/auth";
import { gate } from "@/lib/gate";
import { guestId, guestSubject } from "@/lib/guest";
import { KnowledgeError, provider, TIMEOUT_MS } from "@/lib/knowledge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Long enough for a real question, short enough to bound cost and abuse. */
const MAX_QUESTION = 400;

export async function POST(req: Request) {
  /* ------------------------------------------------------- 1. shape */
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

  /* ------------------------------------------------------ 2. safety */
  // Before the gate on purpose: a referral is free, and this never reaches
  // the network.
  if (isMedical(question)) {
    return Response.json({ text: MEDICAL_REFERRAL, citations: [], refused: "medical" });
  }

  /* ---------------------------------------------------- 3. identity */
  const session = await readSession().catch(() => null);
  const subject = session
    ? session.userId
    : guestSubject((await guestId()).id);

  /* -------------------------------------------------------- 4. gate */
  const decision = await gate({
    subject,
    userId: session?.userId ?? null,
    capability: "knowledge.web",
    meter: "text",
  });

  if (!decision.ok) {
    return Response.json(
      { error: decision.error, tier: decision.tier, upgradeTo: decision.upgradeTo },
      { status: decision.status },
    );
  }

  /* --------------------------------------------------- 5. provider */
  if (!provider.isConfigured()) {
    await decision.refund();
    await decision.settle("refunded", "provider unconfigured");
    return Response.json(
      { error: "Web answers are not configured on this server.", kind: "unconfigured" },
      { status: 503 },
    );
  }

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const answer = await provider.answer(question, ctl.signal);
    await decision.settle("allowed");
    return Response.json({
      ...answer,
      source: provider.id,
      remaining: decision.remaining,
    });
  } catch (err) {
    const kind = err instanceof KnowledgeError ? err.kind : "upstream";

    // Charging for a failed call is the fastest route to a chargeback.
    await decision.refund();
    await decision.settle("refunded", kind);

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

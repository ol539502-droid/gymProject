/**
 * What the current visitor is entitled to, and how much they have left.
 *
 * For the UI only. The client uses this to decide what to *show* — which plan
 * is current, whether to offer an upgrade, how many questions remain. It is
 * never what decides whether a request is *allowed*: that is lib/gate.ts, on
 * the server, on every call. A client that lies to itself about its tier gets
 * a nicer-looking screen and exactly the same 403.
 */

import { readSession } from "@/lib/auth";
import { accountsEnabled } from "@/lib/db";
import { currentUsage, resolveTier } from "@/lib/gate";
import {
  ALL_CAPABILITIES,
  BILLING_ENABLED,
  POLICY,
  PREVIEW_GUEST_TEXT_LIMIT,
  limitFor,
} from "@/lib/entitlements";
import { guestId, guestSubject } from "@/lib/guest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = accountsEnabled ? await readSession().catch(() => null) : null;
  const subject = session ? session.userId : guestSubject((await guestId()).id);

  const tier = await resolveTier(session?.userId ?? null);
  const usage = await currentUsage(subject, tier);

  // Mirrors the gate's own reasoning so the number shown matches the number
  // enforced. If these two ever disagree, the gate is right.
  const textLimit = BILLING_ENABLED
    ? limitFor(tier, "text")
    : session
      ? null
      : PREVIEW_GUEST_TEXT_LIMIT;

  return Response.json({
    tier,
    label: POLICY[tier].label,
    signedIn: Boolean(session),
    billingEnabled: BILLING_ENABLED,
    /** The plan they are on. */
    capabilities: POLICY[tier].capabilities,
    /**
     * What is actually permitted right now. While billing is off the gate does
     * not enforce capabilities, so reporting the plan's list would understate
     * it and the panel would show locks on things that work.
     */
    effectiveCapabilities: BILLING_ENABLED ? POLICY[tier].capabilities : ALL_CAPABILITIES,
    text: {
      used: usage.text,
      limit: textLimit,
      remaining: textLimit === null ? null : Math.max(0, textLimit - usage.text),
    },
  });
}

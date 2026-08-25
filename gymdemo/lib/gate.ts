/**
 * The single checkpoint every metered request passes. Server-only.
 *
 * Order matters and is cheapest-first: each step is more expensive than the
 * one before it, so the common rejections cost the least. Identity and shape
 * are validated by the caller before this runs; safety runs before this too,
 * so a user is never charged quota for a referral.
 */

if (typeof window !== "undefined") {
  throw new Error("lib/gate.ts is server-only.");
}

import { sql, accountsEnabled } from "./db";
import {
  ACTIVE_STATUSES,
  BILLING_ENABLED,
  PREVIEW_GUEST_TEXT_LIMIT,
  can,
  limitFor,
  tierRequiredFor,
  windowStart,
  type Capability,
  type Meter,
  type Tier,
} from "./entitlements";

export interface GateAllowed {
  ok: true;
  tier: Tier;
  /** Remaining after this request, or null when unmetered. */
  remaining: number | null;
  /** Hand back the reservation. Call when the work fails. */
  refund: () => Promise<void>;
  /** Record the outcome once the work finishes. */
  settle: (outcome: "allowed" | "refunded", detail?: string) => Promise<void>;
}

export interface GateDenied {
  ok: false;
  status: 402 | 403 | 429;
  error: string;
  tier: Tier;
  /** The tier that would grant this, when the block is a capability gap. */
  upgradeTo?: Tier;
}

export type GateResult = GateAllowed | GateDenied;

/**
 * Burst control, per process.
 *
 * Deliberately not the quota — this stops a runaway client hammering the
 * endpoint in a loop, which the durable counter would happily record a
 * thousand times. Serverless runs several instances and each keeps its own
 * map, so this is a speed bump, not abuse protection; the blueprint puts a
 * Redis token bucket here once there is a Redis to put it in.
 */
const BURST_WINDOW_MS = 60_000;
const BURST_MAX = 15;
const burst = new Map<string, number[]>();

function burstExceeded(subject: string, now: number): boolean {
  const recent = (burst.get(subject) ?? []).filter((t) => now - t < BURST_WINDOW_MS);
  recent.push(now);
  burst.set(subject, recent);

  if (burst.size > 1000) {
    for (const [k, v] of burst) {
      if (v.every((t) => now - t >= BURST_WINDOW_MS)) burst.delete(k);
    }
  }
  return recent.length > BURST_MAX;
}

/**
 * Effective tier for a subject.
 *
 * Read from the database, never from a token claim or anything the client
 * sent — a claim is stale the moment a subscription changes, and a client is
 * never a source of truth about what it has paid for.
 */
export async function resolveTier(userId: string | null): Promise<Tier> {
  if (!userId || !accountsEnabled) return "free";

  const rows = await sql<{ tier: Tier; status: string }[]>`
    SELECT tier, status FROM subscriptions WHERE user_id = ${userId}`;

  const row = rows[0];
  if (!row || !ACTIVE_STATUSES.has(row.status)) return "free";
  return row.tier;
}

async function record(
  subject: string,
  capability: Capability,
  outcome: string,
  tier: Tier,
  detail?: string,
): Promise<void> {
  if (!accountsEnabled) return;
  // The ledger must never be the reason a request fails.
  await sql`
    INSERT INTO usage_events (subject, capability, outcome, tier, detail)
    VALUES (${subject}, ${capability}, ${outcome}, ${tier}, ${detail ?? null})
  `.catch(() => {});
}

export async function gate(opts: {
  subject: string;
  userId: string | null;
  capability: Capability;
  meter: Meter;
}): Promise<GateResult> {
  const { subject, userId, capability, meter } = opts;

  /* ---------------------------------------------------------- burst */
  if (burstExceeded(subject, Date.now())) {
    return { ok: false, status: 429, error: "Slow down for a moment.", tier: "free" };
  }

  const tier = await resolveTier(userId);

  /* ----------------------------------------------------- capability */
  /**
   * Enforced only once billing is real.
   *
   * Guests can use the coach's web fallback today, and phase 2 must not take
   * that away — the point of shipping the entitlement path before the paywall
   * is to exercise it, not to start restricting people who are not being
   * charged. Leaving this unconditional silently 403'd every guest, which is
   * exactly the regression this branch is meant to avoid.
   */
  if (BILLING_ENABLED && !can(tier, capability)) {
    const upgradeTo = tierRequiredFor(capability) ?? undefined;
    await record(subject, capability, "no_capability", tier);
    return {
      ok: false,
      status: 403,
      error: "Your plan does not include this yet.",
      tier,
      upgradeTo,
    };
  }

  /**
   * Without a database there is nowhere durable to count, so the burst limiter
   * above is the only control. That is the correct behaviour for a
   * browser-only deployment rather than a reason to fail the request.
   */
  const limit = BILLING_ENABLED
    ? limitFor(tier, meter)
    : meter === "text" && !userId
      ? PREVIEW_GUEST_TEXT_LIMIT
      : null;

  if (!accountsEnabled || limit === null) {
    return {
      ok: true,
      tier,
      remaining: null,
      refund: async () => {},
      settle: (outcome, detail) => record(subject, capability, outcome, tier, detail),
    };
  }

  /* --------------------------------------------------------- quota */
  const start = windowStart(tier);
  const column = meter === "text" ? "text_used" : "multimodal_used";

  /**
   * One statement: the WHERE clause is the check and the SET is the spend, so
   * two concurrent requests cannot both take the last credit. A read, then a
   * compare, then a write is a real and exploitable race — open the app in two
   * tabs and send at the same moment and it doubles the allowance.
   */
  const taken = await sql<{ used: number }[]>`
    INSERT INTO usage_periods (subject, window_start, ${sql(column)})
    VALUES (${subject}, ${start}, 1)
    ON CONFLICT (subject, window_start) DO UPDATE
      SET ${sql(column)} = usage_periods.${sql(column)} + 1,
          updated_at = now()
      WHERE usage_periods.${sql(column)} < ${limit}
    RETURNING ${sql(column)} AS used`;

  if (taken.length === 0) {
    await record(subject, capability, "over_quota", tier);
    const nextUp = tier === "free" ? "basic" : tier === "basic" ? "premium" : undefined;
    return {
      ok: false,
      status: 402,
      error:
        tier === "free"
          ? "That is all the questions on the free plan for today."
          : "You have used this period's messages.",
      tier,
      upgradeTo: nextUp,
    };
  }

  const used = Number(taken[0].used);

  return {
    ok: true,
    tier,
    remaining: Math.max(0, limit - used),
    refund: async () => {
      // GREATEST keeps the counter at zero if a refund somehow lands twice.
      await sql`
        UPDATE usage_periods
        SET ${sql(column)} = GREATEST(usage_periods.${sql(column)} - 1, 0), updated_at = now()
        WHERE subject = ${subject} AND window_start = ${start}`.catch(() => {});
    },
    settle: (outcome, detail) => record(subject, capability, outcome, tier, detail),
  };
}

/** Current usage for a subject, for the UI. Never reserves. */
export async function currentUsage(
  subject: string,
  tier: Tier,
): Promise<{ text: number; multimodal: number }> {
  if (!accountsEnabled) return { text: 0, multimodal: 0 };
  const rows = await sql<{ text_used: number; multimodal_used: number }[]>`
    SELECT text_used, multimodal_used FROM usage_periods
    WHERE subject = ${subject} AND window_start = ${windowStart(tier)}`;
  return {
    text: Number(rows[0]?.text_used ?? 0),
    multimodal: Number(rows[0]?.multimodal_used ?? 0),
  };
}

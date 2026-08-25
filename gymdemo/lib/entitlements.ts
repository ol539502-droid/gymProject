/**
 * What each plan may do, in one place.
 *
 * Every capability question in the app resolves here. The alternative —
 * `if (tier === "premium")` scattered across routes and components — is how
 * a paid feature ends up half-gated: one check gets updated and another does
 * not, and the bug is invisible until someone pays for something they already
 * had, or does not get something they paid for.
 *
 * Safe to import on the client: it is a data table with no secrets and no
 * database access. The UI uses it to decide what to *show*; the server uses it
 * to decide what to *allow*. Only the second one is enforcement.
 */

export type Tier = "free" | "basic" | "premium";

export type Capability =
  | "chat.text"
  | "chat.history"
  | "knowledge.web"
  | "vision.meal"
  | "video.formcheck"
  | "audio.realtime"
  | "plan.adaptive";

export type Meter = "text" | "multimodal";

export interface Policy {
  label: string;
  /** Monthly price in minor units. 0 is free. Display only until phase 3. */
  priceCents: number;
  capabilities: readonly Capability[];
  /** null means unmetered. */
  textPerPeriod: number | null;
  multimodalPerPeriod: number;
  /** Length of a quota window. 24h for guests, a billing month for payers. */
  periodHours: number;
}

export const POLICY: Record<Tier, Policy> = {
  free: {
    label: "Free",
    priceCents: 0,
    capabilities: ["chat.text"],
    textPerPeriod: 3,
    multimodalPerPeriod: 0,
    periodHours: 24,
  },
  basic: {
    label: "Basic",
    priceCents: 500,
    capabilities: ["chat.text", "chat.history", "knowledge.web"],
    textPerPeriod: 100,
    multimodalPerPeriod: 0,
    periodHours: 730,
  },
  premium: {
    label: "Premium",
    priceCents: 1500,
    capabilities: [
      "chat.text",
      "chat.history",
      "knowledge.web",
      "vision.meal",
      "video.formcheck",
      "audio.realtime",
      "plan.adaptive",
    ],
    /**
     * "Unlimited" is a marketing word, not an engineering one. A real ceiling
     * far above honest use costs nothing to a genuine subscriber and stops one
     * compromised account from draining the inference budget overnight.
     */
    textPerPeriod: 3000,
    multimodalPerPeriod: 60,
    periodHours: 730,
  },
};

export const TIERS: Tier[] = ["free", "basic", "premium"];

/** Every capability, in display order. Premium is the superset. */
export const ALL_CAPABILITIES = POLICY.premium.capabilities;

/** Subscription statuses that keep access. */
export const ACTIVE_STATUSES = new Set([
  "active",
  "trialing",
  // Dunning. An expired card is the most common reason a subscription lapses
  // and is usually fixed within days — cutting someone off mid-workout over a
  // routine payment retry generates support load and churn, not revenue.
  "past_due",
]);

export function can(tier: Tier, capability: Capability): boolean {
  return POLICY[tier].capabilities.includes(capability);
}

export function limitFor(tier: Tier, meter: Meter): number | null {
  const p = POLICY[tier];
  return meter === "text" ? p.textPerPeriod : p.multimodalPerPeriod;
}

/** The lowest tier that includes a capability, for "upgrade to X" prompts. */
export function tierRequiredFor(capability: Capability): Tier | null {
  return TIERS.find((t) => can(t, capability)) ?? null;
}

/**
 * Start of the quota window a timestamp falls in.
 *
 * Aligned to the epoch rather than to a calendar boundary, so the window is
 * the same length for everyone and does not shift with timezones or month
 * length. Once Stripe exists the paid window will follow the billing anchor
 * from `current_period_end` instead; guests stay on this.
 */
export function windowStart(tier: Tier, now: Date = new Date()): Date {
  const ms = POLICY[tier].periodHours * 3600_000;
  return new Date(Math.floor(now.getTime() / ms) * ms);
}

/**
 * Whether real billing is switched on.
 *
 * While this is false the gate does not enforce capabilities at all, and only
 * guests are metered. That is deliberate for phase 2: the reservation, the
 * refunds and the ledger all run against real traffic, so the counting is
 * proven before anyone is charged — but nobody loses access to something they
 * can use today. Phase 4 sets BILLING_ENABLED=true and the table above starts
 * biting. Nothing else changes.
 *
 * Everyone still resolves to their real tier, which stays `free` until Stripe
 * exists. /api/entitlements reports that tier *and* what is actually permitted
 * right now, because those differ during the preview and the UI must not
 * imply a lock that is not there.
 *
 * Server-side only: the client is told its entitlements, never asked for them.
 */
export const BILLING_ENABLED = process.env.BILLING_ENABLED === "true";

/**
 * Guest allowance during the preview.
 *
 * Not the free tier's 3/day — that would restrict people who are not being
 * charged. High enough not to be felt in normal use, low enough that the
 * metering path is genuinely exercised and one scripted client cannot run up
 * an inference bill.
 */
export const PREVIEW_GUEST_TEXT_LIMIT = 40;

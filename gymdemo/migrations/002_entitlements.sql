-- Phase 2: entitlements.
--
-- The tables that decide what a user may do and how much of it they have
-- left. No money moves yet and BILLING_ENABLED defaults off, so every one of
-- these paths runs on real requests without restricting anyone. Phase 3 fills
-- subscriptions from Stripe webhooks; phase 4 flips the flag.
--
-- Building it in this order is deliberate: the expensive bugs in a metered
-- system are in the counting, not the charging, and counting can be exercised
-- for free.

-- ========================================================== subscriptions
DO $$ BEGIN
  CREATE TYPE tier AS ENUM ('free', 'basic', 'premium');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS subscriptions (
  user_id                UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  -- Nullable until Stripe exists. Postgres allows many NULLs under UNIQUE,
  -- so this stays correct for every user who has never paid.
  stripe_customer_id     TEXT UNIQUE,
  stripe_subscription_id TEXT UNIQUE,
  tier                   tier NOT NULL DEFAULT 'free',
  -- Stripe's own vocabulary, stored verbatim. Translating it into our words
  -- guarantees drift the first time Stripe adds a state.
  status                 TEXT NOT NULL DEFAULT 'active',
  current_period_end     TIMESTAMPTZ,
  cancel_at_period_end   BOOLEAN NOT NULL DEFAULT false,
  -- Event timestamp of the last applied webhook, so an out-of-order delivery
  -- cannot roll state backwards. Unused until phase 3.
  synced_at              TIMESTAMPTZ,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Everyone who already signed up during phase 1 gets a free row.
INSERT INTO subscriptions (user_id)
SELECT id FROM users
ON CONFLICT (user_id) DO NOTHING;

-- ================================================================= usage
-- `subject` is either a user UUID or 'guest:<id>', so anonymous and
-- authenticated traffic share one atomic code path rather than two that can
-- disagree.
--
-- `window_start` is computed by the application, not by a SQL date_trunc: the
-- free window is a rolling day while a paid window follows the billing
-- anchor, and only the app knows which applies.
CREATE TABLE IF NOT EXISTS usage_periods (
  subject         TEXT NOT NULL,
  window_start    TIMESTAMPTZ NOT NULL,
  text_used       INTEGER NOT NULL DEFAULT 0,
  multimodal_used INTEGER NOT NULL DEFAULT 0,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (subject, window_start),
  CHECK (text_used >= 0 AND multimodal_used >= 0)
);

CREATE INDEX IF NOT EXISTS usage_periods_subject_idx
  ON usage_periods (subject, window_start DESC);

-- Append-only ledger, separate from the counters above. The counters answer
-- "may this request proceed"; this answers "what did we allow, refuse and
-- refund, and why" -- which is the question asked when a user disputes a
-- charge or a limit, and it cannot be reconstructed from a counter.
CREATE TABLE IF NOT EXISTS usage_events (
  id         BIGSERIAL PRIMARY KEY,
  subject    TEXT NOT NULL,
  capability TEXT NOT NULL,
  -- allowed | refunded | over_quota | no_capability | refused_safety
  outcome    TEXT NOT NULL,
  tier       tier NOT NULL,
  detail     TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS usage_events_subject_idx
  ON usage_events (subject, created_at DESC);

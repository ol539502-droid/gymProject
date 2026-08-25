-- Phase 1: accounts and durable storage.
--
-- Scope note. The full blueprint normalises training data into sessions,
-- set_logs, profiles and so on. This migration deliberately does not, and the
-- reason is the PersistenceAdapter contract: the app loads and saves one whole
-- AppState object, and every domain module in lib/ reads that shape. Splitting
-- it into fifteen tables now would mean rewriting all of them before a single
-- user could log in.
--
-- So state lands in one JSONB column. That is a real trade-off, not an
-- oversight: no cross-user queries, no per-row updates, and a full rewrite of
-- the blob on every save. It is the right call while the job is "accounts and
-- durability" and the wrong call once anything needs to query inside the data.
-- Normalisation is its own phase, with its own migration, and JSONB gives a
-- clean path to it -- the extraction can happen table by table.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================== identity
CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Lowercased before insert. A plain UNIQUE on mixed case would let
  -- Alex@x.com and alex@x.com both register.
  email         TEXT UNIQUE NOT NULL,
  -- scrypt, stored as "N:r:p:salt:hash" so the work factors travel with the
  -- hash and can be raised later without invalidating existing passwords.
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at  TIMESTAMPTZ
);

-- ============================================================== sessions
-- Opaque tokens, not JWTs. For a first-party app this is the simpler and
-- safer choice: revocation is a DELETE rather than a blocklist, there is no
-- signing key to leak, and no algorithm-confusion class of bug exists.
CREATE TABLE IF NOT EXISTS auth_sessions (
  -- SHA-256 of the token. The raw token exists only in the user's cookie, so
  -- a stolen database dump cannot be replayed to impersonate anyone.
  token_hash BYTEA PRIMARY KEY,
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  user_agent TEXT
);
CREATE INDEX IF NOT EXISTS auth_sessions_user_idx ON auth_sessions (user_id);
CREATE INDEX IF NOT EXISTS auth_sessions_expiry_idx ON auth_sessions (expires_at);

-- ================================================================= state
CREATE TABLE IF NOT EXISTS user_state (
  user_id    UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  -- Mirrors STATE_VERSION in lib/storage.ts so the same migration path that
  -- handles an old localStorage blob handles an old server blob.
  version    INTEGER NOT NULL,
  state      JSONB NOT NULL,
  -- Bumped on every write. The client sends the value it last saw, and a
  -- mismatch means another device wrote first -- see /api/state.
  revision   BIGINT NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

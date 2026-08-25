/**
 * Postgres connection. Server-only.
 *
 * The client is cached on globalThis rather than in a module binding, because
 * Next's dev server re-evaluates modules on hot reload — without the cache
 * every edit opens another pool and a free tier's connection limit is gone
 * within a few minutes of working.
 */

if (typeof window !== "undefined") {
  throw new Error("lib/db.ts is server-only.");
}

import postgres from "postgres";

const url = process.env.DATABASE_URL;

/** Whether accounts are available. When false the app stays browser-only. */
export const accountsEnabled = Boolean(url);

const globalForDb = globalThis as unknown as { __pulseDb?: postgres.Sql };

/**
 * Stands in when DATABASE_URL is unset so importing this module cannot crash
 * a build. It throws only if something actually tries to query, which callers
 * guard against with `accountsEnabled`.
 */
function unconfigured(): postgres.Sql {
  const fail = () => {
    throw new Error(
      "DATABASE_URL is not set, so accounts are disabled. See .env.example.",
    );
  };
  return new Proxy(fail as unknown as postgres.Sql, {
    get: fail,
    apply: fail,
  });
}

export const sql: postgres.Sql = url
  ? (globalForDb.__pulseDb ??= postgres(url, {
      // Hosted Postgres (Neon, Supabase) requires TLS; a local socket does not.
      ssl: /localhost|127\.0\.0\.1/.test(url) ? false : "require",
      // Free tiers cap connections hard and serverless multiplies instances.
      max: 5,
      idle_timeout: 20,
      connect_timeout: 10,
    }))
  : unconfigured();

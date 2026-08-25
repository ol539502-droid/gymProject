/**
 * Session management. Server-only.
 *
 * Password hashing lives in lib/password.ts. Sessions are opaque random
 * tokens rather than JWTs.
 *
 * Opaque tokens are the better fit for a first-party app: revoking one is a
 * DELETE instead of maintaining a blocklist, there is no signing key that
 * could leak, and none of the JWT algorithm-confusion bugs are reachable. The
 * cost is a database read per request, which is one indexed primary-key lookup.
 */

if (typeof window !== "undefined") {
  throw new Error("lib/auth.ts is server-only.");
}

import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { sql } from "./db";

// The pure half lives in lib/password.ts so it can be tested without a
// request or a database. Re-exported so callers import from one place.
export {
  hashPassword,
  verifyPassword,
  normaliseEmail,
  checkPassword,
} from "./password";

export const SESSION_COOKIE = "pulse_session";
const SESSION_DAYS = 30;

/* ------------------------------------------------------------- sessions */

const hashToken = (token: string) => createHash("sha256").update(token).digest();

/**
 * Issues a session and sets the cookie.
 *
 * Only the hash is stored. Whoever holds the raw token is the user, which is
 * exactly why it must never be written down anywhere but their cookie jar.
 */
export async function createSession(userId: string, userAgent?: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5);

  await sql`
    INSERT INTO auth_sessions (token_hash, user_id, expires_at, user_agent)
    VALUES (${hashToken(token)}, ${userId}, ${expires}, ${userAgent ?? null})`;

  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true, // unreachable from JS, so XSS cannot steal it
    sameSite: "lax", // survives normal navigation, blocks cross-site POSTs
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires,
  });
}

export interface Session {
  userId: string;
  email: string;
}

/** Resolves the current session, or null. Expired rows are treated as absent. */
export async function readSession(): Promise<Session | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const rows = await sql<{ user_id: string; email: string }[]>`
    SELECT s.user_id, u.email
    FROM auth_sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ${hashToken(token)}
      AND s.expires_at > now()`;

  if (rows.length === 0) return null;
  return { userId: rows[0].user_id, email: rows[0].email };
}

/** Logs out the current device only. Other sessions stay valid. */
export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await sql`DELETE FROM auth_sessions WHERE token_hash = ${hashToken(token)}`;
  }
  jar.delete(SESSION_COOKIE);
}

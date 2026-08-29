/**
 * Password hashing and credential validation.
 *
 * Split out from lib/auth.ts deliberately: this module touches nothing but
 * node:crypto, which means it can be exercised directly by a script without a
 * request, a database, or a Next runtime. The session half of auth cannot be,
 * so keeping them apart is what makes the risky half testable.
 *
 * No auth dependency. Node ships scrypt — a memory-hard KDF that OWASP lists
 * alongside argon2 and bcrypt.
 */

import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from "node:crypto";
import { promisify } from "node:util";

// promisify picks the overload without options, which would silently drop the
// work factors. Assert the shape actually being called.
const scrypt = promisify(scryptCb) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: ScryptOptions,
) => Promise<Buffer>;

/**
 * N=2^15 puts a single hash near ~100ms on current hardware: slow enough that
 * offline cracking is expensive, fast enough that signing in feels instant.
 *
 * The factors are stored alongside the hash so they can be raised later
 * without locking out anyone who registered under the old settings.
 */
const N = 32768;
const r = 8;
const p = 1;
const KEYLEN = 64;
const MAXMEM = 64 * 1024 * 1024;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, KEYLEN, { N, r, p, maxmem: MAXMEM });
  return `${N}:${r}:${p}:${salt.toString("hex")}:${key.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split(":");
  if (parts.length !== 5) return false;

  const [sN, sr, sp, saltHex, keyHex] = parts;
  const salt = Buffer.from(saltHex, "hex");
  const expected = Buffer.from(keyHex, "hex");
  if (expected.length === 0) return false;

  let key: Buffer;
  try {
    key = await scrypt(password, salt, expected.length, {
      N: Number(sN),
      r: Number(sr),
      p: Number(sp),
      maxmem: MAXMEM,
    });
  } catch {
    // Corrupt or hostile parameters (a non-power-of-two N, an absurd cost)
    // must fail closed rather than throw into the request handler.
    return false;
  }

  // Constant-time. A plain === leaks how much of the hash matched.
  return key.length === expected.length && timingSafeEqual(key, expected);
}

/**
 * Deliberately permissive. Email syntax is verified by sending mail, not by a
 * regex — over-strict patterns reject valid addresses and catch nothing that a
 * confirmation step would not.
 */
export function normaliseEmail(raw: unknown): string | null {
  const email = String(raw ?? "").trim().toLowerCase();
  if (email.length < 3 || email.length > 254) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

/**
 * Length is the control that matters. Composition rules (one digit, one
 * symbol) push people toward "Password1!" and NIST no longer recommends them.
 */
export function checkPassword(
  raw: unknown,
): { ok: true; value: string } | { ok: false; error: string } {
  const value = String(raw ?? "");
  if (value.length < 10) {
    return { ok: false, error: "Use at least 10 characters — length matters more than symbols." };
  }
  if (value.length > 200) {
    return { ok: false, error: "That password is too long." };
  }
  return { ok: true, value };
}

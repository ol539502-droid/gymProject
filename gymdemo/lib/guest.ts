/**
 * Anonymous identity for quota purposes. Server-only.
 *
 * Replaces IP-address tracking, which breaks in exactly the place this product
 * lives: a commercial gym runs one NAT, so every member on the wifi shares an
 * address and the second visitor of the day is told they are out of messages.
 * Mobile CGNAT groups thousands of users behind single addresses. Meanwhile
 * any VPN defeats it, and under GDPR an IP is personal data — so it is a
 * compliance obligation bought in exchange for a control that does not work.
 *
 * A cookie is trivially cleared, and that is an accepted trade. A guest who
 * resets their allowance costs a handful of cheap text calls; a false positive
 * costs a signup. When limits go live, the hardening step is a second counter
 * keyed on a salted IP hash — as a signal, never as the identity.
 */

if (typeof window !== "undefined") {
  throw new Error("lib/guest.ts is server-only.");
}

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";

export const GUEST_COOKIE = "pulse_guest";
const GUEST_DAYS = 400; // browsers cap persistent cookies near this anyway

/**
 * The current guest id, minting one if needed.
 *
 * Returns the id plus whether it was just created, because a cookie can only
 * be set from a route handler — callers in other contexts must not silently
 * lose it.
 */
export async function guestId(): Promise<{ id: string; fresh: boolean }> {
  const jar = await cookies();
  const existing = jar.get(GUEST_COOKIE)?.value;

  // Shape check: anything not matching is treated as absent rather than
  // trusted, so a hand-edited cookie cannot widen the key space.
  if (existing && /^[0-9a-f-]{36}$/.test(existing)) {
    return { id: existing, fresh: false };
  }

  const id = randomUUID();
  jar.set(GUEST_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: GUEST_DAYS * 86400,
  });
  return { id, fresh: true };
}

/** Namespaced so a guest id can never collide with a user UUID in `subject`. */
export const guestSubject = (id: string) => `guest:${id}`;

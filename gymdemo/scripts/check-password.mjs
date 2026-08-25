import { hashPassword, verifyPassword, normaliseEmail, checkPassword } from "../lib/password.ts";

let pass = 0;
let fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log(`  ok    ${name}`); }
  else { fail++; console.log(`  FAIL  ${name} ${extra}`); }
};

/* ------------------------------------------------------------ hashing */
const h = await hashPassword("correct horse battery staple");
ok("hash has the 5 documented fields", h.split(":").length === 5, h.slice(0, 40));
ok("work factors travel with the hash", h.startsWith("32768:8:1:"), h.slice(0, 20));
ok("correct password verifies", await verifyPassword("correct horse battery staple", h));
ok("wrong password rejected", !(await verifyPassword("correct horse battery stapl", h)));
ok("empty password rejected", !(await verifyPassword("", h)));

const h2 = await hashPassword("correct horse battery staple");
ok("same password hashes differently (salted)", h !== h2);
ok("both salts verify the same password", await verifyPassword("correct horse battery staple", h2));

/* --------------------------------------------------- malformed input */
ok("garbage stored value rejected", !(await verifyPassword("x", "not-a-hash")));
ok("empty stored value rejected", !(await verifyPassword("x", "")));
ok("truncated field count rejected", !(await verifyPassword("x", "32768:8:1:aabb")));
ok("empty key field rejected", !(await verifyPassword("x", "32768:8:1:aabb:")));
// A hostile N that is not a power of two makes scrypt throw; must fail closed.
ok("hostile N fails closed instead of throwing", !(await verifyPassword("x", "3:8:1:aabb:ccdd")));

/* ------------------------------------------------------- unicode etc */
const uni = await hashPassword("пароль🏋️‍♀️ünïcode");
ok("unicode password round-trips", await verifyPassword("пароль🏋️‍♀️ünïcode", uni));

const long = "a".repeat(200);
ok("200-char password round-trips", await verifyPassword(long, await hashPassword(long)));

/* -------------------------------------------------------------- cost */
const t0 = performance.now();
await hashPassword("timing check");
const ms = performance.now() - t0;
ok(`hash cost in the 40-500ms band (${ms.toFixed(0)}ms)`, ms > 40 && ms < 500, `${ms.toFixed(0)}ms`);

/* ------------------------------------------------------------- email */
ok("lowercases", normaliseEmail("  Alex@Example.COM ") === "alex@example.com");
ok("rejects no-at", normaliseEmail("alex.example.com") === null);
ok("rejects no-dot", normaliseEmail("alex@example") === null);
ok("rejects empty", normaliseEmail("") === null);
ok("rejects whitespace inside", normaliseEmail("a b@c.com") === null);
ok("rejects over-long", normaliseEmail("a".repeat(250) + "@example.com") === null);
ok("accepts plus-addressing", normaliseEmail("alex+gym@example.com") === "alex+gym@example.com");

/* ---------------------------------------------------------- password */
ok("rejects 9 chars", checkPassword("123456789").ok === false);
ok("accepts 10 chars", checkPassword("1234567890").ok === true);
ok("rejects 201 chars", checkPassword("a".repeat(201)).ok === false);
ok("rejects undefined", checkPassword(undefined).ok === false);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

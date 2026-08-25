/**
 * The reservation race, tested at the boundary.
 *
 * Requires a running server: npm run build && npm start, then npm run check:race
 * (pass a base URL as argv[2] if not on :3210).
 *
 * Parks a guest one credit below the ceiling, then fires N concurrent
 * requests. Exactly one may succeed. A read-then-write implementation lets
 * several through here — that is the bug this test exists to catch.
 */
import { readFile } from "node:fs/promises";
import postgres from "postgres";

const env = await readFile(".env.local", "utf8");
for (const l of env.split("\n")) {
  const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
  if (m) process.env[m[1]] = m[2];
}
const sql = postgres(process.env.DATABASE_URL, { ssl: "require", max: 5, onnotice: () => {} });

const BASE = process.argv[2] ?? "http://localhost:3210";
const LIMIT = 40;
const CONCURRENCY = 10;

// A fresh guest, established through the real endpoint so the cookie is valid.
const res = await fetch(`${BASE}/api/entitlements`);
const cookie = res.headers.getSetCookie().find((c) => c.startsWith("pulse_guest="));
const guest = cookie.split(";")[0].split("=")[1];
const subject = `guest:${guest}`;

// Park it at limit - 1. window_start must match what the gate computes for
// the free tier (24h buckets aligned to the epoch).
const ms = 24 * 3600_000;
const windowStart = new Date(Math.floor(Date.now() / ms) * ms);

await sql`
  INSERT INTO usage_periods (subject, window_start, text_used)
  VALUES (${subject}, ${windowStart}, ${LIMIT - 1})
  ON CONFLICT (subject, window_start) DO UPDATE SET text_used = ${LIMIT - 1}`;

const before = await sql`
  SELECT text_used FROM usage_periods WHERE subject = ${subject} AND window_start = ${windowStart}`;
console.log(`parked at ${before[0].text_used} of ${LIMIT}; firing ${CONCURRENCY} concurrent requests`);

const results = await Promise.all(
  Array.from({ length: CONCURRENCY }, () =>
    fetch(`${BASE}/api/coach`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: `pulse_guest=${guest}` },
      body: JSON.stringify({ question: "what is a drop set" }),
    }).then((r) => r.status),
  ),
);

const ok = results.filter((s) => s === 200).length;
const over = results.filter((s) => s === 402).length;
const other = results.filter((s) => s !== 200 && s !== 402);

const after = await sql`
  SELECT text_used FROM usage_periods WHERE subject = ${subject} AND window_start = ${windowStart}`;
const used = after[0].text_used;

console.log(`  200 (allowed):    ${ok}`);
console.log(`  402 (over quota): ${over}`);
if (other.length) console.log(`  other statuses:   ${other.join(", ")}`);
console.log(`  counter ended at: ${used} (ceiling ${LIMIT})`);

let fail = 0;
const chk = (name, cond) => {
  console.log(`  ${cond ? "ok   " : "FAIL "} ${name}`);
  if (!cond) fail++;
};

chk("exactly one request was allowed", ok === 1);
chk(`the other ${CONCURRENCY - 1} were refused with 402`, over === CONCURRENCY - 1);
chk("counter never exceeded the ceiling", used <= LIMIT);
chk("counter landed exactly on the ceiling", used === LIMIT);

await sql`DELETE FROM usage_periods WHERE subject = ${subject}`;
await sql`DELETE FROM usage_events WHERE subject = ${subject}`;
await sql.end();

console.log(fail ? `\n${fail} failed` : "\nrace held");
process.exit(fail ? 1 : 0);

/**
 * Applies every migrations/*.sql in filename order, once each.
 *
 * Deliberately tiny — no migration framework for two files. It tracks what has
 * run in a _migrations table so re-running is safe, and each file executes
 * inside a transaction so a failure halfway leaves nothing behind.
 *
 *   node scripts/migrate.mjs
 */

import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import postgres from "postgres";

// next dev loads .env.local automatically; a bare node script does not, so
// this has to happen before the variable is read rather than after.
try {
  const env = await readFile(".env.local", "utf8");
  for (const line of env.split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
} catch {
  /* no .env.local; rely on the ambient environment */
}

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. Put it in .env.local and try again.");
  process.exit(1);
}

const sql = postgres(process.env.DATABASE_URL, {
  ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL) ? false : "require",
  max: 1,
  // Benign CREATE ... IF NOT EXISTS notices are not worth printing.
  onnotice: () => {},
});

try {
  await sql`CREATE TABLE IF NOT EXISTS _migrations (
    name TEXT PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;

  const applied = new Set(
    (await sql`SELECT name FROM _migrations`).map((r) => r.name),
  );

  const files = (await readdir("migrations")).filter((f) => f.endsWith(".sql")).sort();

  let ran = 0;
  for (const file of files) {
    if (applied.has(file)) {
      console.log(`  skip  ${file}`);
      continue;
    }
    const body = await readFile(join("migrations", file), "utf8");
    await sql.begin(async (tx) => {
      await tx.unsafe(body);
      await tx`INSERT INTO _migrations (name) VALUES (${file})`;
    });
    console.log(`  ran   ${file}`);
    ran++;
  }

  console.log(ran === 0 ? "\nAlready up to date." : `\n${ran} migration(s) applied.`);
} catch (err) {
  console.error("\nMigration failed:", err.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}

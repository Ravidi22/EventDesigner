// npm run check:read-only-escapes — no app code may undo the read-only pool, and the pool's screen
// lets every ordinary read through (EVE-41, PR #118 review, finding 4, and its re-review).
//
// An operator's view of a business runs every statement in a `BEGIN READ ONLY` of its own
// (lib/db/read-only-pool.ts), behind a text screen that refuses what would end the transaction or
// change the session, and takes a snapshot so Postgres refuses SET TRANSACTION READ WRITE. Two
// halves here, no database needed:
//
// 1. The forms that turned the first version's read-only session writable (each tried on PG 18 by the
//    review), and the session advisory locks the re-review held past a COMMIT, must not appear in
//    lib/, app/ or components/ at all, outside the read-only modules and their verify:
//
//   - `read write`, the access mode in SQL (SET TRANSACTION, START TRANSACTION, SESSION
//     CHARACTERISTICS) and in postgres.js's `sql.begin("read write", …)`;
//   - `accessMode`, drizzle's transaction option that emits it;
//   - `SESSION CHARACTERISTICS`;
//   - `transaction_read_only` and `default_transaction_read_only`, the settings themselves;
//   - `set_config(`, which sets either from a SELECT;
//   - `pg_advisory_lock(`, `pg_try_advisory_lock(` and their `_shared` forms: a SESSION lock, held past
//     the transaction on a pooled server connection. Use the `_xact_` forms (lib/catalog/library-actions.ts).
//
// 2. The screen is blunt on purpose (it refuses comments, escapes and words like SET anywhere), so the
//    risk on the other side is a READ refused under a view: a table or a column named like a refused
//    word would break every page that reads it while an operator looks. So every table's drizzle
//    SELECT, and every relational query with all its relations, is built (drizzle.mock, no database)
//    and must pass the screen. A planted table with a column named "set" shows the half can fail.
//
// Comments count too: reword a comment rather than allow-list a file. A role with SELECT-only grants
// for the read pool would make writes impossible even outside a read-only transaction (it would not
// stop session changes: lib/db/read-only-pool.ts says why); until that exists, this is the rule.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { PgTable, getTableConfig, pgTable, text } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import { refusedStatement } from "./read-only-pool";

const ROOTS = ["lib", "app", "components"];
/** The read-only modules themselves, and the verify that tries every escape on purpose. */
const ALLOWED = new Set(["lib/db/read-only.ts", "lib/db/read-only-pool.ts", "lib/db/verify-read-only.ts", "lib/db/read-only-escapes.check.ts"]);

const FORMS: { name: string; re: RegExp }[] = [
  { name: "read write", re: /\bread\s+write\b/i },
  { name: "accessMode", re: /\baccessMode\b/ },
  { name: "SESSION CHARACTERISTICS", re: /\bsession\s+characteristics\b/i },
  { name: "transaction_read_only", re: /transaction_read_only\b/i },
  { name: "set_config(", re: /\bset_config"?\s*\(/i },
  { name: "a session advisory lock", re: /\bpg_(?:try_)?advisory_lock(?:_shared)?"?\s*\(/i },
];

/** Each line of `text` that holds a form, as "path:line: form". */
export function escapesIn(path: string, text: string): string[] {
  const found: string[] = [];
  text.split("\n").forEach((line, i) => {
    for (const form of FORMS) if (form.re.test(line)) found.push(`${path}:${i + 1}: ${form.name}`);
  });
  return found;
}

function* files(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) yield* files(full);
    else if (/\.(ts|tsx|js|mjs|cjs)$/.test(name)) yield full;
  }
}

let failed = 0;
const check = (ok: boolean, what: string, detail?: unknown) => {
  console.log(`  ${ok ? "ok  " : "FAIL"} ${what}${!ok && detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`);
  if (!ok) failed++;
};

// The rule sees each form it is for (a check that cannot fail proves nothing).
const planted: [string, string][] = [
  ["SET TRANSACTION READ WRITE", "await tx.execute(sql`SET TRANSACTION READ WRITE`);"],
  ["sql.begin read write", 'await client.begin("read write", async (tx) => {});'],
  ["drizzle accessMode", 'await db().transaction(fn, { accessMode: "read write" });'],
  ["drizzle accessMode alone", "await db().transaction(fn, { isolationLevel: 'serializable', accessMode: mode });"],
  ["SESSION CHARACTERISTICS", "await db().execute(sql`SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY`);"],
  ["set_config", "await db().execute(sql`select set_config('default_transaction_read_only', 'off', false)`);"],
  ["quoted set_config", 'await db().execute(sql`select pg_catalog."set_config"(${k}, ${v}, true)`);'],
  ["the setting by name", "await db().execute(sql.raw(`SET default_transaction_read_only = off`));"],
  ["a session advisory lock", "await tx.execute(sql`select pg_advisory_lock(${key})`);"],
  ["a shared try-lock", "await tx.execute(sql`select pg_try_advisory_lock_shared(${key})`);"],
];
for (const [what, line] of planted) check(escapesIn("planted.ts", line).length > 0, `sees ${what}`, line);
check(escapesIn("clean.ts", "// The legacy chair read writes it first\nawait db().transaction(async (tx) => {});").length === 0, "lets ordinary code through (\"read writes\" is prose)");
check(escapesIn("clean.ts", "await tx.execute(sql`select pg_advisory_xact_lock(${a}, hashtext(${b}))`);").length === 0, "lets a transaction advisory lock through");

// And the repo holds none of them.
const root = process.cwd();
const findings: string[] = [];
for (const dir of ROOTS) {
  for (const full of files(join(root, dir))) {
    const path = relative(root, full).split(sep).join("/");
    if (ALLOWED.has(path)) continue;
    findings.push(...escapesIn(path, readFileSync(full, "utf8")));
  }
}
check(findings.length === 0, "no app code undoes the read-only pool", findings);

// 2. Every ordinary read passes the screen.
const mock = drizzle.mock({ schema });
/** Each query refused by the screen, as "what: why". */
function refusedReads(): string[] {
  const refused: string[] = [];
  for (const value of Object.values(schema)) {
    if (!(value instanceof PgTable)) continue;
    const why = refusedStatement(mock.select().from(value).toSQL().sql);
    if (why) refused.push(`select from ${getTableConfig(value).name}: ${why}`);
  }
  const tables = (mock as unknown as { _: { schema?: Record<string, { relations: Record<string, unknown> }> } })._.schema ?? {};
  const query = mock.query as unknown as Record<string, { findMany: (c: object) => { toSQL: () => { sql: string } } }>;
  for (const [key, config] of Object.entries(tables)) {
    const all = Object.fromEntries(Object.keys(config.relations).map((name) => [name, true]));
    const why = refusedStatement(query[key].findMany({ with: all }).toSQL().sql);
    if (why) refused.push(`db.query.${key} with its relations: ${why}`);
  }
  return refused;
}
const plantedTable = pgTable("eve_planted", { set: text("set") });
check(refusedStatement(mock.select().from(plantedTable).toSQL().sql) === "SET", "the screen would refuse a read of a column named \"set\" (the half below can fail)");
const tableCount = Object.values(schema).filter((v) => v instanceof PgTable).length;
const reads = refusedReads();
check(tableCount > 0 && reads.length === 0, `every table's SELECT and relational query passes the read-only pool's screen (${tableCount} tables)`, reads);

if (failed) {
  console.error(`\nread-only-escapes: ${failed} FAILED`);
  process.exit(1);
}
console.log("\nread-only-escapes: all ok");

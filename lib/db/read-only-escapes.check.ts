// npm run check:read-only-escapes — no app code may undo the read-only pool (EVE-41, PR #118 review,
// finding 4).
//
// An operator's view of a business runs every statement in a `BEGIN READ ONLY` of its own
// (lib/db/read-only-pool.ts), which refuses the session-changing statements and takes a snapshot so
// Postgres refuses SET TRANSACTION READ WRITE. This is the belt to those braces: the forms that turned
// the first version's read-only session writable (each tried on PG 18 by the review) must not appear
// in lib/, app/ or components/ at all, outside the read-only modules and their verify:
//
//   - `read write`, the access mode in SQL (SET TRANSACTION, START TRANSACTION, SESSION
//     CHARACTERISTICS) and in postgres.js's `sql.begin("read write", …)`;
//   - `accessMode`, drizzle's transaction option that emits it;
//   - `SESSION CHARACTERISTICS`;
//   - `transaction_read_only` and `default_transaction_read_only`, the settings themselves;
//   - `set_config(`, which sets either from a SELECT.
//
// Comments count too: reword a comment rather than allow-list a file. A role with SELECT-only grants
// for the read pool would make SQL unable to undo it at all; until that exists, this is the rule.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

const ROOTS = ["lib", "app", "components"];
/** The read-only modules themselves, and the verify that tries every escape on purpose. */
const ALLOWED = new Set(["lib/db/read-only.ts", "lib/db/read-only-pool.ts", "lib/db/verify-read-only.ts", "lib/db/read-only-escapes.check.ts"]);

const FORMS: { name: string; re: RegExp }[] = [
  { name: "read write", re: /\bread\s+write\b/i },
  { name: "accessMode", re: /\baccessMode\b/ },
  { name: "SESSION CHARACTERISTICS", re: /\bsession\s+characteristics\b/i },
  { name: "transaction_read_only", re: /transaction_read_only\b/i },
  { name: "set_config(", re: /\bset_config"?\s*\(/i },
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
];
for (const [what, line] of planted) check(escapesIn("planted.ts", line).length > 0, `sees ${what}`, line);
check(escapesIn("clean.ts", "// The legacy chair read writes it first\nawait db().transaction(async (tx) => {});").length === 0, "lets ordinary code through (\"read writes\" is prose)");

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

if (failed) {
  console.error(`\nread-only-escapes: ${failed} FAILED`);
  process.exit(1);
}
console.log("\nread-only-escapes: all ok");

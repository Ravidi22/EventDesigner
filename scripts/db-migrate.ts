// `npm run db:migrate:prod` — the generated migrations, applied to PRODUCTION (the Neon branch
// Vercel reads), with a look first at what is about to run.
//
//   npm run db:migrate:prod                 list what production lacks, ask, apply
//   npm run db:migrate:prod -- --status     list only, touch nothing
//   npm run db:migrate:prod -- --yes        apply without the question (a script, CI)
//   npx tsx scripts/db-migrate.ts [--status]   the same against develop (DIRECT_URL / DATABASE_URL)
//
// It is `drizzle-kit migrate` itself, not a second migrator: the same drizzle.config.ts, the same
// `drizzle.__drizzle_migrations` table. That config loads .env.local with dotenv, which never
// overwrites a variable already set — so handing the child process DIRECT_URL is what points it
// at production. Always the DIRECT host (PROD_DIRECT_URL), never the pooled PROD_DATABASE_URL: a
// migration through Neon's pooler hangs with no error to read (see drizzle.config.ts).
//
// "Pending" is read the way drizzle's migrator decides it — every journal entry newer than the
// newest `created_at` applied — not by hash: rows written before .gitattributes forced LF
// (2026-11-28) carry the hash of a CRLF checkout. An entry OLDER than that newest row and never
// applied is "skipped": drizzle-kit migrate passes over it on every run, so this names it and exits 1
// instead of saying "up to date". A missing entry whose file hashes like a row the journal does not
// name is the same migration RENUMBERED after it ran: applying it would fail (its DDL exists), so this
// refuses, and says which row to move to the new `when`, and which other missing ones go FIRST (an
// UPDATE that makes the new `when` the newest would leave every older one skipped). A row with no
// created_at is refused too:
// drizzle-kit migrate would read it as the newest and run every migration again, and the production
// build's guard stops on it, so "Up to date" here would be a pass the build then refuses.
// (EVE-164: the guard, scripts/deploy-guard.ts, shares this comparison; check:deploy-guard runs this
// file's --status against a fake Postgres. Its two reads are simple queries for that reason.)
import { config } from "dotenv";
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import postgres from "postgres";
import { DOC_REF, applyFirstLine, hashedEntries, migrationGap, nullRowsLine, renumberOrder, type JournalEntry } from "./deploy-guard-core";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

const args = new Set(process.argv.slice(2));
const prod = args.has("--prod");
const statusOnly = args.has("--status");
const yes = args.has("--yes");

const varName = prod ? "PROD_DIRECT_URL" : process.env.DIRECT_URL ? "DIRECT_URL" : "DATABASE_URL";
const url = process.env[varName];
if (!url) {
  console.error(`${varName} is not set in .env.local.`);
  process.exit(1);
}
const host = new URL(url).host; // printed instead of the URL — it carries the password
const label = prod ? "PRODUCTION" : "develop";

const journal: { entries: JournalEntry[] } = JSON.parse(
  readFileSync(path.join("drizzle", "meta", "_journal.json"), "utf8"),
);

const { entries: hashed } = hashedEntries(journal.entries, (tag) => {
  const file = path.join("drizzle", `${tag}.sql`);
  return existsSync(file) ? readFileSync(file, "utf8") : null;
});

type Renumbered = JournalEntry & { appliedAt: number };
type Pending = { applied: number; missing: JournalEntry[]; skipped: JournalEntry[]; renumbered: Renumbered[]; first: JournalEntry[]; nulls: number };

/** `missing`: what drizzle-kit migrate will apply. `skipped`: never applied, and it never will.
 *  `renumbered`: already applied under an older `when` (its row's created_at). `first`: of `missing`,
 *  those to apply before a renumbered row is moved (renumberOrder). `nulls`: rows with no created_at. */
async function pending(): Promise<Pending> {
  const sql = postgres(url!, { max: 1, idle_timeout: 2, connect_timeout: 20, fetch_types: false, onnotice: () => {} });
  try {
    const [{ exists }] = await sql
      .unsafe<{ exists: boolean }[]>("select to_regclass('drizzle.__drizzle_migrations') is not null as exists")
      .simple();
    if (!exists) return { applied: 0, missing: journal.entries, skipped: [], renumbered: [], first: [], nulls: 0 };
    const rows = await sql
      .unsafe<{ hash: string | null; created_at: string | null }[]>("select hash, created_at from drizzle.__drizzle_migrations")
      .simple();
    const gap = migrationGap(hashed, rows);
    const twin = new Map(gap.renumbered.map((r) => [r.tag, r.appliedAt]));
    const renumbered = gap.missing.filter((e) => twin.has(e.tag)).map((e) => ({ ...e, appliedAt: twin.get(e.tag)! }));
    const skipped = gap.skipped.filter((e) => !twin.has(e.tag));
    const aside = new Set([...renumbered, ...skipped].map((e) => e.tag));
    const { first } = renumberOrder(gap);
    return { applied: rows.length, missing: gap.missing.filter((e) => !aside.has(e.tag)), skipped, renumbered, first, nulls: gap.nulls };
  } finally {
    await sql.end();
  }
}

/** Says the renumbered ones, if any: applying them would fail, so nothing is applied. In the order the
 *  fix must keep: the missing ones older than a new `when` first, then the UPDATE. */
function sayRenumbered(renumbered: Renumbered[], first: JournalEntry[]): boolean {
  if (!renumbered.length) return false;
  console.error(`Already applied under an older \`when\` (the same SQL: its hash is a row the journal does not name), so NOT applied again:`);
  for (const e of renumbered) console.error(`  ${e.tag}  (its row: created_at ${e.appliedAt}; its when now: ${e.when})`);
  if (first.length) console.error(applyFirstLine(first, renumbered));
  console.error(`${first.length ? "Only then move" : "Move"} each row to its new \`when\` by hand, one UPDATE, then run this again: ${DOC_REF}.`);
  process.exitCode = 1;
  return true;
}

/** Says the skipped ones, if any, and makes the exit code 1. */
function saySkipped(skipped: JournalEntry[]): void {
  if (!skipped.length) return;
  console.error(`Never applied, and drizzle-kit migrate will SKIP them (each is older than the newest applied):`);
  for (const e of skipped) console.error(`  ${e.tag}`);
  console.error(`This command cannot apply them. What to do: ${DOC_REF}.`);
  process.exitCode = 1;
}

async function main() {
  console.log(`${label} — ${host}`);
  const before = await pending();
  console.log(`${before.applied} applied, ${journal.entries.length} in the journal.`);
  if (before.nulls) {
    console.error(nullRowsLine(before.nulls));
    console.error("Nothing is applied, and nothing is up to date, until they have one.");
    process.exitCode = 1;
    return;
  }
  saySkipped(before.skipped);
  if (sayRenumbered(before.renumbered, before.first)) return;
  if (before.missing.length === 0) {
    if (!before.skipped.length) console.log("Up to date — nothing to apply.");
    return;
  }
  console.log(`Pending (${before.missing.length}):`);
  for (const e of before.missing) console.log(`  ${e.tag}`);
  if (statusOnly) return;

  if (prod && !yes) {
    if (!process.stdin.isTTY) {
      console.error("Refusing to migrate production without a terminal to confirm in — pass --yes.");
      process.exit(1);
    }
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const aside = before.skipped.length ? ` (the ${before.skipped.length} skipped one(s) above stay unapplied)` : "";
    const answer = await rl.question(`Apply ${before.missing.length} migration(s) to PRODUCTION${aside}? Type "prod" to go on: `);
    rl.close();
    if (answer.trim() !== "prod") {
      console.log("Nothing applied.");
      return;
    }
  }

  const run = spawnSync("npx drizzle-kit migrate", {
    stdio: "inherit",
    shell: true, // npx is a .cmd shim on Windows
    env: { ...process.env, DIRECT_URL: url, DATABASE_URL: url },
  });
  if (run.status !== 0) {
    console.error(`drizzle-kit migrate failed (exit ${run.status}). It runs in one transaction, so nothing was applied.`);
    console.error(`If it says "already exists", a migration above was applied before under another \`when\` (renumbered, its SQL changed): ${DOC_REF}.`);
    process.exit(run.status ?? 1);
  }

  const after = await pending();
  if (after.missing.length) {
    console.error(`Still pending after the run: ${after.missing.map((e) => e.tag).join(", ")}`);
    process.exit(1);
  }
  if (after.skipped.length) {
    console.log(`${label}: the pending migrations are applied (${after.applied} rows), but not the skipped ones above.`);
    return; // exit code 1, from saySkipped
  }
  console.log(`${label} is up to date — ${after.applied} applied.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

// npm run check:deploy-guard — the comparison under the deploy guard (./deploy-guard-core.ts, EVE-164):
// every applied, one missing, one skipped out of order, the database ahead of the journal; when a build
// checks at all; that a log line never carries the connection string; and that the guard's constants
// still say what drizzle.config.ts and package.json do.
import { readFileSync } from "node:fs";
import {
  GUARD_VARIABLE,
  JOURNAL_PATH,
  databaseMismatch,
  explainError,
  guardMode,
  hostOf,
  isPostgresUrl,
  migrationGap,
  missingVariableLines,
  redact,
  verdict,
  type AppliedRow,
  type JournalEntry,
} from "./deploy-guard-core";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

const journal: JournalEntry[] = [
  { tag: "0000_baseline", when: 1786699544278 },
  { tag: "0001_appointments", when: 1786828466024 },
  { tag: "0002_suppliers", when: 1786834074565 },
  { tag: "0003_billing", when: 1793356172799 },
];
/** Rows as postgres.js returns a bigint: a string. */
const rowsOf = (...whens: number[]): AppliedRow[] => whens.map((w) => ({ created_at: String(w) }));
const all = rowsOf(...journal.map((e) => e.when));
const text = (lines: string[]) => lines.join("\n");

// ── every journal entry applied ──────────────────────────────────────────────────────────────────────
{
  const gap = migrationGap(journal, all);
  const v = verdict(gap, journal.length);
  assert(gap.missing.length === 0 && gap.skipped.length === 0 && gap.unknown.length === 0, "all applied: nothing missing, nothing skipped, nothing unknown");
  assert(v.ok && /all 4 migrations/.test(text(v.lines)), "…and the build goes on, saying how many it checked");
  assert(migrationGap(journal, journal.map((e) => ({ created_at: e.when }))).missing.length === 0, "a created_at handed back as a number matches too");
}

// ── the newest one missing ───────────────────────────────────────────────────────────────────────────
{
  const gap = migrationGap(journal, rowsOf(journal[0].when, journal[1].when, journal[2].when));
  const v = verdict(gap, journal.length);
  assert(gap.missing.map((e) => e.tag).join() === "0003_billing" && gap.skipped.length === 0, "the newest unapplied: missing, and not skipped (db:migrate:prod applies it)");
  assert(!v.ok && text(v.lines).includes("0003_billing") && text(v.lines).includes("db:migrate:prod"), "…the build stops, naming the tag and the command");
  assert(!text(v.lines).includes("SKIP"), "…and does not call it skipped");
}

// ── one in the middle never applied: drizzle-kit migrate skips it for ever ─────────────────────────
{
  const gap = migrationGap(journal, rowsOf(journal[0].when, journal[2].when, journal[3].when));
  const v = verdict(gap, journal.length);
  assert(gap.missing.map((e) => e.tag).join() === "0001_appointments", "a middle entry with no row is missing, though the newest matches");
  assert(gap.skipped.map((e) => e.tag).join() === "0001_appointments", "…and named as skipped (older than the newest applied)");
  assert(!v.ok && /0001_appointments.*SKIP/.test(text(v.lines)), "…the build stops, saying drizzle-kit migrate will skip it");
  assert(!text(v.lines).includes("Run `npm run db:migrate:prod`") && text(v.lines).includes("docs/decisions/platform.md"), "…and, with nothing db:migrate:prod could apply, points at the decision instead of the command");
}

// ── both at once: one skipped, one merely pending ──────────────────────────────────────────────────────
{
  const gap = migrationGap(journal, rowsOf(journal[0].when, journal[2].when));
  const v = verdict(gap, journal.length);
  assert(gap.missing.map((e) => e.tag).join() === "0001_appointments,0003_billing" && gap.skipped.map((e) => e.tag).join() === "0001_appointments", "a skipped one and a pending one are both missing, only the older skipped");
  assert(/lacks 2 of the 4/.test(text(v.lines)) && text(v.lines).includes("db:migrate:prod") && text(v.lines).includes("docs/decisions/platform.md"), "…and the log says both what to run and where the skipped one is explained");
}

// ── the database ahead of the journal (a branch's migration applied before its merge) ────────────────
{
  const ahead = 1797795721823;
  const gap = migrationGap(journal, [...all, ...rowsOf(ahead)]);
  const v = verdict(gap, journal.length);
  assert(gap.missing.length === 0 && gap.unknown.join() === String(ahead), "a row no journal entry names is unknown, not missing");
  assert(v.ok && /note - the database holds 1 migration/.test(text(v.lines)), "…and the build goes on, with a note");
}

// ── a database never migrated ─────────────────────────────────────────────────────────────────────────
{
  const gap = migrationGap(journal, []);
  assert(gap.missing.length === 4 && gap.skipped.length === 0 && gap.newest === null, "no rows: every entry missing, none skipped");
  assert(migrationGap(journal, [{ created_at: null }, ...all]).missing.length === 0, "a row with no created_at is ignored");
}

// ── when a build checks ───────────────────────────────────────────────────────────────────────────────
assert(guardMode({ VERCEL_ENV: "production" }).run, "VERCEL_ENV=production checks");
const preview = guardMode({ VERCEL_ENV: "preview", VERCEL: "1" });
assert(!preview.run && /"preview"/.test(preview.run ? "" : preview.why), "a preview build skips, and says why");
const local = guardMode({});
assert(!local.run && /not set/.test(local.run ? "" : local.why), "no VERCEL_ENV (CI, this machine) skips, and says why");
assert(!guardMode({ VERCEL_ENV: "Production" }).run && !guardMode({ VERCEL_ENV: "development" }).run, "only the exact value production checks");

// ── the variable missing in production: fail closed, naming it ──────────────────────────────────────
assert(text(missingVariableLines()).includes(GUARD_VARIABLE) && /Production only/.test(text(missingVariableLines())), "the missing-variable message names the variable and where to set it");

// ── never the connection string ───────────────────────────────────────────────────────────────────────
{
  const url = "postgresql://eve_deploy_guard:Zx9-very_secret-pw@ep-cool-name-123456.eu-central-1.aws.neon.tech/eve?sslmode=require";
  assert(hostOf(url) === "ep-cool-name-123456.eu-central-1.aws.neon.tech", "hostOf gives the host alone");
  assert(hostOf("not a url") === null, "…and nothing for a value that is not one");
  assert(isPostgresUrl(url) && isPostgresUrl("postgres://a@b/c") && !isPostgresUrl("https://x.example") && !isPostgresUrl("garbage"), "isPostgresUrl tells a connection string from anything else");
  const leaked = redact(`connect to ${url} failed; password authentication failed for user "eve_deploy_guard"; pw Zx9-very_secret-pw`, url);
  assert(!leaked.includes("Zx9-very_secret-pw") && !leaked.includes("eve_deploy_guard") && !leaked.includes("sslmode"), "redact takes out the URL, the password and the user");
  const encoded = "postgresql://u_ser:p%40ss%2Fword@h.example/db";
  assert(!redact("auth failed for p@ss/word", encoded).includes("p@ss/word"), "…and a percent-encoded password in its decoded form");
  const db = redact('permission denied for database "eve"; never every; xZx9-very_secret-pwx', url);
  assert(db.includes('database "***"') && db.includes("never every"), "the database name goes as a word, and the words that merely contain it stay");
  assert(!db.includes("Zx9-very_secret-pw"), "…while the password goes even inside a longer word");
  assert(redact("connect ECONNREFUSED 10.0.0.1:5432", url) === "connect ECONNREFUSED 10.0.0.1:5432", "a message with nothing of the string in it is left alone");
  assert(explainError("42501").includes("USAGE on schema drizzle"), "a permission error says which grants the role needs");

  // The guard reads the app's database: pooled and direct hosts of one Neon endpoint match.
  const app = "postgresql://neondb_owner:app-pw-123@ep-cool-name-123456-pooler.eu-central-1.aws.neon.tech/eve?sslmode=require";
  assert(databaseMismatch(url, app) === null, "the guard on the direct host and the app on the pooled host of one endpoint match");
  const develop = "postgresql://neondb_owner:dev-pw-456@ep-other-777777-pooler.eu-central-1.aws.neon.tech/eve?sslmode=require";
  const why = databaseMismatch(url, develop) ?? "";
  assert(why.includes("ep-other-777777-pooler") && why.includes(GUARD_VARIABLE), "another endpoint (develop's, say) is refused, naming both hosts");
  assert(!why.includes("app-pw") && !why.includes("dev-pw") && !why.includes("Zx9") && !why.includes("neondb_owner"), "…and nothing but the hosts");
  assert(databaseMismatch(url, app.replace("/eve?", "/other?")) !== null, "another database on the same endpoint is refused");
  assert(databaseMismatch(url, "not a url") === null, "an app URL that is no URL is not compared");
  assert(explainError(undefined).length > 0, "an unknown error still has words");
}

// ── the guard's constants match the repo ──────────────────────────────────────────────────────────────
{
  const config = readFileSync("drizzle.config.ts", "utf8");
  assert(/out:\s*"\.\/drizzle"/.test(config) && JOURNAL_PATH === "drizzle/meta/_journal.json", "drizzle.config.ts writes to ./drizzle, where the guard reads the journal");
  assert(!/\bmigrations\s*:/.test(config), "drizzle.config.ts sets no `migrations` table/schema: the record is drizzle.__drizzle_migrations");
  const build = JSON.parse(readFileSync("package.json", "utf8")).scripts.build as string;
  assert(/^tsx scripts\/deploy-guard\.ts && next build$/.test(build), "package.json's build runs the guard before next build");
  const real: JournalEntry[] = JSON.parse(readFileSync(JOURNAL_PATH, "utf8")).entries;
  assert(new Set(real.map((e) => e.when)).size === real.length, `no two of the real journal's ${real.length} entries share a \`when\` (one row would answer for both)`);
}

console.log("deploy guard: all checks passed");

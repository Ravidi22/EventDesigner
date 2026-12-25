// The deploy guard (EVE-164): `npm run build` runs this before `next build`. On a Vercel PRODUCTION build
// it reads drizzle/meta/_journal.json and the production database's drizzle.__drizzle_migrations, and
// fails the build when the journal names a migration the database lacks, so code that reads a new
// column never goes live ahead of the column (since PR #99 every billing select reads `issuer`, from
// 0041; Better Auth reads whole `users` rows). Every other build (preview, CI, this machine) skips it
// with one line.
//
//   VERCEL_ENV=production                         check; fail closed without DEPLOY_GUARD_DATABASE_URL
//   VERCEL_ENV unset, the guard's variable set    check (the variable exists only in Production)
//   VERCEL set, VERCEL_ENV unset                  stop: the build cannot tell whether it is production
//   anything else                                 skip
//   --dry-run (npm run deploy-guard:dry-run)      check as production, by hand on Ravid's machine before
//                                                 a merge, with .env.local's PROD_DATABASE_URL standing in
//                                                 for DATABASE_URL; refused inside any build (VERCEL,
//                                                 VERCEL_ENV or CI set), so it can only ever check more
//
// It reads through a READ-ONLY role (USAGE on schema drizzle, SELECT on the one table), over VERIFIED TLS
// whatever the URL says, and only when the URL names the app's own endpoint and database. Every refusal
// comes before the network. One query, then the connection closes; the whole check has 15 seconds. It
// prints no host and nothing of the connection string ("the production database"): the repository is
// public, and the build log is only as private as a Vercel setting. The comparison is
// ./deploy-guard-core.ts, and `check:deploy-guard` runs this file itself for its exits.
//
// Never imported by app code: a script, like everything in scripts/.
import { config } from "dotenv";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import {
  DEADLINE_MS,
  DRY_RUN_FLAG,
  GUARD_VARIABLE,
  JOURNAL_PATH,
  MIGRATIONS_DIR,
  MIGRATIONS_SCHEMA,
  MIGRATIONS_TABLE,
  connectionOptions,
  databaseMismatch,
  dryRunMissingVariableLines,
  dryRunProblem,
  explainError,
  guardMode,
  hashedEntries,
  isPostgresUrl,
  journalProblem,
  migrationGap,
  missingVariableLines,
  redact,
  sslProblem,
  verdict,
  type AppliedRow,
  type GuardMode,
  type JournalEntry,
} from "./deploy-guard-core";

const dryRun = process.argv.slice(2).includes(DRY_RUN_FLAG);

function stop(lines: string[]): never {
  for (const line of lines) console.error(line);
  if (dryRun) console.error("deploy guard (dry run): STOP - exit 1. A production build would be refused the same way.");
  process.exit(1);
}

/** The dry run's environment: .env.local loaded (only here: a build never reads it), and the app's
 *  production URL as DATABASE_URL, as Vercel gives a production build. */
function dryRunMode(): GuardMode {
  config({ path: ".env.local", quiet: true });
  const refused = dryRunProblem(process.env);
  if (refused) stop([`deploy guard: STOP - ${refused}.`]);
  process.env.DATABASE_URL = process.env.PROD_DATABASE_URL!.trim();
  return {
    action: "run",
    note: `dry run - checked exactly as a production build is, with PROD_DATABASE_URL as its DATABASE_URL. Read-only: one SELECT, nothing written`,
  };
}

async function main() {
  const mode = dryRun ? dryRunMode() : guardMode(process.env);
  if (mode.action === "skip") {
    console.log(`deploy guard: skipped - ${mode.why}.`);
    return;
  }
  if (mode.action === "stop") stop([`deploy guard: STOP - ${mode.why}.`]);

  // ── Everything that can be refused without the network ─────────────────────────────────────────
  const url = process.env[GUARD_VARIABLE]?.trim();
  if (!url) stop(dryRun ? dryRunMissingVariableLines() : missingVariableLines());
  if (!isPostgresUrl(url)) {
    stop([`deploy guard: STOP - ${GUARD_VARIABLE} is set but is not a postgres:// connection string. Its value is not printed.`]);
  }
  const tls = sslProblem(url);
  if (tls) stop([`deploy guard: STOP - ${tls}.`]);
  const mismatch = databaseMismatch(url, process.env.DATABASE_URL);
  if (mismatch) stop([`deploy guard: STOP - ${mismatch}.`]);

  const root = process.cwd();
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path.join(root, JOURNAL_PATH), "utf8"));
  } catch (e) {
    stop([`deploy guard: STOP - ${JOURNAL_PATH} could not be read: ${e instanceof Error ? e.message : String(e)}`]);
  }
  const problem = journalProblem(parsed);
  if (problem) stop([`deploy guard: STOP - ${problem}.`]);
  const journal = (parsed as { entries: JournalEntry[] }).entries;
  const { entries, absent } = hashedEntries(journal, (tag) => {
    const file = path.join(root, MIGRATIONS_DIR, `${tag}.sql`);
    return existsSync(file) ? readFileSync(file, "utf8") : null;
  });
  if (absent.length) stop([`deploy guard: STOP - the journal names migration files that do not exist: ${absent.map((t) => `${MIGRATIONS_DIR}/${t}.sql`).join(", ")}.`]);

  console.log(`deploy guard: production build - checking ${journal.length} migrations in ${JOURNAL_PATH} against the production database`);
  if (mode.note) console.log(`deploy guard: note - ${mode.note}.`);

  // ── One query ───────────────────────────────────────────────────────────────────────────────────
  const sql = postgres({
    ...connectionOptions(url),
    max: 1,
    connect_timeout: Math.ceil(DEADLINE_MS / 1000),
    idle_timeout: 1,
    prepare: false, // through Neon's pooler too
    fetch_types: false, // no second query at connect: nothing here reads an array type
    onnotice: () => {},
    connection: { application_name: "eve-deploy-guard" },
  });
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error("deadline"), { code: "DEADLINE" })), DEADLINE_MS);
  });

  let rows: AppliedRow[];
  try {
    rows = await Promise.race([
      sql.unsafe<AppliedRow[]>(`select hash, created_at from ${MIGRATIONS_SCHEMA}.${MIGRATIONS_TABLE}`).simple(),
      deadline,
    ]);
  } catch (e) {
    const err = e as { code?: string; message?: string };
    sql.end({ timeout: 0 }).catch(() => {});
    if (err.code === "DEADLINE") {
      stop([
        `deploy guard: STOP - no answer from the production database within ${DEADLINE_MS / 1000} s. The build is refused rather than left`,
        "to hang; check that the Neon endpoint is up, then redeploy.",
      ]);
    }
    stop([
      `deploy guard: STOP - could not read ${MIGRATIONS_SCHEMA}.${MIGRATIONS_TABLE} in the production database: ${explainError(err.code)}` +
        (err.code ? ` (${err.code})` : "") +
        ".",
      `  ${redact(String(err.message ?? e), url)}`,
    ]);
  } finally {
    clearTimeout(timer);
  }
  await sql.end({ timeout: 2 }).catch(() => {});

  const result = verdict(migrationGap(entries, rows), journal.length);
  if (!result.ok) stop(result.lines);
  for (const line of result.lines) console.log(line);
  if (dryRun) console.log(`deploy guard (dry run): PASS - exit 0. A production build with this ${GUARD_VARIABLE} passes the guard.`);
}

main().catch((e) => {
  // Nothing above throws with the connection string in it, and the message is redacted all the same.
  const url = process.env[GUARD_VARIABLE]?.trim();
  const message = e instanceof Error ? e.message : String(e);
  console.error(`deploy guard: STOP - the check itself failed: ${url ? redact(message, url) : message}`);
  process.exit(1);
});

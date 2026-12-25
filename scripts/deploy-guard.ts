// The deploy guard (EVE-164): `npm run build` runs this before `next build`. On a Vercel PRODUCTION build
// it reads drizzle/meta/_journal.json and the production database's drizzle.__drizzle_migrations, and
// fails the build when the journal names a migration the database lacks, so code that reads a new
// column never goes live ahead of the column (since PR #99 every billing select reads `issuer`, from
// 0041; Better Auth reads whole `users` rows). Every other build (preview, CI, this machine) skips it
// with one line.
//
//   VERCEL_ENV=production                        check; fail closed when DEPLOY_GUARD_DATABASE_URL is unset
//   anything else                                skip
//
// It reads through a READ-ONLY role (USAGE on schema drizzle, SELECT on the one table): the variable is
// set in Vercel's Production environment only. One SELECT, then the connection closes; the whole check
// has 15 seconds, and the build fails when they run out. It prints the host at most, never the
// connection string. The comparison is ./deploy-guard-core.ts (`check:deploy-guard`).
//
// Never imported by app code: a script, like everything in scripts/.
import { readFileSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import {
  DEADLINE_MS,
  GUARD_VARIABLE,
  JOURNAL_PATH,
  MIGRATIONS_SCHEMA,
  MIGRATIONS_TABLE,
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

function stop(lines: string[]): never {
  for (const line of lines) console.error(line);
  process.exit(1);
}

async function main() {
  const mode = guardMode(process.env);
  if (!mode.run) {
    console.log(`deploy guard: skipped - ${mode.why}.`);
    return;
  }

  const url = process.env[GUARD_VARIABLE]?.trim();
  if (!url) stop(missingVariableLines());
  if (!isPostgresUrl(url)) {
    stop([`deploy guard: STOP - ${GUARD_VARIABLE} is set but is not a postgres:// connection string. Its value is not printed.`]);
  }
  const where = hostOf(url) ?? "(no host)";

  // The same endpoint and database as the app, or this proves nothing about production.
  const appUrl = process.env.DATABASE_URL?.trim();
  const mismatch = appUrl ? databaseMismatch(url, appUrl) : null;
  if (mismatch) stop([`deploy guard: STOP - ${mismatch}.`]);

  const journal: { entries: JournalEntry[] } = JSON.parse(readFileSync(path.join(process.cwd(), JOURNAL_PATH), "utf8"));
  console.log(`deploy guard: production build - checking ${journal.entries.length} migrations in ${JOURNAL_PATH} against ${where}`);
  if (!appUrl) console.log("deploy guard: note - DATABASE_URL is not set in this build, so the guard's database is not compared with the app's.");

  const sql = postgres(url, {
    max: 1,
    connect_timeout: Math.ceil(DEADLINE_MS / 1000),
    idle_timeout: 1,
    prepare: false, // through Neon's pooler too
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
      sql.unsafe<AppliedRow[]>(`select created_at from ${MIGRATIONS_SCHEMA}.${MIGRATIONS_TABLE}`),
      deadline,
    ]);
  } catch (e) {
    const err = e as { code?: string; message?: string };
    sql.end({ timeout: 0 }).catch(() => {});
    if (err.code === "DEADLINE") {
      stop([
        `deploy guard: STOP - no answer from ${where} within ${DEADLINE_MS / 1000} s. The build is refused rather than left`,
        "to hang; check that the Neon endpoint is up, then redeploy.",
      ]);
    }
    stop([
      `deploy guard: STOP - could not read ${MIGRATIONS_SCHEMA}.${MIGRATIONS_TABLE} at ${where}: ${explainError(err.code)}` +
        (err.code ? ` (${err.code})` : "") +
        ".",
      `  ${redact(String(err.message ?? e), url)}`,
    ]);
  } finally {
    clearTimeout(timer);
  }
  await sql.end({ timeout: 2 }).catch(() => {});

  const result = verdict(migrationGap(journal.entries, rows), journal.entries.length);
  if (!result.ok) stop(result.lines);
  for (const line of result.lines) console.log(line);
}

main().catch((e) => {
  // An unreadable journal, say. Nothing above throws with the connection string in it, and the message
  // is redacted all the same.
  const url = process.env[GUARD_VARIABLE]?.trim();
  const message = e instanceof Error ? e.message : String(e);
  console.error(`deploy guard: STOP - the check itself failed: ${url ? redact(message, url) : message}`);
  process.exit(1);
});

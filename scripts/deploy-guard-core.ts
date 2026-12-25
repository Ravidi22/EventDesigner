// The pure half of the deploy guard (EVE-164): does the production database hold every migration this
// build's journal names? scripts/deploy-guard.ts reads the two sides and prints what this returns;
// scripts/deploy-guard.check.ts (`check:deploy-guard`) holds it to the cases below.
//
// How drizzle decides, read off drizzle-orm 0.45 (pg-core/dialect.js `migrate`, migrator.js
// `readMigrationFiles`) — `drizzle-kit migrate` runs the postgres-js migrator over the same code:
//   · a journal entry's identity in the database is its `when`: the row it writes is
//     (hash = sha256 of the .sql file, created_at = `when`);
//   · it applies an entry only when `when` > the NEWEST created_at already there. An entry older than
//     that and never applied is skipped, on every run, without a word.
// So "the newest one matches" proves nothing: this compares the whole SET. Every journal `when` with
// no row of that created_at is missing, and the ones older than the newest row are named apart,
// because `npm run db:migrate:prod` cannot apply them.
//
// Not the hash: the .sql files are checked out with CRLF on Windows (scripts/db-migrate.ts), so a row
// written from Ravid's checkout never hashes like the file on Vercel's Linux checkout.

/** One entry of drizzle/meta/_journal.json, the fields this reads. */
export type JournalEntry = { tag: string; when: number };

/** One row of drizzle.__drizzle_migrations: a bigint, which postgres.js hands back as a string. */
export type AppliedRow = { created_at: string | number | null };

/** Where drizzle keeps its record: drizzle.config.ts sets no `migrations`, so the defaults. */
export const MIGRATIONS_SCHEMA = "drizzle";
export const MIGRATIONS_TABLE = "__drizzle_migrations";
export const JOURNAL_PATH = "drizzle/meta/_journal.json";

/** The Vercel environment variable holding the read-only role's connection string. */
export const GUARD_VARIABLE = "DEPLOY_GUARD_DATABASE_URL";

/** How long the whole check may take, connecting included, before the build fails. */
export const DEADLINE_MS = 15_000;

/** The decisions entry the messages point at. */
export const DOC_REF = 'docs/decisions/platform.md, "A production build refuses to deploy..."';

export interface MigrationGap {
  /** Journal entries the database has no row for, in journal order. */
  missing: JournalEntry[];
  /** Of `missing`, those older than the newest applied row: drizzle-kit migrate SKIPS them. */
  skipped: JournalEntry[];
  /** created_at values no journal entry has: migrations the database holds that this checkout lacks. */
  unknown: number[];
  /** The newest created_at in the database, or null when it has no rows. */
  newest: number | null;
  /** Rows in the database. */
  applied: number;
}

export function migrationGap(entries: JournalEntry[], rows: AppliedRow[]): MigrationGap {
  const have = new Set<number>();
  for (const r of rows) {
    if (r.created_at === null || r.created_at === undefined) continue;
    const n = Number(r.created_at);
    if (Number.isFinite(n)) have.add(n);
  }
  const newest = have.size ? Math.max(...have) : null;
  const known = new Set(entries.map((e) => e.when));
  const missing = entries.filter((e) => !have.has(e.when));
  return {
    missing,
    skipped: missing.filter((e) => newest !== null && e.when < newest),
    unknown: [...have].filter((n) => !known.has(n)).sort((a, b) => a - b),
    newest,
    applied: rows.length,
  };
}

/** Whether this build checks at all: only a Vercel PRODUCTION build does. */
export function guardMode(env: Record<string, string | undefined>): { run: true } | { run: false; why: string } {
  const vercelEnv = env.VERCEL_ENV?.trim();
  if (vercelEnv === "production") return { run: true };
  if (vercelEnv) return { run: false, why: `VERCEL_ENV is "${vercelEnv}", and only a production build is checked` };
  return { run: false, why: "VERCEL_ENV is not set (a local or CI build), and only a Vercel production build is checked" };
}

const day = (when: number) => new Date(when).toISOString().slice(0, 16).replace("T", " ");

/** What the build log says for a gap, and whether the build goes on. */
export function verdict(gap: MigrationGap, total: number): { ok: boolean; lines: string[] } {
  const lines: string[] = [];
  if (gap.unknown.length) {
    lines.push(
      `deploy guard: note - the database holds ${gap.unknown.length} migration(s) this checkout's journal does not name ` +
        `(created_at ${gap.unknown.map(day).join(", ")}). A branch's migration applied before its merge; nothing to do.`,
    );
  }
  if (!gap.missing.length) {
    lines.push(`deploy guard: all ${total} migrations in ${JOURNAL_PATH} are applied to production. Building.`);
    return { ok: true, lines };
  }
  const skipped = new Set(gap.skipped.map((e) => e.tag));
  lines.push(
    `deploy guard: STOP - the production database lacks ${gap.missing.length} of the ${total} migrations this build's code expects:`,
  );
  for (const e of gap.missing) {
    lines.push(
      skipped.has(e.tag)
        ? `  ${e.tag}  (when ${day(e.when)}) - and drizzle-kit migrate will SKIP it: it is older than the newest applied migration (${day(gap.newest!)})`
        : `  ${e.tag}  (when ${day(e.when)})`,
    );
  }
  if (gap.missing.length > gap.skipped.length) {
    lines.push("Run `npm run db:migrate:prod` from this commit's checkout, then redeploy this deployment in Vercel.");
  }
  if (gap.skipped.length) {
    lines.push(`A skipped migration is not applied by db:migrate:prod. What to do: ${DOC_REF}.`);
  }
  lines.push("The build is refused so that no code reading a table or column production lacks goes live (EVE-164).");
  return { ok: false, lines };
}

/** The message for a production build with no connection string to check with. */
export function missingVariableLines(): string[] {
  return [
    `deploy guard: STOP - ${GUARD_VARIABLE} is not set, and a production build does not deploy without checking that`,
    "the production database holds every migration in the journal.",
    `Set it in Vercel: Project > Settings > Environment Variables > ${GUARD_VARIABLE}, environment Production only,`,
    `value = the read-only role's connection string (how to make the role: ${DOC_REF}). Then redeploy.`,
  ];
}

/** The host of a connection string, for the log. Never the user, the password or the rest. */
export function hostOf(url: string): string | null {
  try {
    const host = new URL(url).hostname;
    return host || null;
  } catch {
    return null;
  }
}

/** Is this a postgres:// connection string at all? */
export function isPostgresUrl(url: string): boolean {
  try {
    return /^postgres(ql)?:$/.test(new URL(url).protocol);
  } catch {
    return false;
  }
}

/** Does the guard read the database the app runs on? Neon's pooled and direct hosts of one endpoint
 *  differ only by `-pooler` in the first label, so those match. A reason (hosts only) when they do
 *  not; null when they do, or when either is not a URL. Develop's host here would pass every build:
 *  develop is usually AHEAD of production. */
export function databaseMismatch(guardUrl: string, appUrl: string): string | null {
  let g: URL, a: URL;
  try {
    g = new URL(guardUrl);
    a = new URL(appUrl);
  } catch {
    return null;
  }
  const endpoint = (host: string) => host.toLowerCase().replace(/^([^.]+)-pooler\./, "$1.");
  if (endpoint(g.hostname) !== endpoint(a.hostname)) {
    return `${GUARD_VARIABLE} reads ${g.hostname}, but the app's DATABASE_URL is ${a.hostname}: the guard must read the database production runs on`;
  }
  if (g.pathname !== a.pathname) return `${GUARD_VARIABLE} names another database than the app's DATABASE_URL, on the same host`;
  return null;
}

/** A driver's error message with every piece of the connection string taken out but the host: the
 *  password wherever it appears, the user, the database and the query string as whole words (a
 *  database called "eve" must not turn "never" into "n***r"). */
export function redact(message: string, url: string): string {
  let out = message.split(url).join("<connection string>");
  try {
    const u = new URL(url);
    for (const p of new Set([u.password, safeDecode(u.password)])) if (p) out = out.split(p).join("***");
    const words = [u.username, safeDecode(u.username), u.pathname.slice(1), safeDecode(u.pathname.slice(1)), u.search.slice(1)];
    for (const w of [...new Set(words)].filter(Boolean).sort((a, b) => b.length - a.length)) {
      const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      out = out.replace(new RegExp(`(?<![A-Za-z0-9_])${escaped}(?![A-Za-z0-9_])`, "g"), "***");
    }
  } catch {
    // Not a URL: only the whole string was a secret, and it is gone.
  }
  return out;
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** A failed connection or query, in words, from the driver's error code. */
export function explainError(code: string | undefined): string {
  switch (code) {
    case "ECONNREFUSED":
      return "nothing is listening at that address";
    case "ENOTFOUND":
    case "EAI_AGAIN":
      return "the host name does not resolve";
    case "ETIMEDOUT":
    case "CONNECT_TIMEOUT":
      return "the connection timed out";
    case "28P01":
    case "28000":
      return "the role or its password was refused";
    case "3D000":
      return "no database of that name";
    case "42501":
      return `the role may not read ${MIGRATIONS_SCHEMA}.${MIGRATIONS_TABLE} (it needs USAGE on schema ${MIGRATIONS_SCHEMA} and SELECT on the table)`;
    case "42P01":
    case "3F000":
      return `the database has no ${MIGRATIONS_SCHEMA}.${MIGRATIONS_TABLE} (never migrated, or the wrong database)`;
    default:
      return "the check could not read the database";
  }
}

// The pure half of the deploy guard (EVE-164): does the production database hold every migration this
// build's journal names? scripts/deploy-guard.ts reads the two sides and prints what this returns;
// scripts/deploy-guard.check.ts (`check:deploy-guard`) holds it, and the runner itself, to its cases.
//
// How drizzle decides, read off drizzle-orm 0.45 (pg-core/dialect.js `migrate`, migrator.js
// `readMigrationFiles`) — `drizzle-kit migrate` runs the postgres-js migrator over the same code:
//   · a journal entry's identity in the database is its `when`: the row it writes is
//     (hash = sha256 of the .sql file, created_at = `when`);
//   · it reads the newest row (`order by created_at desc limit 1`, where Postgres puts a NULL FIRST)
//     and applies an entry only when `when` > that row's created_at. An entry older than that and
//     never applied is skipped, on every run, without a word.
// So "the newest one matches" proves nothing: this compares the whole SET. Every journal `when` with
// no row of that created_at is missing, and the ones older than the newest row are named apart,
// because `npm run db:migrate:prod` cannot apply them.
//
// The hash never fails a build: rows written before .gitattributes forced LF (2026-11-28, 3c15abb3)
// carry the hash of a CRLF checkout, and a row inserted by hand carries whatever was typed. It is
// compared all the same, against the LF and the CRLF form of the file: a row whose hash is neither was
// edited after it ran (a warning), and an unknown row whose hash is a missing entry's file is the same
// migration renumbered after it was applied. ONLY that hash twin is "already applied": an unknown row
// with no twin says nothing about a missing entry, which stays db:migrate:prod's to apply. And the fix
// for a twin keeps an ORDER: moving its row to the new `when` makes that `when` the newest, so every
// other missing entry older than it is applied first, or drizzle-kit would skip it (`renumberOrder`).
//
// No message names a host. The repository is public and the build log is only as private as a Vercel
// setting, so the log says "the production database", and a driver's message loses its host, its
// addresses and its certificate names along with every piece of the connection string (`redact`).
import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { checkServerIdentity, type PeerCertificate } from "node:tls";
import { whyNotLocal } from "../lib/db/local-url";

/** One entry of drizzle/meta/_journal.json, the fields this reads. */
export type JournalEntry = { tag: string; when: number };

/** An entry with the sha256 of its .sql file in LF and in CRLF form (absent when not read). */
export type HashedEntry = JournalEntry & { hashes?: string[] };

/** One row of drizzle.__drizzle_migrations: created_at is a bigint, which postgres.js hands back as a string. */
export type AppliedRow = { created_at: string | number | null; hash?: string | null };

/** Where drizzle keeps its record: drizzle.config.ts sets no `migrations`, so the defaults. */
export const MIGRATIONS_SCHEMA = "drizzle";
export const MIGRATIONS_TABLE = "__drizzle_migrations";
export const MIGRATIONS_DIR = "drizzle";
export const JOURNAL_PATH = "drizzle/meta/_journal.json";

/** The Vercel environment variable holding the read-only role's connection string. */
export const GUARD_VARIABLE = "DEPLOY_GUARD_DATABASE_URL";

/** How long the whole check may take, connecting included, before the build fails. */
export const DEADLINE_MS = 15_000;

/** The decisions entry the messages point at. */
export const DOC_REF = 'docs/decisions/platform.md, "A production build refuses to deploy..."';

/** The flag for the run Ravid makes on his machine before a merge (`npm run deploy-guard:dry-run`). */
export const DRY_RUN_FLAG = "--dry-run";

/** The dry run's other argument: the .env.local to read (./.env.local when absent). Not `--env-file`:
 *  Node reads that one itself, wherever it stands in the command line. */
export const ENV_LOCAL_FLAG = "--env-local";

// ── The journal ─────────────────────────────────────────────────────────────────────────────────────

/** What is wrong with a parsed journal, or null. An empty one is wrong: it would "pass" anything. */
export function journalProblem(journal: unknown): string | null {
  const entries = (journal as { entries?: unknown } | null)?.entries;
  if (!Array.isArray(entries)) return `${JOURNAL_PATH} has no "entries" list`;
  if (entries.length === 0) return `${JOURNAL_PATH} names no migration at all`;
  for (const [i, e] of entries.entries()) {
    const { tag, when } = (e ?? {}) as { tag?: unknown; when?: unknown };
    if (typeof tag !== "string" || !tag) return `entry ${i} of ${JOURNAL_PATH} has no tag`;
    if (typeof when !== "number" || !Number.isFinite(when)) return `${tag} in ${JOURNAL_PATH} has no numeric "when"`;
  }
  return null;
}

/** sha256 of a migration file as drizzle hashes it, in its LF and its CRLF form. */
export function fileHashes(content: string): string[] {
  const lf = content.replace(/\r\n/g, "\n");
  const sha = (s: string) => createHash("sha256").update(s).digest("hex");
  return [sha(lf), sha(lf.replace(/\n/g, "\r\n"))];
}

/** The journal's entries with their files' hashes; `read` returns a file's text, or null when missing. */
export function hashedEntries(entries: JournalEntry[], read: (tag: string) => string | null): { entries: HashedEntry[]; absent: string[] } {
  const absent: string[] = [];
  const out = entries.map((e) => {
    const text = read(e.tag);
    if (text === null) absent.push(e.tag);
    return text === null ? { ...e } : { ...e, hashes: fileHashes(text) };
  });
  return { entries: out, absent };
}

// ── The comparison ──────────────────────────────────────────────────────────────────────────────────

export interface MigrationGap {
  /** Journal entries the database has no row for, in journal order. */
  missing: HashedEntry[];
  /** Of `missing`, those older than the newest applied row: drizzle-kit migrate SKIPS them. */
  skipped: HashedEntry[];
  /** Rows whose created_at no journal entry has (the database holds a migration this checkout lacks). */
  unknown: { createdAt: number; hash: string | null }[];
  /** Missing entries whose file hash IS an unknown row's hash: the same SQL, applied under an old `when`. */
  renumbered: { tag: string; when: number; appliedAt: number }[];
  /** Applied entries whose row's hash matches neither form of the file (a warning, never a failure). */
  changed: string[];
  /** Rows with no created_at: drizzle-kit migrate would read one as the newest and run everything again. */
  nulls: number;
  /** The newest created_at in the database, or null when it has no dated rows. */
  newest: number | null;
  /** Rows in the database. */
  applied: number;
}

export function migrationGap(entries: HashedEntry[], rows: AppliedRow[]): MigrationGap {
  const byWhen = new Map<number, (string | null)[]>();
  let nulls = 0;
  for (const r of rows) {
    if (r.created_at === null || r.created_at === undefined || r.created_at === "") {
      nulls++;
      continue;
    }
    const n = Number(r.created_at);
    if (!Number.isFinite(n)) {
      nulls++;
      continue;
    }
    byWhen.set(n, [...(byWhen.get(n) ?? []), r.hash ?? null]);
  }
  const whens = [...byWhen.keys()];
  const newest = whens.length ? Math.max(...whens) : null;
  const known = new Set(entries.map((e) => e.when));
  const missing = entries.filter((e) => !byWhen.has(e.when));
  const unknown = whens
    .filter((n) => !known.has(n))
    .sort((a, b) => a - b)
    .flatMap((createdAt) => byWhen.get(createdAt)!.map((hash) => ({ createdAt, hash })));
  const renumbered = missing.flatMap((e) => {
    const twin = unknown.find((u) => u.hash && e.hashes?.includes(u.hash));
    return twin ? [{ tag: e.tag, when: e.when, appliedAt: twin.createdAt }] : [];
  });
  const changed = entries
    .filter((e) => e.hashes && byWhen.has(e.when))
    .filter((e) => {
      const hashes = byWhen.get(e.when)!.filter((h): h is string => !!h);
      return hashes.length > 0 && !hashes.some((h) => e.hashes!.includes(h));
    })
    .map((e) => e.tag);
  return {
    missing,
    skipped: missing.filter((e) => newest !== null && e.when < newest),
    unknown,
    renumbered,
    changed,
    nulls,
    newest,
    applied: rows.length,
  };
}

const day = (when: number) => new Date(when).toISOString().slice(0, 16).replace("T", " ");
/** A created_at as the number to type in SQL, with its date for a person. */
const stamp = (n: number) => `${n}, ${day(n)}`;
const tags = (list: { tag: string }[]) => list.map((e) => e.tag).join(", ");

/** The order a renumbering's fix must keep. Moving an ALREADY APPLIED row to its new `when` makes that
 *  `when` the newest, and drizzle-kit migrate then SKIPS every missing migration older than it. So the
 *  missing entries that are neither skipped nor renumbered split in two: `first`, older than the newest
 *  new `when` among the renumbered, to apply BEFORE any UPDATE (each is newer than every row today, so
 *  it still can be); and `after`, newer, for db:migrate:prod once the rows are moved. Both tools print it. */
export function renumberOrder(gap: Pick<MigrationGap, "missing" | "skipped" | "renumbered">): { first: HashedEntry[]; after: HashedEntry[] } {
  if (!gap.renumbered.length) return { first: [], after: [] };
  const aside = new Set([...gap.skipped.map((e) => e.tag), ...gap.renumbered.map((r) => r.tag)]);
  const top = Math.max(...gap.renumbered.map((r) => r.when));
  const plain = gap.missing.filter((e) => !aside.has(e.tag));
  return { first: plain.filter((e) => e.when < top), after: plain.filter((e) => e.when > top) };
}

/** The line for `first`, shared with db:migrate:prod. From this checkout db:migrate:prod refuses (a
 *  renumbered entry is listed), so it names the two ways that work. */
export function applyFirstLine(first: JournalEntry[], renumbered: JournalEntry[]): string {
  const one = first.length === 1;
  return (
    `Apply ${tags(first)} FIRST, before any UPDATE: moving a row to its new \`when\` makes every missing migration older than that \`when\` SKIPPED. ` +
    `Apply ${one ? "it" : "them"} with \`npm run db:migrate:prod\` from a checkout whose journal holds ${one ? "it" : "them"} but not ${tags(renumbered)} ` +
    `(for example the commit that merged ${first[first.length - 1].tag}), or as ${one ? "its" : "each one's"} SQL and row by hand (${DOC_REF}).`
  );
}

/** The message for rows with no created_at, shared with db:migrate:prod (which refuses on them too). */
export function nullRowsLine(nulls: number): string {
  return (
    `${nulls} row(s) of ${MIGRATIONS_SCHEMA}.${MIGRATIONS_TABLE} have no created_at. drizzle-kit migrate reads such a row ` +
    `as the newest and would run every migration again. Give each the \`when\` of the migration it records (match its hash), by hand: ${DOC_REF}.`
  );
}

/** What the build log says for a gap, and whether the build goes on.
 *
 *  Only a missing entry with a hash TWIN (an unknown row whose hash is the entry's file) is "already
 *  applied", and only it is kept from db:migrate:prod. Any other missing entry is db:migrate:prod's to
 *  apply, unknown rows or not: an unknown row with no twin is a branch's migration applied before its
 *  merge, or the old row of a renumbering whose SQL changed, and telling those apart from a plain slip
 *  is what a failed run ("already exists", one transaction, nothing changed) does. Advice that held a
 *  plain slip back would have someone record a migration that never ran. */
export function verdict(gap: MigrationGap, total: number): { ok: boolean; lines: string[] } {
  const lines: string[] = [];
  for (const tag of gap.changed) {
    lines.push(
      `deploy guard: warning - the applied row of ${tag} has a hash that matches neither the LF nor the CRLF form of ` +
        `${MIGRATIONS_DIR}/${tag}.sql: the file was edited after it ran, or the row was written by hand. Not a failure.`,
    );
  }
  if (gap.nulls) {
    lines.push(`deploy guard: STOP - ${nullRowsLine(gap.nulls)}`);
    return { ok: false, lines };
  }
  const twinRows = new Set(gap.renumbered.map((r) => r.appliedAt));
  const strangers = gap.unknown.filter((u) => !twinRows.has(u.createdAt));
  const strangerList = strangers.map((u) => stamp(u.createdAt)).join("; ");
  if (!gap.missing.length) {
    if (gap.unknown.length) {
      lines.push(
        `deploy guard: note - the database holds ${gap.unknown.length} migration(s) this checkout's journal does not name ` +
          `(created_at ${gap.unknown.map((u) => stamp(u.createdAt)).join("; ")}). A branch's migration applied before its merge; nothing to do.`,
      );
    }
    lines.push(`deploy guard: all ${total} migrations in ${JOURNAL_PATH} are applied to production. Building.`);
    return { ok: true, lines };
  }

  const skipped = new Set(gap.skipped.map((e) => e.tag));
  const renumbered = new Map(gap.renumbered.map((r) => [r.tag, r]));
  lines.push(
    `deploy guard: STOP - the production database lacks ${gap.missing.length} of the ${total} migrations this build's code expects:`,
  );
  for (const e of gap.missing) {
    const r = renumbered.get(e.tag);
    lines.push(
      r
        ? `  ${e.tag}  (when ${stamp(e.when)}) - ALREADY APPLIED under an older \`when\`: its row has created_at ${stamp(r.appliedAt)}, ` +
            "and its hash is this file's (the same SQL)"
        : skipped.has(e.tag)
          ? `  ${e.tag}  (when ${day(e.when)}) - and drizzle-kit migrate will SKIP it: it is older than the newest applied migration (${day(gap.newest!)})`
          : `  ${e.tag}  (when ${day(e.when)})`,
    );
  }
  const plain = gap.missing.filter((e) => !skipped.has(e.tag) && !renumbered.has(e.tag));
  if (renumbered.size) {
    const { first, after } = renumberOrder(gap);
    lines.push(
      "Do NOT run db:migrate:prod from this commit's checkout while an ALREADY APPLIED one is listed: its statements already ran, a second run fails, and db:migrate:prod refuses.",
    );
    if (first.length) lines.push(applyFirstLine(first, gap.renumbered));
    lines.push(
      `${first.length ? "Only then move" : "Move"} each ALREADY APPLIED row to its new \`when\` by hand, one UPDATE (${DOC_REF})` +
        (after.length ? `; then run \`npm run db:migrate:prod\` from this commit's checkout for ${tags(after)}` : "") +
        "; then redeploy this deployment in Vercel.",
    );
  } else if (plain.length) {
    lines.push("Run `npm run db:migrate:prod` from this commit's checkout, then redeploy this deployment in Vercel.");
  }
  if (strangers.length) {
    lines.push(
      `The database also holds ${strangers.length} migration(s) the journal does not name (created_at ${strangerList}): usually a branch's ` +
        "migration applied before its merge." +
        (plain.length
          ? ` If db:migrate:prod fails with "already exists" (one transaction: it changes nothing), one of them is a migration listed above, ` +
            `renumbered after it ran with its SQL changed: ${DOC_REF}.`
          : ""),
    );
  }
  if (gap.skipped.length) {
    lines.push(`A skipped migration is not applied by db:migrate:prod. What to do: ${DOC_REF}.`);
  }
  lines.push("The build is refused so that no code reading a table or column production lacks goes live (EVE-164).");
  return { ok: false, lines };
}

// ── When a build checks ─────────────────────────────────────────────────────────────────────────────

export type GuardMode = { action: "run"; note?: string } | { action: "skip"; why: string } | { action: "stop"; why: string };

/** Only a Vercel PRODUCTION build checks. The guard's own variable exists only in Vercel's Production
 *  environment, so it marks one too, when the system variables (VERCEL_ENV) are not exposed. */
export function guardMode(env: Record<string, string | undefined>): GuardMode {
  const vercelEnv = env.VERCEL_ENV?.trim();
  if (vercelEnv === "production") return { action: "run" };
  if (vercelEnv) return { action: "skip", why: `VERCEL_ENV is "${vercelEnv}", and only a production build is checked` };
  if (env[GUARD_VARIABLE]?.trim()) {
    return {
      action: "run",
      note:
        `VERCEL_ENV is not set but ${GUARD_VARIABLE} is, and it exists only in Vercel's Production environment: checking as production ` +
        '(turn on "Automatically expose System Environment Variables" in the Vercel project)',
    };
  }
  if (env.VERCEL?.trim()) {
    return {
      action: "stop",
      why:
        "VERCEL is set but VERCEL_ENV is not, so this build cannot tell whether it is production. Turn on " +
        '"Automatically expose System Environment Variables" in the Vercel project\'s settings, then redeploy',
    };
  }
  return { action: "skip", why: "VERCEL_ENV is not set (a local or CI build), and only a Vercel production build is checked" };
}

/** The runner's arguments. A build passes none. The dry run is `--dry-run`, with `--env-local <path>`
 *  when the .env.local to read is not ./.env.local (the main checkout's, from a worktree of a branch).
 *  Anything else is refused, and never printed (it could be a pasted connection string): a build reads
 *  no file, and an argument the guard ignored would only look as if it did something. */
export function guardArgs(argv: string[]): { dryRun: boolean; envLocal: string | null; problem?: string } {
  let dryRun = false;
  let envLocal: string | null = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === DRY_RUN_FLAG) dryRun = true;
    else if (a === ENV_LOCAL_FLAG || a.startsWith(`${ENV_LOCAL_FLAG}=`)) {
      const value = a === ENV_LOCAL_FLAG ? argv[++i] : a.slice(ENV_LOCAL_FLAG.length + 1);
      if (!value?.trim() || value.startsWith("--")) return { dryRun, envLocal, problem: `${ENV_LOCAL_FLAG} needs the path of a .env.local after it` };
      envLocal = value;
    } else {
      return { dryRun, envLocal, problem: `the guard was handed an argument it does not take (not printed); it takes ${DRY_RUN_FLAG} and ${ENV_LOCAL_FLAG} <path> only` };
    }
  }
  if (envLocal !== null && !dryRun) return { dryRun, envLocal, problem: `${ENV_LOCAL_FLAG} belongs to ${DRY_RUN_FLAG}: a build reads no .env.local` };
  return { dryRun, envLocal };
}

/** `--dry-run`: the production check, run by hand on Ravid's machine before a merge, with a .env.local
 *  read and its PROD_DATABASE_URL standing in for the DATABASE_URL Vercel gives a production build. It
 *  can only check MORE (it never skips), and it is refused inside any build, so a `--dry-run` left in
 *  the `build` script fails every build instead of passing one. Why it is refused as a build, or null.
 *  `env` is the process's own environment, read BEFORE any file is loaded: a build sets these three
 *  there, and a file written by `vercel env pull` holds VERCEL and VERCEL_ENV, which must not make a
 *  run by hand look like a build. */
export function dryRunInBuild(env: Record<string, string | undefined>): string | null {
  const inBuild = ["VERCEL", "VERCEL_ENV", "CI"].filter((k) => env[k]?.trim());
  if (!inBuild.length) return null;
  return `${DRY_RUN_FLAG} is for a run by hand before a merge, and this is a build (${inBuild.join(", ")} set). A build runs the guard without it`;
}

/** After the .env.local is loaded: why the dry run cannot go on, or null. */
export function dryRunProblem(env: Record<string, string | undefined>): string | null {
  if (!env.PROD_DATABASE_URL?.trim()) {
    return `${DRY_RUN_FLAG} reads PROD_DATABASE_URL (from the .env.local) as the app's production DATABASE_URL, and it is not set`;
  }
  return null;
}

/** The prompt for the guard's value, when the dry run has none: typed or pasted, never shown. */
export const DRY_RUN_PROMPT = `${GUARD_VARIABLE}, the value you are about to put in Vercel (paste it; nothing is shown), then Enter: `;

/** The dry run's message when the value is not set and there is no terminal to type it in unseen. It
 *  never falls back to an echoing read. */
export function dryRunNoPromptLines(): string[] {
  return [
    `deploy guard: STOP - ${GUARD_VARIABLE} is not set, and there is no terminal to type it in unseen (stdin is not a`,
    "TTY, or cannot be put in raw mode: Git Bash's own window hands Node a pipe). Run it from PowerShell, Windows Terminal",
    "or VS Code's terminal, where it asks for the value without showing it.",
  ];
}

/** The hidden prompt's keys: what one raw-mode chunk does to what is typed so far. Enter ends it;
 *  Ctrl+C, or Ctrl+D on an empty line, cancels; Backspace takes one character back; an escape sequence
 *  (an arrow key, a bracketed-paste marker) and any other control character are dropped, so a pasted
 *  value ending in a newline is read whole. */
export function hiddenKeys(value: string, chunk: string): { value: string; end?: "enter" | "cancel" } {
  const keys = chunk.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, "").replace(/\x1b[\s\S]?/g, "");
  let typed = value;
  for (const ch of keys) {
    if (ch === "\r" || ch === "\n") return { value: typed, end: "enter" };
    if (ch === "\u0003" || (ch === "\u0004" && !typed)) return { value: "", end: "cancel" };
    if (ch === "\u007f" || ch === "\b") typed = [...typed].slice(0, -1).join("");
    else if (ch >= " ") typed += ch;
  }
  return { value: typed };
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

// ── The connection string ───────────────────────────────────────────────────────────────────────────

/** Is this a postgres:// connection string at all? */
export function isPostgresUrl(url: string): boolean {
  try {
    return /^postgres(ql)?:$/.test(new URL(url).protocol);
  } catch {
    return false;
  }
}

/** This machine, as lib/db/local-url.ts answers it for every script (the driver's reading AND WHATWG's,
 *  no second "@" or ","): the one place a connection without TLS is allowed. */
const isLocal = (url: string) => whyNotLocal(url) === null;
const sslModeOf = (u: URL) => (u.searchParams.get("sslmode") ?? u.searchParams.get("ssl") ?? "").trim().toLowerCase();
/** The sslmode (or ssl) values that ask for less than verified TLS. lib/env/groups.ts refuses the same
 *  ones, and check:deploy-guard holds the two to each other. */
export const PLAIN_TLS_MODES: readonly string[] = ["disable", "allow", "prefer", "false", "0", "no"];

/** A connection string that asks for less than verified TLS, or null. Only this machine may say "disable". */
export function sslProblem(url: string): string | null {
  const u = new URL(url);
  const mode = sslModeOf(u);
  if (PLAIN_TLS_MODES.includes(mode) && !isLocal(url)) {
    return `${GUARD_VARIABLE} asks for sslmode=${mode}: the guard connects only with verified TLS. Use sslmode=verify-full`;
  }
  return null;
}

/** postgres.js's `ssl` as an object: the certificate checked against Node's CA store
 *  (`rejectUnauthorized`), and its name against THIS host. postgres.js's own "verify-full" leaves the
 *  name to Node, which, for a host given as an IP address (no SNI), checks it against "localhost"
 *  instead: seen locally, a certificate for localhost passed for 127.0.0.1. */
export type VerifiedTls = { rejectUnauthorized: true; checkServerIdentity: (servername: string, cert: PeerCertificate) => Error | undefined };

/** What the guard hands postgres.js: the parts of the URL, never the URL itself, so a query parameter
 *  (Neon's `channel_binding`, `options`) never becomes a startup parameter the server refuses. TLS is
 *  ALWAYS verified, whatever the URL's sslmode says (an option beats the URL in postgres.js). The one
 *  exception is this machine, when its URL says disable. */
export function connectionOptions(url: string): {
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
  ssl: VerifiedTls | false;
} {
  const u = new URL(url);
  const host = u.hostname.replace(/^\[|\]$/g, "");
  return {
    host,
    port: u.port ? Number(u.port) : 5432,
    database: safeDecode(u.pathname.slice(1)),
    username: safeDecode(u.username),
    password: safeDecode(u.password),
    ssl:
      isLocal(url) && sslModeOf(u) === "disable"
        ? false
        : { rejectUnauthorized: true, checkServerIdentity: (_servername, cert) => checkServerIdentity(host, cert) },
  };
}

/** A second "@" or a "," in the authority: WHATWG and postgres.js then read different hosts (the last
 *  "@" against the first, and a fail-over list), so a comparison by one reading proves nothing about
 *  where the other connects. An "@" or "," a password needs is written percent-encoded. */
function namesManyHosts(url: string): boolean {
  const authority = url.slice(url.indexOf("://") + 3).split(/[?/]/)[0];
  return authority.split("@").length > 2 || authority.includes(",");
}

/** Does the guard read the database the app runs on? Neon's pooled and direct hosts of one endpoint
 *  differ only by `-pooler` in the first label, so those match. A reason, naming no host, when they do
 *  not, or when the app's DATABASE_URL is missing or no URL: then nothing says which database
 *  production runs on, and develop's host here would pass every build (develop is usually AHEAD of
 *  production). */
export function databaseMismatch(guardUrl: string, appUrl: string | undefined): string | null {
  if (!appUrl?.trim()) return `DATABASE_URL is not set in this build, so nothing shows that ${GUARD_VARIABLE} reads production's database`;
  let g: URL, a: URL;
  try {
    g = new URL(guardUrl);
  } catch {
    return `${GUARD_VARIABLE} is not a URL`;
  }
  try {
    a = new URL(appUrl.trim());
  } catch {
    return `DATABASE_URL is not a URL, so nothing shows that ${GUARD_VARIABLE} reads production's database`;
  }
  for (const [name, url] of [[GUARD_VARIABLE, guardUrl], ["DATABASE_URL", appUrl.trim()]] as const) {
    if (namesManyHosts(url)) {
      return `${name} names more than one host (a second "@" or a "," before the path), so nothing shows which database it reaches; write an "@" or "," in the password percent-encoded`;
    }
  }
  const endpoint = (host: string) => host.toLowerCase().replace(/^([^.]+)-pooler\./, "$1.");
  if (endpoint(g.hostname) !== endpoint(a.hostname)) {
    return (
      `${GUARD_VARIABLE} and the app's DATABASE_URL name different endpoints (neither host is printed: compare the two in Vercel). ` +
      "The guard must read the database production runs on"
    );
  }
  if (safeDecode(g.pathname) !== safeDecode(a.pathname)) return `${GUARD_VARIABLE} names another database than the app's DATABASE_URL, on the same endpoint`;
  return null;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A driver's error message with every piece of the connection string taken out, the host too: the
 *  password wherever it appears; the host, its endpoint and its pooled or direct twin; the user, the
 *  database and the query string as whole words (a database called "eve" must not turn "never" into
 *  "n***r"); and any IP address and certificate name, which are the host by another name. */
export function redact(message: string, url: string): string {
  let out = message.split(url).join("<connection string>");
  try {
    const u = new URL(url);
    for (const p of new Set([u.password, safeDecode(u.password)])) if (p) out = out.split(p).join("***");
    const host = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    if (host && isIP(host)) out = out.replace(new RegExp(escapeRe(host), "gi"), "<host>");
    else if (host) {
      const [label, ...rest] = host.split(".");
      const bare = label.replace(/-pooler$/, "");
      const domain = rest.length ? `.${rest.join(".")}` : "";
      const names = [host, `${bare}${domain}`, `${bare}-pooler${domain}`, ...(rest.length ? [label, bare] : [])];
      for (const n of [...new Set(names)].sort((a, b) => b.length - a.length)) {
        out = out.replace(new RegExp(escapeRe(n), "gi"), "<host>");
      }
    }
    const words = [u.username, safeDecode(u.username), u.pathname.slice(1), safeDecode(u.pathname.slice(1)), u.search.slice(1)];
    for (const w of [...new Set(words)].filter(Boolean).sort((a, b) => b.length - a.length)) {
      out = out.replace(new RegExp(`(?<![A-Za-z0-9_])${escapeRe(w)}(?![A-Za-z0-9_])`, "g"), "***");
    }
  } catch {
    // Not a URL: only the whole string was a secret, and it is gone.
  }
  return out
    .replace(/DNS:[^\s,]+/g, "DNS:<name>")
    .replace(/(?<![\w.])\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?(?![\w.])/g, "<address>")
    .replace(/(?<![\w:])\[?(?:[0-9a-f]{0,4}:){2,7}[0-9a-f]{0,4}\]?(?::\d+)?(?![\w:])/gi, "<address>");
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
    case "ECONNRESET":
      return "the server closed the connection (one that does not offer TLS does that: the guard requires it)";
    case "ENOTFOUND":
    case "EAI_AGAIN":
      return "the host name does not resolve";
    case "ETIMEDOUT":
    case "CONNECT_TIMEOUT":
      return "the connection timed out";
    case "DEPTH_ZERO_SELF_SIGNED_CERT":
    case "SELF_SIGNED_CERT_IN_CHAIN":
    case "UNABLE_TO_VERIFY_LEAF_SIGNATURE":
    case "UNABLE_TO_GET_ISSUER_CERT_LOCALLY":
    case "CERT_HAS_EXPIRED":
    case "ERR_TLS_CERT_ALTNAME_INVALID":
      return "the server's TLS certificate is not trusted for that host";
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

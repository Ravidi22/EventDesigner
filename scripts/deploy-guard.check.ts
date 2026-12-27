// npm run check:deploy-guard — the deploy guard (EVE-164), both halves.
//
//   · the comparison (./deploy-guard-core.ts): every applied, one missing, one skipped out of order,
//     the database ahead, a renumbered migration (and an unknown row that is NOT one, and a slip older
//     than a renumbered one's new `when`, which must go FIRST), an edited file, a row with no
//     created_at, a bad journal; when a build checks; the dry run's rules, its arguments and the keys
//     of its unseen prompt; the TLS
//     rules, and that env:check refuses the same sslmodes; that no line carries the connection string
//     or the host;
//   · the RUNNER (./deploy-guard.ts), spawned as the build spawns it, for its exit codes: every
//     refusal that needs no network, the dry run's refusals, and, against a fake Postgres on this
//     machine's loopback that answers the one query, a pass, a missing migration, a renumbered one
//     (alone, and with an older slip), a slip beside an unknown row, a row with no created_at, an
//     edited file, a permission error, a journal naming a file that is not there, a server that does
//     not offer TLS, and the dry run itself (a `vercel env pull` file, --env-local, a piped stdin that
//     must not be read). A refusal that prints STOP and exits 0 would let the deploy through with CI
//     green, so the exit code is the assertion;
//   · scripts/db-migrate.ts --status against the same fake: up to date, a row with no created_at, a
//     renumbered migration (alone, and with an older slip), and the slip beside an unknown row;
//   · that the guard's constants still say what drizzle.config.ts and package.json do.
import { spawn } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, mkdirSync, writeFileSync } from "node:fs";
import net from "node:net";
import type { PeerCertificate } from "node:tls";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { judgeEnv } from "../lib/env/groups";
import {
  DRY_RUN_FLAG,
  ENV_LOCAL_FLAG,
  GUARD_VARIABLE,
  JOURNAL_PATH,
  PLAIN_TLS_MODES,
  connectionOptions,
  databaseMismatch,
  dryRunInBuild,
  dryRunProblem,
  explainError,
  fileHashes,
  guardArgs,
  guardMode,
  hashedEntries,
  hiddenKeys,
  isPostgresUrl,
  journalProblem,
  migrationGap,
  missingVariableLines,
  redact,
  renumberOrder,
  sslProblem,
  verdict,
  type AppliedRow,
  type HashedEntry,
  type JournalEntry,
} from "./deploy-guard-core";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

const journal: HashedEntry[] = [
  { tag: "0000_baseline", when: 1786699544278, hashes: fileHashes("create table a();\n") },
  { tag: "0001_appointments", when: 1786828466024, hashes: fileHashes("create table b();\n") },
  { tag: "0002_suppliers", when: 1786834074565, hashes: fileHashes("create table c();\n") },
  { tag: "0003_billing", when: 1793356172799, hashes: fileHashes("create table d();\n") },
];
const lfHash = (e: HashedEntry) => e.hashes![0];
/** Rows as postgres.js returns them: created_at a bigint, so a string. */
const rowOf = (e: HashedEntry, createdAt = e.when): AppliedRow => ({ created_at: String(createdAt), hash: lfHash(e) });
const all = journal.map((e) => rowOf(e));
const text = (lines: string[]) => lines.join("\n");

// ═══ the comparison ═══════════════════════════════════════════════════════════════════════════════════

// ── every journal entry applied ──────────────────────────────────────────────────────────────────────
{
  const gap = migrationGap(journal, all);
  const v = verdict(gap, journal.length);
  assert(gap.missing.length === 0 && gap.skipped.length === 0 && gap.unknown.length === 0 && gap.changed.length === 0, "all applied: nothing missing, skipped, unknown or changed");
  assert(v.ok && /all 4 migrations/.test(text(v.lines)), "…and the build goes on, saying how many it checked");
  assert(migrationGap(journal, journal.map((e) => ({ created_at: e.when, hash: lfHash(e) }))).missing.length === 0, "a created_at handed back as a number matches too");
  const crlf = journal.map((e) => ({ created_at: String(e.when), hash: e.hashes![1] }));
  assert(migrationGap(journal, crlf).changed.length === 0, "a row written from a CRLF checkout (before 2026-11-28) hashes like the file's CRLF form: no warning");
}

// ── the newest one missing ───────────────────────────────────────────────────────────────────────────
{
  const gap = migrationGap(journal, all.slice(0, 3));
  const v = verdict(gap, journal.length);
  assert(gap.missing.map((e) => e.tag).join() === "0003_billing" && gap.skipped.length === 0, "the newest unapplied: missing, and not skipped (db:migrate:prod applies it)");
  assert(!v.ok && text(v.lines).includes("0003_billing") && text(v.lines).includes("db:migrate:prod"), "…the build stops, naming the tag and the command");
  assert(!text(v.lines).includes("SKIP"), "…and does not call it skipped");
}

// ── one in the middle never applied: drizzle-kit migrate skips it for ever ─────────────────────────
{
  const gap = migrationGap(journal, [all[0], all[2], all[3]]);
  const v = verdict(gap, journal.length);
  assert(gap.missing.map((e) => e.tag).join() === "0001_appointments", "a middle entry with no row is missing, though the newest matches");
  assert(gap.skipped.map((e) => e.tag).join() === "0001_appointments", "…and named as skipped (older than the newest applied)");
  assert(!v.ok && /0001_appointments.*SKIP/.test(text(v.lines)), "…the build stops, saying drizzle-kit migrate will skip it");
  assert(!text(v.lines).includes("Run `npm run db:migrate:prod`") && text(v.lines).includes("docs/decisions/platform.md"), "…and, with nothing db:migrate:prod could apply, points at the decision instead of the command");
}

// ── both at once: one skipped, one merely pending ──────────────────────────────────────────────────────
{
  const gap = migrationGap(journal, [all[0], all[2]]);
  const v = verdict(gap, journal.length);
  assert(gap.missing.map((e) => e.tag).join() === "0001_appointments,0003_billing" && gap.skipped.map((e) => e.tag).join() === "0001_appointments", "a skipped one and a pending one are both missing, only the older skipped");
  assert(/lacks 2 of the 4/.test(text(v.lines)) && text(v.lines).includes("db:migrate:prod") && text(v.lines).includes("docs/decisions/platform.md"), "…and the log says both what to run and where the skipped one is explained");
}

// ── the database ahead of the journal (a branch's migration applied before its merge) ────────────────
{
  const ahead = 1797795721823;
  const gap = migrationGap(journal, [...all, { created_at: String(ahead), hash: "f".repeat(64) }]);
  const v = verdict(gap, journal.length);
  assert(gap.missing.length === 0 && gap.unknown.map((u) => u.createdAt).join() === String(ahead), "a row no journal entry names is unknown, not missing");
  assert(v.ok && /note - the database holds 1 migration.*nothing to do/.test(text(v.lines)), "…and the build goes on, with a note");
}

// ── a migration applied, then renumbered (production migrated from the branch; another PR merged first) ─
{
  const old = 1793000000000; // its first `when`, older than 0003's
  const rows = [all[0], all[1], all[2], rowOf(journal[3], old)];
  const gap = migrationGap(journal, rows);
  const v = verdict(gap, journal.length);
  assert(gap.renumbered.map((r) => `${r.tag}@${r.appliedAt}`).join() === `0003_billing@${old}`, "an unknown row hashing like a missing entry's file: the same migration, renumbered");
  assert(!v.ok && /0003_billing.*ALREADY APPLIED/.test(text(v.lines)), "…the build stops, saying it is already applied");
  assert(/Do NOT run db:migrate:prod/.test(text(v.lines)) && !text(v.lines).includes("nothing to do") && !text(v.lines).includes("Run `npm run db:migrate:prod`"), "…warns off db:migrate:prod, and drops \"nothing to do\"");
  assert(text(v.lines).includes(`created_at ${old}`) && text(v.lines).includes(`when ${journal[3].when}`) && /one UPDATE/.test(text(v.lines)), "…and gives both numbers the UPDATE needs: the row's created_at and the new when");
}

// ── an unknown row beside a missing entry, NO hash twin: an ordinary slip, db:migrate:prod's ─────────
// The reviewer's case (PR #117 re-review): 0040 and 0041 applied, 0041's row from before a renumbering
// kept, 0042 merged and never run. Advice to hold 0042 back and "record" it would ship code without
// its columns. Only a hash twin is already applied.
{
  const leftover = 1786830000000; // an old created_at of 0002, which is applied under its new `when` too
  const rows = [all[0], all[1], all[2], rowOf(journal[2], leftover)];
  const gap = migrationGap(journal, rows);
  const v = verdict(gap, journal.length);
  assert(gap.renumbered.length === 0 && gap.missing.map((e) => e.tag).join() === "0003_billing", "the slip beside a leftover row: missing, and no twin (the leftover's hash is an APPLIED entry's)");
  assert(!v.ok && text(v.lines).includes("Run `npm run db:migrate:prod`"), "…the build stops and says to run db:migrate:prod");
  assert(!/Do NOT run/.test(text(v.lines)) && !/ALREADY APPLIED/.test(text(v.lines)) && !/record it/.test(text(v.lines)), "…never \"do not run\", never \"already applied\", never \"record it by hand\"");
  assert(/also holds 1 migration\(s\) the journal does not name/.test(text(v.lines)) && /"already exists"/.test(text(v.lines)) && !text(v.lines).includes("nothing to do"), "…naming the unknown row, and what a failed run (\"already exists\") would mean");
  const blind = verdict(migrationGap(journal, [all[0], all[1], all[2], { created_at: String(leftover), hash: "0".repeat(64) }]), journal.length);
  assert(!blind.ok && text(blind.lines).includes("Run `npm run db:migrate:prod`") && !/Do NOT run/.test(text(blind.lines)), "an unknown row whose hash matches nothing: db:migrate:prod too");
}

// ── a renumbered one AND a NEWER slip: the row moved first, then db:migrate:prod for the slip ─────────
{
  const old = 1786830000000;
  const v = verdict(migrationGap(journal, [all[0], all[1], rowOf(journal[2], old)]), journal.length);
  assert(!v.ok && /0002_suppliers.*ALREADY APPLIED/.test(text(v.lines)) && !/0003_billing.*ALREADY APPLIED/.test(text(v.lines)), "a twin and a newer slip together: only the twin is already applied");
  assert(
    /Do NOT run db:migrate:prod from this commit's checkout while/.test(text(v.lines)) &&
      /then run `npm run db:migrate:prod` from this commit's checkout for 0003_billing/.test(text(v.lines)) &&
      !/FIRST/.test(text(v.lines)),
    "…move its row first, then db:migrate:prod for the slip (newer than the new `when`: nothing goes before the UPDATE)",
  );
}

// ── a renumbered one AND an OLDER slip: the slip FIRST, or the UPDATE leaves it skipped (review 3) ────
// PR A migrated on production from its branch; PR B merged first, unmigrated; A regenerated on top of
// master, so A's new `when` is newer than B's. Moving A's row first would make that `when` the newest,
// and drizzle-kit migrate would then skip B for good.
{
  const old = 1786830000000; // A's first `when`: after 0001, before B (0002)
  const gap = migrationGap(journal, [all[0], all[1], rowOf(journal[3], old)]);
  const v = verdict(gap, journal.length);
  const order = renumberOrder(gap);
  assert(
    gap.renumbered.map((r) => r.tag).join() === "0003_billing" && gap.skipped.length === 0 && order.first.map((e) => e.tag).join() === "0002_suppliers" && order.after.length === 0,
    "a renumbered entry and a slip older than its new `when`: the slip goes first",
  );
  const firstAt = v.lines.findIndex((l) => /Apply 0002_suppliers FIRST, before any UPDATE/.test(l));
  const updateAt = v.lines.findIndex((l) => /one UPDATE/.test(l));
  assert(!v.ok && firstAt !== -1 && updateAt > firstAt && /^Only then move/.test(v.lines[updateAt]), "…the log says to apply it FIRST, and only then the UPDATE");
  assert(
    /a checkout whose journal holds it but not 0003_billing \(for example the commit that merged 0002_suppliers\)/.test(text(v.lines)) && /its SQL and row by hand/.test(text(v.lines)),
    "…and the two ways that work (db:migrate:prod refuses from this checkout): an older checkout, or by hand",
  );
  assert(!/from this commit's checkout for/.test(text(v.lines)), "…with nothing left for db:migrate:prod after the UPDATE");
  const moved = rowOf(journal[3]);
  assert(migrationGap(journal, [all[0], all[1], all[2], moved]).missing.length === 0, "…followed in that order (the slip applied, then the row moved), nothing is missing");
  assert(migrationGap(journal, [all[0], all[1], moved]).skipped.map((e) => e.tag).join() === "0002_suppliers", "…the other way round the slip is SKIPPED: why the order is in the log");
  const next = verdict(migrationGap(journal, [all[0], all[1], all[2], rowOf(journal[3], old)]), journal.length);
  assert(!/FIRST/.test(text(next.lines)) && /^Move each ALREADY APPLIED row/m.test(text(next.lines)), "…and once the slip is applied, the log asks for the UPDATE alone");
}

// ── an applied file edited afterwards: a warning, never a failure ─────────────────────────────────────
{
  const rows = all.map((r, i) => (i === 1 ? { ...r, hash: "e".repeat(64) } : r));
  const v = verdict(migrationGap(journal, rows), journal.length);
  assert(v.ok && /warning - the applied row of 0001_appointments has a hash that matches neither/.test(text(v.lines)), "a row whose hash is neither form of its file: warned, and the build goes on");
  assert(migrationGap(journal, all.map((r) => ({ ...r, hash: null }))).changed.length === 0, "a row with no hash at all is not warned about");
}

// ── a row with no created_at ──────────────────────────────────────────────────────────────────────────
{
  const v = verdict(migrationGap(journal, [...all, { created_at: null, hash: "x" }]), journal.length);
  assert(!v.ok && /1 row\(s\) of drizzle.__drizzle_migrations have no created_at/.test(text(v.lines)), "a row with no created_at stops the build (drizzle would read it as the newest)");
}

// ── a database never migrated ─────────────────────────────────────────────────────────────────────────
{
  const gap = migrationGap(journal, []);
  assert(gap.missing.length === 4 && gap.skipped.length === 0 && gap.newest === null, "no rows: every entry missing, none skipped");
}

// ── the journal itself ────────────────────────────────────────────────────────────────────────────────
assert(journalProblem({ entries: [] }) !== null, "an empty journal is refused (it would pass anything)");
assert(journalProblem({}) !== null && journalProblem(null) !== null && journalProblem("x") !== null, "a journal with no entries list is refused");
assert(journalProblem({ entries: [{ tag: "0000_a", when: "1786699544278" }] }) !== null, "a `when` that is not a number is refused");
assert(journalProblem({ entries: [{ when: 1 }] }) !== null, "an entry with no tag is refused");
assert(journalProblem({ entries: [{ tag: "0000_a", when: 1786699544278 }] }) === null, "a sound journal passes");
{
  const { entries, absent } = hashedEntries([{ tag: "a", when: 1 }, { tag: "b", when: 2 }], (t) => (t === "a" ? "x\n" : null));
  assert(absent.join() === "b" && entries[0].hashes?.length === 2 && !entries[1].hashes, "hashedEntries hashes what it can read and names what it cannot");
  assert(fileHashes("a\nb\n")[0] === fileHashes("a\r\nb\r\n")[0] && fileHashes("a\nb\n")[1] === fileHashes("a\r\nb\r\n")[1], "fileHashes gives the same LF and CRLF hashes whichever line ends the file has");
}

// ── when a build checks ───────────────────────────────────────────────────────────────────────────────
assert(guardMode({ VERCEL_ENV: "production" }).action === "run", "VERCEL_ENV=production checks");
const preview = guardMode({ VERCEL_ENV: "preview", VERCEL: "1", [GUARD_VARIABLE]: "postgres://x@y/z" });
assert(preview.action === "skip" && /"preview"/.test(preview.why), "a preview build skips, and says why (even holding the variable)");
const local = guardMode({});
assert(local.action === "skip" && /not set/.test(local.why), "no VERCEL_ENV and no variable (CI, this machine) skips, and says why");
const hidden = guardMode({ [GUARD_VARIABLE]: "postgres://x@y/z" });
assert(hidden.action === "run" && /Automatically expose System Environment Variables/.test(hidden.note ?? ""), "VERCEL_ENV hidden but the Production-only variable present: checks, saying why");
const blind = guardMode({ VERCEL: "1" });
assert(blind.action === "stop" && /cannot tell/.test(blind.why), "VERCEL set without VERCEL_ENV: stops");
assert(guardMode({ VERCEL_ENV: "Production" }).action === "skip" && guardMode({ VERCEL_ENV: "development" }).action === "skip", "only the exact value production checks");

// ── the dry run: by hand, never inside a build ────────────────────────────────────────────────────────
assert(dryRunInBuild({}) === null && dryRunProblem({ PROD_DATABASE_URL: "postgres://a@b/c" }) === null, "the dry run goes ahead on a laptop with PROD_DATABASE_URL");
for (const k of ["VERCEL", "VERCEL_ENV", "CI"]) assert(/is a build/.test(dryRunInBuild({ [k]: "1" }) ?? ""), `…and is refused with ${k} in the environment: left in a build script it fails the build, never passes it`);
assert(/PROD_DATABASE_URL/.test(dryRunProblem({}) ?? ""), "…and without PROD_DATABASE_URL, which stands in for the app's DATABASE_URL");
assert(dryRunProblem({ VERCEL: "1", VERCEL_ENV: "development", PROD_DATABASE_URL: "postgres://a@b/c" }) === null, "…and a loaded file's VERCEL and VERCEL_ENV (`vercel env pull` writes both) are not a build: only the process's own are");

// ── the runner's arguments ────────────────────────────────────────────────────────────────────────────
{
  const none = guardArgs([]);
  assert(!none.dryRun && none.envLocal === null && !none.problem, "a build passes no argument");
  const main = "C:\\dev\\EventDesigner\\.env.local";
  const fromMain = guardArgs([DRY_RUN_FLAG, ENV_LOCAL_FLAG, main]);
  assert(fromMain.dryRun && fromMain.envLocal === main && !fromMain.problem, "--dry-run --env-local <path>: the main checkout's .env.local, read from a worktree of the branch");
  assert(guardArgs([DRY_RUN_FLAG, `${ENV_LOCAL_FLAG}=x/.env.local`]).envLocal === "x/.env.local", "…or --env-local=<path>");
  assert(/belongs to --dry-run/.test(guardArgs([ENV_LOCAL_FLAG, "x"]).problem ?? ""), "--env-local without --dry-run is refused: a build reads no .env.local");
  assert(/needs the path/.test(guardArgs([DRY_RUN_FLAG, ENV_LOCAL_FLAG]).problem ?? "") && /needs the path/.test(guardArgs([DRY_RUN_FLAG, ENV_LOCAL_FLAG, DRY_RUN_FLAG]).problem ?? ""), "…and so is --env-local with no path after it");
  const pasted = guardArgs([DRY_RUN_FLAG, "postgresql://eve_deploy_guard:Zx9-pasted@ep-x.eu-central-1.aws.neon.tech/eve"]).problem ?? "";
  assert(/does not take/.test(pasted) && !pasted.includes("Zx9-pasted") && !pasted.includes("neon.tech"), "an argument it does not take is refused and never printed (it could be a pasted connection string)");
  assert((ENV_LOCAL_FLAG as string) !== "--env-file", "the flag is not --env-file, which Node reads itself wherever it stands");
}

// ── the unseen prompt's keys ──────────────────────────────────────────────────────────────────────────
{
  const keys = (...chunks: string[]) => chunks.reduce<{ value: string; end?: string }>((st, c) => (st.end ? st : hiddenKeys(st.value, c)), { value: "" });
  const typed = keys("postgres://g:p@h/d\r");
  assert(typed.end === "enter" && typed.value === "postgres://g:p@h/d", "the unseen prompt: Enter ends it, with what was typed");
  assert(keys("\x1b[200~postgres://g:p@h/d\x1b[201~\r\n").value === "postgres://g:p@h/d", "…a bracketed paste with its newline is read whole, the markers dropped");
  assert(keys("ab", "x\b", "c\x7f", "d\r").value === "abd", "…Backspace (either code) takes one back");
  const cancelled = keys("ab\x03");
  assert(cancelled.end === "cancel" && cancelled.value === "", "…Ctrl+C cancels, keeping nothing");
  assert(keys("\x04").end === "cancel" && keys("a\x04b\r").value === "ab", "…Ctrl+D cancels on an empty line, and is dropped after one");
  assert(keys("a\x1b[D\tb\r").value === "ab", "…an arrow key and other control characters are dropped");
  assert(keys("abc").end === undefined && keys("abc").value === "abc", "…and without Enter it goes on waiting");
}

// ── the variable missing in production: fail closed, naming it ──────────────────────────────────────
assert(text(missingVariableLines()).includes(GUARD_VARIABLE) && /Production only/.test(text(missingVariableLines())), "the missing-variable message names the variable and where to set it");

// ── TLS ───────────────────────────────────────────────────────────────────────────────────────────────
{
  const neon = "postgresql://eve_deploy_guard:pw@ep-cool-name-123456.eu-central-1.aws.neon.tech/eve?sslmode=require&channel_binding=require";
  const verified = (u: string) => {
    const ssl = connectionOptions(u).ssl;
    return ssl !== false && ssl.rejectUnauthorized === true && typeof ssl.checkServerIdentity === "function";
  };
  assert(verified(neon), "a remote host is always verified TLS, whatever sslmode says (require does not check the certificate)");
  assert(verified(neon.replace("?sslmode=require&channel_binding=require", "")), "…and with no sslmode at all");
  const cert = (san: string) => ({ subject: { CN: "x" }, subjectaltname: san }) as unknown as PeerCertificate;
  const check = (u: string, san: string) => (connectionOptions(u).ssl as Exclude<ReturnType<typeof connectionOptions>["ssl"], false>).checkServerIdentity("localhost", cert(san));
  assert(check(neon, "DNS:*.eu-central-1.aws.neon.tech") === undefined, "the name is checked against the URL's host: Neon's wildcard for the region passes");
  assert(check(neon, "DNS:attacker.example") instanceof Error, "…a certificate for another name is refused");
  assert(check("postgres://u:p@127.0.0.1:5432/db", "DNS:localhost") instanceof Error, "…and an IP host is checked as that IP, never as \"localhost\" (what Node falls back to without SNI)");
  for (const mode of ["disable", "allow", "prefer"]) assert(sslProblem(neon.replace("sslmode=require", `sslmode=${mode}`)) !== null, `sslmode=${mode} on a remote host is refused before connecting`);
  assert(sslProblem(neon.replace("sslmode=require", "ssl=false")) !== null, "…and so is ssl=false");
  assert(sslProblem(neon) === null && sslProblem(neon.replace("require", "verify-full")) === null, "require and verify-full are accepted (and verified either way)");
  // env:check (lib/env/groups.ts) says what the build will do with the same value.
  const app = "postgresql://neondb_owner:app-pw@ep-cool-name-123456-pooler.eu-central-1.aws.neon.tech/eve?sslmode=require";
  const envLevel = (guardUrl: string) => judgeEnv({ DATABASE_URL: app, [GUARD_VARIABLE]: guardUrl }, { production: true }).filter((f) => f.group === "deploy-guard").map((f) => f.level).join();
  const disagree: string[] = [];
  for (const key of ["sslmode", "ssl"]) {
    for (const mode of PLAIN_TLS_MODES) {
      const u = `postgresql://eve_deploy_guard:pw@ep-cool-name-123456.eu-central-1.aws.neon.tech/eve?${key}=${mode}`;
      if (sslProblem(u) === null || envLevel(u) !== "error") disagree.push(`${key}=${mode}`);
    }
  }
  for (const mode of ["require", "verify-full"]) {
    const u = `postgresql://eve_deploy_guard:pw@ep-cool-name-123456.eu-central-1.aws.neon.tech/eve?sslmode=${mode}`;
    if (sslProblem(u) !== null || envLevel(u) !== "ok") disagree.push(`sslmode=${mode}`);
  }
  assert(disagree.length === 0, `env:check refuses every sslmode/ssl value the guard refuses, and passes the two it accepts${disagree.length ? ` (they disagree on ${disagree.join(", ")})` : ""}`);
  assert(sslProblem("postgres://u:p@127.0.0.1:5432/db?sslmode=disable") === null && connectionOptions("postgres://u:p@127.0.0.1:5432/db?sslmode=disable").ssl === false, "only this machine may connect in plain text, and only when its URL says disable");
  assert(verified("postgres://u:p@127.0.0.1:5432/db"), "…without disable, this machine too gets verified TLS");
  const parts = connectionOptions("postgresql://u_ser:p%40ss%2Fword@ep-x-pooler.eu-central-1.aws.neon.tech:6543/my%20db?sslmode=require&options=endpoint%3Dx");
  assert(parts.password === "p@ss/word" && parts.username === "u_ser" && parts.database === "my db" && parts.port === 6543 && parts.host === "ep-x-pooler.eu-central-1.aws.neon.tech", "connectionOptions decodes the parts of the URL");
  assert(!("connection" in parts) && Object.keys(parts).sort().join() === "database,host,password,port,ssl,username", "…and hands postgres.js nothing from the query string (channel_binding never becomes a startup parameter)");
}

// ── never the connection string ───────────────────────────────────────────────────────────────────────
const url = "postgresql://eve_deploy_guard:Zx9-very_secret-pw@ep-cool-name-123456.eu-central-1.aws.neon.tech/eve?sslmode=verify-full";
{
  assert(isPostgresUrl(url) && isPostgresUrl("postgres://a@b/c") && !isPostgresUrl("https://x.example") && !isPostgresUrl("garbage"), "isPostgresUrl tells a connection string from anything else");
  const leaked = redact(`connect to ${url} failed; password authentication failed for user "eve_deploy_guard"; pw Zx9-very_secret-pw`, url);
  assert(!leaked.includes("Zx9-very_secret-pw") && !leaked.includes("eve_deploy_guard") && !leaked.includes("sslmode"), "redact takes out the URL, the password and the user");
  const encoded = "postgresql://u_ser:p%40ss%2Fword@h.example/db";
  assert(!redact("auth failed for p@ss/word", encoded).includes("p@ss/word"), "…and a percent-encoded password in its decoded form");
  const db = redact('permission denied for database "eve"; never every; xZx9-very_secret-pwx', url);
  assert(db.includes('database "***"') && db.includes("never every"), "the database name goes as a word, and the words that merely contain it stay");
  assert(!db.includes("Zx9-very_secret-pw"), "…while the password goes even inside a longer word");
  assert(redact("permission denied for schema drizzle", url) === "permission denied for schema drizzle", "a message with nothing of the string in it is left alone");
  const notFound = redact("getaddrinfo ENOTFOUND ep-cool-name-123456.eu-central-1.aws.neon.tech; then ep-cool-name-123456-pooler.eu-central-1.aws.neon.tech", url);
  assert(!notFound.includes("ep-cool-name") && !notFound.includes("neon.tech") && notFound.includes("ENOTFOUND <host>"), "redact takes out the host, and its pooled twin");
  const altname = redact("Hostname/IP does not match certificate's altnames: Host: ep-cool-name-123456.eu-central-1.aws.neon.tech. is not in the cert's altnames: DNS:*.us-east-2.aws.neon.tech, DNS:other.example", url);
  assert(!altname.includes("neon.tech") && !altname.includes("other.example") && altname.includes("altnames"), "…and the certificate's names in a TLS refusal");
  const addresses = redact("connect ECONNREFUSED 10.0.0.1:5432; connect ECONNREFUSED 2a05:d014:1c06:5f01::3:5432; [::1]:5432", url);
  assert(!addresses.includes("10.0.0.1") && !addresses.includes("2a05") && !addresses.includes("::1") && addresses.startsWith("connect ECONNREFUSED <address>"), "…and IP addresses, v4 and v6, which are the host by another name");
  const ipHost = redact("connect ECONNREFUSED 127.0.0.1:55499 after 127 tries", "postgres://u:p@127.0.0.1:55499/db");
  assert(!ipHost.includes("127.0.0.1") && ipHost.includes("after 127 tries"), "…an IP host goes whole, and a number that merely starts like it stays");
  assert(explainError("42501").includes("USAGE on schema drizzle"), "a permission error says which grants the role needs");
  assert(explainError("DEPTH_ZERO_SELF_SIGNED_CERT").includes("TLS certificate"), "an untrusted certificate is said as such");
  assert(explainError(undefined).length > 0, "an unknown error still has words");
}

// ── the guard reads the app's database ──────────────────────────────────────────────────────────────
{
  const app = "postgresql://neondb_owner:app-pw-123@ep-cool-name-123456-pooler.eu-central-1.aws.neon.tech/eve?sslmode=require";
  assert(databaseMismatch(url, app) === null, "the guard on the direct host and the app on the pooled host of one endpoint match");
  const develop = "postgresql://neondb_owner:dev-pw-456@ep-other-777777-pooler.eu-central-1.aws.neon.tech/eve?sslmode=require";
  const why = databaseMismatch(url, develop) ?? "";
  assert(/different endpoints/.test(why) && why.includes(GUARD_VARIABLE), "another endpoint (develop's, say) is refused");
  assert(!why.includes("ep-other") && !why.includes("ep-cool") && !why.includes("neon.tech") && !why.includes("app-pw") && !why.includes("dev-pw") && !why.includes("Zx9") && !why.includes("neondb_owner"), "…naming no host, and nothing else of either string");
  assert(/more than one host/.test(databaseMismatch("postgres://g:p@ep-cool-name-123456.eu-central-1.aws.neon.tech,x@127.0.0.1/eve", app) ?? ""), "a guard URL with a \",\" in its authority (WHATWG and the driver read different hosts) is refused");
  assert(/DATABASE_URL names more than one host/.test(databaseMismatch(url, "postgresql://a:b@ep-other-777777.eu-central-1.aws.neon.tech@ep-cool-name-123456.eu-central-1.aws.neon.tech/eve") ?? ""), "…and so is an app URL with a second \"@\"");
  assert(databaseMismatch(url, app.replace("/eve?", "/other?")) !== null, "another database on the same endpoint is refused");
  assert(databaseMismatch(url, undefined) !== null && databaseMismatch(url, "") !== null, "no DATABASE_URL in the build: refused (nothing shows which database production runs on)");
  const notUrl = databaseMismatch(url, "host=elsewhere dbname=x") ?? "";
  assert(notUrl.includes("not a URL") && !notUrl.includes("elsewhere"), "a DATABASE_URL that is no URL: refused, without printing it");
}

// ═══ the guard's constants match the repo ═════════════════════════════════════════════════════════════
{
  const config = readFileSync("drizzle.config.ts", "utf8");
  assert(/out:\s*"\.\/drizzle"/.test(config) && JOURNAL_PATH === "drizzle/meta/_journal.json", "drizzle.config.ts writes to ./drizzle, where the guard reads the journal");
  assert(!/\bmigrations\s*:/.test(config), "drizzle.config.ts sets no `migrations` table/schema: the record is drizzle.__drizzle_migrations");
  const scripts = JSON.parse(readFileSync("package.json", "utf8")).scripts as Record<string, string>;
  assert(/^tsx scripts\/deploy-guard\.ts && next build$/.test(scripts.build), "package.json's build runs the guard before next build, with no flag");
  assert(scripts["deploy-guard:dry-run"] === `tsx scripts/deploy-guard.ts ${DRY_RUN_FLAG}`, "…and deploy-guard:dry-run is the same file with the dry-run flag");
  const real: JournalEntry[] = JSON.parse(readFileSync(JOURNAL_PATH, "utf8")).entries;
  assert(journalProblem({ entries: real }) === null, `the real journal is sound (${real.length} entries)`);
  assert(new Set(real.map((e) => e.when)).size === real.length, "no two of the real journal's entries share a `when` (one row would answer for both)");
}

// ═══ the runner, spawned ══════════════════════════════════════════════════════════════════════════════

const repo = process.cwd();
const tsxCli = join(repo, "node_modules", "tsx", "dist", "cli.mjs");
const guard = join(repo, "scripts", "deploy-guard.ts");
const migrate = join(repo, "scripts", "db-migrate.ts");
/** Only what node and tsx need from this shell: never a VERCEL_ENV, DATABASE_URL or the guard's variable. */
const baseEnv: Record<string, string> = Object.fromEntries(
  ["PATH", "Path", "PATHEXT", "SystemRoot", "SYSTEMROOT", "TEMP", "TMP", "TMPDIR", "HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA"]
    .filter((k) => process.env[k] !== undefined)
    .map((k) => [k, process.env[k]!]),
);
/** Next's types make NODE_ENV required on ProcessEnv; a child's environment here has none on purpose. */
const envOf = (vars: Record<string, string>) => ({ ...baseEnv, ...vars }) as unknown as NodeJS.ProcessEnv;
type Run = { code: number | null; out: string };
/** `input`: written to the child's stdin, a pipe (never a terminal, so the dry run must not read it). */
type RunOpts = { cwd?: string; args?: string[]; script?: string; input?: string };
const run = (vars: Record<string, string>, opts: RunOpts = {}): Promise<Run> =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, [tsxCli, opts.script ?? guard, ...(opts.args ?? [])], { cwd: opts.cwd ?? repo, env: envOf(vars) });
    child.stdin.on("error", () => {}); // a child that exits before reading
    if (opts.input !== undefined) child.stdin.end(opts.input);
    let out = "";
    child.stdout.on("data", (d: Buffer) => (out += d));
    child.stderr.on("data", (d: Buffer) => (out += d));
    const kill = setTimeout(() => child.kill(), 60_000);
    child.on("close", (code: number | null) => {
      clearTimeout(kill);
      resolve({ code, out });
    });
  });

const realJournal: JournalEntry[] = JSON.parse(readFileSync(JOURNAL_PATH, "utf8")).entries;
const realHashed = hashedEntries(realJournal, (tag) => readFileSync(join("drizzle", `${tag}.sql`), "utf8")).entries;
const realRows = realHashed.map((e) => ({ hash: e.hashes![0], created_at: String(e.when) }));
const newest = realHashed[realHashed.length - 1];
/** An old created_at no journal entry has, for a leftover or a renumbered row. */
const OLD = "1790000000000";

/** A throwaway copy of the repo's migrations (or a journal of its own), with an .env.local if asked:
 *  the dry run and db-migrate read .env.local from where they run, so they never run in this checkout. */
const temps: string[] = [];
process.on("exit", () => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true }); // a failed assert exits too
});
function tempRepo(opts: { journal?: unknown; envLocal?: Record<string, string> } = {}): string {
  const dir = mkdtempSync(join(tmpdir(), "deploy-guard-"));
  temps.push(dir);
  mkdirSync(join(dir, "drizzle", "meta"), { recursive: true });
  if (opts.journal !== undefined) writeFileSync(join(dir, JOURNAL_PATH), JSON.stringify(opts.journal));
  else {
    copyFileSync(JOURNAL_PATH, join(dir, JOURNAL_PATH));
    for (const e of realJournal) copyFileSync(join("drizzle", `${e.tag}.sql`), join(dir, "drizzle", `${e.tag}.sql`));
  }
  if (opts.envLocal) writeFileSync(join(dir, ".env.local"), Object.entries(opts.envLocal).map(([k, v]) => `${k}=${v}\n`).join(""));
  return dir;
}
/** A .env.local in a folder of its own, for --env-local (the main checkout's, seen from a worktree). */
function tempEnvFile(vars: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "deploy-guard-env-"));
  temps.push(dir);
  const file = join(dir, ".env.local");
  writeFileSync(file, Object.entries(vars).map(([k, v]) => `${k}=${v}\n`).join(""));
  return file;
}

// ── a fake Postgres that answers the guard's one query, and db-migrate's two ────────────────────────
type Answer = { rows?: { hash: string | null; created_at: string | null }[]; error?: { code: string; message: string } };
type Seen = { sslRequest: boolean; tlsHello: boolean; queries: string[] };

const i32 = (n: number) => {
  const b = Buffer.alloc(4);
  b.writeInt32BE(n);
  return b;
};
const i16 = (n: number) => {
  const b = Buffer.alloc(2);
  b.writeInt16BE(n);
  return b;
};
const cstr = (s: string) => Buffer.from(`${s}\0`, "utf8");
const msg = (type: string, body: Buffer) => Buffer.concat([Buffer.from(type), i32(body.length + 4), body]);
const field = (name: string, oid: number) => Buffer.concat([cstr(name), i32(0), i16(0), i32(oid), i16(-1), i32(-1), i16(0)]);
const cell = (v: string | null) => (v === null ? i32(-1) : Buffer.concat([i32(Buffer.byteLength(v)), Buffer.from(v)]));

/** Just enough of the wire protocol for postgres.js's simple query: trust auth, one result, terminate. */
function reply(answer: Answer, query: string): Buffer {
  if (/to_regclass/.test(query)) {
    // db-migrate asks first whether the table exists.
    return Buffer.concat([msg("T", Buffer.concat([i16(1), field("exists", 16)])), msg("D", Buffer.concat([i16(1), cell("t")])), msg("C", cstr("SELECT 1")), msg("Z", Buffer.from("I"))]);
  }
  if (answer.error) {
    const body = Buffer.concat([Buffer.from("S"), cstr("ERROR"), Buffer.from("V"), cstr("ERROR"), Buffer.from("C"), cstr(answer.error.code), Buffer.from("M"), cstr(answer.error.message), Buffer.from([0])]);
    return Buffer.concat([msg("E", body), msg("Z", Buffer.from("I"))]);
  }
  const rows = answer.rows ?? [];
  const out = [msg("T", Buffer.concat([i16(2), field("hash", 25), field("created_at", 20)]))];
  for (const r of rows) out.push(msg("D", Buffer.concat([i16(2), cell(r.hash), cell(r.created_at)])));
  out.push(msg("C", cstr(`SELECT ${rows.length}`)), msg("Z", Buffer.from("I")));
  return Buffer.concat(out);
}

function fakePostgres(answer: Answer): Promise<{ port: number; seen: Seen; close: () => void }> {
  const seen: Seen = { sslRequest: false, tlsHello: false, queries: [] };
  const server = net.createServer((socket) => {
    let buf = Buffer.alloc(0);
    let started = false;
    socket.on("error", () => {});
    socket.on("data", (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      for (;;) {
        if (!started) {
          if (seen.sslRequest && buf[0] === 0x16) {
            seen.tlsHello = true; // a TLS ClientHello after our "N": this server offers no TLS
            socket.destroy();
            return;
          }
          if (buf.length < 8 || buf.length < buf.readInt32BE(0)) return;
          const len = buf.readInt32BE(0);
          const code = buf.readInt32BE(4);
          buf = buf.subarray(len);
          if (code === 80877103) {
            seen.sslRequest = true;
            socket.write("N");
            continue;
          }
          started = true;
          socket.write(Buffer.concat([msg("R", i32(0)), msg("K", Buffer.concat([i32(1), i32(2)])), msg("Z", Buffer.from("I"))]));
          continue;
        }
        if (buf.length < 5 || buf.length < 1 + buf.readInt32BE(1)) return;
        const type = String.fromCharCode(buf[0]);
        const len = buf.readInt32BE(1);
        const body = buf.subarray(5, 1 + len);
        buf = buf.subarray(1 + len);
        if (type === "X") {
          socket.end();
          return;
        }
        if (type === "Q") {
          const query = body.toString("utf8").replace(/\0$/, "");
          seen.queries.push(query);
          socket.write(reply(answer, query));
        }
      }
    });
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve({ port: (server.address() as net.AddressInfo).port, seen, close: () => server.close() })),
  );
}

type Faked = Run & { seen: Seen; port: number };
/** A fake for one run: `go` gets the fake's URL (no sslmode; add `?sslmode=disable` for plain TCP). */
async function withFake(answer: Answer, go: (at: string) => Promise<Run>): Promise<Faked> {
  const fake = await fakePostgres(answer);
  try {
    const r = await go(`postgres://eve_deploy_guard:pw-123456@127.0.0.1:${fake.port}/eve`);
    return { ...r, seen: fake.seen, port: fake.port };
  } finally {
    fake.close();
  }
}
const production = (at: string, plain = true) => ({ VERCEL_ENV: "production", DATABASE_URL: at, [GUARD_VARIABLE]: plain ? `${at}?sslmode=disable` : at });

// Nothing listens on port 1: a refusal that ever fell through to connecting fails another way, and the
// message assertions catch that too.
const NOWHERE = "postgres://g:pw@127.0.0.1:1/eve";
const missingLast = realRows.slice(0, -1);
/** Review 3's case on the real journal: the newest migration applied from its branch under an old
 *  `when` (just after the third newest), then renumbered; the second newest merged and never run. */
const slipUnderRenumbered = [...realRows.slice(0, -2), { hash: newest.hashes![0], created_at: String(realHashed[realHashed.length - 3].when + 1) }];
const slipped = realHashed[realHashed.length - 2];

/** Every run, by name. Four at a time: CI runs eight checks at once. */
const plan = {
  // the guard, refusing without the network
  noVariable: () => run({ VERCEL_ENV: "production", DATABASE_URL: NOWHERE }),
  notPostgres: () => run({ VERCEL_ENV: "production", DATABASE_URL: NOWHERE, [GUARD_VARIABLE]: "https://not-postgres.example/x" }),
  plainRemote: () => {
    const plain = "postgres://g:pw@ep-x.eu-central-1.aws.neon.tech/eve?sslmode=disable";
    return run({ VERCEL_ENV: "production", DATABASE_URL: plain.replace("?sslmode=disable", ""), [GUARD_VARIABLE]: plain });
  },
  preview: () => run({ VERCEL_ENV: "preview", [GUARD_VARIABLE]: NOWHERE }),
  nothing: () => run({}),
  vercelOnly: () => run({ VERCEL: "1" }),
  noDatabaseUrl: () => run({ VERCEL_ENV: "production", [GUARD_VARIABLE]: `${NOWHERE}?sslmode=disable` }),
  otherEndpoint: () => run({ VERCEL_ENV: "production", DATABASE_URL: "postgres://app:x@elsewhere.example/eve", [GUARD_VARIABLE]: `${NOWHERE}?sslmode=disable` }),
  emptyJournal: () => run(production(NOWHERE), { cwd: tempRepo({ journal: { version: "7", dialect: "postgresql", entries: [] } }) }),
  refused: () => run(production(NOWHERE)),
  ignoresEnvLocal: () => run({}, { cwd: tempRepo({ envLocal: { VERCEL_ENV: "production", DATABASE_URL: NOWHERE, [GUARD_VARIABLE]: `${NOWHERE}?sslmode=disable` } }) }),
  // the dry run, refusing
  dryInVercel: () => run({ VERCEL: "1" }, { cwd: tempRepo(), args: [DRY_RUN_FLAG] }),
  dryInCi: () => run({ CI: "true" }, { cwd: tempRepo(), args: [DRY_RUN_FLAG] }),
  dryInProduction: () => run({ VERCEL_ENV: "production" }, { cwd: tempRepo(), args: [DRY_RUN_FLAG] }),
  dryNoProdUrl: () => run({}, { cwd: tempRepo({ envLocal: {} }), args: [DRY_RUN_FLAG] }),
  dryNoVariable: () => run({}, { cwd: tempRepo({ envLocal: { PROD_DATABASE_URL: NOWHERE } }), args: [DRY_RUN_FLAG], input: "postgresql://typed:typed-secret-pw@127.0.0.1:1/eve\r\n" }),
  dryEnvLocalAbsent: () => run({}, { cwd: tempRepo(), args: [DRY_RUN_FLAG, ENV_LOCAL_FLAG, join(tmpdir(), "deploy-guard-no-such-dir", ".env.local")] }),
  envLocalInBuild: () => run(production(NOWHERE), { args: [ENV_LOCAL_FLAG, join(tmpdir(), "x.env")] }),
  unknownArg: () => run(production(NOWHERE), { args: ["postgresql://x:arg-secret-pw@ep-x.eu-central-1.aws.neon.tech/eve"] }),
  // the guard against the fake
  pass: () => withFake({ rows: realRows }, (at) => run(production(at))),
  missing: () => withFake({ rows: missingLast }, (at) => run(production(at))),
  renumbered: () => withFake({ rows: [...missingLast, { hash: newest.hashes![0], created_at: OLD }] }, (at) => run(production(at))),
  renumberedFirst: () => withFake({ rows: slipUnderRenumbered }, (at) => run(production(at))),
  slipBesideLeftover: () => withFake({ rows: [...missingLast, { hash: realRows[3].hash, created_at: OLD }] }, (at) => run(production(at))),
  nullRow: () => withFake({ rows: [...realRows, { hash: "x", created_at: null }] }, (at) => run(production(at))),
  edited: () => withFake({ rows: realRows.map((r, i) => (i === 3 ? { ...r, hash: "e".repeat(64) } : r)) }, (at) => run(production(at))),
  denied: () => withFake({ error: { code: "42501", message: "permission denied for schema drizzle" } }, (at) => run(production(at))),
  absentFile: () =>
    withFake({ rows: [{ hash: "x", created_at: "1786699544278" }] }, (at) =>
      run(production(at), { cwd: tempRepo({ journal: { version: "7", dialect: "postgresql", entries: [{ idx: 0, version: "7", when: 1786699544278, tag: "0000_gone", breakpoints: true }] } }) }),
    ),
  plaintext: () => withFake({ rows: realRows }, (at) => run(production(at, false))),
  // the dry run against the fake: .env.local's develop DATABASE_URL must give way to PROD_DATABASE_URL
  dryPass: () =>
    withFake({ rows: realRows }, (at) =>
      run({}, { cwd: tempRepo({ envLocal: { DATABASE_URL: "postgres://dev:dev-pw@elsewhere.example/eve", PROD_DATABASE_URL: at, [GUARD_VARIABLE]: `${at}?sslmode=disable` } }), args: [DRY_RUN_FLAG] }),
    ),
  dryMissing: () =>
    withFake({ rows: missingLast }, (at) => run({}, { cwd: tempRepo({ envLocal: { PROD_DATABASE_URL: at, [GUARD_VARIABLE]: `${at}?sslmode=disable` } }), args: [DRY_RUN_FLAG] })),
  // a file written by `vercel env pull` holds VERCEL and VERCEL_ENV: not a build
  dryVercelPull: () =>
    withFake({ rows: realRows }, (at) =>
      run({}, { cwd: tempRepo({ envLocal: { VERCEL: "1", VERCEL_ENV: "development", PROD_DATABASE_URL: at, [GUARD_VARIABLE]: `${at}?sslmode=disable` } }), args: [DRY_RUN_FLAG] }),
    ),
  // a worktree with no .env.local of its own, pointed at another one
  dryEnvLocal: () =>
    withFake({ rows: realRows }, (at) =>
      run({}, { cwd: tempRepo(), args: [DRY_RUN_FLAG, ENV_LOCAL_FLAG, tempEnvFile({ PROD_DATABASE_URL: at, [GUARD_VARIABLE]: `${at}?sslmode=disable` })] }),
    ),
  // db-migrate --status against the fake (develop's path: DIRECT_URL), in a copy with no .env.local
  migrateUpToDate: () => withFake({ rows: realRows }, (at) => run({ DIRECT_URL: `${at}?sslmode=disable` }, { cwd: tempRepo(), script: migrate, args: ["--status"] })),
  migrateNull: () => withFake({ rows: [...realRows, { hash: "x", created_at: null }] }, (at) => run({ DIRECT_URL: `${at}?sslmode=disable` }, { cwd: tempRepo(), script: migrate, args: ["--status"] })),
  migrateRenumbered: () =>
    withFake({ rows: [...missingLast, { hash: newest.hashes![0], created_at: OLD }] }, (at) => run({ DIRECT_URL: `${at}?sslmode=disable` }, { cwd: tempRepo(), script: migrate, args: ["--status"] })),
  migrateSlip: () =>
    withFake({ rows: [...missingLast, { hash: realRows[3].hash, created_at: OLD }] }, (at) => run({ DIRECT_URL: `${at}?sslmode=disable` }, { cwd: tempRepo(), script: migrate, args: ["--status"] })),
  migrateRenumberedFirst: () => withFake({ rows: slipUnderRenumbered }, (at) => run({ DIRECT_URL: `${at}?sslmode=disable` }, { cwd: tempRepo(), script: migrate, args: ["--status"] })),
};
type Name = keyof typeof plan;

async function runAll(): Promise<Record<Name, Run & Partial<Faked>>> {
  const names = Object.keys(plan) as Name[];
  const results = {} as Record<Name, Run & Partial<Faked>>;
  let next = 0;
  const worker = async () => {
    while (next < names.length) {
      const name = names[next++];
      results[name] = await plan[name]();
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return results;
}

async function runner() {
  const r = await runAll();
  const has = (n: Name, re: RegExp) => re.test(r[n].out);
  const exits = (n: Name, code: number) => r[n].code === code;

  // ── every refusal that needs no network ──
  assert(exits("noVariable", 1) && r.noVariable.out.includes(`STOP - ${GUARD_VARIABLE} is not set`), "runner: production with no variable exits 1, saying so");
  assert(exits("notPostgres", 1) && has("notPostgres", /not a postgres:\/\/ connection string/), "runner: a value that is not postgres:// exits 1");
  assert(exits("plainRemote", 1) && has("plainRemote", /sslmode=disable/) && !has("plainRemote", /checking/), "runner: a non-TLS sslmode exits 1 before connecting");
  assert(exits("preview", 0) && has("preview", /skipped - VERCEL_ENV is "preview"/), "runner: a preview build exits 0, skipped");
  assert(exits("nothing", 0) && has("nothing", /skipped - VERCEL_ENV is not set/), "runner: CI or a laptop exits 0, skipped");
  assert(exits("vercelOnly", 1) && has("vercelOnly", /STOP - VERCEL is set but VERCEL_ENV is not/), "runner: VERCEL set without VERCEL_ENV exits 1");
  assert(exits("noDatabaseUrl", 1) && has("noDatabaseUrl", /DATABASE_URL is not set in this build/), "runner: production with no DATABASE_URL exits 1");
  assert(exits("otherEndpoint", 1) && has("otherEndpoint", /name different endpoints/) && !has("otherEndpoint", /elsewhere/), "runner: another endpoint than the app's exits 1, naming neither host");
  assert(exits("emptyJournal", 1) && has("emptyJournal", /names no migration at all/), "runner: an empty journal exits 1");
  assert(exits("refused", 1) && has("refused", /nothing is listening/) && !has("refused", /127\.0\.0\.1/), "runner: a refused connection exits 1, printing no address");
  assert(exits("ignoresEnvLocal", 0) && has("ignoresEnvLocal", /skipped - VERCEL_ENV is not set/), "runner: a build never reads .env.local (one holding VERCEL_ENV and the variable still skips)");

  // ── the dry run, refused: its own refusals say they are its own ──
  const ownRefusal = (n: Name) => has(n, /dry run\): STOP - exit 1\. The dry run's own refusal/) && !has(n, /would be refused the same way/);
  for (const n of ["dryInVercel", "dryInCi", "dryInProduction"] as const) {
    assert(exits(n, 1) && has(n, /is a build/) && ownRefusal(n) && !has(n, /checking/), `runner: ${n}: the dry run inside a build exits 1 before anything else (left in \`build\`, it fails every build)`);
  }
  assert(exits("dryNoProdUrl", 1) && has("dryNoProdUrl", /PROD_DATABASE_URL/) && ownRefusal("dryNoProdUrl"), "runner: the dry run without PROD_DATABASE_URL exits 1, as its own refusal");
  assert(
    exits("dryNoVariable", 1) && has("dryNoVariable", /no terminal to type it in unseen/) && ownRefusal("dryNoVariable") && !has("dryNoVariable", /typed-secret-pw|checking/),
    "runner: the dry run without the variable and with no terminal exits 1: a piped stdin is never read, and nothing of it is echoed",
  );
  assert(exits("dryEnvLocalAbsent", 1) && has("dryEnvLocalAbsent", /there is none at/) && ownRefusal("dryEnvLocalAbsent"), "runner: --env-local naming no file exits 1");
  assert(exits("envLocalInBuild", 1) && has("envLocalInBuild", /belongs to --dry-run/) && !has("envLocalInBuild", /checking/), "runner: --env-local without --dry-run exits 1 before anything else");
  assert(exits("unknownArg", 1) && has("unknownArg", /does not take/) && !has("unknownArg", /checking/), "runner: an argument it does not take exits 1, unprinted");

  // ── the guard against the fake ──
  const { pass, missing, renumbered, renumberedFirst, slipBesideLeftover, nullRow, edited, denied, absentFile, plaintext } = r;
  assert(pass.code === 0 && new RegExp(`all ${realJournal.length} migrations`).test(pass.out), `runner: every real migration applied exits 0 (${realJournal.length} checked)`);
  assert(pass.seen!.queries.length === 1 && /^select hash, created_at from drizzle\.__drizzle_migrations$/.test(pass.seen!.queries[0]), "…sending exactly one query, and only the one it means to");
  assert(/against the production database/.test(pass.out), "…saying \"the production database\" where a host would be");
  assert(missing.code === 1 && missing.out.includes(newest.tag) && /STOP - the production database lacks 1/.test(missing.out) && missing.out.includes("Run `npm run db:migrate:prod`"), `runner: the newest row missing exits 1, naming ${newest.tag} and the command`);
  assert(renumbered.code === 1 && /ALREADY APPLIED/.test(renumbered.out) && /Do NOT run db:migrate:prod/.test(renumbered.out) && renumbered.out.includes(`created_at ${OLD}`), "runner: a renumbered migration exits 1, warning off db:migrate:prod, with the row's created_at");
  assert(
    renumberedFirst.code === 1 &&
      renumberedFirst.out.includes(`Apply ${slipped.tag} FIRST, before any UPDATE`) &&
      renumberedFirst.out.indexOf("FIRST, before any UPDATE") < renumberedFirst.out.indexOf("Only then move each ALREADY APPLIED row"),
    `runner: ${newest.tag} renumbered with ${slipped.tag} slipped beneath its new \`when\` exits 1: ${slipped.tag} first, then the UPDATE`,
  );
  assert(
    slipBesideLeftover.code === 1 && slipBesideLeftover.out.includes(newest.tag) && slipBesideLeftover.out.includes("Run `npm run db:migrate:prod`") && !/Do NOT run|ALREADY APPLIED/.test(slipBesideLeftover.out),
    "runner: a slip beside a leftover unknown row (no hash twin) exits 1 and says to run db:migrate:prod, never to hold it back",
  );
  assert(nullRow.code === 1 && /have no created_at/.test(nullRow.out), "runner: a row with no created_at exits 1");
  assert(edited.code === 0 && new RegExp(`warning - the applied row of ${realHashed[3].tag}`).test(edited.out), "runner: an edited file warns and exits 0");
  assert(denied.code === 1 && /USAGE on schema drizzle/.test(denied.out) && !denied.out.includes("pw-123456"), "runner: a permission error exits 1, naming the grants, printing no password");
  assert(absentFile.code === 1 && absentFile.out.includes("drizzle/0000_gone.sql") && absentFile.seen!.queries.length === 0, "runner: a journal naming a .sql file that is not there exits 1, naming it, before any query");
  assert(plaintext.code === 1 && plaintext.seen!.sslRequest && plaintext.seen!.tlsHello && plaintext.seen!.queries.length === 0, "runner: a server that offers no TLS gets no query: the guard asks for TLS, insists, and exits 1");

  // ── the dry run against the fake ──
  const { dryPass, dryMissing, dryVercelPull, dryEnvLocal } = r;
  assert(dryPass.code === 0 && /dry run - checked exactly as a production build is/.test(dryPass.out) && /dry run\): PASS - exit 0/.test(dryPass.out), "runner: the dry run on a migrated database exits 0, saying PASS and the exit code");
  assert(dryPass.seen!.queries.length === 1 && !dryPass.out.includes("elsewhere"), "…with one query, PROD_DATABASE_URL as its DATABASE_URL (.env.local's develop one ignored)");
  assert(dryMissing.code === 1 && dryMissing.out.includes(newest.tag) && /dry run\): STOP - exit 1\. A production build would be refused the same way/.test(dryMissing.out), "runner: the dry run with a migration missing exits 1, saying a production build would be refused the same way");
  assert(dryVercelPull.code === 0 && /dry run\): PASS - exit 0/.test(dryVercelPull.out), "runner: a .env.local written by `vercel env pull` (VERCEL, VERCEL_ENV) does not make the dry run a build: PASS");
  assert(dryEnvLocal.code === 0 && /dry run\): PASS - exit 0/.test(dryEnvLocal.out) && /PROD_DATABASE_URL from .*deploy-guard-env-/.test(dryEnvLocal.out), "runner: --env-local reads the .env.local it names (a worktree with none of its own): PASS");

  // ── db-migrate --status against the fake ──
  const { migrateUpToDate, migrateNull, migrateRenumbered, migrateSlip, migrateRenumberedFirst } = r;
  assert(migrateUpToDate.code === 0 && /Up to date/.test(migrateUpToDate.out), "db-migrate --status: every migration applied exits 0, up to date");
  assert(migrateNull.code === 1 && /have no created_at/.test(migrateNull.out) && !/Up to date/.test(migrateNull.out), "db-migrate --status: a row with no created_at exits 1, never \"Up to date\" (the build would stop on it)");
  assert(migrateRenumbered.code === 1 && /Already applied under an older/.test(migrateRenumbered.out) && migrateRenumbered.out.includes(`created_at ${OLD}`) && /one UPDATE/.test(migrateRenumbered.out), "db-migrate --status: a renumbered migration exits 1, with the row to move");
  assert(
    migrateRenumberedFirst.code === 1 &&
      migrateRenumberedFirst.out.includes(`Apply ${slipped.tag} FIRST, before any UPDATE`) &&
      migrateRenumberedFirst.out.indexOf("FIRST, before any UPDATE") < migrateRenumberedFirst.out.indexOf("Only then move each row"),
    "db-migrate --status: a renumbered migration with an older slip exits 1: the slip first, then the UPDATE",
  );
  assert(migrateSlip.code === 0 && /Pending \(1\)/.test(migrateSlip.out) && migrateSlip.out.includes(newest.tag) && !/Already applied/.test(migrateSlip.out), "db-migrate --status: the slip beside a leftover row is pending, for db:migrate:prod to apply");

  // ── nothing of the string, and no host, in any line ──
  const all = Object.entries(r) as [Name, Run & Partial<Faked>][];
  assert(!all.some(([, x]) => ["pw-123456", "dev-pw", "typed-secret-pw", "arg-secret-pw"].some((pw) => x.out.includes(pw))), "runner: no line of any run carries a password");
  const guardRuns = all.filter(([n]) => !n.startsWith("migrate"));
  const leaking = guardRuns.filter(([, x]) => x.out.includes("127.0.0.1") || x.out.includes("neon.tech") || (x.port !== undefined && x.out.includes(`:${x.port}`)));
  assert(leaking.length === 0, `runner: no line of the guard names a host or a port${leaking.length ? ` (${leaking.map(([n]) => n).join(", ")})` : ""}`);
}

runner().then(
  () => console.log("deploy guard: all checks passed"),
  (e) => {
    console.error(`FAIL: ${e instanceof Error ? e.stack : e}`);
    process.exit(1);
  },
);

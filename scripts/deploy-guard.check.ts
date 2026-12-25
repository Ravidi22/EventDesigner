// npm run check:deploy-guard — the deploy guard (EVE-164), both halves.
//
//   · the comparison (./deploy-guard-core.ts): every applied, one missing, one skipped out of order,
//     the database ahead, a renumbered migration, an edited file, a row with no created_at, a bad
//     journal; when a build checks; the TLS rules; that no line carries the connection string;
//   · the RUNNER (./deploy-guard.ts), spawned as the build spawns it, for its exit codes: every
//     refusal that needs no network, and, against a fake Postgres on this machine's loopback that
//     answers the one query, a pass, a missing migration, a renumbered one, a row with no created_at,
//     an edited file, a permission error and a server that does not offer TLS. A refusal that prints
//     STOP and exits 0 would let the deploy through with CI green, so the exit code is the assertion.
//   · that the guard's constants still say what drizzle.config.ts and package.json do.
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, mkdirSync, writeFileSync } from "node:fs";
import net from "node:net";
import type { PeerCertificate } from "node:tls";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  GUARD_VARIABLE,
  JOURNAL_PATH,
  connectionOptions,
  databaseMismatch,
  explainError,
  fileHashes,
  guardMode,
  hashedEntries,
  hostOf,
  isPostgresUrl,
  journalProblem,
  migrationGap,
  missingVariableLines,
  redact,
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
  const blind = verdict(migrationGap(journal, [all[0], all[1], all[2], { created_at: String(old), hash: "0".repeat(64) }]), journal.length);
  assert(!blind.ok && /looks like a migration renumbered/.test(text(blind.lines)) && !text(blind.lines).includes("nothing to do"), "an unknown row and a missing entry together, hashes not matching: still not \"nothing to do\"");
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
  assert(sslProblem("postgres://u:p@127.0.0.1:5432/db?sslmode=disable") === null && connectionOptions("postgres://u:p@127.0.0.1:5432/db?sslmode=disable").ssl === false, "only this machine may connect in plain text, and only when its URL says disable");
  assert(verified("postgres://u:p@127.0.0.1:5432/db"), "…without disable, this machine too gets verified TLS");
  const parts = connectionOptions("postgresql://u_ser:p%40ss%2Fword@ep-x-pooler.eu-central-1.aws.neon.tech:6543/my%20db?sslmode=require&options=endpoint%3Dx");
  assert(parts.password === "p@ss/word" && parts.username === "u_ser" && parts.database === "my db" && parts.port === 6543 && parts.host === "ep-x-pooler.eu-central-1.aws.neon.tech", "connectionOptions decodes the parts of the URL");
  assert(!("connection" in parts) && Object.keys(parts).sort().join() === "database,host,password,port,ssl,username", "…and hands postgres.js nothing from the query string (channel_binding never becomes a startup parameter)");
}

// ── never the connection string ───────────────────────────────────────────────────────────────────────
const url = "postgresql://eve_deploy_guard:Zx9-very_secret-pw@ep-cool-name-123456.eu-central-1.aws.neon.tech/eve?sslmode=verify-full";
{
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
  assert(explainError("DEPTH_ZERO_SELF_SIGNED_CERT").includes("TLS certificate"), "an untrusted certificate is said as such");
  assert(explainError(undefined).length > 0, "an unknown error still has words");
}

// ── the guard reads the app's database ──────────────────────────────────────────────────────────────
{
  const app = "postgresql://neondb_owner:app-pw-123@ep-cool-name-123456-pooler.eu-central-1.aws.neon.tech/eve?sslmode=require";
  assert(databaseMismatch(url, app) === null, "the guard on the direct host and the app on the pooled host of one endpoint match");
  const develop = "postgresql://neondb_owner:dev-pw-456@ep-other-777777-pooler.eu-central-1.aws.neon.tech/eve?sslmode=require";
  const why = databaseMismatch(url, develop) ?? "";
  assert(why.includes("ep-other-777777-pooler") && why.includes(GUARD_VARIABLE), "another endpoint (develop's, say) is refused, naming both hosts");
  assert(!why.includes("app-pw") && !why.includes("dev-pw") && !why.includes("Zx9") && !why.includes("neondb_owner"), "…and nothing but the hosts");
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
  const build = JSON.parse(readFileSync("package.json", "utf8")).scripts.build as string;
  assert(/^tsx scripts\/deploy-guard\.ts && next build$/.test(build), "package.json's build runs the guard before next build");
  const real: JournalEntry[] = JSON.parse(readFileSync(JOURNAL_PATH, "utf8")).entries;
  assert(journalProblem({ entries: real }) === null, `the real journal is sound (${real.length} entries)`);
  assert(new Set(real.map((e) => e.when)).size === real.length, "no two of the real journal's entries share a `when` (one row would answer for both)");
}

// ═══ the runner, spawned ══════════════════════════════════════════════════════════════════════════════

const repo = process.cwd();
const tsxCli = join(repo, "node_modules", "tsx", "dist", "cli.mjs");
const guard = join(repo, "scripts", "deploy-guard.ts");
/** Only what node and tsx need from this shell: never a VERCEL_ENV, DATABASE_URL or the guard's variable. */
const baseEnv: Record<string, string> = Object.fromEntries(
  ["PATH", "Path", "PATHEXT", "SystemRoot", "SYSTEMROOT", "TEMP", "TMP", "TMPDIR", "HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA"]
    .filter((k) => process.env[k] !== undefined)
    .map((k) => [k, process.env[k]!]),
);
/** Next's types make NODE_ENV required on ProcessEnv; a child's environment here has none on purpose. */
const envOf = (vars: Record<string, string>) => ({ ...baseEnv, ...vars }) as unknown as NodeJS.ProcessEnv;
type Run = { code: number | null; out: string };
const runSync = (vars: Record<string, string>, cwd = repo): Run => {
  const r = spawnSync(process.execPath, [tsxCli, guard], { cwd, env: envOf(vars), encoding: "utf8", timeout: 40_000 });
  return { code: r.status, out: `${r.stdout ?? ""}${r.stderr ?? ""}` };
};
const runAsync = (vars: Record<string, string>): Promise<Run> =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, [tsxCli, guard], { cwd: repo, env: envOf(vars) });
    let out = "";
    child.stdout.on("data", (d: Buffer) => (out += d));
    child.stderr.on("data", (d: Buffer) => (out += d));
    const kill = setTimeout(() => child.kill(), 40_000);
    child.on("close", (code: number | null) => {
      clearTimeout(kill);
      resolve({ code, out });
    });
  });

// ── every refusal that needs no network ──────────────────────────────────────────────────────────────
// Nothing listens on port 1: should a refusal ever fall through to connecting, it fails another way,
// and the message assertions below catch that too.
const NOWHERE = "postgres://g:pw@127.0.0.1:1/eve";
{
  const r = runSync({ VERCEL_ENV: "production", DATABASE_URL: NOWHERE });
  assert(r.code === 1 && r.out.includes(`STOP - ${GUARD_VARIABLE} is not set`), "runner: production with no variable exits 1, saying so");
}
{
  const r = runSync({ VERCEL_ENV: "production", DATABASE_URL: NOWHERE, [GUARD_VARIABLE]: "https://not-postgres.example/x" });
  assert(r.code === 1 && /not a postgres:\/\/ connection string/.test(r.out), "runner: a value that is not postgres:// exits 1");
}
{
  const plain = "postgres://g:pw@ep-x.eu-central-1.aws.neon.tech/eve?sslmode=disable";
  const r = runSync({ VERCEL_ENV: "production", DATABASE_URL: plain.replace("?sslmode=disable", ""), [GUARD_VARIABLE]: plain });
  assert(r.code === 1 && /sslmode=disable/.test(r.out) && !r.out.includes("checking"), "runner: a non-TLS sslmode exits 1 before connecting");
}
{
  const r = runSync({ VERCEL_ENV: "preview", [GUARD_VARIABLE]: NOWHERE });
  assert(r.code === 0 && /skipped - VERCEL_ENV is "preview"/.test(r.out), "runner: a preview build exits 0, skipped");
}
{
  const r = runSync({});
  assert(r.code === 0 && /skipped - VERCEL_ENV is not set/.test(r.out), "runner: CI or a laptop exits 0, skipped");
}
{
  const r = runSync({ VERCEL: "1" });
  assert(r.code === 1 && /STOP - VERCEL is set but VERCEL_ENV is not/.test(r.out), "runner: VERCEL set without VERCEL_ENV exits 1");
}
{
  const r = runSync({ VERCEL_ENV: "production", [GUARD_VARIABLE]: `${NOWHERE}?sslmode=disable` });
  assert(r.code === 1 && /DATABASE_URL is not set in this build/.test(r.out), "runner: production with no DATABASE_URL exits 1");
}
{
  const r = runSync({ VERCEL_ENV: "production", DATABASE_URL: "postgres://app:x@elsewhere.example/eve", [GUARD_VARIABLE]: `${NOWHERE}?sslmode=disable` });
  assert(r.code === 1 && /but the app's DATABASE_URL is elsewhere.example/.test(r.out), "runner: another endpoint than the app's exits 1");
}
{
  const dir = mkdtempSync(join(tmpdir(), "deploy-guard-"));
  mkdirSync(join(dir, "drizzle", "meta"), { recursive: true });
  writeFileSync(join(dir, JOURNAL_PATH), JSON.stringify({ version: "7", dialect: "postgresql", entries: [] }));
  const r = runSync({ VERCEL_ENV: "production", DATABASE_URL: NOWHERE, [GUARD_VARIABLE]: `${NOWHERE}?sslmode=disable` }, dir);
  rmSync(dir, { recursive: true, force: true });
  assert(r.code === 1 && /names no migration at all/.test(r.out), "runner: an empty journal exits 1");
}

// ── against a fake Postgres that answers the one query ───────────────────────────────────────────────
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

/** Just enough of the wire protocol for postgres.js's simple query: trust auth, one result, terminate. */
function reply(answer: Answer): Buffer {
  if (answer.error) {
    const body = Buffer.concat([Buffer.from("S"), cstr("ERROR"), Buffer.from("V"), cstr("ERROR"), Buffer.from("C"), cstr(answer.error.code), Buffer.from("M"), cstr(answer.error.message), Buffer.from([0])]);
    return Buffer.concat([msg("E", body), msg("Z", Buffer.from("I"))]);
  }
  const rows = answer.rows ?? [];
  const field = (name: string, oid: number) => Buffer.concat([cstr(name), i32(0), i16(0), i32(oid), i16(-1), i32(-1), i16(0)]);
  const out = [msg("T", Buffer.concat([i16(2), field("hash", 25), field("created_at", 20)]))];
  for (const r of rows) {
    const cell = (v: string | null) => (v === null ? i32(-1) : Buffer.concat([i32(Buffer.byteLength(v)), Buffer.from(v)]));
    out.push(msg("D", Buffer.concat([i16(2), cell(r.hash), cell(r.created_at)])));
  }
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
          seen.queries.push(body.toString("utf8").replace(/\0$/, ""));
          socket.write(reply(answer));
        }
      }
    });
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve({ port: (server.address() as net.AddressInfo).port, seen, close: () => server.close() })),
  );
}

const realJournal: JournalEntry[] = JSON.parse(readFileSync(JOURNAL_PATH, "utf8")).entries;
const realHashed = hashedEntries(realJournal, (tag) => readFileSync(join("drizzle", `${tag}.sql`), "utf8")).entries;
const realRows = realHashed.map((e) => ({ hash: e.hashes![0], created_at: String(e.when) }));
const newest = realHashed[realHashed.length - 1];

async function against(answer: Answer, opts: { tls?: boolean } = {}): Promise<Run & { seen: Seen }> {
  const fake = await fakePostgres(answer);
  const at = `postgres://eve_deploy_guard:pw-123456@127.0.0.1:${fake.port}/eve`;
  const r = await runAsync({ VERCEL_ENV: "production", DATABASE_URL: at, [GUARD_VARIABLE]: opts.tls ? at : `${at}?sslmode=disable` });
  fake.close();
  return { ...r, seen: fake.seen };
}

async function runnerAgainstFakes() {
  const plan: [Answer, { tls?: boolean }?][] = [
    [{ rows: realRows }],
    [{ rows: realRows.slice(0, -1) }],
    [{ rows: [...realRows.slice(0, -1), { hash: realRows[realRows.length - 1].hash, created_at: "1790000000000" }] }],
    [{ rows: [...realRows, { hash: "x", created_at: null }] }],
    [{ rows: realRows.map((r, i) => (i === 3 ? { ...r, hash: "e".repeat(64) } : r)) }],
    [{ error: { code: "42501", message: "permission denied for schema drizzle" } }],
    [{ rows: realRows }, { tls: true }],
  ];
  const cases: (Run & { seen: Seen })[] = [];
  for (const [answer, opts] of plan) cases.push(await against(answer, opts)); // one at a time: CI runs eight checks at once
  const [pass, missing, renumbered, nullRow, edited, denied, plaintext] = cases;
  assert(pass.code === 0 && new RegExp(`all ${realJournal.length} migrations`).test(pass.out), `runner: every real migration applied exits 0 (${realJournal.length} checked)`);
  assert(pass.seen.queries.length === 1 && /^select hash, created_at from drizzle\.__drizzle_migrations$/.test(pass.seen.queries[0]), "…sending exactly one query, and only the one it means to");
  assert(missing.code === 1 && missing.out.includes(newest.tag) && /STOP - the production database lacks 1/.test(missing.out), `runner: the newest row missing exits 1, naming ${newest.tag}`);
  assert(renumbered.code === 1 && /ALREADY APPLIED/.test(renumbered.out) && /Do NOT run db:migrate:prod/.test(renumbered.out), "runner: a renumbered migration exits 1, warning off db:migrate:prod");
  assert(nullRow.code === 1 && /have no created_at/.test(nullRow.out), "runner: a row with no created_at exits 1");
  assert(edited.code === 0 && new RegExp(`warning - the applied row of ${realHashed[3].tag}`).test(edited.out), "runner: an edited file warns and exits 0");
  assert(denied.code === 1 && /USAGE on schema drizzle/.test(denied.out) && !denied.out.includes("pw-123456"), "runner: a permission error exits 1, naming the grants, printing no password");
  assert(plaintext.code === 1 && plaintext.seen.sslRequest && plaintext.seen.tlsHello && plaintext.seen.queries.length === 0, "runner: a server that offers no TLS gets no query: the guard asks for TLS, insists, and exits 1");
  assert(![pass, missing, renumbered, nullRow, edited, denied, plaintext].some((r) => r.out.includes("pw-123456")), "runner: no line of any run carries the password");
}

runnerAgainstFakes().then(
  () => console.log("deploy guard: all checks passed"),
  (e) => {
    console.error(`FAIL: ${e instanceof Error ? e.stack : e}`);
    process.exit(1);
  },
);

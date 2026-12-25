// `npm run db:local` — a throwaway Postgres 18 on this machine, from npm: no Docker, no image pulled
// from a registry (EVE-174). CI's isolation job starts its database with it; so does the
// local-postgres skill, for any `db:verify:*` run.
//
//   npm ci --prefix scripts/local-postgres          once: the binaries (this folder's own package)
//   npm run db:local                                start a server for DATABASE_URL, return when it is ready
//   npm run db:local -- --dir <folder>              keep its data there (default: <tmp>/eve-postgres-<port>)
//   npm run db:local -- --stop [--dir <folder>]     stop it
//
// DATABASE_URL says what to start: its user, password, port and database (default
// postgres://eve:eve@127.0.0.1:5432/eve), so the server always matches the address the migrations and
// the verify scripts are about to use. Only a host on this machine: it is a server it starts, never
// one it reaches. No .env file is read.
//
// The binaries are the `embedded-postgres` package's: Postgres built for each platform and shipped
// through npm, so they come from the npm cache and not from a container registry. CI used to run
// Postgres as a service container pulled anonymously from Docker Hub, then from Amazon's mirror, and
// both throttle GitHub's shared runners: "429" on 2026-12-16, "Data limit exceeded" on 2026-12-25,
// each failing a required check before a line of ours ran.
//
// That package is installed HERE, from this folder's package.json and lockfile, not as a dependency of
// the app: it depends on `pg`, and drizzle-kit migrates with `pg` whenever it can resolve it, so in the
// app's node_modules it would quietly change the driver behind `db:migrate` and `db:migrate:prod`
// (postgres-js today).
//
// The server is started with `pg_ctl start --wait`, not the package's own start(): that one keeps
// Postgres a child of this process and stops it when this process exits, so it would die with the CI
// step that ran it. pg_ctl detaches the server and returns once it accepts connections; the next step
// finds it running, and the runner stops it when the job ends.
//
// Throwaway by design: fsync off, UTF8 with locale C (the same on Windows and Linux, where the
// machine's own locale would otherwise decide; WIN1255 refuses characters like "←" that Neon takes).
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync, appendFileSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import postgres from "postgres";

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "::1", "[::1]"];
const DEFAULT_URL = "postgres://eve:eve@127.0.0.1:5432/eve";

type Binaries = { pg_ctl: string; initdb: string; postgres: string };

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

/** The platform's package: embedded-postgres lists one per platform as an optional dependency, and npm
 *  installs only the one that fits this machine. */
async function binaries(): Promise<Binaries> {
  const platform = process.platform === "win32" ? "windows" : process.platform;
  const name = `@embedded-postgres/${platform}-${process.arch}`;
  const bin = (await import(name).catch(() => null)) as Binaries | null;
  if (!bin?.pg_ctl) fail(`${name} is not installed: run npm ci --prefix scripts/local-postgres (if it is, embedded-postgres has no build for this platform).`);
  // The shared libraries' symlinks: an npm tarball cannot hold one, so the package recreates them in a
  // postinstall, and npm 11 skips a dependency's install scripts until they are approved. The same
  // script, run here, is a no-op once they exist (and on Windows, which has none).
  const root = path.resolve(path.dirname(bin.postgres), "..", "..");
  const hydrate = path.join(root, "scripts", "hydrate-symlinks.js");
  if (existsSync(hydrate)) {
    const { hydrateSymlinks } = (await import(pathToFileURL(hydrate).href)) as { hydrateSymlinks: () => Promise<void> };
    await hydrateSymlinks();
  }
  return bin;
}

function run(file: string, args: string[], label: string) {
  const result = spawnSync(file, args, { stdio: ["ignore", "inherit", "inherit"] });
  if (result.status !== 0) fail(`${label} failed (exit ${result.status ?? result.signal}).`);
}

/** pg_ctl's own answer, not the pid file's presence: a server that crashed leaves the file behind. */
function running(bin: Binaries, dir: string): boolean {
  return spawnSync(bin.pg_ctl, ["status", `--pgdata=${dir}`], { stdio: "ignore" }).status === 0;
}

async function main() {
  const url = new URL(process.env.DATABASE_URL || DEFAULT_URL);
  if (!LOCAL_HOSTS.includes(url.hostname)) fail(`DATABASE_URL points at ${url.hostname}. This starts a Postgres on this machine; give it a localhost address.`);
  const port = Number(url.port || 5432);
  const user = decodeURIComponent(url.username || "eve");
  const password = decodeURIComponent(url.password || "eve");
  const database = decodeURIComponent(url.pathname.replace(/^\//, "") || "eve");
  const dir = path.resolve(arg("--dir") ?? path.join(os.tmpdir(), `eve-postgres-${port}`));
  const log = path.join(dir, "server.log");
  const bin = await binaries();

  if (process.argv.includes("--stop")) {
    if (!existsSync(path.join(dir, "PG_VERSION")) || !running(bin, dir)) return console.log(`no server running from ${dir}`);
    run(bin.pg_ctl, ["stop", "--wait", "--mode=fast", `--pgdata=${dir}`], "pg_ctl stop");
    return;
  }
  if (process.getuid?.() === 0) fail("Postgres refuses to run as root - run this as an ordinary user.");

  if (!existsSync(path.join(dir, "PG_VERSION"))) {
    mkdirSync(dir, { recursive: true });
    const pwfile = path.join(os.tmpdir(), `eve-postgres-pw-${randomUUID()}`);
    writeFileSync(pwfile, `${password}\n`);
    try {
      run(
        bin.initdb,
        [`--pgdata=${dir}`, `--username=${user}`, `--pwfile=${pwfile}`, "--auth=scram-sha-256", "--encoding=UTF8", "--locale=C", "--no-sync", "--no-instructions"],
        "initdb",
      );
    } finally {
      rmSync(pwfile, { force: true });
    }
    // Later lines of postgresql.conf win. TCP on this machine only, no Unix socket (its compiled-in
    // folder may not exist or be writable), and none of the durability a throwaway database never needs.
    appendFileSync(
      path.join(dir, "postgresql.conf"),
      [
        "",
        "# scripts/local-postgres/server.ts",
        "listen_addresses = 'localhost'",
        "unix_socket_directories = ''",
        "fsync = off",
        "synchronous_commit = off",
        "full_page_writes = off",
        "",
      ].join("\n"),
    );
  }

  if (running(bin, dir)) {
    console.log(`a server is already running from ${dir} (npm run db:local -- --stop to stop it)`);
  } else {
    // None of this process's handles go to pg_ctl. On Windows it starts the server under a `cmd /C`
    // that lives as long as the server and inherits pg_ctl's stdout: given the caller's, it holds the
    // caller's pipe open and the caller (a shell, a CI step) waits for as long as Postgres runs. Its
    // messages are in the log, printed below if the start fails.
    const started = spawnSync(bin.pg_ctl, ["start", "--wait", "--timeout=60", `--pgdata=${dir}`, `--log=${log}`, "-o", `-p ${port}`], {
      stdio: "ignore",
    });
    if (started.status !== 0) {
      if (existsSync(log)) console.error(readFileSync(log, "utf8"));
      fail(`pg_ctl start failed (exit ${started.status ?? started.signal}).`);
    }
  }

  const sql = postgres({ host: "127.0.0.1", port, user, password, database: "postgres", max: 1, onnotice: () => {} });
  try {
    const [{ version }] = await sql<{ version: string }[]>`select version()`;
    const exists = await sql`select 1 from pg_database where datname = ${database}`;
    if (!exists.length) await sql.unsafe(`create database "${database.replaceAll('"', '""')}"`);
    console.log(`${version.split(",")[0]} on port ${port}, database "${database}", data in ${dir}`);
  } finally {
    await sql.end();
  }
}

main().catch((error) => fail(error instanceof Error ? (error.stack ?? error.message) : String(error)));

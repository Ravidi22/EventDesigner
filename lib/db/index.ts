// The database handle. Server-only: every importer of this file is a `"use server"` module or a
// script, never a component that ships to the browser.
//
// Two things this file is careful about, both of which bite in exactly this setup:
//
//  1. IT CONNECTS LAZILY. The previous version read DATABASE_URL and threw at module scope, which
//     turns a missing env var into a crash at import time — including during a build, where nothing
//     was going to run a query anyway. The connection is opened on first use instead, so importing
//     the module is free and the error, when it comes, names the fix.
//
//  2. IT KEEPS ONE POOL ACROSS HOT RELOADS. Next's dev server re-evaluates modules on every edit.
//     A pool created at module scope would be recreated each time while the old one keeps its
//     sockets, and a morning's editing quietly exhausts Postgres' connection limit — which then
//     looks like a mysterious "too many clients" error unrelated to whatever you last typed.
//     Caching on globalThis is what survives the re-evaluation.
//
// A SECOND, READ-ONLY POOL (EVE-41): when the request is marked read-only (./read-only.ts — an
// operator viewing a business), db() returns a client that runs every statement in a read-only
// transaction of its own and never touches a session's settings (./read-only-pool.ts), so Postgres
// refuses the request's writes and nothing outlives a transaction on a pooled server connection. Lazy
// too: most processes never open it.
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import { keeper, workerRequest } from "@/lib/platform/workers";
import { isReadOnly } from "./read-only";
import { readOnlyClient } from "./read-only-pool";

type Pool = ReturnType<typeof postgres>;
type Db = ReturnType<typeof drizzle<typeof schema>>;

interface Holder {
  __evePool?: Pool;
  __eveDb?: Db;
  __eveReadPool?: Pool;
  __eveReadDb?: Db;
}

/** Connections per pool, the writable one and the read-only one alike (see db() below). */
const POOL_MAX = 10;

function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Run `cp .env.example .env.local`, then `docker compose up -d`.",
    );
  }
  return url;
}

/**
 * The Drizzle client, connected on first call.
 *
 * A function rather than a const so that importing this module never opens a socket — see (1).
 */
export function db(): Db {
  if (isReadOnly()) return readOnlyDb();
  const holder = keeper<Holder>();
  if (holder.__eveDb) return holder.__eveDb;

  const worker = workerRequest();
  if (worker) {
    holder.__eveDb = drizzle(workerPool(holder, worker.databaseUrl), { schema });
    return holder.__eveDb;
  }

  const url = databaseUrl();

  // `max` is deliberately small. Each Postgres connection costs 1–3MB of server RAM, and a pooled
  // serverless deployment multiplies whatever number sits here by the number of live instances.
  // Ten is plenty for one studio; the ceiling that matters is the provider's, not this app's.
  // The read-only pool below takes the same number (PR #118 re-review): a view's statement holds its
  // connection for four round trips, so a page's parallel reads need as many connections, not fewer.
  holder.__evePool ??= postgres(url, { max: POOL_MAX, idle_timeout: 20, connect_timeout: 10 });
  holder.__eveDb = drizzle(holder.__evePool, { schema });
  return holder.__eveDb;
}

/** On Cloudflare Workers (EVE-101): a client for ONE request, to Hyperdrive, which holds the real pool
 *  beside the database. Five is Cloudflare's number: a request may hold six connections open at once,
 *  and a file read needs one too. No idle timeout: the request's end closes it. */
function workerPool(holder: Holder, url: string): Pool {
  return (holder.__evePool ??= postgres(url, { max: 5, connect_timeout: 10 }));
}

/** The client a read-only request gets: the same database, every statement in a `BEGIN READ ONLY`
 *  of its own (./read-only-pool.ts). NO session setting, on purpose: behind Neon's pooler a server
 *  connection moves between clients, and a session left read-only could fail an ordinary request's
 *  writes (PR #118 review). Its own pool all the same, so a view's queries queue apart. */
function readOnlyDb(): Db {
  const holder = keeper<Holder>();
  if (holder.__eveReadDb) return holder.__eveReadDb;
  const worker = workerRequest();
  if (worker) {
    // The request's one pool: a second would pass the six-connection limit (workerPool).
    holder.__eveReadDb = drizzle({ client: readOnlyClient(workerPool(holder, worker.databaseUrl)), schema });
    return holder.__eveReadDb;
  }
  holder.__eveReadPool ??= postgres(databaseUrl(), { max: POOL_MAX, idle_timeout: 20, connect_timeout: 10 });
  holder.__eveReadDb = drizzle({ client: readOnlyClient(holder.__eveReadPool), schema });
  return holder.__eveReadDb;
}

export { schema };

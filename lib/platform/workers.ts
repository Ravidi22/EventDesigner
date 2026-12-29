// Is this process a Cloudflare Worker, and what belongs to the request it is answering (EVE-101)?
//
// The app runs on Vercel (Node) and, for the trial, on Cloudflare Workers, from the same source. A
// Worker differs in one way the code has to know about: a socket opened while answering one request
// may not be used by another. So what the app keeps on globalThis for the life of a Node process
// (the pool in lib/db/index.ts, the Better Auth instance in lib/auth/auth.ts) lives here for the life
// of one REQUEST instead.
//
// WHO SETS IT: cloudflare/worker.ts, the Worker's entry, and nothing else. It puts an
// AsyncLocalStorage on globalThis under the symbol below and runs each request inside it. On globalThis
// because the entry and the Next server are two bundles, each with its own copy of every module.
// On Vercel, in scripts and in CI the symbol is never set: both functions answer "no" and every
// caller takes the path it always took. No header and no environment variable can turn this on.
//
// Pure: no imports, so the Worker's entry can share it.

/** What is kept for one request in a Worker. The callers own the keys, as they do on globalThis. */
export interface WorkerRequest {
  /** Hyperdrive's address for the database. Never DATABASE_URL, which a Worker does not have. */
  readonly databaseUrl: string;
  readonly kept: object;
}

const KEY = Symbol.for("eve.worker-request");
type Store = { getStore(): WorkerRequest | undefined };
const slot = globalThis as typeof globalThis & { [KEY]?: Store };

/** The Worker's entry only: say that this process is a Worker, and where its requests are kept. */
export function installWorkerRequests(store: Store): void {
  slot[KEY] = store;
}

/** True in a Worker, inside a request or not. For what cannot run there at all. */
export function onWorkers(): boolean {
  return slot[KEY] !== undefined;
}

/** The request being answered in a Worker; null everywhere else. Throws in a Worker outside a
 *  request: falling back to globalThis there would share a socket between requests. */
export function workerRequest(): WorkerRequest | null {
  const store = slot[KEY];
  if (!store) return null;
  const request = store.getStore();
  if (!request) throw new Error("no request to keep a connection for (Cloudflare Workers)");
  return request;
}

/** Where a once-only value is kept: this request in a Worker, the process everywhere else. */
export function keeper<T extends object>(): T {
  return (workerRequest()?.kept ?? globalThis) as T;
}

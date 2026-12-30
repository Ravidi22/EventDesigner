// npm run check:workers: the seam between Vercel and Cloudflare Workers (EVE-101), run in Node.
//   · off Workers nothing changes: one handle for the process, and no Cloudflare header is believed;
//   · in a Worker each request has its own database client and auth instance, and none outside one;
//   · the caller's address is Cloudflare's word, never what the caller typed;
//   · what cannot run there refuses, rather than running with less.
import { AsyncLocalStorage } from "node:async_hooks";
import { withClientIp } from "@/cloudflare/client-ip";
import { auth } from "@/lib/auth/auth";
import { db } from "@/lib/db";
import { CLEAN_IMAGE_ERRORS, cleanImage } from "@/lib/files/clean-image";
import { fileDriver } from "@/lib/files/driver";
import { fetchRemoteImage, REMOTE_IMAGE_ERRORS } from "@/lib/files/remote-image";
import { checkRedirectUri } from "@/lib/google/config";
import { installWorkerRequests, onWorkers, workerRequest, type WorkerRequest } from "./workers";

function assert(ok: boolean, what: string): void {
  if (!ok) throw new Error(what);
}
function throws(work: () => unknown): boolean {
  try {
    work();
    return false;
  } catch {
    return true;
  }
}

async function main() {
  // Addresses nothing listens on; the clients connect lazily, and nothing here runs a query.
  process.env.DATABASE_URL = "postgres://node:x@127.0.0.1:1/node";
  process.env.BETTER_AUTH_SECRET = "check-only-not-a-secret-0123456789abcdef";
  process.env.APP_URL = "https://trial.example";
  for (const name of ["VERCEL", "R2_ACCOUNT_ID", "R2_BUCKET"]) delete process.env[name];
  const redirect = (redirectUri: string) => checkRedirectUri({ clientId: "a", clientSecret: "b", redirectUri, tokenKey: Buffer.alloc(32) }).state;

  // ── Node (Vercel, scripts, CI) ──
  assert(!onWorkers() && workerRequest() === null, "a Node process is not a Worker");
  const node = db();
  assert(node === db() && auth() === auth(), "Node keeps one handle for the process");
  assert(node.$client.options.max === 10 && node.$client.options.database === "node", "Node's pool is what it was");
  assert(fileDriver().name === "local", "Node without R2 keeps files on its disk");
  assert(redirect("https://elsewhere.example/cb") === "ok", "off a platform the redirect URI is not judged");

  // ── The client's address ──
  const forged = new Headers({ "x-forwarded-for": "6.6.6.6", "x-real-ip": "6.6.6.6", "cf-connecting-ip": "203.0.113.9", cookie: "a=b" });
  const told = withClientIp(forged);
  assert(told.get("x-forwarded-for") === "203.0.113.9" && told.get("x-real-ip") === "203.0.113.9", "Cloudflare's address replaces a typed one");
  assert(told.get("cookie") === "a=b", "other headers pass");
  const unsaid = withClientIp(new Headers({ "x-forwarded-for": "6.6.6.6", "x-real-ip": "6.6.6.6" }));
  assert(!unsaid.has("x-forwarded-for") && !unsaid.has("x-real-ip"), "with no word from Cloudflare a typed address is dropped");

  // ── A Worker (from here on: installing cannot be undone, as in a Worker) ──
  const requests = new AsyncLocalStorage<WorkerRequest>();
  installWorkerRequests(requests);
  const request = <T>(work: () => T) => requests.run({ databaseUrl: "postgres://hyper:x@127.0.0.1:1/hyper", kept: {} }, work);
  const first = request(() => ({ db: db(), again: db(), auth: auth(), authAgain: auth() }));
  const second = request(() => ({ db: db(), auth: auth() }));
  assert(first.db === first.again && first.auth === first.authAgain, "one client and one auth instance within a request");
  assert(first.db !== second.db && first.auth !== second.auth && first.db !== node, "never another request's, nor the process's");
  assert(first.db.$client.options.database === "hyper", "the address is Hyperdrive's, whatever DATABASE_URL says");
  assert(first.db.$client.options.max === 5, "five connections: Cloudflare allows six at once");
  assert(throws(() => db()) && throws(() => auth()), "outside a request there is no client to share");

  assert(throws(() => fileDriver()), "a Worker without R2 refuses files rather than losing them");
  const remote = await fetchRemoteImage("https://images.example.com/a.jpg", { resolve: () => assert(false, "a name was looked up") });
  assert("error" in remote && remote.error === REMOTE_IMAGE_ERRORS.off, "a picture by address is off, before any lookup");
  const drawn = await cleanImage(Buffer.from("x"), "image/jpeg", "product");
  assert("error" in drawn && drawn.error === CLEAN_IMAGE_ERRORS.off, "the redraw is off, and nothing passes undrawn");
  assert(redirect("https://elsewhere.example/cb") === "host-differs" && redirect("https://trial.example/cb") === "ok", "Google's redirect URI is judged against APP_URL");
  console.log("workers: OK");
  // Better Auth is still trying to reach the database that is not there.
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

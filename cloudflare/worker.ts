// The Worker's entry (wrangler.jsonc `main`): the OpenNext handler, with two things done first for
// each request (EVE-101). See lib/platform/workers.ts and ./client-ip.ts for why.
import { AsyncLocalStorage } from "node:async_hooks";
import { installWorkerRequests, type WorkerRequest } from "../lib/platform/workers";
import { withClientIp } from "./client-ip";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- the file exists only after a build, so expect-error would fail then
// @ts-ignore -- written by `npm run cf:build`; absent from a plain checkout
import openNext from "../.open-next/worker.js";

/** The bindings this file uses (wrangler.jsonc). */
interface Env {
  HYPERDRIVE: { connectionString: string };
}

const requests = new AsyncLocalStorage<WorkerRequest>();
installWorkerRequests(requests);

const worker = {
  fetch(request: Request, env: Env, ctx: unknown): Promise<Response> {
    // The client opened in here is not closed by hand: a page streams, and `after()` works, past this
    // function's return. The runtime drops a request's sockets when the request is over.
    const scope: WorkerRequest = { databaseUrl: env.HYPERDRIVE.connectionString, kept: {} };
    const asked = new Request(request, { headers: withClientIp(request.headers) });
    return requests.run(scope, () => openNext.fetch(asked, env, ctx));
  },
};
export default worker;

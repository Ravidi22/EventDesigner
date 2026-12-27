// SCRIPTS ONLY, and imported FIRST: before any module that loads Next's server internals.
//
// Next builds its request stores (workAsyncStorage, lib/db/read-only.ts) from
// globalThis.AsyncLocalStorage, which its server sets up at start. A plain tsx script has none, so
// the stores Next builds there are fakes whose run() throws, and asOneRequestForScript (the one way a
// script's view is marked, PR #118 review) could not run. This gives the script the same
// AsyncLocalStorage a server has. In a server it changes nothing (the `??=`).
import { AsyncLocalStorage } from "node:async_hooks";

const holder = globalThis as typeof globalThis & { AsyncLocalStorage?: typeof AsyncLocalStorage };
holder.AsyncLocalStorage ??= AsyncLocalStorage;

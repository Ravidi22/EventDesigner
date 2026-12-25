// The request's read-only mark (EVE-41, the admin console's "view as").
//
// When an operator views a business, currentSession() (lib/auth/session.ts) marks the request, and
// db() (./index.ts) then hands out a SECOND pool that runs every statement in a read-only transaction
// of its own (./read-only-pool.ts) — so Postgres itself refuses the request's writes, whichever code
// path issued them. The mark must be set before db() is asked for the handle it returns; db() reads it
// every call.
//
// WHICH HOLDER, AND WHY — Next's own per-request store, `workAsyncStorage` (one WorkStore object per
// request: a page render, a server action and the render after it, a route handler). The mark is
// that object's membership in a WeakSet: it dies with the request, and no other request, running at
// the same time or later, ever holds the same object. A module variable would leak one request's mark
// into every other.
//
// Proven in a real request (2026-12-24, plan Task 1, Next 16.5, under BOTH `next dev` and `next build`
// + `next start`): a temporary page and a form-posted server action each marked the request and then
// ran `UPDATE users SET name = name WHERE id = <self>` through db(), in two shapes: the mark set in the
// same function, and set inside an awaited helper AFTER an await of its own (the shape currentSession()
// will have). All four were refused ("cannot execute UPDATE in a read-only transaction"); the same page
// and action unmarked, requested next, went through:
//
//   PAGE   mark=true  nested=false -> REFUSED: cannot execute UPDATE in a read-only transaction
//   PAGE   mark=true  nested=true  -> REFUSED: cannot execute UPDATE in a read-only transaction
//   ACTION mark=true  nested=false -> REFUSED: cannot execute UPDATE in a read-only transaction
//   ACTION mark=true  nested=true  -> REFUSED: cannot execute UPDATE in a read-only transaction
//   PAGE / ACTION mark=false       -> WENT THROUGH (the next request is not marked)
//
// KNOWN LIMIT: work that runs outside the request's async context (a timer, a module-level promise
// started by an earlier request) sees no WorkStore and is not marked.
//
// Two holders were tried first and FAILED, so do not go back to them:
//  - React's cache() box (the plan's first choice): held in a page, but inside a server action cache()
//    calls through every time, so the mark was gone by the next line (isReadOnly() false, UPDATE went
//    through).
//  - AsyncLocalStorage.enterWith: held when the mark and db() share one function, but a mark set in an
//    awaited helper after its own await does not reach the caller (the caller's continuation restores
//    its own context), in a page and in an action alike. currentSession() is exactly that helper.
//
// ⚠ `next/dist/server/app-render/work-async-storage.external` is Next's INTERNAL module (the
// `.external` modules are the ones Next keeps as one instance across its bundles, which is why the
// app's copy is Next's copy). It FAILS CLOSED: if an upgrade moved or duplicated it, getStore() would
// answer undefined and markReadOnly() would THROW, so a view would error rather than run writable.
// Re-run the view-as sweep (plan Task 10) on every Next upgrade.
//
// ONE PATH, scripts included (PR #118 review, finding 2). Outside a server there is no store, so a
// script runs the work it wants marked inside asOneRequestForScript(), which gives it a store of its
// own: markReadOnly() then takes the very WeakSet path a request takes, and the verifies test that
// path. (A script switch of its own, the first version, let `markReadOnly()` turn into a no-op with
// db:verify:view-as still passing.) The request-level probe (npm run db:probe:view-as, against a
// running server) is what proves Next's own store still carries the mark: run it on every Next upgrade.
import { workAsyncStorage } from "next/dist/server/app-render/work-async-storage.external";

/** The requests marked read-only: Next's WorkStore objects, so each mark ends with its request. */
const marked = new WeakSet<object>();

/** Mark THIS request read-only: every db() after this returns the read-only pool. Cannot be undone
 *  for the rest of the request, on purpose. Throws outside a request: a mark that silently did
 *  nothing would leave a view writable. */
export function markReadOnly(): void {
  const request = workAsyncStorage.getStore();
  if (!request) throw new Error("markReadOnly() outside a request");
  marked.add(request);
}

/** Is this request read-only? */
export function isReadOnly(): boolean {
  const request = workAsyncStorage.getStore();
  return !!request && marked.has(request);
}

/** Scripts only: run `work` as a request of its own, so that a markReadOnly() inside it marks that
 *  "request" exactly as a server's would, and the mark ends with it. Refused in production, and inside
 *  a real request (whose own store this would hide). */
export function asOneRequestForScript<T>(work: () => Promise<T>): Promise<T> {
  if (process.env.NODE_ENV === "production") throw new Error("asOneRequestForScript is not available in production");
  if (workAsyncStorage.getStore()) throw new Error("asOneRequestForScript() inside a request");
  // A bare object: only its identity is used here. Next's own helpers that look inside a store find
  // nothing they need and fail as they do outside a request (revalidate, after: lib/db/revalidate.ts,
  // lib/after.ts). A script must have imported ./script-async-storage first, or Next's store is a fake
  // whose run() throws.
  return workAsyncStorage.run({} as Parameters<typeof workAsyncStorage.run>[0], work);
}

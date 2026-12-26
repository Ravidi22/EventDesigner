// Is this request an operator's read-only view of a business (EVE-41, spec §3 step 4, D5)?
//
// The database refuses the view's writes by itself (lib/db/read-only.ts): every db() the request asks
// for after the view resolved. What does not go through db() asks here and refuses too: mail
// (lib/email/send.ts, send-later.ts), notifications (lib/notifications/write.ts), the file store
// (lib/files/driver.ts: no upload ticket, no delete; driver-local.ts, store.ts, copy.ts: no file
// written), the local upload route, the data export, Better Auth (lib/auth/auth-call.ts: its writes go
// through its own handle) and Google Calendar (lib/google/api.ts, oauth.ts, sync.ts
// revokeRefreshTokens).
//
// NOT "nothing at all is written" (PR #118 review): Better Auth, on its own handle, still refreshes
// the OPERATOR's own auth_sessions row as it reads the cookie, and the operator's last_seen_at is
// stamped as on any visit. Only the operator's own rows, and never the business's.
//
// TRUE ONLY ONCE currentSession() HAS RESOLVED THE VIEW in this request — that is where the request is
// marked. Code that never asks who is signed in acts as nobody's business, so it is not the view's.
import { isReadOnly } from "@/lib/db/read-only";
import { VIEW_ONLY } from "./rules";

export { VIEW_ONLY };

export function inViewAs(): boolean {
  return isReadOnly();
}

/** Throw the view's refusal when this request is a view. */
export function refuseInView(): void {
  if (inViewAs()) throw new Error(VIEW_ONLY);
}

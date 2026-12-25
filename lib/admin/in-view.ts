// Is this request an operator's read-only view of a business (EVE-41, spec §3 step 4, D5)?
//
// The database refuses every write of a view by itself (lib/db/read-only.ts). What does not go through
// the database asks here and refuses too: mail (lib/email/send.ts, send-later.ts), notifications
// (lib/notifications/write.ts), the file store (lib/files/driver.ts: no upload ticket, no delete),
// the local upload route, the data export, Better Auth (lib/auth/auth-call.ts: its writes go through
// its own handle) and Google Calendar (lib/google/api.ts, oauth.ts).
//
// TRUE ONLY ONCE currentSession() HAS RESOLVED THE VIEW in this request — that is where the request is
// marked. Code that never asks who is signed in acts as nobody's business, so it is not the view's.
import { isReadOnly } from "@/lib/db/read-only";

/** What a refused change says (the ViewAs board's toast). */
export const VIEW_ONLY = "השינוי לא נשמר. זו צפייה בלבד.";

export function inViewAs(): boolean {
  return isReadOnly();
}

/** Throw the view's refusal when this request is a view. */
export function refuseInView(): void {
  if (inViewAs()) throw new Error(VIEW_ONLY);
}

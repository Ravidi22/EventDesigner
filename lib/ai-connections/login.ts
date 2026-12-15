// Back through /login while connecting an AI app (EVE-117) — PLAIN, shared by /connect, the approval
// page and its action.
//
// `expired=1` is not decoration: a browser that still sends a session cookie is bounced from /login
// to /dashboard by proxy.ts, and the AI app's window would never finish. With `expired` the proxy
// drops the cookie and shows the form, and `next` brings the person back. It is the way back for a
// session that ended (signed out in another tab) AND for one too old to approve a connection
// (sessionIsFresh): both sign in again, two-step included (PR #50 review).
//
// The way back is /connect with the request as the AI app sent it (the plugin's signing parameters
// taken off), never the signed approval-page query: that signature runs out, and /connect re-runs
// /oauth2/authorize, which signs afresh.
import { CONNECT_LOGIN_PAGE } from "@/lib/auth/oauth";
import { authorizeQuery } from "./rules";

export function reconnectLogin(query: string): string {
  const request = authorizeQuery(new URLSearchParams(query));
  return `/login?expired=1&next=${encodeURIComponent(`${CONNECT_LOGIN_PAGE}?${request}`)}`;
}

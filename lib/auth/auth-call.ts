// Call one of Better Auth's endpoints FROM A SERVER ACTION, through its router.
//
// WHY NOT auth().api.signInEmail(...): the direct API skips the router, and the router is where the
// rate limit runs (better-auth/dist/api/index.mjs, onRequest). A sign-in form whose action called the
// API directly would be a sign-in with no brute-force protection at all. So the actions build the
// same HTTP request a browser would send, hand it to auth().handler, and copy the Set-Cookie headers
// that come back into Next's cookie store — the same thing the nextCookies plugin does for the API.
//
// The client's IP and user agent are forwarded so the limit counts the person, not the server.
// Origin is set to the app's own: the server action itself has already been origin-checked by Next,
// and this request never left the process.
//
// ⚠ SERVER ONLY.
import { cookies, headers } from "next/headers";
import { parseSetCookieHeader, toCookieOptions } from "better-auth/cookies";
import { inViewAs } from "@/lib/admin/in-view";
import { AUTH_BASE_PATH, auth, authOrigin } from "./auth";

const FORWARDED = ["cookie", "user-agent", "x-forwarded-for", "x-real-ip", "accept-language"];

/** `cookies`: what the response set, by name, values decoded — confirmTwoStep reads the session
 *  Better Auth just made out of it (lib/auth/two-factor.ts sessionTokenOf). */
export type AuthCall<T> = { ok: true; data: T; cookies: Record<string, string> } | { ok: false; status: number; code: string | null };

/** `anonymous`: the call is made WITHOUT the caller's session cookie — for an endpoint that would
 *  otherwise act on the caller rather than on the address in the body. The admin console's resend of
 *  a verification mail (EVE-41) is one: with a session, Better Auth's /send-verification-email answers
 *  EMAIL_MISMATCH unless the address is the caller's own. The rate limit still counts the caller's IP. */
/* `carry`: the cookies an earlier call in THIS action was answered with (its `cookies`): the browser has
 * not sent them yet. The mailed code's send follows the password step this way (EVE-218). An emptied one is
 * taken off, so a session the password step ended is not sent along with the sign-in that replaced it. */
export async function callAuth<T = unknown>(path: string, body: Record<string, unknown>, opts: { anonymous?: boolean; carry?: Record<string, string> } = {}): Promise<AuthCall<T>> {
  // Refused in an operator's view (EVE-41): Better Auth writes through its own handle, not the view's
  // read-only one, and it would act on the cookie it is sent, which is the OPERATOR'S, while the
  // action calling it believes the caller is the business's owner.
  if (inViewAs()) return { ok: false, status: 403, code: "VIEW_ONLY" };
  const incoming = await headers();
  const outgoing = new Headers({ "content-type": "application/json", origin: authOrigin() });
  for (const name of FORWARDED) {
    if (opts.anonymous && name === "cookie") continue;
    const value = incoming.get(name);
    if (value) outgoing.set(name, value);
  }

  if (opts.carry) {
    const jar = new Map((outgoing.get("cookie") ?? "").split(/;\s*/).filter(Boolean).map((pair) => [pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1)] as const));
    for (const [name, value] of Object.entries(opts.carry)) {
      if (value) jar.set(name, encodeURIComponent(value));
      else jar.delete(name);
    }
    outgoing.set("cookie", [...jar].map(([name, value]) => `${name}=${value}`).join("; "));
  }

  const response = await auth().handler(
    new Request(`${authOrigin()}${AUTH_BASE_PATH}${path}`, {
      method: "POST",
      headers: outgoing,
      body: JSON.stringify(body),
    }),
  );

  const setCookie = response.headers.get("set-cookie");
  const set: Record<string, string> = {};
  if (setCookie) {
    const store = await cookies();
    for (const [name, attributes] of parseSetCookieHeader(setCookie)) {
      set[name] = attributes.value;
      const options = toCookieOptions(attributes);
      store.set(name, attributes.value, {
        ...options,
        sameSite: options.sameSite as "lax" | "strict" | "none" | undefined,
      });
    }
  }

  const payload = (await response.json().catch(() => null)) as (T & { code?: string }) | null;
  if (!response.ok) return { ok: false, status: response.status, code: payload?.code ?? null };
  return { ok: true, data: payload as T, cookies: set };
}

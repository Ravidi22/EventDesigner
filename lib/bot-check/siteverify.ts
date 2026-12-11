// Ask Cloudflare whether a Turnstile token is a pass (EVE-21; see ./rules.ts).
//
// FAILS CLOSED. When Cloudflare cannot be reached or answers nonsense, the request is refused with
// "try again in a minute": the ticket's line is "a sign-up without a valid token is refused", and a
// timeout is not a valid token. Better Auth's per-IP limit still stands behind this either way.
//
// `fetchFn` is injectable so the self-check (./siteverify.check.ts) can play Cloudflare. No Next
// imports — the caller (./refuse.ts) reads the request's headers and the configuration.
//
// ⚠ SERVER ONLY: it is handed the secret key.
import { SITEVERIFY_URL, isTestSecret, judgeSiteverify, type BotCheckAction } from "./rules";

export type SiteverifyOutcome = { ok: true } | { ok: false; unavailable: boolean; reason: string };

export interface SiteverifyInput {
  secret: string;
  token: string;
  action: BotCheckAction;
  remoteIp?: string;
  fetchFn?: typeof fetch;
  /** How long to wait for Cloudflare. A sign-up form should not hang on a stuck request. */
  timeoutMs?: number;
}

export async function siteverify(input: SiteverifyInput): Promise<SiteverifyOutcome> {
  const { secret, token, action, remoteIp, fetchFn = fetch, timeoutMs = 5000 } = input;
  const body = new URLSearchParams({ secret, response: token });
  if (remoteIp) body.set("remoteip", remoteIp);

  let payload: unknown;
  try {
    const response = await fetchFn(SITEVERIFY_URL, {
      method: "POST",
      body,
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    if (!response.ok) return { ok: false, unavailable: true, reason: `siteverify answered ${response.status}` };
    payload = await response.json();
  } catch (e) {
    return { ok: false, unavailable: true, reason: e instanceof Error ? e.name : "siteverify unreachable" };
  }

  const verdict = judgeSiteverify(payload, action, isTestSecret(secret));
  return verdict.ok ? verdict : { ok: false, unavailable: false, reason: verdict.reason };
}

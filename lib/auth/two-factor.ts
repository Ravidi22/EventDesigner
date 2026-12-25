// Two-step sign-in (EVE-49): what is ours around Better Auth's twoFactor plugin (lib/auth/auth.ts).
//
// PLAIN — no server-only imports — so the sign-in code screen can print the same number the
// plugin is configured with. Self-checked: npm run check:two-factor.
import { safeNext } from "./next-path";
import { ACCOUNT_DISABLED_CODE, ACCOUNT_DISABLED_LINE } from "./disabled";

/** "לזכור את המכשיר הזה ל־30 יום": how long a trusted device skips the code. */
export const TRUST_DEVICE_DAYS = 30;

const TOO_MANY = "יותר מדי ניסיונות. נסו שוב בעוד דקה.";

/** How recent a sign-in must be to weaken the account — turn two-step off, mint new backup codes,
 *  move the sign-in address. Better Auth's `sensitiveSessionMiddleware` (checked on 1.7.10 and 1.7.30) checks only that a
 *  session exists, so a month-old "remembered" cookie plus the password would do; we ask for a day. */
export const FRESH_HOURS = 24;

export function sessionIsFresh(createdAt: Date | string | null | undefined, now: Date): boolean {
  if (!createdAt) return false;
  const started = new Date(createdAt).getTime();
  return Number.isFinite(started) && now.getTime() - started < FRESH_HOURS * 60 * 60 * 1000;
}

/** A password change while two-step is on needs a fresh sign-in too: Better Auth's /change-password
 *  with revokeOtherSessions mints a NEW session, so an old cookie plus the password would come out of
 *  it fresh enough to turn two-step off and move the sign-in address (PR #6 review). With two-step
 *  off the password alone signs in fresh, so the rule would cost a sign-in and protect nothing. */
export function mayChangePassword(input: { twoFactor: boolean; startedAt: Date | string | null | undefined; now: Date }): boolean {
  return !input.twoFactor || sessionIsFresh(input.startedAt, input.now);
}

/** The session token inside a signed session cookie's value. better-call signs a cookie as
 *  encodeURIComponent(`${token}.${hmac}`), the hmac in base64 (no dots), so the token is everything
 *  before the last dot. Takes the value raw (as a Set-Cookie header carries it) or decoded (as
 *  parseSetCookieHeader hands it back). */
export function sessionTokenOf(signed: string | null | undefined): string | null {
  if (!signed) return null;
  let value = signed;
  try {
    value = decodeURIComponent(signed);
  } catch {
    // Not encoded after all: read it as it is.
  }
  const dot = value.lastIndexOf(".");
  return dot > 0 ? value.slice(0, dot) : null;
}

/** What the person typed into the ONE code field (B4): six digits is the app's code, a ten-character
 *  code (with or without the dash it is printed with) is a backup code, anything else is nothing.
 *  Spaces are forgiven anywhere; CASE IS NOT — Better Auth compares backup codes exactly. */
export function readCode(input: string): { kind: "totp" | "backup"; code: string } | null {
  const typed = input.replace(/\s+/g, "");
  if (/^\d{6}$/.test(typed)) return { kind: "totp", code: typed };
  if (/^[A-Za-z0-9]{5}-[A-Za-z0-9]{5}$/.test(typed)) return { kind: "backup", code: typed };
  if (/^[A-Za-z0-9]{10}$/.test(typed)) return { kind: "backup", code: `${typed.slice(0, 5)}-${typed.slice(5)}` };
  return null;
}

/** A refused two-step call, in words a person can act on. `restart` means the pending sign-in is
 *  gone (its ten minutes passed, or too many tries on it): the code step sends them back to /login. */
export function twoFactorError(status: number, code: string | null): { error: string; restart?: true } {
  switch (code) {
    case "INVALID_CODE":
    case "INVALID_BACKUP_CODE":
      return { error: "הקוד שגוי. נסו שוב." };
    case "INVALID_TWO_FACTOR_COOKIE":
    case "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE":
      return { error: "הזמן להזנת הקוד עבר. התחברו שוב.", restart: true };
    // The plugin locks an account for 900 seconds after ten wrong codes in a row.
    case "ACCOUNT_TEMPORARILY_LOCKED":
      return { error: "יותר מדי קודים שגויים. נסו שוב בעוד רבע שעה." };
    case "TOTP_ALREADY_ENABLED":
      return { error: "האימות הדו־שלבי כבר פעיל." };
    case "INVALID_PASSWORD":
      return { error: "הסיסמה שגויה" };
    // A session older than FRESH_HOURS, refused by our own check (sessionIsFresh) or Better Auth's.
    case "SESSION_NOT_FRESH":
      return { error: "כדי לשנות את זה, התחברו מחדש ונסו שוב." };
    // Disabled by an Eve operator (EVE-41) between the password and the code: the session the code
    // would mint is refused (lib/auth/auth.ts session.create.before).
    case ACCOUNT_DISABLED_CODE:
      return { error: ACCOUNT_DISABLED_LINE };
  }
  if (status === 429) return { error: TOO_MANY };
  return { error: "הפעולה לא הצליחה. נסו שוב." };
}

/** The authenticator secret out of its otpauth:// URI, in groups of four — for a person who adds
 *  Eve by typing the key instead of scanning the code. */
export function setupKey(totpURI: string): string {
  let secret: string | null = null;
  try {
    secret = new URL(totpURI).searchParams.get("secret");
  } catch {
    return "";
  }
  return (secret ?? "").match(/.{1,4}/g)?.join(" ") ?? "";
}

/** What Better Auth's /sign-in/email answered: a session, or — two-step on — a pending sign-in that
 *  waits for its code (a "two_factor" cookie, no session yet). */
export function signInOutcome(response: { twoFactorRedirect?: boolean } | { user: { id: string } }): "twoStep" | "signedIn" {
  return "twoFactorRedirect" in response && response.twoFactorRedirect === true ? "twoStep" : "signedIn";
}

/** The code step, keeping where the sign-in was going — only ever a path on this site. */
export function codePath(next: string | null): string {
  const onward = safeNext(next);
  return onward ? `/login/code?${new URLSearchParams({ next: onward })}` : "/login/code";
}

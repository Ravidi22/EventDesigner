// npm run check:two-factor — the self-check of ./two-factor.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { AUDIT_GROUP } from "@/lib/audit/types";
import { codePath, emailCodeError, expiredPath, maskEmail, mayChangePassword, readCode, sessionIsFresh, sessionTokenOf, setupKey, signInOutcome, twoFactorError, unsentLine } from "./two-factor";

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}${detail ? " — " + detail : ""}`);
  if (!ok) failed++;
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// ── what a typed code is (B4: one field) ──
check("six digits with spaces is an app code", same(readCode(" 123 456 "), { kind: "totp", code: "123456" }));
check("five digits is nothing", readCode("12345") === null);
check("an empty field is nothing", readCode("") === null);
check("a backup code as printed", same(readCode("aB3dE-9fG2h"), { kind: "backup", code: "aB3dE-9fG2h" }));
check("a backup code typed without its dash gets it back", same(readCode("aB3dE9fG2h"), { kind: "backup", code: "aB3dE-9fG2h" }));
check("a backup code with spaces round it", same(readCode("  aB3dE-9fG2h "), { kind: "backup", code: "aB3dE-9fG2h" }));
// Review Focus 3: Better Auth compares backup codes exactly, so the field must never fold case —
// a code it lower-cased would be refused though the person typed it right.
check("a backup code keeps its case", same(readCode("ab3de-9fg2h"), { kind: "backup", code: "ab3de-9fg2h" }));
check("…upper case too", same(readCode("AB3DE-9FG2H"), { kind: "backup", code: "AB3DE-9FG2H" }));

// ── what a refusal says ──
check("a wrong app code", twoFactorError(401, "INVALID_CODE").error === "הקוד שגוי. נסו שוב.");
check("a disabled account at the code step", twoFactorError(403, "ACCOUNT_DISABLED").error === "החשבון הושבת. לפרטים פנו לתמיכה.");
check("a wrong backup code", twoFactorError(401, "INVALID_BACKUP_CODE").error === "הקוד שגוי. נסו שוב.");
const expired = twoFactorError(401, "INVALID_TWO_FACTOR_COOKIE");
check("a pending sign-in that expired starts again", expired.restart === true && expired.error === "הזמן להזנת הקוד עבר. התחברו שוב.");
const spent = twoFactorError(400, "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE");
check("too many tries on one sign-in starts again", spent.restart === true && spent.error === "הזמן להזנת הקוד עבר. התחברו שוב.");
check("a locked account", twoFactorError(429, "ACCOUNT_TEMPORARILY_LOCKED").error === "יותר מדי קודים שגויים. נסו שוב בעוד רבע שעה.");
check("a bare rate limit", twoFactorError(429, null).error === "יותר מדי ניסיונות. נסו שוב בעוד דקה.");
check("a wrong password", twoFactorError(400, "INVALID_PASSWORD").error === "הסיסמה שגויה");
// Review Focus 4: turning two-step off on a session older than a day.
check("a stale session", twoFactorError(403, "SESSION_NOT_FRESH").error === "כדי לשנות את זה, התחברו מחדש ונסו שוב.");
check("anything else", twoFactorError(500, null).error === "הפעולה לא הצליחה. נסו שוב.");
check("only an expired sign-in restarts", twoFactorError(401, "INVALID_CODE").restart === undefined);

// ── the key typed by hand ──
check(
  "the secret in groups of four",
  setupKey("otpauth://totp/Eve:a%40b.test?secret=JBSWY3DPEHPK3PXP&issuer=Eve") === "JBSW Y3DP EHPK 3PXP",
  setupKey("otpauth://totp/Eve:a%40b.test?secret=JBSWY3DPEHPK3PXP&issuer=Eve"),
);
check("no secret, no key", setupKey("otpauth://totp/Eve:a%40b.test?issuer=Eve") === "");
check("turning it on twice", twoFactorError(400, "TOTP_ALREADY_ENABLED").error === "האימות הדו־שלבי כבר פעיל.");

// ── a sign-in that stops at the code step (Review Focus 1) ──
check("Better Auth's redirect is the code step", signInOutcome({ twoFactorRedirect: true }) === "twoStep");
check("a user is a sign-in", signInOutcome({ user: { id: "u1" } }) === "signedIn");
// formPathGoesToCode: the no-script form lands on the code step and keeps where it was going.
check("the code step with nowhere to go next", codePath(null) === "/login/code");
check("the code step keeps next", codePath("/billing") === "/login/code?next=%2Fbilling", codePath("/billing"));
check("an off-site next is dropped", codePath("//evil.com") === "/login/code");
check("a backslash next is dropped", codePath("/\\evil.com") === "/login/code");

// ── the mailed code (EVE-218) ──
check("a mailed code that ran out ends the code, not the sign-in", emailCodeError(400, "OTP_HAS_EXPIRED").restart === undefined);
check("…nor does one tried too often", emailCodeError(400, "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE").restart === undefined);
check("a sign-in that is over still starts again", emailCodeError(401, "INVALID_TWO_FACTOR_COOKIE").restart === true);
check("a locked account says so by mail too", emailCodeError(429, "ACCOUNT_TEMPORARILY_LOCKED").error === twoFactorError(429, "ACCOUNT_TEMPORARILY_LOCKED").error);
check("a mail that failed names the backup codes at sign-in", unsentLine("failed", undefined, true).includes("קוד גיבוי"));
check("…and not in the setup, where there are none yet", !unsentLine("failed", undefined, false).includes("קוד גיבוי"));
check("the hour's limit says when", unsentLine("limit", 1500, true).includes("בעוד 25 דקות") && unsentLine("limit", 30, true).includes("בעוד דקה"));
check("the code page shows one letter of the address", maskEmail("noam@example.test") === "n•••@example.test");
check("a first code that did not go out is told to the page", codePath("/billing", "failed") === "/login/code?next=%2Fbilling&unsent=failed");
check("an expired sign-in keeps where it was going", expiredPath("/connect?a=1") === "/login?error=expired&next=%2Fconnect%3Fa%3D1");
check("…but never off this site", expiredPath("//evil.com") === "/login?error=expired");

// ── a session young enough to weaken the account (Review Focus 4; Better Auth (checked on 1.7.10 and 1.7.30) checks no
//    freshness on these paths, so we do) ──
const now = new Date("2026-11-29T12:00:00Z");
check("a session from this morning is fresh", sessionIsFresh(new Date("2026-11-29T08:00:00Z"), now));
check("23 hours old is fresh", sessionIsFresh(new Date("2026-11-28T13:00:00Z"), now));
check("a day old is not", !sessionIsFresh(new Date("2026-11-28T12:00:00Z"), now));
check("a month-old remembered session is not", !sessionIsFresh(new Date("2026-10-30T12:00:00Z"), now));
check("an ISO string reads the same", sessionIsFresh("2026-11-29T08:00:00Z", now));
check("no date is not fresh", !sessionIsFresh(null, now));

// ── a password change while two-step is on (PR #6 review, must-fix 1): Better Auth's /change-password
//    with revokeOtherSessions mints a NEW session, so an old cookie plus the password would come out
//    of it fresh enough to turn two-step off and move the address. With two-step off the password
//    alone signs in fresh, so asking there would cost a sign-in and protect nothing. ──
const stale = new Date("2026-10-30T12:00:00Z");
const morning = new Date("2026-11-29T08:00:00Z");
check("two-step on, a month-old session: no password change", !mayChangePassword({ twoFactor: true, startedAt: stale, now }));
check("two-step on, a session from this morning: allowed", mayChangePassword({ twoFactor: true, startedAt: morning, now }));
check("two-step off, a month-old session: allowed", mayChangePassword({ twoFactor: false, startedAt: stale, now }));
check("two-step on, no session date: refused", !mayChangePassword({ twoFactor: true, startedAt: null, now }));

// ── the session a response set, out of its signed cookie (PR #6 review, nit: B2 keeps the CALLER'S
//    session, not whichever is newest). better-call signs a cookie as encodeURIComponent(`${token}.${hmac}`),
//    the hmac in base64 (no dots); parseSetCookieHeader hands it back decoded. ──
check("a decoded signed value", sessionTokenOf("Kx9tQ2bLmN4pR7sV1wY3zA5cE8fH0jJ6.AbC+/dEf=") === "Kx9tQ2bLmN4pR7sV1wY3zA5cE8fH0jJ6");
check(
  "the same value as the Set-Cookie header carries it",
  sessionTokenOf("Kx9tQ2bLmN4pR7sV1wY3zA5cE8fH0jJ6.AbC%2B%2FdEf%3D") === "Kx9tQ2bLmN4pR7sV1wY3zA5cE8fH0jJ6",
);
check("an unsigned value is nothing", sessionTokenOf("Kx9tQ2bLmN4pR7sV1wY3zA5cE8fH0jJ6") === null);
check("an empty value is nothing", sessionTokenOf("") === null && sessionTokenOf(undefined) === null);
check("a value that is all signature is nothing", sessionTokenOf(".AbC") === null);

// ── the audit vocabulary ──
check("2fa_on is an account action", AUDIT_GROUP["security.2fa_on"] === "account");
check("2fa_off is an account action", AUDIT_GROUP["security.2fa_off"] === "account");

console.log(failed === 0 ? "\nALL PASSED" : `\n${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);

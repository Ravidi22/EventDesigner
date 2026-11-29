// npm run check:two-factor — the self-check of ./two-factor.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { readCode, setupKey, twoFactorError } from "./two-factor";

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

console.log(failed === 0 ? "\nALL PASSED" : `\n${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);

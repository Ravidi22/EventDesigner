// The bot check on sign-up and forgot-password (EVE-21): Cloudflare Turnstile.
//
// WHY: each sign-up writes a person and, once email is on, spends one of Resend's 3,000 monthly
// messages on a verification mail; each "forgot password" spends one on a reset mail to an address
// the caller chose. Better Auth's rate limit (lib/auth/auth.ts customRules) counts per IP, which a
// bot spread over many addresses walks past. Turnstile asks the browser to prove it is one, and the
// SERVER asks Cloudflare whether the proof is real — the widget alone stops nothing, since a script
// can post to the action without ever loading the page.
//
// HOW IT FITS:
//  - components/bot-check.tsx renders the widget (managed mode, shown only when Cloudflare wants a
//    click) and hands the form a one-time token.
//  - lib/bot-check/refuse.ts, called first thing in signUp and requestPasswordReset, sends the token
//    to Cloudflare's siteverify (./siteverify.ts) and refuses the request when it is not a pass.
//  - OFF until BOTH keys are set (./config.ts), the same seam as email and Google: a laptop, CI and
//    the db:verify scripts run without them and sign up as before. `npm run env:check` names a
//    production deployment without them.
//
// Pure, no imports: the browser bundle, the server and the self-check all read it.

/** Where the widget's script and frame come from — and so what the CSP allows when the check is on
 *  (lib/security/headers.ts spells the same origin; it may import nothing). */
export const TURNSTILE_ORIGIN = "https://challenges.cloudflare.com";
export const SITEVERIFY_URL = `${TURNSTILE_ORIGIN}/turnstile/v0/siteverify`;

/** What a token was minted FOR. The widget stamps it, Cloudflare reports it back, and the server
 *  refuses a token minted on the other form — a pass earned on /forgot does not open an account. */
export type BotCheckAction = "signup" | "forgot" | "inquiry";

/** Cloudflare's own limit on a token's length; anything longer is not one. */
const TOKEN_MAX = 2048;

/** Said when the check refused the request. Does not say which part failed — a bot learns nothing. */
export const BOT_CHECK_FAILED = "לא הצלחנו לוודא שהבקשה נשלחה מדפדפן. רעננו את הדף ונסו שוב.";
/** Said when the form is sent before the widget produced a token (it is still working, or wants a click). */
export const BOT_CHECK_WAITING = "רגע, בדיקת האבטחה עוד לא הסתיימה. נסו שוב בעוד שנייה.";
/** Said when Cloudflare could not be asked. The request is refused all the same (see siteverify.ts). */
export const BOT_CHECK_UNAVAILABLE = "בדיקת האבטחה לא זמינה כרגע. נסו שוב בעוד דקה.";
/** Said under the widget when its script never loaded (a blocker, a network that drops Cloudflare). */
export const BOT_CHECK_BLOCKED = "בדיקת האבטחה לא נטענה. אם יש חוסם פרסומות, השביתו אותו לאתר הזה ורעננו את הדף.";

/** The token as the browser sent it, or null when what arrived cannot be one. Read before any
 *  network call: an action is a public endpoint and its arguments are whatever the caller chose. */
export function tokenOf(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const token = value.trim();
  return token && token.length <= TOKEN_MAX ? token : null;
}

export type Verdict = { ok: true } | { ok: false; reason: string };

/**
 * One of Cloudflare's published TEST secrets (1x… always passes, 2x… always fails, 3x… "token
 * already spent"). For a laptop and the browser check only: `npm run env:check` fails a production
 * deployment that holds one, since 1x… lets every request through. Real secrets begin 0x.
 */
export function isTestSecret(secret: string | undefined): boolean {
  return !!secret && /^[123]x0+AA$/.test(secret);
}

/**
 * Cloudflare's siteverify answer, judged. A pass is `success: true` AND the action the server
 * expected; anything else — a malformed body included — is a refusal. `reason` is for the log,
 * never for the person.
 *
 * `testing`: the secret is a test secret. Cloudflare's test answer names no action (it says
 * `metadata.result_with_testing_key` instead), so the action is not asked of it — only of an
 * answer that says it came from a test key, and only when the server holds one.
 */
export function judgeSiteverify(payload: unknown, expected: BotCheckAction, testing = false): Verdict {
  if (!payload || typeof payload !== "object") return { ok: false, reason: "no answer body" };
  const answer = payload as { success?: unknown; action?: unknown; "error-codes"?: unknown; metadata?: { result_with_testing_key?: unknown } };
  if (answer.success !== true) {
    const codes = Array.isArray(answer["error-codes"]) ? answer["error-codes"].filter((c) => typeof c === "string") : [];
    return { ok: false, reason: codes.length ? codes.join(",") : "not a success" };
  }
  if (testing && answer.metadata?.result_with_testing_key === true) return { ok: true };
  if (answer.action !== expected) return { ok: false, reason: `minted for "${String(answer.action)}", not "${expected}"` };
  return { ok: true };
}

/** The caller's address as Vercel forwards it — Cloudflare weighs it, and it is optional. */
export function clientIpOf(forwardedFor: string | null, realIp: string | null): string | undefined {
  const first = forwardedFor?.split(",")[0]?.trim();
  return first || realIp?.trim() || undefined;
}

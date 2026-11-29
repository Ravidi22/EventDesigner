"use server";
// Two-step sign-in (EVE-49): turning it on and off in settings, new backup codes, and the code a
// person types at sign-in. The credential work is Better Auth's twoFactor plugin (lib/auth/auth.ts);
// every call goes through callAuth — the router, so the plugin's own rate limit runs.
//
// Offered to every studio-side account; a client has neither feature in v1 (DECIDE-11). Each action
// acts on the caller's OWN account and takes no id. What a person can fix comes back as `{ error }`
// in words from ./two-factor.ts, never as a throw.
import { and, desc, eq, ne } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { authSessions } from "@/lib/db/schema";
import { peopleOf, recordAudit } from "@/lib/audit/write";
import { callAuth } from "./auth-call";
import { hasPasswordLogin } from "./logins";
import { homeOf } from "./home";
import { safeNext } from "./next-path";
import { currentSession, type Session } from "./session";
import { codePath, readCode, setupKey, twoFactorError } from "./two-factor";

const SIGN_IN_AGAIN = "יש להתחבר מחדש";
const NOT_HERE = "אימות דו־שלבי אינו זמין לחשבון הזה.";
const NO_PASSWORD = "לחשבון הזה אין סיסמה: הוא נכנס עם Google, ו־Google שומרת על הכניסה.";

/** The signed-in studio person, or the words that say why not. */
async function studioPerson(): Promise<{ session: Session } | { error: string }> {
  const session = await currentSession();
  if (!session) return { error: SIGN_IN_AGAIN };
  if (session.kind !== "studio") return { error: NOT_HERE };
  return { session };
}

/**
 * Setup, step 1: the password, then a secret for the authenticator app and ten backup codes. Nothing
 * is switched on yet — sign-in asks for a code only once confirmTwoStep has had one typed back.
 */
export async function startTwoStep(input: {
  password: string;
}): Promise<{ totpURI: string; key: string; backupCodes: string[] } | { error: string }> {
  const who = await studioPerson();
  if ("error" in who) return who;
  if (!(await hasPasswordLogin(who.session.userId))) return { error: NO_PASSWORD };
  const password = String(input?.password ?? "");
  if (!password) return { error: "יש להזין את הסיסמה" };

  const result = await callAuth<{ totpURI: string; backupCodes: string[] }>("/two-factor/enable", { password });
  if (!result.ok) return { error: twoFactorError(result.status, result.code).error };
  return { totpURI: result.data.totpURI, key: setupKey(result.data.totpURI), backupCodes: result.data.backupCodes };
}

/**
 * Setup, step 2: the first code from the app. This is what turns two-step on — and, like a new
 * password, it signs out every OTHER device (B2): a person turns this on when they fear someone else
 * is in. Better Auth has just replaced this device's session with a new one, so the newest session
 * of the account is the caller's and every other one goes.
 */
export async function confirmTwoStep(input: { code: string }): Promise<{ ok: true } | { error: string }> {
  const who = await studioPerson();
  if ("error" in who) return who;
  const { session } = who;
  if (session.twoFactor) return { error: "האימות הדו־שלבי כבר פעיל." };
  const typed = readCode(String(input?.code ?? ""));
  if (typed?.kind !== "totp") return { error: "יש להזין את 6 הספרות מהאפליקציה" };

  const result = await callAuth("/two-factor/verify-totp", { code: typed.code });
  if (!result.ok) return { error: twoFactorError(result.status, result.code).error };

  const database = db();
  const [newest] = await database
    .select({ id: authSessions.id })
    .from(authSessions)
    .where(eq(authSessions.userId, session.userId))
    .orderBy(desc(authSessions.createdAt))
    .limit(1);
  if (newest) {
    await database.delete(authSessions).where(and(eq(authSessions.userId, session.userId), ne(authSessions.id, newest.id)));
  }
  // A studio person who has not named the business yet has no log to write to.
  if (session.organizationId) {
    await recordAudit(db(), {
      organizationId: session.organizationId,
      actorUserId: session.userId,
      action: "security.2fa_on",
      summary: "הפעלת אימות דו־שלבי",
      people: await peopleOf(db(), [session.userId]),
    });
  }
  return { ok: true };
}

/** Turn it off. The password again, and a session younger than a day (Better Auth's freshAge). */
export async function stopTwoStep(input: { password: string }): Promise<{ ok: true } | { error: string }> {
  const who = await studioPerson();
  if ("error" in who) return who;
  const { session } = who;
  if (!session.twoFactor) return { ok: true };
  const credential = await hasPasswordLogin(session.userId);
  const password = String(input?.password ?? "");
  if (credential && !password) return { error: "יש להזין את הסיסמה" };

  const result = await callAuth("/two-factor/disable", credential ? { password } : {});
  if (!result.ok) return { error: twoFactorError(result.status, result.code).error };
  if (session.organizationId) {
    await recordAudit(db(), {
      organizationId: session.organizationId,
      actorUserId: session.userId,
      action: "security.2fa_off",
      summary: "כיבוי אימות דו־שלבי",
      people: await peopleOf(db(), [session.userId]),
    });
  }
  return { ok: true };
}

/** Ten new backup codes; the old ones stop working. */
export async function newBackupCodes(input: { password: string }): Promise<{ backupCodes: string[] } | { error: string }> {
  const who = await studioPerson();
  if ("error" in who) return who;
  if (!who.session.twoFactor) return { error: "האימות הדו־שלבי כבוי." };
  if (!(await hasPasswordLogin(who.session.userId))) return { error: NO_PASSWORD };
  const password = String(input?.password ?? "");
  if (!password) return { error: "יש להזין את הסיסמה" };

  const result = await callAuth<{ backupCodes: string[] }>("/two-factor/generate-backup-codes", { password });
  if (!result.ok) return { error: twoFactorError(result.status, result.code).error };
  return { backupCodes: result.data.backupCodes };
}

/**
 * The code at sign-in (/login/code). The pending sign-in is the signed "two_factor" cookie the
 * password step set; no session exists until this succeeds. `restart` = that pending sign-in is gone
 * (ten minutes passed, or five wrong codes on it): back to /login.
 */
export async function signInCode(input: {
  code: string;
  /** "לזכור את המכשיר הזה ל־30 יום". Anything but a literal true is a no — this arrives from a form. */
  trust?: boolean;
}): Promise<{ error?: string; restart?: true; home?: string }> {
  const typed = readCode(String(input?.code ?? ""));
  if (!typed) return { error: "יש להזין את הקוד בן 6 הספרות, או קוד גיבוי" };
  const body = { code: typed.code, trustDevice: input?.trust === true };
  // Each path written out: check:auth-routes reads callAuth's literal paths to hold them off the
  // public allow-list.
  const result =
    typed.kind === "totp"
      ? await callAuth<{ user: { id: string } }>("/two-factor/verify-totp", body)
      : await callAuth<{ user: { id: string } }>("/two-factor/verify-backup-code", body);
  if (!result.ok) return twoFactorError(result.status, result.code);
  return { home: await homeOf(result.data.user.id) };
}

/** The same step, for the form posting ITSELF — the path taken when the page's script never ran. */
export async function signInCodeFromForm(formData: FormData): Promise<void> {
  const next = safeNext(formData.get("next"));
  const result = await signInCode({ code: String(formData.get("code") ?? ""), trust: formData.get("trust") === "on" });
  if (result.restart) redirect("/login?error=expired");
  if (result.error) {
    const path = codePath(next);
    redirect(`${path}${path.includes("?") ? "&" : "?"}error=code`);
  }
  redirect(next ?? result.home ?? "/dashboard");
}

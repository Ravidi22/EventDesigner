"use server";
// Two-step sign-in (EVE-49): turning it on and off in settings, new backup codes, and the code a
// person types at sign-in. The credential work is Better Auth's twoFactor plugin (lib/auth/auth.ts);
// every call goes through callAuth — the router, so the plugin's own rate limit runs.
//
// Offered to every studio-side account; a client has neither feature in v1 (DECIDE-11). Each action
// acts on the caller's OWN account and takes no id. What a person can fix comes back as `{ error }`
// in words from ./two-factor.ts, never as a throw.
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { symmetricDecrypt } from "better-auth/crypto";
import { db } from "@/lib/db";
import { authTwoFactors } from "@/lib/db/schema";
import { auth } from "./auth";
import { peopleOf, recordAudit } from "@/lib/audit/write";
import { callAuth } from "./auth-call";
import { hasPasswordLogin } from "./logins";
import { homeOf } from "./home";
import { forgetTrustedDevices, settleTwoStepOn } from "./other-sessions";
import { safeNext } from "./next-path";
import { currentSession, sessionStartedAt, type Session } from "./session";
import { codePath, readCode, sessionIsFresh, sessionTokenOf, setupKey, twoFactorError } from "./two-factor";

const SIGN_IN_AGAIN = "יש להתחבר מחדש";
const NOT_HERE = "אימות דו־שלבי אינו זמין לחשבון הזה.";
const NO_PASSWORD = "לחשבון הזה אין סיסמה: הוא נכנס עם Google, ו־Google שומרת על הכניסה.";
/** Review Focus 4: what weakens the account needs a recent sign-in, not only a cookie and the password. */
const STALE = twoFactorError(403, "SESSION_NOT_FRESH").error;
const fresh = async () => sessionIsFresh(await sessionStartedAt(), new Date());

/** The signed-in studio person, or the words that say why not. */
async function studioPerson(): Promise<{ session: Session } | { error: string }> {
  const session = await currentSession();
  if (!session) return { error: SIGN_IN_AGAIN };
  if (session.kind !== "studio") return { error: NOT_HERE };
  return { session };
}

/**
 * What the settings line says while two-step is on: since when (the setup row's createdAt, which
 * confirmTwoStep stamps when the first code turns it on — ./other-sessions.ts settleTwoStepOn) and
 * how many backup codes are left of the ten.
 * The codes are stored encrypted; they are counted here and never sent.
 */
export async function twoStepFacts(): Promise<{ since: string | null; codesLeft: number | null }> {
  const session = await currentSession();
  if (!session?.twoFactor) return { since: null, codesLeft: null };
  const [row] = await db()
    .select({ createdAt: authTwoFactors.createdAt, backupCodes: authTwoFactors.backupCodes })
    .from(authTwoFactors)
    .where(eq(authTwoFactors.userId, session.userId))
    .limit(1);
  if (!row) return { since: null, codesLeft: null };
  // The plugin stores them as one encrypted JSON list (its storeBackupCodes: "encrypted", the default;
  // its own getBackupCodes is typed but not exported at runtime — checked on 1.7.10 and 1.7.30).
  let codesLeft: number | null = null;
  try {
    const list: unknown = JSON.parse(await symmetricDecrypt({ key: (await auth().$context).secretConfig, data: row.backupCodes }));
    codesLeft = Array.isArray(list) ? list.length : null;
  } catch {
    codesLeft = null;
  }
  return { since: row.createdAt.toISOString(), codesLeft };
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
 * is in (./other-sessions.ts).
 *
 * Once the code is accepted two-step IS on, and the ten codes the dialog holds from step 1 are the
 * only way back in without the phone — so nothing after that point may answer an error (a retry
 * would only hear "already on" and the codes would never be shown; PR #6 review). The work after it
 * is one transaction; if it fails it is logged and `othersSignedOut: false` lets the dialog say so.
 */
export async function confirmTwoStep(input: { code: string }): Promise<{ ok: true; othersSignedOut: boolean } | { error: string }> {
  const who = await studioPerson();
  if ("error" in who) return who;
  const { session } = who;
  if (session.twoFactor) return { error: "האימות הדו־שלבי כבר פעיל." };
  const typed = readCode(String(input?.code ?? ""));
  if (typed?.kind !== "totp") return { error: "יש להזין את 6 הספרות מהאפליקציה" };

  const result = await callAuth("/two-factor/verify-totp", { code: typed.code });
  if (!result.ok) return { error: twoFactorError(result.status, result.code).error };

  // The session Better Auth just made for this browser, out of the cookie its response set — the one
  // B2 keeps (never "the newest": a sign-in landing meanwhile would be kept in its place).
  const keep = sessionTokenOf(Object.entries(result.cookies).find(([name]) => name.endsWith("session_token"))?.[1]);
  try {
    await db().transaction(async (tx) => {
      await settleTwoStepOn(tx, session.userId, keep);
      // A studio person who has not named the business yet has no log to write to.
      if (session.organizationId) {
        await recordAudit(tx, {
          organizationId: session.organizationId,
          actorUserId: session.userId,
          action: "security.2fa_on",
          summary: "הפעלת אימות דו־שלבי",
          people: await peopleOf(tx, [session.userId]),
        });
      }
    });
  } catch (e) {
    console.error("two-step: on, but the sign-out of other devices did not run", e);
    return { ok: true, othersSignedOut: false };
  }
  return { ok: true, othersSignedOut: true };
}

/** Turn it off. The password again, and a session younger than a day (FRESH_HOURS — our check). */
export async function stopTwoStep(input: { password: string }): Promise<{ ok: true } | { error: string }> {
  const who = await studioPerson();
  if ("error" in who) return who;
  const { session } = who;
  if (!session.twoFactor) return { ok: true };
  if (!(await fresh())) return { error: STALE };
  const credential = await hasPasswordLogin(session.userId);
  const password = String(input?.password ?? "");
  if (credential && !password) return { error: "יש להזין את הסיסמה" };

  const result = await callAuth("/two-factor/disable", credential ? { password } : {});
  if (!result.ok) return { error: twoFactorError(result.status, result.code).error };
  // As the off question promises: every remembered device forgets (Better Auth forgets only this one).
  await forgetTrustedDevices(db(), session.userId);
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
  if (!(await fresh())) return { error: STALE };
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

"use server";
// Two-step sign-in (EVE-49, by mail EVE-218): turning it on and off in settings, new backup codes, and the code a
// person types at sign-in. The credential work is Better Auth's twoFactor plugin (lib/auth/auth.ts);
// every call goes through callAuth — the router, so the plugin's own rate limit runs.
//
// Offered to every studio-side account; a client has neither feature in v1 (DECIDE-11). Each action
// acts on the caller's OWN account and takes no id. What a person can fix comes back as `{ error }`
// in words from ./two-factor.ts, never as a throw.
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { generateRandomString, symmetricDecrypt, symmetricEncrypt } from "better-auth/crypto";
import { db } from "@/lib/db";
import { authTwoFactors, users } from "@/lib/db/schema";
import { emailEnabled } from "@/lib/email/config";
import { auth } from "./auth";
import { peopleOf, recordAudit } from "@/lib/audit/write";
import { callAuth } from "./auth-call";
import type { TwoStepMethod } from "./email-code";
import { hasPasswordLogin } from "./logins";
import { homeOf } from "./home";
import { forgetTrustedDevices, settleTwoStepOn } from "./other-sessions";
import { safeNext } from "./next-path";
import { mailSetupCode, mailSignInCode, pendingSignIn } from "./send-code";
import { currentSession, sessionStartedAt, type Session } from "./session";
import { codePath, emailCodeError, expiredPath, readCode, RESEND_SECONDS, sessionIsFresh, sessionTokenOf, setupKey, twoFactorError, unsentLine } from "./two-factor";

const SIGN_IN_AGAIN = "יש להתחבר מחדש";
const NOT_HERE = "אימות דו־שלבי אינו זמין לחשבון הזה.";
const ALREADY_ON = twoFactorError(400, "TOTP_ALREADY_ENABLED").error;
const UNVERIFIED = "כתובת המייל של החשבון עוד לא אומתה. בכניסה הבאה עם סיסמה נשלח אליה קישור לאימות.";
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

/** What the settings know of the second step. `mail`: whether a code by mail can be turned on here: "off",
 *  this deployment sends no mail; "unverified", the account's address was never confirmed. */
export interface TwoStepFacts {
  method: TwoStepMethod | null;
  mail: "ready" | "unverified" | "off";
  since: string | null;
  codesLeft: number | null;
}

/**
 * What the settings line says while two-step is on: since when (the setup row's createdAt, which
 * confirmTwoStep stamps when the first code turns it on — ./other-sessions.ts settleTwoStepOn) and
 * how many backup codes are left of the ten.
 * The codes are stored encrypted; they are counted here and never sent.
 */
export async function twoStepFacts(): Promise<TwoStepFacts> {
  const session = await currentSession();
  const off: TwoStepFacts = { method: null, mail: "off", since: null, codesLeft: null };
  if (!session) return off;
  const mail = await mailState(session.userId);
  if (!session.twoFactor) return { ...off, mail };
  const [row] = await db()
    .select({ createdAt: authTwoFactors.createdAt, backupCodes: authTwoFactors.backupCodes, verified: authTwoFactors.verified })
    .from(authTwoFactors)
    .where(eq(authTwoFactors.userId, session.userId))
    .limit(1);
  if (!row) return { ...off, mail, method: "app" };
  const codesLeft = (await readBackupCodes(row.backupCodes))?.length ?? null;
  // An unverified row while two-step is on is the mailed code (./email-code.ts).
  return { method: row.verified ? "app" : "email", mail, since: row.createdAt.toISOString(), codesLeft };
}

async function mailState(userId: string): Promise<TwoStepFacts["mail"]> {
  if (!emailEnabled()) return "off";
  const [person] = await db().select({ verified: users.emailVerified }).from(users).where(eq(users.id, userId)).limit(1);
  return person?.verified ? "ready" : "unverified";
}

async function readBackupCodes(stored: string): Promise<string[] | null> {
  // The plugin stores them as one encrypted JSON list (its storeBackupCodes: "encrypted", the default;
  // its own getBackupCodes is typed but not exported at runtime — checked on 1.7.10 and 1.7.30).
  try {
    const list: unknown = JSON.parse(await symmetricDecrypt({ key: (await auth().$context).secretConfig, data: stored }));
    return Array.isArray(list) ? list.map(String) : null;
  } catch {
    return null;
  }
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
  // Not only Better Auth's to refuse: with the MAILED code on it would not, and would replace the backup
  // codes the person has kept.
  if (who.session.twoFactor) return { error: ALREADY_ON };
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
  if (session.twoFactor) return { error: ALREADY_ON };
  const typed = readCode(String(input?.code ?? ""));
  if (typed?.kind !== "totp") return { error: "יש להזין את 6 הספרות מהאפליקציה" };

  const result = await callAuth("/two-factor/verify-totp", { code: typed.code });
  if (!result.ok) return { error: twoFactorError(result.status, result.code).error };

  return { ok: true, othersSignedOut: await settled(session, result.cookies, "הפעלת אימות דו־שלבי") };
}

/** What follows the first code, by either way (B2). False when it did not run: two-step is on all the same. */
async function settled(session: Session, set: Record<string, string>, summary: string): Promise<boolean> {
  // The session Better Auth just made for this browser, out of the cookie its response set — the one
  // B2 keeps (never "the newest": a sign-in landing meanwhile would be kept in its place).
  const keep = sessionTokenOf(Object.entries(set).find(([name]) => name.endsWith("session_token"))?.[1]);
  try {
    await db().transaction(async (tx) => {
      await settleTwoStepOn(tx, session.userId, keep);
      // A studio person who has not named the business yet has no log to write to.
      if (session.organizationId) {
        await recordAudit(tx, {
          organizationId: session.organizationId,
          actorUserId: session.userId,
          action: "security.2fa_on",
          summary,
          people: await peopleOf(tx, [session.userId]),
        });
      }
    });
  } catch (e) {
    console.error("two-step: on, but the sign-out of other devices did not run", e);
    return false;
  }
  return true;
}

/**
 * Turning it on by mail (EVE-218), step 1: a code to the account's own address. No password: the app's
 * setup asks for one because whoever holds a borrowed session could enrol THEIR phone; here the code goes
 * to the owner's address whoever asks, and the session alone cannot answer it.
 */
export async function startEmailTwoStep(): Promise<{ ok: true; wait: number; note?: string } | { error: string }> {
  const who = await studioPerson();
  if ("error" in who) return who;
  const { session } = who;
  if (session.twoFactor) return { error: ALREADY_ON };
  if (!(await hasPasswordLogin(session.userId))) return { error: NO_PASSWORD };
  const mail = await mailState(session.userId);
  if (mail === "off") return { error: "שליחת מיילים לא פעילה כרגע." };
  if (mail === "unverified") return { error: UNVERIFIED };
  const sent = await mailSetupCode(session.userId);
  if (sent.sent) return { ok: true, wait: sent.wait };
  const line = unsentLine(sent.why, sent.wait, false);
  // Asked again within the minute (the dialog was closed and reopened): the code already mailed is good.
  return sent.why === "wait" ? { ok: true, wait: sent.wait ?? RESEND_SECONDS, note: line } : { error: line };
}

/**
 * Step 2: the code out of the mail. The row that says "by mail" and holds the backup codes is written
 * FIRST, so there is no moment with two-step on and no way in without the mailbox; Better Auth then turns
 * it on. The codes are read back from the row: with two of these at once, both name the ones that count.
 */
export async function confirmEmailTwoStep(input: {
  code: string;
}): Promise<{ ok: true; othersSignedOut: boolean; backupCodes: string[] } | { error: string }> {
  const who = await studioPerson();
  if ("error" in who) return who;
  const { session } = who;
  if (session.twoFactor) return { error: ALREADY_ON };
  if ((await mailState(session.userId)) !== "ready") return { error: UNVERIFIED };
  const typed = readCode(String(input?.code ?? ""));
  if (typed?.kind !== "totp") return { error: "יש להזין את 6 הספרות מהמייל" };

  if (!(await writeEmailRow(session.userId))) return { error: ALREADY_ON };
  const result = await callAuth("/two-factor/verify-otp", { code: typed.code });
  if (!result.ok) return { error: emailCodeError(result.status, result.code).error };

  const othersSignedOut = await settled(session, result.cookies, "הפעלת אימות דו־שלבי בקוד למייל");
  const [row] = await db().select({ stored: authTwoFactors.backupCodes }).from(authTwoFactors).where(eq(authTwoFactors.userId, session.userId)).limit(1);
  return { ok: true, othersSignedOut, backupCodes: (row && (await readBackupCodes(row.stored))) ?? [] };
}

/** The setup row for the mailed code: ten backup codes in Better Auth's own format and encryption, and a
 *  secret nobody is ever shown (the column is the app's, and required). Only while two-step is off, held by
 *  a lock on the person: a row an app was confirmed on in another tab is not turned into this one. */
async function writeEmailRow(userId: string): Promise<boolean> {
  const key = (await auth().$context).secretConfig;
  const codes = Array.from({ length: 10 }, () => generateRandomString(10, "a-z", "0-9", "A-Z")).map((c) => `${c.slice(0, 5)}-${c.slice(5)}`);
  const row = {
    secret: await symmetricEncrypt({ key, data: generateRandomString(32) }),
    backupCodes: await symmetricEncrypt({ key, data: JSON.stringify(codes) }),
    verified: false,
    failedVerificationCount: 0,
    lockedUntil: null,
  };
  return db().transaction(async (tx) => {
    const [person] = await tx.select({ on: users.twoFactorEnabled }).from(users).where(eq(users.id, userId)).for("update");
    if (!person || person.on) return false;
    await tx.insert(authTwoFactors).values({ userId, ...row }).onConflictDoUpdate({ target: authTwoFactors.userId, set: row });
    return true;
  });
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
 * (ten minutes passed, or five wrong codes on it): back to /login. Six digits are read as what THIS
 * person's second step is: a mailed code never opens an account with an app, nor the other way round.
 */
export async function signInCode(input: {
  code: string;
  /** "לזכור את המכשיר הזה ל־30 יום". Anything but a literal true is a no — this arrives from a form. */
  trust?: boolean;
}): Promise<{ error?: string; restart?: true; home?: string }> {
  const typed = readCode(String(input?.code ?? ""));
  const byMail = (await pendingSignIn())?.method === "email";
  if (!typed) return { error: "יש להזין את הקוד בן 6 הספרות, או קוד גיבוי" };
  const body = { code: typed.code, trustDevice: input?.trust === true };
  // Each path written out: check:auth-routes reads callAuth's literal paths to hold them off the
  // public allow-list.
  const result =
    typed.kind === "backup"
      ? await callAuth<{ user: { id: string } }>("/two-factor/verify-backup-code", body)
      : byMail
        ? await callAuth<{ user: { id: string } }>("/two-factor/verify-otp", body)
        : await callAuth<{ user: { id: string } }>("/two-factor/verify-totp", body);
  if (!result.ok) return byMail && typed.kind === "totp" ? emailCodeError(result.status, result.code) : twoFactorError(result.status, result.code);
  return { home: await homeOf(result.data.user.id) };
}

/** "שליחת קוד חדש" on the code page: another code for the pending sign-in; the one before it stops
 *  working. Refused to a person with an app (deliverCode refuses it again, whoever asks). */
export async function sendCodeAgain(): Promise<{ ok: true; wait: number } | { error: string; wait?: number; restart?: true }> {
  const pending = await pendingSignIn();
  if (!pending) return twoFactorError(401, "INVALID_TWO_FACTOR_COOKIE") as { error: string; restart?: true };
  if (pending.method !== "email") return { error: "הקוד לחשבון הזה מגיע מאפליקציית האימות." };
  const sent = await mailSignInCode(pending);
  return sent.sent ? { ok: true, wait: sent.wait } : { error: unsentLine(sent.why, sent.wait, true), ...(sent.why === "wait" ? { wait: sent.wait } : {}) };
}

/** The same press without the page's script. */
export async function sendCodeAgainFromForm(formData: FormData): Promise<void> {
  const next = safeNext(formData.get("next"));
  const pending = await pendingSignIn();
  if (!pending) redirect(expiredPath(next));
  const sent = pending.method === "email" ? await mailSignInCode(pending) : null;
  redirect(codePath(next, sent && !sent.sent ? sent.why : undefined));
}

/** The same step, for the form posting ITSELF — the path taken when the page's script never ran. */
export async function signInCodeFromForm(formData: FormData): Promise<void> {
  const next = safeNext(formData.get("next"));
  const result = await signInCode({ code: String(formData.get("code") ?? ""), trust: formData.get("trust") === "on" });
  if (result.restart) redirect(expiredPath(next));
  if (result.error) {
    const path = codePath(next);
    redirect(`${path}${path.includes("?") ? "&" : "?"}error=code`);
  }
  redirect(next ?? result.home ?? "/dashboard");
}

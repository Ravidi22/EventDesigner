// Asking for a mailed code (EVE-218): who is waiting for one, how often it may be asked for, and the call
// itself. PLAIN and server-only, shared by the password step (./actions.ts signIn) and the code step
// (./two-factor-actions.ts).
//
// THREE LIMITS, each for its own abuse:
//   - a minute between two codes for ONE sign-in (or one setup): "send again" pressed over and over;
//   - CODES_PER_HOUR for the ACCOUNT, whatever browser or network asks: somebody with the password
//     must not fill the owner's inbox, and every code is five more guesses;
//   - /two-factor/send-otp's own per-IP rule (lib/auth/auth.ts customRules).
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { authRateLimits, authTwoFactors, users } from "@/lib/db/schema";
import { spendWindow } from "@/lib/db/spend-window";
import { emailEnabled } from "@/lib/email/config";
import { auth } from "./auth";
import { callAuth } from "./auth-call";
import { whileAsking, type TwoStepMethod } from "./email-code";
import { CODES_PER_HOUR, EMAIL_CODE_MINUTES, RESEND_SECONDS, sessionTokenOf, type Unsent } from "./two-factor";

export type Sent = { sent: true; wait: number } | { sent: false; why: Unsent; wait?: number };

/** The sign-in waiting for its code. `key` names this one sign-in. */
export interface PendingSignIn {
  key: string;
  userId: string;
  email: string;
  method: TwoStepMethod;
  expiresAt: Date;
}

const HOUR = 3600;
const PENDING_COOKIE = "eve.two_factor";
/** What Better Auth puts in that cookie: `2fa-` and twenty random characters. Its other verification rows
 *  (a remembered device, a reset link) hold a person's id too and must not pass for a pending sign-in. */
const PENDING = /^2fa-[\w-]{20}$/;

/** Who the pending cookie stands for, or null when it stands for nobody any more. The twenty random
 *  characters are what is looked up; Better Auth checks the cookie's signature when the code is sent. */
export async function pendingOf(cookie: string | null | undefined): Promise<PendingSignIn | null> {
  const key = sessionTokenOf(cookie);
  if (!key || !PENDING.test(key)) return null;
  const found = await (await auth().$context).internalAdapter.findVerificationValue(key);
  if (!found || new Date(found.expiresAt).getTime() <= Date.now()) return null;
  const [person] = await db()
    .select({ id: users.id, email: users.email, on: users.twoFactorEnabled, verified: authTwoFactors.verified })
    .from(users)
    .leftJoin(authTwoFactors, eq(authTwoFactors.userId, users.id))
    .where(eq(users.id, found.value))
    .limit(1);
  if (!person?.on) return null;
  return { key, userId: person.id, email: person.email, method: person.verified === false ? "email" : "app", expiresAt: new Date(found.expiresAt) };
}

export async function pendingSignIn(): Promise<PendingSignIn | null> {
  return pendingOf((await cookies()).getAll().find((c) => c.name.endsWith(PENDING_COOKIE))?.value);
}

/** A digest, not the id: the counters' table is nobody's and outlives an erased account (spend-window.ts). */
const counter = (scope: "wait" | "hour", of: string) => `two-step:${scope}:${createHash("sha256").update(of).digest("base64url")}`;

/** Seconds left of a counter's window once its allowance is spent; 0 while there is some. */
async function left(key: string, seconds: number, max: number): Promise<number> {
  const [row] = await db().select({ at: authRateLimits.lastRequest, count: authRateLimits.count }).from(authRateLimits).where(eq(authRateLimits.key, key)).limit(1);
  return row && row.count >= max ? Math.max(0, Math.ceil((row.at + seconds * 1000 - Date.now()) / 1000)) : 0;
}

/** Seconds until this sign-in may ask again: its own minute, and the account's hour when that is spent. */
export async function waitsOf(pending: PendingSignIn): Promise<{ again: number; hour: number }> {
  return { again: await left(counter("wait", pending.key), RESEND_SECONDS, 1), hour: await left(counter("hour", pending.userId), HOUR, CODES_PER_HOUR) };
}

const release = (of: string) => db().delete(authRateLimits).where(eq(authRateLimits.key, counter("wait", of)));

/** Mail one code. `of` names the sign-in or the setup the minute's wait belongs to. */
async function mailCode(input: {
  of: string;
  userId: string;
  purpose: "sign-in" | "setup";
  minutes: number;
  carry?: Record<string, string>;
}): Promise<Sent> {
  if (!emailEnabled()) return { sent: false, why: "failed" };
  const wait = await spendWindow(counter("wait", input.of), RESEND_SECONDS, 1);
  if ("retryAfter" in wait) return { sent: false, why: "wait", wait: wait.retryAfter };
  const hour = await spendWindow(counter("hour", input.userId), HOUR, CODES_PER_HOUR);
  if ("retryAfter" in hour) await release(input.of);
  if ("retryAfter" in hour) return { sent: false, why: "limit", wait: hour.retryAfter };

  let refused = false;
  const sent = await whileAsking({ purpose: input.purpose, minutes: input.minutes }, async () => {
    const result = await callAuth("/two-factor/send-otp", {}, { carry: input.carry });
    refused = !result.ok && result.status === 429;
  });
  if (sent) return { sent: true, wait: RESEND_SECONDS };
  // Nothing left, so there is nothing to wait for: "send again" works at once. The hour's count stays.
  await release(input.of);
  return { sent: false, why: refused ? "limit" : "failed", ...(refused ? { wait: 60 } : {}) };
}

/** The code for a pending sign-in. It is good for ten minutes, or for what is left of the sign-in itself
 *  when that is less: the mail must not promise more than the page will take. */
export async function mailSignInCode(pending: PendingSignIn, carry?: Record<string, string>): Promise<Sent> {
  const left = Math.floor((pending.expiresAt.getTime() - Date.now() + 5_000) / 60_000);
  return mailCode({ of: pending.key, userId: pending.userId, purpose: "sign-in", minutes: Math.max(1, Math.min(EMAIL_CODE_MINUTES, left)), carry });
}

/** Right after the password step: the first code, when this person's codes come by mail. Null when they
 *  do not. NEVER THROWS: the password was right and the sign-in is pending whether a mail left or not; the
 *  code page says which, and the backup codes are the other way in. */
export async function firstSignInCode(set: Record<string, string>): Promise<Sent | null> {
  try {
    const pending = await pendingOf(Object.entries(set).find(([name]) => name.endsWith(PENDING_COOKIE))?.[1]);
    return pending?.method === "email" ? await mailSignInCode(pending, set) : null;
  } catch {
    console.error("two-step: the first code was not sent");
    return { sent: false, why: "failed" };
  }
}

/** The code that turns it on, to the signed-in person's own address. */
export async function mailSetupCode(userId: string): Promise<Sent> {
  return mailCode({ of: `setup:${userId}`, userId, purpose: "setup", minutes: EMAIL_CODE_MINUTES });
}

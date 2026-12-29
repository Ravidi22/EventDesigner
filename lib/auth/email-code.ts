// Two-step sign-in by a code to the account's own address (EVE-218): which way a person's second step
// goes, and the mail itself. PLAIN and server-only: every function trusts the id or the user it is given.
//
// THE METHOD IS READ OFF WHAT THE PLUGIN ALREADY STORES, so there is no column for it:
//   two-step on + a `verified` row      an authenticator app proved itself      → "app"
//   two-step on + an un`verified` row   the secret was never shown to anybody   → "email"
// Better Auth refuses an app code at sign-in on an unverified row by itself (totp TOTP_NOT_ENABLED), and
// the same row carries the backup codes and the lock after ten wrong codes. See docs/decisions/auth-accounts.md.
//
// ⚠ The plugin would mail a code to ANYONE with two-step on (its "otp" method is server-wide). deliverCode
// is where that ends: a person with an app is never mailed one, whoever asks.
import { AsyncLocalStorage } from "node:async_hooks";
import { eq } from "drizzle-orm";
import type { db } from "@/lib/db";
import { authTwoFactors, users } from "@/lib/db/schema";
import { emailEnabled } from "@/lib/email/config";
import { sendEmail } from "@/lib/email/send";
import { signInCodeEmail } from "@/lib/email/templates";

type Database = ReturnType<typeof db>;
export type TwoStepMethod = "app" | "email";

/** Null while two-step is off. On with no row at all (it should not happen) is "app": the way that opens
 *  nothing new. */
export async function methodOf(database: Database, userId: string): Promise<TwoStepMethod | null> {
  const [row] = await database
    .select({ on: users.twoFactorEnabled, verified: authTwoFactors.verified })
    .from(users)
    .leftJoin(authTwoFactors, eq(authTwoFactors.userId, users.id))
    .where(eq(users.id, userId))
    .limit(1);
  if (!row?.on) return null;
  return row.verified === false ? "email" : "app";
}

type Ask = { purpose: "sign-in" | "setup"; minutes: number; sent: boolean };
const asking = new AsyncLocalStorage<Ask>();

/** Run one /two-factor/send-otp and learn whether the mail really left: Better Auth answers
 *  `{ status: true }` either way (it catches what sendOTP throws). */
export async function whileAsking(ask: Omit<Ask, "sent">, call: () => Promise<unknown>): Promise<boolean> {
  const store: Ask = { ...ask, sent: false };
  await asking.run(store, call);
  return store.sent;
}

/** Better Auth's sendOTP (lib/auth/auth.ts). Never throws, and never logs the code, the address or the
 *  provider's words (they can quote the address). */
export async function deliverCode(database: Database, user: { id: string; email: string }, code: string): Promise<void> {
  const ask = asking.getStore();
  // Nobody of ours asked, or no mail can leave (sendEmail would print the message in development).
  if (!ask || !emailEnabled()) return;
  try {
    const method = await methodOf(database, user.id);
    if (method !== (ask.purpose === "setup" ? null : "email")) return;
    ask.sent = (await sendEmail({ to: user.email, ...signInCodeEmail({ code, minutes: ask.minutes, purpose: ask.purpose }) })).ok;
  } catch {
    ask.sent = false;
  }
  if (!ask.sent) console.error("two-step: a code could not be mailed");
}

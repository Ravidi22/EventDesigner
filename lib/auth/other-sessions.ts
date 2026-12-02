// Signing out every OTHER device (B2, EVE-49) and forgetting trusted ones — PLAIN and server-only: it
// takes a user id and trusts it; lib/auth/two-factor-actions.ts and ./reset-two-factor.ts call it.
import { and, desc, eq, ne } from "drizzle-orm";
import type { db } from "@/lib/db";
import { authSessions, authTwoFactors, authVerifications } from "@/lib/db/schema";

type Database = ReturnType<typeof db>;
/** `db()` or a transaction (the operator's reset forgets inside its own). */
type Writer = Database | Parameters<Parameters<Database["transaction"]>[0]>[0];

/** Every session of the account but the caller's ends. Called right after Better Auth turned
 *  two-step on, which REPLACES the caller's session with a new one — so Better Auth's
 *  /revoke-other-sessions cannot be asked (the cookie this request carries names the session it just
 *  deleted), and the session kept is named by the token the code's own response set (`keepToken`,
 *  two-factor.ts sessionTokenOf). Never "the newest": a sign-in landing between the code and this
 *  delete would be kept and the caller signed out (PR #6 review). Only when that token names no
 *  session — it always should — is the newest kept, so the caller is never signed out by this. */
export async function endOtherSessions(database: Writer, userId: string, keepToken: string | null): Promise<void> {
  const [kept] = keepToken
    ? await database
        .select({ id: authSessions.id })
        .from(authSessions)
        .where(and(eq(authSessions.userId, userId), eq(authSessions.token, keepToken)))
        .limit(1)
    : [];
  const [keep] = kept
    ? [kept]
    : await database
        .select({ id: authSessions.id })
        .from(authSessions)
        .where(eq(authSessions.userId, userId))
        .orderBy(desc(authSessions.createdAt))
        .limit(1);
  if (!keep) return;
  await database.delete(authSessions).where(and(eq(authSessions.userId, userId), ne(authSessions.id, keep.id)));
}

/** What follows the first code (confirmTwoStep), in the caller's transaction: the setup row is dated
 *  the day two-step went ON — Better Auth UPDATEs an unfinished setup's row on the next start, so its
 *  createdAt would be the day an abandoned setup began (PR #6 review) — every other session ends (B2)
 *  and every remembered device forgets. */
export async function settleTwoStepOn(database: Writer, userId: string, keepToken: string | null): Promise<void> {
  await database.update(authTwoFactors).set({ createdAt: new Date() }).where(eq(authTwoFactors.userId, userId));
  await endOtherSessions(database, userId, keepToken);
  await forgetTrustedDevices(database, userId);
}

/** Every device that was told "remember me for 30 days" must ask for a code again — when two-step
 *  is turned off, turned on, or reset by Eve's team (final review, Important 2). Better Auth's
 *  /two-factor/disable forgets only the browser making the request, and a trust record rotates and
 *  lives on with every sign-in, so a device trusted before off→on would skip the code for good.
 *
 *  A trust record is a verification row whose VALUE is the person's id (its identifier is stored
 *  hashed, so the value is what can be matched). The same delete also drops a pending sign-in and an
 *  unused password-reset link of this person — right on a change to how they sign in. */
export async function forgetTrustedDevices(database: Writer, userId: string): Promise<void> {
  await database.delete(authVerifications).where(eq(authVerifications.value, userId));
}

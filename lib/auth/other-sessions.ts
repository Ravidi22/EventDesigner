// Signing out every OTHER device (B2, EVE-49) and forgetting trusted ones — PLAIN and server-only: it
// takes a user id and trusts it; lib/auth/two-factor-actions.ts and ./reset-two-factor.ts call it.
import { and, desc, eq, ne } from "drizzle-orm";
import type { db } from "@/lib/db";
import { authSessions, authVerifications } from "@/lib/db/schema";

type Database = ReturnType<typeof db>;
/** `db()` or a transaction (the operator's reset forgets inside its own). */
type Writer = Database | Parameters<Parameters<Database["transaction"]>[0]>[0];

/** Every session of the account but its newest ends. Called right after Better Auth turned two-step
 *  on, which REPLACES the caller's session with a new one — so the newest is the caller's, and
 *  Better Auth's /revoke-other-sessions cannot be asked: the cookie this request carries names the
 *  session it just deleted. */
export async function endOtherSessions(database: Database, userId: string): Promise<void> {
  const [newest] = await database
    .select({ id: authSessions.id })
    .from(authSessions)
    .where(eq(authSessions.userId, userId))
    .orderBy(desc(authSessions.createdAt))
    .limit(1);
  if (!newest) return;
  await database.delete(authSessions).where(and(eq(authSessions.userId, userId), ne(authSessions.id, newest.id)));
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

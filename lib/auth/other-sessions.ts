// Signing out every OTHER device (B2, EVE-49) — PLAIN and server-only: it takes a user id and trusts
// it; lib/auth/two-factor-actions.ts confirmTwoStep calls it for the signed-in caller.
import { and, desc, eq, ne } from "drizzle-orm";
import type { db } from "@/lib/db";
import { authSessions } from "@/lib/db/schema";

type Database = ReturnType<typeof db>;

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

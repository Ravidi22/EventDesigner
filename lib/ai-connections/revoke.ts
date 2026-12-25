// Ending a person's AI connections in one business (EVE-117) — PLAIN: it takes ids and trusts them,
// so it is called only from a write that has already decided (never exported as an action).
//
// /api/mcp re-asks connectRefusal on every call, so a person who may no longer connect is refused
// there whatever is stored. This is the tidy half (PR #49/#50 review): when a role change takes the
// catalog away, the consents and tokens go in the same transaction — Settings › חיבורי AI does not
// list a connection that can do nothing, and a stored consent cannot skip the approval page later.
// A person REMOVED from the business needs nothing here: their users row goes, and every oauth_*
// row cascades with it.
import { and, eq } from "drizzle-orm";
import { oauthAccessTokens, oauthConsents, oauthRefreshTokens } from "@/lib/db/schema";
import type { Database } from "@/lib/audit/write";

export async function dropAiConnections(tx: Database, userId: string, organizationId: string): Promise<void> {
  await tx.delete(oauthAccessTokens).where(and(eq(oauthAccessTokens.userId, userId), eq(oauthAccessTokens.referenceId, organizationId)));
  await tx.delete(oauthRefreshTokens).where(and(eq(oauthRefreshTokens.userId, userId), eq(oauthRefreshTokens.referenceId, organizationId)));
  await tx.delete(oauthConsents).where(and(eq(oauthConsents.userId, userId), eq(oauthConsents.referenceId, organizationId)));
}

/** Every AI connection of the person, in every business: a PASSWORD RESET is how someone takes their
 *  account back, and Better Auth then ends every browser session (revokeSessionsOnPasswordReset) —
 *  but a connection's refresh token outlives sessions by design (offline_access). Without this, an AI
 *  app an intruder connected would keep its 30-day token after the owner reset the password (PR #52
 *  review). Called from lib/auth/auth.ts emailAndPassword.onPasswordReset. */
export async function dropEveryAiConnection(database: Database, userId: string): Promise<void> {
  await database.delete(oauthAccessTokens).where(eq(oauthAccessTokens.userId, userId));
  await database.delete(oauthRefreshTokens).where(eq(oauthRefreshTokens.userId, userId));
  await database.delete(oauthConsents).where(eq(oauthConsents.userId, userId));
}

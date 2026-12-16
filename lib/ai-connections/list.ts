// Settings › חיבורי AI (EVE-117 step 6): the business's AI connections, read and ended. PLAIN — it
// takes a business and a person and trusts them, so only ./actions.ts calls it, after deciding who
// is asking (never exported as an action, never imported by a client component).
//
// A connection IS a consent row: one per (app, person, business), stored by Better Auth when the
// person approved (`reference_id` is the business — lib/auth/oauth.ts consentReferenceId). Nothing
// new is stored for this screen. "Last used" is DERIVED: the newest token the app was handed for
// that person and business — an app that works mints a token at least every hour (the access
// token's lifetime), so it is right to within the hour without writing anything per call.
import { and, eq, inArray, max } from "drizzle-orm";
import { oauthAccessTokens, oauthClients, oauthConsents, oauthRefreshTokens, users } from "@/lib/db/schema";
import type { Database } from "@/lib/audit/write";
import { returnTarget, SCOPE_LINES } from "./rules";

export interface AiConnection {
  clientId: string;
  /** The name the app registered itself with — ANY app may call itself "Claude", which is why
   *  `returnsTo` is shown beside it (the part an app cannot choose freely). */
  app: string;
  returnsTo: { text: string; unusual: boolean } | null;
  person: { id: string; name: string; email: string };
  /** What it may do, one Hebrew line per scope it holds (SCOPE_LINES). */
  may: string[];
  /** ISO. */
  connectedAt: string;
  /** ISO — the newest token it was handed; null when it never came back after approving. */
  lastUsedAt: string | null;
}

const UNNAMED = "אפליקציה ללא שם";

/** The business's connections — every person's, or one person's when `onlyUserId` is given. Newest
 *  first. A person who left the business is not listed (their rows went with them). */
export async function listConnections(database: Database, organizationId: string, onlyUserId?: string): Promise<AiConnection[]> {
  const rows = await database
    .select({
      clientId: oauthConsents.clientId,
      userId: oauthConsents.userId,
      scopes: oauthConsents.scopes,
      createdAt: oauthConsents.createdAt,
      name: oauthClients.name,
      redirectUris: oauthClients.redirectUris,
      personName: users.name,
      email: users.email,
    })
    .from(oauthConsents)
    .innerJoin(oauthClients, eq(oauthClients.clientId, oauthConsents.clientId))
    .innerJoin(users, eq(users.id, oauthConsents.userId))
    .where(
      and(
        eq(oauthConsents.referenceId, organizationId),
        // The person must still be OF this business: the consent names the business it was given
        // for, the row says where the person is now.
        eq(users.organizationId, organizationId),
        onlyUserId ? eq(oauthConsents.userId, onlyUserId) : undefined,
      ),
    );
  if (rows.length === 0) return [];

  const clientIds = [...new Set(rows.map((r) => r.clientId))];
  const [access, refresh] = await Promise.all(
    [oauthAccessTokens, oauthRefreshTokens].map((t) =>
      database
        .select({ clientId: t.clientId, userId: t.userId, at: max(t.createdAt) })
        .from(t)
        .where(and(eq(t.referenceId, organizationId), inArray(t.clientId, clientIds)))
        .groupBy(t.clientId, t.userId),
    ),
  );
  const last = new Map<string, number>();
  for (const r of [...access, ...refresh]) {
    if (!r.at || !r.userId) continue;
    const key = `${r.clientId}\0${r.userId}`;
    last.set(key, Math.max(last.get(key) ?? 0, new Date(r.at).getTime()));
  }

  // One line per (app, person): a second approval of the same app is the same connection.
  const seen = new Map<string, AiConnection>();
  for (const r of [...rows].sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0))) {
    if (!r.userId) continue;
    const key = `${r.clientId}\0${r.userId}`;
    if (seen.has(key)) continue;
    const used = last.get(key);
    seen.set(key, {
      clientId: r.clientId,
      app: r.name?.replace(/\s+/g, " ").trim().slice(0, 60) || UNNAMED,
      returnsTo: returnTarget(r.redirectUris?.[0] ?? null),
      person: { id: r.userId, name: r.personName?.trim() || r.email, email: r.email },
      may: r.scopes.filter((s) => Object.hasOwn(SCOPE_LINES, s)).map((s) => SCOPE_LINES[s]),
      connectedAt: (r.createdAt ?? new Date(0)).toISOString(),
      lastUsedAt: used ? new Date(used).toISOString() : null,
    });
  }
  return [...seen.values()];
}

/** End ONE connection: the app's tokens for that person in that business, then the consent, so the
 *  app's next call is refused and its next sign-in asks again. Answers whether there was one. */
export async function dropConnection(tx: Database, who: { organizationId: string; userId: string; clientId: string }): Promise<boolean> {
  const mine = <T extends typeof oauthAccessTokens | typeof oauthRefreshTokens | typeof oauthConsents>(t: T) =>
    and(eq(t.userId, who.userId), eq(t.referenceId, who.organizationId), eq(t.clientId, who.clientId));
  await tx.delete(oauthAccessTokens).where(mine(oauthAccessTokens));
  await tx.delete(oauthRefreshTokens).where(mine(oauthRefreshTokens));
  const gone = await tx.delete(oauthConsents).where(mine(oauthConsents)).returning({ id: oauthConsents.id });
  return gone.length > 0;
}

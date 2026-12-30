// An AI app registers once and keeps its registration for good, with the scopes the server knew that day
// (oauth_clients.scopes). The plugin refuses an authorization that asks for more (`invalid_scope`), and our
// own 401 tells every app to ask for ALL of today's: so each new scope locked out the apps from before it
// the next time they connected (PR #223 review). Here a registration is brought up to date when its app
// comes to be authorized, before the plugin reads it.
//
// ⚠ Being allowed to ASK gives nothing. What an app may do is on its tokens, from the consent of a person,
// and the approval page is skipped only when that consent already covers every scope asked. A refresh keeps
// the scopes its token was given. Nor is it more than anybody has: registration is open, and it hands every
// newcomer this same list whatever it asks for (clientRegistrationDefaultScopes, ./oauth.ts).
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { oauthClients } from "@/lib/db/schema";
import { OAUTH_SCOPES } from "./oauth";

/** Before `/oauth2/authorize`. One statement, which writes only for an app that is behind. */
export async function knowTodaysScopes(clientId: string | null): Promise<void> {
  if (!clientId || clientId.length > 200) return;
  const today = sql`array[${sql.join(
    OAUTH_SCOPES.map((s) => sql`${s}`),
    sql`, `,
  )}]::text[]`;
  await db()
    .update(oauthClients)
    .set({ scopes: [...OAUTH_SCOPES], updatedAt: new Date() })
    .where(and(eq(oauthClients.clientId, clientId), sql`not (${oauthClients.scopes} @> ${today})`));
}

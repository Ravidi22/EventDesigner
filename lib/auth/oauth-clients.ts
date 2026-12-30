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

/** The plugin's own test of a client_id. Anything else (a zero byte, which Postgres refuses) is its to answer. */
const CLIENT_ID = /^[\x20-\x7E]+$/;

/** Before `/oauth2/authorize`. One statement, which writes only for an app that is behind. It never stops the
 *  request: an app it could not bring up to date is answered by the plugin, as it was before. */
export async function knowTodaysScopes(clientId: string | null): Promise<void> {
  if (!clientId || clientId.length > 200 || !CLIENT_ID.test(clientId)) return;
  const today = sql`array[${sql.join(
    OAUTH_SCOPES.map((s) => sql`${s}`),
    sql`, `,
  )}]::text[]`;
  try {
    await db()
      .update(oauthClients)
      .set({ scopes: [...OAUTH_SCOPES], updatedAt: new Date() })
      .where(and(eq(oauthClients.clientId, clientId), sql`not (${oauthClients.scopes} @> ${today})`));
  } catch (err) {
    // ⚠ The database's code alone: the error itself prints the query's values, the client_id among them.
    const code = ((err as { cause?: unknown } | null)?.cause as { code?: unknown } | undefined)?.code;
    console.error("an AI app's scopes were not brought up to date", typeof code === "string" ? code : "no code");
  }
}

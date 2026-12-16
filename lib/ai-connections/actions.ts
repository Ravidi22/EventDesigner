"use server";

// AI connections (EVE-117): the approval page's action, and Settings › חיבורי AI's two (step 6).
//
// The approval page's: The page is reached from the plugin's
// /oauth2/authorize with a SIGNED query (lib/auth/oauth.ts consentPage); approving hands that query
// back to Better Auth's /oauth2/consent IN-PROCESS (callAuth — the endpoint is refused from outside,
// lib/auth/public-routes.ts), which stores the consent for the person's business and answers with
// the AI app's address, carrying the code. Cancelling answers the app "access_denied".
import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";
import { auth, authOrigin } from "@/lib/auth/auth";
import { callAuth } from "@/lib/auth/auth-call";
import { currentSession, sessionStartedAt } from "@/lib/auth/session";
import { sessionIsFresh } from "@/lib/auth/two-factor";
import { db } from "@/lib/db";
import { currentActor } from "@/lib/db/org";
import { mcpResource } from "@/lib/auth/oauth";
import type { Database } from "@/lib/audit/write";
import { recordConnected, recordDisconnected } from "./audit";
import { dropConnection, listConnections, type AiConnection } from "./list";

export type { AiConnection };
import { reconnectLogin } from "./login";
import { betaAllows, connectRefusal } from "./rules";

/** The longest signed query the page passes back; the plugin's own are well under it. */
const MAX_QUERY = 8192;
const EXPIRED = "הבקשה פגה. חזרו לאפליקציית ה־AI והתחילו את החיבור מחדש.";

/** `login`: the session ended (or grew stale) while the page was open — sign in and come back. */
export type ConnectDecision = { url: string } | { error: string } | { login: string };

export async function decideConnection(input: unknown): Promise<ConnectDecision> {
  const { oauthQuery, accept } = (input ?? {}) as { oauthQuery?: unknown; accept?: unknown };
  if (typeof oauthQuery !== "string" || !oauthQuery || oauthQuery.length > MAX_QUERY || typeof accept !== "boolean") {
    throw new Error("bad request");
  }
  const session = await currentSession();
  if (!session) return { login: reconnectLogin(oauthQuery) };
  // A refusal still lets the person say no — the app is then told "access_denied" — but never yes.
  if (accept) {
    const refusal = connectRefusal(session);
    if (refusal) return { error: refusal };
    if (!sessionIsFresh(await sessionStartedAt(), new Date())) return { login: reconnectLogin(oauthQuery) };
  }
  if (!(await verifyOAuthQueryParams(oauthQuery, (await auth().$context).secret))) return { error: EXPIRED };

  // Written BEFORE Better Auth stores the consent (its own transaction, which ours cannot join). Once
  // a consent is stored, the next /oauth2/authorize for the same app and scopes skips this page and
  // hands out a code — so a row written AFTER it, failing, would leave a connection with no row
  // (PR #53 review). This way a row that cannot be written throws before anything is stored: no row,
  // no connection. The other failure — the row written, the consent then not stored (an expired
  // query) — leaves a line for an approval that did not take, the safe direction.
  const clientId = new URLSearchParams(oauthQuery).get("client_id");
  if (accept && clientId && session.organizationId) {
    await recordConnected(db(), { userId: session.userId, organizationId: session.organizationId, clientId });
  }
  const result = await callAuth<{ url?: unknown }>("/oauth2/consent", { accept, oauth_query: oauthQuery });
  if (!result.ok || typeof result.data.url !== "string") return { error: EXPIRED };
  return { url: result.data.url };
}

// ── Settings › חיבורי AI (step 6) ──────────────────────────────────────────────────────────────

export interface AiConnectionsView {
  /** The beta is open to this business (AI_CONNECTIONS_BETA): a new app can be connected. Ending
   *  one never waits on it — a business taken off the list still sees and ends what it has. */
  open: boolean;
  /** The address to paste into the AI app. */
  endpoint: string;
  /** The owner sees, and may end, every member's connections; anyone else only their own. */
  everyone: boolean;
  /** The caller — "you" in the list. */
  me: string;
  connections: AiConnection[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function connectionsView(): Promise<AiConnectionsView> {
  const actor = await currentActor();
  if (!actor.userId) throw new Error("a person's connections, not a script's");
  const everyone = actor.role === "owner";
  return {
    open: betaAllows(actor.organizationId, process.env.AI_CONNECTIONS_BETA),
    endpoint: mcpResource(authOrigin()),
    everyone,
    me: actor.userId,
    connections: await listConnections(db(), actor.organizationId, everyone ? undefined : actor.userId),
  };
}

/** The business's AI connections, as the caller may see them. Takes no id. */
export async function fetchAiConnections(): Promise<AiConnectionsView> {
  return connectionsView();
}

/** End one connection: the caller's own, or — for the owner — any member's. Only inside the caller's
 *  business, whatever ids it is handed (the consent's reference is the business). */
export async function disconnectAi(input: unknown): Promise<AiConnectionsView | { error: string }> {
  const { clientId, userId } = (input ?? {}) as { clientId?: unknown; userId?: unknown };
  if (typeof clientId !== "string" || !clientId || clientId.length > 200 || typeof userId !== "string" || !UUID.test(userId)) {
    throw new Error("bad request");
  }
  const actor = await currentActor();
  if (!actor.userId) throw new Error("a person's connections, not a script's");
  if (userId !== actor.userId && actor.role !== "owner") throw new Error("only the owner ends someone else's connection");
  const organizationId = actor.organizationId;
  const by = actor.userId;
  // The row and the deletes together: a disconnection with no row is not one we can say happened.
  const ended = await db().transaction(async (tx) => {
    const t = tx as unknown as Database;
    const dropped = await dropConnection(t, { organizationId, userId, clientId });
    if (dropped) await recordDisconnected(t, { organizationId, by, of: userId, clientId });
    return dropped;
  });
  if (!ended) return { error: "החיבור הזה כבר נותק." };
  return connectionsView();
}

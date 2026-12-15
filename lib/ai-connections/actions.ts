"use server";

// AI connections (EVE-117): the approval page's one action. The page is reached from the plugin's
// /oauth2/authorize with a SIGNED query (lib/auth/oauth.ts consentPage); approving hands that query
// back to Better Auth's /oauth2/consent IN-PROCESS (callAuth — the endpoint is refused from outside,
// lib/auth/public-routes.ts), which stores the consent for the person's business and answers with
// the AI app's address, carrying the code. Cancelling answers the app "access_denied".
import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";
import { auth } from "@/lib/auth/auth";
import { callAuth } from "@/lib/auth/auth-call";
import { currentSession, sessionStartedAt } from "@/lib/auth/session";
import { sessionIsFresh } from "@/lib/auth/two-factor";
import { db } from "@/lib/db";
import { recordConnected } from "./audit";
import { reconnectLogin } from "./login";
import { connectRefusal } from "./rules";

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

  const result = await callAuth<{ url?: unknown }>("/oauth2/consent", { accept, oauth_query: oauthQuery });
  if (!result.ok || typeof result.data.url !== "string") return { error: EXPIRED };
  // Written once Better Auth has stored the consent (its transaction, which ours cannot join): a row
  // that cannot be written throws, and the app is never handed the code — no row, no connection.
  const clientId = new URLSearchParams(oauthQuery).get("client_id");
  if (accept && clientId && session.organizationId) {
    await recordConnected(db(), { userId: session.userId, organizationId: session.organizationId, clientId });
  }
  return { url: result.data.url };
}

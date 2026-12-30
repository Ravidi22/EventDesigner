import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";
import { db } from "@/lib/db";
import { oauthClients, oauthConsents, organizations } from "@/lib/db/schema";
import { auth } from "@/lib/auth/auth";
import { currentSession, sessionStartedAt } from "@/lib/auth/session";
import { sessionIsFresh } from "@/lib/auth/two-factor";
import { connectRefusal, neverLineFor, newLinesFor, returnTarget, scopeLinesFor, STUDIO_SCOPES } from "@/lib/ai-connections/rules";
import { reconnectLogin } from "@/lib/ai-connections/login";
import { ConsentScreen } from "./consent-screen";

export const metadata: Metadata = { title: "Connect an AI", robots: { index: false } };

type Search = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;

// The approval page (EVE-117, spec §3 "Consent screen"). Better Auth's /oauth2/authorize sends a
// signed-in person here with a SIGNED query naming the AI app and what it asks for. The page checks
// the signature, names the app, the business and the address it will return to, and says what the
// connection may and may never do. A person who may not connect (a client, crew, a closed business —
// lib/ai-connections/rules.ts) sees why, and can only cancel.
export default async function ConsentPage({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    for (const v of Array.isArray(value) ? value : value === undefined ? [] : [value]) params.append(key, v);
  }
  const oauthQuery = params.toString();

  // No session behind the cookie, or one older than a day: sign in afresh (two-step included) and
  // come back here. Approving hands an app a 30-day connection that can change prices, so it is one
  // of the acts that weaken the account (sessionIsFresh, as for two-step and a new address).
  const session = await currentSession();
  if (!session || !sessionIsFresh(await sessionStartedAt(), new Date())) redirect(reconnectLogin(oauthQuery));

  const clientId = first(search.client_id);
  const valid = !!clientId && (await verifyOAuthQueryParams(oauthQuery, (await auth().$context).secret));
  if (!valid) return <ConsentScreen kind="expired" />;

  const [[client], [org], approved] = await Promise.all([
    db().select({ name: oauthClients.name }).from(oauthClients).where(eq(oauthClients.clientId, clientId)).limit(1),
    session.organizationId
      ? db().select({ name: organizations.name }).from(organizations).where(eq(organizations.id, session.organizationId)).limit(1)
      : Promise.resolve([]),
    // What this person approved for this app, for this business, before.
    session.organizationId
      ? db()
          .select({ scopes: oauthConsents.scopes })
          .from(oauthConsents)
          .where(and(eq(oauthConsents.clientId, clientId), eq(oauthConsents.userId, session.userId), eq(oauthConsents.referenceId, session.organizationId)))
      : Promise.resolve([]),
  ]);
  if (!client) return <ConsentScreen kind="expired" />;

  const scopes = (first(search.scope) ?? "").split(" ").filter(Boolean);
  return (
    <ConsentScreen
      kind="ask"
      oauthQuery={oauthQuery}
      appName={client.name?.trim() || "אפליקציית AI"}
      returnTo={returnTarget(first(search.redirect_uri))}
      business={org?.name ?? ""}
      email={session.email}
      lines={scopeLinesFor(scopes, session.organizationKind)}
      newLines={newLinesFor(scopes, approved.length ? approved.flatMap((c) => c.scopes) : null, session.organizationKind)}
      never={neverLineFor(scopes, session.organizationKind)}
      withEvents={session.organizationKind === "studio" && scopes.some((s) => STUDIO_SCOPES.includes(s))}
      refusal={connectRefusal(session)}
    />
  );
}

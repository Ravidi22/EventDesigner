import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";
import { db } from "@/lib/db";
import { oauthClients, organizations } from "@/lib/db/schema";
import { auth } from "@/lib/auth/auth";
import { currentSession } from "@/lib/auth/session";
import { connectRefusal, returnHost, SCOPE_LINES } from "@/lib/ai-connections/rules";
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

  const session = await currentSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(`/connect/consent?${oauthQuery}`)}`);

  const clientId = first(search.client_id);
  const valid = !!clientId && (await verifyOAuthQueryParams(oauthQuery, (await auth().$context).secret));
  if (!valid) return <ConsentScreen kind="expired" />;

  const [[client], [org]] = await Promise.all([
    db().select({ name: oauthClients.name }).from(oauthClients).where(eq(oauthClients.clientId, clientId)).limit(1),
    session.organizationId
      ? db().select({ name: organizations.name }).from(organizations).where(eq(organizations.id, session.organizationId)).limit(1)
      : Promise.resolve([]),
  ]);
  if (!client) return <ConsentScreen kind="expired" />;

  const scopes = (first(search.scope) ?? "").split(" ").filter((s) => s in SCOPE_LINES);
  return (
    <ConsentScreen
      kind="ask"
      oauthQuery={oauthQuery}
      appName={client.name?.trim() || "אפליקציית AI"}
      returnHost={returnHost(first(search.redirect_uri))}
      business={org?.name ?? ""}
      email={session.email}
      lines={scopes.map((s) => SCOPE_LINES[s])}
      refusal={connectRefusal(session)}
    />
  );
}

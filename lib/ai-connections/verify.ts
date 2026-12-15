// npm run db:verify:ai-connections — an AI app connecting to Eve, walked against a real database the
// way claude.ai or ChatGPT does it (EVE-117): discovery, dynamic registration, the authorization with
// PKCE, the person's approval, the code for tokens, a refresh, a revoke — and that a connection
// outlives the browser session that approved it, and goes with the person.
//
//   DATABASE_URL=postgres://eve:eve@127.0.0.1:55432/eve_test npm run db:verify:ai-connections
//
// Local databases only (lib/db/isolation/env.ts): it creates and deletes a business and its people.
// The public steps go through the PUBLIC routes (the allow-list in lib/auth/public-routes.ts); the
// approval goes in-process, as app/connect/consent does it.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { refusal } from "@/lib/db/isolation/env";
import { db } from "@/lib/db";
import {
  authAccounts,
  authRateLimits,
  authSessions,
  oauthAccessTokens,
  oauthClients,
  oauthConsents,
  oauthRefreshTokens,
  organizations,
  users,
} from "@/lib/db/schema";
import { GET as authGet, POST as authPost } from "@/app/api/auth/[...all]/route";
import { GET as serverMetadata } from "@/app/.well-known/oauth-authorization-server/[[...issuer]]/route";
import { GET as resourceMetadata } from "@/app/.well-known/oauth-protected-resource/[[...resource]]/route";
import { AUTH_BASE_PATH, auth, authOrigin } from "@/lib/auth/auth";
import { hashPassword } from "@/lib/auth/password";
import { CONNECT_CONSENT_PAGE, CONNECT_LOGIN_PAGE, mcpResource } from "@/lib/auth/oauth";
import { actAsUserForScript } from "@/lib/auth/session";
import { setMemberRole } from "@/lib/team/actions";
import { decideConnection } from "./actions";
import { authorizeQuery } from "./rules";

let failures = 0;
const check = (ok: boolean, what: string) => {
  console.log(`  ${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures++;
};

let ip = 0;
const base = () => `${authOrigin()}${AUTH_BASE_PATH}`;
const fwd = () => ({ "x-forwarded-for": `10.9.0.${++ip}` });

/** The session cookie a password sign-in sets, as the browser sends it back. */
async function signIn(email: string, password: string): Promise<string> {
  const res = await auth().handler(
    new Request(`${base()}/sign-in/email`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: authOrigin(), ...fwd() },
      body: JSON.stringify({ email, password }),
    }),
  );
  return res.headers
    .getSetCookie()
    .map((line) => line.split(";")[0])
    .join("; ");
}

/** The AI app's server: a form post to a public OAuth endpoint. */
async function form(path: string, fields: Record<string, string>) {
  const res = await authPost(
    new Request(`${base()}${path}`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json", ...fwd() },
      body: new URLSearchParams(fields).toString(),
    }),
  );
  return { status: res.status, body: ((await res.json().catch(() => null)) ?? {}) as Record<string, unknown> };
}


async function main() {
  const why = refusal(process.env.DATABASE_URL, process.env.CI === "true");
  if (why) {
    console.error(why);
    process.exit(2);
  }
  const database = db();
  const origin = authOrigin();
  const resource = mcpResource(origin);
  const redirectUri = "https://claude.ai/api/mcp/auth_callback";

  const [org] = await database.insert(organizations).values({ name: "בדיקת חיבור AI", kind: "studio" }).returning({ id: organizations.id });
  const [hall] = await database.insert(organizations).values({ name: "בדיקת חיבור AI — אולם", kind: "venue" }).returning({ id: organizations.id });
  const designerId = randomUUID();
  const crewId = randomUUID();
  const ownerId = randomUUID();
  const secondId = randomUUID();
  const hallOwnerId = randomUUID();
  const password = `pw-${randomUUID()}`;
  const emailOf = (id: string) => `ai-connect-${id}@example.test`;
  let clientId = "";
  try {
    const people = [
      [designerId, "designer", org.id],
      [crewId, "crew", org.id],
      [ownerId, "owner", org.id],
      [secondId, "designer", org.id],
      [hallOwnerId, "owner", hall.id],
    ] as const;
    for (const [id, role, organizationId] of people) {
      await database.insert(users).values({
        id,
        email: emailOf(id),
        name: "בדיקת חיבור",
        kind: "studio",
        organizationId,
        role,
        state: "active",
        emailVerified: true,
      });
      await database.insert(authAccounts).values({ userId: id, accountId: id, providerId: "credential", password: await hashPassword(password) });
    }
    await database.delete(authRateLimits);

    // 1. Discovery: the resource names its authorization server; the server says where to go.
    const pr = await (await resourceMetadata(new Request(`${origin}/.well-known/oauth-protected-resource/api/mcp`), { params: Promise.resolve({ resource: ["api", "mcp"] }) })).json();
    check(pr.resource === resource && pr.authorization_servers?.[0] === base(), `1. the resource metadata names /api/mcp and ${base()}`);
    check(pr.scopes_supported?.includes("catalog:write") && pr.scopes_supported?.includes("offline_access"), "1. …with the catalog scopes and offline_access");
    const asRes = await serverMetadata(new Request(`${origin}/.well-known/oauth-authorization-server/api/auth`), { params: Promise.resolve({ issuer: ["api", "auth"] }) });
    const as = await asRes.json();
    check(asRes.status === 200 && as.issuer === base(), `1. the server metadata answers at the RFC 8414 path, issuer ${as.issuer}`);
    check(
      as.registration_endpoint === `${base()}/oauth2/register` && as.authorization_endpoint === `${base()}/oauth2/authorize` && as.token_endpoint === `${base()}/oauth2/token`,
      "1. …registration, authorization and token endpoints under /api/auth",
    );
    check((as.code_challenge_methods_supported ?? []).includes("S256"), "1. …PKCE S256");
    check(!(as.grant_types_supported ?? []).includes("client_credentials"), "1. …and no client_credentials grant");
    const bare = await serverMetadata(new Request(`${origin}/.well-known/oauth-authorization-server`), { params: Promise.resolve({}) });
    const other = await serverMetadata(new Request(`${origin}/.well-known/oauth-authorization-server/x`), { params: Promise.resolve({ issuer: ["x"] }) });
    check(bare.status === 200 && other.status === 404, "1. the bare path answers too; another path is not found");

    // 2. The AI app registers itself — no session (RFC 7591), through the public route.
    const reg = await authPost(
      new Request(`${base()}/oauth2/register`, {
        method: "POST",
        headers: { "content-type": "application/json", ...fwd() },
        body: JSON.stringify({
          client_name: "Claude",
          redirect_uris: [redirectUri],
          token_endpoint_auth_method: "none",
          grant_types: ["authorization_code", "refresh_token"],
          response_types: ["code"],
        }),
      }),
    );
    const client = (await reg.json().catch(() => ({}))) as Record<string, unknown>;
    clientId = String(client.client_id ?? "");
    check((reg.status === 200 || reg.status === 201) && !!clientId, `2. dynamic registration answers a client id (${reg.status})`);
    check(!client.client_secret, "2. …a public client, no secret (PKCE instead)");

    // 3. The authorization: signed out → /connect; signed in → the approval page.
    const verifier = randomBytes(32).toString("base64url");
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const authorizeUrl = `${base()}/oauth2/authorize?${new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      redirect_uri: redirectUri,
      scope: "catalog:read catalog:write offline_access",
      state: "state-1",
      code_challenge: challenge,
      code_challenge_method: "S256",
      resource,
    })}`;
    const out = await authGet(new Request(authorizeUrl, { headers: { accept: "text/html", ...fwd() } }));
    const outTo = new URL(out.headers.get("location") ?? "/", origin);
    check(out.status === 302 && outTo.pathname === CONNECT_LOGIN_PAGE, `3. signed out, the authorization goes to ${CONNECT_LOGIN_PAGE} (${out.status} ${outTo.pathname})`);
    const again = authorizeQuery(outTo.searchParams);
    check(again.get("client_id") === clientId && again.get("code_challenge") === challenge && !again.has("sig"), "3. …and /connect can rebuild the request from it");

    const designer = await signIn(emailOf(designerId), password);
    check(designer.includes("session_token"), "3. the designer signs in");
    const ask = await authGet(new Request(`${base()}/oauth2/authorize?${again}`, { headers: { accept: "text/html", cookie: designer, ...fwd() } }));
    const askTo = new URL(ask.headers.get("location") ?? "/", origin);
    check(ask.status === 302 && askTo.pathname === CONNECT_CONSENT_PAGE, `3. signed in, it goes to the approval page (${ask.status} ${askTo.pathname})`);
    const oauthQuery = askTo.searchParams.toString();

    // 4. The approval, in-process as the consent page's action does it — refused from outside.
    const outside = await authPost(
      new Request(`${base()}/oauth2/consent`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie: designer, origin, ...fwd() },
        body: JSON.stringify({ accept: true, oauth_query: oauthQuery }),
      }),
    );
    check(outside.status === 404, "4. /oauth2/consent is not found from outside");
    const consent = await auth().handler(
      new Request(`${base()}/oauth2/consent`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie: designer, origin, ...fwd() },
        body: JSON.stringify({ accept: true, oauth_query: oauthQuery }),
      }),
    );
    const decided = (await consent.json().catch(() => ({}))) as { url?: string };
    const back = new URL(decided.url ?? "https://x.invalid/");
    const code = back.searchParams.get("code") ?? "";
    check(consent.status === 200 && back.origin + back.pathname === redirectUri && !!code, `4. approving returns to the AI app with a code (${consent.status})`);
    check(back.searchParams.get("state") === "state-1", "4. …and its state");
    const [consentRow] = await database.select().from(oauthConsents).where(eq(oauthConsents.userId, designerId));
    check(consentRow?.referenceId === org.id && consentRow?.clientId === clientId, "4. the consent is stored for the person AND their business");

    // 5. The code for tokens (PKCE), by the AI app's server.
    const tokens = await form("/oauth2/token", {
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      client_id: clientId,
      code_verifier: verifier,
      resource,
    });
    const access = String(tokens.body.access_token ?? "");
    const refresh = String(tokens.body.refresh_token ?? "");
    check(tokens.status === 200 && !!access && !!refresh, `5. the code buys an access and a refresh token (${tokens.status} ${tokens.body.error ?? ""})`);
    check(!access.includes("."), "5. …an OPAQUE access token (no JWT), so revoking is immediate");
    const [accessRow] = await database.select().from(oauthAccessTokens).where(eq(oauthAccessTokens.userId, designerId));
    check(!!accessRow && accessRow.token !== access, "5. the token is stored hashed, never as sent");
    check(accessRow?.referenceId === org.id, "5. …and names the business");

    // 6. The browser signs out (its session row goes) — the connection stays: offline_access.
    await database.delete(authSessions).where(eq(authSessions.userId, designerId));
    const renewed = await form("/oauth2/token", { grant_type: "refresh_token", refresh_token: refresh, client_id: clientId, resource });
    const refresh2 = String(renewed.body.refresh_token ?? "");
    check(renewed.status === 200 && !!renewed.body.access_token && !!refresh2 && refresh2 !== refresh, `6. after the browser signs out, a refresh still works and rotates (${renewed.status} ${renewed.body.error ?? ""})`);

    // 7. A token given back is dead.
    const revoked = await form("/oauth2/revoke", { token: refresh2, token_type_hint: "refresh_token", client_id: clientId });
    check(revoked.status === 200, `7. the AI app can give its token back (${revoked.status} ${revoked.body.error_description ?? ""})`);
    const afterRevoke = await form("/oauth2/token", { grant_type: "refresh_token", refresh_token: refresh2, client_id: clientId, resource });
    check(afterRevoke.status === 400, "7. …and it no longer refreshes");

    // 7b. Replays, last because each one revokes the whole family it belongs to (a stolen token cannot
    //     be raced with the real app): a rotated refresh token is spent…
    const stale = await form("/oauth2/token", { grant_type: "refresh_token", refresh_token: refresh, client_id: clientId, resource });
    check(stale.status === 400, "7b. a rotated refresh token is spent");
    // …and a code works once (RFC 6749 §4.1.2).
    const reuse = await form("/oauth2/token", { grant_type: "authorization_code", code, redirect_uri: redirectUri, client_id: clientId, code_verifier: verifier, resource });
    check(reuse.status === 400, "7b. a code works once");

    // 8. Crew reaches the approval page too (it says why not); the page's action refuses "yes"
    //    (lib/ai-connections/actions.ts, connectRefusal — check:ai-connections).
    const crew = await signIn(emailOf(crewId), password);
    const crewAsk = await authGet(new Request(`${base()}/oauth2/authorize?${again}`, { headers: { accept: "text/html", cookie: crew, ...fwd() } }));
    check(new URL(crewAsk.headers.get("location") ?? "/", origin).pathname === CONNECT_CONSENT_PAGE, "8. crew is shown the approval page, which refuses them");

    // 8b. …and the page's ACTION refuses them end to end: an { error }, and no consent stored
    //     (PR #50 review). The same for a venue's owner — a venue has no catalog.
    for (const [who, id] of [["crew", crewId], ["a venue owner", hallOwnerId]] as const) {
      actAsUserForScript(id);
      const said = await decideConnection({ oauthQuery, accept: true });
      const stored = await database.select({ id: oauthConsents.id }).from(oauthConsents).where(eq(oauthConsents.userId, id));
      check("error" in said && stored.length === 0, `8b. approving as ${who} is refused by decideConnection, nothing stored`);
    }
    actAsUserForScript(null);

    // 8c. Demoted to crew, a person's connections in that business go in the same transaction
    //     (lib/ai-connections/revoke.ts) — and nobody else's.
    await database.insert(oauthConsents).values({ clientId, userId: secondId, referenceId: org.id, scopes: ["catalog:read"] });
    await database.insert(oauthAccessTokens).values({
      token: `hash-${randomUUID()}`,
      clientId,
      userId: secondId,
      referenceId: org.id,
      scopes: ["catalog:read"],
      expiresAt: new Date(Date.now() + 3600_000),
    });
    actAsUserForScript(ownerId);
    await setMemberRole(secondId, "crew");
    actAsUserForScript(null);
    const [secondConsents, secondTokens, designerConsents] = await Promise.all([
      database.select().from(oauthConsents).where(eq(oauthConsents.userId, secondId)),
      database.select().from(oauthAccessTokens).where(eq(oauthAccessTokens.userId, secondId)),
      database.select().from(oauthConsents).where(and(eq(oauthConsents.userId, designerId), eq(oauthConsents.referenceId, org.id))),
    ]);
    check(secondConsents.length === 0 && secondTokens.length === 0, "8c. demoting a designer to crew ends their AI connections");
    check(designerConsents.length === 1, "8c. …and leaves another person's connection alone");

    // 9. A person deleted takes their connection with them.
    await database.delete(users).where(eq(users.id, designerId));
    const left = await Promise.all([
      database.select().from(oauthConsents).where(eq(oauthConsents.userId, designerId)),
      database.select().from(oauthAccessTokens).where(eq(oauthAccessTokens.userId, designerId)),
      database.select().from(oauthRefreshTokens).where(eq(oauthRefreshTokens.userId, designerId)),
    ]);
    check(left.every((rows) => rows.length === 0), "9. deleting the person deletes their consents and tokens");
  } finally {
    actAsUserForScript(null);
    await database.delete(users).where(eq(users.organizationId, org.id));
    await database.delete(users).where(eq(users.organizationId, hall.id));
    if (clientId) await database.delete(oauthClients).where(eq(oauthClients.clientId, clientId));
    await database.delete(organizations).where(eq(organizations.id, org.id));
    await database.delete(organizations).where(eq(organizations.id, hall.id));
  }

  if (failures) {
    console.error(`\n${failures} check(s) failed`);
    process.exit(1);
  }
  console.log("\nAI connections hold");
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

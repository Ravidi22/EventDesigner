// AI connections (EVE-117): how an AI app (claude.ai, ChatGPT, Gemini…) gets a token to act as one
// person of one business at /api/mcp. Better Auth's oauth-provider plugin does the OAuth; this file is
// the choices we make in it. Spec: docs/superpowers/specs/2026-12-15-ai-connections-mcp-design.md.
//
// THE CHOICES THAT ARE NOT DEFAULTS, and why:
//   - Registration is OPEN (RFC 7591 dynamic client registration, no session): the everyday chat apps
//     register themselves when a person pastes the URL — Gemini asks for hand-typed client
//     credentials without it (DECIDE-1). A registered client can do nothing until a PERSON signs in
//     and approves it on /connect/consent; the rate limit on /oauth2/register stays.
//   - Opaque access tokens (no JWT plugin): /api/mcp looks every token up, so "נתק" takes effect at
//     once instead of when a signed token runs out, and there is no signing-key table to keep.
//   - Only the authorization-code + refresh grants. No client_credentials: a token always names a
//     person, because the actor IS that person (DECIDE-9).
//   - `offline_access` is offered and asked for by default: without it the grant ends with the
//     browser session that approved it (the plugin binds such tokens to it), and the connection
//     would die when the person signs out of Eve in the browser.
//   - The consent's reference is the BUSINESS: consentReferenceId returns the person's own
//     organisation, so every token carries it (`referenceId`) and /api/mcp rebuilds the actor from
//     user + business — refusing when the person has since left it.
//   - Login is OUR /login (two-step included), reached through /connect: the plugin sends a signed-out
//     person to `loginPage` with its signed query; the proxy sends /connect on to /login?next=…, and
//     once signed in /connect re-runs the authorization (app/connect/page.tsx).
import type { oauthProvider } from "@better-auth/oauth-provider";
import { onWorkers } from "@/lib/platform/workers";

/** The scopes an AI connection may hold: the catalog (round 1), and the studio's events, drawings,
 *  venues and quote drafts (round 2, spec 2026-12-19 D1 — studios only, lib/mcp/tools.ts STUDIO_ONLY).
 *  A scope arrives with the tools that use it (PR #92 review): events:write came with stage 3's write
 *  tools, so no deploy showed an approval for what the connection could not yet do.
 *  The guest list has its own pair (EVE-213): names, meals and notes of people who never signed up are
 *  not something an approval of "events" gave. ⚠ An app keeps the scopes it REGISTERED with
 *  (oauth_clients.scopes), so one from before them is refused when it asks (`invalid_scope`): it goes on
 *  with what it has, and gets these only removed and added again. */
export const AI_SCOPES = ["catalog:read", "catalog:write", "events:read", "events:write", "guests:read", "guests:write"] as const;
export type AiScope = (typeof AI_SCOPES)[number];

/** Every scope the server knows: the catalog's, plus offline_access for the refresh token. */
export const OAUTH_SCOPES = [...AI_SCOPES, "offline_access"] as const;

/** Where the MCP endpoint answers (step 3); the one protected resource tokens are issued for. */
export const MCP_PATH = "/api/mcp";
export const mcpResource = (origin: string) => `${origin}${MCP_PATH}`;

/** The claim the business rides on in a validated token (customAccessTokenClaims below). Namespaced,
 *  as the plugin asks of a custom claim, and read only by lib/auth/mcp-token.ts. */
export const BUSINESS_CLAIM = "https://eve.app/organization";

/** The pages the plugin sends a browser to. */
export const CONNECT_LOGIN_PAGE = "/connect";
export const CONNECT_CONSENT_PAGE = "/connect/consent";

/** Token lifetimes: an hour, and a refresh token of 30 days rotated on every use. */
const ACCESS_TOKEN_SECONDS = 60 * 60;
const REFRESH_TOKEN_SECONDS = 30 * 24 * 60 * 60;

type OAuthProviderOptions = Parameters<typeof oauthProvider>[0];

/** The plugin's options, for the origin the app answers on. */
export function oauthProviderOptions(origin: string): OAuthProviderOptions {
  const resource = mcpResource(origin);
  return {
    scopes: [...OAUTH_SCOPES],
    loginPage: CONNECT_LOGIN_PAGE,
    consentPage: CONNECT_CONSENT_PAGE,
    grantTypes: ["authorization_code", "refresh_token"],
    disableJwtPlugin: true,
    storeTokens: "hashed",
    accessTokenExpiresIn: ACCESS_TOKEN_SECONDS,
    refreshTokenExpiresIn: REFRESH_TOKEN_SECONDS,

    allowDynamicClientRegistration: true,
    allowUnauthenticatedClientRegistration: true,
    clientRegistrationDefaultScopes: [...OAUTH_SCOPES],
    clientRegistrationAllowedScopes: [...OAUTH_SCOPES],
    clientRegistrationRequirePKCE: true,
    // A client that does not say what it is and returns to http://localhost or 127.0.0.1 is a NATIVE
    // app (Claude Code, Cursor) — the default ("web") refused it (seen with the MCP SDK's own client).
    // Web clients keep https-only return addresses.
    clientRegistrationDefaultApplicationType: "infer",

    resources: [{ identifier: resource, name: "Eve", allowedScopes: [...OAUTH_SCOPES] }],
    // "merge", not the default "insertOnly": the row is seeded once per database, and insertOnly
    // never touches it again — round 2's event scopes were dropped from every token issued for
    // /api/mcp (the grant is the requested scopes ∩ the stored row's allowedScopes) until the row
    // was updated by hand. merge rewrites only what this entry names, on each start.
    resourceSeedMode: "merge",
    // On Cloudflare Workers auth() is built for every request (lib/auth/auth.ts), and "each start" would
    // be a read and a write of this row each time: there it is once per process instead (EVE-101).
    resourceSeedScope: onWorkers() ? "process" : "adapter",
    clientRegistrationDefaultResources: [resource],
    clientRegistrationAllowedResources: [resource],

    // No page to show: a person belongs to exactly one business, so nothing is chosen after login.
    // The hook exists for consentReferenceId — the business every consent and token is tied to.
    // The business on every validated token: the consent's reference, which postLogin below sets.
    customAccessTokenClaims: ({ referenceId }) => (referenceId ? { [BUSINESS_CLAIM]: referenceId } : {}),

    postLogin: {
      page: CONNECT_CONSENT_PAGE,
      shouldRedirect: () => false,
      consentReferenceId: ({ user }) => {
        const org = (user as { organizationId?: unknown }).organizationId;
        return typeof org === "string" && org ? org : undefined;
      },
    },
  };
}

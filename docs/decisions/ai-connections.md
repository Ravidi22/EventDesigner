# AI connections — decisions in full

The long form of `.claude/rules/ai-connections.md`. Each entry has the same bold title as its rule.

## **The OAuth server is Better Auth's `@better-auth/oauth-provider`, configured in lib/auth/oauth.ts (2026-12-15, EVE-117 step 2).**

**Why the plugin.** It is the OAuth half of the auth library we already run (ADR-10): same users, same sessions, same rate-limit table, same `callAuth` seam. Writing an authorization server by hand is how PKCE, code replay and refresh rotation get done wrong. It needs better-auth ^1.7.30, which is why step 1 (PR #49) upgraded first.

**Why open registration.** The everyday chat apps — claude.ai, ChatGPT, Gemini — register themselves (RFC 7591) when a person pastes the MCP address. Without it, Gemini asks the person for a client id and secret, which no studio owner has. A registered client holds nothing: it is a name, its return addresses and a client id. It can do nothing until a signed-in person approves it on `/connect/consent`. `/oauth2/register` keeps the plugin's rate limit (5 a minute).

**Why opaque tokens and no JWT plugin.** /api/mcp is in the same process and looks every token up in the database. "נתק" then takes effect on the very next call, instead of when a signed token runs out an hour later. There is also no signing-key table to rotate or back up. ID tokens are not offered (no `openid` scope), so the plugin's HS256-with-client-secret fallback never applies.

**Why `offline_access`.** The plugin binds a grant WITHOUT `offline_access` to the browser session that approved it. Its tokens stop when that session ends (`isSessionBoundRefreshToken`, and the access-token check reads the session too). A designer who signs out of Eve on their laptop would silently disconnect their AI. With `offline_access`, the refresh token outlives the session and only loses its `sid`. The scope is in `clientRegistrationDefaultScopes` and in the resource metadata's `scopes_supported`, so the apps ask for it. **Watch at beta:** an app that asks for a narrower scope list without it will get a connection that ends with the browser session.

**The tables** are the plugin's schema mapped in `lib/db/schema.ts`, uuid ids except `oauth_client_assertions` (the plugin writes a digest there). Tokens and consents cascade with the person. Clients, resources and assertions are nobody's (`lib/account/tables.ts`). One foreign key is named by hand: the generated name was 64 characters, and Postgres silently truncates to 63, which would desynchronise the snapshot.

## **A browser reaches only four OAuth endpoints (lib/auth/public-routes.ts `OAUTH_ENDPOINTS`):**

The plugin serves about thirty endpoints under /api/auth: client CRUD, consent CRUD, introspection, resources admin, end-session and more. The public route is an allow-list (PR #4/#5), so each opening is a decision:
- **GET `/oauth2/authorize`:** the AI app sends the person's browser there.
- **POST `/oauth2/register`, `/oauth2/token`, `/oauth2/revoke`:** the AI app's own server calls them. Each checks its own credentials (PKCE verifier, client id, code).

`/oauth2/consent` and `/oauth2/continue` would work from a browser with a session cookie. But the app's rules for who may approve (`connectRefusal`) live in the server action, so they go in-process through `callAuth`, exactly like sign-in.

## **Sign-in is OUR /login, two-step included.**

The plugin can resume an authorization when a sign-in request carries `oauth_query` (a before/after hook on any endpoint that sets a session cookie). Our sign-in is a server action with two-step and Turnstile in front of it, and the session is only set at `/login/code`. Threading `oauth_query` through all of that would touch every sign-in path. Instead, `loginPage` is `/connect`, an invisible page:
- **Signed out:** proxy.ts already sends any guarded page to `/login?next=<path+query>`.
- **Signed in:** /connect re-issues the original authorization (minus `sig`, `exp`, `ba_*`). `/oauth2/authorize` re-validates the client and its return address and signs afresh, so /connect trusts nothing a direct visit could not send.

## **The consent is tied to the BUSINESS:**

`users.organization_id` is a single column, so a person belongs to one business, and the spec's "a person in several businesses picks one" does not arise. `postLogin` exists only to carry `consentReferenceId`. Its `shouldRedirect` is always false, so no page is shown. The plugin stamps the business on the consent and on every token (`reference_id`). Step 3's actor seam rebuilds `{ user, business }` from the token and refuses when the person has since left the business, or the business has closed.

Refusals (client accounts, crew whose role has no `catalog`, a closed business) are shown on the approval page with only ביטול. ביטול still calls the consent endpoint with `accept: false`, so the AI app hears `access_denied` and does not hang.

## **Replays revoke the family:**

Found while writing `db:verify:ai-connections`: reusing a spent authorization code revokes the tokens it bought, and reusing a rotated refresh token revokes its whole family. This is RFC 6749 §4.1.2 and the OAuth 2.1 refresh-rotation advice, and the plugin's default. The script therefore tests replays LAST. A consequence for the apps: an app that retries a refresh after a network error, with the old token, loses the connection and must reconnect. If the beta shows that happening, `refreshTokenReuseInterval` (a few seconds) is the knob.

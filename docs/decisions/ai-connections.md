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
- **A cookie whose session is gone, or a session older than a day (PR #50 review):** the proxy lets a cookie-carrying browser past, and it bounces a cookie-carrying `/login` to `/dashboard`, which loses the AI app's request. So /connect, the approval page and its action send such a person to `/login?expired=1&next=/connect?<the unsigned request>` (`reconnectLogin`, lib/ai-connections/login.ts): `expired` makes the proxy drop the cookie and show the form, and the way back is /connect, never the signed approval query, whose signature runs out.
- **Approving needs a sign-in under a day old (PR #49/#50 review).** A connection is a 30-day rotating refresh token that can rewrite prices and costs, so granting one weakens the account like turning two-step off or moving the address. The approval page and `decideConnection` both check `sessionIsFresh`; a stale session signs in again (two-step included) on the way above. An approval already stored is not re-asked: the plugin skips the page for scopes already granted.

## **The consent is tied to the BUSINESS:**

`users.organization_id` is a single column, so a person belongs to one business, and the spec's "a person in several businesses picks one" does not arise. `postLogin` exists only to carry `consentReferenceId`. Its `shouldRedirect` is always false, so no page is shown. The plugin stamps the business on the consent and on every token (`reference_id`). Step 3's actor seam rebuilds `{ user, business }` from the token and refuses when the person has since left the business, or the business has closed.

Refusals (client accounts, a business that is not a studio or supplier — a venue has no catalog, crew whose role has no `catalog`, a closed business) are shown on the approval page with only ביטול. `connectRefusal` is asked again on EVERY /api/mcp call (step 3), so a stored consent cannot outlive the right to it: a person demoted, moved or closed since is refused there. Tidy half: `setMemberRole` to a role without the catalog deletes that person's consents and tokens for the business in the same transaction (`dropAiConnections`, lib/ai-connections/revoke.ts); removing a person deletes their `users` row and every `oauth_*` row cascades. A closed business keeps its connections (reopening restores them); /api/mcp refuses them meanwhile.

**The return address on the page (`returnTarget`).** A web client may only register https return addresses, but the plugin lets a "native" client register http on the exact loopback hosts and private-use schemes such as `com.example.app:/cb`, which have no host. A website is shown by its host; anything else is shown in full in the warning ink, with a line to approve only if the connection began in an app on this computer. The line never disappears. ביטול still calls the consent endpoint with `accept: false`, so the AI app hears `access_denied` and does not hang.

## **Open, for later steps (PR #50 review)**

- **Clients nobody approved pile up.** Registration is open and rate-limited per IP, so `oauth_clients` grows. Step 6 adds a nightly cleanup of clients with no consent and no token older than N days. Their `name`/`uri`/`icon` are chosen by anyone: render them escaped only, never in an audit summary unescaped (step 4).
- **Each origin seeds its own `oauth_resources` row** (`mcpResource(origin)`): a Vercel preview on the develop database adds one row for its origin. Kept: a token is for the origin that issued it, and the rows are tiny.
- **Migration 0036 before the code.** The plugin seeds `oauth_resources` when auth starts, so a missing table breaks every sign-in, not only AI connections — the same class of failure as any `users` column. The guard is the deploy order (Ravid runs `db:migrate:prod` before the merge), stated in the PR and the rule.

## **Replays revoke the family:**

Found while writing `db:verify:ai-connections`: reusing a spent authorization code revokes the tokens it bought, and reusing a rotated refresh token revokes its whole family. This is RFC 6749 §4.1.2 and the OAuth 2.1 refresh-rotation advice, and the plugin's default. The script therefore tests replays LAST. A consequence for the apps: an app that retries a refresh after a network error, with the old token, loses the connection and must reconnect. If the beta shows that happening, `refreshTokenReuseInterval` (a few seconds) is the knob.

## **`/api/mcp` is the ONLY place an AI token is honoured, and it runs each call AS the token's person (2026-12-15, EVE-117 step 3).**

**Why the seam sits under `currentSession()`, not `currentActor()`.** The plan said `currentActor()`. But many actions and guards call `currentSession()` directly, and a tool that reached one of them would have found no session (an AI has no cookie). The script seam (`actAsUserForScript`) already reads a person from their row in `currentSession()`, so the connection uses the same path. Everything built on top (currentActor, currentOrg, closedMember, the closed-business lock, the role checks) is then the person's own, with no line changed. Two extra rules apply to a connection:
- a person whose `organization_id` is no longer the token's business gets no session, so the business is the one they approved for, never one they moved to;
- `sessionStartedAt()` is null, so nothing that asks for a fresh sign-in ever runs for an AI.

**Why AsyncLocalStorage.** A module variable (the scripts' way) is shared by every request a server instance handles at once. AsyncLocalStorage belongs to the async chain that `run()` started, so it ends with the request. `check:mcp-tools` fails if anything but the route imports or calls `runAsAiConnection`.

**Why the token check is a server-only Better Auth endpoint.** `getOAuthProviderApi(ctx, opts).requireActiveAccessToken` is the provider's own check: hashed lookup, expiry, a revoked token, a disabled client, the resource. It needs an endpoint context. A plugin endpoint marked `SERVER_ONLY` gets one, and better-call's router never mounts it, so it is callable only as `auth().api.checkMcpToken`. The plugin is handed the same options object as the provider. The business is not in the provider's payload, so `customAccessTokenClaims` stamps it from the consent's `referenceId` under a namespaced claim.

**Found with the official MCP SDK client** (discovery → registration → sign-in in Chrome → tools):
- **It asked for exactly the scopes in the 401's `scope` hint.** That hint lacked `offline_access`, so no refresh token was issued: the connection would have died with the browser session. The hint now lists all three scopes, and `db:verify:ai-connections` asserts it.
- **A `http://localhost` callback was refused as a "web" client.** `clientRegistrationDefaultApplicationType: "infer"` treats a loopback-only client as native (the plugin's docs name Cursor and Claude Code). An `http://` address anywhere else is still refused.

## **What /api/mcp refuses at the door (PR #52 review)**

- **The audience is required.** A token must name `<origin>/api/mcp` among its resources (RFC 8707; the MCP authorization spec says the resource server MUST check it). One naming none is refused: every client is registered with /api/mcp as its default resource, so a real connection always names it, and a future token for any other resource cannot be replayed here.
- **A malformed token is a 401, never a 500.** `checkMcpToken`'s body schema refuses a token over 4096 characters by THROWING, and a database error throws too. The route caps the length in `bearerOf` and turns any throw of the check into `invalid_token`.
- **A password reset ends every AI connection of the person** (`onPasswordReset` → `dropEveryAiConnection`, lib/ai-connections/revoke.ts). A refresh token outlives browser sessions by design (`offline_access`), so without it an app an intruder connected would keep its 30-day token after the owner took the account back. Turning two-step on does not touch them (it is not a sign of compromise); "נתק" per connection is Settings › חיבורי AI (step 6).
- **Rollout.** Once #50 and #52 are on master, any studio or supplier person who knows the address can connect, to their own catalog only. The per-business beta switch is step 6; until then the gate is that nothing links to it. If a hard gate is wanted before step 6, an env flag at the top of `POST` and in `connectRefusal` is the place.

## **The tools are a fixed registry over the app's own lib/ functions (lib/mcp/tools.ts, `TOOL_SCOPES`).**

A tool WRITES only through what the app's screens call, inside the person's session, so every tenant and role rule holds. It READS through lib/mcp/catalog-read.ts (`readLiveProducts`, PR #52 review): the business is `currentActor()`'s, archived rows and the category are filtered in SQL, and it is a pure read. `fetchProducts` was the first choice, but it loads every row and variant of the business per call, and the first time a studio's catalog is read it ADOPTS the old table designs (`adoptTableDesigns`, a write): an AI "read" must not be the thing that runs a one-time migration. The catalog screen still runs it. The registry is code, not data: a request cannot add or rename a tool, and a token sees only the tools its scopes allow. Sizes go out in centimetres because that is what a designer types and reads everywhere in Eve. An AI that said "92" while the drawer said "92 ס״מ" stays in one unit with the person. The cost price is gated by `ROLE_CAPABILITIES.money`, not by "only owners and designers can connect": the two happen to agree today, but the rule should not depend on that.

## **Dynamic registration infers native apps (`clientRegistrationDefaultApplicationType: "infer"`).**

The plugin's default `application_type` for a client that names none is "web", and a web client may return only to `https://`. Claude Code, Cursor and other desktop tools listen on `http://localhost:<port>` or `http://127.0.0.1:<port>`, and the official MCP SDK client registers without naming a type. With the default, every one of them was refused with "web clients require https". With "infer", a client whose every return address is a loopback one counts as native, which is what RFC 8252 §7.3 says a native app uses. A plain-`http://` address anywhere else is still refused. `db:verify:ai-connections` registers both kinds and expects 201 and 400. The everyday chat apps (claude.ai, ChatGPT, Gemini) return to their own https addresses and are not affected.

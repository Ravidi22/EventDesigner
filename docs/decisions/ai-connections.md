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

## **`/api/mcp` is the ONLY place an AI token is honoured, and it runs each call AS the token's person (2026-12-15, EVE-117 step 3).**

**Why the seam sits under `currentSession()`, not `currentActor()`.** The plan said `currentActor()`. But many actions and guards call `currentSession()` directly, and a tool that reached one of them would have found no session (an AI has no cookie). The script seam (`actAsUserForScript`) already reads a person from their row in `currentSession()`, so the connection uses the same path. Everything built on top (currentActor, currentOrg, closedMember, the closed-business lock, the role checks) is then the person's own, with no line changed. Two extra rules apply to a connection:
- a person whose `organization_id` is no longer the token's business gets no session, so the business is the one they approved for, never one they moved to;
- `sessionStartedAt()` is null, so nothing that asks for a fresh sign-in ever runs for an AI.

**Why AsyncLocalStorage.** A module variable (the scripts' way) is shared by every request a server instance handles at once. AsyncLocalStorage belongs to the async chain that `run()` started, so it ends with the request. `check:mcp-tools` fails if anything but the route imports or calls `runAsAiConnection`.

**Why the token check is a server-only Better Auth endpoint.** `getOAuthProviderApi(ctx, opts).requireActiveAccessToken` is the provider's own check: hashed lookup, expiry, a revoked token, a disabled client, the resource. It needs an endpoint context. A plugin endpoint marked `SERVER_ONLY` gets one, and better-call's router never mounts it, so it is callable only as `auth().api.checkMcpToken`. The plugin is handed the same options object as the provider. The business is not in the provider's payload, so `customAccessTokenClaims` stamps it from the consent's `referenceId` under a namespaced claim.

**Found with the official MCP SDK client** (discovery → registration → sign-in in Chrome → tools):
- **It asked for exactly the scopes in the 401's `scope` hint.** That hint lacked `offline_access`, so no refresh token was issued: the connection would have died with the browser session. The hint now lists all three scopes, and `db:verify:ai-connections` asserts it.
- **A `http://localhost` callback was refused as a "web" client.** `clientRegistrationDefaultApplicationType: "infer"` treats a loopback-only client as native (the plugin's docs name Cursor and Claude Code). An `http://` address anywhere else is still refused.

## **The tools are a fixed registry over the app's own lib/ functions (lib/mcp/tools.ts, `TOOL_SCOPES`).**

A tool never writes SQL. It calls what the app's screens call (`fetchProducts`), inside the person's session, so every tenant and role rule holds. The registry is code, not data: a request cannot add or rename a tool, and a token sees only the tools its scopes allow. Sizes go out in centimetres because that is what a designer types and reads everywhere in Eve. An AI that said "92" while the drawer said "92 ס״מ" stays in one unit with the person. The cost price is gated by `ROLE_CAPABILITIES.money`, not by "only owners and designers can connect": the two happen to agree today, but the rule should not depend on that.

## **Dynamic registration infers native apps (`clientRegistrationDefaultApplicationType: "infer"`).**

The plugin's default `application_type` for a client that names none is "web", and a web client may return only to `https://`. Claude Code, Cursor and other desktop tools listen on `http://localhost:<port>` or `http://127.0.0.1:<port>`, and the official MCP SDK client registers without naming a type. With the default, every one of them was refused with "web clients require https". With "infer", a client whose every return address is a loopback one counts as native, which is what RFC 8252 §7.3 says a native app uses. A plain-`http://` address anywhere else is still refused. `db:verify:ai-connections` registers both kinds and expects 201 and 400. The everyday chat apps (claude.ai, ChatGPT, Gemini) return to their own https addresses and are not affected.

## **The AI writes through the app's own write, with its audit row in the same transaction (lib/catalog/product-write.ts, 2026-12-15, EVE-117 step 4).**

The plan said the write tools "wrap `importProducts` and `saveProduct`". They do, but those two are `"use server"` exports, and each runs its own transaction. The audit log's rule (lib/audit/write.ts) is that a change which cannot be recorded is not made, so the audit row has to be inside that transaction. A parameter added to a server action would be a parameter a browser could send. So their bodies moved, unchanged, into a plain module: `writeProduct` and `writeNewProducts`, each with an optional `afterWrite(tx)`. The actions call them without one. The module still reads `currentOrg()`/`currentActor()` itself, so no caller can point it at another business. `db:verify:isolation` (215 actions, 0 leaks) ran after the move.

**One audit row per tool call, not per product.** A price list of 80 rows would otherwise bury the owner's log. The row names the app (as it registered itself, cut to 60 characters) and carries the product ids in `details`. No product carries a "made by AI" mark (DECIDE-5); the log is where that lives.

**`ai.connected` is written after the consent, outside Better Auth's transaction.** This is the password-change pattern. `/oauth2/consent` commits in Better Auth's own transaction, which ours cannot join. If the row then fails, `decideConnection` throws before it returns the redirect, so the app never receives the code. Outcome: no row, no working connection. `db:verify:ai-connections` calls `recordConnected` directly, because the action needs a request's headers (`callAuth`).

## **What an AI may write is a fixed shape, in the person's units (lib/mcp/product-input.ts, `PRODUCT_FIELDS`/`CHANGE_FIELDS` in tools.ts).**

**Why a shape of our own, not `Product`.** `Product` is the plan's and the 3D room's model. It carries the look (`appearance`), the plane, composites, flower lines, ids and visibility, and an AI that set any of them could draw nonsense, point at another studio's row (QA PR-13) or publish. The AI is given what a person fills in the drawer, in the drawer's units: centimetres, ₪, a supplier by its name (it has no way to learn ids). zod drops every key it does not know, which is how a stray `id` or `visibility: "public"` is ignored; the verify sends both.

**New rows look like the drawer's blank product** (`blankProduct` in product-drawer.tsx): the category's layer, stock kind, price unit and default height; the shape the sizes measure (a diameter makes a circle); nothing written inside it; a backdrop as a front panel 2 cm thick. The checks a row must pass are the drawer's: a height where the category asks one, a diameter for a round shape, width and depth for a box (none for a stretch category), then the app's own `productProblem`.

**Edits never take anything away (DECIDE-4).**
- Shades are matched by name. A named shade keeps its id, because placements point at shade ids; a deleted and re-created shade would leave every plan pointing at nothing. A shade the AI does not mention stays.
- A row drawn in the shape editor (an outline, a front panel, a crescent) keeps its sizes. The drawer rescales an outline with its sizes, and the AI cannot see the drawing to judge whether the result is right.
- An archived row, a composite, and a built-in's category are changed in Eve only.

**Categories.** Composites (built from other rows) and aisles (lined with a chosen piece) are made in Eve's editor (`EDITOR_ONLY_CATEGORIES`). An arrangement's stem count is the sum of its flower lines, and those lines are out of round 1, so the AI cannot type the count. A category can be named by part of its label when exactly one label has that part: an AI says "אגרטלים", and the label is "אגרטלים וכלים".

## **One connection: 60 calls a minute, 10 `create_products` (lib/mcp/rate-limit.ts).**

**Per connection, not per token.** An access token lives an hour and is replaced on every refresh, so a per-token count would reset whenever the app refreshed.

**Why Better Auth's table.** Vercel runs many instances, so a count kept in memory would be per instance. `auth_rate_limits` is already shared and already registered as nobody's (lib/account/tables.ts), and our `mcp:` keys never meet Better Auth's `<ip><path>` ones.

**A digest in the key.** The rows outlive an erased account, so a key holds a SHA-256 digest of person and app, never a person's id.

**The window.** It is fixed: one atomic upsert either starts a new window or adds one to the current. Here `last_request` holds the window's start.

**The numbers.**
- 60 calls a minute is far above what a chat produces: one message is a handful of calls.
- 10 `create_products` calls of up to 100 rows each is 1,000 products a minute, enough for any price list.
- A refused call still counts, so a model retrying wrongly in a loop is stopped too.

## **A photo by its address is the ONE server-side fetch of a URL a caller chose, and it never reaches inside our network (lib/files/remote-image.ts, 2026-12-15, EVE-117 step 5).**

**The threat.** `attach_photo` makes Eve's server request an address an AI chose, and the AI can be prompt-injected by any page it read. Without a guard, the address could be:
- `http://169.254.169.254/` (cloud metadata and credentials);
- a database or admin panel on a private address;
- `localhost`;
- a name that resolves to any of those.

Each rule below closes one of those doors, and `check:remote-image` asserts each one without touching the network.

**Why the check is inside the socket's lookup, not before the request.** "Resolve, check, then fetch" resolves twice, and a hostile DNS server answers the first with a public address and the second with `127.0.0.1` (DNS rebinding). Node's `https.request` takes a `lookup` option, which the socket itself calls. The guard sits there, so the address it approved is the address connected to, and there is no second question to answer differently. This also covers Happy Eyeballs: with `autoSelectFamily` the socket asks for every address, and the guard refuses the whole name if ANY answer is not public. A review asked for undici's `connect.lookup`. The global `fetch` takes a dispatcher only from a separately installed undici, whose version must match Node's, so `node:https` gives the same guarantee with no new dependency.

**Why IP literals are refused even when public.** Node skips the lookup for an address written as a number, so the guard would never run. The WHATWG parser already turns `0x7f.1`, `127.1` and `2130706433` into `127.0.0.1`, and those are refused too. No real image host is addressed by number.

**Our own Agent.** From Node 24, the global agent may honour `HTTP(S)_PROXY` (NODE_USE_ENV_PROXY). A proxy resolves the target itself, past the guard. A fresh `https.Agent` has no proxy.

**Redirects by hand.** At most three, and each `Location` passes `checkImageUrl` again (`nextHop`). A redirect to `http://`, to a literal or to `localhost` is refused there; one to a name that resolves privately is refused at its connect.

**A deadline that holds the process open.** `AbortSignal.timeout`'s timer does not keep Node alive. In the check, a lookup that never answered let the process simply end, with exit code 0: a silent pass. In a server it could leave a download waiting on nothing. The deadline is now our own timer, cleared in `finally`, and the check fails if it ends before its last line.

**Judged by bytes, then drawn again.**
- The Content-Type header is the far server's claim; an HTML page or an SVG (a script on our origin) can be served as `image/jpeg`. The first bytes decide, and only JPEG, PNG, WebP and AVIF pass.
- sharp's prebuilt libvips also decodes SVG, TIFF, GIF, PDF and more, so the format the decoder reports is checked again before anything is drawn.
- Each picture is re-encoded. No byte of the original reaches storage, which also removes polyglot payloads.
- Metadata goes with the redraw: GPS, the camera, the owner's name.
- The input is capped at 60 MP (a decompression bomb is refused from its header, before pixels are allocated) and the output at `LONG_SIDE.product`, the same rules as a browser upload (lib/files/shrink-rules.ts).

**Stored like the business's own upload.**
- `buildKey` mints the key under the person's business.
- `writePhoto` keeps the URL (refusing one `ownedFileUrl` does not recognise) and deletes the photo it replaced.
- A failed write takes the new file back (`removeStored`).
- The product (and shade) is checked to be this business's BEFORE anything is downloaded.

**Logs and the audit.** A failure logs its error code, never the address, because a signed CDN link carries a token in its query. The audit row keeps where the photo came from as origin and path only.

**Found by testing with the real MCP client on a dev server.** All of these behaved correctly:
- a JPEG behind a redirect (picsum.photos → fastly.picsum.photos);
- a PNG with transparency;
- `127.0.0.1.nip.io`, a public name that resolves to loopback, refused at connect;
- an HTML page, refused by its bytes;
- a 404.

**The review round (an independent security review of the step before it shipped).** Each finding is now held by a check:
- **Memory.** 60 MP is not a memory limit. A 16-bit RGBA PNG of 36 MP decodes to 288 MB; an AVIF, an interlaced PNG or a progressive JPEG is held whole with the decoder's working copy beside it; twenty requests at once could each do that. Now:
  - `tooHeavy` budgets what the decode will hold, from the header: pixels × channels × bytes per sample ≤ 256 MB, and ≤ 24 MP for the formats held whole.
  - One redraw runs at a time in the process (`oneAtATime`); four may wait, and the rest are told "busy".
  - sharp's own `.timeout` (15 s).
  - Process-wide sharp settings (`sharp.concurrency`, `sharp.cache`) are deliberately left alone: `next/image` uses the same sharp.
- **The stale row.** `attachPhoto` read the product, downloaded for up to 10 s, then wrote the WHOLE row back with `writeProduct`, so a price the person changed in Eve during the download was overwritten with the old one. `writePhoto` (lib/catalog/product-write.ts) writes only the photo column, under `SELECT … FOR UPDATE` on the row (and the shade), refuses a row archived meanwhile, and deletes the replaced file — a shade's too. `db:verify:ai-connections` changes the price and the name inside the download and checks that both survive.
- **The threadpool.** `dns.lookup` is getaddrinfo on one of libuv's four threadpool threads (shared with file and crypto work) for as long as the name server takes. A name whose server never answers held a thread past our deadline. `dnsResolver` asks c-ares (`dns.promises.Resolver`, 3 s × 2 tries) for A and AAAA, and `cancel()`s at the deadline. c-ares reads no hosts file either.
- **The R2 PUT** had no deadline: it now has 30 s (`AbortSignal.timeout` is fine there — the request itself keeps the process alive).
- **`readCapped`** cut the socket and THEN answered "too big"; the cut's error could win and read as "unreachable". It now settles first, and the check proves it on a real local socket (declared length, and a chunked body that grows past the cap).
- **An oracle.** "Internal address" for a name that resolved privately told a caller which names point inside a network. It is now the same "could not reach it" as any unreachable host, with `reason: "blocked"` kept for tests and logs. Refusing an IP literal or `localhost` still says why: those are written in the address itself.
- **Trailing dots.** `localhost..` passed the single-dot strip. Every trailing dot is now stripped, and a name with an empty label is refused.
- **Limits.** Registration is open (one person may approve many apps), so the per-connection 20/min is joined by 30/min per person and 60/min per business.

The redirect once answered "unreachable" on a freshly started server. Six repeated runs then all succeeded in under a second each, so it was treated as transient, and the warning now logs the error code so the next one can be read.

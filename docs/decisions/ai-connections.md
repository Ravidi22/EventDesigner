# AI connections — decisions in full

The long form of `.claude/rules/ai-connections.md`. Each entry has the same bold title as its rule. Spec: docs/superpowers/specs/2026-12-15-ai-connections-mcp-design.md.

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

## **The AI writes through the app's own write, with its audit row in the same transaction (lib/catalog/product-write.ts, 2026-12-15, EVE-117 step 4).**

The plan said the write tools "wrap `importProducts` and `saveProduct`". They do, but those two are `"use server"` exports, and each runs its own transaction. The audit log's rule (lib/audit/write.ts) is that a change which cannot be recorded is not made, so the audit row has to be inside that transaction. A parameter added to a server action would be a parameter a browser could send. So their bodies moved, unchanged, into a plain module: `writeProduct` and `writeNewProducts`, each with an optional `afterWrite(tx)`. The actions call them without one. The module still reads `currentOrg()`/`currentActor()` itself, so no caller can point it at another business. `db:verify:isolation` (215 actions, 0 leaks) ran after the move.

**One audit row per tool call, not per product.** A price list of 80 rows would otherwise bury the owner's log. The row names the app (as it registered itself, cut to 60 characters) and carries the product ids in `details`. No product carries a "made by AI" mark (DECIDE-5); the log is where that lives.

**`ai.connected` is written BEFORE the consent, outside Better Auth's transaction (PR #53 review).** `/oauth2/consent` commits in Better Auth's own transaction, which ours cannot join. The first version wrote the row after it, as the password change does, reasoning that a failed row throws before the app receives the code. That does not hold here: once a consent is stored, the next `/oauth2/authorize` for the same app and scopes skips the approval page and hands out a code, so a failed row would have left a working connection with no row. So the row is written first, the `beforePersonErased` pattern: a row that cannot be written throws before anything is stored (no row, no connection), and the other failure, the row written and the consent then not stored, leaves a line for an approval that did not take, the safe direction. `db:verify:ai-connections` 12d refuses audit inserts at the database and proves `decideConnection` fails on the audit row itself (not on `callAuth`) with no consent stored; the success path needs a request's headers, so the verify calls `recordConnected` directly for the row's wording.

**The audit row cannot be faked from outside (PR #53 review).** An app's name is chosen by anyone (registration is open) and a product name may be written by an AI steered by a page it read. Both go into a summary only through `auditText` (lib/audit/render.ts), which breaks up `{{`, so neither can become a `{{p:<id>}}` token that renders someone's name. The AI rows have their own chip in יומן פעולות, **חיבורי AI** (`AuditGroup` `ai`), not חשבון. An edit that changes the price, its unit or the cost records them as they were and as they are (`details.money`), so an owner can see and undo a steered change.

**An edit is optimistic (PR #49/#53 review).** `update_product` reads one row (`readProduct`, lib/mcp/catalog-read.ts — the actor's business, not the whole catalog) and writes it whole, replacing its shades. A person saving the same product in the drawer between that read and the write would have been silently undone. `writeProduct` takes `unchangedSince` (the row's `updatedAt` as read, compared to the millisecond): a row saved since updates nothing, and the AI is told in Hebrew to read it again (`PRODUCT_CHANGED_REFUSAL`). The drawer does not pass it: a person's save wins. An edit whose changes are all empty (`{}`, `[]`) is no edit: refused, no audit line (`meaningfulChanges`).

## **What an AI may write is a fixed shape, in the person's units (lib/mcp/product-input.ts, `PRODUCT_FIELDS`/`CHANGE_FIELDS` in tools.ts).**

**Why a shape of our own, not `Product`.** `Product` is the plan's and the 3D room's model. It carries the look (`appearance`), the plane, composites, flower lines, ids and visibility, and an AI that set any of them could draw nonsense, point at another studio's row (QA PR-13) or publish. The AI is given what a person fills in the drawer, in the drawer's units: centimetres, ₪, a supplier by its name (it has no way to learn ids). zod drops every key it does not know, which is how a stray `id` or `visibility: "public"` is ignored; the verify sends both.

**New rows look like the drawer's blank product** (`blankProduct` in product-drawer.tsx): the category's layer, stock kind, price unit and default height; the shape the sizes measure (a diameter makes a circle); nothing written inside it; a backdrop as a front panel 2 cm thick. The checks a row must pass are the drawer's: a height where the category asks one, a diameter for a round shape, width and depth for a box (none for a stretch category), then the app's own `productProblem`.

**Edits never take anything away (DECIDE-4).**
- Shades are matched by name. A named shade keeps its id, because placements point at shade ids; a deleted and re-created shade would leave every plan pointing at nothing. A shade the AI does not mention stays.
- A row drawn in the shape editor (an outline, a front panel, a crescent) keeps its sizes. The drawer rescales an outline with its sizes, and the AI cannot see the drawing to judge whether the result is right.
- An archived row, a composite, and a built-in's category are changed in Eve only.

**Categories.** Composites (built from other rows) and aisles (lined with a chosen piece) are made in Eve's editor (`EDITOR_ONLY_CATEGORIES`). An arrangement's stem count is the sum of its flower lines, and those lines are out of round 1, so the AI cannot type the count. A category can be named by part of its label when exactly one label has that part and the part is at least three letters (`MIN_FRAGMENT`): an AI says "אגרטלים", and the label is "אגרטלים וכלים". The tool's answer names the category chosen, so a guess shows. An unknown category is "no such category" even on a built-in row.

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
- `writePhoto` keeps the URL as `ownedFileUrl` hands it back (refusing one it does not recognise) and deletes the photo it replaced.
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

**PR #54's review round (2026-12-16).**
- **Composites and aisles.** `attach_photo` refused only an archived row, so an AI could change a composite's or an aisle's photo while `update_product` refused them. Both tools now ask one question, `editRefusal` (lib/mcp/product-input.ts), before anything is downloaded. `check:mcp-tools` holds the rows it refuses and that photo.ts asks it before the download; `db:verify:ai-connections` step 13 proves a composite's photo is refused with nothing fetched.
- **Limits in order.** The three counts were spent together, so a connection over its own 20/min still spent the person's 30 and the business's 60 on every retry: one app looping on a refusal locked everyone else in its business out of photos. `spendInOrder` (lib/mcp/rate-limit.ts) spends connection → person → business and stops at the first refusal.
- **Wall time.** One call's worst case was a queue of 4 × 15 s, then 10 s download, 15 s redraw and a 30 s PUT, past what the platform might allow; a killed function could leave a stored file unwritten and the app with a dropped connection. The wait for a redraw is now capped (`REDRAW_WAIT_MS`, 20 s, then "busy", and the caller leaves the line), and `/api/mcp` sets `maxDuration = 120`. `check:remote-image` holds the sum (wait + download + redraw + PUT) under it with 15 s to spare.
- **Per instance.** `oneAtATime` is one line per server instance; on serverless, many instances each run their own. What bounds the memory of them all together is the per-business photo limit, not this queue.
- **Unread bodies are dropped.** A redirect's or a non-200's body was drained with `resume()`. The agent has one socket and never reuses it, so a large or trickled body held the next hop until the deadline. Now `destroy()`.
- **A refused redirect says so.** A redirect to `http://`, another port, a literal or a local name answered "your link is not a valid https address", though the person's link was. It now says the link redirects somewhere that cannot be downloaded (`redirectTarget`). A name that resolves privately is still only "unreachable", at connect.
- **Not changed: the audit keeps the path.** Some CDNs put a signed token in the path, not the query. The audit log is read by the business's owner only (lib/audit/actions.ts), and the path is what makes "where did this photo come from" answerable, so it stays; the query, where most tokens live, is still dropped.

## **Settings › חיבורי AI lists a business's connections and ends them; the beta is a list in the environment (lib/ai-connections/list.ts, ./actions.ts, app/(app)/settings/ai-section.tsx, 2026-12-16, EVE-117 step 6).**

**What a connection is.** Nothing new is stored for this screen. A connection is the consent row Better Auth wrote at approval: one app, one person, one business (`reference_id`).
- The list is those rows, joined to the app's registered name and to the person, who must still belong to the business.
- A second approval of the same app by the same person is one line.
- **"Last used" is derived:** the newest access or refresh token the app was given for that person and business. A working app mints one at least hourly (the access token's lifetime), so it is right to within the hour and costs no write per call.
- **Beside the name, where it returns to:** the first redirect address, shown like the approval page shows it (`returnTarget`). Any app may call itself "Claude"; the address is the part it cannot choose freely.

**Who sees and ends what.**
- The owner sees and ends every member's connections. Anyone else sees and ends only their own; a non-owner who names someone else's is refused with a throw.
- `disconnectAi` deletes the app's access tokens, refresh tokens and consent, in ONE transaction with its `ai.disconnected` audit row. Every delete is scoped by the CALLER's business (`reference_id`), so any ids another business hands it reach nothing; the isolation fixture gives A an AI connection to prove it.
- **Tokens are opaque and looked up on every call** (lib/auth/oauth.ts: no JWT plugin, `storeTokens: "hashed"`), so the app's next call is refused at once. `db:verify:ai-connections` step 14 checks that with a real token, not by reading the rows.
- Ending one again answers "already ended" (`{ error }`), never a throw: two tabs can race.

**The beta: why an environment list and not a switch in the database (DECIDE-8, left to the recommendation).**
- `AI_CONNECTIONS_BETA` holds business ids, or `all`, read the same way `OPERATOR_EMAILS` is.
- **Unset is nobody:** a deployment that forgot the variable offers no connection at all, rather than offering one to every business.
- **Why not a database switch:**
  - No migration: #50 and #51 already share the number 0036, and a migration must reach production before its code.
  - Only Ravid decides who is in.
  - The cost is one environment edit and a redeploy per change, which is fine for a beta of two businesses.
- **Going public** is `all`, and then deleting the gate.
- **Where it is read:** inside `connectRefusal`, so the approval page, its action and every `/api/mcp` call ask it. A business taken off the list is refused at its next call (step 14), with its tokens still on file.
- **Ending a connection never waits on the beta:** a business taken off the list still sees, in Settings, what it has, and can end it.
- `env:check` names the group: off when unset; an error when a value is neither an id nor `all` (a name or an email opens nothing, and that is the one mistake worth stopping).

**Where the screen sits.** The row is last in "החשבון שלי": the nav is drawn before the reads land, and the row joins only once the page knows the person may connect, so placing it last moves nothing below it.
- It appears only for someone `connectRefusal` lets connect. Crew, a venue, a client and a business off the list never see it, and a `#ai` link lands them on the first section.
- The how-to names each app's menu path in the app's own English words, as ONE left-to-right run (`<bdi dir="ltr">`). Mixed into a Hebrew sentence, "Settings › Connectors › Add custom connector" read in reverse order (seen headless).
- The same applies to "Claude, ChatGPT או Gemini": two Latin names joined by a comma form one left-to-right run. Each name is its own `<bdi>`.

**PR #57's review round (2026-12-16).**
- **The gate broke its own promise.** page.tsx showed the row to `connectRefusal(session) === null`, which includes the beta, so a business taken off the list lost the row, its owner included: nobody could end the connections it still had, and their tokens waited on file to work again the day it was put back. The `!view.open` banner could never be seen. Now `aiSectionShown` (lib/ai-connections/rules.ts) shows it to whoever may connect, and, when ONLY the beta refuses them, while they have a connection to end (`hasConnections`: anyone's in the business for the owner, their own for anyone else, one row read and only in that case). Crew, a venue, a client and a closed business never see it, and a business off the list with nothing to end does not either, so the closed beta stays invisible. `check:ai-connections` holds the predicate; `db:verify:ai-connections` step 14 holds the page's answer for designer, owner and crew off the list, and its disappearance once the last connection is ended.
- **"Already ended" stayed accurate.** The refresh after that answer ran in the same `try`, so a refresh that failed replaced it with "הניתוק נכשל" and left the stale row. The row now leaves the list at once and the refresh failing is silent.
- **Less to the browser.** `AiConnection.person.email` was sent and never shown (it was only the fallback name, already resolved). Gone.
- **The token scan.** "Last used" reads `max(created_at)` over the app's tokens. Better Auth KEEPS rotated refresh tokens (marked revoked — replay detection needs them), so the rows grow by about one an hour per working connection; the read goes through the existing `client_id`/`user_id` indexes and is now narrowed to the person in a member's own view. A purge of long-expired tokens is the fix if it ever shows; no index or migration now (0036 is already shared by two PRs). "Last used" is "last token issued", which says the connection was alive, not that a person used it; the type's comment says so.
- **Small ones.** The "הועתק" timer is cleared with the component; the beta chip on the nav row is set only when the row is shown.
- **Not changed.** The UUID pattern repeats in many modules (a "use server" module may export only async functions, so each keeps its own); sharing it is a repo-wide tidy, not this PR. The vendor menus and plans in `HOW_TO`, and repeated lines from open registration, are on step 7's checklist (the plan).

## **Round 2 — a studio's events, drawing and quote draft (2026-12-19).**

Ravid: Gemini worked, ChatGPT hit a snag, and "the MCP has too little information for the AI connector to create and do detailed things". Spec: docs/superpowers/specs/2026-12-19-mcp-stages-design.md (§7 holds the DECIDEs; he took the recommended answers). Four stages, one commit each on `feat/2026-12-19-mcp-stages`.

**What an AI can do now.**
- Stage 1 (catalog:read/write): every search row whole (fields, stock, style tags, shade colours and prices; the supplier for money roles), paging, `get_product`, `find_duplicates`, suppliers listed, created and edited by name (`ai.supplier_saved`, through lib/suppliers/supplier-write.ts).
- Stage 2 (events:read): `list_events`, `get_event` (names and phones only), `get_event_design` (the drawing as a LIST: tables by number with seats, chair, setting and what stands on them; loose items; each in its zone with `atCm`), `get_packing_list`, `list_venues`, `get_venue` (zones in m, ceilings in cm, features), `get_quote` (money roles).
- Stage 3 (events:write): `create_event` (as the details form; venue and zones by NAME; the drawing seeded with the venue's default tables; a same-name same-day event refused unless asked), `update_event`, `set_setup_day`.
- Stage 4 (events:write): `place_items`, `dress_tables`, `move_items`, `remove_items`, `undo_last_change`, `update_quote_draft`.

**Studios only.** A supplier has no events or drawings: the event tools are in `STUDIO_ONLY`, and the approval page shows the event lines and the longer never-line (`scopeLinesFor`/`neverLineFor`) to a studio alone. A supplier's token may still carry the scope — it is offered nothing with it.

**The resource row is seeded in "merge" mode.** The plugin seeds `oauth_resources` from `resources` once per database, and its default ("insertOnly") never touches a row that exists. Issuance grants the asked scopes ∩ the row's `allowedScopes`, so the new scopes were silently dropped from every token (the verify walk caught it: tools/list showed the catalog only). "merge" rewrites the fields the entry names on each start. Production's row is fixed by the deploy itself — no migration, no hand edit.

**Old connections.** A connection approved in round 1 holds the catalog scopes only. Reconnecting from the AI app with the new scopes shows the approval page again (the stored consent does not cover them); until then it keeps working as before.

**Why the client-side catalog state is swapped, not rewritten.** The packing list and the quote are built by the same pure functions /outputs uses, which read the catalog through module state built for the browser (`lib/catalog/storage.ts`'s cache, the resolver's index, the event's shades). On the server that state is shared by every request, so `inCatalog` (lib/mcp/catalog-scope.ts) swaps in THIS business's rows exclusively, runs a SYNCHRONOUS function, and puts everything back before any other request can run — no await inside. A tool that needs the catalog across an await must read it again.

**A drawing change, and why it seals first.** lib/mcp/design-change.ts: read the drawing and its revision → `sealDocument` (what it was stays a version back on disk — the undo source, and what the audit row names) → the studio's own reducer (`apply`) over the planned actions → `writeDrawing(…, since)` — written ONLY at the revision read → `ai.design_changed` in the same transaction with `fromVersion`, `version`, `revision`. A change that finds the drawing moved is refused (`MOVED`) and the AI reads it again; nothing is merged. The revision is compared BEFORE the seal too (PR #94 review), so a change refused that way does not seal the designer's working row and spend a version; `writeDrawing`'s guard still catches a write that lands in between. An event with NO drawing row: the seal makes a sealed empty v1, and the write is guarded by THAT row's revision — guarded by the empty revision it was read at, the first AI change on such an event was always refused as MOVED (a 12h case now). `undo_last_change` puts back `fromVersion`'s content only while the revision the change left is still current, and only the last change of the same app AND the same person (two people can share one app's registration) — an undo is not undone. The undo writes over the working row without sealing it first: the change it takes back is kept in no version, deliberately — it is the AI's own, a moment old, and the audit row still names it.

**The revision guard reaches the studio (DECIDE 1).** `saveDocument(eventId, content, since?)`: every read carries `revision` = `<version>:<updated_at in ms>` (read in SQL, so both sides of the comparison are the same number — the column keeps microseconds). Given `since`, a save whose row moved comes back `conflict: true` with the drawing as it is, unwritten; the update is guarded by the same ms in its WHERE and the upserts do nothing on a clash, so the check is not a read-then-write race. The studio sends the revision it read and, on a clash, shows "השרטוט עודכן ממקום אחר — נטען מחדש" and reads the workspace again — the edit that clashed is lost, which is the trade: before, the studio's save silently wrote over the AI's change (or another device's). A SEAL does not change the revision: a quote issued in another tab never makes the studio reload. Callers without `since` (the meeting's sketch pick, a proposal's resolution) are last-write-wins as before — but the proposal's resolution hands back the revision it wrote, and the studio adopts it before loading the merged drawing (PR #94 review: otherwise its next autosave was refused as "changed elsewhere" by its own approval, and the reload wiped the Ctrl+Z the hint had just offered). After a refused save the studio sends nothing more until the drawing has been read again (`reloading`): a retry, an edit or the screen's close would each be refused at the same stale revision and start the reload over. Two devices open on one drawing now reload each other instead of overwriting each other.

**Where things land (DECIDE 3, D5).** The AI names a zone and a layout — grid, row, center — or points in the zone's own frame (cm from its top-left corner, the same frame `atCm` is read in). lib/mcp/design-input.ts keeps every item inside the zone's outline and clear of what stands there (tables 150 cm apart edge to edge without chairs, 1 m from the walls; other items 50 / 30 cm), and refuses a layout that cannot fit all of them, saying how many would. The wall margin is kept by every layout — row and centre too (PR #94 review: they used to touch the walls) — by growing the box by the margin before the outline test, so a slanted wall keeps it as a straight one does. A point the AI names (`at`) keeps no margin: that is where the person wants it (a bar against the wall). `move_items` lands each move as `at` does — the whole footprint inside the zone and clear of what stands there; what one call moves does not block another of its moves, so two tables can swap. `atCm` is a small deviation from D5's "zone and near table N": a number in a known frame was the one thing that made "move table 3 to the corner" possible.

**What an AI does not draw (DECIDE 4).** Stages and their parts, rugs and dance floors, curtains, drapes, sails, LED strips, aisles and composites are refused by name — they hang on rails or are built from parts the designer draws by hand.

**The quote draft (DECIDE 6).** `update_quote_draft` lays named changes over the stored draft (an extra line keeps its id by label, so a gift or hide set on it stays; each id is taken once, so two lines of one label never share one) and writes through lib/quotes/draft-write.ts with `ai.quote_draft_saved`, the agreed price before and after. It never issues: issuing is still a person's click. An outputs screen open on the event autosaves its own copy — last write stands, as between two of the person's devices (not guarded; a follow-up if it bites).

**Checks.** `check:mcp-tools` holds the registry, the views, the event input, the layouts and the draft merge; `check:ai-connections` the approval lines; `db:verify:ai-connections` walks stages 1–4 against a real database (12e–12h), resetting the per-minute windows per block; `db:verify` (verify-roundtrip) holds the revision guard and that a seal is no change.

**The review round (PR #91–#94, 2026-12-20).** What changed after review, beyond the entries above:
- **A scope arrives with its tools.** `events:write` moved from stage 2 to stage 3, so no deploy shows an approval for what a connection cannot yet do. Its approval line also names the drawing and the quote draft (stage 4), so stages 3 and 4 are merged back to back.
- **An AI edit never writes back a status it read.** `writeEvent(…, { keepDesignerOwned })` (lib/events/event-write.ts) leaves `step`, the quote/confirmed/lost stamps, `archived`, the palette and the billing address out of the UPDATE; `update_event` reads, awaits the venue lookups, then writes, and a whole-row write put a confirmation made in Eve in between back to open (12g writes a stale snapshot both ways). `writeEvent` and `writeSupplier` throw when the scoped upsert touched no row, before anything else in the transaction runs. `set_setup_day` is still read → merge → write on the one JSON column: a setup day typed in Eve at the same second is last-write-wins, as between two of the person's tabs.
- **One name fold per side.** lib/mcp/names.ts for the catalog (a supplier's name is refused under the same fold `supplierOf` resolves by, renames too); event-input.ts's `fold` (which also folds ־/-) for every event-side match.
- **Paging is a fixed order.** `readProducts` orders by `created_at, id` — never the name, which a rename between two pages would move. A small table keeps heap order through HOT updates, so the 12e paging walk is a guard, not a reproduction.
- **A supplier's token keeps the event scopes it asked for.** Stripping them at consent (`/oauth2/consent`'s `scope`) was considered: the plugin then shows the approval page on every authorization whose asked scopes the stored consent does not cover (every client asks for the full hint), and a token with fewer scopes than asked is untested in the chat apps. `toolsFor` checks the business's kind on every call; db:verify step 10 lists a supplier holding `events:*` no event tool.

**A placed copy's own measures, read and set (EVE-203 item 3, 2026-12-26).** Ravid decided it on 2026-12-26: an AI app reads and sets a placed copy's own height and width × depth (EVE-177's ״מידות״), through the panel's own path.

**Reading.** `get_event_design` gives every placed copy, loose or on a table, `heightCm` and `sizeCm` (`{ width, depth }`, a round row's `{ diameter }`) ONLY where they are its own; absent = the catalog row's. The numbers are `ownMeasuresShown` (lib/design-document/placed-size.ts): what the copy stands at, a drawing scale not yet folded multiplied through, as ״מידות״ shows it. `designView` stays pure: the caller hands `ItemNames.measures` (lib/mcp/event-read.ts `designOf`, inside `inCatalog`). A table at its own height (item 2, `DesignTable.heightMm`, read through `cleanTableHeight`) says `heightCm` too; no tool sets a table's height yet.

**Writing — `set_item_measures` (events:write, studios only, one of the 20 drawing changes a minute).** Items by id, `heightCm` and/or `sizeCm` in whole centimetres (zod `int()`), `null` = back to the catalog's. Each copy goes through `ownMeasureActions` — the very actions the studio's `editOwnMeasures` batches: the gate is the panel's (`ownHeightOf`; `sizeOffered` = `ownSizeOf`, and on a table a free size only), the clamps are the panel's (`heightEdit`/`sizeEdit` whole cm in range; a resizable row's module and range through `clampSize`), and a scale still on the copy is folded in. So "where a size is allowed" is `ownSizeOf`'s answer: a resizable row by `resizeSpecOf`'s range and step, any other free-standing row in free whole centimetres — the panel's rule since EVE-177, not `resizeSpecOf` alone. All or none: an unknown id, an item that takes no height asked a height, or no size asked a size refuses the call in Hebrew; a locked item is skipped (`lockedSkipped`), as `move_items` does. A depth left out keeps the depth drawn; a round row's depth follows its diameter. The answer gives each copy's measures AFTER the clamps (null = the catalog's), so the AI can say what was stored. Through `changeDesign`: revision check → seal → reducer → guarded write → `ai.design_changed`.

**No fold on read.** The drawing is read as stored: a copy still at a legacy drawing scale is reported at the size it is drawn (`ownMeasuresShown` multiplies the scale through, as ״מידות״ does), and only a measure the AI sets folds that copy's scale in (studio-sketch's EVE-203 entry says why a fold on open was dropped in review).

**No action, no migration.** The tool is a registry entry over plain lib/ functions, not a `"use server"` export, so there is no isolation case; the document is jsonb. `check:mcp-tools` holds the view (own measures only, a round one by its diameter, on a table too), the scope and `planMeasures` (the same id twice, an unknown id, a measure the item does not take, all or none, locked skipped, `null` back to the catalog's, a round item's diameter, a depth left out); `check:placed-size` holds `ownMeasureActions` (the fold in the same batch, a resizable row's step, nothing for a copy that takes neither).

## **Every action has a row in lib/mcp/coverage.ts (EVE-211, `check:mcp-coverage`):**

2026-12-30. Ravid asked that new actions reach the AI apps. Nothing noticed when one did not, so the list is now part of the build: an action of the drawing (`Action["type"]`) or a server action with no row fails CI.

- **A row is one of three.** `{ tools }` (with `via`, the plain function or equal action the tool uses), `{ why, note }` from a closed list of reasons, or `{ gap }` with the Jira key of the round that builds it. A tool that reaches only part of an action says so in `missing`, which counts as a gap.
- **A `tools` row is proved from code.** The check reads lib/mcp's syntax tree: a drawing action counts where a `{ type: "x" }` is built, a server action where it is imported from its own module and used. A comment, a tool's description or an unused import proves nothing, and `lib/billing`'s `fetchDocument` is not taken for `lib/studio`'s. It does not prove that the named tool is the one that calls it.
- **`GAP_MAX` is the count of gaps**, 0 since EVE-224. Lower it when one closes. The check only says so when it is too high; it fails when it is too low.

## **The 65 gaps, closed (EVE-224, 2026-12-30)**

58 got a tool, 7 a written reason. Twenty-six new tools, and existing ones reach further.

**What was built.**
- **What is already drawn** (`events:write`): `edit_tables` (another table row, own size and height, seats, colour, numbering, reserve), `number_tables`, `group_items`, `turn_items`, `edit_items` (shade, another product, hang height, the table it hangs over, the vase, seats of a sofa, chair rows, front or back), `arrange_table` (where each thing stands on one table), `apply_table_design` (one table's design, or a saved one, onto others, by a pattern in the room too), `arrange_venue_fixtures`. `place_items` places a composite whole; `move_items`, `remove_items` and `dress_tables` treat a block of joined tables as the one table it is.
- **The working days**: `list_meetings`, `save_meeting`, `get_production`, `set_event_crew`, `set_event_palette`, `set_spares`, `list_saved_sketches`, `save_sketch`, `load_saved_sketch`.
- **Where things come from**: `get_procurement`, `list_orders`, `set_sourcing`, `search_marketplace`, `add_from_marketplace`, `create_arrangement` (an arrangement WITH its flowers).
- **The guest list**: `split_guest`, `update_guest_category`, `name_guest_sides`.

**What was not, and why.**
- `fetchEventMargin`, `fetchExpenses`, `saveExpense`: an AI app is never shown a cost or a margin of an event (DECIDE-7). The same rule strips every cost from `get_procurement` and `list_orders`, and every sum from `get_production`: a late payment is said to be late, not how much (lib/mcp/work-view.ts, `check:mcp-work`).
- `fetchIncomingOrders`: a supplier's side; a supplier's app has the catalog alone (D2).
- `setTableBlockedSides`: picked on the plan by hand. `styleTable` and `assignSupplierMany`: another tool gives the same.

**The rules of an edit are the studio screen's own.** What studio-screen.tsx decided inline (which seats a swapped table keeps, how a block turns, what a number swap does) moved to `app/(app)/studio/moves.ts`, plain functions that return the reducer's actions. The screen and the tools both call them. It is the one place lib/ imports from app/: the module has no React and no state, and a second copy of those rules in lib/mcp would have drifted.

**The audit row is written inside the action.** These writes go through each area's own `"use server"` action, which has no `afterWrite` (a browser could hand one in). `auditAiWrite` (lib/ai-connections/audit.ts), called in the action's own transaction, writes the `ai.*` row when a connection is acting and nothing when a person is. Holding an outer transaction around the action was rejected: the action takes its own connection from the pool, so ten at once could wait on each other.

**A saved sketch replaces a whole drawing**, so `load_saved_sketch` is refused on an event with anything drawn unless `replace: true`, which its description ties to the person's yes. `undo_last_change` puts the old drawing back.

**Nobody is told.** A crew set or a meeting moved sends no message, and the tools' descriptions say so.

**An app already connected gets these at once.** They stand under `events:read`, `events:write`, `catalog:*` and `guests:write`, which its person approved, so it is not asked again. The approval page's lines now name the diary, production, orders and crew for whoever connects from here on.

**Checks.** `check:mcp-drawing` runs every drawing plan on a small room through the reducer; `check:mcp-work` the views and the meeting merge; `db:verify:ai-connections` 12j walks the rest against a database, and another business's event through ten of them.

## **A hall's sketch: the AI reads, Eve does the sums (2027-01-01)**

Alik: a venue hands the designer a table layout, often from iPlan, and somebody draws it again. Not for iPlan alone, and through the designer's own AI, not an AI of Eve's. So Eve never gets the picture (ADR-3 stays cancelled: no import, no recognition on our side): the AI looks at it, and `place_sketch_tables` takes what it saw.

- **Picture units in, never centimetres.** The AI gives a few points it knows in both (`fit`: corners from `get_venue`) and each table's middle and edge. `lib/mcp/sketch-fit.ts` does the sums: two points turn and scale, three also stretch, four or more a page photographed at an angle.
- **`edge` says two things:** which way a long table lies, and its size on the sketch (`onSketchCm`), which is how a 160 is told from a 180. A size that is off is told and never refused: symbols are often not to scale.
- **Turned before it is checked.** `place_items` lays a table unturned and refuses one on another, so long tables standing side by side could not be placed at all (8 of 90 in the first test). Here each is held against the others by its own turned outline, a little small, so tables that touch on the sketch are allowed.
- **All the problems at once, and nothing placed until there is none.** `check: true` draws nothing; the description ties the real call to the person's yes.
- **`get_venue` gained what a sketch is fitted by:** the zone's corners, the doors and windows, and where the fixed features stand. Four corners fit upside down as well; the door is what tells.
- **Measured** on ten made-up sketches read by Claude without seeing the answers (plain, by hand, turned round, dark photos at an angle, an L-shaped hall): 194 tables, all found and within 6 cm, 193 with the right row. Then on three real sketches from one program (2027-01-01): 105 tables, all found, with the right number, seats, shape and turn. Those sketches carry no scale, so each hall was drawn from its sketch at a guessed one: positions are checked against the sketch, not against a real hall. Real handwriting and other AI apps were not tried.
- **A one-sided table has a front.** The second real sketch has drop-shaped tables round a middle one. Read as "a long table", half of them would have stood backwards. `pointsTo` finds which way the row's own outline points (away from where most of its area is), and `edge` is that end. An AI cannot draw such a row (`create_products` makes rounds, ovals, squares and rectangles): a person draws it once in the shape editor.

## The guests' own permission (EVE-213, 2026-12-30)

`guests:read` (`get_seating`) and `guests:write` (`import_guests`, `seat_guests`, `update_guest`; `split_guest`, `update_guest_category` and `name_guest_sides` since EVE-224), studios only. The tools and their rules are in `docs/decisions/seating.md`.

**An app connected before keeps what it had, and gets these by connecting again.** An app's registration (`oauth_clients.scopes`) holds the scopes that existed when it registered, and the provider refuses an authorization that asks for more (`invalid_scope`). Our own 401 tells every app to ask for all of today's, so with each new scope an app that keeps its client id was locked out the next time it connected: after a disconnection, or 30 days unused. The registration is now brought up to date when its app comes to `/oauth2/authorize` (`lib/auth/oauth-clients.ts`, one statement in front of the plugin), so there is no data to migrate and the next scope does not do it again.

Being allowed to ask gives nothing: what an app may do is on its tokens, from a person's consent, and the approval page is skipped only when that consent already covers every scope asked. A no leaves the old consent and the old tokens; a refresh keeps the scopes its token was given. `verify.ts` 7d walks it for an app of round 1 and of round 2. A failed update never stops the request, and logs the database's code alone. On the approval page the lines this person had not approved for this app before are marked "חדש" (`newLinesFor`), so a reconnection that adds the guests does not look like the approval they already gave; a first approval marks nothing.

## **An AI builds a product's 3D from parts, never from a file (lib/mcp/tools-models.ts `design_product`, 2026-12-31).**

**What was missing.** Alik asked a connected Claude to add a table lamp from its photo, "exact by the measures", with a 3D in Eve like the picture. The row was created; the design came back as a `.glb` beside the chat. No tool took a look, and Eve reads no 3D file. Of the ways offered, Alik chose that the AI builds it in Eve.

**Why parts and not a `.glb`.** A file from outside is megabytes a placement (the lamp's was 3.7 MB and 54,000 triangles), a parser over untrusted bytes, textures Eve's moods cannot relight, and a second renderer for exports. Parts are JSON an AI writes well, small in the row, and each becomes one of `lib/scene`'s own primitives: instancing, far forms, moods, video and client links work with no code of their own. Eve's lamp FIELDS were tried first and could not say a square stepped foot or a printed band.

**The shape (lib/catalog/item-model.ts, `MapAppearance.model`).** `{ sizeCm, parts }` in cm, x right, y to the front, z up from the item's base. A part is `turned` (a profile; flutes; or `sides` for a square body), `box`, `ball`, `ring`, `rod`, `plate`, `cushion` or `shell`, with a colour, a material, `glows`, and up to two `repeat`s (a step, or around the middle). It is a JSON column: no migration.

**What is refused, in Hebrew, by part number.** More than 150 parts, 800 solids with their copies, or 30,000 triangles; a design whose size is not the product's (within 0.5 cm or 2%, whichever is more), because an exact measure is the point; a row whose look is made elsewhere (tables, cloths, stages, flowers: `MODEL_CATEGORIES`; chairs since 2027-01-02, at most 12,000 triangles), and every row `update_product` refuses. `parts: null` takes the design off.

**Which categories, and where an AI reads it (2027-01-02).** An AI learned that a category takes no design only from the refusal, after writing the whole design: `list_categories` now says `takes3d` for each, from the same `MODEL_CATEGORIES`. Centrepieces and game tables were added: each is one body standing by itself, and a centrepiece designed of parts and hung from the ceiling is that design, not a cloud of flowers (lib/scene/build.ts). Glasses, plates, cutlery, rings and menus are built by the room's place-setting builder and wait. Tables, stages, cloths, rugs, curtains and flowers stay closed: the drawing, or the stems, decide their shape.

**A chair's seat height (2027-01-02).** `seatHeightCm` is read and written for chairs (`appearance.chair.seatMm`, the drawer's גובה המושב), the one part of the look a product tool writes. The chair's own height stays. A chair whose 3D is a design of parts has its seat in the design: the field is left out, and a write is refused.

**Nothing stored is trusted.** `ownedAppearance` cleans `model` on every save, whoever sends it, and `storedModel` cleans it again before the room builds it (once a stored object).

**A new tool is unknown to a connected app for hours.** The tool went live at 13:17 UTC on 2026-12-31; at 16:57 Alik's Claude still answered that Eve had no way to define a 3D shape. Claude keeps its own copy of a connector's tools for up to about six hours, and a new chat does not read the list again ([an Anthropic collaborator's answer](https://github.com/anthropics/claude-ai-mcp/issues/1450)); "Refresh tools list" on the connector does. Our endpoint is stateless, with no stream to announce a change on. What is never an old copy is an ANSWER, so `create_products`, `update_product` and `get_product` carry `about3d` for a row that may take a design and has none (`designNote`): the tool's name, and what to do when the app does not have it.

**What it does not change.** Nothing the row is otherwise: prices, shades, stock, the quote. The plan and the paper outputs draw the design from above since 2027-01-02 (docs/decisions/catalog-pictures.md "A design is drawn on the plan from its own parts"); until then they kept the category's symbol. A resized product scales its design. In the look editor its parts are listed and finished like Eve's own (docs/decisions/catalog-shapes-and-editor.md "An AI's design is edited by its own parts"), with one button back to Eve's own drawing. A photo pasted into a chat is still added in Eve's drawer.

**Where such a product was treated worse than Eve's own (2027-01-02).** Alik, after the shade: "see if this gap in others, see if it accros the whole app". Each place that reads a row's look was read, and these were fixed:
- The plan, its print, the card and the chairs round a table: docs/decisions/catalog-pictures.md "A design is drawn on the plan from its own parts". The editor's contour, fringe, pleats and flat sides: docs/decisions/catalog-shapes-and-editor.md.
- The production sheet (lib/build-sheet/derive.ts) called every part "חלק מחרטה" and said its material was not set. It names the design's parts and their materials; a cloth wall is a sheet of cloth, not turned.
- Flowers set in a vase an AI designed stood in the category's vase. `modelVesselOf` (lib/catalog/model-vessel.ts, `check:model-vessel`) reads the mouth, the inside and the foot off the design.
- The drawer's line under the picture named the category's style ("מזרועות") for a thing that has none.
- `create_products` and `update_product` could not say how high a hung item hangs (an AI wrote it into the specification's text), the clear room round an item, or what the quote says it includes: `hangHeightCm`, `clearanceCm`, `quoteIncludes`, in the drawer's own bounds.

- A product measured by its diameter had to fill its whole circle: a vase with two handles (29 wide, 22 deep), a jug or a stand of three arms was refused, and could not be given a width and a depth, for its category has none. `modelFrom(…, round)` holds the wider side, or twice the reach, to the diameter; a row as wide as it is deep may be reached by its arms in the same way, and the refusal says how.
- Another shade changed nothing when Claude had coloured every part: docs/decisions/catalog-shapes-and-editor.md "A shade recolours the parts that are in it".
- Metal with no colour of its own took a fixed metal in the room and the shade on the plan: the shade in both.

Right already: the marketplace's copy and a duplicate carry the design, a resized item scales it, the quote and the packing list count it as any item. Left, as larger than a repair: sizing or adding one part by hand in Eve, a material or a pattern per shade from the AI, and designs for tables, stages, cloths and flowers.

**Upholstery and chairs (2027-01-02).** docs/decisions/scene-3d.md "A design has padding and stitching".

**Checks.** `check:item-model` builds the lamp and the chair of the photos (item-model.sample.ts) and holds each limit and each solid's bounds; `db:verify:ai-connections` 13b sends it through `/api/mcp`.

## **Eve's icon goes inline in `serverInfo` (lib/mcp/icon.ts).** (2026-12-31, written by `npm run brand:icons`)

**What was asked.** In Claude's list of connectors Eve stands beside a grey placeholder, and Alik wanted Eve's own icon there.

**What Eve does.** The `initialize` answer names the server "Eve", its address and its icon, as the MCP specification has it: a 96 px PNG inline, then the 192 px one by its address. Claude's documentation (claude.com/docs/connectors/building/mcp-apps/design-guidelines, "Declare an app icon for Claude") takes only an inline PNG or JPEG of 64 to 128 px under 10 KB, one of them, in a `serverInfo` under about 16,000 characters; past that it drops all of it. `check:mcp-tools` holds those limits.

**What it does not do.** That documentation promises the icon for MCP Apps (screens inside a chat), not for the connector list. No Anthropic page says where the list's icon comes from. People who build connectors report (github.com/anthropics/claude-ai-mcp/issues/152) that Claude asks Google's favicon service for the LAST TWO LABELS of the connector's host, and that a `.com.br` or `.co.uk` address therefore gets the placeholder. For `evestudio.co.il` that would be `co.il`, which is nobody's site. If that is right, no favicon or header of ours changes it; it changes when Claude fixes it, when Eve is listed in Claude's directory (a listing has its own logo), or if the connector's address moves to a domain with a one-part ending such as `.com`, which means every connected app connects again.

## **Stages and carpets by an AI (lib/mcp/tools-stages.ts, 2027-01-02).**

**Where it came from.** Alik asked for a real event to be rebuilt in Eve from its hall sketch, its stage plan and its photos, through the connection alone, and for everything that could not be made to be listed and fixed. What stopped it:

- **A stage.** `draw_stage` takes the stage as its parts (rectangles, ellipses, half rounds, outlines), each with its own height. The lowest is the base and the rest its levels (`mergeStages`), and the decks are laid as the studio lays them (`layStage`). Parts that do not touch are two stages and are refused. Stairs, railings and benches on its sides stay the person's.
- **A carpet or a dance floor.** `draw_rug`: a whole zone, a rectangle, an ellipse or an outline, in a shade. `print: "medallion"` lays Eve's ready carved medallion over it (lib/studio/rug-print.ts `READY_PRINTS`, public/prints), `onStage` puts it on a stage; a picture of the person's own stays theirs to print.
- **One table made of several.** Pieces sent to `place_sketch_tables` with one number are joined when they touch (`JOIN_MAX_MM`), and told apart as a mistake when they do not.
- **A curved table's sweep.** A row named "1/8" was a quarter of its ring. Product answers now carry `arc`.
- **A chair's shade.** `chairShade` beside `chair` in `dress_tables` and `place_items`; before, every table got the chair's first shade.
- **Whatever stands on a carpet.** `floorBoxes` counted a carpet as an obstacle, so a room carpeted wall to wall refused every item after it. `inTheWay` leaves carpets out always, and a stage when the call names the point: tables stand on stages. A layout Eve makes still goes round a stage.

- **A table on a stage was drawn under it.** What is placed or moved through the connection now lands as the studio lands it (`onTop`, `settled`: `landOnTop` and `autoStack`), whichever of the two came first.

**A tall chandelier stays under the ceiling (lib/scene/overhead.ts `ceilingUndersideMm`).** With no hang height of its own an item hung 120 cm below the ceiling whatever its height, so a 190 cm one went through it. One taller than that clearance now hangs its own height below.

**Levels that overlap (lib/design-document/stage.ts `layFresh`).** A level lying over part of a lower one used to leave the lower one's decks under it, counted twice. The higher one is now an obstacle for the lower.

**A floor lamp stands on the floor (lib/catalog/categories.ts `standingLayer`).** The lamps category's place is the table, so a 260 cm lamp could only be dropped on one, in the studio as through the connection. A lamp of 120 cm or more is read as a floor item wherever a row is read. Candlesticks are not: 130 cm candelabras stand on tables.

**A design wider one way (`modelFrom`, `byDiameter`).** Vases, lamps and chandeliers are measured by one diameter, and a design had to fill it both ways, so an urn with two handles or a lamp on an arm was refused. Such a row's design is held to its diameter by its longer side. The plan's symbol stays round.

**What the photographs asked of a design's parts (lib/catalog/item-model.ts, lib/scene/model-body.ts).** Beside its photographs the first rebuilding was smooth where the pieces were worked. Parts now take:

- **`relief`**, a worked surface: `masks` is a bearded head hung with a ribbon and a garland, truly raised on a turned body (components/scene/craft-mask.ts). The mesh carries the soft shape and a normal map what is finer than its columns; the lathe's own `tangent` keeps the map from showing its rows on a steep wall. The features of the face were first written as formulas, and eight readers saw another man each time. Its heights are now measured (craft-mask-head.ts, one half, a byte a point): a piece lit cool from above and warm from below tells by its colour which way the stone leans, and those slopes add up to depths. They are depths, never a picture. `cast` is worn garden stone without the carving, `acanthus` a scroll of leaves (craft-scroll.ts), `pitted` cast stone. A carved body has an allowance of triangles of its own (`CARVED_MAX`), and `turn` chooses where its face looks.
- **`woven: "cane"`**, seen through from any distance: from across a room its holes average out, so its coverage is its alpha and nothing is cut off by a threshold. With the threshold it turned into a solid disc.
- **`curtain`**, one cloth in folds, tied to a side and falling open; `sheer` for voile.
- **`flame`** in something that glows, and `repeat.about`: copies round any upright line, so an arm carries its own ring of crystals.
- **Wood** narrower than 60 cm is one timber with its grain along it. Boards, which a leg and a seat used to be drawn with, belong to a wide top.

**A round body's seam (components/scene/scene-geometry.ts `closedRound`).** A lathe's first and last columns are one line, and each had the normal of its own side only: a flute that stood there was drawn flat, as a smear. They share one now.

**Checks.** `check:mcp-drawing`, `check:mcp-tools`, `check:item-model`, `check:scene-stage`, `check:rug-print`, `check:cloth-trim`.

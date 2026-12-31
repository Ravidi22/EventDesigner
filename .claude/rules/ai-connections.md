---
paths:
  - "lib/ai-connections/**"
  - "lib/auth/oauth.ts"
  - "lib/auth/public-routes*.ts"
  - "app/connect/**"
  - "app/.well-known/**"
  - "app/api/mcp/**"
  - "lib/mcp/**"
  - "lib/catalog/product-write.ts"
  - "lib/auth/acting-person.ts"
  - "lib/auth/mcp-token.ts"
  - "lib/files/remote-image*.ts"
  - "lib/files/clean-image.ts"
  - "lib/files/store.ts"
  - "app/*/settings/ai-section.tsx"
---

# AI connections (MCP)

Claude, ChatGPT or Gemini connects to Eve through OAuth and acts AS the person who approved it, at `/api/mcp` only. Spec: docs/superpowers/specs/2026-12-15-ai-connections-mcp-design.md (12 DECIDEs); long form: docs/decisions/ai-connections.md.

- **Every action has a row in lib/mcp/coverage.ts (EVE-211, `check:mcp-coverage`):** a tool, a reason or a keyed gap.

- **The 65 gaps, closed (EVE-224, 2026-12-30)**: Edit rules: `app/(app)/studio/moves.ts`, the screen's own. An action audits an AI by `auditAiWrite` in its own transaction. No cost, margin or sum in work-view.ts.

- **The OAuth server is Better Auth's `@better-auth/oauth-provider`, configured in lib/auth/oauth.ts (2026-12-15, EVE-117 step 2).** Open dynamic registration (a client can do nothing until a PERSON approves it), PKCE required, opaque access tokens stored hashed (no JWT plugin, so "נתק" is immediate), authorization-code + refresh grants only — never client_credentials (a token always names a person). Scopes `catalog:read`, `catalog:write` and `offline_access`: without it the plugin binds the tokens to the browser session that approved. The one protected resource is `<origin>/api/mcp`. **Migration 0036 (seven `oauth_*` tables) reaches production BEFORE the code** — the plugin seeds `oauth_resources` at start.

- **A browser reaches only four OAuth endpoints (lib/auth/public-routes.ts `OAUTH_ENDPOINTS`):** GET `/oauth2/authorize`, POST `/oauth2/register`, `/oauth2/token`, `/oauth2/revoke`. The consent goes IN-PROCESS through `callAuth` from `decideConnection` (lib/ai-connections/actions.ts); the plugin's client/consent admin endpoints and introspection are not found from outside. `check:auth-routes` holds both lists. Discovery is our own routes: `/.well-known/oauth-protected-resource[/api/mcp]` and `/.well-known/oauth-authorization-server[/api/auth]` (the issuer is `<origin>/api/auth`); proxy.ts lists `/.well-known` as public.

- **Sign-in is OUR /login, two-step included.** The plugin's `loginPage` is `/connect`: signed out, the proxy sends it to `/login?next=/connect?…`; signed in, /connect strips the signing parameters (`authorizeQuery`) and re-runs `/oauth2/authorize`, which lands on `/connect/consent`. Never call `/sign-in/*` with `oauth_query` — the plugin's after-sign-in resume is not used. A lost or day-old session goes back through `reconnectLogin` (lib/ai-connections/login.ts): `/login?expired=1&next=/connect?<unsigned request>` — without `expired` the proxy bounces a cookie-carrying /login to /dashboard and the request is lost. **Approving needs a sign-in under a day old** (`sessionIsFresh`, page and action).

- **The consent is tied to the BUSINESS:** `postLogin.consentReferenceId` returns the person's `organizationId`, so every consent and token carries it as `reference_id` (a person belongs to exactly one business — no picker). Who may approve is `connectRefusal` (lib/ai-connections/rules.ts): a person of a STUDIO or SUPPLIER (never a venue) whose role has `catalog`, of an open business — asked again on every /api/mcp call, because the plugin skips the page once a consent is stored. A demotion to a role without the catalog deletes the person's consents and tokens (`dropAiConnections`, lib/ai-connections/revoke.ts); a removal cascades them. Anyone else sees the reason and only ביטול, which answers the app `access_denied`. The page shows the address the approval returns to (`returnTarget`: a website by its host; loopback or a private-use scheme in full, in warning ink — never hidden), because an app's NAME is its own claim.

- **Replays revoke the family:** reusing a code or a rotated refresh token kills every token it led to (`refreshTokenReuseInterval` 0). `db:verify:ai-connections` (CI's isolation job) walks discovery → registration → approval → tokens → refresh after sign-out → revoke → replays → erase; `check:ai-connections` holds the rules.

- **`/api/mcp` is the ONLY place an AI token is honoured, and it runs each call AS the token's person (2026-12-15, EVE-117 step 3).** Stateless Streamable HTTP with JSON answers (`app/api/mcp/route.ts`, proxy.ts lists it public). The token is checked by the provider itself through a SERVER-ONLY endpoint (lib/auth/mcp-token.ts, `auth().api.checkMcpToken` — the router never mounts it); the business rides on the `BUSINESS_CLAIM` that `customAccessTokenClaims` stamps from the consent. The call then runs inside `runAsAiConnection` (lib/auth/acting-person.ts, an `AsyncLocalStorage` — never module state) and **`currentSession()` reads that person FIRST**, from their row: their role, their business and its closed state apply everywhere, and a person who has left the token's business gets no session. `currentActor()` lets the connection win over the scripts' `scriptOrg`. `sessionStartedAt()` is null for a connection. A token must name `<origin>/api/mcp` as its audience (none is refused); one over 4096 characters or a check that throws is 401 `invalid_token`, never a 500. A password reset deletes every AI connection of the person (`onPasswordReset` → `dropEveryAiConnection`). Refusals (crew, a client, a venue, closed, left) are 403; no or a dead token is 401 with `resource_metadata` and a `scope` hint that INCLUDES `offline_access` — clients ask for exactly the hint, and without it there is no refresh token. `check:mcp-tools` holds that nothing but the route (and its tests) imports or calls `runAsAiConnection`.

- **The tools are a fixed registry over the app's own lib/ functions (lib/mcp/tools.ts, `TOOL_SCOPES`).** Per call only what the token's scopes allow; `STUDIO_ONLY` for a studio alone. No tool deletes or archives a catalog row (DECIDE-4). Reads go through lib/mcp/catalog-read.ts — never `fetchProducts` (it may run `adoptTableDesigns`). Views (lib/mcp/*-view.ts): cm, ₪, `costPrice` only for `money`. Descriptions English, data Hebrew.

- **Dynamic registration infers native apps (`clientRegistrationDefaultApplicationType: "infer"`).** One returning to `http://localhost`/`127.0.0.1` is native; the default "web" refused it.

- **The AI writes through the app's own write, with its audit row in the same transaction (lib/catalog/product-write.ts, 2026-12-15, EVE-117 step 4).** `saveProduct`/`importProducts` are thin wrappers over `writeProduct`/`writeNewProducts` (PLAIN, never "use server" — `afterWrite` must not be something a browser can hand in; they read currentOrg() themselves). The tools pass `afterWrite` to write `ai.products_created` / `ai.product_updated` (one row per CALL, naming the app). `ai.connected` is written by `decideConnection` BEFORE `/oauth2/consent` stores the consent — a stored consent lets later authorizations skip the page, so a row written after could fail and leave a connection with no row. Outside text enters a summary only through `auditText`; the AI rows have their own chip (`AuditGroup` `ai`), and a money edit records before/after. `update_product` reads ONE row (`readProduct`) and writes with `unchangedSince` — a drawer save in between wins (`PRODUCT_CHANGED_REFUSAL`).

- **What an AI may write is a fixed shape, in the person's units (lib/mcp/product-input.ts, `PRODUCT_FIELDS`/`CHANGE_FIELDS` in tools.ts).** Sizes in cm, a supplier by NAME, a category by id, label or a part only one label has. Never an id (minted), visibility (always private), the look (a 3D design is a tool of its own, below), a composite, a flower spec or a stem count. Not creatable by AI: built-ins, a studio's supplier categories, composites and aisles (`aiCreatable`). `create_products` is all or none, refusals by index in Hebrew. An edit changes only what it names: shades are matched by name and never removed; a hand-drawn or front-panel row keeps its sizes (`simpleLook`); archived and composite rows, and a built-in's category, are Eve's alone. Cost and supplier need `money`.

- **An AI builds a product's 3D from parts, never from a file (lib/mcp/tools-models.ts `design_product`, 2026-12-31).** Solids in cm, cleaned by `modelFrom` (lib/catalog/item-model.ts: size, caps, categories) into `appearance.model`; again on every save (`ownedAppearance`).

- **One connection: 60 calls a minute, 10 `create_products` (lib/mcp/rate-limit.ts).** Also 10 `create_event`, 15 `design_product`, 20 drawing changes. Per person AND app; `auth_rate_limits` under `mcp:<kind>:<digest>` (no person id in a key). Over it: 429 + Retry-After; the others: a refusal.

- **A photo by its address is the ONE server-side fetch of a URL a caller chose, and it never reaches inside our network (lib/files/remote-image.ts, 2026-12-15, EVE-117 step 5).**
  - **The address:** https, 443, no credentials, a NAME (no IP literal, no local-only name). Checked inside the socket's own `lookup` (`guardedLookup`, c-ares `dnsResolver`), so DNS rebinding gets one question; ANY non-public answer refuses the name, told as "unreachable" (no probe). Redirects by hand, ≤ 3, each re-checked; our own `https.Agent`.
  - **Limits:** one 10 s deadline, 25 MB as the bytes arrive, `identity` encoding; 20/min per connection, 30 per person, 60 per business, spent IN ORDER (`spendInOrder`: a refused count spends no further one). The same rows as `update_product` are refused (`editRefusal`: archived, composite, aisle), before the download.
  - **Bytes:** `sniffImageType`, never the header; `cleanImage` redraws — format re-checked, 60 MP plus a header decode budget (`tooHeavy`), one at a time per instance (≤ 4 waiting, ≤ 20 s wait, then "busy"), 15 s timeout; `/api/mcp`'s `maxDuration` covers the whole call (check:remote-image), metadata gone.
  - **Storage:** `putFile` under `buildKey(org…)`, then `writePhoto` — ONE column under a row lock, never a whole row read before the download; a failed write takes the file back. The address never reaches a log.
  - **Holding it:** `check:remote-image`, no network. Never fetch a URL elsewhere.

- **Settings › חיבורי AI lists a business's connections and ends them; the beta is a list in the environment (lib/ai-connections/list.ts, ./actions.ts, app/(app)/settings/ai-section.tsx, 2026-12-16, EVE-117 step 6).**
  - A connection IS its consent row (app × person × business); "last used" is the newest token's. The owner sees and ends everyone's, anyone else their own; `disconnectAi` deletes tokens + consent in the CALLER's business only, with `ai.disconnected` in the same transaction.
  - `AI_CONNECTIONS_BETA` (ids or "all"; UNSET IS NOBODY) is read by `connectRefusal` — the approval page, its action and every /api/mcp call. Settings shows the section to whoever may connect AND, off the list, to whoever still has a connection to end (`aiSectionShown`, lib/ai-connections/section.ts) — ending one never waits on the beta.

- **Round 2 — a studio's events, drawing and quote draft (2026-12-19).** Spec: …/specs/2026-12-19-mcp-stages-design.md. `events:*`, `guests:*` (EVE-213): studios only; a scope ships WITH its tools. `oauth_resources` seeds in `resourceSeedMode: "merge"`. Writes: PLAIN modules with `afterWrite`; `update_event` writes `keepDesignerOwned` (never a status it read). A drawing change (lib/mcp/design-change.ts): revision check → SEAL → `apply` → `writeDrawing(…, since)` → `ai.design_changed`. `saveDocument(…, since)` answers `conflict`; the studio sends it, reloads, adopts `resolveProposal`'s revision (a seal is no change). Positions: zone + layout (design-input.ts). Catalog state only via `inCatalog`. Own measures: `ownMeasureActions`, no fold on read (EVE-203).

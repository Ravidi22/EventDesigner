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
---

# AI connections (MCP) — an AI app acting as one person

Claude, ChatGPT or Gemini connects to Eve through OAuth and acts AS the person who approved it, at `/api/mcp` only. Spec: docs/superpowers/specs/2026-12-15-ai-connections-mcp-design.md (12 DECIDEs); plan: docs/superpowers/plans/2026-12-15-ai-connections-mcp.md; long form: docs/decisions/ai-connections.md.

- **The OAuth server is Better Auth's `@better-auth/oauth-provider`, configured in lib/auth/oauth.ts (2026-12-15, EVE-117 step 2).** Open dynamic registration (the chat apps register themselves; a client can do nothing until a PERSON approves it), PKCE required, opaque access tokens stored hashed (no JWT plugin, so "נתק" is immediate), authorization-code + refresh grants only — never client_credentials (a token always names a person). Scopes `catalog:read`, `catalog:write` and `offline_access`, which is what keeps a connection alive after the browser session that approved it ends: without it the plugin binds the tokens to that session. The one protected resource is `<origin>/api/mcp`. **Migration 0036 (seven `oauth_*` tables) reaches production BEFORE the code** — the plugin seeds `oauth_resources` at start.

- **A browser reaches only four OAuth endpoints (lib/auth/public-routes.ts `OAUTH_ENDPOINTS`):** GET `/oauth2/authorize`, POST `/oauth2/register`, `/oauth2/token`, `/oauth2/revoke`. The consent goes IN-PROCESS through `callAuth` from `decideConnection` (lib/ai-connections/actions.ts); the plugin's client/consent admin endpoints and introspection are not found from outside. `check:auth-routes` holds both lists. Discovery is our own routes: `/.well-known/oauth-protected-resource[/api/mcp]` and `/.well-known/oauth-authorization-server[/api/auth]` (the issuer is `<origin>/api/auth`); proxy.ts lists `/.well-known` as public.

- **Sign-in is OUR /login, two-step included.** The plugin's `loginPage` is `/connect`: signed out, the proxy sends it to `/login?next=/connect?…`; signed in, /connect strips the signing parameters (`authorizeQuery`) and re-runs `/oauth2/authorize`, which lands on `/connect/consent`. Never call `/sign-in/*` with `oauth_query` — the plugin's after-sign-in resume is not used.

- **The consent is tied to the BUSINESS:** `postLogin.consentReferenceId` returns the person's `organizationId`, so every consent and token carries it as `reference_id` (a person belongs to exactly one business — no picker). Who may approve is `connectRefusal` (lib/ai-connections/rules.ts): a studio person whose role has `catalog`, of an open business. Anyone else sees the reason and only ביטול, which answers the app `access_denied`. The page shows the address the approval returns to, because an app's NAME is whatever it registered itself as.

- **Replays revoke the family:** reusing a code or a rotated refresh token kills every token it led to (the plugin's default, `refreshTokenReuseInterval` 0). `db:verify:ai-connections` (CI's isolation job) walks discovery → registration → approval → tokens → refresh after sign-out → revoke → replays → erase; `check:ai-connections` holds the rules.

- **`/api/mcp` is the ONLY place an AI token is honoured, and it runs each call AS the token's person (2026-12-15, EVE-117 step 3).** Stateless Streamable HTTP with JSON answers (`app/api/mcp/route.ts`, proxy.ts lists it public). The token is checked by the provider itself through a SERVER-ONLY endpoint (lib/auth/mcp-token.ts, `auth().api.checkMcpToken` — the router never mounts it); the business rides on the `BUSINESS_CLAIM` that `customAccessTokenClaims` stamps from the consent. The call then runs inside `runAsAiConnection` (lib/auth/acting-person.ts, an `AsyncLocalStorage` — never module state) and **`currentSession()` reads that person FIRST**, from their row: their role, their business and its closed state apply everywhere, and a person who has left the token's business gets no session. `currentActor()` lets the connection win over the scripts' `scriptOrg`. `sessionStartedAt()` is null for a connection (never fresh). Refusals (crew, a client, closed, left) are 403; no or a dead token is 401 with `resource_metadata` and a `scope` hint that INCLUDES `offline_access` — clients ask for exactly the hint (the SDK client did), and without it there is no refresh token. `check:mcp-tools` holds that nothing but the route (and its tests) imports or calls `runAsAiConnection`.

- **The tools are a fixed registry over the app's own lib/ functions (lib/mcp/tools.ts, `TOOL_SCOPES`).** A server is built per call with only the tools the token's scopes allow. Step 3: `list_categories`, `search_catalog` (catalog:read); step 4: `create_products`, `update_product` (catalog:write). No tool deletes or archives (DECIDE-4). What the AI reads is shaped in lib/mcp/catalog-view.ts: sizes in CENTIMETRES as people type them, prices in ₪, `costPrice` only for a role with `money`, archived rows and shades left out. Descriptions in English, data in Hebrew (DECIDE-10).

- **Dynamic registration infers native apps (`clientRegistrationDefaultApplicationType: "infer"`).** A client that names no `application_type` and returns to `http://localhost`/`127.0.0.1` (Claude Code, Cursor) is native; the default "web" refused it. A plain-http address anywhere else is still refused.

- **The AI writes through the app's own write, with its audit row in the same transaction (lib/catalog/product-write.ts, 2026-12-15, EVE-117 step 4).** `saveProduct`/`importProducts` are thin wrappers over `writeProduct`/`writeNewProducts` (PLAIN, never "use server" — `afterWrite` must not be something a browser can hand in; they read currentOrg() themselves). The tools pass `afterWrite` to write `ai.products_created` / `ai.product_updated` (one row per CALL, naming the app). `ai.connected` is written by `decideConnection` after Better Auth stored the consent, and a row that cannot be written means the app never gets its code. `ai.disconnected` comes with step 6's Settings screen.

- **What an AI may write is a fixed shape, in the person's units (lib/mcp/product-input.ts, `PRODUCT_FIELDS`/`CHANGE_FIELDS` in tools.ts).** Sizes in cm, a supplier by NAME, a category by id, label or a part only one label has. Never an id (minted), visibility (always private), the look, a composite, a flower spec or a stem count — `check:mcp-tools` lists the forbidden keys. Not creatable by AI: built-ins, a studio's supplier categories, composites and aisles (`aiCreatable`). `create_products` is all or none, refusals by index in Hebrew. An edit changes only what it names: shades are matched by name and never removed; a hand-drawn or front-panel row keeps its sizes (`simpleLook`); archived and composite rows, and a built-in's category, are Eve's alone. Cost and supplier need `money`.

- **One connection: 60 calls a minute, 10 `create_products` (lib/mcp/rate-limit.ts).** Per person AND app, not per token (tokens rotate). A fixed window in Better Auth's `auth_rate_limits` under `mcp:<kind>:<digest>` keys — no person id in a key, no new table. Over the call limit the route answers 429 with Retry-After; over the create limit the tool answers a refusal.

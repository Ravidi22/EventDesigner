---
paths:
  - "lib/ai-connections/**"
  - "lib/auth/oauth.ts"
  - "lib/auth/public-routes*.ts"
  - "app/connect/**"
  - "app/.well-known/**"
  - "app/api/mcp/**"
  - "lib/mcp/**"
---

# AI connections (MCP) — an AI app acting as one person

Claude, ChatGPT or Gemini connects to Eve through OAuth and acts AS the person who approved it, at `/api/mcp` only. Spec: docs/superpowers/specs/2026-12-15-ai-connections-mcp-design.md (12 DECIDEs); plan: docs/superpowers/plans/2026-12-15-ai-connections-mcp.md; long form: docs/decisions/ai-connections.md.

- **The OAuth server is Better Auth's `@better-auth/oauth-provider`, configured in lib/auth/oauth.ts (2026-12-15, EVE-117 step 2).** Open dynamic registration (the chat apps register themselves; a client can do nothing until a PERSON approves it), PKCE required, opaque access tokens stored hashed (no JWT plugin, so "נתק" is immediate), authorization-code + refresh grants only — never client_credentials (a token always names a person). Scopes `catalog:read`, `catalog:write` and `offline_access`, which is what keeps a connection alive after the browser session that approved it ends: without it the plugin binds the tokens to that session. The one protected resource is `<origin>/api/mcp`. **Migration 0036 (seven `oauth_*` tables) reaches production BEFORE the code** — the plugin seeds `oauth_resources` at start.

- **A browser reaches only four OAuth endpoints (lib/auth/public-routes.ts `OAUTH_ENDPOINTS`):** GET `/oauth2/authorize`, POST `/oauth2/register`, `/oauth2/token`, `/oauth2/revoke`. The consent goes IN-PROCESS through `callAuth` from `decideConnection` (lib/ai-connections/actions.ts); the plugin's client/consent admin endpoints and introspection are not found from outside. `check:auth-routes` holds both lists. Discovery is our own routes: `/.well-known/oauth-protected-resource[/api/mcp]` and `/.well-known/oauth-authorization-server[/api/auth]` (the issuer is `<origin>/api/auth`); proxy.ts lists `/.well-known` as public.

- **Sign-in is OUR /login, two-step included.** The plugin's `loginPage` is `/connect`: signed out, the proxy sends it to `/login?next=/connect?…`; signed in, /connect strips the signing parameters (`authorizeQuery`) and re-runs `/oauth2/authorize`, which lands on `/connect/consent`. Never call `/sign-in/*` with `oauth_query` — the plugin's after-sign-in resume is not used. A lost or day-old session goes back through `reconnectLogin` (lib/ai-connections/login.ts): `/login?expired=1&next=/connect?<unsigned request>` — without `expired` the proxy bounces a cookie-carrying /login to /dashboard and the request is lost. **Approving needs a sign-in under a day old** (`sessionIsFresh`, page and action).

- **The consent is tied to the BUSINESS:** `postLogin.consentReferenceId` returns the person's `organizationId`, so every consent and token carries it as `reference_id` (a person belongs to exactly one business — no picker). Who may approve is `connectRefusal` (lib/ai-connections/rules.ts): a person of a STUDIO or SUPPLIER (never a venue) whose role has `catalog`, of an open business — asked again on every /api/mcp call, because the plugin skips the page once a consent is stored. A demotion to a role without the catalog deletes the person's consents and tokens (`dropAiConnections`, lib/ai-connections/revoke.ts); a removal cascades them. Anyone else sees the reason and only ביטול, which answers the app `access_denied`. The page shows the address the approval returns to (`returnTarget`: a website by its host; loopback or a private-use scheme in full, in warning ink — never hidden), because an app's NAME is whatever it registered itself as.

- **Replays revoke the family:** reusing a code or a rotated refresh token kills every token it led to (the plugin's default, `refreshTokenReuseInterval` 0). `db:verify:ai-connections` (CI's isolation job) walks discovery → registration → approval → tokens → refresh after sign-out → revoke → replays → erase; `check:ai-connections` holds the rules.

# Plan — AI connections (MCP), round 1: creating products

Spec: `docs/superpowers/specs/2026-12-15-ai-connections-mcp-design.md` · Jira: EVE-117 · Branch: `feat/2026-12-15-ai-connections` (worktree `.claude/worktrees/ai-connections`)

Seven PRs, stacked, each green on its own. Ravid approves each step before the next starts.

## Step 1 — Better Auth 1.7.10 → 1.7.30 (this PR)

Why first: `@better-auth/oauth-provider` 1.7.30 (with `requireMcpAuth` / `createMcpProtectedRequestHandler` — the MCP side we would otherwise write) peers on `better-auth ^1.7.30`. Upgrading alone keeps a sign-in regression apart from the new feature.

Release notes 1.7.11–1.7.30 read against our code:

| Note | Us |
| --- | --- |
| `createVerificationValue` / `updateVerificationByIdentifier` may return null | Only `lib/account/verify.ts` calls `createVerificationValue`, result unused — no change. |
| Throwing from `sendVerificationEmail` no longer rejects a sign-up | Ours never throws (`sendLater`) — no change. |
| JWKS / DPoP / SCIM / MongoDB / ID-token / passkey notes | Not used. |
| `baseURL` behind a TLS proxy no longer rewritten to https | `origin` is already the public https URL (`lib/app-url.ts`) — matters for step 2's discovery; re-check there. |
| 1.7.29: two-factor enable/disable keeps the ORIGINAL session creation time | Touches `sessionIsFresh` / `sessionStartedAt` and `settleTwoStepOn`. Expected to be harmless (our freshness check reads `createdAt`, now preserved instead of reset). `db:verify:two-step` decides. |
| `getBackupCodes` runtime export | Our workaround (`symmetricDecrypt`) stays unless the export now exists; note it in the rule either way. |
| POST without body 415 fix, `getSession` fixes, revoke fixes | Bug fixes in our favour. |

Tasks:
1. `npm i -E better-auth@1.7.30` (exact pin, as today).
2. `npm run typecheck`, `npm run lint`, `npm run checks`.
3. Local Postgres (`local-postgres` skill): `npm run db:verify:two-step`, `npm run db:verify:account`, `npm run db:verify:isolation`.
4. `npm run dev` + headless: sign up, sign in, two-step on → sign in with code, sign out, forgot password page.
5. Update `.claude/rules/auth-accounts.md` where it names 1.7.10 (the `sensitiveSessionMiddleware` and `getBackupCodes` remarks). The area has no `docs/decisions/auth-accounts.md`; the rule line is the record.
6. Commit with the spec and this plan. PR → Ravid. No migration (confirm: the upgrade adds no column to the core tables — `npx auth@1.7.30 generate --diff` or read the schema check).

## Step 2 — OAuth provider (sign-in for AI apps)

- `npm i -E @better-auth/oauth-provider@1.7.30`; read its README and types in node_modules before writing.
- Configure in `lib/auth/auth.ts`: dynamic client registration ON (Gemini/Claude/ChatGPT register themselves), scopes `catalog:read catalog:write`, consent page `/connect/consent`, login page = our `/login` (two-step applies), access ≈ 1 h, refresh ≈ 30 d rotated, tokens hashed.
- Schema: the plugin's tables into `lib/db/schema.ts` → `npm run db:generate` → migration; consent rows carry `organizationId` (our addition — which business the person approved for).
- `lib/account/tables.ts` entries; `check:account-tables`.
- `/.well-known/oauth-authorization-server` and `/.well-known/oauth-protected-resource` route handlers; `proxy.ts` lets them and `/api/mcp` through; `lib/auth/public-routes.ts`.
- Consent screen (Hebrew, RTL, design system): app name, business picker for a person in several, what it may do, crew → "אין לך הרשאה לקטלוג".
- Deploy order: migration to production BEFORE the code (`live-data-changes`).

## Step 3 — `/api/mcp` and the actor seam

- `@modelcontextprotocol/sdk` + `zod` (exact pins). Read `node_modules/next/dist/docs/` on route handlers first.
- `lib/mcp/actor.ts`: an `AsyncLocalStorage<Actor>`; `currentActor()` reads it first (`lib/db/org.ts`). Filled ONLY by the MCP route after `requireMcpAuth`, rebuilt from the token's user + organisation with the same role / closed checks as `currentSession()`.
- `lib/mcp/tools/`: `list_categories`, `search_catalog` over `lib/catalog`. A fixed registry.
- Isolation cases (`lib/db/isolation/cases/mcp.ts`).
- Try from Claude Desktop against a preview deploy.

## Step 4 — writing products

- `create_products` → `importProducts`, `update_product` → `saveProduct` (read-modify-write). Ids minted server-side; never visibility/appearance/composition/flowers/builtIn.
- Audit actions `ai.connected`, `ai.disconnected`, `ai.products_created`, `ai.product_updated` (group `account`); `check:audit`.
- Per-token rate limit.
- `check:mcp-tools`.

## Step 5 — photos by link

- `sharp` as a direct dependency; `lib/files/remote-image.ts`: https only, resolved-address guard (private/loopback/link-local/metadata refused, per redirect hop, ≤ 3), sniffed type in `ALLOWED_TYPES`, ≤ 25 MB streamed, 10 s; re-encode with `LONG_SIDE.product`, metadata stripped.
- `attach_photo` → `buildKey` → driver put → `saveProduct`.
- `check:remote-image`.

## Step 6 — Settings › חיבורי AI

- The list, revoke, the owner's view of every member; the beta switch per business; the how-to for Claude, ChatGPT and Gemini with the URL to copy. Headless check of the screen.
- Built (2026-12-16): the beta switch is `AI_CONNECTIONS_BETA` — business ids or `all`, unset = nobody — read by `connectRefusal` (DECIDE-8 resolved: no migration, Ravid alone decides; docs/decisions/ai-connections.md). `ai.disconnected`; `db:verify:ai-connections` step 14; isolation cases for both actions.

## Step 7 — Beta

- Ravid's studio + one supplier, from Claude, ChatGPT and Gemini on real consumer accounts; note which plans could add the connector.
- Re-check Settings' `HOW_TO` (app/(app)/settings/ai-section.tsx) against each vendor's menus and plans on the day — ChatGPT's Developer mode and Gemini's "US, personal, English" are the likeliest to have moved (PR #57 review).
- Watch the owner's list for repeated lines of one app: registration is open, so each fresh registration of "Claude" by one person is its own consent and its own line (PR #57 review). If it gets noisy, group by app name + return host.
- `.claude/rules/ai-connections.md` + `docs/decisions/ai-connections.md`; Jira EVE-117 comments per PR, Done only after the last merge.

# AI connections (MCP) — round 1: creating products

2026-12-15 · defined with Ravid · Jira: EVE-117 (epic EVE-3)

> Ravid: "I want to be able to connect an AI MCP, for ease the creation of products."

A studio or a supplier connects the AI they already chat with — Claude, ChatGPT or Gemini, on the web or desktop — to Eve once (a "Connect" button, Eve's own sign-in, approve). From then on they hand the AI a supplier's price list, a product page or a few photos and say "add these to my Eve catalog". The AI reads the categories and the existing catalog, then creates (or edits) the products, which appear in /catalog like any other row.

Round 1 is the catalog only. Events, quotes, venues and clients are later rounds on the same connection.

## §0 What exists

| Piece | Where | What it gives us |
| --- | --- | --- |
| The tenant seam | `lib/db/org.ts` `currentActor()` / `currentOrg()` | Every action asks it; reads the cookie session only. `scriptOrg` is a module-level variable — fine for one CLI process, **wrong for concurrent requests**, so it is not the model for the AI seam. |
| Session | `lib/auth/session.ts` `currentSession()` (React `cache`, reads `headers()`) | The one seam to Better Auth (ADR-10). |
| Better Auth | `lib/auth/auth.ts`, **1.7.10** pinned | Has no OAuth-provider plugin. `@better-auth/oauth-provider` (1.7.30) needs `better-auth ^1.7.30` → an upgrade first. |
| One product | `lib/catalog/actions.ts` `saveProduct` (l.176) | Validates (`assertProduct`, `productProblem`), refuses built-in / supplier-only categories for a studio, refuses another org's id, writes row + shades in one transaction, drops any image URL the org did not upload (`ownedFileUrl`). Returns `{ error }` for a user-correctable refusal. |
| Many products | `importProducts` (l.477) | The CSV import: all-or-nothing in one transaction, same refusals. |
| Product shape | `lib/catalog/types.ts` `Product` (l.715) | name, category, layer, dimensions, `categoryFields`, spec, unitPrice/priceUnit, costPrice, supplierId, stockKind/Qty, styleTags, variants (shades), imageUrl, appearance, visibility. |
| Categories | `lib/catalog/categories.ts` | The registry; a structured field exists only where it multiplies quantities. The plan symbol and the 3D model are derived from category + fields — the AI never draws. |
| Roles | `lib/team/types.ts` l.43 | owner / designer: `catalog: true`; crew: `catalog: false`. |
| Files | `lib/files/` — `keys.ts` (`buildKey`, `ALLOWED_TYPES` jpg/png/webp/avif, `MAX_BYTES` 25 MB), `owned.ts`, `copy.ts` (server-side fetch → put, the marketplace's precedent) | The browser re-encodes every photo before upload (`shrink.ts`, `"use client"`): EXIF rotation applied, metadata — GPS included — dropped, long side capped (`shrink-rules.ts` `LONG_SIDE.product`). **A server-side download skips that**, so round 1 adds a server equivalent. `sharp` is in node_modules only transitively. |
| Audit | `lib/audit/types.ts` `AuditAction` | Owner-only log; `check:audit` scans coverage. |
| Isolation | `lib/db/isolation/cases/` + `db:verify:isolation` (CI) | Another business calls every action with this one's ids. |
| Account registry | `lib/account/tables.ts` (`check:account-tables`) | Every new table needs an entry; secrets never exported. |
| Edge | `proxy.ts` (Next 16), `lib/security/headers.ts` | The new routes must pass the proxy and keep the security headers. |
| Jira | — | No task existed. EVE-63 (llms.txt) is unrelated. |

## 1. The definition

- **An AI connection** is an OAuth 2.1 grant: one PERSON of one BUSINESS lets one AI app act **as them**, through Eve's MCP endpoint only. It sees and does exactly what that person may do in the app — same role, same business, refused when the business is closed.
- **The MCP endpoint** is `POST /api/mcp` (Streamable HTTP, stateless). It is the ONLY place an AI token is honoured. Server actions keep accepting the cookie and nothing else, so a leaked AI token cannot close a business, delete a venue or reach money.
- **A tool** is a thin wrapper over an existing `lib/catalog` function. Tools never write SQL of their own; every rule `saveProduct`/`importProducts` enforce holds for the AI for free.

## 2. Data model

New tables (from `@better-auth/oauth-provider`'s schema, through a generated migration — never `db:push`):

| Table | Stored | Notes |
| --- | --- | --- |
| `oauth_clients` | client id, name, redirect URIs, how it registered (dynamic registration / metadata document) | The AI apps (claude.ai, ChatGPT…). Not per-tenant. |
| `oauth_consents` | user id, organization id, client id, scopes, created | "Person X let Claude in, for business Y". Revoking deletes it and its tokens. |
| `oauth_access_tokens` / refresh tokens | **hashed** token, user id, organization id, client id, scopes, expiry | Never exported, never logged. Access ≈ 1 h, refresh ≈ 30 days, rotated. |

`lib/account/tables.ts`: entries for each — reached by the user / organisation, export takes consents (client name, date, scopes) and **no token column**, erased with the organisation.

**Derived, not stored:** "made by AI" — no column. Products created by the AI are ordinary rows (DECIDE-5). Which connection made a change is in the audit row, not on the product.

Scopes (round 1): `catalog:read`, `catalog:write`. A crew member is offered neither (their role has `catalog: false`); the consent screen says so instead of granting a useless connection.

## 3. Behaviour per surface

### The connection (who sees it: the person connecting)

1. In the AI app: Claude "+" → Add custom connector; ChatGPT Settings → Apps/Connectors; Gemini Settings → Connected Apps → Add a custom app. Paste `https://<domain>/api/mcp`. (Phone apps use a connector added on the web; none of the three adds one from the phone.)
2. The AI app discovers Eve's OAuth endpoints (`/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server`), registers itself, and opens Eve's sign-in. Two-step sign-in applies (it is the normal sign-in).
3. **Consent screen** (Hebrew, RTL, Eve's design system): "Claude מבקש גישה לקטלוג של <business>: לקרוא מוצרים, ליצור ולערוך מוצרים. לא יוכל למחוק." Approve / cancel. A person in several businesses picks which one.
4. Back in the AI, the tools appear.

### The tools (who sees them: the AI)

| Tool | Wraps | Notes |
| --- | --- | --- |
| `list_categories` | `categories.ts` | id, Hebrew label, English gloss, layer/places, required dimensions, the category's own fields with types and units, whether the caller may create in it (built-in / supplier-only filtered by org kind). |
| `search_catalog` | `fetchProducts` + filter | By text / category; returns id, name, category, size, price, shades, image yes/no. So the AI can avoid duplicates and find what to edit. Archived rows excluded. |
| `create_products` | `importProducts` (1–100 rows) | One shape for one or many. All-or-nothing. A refused row is answered by its index and reason (Hebrew), not thrown. |
| `update_product` | `saveProduct` | Read-modify-write: the tool loads the row, applies only the fields given, saves. Shades replaced only if `variants` is given. |
| `attach_photo` | new `lib/files` server path → `saveProduct` | `{ productId, imageUrl, variantId? }`. See photos below. |

Input fields in round 1: name, category, dimensions (cm, whole numbers — heights in cm like everywhere), `categoryFields`, spec, unitPrice + priceUnit, costPrice, supplierId (must be the org's own supplier), stockKind/stockQty, styleTags, variants (name + colour). Never: id (minted server-side, UUIDv4), visibility (always private), appearance, composition, flowers lines, builtIn, source*, archived.

Tool descriptions are English (models follow them better); every value and refusal the user reads is Hebrew. All tools carry MCP annotations: the reads `readOnlyHint`, the writes `destructiveHint: false`, `idempotentHint: false`.

### Photos

`attach_photo` downloads a public image URL into the org's own files:

- `https:` only; the host resolved and refused if private, loopback, link-local or metadata (SSRF); no redirects to such hosts (re-checked per hop, max 3).
- Content-type must be in `ALLOWED_TYPES`, checked by sniffing the bytes, not trusting the header. ≤ 25 MB, streamed with a cap; 10 s timeout.
- Re-encoded server-side with `sharp` (added as a direct dependency): EXIF rotation applied, ALL metadata dropped, long side capped by `LONG_SIDE.product` — the same rules as `shrink-rules.ts`, imported from there.
- Stored under `<org>/product/<uuid>.<ext>` by `buildKey`, then set through `saveProduct` (so `ownedFileUrl` and `removeReplacedFile` keep working).
- A photo pasted into the chat cannot be handed to Eve by the AI; it is added in Eve's drawer as today. The tool description says so, so the AI tells the user rather than inventing a URL.

### /catalog (who sees it: the studio)

Nothing new. AI-made rows are ordinary private rows (DECIDE-5).

### Settings › חיבורי AI (who sees it: every business member with a connection; the owner sees all)

- A list: app name, who connected it, when, last used, what it may do. "נתק" revokes at once (consent + tokens deleted).
- The owner sees every member's connections and can revoke any; a designer sees their own.
- Empty state explains how to connect, with the endpoint URL to copy and a short how-to for Claude, ChatGPT and Gemini.
- Shown only to businesses with the beta switched on (DECIDE-8).

### Audit log

New `AuditAction`s, all in group `account`: `ai.connected`, `ai.disconnected`, `ai.products_created`, `ai.product_updated` — one row per tool call, naming the app and the count, not one row per product.

### Client-facing surfaces

None. `/api/mcp` and the consent screen are studio-side; `check:costs` does not list them. Nothing an AI writes reaches a client except through the normal catalog → design → quote path.

## 4. The seam (how the AI acts as a person)

- `/api/mcp` verifies the bearer token (oauth-provider), loads `{ userId, organizationId }`, rebuilds the actor the way `currentSession()` does (role from membership, closed-business check), and runs the tool inside an `AsyncLocalStorage` scope.
- `currentActor()` reads that scope first. Outside `/api/mcp` the scope is always empty, so every other entry point behaves exactly as today. No module-level state.
- Only tools listed in the MCP registry can be reached — never "call any server action".
- Rate limit per token (Better Auth's limiter or a simple per-token window): 60 calls/min, `create_products` 10/min.
- Next 16: read `node_modules/next/dist/docs/` for route handlers and `proxy.ts` before writing the route; the `/.well-known/*` routes and `/api/mcp` must not be sent to `/login` by the proxy.

## 5. Checks

| Check | Holds |
| --- | --- |
| `check:mcp-tools` (new, `lib/mcp/tools.check.ts`) | Every tool's input schema omits id/visibility/appearance/composition/flowers/builtIn; every write tool wraps a `lib/catalog` function; annotations set. |
| `check:remote-image` (new) | The URL guard refuses private / loopback / link-local / metadata hosts, non-https, bad types; the sniffer refuses an HTML page served as `image/jpeg`. |
| `db:verify:isolation` (CI) | New cases: business B's token calls every tool with business A's product ids → refused / nothing; a crew token is refused writes; a closed business's token refused. Positive control: A's own token succeeds. |
| `db:verify:ai-connection` (new, CI isolation job) | Connect → token → create 3 products → update one → attach a photo (local driver) → revoke → the token is dead. |
| `db:verify:two-step` | Re-run after the Better Auth upgrade (its 1.7.10 workaround — `getBackupCodes` — may change). |
| `check:account-tables`, `check:audit`, `check:actions`, `typecheck` | As always. |

## 6. Build order (each step a PR with green CI)

1. **Better Auth 1.7.10 → ≥ 1.7.30.** Nothing else. Re-run `db:verify:two-step`, `db:verify:account`, sign-in/out by hand.
2. **The OAuth provider.** `@better-auth/oauth-provider` configured; tables + migration (production migrated BEFORE the code — `live-data-changes`); `tables.ts` entries; the `/.well-known` routes; the Hebrew consent screen. Nothing exposed yet.
3. **`/api/mcp` + the seam.** The `AsyncLocalStorage` actor, `@modelcontextprotocol/sdk` + `zod`, `list_categories` and `search_catalog`. Isolation cases. Try it from Claude Desktop against a preview.
4. **Writes.** `create_products`, `update_product`, audit actions, rate limit, `check:mcp-tools`.
5. **Photos.** `sharp`, the URL guard, `attach_photo`, `check:remote-image`.
6. **Settings › חיבורי AI** + the beta switch.
7. **Beta**: Ravid's studio and one supplier, from Claude, ChatGPT and Gemini (each on a real consumer account, to confirm which plans can add a connector). Record the lasting decisions in a new `.claude/rules/ai-connections.md` (paths `lib/mcp/**`, `app/api/mcp/**`, `app/(app)/settings/**/ai*`) and `docs/decisions/ai-connections.md`.

## 7. DECIDE list

1. **OAuth, not API keys; for everyday chat apps, not developers** (Ravid: recommendation; 2026-12-15: "from their day AI like Gemini, Claude or ChatGPT — not only developers"). One URL serves every MCP-capable AI. What the consumer apps require, and therefore what Eve MUST support: a remote HTTPS endpoint, Streamable HTTP, OAuth 2.1 with **Dynamic Client Registration** (Gemini asks for manual client credentials without it) and the protected-resource metadata. Vendor limits as of 2026-12 (they change; re-check at beta): Claude — Pro/Max/Team, Free unclear; ChatGPT — Business/Enterprise sure, Plus unclear; Gemini — personal US accounts, English setup only, which today excludes most Israeli users. Developer tools (Claude Code, Codex, Gemini CLI, Cursor) work with the same URL as a side effect.
2. **Studios and suppliers** (Ravid: recommendation). Suppliers' price lists are the biggest win; venue-owner members get it through the same actor rules. Clients never.
3. **Photos by public URL, re-encoded on the server** (Ravid: recommendation). Pasted chat images stay a drawer task.
4. **Create and edit, never delete or archive** (Ravid: recommendation).
5. **AI-made products land straight in the catalog, private, with NO "made by AI" mark** (Ravid: "create by AI isn't necessary"). No column, no badge; the audit log records which connection made them.
6. **The AI may set client price and cost price.** Owner and designer have `money: true`; cost never reaches a client surface (`check:costs` unchanged).
7. **Out of round 1:** composites, flower stem lines, the shape/element editor, `appearance`, publishing to the marketplace, events/quotes/venues/clients.
8. **Beta switch per business** (Ravid: recommendation). Ravid's studio first.
9. **Tokens honoured only at `/api/mcp`**; the actor through `AsyncLocalStorage`, never module state; a fixed tool registry.
10. **Tool descriptions in English, everything a person reads in Hebrew.**
11. **Ids minted server-side**; the AI never names a new row's id (a chosen id is how another studio's row gets targeted — QA PR-13).
12. **Batch limit 100 rows**, all-or-nothing, like the CSV import.

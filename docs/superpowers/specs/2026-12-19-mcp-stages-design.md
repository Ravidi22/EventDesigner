# AI connections, round 2 — the whole studio through MCP (stages 1–4)

Ravid, 2026-12-19: "the MCP has too little information for the AI to create and do detailed things — do stages 1–4". Round 1 (EVE-117, spec 2026-12-15-ai-connections-mcp-design.md) was the catalog only. This round lets a connected AI read events, venues, drawings, packing lists and quotes, create and edit events, and place and dress things in a drawing — always as the person who connected it, through the app's own lib/ functions.

## §0 What exists

- `/api/mcp` (app/api/mcp/route.ts) runs each call as the token's person (`runAsAiConnection`); the tools are a fixed registry, `TOOL_SCOPES` in lib/mcp/tools.ts, filtered by the token's scopes. Five tools: `list_categories`, `search_catalog`, `create_products`, `update_product`, `attach_photo`.
- Scopes `catalog:read`, `catalog:write`, `offline_access` (lib/auth/oauth.ts `AI_SCOPES`); approval lines in lib/ai-connections/rules.ts `SCOPE_LINES`.
- Writes go through PLAIN write functions with an `afterWrite(tx)` that records the audit row in the same transaction (lib/catalog/product-write.ts).
- The drawing: ONE `design_documents` row per event version (lib/studio/actions.ts). `saveDocument` is last-write-wins; the studio loads the drawing once and never re-reads it (app/(app)/studio/studio-screen.tsx, `SaveQueue`). A version is minted only by `sealDocument`.
- The drawing's ONE reducer: `apply(doc, action)` (lib/design-document/actions.ts) — `addTable`, `addPlacement`, `applyToTables`, `setTableChair`, `setTableSetting`, `setChairRows`, `hangOverTables`, `moveMany`, `removeTable`, `removePlacement`…
- Zones resolve to polygons in mm (lib/events/plan.ts `eventPlan`); the packing list and quote are pure reductions over the drawing with an injected lookup (lib/outputs/aggregate.ts, quote.ts, quote-sections.ts), wired to the BROWSER's catalog cache in lib/outputs/lookup.ts.
- The quote draft stores only the designer's choices (lib/quotes/layout.ts `QuoteLayout`); the lines are derived from the drawing.

## 1. The definition

An AI connection is the person, through a narrower door. Each tool is one sentence a designer would say ("what's on Friday?", "put 30 round tables of 10 in the hall", "a centrepiece on every other table", "add הובלה 1,500 ₪ to the quote"), turned into the same reducer action, the same save and the same audit row the screens make. The AI never sends coordinates it computed or a whole document — it names a zone, a layout and catalog rows, and Eve places them.

## 2. Tools

### Stage 1 — the catalog, completed (`catalog:read` / `catalog:write`)

| Tool | Scope | What |
| --- | --- | --- |
| `search_catalog` | read | + `offset`; each product now carries everything the AI can write: count fields, stock kind and count, style tags, supplier name (money roles), each shade's colour and own price |
| `list_categories` | read | + where an item of it stands (`placement`), other names for it (`aliases`), up to three of the business's own rows (`examples`) — see §8 |
| `get_product` | read | one product in full, photo addresses included |
| `find_duplicates` | read | groups of live products that look like the same thing (same normalised name in one category, or one name containing the other with sizes within 5%) |
| `list_suppliers` | read, money | name, contact, phone, what they supply, how many products |
| `create_supplier` / `update_supplier` | write, money | name, contact, phone, supplies, note — never archive |

### Stage 2 — reading the studio (`events:read`, studios only)

| Tool | What |
| --- | --- |
| `list_events` | events by date range / words / status: name, date, time, setup day, venue, zones, guests, type, status |
| `get_event` | one event: the above + clients and contacts (name, phone — never ת.ז or billing), setup-day logistics, palette, quote state |
| `get_event_design` | the drawing as a LIST: tables by number (row, seats, seated, chair, what stands on it, zone), free items (row, count, layer, zone, over which table), chair blocks, stages; with the ids the write tools take |
| `get_packing_list` | what goes out: rows × count × unit, with derived counts (candles, stems) and composite parts |
| `list_venues` / `get_venue` | venues the business can open; one venue's zones (name, size, area), fixed features, ceiling heights |
| `get_quote` | money roles: the draft's choices, the catalog sum per section, the issued quote (when, total, version) and whether the drawing changed since |

### Stage 3 — writing events (`events:write`, studios only)

| Tool | What |
| --- | --- |
| `create_event` | client name (+ clients/contacts: name, phone), date, time, type, guests, venue and zones by NAME, setup date; seeds its drawing (the venue's default tables) |
| `update_event` | the same fields; never status (confirm / lost / archive), never ת.ז or billing |
| `set_setup_day` | load time/from, arrival, teardown, transport, site contact |

### Stage 4 — writing the drawing and the quote draft (`events:write`, studios only)

| Tool | What |
| --- | --- |
| `place_items` | catalog rows into a zone by layout: `grid` (rows × columns, or "fill" with a gap), `row` (a line along the zone's top/bottom/start/end edge), `centre`, `at` (cm from the zone's top-left); tables take seats and a chair; chairs can be a block in rows; a ceiling item can hang `over: "each_table"` |
| `dress_tables` | items onto tables (all, by number, or a pattern: alternate / checker / rows / columns / same type), add or replace; a table's chair; a saved place setting |
| `move_items` | tables by number / items by id: by an offset in cm, or to a layout spot in a zone; a turn |
| `remove_items` | tables by number / items by id — locked ones are never touched |
| `undo_last_change` | puts the drawing back as it was before this connection's last change |
| `update_quote_draft` | money roles: title, price mode, agreed total, extras, gifts/hidden lines, notes — never issue |

## 3. Data model

Nothing new is stored. No migration.

| Thing | Stored / derived |
| --- | --- |
| A drawing's revision | DERIVED: `<version>:<updatedAt ms>` of its current row, returned with `StoredDocument` |
| "Before the AI's change" | the existing seal: the drawing is sealed (a version) before every AI change; the audit row names that version |
| Undo | DERIVED from the newest `ai.design_changed` audit row of this connection and event |
| New audit actions | `ai.supplier_saved`, `ai.event_created`, `ai.event_updated`, `ai.design_changed`, `ai.quote_draft_saved` |

## 4. Behaviour per surface

- **The studio (1a):** `saveDocument(eventId, content, since?)` — with `since`, a save onto a drawing whose revision moved answers `{ conflict }` with the current drawing instead of writing. The studio passes the revision it last saw; on a conflict it loads the newer drawing (one undo entry back is lost — at most the last half-second of an edit) and says "השרטוט עודכן ממקום אחר — נטען מחדש". Two devices in one meeting stop overwriting each other the same way. Every other caller (seed, clear, proposals, scripts) keeps last-write-wins.
- **The AI's design write:** read (with revision) → seal → apply the actions with `apply()` → save with `since` → audit. A conflict is refused in Hebrew ("השרטוט השתנה הרגע — קראו אותו שוב").
- **Packing list and quote for the AI** run the SAME pure functions as /outputs, with the lookup built from the business's rows by an EXCLUSIVE `withResolved` (no fallback to a shared cache — a server process serves many businesses).
- **Client-facing:** nothing here reaches /present, the portal or a 3D link; `get_quote` and money fields only for `ROLE_CAPABILITIES[role].money`.

## 5. Checks

- `check:mcp-tools` — the registry (every tool's scope, nothing deletes but `remove_items` on a drawing), the forbidden keys, the views, duplicates, the layouts, the design summary.
- `db:verify:ai-connections` — 7c ChatGPT's confidential client; a walk through each stage against a real database: an event created, its drawing laid, dressed, moved, removed and undone, a studio save with a stale revision refused, packing list and quote read, isolation from another business.
- `db:verify:isolation` — no new server action is exported (the tools are not actions).

## 6. Build order (stacked PRs)

1. Stage 1 + the ChatGPT regression walk.
2. Scopes `events:read` / `events:write` + Stage 2.
3. Stage 3.
4. The revision guard (studio) + Stage 4.

## 7. DECIDEs

1. **(Q1 → a)** A drawing changed elsewhere is never overwritten silently: the studio reloads it.
2. **(Q2 → a)** Every AI drawing change seals the drawing first; `undo_last_change` restores it.
3. **(Q3 → a)** The AI says WHERE in words (zone + layout + optional cm); Eve computes positions.
4. **(Q4 → a)** Tables, free-standing floor items, ceiling items, table dressing, chair blocks. Not stages built from decks, curtains on rails, rugs laid over surfaces, ceiling cloths, aisles, composites — those stay hand-drawn; `place_items` refuses them by name.
5. **(Q5 → a)** Move and remove allowed in a drawing; locked items are skipped. The catalog still has no delete (round 1's DECIDE-4 stands).
6. **(Q6 → a)** The whole quote DRAFT; issuing stays a person's click.
7. **(Q7 → a)** Names and phones, never ת.ז or billing — written OR read.
8. **D1** Two new scopes, `events:read` and `events:write`. A connection approved before this round keeps the catalog only; to get the rest, remove the connector in the AI app and add it again (the app registers anew with the new scopes).
9. **D2** Event tools are registered only for a STUDIO; a supplier's connection keeps the catalog tools.
10. **D3** Venues are read-only for the AI.
11. **D4** One audit row per call naming the app; 20 drawing changes a minute per connection; four stacked PRs; no migration.
12. **D5** The drawing is read as a list, not coordinates — positions only as "zone" and "near table N".

## 8. As built (2026-12-19)

All four stages built on `feat/2026-12-19-mcp-stages`, one commit each; the long form is docs/decisions/ai-connections.md under "Round 2". Where the build differs from the text above:

- **`atCm` (D5).** The drawing is still read as a list, but each table and item also carries `atCm` — cm from its zone's top-left corner — and `place_items` / `move_items` take points in the same frame. "Near table N" alone could not say "the corner by the bar".
- **Category descriptions are derived**, not hand-written: `list_categories` adds where an item stands (`placementOf`), aliases and a few real examples from the business's own rows.
- **The resource row seeds in "merge" mode** (found by the verify walk): without it the new scopes never reached a token.
- **The studio's clash reload loses the edit that clashed** — the trade for never writing over a change made elsewhere.
- **Not guarded:** an outputs screen open on the event autosaves its own copy of the quote draft (last write stands).
- **Stage 4, narrower than §2's table** (PR #94 review, recorded rather than built): `dress_tables` takes all tables, numbers or a zone — no alternate / checker / rows / columns / same-type patterns; `move_items` moves to a point in a zone — no offset in cm and no turn; `place_items`' `row` is one line across the zone at a distance from its top edge (`rowYCm`) — not along a named edge; a ceiling item over each table is `dress_tables`' job, not `place_items`' `over: "each_table"`; `update_quote_draft` has no title of its own (the quote's title is the event's name and type). Each is a follow-up when a real conversation asks for it.
- **After review (2026-12-20):** `events:write` arrives with stage 3, not stage 2; the layouts keep the wall margin in row and centre too; `move_items` holds a move like `at`. The long form: docs/decisions/ai-connections.md, "The review round".

# The client side, phase 2: opened items, prices, templates, pinned comments (EVE-212)

Version 1.0 | 2026-12-28 | **Spec only. No code yet.** Builds on [2026-10-16 client side](2026-10-16-client-side-design.md) (phase 1, built). Its sibling is [2026-12-28 seating](2026-12-28-seating-design.md) (EVE-213). The portal tabs in §4.2 hold both. Each **DECIDE** in §9 is a product call. Ravid answered the large ones on 2026-12-28 (1a, 2b, 3, 4, 5a, 12a). The rest carry a recommendation he can overturn.

Ravid, 2026-12-28 (his list): *"צריך לעבוד בכללי על הצד של הלקוח — יכולות הצעת שינוי בסקיצה, בניית סקיצה, פתיחת חשבון מהמעצב, נותן להם אפשרות לשחק עם הסקיצה ועם הקטלוג שלו לפי בחירתו."*

Ravid's answers (final):

- **1a.** Before this round starts, he tries today's share flow himself (drawer → "שיתוף עם הלקוח" → link → join → propose → review). This is the **prerequisite** (step 0 in §7). Whatever he finds is fixed first.
- **2b.** The client works with the tables and also with the items the designer **opens** to them. Items open by catalog category, with an exception per item.
- **3.** Prices are **configurable**. The designer decides whether this client sees prices. The client may see only the client price, never cost, margin or stock.
- **4.** The client can start from (a) an empty hall the designer shares, and/or (b) **templates** the designer offers. A template is built from the guest count and the venue's limits ("areas where a table cannot be put"). Either way the result reaches the designer as a proposal, as it does today.
- **5a.** Comments are pinned to a spot on the sketch. They have replies and run both ways (designer ↔ client). Each comment notifies, and a thread can be resolved.
- **12a.** Every new action gets an MCP route, or a written reason why it has none (§5).

---

## 0. What exists (verified in the code, 2026-12-28)

| Piece | Where | What it does today |
| --- | --- | --- |
| Sharing | `lib/events/client-actions.ts` (`shareEventWithClient`, `regenerateClientInvite`, `emailClientInvite`, `setEventClientRole`, `unshareEventClient`), UI `app/(app)/dashboard/client-access-card.tsx` | Creates a client `users` row (`kind: "client"`, no org, pending, hashed token) and an `event_clients` row (`role` editor\|viewer, schema.ts ~1100). The link is `/join/<token>`, copied, sent by WhatsApp or mailed. |
| Client scope | `lib/client-portal/actions.ts` (`sharedEvent`, every read is a JOIN on `event_clients`) | A client sees only the events shared with them. A closed studio is filtered out (`notClosed`). |
| Client page | `app/client/events/[id]/client-sketch.tsx` (722 lines) | The studio's real `CanvasStage` with `activeLayer = editing ? "tables" : null`. Only tables take the pointer. The editor has duplicate, remove and add-a-table-type (`tableTypes`), plus seats, number and "ללא מספור". The 3D view is under `scene/`. |
| Proposals | `sketch_proposals` (schema ~1737: `base`, `content`, `revision`, `status` draft\|submitted\|resolved\|withdrawn, `accepted`/`rejected` keys); `startProposal` / `saveProposal` / `submitProposal` / `withdrawProposal` / `discardProposal` | A client edits a COPY of the drawing. A draft is rebased on read (`rebaseDraft`). A submitted proposal never is. |
| The delta engine | `lib/design-document/delta.ts` (`check:delta`) | `diffDocuments` / `mergeChanges` / `rebaseDraft` compare **tables only** (`TABLE_ASPECTS`: type, size, position, rotation, seats, seated, number, numbered) and a block's number (`GroupChange`). `ASPECT_FIELDS` is the permission filter's guarantee: a field not listed is never copied from a proposal. |
| The filter | `sanitize()` in `lib/client-portal/actions.ts` | Re-derives every save as `merge(base, base, sent)`. It drops a table type that is not the studio's and an added table whose dressing or place setting names anything the base does not already use. |
| Review | `lib/proposals/actions.ts` (`fetchSubmittedProposal`, `fetchPendingProposals`, `resolveProposal`), `proposal-review.tsx`, `components/sketch-delta.tsx`, `lib/proposals/marks.ts` | Ghost + arrow for a move, halo for an add, alert ghost for a remove, a tag for seats and number. Approval is ONE `loadDocument` history entry. |
| Client catalog | `clientCatalog` in `lib/client-portal/reads.ts` (~98): the rows the drawing uses plus `WHOLE_CATEGORIES` (tables, chairs, stages + stage pieces), each through `clientProduct` (`safe-product.ts`, an ALLOW-list, `check:client-product`) | No price, cost, supplier or stock ever reaches a client. |
| The cost wall | `CLIENT_FACING` + `FORBIDDEN` in `lib/suppliers/cost-boundary.ts` (`check:costs`) | Scans app/client, lib/client-portal, lib/proposals, lib/notifications, lib/scene… for `costPrice`, `cost_price`, the cost-side imports, the margin and procurement. It does **not** forbid `unitPrice`: today the client price is kept out by the allow-list, not by the scan. |
| Notifications | `notifications` (row per recipient), `lib/notifications/types.ts` (kinds `proposal.submitted`, `proposal.resolved`, `client.joined`, `event.shared`…), `write.ts` (`notify`, `studioRecipients`, `eventClientRecipients`), email by group (`EMAIL_GROUP`, `proposals` group mails both sides) | The bell polls every 60 s. |
| Venue limits | `lib/venues/structure.ts` `FeatureKind` (pool, stage, bar, structure, column, plant, stairs, ramp, seating, fountain, pergola, screen, item, table…), `lib/venues/zone.ts` (`ZoneKind` hall/canopy/open/service, `ZoneCapacity.seated/standing`), `lib/studio/collide.ts` (walls and every floor thing hold each other off, `MAY_OVERLAP` exceptions), `lib/studio/proximity.ts` (`Product.clearanceMm`), `lib/venues/door-swing.ts`, the venue's default tables (`lib/venues/venue-table.ts`, `EventPlan.layoutTables`), saved sketches (`sketch_templates`, `adoptSketch`), `orderedNumbering` (groups.ts) | There is **no area that says "no tables here"**. A dance floor in a sketch is a rug-like placement (`dance-floors`), and rugs may lie under tables (`MAY_OVERLAP`). Neither a service path nor an emergency exit is modelled. |
| The issued quote | `issued_quotes` (one per event: `layout` QuoteLayout, `total`, `documentVersion`, `designDocumentId`), the client view of `QuoteDocument` (outputs) | The client gets the PDF only. `quote_drafts` must never be read as a sent quote (rules/outputs-documents.md). |
| AI | `lib/mcp/tools.ts` `TOOL_SCOPES` (catalog + events tools), `connectRefusal` | Only people of a studio or supplier connect. A client or a venue never connects. |

The phase-1 spec's roadmap (§6) listed "comments pinned on the plan" as #4 and the quote page as #3. This round builds #4 and the quote **view** half of #3. The client's "אישור" button is DECIDE 14.

---

## 1. The definition

**The client plays with more than the tables. The designer still approves everything.**

1. **Opened items.** The designer opens parts of **their own catalog** to this event's client: whole categories (e.g. מרכזי שולחן, פרחים, מפות, שנדליירים), with exceptions per item ("all centrepieces but the crystal one"; "only these two chuppahs"). In the proposal editor the client can then swap, add, move and remove those items. Anything the designer did not open is never touchable, even when it stands on the plan.
2. **Prices, if the designer says so.** Per event, one of three: **off** (default; today's portal), **the quote** (the ISSUED quote shown as a page), or **the quote + item prices** (each opened item's client price in the picker, and an *estimated* change of the proposal at list price). The client price only. Cost, margin, stock and supplier never cross.
3. **A start of their own.** When the designer allows it, the client starts a proposal from an **empty hall** or from a **template**. A template is a table layout generated from the guest count, the venue's limits and the table types the designer offered. It is still a proposal: the designer reviews it as a "new layout" (§4.4).
4. **Pinned comments.** Either side drops a numbered pin on a spot, a table or an item and writes. The other side gets a bell (and a mail, within limits) and replies in the thread. Either side marks it resolved. Viewers may comment too (DECIDE 9).
5. **The rule does not move:** a client never writes `design_documents`. Opened items, prices and templates all go through the proposal and the delta filter. Comments are their own rows and never touch the drawing.

---

## 2. Data model

Every new table needs an `lib/account/tables.ts` entry (`check:account-tables`). Every migration is generated (`db:generate`) and reaches **production before the code that reads it** (Ravid runs `db:migrate:prod`; skill `live-data-changes`). Each build step in §7 ships its own migration.

### 2.1 `event_client_access`: what this event's client may do (new, one row per event)

| Column | Type | Stored / derived | Notes |
| --- | --- | --- | --- |
| `event_id` | uuid PK → events (cascade) | stored | Absent row = the defaults: tables only, prices off, no templates, empty-hall start off. |
| `organization_id` | uuid | stored | The studio (ADR-2). |
| `open_categories` | text[] default `{}` | stored | Category ids, each checked against `CLIENT_OPENABLE` (§2.4) on write. `tables` is always open and never stored. |
| `open_items` | uuid[] default `{}` | stored | Product ids opened **inside a closed category** (the "only these two chuppahs" case). |
| `closed_items` | uuid[] default `{}` | stored | Product ids closed **inside an open category**. |
| `prices` | text default `'off'` | stored | `'off' \| 'quote' \| 'items'` (DECIDE 3). |
| `start` | jsonb `ClientStart` null | stored | What the client may start from: `{ emptyHall: boolean, templates: TemplateOffer \| null }` (§3.3). Null = neither; the client always forks the designer's drawing, as today. |
| `updated_at`, `updated_by` | | stored | |
| *is this product open?* | | **derived** | `isOpenFor(product, access)` (lib/client-portal/openable.ts): category in `CLIENT_OPENABLE` and ((category open and the product not in `closed_items`) or the product in `open_items`). Not archived. Every variant (shade) of an open product is open (DECIDE 5). |
| *the client's catalog* | | **derived** | `clientCatalog` = used rows + `WHOLE_CATEGORIES` + every open row, each through `clientProduct` (unchanged: no price). |
| *the client's price list* | | **derived** | `clientPrices(products, access)` (§3.2): `{}` when `prices = 'off'`. |

**Studio default (DECIDE 2):** one column `studio_settings.client_access_default jsonb` (the same shape minus the event id). It seeds an event's row the first time the event is shared. "שמירה כברירת מחדל" in the card writes it. Nothing else reads it.

### 2.2 `sketch_comments`: pinned threads (new)

| Column | Type | Stored / derived | Notes |
| --- | --- | --- | --- |
| `id` | uuid PK | stored | |
| `organization_id` | uuid | stored | The event's studio, also for a client author (as `notifications` does). |
| `event_id` | uuid → events (cascade) | stored | |
| `thread_id` | uuid → sketch_comments (cascade) null | stored | Null = this row IS a thread (the pin). Set = a reply in that thread. A reply to a reply is not a thing. |
| `anchor` | jsonb null | stored (root only) | `{ at: Point, tableId?: string, placementId?: string }`. `at` is where the pin was dropped, in room mm. `tableId` / `placementId` is the thing it was dropped ON (hit-tested at drop). |
| `body` | text | stored | 1–2000 chars, trimmed. Plain text only, links not linkified (DECIDE 10). |
| `author_id` | uuid → users (set null) | stored | Set null on erase; reads as "לקוח/ה לשעבר" / "חבר/ת צוות לשעבר" (lib/account/words.ts). |
| `author_side` | text `'studio' \| 'client'` | stored | A fact about who wrote it, needed after the author is erased. |
| `resolved_at`, `resolved_by` | | stored (root only) | Null = open. Either side may resolve or reopen. |
| `edited_at`, `deleted_at` | | stored | Authors edit or delete their OWN message. A deleted root that has replies keeps its place and reads "ההודעה נמחקה". |
| `created_at` | | stored | |
| *pin number* | | **derived** | The order of the event's roots by `created_at`: 1, 2, 3… A deleted thread keeps its number, so no pin is ever renumbered. |
| *where the pin stands* | | **derived** | `pinPoint(anchor, doc)`: the anchored table or placement's CURRENT position plus the drop offset, so a pin follows its table when the table moves. If the thing is gone, it falls back to `at` and is marked "הפריט הוסר". |
| *unread* | | **derived** | From the person's own notifications (`comment.added` with `payload.threadId`), never a second read-state table. |

Indexes: `(event_id, created_at)`, `(thread_id)`.

### 2.3 Venue limits: the "no tables here" area (new venue feature kind; one field in the drawing)

| What | Where | Stored / derived |
| --- | --- | --- |
| **`keep-clear` feature** (שטח פנוי משולחנות) | `FeatureKind` gains `"clear"` in `lib/venues/structure.ts`, a region with `outline` + `reason: 'dance' \| 'service' \| 'exit' \| 'access' \| 'other'` | stored in `venue_structures.structure` (jsonb, **no migration**). Drawn on /halls and the sketch as a hatched outline with its reason word. Never in 3D. Never counted, quoted or packed. Not an obstacle for `collide.ts` (a designer may still put a table there); the sketch WARNS (§4.1). |
| **The event's own clear areas** | `DesignDocumentContent.clearAreas?: { id, outline, reason }[]` | stored in the drawing (jsonb, **no migration**). For the event, e.g. "the dance floor goes here" before a floor is picked. |
| **A door's apron** | — | **derived**: every door (`StructureEntrance` not a window) keeps a box `width + 2×300 mm` wide and `1200 mm` deep clear on its inward side (`doorInward`, door-swing.ts). No field (DECIDE 12). |
| **Wall margin** | — | **derived**: a table's EDGE keeps `chair depth + 600 mm` off any wall (`wallSolids`). |
| **Zone capacity** | `ZoneCapacity.seated` (exists) | read: a template or a proposal over the event zones' summed `seated` capacity shows a warning. |
| *the keep-out set* | `keepOutOf(plan, doc, products)` (new pure lib/studio/keep-out.ts) | **derived**: everything outside the event's zones; the inflated walls; every venue feature with a footprint except `surface`, `led`, `curtain`, `table` (venue default tables are a LAYOUT, not an obstacle); the door aprons; `clear` features; the drawing's `clearAreas`; and the drawing's own floor things that are not rugs: stages, dance floors, bars, chuppahs, sofas, chairs in rows (`Placement.rows`), aisles. |

### 2.4 `CLIENT_OPENABLE`: what can be opened at all (code, lib/client-portal/openable.ts)

An allow-list in the code, separate from the designer's choice. Only these categories appear in the designer's checklist:

- **On a table:** `tablecloths` (cloths and runners), `centerpieces`, `flower-arrangements`, `vases`, `candlesticks`, `lamps`, `chairs` (a table's chair, §3.1).
- **On the floor:** `sofas`, `game-tables`, `bars`, `chuppahs`, `arches`, `gates`, `backdrops`, `trees`, `columns`, `rugs`, `dance-floors`.
- **Hung:** `chandeliers`.

**Never openable**, and why: `stages` and every `stage-*` (decks are laid by the fill tool, not dropped); `curtains`, `curtain-rods`, `ceiling-drapes`, `sails`, `led-*` (rails, spans and walls); `table-edges` (a קאנט is a band round a block); `aisles` and `composites` (one row placed as many, `compositeId`); `place-settings` and its pieces (EVE-132: a setting is per table and per seat, DECIDE 6); `pergolas`, `fountains` (rare, structural); `flowers`, `greenery`, `dried-flowers` (supplier only).

---

## 3. What changes in the engine

### 3.1 `delta.ts` widens from tables to items

`DocChange` gains a third kind, `PlacementChange`, beside `TableChange` and `GroupChange`:

```
PlacementChange { key: "placement:<id>", kind: "placement", op: "add" | "remove" | "edit",
                  id, aspects: PlacementAspect[], before?: Placement, after?: Placement }
PLACEMENT_ASPECTS = ["variant", "position", "rotation"]
ASPECT_FIELDS:  variant  → ["variantId"]                    (a swap: another open row or shade)
                position → ["position", "tableId", "over"]  (floor/ceiling: a room point; on a table: which table)
                rotation → ["rotation", "mirrored"]
```

And `TableAspect` gains `"chair"` → `["chairVariantId"]`, applied only when `chairs` is open.

**Never copied from a proposal**, whatever the client sends: `scale`, `sizeMm` / placed size (EVE-177), `hangHeightMm`, `vessel`, `style`, `border`, `cover` (derived), `stage`, `perch`, `rows`, `aisle`, `compositeId`, `quantity` (a client's added item is ONE placement, quantity 1), and a table's `arranged` / dressing positions. An item the client adds onto a table lands by `autoLayout`. On an `arranged` table it takes the first free spot (`dressingSpots`); the designer moves it after approving (DECIDE 7).

**The permission filter** (`sanitize`, extended) keeps a placement change only if:

| Op | Kept when |
| --- | --- |
| add | the row is open for this event (`isOpenFor`), its layer is the one its category places (`CategoryDef.places`), and for a table item the table exists in the merged drawing. At most 300 added placements per proposal. |
| remove | the BASE placement's row is open (the client cannot remove the designer's crystal chandelier if chandeliers are closed). |
| edit `variant` | both the before and the after rows are open, and they are in the same category (a swap never turns a centrepiece into a chuppah). |
| edit `position` / `rotation` | the row is open. A table item may move only to another table (`tableId`), never off a table onto the floor. |

A cloth is a `tablecloths` placement on its table (`coverOn`). Swapping it is the `variant` aspect, and adding one to a bare table is an add. A runner is an item on the table (`isRunner`), the same as a centrepiece. A table removed by the client still takes its dressing with it (through the reducer, as today). A removed table's dressing does not need to be open, because removing a TABLE is a table change and tables are always the client's.

**Three-way merge and conflicts**, as for tables. The designer changed the same aspect since the fork → `changed`. The designer removed the placement, or the table it was added onto → `removed`. A swap to a row since archived or closed → refused at approval with a new reason, `closed`. `rebaseDraft` drops what the designer since overrode and says so ("הסטודיו עדכן את מרכז השולחן בשולחן 4 מאז — השינוי שלכם בו לא נשמר").

**"Apply to all tables like this one"** in the client editor is not a new change kind. It writes N swaps, and the review groups them (`changeRows`): "מרכז שולחן הוחלף ב־24 שולחנות".

### 3.2 Prices: the rule changes, the cost wall does not

**Today's rule** (CLAUDE.md, "/present is client-facing"): *never render prices… there. Same for anything shown in a client meeting, the client portal and the 3D client link.*

**The rule after this round** (to be written into CLAUDE.md, `.claude/rules/client-side.md` and docs/decisions/client-side.md by the step that builds it):

> **The client portal shows the CLIENT price only when the event's `event_client_access.prices` is not `off`, and only through `lib/client-portal/prices.ts`.** `quote` shows the ISSUED quote (`issued_quotes`, never `quote_drafts`) as the designer laid it out: its own price mode, typed price and discount. `items` adds each OPEN item's `unitPrice` (the variant's own when it has one, with its `priceUnit`) in the picker, and the proposal's *estimated* change at list price. The cost (`costPrice`), the margin, the forecast, stock, the supplier and procurement never reach a client, in any mode. `/present`, the meeting's internal side, the 3D share link and the 3D scene stay priceless.

How it is held:

- **`clientProduct` stays priceless.** The prices travel as a SEPARATE map, `clientPrices(products, access) → Record<productOrVariantId, { price: number, unit?: PriceUnit }>`, built in a plain module that reads only `unitPrice` / `Variant.unitPrice` / `priceUnit`. It returns `{}` when `prices` is `off`. `check:client-product` is unchanged. The 3D builder and the share link never receive the map, so `lib/scene` stays priceless by construction.
- **`check:costs` still holds**: lib/client-portal and app/client stay in `CLIENT_FACING`, and `costPrice` / the cost imports stay forbidden there. Nothing in this round needs them.
- **New `check:client-prices`** (pure): with `off` the map is empty; with `items` it holds only open rows; a fixture whose `costPrice` is a sentinel number never shows that number in the map or in `estimatedChange`; `quote` mode gives no item prices.
- **`db:verify:client` grows**: with `off` the client's whole `fetchClientSketch` payload contains neither the fixture's unit price nor its cost; with `items` it contains the unit price and never the cost.
- **The estimate** (`estimatedChange(base, content, prices, lookups)`, pure, in lib/client-portal/prices.ts) is the difference of the QUOTE'S LIST SUM between the proposal and its base, through the quote's own counting (`measureTotals` with the vessel, aisle and chair lookups). That includes chairs added with a table and arrangements' vessels. Tables are never priced (venue furniture, as in the quote). It never shows a total, because a total would contradict the issued quote's typed price and discount. It reads "שינוי משוער: ‎+₪1,240 (לפני הנחות, לפני מע״מ)". VAT words follow the studio's quote setting (DECIDE 4).

### 3.3 Templates: a pure generator

`lib/studio/table-layout-gen.ts` (pure, `check:layout-gen`):

```
generateLayouts({ regions, keepOut, guests, tables: TableSpec[], styles, gapMm, reserve }) → LayoutCandidate[]
TableSpec       = { variantId, footprint, seats, chairDepthMm }
LayoutStyle     = "grid" | "staggered" | "long-rows" | "venue" | "saved"
LayoutCandidate = { style, tables: DesignTable[], seats, fits: number, wanted: number, warnings: string[] }
```

- **How many tables:** `wanted = ceil(guests / seats) + reserve` (reserve tables per EVE-175, default 0).
- **grid**: rows and columns at `gapMm` (default 1500 mm, edge to edge WITHOUT the chairs, the studio's own gap rule) plus the chair ring. **staggered**: every second row is shifted half a pitch (the "שחמט" look). **long-rows**: knight tables (a `rectangle` / knight table type the designer offered) in parallel rows. **venue**: the venue's default table layout (`EventPlan.layoutTables`), kept or thinned to `wanted`. **saved**: one of the studio's `sketch_templates` in this venue (`adoptSketch`, tables only).
- Every table must stand inside the regions and clear of the keep-out set (§2.3), chairs included. The generator fills from the stage / dance floor outward (nearest the first `clear` of reason `dance`, else the first stage), so the gaps end up at the back. It numbers through `orderedNumbering`.
- **When N does not fit,** the candidate still returns, with `fits < wanted` and the line "נכנסים 32 מתוך 38 שולחנות". It never squeezes the gap below what was asked.
- **The dressing** (DECIDE 8): a generated table of the same type as the base's most common dressed table carries that table's design (`carriedDressing` by relative spot). Otherwise it is bare. Either way the added tables pass the existing sanitize rule ("an added table's dressing must already be in the base").

`TemplateOffer` (stored in `event_client_access.start.templates`): `{ styles: LayoutStyle[], tableVariantIds: string[], gapMm: 1200 | 1500 | 1800, reserve: number, savedSketchIds: string[] }`. The candidates are **computed on the client's screen** from the offer, the venue plan and the current guest count. They are not stored, so when the guest count moves the templates follow (derived over stored). The guest count is the seating list's total when one exists (EVE-213), else `events.guests`.

---

## 4. Behaviour per surface

### 4.1 Studio (designer)

- **The event drawer, "שיתוף עם הלקוח" card** (`client-access-card.tsx`) gains a section **"מה אפשר לשנות בסקיצה"**:
  - A checklist of `CLIENT_OPENABLE` grouped as the catalog groups them, each with a count of rows ("מרכזי שולחן · 14"). "השולחנות תמיד פתוחים" is a fixed line.
  - "פריטים מסוימים…" per category opens a picker of that category's rows with photo + name. Ticking a row in a closed category opens it; unticking one in an open category closes it. Exceptions show as chips under the category.
  - **"מחירים בפורטל"**: a segment of three: "בלי מחירים" (default) · "הצעת המחיר" · "הצעת המחיר ומחירי פריטים". The two price options carry the line "רק המחיר ללקוח. עלויות ומלאי לעולם לא מוצגים".
  - **"התחלה משלהם"**: "מאולם ריק" toggle; "מתבנית" opens the template offer: styles, table types (the studio's `tables` rows), gap, reserve, saved sketches of this venue. A live preview shows each candidate on the event's plan, the way the client will see it.
  - "שמירה כברירת מחדל לאירועים הבאים" (DECIDE 2).
- **Venue limits on the sketch:** `clear` features and `clearAreas` are drawn hatched with their reason word. A table or a seat ring inside one, or inside a door's apron, shows a warn mark in the selection's warn group ("השולחן בשטח שנשמר פנוי: מעבר שירות"). It warns and never blocks ("suggest, don't impose"). The studio draws a `clearArea` with the same region tool the zones use, from the plan list's tools. It is a sketch object and is listed under the venue plane.
- **The proposal review** (`proposal-review.tsx`):
  - Item changes join the list. A swap reads "מרכז שולחן בשולחן 4: אגרטל זכוכית ← קערת פרחים". An add or a remove names the item and where it stands. The marks: a swap is a tag "הוחלף" on the item; add, move and remove reuse the table marks.
  - A proposal started from a template or from an empty hall is reviewed as **"פריסה חדשה"**: one row "פריסה חדשה: 38 שולחנות במקום 30", approved or rejected WHOLE (DECIDE 11), with the item changes listed under it as usual.
  - If the seating list exists (EVE-213), a removed table with guests reads "בשולחן 12 יושבים 10 אורחים — הם יחזרו לרשימה".
  - `closed` is a new conflict reason: "הפריט כבר לא פתוח ללקוח".
- **Comments:** a "תגובות" toggle in the plan list's document group shows numbered pins on the canvas (a round chip in ink with its number, open = filled, resolved = outline). They are drawn in PlanCanvas's `topmost` layer and never printed. A side sheet lists threads (open first; "פתורות" collapsed). Clicking a pin opens its thread in a `Popover` anchored to the pin. Studio people (owner, designer) drop a pin with "תגובה חדשה" + a click. Crew sees no comments (DECIDE 9). The pins also show over `proposal-review.tsx`.
- **The quote:** nothing changes on /outputs. Issuing works as today. When `prices` is not off, the share strip says "הלקוחות רואים את ההצעה בפורטל".

### 4.2 Client portal (`/client/events/[id]`)

The page becomes TABS (`PageTabs`): **סקיצה** · **הושבה** (EVE-213) · **הצעת מחיר** (only when `prices` ≠ off) · **תלת־ממד** (exists).

- **סקיצה, view:** pins are shown. "תגובה" + a tap on a spot or a table opens a composer. Viewers may comment.
- **סקיצה, editing ("הצעת שינויים"):**
  - The canvas takes the pointer on **tables plus the open items**. `CanvasStage` gets an `editable(placement)` predicate instead of the single `activeLayer`. Closed items are drawn and do not take the pointer.
  - A bottom sheet **"הקטלוג שנפתח לכם"** lists the open rows by category: photo, name, shades as swatches, and the price when `items`. Tap a row, then tap a table (table items) or a spot (floor and ceiling items). On a desktop, drag works too.
  - A selected item's quick bar: "החלפה" (the open rows of its category), turn, delete, "לכל השולחנות כמו זה" for a table item.
  - A selected table, when `chairs` is open, gets "כיסא" (the open chairs).
  - The change counter and list grow with the item lines. When `items`, the sheet's foot shows the estimate (§3.2).
  - Venue limits show as hatched areas. A table dropped into one shows a soft warning line.
- **A start of their own** (only when `start` allows): with no open draft, "הצעת שינויים" asks **"מאיפה להתחיל?"**: "מהסקיצה של הסטודיו" (today's fork) · "מאולם ריק" (the draft = base minus every table and every open floor item; closed items stay, because the client cannot remove them) · "מתבנית" (cards of the computed candidates with their counts and warnings; picking one replaces the draft's tables with the candidate's).
- **הצעת מחיר:** the issued quote's client view (`QuoteDocument` over `issued_quotes.layout` and the SEALED drawing it names), read-only. "הורדת PDF" uses the existing browser PDF. If the drawing moved since issue: "הסקיצה עודכנה אחרי ההצעה — הסטודיו ישלח הצעה מעודכנת". No issued quote yet: "הסטודיו עוד לא שלח הצעת מחיר".
- **Comments everywhere in the portal:** a "תגובות (3)" chip in the header opens the threads list. A notification opens the right thread (`?comment=<id>`).

### 4.3 Venue owner

Nothing new. The hall pass (`hallPassOf`) keeps dropping design items, so opened items a client added never reach a venue. Comments are between the studio and its client, and a venue never sees them (DECIDE 9). `clear` features are the venue's own plan: a venue owner draws them on /halls like any feature.

### 4.4 Print / outputs

- **The placement map set:** `clear` areas and `clearAreas` print as a hatched outline with their reason word (B&W: hatch + word, never colour) on the zone sheet that holds them. This tells the crew where to keep clear (DECIDE 12).
- Comments never print. The quote is unchanged.

### 4.5 3D

- **Nothing new is built.** `clear` areas are not drawn. Pins are not in the room.
- **The client's 3D tab** keeps showing the designer's drawing. "תלת־ממד של ההצעה שלכם" (the draft through the same `clientSceneFor` builder, products already client-safe, no price map) is DECIDE 13: recommended, last.

### 4.6 Notifications

| Kind | To | Bell line (gender-neutral) | Mail |
| --- | --- | --- | --- |
| `comment.added` | the other side: studio owners + designers when a client writes; every client of the event (editor and viewer) when the studio writes; the event's OTHER clients when a client writes | "תגובה חדשה מ{actorName} · {event}" / "תגובה חדשה מהסטודיו על הסקיצה" | yes, group `proposals`, renamed on screen to "הסקיצה: הצעות ותגובות". **Not mailed again** to a person who still has an unread `comment.added` for the same thread (`payload.threadId`), so a chat does not become a mail per line. |
| `comment.resolved` | the other side | "תגובה {n} סומנה כפתורה" | no |
| `client.access_changed` | the event's clients, when the studio opens items or turns prices on | "הסטודיו פתח לכם פריטים לשינוי בסקיצה" | no (DECIDE 15) |

Payloads hold names and counts, never a body excerpt longer than 80 characters, and never a price. `notificationHref`: studio → `/studio?event=<id>&comment=<thread>`; client → `/client/events/<id>?comment=<thread>`. Both name the event, so a mailed link opens the right event on another device.

---

## 5. MCP (Ravid's 12a)

Designer-side actions get tools. Studios only (`STUDIO_ONLY`), with the existing scopes:

| Tool | Scope | What |
| --- | --- | --- |
| `get_client_access` | events:read | The event's open categories and items (by name), price mode and start offer. |
| `set_client_access` | events:write | Open or close categories and items by NAME, set the price mode and the template offer. All or nothing; refusals in Hebrew; `afterWrite` writes `ai.client_access_changed` to the audit log, because opening prices to a client is a money decision. Needs `money` for any `prices` change. |
| `suggest_table_layouts` | events:read | Runs `generateLayouts` for a guest count. Returns per style the tables that fit, the seats and the warnings. Writes nothing. |
| `list_sketch_comments` | events:read | Threads with pin number, anchor (table number or zone), state and messages. |
| `add_sketch_comment` | events:write | A new thread pinned to a table NUMBER or a zone, or a reply to thread N. It goes out as the connected PERSON (`author_side: 'studio'`), with the same notifications. Rate-limited with the drawing changes (20 a minute). |
| `resolve_sketch_comment` | events:write | Resolve or reopen thread N. |
| `get_client_proposal` | events:read | The submitted proposal as a list of changes in words, with its conflicts. |

**No tool, with the reason written:**

- **Approving or rejecting a proposal.** Approval is a three-way merge whose conflicts the designer must SEE on the canvas (`proposal-review.tsx`). It enters the studio's undo history, which an AI call has no part in. A wrong approval silently reprices an event.
- **Every client-side action** (`startProposal`, `saveProposal`, `submitProposal`, the client's comment actions…). A client cannot connect an AI at all (`connectRefusal`: only studio and supplier people). A client tool would have no caller.
- **Drawing `clear` areas on /halls.** The registry has no venue-plan writes yet (round 2 covered events and the drawing). It joins a venue-tools round. A sketch's `clearAreas` CAN be written through the existing `place_items` path once `clearAreas` exists: it gets a `clear_area` item kind in `design-input.ts`.

---

## 6. Privacy and security

- **Every export of a `"use server"` module is a public POST.** The new studio actions (`fetchClientAccess`, `saveClientAccess`, `fetchLayoutOffer`, the studio comment actions) start with `currentActor()` and require the event in `currentOrg()` and a role with `events`. `saveClientAccess` with a non-off `prices` requires `money` (crew sees no money, EVE-172). The client actions (`fetchClientComments`, `addComment`, `replyToComment`, `editComment`, `deleteComment`, `resolveComment`, `fetchClientQuote`) start from `sharedEvent(eventId)`, the `event_clients` JOIN. A comment id is always re-read through ITS event, so an id from another event is "not found".
- **Validate as if a browser chose it:** category ids against `CLIENT_OPENABLE`; product ids must belong to the studio (else ignored, never an error naming another studio's row); `prices` from the three words; `TemplateOffer` numbers clamped (gap 1200–1800, reserve 0–10, ≤ 6 table types, ≤ 10 saved sketches of THIS venue); comment bodies trimmed and capped; anchors' points finite numbers inside ±1 km; `tableId` / `placementId` only kept if they exist in the designer's current drawing.
- **The proposal filter is the security boundary for items,** exactly as for tables (§3.1). The editor's UI limits are a courtesy.
- **Cost:** §3.2. `lib/client-portal/prices.ts` is in `CLIENT_FACING` already (lib/client-portal), so it is scanned. It must import nothing from the cost side, and `check:costs` fails if it does.
- **A comment is personal data of its author:** included in the business export; erased with the event (cascade) and in the account erase; an author's own delete keeps the row as "ההודעה נמחקה" (body cleared).
- **Closed studio** (EVE-22): comments and the price tab are behind the same `notClosed` as the sketch.

---

## 7. Checks

| Check | Holds |
| --- | --- |
| `check:delta` (extended) | Placement add / remove / swap / move / turn; a closed row refused on add, swap and remove; a swap across categories refused; a table item moved off its table refused; the `chair` aspect only with chairs open; conflicts `changed` / `removed` / `closed`; the dressing of a removed table goes with it; "apply to all" grouped by `changeRows`. |
| `check:client-openable` (new) | `isOpenFor` over category, open and closed exceptions, archived, and a category outside `CLIENT_OPENABLE` never open whatever is stored. |
| `check:client-prices` (new) | §3.2. |
| `check:client-product` | unchanged: still no price in `clientProduct`. |
| `check:costs` | unchanged list. lib/client-portal and app/client stay scanned. |
| `check:keep-out` (new) | The keep-out set: inflated walls, features minus the excepted kinds, door aprons on the inward side, `clear` features and `clearAreas`, rugs NOT keep-out, chairs in rows keep-out. |
| `check:layout-gen` (new) | Every candidate's tables (with chairs) sit inside the regions and outside the keep-out set; the gap is never under `gapMm`; `fits < wanted` is reported, not squeezed; numbering is unique; same input, same output. |
| `check:comments` (new) | `pinPoint` follows a moved table, falls back on a removed one; pin numbers are stable across deletes; the mail-once rule. |
| `check:notification-email` / `check:notification-groups` | the new kinds have a group or are listed as not mailed; the bell lines conjugate for nobody. |
| `check:mcp-tools` | the seven tools registered, studio only, with their scopes; `set_client_access` requires `money` for prices. |
| `check:account-tables` | `event_client_access`, `sketch_comments` registered (both erased with the event; comments exported). |
| `db:verify:isolation` | A case per new action. The studio ones are in `lib/db/isolation/cases/studio.ts` (B calls with A's event, then the owner control). The client ones are in `cases/venues.ts` beside the portal's (`as: "clientB"`). Comment ids are crossed between events. |
| `db:verify:client` (extended) | open a category → the client adds and swaps an open item → a closed item in the same save is trimmed → send → review → partial approval; prices off/items payload scan; a template proposal approved whole; a comment from each side, replies, resolve, the bell rows and mail-once. |

---

## 8. Build order (each a PR with green CI; migrations reach production first)

0. **Prerequisite (Ravid, 1a):** run today's share flow end to end on develop: share, link, join on a phone, propose, send, review, partial approve, the client's outcome, unshare. File what breaks. Those fixes land before step 1.
1. **Pinned comments.** Migration (`sketch_comments`) → `lib/comments/` (actions for both sides, `pinPoint`) → pins + thread popover on the client page and the studio canvas → `comment.added` / `comment.resolved` + mail-once → isolation cases → `check:comments`. Ships alone, and it is the most-wanted piece ("most clients would rather ASK than move").
2. **The engine for items.** `delta.ts` placements + `chair` aspect, `CLIENT_OPENABLE` + `isOpenFor`, `sanitize` extended, `check:delta` / `check:client-openable`. Pure and server only; no screen changes; nothing is open yet, so behaviour is unchanged.
3. **The designer opens items.** Migration (`event_client_access` + `studio_settings.client_access_default`) → the card's "מה אפשר לשנות בסקיצה" → `clientCatalog` sends open rows → isolation.
4. **The client edits open items.** `CanvasStage` `editable` predicate, the catalog sheet, swap / add / move / remove / apply-to-all / chair, change-list wording; review list and marks for items; `closed` conflicts; `db:verify:client` extended.
5. **Prices.** `prices` in the card, `lib/client-portal/prices.ts`, the portal's tabs (§4.2, unless seating built them first), the הצעת מחיר tab, the estimate, `check:client-prices`, the rule change written into CLAUDE.md + rules/client-side.md + decisions (§3.2).
6. **"No tables here".** The `clear` feature on /halls, `clearAreas` in the sketch, door aprons, `keepOutOf`, sketch warnings, the hatched print. `check:keep-out`.
7. **Templates.** `table-layout-gen.ts` + `check:layout-gen`; the card's template offer with preview; the client's "מאיפה להתחיל?"; "פריסה חדשה" whole-approval in review.
8. **MCP tools** (§5) + `check:mcp-tools`.
9. *(DECIDE 13)* The client's 3D of their own draft.
10. **Record:** rules/client-side.md, rules/halls-venues.md (the `clear` kind), docs/decisions/client-side.md, under bold titles.

---

## 9. DECIDE: the open calls, each with a recommendation

1. **Granularity of "open".** *Recommended:* per EVENT (the relation is with this client), seeded from a studio default. *Alternative:* per studio only.
2. **A studio default?** *Recommended:* yes, one `studio_settings.client_access_default` column, written only by "שמירה כברירת מחדל". It seeds an event's row on first share and is never re-applied to an event already set.
3. **Prices granularity.** *Recommended:* per event, three steps (`off` default · `quote` · `items`), not per client person. Both people in a couple see the same thing; a parent who should not see money gets the `viewer` role, which hides nothing price-wise, so the designer keeps `off` for that event. *Alternative:* per client person, which needs a column on `event_clients` (rejected: it is one couple and one quote).
4. **VAT words on item prices and the estimate.** *Recommended:* follow the studio's quote setting (with or without VAT) and say which in the line. Never compute VAT twice.
5. **Exceptions per product or per shade?** *Recommended:* per PRODUCT. All of an open product's shades are open. The event's shades (`events.shades`) are still the default the client sees first.
6. **Place settings (EVE-132) openable?** *Recommended:* not in this round. A setting is per seat and is packed by seats; a swap would need its own aspect and review line. Next round, if asked.
7. **Where an item the client adds onto an ARRANGED table lands.** *Recommended:* the first free `dressingSpots` spot, never a client-chosen offset; the designer arranges after approval.
8. **A generated template's dressing.** *Recommended:* the base's most common dressed table design is carried onto generated tables of the same type; others bare.
9. **Who sees and writes comments.** *Recommended:* studio owner + designers and every client of the event, viewers included (the parent who only looks can still ask). Crew and the linked venue: no.
10. **Comment content.** *Recommended:* plain text, ≤ 2000 characters, no attachments in this round (photos are a later step through `lib/files`), no @mentions.
11. **A template or empty-hall proposal: approve whole?** *Recommended:* yes, as one "פריסה חדשה" row; its item changes still tick one by one.
12. **Door aprons and printed clear areas.** *Recommended:* a derived 1.2 m apron at EVERY door (no "emergency exit" field yet). `clear` areas print on the placement map as hatch + reason, because the crew must keep them clear too.
13. **The client's 3D of their own draft.** *Recommended:* yes, as the last step (9). It is the same builder with no price map, so it is cheap.
14. **"אישור ההצעה" button for the client** (roadmap #3: writes `confirmedAt`, `issued_quotes.approved_at/by`). *Recommended:* NOT in this round. It changes production and procurement (confirmedAt drives them) and billing rules, so it deserves its own small spec. The quote tab is view-only now.
15. **Tell the client when items are opened?** *Recommended:* a bell line (`client.access_changed`), no mail, and only when something is newly opened or prices turn on, never on a close.
16. **Freeze date ("נעילת סקיצה")** from phase-1 DECIDE 6. *Recommended:* still later. Seating has its own lock (EVE-213 DECIDE 7); the sketch's freeze waits until a real event asks for it.

## Risks

- **R-21 An item merge corrupts a dressed table.** Mitigation: every write goes through the reducer (`apply`), only the listed fields copy, and `check:delta` holds the table-item cases including blocks (`blockOfChange`) and arranged tables.
- **R-22 The phone editor gets crowded** with two kinds of targets. Mitigation: tap the catalog row first, then the target. Closed things never take the pointer. Item hit areas get a minimum touch size on the client canvas.
- **R-23 A price leak by a new field.** Mitigation: prices travel only in the separate map; `clientProduct` stays an allow-list; `db:verify:client` scans the payload for the sentinel cost in every mode.
- **R-24 A template that "fits" on paper but not in the hall** (a pillar the venue never drew). Mitigation: it is a proposal the designer reviews on the real plan; the warnings name what was assumed (gap, apron, wall margin).

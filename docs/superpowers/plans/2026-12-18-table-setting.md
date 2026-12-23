# Table setting (כלי שולחן) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A table wears one place setting, laid at every chair, placed piece by piece on the sketch, drawn in 3D, packed per piece and quoted as one line.

**Architecture:** The setting is DATA on the table (`DesignTable.setting`, in the seat frame); one pure module (`lib/design-document/place-setting.ts`) owns the seat frames, presets, carry rules and totals, and every surface (sketch, 3D, packing, quote, crew card) reads through it. A saved set is a catalog row in `place-settings` whose recipe is `MapAppearance.setting`; worn = copied onto the table.

**Tech Stack:** Next.js 16.5, TypeScript, React (studio canvas SVG), `lib/scene` pure builder + three.js viewer, drizzle/Postgres for one settings column, `tsx` self-checks.

**Spec:** `docs/superpowers/specs/2026-12-18-table-setting-design.md` (DECIDEs 1–15).

## Global Constraints

- Hebrew UI, RTL: logical CSS (`ms-*`/`me-*`); copy never guesses a person's gender. The SEAT FRAME's ±x is physical (the diner's right = +x), never flipped for RTL.
- Heights typed in ס״מ, whole numbers; plan figures in metres.
- New self-checks are sibling `*.check.ts` files with their own `check:*` script in package.json; never an inline block; never imported by app code.
- No price, cost or stock reaches /present, the meeting, the client portal, the 3D link or the crew card (`npm run check:costs`).
- Schema changes: edit `lib/db/schema.ts` → `npm run db:generate` → commit `.sql` + snapshot + `_journal.json`; never `db:push`. Production migrates BEFORE the code that reads it (Ravid runs `db:migrate:prod`).
- Every server action validates its input as browser-chosen; the doc's `setting` is cleaned wherever a document is cleaned.
- A new field naming a catalog row goes in `lib/catalog/variant-refs.ts` (`check:variant-refs`).
- Category ids never renamed; standard-item `key`s never renamed.
- The studio inspector: fields live in GROUPS, a Popover is a picker or a menu, toggles use `segmentClass`.
- Gestures go through `startPointerGesture`; one gesture = one undo entry (`batch`/single action).
- Verify each task: `npm run typecheck` + the task's checks; before the PR: `npm run checks`, `npm run lint`.

## Review Focus

1. **A table's seats change (12 → 0 → 10), or it is retyped round → rectangle** — the setting stays on the table; 0 seats draws and counts nothing; the new ring gets settings at the right edge. (Task 3 test.)
2. **A piece's catalog row is deleted / archived / not resolvable** — draw, 3D and counts skip that piece without throwing; deleting a row used in any setting archives it instead (variant-refs). (Tasks 3, 4 tests.)
3. **A grouped block, then ungrouped** — the block's ring gets settings; after ungrouping every member keeps its copy. (Task 3 test.)
4. **A browser sends a malformed `setting`** (bad numbers, 5 000 pieces, unknown fold) — cleaned to a sane value or dropped, never stored raw. (Task 3 test.)
5. **The same setting on 40 tables with a 240-seat room** — the quote has ONE line, packing counts pieces × seats + spares, the 3D stays instanced (no per-seat geometry). (Tasks 7, 9 tests.)

---

### Task 1: Categories + starter rows

**Files:**
- Modify: `lib/catalog/categories.ts`, `lib/catalog/standard/items.ts`, `lib/catalog/symbols.ts` (cutlery/napkin/ring/menu/placemat styles in `SYMBOL_STYLES`)
- Test: `lib/catalog/standard/items.check.ts`, `lib/catalog/categories.check.ts` (create if absent; script `check:categories`), `lib/catalog/csv.check.ts`

**Interfaces:**
- Produces: category ids `plates`, `cutlery`, `napkins`, `napkin-rings`, `menus`, `placemats`, `place-settings`; `tableware` relabelled "כוסות" with `aliases: ["כלי שולחן וכוסות", "כלי שולחן"]`.
- Produces: `export const SETTING_PIECE_CATEGORIES: readonly string[]` = `["plates", "tableware", "cutlery", "napkins", "napkin-rings", "menus", "placemats"]` and `export function isSettingPiece(categoryId: string | undefined): boolean` in `categories.ts`.
- Produces: `export function venueByDefault(categoryId: string): boolean` — true for `plates`, `tableware`, `cutlery` (DECIDE 9).
- Produces: cutlery kind = `appearance.symbolStyle` ∈ `"fork" | "knife" | "spoon" | "dessert-spoon"` (categoryFields are count multipliers — never the kind).

- [ ] **Step 1: Write failing checks**: every id in `SETTING_PIECE_CATEGORIES` exists with group `grp-table-design`, layer `table`, not `builtIn`, not `supplierOnly`; `napkins`/`menus` `defaultStock: "consumable"`; `placemats` `needsHeight: false`; `place-settings` exists and `isSettingPiece("place-settings") === false`; CSV/search resolve "כלי שולחן וכוסות" → `tableware`; `STANDARD_ITEMS` has keys `setting-charger-gold`, `setting-plate-dinner`, `setting-plate-side`, `setting-fork`, `setting-knife`, `setting-spoon`, `setting-dessert-spoon`, `setting-glass-water`, `setting-glass-wine`, `setting-napkin-white`, `setting-ring-gold`, `setting-menu-card`, `setting-placemat-round`, each in its category, none `builtIn`.
- [ ] **Step 2:** `npm run check:standard && npm run check:categories && npm run check:csv` → FAIL.
- [ ] **Step 3: Implement** the categories (lucide icons: `Disc` plates, `Utensils` cutlery, `Square` napkins, `Circle` napkin-rings, `ScrollText` menus, `RectangleHorizontal` placemats, `LayoutGrid` place-settings) and a `STANDARD_SETTING` array in items.ts (sizes: charger ⌀330 h20; dinner ⌀270 h25; side ⌀180 h20; fork 25×200 h15; knife 22×230 h10; spoon 40×190 h20; dessert spoon 32×150 h15; water glass ⌀85 h180; wine glass ⌀80 h200; napkin 120×200 h20; ring ⌀50 h40; menu 100×210 h2; placemat ⌀380 — glasses and plates as turned vessels with a `revolve` profile like decor.ts' `vessel`). Add `STANDARD_SETTING` to `STANDARD_ITEMS`. Register the new picture styles in `SYMBOL_STYLES` (a missing style draws as the category default).
- [ ] **Step 4:** the three checks + `npm run check:built-in && npm run typecheck` → PASS.
- [ ] **Step 5: Commit** `feat(catalog): table-setting categories and starter rows — EVE-132`.

### Task 2: Re-file plate rows out of `tableware`

**Files:**
- Create: `scripts/refile-setting-rows.ts` (npm script `catalog:refile-setting`)

- [ ] **Step 1:** Script: for every studio row with `category = 'tableware'` whose name matches `/צלחת|תחתית|קערה/`, set `category = 'plates'`. `--dry` (default) prints `org · id · name` and the count; `--apply` writes. Reads `DATABASE_URL`; refuses to run without an explicit `--target develop|production` matching the URL's host (the `live-data-changes` skill's guard).
- [ ] **Step 2:** `npx tsx scripts/refile-setting-rows.ts --target develop` (dry) → prints the list. **Do not `--apply`** without Ravid's OK; production runs after the merge.
- [ ] **Step 3: Commit** `chore(catalog): re-file plate rows script — EVE-132`.

### Task 3: The model and the maths

**Files:**
- Modify: `lib/design-document/types.ts` (`SettingPiece`, `PlaceSetting`, `DesignTable.setting`), `lib/design-document/actions.ts` (action `setTableSetting`), `lib/catalog/types.ts` (`MapAppearance.setting`, `Composition.setting`), `lib/catalog/variant-refs.ts`, `lib/studio/sketch-actions.ts` + every document cleaner that walks tables (grep `chairVariantId` in clean paths)
- Create: `lib/design-document/place-setting.ts`, `lib/design-document/place-setting.check.ts` (script `check:place-setting`)
- Test: `lib/catalog/variant-refs.check.ts`

**Interfaces:**
- Produces (types.ts): `SettingPiece { id; variantId; x; y; rotationDeg; venue?: boolean; fold?: "flat" | "ring" | "pocket"; on?: string }`, `PlaceSetting { pieces: SettingPiece[]; fromId?: string; spareRate?: number }`, `DesignTable.setting?: PlaceSetting`.
- Produces (actions.ts): `{ type: "setTableSetting"; ids: string[]; setting: PlaceSetting | null }` — writes the same setting on every id (null removes).
- Produces (place-setting.ts):
  - `interface SeatFrame { origin: Point; angleDeg: number; seat: Seat }` — `origin` = the table edge straight ahead of the chair, in the TABLE frame; `angleDeg` = the seat's facing (+y of the seat frame points along it).
  - `seatFrames(t: DesignTable, block?: BlockFrame): SeatFrame[]` — over `tableSeats(t)` (or `blockSeats` for a block), origin by a ray from the seat along its facing onto `footprintOutlines(tableFootprint(t))`; a seat whose ray hits nothing is skipped.
  - `toSeat(f: SeatFrame, p: Point): Point`, `fromSeat(f: SeatFrame, p: Point): Point` (table frame ↔ seat frame; +x = diner's right).
  - `nearestSeat(frames: SeatFrame[], p: Point): number` (−1 for none).
  - `type SettingPreset = "classic" | "american" | "minimal" | "menu"`; `PRESET_LABEL: Record<SettingPreset, string>` = קלאסי / אמריקאי / מינימלי / עם תפריט; `presetSetting(kind, pick: (categoryId: string, style?: string) => string | undefined, newId: () => string): PlaceSetting` — charger near rim `EDGE_MM = 15` from the edge; pieces whose `pick` returns nothing are left out; each piece's `venue` = `venueByDefault`.
  - `cleanSetting(v: unknown): PlaceSetting | undefined` — ≤ 40 pieces, numbers finite and clamped to ±1500 mm, ids/variantIds strings ≤ 64 chars, `fold` in the set, `spareRate` integer 0–100.
  - `carrySetting(from: Pick<DesignTable,"setting">, targetIds: string[], mode: "add" | "replace", targets: readonly DesignTable[]): Extract<Action,{type:"setTableSetting"}> | null` — replace: copy (null when the source has none); add: only onto targets without one.
  - `settingCount(t: DesignTable, block?: BlockFrame): number` = `seatFrames(...).length` when `t.setting?.pieces.length`, else 0.
- [ ] **Step 1: Write failing `place-setting.check.ts`**: a 180 round with 12 seats → 12 frames, each origin at radius 900 ±1; `fromSeat(f, toSeat(f, p))` ≈ p; a 240×120 rect with 12 seats → origins on the long/short edges; 0 seats → `[]`; retype to rect keeps `setting` (reducer `retypeTable` round-trip); `nearestSeat` picks the closer chair; `presetSetting("classic", …)` puts the charger's centre at y = 15 + 165 (rim 15 mm in) and marks plates/glasses/cutlery `venue: true`, napkin not; a preset with no cutlery row omits cutlery; `cleanSetting` drops NaN, clamps 9 999 → 1500, cuts 5 000 pieces to 40, drops `fold: "swan"`; `setTableSetting` on a block's ids writes all members, `ungroup` keeps each copy; `carrySetting` add-mode leaves a table that has one alone; a table copied through `copySelection`/`pasteInto` keeps `setting`; `copyDressing` replace copies it.
- [ ] **Step 2:** `npm run check:place-setting` → FAIL.
- [ ] **Step 3: Implement** the module, the action, `copyDressing` carrying `setting` in "replace" (and in "add" only onto a table without one), the cleaners, and variant-refs: `$.tables[*].setting.pieces[*].variantId`, `$.tables[*].setting.fromId` in `DRAWING_VARIANT_PATHS`; `$.setting.pieces[*].variantId` in `COMPOSITION_VARIANT_PATHS`; and a new `APPEARANCE_VARIANT_PATHS = ["$.setting.pieces[*].variantId"]` read by `isPlacedAnywhere` over `products.appearance` (a piece used by a saved set is in use).
- [ ] **Step 4:** `npm run check:place-setting && npm run check:variant-refs && npm run check:dressing && npm run check:block && npm run typecheck` → PASS.
- [ ] **Step 5: Commit** `feat(studio): place-setting model, seat frames and presets — EVE-132`.

### Task 4: The sketch — drawing the setting

**Files:**
- Create: `app/(app)/studio/place-setting-layer.tsx` (memo'd SVG group)
- Modify: `app/(app)/studio/canvas-stage.tsx` (mount the layer inside each table's `<g>`), `components/item-symbol.tsx` only if a piece style needs a symbol

**Interfaces:**
- Consumes: `seatFrames`, `fromSeat` (Task 3); `resolve(variantId)` (catalog resolver).
- Produces: `PlaceSettingLayer({ table, block?, selectedPieceId?, onPiecePointerDown? })`.
- [ ] **Step 1:** Draw every resolvable piece at every frame, real size, through `ItemSymbol` (plates/glasses as discs, cutlery as its symbol, napkin as its fold's outline). Only when the active plane is `table` (עיצוב שולחן) — read the plane from `PLANES` state already passed to canvas-stage — and only at near LOD: wrap in `<g className="lod-near">` with CSS `svg[data-lod="far"] .lod-near { display: none }`. Unresolvable pieces are skipped.
- [ ] **Step 2:** `npm run dev`, a 180 round with 12 seats and a hand-written `setting` (via the React devtools or a test doc) → 12 settings in the table-design plane, none in the hall pass; zoomed out they vanish. Screenshot with the `headless-browser-check` skill.
- [ ] **Step 3:** `npm run typecheck && npm run lint` → PASS. Commit `feat(studio): draw place settings at every seat — EVE-132`.

### Task 5: The sketch — placing, dragging, editing

**Files:**
- Modify: `app/(app)/studio/studio-screen.tsx` (`dropProduct`, selection, delete/nudge/copy handlers), `app/(app)/studio/drag-payload.ts` (`landingOf`), `app/(app)/studio/inspector.tsx` (two groups)
- Create: `app/(app)/studio/place-setting-group.tsx` (the table's "סט כלי שולחן" group and the piece's group), `lib/studio/setting-edit.ts` + `setting-edit.check.ts` (script `check:setting-edit`)

**Interfaces:**
- Consumes: Task 3's module and action; `unitOf`/`DressUnit` (dressing-units.ts).
- Produces (setting-edit.ts, pure): `addPiece(setting: PlaceSetting | undefined, frame: SeatFrame, tablePoint: Point, variantId: string, categoryId: string, newId: () => string): PlaceSetting`; `movePiece(setting, pieceId, dx: number, dy: number): PlaceSetting` (dx/dy in the seat frame); `removePiece(setting, pieceId): PlaceSetting | null` (null when it was the last); `patchPiece(setting, pieceId, patch: Partial<Pick<SettingPiece,"variantId"|"venue"|"fold"|"rotationDeg">>): PlaceSetting`.
- Produces: selection kind `{ kind: "setting"; tableId: string; pieceId: string }`.
- [ ] **Step 1: Failing `setting-edit.check.ts`**: `addPiece` at a table point 100 mm right of a seat's origin lands at seat-frame x = +100; a napkin added has `venue` false, a plate true; `movePiece` moves only that piece; `removePiece` of the last piece → null; `patchPiece` swaps the variant and keeps the place.
- [ ] **Step 2:** `npm run check:setting-edit` → FAIL; implement; → PASS.
- [ ] **Step 3: Wire it.** In `dropProduct`/the armed click: a row with `isSettingPiece(category)` dropped on a unit whose `seatFrames` is non-empty → `setTableSetting { ids: unit.ids, setting: addPiece(…, nearest frame, …) }`; with no seats it lands as today. A `place-settings` row dropped on a table → `setTableSetting` with its `appearance.setting` + `fromId`; off a table → refused with a hint (the table set's rule). A press on a piece (only in the table-design plane) selects it and drags through `startPointerGesture`, converting the room delta into the seat frame of the seat pressed; one `setTableSetting` on release. Delete → `removePiece`; arrows → `arrowDelta` through `movePiece`; Escape leaves the piece.
- [ ] **Step 4: Groups.** Table selected: "סט כלי שולחן" — summary "N חלקים · M מקומות" or "אין סט"; preset picker (Popover menu of `PRESET_LABEL`); "שמור כסט בקטלוג"; "הסר סט"; spare % number field (default 5, debounced). Piece selected: swap (existing `SwapList` filtered to the piece's category), "של האולם" toggle (`segmentClass`), fold (napkins only: שטוחה / בחבק / כיס), turn (`QuickTurn`).
- [ ] **Step 5:** Run the app: drop a plate on a seat → all 12 seats; drag one → all move; undo restores in one step; delete; a block gets settings round its ring. `npm run typecheck && npm run lint && npm run check:dressing` → PASS.
- [ ] **Step 6: Commit** `feat(studio): place and edit setting pieces on the sketch — EVE-132`.

### Task 6: Saved sets, table sets, patterns

**Files:**
- Modify: `app/(app)/studio/studio-screen.tsx` (`saveDesign`, `wearSet`, a new `saveSetting`), `lib/catalog/composition.ts` (`Composition.setting` cleaned/kept), `app/(app)/catalog/product-drawer.tsx` (a read-only piece list for `place-settings` rows; its package price field = `unitPrice`, placeholder = derived sum)
- Test: `lib/catalog/composition.check.ts`

**Interfaces:**
- Produces: `settingPrice(setting: PlaceSetting, priceOf: (variantId: string) => number | undefined): number` in place-setting.ts — sum of non-venue pieces.
- [ ] **Step 1: Failing checks**: `settingPrice` of a charger 12 (venue), napkin 4, ring 3 → 7; a composition saved with `setting` keeps it through the composition cleaner.
- [ ] **Step 2:** Implement: "שמור כסט בקטלוג" saves a `place-settings` row (`layer: "table"`, `appearance.setting`, no price = derived); `saveDesign` stores `composition.setting` beside `chairVariantId`; `wearSet` emits `carrySetting` like `carryChair`; patterns go through `copyDressing` (Task 3). → PASS.
- [ ] **Step 3:** App: save a set, wear it on a second table, apply to all by pattern. Commit `feat(catalog): saved place settings and table sets carry the setting — EVE-132`.

### Task 7: 3D — the real pieces

**Files:**
- Create: `lib/scene/setting-pieces.ts` (+ `setting-pieces.check.ts`, script `check:scene-setting-pieces`)
- Modify: `lib/scene/tableware.ts` (fit from real bounds; `EDGE_GAP_MM` 35 → 15), `lib/scene/tables.ts` (`placeChairs` / `tableNodes`), `lib/scene/tableware.check.ts`, `lib/scene/has-item-scene.ts` (chips for the new categories)

**Interfaces:**
- Produces: `piecePartsOf(product: Product, variantId: string, fold?: SettingPiece["fold"]): Part[]` — plates/glasses through the existing vessel recipe (`itemBody`), cutlery by `symbolStyle` (flat handle + head boxes/lathes), napkin folds (flat = thin box on the plate; ring = cylinder rolled + torus ring; pocket = folded box with the cutlery inside it), ring (torus), menu (thin card, flat), placemat (thin disc/box of its footprint).
- Produces: `settingRequestsOf(setting: PlaceSetting, resolve): { key: string; parts: Part[]; bounds: { core: Disc; glasses?: Disc; rim: Point[] } }` — ONE instance request per distinct (row, shade, fold) and the setting's own fit bounds.
- [ ] **Step 1: Failing checks**: a classic setting gives the charger, plate, napkin, 3 cutlery, 2 glasses as ≤ 8 request keys; the same setting on 20 tables × 12 seats adds 240 instances per key, never new keys; a piece whose row is missing is skipped; the illustration (table without setting) still lays as before but 20 mm closer to the edge (update `check:tableware`'s expected numbers — the ONLY intended change).
- [ ] **Step 2:** Implement; a table WITH a setting draws its pieces whatever `SceneSettings.tableware` says; without, the illustration under the switch. Keep cells (`SETTINGS_CELL_MM`) and LOD (`SETTINGS_LOD_MM`); `castShadow: false`; no contact shadow.
- [ ] **Step 3:** `npm run check:tableware && npm run check:scene-setting-pieces && npm run check:scene && npm run check:item-parity && npm run check:has-item-scene` → PASS. Screenshot the room (headless skill) and compare with a real place-setting photo; adjust proportions.
- [ ] **Step 4: Commit** `feat(scene): real place-setting pieces in 3D — EVE-132`.

### Task 8: Studio switch (migration)

**Files:**
- Modify: `lib/db/schema.ts` (`quotePlaceSettings: boolean("quote_place_settings").notNull().default(true)`), `lib/settings/types.ts`, `lib/settings/actions.ts`, the /settings quote section, `drizzle/` (generated)
- [ ] **Step 1:** Add the column; `npm run db:generate` → one `.sql` adding the column; `npm run db:migrate` on the local/throwaway DB (`local-postgres` skill).
- [ ] **Step 2:** The switch "הצג סט כלי שולחן בהצעת המחיר" in /settings' quote section, saved by the existing settings save (debounced).
- [ ] **Step 3:** `npm run typecheck && npm run check:actions && npm run db:verify:isolation` (local) → PASS. Commit `feat(settings): quote place-settings switch (migration) — EVE-132`.

### Task 9: Counting — packing, procurement, quote

**Files:**
- Modify: `lib/outputs/aggregate.ts` (`packingList`), `lib/outputs/composites.ts` if a composite's tables carry settings, `lib/suppliers/demand.ts`, `lib/outputs/quote-sections.ts` / `quote.ts`, their callers (pass the studio switch)
- Test: `lib/outputs/aggregate.check.ts`, `lib/outputs/quote-sections.check.ts`, `lib/suppliers/demand.check.ts`

**Interfaces:**
- Consumes: `settingCount`, `settingPrice`.
- Produces (place-setting.ts): `settingTotals(doc: DesignDocumentContent, countOf: (t: DesignTable) => number): { pieces: Map<string, number>; spares: Map<string, number>; venue: Map<string, number> }` — per variant; spares = `ceil(n × rate/100)` per row per table summed, rate = `spareRate ?? 5`; a block counted once (its members carry the same copy — count the unit, not each member).
- Produces: `settingLines(doc, countOf, nameOf, priceOf): { key: string; name: string; seats: number; unitPrice: number }[]` — one per distinct setting (key = `fromId` when unchanged from its row, else a hash of the pieces), price = the row's `unitPrice` when worn unchanged, else `settingPrice`; zero-price lines dropped.
- [ ] **Step 1: Failing checks**: 2 tables × 12 seats with charger (venue) + napkin + ring → packing napkin 24 + spare 2, ring 24 + spare 2, no charger; the charger in `venue` 24; a block of 2 tables seating 20 counts 20 not 40; quote has one line "סט זהב × 24" at the row's price; with the switch off, no line; a venue-only setting → no line; demand counts napkins as consumable with the spare.
- [ ] **Step 2:** Implement; the packing list prints spares as "+N רזרבה" beside the count; the quote section is the table-design section.
- [ ] **Step 3:** `npm run check:aggregate && npm run check:quote && npm run check:quote-sections && npm run check:costs` → PASS. Commit `feat(outputs): pack and quote place settings — EVE-132`.

### Task 10: The crew card

**Files:**
- Create: `app/(app)/outputs/place-setting-card.tsx`
- Modify: the placement map set's page list (`app/(app)/outputs/placement-map.tsx` or its set)
- [ ] **Step 1:** One card per distinct setting: the setting drawn from above at 1:5 with `PlaceSettingLayer`'s drawing of ONE seat, the piece list split "שלנו" / "מהאולם", and the tables that wear it with their seat counts. B&W-legible (ink theme), no prices.
- [ ] **Step 2:** App + print preview; `npm run typecheck && npm run check:costs`. Commit `feat(outputs): place-setting crew card — EVE-132`.

### Task 11: Rules, decisions, PR

- [ ] **Step 1:** Add a bold-titled entry "**A table wears ONE place setting, laid at every seat (EVE-132, 2026-12-18)**" to `.claude/rules/studio-sketch.md` (seat frame, `place-setting.ts` the one reader, `setTableSetting` writes the whole unit) and to `catalog.md` (setting categories, `venueByDefault`, `place-settings` recipe in `appearance.setting`), with the long form in `docs/decisions/studio-sketch.md` / `catalog.md`. `npm run check:context-budget`.
- [ ] **Step 2:** `npm run checks && npm run lint && npm run typecheck && npm run build` → green.
- [ ] **Step 3:** Push, open the PR (the `shipping-a-round` skill), comment on EVE-132 with the PR → In Review. The migration (Task 8) is named in the PR body: production before merge.

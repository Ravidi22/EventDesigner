# Table setting round 2 — realistic pieces, piece form, set editor — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every setting piece (plate, glass, cutlery, napkin, ring, menu, placemat) carries a small design that ONE pure module turns into its plan picture, its crew-card outline and its 3D parts; then the catalog gets a form per piece and an editor per set.

**Architecture:** `lib/catalog/piece-look.ts` (pure, no scene, no React) owns `PieceDesign`, its derivation and cleaning, the lathe profiles and the cutlery outlines, and the top-view glyph primitives. `lib/scene/setting-pieces.ts` builds 3D parts from it (the room AND the catalog viewer); `place-setting-layer.tsx` draws each distinct look once as a `<symbol>` and `<use>`s it per place; the crew card draws the same glyph as ink outlines.

**Tech Stack:** TypeScript, Next.js 16.5 (React 19 + React Compiler), three.js scene description (`lib/scene/types.ts` Part), `tsx` self-checks.

**Spec:** `docs/superpowers/specs/2026-12-18-table-setting-pieces-design.md`

## Global Constraints

- Branch `feat/2026-12-18-table-setting-pieces`, stacked on #84 (`feat/2026-12-18-table-setting`). Never master.
- No migration: the design is `MapAppearance.piece` (JSON).
- No SVG `filter` on the plan (plan-canvas rule); shadows are baked shapes; one `<symbol>` per distinct look.
- The crew card is ink only — no gradients, no colour fills (B&W print).
- `lib/catalog/piece-look.ts` imports nothing from `lib/scene`, `lib/suppliers`, `lib/orders` or React.
- Self-checks live in `*.check.ts` with a `check:*` script; never an inline block.
- Heights typed in ס״מ; sizes stored in mm.
- Hebrew labels exactly as in the spec / mockups: "עיצוב החלק", "עדכון הסט", "הוזז על השולחן — שונה מהסט בקטלוג", "סט חדש", "ללא סט", "שמירה כחלק חדש".
- The apply dialog (EVE-148) is not touched.
- No `npx prettier`; LF files.

## Review Focus

1. A row with a `piece` value the cleaner does not know (old browser, typo) — read as derived, never crash the plan or the room.
2. A piece whose shade swatch is gold on a row whose design says silver — the shade wins (DECIDE 5), on the plan and in 3D alike.
3. A row with no dimensions (0 / missing diameter) — the glyph and the parts fall back to the category's defaults, never NaN in an SVG path or a lathe.
4. 240 tables × 10 places on the plan — the symbol count is the number of distinct looks, not the number of places.
5. The catalog viewer and the room build the same parts for the same row and shade.

---

## PR A — realistic pieces

### Task 1: `piece-look.ts` — the design, its derivation, profiles and outlines

**Files:**
- Create: `lib/catalog/piece-look.ts`
- Create: `lib/catalog/piece-look.check.ts` (+ `"check:piece-look": "tsx lib/catalog/piece-look.check.ts"` in package.json)
- Modify: `lib/catalog/types.ts` (`MapAppearance.piece?: Record<string, unknown>`, loosely typed like `glass`)
- Modify: `lib/catalog/composition.ts` or `product-write.ts` (`withCleanPieceDesign` in `writeProduct` beside `withCleanSetting`)

**Interfaces — Produces:**
- `type PieceKind = "plate" | "glass" | "cutlery" | "napkin" | "ring" | "menu" | "placemat"`
- `pieceKindOf(category: string): PieceKind | null`
- `type PieceDesign` — a discriminated union on `kind` with the spec §2 fields (`PlateDesign`, `GlassDesign`, `CutleryDesign`, `NapkinDesign`, `RingDesign`, `MenuDesign`, `PlacematDesign`).
- `pieceDesignOf(product: Product, swatch?: string): PieceDesign | null` — the stored design cleaned and completed with the derived defaults of spec §2; a shade swatch decides a cutlery's / band's metal finish when it is a metal colour (nearest of `METAL_FINISHES`).
- `cleanPieceDesign(category: string, v: unknown): Record<string, unknown> | undefined` — only known keys/values of the category's kind; `patternImage` only an http(s) or `/api/files/` url; empty → undefined.
- `withCleanPieceDesign(p: Product): Product`
- `METAL_HEX: Record<MetalFinish, string>`, `metalOf(hex?: string): MetalFinish | undefined`
- `pieceProfile(design: PieceDesign, dims: {R: number; H: number}): {r: number; z: number}[] | null` — mm, closed to the axis at both ends (plates, glasses, placemats when round), null for flat kinds.
- `cutleryOutline(piece: CutleryPiece, line: CutleryLine, W: number, L: number): Point[]` — a closed polygon in mm about the middle, head toward −y, inside `W × L`.

- [ ] **Step 1:** Write `piece-look.check.ts` asserting: each of the 13 starter rows (import `STANDARD_SETTING`) derives the right kind and role/form/piece (charger → plate/charger, dinner → dinner, side → side, fork/knife/spoon/dessert-spoon → cutlery pieces, water → glass/water, wine → glass/wine, napkin, ring, menu, placemat); a `plates` row with no hints and ⌀ 0 derives `{kind:"plate", role:"side", rim:"plain", band:"none"}`; a silver fork with a `#C9A24A` swatch derives `finish: "gold"`; `cleanPieceDesign("plates", {rim:"zigzag", band:"gold", foo:1})` → `{band:"gold"}`; `cleanPieceDesign("plates", {})` → undefined; `patternImage: "javascript:x"` dropped; every glass form's profile starts and ends at r 0 and its z never falls; every plate role's profile is closed and its top ≤ H; every cutlery outline (6 pieces × 3 lines) is inside `W/2 × L/2` with ≥ 8 points; the fork outline has 4 tines (count the head's tips: local minima of y along the head row); `withCleanPieceDesign` strips an unknown value from a product.
- [ ] **Step 2:** `npm run check:piece-look` → FAIL (module missing).
- [ ] **Step 3:** Implement `piece-look.ts` and the write hook.
- [ ] **Step 4:** `npm run check:piece-look` → all ok; `npm run typecheck` clean.
- [ ] **Step 5:** Commit `feat(setting): piece-look — a design per setting piece, derived, cleaned, with profiles and outlines (EVE-147)`.

### Task 2: 3D — one builder for the room and the catalog viewer

**Files:**
- Modify: `lib/scene/setting-pieces.ts` (`piecePartsOf` on `pieceDesignOf` / `pieceProfile` / `cutleryOutline`; the instance key gains a design hash)
- Modify: the viewer path — `lib/scene/build.ts` floor/table placement and `lib/scene/tables.ts` dressing: a row of a setting-piece category builds `piecePartsOf` instead of `itemBody`
- Modify: `lib/scene/has-item-scene.ts` (+ its check): `place-settings` with pieces has a 3D view; `lib/scene/item-scene.ts`: a `place-settings` row's room is ONE place on a square of cloth (a 900 mm square table topped with its pieces, built by `settingInstances` with one frame)
- Modify: `lib/scene/setting-pieces.check.ts`

**Interfaces — Consumes:** Task 1's `pieceDesignOf`, `pieceProfile`, `cutleryOutline`, `METAL_HEX`. **Produces:** `piecePartsOf(product, variantId, fold?, swatch?)` unchanged signature; `pieceBuild(product, variantId, swatch?): ItemBuild`.

- [ ] **Step 1:** Extend `setting-pieces.check.ts`: a charger with `piece.rim:"beaded"` has ≥ 40 spheres at its flange; a dinner plate with `piece.band:"gold"` has a torus at its top in a metal material of `METAL_HEX.gold`; a `scalloped` rim is a lathe with `relief.rim === "scalloped"` and an explicit `rimDepthMm`; a fork is one `extrude` whose outline is `cutleryOutline("fork", …)` in a metal material; the same fork with a gold swatch is gold; a flute's top is ≥ 0.9 × its height and its widest r ≤ R; the viewer path (`itemScene(row)`) and `piecePartsOf` give the same parts for the same row (compare part shapes and counts in the scene's body for that item); `hasItemScene` is true for a `place-settings` row with pieces.
- [ ] **Step 2:** `npm run check:scene-setting-pieces` → FAIL.
- [ ] **Step 3:** Implement. Bands, beads and scallops are built directly in `setting-pieces.ts` (torus, spheres, `LatheRelief`) — not through `withGlass` (it lives in `items.ts`; importing it back makes a cycle).
- [ ] **Step 4:** `npm run check:scene-setting-pieces`, `npm run check:has-item-scene`, `npm run checks scene` → ok; typecheck.
- [ ] **Step 5:** Commit `feat(setting): realistic 3D pieces, the same in the room and the catalog viewer (EVE-147)`.

### Task 3: the plan and the crew card

**Files:**
- Modify: `lib/catalog/piece-look.ts` — `pieceTopView(design, W, L, colour): PieceGlyph`
- Modify: `lib/studio/setting-draw.ts` — each `PieceShape` carries `lookKey` (row × shade × design hash) and the distinct looks are returned with it (`settingLooks`)
- Modify: `app/(app)/studio/place-setting-layer.tsx` — `<defs>` with shared gradients + one `<symbol>` per look; each place a `<use>`; the selected piece an accent outline over its `<use>`; the hit area the piece's bounds
- Modify: `app/(app)/outputs/place-setting-card.tsx` — `Glyph` draws `pieceTopView(...)` primitives as ink outlines (`ink: true`)
- Modify: `lib/studio/setting-draw.check.ts`

**Interfaces — Produces:**
- `type GlyphPaint = "porcelain" | "glass" | "linen" | "paper" | "rattan" | "metal-silver" | "metal-gold" | "metal-black" | "metal-rose-gold" | "fill" | "none"`
- `interface GlyphPrim { el: "circle" | "path" | "ellipse"; d?: string; cx?: number; cy?: number; r?: number; rx?: number; ry?: number; paint: GlyphPaint; stroke?: GlyphPaint | "ink"; sw?: number; opacity?: number; shadow?: boolean }` (mm, about the piece's middle, its front +y toward the diner)
- `pieceTopView(design: PieceDesign, W: number, L: number, colour?: string): GlyphPrim[]` — first prims are the baked shadow (`shadow: true`), the crew card skips them.
- `PieceShape.lookKey: string`; `settingLooks(shapes): Map<string, {design, W, L, colour}>`

- [ ] **Step 1:** Extend `setting-draw.check.ts`: 240 frames × the classic setting → `settingLooks` size = the number of distinct rows (not 240 × n); two shapes of the same row and shade share a `lookKey`, a different shade does not; a venue piece and ours share the look; `pieceTopView` of a fork has a path with 4 tine tips; no prim of any of the 13 starter rows has NaN in `d`; a charger with `rim:"beaded"` has ≥ 40 bead circles.
- [ ] **Step 2:** `npm run check:setting-draw` → FAIL.
- [ ] **Step 3:** Implement; the layer's gradients use `objectBoundingBox` units so one gradient serves every size.
- [ ] **Step 4:** check ok, typecheck, lint; headless: /studio at near zoom with a round table of 10 wearing the classic preset (throwaway studio) — screenshot.
- [ ] **Step 5:** Commit `feat(setting): realistic pieces on the plan (one symbol per look) and ink outlines on the crew card (EVE-147)`.

### Task 4: starter rows

**Files:** `lib/catalog/standard/items.ts`, `lib/catalog/setting-categories.check.ts`

- [ ] **Step 1:** Extend the check: every STANDARD_SETTING row has a `piece` that `cleanPieceDesign` keeps whole; the new keys exist — `setting-charger-glass` (plates, clear glass, `band: gold`, `role: charger`), `setting-glass-flute` (tableware, `form: flute`), `setting-fork-gold` / `setting-knife-gold` / `setting-spoon-gold` (cutlery, `finish: gold`), `setting-ring-beaded` (napkin-rings, `form: beaded`).
- [ ] **Step 2:** `npm run check:setting-categories` → FAIL.
- [ ] **Step 3:** Add the designs and the six rows.
- [ ] **Step 4:** `npm run checks setting`, `npm run check:standard` (if present) → ok.
- [ ] **Step 5:** Commit `feat(setting): starter rows carry their designs, + glass charger, flute, gold cutlery, beaded ring (EVE-147)`. Open PR A after the headless look.

## PR B — the editors

### Task 5: the piece form "עיצוב החלק"

**Files:** Create `app/(app)/catalog/piece-form.tsx`; modify `app/(app)/catalog/product-drawer.tsx` (a `RowKey` "piece", a fold opened first for setting categories, its `sum`).

- Picture tiles (the glyph of each option, drawn by `pieceTopView`) for role / rim / pattern / form / line / piece; segmented controls for band, finish, shine, hem, weave, border, stand; the three views: top (`pieceTopView` in an svg), side (`pieceProfile` as a path), 3D (the existing viewer, built through Task 2).
- Writes `appearance.piece` through the drawer's draft (`patch`), stored only as what differs from the derived design.
- Check: `piece-form` logic split into `lib/catalog/piece-form.ts` (options per kind, `patchPiece(design, field, value)`) with `piece-form.check.ts`.
- Headless: the drawer of the dinner plate and the fork.

### Task 6: the set editor

**Files:** Create `app/(app)/catalog/set-editor.tsx`; modify `product-drawer.tsx` (for `place-settings` the editor replaces the read-only `SettingPieces`), `app/(app)/catalog/catalog-screen.tsx` (or the grid's card) for the set card and "סט חדש".

- Layout tiles (the four presets + "מאפס") via `presetSetting`; pieces list numbered with picture, שלנו/של האולם, price, "עיצוב החלק"; one-place canvas with drag / arrows / Delete via `lib/studio/setting-edit.ts`; tabs "מקום אחד · על שולחן · תלת-ממד"; price per place; spare %.
- Writes `appearance.setting` through the drawer draft (cleaned by `withCleanSetting` on save).
- Headless: "סט חדש" → classic → move the knife → save → read the row back.

### Task 7: the sketch's set tiles and "עדכון הסט"

**Files:** modify the studio end-panel table group (`app/(app)/studio/…` where "סט כלי שולחן" is rendered), `lib/studio/setting-edit.ts` (`retarget(doc, fromId, oldRecipe, next)` pure: the tables of this event wearing `oldRecipe` unchanged get `next`).

- Tiles: the studio's sets first, then presets, "ללא סט", "סט חדש".
- Derived "changed": `!sameSetting(table.setting, row.appearance.setting)`; the note + "עדכון הסט" writes the row (existing product write action) then `retarget` in the document.
- Check: `retarget` in `setting-edit.check.ts` — an unchanged table follows, a changed one and another event do not.

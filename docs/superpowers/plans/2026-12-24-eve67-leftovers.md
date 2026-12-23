# EVE-67 — the leftovers round: material on the plan, קאנט sides, one bed per block, banquette joins — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build four of EVE-67's five leftovers, each one standing alone:
- an item's MATERIAL shows on the 2D plan;
- a קאנט's sides are picked on the plan, and its contour band is built;
- a block of tables wears ONE garden bed along its spine;
- banquettes meet at a corner across two stages, and loose ones that touch are drawn as one.

The fifth item (supplier pieces, glass relief, lamp construction and chair designs drawn on the plan) becomes its own Jira task (Ravid, 2026-12-24: "Own task, later").

**Architecture:** Every item here is DERIVED at draw time from what is already stored, as the bug round of 2026-11-21 designed it. Nothing changes the data model, nothing needs a migration, and the quote changes only where Task 4 counts a corner piece. Pure logic goes in `lib/` with a sibling `*.check.ts`. The plan, the printed map and the 3D read the same functions.

**Tech Stack:** Next.js 16.5, React, TypeScript, SVG `PlanCanvas`, three.js scene builder (`lib/scene`), `tsx` self-checks.

**Spec:** [docs/superpowers/specs/2026-11-21-bug-round-design.md](../specs/2026-11-21-bug-round-design.md): §2.2 (banquettes join like stairs, DECIDE 1), §7.1 (קאנט), §7.2 (table garden, "a head table: one continuous bed along the block's spine"). Also its plans `…/plans/2026-11-21-bug-round-b.md` Task 4, `…-d.md` (material), and `…-g.md` Tasks 1–2, whose "Not built" lines are this round. The status of each item was checked against master on 2026-12-24.

## Decisions this plan takes (Ravid may overrule any)

- **D1. Material → plan look, derived and never written.**
  - `wood` and `marble` draw the existing catalog textures.
  - `metal`, `mirror` and the glasses (`glass-clear`, `glass-frosted`, `glass-tinted`, `crystal`, `acrylic`) draw a SHEEN: a soft diagonal highlight over the fill. Glass also draws at 55% fill opacity.
  - Every other material draws its `MATERIAL_TONE` as the fill only where the item has no colour of its own.
  - An explicit `texture`/`textureImage` on a shape always wins. Symbol items, overhead items, stages and decks are never given a look (the existing texture rules).
- **D2. The קאנט's border reuses `Border`** (lib/catalog/border.ts): `table-edges` joins `BORDER_CATEGORIES`, so the row and placement border fields appear with no new UI. On the plan the border is a band along the outer edge of the kant's 9 cm strip. In 3D it is a hem at the bottom of the drop (`clothHem`).
- **D3. Sides on the plan:** while ONE קאנט placement is selected, every side of its table shows as a line: lit in accent when on, faint dashed when off. A click toggles that side through the same `setPlacementEdgeSides` the panel uses, and the last side on cannot be turned off (the panel's rule). A round table is one side and shows no lines. On a block the sides stay each member's own (the spec's "round the block's outline" is not in this round).
- **D4. One bed per block:** when every member of a block wears a bed of the SAME row, the FIRST member draws one bed along `blockSkeleton` (spine and arms), and the others draw none. It is 30 cm short of each FREE end, as wide as the narrowest member less 2 × 40 cm (or the row's typed width), and never under 20 cm. This is a drawing only, as with EVE-131's block cloth: each member's bed is still its own quote line. Items dropped on a bed standing IN it are not part of this round.
- **D5. Across two stages, the corner piece is the same piece as on one stage.**
  - At an OUTSIDE corner, banquettes on two different stages that meet square get a corner seat of d1 × d2.
  - At an INSIDE corner they are mitred.
  - The corner seat is COUNTED like one stage's (`runOf(variant, depthMm)`), through `measureTotals`.
- **D6. Loose banquettes that touch stay two pieces** (Ravid, 2026-11-21) and are DRAWN as one. End to end along one line, no end line shows between them. At 90°, the corner square is filled. This is a drawing only: nothing is counted for the square (spec §2.2: "each piece as itself").

## Global Constraints

- Work in a worktree: `git worktree add .claude/worktrees/eve67 -b feat/2026-12-24-eve67-leftovers origin/master`. One commit per task. One PR at the end.
- Read before each task: `.claude/rules/catalog-pictures.md` (Tasks 1–3), `.claude/rules/stages.md` (Task 4), `.claude/rules/studio-sketch.md` (Task 3), and `.claude/rules/plan-canvas.md` (every canvas edit). Read the matching `docs/decisions/<area>.md` entries.
- Canvas speed: every derived look or outline is cached per item OBJECT (a `WeakMap` keyed on the appearance, the table or the placement), never a `useMemo` on `doc`. Handles go through `startPointerGesture`/`nodeProps` patterns, with no `setState` per pointermove.
- `check:costs`: nothing here imports `lib/suppliers/` or `lib/orders/` in a client-facing area. Outputs only read the same draw functions.
- The rule files must stay under 12 KB (`npm run check:context-budget`). Write the long form in `docs/decisions/`.
- Verify before done: `npm run typecheck`, `npm run lint`, `npm run checks`, `npm run build`. Do each task's headless look on the throwaway studio, never אמרה.

## Review Focus

1. **A shaded item whose shade sets the material**, e.g. a wooden row with a "שיש" shade. The plan follows the SHADE (`materialOf(appearance, variantId, i)`), not the row's own material. Pinned in Task 1 (`shade's material wins over the row's`).
2. **A table whose cloth hides its top.** The material look is the table top's. It must not paint over a cloth: `tableSurface` is undefined when a cloth is on, and stays so. Pinned in Task 1, Step 5 (headless).
3. **A kant on a block member, with its table regrouped or resized.** The side indices still name the same sides, because they are read off the table's own outline (`kantTableOfTable`). Pinned in Task 2 (`indices follow a resized table`).
4. **A block whose members wear DIFFERENT bed rows, or where one member has none.** No block bed is drawn, and each member draws its own, as today. Pinned in Task 3 (`mixed beds fall back`).
5. **A selected loose banquette inside a joined drawing.** Its selection outline and grips still show above the joined overlay. Pinned in Task 4, Step 6 (headless).

---

### Task 0: Jira

- [ ] **Step 1:** Skill `jira-eve-workflow`. Search first (`project = EVE AND text ~ "supplier pieces"`). Then create under epic EVE-3, labels `P2, account-studio, feature`:
  - "2D plan: supplier pieces, glass relief, lamp construction and chair designs (split from EVE-67)". Its description names `docs/suppliers/2026-11-22-kiss-decor-sami.md` and the current mapping in `components/item-symbol.tsx` (chair backs → chiavari/dining, lamps by style).
  - "קאנט round a block's outline (split from EVE-67, D3)".
  - "Table garden: items dropped on a bed stand in it (split from EVE-67, D4)".
- [ ] **Step 2:** EVE-67 → In Progress (`21`). Comment: the four items in this round, the three new keys, and Ravid's 2026-12-24 choices.

---

### Task 1: An item's material shows on the plan

**Files:**
- Create: `lib/catalog/material-look.ts`, `lib/catalog/material-look.check.ts`; `package.json` → `"check:material-look"`.
- Modify: `lib/catalog/textures.ts`. `ShapeLayer` gains `sheen?: "metal" | "glass"`, which is draw-only and never stored, and `hasLayer` counts it.
- Modify: `components/surface-fill.tsx`. `OneLayer` draws the sheen (a `linearGradient` highlight at 35°, white 0 → 0.45 → 0, clipped to the footprint, under `.plan-grain`'s rules). The glass sheen also lowers the fill to 0.55.
- Modify: the callers that pass `product.appearance` to `anySurface`/`ItemSurface`: `app/(app)/studio/canvas-stage.tsx` (:3941, :4570, :5301), `app/(app)/studio/plan-glyph.tsx`, `app/(app)/outputs/placement-map.tsx` (:1619, :2057), `app/(app)/catalog/appearance-preview.tsx`. Each passes `materialLook(appearance, variantId)` instead.

**Interfaces:**
- Consumes: `materialOf`, `MATERIAL_TONE`, `Material` (lib/catalog/material.ts); `surfaceLayers`, `LayeredLook`, `Texture` (lib/catalog/textures.ts); `MapAppearance`.
- Produces:

```ts
export type PlanLook = { texture?: Texture; sheen?: "metal" | "glass"; tone: string };
export function planLookOf(material: Material): PlanLook;                       // D1's table
export function materialLook(appearance: MapAppearance | undefined, variantId?: string): LayeredLook | undefined;
// every shape i without its own texture/textureImage gets planLookOf(materialOf(appearance, variantId, i)) as its
// layer: texture or sheen, and style.fill = tone only when that shape has no fill of its own. The same object back
// when nothing changes. Cached per appearance object × variantId.
```

- [ ] **Step 1: Failing checks** in `material-look.check.ts`:
  - `wood row draws wood`: `{ baseMaterial: "wood" }` → layer 0 texture `"wood"`.
  - `explicit texture wins`: `{ baseMaterial: "wood", texture: "marble" }` → `"marble"`.
  - `shade's material wins over the row's`: `shadeMaterials: { v1: "marble" }`, `baseMaterial: "wood"`, variant `v1` → `"marble"`.
  - `metal sheens, keeps its colour`: `{ baseMaterial: "metal", baseStyle: { fill: "#C9A24A" } }` → `sheen "metal"`, fill `#C9A24A`.
  - `velvet is tone only`: a row with no fill → `style.fill === MATERIAL_TONE.velvet`, no texture, no sheen.
  - `no material, same object`: `materialLook(a) === a`, for an `a` with no material anywhere.
  - `per part`: a part with `material: "glass-clear"` → layer 1 `sheen "glass"`.
- [ ] **Step 2: Run, expect FAIL:** `npm run check:material-look`.
- [ ] **Step 3: Implement** `material-look.ts`, the `ShapeLayer.sheen` field, and the sheen in `OneLayer`.
- [ ] **Step 4: Wire the callers.** In each, the `anySurface(...)` test and the `ItemSurface appearance=` read the SAME `materialLook(...)` value, computed once per node (per-item cache, not per render). The table top at canvas-stage :4570 keeps its `clothColour || overflow` guard first.
- [ ] **Step 5: Verify.**
  - Checks: `npm run check:material-look && npm run check:textures && npm run typecheck`. (If there is no `check:textures`, run `npm run checks textures`.)
  - Headless on a throwaway studio sketch: a wooden bar row shows grain, a gold metal row shows the sheen, a glass vase row shows translucent, and a table with a cloth shows the cloth, not the wood.
  - The printed placement map (/outputs) shows the same looks.
  - Profiler: a pan is still zero commits.
- [ ] **Step 6: Commit:** `feat(plan): an item's material shows on the plan — grain, sheen, tone (EVE-67)`.

---

### Task 2: The קאנט — sides picked on the plan, and its contour band

**Files:**
- Modify: `lib/catalog/border.ts`. `BORDER_CATEGORIES` gains `"table-edges"` (`KANT_CATEGORY`).
- Modify: `lib/catalog/kant.ts`. Add `kantBorderStrips` (below). Extend `lib/catalog/kant.check.ts`.
- Modify: `components/footprint-shape.tsx`, `dressingSpots`' kant spots (:416–425). When `borderOf(p, product)` is set, add the border strips as a second footprint the spot carries (`DressingSpot.trim?: Footprint`, in the border's colour). Draw it in canvas-stage's dressing drawing and placement-map's, after the band.
- Modify: `lib/scene/tables.ts` (:607–612). Hang the border's `clothHem(border, drop)` bands at the bottom of each kant strip, in the border's colours.
- Create: `app/(app)/studio/kant-side-handles.tsx`, a memo component. Modify `app/(app)/studio/canvas-stage.tsx` to render it for a single selected kant, and to accept `onSetEdgeSides?: (placementId: string, sides: number[] | undefined) => void`. Modify `app/(app)/studio/studio-screen.tsx` to pass the handler the inspector already uses (:6292, `setPlacementEdgeSides`).

**Interfaces:**
- Consumes: `kantSegments`, `kantStrips`, `sideCount`, `KantTable`, `KANT_PLAN_BAND_MM` (kant.ts); `kantTableOfTable` (footprint-shape.tsx); `Border`, `borderOf`, `clothHem` (border.ts).
- Produces:

```ts
export function kantBorderStrips(t: KantTable, edgeSides: readonly number[] | undefined, outerMm: number, border: Border): Point[][];
// the outermost border.widthMm (sum of its bands) of the plan strip, along the chosen sides
export function toggleKantSide(t: KantTable, edgeSides: readonly number[] | undefined, side: number): number[] | undefined;
// absent = all; turning one off from "all" lists the rest; turning the last one off is refused (returns edgeSides as is);
// all on again → undefined
```

- [ ] **Step 1: Failing checks** in kant.check.ts:
  - `toggle from all`: a 4-sided table, `toggleKantSide(t, undefined, 2)` → `[0,1,3]`.
  - `last side stays`: `toggleKantSide(t, [1], 1)` → `[1]`.
  - `all again is absent`: `toggleKantSide(t, [0,1,3], 2)` → `undefined`.
  - `border strip sits outside`: every point of `kantBorderStrips` lies within `outerMm` and `outerMm − border width` of the table edge.
  - `indices follow a resized table`: the same side index names the same side after the box is resized, read through `kantTableOf` for both sizes.
  - In `border.check.ts`: `takesBorder({ category: "table-edges" })` is `true`.
- [ ] **Step 2: Run, expect FAIL:** `npm run check:kant`.
- [ ] **Step 3: Implement** `kantBorderStrips`, `toggleKantSide`, the border category, the plan trim and the 3D hem.
- [ ] **Step 4: Side handles.** `KantSideHandles`, given the table, the placement, `ctx` and `onSetEdgeSides`:
  - For each side of `kantSegments(kt, undefined)`, a 12-screen-px transparent hit line.
  - Over it, a 2 px accent line when on, or a faint dashed line when off.
  - Hover lights the side. A click calls `onSetEdgeSides(p.id, toggleKantSide(...))`, one undo entry.
  - None for a round table (`sideCount === 1`).
  - A `Tooltip`-free SVG; the hint pill says **"לחיצה מוסיפה או מסירה צד"**.
- [ ] **Step 5: Verify.**
  - Checks: `npm run check:kant && npm run typecheck`.
  - Headless: dress a rectangular table with "קאנט קטיפה", select it, click the back side. The band leaves that side, the panel's "צדדים" switch follows, and Ctrl+Z restores.
  - Set a border on the row in the item editor. The plan shows the contour, and the 3D a hem at the bottom of the drop.
- [ ] **Step 6: Commit:** `feat(studio): a קאנט's sides are picked on the plan, and it takes a contour band (EVE-67)`.

---

### Task 3: One garden bed along a block

**Files:**
- Modify: `lib/catalog/table-bed.ts`. Add `bedAlongRuns`. Extend `lib/catalog/table-bed.check.ts`.
- Modify: `components/footprint-shape.tsx`. In `dressingSpots`, when `block` is given and D4 holds, the first member returns ONE bed spot built from the block, and the other members return none.
- Check (no edit expected): `lib/scene/tables.ts:602` already passes `dressBlockOf(...)` to `dressingSpots`, so the 3D follows. `bedRunMm` (billing) stays per table (D4).

**Interfaces:**
- Consumes: `tableBlock` (footprint-shape.tsx); `blockSkeleton`, `BlockFrame` (lib/design-document/block.ts); `BED_*`, `BedSpec`, `bedOf`.
- Produces:

```ts
export function bedAlongRuns(runs: readonly (readonly Point[])[], acrossMm: number): Footprint;
// multi: one rectangle part per straight segment of every run, acrossMm wide. A run's FREE ends (not within 1 mm of
// another run's point) are pulled in by BED_END_MM; an end meeting another run is not.
export function blockBedAcross(memberDepthsMm: readonly number[], spec: BedSpec): number;
// typed width (capped at the narrowest depth) or max(BED_MIN_MM, min depth − 2 × BED_SETTING_MM)
```

- [ ] **Step 1: Failing checks** in table-bed.check.ts:
  - `straight block`: one run (−3000,0)→(3000,0), across 400 → one part, 5400 × 400.
  - `T block`: a spine plus one arm from its middle. The arm's free end is inset, and the end that meets the spine is not.
  - `across from depths`: `blockBedAcross([900, 1200], {})` → 200 (900 − 800 = 100, so the floor of 200). With `{ widthMm: 500 }` → 500.
  - In a dressing check (`check:dressing`, or `check:block` if spots are tested there), `mixed beds fall back`: a two-member block where one member has no bed → each member's own spot, as today.
- [ ] **Step 2: Run, expect FAIL:** `npm run check:table-bed`.
- [ ] **Step 3: Implement.**
  - In `dressingSpots`, when `block && block.members.length > 1`, check that every member's chips (`block.chipsOf`) hold a bed of the same `variantId` as this one.
  - If so, and this table is `block.members[0]`, return the bed spot: `at = blk.centre`, `rotation = blk.rotation`, and the footprint `bedAlongRuns([skeleton.spine, ...skeleton.arms], blockBedAcross(...))` in the block's frame. This is the frame `blockLayout` already uses.
  - Other members drop their bed spot.
  - Cache per block key, as `blockLayoutCache` does.
- [ ] **Step 4: Verify.**
  - Checks: `npm run check:table-bed && npm run check:dressing && npm run check:block && npm run typecheck`.
  - Headless: three tables grouped into a head table, a garden applied to all three ("כל השולחנות בקבוצה"). One continuous bed runs along the plan and in 3D. Ungroup: each table has its own bed again.
  - The quote still shows the bed per table.
- [ ] **Step 5: Commit:** `feat(studio): a block dressed with a garden wears one bed along its spine (EVE-67)`.

---

### Task 4: Banquettes — a corner across two stages, loose ones drawn as one

**Files:**
- Modify: `lib/design-document/edge-runs.ts`. Add `edgeCornersAcross`. Extend `edge-runs.check.ts`.
- Modify: `lib/design-document/bench.ts`. Add `looseBenchMember`. Extend `bench.check.ts`.
- Modify: `lib/design-document/measure.ts` `measureTotals` (:181). Add the across-stage corner seats (D5) as `runOf(variant, depthMm)` on the bench corner variant, the same variant `stageCorners`' bench corners resolve through `variantOf("bench")` in `measure`.
- Modify: `app/(app)/studio/canvas-stage.tsx`:
  - Beside `joinedRuns` (:1385): `cornersAcross`, from the same members.
  - `looseRuns`: `joinEdgeRuns` and `edgeCornersAcross` over `looseBenchMember` of every standalone banquette (`standaloneBench(p, benchOf)`).
  - Draw both as `pointer-events-none` overlays in the joined-runs layer, BELOW the selection layer. Mitred members are dropped from their stage's own drawing through the `joinedIds` mechanism.
- Modify: `app/(app)/outputs/placement-map.tsx` (:517). The same two overlays on the printed map.

**Interfaces:**
- Consumes: `EdgeRunMember`, `JoinedRun`, `joinEdgeRuns`, `JOIN_ANGLE_DEG`, `JOIN_GAP_MM` (edge-runs.ts); `edgeItemShape`, `edgeItemInRoom`, `EdgeItemShape` (stage.ts); `standaloneBench`, `BenchLayout` (bench.ts).
- Produces:

```ts
export interface AcrossCorner {
  kind: "outside" | "inside";
  /** outside: the d1 × d2 corner seat, room coordinates. */
  seat?: Point[];
  /** inside: each member's polygon cut on the mitre, replacing its own drawing. */
  mitred?: { stageId: string; itemId: string; polygon: Point[] }[];
  depthMm: number;          // what the quote's run adds (outside only), as stageCorners' bench corner
  members: [{ stageId: string; itemId: string }, { stageId: string; itemId: string }];
}
export function edgeCornersAcross(items: readonly EdgeRunMember[]): AcrossCorner[];
// pairs of kind "bench", not inner, on DIFFERENT stageIds, edge lines square within JOIN_ANGLE_DEG, an end of each
// within JOIN_GAP_MM of the other's edge-line end
export function looseBenchMember(p: Placement, lay: BenchLayout): EdgeRunMember; // stageId = p.id; shape in room coords
```

- [ ] **Step 1: Failing checks.**
  - edge-runs.check `outside corner across two stages`: two 2 m banquettes, depth 450 and 600, ends meeting at one outer corner → one `outside` with a 450 × 600 seat at the corner, and `depthMm` as `stageCorners` gives for one stage.
  - `inside corner is mitred`: the L's inner corner → `inside`, each polygon cut on the diagonal, the two not overlapping (area of intersection < 1 mm²).
  - `same stage is not across`: the same pair on ONE stage → `[]`, since `stageCorners` already handles it.
  - `stairs never`: kind `"stairs"` → `[]`.
  - bench.check `loose member`: a loose banquette at (1000,0), turned 90° → its member's polygon equals the layout's box turned into the room.
  - edge-runs.check `loose collinear join`: two loose members end to end → one `JoinedRun` with both members.
  - A measure check (`check:measure`, or the nearest): an across corner adds its depth once to the bench variant's run.
- [ ] **Step 2: Run, expect FAIL:** `npm run check:edge-runs && npm run check:bench`.
- [ ] **Step 3: Implement** `edgeCornersAcross`, `looseBenchMember`, and the `measureTotals` pass.
- [ ] **Step 4: Draw** on the sketch and the printed map.
  - The corner seat is drawn like `stageCorners`' bench corner (same component, room coordinates).
  - Mitred members replace their stage's own drawing of those items.
  - Loose runs and loose 90° squares are drawn over the two banquettes' bodies, with their midline, cushions and backs from the run, so no end line shows at the joint. Chairs are outside the polygon and stay as drawn.
- [ ] **Step 5: Cache.** `cornersAcross`/`looseRuns` derive from the stage and bench placements, cached per placement object (WeakMap of member shapes), not recomputed on a pan or on an unrelated drag frame. Verify with the profiler.
- [ ] **Step 6: Verify.**
  - Checks: `npm run check:edge-runs && npm run check:bench && npm run check:stage && npm run typecheck`.
  - Headless (1): two stages flush in an L, each with a banquette on its outer side. A corner seat fills the outside corner, and the quote's banquette metres grow by the corner's depth.
  - Headless (2): two loose banquettes snapped end to end. No line between them, and selecting one still shows its outline and grips (Review Focus 5).
  - Headless (3): snapped at 90°. The square is filled, and the quote is unchanged.
- [ ] **Step 7: Commit:** `feat(stages): banquettes turn a corner across two stages; loose ones that touch draw as one (EVE-67)`.

---

### Task 5: Rules, decisions, PR, Jira

**Files:**
- Modify: `.claude/rules/catalog-pictures.md`. In the 2026-11-21 bullet, replace "never a texture" with: "never STORED as a texture; drawn on the plan through `materialLook` (lib/catalog/material-look.ts, `check:material-look`)". Add that the קאנט takes a `Border`, and that a block's garden is ONE bed (`bedAlongRuns`).
- Modify: `.claude/rules/stages.md`. Banquettes across two stages get the corner seat (`edgeCornersAcross`, counted in `measureTotals`); loose ones that touch are DRAWN as one, and stay two pieces.
- Modify: `.claude/rules/studio-sketch.md`. One line: a selected קאנט shows its sides on the plan (`toggleKantSide`).
- Modify: `docs/decisions/catalog-pictures.md` (line 9's "Not built yet" list), `docs/decisions/stages.md`, `docs/decisions/studio-sketch.md`. Long entries with D1–D6.

- [ ] **Step 1:** The edits. `npm run check:context-budget && npm run checks && npm run build`.
- [ ] **Step 2:** Commit `docs: the leftovers round — rules and decisions (EVE-67)`. Then skill `shipping-a-round`: push, open the PR with before/after screenshots of each task and D1–D6 named, and wait for green CI.
- [ ] **Step 3:** Jira: comment with the hashes and the PR link → EVE-67 In Review (`2`). After Ravid merges: EVE-67 Done, since every item is built or split into its own task, which is its "Done when".

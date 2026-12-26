# Connected drawings 1b — join points in every tool (EVE-155) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every point-by-point drawing tool lands EXACTLY on the corners ■, side middles ◆, round shapes' quarter points ● and sides · of the other drawings on its canvas — the /halls trace and walls, /halls "עריכת הקווים" and corner drags, the shape editor's תוכנית and חזית, the studio's stage area tool and "עריכת הבמה", rod, LED, canopy, sail and swag, and the tape — with one marker in the canvas's topmost layer naming what it caught. Nothing new is stored.

**Architecture:** `lib/studio/joins.ts` (EVE-66: walled rooms only, sampled bows) becomes the one join module for every canvas: a `JoinTarget` is any closed or open outline WITH its curves (exact cubics, never samples), its corners and its marks, built by one builder (`outlineTarget`) from whatever a canvas holds; a `JoinIndex` buckets their sides once per gesture; `snapJoin` answers corner → mark → side. Each canvas lists its own targets in a pure module (`lib/venues/join-targets.ts`, `lib/studio/sketch-joins.ts`, `lib/catalog/shape-joins.ts`), cached per source object. `PlanCanvas` takes them as a lazy getter (`joinTargets`), reads it when a gesture starts, snaps its own tools (draw, a dragged outline point, a dragged wall corner, the tape) and hands host layers `ctx.join` / `ctx.showJoin`; the marker is ONE imperative SVG group after `topmost`, painted by ref. `snapTie`/`snapSwagEnd` become callers of `snapJoin`. The cubic window (`bezSplit`/`bezWindow`) moves out of shaped-outline.ts into geometry.ts beside `splitCubic`, so a stretch along a bowed side keeps its curve.

**Tech Stack:** Next.js 16.5, React (compiler lint on), TypeScript, SVG canvas (`components/plan-canvas.tsx`), self-checks in sibling `*.check.ts` run by `tsx`.

**Spec:** [docs/superpowers/specs/2026-11-20-connected-drawings-design.md](../specs/2026-11-20-connected-drawings-design.md) — §1, §1.1, §6's "land on another drawing" row, §7.3, step 1 of §10; DECIDEs 1, 2, 16, 17, 18, 20, 22. Plan 1a ([2026-11-20-connected-drawings-1a-wall-split-and-points.md](2026-11-20-connected-drawings-1a-wall-split-and-points.md)) is on master (the wall split, its lineage, "add a point"). EVE-66 (`docs/decisions/plan-canvas.md`, "A drawing started on a wall closes ALONG the room") is on master. Not here: the key contract (EVE-156, §6), the close along any border and grow (EVE-157, §2–§3), staying joined (EVE-158, §4).

## Global Constraints

- Worktree `.claude/worktrees/eve-155`, branch `feat/2026-12-26-eve-155-join-points` from `origin/master`; `node_modules` a junction to the main checkout's. Never touch the main checkout, develop or production.
- Pure geometry in `lib/`, no DOM, no React; its self-check in a SIBLING `*.check.ts` with a `"check:<name>"` script (CLAUDE.md, `check:check-files`). Local `assert = (c, m) => { if (!c) throw new Error("FAIL: " + m) }`.
- Canvas speed (rule file plan-canvas): no setState per pointermove for anything new (the marker is painted by ref); the targets are a getter read when a gesture starts; targets cached per source object (WeakMap); the index built once per gesture; no fresh closure handed to a memoised node.
- Every drag through `startPointerGesture`. Overlay lines `pointer-events-none`.
- **Alt frees** the point from joins everywhere (DECIDE 1). A typed length is never pulled onto a join.
- Hebrew UI copy, no gendered address; logical CSS properties; files LF; never prettier.
- Stay out of `lib/studio/block*.ts`, `lib/catalog/plan-draw.ts`, `components/item-symbol.tsx` (open PRs #138, #140, #151, EVE-201).
- No migration, no new server action, nothing new in storage (spec §10 step 1).
- Verify: `npm run typecheck`, `npm run lint`, `npm run checks`, and every check a task names.

## What EVE-66 already covers, and what this plan changes in it

| EVE-66 (on master) | After this plan |
| --- | --- |
| `JoinTarget` = a closed room outline, bows SAMPLED (`Face.boundary`), `corners` | any outline, closed or open, curves EXACT (`curves`, absolute cubics per side), `corners` + `marks` (◆ middle, ● quarter) + `offers`, `kind`, `label`, `uses` |
| `snapJoin(raw, targets, reach)` over an array, corner → middle → side | the same order over an array or a `JoinIndex`; `quarter` is a mark beside `middle`; `skip` and a per-target `offers` |
| `borderBetween` → `Point[]` along a polyline | → `{ points, curves }`, the stretch's end sides cut by `cubicWindow` (curves kept); `closeAlong` FLATTENS what it takes (its output, `{ outline, smooth }`, is unchanged) |
| `roomTargets(structure)` — the area tool's only targets | stays (rooms rebuilt with exact walls); every other target joins through the canvas's index |
| `JoinMarker` in canvas-stage's area layer (declarative) | one imperative marker in PlanCanvas after `topmost`; the area tool paints it through `ctx.showJoin` (its "· Tab להפוך" note kept) |
| after the first corner: only the start room | the start room FIRST (the close needs a ref on it — DECIDE 18), then every target |

## The tools — targets, reach, marker, keys, speed, files, checks

Reach everywhere: corners and marks 10 screen px, a side 6 px (DECIDE 1), measured on the RAW pointer. **Priority against the existing snaps:** a join, when one is in reach, beats the per-axis alignment, the gap guides, the grid and the length steps; it beats the angle lock too, except that a SIDE hit taken while an angle lock holds lands where the locked line crosses that side when the crossing is itself within the side's reach (so a wall run held to 0° that ends on a wall stays at 0°). No alignment guides are lit while a join holds. A typed length is never pulled. Alt: no join.

**Shown:** the target's whole outline lit in accent (non-scaling 2.5 px, 55 %), the mark under the pointer (■ a corner, ◆ a middle — the square turned 45°, ● a quarter point — a ring with a dot, · a dot on a side), and a pill under it naming it (below). Drawn by ONE `<g>` after `topmost` in PlanCanvas, painted by ref (attributes and `textContent`, sized `scale(mmPerPx)` at paint time), hidden at the gesture's end, on `endSnap`, on leaving draw mode, on Escape and when the pointer leaves the canvas. `pointer-events-none`.

**The pill's words** (one table, `joinWords` in joins.ts): corner `פינה`; middle `אמצע הקיר` on a wall or a room, `אמצע הצלע` elsewhere; quarter `נקודת רבע`; side `על הקיר` / `על הצלע` / `על ההיקף` (a round shape) / `על הרצפה` (the חזית floor line). With a label: `<word> של <label>` ("פינה של ורדה"). A host may add a note after ` · ` (the area tool's `Tab להפוך`). The pill's `<text>` carries `direction="rtl"`, centred.

**Keys and RTL:** joins add no key. Alt (held, or pressed mid-gesture — the canvas already tracks `altHeld`) frees. Arrow-key nudges are typed deltas and never join. The area tool's Tab (EVE-66) is unchanged. The pill is centred under the point, so it reads the same either way; it never uses left/right flow spacing.

**Speed:** `joinTargets` is called once per gesture (on the svg's pointerdown capture, lazily at the first query after it) and its array indexed once (`joinIndex`, memoised per array object). Hosts build targets from WeakMap caches per source object (a structure, a zone list, a placement list, a shape list), so a getter call between edits returns the same array. A query visits the index's cells within reach of the pointer only (each target's sides bucketed by their boxes, control points included). Draw mode already re-renders PlanCanvas per pointermove (`cursorRaw`); the join adds one indexed query to that render and nothing else. Edit-mode drags paint the marker by ref — no state.

| # | Tool | Its targets (§1.1) | Excluded | Where the snap runs | Files |
| --- | --- | --- | --- | --- | --- |
| 1 | /halls trace (zone, surface, pool, building) | walled rooms (ONE target each, DECIDE 17, labelled with the face zone's name), walls standing in no room (open targets, one per wall), traced (region) zones, features: surface, pool, structure, pergola, stage, bar, other, column (its plinth) | plants, seating, curtains, LED, items, tables, stairs, ramps, fountains, screens (DECIDE 2); a face-filling surface or building (it IS its room, DECIDE 18); features zones (their members are targets) | PlanCanvas `snapDraw` | `lib/venues/join-targets.ts`, `components/plan-canvas.tsx`, `app/(app)/halls/halls-screen.tsx` |
| 2 | /halls walls (W) | as 1 | — | `snapDraw`; a side hit lands ON the wall, so `onPick`'s `wallUnder` splits it there (plan 1a) | as 1 |
| 3 | /halls corner drag | as 1 | the rooms and walls through the dragged node (`uses`) | PlanCanvas `snapDrag` (graph node); the drop's merge/split (plan 1a) then finds a distance of 0 | as 1 |
| 4 | /halls "עריכת הקווים" (a feature's or a traced zone's points, and the point a press-drag on a side inserts) | as 1 | the outline being edited (`skip`) | `RegionOutlineEditor`'s point drag, through a new `snapPoint` prop fed by `ctx.join` | `components/venue-plan.tsx`, halls-screen |
| 5 | /halls rod / LED (RodDrawPane, no `snap`) | as 1 | — | `nextPoint`: `ctx.join` before the first-point alignment and the 45° steps | `components/rod-draw-pane.tsx` |
| 6 | /halls tape | as 1 | — | PlanCanvas `snapTape`, both ends, BEFORE the inside-a-target rule (an end on a corner measures from the corner exactly) | plan-canvas |
| 7 | Studio stage area tool (corners) | rooms, walls in no room, every OTHER stage in the sketch (`stageOutlineInRoom`, its `smooth` kept), the venue's features as arranged (the kinds of 1, `arrangedStructure`, removed ones gone), the property's region zones | a level (drawn in its stage's frame — EVE-66 D6) | `landAt`: the started room first (the close), then `ctx.join` over everything | `lib/studio/sketch-joins.ts`, `app/(app)/studio/canvas-stage.tsx` |
| 8 | Studio "עריכת הבמה" and the area preview's grips (`OutlineHandles` corners) | as 7 | the stage being shaped (`skip`); a level | a new `join` prop: a hit puts the corner ON it, bypassing `moveVertex`'s deck lengths (the refusals still judge the result) | canvas-stage |
| 9 | Studio rod, LED, canopy (RodDrawPane, no `snap`) | as 7 | — | as 5 | rod-draw-pane |
| 10 | Studio sail | `snapTie`'s candidates — CORNERS only (`offers: { marks: false, sides: false }`) — and every wall that is not an edge: its two nodes ■, its middle ◆, along it · | a candidate's middle or side (no tie kind stores one — Q2) | `snapTie` = `snapJoin` over `tieTargets(ctx)`; reach stays `TIE_SNAP_PX` (14 px) for both (Q1) | `lib/studio/ceiling-cloth.ts`, `app/(app)/studio/ceiling-cloth-node.tsx`, rod-draw-pane |
| 11 | Studio swag (draw and end drags) | another swag's end and a thing's middle (unchanged, first), then candidates with ALL their marks and sides, and walls | its own ends | `snapSwagEnd` → `snapJoin` | as 10 |
| 12 | Studio tape | as 7 | — | as 6 | plan-canvas, canvas-stage |
| 13 | Shape editor תוכנית — draw, and "עריכת הקווים"'s point drags | every OTHER plan shape of the item, the first one included (`placedPartOutline`), round shapes by their quarter points | the shape being drawn; a shape with a pin or a repeat, and a repeat's copies (DECIDE 20); front shapes | PlanCanvas `snapDraw` / `snapDrag` (vertex) | `lib/catalog/shape-joins.ts`, `app/(app)/catalog/editor/plan-view.tsx` |
| 14 | Shape editor חזית — draw and point drags | every OTHER front shape's face (`ElevationBox.front.pieces` where `asItself`), and the floor line (an open target, sides only: `על הרצפה`) | the shape being redrawn; צד (a front shape is seen edge-on there) | as 13 | lib/catalog/shape-joins.ts, `app/(app)/catalog/elevation-canvas.tsx` |

Corners and marks of a target, by the one builder (`outlineTarget`):
- A vertex is a **corner** where the outline turns by 2° or more (a straight-to-straight joint always is; `corners` given explicitly wins — a room's and a wall's nodes are all corners).
- A **run** is the stretch between two consecutive break points — a corner, or a smooth joint where a straight side meets a curved one (a rounded corner's tangent points). A smooth joint between two CURVED sides is a **quarter point** ● (a circle's and an ellipse's four, built so by `footprintOutlines`; a half circle's apex).
- Each run with no quarter point in it has a **middle** ◆ by arc length (a straight side's middle, a bowed side's middle, a rounded corner's middle — spec §1).
- A target given as SAMPLES with `smooth` indices (a stage): corners are the non-smooth points, a middle per run; a ring with no corner at all takes as quarter points its extremes along its own axes (`frameDeg`), turned with it.

## Questions the spec and DECIDEs 1–25 do not settle — and the choice taken

None is a product behaviour only Ravid can answer; each is taken here inside the spec and listed in the PR for him to overrule.

- **Q1. The sail tie's reach.** DECIDE 1 says 10 / 6 px; a sail tie pulls from 14 px today (`TIE_SNAP_PX`, tested in `check:ceiling-cloth`). **Taken:** ties and swag ends keep 14 px for corners and sides alike — the rule is `snapJoin`, the reach is the tool's; changing a reach Ravid has used is not this round's.
- **Q2. A sail corner on the MIDDLE or SIDE of a thing (a building, a stage).** A tie is `{ wall, t }`, `{ feature, corner }` or a post; nothing stores "along a feature's side", and §10 says step 1 stores nothing new. Landing it as a post would plant a pole against the building. **Taken:** a sail takes a candidate's corners only (as today) and ALL of a wall's join points (node, middle, along). **Recommended for EVE-158:** a side tie `{ kind: "feature", featureId, side, t }` carried like a corner.
- **Q3. The pill's words** — the table above. `אמצע הקיר`/`על הקיר` kept from EVE-66 for walls.
- **Q4. Rooms as exact curves.** EVE-66 read a room's bowed wall as `Face.boundary`'s samples. **Taken:** a room target is its nodes plus each wall's own curve (oriented along the face's walk), so "on a side" lands on the wall's true curve (the walls tool then splits at the same point) and a stretch keeps its bow; `closeAlong` flattens its stretch, so the area tool's output (`{ outline, smooth }`) does not change. One assertion of `check:joins` changes form: "the bow adds points, not corners" becomes "the bow is a curve, not corners".
- **Q5. The tape: a join or the item it is pressed in.** **Taken:** a join first (the spec: "an end on a corner measures from the corner exactly"), then the inside-a-target edge rule, then alignment.
- **Q6. A side hit under an angle lock** — the locked line's crossing with the side, when within reach; else the plain projection (above).
- **Q7. Calibration** (/halls, marking a length on the underlay) and **typed lengths** take no join: one measures the picture, not the plan; the other is exact by definition.
- **Q8. Group drags, a whole feature's body drag, fixtures' drags, nudges** take no join: §1 is about a POINT being placed.
- **Q9. The feature kinds** — DECIDE 2's list taken literally; a fountain, stairs, a ramp, a screen and a venue table are not in it, so they are not targets.
- **Q10. The studio's zones** — the PROPERTY's traced zones (`plan.all`, region-sourced); a face zone is already its room.
- **Q11. The index** — a uniform grid of side boxes, cell = max(250 mm, the targets' extent ÷ 48), rebuilt only when the getter hands a different array.

---

### Task 1: The join module — curves, marks, open targets, the index

**Files:**
- Modify: `lib/studio/geometry.ts` — export `cubicAt(c, t)`, `cubicWindow(c, t0, t1)` beside `splitCubic` (the bodies of shaped-outline's `bezAt`/`bezWindow`).
- Modify: `lib/studio/shaped-outline.ts` — `bezAt`/`bezSplit`/`bezWindow` read the lifted ones (no behaviour change; `check:shaped-outline` green).
- Modify: `lib/studio/joins.ts`, `lib/studio/joins.check.ts`.

**Interfaces (joins.ts):**
```ts
export type JoinMark = "corner" | "middle" | "quarter" | "side";
export type JoinKind = "room" | "wall" | "zone" | "feature" | "stage" | "shape" | "face" | "floor" | "thing";
export interface JoinTarget {
  id: string; kind: JoinKind; label?: string;
  outline: Point[];                 // its vertices
  curves?: (Cubic | null)[];        // per side, ABSOLUTE control points [a, c1, c2, b]
  closed: boolean;
  corners: number[];                // vertex indices, ascending (EVE-66's field)
  marks: JoinRef[];                 // ◆ and ● — `markOf` says which
  quarters?: number[];              // vertex indices that are quarter points
  round?: boolean;                  // no corner at all: its side reads "על ההיקף"
  offers?: { marks?: boolean; sides?: boolean }; // absent = both
  uses?: readonly string[];         // what it is drawn from (node ids, a feature id) — `skip` matches these
  area: number;                     // |area| (closed), 0 open
}
export interface OutlineInput { id: string; kind: JoinKind; label?: string; outline: readonly Point[]; edgeCurves?: readonly (EdgeCurve | null)[]; closed?: boolean; corners?: readonly number[]; smooth?: readonly number[]; frameDeg?: number; offers?: JoinTarget["offers"]; uses?: readonly string[] }
export function outlineTarget(input: OutlineInput): JoinTarget;
export function footprintTargets(id: string, kind: JoinKind, fp: Footprint, at: Point, rotationDeg?: number, opts?: { mirrored?: boolean; scale?: number; label?: string; uses?: readonly string[] }): JoinTarget[];
export interface JoinIndex { targets: readonly JoinTarget[]; /* grid */ }
export function joinIndex(targets: readonly JoinTarget[]): JoinIndex;   // memoised per array
export interface JoinReach { markMm: number; sideMm: number; skip?: string }
export function snapJoin(raw: Point, targets: readonly JoinTarget[] | JoinIndex, reach: JoinReach): (JoinHit & { target: JoinTarget }) | null;
export function joinPoint(target: JoinTarget, ref: JoinRef): Point;
export function borderBetween(target: JoinTarget, a: JoinRef, b: JoinRef, way: 1 | -1): { points: Point[]; curves: (EdgeCurve | null)[] };
export function lockOnto(hit: JoinHit & { target: JoinTarget }, from: Point, through: Point, sideMm: number): Point | null; // Q6
export function joinWords(hit: JoinHit & { target: JoinTarget }): string;
// unchanged signatures: roomTargets, closeAlong, reachesJoin, tidyOutline, areaRefusal, startTarget, areaAbs
```

- [ ] **Step 1: Failing checks** in `lib/studio/joins.check.ts` (the EVE-66 cases stay):
  - a rect target: four corners, four middles, `snapJoin` priority corner → middle → side unchanged;
  - an ELLIPSE 4000 × 2000 turned 30°: no corner; four quarter points, each the ends of its turned axes (within 0.5 mm); a pointer 5 mm off its rim at 60° lands on the rim within 0.5 mm of the true ellipse (mark `side`); `round` true;
  - a bowed side (bulge 600 on a 6 m side): its middle is the bow's apex; a pointer 3 mm off the curve at a third lands ON the cubic (distance to `cubicAt` ≤ 0.5 mm);
  - a rounded rectangle (`shapedOutline`, R 500): no corner, eight middles (four sides, four arcs), the arcs' middles on the arcs;
  - a half circle: two corners, the chord's middle, the apex a quarter point;
  - `borderBetween` both ways round a rounded, bowed outline: the two stretches' lengths sum to the outline's length within 0.1 %, and the stretch's first side is a cubic window ON the original curve (sampled, 0.5 mm);
  - an open target (one bowed wall): corners at both ends, a middle, a side; no wraparound side;
  - `offers: { marks: false, sides: false }`: only corners; `skip` drops a target by id and by `uses`;
  - the index answers exactly as the plain array, for 2 000 random pointers over 300 random targets (the same target, mark and point);
  - a room of a bowed wall: the bow is a curve, not corners (`curves[k]` set, `outline.length === 4`); the area tool's bowed close still follows the bow and returns its samples as `smooth`;
  - `lockOnto`: a run from (0, 2000) held to 0° toward (5990, 2030), with a side hit on the wall x = 6000, lands at (6000, 2000);
  - `joinWords`: "פינה של ורדה" for a labelled room corner, "אמצע הצלע" for a shape's, "על ההיקף" on a circle, "נקודת רבע" on its quarter point.
- [ ] **Step 2: Run, expect FAIL** — `npm run check:joins`.
- [ ] **Step 3: Implement.** Nearest point on a cubic: 24 samples, then a ternary refine on the best bracket (geometry.ts `edgeParamAt`'s method, cheaper first pass), skipped when the pointer is farther than the reach from the side's box (control points included). Rooms: `detectFaces`' node walk, each wall's curve turned to the walk's direction (`{ c1: curve.c2, c2: curve.c1 }` reversed). `stretch` walks sides, cutting the first and last by `cubicWindow`; `closeAlong` flattens curved pieces with `sampleEdgePoints` and marks those points smooth.
- [ ] **Step 4: Run, expect PASS** — `npm run check:joins && npm run check:shaped-outline && npm run check:footprint && npm run typecheck`.
- [ ] **Step 5: Commit** — `feat(joins): any outline is a join target — exact curves, quarter points, open targets, an index`

### Task 2: Each canvas's targets

**Files:**
- Create: `lib/venues/join-targets.ts` + `.check.ts` (`check:venue-joins`) — `venueJoinTargets(structure, zones: readonly ResolvedZone[] | readonly Zone[])`.
- Create: `lib/studio/sketch-joins.ts` + `.check.ts` (`check:sketch-joins`) — `sketchJoinTargets(property, arranged, placements, zones)`.
- Create: `lib/catalog/shape-joins.ts` + `.check.ts` (`check:shape-joins`) — `planShapeTargets(shapes, exceptId?)`, `frontFaceTargets(boxes, exceptId?)`, `FLOOR_TARGET`.
- Modify: `package.json` (three scripts).

- [ ] **Step 1: Failing checks.**
  - venue: a 6 × 4 room named "ורדה" (a face zone) + a free wall + a pool (circle ⌀3000 at (2000, 2000)) + a plant + a face-filling surface + a traced zone: the targets are the room (labelled, `uses` its four nodes), the free wall (open), the pool (round, 4 quarter points), the zone — not the plant, not the surface; the same array on a second call with the same objects;
  - sketch: two stage placements, one turned 90°: both are targets with their room outlines; a feature removed by the sketch (`FeaturePlacement.removed`) is not;
  - shapes: a base rect, a circle part, a pinned part, a repeated part: targets are the rect and the circle only; `exceptId` drops one; a front box with `asItself` gives its face pieces, and the floor line is open with no corner and no mark.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement** with WeakMap caches keyed on the source objects (a two-level map for a pair). Features through `featureFootprint` + `footprintTargets` (their rotation; a column's footprint is its plinth). Stages through `stageOutlineInRoom` + `p.stage.smooth` + `frameDeg: p.rotation`.
- [ ] **Step 4: Run, expect PASS**; `npm run typecheck`.
- [ ] **Step 5: Commit** — `feat(joins): what each canvas offers as join targets — /halls, the sketch, the shape editor`

### Task 3: PlanCanvas takes join targets, snaps its own tools, and paints one marker

**Files:** Modify `components/plan-canvas.tsx`; Create `components/join-marker.tsx` (the imperative painter + its SVG), Delete `app/(app)/studio/join-marker.tsx` (Task 4 moves its one user).

**Interfaces:**
```ts
// PlanCanvas props
joinTargets?: () => readonly JoinTarget[];
// CanvasLayerContext gains
join: (raw: Point, opts?: { skip?: string; free?: boolean; note?: string }) => (JoinHit & { target: JoinTarget }) | null; // paints
showJoin: (hit: (JoinHit & { target: JoinTarget }) | null, note?: string) => void;
joinReach: () => JoinReach;  // 10 / 6 px at the settled zoom
```

- [ ] **Step 1:** the index lifecycle — a ref `{ index, src }`; `onPointerDownCapture` marks it stale; `joinIndexNow()` builds it at the first query after (`joinIndex(joinTargets())`).
- [ ] **Step 2:** `snapDraw(p, alt)` — not alt and no typed entry: `snapJoin(raw)`; a hit → the point (through `lockOnto` for a side when the angle lock holds), guides cleared, `pending.join` set. `snapDrag` for a vertex and a graph node (with `skip` = the node id) the same. `snapTape` the same, and `beginTape`/`endAt` ask for the join BEFORE `targetAt`.
- [ ] **Step 3:** the marker: `<JoinMarkerLayer ref>` after `{topmostNode}`; draw mode paints `pending.join` in a layout effect; drags paint in their `onMove`; cleared on pointerup, `endSnap`, mode change, pointerleave, Escape.
- [ ] **Step 4:** wire `/halls` (`joinTargets` = `venueJoinTargets(structure, resolved)`, none while calibrating), the shape editor's plan (`planShapeTargets(shapes, drawingPart?.id)`), its חזית while drawing (`frontFaceTargets(boxes, drawingPart?.id)` + the floor).
- [ ] **Step 5: Verify** — `npm run typecheck && npm run lint && npm run check:joins`. A self-check for the painter is not possible (DOM); the headless look (Task 6) covers it.
- [ ] **Step 6: Commit** — `feat(canvas): drawing, a dragged point and the tape land on other drawings' join points`

### Task 4: The host layers' tools

**Files:** `components/venue-plan.tsx` (`RegionOutlineEditor.snapPoint?: (raw: Point, free: boolean) => Point`, called in the point drag; `onPointerUp` → the host's `endSnap`), `app/(app)/halls/halls-screen.tsx` (feeds it `ctx.join` with `skip` = the outline's id), `components/rod-draw-pane.tsx` (`nextPoint` joins first; a `snap` result may carry `hit` for the marker; the ring stays for a tie), `app/(app)/studio/canvas-stage.tsx` (`joinTargets` = `sketchJoinTargets(...)`; the area tool's `landAt` = start room first then `ctx.join`, its marker through `ctx.showJoin` with `Tab להפוך`; `OutlineHandles.join?: (raw: Point, free: boolean) => Point | null`).

- [ ] **Step 1: Failing check** — `check:joins` gains the area tool's landing rule as a pure function, `landingOrder(startHit, anyHit)` (the start room's hit wins whenever it is in reach).
- [ ] **Step 2: Implement** the files above.
- [ ] **Step 3: Verify** — `npm run typecheck && npm run lint && npm run check:joins && npm run check:stage-draw`.
- [ ] **Step 4: Commit** — `feat(tools): עריכת הקווים, the rod and LED, the stage tool and its grips land on join points`

### Task 5: `snapTie` and `snapSwagEnd` are callers of `snapJoin`

**Files:** `lib/studio/ceiling-cloth.ts` (`tieTargets(ctx)` cached per `TieContext`, `snapTie`/`snapSwagEnd` over it; `SnappedTie.hit?` — not stored, `newSail` copies `p`/`to` only), `lib/studio/ceiling-cloth.check.ts`, `app/(app)/studio/ceiling-cloth-node.tsx` (tie and end drags paint the marker), canvas-stage (the sail and swag `snap`s hand their hit to the pane).

- [ ] **Step 1: Failing checks** in `check:ceiling-cloth` (every existing assertion stays): a tie within reach of a wall's MIDDLE lands on it as `{ wall, t: 0.5 }`; a tie on a wall's node is `{ wall, t: 0 | 1 }` at the node; a tie beside a building's side middle is NOT tied to it (Q2: a post, or the wall if one is in reach); a swag end lands on a building's side middle (a point, nothing stored).
- [ ] **Step 2: Run, expect FAIL** — `npm run check:ceiling-cloth`.
- [ ] **Step 3: Implement.** A candidate's target: its host outline, `corners` = the indices of `hostCorners(host)`, `offers` none for a tie; a hit's corner index is `hostCorners(host).findIndex(at the hit)`. Walls: one open target per non-edge wall, curve exact.
- [ ] **Step 4: Run, expect PASS** — `npm run check:ceiling-cloth && npm run check:joins && npm run check:rail && npm run typecheck`.
- [ ] **Step 5: Commit** — `feat(cloth): a sail's ties and a swag's ends are snapJoin's — a wall's middle and ends included`

### Task 6: The look, the docs, the PR

- [ ] **Step 1: Headless** (skill `headless-browser-check`, a throwaway local Postgres — skill `local-postgres` — and a throwaway studio account; never אמרה): on /halls draw a 6 × 4 room and a round pool; trace a zone from the room's corner (■ pill "פינה"), along to its wall's middle (◆) and onto the pool's quarter point (●); "עריכת הקווים" on the zone — drag a point onto the pool's rim (·); a wall run ending on the pool's corner; the tape from a corner. In the studio: a stage from the room's wall to another stage's corner; "עריכת הבמה" — a grip onto a wall's middle; a canopy corner onto a feature's corner; a sail tie on a wall's middle. The shape editor: a second shape drawn from the base's corner to a circle part's quarter point; חזית — a point onto the floor line. Shots in `C:\Users\Ravid\AppData\Local\Temp\claude\s\225075371885\scratchpad\eve155\`.
- [ ] **Step 2:** React profiler (or a commit counter) on /halls: a hover in draw mode is one PlanCanvas render as before, an edit-mode drag frame no extra commit for the marker.
- [ ] **Step 3: Docs** — `docs/decisions/plan-canvas.md`: the EVE-66 entry's D1/D5/D7 marked as superseded, and a new entry "Every point tool lands on join points (EVE-155)" with Q1–Q11 and how it breaks; `.claude/rules/plan-canvas.md` — its EVE-66 bullet becomes the join-points rule in two lines (`npm run check:context-budget`).
- [ ] **Step 4:** `npm run typecheck && npm run lint && npm run checks`; push; `gh pr create` against master (what and why, the decisions Q1–Q11, what was verified with the shots, what is not done — EVE-156/157/158, a sail's side tie — and the deploy order: no migration, deploy as is).

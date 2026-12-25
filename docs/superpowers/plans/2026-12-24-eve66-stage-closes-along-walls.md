# EVE-66 — a stage drawing closes along the walls (connected drawings, the stage-tool slice) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In the studio's area tool (a stage or a rug drawn corner by corner), a drawing that starts on a room's wall and is clicked onto the same room's wall again closes itself ALONG the room's border. Only the new sides are drawn, the stretch is previewed dashed, and Tab flips it.

**Architecture:** A new pure module `lib/studio/joins.ts` holds the join points (corner ■, the middle of a side ◆, anywhere on a side ·) of a closed outline, the snap onto them, and the stretch of an outline between two of them. The studio's area tool (`app/(app)/studio/canvas-stage.tsx`) offers the venue's ROOMS (`detectFaces`) as join targets. It records the join the drawing started on, and on a later click onto the same room it closes along the border instead of with a straight chord. Everything stored is a plain outline: no data model change, no migration.

**Tech Stack:** Next.js 16.5 (read `node_modules/next/dist/docs/` before touching framework code), React, TypeScript, the SVG `PlanCanvas`, self-checks run with `tsx` from a sibling `*.check.ts`.

**Spec:** [docs/superpowers/specs/2026-11-20-connected-drawings-design.md](../specs/2026-11-20-connected-drawings-design.md): §1 (join points, DECIDE 1), §1.1 (row "Studio stage area tool": the walls), §2 (it closes by itself, DECIDE 3 as adapted below), DECIDE 17 and 18. QA item: [docs/qa/2026-11-20-qa-audit.md](../../qa/2026-11-20-qa-audit.md) ST-9 (its design note is followed). Ravid chose this slice on 2026-12-24: "Stage tool slice", so the spec's other steps become their own Jira tasks (Task 0).

## Decisions this plan takes (Ravid may overrule any)

- **D1. The targets are the venue's walled ROOMS only** (`detectFaces(plan.structure)`, one target per room, DECIDE 17). Other stages, features and zones join in spec step 1 proper, not here.
- **D2. The stretch taken is the one that gives the SMALLER area** (ST-9's note). A stage stands INSIDE a room, so the spec's "keep the new piece outside T" (DECIDE 3, written for a traced outline beside another) reads here as "the side the drawn corners are on". The smaller area says that. Tab flips it. *(Changed in review, 2026-12-24: the SHORTER run of wall, the smaller area only on a tie — docs/decisions/plan-canvas.md.)*
- **D3. A close needs one drawn corner OFF the room's border.** Corners clicked along a wall (today's way of drawing a stage against a wall) still add corners: the click closes only when some drawn corner stands more than `WALL_TOUCH_MM` (25 mm, lib/studio/wall-clip.ts) from the border.
- **D4. A closed-along-the-walls outline is NOT run through `squareUp`** (ST-9's note: it would pull the corners off walls that drift). The border's sampled bow points go to `onArea` as `smooth` indices, so a bowed wall's stretch stays a curve.
- **D5. Curves arrive sampled.** `detectFaces` already samples a bowed wall into its `boundary`, so `borderBetween` works on polylines in this slice. Lifting `bezSplit`/`bezWindow` out of shaped-outline.ts waits for the catalog targets (spec step 1 proper).
- **D6. Stages and rugs, not a level.** A level (`areaRefDeg !== undefined`) is drawn inside its stage's frame, where the room's walls are not the border. Round shapes (`areaShape !== "corners"`) are unchanged.
- **D7. Hint copy:** the pill under the pointer says **"פינה"** on a corner, **"אמצע הקיר"** on a side's middle, and **"על הקיר"** anywhere on a side. While a close is offered it adds **" · Tab להפוך"**.

## Global Constraints

- Work in a worktree (memory: the main checkout is shared): `git worktree add .claude/worktrees/eve66 -b feat/2026-12-24-eve66-stage-closes-along-walls origin/master`.
- Self-checks go in `lib/studio/joins.check.ts` with `"check:joins": "tsx lib/studio/joins.check.ts"` in package.json. Never an inline `isMain` block (`check:check-files`). `joins.ts` imports nothing from `node:`; the canvas imports it.
- Canvas speed (.claude/rules/plan-canvas.md): the room targets are memoised on `plan.structure`, like `walls` is today. The join hit rides the SAME `setAreaCursor` the tool already calls per move, never a second `setState`. Nothing new re-renders `PlanCanvas`.
- DECIDE 1 values: a corner and a middle pull from **10 screen px**, a side from **6 screen px** (`ctx.mm(10)`, `ctx.mm(6)`). **Alt frees** the point from joins.
- RTL and Hebrew copy as in D7. Logical properties only.
- Verify before done: `npm run typecheck`, `npm run check:joins`, `npm run check:wall-clip`, `npm run check:stage-draw`, `npm run check:stage`, `npm run check:check-files`, `npm run lint`.

## Review Focus

1. **A room with a T-junction or an L.** The closed outline follows walls into a corner where a partition meets. It must not be refused by `crossesWalls` (ST-1's rule: touching is not crossing). Pinned in Task 1 (`closes along an L room through its inside corner, and crossesWalls says no`).
2. **Corners clicked along a wall, today's way.** Start in a room corner, click twice more along the same wall, then out into the room. This must keep adding corners and must not close on the second click (D3). Pinned in Task 1 (`a drawing that has not left the border does not close`) and in the Task 2 headless run.
3. **A bowed wall.** The stretch taken along a bowed wall keeps its curve, and the stage built from it is not faceted into decks along chords. Pinned in Task 1 (`bowed stretch's points are smooth`) and the Task 2 headless run.
4. **Backspace down to nothing, then a new start.** The remembered start join is dropped with its corner, so a drawing restarted in open floor closes with a straight chord as today. Pinned in Task 2, Step 3.
5. **Two rooms sharing a wall.** A drawing started on the shared wall belongs to the room its SECOND corner stands in. It must not close along the neighbour room's border. Pinned in Task 1 (`the start is re-judged by the room the drawing goes into`).

---

### Task 0: Branch, Jira, and the split

- [ ] **Step 1:** Create the worktree and branch (Global Constraints). Copy this plan into it from `feat/2026-12-24-eve66-67-plans` and commit it alone: `docs(plan): EVE-66 — the stage tool closes along the walls`.
- [ ] **Step 2:** Jira (skill `jira-eve-workflow`): EVE-66 → In Progress (`21`). Search first (`project = EVE AND text ~ "connected drawings"`), then create the spec's remaining steps under epic EVE-3 as Tasks, labelled `P2, account-studio, feature`, with the spec path in each description:
  - "Connected drawings — join points in every tool (spec §1, §1.1, step 1)"
  - "Connected drawings — one key contract for every drawing tool (spec §6, step 2)"
  - "Connected drawings — close along a border and grow, in /halls and the shape editor (spec §2–§3, step 3)"
  - "Connected drawings — drawings stay joined (spec §4, step 4)"

  Comment on EVE-66 naming the four new keys and Ravid's 2026-12-24 choice ("Stage tool slice").

---

### Task 1: `lib/studio/joins.ts` — rooms as join targets, the snap, the stretch, the close

**Files:**
- Create: `lib/studio/joins.ts`
- Create: `lib/studio/joins.check.ts`
- Modify: `package.json` (`check:joins`)

**Interfaces:**
- Consumes: `detectFaces`, `Face` (lib/venues/faces.ts); `nodeMap`, `VenueStructure` (lib/venues/structure.ts); `Point` (lib/studio/hall.ts); `WALL_TOUCH_MM` (lib/studio/wall-clip.ts); `signedArea` or `polygonAreaMm2` (lib/studio/geometry.ts).
- Produces:

```ts
export type JoinMark = "corner" | "middle" | "side";
/** A closed outline another drawing may land on. In this slice: a walled room. */
export interface JoinTarget {
  id: string;            // the room's sorted node ids joined with "|" (stable across renders)
  outline: Point[];      // closed, Face.boundary as is (bows sampled)
  corners: number[];     // indices into outline that are real corners (wall nodes), ascending
}
export interface JoinRef { to: string; side: number; t: number; at: Point } // side = outline segment i→i+1, t ∈ [0,1]
export interface JoinHit { p: Point; ref: JoinRef; mark: JoinMark }
export function roomTargets(structure: VenueStructure): JoinTarget[];
export function snapJoin(raw: Point, targets: readonly JoinTarget[], reach: { markMm: number; sideMm: number }): (JoinHit & { target: JoinTarget }) | null;
export function borderBetween(target: JoinTarget, a: JoinRef, b: JoinRef, way: 1 | -1): Point[]; // a.at … b.at inclusive, walking outline indices up (1) or down (-1)
export function closeAlong(target: JoinTarget, drawn: readonly Point[], start: JoinRef, end: JoinRef, flip: boolean):
  { outline: Point[]; smooth: number[] } | null; // null = not closable (D3)
export function startTarget(targets: readonly JoinTarget[], start: JoinRef, second: Point): JoinTarget | null; // Review Focus 5
```

- [ ] **Step 1: Write the failing checks** in `lib/studio/joins.check.ts` (the local `assert` pattern of the other `*.check.ts`). Build structures with the same helpers `lib/venues/wall-split.check.ts` uses.
  - `snapJoin priority`: a 6000×4000 room (corners (0,0),(6000,0),(6000,4000),(0,4000)), reach `{ markMm: 100, sideMm: 60 }`. Raw (40,50) → `mark "corner"`, `p` = (0,0). Raw (3000,70) → `"middle"`, `p` = (3000,0). Raw (1500,40) → `"side"`, `p` = (1500,0), `ref.t` ≈ 0.25 on that side. Raw (1500,90) → `null`.
  - `borderBetween both ways`: refs at (1000,0) and (0,2000). The two ways' polyline lengths sum to the perimeter 20000 within 0.1%, and the shorter way passes (0,0).
  - `closes a bay off one wall`: start (1000,0), drawn [(1000,0),(1000,1500),(3000,1500),(3000,0)], end (3000,0), `flip=false` → |area| = 3 000 000 mm² (±1). `flip=true` → 24 000 000 − 3 000 000.
  - `closes along an L room through its inside corner, and crossesWalls says no`: an L of six nodes, with a partition node on one wall making a T. Start on one wall, end on the next wall round the inside corner. The outline contains that corner node, and `crossesWalls(outline, wallPolylines(structure))` is `false`.
  - `a drawing that has not left the border does not close`: start (0,0), drawn [(0,0),(2000,0)], end (2000,0) → `closeAlong` returns `null`.
  - `bowed stretch's points are smooth`: the top wall bowed (`curve` as in faces.check.ts). The stretch taken along it puts its sampled points' indices in `smooth`, and the corners' indices are not in it.
  - `the start is re-judged by the room the drawing goes into`: two rooms sharing a wall; `startTarget` with a start on the shared wall and the second corner inside room B returns B.
- [ ] **Step 2: Run, expect FAIL:** `npm run check:joins` → module not found.
- [ ] **Step 3: Implement `lib/studio/joins.ts`.**
  - Corner indices are the boundary points equal to a node's position: `detectFaces` pushes each node, then its bow samples.
  - Middle marks are at half the arc length between consecutive corners.
  - `snapJoin` tries corners and middles within `markMm` (nearest wins, corner over middle on a tie), then the nearest point on any segment within `sideMm`. Where targets share a point, the SMALLEST outline wins (DECIDE 18).
  - `closeAlong` = drawn + `borderBetween(end → start)` minus its two ends, both ways, keeping the smaller |area| unless `flip`. Return `null` per D3.
  - Interior border points that are not corners → `smooth`.
  - Cache `roomTargets` per structure object (a `WeakMap`).
- [ ] **Step 4: Run, expect PASS:** `npm run check:joins && npm run check:wall-clip && npm run check:check-files`.
- [ ] **Step 5: Commit:** `feat(studio): join points on a room's walls, and the close along them (EVE-66)`.

---

### Task 2: The area tool lands on the walls and closes along them

**Files:**
- Modify: `app/(app)/studio/canvas-stage.tsx`. The area tool's state (around :1010), `finishArea` (:1021), `nextCorner` (:1069), the key handler (:1202), and the corners tool's render and click (:3205–3293).

**Interfaces:**
- Consumes: Task 1's `roomTargets`, `snapJoin`, `startTarget`, `closeAlong`, `JoinRef`, `JoinHit`.
- Produces: nothing outside this file. `onArea(polygon, smooth?)` keeps its signature (studio-screen's `openStageFill` / `finishRugDraw` already take `smooth`).

- [ ] **Step 1: State.**
  - Add `const rooms = useMemo(() => roomTargets(plan.structure), [plan.structure])`.
  - Add `areaStart: JoinRef | null` and `closeFlip: boolean`, both reset in the existing `wasDrawing` block and whenever `areaPts` empties.
  - Turn `areaCursor` into `{ p: Point; hit: JoinHit | null; close: { outline: Point[]; smooth: number[] } | null } | null`: ONE `setAreaCursor` per move, as now.
- [ ] **Step 2: Where a corner lands.** In `nextCorner`, when `!free` and the tool draws a stage or a rug (D6):
  - For the first corner, `snapJoin(raw, rooms, { markMm: ctx.mm(10), sideMm: ctx.mm(6) })` wins over `ctx.snap`.
  - For later corners, after today's constraint and `clipToWalls`, `snapJoin` the result against the started room only (`startTarget(rooms, areaStart, areaPts[1] ?? p)`).
  - Return the hit with the point. The callers keep the point where they used it before.
- [ ] **Step 3: Click, finish, keys.**
  - The first click stores `areaStart = hit?.ref ?? null`.
  - A later click whose hit is on the started room, with `closeAlong(...)` non-null, finishes through `finishArea`'s new path. The path takes `{ outline, smooth }`, skips `squareUp` (D4), keeps the self-crossing and `crossesWalls` refusals with today's copy, and calls `onArea(outline, smooth)`.
  - Otherwise the click adds a corner, as today.
  - `Tab` while a close is offered toggles `closeFlip` (`preventDefault`, so focus does not move).
  - Backspace that empties `areaPts` clears `areaStart` (Review Focus 4).
  - Enter, a double-click, and a click on the first corner keep today's straight close.
- [ ] **Step 4: Draw.**
  - While `areaCursor.close` is set, draw its border stretch as a dashed accent line (the existing `strokeDasharray="6 4"`, `vectorEffect="non-scaling-stroke"`) and fill the would-be area at the existing 0.08.
  - Draw the mark under the pointer: ■ a 4-px square, ◆ a turned square, · a 3-px dot, in accent.
  - Draw the D7 pill beside the pointer, built like the side-length pills already drawn there. Everything `pointer-events-none`.
- [ ] **Step 5: Verify.** `npm run typecheck && npm run lint && npm run check:joins && npm run check:stage && npm run check:stage-draw`. Then headless (skill `headless-browser-check`; the throwaway studio's OWN venue, never אמרה). On a 10×8 room:
  - (a) Click the top wall at 2 m, (2,3), (5,3), and the top wall at 5 m. A 3×3 stage is built, and its back side lies on the wall.
  - (b) The same, but Tab before the last click. The preview flips to the rest of the room.
  - (c) Click a corner, along the wall at 3 m, then into the room. Corners are added, nothing closes (Review Focus 2).
  - (d) A bowed wall: the stage's back follows the bow.
  - (e) Alt held: no marks, today's behaviour.
  - (f) Backspace to empty, a restart in open floor: a straight close.

  Screenshot (a), (b) and (d) for the PR.
- [ ] **Step 6: Commit:** `feat(studio): a stage drawn off a wall closes along the room — preview, Tab flips (EVE-66, ST-9)`.

---

### Task 3: Rules, decisions, PR

**Files:**
- Modify: `.claude/rules/stages.md`. One bullet under the 2026-10-31 round's wall line: **"A drawing started on a wall closes ALONG the room (EVE-66, `lib/studio/joins.ts`, `check:joins`)"**. It says: a click back onto the same room closes along the border, no `squareUp`, bows as `smooth`, Tab flips, rooms only. Keep the file under 12 KB (`npm run check:context-budget`).
- Modify: `docs/decisions/stages.md`. The long entry under the same bold title, with D1–D7 and why. *(Both moved in review, 2026-12-24, to `.claude/rules/plan-canvas.md` and `docs/decisions/plan-canvas.md`: that rule file loads for `joins.ts` and `canvas-stage.tsx`, and the stages one was at its 12 KB budget.)*
- Modify: `docs/qa/2026-11-20-qa-audit.md`. ST-9 → built, with the commit.

- [ ] **Step 1:** Write the three edits. Run `npm run check:context-budget && npm run checks`.
- [ ] **Step 2:** Commit (`docs(stages): the close along the walls — rule and decision (EVE-66)`). Then follow skill `shipping-a-round`: push, open the PR (what is built, the screenshots, D1–D7 named as decisions Ravid may overrule), and wait for green CI.
- [ ] **Step 3:** Jira: comment with the commit hashes and the PR link → EVE-66 In Review (`2`). Done only after Ravid merges.

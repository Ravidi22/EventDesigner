# Part shapes — Plan 2: rods — an arm takes any line, section and thickness

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Commit after every task; a task is done only when its checks are green.

**Goal:** On a candlestick and a chandelier, the ARMS (the `rod` kind) can be reshaped: picked from
a gallery (ישר · S · C · מגילה · ברבור) or drawn as a line with curve handles in part mode (board S3);
given a section (עגול · מרובע · שטוח · חבל · מעוטר), a thickness at the start and at the end in מ״מ,
and an ornament along the arm (ללא · עלים · חרוזים). Whatever sits at an arm's end (cup, candle,
guard, shade, drip pan, bulb, flame) moves with it. Every row that sets nothing looks exactly as today.

**Architecture:** Plan 1's pattern. The recipes stay as they are: they only NAME each arm they build
(`Part.run`, non-visual). A rod form is a second pass inside `withForms`, after the turned pass:
every run of a reshaped rod part becomes ONE `sweep` primitive (a tube along a planar path, with a
section and a taper), laid in the run's own vertical plane between its built start and end. What
rides the end is found by GEOMETRY: a part the registry marks `rides: "arms"` whose axis stands on
the run's end, and every emitter there, moves by however far the end moved (DECIDE 14). Absent forms
= the same build object. The editor gains a rod "צורה" card and a rod part mode beside Plan 1's turned ones.

**Tech Stack:** TypeScript, Next.js 16.5 (React 19, React Compiler), three.js via @react-three only in `components/scene/`, `tsx` self-checks.

**Spec:** [docs/superpowers/specs/2026-12-08-part-shapes-design.md](../specs/2026-12-08-part-shapes-design.md) — §1 (the rod kind), §2 (`PartForm` rod fields), §3 (editor, 3D), §5 step 3, DECIDEs 1–3, 9–11, 13–15. Board: https://claude.ai/artifact/WT95T8ZEWVdqea11qqBc5c, page "צורת החלקים", **S3** (`project/Shapes-Rod.dc.html`). Plan 1 (what this builds on): [2026-12-08-part-shapes-1-turned.md](2026-12-08-part-shapes-1-turned.md) and the rule bullet "A part has a KIND…" in `.claude/rules/catalog-shapes-and-editor.md`.

**Branch:** `feat/2026-12-10-part-shapes-2-rods`, stacked on `feat/2026-12-08-part-shapes` (PR #29, unmerged), worktree `.claude/worktrees/part-shapes-2`. The PR targets `feat/2026-12-08-part-shapes`; retarget to master once #29 merges (the `shipping-a-round` skill).

## Plan-level decisions (beyond the spec)

- **P1. Part sizes leave this plan.** Plan 1's closing table scoped "Plan 2 — Rods and part sizes". Typed
  sizes (spec 2026-11-29 §2.4: a part's height/⌀ typed, the item growing when it no longer fits)
  touch every turned part and the row's own dimensions — a different risk from a new geometry. They
  become their own plan, next after this one. Here the arm's מידות are READ (שלוחה · עלייה, "מחושב"),
  as Plan 1's P2. The same goes for the PLAN footprint following a longer reach (spec §3, DECIDE 6):
  a drawn end may reach past the row's box in the room, and the plan symbol stays as it is until
  part sizes make the item grow.
- **P2. The whole-item inset (Plan 1's P4) stays out.** S3's "×8 from above" is drawn as a small SVG
  of the copies (bearing + reach), not a second WebGL view.
- **P3. A rod path is stored in its CHORD frame.** x runs along the arm's chord (its built start →
  its built end), y off it, up positive, both in chord lengths; the first point is (0, 0). So a
  gallery pick (which ends at (1, 0)) keeps every candle exactly where the recipe put it, on every
  tier; an upper tier's shorter arms keep their own reach; only a DRAWN end that moves carries what is
  on it along. A chord standing (near) vertical takes its plane from the first segment's bearing, else +x.
- **P4. "ציור מחדש" (S3's redraw tool) is not built.** A line is made by clicking on it to add points
  and dragging; the banner shows no tool switch.
- **P5. "חיבורים" is read, not chosen.** S3 draws it as two selects; moving a part elsewhere on the tree
  is out of this round (spec §7). The card states what the arm starts from and what rides its end.
  "שמירת הזרוע בספרייה" is the library (Plan 6) and is not drawn.
- **P6. A run is NAMED by the recipe; what rides it is FOUND.** A chain of 3 rods or 30 beads is
  ambiguous to geometry, so each recipe tags each arm's primitives with `Part.run` (non-visual, like
  `stackR`). What sits at the end is found: `PartDef.rides` + the part's axis within `RIDE_MM` (1 mm)
  of the run's end on the plan, the NEAREST end winning — derived, never stored (DECIDE 14).
- **P7. Drops and the chandelier's garland do not ride.** They hang between arms or under them, not on
  an end; they stay where the recipe put them, and the panel's words do not promise otherwise.
  **Amended (R11, then R17 in the final review):** what hangs on an arm follows it. A chain hung AT an
  end rides that end (R11); the garland, which crosses every tier-0 arm, and a candlestick's "full"
  chain at 0.7 of its arm are TIED along the arm (`Part.tie`) and move with that point of it (R17). Only
  what neither sits on an end nor is tied (drops between the arms, the column, a centre candle) stays.
- **P8. Sections.** The arm's path is PLANAR (its run's vertical plane), so the section's frame is
  exact without parallel transport: `across` = the plane's horizontal normal, `up` = across × tangent.
  round = a circle; square = half-side r, a face up; flat = 2r across × 0.6r up (board S3's tile — a
  strip lying flat); rope = round, radius × (1 + 0.18·cos(3θ − 2π·s / (8r))) (three strands, one turn
  per 4 diameters); ornate = round, swelling to 1.35 r at a knop every 10 r of length. A form with no
  `section` builds the run's own: a box arm square, anything else round.
- **P9. The build sheet's form lines wait for master.** Spec §3 has each part list its form on the build
  sheet ("זרוע · S משלכם · עגול 14→8 מ״מ · ×8"); the build sheet (PR #26) is on master but not on PR
  #29's branch, so this stacked branch cannot reach it. It is the first step of the next plan, once #29
  has taken master — for turned and rod parts together, through `formWords`.

## Global constraints

- **Absent = to the digit.** `npm run check:item-parity` stays `773 scenes, 0 failed, 0 moved` after
  every task WITHOUT re-writing the baseline. `Part.run` and `Part.asBuilt` join `piece`/`stackR` in
  `NON_VISUAL_PART_KEYS` (lib/scene/parity.ts). If a task moves a row, it is a bug.
- `npm run typecheck`, `npm run lint`, `npm run checks` green after every task.
- three / @react-three only in `components/scene/` (`check:scene-boundary`); no price or cost in
  `lib/scene`, `components/scene`, `lib/catalog/part-forms.ts`, `lib/catalog/rod-path.ts` — add the
  latter to `CLIENT_FACING` (lib/suppliers/cost-boundary.ts), as Plan 1 did part-forms.ts (`check:costs`).
- New self-checks are sibling `*.check.ts` files with their own `check:*` script (`check:check-files`).
- Units (CLAUDE.md, DECIDE 11): a rod's THICKNESS is typed in מ״מ (whole numbers, 2–60, a diameter);
  reach and rise read in ס״מ. Paths are stored as chord fractions, never mm.
- "Do not offer what does nothing": the rod card shows only where the settled build has a run of that
  part (`pieces.rods`); `reshapeable(kind)` still limits it to the candlestick and the chandelier.
- One `useHistory`: a drag (point or handle) is one undo step (`hist.amend` while dragging, `hist.commit`
  on release); a tile pick, a typed number, a sharpen, a delete — one `hist.set` each.
- RTL; copy never guesses gender; heights in ס״מ.

## Review focus

1. **A chord that stands vertical or is a few mm long** (a sputnik arm pointing straight down; a fan arm
   with n = 1): the plane falls back to the first segment's bearing, else +x; no NaN in any point,
   and a sweep is still built. Test in Task 4 (`sputnik`, and a hand-made vertical run).
2. **What rides, and what does not, when a drawn end moves:** cup, candle, guard, shade, drip pan, arm
   shade, bulb and the flame's emitter at that end move by the end's delta; the centre candle on an
   odd count, the drops, the garland and the column stay; a rider is moved once, by its nearest end.
   Test in Task 4.
3. **A hostile rod payload** (10 000 points, NaN, a first point not at (0, 0), `edgeCurves` of the
   wrong length, `thickMm` 0 / 1000 / one number, an unknown section or ornament, a rod form on a
   turned key and a turned form on a rod key): cleaned on save and on read. Test in Task 1.
4. **A reshaped row read back by the editor:** the runs in the SETTLED (already reshaped) build report
   the chord AS BUILT (`Part.asBuilt`), not the moved end — drawing, saving, reopening and drawing
   again never drifts. Test in Tasks 4 and 5.
5. **Both kinds at once, and copies:** a cup reshaped (turned) and the arms reshaped (rod) on one row —
   the cup lathe rides its arm's end; all 8 arms of a ring become 8 sweeps from one form; no form →
   `withForms` returns the same object. Test in Task 4.

---

## File map

| File | Responsibility |
|---|---|
| `lib/catalog/part-registry.ts` | `PartDef.rides?: PartKey` on the parts that sit on an arm's end. |
| `lib/catalog/part-forms.ts` | `PartForm` gains the rod fields; the rod gallery; `rodPathOf`; `cleanForms` keeps rod parts; `formWords` for rods. |
| `lib/catalog/rod-path.ts` (new) | The pure path maths: sampling, editing (move / handle / add / remove / sharpen), nearest point, chord ↔ arm frame. |
| `lib/scene/types.ts` | Part `sweep`; `Part.run`, `Part.asBuilt`. |
| `lib/scene/sweep.ts` (new) | `sweepTriangles` — the tube's mesh, pure. |
| `components/scene/scene-geometry.ts` | `case "sweep"` → `sweepGeometry`. |
| `lib/scene/overhead.ts`, `lib/scene/items.ts` | arms tagged with `run`; `partSpan` knows `sweep`. |
| `lib/scene/rod-forms.ts` (new) | `rodRuns`, `reshapedRods` (the rod pass, riders, ornament). |
| `lib/scene/part-forms.ts` | `withForms` runs the rod pass after the turned one. |
| `lib/scene/pieces.ts` | `rodParts(scene)` — the editor's view of the runs. |
| `lib/catalog/editor-tree.ts` | rod rows' `formWords`. |
| `app/(app)/catalog/editor/rod-form-card.tsx` (new) | The rod panel groups: צורה · חתך ועובי · חיבורים · מידות. |
| `app/(app)/catalog/editor/rod-form-view.tsx` (new) | Rod PART MODE (S3): the line, its handles, the point card, the copies from above. |
| `app/(app)/catalog/editor/scene-view.tsx`, `appearance-modal.tsx` | `BuiltParts.rods/runs`; part mode dispatched by kind. |

---

### Task 0: The worktree and the baseline

- [ ] **Step 1:** In `.claude/worktrees/part-shapes-2` run `npm ci` (no dev server may run from this folder while it does — Plan 1's Task 0 lost half of `node_modules` that way). Leave the main checkout's untracked files alone.
- [ ] **Step 2:** `npm run typecheck && npm run lint && npm run checks` — expected green; `npm run check:item-parity` — expected `773 scenes, 0 failed, 0 moved`. If the base is not green, stop and say so.
- [ ] **Step 3:** Commit this plan — `docs(plan): part shapes Plan 2 — rods`.

### Task 1: The rod form — model, gallery, cleaning; what rides an arm

**Files:** modify `lib/catalog/part-registry.ts` (+ `part-registry.check.ts`), `lib/catalog/part-forms.ts` (+ `part-forms.check.ts`), `lib/catalog/types.ts` (only if `PartForm` is re-exported there).

**Interfaces:**

```ts
// part-registry.ts — PartDef
/** It sits on the END of a part of this key (a candle on an arm): when that part's line is reshaped
 *  and its end moves, this part moves with it (spec DECIDE 14). Derived, never stored. */
rides?: PartKey;

// part-forms.ts
export type RodSection = "round" | "square" | "flat" | "rope" | "ornate";
export type RodOrnament = "leaves" | "beads";
export interface PartForm {
  preset?: string;
  profile?: RevolvePoint[];                 // turned (Plan 1)
  /** Rod: the line, in the run's CHORD frame (x along built start → built end, y off it, up +, both in
   *  chord lengths); the first point is (0, 0). Wins over `preset`. */
  path?: Point[];
  /** Rod: one per edge of `path` (length path.length − 1); null = straight. Cubic, as lib/studio/hall.ts EdgeCurve. */
  edgeCurves?: (EdgeCurve | null)[];
  section?: RodSection;
  /** Rod: diameters in mm at the start and at the end (DECIDE 11). Absent = as built. */
  thickMm?: [number, number];
  ornament?: RodOrnament;
}
export interface RodPreset { key: string; label: string; path: Point[]; edgeCurves: (EdgeCurve | null)[] }
export const ROD_MAX_POINTS = 24;
export const ROD_X: readonly [number, number] = [-0.5, 2];
export const ROD_Y: readonly [number, number] = [-1.5, 1.5];
export const ROD_THICK_MM: readonly [number, number] = [2, 60];
/** A rod line: points in the chord frame, points[0] = (0, 0); one curve per edge, null = straight. */
export interface RodPath { points: Point[]; curves: (EdgeCurve | null)[] }
/** A line as it may be stored or edited: 2..ROD_MAX_POINTS finite points, the first set to (0, 0), the
 *  rest clamped to ROD_X/ROD_Y, 3 decimals; curves of the wrong length dropped (straight); else null. */
export function cleanRodPath(points: unknown, curves: unknown): RodPath | null;
export function rodGallery(kind: SymbolKind | undefined, key: PartKey): readonly RodPreset[];
export function rodPathOf(kind: SymbolKind | undefined, key: PartKey, form: PartForm | undefined): RodPath | null; // drawn path, else preset's, else null
export function formWords(kind, key, form): string | null; // extended for rods
```

- [ ] **Step 1: The registry.** Add `rides: "arms"` to: candlestick `cup`, `candles`, `guards`, `shades`; chandelier `bobeches`, `candles`, `armShades`, `bulb`. Nothing else rides (P7). In `part-registry.check.ts`: those eight ride `arms`; `drops`, `crystal`, `column`, `body` ride nothing. Run `npm run check:part-registry` — PASS.
- [ ] **Step 2: The check first** — in `part-forms.check.ts` add:
  - every `rodGallery("chandelier", "arms")` and `("candlestick", "arms")` preset: first point (0, 0), last (1, 0), `edgeCurves.length === path.length − 1`, passes `cleanForms` unchanged; the gallery keys are exactly `straight · s · c · scroll · swan` with labels ישר · S · C · מגילה · ברבור;
  - `cleanForms("chandelier", { arms: X })` for X: a path of 10 000 points → dropped (no path kept — "dropped, not cut", Plan 1's rule); a point NaN → path dropped; a first point (0.2, 0.1) → set to (0, 0); x 9 / y −7 → clamped to `ROD_X`/`ROD_Y`; `edgeCurves` of the wrong length → curves dropped, the path kept straight; `thickMm` 0 → 2, 1000 → 60, `[5]` or `"8"` → dropped; `section: "zigzag"` / `ornament: "fire"` → dropped; a valid drawn form with curves → kept to 3 decimals exactly;
  - a `profile` on `arms` and a `path` on `column` are dropped (each kind keeps only its own fields);
  - `formWords("chandelier", "arms", { preset: "s" })` → `"S"`; `{ path: 4 points }` → `"משלכם · 4 נקודות"`; `{ section: "rope", thickMm: [14, 8] }` → `"לפי הציור · חבל · 14→8 מ״מ"`; `{ preset: "c", ornament: "beads" }` → `"C · חרוזים"`.
- [ ] **Step 3: Write it.** The gallery, one list ARM for both kinds (chord frame, (x, y); curves as `{c1, c2}`):

  | key | label | path | edgeCurves |
  |---|---|---|---|
  | straight | ישר | (0,0) (1,0) | null |
  | s | S | (0,0) (0.5,−0.12) (1,0) | {(0.15,−0.22),(0.32,−0.2)} · {(0.68,−0.04),(0.88,0.2)} |
  | c | C | (0,0) (1,0) | {(0.1,−0.45),(0.9,−0.45)} |
  | scroll | מגילה | (0,0) (0.14,−0.2) (0.3,−0.06) (1,0) | {(0.04,−0.12),(0.14,−0.26)} · {(0.14,−0.12),(0.24,−0.04)} · {(0.55,−0.1),(0.85,0.12)} |
  | swan | ברבור | (0,0) (0.35,0.35) (1,0) | {(0,0.3),(0.15,0.45)} · {(0.6,0.3),(0.95,0.2)} |

  `cleanForms` keeps, per key, only the fields of `formOf(kind, key)`: turned → `preset` of the turned gallery, `profile`; rod → `preset` of the rod gallery, `path` (+ `edgeCurves`), `section`, `thickMm`, `ornament`. A rod form with none of them is dropped. `formWords` rod: `[shape, section?, thick?, ornament?]` joined " · " — shape = "משלכם · N נקודות" for a drawn path, else the preset's label, else "לפי הציור"; then the section only when stated (עגול · מרובע · שטוח · חבל · מעוטר), the thickness only when stated (`"14→8 מ״מ"`), the ornament only when stated (עלים · חרוזים).
- [ ] **Step 4:** `npm run check:part-forms && npm run check:part-registry && npm run typecheck` — PASS. Commit — `feat(catalog): a rod part's own line, section and thickness — stored and cleaned`.

### Task 2: The path maths

**Files:** create `lib/catalog/rod-path.ts`, `lib/catalog/rod-path.check.ts`; modify `package.json` (`"check:rod-path": "tsx lib/catalog/rod-path.check.ts"`), `lib/suppliers/cost-boundary.ts` (`CLIENT_FACING` += `"lib/catalog/rod-path.ts"`).

**Interfaces:**

```ts
// RodPath and cleanRodPath come from ./part-forms (Task 1).
/** The line as a polyline: straight edges as their two ends, curved ones in `steps` pieces. */
export function sampledPath(p: RodPath, steps?: number /* 12 */): Point[];
/** Point i moved to (x, y), its two handles carried with it; i = 0 refused (the start is fixed); clamped to ROD_X/ROD_Y. */
export function movedRodPoint(p: RodPath, i: number, x: number, y: number): RodPath;
/** A handle of edge e moved; on a straight edge the curve is made first with its handles at its thirds. */
export function movedHandle(p: RodPath, e: number, which: "c1" | "c2", x: number, y: number): RodPath;
/** Edge e split at t (0 < t < 1) by de Casteljau — the line looks the same; refused past ROD_MAX_POINTS. */
export function addedRodPoint(p: RodPath, e: number, t: number): RodPath;
/** A middle point taken out, its two edges joined (c1 of the first, c2 of the second; straight if both were). */
export function removedRodPoint(p: RodPath, i: number): RodPath;
/** The handles touching point i laid onto it — a sharp corner (Alt+click). */
export function sharpenedAt(p: RodPath, i: number): RodPath;
/** Where on the line `q` is nearest: its edge, t, and the distance (chord lengths). */
export function nearestOnPath(p: RodPath, q: Point): { edge: number; t: number; d: number };
/** The chord frame of a run in its ARM frame (mm; x out along its bearing from its start, z up): a chord
 *  (len, rise). `toArm`/`toChord` convert both ways. */
export function chordFrame(len: number, rise: number): { toArm(q: Point): { x: number; z: number }; toChord(a: { x: number; z: number }): Point };
```

- [ ] **Step 1: The check first** — `rod-path.check.ts`: `sampledPath` of every preset starts (0,0) and ends (1,0), a straight path is 2 points, a curved edge 13; `movedRodPoint(p, 0, …)` returns `p` unchanged; moving a middle point by (dx, dy) moves its handles by the same; `movedHandle` on a straight edge creates `{c1, c2}`; `addedRodPoint` of the S preset at (1, 0.5) leaves `sampledPath` within 1e-6 of the original line at 50 samples and adds one point; `removedRodPoint` of that point gives back 3 points; `removedRodPoint(p, 0)` and of the last point are refused; `sharpenedAt` puts both touching handles on the point; `nearestOnPath` of a point on the C preset's curve has `d < 1e-3`; `chordFrame(300, 40)`: `toArm({x:1,y:0})` = (300, 40), `toArm({x:0,y:1})` is perpendicular to the chord with z > 0 and length 300, `toChord(toArm(q)) ≈ q`.
- [ ] **Step 2:** Write `rod-path.ts` to pass it. Every result passes through `cleanRodPath` (Task 1).
- [ ] **Step 3:** `npm run check:rod-path && npm run check:costs && npm run check:check-files` — PASS. Commit — `feat(catalog): the rod line's maths — sample, edit, the chord frame`.

### Task 3: The `sweep` primitive

**Files:** modify `lib/scene/types.ts`, `components/scene/scene-geometry.ts`, `lib/scene/overhead.ts` (`partSpan`), any other exhaustive switch `tsc` names; create `lib/scene/sweep.ts`, `lib/scene/sweep.check.ts`; `package.json` (`"check:sweep": "tsx lib/scene/sweep.check.ts"`).

**Interfaces:**

```ts
// types.ts — PartShape
/** A rod swept along a PLANAR path (./rod-forms.ts): `path` in the part's frame about `at` (mm, z up,
 *  at least 2 points), its radius running from r[0] at the start to r[1] at the end, its section
 *  (P8 of plan 2026-12-10). Both ends closed. */
| { shape: "sweep"; path: Vec3[]; r: [number, number]; section: RodSection; at: Vec3; segments?: number; material?: MaterialRef }
// Part
/** The arm (one copy of a repeated rod part) this primitive is, or a piece of — named by the recipe.
 *  Never geometry; the parity guard strips it. */
run?: string;
/** On a sweep the rod pass made: the run as the recipe built it — its start, end, radius, section and
 *  points — so the editor reads the chord as built, never the moved end. Never geometry. */
asBuilt?: { a: Vec3; b: Vec3; r: number; section: "round" | "square"; path: Vec3[] };

// sweep.ts
export function sweepTriangles(p: Extract<Part, { shape: "sweep" }>): { positions: number[]; indices: number[] }; // mm, about `at`
```

- [ ] **Step 1: The check first** — `sweep.check.ts`: a 2-point path along +x, 300 mm, `round`, r [5, 5], segments 8: every side vertex is 5 mm from the axis (to 1e-6) and the mesh is closed (every edge shared by two triangles); r [7, 4]: the first ring at 7, the last at 4; `square`: the first ring's 4 corners at 5·√2, one face horizontal; `flat`: half-width across 5, half-height up 1.5; `rope`: radii between 0.82·5 and 1.18·5, not all equal; `ornate`: the largest radius 1.35·5 (±2%), the smallest 5; a path with a 90° bend builds no NaN and no inverted triangle (every face normal points away from the path); a 2-point path of length 0 returns empty arrays.
- [ ] **Step 2:** Write `sweep.ts`: rings along `sampledPath`-dense points (≤ 4 mm apart where the radius is modulated, else at the path's points), each ring in the plane's frame (P8 — `across` constant, `up` = across × tangent; a bend's ring takes the mean of the two tangents), caps as fans.
- [ ] **Step 3:** In scene-geometry.ts, `sweepGeometry(part)` from `sweepTriangles` — positions `(m(x), m(z), m(y))` as `frondGeometry` does, `computeVertexNormals`; `partGeometry`'s `case "sweep"`. `partSpan` (overhead.ts): the path's z span + the larger radius. Add `"run"` and `"asBuilt"` to `NON_VISUAL_PART_KEYS`.
- [ ] **Step 4:** `npm run check:sweep && npm run typecheck && npm run check:scene-boundary && npm run check:scene-viewer && npm run check:item-parity` — PASS, parity 0 moved. Commit — `feat(scene): a sweep — a rod along a line, its section and its taper`.

### Task 4: The recipes name their arms; the rod pass

**Files:** modify `lib/scene/items.ts`, `lib/scene/overhead.ts` (+ `items.check.ts`, `overhead.check.ts`), `lib/scene/part-forms.ts`; create `lib/scene/rod-forms.ts`, `lib/scene/rod-forms.check.ts`; `package.json` (`"check:scene-rod-forms": "tsx lib/scene/rod-forms.check.ts"`).

**Interfaces:**

```ts
// rod-forms.ts
/** One arm as built: its primitives' indices in build order, start a and end b (body frame mm), its
 *  points, radius and section — read from `asBuilt` on a sweep this pass made. */
export interface RodRun { piece: PartKey; run: string; a: Vec3; b: Vec3; end: Vec3; path: Vec3[]; r: number; section: "round" | "square"; bearingDeg: number; indices: number[] }
export function rodRuns(parts: readonly Part[]): RodRun[];
/** Within RIDE_MM of an end on the plan, a rider is that end's. */
export const RIDE_MM = 1;
/** One part list (loose, or one request's) with every run of a reshaped rod part swept; riders moved;
 *  the same array when nothing changed. `emitters` (loose list only) are moved in place of a copy. */
export function reshapedRods(parts: Part[], kind: SymbolKind, forms: ReadonlyMap<PartKey, PartForm>, emitters?: EmitterRequest[]): { parts: Part[]; emitters?: EmitterRequest[]; used: Set<PartKey> };
```

- [ ] **Step 1: Name the arms.** Every primitive of one arm gets the same `run`, unique in the build: items.ts `arm()` takes a `run` argument (the box, and every bead of an S-arm); candleRing / turnedCandlestick / candleTiers (`o${i}` outer, `i${i}` inner) / candleFan pass theirs; overhead.ts — the arms style's three rods per arm and the crystal style's one rod (`${k}:${i}` by tier and arm), sputnik's cylinder per arm. In `items.check.ts` / `overhead.check.ts`: a 6-arm ring builds exactly 6 runs; an S-arm's beads are one run; a 2-tier classic arms chandelier with 5 + 3 lights builds 8 runs of 3 rods; every primitive tagged `arms` has a `run`. Parity 0 moved.
- [ ] **Step 2: The check first** — `rod-forms.check.ts`, through `itemBody` on real recipes:
  - a 6-arm ring candlestick, `forms.arms = { preset: "s" }`: 6 sweeps tagged `arms`, no box left tagged `arms`; each sweep's last point (+ `at`) equals its arm's built end to 0.01 mm; every cup and candle unmoved; the build's other parts deep-equal the build without the form, arm primitives aside;
  - `{ path: [(0,0), (1.2, 0.3)] }`: each end moves to `toArm(1.2, 0.3)`; that arm's cup, candle, guard and the candle's flame EMITTER move by the same delta; the centre candle (7 arms) and the `drops` do not;
  - `{ section: "rope", thickMm: [14, 8] }` alone: sweeps along the BUILT path (an S-arm's beads become one sweep through their centres), r [7, 4], section rope; `{}` → no change;
  - the classic arms chandelier with `forms.arms = { preset: "c" }`: 8 sweeps; `bobeches` and `candles` (and `armShades` when the spec has them) stay on the ends; the garland and column unmoved;
  - sputnik: an arm pointing straight down builds a sweep with no NaN (Review focus 1);
  - `forms.arms` AND `forms.cup = { preset: "bowl" }` with a moved end: the cup's lathe sits on the moved end (Review focus 5);
  - no forms → `withForms(...) === build`; a request's key gains `:r:<hash>` only when its parts changed;
  - `rodRuns` of a build already reshaped reports each run's `a`/`b` AS BUILT (from `asBuilt`) and `end` as moved (Review focus 4);
  - ornament `beads`: spheres along each sweep, none at its two ends; `leaves`: `frond` parts in pairs; both tagged `arms` with the run.
- [ ] **Step 3: Write `rod-forms.ts`.** `rodRuns`: group by (`piece`, `run`) in build order; a primitive's ends — cylinder: `at` and `at` + h along its axis (rotDeg/tiltDeg, as cage.ts `rod` builds it), box: centre ± w/2 along `rotDeg` at z + h/2, sphere: its centre twice; the run's points chained, coincident ones merged; `a` = first, `b` = last; `r` = the first primitive's (box: min(d, h)/2); section box → square. `reshapedRods`: for each run of a key with a form — the path = `rodPathOf` (P3, mapped through `chordFrame` into the run's vertical plane at its `bearingDeg`), else the built points; r = `thickMm`/2 else the built r at both ends; section = the form's, else the built one; ONE `sweep` at `a` in the first primitive's material, `piece`, `run`, `asBuilt`; then the ornament; then riders — every part whose `PartDef.rides` is the run's key and whose `at` (x, y) is within `RIDE_MM` of `b` (x, y), assigned to its NEAREST run end only, translated by (end − b); emitters likewise.
- [ ] **Step 4: Wire it.** `withForms` (lib/scene/part-forms.ts): after the turned pass, the rod pass over `b.parts` (with `b.emitters`) and every request (`:r:${hash}` key, as `:f:`), same-object rule unchanged. `formOf(kind, key) === "rod"` gates it.
- [ ] **Step 5:** `npm run check:scene-rod-forms && npm run check:scene-part-forms && npm run check:items && npm run check:overhead && npm run check:item-scene && npm run check:part-fields && npm run check:item-parity` (0 moved) `&& npm run check:costs && npm run check:scene-boundary` — PASS. Commit — `feat(scene): an arm takes its own line — every copy, and what sits on its end, with it`.

### Task 5: What the view tells the editor; the tree

**Files:** `lib/scene/pieces.ts` (+ `pieces.check.ts`), `app/(app)/catalog/editor/scene-view.tsx`, `lib/catalog/editor-tree.ts` (+ check).

**Interfaces:**

```ts
// pieces.ts
export type RodView = {
  /** The FIRST run's chord as built, in its arm frame (mm): reach along its bearing and rise. */
  len: number; rise: number;
  /** Its line as built, in chord fractions — what "משלכם" starts from with no preset. */
  builtPath: RodPath;
  /** Built diameter (mm) and section — the thickness fields' placeholders. */
  thickMm: number; section: "round" | "square";
  /** The current end in the arm frame (mm) — the מידות; it differs from (len, rise) once drawn. */
  end: { x: number; z: number };
  /** The part it starts from (the turned stack nearest its start on the plan whose span holds it), and what rides its end. */
  from?: PartKey; ends: PartKey[];
  /** Every copy from above, for the ×N inset. */
  copies: { bearingDeg: number; reach: number }[];
};
export function rodParts(scene: Scene): { rods: Set<PartKey>; runs: Map<PartKey, RodView> };
// scene-view.tsx — BuiltParts gains
rods: ReadonlySet<PartKey>; runs: ReadonlyMap<PartKey, RodView>;
```

- [ ] **Step 1: The check first** — `pieces.check.ts`: a 6-arm ring's scene → `rods` has `arms`, `runs.get("arms")` has 6 copies, `from` = `neck`, `ends` ⊇ [`cup`, `candles`]; the classic chandelier → `from` = `column`, `ends` ⊇ [`bobeches`, `candles`]; after a drawn path that moves the end, `len`/`rise` are unchanged and `end` is the moved one (Review focus 4).
- [ ] **Step 2:** Write `rodParts`; spread it into `BuiltParts` beside `turnableParts`.
- [ ] **Step 3: The tree.** `editor-tree.ts`: a rod row's `formWords` from Task 1's `formWords` (the row already carries `form: "rod"` and the glyph); `editor-tree.check.ts`: `arms` reads nothing until a form is set, then `"S"`.
- [ ] **Step 4:** `npm run check:scene-pieces && npm run check:editor-tree && npm run typecheck` — PASS. Commit — `feat(editor): the view says which arms can be reshaped, and how they are built`.

### Task 6: The rod panel (board S3's aside)

**Files:** create `app/(app)/catalog/editor/rod-form-card.tsx`; modify `app/(app)/catalog/appearance-modal.tsx`.

**Interfaces:**

```ts
export function RodFormCard(props: {
  kind: SymbolKind | undefined; partKey: PartKey; form: PartForm | undefined; view: RodView;
  labelOf(key: PartKey): string;          // part-registry labels
  onPick(form: PartForm | null): void;    // one hist.set
  onEdit(): void;                         // enters part mode
}): JSX.Element;
```

- [ ] **Step 1: The groups,** each a `FoldRow variant="panel"`, in S3's order above the גימור card:
  - **צורה** — summary `formWords ?? "לפי הציור"`. Tiles (4-column grid, each the preset's line drawn at 28 × 36 with its thickness): "לפי הציור" (clears `path`/`edgeCurves`/`preset` only — section, thickness and ornament stay), ישר · S · C · מגילה · ברבור, "משלכם" (seeded from the picked preset, else `view.builtPath`). Then `Button variant="outline" size="sm"` "עריכת הצורה" with the note "הזרוע נפתחת לבד, בחזית".
  - **חתך ועובי** — summary "עגול · 14 → 8 מ״מ" (the built section and diameter when nothing is said, as "כמו בציור · …"). Five section tiles (S3's drawings), a radio group; `NumberField`s "עובי בהתחלה (מ״מ)" and "עובי בקצה (מ״מ)", whole numbers 2–60, the built diameter as placeholder, an empty field clears its side back to built (both empty → no `thickMm`); "קישוט לאורך" `Segmented` ללא · עלים · חרוזים.
  - **חיבורים** — read-only (P5): "מתחילה ב" `labelOf(view.from)` (none → "הגוף"); "בקצה" the riders' labels joined " ← "; the note "מה שבקצה נע עם הזרוע למקום החדש."
  - **מידות** — read-only: "שלוחה X · עלייה Y ס״מ · מחושב" from `view.end`.
- [ ] **Step 2: Where it shows.** In the part panel the card replaces Plan 1's `PartFormCard` slot when `reshapeable(kind) && formOf(kind, key, style) === "rod" && pieces?.rods.has(key)`. Generalise the modal's `turnable(key)` into `shapeable(key)` (turned and turnable, or rod and in `rods`) wherever it gates the card, the double-click and part mode.
- [ ] **Step 3:** `npm run typecheck && npm run lint` — PASS. Headless (`headless-browser-check`): a ring candlestick supplier draft — click an arm, pick S, the room bends all arms and the candles stay; pick "חבל" and type 14 / 8 — a rope tapering; Ctrl+Z steps back one pick at a time. Screenshots to `docs/qa/2026-12-10-part-shapes-2/`. Commit — `feat(editor): an arm's צורה, section and thickness`.

### Task 7: Rod PART MODE (board S3)

**Files:** create `app/(app)/catalog/editor/rod-form-view.tsx`; modify `app/(app)/catalog/appearance-modal.tsx`, `app/(app)/catalog/editor/part-form-view.tsx` (the banner's kind chip takes the kind).

**Interfaces:**

```ts
export function RodFormView(props: {
  title: string;                                  // "זרועות"
  path: RodPath;                                  // chord frame
  view: RodView;                                  // len, rise, copies, from, ends
  thickMm: [number, number];                      // resolved (form, else built)
  labelOf(key: PartKey): string;
  picked: number | null; onPicked(i: number | null): void;
  onChange(path: RodPath, gesture: PartFormGesture): void;
}): JSX.Element;
```

- [ ] **Step 1: The drawing** (S3): an `<svg>` on the dotted ground, the arm in its true front view (arm frame → screen through `chordFrame(view.len, view.rise)`; RTL — the start at the right, the arm reaching left); the part it starts from as a faint dashed stub with its name; the line drawn as a band thick → thin (the resolved `thickMm` at scale) under a 1.5px accent centre line; the start a filled dot (fixed), the end a filled dot, middle points hollow; each curved edge's two handles as small squares on lines to their points; what rides the end drawn faint and dashed AT the end (a cup and a candle) with "בקצה: <ends>"; measures "שלוחה X ס״מ" under it and "עלייה Y ס״מ" beside it, from the current end; "מתחילה ב<from> · N ס״מ מלמטה" beside the start. At the view's end-bottom corner the copies from above (`view.copies`, S3's 150px figure) captioned "×N בטבעת · כולן משתנות יחד".
- [ ] **Step 2: The hand.** Through `startPointerGesture`: a drag on a point → `movedRodPoint`; a drag on a handle → `movedHandle`; a click on the line → `addedRodPoint` at `nearestOnPath`; a double-click on a middle point or Delete → `removedRodPoint`; Alt+click on a point → `sharpenedAt`. A drag is `live` frames then one `commit`; the rest `set`. The pill: "לחיצה על הקו מוסיפה נקודה · גרירה מזיזה · גרירת ידית מעקלת · Alt — פינה חדה · Delete מוחק".
- [ ] **Step 3: The point card:** "נקודה N" — שלוחה and גובה in ס״מ from the start (arm frame through `chordFrame`), `NumberField`s to one decimal; typing is one `hist.set`. The start's card says "נקודת ההתחלה — קבועה" and has no fields.
- [ ] **Step 4: The modal.** Part mode dispatches on `formOf(kind, partMode)`: turned → `PartFormView`, rod → `RodFormView`; the banner's chip "מסלול — קו, חתך ועובי" for a rod. "משלכם"/part mode with no stored path starts from the picked preset's path, else `view.builtPath` (written to the form on the first edit, never on entry). Escape, the tree switch between shapeable parts, Delete on the picked point, and every other key behave as Plan 1's part mode.
- [ ] **Step 5: Verify.** `npm run typecheck && npm run lint && npm run checks`. Headless: a classic arms chandelier — double-click an arm, drag the end out and up; the room after "תלת־ממד" shows all 8 arms longer with their candles and drip pans on the new ends; add a point on the line, bend a handle, Alt-sharpen, Delete it; Escape back to the item; one Ctrl+Z per drag. A candlestick with S-arms — a handle drag. Screenshots to `docs/qa/2026-12-10-part-shapes-2/`. Commit — `feat(editor): part mode for an arm — its line, its handles, its copies`.

### Task 8: The rows that motivated it; record the round

- [ ] **Step 1:** As Plan 1's Task 7, in a THROWAWAY studio on develop (the `live-data-changes` skill: backup first, copies made by a script that only READS the originals, the studio deleted after, Ravid's rows compared with the backup): "שנדליר מריה תרזה זהב" and a candlestick from his 2026-11-21 photographs — reshape the ARMS toward the photograph (gallery + part mode, section and thickness). Photo | before | after: `docs/qa/2026-12-10-part-shapes-2/t8-photo-before-after.png`. Production is never touched.
- [ ] **Step 2:** `.claude/rules/catalog-shapes-and-editor.md` — extend the "A part has a KIND…" bullet: rods — `Part.run` names an arm, the rod pass in `withForms`, chord-frame paths (P3), `rides` + `RIDE_MM`, `asBuilt`, the `sweep` part and its sections (P8), the rod card and part mode; P1–P7 in a line each. `.claude/rules/scene-3d.md` — one line: Part `sweep` (`lib/scene/sweep.ts`, `check:sweep`).
- [ ] **Step 3:** The spec §5, step 3: "**Built in Plan 2 (PR #N)** — ornament leaves/beads; no redraw tool (P4); part sizes move to their own plan (P1)." Fill "Built — and what Plan 2 hands on" below.
- [ ] **Step 4:** `npm run checks && npm run check:item-parity` — PASS. Commit; push; open the PR against `feat/2026-12-08-part-shapes` (the `shipping-a-round` skill), Draft, "Ravid merges". Jira only if asked.

---

## Built — and what Plan 2 hands on

Built as planned (Tasks 1–7), with rulings R1–R18 in the ledger (R16–R18 from the final review). Task 8 reshaped the arms of two of
Ravid's rows on copies in a throwaway studio on develop (backup first, originals only read and
unchanged after, the studio deleted): `docs/qa/2026-12-10-part-shapes-2/t8-photo-before-after.png`.

**What the rows showed (2026-12-11)**
- **No run named wrongly** on either row: the candlestick's four S arms (×4, the centre candle stays)
  and the Maria Theresa's 72 arms on four tiers (×72) are each one run, from the body / the column.
- **Every rider followed:** cup, candle and wind guard on the candlestick; drip pan and candle on
  every chandelier arm.
- **The floating necklace — FIXED in the final review's wave (R17).** Under P7 as first written the
  necklace stayed where the recipe hung it, so ANY line change (a gallery pick too) left it in the air
  or the arms dipping through it (מגילה, end raised 9 cm: under the lowest tier). It is now tied where
  it crosses every tier-0 arm (`Part.tie`, f = that point's arc-length fraction) and moves by how far
  that point of the arms moved, interpolated by angle so it stays a circle; a candlestick's "full"
  chain at 0.7 of its arm the same. Seen headless: `docs/qa/2026-12-10-part-shapes-2/fx-02-room-straight.png`,
  `fx-03-room-c.png`. The drops between the arms still stay, by design.
- **The sections beside the photographs:** מעוטר at 16 → 10 mm reads as a beaded crystal arm, close to
  the 2026-11-21 candelabrum. The Maria Theresa's photographed arms are big C-scrolls with leaves.
  The מגילה preset's curl is a hook at 0.14 of the chord, about 7 cm on a 52 cm reach, and 72 of them
  knot into a gold mass at each tier's root. That needs a larger scroll tile, then עלים (built but
  not tried on these rows).
- **One form for every tier.** A Maria Theresa's tiers cannot differ yet; that is a tier's own form
  (Plan 6, DECIDE 3).

**Part mode's limits (board S3, tell Ravid)**
- The start's words sit UNDER the drawing, not beside the start (the overlap fix).
- The copies figure is drawn only for 2+ copies. It lays every tier on ONE ring (×72), draws a
  backward arm (x < 0) outward, and ignores `tiltDeg`.
- The reach text can clip under a short thick arm.
- A double-click on the line is add + remove: two undo steps.
- `startZ` is body-local; stacked bodies are untested.

**Deferred minors a later plan inherits (ledger, Tasks 3–7)**
- **Rod pass:** `reshapedRods` on an already-reshaped build matches riders at `run.b`, not `run.end`
  (`withForms` always starts fresh today). `ridesOf` is rebuilt per part, and the rider predicate is
  written twice (pieces.ts / rod-forms.ts). pieces.ts' rod view wants its own `rod-view.ts`.
  "5 + 3" tiers are not buildable (R12).
- **Sweep:**
  - `sweepSpan` under-reports a mitred V-bend's lowest point (≤ 0.41 r).
  - The rope/ornate seam smears a pattern across the last strip.
  - `turnPart`'s sweep arm is unchecked.
  - A sharp 90° rope/ornate corner folds a few inside faces (R10).
- **Card:**
  - Re-picking the current tile, or emptying an empty field, is a no-op undo step.
  - The צורה summary repeats the section words.
  - A built diameter under 2 mm breaks "the other side stays built".
  - The tile markup is copied 3× (a shared `ShapeTile`).
  - `NumberField emptyValue` is not in the ui rule.
- **Fixed in the final review's wave (2026-12-11):** the garland and the full chain tied (R17);
  thickness and joins read START ← END, the pair in a right-to-left isolate (`thickWords`); `flipPart`
  turns `asBuilt` over too; an END within `ROD_MIN_END` (0.05 chord) of the start refused; a rope's /
  ornate rod's rings `ringGap(r)` apart (r held to 4–12 mm); an upright chord's plane from its nearest
  sibling run (R18); a typed point through the no-op guard.
- **To Plan 3 (part sizes):**
  - The arm's שלוחה · עלייה typed, the item growing with it, and the plan symbol following a longer
    reach (P1).
  - The build sheet's form lines for turned and rod parts, once master is in the base (P9).

## The next plans (Plan 1's table, as it stands after P1)

| Plan | Spec step | What |
|---|---|---|
| **3 — Part sizes** | §2.4 of spec 2026-11-29 | First, master into the base and the build sheet's form lines (P9). `MapAppearance.sizes` typed in מידות for turned and rod parts (an arm's reach and rise, a body's height and ⌀); the item grows when a part no longer fits ("הפריט גדל ל־…"); the whole-item inset in part mode (Plan 1's P4). |
| **4 — Cut parts** | 4 | Board B4 as designed: stones, strands as sequences; then a chair's seat and back with openings. |
| **5 — Shells** | 5 | sides · pleats · open ends · wall; arm shades, wind guards, drums, the lampshade, a chair's skirt. |
| **6 — Arrangement, "+ חלק", starting point** | 6, 7 | Levels with their own form; `addedParts`; "נקודת התחלה" and keep-mine. |
| **7 — Library; lamp, chair, vase** | 8, 9 | `library_items` kind `form`; the lamp's גבעול and the vase's רגל (Plan 1's P1); those products through the tools above. |

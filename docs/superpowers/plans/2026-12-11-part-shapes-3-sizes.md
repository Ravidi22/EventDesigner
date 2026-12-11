# Part shapes — Plan 3: part sizes — a part takes its own height, ⌀, reach and rise

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Commit after every task. A task is done only when its checks are green.

**Goal:** On a candlestick and a chandelier, a reshapeable part's מידות can be TYPED: a turned part's height and ⌀, and an arm's reach (שלוחה) and rise (עלייה). Every copy of a repeated part follows. What stands on a part that grew taller rides up with it. When a typed size no longer fits inside the item, the item GROWS in the same undo step, and the panel says so ("הפריט גדל: גובה 63 ס״מ"). Part mode shows the whole item beside the part (the inset Plan 1 left out, P4). The build sheet lists each part's form ("S · מרובע · 14 ← 8 מ״מ"). Every row that sets nothing looks exactly as today.

**Architecture:** Plans 1–2's pattern. A size is a PASS OVER THE BUILD, never a recipe rewrite. `withForms` gains a third input, `sizes`:
1. The turned FORM pass runs as today.
2. A new turned SIZE pass (lib/scene/part-sizes.ts) scales each stack of a sized part. If the part is the item's SPINE, it lifts everything above it; otherwise it lifts only what stands on its own axis.
3. The ROD pass (rod-forms.ts) lays a sized arm's line through ONE similarity (a scale and a turn in the arm's plane) that takes the shown arm's end to the typed point. Riders and ties follow as they do today.

Growth is a pure fixed-point fit (`fitDimensions`). *(Superseded by R12 — one round at the row's own dimensions — then by R19: growth by what THIS edit added over the draft before it. See "Built" below.)* The editor's 3D view gains `insetOf` (the build sheet's front line drawing of the settled build). Absent `sizes` = the same build object.

**Tech Stack:** TypeScript, Next.js 16.5 (React 19, React Compiler), three.js via @react-three only in `components/scene/`, `tsx` self-checks.

**Spec:**
- [docs/superpowers/specs/2026-12-08-part-shapes-design.md](../specs/2026-12-08-part-shapes-design.md): §1 (every part: צורה · מידות · גימור), §2 ("Sizes stay as spec 2026-11-29 §2.4"), §3 (editor part mode with "the whole item inset"; plan footprint follows; build sheet form lines), DECIDEs 6, 11, 13, 15.
- [docs/superpowers/specs/2026-11-29-item-editor-parts-and-finishes-design.md](../specs/2026-11-29-item-editor-parts-and-finishes-design.md): §2.4 (`MapAppearance.sizes`, the overall size is the master, a typed part that no longer fits grows the item and says so), DECIDEs 8, 25.
- Boards S1 (the panel's מידות group) and S2 (part mode, "the whole piece inset"): https://claude.ai/artifact/WT95T8ZEWVdqea11qqBc5c, page "צורת החלקים".
- What this builds on:
  - [Plan 1](2026-12-08-part-shapes-1-turned.md) (P2, P4);
  - [Plan 2](2026-12-10-part-shapes-2-rods.md) (P1, P2, P9, "Built — and what Plan 2 hands on");
  - the PR #38 body (rulings R11–R19).

**Branch:** `feat/2026-12-11-part-shapes-3-sizes`, worktree `.claude/worktrees/part-shapes-3`, stacked on `feat/2026-12-10-part-shapes-2-rods` (PR #38, itself on #29). The PR targets `feat/2026-12-10-part-shapes-2-rods`. Merge order: #29 → #38 → this one, each retargeted to master after the one below merges (the `shipping-a-round` skill). The base already carries master's build sheet (`lib/build-sheet/`, via #29's updated branch), so P9's "master into the base" is done.

## Plan-level decisions (beyond the spec)

Each is a call made for Ravid; he can overturn any.

- **S1. A size is a PASS, not per-category layout functions.**
  - **What:** Spec 2026-11-29 §2.4 asked for `candleLayout`/`chandelierTiers` layouts that lay typed parts and let the untyped ones absorb the rest ("the base is the rest"). This plan scales the built stacks and arms instead, and lifts what stands on them.
  - **Why:** It works on every style at once. It keeps parity by construction (Plans 1–2's proof). It needs no rewrite of 10 recipes.
  - **Cost if wrong:** No neighbour shrinks to make room. A taller body makes a taller item, never a shorter neck. Layouts can still come later behind the same `sizes` field.
- **S2. A typed size is the part AS THE EDITOR SHOWS IT, and every copy takes the same change.**
  - **Turned part:** the FIRST stack's height and widest ⌀ as DRAWN (after its form). Every stack of the part is scaled by the same `kz` / `kr`.
  - **Arm:** the END of the LONGEST run (R13) in its arm frame. Every run of the part takes the same similarity `s = T / E` (complex numbers in the arm plane, horizontal + i·up), about its own start. `E` is the shown arm's current end, `T` the typed one. A straight arm typed to a reach and a rise ends exactly there.
  - **Why:** One field per measure; the tiers keep their proportions.
  - **Cost if wrong:** A tier cannot be sized on its own until Plan 6's levels.
- **S3. Spine or local.**
  - **The spine:** a stack of a part that does NOT repeat, standing in the LOOSE list on the item's axis (within `AXIS_MM` of (0, 0)) — a candlestick's body, base or neck, a chandelier's column or crown.
  - **When the spine is sized:** the whole item's height is remapped by `liftAt`. Below its bottom nothing moves. Inside its span a thing moves in proportion (a chandelier arm at mid-column stays at mid-column). Above its top everything moves by Δ. This covers every loose part, every instanced request's `at`, and every emitter.
  - **Any other stack** (a cup, a bobeche, a chandelier candle) lifts only what stands on its OWN axis (within `AXIS_MM`) — the candle on that cup and its flame.
  - **How a part moves:** rigidly, never resized, and WITH WHAT CARRIES IT:
    1. An arm (a run) moves by `liftAt` of its START: an arm out of the column's middle stays at its middle.
    2. What rides an arm's end moves as that arm. "Rides" is `PartDef.rides`, matched as the rod pass matches it (`riddenBy`, `RIDE_MM` on the plan); emitters at an end are matched the same way.
    3. A tied part (`Part.tie`) moves as its first tied run.
    4. Everything else moves by `liftAt` of its BOTTOM (a sphere's `at.z − r`), so what stands on the floor under the spine stays.

    Without rules 1–3 a candle on a mid-body arm (`candleTiers`) would leave its arm.
- **S4. Growth comes from SIZES only, and the item never shrinks.**
  - **The method:** `fitDimensions` builds the draft twice at its dimensions: with its forms and sizes, and with its forms and no sizes. Where the first is bigger on an axis, that axis grows by the excess. Repeat at most `FIT_ROUNDS` (5) times. Round up to whole centimetres.
  - *Superseded by R12 (one round, no `FIT_ROUNDS`), then by R19: the two builds are the draft AFTER this edit and the draft BEFORE it, at the same dimensions; an axis grows only by `after − max(before, own)`. See "Built" below.*
  - **Forms never grow the item.** A drawn end is a FRACTION of the chord, so it re-lays with the size and can never converge. To make a drawn arm's reach count, type it.
  - **A smaller size never shrinks the item.**
  - **Cost if wrong:** A drawn arm past the box still leaves the plan symbol small until its reach is typed.
- **S5. Units.**
  - Height and rise are heights: whole ס״מ (the project rule).
  - ⌀ and reach are ס״מ to one decimal: a taper is 2.2 cm.
  - Everything is stored as whole millimetres.
  - A rod's thickness stays in מ״מ (DECIDE 11).
- **S6. A candlestick's CANDLE size stays `MapAppearance.candles`** (CandleSpec `diameterMm`/`heightMm`, read by every candlestick recipe). The candles' מידות fields write it through `candlePatch`. `sizes` never holds `candles` on a candlestick. One number, two doors. (A chandelier's candles have no CandleSpec; they take `sizes` like any turned part.)
- **S7. The inset is a LINE DRAWING, not a second WebGL view.** It is the build sheet's front view (`viewOf`/`pathOf`, lib/build-sheet/project.ts) of the settled build: the part in accent, the rest faint. Why: one GL context per screen; the drawing is pure and checked.
- **S8. The build sheet names each part's form** (`BuildPart.form` = `formWords`). A sweep's section reaches the card's words. The typed sizes need nothing new on the sheet: it measures the build, which now has them.
- **S9. Plan 2's carried items are fixed here** (Tasks 8–9). The two "for Ravid's eye" items (the מגילה curl's size; one form for every tier) are NOT changed. The first is his call on the tile; the second is Plan 6.

## Global constraints

- **Absent = to the digit.** `npm run check:item-parity` stays `773 scenes, 0 failed, 0 moved` after every task WITHOUT rewriting the baseline. With no `sizes` (and no `forms`), `withForms` returns the SAME object. A row that moves is a bug.
- `npm run typecheck`, `npm run lint`, `npm run checks` green after every task.
- three / @react-three only in `components/scene/` (`check:scene-boundary`). No price or cost in `lib/scene`, `components/scene`, `lib/catalog/part-forms.ts`, `lib/catalog/part-sizes.ts`, `lib/catalog/part-fit.ts`, `lib/build-sheet/`. Add the two new catalog files to `CLIENT_FACING` (lib/suppliers/cost-boundary.ts) (`check:costs`).
- New self-checks are sibling `*.check.ts` files with their own `check:*` script (`check:check-files`).
- Units: see S5. Number pairs in Hebrew text go in a bidi isolate (`thickWords` in lib/catalog/part-forms.ts is the model).
- "Do not offer what does nothing": the מידות fields show only where the part's form card shows (`turnable`/`rodable` in appearance-modal.tsx).
- One `useHistory`:
  - a typed field is ONE `hist.set`, its growth inside the same set;
  - a part-mode drag stays `hist.amend` while live, then `hist.commit` on release (growth is never computed on a live frame);
  - a no-op edit adds no step.
- `.claude/rules/catalog-shapes-and-editor.md` is at 11995 of 12000 bytes (`check:context-budget`). New detail goes to `docs/decisions/catalog-shapes-and-editor.md`, and the short rule gets condensed.
- RTL; arrow keys flip under RTL; copy never guesses gender.

## Review focus

1. **Copies of different sizes.** A tiered candlestick (`candleTiers`, outer `o*` and inner `i*` arms) and a four-tier chandelier.
   - A typed reach puts the LONGEST arm's end exactly on it. Every other arm is scaled and turned by the same `s` about its own start.
   - A typed cup height scales every cup by the same `kz`.
   - Test: Tasks 2 and 3.
2. **Nothing floats and nothing sinks under a spine.** A sized candlestick body keeps the foot on the floor. The arms out of its top, and everything riding them (cups, candles, guards, their flames), rise by exactly Δ. The collar still overlaps the body's new top. In `candleTiers` the outer arms (out of the body's middle) move in proportion, and their candles stay on them. On a chandelier's column, the arms within its span move in proportion with their bobeches and candles, and the crystal requests rise with it. A sized cup lifts its own candle and flame, never the centre candle. Test: Task 2.
3. **Growth that converges, rounds up and never shrinks.**
   - A body typed past the item's height grows the height to whole cm, and the built body is exactly the typed height.
   - A reach past the box grows a round item's ⌀.
   - A smaller size, a form alone, or a holder-only candle above the item's height grows nothing.
   - Test: Task 4.
4. **A hostile sizes payload:** NaN, a string, a negative height, 0, 10⁹, a rod field on a turned key and a turned field on a rod key, `candles` on a candlestick, an unknown key. Cleaned on save and on read. Test: Task 1.
5. **Sizes with forms, and degenerate arms:**
   - a baluster form plus a typed ⌀: the widest AS DRAWN is the typed one;
   - a drawn arm ending at (1.2, 0.3) plus a typed reach: the end is exactly there;
   - a rise typed straight up (reach 1 cm): no NaN, the riders on the end;
   - a typed size on a part the style does not build: nothing happens.
   - Test: Tasks 2 and 3.

---

## File map

| File | Responsibility |
|---|---|
| `lib/catalog/part-sizes.ts` (new) | `PartSize`, bounds, `cleanSizes`, `patchSize`, `sizeAt`, `sizedByCandleSpec`, `growthWords`. |
| `lib/catalog/types.ts` | `MapAppearance.sizes`. |
| `lib/catalog/actions.ts` | `cleanSizes` on save, beside `cleanForms`. |
| `lib/scene/part-sizes.ts` (new) | `liftAt`, `turnedScales`, `sizedTurned` — the turned size pass. |
| `lib/scene/rod-forms.ts` | `rodTurns`; `reshapedRods` takes `turns`; riders matched at `run.end`. |
| `lib/scene/part-forms.ts` | `withForms(b, kind, forms, sizes?)` runs the three passes. |
| `lib/scene/items.ts` | `itemBody` hands it `cleanSizes(...)`. |
| `lib/catalog/part-fit.ts` (new) | `fitDimensions` — the growth fixed point. |
| `lib/build-sheet/inset.ts` (new) | `partInset` — the whole item's front line drawing with one part marked. |
| `lib/build-sheet/derive.ts`, `app/(app)/catalog/build-sheet/sheets.tsx` | `BuildPart.form`; the sweep card's section. |
| `app/(app)/catalog/editor/size-fields.tsx` (new) | The מידות group: turned (גובה · קוטר) and rod (שלוחה · עלייה). |
| `app/(app)/catalog/editor/shape-tile.tsx` (new) | The one tile both cards draw (Task 9). |
| `app/(app)/catalog/editor/part-form-card.tsx`, `rod-form-card.tsx` | The read-only measures give way to `SizeFields`; tiles through `ShapeTile`. |
| `app/(app)/catalog/editor/scene-view.tsx` | `BuiltParts.insetOf`. |
| `app/(app)/catalog/editor/part-form-view.tsx`, `rod-form-view.tsx`, `rod-form-layout.ts` | The inset; Plan 2's part-mode minors. |
| `app/(app)/catalog/appearance-modal.tsx` | `setSize`, growth in the same step, the growth note. |

---

### Task 0: The worktree and the baseline

- [ ] **Step 1:** The worktree exists and `npm ci` has run. No dev server may run from this folder while it installs.
- [ ] **Step 2:** `npm run typecheck && npm run lint && npm run checks` — expected green. `npm run check:item-parity` — expected `773 scenes, 0 failed, 0 moved`. If the base is not green, stop and say so.
- [ ] **Step 3:** Commit this plan — `docs(plan): part shapes Plan 3 — part sizes`.

### Task 1: The size — model, bounds, cleaning

**Files:** create `lib/catalog/part-sizes.ts`, `lib/catalog/part-sizes.check.ts`. Modify:
- `lib/catalog/types.ts`;
- `lib/catalog/actions.ts` (beside `cleanForms`, line ~159);
- `package.json` (`"check:part-sizes": "tsx lib/catalog/part-sizes.check.ts"`);
- `lib/suppliers/cost-boundary.ts` (`CLIENT_FACING` += `lib/catalog/part-sizes.ts`).

**Interfaces:**

```ts
// types.ts — MapAppearance
/** A part's own size, by part key (plan 2026-12-11 Plan 3): what was TYPED, in mm. Absent = as built,
 *  to the digit. Per row, never per shade. Cleaned on save and on read (cleanSizes). */
sizes?: Record<string, PartSize>;

// part-sizes.ts
export interface PartSize {
  /** Turned: the height of the part as the editor shows it (its first stack, as drawn). */
  heightMm?: number;
  /** Turned: its widest diameter as drawn. */
  diameterMm?: number;
  /** Rod: where the END of its longest arm stands, in the arm's frame — out along its bearing… */
  reachMm?: number;
  /** …and up from its start (negative = down). */
  riseMm?: number;
}
export const SIZE_HEIGHT_MM: readonly [number, number] = [10, 5000];   // whole cm: stored to 10 mm
export const SIZE_DIAMETER_MM: readonly [number, number] = [2, 5000];  // to 1 mm
export const SIZE_REACH_MM: readonly [number, number] = [10, 5000];    // to 1 mm
export const SIZE_RISE_MM: readonly [number, number] = [-5000, 5000];  // whole cm: stored to 10 mm
/** Whether part `key`'s size lives in another field: a candlestick's candles are CandleSpec's (S6). */
export function sizedByCandleSpec(kind: SymbolKind | undefined, key: PartKey): boolean;
export function cleanSizes(kind: SymbolKind | undefined, raw: unknown): Record<PartKey, PartSize> | undefined;
export function sizeAt(appearance: MapAppearance | undefined, key: PartKey): PartSize | undefined;
/** A new appearance with part `key`'s size set; null clears it; an empty `sizes` is deleted (byte-equal to a row never touched). */
export function patchSize(appearance: MapAppearance, key: PartKey, size: PartSize | null): MapAppearance;
export interface Dims { widthMm?: number; depthMm?: number; heightMm?: number; diameterMm?: number }
/** "הפריט גדל: קוטר 64 · גובה 63 ס״מ" — the axes that grew, in that order (קוטר for a round item, else
 *  רוחב · עומק), each in whole ס״מ; null when nothing grew. */
export function growthWords(before: Dims, after: Dims, round: boolean): string | null;
```

- [ ] **Step 1: The check first.** In `part-sizes.check.ts`:
  - `cleanSizes("candlestick", { body: { heightMm: 455, diameterMm: 33.4 } })` → `{ body: { heightMm: 460, diameterMm: 33 } }`.
  - `{ arms: { reachMm: 301.6, riseMm: -84 } }` on a chandelier → `{ arms: { reachMm: 302, riseMm: -80 } }`.
  - **Hostile input:** each of these is dropped:
    - a height of NaN, `"40"`, 0 or −10;
    - `reachMm` on `body`, `heightMm` on `arms`;
    - any field on `candles` of a CANDLESTICK;
    - an unknown key `frame`, `crystal` (cut — Plan 4), `tiers`;
    - a non-object value, an array.
  - **Clamped:** a height of 10⁹ → 5000; a rise of −10⁹ → −5000; a ⌀ of 1 → 2.
  - A key left with no field is dropped. Nothing left → `undefined`.
  - `cleanSizes("chandelier", { candles: { heightMm: 200 } })` is KEPT (no CandleSpec there).
  - `patchSize(a, "body", null)` on the only size → no `sizes` key at all.
  - `growthWords({ heightMm: 500, diameterMm: 400 }, { heightMm: 630, diameterMm: 400 }, true)` → `"הפריט גדל: גובה 63 ס״מ"`.
  - `growthWords({ widthMm: 400, depthMm: 400, heightMm: 500 }, { widthMm: 640, depthMm: 400, heightMm: 630 }, false)` → `"הפריט גדל: רוחב 64 · גובה 63 ס״מ"`.
  - Equal dims → `null`.
- [ ] **Step 2: Write it.** The fields a key keeps follow `formOf(kind, key)`:
  - turned → `heightMm`, `diameterMm`;
  - rod → `reachMm`, `riseMm`;
  - anything else → nothing.

  `actions.ts`: `const sizes = cleanSizes(SYMBOL_BY_CATEGORY[category], owned.sizes)`, stored exactly as `forms` is (absent when undefined).
- [ ] **Step 3:** Run `npm run check:part-sizes && npm run check:part-forms && npm run check:costs && npm run check:check-files && npm run typecheck` — PASS. Commit — `feat(catalog): a part's own size — stored, bounded and cleaned`.

### Task 2: The turned size pass

**Files:** create `lib/scene/part-sizes.ts`, `lib/scene/part-sizes.check.ts`. Modify:
- `lib/scene/part-forms.ts` (`withForms`);
- `lib/scene/items.ts` (`itemBody` line ~491);
- `package.json` (`"check:scene-part-sizes": "tsx lib/scene/part-sizes.check.ts"`).

**Interfaces:**

```ts
// part-sizes.ts — consumes TurnedStack, turnedStacks from ./part-forms, PartSize from lib/catalog/part-sizes
/** Within this, an axis is the item's own (the spine's) — the same 0.5 mm as part-forms' AXIS_MM. */
export const SPINE_MM = 0.5;
/** The height `z` becomes when a span [z0, z1] is stretched by k (k > 0): itself below z0, in
 *  proportion inside, moved by (z1 − z0)(k − 1) above. Continuous. */
export function liftAt(z: number, z0: number, z1: number, k: number): number;
/** Per sized turned part: kr and kz from its FIRST stack — the loose list's first, else the first
 *  request's — as it stands NOW (after the form pass): kz = heightMm / (z1 − z0), kr = (diameterMm / 2) / r.
 *  A field not typed = 1. A part with no stack is absent. */
export function turnedScales(b: ItemBuild, sizes: ReadonlyMap<PartKey, PartSize>): Map<PartKey, { kr: number; kz: number }>;
/** The build with every stack of a scaled part scaled about its own axis and bottom (cylinder: rTop,
 *  rBottom × kr, h × kz; lathe: profile r × kr, z × kz, stackR × kr; torus: r × kr, tube × min(kr, kz),
 *  at.z lifted; sphere: r × min(kr, kz), centre lifted) and what stands on it lifted (S3). The SAME
 *  object when nothing changed. */
export function sizedTurned(b: ItemBuild, kind: SymbolKind, scales: ReadonlyMap<PartKey, { kr: number; kz: number }>): ItemBuild;

// part-forms.ts
export function withForms(b: ItemBuild, kind: SymbolKind | null, forms: Record<PartKey, PartForm> | undefined, sizes?: Record<PartKey, PartSize>): ItemBuild;
```

- [ ] **Step 1: The check first.** In `part-sizes.check.ts`, every case runs through `itemBody` on real recipes, as rod-forms.check.ts does.
  - `liftAt`: (5, 10, 20, 2) = 5; (15, 10, 20, 2) = 20; (25, 10, 20, 2) = 35; continuous at 10 and 20.
  - **A 6-arm ring candlestick (`candleRing`), `sizes.body = { heightMm: built + 100 }`:**
    - the body's stack is exactly `heightMm` tall (0.01 mm);
    - the `base` foot does not move;
    - every arm primitive, cup, candle and flame EMITTER moves up by exactly 100 (0.01 mm), and so does the centre candle of a 7-arm ring;
    - the neck still overlaps the body's new top;
    - no part moves down, none moves on the plan;
    - the body's ⌀ is unchanged.
  - **A 9-candle `candleTiers` (`o*` arms out of the body's middle), `sizes.body = { heightMm: 1.4 × built }`:** each outer arm's start is at `liftAt(start)`, and each outer candle and cup still stands on its arm's end (`RIDE_MM`).
  - **`sizes.body = { diameterMm: 2 × built }`:** the widest is exactly that, and nothing else moves.
  - **`sizes.cup = { heightMm: 2 × built }` on a 7-arm ring:**
    - every ring cup is twice as tall (the same `kz`);
    - the candle on each is lifted by that cup's growth, and so is its flame emitter;
    - the CENTRE candle, the body and the arms do not move.
  - **The classic arms chandelier, `sizes.column = { heightMm: 1.5 × built }`:**
    - the column is 1.5× tall;
    - a part whose bottom is at the column's mid-height moves to its new mid-height;
    - what is above the column's top (the crown, the chain) moves by Δ;
    - every instanced crystal request's `at.z` is lifted by `liftAt`;
    - nothing under the column's bottom moves.
  - **Forms with sizes:** `forms.body = { preset: "baluster" }` with `sizes.body = { diameterMm: 80 }` → the lathe's widest radius is 40.
  - **Do-nothings:**
    - `sizes.neck` on a single candlestick (no neck built) → `withForms(...) === build`;
    - `withForms(b, kind, undefined, undefined) === b`;
    - `withForms(b, kind, forms, {})` equals `withForms(b, kind, forms)` deep;
    - `sizes.body = { heightMm: built }` (as built) → deep-equal to no size.
  - A request whose parts changed takes a `:s:<hash>` key, as `:f:` does.
- [ ] **Step 2: Write `part-sizes.ts`.**
  - A stack is the SPINE when (S3):
    - its part's `PartDef.repeats` is not set (`partsOf`, any style — as `formOf` reads);
    - it is in the loose list;
    - `|x|, |y| ≤ SPINE_MM`.
  - **The spine:** each loose part not in the stack moves by S3's four rules. The runs come from `rodRuns` (./rod-forms.ts), the riders through `ridesOf` + `riddenBy`. A part's BOTTOM is `at.z` for a cylinder, lathe, box, sweep or extrude, `at.z − r` for a sphere, and `at.z − tube` for a torus. Every request's `at.z` goes through `liftAt`. An emitter moves as the run whose end it is at (`RIDE_MM` on the plan), else by `liftAt` of its own z.
  - **Any other stack:** only the loose parts and emitters on its axis (within `SPINE_MM`, not of the stack) whose bottom ≥ the stack's bottom, each by `liftAt` of its bottom.
  - Stacks are applied bottom-up by `z0`, each one's lift computed on the build as the last left it.
- [ ] **Step 3: Wire it.** `withForms`:
  1. turned forms (as today);
  2. `sizedTurned(b′, kind, turnedScales(b′, sizes))`;
  3. the rod pass (Task 3 adds its sizes).

  Keep the same-object rule. `itemBody`: `withForms(itemBuild(...), kind, forms, storedSizes ? cleanSizes(kind ?? undefined, storedSizes) : undefined)`.
- [ ] **Step 4:** Run `npm run check:scene-part-sizes && npm run check:scene-part-forms && npm run check:scene-rod-forms && npm run check:items && npm run check:item-scene && npm run check:item-parity` (expect `0 moved`), then `npm run check:costs && npm run check:scene-boundary` — PASS. Commit — `feat(scene): a turned part takes its typed height and ⌀ — what stands on it rides up`.

### Task 3: An arm's typed reach and rise

**Files:** modify `lib/scene/rod-forms.ts` (+ `rod-forms.check.ts`), `lib/scene/part-forms.ts`.

**Interfaces:**

```ts
// rod-forms.ts
/** Per sized rod part, the similarity every one of its runs takes (S2): s = T / E as [re, im], where E
 *  is the current end of its LONGEST run (its form's line, else as built) in that run's arm frame
 *  (x out along its bearing, z up) and T the typed end — reachMm and riseMm, a field not typed read off E.
 *  Over every list given (the loose parts and each request's). A part with no run of some length, or a
 *  T within ROD_MIN_END × |E| of the start, is absent. */
export function rodTurns(lists: readonly (readonly Part[])[], kind: SymbolKind, forms: ReadonlyMap<PartKey, PartForm>, sizes: ReadonlyMap<PartKey, PartSize>): Map<PartKey, [number, number]>;
// reshapedRods gains a 5th parameter; a key in `turns` is swept even with no form (the built line, turned)
export function reshapedRods(parts: Part[], kind: SymbolKind, forms: ReadonlyMap<PartKey, PartForm>, emitters?: EmitterRequest[], turns?: ReadonlyMap<PartKey, [number, number]>): { parts: Part[]; emitters?: EmitterRequest[]; used: Set<PartKey> };
```

- [ ] **Step 1: The check first.** In `rod-forms.check.ts`:
  - **The classic 2-tier arms chandelier, `sizes.arms = { reachMm: 1.5 × longest reach }`:**
    - the longest run's sweep ends at exactly that reach (0.5 mm), its rise unchanged;
    - the shorter tier's arms end at 1.5× their own reach;
    - bobeches and candles stand on every new end;
    - the garland stays tied (R17).
  - **`{ riseMm: E.z + 100 }` alone:** the longest end is 100 higher, its reach unchanged.
  - **A drawn path `[(0,0),(1.2,0.3)]` with `{ reachMm: 400, riseMm: 50 }`:** the longest end is at exactly (400, 50) in its arm frame.
  - **A 6-arm candlestick with a size and no form:** 6 sweeps along the built line, turned, each ending where `s` puts it.
  - **`{ reachMm: 10, riseMm: 3000 }`** (Review focus 5): no NaN anywhere, and the riders on the ends.
  - **`candleTiers` (o/i arms):** the outer arms are the longest; the inner ones scale by the same `s`.
  - `sizes.arms` equal to the current end → deep-equal to no size.
  - With a size and no forms, a request's key gains `:r:` only when its parts changed.
- [ ] **Step 2: Write it.**
  - `lineOf` stays as it is. For a key in `turns`, every point `q` of the line (about the run's start) becomes `h′ + i·z′ = s · (h + i·z)`, where h = q·(dx, dy) in the run's plane. The off-plane component is kept.
  - `says(...) || turns.has(key)` gates the run.
  - The sweep's `asBuilt` stays the run as built.
  - In `withForms`, compute `rodTurns([b.parts, ...b.instanced.map(r => r.parts)], …)` once, after the turned size pass. Hand the result to every `reshapedRods` call. A request's `:r:` hash takes the turns it used.
- [ ] **Step 3:** Run `npm run check:scene-rod-forms && npm run check:scene-part-sizes && npm run check:scene-pieces && npm run check:item-parity` (expect `0 moved`) — PASS. Commit — `feat(scene): an arm takes its typed reach and rise — every copy turned and scaled alike`.

### Task 4: The item grows — `fitDimensions`

*As built, superseded by R12 (one round — `FIT_ROUNDS` removed), then by R19 (grow by what THIS edit added: `fitDimensions(product, shadeId, before)`). The interface below is the plan as written.*

**Files:** create `lib/catalog/part-fit.ts`, `lib/catalog/part-fit.check.ts`. Modify `package.json` (`"check:part-fit": "tsx lib/catalog/part-fit.check.ts"`) and `lib/suppliers/cost-boundary.ts` (`CLIENT_FACING` += `lib/catalog/part-fit.ts`).

**Interfaces:**

```ts
export const FIT_ROUNDS = 5;
/** The dimensions the row must GROW to so its typed sizes fit (S4), or null when they fit: built with
 *  its forms and sizes, and with its forms and no sizes (lib/scene/item-scene.ts itemScene → lib/build-
 *  sheet/solids.ts solidsOf, the union of every solid's box); each axis that is bigger with the sizes grows
 *  by the excess; again from there, at most FIT_ROUNDS times or until no axis grows ≥ 1 mm; up to whole
 *  cm. Width ↔ x, depth ↔ y, height ↔ z; a round row (usesDiameter) grows its diameter by the larger of
 *  x and y. Never smaller than the row's own. */
export function fitDimensions(product: Product, shadeId?: string): Product["dimensions"] | null;
```

- [ ] **Step 1: The check first.** In `part-fit.check.ts`, over fixture rows built as the item-scene check builds them:
  - **A round ring candlestick ⌀40 × 50 with `sizes.body.heightMm = 600`:**
    - the result's height is a multiple of 10 and > 500;
    - built at the result, the body is 600 (1 mm);
    - the sized bbox height ≤ the no-sizes bbox height + 10.
  - **`sizes.arms.reachMm = 300` on the same row:** the ⌀ grows (a multiple of 10); built at the result, the sized bbox's x and y extents are ≤ the no-sizes bbox's + 10 mm, and the longest arm's end is at reach 300 (1 mm).
  - **No growth (`null`)** for each of these:
    - `sizes.body.heightMm = 100` (smaller);
    - no sizes;
    - a form alone that reaches past the box (`forms.arms = { path: [(0,0),(1.4,0)] }`);
    - a `holderOnly` candlestick with no sizes.
  - Never smaller than the row's own on any axis.
  - It runs in under 400 ms for the classic chandelier on the check's machine. Print the time; assert only < 2000 ms (Review focus 3).
- [ ] **Step 2: Write it.** Strip `sizes` from the appearance for the baseline. Build with `itemScene(product, shadeId).scene` and `grounded(solidsOf(…))`.
- [ ] **Step 3:** Run `npm run check:part-fit && npm run check:costs && npm run check:check-files` — PASS. Commit — `feat(catalog): a typed part that no longer fits grows the item`.

### Task 5: The מידות group in the editor; growth in the same step

**Files:** create `app/(app)/catalog/editor/size-fields.tsx`. Modify `app/(app)/catalog/editor/part-form-card.tsx`, `rod-form-card.tsx` and `app/(app)/catalog/appearance-modal.tsx`.

**Interfaces:**

```ts
export function SizeFields(props: {
  form: "turned" | "rod";
  /** What was typed (sizes, or a candlestick candle's CandleSpec read as { heightMm, diameterMm }). */
  size: PartSize | undefined;
  /** As built NOW (placeholders, the summary's "מחושב"): turned — PartEnvelope h and 2r; rod — RodView.end x, z. */
  built: { a: number; b: number };
  /** ×N when the part repeats: "כל N העותקים משתנים יחד". */
  copies: number;
  /** "הפריט גדל: …" after the edit that grew it; null otherwise. */
  grew: string | null;
  open: boolean;
  onToggle(): void;
  onChange(size: PartSize | null): void;   // one hist.set
}): JSX.Element;
```

- [ ] **Step 1: The group.** A `FoldRow variant="panel"` titled "מידות" with the `Ruler` icon.
  - **Summary:** turned `גובה 40 · ⌀ 12 ס״מ`, rod `שלוחה 30 · עלייה 8 ס״מ`, followed by " · מחושב" while nothing is typed. The pair goes in an isolate when it has an arrow; plain numbers need none.
  - **Body:** two `NumberField`s:
    - turned: "גובה (ס״מ)" whole, then "קוטר (ס״מ)" `decimals={1}`;
    - rod: "שלוחה (ס״מ)" `decimals={1}`, then "עלייה (ס״מ)" whole, negative allowed.
  - Each field takes the built value (in cm) as its placeholder. An emptied field clears that field alone; both empty → `onChange(null)`. A value equal to what is stored is no change, and makes no history step.
  - Then the line "כל N העותקים משתנים יחד" when copies ≥ 2, and the growth line in `text-accent-deep` when `grew`.
- [ ] **Step 2: In the cards.**
  - `PartFormCard`'s read-only line (`גובה … · מחושב`) gives way to `SizeFields form="turned"`, rendered by the modal right after the card. It is a group of its own, in S1's order: צורה · מידות · גימור.
  - `RodFormCard`'s read-only מידות FoldRow is replaced by `SizeFields form="rod"`.
  - The fold state joins the modal's `groupsOpen` as `size`.
- [ ] **Step 3: In the modal.**
  - `setSize(key, size)` is one `hist.set` that patches the draft's appearance (`patchSize`, or for `sizedByCandleSpec` → `candlePatch(candles, { heightMm, diameterMm })` with null fields cleared) and then GROWS.
  - **How it grows:** `fitDimensions(previewOf(next), shownShade)`. When it answers, write the new dimensions through the same patch the shape quick bar's size fields make on the first shape (`widthMm`/`depthMm`, or `diameterMm` on a round base — see `setBase` in editor/use-shape-editor.ts), plus `look.dimensions.heightMm`, inside the SAME set. Set the `grew` note (`growthWords`) for that part.
  - The note clears when another part is selected or on any later history step.
  - `previewOf` is the existing `preview` construction (`{ ...draft, ...lookOf(draft, shapes) }`) made a function of the draft.
  - Growth runs on SIZE edits only (S4).
  - The candlestick's candles show `SizeFields` with CandleSpec's values (their placeholders are `CANDLE_SIZE` of the kind when built is unknown).
- [ ] **Step 4:** Run `npm run typecheck && npm run lint && npm run check:part-fields && npm run check:editor-tree` — PASS.
- [ ] **Step 5: Headless** (`headless-browser-check`), on a supplier draft, never saved:
  1. A ring candlestick: select גוף, type גובה 10 cm over the item → the body grows; the arms and candles ride up; the header's size and the footer read the grown height; "הפריט גדל: גובה …" shows; one Ctrl+Z takes back both.
  2. Select זרועות, type שלוחה past the box → the ⌀ grows.
  3. A chandelier column typed taller.

  Screenshots go to `docs/qa/2026-12-11-part-shapes-3/`. Commit — `feat(editor): a part's מידות typed — the item grows in the same step and says so`.

### Task 6: The whole item, inset in part mode (board S2)

**Files:** create `lib/build-sheet/inset.ts`, `lib/build-sheet/inset.check.ts`. Modify:
- `package.json` (`"check:part-inset": "tsx lib/build-sheet/inset.check.ts"`);
- `app/(app)/catalog/editor/scene-view.tsx`;
- `part-form-view.tsx`, `rod-form-view.tsx`;
- `appearance-modal.tsx`.

**Interfaces:**

```ts
// inset.ts
/** The whole item seen from the front (./project.ts viewOf "front" over ./solids.ts solidsOf), as two
 *  path strings in item mm (x right, y down, the box's top-start corner at (0, 0)): every solid of
 *  `piece`, and every other — or null when the scene has no solid of it. */
export interface PartInset { w: number; h: number; mine: string; others: string }
export function partInset(scene: Scene, piece: PartKey): PartInset | null;
// scene-view.tsx — BuiltParts gains (memoised per settled scene and piece)
insetOf(piece: PartKey): PartInset | null;
// PartFormView and RodFormView each gain
inset?: PartInset | null;
```

- [ ] **Step 1: The check first.** In `inset.check.ts`:
  - On a ring candlestick's `itemScene`, `partInset(scene, "body")` has a non-empty `mine` and `others`, `w`/`h` within 1 mm of the solids' front box, and no NaN in either string.
  - `partInset(scene, "nope")` → null.
  - A reshaped body (form) is still found.
- [ ] **Step 2:** Write it with `grounded(solidsOf(scene))`, `viewOf`, `boundsOf`, `pathOf`. In `BuiltParts`, a closure cached in a `Map` per scene.
- [ ] **Step 3: The figure.** A `<figure>` in the drawing's TOP-END corner, 112 × 140 px, aspect kept:
  - `others` with `fill-ink/5 stroke-muted` at 1 px (non-scaling stroke);
  - `mine` with `fill-accent/30 stroke-accent`;
  - the caption "הפריט כולו".
  - Hidden when `inset` is null or the view is narrower than 560 px.
  - It never covers the rod view's copies figure (bottom-end) or the banner.
- [ ] **Step 4:** Run `npm run check:part-inset && npm run typecheck && npm run lint` — PASS. Headless: a candlestick body and a chandelier's arms in part mode, each with its inset. Screenshots go to the QA folder. Commit — `feat(editor): part mode shows the whole item, the part marked in it`.

### Task 7: The build sheet names each part's form

**Files:** modify `lib/build-sheet/derive.ts` (+ `build-sheet.check.ts`) and `app/(app)/catalog/build-sheet/sheets.tsx`.

**Interfaces:**

```ts
// derive.ts
BuildPart.form?: string;   // formWords(kind, piece, cleanForms(kind, a.forms)?.[piece]) — absent when the part has no form
PartCard rod: { kind: "rod"; dTop; dBottom; length; section?: RodSection }  // a sweep's own; absent = round
```

- [ ] **Step 1: The check first.** In `build-sheet.check.ts`:
  - A ring candlestick with `forms.arms = { preset: "s", section: "square", thickMm: [14, 8] }`: the arms part's `form` is `formWords(...)` exactly, and its `cardWords` begins "מרובע".
  - `forms.body = { preset: "baluster" }` → the body part's `form` is "בלוסטר".
  - A row with no forms → no part has `form`.
  - The existing no-price/no-cost and no-long-dash assertions still hold.
- [ ] **Step 2:** Write it.
  - `cardOf`'s sweep case carries `section` when it is not round.
  - `cardWords` prefixes `SECTION_LABEL[section] + " "` for a section other than round.
  - `sheets.tsx`: under the part's name in the parts table and on its card, `p.form` in the sheet's muted small type.
- [ ] **Step 3:** Run `npm run check:build-sheet && npm run check:costs && npm run typecheck` — PASS. Headless: the build sheet dialog for the S-armed candlestick draft. Commit — `feat(build-sheet): each part says its form, and an arm its section`.

### Task 8: Plan 2's latent scene items

**Files:** `lib/scene/overhead.ts` (`flipPart`), `lib/scene/sweep.ts` (`turnSweep`), `lib/scene/items.ts` and `lib/scene/floor-kinds.ts` (`turnPart`), `lib/scene/rod-forms.ts`, `lib/scene/types.ts`, plus their checks.

- [ ] **Step 1: The check first.**
  - `flipPart(p, H)` of a part with `tie.from` flips `tie.from` as it flips `at`.
  - Each `turnPart` turns `tie.from` as it turns `at`.
  - `reshapedRods` applied TWICE (S, then C over the S result) leaves every cup, candle and flame on the C's ends.
- [ ] **Step 2:** Make it pass.
  - Riders are matched at `run.end` (the end as it stands) and moved by (new end − `run.end`).
  - The comments in types.ts (`Part.tie`), the rod-forms.ts header and line ~327, and the rod-forms.check.ts message say "where the garland crosses the tier-0 arm", not "dip".
- [ ] **Step 3:** Run `npm run check:scene-rod-forms && npm run check:overhead && npm run check:items && npm run check:sweep && npm run check:item-parity` (expect `0 moved`) — PASS. Commit — `fix(scene): ties turn and flip with their part; a second rod pass keeps its riders`.

### Task 9: Plan 2's editor minors

**Files:** create `app/(app)/catalog/editor/shape-tile.tsx`. Modify `part-form-card.tsx`, `rod-form-card.tsx`, `rod-form-view.tsx`, `rod-form-layout.ts` (+ `rod-form-layout.check.ts`).

**Interfaces:**

```ts
export function ShapeTile(props: { label: string; on: boolean; dashed?: boolean; onPick(): void; children: ReactNode /* the 28×36 drawing */ }): JSX.Element;
// rod-form-layout.ts
/** Where "מתחילה ב…" goes: beside the start, on the side away from the arm, held inside the drawing. */
export function startLabelAt(start: { x: number; y: number }, armDir: number /* +1 or −1 on screen */, box: { w: number; h: number }, textW: number): { x: number; y: number; anchor: "start" | "end" };
/** Where the reach's figure goes: on its measure line when it fits, else beyond its outer end. */
export function reachTextAt(lineFrom: number, lineTo: number, textW: number): { x: number; outside: boolean };
```

- [ ] **Step 1: The check first.** In `rod-form-layout.check.ts`:
  - `startLabelAt` stays inside the box for a start at either edge.
  - `reachTextAt` answers `outside: true` for a line shorter than the text plus 8 px.
- [ ] **Step 2:** Make it pass, then:
  - **One tile:** the turned card, the rod card's line and section tiles draw through `ShapeTile` (the three copies go).
  - **No no-op steps:** a tile picked that is already the current one adds no history step; neither does emptying an already-empty thickness field.
  - **The thinnest arm:** typing one thickness writes the other side as `max(ROD_THICK_MM[0], built)`, the number the field already shows. So what is kept is what was shown, and the card says "הדק ביותר 2 מ״מ" under the fields when the built arm is thinner.
  - **One copy:** the copies figure draws from 1 copy ("זרוע אחת" for one, else "×N בטבעת · כולן משתנות יחד").
  - The start's words are placed by `startLabelAt` and the reach's figure by `reachTextAt`.
- [ ] **Step 3:** Run `npm run check:rod-form-layout && npm run typecheck && npm run lint` — PASS. Headless: the rod card's tiles and part mode on a short thick arm (a fan with n = 1). Commit — `fix(editor): one shape tile; no empty undo steps; the start's words and the reach in view`.

### Task 10: The rows that motivated it; record the round

- [ ] **Step 1: Ravid's rows, on copies.** Follow Plan 2's Task 8 in a THROWAWAY studio on develop (the `live-data-changes` skill):
  - a backup first;
  - the copies made by a script that only READS the originals;
  - Ravid's rows compared with the backup afterwards;
  - the studio deleted.

  Then size toward the photographs: the 2026-11-21 candlestick (its body's height and the arms' reach), and the Maria Theresa (its arms' reach and the column). Photo | before | after: `docs/qa/2026-12-11-part-shapes-3/t10-photo-before-after.png`. Production is never touched.
- [ ] **Step 2: The rules.**
  - `.claude/rules/catalog-shapes-and-editor.md`: one bullet, "SIZES — a part takes its typed height, ⌀, reach and rise" (Plan 3; `withForms`' third pass, `liftAt` spine/local, `rodTurns` s = T/E, `fitDimensions` grows from sizes only and never shrinks, CandleSpec keeps a candlestick's candles, the inset). Condense the RODS and KIND bullets so the file stays ≤ 12000 bytes (`check:context-budget`).
  - The long form and S1–S9 go to `docs/decisions/catalog-shapes-and-editor.md`.
  - `.claude/rules/scene-3d.md`: one line, the size pass (lib/scene/part-sizes.ts, `check:scene-part-sizes`).
- [ ] **Step 3: The spec and this plan.**
  - Spec 2026-12-08 §5: below the table, "Part sizes (spec 2026-11-29 §2.4) — **built in Plan 3 (PR #N)**: turned and rod parts, as a pass (S1); layouts not built."
  - Fill "Built — and what Plan 3 hands on" below.
- [ ] **Step 4: Ship.** Run `npm run typecheck && npm run lint && npm run checks && npm run check:item-parity` — PASS. Commit, push, and open the PR as a DRAFT against `feat/2026-12-10-part-shapes-2-rods` (the `shipping-a-round` skill), with "Ravid merges" and the merge order #29 → #38 → this.

---

## Built — and what Plan 3 hands on

Built as planned (Tasks 1–9), with rulings R1–R24 in the ledger (R19–R24: the final review's fix wave)
(`.superpowers/sdd/2026-12-11-part-shapes-3-sizes/progress.md`). The long form, S1–S9 as built, is
docs/decisions/catalog-shapes-and-editor.md under **SIZES — a part takes its typed height, ⌀, reach and
rise**. `check:item-parity` stayed `773 scenes, 0 failed, 0 moved` through every task, the baseline
never rewritten. Task 10 sized two of Ravid's rows on copies in a throwaway studio on develop (backup
first, the originals only read and unchanged after, the studio deleted):
`docs/qa/2026-12-11-part-shapes-3/t10-photo-before-after.png`.

**Where the build differs from the plan as written**
- **The spine lift (S3) has more rules than the plan's four** (R3–R9). Rule 3 also takes an UNDECLARED
  part at an arm's outward end (R3 — the chandelier's crystal strand under each end), only an end that
  stands off its own start (R4 — a fan's upright middle arm over the foot); a part straddling the
  spine's top moves by Δ (R5 — the collar stays on the arms); a part wholly inside the span by its
  middle (R6 — a mid-body collar stays centred); a part standing AT the spine's bottom is neither (R7,
  R8 — a sized foot never sinks the body or lifts it); a spine enclosed by another spine part is
  resized in place and lifts nothing (R9 — a sized foot changes only the foot). A ring's centre candle
  rises with its own cup (R2).
- **The rod pass finds the same riders** (R10), for forms and sizes alike; **an upright run takes only
  |s|**, never the turn (R11 — a fan's middle arm leaned 16 mm off the axis).
- **Growth is ONE round** (R12): `FIT_ROUNDS` is gone. Iterating converged where the recipe's own part
  equalled the typed one (a body typed 60 in a 50 cm candlestick → 109 cm, every other part ×2.2).
- **The candle door writes CandleSpec RAW** (R13): the typed field as typed, the other as built, never
  folded to `CANDLE_SIZE`; emptying either box clears both (R14). A candle's size never grows the item
  (R1).
- **The inset yields on short views** (R15: shown at ≥ 560 × 520 px); the copies figure moved under it
  in one flow (Task 9).
- **Every rod section is printed true on the whole sheet** (R16: a square's side, a flat's width ×
  thickness, a rope's / ornate rod's ⌀ envelope with its word; stock lines to match), not only on its
  card as Task 7 planned.
- Process: Task 10 recorded the round and committed; the controller ships after the final review
  (R17); the copies in the throwaway were saved and reopened to read the sizes back (R18).

**The final review's fix wave (R19–R24, 2026-12-11)**
- **R19 — growth by what THIS edit added** (amends R12): `fitDimensions(product, shadeId, before)` builds
  the draft after the edit and before it at the same dimensions; an axis grows only where
  after − max(before, own) ≥ 1 mm, to own + that much, up to whole cm. R12 compared with the no-sizes
  build, so after one height growth every later edit grew the item again: a ring candlestick ⌀40 × 50,
  body typed 60 → 83 cm, then a cup's ⌀ typed 4 → 98 cm (4.1 → 105, 4.2 → 108, 4.3 → 109); body 65 in
  one go → 88, nudged 60 → 65 → 117. Now the cup's ⌀ leaves 83, and both routes end at 88. Body 600 → 83
  and reach 300 → ⌀63 are unchanged. Cost: an overhang that was there before the edit is never absorbed.
- **R20 — the candle door in CandleSpec's terms** (completes R13): `candleBuiltOf` answers a stated spec
  with `candleLook`'s whole candle, and the recipe's own candle with the WHOLE candle that builds its wax
  (`wholeCandleMm`: wax + the cup `candleAs` gives it), never the wax stack; the placeholders read the
  same; the door never writes a kind. Typing only a ⌀ had stored the wax as the whole candle (ring wax
  175 → 154 mm, sleeves 132.6 → 117, taper 225 → 200, pillar 132 → 116.2, hadorit 36 → 14.4, floating
  15 → 7.5); now every kind and the recipe's own candle keep their wax within 0.3 mm, and a height
  alone keeps the ⌀.
- **R21 — a part of several stacks is the SPINE only when they share one span.** The rods
  candlestick's middle rod (on the axis) had been the spine: with 3 or 5 rods typed ×1.6 the side
  plates floated 107–116 mm, at ×0.6 the rods poked 27–46 mm through them. A long row's and long
  sleeves' two posts were no spine: ±10 cm pierced the bar by 100 mm or left it 88 mm over them. Now
  rods of different heights each lift their own axis (every gap 0), and two posts of one span lift the
  bar and every candle by Δ together.
- **R22 — part mode draws the SIZED arm.** `sizedArmFrame` (editor/rod-form-layout.ts) turns the stored
  line by s = T / E as the rod pass does, so the drawing, its שלוחה/עלייה words, the point card and the
  copies read the size: a ring arm typed 25 / 8 drew 13.6 / 0, now 25 / 8; a chandelier's 50 / −6 drew
  33 / 0.6. With a size typed, dragging or typing the END writes the reach and rise (`armEndSize`): live
  frames write the size alone (`withSize`), the release grows the item once from the draft the drag
  began on. Cost: Ravid may prefer the end locked while a size is typed (one branch).
- **R23 — crystal on the arms.** On the ARMS style, strand and garland stones (and their links) are
  tied to their tier's arm ends (`Part.tie`, f = 1, as the default garland): at reach ×1.4 all 112
  strand and 104 garland stones had stayed at the old radius; now none does. In the spine lift an
  untied STRAND (two or more beads of one stone part on one axis) moves as one body, by the point it
  hangs by: a column ×1.5 had changed bead pitches by up to 18 mm (28 strands on the crystal style, 16
  on arms + strands), now 0. On the CRYSTAL style (a tier ring hung at the arm ends) arm reach and rise
  are neither offered nor built (`sizeFieldsOf` gives none; `cleanSizes` drops them on save and on read).
- **R24 — a lantern's cup takes its ⌀ only** (`sizeFieldsOf`): a cup typed 10 cm tall had lifted the
  roof and candle 75 mm through the glass.

**What the rows showed (2026-12-11)**
- **"פמוט קריסטל 5 קנים בהוריקן"** (no photo; row ⌀42 × 65, built ⌀37.6 × 67.3 — narrower and taller
  than its row): body 36 → 34 cm, arms' reach 14.3 → 16.5 cm (×4) → built ⌀42 × 65.5, nothing grew.
  Cups, candles and wind guards stay on every end; the foot stays on the floor. A trial body of 45 cm
  said "הפריט גדל: גובה 77 ס״מ" and went back in one Ctrl+Z; this recipe does not re-lay at the new
  height (76.5 at 77).
- **"שנדליר מריה תרזה זהב"** (photo): reach 47.7 → 65 cm (×72, four tiers) → built ⌀149, the photo's
  lowest tier filling the ⌀150; column 111 → 120 cm → "הפריט גדל: גובה 143 ס״מ". Drip pans, candles
  and the drops under the ends follow (R10); the tiers ride the column in proportion; the scroll's dip
  deepens with the arm (×1.36); the drops between the arms stay (P7).
- Both saved and reopened: the מידות read the typed values (no "מחושב"), and the database holds
  `sizes` and the grown 1430.

**For Ravid's eye**
- **R12/R19's cost — the figure under the build:** after a HEIGHT growth the recipe re-lays its untyped
  parts at the new box, so the build can stand taller than the new figure — the Maria Theresa 145.1
  against 143, a ring candlestick ≈97 against 83 — and since R19 a later edit never absorbs that
  overhang (only what an edit adds grows the item). A ⌀ growth from a reach is near exact.
- **The scroll's dip deepens with a typed reach** (the Maria Theresa ×1.36): a reach scales the whole
  arm by one s, its dip too. Remedy today: type the rise too.
- **R23's choice on the crystal style:** its arms carry a ring at their ends that does not scale yet,
  so reach and rise are off there. Build the ring's scaling, or keep them off?
- **Arm shades under a sized candle** (M2): a candle ×1.5 rises 32 mm, its shade 14 mm — the lamp
  climbs inside the shade and pokes out of it just past ×1.5.
- **The "rods" figure** (M3): the height shown and typed is the FIRST (shortest) rod's; the others
  scale by the same ratio (6 → 16 cm makes the tallest 17 → 45 cm).
- **Small parts read 0** (M4): a 4 mm drip pan shows "גובה 0"; cups of 18–25 mm round coarsely (whole cm).
- **R9 also catches the tiered NECK** (inside the body): typing it taller resizes it in place, so it may
  poke past the body's top or swallow the centre cup.
- The candlestick's typed sizes made it SMALLER than the recipe's (a body 2 cm shorter): a smaller size
  never shrinks the item, so the row stays ⌀42 × 65 and the build now matches it.
- The Maria Theresa's photo has five tiers of wide, flat C-scrolls; the row builds four tiers of
  מגילה arms. A tier's own size and form is Plan 6.
- Unchanged from Plan 2 (S9): the מגילה curl's size on the tile; one form for every tier.

**Deferred minors a later plan inherits (ledger)**
- **Part sizes:** a rise's exact half rounds toward +∞ (−45 → −40); `growthWords` compares whole cm
  (504 → 506 mm reads "+1 cm") and a round item on mixed bases (⌀ vs max(w, d)); a round row keeps a
  stale `widthMm`/`depthMm` beside the grown ⌀; an unequal "square" row gets both sides set.
- **The spine lift:** loose drops "between the arms" move a few mm less than the arms under a sized
  body (rule 6, proportional); spheres and tori in a sized stack scale by min(kr, kz), so a torus-only
  ring misses its typed ⌀ by ≈ tube·(k − 1); R3's undeclared-rider match has no z band; emitters match
  every end, parts only outward ones (R4); R9 also catches the tiered NECK inside the body, so typing it
  taller resizes it in place; import cycle part-forms.ts ↔ part-sizes.ts (functions only);
  candleTiers' inner arms and crowning candle, and a request at an arm's end, are unchecked.
- **The rod pass:** an upright run with a DRAWN form lays its line along the borrowed bearing, so its
  end need not sit over its start under |s|. (R10 was proven on every style by the final review: 10,788
  rows, 2,739 with arms.) A garland tied by angle keeps its offset to its ends in polar terms, so at
  reach ×1.4 its middle bead stands ≈10 mm outside the new chord between its ends; a crystal-style strand
  hangs by its top bead while its ring moves by its middle (±3 mm against the ring at ×1.5 / ×0.6).
- **The editor:** arrow-key nudges are a step and two builds each (a stutter on a 35-arm chandelier —
  no longer a ratchet since R19);
  the field shows "30.0" where the summary says "30"; the ציור panel's candle fields still fold
  default-equal values (its next edit can drop the size door's explicit 25) — typing a candle size
  writes no kind since R20, and a spec with none builds a cup-and-wax candle like the recipe's
  own, but on the sleeves style it swaps the recipe's own hurricane for `GUARD_SIZE`'s glass; a sized-
  arm end drag that comes back to where it began still leaves one (empty) undo step; `grownTo` mirrors `setBase`'s branching; a front base grows only its
  height; the thin-arm rule is inline and untested; the ×N caption is not bidi-isolated; the tile
  radiogroups have no arrow-key roving; the inset frame is 172 px wide (drawing 112 × 140) and its
  first `insetOf` costs ≈30 ms on the render path.
- **The scene and the sheet:** the two exported `turnPart`s (items.ts, floor-kinds.ts) differ on a
  cylinder's `rotDeg`; a flat rod is drawn at full width with no thickness view (the label says 10×3);
  the tapered arm's words are checked, not seen. (A chandelier's height extent does not count its
  ceiling cord: an 80 cm chandelier with its column 10 cm taller grows to exactly 90 — the final review.)

**To the next plans**
- Plan 4 (cut parts): a stone's size in מ״מ (DECIDE 11) joins `PartSize` for `cut`.
- Plan 5 (shells): a shell's top/bottom ⌀ and height join `PartSize`.
- Plan 6 (levels): a tier sized and shaped on its own (S2's cost); the layouts S1 set aside, if
  Ravid wants a neighbour to shrink rather than the item to grow.

## The next plans

| Plan | Spec step | What |
|---|---|---|
| 4 — Cut parts | 4 | Board B4 as designed: stones, strands as sequences; then a chair's seat and back with openings. A stone's size in מ״מ (DECIDE 11) joins `PartSize` for `cut`. |
| 5 — Shells | 5 | Sides · pleats · open ends · wall: arm shades, wind guards, drums, the lampshade, a chair's skirt. A shell's top/bottom ⌀ and height join `PartSize`. |
| 6 — Arrangement, "+ חלק", starting point | 6, 7 | Levels with their own form AND size (a tier sized apart, S2); `addedParts`; "נקודת התחלה" and keep-mine. |
| 7 — Library; lamp, chair, vase | 8, 9 | `library_items` kind `form`; the lamp's גבעול and the vase's רגל; those products through the tools above. |

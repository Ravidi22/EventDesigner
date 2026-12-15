# Part shapes — Plan 4: cut parts — stones, strands, and a chair's seat and back

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Commit after every task. A task is done only when its checks are green.

**Goal:** A chandelier's crystal and a candlestick's drops become STRANDS: a sequence of stones, each with its own shape (מתומן · אגס · טיפה · מנסרה · כדור · חרוז · ריבוע · כוכב · K9 · משלכם), REAL size in מ״מ, count, an end stone, a gap, and a colour sequence. A designer can draw a stone of their own: outline, thickness, facets, hang hole. Then a chair's seat and back become CUT parts: an outline from a gallery or drawn, a thickness, an edge (ישר · מעוגל · גילוף), and openings, each filled (ריק · קש · שבכה · בד). The build sheet counts the stones per tier, shape, size and colour. Every row that sets nothing looks exactly as today.

**Architecture:**
- Stones are built INSIDE the crystal recipes (C1), from a new pure layout (`strandPlaces`, lib/catalog/strand-layout.ts). Only when the part's form holds a `strand`; otherwise the code path is today's.
- A stone's geometry is a pure function (`stoneParts`, lib/scene/stone-parts.ts). Most shapes are a `panel` (a front outline pushed back by a thickness), which gains `holes` and a `bevel`.
- A chair's cut parts are a fourth PASS over the finished build, like Plans 1–3 (`cutPass`, lib/scene/cut-forms.ts, inside `withForms`): every primitive of a reshaped part becomes ONE extruded outline in the same envelope, with its openings and their fills.
- Absent `strand` and absent cut fields = the same object, to the digit.

**Tech Stack:** TypeScript, Next.js 16.5 (React 19, React Compiler), three.js via @react-three only in `components/scene/`, `tsx` self-checks.

**Spec:**
- [docs/superpowers/specs/2026-12-08-part-shapes-design.md](../specs/2026-12-08-part-shapes-design.md):
  - §1 (the cut kind: "draw its outline; give it a thickness, an edge (straight · rounded · carved) and openings, each with a fill (empty · cane · lattice · fabric)");
  - §2 (`PartForm` cut fields);
  - §3 ("cut → an extruded outline with its edge and openings");
  - §5 step 4 ("crystal (both), then chair seat/back");
  - DECIDEs 2, 10, 11 ("a stone's size in מ״מ"), 13, 15, 17 ("Board B4's stone editor is the cut editor for stones, built as designed").
- [docs/superpowers/specs/2026-11-29-item-editor-parts-and-finishes-design.md](../specs/2026-11-29-item-editor-parts-and-finishes-design.md):
  - §2.6 (`Stone`, `CustomStone`, `Strand`, `ColourSequence`, DECIDE 28 on a strand's length);
  - §4.1 item 4 (the build sheet's stones);
  - §6.6 (new bead geometries, real-size strands, instancing, an extrude's tilt);
  - DECIDEs 11, 12, 28.
- **Boards:** https://claude.ai/artifact/WT95T8ZEWVdqea11qqBc5c.
  - **"אבנים — בחירה וציור"** (B4, `project/Stones.dc.html`): the stone picker opened from "+ אבן" in a strand; "אבן משלכם"; the strand line with its words.
  - **S4** (`project/Shapes-CutShell.dc.html`, the left card): a medallion chair back with a cane opening.
- **What this builds on:**
  - [Plan 1](2026-12-08-part-shapes-1-turned.md);
  - [Plan 2](2026-12-10-part-shapes-2-rods.md);
  - [Plan 3](2026-12-11-part-shapes-3-sizes.md) ("Built — and what Plan 3 hands on", rulings R1–R24).

**Branch:**
- `feat/2026-12-11-part-shapes-4-cut`, worktree `.claude/worktrees/part-shapes-4`.
- Stacked on `feat/2026-12-11-part-shapes-3-sizes` (PR #42), and the PR targets that branch.
- Merge order: #29 → #38 → #42 → this one. Each is retargeted to master after the one below merges (the `shipping-a-round` skill).

## Plan-level decisions (beyond the spec)

Each is a call made for Ravid; he can overturn any.

- **C1. Stones are laid by the RECIPE, not by a pass.**
  - **What:** A strand changes HOW MANY stones hang and where. The strand's line, its tier, and whether its ends are fixed are the layout's knowledge (`crystalBeads`), and none of it can be read back off a finished build. So the chandelier recipe and the candlestick's `crystalDrop` take the strand when it is set. Today's code runs, untouched, when it is not.
  - **Cost if wrong:** One more code path in each recipe. Parity guards the old path.
- **C2. One strand per part, for every tier.**
  - **Where it lives:** the form of `crystal` on a chandelier, and of `drops` on a candlestick.
  - **Tiers:** a tier's stones (`tier:<k>.stones`) show the crystal's card and edit the same form. A tier's own strand is Plan 6's ("a level's own form", DECIDE 3).
- **C3. The strand is the whole stone editor.**
  - **No `preset`:** there is no "stone alone" pick for stones. B4 opens the picker from "+ אבן" in a strand, and a one-stone strand is a single stone.
  - **Before the first edit:** the card shows the strand AS BUILT (`defaultStrandOf`), in grey. The first edit writes it.
- **C4. Where a strand applies.**

  | Style | What the strand does |
  |---|---|
  | `drops`, `strands`, `garlands` of the tiered chandelier styles that offer crystal (`CRYSTAL_STYLES`: arms, crystal, hoop, linear); the candlestick's `drops` | Re-laid at real size (DECIDE 28). |
  | `empire`, `spiral` | Lay their own stones. The sequence CYCLES over each of the style's strands, bead by bead: shape, real size and colour change; the places stay the style's. |
  | `prisms` | Its crystal is the rod itself, so the card does not show. |

  **Cost if wrong:** A basket's stones may crowd or gap at sizes far from the style's bead. Plan 6 re-lays them as levels.
- **C5. Stone geometry.**
  - **Which primitive:** a `panel` (B4's "front outline + thickness") for every outline shape. `ball` and `bead` are spheres; `prism` is a six-sided cylinder; `k9` is a seeded `blob`.
  - **No tilt on `extrude`:** the spec asked for one so a stone could hang edge-on. A panel already stands upright, and a stone in a garland is turned to its curve by turning its OUTLINE inside the face.
- **C6. Instancing is not built.**
  - **Why:** The room already merges an item's parts per material (components/scene/scene-geometry.ts). So 400 stones are 400 parts in a few draw calls, not 400 draw calls.
  - **Instead:** Task 4 measures one case. A three-tier `strands` chandelier strung with octagons may build at most twice today's part count for its crystal. Each stone is at most 2 parts, plus one link.
  - **Cost if wrong:** A heavy room slows down, and instancing comes back as its own task.
- **C7. Colours.**
  - `one` (the default) adds no colour: the stones keep their finish, as B4 says ("הצבע בא מגימור הקריסטל").
  - The other sequences set the MaterialRef's `colour` on the finish's own material kind (crystal stays crystal):
    - `alternate`: [a, b] by the stone's index along its strand;
    - `bands`: one colour per run entry;
    - `mix`: a seeded pick from a palette of 2–6.
- **C8. A custom stone.**
  - **Where it lives:** on the row (`MapAppearance.stones`), and it is picked under "שמורות".
  - **Facets:** `flat` (שטוח) has no bevel; `polished` (ליטוש) is a rounded bevel; `cut` (חיתוך) is a single chamfer.
  - **The hang hole** (למעלה · שני קצוות) is the WORKSHOP's: the build sheet says it. The room links every stone of a strand to the next as today.
  - **Not here:** the "שמירה גם בספרייה" toggle is Plan 7's (the library) and is not shown.
  - **Preview:** B4's dark preview tile is an SVG of the outline with its facets, not a second WebGL view (one GL context per screen, as Plan 3's S7).
  - **Deleting:** a custom stone in use is refused ("האבן בשימוש במחרוזת"). On read, a `customId` that names nothing reads as an octagon.
- **C9. A stone's size lives in the strand, not in `PartSize`.**
  - DECIDE 11's "a stone's size in מ״מ" is `Stone.sizeMm`, the picker's גודל field. `PartSize` gains no cut field: a chair's seat and back are the chair's size, their outline being fractions of the part as built.
  - Plan 3's "next plans" line said otherwise; that was my note, not the spec's.
- **C10. Which chair parts take a cut form.**
  - **The parts:** `seat` is drawn FROM ABOVE and built as an `extrude`. `back` and `backPanel` are drawn FRONT-ON and built as a `panel`. The `cushion` takes the seat's outline, fitted to its own envelope, with a rounded edge: it has no card of its own.
  - **When the back is reshaped:** the recipe's `backPanel` primitives are dropped. The back's openings ARE its fill: each fill is built tagged `backPanel`, so "מילוי הגב" keeps its own finish.
  - **When only the backPanel is reshaped:** it is reshaped in its own envelope.
- **C11. An opening's fill.**

  | Fill | What is built |
  |---|---|
  | `empty` | A hole. |
  | `cane` | A thin panel in the hole carrying the existing `cane` pattern. |
  | `lattice` | The same thin panel with a new ROOM-ONLY pattern `{ kind: "lattice" }` (like `basket`, never offered as a finish). |
  | `fabric` | The panel in the part's colour as fabric. |

  - **The panel:** 3 mm thick, at the middle of the part's thickness.
  - **Its material:** the build's own backPanel material when the picture had one, else the reshaped part's. A material that carries a pattern of its own keeps it.
- **C12. The edge.**
  - `straight` = no bevel.
  - `rounded` = a bevel of min(0.4 × thickness, 8 mm) in 3 segments.
  - `carved` = rounded, plus a moulding: the outline inset by 6 % of its smaller side, 2 mm proud of the front face, with its own rounded edge.
  - A seat's moulding is on its top.
- **C13. Units.**
  - A stone's size, a custom stone's thickness and a strand's gap are whole מ״מ (DECIDE 11, B4).
  - A chair part's thickness is ס״מ to one decimal (S4 shows "עובי (ס״מ) 4"), stored as whole mm.

## Global constraints

- **Absent = to the digit.** `npm run check:item-parity` stays `773 scenes, 0 failed, 0 moved` after every task, WITHOUT rewriting the baseline.
  - With no `strand`, no cut fields, no `stones`, no `forms` and no `sizes`, `withForms` returns the SAME object and every recipe builds exactly today's parts.
  - A new optional primitive field (`holes` and `bevel` on `panel`, `bevel` on `extrude`) is absent on every existing part, and components/scene builds the same geometry when it is absent.
- `npm run typecheck`, `npm run lint`, `npm run checks` green after every task.
- **Boundaries and costs:**
  - three / @react-three only in `components/scene/` (`check:scene-boundary`).
  - No price or cost in `lib/scene`, `components/scene`, `lib/catalog/stones.ts`, `strand-layout.ts`, `strand-edit.ts`, `cut-outline.ts`, or `lib/build-sheet/`. Add the new catalog files to `CLIENT_FACING` (lib/suppliers/cost-boundary.ts) (`check:costs`).
- **Non-visual fields:** every new non-visual Part field (`stone`) joins `NON_VISUAL_PART_KEYS` (lib/scene/parity.ts). The build sheet's `signatureOf` reuses that list.
- New self-checks are sibling `*.check.ts` files with their own `check:*` script (`check:check-files`).
- **Copy and layout:**
  - Units as C13.
  - Number pairs in Hebrew text go in a bidi isolate (`thickWords` is the model).
  - RTL logical properties; arrow keys flip under RTL; copy never guesses gender.
  - "Do not offer what does nothing": a card shows only where the build has the part.
- **One `useHistory`:**
  - a typed field or a pick is ONE `hist.set`;
  - a drag is `hist.amend` while live, then `hist.commit` on release;
  - a no-op adds no step.
- **Rule-file budget:** `.claude/rules/catalog-shapes-and-editor.md` is at 11991 of 12000 bytes (`check:context-budget`). New detail goes to `docs/decisions/catalog-shapes-and-editor.md` (and `scene-3d.md`), and the short rule gets condensed to make room.

## Review focus

1. **A strand's length on each tier (DECIDE 28).**
   - On an upper tier, a free drop stops at the last WHOLE stone whose bottom stays ≥ 0.08 h above the tier below. On the lowest tier it hangs whole, even below the item's underside (it never grows the item).
   - A garland repeats its run to fill the arc and stops at the last whole stone, with the end stone at the sag's middle.
   - A span shorter than one stone hangs nothing.
   - Test: Task 3.
2. **A hostile strand or stones payload:**
   - NaN / 0 / 10⁹ sizes and counts, an unknown shape;
   - 9 runs, 41 in a run;
   - a non-hex colour, a palette of 1 or 9;
   - a `customId` that names nothing;
   - a custom outline of 2 points, of 10⁶ points, or self-crossing;
   - a cut opening outside its outline, or two openings overlapping;
   - a cut field on a stone part, and a strand on a chair part.

   Each is cleaned on save and on read. Test: Task 1.
3. **Every chair style with a reshaped back and seat.** Over all 17 `ChairStyle`s:
   - the back becomes ONE panel within the old back's envelope, and the seat ONE extrude;
   - no old `back` / `seat` / `backPanel` primitive is left;
   - the frame and legs are untouched;
   - a style with no `back` (stool) is left as built.

   Test: Task 5.
4. **Stones at real size.** For every shape, the built stone measures its `sizeMm` along its hanging axis (±0.5 mm). A `custom` stone uses its outline's own aspect. A garland's stone is turned to its curve, not upright. Test: Task 2 and Task 4.
5. **The rod pass still carries the stones.** On the arms style a strung strand and garland stay tied to their arm ends (R23) when the arms are reshaped (Plan 2) and sized (Plan 3), and the candlestick's strung drops ride their arm. Test: Task 4.

---

## File map

| File | Responsibility |
|---|---|
| `lib/catalog/stones.ts` (new) | `StoneShape`, `Stone`, `Strand`, `ColourSequence`, `CustomStone`, `STONE_SHAPES`, bounds, `cleanStrand`, `cleanCustomStones`, `strandWords`, `stoneLabel`. |
| `lib/catalog/part-forms.ts` | `PartForm` cut fields (`outline`, `edgeCurves`, `thicknessMm`, `edge`, `openings`, `strand`); `cleanForms` for cut keys; `cutGallery`, `CUT_OPENINGS`; `reshapeable(chair)`; `formWords` for cut. |
| `lib/catalog/types.ts`, `lib/catalog/actions.ts` | `MapAppearance.stones`; `cleanCustomStones` on save beside `cleanForms`. |
| `lib/catalog/cut-outline.ts` (new) | Pure outline edits (move, add on an edge, bend an edge, remove; opening inside test), shared by the stone dialog and part mode. |
| `lib/catalog/strand-layout.ts` (new) | `strandPlaces` (DECIDE 28 + C4), `colourAt`, `defaultStrandOf`. |
| `lib/catalog/strand-edit.ts` (new) | Pure strand edits for the card. |
| `lib/scene/types.ts`, `components/scene/scene-geometry.ts`, `components/scene/scene-materials.ts` | `panel.holes`, `panel.bevel`, `extrude.bevel`; the `lattice` room pattern. |
| `lib/scene/stone-parts.ts` (new) | `stoneParts` — one stone's primitives. |
| `lib/scene/overhead.ts`, `lib/scene/items.ts`, `lib/scene/item-context.ts` | The chandelier's crystal and the candlestick's `crystalDrop` strung; `ItemContext.strand`, `customStones`. |
| `lib/scene/cut-forms.ts` (new), `lib/scene/part-forms.ts` | `cutPass`; `withForms` runs it fourth (`:c:` key). |
| `lib/scene/parity.ts` | `stone` in `NON_VISUAL_PART_KEYS`. |
| `app/(app)/catalog/editor/strand-card.tsx`, `stone-picker.tsx`, `stone-dialog.tsx`, `cut-form-card.tsx`, `cut-form-view.tsx` (new) | The strand card, B4's picker and drawing dialog, the chair's cut card and part mode. |
| `app/(app)/catalog/editor/scene-view.tsx`, `lib/scene/pieces.ts` | `BuiltParts.cuts` (the cut parts the build has) and their envelopes. |
| `app/(app)/catalog/appearance-modal.tsx` | Mounting the cards and part mode; `setStones`. |
| `lib/build-sheet/derive.ts`, `app/(app)/catalog/build-sheet/sheets.tsx` | `BuildSheet.stones`; cut parts' words. |

---

### Task 0: The worktree and the baseline

- [ ] **Step 1:** The worktree exists and `npm ci` has run. **Done:** HEAD is 908e41e, and parity is `773 scenes, 0 failed, 0 moved`.
- [ ] **Step 2:** Commit this plan — `docs(plan): part shapes Plan 4 — cut parts`.

### Task 1: The cut model — stones, strands, custom stones, cut forms; cleaned

**Files:**
- Create: `lib/catalog/stones.ts`, `lib/catalog/stones.check.ts` (`check:stones`).
- Modify: `lib/catalog/part-forms.ts` (+ its check), `lib/catalog/types.ts`, `lib/catalog/actions.ts`, `lib/suppliers/cost-boundary.ts`, `package.json`.

**Interfaces — Produces:**
```ts
export type StoneShape = "octagon" | "pear" | "drop" | "prism" | "ball" | "bead" | "square" | "star" | "k9" | "custom";
export interface Stone { shape: StoneShape; sizeMm: number; customId?: string }
export type ColourSequence =
  | { kind: "one" }
  | { kind: "alternate"; colours: [string, string] }
  | { kind: "bands"; colours: string[] }          // one per run entry, 1..8
  | { kind: "mix"; colours: string[]; seed: number }; // 2..6
export interface Strand { run: { stone: Stone; count: number }[]; end?: Stone; gapMm?: number; colours?: ColourSequence }
export type Facet = "flat" | "polished" | "cut";
export interface CustomStone { id: string; name: string; outline: Point[]; edgeCurves?: (RodCurve | null)[]; thicknessMm: number; facet: Facet; hang: "top" | "both" }
export type CutEdge = "straight" | "rounded" | "carved";
export type OpeningFill = "empty" | "cane" | "lattice" | "fabric";
export interface CutOpening { outline: Point[]; edgeCurves?: (RodCurve | null)[]; fill: OpeningFill }
// PartForm gains: outline?, edgeCurves?, thicknessMm?, edge?: CutEdge, openings?: CutOpening[], strand?: Strand
export const STONE_SIZE_MM: [4, 150]; STONE_COUNT: [1, 40]; STRAND_RUNS_MAX = 8; STRAND_GAP_MM: [0, 30];
export const STONE_THICK_MM: [2, 60]; CUT_THICK_MM: [5, 200]; CUT_MAX_POINTS = 24; OPENINGS_MAX = 6;
export function cleanStrand(raw: unknown, custom: readonly CustomStone[]): Strand | undefined;
export function cleanCustomStones(raw: unknown): CustomStone[] | undefined;
export function strandWords(s: Strand, custom: readonly CustomStone[]): string; // "מתומן 14 מ״מ ×6 → עלה 30 → אגס 38 בסוף"
export const STONE_LABEL: Record<StoneShape, string>; // מתומן אגס טיפה מנסרה כדור חרוז ריבוע כוכב K9 משלכם
```

**The shapes table** (`STONE_SHAPES`, in stones.ts; read by Task 2):

| shape | width ÷ size | depth ÷ size | built as | facet |
|---|---|---|---|---|
| octagon | 1 | 0.5 | panel, regular octagon (flat top and bottom) | cut |
| pear | 0.62 | 0.38 | panel, pear (point up, round bottom) | cut |
| drop | 0.5 | 0.35 | panel, slim teardrop (point up) | cut |
| prism | 0.22 | 0.22 | cylinder, 6 segments, h = size | — |
| ball | 1 | 1 | sphere, 8 segments | — |
| bead | 1 | 1 | sphere, 6 segments (today's bead) | — |
| square | 1 | 0.45 | panel, upright square | cut |
| star | 1 | 0.4 | panel, 5 points, inner radius 0.45 | cut |
| k9 | 0.85 | 0.85 | blob, detail 1, rough 0.3, squash 1.2, seeded | — |
| custom | its outline's | its `thicknessMm` | panel | its own |

`size` is the stone's length along its hanging axis.

- [ ] **Step 1: The checks first.** In `stones.check.ts`:
  - `cleanStrand` keeps a good strand to the digit.
  - Sizes, counts and gaps: rounded to whole mm and clamped. NaN, a string, 0 or negative drops the entry; a strand with no run entry left is `undefined`.
  - Runs and colours:
    - the 9th run is dropped, and a count of 41 reads 40;
    - an unknown shape drops its entry;
    - a non-`#rrggbb` colour drops the sequence (it reads `one`);
    - a mix palette of 1 reads `one`, and one of 9 keeps the first 6.
  - `customId`:
    - a `customId` naming nothing reads as `{ shape: "octagon", sizeMm }`;
    - a `custom` shape without a `customId` reads as an octagon too.
  - `cleanCustomStones`:
    - drops an outline of < 3 points;
    - keeps the first `CUT_MAX_POINTS` of 10⁶ (dropped, not cut);
    - drops a self-crossing outline;
    - clamps thickness to `STONE_THICK_MM`;
    - de-duplicates ids;
    - takes at most 24 stones.
  - `strandWords` gives B4's line exactly, the numbers in bidi isolates.

  In `part-forms.check.ts`:
  - `cleanForms` keeps the cut fields on cut keys only: `outline` / `openings` / `edge` / `thicknessMm` on chair `seat`, `back` and `backPanel`; `strand` on chandelier `crystal` and candlestick `drops`. Never across them, and never on a turned or rod key.
  - An opening any of whose points falls outside the part's outline, or whose bounding box overlaps an earlier opening's, is dropped.
  - Openings: at most `OPENINGS_MAX`.
  - With no cut fields, an absent form stays absent.
- [ ] **Step 2: Write it.** Read the outline points, the curves and their bounds as `cleanRodPath` does. "Inside" = every sampled point of the opening inside the sampled outline (point-in-polygon), with the outline in the same fraction frame.
  - **Frames:**
    - a chair part's outline and openings are FRACTIONS of its envelope: x and y in 0..1, (0, 0) its bottom-start corner as drawn;
    - a custom stone's outline is mm about its hang point (0, 0), y down negative.
  - **Saving:** `actions.ts` cleans `stones` beside `forms`, and `forms` with the cleaned stones.
- [ ] **Step 3:** Run `npm run check:stones && npm run check:part-forms && npm run check:costs && npm run check:check-files && npm run typecheck && npm run check:item-parity` (expect `0 moved`) — PASS. Commit — `feat(catalog): stones, strands and cut forms — stored, bounded and cleaned`.

### Task 2: The engine — holes and bevels on a panel, a lattice, one stone's parts

**Files:**
- Create: `lib/scene/stone-parts.ts`, `lib/scene/stone-parts.check.ts` (`check:scene-stones`).
- Modify: `lib/scene/types.ts`, `components/scene/scene-geometry.ts`, `components/scene/scene-materials.ts`, `lib/scene/parity.ts`, `package.json`.

**Interfaces:**
- **Consumes:** Task 1's `Stone`, `CustomStone`, `STONE_SHAPES`.
- **Produces:**
```ts
// PartShape: panel gains holes?: BuiltOutline[]; bevel?: { mm: number; segments: number }; extrude gains bevel?
// ScenePattern gains { kind: "lattice"; colour?: string }
// Part gains stone?: { shape: StoneShape; sizeMm: number; colour?: string; name?: string } — non-visual
export function stoneParts(stone: Stone, hang: Vec3, turnDeg: number, rollDeg: number, material: MaterialRef, custom: readonly CustomStone[], seed: number): Part[];
export const STONE_LINK_MM = 1.5; // the link's radius
```
`hang` is the stone's hang point (its top). `turnDeg` turns its face on the plan. `rollDeg` turns its outline inside the face (a garland's tangent). Each returned part carries `stone`.

- [ ] **Step 1: The check first.** In `stone-parts.check.ts`, for every shape at 14, 38 and 80 mm:
  - The built bounds (`grounded(solidsOf(...))` over a one-part build, as the build-sheet check reads one) measure `sizeMm` ±0.5 along z, and width / depth per `STONE_SHAPES` ±0.5.
  - The top sits at `hang.z`.
  - At most 2 parts per stone.
  - `rollDeg` 90 lays an octagon's long axis level.
  - A `custom` stone takes its outline's aspect and its own thickness.
  - `seed` changes a `k9` and nothing else.
  - `stone` is stripped by the parity guard.
- [ ] **Step 2: The geometry (components/scene).**
  - **Panel:** `panelGeometry` passes `holes` to `shapeOf` in the FLAT case. `bevel` sets `bevelEnabled`, `bevelThickness` and `bevelSize` to `bevel.mm`, `bevelOffset: -bevel.mm` (the silhouette stays as drawn) and `bevelSegments`, and the depth becomes `t − 2·bevel.mm` so the thickness stays `t`.
  - **Extrude:** the same for `extrude`.
  - **Lattice:** `lattice` is drawn beside `cane` in scene-materials.ts: diagonal bars, 6 mm wide on a 40 mm diamond, in `colour` (else the surface's) over a darker ground.
  - **Holes, bevel and pattern absent:** the code path is byte-for-byte today's.
- [ ] **Step 3: Write `stoneParts`.** Facets:
  - `cut` = bevel 0.45 × depth, 1 segment;
  - `polished` = 0.3 × depth, 3 segments;
  - `flat` = none.

  The panel's face is the outline turned by `rollDeg` about the hang point.
- [ ] **Step 4:** Run `npm run check:scene-stones && npm run check:scene-geometry && npm run check:scene-boundary && npm run check:item-parity` (expect `0 moved`) — PASS. Commit — `feat(scene): a stone at real size in any of ten shapes; holes and bevels on a panel`.

### Task 3: The strand layout (DECIDE 28)

**Files:** Create `lib/catalog/strand-layout.ts`, `lib/catalog/strand-layout.check.ts` (`check:strand-layout`).

**Interfaces:**
- **Consumes:** `ResolvedChandelier`, `ChandelierTier`, `crystalBeads`, `BEAD` (lib/catalog/chandelier.ts); Task 1's types.
- **Produces:**
```ts
export const STRAND_CLEAR = 0.08;        // of h, above the tier below
export const STRAND_GAP_DEFAULT_MM = 3;
export interface XYZ { x: number; y: number; z: number }
export interface StonePlace { hang: XYZ; stone: Stone; colour?: string; strand: number; tier?: number; turnDeg: number; rollDeg: number; end?: boolean }
export function strandPlaces(c: ResolvedChandelier, tiers: readonly ChandelierTier[], strand: Strand, R: number, h: number, custom: readonly CustomStone[]): StonePlace[];   // mm, item frame
export function dropPlaces(top: XYZ, strand: Strand, floorMm: number, custom: readonly CustomStone[], strandId: number): StonePlace[]; // one free drop
export function colourAt(seq: ColourSequence | undefined, index: number, runEntry: number, strandId: number): string | undefined;
export function defaultStrandOf(c: ResolvedChandelier, tiers: readonly ChandelierTier[], R: number): Strand | null;
```

- [ ] **Step 1: The check first.**
  - **`strands` on a 3-tier `crystal` piece:**
    - the strand count and the hang points match `crystalBeads`' first bead of each strand (x, y within 0.5 mm; z = its z);
    - stones hang edge to edge with `gapMm` between them, in sequence order;
    - on tiers 1 and 2, the lowest stone's bottom is ≥ tier-below z + 0.08 h, and one more whole stone would cross it;
    - on tier 0, the whole sequence hangs.
  - **`drops`:** the sequence hangs from each light's arm end, from the point today's first bead sits.
  - **`garlands`:**
    - stones follow the sag (0.1 h) from light to light;
    - the run repeats until the next whole stone would pass the arc's end;
    - `end` sits at the middle;
    - `rollDeg` is the curve's tangent there;
    - a span shorter than one stone gives none.
  - **`empire` and `spiral`:** the places are `crystalBeads`' own, and the stone at bead i of a strand is the sequence's (i mod its length).
  - **`prisms`:** gives `[]`.
  - **`colourAt`:**
    - `alternate` flips per index along a strand;
    - `bands` follows the run entry;
    - `mix` is the same for the same (index, strand) and draws only from its palette;
    - `one` and `undefined` give `undefined`.
  - **`defaultStrandOf` on `crystal` / `strands`:** one run of octagons of size round(2 × BEAD × R) with today's bead count. On `drops`, one octagon and an `end` pear; `null` for `none`.
- [ ] **Step 2: Write it.** Real lengths:
  - a stone's length is its `sizeMm`;
  - an arc's length is sampled in 64 steps;
  - stones turn so their face looks away from the item's axis (`turnDeg`).
- [ ] **Step 3:** Run `npm run check:strand-layout && npm run check:costs && npm run check:check-files` — PASS. Commit — `feat(catalog): a strand laid at real size — free drops cut above the tier below, garlands filled`.

### Task 4: The recipes string their crystal

**Files:**
- Modify: `lib/scene/overhead.ts`, `lib/scene/items.ts`, `lib/scene/item-context.ts`, `lib/scene/part-forms.ts`.
- Test: `lib/scene/overhead.check.ts` and `lib/scene/items.check.ts` (or a new `lib/scene/strung.check.ts` with `check:scene-strung`).

**Interfaces:**
- **Consumes:** Tasks 1–3.
- **Produces:** `ItemContext.strand?: Strand` and `ItemContext.customStones?: CustomStone[]`. `itemBody` sets them from the cleaned forms: chandelier `crystal`, candlestick `drops`. Every request key of a strung build gains `:t:${hashOf(JSON.stringify([strand, used custom stones]))}` (lib/scene/part-forms.ts `hashOf`), so two rows that differ only by a strand never share a request.

- [ ] **Step 1: The check first.**
  1. **No strand:** byte-equal to today on every style (the parts of `chandelierBody` and of a candlestick with drops).
  2. **A strand on `crystal` / `strands`:**
     - the stones are tagged `stonesOf(tier)`;
     - their `stone` tags count `run × strands` per tier (cut as Task 3 says);
     - one link `rod` between consecutive stones;
     - colours as `colourAt`;
     - the finish of `tier:<k>.stones` still dresses them (`look.stone`).
  3. **On the arms style:** strung strands and garlands carry the same `tie` as today's beads (R23). With the arms reshaped (a Plan 2 form) and sized (a Plan 3 reach), each stone's top stays within 1 mm of its arm end.
  4. **A candlestick's `drops` with a strand:**
     - the sequence hangs from each drop point;
     - it is clipped 20 mm above the floor;
     - the drops ride their arm through a reach.
  5. **C6's measure:** a three-tier `crystal` / `strands` piece strung with 6 octagons builds ≤ 2× today's crystal part count.
- [ ] **Step 2: Write it.**
  - **Chandelier:** in `chandelierBody`'s crystal branch, `ctx.strand` → `strandPlaces` → `stoneParts` per place, then the links (`chains`, reading places). The material is `look.stone(piece, CRYSTAL)` with its colour set when `colourAt` gives one.
  - **Candlestick:** `crystalDrop` with `ctx.strand` → `dropPlaces`.
- [ ] **Step 3:** Run `npm run check:overhead && npm run check:items && npm run check:item-scene && npm run check:scene-rod-forms && npm run check:scene-part-sizes && npm run check:item-parity` (expect `0 moved`) — PASS. Commit — `feat(scene): a chandelier's crystal and a candlestick's drops hang their strand`.

### Task 5: The chair's cut pass

**Files:**
- Create: `lib/scene/cut-forms.ts`, `lib/scene/cut-forms.check.ts` (`check:scene-cut-forms`).
- Modify: `lib/scene/part-forms.ts`, `lib/catalog/part-forms.ts` (the galleries), `package.json`.

**Interfaces:**
- **Consumes:** Task 1's cut fields; Task 2's `holes` / `bevel` / `lattice`.
- **Produces:**
```ts
export interface CutPreset { key: string; label: string; outline: Point[]; edgeCurves: (RodCurve | null)[]; openings?: CutOpening[] }
export function cutGallery(kind: SymbolKind | undefined, key: PartKey): readonly CutPreset[];
export const OPENING_PRESETS: readonly CutPreset[]; // אליפסה · מלבן · קשת · עיגול
export function cutPass(b: ItemBuild, kind: SymbolKind | null, forms: Record<PartKey, PartForm>): ItemBuild; // same object when no cut form applies
```

**The galleries:**
- **Back / backPanel:** S4's tiles — מלבן, מדליון, מגן, סולם (a rectangle with four empty slot openings), קשת — then "משלכם".
- **Seat:** ריבוע, עגול, טרפז, מעוגל — then "משלכם".

- [ ] **Step 1: The check first.** Over all 17 `ChairStyle`s, built through `itemBody`:
  - **A medallion back with one cane opening:**
    - the `back` primitives become one `panel` whose bounds stay inside the old back's envelope (±0.5 mm);
    - its `holes` match the opening;
    - one 3 mm fill panel is tagged `backPanel`, carrying the `cane` pattern;
    - no other `backPanel` primitive is left.
  - **A round seat:** the `seat` primitives become one `extrude` with the old top height, and the cushion takes the seat's outline in its own envelope.
  - **Edges:** `straight` / `rounded` / `carved` give the bevels of C12, and `carved` adds the moulding panel.
  - **A thickness:** sets the panel's `thicknessMm` about the old envelope's middle.
  - **Untouched:** the `frame` and `legs` primitives are byte-equal; `stool` is left as built.
  - **The request key:** gains `:c:${hash}`.
  - **No cut form:** the same object.
- [ ] **Step 2: Write it, and wire it.**
  - **Envelopes:** each part's envelope is the union bounds of its primitives (the build sheet's `boundsOf` arithmetic).
    - back: x across, z up, y its depth;
    - seat: x across, y depth, z its slab.
  - **`withForms`:** runs `cutPass` after the rod pass.
  - **`reshapeable("chair")`:** true.
- [ ] **Step 3:** Run `npm run check:scene-cut-forms && npm run check:scene-part-forms && npm run check:chair && npm run check:items && npm run check:item-parity` (expect `0 moved`) — PASS. Commit — `feat(scene): a chair's seat and back cut to an outline, with an edge and filled openings`.

### Task 6: The strand card and B4's stone picker

**Files:**
- Create: `lib/catalog/strand-edit.ts`, `lib/catalog/strand-edit.check.ts` (`check:strand-edit`); `app/(app)/catalog/editor/strand-card.tsx`, `stone-picker.tsx`.
- Modify: `lib/scene/pieces.ts`, `app/(app)/catalog/editor/scene-view.tsx` (`BuiltParts.cuts`), `app/(app)/catalog/appearance-modal.tsx`.

**Interfaces — Produces:**
```ts
export function withRun(s: Strand, at: number | null, entry: { stone: Stone; count: number }): Strand; // null = append
export function withoutRun(s: Strand, at: number): Strand | null; // null when nothing is left
export function movedRun(s: Strand, from: number, to: number): Strand;
export function withEnd(s: Strand, end: Stone | null): Strand;
export function withColours(s: Strand, c: ColourSequence): Strand;
```

**The card** (the צורה group of `crystal`, a tier's stones, and `drops`):
1. The strand line as B4 draws it: an SVG of the stones in their shapes and colours, with `strandWords` beside it, and the length "אורך המחרוזת N ס״מ" (whole ס״מ).
2. One chip per run entry, "+ אבן" (opens the picker to add), and "בסוף" (the end stone, or "ללא").
3. "מרווח (מ״מ)".
4. "צבעים": אחד · לסירוגין · פסים · ערבוב, with swatches. The first swatch defaults to the finish's colour.
5. On a tier's stones, one line under the card: "אותה מחרוזת לכל הקומות".

Before the first edit the card shows `defaultStrandOf` in grey, with "כפי שנבנה".

**The picker** (B4 left, a popover anchored to the chip):
- the 10 tiles, from `STONE_LABEL`, with B4's glyphs;
- "שמורות": the row's custom stones as chips, and "+ אבן משלכם" (opens Task 7's dialog);
- "גודל (מ״מ)" and "כמה ברצף";
- B4's line "הצבע בא מגימור הקריסטל של הקומה, ומשתנה לפי סדר הצבעים.".

Esc and the close button close it. Arrow keys move between tiles, flipped under RTL.

- [ ] **Step 1: The check first.** In `strand-edit.check.ts`: every edit keeps the strand clean (`cleanStrand(edit(s)) == edit(s)`), and removing the last run gives `null`.
- [ ] **Step 2: Write it.**
  - **Mounting:** the card mounts where `cuttable(key)` is true: `formOf === "cut"` and `pieces.cuts.has(key)`. On a chandelier it is the strand card; on a chair, Task 8's card.
  - **History:** every change is one `hist.set` through `patchForm`.
- [ ] **Step 3:** Run `npm run check:strand-edit && npm run check:part-fields && npm run check:editor-tree && npm run typecheck && npm run lint` — PASS.
- [ ] **Step 4: Headless** (`headless-browser-check`) on an UNSAVED supplier draft of a crystal chandelier:
  - the card;
  - the picker open;
  - a strand of 6 octagons, a leaf and a pear in amber / clear alternate, in 3D.

  Screenshots go to `docs/qa/<date>-part-shapes-4/`. Commit — `feat(editor): the strand card and the stone picker (board B4)`.

### Task 7: "אבן משלכם" — drawing a stone

**Files:**
- Create: `lib/catalog/cut-outline.ts`, `lib/catalog/cut-outline.check.ts` (`check:cut-outline`); `app/(app)/catalog/editor/stone-dialog.tsx`.
- Modify: `appearance-modal.tsx` (`setStones`).

**Interfaces — Produces** (in mm or fractions alike):
```ts
export function movedPoint(o: CutOutline, i: number, p: Point): CutOutline;
export function addedPoint(o: CutOutline, edge: number, p: Point): CutOutline;   // a click on an edge
export function bentEdge(o: CutOutline, edge: number, p: Point): CutOutline;     // a drag on an edge → a cubic through p
export function removedPoint(o: CutOutline, i: number): CutOutline | null;       // null below 3
export function insideOutline(o: CutOutline, p: Point): boolean;
export interface CutOutline { outline: Point[]; edgeCurves: (RodCurve | null)[] }
```

**The dialog** (B4 right: a `Modal` of the design system):
- **Canvas:** the outline on a 16 px dotted grid, its width × height in מ״מ on its sides, a hint pill "חזית האבן · לחיצה מוסיפה נקודה, גרירה מעקלת", and the hang point marked at the top.
- **Starts from:** the tile last picked, as an outline (a pear when none).
- **Fields:**
  - שם;
  - "עובי (מ״מ)";
  - פאות: שטוח · ליטוש · חיתוך;
  - "נקב לתלייה": למעלה · שני קצוות.
- **Preview:** the dark SVG tile (C8).
- **Footer:** "שמירת האבן" (writes `MapAppearance.stones` and picks it into the strand in ONE step), ביטול, and "האבן תופיע בבחירת האבן של כל פריט".

A saved stone's chip has a remove ✕. In use, it refuses with "האבן בשימוש במחרוזת" (C8).

- [ ] **Step 1: The check first** (`cut-outline.check.ts`):
  - every edit keeps ≤ `CUT_MAX_POINTS`;
  - `removedPoint` refuses below 3;
  - `bentEdge` passes the curve through p (±0.01);
  - `insideOutline` is true at a medallion's centre and false outside its bounds.
- [ ] **Step 2: Write it.** Typed fields are one `hist.set` each. A drag is `amend` while live and `commit` on release.
- [ ] **Step 3:** Run `npm run check:cut-outline && npm run typecheck && npm run lint` — PASS. Headless: B4's "עלה 30" drawn, saved, and hanging in a strand. Commit — `feat(editor): draw a stone of your own (board B4)`.

### Task 8: The chair's cut card and part mode (board S4)

**Files:**
- Create: `app/(app)/catalog/editor/cut-form-card.tsx`, `cut-form-view.tsx`.
- Modify: `appearance-modal.tsx`, `part-form-view.tsx` (`PartModeBanner` kind gains `"cut"`).

**Interfaces:**
- **Consumes:** Task 5's `cutGallery`, `OPENING_PRESETS`; Task 7's `cut-outline.ts`; `ShapeTile`, `PartInsetFigure`.

**The card** (S4's panel, under "צורה"):
- the gallery tiles in a 3-column grid, "משלכם" last and dashed;
- "עובי (ס״מ)" (one decimal);
- שוליים: ישר · מעוגל · גילוף;
- "פתחים N", with one row per opening: its glyph, its name, and its fill in words;
- for the selected opening, מילוי: ריק · קש · שבכה · בד;
- "+ פתח" (adds an אליפסה at the centre, fill ריק);
- "עריכת הצורה" (opens part mode).

**Part mode:**
- **The view:** the outline alone — the back front-on, the seat from above — with the neighbours faint, the whole item inset, and the measures on its sides in ס״מ.
- **Editing:** points drag; a click on an edge adds a point; a drag on an edge bends it; a double-click inside the outline opens an opening there (an ellipse 30 % of the smaller side). S4's pill reads "לחיצה כפולה בתוך הצורה פותחת פתח".
- **Openings:** an opening's points drag the same way, and it stays inside (`insideOutline`).
- **The cushion:** has no card; its row shows "כצורת המושב" (C10).

- [ ] **Step 1:** Write it. Run `npm run typecheck && npm run lint && npm run check:part-fields && npm run check:editor-tree` — PASS.
- [ ] **Step 2: Headless**, on an unsaved draft of a dining chair:
  - S4's medallion back with a cane opening, in part mode and in 3D;
  - a round seat;
  - a ladder back.

  Screenshots go to the QA folder. Commit — `feat(editor): a chair's seat and back — outline, edge and openings (board S4)`.

### Task 9: The build sheet counts the stones; cut parts in words

**Files:** Modify `lib/build-sheet/derive.ts`, `app/(app)/catalog/build-sheet/sheets.tsx`, `lib/build-sheet/build-sheet.check.ts`, `lib/catalog/part-forms.ts` (`formWords` for cut).

**Interfaces — Produces:**
```ts
// BuildSheet gains:
stones: { tier: number | null; shape: StoneShape; name?: string; sizeMm: number; colour?: string; hang?: "top" | "both"; count: number }[];
```
The rows are per tier (null = the piece's own crystal), then per shape · size · colour. The totals table sums the tiers.

- [ ] **Step 1: The check first.**
  - **A strung three-tier piece:**
    - the counts equal its built stones (`Part.stone` tags), per tier;
    - the totals equal their sum;
    - a custom stone shows its name and its hang hole ("נקב: למעלה" / "שני קצוות");
    - no price or cost words.
  - **`formWords`:**
    - a chair back reads "מדליון · מעוגל · עובי 4 ס״מ · פתח: קש";
    - a strand reads `strandWords`.
  - **An unstrung piece:** no stones section, as today.
- [ ] **Step 2:** Write it. The sheet's stones page follows the parts list: "אבנים" per tier, then "סה״כ להזמנה".
- [ ] **Step 3:** Run `npm run check:build-sheet && npm run check:costs && npm run typecheck` — PASS. Headless: the build sheet dialog for the strung draft. Commit — `feat(build-sheet): stones counted per tier, shape, size and colour`.

### Task 10: The rows that motivated it; record the round

- [ ] **Step 1: Ravid's rows, on copies.** Follow Plan 3's Task 10 in a THROWAWAY studio on develop (the `live-data-changes` skill):
  1. Take a backup first.
  2. Copy two of Sami's crystal chandeliers (a `strands` piece and an `empire`), a candlestick with drops, and a dining chair.
  3. String, draw a stone, and cut the back, on the copies only.
  4. Take headless shots beside their photographs into the QA folder.
  5. Read Ravid's rows and compare them with the backup afterwards.
  6. Delete the throwaway.
- [ ] **Step 2: The rules.**
  - **Short form:** `.claude/rules/catalog-shapes-and-editor.md` and `scene-3d.md` get the short form (condensed to stay ≤ 12000 bytes).
  - **Long form:** `docs/decisions/` gets the long form: C1–C13 and every build ruling.
- [ ] **Step 3: The spec and this plan.**
  - In spec 2026-12-08 §5, step 4 reads "**Built in Plan 4 (PR #N)**".
  - This plan gains "Built — and what Plan 4 hands on".
- [ ] **Step 4: Ship.**
  1. Run `npm run typecheck && npm run lint && npm run checks && npm run check:item-parity` — PASS.
  2. Commit and push.
  3. Open the PR as a DRAFT against `feat/2026-12-11-part-shapes-3-sizes` (the `shipping-a-round` skill), with "Ravid merges" and the merge order #29 → #38 → #42 → this one.

---

## Built — and what Plan 4 hands on

Built as planned (Tasks 1–9), with rulings P1–P5 and T1-a … T10-a in the ledger
(`.superpowers/sdd/2026-12-11-part-shapes-4-cut/progress.md`). The long form, C1–C13 as built and every
ruling, is docs/decisions/catalog-shapes-and-editor.md under **CUT PARTS — stones on a strand, a stone of
your own, a chair's seat and back**, and the room's half docs/decisions/scene-part-shapes.md (moved there from scene-3d.md on 2026-12-15) under **Cut parts in
the room — stones, holes and bevels, the cut pass**. `check:item-parity` stayed `773 scenes, 0 failed, 0
moved` through every task, the baseline never rewritten. Task 10 strung, drew and cut Ravid's rows on
copies in a throwaway studio on develop (backup first, the originals only read and unchanged after, the
studio deleted): `docs/qa/2026-12-11-part-shapes-4/t10-*.png`.

**Where the build differs from the plan as written**
- **A strand reads in the reading direction** (T6-a, supersedes T1-c): `strandWords` joins with "←", as
  Plan 3's "14 ← 8", and the strand line starts at the inline start. B4's literal "→" read backwards in RTL.
- **The layout's edge cases** (Task 3): a linear piece is strung by its own recipe with `dropPlaces` from
  `rectStrands`' points, and `strandPlaces` gives `[]` for it (T3-a). An empire fringe's bead + drop are one
  two-bead strand; only the drop cluster and the finial take the sequence one bead at a time (T3-b′). A
  garland's end stone hangs as a PENDANT under the sag's lowest point (T3-c), the chain fills symmetrically
  (T3-d), and a span with no room for a chain stone hangs nothing, not even the pendant (T3-e).
- **The recipes** (Task 4): a linear piece's drops / garlands under its bar, and the tiered candlestick's
  "some" drops, hang the same strand (T4-a). The arms necklace, the column's finial bead and the prisms
  tail stay today's beads (T4-b). `defaultStrandOf` takes the row's box (T4-c). lib/scene/part-sizes.ts
  was touched so a sized column keeps a strung strand's pitch (worst 10.5 mm → 0).
- **A stone's geometry** (Task 2): a drawn stone is scaled to its entry's size, aspect kept, thickness its
  own (T2-a); pears and drops are faceted teardrops (T2-b); a k9's height is exact, its squash fitted (T2-c).
- **The model's defaults** (Task 1): the galleries are catalog data written in Task 1 (P1); an outline over
  24 points drops the whole stone (T1-a); a drawn stone reads by its name alone (T1-b); a bad colour
  sequence reads `one`, an unknown facet polished, an unknown hang top (T1-d).
- **The chair's cut** (Task 5): only the back BAND is cut, so an armchair's arms stay (T5-a); a catalog chair
  placed round a table, in rows, on a stage or a banquette takes the same cut (`cutRequest`, T5-b); an
  edge- or thickness-only form keeps the as-built outline, round where it was round (T5-c).
- **The editor** (Tasks 6–8): "+ אבן משלכם" arrived with its dialog (P3, T7-a); a saved stone is removed by
  a danger bin through ConfirmDialog, not B4's ✕ (T7-b); a ConfirmDialog opened inside a picker answers
  Escape (T7-c); the picker's ✕ reads "סגירה · Esc" and Popover and ShapeTile gained optional props.
  `BuiltParts.cuts` came in Task 6 and the cut envelopes in Task 8 (P4). Beyond the brief, Task 8 added
  lib/catalog/cut-edit.ts (`check:cut-edit`), the non-visual `Part.cutFrame`, `instancePoint` and
  `cutWords`. An opening stays inside its outline: an outline edit that would leave one outside is refused
  (T8-a); a tile with its own openings (סולם) replaces them, one without keeps those that fit (T8-a′);
  removing an opening is a bin with no question (T8-b); `setCut` answers changed | same | refused, so a
  tile clicked again is no refusal and no step. `pointInOutline` is cut-outline.ts's point test (P5).
- **The selection outline** (T8-c): the crack from an opening to the back's edge was drei `Outlines` over
  three's creased normals; the shell is now `outlineGeometry` with angle-weighted normals (components/scene).
- **The build sheet** (Task 9): the sheet reads the long cut words, the tree the short ones (T9-a); tier and
  hang come off the built parts' `Part.stone` (T9-b); a stone part is named by its stone and agrees with
  the stones page, the links "חוליית חיבור בין אבנים" (T9-d); a colour by name or "צבע N", never a hex
  (T9-e); the strand line above each piece's tiers (T9-f).
- Process: Task 10 recorded the round and committed; the controller ships after the final review (T10-a).

**The final review's fix wave** (verdict "with fixes", 0 Critical; rulings F-a, F-b, F-c in the ledger).
- **I-1** the stones page is cut to what a sheet holds: a row is a fixed 7 mm, ./stone-pages.ts counts
  the rows from the sheet's heights, the total to order paginates too, and a list that goes on is headed
  "(המשך)" with its tier's heading again (`check:build-sheet-pages`).
- **I-2, F-a** one item hangs at most `STONES_MAX` = 2000 stones (`budgeted`, `strungWithin`): past it each
  drop is cut from its bottom to an even share, each garland repeats fewer whole runs over its span, and
  the strand card says "המחרוזת קוצרה ל-2000 אבנים בפריט". The linear 1600 mm worst case went from 34,347
  stones (a 58 s build sheet) to 1,926 (0.3 s); a typical linear strand is ×3.4, untouched.
- **I-3** a link is tagged `Part.link` (non-visual), none is built where stones touch, and the sheet names
  and stocks it as a metal pin or wire, never a crystal disc.
- **I-4, M-1** a rounded or carved edge keeps the openings near it: the bevel is fitted with the holes
  grown by it, cut back or dropped when they do not fit; an opening outside a round seat is dropped.
- **I-5** a drawn stone is hung from its point 0, at least 2 mm high and within 6:1 (`stoneOutline`), the
  save says why it refuses one, and the dialog holds every move in `STONE_FRAME` (`framedAt`).
- **I-6, F-b** the build sheet draws a holed back with its openings.
- **Minors** M-2 lib/build-sheet in `CLIENT_FACING`; M-3 the dialog says the stone stays with this item;
  M-4 the end stone's size works before a pick; M-5, M-6 a drag that ends where it began is no step
  (`useHistory.cancel`); M-7 Delete in the drawing only; M-8 a focus ring; M-9 a double-click that added a
  point does not remove it; M-10 C6's 518 recounted; M-11 the rule file's paths; M-12 this list.
- **F-c** the reviewer's "declined to judge" items stay where they are listed.

**What the rows showed (2026-12-11)** — copies in a throwaway studio "בדיקת חיתוך T10" on develop
(backup `backups/2026-12-11-t10-cut-parts-before.json` first; the five originals, their variants and every
product and variant outside the throwaway compared with it before and after the delete: 0 differences;
the studio deleted). Each copy was edited in the item editor, saved, and reopened; the cards read the
strand or the cut back, and the database holds the forms and the drawn stone.
- **"נברשת גדילים"** (Sami, hoop · strands): as built "מתומן 56 מ״מ ×2"; strung "מתומן 14 מ״מ ×3 ← גדיל 50 ←
  אגס 38 בסוף", "גדיל 50" drawn in the dialog and saved with the row. At real size the strand is 14 cm on a
  ⌀200 piece — a light fringe beside the photo's long tassels.
- **"נברשת אימפריה אגס זהב 120"** (Sami, empire): as built "מתומן 34 ×14"; strung "מתומן 14 ×2 ← אגס 30",
  cycled over the style's own places — the basket thins to a sparse net (C4's cost, seen).
- **"פמוט קריסטל שולחני עם אהילונים 90 ס״מ"** (Sami, ring · drops full): as built "חרוז 9 ×3 ← כדור 20 בסוף";
  strung "מתומן 10 ×4 ← אגס 30 בסוף", as the photo. The first pick, **"פמוט איסט 6 קנים זהב"**, builds no
  drops at all: a candlestick turned to its own profile ignores `CandleSpec.drops`.
- **"כיסא מדליון שקוף"** (Ravid's, ghost): a rectangular back as built; cut "מדליון · מעוגל" it reads as
  the photo's medallion, sitting on the seat where the photo lifts it on two posts; thickness 8.1 ס״מ
  (the envelope, T5-a).
- The copies of Sami's rows lost their photograph on save (another business's file URL, `ownedFileUrl`).

**For Ravid's eye**
- **T4-b:** the arms necklace at 0.48 R, the column's finial bead and the prisms tail keep the old octagon
  look beside a strung piece.
- **Linear free drops are never cut** (−∞ floor): a long strand can pass the room floor.
- **T3-c:** a 38 mm pear under every swag reaches lower than the chain.
- **T6-a's "←"** against B4's "→".
- **The chair** (Task 8): white cane barely reads on a white back (the default finish); a back's as-built
  thickness reads 8.5 ס״מ (the envelope's depth, T5-a); 1–2 px violet specks by an opening's rim at
  grazing views (T8-c, drei's limit).
- **A candlestick tiers-style "as built" grey drop** ≈1 mm off (Task 6).
- **Real size on a big piece** (Task 10): a ⌀200 strands piece strung at real size reads as a light
  fringe, and an empire basket thins to a net (C4): longer stones or runs, or Plan 6's levels.
- **A turned candlestick builds no drops** ("פמוט איסט 6 קנים זהב"), though its photo has them: string drops
  on `turnedCandlestick`, or leave them off? (outside this plan)
- **The ghost medallion back** stands on the seat; the photo lifts it on two posts (a chair's back posts are
  Plan 7's remaining parts).
- **A row's own finish dresses its stones:** Sami's strands piece wears velvet, so its stones are velvet.

**Deferred minors a later plan inherits (ledger)**
- **The model:** `cleanForms`/`cleanCustomStones` rerun per placement in `itemBody` (memoise by appearance);
  `cleanStrand` walks all of `raw.run` (no scan cap); `whole`/`finite`/`isRecord`/`clamp` re-declared in
  stones.ts and part-forms.ts; stones are kept on rows of any category; `cleanOutline` passes repeated
  consecutive points; other `segmentsCross` copies (proximity.ts, measurements.ts, design-document/stage.ts,
  stage-fill.ts) could move onto lib/studio/geometry.ts.
- **The engine:** the panel's hole lookup reads curves straight.
- **The layout and the recipes:** the check's `cut` assertion needs every upper-tier strand cut (fixture);
  `GARLAND_SAG` 0.1 duplicates `crystalBeads`' literal; `colourAt` trusts `colours` is an array; `strungIn`
  allocates a MaterialRef per coloured stone; a k9's seed is its index in one call (seed by strand id); a
  strung spiral's threads end at today's bead ends; strung.check's arms "within 1 mm" is relative.
- **The cut pass:** the stool is skipped by its key prefix (pass the style); a part-forms ↔ cut-forms
  import cycle (`hashOf`); the rows and banquette wiring is untested; the cut is recomputed per chair
  request (memoise).
- **The editor:** the colour swatches are role=radio without arrow keys and named "צבע N"; the 8th run
  unmounts the open picker; "אחר…" does not follow the swatch; the stone dialog — the bin hand-rolls
  Button's danger classes, a hard-coded axis colour, the cut-outline fuzz never grows the outline, and
  Ctrl+Z inside a picker's ConfirmDialog still undoes the item; part mode — each arrow nudge a step, Escape
  with an opening picked leaves part mode, tile arrows move focus without picking, no keyboard way to pick
  a point, an aria-label number pair without a bidi isolate; appearance-modal.tsx is ≈1620 lines (split it).
- **The scene and the sheet:** scene-geometry.check asserts three's `toCreasedNormals` still folds;
  `strandLine` duplicates `colourWords`; two `stoneWords` phrase a stone differently; two close colours
  print the same name; the openings of a holed back are drawn but not dimensioned (F-b).

**To the next plans**
- **Plan 5 (shells):** a shell's top/bottom ⌀ and height join `PartSize`; a chair's skirt; the arm
  shades, wind guards and drums.
- **Plan 6 (levels):** a tier's OWN strand (C2) and a tier sized and shaped apart; empire, spiral and
  prisms strands re-laid as levels (C4's cost — a basket's stones crowd or gap far from the style's bead);
  T4-b's necklace, finial and tail strung.
- **Plan 7 (library):** `library_items` kinds `form` and `stone` — "שמירה גם בספרייה" (C8); the chair's
  remaining parts; the lamp and the vase.

## The next plans

| Plan | Spec step | What |
|---|---|---|
| 5 — Shells | 5 | Sides · pleats · open ends · wall: arm shades, wind guards, drums, the lampshade, a chair's skirt. |
| 6 — Arrangement, "+ חלק", starting point | 6, 7 | Levels with their own form and size; a tier's own strand (C2); empire / spiral / prisms strands re-laid as levels (C4); `addedParts`; "נקודת התחלה". |
| 7 — Library; lamp, chair, vase | 8, 9 | `library_items` kind `form` and `stone` ("שמירה גם בספרייה", C8); the chair's remaining parts; the lamp and the vase. |

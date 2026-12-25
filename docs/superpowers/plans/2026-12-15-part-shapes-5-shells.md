# Part shapes — Plan 5: shell parts — lampshades, arm shades, drums, globes, wind guards, a chair's skirt

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Commit after every task. A task is done only when its checks are green.

**Goal:** Every SHELL part — a thin wall turned about an axis — becomes clickable and reshapeable in the item editor, as board S4 draws it: a gallery (תוף · חרוט · פעמון · אימפריה · מרובע · משלכם), the side outline dragged in part mode with the top view above it, sides (עגול · 4 · 6 · 8), pleats (ללא · דקים · רחבים), the top and the bottom open or closed, the wall's thickness in מ״מ, and its sizes (height, ⌀ top → ⌀ bottom) in ס״מ. The parts: a lamp's **shade** (אהיל, with its outside/inside finishes), a chandelier's **armShades** (אהילונים), **drum** (תוף) and **globes** (גלובוסים), a candlestick's **guards** (מגן רוח) and **shades** (אהילונים), and a chair's **skirt** (חצאית). The build sheet says each in words. Every row that sets nothing looks exactly as today — including PR #48's bespoke supplier models.

**Architecture:**
- A FIFTH pass over the finished build, as Plans 1, 3 and 4 do (`shellPass`, lib/scene/shell-forms.ts, inside `withForms`, after the cut pass). The recipes and PR #48's bespoke builders keep building what they build; they only TAG (they already do).
- The pass reads each part's COPIES (W4) and each copy's outline as built (W7). The copy's WALL — its one turned surface — is rebuilt from the form; every other primitive of the copy (trim, fringe, bands, ribs, cage wires, slats, feathers, rattan) is BENT to the new outline (W5). A copy with no wall is bent whole.
- A shell's typed size is the same bend (W12): a radius ratio per height, and a height ratio about the copy's anchor.
- Absent `forms` and `sizes` = the SAME object, to the digit (`check:item-parity` 773 scenes, 0 moved).

**Tech Stack:** TypeScript, Next.js 16.5 (React 19, React Compiler), three.js via @react-three only in `components/scene/`, `tsx` self-checks.

**Spec:**
- [docs/superpowers/specs/2026-12-08-part-shapes-design.md](../specs/2026-12-08-part-shapes-design.md):
  - §1 (the shell kind: "its side outline + sides (round · 4 · 6 · 8) + pleats + open or closed top and bottom + wall thickness — lampshades, arm shades, drums, wind guards, a chair's skirt");
  - §2 (`PartForm` shell fields: `profile`, `sides`, `pleats`, `topOpen`, `bottomOpen`, `wallMm`);
  - §3 ("shell → a lathe wall with sides, pleats and open ends"; the plan follows the footprint only);
  - §5 step 5; DECIDEs 2, 3, 4, 6, 9, 10, 11, 15.
- **Board S4** (`project/Shapes-CutShell.dc.html`, the right card, https://claude.ai/artifact/WT95T8ZEWVdqea11qqBc5c): "עריכת צורה · אהיל", chip מעטפת, "מנורת פשתן · ⌀ 22 → 40 · גובה 30 ס״מ"; the top view "מלמעלה · 6 צדדים"; the half outline with its mirrored ghost, pleat lines and axis; the panel צורה (תוף · חרוט · פעמון · אימפריה · מרובע · משלכם), צדדים, קפלים, למעלה, למטה, עובי הדופן (מ״מ); "אותה עריכה משמשת תוף של נברשת, מגן רוח של פמוט וחצאית של כיסא." **Board S6** (`project/Shapes-Map.dc.html`): the shell parts of each product.
- **What this builds on:** [Plan 1](2026-12-08-part-shapes-1-turned.md) (part mode, the turned card), [Plan 2](2026-12-10-part-shapes-2-rods.md) (riders move with an arm), [Plan 3](2026-12-11-part-shapes-3-sizes.md) (sizes; the item grows to fit — lib/catalog/part-fit.ts), [Plan 4](2026-12-11-part-shapes-4-cut.md) (the cut pass; "a shell's top/bottom ⌀ and height join `PartSize`; a chair's skirt; the arm shades, wind guards and drums").
- **PR #48** (`feat/2026-12-15-supplier-3d-qa-fixes`, OPEN): 23 bespoke `ChairDesign.model`s (lib/scene/chairs.ts), 111 bespoke `LampSpec.form`s (lib/scene/lamps.ts, lib/scene/sami-pendants.ts), `shadeKind`, the `tube` primitive, and its "Bridge Rule" checks (lib/scene/pieces.check.ts).

**Branch:**
- `feat/2026-12-15-part-shapes-5-shells`, worktree `../EventDesigner-shells` (node_modules is a junction to the main repo's — `rmdir` it before `git worktree remove`).
- Off master at f1bc573 (PR #48 merged 2026-12-15 — its bespoke models are on master). The PR targets master. Ravid merges.

---

## What exists — the census (2026-12-15, every parity row built on PR #48's branch)

355 of the 773 parity scenes build a shell part. "Wall" = each copy is one turned surface (a lathe, a cylinder, a sphere); "pieces" = a copy built of many primitives.

| Part | Built by | Rows | Wall | Pieces | How it is set today |
|---|---|---|---|---|---|
| lamp `shade` (`shade.outside` / `shade.inside`) | `lampBuild` `shadeAt` (lib/scene/lamps.ts); 83 bespoke `LampSpec.form`s | 167 Sami | 143 (61 bespoke, smocked / origami / faceted included) | 24 (22 bespoke: feather drum, wire cages, mirror sphere, antique mirror box) | the row's revolve split at the neck (`lampParts`) or `lampShadeOf(drawStyle)`; `LampSpec.sides` 4/6/8, `pleats`, `shadeKind`, `bands`, `ribs`, `scallop`, `trim`, `fringe`; trim and fringe are their own parts (`trim`, `fringe`) drawn ON the shade |
| chandelier `globes` | pendants (lib/scene/overhead.ts ~632–810); bespoke pendants (lib/scene/sami-pendants.ts) | 165 Sami | 68 (51 bespoke) | 97 (77 bespoke: rattan, bamboo, lotus, birdcage, tube forests, melted glass) | the row's revolve; `LampSpec` sides / pleats / trim / fringe / bands / ribs; a globe's trim tori and fringe are tagged `globes` |
| chandelier `armShades` | `armShadesOn` (overhead.ts 499–524) | 9 Sami (1 bespoke) | 9 | — | `ChandelierSpec.armShades`: none · cone (a 2-point lathe) · `"tube"` (frosted glass) |
| chandelier `drum` | drums style (overhead.ts ~940–980) | 4 Sami | 4 | — | a closed cloth cylinder, or a faceted lathe for `lamp.sides`; fringe and bands tagged `drum` |
| candlestick `guards` | `hurricane`, `tulipGlass` (lib/scene/items.ts 488–330) | 4 Decor, 2 Sami | 5 | 1 (a lantern's box panes) | `CandleSpec.guard` none · cylinder · tulip, `guardDiameterMm`, `guardHeightMm` (lib/catalog/candles.ts) |
| candlestick `shades` | `candleShadesOn` (items.ts 1107) | 2 Sami | 2 | — | `CandleSpec.shades` on/off; a cone lathe, also on instanced candles (key `:shaded`) |
| chair `skirt` | the recipe's `ribbon` from the seat's edge (lib/scene/chairs.ts 476–488); San Tropez's bespoke `scallopedSkirt` (`sheet`) | 2 Kiss (bespoke) | — | — | `ChairDesign.skirt` none · straight · scalloped; length min(200, seat height × 0.42); does NOT follow a Plan 4 cut seat |

Also tagged `guards` but NOT a wind guard: the הידורית's glass cup (items.ts 271), the floating candle's bowl and its water (285–286), a lantern's panes (1564, 1624–1625) — see W13.

Today the lamp opens no shape at all: `reshapeable(kind)` covers the candlestick, the chandelier and the chair (Plan 1 ruling P1 left the lamp's parts to a later plan).

---

## Questions for Ravid — answered 2026-12-15: "do your recommendation"

1a, 2a, 3a, 4 as listed, and 5: PR #48 was merged, so this branches off master.

1. **The fields that already shape a shell** (guard none/cylinder/tulip, candle shades on/off, arm shades none/cone/tube, the lamp's sides and pleats, the skirt straight/scalloped) — **W2**.
   - **1a (recommended)** They stay where they are and are the STARTING POINT: they decide whether the part exists and what it starts as; the צורה card reshapes it from there; "לפי הציור" goes back to them. Nothing a designer knows moves.
   - **1b** They move into the צורה card (a "ללא" tile for none) and leave the old panel.
2. **Shells built of pieces** — 121 Sami rows whose shade or globe is a rattan basket, a wire cage, feathers, slats or mirror tiles — **W5**.
   - **2a (recommended)** The pieces BEND to the new outline and size: a rattan globe reshaped to a bell is a rattan bell. Sides, pleats, wall and open/closed are offered only on a real wall (never offer what does nothing).
   - **2b** A reshaped pieced shell becomes a plain wall in its first material (the rattan is lost).
   - **2c** Pieced shells take sizes only, no shape.
3. **Sizes for shells** — **W12**.
   - **3a (recommended)** In this plan: height and ⌀ top → ⌀ bottom in ס״מ (S4's header), a globe its height and widest ⌀, a skirt its length. A wind guard keeps the ⌀ and height it already has in the candle panel (as candles do, S6).
   - **3b** Shapes only; sizes in a later plan.
4. **The galleries** — **W9**. Yes, or change:
   - אהיל / אהילונים / תוף: תוף · חרוט · פעמון · אימפריה · מרובע (sets 4 sides) · משלכם
   - מגן רוח: גליל · צבעוני · ארובה · פעמון הפוך · משלכם
   - גלובוסים: כדור · ביצה · פטרייה · פעמון · משלכם
   - חצאית: ישרה · מתרחבת · פעמון · משלכם
5. **The branch.** PR #48 is open, not merged.
   - **5a (recommended)** Stack on #48 (its bespoke models are what the bridge must keep), PR against #48's branch, retargeted to master after #48 merges.
   - **5b** Merge #48 first; this plan then branches off master.

---

## Plan-level decisions (beyond the spec)

Each is a call made for Ravid; he can overturn any.

- **W1. Scope: all seven shell parts. The lamp opens for its SHADE alone.**
  - `reshapeable(kind)` becomes per part: `reshapeable(kind, key)`. The lamp's base, stem, arm, bulb and finial stay closed until Plan 7 (spec §5 step 9).
  - **Cost if wrong:** a lamp's base shows no צורה yet; that is today.
- **W2. The old fields are the starting point (Q1a).** A shell's card shows only where the build has the part: no guard = no מגן רוח card. Each shell field ABSENT = as built (read off the build, W7) and shown grey "כפי שנבנה". The candle panel's guard ⌀/height, the lamp panel's sides and pleats keep working and keep being the starting point under a form.
- **W3. The pass order.** turned → size (turned) → rod → cut → **shell**. Shells that ride arms (armShades, guards, candle shades) are already where the rod pass put them; a skirt reads the seat the cut pass made (W14).
- **W4. A COPY.** The primitives of one shell key — plus its riders (W6) — whose plan bounds touch, in one list (loose, or one instanced request), are one copy; its AXIS is the centre of its plan bounds, its span z0..z1 its height. Eight arm shades are eight copies; a lamp with three heads has three shades. Copies of one part all take the part's form (DECIDE 3).
- **W5. The wall is rebuilt; everything else bends (Q2a).**
  - **The wall:** the copy's one turned surface on its axis — a lathe (faceted or not, `scaleY` kept), an upright cylinder or a sphere — whose height covers ≥ 80 % of the copy's. A `shade.inside` lathe is the wall's inner face. It is rebuilt as ONE lathe from the form (W8–W11), keeping its material, its `scaleY`, and — unless the form says otherwise — its segments, faceting and relief (a smocked shade stays smocked under a new outline).
  - **Bending:** every other primitive of the copy moves each of its points out from the axis by R_new(z) / R_old(z) at its own height: a lathe's and a sweep's profile points, a tube's and a sheet's points, a ribbon's path, a torus's radius; a sphere's, a blob's, a box's or a frond's CENTRE (its own size kept). A point outside z0..z1 (a fringe under the shade) takes the ratio at the nearer end. R_old is floored at 5 % of the copy's widest, and the ratio held to [0.2, 4].
  - **No wall** (a cage, a basket, a mirror box): the whole copy bends. The card offers only the outline and the sizes there (`shellFieldsOf`, W8).
  - **Cost if wrong (2b/2c):** the bend code (one function per primitive shape) goes; the pass replaces or refuses.
- **W6. Riders.** What is drawn ON a shell bends with it: the lamp shade's `trim` and `fringe` (bands, ribs, scallop piping and tassels included — PR #48 tags them so), whose plan bounds touch the shade copy. A chandelier globe's and a drum's trims are already tagged with them. Nothing else rides: a bulb inside stays; a finial over the shade is lifted by a size (W12), never bent.
- **W7. The outline as built.** R_old(z): the outer edge of the copy's primitives at each height — `radiusAt` of lib/scene/part-forms.ts extended to every shape a shell is built of (tube, sweep, ribbon, sheet by their points; blob, box, frond by their bounds) — read at every height one of them turns at, simplified as `stackOutline` does (≤ 48 points). Stored as fractions: r of the copy's widest, z 0..1. Part mode starts from it; "משלכם" with no tile picked starts from it.
- **W8. The fields, per part** (`shellFieldsOf(kind, key, style)`, the one table the card, `cleanForms` and `check:part-fields` read):

  | Part | outline | sides | pleats | top / bottom | wall | sizes |
  |---|---|---|---|---|---|---|
  | lamp `shade`, chandelier `armShades` and `drum`, candlestick `shades` | ✓ | ✓ | ✓ | ✓ | ✓ | height · ⌀ top · ⌀ bottom |
  | chandelier `globes` | ✓ | ✓ | ✓ | ✓ | ✓ | height · ⌀ (widest) |
  | candlestick `guards` | ✓ | ✓ | ✓ | ✓ | ✓ | CandleSpec's guard ⌀ and height (S6) |
  | chair `skirt` | ✓ (its flare) | — (it follows the seat) | ✓ | — | — | length |

  A copy with no wall (W5) offers the outline and the sizes only. `cleanForms` keeps only a part's fields — a `sides` on a skirt is dropped.
- **W9. The galleries (Q4).** Unit side outlines, bottom to top, r 1 = the widest as built:
  - **SHADE** (lamp shade, armShades, candle shades, drum): תוף `[1,0][1,1]` · חרוט `[1,0][0.6,1]` · פעמון `[1,0][0.9,0.1][0.62,0.5][0.52,1]` · אימפריה `[1,0][0.74,0.35][0.55,0.7][0.45,1]` · מרובע (the cone, and `sides: 4`) · משלכם.
  - **GUARD:** גליל `[1,0][1,1]` · צבעוני (today's tulip, as fractions) · ארובה `[0.7,0][1,0.35][0.75,0.8][0.8,1]` · פעמון הפוך `[0.55,0][0.8,0.4][1,1]` · משלכם.
  - **GLOBE:** כדור · ביצה · פטרייה · פעמון · משלכם (closed top as built; a globe's open bottom is its own field).
  - **SKIRT:** ישרה `[1,0][1,1]` · מתרחבת `[1.2,0][1,1]` · פעמון `[1.25,0][1.05,0.4][1,1]` · משלכם.
  - A tile is a profile (and, for מרובע, sides); picking it writes `preset`; a drawn outline writes `profile` and wins.
- **W10. Sides and pleats.**
  - **Sides:** `0` round (48 segments, unfaceted) · `4` · `6` · `8` (faceted, `phiStartDeg` 180/n, the circumradius the outline's — as `LampSpec.sides` does today, polyR = 1/cos(π/n)).
  - **Pleats:** `none` · `fine` · `wide`, as a lathe relief (no new geometry): `fine` = today's pleated shade (fluted, count 2πr/22 held to 28..90, depth min(9, max(3.5, r·0.032))); `wide` = deep folds you see in the outline (fluted, count 2πr/90 held to 8..24, depth r·0.07 held to 6..25 mm). A row with `LampSpec.pleats` reads as `fine`. On a skirt: `none` = straight, `fine` = today's scalloped (pleat 70, amplitude 9), `wide` = box folds (pleat 120, amplitude 18).
- **W11. Wall and ends.**
  - **Wall (מ״מ, whole, 1..20):** typed = a real wall — the lathe's profile runs up the outline and back down it offset inward by the wall. Absent = as built: a glass guard its 2.2 mm, a cloth shade one two-sided surface. The lamp's inside finish is the wall's inner face.
  - **Top / bottom:** open or closed; closed = the profile meets the axis there (a disc of the wall's own material — a diffuser). Absent = as built (a lathe that starts or ends at r 0 is closed; a cylinder and a sphere are closed). Lights (emitters) never move.
- **W12. Sizes (Q3a).** `PartSize` gains `topDiameterMm` and `bottomDiameterMm` for shells (a globe keeps `diameterMm`, the widest; a skirt `heightMm` alone, its length). Read off the FIRST copy as it stands after the form (as Plan 3). Applied in the shell pass as the same bend: the radius ratio runs linearly from the bottom's to the top's; the height ratio about the copy's ANCHOR — a standing shell (a lamp shade, a guard, a candle shade, an arm shade) keeps its bottom, a hanging one (globes, a drum) its top, a skirt its top (the seat). What stands on a standing shell's axis above its old top (a lamp's finial) is lifted by the change; the item grows to fit (lib/catalog/part-fit.ts). A candlestick's guards are sized by CandleSpec (`sizedByCandleSpec`, as its candles).
- **W13. Not every glass is a wind guard.** The הידורית's cup, the floating candle's bowl and water, and a lantern's panes stay tagged `guards` (their finish does not change) but carry a new NON-VISUAL `Part.vessel: true` (in `NON_VISUAL_PART_KEYS`, so parity holds); the pass leaves them, and a row whose only guards are vessels offers no shell card.
- **W14. A skirt follows its seat.** The skirt's top runs along the seat's edge as the build has it — the cut seat's outline when the seat has a cut form (this closes a Plan 4 gap: a cut seat left its skirt on the old rectangle). A reshaped skirt is rebuilt as a `sheet` (a ribbon cannot flare): rows of the seat-edge path at each height of the outline, scaled out by r, with the pleat wave. San Tropez's scalloped `sheet` bends (its lobes kept) unless `pleats` is set.
- **W15. Keys.** A request the pass changed takes `${key}:w:${hash}` of the forms and sizes it used; two placements of one row share, two rows that differ by a shell never do.
- **W16. Bespoke rows (the Bridge Rule).** No per-model code: the pass reads what is tagged. Absent forms/sizes = byte-identical (parity). With a form, every supplier row with a shell part builds, changes, stays finite and inside 4× its old bounds (Task 5's sweep over all 355 rows).
- **W17. The plan symbol** stays; a typed ⌀ changes the footprint through part-fit (DECIDE 6).
- **W18. The build sheet** says each shell in words: "אהיל · פעמון · משושה · קפלים דקים · דופן 3 מ״מ · סגור למטה", and its sizes "⌀ 22 → 40 · גובה 30 ס״מ" (the pair in a bidi isolate).
- **W19. Units.** Heights whole ס״מ; a ⌀ one decimal of ס״מ (stored mm, as Plan 3); a wall whole מ״מ.

## Global constraints

- **Absent = to the digit.** `npm run check:item-parity` stays `773 scenes, 0 failed, 0 moved` after every task, WITHOUT rewriting the baseline. No shell form and no shell size = `withForms` returns the SAME object.
- `npm run typecheck`, `npm run lint`, `npm run checks` green after every task.
- **Boundaries and costs:** pure `lib/scene/` (no three, React or price); three only in `components/scene/` (`check:scene-boundary`); the new catalog files join `CLIENT_FACING` (`check:costs`).
- **Non-visual fields:** `vessel` joins `NON_VISUAL_PART_KEYS` (lib/scene/parity.ts).
- New self-checks are sibling `*.check.ts` files with their own `check:*` script (`check:check-files`).
- **Copy and layout:** Hebrew, RTL logical properties, arrow keys flip under RTL, no guessed gender; "Do not offer what does nothing" (`check:part-fields`).
- **One `useHistory`:** a pick or a typed field is ONE step; a drag amends while live and commits on release; a no-op adds no step.
- **Rule-file budget:** `.claude/rules/catalog-shapes-and-editor.md` is at 11985 of 12000 bytes and `scene-3d.md` at 11337 — the shell entries go to `scene-part-shapes.md` (room) and the long form to `docs/decisions/`; the editor rule is condensed to make room for its line.

## Review focus

1. **The bend never tears.** Over all 355 rows × every shell part × every tile and a size: finite, non-degenerate, every bent point within 4× the copy's old widest, no primitive left at a stale radius (a trim ring floating off a reshaped shade). Task 5.
2. **The wall's faces.** A lamp with an inside finish: the inside lathe is the wall's inner face at every height, never outside the outer one; a typed wall on a glass guard keeps its open top and floor.
3. **Riders and anchors.** A reshaped arm shade stays on its candle after the arms are reshaped and sized (Plans 2, 3); a taller lamp shade lifts its finial; a taller globe hangs from the same point.
4. **Hostile payloads.** Shell fields on a turned / rod / cut part, `sides: 5`, `wallMm: NaN / 0 / 10⁹`, a profile of 1 or 10⁶ points, `topDiameterMm` on a skirt — cleaned on save and on read.
5. **Vessels.** A הידורית, a floating candle and a lantern with a guards form: unchanged.

---

## File map

| File | Responsibility |
|---|---|
| `lib/catalog/part-forms.ts` | `PartForm` shell fields (`sides`, `pleats`, `topOpen`, `bottomOpen`, `wallMm`); `ShellPreset`, `shellGallery`; `shellFieldsOf`; `cleanForms` for shell keys; `reshapeable(kind, key)`; `formWords` for shell. |
| `lib/catalog/part-sizes.ts` | `PartSize.topDiameterMm`, `bottomDiameterMm`; `sizeFieldsOf` for shells; `sizedByCandleSpec` gains a candlestick's guards. |
| `lib/scene/shell-copies.ts` (new) | `shellCopies`, `copyOutline` (W4, W7), `bentPart` (W5), the wall's pick. |
| `lib/scene/shell-wall.ts` (new) | `wallLathe` — the outline, sides, pleats, wall and ends as ONE lathe (W10, W11). |
| `lib/scene/shell-forms.ts` (new), `lib/scene/part-forms.ts` | `shellPass` (forms + sizes, riders, the skirt); `withForms` runs it fifth (`:w:`). |
| `lib/scene/items.ts`, `lib/scene/parity.ts`, `lib/scene/types.ts` | `Part.vessel` on the הידורית's cup, the floating bowl and water, a lantern's panes. |
| `lib/scene/pieces.ts`, `app/(app)/catalog/editor/scene-view.tsx` | `shellParts(scene)`: the shell parts the build has, each with its copies, whether it has a wall, its envelope and outline as built. |
| `app/(app)/catalog/editor/shell-form-card.tsx`, `shell-form-view.tsx` (new) | S4's panel and part mode (side outline + top view). |
| `app/(app)/catalog/editor/size-fields.tsx`, `appearance-modal.tsx`, `lib/catalog/editor-tree.ts` | The sizes group's shell fields; mounting the card and part mode; the tree's summaries. |
| `lib/build-sheet/derive.ts`, `app/(app)/catalog/build-sheet/sheets.tsx` | Shell words and sizes. |

---

### Task 0: The worktree and the baseline

- [x] **Step 1:** The worktree exists on master f1bc573 (PR #48 merged); `npm run check:item-parity` = `773 scenes, 0 failed, 0 moved`.
- [ ] **Step 2:** Commit this plan — `docs(plan): part shapes Plan 5 — shell parts`.

### Task 1: The shell model — fields, galleries, sizes; cleaned

**Files:** Modify `lib/catalog/part-forms.ts` (+ check), `lib/catalog/part-sizes.ts` (+ check), `lib/suppliers/cost-boundary.ts` if a file is added.

**Interfaces — Produces:**
```ts
export type ShellSides = 0 | 4 | 6 | 8;
export type ShellPleats = "none" | "fine" | "wide";
// PartForm gains (shell keys only):
sides?: ShellSides; pleats?: ShellPleats; topOpen?: boolean; bottomOpen?: boolean; wallMm?: number;
export interface ShellPreset { key: string; label: string; points: RevolvePoint[]; sides?: ShellSides }
export type ShellField = "outline" | "sides" | "pleats" | "ends" | "wall";
export function shellGallery(kind: SymbolKind | undefined, key: PartKey): readonly ShellPreset[];
export function shellFieldsOf(kind: SymbolKind | undefined, key: PartKey, style?: string): ShellField[];
export function shellProfileOf(kind, key, form): RevolvePoint[] | null; // profile, else the tile's
export function reshapeable(kind: SymbolKind | undefined, key?: PartKey): boolean; // lamp: shade only
export const SHELL_WALL_MM: readonly [number, number]; // [1, 20]
// PartSize gains topDiameterMm?, bottomDiameterMm?
```

- [ ] **Step 1: The checks first.** `check:part-forms`: every shell key of the seven keeps exactly its W8 fields; a shell field on a turned/rod/cut key is dropped; `sides: 5` dropped; `wallMm` held to [1, 20] whole; a tile with `sides` reads back; `formWords` reads W18's examples; `reshapeable("lamp", "shade")` true, `reshapeable("lamp", "base")` false. `check:part-sizes`: a shade keeps height + ⌀ top + ⌀ bottom, a globe height + ⌀, a skirt height alone, a candlestick's guards nothing.
- [ ] **Step 2:** Write it. Run `npm run check:part-forms && npm run check:part-sizes && npm run check:part-registry && npm run typecheck` — PASS. Commit — `feat(catalog): the shell form — outline, sides, pleats, ends, wall; shell sizes`.

### Task 2: Copies, the outline as built, and the bend

**Files:** Create `lib/scene/shell-copies.ts`, `lib/scene/shell-copies.check.ts` (`check:scene-shell-copies`).

**Interfaces — Produces:**
```ts
export interface ShellCopy { piece: PartKey; x: number; y: number; z0: number; z1: number; r: number; indices: number[]; wall: number | null; inner: number | null }
export function shellCopies(parts: readonly Part[], key: PartKey, riders: readonly PartKey[], slots?: readonly PartKey[]): ShellCopy[];
export function copyOutline(parts: readonly Part[], c: ShellCopy): RevolvePoint[]; // fractions, ≤ 48 points
export function bentPart(p: Part, axis: { x: number; y: number }, ratioAt: (z: number) => number, zMap: (z: number) => number): Part;
```

- [ ] **Step 1: The check first.** Hand-made scenes: eight cone shades on eight arms = eight copies; a lamp shade + its two trim tori + fringe = one copy, wall = the lathe; a cage of 16 tubes + 2 tori = one copy, wall null; a feather drum = lathe wall + 70 bent blobs. `copyOutline` of a cone reads its two points; of a cage reads the cage's curve. `bentPart` for every shape: a ratio of 1 and zMap identity return the SAME object; a ratio of 2 doubles a tube's radial distances, a torus's `r`, a blob's centre distance, never its own size.
- [ ] **Step 2:** Write it. Run `npm run check:scene-shell-copies` — PASS. Commit — `feat(scene): a shell part's copies, its outline as built, and the bend`.

### Task 3: The wall

**Files:** Create `lib/scene/shell-wall.ts`, `lib/scene/shell-wall.check.ts` (`check:scene-shell-wall`).

**Interfaces — Produces:**
```ts
export interface WallSpec { outline: RevolvePoint[] /* mm, about the axis */; sides?: ShellSides; pleats?: ShellPleats; wallMm?: number; topOpen: boolean; bottomOpen: boolean }
export function wallLathe(spec: WallSpec, asBuilt: Extract<Part, { shape: "lathe" }>): Extract<Part, { shape: "lathe" }>;
```

- [ ] **Step 1: The check first.** Each of W10–W11: sides set segments, faceting and phiStart; `fine` / `wide` set W10's relief; a typed wall closes the profile with the inner offset; closed ends meet the axis; a smocked as-built relief survives when `pleats` is absent; `scaleY` kept.
- [ ] **Step 2:** Write it. Run `npm run check:scene-shell-wall && npm run check:scene-geometry` — PASS (no change to components/scene). Commit — `feat(scene): a shell's wall as one lathe — sides, pleats, wall, open or closed ends`.

### Task 4: The shell pass

**Files:** Create `lib/scene/shell-forms.ts`, `lib/scene/shell-forms.check.ts` (`check:scene-shell-forms`). Modify `lib/scene/part-forms.ts` (`withForms`), `lib/scene/items.ts` + `lib/scene/types.ts` + `lib/scene/parity.ts` (`vessel`), `lib/scene/chairs.ts` (the skirt's seat edge, if the pass cannot read it), `package.json`.

**Interfaces — Produces:**
```ts
export function shellPass(b: ItemBuild, kind: SymbolKind, forms: Record<PartKey, PartForm> | undefined, sizes: ReadonlyMap<PartKey, PartSize> | undefined): ItemBuild; // same object when nothing applies
```

- [ ] **Step 1: The check first.** Built through `itemBody` on the recipes and real rows:
  - **Lamp:** a bell + 6 sides + fine pleats on a linen shade: one faceted relief lathe per head, inside face inside, trim tori on the new rim, fringe under the new bottom; a typed height 30 / ⌀ 22 → 40 lands on those numbers ±0.5 mm and lifts the finial.
  - **Chandelier:** arm shades reshaped and sized after the arms are reshaped (Plan 2) and sized (Plan 3) still sit on their candles; globes sized keep their hang point; a drum with a closed bottom.
  - **Candlestick:** a tulip guard to ארובה keeps its 2.2 mm wall and floor; the הידורית, floating and lantern rows with a guards form: SAME object; instanced candle shades take `:w:`.
  - **Chair:** a straight skirt to מתרחבת becomes one sheet from the seat edge; on a cut round seat it follows the round; San Tropez's scallops bend.
  - **No form, no size:** the same object; parity `0 moved`.
- [ ] **Step 2:** Write it; `withForms` runs `shellPass` after `cutPass`, reading shell sizes itself (the turned size pass keeps its own keys).
- [ ] **Step 3:** Run `npm run check:scene-shell-forms && npm run check:scene-part-forms && npm run check:scene-part-sizes && npm run check:scene-cut-forms && npm run check:items && npm run check:item-parity` — PASS, `0 moved`. Commit — `feat(scene): the shell pass — a shell's wall rebuilt, its pieces bent, its size`.

### Task 5: The Bridge Rule over every supplier row

**Files:** Create `lib/scene/shell-rows.check.ts` (`check:scene-shell-rows`). Modify `lib/scene/pieces.check.ts`, `scripts/part-fields.check.ts`.

- [ ] **Step 1:** Over all parity rows with a shell part (355), for each shell part, each tile, a drawn outline, and a size: the build changes, stays finite, every point within 4× the copy's old widest, nothing of the part left at its old radius. Named rows, each with a shot-ready assertion: sami/16914 (plain shade), sami/16924 (faceted), sami/16916 (smocked), sami/15766 (feather drum), sami/34976 (wire cage), sami/15628 (Moroccan), sami/42701 (melted glass), sami/34920 (bespoke arm shades), sami/15598 (arm shades), sami/15785 (drum), sami/15772 (globe), decor/CLT149L (9 guards on curved tube arms), kiss/saint-tropez (skirt). `check:part-fields`: the shell fields a part is offered are the ones the pass reads.
- [ ] **Step 2:** Run `npm run check:scene-shell-rows && npm run check:scene-pieces && npm run check:part-fields` — PASS. Commit — `test(scene): every supplier row's shells reshape and size cleanly`.

### Task 6: What the editor reads of the build

**Files:** Modify `lib/scene/pieces.ts`, `app/(app)/catalog/editor/scene-view.tsx` (+ `pieces.check.ts`).

**Interfaces — Produces:**
```ts
export interface ShellView { copies: number; wall: boolean; z0: number; z1: number; x: number; y: number; r: number; topR: number; bottomR: number; outline: RevolvePoint[]; sides: ShellSides; pleats: ShellPleats; topOpen: boolean; bottomOpen: boolean }
export function shellParts(scene: Scene): Map<PartKey, ShellView>; // the as-built values the card shows grey
```

- [ ] Write it with its check (a lamp shade's view on sami/16924 reads 6 sides; the cage reads wall false). Commit — `feat(scene): the shell parts a build has, as the editor reads them`.

### Task 7: The shell card and part mode (board S4)

**Files:** Create `app/(app)/catalog/editor/shell-form-card.tsx`, `shell-form-view.tsx`. Modify `appearance-modal.tsx`, `size-fields.tsx`, `part-form-view.tsx` (`PartModeBanner` kind gains `"shell"`), `lib/catalog/editor-tree.ts` (+ check).

**The card** (S4's panel, under "צורה"): the gallery tiles ("לפי הציור" first, "משלכם" last and dashed); צדדים עגול · 4 · 6 · 8; קפלים ללא · דקים · רחבים; למעלה פתוח · סגור; למטה פתוח · סגור; עובי הדופן (מ״מ); "עריכת הצורה". Values as built in grey until set (W2); only the fields `shellFieldsOf` and the copy's wall allow.

**Part mode:** the half outline dragged in חזית about the axis, its mirrored ghost, the pleat lines and the measures "גובה 30 ס״מ", "⌀ 40 ס״מ"; above it the top view "מלמעלה · 6 צדדים"; neighbours faint; "חזרה לפריט". The skirt's part mode shows its flare from the side and the seat's edge from above.

**Sizes:** the מידות group shows גובה · ⌀ למעלה · ⌀ למטה (globes: גובה · ⌀; skirt: אורך) in ס״מ.

- [ ] **Step 1:** Write it. Run `npm run typecheck && npm run lint && npm run check:part-fields && npm run check:editor-tree` — PASS.
- [ ] **Step 2: Headless** (the `headless-browser-check` skill), on unsaved drafts — nothing saved: S4's hexagonal pleated linen lampshade; a Sami feather drum reshaped to a bell; a chandelier's arm shades to a tube; a candlestick's tulip guard to ארובה; San Tropez's skirt flared. Undo/redo through each. Screenshots to `docs/qa/2026-12-15-part-shapes-5/`. Commit — `feat(editor): a shell's shape — gallery, sides, pleats, ends, wall and part mode (board S4)`.

### Task 8: The build sheet

**Files:** Modify `lib/build-sheet/derive.ts`, `app/(app)/catalog/build-sheet/sheets.tsx`, `lib/build-sheet/build-sheet.check.ts`, `lib/build-sheet/solids.ts` if the sheet's drawings need the bent parts.

- [ ] Check first: a reshaped lamp shade reads W18's words and sizes; no price words. Write; run `npm run check:build-sheet && npm run check:costs` — PASS. Headless: the build sheet dialog for the S4 draft. Commit — `feat(build-sheet): shells in words and sizes`.

### Task 9: Record the round and ship

- [ ] **Step 1: The rules.** `.claude/rules/scene-part-shapes.md`: the shell pass (W3–W7, W11, W13, W15) in short; `catalog-shapes-and-editor.md`: one line (condensed to stay ≤ 12000 bytes); the long form, W1–W19 and every build ruling, in `docs/decisions/scene-part-shapes.md` and `docs/decisions/catalog-shapes-and-editor.md`.
- [ ] **Step 2:** Spec 2026-12-08 §5 step 5 reads "**Built in Plan 5 (PR #N)**"; this plan gains "Built — and what Plan 5 hands on".
- [ ] **Step 3: Ship.** `npm run typecheck && npm run lint && npm run checks && npm run check:item-parity` — PASS. Push; open the PR against master (the `shipping-a-round` skill), "Ravid merges".

## Built — and what Plan 5 hands on

Built as planned (Tasks 0–9), on one branch off master after PR #48. The long form is
docs/decisions/catalog-shapes-and-editor.md under **SHELLS — a shell part takes an outline, sides, pleats,
ends and a wall** and docs/decisions/scene-part-shapes.md under **The shell pass — a thin wall turned about
an axis**. `check:item-parity` stayed 0 moved through every task, the baseline never rewritten;
`check:scene-shell-rows` builds every parity row's every shell part with every tile, a drawn outline and a
size (353 parts, 4050 builds). Headless shots of each editor flow and of the build sheet, all on unsaved
drafts: `docs/qa/2026-12-15-part-shapes-5/`.

**Where the build differs from the plan as written**
- **Sides and pleats are alternatives** (against board S4's pleated hexagon and W18's example words): a
  pleat is a relief on a round lathe and the viewer cannot facet one; the lamp builder already let sides win.
  Choosing one clears the other.
- **Copies by the recipe's word** (Task 5): touch alone split a beaded shade into 161 copies, so builders set
  `Part.copy`, and a wall must be ≥ half the copy's plan half-width. W13's `Part.vessel` is `Part.notShell`
  (it covers a pendant's tassels too).
- **A box is a wall** (`asLathe`: a 4-sided faceted lathe) — box globes, a street-lamp head and a cube shade
  ignored an outline. A faceted ⌀ is across its corners.
- **The bend keeps what stands out past the rim** (`r0`: it moves by r0·(k − 1)), and a leaning torus becomes
  a tube — a collar over a narrow neck was flung out.
- **The ends rule** (`endRadii`): the radius at the end unless it turns in under half the widest within 10 %.
  The census's "16924 reads 6 sides" was wrong: it is a 4-sided trapezoid.
- **`Part.shellR`** — the unit a redrawn shell is measured against in part mode — and **`ShellView.offered`**
  (a copy of pieces offers its outline alone) were added to make the editor honest.
- **The build sheet** names a slotted face by its part ("אהיל", not "חלק מחרטה" — pre-existing) and keeps its
  millimetre figures where W18 wrote ס״מ.

**Hands on**
- Two looks to judge with Ravid: the drums style's tier hoops (the `קומות` part) stay at the old radius when
  the drum is reshaped; a SELECTED two-sided skirt ribbon shows a speckled pick highlight (as built too).
- Nothing was saved in a browser test: the build sheet dialog needs a saved row, so it was seen rendered from
  `BuildSheetPages`. A saved-row pass on Ravid's Kiss-Ot / Decor Line / Sami copies is the next QA step.

## Not in this plan

- A lamp's base, stem and arm; the vase (Plan 7). A tier's own shell (Plan 6). Lantern panes and roofs (spec §7: a fifth kind if the four cannot make them). A shell from the library (Plan 7).

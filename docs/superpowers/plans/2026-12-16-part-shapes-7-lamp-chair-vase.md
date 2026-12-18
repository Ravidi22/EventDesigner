# Part shapes — Plan 7: the remaining parts of the lamp, the chair and the vase

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Commit after every task. A task is done only when its checks are green.

**Goal:** every part of the five products takes the tools Plans 1–6 built. This plan covers the three products that still keep their picture:
- **מנורה (lamp):** a new part, גבעול (`stem`), split out of `base`. The base, stem, finial and bulb take a turned shape and a size. The arm takes a line, a section, a thickness, a reach and a rise, and the head at its end moves with it.
- **כיסא (chair):** the legs take a line, a section, a thickness and a splay. Their height raises or lowers the whole chair over feet that stay on the floor. The seat, back, back fill, cushion and skirt keep working with them, on a chair alone and on chairs round a table, in rows or on a banquette.
- **כד (vase):** a new part, רגל (`foot`), split out of `body`. The body and foot take a turned shape, and the foot takes a size. The hollow walls, the open lip and the glass relief (zones included) stay as they are. The handles take a line.

Every row that stores nothing new looks exactly as today: PR #48's bespoke models, the 81 Sami lamp forms and the 26 Kiss-Ot chair models included.

**Architecture:**
- **What a pass can do stays a pass; what only the recipe knows is laid by the recipe.** This follows Plan 4's C1 and Plan 6's L1.
  - **Lamp:** every part goes through the existing passes. The turned pass handles base, stem, finial and bulb; the size pass handles the spine; the rod pass handles the arm.
  - **Chair legs:** the rod pass gives them their shape. Their height is the recipe's own seat height (G9): every part of a chair is laid from `seatZ`.
  - **Vase body, foot and rim:** the recipe lays them (G13). Only `vaseBody` knows the wall, the floor, the lip and the open bottom, and the glass relief is pressed afterwards by `withGlass`. The handles go through the rod pass.
- **A new part split out of one lathe is split ON DEMAND (G1).** The stem shares a lathe with the foot on 160 of 170 lamp rows, and the foot shares one with the body on all 78 vases. Splitting that lathe always would move the parity hashes and put a shading seam on rows nobody touched. So the recipe splits it only where the row asks something of the new part, and always in the editor's own view.
- **Absent = the SAME build.** That means no `forms` / `sizes` on a new key, no finish on `stem` / `foot`, no runs read. `check:item-parity` stays `773 scenes, 0 failed, 0 moved` after every task, WITHOUT rewriting the baseline.

**Tech Stack:** TypeScript, Next.js 16.5 (React 19, React Compiler), three.js via @react-three only in `components/scene/`, `tsx` self-checks.

**Spec:** [docs/superpowers/specs/2026-12-08-part-shapes-design.md](../specs/2026-12-08-part-shapes-design.md)
- §1: the four kinds. The parts table puts "a lamp's base and stem; a vase's body, rim and foot" under turned and "arms (… lamp); chair frame and legs; handles" under rod.
- §2: the registry grows by מנורה → גבעול (today in `base`) and כד → רגל (today in `body`), and "a finish stored on `frame` is inherited by its new children (`parentOf`), so no row changes its look".
- §5, step 9: "Lamp, then chair, then vase — their remaining parts through steps 2–6's tools."
- **Board S6:** the parts map.
- **DECIDEs:** 7 (the order), 8 (S6's lists), 9 (kinds derived), 10 (absent = to the digit), 14 (what sits at a rod's end moves with it, derived), 15 (forms per row).

**What this builds on:**
- [Plan 1](2026-12-08-part-shapes-1-turned.md): turned stacks, the gallery, part mode.
- [Plan 2](2026-12-10-part-shapes-2-rods.md): runs, riders and ties (R10, R11, R17, R18).
- [Plan 3](2026-12-11-part-shapes-3-sizes.md): the spine, `liftAt`, rod turns, part-fit (R3–R9, R12, R19).
- [Plan 4](2026-12-11-part-shapes-4-cut.md): the cut pass on a chair's seat and back, `cutRequest` (T5-b).
- [Plan 5](2026-12-15-part-shapes-5-shells.md): the skirt follows its seat (W3, W8).
- [Plan 6](2026-12-16-part-shapes-6-arrange.md): levels, "+ חלק", the starting point. Its 6b deferred "a lamp's finial and arm and a vase's handles" to this plan.
- **PR #48** (merged): `LampSpec.form`, `ChairDesign.model`, Decor Line vessels, the Bridge Rule.

**Numbering:** earlier plans called the forms library "Plan 7" (Plan 4's C8, Plan 6's S5b, "מהספרייה שלכם"). Ravid named THIS round Plan 7, so the library (spec step 8) becomes Plan 8. The older plans keep their words as history. Spec §5 is updated at the end (Task 17).

**Branch:**
- `feat/2026-12-16-part-shapes-7-lamp-chair-vase`, worktree `.claude/worktrees/part-shapes-7`, off `feat/2026-12-16-part-shapes-6b-add-and-start` at 01be62e (Q1).
- **PRs #60 (6a) and #62 (6b) are OPEN.** This plan touches the same registry, `part-forms.ts`, `added-parts.ts` / `start-point.ts` (6b counts forms and sizes as "shaped by hand") and the editor. So it stacks on 6b and is retargeted after #60 and #62 merge.
- Ravid merges.

---

## What exists — the census (2026-12-16, the 773 parity scenes on 6b's tip)

`check:item-parity` on this branch: **773 scenes, 0 failed, 0 moved** (20 s).

### Lamps — 170 rows: 89 parametric, 81 bespoke `LampSpec.form`

| | Parametric | Bespoke |
|---|---|---|
| traced profile (`appearance.revolve` → `lampParts`) | **89 / 89** | 71 |
| base: one turned stack on the item's axis | 69 (22 a lathe, 43 lathe + cylinder, 4 cylinder) | 22 |
| base broken by a box or tube on the axis (plinths, claws, handles) | 20 | 59 |
| a finial built | 89 — ONE sphere, which `turnedStacks` refuses (a lone ball) | 21 (16 already stacks) |
| a bulb built as a turned lathe (bare or open shade) | 2 | 16 (the rest are emissive: lights, never stacks) |
| arms built | 0 | 35 |
| `Part.run` set | 0 | 0 |

How the recipe builds them (lib/scene/lamps.ts):
- **The foot and stem of a traced profile are ONE lathe.** `lampParts` (lib/catalog/body-profiles.ts 86–98) splits the profile only at the neck, into base and shade. The default silhouette is a foot from z 0 to 0.1, then r 0.07 up to the shade. Paths that build a stem as its OWN primitive:
  - the no-profile foot lathe + stem cylinder (672–673; 10 bespoke rows have no profile);
  - `spec.neck` (2490–2495);
  - the side arm's stem (2456);
  - `stack > 1`'s rod through the shades (2534);
  - the bespoke forms with a clean foot and column on one axis: double-empire, shepherd-twin, standing-chandelier, stacked-discs, double-drum, feather-drum, crystal-drum-lamp, oval-cylinder, vianna-totem, glass-rods-base, garden-bollard.
  - stacked-discs (1160) and ebony-block (1225) tag their upright neck `arm`.
- **Arms:**
  - Parametric paths:
    - wall, one head: one rod (2425);
    - wall, several heads: an `sScrollTube` per head (2420);
    - arc: 12 rod segments + a drop cylinder (2448–2451), ONE arm;
    - side: one rod (2458);
    - tree: a rod per head (2528).
  - Bespoke: about 20 forms (antler branches of 5 tubes, sScroll arms, crossbars with drops, J-tubes, a frame of 12 boxes).
  - What is built at an arm's end — shade faces, trims, fringe, bulb, finial, a lantern or a globe — is matched by nothing today. A fringe's or trim's primitives stand OFF the head's axis, so the rod pass's rider rule (`RIDE_MM` 1 on the plan) could not find them.
  - Emitters carry no piece.
- **`armOverride`** (lampBody 432–439): a bespoke row's own `arm` finish re-dresses every `arm`-tagged primitive, because the bespoke cases hard-code their metals.
- **`sami-pendants.ts` builds chandeliers, not lamps.** Its only caller is `chandelierPicture`, so nothing in it changes here.

### Chairs — 26 rows, ALL bespoke `ChairDesign.model` (12 styles)

- **No parity row uses a parametric style.** Those styles are what a new draft and the chairs round a table (`SeatChair`, `dining` by default) build.
- **Legs (lib/scene/chairs.ts):**
  - Parametric: 4 upright `box` legs (`legs()`, 212–221); with `legs: "cross"`, rod cylinders.
  - Models: tubes, mostly, but they run both ways — top→floor (art-deco front, australian, bentwood family, romeo) or floor→top.
  - Two models turn their front legs as a `lathe` (napoleon 1301, madonna 2229).
  - versailles builds `timberBeam` boxes with `rotDeg` + `tiltDeg` (2555–2567).
  - Several put glides, ferrules or ball feet under the legs, tagged `frame` or `legs` (bistro-paris, viking, vegas, belmond, romeo, saint-tropez).
- **`endsOf` (lib/scene/rod-forms.ts 75–95) cannot read these yet:**
  - a box is read as a HORIZONTAL segment along its `w`, ignoring `h` and `tiltDeg`;
  - a lathe or a sphere is read as a single point.
- **Rear legs that are one piece with the back post** (`frame`):
  - parametric chiavari (244), crossback (262), folding (302), every `posts()` style (223–225) and wishbone (444);
  - the australian model, whose rear legs are the two ends of ONE hoop tube (1536–1554).
  - viking's rear leg is `legs` from the floor to the ARM (737 mm).
- **The frame** is whatever is left untagged (`tagRest`). It holds toruses, spheres, lathes, moulded bands, a panel and extrudes, as well as rods. Stretchers and rungs are frame.
- **The seat height:**
  - Every part is laid from `seatZ` = `chair.seatMm` ?? min(450, h · 0.5) (158); nothing has a leg length of its own.
  - `chair.seatMm` is edited as "גובה המושב (ס״מ)" (chair-fields.tsx 54–56) and is in the request key (`chairDesignKey`).
  - **Probe (all 26 rows):** `seatMm` = seat top + 150 and `heightMm` + 150 → the feet unmoved; the seat, the back and the item's top all +150 (vegas and romeo +98 / +108, measured against their cushion top).
- **Placed chairs:**
  - The chairs round a table (tables.ts 373), in rows (build.ts 160) and on a banquette (stage.ts 212) are ONE request each, and get `cutRequest` ONLY (cut-forms.ts 484–489). They get no rod, size or shell pass.
  - So a reshaped leg would not reach them. And the Plan 5 skirt does not follow a cut seat there today: a gap this plan closes.
  - A chair on its own goes through `withForms` (items.ts 714).

### Vases — 78 rows, all Decor Line `vessel()` rows; none bespoke

- **Every row has a traced profile**, so `vaseBody` (lib/scene/items.ts 1993–2044) takes the profile branch. It builds:
  - `body.outside`: the outer line, a closed bottom point and one inward lip point;
  - `body.inside`: `vesselInside` (2070–2133), the outer line walked down a wall in from it to a floor, or open to the bottom.
  - The wall, the floor (`floorZ`, else a found stem pinch) and the open bottom come from the glass spec. They are NOT stored on the lathes.
  - Styles: vase 8, trumpet 27, cylinder 27, pedestal 10, urn 6 (the style is not read under a profile).
- **A foot:**
  - 44 rows have the inner floor at ≥ 0.14 of the height: a solid stem or foot under the bowl, up to 0.72.
  - 34 are flat-bottomed (floor at the default ≈ 0.08).
  - No primitive is tagged `foot` today.
- **Relief:**
  - `withGlass` presses it AFTER `withForms` (items.ts 714 → 723) on 47 rows, 46 of them in a zone (`zMin` / `zMax`).
  - Zones are FRACTIONS of each lathe's own height (scene-geometry.ts 458–480), so the inside's zone is measured from its floor.
  - 1 row has a rim band (`rimBand`, a torus `withGlass` adds and tags `rim`); 1 row is oval (`scaleY`).
- **Handles:**
  - Only `urnHandles` (2048–2064) builds them: an urn with NO profile, 2 sides × 33 beads, no run. **0 parity rows build handles.**
- **The keys do not line up today:**
  - A form or size stored on `body` is keyed `body`, but the primitives are `body.outside` / `body.inside`: it reshapes nothing.
  - The turned pass would also drop the lip point, the closed bottom and `scaleY`, and pair nothing.
- **Flowers in a vase** stand at `vesselRimShare(product) × product.dimensions.heightMm` (tables.ts 593, build.ts 208). They read the ROW's height, never the build.

### The editor

- `reshapeable(kind, key)` (lib/catalog/part-forms.ts 456) opens the lamp for its SHADE alone and the chair for its cut parts and skirt. The vase is not opened at all.
- The cards also require the SETTLED room to have built the part as a stack (`turnable`), a run (`rodable`), a cut or a shell (appearance-modal.tsx 522–547).
- `chair.frame` and `chair.legs` are `rod` in the registry, but no chair names a run, so the rod card never shows.

---

## Questions for Ravid — answered 2026-12-16: 1a, 2a, 3a, 4a

Stacked on 6b; the legs' height through the seat height; the vase's body laid by the recipe; three stacked PRs (7a lamp → 7b chair → 7c vase).

1. **The base.** PR #60 (6a) and PR #62 (6b) are still open.
   - **1a (recommended)** Stack on 6b's branch (#62) and retarget after both merge. Plan 7 edits the registry, `part-forms.ts`, `start-point.ts` and the editor, exactly where 6a/6b did.
   - **1b** Branch off master now, and resolve the conflicts with #60 and #62 when they land.
2. **A chair's leg height** (G9).
   - **2a (recommended)** The legs' height IS the seat height. The legs card's "גובה המושב (ס״מ)" writes `chair.seatMm` AND moves the item's height by the same Δ, in one step. The recipe already lays every part from the seat, so:
     - the feet stay at z 0 by construction;
     - the back keeps its height;
     - stretchers keep their fractions;
     - posts that run from the floor to the back's top stretch;
     - chairs round a table follow (the seat height is in their request key).
     - Probed on all 26 rows. A splay ("פישוק") is a rod size with the feet held on the floor (G8).
   - **2b** A new lift pass over the built chair (`sizes.legs.heightMm`), lifting everything above the legs' tops. It must stretch every post that spans floor to back, re-tie every stretcher and glide, and it disagrees with the existing "גובה המושב" field.
3. **The vase's hollow body** (G12–G14).
   - **3a (recommended)** The recipe lays it:
     - A body form replaces the traced outline inside `vaseBody`. The inside is re-derived by `vesselInside` with the row's own wall, floor and open bottom; the lip and the closed bottom are kept; an oval stays oval. The relief is pressed after it as today, and its zones, being fractions of each lathe's height, follow.
     - The body has NO size of its own: the item's ⌀ × height is its size.
     - The foot's height moves the item's height by the same Δ both ways, so flowers stood in it stay on its rim.
   - **3b** A pass over the built lathes (like the shell pass), sizes on the body too. It must re-pair the outside with the inside and reconstruct the lip and floor from geometry. And with part-fit's "never shrinks", a shorter vase would leave its flowers hovering.
4. **How it ships.**
   - **4a (recommended)** Three stacked PRs, in DECIDE 7's order: **7a** lamp (Tasks 1–6), **7b** chair (Tasks 7–11), **7c** vase (Tasks 12–17). Each is reviewable and parity-green alone.
   - **4b** One PR.

---

## Plan-level decisions (beyond the spec)

Each is a call made for Ravid; he can overturn any. They are numbered **G**: Plans 1–6 used P, R, S, C/T, W and L.

### All three

- **G1. A new part out of one lathe is split ON DEMAND.**
  - A recipe that builds the new part as its own primitive TAGS it, always:
    - the lamp's stem cylinder, `spec.neck`, the side arm's stem, the `stack` rod and the bespoke columns.
    - `piece` is non-visual and the finish is inherited (G2), so this is 0 moved.
  - Where the part shares ONE lathe with its parent (a traced lamp's foot + stem; a vase's body + foot), the recipe knows where the seam is and splits the lathe in two only when:
    - (a) the row asks something of the new part: its own finish entry on the row or on any shade (`finishes.stem`, a `shadeFinishes` entry), a form or a size (`wants(ctx, key)`), OR
    - (b) the item editor builds its own view: `itemScene(draft, shade, { seams: true })`, read only by editor/scene-view.tsx.
  - That is the second editor-only parity break, beside `shownShadeOf`. Its whole cost is a crease in the shading at the seam: three's `LatheGeometry` averages a normal only between its own points.
  - The room, part-fit and `check:item-parity` build without `seams`.
  - **Cost if wrong:**
    - an always-split moves every one of those rows' hashes and changes the look at the seam;
    - a never-split gives the stem no stack to reshape on 160 lamps, and no foot on 44 vases.
- **G2. The new parts inherit.**
  - `stem`: `{ label: "גבעול", parent: "base", form: "turned" }`.
  - `foot`: `{ label: "רגל", parent: "body", form: "turned" }` (no slots: a foot is solid glass).
  - Finishes: `stem` GLASSY (as `base`), `foot` GLASSY (as `body`). A finish stored on `base` / `body` reaches them through `parentOf`, so no row changes.
  - `finishFieldsOf` proves the new keys by their OWN finish, which also exercises G1's split.
- **G3. Never offer what does nothing.**
  - A part's צורה and מידות show only where the settled EDITOR view (G1 b) built it as a stack, a run or a recipe-laid vessel part.
  - The census rows where the build breaks the axis show no card: 20 + 59 lamp bases with a box or tube on the axis, emissive bulbs, a flat vase with no foot.
  - `scripts/part-fields.check.ts` and the sweep (Task 5's `check:scene-product-parts`) prove both directions on every row.
- **G4. Bespoke rows (the Bridge Rule).**
  - No per-model pass code: the recipes TAG (stems, runs, ties) and the passes read tags.
  - A bespoke lamp or chair builds its model whatever its forms. A form reshapes the model's own tagged parts; it never swaps the model for the parametric recipe (unlike Plan 6's L7, where levels need the recipe).
  - Every part offered on a real row is swept with every tile, a drawn form and a size, and must change the build cleanly. The checks for each product are in Tasks 5, 10 and 16.

### Lamp

- **G5. The stem's seam** (`stemSeam(base)`, lib/catalog/body-profiles.ts, pure).
  - On the base half of `lampParts`, the stem is the run of points below the neck whose radius stays ≤ `STEM_SHARE` 0.4 × the base's widest. The seam is that run's lowest point.
  - Fewer than 2 points, or a run that reaches the floor, means no stem: a ginger-jar base is all base.
  - The default silhouette's seam is (0.07, 0.1).
  - `STEM_SHARE` is checked on every traced row (Task 1): each row's split is drawn in the QA sheet. A row whose seam reads wrong is named for Ravid's eye, not tuned per row.
- **G6. A lone ball is a turned stack when it is a finial.**
  - `turnedStacks(parts, { ball })` takes an optional `ball(piece)` predicate. `withForms`, `turnableParts` and the size pass pass `piece === "finial"`.
  - The 89 parametric finials are spheres; a form turns one into a lathe in its envelope.
  - Plan 1 refused a lone ball because a chain of S-arm beads is no turned part. Beads are `arms`, never `finial`, so the refusal stands for everything else.
- **G7. A lamp's arm is a run, and the head it carries is TIED to its end.**
  - The recipe names each arm: one run per arm, `String(i)` in build order; the arc's 13 primitives share one.
  - Everything it builds AT that arm's end carries `Part.tie { piece: "arm", runs: id, at: 1 }`: shade faces, trims, ribs, fringe, tassels, bulb, finial, a lantern, a globe, a mini-chandelier. The head then moves as ONE body with the end (Plan 2's R17), translated, never turned: a shade hangs plumb.
  - The geometric rider rule stays for what is not tied. It could not catch a fringe whose beads stand off the axis.
  - Emitters ride any end, as today.
  - The upright necks tagged `arm` on stacked-discs and ebony-block become `stem`. A bespoke "arm" built of no line (wall-frame's 12 boxes) names no run, so it gets no card.
  - `ridesOf` resolves a slot to its part (`shade.outside` → `shade`), as `shellKeyOfPiece` does.
  - Gallery: Plan 2's `ARM` tiles. Sizes: reach and rise (Plan 3 S2), every run by one similarity.
- **G8 (lamp side).** Base, stem, finial and bulb are sized by Plan 3's turned pass unchanged:
  - the stem and the base on the axis are a SPINE, so the shade, the finial, the bulb, the arm and the emitters above are lifted by `liftAt`;
  - a foot under a stem never sinks it (R7–R9);
  - part-fit grows the item and never shrinks it (R12, R19), and its accepted cost holds for lamps: after a height growth the recipe re-lays the untyped parts at the new box.

### Chair

- **G8. Legs are runs, read from the seat down.**
  - `PartDef.from: "top"` on the chair's `legs` says a run of that part STARTS at its higher end, where it meets the seat, and ENDS at its foot. `rodRuns` reverses a chained path that runs up. It is read through `fromTopAny(piece)`, once per key, as `ridesAny` is, so `rodRuns` needs no kind.
  - Then:
    - a gallery line keeps both ends (Plan 2: the chord's (1, 0) lands on the built end), so a reshaped leg's foot never leaves the floor;
    - thickness reads top ← foot ("25 ← 15 מ״מ");
    - a typed reach (פישוק) swings the foot out ON the floor: rise is not offered on legs, so `rodTurns` keeps it as built.
  - **Plan 2's R11 does not hold for a `from: "top"` part.** R11 says an upright run takes |s| only, which would push a straight leg's foot through the floor. A leg turns by s.
  - **An upright run whose siblings are upright too takes its plane OUT from the item's axis**: the plan direction from (0, 0) to its start. Today such a run falls back to +x, so all four legs would splay one way. R18 still decides where any sibling has a chord. No candlestick or chandelier run is affected; the sweep holds `check:scene-rod-forms` and parity.
  - **`endsOf` / `radiusOf` read** an upright or tilted `box` along its HEIGHT with the `rod()` convention (`rotDeg`, `tiltDeg`), and an upright `lathe` as its axis from bottom to top. A horizontal box arm (w its longest) reads as before.
  - **On the parametric styles whose rear leg is one piece with the back post** (chiavari, crossback, folding, `posts()`, wishbone), the recipe builds the post as two primitives split at `seatBottom`: the leg below (`legs`, a run), the post above (`frame`).
    - The joint sits inside the seat; no parity row uses these styles.
    - The australian model (a hoop) and viking (its rear leg rises to the arm) keep their build. australian's legs card reshapes its front legs only, and says "הרגליים האחוריות הן חלק מהמסגרת". viking's rear leg is reshaped from the arm down.
  - **What the legs carry is TIED (Plan 2's R17):**
    - glides, ferrules and ball feet at `at: 1`;
    - stretchers and rungs at their fraction along the legs they join (`runs` = the legs' common prefix, read round the centre as a garland's tie is).
    - A foot ring that circles all four stays (known).
  - **The frame stays unreshaped.** It is rails, rings, glides, panels and extrudes, not a line. No run is named on it, so its rod card never shows (G3). It keeps its finish.
- **G9. The legs' height is the seat height (Q2a).**
  - The legs card's מידות shows "גובה המושב (ס״מ)", blank over the seat height as built (grey). Typing it writes `chair.seatMm` = typed, and moves `dimensions.heightMm` by the same Δ, in ONE `hist.set` (`legHeightEdit`, lib/catalog/chair.ts).
  - This is a deviation from part-fit's "never shrinks", on purpose: a chair's box is its legs plus what stands on them. A lower seat with the old box would make the recipe draw a taller back.
  - Bounds: `seatMm` 200–1000 (`chairDesignOf`); the item's height stays ≥ seat + 120 (the recipe's own `h − 120`).
  - `sizes.legs` holds `reachMm` alone (`sizeFieldsOf`).
  - The existing "גובה המושב" in the picture fields stays as it is: it keeps the item's height, the bar and counter presets.
- **G10. Every placed chair takes every pass.**
  - `cutRequest` becomes `formsRequest(req, kind, stored)` (lib/scene/part-forms.ts). It runs `withForms` with the row's forms and sizes on the one chair request, keyed as `withForms` keys a request.
  - Call sites: tables.ts 373, build.ts 160, stage.ts 212.
  - It also closes Plan 5's gap: the skirt follows a cut seat round a table.
  - No forms and no sizes give the SAME request (parity, `check:tableware`, `check:scene`).

### Vase

- **G11. The foot's seam is the inner floor.**
  - A vase HAS a foot when its inner floor (`vesselInside`'s: `floorZ`, else the found stem pinch) stands at ≥ `FOOT_SHARE` 0.12 of its height. That is 44 rows; the flat-bottomed 34 have none and are offered none (G3).
  - The foot is the outer line from the bottom to the floor, closed underneath. The body's outside starts at the floor on the same ring.
  - Split on demand (G1).
- **G12. The body, foot and rim are laid by the RECIPE, never a pass (Q3a).**
  - `vaseBody` reads `forms.body` / `forms.foot` (`turnedProfileOf`) and lays the outline in the part's own envelope:
    - the body from the floor (or the bottom, with no foot) to the lip, r 1 = its widest as built;
    - the foot from the bottom to the floor.
  - It then builds exactly as today: the closed bottom, the inward lip point, `openBottom`, `vesselInside` with the row's own wall share and floor, `scaleY`, the materials.
  - The floor is held where it was built — never lower, so the foot is cut at it and a reshaped foot or a body with no stem moves nothing — and rises only over a solid STEM the body's new line draws (`stemFloor`, over the body's envelope): the trumpet's and the pedestal's stems are solid, as the room's own (PR #74 review; before, they were a glass tube down to the old floor). The flowers' depth is `vesselRimShare`'s, never the floor's.
  - `withGlass` presses the relief afterwards. Its zones are fractions of each lathe's height, so they follow the new outline. The relief, bands and beads are unchanged in kind.
  - `withForms` leaves the recipe's keys alone (`recipeLaid(kind)`, vase → `body`, `foot`, `rim`), so a split foot (a real stack) is never reshaped twice.
  - `Part.vesselAsBuilt` (non-visual, on `body.outside`) records the clean outer line, the floor and the wall. Part mode draws the vessel's outline from it, not the lathe's construction points.
- **G13. Sizes on a vase.**
  - **The body has no size of its own:** the item's ⌀ × height IS its size (the item card already edits them).
  - **The foot** takes its height and widest ⌀. A typed foot height keeps the body's height, so the item's height moves by the same Δ BOTH ways, in one `hist.set` (`vesselHeightEdit`). It is the chair's reason (G9): the recipe scales the vessel into the box, and the flowers in it stand on the row's height × its rim share.
  - The foot's ⌀ grows the item where it passes the body (part-fit, never shrinks).
  - **The rim** (built only where `rimBand` is set; 1 row) takes a turned form and a height. Both are laid where `withGlass` lays the band: its torus becomes a lathe of the rim's outline in the torus's envelope.
- **G14. Handles are runs; only the urn builds them.**
  - `urnHandles` names its two beaded loops `"0"` and `"1"`. A form sweeps each into one rod. The HANDLE tiles are: C · אוזן · S · לולאה.
  - Reach and rise come from Plan 3. The two sides are copies, so one edit reshapes both.
  - No parity row builds handles: they are checked on a parametric urn draft.
  - Giving a TRACED vase handles is a recipe of its own, and not this plan (§ Not in this plan).

### Cross-cutting

- **G15. Galleries** (unit profiles, r 1 = the part's widest as built, bottom to top; lines in the chord frame):

  | Part | Tiles |
  |---|---|
  | lamp `base` | Plan 1's BASE: עגול · פעמון · מדרגות · טבעת |
  | lamp `stem` | Plan 1's BODY: עמוד · בלוסטר · אגס · טבעות · כד · שעון חול |
  | lamp `finial` | Plan 6b's FINIAL: כדור · אגס · חוד · כתר |
  | lamp `bulb` | new BULB: אדיסון · כדור · נר · צינור |
  | lamp `arm` | Plan 2's ARM: ישר · S · C · מגילה · ברבור |
  | chair `legs` | new LEGS: ישרה · סייבר · קבריולה · חרב (outward curve) · מסובבת (beads along) |
  | vase `body` | new VESSEL, the outer lines of today's `VESSEL_PROFILES` as unit profiles: כד · חצוצרה · גליל · רגל גבוהה · אמפורה · קערה |
  | vase `foot` | new FOOT: דיסק · מדרגה · חצוצרה · כפתור |
  | vase `rim` | new RIM: מגולגלת · שטוחה · חרוזים |
  | vase `handles` | new HANDLE: C · אוזן · S · לולאה |

  Taper and section are the rod card's own fields (Plan 2), never a tile.
- **G16. Units and copy.**
  - Heights and ⌀ in whole ס״מ (stored mm); a reach in ס״מ to one decimal (Plan 3 S5); a rod's thickness in מ״מ (DECIDE 11).
  - Hebrew; numbers in a bidi isolate; RTL arrow keys; never a guessed gender.
- **G17. The build sheet.**
  - Turned parts get their ⌀ × h card: a stem "גבעול", a foot "רגל".
  - Rods get the bent `rod` card: legs ×4, one signature (rotation-free), a lamp's arms, a vase's handles ×2.
  - A reshaped vase body reads its form's words, its wall and its foot.
  - Every reshaped part reads `formWords` on its line (Plan 3's S8, Plan 5's W18).

## Global constraints

- **Absent = to the digit.** `npm run check:item-parity` = `773 scenes, 0 failed, 0 moved` after EVERY task, WITHOUT rewriting the baseline.
  - New non-visual Part fields join `NON_VISUAL_PART_KEYS`: `vesselAsBuilt`, and any tie on a lamp head or chair glide is already `tie`.
- `npm run typecheck`, `npm run lint`, `npm run checks` green after every task.
- **Boundaries and costs.**
  - Pure `lib/scene/` (no three, React or price); three only in `components/scene/` (`check:scene-boundary`, `check:costs`).
  - No server action, no table, no migration: the new fields are `MapAppearance.forms` / `.sizes` keys and `chair.seatMm`, cleaned in `ownedAppearance` as today.
- **Hostile payloads**, cleaned on save and on read:
  - `forms.stem` on a chair;
  - `sizes.legs.heightMm` (dropped — the height is `chair.seatMm`);
  - `forms.body` on a lamp;
  - `sizes.foot` NaN;
  - `forms.handles.profile`;
  - a 10⁴-point outline.
- New self-checks are sibling `*.check.ts` files with their own `check:*` script (`check:check-files`).
- **One `useHistory`:** a tile, a drawn form, a typed size (with its growth or Δ), a seat height (with the item's height) — each ONE step; a no-op adds none.
- **Rule-file budget.**
  - `catalog-shapes-and-editor.md` is at ~11.9 of 12 KB: its new line is one sentence, and the long form goes to `docs/decisions/catalog-shapes-and-editor.md`.
  - `scene-part-shapes.md` has room. `npm run check:context-budget`.
- **Never edit recipe code while a headless shoot runs.**

## Review focus

1. **G1's split is invisible:**
   - the joined and the split lathe give the same outer radius at every height (≤ 0.1 mm) on every traced lamp and footed vase;
   - absent a request, the SAME object.
2. **Heads on lamp arms:** after any tile, a drawn line and a reach and rise, every tied head part keeps its offset to its arm's end (≤ 1 mm), and every emitter rides.
3. **Feet on the floor:** after any LEGS tile, a drawn line, a thickness and a splay, every leg's foot stays within 2 mm of its height as built on all 26 rows. Glides and stretchers stay on their ties.
4. **The vessel stays a vessel:** after any VESSEL / FOOT tile and a drawn outline, on all 78 rows:
   - the inside stands inside the outside by at least half the wall;
   - the lip stays open, the floor at its share, an open bottom open, an oval oval;
   - every relief field equal to before.
5. **Flowers on the rim:** a vase with flowers in it, its foot typed taller and shorter, keeps them on its rim (the row's height moved by Δ).
6. **Chairs everywhere:** a reshaped-legs, cut-seat, skirted chair builds the same at a table, in rows and on a banquette as alone.

---

## File map

| File | Responsibility |
|---|---|
| `lib/catalog/part-registry.ts` | `stem` (lamp), `foot` (vase); `PartDef.from`; `ridesOf` reads a slot's part. |
| `lib/catalog/part-fields.ts`, `scripts/part-fields.check.ts` | stem and foot finishes; the new keys proven. |
| `lib/catalog/part-forms.ts` | BULB, LEGS, VESSEL, FOOT, RIM, HANDLE galleries; the lamp, chair legs and vase in `GALLERY` / `ROD_GALLERY`; `reshapeable` per part; `recipeLaid`. |
| `lib/catalog/part-sizes.ts` | `sizeFieldsOf`: legs reach only; vase body none; foot height and ⌀; rim height. |
| `lib/catalog/body-profiles.ts` | `stemSeam` (G5). |
| `lib/catalog/chair.ts` | `legHeightEdit` (G9). |
| `lib/catalog/vessel-edit.ts` (new) | `vesselHeightEdit` (G13), `footSeam` (G11), `vesselOutline` (the clean outer line). |
| `lib/scene/lamps.ts` | stem tags and the on-demand split; arm runs; head ties; neck retags. |
| `lib/scene/chairs.ts` | leg runs (every style and model); split rear posts; glide and stretcher ties. |
| `lib/scene/items.ts` | `vaseBody` lays body/foot forms and the split; `withGlass` lays the rim's form and size; `urnHandles` runs. |
| `lib/scene/item-context.ts`, `lib/scene/item-scene.ts` | `ctx.seams`, `wants(ctx, key)`. |
| `lib/scene/part-forms.ts` | `turnedStacks`' `ball` predicate; `recipeLaid` skip; `formsRequest` (G10). |
| `lib/scene/rod-forms.ts` | `from: "top"` runs; box and lathe ends; the outward plane; R11 for grounded parts. |
| `lib/scene/cut-forms.ts`, `tables.ts`, `build.ts`, `stage.ts` | `cutRequest` → `formsRequest`. |
| `lib/scene/pieces.ts` | the vase body's view from `vesselAsBuilt`; slot pieces → parts in `turnableParts`. |
| `lib/scene/product-parts.check.ts` (new, `check:scene-product-parts`) | the sweep over every lamp, chair and vase row (G3, G4, Review focus 1–6). |
| `app/(app)/catalog/appearance-modal.tsx`, `editor/scene-view.tsx`, `editor/size-fields.tsx` (or where SizeFields lives) | `seams` view; legs' seat-height row; vase foot Δ; rim. |
| `lib/build-sheet/derive.ts`, `check:build-sheet` | stem, foot, legs, handles, a reshaped vessel. |

---

# 7a — Lamp

### Task 0: The worktree and the baseline

- [x] **Step 1:** The worktree is on 6b's head (01be62e). `node_modules` is a junction to the main checkout's.
- [x] **Step 2:** `npm run check:item-parity` = `773 scenes, 0 failed, 0 moved`.
- [x] **Step 3:** Commit this plan — `docs(plan): part shapes Plan 7 — the lamp's, the chair's and the vase's remaining parts`.

### Task 1: The lamp's stem — registry, seam, tags, the on-demand split

**Files:**
- Modify: `lib/catalog/part-registry.ts`, `lib/catalog/part-fields.ts`, `lib/catalog/body-profiles.ts`, `lib/scene/lamps.ts`, `lib/scene/item-context.ts`, `lib/scene/item-scene.ts`, `lib/scene/parity.ts`, `scripts/part-fields.check.ts`, `lib/catalog/part-registry.check.ts`.
- Create: `lib/scene/product-parts.check.ts` (`check:scene-product-parts`), `package.json`.

**Interfaces:**
```ts
// lib/catalog/body-profiles.ts
export const STEM_SHARE = 0.4;
/** The seam between a lamp base's foot and its stem (G5) — an index into `base`, or null: no stem. */
export function stemSeam(base: readonly RevolvePoint[]): number | null;
// lib/scene/item-context.ts
/** Whether the row asks something of part `key` — its own finish (row or any shade), a form, a size (G1 a). */
export function wants(ctx: ItemContext, key: PartKey): boolean;
// ItemContext.seams?: true — the editor's own view (G1 b)
// lib/scene/item-scene.ts
export function itemScene(draft: Product, variantId?: string, opts?: { seams?: boolean }): { scene: Scene; focus: Viewpoint | null };
```

- [x] **Step 1: The checks first.**
  - `part-registry`: the lamp's `stem` with its parent `base` and kind turned; `parentOf("lamp", "stem")` = `base`.
  - `stemSeam`:
    - the default silhouette's seam at (0.07, 0.1);
    - a ginger-jar base → null;
    - a two-point base → null;
    - a 48-point base → a seam within its points.
  - `check:scene-product-parts`, lamp part:
    - on every lamp row, with `seams`, the joined and the split base lathes give the same outer radius at every height (≤ 0.1 mm);
    - without `seams` and with nothing asked of `stem`, the build is the SAME object as before this task's tags;
    - a row with `finishes.stem.colour` builds a `stem` stack in that colour, and its base keeps the base's.
- [x] **Step 2: The registry and the finishes.**
  - `stem` after `base` in `LAMP`.
  - `TABLE.lamp.parts.stem = GLASSY`.
  - `part-fields.check` proves it by the stem's own finish on a traced row (the split) and on a no-profile row (the tag).
- [x] **Step 3: Tags (always).** These are `stem`:
  - the no-profile stem cylinder (672);
  - `spec.neck` (2490–2495);
  - the side arm's stem (2456);
  - the `stack` rod (2534);
  - the bespoke columns: double-empire, shepherd-twin, standing-chandelier, stacked-discs, double-drum, feather-drum, crystal-drum-lamp, oval-cylinder, vianna-totem, glass-rods-base, garden-bollard. Read each case and tag only the column, never the foot.
  - The `arm`-tagged upright necks of stacked-discs (1160) and ebony-block (1225) become `stem`. `lampLookOf` gains `look.stem` = the stem's finish ?? `look.base`.
  - Check: those two rows' supplier data store no `arm` finish (`scripts/data/suppliers/sami.ts`). Else `armOverride` dressed them: say so, and keep the material by giving `stem` the arm's look on those two forms.
- [x] **Step 4: The split.**
  - `turnedIn` for the base half: with `stemSeam` not null and (`wants(ctx, "stem")` || `ctx.seams`), push TWO lathes, `base` [0 … seam] and `stem` [seam … neck], same material rules. Else one, as today.
  - `itemScene` passes `opts.seams` to the context. editor/scene-view.tsx asks for it; nothing else does.
- [x] **Step 5:** Run `npm run check:part-registry && npm run check:part-fields && npm run check:scene-product-parts && npm run check:item-parity && npm run typecheck` — PASS, parity 0 moved. Commit — `feat(scene): the lamp's stem — split out of its base where the row asks for it, tagged where built apart`.

**Built (2026-12-16): what the code found beyond the steps above.**
- **The census of the seam (G5, `STEM_SHARE` 0.4).** Of 170 lamp rows:
  - 35 parametric and 28 bespoke traced bases have a stem to split. A bespoke form builds its own base, so its seam is never read.
  - 50 parametric traced bases have none. Most of those 50 are urns, jars and gourds, which are all base, as meant.
  - **For Ravid's eye (Task 6's QA sheet):** these are columns the 0.4 rule does not call a stem. Each keeps one `base` stack, which is offered whole.
    - a TAPERED column: sami/45499, 46413, 15633 (r 0.38 → 0.16 of R);
    - a baluster with a knop: sami/46744 (0.16 · 0.22 · 0.14);
    - a wide pillar: sami/15741 (0.34 → 0.30).
- **`wants(ctx, kind, key)`** takes the kind, so it cleans forms and sizes as their passes do. A finish asks something only through a field the part TAKES (`finishFieldsOf`). `check:part-fields` caught a stored `open` on a stem splitting it: open is not a stem field.
- **A stem's relief.**
  - Where the stem is a CYLINDER (a lamp with no profile, a bespoke column), a relief the stem says itself would press nothing, and `check:part-fields` refused it on lamp/drum and lamp/globe.
  - Now `withGlass` reads an upright cylinder that says its OWN relief as the closed lathe it is, and presses that. The relief must be offered, and the whole item's rule never does this. No row says one, so parity holds.
  - The stem also joins the base in `notGlass`: the whole item's relief never presses it, as it never pressed the base.
- **Bespoke stems are re-dressed like arms.** A bespoke form hard-codes its metals, so `lampBody` re-dresses every `stem` primitive in the stem's OWN finish, as `armOverride` does for arms. A finish the base passes down leaves the column as built, as it leaves the form's base.
- **Tags.** These are `stem`:
  - the no-profile cylinder and the side arm's;
  - `stack`'s rod;
  - the columns of double-empire, shepherd-twin (its tiffany ball too, which sits ON the stem), standing-chandelier (the baluster lathe), double-drum, oval-cylinder, glass-rods-base (the core), feather-drum, crystal-drum-lamp and garden-bollard (the fluted post);
  - the brass necks of stacked-discs and ebony-block, retagged from `arm` (neither row stores an arm finish).
  - **vianna-totem is left as built:** five balls and no column.
  - **`spec.neck` is `trim`, not `stem` (corrected in Task 3).** A traced base ends where its shade starts (`lampParts`), so the neck rod is the socket up into the shade, with its collar. It is the shade's fitting, a rider of the shade, and a stem typed taller lifts it with the shade rather than stretching it. It keeps its own colour.
- `seams` reaches the context through `SceneInput.seams` → build.ts `contextOf`. The editor's own build asks for it in Task 5.

### Task 2: Turned lamp parts — finial, galleries, part mode open

**Files:** Modify `lib/scene/part-forms.ts`, `lib/scene/pieces.ts`, `lib/scene/part-sizes.ts`, `lib/catalog/part-forms.ts`, `lib/catalog/part-forms.check.ts`, `lib/scene/part-forms.check.ts`, `lib/scene/product-parts.check.ts`.

- [x] **Step 1: The checks first.**
  - `turnedStacks(parts, { ball: (p) => p === "finial" })`: a lone finial sphere is a stack; a lone `arms` bead is not.
  - `reshapeable("lamp", k)` holds for `shade`, `base`, `stem`, `finial`, `bulb` and `arm`, and not for `trim` or `fringe`.
  - The sweep: on every lamp row, every turned part the SEAMS view builds as a stack (`turnableParts`) takes each of its tiles and one drawn outline, and the build changes. A part not built as a stack is not offered (G3).
- [x] **Step 2:**
  - The `ball` predicate through `turnedStacks`, `withForms`' turned pass, `turnableParts` and the size pass's `stackSpans` / `turnedScales`.
  - Galleries (G15): lamp `base` BASE, `stem` BODY, `finial` FINIAL, `bulb` a new BULB.
  - `reshapeable` per part.
  - `formWords` reads them.
- [x] **Step 3:** Run `npm run check:part-forms && npm run check:scene-part-forms && npm run check:scene-product-parts && npm run check:item-parity && npm run typecheck` — PASS. Commit — `feat(catalog, scene): a lamp's base, stem, finial and bulb take a turned shape`.

**Built (2026-12-16): what the code found beyond the steps above.**
- **`LONE_BALL` is `turnedStacks`' DEFAULT predicate**, not an argument each caller passes. Every caller (the turned pass, `turnableParts`, `fromOf`, the size pass's five reads) must agree on what a stack is. Only lamps and the candlestick's added knop (a lathe) build a `finial`, so nothing else changes. A caller may still pass `{ ball }`.
- **`reshapeable` is per part for the lamp.** The old rule (`!!GALLERY[kind]`) opened every part of a kind with a turned gallery, which would have opened the lamp's trim and fringe. `WHOLE` keeps the candlestick, the chandelier and the chair as they were. Any other kind opens a part with a gallery of its own (turned, rod or shell). `ROD_GALLERY.lamp.arm = ARM` is set now; its card still waits for Task 4's runs.
- **BULB tiles:** אדיסון (today's `EDISON_BULB`), כדור, נר, צינור.
- **A shape on the BASE splits the stem too** (`wantsShape`). In the editor's view the base is the foot alone, so a base reshaped in the room must be the foot alone as well. Otherwise a בלוסטר on the base would turn the foot in the editor and foot + stem in the room.
- **The sweep:** on every lamp row, the base is offered on 104 rows, the stem on 50 (76 before Task 3 retagged `spec.neck` to `trim`), the bulb on 18 and the finial on 109. Every tile and a drawn outline change the build. A part not built as a stack changes nothing.

### Task 3: Lamp sizes — the spine lifts the head

**Files:** Modify `lib/scene/part-sizes.check.ts`, `lib/scene/product-parts.check.ts`, `lib/catalog/part-fit.check.ts`; fix `lib/scene/part-sizes.ts` only where a case fails.

- [x] **Step 1: The checks.**
  - A traced row, its stem typed 10 cm taller: the shade's bottom, the finial, the bulb and every emitter +100 mm (±1); the foot unmoved; the item grows 10 cm (part-fit).
  - Its foot typed 2 cm taller lifts the stem and everything above it by 20 mm.
  - A base ⌀ typed changes only the base's radius.
  - A finial's height grows the finial up from the shade's top.
  - A no-profile row and one bespoke column row do the same.
- [x] **Step 2:** Make them pass. The spine rules are Plan 3's. Expect at most the R9 enclosure on a `spec.neck` that sits inside the base's span: note what it does.
- [x] **Step 3:** Run `npm run check:scene-part-sizes && npm run check:part-fit && npm run check:scene-product-parts && npm run check:item-parity` — PASS. Commit — `test(scene): a lamp's stem and base sized — the shade, finial and bulb ride the spine`.

**Built (2026-12-16): what the code found beyond the steps above.** Four of the cases failed at first, and each needed code, not only a check.
- **The test types whole centimetres.** The size pass cleans a typed height to 10 mm, so "10 cm taller" is measured against the stem's height rounded to whole cm (`cm()` in the check). The raw +100 mm moved things by 96–104 mm.
- **`spec.neck` was the R9 case, and it is `trim` now.** Tagged `stem`, the socket rod was stretched in proportion with the stem while its collar (`trim`) rode the shade. The rod is the shade's fitting, so it is `trim` too (Task 1's note is corrected). The stem is offered on 50 rows, not 76.
- **A shell copy moves as ONE body** (`liftedBySpine`, part-sizes.ts). A shade copy is its own primitives and its riders, as `shellCopies` reads them: the wall, feathers, beads, trim, fringe, tassels and the socket. All of it moves by what its WALL moves (else its first own primitive). Before this:
  - a fringe hanging below the shade's bottom, inside the stem's span, stayed put while the shade rose;
  - feather-drum's low feathers came off the drum.
  A primitive of a copy that is on a run or tied keeps rule 1 or 2. `shellPartsOf(kind)` (shell-forms.ts) lists the shell parts to read.
- **A finial typed taller is a ball stretched, not a bigger ball.** A stack of balls ALONE (a finial's knop), sized out of round, becomes the lathe each ball is (`ballLathe`, 16 steps, standing where the ball stood), then scales. A ball inside a stack of turned parts keeps round, as before.
- **The base ⌀ case compares geometry only.** The split stem takes `look.stem`, so the material keys differ from the unsplit build even where nothing is reshaped.
- Parity: 0 moved after each change.

### Task 4: Lamp arms — runs, the head tied to the end

**Files:** Modify `lib/scene/lamps.ts`, `lib/catalog/part-registry.ts` (`ridesOf` reads a slot's part), `lib/catalog/part-forms.ts` (`ROD_GALLERY.lamp.arm`), `lib/scene/rod-forms.check.ts`, `lib/scene/product-parts.check.ts`.

- [x] **Step 1: The checks first.** On a parametric wall lamp (1 head and 3), an arc, a side arm and a tree of 3 (new drafts), and on every bespoke row with arms (35):
  - `rodRuns` finds one run per arm;
  - every `ARM` tile, a drawn line, a section, a thickness, a reach and a rise reshape it;
  - every tied head part stays within 1 mm of its arm's end, translated (a shade's axis stays plumb);
  - every emitter rides;
  - nothing untied that stood off the arms moves (the stem, the wall plate).
- [x] **Step 2: Runs.** `run: String(i)` on every primitive of arm i:
  - parametric: the wall rod, the wall's `sScrollTube`s, the arc's 12 segments + drop (`"0"`), the side rod, the tree rods;
  - bespoke: every case Task 0's census lists. One run per arm, all of an arm's primitives in it — double-empire's crossbar + drops, an antler branch's 5 tubes, moroccan-stand's tube + chain, rope-arc's tube + drop. A bespoke arm with no line (wall-frame) names none.
- [x] **Step 3: Ties.** `shadeAt`, `bulbAt` and the bespoke heads at an arm's end set `tie: { piece: "arm", runs: id, at: 1, from }` on every primitive they build for that head. `ridesOf` maps `shade.outside` → `shade`.
- [x] **Step 4:** Run `npm run check:scene-rod-forms && npm run check:scene-product-parts && npm run check:scene-shell-rows && npm run check:item-parity && npm run typecheck` — PASS, parity 0 moved (`run` and `tie` are non-visual). Commit — `feat(scene): a lamp's arms are runs and the head at each end is tied to it`.

**Built (2026-12-16): what the code found beyond the steps above.**
- **A run holds the LINE alone; what hangs from it is the head's.** A reshaped run is ONE sweep: every primitive of the run is replaced. Steps 2's "crossbar + drops", "tube + chain" and "tube + drop" would have swept the drop away from over its head. So:
  - the hanger — a drop rod, a chain, a candle's bobeche — is TIED with its head (`onArm`), never in the run (`asArm`): double-empire's drops, the arc's drop, rope-arc's, moroccan-stand's chain, the conch's chain, every bobeche;
  - an antler's main beam is its run, and each tine is tied where it forks off the beam (`fractionNearest`). Five tubes in one run would chain a zigzag path from the beam's tip back to each tine.
- **A head hung ALONG an arm is tied where it hangs, not at f = 1:**
  - gooseneck-globes' two globes, at the point of the neck nearest each drop's top;
  - antler-sconce's candles, nearest each on its antler;
  - double-empire's crossbar is ONE run, end to end. Its left chandelier is tied at f 0 and its right at f 1, so a reach typed lengthens it to the right only.
- **Lights are tied too (`EmitterRequest.tie`).** A light along an arm (the gooseneck's globes, the antler's candles) stands off every end, so `riddenBy` could not carry it. The rod pass moves a tied light as a tied part, and the size pass by its arm's lift (rule 2). It is never drawn: `emit` copies four fields alone, so parity holds by construction. No transform runs on a lamp after its forms (only flowers are flipped), so `from` needs no carrying.
- **A run with something tied to it BY NAME carries only that and its declared riders (`namedTies`, `riderOf`).** hanging-arm's floor disc stands right under its arm's end on the plan, and the R10 rule took it for a rider: a reach moved the floor. The rule reads tags alone, in both passes:
  - prefix ties (a chandelier's tier, standing-chandelier's garlands) name no run;
  - declared riders (a candlestick's cups and candles) and lights are untouched;
  - check:scene-rod-forms, -part-sizes and -strung stayed green.
- **Three arms name no run (no card):**
  - fortuny-tripod's U-yoke, which holds its dish at BOTH ends: a reach or a line from one end would tear the dish off the other;
  - table-birdcage's 3 mm cord, whose bulb hangs at its START;
  - wall-frame's 12 boxes.
  **For Ravid's eye.**
- **Run ids:** `String(i)` in build order. standing-chandelier's are `${tier}:${i}`, so each tier's garlands tie to the tier (the prefix) and move as the two arms they hang between do. branching-tripod counts only the two heads that stand on arms; its top head stands on the stem, untied.
- **`ridesOf` is not changed.** No slot-keyed part declares `rides`, and every lamp head is tied, so mapping `shade.outside` → `shade` would read nothing.
- **The census:** 30 of the 33 rows with arms build runs: 13 on standing-chandelier, 4 on street-post "five", 2 on the twins and the candelabras, else 1. The parametric paths have no supplier row and are proved on drafts.
- **New: a stem typed taller under the arms** (the 4 bespoke rows whose stem is a stack under their arms). Each arm goes up as its start does, and its tied head and lights with it.
- Parity: 0 moved.

### Task 5: The lamp in the editor and on the build sheet

**Files:** Modify `app/(app)/catalog/appearance-modal.tsx`, `app/(app)/catalog/editor/scene-view.tsx`, `lib/build-sheet/derive.ts`, `lib/build-sheet/build-sheet.check.ts`, `lib/scene/pieces.check.ts` (the Bridge Rule's rows).

- [x] **Step 1:**
  - The editor's scene is built with `seams`.
  - The tree lists `גבעול` under `בסיס`.
  - The צורה card, part mode and מידות open on base, stem, finial and bulb where `turnable`, and on the arm where `rodable`.
  - "חזרה לפריט" and the inset work as on a candlestick.
- [x] **Step 2: The build sheet.**
  - A stem's turned card "גבעול ⌀ × h".
  - An arm's rod card with its words.
  - The check builds a traced lamp with a stem form and size and a wall lamp with an S arm.
- [x] **Step 3: Bridge Rule cases in `pieces.check.ts`.**
  - sami/16906 (pillar-column): its stem stack.
  - A traced parametric row: its stem with `seams`, its finial ball.
  - sami/46377 (hanging-arm): its arm run and the head tied.
  - sami/46246 (standing-chandelier): 13 runs, 13 heads.
- [x] **Step 4:** `npm run checks` — PASS. Commit — `feat(editor): the lamp's base, stem, finial, bulb and arm in the editor`.

**Built (2026-12-16): what the code found beyond the steps above.**

- **Only the editor's own 3D asks for `seams`.** The shape editor's underlay room, the product 3D dialog, the design shot and the build sheet keep the room's build, so the sheet shows a stem only once the row asks something of it (a form, a size, a finish), as the room builds it. The split is invisible, so the underlay looks the same either way.
- **The tree:** the lamp's `UNDER` gains `stem: "base"`, so גבעול sits one step in, right under בסיס (`check:editor-tree`).
- **What is at an arm's end:** `rodParts` listed only the parts that RIDE an arm (`PartDef.rides`), so a lamp's arm card would have said "ללא". `RodView.ends` now also lists the parts tied to that very run at its end (`tie.runs` exact, f = 1; a slot read as its part; the arm's own hangers aside). `RodView.heads` marks an end that only a tied head holds, and the part-mode drawing marks it with a dashed ring, not a candlestick's cup and candle: a lamp's shade may hang below the end as well as stand on it.
- **The build sheet needed no code.** `cardOf` already reads a sized stem lathe as "גבעול ⌀78 × 300" and the S arm's sweep as a square rod with its form words. The check proves both on sami/16914 and its wall draft.
- **The Bridge Rule's rows:**
  - sami/16906 builds NO stem. It is a glowing fabric cylinder (`shade.outside`) with a trim band, so the bespoke column checked is sami/46376 (double-drum), whose stem is a stack in the room and in the editor.
  - The traced row is sami/16914; 27 traced rows have a stem that only `seams` splits out.
  - On sami/46246, 15 runs carry a tie at f = 1, but two of those are the garlands' PREFIX ties to a tree's arms. The heads, tied to their run exactly, are 13.

### Task 6: 7a recorded, seen, opened

- [x] **Step 1: Headless** (the `headless-browser-check` skill), real rows:
  - a traced parametric lamp: stem → בלוסטר, then stem +10 cm, Ctrl+Z ×2;
  - its finial → חוד;
  - sami/16906's stem;
  - sami/46377's arm → S + reach.
  - Photo | before | after in `docs/qa/2026-12-16-part-shapes-7/`; console errors collected.
  - **The dev server:** a worktree under `.claude/worktrees` shares `node_modules` by a junction, and Turbopack cannot follow it (`turbopack.root`). `--webpack` fails on `lib/scene/parity.ts`'s `node:crypto` (since Plan 5). So the server runs from a sibling worktree with its own `npm ci`, as Plans 5–6 did (`../EventDesigner-part7`).
  - **The rows:** the dev supplier has no Sami / Kiss / Decor rows. Prefer a LOCAL Postgres (the `local-postgres` skill) with the suppliers seeded (`scripts/supplier-seed.ts all`), so nothing touches develop. If that seed cannot run locally, ASK before a throwaway studio on develop (the `live-data-changes` skill: backup first, delete after, compare value by value).
- [x] **Step 2: Record it.**
  - The long form under a new bold title in `docs/decisions/catalog-shapes-and-editor.md` and `docs/decisions/scene-part-shapes.md`.
  - One line in each rule file.
  - `npm run check:context-budget`.

**Built (2026-12-16): what the run found.**

- **The server.** `--webpack` from the worktree serves `/login` and `/catalog`, but the item editor's chunk fails on `node:crypto`, as this plan foresaw. The sibling worktree (`git worktree add --detach ../EventDesigner-part7 HEAD`, `npm ci`, plain `next dev`) served everything.
- **The rows:** Sami's 457 rows were seeded `--no-photos` into a throwaway embedded Postgres on 55447. Nothing touched develop and nothing was saved. Without photos, the sheet is before | after, with no photograph column.
- **The plan's sami/16906 builds no stem** (Task 5's note), so the bespoke stem shot is sami/46376 (double-drum).
- **Two misses were the script's, not the app's:**
  - Ctrl+Z pressed in a focused number field is the field's own undo;
  - "זרוע" also matched the row's own name, so the click picked the root.
- **Seen:**
  - the stem → בלוסטר and +10 cm; two Ctrl+Z steps take back the size, then the form;
  - the finial → חוד, part mode, חזרה לפריט;
  - the column's stem;
  - LISA's arm → S, reach +10 cm (the shade moves 103 mm on its bearing, 0 mm up), and part mode's ring with "בקצה: אהיל · נורה";
  - no console errors. Ten shots are in docs/qa/2026-12-16-part-shapes-7/.
- **Recorded:** "LAMP, CHAIR, VASE — the remaining parts" (catalog-shapes-and-editor) and "The lamp's stem, finial and arms in the passes" (scene-part-shapes). To fit the editor's rule file under its 12 KB, five old titles there lost their spec paths and quotes. Those moved into the entries' bodies, and the titles changed alike in both files.
- [ ] **Step 3: Open 7a** — ASK Ravid before pushing. The PR targets 6b's branch, and its body lists the merge order #60 → #62 → 7a → 7b → 7c.

# 7b — Chair

### Task 7: Legs are runs — read from the seat down

**Files:** Modify `lib/catalog/part-registry.ts` (`PartDef.from`), `lib/scene/rod-forms.ts` (`fromTopAny`, `endsOf` / `radiusOf` for boxes and lathes), `lib/scene/chairs.ts`, `lib/scene/rod-forms.check.ts`, `lib/scene/product-parts.check.ts`.

- [x] **Step 1: The checks first.**
  - `rodRuns` on every Kiss row finds one run per leg — australian 2 (front) — each starting at its top (z > its end's).
  - An upright box reads its height, a `timberBeam` its tilted axis, napoleon's and madonna's lathe legs their axes.
  - Every candlestick and chandelier run reads as before (`check:scene-rod-forms`, parity).
  - On the parametric chiavari / crossback / folding / `posts()` / wishbone, the rear leg is its own `legs` primitive to `seatBottom` and the post above is `frame`.
- [x] **Step 2: The registry.** `legs: { …, from: "top" }`; `fromTopAny(piece)` is cached per key.
- [x] **Step 3: The ends.** `endsOf` for a box whose `tiltDeg` is set or whose `h` exceeds its `w` and `d`: along its height, the `rod()` convention. `radiusOf` gives such a box half its thinner plan side, and an upright lathe its widest. Horizontal box arms are unchanged.
- [x] **Step 4: Runs** — `run: String(i)`, legs in a fixed order (front-start, front-end, back-end, back-start), on:
  - `legs()` (both branches) and every style's front legs;
  - the split rear posts;
  - `chiavariBase`, napoleon, art-deco, australian's front legs, `bentwoodUnderSeat`, viking, vegas, belmond, madonna, romeo, saint-tropez, bamboo-folding, versailles.
- [x] **Step 5: Ties.**
  - A leg's glide, ferrule or ball foot `tie { piece: "legs", runs: id, at: 1 }`.
  - Bistro-paris's ferrules move OFF the run into a tie.
  - Stretchers and rungs tie at their fraction to the legs they join.
- [x] **Step 6:** Run `npm run check:scene-rod-forms && npm run check:scene-product-parts && npm run check:item-parity && npm run typecheck` — PASS, 0 moved. If any check hashes a parametric chiavari-family chair (`check:tableware`, `check:scene`), say which and why the split is invisible before re-baselining THAT check, never `check:item-parity`. Commit — `feat(scene): a chair's legs are runs, read from the seat down`.

**Built (2026-12-17):**
- **Runs and ties are FOUND, not named per recipe.** `namedLegs` (lib/scene/chair-legs.ts) reads each finished chair build once: a `legs` primitive at least 0.4 of the longest one's length is a leg; its run is `l:<i>`, clockwise from the −x side (front −x, front +x, back +x, back −x — an angle key from the left, so a wide chair cannot start on its front +x). The parts it meets below the top are tied: on one leg exactly (a glide, a ferrule, a ball foot at f 1 — 28 on the Kiss rows); between legs to `l`, all of them. Reason: 36 recipes build legs six ways, and a per-recipe `run` would have meant touching each; one reader holds them to one rule, and `check:scene-product-parts` asserts it on all 26 rows.
- **`Part.tie.near`** (new, non-visual): a stretcher is a tube laid about the body's origin, so its `at` is no point of it and the angle round the legs' centre was read at the centre itself. `near` is where it meets the legs; `turnPart` (items.ts, floor-kinds.ts), `flipPart` and part-sizes' `raised` move it as they move `from`.
- The run ids are `l:<i>`, not `String(i)`, so the legs share a prefix for the stretchers' ties. `levelOfRun` would read `l` as a level; a chair has no `arrange`, so nothing asks.
- Split posts: `rearLeg` in chairParts (chiavari, crossback, folding — at `seatZ − 24`, where its slats start — `posts()` for ring / loops / scroll / pad / napoleon / lattice, and wishbone's two side posts, which makes six legs). A tapered post keeps its taper across the joint (`roundPost`). `check:tableware` and `check:scene` did not move; `check:items` counted the chiavari's cylinders and the pad's thin posts, restated by part. `check:scene-pieces` said "a chair has no arms to reshape"; now its one rod part is its legs.
- Known: a stretcher between legs of different lengths (viking's rear leg rises to the arm) is read at ONE fraction of each. A stretcher moves whole, so it does not stretch when the legs splay. A foot ring round all four stays.
- From this commit the editor finds the legs' runs and shows their rod card (`rodable`); Task 8 gives it its gallery and its plane.


### Task 8: Legs take a line, a section, a thickness and a splay

**Files:** Modify `lib/scene/rod-forms.ts` (the outward plane; R11 for `from: "top"`), `lib/catalog/part-forms.ts` (LEGS, `reshapeable("chair", "legs")`), `lib/catalog/part-sizes.ts` (legs: `reachMm`), `lib/scene/rod-forms.check.ts`, `lib/scene/product-parts.check.ts`.

- [x] **Step 1: The checks first.** On all 26 rows and on the parametric styles, for every LEGS tile, a drawn line, `square` and `round` sections, a 25 → 15 mm taper and a 6 cm splay:
  - every foot stays within 2 mm of its height as built;
  - every glide stays on its foot (≤ 1 mm);
  - every stretcher stays on its tie;
  - the seat's, the back's, the cushion's and the skirt's envelopes are unchanged;
  - four splayed legs point OUT, each in its own plane.
- [x] **Step 2:** The outward plane for an upright run whose siblings are all upright (G8). `turnOf` turns a `from: "top"` part's upright run by s, not |s|. The LEGS gallery. `sizeFieldsOf("chair", "legs")` = `["reachMm"]`.
- [x] **Step 3:** Run `npm run check:scene-rod-forms && npm run check:part-sizes && npm run check:scene-part-sizes && npm run check:scene-product-parts && npm run check:item-parity` — PASS. Commit — `feat(scene, catalog): a chair's legs take a line, a section, a thickness and a splay`.

**Built (2026-12-17):**
- **A splay is a SHEAR, not a turn.** A similarity (Plan 3's s) lifts a foot that is already out by k × its reach: bentwood's ~25 mm reach would rise 3.5 mm. For a part read from the top, `rodTurns` gives s = [1, k], k = (typed − Eh) / −Ez off the longest leg, and `turnedLine` moves each point h − k·z at its own height. Every foot of every leg stays on the floor exactly, and the longest leg reaches the typed value.
- **The splay is the LONGEST leg's reach** (R13, as for arms), absolute: a row whose legs already splay 47 mm (nairobi, safari) typed to 60 comes out 13 mm. The check types "its reach as built + 60".
- **An upright leg always reads its plane out from the axis**, not only when every sibling stands upright as G8 had it. Under R18 an upright front leg would borrow a raked rear leg's plane and splay backwards. Arms keep R18.
- **A drawn line keeps the foot on the floor** (`footHeld`): its height is scaled about the leg's top so its end lands at the built foot's height. Gallery tiles end on the foot already.
- **מסובבת is a straight tile that carries beads** (`RodPreset.ornament`, read through `rodOrnamentOf`; the form's own ornament wins, a drawn line has none of the tile's). Without them it would be ישרה twice.
- Checked on 26 rows + 16 parametric styles × 11 shapes (5 tiles, a drawn line ending off the foot, square, round, 25 → 15, a 6 cm splay, sabre + splay): every top where it was, every foot within 2 mm of its height (it is exact), every glide on its foot, every stretcher among its legs' moves, the seat, back, back fill, cushion and skirt byte-equal, every foot out along its own plane. X-frames (versailles, bamboo-folding) splay front and back in their side frames.


### Task 9: The legs' height is the seat height

**Files:** Modify `lib/catalog/chair.ts` (`legHeightEdit`), `lib/catalog/chair.check.ts`, `lib/scene/product-parts.check.ts`.

**Interfaces:**
```ts
/** The row with its seat at `seatMm` and its height moved by the same Δ (G9) — null when nothing changes. */
export function legHeightEdit(product: Product, seatMm: number): { appearance: MapAppearance; dimensions: Product["dimensions"] } | null;
/** The seat's height as the recipe lays it (the grey value): chair.seatMm, else min(450, h · 0.5). */
export function seatHeightOf(product: Product): number;
```

- [x] **Step 1: The checks first.** On all 26 rows, +15 cm and −5 cm:
  - the feet unmoved;
  - the seat, the back and the top moved by Δ (±1 mm on the seat);
  - a cut seat and a medallion back still inside their envelopes;
  - the skirt on its seat;
  - a seat under 20 cm, or a height under seat + 12 cm, clamped;
  - the same seat height → null.
- [x] **Step 2:** Write it.
- [x] **Step 3:** Run `npm run check:chair && npm run check:scene-product-parts` — PASS. Commit — `feat(catalog): a chair's legs are as tall as its seat — the height moves with it`.

**Built (2026-12-17):**
- The recipe's seat rule moved to `seatZOf(h, design)` in lib/catalog/chair.ts (lib/catalog never imports the builder); chairParts reads it, so the grey value and the build cannot drift apart. Same expression, parity 0 moved.
- A seat stored past its chair's room (seatMm > h − 12 cm) moves from where it STANDS (h − 12 cm), so the edited row's seat is the typed one.
- The new height is rounded to whole mm, so the top moves by Δ ± 0.5 when the old seat was a half (h · 0.5 of an odd height).
- On all 26 rows, +15 and −5 cm: feet unmoved (≤ 0.2 mm, saint-tropez), seat, back and cushion by Δ exactly, the top by Δ (versailles 148.8 / −49.5 — its scissor beams lean further), a cut seat and a medallion back inside what they were cut from.
- Known: only saint-tropez (2 rows) builds a skirt from `chair.skirt`; the other 24 models ignore it. That is so before this plan too.


### Task 10: Every placed chair takes every pass

**Files:** Modify `lib/scene/part-forms.ts` (`formsRequest`), `lib/scene/cut-forms.ts`, `lib/scene/tables.ts`, `lib/scene/build.ts`, `lib/scene/stage.ts`, and their checks (`check:tableware`, `check:scene-cut-forms`).

- [x] **Step 1: The checks first.** A chair with sabre legs, a 6 cm splay, a medallion back, a round seat and a straight skirt:
  - round a table, in rows and on a banquette, it builds the SAME parts as alone (its body's parts, compared after placing);
  - no forms → the SAME request object.
- [x] **Step 2:** `formsRequest` replaces `cutRequest` at the three call sites (tables.ts 373, build.ts 160, stage.ts 212).
- [x] **Step 3:** Run `npm run check:tableware && npm run check:scene && npm run check:scene-cut-forms && npm run check:item-parity && npm run typecheck` — PASS. Commit — `fix(scene): chairs round a table, in rows and on a banquette take every pass — legs, sizes, the skirt on a cut seat`.

**Built (2026-12-17).** `formsRequest(r, kind, { forms, sizes })` (lib/scene/part-forms.ts) runs `withForms` over one request and hands back the SAME object when nothing is stored; `cutRequest` is gone. `ChairSpec`, `StageChair` and `stageOpts` carry `sizes` (`storedSizes`, memoised per appearance and style). The check (`check:scene-cut-forms`, G10) builds the fixture with its chair row reshaped (dining: a chiavari has no `back` piece, its back is frame), each placing in a scene of its own — the collector merges chairs of one key into one body, tagged as the first — and asks for the SAME key, parts and material as the row alone: 26 chairs round the tables, 10 in the rows block, 5 on the banquette. Dropping `sizes` from the ring fails it.

### Task 11: The chair in the editor; 7b recorded, seen, opened

- [x] **Step 1: The editor.**
  - The legs card: the LEGS gallery, section, thickness, "פישוק (ס״מ)", and in מידות "גובה המושב (ס״מ)" (`legHeightEdit`, ONE `hist.set`).
  - On australian, the line "הרגליים האחוריות הן חלק מהמסגרת".
  - `frame` shows its finish only (G8).
- [x] **Step 2: The build sheet.** The legs as one bent rod, ×4. The check builds kiss/chiavari with sabre legs.
- [x] **Step 3: Bridge Rule cases** in `pieces.check.ts`: kiss/chiavari (4 tube legs), kiss/versailles (tilted beams), kiss/napoleon (lathe front legs), kiss/australian (2).
- [x] **Step 4: Headless.**
  - kiss/chiavari: legs → סייבר, splay 4 cm, seat height 60, undo ×3;
  - kiss/belmond: a round seat with the legs reshaped;
  - a table of the reshaped chair in /studio's 3D card (a throwaway studio — ask first, as in Task 6).
- [x] **Step 5:** Record (as Task 6 Step 2). `npm run checks`. ASK before pushing 7b (base: 7a's branch).

**Built (2026-12-17).**
- **The editor.** The legs card speaks a leg's words (`fromTopAny`: צורת הרגל, עובי למעלה / למטה). מידות gives "גובה המושב (ס״מ)" first: `seatDraft` (part-size-edit.ts) writes `chair.seatMm` and the item's height in ONE `hist.set`. Then "פישוק (ס״מ)", the longest leg's absolute reach, 0 allowed (`cleanSizes`).
- **A splay grows nothing.** `sizedDraft` skips part-fit for a part read from the top. Part-fit grew a 45 × 50 chair to 50 × 56 for a 6 cm splay, and the recipe re-laid a wider seat from that box.
- **Part mode draws the leg SHEARED** as the rod pass shears it (`sizedArmFrame(…, shear)`); its end drag writes the splay alone. The start line read "מתחילה בהגוף" since Plan 2; it now reads "בגוף".
- **The build sheet.** A sweep's ends are closed FLAT (lib/build-sheet/solids.ts). The capsule balls had put an upright leg 12.5 mm under the floor: a 900 chair read 912, and any size edit grew it 2 cm.
- **Legs on the sheet.** Dining legs are ONE rod ×4. kiss/chiavari is ×2 + ×2, which is true to the build: its rear legs rake back 27 mm against its front legs' 14.
- **Bridge Rule.** In `pieces.check.ts` (chiavari, versailles, napoleon, australian), every foot is on the floor after sabre + 40 mm.
- **Seen.** See docs/decisions/catalog-shapes-and-editor.md (7b) and docs/qa/2026-12-16-part-shapes-7/t11-*. Kiss rows were seeded into the throwaway LOCAL Postgres with a throwaway studio, so develop was untouched. No console errors.
- **Parity:** 773 scenes, 0 moved.

# 7c — Vase

### Task 12: The vase's foot — registry, seam, recipe-laid keys

**Files:** Modify `lib/catalog/part-registry.ts`, `lib/catalog/part-fields.ts`, `lib/catalog/part-forms.ts` (`recipeLaid`), `lib/scene/part-forms.ts`, `lib/scene/items.ts`, `lib/scene/parity.ts` (`vesselAsBuilt`), `scripts/part-fields.check.ts`, `lib/scene/product-parts.check.ts`. Create `lib/catalog/vessel-edit.ts`, `lib/catalog/vessel-edit.check.ts` (`check:vessel-edit`).

- [x] **Step 1: The checks first.**
  - `footSeam` finds a foot on the 44 rows with the floor ≥ 0.12 and none on the 34 flat ones.
  - With `seams`, the joined and split outsides give the same radius at every height (≤ 0.1 mm), and the inside is the SAME lathe.
  - Without, the SAME build.
  - `withForms` leaves `body`, `foot`, `rim` to the recipe: a `foot` stack is never reshaped by the turned pass.
  - `foot` GLASSY, proven by its own finish.
- [x] **Step 2:**
  - The registry (`foot`, parent `body`), the finishes, `recipeLaid`.
  - The split in `vaseBody` (G1, G11).
  - `vesselAsBuilt` on `body.outside`: the clean outer line in fractions, the floor share, the wall share, the open bottom, the foot seam.
- [x] **Step 3:** Run `npm run check:part-registry && npm run check:part-fields && npm run check:vessel-edit && npm run check:scene-product-parts && npm run check:item-parity && npm run typecheck` — PASS, 0 moved. Commit — `feat(scene): a vase's foot — split out of its body where the row asks for it`.

**Built (2026-12-17).**
- **The foot's parent is the body's OUTSIDE, not `body`** (`{ key: "foot", parent: "body.outside" }`).
  - Decor's footed rows keep their relief on `body.outside`: DSJ0231's ribs are `finishes["body.outside"].relief`.
  - Under `body`, a split foot would have lost that relief and the outside's colour, and the editor's view would differ from the room on every such row.
  - Cut from the outside, the foot IS the outside (`VesselLook.foot`, the same object) until it says something of its own.
  - The tree still draws רגל under גוף (`UNDER.vase`).
- **The split cannot be seen, relief included** (`Part.whole` → `LatheRelief.frame`). 39 of the 44 footed rows are pressed, so a plain split would have moved every rib.
  - Each half carries the one lathe's frame (lowest z, height, widest r).
  - `withGlass` presses each half in that frame, judges `GLASS_MIN_SHARE` by it, and lays each band and the bead ring once, by the half it falls on.
  - The rim band and the lip's scallop go to the upper half alone.
  - The geometry reads the frame (`reliefLathe`; it is in the geometry key).
  - `check:scene-geometry` proves two halves are EXACTLY the whole with the seam's ring: 0 points missing or extra, for ribbed with a scalloped lip, cut and hobnail.
  - A foot's own relief is pressed in the whole's frame too, so its zones are fractions of the vessel, as the rows author them.
- **The floor is one rule.** `vesselFloor` (lib/catalog/vessel-edit.ts) is `vesselInside`'s floor, moved verbatim. `footSeam` and `splitAtSeam` cut there.
- **A foot only on a TRACED vessel.** A parametric bowl's floor (0.15) and urn's (0.18) are a thick bottom, not a foot.
- **`recipeLaid` keeps forms AND sizes off the passes.**
- **Moved to Task 13:** `vesselAsBuilt`, with the body's view that reads it.
- **Checks:** `check:scene-product-parts` covers 44 split / 34 not, the room unsplit, radius ≤ 0.1 mm, the inside the SAME, relief and frame per half, and a constructed DSJ0231 with a rim band, two bands and a bead ring (15 parts, each once). `check:vessel-edit` covers the rules.
- **Parity:** 773 / 0 moved.

### Task 13: Body and foot forms, laid by the recipe

**Files:** Modify `lib/scene/items.ts` (`vaseBody`), `lib/catalog/part-forms.ts` (VESSEL, FOOT; `reshapeable("vase", …)`), `lib/scene/pieces.ts` (the body's view: `turnableParts` reads `body.outside` as `body`, its outline from `vesselAsBuilt`), `lib/scene/items.check.ts`, `lib/scene/product-parts.check.ts`.

- [x] **Step 1: The checks first.** On all 78 rows, for every VESSEL tile and a drawn outline (and every FOOT tile on the 44):
  - the outside follows the form in the body's envelope;
  - the inside stands inside it by at least half the wall at every height;
  - the lip is open, the floor at its share, an open bottom open, the oval oval;
  - every lathe's `relief` (kind, count, depth, rim, zMin, zMax) equal to before;
  - a rim band and beads still on the lip;
  - the materials unchanged.
- [x] **Step 2:**
  - `vaseBody` lays `turnedProfileOf("vase", "body" | "foot", form)` in place of the traced line's part, then builds as today.
  - VESSEL tiles from `VESSEL_PROFILES`' outer lines as unit profiles; FOOT tiles.
  - The editor's view of the body from `vesselAsBuilt`.
- [x] **Step 3:** Run `npm run check:item-scene && npm run check:glass && npm run check:scene-product-parts && npm run check:item-parity && npm run typecheck` — PASS. Commit — `feat(scene): a vase's body and foot take a turned shape — the walls, the lip and the relief kept`.

**Built (2026-12-17).**
- **The recipe lays the forms.** `laidVessel` (lib/catalog/vessel-edit.ts) draws each form in its part's envelope AS BUILT:
  - the body from the seam (or the bottom) to the lip;
  - the foot from the bottom to the seam;
  - r 1 = that part's widest as built.

  The two meet on one ring, or on a ledge between their rings. `vaseBody` then builds the vessel exactly as before.
- **The floor is HELD at its as-built share** (`floorShare`) whenever a form is laid. A stem drawn into the body never lifts it, so the foot's seam stays where it was.
- **The VESSEL tiles are `VESSEL_PROFILES`' outer lines** (exported; the check holds them together). FOOT tiles: דיסק · מדרגה · חצוצרה · כפתור.
- **What the editor reads.**
  - `Part.vesselAsBuilt` on the outside: the body's clean line as built, as fractions, and its widest in mm.
  - `turnableParts` offers the outside as `body`: its card, its "לפי הציור" and part mode read the vessel, not the lathe's closed bottom and lip.
  - The foot is an ordinary stack, its r 1 held by `stackR`. A form laid moves neither scale.
- **An oval vessel offers no form card** (`turnedStacks` reads no oval). A form stored on an oval still builds, and stays oval.
- **Checks:** `check:scene-product-parts`, 766 builds: 7 forms × 78 bodies, 5 × 44 feet. Each keeps the form (≤ 0.05 mm), the inside ≥ half a wall in, the lip, the floor, an open bottom, the oval, the height, the relief, the materials and the bands, plus the editor's envelopes.
- **Parity:** 773 / 0 moved.

### Task 14: Vase sizes — the foot moves the vase; the rim

**Files:** Modify `lib/catalog/part-sizes.ts`, `lib/catalog/vessel-edit.ts` (`vesselHeightEdit`), `lib/scene/items.ts` (`vaseBody` reads `sizes.foot`; `withGlass` lays the rim's form and height), checks.

- [x] **Step 1: The checks first.**
  - `sizeFieldsOf("vase", "body")` = []; `foot` = height and ⌀; `rim` = height.
  - A foot typed 4 cm taller / 2 cm shorter: the body's own height kept, the item's height ±Δ in the same edit; flowers in it (a table with the vase as their vessel) on its rim ±1 mm.
  - A foot ⌀ past the body grows the item (part-fit).
  - The rim's tile and height on the one rim row.
- [x] **Step 2:** Write them.
- [x] **Step 3:** Run `npm run check:part-sizes && npm run check:part-fit && npm run check:vessel-edit && npm run check:tableware && npm run check:scene-product-parts && npm run check:item-parity` — PASS. Commit — `feat(scene, catalog): a vase's foot takes its height and ⌀ — the vase moves with it; the rim its shape`.

**Built (2026-12-17).**
- **The sizes a vase takes** (`sizeFieldsOf`): the body none, the foot its height and ⌀, the rim its height. A stored body size is dropped on save and on read.
- **The recipe lays the foot's size, after its form** (`sizedVessel`, lib/catalog/vessel-edit.ts, called by `vaseBody`):
  - the foot's heights are remapped from [bottom, seam] to its typed height (at most `FOOT_SHARE_MAX` 0.9 of the item);
  - the body's heights go to the rest, so its own height in mm is kept;
  - the foot's radii scale by its typed ⌀ over its widest AS BUILT;
  - the floor is HELD on the foot, and the seam is where the foot was typed, even under `FOOT_SHARE`, so a short foot stays a part.
- **A ledge on the seam belongs to the WIDER part** (`splitAtSeam`). A foot made wider than the body's ring shows the ledge as its own top; a narrower one leaves it as the body's underside. The cut is at the narrowest point on the seam.
- **The item's height moves with the foot** (`vesselHeightEdit`, through `sizedDraft`'s `footMoved`), in ONE `hist.set`:
  - a typed foot: the item's height + Δ;
  - cleared: (h − F) / (1 − share), the height that builds the kept body on the foot as built.
  `vesselFootShare(product)` (lib/scene/items.ts) reads the foot's as-built share off the row in its own shade, as `vaseBody` does.
- **DEVIATION: the foot's ⌀ grows nothing (G13 said part-fit grows the item).** The traced line is shares of the box's radius, so a wider box re-lays the whole vessel wider, the body with it (R12). The foot stands past the box, as a splayed chair's feet do (G9). Nothing of a vase goes through part-fit: `sizedDraft` returns before it for the vase. **For Ravid.**
- **Flowers stay under the rim.** `vesselRimShare` reads a typed foot, so the flowers stand a tenth of the vessel AS BUILT under the rim, not a tenth of the new height. It is the one number tables.ts and build.ts lift them by. The check reads that number on every edit (± 1 mm): no table scene, since no check dresses a table with a vase.
- **The rim.**
  - The RIM tiles (מגולגלת · שטוחה · חרוזים) are SECTIONS, not lines from the axis: closed loops in the band's unit square, inside-bottom → outside → top → inside.
  - `withGlass` lays the section as a lathe in the band's envelope (`GlassReads.rim`, read by `itemBody`): as wide as the bead, its typed height grown DOWN from the lip, following the wall, in the band's metal.
  - A height with no form lays the as-built bead (`RIM_ROLLED`).
  - Only the LIP band takes the form and the size. J23343-A's two gold rings on its foot are tagged `rim` too (`bandPiece`, as before plan 7) and stay tori.
- **For Task 16, from the rim:**
  - The size card must read the rim's height off the lip band, never off the `rim` stack, which spans from the foot's rings to the lip.
  - The card must draw the RIM tiles as sections, and offer no "משלכם" and no part mode: part mode draws a line from the axis.
- **Fixed on the way: `check:part-forms` had failed since Task 13.** It asserted the vase was not reshapeable. It now holds the vase's body, foot and rim, puts the VESSEL and FOOT tiles under the gallery rules, and checks the RIM sections as counter-clockwise loops. From here on, the whole `npm run checks` runs before each commit.
- **Checks:**
  - `check:vessel-edit`: the remap, the ⌀, the ledge, `FOOT_SHARE_MAX` and `vesselHeightEdit`.
  - `check:part-sizes`: the vase's fields.
  - `check:scene-product-parts`:
    - `vesselFootShare` = the room's foot on all 44 rows;
    - 87 edits of +4 / −2 cm, each ONE edit: the foot its height, the body and its inside lifted by Δ (≤ 0.6 mm), the flowers ± 1 mm, cleared back ± 1 mm;
    - the ⌀ ×0.8 / ×1.3 / ×4, which grows nothing;
    - a flat vase unmoved;
    - the 3 rim tiles and two heights on J23343-A;
    - a rim on a vase with no band building nothing.
- **Parity:** 773 / 0 moved. `npm run checks`: 288 / 288.

### Task 15: Handles

**Files:** Modify `lib/scene/items.ts` (`urnHandles`: `run`), `lib/catalog/part-forms.ts` (HANDLE; `ROD_GALLERY.vase.handles`), `lib/scene/rod-forms.check.ts`, `lib/scene/product-parts.check.ts`.

- [x] **Step 1: The checks first.** On a parametric urn draft:
  - two runs;
  - every HANDLE tile, a drawn line, a section, a thickness, a reach and a rise sweep both;
  - each sweep starts and ends on the body (≤ 1 mm);
  - no parity row moves.
- [x] **Step 2:** Write it. Commit — `feat(scene): a vase's handles take a line`.

**Built (2026-12-17).**
- **`urnHandles` names each side's 33 beads a run**, "0" (+x) and "1" (−x). `run` is non-visual, so the urn as built is the same.
- **Handles go through the ordinary rod pass**, not `recipeLaid`: every run of a reshaped key becomes one sweep, and a reach and rise turn it (Plan 3).
- **The chord runs from the shoulder UP and IN to under the lip.** Its bearing is the chord's own on the plan, toward the axis, so the frame's +y, "up" off the chord, points OUT and up, away from the body.
- **The HANDLE tiles all bow to +y:** C · אוזן · S · לולאה. אוזן and לולאה overhang the chord, which ROD_X allows.
- **A typed reach and rise move the handle's top end with no regard for the body's line.** With a reach and rise typed, the end can stand off the neck, or in it. That is Plan 3's arm rule as the plan asked; flagged in the PR.
- **Checks:** `check:scene-product-parts` on an urn draft, 250 × 400:
  - two runs of 33 beads, both ends on the body within a bead;
  - 8 edits: 4 tiles, a drawn line, a square section, a taper and a reach and rise. Each gives 2 sweeps in the handles' finish, starting on the shoulder (≤ 1 mm) and ending under the lip (≤ 1 mm), or at the typed end (60 in, 160 up ±1 mm);
  - each handle's middle clear of the body by more than its thickness (it bows OUT);
  - the two sides mirrored, 7 distinct lines, nothing else moved.

  `check:part-forms` covers the HANDLE gallery's rules. The urn checks are in product-parts, not rod-forms.check: that is where the room builds through `itemScene`.
- **Parity:** 773 / 0 moved. `npm run checks`: 288 / 288.

### Task 16: The vase in the editor and on the build sheet

- [x] **Step 1: The editor.**
  - The body's צורה card (VESSEL) and part mode on the vessel's outer line.
  - The foot's card and מידות (with the item's height Δ).
  - The rim's card where built; the handles' rod card where built.
  - The tree: `רגל` under `גוף`.
- [x] **Step 2: The build sheet.** A reshaped vessel: its form's words, ⌀ × h, its wall, its foot. Handles ×2.
- [x] **Step 3: Bridge Rule cases** in `pieces.check.ts`:
  - decor/DSJ0231 (footed, floor 0.64);
  - decor/VZ1441 (zoned relief);
  - the oval row;
  - the rim-band row;
  - a hurricane with `openBottom`.
- [x] **Step 4:** `npm run checks` — PASS. Commit — `feat(editor): the vase's body, foot, rim and handles in the editor`.

**Built (2026-12-17).**
- **The editor needed almost nothing new for the body and the foot.** The turned card, part mode and the size card already read `reshapeable`, the gallery and `sizeFieldsOf`.
  - Part mode on the body draws its outer line between the floor and the lip: on DSJ0231, 5.9 × ⌀10 cm.
  - The foot's מידות says what an edit did to the item, under the fields: "גובה הפריט השתנה ל־N ס״מ: הגוף נשאר בגובהו" (`footMoved`'s words, the chair's seat pattern).
- **The rim's card draws SECTIONS** (`PartFormCard section`): each tile is the cut through the ring, drawn twice, mirrored across a gap, as both sides of the opening look.
  - "לפי הציור" draws the bead.
  - `takesSection("vase", "rim")` gives no "משלכם" tile and no part mode, since part mode draws a line from the axis. `cleanForms` drops a drawn `profile` on it, on save and on read.
- **A vessel's relief bands are the lathe's they sit on** (vase only). They used to be tagged `rim` with the bead ring (`bandPiece`). They never wore the rim's finish, so nothing in the room changes: parity 773 / 0. What changes is picking and the card: J23343-A's two gold rings on its foot are the foot's in the editor, `body.outside`'s in the room, and the rim is the band at the lip alone. Its size card reads that band (2.2 mm).
- **The build sheet** (`derive.ts`):
  - a vessel's outside takes the BODY's form words (its form key is `body`, not its piece's) and states its wall: `Part.vesselAsBuilt.wallMm`, "דופן 2.2 מ״מ";
  - the foot is "רגל" with its form ("מדרגה");
  - shaped handles are one rod ×2.
  - Handles AS BUILT are still the urn's 33 beads a side, so the sheet counts them as beads, as before. Only a reshaped handle is a rod.
- **Bridge Rule cases** (`check:pieces`), with the share and turnables, the envelope and one build each:
  - decor/DSJ0231: footed, floor 0.64;
  - decor/VZ1441: its relief zoned 0.06–0.9, kept under a cylinder;
  - decor/J251008, the oval: no body card; a bowl form stays oval;
  - decor/J23343-A: the rim band, under 8 mm high, on the item's top; three beads make one lathe;
  - decor/YZ100-8-30, a hurricane open both ways: a body and no foot; a trumpet stays open to the floor;
  - the parametric urn's handles: two copies.
- **Seen in headless Chrome** (Task 17 Step 1, below).
- **Parity:** 773 / 0 moved. `npm run checks`: 288 / 288.

### Task 17: 7c recorded, seen, opened

- [x] **Step 1: Headless.**
  - decor/DSJ0231: body → אמפורה, foot → מדרגה, foot +3 cm, Ctrl+Z ×3;
  - decor/VZ1441: the body reshaped, its zoned relief seen.
  - Photo | before | after.

**Seen (2026-12-17)**, on decor's rows seeded into a throwaway local database, never saved, 0 console errors:
- **DSJ0231:**
  - body → אמפורה: part mode drew the amphora on the body's 5.9 × ⌀10 cm;
  - foot → מדרגה, then its height 11 → 14: the item went 17 → 20 and the card said "גובה הפריט השתנה ל־20 ס״מ: הגוף נשאר בגובהו";
  - Ctrl+Z ×3 stepped back through the foot's height, the foot's tile and the body's tile, to the glass as built at 17.
- **VZ1441:** a flattened bowl, its flutes on its base. As גליל the body is a cylinder, and the flutes stay where they were.
- **J23343-A's rim:**
  - the section tiles (מגולגלת · שטוחה · חרוזים), with no משלכם and no part mode;
  - חרוזים at the bead's own height: a fine gold line;
  - חרוזים at 2 cm: three gold bands growing down the wall from the lip.
- **DSJ0231's ידיות (none built):** "החלק לא נבנה בעיצוב הזה", and the finish only, as for any absent part.
- **Fixed on the way (76f9d522):** the rim's built height, 2.2 mm, read "גובה 0 ס״מ · מחושב". The size card's readouts now give a part under half a centimetre to one decimal ("0.2"). What is TYPED stays whole ס״מ (CLAUDE.md), so the finest typed rim is 1 cm; a finer one is the bead's own height, with no height typed.
- [x] **Step 2: Record it.**
  - The decisions and rule lines.
  - Spec §5 step 9 → "Built in Plan 7 (PRs …)". Step 8 → "the library — Plan 8".
  - `npm run check:context-budget`.

**Recorded (2026-12-17).**
- docs/decisions/scene-part-shapes.md: "The vase's body, foot, rim and handles in the passes", with its line in the rule file.
- docs/decisions/catalog-shapes-and-editor.md: "7c — the vase", under "LAMP, CHAIR, VASE".
- The editor's rule file was at 11,995 of its 12,000 bytes. The vase's line is paid for by its ruling IDs (R…, C…, T…, L8, P7) and two "the user asked" reasons, all of them in the long form, and by the 7a line's list of which lamp parts are turned, now "where `reshapeable` (by kind and part)". It stands at 11,996.
- The screenshots are in docs/qa/2026-12-16-part-shapes-7/ (`*t16-*`).
- [ ] **Step 3:** ASK before pushing 7c (base: 7b's branch).

---

## Not in this plan

- **The forms library** (spec step 8, "מהספרייה שלכם", "שמירה גם בספרייה") — Plan 8.
- **"+ חלק" for:**
  - a lamp's finial or arm: no switch builds them, so 6b's rule offers none;
  - handles on a TRACED vase: fitting a loop to a photographed profile is a recipe of its own.
- **A chair's frame** as a shape; the rear legs of australian and the hoop that makes them.
- **Sides or pleats on a vase:** a faceted or fluted vessel stays a relief (finish), as today.
- Forms per shade; a form as a 3D upload; lantern panes and roofs (spec §7).

---
paths:
  - "lib/scene/sweep*"
  - "lib/scene/part-forms*"
  - "lib/scene/part-sizes*"
  - "lib/scene/rod-forms*"
  - "lib/scene/hung-floor*"
  - "lib/scene/cut-forms*"
  - "lib/scene/stone-parts*"
  - "lib/scene/shell-*"
  - "lib/scene/pieces*"
  - "lib/scene/candle-levels*"
  - "lib/scene/level-heights*"
  - "lib/catalog/chandelier-levels*"
  - "lib/catalog/arrange*"
  - "components/scene/scene-geometry.ts"
  - "lib/build-sheet/solids.ts"
  - "lib/build-sheet/derive.ts"
  - "lib/catalog/infill*"
  - "lib/element/infill*"
  - "lib/scene/infill-parts*"
  - "app/*/catalog/editor/infill-drawing.tsx"
---

# Part shapes in the 3D scene

How a catalog part's own shape and typed size reach the 3D builder: the rod pass's `sweep`, the size pass, the cut pass (stones, holes, bevels) and the shell pass, all run by `withForms` (lib/scene/part-forms.ts). Every rule of `scene-3d.md` holds here too; the editor side of part shapes is `catalog-shapes-and-editor.md`. This is the short form: each rule's reasoning and history is in `docs/decisions/scene-part-shapes.md` under the same bold title — Grep for the title there and read that entry before changing the code it covers.

- **Part `sweep` — a rod along a line (2026-12-11, part shapes Plan 2).** `sweepTriangles` (lib/scene/sweep.ts, `check:sweep`); the viewer only stitches them.
  - `path` (Vec3[] about `at`, sampled) · `r` [start, end] · `section` round/square/flat/rope/ornate. PLANAR: `across` is the plane's normal, no transport; bends mitred, ends closed.
  - Made only by the rod pass (rod-forms.ts); in the geometry signature, `flipPart`, `turnPart` (`turnSweep`) and the build sheet's `localOf`/`cardOf` (`check:build-sheet`). Known: a sharp ~90° rope/ornate corner folds inside faces (R10); a hairpin flips `up`.
- **The size pass — a part takes its typed size, after the forms (2026-12-11, part shapes Plan 3; lib/scene/part-sizes.ts, `check:scene-part-sizes`):** `withForms`' third input: one kz/kr for every stack of a sized turned key, a spine remapping the height by `liftAt`; a sized arm turns by `rodTurns` in the rod pass. No `sizes` = the SAME object (`check:item-parity`). Long form: docs/decisions/catalog-shapes-and-editor.md, SIZES.
- **Cut parts in the room — stones, holes and bevels, the cut pass (2026-12-11, part shapes Plan 4; lib/scene/stone-parts.ts `check:scene-stones`, lib/scene/cut-forms.ts `check:scene-cut-forms`, `check:scene-strung`):**
  - A stone is ≤ 2 parts at REAL size (`stoneParts`: a bevelled `panel`, a sphere, a six-sided cylinder or a seeded `blob`), tagged `Part.stone`; a strung build's request key gains `:t:<hash>`. Measured: ×1.63 parts, no instancing (C6).
  - One item hangs at most `STONES_MAX` = 2000 stones (`strungWithin` → `budgeted`; ruling F-a): past it each drop is cut from its bottom, each garland repeats fewer whole runs, `Part.stone.trimmed` set. A link is `Part.link`, none where stones touch (`LINK_MIN_MM`).
  - `panel.holes`, `panel.bevel`, `extrude.bevel` and the room-only `lattice` pattern: ABSENT = today's geometry byte for byte; a bevel keeps the silhouette and the thickness. An extrude's exact `bevel` wins over scene-3d's rounded-edge `bevelMm` and, unlike it, is cut with holes (its builder fits it).
  - `cutPass` is `withForms`' fourth pass (key `:c:<hash>`); no cut form = the SAME object. `stone`, `cutFrame` and `link` are `NON_VISUAL_PART_KEYS`.
  - A picked part's outline shell is `outlineGeometry` (angle-weighted normals), never three's `toCreasedNormals` — it folded earcut slivers into a line across a holed face (T8-c).
- **The shell pass — a thin wall turned about an axis (2026-12-15, part shapes Plan 5; lib/scene/shell-forms.ts, shell-copies.ts, shell-wall.ts; `check:scene-shell-forms`, `-copies`, `-wall`, `-rows`):** `withForms`' FIFTH pass (turned → size → rod → cut → shell), key `:w:<hash>`; no shell form or size (and no cut seat) = the SAME object.
  - A COPY = the key's own primitives that touch, plus `Part.copy` where a builder says which copy a primitive is (touch alone made 161 copies of a beaded shade). Riders (trim, fringe) join the copy they touch. `Part.notShell` (a הידורית's cup, a lantern's panes, a tassel) is never reshaped.
  - The WALL: a lathe, upright cylinder, sphere or square-on box (`asLathe` — a 4-sided faceted lathe) standing ≥ 80 % of the copy's height with r ≥ half its plan half-width; rebuilt as ONE lathe. A copy with no wall is bent as pieces and offers its outline alone (`ShellView.offered`).
  - The bend: k(z) clamped [0.01, 50]; a point out past the old radius moves by r0·(k − 1), not d·k (a collar over a narrow neck flew out); a leaning torus the bend moves becomes a tube on its centre line.
  - A shell's ⌀ at an end is `endRadii` (the radius AT the end unless it turns in under half the widest within 10 %) — sizes, the editor (`shellParts`) and the build sheet read this one rule; a faceted ⌀ is across its corners.
  - A size holds each COPY at its anchor: a kind that stands (a shade, an arm shade) is sized about its TOP where its copy hangs from an arm (`hangs` — reached from outside at its top, nothing holding it from below); a standing copy lifts only what sits on its old top, and what sits on that (`liftedOver`). The wall's inside face is offset along the normal (`innerFace`).
  - The editor reads a redrawn copy AS BUILT off `Part.shellAsBuilt` ("לפי הציור", the grey values) — never the build the form made.
  - Sides and pleats are alternatives (sides → no pleats; pleats → round). `notShell`, `copy`, `shellR` and `shellAsBuilt` are `NON_VISUAL_PART_KEYS`.
- **סידור — levels laid by the RECIPE, never a pass (2026-12-16, part shapes Plan 6a; lib/scene/candle-levels.ts, lib/catalog/chandelier-levels.ts; `check:scene-arrange`, `check:scene-arrange-rows`):** each arm recipe and the empire / prisms crystal lay `arrangedArms` / `arrangedTiers` over their own levels; no `arrange` = the SAME array, so `check:item-parity` holds 773 / 0 moved.
  - Arranged runs are `${levelId}:${i}` (legacy `String(i)`, `o${i}`, `i${i}` kept); a level's own arm form reaches the rod pass as `levelRods` by run prefix; a level's own strand is read where the recipe lays that tier. Keys gain `:a:${hash}`.
  - A bespoke chandelier with `arrange` yields to its style's recipe (the Bridge Rule, L7).
  - `levelViews` reads a level off the build (arm roots; an empire's ring, a prism band's foot); `typedLevelHeights` (level-heights.ts) puts it in the frame a height is TYPED in — each recipe places a typed height elsewhere (a candlestick's cups, a chandelier's tier). The sweep types every level back as read and asserts nothing moves.
- **A candlestick's finial (2026-12-16, Plan 6b, L13):** built only from `ctx.added` (`addedParts`, cleaned in `itemBody`) by `withFinial`: on the highest body/neck on the axis, r = clamp(1.1 × its top r, 10–45 mm), h = 2r; lifts only the CONTIGUOUS column on that top. In `FRAME_PARTS`; takes the turned pass and a size.
- **The lamp's stem, finial and arms in the passes (2026-12-16, part shapes Plan 7a).** `check:scene-product-parts`. A traced base splits its stem at `stemSeam` only for `ctx.seams` (the editor's own 3D), `wants` or a shape on the base; a lone finial ball is a stack (`LONE_BALL`). An arm is ONE run holding the line alone: its head and hangers are TIED (`onArm`; lights by `EmitterRequest.tie`), and a run tied by name carries nothing else but declared riders (`namedTies`). A shell copy moves as one body in the size pass (`liftedBySpine`). The turned pass keeps a head's `tie` on the lathe it makes; a `base`/`stem` primitive tied to an arm is a head's hardware, in no stack (`STANDS`); a split pressed base presses both halves in the whole lathe's frame (`LatheRelief.whole`).
- **The chair's legs in the passes (2026-12-17, part shapes Plan 7b).** `check:scene-product-parts`, `check:scene-cut-forms` (G10). `legs` is read from the TOP (`PartDef.from`: `fromTopOf` where the kind is in hand, else `fromTopAny`; `legs` the only such key, `check:part-registry`); its runs (a line going DOWN) and ties are FOUND (`namedLegs`, chair-legs.ts; `Part.tie.near`), never named per recipe. A splay is a SHEAR (s = [1, k]): every foot stays on the floor. Seat height is `seatZOf`. Every placed chair goes through `formsRequest` (tables, rows, banquette).
- **The vase's body, foot, rim and handles in the passes (2026-12-17, part shapes Plan 7c).** `check:scene-product-parts`, `check:vessel-edit`. A TRACED vessel's foot is cut at its inner floor (`vesselFloor`, ≥ `FOOT_SHARE` 0.12), invisibly (`Part.whole` frames the relief); its parent is `body.outside`. Body, foot and rim are laid by the RECIPE (`recipeLaid`): the traced LINE is reshaped and sized (`laidVessel`, `sizedVessel`) before the walls are made, the floor held — never lower, lifted only over a stem the body draws (`stemFloor`). `vesselGlassOf` is the one glass read (`vesselFootShare` too). A ledge on the seam is the WIDER part's. Only the LIP band takes the rim's SECTION; relief bands are their own lathe's. Handles: runs "0"/"1" through the rod pass, bowing to +y.
- **The round arm — "מעוגל" with its curve typed (2026-12-18, EVE-139).** A gallery preset (`ROUND_ARM`) whose line is `roundArmPath(PartForm.bow)` — one arc, its middle `bow` chord lengths off (+ up), |0.05–0.6|, the default 0.25 stored as nothing; read ONLY through `rodPathOf`. `cleanForms` keeps a bow beside that preset alone.
- **A hung item never hangs below its floor (2026-12-18, PR #79).** What the shape passes push below z 0 (a drooped arm: מעוגל down, C, a drawn line) is measured in `itemBody` against the build BEFORE them (`addedDroopMm`, lib/scene/hung-floor.ts) and noted on the returned build (`noteDroop`, a WeakMap — no part moves, no JSON changes); `ceilingPlacement` hangs it that much higher (`droopOf`), its chain that much shorter. A recipe already below its floor (drops) keeps that; no passes = no lift (`check:item-parity` 0 moved). Hung rows only.
- **A shape's מילוי — a quilted diamond or hanging נטיפים (2026-12-18, EVE-134).** `ShapePart.infill`/`MapAppearance.infill` only via `cleanInfill`, carried by shape-list.ts wherever `hollow` is; ABSENT = the same build (`check:item-parity`). Pure geometry in lib/element/infill.ts (clipped even-odd, ≤1500 diamond parts), the room in lib/scene/infill-parts.ts (`check:scene-infill`): diamond lays piping + buttons on the face; drips REPLACE the solid (rail + crystal strands, ≤ STONES_MAX per item). A base under a category picture keeps the picture, the fill laid over.
- **A stretched picture reads as the plan lays it (2026-12-25, EVE-180).** From above, its top toward plan −y and its left toward −x (`stretchedUv`, scene-geometry.ts: v = 1 at −z; a texture's v runs up): a rug's own, a table top's, a shape's, a cloth's, a print's, a fallback photo. On a front `panel` it lies over the FACE, read from the front (`panelFaceUv`), over the box round its CURVES (`sampledBounds`). A print spreads over its own frame, never its clipped part. Tiles and contact shadows keep their UVs (`check:scene-geometry`).
- **A chair's wood is solid timber (2026-12-25, QA cycle 3 R8).** `chairMaterialOf` (chairs.ts) draws `texture` "wood" as the scene-only `"timber"` (`SceneTexture`, lib/scene/types.ts): no plank seams, grain along each part (`timberFrame`, scene-geometry.ts). Never offered to a designer or the plan; the build sheet reads it as wood.
- **Cane is seen through (2026-12-25, QA cycle 3 R10).** The cane texture's holes are clear and cut out (`isCane` → `cutOut`, front faces only: a two-sided slab moirés). A cane `sheet` is laid out on itself (`sheetAlongUv`).

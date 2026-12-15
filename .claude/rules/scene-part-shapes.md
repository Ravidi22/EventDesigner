---
paths:
  - "lib/scene/sweep*"
  - "lib/scene/part-forms*"
  - "lib/scene/part-sizes*"
  - "lib/scene/rod-forms*"
  - "lib/scene/cut-forms*"
  - "lib/scene/stone-parts*"
  - "components/scene/scene-geometry.ts"
  - "lib/build-sheet/solids.ts"
  - "lib/build-sheet/derive.ts"
---

# Part shapes in the 3D scene

How a catalog part's own shape and typed size reach the 3D builder: the rod pass's `sweep`, the size pass and the cut pass (stones, holes, bevels), all run by `withForms` (lib/scene/part-forms.ts). Every rule of `scene-3d.md` holds here too; the editor side of part shapes is `catalog-shapes-and-editor.md`. This is the short form: each rule's reasoning and history is in `docs/decisions/scene-part-shapes.md` under the same bold title — Grep for the title there and read that entry before changing the code it covers.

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

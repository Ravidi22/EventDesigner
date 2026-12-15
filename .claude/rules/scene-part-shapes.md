---
paths:
  - "lib/scene/sweep*"
  - "lib/scene/part-forms*"
  - "lib/scene/part-sizes*"
  - "lib/scene/rod-forms*"
  - "components/scene/scene-geometry.ts"
  - "lib/build-sheet/solids.ts"
  - "lib/build-sheet/derive.ts"
---

# Part shapes in the 3D scene

How a catalog part's own shape and typed size reach the 3D builder: the rod pass's `sweep` and the size pass, both run by `withForms` (lib/scene/part-forms.ts). Every rule of `scene-3d.md` holds here too; the editor side of part shapes is `catalog-shapes-and-editor.md`. This is the short form: each rule's reasoning and history is in `docs/decisions/scene-part-shapes.md` under the same bold title — Grep for the title there and read that entry before changing the code it covers.

- **Part `sweep` — a rod along a line (2026-12-11, part shapes Plan 2).** `sweepTriangles` (lib/scene/sweep.ts, `check:sweep`); the viewer only stitches them.
  - `path` (Vec3[] about `at`, sampled) · `r` [start, end] · `section` round/square/flat/rope/ornate. PLANAR: `across` is the plane's normal, no transport; bends mitred, ends closed.
  - Made only by the rod pass (rod-forms.ts); in the geometry signature, `flipPart`, `turnPart` (`turnSweep`) and the build sheet's `localOf`/`cardOf` (`check:build-sheet`). Known: a sharp ~90° rope/ornate corner folds inside faces (R10); a hairpin flips `up`.
- **The size pass — a part takes its typed size, after the forms (2026-12-11, part shapes Plan 3; lib/scene/part-sizes.ts, `check:scene-part-sizes`):** `withForms`' third input: one kz/kr for every stack of a sized turned key, a spine remapping the height by `liftAt`; a sized arm turns by `rodTurns` in the rod pass. No `sizes` = the SAME object (`check:item-parity`). Long form: docs/decisions/catalog-shapes-and-editor.md, SIZES.

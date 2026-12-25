# Flower library — step 2: batch 1's plant models

Spec: `docs/superpowers/specs/2026-12-15-flower-library-design.md` §5 step 2, DECIDE 2, 12, 14.
Branch `feat/2026-12-16-flower-models`, stacked on step 1 (`feat/2026-12-15-flower-library`, PR #56).

**Goal:** the twelve plants of batch 1 drawn as they grow — in every automatic arrangement (their heads,
their sprigs) and as a supplier's stem row (the whole stem) — with a בוקי photo | today | new board for
Ravid's yes before step 3.

| # | Task | Files | Holds |
|---|---|---|---|
| 1 | Move the petal kit out of flowers.ts; widen the petal grid (`cols`, `wave`, `point`) with three columns the old petal exactly | `lib/scene/petals.ts`, `lib/scene/flowers.ts` | `check:scene-flowers`; parity of every non-flower row |
| 2 | The generators: 9 heads, 3 sprigs, 12 whole stems | `lib/scene/plant-mesh.ts` | `check:scene-flower-stems` (new) |
| 3 | `bloom` Part forms `plant-*` + `plant`; the geometry signature hashes `plant` only when present; a stem's span stands up from its foot | `lib/scene/types.ts`, `components/scene/scene-geometry.ts`, `lib/scene/part-sizes.ts`, `lib/scene/overhead.ts` | `check:scene-*`, `check:overhead` |
| 4 | Carry the plant: `DrawLine.plant` (`plantOfLine`, a stem row's `plantOfName`) → items' `pl` | `lib/catalog/flower-draw.ts`, `lib/catalog/flower-spec.ts` | `check:flower-draw`, `check:flowers` |
| 5 | The room draws them: `headLook`, `sprigLook`, `stemLook` in flowerBuild (dome, side rings, falls, trails, single) and the shaped cover | `lib/scene/flowers.ts`, `lib/scene/flower-cover.ts` | `check:scene-flowers`, `check:scene-flower-cover` |
| 6 | Shape against the photographs in a standalone render, then the app (today vs new), on a board | scratchpad | the board |
| 7 | `check:item-parity` re-written for the flower rows that moved (DECIDE 12) | `scripts/scene-parity*.json` | only flower rows moved |
| 8 | Rules + decisions | `.claude/rules/catalog.md`, `docs/decisions/catalog.md` | `check:context-budget` |

Next: step 3 — structured arrangements (spec §5).

# Flower library — step 5: batch 2's plant models

Spec: `docs/superpowers/specs/2026-12-15-flower-library-design.md` §5 step 5, DECIDE 2, 12, 14.
Branch `feat/2026-12-16-flower-batch-2`, stacked on step 4 (`feat/2026-12-16-flower-part-mode`, PR #61).

**Goal:** the 41 plants of batch 2 (bells, spikes, drapes and the remaining head forms) drawn as they grow:
their heads in every automatic arrangement, their sprigs, and their whole stems. A בוקי photo | today | new
board goes to Ravid for his yes before the merge. Batch 1's meshes stay byte-identical.

| # | Task | Files | Holds |
|---|---|---|---|
| 1 | Move the vectors, tubes, leaves, florets, `singleHead` and `spray` out of plant-mesh.ts into a kit, and make them take a BUILDER rather than a plant id | `lib/scene/plant-kit.ts`, `lib/scene/plant-mesh.ts` | batch 1 fingerprint (every mesh, every float) unchanged |
| 2 | The ACCENT: a head or sprig builder writes the part of the plant in its own fixed colour (a disc, anthers, a spadix, berries, a fruit) into a second mesh, normalised with the head | `plant-kit.ts` (`headMeshOf`, `headAt`), `plant-mesh.ts` (`plantHeadAccentMesh`, `plantSprigAccentMesh`, `PLANT_ACCENT`) | `check:scene-flower-stems` |
| 3 | Batch 2's builders: 37 heads, 4 sprigs (pampas, callicarpa, pomegranate, buddha's hand), 41 stems | `lib/scene/plant-mesh-2.ts` | the same check: counts, reach, height bounds, triangle budgets |
| 4 | Parts `plant-head-accent` / `plant-sprig-accent`, drawn in `accentMaterial(plant)`, from `headLook`, `sprigLook`, `stemLook` and the orchid trail | `lib/scene/types.ts`, `lib/scene/flowers.ts` | `check:scene-flowers` |
| 5 | Shape against the photographs in a standalone render (scratchpad viewer), then the app (today vs new), on a board | scratchpad | the board |
| 6 | Rules + decisions | `.claude/rules/catalog.md`, `docs/decisions/catalog.md` | `check:context-budget` |

**The photograph wins.** Where בוקי's photo is not the textbook plant, the model follows the photo:
"הביסקוס" is roselle calyces, "גרין בל" a wispy spray of seed discs (lepidium-like, not Molucella),
"בודהה פינגרס" the green fingered citron.

Next: batch 3 (greens: the leafy, frond, leaf and blade structures), then batch 4.

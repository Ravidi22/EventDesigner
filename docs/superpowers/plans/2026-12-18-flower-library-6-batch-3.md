# Flower library — step 6: batch 3's plant models (the greens)

Spec: `docs/superpowers/specs/2026-12-15-flower-library-design.md` §5 step 6, DECIDE 2, 12, 14.
Branch `feat/2026-12-18-flower-batch-3`, from master (steps 1–5 merged: PRs #56, #58, #59, #61, #71).

**Goal:** the 53 greens of batch 3 (the leafy, frond, leaf, blade and twig structures, moss and ענן) drawn
as they grow: their sprigs in every automatic arrangement, their whole stems as a stem row and in a
structured arrangement. A בוקי photo | today | new board goes to Ravid for his yes before the merge.
Batches 1–2 stay byte-identical: the kit is not touched.

| # | Task | Files | Holds |
|---|---|---|---|
| 1 | The greens' helpers beside the kit, not in it: a grid blade with cuts, edge band and ripple (`bladeInto`), needles, grains, brushes, reeds, leaves/leaflets/palmate along a path, a blade on a petiole, a frond, a big leaf's stem (`leafStem`), straps and tufts, jointed reeds, a leafy branch (`branchy`), ivy, moss | `lib/scene/plant-mesh-3.ts` | batch 1–2 fingerprint (the 53 plants' heads, sprigs and stems, two sizes each — 318 meshes, plus two unmodelled ids) unchanged |
| 2 | Batch 3's builders: 52 sprigs, one head (ענן), 53 stems; accents for what is not leaf-green (wood, a cream edge, berries, grain, buds) | `plant-mesh-3.ts` (`SPRIGS_3`, `HEADS_3`, `STEMS_3`, `ACCENTS_3`), merged in `plant-mesh.ts` | `check:scene-flower-stems`: counts, reach ≤ r, height bounds, budgets, accent ⇔ `PLANT_ACCENT` |
| 3 | A green's stem is its sprig grown upright, face to the room's front (`upright`), or for a big leaf its petiole standing and the blade leaning out over it (`leafStem`); moss is a cushion (BULK: it lies low) | `plant-mesh-3.ts`, `plant-mesh.check.ts` | the same check |
| 4 | Shape against the photographs in a standalone render (scratchpad viewer, stems and sprigs), then the app (today vs new), on a board | scratchpad | the board |
| 5 | Rules + decisions | `.claude/rules/catalog.md`, `docs/decisions/catalog.md` | `check:context-budget` |

**The photograph wins.** The `identify` names were read off בוקי's photographs: ביפי ענק = philodendron
selloum, קסנדו = philodendron xanadu, סהרון = an upright stem of broad lance leaves set spirally, בלה מקנדה
= a tuft of grass straps under wiry stalks forking to tiny buds, חונדרו = a restio (a jointed reed, brown
sheaths), יעלי = leafy stems of narrow upswept leaves each tipped with an orange-red cone, ירקה ירוקה = bear
grass, ענן = a panicum's seed head (hair-fine wires spraying out, seeds at their ends). "ריחן" is the
photo's broad paired leaves on a red-brown stem with a dark-burgundy cluster, not a sweet basil sprig.

Next: batch 4 (dried and preserved), then the typed-full-name question (`ComboField`).

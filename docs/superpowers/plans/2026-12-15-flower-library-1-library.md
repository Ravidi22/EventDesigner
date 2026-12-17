# Flower library — Plan 1: the library and the line's fields (2026-12-15)

Spec: [../specs/2026-12-15-flower-library-design.md](../specs/2026-12-15-flower-library-design.md), §5 step 1.
Branch `feat/2026-12-15-flower-library`. **No picture change, no migration, no new server action.**

| # | Task | Files | Done when |
|---|---|---|---|
| 1 | The structures and head forms | lib/catalog/flower-library/structures.ts | 14 structures, each a label, a typical length, flower or green |
| 2 | The plants, from the בוקי list | lib/catalog/flower-library/plants.ts | 138 plants in 4 batches; varieties; dried twins; 11 "לזיהוי" |
| 3 | Reading names and lines | lib/catalog/flower-library/index.ts | `plantOfName` (longest word, dried state), `varietyOfName`, `lengthOfName` (flowers only), `plantOfLine`, `drawKindOf`, `PLANT_OF_KIND`, `flowerLineLabel`, `libraryNames`, `cleanLinePlant` |
| 4 | The line's fields | lib/catalog/types.ts `FlowerLine` | `plant`, `variety`, `lengthCm`; `kind` read, not written |
| 5 | Saving and offering | lib/catalog/flowers.ts | `cleanFlowers` keeps them; `knownFlowersOf` offers the library first; a marketplace stem carries its plant |
| 6 | No picture change | lib/catalog/flower-spec.ts `drawKindOfLine` | `check:item-parity` unchanged |
| 7 | The drawer row | app/(app)/catalog/product-drawer.tsx `FlowerLineRow` | plant · structure, זן, אורך גבעול under each named row; seen headless |
| 8 | Printing | lib/outputs/lookup.ts, lib/suppliers/demand.ts, `flowerSummary` | "ורד אוולנש 60 ס״מ" on the packing list, procurement, the card, the CSV |
| 9 | The check | lib/catalog/flower-library/library.check.ts, `check:flower-library` | every בוקי row reads as a plant; ~60 spelling cases; the old kinds draw alike |
| 10 | Docs | .claude/rules/catalog.md, docs/decisions/catalog.md, plants.md | the rule and its long form |

Verify: `npm run typecheck`, `npm run checks` (277 passed), lint on the changed files.

Next: Plan 2 — batch 1's twelve plant models in 3D and the בוקי photo | today | new board.

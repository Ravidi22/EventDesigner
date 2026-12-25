# Flower library — step 7: batch 4's plant models (the dried and preserved)

Spec: `docs/superpowers/specs/2026-12-15-flower-library-design.md` §5 step 7, DECIDE 2, 12, 14.
Branch `feat/2026-12-19-flower-batch-4`, stacked on `feat/2026-12-18-flower-batch-3` (PR #87).

**Goal:** the 32 plants of batch 4 drawn as they are sold dried: their heads in every automatic
arrangement (the dried flowers), their sprigs where a green goes (the grasses, pods, twigs and bulk), their
whole stems as a stem row and in a structured arrangement. A בוקי photo | today | new board goes to Ravid
for his yes before the merge. Batches 1–3 stay byte-identical: the kit is not touched, and batch 3's
helpers are only exported.

| # | Task | Files | Holds |
|---|---|---|---|
| 1 | Batch 4's builders: 12 heads, 20 sprigs, 32 stems; accents for what is never the row's colour (a stick, a woody branch, a straw stalk, an artichoke's tuft, catkins) | `lib/scene/plant-mesh-4.ts` (`HEADS_4`, `SPRIGS_4`, `STEMS_4`, `ACCENTS_4`), merged in `plant-mesh.ts` | `check:scene-flower-stems`: every plant modelled, budgets, bounds, accent ⇔ `PLANT_ACCENT` |
| 2 | A dried plant that is a modelled plant, dried, is that model: pampas, setaria, green bell, limonium, virgatus; מוזהבת = grevillea | `plant-mesh-4.ts` | the same check |
| 3 | A dried flower's stalk is drawn straw, not the fresh stem green (`stemGreenOf`) | `lib/scene/flowers.ts` | `check:scene-flower-stems` |
| 4 | Bulk lies low: a hay bale, a pile of pine cones, a cushion of reindeer moss | `plant-mesh-4.ts` | the bulk bound |
| 5 | Shape against the photographs in a standalone render, then the app (today vs new), on a board | scratchpad | the board |
| 6 | Rules + decisions | `.claude/rules/catalog.md`, `docs/decisions/catalog.md` | `check:context-budget` |

**The photograph wins** (plants.md): בוקי's "זנב חתול" is pussy willow (silver catkins on dark twigs), not
a cattail; "תירס הודי" is broomcorn (a sorghum panicle), not a cob; "משיין" is a soft fountain-grass
plume; "גרין בל מיובש" is the same seed-pod wire as batch 2's green bell; "אכילאה" is drawn as achillea
(a flat plate of florets), though בוקי's photograph is a mixed dried bunch. "מוזהבת" has no photograph:
it is drawn as the golden grevillea (בוקי's "גרבילאה מוזהבת") dried, its accent gold — to be confirmed.

Next: the typed-full-name question (`ComboField`).

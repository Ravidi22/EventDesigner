---
paths:
  - "**/flower-area*"
  - "lib/design-document/measure*"
  - "lib/outputs/aggregate*"
  - "lib/suppliers/demand*"
---

# Flower areas — אזור פרחים (EVE-211)

One drawn outline on the floor (a garden) or under the ceiling, filled with a catalog row's flowers. This is the short form: each rule's reasoning is in `docs/decisions/flower-areas.md` under the same bold title. Spec: `docs/superpowers/specs/2026-12-29-flower-areas-and-mcp-coverage-design.md`.

- **An area is a placement with `flowerArea`, a mix is a row with `arrangement.area` (step 4).** Both are jsonb, no migration. Read an area's density only through `densityOf` and a row only through `isAreaMix` (`lib/design-document/flower-area.ts`): a sealed drawing is never rewritten, so a bad stored value must be readable for good. `cleanFlowerAreas` cleans what is written and returns the SAME object for a drawing with nothing to clean.
- **Density changes stems, never a price or an m² (Ravid, 2026-12-29).** `measure` / `measureTotals` never read it; only `stemAmounts` does. Never use `stemAmounts` for a quote, a stock count or a row's own quantity.
- **Packed stems = ordered stems.** Whole stems per flower, rounded up once, after summing. The packing list (`stemsWithSpare`, `lib/outputs/aggregate.ts`) and the order (`derivedRows`, `lib/suppliers/demand.ts`) both count through `stemAmountWithSpare` and `wholeStems`: change them there, never in one of the two. A mix inside a placed composite is counted in the mix's own row, not among the composite's parts (`splitMixes`).
- **A mix is priced per m² whoever saves it.** `withAreaMix` runs in the drawer and in both server writes (`lib/catalog/product-write.ts`). The drawer refuses to switch a row that is already on a drawing: its placements would turn from pieces into m² on the quote.
- **No mix is offered before the studio can draw an area.** `FLOWER_AREAS_OPEN` (`lib/design-document/flower-area.ts`) is off, and hides the drawer's switch. Step 7 turns it on, with the line of `check:flower-area-model` that holds it off.
- **The net or frame that holds ceiling flowers is mentioned nowhere** — not on a list, a map or a quote (Ravid, 2026-12-29).

Checks: `check:flower-area-model`, and the flower-area cases in `check:measure`, `check:aggregate`, `check:quote-sections`.

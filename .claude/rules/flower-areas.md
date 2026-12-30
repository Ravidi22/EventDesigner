---
paths:
  - "**/flower-area*"
  - "lib/design-document/measure*"
  - "lib/outputs/aggregate*"
  - "lib/suppliers/demand*"
---

# Flower areas — אזור פרחים (EVE-211)

One drawn outline on the floor (a garden) or under the ceiling, filled with a catalog row's flowers. This is the short form: each rule's reasoning is in `docs/decisions/flower-areas.md` under the same bold title. Spec: `docs/superpowers/specs/2026-12-29-flower-areas-and-mcp-coverage-design.md`.

- **An area is a placement with `flowerArea`, a mix is a row with `arrangement.area` (step 4).** Both are jsonb, no migration. Read an area's density only through `densityOf` and a row only through `isAreaMix` (`lib/design-document/flower-area.ts`): a sealed drawing is never rewritten, so a bad stored value must be readable for good. `cleanFlowerAreas` cleans what is written (one copy, no holes, a sound outline of at most 200 corners) and returns the SAME object for a drawing with nothing to clean.
- **Density changes stems, never a price or an m² (Ravid, 2026-12-29).** `measure` / `measureTotals` never read it; only `stemAmounts` does. Never use `stemAmounts` for a quote, a stock count or a row's own quantity.
- **Packed stems = ordered stems.** Whole stems per flower, rounded up once, after summing. The packing list (`stemsWithSpare`, `lib/outputs/aggregate.ts`) and the order (`derivedRows`, `lib/suppliers/demand.ts`) both count through `stemAmountWithSpare` and `wholeStems`: change them there, never in one of the two. The order carries WHOLE stems (`stemsPerM2`, no `orderFactor`), or `procurementReport` rounds them again; compare through `procurementReport`, not `orderQuantity`. The consumable פחת comes on top.
- **A mix inside a placed composite is counted in the mix's own row.** The row says whose it is (`PackRow.inside`, "מתוכם 32 מ״ר ב״שם״"), and the composite still lists it, marked as counted apart. A spare copy typed on the composite's row brings its flowers to both the list and the order (`lib/design-document/mix-inside.ts`).
- **A mix is priced per m² whoever saves it.** `withAreaMix` runs in the drawer and in both server writes (`lib/catalog/product-write.ts`). A row in use never becomes a mix or stops being one, by the mark or by its category: `writeProduct` compares the stored row (`switchesMix`) and refuses; the drawer asks first.
- **A client's proposal never adds an area.** `broughtWith` (`lib/design-document/delta.ts`) leaves it behind for the merge and for the portal's filter alike.
- **No mix is offered before the studio can draw an area.** `FLOWER_AREAS_OPEN` (`lib/design-document/flower-area.ts`) is off: the drawer shows no switch, and `withAreaMix` and `cleanFlowerAreas` drop the marks from everything written. A new server write of a row or a drawing must pass through one of them. Step 7 turns it on, with the line of `check:flower-area-model` that holds it off.
- **The net or frame that holds ceiling flowers is mentioned nowhere** — not on a list, a map or a quote (Ravid, 2026-12-29).

Checks: `check:flower-area-model`, and the flower-area cases in `check:measure`, `check:aggregate`, `check:quote-sections`.

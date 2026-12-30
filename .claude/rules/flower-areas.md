---
paths:
  - "**/flower-area*"
  - "lib/scene/area-heads*"
  - "lib/design-document/measure*"
  - "lib/outputs/aggregate*"
  - "lib/suppliers/demand*"
  - "app/*/studio/area-panel*"
  - "lib/mcp/tools-areas*"
  - "lib/mcp/mix-input*"
---

# Flower areas — אזור פרחים (EVE-211)

One drawn outline on the floor (a garden) or under the ceiling, filled with a catalog row's flowers. This is the short form: each rule's reasoning is in `docs/decisions/flower-areas.md` under the same bold title. Spec: `docs/superpowers/specs/2026-12-29-flower-areas-and-mcp-coverage-design.md`.

- **An area is a placement with `flowerArea`, a mix is a row with `arrangement.area` (step 4).** Both are jsonb, no migration. Read an area's density only through `densityOf` and a row only through `isAreaMix` (`lib/design-document/flower-area.ts`): a sealed drawing is never rewritten, so a bad stored value must be readable for good. `cleanFlowerAreas` cleans what is written (one copy, no holes, a sound outline of at most 200 corners) and returns the SAME object for a drawing with nothing to clean. An outline that crosses itself, at a corner too, loses the mark and stays a plain item (`areaCrosses` compares the billed m² with the filled ones; one that only touches itself is sound): the pen and the AI tools ask the same `areaCrosses` and refuse it with words.
- **Density changes stems, never a price or an m² (Ravid, 2026-12-29).** `measure` / `measureTotals` never read it; only `stemAmounts` does. Never use `stemAmounts` for a quote, a stock count or a row's own quantity.
- **Packed stems = ordered stems.** Whole stems per flower, rounded up once, after summing. The packing list (`stemsWithSpare`, `lib/outputs/aggregate.ts`) and the order (`derivedRows`, `lib/suppliers/demand.ts`) both count through `stemAmountWithSpare` and `wholeStems`: change them there, never in one of the two. The order carries WHOLE stems (`stemsPerM2`, no `orderFactor`), or `procurementReport` rounds them again; compare through `procurementReport`, not `orderQuantity`. The consumable פחת comes on top.
- **A mix inside a placed composite is counted in the mix's own row.** The row says whose it is (`PackRow.inside`, "מתוכם 32 מ״ר ב״שם״"), and the composite still lists it, marked as counted apart. A spare copy typed on the composite's row brings its flowers to both the list and the order (`lib/design-document/mix-inside.ts`).
- **A mix is priced per m² whoever saves it.** `withAreaMix` runs in the drawer and in both server writes (`lib/catalog/product-write.ts`). A row in use never becomes a mix or stops being one, by the mark or by its category: `writeProduct` compares the stored row (`switchesMix`) and refuses; the drawer asks first.
- **A client's proposal never adds an area.** `broughtWith` (`lib/design-document/delta.ts`) leaves it behind for the merge and for the portal's filter alike.
- **No mix is offered before the studio can draw an area.** `FLOWER_AREAS_OPEN` (`lib/design-document/flower-area.ts`) is off: the drawer shows no switch, and `withAreaMix` and `cleanFlowerAreas` drop the marks from everything written. A new server write of a row or a drawing must pass through one of them. Step 7 turns it on, with the line of `check:flower-area-model` that holds it off.
- **One question says what a shape may be (step 6).** `areaShapeProblem` (`lib/studio/flower-area-shape.ts`): the pen (`finishArea`) and the AI's tools both refuse in words, never one of them alone. Ask it when the shape CLOSES, never as the pointer moves (up to 0.2 s). The reducer keeps the old shape when a new outline or a stretch would lose the mark.
- **An area has a size, no `scale` and no quantity.** Scale draws bigger and bills the same: the panel offers none and the reducer ignores one. Only a mix fills an area, and a mix is offered for nothing else (`swapPanel`); a swap keeps the size, height, hang height and density. Its panel is `app/(app)/studio/area-panel.tsx`; what it warns of is `areaNotes`, the AI's answers too.
- **The AI's three tools hide behind the same constant (step 6).** `create_flower_mix`, `draw_flower_area`, `set_flower_area` (`AREA_TOOL_NAMES`, `lib/mcp/tools.ts`). They take the price as typed and never answer with one; `place_items` and `dress_tables` refuse a mix.
- **The net or frame that holds ceiling flowers is mentioned nowhere** — not on a list, a map or a quote (Ravid, 2026-12-29).
- **Every surface asks one view (step 5).** `flowerAreaOf` / `flowerAreaIn` (`lib/studio/flower-area.ts`) gives the outline, flowers, m², height and name to the plan node, the map and the room. The flowers are seeded by the placement's id, so a move changes none of them. While only the place or the turn changes it is the SAME object, which is what keeps a drag from redrawing every flower: never spread it into a new one.
- **A flower keeps its real size, everywhere.** Too many to draw means fewer, or a second layer, never bigger ones. The plan draws 700 and fills between them with one repeating tile (`areaTile`).
- **The areas of a scene share one budget** (`splitBudget`, `lib/scene/flower-area-nodes.ts`): 12,000 instances, 400 modelled (a phone 150), with the ground, foliage, edge flowers and trailing greenery inside it. Everything `areaBuild` puts must be counted against `budget.instances`. OUTSIDE it: the contact shadow's squares (up to 700 an area, two triangles each) and a ceiling's cables. Near head ≤ 170 triangles, far 24, a phone ≤ 700,000 in all.
- **An area's bodies are `kept`:** built once per outline, mix, shade, density and height, and handed back while other items change.
- **What makes it read as flowers:** heads with an outline broken by cut-out florets over a dark heart, leaves on the ground and at the rim, rows of flowers along every edge, a second layer where the budget is short. A rose, peony or hydrangea is never the plant's own model. `blooms` is the opaque twin of `florets`: cut out only what needs it, since a cut-out surface costs the graphics card far more. Judge a change in pictures: from the door, near, inside and from under the ceiling.
- **Only the mound casts a shadow.** The flowers and sprigs are `castShadow: false`; the flowers that are parts of the mound's own body say `noShadow` on their material.
- **A ceiling area is no slab.** No plate, ragged on top and at the edge, `hung` petals give back the room's light so white stays white, and trailing greenery reaches at most 14 cm below the typed underside. **No head floats:** each is drawn in to the foliage nearest to it (`settler`), and none has its middle over the top.
- **Speed: at most 5 ms added** on an RTX 3060 at 2160×1350, for a hall with 40 m² of garden and 20 m² of ceiling. Measure before and after any change to a head or its material.
- **On the map:** the "flowers" hatch, closer the denser, and dashed on the ceiling sheet. A dash on a `non-scaling-stroke` is in PRINTED px ("6 4"), not `OVERHEAD_DASH`'s millimetres. The legend has its own tiles (`FlowerHatchDefs`, `-sw`): the plan's are larger than the swatch. Words on the hatch stand on a white box.

Checks: `check:flower-area` (layout), `check:flower-area-look`, `check:flower-area-shape`, `check:mcp-tools`, `check:scene-flower-area` (one area), `check:scene-flower-areas` (a room), `check:flower-area-model`, and the flower-area cases in `check:measure`, `check:aggregate`, `check:quote-sections`.

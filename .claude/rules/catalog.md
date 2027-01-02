---
paths:
  - "app/*/catalog/**"
  - "lib/catalog/**"
  - "components/item-symbol.tsx"
  - "components/composition-drawing.tsx"
  - "components/placed-piece.tsx"
  - "scripts/catalog*"
  - "scripts/supplier*"
---

# Catalog — rows, categories, built-ins, composites, flowers, aisles

The table-setting categories and the saved set (`place-settings`, recipe in `appearance.setting`) are `.claude/rules/place-settings.md`.

Why, and how each rule breaks: `docs/decisions/catalog.md`, same bold titles.

Writes start with `catalogActor()`; crew's one is `saveStockCount` (studio only, signed in first); a row save keeps stock unless `stockChanged` (EVE-182/192/196, rules/billing.md).

- **The built-in kit (2026-11-07, spec docs/superpowers/specs/2026-11-07-built-in-kit-design.md; the user: "some elements don't need an option to create products from them — one built-in product… created at the user's creation, after it fully customisable, he can add a price, shades").**
  - Built-ins are base-library rows marked `builtIn: true` (`STANDARD_KIT`), installed for STUDIOS only. `Product.builtIn` is DERIVED from the row's id (`markBuiltIns`): never stored, never set for a supplier.
  - lib/catalog/built-in.ts (`check:built-in`): a studio makes or imports no row in a `CategoryDef.builtIn` category (`saveProduct`/`importProducts` throw); a supplier may. Rugs and curtains are NOT built-in-only.
  - A built-in is never duplicated (`canDuplicate`), deleted or archived (`removeProduct` answers `{ error }`). Every שכפול is `productCopy` (uncounted, private; EVE-196).
  - A dance floor (`dance-floors`) is laid and billed as a rug but drawn by CATEGORY, never inside `RugPattern` (`check:dance-floor`).

- **The catalog's grid cards are one height (2027-01-02).** Fixed rows in `product-card.tsx`, shared with its skeleton; a new line on the card gets a row there, never free height. Category + מובנה and layer + sourcing are two rows: together they overflow a 190px card.

- **The base library is copied, not shared (`lib/catalog/standard/`).**
  - Each studio gets its OWN rows (`npm run catalog:standard` backfills); nothing crosses organisations.
  - Ids are UUIDv5 over (organisation, item key): a re-run adds only what is new and never overwrites a row.
  - Add items in `items.ts` (+ `npm run check:standard`); never rename a `key` — it mints a second copy in every catalog.
  - A changed DRAWING reaches existing rows only by `npm run catalog:standard -- --redraw` (overwrites `appearance` alone).
  - The base chairs skip a studio with live chairs of its own (`standardItemsOf`, EVE-140).

- **A flower arrangement's spec is rows, not a note (`Product.flowers`, `lib/catalog/flowers.ts`, `check:flowers`).**
  - The stem count is derived from the `FlowerLine[]` rows: the drawer writes their sum into `categoryFields.stems`; read it through `stemsOf`.
  - `CategoryDef.flowers: true` requires the category to own the `stems` field.
  - A row FOLLOWS the arrangement's shade unless it pins its own (`FlowerLine.colour`) — never multi-colour variants.
  - Heads are laid at REAL size, seeded by the product id (`lib/catalog/flower-draw.ts`, `check:flower-draw`): more room shows MORE flowers, never bigger ones.
  - `lib/catalog/flower-spec.ts` is the one seam from a Product to a spec: every `ItemSymbol` caller passes `flowers` from `flowerDrawSpecOf`.
  - Autocomplete is `components/combo-field.tsx`, never a `<datalist>`.
  - Procurement fans an arrangement out into one consumable line PER FLOWER (`derived:<variant>:flower:<line>`).
  - Two levels of detail by CSS, not props: `PlanCanvas` writes `data-lod` on the `<svg>`.

- **The flower library — a line is a PLANT, a variety and a stem length (2026-12-15, spec docs/superpowers/specs/2026-12-15-flower-library-design.md; `lib/catalog/flower-library/`, `check:flower-library`).**
  - ONE entry per plant (`PLANTS`, ~140, read off בוקי's list), each a `StructureId`; varieties are its numbers, never a stem length. By PLANT, never by supplier (DECIDE 11): nothing reads `scripts/data/buki-flowers.json` at runtime — the check alone, which fails if any of its 293 rows reads as no plant.
  - `FlowerLine.plant`/`variety`/`lengthCm` only through `cleanLinePlant`; absent `plant` = `plantOfName(name)` (the LONGEST word that STARTS a word wins, `NOT_PLANT_WORDS` blanked first — "ורדרדה" is no rose; a dried plant is told from its fresh twin by the name or `{ dried }`), then an old row's `kind` (`PLANT_OF_KIND`). `kind` is read, no longer written.
  - The drawer writes a line only through `flowerPickPatch` / `varietyPatch`: leaving a variety unpins ITS colour (a designer's own stays); a library name is stored by the plant's label, any other name as clicked less its length.
  - The PLAN draws a line's kind (`drawKindOfLine`: old `kind` → the plant's `drawKindOf` → the name's). The ROOM draws its PLANT (`DrawLine.plant` → item `pl`, else `PLANT_OF_KIND[kind]` — old rows too, DECIDE 12) through `lib/scene/plant-mesh.ts` (step 2, `check:scene-flower-stems`): a head (`headLook`), a sprig (`sprigLook`), a stem row's WHOLE stem (`stemLook`). All are `bloom` parts with a `plant-*` form. A plant-stem part stands UP from `at` (part-sizes, overhead `partSpan`). Batch 2 is `plant-mesh-2.ts`, on `plant-kit.ts`. A plant's OWN colour (a disc, anthers, berries) is its ACCENT mesh (`PLANT_ACCENT`), never the line's. Batches 1–2 are frozen (`FROZEN_1_2`). Rose petals NEST (`wrapPetalInto`); `HANGING_PLANTS` build for their lean; a variety may have a `model`. Batch 3 (greens) is `plant-mesh-3.ts`, its helpers BESIDE the kit; a green's wood, cream edge or fruit is its accent; bulk lies low, within its r. Batch 4 (step 7, dried) is `plant-mesh-4.ts`: a dried plant already modelled IS it; a dried stalk is straw (`stemGreenOf`).
  - Every printed flower is `flowerLineLabel` ("ורד אוולנש 60 ס״מ"): packing list, procurement's label, card, CSV. The length picks no product.
  - A STRUCTURED arrangement (step 3, `lib/catalog/flower-structure.ts`, `check:flower-structure`): `appearance.arrangement.structure` = a base + stems (line id, point, az, tilt, cutMm, spin, bend). Absent = the automatic layout, unchanged. A line's count, the stems total and the row's size are DERIVED by `withStructure` on save — in the drawer AND `saveProduct`; never hand-write them. The footprint stays centred on the base. The plan draws the stems from above (`composeStructure`), the room builds each (`structureBuild`, keys in 5 cm / 10°; a vessel's inside via `ItemContext.vessel`).
  - PART MODE on its stems (step 4, `lib/catalog/stem-tools.ts`, `check:stem-tools`; view `editor/stem-view.tsx`): drawn FROM ABOVE + FROM THE FRONT, the room one tab away (DECIDE 20). Every tool is pure and re-runs from the gesture's start — one gesture = one undo step. A laying press marks where the HEAD lands (`headedAt`); never the last stem deleted; ≤ 600. The room tags every stem `piece: "stems"` (non-visual; a click picks "סידור הפרחים"); tree rows `stems` / `stems:<line>` carry no finish card.

- **An arrangement may stand IN A VESSEL (`lib/catalog/vessel.ts`, `check:vessel`; 2026-10-17, the user: "relate סידור פרחים to כד or ואזה").**
  - A FIELD, not a second placement: `categoryFields.vessel` names a `vases` variant, `Placement.vessel` overrides it (`null` = none on this plan), `vesselOf` resolves — only a live `vases` row counts.
  - An arrangement dropped on a vase on a table takes that vase's placement (same id, no remove).
  - COUNTED: `MeasureContext.vesselOf` adds one per arrangement × quantity in `measureTotals`; `tableKits(doc, vesselOf)` makes the same flowers in two vases two kits.
  - Patterns, applies, the clipboard and `cleanDesign` carry `vessel`; an arrangement applied where its vase stands loose goes INTO it (`intoLooseVase`).
  - A vase used as any vessel is in use — deleting archives it (`isPlacedAnywhere`).

- **Cut flowers are products of a supplier (`flowers` / `greenery` / `dried-flowers`, group `grp-flowers`, no height required), and the dev supplier is seeded from a real price list.**
  - Seed: `scripts/supplier-buki.ts` — ids are uuidV5 over the product code, so a re-run adds only what is new.
  - The three stem categories are the SUPPLIER's alone (`CategoryDef.supplierOnly`, `isSupplierCategory`, `check:built-in`): a studio never lists, makes or imports one (`saveProduct`/`importProducts` throw; `addToCatalog` answers `SUPPLIER_CATEGORY_REFUSAL`).
  - A stem reaches a studio only as a spec line (`knownFlowersOf` ← `fetchMarketFlowers`); a stem row copied BEFORE keeps its category.

- **Design items are drawn as their category, not as outline + icon (`lib/catalog/symbols.ts`, `components/item-symbol.tsx`).**
  - The one opt-out per row is `MapAppearance.symbol === false`.
  - Only a circle/ellipse/rect footprint is drawn this way — except a BAR, any shape, never spiked (EVE-206) (`lib/catalog/bar-draw.ts`, `check:bar-draw`).
  - Every surface that draws a footprint draws the picture, the printed map included.
  - `Placement.scale` (`setPlacementScale`) is a DRAWING size — quote, packing list and orders never read it.

- **A COMPOSITE item is a catalog row made of other rows (`Product.composition`, `lib/catalog/composition.ts`, `check:composition`; `products.composition` jsonb, migration 0021 — applied to `develop` only; 2026-10-17, the user: "an item that is a combination of a couple of others, like grouped tables with some design, also from the sketch").**
  - A `Composition` is a CLIPBOARD FRAGMENT (`Clip`) in the item's own frame, origin = the middle of the box its pieces stand in.
  - Placing one is a PASTE (`dropProduct` → `addClip`) TAGGED as one placed composite (EVE-125 — studio-sketch.md): packed and quoted as the row at its optional PACKAGE price (`unitPrice`; none = `compositionPrice`, never stored). Procurement and stock count the parts.
  - Drapes and other composites are never parts (`canBePart`).
  - `CompositionEditor` is rendered OUTSIDE the drawer's form so an Enter cannot submit it; saving from it LETS THE RECIPE GO.
  - `CompositeDrawer` is dispatched from `ProductDrawer` after its hooks. `composites` is never offered in an ordinary row's category select, CSV import or export.
  - Saved private whatever the request; a PART of a live composite is in use (`isPlacedAnywhere`); excluded from swap lists (`unswappable`).
  - A TABLE SET "עיצוב שולחן" has no table: with `Composition.frame` it is WORN (`landOn`, `dropDesign`), without it drops ONTO the table under the pointer (`dropTableSet`); off a table it is refused.

- **פרחים is a department of its own, and a flowers row stands wherever it is put (2026-11-13, the user after the flowers round: "it is all related to סידורי פרחים and it is an on-table design by definition — it can be floor, ceiling — might be good to define it פרחים").**
  - The category id stays `flower-arrangements` — never rename it; `CategoryDef.aliases` keeps the old label working in CSV and search (`check:csv`).
  - `CategoryDef.places`: where a row stands IS `Product.layer`. No vessel field on a hung row.

- **The aisle round of 2026-11-13 (round 3 of six; the user: "need to add new category שדרה"; same branch, uncommitted).**
  - An AISLE is ONE row and ONE placement; its lining is derived, never stored (lib/catalog/aisle.ts, `check:aisle`). Box width = its LENGTH, depth = its width across.
  - The piece is a variant id in `categoryFields.piece` (`canBeAislePiece`), the laying `MapAppearance.aisle`; `Placement.aisle` answers over the row (a null field goes back to the row's).
  - `aisleLayout` is the one geometry; a piece's front is +y.
  - Every surface reads `aisleOf(placement)` (`aisleViewOf(product)` without one) and draws `AisleDrawing`.
  - Counted as N of the piece (`MeasureContext.aisleOf`, `aisleBringsOf`); the QUOTE folds them into the aisle's ONE line (`withAisles`). A lining piece is IN USE (`isPlacedAnywhere`).
  - A `vases` row whose NAME says פודיום / מעמד / קובייה / סטנד is a PLINTH; `vesselRimShare` is the one number lib/scene's tables.ts and build.ts lift the flowers by.

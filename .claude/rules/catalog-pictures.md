---
paths:
  - "lib/catalog/**"
  - "components/item-symbol.tsx"
  - "components/flower-symbol.tsx"
  - "components/surface-fill.tsx"
  - "lib/scene/items.ts"
  - "lib/scene/overhead.ts"
  - "lib/scene/flowers.ts"
  - "lib/scene/flower-cover.ts"
  - "lib/scene/floor-kinds.ts"
  - "lib/scene/plants.ts"
  - "lib/studio/ceiling-cloth.ts"
  - "app/*/catalog/**"
  - "scripts/data/suppliers/**"
---

# How catalog items are drawn and built — symbols, textures, 3D recipes

Per-category pictures on the plan and recipes in the 3D room. For a new category or a 3D rebuild, use the `rebuilding-a-catalog-category-in-3d` skill. This is the short form: each rule's reasoning, history and "how it breaks" list is in `docs/decisions/catalog-pictures.md` under the same bold title — Grep for the title there and read that entry before changing the code it covers.

- **The bug round of 2026-11-21 (Ravid's eleven reports; findings docs/qa/2026-11-21-bug-round.md, design docs/superpowers/specs/2026-11-21-bug-round-design.md with DECIDEs 1–14, plans …/plans/2026-11-21-bug-round-a…g.md; branch feat/2026-11-21-bug-round, every round pushed to master).**
  - Edge items (`lib/design-document/edge-copy.ts`, `lib/design-document/edge-touch.ts`): copy and paste act on the ONE picked stair or banquette; items that touch stay touching. Dressing perched on a banquette that went is dropped when an edit or gesture ENDS, never on a drag frame (`dropOrphanPerches`, `lib/design-document/perch.ts`). Don't join banquettes that only touch — the user asked for two pieces (`joinRuns` never joins a bench; flights still join).
  - Material: `materialOf` (`lib/catalog/material.ts`) resolves shape → shade → product → the recipe's old guess; never STORED as a texture (the plan derives its look: `materialLook`, below).
  - `MapAppearance.candles` = `CandleSpec` (`lib/catalog/candles.ts`), absent = the old candles. `MapAppearance.fire` = `FireSpec` (`lib/catalog/fire.ts`), one `fireLayout` for plan and room.
  - קאנט (`lib/catalog/kant.ts`) is billed per metre through `MeasureContext.edgeRunMm`. A קאנט takes ONE band of `Border` (`kantBorderStrips`; 3D `clothHem`); no double contour or fringe. The table garden (`lib/catalog/table-bed.ts`) is derived from its table every draw, and a block whose members all wear the SAME bed row gets ONE bed (`bedAlongRuns` over `blockSkeleton`; billing stays per table; readers that map spots back pass `dressingSpots(…, eachBed)`; `check:dressing-units`).

- **The supplier gaps round of 2026-11-25 (Ravid: "fix / add the gaps to the app to be able to create those missing products"; plan docs/superpowers/specs/2026-11-25-supplier-gaps-design.md, the gaps list in docs/suppliers/2026-11-22-kiss-decor-sami.md; branch feat/2026-11-25-supplier-gaps).**
  - Supplier rows come from `scripts/data/suppliers/`, re-seeded with `supplier-seed.ts all --refresh`. Sami's corrections live in sami.ts's `AUDIT` table; its `pieces` win over every rule.
  - Pieces (`lib/catalog/pieces.ts`, `check:pieces`): `MapAppearance.pieces` per row, `shadePieces` per shade (the shade's fields over the row's); absent = the picture as it was.
  - Glass (`lib/catalog/glass.ts`, `check:glass`): relief is pressed into the lathe GEOMETRY (`reliefLathe`), never a texture. The Mood `studio` (`ITEM_STUDIO_SETTINGS`) is never in `MOODS`.
  - `lib/catalog/lamp.ts` (`check:lamp`), `lib/catalog/chair.ts` (`check:chair`); rattan is always `basket`.
  - Sami's "אהילים" rows typed as lamps ARE lamps. A fabric pendant is a LAMPSHADE, never `PENDANT_GLASS`'s closed cone/cylinder. A traced profile is read off a ROUND base only. A `chandeliers` row with no `arms` draws five — say `arms: 1`.
  - Never edit recipe code while a headless shoot runs; re-seed only after the before-shots are complete.

- **Catalog textures and the default image (`lib/catalog/textures.ts`, `MapAppearance.texture`).**
  - Textures fill outline-drawn items only, never a symbol item or anything overhead. `wood` and `marble` are catalog-only, NOT in `SURFACE_MATERIALS`. Don't texture stages and decks — the user asked for them empty.
  - Every shape is its own layer (`surfaceLayers`, by piece index): `MapAppearance.texture`/`textureImage` surface the BASE shape only, each `ShapePart` carries its own, none inherits; `textureImage` wins over `texture`. Draw through `ItemSurface` (`components/surface-fill.tsx`), OVER the flat fill.
  - An item's MATERIAL shows on the plan, derived at draw time and never stored (`materialLook`, `lib/catalog/material-look.ts`, `check:material-look`): wood/marble draw their texture, metal/mirror/glass a sheen (an uncoloured glass shape at 55%), the rest their tone where nothing else colours the shape. A shape's own texture wins; a stage, symbol or overhead item is never asked.
  - A shape's own colours are `ShapePart.style` and the base's `MapAppearance.baseStyle` — never `style`, which is the whole item's — pinned in every shade (`check:shape-list`, `check:scene-element`).
  - `StyleFields`' ✕ clears colour and opacity in ONE change (`onClear`) — two changes in a row both read the old style.
  - Picture styles are ONE registry, `SYMBOL_STYLES` in `lib/catalog/symbols.ts`, read through `drawStyleOf`. What a category always drew is stored as NO style, so no row changes by itself.
  - A table's chairs are `SeatChair`, counted by its `seats` multiplier — no per-table chair product, deliberately (it would double what procurement orders).
  - A chandelier is one layout for the plan AND the room (`lib/catalog/chandelier.ts`, `check:chandelier`; `chandelierBody` in `lib/scene/overhead.ts` builds EVERY style): `MapAppearance.chandelier` = `ChandelierSpec`, absent = the style's own, which `chandelierPatch` never stores. Tiers and beads are FRACTIONS of R and h. A drum shade is `emissive`, never `glow`.
  - A chandelier's body is its SILHOUETTE, never a solid: `PROFILE_IS_PICTURE` (`lib/scene/items.ts`, `check:item-scene`) leaves the base's profile to the picture, and holds `flowers`, `centerpiece` and `chuppah` too. Every caller passes the row's variants to `chandelierDrawOf(appearance, variants)`.
  - ONE tier of plain arms with a silhouette SWEEPS its arms along it (`sweptArms`, `armSweep`, EVE-145): candles on the plan's ring at the widest height inside `ARM_SWEEP`'s band, each arm out of the column's foot and up the outline. The plan is the same for every silhouette (pinned in `check:chandelier`). Scroll/rococo arms (`scrollArmsOf`, carried by `chandelierDrawOf`), more tiers and other styles lay their tiers as before.
  - Pendants: `arms` is the globes; the base's body is the GLASS'S SHAPE (`PENDANT_GLASS`), not an envelope.
  - An arrangement's body is its ENVELOPE (`FlowerDrawSpec.profile`, set by `flowerDrawSpecOf`): the plan is unchanged, absent = the dome to the digit.
  - A chuppah is one layout for the plan and the room (`lib/catalog/chuppah.ts`, `check:chuppah`): `chuppahPatch` stores only what differs, a row with NO `ChuppahSpec` keeps the old plan drawing to the digit (`chuppahBuilt`), `posts` 0 = hung. `chuppahDrawOf` goes to every caller beside `chandelier`.
  - A ceiling drape's fairy lights (`runLights`, `lib/studio/ceiling-cloth.ts`) are never counted.
  - The studio's "חופה קלאסית" row (height 10 cm, no size) is the user's data — leave it alone.

- **The catalog repairs round of 2026-11-13 (the user's list: "the curtain cannot be placed on the new מוט וילון… the rod width and length should be editable", "the צללית is not working well on all the catalog categories, like אהיל", "a lot of the categories are broken when changing the shape"; branch `feat/2026-11-13-catalog-repairs`; round 1 of six — flowers, שדרה, the ceiling drape's handle, patterns and the luxury-designs pass are the next five).**
  - The rod is PLACED (`lib/studio/rail.ts`, `check:rail`): `curtain-rods` is `anchor: "wall"`, `rails: ["rod"]` (NOT stretch), pinned in `RAIL_BUILT_INS`. A bare rod is a placement of the rod's own row (`isRodRow`): never a clearance obstacle, billed by its OWN metres once (`broughtRodMm`; `withRods` folds only what a curtain brings).
  - Where a dropped curtain goes is ONE rule, `curtainDrop` (`dropProduct` and the armed ghost both read it). An adopted rod's placement BECOMES the curtain's: same id and rail, one undo entry (`setPlacementVariant`).
  - A side profile is READ by every picture that has one, never built beside it (`lib/catalog/body-profiles.ts`, `check:body-profiles`; `PROFILE_IS_PICTURE`); `BODY_REPLACES_PICTURE` is gone. A stored profile always runs floor to top (`cleanRevolve`).
  - THE PICTURE BELONGS TO THE ITEM'S FIRST SHAPE (`pictureFrame`, `lib/catalog/picture-frame.ts`, `check:picture-frame`): `symbolOf` does not ask for a circle/ellipse/rectangle. `itemBody` hands the recipe the frame (`frameFootprint`), every added shape is built by the element model (`ownBodyParts` `others`), and the recipe keeps its true footprint, never `own.rest`.

- **The flowers round of 2026-11-13 (round 2 of six; the user: "the סידורי פרחים looks empty — I want it more filled… more shapes like spiral, ring (the shapes I have should behave like bar)… flowers on a wall, on an עמוד, on a canopy, falling off a table"; same branch as the repairs round, uncommitted).**
  - An arrangement is drawn FULL (`filled`, `lib/catalog/flower-draw.ts`). `arrangement.fullness: "spec"` draws exactly the stems listed, the old picture to the digit. Drawing only: the stems ordered and quoted are the rows'.
  - FLOWERS FOLLOW ANY SHAPE (form `shape`; `coverSpots`, `lib/catalog/flower-cover.ts`, `check:flower-cover`; the room in `lib/scene/flower-cover.ts`, `check:scene-flower-cover`): `symbolOf` returns flowers/centerpiece on any footprint, and `itemBody` routes there BEFORE the picture-frame rule. Behind every bloom is a clump of foliage (`flower-mass:` instances), NEVER a solid the shape of the outline.
  - `arrangementPatch` stores nothing for the defaults. A flowers row's added shapes are ALL flowers.

- **The ceiling-drape round of 2026-11-13 (round 4 of six; the user: "the ceiling curtain I wanted to do differently — drag it from point to point and put the curve of it (depth)"; same branch, uncommitted).**
  - A בד תקרה is ONE SWAG, drawn by one press-drag (`RodDrawPane drag`, through `startPointerGesture`). `check:ceiling-cloth`, `check:overhead`, `check:scene-focus` hold the round.
  - Nothing of what an end catches is stored — an end is a point (`snapSwagEnd`, `lib/studio/ceiling-cloth.ts`).
  - `newSwag` writes `waves: 1` and a depth (`swagSagFor`); a run drawn AGAIN keeps its own (`redrawnCloth`); a run with no `waves` is the old scalloped run to the digit.
  - `RunRail.heightBMm` gives each end its own height, absent = level; a canopy's runs and an LED run are level. The quote still bills the plan's straight line, not `runClothLengthMm`.
  - The depth is a HANDLE on the plan (ceiling-cloth-node.tsx): `sagFromPoint` sets whole centimetres, and `clothRuns` holds any depth 20 cm off the floor (`maxSagMm`).
  - The pane frames cloth by its RAIL (`clothSubject`, `lib/scene/focus.ts`) — a placement's `position` is left behind when an end is dragged.

- **A tablecloth row's picture is laid on the 3D cloth (2026-12-18, EVE-133).** `clothMaterialOf` (lib/scene/tables.ts, `check:tables`) — the colour plus `appearance.textureImage` at its repeat, as a rug's. The plan, the print and B&W keep the cloth's COLOUR (the picture's stand-in); hem bands keep their own.

- **A tablecloth is three parts — top, קונטור, skirt (2026-12-20, EVE-130).** `lib/catalog/cloth.ts` (`check:cloth`) is the one model: `MapAppearance.cloth` under `Placement.cloth`, field by field; the קונטור and the חצאית are each SWITCHED ON (`on`) — unset = OFF, the plain cloth (Ravid, 2026-12-24, reversing "every cloth"); on, they take 8 cm / 75 cm unless typed. A cloth's old `border` turns the קונטור on in its colour (no bands, no fringe); a runner keeps its contour. The skirt turns in over the top `SKIRT_TURN_MM`, then falls straight (a column); the room reads sizes only through `clothBuildSizes`. The room: `clothBuild` → `cloth:` / `cloth-contour:` / `cloth-skirt:` bodies; the skirt's inset line is `skirtFoot` (lib/scene/cloth.ts, `check:scene-cloth`), clamped with ROOM FOR ITS FOLDS (`check:scene-geometry`), reached along `skirtEase`; a covered table builds NO legs. The plan: `clothDraw` (catalog-resolver). A plan's part picture is a file in the DOCUMENT — vetted by `mapDocumentFiles` in writeDrawing (every drawing write: the autosave, a proposal, an AI app) and saveSketch (`check:document-files`).

---
paths:
  - "app/*/catalog/**"
  - "lib/element/**"
  - "lib/build-sheet/**"
  - "lib/studio/footprint.ts"
  - "lib/catalog/shape-list.ts"
  - "lib/catalog/finish*"
  - "lib/catalog/part*"
  - "lib/catalog/editor-tree.ts"
  - "lib/scene/element-body.ts"
  - "components/footprint-shape.tsx"
---

# Shapes, the element model and the item editor

How an item's footprint and body are defined (`lib/element/`, `lib/studio/footprint.ts`) and edited (the catalog's item editor). This is the short form: each rule's reasoning and history is in `docs/decisions/catalog-shapes-and-editor.md` under the same bold title — Grep for the title there and read that entry before changing the code it covers.

- **The element model — one definition under every drawing (2026-11-07, spec docs/superpowers/specs/2026-11-07-element-model-design.md; the user: "my goal is to create any structure that can be in real life… more generic and customisable… complex products", then "do your recommendations — create a branch": `feat/2026-11-07-element-model`).**
  - `lib/element/` is PURE (no React, no DB, no price). `elementGeometry(def, size)` is the one reader contract; `definitionOf(product)` DERIVES the definition from the row's MapAppearance, nothing stored; `composePieces` is exported from footprint.ts — keep `check:element-parity` green.
  - Never read a part's height outside lib/element/the adapter's rule (`ShapePart.zMm`/`heightMm`: stored absolute, absent = on the floor at the item's height).
  - A new kind is a definition, not a new `FeatureKind`/`SymbolKind` branch. Domain logic reads GEOMETRY from the model and never moves into it.
  - `elementOf` (lib/scene/element-body.ts, `check:scene-element`) ROUNDS the footprint's box before re-sizing — a strict `sameFootprint` sends the room to the old extrude.
  - The editors' 3D pane (`lib/scene/item-scene.ts`, `check:item-scene`) resolves an UNSAVED draft through `withResolved` (lib/studio/catalog-resolver.ts), NEVER `primeCatalog` — that empties every canvas cache. Settle via `useSettled`; hide, never unmount; viewer behind a memo.
  - `revolve` (lib/element/revolve.ts, `check:revolve`): `RevolvePoint[]` are FRACTIONS of radius and height; מילוי and גוף exclude each other.
  - A row whose shapes state their own bodies (`hasOwnBody`) COMBINES them with its category's picture in 3D — the user asked.
  - Pins and repeats (`ShapePart.pin`/`ShapePart.repeat`, against the FIRST shape's box) live in the FOOTPRINT ENGINE, not in lib/element (`composeShapes`/`sizedShapes`/`repeatCopies`, `check:footprint`). An item with neither scales whole, bit for bit.
  - `body` = `none` is an OUTLINE ONLY: the plan's reach, nothing in the room.

- **The shape editor has THREE VIEWS — תוכנית · חזית · צד (2026-11-10, backdrops S1, spec docs/superpowers/specs/2026-11-09-backdrops-front-drawing-and-text-design.md; Ravid: "some of the top view look nice but sideways it look bad, and then in the 3D it looks bad also").**
  - חזית looks across the box from the front; צד is plan y seen from the item's −x end.
  - Pure half: `lib/element/elevation.ts`, `check:elevation-view` (`check:elevation` is the SCENE's). `rectEdit` writes ONLY what changed; the base never leaves the floor and its top edge IS the item's height.
  - `app/(app)/catalog/elevation-canvas.tsx` is a `PlanCanvas` whose world is (across, −z).
  - The room under the drawing (`components/scene/ortho-underlay.tsx`) is HIDDEN (`invisible`), never unmounted.
  - A chandelier's body is its silhouette, never a solid.

- **A shape may be drawn on the FRONT plane (2026-11-11, backdrops S2, plan docs/superpowers/plans/2026-11-10-backdrops-s2-front-shapes.md; Ravid: "can I create a קיר רקע already?").**
  - `ShapePart.plane`/`MapAppearance.plane` = `"front"`: its shape fields are its FACE — `depthMm` is its height on the face, outline y = −up, its `heightMm` unread; `x`/`y` are its plan band's box centre; `bendDeg` + = concave toward the item's FRONT (+y).
  - Plan readers get its PLAN BAND at one seam: `shapeFootprint`/`shapePieces`/`hollowOuter` → `frontBand`.
  - A FRONT BASE stores its face height as `dimensions.heightMm` and its thickness as `dimensions.depthMm`. `rowShapeDims` is the ONE place that swap is read — never read a front row's `dimensions.depthMm` as a depth.
  - The room builds op `panel` (lib/element/front.ts; `check:front`, `check:scene-front`). `FRONT_REPLACES_PICTURE` (arch, gate, chuppah): the front drawing stands as drawn and a plan base under it is the outline only, never a solid; other pictures keep their drawing, the panel added.
  - A row with any front shape is NOT stretched on the sketch (`resizeSpecOf`). No גוף/עיגון/חזרה/קשת on a front shape.

- **Shapes are derived from width × depth (`lib/studio/footprint.ts`, `check:footprint`), and parts ADD, never subtract.**
  - A circle inside a bigger circle cuts no hole. The hollow shapes are their own `MapShape` members: `arc` (≤330°, never closes), `oval-ring`, `horseshoe`, `rounded-u`.
  - An oval's gap is ≥60cm or exactly 0. Closed, it is one keyhole outline stroked WITHOUT the seam (`outlineStrokeD`, `OutlinePath`) — the user asked.

- **Any solid shape may be drawn HOLLOW (`MapAppearance.hollow` / `ShapePart.hollow`, `HollowSpec`, `buildHollow` in lib/studio/footprint.ts, `check:footprint`; 2026-10-17, the user: "instead of קשת חלולה & צורת ח, define a shape as מלא or חלול and its עומק — more shapes").**
  - The band (`bandMm`) is cut INSIDE the shape's own outline: the box stays width × depth and a stretched row keeps its band depth.
  - `openSides` are edge indices of the solid outline (`hollowOuter`); a band open in two places is a `multi`, read through `pieceOf`.
  - Curves stay curves — seating joins edges smoother than 3° into one side.
  - `canHollow`: every solid shape, never the bands themselves. `arc`, `u-shape` and `oval-ring` are gone from `PICKER_SHAPES` but stay in `MapShape` and every resolver.

- **The catalog's item editor (appearance-modal.tsx, the shell in `app/(app)/catalog/editor/`) is ONE WORKSPACE AROUND THE PARTS — direction B (2026-11-30, Plan 2 of the item editor, plans docs/superpowers/plans/2026-11-29-item-editor-1-foundation.md + …-2-the-editor.md, spec docs/superpowers/specs/2026-11-29-item-editor-parts-and-finishes-design.md §3, the user's Claude Design boards B1 chair · B2 lamp · B5 finish ב · B9 1280 + bar; branch feat/2026-11-30-item-editor). It still has NO main shape (2026-11-01, the user: "is main shape / other shape separation relevant?… main shape cannot be rotated").**
  - ONE list `{ look, shapes: ShapePart[] }` in ONE `useHistory`. `lib/catalog/shape-list.ts` (`check:shape-list`) is the only seam to storage: `shapesOf` opens, `lookOf` writes the FIRST shape back as the base. The base has no turn of its own (`upright`); every preview draws `lookOf`'s result.
  - Footer: ביטול then שמירה at the END (the user asked).
  - The 3D view (editor/scene-view.tsx; HIDDEN, never unmounted) builds the SHOWN shade (`shownShadeOf`) — the one allowed parity break; the room and `check:item-parity` take the first shade.
  - `editorTree` and `defaultView` are lib/catalog/editor-tree.ts (`check:editor-tree`); swatches read off the SETTLED build. A part's name in a sentence is `definiteOf` (part-registry.ts), never "ה" prefixed by hand.
  - Picking (lib/scene/pieces.ts, `check:picking`): a click, never an orbit drag; an untagged hit selects the root and never throws.
  - A finish is edited ONE LEVEL at a time (lib/catalog/finish-edit.ts, `check:finish-edit`): "כל הגוונים" edits the row, a shade the shade. A picker drag is ONE undo step (`hist.amend`); `plain` stops inheritance.
  - What a part is offered is `finishFieldsOf` (lib/catalog/part-fields.ts) and nothing else — do not offer what does nothing (`check:part-fields`).
  - `migrateLegacy` (lib/catalog/finish-migrate.ts; `check:finish-migrate`, `check:finish-migrate-rows`) is the history's INITIAL state, never an undo step, and `save()` sends the migrated look. `baseMaterial` is never copied into the root's finish; a half-migrated row never exists.
  - An appearance's file URLs are owned on save and copied on a marketplace copy (lib/catalog/appearance-files.ts, `check:appearance-files`).
  - Escape always `preventDefault`s and never closes the modal. Shape keys do nothing in 3D or with a field focused; Ctrl+Z/Y by the physical key (`isShortcut`).
  - A drawn side goes WHERE THE POINTER IS (`PlanCanvas.drawAngleFree`) — the user asked. Lengths in CENTIMETRES.
  - A free drawing finished WITHOUT closing is LINES ONLY (`ShapePart.open`/`MapAppearance.open`); everything that measures reads the closed outline. Nobody sits at a line (`compositeSides`).

- **The manufacturing drawing — "מפרט ייצור (PDF)" (2026-12-05, Ravid: a sheet for a נגר / רתך / מפעל with angles, sizes, material "and everything they need to create it", "like an architect will produce"; branch `feat/2026-12-05-build-sheet`).**
  - `BuildSheetDialog` (app/(app)/catalog/build-sheet/) builds A3 sheets in the browser; `lib/build-sheet/` is PURE (`check:build-sheet`), its geometry the item's 3D BUILD. Typed specs: `MapAppearance.build`, read ONLY through `cleanBuildSpec`.
  - An untyped part is default stock marked "לאישור". No long dash, price, cost or supplier on the sheet.

- **A part has a KIND and may take its own SHAPE (2026-12-08, Plan 1 of part shapes — turned parts; spec docs/superpowers/specs/2026-12-08-part-shapes-design.md, plan docs/superpowers/plans/2026-12-08-part-shapes-1-turned.md, boards S1–S2 of "עורך הפריט"; branch feat/2026-12-08-part-shapes).**
  - Kinds are DERIVED (`formOf`). A shape is a PASS OVER THE BUILD (`withForms`, lib/scene/part-forms.ts); every copy takes it; `Part.stackR` stops a double scale.
  - `MapAppearance.forms` per ROW, only through `cleanForms`. ABSENT = THE BUILD ITSELF: `check:item-parity` must not move (`NON_VISUAL_PART_KEYS`).
  - Card and part mode: candlestick and chandelier only (`reshapeable`). One drag = one Ctrl+Z.

- **RODS — an arm takes any line, section and thickness (2026-12-11, Plan 2, plan docs/superpowers/plans/2026-12-10-part-shapes-2-rods.md, board S3; branch feat/2026-12-10-part-shapes-2-rods, stacked on PR #29).**
  - Recipes NAME each arm (`Part.run`); `withForms`' SECOND pass (lib/scene/rod-forms.ts) sweeps every run of a reshaped key into a `sweep`. Paths in the run's CHORD frame (rod-path.ts), `cleanRodPath`.
  - What rides an end is FOUND (`PartDef.rides`, `RIDE_MM`; any part off the start at an end, R10); what hangs along is TIED (`Part.tie`); the rest stays (P7). `run`, `asBuilt` and `tie` are `NON_VISUAL_PART_KEYS`. The editor reads the LONGEST run (`rodParts`); thickness reads START ← END (`thickWords`).

- **SIZES — a part takes its typed height, ⌀, reach and rise (2026-12-11, Plan 3, plan docs/superpowers/plans/2026-12-11-part-shapes-3-sizes.md, stacked on PR #38).**
  - `MapAppearance.sizes` (mm) only through `cleanSizes` (part-sizes.ts): the fields `sizeFieldsOf` gives the style (a lantern's cup ⌀ only, R24; crystal-style arms none, R23). ABSENT = the same build object.
  - Turned sizes follow the shape pass (lib/scene/part-sizes.ts): one kz/kr per key; a SPINE (one stack on the axis, or stacks sharing one span, R21) remaps height by `liftAt`, parts move with what carries them (R3–R9), a strand whole; other stacks lift their axis. Arm sizes ride the rod pass: one `s = T/E` per run (`rodTurns`; upright |s|, R11).
  - `fitDimensions` (part-fit.ts) grows by what THIS edit added (R12, R19), whole cm, never shrinks; edit + growth = ONE `hist.set`.
  - A candlestick's candles stay CandleSpec, raw, in its terms (S6, R13, R14, R20), never grow it (R1). Part mode draws the SIZED arm, its end writes the size (R22); inset: `partInset`.

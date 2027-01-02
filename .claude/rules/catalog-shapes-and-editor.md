---
paths:
  - "app/*/catalog/**"
  - "lib/element/**"
  - "lib/build-sheet/**"
  - "lib/studio/footprint.ts"
  - "lib/catalog/shape-list.ts"
  - "lib/catalog/finish*"
  - "lib/catalog/part*"
  - "lib/catalog/added-parts*"
  - "lib/catalog/start-point*"
  - "lib/catalog/editor-tree.ts"
  - "lib/catalog/model-groups*"
  - "lib/catalog/stones.ts"
  - "lib/catalog/strand-*"
  - "lib/catalog/cut-*"
  - "lib/catalog/rod-path.ts"
  - "lib/scene/element-body.ts"
  - "components/footprint-shape.tsx"
---

# Shapes, the element model and the item editor

How an item's footprint and body are defined and edited. Reasoning: `docs/decisions/catalog-shapes-and-editor.md`, same bold titles — read it before changing that code.

- **The element model — one definition under every drawing (2026-11-07).**
  - `lib/element/` is PURE (no React/DB/price): `elementGeometry(def, size)` the one reader, `definitionOf(product)` DERIVED (nothing stored), `composePieces` in footprint.ts; `check:element-parity` green.
  - A part's height only through lib/element's rule (`ShapePart.zMm`/`heightMm` absolute; absent = floor, item's height).
  - A new kind is a definition, not a `FeatureKind`/`SymbolKind` branch. Domain logic reads GEOMETRY from the model, never moves into it.
  - `elementOf` (lib/scene/element-body.ts, `check:scene-element`) ROUNDS the footprint's box before re-sizing.
  - The editors' 3D pane (`lib/scene/item-scene.ts`, `check:item-scene`) resolves an UNSAVED draft via `withResolved`, NEVER `primeCatalog`. `useSettled`; hide, never unmount; viewer in a memo.
  - `revolve` (lib/element/revolve.ts, `check:revolve`): `RevolvePoint[]` are FRACTIONS of radius and height; מילוי and גוף exclude each other.
  - A row whose shapes state their own bodies (`hasOwnBody`) COMBINES them with its category's picture in 3D.
  - Pins and repeats (`ShapePart.pin`/`.repeat`, against the FIRST shape's box) are the FOOTPRINT ENGINE's (`composeShapes`, `check:footprint`); neither = scaled whole.
  - `body` = `none` is an OUTLINE ONLY: the plan's reach, nothing in 3D.

- **The shape editor has THREE VIEWS — תוכנית · חזית · צד (2026-11-10, backdrops S1, spec docs/superpowers/specs/2026-11-09-backdrops-front-drawing-and-text-design.md).**
  - צד: plan y seen from the item's −x end.
  - Pure half: `lib/element/elevation.ts`, `check:elevation-view` (`check:elevation` is the SCENE's). `rectEdit` writes ONLY what changed; the base stays on the floor, its top edge the item's height.
  - `elevation-canvas.tsx`: a `PlanCanvas`, world (across, −z); the room under it (`ortho-underlay.tsx`) HIDDEN, never unmounted.
  - A chandelier's body is its silhouette, never a solid; an envelope stays as drawn, ⌀ = widest ring (`envelopeEdit`, EVE-121).

- **A shape may be drawn on the FRONT plane (2026-11-11, backdrops S2).**
  - `ShapePart.plane`/`MapAppearance.plane` = `"front"`: its fields are its FACE — `depthMm` its height on it, outline y = −up, `heightMm` unread; `x`/`y` its plan band's centre; `bendDeg` + = concave toward +y.
  - Plan readers get its PLAN BAND at one seam: `shapeFootprint`/`shapePieces`/`hollowOuter` → `frontBand`.
  - A FRONT BASE stores its face height as `dimensions.heightMm`, its thickness as `.depthMm`; only `rowShapeDims` reads that swap — never a front row's `depthMm` as a depth.
  - The room builds op `panel` (lib/element/front.ts; `check:front`, `check:scene-front`). `FRONT_REPLACES_PICTURE` (arch, gate, chuppah): the drawing stands, a plan base under it an outline only, never a solid; other pictures keep theirs, the panel added.
  - A row with any front shape is NOT stretched on the sketch (`resizeSpecOf`). No גוף/עיגון/חזרה/קשת on a front shape.

- **Shapes are derived from width × depth (`lib/studio/footprint.ts`, `check:footprint`), and parts ADD, never subtract.**
  - A circle inside a bigger circle cuts no hole. The hollow shapes are their own `MapShape` members: `arc` (≤330°, never closes), `oval-ring`, `horseshoe`, `rounded-u`.
  - An oval's gap is ≥60cm or exactly 0. Closed, one keyhole outline stroked WITHOUT the seam (`outlineStrokeD`).

- **Any solid shape may be drawn HOLLOW (`MapAppearance.hollow` / `ShapePart.hollow`, `HollowSpec`, `buildHollow` in lib/studio/footprint.ts, `check:footprint`; 2026-10-17).**
  - The band (`bandMm`) is cut INSIDE the shape's own outline: the box stays width × depth and a stretched row keeps its band depth.
  - `openSides` are edge indices of the solid outline (`hollowOuter`); a band open in two places is a `multi`, read through `pieceOf`.
  - Curves stay curves: seating joins edges smoother than 3° into one side.
  - `canHollow`: every solid shape, never a band. `arc`/`u-shape`/`oval-ring` left `PICKER_SHAPES`, stay in `MapShape` and every resolver.

- **The catalog's item editor (appearance-modal.tsx, the shell in `app/(app)/catalog/editor/`) is ONE WORKSPACE AROUND THE PARTS — direction B (2026-11-30, item editor Plan 2, boards B1 · B2 · B5 · B9). It still has NO main shape (2026-11-01, the user: "main shape cannot be rotated").**
  - ONE list `{ look, shapes }` in ONE `useHistory`; shape-list.ts (`check:shape-list`) is the only seam to storage (`shapesOf` opens, `lookOf` writes the FIRST shape as the base); previews draw `lookOf`.
  - Footer: ביטול, then שמירה at the END. Enter in a field never submits the drawer's form.
  - Which shade is looked at is `ShadePicker` (`shade-picker.tsx`), here and in the product's 3D dialog: one pill, arrows and a list, never a chip per shade.
  - The 3D view (editor/scene-view.tsx; HIDDEN, never unmounted) builds the SHOWN shade (`shownShadeOf`), the one allowed parity break.
  - `editorTree`/`defaultView`: lib/catalog/editor-tree.ts (`check:editor-tree`). A part's name in a sentence is `definiteOf`, never "ה" by hand.
  - Picking (lib/scene/pieces.ts, `check:picking`): a click, never an orbit drag; an untagged hit selects the root, never throws.
  - A finish is edited ONE LEVEL at a time (finish-edit.ts, `check:finish-edit`): "כל הגוונים" the row, a shade the shade. A picker drag is ONE undo step (`hist.amend`); `plain` stops inheritance.
  - A part is offered only `finishFieldsOf` (part-fields.ts, `check:part-fields`) — never what does nothing.
  - `migrateLegacy` (finish-migrate.ts, `check:finish-migrate(-rows)`) is the history's INITIAL state, never a step; `save()` sends the migrated look; `baseMaterial` never goes into the root's finish.
  - An appearance's file URLs: appearance-files.ts (`check:appearance-files`).
  - Escape always `preventDefault`s, never closes the modal. Shape keys: nothing in 3D or in a field; Ctrl+Z/Y by the physical key (`isShortcut`).
  - A drawn side goes WHERE THE POINTER IS (`PlanCanvas.drawAngleFree`). Lengths in CENTIMETRES.
  - A free drawing finished WITHOUT closing is LINES ONLY (`ShapePart.open`/`MapAppearance.open`); all measures read the closed outline; nobody sits at a line (`compositeSides`).

- **The manufacturing drawing — "מפרט ייצור (PDF)" (2026-12-05).**
  - `BuildSheetDialog` (app/(app)/catalog/build-sheet/) builds A3 sheets in the browser; `lib/build-sheet/` is PURE (`check:build-sheet`), its geometry the item's 3D BUILD. Typed specs: `MapAppearance.build`, read ONLY through `cleanBuildSpec`.
  - An untyped part is default stock marked "לאישור". No long dash, price, cost or supplier on the sheet.

- **A part has a KIND and may take its own SHAPE (2026-12-08, Plan 1 of part shapes — turned parts).**
  - Kinds are DERIVED (`formOf`). A shape is a PASS OVER THE BUILD (`withForms`, lib/scene/part-forms.ts); `Part.stackR` stops a double scale.
  - `MapAppearance.forms` per ROW, only via `cleanForms`. ABSENT = THE BUILD ITSELF: `check:item-parity` must not move (`NON_VISUAL_PART_KEYS`).
  - Card and part mode where `reshapeable` (by kind and part). One drag = one Ctrl+Z.

- **RODS — an arm takes any line, section and thickness (2026-12-11, Plan 2, board S3).**
  - Recipes NAME each arm (`Part.run`); `withForms`' SECOND pass (lib/scene/rod-forms.ts) sweeps every run of a reshaped key into a `sweep`. Paths in the run's CHORD frame (rod-path.ts), `cleanRodPath`.
  - What rides an end is FOUND (`PartDef.rides`, `RIDE_MM`; any part off the start at an end); what hangs along is TIED (`Part.tie`); the rest stays. `run`, `asBuilt`, `tie`: `NON_VISUAL_PART_KEYS`. The editor reads the LONGEST run (`rodParts`); thickness reads START ← END (`thickWords`).

- **SIZES — a part takes its typed height, ⌀, reach and rise (2026-12-11, Plan 3).**
  - `MapAppearance.sizes` (mm) only through `cleanSizes` (part-sizes.ts): the fields `sizeFieldsOf` gives the style (a lantern's cup ⌀ only; crystal-style arms none). ABSENT = the same object.
  - Turned sizes (lib/scene/part-sizes.ts): one kz/kr per key; a SPINE (one stack on the axis or stacks of one span) remaps height by `liftAt`, parts move with what carries them, a strand whole. Arms: one `s = T/E` per run (`rodTurns`; upright |s|).
  - `fitDimensions` (part-fit.ts) grows by what THIS edit added, whole cm, never shrinks; edit + growth = ONE `hist.set`.
  - A candlestick's candles stay CandleSpec, raw, in its terms, never grow it. Part mode draws the SIZED arm, its end writes the size; inset: `partInset`.

- **CUT PARTS — stones on a strand, a stone of your own, a chair's seat and back (2026-12-11, Plan 4).**
  - Stones are laid by the RECIPE, never a pass: `forms.crystal`/`.drops` `.strand` → `strandPlaces`/`dropPlaces` → `stoneParts`; one strand per part; sizes whole מ״מ in it, not `PartSize`. `cleanStrand`/`cleanCustomStones` on save and read; drawn stones are the ROW's.
  - The build sheet counts the BUILT `Part.stone` tags (`tier`, `hang`), never re-derives. ≤ `STONES_MAX` 2000 stones an item.
  - A drawn stone: hung from point 0, ≥2 mm high, ≤6:1 (`stoneOutline`); dialog moves held in `STONE_FRAME` (`framedAt`).
  - Seat/back/backPanel: `withForms`' FOURTH pass (`cutPass`), fractions of the as-built envelope; an opening stays INSIDE its outline. A refused outline edit returns the SAME object (cut-outline.ts); `cutTake`: only "changed" is a step.

- **SHELLS — a shell part takes an outline, sides, pleats, ends and a wall (2026-12-15, Plan 5, board S4).**
  - `forms.<key>`: a tile or a drawn `profile`; `sides` 0/4/6/8 OR `pleats`; `topOpen`/`bottomOpen`; `wallMm` 1–20. Sizes: height + ⌀ top/bottom (globe ⌀, skirt length, guards none). The card offers what the BUILD takes (`ShellView.offered`).

- **סידור — a part laid in LEVELS (2026-12-16, Plan 6a, board S5a).**
  - `arrange[key].levels` (ids, only what was typed, `cleanArrange`), laid by the RECIPE; absent = the SAME object. Candlestick levels store their counts. Card heights are in the TYPED frame (`typedLevelHeights`); growing to fit stamps the other levels.

- **+ חלק and the starting point (2026-12-16, Plan 6b, boards S5b · S5c).**
  - "+ חלק" (added-parts.ts) writes the part's PANEL switch, offered only where a probe build shows it; `addedParts` = what no switch builds (a candlestick's finial).
  - A style switch over shaped parts asks (`StartPointDialog`): keep what the new style builds, or replace all. Finishes kept; one `hist.set`.

- **LAMP, CHAIR, VASE — the remaining parts (2026-12-16, Plan 7).**
  - Lamp (7a): base, stem (גבעול, under בסיס), finial, bulb turned; arm a rod. `seams`: editor's 3D only. An arm's end lists its TIED head (`RodView.ends`; `heads` = a ring).
  - Chair (7b): `legs` read from the TOP; מידות: גובה המושב (`seatDraft`: seat + item height), פישוק (longest leg, ≥0, grows 0).
  - Vase (7c): rim a SECTION (`takesSection`; no משלכם/part mode). Foot height moves item Δ (`footMoved`, ≤ 9×body); ⌀ grows none; no body size. ANY readout < ½ ס״מ: 1 decimal.

- **An AI's design is edited by its own parts (lib/catalog/model-groups.ts, `check:model-groups`, 2026-12-31).**
  - With `appearance.model` the tree is `modelGroups`, finishes keyed `model:<name>`; Eve's own parts, "+ חלק" and style are not offered.

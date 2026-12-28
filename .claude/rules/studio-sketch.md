---
paths:
  - "app/*/studio/**"
  - "app/meeting/**"
  - "lib/design-document/**"
  - "lib/studio/**"
  - "components/end-panel.tsx"
  - "components/inspector-bar.tsx"
  - "components/canvas-chrome.tsx"
---

# The studio sketch — shell, tables, dressing, hanging

Why and how each rule breaks: `docs/decisions/studio-sketch.md`, same bold title; read it first.

- **THE SHELL (2026-11-09; spec docs/superpowers/specs/2026-11-09-studio-halls-shell-design.md, top bar option 1b — "everything floats").** No header, no document ⋯, never a venue chip.
  - `Inspector` renders TWICE from ONE `inspectorProps` (`part="bar"`/`"groups"`); a new prop needs a home in the bar, a group or the ⋯.
  - A Popover is a picker or a menu; FIELDS live in groups. Toggles wear ONE look (`segmentClass`), never a filled violet chip.
  - The swap picker's list (`SwapList`) is a `VirtualSectionList` of memo'd `SwapRow`s, never a plain map.
  - The user asked: the 3D toggle NAMED "תלת־ממד", DOCUMENT groups ABOVE the list, tool cards at the rail's HEAD, no venue features in the list.
  - The panel is HELD during a canvas drag (`HoldWhileDragging`); Escape is field-first (`escapeLeavesField`); `mode === "hall"` passes no `onDressTable`.

- **The plan list's four plane headings are ONE rule, and the second plane is "עיצוב שולחן" (2026-10-31, the user: "redesign the layer visibility… שולחן / שולחנות — change to עיצוב").** `PanelListHeading`: two presses, never one for both: the LABEL works in that plane only, the EYE shows/hides (never a hover reveal, never `text-faint`). Labels live only in `PLANES` (`lib/studio/planes.ts`); the catalog's `LAYER_LABEL` stays "שולחן".

- **Every selection on the sketch reads in ONE order — in the quick bar and in the groups — and rare verbs live in ONE "…"** Quick bar: at most three numbers → at most one mode verb → `QuickTail` (⋯ last); the angle is `QuickTurn`, never a group. Every group has a mandatory `summary`, warn ones first. The "…" is `moreOf`, same sections, same order on every kind, never a rare verb's icon on a bar.

- **Saved sketches are rows, not a settings list (`sketch_templates`, `lib/studio/sketch-actions.ts`).** `adoptSketch` (`lib/studio/sketches.ts`, `check:sketches`) drops drapes and feature arrangements in another venue. The meeting's `sketch-pick-stage.tsx` draws AND writes the filtered doc.

- **The floor stack settles itself after a drag (`autoStack`, `lib/design-document/stacking.ts`).** The smaller stands on the bigger, in the drag's undo entry. Only a NEW landing lifts, on top (`landOnTop`); a standing pair with a stored `order` (`StackEntry.ordered`) is left alone. `check:stacking`. A rug never rises over a stage alone (`liftsOnto`, EVE-124).
  - `restackTo(…, boxes)` brings what stands on what moved ("לחזית"); "לאחור" carries nothing; a thing sent behind is never cargo.

- **Multi-select on the sketch:** the rubber-band takes what it TOUCHES; the hall editor still encloses.

- **The hall pass draws furniture only** (`shownInPass`; `categoryInPass`). The rest (and what is on a table or banquette) stays in the doc, off canvas, Ctrl+A and clearance. A rug is the hall pass's (the user asked): add a category to `HALL_PASS_CATEGORIES`, not a group.

- **Table numbers on the sketch depend on the pass (`CanvasStage.showTableNumbers`).** Numbering reads the numbers the plan SHOWS (`shownNumbers`, `nextTableNumber`, `tableLabel`; groups.ts), never raw `t.number`. `DesignTable.unnumbered`: no number. Gaps between tables are edge to edge, WITHOUT the chairs.
  - **A reserve table is named R and seats apart (EVE-175).** Also `unnumbered`; named only by `reserveLabels`; seats in `seatCount().reserve`, not `total`; packed as any table.

- **A block of tables is seated round its REAL shape, in its own frame (`lib/design-document/block.ts`, `check:block`; `tableBlock` in components/footprint-shape.tsx).** `blockFrame`: the FIRST member's facing, `blockedSides` by index; `blockSeats` lays the ring, never a world-axis box.

- **Items on a table have real places (`lib/design-document/dressing.ts`, `check:dressing`).** `Placement.position` on a table item is an offset in the TABLE'S OWN FRAME, read only when `DesignTable.arranged` is set; else `autoLayout` places it. Read positions only through `dressingSpots`. A drag or arrange sends EVERY item's place in one `arrangeDressing`.
  - **A spread (EVE-210, `check:scatter`)**: N of one item: ONE placement (`quantity`, `spread`); places DERIVED by `spreadSpots` (seeded per table + `shuffle`), never stored. Read via `dressingSpots` (`copy`, `spotKey`, `onePerPlacement`); only a copy's drag frees it (`freeSpreads`).

- **A runner is not the table's cloth (`isRunner`/`anchorOf`, lib/catalog/categories.ts).** Filed under `tablecloths`, anchor `free`: an item ON the table, never the cloth (`coverOn`), left alone by arranging. Clamp by `DressingSpot.box`, not `chipBox`.

- **Apply to tables in a pattern (`lib/studio/table-patterns.ts`, `check:table-patterns`, `apply-tables-dialog.tsx`).** ONE dialog, 4 kinds: pool → rhythm (`scopedPattern`) from the SOURCE; 2nd shade = other half (`shadeGroups`); map: 1 Tab stop (EVE-166); empty top → מוסיפים (EVE-183).

- **A saved table design IS a table set in the catalog — "עיצובי שולחן" (2026-10-19, the user: "yes merge them").** Worn by `wearSet` (studio-screen), saved by `saveDesign` → `saveProduct` with what hangs over it. `TableDesign` is LEGACY: nothing writes one.

- **A grouped table is dressed AS ITS BLOCK (2026-10-17, the user: "focus on grouped tables should focus on all grouped").** `dressingIds` is every member; items move in the BLOCK's frame (`arrangeOnTables`). `dressing` is the ACTIVE member's id while the SELECTION stays the whole block; never select the member alone.

- **A block is ONE table to every design action (`app/(app)/studio/dressing-units.ts`, 2026-10-17, the user: "the system needs to approach a grouped table as one").**
  - A `DressUnit` is a lone table or a block. Every apply carries a design by RELATIVE SPOT (`relativeSpot`, `landOn`, `carriedDressing`), clamped onto the top, never raw mm.
  - A table wears one cloth of ANY product: every apply passes `coverIds` as `replaces`.
  - A block is ONE SHAPE (`blockOutline`): its number at the outline's `labelAnchor`. EVERY reader of item positions passes the block (`dressingSpots`).
  - Focus mode is sealed: a drop lands only on dressed tables. `pasteInto` never moves a table-frame offset.
  - A proposal's member changes are decided WHOLE (`blockOfChange`, `check:delta`). Ungrouping returns the members' own numbers.
  - `batch()` pushes ONE undo entry, and only if something changed. Clips let go of groups of one (`wholeGroups`, clipboard.ts); `pruneGroups` drops stray ids.
  - **A block dressed alike wears ONE cloth (EVE-131)**: `blockCloth`/`blockClothOf`, drawn once over `blockOutline`, members draw no fall or crease. Drawing only; covers stay per table.
  - A קאנט: ONE band round `blockOutline`, metres billed once (`kantRunIn`, EVE-160); last side stays (`toggleKantSide`); Delete takes all (`kantBandDelete`, EVE-191).
  - **A block a little out of true is ONE outline (EVE-188)**: slits under 30 mm close on every union (`tablesAsOne`); `strictSeams` never for stages or rugs.
  - Its look, or a selection's, writes only the changed field (EVE-193/197): `patchTableStyles` (own keys; `{}` is none), `tableLook` (DRAWN widths), `designWrites` (new target, new step); rules/ui-design-system.md.

- **Where a design item lands is decided by what is UNDER the pointer, before any snap (2026-10-17, the user: "when dragging a design it snaps to another table / also when clicking").** `CarriedItem.landing` (`landingOf`, drag-payload.ts): "table"/"wall"/"hang" items reach `dropProduct` and the armed click at the RAW point. Table hit-tests use the drawn outline (`pointOnTable`/`tableUnder`), not the stored size. No snap before 10px of travel. A press on an item on a table drags the TABLE.
  - A chandelier takes the pointer whole only when selected or its plane is active (`grabbable`).

- **The catalog drawer opens over the sketch to EDIT, not only to add (2026-10-17, the user: "so I will not need to exit & edit and then come back").** The studio passes no `ProductDrawer.onDelete`. In the meeting (`internal={false}`) price, supplier and stock stay untouched.

- **A placed copy has its own height and size (EVE-177, `placed-size.ts`).** Absent = the row's; same row and price. Read `placedHeightMm`/`atPlacedHeight`; edit `ownMeasureActions`; quote: no `ownOf`. No % scale at 100%; a legacy one shows till reset; no fold on open (EVE-203).

- **A table has its own height (EVE-203).** `DesignTable.heightMm` (absent = row's), read by `tableHeightMm`; in a block each keeps its own (`blockTopAt`).

- **Ceiling items are measured from their hang point (`lib/studio/hang.ts`, `check:hang`).** The hang point is the item's visual centre, its target the smallest thing under it (`hangTargetsOf`, sketch + print). `Placement.hangHeightMm` is a rigging fact: quote, packing and procurement never read it. Keep zone edges in `hangWalls`.

- **A ceiling item is hung OVER a table (`Placement.over`, 2026-10-16), and the table carries it.** Its `position` is STILL a room point; `apply()` runs `settleHung` after every action (`hang-over.ts`, `check:hang-over`) unless the action placed it. Keep PlacementNode's halo fill: it takes the pointer. `adoptHung` is the one edit made at load.
  - `removeTable` unlinks (the item stays free); the clipboard copies a table's ceiling along and remaps `over`.

- **Things are spread along a table's SPINE (`lib/studio/spine.ts`, `check:spine`).** `footprintSpine(f)` is derived from the drawing, never a second spine field. Every run of pendants goes through `layHung`.
  - A BLOCK's run goes through its MEMBERS, never its outline's ridge (`blockSkeleton`, `check:block`; EVE-120): spine + ARMS (a T, a cross), shared by `alongRuns`/`runsParam`. A block's `TableBox` comes only from `blockTableBox` (arms only when `fromMembers`).

- **Venue features move in a sketch only when `featureMovable(f)`** (`StructureFeature.movable`; absent = bars and stages). Fixed ones take no pointer and ignore a stored `doc.features` offset. Never write a sketch's move to the venue.

- **A block of chairs in rows is ONE placement of a real chair (`Placement.rows`, `lib/design-document/chair-rows.ts`, `check:chair-rows`; 2026-10-17, the user: "add chairs like this for the canopy — rows of chairs, the rows and how many in a row editable").** `setChairRows` writes `rows` AND `quantity = rows × perRow`, never one alone. NOT in the seating readout or the quote's chairs (deliberate).

- **The evaluation notes round (2026-11-30; spec docs/superpowers/specs/2026-11-30-eval-notes-design.md).**
  - Arrows move the SELECTION (`arrowDelta`, `check:nudge`: 10cm, Shift 50cm, Alt 1cm, screen direction).
  - `chairLookOf(table)` (`check:chairs`) is the ONE reader of a table's chair; never `seatsAround` without it; surfaces read `tableSeats`/`tableHold`. A table set carries the chair by `carryChair`, a דפוס by `patternChair`; the default is `markDefaultChair`'s (EVE-140).

- **150cm:** a copied table lands 150cm off its original, edge to edge (`pasteOffset`, `TABLE_COPY_GAP_MM`); a CUT's paste keeps the small step.

- **A composite placed on the sketch is ONE thing until ״פירוק״ (EVE-125; `lib/design-document/composites.ts`, `check:composites`).**
  - `doc.composites` + `compositeId` on the members, never a `DesignGroup` (a member keeps its block's `groupId`). An item on a table is never tagged (it rides it).
  - `expandToGroups` pulls composites; `soleCompositeId`'s bar comes before a group's; `uncomposite` is one undo entry; `apply` prunes an emptied one. Never regrouped (`regroupsComposite`; `groupAny` hints). Table sets are never tagged.

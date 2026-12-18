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

The studio screen (`app/(app)/studio/`), the meeting's sketch, and the design document's reducer (`lib/design-document/`). This is the short form: each rule's reasoning, history and "how it breaks" list is in `docs/decisions/studio-sketch.md` under the same bold title — Grep for the title there and read that entry before changing the code it covers.

- **THE SHELL (2026-11-09, the user's claude.ai/design board "Studio + Halls - Anatomy"; spec docs/superpowers/specs/2026-11-09-studio-halls-shell-design.md, top bar option 1b — "everything floats").** No header, no document ⋯, never a venue chip.
  - `Inspector` (inspector.tsx) is rendered TWICE from ONE `inspectorProps` object (`part="bar"`, `part="groups"`); a new prop needs a home in the bar, a group or the ⋯.
  - A Popover is a picker or a menu; FIELDS live in groups. Toggles wear ONE look (`segmentClass`), never a filled violet chip.
  - The swap picker's list (`SwapList`, inspector.tsx) is a `VirtualSectionList` of memo'd `SwapRow`s (2026-12-10) — never a plain map of every row.
  - The user asked: the 3D toggle NAMED "תלת־ממד", the DOCUMENT groups ABOVE the list, the tool cards at the HEAD of the rail, no venue features in the list.
  - The panel is HELD during a canvas drag (`HoldWhileDragging`); Escape is field-first (`escapeLeavesField`); `mode === "hall"` passes no `onDressTable`.

- **The plan list's four plane headings are ONE rule, and the second plane is "עיצוב שולחן" (2026-10-31, the user: "redesign the layer visibility… שולחן / שולחנות — change to עיצוב"; moved from the toolbar's `PlaneRail` into the end panel's list on 2026-11-10 — the toolbar and the rail are deleted).** `PanelListHeading`: two presses, never one for both — the LABEL works in that plane only, the EYE shows/hides (never a hover reveal, never `text-faint`). Labels live only in `PLANES` (`lib/studio/planes.ts`); the catalog's `LAYER_LABEL` stays "שולחן".

- **Every selection on the sketch reads in ONE order — in the quick bar and in the groups — and rare verbs live in ONE "…"** Quick bar: at most three numbers → at most one mode verb → `QuickTail` (⋯ last); the angle is `QuickTurn`, never a group. Every group has a mandatory `summary`, warn ones first. The "…" is `moreOf`, same sections, same order on every kind — never a rare verb's own icon on a bar.

- **Saved sketches are rows, not a settings list (`sketch_templates`, `lib/studio/sketch-actions.ts`).** `adoptSketch` (`lib/studio/sketches.ts`, `check:sketches`) drops drapes and feature arrangements in another venue. The meeting's `app/meeting/sketch-pick-stage.tsx` draws AND writes the filtered document.

- **The floor stack settles itself after a drag (`autoStack`, `lib/design-document/stacking.ts`).** The smaller thing stands on the bigger, in the drag's own undo entry. Only a NEW landing lifts; a standing pair with a stored `order` (`StackEntry.ordered`) is left alone. What is NEW lands on top (`landOnTop`). `check:stacking`. A rug never rises over a stage by itself (`liftsOnto`; stages rule, EVE-124).
  - `restackTo(…, boxes)` brings along what stands on the moved things ("לחזית"); "לאחור" carries nothing, and a thing deliberately sent behind is never cargo.

- **Multi-select on the sketch:** the rubber-band takes what it TOUCHES; the hall editor still encloses.

- **The hall pass draws furniture only** (`shownInPass` in studio-screen; `categoryInPass`, lib/catalog/categories.ts). The rest, and anything on a table or a banquette, stays in the document but off the canvas, Ctrl+A and clearance. A rug is the hall pass's — the user asked; add a category to `HALL_PASS_CATEGORIES`, not a group.

- **Table numbers on the sketch depend on the pass (`CanvasStage.showTableNumbers`).** Numbering reads the numbers the plan SHOWS (`shownNumbers`, `nextTableNumber`, `tableLabel` in `lib/design-document/groups.ts`), never raw `t.number`. `DesignTable.unnumbered` is still a table, without a number. Gaps between tables are edge to edge, WITHOUT the chairs.

- **A block of tables is seated round its REAL shape, in its own frame (`lib/design-document/block.ts`, `check:block`; `tableBlock` in components/footprint-shape.tsx).** `blockFrame` puts the members in the frame of the FIRST member's facing, `blockedSides` carried by index; `blockSeats` lays the ring — never a world-axis bounding box.

- **Items on a table have real places (`lib/design-document/dressing.ts`, `check:dressing`).** `Placement.position` on a table item is an offset in the TABLE'S OWN FRAME (before turn and mirror), read only when `DesignTable.arranged` is set; otherwise `autoLayout` places it. Read positions only through `dressingSpots`. A drag or arrange sends EVERY item's place in one `arrangeDressing`.

- **A runner is not the table's cloth (`isRunner`/`anchorOf`, lib/catalog/categories.ts).** Filed under `tablecloths`, it resolves to anchor `free`: an item ON the table that never replaces the cloth (`coverOn`), left alone by the arrange actions. Clamp by `DressingSpot.box`, not `chipBox`.

- **Apply to tables in a pattern (`lib/studio/table-patterns.ts`, `check:table-patterns`, `table-pattern-picker.tsx`).** Every pattern is read relative to the SOURCE table. One item goes through `applyToTables` (never a second copy), a whole table through `copyDressing`.

- **A saved table design IS a table set in the catalog — "עיצובי שולחן" (2026-10-19, the user: "yes merge them").** Worn through studio-screen's `wearSet`, saved through `saveDesign` → `saveProduct` with what hangs over the table. `TableDesign` is LEGACY — nothing writes one.

- **A grouped table is dressed AS ITS BLOCK (2026-10-17, the user: "focus on grouped tables should focus on all grouped").** `dressingIds` is every member; items move in the BLOCK's frame (`arrangeOnTables`). `dressing` is the ACTIVE member's id while the SELECTION stays the whole block — never select the member alone.

- **A block is ONE table to every design action (`app/(app)/studio/dressing-units.ts`, 2026-10-17, the user: "the system needs to approach a grouped table as one").**
  - A `DressUnit` is a lone table or a block. Every apply carries a design by RELATIVE SPOT (`relativeSpot`, `landOn`, `carriedDressing`), clamped onto the top — never the source's raw mm offset.
  - A table wears one cloth of ANY product: every apply passes `coverIds` as `replaces`.
  - A block is ONE SHAPE (`blockOutline`): its number sits at the outline's `labelAnchor`. EVERY reader of item positions passes the block (`dressingSpots(t, chips, block)`).
  - Focus mode is sealed: a drop lands only on the dressed tables. `pasteInto` never moves a table-frame offset.
  - A proposal's member changes are decided WHOLE (`blockOfChange`, `check:delta`). Ungrouping returns the members' own numbers — deliberate.
  - `batch()` pushes ONE undo entry, and only if something changed. Clips let go of groups of one (`wholeGroups` in clipboard.ts); `pruneGroups` drops stray ids.
  - **A block dressed alike wears ONE cloth (EVE-131)** — `blockCloth`/`blockClothOf`: drawn once over `blockOutline`, members draw no fall or crease. A drawing only: covers stay per table.

- **Where a design item lands is decided by what is UNDER the pointer, before any snap (2026-10-17, the user: "when dragging a design it snaps to another table / also when clicking").** `CarriedItem.landing` (`landingOf`, drag-payload.ts): "table"/"wall"/"hang" items reach `dropProduct` and the armed click at the RAW point. Table hit-tests use the drawn outline (`pointOnTable`/`tableUnder`), not the stored size. Nothing snaps before 10px of travel. A press on an item on a table drags the TABLE.
  - A chandelier takes the pointer by its whole body only when selected or the ceiling plane is active (`grabbable`) — otherwise a press on the table under it drags the chandelier off.

- **The catalog drawer opens over the sketch to EDIT, not only to add (2026-10-17, the user: "so I will not need to exit & edit and then come back").** The studio passes no `ProductDrawer.onDelete`. In the meeting (`internal={false}`) price, supplier and stock stay untouched in the draft.

- **Ceiling items are measured from their hang point (`lib/studio/hang.ts`, `check:hang`).** The hang point is the item's visual centre, its target the smallest thing under it (`hangTargetsOf`, shared by sketch and print). `Placement.hangHeightMm` is a rigging fact: quote, packing and procurement never read it. Keep zone edges in `hangWalls`.

- **A ceiling item is hung OVER a table (`Placement.over`, 2026-10-16), and the table carries it.** Its `position` is STILL a room point; `apply()` in actions.ts runs `settleHung` after every action (`lib/studio/hang-over.ts`, `check:hang-over`) unless the action placed the item itself. Keep PlacementNode's halo fill — it takes the pointer. `adoptHung` is the one edit made at load.
  - `removeTable` unlinks (the item stays, free); the clipboard copies a table's ceiling with it and remaps `over`.

- **Things are spread along a table's SPINE (`lib/studio/spine.ts`, `check:spine`).** `footprintSpine(f)` is derived from the drawing — never add a second spine field on a row. Every run of pendants goes through `layHung`.
  - A BLOCK's run goes through its MEMBERS, never its outline's ridge (`blockSkeleton`, block.ts, `check:block`; EVE-120): spine + ARMS (a T, a cross — Ravid: "every arm"), shared by `alongRuns`/`runsParam`. A block's `TableBox` comes only from `blockTableBox` (arms only when `fromMembers`).

- **Venue features move in a sketch only when `featureMovable(f)`** (`StructureFeature.movable`; absent = bars and stages). Fixed features take no pointer and ignore a stored `doc.features` offset. Never write a sketch's move back to the venue.

- **A block of chairs in rows is ONE placement of a real chair (`Placement.rows`, `lib/design-document/chair-rows.ts`, `check:chair-rows`; 2026-10-17, the user: "add chairs like this for the canopy — rows of chairs, the rows and how many in a row editable").** The count is `quantity`: `setChairRows` writes `rows` AND `quantity = rows × perRow` — never write `rows` without the count. Deliberately NOT in the seating readout nor the quote's chairs section.

- **The evaluation notes round (2026-11-30; spec docs/superpowers/specs/2026-11-30-eval-notes-design.md, plan …/plans/2026-11-30-eval-notes.md; Ravid's five notes after a test evaluation).**
  - Arrows move the SELECTION (`arrowDelta`, lib/studio/nudge.ts, `check:nudge`: 10cm, Shift 50cm, Alt 1cm, screen direction).
  - `chairLookOf(table)` (lib/catalog/chairs.ts, `check:chairs`) is the ONE reader of a table's chair — never call `seatsAround` on a table without it; surfaces read `tableSeats`/`tableHold`. A replaced design carries the chair (`carryChair`).

- **A table's chair is SEEN and CARRIED (EVE-140, 2026-12-18).** Base chairs skip a studio with its own (`standardItemsOf`); the default is `markDefaultChair`'s rule; a דפוס carries it by `patternChair`.

- (Same round — the copy gap.) **150cm:** a copied table lands 150cm beside its original, edge to edge (`pasteOffset`, `TABLE_COPY_GAP_MM`, lib/studio/clipboard.ts); a CUT's paste keeps the small step.

- **A composite placed on the sketch is ONE thing until ״פירוק״ (EVE-125; `lib/design-document/composites.ts`, `check:composites`).**
  - `doc.composites` + `compositeId` on the members — never a `DesignGroup` (a member keeps its block's `groupId`). An item on a table is never tagged; it rides its table.
  - `expandToGroups` pulls composites; `soleCompositeId`'s bar comes before a group's; `uncomposite` is one undo entry; `apply` prunes an emptied one. Never regrouped (`regroupsComposite` in the reducer; `groupAny` hints). Table sets are never tagged.

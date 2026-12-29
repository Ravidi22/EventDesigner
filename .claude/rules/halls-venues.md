---
paths:
  - "app/*/halls/**"
  - "lib/venues/**"
  - "components/venue-*.tsx"
  - "components/*glyph*.tsx"
  - "lib/studio/anchor.ts"
  - "lib/studio/rail.ts"
  - "lib/studio/cover.ts"
  - "lib/studio/shaped-outline.ts"
  - "lib/scene/envelope.ts"
  - "lib/scene/structures.ts"
  - "lib/events/plan.ts"
---

# /halls and venue structures

The venue's own plan: walls, doors and windows, features, zones, curtains, LED, pergolas, pools, the venue's default tables. This is the short form: each rule's reasoning, history and "how it breaks" list is in `docs/decisions/halls-venues.md` under the same bold title. Grep for the title there and read that entry before changing the code it covers.

- **/halls is the sketch's canvas, not a cousin of it (2026-10-16, the user: "match the /halls canvas to the updated sketch canvas").**
  - A zone is edited from its row's ✎ (`zone-dialog.tsx`); its outline is reshaped point by point with `RegionOutlineEditor`.
  - `StructureFeature.locked`: selectable, no drag or handles, Delete passes over it. The ground (`surface`) moves only once already selected; while a tool is armed no feature or zone takes the pointer. A feature drawn as a pointer-less picture carries a transparent footprint as its hit area.
  - A venue stage's stairs ARE the sketch's edge items (`StructureFeature.edgeItems`, `lib/venues/stage-edges.ts`, `check:stage-edges`, `components/stage-edge-handles.tsx`). Never add a venue-only stairs rule: change the sketch's. Stairs and a ramp only (`VENUE_EDGE_KINDS`); no flights on placement — the user asked for none.
  - Legacy reads stay: the old one-flight `stairs` field (lib/venues/stairs.ts) is read into `edgeItems` on first read, and `columnStacks` reads a pillar stored as a stack of footprints.

- **A wall is SPLIT by adding a point, and its old id lives on (2026-11-20, connected drawings plan 1a; spec docs/superpowers/specs/2026-11-20-connected-drawings-design.md §5, the user: "add a middle point or separate a wall by adding another point").**
  - `splitWall` (lib/venues/wall-split.ts, `check:wall-split`) writes `VenueStructure.wallLineage`, since drapes, curtains and LED hold wall ids. Never look a wall up by id without `wallTrack` / `wallChain` / `hasWall` / `openingsAlong` / `typedHeightAlong` (lib/studio/anchor.ts).
  - `joinWalls` gives a split's chain its ORIGINAL id back; both old ids keep naming their stretch.
  - Gesture rules are lib/venues/wall-edit.ts (`check:wall-edit`); halls-screen only wires them. A drop is judged where the pointer last put the corner, never off the last render.

- **The /halls round of 2026-10-17 (the user's list).**
  - A sketch takes a MOVABLE venue feature out with `FeaturePlacement.removed` (`arrangedStructure` drops it); nothing at the venue is ever deleted.
  - `StructureEntrance.measureFrom` only names the corner the fields measure from; storage stays `distanceMm` from node a to the middle (`doorOffsets`/`doorDistanceFrom`).
  - The rotate knob is painted in PlanCanvas's `topmost` layer on both canvases; figures keep off it (`rotateKnobPoint`). Never draw a handle where a figure painted later can cover it.
  - A face-filling surface (`StructureFeature.fillsFace`, `lib/venues/face-surfaces.ts`, `check:face-surfaces`) is re-laid by `syncFaceSurfaces` inside the SAME history entry (`settleWalls`). Its face is read off its own outline, never a stored point. No drag, resize, turn, nudge, align or group carry (`followsWalls`). `asOutline` is EXACT.
  - Changing a surface's material drops the old tint (`surfaceMaterialPatch`); /halls' band takes a surface only when it holds all of it; the sketch's clearance skips surfaces.
  - A zone made of features (`lib/venues/feature-zones.ts`, `check:feature-zones`) is re-derived on every read from the VENUE's features: a sketch's nudge does NOT move it.
  - Stairs only where somebody climbs (`takesEdgeItems`); only a STAGE's bare edge is a warning (`edgesMatter`). Never add a venue-only stairs rule.
  - "הצגת מידות" draws ONE door chain per wall, never a chain per door.

- **The קוליסאום round of 2026-10-24 (the user: "the pool should be on the stage, in each pool section there are 2 עמודים… add to the hall option to add עמוד… improve the trees and vegetation").**
  - A column is kind `column` (lib/venues/column.ts, `check:column`): its footprint is the PLINTH.
  - In 3D what is built stands on the floor under it (`floorUnder`); a tree stands where its TRUNK is: its footprint is its crown.

- **The אמרה round of 2026-10-30 (the user's three notes: windows / ויטרינה on a wall, the office-and-kitchen block "as a building with a ceiling, not a zone", a מזרקה in the middle of the קוליסאום's pool).**
  - A window is an entrance (`StructureEntrance.kind`, absent = door; `sillMm`/`headMm` absent = a ויטרינה; `check:structure`). Its selection kind stays `"door"`; only readers about a SWING filter with `isDoor`.
  - A building is a face-filling `structure`; in 3D its walls plus a roof, never a solid (`buildingsOf` in envelope.ts).
  - The venue's curtain (kind `curtain`, lib/venues/curtain.ts, `check:curtain`): its box is DERIVED from the span and written with it (`curtainPatch`), re-laid by `syncCurtains` in `settleWalls`. Lengths are ALONG the wall (`wallTrack`); the quote bills a drape by the ARC. Pinned, never counted, no snap edge, hang target or clearance obstacle.
  - How it meets each opening: below. `curtainPieces` derives the pieces on every read; the stored span stays whole.

- **The curtain at an opening (2026-12-21; spec docs/superpowers/specs/2026-12-21-curtain-at-openings-design.md).** `curtainAtOf` (lib/venues/curtain.ts) is the ONE reader of `StructureEntrance.curtainAt` (absent = covered / parted / header / tied; doors AND windows); legacy `curtainClear` reads as parted, never written (`curtainAtPatch`). Gaps are DERIVED (`curtainGaps`); a merged gap: the most open mode, the highest head. No header or tied cloth enters an opening's clear box (`check:curtain`, `check:scene-curtain-openings`).

- **The venue-plan round of 2026-11-07 (spec docs/superpowers/specs/2026-11-07-venue-heights-rails-and-covers-design.md; the user's list: wall heights, window heights, curves on any shape, פרגולה, curtains off the wall, LED, a carpet on a surface, a pool's שפה, a rug's קונטור).**
  - `Wall.heightMm` (0 = the room's) is read first by `wallHeightMm` (lib/scene/envelope.ts) and wins over the room either way; a wall curtain hangs from `wallCurtainTop`. Never drawn on the plan or on paper.
  - A rim (`StructureFeature.rim`, lib/venues/rim.ts, `check:rim`) is a band INSIDE the outline; the water is `insetOutline`. The rim is floor: clearance and the tape read a pool as its water.
  - Bows and rounded corners (lib/studio/shaped-outline.ts, `check:shaped-outline`): never walk a feature's `outline` as straight sides: `featureFootprint` + `footprintPolygons`. The catalog shape editor has NO corner radii: `seatSides`/`blockedSides` read sides by index.
  - A curtain hangs on a RAIL (lib/studio/rail.ts, `check:rail`, `resolveRail`). Never read `p.span` or `f.curtain.wallId`: `railOf(p)` / `curtainRail(f)`; nothing new writes them. `curtainOf(f)` is the WALL reading alone. `anchor: "wall"` means "hangs on a rail". `CurtainStyle` and `dropMm` are drawing and 3D only.
  - A contour (`Border`, lib/catalog/border.ts, `check:border`): `Placement.border` absent = the row's, `null` = none here; `borderOf` is the one reader. Bands are cut with `evenInset`, NEVER `insetOutline`. Quote, packing and orders never read it.
  - A carpet over a surface or a stage (`Placement.cover`, lib/studio/cover.ts, `check:cover`): its outline is DERIVED and WRITTEN onto the placement (`settleCovers` in `apply()`, `adoptCovers` on open). It takes no drag, knob or grip.
  - A pergola is one definition in both worlds, and a ROOF (lib/venues/pergola.ts, `check:pergola`): `pergolaGeometry` is the only geometry. A hired `pergolas` row resizes through `defaultResize`, NEVER `sizing: "stretch"`. Only its POSTS are obstacles.
  - What hangs reads `roofAt` (lib/venues/roofs.ts, `check:roofs`), never "the tallest ceiling on the plan".
  - Sails and ceiling drapes (lib/studio/ceiling-cloth.ts, `check:ceiling-cloth`): cloth is the CATEGORY's (`clothKindOf`), never the rail's; readers go through `clothView`; defaults are ABSENT fields. Never a clearance obstacle; a sail tied to the room is never copied.
  - LED (lib/venues/led.ts `check:led`, lib/scene/led.ts `check:scene-led`): a strip is told from a drape by CATEGORY (`isLedStrip`); `WallRail.heightMm` 0 = the floor line, absent = under the wall's top. In 3D it glows, it never lights. The venue's `led` and `screen` are never counted or quoted.

- **The VENUE's own chairs in rows are a feature of their own** (kind `seating`, `lib/venues/seating.ts`, `check:seating`). Width × depth are DERIVED and written with the rows (`seatingPatch`). ONE drawing for both kinds of block: `ChairRowsDrawing`. Never counted, quoted or packed.

- **Ceiling rods are gone**: a stored `rigs` key is ignored on read. Don't bring them back.

- **The /halls rail round of 2026-11-19 (the user: "give them their shape icon", then "פרגולה with custom legs (none or custom)" and "add all the things from my catalog, but make it separate"; same branch).**
  - `Pergola.posts` are `PergolaPostSpot { side, t }`: an edge index and a FRACTION; `Pergola.legs` absent = auto. Venue feature only.
  - A catalog row in a venue is kind `item` (lib/venues/item.ts, `check:venue-item`): a COPY, never a link, and never price, cost, supplier, stock, photo or another catalog's ids. Never quoted, counted or packed.
  - Both rail tabs are `VirtualSectionList`s (2026-12-10): the build tab lists LINES of three tiles (`chunkRows`, measured). Never put the tiles back in a plain `ToolGrid`.

- **The pool / billiard / default-tables round of 2026-11-20 (the user: "why can't I put a table on /halls… height on a pool doesn't really work in the 3D… I want to be able to add a pool table"; answers: a pool table = a BILLIARD table, a table on /halls = the venue's DEFAULT LAYOUT).**
  - A pool's own `heightMm` raises its wall (`poolWallMm`, `check:envelope`), cutting nothing from the floor; 0/empty = sunk.
  - `billiardLayout` (lib/catalog/game-tables.ts, `check:billiard`) is the ONE layout for the plan and the room.
  - A table on /halls is the venue's DEFAULT TABLE LAYOUT (kind `table`, lib/venues/venue-table.ts, `check:venue-table`). It is never the room: `eventPlan` (lib/events/plan.ts) takes every venue table OUT of `structure` and hands those inside the event's zones over as `EventPlan.layoutTables`.
  - A new event's drawing is seeded on the server (`seedEventDocument`, lib/studio/sketch-actions.ts) marked `layoutAdopted`, and skips an event that already has a drawing. The studio copies them only into an EMPTY drawing not yet `layoutAdopted`, as ONE undo entry.

- **A door opens the same way on every surface (EVE-123, 2026-12-16).** "Inward" is ONE rule, `lib/venues/door-swing.ts` (`check:door-swing`): probed at the door, the SMALLER enclosed room wins; read off the walls alone, never a centroid or the event's zones. Plan surfaces pass `doorInteriorHint`, 3D `doorInward`. A single leaf's jamb is `hingeAt` ("a" absent / "b", `hingeOf`), node-relative; `mergeNodes` flips it onto a reversed wall.

- **A door's LOOK is one reader (EVE-135, 2026-12-20).** `leafStyle`/`finish`/`colour` (optional) are read ONLY by `doorLookOf` (lib/venues/door-look.ts, `check:door-look`); written by `doorLookPatch` (defaults stored absent, a new finish drops the colour). 3D builds the leaf from `doorLeafPieces` (lib/scene/door.ts, `check:scene-door`); a flush leaf stays ONE slab; the plan draws `DoorSymbol` (components/door-symbol.tsx) on every surface.

- **A wall round its openings is ONE face (EVE-168).** One `panel` (`wallFaceLoops`), no lintel.

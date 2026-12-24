---
paths:
  - "**/stage.*"
  - "**/stage-*"
  - "**/stages-*"
  - "app/*/outputs/sheet-stage.tsx"
  - "lib/studio/rug-*.ts"
  - "**/stair-carpet*"
  - "**/*deck*"
  - "**/bench*"
  - "**/edge-*"
  - "**/*climb*"
  - "lib/studio/wall-clip.ts"
  - "app/*/studio/missing-pieces.tsx"
---

# Stages — decks, edge items, fill tool, climbs

A stage is ONE placement whose decks are derived. Everything about building, drawing, finishing and printing stages. This is the short form: each rule's reasoning, history and "how it breaks" list is in `docs/decisions/stages.md` under the same bold title — Grep for the title there and read that entry before changing the code it covers.

- **A stage is ONE placement; its decks are derived (`lib/design-document/stage.ts`).** `Placement.stage` holds the outline (in the placement's own frame), the front edge and the deck variants it may use — never the decks; every reader lays them through `layStage`.
  - Built from every rectangular, unarchived product in `stages` AND `stage-decks` — don't restrict it to `stage-decks`; the user asked for their own stages to be used.
  - The fill (`lib/studio/stage-fill.ts`, `check:stage-fill`) never mixes deck families and always lays in the stage's OWN frame, then carries it into the room.
  - `levels` PARTITION the floor with the base, never stacked. `stairs` holds every edge-item kind (stairs, `bench`, `barrier`, `backdrop`, `ramp`).
  - Drawing (`lib/studio/stage-draw.ts`, `check:stage-draw`): sides hold to the room's 45° grid as well as the wall's or the first side's frame, never to the wall or the first side ALONE.
  - Never snap a stage to a fixed module: lengths pull to `lengthSnapper`, otherwise exact to the cm.
  - The outline stays CENTRED on its box — every outline edit goes through `reframeStage`. Edge items are carried by where they stood (`rehomeEdgeItems`), never by side number.
  - A new stage carries NO edge items: no creation path calls `defaultEdgeItems` — the user asked the default off.
  - Railings are `studio_settings.stage_railing_above_mm`, never on the front.
  - Drawn or laid by hand it is the same stage: `check:stage` builds a 6×4 both ways and asserts they match — keep it passing.
  - Stairs, skirt and edge items reach the quote through their own rows (`stairsVariant`/`skirtVariant`/`benchVariant`/`barrierVariant`), falling back to the studio's first row of that category.
  - Design items dropped on a banquette carry `Placement.perch`: removing the stage removes them, copying it copies them. Delete with an edge item picked out removes THAT item, not the stage.
  - Stages pushed flush but not merged judge their edges with `besideNeighbours` (a shared side is not open); `trimSeams` removes items on it.
  - `installStageBasics` installs deck/stairs/skirt keys only, never the whole base library.

- **Where the FLOOR changes height, stairs and a ramp are venue features of their own** (kinds `stairs`/`ramp`, `lib/venues/climb.ts`, `check:climb`) — not `FeatureStairs`, which needs a deck.
  - `heightMm` is the height climbed; risers and a ramp's 1:12 run are derived. A ramp steeper than 1:12 is REPORTED, never refused.
  - On printed sheets they are `Solid` kind `fixed`: measured TO, never sized or tied.
  - A RENTED flight or ramp in one event is a placement (`lib/studio/climb-item.ts`, `check:climb-item`): `Placement.climb`, its run `sizeMm`'s depth, edited through `setPlacementClimb` (keeps the HEAD in place). At /halls the same rows land as venue kinds (`CLIMB_BY_CATEGORY`), never as a stage.

- **Stage decks are the 244 sheet and its strips** (`deck-244x122/80/60/40`; `deck-200x100`/`deck-100x100` are retired keys). Running `catalog:standard` on org …0001 would add a duplicate sheet.
  - Decks sharing one side of exactly the same length are one family; same height still required.
  - Round things are measured as round (`asRound`/`curveSides` in lib/outputs/measurements.ts), never a figure per sampled side.

- **Rounded corners and a bowed front are a RECTANGLE's shape fields, built by the fill tool (`StageBuild.roundedMm / roundedAt / bowMm`; `shapeRect`/`roundCorners`/`bowFront` in stage-draw.ts, `check:stage-draw`, 2026-10-11).**
  - Stored as the shape of the PLAIN rectangle and rebuilt from the box (`shapedRect`) — no base polygon is kept; `mergeStages` strips the fields.
  - An arc's INTERIOR vertices are `smooth`, its TANGENT points REAL corners — mark them smooth and the rectangle collapses into one side and loses its front.
  - A CLOSED curved rim is finished by its skirt: `edgeGaps`/`fillGaps` exclude rims unless asked `{ rims: true }`.
  - Flush edge items on two stages are drawn as one run (`lib/design-document/edge-runs.ts`, `check:edge-runs`) — drawing only; the quote, packing and `EdgeItemHandles` stay per item.
  - Banquettes of two stages that meet square turn a corner (`edgeCornersAcross`): flush stages meet at an INSIDE corner, a mitre (drawing only); an OUTSIDE seat comes only from overlapping stages and is counted (`measureTotals`). LOOSE banquettes that touch are DRAWN as one run (two pieces; a 90° square is never counted) — EVE-67.

- **A banquette has two sides, and a catalog banquette is a seat on its own (`lib/design-document/bench.ts`, `check:bench`, 2026-10-11).** ONE layout (`benchLayout`) for the edge item (`StageStair.bench`) and a free `stage-benches` row (`Placement.bench`).
  - `back` is the STAGE side of an edge item (default chairs), −y standalone; `front` is the room side, +y (default none).
  - A chairs side's top is `BENCH_TOP_MM` above the surface its chairs stand on. A sofa side's seats count and pack NO chairs.
  - `benchOf` in lib/studio/catalog-resolver.ts is the one definition of the standalone banquette. Seated and numbered (`benchIsNumbered`) it is a NUMBERED UNIT; `nextTableNumber`/`freeNumbers` reserve its number.
  - Deliberately tables-only: the legend, kits/`seatingSummary`, quote sections, the undressed list, setting-out, ungroup, zone sheets.

- **Edge items may be set INTO the stage, and a curved rim is one side** (`StageStair.inner`, `StageBuild.smooth`). An inner flight is recessed: decks are laid AROUND it and it comes off `stageAreaMm2` and the skirt.
  - A MOVE never sinks a flight: `settleDrag` calls `settleEdgeItems` with `inner: false`; a click through `placeEdgeItem` is the one place a flight is set in.
  - Edge items are addressed by SIDE (`stageSide`); runs carry `EdgeRun.path` — draw them as polylines.
  - An edge item's grips stand a few screen px PAST its ends, never on its body: a press on the body only slides, a plain click only selects.
  - Two items never share a stretch of a side (`shareSide`/`freeStretch`, `resolveOverlaps`, `check:stage`); a SLIDE stops flush. No new path writes `stairs` without going through one of these.
  - Ctrl+G over stages: touching → merge (`mergeTouching`), apart → group. A stages-only group gets the stage-group bar, never the generic group bar.
  - Structural ids use `firstVariantId`, never `defaultVariantId`.

- **A stage may be any shape** (`isShapedPiece`/`pieceOutline`, `StageBuild.pieces`, `check:stage`). A one-piece drawing in `stages`/`stage-decks` becomes a stage of its own outline, standing on ITSELF whole; stretched or scaled off its catalog size it is built of decks.
  - On a merge (`unionShapes` for anything not square) edge items are re-homed by SIDE, pieces by `carryPieces`.
  - A ROUND stage (`stageIsRound`) is scaled whole (`scaleStage` — drops pieces).
  - `layStage` is memoised per stage object.

- **Curves and angled sides are built of PIECES, never cut decks or stair-stepped strips (`lib/studio/stage-rim.ts`, `check:stage-rim`; the build in `fillWithDecks`, `check:stage-fill`; 2026-10-16, the user: "the crew has curve decks — add them to the catalog, same as a triangle").**
  - Rows start AT the front line (`frontParts`), never at the tip of an apron in front of it.
  - Decks fill the rectilinear CORE; the RIM is cut into pieces (`rimSegments`). A piece the studio lacks is `StageLayout.missing` (`MissingPieces`, app/(app)/studio/missing-pieces.tsx) and makes the quote line `partial`.
  - A leftover narrower than the narrowest deck, or a plain rectangle among the decks, is BARE, never a piece to buy.
  - `lengthSnapper`/`deckModule` ignore shaped pieces.

- **The stage round of 2026-10-28 (the user's crew plan, "במות 26.10 אמארה.pdf": "mine should look like it"; the fill "creates & aligns the stages in a weird way").**
  - The printed stage plan colours each deck by its HEIGHT (`lib/outputs/deck-colours.ts`, `check:deck-colours`) and labels it with its size (`deckLabel`) — no deck numbers.
  - A long STRAIGHT angled side gets a row of whole sheets TURNED along it (`bevelRow`) — the user chose this over cut pieces; the zig-zag is counted bare, never missing.
  - A curve too big to be one piece has its rim cut on the deck SEAMS, never at its chord corners (`coreOutline`).
  - A typed length that folds the outline or leaves a side under 10cm is refused (`setSideLength` in stage-draw.ts).

- **The stage round of 2026-10-31 (the user's list).**
  - A stage never crosses a wall (`lib/studio/wall-clip.ts`, `check:wall-clip`); touching is not crossing (`WALL_CLIP_TOL_MM`).
  - At a door an INNER flight goes into the stage (`baseAtDoor`); never an outer flight through the doorway.
  - The fill is let settle (`app/(app)/studio/use-settled.ts`). Never put `layStage` back on the live value.
  - Decks put by hand (`lib/studio/deck-move.ts`, `check:deck-move`): `StageFillState.pieces` are in the ROOM's frame; every verb is ONE `DeckAction`.
  - A HOLE is `StagePiece.hole`: no deck counted, `stageAreaMm2` less it, the 3D platform cut through (lib/scene/stage.ts).
  - A rug's corners round (`Placement.corners`, four radii in mm; lib/studio/rug-shape.ts, `check:rug-shape`): a drag rounds THAT corner only — the user asked. Every reader passes the SHAPE; stretching keeps a radius.
  - Stages merged at different heights keep them: the stage is at the LOWEST part's height, every higher part a `StageLevel`.
  - Flights of one stage that meet are one run (`edgeJoints`, derived, nothing stored).

- **A rug may run UNDER a stage (EVE-124, 2026-12-16).** A rug is never lifted over a stage, table or object by itself (`liftsOnto` in lib/design-document/stacking.ts, `check:stacking`): only over the stage it is LAID on (`StackEntry.on` ← `Placement.cover.stageId`) or another rug; on a stage by hand = "לחזית".
  - In 3D a rug lies on a sketch stage or podium only when the plan paints it ABOVE it (`rugBase`, lib/scene/elevation.ts, `check:elevation`); a rug counts only at its own level.
  - The printed map draws its edge under a stage as a hidden line (`HiddenUnder`, `HIDDEN_DASH`, legend "שטיח מתחת לבמה").

- **The rugs round (2026-12-18, EVE-126–129; spec docs/superpowers/specs/2026-12-18-rugs-round-design.md).**
  - A rug's FORM is read off its outline (`rugFormOf`): מלבן has none; עיגול/אליפסה = `ellipseOutline`; חופשי = the area pen. Billed by TRUE area (`rugAreaMm2`).
  - A JOIN is derived, never stored (`planRugJoins` in catalog-resolver, the ONE member rule): a Ctrl+G group of touching `rugs` rows draws ONE outline; each member stays its own quote line.
  - A stage's SOFT surface runs down its flights (`surfaceIsCarpet`/`flightCarpeted`/`cornerCarpeted`, lib/design-document/stair-carpet.ts, `check:stair-carpet`): read off the row (no `texture`/`textureImage`), never the category alone. `StageStair.bare` opts out; a corner only when both flights are carpeted. Drawings and the m² (`MeasureContext.isCarpet`) ask the same functions.
  - `Placement.print` (lib/studio/rug-print.ts, `check:rug-print`): one per rug, through `cleanPrint` (our own file URLs only, `printUrlOk`), held on the rug by EVERY size/shape edit (`withPrintHeld`); an upload lands by `setPlacementPrintImage`. In 3D its film is CUT OUT along a non-JPEG picture's clear pixels (`imageAlpha`: alpha test + coverage, opaque pass — never `transparent`, which sorts it against glass) and casts no shadow (2026-12-23).

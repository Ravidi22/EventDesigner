// ADR-4: the Design Document is a pure data structure that knows nothing about display.
// The 2D canvas, the operational PDF, and the phase-2 3D scene are all renderers of THIS.
// Shared verbatim between client (canvas) and server (packing list, quote) — principle #2.
// DesignTable.style (below) doesn't violate this: it's the designer's colour/dash *choice* for a
// table — design intent, serialisable, renderer-agnostic plain data — not a rendering concern.
// resolveStyle (lib/element-style.ts) is what turns it into pixels, and it lives outside this file.
import type { ClearArea } from "@/lib/venues/clear-area";
import type { ElementStyle } from "../element-style";
import type { Rail } from "../studio/rail";
import type { CurtainTie } from "../studio/curtain-tie";
import type { Border } from "../catalog/border";
import type { ClothSpec } from "../catalog/cloth";
import type { AislePlacement } from "../catalog/aisle";
import type { EdgeCurve } from "../studio/hall";
import type { Footprint } from "../studio/footprint";

export type Layer = "table" | "floor" | "ceiling";

export interface Point {
  x: number;
  y: number;
}

// A table on the plan, drawn in the meeting's hall-sketch stage.
export interface DesignTable {
  id: string;
  type: string; // "round" | "rectangle" | "knight" ... (drives smart-apply, F-3.3)
  number: number; // human-facing table number for the placement map
  /** Left out of the numbering — a cocktail table, the gift table, a table for the band. It is still
   *  a table (drawn, seated, dressed, quoted and packed), but no number is drawn on it or printed for
   *  it, renumbering passes it by, and it uses up no number. `number` is kept underneath, as a
   *  grouped table keeps its own, and is reissued only if another table has taken it by the time it
   *  is numbered again (freeNumbers in ./groups.ts). Absent = numbered, which is every table. */
  unnumbered?: boolean;
  /** A RESERVE table (שולחן רזרבה, EVE-175): set out in case, not for a guest. Always `unnumbered`
   *  too (the reducer sets and clears the two together), so it uses up no number; it is named "R" on
   *  every surface (or "R1", "R2"… when the plan has several — `reserveLabels` in ./groups.ts), and its
   *  places are counted apart from everyone else's (`SeatCount.reserve`, ./seat-count.ts). Otherwise
   *  a real table: dressed, set, packed and quoted like any other. Absent = not a reserve table. */
  reserve?: true;
  position: Point;
  rotation: number; // degrees
  diameterMm?: number;
  widthMm?: number;
  depthMm?: number;
  seats?: number;
  /** How many of this table's chairs are spoken for. Drawn on the plan under the number as `4/12`,
   *  which is the one question a seating plan is repeatedly asked and could never answer: is this
   *  table full, and where is the room I still have.
   *
   *  TYPED, against this codebase's standing preference for derived facts — the same exception
   *  events.confirmedAt earns, and for the same reason. There is no guest list in this app to
   *  reduce, so there is nothing to derive it FROM; a count that is only ever wrong when the
   *  designer stops maintaining it is not the "status somebody forgot to flip" failure, because
   *  nothing downstream orders, bills or schedules off it. It is a note on the drawing.
   *
   *  Absent on every table drawn before this existed, and on a fresh drop — a new table starts
   *  empty. It is NOT clamped to `seats`: 13 at a table for 12 happens, and the plan says so in
   *  alert ink rather than quietly refusing the number the designer just typed.
   *
   *  Typed for an event with NO guest list only. Once the event has one (EVE-213) every surface shows
   *  the people the list puts at the table instead (lib/seating/units.ts `withSeated`, never saved);
   *  this number stays in the document and is read again if the list is deleted. */
  seated?: number;
  /** The sides of THIS table nobody sits at, overriding its catalog row's (MapAppearance.blockedSides)
   *  — a table pushed against a wall on this plan. Indices into seatSides() of its footprint. Absent
   *  = inherit the catalog's; an empty list = open all round, whatever the catalog says. */
  blockedSides?: number[];
  /** Which chair stands round THIS table — a row of the catalog's `chairs` category. Absent = the
   *  studio's default chair (lib/catalog/chairs.ts), which is every table ever drawn: most rooms are
   *  one chair, and the plan only has to say so where a table differs (the head table's armchairs).
   *  It is what the chairs sheet names per table and what the packing list counts the chairs as. */
  chairVariantId?: string;
  style?: ElementStyle; // free-form per-table look (fill/stroke/dash); absent = the renderer's default
  /** Drawn as its own mirror image — see Placement.mirrored, which this means exactly. */
  mirrored?: boolean;
  /** The size THIS table was stretched to on the plan, for a catalog row that allows it
   *  (Product.resize) — a banquet run laid out to the length of the room. The bounding box of its
   *  shape, like Placement.sizeMm. Absent = the catalog's size, which is every table ever drawn. */
  sizeMm?: { widthMm: number; depthMm: number };
  /** THIS table's height for this event, mm, whole centimetres — a bar table at 105, a lounge table at
   *  40 — over its catalog row's `dimensions.heightMm` (EVE-203, lib/design-document/placed-size.ts
   *  `tableHeightMm`, the one reader). Absent = the row's, which is every table ever drawn. */
  heightMm?: number;
  /** The shape a table with NO catalog row is drawn, seated and hit as — a venue's half-round, oval or
   *  hand-drawn table that matched none of the studio's rows (lib/venues/venue-table.ts), in its own
   *  frame, its box `widthMm` × `depthMm`. Absent = the circle or rectangle its numbers describe, which
   *  is every other row-less table; a table WITH a row is always drawn by its row (and a swap to one
   *  drops this). */
  footprint?: Footprint;
  /** The group this table belongs to, if the designer pushed several together and said they are one
   *  table now. A grouped table draws NO number of its own — the group carries the one number they
   *  share — and the chairs go round the outside of the lot rather than into the seam between two
   *  tables nobody can sit in. See DesignGroup. */
  groupId?: string;
  /** The placed COMPOSITE this table is part of (PlacedComposite) — absent on a loose table. */
  compositeId?: string;
  /** Where this table sits in the floor stack — see lib/design-document/stacking.ts and the note on
   *  Placement.order. A rug, a table and a candlestick are one stack, because what a designer
   *  overlaps is not sorted by category: a head table stands on a staging deck and a plinth stands
   *  on a rug. Absent on every table ever drawn, which is what keeps the default look. */
  order?: number;
  /** The catalog row this table is a copy of, set when it was dragged in off the rail. Absent on
   *  tables placed by the old toolbar tool, which is why every reader has to keep a fallback.
   *
   *  It earns its place twice: the plan draws the item's REAL outline through it (a חצי עיגול is
   *  not the 120×60 box its dimensions describe), and it is what puts a table on the packing list
   *  and the quote — a table drawn on the plan is a table the crew has to bring, and until tables
   *  came out of the catalog there was no row to count. */
  variantId?: string;
  /** The items on this table were placed by the designer — in the table's focus mode, or by one of
   *  its arrange actions — and each one's `position` is where it stands, in this table's own frame.
   *  Absent = laid out automatically every time it is drawn (lib/design-document/dressing.ts), which
   *  is every table dressed before this existed and every one dressed by "apply to all tables". */
  arranged?: boolean;
  /** Pinned where it stands on THIS plan — /halls' `StructureFeature.locked` for the sketch: it
   *  still selects (so it can be unlocked, dressed, renumbered, its chairs changed), but takes no
   *  drag, no nudge, no handle, no turn, no flip, no יישור, and Delete passes over it. A copy is
   *  never born locked (lib/studio/clipboard.ts). Absent = free, which is everything ever drawn. */
  locked?: boolean;
  /** The PLACE SETTING laid at every seat of this table (EVE-132, lib/design-document/place-setting.ts):
   *  what stands in front of one chair, laid again in front of every chair the table seats — so it
   *  follows `seats` with nothing to keep in step. The table's OWN copy, edited in place on the
   *  sketch; a saved set (`place-settings` row) is copied in, never referenced live. A block's members
   *  carry the same copy. Absent = none — the room then shows only its illustration. */
  setting?: PlaceSetting;
}

/** One piece of a place setting, in the SEAT FRAME (lib/design-document/place-setting.ts): origin = the
 *  point of the table's edge straight ahead of the chair, +y INTO the table (away from the diner), +x
 *  the DINER'S RIGHT — physical, never flipped for RTL. mm. */
export interface SettingPiece {
  id: string;
  /** The catalog row (a shade's id, or the row's own when it has none). */
  variantId: string;
  x: number;
  y: number;
  /** 0 = as the row is drawn, its front toward the diner; clockwise seen from above. */
  rotationDeg: number;
  /** "של האולם" — the hall's own: drawn on the plan and in the room, never packed, ordered or quoted. */
  venue?: boolean;
  /** A napkin's fold. Absent = "flat". */
  fold?: "flat" | "ring" | "pocket";
  /** The piece this one stands on (a plate on its charger, a napkin on the plate) — the room stacks by it. */
  on?: string;
}

/** What stands in front of one chair (DesignTable.setting, and a saved set's MapAppearance.setting). */
export interface PlaceSetting {
  pieces: SettingPiece[];
  /** The saved set (a `place-settings` row) this copy was worn from — its name and package price on
   *  the quote while the copy is unchanged. Whether it changed is DERIVED, never flagged. */
  fromId?: string;
  /** The stamp (`settingStamp`) of the set's recipe when this copy was worn (EVE-147). "Changed" is
   *  measured against it, so a set edited in the catalog since leaves this copy an OLDER one, not a
   *  changed one. Absent (worn before stamps) = measured against the row's recipe as it is now. */
  fromStamp?: string;
  /** פחת for the packing list, whole percent. Absent = 5 (DEFAULT_SPARE_RATE). Never in the quote. */
  spareRate?: number;
}

/** A drape's run along one wall of the venue, as fractions of that wall's length (0 = the wall's
 *  start node, 1 = its end). Fractions rather than millimetres on purpose: the wall belongs to the
 *  property, not to this document, so a wall later redrawn at /halls carries its curtain with it
 *  instead of leaving it hanging in the air. `wallId` may dangle if the wall is deleted — the
 *  renderer draws nothing and the inspector says so, same contract as a zone id. */
export interface WallSpan {
  wallId: string;
  from: number; // 0..1 along the wall
  to: number; // 0..1, always > from
}

// One product-variant placed somewhere. Targets a table (table layer), a wall (a drape), or a free
// point. Which of those it is comes from the product's category (CategoryDef.anchor), never from
// guessing at which fields happen to be set.
/** A picture printed on a rug (Placement.print). Its centre is an offset in the rug's OWN frame
 *  (before its turn), its size its width on the floor and its picture's height ÷ width, its turn its
 *  own on top of the rug's. */
export interface RugPrint {
  url: string;
  xMm: number;
  yMm: number;
  widthMm: number;
  /** The picture's height ÷ its width — the print's depth is `widthMm × aspect`. */
  aspect: number;
  /** Degrees, on top of the rug's own turn. */
  rotation: number;
}

/** How many-of-one on a table are laid out (Placement.spread, EVE-210): along the table's spine, in
 *  groups of `groupSize`, or scattered as if by hand. `shuffle` counts "ערבוב מחדש" — a new seed. */
export type SpreadKind = "line" | "groups" | "scatter";
export interface PlacementSpread {
  kind: SpreadKind;
  groupSize?: number;
  shuffle?: number;
  /** The AREA the copies keep to: the table's own shape, this far in from its edge, mm (typed in whole
   *  cm, "מרחק מהקצה"). Set, it replaces the place zones round the seats (a worn setting's pieces still
   *  stand in the way); absent — a spread laid before the area existed — the 3 cm rim and the place
   *  zones, as they were. A new spread is set at 20 cm (EDGE_DEFAULT_MM). */
  edgeMm?: number;
}

/** See Placement.flowerArea. No density = רגיל. */
export interface FlowerArea {
  density?: "light" | "dense";
}

export interface Placement {
  id: string;
  variantId: string;
  layer: Layer;
  quantity: number;
  tableId?: string; // set when layer === "table"
  /** A free point for floor/ceiling. On a table: the offset from the table's centre IN THE TABLE'S
   *  OWN FRAME (before its turn and mirror) — read only when the table is `arranged`. */
  position: Point;
  rotation: number;
  scale: number;
  /** Wall-anchored items (curtains). When set, `position` is ignored — the wall places it. LEGACY:
   *  read into a `wall` rail by railOf (lib/studio/rail.ts); nothing new writes it. */
  span?: WallSpan;
  /** What a curtain hangs along (lib/studio/rail.ts): a stretch of a wall, of a side of a thing with
   *  height, a free-standing rod. When set, `position` is ignored — the rail places it. Absent on a
   *  drape = its legacy `span`. */
  rail?: Rail;
  /** A curtain's DROP, mm — how far its cloth comes down from its rail. Absent = to the floor (the
   *  user: "mostly always touch the floor"). A drawing fact for the 3D room; the quote bills the
   *  rail's length either way. */
  dropMm?: number;
  /** A curtain TIED on its rod (lib/studio/curtain-tie.ts, spec 2026-12-25 §1B). Read only through
   *  `curtainTieOf` — on a rod, on cloth; kept but not read on any other rail. Never quoted; packed
   *  as "+N קשירות". */
  tie?: CurtainTie;
  /** For an arrangement (lib/catalog/vessel.ts): the vase or jug it stands in, a `vases` variant id;
   *  null = none on this plan, whatever its row says; absent = its row's own (`categoryFields.vessel`).
   *  Packed and counted beside it, drawn under it. */
  vessel?: string | null;
  /** Stretch items sized on the plan rather than in the catalog (a carpet), and resizable ones
   *  (Product.resize) stretched to this event's size. Overrides the product's footprint — for a
   *  shaped item it is the BOUNDING BOX the shape is redrawn into; absent means "the size the
   *  catalog gives it". */
  sizeMm?: { widthMm: number; depthMm: number };
  /** THIS copy's height, mm, whole centimetres — over its catalog row's `dimensions.heightMm` (EVE-177,
   *  ./placed-size.ts). Absent = the row's, as `sizeMm` absent is the row's size. Taken only by a row
   *  that asks a height of its own (`ownHeightOf`: never a cloth, a rug, a drape, an LED strip, a stage,
   *  a flight). Still the same row: counted, packed and quoted as it, at its price. Read only through
   *  `placedHeightMm` — the room, the printed sheets, the packing list and the crew's kits. */
  heightMm?: number;
  /** A RUG with curved sides (lib/studio/rug-shape.ts): top, right, bottom, left — how far each side
   *  is pulled out (+) or pushed in (−), as a fraction of that side's length, so stretching the rug
   *  scales its curves with it. Absent = the plain rectangle. A rug priced by the m² bills its TRUE
   *  floor, bows and corners counted (rugAreaMm2 — the rugs round, 2026-12-18, DECIDE 1). */
  bows?: [number, number, number, number];
  /** A RUG with rounded corners (lib/studio/rug-shape.ts): top-left, top-right, bottom-right,
   *  bottom-left — each corner's radius in mm, as a stage's rounded corners are (a radius is a
   *  measurement, kept when the rug is stretched; held to the rug's size when drawn). Absent = square
   *  corners. Billed like `bows`: the true floor. */
  corners?: [number, number, number, number];
  /** A PRINT on a rug (EVE-129, lib/studio/rug-print.ts): one picture — a logo, a monogram, a printed
   *  design — laid on it, clipped to its shape wherever it is drawn. One per rug (DECIDE 7). */
  print?: RugPrint;
  /** A קאנט (lib/catalog/kant.ts): the table's sides it runs on, by index round the table's outline
   *  (a round table has one). Absent = every side (DECIDE 14). Read only on a `table-edges` item, on
   *  a table that is alone (or in a block that makes no one outline). */
  edgeSides?: number[];
  /** A קאנט on a BLOCK (EVE-160, lib/design-document/block-kant.ts): the sides of the block's outline
   *  it runs on, each as the middle of that side, a share (−½…½) of the outline's box across and
   *  along it, so they still name the same sides when a table is added or taken away. Written to
   *  every קאנט of the band at once; absent = what `edgeSides` says on the outline, else every side. */
  blockSides?: Point[];
  /** The frame `blockSides` were picked in (the block's facing then, its first table's), kept
   *  against EVERY table of the block then: by table id, that facing less the table's own, in
   *  degrees. Read back by the block's tables still in it, the most of them agreeing (a tie: the
   *  first table's), so the first table taken away, the קאנט moved to another table, or one table
   *  turned by itself leaves the pick where it was, and a block turned whole turns it. Absent, or no
   *  table of it left in the block = the block's current frame. */
  blockSidesTurns?: Record<string, number>;
  /** A RUG's or a CLOTH's contour on THIS plan (lib/catalog/border.ts) — overriding its row's
   *  (MapAppearance.border); null = none on this plan, whatever the row says; absent = the row's own.
   *  The vessel's rule. A drawing fact like `bows`: nothing priced or packed reads it. */
  border?: Border | null;
  /** A CLOTH's three parts on THIS plan (lib/catalog/cloth.ts, EVE-130) — top, קונטור and skirt, each
   *  its colour and surface (a built-in one or a PICTURE, `textureImage`), whether the קונטור and the
   *  skirt are worn (`on`), the קונטור's depth and the skirt's inset — field by field over its row's
   *  (MapAppearance.cloth). A part's picture is the one FILE a design document names: every write of
   *  a drawing keeps only this studio's own uploads (lib/design-document/files.ts, run by
   *  lib/studio/document-write.ts writeDrawing and saveSketchTemplate) — never drop that as dead code.
   *  A drawing fact: nothing priced or packed reads it. Absent = the row's, else the plain cloth. */
  cloth?: ClothSpec;
  /** A RUG LAID OVER something on this plan — a venue surface (a lawn, a face-filling floor, a venue
   *  stage) or one of this sketch's stages (lib/studio/cover.ts). Its shape is the covered thing's
   *  outline pulled in by `insetMm`, DERIVED and written onto `outline`/`position`/`rotation`/`sizeMm`
   *  by `settleCovers` (in the reducer, and on opening a sketch), so the stage moved or the surface
   *  reshaped at /halls carries its carpet. Absent = a rug laid by hand, exactly as before. */
  cover?: PlacementCover;
  /** A carpet laid to an OUTLINE rather than a rectangle (lib/studio/cover.ts) — and a ROUND, OVAL or
   *  FREE rug, whose form is read back off this shape (rugFormOf, lib/studio/rug-shape.ts): in the placement's
   *  own frame, centred on its box, before its turn — the shape `sizeMm` stretches. Written by a
   *  cover and kept when the cover is let go ("ניתוק מהמשטח"), so a detached carpet stays the shape
   *  it was laid in. Read by `placementFootprint`, the quote (its true area) and every rug drawing;
   *  `bows`/`corners` are a rectangle's and are ignored while it is set. */
  outline?: Point[];
  edgeCurves?: (EdgeCurve | null)[];
  /** …and the places it is cut through — a stage's hole (StagePiece.hole) under a carpet over the
   *  stage — in the same frame, each inside `outline`. */
  holes?: Point[][];
  /** A drawn FLOWER AREA (EVE-211, ./flower-area.ts): this `outline`, on the floor or under the ceiling,
   *  filled with its row's flowers. Read only through `densityOf`. Its m² are what is billed; its
   *  density changes the stems packed and ordered, never a price. Absent = no area. */
  flowerArea?: FlowerArea;
  /** A CEILING item's height above the floor on THIS plan, mm — overriding its catalog row's default
   *  (categoryFields.hangHeightMm, lib/studio/hang.ts). Absent = the row's. A rigging fact printed on
   *  the ceiling plan, like `scale` a drawing fact: the quote, the packing list and orders never read it. */
  hangHeightMm?: number;
  /** A CEILING item hung OVER this table (its id): dropped over it, or arranged above it in the
   *  table's focus mode. `position` is still a point in the ROOM — every reader draws it where it
   *  says — but the table carries it: moving, turning or flipping the table re-places the item by
   *  the same offset in the table's new frame (lib/studio/hang-over.ts, applied by the reducer),
   *  the focus mode arranges it like the table's dressing, and "apply to tables" hangs copies over
   *  other tables at the same relative spot. Cleared when the table is removed; re-read from what
   *  is under the hang point when the item is dragged on the plan (studio-screen's settleDrag). */
  over?: string;
  /** Set on a design item standing on a stage's BANQUETTE (StageEdgeItem kind "bench") rather than on
   *  a table: the stage, and which of its edge items. Its `position` is ignored — the bench places it,
   *  spread along its length with the rest of its dressing — so it travels with the stage. Removing
   *  the stage removes what stood on it, as removing a table does. */
  perch?: { stageId: string; itemId: string };
  /** MANY OF IT on its table, laid out by a rule (EVE-210, lib/design-document/scatter.ts): `quantity`
   *  copies in a line, in groups, or scattered, each copy's place DERIVED every draw from the table,
   *  its place settings, what else stands on it and a seed (table id + this id + `shuffle`) — never
   *  stored, so `position` is unread. Counted, packed and quoted as `quantity`, as always. Dragging
   *  one copy by hand FREES it (freeSpread): N placements where they stood. Only on an item set out
   *  ON a table (never a cloth, a runner, a bed or a קאנט). Absent = one thing, as before. */
  spread?: PlacementSpread;
  /** Drawn as its own mirror image, flipped across its own width before it is turned — a corner
   *  sofa with its long arm on the other side, a bar whose service end faces the other wall. One
   *  flag, not two: a flip top-to-bottom is a flip side-to-side and half a turn, and the mirror
   *  actions (lib/design-document/mirror.ts) write it that way. Absent = as the catalog draws it. */
  mirrored?: boolean;
  /** The group this item belongs to. For anything that is not a table this means one thing only:
   *  select one and you have selected all of them, drag one and they all move. Two staging decks
   *  that make a single stage are not two decks the designer wants to nudge apart by accident. */
  groupId?: string;
  /** The placed COMPOSITE this item is part of (PlacedComposite). Never on an item standing on a
   *  table (`tableId`): that rides its table, and is the composite's when its table is. */
  compositeId?: string;
  /** Where this sits in the floor stack — higher draws later, so higher is nearer the eye. See
   *  lib/design-document/stacking.ts, which owns what the number means; absent is the common case
   *  and falls back to a default per kind (rug behind table behind object), which is exactly how
   *  everything drew before this field existed. */
  order?: number;
  /** Set on a STAGE: one platform built from the studio's decks (see StageBuild). Its footprint is
   *  this outline rather than the catalog's, and it counts on the quote and the packing list as the
   *  decks it is built from — never as one of `variantId`. Absent on everything else. */
  stage?: StageBuild;
  /** A STANDALONE BANQUETTE — a `stage-benches` row standing free on the floor, not on a stage edge
   *  and not perched on one. What this placement says about its two long sides, its heights and its
   *  number (see BenchSpec). Read only for such a row (lib/design-document/bench.ts decides which);
   *  absent = a banquette with chairs along its back and nothing along its front, exactly as a stage
   *  edge banquette starts. */
  bench?: BenchSpec;
  /** A SOFA (a `sofas` row standing on the plan) that is NOT SEATING — "לא נספר כישיבה": a lounge
   *  corner nobody is seated at. The studio's seating readout leaves its seats out (lib/catalog/sofa.ts);
   *  nothing else reads it — it is drawn, packed and quoted as before. Absent = its seats count. */
  notSeating?: true;
  /** How a rented flight of stairs or ramp standing ON ITS OWN climbs on this plan — a `stage-stairs`
   *  or `stage-ramps` row dropped off the rail, not one on a stage's edge (StageStair). Its run is
   *  `sizeMm`'s depth, re-derived whenever the rise changes (lib/studio/climb-item.ts). Absent = the
   *  row's own height, climbing toward the top of the item as the catalog draws it. */
  climb?: PlacementClimb;
  /** A BLOCK OF CHAIRS IN ROWS — a `chairs` row set out as rows × chairs per row, the seats facing a
   *  חופה (lib/design-document/chair-rows.ts). Read only for a chair standing on the floor. Its
   *  footprint and every chair's place are derived from this; `quantity` is kept at rows × chairs per
   *  row by the action that writes it (setChairRows), so it is counted as the chairs it is. Absent =
   *  one chair. */
  rows?: ChairRows;
  /** AN AISLE's own answers on this plan (lib/catalog/aisle.ts): the step between its pieces, one side
   *  or both, its runner, another piece — each absent = its row's. Read only for an `aisles` row; its
   *  length and width are its `sizeMm`, and its pieces are derived, never stored. */
  aisle?: AislePlacement;
  /** Pinned where it stands on THIS plan — see DesignTable.locked, which this means exactly. */
  locked?: boolean;
}

/** See Placement.cover — what a carpet is laid over: ONE of a venue feature (by id, read through
 *  this event's arrangement of the venue) or a stage on this plan (a placement id), and how far in
 *  from its edge the carpet stops, mm (absent = 0, edge to edge). */
export interface PlacementCover {
  featureId?: string;
  stageId?: string;
  insetMm?: number;
}

/** See Placement.rows — what the designer chose; everything else about the block is derived. */
export interface ChairRows {
  /** How many rows, front to back. */
  rows: number;
  /** How many chairs in each row — across the aisle too, when there is one. */
  perRow: number;
  /** Clear space between two chairs side by side, mm. Absent = CHAIR_GAP_MM (5cm). */
  gapMm?: number;
  /** Clear space between a row's backrests and the seats of the row behind — the legroom, mm.
   *  Absent = ROW_GAP_MM (45cm). */
  rowGapMm?: number;
  /** A centre aisle splitting every row in two, mm wide. Absent = one unbroken block. */
  aisleMm?: number;
}

/** One long side of a banquette, and who sits there:
 *    chairs — chairs stand against it and its top is their table (a head-table banquette);
 *    sofa   — people sit ON it, facing away from it, out into the room;
 *    none   — nobody.
 *  `seats` is how many, when the designer said; absent = one per SEAT_WIDTH_MM (60cm) of its length,
 *  0 = none on that side. Shared by a stage's edge banquette (StageStair.bench) and a standalone one
 *  (Placement.bench) so both are laid, drawn, counted and packed by one function (benchLayout). */
export type BenchSideKind = "chairs" | "sofa" | "none";
export interface BenchSide {
  kind: BenchSideKind;
  seats?: number;
  /** A SOFA side's run along the banquette, mm, centred on it — absent = the whole length; and how
   *  deep its seat is from the edge in, mm — absent = that side's half of the strip less the backrest
   *  band. Read only on a sofa side (lib/design-document/bench.ts). */
  widthMm?: number;
  depthMm?: number;
  /** A SOFA side's run's MIDDLE, mm along the banquette from the banquette's own middle (+ = its +x
   *  end) — absent = centred, as every sofa was. Held so the run stays on the banquette. Set in
   *  front of the nearest table when the side becomes a sofa ("מול השולחן"), dragged on the plan;
   *  stored, so a table moved later leaves it where it is (bug round 2026-11-21 §2.1). */
  offsetMm?: number;
  /** A SOFA side that is not seating ("לא נספר כישיבה"): its sitters are left out of the studio's
   *  seating readout. The count only — the banquette still seats them, so it keeps its number, and a
   *  sofa packs no chairs either way. Read only on a sofa side. */
  notSeating?: true;
}

/** What a banquette is, beyond its length: each long side, and its two heights.
 *
 *  `back` is the side the banquette LEANS to — on a stage edge item the stage side; on a standalone
 *  one the −y side as drawn (before its turn). `front` is the other. Each defaults differently:
 *  back = chairs with an automatic count, front = none, which is exactly what every banquette drawn
 *  before this existed was.
 *
 *  Two heights because the two kinds of side sit at two heights: `heightMm` is the TOP for a chairs
 *  side — table height, BENCH_TOP_MM (750) above the surface the chairs stand on (the deck, for a
 *  stage's outer banquette; the floor, for a standalone one) — and `sofaHeightMm` is the SEAT of a
 *  sofa side, SOFA_SEAT_MM (460) above the floor the sitters' feet rest on. `depthMm` is the strip's
 *  depth, BENCH_DEPTH_MM when absent.
 *
 *  `number`/`seated` belong to a STANDALONE banquette only: with anyone seated at it, it is a numbered
 *  unit of the plan like a table (lib/design-document/groups.ts) — the number is optional, the
 *  designer may clear it — and `seated` is the same typed note a table's is (DesignTable.seated). */
export interface BenchSpec {
  back?: BenchSide;
  front?: BenchSide;
  heightMm?: number;
  sofaHeightMm?: number;
  depthMm?: number;
  number?: number;
  seated?: number;
}

/** See Placement.climb. The venue's own stairs carry the same two choices (lib/venues/climb.ts). */
export interface PlacementClimb {
  /** The height it climbs, mm. Absent = its catalog row's height. */
  heightMm?: number;
  /** Climbs toward the bottom of the item as drawn (+y) rather than the top. */
  reversed?: boolean;
  /** Steps, when the designer typed them. Absent = derived from the height. Stairs only. */
  risers?: number;
}

/** A stage as the designer drew it: an outline, the side that faces the room, and which decks it may
 *  be built from. The DECKS are not stored — which deck goes where is derived from these three
 *  (lib/design-document/stage.ts), every time, by the one function the canvas, the quote and the
 *  packing list all call. Resize the outline and the decks follow; there is no second copy of the
 *  build to fall out of step with the drawing.
 *
 *  The outline is in the placement's own frame, centred on its box and before its turn — so moving,
 *  turning, flipping, grouping and copying a stage are the ordinary placement actions. A rectangle
 *  is stored with its front as edge 0 along the TOP (−y) side, which is what lets the ordinary
 *  resize handles stretch it. */
export interface StageBuild {
  outline: Point[];
  /** Edge i runs outline[i] → outline[i+1]; this one faces the room, and rows are laid from it. */
  front: number;
  /** Variant ids of the decks it may be built from — the choice made in the fill tool. */
  decks: string[];
  /** The deck surface above the floor, mm. Absent = the tallest chosen deck's own height. The same
   *  decks stand at 20cm or 80cm on their adjustable legs, so this is the stage's, not the deck's. */
  heightMm?: number;
  /** THE STEP this stage's flights are built in — the crew's own stair module: no riser taller than
   *  `riserMm` (so a 60cm stage with 20cm modules climbs in three), each tread `treadMm` deep. Seeded
   *  from the studio's rule (settings → במות, studio_settings.stage_stair_*) when the stage is made
   *  and kept on the stage from then on, so a plan already issued does not change when the studio
   *  buys other stairs. Absent = the comfortable defaults (RISER_MAX_MM 18cm, TREAD_MM 28cm), which
   *  is every stage drawn before this existed. A flight's own typed `risers` still wins. */
  riserMm?: number;
  treadMm?: number;
  /** Raised parts of the stage — a drum riser, a DJ booth — each laid with its own decks at its own
   *  height. They PARTITION the floor with the base rather than stacking on it, which is how a crew
   *  builds one: the riser's decks stand on longer legs where the base's would have been. */
  levels?: StageLevel[];
  /** What stands against each OPEN edge — stairs, a banquette, a barrier (StageEdgeItem). Every open
   *  edge is meant to be covered by one of the three, so nobody walks off a stage: a new stage gets
   *  stairs along every side that is not against a wall, and the bar says where a stretch is bare.
   *  (Named for the first kind it held; it holds all three.) */
  stairs?: StageStair[];
  /** The catalog rows the quote counts a flight of stairs and a metre of skirt as. Absent = the
   *  studio has none, and the stage is still drawn with both; the quote then says nothing of them. */
  stairsVariant?: string;
  skirtVariant?: string;
  /** …and a metre of banquette and of barrier, of backdrop, and a ramp. */
  benchVariant?: string;
  barrierVariant?: string;
  backdropVariant?: string;
  rampVariant?: string;
  /** What the deck is covered with — a carpet, a dance floor — priced by the square metre of the
   *  stage (and its levels). Absent = bare decks. */
  surfaceVariant?: string;
  /** Fill the outside corner where two runs of stairs (or two banquettes) meet. Absent = yes; a
   *  stage whose corners should stay open says false. */
  corners?: boolean;
  /** Decks may reach past the outline where a deck covers more of the drawn floor than it hangs
   *  over (lib/studio/stage-fill.ts, FillOptions.exceed): a 6.90m front built as seven metres of
   *  deck rather than six and a bare strip. The designer's choice, made in the fill tool and
   *  changeable on the stage's bar; absent = the outline is the line. */
  exceed?: boolean;
  /** The corners of `outline` the line runs THROUGH rather than turns at — vertex i joins edge i−1
   *  to edge i as one curve. A round stage is a fine polygon with every vertex here, and its rim is
   *  ONE side: an edge item on it is placed along the curve (lib/design-document/stage.ts
   *  stageSide), not on one 25cm chord of it. Absent = every corner is a corner. */
  smooth?: number[];
  /** Platforms that stand in the stage WHOLE — a half-round, a disc, a triangle the studio owns as
   *  one piece, which no fill can lay because it is not a rectangle. Each stands where it is in the
   *  stage's frame, and the decks are laid round it (lib/design-document/stage.ts layStage). A stage
   *  made of one such piece is just that piece; one merged with a rectangular stage keeps its piece
   *  and fills the rest with decks. Absent = decks only. */
  pieces?: StagePiece[];
  /** A RECTANGLE SHAPED by the fill tool (lib/studio/stage-draw.ts shapeRect): its corners rounded
   *  off at this radius, mm — these corners (absent with a radius = every corner) — and its front
   *  bowed out toward the room by this much at the middle, mm. The outline already carries the
   *  result; these say what was done so a resize or the fill tool reopened can do the same to the
   *  new rectangle (lib/design-document/stage.ts plainRect, shapedRect), and so the decks are laid
   *  over the plain rectangle and CUT to the curves — or a quarter-round piece the studio owns is
   *  stood in each corner. Not `corners`, which is the corner PIECES where two runs of stairs meet.
   *  Absent = a plain outline, whatever its shape. */
  roundedMm?: number;
  roundedAt?: "all" | "front" | "back";
  bowMm?: number;
}

/** One whole piece in a stage (StageBuild.pieces): the catalog variant it is, its centre and facing
 *  in the stage's own frame, and whether it is flipped across its own width. */
export interface StagePiece {
  variantId: string;
  centre: Point;
  rotation: number;
  mirrored?: boolean;
  /** A piece of NOTHING: this spot — the box of `variantId`'s deck, where it stands — is left bare.
   *  No deck is laid there, none counted, the platform is open there (a column standing up
   *  through the stage, a trap, a cable well). Made in the fill tool from a deck put by hand
   *  (2026-10-31). */
  hole?: true;
}

/** A stage saved to be used again — its shape, levels, edges, height, decks and finishes, and what
 *  stood on its banquettes — under the studio's own name for it. Stored per studio
 *  (studio_settings.stage_templates), placed from the stage tool. */
export interface StageTemplate {
  id: string;
  name: string;
  stage: StageBuild;
  /** Design items on its banquettes: which banquette, which item, how many. */
  dressing?: { itemId: string; variantId: string; quantity: number }[];
}

/** LEGACY — what studio_settings.table_designs held before a saved table design became a TABLE SET in
 *  the catalog (2026-10-19; lib/catalog/composition.ts isTableSet, fromTableDesign). Read only to
 *  adopt the old rows into the catalog (lib/catalog/actions.ts adoptTableDesigns); nothing writes one.
 *
 *  A table's dressing saved under the studio's own name for it — "גולד רומנטי": the cloth, the
 *  centrepiece, the candlesticks, how many of each and where each stood. The items name catalog
 *  VARIANTS, like every placement. */
export interface TableDesign {
  id: string;
  name: string;
  /** Whether the items stand where they were saved (`position`, in the table's frame) or are laid
   *  out automatically on whatever table wears it — see DesignTable.arranged. */
  arranged?: boolean;
  /** The size of what it was saved from — a table's box, or a whole BLOCK of grouped tables' — and
   *  the items' `position` is then in THAT frame (centred, before its turn): worn, each goes to the
   *  same relative spot on whatever table or block wears it (app/(app)/studio/dressing-units.ts), so
   *  a design saved off a 2.4m head table stays on a ⌀1.5 round. Absent on a design saved before
   *  blocks were one table: its positions are a table's own, worn as they are. */
  frame?: { widthMm: number; depthMm: number };
  items: { variantId: string; quantity: number; position: Point; rotation: number; scale: number; sizeMm?: { widthMm: number; depthMm: number }; mirrored?: boolean; vessel?: string | null }[];
}

/** A raised part of a stage, in the stage's own frame. A stage merged with another standing at a
 *  different height keeps the higher one as a level of its own outline (lib/design-document/stage.ts
 *  mergeStages, 2026-10-31) — so a level may be a curve too (`smooth`, as StageBuild.smooth: the
 *  corners the curve runs through, one side each) and may stand on the stage's own edge, where its
 *  sides look out at the room and are finished from the floor (levelEdgeOuter). */
export interface StageLevel {
  id: string;
  outline: Point[];
  heightMm: number;
  smooth?: number[];
}

/** What one stretch of an edge is finished with. STAIRS climb onto the stage from outside it; a
 *  BENCH (בנקט) is a low seat along the outside of the edge — a step people sit on, and a surface the
 *  designer dresses with flowers and candles; a BARRIER is a rail along the edge itself, on the
 *  stage; a BACKDROP (קיר רקע) is a wall standing on the edge — a flower wall, a draped frame —
 *  and may stand on a side against the venue's wall too; a RAMP climbs at 1:12 for a wheelchair.
 *  Absent on a StageStair = stairs, which is what every item was before the others. */
export type StageEdgeKind = "stairs" | "bench" | "barrier" | "backdrop" | "ramp";

/** One edge item: on edge `edge` of the stage's outline (or of level `level`'s), centred `t` of the
 *  way along it. Stairs and benches stand outside the edge; a barrier stands on it. */
export interface StageStair {
  id: string;
  kind?: StageEdgeKind;
  /** A bench's two sides and heights — the NEW form, shared with a standalone banquette (BenchSpec;
   *  its `number`/`seated` are not read here). The three fields under it are the legacy form of the
   *  back side alone — read when `bench` says nothing about that field, never written any more
   *  (lib/design-document/bench.ts, benchSpecOf). */
  bench?: BenchSpec;
  /** LEGACY — a bench's depth from the edge, mm. Absent = BENCH_DEPTH_MM. */
  depthMm?: number;
  /** LEGACY — a bench's top height above the deck, mm. Absent = BENCH_TOP_MM. */
  heightMm?: number;
  /** LEGACY — how many chairs stand on a bench's STAGE side, when the designer said. Absent = one per
   *  SEAT_WIDTH_MM; 0 = none. They are drawn on it, counted as seats, and packed as chairs. */
  seats?: number;
  level?: string;
  edge: number;
  t: number;
  widthMm: number;
  /** Runs the whole length of its side — a stage front that is stairs from end to end. Follows the
   *  side when the stage is resized, which a typed width could not. `widthMm` is kept underneath, so
   *  turning it off gives back the width it had. */
  full?: boolean;
  /** How many steps up, when the designer said — the studio's own flight has four whatever the
   *  height. Absent = derived from the height it climbs (risers of at most 18cm). */
  risers?: number;
  /** Stairs or a banquette set INTO the stage rather than out from it. An inner flight is recessed
   *  into the deck — it climbs from the floor at the edge to the deck inside the outline, and the
   *  decks are laid around its recess; it is what a side too close to a wall for a flight's run can
   *  still take. An inner banquette stands on the deck along the inside of the edge, its chairs
   *  further in behind it. Absent = outside, as every item was before. Ignored on other kinds. */
  inner?: boolean;
  /** A flight that takes NO carpet (EVE-126, "בלי שטיח"): the stage's rug surface stops at its edge.
   *  Absent = carpeted whenever the stage's surface is a rug (lib/design-document/stair-carpet.ts).
   *  Read only on stairs. */
  bare?: true;
}

/** Where THIS EVENT puts one of the venue's own features — the rolling bar pushed against the far
 *  wall for a wedding and into the middle of the room for a launch.
 *
 *  Stored as an OFFSET from wherever /halls has the feature, never as an absolute point, for the
 *  same reason a drape stores fractions of its wall (see WallSpan): the venue owns the geometry,
 *  and a property re-surveyed at /halls has to carry every event's arrangement with it rather than
 *  leaving a bar hanging in the air three metres outside a corrected wall. `rotationDeg` is likewise
 *  a turn ON TOP of the feature's own facing.
 *
 *  This is the ONE thing an event may say about the property it is held in, and it is deliberately
 *  the smallest one: it moves a thing that was always meant to be moved. It cannot resize a
 *  feature, cannot delete one, cannot add one, and touches no wall, door or zone — those are the
 *  property, drawn once at /halls, and an event is designed inside them. A `featureId` that no
 *  longer resolves is ignored on read, exactly like a dangling wallId. */
export interface FeaturePlacement {
  featureId: string;
  dx: number; // mm from where the venue puts it
  dy: number;
  rotationDeg?: number; // degrees on top of the venue's own facing
  /** THIS EVENT took it out of the room — the rolling bar wheeled away for the night. The venue still
   *  has it, every other event still sees it, and the offset is kept so bringing it back puts it
   *  where this event last had it. Only a feature the venue lets a sketch move (featureMovable) can
   *  be taken out; the user asked for "unlocked elements can be deleted, not just moved" (2026-10-17). */
  removed?: true;
}

/** Several things on the plan the designer has said are ONE thing.
 *
 *  Membership lives on the members (`groupId`), because that is where the question is always asked —
 *  "is this thing grouped, and with what". What lives HERE is the only fact that belongs to the
 *  group rather than to any member: the single number a set of pushed-together tables carries.
 *
 *  It has to be stored rather than derived from the members. "The lowest member's number" reads
 *  fine until the designer renumbers the group: writing that number back onto the lowest member can
 *  make a different member the lowest, and the group silently jumps to a third number. A group of
 *  non-tables leaves it absent — a stage has nothing to be numbered.
 *
 *  Ungrouping touches nothing but this row and the members' `groupId`, so every table's own number
 *  is still there underneath, exactly as it was before they were pushed together. */
export interface DesignGroup {
  id: string;
  number?: number;
}

/** A COMPOSITE catalog row (Product.composition) placed on this plan as ONE thing (EVE-125,
 *  2026-12-16 — the user: "a composite placed on the sketch should behave as one group… an ungroup
 *  option breaks it apart"). Selected, moved and turned as one, and counted as the composite row in
 *  the packing list and the quote, not as its parts — until it is broken apart: then this row goes
 *  and its parts are ordinary tables and items again, counted one by one.
 *
 *  Its own list, NOT a DesignGroup: a composite is very often a BLOCK of tables with its dressing,
 *  and a member carries one `groupId` — the block's. Membership lives on the members
 *  (`compositeId`), as a group's does; an item on a member table rides its table and is not tagged.
 *  What is counted is what stands in it NOW (lib/design-document/composites.ts) — a candle taken off
 *  one copy's table makes that copy a candle cheaper. */
export interface PlacedComposite {
  id: string;
  /** The composite catalog row — its name and its price. */
  productId: string;
}

export interface Calibration {
  /** Maps document units to real millimetres (F-3.4). Copied from the VENUE plan when the event is
   *  opened — scale is a property of the property, so it is measured there, once, and never asked
   *  again per event. A plan drawn with the wall tools is already in millimetres: 1. */
  mmPerUnit: number;
}

// F-5.3: a table the designer explicitly diverged from smart-apply for this variant.
// Recorded when a table-layer placement is removed; a later bulk re-apply skips these.
export interface SmartApplyException {
  tableId: string;
  variantId: string;
}

// The whole document. Stored as JSONB in design_documents.content; the packing list
// and quote are pure aggregations over `placements`.
export interface DesignDocumentContent {
  calibration: Calibration;
  tables: DesignTable[];
  placements: Placement[];
  exceptions?: SmartApplyException[];
  /** Absent on every document drawn before grouping existed, which is why every reader defaults it. */
  groups?: DesignGroup[];
  /** The composites placed as one thing (PlacedComposite). Absent on every document drawn before
   *  EVE-125, whose composites landed as loose parts — and still are. */
  composites?: PlacedComposite[];
  /** Per-event arrangements of the venue's own movable features. Absent on every document drawn
   *  before this existed — and on every event that simply left the room as the property has it,
   *  which is most of them. See FeaturePlacement. */
  features?: FeaturePlacement[];
  /** The venue's DEFAULT TABLE LAYOUT has been copied into this drawing (lib/venues/venue-table.ts —
   *  the studio does it on the first open of an empty drawing in a venue that has one). Set once and
   *  never cleared, so a sketch cleared of those tables on purpose is never filled again. Absent on
   *  every drawing that never was. */
  layoutAdopted?: true;
  /** This drawing began when every new table came laid with the studio's default set and the quote
   *  listed the napkins alone (2027-01-01, lib/studio/default-set.ts). Stamped with its first table, or
   *  when an event is opened from a saved sketch. ABSENT on a drawing that had tables before: its new
   *  tables arrive bare and its quote lists what it always did, so no price already given moves. */
  defaultSets?: true;
  /** This event's own "אין שולחנות כאן" areas (EVE-212, lib/venues/clear-area.ts), beside the venue's:
   *  the dance floor before a floor is picked, a path for the catering. World millimetres. */
  clearAreas?: ClearArea[];
}

export function emptyDocument(mmPerUnit = 1): DesignDocumentContent {
  return { calibration: { mmPerUnit }, tables: [], placements: [] };
}

/** A document as it comes back from the database (lib/studio/actions.ts): the drawing, plus the two
 *  facts that only exist once it is stored.
 *
 *  `version` counts issued outputs, not saves — the studio autosaves continuously and that does not
 *  mint versions. `sealed` says this exact content is pinned by a quote or an export and will never
 *  change again; the next edit opens `version + 1`. See the note on the table in lib/db/schema.ts. */
export interface StoredDocument {
  version: number;
  content: DesignDocumentContent;
  sealed: boolean;
  /** `<version>:<last change, epoch ms>` — what a save names as `since` (lib/studio/actions.ts
   *  saveDocument) to be refused rather than write over a change made meanwhile. */
  revision?: string;
  /** A `since` save that was NOT written: the drawing moved. `content` is the drawing as it now is. */
  conflict?: true;
}

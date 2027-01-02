// UI-facing catalog types. This is the seam: today it feeds a seed array, later the
// same shapes come from mapping Drizzle rows (lib/db/schema.ts) — swap happens here only.
import type { ItemModel } from "./item-model";
import type { DesignGroup, DesignTable, Layer, Placement, PlaceSetting, Point } from "../design-document/types";
import type { EdgeCurve } from "../studio/hall";
import type { Texture, TextureImage } from "./textures";
import type { ElementStyle } from "../element-style";
import type { Border } from "./border";
import type { ClothSpec } from "./cloth";
import type { AisleSpec } from "./aisle";
import type { PartForm } from "./part-forms";
import type { PartSize } from "./part-sizes";
import type { CustomStone } from "./stones";
import type { Arrangement } from "./arrange";

export type { Layer };

/** What an item is drawn as on the plan.
 *
 *  Three of these are SVG primitives the renderer draws directly (rect, circle, ellipse) and one is
 *  an outline the designer drew by hand (custom). Everything between them is DERIVED: the outline
 *  is built from the item's own width and depth (lib/studio/footprint.ts), so a new shape costs no
 *  new column, and a חצי עיגול 120×60 is exactly what its two measurements say it is.
 *
 *  EVERY DERIVED SHAPE'S BOUNDING BOX IS ITS width × depth. That is the invariant that keeps the
 *  drawer's two number fields honest — a shape whose real extent lived somewhere other than its
 *  measurements would put the designer back where "the numbers I type don't change the plan"
 *  started. `npm run check:footprint` asserts it for every member of this union. */
export type MapShape =
  | "rect"
  | "circle"
  | "ellipse"
  | "square"
  | "stadium"
  | "half-circle"
  | "quarter-circle"
  | "crescent"
  | "arc"
  | "oval-ring"
  | "horseshoe"
  | "triangle"
  | "trapezoid"
  | "hexagon"
  | "octagon"
  | "u-shape"
  | "rounded-u"
  | "line"
  | "custom";

/** The order the drawer offers them in: the three a catalog is mostly made of, then the curved
 *  tables a hall actually owns, then the polygons, then the ח — the one shape here that is a run of
 *  furniture rather than a single top — then "draw it yourself". (A picker offers PICKER_SHAPES:
 *  these less the hollow ones a solid shape now draws.) */
/** A bulb's type (MapAppearance.bulb). */
export type BulbKind = "amber" | "clear" | "warm";
export const BULB_KINDS: readonly BulbKind[] = ["amber", "clear", "warm"];
/** The row's stated bulb, cleaned: one of BULB_KINDS, else undefined (the builder's own bulb). */
export function bulbKindOf(appearance: Pick<MapAppearance, "bulb"> | undefined): BulbKind | undefined {
  const b = appearance?.bulb;
  return (BULB_KINDS as readonly unknown[]).includes(b) ? b : undefined;
}

export const MAP_SHAPES: MapShape[] = [
  "rect",
  "circle",
  "ellipse",
  "square",
  "stadium",
  "half-circle",
  "quarter-circle",
  "crescent",
  "arc",
  "oval-ring",
  "horseshoe",
  "triangle",
  "trapezoid",
  "hexagon",
  "octagon",
  "u-shape",
  "rounded-u",
  "line",
  "custom",
];

/** The shapes a PICKER offers — MAP_SHAPES less the three hollow ones that were shapes of their own
 *  before any shape could be drawn hollow (HollowSpec): a קשת חלולה is a half circle hollowed with
 *  its chord left open, a צורת ח a rectangle hollowed with its bottom open, an אליפסה חלולה a
 *  capsule hollowed with an entrance. One switch on every solid shape draws all three and the
 *  shapes nobody had a name for (a hollow hexagon, a triangle open on one side), so they no longer
 *  earn a card each.
 *
 *  They stay in MapShape and in every resolver: a row saved as one draws and edits exactly as it
 *  did, and its picker shows its card while it is the current value. The פרסה and the ח מעוגלת stay
 *  on offer — they are halves of an oval cut where no solid shape has a side to open. */
export const PICKER_SHAPES: MapShape[] = MAP_SHAPES.filter((s) => s !== "arc" && s !== "u-shape" && s !== "oval-ring");

/** The shapes that may be drawn hollow (MapAppearance.hollow): every solid one. The serpentine, the
 *  arc, the oval ring, the horseshoe and both ח are a band already — a band of a band is not a thing
 *  anybody builds, and their own numbers (RingSpec, ArcSpec) already say how deep it is. */
export const canHollow = (shape: MapShape): boolean =>
  shape !== "crescent" && shape !== "arc" && shape !== "oval-ring" && shape !== "horseshoe" && shape !== "u-shape" && shape !== "rounded-u" && shape !== "line";

export const SHAPE_LABEL: Record<MapShape, string> = {
  rect: "מלבן",
  circle: "עיגול",
  ellipse: "אליפסה",
  square: "ריבוע",
  stadium: "קפסולה (אובל)",
  "half-circle": "חצי עיגול",
  "quarter-circle": "רבע עיגול",
  crescent: "סהר (סרפנטינה)",
  arc: "קשת חלולה",
  "oval-ring": "אליפסה חלולה",
  horseshoe: "פרסה",
  triangle: "משולש",
  trapezoid: "טרפז",
  hexagon: "משושה",
  octagon: "מתומן",
  "u-shape": "צורת ח",
  "rounded-u": "צורת ח מעוגלת",
  line: "קו",
  custom: "מותאם",
};

/** The shapes measured by ONE round number rather than a width and a depth — everything cut from a
 *  circle. Given two free numbers a חצי עיגול is half an ELLIPSE the moment they are not exactly 2:1,
 *  and nobody owns a half-ellipse table; so its size is its circle's, and its box follows from it.
 *  Stored as `diameterMm` for all four; the quarter is ASKED as a radius (its box is one radius
 *  square), which is what ROUND_FIELD says. Rows from before this carry width/depth instead, and
 *  roundSizeMm (lib/studio/footprint.ts) reads those. */
export const usesDiameter = (shape: MapShape): boolean =>
  shape === "circle" || shape === "arc" || shape === "half-circle" || shape === "quarter-circle";

/** A front shape with no thickness of its own (ShapePart.thicknessMm) — a panel. */
export const FRONT_THICK_MM = 20;
/** The most a front shape may be bent (ShapePart.bendDeg) — short of closing on itself. */
export const FRONT_BEND_MAX_DEG = 300;

/** How the one round number is asked: its label, and how many mm of diameter one mm typed is. */
export const ROUND_FIELD: Partial<Record<MapShape, { label: string; factor: number }>> = {
  circle: { label: "קוטר", factor: 1 },
  "half-circle": { label: "קוטר", factor: 1 },
  arc: { label: "קוטר חיצוני", factor: 1 },
  "quarter-circle": { label: "רדיוס", factor: 2 },
};

/** The ring an "arc" is cut from, beyond its outer diameter (Dimensions.diameterMm).
 *
 *  `sweepDeg` is how much of the circle it is — 180 a half ring, 120 a third, 90 a quarter — and
 *  `bandMm` is how wide the band is, outer edge to inner edge: the depth of the tables it is made
 *  of. A band as wide as the radius leaves no hole, and the shape is a solid slice. */
export interface ArcSpec {
  sweepDeg: number;
  bandMm: number;
}

export const ARC_SWEEP = { min: 30, max: 330, default: 180 } as const;

/** The band the hollow curved shapes are built as, and where they open.
 *
 *  An "oval-ring" (אליפסה חלולה) is a stadium of the item's width × depth — semicircular ends joined
 *  by straight runs — hollowed to a band `bandMm` wide, outer edge to inner edge: the depth of the
 *  modules it is made of. The other two are its halves, each standing against the wall its cut side
 *  faces: a "horseshoe" (פרסה) is the half cut along the SHORT axis — two legs to the wall on the
 *  left and the round end away from it — and a "rounded-u" (צורת ח מעוגלת) the half cut along the
 *  LONG axis — the straight run on top and a quarter arc down each side to the wall along the bottom.
 *  Between them they are what a modular curved bar actually is (quarter-arc segments and straights),
 *  which neither the solid אליפסה nor the circular קשת could draw; and like every derived shape they
 *  are re-derived from their two numbers, so stretching one on the plan adds straight run and leaves
 *  the band alone.
 *
 *  `gapMm` is the opening the staff get in by. On the oval it is cut out of the bottom straight run
 *  (on an oval taller than it is wide, the run on its right), at that run's left end, its middle or
 *  its right end (`gapAt`), and it is either a real opening — at least RING_GAP.min wide unless the
 *  run itself is shorter — or 0: CLOSED, a bar entered through a lift-up hatch. A closed ring is an
 *  outline with a hole in it, which no single outline is, so it is drawn as a keyhole — the two caps
 *  of the opening laid on top of each other — and a hairline marks the hatch where `gapAt` says.
 *  On the horseshoe it is how far the bottom leg stops short of the open side (0 = it reaches the
 *  wall); `gapAt` is not read, the entrance is always at the wall end of the bottom leg, and a
 *  placement is turned or mirrored to put it elsewhere. The rounded ח reads neither: its sides ARE
 *  the arcs, and a shorter arc is not a shape its modules can build.
 *
 *  Parts ADD and never subtract, so a smaller circle dropped inside a bigger one is not a hole;
 *  that is the attempt these shapes replace. */
export interface RingSpec {
  bandMm: number;
  gapMm?: number;
  gapAt?: "left" | "center" | "right";
}

export const RING_GAP = { min: 600, default: 900 } as const;

/** A shape drawn HOLLOW — a band `bandMm` deep (עומק הרצועה) running round the inside of its own
 *  outline, the middle left open floor. A bar counter round a bartender, a ring of tables round a
 *  dance floor, a frame of decks round a pool: the same band whatever the shape, which is why it is
 *  one spec on every solid shape (canHollow) rather than a hollow twin of each.
 *
 *  The outline itself does not change — the band is cut INSIDE it — so the box is still the shape's
 *  width × depth and every number the drawer asks still means what it meant (lib/studio/footprint.ts,
 *  buildHollow). Like the curved bars (RingSpec), the band is a depth in millimetres, not a share of
 *  the shape: stretching a hollow item on the plan adds floor in the middle and leaves the band the
 *  depth of the modules it is built from.
 *
 *  A side may be left OPEN: the band then runs right up to that side's line and stops square on it —
 *  a rectangle open along its bottom is a ח, a half circle open along its chord is the old קשת. A
 *  band that runs all the way round is a ring, and may have one entrance cut through it instead (an
 *  opening only makes sense in a band that is closed; with a side open, the side IS the way in). */
export interface HollowSpec {
  bandMm: number;
  /** Sides left OPEN — indices of the shape's outline EDGES (hollowSides in lib/studio/footprint.ts).
   *  Absent/empty = the band runs all the way round (a ring). */
  openSides?: number[];
  /** An entrance cut through a band that runs all the way round: its width (0/absent = closed; a
   *  closed ring still shows a hairline "hatch" where its two caps meet), on edge `gapSide`
   *  (absent = the bottom-most edge), at its start / centre / end. Ignored when a side is open. */
  gapMm?: number;
  gapSide?: number;
  gapAt?: "start" | "center" | "end";
}

/** A shape's FILL PATTERN (EVE-134, the "מילוי" fold's "דוגמת מילוי"): `diamond` — a quilted lattice
 *  across its visible face (a front shape's face, a plan shape's top): raised piping along both
 *  diagonals every `sizeMm` (a diamond's width), `reliefMm` proud, a button at each crossing; `drips`
 *  (נטיפים) — the shape FILLED with hanging strands of crystal drops instead of a solid, strands every
 *  `spacingMm`, drops `dropMm` long. Whole mm, read ONLY through cleanInfill (lib/catalog/infill.ts).
 *  Absent = the shape as it always was. Offered where מילוי is (canHollow, not lines only, no גוף). */
export type ShapeInfill = { kind: "diamond"; sizeMm: number; reliefMm?: number } | { kind: "drips"; spacingMm: number; dropMm: number };

/** One point of a round shape's SIDE PROFILE (the element model, lib/element/revolve.ts): `r` the
 *  radius as a fraction of the shape's own radius (1 = its rim as drawn on the plan), `z` the height
 *  as a fraction of the shape's height (0 the bottom, 1 the top). Fractions, so a bowl stays a bowl
 *  when its diameter or height is typed again. Bottom to top. */
export interface RevolvePoint {
  r: number;
  z: number;
}

/** How a shape FOLLOWS A RESIZE of its item (the element model, Stage 3 — Figma's constraints, no
 *  formula): per axis, against the base shape's box. `scale` = its place and size scale with the
 *  box (what every part did before — the default); `start` / `end` = it keeps its distance from that
 *  edge of the base and its size (a shelf against the back; in plan x, start is −x; in y, start is
 *  −y, the top of the plan); `center` = it keeps its offset from the middle and its size; `stretch`
 *  = both edges keep their distance, so it grows with the base. Read by sizedShapes (lib/studio/
 *  footprint.ts) — only when some shape of the item carries a pin or a repeat; else the composite
 *  is scaled whole, as it always was. */
export type PinMode = "scale" | "start" | "end" | "center" | "stretch";
export interface Pin {
  x?: PinMode;
  y?: PinMode;
}

/** A shape LAID IN COPIES against the base shape (the element model, Stage 3): the drawn shape is
 *  the prototype — its size the copies' cross-section — and the copies are derived on every read,
 *  at the catalog's size and at every stretched size, so a 4×4 pergola laid 6×4 keeps its posts at
 *  the corners and its slats at their spacing.
 *    corners — one copy inside every corner of the base's outline, its outer faces on the lines.
 *    edges   — one copy along every side, as long as the side (less `marginMm` each end), its
 *              depth the prototype's, its outer face on the line (a beam, a kerb, a rail).
 *    row     — copies across the base at `spacingMm` centre to centre, struck from the middle,
 *              along `axis` (absent = the base's long side), each spanning the base from side to
 *              side (slats, joists, treads) — its thickness the prototype's across the run.
 *    grid    — copies of the prototype's own size on a grid of `spacingMm` × `spacingYMm`, struck
 *              from the middle, those whose centre lies inside the base (balusters, columns).
 *  The prototype itself is one of the copies' positions only when the rule puts one there. */
export type RepeatAlong = "corners" | "edges" | "row" | "grid";
export interface Repeat {
  along: RepeatAlong;
  /** Centre to centre, mm (row: along the run; grid: along x). */
  spacingMm?: number;
  /** Grid only: centre to centre along y, mm. Absent = spacingMm. */
  spacingYMm?: number;
  /** Kept clear at the ends of a side (edges) or of the span (row), mm. */
  marginMm?: number;
  /** Row only: the axis the copies are spread along. Absent = the base's longer side. */
  axis?: "x" | "y";
}

/** Whether a shape stands as a solid in the room: absent = yes (an extrude of its outline — or its
 *  body of revolution); `none` = the shape is an OUTLINE ONLY — the item's footprint on the plan, no
 *  body of its own in 3D — so a pergola's first shape is the roof's reach while its posts, beams and
 *  slats are the parts (the element model, Stage 3). */
export type PartBody = "none";

/** What crystal a chandelier hangs (lib/catalog/chandelier.ts): nothing, a drop under every light,
 *  strands of beads down from every tier, garlands of beads swagged from arm to arm. */
export type ChandelierCrystals = "none" | "drops" | "strands" | "garlands";
/** A glass pendant's metal: its cap, socket, cord and canopy. */
export type PendantFitting = "black" | "brass" | "chrome" | "white";
/** A chandelier's build, beyond its style (the user, 2026-11-07: "more customisable — קומות, חרוזי
 *  קריסטל"): how many TIERS of lights stand one above the other, what CRYSTAL hangs from them, and
 *  how many strands a tier carries. Every field absent = the style's own (lib/catalog/chandelier.ts
 *  chandelierOf), so no existing row changes by itself. The plan and the room read ONE layout. */
export interface ChandelierSpec {
  tiers?: number;
  crystals?: ChandelierCrystals;
  /** Strands (or garlands) per tier; absent/0 = two per light. */
  strands?: number;
  /** GLASS PENDANTS (the `pendants` style — one globe or a group, 2026-11-08): the metal of the cap,
   *  socket and cord (absent = black). The glass is the SHADE (its swatch and name: ענבר, עשן,
   *  שקוף, כרום — lib/catalog/chandelier.ts glassFinishOf), its shape the base's body. */
  fitting?: PendantFitting;
  /** Every globe in the next of the row's shades, in order (a group of amber, smoke, clear and
   *  chrome) — absent = every globe in the placed shade. */
  glassMix?: boolean;
  /** Every globe the same size (absent = sizes vary, packed as the plan packs them). */
  equal?: boolean;
  /** The glass IS a bare bulb (an Edison teardrop, a globe, a tube — the supplier gaps round 3): no
   *  bulb inside it, its filament tall and lit. Absent = a glass round its bulb. */
  bare?: boolean;
  /** How the globes' drops are spread: absent = even steps; `cloud` = every globe at its own drop;
   *  `level` = every globe at ONE drop, the lowest (Tiffany drops hung from a ring). */
  drops?: "cloud" | "level";
  /** A small shade on every candle of an arms / crystal piece (the hard pass of 2026-11-26 — Sami's
   *  pleated cream shades on gold scroll arms, black cones on a Starck mobile): `true` = a little
   *  truncated cone in the `shade` piece's colour and material, `"tube"` = a tall frosted glass
   *  cylinder round the candle. Absent = the candles bare, as always. */
  armShades?: boolean | "tube";
}

/** What a chuppah's posts are made of (lib/catalog/chuppah.ts). */
export type ChuppahFinish = "metal" | "gold" | "wood" | "white" | "acrylic" | "birch";
/** What covers a chuppah: a cloth, a sheer, a cloud of flowers, open beams, or nothing at all. */
export type ChuppahRoof = "cloth" | "sheer" | "flowers" | "open" | "none";
/** Where a chuppah's flowers are: on the two front posts (as always), on top of every post, two
 *  big clusters on opposite corners, falling down the front posts, or none. */
export type ChuppahFlowers = "front" | "corners" | "asym" | "cascade" | "none";
/** A chuppah's build beyond its style (2026-11-09, the high-end pieces the round was built
 *  against — a floral cloud on clear posts, a suspended canopy, sheer drapes, a hexagon of timber, a
 *  domed birdcage, birch branches). Every field absent = the chuppah it always was (lib/catalog/
 *  chuppah.ts chuppahOf), so no row changes by itself; the plan and the room read ONE layout. A round
 *  chuppah's ROOF takes its section from the base's body (`revolve`): a dome, an onion, a peak. */
export interface ChuppahSpec {
  /** How many posts; 0 = hung from the ceiling. Absent = four, or the drawn outline's corners. */
  posts?: number;
  /** Absent = metal in a darker cut of the row's tone. */
  finish?: ChuppahFinish;
  /** Absent = cloth. */
  roof?: ChuppahRoof;
  /** Absent = on the two front posts. */
  flowers?: ChuppahFlowers;
  /** The flowers' colour (a cloud's, the clusters'); absent = the blush every arrangement defaults to. */
  bloom?: string;
  /** Low flowers on the floor round every post's foot. */
  meadow?: boolean;
  /** A sheer panel let fall at every post. */
  drapes?: boolean;
}

/** How an arrangement is drawn beyond its form and its flowers (2026-11-13, the user: "the סידורי
 *  פרחים looks empty — I want it more filled… flowers falling off a table, on a canopy"). Every field
 *  absent = a FULL arrangement with no fall and no strands (lib/catalog/flower-spec.ts carries them
 *  into the FlowerDrawSpec the plan and the room both read). Drawing only: the stems ordered and
 *  quoted are the spec's rows, whatever the picture is filled with. */
export interface ArrangementSpec {
  /** `spec` = draw exactly the stems the rows list, however bare. Absent = full: the rows say the
   *  mix, the size how many. */
  fullness?: "spec";
  /** Where the stalks of a spike or a blossom branch (a delphinium, a stock) stand in a full round
   *  arrangement: `up` = straight up out of the top of it, and the flowers fill its lower part. Absent =
   *  out of it on every side. The room only. */
  branches?: "up";
  /** A runner going over its table's end and down to the floor: which end(s), `end` = +x as drawn. */
  fall?: "start" | "end" | "both";
  /** Strands hanging under a HUNG piece (wisteria under a flower ceiling): their longest, mm. */
  trailMm?: number;
  /** A tall covered shape wound as a spiral, this many turns, rather than covered all round. */
  spiral?: number;
  /** A TABLE GARDEN (lib/catalog/table-bed.ts): set on a table, the arrangement takes the table's
   *  shape, smaller — a band down a long table, a disc on a round one; `widthMm` a typed width. */
  bed?: { widthMm?: number };
  /** An AREA MIX (EVE-211, lib/design-document/flower-area.ts): the row fills a drawn flower area. Its
   *  flowers are stems per m² and its price is per m². Never together with `bed` or `structure`. */
  area?: true;
  /** A STRUCTURED arrangement (lib/catalog/flower-structure.ts, spec 2026-12-15-flower-library §2):
   *  stems put into a base, one by one. Absent = the automatic layout of the form, exactly as before.
   *  Per ROW, never per shade; its lines' counts and the row's size are derived from it on save. */
  structure?: FlowerStructure;
}

/** What a structured arrangement's stems go into: a foam block (hidden in 3D, dressed in leaves), the
 *  vessel's mouth, or a hanging ball. mm. */
export interface StemBase {
  kind: "foam" | "vessel" | "ball";
  shape?: "dome" | "brick" | "cylinder";
  wMm: number;
  dMm: number;
  hMm: number;
}

/** One stem of a structured arrangement, in the item's frame (z = 0 where it stands: the vessel's
 *  mouth, else the table). It leaves `at` along `az` (degrees on the plan, from +x) leaning `tilt` from
 *  upright (0 = straight up, 180 = straight down); its head's top is `cutMm` from `at`; `spin` turns it
 *  about its own axis; `bend` droops it along its length (an orchid's arch). `line` is its FlowerLine's
 *  id. */
export interface PlacedStem {
  id: string;
  line: string;
  at: [number, number, number];
  az: number;
  tilt: number;
  cutMm: number;
  spin: number;
  bend?: number;
  group?: string;
}

export interface FlowerStructure {
  base: StemBase;
  stems: PlacedStem[];
}

/** A shape added to an item beside its base shape — a bar that is a counter with a round end, a
 *  head table with a piece set against it. The item is still ONE catalog row, dragged, priced and
 *  counted once; the parts only change what the plan draws.
 *
 *  `x`/`y` place the part's centre relative to the BASE shape's centre, in mm, and `rotation` turns
 *  it about its own centre. Its size is read exactly the way a base shape's is: a diameter for the
 *  diameter shapes (usesDiameter), a width and a depth for everything else, and for a "custom" part
 *  its own outline (width × depth are then only that outline's box). */
export interface ShapePart {
  id: string;
  shape: MapShape;
  /** DRAWN ON THE FRONT PLANE (docs/superpowers/specs/2026-11-09-backdrops-front-drawing-and-text-
   *  design.md §2, lib/element/front.ts): a panel, an arch, a wave, a petal — drawn in the חזית view
   *  and pushed BACK by its thickness, where a plan shape is drawn on the floor and pushed up. Its
   *  `shape`, `widthMm`, `depthMm`, `diameterMm`, `outline`, `edgeCurves`, `arc`, `ring`, `hollow`
   *  describe its FACE — x across, `depthMm` its height on the face, an outline in the face frame
   *  (y = −up, as the elevation canvas draws it). `x`/`y` are the centre of its PLAN BAND (the face's
   *  across extent by its thickness — lib/studio/footprint.ts frontBand), `zMm` its bottom, `rotation`
   *  its turn on the plan; its `heightMm` is not read (its rise is its face's). Absent = a plan shape,
   *  exactly as before. */
  plane?: "front";
  /** A front shape's thickness — how far it is pushed back. Absent = FRONT_THICK_MM. */
  thicknessMm?: number;
  /** A front shape bent along an arc on the plan: the degrees its width sweeps, + = concave toward
   *  the item's front (embracing what stands before it), − = convex. The width stays the arc length
   *  of the band's mid-line. Absent/0 = flat. */
  bendDeg?: number;
  /** A front shape's turn WITHIN its face (a petal leaning), degrees, clockwise as drawn. */
  faceTurnDeg?: number;
  /** A hand-drawn outline, iff `shape === "custom"` — drawn in the appearance editor like the base
   *  shape's own, and recentred on its box (its centre is `x`/`y`, like any part's). */
  outline?: Point[];
  edgeCurves?: (EdgeCurve | null)[];
  /** LINES ONLY (2026-11-01, the user, of the free draw: "can be also not closed shape" → lines only):
   *  the side from the last point back to the first is not drawn and nothing is filled. Only read on
   *  a hand-drawn (`custom`) outline. Everything that MEASURES the shape — its box, the pointer, the
   *  clearance — still reads the closed outline; only the drawing leaves the side and the fill out. */
  open?: boolean;
  widthMm?: number;
  depthMm?: number;
  diameterMm?: number;
  arc?: ArcSpec;
  ring?: RingSpec;
  /** Drawn hollow, by the base shape's rule (MapAppearance.hollow). Only read for a shape that
   *  canHollow. */
  hollow?: HollowSpec;
  /** Its fill pattern (ShapeInfill) — a quilted diamond or hanging drips. Absent = plain. */
  infill?: ShapeInfill;
  x: number;
  y: number;
  rotation: number;
  /** A HEIGHT OF ITS OWN (the element model, docs/superpowers/specs/2026-11-07-element-model-design.md,
   *  Stage 2): where this shape's bottom stands above the item's floor, and how far it rises from
   *  there. Absent = on the floor, as tall as the item (`dimensions.heightMm`) — which is what every
   *  part was. Read by the 3D room through lib/element and by the editor's side view; the plan draws a
   *  raised part over the parts under it and measures it as before. The base shape has no z of its
   *  own: it stands on the floor and is the row's height. */
  zMm?: number;
  heightMm?: number;
  /** A ROUND shape (circle, ellipse) stood up as a body of revolution — a bowl, a vase, a basin's
   *  tier — from this side profile (lib/element/revolve.ts, REVOLVE_PRESETS or the designer's own
   *  points). Absent = a straight extrude. The plan is unchanged: the circle is the body's widest
   *  ring. Ignored on any other shape and on a hollow one. */
  revolve?: RevolvePoint[];
  /** How this shape follows a resize of the item — see Pin. Absent = scaled with the whole. */
  pin?: Pin;
  /** Laid in copies against the base shape — see Repeat. Absent = this one shape, where it is drawn. */
  repeat?: Repeat;
  /** `none` = an outline with no body in the room — see PartBody. */
  body?: PartBody;
  /** This shape's own surface — a layer of its own, never inherited from the base or another part
   *  (see surfaceLayers, lib/catalog/textures.ts). Absent = the item's flat fill. */
  texture?: Texture;
  textureImage?: TextureImage;
  /** This shape's OWN colours (2026-11-09, the user: "pick [the look] by shapes") — its fill and
   *  its line, laid over the item's look (MapAppearance.style) and PINNED: a black counter stays
   *  black in every shade the item comes in. Absent = the item's colour, as before. Drawn where the
   *  item is drawn as its outline (ItemSurface, lib/catalog/textures.ts surfaceLayers); the room
   *  takes the fill where the element model builds the shape. */
  style?: ElementStyle;
  /** What this shape is MADE of (lib/catalog/material.ts) — over the shade's and the item's. Absent =
   *  theirs. A `Material` word; typed as string here so this file needs no import. */
  material?: string;
  /** This shape's FINISH in the room (lib/catalog/finish.ts, the item editor round — DECIDE 26):
   *  colour, material, shine, pattern, relief. Travels with the shape (shapes have no stable key).
   *  In 3D its fields win over `material`/`style`/`texture`; the plan reads only those. Typed loosely
   *  here; read through cleanFinish. */
  finish?: Record<string, unknown>;
  /** …per SHADE (variant id → its finish), over `finish`. */
  shadeFinishes?: Record<string, Record<string, unknown>>;
}

// Map appearance (studio 2D plan). Footprint is always drawn at true scale; `content`
// is what appears inside it. Every shape but "custom" reads from `dimensions` (single source
// of truth) — only "custom" stores its own outline. Outline coordinates are in mm and
// are rendered centered on their bounding box (no pre-centering required). "square" has no
// Footprint kind of its own — it resolves to a "rect" with equal width and depth (see
// resolveFootprint), since every renderer already draws that correctly.
export interface MapAppearance {
  shape: MapShape;
  /** The BASE shape drawn on the front plane (ShapePart.plane). Then `shape`/`outline`… are its face,
   *  `dimensions.widthMm` (or `diameterMm`) its across size, `dimensions.heightMm` its face height —
   *  it stands on the floor, so the item's height IS its face's — and `dimensions.depthMm` its
   *  THICKNESS (lib/studio/footprint.ts rowShapeDims reads it so). */
  plane?: "front";
  /** The front base's bend and face turn — see ShapePart.bendDeg / faceTurnDeg. */
  bendDeg?: number;
  faceTurnDeg?: number;
  outline?: Point[]; // required iff shape === "custom"
  edgeCurves?: (EdgeCurve | null)[]; // per-edge bezier bow, aligned to outline; null/absent = straight edge (see hall.ts)
  /** Lines only — see ShapePart.open. */
  open?: boolean;
  content: "icon" | "name" | "none";
  icon?: string; // Lucide name, iff content === "icon"
  /** Drawn as its CATEGORY's picture (lib/catalog/symbols.ts — a candelabrum, a bunch of flowers, a
   *  chair) rather than as its outline with `content` inside. Absent = yes, for every category that
   *  has a picture; false = this row opts out and draws its outline and content as chosen. Ignored
   *  on a category with no picture, and on a footprint that is not a circle, ellipse or rectangle. */
  symbol?: boolean;
  /** Which version of its category's picture — for a chair, its style (ChairStyle in
   *  lib/catalog/symbols.ts: Chiavari, cross-back, ghost…). Absent = the category's default. */
  symbolStyle?: string;
  /** What its base shape is made of, drawn as that shape's fill (lib/catalog/textures.ts — timber,
   *  marble, the venue floor materials). Tinted by the shade/fill when there is one. Absent = a flat
   *  fill, as before. Each added part has its own (ShapePart.texture). Ignored where the item is
   *  drawn as its category's picture (`symbol`). */
  texture?: Texture;
  /** A picture of the designer's own as the surface (lib/catalog/textures.ts), winning over
   *  `texture`. Like `texture`, it surfaces the BASE shape; each part carries its own. */
  textureImage?: TextureImage;
  style?: ElementStyle; // free-form footprint look (fill/stroke/dash); absent = the renderer's default
  /** The BASE shape's own colours — ShapePart.style for the first shape (lib/catalog/shape-list.ts).
   *  `style` above is the whole item's; this is laid over it on the base shape alone. */
  baseStyle?: ElementStyle;
  /** What the item is MADE of (lib/catalog/material.ts, bug round 2026-11-21 §4): metal, glass,
   *  stone… — the 3D surface its recipe builds in. Absent = the recipe's own guess, as before. */
  material?: string;
  /** …per SHADE (variant id → material), over `material`: one vase in clear glass and in gold.
   *  In the appearance JSON, not a column (DECIDE 3). */
  shadeMaterials?: Record<string, string>;
  /** The BASE shape's own material — ShapePart.material for the first shape (lib/catalog/shape-list.ts). */
  baseMaterial?: string;
  /** A candlestick's candles, wind guards, arm heights and crystal (lib/catalog/candles.ts
   *  CandleSpec). Absent = the drawing it always was. Typed loosely here; read through candleSpecOf. */
  candles?: Record<string, unknown>;
  /** A fire trough's stones, body and guard (lib/catalog/fire.ts FireSpec) — the candlestick style
   *  "fire". Absent = its defaults (white stones round the burner, a 12 cm body). */
  fire?: Record<string, unknown>;
  /** How a wall's or a straight bar's front is made (lib/catalog/front-style.ts FrontStyle). Absent = plain. */
  frontStyle?: string;
  /** What a bar's counter top is made of (lib/catalog/front-style.ts COUNTER_TONE). Absent = its own colour, darker. */
  counterMaterial?: string;
  /** A קאנט's drop (lib/catalog/kant.ts KantSpec) — absent = 15 cm. */
  kant?: Record<string, unknown>;
  /** The PIECES of a picture in their own colour and material (lib/catalog/pieces.ts — a chair's
   *  frame · seat · cushion, a lamp's base · shade, a chandelier's frame · arms · shade · crystal, a
   *  candlestick's frame · arms · candles). Absent = the picture it always was. Typed loosely here;
   *  read through piecesOf. */
  pieces?: Record<string, unknown>;
  /** A lamp's sides, fringe, trim, pleats, heads, wall mount, stack and bare bulb (lib/catalog/lamp.ts
   *  LampSpec). Absent = the lamp it always was. Typed loosely here; read through lampSpecOf. */
  lamp?: Record<string, unknown>;
  /** A turned glass piece's relief, lip, gold band and lustre (lib/catalog/glass.ts GlassSpec). Absent
   *  = smooth, as it always was. Typed loosely here; read through glassSpecOf. */
  glass?: Record<string, unknown>;
  /** The BULB a lamp or pendant shows (Track G, glass-kinds-data.md §2.3): "amber" — an Edison, ST64 or
   *  G125 in amber glass; "clear" — clear glass, its filament seen; "warm" — opal or frosted, no filament.
   *  A fact read off the supplier's photograph; absent = the builder's own bulb, as it always was. Read
   *  through bulbKindOf (anything else stored is ignored). */
  bulb?: BulbKind;
  /** A saved set (`place-settings`) every NEW table comes laid with (lib/studio/default-set.ts). One row
   *  of a studio's at a time; absent on all = "קלאסי". */
  defaultSet?: boolean;
  /** A SETTING PIECE's design (EVE-147, lib/catalog/piece-look.ts): a plate's role, rim, band and
   *  pattern; a glass's form; a fork's line and metal… — only what was chosen. Absent = derived from
   *  the row (pieceDesignOf). Read on the setting categories only; cleaned on save (withCleanPieceDesign). */
  piece?: Record<string, unknown>;
  /** …per SHADE (variant id → its pieces), over `pieces`: the black chair's cushion is black. */
  shadePieces?: Record<string, Record<string, unknown>>;
  /** Every PART's finish — colour, material, shine, pattern, relief, open — keyed by its part path
   *  (lib/catalog/part-registry.ts: `item` the whole item, `seat`, `shade.inside`, `tier:<id>`).
   *  Resolved up the part tree, the shade before the row at every level (lib/catalog/finish.ts
   *  resolveFinish), with `pieces`/`chair`/`glass`/`lamp`/`material` read under it. Absent = the
   *  picture it always was. Typed loosely here; read through cleanFinish. */
  finishes?: Record<string, Record<string, unknown>>;
  /** …per SHADE (variant id → part path → finish), over `finishes`. */
  shadeFinishes?: Record<string, Record<string, Record<string, unknown>>>;
  /** The BASE shape's own finish — ShapePart.finish for the first shape (lib/catalog/shape-list.ts). */
  baseFinish?: Record<string, unknown>;
  /** …per SHADE — ShapePart.shadeFinishes for the first shape. */
  baseShadeFinishes?: Record<string, Record<string, unknown>>;
  /** A chair's cushion, back, seat height, skirt and fabric (lib/catalog/chair.ts ChairDesign).
   *  Absent = the chair its style always drew. Typed loosely here; read through chairDesignOf. */
  chair?: Record<string, unknown>;
  /** A RUG's or a CLOTH's contour (lib/catalog/border.ts): a coloured band inside its edge, a second
   *  one inside a gap, the fringe in a colour of its own. The row's; a placement may override it
   *  (Placement.border). Absent = the drawing it always had. Ignored on every other category. */
  border?: Border;
  /** A TABLECLOTH's three parts (lib/catalog/cloth.ts, EVE-130): top, קונטור and skirt — each its
   *  own colour and surface (a picture too: the row's files are vetted), the קונטור's depth and the
   *  skirt's inset at the floor. A placement overrides field by field (Placement.cloth). Absent = the
   *  cloth's own fabric on every part and the defaults. Read only on a cloth (not a runner). */
  cloth?: ClothSpec;
  /** On an "arc": its sweep and band; absent = a half ring (ARC_SWEEP.default) with a default band.
   *  On a "circle": only `sweepDeg` is read — how much of the circle (כמה מהעיגול), a solid slice;
   *  absent = the whole circle. Hollowed with its radii open, a slice is the arc. */
  arc?: ArcSpec;
  ring?: RingSpec; // iff shape is a hollow curved one (RingShape, lib/studio/footprint.ts); absent = defaults (ringSpecOf)
  /** The shape drawn as a band round an open middle (see HollowSpec) — a hand-drawn outline too, whose
   *  drawing is then the OUTSIDE of the band. Absent = solid. Read only for a shape that canHollow;
   *  a row switched to one that cannot keeps nothing of it (the editor drops it). */
  hollow?: HollowSpec;
  /** The base shape's fill pattern — see ShapeInfill. Absent = plain. */
  infill?: ShapeInfill;
  /** The base shape's body of revolution — see ShapePart.revolve. Read only for a round base. */
  revolve?: RevolvePoint[];
  /** `none` = the base shape is the item's outline only, with no body in the room — the parts are
   *  the body (a pergola, a canopy's reach). See PartBody. */
  body?: PartBody;
  /** A part's own SHAPE (spec 2026-12-08-part-shapes §2), by part key — a gallery pick or a drawn side
   *  outline of a turned part (lib/catalog/part-forms.ts). Absent = the recipe's own, to the digit.
   *  Per row, never per shade. Cleaned on save and on read (cleanForms). */
  forms?: Record<string, PartForm>;
  /** A part's own size, by part key (plan 2026-12-11 Plan 3): what was TYPED, in mm. Absent = as built,
   *  to the digit. Per row, never per shade. Cleaned on save and on read (cleanSizes). */
  sizes?: Record<string, PartSize>;
  /** The stones this row's studio drew (board B4's "אבן משלכם", lib/catalog/stones.ts), named by a
   *  strand's `customId` (`forms.crystal.strand`, `forms.drops.strand`). Per row. Cleaned on save and on
   *  read (cleanCustomStones) — before the forms, whose strands are cleaned against them. */
  stones?: CustomStone[];
  /** סידור (plan 2026-12-16 part shapes 6): a repeated part's copies in LEVELS, by part key — each level's
   *  count, height, turn, ⌀ and own form; ids and only what was typed (lib/catalog/arrange.ts). Absent =
   *  the recipe's own levels, to the digit. Per row. Cleaned on save and on read (cleanArrange). NOT
   *  `arrangement` below — that one is the flowers'. */
  arrange?: Record<string, Arrangement>;
  /** "+ חלק" (plan 2026-12-16 part shapes 6b): the parts this row ADDS that no panel switch builds — a
   *  candlestick's finial (lib/catalog/part-registry.ts ADDED_ONLY). A part a switch builds (guards,
   *  shades, a cushion) is stored by its switch, never here. Absent = the style's own parts, to the
   *  digit. Per row. Cleaned on save and on read (cleanAddedParts). */
  addedParts?: string[];
  /** A DESIGN MADE OF PARTS (lib/catalog/item-model.ts): the item's whole 3D body, written by an AI app
   *  (design_product). It stands in place of the category's picture in the room; the plan keeps the
   *  picture. Cleaned on save and on read (cleanModel). Absent = the picture. */
  model?: ItemModel;
  /** A chandelier's tiers and crystal — see ChandelierSpec. Read for the `chandeliers` picture only. */
  chandelier?: ChandelierSpec;
  /** A chuppah's posts, roof and flowers — see ChuppahSpec. Read for the `chuppahs` picture only. */
  chuppah?: ChuppahSpec;
  /** An arrangement's fullness, fall and strands — see ArrangementSpec. Read for the flowers and
   *  centrepiece pictures only. */
  arrangement?: ArrangementSpec;
  /** An AISLE's lining (lib/catalog/aisle.ts): how far apart its pieces stand, one side or both, the
   *  runner down its walk. Read for an `aisles` row only; which piece lines it is
   *  `categoryFields.piece`. Absent = the defaults. */
  aisle?: AisleSpec;
  /** A SAVED place setting's recipe (category `place-settings`, EVE-132): its pieces and where each
   *  stands in front of one chair. Worn by a table as a copy (DesignTable.setting). Absent on every
   *  other row. */
  setting?: PlaceSetting;
  /** THE BUILD SPEC (lib/build-sheet/, 2026-12-05) — what a workshop needs that the look does not say:
   *  stock, thickness, finish code, joint and note per part (keyed by the part's id, "base" for the
   *  first shape), and the sheet's own code, revision, tolerance and general notes. Never drawn, never
   *  priced; read only by the manufacturing drawing. Typed loosely here; read through cleanBuildSpec. */
  build?: Record<string, unknown>;
  parts?: ShapePart[]; // shapes drawn beside the base one, as one item (see ShapePart)
  /** The sides nobody sits on — a head table facing the room, a table against a wall. Indices into
   *  seatSides() (lib/studio/seating.ts) of the item's resolved footprint. The chairs are not lost:
   *  the seat count is what the packing list orders, so they move to the sides that are open. A
   *  placed table may override this per table (DesignTable.blockedSides). */
  blockedSides?: number[];
}

// A shade of a product — "זהב", "בורדו". This IS the colour list: a designer who stocks a drape in
// four colours adds four variants, and a placement's `variantId` already records which one is on the
// plan. `swatch` is what makes that colour real rather than a word — the picker shows it, the plan
// draws the item in it. Absent = a version that isn't a colour (a size, a finish), which still reads
// fine everywhere as a name.
export interface Variant {
  id: string;
  name: string; // shade / version, e.g. "זהב"
  swatch?: string; // CSS colour (hex) — the actual shade, for the picker and the plan
  imageUrl?: string;
  unitPrice?: number; // inherits the product price when undefined (F-4.2)
  archived?: boolean; // F-4.5: a placed variant is archived, never deleted
}

/** What a price is per. A drape bought by the running metre and stretched across a 14m wall is not
 *  one unit of anything — the quote multiplies by what was actually drawn (lib/outputs/quote.ts).
 *  Absent = "unit", which is every ordinary countable product. */
export type PriceUnit = "unit" | "m" | "m2";

/** Who may see a catalog item.
 *
 *  `private` — it exists only in this studio's catalog. `public` — other studios may see it.
 *
 *  Absent means private, and that direction is not an accident: an item with no stated opinion about
 *  who may see it stays in. Publishing is something the designer does on purpose, in the drawer,
 *  one product at a time. */
export type Visibility = "private" | "public";

export const VISIBILITY_LABEL: Record<Visibility, string> = {
  private: "פרטי",
  public: "ציבורי",
};

export const VISIBILITY_HINT: Record<Visibility, string> = {
  private: "רק בקטלוג שלך.",
  public: "מעצבים אחרים יוכלו לראות את הפריט. המחיר שלך נשאר פרטי.",
};

export const PRICE_UNIT_LABEL: Record<PriceUnit, string> = {
  unit: "ליחידה",
  m: "למטר",
  m2: 'למ"ר',
};

/** WHERE AN ITEM COMES FROM for an event — the one procurement question a product answers, and
 *  therefore which reduction the forecast may honestly run on it (lib/suppliers/procurement.ts).
 *
 *  `owned` — "מהמחסן שלי": the studio has it and lays it again at every event. Never summed over a
 *  month: one 30m carpet used at four events is 30m of asset, not 120m to buy. Its report is peak
 *  concurrent demand against `stockQty`.
 *
 *  `consumable` — "קונים לכל אירוע": used up. The sum over a window IS the order.
 *
 *  `rented` — "שוכרים לאירוע": brought in for one event and returned. Neither summed nor peaked: a
 *  list of order lines, one per event and date.
 *
 *  Absent = `owned`, which is what most of a designer's catalog is. The WORDS are the designer's
 *  (2026-10-30 — "בבעלות / מתכלה / בהשכרה" were accounting words nobody set, so every row stayed
 *  owned and the forecast stayed empty); the values are unchanged. */
export type StockKind = "owned" | "consumable" | "rented";

/** In the order the chip reads them. */
export const STOCK_KINDS: readonly StockKind[] = ["owned", "rented", "consumable"];

export const STOCK_KIND_LABEL: Record<StockKind, string> = {
  owned: "מהמחסן שלי",
  rented: "שוכרים לאירוע",
  consumable: "קונים לכל אירוע",
};

/** The consequence, in the designer's words — what the רכש screen does with the row. */
export const STOCK_KIND_HINT: Record<StockKind, string> = {
  owned: "ברכש תראו כמה חסר ביום עמוס, מול כמה יש לכם.",
  rented: "יופיע בהזמנה לספק - שורה לכל אירוע.",
  consumable: "יסוכם להזמנה אחת לספק לכל הטווח.",
};

/** Needs a supplier to become an order: anything not laid from the studio's own store. */
export const isSourced = (kind: StockKind | undefined): boolean => (kind ?? "owned") !== "owned";

// A stretch product (a drape, a carpet — see CategoryDef.sizing) has no width or depth here: it is
// cut or laid to whatever it has to cover, so its size is a property of the PLACEMENT, not of the
// catalog entry. Height still matters — a 2.8m drape and a 4m drape are different stock.
export interface Dimensions {
  diameterMm?: number;
  widthMm?: number;
  depthMm?: number;
  heightMm: number; // required — needed for phase-2 3D (R-3)
}

/** One measurement the plan may change, and how far. Millimetres, like every size in the catalog. */
export interface ResizeRange {
  minMm: number;
  maxMm: number;
  /** This side's own module, when it differs from the spec's `stepMm` — a banquette is laid to
   *  length in 10cm modules but its depth is set in 5cm (45 or 60). Absent = the spec's. */
  stepMm?: number;
}

/** A product the plan may SIZE rather than a product that comes in sizes.
 *
 *  A stage is a run of decks, a straight bar is a run of modules, a sofa is so many seats wide: the
 *  catalog used to hold one row per size (במה 200×100 … במה 800×400, six rows of the same deck), and
 *  every one of those rows is a price, a stock count and a drawing to keep in step. A resizable row
 *  is ONE item the designer stretches on the plan to the size this event needs, in the steps it is
 *  actually built in.
 *
 *  The measurements are the item's BOUNDING BOX — the same width × depth every derived shape is
 *  drawn from (see MapShape), so a resized ח is still a ח and a resized hexagon is still regular in
 *  the way it was before. A round shape has one measurement: `width` is its diameter and `depth`
 *  is never asked.
 *
 *  The price does not follow the size on its own. A product priced ליחידה costs the same at any
 *  size, because "unit" is what the designer said it is; one that should cost more when it is bigger
 *  is priced למ"ר or למטר, and the quote then multiplies by the size drawn (lib/design-document/
 *  measure.ts already does, for any placement carrying `sizeMm`). The drawer says so beside the
 *  switch rather than guessing a rule. */
export interface ResizeSpec {
  /** The module it is built in. Every size the plan writes is a whole number of these. */
  stepMm: number;
  /** Absent = that side is fixed at the catalog's measurement. */
  width?: ResizeRange;
  depth?: ResizeRange;
}

export const RESIZE_DEFAULT_STEP_MM = 100;

/** One flower in an arrangement's spec: which, and how many stems of it per arrangement. The list
 *  these make up (Product.flowers) is the florist's order in rows — "12 ורדים, 5 פיאוניות" as two
 *  lines that multiply, not as a sentence in the free spec. Its sum IS the arrangement's stem count
 *  (lib/catalog/flowers.ts), so an arrangement with lines never types a total of its own. */
export interface FlowerLine {
  id: string;
  name: string; // "ורד", "פיאוני", "אקליפטוס" — singular, as a spec lists them
  qty: number; // stems of it in ONE arrangement; whole and positive
  /** What the plan draws it as (a FlowerKindId, lib/catalog/flower-kinds.ts) — written by the drawer
   *  before the flower library (2026-12-15); still READ, no longer written. Absent = read from the
   *  plant, else the name. */
  kind?: string;
  /** The PLANT it is (a PlantId of lib/catalog/flower-library/) — set when the designer picks one.
   *  Absent = read from the name (`plantOfName`). Spec 2026-12-15-flower-library §2. */
  plant?: string;
  /** The variety within the plant ("avalanche" of a rose) — kept only beside a stored `plant`. */
  variety?: string;
  /** The stem's length, whole ס״מ (5–250). A field of the line only: it picks no supplier's product
   *  (DECIDE 11). Absent = the plant's typical length. */
  lengthCm?: number;
  /** This flower's OWN colour on the plan (hex). Absent = it follows the arrangement's shade — or
   *  its kind's own colour, for a green or gypsophila. Pinned once, it is this colour in every shade
   *  the arrangement is stocked in; the flowers that change with the shade are the ones left
   *  unpinned. */
  colour?: string;
}

/** One or two lines of a quote. */
export const QUOTE_INCLUDES_MAX = 200;

export interface Product {
  id: string;
  name: string;
  imageUrl?: string;
  category: string; // CategoryDef id
  layer: Layer;
  dimensions: Dimensions;
  // F-4.3: structured fields exist ONLY where they multiply quantities (arms, seats);
  // every other trait goes in the free-text spec.
  categoryFields: Record<string, string | number>;
  spec?: string; // free specification text ("6 מודולים, 2 מדרגות")
  /** What the client reads under the item in a quote ("כולל: …"), at most QUOTE_INCLUDES_MAX. Written
   *  for the client: never filled from `spec`, which is the studio's own. */
  quoteIncludes?: string;
  /** The flower spec — only for a category that takes one (CategoryDef.flowers). Absent = no spec,
   *  and the stem count, if any, is the typed `categoryFields.stems`. See FlowerLine. */
  flowers?: FlowerLine[];
  unitPrice?: number; // feeds the quote (F-4.6); never shown in operational output
  priceUnit?: PriceUnit; // what unitPrice is per; absent = "unit"
  styleTags: string[];
  variants: Variant[];
  appearance?: MapAppearance; // absent → derived from dimensions (see resolveFootprint)
  visibility?: Visibility; // absent = private (see Visibility) — publishing is always explicit
  archived?: boolean; // F-4.5: hidden from the catalog but still resolvable by placements
  /** Copied from a supplier's marketplace row (lib/marketplace/): the source product and
   *  organisation. Provenance only — this row is the studio's. Absent on everything else. */
  sourceProductId?: string;
  sourceOrgId?: string;
  /** The base-library key when this row is one of the studio's BUILT-INS (lib/catalog/built-in.ts;
   *  spec 2026-11-07): never deleted or duplicated, pinned on the sketch's rail. DERIVED on read by
   *  the server — the row's id is the built-in's id for this organisation (lib/catalog/standard/
   *  built-ins.ts) — never stored and never trusted from a request. Absent on every other row. */
  builtIn?: string;
  /** The studio's DEFAULT chair — what a table that names no chair sits in (lib/catalog/chairs.ts).
   *  DERIVED on read by the server (lib/catalog/standard/default-chair.ts), on exactly one live
   *  chairs row; never stored (toProductRow has no column for it) and never trusted from a request. */
  defaultChair?: true;
  /** Absent = a thing of one size (see ResizeSpec). */
  resize?: ResizeSpec;
  /** SAFETY DISTANCE — the clear floor this item needs around it, in mm, and the one number the
   *  studio warns against when anything else comes closer: a table's chairs and the aisle behind
   *  them, a drape kept away from candles, the front of a stage kept clear.
   *  Absent = no rule. Most of a catalog has no opinion about its neighbours, and a halo round every
   *  candlestick would bury the few that do. */
  clearanceMm?: number;

  // ── Procurement (lib/suppliers/) ─────────────────────────────────────────────────────────────
  supplierId?: string; // who it is bought or rented from
  /** What the STUDIO pays, per `priceUnit` — the mirror of `unitPrice`, which is what the CLIENT
   *  pays. ⚠ Internal: never rendered in /present, the client portal, a quote or a packing list. */
  costPrice?: number;
  stockKind?: StockKind; // absent = "owned" (see StockKind)
  /** How many the studio owns. Only meaningful for `owned`, and absent is a real answer — it means
   *  "I haven't counted", and the forecast then shows demand without claiming a shortfall. */
  stockQty?: number;
  orderUnit?: string; // what the SUPPLIER sells in ("גבעולים") when it isn't the placed unit
  orderFactor?: number; // order-units per placed unit; absent = 1
  /** פחת — the percentage ordered ON TOP of what the plan counts, on a consumable: "order 10% more
   *  roses than the centrepieces need". A rule about the product like `orderFactor`, never a record
   *  of what was used (procurement is derived — .claude/rules/suppliers-procurement.md). Whole percent. Absent = the category's
   *  default (CategoryDef.defaultSpareRate), else none. */
  spareRate?: number;

  /** Set on a COMPOSITE item (category "composites", lib/catalog/composition.ts): what it is made
   *  of, as the pieces stand together. Absent on every ordinary row. */
  composition?: Composition;

  /** When the row was made and last saved (ISO), for the catalog's order (lib/catalog/order.ts).
   *  READ-ONLY: set by the read, never written back — toProductRow does not look at them, and a row
   *  just made on this screen has neither until the server's list comes back. */
  createdAt?: string;
  updatedAt?: string;
}

/** What a whole-row save (saveProduct) says about the row it sends, beyond the row itself (EVE-192).
 *
 *  `stockChanged`: the person changed the stock count in this save. Without it, saving an EXISTING row
 *  keeps the count the database holds: crew counts the shelf on its own (saveStockCount), and a drawer
 *  left open on the row still holds the count it was opened with, which must not be written back over
 *  crew's. A new row is stored with its count either way. */
export interface SaveProductOptions {
  stockChanged?: boolean;
}

/** One line of a composite put together in the catalog: this many of this row (in this shade). */
export interface CompositionLine {
  id: string;
  productId: string;
  /** The shade; absent = the row's first. */
  variantId?: string;
  quantity: number;
}

/** A catalog item MADE OF other catalog items — two tables pushed into a head table with their
 *  cloths and candlesticks, a lounge corner, a bar and its stools — kept as the pieces stand together.
 *
 *  It is a fragment of a design document in the item's own frame (its middle at 0,0), the same shape
 *  as the studio's clipboard (lib/studio/clipboard.ts Clip). Putting one on a plan is a PASTE: the
 *  pieces are re-id'd, renumbered and regrouped into real tables and placements (pasteInto) — and,
 *  since EVE-125 (2026-12-16), TAGGED as one placed composite (lib/design-document/composites.ts):
 *  selected, moved and turned as one, and packed and quoted as THIS row — at its package price
 *  (`Product.unitPrice`, optional; without one, its parts' sum), plus or minus what was changed on
 *  the copy. Procurement and stock still count the parts: they are what is ordered and loaded. Broken
 *  apart on the plan (״פירוק״), the pieces are ordinary tables and items, counted one by one.
 *
 *  `recipe` is set when the item was put together in the catalog from a list of parts rather than
 *  saved off a sketch: the list is what the designer edits, and the tables and placements are laid
 *  out from it again whenever it changes (layoutRecipe). Absent = the arrangement came from a sketch
 *  and IS the item. */
export interface Composition {
  tables: DesignTable[];
  placements: Placement[];
  groups: DesignGroup[];
  recipe?: CompositionLine[];
  /** A TABLE SET (no tables — what stands on a table and hangs over it) saved off a WHOLE table: the
   *  size of the table or block it was dressed on, and the parts' positions are in that table's own
   *  frame, centred. Worn, each part goes to the same RELATIVE spot on whatever table or block wears
   *  it (app/(app)/studio/dressing-units.ts), so a design dressed on a 2.4m head table lands on a ⌀1.5
   *  round. `round` when that table was round — the card draws it under the parts. Absent = a set
   *  of a few pieces, kept at its own size and laid about the point it is let go at. This is what
   *  "עיצובי שולחן" were before they were catalog rows (studio_settings.table_designs). */
  frame?: { widthMm: number; depthMm: number; round?: boolean };
  /** With `frame`: whether the parts stand where they were saved (the table was arranged by hand)
   *  or are laid out automatically on whatever wears it — see DesignTable.arranged. */
  arranged?: boolean;
  /** With `frame`: the chair the table it was saved off named (DesignTable.chairVariantId). Worn
   *  "במקום מה שעליו", every table of the unit sits in it; worn "בנוסף", chairs stay as they are.
   *  Absent = the table sat in the studio's default chair, and wearing it changes no chair. */
  chairVariantId?: string;
  /** With `frame`: the place setting the table it was saved off wore (DesignTable.setting) — carried
   *  like the chair: worn "במקום", every table of the unit wears it. Absent = none. */
  setting?: PlaceSetting;
}

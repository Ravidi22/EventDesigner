import type { DesignDocumentContent, DesignTable, Placement, Point } from "@/lib/design-document/types";
import type { Product } from "@/lib/catalog/types";
import type { ElementStyle } from "@/lib/element-style";
import { chairBlockOf, resolve } from "@/lib/studio/catalog-resolver";
import { chairRowsLayout } from "@/lib/design-document/chair-rows";
import { customShapeBounds, evenInset, footprintBounds, footprintOutlines, sizedFootprint, sizedTableFootprint, type BuiltOutline, type Footprint } from "@/lib/studio/footprint";
import { blockCloth, blockFrame, blockLabelPoint, blockOutline, blockPointInRoom, blockSeats, blockSkeleton, blockTableBox, type BlockFrame } from "@/lib/design-document/block";
import { autoLayout, dressingLayout, fromTableFrame, toTableFrame, type ChipBox, type TableBox } from "@/lib/design-document/dressing";
import { footprintPolygons, insidePolys, type Poly } from "@/lib/studio/proximity";
import { pointInPolygon } from "@/lib/venues/faces";
import { faceStrokeD, outlinePathD, outlineStrokeD } from "@/lib/studio/geometry";
import { labelAnchor } from "@/lib/studio/label-anchor";
import { footprintSpine } from "@/lib/studio/spine";
import { isRunner } from "@/lib/catalog/categories";
import { CLOTH_DROP_MM, SYMBOL_BY_CATEGORY } from "@/lib/catalog/symbols";
import { flowerDrawSpecOf } from "@/lib/catalog/flower-spec";
import { KANT_CATEGORY, KANT_PLAN_BAND_MM, kantBorderStrips, kantStrips, kantTableOf, type KantTable } from "@/lib/catalog/kant";
import { bedAlongRuns, bedFootprint, bedHeightMm, bedLengthMm, bedOf, blockBedAcross } from "@/lib/catalog/table-bed";
import { climbKindOf } from "@/lib/studio/climb-item";
import { blockKantRuns, kantRuns, loneKantRun, type KantLook, type KantRun } from "@/lib/design-document/block-kant";
import { catalogVersion } from "@/lib/catalog/storage";
import type { RugShape } from "@/lib/studio/rug-shape";
import { borderOf, sameBorder, type Border } from "@/lib/catalog/border";
import { carpetFootprint, carpetShape, flatOutline } from "@/lib/studio/cover";
import { DEFAULT_REACH_MM, cleanSpread, copyKey, edgeOn, spreadSeed, topEdgeLimit, spreadSpots, type CopySpot, type SpreadObstacle, type SpreadTop } from "@/lib/design-document/scatter";
import { seatsAround, type Seat } from "@/lib/studio/seating";
import { ringInRoom, seatRing } from "@/lib/studio/seat-ring";
import { chairLookOf } from "@/lib/catalog/chairs";

/** Two rug shapes (RugShape) that say the same: the same bows, the same corners. */
function sameRugShape(a: RugShape, b: RugShape): boolean {
  const same4 = (x?: readonly number[], y?: readonly number[]) => (!x && !y) || (!!x && !!y && x.length === y.length && x.every((v, i) => v === y[i]));
  return same4(a.bows, b.bows) && same4(a.corners, b.corners);
}

// The one place a catalog footprint turns into SVG. Three surfaces draw the same shapes — the
// studio canvas, the drag image that leaves the rail, and the placement map the crew is handed on
// paper — and a half-round table that is an arc on screen and a rounded box in print is the plan
// disagreeing with itself in front of the people setting the room up.
//
// No "use client": it is a pure function of its props with no hooks and no handlers, so it renders
// wherever it is used.

type ShapeProps = Omit<React.SVGProps<SVGPathElement>, "d" | "ref">;

/** One closed outline: filled whole, its LINE drawn without seams (outlineStrokeD) — a closed band's
 *  two caps lie on top of each other, and stroked they drew a line across a band whose entrance is
 *  0. Anything with no seam is the one path it always was. An `open` one (lines only) is its lines
 *  and no closing side, over its area left clear — clear, not absent, so it is still taken by the
 *  pointer wherever its closed shape would be. */
export function OutlinePath({ outline, edgeCurves, open, face, ...props }: { outline: Point[]; edgeCurves?: Parameters<typeof outlinePathD>[1]; open?: boolean; face?: number[] } & ShapeProps) {
  const body = <OutlineBody outline={outline} edgeCurves={edgeCurves} open={open} {...props} />;
  // A front shape's FACE (backdrops S2, BuiltOutline.face): its front edges drawn again, heavier, in
  // the outline's own ink — which way a backdrop faces reads off every plan that draws it.
  const faceD = face?.length && props.stroke !== "none" ? faceStrokeD(outline, edgeCurves ?? undefined, face) : null;
  if (!faceD) return body;
  const w = Number(props.strokeWidth ?? 1) || 1;
  return (
    <>
      {body}
      <path d={faceD} fill="none" stroke={props.stroke} strokeWidth={w * 2.5} strokeLinecap="round" vectorEffect={props.vectorEffect} opacity={props.opacity} className={props.className} />
    </>
  );
}

function OutlineBody({ outline, edgeCurves, open, ...props }: { outline: Point[]; edgeCurves?: Parameters<typeof outlinePathD>[1]; open?: boolean } & ShapeProps) {
  const d = outlinePathD(outline, edgeCurves);
  if (open) {
    return (
      <>
        <path d={d} {...props} stroke="none" fillOpacity={0} />
        <path d={outlinePathD(outline, edgeCurves, true)} {...props} fill="none" />
      </>
    );
  }
  const line = props.stroke === "none" ? null : outlineStrokeD(outline, edgeCurves);
  if (!line) return <path d={d} {...props} />;
  return (
    <>
      <path d={d} {...props} stroke="none" />
      <path d={line} {...props} fill="none" />
    </>
  );
}

/** The dash pattern for anything overhead, in SCREEN px (printed px on a sheet, where 6 is 1.6 mm): it is
 *  only ever drawn with `non-scaling-stroke`, which measures a dash as it measures the line's width, after
 *  the zoom. It was written in world mm once ("120 90"), so an outline shorter than 120 px had no gap at all
 *  (EVE-226, `check:plan-dash`). The architectural convention for
 *  something above the cut plane, and the reason a ceiling plan is legible when it is photocopied
 *  in black and white: an overhead item and a floor item cannot be told apart by fill alone. */
export const OVERHEAD_DASH = "6 4.5";

/** A footprint centred on (0,0) in its own local frame — the caller's <g> carries the position,
 *  rotation and scale. Custom outlines are translated so their bounding-box centre sits at (0,0),
 *  so all four kinds share that frame. */
export function FootprintShape({
  footprint,
  overhead,
  ...common
}: { footprint: Footprint; overhead?: boolean } & ShapeProps) {
  // Overhead items are drawn, never filled: the convention says the thing is above you, and a
  // filled shape reads as something you would walk around. This has to be enforced HERE, not left
  // to each caller, and it has to win over whatever fill/dash the caller passes — this is the one
  // seam all three surfaces (studio canvas, catalog drag image, printed placement map) share, and a
  // convention that a caller can opt out of by simply passing its usual `fill` is not a convention,
  // it is a suggestion. `od` therefore spreads AFTER `common` below, so it overrides rather than
  // being overridden. When `overhead` is false `od` is `undefined` and spreading it is a no-op, so
  // the ordinary path is unaffected — this only changes what happens when a caller opts in.
  const od = overhead
    ? { fill: "none", strokeDasharray: OVERHEAD_DASH, vectorEffect: "non-scaling-stroke" as const }
    : undefined;
  const props = { ...common, ...od };
  if (footprint.kind === "circle") {
    return <circle r={footprint.diameterMm / 2} {...(props as React.SVGProps<SVGCircleElement>)} />;
  }
  if (footprint.kind === "ellipse") {
    return <ellipse rx={footprint.widthMm / 2} ry={footprint.depthMm / 2} {...(props as React.SVGProps<SVGEllipseElement>)} />;
  }
  if (footprint.kind === "multi") {
    // One path per shape rather than one path of several subpaths: the parts are wound whichever
    // way their builders drew them, and under the nonzero rule two opposite windings overlapping
    // would cut a hole where the round end meets the counter.
    return (
      <g>
        {footprint.parts.map((p, i) => (
          <OutlinePath key={i} outline={p.outline} edgeCurves={p.edgeCurves} open={p.open} face={p.face} {...props} />
        ))}
      </g>
    );
  }
  if (footprint.kind === "custom") {
    // The box of what is DRAWN — a bowed side's apex counts (customShapeBounds samples the curves),
    // so a shape with one side bowed out stands on its visual centre, not its corners'.
    const b = customShapeBounds(footprint.outline, footprint.edgeCurves);
    const centered = footprint.outline.map((p) => ({ x: p.x - b.cx, y: p.y - b.cy }));
    return <OutlinePath outline={centered} edgeCurves={footprint.edgeCurves} open={footprint.open} face={footprint.face} {...props} />;
  }
  const { widthMm: w, depthMm: d } = footprint;
  // Square corners. A rect footprint is a MEASUREMENT — a stage is a run of 100×200 modules, a
  // trestle table is a board — and the 6% radius this used to carry rounded 6cm off each corner of
  // a 2×1m deck on a true-scale plan for no reason but softness. The plan is the thing the crew
  // sets the room up from; the shapes on it are the shapes in the room.
  return <rect x={-w / 2} y={-d / 2} width={w} height={d} {...(props as React.SVGProps<SVGRectElement>)} />;
}

/** The shape a table is drawn as. A table dragged off the rail carries its catalog row, so it draws
 *  the item's REAL outline — a חצי עיגול is an arc over a chord, not the 120×60 box its dimensions
 *  describe. One placed before tables came out of the catalog has no row, and falls back to the
 *  circle-or-rectangle its own dimensions describe, exactly as it always drew. */
/** The sides of a table nobody sits at — the table's own override when it has one (a table pushed
 *  against a wall on THIS plan), the catalog row's otherwise (a head table is always one-sided).
 *  An empty override is an answer too: "this one is open all round", whatever the catalog says. */
export function tableBlockedSides(table: DesignTable): number[] {
  if (table.blockedSides) return table.blockedSides;
  const product = table.variantId ? resolve(table.variantId)?.product : undefined;
  return product?.appearance?.blockedSides ?? [];
}

export function tableFootprint(table: DesignTable): Footprint {
  const product = table.variantId ? resolve(table.variantId)?.product : undefined;
  // At the size it was stretched to, when its catalog row allows that (Product.resize) — the
  // chairs, the snap box and the printed map all read the table through here. Only then: a table
  // has no ״מידות״ to reset a stale size by (sizedTableFootprint, #155 review).
  if (product) return sizedTableFootprint(product, table.sizeMm);
  // A venue's shaped table no row matched keeps the shape it was drawn in (lib/venues/venue-table.ts).
  if (table.footprint) return table.footprint;
  if (table.diameterMm) return { kind: "circle", diameterMm: table.diameterMm };
  return { kind: "rect", widthMm: table.widthMm ?? 0, depthMm: table.depthMm ?? 0 };
}

/** The chairs round one table that is in no block, in its own frame — laid for the chair it names
 *  (lib/catalog/chairs.ts chairLookOf: its real size). The ONE ring every surface draws a lone table
 *  with: the canvas, the printed map, the table detail, a composite's card. The room lays the same
 *  ring for the same chair (lib/scene/tables.ts chairRing). */
export function tableSeats(t: DesignTable): Seat[] {
  return seatsAround(tableFootprint(t), t.seats ?? 0, undefined, tableBlockedSides(t), chairLookOf(t));
}

/** The room a lone table and its chairs take up together, in the room (lib/studio/seat-ring.ts): what
 *  the drag's hold and a pasted copy's "is that spot free" both read. */
export function tableHold(t: DesignTable, seats: readonly Seat[] = tableSeats(t)): ReturnType<typeof ringInRoom> {
  const f = tableFootprint(t);
  const b = footprintBounds(f);
  return ringInRoom(seatRing({ widthMm: b.w, depthMm: b.h, round: f.kind === "circle" }, seats, chairLookOf(t)), t.position, t.rotation ?? 0, !!t.mirrored);
}

/** A block of tables (a design group) as the one table it is: its frame and its members' shapes
 *  where they stand, for the chairs round the lot (lib/design-document/block.ts). Every surface that
 *  draws a block's ring reads it here — the studio canvas, the printed map, the table detail — so
 *  none of them can seat the block differently. */
export function tableBlock(tables: readonly DesignTable[]): BlockFrame | null {
  return blockFrame(
    tables.map((t) => ({ id: t.id, footprint: tableFootprint(t), position: t.position, rotation: t.rotation || 0, mirrored: t.mirrored, blockedSides: tableBlockedSides(t) })),
  );
}

/** A block's ONE cloth (EVE-131, lib/design-document/block.ts blockCloth) where it is drawn: the
 *  outline its tables make together, its middle in the room and the block's turn — drawn under
 *  `translate(centre) rotate(rotation)`, never mirrored. `cover` is the first member's: the shade and
 *  contour every member shares. Null — a cloth per table, as before — for a lone table, a member
 *  bare or in another cloth, or tables that make no one outline. The studio canvas, its focus mode,
 *  the printed map, a composite's drawing and the 3D room all read it here, so none of them can drape
 *  a block differently. */
export interface BlockClothView {
  cover: Placement;
  footprint: Footprint;
  centre: Point;
  rotation: number;
}

export function blockClothOf(members: readonly DesignTable[], coverOf: (tableId: string) => Placement | undefined, block: BlockFrame | null = tableBlock(members)): BlockClothView | null {
  if (members.length < 2 || !block) return null;
  const covers = members.map((m) => coverOf(m.id));
  const one = blockCloth(block, covers);
  if (!one || !covers[0]) return null;
  return { cover: covers[0], footprint: one.footprint, centre: blockPointInRoom(block, one.at), rotation: block.rotation };
}

/** Where a table's number is written, in plan millimetres: the shape's own label point
 *  (lib/studio/label-anchor.ts — its centre on a rectangle or a round, the middle of the band on an
 *  arc) carried through the same flip and turn the table is drawn with, so the number on paper sits
 *  where it sits on screen, whichever way the arc is facing. The studio canvas does the same thing
 *  inside the table's own <g> (TableNode); this is for a surface that writes the number outside it. */
export function tableLabelPoint(table: DesignTable): Point {
  const a = labelAnchor(tableFootprint(table));
  const x = table.mirrored ? -a.x : a.x; // MIRROR_TRANSFORM is scale(-1 1), applied before the turn
  const rad = ((table.rotation ?? 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return { x: table.position.x + x * cos - a.y * sin, y: table.position.y + x * sin + a.y * cos };
}

/** …and where a numbered banquette's is: the same, for a placement (a crescent's band, not the air inside
 *  it; a straight strip's middle). */
export function placementLabelPoint(p: Placement): Point {
  const a = labelAnchor(placementFootprint(p));
  const x = p.mirrored ? -a.x : a.x;
  const rad = ((p.rotation || 0) * Math.PI) / 180;
  return { x: p.position.x + x * Math.cos(rad) - a.y * Math.sin(rad), y: p.position.y + x * Math.sin(rad) + a.y * Math.cos(rad) };
}

/** Where a BLOCK's one number is written, in plan millimetres: the visual centre of the one outline
 *  its tables make together (lib/design-document/block.ts blockLabelPoint — mid-run on top of a ח of
 *  three, on a table rather than on the kiss of two rounds), carried by the block's turn. The box
 *  centre it used to be is in the air between the legs of every odd-shaped block. */
export function blockLabelRoom(block: BlockFrame): Point {
  const a = blockLabelPoint(block);
  const rad = (block.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return { x: block.centre.x + a.x * cos - a.y * sin, y: block.centre.y + a.x * sin + a.y * cos };
}

/** A table's own extent in its frame, for laying items out on it (lib/design-document/dressing.ts). */
export function tableBox(table: DesignTable): TableBox {
  const f = tableFootprint(table);
  const b = footprintBounds(f);
  const round = f.kind === "circle" || f.kind === "ellipse";
  // The line its items are laid along (lib/studio/spine.ts) — only a SHAPED table needs one; a
  // rectangle's or a round's is its axis, which the layout already assumes.
  return { widthMm: b.w, depthMm: b.h, round, ...(f.kind === "custom" || f.kind === "multi" ? { spine: footprintSpine(f) } : {}) };
}

/** Whether a room point is on a table — tested against the outline the table is DRAWN with
 *  (tableFootprint: its stretched size, its catalog shape), in its own frame (turn and flip). The old
 *  test (lib/studio/geometry.ts pointInTable) read the stored width/depth, so a table stretched on
 *  the plan was hit at its catalog size and a centrepiece let go on its far end fell through to the
 *  floor — or onto the table beside it — and a shaped table was hit over its whole box. */
export function pointOnTable(t: DesignTable, p: Point): boolean {
  const f = tableFootprint(t);
  const local = toTableFrame(t, p);
  switch (f.kind) {
    case "circle":
      return local.x * local.x + local.y * local.y <= (f.diameterMm / 2) ** 2;
    case "ellipse":
      return f.widthMm > 0 && f.depthMm > 0 && (local.x / (f.widthMm / 2)) ** 2 + (local.y / (f.depthMm / 2)) ** 2 <= 1;
    case "rect":
      return Math.abs(local.x) <= f.widthMm / 2 && Math.abs(local.y) <= f.depthMm / 2;
    default:
      return footprintPolygons(f, { x: 0, y: 0 }).some((poly) => pointInPolygon(local, poly));
  }
}

/** The table under a room point, the last drawn winning (as the old tableAt did). */
export function tableUnder(tables: readonly DesignTable[], p: Point): DesignTable | undefined {
  for (let i = tables.length - 1; i >= 0; i--) if (pointOnTable(tables[i], p)) return tables[i];
  return undefined;
}

/** An item's box on a table — its footprint at its scale. */
export function chipBox(p: Placement): ChipBox {
  const b = footprintBounds(placementFootprint(p));
  const s = p.scale || 1;
  return { id: p.id, widthMm: b.w * s, depthMm: b.h * s };
}

/** Where each design item on a table stands: in the table's own frame (`local`), in the room (`at`),
 *  and which way it faces in the room — its own turn on top of the table's, so a table turned to the
 *  corner carries its candlesticks round with it. Every surface that draws a table's dressing (the
 *  studio canvas, the printed map) reads it here, so none of them can lay it out differently. */
export interface DressingSpot {
  p: Placement;
  /** Where it stands in the table's frame, and in the room. */
  local: Point;
  at: Point;
  /** Which way it faces in the room. */
  rotation: number;
  /** Its box in the TABLE's frame (turn included) — what keeps it on the table top when moved. */
  box: ChipBox;
  /** A runner: laid by its own rule, never by an arrange action. */
  runner: boolean;
  /** The shape to draw it with, when that is not its catalog footprint (a runner, trimmed). */
  footprint?: Footprint;
  /** A קאנט's contour on the plan (lib/catalog/border.ts): the strips along the bottom of its band, in
   *  the same frame as `footprint`, drawn after it in `trimColour`. */
  trim?: Footprint;
  trimColour?: string;
  /** A קאנט: the outline it runs round and its sides (lib/design-document/block-kant.ts) — its own
   *  table's, or, on a block that makes one outline, the block's. What the room builds it from. */
  kant?: KantRun;
  /** A table garden (lib/catalog/table-bed.ts): its row's height (bedHeightMm) — the room builds it to
   *  this, at the placement's scale like any item, and what is set down in it stands among its heads. */
  bed?: { heightMm: number };
  /** An item set down IN a table garden (DECIDE 12, EVE-161): its middle is over a bed's outline — its
   *  own table's, the block's one bed, or a block-mate's own (a block laid as one spreads every
   *  member's items along all of it) — so in the room it stands among the bed's heads, not on the top
   *  (lib/scene/tables.ts IN_BED_SHARE). `id` is the bed placement; `heightMm` the bed's height as
   *  built, its placement's scale included. Derived every draw: a bed removed, shrunk or moved away
   *  leaves the item on the top again. Never a flower runner (it lies along the top, like a cloth
   *  runner). Absent under `eachBed`, whose readers map spots back to placements and stand nothing. */
  inBed?: { id: string; heightMm: number };
  /** One COPY of a spread (Placement.spread, EVE-210): its index among the `of` its placement lays.
   *  Every copy carries the same placement — selecting one selects the spread. Whatever hands spots
   *  back into placements takes each placement ONCE (`onePerPlacement`) or goes by `spotKey`.
   *  `turn`: its own seeded turn, on top of the placement's — what a copy keeps when it is freed. */
  copy?: { index: number; of: number; turn: number; tight?: true };
}

/** A spot's key among a table's spots: its placement's id, a copy's `<id>#<index>` (scatter.ts copyKey)
 *  — what React keys it by and what a drag hands back (the reducer frees the spread on such a key). */
export const spotKey = (sp: Pick<DressingSpot, "p" | "copy">): string => (sp.copy ? copyKey(sp.p.id, sp.copy.index) : sp.p.id);

/** The spots with each placement once — a spread by its first copy — for every reader that turns
 *  spots back into placements (carrying a design, saving a table set, freezing positions). */
export function onePerPlacement<T extends Pick<DressingSpot, "copy">>(spots: readonly T[]): T[] {
  return spots.filter((sp) => !sp.copy || sp.copy.index === 0);
}

/** The order every plan draws a table's spots in, and the spots of several tables together (a block,
 *  a whole map): what lies on the top first — the קאנט, then runners, then the garden beds — and
 *  what stands on it last, so a centrepiece set down in a bed is drawn OVER the bed (EVE-161). A
 *  block's one bed is drawn by its first member; drawn table by table, a later member's runner would
 *  lie over it and an item drawn before it would lie under it. Stable within a rank. */
export function spotRank(spot: Pick<DressingSpot, "runner" | "kant" | "bed">): number {
  return spot.kant ? 0 : spot.bed ? 2 : spot.runner ? 1 : 3;
}
export function paintOrder<T>(spots: readonly T[], spotOf: (x: T) => Pick<DressingSpot, "runner" | "kant" | "bed"> = (x) => x as unknown as DressingSpot): T[] {
  return spots
    .map((x, i) => ({ x, i, r: spotRank(spotOf(x)) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((e) => e.x);
}

/** The BLOCK a table's dressing is laid out in — every table of its group, and what stands on each. */
export interface DressBlock {
  members: readonly DesignTable[];
  chipsOf: (tableId: string) => readonly Placement[];
}

/** The block `t` belongs to among `tables`, for dressingSpots — undefined for a lone table. */
export function dressBlockOf(tables: readonly DesignTable[], t: DesignTable, chipsOf: (tableId: string) => readonly Placement[]): DressBlock | undefined {
  if (!t.groupId) return undefined;
  const members = tables.filter((x) => x.groupId === t.groupId);
  return members.length > 1 ? { members, chipsOf } : undefined;
}

// A block laid out automatically is laid out as ONE table: its items in a run along the whole head
// table (its spine, lib/design-document/block.ts), not each half's in a run along that half — three
// candlesticks dropped on one half of a 4.8m head table crowded that half and left the other bare.
// Each item still belongs to the table it was put on (what it is packed, quoted and dragged as);
// only where it is DRAWN comes from the block. Kept per block, since every table of it asks.
//
// A SPREAD on a block (EVE-210) is laid over the whole block whether or not its items have been
// arranged by hand (review #197: one candlestick dragged on a three-table head table sent all 24 tea
// lights onto the first table): an arranged block's single items stand where they were put, and the
// spread keeps clear of them there.
interface BlockLayout {
  /** Whether any member is arranged by hand: then `at` is empty, and each item keeps its own place. */
  arranged: boolean;
  /** Each single item's place in the room, when the block is laid out automatically. */
  at: Map<string, Point>;
  /** Each spread's copies (EVE-210), in the room, laid over the WHOLE block's top. */
  copies: Map<string, CopySpot[]>;
}
/** The block's frame, and its single items as laid out automatically — never held: the item a drag
 *  holds is drawn where the pointer takes it. */
interface BlockSingles {
  blk: BlockFrame;
  box: TableBox;
  frame: { position: Point; rotation: number; mirrored: boolean };
  /** Each single item's middle in the BLOCK's frame, laid out automatically (empty when arranged). */
  local: Map<string, Point>;
  at: Map<string, Point>;
}
const blockSinglesCache = new Map<string, Kept<BlockSingles | null>>();
const blockCopiesCache = new Map<string, Kept<Map<string, CopySpot[]>>>();
function blockLayout(block: DressBlock): BlockLayout | null {
  const arranged = block.members.some((m) => m.arranged);
  const chipsOf = (m: DesignTable) => block.chipsOf(m.id).filter((p) => !isRunnerChip(p));
  const all = block.members.flatMap(chipsOf);
  const items = all.filter((p) => !spreadOfChip(p));
  const spreads = all.filter((p) => !!spreadOfChip(p));
  const groupId = block.members[0]?.groupId ?? block.members.map((m) => m.id).join();
  const members = JSON.stringify([
    catalogVersion,
    block.members.map((m) => [m.id, m.position.x, m.position.y, m.rotation ?? 0, m.mirrored ? 1 : 0, m.variantId, m.sizeMm?.widthMm, m.sizeMm?.depthMm, m.widthMm, m.depthMm, m.diameterMm]),
  ]);
  const things = JSON.stringify(items.map((p) => [p.id, p.variantId, p.scale, p.sizeMm?.widthMm, p.sizeMm?.depthMm]));
  const singlesKey = members + things + (arranged ? "|arranged" : "");
  const singles = kept(blockSinglesCache, groupId, singlesKey, singlesKey, (): BlockSingles | null => {
    const blk = tableBlock(block.members);
    // Tables that make no ONE outline (two rounds that only kiss, a hollow square, tables apart) are
    // laid out each on its own: run as one, a centrepiece stood on the point where two rims touch.
    if (!blk || !blockOutline(blk)) return null;
    const box: TableBox = blockTableBox(blk);
    const frame = { position: blk.centre, rotation: blk.rotation, mirrored: false };
    const local = new Map<string, Point>();
    const at = new Map<string, Point>();
    if (!arranged)
      for (const [id, p] of autoLayout(box, items.map(chipBox))) {
        local.set(id, p);
        at.set(id, fromTableFrame(frame, p));
      }
    return { blk, box, frame, local, at };
  });
  if (!singles) return null;
  if (!spreads.length) return { arranged, at: singles.at, copies: new Map() };
  // The spread's key. `shape`: the block, what is on it and how it seats — everything but WHERE the
  // items stand (laid by hand or not, on which member, at which point), which is all a drag changes;
  // a held spread is still the answer for the same shape.
  const shape = JSON.stringify([members, things, spreads.map(spreadKeyOf), block.members.map((m) => [m.seats ?? 0, m.blockedSides, m.chairVariantId, m.setting?.pieces])]);
  const key = shape + JSON.stringify([block.members.map((m) => (m.arranged ? 1 : 0)), items.map((p) => [p.tableId, ...(arranged ? [p.position?.x, p.position?.y] : [])])]);
  const copies = kept(blockCopiesCache, groupId, key, shape, () => {
    const { blk, box, frame } = singles;
    // Each single item's middle in the block's frame, as it is drawn: laid out automatically, or, by
    // hand, where each was put on its own member.
    const local = new Map(singles.local);
    if (arranged)
      for (const m of block.members) {
        const own = chipsOf(m).filter((p) => !spreadOfChip(p));
        const placed = dressingLayout(m.arranged, tableBox(m), own.map((p) => ({ ...chipBox(p), position: p.position })));
        for (const p of own) local.set(p.id, toTableFrame(frame, fromTableFrame(m, placed.get(p.id) ?? { x: 0, y: 0 })));
      }
    const top: SpreadTop = {
      outlines: footprintOutlines(blockOutline(blk)!).map((o) => flatOutline(o)),
      box,
      seats: blockSeats(blk, block.members.reduce((n, m) => n + (m.seats ?? 0), 0), chairLookOf(block.members[0])),
      reachMm: settingReach(block.members),
      pieces: settingPieces(block.members),
    };
    // What stands on the top — never a קאנט or a garden bed, which lie round it or along it.
    const obstacles = items.filter(standsOnTop).map((p) => obstacleOf(p, local.get(p.id) ?? { x: 0, y: 0 }));
    const out = new Map<string, CopySpot[]>();
    for (const [id, list] of layCopies(top, spreads, obstacles)) out.set(id, list.map((c) => ({ ...c, at: fromTableFrame(frame, c.at) })));
    return out;
  });
  return { arranged, at: singles.at, copies };
}

// ── Kept per table (review #197) ──────────────────────────────────────────────────────────────────
//
// A spread is laid by a seeded search, and the plan asks for it on every render. It is kept ONE
// answer per table (or block): a new answer replaces the table's old one, and past CACHE_LIMIT
// tables the one asked longest ago goes — never the whole cache at once, which made every table on
// a large plan lay itself again in the same frame.
//
// While a gesture is live on the plan (`holdSpreadsWhile`: the studio hands in its gesture flag, set
// by a drag's frames and dropped by whatever ends it), a spread whose table and items are the same but
// for WHERE the items stand is HELD as it was: a centrepiece dragged across a scattered table no longer
// re-lays the scatter every frame (16–44 ms each, and the copies jumping under the pointer).
//
// A held answer is a picture of the past, so (the review's re-check of #197) it is served ONLY to the
// studio's own plan and bar, read inside `spotsHeldWhileLive` — never to the room, a sheet or a
// gesture's own reading, which get the spread as it is now and leave the held answer in place — and it
// is never kept anywhere past the drag: `canvasSpots` stores no answer a held spread went into, and once the gesture has
// ended `releaseSpreads` moves the EPOCH on, which the canvas reads (useSyncExternalStore) and keys
// its memos on — so the release draws the spread laid afresh, though the release itself changed no
// part of the document (endDrag hands back the same history).

interface Kept<T> {
  key: string;
  /** The key without where the other items stand: what a held spread is still the answer for. */
  loose: string;
  value: T;
}
const CACHE_LIMIT = 400;
let spreadsHeld: () => boolean = () => false;
/** Whether the read under way is the canvas's own drawing (spotsHeldWhileLive). */
let heldScope = false;
/** How many held answers have been served — a reader that keeps answers keeps none a held one went into. */
let heldServed = 0;
/** Whether a held answer has been drawn since the last release. */
let releasePending = false;
let epoch = 0;
const epochListeners = new Set<() => void>();
/** Whether every spread is held where it is: the studio's gesture flag, read at each lay. */
export function holdSpreadsWhile(live: () => boolean): void {
  spreadsHeld = live;
}
/** Hold every spread (true) or let it lay itself afresh (false) — the checks' way in. */
export function holdSpreads(on: boolean): void {
  holdSpreadsWhile(() => on);
}
/** Run the studio's own reading of where things stand (its plan, its bar): the only reads a HELD spread is served to. */
export function spotsHeldWhileLive<T>(read: () => T): T {
  const was = heldScope;
  heldScope = true;
  try {
    return read();
  } finally {
    heldScope = was;
  }
}
/** Once the gesture is over, if a held spread was drawn: the epoch moves on and the canvas is told, so
 *  it draws again with every spread laid as it now is. True when it did. */
export function releaseSpreads(): boolean {
  if (!releasePending || spreadsHeld()) return false;
  releasePending = false;
  epoch++;
  for (const l of epochListeners) l();
  return true;
}
/** The spreads' epoch (useSyncExternalStore's snapshot): it moves on at every release of a held spread. */
export const spreadEpoch = (): number => epoch;
export function subscribeSpreadEpoch(listener: () => void): () => void {
  epochListeners.add(listener);
  return () => epochListeners.delete(listener);
}
/** Forget every spread laid — the checks' way to lay one afresh. */
export function forgetSpreads(): void {
  tableCopiesCache.clear();
  blockCopiesCache.clear();
  blockSinglesCache.clear();
}
function kept<T>(cache: Map<string, Kept<T>>, id: string, key: string, loose: string, make: () => T): T {
  const hit = cache.get(id);
  const stale = !!hit && hit.key !== key && hit.loose === loose && spreadsHeld();
  // Mid-gesture, a read that is not the studio's own (the room, a sheet) lays the spread as it is —
  // and leaves the held answer where it is, or the plan would take up that lay on its next frame.
  if (stale && !heldScope) return make();
  const held = stale && heldScope;
  if (hit && (hit.key === key || held)) {
    if (held) {
      heldServed++;
      releasePending = true;
    }
    // The most recently asked last: what goes first past the limit is what no plan has drawn lately.
    cache.delete(id);
    cache.set(id, hit);
    return hit.value;
  }
  const value = make();
  cache.delete(id);
  cache.set(id, { key, loose, value });
  if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value as string);
  return value;
}

// ── Many of one thing on a table (EVE-210, lib/design-document/scatter.ts) ─────────────────────────

/** A placement's spread as the drawing trusts it — only on an item set out on a table. */
const spreadOfChip = (p: Placement) => (p.layer === "table" && p.spread ? cleanSpread(p.spread) : undefined);
const spreadKeyOf = (p: Placement) => [p.id, p.tableId, p.variantId, p.scale, p.sizeMm?.widthMm, p.sizeMm?.depthMm, p.quantity, p.spread];

/** How far the place settings of these tables reach in from the edge: the deepest piece's far side,
 *  when they wear a setting (EVE-132); the room's illustrated one when they seat anyone and wear
 *  none; nothing when nobody sits there. */
function settingReach(tables: readonly DesignTable[]): number {
  const worn = tables.find((t) => t.setting?.pieces.length)?.setting;
  if (worn) {
    let deepest = 0;
    for (const piece of worn.pieces) {
      const d = resolve(piece.variantId)?.product.dimensions;
      const r = d ? Math.max(d.widthMm || 0, d.depthMm || 0) / 2 : 60;
      deepest = Math.max(deepest, piece.y + (r || 60));
    }
    return Math.round(deepest + 20);
  }
  return tables.some((t) => (t.seats ?? 0) > 0) ? DEFAULT_REACH_MM : 0;
}

/** The pieces of the setting these tables wear, each where it stands in its place's frame and how far
 *  it reaches — what a spread with an AREA keeps clear of in place of the whole place (EVE-210). */
function settingPieces(tables: readonly DesignTable[]): SpreadTop["pieces"] {
  const worn = tables.find((t) => t.setting?.pieces.length)?.setting;
  if (!worn) return undefined;
  return worn.pieces.map((piece) => {
    const d = resolve(piece.variantId)?.product.dimensions;
    const r = d ? Math.max(d.widthMm || 0, d.depthMm || 0) / 2 : 60;
    return { x: piece.x, y: piece.y, r: r || 60 };
  });
}

/** A spread's AREA as the plan draws it (EVE-210): the top it is laid over — its block's when it is
 *  laid over a block — drawn in by its edge (held to that top's limit, as the layout holds it), and the
 *  frame that puts it in the room. `edgeMm` previews an edge typed and not yet applied. Null for a
 *  spread with no area. */
export interface SpreadArea {
  outlines: BuiltOutline[];
  frame: { position: Point; rotation: number; mirrored: boolean };
  edgeMm: number;
}
export function spreadAreaOf(table: DesignTable, p: Placement, block?: DressBlock, edgeMm?: number): SpreadArea | null {
  // A preview ("פיזור" open, an edge typed) is drawn for any item standing on a table, spread or not yet.
  const spread = spreadOfChip(p);
  const asked = edgeMm ?? spread?.edgeMm;
  if (asked === undefined || p.layer !== "table" || !p.tableId) return null;
  const blk = block && block.members.length > 1 && blockLayout(block) ? tableBlock(block.members) : null;
  const footprint = blk ? blockOutline(blk) : tableFootprint(table);
  if (!footprint) return null;
  const built = footprintOutlines(footprint);
  const e = edgeOn({ edgeMm: asked }, topEdgeLimit(built.map((o) => flatOutline(o)), blk ? blockTableBox(blk) : tableBox(table))) ?? 0;
  const outlines = built.flatMap((o) => evenInset(o, e) ?? []);
  const frame = blk ? { position: blk.centre, rotation: blk.rotation, mirrored: false } : { position: table.position, rotation: table.rotation ?? 0, mirrored: !!table.mirrored };
  return outlines.length ? { outlines, frame, edgeMm: e } : null;
}

/** The deepest edge a spread on this table may be typed at, cm — its block's top when it is laid over
 *  one, read from the top's own outline (topEdgeLimit: an arm of an L keeps its area too). */
export function spreadEdgeMaxCm(table: DesignTable, block?: DressBlock): number {
  const blk = block && block.members.length > 1 && blockLayout(block) ? tableBlock(block.members) : null;
  const footprint = blk ? blockOutline(blk) : tableFootprint(table);
  const box = blk ? blockTableBox(blk) : tableBox(table);
  return topEdgeLimit(footprint ? footprintOutlines(footprint).map((o) => flatOutline(o)) : [], box) / 10;
}

/** Something already on the top, as a spread keeps clear of it: its middle and its footprint's reach. */
function obstacleOf(p: Placement, at: Point): SpreadObstacle {
  const b = chipBox(p);
  return { at, r: Math.max(b.widthMm, b.depthMm) / 2 };
}

/** Every spread of one top, in document order, each kept off what the ones before it laid. */
function layCopies(top: SpreadTop, spreads: readonly Placement[], obstacles: readonly SpreadObstacle[]): Map<string, CopySpot[]> {
  const out = new Map<string, CopySpot[]>();
  const kept = [...obstacles];
  for (const p of spreads) {
    const spread = spreadOfChip(p);
    if (!spread) continue;
    const box = chipBox(p);
    const list = spreadSpots(top, box, p.quantity, spread, spreadSeed(p.tableId ?? "", p.id, spread.shuffle), kept);
    out.set(p.id, list);
    for (const c of list) kept.push({ at: c.at, r: Math.max(box.widthMm, box.depthMm) / 2 });
  }
  return out;
}

/** A lone table's top as a spread reads it, in the table's own frame. */
function tableSpreadTop(t: DesignTable): SpreadTop {
  const f = tableFootprint(t);
  return {
    outlines: footprintOutlines(f).map((o) => flatOutline(o)),
    box: tableBox(t),
    seats: tableSeats(t).map((s) => ({ x: s.x, y: s.y, facingDeg: s.facingDeg })),
    reachMm: settingReach([t]),
    pieces: settingPieces([t]),
  };
}

/** The copies of every spread on one table laid over its OWN top, kept ONE answer per table (`kept`)
 *  by everything they are laid from — the plan asks on every render. */
const tableCopiesCache = new Map<string, Kept<Map<string, CopySpot[]>>>();
function tableCopies(t: DesignTable, spreads: readonly Placement[], obstacles: readonly SpreadObstacle[]): Map<string, CopySpot[]> {
  // Loose: all but where the other items stand (and whether that is by hand) — what a drag changes.
  const { position: _p, rotation: _r, mirrored: _m, number: _n, arranged, ...shape } = t;
  void _p; void _r; void _m; void _n;
  const loose = JSON.stringify([catalogVersion, shape, spreads.map(spreadKeyOf), obstacles.length]);
  const key = loose + JSON.stringify([arranged ? 1 : 0, obstacles]);
  return kept(tableCopiesCache, t.id, key, loose, () => layCopies(tableSpreadTop(t), spreads, obstacles));
}
// A block of tables all dressed with the SAME garden bed wears ONE bed along its spine and arms
// (EVE-67, D4), drawn by its first member and left out of the rest. Kept per block by its shape and
// the bed's row, since every table of it asks.
interface BlockBed {
  footprint: Footprint;
  centre: Point;
  rotation: number;
}
const blockBedCache = new Map<string, BlockBed | null>();
function blockBed(block: DressBlock, spec: NonNullable<ReturnType<typeof bedOf>>, variantId: string): BlockBed | null {
  const key = JSON.stringify([
    catalogVersion,
    variantId,
    spec.widthMm ?? 0,
    block.members.map((m) => [m.id, m.position.x, m.position.y, m.rotation ?? 0, m.mirrored ? 1 : 0, m.variantId, m.sizeMm?.widthMm, m.sizeMm?.depthMm, m.widthMm, m.depthMm, m.diameterMm]),
  ]);
  if (blockBedCache.has(key)) return blockBedCache.get(key) ?? null;
  const blk = tableBlock(block.members);
  let out: BlockBed | null = null;
  // Tables that make no ONE outline are dressed each on its own, as a block's items are (blockLayout).
  if (blk && blockOutline(blk)) {
    const skeleton = blockSkeleton(blk);
    const across = blockBedAcross(block.members.map((m) => { const b = tableBox(m); return Math.min(b.widthMm, b.depthMm); }), spec);
    out = { footprint: bedAlongRuns([skeleton.spine, ...skeleton.arms], across), centre: blk.centre, rotation: blk.rotation };
  }
  if (blockBedCache.size > 200) blockBedCache.clear();
  blockBedCache.set(key, out);
  return out;
}

/** A table garden's length on its table (lib/catalog/table-bed.ts) — what a bed priced by the metre
 *  bills; undefined for anything that is not a bed. */
export function bedRunMm(table: DesignTable, appearance: Parameters<typeof bedOf>[0]): number | undefined {
  const spec = bedOf(appearance);
  if (!spec) return undefined;
  const box = tableBox(table);
  const f = tableFootprint(table);
  return bedLengthMm(bedFootprint({ widthMm: box.widthMm, depthMm: box.depthMm, round: f.kind === "circle" || f.kind === "ellipse" }, spec));
}

/** A table's sides as a קאנט reads them (lib/catalog/kant.ts) — its own drawn outline. */
export function kantTableOfTable(table: DesignTable): KantTable {
  const f = tableFootprint(table);
  return kantTableOf(f as { kind: string }, footprintOutlines(f)[0]?.outline);
}

/** How the browser reads a קאנט and its table (lib/design-document/block-kant.ts): the catalog's. One
 *  object, so the per-document memo of `kantRuns` holds. */
export const KANT_LOOK: KantLook = {
  footprintOf: tableFootprint,
  tableKant: kantTableOfTable,
  isKant: (p) => !p.stage && resolve(p.variantId)?.product.category === KANT_CATEGORY,
};

/** Where a קאנט of the document runs (lib/design-document/block-kant.ts): round its block's outline,
 *  or its own table — what the side picker, the panel and the quote read. Undefined for anything that
 *  is no קאנט on a table. */
export function kantRunIn(doc: Pick<DesignDocumentContent, "tables" | "placements">, p: Placement): KantRun | undefined {
  return kantRuns(doc, KANT_LOOK).get(p.id);
}

/** An ARRANGEMENT laid in the runner form (lib/catalog/flower-draw.ts — a strip of greens and flowers
 *  down the table, picked or read from its long box): not `isRunner` (a cloth's test), but it lies along
 *  the top like one, its fall measured from the top, so it is never lifted into a bed (EVE-161 review). */
function flowerRunner(p: Placement): boolean {
  const product = resolve(p.variantId)?.product;
  return !!product && SYMBOL_BY_CATEGORY[product.category] === "flowers" && flowerDrawSpecOf(product, placementFootprint(p)).form === "runner";
}

const isRunnerChip = (p: Placement) => {
  const product = resolve(p.variantId)?.product;
  return !!product && !p.stage && isRunner(product);
};
/** An item that STANDS on the top — not a runner, a קאנט or a garden bed, which lie on it or round it. */
const standsOnTop = (p: Placement) => {
  const product = resolve(p.variantId)?.product;
  if (!product || p.stage) return true;
  return !isRunner(product) && product.category !== KANT_CATEGORY && !bedOf(product.appearance);
};

export function dressingSpots(
  table: DesignTable,
  chips: readonly Placement[],
  /** The block it stands in (dressBlockOf): laid out by hand, every table keeps its own places; laid
   *  out automatically, the block is one table and its items run along all of it. */
  block?: DressBlock,
  /** Every table's bed is ITS OWN, at its own table (EVE-67, D4), and so is every table's קאנט (its
   *  own sides, EVE-160). What reads spots back into placements per table — carrying a dressing to
   *  another unit, freezing positions, marquee hit-tests — asks for it; the drawing wants the
   *  block's one bed and the block's one band. */
  eachBed?: boolean,
): DressingSpot[] {
  // A RUNNER (isRunner) is not one of the things set out on the table — it is what they are set on.
  // It lies down the middle along the table's long side, out of the layout the others share, and it
  // is drawn first, under them. Its length is trimmed to the table's plus the fall over each end: a
  // 3m runner on a 1.8m round hangs down both sides, it does not float 60cm past them.
  const box = tableBox(table);
  const runnerOf = (p: Placement) => {
    const product = resolve(p.variantId)?.product;
    return product && !p.stage && isRunner(product) ? product : undefined;
  };
  // A קאנט (lib/catalog/kant.ts) is not set out on the table either: it runs round its edge, a band
  // over the cloth's hem along the sides it is on — laid by its own rule, like a runner.
  const kantOf = (p: Placement) => resolve(p.variantId)?.product.category === KANT_CATEGORY && !p.stage;
  const kants = chips.filter(kantOf);
  // A TABLE GARDEN (lib/catalog/table-bed.ts) takes the table's own shape, smaller, every draw.
  const bedSpecOf = (p: Placement) => (p.stage ? null : bedOf(resolve(p.variantId)?.product.appearance));
  const beds = chips.filter((p) => !kantOf(p) && !!bedSpecOf(p));
  const runners = chips.filter((p) => runnerOf(p) && !kantOf(p) && !bedSpecOf(p));
  const laidOut = chips.filter((p) => !runnerOf(p) && !kantOf(p) && !bedSpecOf(p));
  // Many of one thing (EVE-210): a spread is laid by its own rule, AFTER the single items, and kept
  // clear of them — never one of the items the automatic layout or the stored places put.
  const items = laidOut.filter((p) => !spreadOfChip(p));
  const spreads = laidOut.filter((p) => !!spreadOfChip(p));
  // A block that makes one outline: laid out automatically, its single items run along all of it
  // (`asOne`); its spreads are laid over all of it either way (`blockWide`, review #197).
  const blockWide = block && block.members.length > 1 ? blockLayout(block) : null;
  const asOne = blockWide && !blockWide.arranged ? blockWide : null;
  const layout = dressingLayout(table.arranged, box, items.map((p) => ({ ...chipBox(p), position: p.position })));
  const ownCopies = spreads.length && !blockWide ? tableCopies(table, spreads, items.map((p) => obstacleOf(p, layout.get(p.id) ?? { x: 0, y: 0 }))) : null;
  const laid = runners.map((p) => {
    const b = footprintBounds(placementFootprint(p));
    const ownAlongX = b.w >= b.h;
    const tableAlongX = box.widthMm >= box.depthMm;
    // Turned a quarter when its long side and the table's disagree — unless the designer turned it.
    const turn = !p.rotation && ownAlongX !== tableAlongX ? 90 : 0;
    const reach = Math.max(box.widthMm, box.depthMm) + CLOTH_DROP_MM * 2;
    const length = Math.min(Math.max(b.w, b.h), reach);
    const width = Math.min(b.w, b.h);
    const local = table.arranged && p.position ? p.position : { x: 0, y: 0 };
    const acrossX = ownAlongX !== (turn !== 0); // its long side runs along the table's x
    return {
      p,
      local,
      at: fromTableFrame(table, local),
      rotation: (table.rotation ?? 0) + (p.rotation ?? 0) + turn,
      box: { id: p.id, widthMm: acrossX ? length : width, depthMm: acrossX ? width : length },
      runner: true,
      footprint: (ownAlongX ? { kind: "rect", widthMm: length, depthMm: width } : { kind: "rect", widthMm: width, depthMm: length }) as Footprint,
    };
  });
  // …and on a block that makes one outline, the block's ONE band (EVE-160, block-kant.ts): drawn by the
  // first קאנט of its row on the block, round the outline, and by none of the others.
  const onBlock = kants.length > 0 && !eachBed && block && block.members.length > 1 ? blockKantRuns(block.members, block.chipsOf, KANT_LOOK) : null;
  const edged = kants.flatMap((p): DressingSpot[] => {
    const run = onBlock?.get(p.id) ?? loneKantRun(table, p, KANT_LOOK);
    if (!run.shown) return [];
    const contour = borderOf(p, resolve(p.variantId)?.product);
    const trim = contour ? kantBorderStrips(run.table, run.sides, CLOTH_DROP_MM, { ...contour, widthMm: Math.min(contour.widthMm, KANT_PLAN_BAND_MM) }) : [];
    const own = !run.block;
    return [
      {
        p,
        local: own ? { x: 0, y: 0 } : toTableFrame(table, run.centre),
        at: run.centre,
        rotation: run.rotation,
        box: own ? { id: p.id, widthMm: box.widthMm, depthMm: box.depthMm } : { id: p.id, widthMm: run.block!.widthMm, depthMm: run.block!.depthMm },
        runner: true,
        footprint: { kind: "multi", parts: kantStrips(run.table, run.sides, CLOTH_DROP_MM - KANT_PLAN_BAND_MM, CLOTH_DROP_MM).map((outline) => ({ outline })) } as Footprint,
        ...(contour && trim.length ? { trim: { kind: "multi", parts: trim.map((outline) => ({ outline })) } as Footprint, trimColour: contour.colour } : {}),
        kant: run,
      },
    ];
  });
  const tf = beds.length ? tableFootprint(table) : null;
  // …but a block whose every member wears the same bed has ONE, along the block (blockBed): the first
  // member draws it, the others none. A block with a different bed, or none, on a member keeps each its own.
  const hasBed = (m: DesignTable, variantId: string) => block!.chipsOf(m.id).some((c) => c.variantId === variantId && !kantOf(c) && !!bedSpecOf(c));
  const asBlockBed = (p: Placement) => (!eachBed && block && block.members.length > 1 && block.members.every((m) => hasBed(m, p.variantId)) ? blockBed(block, bedSpecOf(p)!, p.variantId) : null);
  const seenBlockBed = new Set<string>();
  // Where each bed lies in the room, for what is set down IN it (EVE-161): on a block that wears one
  // bed, the block's bed — on every member, the ones that do not draw it too, so an item on the second
  // table stands in the bed the first one draws; else the table's own — and, on a block, every other
  // member's own bed as well (below): laid as one, the block spreads every member's items along all
  // of it, so an item of this table can land in a block-mate's bed. Each at its height AS BUILT: the
  // row's (bedHeightMm), times the placement's scale, which the plan and the room both draw it at.
  const bedLies: { id: string; heightMm: number; polys: Poly[] }[] = [];
  const ownBedOf = (t: DesignTable, p: Placement) => {
    const tb = tableBox(t);
    const tfp = tableFootprint(t);
    return bedFootprint({ widthMm: tb.widthMm, depthMm: tb.depthMm, round: tfp.kind === "circle" || tfp.kind === "ellipse" }, bedSpecOf(p)!);
  };
  const lieOf = (p: Placement, f: Footprint, at: Point, rotation: number) => {
    const k = p.scale || 1;
    return { id: p.id, heightMm: bedHeightMm(resolve(p.variantId)?.product) * k, polys: footprintPolygons(f, at, rotation, false, k) };
  };
  const bedded = beds.flatMap((p) => {
    const heightMm = bedHeightMm(resolve(p.variantId)?.product);
    const one = asBlockBed(p);
    if (one) {
      // Lies where the first member draws it, at THAT placement's scale.
      const drawer = block!.chipsOf(block!.members[0].id).find((c) => c.variantId === p.variantId && !kantOf(c) && !!bedSpecOf(c)) ?? p;
      if (!eachBed) bedLies.push({ ...lieOf(drawer, one.footprint, one.centre, one.rotation), id: p.id });
      if (block!.members[0].id !== table.id || seenBlockBed.has(p.variantId)) return [];
      seenBlockBed.add(p.variantId);
      const b = footprintBounds(one.footprint);
      return [{ p, local: toTableFrame(table, one.centre), at: one.centre, rotation: one.rotation, box: { id: p.id, widthMm: b.w, depthMm: b.h }, runner: true, footprint: one.footprint, bed: { heightMm } } as DressingSpot];
    }
    const f = bedFootprint({ widthMm: box.widthMm, depthMm: box.depthMm, round: tf?.kind === "circle" || tf?.kind === "ellipse" }, bedSpecOf(p)!);
    const b = footprintBounds(f);
    if (!eachBed) bedLies.push(lieOf(p, f as Footprint, table.position, table.rotation ?? 0));
    return [{ p, local: { x: 0, y: 0 }, at: table.position, rotation: table.rotation ?? 0, box: { id: p.id, widthMm: b.w, depthMm: b.h }, runner: true, footprint: f as Footprint, bed: { heightMm } } as DressingSpot];
  });
  // …a block-mate's OWN bed (EVE-161 review): one the whole block does not wear, so this table does
  // not draw it, and an item of this table laid over it stands in it all the same.
  if (!eachBed && block && block.members.length > 1) {
    for (const m of block.members) {
      if (m.id === table.id) continue;
      for (const c of block.chipsOf(m.id)) {
        if (kantOf(c) || !bedSpecOf(c) || asBlockBed(c)) continue;
        bedLies.push(lieOf(c, ownBedOf(m, c) as Footprint, m.position, m.rotation ?? 0));
      }
    }
  }
  // Drawn in paintOrder: what lies on the top, then what stands on it (a bed over a runner, an item
  // over the bed).
  return [
    ...edged,
    ...laid,
    ...bedded,
    ...items.map((p): DressingSpot => {
      const room = asOne?.at.get(p.id);
      const local = room ? toTableFrame(table, room) : (layout.get(p.id) ?? { x: 0, y: 0 });
      const at = room ?? fromTableFrame(table, local);
      // In a bed when its MIDDLE is over the bed's outline — at least about half of it, then: an item
      // only touching the bed's edge stays on the top (EVE-161). A flower runner lies on the top
      // whatever it crosses, as a cloth runner does.
      const under = flowerRunner(p) ? undefined : bedLies.find((b) => insidePolys(at, b.polys));
      return { p, local, at, rotation: (table.rotation ?? 0) + (p.rotation ?? 0), box: chipBox(p), runner: false, ...(under ? { inBed: { id: under.id, heightMm: under.heightMm } } : {}) };
    }),
    // …and every copy of every spread: on a block that makes one outline, over the whole block (its
    // room points); else over this table's own top, in its frame.
    ...spreads.flatMap((p): DressingSpot[] => {
      const fromBlock = blockWide?.copies.get(p.id);
      const list = fromBlock ?? ownCopies?.get(p.id) ?? [];
      const box = chipBox(p);
      return list.map((c, index) => {
        const local = fromBlock ? toTableFrame(table, c.at) : c.at;
        const at = fromBlock ? c.at : fromTableFrame(table, c.at);
        const under = flowerRunner(p) ? undefined : bedLies.find((b) => insidePolys(at, b.polys));
        return {
          p,
          local,
          at,
          rotation: (table.rotation ?? 0) + (p.rotation ?? 0) + c.turn,
          box,
          runner: false,
          copy: { index, of: list.length, turn: c.turn, ...(c.tight ? { tight: true as const } : {}) },
          ...(under ? { inBed: { id: under.id, heightMm: under.heightMm } } : {}),
        };
      });
    }),
  ];
}

/** Where a table's items stand as the studio canvas draws them (app/(app)/studio/canvas-stage.tsx),
 *  remembered PER TABLE OBJECT: a drag writes the document every frame, a reducer copies only what
 *  changed, and an untouched table keeps its identity — so a frame re-lays only the table that
 *  changed. A table of a block reads through (its block keeps the layout, and a block-mate's change
 *  would be missed here). An answer a HELD spread went into is never remembered (the review's
 *  re-check of #197): kept, it outlived the drag and the plan drew the copies round where the
 *  centrepiece had been. Read it inside spotsHeldWhileLive. */
const canvasSpotsCache = new WeakMap<DesignTable, { version: number; chips: readonly Placement[]; spots: DressingSpot[] }>();
export function canvasSpots(t: DesignTable, chips: readonly Placement[], block?: DressBlock): DressingSpot[] {
  if (block) return dressingSpots(t, chips, block);
  const hit = canvasSpotsCache.get(t);
  if (hit && hit.version === catalogVersion && (hit.chips === chips || (hit.chips.length === chips.length && hit.chips.every((x, i) => x === chips[i])))) return hit.spots;
  const before = heldServed;
  const spots = dressingSpots(t, chips);
  if (heldServed === before) canvasSpotsCache.set(t, { version: catalogVersion, chips, spots });
  return spots;
}

/** A BLOCK's dressing as it is DRAWN (the studio's dressing overlay, canvas-stage.tsx): each member's
 *  spots laid once, then every member's קאנט, every runner, the beds, the items, in that order across
 *  the block (paintOrder) — drawn member by member, a later member's runner covered the block's one
 *  bed, which the first member draws (EVE-161 review). */
export function blockDressingSpots(members: readonly { table: DesignTable; chips: readonly Placement[] }[], block?: DressBlock): { spot: DressingSpot; table: DesignTable }[] {
  return paintOrder(
    members.flatMap((m) => dressingSpots(m.table, m.chips, block).map((spot) => ({ spot, table: m.table }))),
    (x) => x.spot,
  );
}

/** Every member's spots as a drag across a BLOCK reads them back into placements (canvas-stage's
 *  block dressing): each item where it is laid, and every bed and קאנט on its own table (`eachBed`),
 *  so what the drag does not move is handed back where it stood. Read as drawn, the block's one bed
 *  and one band stand at the block's middle, and a drag of anything else wrote that middle into the
 *  first member's קאנט (EVE-160 review). */
export function blockSpotsEach(members: readonly { table: DesignTable; chips: readonly Placement[] }[], block?: DressBlock): { sp: DressingSpot; tableId: string }[] {
  return members.flatMap((m) => dressingSpots(m.table, m.chips, block, true).map((sp) => ({ sp, tableId: m.table.id })));
}

/** The shape a placed item is drawn with — its catalog footprint, at the size it was stretched to
 *  when its row is resizable (Product.resize). Stretch items (a carpet) are drawn by their own node
 *  from `sizeMm` directly and never come through here. */
export function placementFootprint(placement: Placement): Footprint {
  // A stage is its own outline, whatever deck it was mostly built from (Placement.stage).
  if (placement.stage) return { kind: "custom", outline: placement.stage.outline };
  // A carpet laid to an outline — over a surface or a stage, or let go from one (Placement.outline,
  // lib/studio/cover.ts) — is that outline, stretched to its size.
  const carpet = carpetShape(placement);
  if (carpet) return carpetFootprint(carpet);
  // A block of chairs in rows takes the floor its rows do (lib/design-document/chair-rows.ts) — what
  // it is hit, selected, measured and kept clear by, while each chair is drawn at its own size.
  const block = chairBlockOf(placement);
  if (block) {
    const l = chairRowsLayout(block.spec, block.chair);
    return { kind: "rect", widthMm: l.widthMm, depthMm: l.depthMm };
  }
  const product = resolve(placement.variantId)?.product;
  if (!product) return { kind: "rect", widthMm: 600, depthMm: 600 };
  // A flight or a ramp standing on its own runs as far as the step it covers takes it, whether or
  // not its row stretches (lib/studio/climb-item.ts) — the run is not a choice, the rise is.
  if (placement.sizeMm && !product.resize && climbKindOf(product)) {
    const base = sizedFootprint(product);
    if (base.kind === "rect") return { kind: "rect", ...placement.sizeMm };
  }
  return sizedFootprint(product, placement.sizeMm);
}

/** The look a catalog row gives its footprint on the plan — what the appearance editor's עיצוב panel
 *  set — under the override a placed table may carry of its own (DesignTable.style, from the studio's
 *  inspector). One merge, key by key, so every surface that draws the row reads the same thing. The
 *  studio canvas, the drag image that leaves the rail and the printed map all used to draw a row's
 *  SHAPE through this file and then ignore its colour, which left the catalog's own preview the only
 *  place a fill chosen there could ever be seen. Absent on both = the caller's own default look, so
 *  a row that was never styled draws exactly as it always did. */
export function productStyle(product: Product | undefined, override?: ElementStyle): ElementStyle | undefined {
  const merged: ElementStyle = { ...product?.appearance?.style, ...override };
  for (const k of Object.keys(merged) as (keyof ElementStyle)[]) if (merged[k] === undefined) delete merged[k];
  return Object.keys(merged).length ? merged : undefined;
}

// ── Equal drawings, for memo ─────────────────────────────────────────────────────────────────────
//
// The studio canvas re-renders every node on every frame of a pan or a zoom (the canvas hands its
// layers the live zoom), and the drawings inside a node — a chair's curved back, a cloth's folds, a
// candelabrum, a texture's filter graph — are where the elements are. Their callers rebuild the
// footprint object each render, so React.memo's identity check never matches; these compare it by
// value instead, which is a few numbers for a primitive and one pass over the points for an outline.

const samePoints = (a: readonly Point[], b: readonly Point[]) =>
  a === b || (a.length === b.length && a.every((p, i) => p.x === b[i].x && p.y === b[i].y));
const sameCurves = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

export function sameFootprint(a: Footprint, b: Footprint): boolean {
  if (a === b) return true;
  switch (a.kind) {
    case "circle":
      return b.kind === "circle" && a.diameterMm === b.diameterMm;
    case "rect":
    case "ellipse":
      return b.kind === a.kind && a.widthMm === b.widthMm && a.depthMm === b.depthMm;
    case "custom":
      return b.kind === "custom" && samePoints(a.outline, b.outline) && sameCurves(a.edgeCurves, b.edgeCurves);
    case "multi":
      return (
        b.kind === "multi" &&
        a.parts.length === b.parts.length &&
        a.parts.every((p, i) => samePoints(p.outline, b.parts[i].outline) && sameCurves(p.edgeCurves, b.parts[i].edgeCurves))
      );
  }
}

/** React.memo's comparison for a drawing: every prop by identity, a `footprint` by value. */
export function sameDrawProps<P extends object>(a: P, b: P): boolean {
  const ka = Object.keys(a) as (keyof P)[];
  if (ka.length !== Object.keys(b).length) return false;
  for (const k of ka) {
    const x = a[k];
    const y = b[k];
    if (Object.is(x, y)) continue;
    if (k === "footprint" && x && y && sameFootprint(x as unknown as Footprint, y as unknown as Footprint)) continue;
    // A rug's curves (Placement.bows) and corners are a fresh four-number array on every read; its
    // shape (RugShape) a fresh object of the two.
    if ((k === "bows" || k === "corners") && Array.isArray(x) && Array.isArray(y) && x.length === y.length && x.every((v, i) => v === y[i])) continue;
    if (k === "shape" && x && y && sameRugShape(x as RugShape, y as RugShape)) continue;
    // A rug's or a cloth's contour (lib/catalog/border.ts) — a placement read back from the server
    // is a fresh object every time.
    if (k === "border" && sameBorder(x as Border | undefined, y as Border | undefined)) continue;
    // A chandelier's tiers and crystal (MapAppearance.chandelier): three small fields, by value. A
    // chair's and a lamp's construction (lib/catalog/plan-draw.ts) the same: a handful of fields.
    if ((k === "chandelier" || k === "chuppah" || k === "candles" || k === "fire" || k === "chair" || k === "lamp") && JSON.stringify(x ?? null) === JSON.stringify(y ?? null)) continue;
    return false;
  }
  return true;
}

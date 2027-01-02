// A dressed table as bodies: the top on its legs, the cloth falling to the floor, the ring of chairs
// round it (or round the BLOCK it is part of), and what stands on it — spec §3.2–§3.3.
//
// Nothing here measures anything of its own. The footprint is `tableFootprint` (stretched as the
// plan stretched it), the chairs are `seatsAround`/`blockSeats` in the table's or the block's frame,
// the dressing stands at `dressingSpots(…).at` laid by `dressBlockOf` — the exact functions the
// studio canvas and the printed map draw with, so the room in 3D is the plan lifted, never a cousin
// of it. What this file adds is the HEIGHT: a leg rule by shape (no row stores legs), the cloth's
// fall (DECIDE 2: always to the floor), a chair's style and size from the table's chair row, and the
// top face every item on the table stands on.
//
// `itemContextOf` is the one seam from a placement to an item builder's context (./items.ts). The
// floor and ceiling placements in ./build.ts go through it too, so a candlestick on a table and a
// candlestick on the floor resolve their colour, count, style and flowers by one rule — the canvas's
// `own` (canvas-stage.tsx:3924): the shade's swatch, else the row's fill, else the kind's tone.
//
// Pure: no DOM, no React rendering, no three, no prices. Self-checked: `npm run check:tables`.
import type { Point } from "@/lib/studio/hall";
import type { Product } from "@/lib/catalog/types";
import type { DesignDocumentContent, DesignTable, Placement } from "@/lib/design-document/types";
import { type BuiltOutline, type Footprint, flattenEdge, footprintBounds, footprintOutlines, resolveFootprint } from "@/lib/studio/footprint";
import { polygonCentroid } from "@/lib/studio/geometry";
import { seatsAround, type Seat } from "@/lib/studio/seating";
import { benchOf, coverOn, resolve, type Resolved } from "@/lib/studio/catalog-resolver";
import { blockSeats, type BlockFrame } from "@/lib/design-document/block";
import { groupSeats } from "@/lib/design-document/groups";
import { standaloneBench } from "@/lib/design-document/bench";
import { atPlacedHeight, atTableHeight, placedHeightMm, TABLE_DEFAULT_HEIGHT_MM, tableHeightMm } from "@/lib/design-document/placed-size";
import { climbRise } from "@/lib/studio/climb-item";
import { chairLookOf, chairOf } from "@/lib/catalog/chairs";
import { CLOTH_DROP_MM, chairStyleOf, drawStyleOf, symbolCount, symbolOf, type ChairStyle } from "@/lib/catalog/symbols";
import { flowerDrawSpecOf } from "@/lib/catalog/flower-spec";
import { vesselOf } from "@/lib/catalog/vessel";
import { borderOf, clothHem } from "@/lib/catalog/border";
import { clothBuildSizes, clothViewOf, type ClothLook, type ClothView } from "@/lib/catalog/cloth";
import { skirtFoot } from "./cloth";
import { chandelierDrawOf } from "@/lib/catalog/chandelier";
import { chuppahDrawOf } from "@/lib/catalog/chuppah";
import { ownBodyParts } from "./element-body";
import { baseProfileOf } from "@/lib/element/adapter";
import { copyKey } from "@/lib/design-document/scatter";
import { type BlockClothView, type DressingSpot, KANT_LOOK, blockClothOf, dressBlockOf, dressingSpots, placementFootprint, tableBlock, tableBlockedSides, tableFootprint } from "@/components/footprint-shape";
import { loneKantRun } from "@/lib/design-document/block-kant";
import { KANT_CATEGORY, KANT_OUT_MM, KANT_THICK_MM, kantDropOf, kantStrips } from "@/lib/catalog/kant";
import { DEFAULT_TONE } from "@/components/item-symbol";
import { placeSettings, SETTINGS_CELL_MM, SETTINGS_LOD_MM, type Keepout, type SettingSeat } from "./tableware";
import { settingInstances, type PieceLook } from "./setting-pieces";
import { framesInRoom, ringFrames, seatFrames, unitSetting, type SeatFrame } from "@/lib/design-document/place-setting";
import type { PlaceSetting } from "@/lib/design-document/types";
import { SceneCollector } from "./collect";
import { VESSEL_CONTACT_MIN_MM, casts, footprintBox } from "./contact";
import { applyTransform, roomTransform, seatTransform } from "./frame";
import { pointInPolygon } from "@/lib/venues/faces";
import { chairLookOfRow, chairRequest, itemBody, vesselBaseShare, vesselInsideOf, vesselRimShare, type ChairLook, type ItemContext } from "./items";
import type { PartKey } from "@/lib/catalog/part-registry";
import type { PartForm } from "@/lib/catalog/part-forms";
import type { PartSize } from "@/lib/catalog/part-sizes";
import { formsRequest, storedForms, storedSizes } from "./part-forms";
import { finishesFor } from "@/lib/catalog/finish";
import { ROOT } from "@/lib/catalog/part-registry";
import { chairDesignOf } from "@/lib/catalog/chair";
import { glassSpecOf } from "@/lib/catalog/glass";
import { lampSpecOf } from "@/lib/catalog/lamp";
import { clothMaterial, hexOf, swatchMaterial } from "./materials";
import { MATERIAL_TONE } from "@/lib/catalog/material";
import { candleSpecOf } from "@/lib/catalog/candles";
import { fireSpecOf } from "@/lib/catalog/fire";
import { FRINGE_CORD_MM, fringeMaterial, fringeTrim, gatheredTop } from "./cloth-trim";
import { type MaterialRef, type NodeTag, type Part, type SceneInput, type Transform, transform, vec3 } from "./types";

// --- the rules, as numbers ------------------------------------------------------------------------

/** The top's thickness. */
export const TABLE_TOP_MM = 30;
/** A table whose row has no height (lib/catalog/categories.ts `tables` defaultHeightMm). */
export const DEFAULT_TABLE_HEIGHT_MM = TABLE_DEFAULT_HEIGHT_MM;
/** A chair whose row has no height: the back's top. */
export const DEFAULT_CHAIR_HEIGHT_MM = 900;
/** The cloth's hem: how far past the rim the fabric falls, and how tall the hem band is. */
export const CLOTH_HEM_MM = 10;
/** A cloth's folds: one every this many mm along the rim, this deep at the hem, the hem flaring out. */
export const CLOTH_FOLD_PITCH_MM = 140;
export const CLOTH_FOLD_DEPTH_MM = 34;
/** …and a plain cloth's, falling free to the floor: deeper. */
export const CLOTH_FALL_FOLD_MM = 38;
export const CLOTH_FLARE_MM = 45;
/** How soft the bend is where a cloth turns down over its edge. */
export const CLOTH_EDGE_MM = 16;
/** The fabric's own thickness — what a covered top is shortened by, so its face and the cloth's
 *  never coincide (two faces at one height flicker in any renderer). */
export const CLOTH_THICK_MM = 2;
/** A bare table top's rounded edge (EVE-106; the viewer holds it to a third of the top). */
export const TOP_BEVEL_MM = 8;
/** A long table's leg: square, this wide, its outer faces this far in from the box's corner. */
export const LEG_MM = 60;
export const LEG_INSET_MM = 80;
/** A pedestal's radius and its foot's, as a share of the top's smaller side; the foot's height. */
export const PEDESTAL_SHARE = 0.06;
export const FOOT_SHARE = 0.13;
export const FOOT_MM = 30;
/** A rectangle whose sides differ by less than this share of the longer is square: a pedestal. */
export const SQUARE_TOLERANCE = 0.1;
/** An arrangement in a vessel stands at this share of the vessel's height (DECIDE 7). */
export const VASE_RIM_SHARE = 0.9;
/** What is set down IN a table garden (DECIDE 12, EVE-161) stands at this share of the bed's height,
 *  so its foot is hidden among the heads — never on the bed's top line, where it floated (the review of
 *  PR #137), nor on the table, where a centrepiece was buried to its shoulders. A garden down a long
 *  table is packed flowers (./flower-pack.ts): on a 25 cm one its crown heads stand at 150-207 mm and its
 *  others down its sides, so at half its height the foot is under the crown and the blooms close round it;
 *  on a round table's dome a few cm deeper still (lib/catalog/table-bed-items.check.ts holds both). It was
 *  0.6 while the heads rode one cap. */
export const IN_BED_SHARE = 0.5;
/** An author label floats this far above the top. */
export const LABEL_ABOVE_MM = 400;
/** A bare table with no shade and no fill: timber. */
export const BARE_TABLE_TONE = "#b98a5e";
/** A cloth whose variant has no swatch: the plan's lavender-white. */
export const BARE_CLOTH_TONE = "#efeafb";
/** An item with no picture and no colour: the plan draws its outline canvas-white. */
export const NO_PICTURE_TONE = "#ffffff";

const NONE: readonly Placement[] = [];

// --- outlines -------------------------------------------------------------------------------------

/** A piece's outline as a flat polygon — its bezier edges sampled — with doubled points dropped. */
export function flatOutline(piece: BuiltOutline): Point[] {
  const pts = piece.outline;
  const n = pts.length;
  const out: Point[] = [];
  const push = (p: Point) => {
    const last = out[out.length - 1];
    if (!last || Math.hypot(last.x - p.x, last.y - p.y) > 1e-6) out.push(p);
  };
  for (let i = 0; i < n; i++) {
    const run = flattenEdge(pts[i], pts[(i + 1) % n], piece.edgeCurves?.[i]);
    // Every point but the last — that is the next edge's first.
    for (let k = 0; k < run.length - 1; k++) push(run[k]);
  }
  const first = out[0];
  const last = out[out.length - 1];
  if (out.length > 1 && Math.hypot(last.x - first.x, last.y - first.y) <= 1e-6) out.pop();
  return out;
}

function signedArea(poly: readonly Point[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

export function polySize(poly: readonly Point[]): { w: number; h: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  return { w: maxX - minX, h: maxY - minY };
}

/**
 * The outline grown outward by `byMm`, for every shape: each edge pushed out along its normal,
 * every convex corner joined by an arc (a point every `stepDeg`) and every concave one by its mitre —
 * the round-joined stroke `ClothDrape` draws the cloth with on the plan (components/item-symbol.tsx),
 * as points. Curved edges are sampled first, so a round-ended table's cloth follows its ends.
 */
export function offsetOutline(piece: BuiltOutline, byMm: number, stepDeg = 15): Point[] {
  const poly = flatOutline(piece);
  const n = poly.length;
  if (n < 3 || byMm <= 0) return poly;
  // Which side is out: the outward normal of an edge (dx, dy) is (dy, −dx) when the polygon winds
  // positively by the shoelace sign, (−dy, dx) otherwise — the same arithmetic in either y direction.
  const sgn = signedArea(poly) >= 0 ? 1 : -1;
  const unit = (a: Point, b: Point): Point => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    return { x: dx / len, y: dy / len };
  };
  const out: Point[] = [];
  for (let i = 0; i < n; i++) {
    const v = poly[i];
    const d1 = unit(poly[(i - 1 + n) % n], v);
    const d2 = unit(v, poly[(i + 1) % n]);
    const n1 = { x: sgn * d1.y, y: -sgn * d1.x };
    const n2 = { x: sgn * d2.y, y: -sgn * d2.x };
    const cross = d1.x * d2.y - d1.y * d2.x;
    if (sgn * cross > 1e-9) {
      // Convex: an arc from n1 round to n2 about the corner.
      const a1 = Math.atan2(n1.y, n1.x);
      const delta = Math.atan2(n1.x * n2.y - n1.y * n2.x, n1.x * n2.x + n1.y * n2.y);
      const steps = Math.max(1, Math.ceil(Math.abs(delta) / ((stepDeg * Math.PI) / 180)));
      for (let k = 0; k <= steps; k++) {
        const a = a1 + (delta * k) / steps;
        out.push({ x: v.x + byMm * Math.cos(a), y: v.y + byMm * Math.sin(a) });
      }
    } else {
      // Straight on, or concave: the two offset lines meet at the mitre, (n1 + n2) / (1 + n1·n2).
      const dot = n1.x * n2.x + n1.y * n2.y;
      if (1 + dot > 0.1) {
        out.push({ x: v.x + (byMm * (n1.x + n2.x)) / (1 + dot), y: v.y + (byMm * (n1.y + n2.y)) / (1 + dot) });
      } else {
        out.push({ x: v.x + byMm * n1.x, y: v.y + byMm * n1.y });
        out.push({ x: v.x + byMm * n2.x, y: v.y + byMm * n2.y });
      }
    }
  }
  return out;
}

// --- the top and its legs -------------------------------------------------------------------------

/** A pedestal under (cx, cy): the column to `toZ` and its foot disc, sized by `sizeMm` (the top's
 *  smaller side). */
function pedestal(cx: number, cy: number, sizeMm: number, toZ: number): Part[] {
  const r = sizeMm * PEDESTAL_SHARE;
  const foot = sizeMm * FOOT_SHARE;
  return [
    { shape: "cylinder", rTop: r, rBottom: r, h: Math.max(1, toZ), at: vec3(cx, cy, 0), segments: 24 },
    { shape: "cylinder", rTop: foot, rBottom: foot, h: FOOT_MM, at: vec3(cx, cy, 0), segments: 32 },
  ];
}

/** Four square legs inset from the corners of a w × d box, to `toZ`. */
function fourLegs(w: number, d: number, toZ: number): Part[] {
  const lx = Math.max(LEG_MM / 2, w / 2 - LEG_INSET_MM - LEG_MM / 2);
  const ly = Math.max(LEG_MM / 2, d / 2 - LEG_INSET_MM - LEG_MM / 2);
  const parts: Part[] = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) parts.push({ shape: "box", w: LEG_MM, d: LEG_MM, h: Math.max(1, toZ), at: vec3(sx * lx, sy * ly, 0) });
  return parts;
}

/** The legs under a footprint, up to the top's underside at `toZ` — a rule by shape, since no row
 *  stores legs: a round or square top stands on a pedestal; a long one on four legs; an oval on a
 *  pedestal under each end of its long axis (a leg at its box's corner would stand in the air past
 *  the rim); a hand-drawn or composite shape on a pedestal per piece, on that piece's centroid. */
export function tableLegs(footprint: Footprint, pieces: readonly BuiltOutline[], toZ: number): Part[] {
  switch (footprint.kind) {
    case "circle":
      return pedestal(0, 0, footprint.diameterMm, toZ);
    case "rect": {
      const { widthMm: w, depthMm: d } = footprint;
      if (Math.abs(w - d) < SQUARE_TOLERANCE * Math.max(w, d)) return pedestal(0, 0, Math.min(w, d), toZ);
      return fourLegs(w, d, toZ);
    }
    case "ellipse": {
      const { widthMm: w, depthMm: d } = footprint;
      const long = Math.max(w, d);
      const short = Math.min(w, d);
      if (long - short < SQUARE_TOLERANCE * long) return pedestal(0, 0, short, toZ);
      const off = (long - short) / 2;
      return w >= d
        ? [...pedestal(-off, 0, short, toZ), ...pedestal(off, 0, short, toZ)]
        : [...pedestal(0, -off, short, toZ), ...pedestal(0, off, short, toZ)];
    }
    default:
      return pieces.flatMap((piece) => {
        const poly = flatOutline(piece);
        const c = polygonCentroid(poly);
        const s = polySize(poly);
        return pedestal(c.x, c.y, Math.min(s.w, s.h), toZ);
      });
  }
}

/** The top — the footprint extruded TABLE_TOP_MM with its face at `heightMm` — on its legs, in the
 *  table's own frame. Under a cloth (`covered`) the top is a fabric's thickness shorter, so the
 *  cloth's face is the one at the table height — and it has NO legs: the cloth hides them, and under
 *  a tapered skirt (EVE-130) a pedestal's foot or a long table's legs would stand out through it. */
export function tableTop(footprint: Footprint, heightMm: number, covered = false): Part[] {
  const pieces = footprintOutlines(footprint);
  const underside = heightMm - TABLE_TOP_MM;
  // A bare top's edge is rounded (TOP_BEVEL_MM) so it catches a highlight; under a cloth no one sees it.
  const parts: Part[] = pieces.map((outline) => ({ shape: "extrude", outline, h: TABLE_TOP_MM - (covered ? CLOTH_THICK_MM : 0), at: vec3(0, 0, underside), ...(covered ? {} : { bevelMm: TOP_BEVEL_MM }) }));
  if (!covered) parts.push(...tableLegs(footprint, pieces, underside));
  return parts;
}

// --- the cloth ------------------------------------------------------------------------------------

/** A cloth's fabric in the room for one of its parts (lib/catalog/cloth.ts clothViewOf): its colour,
 *  and its surface laid on it as a rug's is (./materials.ts swatchMaterial) — a picture (EVE-133, at
 *  the picture's repeat), else a built-in texture, else none. The plan and the printed map keep
 *  drawing each part in its colour — the surface's readable stand-in, in black and white too. */
export function clothLookMaterial(look: ClothLook): MaterialRef {
  const m = clothMaterial(look.colour);
  if (look.image?.url) m.image = look.image;
  else if (look.texture) m.texture = look.texture;
  return m;
}

/** A cord along a table's edge stands this much over its cloth. */
const CREST_OVER_MM = 2;

/** A cloth's three parts as bodies (EVE-130), in the table's frame:
 *  - TOP: one sheet over the table, its edge the rim CLOTH_DROP_MM past the top's (the plan's
 *    ClothDrape stroke, `offsetOutline`).
 *  - קונטור: a band hanging STRAIGHT from the rim, `contourMm` deep (held to the table's height);
 *    0 = none (a cloth not wearing one).
 *  - SKIRT: from the bottom of the band to the floor, folding as it falls (spec §3.2: a straight-sided
 *    cloth read as a box). With an inset it turns IN under the edge to a line `insetMm` inside the
 *    TABLE's outline, clamped on a small table (./cloth.ts skirtFoot), and falls straight from there
 *    to the floor; inset 0 = the straight fall flaring at the hem — the plain cloth, the default. */
export interface ClothBuild {
  top: Part[];
  contour: Part[];
  skirt: Part[];
}

export function clothBuild(footprint: Footprint, tableHeightMm: number, contourMm = 0, insetMm = 0): ClothBuild {
  const H = tableHeightMm;
  const c = Math.max(0, Math.min(H, contourMm));
  const out: ClothBuild = { top: [], contour: [], skirt: [] };
  for (const piece of footprintOutlines(footprint)) {
    const rim = offsetOutline(piece, CLOTH_DROP_MM);
    // The cloth turns over its edge in one soft bend: the sheet on top ends where the bend begins, and the
    // first piece hanging carries it down.
    out.top.push({ shape: "extrude", outline: { outline: offsetOutline(piece, CLOTH_DROP_MM - CLOTH_EDGE_MM) }, h: CLOTH_THICK_MM, at: vec3(0, 0, H - CLOTH_THICK_MM) });
    if (c > 0) out.contour.push({ shape: "drape", outline: rim, h: c, at: vec3(0, 0, H - c), roundMm: CLOTH_EDGE_MM, foldPitchMm: CLOTH_FOLD_PITCH_MM, foldDepthMm: 0, flareMm: 0 });
    if (H - c > 0) {
      // Clamped with room for its own folds, so a thin floor line never folds through itself.
      const taper = skirtFoot(piece, insetMm, CLOTH_FOLD_DEPTH_MM);
      out.skirt.push({
        shape: "drape",
        outline: rim,
        h: H - c,
        at: vec3(0, 0, 0),
        ...(c > 0 ? {} : { roundMm: CLOTH_EDGE_MM }),
        foldPitchMm: CLOTH_FOLD_PITCH_MM,
        foldDepthMm: taper ? CLOTH_FOLD_DEPTH_MM : CLOTH_FALL_FOLD_MM,
        flareMm: taper ? 0 : CLOTH_FLARE_MM,
        ...(taper ? { foot: taper.foot } : {}),
      });
    }
  }
  return out;
}

/** Every part of `clothBuild`, top first. */
export function clothParts(footprint: Footprint, tableHeightMm: number, contourMm?: number, insetMm?: number): Part[] {
  const b = clothBuild(footprint, tableHeightMm, contourMm, insetMm);
  return [...b.top, ...b.contour, ...b.skirt];
}

/** A cloth's parts into `out`, each in its own fabric, under the one pick tag of its cover. A part not
 *  worn is not built; with no חצאית the fall below is the top's own fabric — the plain cloth. */
function clothBodies(out: SceneCollector, key: string, tag: NodeTag, view: ClothView, footprint: Footprint, heightMm: number, at: Transform): void {
  const { contourMm, insetMm } = clothBuildSizes(view);
  const b = clothBuild(footprint, heightMm, contourMm, insetMm);
  const pieces = footprintOutlines(footprint);
  const trimmed = view.fringe.on && view.fringe.heightMm > 0;
  const gathered = view.top.gathered ? pieces.map((p) => gatheredTop(offsetOutline(p, CLOTH_DROP_MM - (trimmed ? 1 : CLOTH_EDGE_MM), 6), heightMm)) : [];
  // Flat where it isn't gathered: none of it, or a piece it can't be (./cloth-trim.ts).
  const flat = b.top.filter((_, i) => !gathered[i]);
  if (flat.length) out.body(`cloth:${key}`, tag, clothLookMaterial(view.top), flat, [at]);
  for (const tone of ["first", "second"] as const) {
    const wedges = gathered.flatMap((g) => g?.[tone] ?? []);
    const look = tone === "first" ? view.top : { ...view.top, colour: view.top.colour2 };
    if (wedges.length) out.body(`cloth-${tone}:${key}`, tag, { ...clothLookMaterial(look), shaded: true }, wedges, [at]);
  }
  if (trimmed) {
    // Under the קונטור, or its cord on the table's own edge; never past the floor.
    const topZ = contourMm > 0 ? Math.max(0, heightMm - contourMm) + FRINGE_CORD_MM : heightMm + CREST_OVER_MM;
    const deep = Math.min(view.fringe.heightMm, topZ);
    if (deep > FRINGE_CORD_MM) {
      const trims = pieces.map((p) => fringeTrim((o) => offsetOutline(p, CLOTH_DROP_MM + o, 6), topZ, deep));
      out.body(`cloth-cord:${key}`, tag, clothMaterial(view.fringe.colour), trims.flatMap((t) => t.cord), [at]);
      out.body(`cloth-fringe:${key}`, tag, fringeMaterial(view.fringe.colour, deep), trims.flatMap((t) => t.strands), [at]);
    }
  }
  if (b.contour.length) out.body(`cloth-contour:${key}`, tag, { ...clothLookMaterial(view.contour), shaded: true }, b.contour, [at]);
  if (b.skirt.length) out.body(`cloth-skirt:${key}`, tag, { ...clothLookMaterial(view.skirt.on ? view.skirt : view.top), shaded: true }, b.skirt, [at]);
}

// --- the chairs -----------------------------------------------------------------------------------

export interface ChairSpec {
  style: ChairStyle;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  /** #rrggbb, lower case — part of the instancing key. */
  tone: string;
  /** Its parts in their own finishes (lib/catalog/finish.ts, chairLookOfRow) — the chair row's, in its
   *  shade. Absent = the plain chair in `tone`. */
  look?: ChairLook;
  /** The chair row's cleaned part forms and sizes (./part-forms.ts storedForms, storedSizes) — its legs,
   *  seat, back and skirt shaped and sized as the row placed alone is (./part-forms.ts formsRequest; plan
   *  2026-12-16 part shapes 7, G10). Absent = the recipe's chair. */
  forms?: Record<PartKey, PartForm>;
  sizes?: Record<PartKey, PartSize>;
}

/** The chair round `table`: its own row, else the studio's default (lib/catalog/chairs.ts), in its
 *  style at its size and in its shade — the shade's swatch, else the row's fill, else the plan's
 *  chair tone. A studio with no chair row at all seats a plain dining chair of the plan's size. */
export function chairSpecOf(table: Pick<DesignTable, "chairVariantId">): ChairSpec {
  // Size and style are the plan's own reading (lib/catalog/chairs.ts chairLookOf), so the room's
  // chair is the one the plan draws; the room's tone falls back to its own default.
  const look = chairLookOf(table);
  const id = chairOf(table);
  const resolved = id ? resolve(id) : undefined;
  const row = resolved?.product;
  const tone = hexOf(resolved?.swatch) ?? hexOf(row?.appearance?.style?.fill) ?? DEFAULT_TONE.chair.toLowerCase();
  return {
    style: look.style,
    widthMm: look.widthMm,
    depthMm: look.depthMm,
    heightMm: look.heightMm || DEFAULT_CHAIR_HEIGHT_MM,
    tone,
    ...(row ? { look: chairLookOfRow(row, resolved?.variant?.id, tone) } : {}),
    ...(row && storedForms("chair", row.appearance).forms ? { forms: storedForms("chair", row.appearance).forms } : {}),
    ...(row && storedSizes("chair", row.appearance, look.style) ? { sizes: storedSizes("chair", row.appearance, look.style) } : {}),
  };
}

/** Where a ring's place settings go (SceneSettings.tableware): the top they stand on — its height
 *  above the venue floor and its outlines in the room — and what already stands on it. */
export interface SettingsAt {
  topZ: number;
  /** A block whose tables stand at different heights (EVE-203): the top under a point — the member
   *  it is laid on. Absent = `topZ` everywhere. */
  topAt?: (at: Point) => number;
  tops: Point[][];
  keepouts: Keepout[];
}

/** The chairs of a ring, each turned to face the table by `seatTransform`, all sharing one geometry
 *  with every other chair of this spec in the room (the collector merges by key) — and, given
 *  `settings`, a place setting for each diner, laid off the edge they face (./tableware.ts). */
function placeChairs(seats: readonly Seat[], frame: Transform, spec: ChairSpec, tag: NodeTag, out: SceneCollector, settings?: SettingsAt): void {
  if (!seats.length) return;
  const at = seats.map((seat) => seatTransform(frame, seat));
  if (settings) {
    const diners: SettingSeat[] = at.map((t) => {
      const o = applyTransform(t, vec3(0, 0, 0));
      const f = applyTransform(t, vec3(0, 1, 0));
      return { at: { x: o.x, y: o.y }, facing: { x: f.x - o.x, y: f.y - o.y } };
    });
    placeSettings(diners, settings.tops, settings.keepouts, settings.topAt ?? settings.topZ, out);
  }
  // The parts are built once; every instance is the same request at its own transform.
  const base = formsRequest(chairRequest(spec.style, spec.widthMm, spec.depthMm, spec.heightMm, spec.look ?? spec.tone, transform(vec3(0, 0, 0)), tag), "chair", spec);
  for (const t of at) {
    out.instance({ ...base, at: t });
    out.contact(spec.widthMm, spec.depthMm, t);
  }
}

/** The ring round one table that is in no block: `seatsAround` its footprint, through the table's
 *  turn and mirror. Returns how many chairs it placed. */
export function chairRing(table: DesignTable, z: number, out: SceneCollector, spec: ChairSpec = chairSpecOf(table), settings?: SettingsAt): number {
  // Laid for the chair it is built in — the plan lays the same ring (footprint-shape.tsx tableSeats).
  const seats = seatsAround(tableFootprint(table), table.seats ?? 0, undefined, tableBlockedSides(table), spec);
  placeChairs(seats, roomTransform(table, z), spec, { type: "chair", id: table.id }, out, settings);
  return seats.length;
}

/** A table's top as flat outlines in the room — through its turn and mirror. */
export function topsOf(table: DesignTable): Point[][] {
  const frame = roomTransform(table);
  return footprintOutlines(tableFootprint(table)).map((piece) => flatOutline(piece).map((p) => {
    const q = applyTransform(frame, vec3(p.x, p.y, 0));
    return { x: q.x, y: q.y };
  }));
}

/** How much of an item's box its FOOT takes on the top — what a setting must keep off. A
 *  candelabrum spreads its arms high over the places (its foot is small, at most CANDLE_FOOT_MM
 *  across each way); an arrangement's mass sits on a narrower base; a vase, a bowl, a lamp stand on
 *  their whole box. */
const FOOT_SHARE_BY_KIND: Partial<Record<string, number>> = { candlestick: 0.45, flowers: 0.6, centerpiece: 0.7 };
const CANDLE_FOOT_MM = 160;

/** What stands on a table, as keep-outs for its place settings: every item but the runner. */
export function keepoutsOf(spots: readonly DressingSpot[]): Keepout[] {
  const out: Keepout[] = [];
  for (const spot of spots) {
    if (spot.runner) continue;
    const product = resolve(spot.p.variantId)?.product;
    const footprint = spot.footprint ?? placementFootprint(spot.p);
    const kind = symbolOf(product, footprint);
    const b = footprintBounds(footprint);
    const s = (spot.p.scale || 1) * (FOOT_SHARE_BY_KIND[kind ?? ""] ?? 1);
    let hw = (b.w / 2) * s;
    let hd = (b.h / 2) * s;
    if (kind === "candlestick") {
      hw = Math.min(hw, CANDLE_FOOT_MM);
      hd = Math.min(hd, CANDLE_FOOT_MM);
    }
    out.push({ c: spot.at, hw, hd, rotationDeg: spot.rotation, round: footprint.kind === "circle" });
  }
  return out;
}

/** A piece's row and shade for the room (./setting-pieces.ts). */
function pieceLook(variantId: string): PieceLook | undefined {
  const r = resolve(variantId);
  return r ? { product: r.product, swatch: r.swatch } : undefined;
}

/** A ring's OWN place setting (EVE-132): every piece the designer laid, at every place, on a top
 *  `topZ` above the venue floor — cut into the settings' cells and hidden far off, as the
 *  illustration is. Drawn whatever `SceneSettings.tableware` says: it is the design, not a picture. */
export function layPlaceSetting(setting: PlaceSetting, frames: readonly SeatFrame[], topZ: number, out: SceneCollector): number {
  let n = 0;
  for (const { pieceId: _piece, place: _place, ...req } of settingInstances(setting, frames, topZ, pieceLook)) {
    const cell = `${Math.floor(req.at.at.x / SETTINGS_CELL_MM)}_${Math.floor(req.at.at.y / SETTINGS_CELL_MM)}`;
    out.instance({ ...req, key: `${req.key}:${cell}`, lod: { tier: "near", beyondMm: SETTINGS_LOD_MM } });
    n++;
  }
  return n;
}

/** The setting a block's members share: the first member that has one (as the plan reads it). */
export function blockSetting(members: readonly DesignTable[]): PlaceSetting | undefined {
  return unitSetting(members, members.map((t) => t.id))?.setting;
}

/** The ring round a BLOCK: `blockSeats` in the block's frame — its centre and rotation only, never
 *  a mirror (canvas-stage.tsx:1186) — seating what its members seat between them (`groupSeats`).
 *  The chair is the first member's, as the frame is. Returns the block, for its label. */
export function blockChairRing(members: readonly DesignTable[], doc: DesignDocumentContent, z: number, out: SceneCollector, settings?: SettingsAt): BlockFrame | null {
  const first = members[0];
  const groupId = first?.groupId;
  if (!first || !groupId) return null;
  const block = tableBlock(members);
  if (!block) return null;
  const spec = chairSpecOf(first);
  const seats = blockSeats(block, groupSeats(doc, groupId), spec);
  placeChairs(seats, transform(vec3(block.centre.x, block.centre.y, z), block.rotation), spec, { type: "chair", id: groupId }, out, settings);
  return block;
}

// --- items: the one seam to ./items.ts ------------------------------------------------------------

function contextFor(product: Product | undefined, resolved: Resolved | undefined, footprint: Footprint, author: boolean, placement?: Placement): ItemContext {
  const kind = symbolOf(product, footprint);
  const b = footprintBounds(footprint);
  // The canvas's `own` (canvas-stage.tsx:3924): the shade, else the row's fill. The kind's tone only
  // when neither says — and the flowers get `own` alone, so an arrangement with no shade draws its
  // default mix rather than a row tinted the kind's pink.
  const own = hexOf(resolved?.swatch) ?? hexOf(product?.appearance?.style?.fill);
  // Every part's finish, the shade's over the row's, up the part tree (lib/catalog/finish.ts) — the old
  // `pieces` read as finishes there.
  const drawStyle = drawStyleOf(product);
  const finishes = finishesFor(product?.appearance, kind ?? undefined, resolved?.variant?.id ?? product?.id, drawStyle);
  // What it is made of — the root's material: its new finish (the shade's, then the row's), else its
  // first shape's, else the shade's old one, else the row's old one (finish.ts, R12 — for a row with
  // only the old fields, exactly materialOf(…, 0): the first shape's > the shade's > the row's); the
  // material's tone when nothing gives a colour. Read through the finish model, so a row whose old
  // fields were rewritten as finishes (lib/catalog/finish-migrate.ts) is built in the same stuff.
  const material = finishes[ROOT]?.material;
  const ctx: ItemContext = {
    product,
    resolved,
    footprint,
    widthMm: b.w,
    depthMm: b.h,
    heightMm: product?.dimensions.heightMm ?? 0,
    tone: own ?? (material ? MATERIAL_TONE[material] : kind ? DEFAULT_TONE[kind].toLowerCase() : NO_PICTURE_TONE),
    ...(material ? { material } : {}),
    ...(candleSpecOf(product?.appearance) ? { candles: candleSpecOf(product?.appearance) } : {}),
    ...(fireSpecOf(product?.appearance) ? { fire: fireSpecOf(product?.appearance) } : {}),
    count: product && kind ? symbolCount(product, kind) : 1,
    author,
  };
  const chair = chairDesignOf(product?.appearance);
  if (chair) ctx.chair = chair;
  const glass = glassSpecOf(product?.appearance);
  if (glass) ctx.glass = glass;
  const lamp = lampSpecOf(product?.appearance);
  if (lamp) ctx.lamp = lamp;
  const chairStyle = chairStyleOf(product);
  if (chairStyle) ctx.chairStyle = chairStyle;
  if (drawStyle) ctx.drawStyle = drawStyle;
  if (Object.keys(finishes).length) ctx.finishes = finishes;
  const chandelier = chandelierDrawOf(product?.appearance, product?.variants);
  if (chandelier) ctx.chandelier = chandelier;
  const chuppah = chuppahDrawOf(product?.appearance);
  if (chuppah) ctx.chuppah = chuppah;
  const profile = baseProfileOf(product);
  if (profile) ctx.profile = profile;
  if (product && (kind === "flowers" || kind === "centerpiece")) ctx.flowers = flowerDrawSpecOf(product, footprint, own);
  if (placement) {
    const climb = climbRise(product, placement.climb);
    if (climb) ctx.climb = climb;
    const bench = standaloneBench(placement, benchOf);
    if (bench) ctx.bench = bench;
    const border = borderOf(placement, product);
    if (border) ctx.border = border;
  }
  return ctx;
}

/** Everything an item builder needs about one placed item, resolved once — on a table, on the floor
 *  or overhead alike (./build.ts calls it for the floor and ceiling placements). `footprint` is the
 *  shape it is drawn at: a runner's trimmed strip, a stretched row's size, else `placementFootprint`.
 *  Its row AT THIS COPY'S HEIGHT (lib/design-document/placed-size.ts `atPlacedHeight`, EVE-177): every
 *  recipe and element part "as tall as the item" is built to the copy's own height when it has one. */
export function itemContextOf(placement: Placement, product: Product | undefined, resolved: Resolved | undefined, footprint: Footprint, author: boolean): ItemContext {
  return contextFor(atPlacedHeight(product, placement), resolved, footprint, author, placement);
}

/** The vase an arrangement at `spot` stands IN although the plan does not say so: the plan lets a
 *  designer set an arrangement and a vase down as two items on one spot (plan A does it on every
 *  table — "אגרטל מרטיני" and "סידור" at the same offset), and in the room the flowers are in the
 *  vase's mouth, not round its foot. The vase whose box holds the arrangement's middle, nearest
 *  first; null when none does. */
export function vaseUnder(spot: DressingSpot, spots: readonly DressingSpot[]): DressingSpot | null {
  let best: DressingSpot | null = null;
  let bestD = Infinity;
  for (const v of spots) {
    if (v === spot || v.runner) continue;
    const product = resolve(v.p.variantId)?.product;
    if (product?.category !== "vases") continue;
    const b = footprintBounds(v.footprint ?? placementFootprint(v.p));
    const s = v.p.scale || 1;
    const local = turnBack({ x: spot.at.x - v.at.x, y: spot.at.y - v.at.y }, v.rotation);
    if (Math.abs(local.x) > (b.w / 2) * s || Math.abs(local.y) > (b.h / 2) * s) continue;
    const d = Math.hypot(local.x, local.y);
    if (d < bestD) {
      best = v;
      bestD = d;
    }
  }
  return best;
}

const turnBack = (p: Point, deg: number): Point => {
  const c = Math.cos((-deg * Math.PI) / 180);
  const s = Math.sin((-deg * Math.PI) / 180);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
};

/** What stands on `table`: every item at its `dressingSpots` place on the top face (z = `topZ`),
 *  turned as the plan turns it, at its own drawing scale, drawn by its kind. An arrangement in a
 *  vessel (`vesselOf`) stands IN it: the vase at the spot first, the flowers raised to VASE_RIM_SHARE
 *  of the vase's height (DECIDE 7) — and so does one set down on a vase's spot (`vaseUnder`).
 *  `chipsOf` is the room's bucketing of table items with the cover left out — the same lookup
 *  `dressBlockOf` lays a block's items with; `spots` may be handed in when the caller has them.
 *  Returns the item count. */
export function dressingOf(
  doc: DesignDocumentContent,
  table: DesignTable,
  chipsOf: (tableId: string) => readonly Placement[],
  topZ: number,
  author: boolean,
  out: SceneCollector,
  given?: readonly DressingSpot[],
): number {
  const chips = chipsOf(table.id);
  if (!chips.length) return 0;
  const spots = given ?? dressingSpots(table, chips, dressBlockOf(doc.tables, table, chipsOf));
  for (const spot of spots) {
    const p = spot.p;
    const resolved = resolve(p.variantId);
    const product = resolved?.product;
    // A קאנט (lib/catalog/kant.ts) hangs DOWN from the top's edge over the cloth, `drop` deep, along
    // its sides — never stood on the top like the things set out on it. Its run is the plan's
    // (DressingSpot.kant): its own table's sides, or round its block's outline (EVE-160), hung from
    // the top of the table it is on.
    if (product?.category === KANT_CATEGORY) {
      const drop = kantDropOf(product.appearance);
      const tone = hexOf(resolved?.swatch) ?? hexOf(product.appearance?.style?.fill) ?? "#ffffff";
      const run = spot.kant ?? loneKantRun(table, p, KANT_LOOK);
      const kt = run.table;
      const parts = kantStrips(kt, run.sides, KANT_OUT_MM, KANT_OUT_MM + KANT_THICK_MM).map((outline) => ({ shape: "extrude" as const, outline: { outline }, h: drop, at: vec3(0, 0, 0) }));
      const at = transform(vec3(run.centre.x, run.centre.y, topZ - drop), run.rotation, run.mirrored, 1);
      out.item(p.id, { type: "item", id: p.id, label: product.name }, { parts, material: clothMaterial(tone), instanced: [], emitters: [] }, at);
      // Its contour (lib/catalog/border.ts): ONE band, a hem at the bottom of the drop in the contour's
      // colour, a hair proud of the fabric (as a cloth's, hemBands). A second band is a cloth's only.
      const contour = borderOf(p, product);
      if (contour) {
        clothHem({ ...contour, inner: undefined }, drop).forEach((band, k) => {
          const hemParts = kantStrips(kt, run.sides, KANT_OUT_MM - 0.8, KANT_OUT_MM + KANT_THICK_MM + 0.8).map((outline) => ({ shape: "extrude" as const, outline: { outline }, h: band.toMm - band.fromMm, at: vec3(0, 0, drop - band.toMm) }));
          out.item(`${p.id}:hem:${k}`, { type: "item", id: p.id, label: product.name }, { parts: hemParts, material: clothMaterial(hexOf(band.colour) ?? tone), instanced: [], emitters: [] }, at);
        });
      }
      continue;
    }
    const footprint = spot.footprint ?? placementFootprint(p);
    const kind = symbolOf(product, footprint);
    // Every COPY of a spread is its own body (EVE-210) — the same placement, so the same tag.
    const key = spot.copy?.index ? copyKey(p.id, spot.copy.index) : p.id;
    const ctx = itemContextOf(p, product, resolved, footprint, author);
    // A table garden is built to the height the plan reads for it (bedHeightMm): a row with no height
    // of its own stands BED_HEIGHT_MM, and what is set down in it stands among its heads (EVE-161).
    if (spot.bed) ctx.heightMm = spot.bed.heightMm;
    const standAt = (z: number) => transform(vec3(spot.at.x, spot.at.y, z), spot.rotation, !!p.mirrored, p.scale || 1);
    // What is set down IN a table garden stands among its heads, not on the top under it (DECIDE 12):
    // IN_BED_SHARE of the bed's height as built.
    let z = topZ + (spot.inBed ? IN_BED_SHARE * spot.inBed.heightMm : 0);
    // Its contact on the top (./contact.ts), once — under the vase when it stands in one — the size
    // of its FOOT, not its spread (a candelabrum's arms reach far over a small base). A runner is a
    // cover, not a mass; an item in a bed stands among flowers, and a dark patch on the top under the
    // bed would only show through its stems.
    // …and light passes a clear glass vessel: its own bottom would only show the patch.
    const vaseId = vesselOf(p, (id) => resolve(id)?.product);
    const vase = vaseId ? resolve(vaseId) : undefined;
    const vaseCtx = vase ? contextFor(vase.product, vase, resolveFootprint(vase.product), author) : undefined;
    const vessel = vaseCtx ?? (kind === "vase" ? ctx : undefined);
    if (!spot.runner && !spot.inBed && casts(kind) && !(vessel && vesselInsideOf(vessel)?.glass)) {
      const box = vessel ? footprintBox(vessel.footprint, vesselBaseShare(vessel.product, vessel.widthMm, vessel.depthMm, vessel.heightMm)) : footprintBox(footprint, FOOT_SHARE_BY_KIND[kind ?? ""] ?? 1);
      // A candlestick stands on its foot: never less than CANDLE_FOOT_MM, never more than two.
      const foot = (v: number) => Math.min(Math.max(v, CANDLE_FOOT_MM), 2 * CANDLE_FOOT_MM);
      const w = kind === "candlestick" ? foot(box.w) : box.w;
      const d = kind === "candlestick" ? foot(box.d) : box.d;
      out.contact(w, d, standAt(topZ), box.centre, "table", vessel ? VESSEL_CONTACT_MIN_MM : undefined);
    }
    if (vase && vaseCtx) {
      out.item(`${key}:vase`, { type: "item", id: p.id, label: vase.product.name }, itemBody("vase", vaseCtx), standAt(z));
      z += vesselRimShare(vase.product, vase.variant?.id) * (vase.product.dimensions.heightMm || 0);
      const inside = vesselInsideOf(vaseCtx);
      if (inside) ctx.vessel = inside;
    } else if (kind === "flowers" || kind === "centerpiece") {
      const under = vaseUnder(spot, spots);
      if (under) z += VASE_RIM_SHARE * placedHeightMm(under.p, resolve(under.p.variantId)?.product);
    }
    // What stands on the table knows how far the floor is (a runner's fall hangs to it).
    ctx.standMm = tableHeightOf(table) + (z - topZ);
    if (ctx.flowers?.fall) {
      const box = footprintBounds(footprint);
      const turned = transform(vec3(0, 0, 0), spot.rotation, !!p.mirrored);
      const tops = (table.groupId ? doc.tables.filter((t) => t.groupId === table.groupId) : [table]).flatMap(topsOf);
      const reach = (s: number) => edgeAlong(spot.at, applyTransform(turned, box.w >= box.h ? vec3(s, 0, 0) : vec3(0, s, 0)), tops) / (p.scale || 1);
      ctx.edgesMm = { start: reach(-1), end: reach(1) };
    }
    out.item(key, { type: kind === "flowers" ? "flowers" : "item", id: p.id, label: product?.name }, itemBody(kind, ctx), standAt(z));
  }
  return spots.length;
}

// --- the tables -----------------------------------------------------------------------------------

/** A table's height: its own for this event (DesignTable.heightMm, EVE-203), else its row's, else the
 *  category default (lib/design-document/placed-size.ts tableHeightMm). */
export function tableHeightOf(table: Pick<DesignTable, "variantId" | "heightMm">): number {
  const product = table.variantId ? resolve(table.variantId)?.product : undefined;
  return tableHeightMm(table, product);
}

/** How far into the table from its edge a place is asked which member it is on. */
const PLACE_REACH_MM = 150;

/** How far `p` is from the nearest edge of `polys`. */
function edgeDistance(p: Point, polys: readonly Point[][]): number {
  let best = Infinity;
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!;
      const b = poly[(i + 1) % poly.length]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len2 = dx * dx + dy * dy;
      const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
      best = Math.min(best, Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)));
    }
  }
  return best;
}

/** How far `from` is, along `dir` (a unit), from where the table under it ends: a block's tables are one top,
 *  whatever seam there is between them. */
const EDGE_STEP_MM = 10;
const SEAM_MM = 40;
const EDGE_FAR_MM = 15000;
export function edgeAlong(from: Point, dir: Point, polys: readonly Point[][]): number {
  let last = 0;
  for (let d = 0; d <= EDGE_FAR_MM && d - last <= SEAM_MM; d += EDGE_STEP_MM) {
    const q = { x: from.x + dir.x * d, y: from.y + dir.y * d };
    if (polys.some((poly) => pointInPolygon(q, poly))) last = d;
  }
  return last;
}

/** A block whose members stand at DIFFERENT heights (EVE-203: each keeps its own): the top under a
 *  point — the member whose top holds it, else the member whose outline is NEAREST (a place probed on
 *  a seam or in the gap between rounds; never the tallest, which floated a plate over a lower table —
 *  #168 review). Null when they stand at one height, so every block as it always was takes the old
 *  single-height path. */
export function blockTopAt(members: readonly DesignTable[], z: number): ((at: Point) => number) | null {
  const heights = members.map(tableHeightOf);
  if (heights.every((h) => h === heights[0])) return null;
  const outlines = members.map(topsOf);
  return (at) => {
    let i = outlines.findIndex((polys) => polys.some((poly) => pointInPolygon(at, poly)));
    if (i < 0) {
      let near = Infinity;
      outlines.forEach((polys, k) => {
        const d = edgeDistance(at, polys);
        if (d < near) [near, i] = [d, k];
      });
    }
    return z + heights[Math.max(0, i)]!;
  };
}

/**
 * Every table of the document into `out`: top and legs, cloth, chairs and dressing — never a number. `floorZ` is what the table stands on (./elevation.ts — a stage's deck, the
 * floor); the catalog must be primed (lib/catalog/storage.ts) before this is called, as for the
 * printed map.
 */
export function tableNodes(input: Pick<SceneInput, "doc" | "author"> & { settings?: { tableware?: boolean } }, out: SceneCollector, floorZ: (tableId: string) => number): void {
  const { doc, author } = input;
  // Place settings at every seat unless the designer switched them off (an illustration: ./tableware.ts).
  const tableware = input.settings?.tableware !== false;
  // The table items, bucketed as the canvas buckets them (canvas-stage.tsx:534): the COVER — the one
  // whose row is anchored to the table — kept apart from the chips that stand on it; a perched item
  // belongs to a banquette, not a table.
  const chipsByTable = new Map<string, Placement[]>();
  for (const p of doc.placements) {
    if (p.layer !== "table" || !p.tableId || p.perch) continue;
    if (resolve(p.variantId)?.anchor === "table") continue;
    const list = chipsByTable.get(p.tableId);
    if (list) list.push(p);
    else chipsByTable.set(p.tableId, [p]);
  }
  const chipsOf = (tableId: string): readonly Placement[] => chipsByTable.get(tableId) ?? NONE;
  const ringed = new Set<string>();
  // Each table's dressing, laid once: drawn by `dressingOf`, kept clear by the settings.
  const spotCache = new Map<string, readonly DressingSpot[]>();
  const spotsOf = (t: DesignTable): readonly DressingSpot[] => {
    let hit = spotCache.get(t.id);
    if (!hit) {
      const chips = chipsOf(t.id);
      hit = chips.length ? dressingSpots(t, chips, dressBlockOf(doc.tables, t, chipsOf)) : [];
      spotCache.set(t.id, hit);
    }
    return hit;
  };
  // A ring with its OWN setting lays that instead of the illustration (EVE-132).
  const settingsFor = (members: readonly DesignTable[], z: number, heightMm: number): SettingsAt | undefined => {
    if (!tableware || blockSetting(members)) return undefined;
    const topAt = blockTopAt(members, z);
    return { topZ: z + heightMm, ...(topAt ? { topAt } : {}), tops: members.flatMap(topsOf), keepouts: members.flatMap((m) => keepoutsOf(spotsOf(m))) };
  };
  // Each table's top, worked out once (the block's cloth asks before the loop builds it). The top on
  // its legs — timber when the row says nothing — and the cloth over it. A shape of the row that said
  // something about its own body (a shelf a metre up, a raised tier — lib/element) is the element
  // model's, built beside the top; the top, its legs and the cloth are the rest. A shape that is an
  // outline only is no top (the rest leaves it out); a shape with its own colour or surface is a top
  // in it, piece by piece (SH-2) — the top's first parts are its pieces, in order.
  const topCache = new Map<string, ReturnType<typeof topOf>>();
  const topOf = (t: DesignTable) => {
    const resolved = t.variantId ? resolve(t.variantId) : undefined;
    const product = resolved?.product;
    const footprint = tableFootprint(t);
    const material = swatchMaterial(resolved, product, BARE_TABLE_TONE, "matte", true);
    if (!material.texture && !material.image) material.texture = "wood";
    // Its own body built from the row AT THIS TABLE'S HEIGHT (EVE-203), as a placed copy's is.
    const own = ownBodyParts(atTableHeight(product, t), footprint, material, { variantId: resolved?.variant?.id });
    return { resolved, product, footprint, material, own, top: own && !own.whole ? own.rest : footprint };
  };
  const topFor = (t: DesignTable) => {
    let hit = topCache.get(t.id);
    if (!hit) topCache.set(t.id, (hit = topOf(t)));
    return hit;
  };

  // A block dressed alike wears ONE cloth over the outline its tables make (blockClothOf, EVE-131) —
  // one sheet over the lot, one fall round the outside — where a cloth per table hung a fall down
  // every seam. Only when its tables stand at one height on one floor (a sheet at one height would
  // float over a lower table), and when each top is its whole footprint: a row whose own shapes leave
  // part of it out of the top (a raised tier, a shelf) is draped as `top` alone, and one sheet over the
  // whole outline would run through those parts. Each table's cover is still its own (packing, the
  // quote): a drawing.
  const blockCloths = new Map<string, { view: BlockClothView; z: number; heightMm: number }>();
  for (const g of new Set(doc.tables.flatMap((t) => (t.groupId ? [t.groupId] : [])))) {
    const members = doc.tables.filter((t) => t.groupId === g);
    const view = blockClothOf(members, (id) => coverOn(doc, id));
    if (!view) continue;
    const heights = members.map(tableHeightOf);
    const zs = members.map((m) => floorZ(m.id));
    if (heights.some((h) => Math.abs(h - heights[0]) > 1) || zs.some((z) => Math.abs(z - zs[0]) > 1)) continue;
    if (members.some((m) => topFor(m).top !== topFor(m).footprint)) continue;
    blockCloths.set(g, { view, z: zs[0], heightMm: heights[0] });
  }
  const draped = new Set<string>();

  for (const t of doc.tables) {
    const { product, footprint, material, own, top } = topFor(t);
    const heightMm = tableHeightOf(t);
    const z = floorZ(t.id);
    const frame = roomTransform(t, z);
    const cover = coverOn(doc, t.id);

    const topParts = tableTop(top, heightMm, !!cover).map((q, i) => (own?.materials[i] && q.shape === "extrude" ? { ...q, material: own.materials[i] } : q));
    out.body(`table:${t.id}`, { type: "table", id: t.id, label: product?.name }, material, [...topParts, ...(own?.parts ?? [])], [frame]);
    // Its contact shadow on the floor it stands on (./contact.ts) — under the cloth's fall too.
    out.contactUnder(footprint, frame);
    const blockCloth = t.groupId ? blockCloths.get(t.groupId) : undefined;
    if (blockCloth && t.groupId && !draped.has(t.groupId)) {
      draped.add(t.groupId);
      const { view } = blockCloth;
      const c = resolve(view.cover.variantId);
      // The block's ONE cloth is its first member's cover (blockClothOf: they all draw alike) — in
      // that cover's three parts, its picture too (EVE-130; the block's sheet had dropped it).
      const look = clothViewOf(view.cover, c?.product, c?.swatch, BARE_CLOTH_TONE);
      const at = transform(vec3(view.centre.x, view.centre.y, blockCloth.z), view.rotation);
      clothBodies(out, `block:${t.groupId}`, { type: "cloth", id: view.cover.id, label: c?.product.name }, look, view.footprint, blockCloth.heightMm, at);
    }
    if (cover && !blockCloth) {
      const c = resolve(cover.variantId);
      // Top, קונטור and skirt, each in its own fabric (lib/catalog/cloth.ts, EVE-130).
      clothBodies(out, cover.id, { type: "cloth", id: cover.id, label: c?.product.name }, clothViewOf(cover, c?.product, c?.swatch, BARE_CLOTH_TONE), top, heightMm, frame);
    }

    // The chairs: a lone table's own ring; a block's once, the block's (never its members').
    // No table numbers float in the room (Ravid, 2026-10-23: "remove the numbering of the tables in
    // the 3D") — a number is a crew mark on a plan, and the room is what the client is shown.
    if (!t.groupId) {
      chairRing(t, z, out, undefined, settingsFor([t], z, heightMm));
      if (t.setting?.pieces.length) layPlaceSetting(t.setting, framesInRoom(seatFrames(t), t), z + heightMm, out);
    } else if (!ringed.has(t.groupId)) {
      ringed.add(t.groupId);
      const members = doc.tables.filter((x) => x.groupId === t.groupId);
      const blockHeight = Math.max(...members.map(tableHeightOf));
      const block = blockChairRing(members, doc, z, out, settingsFor(members, z, blockHeight));
      const shared = blockSetting(members);
      if (block && shared) {
        const frames = framesInRoom(ringFrames(block.footprint, blockSeats(block, groupSeats(doc, t.groupId), chairSpecOf(members[0]!))), { position: block.centre, rotation: block.rotation });
        // Each place on the member it is laid on, at that member's top (EVE-203: a block's tables may
        // stand at different heights); one height, one call — as before.
        const topAt = blockTopAt(members, z);
        if (!topAt) layPlaceSetting(shared, frames, z + blockHeight, out);
        else {
          const byTop = new Map<number, SeatFrame[]>();
          for (const f of frames) {
            const into = { x: f.origin.x + Math.cos((f.angleDeg * Math.PI) / 180) * PLACE_REACH_MM, y: f.origin.y + Math.sin((f.angleDeg * Math.PI) / 180) * PLACE_REACH_MM };
            const top = topAt(into);
            const list = byTop.get(top);
            if (list) list.push(f);
            else byTop.set(top, [f]);
          }
          for (const [top, list] of byTop) layPlaceSetting(shared, list, top, out);
        }
      }
    }

    dressingOf(doc, t, chipsOf, z + heightMm, author, out, spotsOf(t));
  }
}

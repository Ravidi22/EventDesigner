// A DRAWN FLOWER AREA (EVE-211): one outline on the floor or under the ceiling, filled with a catalog
// row's flowers. What makes a placement one is `Placement.flowerArea`; what makes a row one that may
// fill it, `appearance.arrangement.area` (an AREA MIX: its flowers are stems per m², its price per m²).
//
// Its m² are its outline's, read by `measure` (./measure.ts) as any outlined placement's. Its DENSITY
// changes the stems alone, never the m² and never a price (Ravid, 2026-12-29: "the price should be by
// the hand"), so nothing here is read by the quote.
//
// Every reader asks `densityOf`, which takes a stored value for what it may be: a sealed drawing is
// never rewritten, so a bad one in it is read as רגיל for good. `cleanFlowerAreas` cleans what is
// WRITTEN. Pure: no React, no catalog lookup. Run: npm run check:flower-area-model
import { AREA_MIX_CATEGORY, isAreaMix } from "@/lib/catalog/area-mix";
import { AREA_MIN_MM2 } from "@/lib/catalog/flower-cover";
import type { Product } from "@/lib/catalog/types";
import { carpetAreaMm2, carpetPolygon, carpetShape } from "@/lib/studio/cover";
import { outlineAreaMm2 } from "@/lib/studio/shaped-outline";
import type { DesignDocumentContent, FlowerArea, Placement, Point } from "./types";

export { AREA_MIX_CATEGORY, isAreaMix };

/** The least an area is, as every refusal says it: AREA_MIN_MM2 in words. */
export const AREA_MIN_WORDS = `${AREA_MIN_MM2 / 1e6} מ״ר`;

/** Whether a designer is offered an area mix at all. OFF until step 7 of the spec's §12, the studio's own
 *  tool: until something can draw an area, a mix would be a switch that leads nowhere. While it is off the
 *  drawer shows no switch, and everything WRITTEN loses the marks (`withAreaMix`, `cleanFlowerAreas`):
 *  every server action is a public endpoint. Reading and counting do not ask it.
 *
 *  ⚠ Turned off again after areas exist, it strips their marks for good, a drawing at a time as each is
 *  saved, and a mix's as its row is. To hide the feature later, hide the tool, not the writes. */
export const FLOWER_AREAS_OPEN: boolean = false;

export type FlowerDensity = "light" | "regular" | "dense";

/** What a density does to the mix's stems per m². */
export const DENSITY_FACTOR: Record<FlowerDensity, number> = { light: 0.6, regular: 1, dense: 1.5 };

/** Whether a placement is a flower area of this row: marked as one, its row a mix, with an outline to
 *  fill. Anything else marked is drawn and counted as the plain item its row is. */
export const isFlowerArea = (p: Placement, product: Parameters<typeof isAreaMix>[0]): boolean => !!p.flowerArea && isAreaMix(product) && !areaTooSmall(p);

/** An area as it may have been stored, made safe: a known density or none (רגיל). Undefined = no area. */
export function cleanFlowerArea(v: unknown): FlowerArea | undefined {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const { density } = v as { density?: unknown };
  return density === "light" || density === "dense" ? { density } : {};
}

/** How dense a placement's flowers are: רגיל for anything that is no area, whose value is unknown, or
 *  whose row is no mix. */
export function densityOf(p: Pick<Placement, "flowerArea">, isMix: boolean): FlowerDensity {
  return isMix ? (cleanFlowerArea(p.flowerArea)?.density ?? "regular") : "regular";
}

/** Whether an outline is too small to be an area, or is no shape at all (its corners on one line). The
 *  pen and the AI's tools refuse one; the cleaning below lets go of the mark. */
export const areaTooSmall = (p: Placement): boolean => {
  const mm2 = carpetAreaMm2(p);
  return mm2 === null || !(mm2 >= AREA_MIN_MM2);
};

/** The floor inside a closed outline as it is FILLED (even-odd, `insidePoly`'s rule), where no two of its
 *  sides cross: strips between its corners' heights, each the runs between every other side. */
function filledMm2(poly: readonly Point[]): number {
  const ys = [...new Set(poly.map((q) => q.y))].sort((a, b) => a - b);
  return ys.slice(1).reduce((sum, y1, i) => {
    const mid = (ys[i] + y1) / 2;
    const xs = poly.flatMap((a, k) => {
      const b = poly[(k + 1) % poly.length];
      return a.y > mid !== b.y > mid ? [a.x + ((mid - a.y) * (b.x - a.x)) / (b.y - a.y)] : [];
    }).sort((a, b) => a - b);
    return sum + (y1 - ys[i]) * xs.reduce((n, x, k) => n + (k % 2 ? x : -x), 0);
  }, 0);
}

/** How far one side must reach past another to be crossing it: two points meant to be one are a rounding
 *  error apart. Less on a small shape, whose whole width is not many times that. */
const TOUCH_MM = 1;

/** Whether two sides that are not neighbours cross by more than `tol`. (`selfIntersects`, lib/studio/geometry,
 *  has no such allowance: a corner laid ON a slanted side is over it or not as its last digit falls.) */
function sidesCross(poly: readonly Point[], tol: number): boolean {
  const n = poly.length;
  const sides = poly.map((a, i) => {
    const b = poly[(i + 1) % n];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { a, b, ux: (b.x - a.x) / l, uy: (b.y - a.y) / l, x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), y0: Math.min(a.y, b.y), y1: Math.max(a.y, b.y) };
  });
  type Side = (typeof sides)[number];
  const past = (s: Side, q: Point) => s.ux * (q.y - s.a.y) - s.uy * (q.x - s.a.x);
  const through = (s: Side, t: Side) => {
    const [d, e] = [past(s, t.a), past(s, t.b)];
    return d * e < 0 && Math.min(Math.abs(d), Math.abs(e)) > tol;
  };
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++) {
      const [s, t] = [sides[i], sides[j]];
      if ((i === 0 && j === n - 1) || s.x1 < t.x0 || t.x1 < s.x0 || s.y1 < t.y0 || t.y1 < s.y0) continue;
      if (through(s, t) && through(t, s)) return true;
    }
  return false;
}

/** The answer for an outline already asked about: it is asked at every step of a stretch and every save. */
const crossings = new WeakMap<object, { curves: unknown; crosses: boolean }>();

/** Whether an outline crosses itself, its curves followed: a figure eight has two sides to be inside of, so
 *  its m² are one number and its flowers another. A crossing AT a corner is none to `sidesCross`, so the two
 *  numbers are compared too; an outline that only touches itself (a ring drawn round a dance floor, in along
 *  a line and out along it) fills what it bills, and is an area. Read off the outline as it was DRAWN,
 *  before `sizeMm` stretches it: a stretch crosses nothing and uncrosses nothing, so it never changes the
 *  answer. The pen and the AI's tools refuse one as it is drawn; the cleaning below lets go of the mark and
 *  leaves the shape.
 *
 *  ⚠ Up to 0.2 s for 200 curved corners: ask once a shape is closed, never as the pointer moves. */
export const areaCrosses = (p: Placement): boolean => {
  if (!p.outline || p.outline.length < 3) return false;
  const hit = crossings.get(p.outline);
  if (hit && hit.curves === p.edgeCurves) return hit.crosses;
  const { sizeMm: _stretched, ...asDrawn } = p;
  void _stretched;
  const shape = carpetShape(asDrawn);
  const poly = shape ? carpetPolygon(shape) : [];
  const round = poly.reduce((sum, a, i) => sum + Math.hypot(poly[(i + 1) % poly.length].x - a.x, poly[(i + 1) % poly.length].y - a.y), 0);
  const tol = Math.min(TOUCH_MM, round * 2e-4);
  const crosses = poly.length > 2 && (sidesCross(poly, tol) || Math.abs(filledMm2(poly) - outlineAreaMm2(poly)) > Math.max(1, round * tol));
  crossings.set(p.outline, { curves: p.edgeCurves, crosses });
  return crosses;
};

/** The most corners an area's outline has, and the farthest it reaches either way: past any hall, and
 *  short of what would hang a browser. */
export const AREA_MAX_POINTS = 200;
export const AREA_MAX_MM = 200_000;

const okPoint = (v: unknown): v is Point => {
  const { x, y } = (v ?? {}) as Partial<Point>;
  return Number.isFinite(x) && Number.isFinite(y) && Math.abs(x!) <= AREA_MAX_MM && Math.abs(y!) <= AREA_MAX_MM;
};

/** Whether an area's outline, curves and size are ones the geometry can be handed, as a placement keeps them
 *  (centred on its box). The save drops the shape of one that is not, so whoever makes one asks first. */
export function soundOutline(p: Placement): boolean {
  const { outline, edgeCurves, sizeMm } = p;
  if (!Array.isArray(outline) || outline.length < 3 || outline.length > AREA_MAX_POINTS || !outline.every(okPoint)) return false;
  if (edgeCurves !== undefined && !(Array.isArray(edgeCurves) && edgeCurves.length <= outline.length && edgeCurves.every((c) => c === null || (typeof c === "object" && okPoint(c.c1) && okPoint(c.c2))))) return false;
  if (sizeMm === undefined) return true;
  return !!sizeMm && [sizeMm.widthMm, sizeMm.depthMm].every((v) => Number.isFinite(v) && v >= 0 && v <= AREA_MAX_MM);
}

/** One placement that says it is an area, made safe. An area is ONE, with no holes. A shape the geometry
 *  cannot be handed goes with the mark: left there, every reader of the plan would meet it. */
function cleanArea(p: Placement, open: boolean): Placement {
  const { flowerArea: stored, holes: _holes, ...rest } = p;
  void _holes;
  if (!soundOutline(p)) {
    const { outline: _outline, edgeCurves: _curves, sizeMm: _size, ...plain } = rest;
    void _outline;
    void _curves;
    void _size;
    return plain;
  }
  const flowerArea = open && !areaTooSmall(rest) && !areaCrosses(rest) ? cleanFlowerArea(stored) : undefined;
  if (!flowerArea) {
    const { flowerArea: _mark, ...plain } = p;
    void _mark;
    return plain;
  }
  return { ...rest, quantity: 1, flowerArea };
}

/** The drawing with every area in it clean, on its way to the database: a bad density let go of, and
 *  the mark with it where there is no area to fill (the item stays, a plain one). The SAME object when
 *  there was nothing to clean: an older drawing is written exactly as it was. `open`: see
 *  FLOWER_AREAS_OPEN; only the checks pass it. */
export function cleanFlowerAreas<T extends Pick<DesignDocumentContent, "placements">>(content: T, open: boolean = FLOWER_AREAS_OPEN): T {
  if (!Array.isArray(content.placements)) return content;
  let changed = false;
  const placements = content.placements.map((p) => {
    if (!p || typeof p !== "object" || !("flowerArea" in p)) return p;
    const sound = open && !("holes" in p) && p.quantity === 1 && soundOutline(p) && !areaTooSmall(p) && !areaCrosses(p);
    if (sound && JSON.stringify(cleanFlowerArea(p.flowerArea)) === JSON.stringify(p.flowerArea)) return p;
    changed = true;
    return cleanArea(p, open);
  });
  return changed ? { ...content, placements } : content;
}

// ── stems ──

/** Whole stems of a flower: `amount` m² (density counted) × its stems per m², rounded UP. */
export const wholeStems = (amount: number, perM2: number): number => Math.ceil(amount * perM2 - 1e-6);

/** A mix's density-weighted m² with `spare` more m² than the `planned` ones: the spare is as dense as
 *  the plan is. The packing list and the order both ask here, so they name one number. */
export const stemAmountWithSpare = (planned: number, weighted: number, spare: number): number => (planned > 0 ? (weighted * (planned + spare)) / planned : spare);

// ── the row, on save ──

/** What a save makes of a row that says it is an area mix: priced per m², no table garden, never
 *  standing on a table nor in a vase. The mark is dropped where the row cannot be one, and everywhere
 *  while no mix is offered (`open`, FLOWER_AREAS_OPEN; only the checks pass it). A composite's own drawing
 *  is cleaned with it. Any other row is the same object. The drawer and every server write that makes a
 *  row run it (lib/catalog/product-write.ts, the marketplace's copy, a studio joined to another). */
export function withAreaMix<P extends Pick<Product, "category" | "appearance" | "layer" | "priceUnit" | "categoryFields" | "composition">>(row: P, open: boolean = FLOWER_AREAS_OPEN): P {
  const composition = row.composition ? cleanFlowerAreas(row.composition, open) : row.composition;
  const p = composition === row.composition ? row : { ...row, composition };
  const arrangement = p.appearance?.arrangement;
  if (!p.appearance || !arrangement || typeof arrangement !== "object" || !("area" in arrangement)) return p;
  const { area: _area, ...rest } = arrangement;
  void _area;
  if (!open || !isAreaMix(p)) {
    const { arrangement: _old, ...look } = p.appearance;
    void _old;
    return { ...p, appearance: Object.keys(rest).length ? { ...look, arrangement: rest } : look };
  }
  const { bed: _bed, ...kept } = rest;
  void _bed;
  const { vessel: _vessel, ...categoryFields } = p.categoryFields ?? {};
  void _vessel;
  return { ...p, priceUnit: "m2", layer: p.layer === "table" ? "floor" : p.layer, categoryFields, appearance: { ...p.appearance, arrangement: { area: true, ...kept } } };
}

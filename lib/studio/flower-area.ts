// A drawn FLOWER AREA as every surface reads it (EVE-211): its shape, its flowers, its m², its height,
// what it is called, where its name goes and, under a ceiling, how high it hangs. The plan node, the
// placement map and the room ask here, so they never disagree. The stored data and the counts are
// lib/design-document/flower-area.ts's.
// Pure: no React, no catalog lookup. Run: npm run check:flower-area-look
import { flowerAreaSpecOf } from "@/lib/catalog/flower-spec";
import { insidePoly } from "@/lib/catalog/flower-cover";
import type { FlowerDrawSpec } from "@/lib/catalog/flower-draw";
import type { Product } from "@/lib/catalog/types";
import { placedHeightMm } from "@/lib/design-document/placed-size";
import { DENSITY_FACTOR, densityOf, isFlowerArea, type FlowerDensity } from "@/lib/design-document/flower-area";
import type { Placement, Point } from "@/lib/design-document/types";
import { carpetAreaMm2, carpetFootprint, carpetPolygon, carpetShape } from "./cover";
import type { Footprint } from "./footprint";
import { hangHeightOf, HANG_OPEN_SKY_MM } from "./hang";
import { labelAnchor } from "./label-anchor";

export const DENSITY_WORD: Record<FlowerDensity, string> = { light: "דליל", regular: "רגיל", dense: "צפוף" };

/** The least an area is built high, mm: a row with no height is still a bed of flowers. */
const LEAST_HIGH_MM = 60;
const NO_HEIGHT_MM = 300;

export interface FlowerAreaView {
  footprint: Footprint;
  spec: FlowerDrawSpec;
  mm2: number;
  /** The garden's height, or how far the layer comes down from the ceiling. */
  heightMm: number;
  density: FlowerDensity;
  name: string;
}

/** The last view of each area's flowers. A drag asks for one every frame, and nothing in it changes: the
 *  SAME object back is what lets the plan keep thousands of drawn petals (components/flower-area-mark.tsx). */
const views = new WeakMap<FlowerDrawSpec, { key: string; view: FlowerAreaView }>();

/** What `p` looks like as an area of `product`, or null when it is not one. The same object while nothing
 *  in it changed: neither its place nor its turn is part of it. */
export function flowerAreaOf(p: Placement, product: Product | undefined, shade?: string): FlowerAreaView | null {
  if (!product || !isFlowerArea(p, product)) return null;
  const shape = carpetShape(p);
  if (!shape) return null;
  const density = densityOf(p, true);
  const footprint = carpetFootprint(shape);
  // Twice the stems stand 1/√2 as far apart.
  const spec = flowerAreaSpecOf(product, footprint, p.id, 1 / Math.sqrt(DENSITY_FACTOR[density]), shade);
  const view: FlowerAreaView = {
    footprint,
    spec,
    mm2: carpetAreaMm2(p) ?? 0,
    heightMm: Math.max(LEAST_HIGH_MM, placedHeightMm(p, product) || NO_HEIGHT_MM),
    density,
    name: product.name,
  };
  const key = JSON.stringify([footprint, view.mm2, view.heightMm, density]);
  const last = views.get(spec);
  if (last?.key === key) return last.view;
  views.set(spec, { key, view });
  return view;
}

/** "12.4 מ״ר": to one decimal, as an area is spoken of; the quote keeps two. */
export const areaSizeWords = (mm2: number): string => `${Math.round(mm2 / 1e5) / 10} מ״ר`;

/** A point of the area's own frame where it lies on the plan. */
function onPlan(p: Placement, q: Point): Point {
  const s = p.scale || 1;
  const [x, y] = [(p.mirrored ? -q.x : q.x) * s, q.y * s];
  const t = ((p.rotation || 0) * Math.PI) / 180;
  return { x: p.position.x + x * Math.cos(t) - y * Math.sin(t), y: p.position.y + x * Math.sin(t) + y * Math.cos(t) };
}

/** The area's outline on the plan, curves sampled. */
export function areaOutline(p: Placement): Point[] {
  const shape = carpetShape(p);
  return shape ? carpetPolygon(shape).map((q) => onPlan(p, q)) : [];
}

/** Where its name goes: the roomiest point inside it, on the plan. */
export function areaLabelPoint(p: Placement): Point {
  const shape = carpetShape(p);
  return shape ? onPlan(p, labelAnchor(carpetFootprint(shape))) : p.position;
}

/** The corners the crew marks on the floor to hang a ceiling area from: the drawn ones of a straight
 *  outline of a few, else the points farthest out each way. */
const MARKED_CORNERS = 8;
export function areaCorners(p: Placement): Point[] {
  const shape = carpetShape(p);
  if (!shape) return [];
  if (shape.outline.length <= MARKED_CORNERS && !shape.edgeCurves?.some(Boolean)) return shape.outline.map((q) => onPlan(p, q));
  const ring = areaOutline(p);
  const far = [(q: Point) => q.x, (q: Point) => q.y, (q: Point) => -q.x, (q: Point) => -q.y].map((by) => ring.reduce((a, b) => (by(b) > by(a) ? b : a)));
  return far.filter((q, i) => far.indexOf(q) === i);
}

/** How a ceiling area hangs: its underside above the floor, and the LOWEST roof over any of it (null = open
 *  sky). With no height typed it lies against the ceiling, and it never reaches through one. */
export function areaHangOf(p: Placement, product: Product | undefined, heightMm: number, roofAt: (q: Point) => number | null): { zMm: number; roofMm: number | null } {
  const roofs = [...areaOutline(p), areaLabelPoint(p)].map(roofAt).filter((v): v is number => v !== null && v > 0);
  const typed = hangHeightOf(p, product);
  if (roofs.length === 0) return { zMm: typed ?? HANG_OPEN_SKY_MM, roofMm: null };
  const roofMm = Math.min(...roofs);
  return { zMm: Math.max(0, Math.min(typed ?? Infinity, roofMm - heightMm)), roofMm };
}

/** A name of `chars` letters inside the area at its roomiest point, in the area's own frame: how big its
 *  type may be between `least` and `most`, upright whatever the area's turn, or null when it does not fit
 *  in `lines` lines, or a point of its box is not `clear` (asked in the room's frame). */
export function areaNameFit(p: Placement, chars: number, lines: number, least: number, most: number, clear: (corner: Point) => boolean = () => true): { x: number; y: number; size: number } | null {
  const shape = carpetShape(p);
  if (!shape) return null;
  const at = labelAnchor(carpetFootprint(shape));
  const ring = carpetPolygon(shape);
  const s = p.scale || 1;
  const t = (-(p.rotation || 0) * Math.PI) / 180;
  for (let size = most; size >= least; size *= 0.85) {
    const w = (chars * 0.52 + 0.8) * size;
    const h = (lines * 1.25 + 0.3) * size;
    const box = [-1, -0.5, 0, 0.5, 1].flatMap((u) => [-1, 0, 1].map((v) => {
      const [x, y] = [(u * w) / 2 / s, (v * h) / 2 / s];
      const [rx, ry] = [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)];
      return { x: at.x + (p.mirrored ? -rx : rx), y: at.y + ry };
    }));
    if (box.every((q) => insidePoly(ring, q.x, q.y) && clear(onPlan(p, q)))) return { ...at, size };
  }
  return null;
}

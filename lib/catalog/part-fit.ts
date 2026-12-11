// THE ITEM GROWS TO FIT ITS TYPED PARTS (plan docs/superpowers/plans/2026-12-11-part-shapes-3-sizes.md
// Task 4, decision S4). A part's size is absolute millimetres (./part-sizes.ts), so a body typed 60 cm
// is 60 cm in a 50 cm candlestick — and the row's own `dimensions` (the plan symbol, the footprint, the
// hang, the quote's line) would still say 50. `fitDimensions` says how far they must GROW so the sized
// build fits: the row built in the shape editor's own room (lib/scene/item-scene.ts) with its forms and
// sizes, and with its forms and NO sizes; where the first is bigger on an axis, that axis grows by the
// excess, and again from there (the recipe lays the untyped parts out afresh at the new size).
//
// Growth comes from SIZES only: a drawn form (a fraction of its chord) re-lays with the size and could
// never converge, so a form alone grows nothing — type the reach to make it count. A smaller size never
// shrinks the item. A candlestick's candle is CandleSpec's (S6, ruling R1), not `sizes`, and is not
// fitted here. Pure: no React, no three, no price. Run: npm run check:part-fit
import { grounded, solidsOf } from "@/lib/build-sheet/solids";
import { itemScene } from "@/lib/scene/item-scene";
import { footprintBounds, resolveFootprint, roundSizeMm, rowShapeDims } from "@/lib/studio/footprint";
import { usesDiameter, type MapAppearance, type Product } from "./types";

/** The most times the row is re-laid at its grown size. */
export const FIT_ROUNDS = 5;
/** An axis grows only when the sized build passes the plain one by at least this (mm) — less is the
 *  arithmetic's dust, and rounding it up would grow the item a whole centimetre for nothing. */
const GROW_MM = 1;

interface Extent {
  x: number;
  y: number;
  z: number;
}

/** The built item's extents in its room — the union of every solid's box — or null when the room
 *  holds nothing of it (or nothing finite). */
function extentOf(product: Product, shadeId: string | undefined): Extent | null {
  const solids = grounded(solidsOf(itemScene(product, shadeId).scene));
  if (!solids.length) return null;
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const s of solids) {
    for (const k of ["x", "y", "z"] as const) {
      min[k] = Math.min(min[k], s.box.min[k]);
      max[k] = Math.max(max[k], s.box.max[k]);
    }
  }
  const e = { x: max.x - min.x, y: max.y - min.y, z: max.z - min.z };
  return Number.isFinite(e.x) && Number.isFinite(e.y) && Number.isFinite(e.z) ? e : null;
}

/** The row with its forms and without its sizes — the baseline the growth is measured against. */
function withoutSizes(product: Product): Product {
  const appearance = { ...product.appearance } as MapAppearance;
  delete appearance.sizes;
  return { ...product, appearance };
}

/** Up to the whole centimetre (a float's dust below one is not a centimetre more). */
const upToCm = (mm: number) => Math.ceil(mm / 10 - 1e-6) * 10;

/** The dimensions the row must GROW to so its typed sizes fit (S4), or null when they fit: built with
 *  its forms and sizes, and with its forms and no sizes (lib/scene/item-scene.ts itemScene → lib/build-
 *  sheet/solids.ts solidsOf, the union of every solid's box); each axis that is bigger with the sizes grows
 *  by the excess; again from there, at most FIT_ROUNDS times or until no axis grows ≥ 1 mm; up to whole
 *  cm. Width ↔ x, depth ↔ y, height ↔ z; a round row (usesDiameter) grows its diameter by the larger of
 *  x and y. Never smaller than the row's own. */
export function fitDimensions(product: Product, shadeId?: string): Product["dimensions"] | null {
  const sizes = product.appearance?.sizes;
  if (!sizes || !Object.keys(sizes).length) return null;
  const own = product.dimensions;
  if (!(own.heightMm > 0)) return null;
  try {
    const { shape } = rowShapeDims(product);
    // A round row is one number across; a square one side (width = depth, SH-11); anything else its
    // width and depth apart. What the row does not say is read off the footprint it is drawn as.
    const across = usesDiameter(shape) ? "round" : shape === "square" ? "square" : "apart";
    let box: { w: number; h: number } | undefined;
    const drawn = () => (box ??= footprintBounds(resolveFootprint(product)));
    let w = across === "round" ? (roundSizeMm(shape, own) ?? drawn().w) : across === "square" ? (own.diameterMm || own.widthMm || own.depthMm || drawn().w) : (own.widthMm ?? drawn().w);
    let d = across === "apart" ? (own.depthMm ?? drawn().h) : w;
    let h = own.heightMm;
    const grew = { w: false, d: false, h: false };
    const dimsOf = (): Product["dimensions"] => {
      if (across === "round") return { ...own, diameterMm: w, heightMm: h };
      if (across === "square") {
        const next = { ...own, widthMm: w, depthMm: w, heightMm: h };
        delete next.diameterMm; // a square reads a diameter first (squareSide) — a stale one would hold it
        return next;
      }
      return { ...own, widthMm: w, depthMm: d, heightMm: h };
    };
    const bare = withoutSizes(product);
    for (let round = 0; round < FIT_ROUNDS; round++) {
      const dimensions = dimsOf();
      const sized = extentOf({ ...product, dimensions }, shadeId);
      const plain = extentOf({ ...bare, dimensions }, shadeId);
      if (!sized || !plain) return null;
      const ex = { x: sized.x - plain.x, y: sized.y - plain.y, z: sized.z - plain.z };
      // A round or square row is one number across: it grows by the larger of x and y.
      const gx = across === "apart" ? ex.x : Math.max(ex.x, ex.y);
      const gy = across === "apart" ? ex.y : 0;
      if (gx >= GROW_MM) {
        w += gx;
        grew.w = true;
      }
      if (gy >= GROW_MM) {
        d += gy;
        grew.d = true;
      }
      if (ex.z >= GROW_MM) {
        h += ex.z;
        grew.h = true;
      }
      if (across !== "apart") d = w;
      if (gx < GROW_MM && gy < GROW_MM && ex.z < GROW_MM) break;
    }
    if (!grew.w && !grew.d && !grew.h) return null;
    if (grew.w) w = upToCm(w);
    if (grew.d) d = upToCm(d);
    if (across !== "apart") d = w;
    if (grew.h) h = upToCm(h);
    const out = dimsOf();
    return Object.values(out).every((v) => v === undefined || Number.isFinite(v)) ? out : null;
  } catch {
    // The editor asks on every size edit: a row the room cannot build grows nothing, never a throw.
    return null;
  }
}

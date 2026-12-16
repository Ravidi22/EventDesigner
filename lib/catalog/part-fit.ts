// THE ITEM GROWS TO FIT ITS TYPED PARTS (plan docs/superpowers/plans/2026-12-11-part-shapes-3-sizes.md
// Task 4, decision S4, rulings R12 and R19). A part's size is absolute millimetres (./part-sizes.ts), so a
// body typed 60 cm is 60 cm in a 50 cm candlestick — and the row's own `dimensions` (the plan symbol, the
// footprint, the hang, the quote's line) would still say 50. `fitDimensions` says what they must GROW to
// so the sized build fits: the row built ONCE at its own dimensions in the shape editor's own room
// (lib/scene/item-scene.ts) AFTER the edit and BEFORE it; an axis grows by what THIS edit added there
// (R19). The designer typed ONE part, so the item is not re-laid at the new size (R12): re-laying would
// scale every untyped part with it, until the recipe's own part matched the typed one.
//
// By what this edit added (R19): after a height growth the recipe re-lays its untyped parts at the new
// box, so the build can stand taller than its figure (R12's accepted cost). Measured against the build
// with NO sizes, every later edit — a cup's ⌀ — would read that overhang as new and grow the item again,
// a ratchet to the fixed point R12 removed. Measured against the build BEFORE the edit, an axis grows only
// by `after − max(before, own)`; an overhang that was there before the edit is never absorbed.
//
// Growth comes from SIZES — and a level's typed ⌀ or height (סידור, ./arrange-edit.ts) — only: the build
// before the edit has the same forms, so a drawn form past the
// box, or a holder-only candle above the height, grows nothing (type the reach to make a drawn arm
// count). With no `before` given, the edit is taken to have added every size (the row with its forms and
// no sizes is the before). A smaller size never shrinks the item. A candlestick's candle is CandleSpec's (S6, ruling R1), not
// `sizes`, and is not fitted here. Pure: no React, no three, no price. Run: npm run check:part-fit
import { grounded, solidsOf } from "@/lib/build-sheet/solids";
import { itemScene } from "@/lib/scene/item-scene";
import { footprintBounds, resolveFootprint, roundSizeMm, rowShapeDims } from "@/lib/studio/footprint";
import { usesDiameter, type MapAppearance, type Product } from "./types";

/** An axis grows only when the sizes make the build bigger than without them by at least this (mm) —
 *  less is the arithmetic's dust, and rounding it up would grow the item a whole centimetre for nothing. */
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

/** The row with its forms and without its sizes or levels — the default "before": every size and every
 *  level is this edit's. */
function withoutSizes(product: Product): Product {
  const appearance = { ...product.appearance } as MapAppearance;
  delete appearance.sizes;
  delete appearance.arrange;
  return { ...product, appearance };
}

/** Up to the whole centimetre (a float's dust below one is not a centimetre more). */
const upToCm = (mm: number) => Math.ceil(mm / 10 - 1e-6) * 10;

/** The dimensions the row must GROW to so its typed sizes fit (S4, R12, R19), or null when they fit.
 *  `product` is the row AFTER the edit, `before` the row before it (default: the same row with its forms
 *  and no sizes); both are built ONCE at `product`'s dimensions (lib/scene/item-scene.ts itemScene →
 *  lib/build-sheet/solids.ts solidsOf, the union of every solid's box). An axis grows only where
 *  after − max(before, own) ≥ 1 mm, to own + that much, up to whole cm; every other axis keeps the row's
 *  own, to the digit — never smaller. Width ↔ x, depth ↔ y, height ↔ z; a round row (usesDiameter)
 *  grows its diameter, and a square its one side, by the larger of x and y. Null when nothing grows, and
 *  when the row cannot be built (never a throw). */
export function fitDimensions(product: Product, shadeId?: string, before?: Product): Product["dimensions"] | null {
  const sizes = product.appearance?.sizes;
  // A level's ⌀ or height (סידור, plan 2026-12-16 part shapes 6 L9) grows the item as a size does — the
  // editor asks only when one of those was typed (./arrange-edit.ts).
  const arrange = product.appearance?.arrange;
  if ((!sizes || !Object.keys(sizes).length) && (!arrange || !Object.keys(arrange).length)) return null;
  const own = product.dimensions;
  if (!(own.heightMm > 0)) return null;
  try {
    const after = extentOf(product, shadeId);
    // Before the edit, at the SAME dimensions: only what this edit added can grow the item (R19).
    const prior = extentOf({ ...(before ?? withoutSizes(product)), dimensions: own }, shadeId);
    if (!after || !prior) return null;
    const { shape } = rowShapeDims(product);
    // A round row is one number across; a square one side (width = depth, SH-11); anything else its
    // width and depth apart. What the row does not say is read off the footprint it is drawn as.
    const across = usesDiameter(shape) ? "round" : shape === "square" ? "square" : "apart";
    let box: { w: number; h: number } | undefined;
    const drawn = () => (box ??= footprintBounds(resolveFootprint(product)));
    /** The axis's new size: the row's own plus what this edit added past both the row's own and the
     *  build before it, up to whole cm; else undefined (the axis keeps the row's own). With no earlier
     *  overhang (before ≤ own) that is the sized build's extent, R12's number. */
    const grown = (ownMm: number, afterMm: number, beforeMm: number) => {
      const added = afterMm - Math.max(beforeMm, ownMm);
      return added >= GROW_MM ? upToCm(ownMm + added) : undefined;
    };
    const z = grown(own.heightMm, after.z, prior.z);
    let out: Product["dimensions"];
    if (across === "apart") {
      const x = grown(own.widthMm ?? drawn().w, after.x, prior.x);
      const y = grown(own.depthMm ?? drawn().h, after.y, prior.y);
      if (x === undefined && y === undefined && z === undefined) return null;
      out = { ...own, ...(x !== undefined ? { widthMm: x } : {}), ...(y !== undefined ? { depthMm: y } : {}), ...(z !== undefined ? { heightMm: z } : {}) };
    } else {
      const ownAcross = across === "round" ? (roundSizeMm(shape, own) ?? drawn().w) : own.diameterMm || own.widthMm || own.depthMm || drawn().w;
      const xy = grown(ownAcross, Math.max(after.x, after.y), Math.max(prior.x, prior.y));
      if (xy === undefined && z === undefined) return null;
      out = { ...own, ...(z !== undefined ? { heightMm: z } : {}) };
      if (xy !== undefined && across === "round") out.diameterMm = xy;
      if (xy !== undefined && across === "square") {
        out.widthMm = xy;
        out.depthMm = xy;
        delete out.diameterMm; // a square reads a diameter first (squareSide) — a stale one would hold it
      }
    }
    return Object.values(out).every((v) => v === undefined || Number.isFinite(v)) ? out : null;
  } catch {
    // The editor asks on every size edit: a row the room cannot build grows nothing, never a throw.
    return null;
  }
}

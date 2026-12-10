// THE LINE DRAWINGS — the item's solids (./solids.ts) seen from the front, the side, above, and in
// isometric, as an IKEA sheet or a workshop drawing shows them: ink outlines on white, the nearer part
// hiding the farther, no shading.
//
// Each solid becomes a SILHOUETTE — the union of its pieces (a hull per convex cloud, a polygon per
// face), every polygon wound the same way so a non-zero fill is their union — and the rims that look at
// the viewer (a seat's top seen from above or in isometric). The drawing paints solids back to front,
// each as an ink stroke twice the line then a white fill over it: the fill eats the inner half of the
// stroke and every seam between its own pieces, so what is left is the solid's outline, drawn over
// whatever stood behind it (hidden lines removed by painting).
//
// European (ISO first-angle) projection: the view from the LEFT stands to the right of the front, the
// view from ABOVE under it. View coordinates are item mm, X to the right, Y DOWN the page.
//
// PURE. Run: npm run check:build-sheet
import type { Rim, Solid, V3 } from "./solids";

export type ViewName = "front" | "side" | "top" | "iso";

interface ViewDef {
  /** Screen right, screen down (both unit, world). */
  right: V3;
  down: V3;
  /** Toward the eye — larger is nearer. */
  eye: V3;
}

const n3 = (x: number, y: number, z: number): V3 => {
  const l = Math.hypot(x, y, z) || 1;
  return { x: x / l, y: y / l, z: z / l };
};

export const VIEWS: Record<ViewName, ViewDef> = {
  // Seen from the front (+y), the item's right on the right.
  front: { right: n3(1, 0, 0), down: n3(0, 0, -1), eye: n3(0, 1, 0) },
  // Seen from its LEFT (−x): its front (+y) on the right.
  side: { right: n3(0, 1, 0), down: n3(0, 0, -1), eye: n3(-1, 0, 0) },
  // From above, its front toward the bottom of the page.
  top: { right: n3(1, 0, 0), down: n3(0, 1, 0), eye: n3(0, 0, 1) },
  // From front-right, above: the isometric of an assembly sheet.
  iso: { right: n3(1, -1, 0), down: n3(1, 1, -2), eye: n3(1, 1, 1) },
};

export interface P2 {
  x: number;
  y: number;
}

const dot = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z;

/** Snapped to a thousandth of a mm: a point a hair either side of an axis (±1e-15) would otherwise
 *  sort out of order in the hull and lose a corner (a ring seen edge-on lost its top at its middle). */
const snap = (n: number) => Math.round(n * 1000) / 1000;
export const project = (view: ViewName, p: V3): P2 => {
  const d = VIEWS[view];
  return { x: snap(dot(p, d.right)), y: snap(dot(p, d.down)) };
};
export const depthOf = (view: ViewName, p: V3): number => dot(p, VIEWS[view].eye);

/** The convex hull of points, counter-clockwise in a y-down frame's arithmetic (monotone chain). */
export function hull2(pts: P2[]): P2[] {
  const ps = pts.slice().sort((a, b) => a.x - b.x || a.y - b.y);
  if (ps.length < 3) return ps;
  const cross = (o: P2, a: P2, b: P2) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: P2[] = [];
  for (const p of ps) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 1e-9) lower.pop();
    lower.push(p);
  }
  const upper: P2[] = [];
  for (let i = ps.length - 1; i >= 0; i--) {
    const p = ps[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 1e-9) upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

export const area2 = (poly: P2[]): number => {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
};

/** One solid as a view draws it. */
export interface Silhouette {
  /** The solid's index in the sheet's list. */
  index: number;
  /** Polygons all wound one way: their non-zero fill is the solid's outline. */
  polys: P2[][];
  /** Edge loops that face the viewer, drawn thin over the fill. */
  rims: { pts: P2[]; open?: boolean }[];
  depth: number;
  organic: boolean;
}

const MIN_AREA = 0.05; // mm² — a face seen edge-on adds nothing to the fill

function silhouetteOf(view: ViewName, s: Solid, index: number, offset?: V3): Silhouette {
  const d = VIEWS[view];
  const at = (p: V3) => project(view, offset ? { x: p.x + offset.x, y: p.y + offset.y, z: p.z + offset.z } : p);
  const polys: P2[][] = [];
  const wind = (poly: P2[]) => {
    const a = area2(poly);
    if (Math.abs(a) < MIN_AREA) return;
    polys.push(a < 0 ? poly.slice().reverse() : poly);
  };
  for (const h of s.hulls) wind(hull2(h.map(at)));
  for (const f of s.faces) wind(f.map(at));
  const rims = s.rims.filter((r: Rim) => dot(r.normal, d.eye) > 0.08).map((r) => ({ pts: r.pts.map(at), ...(r.open ? { open: true } : {}) }));
  const c = { x: (s.box.min.x + s.box.max.x) / 2, y: (s.box.min.y + s.box.max.y) / 2, z: (s.box.min.z + s.box.max.z) / 2 };
  return { index, polys, rims, depth: depthOf(view, offset ? { x: c.x + offset.x, y: c.y + offset.y, z: c.z + offset.z } : c), organic: s.organic };
}

/** Every solid of `solids` seen in `view`, back to front (paint in this order). `offsets` moves solids
 *  apart (the exploded view), by index. `only` keeps those indices. */
export function viewOf(view: ViewName, solids: readonly Solid[], opts: { offsets?: (V3 | undefined)[]; only?: number[] } = {}): Silhouette[] {
  const keep = opts.only ? new Set(opts.only) : null;
  const out: Silhouette[] = [];
  solids.forEach((s, i) => {
    if (keep && !keep.has(i)) return;
    const sil = silhouetteOf(view, s, i, opts.offsets?.[i]);
    if (sil.polys.length) out.push(sil);
  });
  return out.sort((a, b) => a.depth - b.depth);
}

/** The 2D box round silhouettes. */
export function boundsOf(sils: readonly Silhouette[]): { minX: number; minY: number; maxX: number; maxY: number } {
  const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const s of sils)
    for (const poly of s.polys)
      for (const p of poly) {
        b.minX = Math.min(b.minX, p.x);
        b.minY = Math.min(b.minY, p.y);
        b.maxX = Math.max(b.maxX, p.x);
        b.maxY = Math.max(b.maxY, p.y);
      }
  if (!Number.isFinite(b.minX)) return { minX: 0, minY: 0, maxX: 1, maxY: 1 };
  return b;
}

/** Polygons as one SVG path, through `map` (item mm → paper mm). */
export function pathOf(polys: readonly P2[][], map: (p: P2) => P2, close = true): string {
  return polys
    .map((poly) =>
      poly
        .map((p, i) => {
          const q = map(p);
          return `${i ? "L" : "M"}${q.x.toFixed(2)} ${q.y.toFixed(2)}`;
        })
        .join("") + (close ? "Z" : ""),
    )
    .join("");
}

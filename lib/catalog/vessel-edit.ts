// A vessel's own lines, read the one way the room reads them (plan docs/superpowers/plans/
// 2026-12-16-part-shapes-7-lamp-chair-vase.md, G11): where its inner FLOOR stands, and so whether it has a
// FOOT — the solid below the floor, split out of the body's one lathe where the row asks something of it.
//
// A vessel's outline here is its outer line as lib/scene/items.ts vaseBody lathes it: [r, z] pairs, bottom
// to top, as shares of its radius and height. lib/scene reads the floor through `vesselFloor` (its
// `vesselInside`), so the inside the room builds and the foot the editor offers stand on one floor.
//
// Pure: no React, no three, no price. Run: npm run check:vessel-edit

/** A vessel has a FOOT when its inner floor stands at least this share of its height up (G11): 44 of the 78
 *  traced vases; the flat-bottomed 34 (a cylinder's 0.05–0.09, an open sleeve) have none. */
export const FOOT_SHARE = 0.12;

/** What decides a vessel's floor, as its glass says it (lib/catalog/glass.ts GlassSpec): open all the way
 *  down, an explicit floor (a share of the height), the wall's thickness as a share of the radius. */
export interface FloorOpts {
  openBottom?: boolean;
  floorZ?: number;
  wallShare?: number;
}

/** The wall a vessel's inside stands in from its outside by, as a share of its radius, absent its glass's. */
export const DEFAULT_WALL_SHARE = 0.04;

/**
 * The height of a vessel's inner floor (in `outer`'s units), or null where it has none: open all the way
 * down (a hurricane sleeve), or a top that closes (a ball, a lid — no opening, no inside). An explicit
 * `floorZ` (a share of the height, held to 0.02–0.95) wins; else a solid STEM is found — a pinch no wider
 * than max(2.2 walls, 0.22) between 14 % up and 12 % under the top with a foot at least 1.45 × as wide
 * below it — and the floor laid 2 % above it, so a footed goblet, a wine glass or a cake stand never
 * hollows out its stem; else the floor is a thick bottom, max(3 %, 8 %) of the height up.
 */
export function vesselFloor(outer: readonly (readonly [number, number])[], opts: FloorOpts = {}): number | null {
  const WALL = opts.wallShare ?? DEFAULT_WALL_SHARE;
  const top = outer[outer.length - 1];
  if (!top || top[0] <= WALL * 1.5 || opts.openBottom) return null;
  const zLow = outer[0][1];
  const zTop = top[1];
  const span = Math.max(1e-6, zTop - zLow);
  if (opts.floorZ !== undefined) return zLow + span * Math.max(0.02, Math.min(0.95, opts.floorZ));
  const minStemR = Math.max(WALL * 2.2, 0.22);
  for (let i = outer.length - 1; i >= 1; i--) {
    const [r, z] = outer[i];
    if (r <= minStemR && z > zLow + span * 0.14 && z < zTop - span * 0.12) {
      // A pinch is a stem only with a wider foot below it.
      if (outer.slice(0, i).some(([rb]) => rb > r * 1.45)) return z + span * 0.02;
    }
  }
  return zLow + Math.max(0.03, span * 0.08);
}

/** Where a vessel's foot ends and its body begins (G11): the floor's height, where it stands at least
 *  FOOT_SHARE of the height up — else null (a flat bottom, an open sleeve, a closed top: no foot). */
export function footSeam(outer: readonly (readonly [number, number])[], opts: FloorOpts = {}): number | null {
  const floor = vesselFloor(outer, opts);
  if (floor === null) return null;
  const zLow = outer[0][1];
  const span = outer[outer.length - 1][1] - zLow;
  return span > 0 && (floor - zLow) / span >= FOOT_SHARE - 1e-9 ? floor : null;
}

/** The radius of the line `pts` ([r, z], bottom to top) at height z — read piecewise straight, as a lathe
 *  is drawn; the first point's below it, the last's above. */
export function radiusOnLine(pts: readonly (readonly [number, number])[], z: number): number {
  for (let i = 1; i < pts.length; i++) {
    const [r0, z0] = pts[i - 1];
    const [r1, z1] = pts[i];
    if (z >= Math.min(z0, z1) - 1e-9 && z <= Math.max(z0, z1) + 1e-9) {
      const t = Math.abs(z1 - z0) > 1e-9 ? (z - z0) / (z1 - z0) : 1;
      return r0 + (r1 - r0) * Math.max(0, Math.min(1, t));
    }
  }
  return z <= (pts[0]?.[1] ?? 0) ? (pts[0]?.[0] ?? 0) : (pts[pts.length - 1]?.[0] ?? 0);
}

/**
 * A vessel's outer line cut at the height `seam` (G11): the FOOT, from the bottom up to a ring at the seam,
 * and the BODY, from that same ring up to the lip — every point kept on its side, the ring read off the
 * line where it crosses the seam, so the two together draw exactly the line they were cut from. Null
 * where the line never crosses the seam strictly between its ends.
 */
export function splitAtSeam(pts: readonly (readonly [number, number])[], seam: number): { foot: [number, number][]; body: [number, number][] } | null {
  // The last point under the seam: the line runs up, so the foot is every point to it.
  let k = -1;
  for (let i = 0; i < pts.length; i++) if (pts[i][1] < seam - 1e-9) k = i;
  if (k < 0 || k >= pts.length - 1 || !(pts[pts.length - 1][1] > seam + 1e-9)) return null;
  // A line that rises past the seam and comes back under it is no foot below a body.
  if (pts.slice(0, k + 1).some((p) => p[1] > seam + 1e-9)) return null;
  const [r0, z0] = pts[k];
  const [r1, z1] = pts[k + 1];
  const ring: [number, number] = [z1 - z0 > 1e-9 ? r0 + ((r1 - r0) * (seam - z0)) / (z1 - z0) : r1, seam];
  const at = (p: readonly [number, number]): [number, number] => [p[0], p[1]];
  // A point already ON the seam is the ring itself.
  const onSeam = Math.abs(z1 - seam) <= 1e-9;
  return {
    foot: [...pts.slice(0, k + 1).map(at), onSeam ? at(pts[k + 1]) : ring],
    body: onSeam ? pts.slice(k + 1).map(at) : [ring, ...pts.slice(k + 1).map(at)],
  };
}

/** The share of the height a vessel's floor stands at (vesselFloor), or undefined where it has none — what a
 *  vessel reshaped by a form is HELD to (G12): its floor stays where it was built, whatever the new line. */
export function floorShare(outer: readonly (readonly [number, number])[], opts: FloorOpts = {}): number | undefined {
  const floor = vesselFloor(outer, opts);
  if (floor === null) return undefined;
  const zLow = outer[0][1];
  const span = outer[outer.length - 1][1] - zLow;
  return span > 0 ? (floor - zLow) / span : undefined;
}

/** A unit side outline (a form's points: r 1 = the part's widest, z 0 → 1 its height, bottom to top). */
type Unit = readonly { r: number; z: number }[];

/**
 * A vessel's outer line with its body's and its foot's forms LAID in (G12, the recipe's — lib/scene/items.ts
 * vaseBody): each form drawn in its part's envelope AS BUILT — the body from the seam (the floor; the bottom
 * where it has no foot) to the lip, the foot from the bottom to the seam, r 1 = that part's widest as built —
 * and the two joined at the seam: on one ring where they meet, a ledge between their two rings where they do
 * not. A foot's form on a vessel with no foot (`seam` null) lays nothing. `line` is as vesselFloor reads it.
 */
export function laidVessel(line: readonly (readonly [number, number])[], seam: number | null, body: Unit | null, foot: Unit | null): [number, number][] {
  const cut = seam !== null ? splitAtSeam(line, seam) : null;
  const bodyLine: [number, number][] = cut ? cut.body : line.map((p) => [p[0], p[1]]);
  const lay = (form: Unit, part: readonly [number, number][]): [number, number][] => {
    const z0 = part[0][1];
    const z1 = part[part.length - 1][1];
    const widest = Math.max(...part.map((p) => p[0]));
    return form.map((p) => [p.r * widest, z0 + p.z * (z1 - z0)]);
  };
  const b = body && body.length >= 2 ? lay(body, bodyLine) : bodyLine;
  if (!cut) return b;
  const f = foot && foot.length >= 2 ? lay(foot, cut.foot) : cut.foot;
  const last = f[f.length - 1];
  return Math.abs(last[0] - b[0][0]) < 1e-9 && Math.abs(last[1] - b[0][1]) < 1e-9 ? [...f, ...b.slice(1)] : [...f, ...b];
}

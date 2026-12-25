// A vessel's own lines, read the one way the room reads them (plan docs/superpowers/plans/
// 2026-12-16-part-shapes-7-lamp-chair-vase.md, G11): where its inner FLOOR stands, and so whether it has a
// FOOT — the solid below the floor, split out of the body's one lathe where the row asks something of it.
// And how its foot is laid where the row types it (G13): its height and ⌀ in the line (sizedVessel), and the
// item's height moved by the same Δ so the body keeps its own (vesselHeightEdit).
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
  return stemFloor(outer, WALL) ?? zLow + Math.max(0.03, span * 0.08);
}

/**
 * The floor over a solid STEM in `outer` (vesselFloor's stem rule, alone): its highest pinch no wider than
 * max(2.2 walls, 0.22) between 14 % up and 12 % under the top with a foot at least 1.45 × as wide below it,
 * and 2 % of the height over it — or null where the line draws no stem. What a body's new line lifts its
 * held floor by (G12, lib/scene/items.ts vaseBody): a stem it draws stays solid.
 */
export function stemFloor(outer: readonly (readonly [number, number])[], wallShare = DEFAULT_WALL_SHARE): number | null {
  if (outer.length < 2) return null;
  const zLow = outer[0][1];
  const zTop = outer[outer.length - 1][1];
  const span = Math.max(1e-6, zTop - zLow);
  const minStemR = Math.max(wallShare * 2.2, 0.22);
  for (let i = outer.length - 1; i >= 1; i--) {
    const [r, z] = outer[i];
    if (r <= minStemR && z > zLow + span * 0.14 && z < zTop - span * 0.12) {
      // A pinch is a stem only with a wider foot below it.
      if (outer.slice(0, i).some(([rb]) => rb > r * 1.45)) return z + span * 0.02;
    }
  }
  return null;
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
 * line where it crosses the seam, so the two together draw exactly the line they were cut from (a ledge ON
 * the seam the wider part's). Null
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
  // A point already ON the seam is the ring itself — and where the line runs ACROSS on the seam (a ledge
  // between a foot and a body of two widths — laidVessel, sizedVessel), the ledge is the WIDER part's: a
  // foot's top seen from above, a body's underside seen from below. The cut is at its narrowest point.
  const onSeam = Math.abs(z1 - seam) <= 1e-9;
  let last = k + 1;
  while (onSeam && last + 2 < pts.length && Math.abs(pts[last + 1][1] - seam) <= 1e-9) last++;
  let j = k + 1;
  for (let i = k + 2; i <= last; i++) if (pts[i][0] < pts[j][0]) j = i;
  return {
    foot: onSeam ? pts.slice(0, j + 1).map(at) : [...pts.slice(0, k + 1).map(at), ring],
    body: onSeam ? pts.slice(j).map(at) : [ring, ...pts.slice(k + 1).map(at)],
  };
}

/** The share of the height a vessel's floor stands at (vesselFloor), or undefined where it has none — what a
 *  vessel reshaped by a form is HELD to (G12): its floor never drops under where it was built, and rises only
 *  over a stem the body's new line draws (stemFloor). */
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

/** A vessel's foot as typed (G13): its height as a share of the vessel's (the item's) height, and the
 *  factor its radii take — each absent where that field is not typed. */
export interface FootSize {
  heightShare?: number;
  rScale?: number;
}

/** The share of a vessel's height its foot may take when typed: the body keeps at least a tenth. */
export const FOOT_SHARE_MAX = 0.9;

/**
 * A vessel's outer line with its FOOT sized (G13, the recipe's — lib/scene/items.ts vaseBody): cut at
 * `seam` (its floor), the foot's heights remapped from [bottom, seam] to [bottom, bottom + heightShare of
 * the span] and its radii scaled by `rScale`; the body's heights from [seam, top] to the rest, its radii
 * kept. The two meet on one ring where the foot's radii are kept, on a ledge between their two rings where
 * they are not. A line with no foot (`seam` null, or one it never crosses) is returned as it was.
 */
export function sizedVessel(line: readonly (readonly [number, number])[], seam: number | null, size: FootSize): [number, number][] {
  const same = line.map((p): [number, number] => [p[0], p[1]]);
  if (seam === null || (size.heightShare === undefined && size.rScale === undefined)) return same;
  const cut = splitAtSeam(line, seam);
  if (!cut) return same;
  const z0 = line[0][1];
  const z1 = line[line.length - 1][1];
  const span = z1 - z0;
  const to = size.heightShare !== undefined ? z0 + span * Math.max(0.02, Math.min(FOOT_SHARE_MAX, size.heightShare)) : seam;
  const k = size.rScale ?? 1;
  const foot = cut.foot.map(([r, z]): [number, number] => [r * k, z0 + ((z - z0) * (to - z0)) / Math.max(1e-9, seam - z0)]);
  const body = cut.body.map(([r, z]): [number, number] => [r, to + ((z - seam) * (z1 - to)) / Math.max(1e-9, z1 - seam)]);
  const last = foot[foot.length - 1];
  return Math.abs(last[0] - body[0][0]) < 1e-9 ? [...foot, ...body.slice(1)] : [...foot, ...body];
}

/**
 * The item's height when a vessel's foot is typed (G13, `vesselHeightEdit`'s arithmetic): the BODY keeps its
 * own height, so the item moves by what the foot does — up or down. `heightMm` is the item's height now,
 * `curFootMm` the foot's typed height now (undefined = as built: `share` of the item's height), `nextFootMm`
 * the one typed (undefined = back to as built, the item to the height that builds the kept body on it).
 * A foot is read as the build lays it — never past FOOT_SHARE_MAX of the item (sizedVessel) — so one typed
 * taller than 9 × the body stops the item at the body + 9 × it, and the body still keeps its height.
 * Whole mm.
 */
export function vesselHeightEdit(heightMm: number, curFootMm: number | undefined, nextFootMm: number | undefined, share: number): number {
  const s = Math.max(0, Math.min(FOOT_SHARE_MAX, share));
  const body = heightMm - (curFootMm !== undefined ? Math.min(curFootMm, FOOT_SHARE_MAX * heightMm) : s * heightMm);
  const most = (FOOT_SHARE_MAX / (1 - FOOT_SHARE_MAX)) * body;
  return Math.round(nextFootMm !== undefined ? body + Math.min(nextFootMm, most) : body / (1 - s));
}

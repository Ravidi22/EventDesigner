// A rod swept along a line — the arithmetic of the `sweep` part, pure, so `npm run check:sweep` can
// hold it and the viewer (components/scene/scene-geometry.ts sweepGeometry) only stitches the
// triangles, as it does a frond's (./organic.ts).
//
// The path is PLANAR — every point in one vertical plane (the arms a recipe sweeps are drawn in
// one) — so the section's frame needs no parallel transport: `across` is the plane's horizontal
// normal, the same at every ring, `up` = across × tangent. A ring at a bend takes the MEAN of the
// two tangents and is stretched along `up` by 1 / cos(half the turn) — a mitre — so the rod keeps
// its thickness round the corner instead of pinching.
//
// The path is taken AS GIVEN: whoever builds the part samples its line first. Rings are added only
// where the radius is modulated (a rope's strands, an ornate rod's knops), at most `ringGap(r)` apart
// — the local radius, held to 4–12 mm, so a rope keeps eight rings to a turn (a turn is 8 r long) and a
// thick one does not pay for rings it cannot show — and at each knop's middle so its full swell is on a
// ring.
import type { RodSection } from "@/lib/catalog/part-forms";
import { turn } from "./frame";
import type { Part, Vec3 } from "./types";

type Sweep = Extract<Part, { shape: "sweep" }>;
/** A sweep part: the primitive and the bookkeeping a Part carries (`asBuilt`). */
export type SweepPart = Sweep & Pick<Part, "asBuilt">;

/** The skin as triangles about the part's `at` (mm), a uv per vertex (u round the section, v along
 *  the rod, mm), every face turned outward; both ends closed by their own fans. */
export interface SweepMesh {
  positions: number[];
  indices: number[];
  uv: number[];
}

/** Rings are at most this far apart where the radius is modulated: the local radius, held to
 *  [MIN_GAP_MM, MAX_GAP_MM] — eight rings to a rope's turn from r 4 to r 12, never sparser than 12 mm. */
const MIN_GAP_MM = 4;
const MAX_GAP_MM = 12;
export const ringGap = (r: number): number => Math.min(MAX_GAP_MM, Math.max(MIN_GAP_MM, r));
/** A rope: the radius swings this much of r, three strands, a turn every this many diameters. */
const ROPE_SWING = 0.18;
const ROPE_STRANDS = 3;
const ROPE_PITCH_DIAMETERS = 4;
/** An ornate rod: a knop swells it by this much of r, every KNOP_PITCH radii of length, KNOP_HALF radii each way. */
const KNOP_SWELL = 0.35;
const KNOP_PITCH = 10;
const KNOP_HALF = 1.5;
/** A flat rod is 2r across and this much of r up. */
/** A flat rod's thickness as a fraction of its width (2r). The build sheet reads it too. */
export const FLAT_THICKNESS = 0.6;
/** The most a mitre stretches a ring: a hairpin turn must not blow it up. */
const MAX_MITRE = 1 / 0.35;
const MIN_R = 0.01;
const DEFAULT_SEGMENTS = 8;
const ROPE_SEGMENTS = 12;

/** The most any radius of `section` reaches, of r. */
const BULGE: Record<RodSection, number> = { round: 1, square: Math.SQRT2, flat: 1, rope: 1 + ROPE_SWING, ornate: 1 + KNOP_SWELL };

/** The z a sweep spans about its `at`, [lowest, highest]: its path's, a radius wider each way. */
export function sweepSpan(p: Sweep): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const q of p.path) {
    lo = Math.min(lo, q.z);
    hi = Math.max(hi, q.z);
  }
  if (!Number.isFinite(lo)) return [p.at.z, p.at.z];
  // A square's corner reaches √2 r only on the diagonal; up it reaches r — the bound stays simple, not tight.
  const reach = Math.max(p.r[0], p.r[1]) * (p.section === "square" ? 1 : BULGE[p.section]);
  return [p.at.z + lo - reach, p.at.z + hi + reach];
}

/** `p` turned `deg` clockwise on the plan about its own origin — what a turned build (items.ts,
 *  floor-kinds.ts turnPart) does to a part: its path and the run it was built from (`asBuilt`), both in
 *  the part's frame, turn like its `at`'s offset; the caller turns `at` (and a tie's `from`, in the item
 *  frame as `at` is — Part.tie). A sweep has no `rotDeg`, and
 *  its `across` is read off the path's heading, so turning the points is all it takes. */
export function turnSweep<P extends SweepPart>(p: P, deg: number): P {
  const pt = (q: Vec3): Vec3 => ({ ...turn(q, deg), z: q.z });
  const out: P = { ...p, path: p.path.map(pt) };
  if (p.asBuilt) out.asBuilt = { ...p.asBuilt, a: pt(p.asBuilt.a), b: pt(p.asBuilt.b), path: p.asBuilt.path.map(pt) };
  return out;
}

const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const cross = (a: Vec3, b: Vec3): Vec3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const len = (a: Vec3) => Math.hypot(a.x, a.y, a.z);
function unit(a: Vec3, fallback: Vec3): Vec3 {
  const l = len(a);
  return l > 1e-9 ? { x: a.x / l, y: a.y / l, z: a.z / l } : fallback;
}

/** The plane's horizontal normal, turned so that `up` = across × tangent is +z for a path heading
 *  along +x. The path's horizontal heading is the way to its farthest point from its start; a path
 *  standing straight up has none, and takes +x. */
function acrossOf(path: Vec3[]): Vec3 {
  let far = 0;
  let dir = { x: 1, y: 0 };
  for (const q of path) {
    const d = Math.hypot(q.x - path[0].x, q.y - path[0].y);
    if (d > far + 1e-9) {
      far = d;
      dir = { x: (q.x - path[0].x) / d, y: (q.y - path[0].y) / d };
    }
  }
  return { x: dir.y, y: -dir.x, z: 0 };
}

interface Station {
  p: Vec3;
  /** Length along the path. */
  s: number;
  t: Vec3;
  /** How far the ring is stretched along `up` (a bend's mitre). */
  mitre: number;
}

/** The section's outline at length `s`, radius `r`: [along up, along across] offsets, turning from
 *  up toward across (counter-clockwise seen from the end the rod points to). */
function outlineOf(section: RodSection, r: number, s: number, segments: number): [number, number][] {
  switch (section) {
    case "square":
      return [[r, r], [-r, r], [-r, -r], [r, -r]];
    case "flat": {
      const h = (FLAT_THICKNESS * r) / 2;
      return [[h, r], [-h, r], [-h, -r], [h, -r]];
    }
    default: {
      const n = segments;
      const out: [number, number][] = [];
      for (let i = 0; i < n; i++) {
        const th = (2 * Math.PI * i) / n;
        let rho = r;
        if (section === "rope") rho = r * (1 + ROPE_SWING * Math.cos(ROPE_STRANDS * th - (2 * Math.PI * s) / (2 * ROPE_PITCH_DIAMETERS * r)));
        else if (section === "ornate") rho = r * (1 + KNOP_SWELL * knop(s, r));
        out.push([rho * Math.cos(th), rho * Math.sin(th)]);
      }
      return out;
    }
  }
}

/** 0..1: how far into a knop length `s` is, for the local radius `r`. */
function knop(s: number, r: number): number {
  const phase = s / (KNOP_PITCH * r);
  const d = Math.abs(phase - Math.floor(phase) - 0.5) * KNOP_PITCH * r;
  const half = KNOP_HALF * r;
  return d < half ? 0.5 * (1 + Math.cos((Math.PI * d) / half)) : 0;
}

/** The rod `p` as triangles about its `at`, in mm. A path with fewer than two distinct points, or
 *  no length, is nothing. */
export function sweepTriangles(p: Sweep): SweepMesh {
  const empty: SweepMesh = { positions: [], indices: [], uv: [] };
  const pts: Vec3[] = [];
  for (const q of p.path) if (!pts.length || len(sub(q, pts[pts.length - 1])) > 1e-9) pts.push(q);
  if (pts.length < 2) return empty;

  const n = pts.length;
  const segLen: number[] = [];
  const tan: Vec3[] = [];
  const at: number[] = [0];
  for (let i = 0; i + 1 < n; i++) {
    const d = sub(pts[i + 1], pts[i]);
    segLen.push(len(d));
    tan.push(unit(d, { x: 1, y: 0, z: 0 }));
    at.push(at[i] + segLen[i]);
  }
  const total = at[n - 1];
  const across = acrossOf(pts);
  const r0 = p.r[0];
  const slope = (p.r[1] - p.r[0]) / total;
  const radius = (s: number) => Math.max(MIN_R, r0 + slope * s);
  const modulated = p.section === "rope" || p.section === "ornate";
  const segments = Math.max(3, Math.round(p.segments ?? (p.section === "rope" ? ROPE_SEGMENTS : DEFAULT_SEGMENTS)));

  // The knops' middles, where phase s / (KNOP_PITCH · r(s)) is k + ½: s = c·r0 / (1 − c·slope), c = KNOP_PITCH (k + ½).
  const knops: number[] = [];
  if (p.section === "ornate") {
    for (let k = 0; k < 500; k++) {
      const c = KNOP_PITCH * (k + 0.5);
      const den = 1 - c * slope;
      if (den <= 1e-9) break;
      const s = (c * Math.max(MIN_R, r0)) / den;
      if (s > total) break;
      knops.push(s);
    }
  }

  const stations: Station[] = [];
  for (let i = 0; i < n; i++) {
    let t = tan[Math.min(i, n - 2)];
    let mitre = 1;
    if (i > 0 && i < n - 1) {
      const mean = { x: (tan[i - 1].x + tan[i].x) / 2, y: (tan[i - 1].y + tan[i].y) / 2, z: (tan[i - 1].z + tan[i].z) / 2 };
      const l = len(mean);
      if (l > 1e-9) {
        t = { x: mean.x / l, y: mean.y / l, z: mean.z / l };
        mitre = Math.min(MAX_MITRE, 1 / Math.max(l, 1e-9));
      } else t = tan[i - 1];
    }
    stations.push({ p: pts[i], s: at[i], t, mitre });
    if (i === n - 1 || !modulated) continue;
    // Extra rings along the segment: even steps, and each knop's middle.
    const extra = new Set<number>();
    const steps = Math.ceil(segLen[i] / ringGap(Math.min(radius(at[i]), radius(at[i + 1]))));
    for (let j = 1; j < steps; j++) extra.add(at[i] + (segLen[i] * j) / steps);
    for (const s of knops) if (s > at[i] + 1e-6 && s < at[i + 1] - 1e-6) extra.add(s);
    let prev = at[i];
    for (const s of [...extra].sort((a, b) => a - b)) {
      if (s - prev < 0.05 || at[i + 1] - s < 0.05) continue;
      const f = (s - at[i]) / segLen[i];
      stations.push({ p: { x: pts[i].x + (pts[i + 1].x - pts[i].x) * f, y: pts[i].y + (pts[i + 1].y - pts[i].y) * f, z: pts[i].z + (pts[i + 1].z - pts[i].z) * f }, s, t: tan[i], mitre: 1 });
      prev = s;
    }
  }

  // A square or flat rod keeps its corners hard: every side has its own pair of vertices per ring.
  const hard = p.section === "square" || p.section === "flat";
  const positions: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  const loops: Vec3[][] = [];
  const outlines: [number, number][][] = [];
  let perRing = 0;
  let sides: [number, number][] = [];

  for (const st of stations) {
    const up = unit(cross(across, st.t), unit(cross({ x: 0, y: 0, z: 1 }, st.t), { x: 0, y: 1, z: 0 }));
    const side = cross(st.t, up);
    const out = outlineOf(p.section, radius(st.s), st.s, segments);
    const m = out.length;
    const loop = out.map(([du, da]) => ({
      x: st.p.x + up.x * du * st.mitre + side.x * da,
      y: st.p.y + up.y * du * st.mitre + side.y * da,
      z: st.p.z + up.z * du * st.mitre + side.z * da,
    }));
    loops.push(loop);
    outlines.push(out);
    // Their distance round the section: a texture's u.
    const run: number[] = [0];
    for (let i = 0; i < m; i++) {
      const a = out[i];
      const b = out[(i + 1) % m];
      run.push(run[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    if (hard) {
      sides = out.map((_, i) => [2 * i, 2 * i + 1]);
      perRing = 2 * m;
      for (let i = 0; i < m; i++) {
        const j = (i + 1) % m;
        for (const [q, u] of [[loop[i], run[i]], [loop[j], run[i + 1]]] as [Vec3, number][]) {
          positions.push(q.x, q.y, q.z);
          uv.push(u, st.s);
        }
      }
    } else {
      sides = out.map((_, i) => [i, (i + 1) % m]);
      perRing = m;
      for (let i = 0; i < m; i++) {
        positions.push(loop[i].x, loop[i].y, loop[i].z);
        uv.push(run[i], st.s);
      }
    }
  }

  // The skin: each side of each ring against the next ring's.
  for (let k = 0; k + 1 < stations.length; k++) {
    const a = k * perRing;
    const b = (k + 1) * perRing;
    for (const [i, j] of sides) indices.push(a + i, a + j, b + j, a + i, b + j, b + i);
  }

  // The caps: a fan from the path's end over the first and last ring, each on vertices of its own so
  // the skin's smooth shading does not bend round the rim.
  const cap = (k: number, end: boolean) => {
    const st = stations[k];
    const loop = loops[k];
    const out = outlines[k];
    const m = loop.length;
    const base = positions.length / 3;
    positions.push(st.p.x, st.p.y, st.p.z);
    uv.push(0, 0);
    loop.forEach((q, i) => {
      positions.push(q.x, q.y, q.z);
      uv.push(out[i][1], out[i][0]);
    });
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m;
      if (end) indices.push(base, base + 1 + i, base + 1 + j);
      else indices.push(base, base + 1 + j, base + 1 + i);
    }
  };
  cap(0, false);
  cap(stations.length - 1, true);
  return { positions, indices, uv };
}

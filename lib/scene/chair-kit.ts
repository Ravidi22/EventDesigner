// WHAT A REAL CHAIR IS MADE OF — the pieces lib/scene/chair-models.ts builds its chairs from: a turned or
// bent rod with its rings, a moulded band, a seat's own outline (wide at the front, its edge bowed, its
// corners round), a board, an upholstered pad. Written in the MEASURED chair's millimetres and carried to
// the row's size by a `Frame`, so a model reads as its photograph does.
//
// Pure: no React, no three.
import type { Point } from "@/lib/studio/hall";
import { lathe, tube } from "./item-primitives";
import { type MaterialRef, type Part, type Vec3, vec3 } from "./types";

export type P3 = readonly [number, number, number];

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => vec3(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));
const add = (a: Vec3, b: Vec3): Vec3 => vec3(a.x + b.x, a.y + b.y, a.z + b.z);
const sub = (a: Vec3, b: Vec3): Vec3 => vec3(a.x - b.x, a.y - b.y, a.z - b.z);
const mul = (a: Vec3, k: number): Vec3 => vec3(a.x * k, a.y * k, a.z * k);
const len = (a: Vec3): number => Math.hypot(a.x, a.y, a.z);
const unit = (a: Vec3): Vec3 => {
  const l = len(a);
  return l > 1e-9 ? mul(a, 1 / l) : vec3(0, 0, 1);
};
const cross = (a: Vec3, b: Vec3): Vec3 => vec3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
export const SIDES = [-1, 1] as const;

// ── the frame ──

/** A measured chair's millimetres carried to the row's: across by the width, through by the depth, and up
 *  by the seat's height below it and by what is left above it. */
export interface Frame {
  at: (x: number, y: number, z: number) => Vec3;
  x: (x: number) => number;
  y: (y: number) => number;
  z: (z: number) => number;
}
/** A measured chair: its whole width, depth and height, its bare seat's top, and where its depth's middle
 *  stands on its own y (0 = between its legs at the seat). */
export type Size = readonly [width: number, depth: number, height: number, seat: number, mid: number];
export function frameOf(w: number, d: number, h: number, seatZ: number, [w0, d0, h0, s0, mid]: Size): Frame {
  const x = (v: number) => (v * w) / w0;
  const y = (v: number) => ((v - mid) * d) / d0;
  // The seat and its apron keep their thickness however high the seat stands: the legs below them stretch.
  const keep = Math.min(90, seatZ * 0.4);
  const z = (v: number) => (v <= s0 - keep ? (v * (seatZ - keep)) / (s0 - keep) : v <= s0 ? seatZ - s0 + v : seatZ + ((v - s0) * (h - seatZ)) / (h0 - s0));
  return { x, y, z, at: (a, b, c) => vec3(x(a), y(b), z(c)) };
}

// ── curves ──

/** A smooth curve through `pts` (centripetal Catmull-Rom, its ends carried straight on) at u ∈ [0, 1]. */
export function curveAt(pts: readonly Vec3[], u: number): Vec3 {
  const l = pts.length;
  if (l === 2) return lerp3(pts[0], pts[1], u);
  const p = (l - 1) * Math.min(1, Math.max(0, u));
  const i = Math.min(l - 2, Math.floor(p));
  const t = p - i;
  const at = (k: number): Vec3 => (k < 0 ? sub(mul(pts[0], 2), pts[1]) : k >= l ? sub(mul(pts[l - 1], 2), pts[l - 2]) : pts[k]);
  const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  const knot = (a: Vec3, b: Vec3) => Math.max(1e-3, Math.sqrt(len(sub(b, a))));
  const [d0, d1, d2] = [knot(p0, p1), knot(p1, p2), knot(p2, p3)];
  const axis = (a: number, b: number, c: number, e: number) => {
    const m1 = ((b - a) / d0 - (c - a) / (d0 + d1) + (c - b) / d1) * d1;
    const m2 = ((c - b) / d1 - (e - b) / (d1 + d2) + (e - c) / d2) * d1;
    return b + m1 * t + (-3 * b + 3 * c - 2 * m1 - m2) * t * t + (2 * b - 2 * c + m1 + m2) * t * t * t;
  };
  return vec3(axis(p0.x, p1.x, p2.x, p3.x), axis(p0.y, p1.y, p2.y, p3.y), axis(p0.z, p1.z, p2.z, p3.z));
}
/** Where a curve that only rises (or only falls) stands at height `z`. */
export function uAtZ(pts: readonly Vec3[], z: number): number {
  const up = pts[pts.length - 1].z > pts[0].z;
  let [lo, hi] = [0, 1];
  for (let i = 0; i < 26; i++) {
    const mid = (lo + hi) / 2;
    if (curveAt(pts, mid).z < z === up) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
export const atZ = (pts: readonly Vec3[], z: number): Vec3 => curveAt(pts, uAtZ(pts, z));
const mirrorX = (p: Vec3): Vec3 => vec3(-p.x, p.y, p.z);
/** A left-right pair from the +x one. */
export const pair = <T,>(of: (sx: 1 | -1) => T): T[] => [of(-1), of(1)];
export const side = (pts: readonly Vec3[], sx: number): Vec3[] => (sx > 0 ? [...pts] : pts.map(mirrorX));

// ── rods ──

export interface RodOpts {
  /** Radius along the rod: one, or evenly spaced stations from its start to its end. */
  r: number | readonly number[];
  /** Turned double rings, at these fractions of it. */
  rings?: readonly number[];
  /** How proud a ring stands, mm: a lathe's bead is as tall on a thin rung as on a leg. */
  proud?: number;
  /** Half a ring's width, mm. */
  half?: number;
  /** Cut: only this stretch of the curve. */
  from?: number;
  to?: number;
  sides?: number;
  /** Steps along a bent rod (a straight one needs none). */
  steps?: number;
  /** A foot or a tip rounded over (the rod's start / its end). */
  roundStart?: boolean;
  roundEnd?: boolean;
  /** Cut from one piece with a rod that ended here (mm along): its grain runs on. */
  onward?: number;
  /** Fewer sides and a plain ring: Eve's own chairs, three hundred to a hall. */
  lite?: boolean;
}
/** A turned double ring, from foot to foot: two round beads and the cut between them ([half widths along
 *  the rod, share of its height]). Its feet and its cut are edges (scene-geometry.ts TURNED_GROOVE). */
const RING: readonly (readonly [number, number])[] = [[-1, 0], [-0.76, 0.88], [-0.34, 0.92], [0, 0.12], [0.34, 0.92], [0.76, 0.88], [1, 0]];
/** A turned rod along `pts`, its rings where a bamboo's knuckles stand. */
export function rodAlong(pts: readonly Vec3[], mat: MaterialRef, o: RodOpts): Part {
  const [from, to] = [o.from ?? 0, o.to ?? 1];
  const bent = pts.length > 2 || (typeof o.r !== "number" && o.r.length > 2);
  const steps = bent ? Math.max(2, o.lite ? Math.ceil((o.steps ?? 14) * 0.7) : (o.steps ?? 14)) : 1;
  const length = range(24).reduce((s, i) => s + len(sub(curveAt(pts, lerp(from, to, (i + 1) / 24)), curveAt(pts, lerp(from, to, i / 24)))), 0);
  const half = o.half ?? 7;
  const mm = (to - from) / Math.max(1, length);
  const proud = o.proud ?? 2.5;
  const rings = (o.rings ?? []).filter((u) => u > from && u < to);
  /** At each station: its share of the rod's own radius, and what a ring adds to it, mm. */
  const us = new Map<number, readonly [number, number]>();
  for (const i of range(steps + 1)) {
    const u = lerp(from, to, i / steps);
    if (!rings.some((c) => Math.abs(c - u) < half * mm * 1.5)) us.set(u, [1, 0]);
  }
  // (A curve's own pace at a ring: its points do not stand evenly along it.)
  const pace = (c: number) => 0.01 / Math.max(1e-6, len(sub(curveAt(pts, Math.min(1, c + 0.005)), curveAt(pts, Math.min(1, c + 0.005) - 0.01))));
  for (const c of rings) for (const [k, g] of o.lite ? [[-1, 0], [0, 1], [1, 0]] : RING) us.set(c + k * half * (bent ? pace(c) : mm), [1, g * proud]);
  if (o.roundStart) {
    us.set(from, [0.78, 0]);
    us.set(from + 3 * mm, [1, 0]);
  }
  if (o.roundEnd) {
    us.set(to, [0.78, 0]);
    us.set(to - 3 * mm, [1, 0]);
  }
  const rAt = (u: number): number => {
    if (typeof o.r === "number") return o.r;
    const f = ((u - from) / (to - from)) * (o.r.length - 1);
    const i = Math.min(o.r.length - 2, Math.max(0, Math.floor(f)));
    return lerp(o.r[i], o.r[i + 1], Math.min(1, Math.max(0, f - i)));
  };
  const sorted = [...us].sort((a, b) => a[0] - b[0]);
  return tube(
    sorted.map(([u]) => curveAt(pts, u)),
    typeof o.r === "number" ? o.r : Math.max(...o.r),
    vec3(0, 0, 0),
    mat,
    { radii: sorted.map(([u, [k, more]]) => rAt(u) * k + more), smooth: false, ...(o.onward && !o.lite ? { startMm: Math.round(o.onward) } : {}), radialSegments: o.lite ? Math.min(6, o.sides ?? 6) : (o.sides ?? ((typeof o.r === "number" ? o.r : Math.max(...o.r)) < 12 ? 10 : 14)) },
  );
}

/** Where a washed or painted rod has been rubbed through to the pale under it: a hair's width round the
 *  high side of each of its rings. */
export function wornRings(pts: readonly Vec3[], r: (u: number) => number, rings: readonly number[], mat: MaterialRef, proud = 2.5, half = 7, sides = 14): Part[] {
  return rings.map((c) => {
    const pace = 0.01 / Math.max(1e-6, len(sub(curveAt(pts, Math.min(1, c + 0.005)), curveAt(pts, Math.min(1, c + 0.005) - 0.01))));
    const on = [0.4, 0.68].map((k) => curveAt(pts, c + k * half * pace));
    const q = r(c) + proud * 0.9 + 0.25;
    return tube(on, q, vec3(0, 0, 0), mat, { radii: [q + 0.1, q - 0.1], smooth: false, radialSegments: sides });
  });
}

// ── bands ──

/** A band's section as [out, forward] offsets, closed: a rounded bar `w` across its face, `t` through. */
export function barSection(w: number, t: number, round = 0.5, n = 3): [number, number][] {
  const r = Math.min(w, t) * 0.5 * Math.min(1, round * 2);
  const [a, b] = [w / 2 - r, t / 2 - r];
  const out: [number, number][] = [];
  const corner = (cx: number, cy: number, a0: number) => {
    for (const i of range(n + 1)) {
      const q = a0 + ((Math.PI / 2) * i) / n;
      out.push([cx + r * Math.cos(q), cy + r * Math.sin(q)]);
    }
  };
  corner(a, b, 0);
  corner(-a, b, Math.PI / 2);
  corner(-a, -b, Math.PI);
  corner(a, -b, Math.PI * 1.5);
  // From the middle of its back, where its seam is not seen.
  const k = out.findIndex(([, v], i) => v < 0 && out[(i + 1) % out.length][1] < 0 && out[i][0] <= 0 && out[(i + 1) % out.length][0] >= 0);
  const turned = k >= 0 ? [...out.slice(k + 1), ...out.slice(0, k + 1)] : out;
  return turned.filter((p, i) => i === 0 || Math.hypot(p[0] - turned[i - 1][0], p[1] - turned[i - 1][1]) > 0.01);
}
/** A moulded band along `pts`: `section(k)` its [out, forward] offsets at the k-th point. `front` is the way
 *  its face looks; out is square to its run and to that. */
export function bandAlong(pts: readonly Vec3[], section: (k: number, n: number) => [number, number][], mat: MaterialRef, { closed = false, front = vec3(0, 1, 0), caps = !closed }: { closed?: boolean; front?: Vec3 | ((k: number) => Vec3); caps?: boolean } = {}): Part {
  const n = pts.length;
  const rings = pts.map((p, k) => {
    const prev = closed ? pts[(k + n - 1) % n] : pts[Math.max(0, k - 1)];
    const next = closed ? pts[(k + 1) % n] : pts[Math.min(n - 1, k + 1)];
    const t = unit(sub(next, prev));
    const f0 = typeof front === "function" ? front(k) : front;
    const f = unit(sub(f0, mul(t, dot(f0, t))));
    const o = unit(cross(t, f));
    return section(k, n).map(([u, v]) => add(p, add(mul(o, u), mul(f, v))));
  });
  const ends = (ring: Vec3[]): Vec3[] => {
    const c = mul(ring.reduce(add, vec3(0, 0, 0)), 1 / ring.length);
    return ring.map((q) => lerp3(c, q, 0.0001));
  };
  const all = closed ? [...rings, rings[0]] : caps ? [ends(rings[0]), ...rings, ends(rings[n - 1])] : rings;
  const m = all[0].length;
  return { shape: "sheet", rows: range(m + 1).map((j) => all.map((ring) => ring[j % m])), at: vec3(0, 0, 0), material: mat };
}

/** A frame of moulding mitred at its corners: each side its own piece of `section` ([out, forward]), cut where
 *  the line between its two neighbours runs. `corners` go round it as its face is seen, counter-clockwise from
 *  below on the left. */
export function mitred(corners: readonly Vec3[], section: readonly (readonly [number, number])[], mat: MaterialRef): Part[] {
  const n = corners.length;
  const flat = (a: Vec3, b: Vec3): Point => {
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { x: (b.x - a.x) / l, y: (b.z - a.z) / l };
  };
  // At each corner, the step that is 1 out from both of the sides that meet there.
  const out = corners.map((c, i) => {
    const [a, b] = [flat(corners[(i + n - 1) % n], c), flat(c, corners[(i + 1) % n])];
    const [na, nb] = [{ x: a.y, y: -a.x }, { x: b.y, y: -b.x }];
    const k = 1 / (1 + na.x * nb.x + na.y * nb.y);
    return { x: (na.x + nb.x) * k, y: (na.y + nb.y) * k };
  });
  const at = (i: number, u: number, v: number) => vec3(corners[i].x + out[i].x * u, corners[i].y + v, corners[i].z + out[i].y * u);
  return corners.map((_, i) => ({ shape: "sheet", rows: [...section, section[0]].map(([u, v]) => [at((i + 1) % n, u, v), at(i, u, v)]), at: vec3(0, 0, 0), material: mat }) as Part);
}

/** A board standing on edge, sawn to a line along its top and another along its bottom (a crest, a splat's
 *  rail): `at(x, z)` the middle of it there, `t` through, its arrises eased by `ease`. Its faces stay flat
 *  however its edges wave, which a band bent along them does not. */
export function plank(line: readonly { x: number; lo: number; hi: number }[], at: (x: number, z: number) => Vec3, t: number, mat: MaterialRef, ease = 3): Part {
  const n = line.length;
  // Round its section from the middle of its foot: the back up, the front down.
  const round = (q: { x: number; lo: number; hi: number }, shrink: number): Vec3[] => {
    const mid = (q.lo + q.hi) / 2;
    const p = (out: number, z: number) => {
      const c = at(q.x, mid + (z - mid) * shrink);
      return vec3(c.x, c.y + out * shrink, c.z);
    };
    // (Near a turned end it is too low for the whole of its arrises.)
    const own = Math.min(ease, (q.hi - q.lo) * 0.48);
    const k = own * 0.3;
    const half: [number, number][] = [[0, 0], [t / 2 - own, 0], [t / 2 - k, k], [t / 2, own]];
    const up = half.map(([o, z]) => p(-o, q.lo + z));
    const over = [...half].reverse().map(([o, z]) => p(-o, q.hi - z));
    const down = half.slice(1).map(([o, z]) => p(o, q.hi - z));
    const back = [...half].reverse().slice(0, 3).map(([o, z]) => p(o, q.lo + z));
    return [...up, ...over, ...down, ...back];
  };
  const rings = [round(line[0], 0.0001), ...line.map((q) => round(q, 1)), round(line[n - 1], 0.0001)];
  const m = rings[0].length;
  return { shape: "sheet", rows: range(m + 1).map((j) => rings.map((ring) => ring[j % m])), at: vec3(0, 0, 0), material: mat };
}

// ── seats ──

/** A chair seat seen from above: `wf` at its front, `wb` at its back, from `yb` to `yf`, its front edge
 *  bowed out by `bow`, its back by `backBow`, its sides by `belly`, its corners cut by `rf` and `rb`. */
export interface SeatShape {
  wf: number;
  wb: number;
  yf: number;
  yb: number;
  bow?: number;
  backBow?: number;
  belly?: number;
  rf?: number;
  rb?: number;
  /** Cut in round the back posts at each back corner: how far in, how far forward — and, where the side
   *  sweeps in rather than turning a corner, over how long. */
  notch?: [number, number, number?];
}
export function seatOutline(F: Frame, s: SeatShape): Point[] {
  const { wf, wb, yf, yb, bow = 0, backBow = 0, belly = 0, rf = 40, rb = 20 } = s;
  const c = { fl: [-wf / 2, yf - bow], fr: [wf / 2, yf - bow], br: [wb / 2, yb + backBow], bl: [-wb / 2, yb + backBow] } as const;
  const edge = (a: readonly number[], b: readonly number[], out: readonly number[], ca: number, cb: number, steps: number): Point[] => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const m = [(a[0] + b[0]) / 2 + out[0] * 2, (a[1] + b[1]) / 2 + out[1] * 2];
    return range(steps + 1).map((i) => {
      const t = lerp(ca / l, 1 - cb / l, i / steps);
      const u = 1 - t;
      return { x: u * u * a[0] + 2 * u * t * m[0] + t * t * b[0], y: u * u * a[1] + 2 * u * t * m[1] + t * t * b[1] };
    });
  };
  // Counter-clockwise from the back's left corner: back, right side, front, left side.
  const edges = [
    edge(c.bl, c.br, [0, -backBow], rb, rb, 5),
    edge(c.br, c.fr, [belly, 0], rb, rf, 5),
    edge(c.fr, c.fl, [0, bow], rf, rf, 9),
    edge(c.fl, c.bl, [-belly, 0], rf, rb, 5),
  ];
  const corner = (a: Point, k: readonly number[], b: Point, steps = 6): Point[] =>
    range(steps - 1).map((i) => {
      const t = (i + 1) / steps;
      const u = 1 - t;
      // A quarter of a circle, near enough, for any corner.
      const w = 0.72;
      const den = u * u + 2 * w * u * t + t * t;
      return { x: (u * u * a.x + 2 * w * u * t * k[0] + t * t * b.x) / den, y: (u * u * a.y + 2 * w * u * t * k[1] + t * t * b.y) / den };
    });
  const ks = [c.br, c.fr, c.fl, c.bl];
  let out = edges.flatMap((e, i) => [...e, ...corner(e[e.length - 1], ks[i], edges[(i + 1) % 4][0])]);
  if (s.notch) {
    const [inX, inY, sweep] = s.notch;
    const y0 = yb + inY;
    const kept = out.filter((p) => p.y > y0 + (sweep ?? 9) || Math.abs(p.x) < wb / 2 - inX);
    const firstRight = kept.findIndex((p) => p.y > y0 + (sweep ?? 0));
    const sideX = kept[firstRight].x;
    // Turned in round the post: a hollow corner at its root, a round one where it leaves the side.
    const xi = wb / 2 - inX;
    const wide = sideX - xi;
    const [hollow, lip] = [wide * 0.62, wide * 0.3];
    const turn = (cx: number, cy: number, r: number, a0: number, a1: number): Point[] => range(5).map((i) => ({ x: cx + r * Math.cos(lerp(a0, a1, i / 4)), y: cy + r * Math.sin(lerp(a0, a1, i / 4)) }));
    const right: Point[] = sweep ? [{ x: xi, y: yb + backBow * 0.5 }, ...range(8).map((i) => ({ x: lerp(xi, sideX, (i / 8) ** 2 * (3 - i / 4)), y: y0 + (sweep * i) / 8 }))] : [{ x: xi, y: yb + backBow * 0.5 }, ...turn(xi + hollow, y0 - hollow, hollow, Math.PI, Math.PI / 2), ...turn(sideX - lip, y0 + lip, lip, -Math.PI / 2, 0)];
    const body = kept.slice(firstRight);
    const back = body.filter((p) => p.y <= y0 + (sweep ?? 0));
    const rest = body.filter((p) => p.y > y0 + (sweep ?? 0));
    const backPts = [...back, ...kept.slice(0, firstRight)].sort((a, b) => a.x - b.x);
    out = [...backPts, ...right, ...rest, ...right.map((p) => ({ x: -p.x, y: p.y })).reverse()];
  }
  return out.map((p) => ({ x: F.x(p.x), y: F.y(p.y) }));
}
/** The outline drawn in by `by` mm, square to itself. */
export function inset(line: readonly Point[], by: number): Point[] {
  const n = line.length;
  return line.map((p, i) => {
    const [a, b] = [line[(i + n - 1) % n], line[(i + 1) % n]];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: p.x - ((b.y - a.y) / l) * by, y: p.y + ((b.x - a.x) / l) * by };
  });
}
/** A board cut to `line`, its arrises rounded by `round`. */
export const board = (line: readonly Point[], bottom: number, thick: number, mat: MaterialRef, round = 4, lite = false): Part => ({ shape: "extrude", outline: { outline: lite ? sparer(line) : [...line] }, h: thick, at: vec3(0, 0, bottom), bevel: { mm: Math.min(lite ? round * 0.8 : round, thick * 0.48), segments: lite ? 2 : 4 }, material: mat });

/** An outline with every other point gone where its neighbours' chord stands within two millimetres of it. */
function sparer(line: readonly Point[]): Point[] {
  const out: Point[] = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const [a, p, b] = [out[out.length - 1], line[i], line[(i + 1) % line.length]];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const off = Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / l;
    if (off > 2 || (i > 1 && out[out.length - 1] !== line[i - 1])) out.push(p);
  }
  return out;
}

/** `pad` on a round seat, turned — so a cut (./cut-forms.ts) still knows it for round. */
export function drum(r: number, at: Vec3, thick: number, crown: number, mat: MaterialRef, { edge = thick * 0.5, tuck = 0 }: { edge?: number; tuck?: number } = {}): Part {
  const low = Math.min(thick * 0.4, edge);
  const turn = (n: number, f: (a: number) => { r: number; z: number }) => range(n + 1).map((i) => f((i / n) * (Math.PI / 2)));
  const under = turn(3, (a) => ({ r: r - (low + tuck) * (1 - Math.sin(a)), z: low * (1 - Math.cos(a)) }));
  const over = turn(4, (a) => ({ r: r - edge * (1 - Math.cos(a * 0.8)), z: thick - edge + edge * Math.sin(a * 0.8) }));
  // (A flat top is flat to its edge, so a pattern runs straight across all of it.)
  const top = [...(crown ? [] : [1]), 0.8, 0.5, 0.25].map((s) => ({ r: (r - edge) * s, z: thick + crown * (1 - s ** 2.2) }));
  return lathe([{ r: 0, z: 0 }, ...under, ...(over[0].z > low + 0.5 ? over : over.slice(1)), ...top, { r: 0, z: thick + crown }], at, mat);
}

/** A cushion's cloth as it is laid: flat on top, and carried on over the edge at its own length, where a
 *  picture dropped from above would be drawn out into streaks down the side. */
function unrolled(rows: readonly Vec3[][], mid: Point): Point[][] {
  const past = rows[0].map(() => 0);
  const out: Point[][] = [];
  for (let j = rows.length - 1; j >= 0; j--)
    out.unshift(rows[j].map((p, i) => {
      const q = rows[Math.min(rows.length - 1, j + 1)][i];
      const flat = Math.hypot(p.x - q.x, p.y - q.y);
      const all = Math.hypot(flat, p.z - q.z);
      const r = Math.hypot(p.x - mid.x, p.y - mid.y) || 1;
      // Under the cushion the way in is not a way out.
      const inward = Math.hypot(q.x - mid.x, q.y - mid.y) > r + 0.01;
      past[i] += inward ? all + flat : all - flat;
      return { x: p.x + ((p.x - mid.x) / r) * past[i], y: p.y + ((p.y - mid.y) / r) * past[i] };
    }));
  return out;
}

/** An upholstered pad over `line`: its side `thick` high and full, its top swelling `crown` more in the
 *  middle, its front edge dropping `drop` (a waterfall). One skin. */
export function pad(line: readonly Point[], bottom: number, thick: number, crown: number, mat: MaterialRef, { edge = thick * 0.5, under = true, drop = 0, tuck = 0 }: { edge?: number; under?: boolean; drop?: number; tuck?: number } = {}): Part {
  const mid = { x: 0, y: (Math.min(...line.map((p) => p.y)) + Math.max(...line.map((p) => p.y))) / 2 };
  const yf = Math.max(...line.map((p) => p.y));
  const span = yf - mid.y;
  const low = Math.min(thick * 0.4, edge);
  const rows: Vec3[][] = [];
  const half = Math.max(...line.map((p) => Math.abs(p.x)));
  // Its level lines are the seat's own outline at the edge and grow round toward the middle: scaled copies of
  // the outline kept its corners all the way in, and four creases ran to the middle of every cushion.
  const ring = (by: number, share: number, z: number) =>
    rows.push(
      inset(line, by).map((p) => {
        const [dx, dy] = [p.x - mid.x, p.y - mid.y];
        const own = Math.hypot(dx, dy) || 1;
        const oval = 1 / Math.hypot(dx / own / (half - by), dy / own / (span - by));
        const k = share * lerp(Math.min(own, oval) / own, 1, Math.min(1, share) ** 2);
        const x = mid.x + dx * k;
        const y = mid.y + dy * k;
        const fall = drop * Math.max(0, (y - mid.y) / span) ** 3;
        return vec3(x, y, z - fall * ((z - bottom) / (thick + crown)));
      }),
    );
  if (under) ring(low + tuck, 0.002, bottom);
  ring(low + tuck, 1, bottom);
  for (const i of [1, 2, 3]) {
    const a = (i / 3) * (Math.PI / 2);
    ring((low + tuck) * (1 - Math.sin(a)), 1, bottom + low * (1 - Math.cos(a)));
  }
  const top = bottom + thick;
  if (crown >= 30) {
    const side = Math.max(top - edge, bottom + low + 1);
    // Stuffed high: one curve from the side to the crown, with no edge between them.
    for (const q of [1, 0.995, 0.975, 0.93, 0.84, 0.68, 0.45, 0.002]) ring(0, q, side + (top + crown - side) * (1 - q ** 2.6) ** 0.625);
    return { shape: "sheet", closed: true, rows, laid: unrolled(rows, mid), at: vec3(0, 0, 0), material: mat };
  }
  for (const i of [0, 1, 2, 3, 4]) {
    const a = (i / 5) * (Math.PI / 2);
    ring(edge * (1 - Math.cos(a)), 1, top - edge + edge * Math.sin(a));
  }
  for (const s of crown > 8 ? [1, 0.93, 0.83, 0.7, 0.54, 0.34, 0.002] : [1, 0.84, 0.62, 0.36, 0.002]) ring(edge, s, top + crown * (1 - s ** 2.2));
  return { shape: "sheet", closed: true, rows, laid: unrolled(rows, mid), at: vec3(0, 0, 0), material: mat };
}
/** A welt along an outline at height `z`. */
export const welt = (line: readonly Point[], z: number, r: number, mat: MaterialRef, lite?: boolean): Part => tube(line.map((p) => vec3(p.x, p.y, z)), r, vec3(0, 0, 0), mat, { closed: true, smooth: false, radialSegments: lite ? 4 : 6 });

/** An upholstered back: a rounded rectangle `w` × `h` with corners `r`, `thick` through, its ends `hug` mm
 *  forward of its middle, leaning `lean` back over its height; swollen evenly. One skin. `at` is the middle
 *  of its foot, its thickness centred there. */
export function backPad(w: number, h: number, thick: number, r: number, hug: number, lean: number, at: Vec3, mat: MaterialRef, { full = 0.55, lite = false }: { full?: number; lite?: boolean } = {}): Part {
  // Loops round the pad's own edge: the back's middle out to the seam, the seam in to the front's middle.
  const R = Math.min(r, w / 2 - 1, h / 2 - 1);
  const seg = lite ? 5 : 8;
  const loop = (by: number): Point[] => {
    const [a, b, q] = [w / 2 - by, h / 2 - by, Math.max(0.5, R - by)];
    const out: Point[] = [];
    const arc = (cx: number, cy: number, a0: number) => range(seg + 1).forEach((i) => out.push({ x: cx + q * Math.cos(a0 + ((Math.PI / 2) * i) / seg), y: cy + q * Math.sin(a0 + ((Math.PI / 2) * i) / seg) }));
    const straight = (x0: number, x1: number, y: number) => range(lite ? 4 : 7).forEach((i, _, all) => out.push({ x: lerp(x0, x1, (i + 1) / (all.length + 1)), y }));
    arc(a - q, b - q, 0);
    straight(a - q, -(a - q), b);
    arc(-(a - q), b - q, Math.PI / 2);
    arc(-(a - q), -(b - q), Math.PI);
    straight(-(a - q), a - q, -b);
    arc(a - q, -(b - q), Math.PI * 1.5);
    return out;
  };
  const e = thick / 2;
  const reach = Math.min(R, h / 2) * full;
  const place = (p: Point, y: number): Vec3 => vec3(at.x + p.x, at.y + y + hug * (p.x / (w / 2)) ** 2 - (lean * (p.y + h / 2)) / h, at.z + h / 2 + p.y);
  const rows: Vec3[][] = [];
  const N = lite ? 4 : 6;
  const face = (sgn: number) => {
    const made: Vec3[][] = [];
    const flat = loop(reach);
    // To a line along its middle, never a point: the cloth lies flat there.
    const keep = Math.max(0, (w - h) / 2);
    made.push(flat.map((p) => place({ x: Math.sign(p.x) * Math.min(Math.abs(p.x), keep) + (Math.abs(p.x) > keep ? Math.sign(p.x) * 0.5 : 0), y: 0 }, sgn * e)));
    made.push(flat.map((p) => place({ x: Math.abs(p.x) > keep ? Math.sign(p.x) * (keep + (Math.abs(p.x) - keep) * 0.55) : p.x, y: p.y * 0.55 }, sgn * e * 0.99)));
    for (const i of range(N)) {
      const a = (i / N) * (Math.PI / 2);
      made.push(loop(reach * (1 - Math.sin(a))).map((p) => place(p, sgn * e * Math.cos(a) * 0.97)));
    }
    return made;
  };
  rows.push(...face(-1), loop(0).map((p) => place(p, 0)), ...face(1).reverse());
  return { shape: "sheet", closed: true, facing: "front", rows, at: vec3(0, 0, 0), material: mat };
}

/** The points of an ellipse-like ring standing upright: half-sizes `rx`, `rz` about `cz`, `power` 2 an
 *  ellipse, over 2 fuller; `yAt` its plane. */
export const ringPoints = (rx: number, rz: number, cz: number, yAt: (z: number) => number, n = 48, power = 2): Vec3[] =>
  range(n).map((i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const q = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / power);
    const z = cz + rz * q(Math.sin(a));
    return vec3(rx * q(Math.cos(a)), yAt(z), z);
  });

/** A woven web stretched in a frame: `half(v)` is half its width at v ∈ [0, 1] up it, `on(x, v)` where that
 *  point stands. Its weave is measured along itself, so it runs straight in an oval too. */
export function web(half: (v: number) => number, on: (x: number, v: number) => Vec3, mat: MaterialRef, rows = 2, cols = 2): Part {
  return { shape: "sheet", facing: "own", rows: range(rows + 1).map((j) => range(cols + 1).map((i) => on(half(j / rows) * ((2 * i) / cols - 1), j / rows))), at: vec3(0, 0, 0), material: mat };
}

/** A turned member from `a` to `b`: its radius at each [share of its length, mm]. */
export function turnedRod(a: Vec3, b: Vec3, stations: readonly (readonly [number, number])[], mat: MaterialRef, sides = 10): Part {
  return tube(stations.map(([u]) => lerp3(a, b, u)), Math.max(...stations.map(([, r]) => r)), vec3(0, 0, 0), mat, { radii: stations.map(([, r]) => r), smooth: false, radialSegments: sides });
}
/** A turned bead for `turnedRod`: round over `half` its width either side of `u`, `r` at its top, cut in to
 *  `neck` at both feet. */
export const bead = (u: number, half: number, r: number, neck: number): [number, number][] => [[u - half, neck], [u - half * 0.55, lerp(neck, r, 0.93)], [u + half * 0.55, lerp(neck, r, 0.93)], [u + half, neck]];
/** `n` + 1 points along a curve, for a band. */
export const along = (pts: readonly Vec3[], n: number, from = 0, to = 1): Vec3[] => range(n + 1).map((i) => curveAt(pts, lerp(from, to, i / n)));
/** A bentwood brace under a seat: out of the inside of one leg at `a`, up round under the seat's rim at
 *  `top`, and down to the other at `b`; its ends `tuck` inside them. */
export function arch(a: Vec3, b: Vec3, top: number, r: number, mat: MaterialRef, tuck = 20, lite = false): Part {
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const [ux, uy] = [(b.x - a.x) / l, (b.y - a.y) / l];
  const n = lite ? 10 : 16;
  const pts = range(n + 1).map((i) => {
    const q = (Math.PI * i) / n;
    const c = Math.cos(q);
    const s = tuck + (l - 2 * tuck) * (0.5 - (Math.sign(c) * Math.abs(c) ** 0.84) / 2);
    return vec3(a.x + ux * s, a.y + uy * s, lerp(a.z, b.z, s / l) + (top - lerp(a.z, b.z, s / l)) * Math.abs(Math.sin(q)) ** 0.84);
  });
  return tube(pts, r, vec3(0, 0, 0), mat, { smooth: false, radialSegments: 8 });
}
/** A moulded member along `pts`, `w` across its face and `t` through (each one or even stations). */
export function bar(pts: readonly Vec3[], w: number | readonly number[], t: number | readonly number[], mat: MaterialRef, { round = 0.3, front, n = 2 }: { round?: number; front?: Vec3; n?: number } = {}): Part {
  const of = (v: number | readonly number[], u: number) => {
    if (typeof v === "number") return v;
    const f = u * (v.length - 1);
    const i = Math.min(v.length - 2, Math.floor(f));
    return lerp(v[i], v[i + 1], f - i);
  };
  return bandAlong(pts, (k, m) => barSection(of(w, k / (m - 1)), of(t, k / (m - 1)), round, n), mat, front ? { front } : {});
}
/** A rod whose radius is given at each of `pts` (a binding's turns). */
export const turnedAlong = (pts: readonly Vec3[], radii: readonly number[], mat: MaterialRef, sides = 8): Part => tube([...pts], Math.max(...radii), vec3(0, 0, 0), mat, { radii: [...radii], smooth: false, radialSegments: sides });
/** A thin ring through points that stand anywhere. */
export const welt3 = (pts: readonly Vec3[], r: number, mat: MaterialRef): Part => tube([...pts], r, vec3(0, 0, 0), mat, { closed: true, smooth: false, radialSegments: 6 });

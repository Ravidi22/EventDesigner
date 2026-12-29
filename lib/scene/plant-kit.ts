// The kit the flower library's plant models are built with (./plant-mesh.ts, ./plant-mesh-2.ts): vector
// arithmetic, a tube along a path, a path that arches, a leaf, a ball, the small florets and buds, and the
// two stems most flowers are (one head on a stem, a spray of them). Pure numbers in the plan frame (mm,
// z up), the same every time for the same seed. Moved out of ./plant-mesh.ts with batch 2 (2026-12-16);
// batch 1's meshes are the same to the digit.
import { type BloomMesh, emptyMesh, normalise, type Petal, ring, rng } from "./petals";

export type V3 = [number, number, number];

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: V3): V3 => {
  const L = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / L, a[1] / L, a[2] / L];
};
export const GOLDEN = 2.39996;
export const Z: V3 = [0, 0, 1];

/** Two unit vectors across `d`, the first as near `hint` as it can be. */
export function across(d: V3, hint: V3 = Z): [V3, V3] {
  let a = sub(hint, mul(d, dot(hint, d)));
  if (Math.hypot(...a) < 1e-6) a = sub([1, 0, 0], mul(d, d[0]));
  // `d` along x with an x hint left both zero, and every caller a zero basis (PR #71 review: the
  // pomegranate's crown collapsed onto one line). Only that case reaches here, so no mesh moves.
  if (Math.hypot(...a) < 1e-6) a = sub([0, 1, 0], mul(d, d[1]));
  a = unit(a);
  return [a, cross(d, a)];
}

/** `src` (built about the origin, its axis +z) laid into `dst` with its axis along `dir`, turned
 *  `spin` about it, scaled `k` and moved to `at`. */
export function placeInto(dst: BloomMesh, src: BloomMesh, at: V3, dir: V3, spin = 0, k = 1): void {
  const w = unit(dir);
  const [u0, v0] = across(w, Math.abs(w[2]) > 0.95 ? [1, 0, 0] : Z);
  const c = Math.cos(spin);
  const s = Math.sin(spin);
  const u = add(mul(u0, c), mul(v0, s));
  const v = cross(w, u);
  const start = dst.positions.length / 3;
  for (let i = 0; i < src.positions.length; i += 3) {
    const x = src.positions[i] * k;
    const y = src.positions[i + 1] * k;
    const z = src.positions[i + 2] * k;
    dst.positions.push(at[0] + u[0] * x + v[0] * y + w[0] * z, at[1] + u[1] * x + v[1] * y + w[1] * z, at[2] + u[2] * x + v[2] * y + w[2] * z);
  }
  dst.colours.push(...src.colours);
  for (const i of src.indices) dst.indices.push(start + i);
}

/** A round tube along `path`, its radius running r0 → r1, shaded `shade`. */
export function tubeInto(m: BloomMesh, path: V3[], r0: number, r1: number, shade = 0.62, sides = 5): void {
  if (path.length < 2) return;
  const start = m.positions.length / 3;
  for (let i = 0; i < path.length; i++) {
    const d = unit(sub(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)]));
    const [a, b] = across(d, Math.abs(d[2]) > 0.95 ? [1, 0, 0] : Z);
    const r = r0 + (r1 - r0) * (i / (path.length - 1));
    for (let j = 0; j < sides; j++) {
      const t = (j / sides) * Math.PI * 2;
      const p = add(path[i], add(mul(a, Math.cos(t) * r), mul(b, Math.sin(t) * r)));
      m.positions.push(...p);
      const sh = shade * (0.85 + 0.15 * Math.cos(t));
      m.colours.push(sh, sh, sh);
    }
  }
  for (let i = 0; i + 1 < path.length; i++) {
    for (let j = 0; j < sides; j++) {
      const a = start + i * sides + j;
      const b = start + i * sides + ((j + 1) % sides);
      m.indices.push(a, b, b + sides, a, b + sides, a + sides);
    }
  }
}

/** A path from `o` setting out along `dir`, lifted `lift` toward `up` and bending back down by
 *  `droop` at its end (radians, the bend growing as t^1.5) — a stem, a sprig, an orchid's arch. */
export function arc(o: V3, dir: V3, up: V3, len: number, lift: number, droop: number, steps = 10, wobble?: (t: number) => V3): V3[] {
  const d = unit(dir);
  const n = unit(sub(up, mul(d, dot(up, d))));
  const out: V3[] = [o];
  let p = o;
  const ds = len / steps;
  for (let i = 1; i <= steps; i++) {
    const t = (i - 0.5) / steps;
    const a = lift - droop * Math.pow(t, 1.5);
    p = add(p, add(mul(d, ds * Math.cos(a)), mul(n, ds * Math.sin(a))));
    out.push(wobble ? add(p, wobble(i / steps)) : p);
  }
  return out;
}

/** Where along a path `t` (0–1) is, and its heading there. */
export function along(path: V3[], t: number): { p: V3; d: V3 } {
  const x = Math.max(0, Math.min(1, t)) * (path.length - 1);
  const i = Math.min(path.length - 2, Math.floor(x));
  const k = x - i;
  const d = sub(path[i + 1], path[i]);
  return { p: add(path[i], mul(d, k)), d: unit(d) };
}

export type LeafShape = "ovate" | "round" | "lance" | "needle";

/** One leaf from `base` along `dir`, its face toward `up` (as near as it can be), `len` long and
 *  `wid` across at its widest; its halves folded up `fold` (radians), its tip drooping `droop` back
 *  toward −up. Shaded dark at the foot to light at the tip, the midrib darker. */
export function leafInto(m: BloomMesh, base: V3, dir: V3, up: V3, len: number, wid: number, o: { shape?: LeafShape; fold?: number; droop?: number; dark?: number; light?: number; rows?: number } = {}): void {
  const shape = o.shape ?? "ovate";
  const rows = o.rows ?? 6;
  const cols = 5;
  const d0 = unit(dir);
  const [aRaw] = across(d0, up);
  const side = unit(cross(aRaw, d0));
  const face = unit(cross(d0, side));
  const fold = o.fold ?? 0.35;
  const droop = o.droop ?? 0.3;
  const dark = o.dark ?? 0.62;
  const light = o.light ?? 0.92;
  const half = (t: number) => {
    switch (shape) {
      case "round":
        return (wid / 2) * Math.sqrt(Math.max(0, Math.sin(Math.PI * Math.min(1, 0.04 + t))));
      case "lance":
        return (wid / 2) * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.7)), 1.1);
      case "needle":
        return (wid / 2) * (1 - t);
      default:
        return (wid / 2) * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.8);
    }
  };
  const start = m.positions.length / 3;
  let p = base;
  const ds = len / (rows - 1);
  for (let k = 0; k < rows; k++) {
    const t = k / (rows - 1);
    const a = -droop * Math.pow(t, 1.5);
    const dir = unit(add(mul(d0, Math.cos(a)), mul(face, Math.sin(a))));
    const nrm = unit(cross(dir, side));
    if (k > 0) p = add(p, mul(dir, ds));
    const h = half(t);
    for (let j = 0; j < cols; j++) {
      const u = (j - 2) / 2;
      const q = add(p, add(mul(side, u * h * Math.cos(fold)), mul(nrm, Math.abs(u) * h * Math.sin(fold))));
      m.positions.push(...q);
      const s = (dark + (light - dark) * t) * (u === 0 ? 0.88 : 1 - 0.05 * Math.abs(u));
      m.colours.push(s, s, s);
    }
  }
  for (let k = 0; k + 1 < rows; k++) {
    for (let j = 0; j + 1 < cols; j++) {
      const a = start + k * cols + j;
      m.indices.push(a, a + 1, a + cols + 1, a, a + cols + 1, a + cols);
    }
  }
}

/** A low ball (lat-long), the dark heart a mophead's florets stand on. */
export function ballInto(m: BloomMesh, c: V3, r: number, shade: number, squash = 1): void {
  const start = m.positions.length / 3;
  const LAT = 6;
  const LON = 10;
  for (let i = 0; i <= LAT; i++) {
    const th = (i / LAT) * Math.PI;
    for (let j = 0; j < LON; j++) {
      const ph = (j / LON) * Math.PI * 2;
      m.positions.push(c[0] + r * Math.sin(th) * Math.cos(ph), c[1] + r * Math.sin(th) * Math.sin(ph), c[2] + r * squash * Math.cos(th));
      m.colours.push(shade, shade, shade);
    }
  }
  for (let i = 0; i < LAT; i++) {
    for (let j = 0; j < LON; j++) {
      const a = start + i * LON + j;
      const b = start + i * LON + ((j + 1) % LON);
      m.indices.push(a, a + LON, b, b, a + LON, b + LON);
    }
  }
}

export const P = (o: Partial<Petal> & Pick<Petal, "len" | "wid" | "open">): Omit<Petal, "az"> => ({ base: 0.05, z0: 0, curl: 0, cup: 0.6, twist: 0, rows: 6, dark: 0.66, light: 1, cols: 7, ...o });

/** A floret of four sepals — a hydrangea's. */
export function floret(rnd: () => number, n = 4, len = 0.13): BloomMesh {
  const f = emptyMesh();
  ring(f, n, rnd() * Math.PI, rnd, { base: 0.01, z0: 0, len, wid: len * 0.78, open: 1.3, curl: 0.2, cup: 0.3, twist: 0.05, rows: 3, dark: 0.62, light: 1, cols: 3 });
  return f;
}

/** One double gypsophila floret: two rings of tiny petals cupped into a ball. */
export function pompom(rnd: () => number): BloomMesh {
  const f = emptyMesh();
  ring(f, 6, 0, rnd, { base: 0.01, z0: 0, len: 0.09, wid: 0.06, open: 1.0, curl: 0.1, cup: 0.6, twist: 0, rows: 2, dark: 0.82, light: 1, cols: 3 });
  ring(f, 5, 0.5, rnd, { base: 0.005, z0: 0.01, len: 0.07, wid: 0.05, open: 0.4, curl: 0, cup: 0.8, twist: 0.2, rows: 2, dark: 0.85, light: 1, cols: 3 });
  return f;
}

/** A closed bud: petals wrapped tight into a point (a lisianthus's, a rose's), length 1 along +z. */
export function bud(rnd: () => number, n = 5, slim = 0.25): BloomMesh {
  const b = emptyMesh();
  ring(b, n, 0, rnd, { base: 0.02, z0: 0, len: 1, wid: slim, open: 0.05, curl: -0.08, cup: 1.05, twist: 0.5, rows: 5, dark: 0.6, light: 0.95, cols: 3, point: 0.8 });
  return b;
}

/** A whole cut stem: its heads (in the flower's colour), its green parts (stem, leaves, calyx — in the
 *  green's) and, for a calla, its spadix (`accent`, yellow). */
export interface StemMesh {
  heads: BloomMesh;
  green: BloomMesh;
  accent?: BloomMesh;
}

/** A rose's compound leaf: a stalk out from `p` along `dir` and five toothless leaflets on it. */
export function roseLeaf(m: BloomMesh, p: V3, dir: V3, size: number, rnd: () => number): void {
  const stalk = arc(p, dir, Z, size * 1.6, 0.25, 0.5, 5);
  tubeInto(m, stalk, size * 0.04, size * 0.025, 0.5, 4);
  const [s0] = across(unit(dir), Z);
  const leaflets: [t: number, side: number][] = [[0.45, 1], [0.45, -1], [0.75, 1], [0.75, -1], [1, 0]];
  for (const [t, sd] of leaflets) {
    const { p: q, d } = along(stalk, t);
    const out = sd === 0 ? d : unit(add(mul(d, 0.5), mul(s0, sd)));
    const L = size * (sd === 0 ? 1.05 : 0.85) * (0.9 + 0.2 * rnd());
    leafInto(m, q, out, Z, L, L * 0.6, { shape: "ovate", fold: 0.25, droop: 0.3, dark: 0.5, light: 0.8 });
  }
}

/** Five narrow sepals under a head at `p` looking along `dir`. */
export function calyx(m: BloomMesh, p: V3, dir: V3, len: number, back = 0.9): void {
  const [a, b] = across(unit(dir), Z);
  for (let i = 0; i < 5; i++) {
    const t = (i / 5) * Math.PI * 2;
    const out = unit(add(add(mul(a, Math.cos(t)), mul(b, Math.sin(t))), mul(unit(dir), -back)));
    leafInto(m, p, out, unit(dir), len, len * 0.22, { shape: "lance", fold: 0.2, droop: -0.3, dark: 0.5, light: 0.75, rows: 4 });
  }
}

/** A head builder: its petals into `m` and anything it has in its OWN colour — a lily's anthers, a
 *  sunflower's disc, an anthurium's spadix — into `a` (the accent, coloured by PLANT_ACCENT). Built
 *  about the origin, opening up +z; normalised by the caller. */
export type HeadBuilder = (m: BloomMesh, rnd: () => number, a: BloomMesh) => void;

/** A head built and normalised (./petals.ts normalise: its widest ring `r`, centred on its height),
 *  its accent moved by the same scale and shift. */
export function headMeshOf(build: HeadBuilder, r: number, seed: number): { m: BloomMesh; a: BloomMesh } {
  const m = emptyMesh();
  const a = emptyMesh();
  build(m, rng(seed), a);
  const { k, mid } = normalise(m, r);
  for (let i = 0; i < a.positions.length; i += 3) {
    a.positions[i] *= k;
    a.positions[i + 1] *= k;
    a.positions[i + 2] = (a.positions[i + 2] - mid) * k;
  }
  return { m, a };
}

/** A head (and its accent) set at `at` looking along `dir`, its widest ring `r`. */
export function headAt(st: StemMesh, build: HeadBuilder, at: V3, dir: V3, r: number, seed: number, spin = 0): void {
  const h = headMeshOf(build, r, seed);
  placeInto(st.heads, h.m, at, dir, spin);
  if (h.a.positions.length) placeInto((st.accent ??= emptyMesh()), h.a, at, dir, spin);
}

/** A closed bud at `at` along `dir`, `len` long. */
export function budAt(dst: BloomMesh, at: V3, dir: V3, len: number, rnd: () => number, slim = 0.25): void {
  placeInto(dst, bud(rnd, 5, slim), at, dir, rnd() * 6, len);
}

export type SprigBuilder = (m: BloomMesh, o: V3, dir: V3, up: V3, len: number, rnd: () => number, a: BloomMesh) => void;

export type StemBuilder = (len: number, rnd: () => number, seed: number) => StemMesh;

/** Leaves laid on a stem's `path` (`len` its whole length) into `green`. */
export type LeafFn = (green: BloomMesh, path: V3[], len: number, rnd: () => number) => void;

/** A single-headed stem: the head at the top on a gently bowed stem, leaves on its upper part.
 *  `tube`: a calyx tube that long under the head (a carnation's). */
export const singleHead =
  (build: HeadBuilder, o: { r: number; nod: number; stemR: number; leaves: "rose" | "peony" | "hydrangea" | "none" | LeafFn; calyx?: number; tube?: number }): StemBuilder =>
  (len, rnd, seed) => {
    const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
    const green = st.green;
    // The head's own height decides where the stem stops: its top is the stem's length.
    const hm = headMeshOf(build, o.r, seed);
    let zHi = o.r * 0.5;
    for (let i = 2; i < hm.m.positions.length; i += 3) zHi = Math.max(zHi, hm.m.positions[i]);
    const top = Math.max(80, len - o.r * 0.55 - zHi - (o.tube ?? 0));
    const path = arc([0, 0, 0], Z, [1, 0, 0], top, 0, 0, 12, (t) => [len * 0.015 * Math.sin(Math.PI * t) + o.nod * 30 * t * t, 0, 0]);
    tubeInto(green, path, o.stemR, o.stemR * 0.85, 0.55, 6);
    const end = along(path, 1);
    const look = unit(add(end.d, [Math.sin(o.nod), 0, 0]));
    const foot = o.tube ? add(end.p, mul(look, o.tube)) : end.p;
    if (o.tube) tubeInto(green, [end.p, foot], o.stemR * 1.5, o.r * 0.22, 0.6, 8);
    const at = add(foot, mul(look, o.r * 0.55));
    placeInto(st.heads, hm.m, at, look);
    if (hm.a.positions.length) placeInto((st.accent = emptyMesh()), hm.a, at, look);
    if (o.calyx) calyx(green, add(foot, mul(look, o.r * 0.1)), look, o.calyx);
    if (typeof o.leaves === "function") o.leaves(green, path, len, rnd);
    else if (o.leaves === "rose") {
      [0.42, 0.6, 0.76].forEach((t, i) => {
        const { p } = along(path, t);
        const az = i * 2.4 + 0.6;
        roseLeaf(green, p, unit([Math.cos(az), Math.sin(az), 0.9]), Math.min(48, len * 0.07), rnd);
      });
    } else if (o.leaves === "peony") {
      [0.5, 0.7].forEach((t, i) => {
        const { p } = along(path, t);
        const az = i * 2.9 + 0.4;
        const stalk = unit([Math.cos(az), Math.sin(az), 0.8]);
        for (const sd of [-0.6, 0, 0.6]) {
          const [s0] = across(stalk, Z);
          leafInto(green, p, unit(add(stalk, mul(s0, sd))), Z, 110, 34, { shape: "lance", fold: 0.3, droop: 0.6, dark: 0.45, light: 0.75 });
        }
      });
    } else if (o.leaves === "hydrangea") {
      [0.6, 0.76].forEach((t, i) => {
        const { p } = along(path, t);
        for (const sd of [1, -1]) {
          const az = (i % 2 ? Math.PI / 2 : 0) + (sd > 0 ? 0 : Math.PI);
          leafInto(green, p, unit([Math.cos(az), Math.sin(az), 0.55]), Z, 135, 80, { shape: "ovate", fold: 0.25, droop: 0.55, dark: 0.42, light: 0.72 });
        }
      });
    }
    return st;
  };

/** A branching spray (ורד ספריי, ליזיאנטוס): a main stem that parts near its top into stalks, each to
 *  a head or a bud. `fork`: where it parts (share of its length, absent 0.62); `calyx`: the sepals'
 *  length as a share of the head (absent 0.45; 0 = none); `up`: how near upright the stalks stand
 *  (absent: 0.28–0.63 out for 1 up); `greenBuds`: its closed buds are still green, not the flower's
 *  colour (a lisianthus's). */
export const spray =
  (build: HeadBuilder, o: { r: number; heads: number; buds: number; leaf: "rose" | "pairs" | LeafFn; budLen: number; slim: number; fork?: number; calyx?: number; out?: [number, number]; stemR?: number; greenBuds?: boolean }): StemBuilder =>
  (len, rnd, seed) => {
    const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
    const { heads, green } = st;
    const fork = len * (o.fork ?? 0.62);
    const main = arc([0, 0, 0], Z, [1, 0, 0], fork, 0, 0, 10, (t) => [len * 0.012 * Math.sin(Math.PI * t), 0, 0]);
    tubeInto(green, main, o.stemR ?? 3.2, o.stemR ? o.stemR * 0.875 : 2.8, 0.52, 6);
    const from = along(main, 1).p;
    const n = o.heads + o.buds;
    const [out0, outK] = o.out ?? [0.28, 0.35];
    const cx = o.calyx ?? 0.45;
    for (let i = 0; i < n; i++) {
      const az = i * GOLDEN + rnd() * 0.4;
      const isBud = i >= o.heads;
      const reach = len - fork - (isBud ? 20 : o.r * 0.8);
      const out = out0 + outK * rnd();
      const dir = unit([Math.cos(az) * out, Math.sin(az) * out, 1]);
      const at = add(from, [0, 0, -(i % 3) * len * 0.06]);
      const stalk = arc(at, dir, Z, reach * (0.75 + 0.3 * rnd()), 0, -0.25, 6);
      tubeInto(green, stalk, 1.8, 1.4, 0.55, 5);
      const end = along(stalk, 1);
      if (isBud) {
        budAt(o.greenBuds ? green : heads, end.p, end.d, o.budLen * (0.8 + 0.4 * rnd()), rnd, o.slim);
        if (cx) calyx(green, end.p, end.d, o.budLen * 0.35, 0.5);
      } else {
        const r = o.r * (0.8 + 0.3 * rnd());
        headAt(st, build, add(end.p, mul(end.d, r * 0.5)), end.d, r, seed + i, rnd() * 6);
        if (cx) calyx(green, end.p, end.d, r * cx);
      }
    }
    if (typeof o.leaf === "function") o.leaf(green, main, len, rnd);
    else if (o.leaf === "rose") {
      [0.3, 0.5, 0.7].forEach((t, i) => roseLeaf(green, along(main, t).p, unit([Math.cos(i * 2.4), Math.sin(i * 2.4), 0.9]), Math.min(38, len * 0.06), rnd));
    } else {
      [0.25, 0.45, 0.65, 0.85].forEach((t, i) => {
        const { p } = along(main, t);
        for (const sd of [1, -1]) {
          const az = (i % 2 ? Math.PI / 2 : 0) + (sd > 0 ? 0 : Math.PI);
          leafInto(green, p, unit([Math.cos(az), Math.sin(az), 1.1]), Z, 72, 26, { shape: "lance", fold: 0.35, droop: 0.4, dark: 0.5, light: 0.8 });
        }
      });
    }
    return st;
  };

/** `path` walked again in `n` even steps — fine enough for a radius that bumps along it. */
export function resample(path: V3[], n: number): V3[] {
  if (n <= path.length) return path;
  return Array.from({ length: n }, (_, i) => along(path, i / (n - 1)).p);
}

/** A tube along `path` whose radius is `rad(t)` (t 0–1 along it): a chenille tassel, a plume's
 *  branchlet, a fruit's finger. */
export function tubeVarInto(m: BloomMesh, path: V3[], rad: (t: number) => number, shade = 0.62, sides = 5): void {
  if (path.length < 2) return;
  const start = m.positions.length / 3;
  for (let i = 0; i < path.length; i++) {
    const d = unit(sub(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)]));
    const [a, b] = across(d, Math.abs(d[2]) > 0.95 ? [1, 0, 0] : Z);
    const t = i / (path.length - 1);
    const r = rad(t);
    for (let j = 0; j < sides; j++) {
      const th = (j / sides) * Math.PI * 2;
      m.positions.push(...add(path[i], add(mul(a, Math.cos(th) * r), mul(b, Math.sin(th) * r))));
      const sh = shade * (0.85 + 0.15 * Math.cos(th)) * (0.9 + 0.1 * t);
      m.colours.push(sh, sh, sh);
    }
  }
  for (let i = 0; i + 1 < path.length; i++) {
    for (let j = 0; j < sides; j++) {
      const a = start + i * sides + j;
      const b = start + i * sides + ((j + 1) % sides);
      m.indices.push(a, b, b + sides, a, b + sides, a + sides);
    }
  }
}

/** A small low-poly ball (a berry, a bead of a chenille tassel, a tiny floret seen far off). */
export function beadInto(m: BloomMesh, c: V3, r: number, shade: number, squash = 1): void {
  const start = m.positions.length / 3;
  const LAT = 3;
  const LON = 6;
  for (let i = 0; i <= LAT; i++) {
    const th = (i / LAT) * Math.PI;
    for (let j = 0; j < LON; j++) {
      const ph = ((j + (i % 2) * 0.5) / LON) * Math.PI * 2;
      m.positions.push(c[0] + r * Math.sin(th) * Math.cos(ph), c[1] + r * Math.sin(th) * Math.sin(ph), c[2] + r * squash * Math.cos(th));
      const s = shade * (0.8 + 0.2 * (1 - i / LAT));
      m.colours.push(s, s, s);
    }
  }
  for (let i = 0; i < LAT; i++) {
    for (let j = 0; j < LON; j++) {
      const a = start + i * LON + j;
      const b = start + i * LON + ((j + 1) % LON);
      m.indices.push(a, a + LON, b, b, a + LON, b + LON);
    }
  }
}

/** A dome (a ray flower's disc, a fruit): `r` across, `h` high, from z0 up; shaded dark at its rim to
 *  `shade` at its top, `rings` of florets marked as faint bands. */
export function domeInto(m: BloomMesh, z0: number, r: number, h: number, shade: number, rings = 0): void {
  const start = m.positions.length / 3;
  const LAT = 5;
  const LON = 14;
  m.positions.push(0, 0, z0 + h);
  m.colours.push(shade, shade, shade);
  for (let i = 1; i <= LAT; i++) {
    const t = i / LAT;
    const th = t * (Math.PI / 2);
    const band = rings ? 0.9 + 0.1 * Math.cos(t * rings * Math.PI * 2) : 1;
    for (let j = 0; j < LON; j++) {
      const ph = (j / LON) * Math.PI * 2;
      m.positions.push(r * Math.sin(th) * Math.cos(ph), r * Math.sin(th) * Math.sin(ph), z0 + h * Math.cos(th));
      const s = shade * (1 - 0.35 * t) * band;
      m.colours.push(s, s, s);
    }
  }
  for (let j = 0; j < LON; j++) m.indices.push(start, start + 1 + j, start + 1 + ((j + 1) % LON));
  for (let i = 1; i < LAT; i++) {
    for (let j = 0; j < LON; j++) {
      const a = start + 1 + (i - 1) * LON + j;
      const b = start + 1 + (i - 1) * LON + ((j + 1) % LON);
      m.indices.push(a, a + LON, b, b, a + LON, b + LON);
    }
  }
}

// The flower library's plant models (spec 2026-12-15-flower-library §1, step 2): each plant of batch 1
// as it grows — its head, a sprig of a green, and the whole cut stem — built of petals, leaves and
// tubes into ONE vertex-shaded mesh per material (the heads in the flower's colour, the green parts
// in the green's). Pure numbers in the plan frame (mm, z up), the same every time for the same seed;
// components/scene/scene-geometry.ts draws them as a "bloom" Part (`form` plant-head / plant-sprig /
// plant-stem / plant-stem-green / plant-stem-accent, `plant` its library id).
//
// Judged against בוקי's photographs on the batch's board (docs/superpowers/specs/2026-12-15-flower-
// library/plants.md) — photographs are references only, never textures (DECIDE 2).
//
//   head   — about its CENTRE, opening up +z, its widest ring `r` (as ./flowers.ts bloomMesh): what an
//            automatic arrangement lays on its dome (DECIDE 12).
//   sprig  — a green's sprig from the origin along +x, rising and arching over, `len` long: what an
//            automatic arrangement lays where it laid one leaf.
//   stem   — the whole cut stem standing up +z from the origin, `len` tall: a stem product (a supplier's
//            "ורד אוולנש 60 ס״מ") and, from step 3, every placed stem.
import { type BloomMesh, emptyMesh, normalise, type Petal, petalInto, ring, rng } from "./petals";

type V3 = [number, number, number];

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => {
  const L = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / L, a[1] / L, a[2] / L];
};
const GOLDEN = 2.39996;
const Z: V3 = [0, 0, 1];

/** Two unit vectors across `d`, the first as near `hint` as it can be. */
function across(d: V3, hint: V3 = Z): [V3, V3] {
  let a = sub(hint, mul(d, dot(hint, d)));
  if (Math.hypot(...a) < 1e-6) a = sub([1, 0, 0], mul(d, d[0]));
  a = unit(a);
  return [a, cross(d, a)];
}

/** `src` (built about the origin, its axis +z) laid into `dst` with its axis along `dir`, turned
 *  `spin` about it, scaled `k` and moved to `at`. */
function placeInto(dst: BloomMesh, src: BloomMesh, at: V3, dir: V3, spin = 0, k = 1): void {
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
function tubeInto(m: BloomMesh, path: V3[], r0: number, r1: number, shade = 0.62, sides = 5): void {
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
function arc(o: V3, dir: V3, up: V3, len: number, lift: number, droop: number, steps = 10, wobble?: (t: number) => V3): V3[] {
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
function along(path: V3[], t: number): { p: V3; d: V3 } {
  const x = Math.max(0, Math.min(1, t)) * (path.length - 1);
  const i = Math.min(path.length - 2, Math.floor(x));
  const k = x - i;
  const d = sub(path[i + 1], path[i]);
  return { p: add(path[i], mul(d, k)), d: unit(d) };
}

type LeafShape = "ovate" | "round" | "lance" | "needle";

/** One leaf from `base` along `dir`, its face toward `up` (as near as it can be), `len` long and
 *  `wid` across at its widest; its halves folded up `fold` (radians), its tip drooping `droop` back
 *  toward −up. Shaded dark at the foot to light at the tip, the midrib darker. */
function leafInto(m: BloomMesh, base: V3, dir: V3, up: V3, len: number, wid: number, o: { shape?: LeafShape; fold?: number; droop?: number; dark?: number; light?: number; rows?: number } = {}): void {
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
function ballInto(m: BloomMesh, c: V3, r: number, shade: number, squash = 1): void {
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

// --- the heads (about the origin, opening up +z; normalised by the caller) ---------------------------

const P = (o: Partial<Petal> & Pick<Petal, "len" | "wid" | "open">): Omit<Petal, "az"> => ({ base: 0.05, z0: 0, curl: 0, cup: 0.6, twist: 0, rows: 6, dark: 0.66, light: 1, cols: 7, ...o });

/** A hybrid tea rose (ורד, "אוולנש"): a high spiralled centre in rings that open outward, the outer
 *  petals broad and rolled back to a point at their tips. */
function hybridTea(m: BloomMesh, rnd: () => number): void {
  ring(m, 3, 0, rnd, P({ base: 0.02, z0: 0.26, len: 0.5, wid: 0.28, open: 0, curl: -0.1, cup: 1.2, twist: 0.06, rows: 4, dark: 0.55, light: 0.82 }));
  ring(m, 4, GOLDEN, rnd, P({ base: 0.06, z0: 0.12, len: 0.6, wid: 0.38, open: 0.08, cup: 1.0, twist: 0.05, dark: 0.6, light: 0.88 }));
  ring(m, 5, 2 * GOLDEN, rnd, P({ base: 0.1, z0: 0, len: 0.7, wid: 0.48, open: 0.2, curl: 0.35, cup: 0.85, twist: 0.05, dark: 0.66, light: 0.95 }));
  ring(m, 5, 3 * GOLDEN, rnd, P({ base: 0.13, z0: -0.12, len: 0.78, wid: 0.55, open: 0.35, curl: 0.9, cup: 0.7, twist: 0.05, dark: 0.7, light: 1 }));
  ring(m, 5, 4 * GOLDEN, rnd, P({ base: 0.15, z0: -0.22, len: 0.78, wid: 0.58, open: 0.55, curl: 1.2, cup: 0.55, twist: 0.05, dark: 0.72, light: 0.98 }));
}

/** A spray rose's small head: fewer petals, open wider, a little bud at its heart. */
function sprayRose(m: BloomMesh, rnd: () => number): void {
  ring(m, 3, 0, rnd, P({ base: 0.02, z0: 0.2, len: 0.42, wid: 0.3, open: 0.02, cup: 1.1, twist: 0.08, rows: 4, dark: 0.58, light: 0.85 }));
  ring(m, 5, GOLDEN, rnd, P({ base: 0.07, z0: 0.06, len: 0.6, wid: 0.46, open: 0.25, curl: 0.5, cup: 0.8, twist: 0.06, dark: 0.64, light: 0.95 }));
  ring(m, 6, 2 * GOLDEN, rnd, P({ base: 0.12, z0: -0.08, len: 0.66, wid: 0.52, open: 0.55, curl: 1.0, cup: 0.6, dark: 0.7, light: 1 }));
  ring(m, 5, 3 * GOLDEN, rnd, P({ base: 0.15, z0: -0.16, len: 0.6, wid: 0.5, open: 0.9, curl: 0.8, cup: 0.45, dark: 0.72, light: 0.97 }));
}

/** An English (garden) rose (ורד אנגלי): a shallow bowl of broad petals packed with many short ones,
 *  its top flat and quartered rather than a high centre. */
function gardenRose(m: BloomMesh, rnd: () => number): void {
  ring(m, 5, 0.3, rnd, P({ base: 0.16, z0: -0.12, len: 0.62, wid: 0.56, open: 1.12, curl: 0.3, cup: 0.45, dark: 0.7, light: 0.98 }));
  ring(m, 6, 0, rnd, P({ base: 0.1, z0: -0.05, len: 0.62, wid: 0.6, open: 0.55, curl: -0.3, cup: 0.7, twist: 0.1, dark: 0.66, light: 0.98 }));
  const inner: [n: number, base: number, open: number][] = [
    [10, 0.3, 1.0],
    [9, 0.22, 0.75],
    [8, 0.14, 0.5],
    [7, 0.07, 0.3],
    [5, 0.02, 0.15],
  ];
  inner.forEach(([n, base, open], i) => {
    ring(m, n, i * GOLDEN, rnd, P({ base, z0: 0.3 - 0.02 * i, len: 0.24, wid: 0.22, open, curl: -0.5, cup: 0.95, twist: 0.4, wave: 0.18, rows: 3, dark: 0.58, light: 0.9 }));
  });
}

/** A peony (פיאוני) at its full: broad guard petals cupping a crumpled ball of ruffled ones. */
function peony(m: BloomMesh, rnd: () => number): void {
  // The guard petals cup the ball from below and round its side.
  ring(m, 6, 0, rnd, P({ base: 0.16, z0: -0.28, len: 0.72, wid: 0.62, open: 0.6, curl: -0.4, cup: 0.85, twist: 0.08, wave: 0.1, dark: 0.66, light: 1 }));
  // The bomb: forty small crumpled petals filling it, curling in.
  for (let k = 0; k < 5; k++) {
    ring(m, 8, k * GOLDEN, rnd, P({ base: 0.02 + 0.05 * k, z0: 0.24 - 0.09 * k, len: 0.4, wid: 0.3, open: 0.05 + 0.18 * k, curl: -0.7, cup: 0.95, twist: 0.6, wave: 0.3, waves: 4, rows: 4, cols: 5, dark: 0.6 + 0.04 * k, light: 0.95 }));
  }
}

/** A double lisianthus (ליזיאנטוס): a ruffled cup, its petals spiralled and frilled at the edge. */
function lisianthus(m: BloomMesh, rnd: () => number): void {
  ring(m, 5, 0, rnd, P({ base: 0.03, z0: 0.12, len: 0.5, wid: 0.42, open: 0.15, cup: 1, twist: 0.5, wave: 0.2, cols: 7, dark: 0.62, light: 0.9 }));
  ring(m, 5, GOLDEN, rnd, P({ base: 0.07, z0: 0.0, len: 0.66, wid: 0.55, open: 0.45, curl: 0.2, cup: 0.75, twist: 0.4, wave: 0.22, cols: 7, dark: 0.68, light: 0.97 }));
  ring(m, 5, 2 * GOLDEN, rnd, P({ base: 0.1, z0: -0.1, len: 0.76, wid: 0.62, open: 0.72, curl: 0.4, cup: 0.6, twist: 0.35, wave: 0.2, cols: 7, dark: 0.72, light: 1 }));
}

/** A calla's spathe (קאלה): ONE petal wrapped into a funnel, nearly closed at its foot, opening to a
 *  flared lip whose back rises to a curled point; the opening faces +x. */
function callaSpathe(m: BloomMesh): void {
  const rows = 14;
  const cols = 21;
  const start = m.positions.length / 3;
  for (let i = 0; i < rows; i++) {
    const v = i / (rows - 1);
    const wrap = 2 * Math.PI * (0.97 - 0.2 * v);
    const flare = v > 0.62 ? 0.5 * ((v - 0.62) / 0.38) ** 2 : 0;
    const rho = 0.05 + 0.4 * Math.pow(v, 1.35);
    for (let j = 0; j < cols; j++) {
      const u = j / (cols - 1);
      const th = Math.PI + (u - 0.5) * wrap;
      const back = Math.max(0, -Math.cos(th));
      // The front edges roll out at the lip.
      const edge = Math.abs(u - 0.5) * 2;
      const r = rho * (1 + flare * (0.75 + 0.15 * edge));
      const z = 1.05 * v + 0.42 * v ** 3 * back ** 2 - 0.05 * flare * edge * edge;
      m.positions.push(r * Math.cos(th), r * Math.sin(th), z);
      const s = 0.62 + 0.38 * Math.pow(v, 0.7);
      m.colours.push(s, s, s);
    }
  }
  for (let i = 0; i + 1 < rows; i++) {
    for (let j = 0; j + 1 < cols; j++) {
      const a = start + i * cols + j;
      m.indices.push(a, a + 1, a + cols + 1, a, a + cols + 1, a + cols);
    }
  }
}

/** A phalaenopsis (סחלב פלנופסיס): flat — a sepal up, two down and out, two broad round petals across,
 *  the lip curled at the heart. Its top is +y. */
function phalaenopsis(m: BloomMesh): void {
  const up = Math.PI / 2;
  petalInto(m, { az: up, ...P({ base: 0.05, len: 0.62, wid: 0.26, open: 1.45, curl: 0.08, cup: 0.25, point: 0.2, dark: 0.82, light: 1 }) });
  for (const s of [1, -1]) petalInto(m, { az: up + s * 2.35, ...P({ base: 0.05, len: 0.6, wid: 0.25, open: 1.45, curl: 0.1, cup: 0.25, point: 0.2, dark: 0.8, light: 1 }) });
  for (const s of [1, -1]) petalInto(m, { az: (s > 0 ? 0 : Math.PI) + s * 0.18, ...P({ base: 0.05, z0: 0.01, len: 0.6, wid: 0.52, open: 1.38, curl: 0.12, cup: 0.18, cols: 7, dark: 0.84, light: 1 }) });
  petalInto(m, { az: -up, ...P({ base: 0.03, z0: 0.04, len: 0.34, wid: 0.2, open: 1.0, curl: 0.95, cup: 1.0, rows: 4, dark: 0.55, light: 0.82 }) });
  for (const s of [1, -1]) petalInto(m, { az: -up + s * 0.7, ...P({ base: 0.03, z0: 0.05, len: 0.2, wid: 0.11, open: 0.75, curl: 0.6, cup: 0.9, rows: 3, cols: 3, dark: 0.6, light: 0.85 }) });
  // The column, standing over the lip.
  petalInto(m, { az: up, ...P({ base: 0, z0: 0.02, len: 0.14, wid: 0.06, open: 0.5, cup: 1, rows: 3, cols: 3, dark: 0.7, light: 0.85 }) });
}

/** A floret of four sepals — a hydrangea's. */
function floret(rnd: () => number, n = 4, len = 0.13): BloomMesh {
  const f = emptyMesh();
  ring(f, n, rnd() * Math.PI, rnd, { base: 0.01, z0: 0, len, wid: len * 0.78, open: 1.3, curl: 0.2, cup: 0.3, twist: 0.05, rows: 3, dark: 0.62, light: 1, cols: 3 });
  return f;
}

/** A hydrangea's mophead (הורטנזיה): sixty-odd four-sepalled florets over a dome, a dark heart showing
 *  between them. Radius 0.5 about the origin. */
function hydrangea(m: BloomMesh, rnd: () => number): void {
  ballInto(m, [0, 0, -0.02], 0.44, 0.38, 0.9);
  const N = 68;
  const capCos = Math.cos((108 * Math.PI) / 180);
  for (let i = 0; i < N; i++) {
    const h = 1 - (1 - capCos) * ((i + 0.5) / N);
    const th = Math.acos(h);
    const ph = i * GOLDEN;
    const n: V3 = [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th) * 0.9];
    const at = mul(unit(n), 0.47 + 0.03 * rnd());
    placeInto(m, floret(rnd, 4, 0.11 + 0.04 * rnd()), at, unit(add(n, [(rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.4, 0])), rnd() * 6);
  }
}

/** Gypsophila's double florets: a puff of tiny pompoms with air between them, radius 0.5. */
function gypsCloud(m: BloomMesh, rnd: () => number, count = 30): void {
  const placed: V3[] = [];
  for (let tries = 0; placed.length < count && tries < count * 40; tries++) {
    const p: V3 = [(rnd() * 2 - 1) * 0.45, (rnd() * 2 - 1) * 0.45, (rnd() * 2 - 1) * 0.3 + 0.1];
    if (Math.hypot(p[0], p[1], p[2] * 1.3) > 0.45) continue;
    if (placed.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < 0.12)) continue;
    placed.push(p);
  }
  for (const p of placed) placeInto(m, pompom(rnd), p, unit(add(p, [0, 0, 0.3])), rnd() * 6, 0.95 + 0.35 * rnd());
}

/** One double gypsophila floret: two rings of tiny petals cupped into a ball. */
function pompom(rnd: () => number): BloomMesh {
  const f = emptyMesh();
  ring(f, 6, 0, rnd, { base: 0.01, z0: 0, len: 0.09, wid: 0.06, open: 1.0, curl: 0.1, cup: 0.6, twist: 0, rows: 2, dark: 0.82, light: 1, cols: 3 });
  ring(f, 5, 0.5, rnd, { base: 0.005, z0: 0.01, len: 0.07, wid: 0.05, open: 0.4, curl: 0, cup: 0.8, twist: 0.2, rows: 2, dark: 0.85, light: 1, cols: 3 });
  return f;
}

/** A closed bud: petals wrapped tight into a point (a lisianthus's, a rose's), length 1 along +z. */
function bud(rnd: () => number, n = 5, slim = 0.25): BloomMesh {
  const b = emptyMesh();
  ring(b, n, 0, rnd, { base: 0.02, z0: 0, len: 1, wid: slim, open: 0.05, curl: -0.08, cup: 1.05, twist: 0.5, rows: 5, dark: 0.6, light: 0.95, cols: 3, point: 0.8 });
  return b;
}

type HeadBuilder = (m: BloomMesh, rnd: () => number) => void;

/** Each modelled plant's head. */
const HEADS: Readonly<Record<string, HeadBuilder>> = {
  rose: hybridTea,
  "spray-rose": sprayRose,
  "english-rose": gardenRose,
  peony,
  lisianthus,
  calla: (m) => callaSpathe(m),
  phalaenopsis: (m) => phalaenopsis(m),
  hydrangea,
  gypsophila: (m, rnd) => gypsCloud(m, rnd),
};

/** The plants whose head is modelled (batch 1's flowers). */
export const HEADED_PLANTS: ReadonlySet<string> = new Set(Object.keys(HEADS));

/** A modelled plant's head, its widest ring `r`, centred on the middle of its height, opening up +z;
 *  null for a plant not modelled yet (it draws as its kind, as before). */
export function plantHeadMesh(plant: string, r: number, seed: number): BloomMesh | null {
  const build = HEADS[plant];
  if (!build) return null;
  const m = emptyMesh();
  build(m, rng(seed));
  normalise(m, r);
  return m;
}

/** A calla's spadix — the yellow finger in its funnel — in the frame of its head of radius `r`
 *  (plantHeadMesh): from `from` up `h`, `rad` thick, leaning `leanDeg` toward the opening. */
export function callaSpadix(r: number): { from: number; h: number; rad: number } {
  const m = emptyMesh();
  callaSpathe(m);
  const { k, mid } = normalise(m, r);
  return { from: (0.1 - mid) * k, h: 0.55 * k, rad: 0.045 * k };
}

// --- the greens' sprigs (from the origin along +x) ----------------------------------------------------

type SprigBuilder = (m: BloomMesh, o: V3, dir: V3, up: V3, len: number, rnd: () => number) => void;

/** Silver-dollar eucalyptus (אקליפטוס מטבעות): a thin stem with round leaves in opposite pairs, each
 *  pair a quarter turn on the last, smaller toward the tip. */
const eucalyptusSprig: SprigBuilder = (m, o, dir, up, len, rnd) => {
  const path = arc(o, dir, up, len, 0.3, 0.75, 10);
  tubeInto(m, path, Math.max(1.6, len * 0.009), 0.9, 0.5);
  const pairs = Math.max(3, Math.round(len / 32));
  const [s0, f0] = across(unit(dir), up);
  for (let k = 0; k < pairs; k++) {
    const t = 0.1 + 0.86 * (k / Math.max(1, pairs - 1));
    const { p, d } = along(path, t);
    const size = Math.min(62, len * 0.24) * (1 - 0.5 * t) * (0.9 + 0.2 * rnd());
    const side = k % 2 ? f0 : s0;
    for (const sg of [1, -1]) {
      const out = unit(add(mul(side, sg * 0.9), mul(d, 0.45)));
      leafInto(m, p, out, up, size, size * 0.88, { shape: "round", fold: 0.18, droop: 0.25, dark: 0.7, light: 1 });
    }
  }
};

/** Italian ruscus (רוסקוס): a zigzag stem with narrow pointed leaves set alternately, sweeping
 *  forward, one at its tip. */
const ruscusSprig: SprigBuilder = (m, o, dir, up, len, rnd) => {
  const [s0] = across(unit(dir), up);
  const nodes = Math.max(4, Math.round(len / 55));
  const zig = (t: number): V3 => mul(s0, Math.sin(t * nodes * Math.PI) * len * 0.012);
  // The stem stops short of the sprig's length: its tip leaf reaches the rest.
  const path = arc(o, dir, up, len * 0.78, 0.22, 0.45, nodes * 2, zig);
  tubeInto(m, path, Math.max(1.5, len * 0.007), 0.8, 0.45);
  for (let k = 0; k < nodes; k++) {
    const t = 0.15 + 0.8 * (k / nodes);
    const { p, d } = along(path, t);
    const sg = k % 2 ? 1 : -1;
    const size = Math.min(85, len * 0.3) * (1 - 0.25 * t) * (0.9 + 0.2 * rnd());
    leafInto(m, p, unit(add(add(mul(d, 0.8), mul(s0, sg * 0.62)), mul(up, 0.12))), up, size, size * 0.28, { shape: "lance", fold: 0.3, droop: 0.35, dark: 0.55, light: 0.9 });
  }
  const tip = along(path, 1);
  leafInto(m, tip.p, tip.d, up, Math.min(70, len * 0.2), Math.min(70, len * 0.2) * 0.26, { shape: "lance", fold: 0.3, droop: 0.2, dark: 0.55, light: 0.9 });
};

/** Asparagus plumosus (אספרגוס פלומוזיס): a flat triangle of lace — branchlets set alternately off a
 *  wiry rachis, longest at its foot, each fringed with needle-fine cladodes. */
const plumosusSprig: SprigBuilder = (m, o, dir, up, len, rnd) => {
  const path = arc(o, dir, up, len, 0.12, 0.3, 12);
  tubeInto(m, path, 1.2, 0.6, 0.55, 4);
  const [s0] = across(unit(dir), up);
  const n = Math.max(6, Math.round(len / 22));
  for (let k = 0; k < n; k++) {
    const t = 0.06 + 0.9 * (k / n);
    const { p, d } = along(path, t);
    const sg = k % 2 ? 1 : -1;
    const L = len * 0.42 * Math.pow(1 - t, 0.85) + 10;
    const bdir = unit(add(mul(d, 0.55), add(mul(s0, sg * 0.82), mul(up, (rnd() - 0.5) * 0.25))));
    const steps = Math.max(2, Math.round(L / 3.2));
    for (let i = 0; i < steps; i++) {
      const s = i / steps;
      const q = add(p, mul(bdir, L * s));
      const nl = 11 * (1 - 0.5 * s) + 3;
      for (const sd of [1, -1]) {
        const ndir = unit(add(mul(bdir, 0.6), add(mul(cross(bdir, up), sd * 0.75), mul(up, 0.15))));
        const tipP = add(q, mul(ndir, nl));
        const w = mul(bdir, 1.1);
        const start = m.positions.length / 3;
        m.positions.push(...sub(q, w), ...add(q, w), ...tipP);
        m.colours.push(0.66, 0.66, 0.66, 0.66, 0.66, 0.66, 1, 1, 1);
        m.indices.push(start, start + 1, start + 2);
      }
    }
    // The branchlet's own wire.
    const a = p;
    const b = add(p, mul(bdir, L));
    const w = mul(cross(bdir, up), 0.5);
    const start = m.positions.length / 3;
    m.positions.push(...sub(a, w), ...add(a, w), ...add(b, w), ...sub(b, w));
    m.colours.push(0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 0.7, 0.7, 0.7, 0.7, 0.7, 0.7);
    m.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
};

const SPRIGS: Readonly<Record<string, SprigBuilder>> = {
  eucalyptus: eucalyptusSprig,
  ruscus: ruscusSprig,
  plumosus: plumosusSprig,
};

/** The greens whose sprig is modelled (batch 1's). */
export const SPRIG_PLANTS: ReadonlySet<string> = new Set(Object.keys(SPRIGS));

/** A modelled green's sprig from the origin along +x, rising and arching over, `len` long; null for a
 *  green not modelled yet. */
export function plantSprigMesh(plant: string, len: number, seed: number): BloomMesh | null {
  const build = SPRIGS[plant];
  if (!build) return null;
  const m = emptyMesh();
  build(m, [0, 0, 0], [1, 0, 0], Z, len, rng(seed));
  return m;
}

// --- the whole stem (standing up +z from the origin) ----------------------------------------------------

/** A whole cut stem: its heads (in the flower's colour), its green parts (stem, leaves, calyx — in the
 *  green's) and, for a calla, its spadix (`accent`, yellow). */
export interface StemMesh {
  heads: BloomMesh;
  green: BloomMesh;
  accent?: BloomMesh;
}

/** A rose's compound leaf: a stalk out from `p` along `dir` and five toothless leaflets on it. */
function roseLeaf(m: BloomMesh, p: V3, dir: V3, size: number, rnd: () => number): void {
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
function calyx(m: BloomMesh, p: V3, dir: V3, len: number, back = 0.9): void {
  const [a, b] = across(unit(dir), Z);
  for (let i = 0; i < 5; i++) {
    const t = (i / 5) * Math.PI * 2;
    const out = unit(add(add(mul(a, Math.cos(t)), mul(b, Math.sin(t))), mul(unit(dir), -back)));
    leafInto(m, p, out, unit(dir), len, len * 0.22, { shape: "lance", fold: 0.2, droop: -0.3, dark: 0.5, light: 0.75, rows: 4 });
  }
}

/** A head of `plant` set at `at` looking along `dir`, its widest ring `r`. */
function headAt(dst: BloomMesh, plant: string, at: V3, dir: V3, r: number, seed: number, spin = 0): void {
  const h = plantHeadMesh(plant, r, seed);
  if (h) placeInto(dst, h, at, dir, spin);
}

/** A closed bud at `at` along `dir`, `len` long. */
function budAt(dst: BloomMesh, at: V3, dir: V3, len: number, rnd: () => number, slim = 0.25): void {
  placeInto(dst, bud(rnd, 5, slim), at, dir, rnd() * 6, len);
}

type StemBuilder = (len: number, rnd: () => number, seed: number) => StemMesh;

/** A single-headed stem: the head at the top on a gently bowed stem, leaves on its upper part. */
const singleHead =
  (plant: string, o: { r: number; nod: number; stemR: number; leaves: "rose" | "peony" | "hydrangea" | "none"; calyx?: number }): StemBuilder =>
  (len, rnd, seed) => {
    const heads = emptyMesh();
    const green = emptyMesh();
    // The head's own height decides where the stem stops: its top is the stem's length.
    const hm = plantHeadMesh(plant, o.r, seed);
    let zHi = o.r * 0.5;
    if (hm) for (let i = 2; i < hm.positions.length; i += 3) zHi = Math.max(zHi, hm.positions[i]);
    const top = Math.max(80, len - o.r * 0.55 - zHi);
    const path = arc([0, 0, 0], Z, [1, 0, 0], top, 0, 0, 12, (t) => [len * 0.015 * Math.sin(Math.PI * t) + o.nod * 30 * t * t, 0, 0]);
    tubeInto(green, path, o.stemR, o.stemR * 0.85, 0.55, 6);
    const end = along(path, 1);
    const look = unit(add(end.d, [Math.sin(o.nod), 0, 0]));
    const at = add(end.p, mul(look, o.r * 0.55));
    if (hm) placeInto(heads, hm, at, look);
    if (o.calyx) calyx(green, add(end.p, mul(look, o.r * 0.1)), look, o.calyx);
    if (o.leaves === "rose") {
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
    return { heads, green };
  };

/** A branching spray (ורד ספריי, ליזיאנטוס): a main stem that parts near its top into stalks, each to
 *  a head or a bud. */
const spray =
  (plant: string, o: { r: number; heads: number; buds: number; leaf: "rose" | "pairs"; budLen: number; slim: number }): StemBuilder =>
  (len, rnd, seed) => {
    const heads = emptyMesh();
    const green = emptyMesh();
    const fork = len * 0.62;
    const main = arc([0, 0, 0], Z, [1, 0, 0], fork, 0, 0, 10, (t) => [len * 0.012 * Math.sin(Math.PI * t), 0, 0]);
    tubeInto(green, main, 3.2, 2.8, 0.52, 6);
    const from = along(main, 1).p;
    const n = o.heads + o.buds;
    for (let i = 0; i < n; i++) {
      const az = i * GOLDEN + rnd() * 0.4;
      const isBud = i >= o.heads;
      const reach = len - fork - (isBud ? 20 : o.r * 0.8);
      const out = 0.28 + 0.35 * rnd();
      const dir = unit([Math.cos(az) * out, Math.sin(az) * out, 1]);
      const at = add(from, [0, 0, -(i % 3) * len * 0.06]);
      const stalk = arc(at, dir, Z, reach * (0.75 + 0.3 * rnd()), 0, -0.25, 6);
      tubeInto(green, stalk, 1.8, 1.4, 0.55, 5);
      const end = along(stalk, 1);
      if (isBud) {
        budAt(heads, end.p, end.d, o.budLen * (0.8 + 0.4 * rnd()), rnd, o.slim);
        calyx(green, end.p, end.d, o.budLen * 0.35, 0.5);
      } else {
        const r = o.r * (0.8 + 0.3 * rnd());
        headAt(heads, plant, add(end.p, mul(end.d, r * 0.5)), end.d, r, seed + i, rnd() * 6);
        calyx(green, end.p, end.d, r * 0.45);
      }
    }
    if (o.leaf === "rose") {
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
    return { heads, green };
  };

/** Gypsophila: a wiry stem forking again and again into a cloud of tiny florets. */
const gypsStem: StemBuilder = (len, rnd, seed) => {
  const heads = emptyMesh();
  const green = emptyMesh();
  const trunk = len * 0.45;
  tubeInto(green, arc([0, 0, 0], Z, [1, 0, 0], trunk, 0, 0, 6), 2.4, 2, 0.55, 5);
  const branch = (p: V3, d: V3, L: number, depth: number) => {
    const path = arc(p, d, Z, L, 0, 0.1, 3);
    tubeInto(green, path, Math.max(0.5, 1.6 - depth * 0.3), Math.max(0.4, 1.4 - depth * 0.3), 0.6, 3);
    const end = along(path, 1);
    if (depth >= 4) {
      const cluster = emptyMesh();
      gypsCloud(cluster, rnd, 5);
      placeInto(heads, cluster, end.p, end.d, rnd() * 6, 26);
      return;
    }
    const kids = depth < 2 ? 3 : 2;
    const [a, b] = across(end.d, Z);
    for (let k = 0; k < kids; k++) {
      const az = (k / kids) * Math.PI * 2 + rnd() * 1.2;
      const spread = 0.45 + 0.25 * rnd();
      const nd = unit(add(end.d, add(mul(a, Math.cos(az) * spread), mul(b, Math.sin(az) * spread))));
      branch(end.p, nd, L * (0.62 + 0.15 * rnd()), depth + 1);
    }
  };
  branch([0, 0, trunk], Z, (len - trunk) * 0.42, 0);
  void seed;
  return { heads, green };
};

/** A phalaenopsis spray: a stem rising, then arching over with its flowers set along the arch, all
 *  facing one way (+y, the room's front), buds at its tip. */
const orchidStem: StemBuilder = (len, rnd, seed) => {
  const heads = emptyMesh();
  const green = emptyMesh();
  const rise = arc([0, 0, 0], Z, [1, 0, 0], len * 0.45, 0, 0, 6);
  const arch = arc(along(rise, 1).p, Z, [1, 0, 0], len * 0.62, 0, -1.9, 12);
  tubeInto(green, [...rise, ...arch.slice(1)], 3.2, 2.2, 0.5, 6);
  const flowers = 8;
  for (let i = 0; i < flowers; i++) {
    const t = 0.12 + 0.7 * (i / flowers);
    const { p, d } = along(arch, t);
    const face = unit(add([0, 1, 0], mul(d, -0.15)));
    const r = 46 * (1 - 0.18 * (i / flowers));
    const stalkEnd = add(p, add(mul(face, 18), [0, 0, -8]));
    tubeInto(green, [p, stalkEnd], 1.2, 1.1, 0.55, 4);
    // Its top (+y of the head) up along the stem's way out.
    headAt(heads, "phalaenopsis", add(stalkEnd, mul(face, 4)), face, r, seed + i, Math.PI + (i % 2 ? 0.15 : -0.15));
  }
  for (let k = 0; k < 3; k++) {
    const { p, d } = along(arch, 0.86 + 0.045 * k);
    budAt(heads, p, unit(add(d, [0, 0.5, 0])), 24 - 5 * k, rnd, 0.42);
  }
  return { heads, green };
};

/** A calla: a smooth stem, the spathe at its top looking up and out, its spadix inside. */
const callaStem: StemBuilder = (len, rnd, seed) => {
  const heads = emptyMesh();
  const green = emptyMesh();
  const accent = emptyMesh();
  const r = 48;
  const top = len - r * 0.8;
  const path = arc([0, 0, 0], Z, [1, 0, 0], top, 0, -0.35, 12);
  tubeInto(green, path, 6, 5, 0.6, 8);
  const end = along(path, 1);
  const look = unit(add(end.d, [0.25, 0, 0]));
  const h = plantHeadMesh("calla", r, seed);
  const at = add(end.p, mul(look, r * 0.45));
  if (h) placeInto(heads, h, at, look);
  const s = callaSpadix(r);
  tubeInto(accent, [add(at, mul(look, s.from)), add(at, mul(look, s.from + s.h))], s.rad, s.rad * 0.7, 1, 6);
  void rnd;
  return { heads, green, accent };
};

/** A green standing up: its sprig grown upward, with side shoots off it. */
const greenStem =
  (plant: string, sides: number): StemBuilder =>
  (len, rnd) => {
    const green = emptyMesh();
    const sprig = SPRIGS[plant];
    // A plumosus is a long bare stalk with a flat frond at its top; the others leaf all the way up.
    if (plant === "plumosus") {
      const stalk = arc([0, 0, 0], Z, [1, 0, 0], len * 0.5, 0, 0, 6);
      tubeInto(green, stalk, 2, 1.5, 0.55, 4);
      const top = along(stalk, 1).p;
      sprig(green, top, unit([0.7, 0, 1]), Z, len * 0.5, rnd);
      sprig(green, along(stalk, 0.75).p, unit([-0.8, 0.2, 0.7]), Z, len * 0.32, rnd);
      return { heads: emptyMesh(), green };
    }
    sprig(green, [0, 0, 0], Z, [1, 0, 0], len, rnd);
    for (let k = 0; k < sides; k++) {
      const t = 0.35 + 0.4 * (k / Math.max(1, sides));
      const az = k * GOLDEN + 0.5;
      const base: V3 = [0, 0, len * t];
      sprig(green, base, unit([Math.cos(az), Math.sin(az), 1.3]), Z, len * (0.55 - 0.15 * (k / Math.max(1, sides))), rnd);
    }
    return { heads: emptyMesh(), green };
  };

const STEMS: Readonly<Record<string, StemBuilder>> = {
  rose: singleHead("rose", { r: 40, nod: 0.18, stemR: 3.4, leaves: "rose", calyx: 22 }),
  "english-rose": singleHead("english-rose", { r: 45, nod: 0.4, stemR: 3.2, leaves: "rose", calyx: 20 }),
  peony: singleHead("peony", { r: 68, nod: 0.2, stemR: 4.5, leaves: "peony" }),
  hydrangea: singleHead("hydrangea", { r: 92, nod: 0.12, stemR: 6, leaves: "hydrangea" }),
  "spray-rose": spray("spray-rose", { r: 22, heads: 6, buds: 2, leaf: "rose", budLen: 22, slim: 0.35 }),
  lisianthus: spray("lisianthus", { r: 30, heads: 3, buds: 3, leaf: "pairs", budLen: 46, slim: 0.22 }),
  gypsophila: gypsStem,
  phalaenopsis: orchidStem,
  calla: callaStem,
  eucalyptus: greenStem("eucalyptus", 3),
  ruscus: greenStem("ruscus", 0),
  plumosus: greenStem("plumosus", 0),
};

/** The plants whose whole stem is modelled (batch 1). */
export const STEM_PLANTS: ReadonlySet<string> = new Set(Object.keys(STEMS));

/** The modelled plant's whole stem, `len` mm from its cut end (the origin) up; null for a plant not
 *  modelled yet. */
export function plantStemMesh(plant: string, len: number, seed: number): StemMesh | null {
  const build = STEMS[plant];
  if (!build) return null;
  return build(Math.max(120, len), rng(seed), seed);
}

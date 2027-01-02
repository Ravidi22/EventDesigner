// The flower library's batch-3 plant models — the greenery (spec 2026-12-15-flower-library §5 step 6; the
// list is docs/superpowers/specs/2026-12-15-flower-library/plants.md): fronds, big leaves, blades and
// reeds, leafy branches, twigs and moss — each as בוקי sells it, judged against its photograph on the
// batch's board. Built with ./plant-kit.ts into the same meshes as batches 1–2 (./plant-mesh.ts merges
// these registries into its own):
//
//   SPRIGS_3  a green's sprig (from the origin along +x, rising and arching over) — what an automatic
//             arrangement lays where a green goes;
//   HEADS_3   the one bloom among them — "ענן", a seed cloud laid as a filler;
//   STEMS_3   the whole cut stem standing up +z — a stem product and every placed stem;
//   ACCENTS_3 the colour of the part that is never the green's: a trunk, a reed's sheaths, berries, a
//             grain head, a variegated edge, tinted tips.
//
// The kit is not touched (batches 1–2 stay identical to the float): the finer leaf this batch needs —
// a blade with splits and holes, lobes, a sinus, a variegated edge — is ./plant-kit.ts leafInto grown
// a grid (`bladeInto` below). Where a name was "לזיהוי" its photograph says what it is (plants.md):
// ביפי = philodendron selloum, קסנדו = philodendron xanadu, חונדרו = a restio reed, ענן = a panicum's
// seed cloud, ירקה = one arching bear-grass blade, יעלי = leafy stems tipped with a tinted cone, בלה
// מקנדה = a grass tuft with wiry budded stalks, סהרון = an upright stem of broad lance leaves.
// Pure numbers, seeded.
import { type BloomMesh, emptyMesh } from "./petals";
import {
  add,
  across,
  along,
  arc,
  beadInto,
  cross,
  GOLDEN,
  type HeadBuilder,
  headAt,
  leafInto,
  type LeafShape,
  mul,
  resample,
  type SprigBuilder,
  type StemBuilder,
  type StemMesh,
  sub,
  tubeInto,
  tubeVarInto,
  unit,
  type V3,
  Z,
} from "./plant-kit";

const X: V3 = [1, 0, 0];
const DOWN: V3 = [0, 0, -1];
const frac = (x: number) => x - Math.floor(x);

// --- the finer parts ---------------------------------------------------------------------------------

interface BladeO {
  rows?: number;
  /** Odd, so the midrib is a column. */
  cols?: number;
  /** The halves folded up off the midrib (radians). */
  fold?: number;
  /** The midrib's first heading lifted toward the face (radians), then drooping `droop` by its tip. */
  lift?: number;
  droop?: number;
  /** An edge that ripples: its height (share of the half-width) and how many waves. */
  wave?: number;
  waves?: number;
  dark?: number;
  light?: number;
  /** The midrib's shade against the blade's. */
  rib?: number;
  /** A cell left out — a split, a hole, a sinus: `t` along (0 foot, 1 tip), `u` across (−1 … 1). */
  cut?: (t: number, u: number) => boolean;
  /** The edge band (|u| past 1 − edgeW) drawn into this mesh instead — a variegated margin. */
  edge?: BloomMesh;
  edgeW?: number;
  /** A shade multiplier over the blade (bands, mottling). */
  band?: (t: number, u: number) => number;
  /** How far behind `base` the blade starts, as a share of `len` (a sagittate leaf's lobes). */
  back?: number;
}

/** One blade on a grid — ./plant-kit.ts leafInto with a fine `rows`×`cols` grid, its outline `half(t)`
 *  (mm) and cells that can be left out: a monstera's splits and holes, a philodendron's lobes, an
 *  alocasia's sinus, a phormium's cream edge. From `base` along `dir`, its face toward `up`. */
function bladeInto(m: BloomMesh, base: V3, dir: V3, up: V3, len: number, half: (t: number) => number, o: BladeO = {}): void {
  const rows = o.rows ?? 14;
  const cols = o.cols ?? 9;
  const d0 = unit(dir);
  const [face0] = across(d0, up);
  const side = unit(cross(face0, d0));
  const face = unit(cross(d0, side));
  const fold = o.fold ?? 0.2;
  const droop = o.droop ?? 0.3;
  const lift = o.lift ?? 0;
  const dark = o.dark ?? 0.55;
  const light = o.light ?? 0.9;
  const rib = o.rib ?? 0.88;
  const wave = o.wave ?? 0;
  const waves = o.waves ?? 5;
  const P: V3[][] = [];
  const C: number[][] = [];
  let p = add(base, mul(d0, -(o.back ?? 0) * len));
  const ds = len / (rows - 1);
  for (let k = 0; k < rows; k++) {
    const t = k / (rows - 1);
    const a = lift - droop * Math.pow(t, 1.5);
    const dk = unit(add(mul(d0, Math.cos(a)), mul(face, Math.sin(a))));
    const nk = unit(cross(dk, side));
    if (k > 0) p = add(p, mul(dk, ds));
    const h = half(t);
    const row: V3[] = [];
    const sh: number[] = [];
    for (let j = 0; j < cols; j++) {
      const u = (j / (cols - 1)) * 2 - 1;
      const lift2 = Math.abs(u) * h * Math.sin(fold) + wave * h * u * u * Math.sin(t * waves * Math.PI * 2 + u * 2);
      row.push(add(p, add(mul(side, u * h * Math.cos(fold)), mul(nk, lift2))));
      let s = (dark + (light - dark) * t) * (Math.abs(u) < 0.5 / ((cols - 1) / 2) ? rib : 1 - 0.06 * Math.abs(u));
      if (o.band) s *= o.band(t, u);
      sh.push(Math.max(0, Math.min(1, s)));
    }
    P.push(row);
    C.push(sh);
  }
  const maps = new Map<BloomMesh, Map<number, number>>();
  const vert = (dst: BloomMesh, k: number, j: number): number => {
    let mp = maps.get(dst);
    if (!mp) maps.set(dst, (mp = new Map()));
    const key = k * cols + j;
    let i = mp.get(key);
    if (i === undefined) {
      i = dst.positions.length / 3;
      dst.positions.push(...P[k][j]);
      dst.colours.push(C[k][j], C[k][j], C[k][j]);
      mp.set(key, i);
    }
    return i;
  };
  const edgeFrom = 1 - (o.edgeW ?? 0.2);
  for (let k = 0; k + 1 < rows; k++) {
    for (let j = 0; j + 1 < cols; j++) {
      const tm = (k + 0.5) / (rows - 1);
      const um = ((j + 0.5) / (cols - 1)) * 2 - 1;
      if (o.cut?.(tm, um)) continue;
      const dst = o.edge && Math.abs(um) > edgeFrom ? o.edge : m;
      const a = vert(dst, k, j);
      const b = vert(dst, k, j + 1);
      const c = vert(dst, k + 1, j + 1);
      const d = vert(dst, k + 1, j);
      dst.indices.push(a, b, c, a, c, d);
    }
  }
}

/** One needle (a single triangle): from `p` along `dir`, `len` long, `w` wide at its foot. */
export function needleInto(m: BloomMesh, p: V3, dir: V3, len: number, w: number, sh0: number, sh1: number): void {
  const d = unit(dir);
  let s = cross(d, Z);
  if (Math.hypot(...s) < 1e-6) s = cross(d, X);
  s = mul(unit(s), w / 2);
  const start = m.positions.length / 3;
  m.positions.push(...sub(p, s), ...add(p, s), ...add(p, mul(d, len)));
  m.colours.push(sh0, sh0, sh0, sh0, sh0, sh0, sh1, sh1, sh1);
  m.indices.push(start, start + 1, start + 2);
}

/** One grain (an octahedron, eight faces — a fifth of a bead's): `r` across, along `d`, a little long. */
export function grainInto(m: BloomMesh, c: V3, d: V3, r: number, shade: number): void {
  const w = unit(d);
  const [u, v] = across(w, Math.abs(w[2]) > 0.95 ? X : Z);
  const start = m.positions.length / 3;
  for (const p of [mul(w, r * 1.4), mul(w, -r * 1.1), mul(u, r), mul(u, -r), mul(v, r), mul(v, -r)]) {
    m.positions.push(...add(c, p));
    m.colours.push(shade, shade, shade);
  }
  const [t, b, a0, a1, b0, b1] = [0, 1, 2, 3, 4, 5].map((i) => start + i);
  m.indices.push(t, a0, b0, t, b0, a1, t, a1, b1, t, b1, a0, b, b0, a0, b, a1, b0, b, b1, a1, b, a0, b1);
}

/** `n` needles round a path between t0 and t1: each `len(t)` long, leaning `lean` forward (0 straight
 *  out, 1 along), set `r0(t)` off its axis — a foxtail's plume, rosemary's leaves, a bristly head. */
export function brushAlong(m: BloomMesh, path: V3[], n: number, o: { len: (t: number) => number; lean: number; w: number; t0?: number; t1?: number; r0?: (t: number) => number; dark?: number; light?: number; flat?: V3 }, rnd: () => number): void {
  const t0 = o.t0 ?? 0;
  const t1 = o.t1 ?? 1;
  for (let i = 0; i < n; i++) {
    const t = t0 + (t1 - t0) * ((i + rnd()) / n);
    const { p, d } = along(path, t);
    const [u, v] = across(d, Math.abs(d[2]) > 0.95 ? X : Z);
    const az = o.flat ? (rnd() < 0.5 ? 0 : Math.PI) + (rnd() - 0.5) * 0.5 : rnd() * Math.PI * 2;
    const out = o.flat ? unit(cross(d, o.flat)) : unit(add(mul(u, Math.cos(az)), mul(v, Math.sin(az))));
    const radial = o.flat ? mul(out, Math.cos(az) >= 0 ? 1 : -1) : out;
    const dir = unit(add(mul(d, o.lean), mul(radial, 1 - o.lean * 0.6)));
    const foot = o.r0 ? add(p, mul(radial, o.r0(t))) : p;
    needleInto(m, foot, dir, o.len(t) * (0.75 + 0.5 * rnd()), o.w, o.dark ?? 0.5, (o.light ?? 0.95) * (0.85 + 0.15 * rnd()));
  }
}

/** A reed: a tube whose shade (and radius) step at its nodes. */
function reedInto(m: BloomMesh, path: V3[], r: (t: number) => number, shade: (t: number) => number, sides = 6): void {
  const start = m.positions.length / 3;
  for (let i = 0; i < path.length; i++) {
    const d = unit(sub(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)]));
    const [a, b] = across(d, Math.abs(d[2]) > 0.95 ? X : Z);
    const t = i / (path.length - 1);
    const rr = r(t);
    const s0 = shade(t);
    for (let j = 0; j < sides; j++) {
      const th = (j / sides) * Math.PI * 2;
      m.positions.push(...add(path[i], add(mul(a, Math.cos(th) * rr), mul(b, Math.sin(th) * rr))));
      const s = Math.min(1, s0 * (0.82 + 0.18 * Math.cos(th)));
      m.colours.push(s, s, s);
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

/** Leaves along a path: alternate (a golden turn each), opposite pairs or whorls of three. */
function leavesAlong(
  m: BloomMesh,
  path: V3[],
  up: V3,
  o: { n: number; t0: number; t1: number; size: (t: number) => number; ratio: number; shape?: LeafShape; set?: "alt" | "opp" | "whorl"; rise?: number; droop?: number; fold?: number; dark?: number; light?: number; rows?: number; into?: (k: number, t: number) => BloomMesh },
  rnd: () => number,
): void {
  const per = o.set === "opp" ? 2 : o.set === "whorl" ? 3 : 1;
  for (let k = 0; k < o.n; k++) {
    const t = o.t0 + (o.t1 - o.t0) * (o.n > 1 ? k / (o.n - 1) : 0.5);
    const { p, d } = along(path, t);
    const [u, v] = across(d, up);
    const size = o.size(t) * (0.85 + 0.3 * rnd());
    for (let i = 0; i < per; i++) {
      const az = (per === 1 ? k * GOLDEN : (k % 2) * (Math.PI / per) + (i * 2 * Math.PI) / per) + (rnd() - 0.5) * 0.3;
      const out = unit(add(mul(d, o.rise ?? 0.6), add(mul(u, Math.cos(az)), mul(v, Math.sin(az)))));
      leafInto(o.into?.(k, t) ?? m, p, out, up, size, size * o.ratio, { shape: o.shape ?? "ovate", fold: o.fold ?? 0.25, droop: o.droop ?? 0.35, dark: o.dark ?? 0.58, light: o.light ?? 0.95, rows: o.rows ?? 5 });
    }
  }
}

/** Leaflets in the plane of a frond: pairs off `path` (or alternate), `angle` out from it, each
 *  `size(t)` long × `ratio` wide, lifted `lift` toward the face (a V). */
function pinnaeAlong(
  m: BloomMesh,
  path: V3[],
  up: V3,
  o: { pairs: number; t0?: number; t1?: number; size: (t: number) => number; ratio: number; angle: number; lift?: number; shape?: LeafShape; fold?: number; droop?: number; rows?: number; alt?: boolean; tip?: number; dark?: number; light?: number; into?: (t: number) => BloomMesh },
  rnd: () => number,
): void {
  const t0 = o.t0 ?? 0;
  const t1 = o.t1 ?? 0.97;
  for (let k = 0; k < o.pairs; k++) {
    for (const sg of [1, -1]) {
      const t = t0 + (t1 - t0) * ((k + (o.alt && sg < 0 ? 0.5 : 0)) / o.pairs);
      const { p, d } = along(path, t);
      const [face, side] = across(d, up);
      const L = o.size(t) * (0.9 + 0.2 * rnd());
      const dir = unit(add(mul(d, Math.cos(o.angle)), add(mul(side, sg * Math.sin(o.angle)), mul(face, o.lift ?? 0))));
      leafInto(o.into?.(t) ?? m, p, dir, face, L, L * o.ratio, { shape: o.shape ?? "lance", fold: o.fold ?? 0.2, droop: o.droop ?? 0.3, dark: o.dark ?? 0.58, light: o.light ?? 0.95, rows: o.rows ?? 4 });
    }
  }
  if (o.tip) {
    const { p, d } = along(path, 1);
    const [face] = across(d, up);
    leafInto(o.into?.(1) ?? m, p, d, face, o.tip, o.tip * o.ratio, { shape: o.shape ?? "lance", fold: o.fold ?? 0.2, droop: o.droop ?? 0.3, dark: o.dark ?? 0.58, light: o.light ?? 0.95, rows: o.rows ?? 4 });
  }
}

/** A palmate leaf: `n` lobes radiating from `hub` in the plane across `normal`, round `axis` (the side
 *  away from its petiole) over ±`span`; each lobe `R(1 − taper·|u|)` long. */
function palmInto(m: BloomMesh, hub: V3, normal: V3, axis: V3, R: number, o: { n: number; span: number; ratio: number; taper: number; shape?: LeafShape; fold?: number; droop?: number; rows?: number; cup?: number; dark?: number; light?: number }): void {
  const nrm = unit(normal);
  const a = unit(sub(axis, mul(nrm, axis[0] * nrm[0] + axis[1] * nrm[1] + axis[2] * nrm[2])));
  const s = unit(cross(nrm, a));
  for (let i = 0; i < o.n; i++) {
    const u = o.n > 1 ? (i / (o.n - 1)) * 2 - 1 : 0;
    const az = u * o.span;
    const dir = unit(add(add(mul(a, Math.cos(az)), mul(s, Math.sin(az))), mul(nrm, o.cup ?? 0.12)));
    const L = R * (1 - o.taper * Math.abs(u));
    leafInto(m, hub, dir, nrm, L, L * o.ratio, { shape: o.shape ?? "lance", fold: o.fold ?? 0.3, droop: o.droop ?? 0.25, dark: o.dark ?? 0.58, light: o.light ?? 0.95, rows: o.rows ?? 6 });
  }
}

/** A blade's petiole: from `o` along `dir` for `pet`, then the blade (its own builder) from its end. */
const onPetiole =
  (blade: (m: BloomMesh, base: V3, dir: V3, up: V3, L: number, rnd: () => number, a: BloomMesh) => void, o: { pet: number; r: number; lift?: number; droop?: number; lean?: number }): SprigBuilder =>
  (m, o0, dir, up, len, rnd, a) => {
    const pet = len * o.pet;
    const path = arc(o0, dir, up, pet, o.lift ?? 0.25, o.droop ?? 0.15, 8);
    tubeInto(m, path, Math.max(1, len * o.r), Math.max(0.8, len * o.r * 0.7), 0.6, 6);
    const end = along(path, 1);
    const [face] = across(end.d, up);
    blade(m, end.p, unit(add(end.d, mul(face, o.lean ?? 0))), up, len - pet, rnd, a);
  };

/** A stem made of a sprig grown straight up (its face toward +y, the room's front), and `sides` more
 *  set round it lower down — the greens' default whole stem. */
export const upright =
  (sprig: SprigBuilder, o: { sides?: number; lean?: number; side?: number; from?: number } = {}): StemBuilder =>
  (len, rnd) => {
    const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
    const acc = emptyMesh();
    const faceTo: V3 = [0, 1, 0];
    sprig(st.green, [0, 0, 0], unit([0, o.lean ?? 0.08, 1]), faceTo, len, rnd, acc);
    const n = o.sides ?? 0;
    for (let k = 0; k < n; k++) {
      const az = k * GOLDEN + 0.6;
      const lean = 0.35 + 0.15 * (k % 2);
      sprig(st.green, [0, 0, len * ((o.from ?? 0.1) + 0.06 * k)], unit([Math.cos(az) * lean, Math.sin(az) * lean, 1]), faceTo, len * (o.side ?? 0.75) * (1 - 0.08 * k), rnd, acc);
    }
    if (acc.positions.length) st.accent = acc;
    return st;
  };

// --- fronds ------------------------------------------------------------------------------------------

/** A frond: a bare stipe, then a rachis with its leaflets. */
const frond =
  (o: { stipe: number; lift: number; droop: number; rachis: number; pairs: number; size: (t: number, len: number) => number; ratio: number; angle: number; vlift?: number; shape?: LeafShape; fold?: number; lDroop?: number; rows?: number; alt?: boolean; tip?: number; dark?: number; light?: number }): SprigBuilder =>
  (m, o0, dir, up, len, rnd) => {
    const steps = 14;
    const path = arc(o0, dir, up, len * (o.tip ? 0.86 : 0.97), o.lift, o.droop, steps);
    tubeInto(m, path, Math.max(0.8, len * o.rachis), Math.max(0.5, len * o.rachis * 0.4), 0.5, 4);
    const rachis = resample(path.slice(Math.round(o.stipe * steps)), 24);
    pinnaeAlong(m, rachis, up, { pairs: o.pairs, size: (t) => o.size(t, len), ratio: o.ratio, angle: o.angle, lift: o.vlift, shape: o.shape, fold: o.fold, droop: o.lDroop, rows: o.rows, alt: o.alt, tip: o.tip ? o.tip * len : undefined, dark: o.dark, light: o.light }, rnd);
  };

/** Asparagus virgatus (אספרגוס ורגטוס): a wiry broom — fine branchlets off a thin stem, each a spray of
 *  thread-fine needles; mostly air. */
const virgatusSprig: SprigBuilder = (m, o0, dir, up, len, rnd) => {
  const path = arc(o0, dir, up, len * 0.9, 0.22, 0.4, 12);
  tubeInto(m, path, Math.max(0.7, len * 0.004), 0.4, 0.5, 4);
  const [, side0] = across(unit(dir), up);
  const n = 10;
  for (let k = 0; k < n; k++) {
    const t = 0.22 + 0.74 * (k / (n - 1));
    const { p, d } = along(path, t);
    const [face] = across(d, up);
    const sg = k % 2 ? 1 : -1;
    const L = len * (0.42 * (1 - t) + 0.12) * (0.8 + 0.4 * rnd());
    const br = arc(p, unit(add(mul(d, 0.8), add(mul(side0, sg * 0.55), mul(face, (rnd() - 0.3) * 0.5)))), up, L, 0.1, 0.25, 4);
    tubeInto(m, br, 0.45, 0.3, 0.5, 3);
    for (let i = 0; i < 7; i++) {
      const q = along(br, 0.15 + 0.12 * i);
      const [fa, si] = across(q.d, up);
      const az = rnd() * Math.PI * 2;
      const tdir = unit(add(mul(q.d, 0.85), add(mul(fa, Math.cos(az) * 0.6), mul(si, Math.sin(az) * 0.6))));
      const tl = L * 0.4 * (1 - 0.4 * (i / 7));
      needleInto(m, q.p, tdir, tl, 0.7, 0.5, 0.7);
      brushAlong(m, [q.p, add(q.p, mul(tdir, tl))], 9, { len: () => len * 0.03, lean: 0.55, w: Math.max(0.6, len * 0.003), dark: 0.5, light: 0.85 }, rnd);
    }
  }
  brushAlong(m, path, 40, { len: () => len * 0.03, lean: 0.55, w: Math.max(0.6, len * 0.003), t0: 0.6, t1: 1, light: 0.85 }, rnd);
};

/** Asparagus meyeri (אספרגוס מאירי, foxtail): a short bare stalk, then a dense tapering cylinder of
 *  needles, arching. */
const meyeriSprig: SprigBuilder = (m, o0, dir, up, len, rnd) => {
  const steps = 14;
  // A fat soft tail, not a cattail: wide for most of its length, its needles pale and loose (the board).
  const path = arc(o0, dir, up, len * 0.9, 0.45, 0.9, steps);
  tubeInto(m, path, Math.max(1, len * 0.007), Math.max(0.6, len * 0.004), 0.5, 5);
  const plume = resample(path.slice(Math.round(0.14 * steps)), 22);
  const R = (t: number) => len * 0.1 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.9)), 0.45) * (1 - 0.45 * t);
  tubeVarInto(m, plume, (t) => R(t) * 0.3, 0.55, 6);
  brushAlong(m, plume, 1300, { len: (t) => R(t) * 0.85, lean: 0.3, w: Math.max(0.8, len * 0.005), r0: (t) => R(t) * 0.2, dark: 0.6, light: 1 }, rnd);
};

/** A puff of needles round `c`: a myriocladus's tuft. */
function puffInto(m: BloomMesh, c: V3, r: number, n: number, rnd: () => number, flat = 0.75): void {
  for (let i = 0; i < n; i++) {
    const zz = 1 - 2 * ((i + 0.5) / n);
    const th = i * GOLDEN;
    const rr = Math.sqrt(1 - zz * zz);
    const d = unit([rr * Math.cos(th), rr * Math.sin(th), zz * flat]);
    needleInto(m, add(c, mul(d, r * 0.1)), d, r * (0.55 + 0.45 * rnd()), Math.max(0.6, r * 0.09), 0.5, 0.95);
  }
}

/** Asparagus myriocladus (אספרגוס מרוקלאדיוס): a zigzag stem like a little tree, its nodes and short
 *  side shoots ending in dense round puffs of needles. */
const myriocladusSprig: SprigBuilder = (m, o0, dir, up, len, rnd) => {
  const nodes = 6;
  const [, side0] = across(unit(dir), up);
  const zig = (t: number): V3 => mul(side0, Math.sin(t * nodes * Math.PI) * len * 0.025);
  const path = arc(o0, dir, up, len * 0.86, 0.25, 0.35, nodes * 2, zig);
  tubeInto(m, path, Math.max(0.9, len * 0.006), Math.max(0.5, len * 0.003), 0.42, 4);
  // Its tufts are dense clouds as wide as the gaps between them (the board: small spiky stars read bare).
  const R = len * 0.1;
  for (let k = 0; k < nodes; k++) {
    const t = 0.2 + 0.78 * (k / (nodes - 1));
    const { p, d } = along(path, t);
    const [face] = across(d, up);
    for (const sg of [1, -1]) {
      const sdir = unit(add(mul(d, 0.5), add(mul(side0, sg * 0.8), mul(face, 0.25 * sg))));
      const tip = add(p, mul(sdir, len * 0.15 * (1 - 0.4 * t) * (sg > 0 ? 1 : 0.7)));
      tubeInto(m, [p, tip], 0.6, 0.4, 0.45, 3);
      puffInto(m, tip, R * (1 - 0.3 * t) * (sg > 0 ? 1 : 0.8), 70, rnd);
    }
    puffInto(m, p, R * 0.75, 45, rnd);
  }
  puffInto(m, along(path, 1).p, R * 0.85, 60, rnd);
};

/** Asparagus "נשפך" (trailing): a long wiry stem rising and arching over, the feathery branchlets of
 *  its outer half hanging down off it. */
const trailingSprig: SprigBuilder = (m, o0, dir, up, len, rnd) => {
  const path = arc(o0, dir, up, len * 0.92, 0.6, 1.9, 16);
  tubeInto(m, path, Math.max(0.8, len * 0.005), 0.5, 0.5, 4);
  const [, side0] = across(unit(dir), up);
  // Its outer half is a curtain of feathery branchlets — dense, so it reads as lace, not a fishbone.
  for (let k = 0; k < 20; k++) {
    const t = 0.35 + 0.63 * (k / 19);
    const { p, d } = along(path, t);
    const sg = k % 2 ? 1 : -1;
    const bdir = unit(add(mul(d, 0.35), add(mul(side0, sg * (0.3 + 0.4 * rnd())), mul(DOWN, 0.6))));
    const L = len * 0.2 * (0.7 + 0.5 * rnd()) * (1 - 0.3 * t);
    const br = arc(p, bdir, DOWN, L, 0, -0.3, 4);
    tubeInto(m, br, 0.4, 0.3, 0.5, 3);
    const [, bs] = across(bdir, up);
    for (let i = 0; i < 12; i++) {
      const q = along(br, 0.06 + 0.078 * i);
      for (const s2 of [1, -1]) needleInto(m, q.p, unit(add(mul(q.d, 0.5), add(mul(bs, s2 * 0.8), mul(across(q.d, bs)[0], (rnd() - 0.5) * 0.6)))), len * 0.036 * (1 - 0.5 * (i / 12)), Math.max(0.7, len * 0.004), 0.55, 0.95);
    }
  }
};

/** A fern (שרך, the grey/blue-star fern in בוקי's photo): a stipe, then a frond of broad lobes joined at
 *  their foot, longest low down, to a lobe at its tip. */
const fernSprig = frond({ stipe: 0.22, lift: 0.18, droop: 0.55, rachis: 0.006, pairs: 10, size: (t, L) => L * (0.2 * Math.pow(1 - t, 0.7) + 0.04), ratio: 0.26, angle: 1.0, shape: "lance", fold: 0.15, lDroop: 0.3, rows: 6, tip: 0.13, dark: 0.45, light: 0.85 });

/** Chamaedorea (דקל חמדוראה): a frond of broad S-curved leaflets swept forward. */
const chamaedoreaSprig = frond({ stipe: 0.25, lift: 0.3, droop: 0.6, rachis: 0.007, pairs: 9, size: (t, L) => L * 0.27 * (1 - 0.45 * t), ratio: 0.17, angle: 0.62, vlift: 0.15, shape: "lance", fold: 0.25, lDroop: 0.55, rows: 6, alt: true, dark: 0.45, light: 0.88 });

/** Areca (דקל אריקה): a long arching rachis, two rows of many narrow leaflets hanging from it in a V. */
const arecaSprig = frond({ stipe: 0.15, lift: 0.4, droop: 1.0, rachis: 0.008, pairs: 22, size: (t, L) => L * 0.36 * Math.pow(Math.sin(Math.PI * (0.2 + 0.8 * t)), 0.6), ratio: 0.05, angle: 0.75, vlift: 0.45, shape: "lance", fold: 0.35, lDroop: 0.9, rows: 5, dark: 0.45, light: 0.85 });

/** Cycas (ציקאס): a stiff straight frond packed with needle-narrow leaflets, square to it, tapering
 *  both ways. */
const cycasSprig = frond({ stipe: 0.12, lift: 0.08, droop: 0.12, rachis: 0.01, pairs: 34, size: (t, L) => L * 0.17 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + 0.95 * t)), 0.7), ratio: 0.07, angle: 1.15, vlift: 0.12, shape: "lance", fold: 0.2, lDroop: 0.06, rows: 3, dark: 0.38, light: 0.75 });

/** Grevillea (גרבילאה איבנהו): a bronze branch (the accent) with comb leaves — a midrib with narrow
 *  lobes off both sides. */
const grevilleaSprig: SprigBuilder = (m, o0, dir, up, len, rnd, a) => {
  const path = arc(o0, dir, up, len * 0.9, 0.25, 0.45, 10);
  tubeInto(a, path, Math.max(1, len * 0.007), 0.6, 0.6, 4);
  for (let k = 0; k < 7; k++) {
    const t = 0.18 + 0.8 * (k / 6);
    const { p, d } = along(path, t);
    const [u, v] = across(d, up);
    const az = k * GOLDEN;
    const out = unit(add(mul(d, 0.9), add(mul(u, Math.cos(az)), mul(v, Math.sin(az)))));
    const L = len * 0.3 * (1 - 0.35 * t) * (0.85 + 0.3 * rnd());
    const rib = arc(p, out, up, L, 0.1, 0.4, 6);
    tubeInto(a, rib, 0.6, 0.35, 0.6, 3);
    pinnaeAlong(m, rib, up, { pairs: 8, t0: 0.1, size: (s) => L * 0.3 * (1 - 0.6 * s), ratio: 0.12, angle: 0.95, shape: "needle", fold: 0.1, droop: 0.15, rows: 3, dark: 0.5, light: 0.85 }, rnd);
  }
};

// --- big leaves --------------------------------------------------------------------------------------

export type Blade = (m: BloomMesh, base: V3, dir: V3, up: V3, L: number, rnd: () => number, a: BloomMesh) => void;

/** Monstera (מונסטרה): a broad heart-shaped leaf, split from its edge toward the midrib along its veins
 *  and holed between them. */
const monsteraBlade: Blade = (m, base, dir, up, L) =>
  // A fine grid, so a split is a slit along a vein and a hole an oval — on a coarse one both read as
  // a barcode (the board).
  bladeInto(m, base, dir, up, L, (t) => L * 0.44 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + 0.93 * t)), 0.7), {
    rows: 36,
    cols: 21,
    fold: 0.1,
    lift: 0.1,
    droop: 0.55,
    back: 0.06,
    dark: 0.66,
    light: 0.97,
    rib: 1.25,
    cut: (t, u) => {
      const a = Math.abs(u);
      const ph = frac(t * 6 - a * 0.8);
      if (t > 0.12 && t < 0.9 && a > 0.36 && ph < 0.28) return true;
      return t > 0.2 && t < 0.74 && a > 0.14 && a < 0.3 && ph > 0.5 && ph < 0.68;
    },
  });

/** A philodendron's lobed leaf (ביפי = selloum, deep and many; קסנדו = xanadu, fewer): a narrow strip of
 *  blade down the midrib, its lobes leaflets off it — long, round-tipped, rippling, the lowest swept back.
 *  (Lobes cut out of one grid read as a barcode on the board.) */
const lobedBlade =
  (o: { lobes: number; core: number; lobe: number; ratio: number; dark?: number; light?: number; grid?: readonly [number, number, number, number] }): Blade =>
  (m, base, dir, up, L, rnd) => {
    const rib = arc(base, dir, up, L, 0.1, 0.5, 12);
    tubeInto(m, rib, Math.max(1, L * 0.012), Math.max(0.6, L * 0.004), 0.75, 5);
    bladeInto(m, base, dir, up, L, (t) => L * o.core * Math.pow(Math.sin(Math.PI * Math.min(1, 0.08 + 0.95 * t)), 0.8), { rows: o.grid?.[0] ?? 14, cols: o.grid?.[1] ?? 5, fold: 0.15, lift: 0.1, droop: 0.5, dark: o.dark ?? 0.62, light: o.light ?? 0.92, rib: 1.15 });
    for (let k = 0; k < o.lobes; k++) {
      const t = 0.04 + 0.86 * (k / (o.lobes - 1));
      const { p, d } = along(rib, t);
      const [face, side] = across(d, up);
      const ang = t < 0.12 ? 2.1 : 1.25 - 0.55 * t;
      const Lk = L * o.lobe * Math.pow(Math.sin(Math.PI * (0.2 + 0.75 * t)), 0.7) * (0.9 + 0.2 * rnd());
      for (const sg of [1, -1]) {
        const ld = unit(add(add(mul(d, Math.cos(ang)), mul(side, sg * Math.sin(ang))), mul(face, 0.05)));
        bladeInto(m, p, ld, face, Lk, (s) => Lk * o.ratio * Math.pow(Math.sin(Math.PI * Math.min(1, 0.15 + 0.9 * s)), 0.55), { rows: o.grid?.[2] ?? 8, cols: o.grid?.[3] ?? 5, fold: 0.12, droop: 0.35, wave: 0.12, waves: 2, dark: o.dark ?? 0.62, light: o.light ?? 0.95, rib: 1.1 });
      }
    }
  };

/** Alocasia (אלוקסיה): an arrow-shaped leaf — its blade to a hanging tip, and its two lobes reaching back
 *  past the petiole either side of a deep sinus. */
const alocasiaBlade: Blade = (m, base, dir, up, L) => {
  bladeInto(m, base, dir, up, L, (t) => L * 0.3 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.22 + 0.8 * t)), 0.6) * (1 - 0.3 * t), { rows: 18, cols: 11, fold: 0.12, lift: 0.05, droop: 0.8, wave: 0.04, waves: 3, dark: 0.66, light: 1, rib: 1.25 });
  const [face, side] = across(unit(dir), up);
  for (const sg of [1, -1]) {
    const back = unit(add(mul(unit(dir), -0.75), add(mul(side, sg * 0.66), mul(face, 0.05))));
    bladeInto(m, add(base, mul(side, sg * L * 0.05)), back, face, L * 0.38, (t) => L * 0.15 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.25 + 0.8 * t)), 0.6), { rows: 9, cols: 7, fold: 0.1, droop: 0.2, dark: 0.66, light: 0.92, rib: 1.2 });
  }
};

/** A bird of paradise's leaf (עלי גן עדן): an oblong paddle with a pale midrib, on a long petiole. */
const strelitziaBlade: Blade = (m, base, dir, up, L) =>
  bladeInto(m, base, dir, up, L, (t) => L * 0.17 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.05 + 0.96 * Math.pow(t, 0.85))), 0.45), {
    rows: 18,
    cols: 9,
    fold: 0.22,
    droop: 0.35,
    wave: 0.05,
    waves: 7,
    dark: 0.62,
    light: 0.92,
    rib: 1.35,
  });

/** Aspidistra (אספדיסטרה): one long glossy lance leaf, arching. */
const aspidistraBlade: Blade = (m, base, dir, up, L) =>
  bladeInto(m, base, dir, up, L, (t) => L * 0.1 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + 0.95 * Math.pow(t, 0.75))), 0.8), { rows: 16, cols: 7, fold: 0.3, lift: 0.1, droop: 0.45, dark: 0.58, light: 1, rib: 0.85 });

/** Aralia (ארליה, fatsia): a palmate leaf of nine pointed lobes joined at a hub. */
const araliaBlade: Blade = (m, base, dir, up, L) => {
  const [face] = across(unit(dir), up);
  palmInto(m, base, unit(add(face, mul(unit(dir), 0.35))), dir, L * 0.95, { n: 9, span: 2.3, ratio: 0.36, taper: 0.45, shape: "lance", fold: 0.28, droop: 0.3, rows: 6 });
};

/** A fan palm leaf pleated into a disc (וושינגטוניה): ridges and valleys radiating from the hub. */
const fanBlade: Blade = (m, base, dir, up, L) => {
  const [face0] = across(unit(dir), up);
  const nrm = unit(add(face0, mul(unit(dir), 0.25)));
  const a = unit(sub(dir, mul(nrm, dir[0] * nrm[0] + dir[1] * nrm[1] + dir[2] * nrm[2])));
  const s = unit(cross(nrm, a));
  const segs = 34;
  const span = 2.5;
  const rows = 7;
  const cols = segs * 2 + 1;
  const start = m.positions.length / 3;
  for (let i = 0; i < rows; i++) {
    const rho = 0.06 + 0.94 * (i / (rows - 1));
    for (let j = 0; j < cols; j++) {
      const u = (j / (cols - 1)) * 2 - 1;
      const th = u * (span / 2);
      const reach = L * (1 - 0.3 * u * u);
      const ridge = j % 2 ? 1 : -1;
      const p = add(base, add(add(mul(a, Math.cos(th) * reach * rho), mul(s, Math.sin(th) * reach * rho)), mul(nrm, ridge * L * 0.035 * rho - L * 0.18 * rho * rho)));
      m.positions.push(...p);
      const sh = (0.55 + 0.3 * rho) * (ridge > 0 ? 1 : 0.78);
      m.colours.push(sh, sh, sh);
    }
  }
  for (let i = 0; i + 1 < rows; i++) {
    for (let j = 0; j + 1 < cols; j++) {
      const q = start + i * cols + j;
      m.indices.push(q, q + 1, q + cols + 1, q, q + cols + 1, q + cols);
    }
  }
};

/** A fan of stiff narrow segments split to the hub (שמרופס). */
const splitFanBlade: Blade = (m, base, dir, up, L) => {
  const [face] = across(unit(dir), up);
  palmInto(m, base, unit(add(face, mul(unit(dir), 0.2))), dir, L, { n: 24, span: 2.3, ratio: 0.07, taper: 0.25, shape: "lance", fold: 0.6, droop: 0.12, rows: 5, cup: 0.05, dark: 0.45, light: 0.85 });
};

/** How far a stem's big leaf leans BACK from its petiole before its own droop carries the tip forward:
 *  its face then looks up and out, to a camera above the room's floor (the app's looks down ~30°).
 *  Leaning forward, the drooping blade turned its face to the floor and was seen edge-on (the board). */
const LEAF_BACK = 0.75;
/** A big leaf's whole stem: its petiole standing up, bowed to the front, the blade leaning out over it. */
export const leafStem =
  (blade: Blade, o: { pet: number; r: number; lean: number }): StemBuilder =>
  (len, rnd) => {
    const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
    const acc = emptyMesh();
    const az = Math.PI / 2;
    const pet = len * o.pet;
    const lean0: V3 = [Math.cos(az) * 0.08, Math.sin(az) * 0.08, 1];
    const path = arc([0, 0, 0], unit(lean0), [Math.cos(az), Math.sin(az), 0], pet, 0, -0.25, 10);
    tubeInto(st.green, path, Math.max(1.5, len * o.r), Math.max(1, len * o.r * 0.7), 0.6, 6);
    const end = along(path, 1);
    const out: V3 = [Math.cos(az), Math.sin(az), 0];
    const bdir = unit(add(end.d, mul(out, o.lean - LEAF_BACK)));
    // Held up and turned to the front, as a cut leaf stands in a vase — its face set to the BACK, so its
    // droop carries the tip forward and down over the petiole (laid nearly flat, the blade was seen
    // edge-on; a face to the front curled the tip back).
    blade(st.green, end.p, bdir, mul(out, -1), len - pet, rnd, acc);
    if (acc.positions.length) st.accent = acc;
    return st;
  };

// --- blades and reeds --------------------------------------------------------------------------------

/** A strap leaf: parallel-sided, V-folded, tapering to a point — its edge band into `edge` when it is
 *  variegated (phormium, dianella). */
export function strapInto(m: BloomMesh, base: V3, dir: V3, up: V3, len: number, wid: number, o: { fold?: number; lift?: number; droop?: number; edge?: BloomMesh; taper?: number; dark?: number; light?: number; band?: (t: number, u: number) => number; rows?: number; cols?: number }): void {
  const tp = o.taper ?? 0.2;
  bladeInto(m, base, dir, up, len, (t) => (wid / 2) * (t < 1 - tp ? 0.85 + 0.15 * Math.min(1, t * 8) : Math.max(0.02, (1 - t) / tp)), {
    rows: o.rows ?? 10,
    cols: o.cols ?? (o.edge ? 7 : 5),
    fold: o.fold ?? 0.45,
    lift: o.lift ?? 0,
    droop: o.droop ?? 0.3,
    edge: o.edge,
    edgeW: 0.3,
    dark: o.dark ?? 0.42,
    light: o.light ?? 0.82,
    rib: 0.85,
    band: o.band,
  });
}

/** A fan or tuft of blades from one foot, spread `spread` round `dir`. */
function tuftInto(m: BloomMesh, o0: V3, dir: V3, up: V3, len: number, rnd: () => number, o: { n: number; wid: number; spread: number; droop: [number, number]; flat?: boolean; edge?: BloomMesh; fold?: number; shorter?: number; dark?: number; light?: number; rows?: number }): void {
  const d = unit(dir);
  const [face, side] = across(d, up);
  for (let i = 0; i < o.n; i++) {
    const u = o.n > 1 ? (i / (o.n - 1)) * 2 - 1 : 0;
    const az = o.flat ? (u >= 0 ? 0 : Math.PI) : i * GOLDEN;
    const k = o.flat ? Math.abs(u) * o.spread : o.spread * (0.3 + 0.7 * rnd());
    const out = unit(add(d, mul(add(mul(side, Math.cos(az)), mul(face, Math.sin(az) * (o.flat ? 0.15 : 1))), k)));
    const L = len * (1 - (o.shorter ?? 0.35) * (o.flat ? Math.abs(u) : rnd()));
    strapInto(m, o0, out, up, L, o.wid * (0.85 + 0.3 * rnd()), { fold: o.fold ?? 0.4, droop: o.droop[0] + (o.droop[1] - o.droop[0]) * (o.flat ? Math.abs(u) : rnd()), edge: o.edge, dark: o.dark, light: o.light, rows: o.rows });
  }
}

/** Phormium (פורמיום): stiff V-folded straps with a cream edge (the accent). */
const phormiumSprig: SprigBuilder = (m, o0, dir, up, len, _rnd, a) => strapInto(m, o0, unit(add(unit(dir), mul(up, 0.3))), up, len, len * 0.065, { fold: 0.6, droop: 0.35, edge: a, taper: 0.25, rows: 12 });
const phormiumStem: StemBuilder = (len, rnd) => {
  const st: StemMesh = { heads: emptyMesh(), green: emptyMesh(), accent: emptyMesh() };
  tuftInto(st.green, [0, 0, 0], Z, [0, 1, 0], len, rnd, { n: 5, wid: len * 0.06, spread: 0.32, droop: [0.05, 0.4], flat: true, edge: st.accent, fold: 0.6, shorter: 0.25 });
  return st;
};

/** Dianella (דיאנלה): a fan of narrow straps, cream-edged (the accent). */
const dianellaSprig: SprigBuilder = (m, o0, dir, up, len, rnd, a) => tuftInto(m, o0, unit(add(unit(dir), mul(up, 0.35))), up, len, rnd, { n: 3, wid: len * 0.035, spread: 0.2, droop: [0.15, 0.4], flat: true, edge: a, fold: 0.4 });
const dianellaStem: StemBuilder = (len, rnd) => {
  const st: StemMesh = { heads: emptyMesh(), green: emptyMesh(), accent: emptyMesh() };
  tuftInto(st.green, [0, 0, 0], Z, [0, 1, 0], len, rnd, { n: 9, wid: len * 0.032, spread: 0.5, droop: [0.05, 0.55], flat: true, edge: st.accent, fold: 0.4, shorter: 0.3 });
  return st;
};

/** Sansevieria (סנסיווריה): a thick sword, banded across in dark and light. */
const sansevieriaBand = (t: number, u: number) => 0.72 + 0.28 * Math.pow(0.5 + 0.5 * Math.sin(t * 58 + 2.2 * Math.sin(u * 2.5 + t * 11)), 2);
const sansevieriaSprig: SprigBuilder = (m, o0, dir, up, len) =>
  bladeInto(m, o0, unit(add(unit(dir), mul(up, 0.6))), up, len, (t) => len * 0.065 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + 0.92 * t)), 0.45), { rows: 32, cols: 5, fold: 0.35, droop: 0.12, dark: 0.55, light: 0.75, rib: 0.95, band: sansevieriaBand });
const sansevieriaStem: StemBuilder = (len) => {
  const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
  // Both swords face the room's front, a little apart and a hair back (turned to the sides, they were
  // two slivers on the board).
  for (const [sx, k] of [
    [0.06, 1],
    [-0.14, 0.82],
  ] as const) {
    const face: V3 = [-sx, 1, 0];
    bladeInto(st.green, [sx * 40, 0, 0], unit(add(Z, [sx, -0.06, 0])), unit(face), len * k, (t) => len * k * 0.075 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + 0.92 * t)), 0.45), { rows: 32, cols: 5, fold: 0.2, droop: 0.08, dark: 0.55, light: 0.75, rib: 0.95, band: sansevieriaBand });
  }
  return st;
};

/** Dracaena (דרצנה ענף גבוה): a bare cane, a sunburst of narrow pale blades at its top. */
const dracaenaSprig: SprigBuilder = (m, o0, dir, up, len, rnd) => {
  const cane = arc(o0, dir, up, len * 0.62, 0.15, 0.05, 8);
  tubeInto(m, cane, Math.max(1.2, len * 0.008), Math.max(1, len * 0.006), 0.55, 6);
  const top = along(cane, 1);
  const [u, v] = across(top.d, up);
  for (let i = 0; i < 26; i++) {
    const zz = 1 - 1.25 * ((i + 0.5) / 26);
    const th = i * GOLDEN;
    const rr = Math.sqrt(Math.max(0, 1 - zz * zz));
    const out = unit(add(mul(top.d, zz), add(mul(u, rr * Math.cos(th)), mul(v, rr * Math.sin(th)))));
    const L = len * 0.36 * (0.75 + 0.35 * rnd());
    leafInto(m, top.p, out, unit(add(out, top.d)), L, L * 0.06, { shape: "lance", fold: 0.35, droop: 0.25 + 0.3 * rnd(), dark: 0.6, light: 0.95, rows: 5 });
  }
};

/** Acorus (אוקורוס): a tuft of thin grass blades, arching. */
const acorusSprig: SprigBuilder = (m, o0, dir, up, len, rnd) => tuftInto(m, o0, unit(add(unit(dir), mul(up, 0.5))), up, len, rnd, { n: 9, wid: len * 0.014, spread: 0.35, droop: [0.2, 0.9], fold: 0.3, rows: 8 });
const acorusStem: StemBuilder = (len, rnd) => {
  const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
  tuftInto(st.green, [0, 0, 0], Z, X, len, rnd, { n: 22, wid: len * 0.012, spread: 0.3, droop: [0.1, 0.9], fold: 0.3, shorter: 0.3, rows: 8 });
  return st;
};

/** Cyperus (גומא, "דבורה"): a tall smooth stem, an umbrella of strap bracts flung out flat at its top. */
const cyperusSprig: SprigBuilder = (m, o0, dir, up, len, rnd) => {
  const stalk = arc(o0, dir, up, len * 0.76, 0.12, 0.1, 10);
  tubeInto(m, stalk, Math.max(1, len * 0.007), Math.max(0.8, len * 0.006), 0.55, 6);
  const top = along(stalk, 1);
  const [u, v] = across(top.d, up);
  for (let i = 0; i < 16; i++) {
    const th = i * GOLDEN + rnd() * 0.2;
    const out = unit(add(mul(top.d, 0.22), add(mul(u, Math.cos(th)), mul(v, Math.sin(th)))));
    const L = len * 0.26 * (0.75 + 0.35 * rnd());
    leafInto(m, top.p, out, top.d, L, L * 0.065, { shape: "lance", fold: 0.3, droop: 0.45 + 0.3 * rnd(), dark: 0.5, light: 0.88, rows: 5 });
  }
};

/** A jointed reed — horsetail (שבטבט), a dark ring at every node; a restio (חונדרו), a brown sheath
 *  (the accent). */
function jointedReed(m: BloomMesh, a: BloomMesh | null, path0: V3[], len: number, r: number, rnd: () => number): void {
  const path = resample(path0, 64);
  const nodes = Math.max(6, Math.round(len / 55));
  const ph = rnd() * 0.3;
  reedInto(m, path, (t) => r * (1 - 0.25 * t) * (a || frac(t * nodes + ph) > 0.06 ? 1 : 1.12), (t) => (a ? 0.6 : frac(t * nodes + ph) < 0.07 ? 0.22 : 0.62), 6);
  if (a) {
    for (let k = 1; k <= nodes; k++) {
      const t = (k - ph) / nodes;
      if (t <= 0.02 || t >= 0.98) continue;
      const p0 = along(path, t);
      const p1 = along(path, Math.min(1, t + 0.035));
      tubeInto(a, [p0.p, p1.p], r * (1 - 0.25 * t) * 1.3, r * (1 - 0.25 * t) * 1.15, 0.85, 6);
    }
  }
  const tip = along(path, 1);
  // The tip's cone is 4 r long, but never past 5% of the reed (a 40 mm sprig on its 1.2 mm floor radius
  // reached 1.07× its length, PR #87 review).
  tubeInto(a ?? m, [tip.p, add(tip.p, mul(tip.d, Math.min(r * 4, len * 0.05)))], r * 0.85, 0.3, a ? 0.75 : 0.35, 6);
}
const equisetumSprig: SprigBuilder = (m, o0, dir, up, len, rnd) => jointedReed(m, null, arc(o0, dir, up, len * 0.95, 0.06, 0.04, 8), len, Math.max(1.2, len * 0.012), rnd);
const chondroSprig: SprigBuilder = (m, o0, dir, up, len, rnd, a) => jointedReed(m, a, arc(o0, dir, up, len * 0.95, 0.06, 0.04, 8), len, Math.max(1, len * 0.009), rnd);
export const reedBundle =
  (reed: SprigBuilder, n: number): StemBuilder =>
  (len, rnd) => {
    const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
    const acc = emptyMesh();
    for (let k = 0; k < n; k++) {
      const az = k * GOLDEN;
      const lean = 0.015 + 0.025 * k;
      reed(st.green, [Math.cos(az) * 6 * k, Math.sin(az) * 6 * k, 0], unit([Math.cos(az) * lean, Math.sin(az) * lean, 1]), [Math.cos(az), Math.sin(az), 0], len * (1 - 0.12 * k), rnd, acc);
    }
    if (acc.positions.length) st.accent = acc;
    return st;
  };

/** Sorghum (סורגום, דורה): a stalk with two strap leaves, a dense nodding panicle of grain at its top
 *  (the grain is the accent). */
const sorghumSprig: SprigBuilder = (m, o0, dir, up, len, rnd, a) => {
  const stalk = arc(o0, dir, up, len * 0.74, 0.15, 0.2, 10);
  tubeInto(m, stalk, Math.max(1.2, len * 0.008), Math.max(0.9, len * 0.006), 0.55, 5);
  for (const [t, sg] of [
    [0.35, 1],
    [0.6, -1],
  ] as const) {
    const { p, d } = along(stalk, t);
    const [, s] = across(d, up);
    strapInto(m, p, unit(add(d, mul(s, sg * 0.7))), up, len * 0.36, len * 0.04, { fold: 0.35, droop: 0.9 });
  }
  const top = along(stalk, 1);
  const [u, v] = across(top.d, up);
  const H = len * 0.24;
  for (let i = 0; i < 22; i++) {
    const zz = 1 - 1.4 * ((i + 0.5) / 22);
    const th = i * GOLDEN;
    const rr = Math.sqrt(Math.max(0, 1 - Math.min(1, zz * zz)));
    const out = unit(add(mul(top.d, zz + 0.3), add(mul(u, rr * Math.cos(th)), mul(v, rr * Math.sin(th)))));
    const br = arc(top.p, out, top.d, H * (0.55 + 0.45 * rnd()), 0.1, -0.5, 3);
    tubeInto(m, br, 0.5, 0.35, 0.6, 3);
    for (const s of [0.4, 0.55, 0.7, 0.85, 1]) grainInto(a, along(br, s).p, along(br, s).d, len * 0.011 * (0.8 + 0.4 * rnd()), 0.8 + 0.2 * rnd());
  }
};

/** Fountain grass (זיף נוצה): a hair of a stalk to a long slim soft tail that nods, thickest at its middle and
 *  running out to nothing, and one fine blade bending away beside it. */
const pennisetumSprig: SprigBuilder = (m, o0, dir, up, len, rnd) => {
  const stalk = arc(o0, dir, up, len * 0.97, 0.05, 0.75, 18);
  tubeInto(m, stalk, Math.max(0.6, len * 0.0022), Math.max(0.35, len * 0.0012), 0.55, 3);
  const tail = resample(stalk.slice(Math.round(0.56 * 18)), 16);
  const R = len * 0.0095;
  const shape = (t: number) => Math.sin(Math.PI * Math.min(1, 0.06 + 0.94 * t) ** 0.8) ** 0.7;
  // The soft body of it, and the hairs over that: along it more than out of it.
  tubeVarInto(m, tail, (t) => Math.max(0.3, R * 0.42 * shape(t)), 0.72, 4);
  brushAlong(m, tail, 420, { len: (t) => R * 2.6 * shape(t) + 1, lean: 0.9, w: Math.max(0.35, len * 0.0016), r0: (t) => R * 0.4 * shape(t), dark: 0.72, light: 1 }, rnd);
  const [, side] = across(unit(dir), up);
  bladeInto(m, o0, unit(add(unit(dir), mul(side, 0.3 * (rnd() < 0.5 ? 1 : -1)))), up, len * 0.72, (t) => len * 0.0045 * (1 - 0.85 * t), { rows: 12, cols: 3, fold: 0.3, droop: 1.3, dark: 0.45, light: 0.8, rib: 0.9 });
};

/** Two of them from one foot, all arching the same way (+y, as a bent stem does), each its own amount. */
const fountain: StemBuilder = (len, rnd) => {
  const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
  const none = emptyMesh();
  for (const [k, side] of [0.1, -0.3].entries()) {
    const out: V3 = unit([side * 1.6, 1, 0]);
    pennisetumSprig(st.green, [side * 20, 0, 0], unit([side * 0.5, 0.04, 1]), mul(out, -1), len * (1 - 0.13 * k), rnd, none);
  }
  return st;
};

/** Setaria (זיפן): a thin grass stalk, one blade, a bristly cylindrical head nodding at its top. */
const setariaSprig: SprigBuilder = (m, o0, dir, up, len, rnd) => {
  const stalk = arc(o0, dir, up, len * 0.97, 0.2, 0.35, 14);
  tubeInto(m, stalk, Math.max(0.8, len * 0.005), Math.max(0.6, len * 0.004), 0.55, 5);
  const { p, d } = along(stalk, 0.3);
  const [, s] = across(d, up);
  strapInto(m, p, unit(add(d, mul(s, 0.6))), up, len * 0.3, len * 0.025, { fold: 0.3, droop: 0.8 });
  const head = resample(stalk.slice(Math.round(0.78 * 14)), 12);
  const R = len * 0.02;
  tubeVarInto(m, head, (t) => R * 0.6 * Math.sin(Math.PI * Math.min(1, 0.15 + t)), 0.7, 6);
  brushAlong(m, head, 260, { len: (t) => R * 1.6 * Math.sin(Math.PI * Math.min(1, 0.15 + t)) + 1, lean: 0.35, w: Math.max(0.5, len * 0.003), r0: (t) => R * 0.5 * Math.sin(Math.PI * Math.min(1, 0.15 + t)), dark: 0.7, light: 1 }, rnd);
};

/** Bear grass (ירקה ירוקה): long thin blades rising and bending over — three to a sprig, as it is sold in
 *  bunches (one alone was a hairline on the board). */
const yarkaSprig: SprigBuilder = (m, o0, dir, up, len) => {
  const [, side] = across(unit(dir), up);
  for (const [s, k] of [
    [0, 1],
    [0.25, 0.88],
    [-0.2, 0.94],
  ] as const)
    bladeInto(m, o0, unit(add(add(unit(dir), mul(up, 0.8)), mul(side, s))), up, len * k, (t) => len * 0.011 * (1 - 0.8 * t), { rows: 20, cols: 3, fold: 0.3, droop: 2.4 * k, dark: 0.42, light: 0.8, rib: 0.9 });
};
const yarkaStem: StemBuilder = (len) => {
  const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
  for (const [az, k] of [
    [0.3, 1],
    [2.4, 0.85],
    [4.3, 0.92],
  ] as const) {
    const out: V3 = [Math.cos(az), Math.sin(az), 0];
    bladeInto(st.green, [0, 0, 0], unit(add(Z, mul(out, 0.05))), out, len * k * 1.02, (t) => len * 0.008 * (1 - 0.8 * t), { rows: 20, cols: 3, fold: 0.3, droop: -1.9, dark: 0.42, light: 0.8, rib: 0.9 });
  }
  return st;
};

/** "בלה מקנדה": a tuft of grass straps and, over it, wiry stalks forking to tiny buds (the accent). */
const bellaSprig: SprigBuilder = (m, o0, dir, up, len, rnd, a) => {
  const d = unit(add(unit(dir), mul(up, 0.4)));
  tuftInto(m, o0, d, up, len * 0.55, rnd, { n: 7, wid: len * 0.02, spread: 0.3, droop: [0.1, 0.5], fold: 0.4, rows: 7 });
  const [face, side] = across(d, up);
  for (let k = 0; k < 3; k++) {
    const az = k * 2.1 + 0.4;
    const sd = unit(add(d, mul(add(mul(side, Math.cos(az)), mul(face, Math.sin(az))), 0.12)));
    const stalk = arc(o0, sd, up, len * (0.95 - 0.12 * k), 0, 0.15, 8);
    tubeInto(m, stalk, Math.max(0.6, len * 0.003), 0.4, 0.55, 3);
    const top = along(stalk, 1);
    const [u, v] = across(top.d, up);
    for (let i = 0; i < 5; i++) {
      const th = i * GOLDEN;
      const out = unit(add(mul(top.d, 0.8), add(mul(u, Math.cos(th) * 0.6), mul(v, Math.sin(th) * 0.6))));
      const tw = arc(along(stalk, 0.86).p, out, up, len * 0.1 * (0.7 + 0.5 * rnd()), 0, 0.2, 2);
      tubeInto(m, tw, 0.4, 0.3, 0.55, 3);
      beadInto(a, along(tw, 1).p, len * 0.008, 0.95, 1.6);
    }
  }
};

// --- leafy branches ----------------------------------------------------------------------------------

/** A leafy branch: a main shoot and `shoots` side shoots off it, each leafed by `leaves`. */
const branchy =
  (o: { shoots: number; lift: number; droop: number; stemR: number; shootLen: number; spread: number; leaves: (m: BloomMesh, path: V3[], len: number, main: boolean, rnd: () => number, a: BloomMesh) => void; wood?: boolean; zig?: number }): SprigBuilder =>
  (m, o0, dir, up, len, rnd, a) => {
    const [, side0] = across(unit(dir), up);
    const zig = o.zig ? (t: number): V3 => mul(side0, Math.sin(t * 9) * len * o.zig!) : undefined;
    const main = arc(o0, dir, up, len * 0.84, o.lift, o.droop, 10, zig);
    tubeInto(o.wood ? a : m, main, Math.max(1, len * o.stemR), Math.max(0.6, len * o.stemR * 0.5), 0.5, 5);
    o.leaves(m, main, len, true, rnd, a);
    for (let k = 0; k < o.shoots; k++) {
      const t = 0.3 + 0.5 * (k / Math.max(1, o.shoots));
      const { p, d } = along(main, t);
      const [face] = across(d, up);
      const sg = k % 2 ? 1 : -1;
      const sd = unit(add(mul(d, 0.75), add(mul(side0, sg * o.spread), mul(face, (rnd() - 0.4) * 0.5))));
      const L = len * o.shootLen * (1 - 0.35 * t) * (0.85 + 0.3 * rnd());
      const shoot = arc(p, sd, up, L, o.lift * 0.6, o.droop, 6);
      tubeInto(o.wood ? a : m, shoot, Math.max(0.6, len * o.stemR * 0.6), 0.5, 0.5, 4);
      o.leaves(m, shoot, L, false, rnd, a);
    }
  };

/** Pittosporum (פיטוספורום): small obovate leaves crowded into rosettes at the shoot tips. */
const pittosporumSprig = branchy({
  shoots: 4,
  lift: 0.25,
  droop: 0.4,
  stemR: 0.006,
  shootLen: 0.45,
  spread: 0.7,
  leaves: (m, path, L, _main, rnd) => {
    // Crowded and broad enough to read as foliage, not twigs (the board).
    leavesAlong(m, path, Z, { n: 9, t0: 0.2, t1: 0.85, size: () => L * 0.17, ratio: 0.46, shape: "ovate", rise: 0.5, droop: 0.3, light: 0.98, rows: 4 }, rnd);
    leavesAlong(m, path, Z, { n: 3, t0: 0.92, t1: 1, size: () => L * 0.17, ratio: 0.46, shape: "ovate", set: "whorl", rise: 0.9, droop: 0.4, light: 1, rows: 3 }, rnd);
  },
});

/** Myrtle (הדס): an upright shoot crowded with small pointed leaves in pairs. */
const myrtleSprig = branchy({
  shoots: 3,
  lift: 0.3,
  droop: 0.15,
  stemR: 0.005,
  shootLen: 0.55,
  spread: 0.45,
  leaves: (m, path, L, main, rnd) => leavesAlong(m, path, Z, { n: main ? 22 : 12, t0: 0.1, t1: 1, size: () => Math.max(Math.min(8, L * 0.1), L * (main ? 0.09 : 0.14)), ratio: 0.46, shape: "ovate", set: "opp", rise: 1.0, droop: 0.15, dark: 0.55, light: 0.98, rows: 3 }, rnd),
});

/** Olive (זית): thin branches, narrow silvery lance leaves in pairs. */
const oliveSprig = branchy({
  shoots: 3,
  lift: 0.3,
  droop: 0.45,
  stemR: 0.005,
  shootLen: 0.55,
  spread: 0.6,
  wood: true,
  leaves: (m, path, L, main, rnd) => leavesAlong(m, path, Z, { n: main ? 8 : 6, t0: 0.15, t1: 1, size: () => L * (main ? 0.15 : 0.22), ratio: 0.15, shape: "lance", set: "opp", rise: 0.8, droop: 0.25, dark: 0.6, light: 0.95, rows: 5 }, rnd),
});

/** Rosemary (רוזמרין): upright shoots bristling with needle leaves. */
const rosemarySprig = branchy({
  shoots: 2,
  lift: 0.2,
  droop: 0.12,
  stemR: 0.006,
  shootLen: 0.5,
  spread: 0.4,
  leaves: (m, path, L, _main, rnd) => brushAlong(m, path, Math.round(L * 1.5), { len: () => L * 0.075, lean: 0.55, w: Math.max(1, L * 0.012), t0: 0.05, dark: 0.4, light: 0.82 }, rnd),
});

/** "ריחן" as בוקי's photograph shows it: broad leaves in pairs on a red-brown stem, a dense dark-burgundy
 *  flower cluster at its top (stem and cluster are the accent). */
const basilSprig: SprigBuilder = (m, o0, dir, up, len, rnd, a) => {
  const main = arc(o0, dir, up, len * 0.8, 0.3, 0.2, 10);
  tubeInto(a, main, Math.max(1.2, len * 0.008), 0.8, 0.6, 5);
  leavesAlong(m, main, up, { n: 5, t0: 0.3, t1: 0.92, size: (t) => len * 0.2 * (1 - 0.3 * t), ratio: 0.55, shape: "ovate", set: "opp", rise: 0.4, droop: 0.5, dark: 0.45, light: 0.9, rows: 6 }, rnd);
  const top = along(main, 1);
  const R = len * 0.075;
  for (let i = 0; i < 30; i++) {
    const zz = 1 - 1.4 * ((i + 0.5) / 30);
    const th = i * GOLDEN;
    const rr = Math.sqrt(Math.max(0, 1 - Math.min(1, zz * zz)));
    const [u, v] = across(top.d, up);
    const off = add(mul(top.d, zz * R * 0.8 + R * 0.5), add(mul(u, rr * Math.cos(th) * R), mul(v, rr * Math.sin(th) * R)));
    beadInto(a, add(top.p, off), R * 0.32, 0.8 + 0.2 * rnd(), 1.2);
  }
};

/** Murraya (מוראה): a branch of glossy compound leaves, five to seven leaflets each. */
const murrayaSprig = branchy({
  shoots: 3,
  lift: 0.25,
  droop: 0.35,
  stemR: 0.006,
  shootLen: 0.45,
  spread: 0.65,
  leaves: (m, path, L, main, rnd) => {
    const n = main ? 6 : 3;
    for (let k = 0; k < n; k++) {
      const t = 0.2 + 0.68 * (k / Math.max(1, n - 1));
      const { p, d } = along(path, t);
      const [u, v] = across(d, Z);
      const az = k * GOLDEN;
      const out = unit(add(mul(d, 0.7), add(mul(u, Math.cos(az)), mul(v, Math.sin(az)))));
      const rl = L * (main ? 0.2 : 0.3);
      const rachis = arc(p, out, Z, rl, 0.1, 0.3, 4);
      tubeInto(m, rachis, 0.5, 0.35, 0.5, 3);
      pinnaeAlong(m, rachis, Z, { pairs: 2, t0: 0.3, size: () => rl * 0.42, ratio: 0.45, angle: 0.8, shape: "ovate", fold: 0.2, droop: 0.25, alt: true, tip: rl * 0.48, rows: 3, dark: 0.55, light: 0.95 }, rnd);
    }
  },
});

/** Acacia (אקציה, fernleaf): grey feathery leaves — each a tiny frond of needle leaflets — crowded
 *  along arching shoots. */
const acaciaSprig = branchy({
  shoots: 4,
  lift: 0.25,
  droop: 0.5,
  stemR: 0.005,
  shootLen: 0.5,
  spread: 0.7,
  leaves: (m, path, L, main) => {
    // Crowded and soft — a grey cloud along the shoot, not a wire with a few hairs (the board).
    const n = main ? 24 : 14;
    for (let k = 0; k < n; k++) {
      const t = 0.08 + 0.9 * (k / (n - 1));
      const { p, d } = along(path, t);
      const [u, v] = across(d, Z);
      const az = k * GOLDEN;
      const out = unit(add(mul(d, 0.6), add(mul(u, Math.cos(az)), mul(v, Math.sin(az)))));
      const rl = L * (main ? 0.17 : 0.24) * (1 - 0.3 * t);
      needleInto(m, p, out, rl, 0.8, 0.5, 0.7);
      const [, s] = across(out, Z);
      for (let i = 0; i < 9; i++) {
        const q = add(p, mul(out, rl * (0.1 + 0.1 * i)));
        for (const sg of [1, -1]) needleInto(m, q, unit(add(mul(out, 0.4), mul(s, sg))), rl * 0.36 * (1 - 0.05 * i), Math.max(1, rl * 0.1), 0.6, 1);
      }
    }
  },
});

/** Thuja (ברוש טויה): flat lacy sprays of scale leaves — a frond of fronds, branching in one plane, each
 *  branch fringed with short blunt segments. (Long single blades read as bamboo on the board.) */
const thujaSprig: SprigBuilder = (m, o0, dir, up, len, rnd) => {
  const main = arc(o0, dir, up, len * 0.9, 0.15, 0.35, 12);
  tubeInto(m, main, Math.max(1, len * 0.006), 0.6, 0.45, 4);
  const seg = { shape: "lance" as const, fold: 0.05, droop: 0.1, rows: 3, dark: 0.5, light: 0.9 };
  pinnaeAlong(m, main, up, { pairs: 8, t0: 0.55, size: (t) => len * 0.06 * (1 - 0.4 * t), ratio: 0.32, angle: 0.7, tip: len * 0.07, ...seg }, rnd);
  for (let k = 0; k < 7; k++) {
    const t = 0.12 + 0.72 * (k / 6);
    const { p, d } = along(main, t);
    const [face, side] = across(d, up);
    const sg = k % 2 ? 1 : -1;
    const bl = len * 0.42 * (1 - 0.55 * t) * (0.85 + 0.3 * rnd());
    const br = arc(p, unit(add(mul(d, 0.7), add(mul(side, sg * 0.7), mul(face, (rnd() - 0.5) * 0.15)))), up, bl, 0.05, 0.25, 6);
    tubeInto(m, br, 0.6, 0.4, 0.45, 3);
    pinnaeAlong(m, br, up, { pairs: 6, t0: 0.08, size: (s) => bl * 0.24 * (1 - 0.5 * s), ratio: 0.32, angle: 0.75, alt: true, tip: bl * 0.22, ...seg }, rnd);
  }
};

/** Kochia (כוחיה): an upright feathery column — short side twigs all the way up, each furred with
 *  tiny narrow leaves. */
const kochiaSprig: SprigBuilder = (m, o0, dir, up, len, rnd) => {
  const main = arc(o0, dir, up, len * 0.96, 0.15, 0.2, 10);
  tubeInto(m, main, Math.max(0.8, len * 0.005), 0.5, 0.55, 4);
  // A full soft column, not a wand (the board): longer twigs, furred densely.
  const n = 40;
  for (let k = 0; k < n; k++) {
    const t = 0.06 + 0.92 * (k / n);
    const { p, d } = along(main, t);
    const [u, v] = across(d, up);
    const az = k * GOLDEN;
    const out = unit(add(mul(d, 0.75), add(mul(u, Math.cos(az)), mul(v, Math.sin(az)))));
    const L = len * 0.2 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + t)), 0.6) * (0.8 + 0.4 * rnd());
    brushAlong(m, [p, add(p, mul(out, L))], 16, { len: () => len * 0.045, lean: 0.5, w: Math.max(0.8, len * 0.006), dark: 0.5, light: 0.95 }, rnd);
  }
  brushAlong(m, main, 80, { len: () => len * 0.04, lean: 0.6, w: Math.max(0.8, len * 0.006), t0: 0.8, dark: 0.5, light: 0.95 }, rnd);
};

/** Ligustrum (ליגוסטרום): glossy oval leaves in pairs, panicles of small pale berries (the accent) at the
 *  shoot tips. */
const ligustrumSprig = branchy({
  shoots: 2,
  lift: 0.3,
  droop: 0.35,
  stemR: 0.006,
  shootLen: 0.5,
  spread: 0.7,
  leaves: (m, path, L, _main, rnd, a) => {
    leavesAlong(m, path, Z, { n: 4, t0: 0.2, t1: 0.75, size: () => L * 0.17, ratio: 0.5, shape: "ovate", set: "opp", rise: 0.5, droop: 0.35, dark: 0.4, light: 0.85, rows: 4 }, rnd);
    const top = along(path, 0.82);
    for (let i = 0; i < 6; i++) {
      const [u, v] = across(top.d, Z);
      const th = i * GOLDEN;
      const out = unit(add(mul(top.d, 0.7), add(mul(u, Math.cos(th)), mul(v, Math.sin(th)))));
      const tw = [top.p, add(top.p, mul(out, L * 0.14))];
      tubeInto(m, tw, 0.4, 0.3, 0.6, 3);
      beadInto(a, tw[1], Math.max(1.4, L * 0.016), 0.9);
      beadInto(a, along(tw, 0.6).p, Math.max(1.2, L * 0.013), 0.85);
    }
  },
});

/** One berry: a ball of 20 faces at a bead's rings (`beadInto` spends 36, a third of them slivers folded
 *  into its poles), `r` across, `squash` its height. A bunch of ripe ligustrum is a hundred and more. */
export function berryInto(m: BloomMesh, c: V3, r: number, shade: number, squash = 1): void {
  const LON = 5;
  const start = m.positions.length / 3;
  const put = (p: V3, s: number) => {
    m.positions.push(...p);
    m.colours.push(s, s, s);
  };
  put([c[0], c[1], c[2] + r * squash], shade);
  for (const [k, th] of [Math.PI / 3, (2 * Math.PI) / 3].entries()) {
    for (let j = 0; j < LON; j++) {
      const ph = ((j + k * 0.5) / LON) * Math.PI * 2;
      put([c[0] + r * Math.sin(th) * Math.cos(ph), c[1] + r * Math.sin(th) * Math.sin(ph), c[2] + r * squash * Math.cos(th)], shade * (0.8 + 0.2 * (1 - (k + 1) / 3)));
    }
  }
  put([c[0], c[1], c[2] - r * squash], shade * 0.8);
  const [top, a0, b0, bottom] = [start, start + 1, start + 1 + LON, start + 1 + 2 * LON];
  for (let j = 0; j < LON; j++) {
    const j1 = (j + 1) % LON;
    m.indices.push(top, a0 + j, a0 + j1, a0 + j, b0 + j, a0 + j1, a0 + j1, b0 + j, b0 + j1, bottom, b0 + j1, b0 + j);
  }
}

/** Ligustrum in RIPE berry ("פרי כהה"): the same shoots, each ending in a full, heavy bunch of near-black
 *  berries — not the pale sparse panicle of the summer branch. `berries` a bunch, each at most `maxR` mm,
 *  in a cone `wide` × its length across. The cut stem's 18 are a little larger than life and packed
 *  closer: its 44 cost 15,416 triangles, three and a half plain ligustrums, at every distance (PR #172
 *  review). The small sprig an automatic arrangement lays by the dozen has fewer and larger. */
const ligustrumRipe = (o: { berries: number; maxR: number; wide: number }) => branchy({
  shoots: 3,
  lift: 0.3,
  droop: 0.35,
  stemR: 0.006,
  shootLen: 0.5,
  spread: 0.7,
  leaves: (m, path, L, main, rnd, a) => {
    leavesAlong(m, path, Z, { n: 4, t0: 0.15, t1: 0.7, size: () => L * (main ? 0.17 : 0.24), ratio: 0.45, shape: "ovate", set: "opp", rise: 0.5, droop: 0.35, dark: 0.4, light: 0.85, rows: 4 }, rnd);
    // A cone of berries round the shoot's last stretch, widest a third of the way along.
    const bunch = main ? L * 0.2 : L * 0.3;
    const n = o.berries;
    const size = 0.055 * Math.sqrt(44 / n);
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n;
      const q = along(path, 1 - (bunch / L) * (1 - f));
      const [u, v] = across(q.d, Z);
      const th = i * GOLDEN;
      const w = bunch * o.wide * Math.pow(Math.sin(Math.PI * (0.12 + 0.86 * f)), 0.7) * (0.55 + 0.45 * rnd());
      const at = add(q.p, add(mul(u, Math.cos(th) * w), mul(v, Math.sin(th) * w)));
      if (i % 3 === 0) tubeInto(m, [q.p, at], 0.4, 0.3, 0.5, 3);
      berryInto(a, at, Math.max(1.2, Math.min(o.maxR, bunch * size)) * (0.85 + 0.3 * rnd()), 0.75 + 0.25 * rnd());
    }
  },
});

/** Myrsine (מריסיניה): a thin upright shoot, small round leaves set sparsely. */
const myrsineSprig = branchy({
  shoots: 2,
  lift: 0.25,
  droop: 0.15,
  stemR: 0.0045,
  shootLen: 0.45,
  spread: 0.55,
  wood: true,
  leaves: (m, path, L, main, rnd) => leavesAlong(m, path, Z, { n: main ? 14 : 7, t0: 0.2, t1: 1, size: () => Math.max(7, L * (main ? 0.06 : 0.09)), ratio: 0.85, shape: "round", rise: 0.5, droop: 0.25, dark: 0.45, light: 0.9, rows: 4 }, rnd),
});

/** Nandina (ננדיה): fine compound leaves of narrow leaflets, the outer ones turned orange-red (the
 *  accent). */
const nandinaSprig = branchy({
  shoots: 3,
  lift: 0.35,
  droop: 0.3,
  stemR: 0.005,
  shootLen: 0.5,
  spread: 0.6,
  // Five leaflets to each of a leaf's three parts, broad enough to make a bush of it (sparse and tiny
  // on the board).
  leaves: (m, path, L, main, rnd, a) => {
    const n = main ? 3 : 2;
    for (let k = 0; k < n; k++) {
      const t = 0.35 + 0.5 * (k / Math.max(1, n - 1));
      const { p, d } = along(path, t);
      const [u, v] = across(d, Z);
      const az = k * GOLDEN;
      const out = unit(add(mul(d, 0.6), add(mul(u, Math.cos(az)), mul(v, Math.sin(az)))));
      const rl = L * (main ? 0.26 : 0.36);
      const rachis = arc(p, out, Z, rl, 0.15, 0.3, 4);
      tubeInto(m, rachis, 0.45, 0.3, 0.5, 3);
      for (const [s, sg] of [
        [0.4, 1],
        [0.4, -1],
        [1, 0],
      ] as const) {
        const q = along(rachis, s);
        const [, sd] = across(q.d, Z);
        const bd = sg ? unit(add(q.d, mul(sd, sg))) : q.d;
        const bl = rl * 0.5;
        const b2 = arc(q.p, bd, Z, bl, 0.1, 0.2, 3);
        pinnaeAlong(m, b2, Z, { pairs: sg ? 1 : 2, t0: 0.3, t1: 0.75, size: () => bl * 0.8, ratio: 0.26, angle: 0.75, shape: "lance", fold: 0.2, droop: 0.2, rows: 3, tip: bl * 0.8, into: () => (rnd() < 0.45 ? a : m), dark: 0.55, light: 0.95 }, rnd);
      }
    }
  },
});

/** Schinus (פילפלון): weeping compound leaves of many narrow leaflets, hanging off an arching shoot. */
const schinusSprig: SprigBuilder = (m, o0, dir, up, len, rnd) => {
  const main = arc(o0, dir, up, len * 0.9, 0.45, 0.9, 10);
  tubeInto(m, main, Math.max(0.9, len * 0.005), 0.5, 0.5, 4);
  for (let k = 0; k < 6; k++) {
    const t = 0.3 + 0.68 * (k / 5);
    const { p, d } = along(main, t);
    const [, s] = across(d, up);
    const sg = k % 2 ? 1 : -1;
    const out = unit(add(mul(d, 0.5), add(mul(s, sg * 0.6), mul(DOWN, 0.35))));
    const rl = len * 0.32 * (1 - 0.25 * t);
    const rachis = arc(p, out, DOWN, rl, 0, -0.5, 5);
    tubeInto(m, rachis, 0.45, 0.3, 0.5, 3);
    pinnaeAlong(m, rachis, up, { pairs: 9, t0: 0.08, size: () => rl * 0.2, ratio: 0.13, angle: 0.95, shape: "lance", fold: 0.15, droop: 0.35, rows: 3, tip: rl * 0.2, dark: 0.55, light: 0.95 }, rnd);
  }
};

/** Schinus HANGING (a structured stem that leans past HANG_FROM_DEG): the branch as it falls over a vase's
 *  lip, its leaves dropping round it into a curtain. The mesh is built standing, then arched `bend` and
 *  leaned `lean` by the instance, so "down" is worked out in the branch's own frame at each height:
 *  `schinusSprig`'s leaves droop toward the FOOT, and a branch turned over held them out sideways. */
export function schinusHanging(len: number, rnd: () => number, lean: number, bend: number): StemMesh {
  const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
  const m = st.green;
  const sway = rnd() * 6;
  const main = arc([0, 0, 0], Z, X, len * 0.9, 0, 0, 10, (t) => [len * 0.02 * Math.sin(3 * t + sway) * t, len * 0.02 * Math.cos(2 * t + sway) * t, 0]);
  tubeInto(m, main, Math.max(0.9, len * 0.005), 0.5, 0.5, 4);
  const rl0 = Math.min(165, len * 0.36);
  // A leaf every 3 cm, at most 13 (26, every 2 cm, cost 8,764 triangles at 65 cm, twice the standing
  // branch, at every distance — PR #172 review); they still meet into a curtain.
  const n = Math.max(6, Math.min(13, Math.round(len / 30)));
  for (let k = 0; k < n; k++) {
    const t = 0.1 + 0.9 * (k / (n - 1));
    const { p } = along(main, t);
    const a = ((lean + bend * t * 0.9) * Math.PI) / 180;
    const down: V3 = [0, Math.sin(a), -Math.cos(a)];
    const [u, v] = across(down, Z);
    const az = k * GOLDEN + 0.4 * rnd();
    const out = add(mul(u, Math.cos(az)), mul(v, Math.sin(az)));
    const rl = rl0 * (0.8 + 0.35 * rnd()) * (1 - 0.35 * t);
    // Out of the branch, then falling: each step a little nearer plumb.
    const rachis: V3[] = [p];
    for (let i = 0; i < 5; i++) {
      const f = i / 4;
      rachis.push(add(rachis[i], mul(unit(add(mul(out, 0.95 * (1 - f) + 0.12), mul(down, 0.35 + f))), rl / 5)));
    }
    tubeInto(m, rachis, 0.5, 0.3, 0.5, 3);
    pinnaeAlong(m, rachis, out, { pairs: 9, t0: 0.12, size: (q) => rl * (0.3 - 0.1 * q), ratio: 0.13, angle: 0.62, shape: "lance", fold: 0.15, droop: 0.3, rows: 3, tip: rl * 0.24, dark: 0.55, light: 1 }, rnd);
  }
  return st;
}

/** Dusty miller (סביון מאפיר): a bunch of silver felted leaves, broad and deeply lobed, rippled. Its lobes
 *  are leaflets off a strip of blade, as a philodendron's (cut out of one grid they read as paper bags on
 *  the board) — short, broad and round. */
const dustyLeaf = lobedBlade({ lobes: 4, core: 0.12, lobe: 0.32, ratio: 0.3, dark: 0.75, light: 1, grid: [8, 4, 5, 4] });
const dustySprig: SprigBuilder = (m, o0, dir, up, len, rnd) => {
  const d = unit(dir);
  const [face, side] = across(d, up);
  for (let k = 0; k < 5; k++) {
    const az = k * GOLDEN;
    const out = unit(add(d, mul(add(mul(side, Math.cos(az)), mul(face, Math.sin(az))), 0.25 + 0.25 * rnd())));
    const stalk = arc(o0, out, up, len * 0.35 * (0.7 + 0.4 * rnd()), 0.1, 0.1, 4);
    tubeInto(m, stalk, Math.max(1, len * 0.006), 0.6, 0.7, 4);
    const end = along(stalk, 1);
    dustyLeaf(m, end.p, end.d, up, len * 0.5 * (0.8 + 0.3 * rnd()), rnd, m);
  }
};

/** Guava (ענפי גויאבה): an upright shoot with large oval yellow-green leaves in pairs. */
const guavaSprig = branchy({
  shoots: 1,
  lift: 0.3,
  droop: 0.15,
  stemR: 0.007,
  shootLen: 0.55,
  spread: 0.5,
  leaves: (m, path, L, main, rnd) => leavesAlong(m, path, Z, { n: main ? 5 : 3, t0: 0.25, t1: 0.9, size: (t) => L * (main ? 0.3 : 0.4) * (1 - 0.35 * t), ratio: 0.42, shape: "ovate", set: "opp", rise: 0.7, droop: 0.45, dark: 0.55, light: 1, fold: 0.3, rows: 7 }, rnd),
});

/** An ivy leaf: three pointed lobes off its petiole's end. */
function ivyLeaf(m: BloomMesh, p: V3, out: V3, up: V3, size: number): void {
  const pet = add(p, mul(out, size * 0.35));
  tubeInto(m, [p, pet], 0.5, 0.4, 0.5, 3);
  const [face, side] = across(out, up);
  for (const [az, k] of [
    [0, 1],
    [0.85, 0.72],
    [-0.85, 0.72],
  ] as const) {
    const d = unit(add(add(mul(out, Math.cos(az)), mul(side, Math.sin(az))), mul(face, 0.15)));
    leafInto(m, pet, d, face, size * k, size * k * 0.75, { shape: "ovate", fold: 0.15, droop: 0.2, dark: 0.4, light: 0.82, rows: 4 });
  }
}

/** Ivy (קיסוס): a long trailing vine, small three-lobed leaves set alternately along it. */
const ivySprig: SprigBuilder = (m, o0, dir, up, len, rnd) => {
  const [, side0] = across(unit(dir), up);
  const path = arc(o0, dir, up, len * 0.95, 0.15, 1.1, 16, (t) => mul(side0, Math.sin(t * 11) * len * 0.015));
  tubeInto(m, path, Math.max(0.8, len * 0.0045), 0.5, 0.5, 4);
  const n = 16;
  for (let k = 0; k < n; k++) {
    const t = 0.08 + 0.9 * (k / (n - 1));
    const { p, d } = along(path, t);
    const sg = k % 2 ? 1 : -1;
    const out = unit(add(mul(d, 0.5), add(mul(side0, sg * 0.8), mul(up, 0.25))));
    ivyLeaf(m, p, out, up, len * 0.075 * (1 - 0.35 * t) * (0.85 + 0.3 * rnd()));
  }
};
/** The whole ivy stem: the vine standing up, gently swaying, its leaves to the front and sides. */
const ivyStem: StemBuilder = (len, rnd) => {
  const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
  const path = arc([0, 0, 0], Z, [0, 1, 0], len * 0.97, 0, -0.25, 16, (t) => [Math.sin(t * 9) * len * 0.02, 0, 0]);
  tubeInto(st.green, path, Math.max(0.8, len * 0.0035), 0.5, 0.5, 4);
  for (let k = 0; k < 22; k++) {
    const t = 0.06 + 0.92 * (k / 21);
    const { p } = along(path, t);
    const az = Math.PI / 2 + (k % 2 ? 1 : -1) * (0.7 + 0.5 * rnd());
    const out = unit([Math.cos(az), Math.sin(az), 0.25]);
    ivyLeaf(st.green, p, out, [0, 1, 0.4], Math.min(70, len * 0.06) * (0.85 + 0.3 * rnd()));
  }
  return st;
};

/** "סהרון" as בוקי's photograph shows it: an upright stem of broad lance leaves set spirally, rising. */
const saharonSprig = branchy({
  shoots: 0,
  lift: 0.3,
  droop: 0.15,
  stemR: 0.008,
  shootLen: 0,
  spread: 0,
  leaves: (m, path, L, _main, rnd) => leavesAlong(m, path, Z, { n: 10, t0: 0.2, t1: 0.9, size: (t) => L * 0.3 * (1 - 0.25 * t), ratio: 0.3, shape: "lance", rise: 1.1, droop: 0.55, dark: 0.45, light: 0.85, fold: 0.25, rows: 7 }, rnd),
});

/** "יעלי" as בוקי's photograph shows it: leafy stems of narrow upswept leaves, each tipped with a cone of
 *  pointed bracts in its own colour (the accent). */
const yaeliSprig: SprigBuilder = (m, o0, dir, up, len, rnd, a) => {
  const main = arc(o0, dir, up, len * 0.86, 0.2, 0.15, 10);
  tubeInto(m, main, Math.max(1, len * 0.006), 0.6, 0.5, 4);
  leavesAlong(m, main, up, { n: 16, t0: 0.15, t1: 0.92, size: () => len * 0.13, ratio: 0.14, shape: "lance", rise: 1.6, droop: 0.2, dark: 0.45, light: 0.85, rows: 4 }, rnd);
  const top = along(main, 1);
  const [u, v] = across(top.d, up);
  for (let i = 0; i < 7; i++) {
    const th = (i / 7) * Math.PI * 2;
    const out = unit(add(mul(top.d, 1), add(mul(u, Math.cos(th) * 0.28), mul(v, Math.sin(th) * 0.28))));
    leafInto(a, sub(top.p, mul(top.d, len * 0.03)), out, top.d, len * 0.13 * (0.85 + 0.25 * rnd()), len * 0.045, { shape: "lance", fold: 0.5, droop: -0.25, dark: 0.6, light: 1, rows: 5 });
  }
};

// --- twigs and moss ----------------------------------------------------------------------------------

/** Curly willow (סליקס): bare twigs (the accent, wood) twisting as they go, their buds (green) tiny. */
const salixSprig: SprigBuilder = (m, o0, dir, up, len, rnd, a) => {
  const twig = (from: V3, d: V3, L: number, r: number, depth: number) => {
    const [u, v] = across(unit(d), up);
    const ph = rnd() * 6;
    const curl = (t: number): V3 => add(mul(u, Math.sin(t * 14 + ph) * L * 0.035), mul(v, Math.cos(t * 11 + ph) * L * 0.03));
    const path = arc(from, d, up, L, 0.05, 0.1, 20, curl);
    tubeInto(a, path, r, r * 0.35, 0.65, 4);
    for (let k = 0; k < 8; k++) {
      const q = along(path, 0.15 + 0.1 * k);
      needleInto(m, q.p, unit(add(q.d, mul(u, k % 2 ? 0.6 : -0.6))), Math.max(1.5, L * 0.025), Math.max(0.8, r), 0.6, 0.95);
    }
    if (depth < 1) {
      for (const t of [0.35, 0.6]) {
        const q = along(path, t);
        twig(q.p, unit(add(q.d, mul(u, t < 0.5 ? 0.6 : -0.6))), L * 0.45, r * 0.55, depth + 1);
      }
    }
  };
  twig(o0, dir, len * 0.96, Math.max(1, len * 0.006), 0);
};

/** An aralia trunk (גזע ארליה, 2 m): a knobbly trunk (the accent), a crown of palmate leaves at its top. */
const araliaTrunkSprig: SprigBuilder = (m, o0, dir, up, len, rnd, a) => {
  const trunk = resample(arc(o0, dir, up, len * 0.8, 0.05, 0.04, 10), 30);
  tubeVarInto(a, trunk, (t) => len * 0.012 * (1 - 0.25 * t) * (1 + 0.12 * Math.max(0, Math.sin(t * 40))), 0.75, 7);
  const top = along(trunk, 1);
  const [u, v] = across(top.d, up);
  for (let i = 0; i < 6; i++) {
    const th = i * (Math.PI / 3) + rnd() * 0.3;
    const out = unit(add(mul(top.d, 0.55), add(mul(u, Math.cos(th)), mul(v, Math.sin(th)))));
    const pet = arc(top.p, out, top.d, len * 0.15, 0.2, 0.2, 4);
    tubeInto(m, pet, Math.max(0.8, len * 0.003), 0.6, 0.6, 4);
    const end = along(pet, 1);
    palmInto(m, end.p, unit(add(top.d, mul(out, 0.4))), out, len * 0.21, { n: 7, span: 2.2, ratio: 0.38, taper: 0.4, shape: "lance", fold: 0.25, droop: 0.3, rows: 5 });
  }
};

/** Viburnum (מורן, black fruit): glossy oval leaves in pairs, clusters of blue-black berries (the
 *  accent) at the shoot tips. */
const viburnumSprig = branchy({
  shoots: 2,
  lift: 0.3,
  droop: 0.35,
  stemR: 0.006,
  shootLen: 0.5,
  spread: 0.65,
  leaves: (m, path, L, _main, rnd, a) => {
    leavesAlong(m, path, Z, { n: 4, t0: 0.2, t1: 0.8, size: () => L * 0.18, ratio: 0.5, shape: "ovate", set: "opp", rise: 0.5, droop: 0.35, dark: 0.38, light: 0.8, rows: 5 }, rnd);
    const top = along(path, 1);
    const [u, v] = across(top.d, Z);
    for (let i = 0; i < 8; i++) {
      const zz = 1 - 1.5 * ((i + 0.5) / 8);
      const th = i * GOLDEN;
      const rr = Math.sqrt(Math.max(0, 1 - Math.min(1, zz * zz)));
      const R = L * 0.07;
      beadInto(a, add(top.p, add(mul(top.d, zz * R + R * 0.6), add(mul(u, rr * Math.cos(th) * R), mul(v, rr * Math.sin(th) * R)))), Math.max(1.6, L * 0.022), 0.85 + 0.15 * rnd());
    }
  },
});

/** Moss (מוס): a low cushion of lumpy tufts, a fringe of fine strands round it. */
function mossInto(m: BloomMesh, c: V3, along0: V3, up: V3, L: number, W: number, rnd: () => number): void {
  const [, side] = across(unit(along0), up);
  const n = 40;
  for (let i = 0; i < n; i++) {
    const x = (rnd() - 0.5) * L;
    const y = (rnd() - 0.5) * W * Math.sqrt(Math.max(0.05, 1 - (2 * x / L) ** 2));
    const r = Math.min(L, W) * (0.1 + 0.08 * rnd());
    const p = add(c, add(add(mul(unit(along0), x), mul(side, y)), mul(up, r * 0.35)));
    beadInto(m, p, r, 0.55 + 0.4 * rnd(), 0.55);
  }
  for (let i = 0; i < 90; i++) {
    const x = (rnd() - 0.5) * L * 1.05;
    const y = (rnd() - 0.5) * W * 1.05;
    const p = add(c, add(mul(unit(along0), x), mul(side, y)));
    needleInto(m, p, unit(add(up, [(rnd() - 0.5) * 1.4, (rnd() - 0.5) * 1.4, 0])), Math.min(L, W) * 0.12, Math.min(L, W) * 0.03, 0.5, 0.9);
  }
}
const mossSprig: SprigBuilder = (m, o0, dir, up, len, rnd) => mossInto(m, add(o0, mul(unit(dir), len * 0.5)), dir, up, len * 0.9, len * 0.45, rnd);
const mossStem: StemBuilder = (len, rnd) => {
  const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
  // A tray's worth whatever the row's height says (a low row made it a blob 7 cm across on the board) —
  // but never past the r its part reports (r = len: a 120 mm row's 110 mm floor reached 158 mm, PR #87
  // review), so a very low row is a smaller tray.
  const R = Math.min(Math.max(110, len * 0.3), 160, len / 2.2);
  mossInto(st.green, [0, 0, 0], X, Z, R * 2, R * 2, rnd);
  return st;
};

// --- the seed cloud ----------------------------------------------------------------------------------

/** "ענן" as בוקי's photograph shows it — a panicum's seed head: hair-fine wires spraying up and out from
 *  one point, forking, a tiny seed at every end; mostly air. About the origin, up +z. */
const ananHead: HeadBuilder = (m, rnd) => {
  for (let i = 0; i < 26; i++) {
    const zz = 1 - 0.9 * ((i + 0.5) / 26);
    const th = i * GOLDEN;
    const rr = Math.sqrt(1 - zz * zz);
    const d = unit([rr * Math.cos(th), rr * Math.sin(th), zz]);
    const L = 0.55 + 0.35 * rnd();
    const wire = arc([0, 0, 0], d, Z, L, 0, 0.35, 3);
    for (let s = 0; s + 1 < wire.length; s++) needleInto(m, wire[s], sub(wire[s + 1], wire[s]), Math.hypot(...sub(wire[s + 1], wire[s])), 0.012, 0.6, 0.65);
    for (let k = 0; k < 5; k++) {
      const q = along(wire, 0.35 + 0.15 * k);
      const [u, v] = across(q.d, Z);
      const az = rnd() * Math.PI * 2;
      const fd = unit(add(mul(q.d, 0.7), add(mul(u, Math.cos(az)), mul(v, Math.sin(az)))));
      const fl = 0.16 * (1 - 0.1 * k);
      needleInto(m, q.p, fd, fl, 0.01, 0.6, 0.65);
      const end = add(q.p, mul(fd, fl));
      needleInto(m, end, fd, 0.06, 0.036, 0.85, 1);
      needleInto(m, add(end, mul(fd, 0.06)), mul(fd, -1), 0.06, 0.036, 0.85, 1);
    }
  }
};
const ananStem: StemBuilder = (len, _rnd, seed) => {
  const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
  const r = Math.min(len * 0.3, 160);
  const stalk = arc([0, 0, 0], Z, X, Math.max(40, len - r * 1.6), 0, -0.08, 10);
  tubeInto(st.green, stalk, 1.4, 1, 0.55, 4);
  for (const [t, az] of [
    [0.15, 0.5],
    [0.35, 2.9],
  ] as const) {
    const { p, d } = along(stalk, t);
    strapInto(st.green, p, unit(add(d, [Math.cos(az) * 0.5, Math.sin(az) * 0.5, 0])), Z, len * 0.35, len * 0.018, { fold: 0.3, droop: 0.8 });
  }
  const top = along(stalk, 1);
  headAt(st, ananHead, add(top.p, mul(top.d, r * 0.5)), top.d, r, seed);
  return st;
};

// --- the registries ----------------------------------------------------------------------------------

export const HEADS_3: Readonly<Record<string, HeadBuilder>> = { anan: ananHead };

const monsteraSprig = onPetiole(monsteraBlade, { pet: 0.42, r: 0.012, lift: 0.3, lean: 0.2 });
const bifiSprig = onPetiole(lobedBlade({ lobes: 9, core: 0.08, lobe: 0.48, ratio: 0.16 }), { pet: 0.35, r: 0.012, lift: 0.3, lean: 0.2 });
const ksandoSprig = onPetiole(lobedBlade({ lobes: 5, core: 0.07, lobe: 0.36, ratio: 0.2 }), { pet: 0.5, r: 0.009, lift: 0.3 });
const alocasiaSprig = onPetiole(alocasiaBlade, { pet: 0.4, r: 0.012, lift: 0.4, lean: 0.25 });
const strelitziaSprig = onPetiole(strelitziaBlade, { pet: 0.48, r: 0.01, lift: 0.3 });
const aspidistraSprig = onPetiole(aspidistraBlade, { pet: 0.2, r: 0.008, lift: 0.3 });
const araliaSprig = onPetiole(araliaBlade, { pet: 0.55, r: 0.008, lift: 0.35, droop: 0.2 });
const washingtoniaSprig = onPetiole(fanBlade, { pet: 0.45, r: 0.012, lift: 0.25 });
const chamaeropsSprig = onPetiole(splitFanBlade, { pet: 0.4, r: 0.008, lift: 0.25 });

export const SPRIGS_3: Readonly<Record<string, SprigBuilder>> = {
  "asparagus-virgatus": virgatusSprig,
  "asparagus-meyeri": meyeriSprig,
  "asparagus-myriocladus": myriocladusSprig,
  "asparagus-trailing": trailingSprig,
  fern: fernSprig,
  chamaedorea: chamaedoreaSprig,
  areca: arecaSprig,
  cycas: cycasSprig,
  grevillea: grevilleaSprig,
  monstera: monsteraSprig,
  aspidistra: aspidistraSprig,
  alocasia: alocasiaSprig,
  "strelitzia-leaf": strelitziaSprig,
  aralia: araliaSprig,
  washingtonia: washingtoniaSprig,
  chamaerops: chamaeropsSprig,
  bifi: bifiSprig,
  phormium: phormiumSprig,
  sansevieria: sansevieriaSprig,
  dianella: dianellaSprig,
  dracaena: dracaenaSprig,
  acorus: acorusSprig,
  cyperus: cyperusSprig,
  equisetum: equisetumSprig,
  sorghum: sorghumSprig,
  setaria: setariaSprig,
  pennisetum: pennisetumSprig,
  pittosporum: pittosporumSprig,
  myrtle: myrtleSprig,
  olive: oliveSprig,
  rosemary: rosemarySprig,
  basil: basilSprig,
  murraya: murrayaSprig,
  acacia: acaciaSprig,
  thuja: thujaSprig,
  kochia: kochiaSprig,
  ligustrum: ligustrumSprig,
  "ligustrum-ripe": ligustrumRipe({ berries: 7, maxR: 3.8, wide: 0.27 }),
  myrsine: myrsineSprig,
  nandina: nandinaSprig,
  schinus: schinusSprig,
  "dusty-miller": dustySprig,
  guava: guavaSprig,
  ivy: ivySprig,
  saharon: saharonSprig,
  salix: salixSprig,
  "aralia-trunk": araliaTrunkSprig,
  viburnum: viburnumSprig,
  moss: mossSprig,
  "bella-macanda": bellaSprig,
  chondro: chondroSprig,
  yaeli: yaeliSprig,
  yarka: yarkaSprig,
  ksando: ksandoSprig,
};

export const ACCENTS_3: Readonly<Record<string, string>> = {
  grevillea: "#8c5a3c",
  phormium: "#d8c27a",
  dianella: "#e4dcae",
  sorghum: "#7b3b2a",
  basil: "#5a1a2e",
  olive: "#6f6a58",
  ligustrum: "#c9d39b",
  "ligustrum-ripe": "#2b2233",
  myrsine: "#6b4a3a",
  nandina: "#c0582f",
  salix: "#8a6748",
  "aralia-trunk": "#7a6852",
  viburnum: "#262a44",
  "bella-macanda": "#e8b79c",
  chondro: "#5b3d27",
  yaeli: "#d8673a",
};

export const STEMS_3: Readonly<Record<string, StemBuilder>> = {
  "asparagus-virgatus": upright(virgatusSprig, { sides: 2, side: 0.7 }),
  "asparagus-meyeri": upright(meyeriSprig),
  "asparagus-myriocladus": upright(myriocladusSprig, { sides: 1 }),
  "asparagus-trailing": upright(trailingSprig),
  fern: upright(fernSprig, { sides: 1, side: 0.8 }),
  chamaedorea: upright(chamaedoreaSprig, { sides: 2, side: 0.85, from: 0 }),
  areca: upright(arecaSprig),
  cycas: upright(cycasSprig),
  grevillea: upright(grevilleaSprig, { sides: 1 }),
  monstera: leafStem(monsteraBlade, { pet: 0.55, r: 0.011, lean: 0.3 }),
  aspidistra: leafStem(aspidistraBlade, { pet: 0.25, r: 0.007, lean: 0.1 }),
  alocasia: leafStem(alocasiaBlade, { pet: 0.55, r: 0.011, lean: 0.35 }),
  "strelitzia-leaf": leafStem(strelitziaBlade, { pet: 0.55, r: 0.009, lean: 0.15 }),
  aralia: leafStem(araliaBlade, { pet: 0.68, r: 0.007, lean: 0.2 }),
  washingtonia: leafStem(fanBlade, { pet: 0.5, r: 0.01, lean: 0.1 }),
  chamaerops: leafStem(splitFanBlade, { pet: 0.55, r: 0.007, lean: 0.1 }),
  bifi: leafStem(lobedBlade({ lobes: 9, core: 0.08, lobe: 0.48, ratio: 0.16 }), { pet: 0.5, r: 0.011, lean: 0.3 }),
  ksando: leafStem(lobedBlade({ lobes: 5, core: 0.07, lobe: 0.36, ratio: 0.2 }), { pet: 0.6, r: 0.008, lean: 0.25 }),
  phormium: phormiumStem,
  sansevieria: sansevieriaStem,
  dianella: dianellaStem,
  dracaena: upright(dracaenaSprig, { lean: 0.02 }),
  acorus: acorusStem,
  cyperus: upright(cyperusSprig, { lean: 0.03 }),
  equisetum: reedBundle(equisetumSprig, 3),
  sorghum: upright(sorghumSprig, { lean: 0.03 }),
  setaria: reedBundle(setariaSprig, 2),
  pennisetum: fountain,
  pittosporum: upright(pittosporumSprig, { sides: 2 }),
  myrtle: upright(myrtleSprig, { sides: 2 }),
  olive: upright(oliveSprig, { sides: 1 }),
  rosemary: upright(rosemarySprig, { sides: 2, side: 0.8 }),
  basil: upright(basilSprig, { sides: 2, side: 0.75 }),
  murraya: upright(murrayaSprig, { sides: 1 }),
  acacia: upright(acaciaSprig, { sides: 1 }),
  thuja: upright(thujaSprig, { sides: 1 }),
  kochia: upright(kochiaSprig, { lean: 0.02 }),
  ligustrum: upright(ligustrumSprig, { sides: 1 }),
  "ligustrum-ripe": upright(ligustrumRipe({ berries: 18, maxR: 4.4, wide: 0.23 }), { sides: 1 }),
  myrsine: upright(myrsineSprig),
  nandina: upright(nandinaSprig, { sides: 2, side: 0.85, from: 0 }),
  schinus: upright(schinusSprig, { sides: 1 }),
  "dusty-miller": upright(dustySprig, { lean: 0.02 }),
  guava: upright(guavaSprig),
  ivy: ivyStem,
  saharon: upright(saharonSprig),
  salix: reedBundle(salixSprig, 3),
  "aralia-trunk": upright(araliaTrunkSprig, { lean: 0.02 }),
  viburnum: upright(viburnumSprig, { sides: 1 }),
  moss: mossStem,
  "bella-macanda": upright(bellaSprig, { lean: 0.02 }),
  chondro: reedBundle(chondroSprig, 3),
  yaeli: upright(yaeliSprig, { sides: 2, side: 0.9, from: 0 }),
  yarka: yarkaStem,
  anan: ananStem,
};

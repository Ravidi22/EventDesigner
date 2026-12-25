// The flower library's batch-4 plant models — the dried and preserved (spec 2026-12-15-flower-library §5
// step 7; the list is docs/superpowers/specs/2026-12-15-flower-library/plants.md): grasses and plumes, dried
// heads, pods, twigs and bulk — each as בוקי sells it, judged against its photograph on the batch's board.
// Built with ./plant-kit.ts and batch 3's finer parts (./plant-mesh-3.ts) into the same meshes as batches
// 1–3 (./plant-mesh.ts merges these registries into its own):
//
//   HEADS_4   a dried flower's head (lavender, achillea, craspedia, an artichoke…) — laid as a filler;
//   SPRIGS_4  a dried green's sprig (from the origin along +x) — a grass, a pod on its stick, a twig;
//   STEMS_4   the whole cut stem standing up +z — a stem product and every placed stem;
//   ACCENTS_4 the colour of the part that is never the row's: a stick, a woody branch, a straw stalk,
//             an artichoke's purple tuft, a pussy willow's silver catkins.
//
// A dried plant that is a plant already modelled, dried, is that plant's model (pampas, foxtail, the
// green bell's seed wires, limonium, virgatus): its row's colour is what tells it apart. Where the name
// and the photograph disagree the photograph wins (plants.md): זנב חתול = pussy willow, תירס הודי =
// broomcorn, משיין = a soft fountain-grass plume; מוזהבת has no photograph — the golden grevillea
// (בוקי's "גרבילאה מוזהבת") dried. Pure numbers, seeded.
import { type BloomMesh, emptyMesh, ring } from "./petals";
import {
  add,
  across,
  along,
  arc,
  ballInto,
  beadInto,
  cross,
  GOLDEN,
  type HeadBuilder,
  headMeshOf,
  leafInto,
  mul,
  P,
  placeInto,
  resample,
  singleHead,
  spray,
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
import { HEADS_2, SPRIGS_2, STEMS_2 } from "./plant-mesh-2";
import { type Blade, brushAlong, grainInto, leafStem, needleInto, reedBundle, SPRIGS_3, STEMS_3, strapInto, upright } from "./plant-mesh-3";

const X: V3 = [1, 0, 0];

// --- the parts ---------------------------------------------------------------------------------------

/** A head (and its accent) set with its FOOT on `top`, looking along `dir`: a head is built about its
 *  centre, so it is moved out by its own depth below the centre — no gap, nothing under the stalk. */
function headOnTop(st: StemMesh, build: HeadBuilder, top: V3, dir: V3, r: number, seed: number, spin = 0): void {
  const h = headMeshOf(build, r, seed);
  let zLo = 0;
  for (let i = 2; i < h.m.positions.length; i += 3) zLo = Math.min(zLo, h.m.positions[i]);
  const at = add(top, mul(unit(dir), -zLo));
  placeInto(st.heads, h.m, at, dir, spin);
  if (h.a.positions.length) placeInto((st.accent ??= emptyMesh()), h.a, at, dir, spin);
}

/** A flat disc of `n` sides at `c` facing `nrm`, shaded `shade` (a lotus pod's face). */
function discInto(m: BloomMesh, c: V3, nrm: V3, R: number, shade: number, n = 12): void {
  const [u, v] = across(unit(nrm), Math.abs(nrm[2]) > 0.95 ? X : Z);
  const start = m.positions.length / 3;
  m.positions.push(...c);
  m.colours.push(shade, shade, shade);
  for (let j = 0; j < n; j++) {
    const th = (j / n) * Math.PI * 2;
    m.positions.push(...add(c, add(mul(u, Math.cos(th) * R), mul(v, Math.sin(th) * R))));
    m.colours.push(shade * 0.92, shade * 0.92, shade * 0.92);
  }
  for (let j = 0; j < n; j++) m.indices.push(start, start + 1 + j, start + 1 + ((j + 1) % n));
}

/** A wire forking `depth` times from `p` along `d`, `L` long, thinning; `tip` at each end. */
function forkInto(m: BloomMesh, p: V3, d: V3, L: number, r: number, depth: number, rnd: () => number, tip: (p: V3, d: V3, L: number) => void, kids = 3, spread = 0.55): void {
  const path = arc(p, d, Z, L, 0, 0.12, 3);
  tubeInto(m, path, r, r * 0.75, 0.55, 3);
  const end = along(path, 1);
  if (depth <= 0) {
    tip(end.p, end.d, L);
    return;
  }
  const [a, b] = across(end.d, Z);
  for (let k = 0; k < kids; k++) {
    const az = (k / kids) * Math.PI * 2 + rnd() * 1.2;
    const s = spread * (0.75 + 0.5 * rnd());
    forkInto(m, end.p, unit(add(end.d, add(mul(a, Math.cos(az) * s), mul(b, Math.sin(az) * s)))), L * (0.62 + 0.15 * rnd()), Math.max(0.4, r * 0.7), depth - 1, rnd, tip, kids, spread);
  }
}

/** A straw stalk of a grass: a thin tube, its knees a shade darker. */
const strawInto = (m: BloomMesh, path: V3[], r: number) => tubeInto(m, path, r, r * 0.75, 0.6, 4);

// --- the dried heads (about the origin, opening up +z; normalised by the caller) ----------------------

/** Lavender (לבנדר): a spike of whorled calyces, gapped below, crowded at the tip — `R` across, `H`
 *  tall from `path`'s foot. Dried, a little thinner and duller. */
function lavenderSpike(m: BloomMesh, path: V3[], R: number, rnd: () => number, dried: boolean): void {
  tubeInto(m, path, R * 0.12, R * 0.06, 0.6, 4);
  const whorls = 13;
  for (let w = 0; w < whorls; w++) {
    const t = Math.pow(w / (whorls - 1), 0.75);
    const { p, d } = along(path, t);
    const [u, v] = across(d, Math.abs(d[2]) > 0.95 ? X : Z);
    const n = 7 - Math.round(2 * t);
    const rr = R * (1 - 0.5 * t) * (dried ? 0.85 : 1);
    for (let i = 0; i < n; i++) {
      const az = (i / n) * Math.PI * 2 + w * 0.7 + rnd() * 0.4;
      const out = unit(add(mul(u, Math.cos(az)), mul(v, Math.sin(az))));
      const look = unit(add(out, mul(d, 1.3)));
      const shade = (dried ? 0.6 : 0.68) + (dried ? 0.25 : 0.32) * t * (0.8 + 0.2 * rnd());
      grainInto(m, add(p, mul(out, rr * 0.5)), look, rr * 0.42, shade);
    }
  }
}
const lavenderHead =
  (dried: boolean): HeadBuilder =>
  (m, rnd) =>
    lavenderSpike(m, arc([0, 0, 0], Z, X, dried ? 2.9 : 3.4, 0, 0, 8), 1, rnd, dried);

/** Lavender's stem: a wiry stalk, a few narrow leaves low on it, the spike its top sixth. */
const lavenderStem =
  (dried: boolean): StemBuilder =>
  (len, rnd) => {
    const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
    const H = Math.max(40, Math.min(90, len * 0.16));
    const stalk = arc([0, 0, 0], Z, X, len - H, 0, 0.04, 10, (t) => [len * 0.01 * Math.sin(Math.PI * t), 0, 0]);
    tubeInto(st.green, stalk, 1.6, 1.2, 0.55, 5);
    const end = along(stalk, 1);
    lavenderSpike(st.heads, arc(end.p, end.d, X, H, 0, 0, 8), 8, rnd, dried);
    for (let k = 0; k < (dried ? 2 : 4); k++) {
      const { p, d } = along(stalk, 0.15 + 0.12 * k);
      const az = k * GOLDEN;
      leafInto(st.green, p, unit(add(mul(d, 1.2), [Math.cos(az), Math.sin(az), 0])), Z, 38, 4, { shape: "lance", fold: 0.3, droop: 0.2, dark: 0.55, light: 0.85, rows: 4 });
    }
    return st;
  };

/** Achillea (אכילאה): a flat-topped plate of tiny florets packed tight, on short rays fanning up to it. */
const achilleaHead: HeadBuilder = (m, rnd) => {
  const N = 62;
  for (let i = 0; i < N; i++) {
    const rho = 0.47 * Math.sqrt((i + 0.5) / N);
    const ph = i * GOLDEN;
    const x = rho * Math.cos(ph);
    const y = rho * Math.sin(ph);
    beadInto(m, [x, y, 0.1 * (1 - (rho / 0.5) ** 2)], 0.055 + 0.015 * rnd(), 0.82 + 0.18 * rnd(), 0.6);
  }
  for (let k = 0; k < 9; k++) {
    const az = k * GOLDEN;
    const ray = arc([0, 0, -0.3], unit([Math.cos(az) * 0.9, Math.sin(az) * 0.9, 1]), Z, 0.34, 0.1, 0, 3);
    tubeInto(m, ray, 0.014, 0.01, 0.55, 3);
  }
};

/** Wild carrot dried as a bird's nest (גזר קיפח): its rays curled up and in into a cage, a cluster of
 *  seeds at each ray's end turned to the middle, thready bracts under it. */
const wildCarrotHead: HeadBuilder = (m, rnd) => {
  const c: V3 = [0, 0, 0.42];
  const R = 0.42;
  const n = 22;
  for (let k = 0; k < n; k++) {
    const ph = k * GOLDEN;
    const inner = k % 3 === 2;
    const th1 = inner ? 1.1 + 0.3 * rnd() : 0.45 + 0.35 * rnd();
    const rr = R * (inner ? 0.72 : 1);
    const pts: V3[] = [];
    for (let s = 0; s <= 6; s++) {
      const th = Math.PI - (Math.PI - th1) * (s / 6);
      pts.push(add([0, 0, c[2] - rr], [rr * Math.sin(th) * Math.cos(ph), rr * Math.sin(th) * Math.sin(ph), rr * (1 + Math.cos(th))]));
    }
    tubeInto(m, pts, 0.012, 0.009, 0.55, 3);
    const end = pts[pts.length - 1];
    const inward = unit(sub(c, end));
    const [u, v] = across(inward, Z);
    for (let i = 0; i < 6; i++) {
      const az = (i / 6) * Math.PI * 2;
      grainInto(m, add(end, add(mul(u, Math.cos(az) * 0.035), mul(v, Math.sin(az) * 0.035))), unit(add(inward, mul(u, Math.cos(az) * 0.5))), 0.026, 0.75 + 0.2 * rnd());
    }
  }
  for (let k = 0; k < 9; k++) {
    const az = k * GOLDEN + 0.3;
    needleInto(m, [0, 0, 0.02], unit([Math.cos(az), Math.sin(az), -0.25]), 0.2, 0.025, 0.55, 0.8);
  }
};

/** Gomphrena (גונפרנה): a small clover-like ball, a little taller than wide, of papery bracts. */
const gomphrenaHead: HeadBuilder = (m, rnd) => {
  ballInto(m, [0, 0, 0], 0.36, 0.55, 1.15);
  const N = 58;
  for (let i = 0; i < N; i++) {
    const h = 1 - 1.75 * ((i + 0.5) / N);
    const th = Math.acos(Math.max(-1, h));
    const ph = i * GOLDEN;
    const n: V3 = [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th) * 1.15];
    const at = mul(unit(n), 0.36);
    leafInto(m, [at[0], at[1], at[2] * 1.15], unit(add(unit(n), mul(Z, 0.8))), Z, 0.2 * (0.9 + 0.2 * rnd()), 0.15, { shape: "ovate", fold: 0.5, droop: -0.2, dark: 0.7, light: 1, rows: 3 });
  }
};

/** Craspedia (קרספידיה): a ball of tiny florets, round as a drumstick's head. */
const craspediaHead: HeadBuilder = (m, rnd) => {
  ballInto(m, [0, 0, 0], 0.44, 0.7);
  const N = 150;
  for (let i = 0; i < N; i++) {
    const h = 1 - 2 * ((i + 0.5) / N);
    const th = Math.acos(h);
    const ph = i * GOLDEN;
    const n: V3 = [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)];
    grainInto(m, mul(n, 0.45), n, 0.055, 0.82 + 0.18 * rnd());
  }
};

/** "פרח כדור" as בוקי's photograph shows it: a ball of stiff pointed bracts, tips turned up. */
const ballFlowerHead: HeadBuilder = (m, rnd) => {
  ballInto(m, [0, 0, 0], 0.22, 0.5);
  const N = 72;
  for (let i = 0; i < N; i++) {
    const h = 1 - 1.85 * ((i + 0.5) / N);
    const th = Math.acos(Math.max(-1, h));
    const ph = i * GOLDEN;
    const n: V3 = [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)];
    leafInto(m, mul(n, 0.2), unit(add(n, mul(Z, 0.15))), Z, 0.3 * (0.85 + 0.3 * rnd()), 0.11, { shape: "lance", fold: 0.6, droop: -0.15, dark: 0.6, light: 1, rows: 3 });
  }
};

/** A dried cyperus's umbel (גומא מיני כדורי): rays fanning up and out, each to a spiky globe of
 *  spikelets. */
const cyperusHead: HeadBuilder = (m, rnd) => {
  const n = 11;
  for (let k = 0; k < n; k++) {
    const zz = k === 0 ? 1 : 0.85 - 0.45 * (k / n);
    const th = k * GOLDEN;
    const rr = Math.sqrt(1 - zz * zz);
    const d = unit([rr * Math.cos(th), rr * Math.sin(th), zz]);
    const ray = arc([0, 0, 0], d, Z, 0.55 + 0.3 * rnd(), 0, 0.15, 4);
    tubeInto(m, ray, 0.012, 0.009, 0.55, 3);
    const end = along(ray, 1).p;
    grainInto(m, end, d, 0.04, 0.6);
    for (let i = 0; i < 26; i++) {
      const h = 1 - 2 * ((i + 0.5) / 26);
      const t2 = Math.acos(h);
      const p2 = i * GOLDEN + k;
      const out = unit(add([Math.sin(t2) * Math.cos(p2), Math.sin(t2) * Math.sin(p2), Math.cos(t2)], mul(d, 0.4)));
      needleInto(m, end, out, 0.13 * (0.8 + 0.4 * rnd()), 0.03, 0.6, 0.95);
    }
  }
};

/** Dried mustard (חרדלית): a little broom of wiry twigs strung with seed pods. */
const mustardHead: HeadBuilder = (m, rnd) => {
  for (let k = 0; k < 5; k++) {
    const az = k * GOLDEN;
    const lean = k === 0 ? 0 : 0.5;
    const twig = arc([0, 0, 0], unit([Math.cos(az) * lean, Math.sin(az) * lean, 1]), Z, 0.8 + 0.2 * rnd(), 0, 0.2, 4);
    tubeInto(m, twig, 0.012, 0.008, 0.5, 3);
    for (let i = 0; i < 7; i++) {
      const { p, d } = along(twig, 0.25 + 0.75 * (i / 7));
      const [u] = across(d, Z);
      grainInto(m, add(p, mul(u, i % 2 ? 0.03 : -0.03)), unit(add(d, mul(u, i % 2 ? 0.8 : -0.8))), 0.035, 0.7 + 0.25 * rnd());
    }
  }
};

/** A dried artichoke (ארטישוק): a globe of broad pointed bracts opening wider ring by ring, its
 *  thistle's purple tuft (the accent) spraying from the top. */
const artichokeHead: HeadBuilder = (m, rnd, a) => {
  const rings: [n: number, z0: number, open: number, len: number][] = [
    [12, -0.3, 1.55, 0.62],
    [11, -0.2, 1.25, 0.6],
    [10, -0.1, 0.95, 0.55],
    [9, 0.0, 0.7, 0.48],
    [8, 0.08, 0.45, 0.4],
    [7, 0.14, 0.25, 0.32],
  ];
  rings.forEach(([n, z0, open, len], i) => {
    ring(m, n, i * GOLDEN, rnd, P({ base: 0.18 - 0.02 * i, z0, len, wid: 0.34, open, curl: -0.35, cup: 0.8, point: 0.85, rows: 4, cols: 5, dark: 0.55, light: 0.95 }));
  });
  // The tuft stands proud of the inner bracts, so a camera above the table sees it (hidden on the board).
  for (let i = 0; i < 150; i++) {
    const r0 = 0.17 * Math.sqrt(rnd());
    const ph = rnd() * Math.PI * 2;
    const foot: V3 = [r0 * Math.cos(ph), r0 * Math.sin(ph), 0.3];
    needleInto(a, foot, unit([Math.cos(ph) * (0.25 + r0 * 3), Math.sin(ph) * (0.25 + r0 * 3), 1]), 0.26 + 0.1 * rnd(), 0.045, 0.65, 1);
  }
};

// --- the dried heads' stems --------------------------------------------------------------------------

/** A dried head's straight stalk, a few narrow leaves on it, its head on top. */
const stalkHead =
  (build: HeadBuilder, o: { r: number; stemR: number; nod?: number; leaves?: number; leafLen?: number }): StemBuilder =>
  (len, rnd, seed) => {
    const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
    const top = Math.max(60, len - o.r * 2);
    const stalk = arc([0, 0, 0], Z, X, top, 0, -(o.nod ?? 0), 12, (t) => [len * 0.012 * Math.sin(Math.PI * t), 0, 0]);
    tubeInto(st.green, stalk, o.stemR, o.stemR * 0.8, 0.55, 5);
    const end = along(stalk, 1);
    headOnTop(st, build, end.p, end.d, o.r, seed);
    for (let k = 0; k < (o.leaves ?? 0); k++) {
      const { p, d } = along(stalk, 0.2 + 0.5 * (k / Math.max(1, o.leaves ?? 1)));
      const az = k * GOLDEN;
      const L = o.leafLen ?? 60;
      leafInto(st.green, p, unit(add(mul(d, 0.9), [Math.cos(az), Math.sin(az), 0])), Z, L, L * 0.16, { shape: "lance", fold: 0.35, droop: 0.5, dark: 0.5, light: 0.8, rows: 4 });
    }
    return st;
  };

/** A dried cyperus stem: a three-sided stalk, a ring of long leafy bracts round its top, the umbel. */
const cyperusStem: StemBuilder = (len, rnd, seed) => {
  const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
  const r = Math.min(110, len * 0.22);
  const stalk = arc([0, 0, 0], Z, X, Math.max(60, len - r * 1.7), 0, -0.05, 10);
  tubeInto(st.green, stalk, 2.4, 1.8, 0.55, 3);
  const end = along(stalk, 1);
  for (let k = 0; k < 5; k++) {
    const az = k * ((Math.PI * 2) / 5) + rnd() * 0.4;
    strapInto(st.green, end.p, unit([Math.cos(az), Math.sin(az), 0.55]), Z, r * (1.3 + 0.4 * rnd()), 5, { fold: 0.3, droop: 0.7, rows: 8 });
  }
  headOnTop(st, cyperusHead, end.p, end.d, r, seed);
  return st;
};

/** Dried mustard's stem: a coppery stalk forking and forking into a fine net, seed pods at its ends. */
const mustardStem: StemBuilder = (len, rnd, seed) => {
  const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
  const trunk = arc([0, 0, 0], Z, X, len * 0.4, 0, 0, 6);
  tubeInto(st.green, trunk, 2.4, 2, 0.5, 5);
  let i = 0;
  forkInto(st.green, along(trunk, 1).p, Z, len * 0.24, 1.5, 3, rnd, (p, d) => headOnTop(st, mustardHead, p, d, 16, seed + i++), 3, 0.5);
  return st;
};

// --- grasses and plumes (sprigs: from the origin along +x) --------------------------------------------

/** Lagurus, bunny tails (לגורוס): a thin stalk to a soft egg-shaped tuft. */
const lagurusSprig: SprigBuilder = (m, o0, dir, up, len, rnd) => {
  const stalk = arc(o0, dir, up, len * 0.84, 0.1, 0.2, 10);
  strawInto(m, stalk, Math.max(0.7, len * 0.004));
  const end = along(stalk, 1);
  const H = len * 0.15;
  const tuft = arc(end.p, end.d, up, H, 0, 0, 8);
  const R = H * 0.3;
  const egg = (t: number) => Math.sin(Math.PI * Math.min(1, 0.06 + 0.94 * t)) ** 0.7;
  tubeVarInto(m, tuft, (t) => R * 0.55 * egg(t), 0.85, 6);
  brushAlong(m, tuft, 240, { len: (t) => R * 0.9 * egg(t) + 0.5, lean: 0.45, w: Math.max(0.5, len * 0.004), r0: (t) => R * 0.35 * egg(t), dark: 0.78, light: 1 }, rnd);
  const { p, d } = along(stalk, 0.25);
  const [, s] = across(d, up);
  strapInto(m, p, unit(add(d, mul(s, 0.6))), up, len * 0.22, len * 0.02, { fold: 0.3, droop: 0.6 });
};

/** Pussy willow (זנב חתול, as בוקי's photograph shows it): a dark slender twig, a side twig, small oval
 *  silver catkins (the accent) set alternately along them. */
const pussyWillowSprig: SprigBuilder = (m, o0, dir, up, len, rnd, a) => {
  const twig = (from: V3, d: V3, L: number, r: number, n: number) => {
    const [, side] = across(unit(d), up);
    const path = arc(from, d, up, L, 0.06, 0.12, 10, (t) => mul(side, Math.sin(t * 8) * L * 0.008));
    tubeInto(m, path, r, r * 0.4, 0.45, 4);
    for (let k = 0; k < n; k++) {
      const t = 0.2 + 0.78 * (k / n);
      const q = along(path, t);
      const [face, sd] = across(q.d, up);
      const out = unit(add(mul(q.d, 0.8), add(mul(sd, k % 2 ? 0.5 : -0.5), mul(face, 0.25))));
      const cl = len * 0.06 * (1 - 0.3 * t) * (0.85 + 0.3 * rnd());
      const cat = arc(add(q.p, mul(out, r)), out, up, cl, 0, 0, 5);
      tubeVarInto(a, cat, (s) => cl * 0.3 * Math.sin(Math.PI * Math.min(1, 0.12 + 0.88 * s)) ** 0.6, 0.9, 5);
    }
    return path;
  };
  const main = twig(o0, dir, len * 0.98, Math.max(1, len * 0.007), 9);
  const q = along(main, 0.4);
  const [, sd] = across(q.d, up);
  twig(q.p, unit(add(q.d, mul(sd, 0.45))), len * 0.45, Math.max(0.7, len * 0.004), 4);
};

/** Wheat (חיטה): a straw stalk, its ear two rows of plump spikelets set flat, long awns sweeping up. */
const wheatSprig: SprigBuilder = (m, o0, dir, up, len, rnd) => {
  const stalk = arc(o0, dir, up, len * 0.8, 0.08, 0.15, 10);
  strawInto(m, stalk, Math.max(0.9, len * 0.0045));
  const end = along(stalk, 1);
  const H = len * 0.13;
  const ear = arc(end.p, end.d, up, H, 0, 0.05, 6);
  tubeInto(m, ear, len * 0.003, len * 0.002, 0.6, 3);
  const n = 14;
  for (let i = 0; i < n; i++) {
    const t = 0.04 + 0.9 * (i / n);
    const { p, d } = along(ear, t);
    const [face, side] = across(d, up);
    const sg = i % 2 ? 1 : -1;
    const g = len * 0.011 * (1 - 0.3 * t);
    for (const k of [0.6, 1.2]) {
      const at = add(p, add(mul(side, sg * g * k), mul(face, (rnd() - 0.5) * g * 0.6)));
      grainInto(m, at, unit(add(d, mul(side, sg * 0.45))), g, 0.78 + 0.2 * rnd());
    }
    const awn = unit(add(d, mul(side, sg * 0.18)));
    needleInto(m, add(p, mul(side, sg * g)), awn, len * 0.14 * (0.8 + 0.3 * rnd()), Math.max(0.3, len * 0.0016), 0.7, 0.95);
  }
};

/** Oats (אוונה): a straw stalk, a loose nodding panicle — whorls of hairlike branches, a hanging spikelet
 *  at each end. */
const oatsSprig: SprigBuilder = (m, o0, dir, up, len, rnd) => {
  const stalk = arc(o0, dir, up, len * 0.66, 0.1, 0.2, 10);
  strawInto(m, stalk, Math.max(0.8, len * 0.004));
  const end = along(stalk, 1);
  const H = len * 0.3;
  const axis = arc(end.p, end.d, up, H, 0, 0.5, 8);
  tubeInto(m, axis, len * 0.0025, len * 0.0015, 0.6, 3);
  for (let w = 0; w < 4; w++) {
    const t = 0.05 + 0.27 * w;
    const { p, d } = along(axis, t);
    const [u, v] = across(d, up);
    const k = 3 - (w > 2 ? 1 : 0);
    for (let i = 0; i < k; i++) {
      const az = (i / k) * Math.PI * 2 + w * 1.1;
      const out = unit(add(mul(d, 0.6), add(mul(u, Math.cos(az)), mul(v, Math.sin(az)))));
      const L = H * (0.45 - 0.08 * w) * (0.8 + 0.4 * rnd());
      const br = arc(p, out, up, L, 0.1, 0.6, 4);
      tubeInto(m, br, len * 0.0015, len * 0.001, 0.6, 3);
      const tip = along(br, 1).p;
      const hang = unit(add(mul(up, -1), mul(out, 0.25)));
      for (const sg of [1, -1]) {
        const [, sd] = across(hang, X);
        leafInto(m, tip, unit(add(hang, mul(sd, sg * 0.25))), out, len * 0.06, len * 0.018, { shape: "lance", fold: 0.6, droop: -0.1, dark: 0.7, light: 1, rows: 3 });
      }
    }
  }
};

/** A dried grass (גראס), as בוקי's bunches show it: a fine straw stalk to a slender dense spike. */
const grassSprig: SprigBuilder = (m, o0, dir, up, len, rnd) => {
  const stalk = arc(o0, dir, up, len * 0.97, 0.06, 0.12, 14);
  strawInto(m, stalk, Math.max(0.6, len * 0.0035));
  const spike = resample(stalk.slice(Math.round(0.8 * 14)), 10);
  const R = len * 0.012;
  const shape = (t: number) => Math.sin(Math.PI * Math.min(1, 0.1 + 0.9 * t)) ** 0.5;
  tubeVarInto(m, spike, (t) => R * 0.7 * shape(t), 0.75, 5);
  brushAlong(m, spike, 150, { len: (t) => R * 0.9 * shape(t) + 0.5, lean: 0.75, w: Math.max(0.4, len * 0.003), r0: (t) => R * 0.5 * shape(t), dark: 0.72, light: 1 }, rnd);
  const { p, d } = along(stalk, 0.2);
  const [, s] = across(d, up);
  strapInto(m, p, unit(add(d, mul(s, 0.5))), up, len * 0.2, len * 0.012, { fold: 0.3, droop: 0.5 });
};

/** "משיין" as בוקי's photograph shows it: a soft fountain-grass plume — a slim feathery bottlebrush
 *  nodding at the top of a fine stalk. */
const masheinSprig: SprigBuilder = (m, o0, dir, up, len, rnd) => {
  const stalk = arc(o0, dir, up, len * 0.97, 0.1, 0.4, 14);
  strawInto(m, stalk, Math.max(0.6, len * 0.0035));
  const plume = resample(stalk.slice(Math.round(0.55 * 14)), 14);
  const R = len * 0.05;
  const shape = (t: number) => Math.sin(Math.PI * Math.min(1, 0.08 + 0.92 * t)) ** 0.6;
  brushAlong(m, plume, 640, { len: (t) => R * shape(t) + 0.6, lean: 0.5, w: Math.max(0.4, len * 0.0028), r0: (t) => R * 0.15 * shape(t), dark: 0.75, light: 1 }, rnd);
};

// --- pods, twigs and wood ----------------------------------------------------------------------------

/** A dried lotus pod on its stick (לוטוס יבש על מקל): a cane stick (the accent) to an upturned cone, its
 *  flat face pitted with seed holes. */
const lotusSprig: SprigBuilder = (m, o0, dir, up, len, _rnd, a) => {
  const stick = arc(o0, dir, up, len * 0.8, 0.04, 0.04, 6);
  tubeInto(a, stick, Math.max(1.4, len * 0.012), Math.max(1.2, len * 0.01), 0.75, 5);
  const end = along(stick, 1);
  const H = len * 0.14;
  const R = len * 0.1;
  const cone = arc(end.p, end.d, up, H, 0, 0, 6);
  tubeVarInto(m, cone, (t) => R * (0.18 + 0.82 * Math.pow(t, 0.8)), 0.7, 12);
  const face = along(cone, 1).p;
  const d = end.d;
  discInto(m, face, d, R, 0.78, 14);
  const [u, v] = across(d, up);
  const holes: [number, number][] = [[0, 0], ...Array.from({ length: 7 }, (_, i) => [0.55, (i / 7) * Math.PI * 2] as [number, number])];
  for (const [rr, az] of holes) beadInto(m, add(face, add(mul(u, Math.cos(az) * rr * R), mul(v, Math.sin(az) * rr * R))), R * 0.13, 0.25, 0.5);
};

/** A cotton branch (כותנה): a dark woody branch (the accent) with its bolls burst open — four soft white
 *  lobes in a dark star of dried bracts — at the twig ends and on short spurs. */
const cottonSprig: SprigBuilder = (m, o0, dir, up, len, rnd, a) => {
  const boll = (p: V3, d: V3, R: number) => {
    const [u, v] = across(d, up);
    for (let i = 0; i < 4; i++) {
      const az = (i / 4) * Math.PI * 2 + rnd() * 0.3;
      const out = add(mul(u, Math.cos(az)), mul(v, Math.sin(az)));
      beadInto(m, add(p, add(mul(out, R * 0.55), mul(d, R * 0.65))), R * 0.62, 0.82 + 0.18 * rnd(), 0.85);
      leafInto(a, p, unit(add(out, mul(d, 0.35))), d, R * 1.1, R * 0.6, { shape: "lance", fold: 0.4, droop: -0.3, dark: 0.5, light: 0.75, rows: 3 });
    }
  };
  const main = arc(o0, dir, up, len * 0.86, 0.2, 0.3, 10);
  tubeInto(a, main, Math.max(1.5, len * 0.009), Math.max(1, len * 0.005), 0.5, 5);
  const R = len * 0.045;
  const tip = along(main, 1);
  boll(add(tip.p, mul(tip.d, R * 0.2)), tip.d, R);
  for (let k = 0; k < 5; k++) {
    const t = 0.25 + 0.14 * k;
    const { p, d } = along(main, t);
    const [face, side] = across(d, up);
    const out = unit(add(mul(d, 0.6), add(mul(side, k % 2 ? 0.8 : -0.8), mul(face, 0.3))));
    const spur = arc(p, out, up, R * 0.9, 0.2, 0, 3);
    tubeInto(a, spur, Math.max(0.8, len * 0.004), 0.6, 0.5, 4);
    const e = along(spur, 1);
    boll(e.p, e.d, R * (0.85 + 0.2 * rnd()));
  }
};

/** A grapevine cane (זמורת גפן): a gnarled twisting woody arm, forking once, knobbed spurs along it and
 *  a curled tendril at its end. */
const vineSprig: SprigBuilder = (m, o0, dir, up, len, rnd) => {
  const [, side] = across(unit(dir), up);
  const ph = rnd() * 6;
  const twist = (t: number): V3 => add(mul(side, Math.sin(t * 7 + ph) * len * 0.035), mul(up, Math.sin(t * 5 + ph * 2) * len * 0.03));
  const arm = resample(arc(o0, dir, up, len * 0.9, 0.25, 0.5, 14, twist), 28);
  const R = Math.max(2, len * 0.022);
  tubeVarInto(m, arm, (t) => R * (1 - 0.55 * t) * (1 + 0.22 * Math.max(0, Math.sin(t * 31 + ph))), 0.6, 7);
  const f = along(arm, 0.55);
  const fork = resample(arc(f.p, unit(add(f.d, mul(side, 0.7))), up, len * 0.35, 0.3, 0.4, 8, (t) => mul(up, Math.sin(t * 6) * len * 0.01)), 14);
  tubeVarInto(m, fork, (t) => R * 0.55 * (1 - 0.5 * t), 0.6, 6);
  for (let k = 0; k < 6; k++) {
    const { p, d } = along(arm, 0.15 + 0.13 * k);
    const [face, sd] = across(d, up);
    const out = unit(add(mul(face, 0.7), mul(sd, k % 2 ? 0.7 : -0.7)));
    tubeInto(m, [p, add(p, mul(out, R * (1.6 + rnd())))], R * 0.35, R * 0.25, 0.55, 4);
  }
  const end = along(arm, 1);
  const [u, v] = across(end.d, up);
  const curl: V3[] = Array.from({ length: 12 }, (_, i) => {
    const s = i / 11;
    const rr = len * 0.04 * (1 - 0.6 * s);
    return add(end.p, add(mul(end.d, len * 0.03 * s), add(mul(u, Math.cos(s * 9) * rr - rr), mul(v, Math.sin(s * 9) * rr))));
  });
  tubeInto(m, curl, Math.max(0.6, len * 0.003), 0.4, 0.55, 3);
};

/** Painted curly willow (סליקס צבוע): three slender twigs kinked and curled their whole length. */
const curlySprig: SprigBuilder = (m, o0, dir, up, len, rnd) => {
  const [u0, v0] = across(unit(dir), up);
  for (let k = 0; k < 3; k++) {
    const ph = rnd() * 6;
    const L = len * (0.98 - 0.12 * k);
    const fan = unit(add(unit(dir), add(mul(u0, (k - 1) * 0.12), mul(v0, (k - 1) * 0.1))));
    const curl = (t: number): V3 => add(mul(u0, Math.sin(t * 15 + ph) * L * 0.035), mul(v0, Math.cos(t * 12 + ph) * L * 0.03));
    tubeInto(m, arc(o0, fan, up, L, 0.06, 0.1, 22, curl), Math.max(0.8, len * 0.005), Math.max(0.4, len * 0.002), 0.65, 4);
  }
};

/** Broomcorn (תירס הודי, as בוקי's photograph shows it): a straw stalk (the accent) to a dense upright
 *  club of short branches packed with round seeds. */
const broomcornSprig: SprigBuilder = (m, o0, dir, up, len, rnd, a) => {
  const stalk = arc(o0, dir, up, len * 0.68, 0.05, 0.08, 10);
  tubeInto(a, stalk, Math.max(1.2, len * 0.008), Math.max(1, len * 0.006), 0.7, 5);
  const top = along(stalk, 1);
  const H = len * 0.3;
  const axis = arc(top.p, top.d, up, H, 0, 0.05, 6);
  const club = (t: number) => Math.sin(Math.PI * Math.min(1, 0.2 + 0.8 * t)) ** 0.6;
  tubeVarInto(m, axis, (t) => H * 0.06 * club(t), 0.55, 6);
  const N = 34;
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N;
    const { p, d } = along(axis, t * 0.85);
    const [u, v] = across(d, up);
    const az = i * GOLDEN;
    const out = unit(add(mul(d, 1.6), add(mul(u, Math.cos(az)), mul(v, Math.sin(az)))));
    const L = H * 0.3 * (1 - 0.4 * t);
    const br = arc(add(p, mul(sub(out, mul(d, 1.6)), H * 0.05 * club(t))), out, up, L, 0, 0, 2);
    tubeInto(m, br, 0.45, 0.35, 0.55, 3);
    for (let g = 0; g < 4; g++) {
      const q = along(br, 0.3 + 0.23 * g);
      grainInto(m, add(q.p, mul(u, (g % 2 ? 1 : -1) * H * 0.012)), q.d, H * 0.022 * (0.85 + 0.3 * rnd()), 0.75 + 0.25 * rnd());
    }
  }
};

/** Preserved silver-dollar eucalyptus (אקליפטוס יבש): a thin stem hanging over, round leaves in pairs on
 *  little stalks, each pair a quarter turn on the last, cupped and leathery. */
const eucaDriedSprig: SprigBuilder = (m, o0, dir, up, len, rnd) => {
  const path = arc(o0, dir, up, len * 0.95, 0.35, 1.0, 12);
  tubeInto(m, path, Math.max(1.2, len * 0.007), 0.6, 0.5, 4);
  const pairs = Math.max(4, Math.round(len / 34));
  for (let k = 0; k < pairs; k++) {
    const t = 0.1 + 0.86 * (k / Math.max(1, pairs - 1));
    const { p, d } = along(path, t);
    const [face, side] = across(d, up);
    const size = Math.min(58, len * 0.22) * (1 - 0.45 * t) * (0.9 + 0.2 * rnd());
    for (const sg of [1, -1]) {
      const axis = k % 2 ? face : side;
      const out = unit(add(mul(axis, sg * 0.9), add(mul(d, 0.35), mul(up, -0.35))));
      const foot = add(p, mul(out, size * 0.12));
      leafInto(m, foot, out, up, size, size * 0.92, { shape: "round", fold: 0.35, droop: 0.45, dark: 0.62, light: 0.98, rows: 5 });
    }
  }
};

/** A dried palm spear trimmed round (דקל יבש מעוגל): a stiff pleated fan, round at its edge. */
export const roundFanBlade: Blade = (m, base, dir, up, L) => {
  const [face0] = across(unit(dir), up);
  const nrm = unit(add(face0, mul(unit(dir), 0.2)));
  const a = unit(sub(dir, mul(nrm, dir[0] * nrm[0] + dir[1] * nrm[1] + dir[2] * nrm[2])));
  const s = unit(cross(nrm, a));
  const segs = 30;
  const span = 3.7;
  const rows = 6;
  const cols = segs * 2 + 1;
  const start = m.positions.length / 3;
  for (let i = 0; i < rows; i++) {
    const rho = 0.05 + 0.95 * (i / (rows - 1));
    for (let j = 0; j < cols; j++) {
      const u = (j / (cols - 1)) * 2 - 1;
      const th = u * (span / 2);
      // Trimmed round: the edge a circle through the tip, its centre half way out.
      const reach = L * (0.5 + 0.5 * Math.cos(th * 0.62)) / (0.5 + 0.5 * Math.cos(0));
      const ridge = j % 2 ? 1 : -1;
      const p = add(base, add(add(mul(a, Math.cos(th) * reach * rho), mul(s, Math.sin(th) * reach * rho)), mul(nrm, ridge * L * 0.03 * rho - L * 0.08 * rho * rho)));
      m.positions.push(...p);
      const sh = (0.6 + 0.3 * rho) * (ridge > 0 ? 1 : 0.8);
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
const palmDriedSprig: SprigBuilder = (m, o0, dir, up, len, rnd, a) => {
  const pet = len * 0.5;
  const path = arc(o0, dir, up, pet, 0.2, 0.1, 8);
  tubeInto(m, path, Math.max(1.2, len * 0.009), Math.max(1, len * 0.007), 0.65, 5);
  const end = along(path, 1);
  const [face] = across(end.d, up);
  roundFanBlade(m, end.p, unit(add(end.d, mul(face, 0.15))), up, len - pet, rnd, a);
};

// --- bulk --------------------------------------------------------------------------------------------

/** A box `w`×`d`×`h` on the floor round `c`, its faces a grid (a hay bale's body). */
function boxInto(m: BloomMesh, c: V3, ax: V3, w: number, d: number, h: number, shade: number): void {
  const ay = unit([-ax[1], ax[0], 0]);
  const corner = (x: number, y: number, z: number): V3 => add(c, add(add(mul(ax, x * w * 0.5), mul(ay, y * d * 0.5)), [0, 0, z * h]));
  const faces: [V3, V3, V3, number][] = [
    [corner(-1, -1, 1), corner(1, -1, 1), corner(-1, 1, 1), 1],
    [corner(-1, -1, 0), corner(1, -1, 0), corner(-1, -1, 1), 0.8],
    [corner(1, 1, 0), corner(-1, 1, 0), corner(1, 1, 1), 0.8],
    [corner(1, -1, 0), corner(1, 1, 0), corner(1, -1, 1), 0.72],
    [corner(-1, 1, 0), corner(-1, -1, 0), corner(-1, 1, 1), 0.72],
  ];
  const n = 4;
  for (const [o, pu, pv, sh] of faces) {
    const du = sub(pu, o);
    const dv = sub(pv, o);
    const start = m.positions.length / 3;
    for (let i = 0; i <= n; i++) {
      for (let j = 0; j <= n; j++) {
        m.positions.push(...add(o, add(mul(du, i / n), mul(dv, j / n))));
        const s = shade * sh * (0.92 + 0.08 * Math.sin(i * 3.1 + j * 1.7));
        m.colours.push(s, s, s);
      }
    }
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const q = start + i * (n + 1) + j;
        m.indices.push(q, q + n + 1, q + n + 2, q, q + n + 2, q + 1);
      }
    }
  }
}

/** Straws strewn over a surface: `n` thin needles at `pts()` lying mostly along `ax`. */
function strawsInto(m: BloomMesh, n: number, pts: () => V3, ax: V3, L: number, rnd: () => number): void {
  for (let i = 0; i < n; i++) {
    const d = unit(add(mul(ax, rnd() < 0.5 ? 1 : -1), [(rnd() - 0.5) * 1.2, (rnd() - 0.5) * 1.2, (rnd() - 0.5) * 0.5]));
    needleInto(m, pts(), d, L * (0.6 + 0.8 * rnd()), Math.max(0.8, L * 0.06), 0.6, 0.95);
  }
}

/** Hay (חציר): a loose handful of straws laid along the way. */
const haySprig: SprigBuilder = (m, o0, dir, up, len, rnd) => {
  const d = unit(dir);
  strawsInto(m, 90, () => add(o0, add(mul(d, len * (0.15 + 0.45 * rnd())), mul(up, len * 0.04 * rnd()))), d, len * 0.3, rnd);
};
/** A hay bale (באלה חציר): a straw block on the floor, bristling with loose straws. */
const hayStem: StemBuilder = (len, rnd) => {
  const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
  // Never past the r its part reports, nor taller than a cushion lies (a 120 mm row's 100 mm floor reached
  // 1.46× its r and 102 mm high), so a very low row is a smaller bale, as batch 3's moss tray.
  const R = Math.min(Math.max(100, len * 0.3), 160, len / 2.8);
  const [w, d, h] = [R * 2, R * 1.1, R * 0.85];
  boxInto(st.green, [0, 0, 0], X, w, d, h, 0.85);
  strawsInto(st.green, 420, () => {
    const f = rnd();
    if (f < 0.45) return [(rnd() - 0.5) * w, (rnd() - 0.5) * d, h];
    if (f < 0.75) return [(rnd() - 0.5) * w, (rnd() < 0.5 ? -0.5 : 0.5) * d, rnd() * h];
    return [(rnd() < 0.5 ? -0.5 : 0.5) * w, (rnd() - 0.5) * d, rnd() * h];
  }, X, R * 0.35, rnd);
  return st;
};

/** Preserved reindeer moss (מוס חנוט): spongy puffs, each a knot of tiny forked tips. */
function lichenInto(m: BloomMesh, c: V3, along0: V3, up: V3, L: number, W: number, n: number, rnd: () => number): void {
  const [, side] = across(unit(along0), up);
  for (let i = 0; i < n; i++) {
    const x = (rnd() - 0.5) * L;
    const y = (rnd() - 0.5) * W * Math.sqrt(Math.max(0.05, 1 - ((2 * x) / L) ** 2));
    const r = Math.min(L, W) * (0.09 + 0.05 * rnd());
    const p = add(c, add(add(mul(unit(along0), x), mul(side, y)), mul(up, r * 0.6)));
    for (let k = 0; k < 9; k++) {
      const h = 1 - 1.3 * ((k + 0.5) / 9);
      const th = Math.acos(Math.max(-1, h));
      const az = k * GOLDEN + rnd();
      const out: V3 = add(mul(up, Math.cos(th)), add(mul(unit(along0), Math.sin(th) * Math.cos(az)), mul(side, Math.sin(th) * Math.sin(az))));
      grainInto(m, add(p, mul(out, r * 0.6)), out, r * 0.45, 0.6 + 0.4 * rnd());
    }
  }
}
const lichenSprig: SprigBuilder = (m, o0, dir, up, len, rnd) => lichenInto(m, add(o0, mul(unit(dir), len * 0.5)), dir, up, len * 0.9, len * 0.45, 24, rnd);
const lichenStem: StemBuilder = (len, rnd) => {
  const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
  // As batch 3's moss tray: never past the r its part reports (a 120 mm row's 110 mm floor reached 1.23×).
  const R = Math.min(Math.max(110, len * 0.3), 160, len / 2.2);
  lichenInto(st.green, [0, 0, 0], X, Z, R * 2, R * 2, 60, rnd);
  return st;
};

/** A pine cone (אצטרובל) lying along `dir` from `o`: woody scales spiralling round it, widest past its
 *  middle, their tips turned out and back. */
function coneInto(m: BloomMesh, o: V3, dir: V3, up: V3, L: number, rnd: () => number): void {
  const axis = arc(o, dir, up, L, 0, 0, 6);
  const R = L * 0.36;
  const prof = (t: number) => Math.sin(Math.PI * Math.min(1, 0.12 + 0.88 * t)) ** 0.75 * (0.6 + 0.4 * t);
  tubeVarInto(m, axis, (t) => R * 0.5 * prof(t), 0.45, 6);
  const N = 64;
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N;
    const { p, d } = along(axis, t);
    const [u, v] = across(d, up);
    const az = i * GOLDEN;
    const out = add(mul(u, Math.cos(az)), mul(v, Math.sin(az)));
    const size = R * (0.35 + 0.45 * prof(t)) * (0.9 + 0.2 * rnd());
    leafInto(m, add(p, mul(out, R * 0.3 * prof(t))), unit(add(out, mul(d, 0.45))), d, size, size * 0.9, { shape: "round", fold: 0.25, droop: -0.35, dark: 0.55, light: 0.95, rows: 3 });
  }
}
const pineconeSprig: SprigBuilder = (m, o0, dir, up, len, rnd) => coneInto(m, add(o0, mul(up, len * 0.12)), dir, up, len * 0.5, rnd);
/** A scatter of cones (תפזורת): three lying together on the floor. */
const pineconeStem: StemBuilder = (len, rnd) => {
  const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
  // A low row is smaller cones: the 80 mm floor lay 51 mm high on a 120 mm row, past a cushion's 0.4×.
  const L = Math.min(Math.max(80, len * 0.2), 110, len / 1.75);
  for (let k = 0; k < 3; k++) {
    const az = k * 2.2 + 0.4;
    const at: V3 = [Math.cos(az) * L * 0.45, Math.sin(az) * L * 0.45, L * 0.32];
    coneInto(st.green, at, unit([Math.cos(az + 1.6), Math.sin(az + 1.6), 0.05]), Z, L * (1 - 0.1 * k), rnd);
  }
  return st;
};

// --- the registries ----------------------------------------------------------------------------------

export const HEADS_4: Readonly<Record<string, HeadBuilder>> = {
  lavender: lavenderHead(false),
  "lavender-dried": lavenderHead(true),
  "bells-of-ireland-dried": HEADS_2["bells-of-ireland"],
  "limonium-dried": HEADS_2.limonium,
  achillea: achilleaHead,
  "wild-carrot": wildCarrotHead,
  gomphrena: gomphrenaHead,
  craspedia: craspediaHead,
  "ball-flower": ballFlowerHead,
  "cyperus-ball": cyperusHead,
  mustard: mustardHead,
  artichoke: artichokeHead,
};

export const SPRIGS_4: Readonly<Record<string, SprigBuilder>> = {
  "pampas-dried": SPRIGS_2.pampas,
  lagurus: lagurusSprig,
  typha: pussyWillowSprig,
  wheat: wheatSprig,
  oats: oatsSprig,
  "grass-dried": grassSprig,
  "setaria-dried": SPRIGS_3.setaria,
  mashein: masheinSprig,
  lotus: lotusSprig,
  cotton: cottonSprig,
  vine: vineSprig,
  "salix-dried": curlySprig,
  corn: broomcornSprig,
  "eucalyptus-dried": eucaDriedSprig,
  muzehevet: SPRIGS_3.grevillea,
  "asparagus-dried": SPRIGS_3["asparagus-virgatus"],
  "palm-dried": palmDriedSprig,
  hay: haySprig,
  "moss-dried": lichenSprig,
  pinecones: pineconeSprig,
};

export const ACCENTS_4: Readonly<Record<string, string>> = {
  artichoke: "#7d4a8c",
  typha: "#d9d6cf",
  lotus: "#c8ab78",
  cotton: "#4a3022",
  corn: "#cdb47a",
  muzehevet: "#c2a14e",
};

export const STEMS_4: Readonly<Record<string, StemBuilder>> = {
  lavender: lavenderStem(false),
  "lavender-dried": lavenderStem(true),
  "bells-of-ireland-dried": STEMS_2["bells-of-ireland"],
  "limonium-dried": STEMS_2.limonium,
  achillea: stalkHead(achilleaHead, { r: 48, stemR: 2.6, leaves: 3, leafLen: 70 }),
  "wild-carrot": stalkHead(wildCarrotHead, { r: 45, stemR: 2.4 }),
  gomphrena: spray(gomphrenaHead, { r: 13, heads: 3, buds: 0, leaf: (g, path, _len, rnd) => {
    for (let k = 0; k < 2; k++) {
      const { p, d } = along(path, 0.45 + 0.25 * k);
      for (const sg of [1, -1]) leafInto(g, p, unit(add(mul(d, 0.8), [sg * (k % 2 ? 0 : 1), sg * (k % 2 ? 1 : 0), 0])), Z, 40 * (0.9 + 0.2 * rnd()), 9, { shape: "lance", fold: 0.3, droop: 0.4, dark: 0.5, light: 0.8, rows: 4 });
    }
  }, budLen: 10, slim: 0.4, fork: 0.7, calyx: 0, stemR: 1.8 }),
  craspedia: stalkHead(craspediaHead, { r: 15, stemR: 2 }),
  "ball-flower": stalkHead(ballFlowerHead, { r: 24, stemR: 2.2 }),
  "cyperus-ball": cyperusStem,
  mustard: mustardStem,
  artichoke: singleHead(artichokeHead, { r: 55, nod: 0.05, stemR: 6, leaves: "none" }),
  "pampas-dried": STEMS_2.pampas,
  lagurus: reedBundle(lagurusSprig, 3),
  typha: reedBundle(pussyWillowSprig, 3),
  wheat: reedBundle(wheatSprig, 3),
  oats: reedBundle(oatsSprig, 2),
  "grass-dried": reedBundle(grassSprig, 3),
  "setaria-dried": STEMS_3.setaria,
  mashein: reedBundle(masheinSprig, 3),
  lotus: upright(lotusSprig, { lean: 0.02 }),
  cotton: upright(cottonSprig, { sides: 1, side: 0.6 }),
  vine: upright(vineSprig, { lean: 0.05 }),
  "salix-dried": upright(curlySprig, { lean: 0.02 }),
  corn: upright(broomcornSprig, { lean: 0.02 }),
  "eucalyptus-dried": upright(eucaDriedSprig, { sides: 2, side: 0.7 }),
  muzehevet: STEMS_3.grevillea,
  "asparagus-dried": STEMS_3["asparagus-virgatus"],
  "palm-dried": leafStem(roundFanBlade, { pet: 0.62, r: 0.006, lean: 0.1 }),
  hay: hayStem,
  "moss-dried": lichenStem,
  pinecones: pineconeStem,
};

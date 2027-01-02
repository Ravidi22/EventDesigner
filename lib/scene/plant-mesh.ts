// The flower library's plant models (spec 2026-12-15-flower-library §1, steps 2 and 5): each modelled
// plant as it grows — its head, a sprig of a green, and the whole cut stem — built of petals, leaves and
// tubes into ONE vertex-shaded mesh per material (the heads in the flower's colour, the green parts
// in the green's, and an ACCENT in the plant's own colour — a lily's anthers, a sunflower's disc, a
// pomegranate's fruit: PLANT_ACCENT). Pure numbers in the plan frame (mm, z up), the same every time for the same seed;
// components/scene/scene-geometry.ts draws them as a "bloom" Part (`form` plant-head / plant-sprig /
// plant-stem / plant-stem-green / plant-stem-accent, plant-head-accent / plant-sprig-accent, `plant` its
// library id). Batch 1 is here; batch 2 is ./plant-mesh-2.ts, batch 3 (the greenery) ./plant-mesh-3.ts, batch 4
// (the dried and preserved) ./plant-mesh-4.ts; the kit they are built with, ./plant-kit.ts.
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
import { type BloomMesh, emptyMesh, normalise, petalInto, ring, rng, wrapPetalInto } from "./petals";
import {
  beadInto,
  add,
  along,
  arc,
  across,
  ballInto,
  budAt,
  cross,
  GOLDEN,
  type HeadBuilder,
  headAt,
  headMeshOf,
  leafInto,
  mul,
  P,
  placeInto,
  pompom,
  singleHead,
  spray,
  type SprigBuilder,
  type StemBuilder,
  type StemMesh,
  sub,
  tubeInto,
  unit,
  type V3,
  Z,
} from "./plant-kit";
import { ACCENTS_2, HEADS_2, SPRIGS_2, STEMS_2 } from "./plant-mesh-2";
import { ACCENTS_3, HEADS_3, schinusHanging, SPRIGS_3, STEMS_3 } from "./plant-mesh-3";
import { ACCENTS_4, HEADS_4, SPRIGS_4, STEMS_4 } from "./plant-mesh-4";

export type { StemMesh } from "./plant-kit";

// --- the heads (about the origin, opening up +z; normalised by the caller) ---------------------------

/** One of a rose's petals: a sheet round the axis, given row by row from its foot to its edge (`r` out, `z` up,
 *  `s` its shade), `half` wide either way of `az`. */
interface RosePetal {
  az: number;
  half: number;
  rows: readonly { r: number; z: number; s: number; deep: number }[];
  cols: number;
  /** One side lies over the next petal, the other under the last. */
  tuck: number;
  /** How far its edge drops at the sides, and how far it draws in there: a broad petal comes to a point. */
  fall: number;
  point: number;
  wave: number;
}

function rosePetalInto(m: BloomMesh, p: RosePetal): void {
  const start = m.positions.length / 3;
  const last = p.rows.length - 1;
  p.rows.forEach((row, k) => {
    const v = k / last;
    for (let j = 0; j < p.cols; j++) {
      const u = (2 * j) / (p.cols - 1) - 1;
      const e = Math.abs(u);
      const th = p.az + u * p.half * (0.8 + 0.2 * Math.sin(Math.PI * Math.min(1, 0.25 + v * 0.6)));
      const r = Math.max(0, row.r + p.tuck * u - p.point * e * e * v * v);
      const z = row.z - (p.point ? p.fall * e * e * v * v : p.fall * Math.pow(e, 4)) + p.wave * v * v * Math.sin(5 * u + p.az * 3);
      m.positions.push(r * Math.cos(th), r * Math.sin(th), z);
      // Deep in the heart its own colour is stronger and warmer, never grey.
      const s = row.s * (1 - 0.06 * e);
      m.colours.push(Math.pow(s, 0.6), s * (1 - 0.27 * row.deep), s * (1 - 0.2 * row.deep));
    }
  });
  for (let k = 0; k < last; k++)
    for (let j = 0; j + 1 < p.cols; j++) {
      const a = start + k * p.cols + j;
      m.indices.push(a, a + 1, a + p.cols + 1, a, a + p.cols + 1, a + p.cols);
    }
}

/** A rose as it stands in an arrangement, open: a SHUT heart, its petals wound close in a dome that fills the
 *  middle (a hollow there reads as a cup, 2027-01-02); round it petals whose edges roll over; and last the broad
 *  ones lying back, each folded to a point. `open` lets those down (0 a bud). */
function roseSpiral(m: BloomMesh, rnd: () => number, open: number): void {
  const turn = rnd() * 6;
  let az = turn;
  // What is seen between the heart's petals: more rose, a little below their edges.
  const dome: number[][] = [];
  const [ROUND, UP] = [8, 3];
  const from = m.positions.length / 3;
  for (let k = 0; k <= UP; k++)
    for (let j = 0; j < ROUND; j++) {
      const r = 0.56 * (k / UP);
      dome.push([r * Math.cos((j * 2 * Math.PI) / ROUND), r * Math.sin((j * 2 * Math.PI) / ROUND), heartTop(r) - 0.13 - 0.3 * Math.pow(k / UP, 4)]);
    }
  for (const q of dome) {
    m.positions.push(...q);
    m.colours.push(0.9, 0.62, 0.66);
  }
  for (let k = 0; k < UP; k++)
    for (let j = 0; j < ROUND; j++) {
      const a = from + k * ROUND + j;
      const b = from + k * ROUND + ((j + 1) % ROUND);
      m.indices.push(a, a + ROUND, b + ROUND, a, b + ROUND, b);
    }
  const HEART = 7;
  for (let i = 0; i < HEART; i++) {
    const s = i / (HEART - 1);
    const r = 0.085 + 0.255 * s;
    const j = rnd() - 0.5;
    const top = heartTop(r) + 0.06 * j;
    const deep = 1 - 0.55 * s;
    const roll = 0.012 + 0.055 * s + 0.02 * j;
    rosePetalInto(m, {
      az,
      half: 1.9 - 0.65 * s + 0.2 * j,
      rows: [
        { r: r + 0.045, z: top - 0.2, s: 0.62, deep },
        { r: r + 0.03, z: top - 0.07, s: 0.78 + 0.06 * s, deep },
        { r, z: top, s: 0.94, deep: deep * 0.8 },
        { r: r + roll, z: top - 0.01 - 0.25 * roll, s: 1, deep: deep * 0.6 },
      ],
      cols: 6,
      tuck: 0.02 + 0.02 * s,
      fall: 0.16 + 0.1 * s,
      point: 0,
      wave: 0.014,
    });
    az += GOLDEN + 0.25 * j;
  }
  const MID = 7;
  for (let i = 0; i < MID; i++) {
    const s = i / (MID - 1);
    const j = rnd() - 0.5;
    const r = 0.37 + 0.17 * s + 0.03 * j;
    const top = heartTop(r) - 0.01 + 0.07 * j - 0.1 * s;
    const roll = 0.1 + (0.13 * s + 0.05 * j) * open;
    rosePetalInto(m, {
      az,
      half: 1.3 - 0.2 * s + 0.2 * j,
      rows: [
        { r: r + 0.02, z: top - 0.34, s: 0.7, deep: 0.5 },
        { r: r, z: top - 0.05, s: 0.84, deep: 0.4 },
        { r: r + roll * 0.4, z: top, s: 0.98, deep: 0.2 },
        { r: r + roll, z: top - roll * 0.55, s: 1, deep: 0.08 },
      ],
      cols: 6,
      tuck: 0.05,
      fall: 0.2 + 0.1 * s,
      point: 0.14 + 0.16 * s,
      wave: 0.025,
    });
    az += GOLDEN + 0.3 * j;
  }
  const OUT = 6;
  for (let i = 0; i < OUT; i++) {
    const s = i / (OUT - 1);
    const j = rnd() - 0.5;
    const r = 0.56 + 0.06 * s;
    const top = 0.24 - 0.34 * s * open + 0.1 * j;
    const reach = 0.26 + 0.12 * open + 0.1 * j;
    rosePetalInto(m, {
      az,
      half: 1.02 + 0.1 * j,
      rows: [
        { r: 0.2, z: -0.58, s: 0.66, deep: 0.1 },
        { r: r, z: top - 0.14, s: 0.72, deep: 0.3 },
        { r: r + reach * 0.35, z: top + 0.02, s: 0.88, deep: 0.2 },
        { r: r + reach * 0.8, z: top - 0.04, s: 1, deep: 0 },
        { r: r + reach * 1.04, z: top - 0.19 - 0.1 * open, s: 1, deep: 0 },
      ],
      cols: 7,
      tuck: 0.05,
      fall: 0.3,
      point: 0.42,
      wave: 0.045,
    });
    az += GOLDEN + 0.3 * j;
  }
}

/** The height of a rose's heart at `r` from its axis: a low dome. */
const heartTop = (r: number): number => 0.6 - 0.75 * r * r;

/** A hybrid tea rose (ורד, "אוולנש"), open as it stands in an arrangement: a high spiralled centre, the
 *  outer petals broad and rolled back to a point at their tips. */
function hybridTea(m: BloomMesh, rnd: () => number): void {
  roseSpiral(m, rnd, 0.25 + rnd());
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

/** A peony (פיאוני) at its full: a round, heavy head of broad ruffled petals wrapped one in another — the
 *  rose's spiral, fuller, rounder and frilled at every lip. (Flat petals round a ball read as a folded
 *  paper star.) */
function peony(m: BloomMesh, rnd: () => number): void {
  const turn = rnd() * 6;
  const n = 30;
  for (let i = 0; i < n; i++) {
    const s = i / (n - 1);
    const j = rnd() - 0.5;
    const top = 0.5 - 0.42 * Math.pow(s, 1.9) + 0.07 * j;
    const z0 = -0.4 - 0.08 * s;
    wrapPetalInto(m, {
      az: turn + i * GOLDEN + j * 0.3,
      half: 1.15 - 0.45 * s,
      foot: 0.12 * s,
      rad: 0.06 + 0.66 * Math.pow(s, 0.8),
      z0,
      h: top - z0,
      roll: 0.02 + 0.12 * s * s,
      corner: 0.1 * s,
      belly: 0.5,
      tuck: 0.03,
      dark: 0.6 + 0.1 * s,
      light: 0.94 + 0.06 * s,
      ripple: 0.05 + 0.02 * s,
      ripples: 7,
      ripplePhase: i * 1.3,
      rows: 5,
      cols: 7,
    });
  }
}

/** A double lisianthus (ליזיאנטוס): a loose cup of broad thin petals, frilled at the lip. */
function lisianthus(m: BloomMesh, rnd: () => number): void {
  const turn = rnd() * 6;
  const n = 15;
  for (let i = 0; i < n; i++) {
    const s = i / (n - 1);
    const j = rnd() - 0.5;
    const top = 0.42 - 0.24 * Math.pow(s, 1.6) + 0.05 * j;
    const z0 = -0.42 - 0.05 * s;
    wrapPetalInto(m, {
      az: turn + i * GOLDEN + j * 0.2,
      half: 0.95 - 0.2 * s,
      foot: 0.06 * s,
      rad: 0.07 + 0.66 * s,
      z0,
      h: top - z0,
      roll: 0.05 + 0.22 * s,
      corner: 0.08 * s,
      belly: 0.7,
      tuck: 0.03,
      dark: 0.46 + 0.12 * s,
      light: 0.92 + 0.08 * s,
      ripple: 0.05 + 0.03 * s,
      ripples: 9,
      ripplePhase: i * 0.25,
      rows: 5,
      cols: 9,
    });
  }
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

/** Small spots over the last petal laid (`rows` by `cols` of it), most and largest toward the heart, just off its face. */
function spotsInto(m: BloomMesh, rows: number, cols: number, n: number, rnd: () => number): void {
  const start = m.positions.length / 3 - rows * cols;
  const at = (k: number, j: number): V3 => {
    const i = (start + k * cols + j) * 3;
    return [m.positions[i], m.positions[i + 1], m.positions[i + 2]];
  };
  for (let n0 = 0; n0 < n; n0++) {
    const v = 0.1 + 0.82 * rnd() ** 1.25;
    const [kf, jf] = [v * (rows - 1), (0.1 + 0.8 * rnd()) * (cols - 1)];
    const [k, j] = [Math.min(rows - 2, Math.floor(kf)), Math.min(cols - 2, Math.floor(jf))];
    const [s, t] = [kf - k, jf - j];
    const c = add(add(mul(at(k, j), (1 - s) * (1 - t)), mul(at(k, j + 1), (1 - s) * t)), add(mul(at(k + 1, j), s * (1 - t)), mul(at(k + 1, j + 1), s * t)));
    const r = (0.026 - 0.012 * v) * (0.7 + 0.6 * rnd());
    const [a, b] = across(unit(cross(sub(at(k + 1, j), at(k, j)), sub(at(k, j + 1), at(k, j)))), [0, 1, 0]);
    const from = m.positions.length / 3;
    const spin = rnd() * 6;
    for (let q = 0; q < 5; q++) {
      const th = spin + (q * 2 * Math.PI) / 5;
      m.positions.push(...add(add(c, [0, 0, 0.008]), add(mul(a, r * Math.cos(th)), mul(b, r * 1.25 * Math.sin(th)))));
      m.colours.push(0.42, 0.1, 0.3);
    }
    m.indices.push(from, from + 1, from + 2, from, from + 2, from + 3, from, from + 3, from + 4);
  }
}

/** A phalaenopsis (סחלב פלנופסיס): a sepal up, two down and out, two broad round petals across and over them, and the
 *  lip standing out of its heart: a tongue with two horns, a lobe up either side, the white column over it. Its top is
 *  +y. `spotted`: the coloured ones, whose lower sepals are pale with dark spots and whose petals carry a few. */
function phalaenopsis(m: BloomMesh, rnd: () => number, spotted: boolean): void {
  const up = Math.PI / 2;
  /** What was laid since `from`, tinted. */
  const tint = (from: number, by: V3) => {
    for (let i = from; i < m.colours.length; i++) m.colours[i] *= by[i % 3];
  };
  // Its petals are veined from the heart.
  const veined = (from: number) => {
    for (let i = from; i < m.positions.length; i += 3) {
      const [x, y] = [m.positions[i], m.positions[i + 1]];
      const near = Math.max(0, 1 - Math.hypot(x, y) / 0.55);
      const vein = 1 - (0.1 + 0.26 * near) * (0.5 + 0.5 * Math.cos(Math.atan2(y, x) * 22));
      m.colours[i] *= 0.5 + 0.5 * vein;
      m.colours[i + 1] *= vein;
      m.colours[i + 2] *= 0.35 + 0.65 * vein;
    }
  };
  let from = m.colours.length;
  petalInto(m, { az: up, ...P({ base: 0.05, len: 0.62, wid: 0.26, open: 1.4, curl: -0.25, cup: 0.3, point: 0.2, dark: 0.82, light: 1 }) });
  veined(from);
  if (spotted) tint(from, [0.92, 0.72, 0.95]);
  for (const s of [1, -1]) {
    from = m.colours.length;
    petalInto(m, { az: up + s * 2.5, ...P({ base: 0.05, len: 0.62, wid: 0.27, open: 1.3, curl: 0.3, cup: 0.3, point: 0.2, rows: 5, cols: 5, dark: spotted ? 1 : 0.8, light: 1 }) });
    if (spotted) {
      // Paler than the petals, and spotted.
      spotsInto(m, 5, 5, 26, rnd);
    } else veined(from);
  }
  for (const s of [1, -1]) {
    from = m.colours.length;
    petalInto(m, { az: (s > 0 ? 0 : Math.PI) + s * 0.2, ...P({ base: 0.05, z0: 0.02, len: 0.62, wid: 0.5, open: 1.28, curl: 0.35, cup: 0.12, wave: 0.05, waves: 2, rows: 5, cols: 7, dark: 0.84, light: 1 }) });
    veined(from);
    // The flower's own colour (./flowers.ts SOFTENED) is its palest part's: these are deeper.
    if (spotted) {
      tint(from, [0.92, 0.72, 0.95]);
      spotsInto(m, 5, 7, 9, rnd);
    }
  }
  const lip = m.colours.length;
  petalInto(m, { az: -up, ...P({ base: 0.02, z0: 0.05, len: 0.44, wid: 0.15, open: 0.5, curl: 1.7, cup: 0.9, point: 0.5, rows: 6, cols: 5, dark: 0.7, light: 0.9 }) });
  for (const s of [1, -1]) {
    petalInto(m, { az: -up + s * 1.15, ...P({ base: 0.03, z0: 0.05, len: 0.27, wid: 0.13, open: 0.55, curl: -0.75, cup: -0.7, rows: 4, cols: 3, dark: 0.65, light: 0.95 }) });
    // A horn at the tongue's end, curling back.
    tubeInto(m, arc([s * 0.03, -0.3, 0.19], unit([s * 0.5, -0.7, -0.2]), [0, 0, 1], 0.15, 0, 0.9, 3), 0.012, 0.004, 0.8, 3);
  }
  tint(lip, [0.78, 0.34, 0.5]);
  // The column, pale, standing over the lip, and the yellow at the lip's throat.
  from = m.colours.length;
  petalInto(m, { az: up, ...P({ base: 0, z0: 0.05, len: 0.17, wid: 0.065, open: 0.35, cup: 1.1, rows: 3, cols: 3, dark: 0.95, light: 1 }) });
  from = m.colours.length;
  ballInto(m, [0, -0.05, 0.1], 0.035, 0.03, 1);
  tint(from, [1, 0.95, 0.3]);
}

/** A hydrangea's mophead (הורטנזיה): sixty-odd four-sepalled florets over a dome, a dark heart showing
 *  between them. Radius 0.5 about the origin. */
function hydrangea(m: BloomMesh, rnd: () => number): void {
  ballInto(m, [0, 0, -0.02], 0.38, 0.4, 0.85);
  const N = 84;
  // No mophead is a ball: broad swells of its own, and sepals of several sizes that lie every which way.
  const [p1, p2] = [rnd() * 6, rnd() * 6];
  const capCos = Math.cos((108 * Math.PI) / 180);
  for (let i = 0; i < N; i++) {
    const h = 1 - (1 - capCos) * ((i + 0.5) / N);
    const th = Math.acos(h);
    const ph = i * GOLDEN;
    const n: V3 = [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th) * 0.9];
    const swell = 1 + Math.sin(th) * (0.1 * Math.sin(2 * ph + p1) + 0.08 * Math.sin(3 * ph + p2 + 2 * th));
    const at = mul(unit(n), (0.4 + 0.12 * rnd()) * swell);
    const f = emptyMesh();
    const len = 0.1 + 0.05 * rnd();
    ring(f, 4, rnd() * Math.PI, rnd, { base: 0.01, z0: 0, len, wid: len * 0.86, open: 0.95 + 0.3 * rnd(), curl: 0.45, cup: 0.5, twist: 0.1, rows: 3, dark: 0.5, light: 1, cols: 3 });
    // Each in a light of its own: the relief is what tells a mophead from a ball.
    const light = 0.8 + 0.2 * rnd();
    // …and where it is ageing, of the green a sepal goes: in patches over the head, never every other one.
    const old = Math.max(0, Math.sin(2 * ph + p2 + 3 * th)) * (0.55 + 0.45 * rnd());
    // Others are fresher, and deeper in their own colour.
    const fresh = Math.max(0, -Math.sin(2 * ph + p2 + 3 * th)) * rnd();
    const tint = [1 - 0.16 * old - 0.06 * fresh, 1 - 0.2 * fresh, 1 - 0.36 * old];
    f.colours = f.colours.map((c, k) => c * light * tint[k % 3]);
    placeInto(m, f, at, unit(add(n, [(rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.3])), rnd() * 6);
  }
}

/** Hypericum (היפריקום): a loose bunch of berries, each on its own short stalk. */
const BERRIES = 26;
function hypericum(m: BloomMesh, rnd: () => number): void {
  for (let i = 0; i < BERRIES; i++) {
    const h = 1 - (1.3 * (i + 0.5)) / BERRIES;
    const th = Math.acos(h);
    const ph = i * GOLDEN + 0.3 * rnd();
    const d: V3 = [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)];
    const at = mul(d, 0.3 + 0.2 * rnd());
    tubeInto(m, [[0, 0, -0.3], mul(d, 0.16), at], 0.012, 0.01, 0.4, 3);
    beadInto(m, at, 0.062 + 0.018 * rnd(), 0.8 + 0.2 * rnd(), 1.25);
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

/** A coloured phalaenopsis among the heads: not a plant of the library, only how its one is drawn. */
export const SPOTTED = "phalaenopsis-spotted";
/** Batch 1's heads. */
const HEADS_1: Readonly<Record<string, HeadBuilder>> = {
  rose: hybridTea,
  "spray-rose": sprayRose,
  "english-rose": gardenRose,
  peony,
  lisianthus,
  calla: (m) => callaSpathe(m),
  phalaenopsis: (m, rnd) => phalaenopsis(m, rnd, false),
  [SPOTTED]: (m, rnd) => phalaenopsis(m, rnd, true),
  hydrangea,
  hypericum,
  gypsophila: (m, rnd) => gypsCloud(m, rnd),
};

/** Each modelled plant's head. */
const HEADS: Readonly<Record<string, HeadBuilder>> = { ...HEADS_1, ...HEADS_2, ...HEADS_3, ...HEADS_4 };

/** The plants whose head is modelled (batches 1 and 2's flowers, batch 3's seed cloud, batch 4's dried flowers). */
export const HEADED_PLANTS: ReadonlySet<string> = new Set(Object.keys(HEADS).filter((id) => id !== SPOTTED));

/** A modelled plant's head, its widest ring `r`, centred on the middle of its height, opening up +z;
 *  null for a plant not modelled yet (it draws as its kind, as before). */
export function plantHeadMesh(plant: string, r: number, seed: number): BloomMesh | null {
  const build = HEADS[plant];
  return build ? headMeshOf(build, r, seed).m : null;
}

/** The part of a modelled head in its plant's own colour (PLANT_ACCENT), in the same frame as its
 *  plantHeadMesh; null when it has none. */
export function plantHeadAccentMesh(plant: string, r: number, seed: number): BloomMesh | null {
  const build = HEADS[plant];
  if (!build) return null;
  const { a } = headMeshOf(build, r, seed);
  return a.positions.length ? a : null;
}

/** The colour a plant's accent is drawn in, whatever the arrangement's shade: a calla's spadix, a
 *  lily's anthers, a sunflower's disc, a twig's fruit. A plant absent here has no accent. */
export const PLANT_ACCENT: Readonly<Record<string, string>> = { calla: "#e2c14a", ...ACCENTS_2, ...ACCENTS_3, ...ACCENTS_4 };

/** A calla's spadix — the yellow finger in its funnel — in the frame of its head of radius `r`
 *  (plantHeadMesh): from `from` up `h`, `rad` thick, leaning `leanDeg` toward the opening. */
export function callaSpadix(r: number): { from: number; h: number; rad: number } {
  const m = emptyMesh();
  callaSpathe(m);
  const { k, mid } = normalise(m, r);
  return { from: (0.1 - mid) * k, h: 0.55 * k, rad: 0.045 * k };
}

// --- the greens' sprigs (from the origin along +x) ----------------------------------------------------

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
  ...SPRIGS_2,
  ...SPRIGS_3,
  ...SPRIGS_4,
};

/** The greens whose sprig is modelled: batch 1's, batch 2's twigs and plume, batch 3's greenery, batch 4's
 *  dried grasses, pods, twigs and bulk. */
export const SPRIG_PLANTS: ReadonlySet<string> = new Set(Object.keys(SPRIGS));

/** A modelled green's sprig from the origin along +x, rising and arching over, `len` long; null for a
 *  green not modelled yet. */
export function plantSprigMesh(plant: string, len: number, seed: number): BloomMesh | null {
  const build = SPRIGS[plant];
  if (!build) return null;
  const m = emptyMesh();
  build(m, [0, 0, 0], [1, 0, 0], Z, len, rng(seed), emptyMesh());
  return m;
}

/** A modelled sprig's accent (a twig's berries or fruit), in its sprig's frame; null when none. */
export function plantSprigAccentMesh(plant: string, len: number, seed: number): BloomMesh | null {
  const build = SPRIGS[plant];
  if (!build) return null;
  const a = emptyMesh();
  build(emptyMesh(), [0, 0, 0], [1, 0, 0], Z, len, rng(seed), a);
  return a.positions.length ? a : null;
}

// --- the whole stem (standing up +z from the origin) ----------------------------------------------------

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
  const st: StemMesh = { heads: emptyMesh(), green: emptyMesh() };
  const { heads, green } = st;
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
    headAt(st, HEADS_1.phalaenopsis, add(stalkEnd, mul(face, 4)), face, r, seed + i, Math.PI + (i % 2 ? 0.15 : -0.15));
  }
  for (let k = 0; k < 3; k++) {
    const { p, d } = along(arch, 0.86 + 0.045 * k);
    budAt(heads, p, unit(add(d, [0, 0.5, 0])), 24 - 5 * k, rnd, 0.42);
  }
  return st;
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
  const at = add(end.p, mul(look, r * 0.45));
  placeInto(heads, headMeshOf(HEADS_1.calla, r, seed).m, at, look);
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
      sprig(green, top, unit([0.7, 0, 1]), Z, len * 0.5, rnd, emptyMesh());
      sprig(green, along(stalk, 0.75).p, unit([-0.8, 0.2, 0.7]), Z, len * 0.32, rnd, emptyMesh());
      return { heads: emptyMesh(), green };
    }
    sprig(green, [0, 0, 0], Z, [1, 0, 0], len, rnd, emptyMesh());
    for (let k = 0; k < sides; k++) {
      const t = 0.35 + 0.4 * (k / Math.max(1, sides));
      const az = k * GOLDEN + 0.5;
      const base: V3 = [0, 0, len * t];
      sprig(green, base, unit([Math.cos(az), Math.sin(az), 1.3]), Z, len * (0.55 - 0.15 * (k / Math.max(1, sides))), rnd, emptyMesh());
    }
    return { heads: emptyMesh(), green };
  };

const STEMS: Readonly<Record<string, StemBuilder>> = {
  rose: singleHead(HEADS_1.rose, { r: 48, nod: 0.18, stemR: 3.4, leaves: "rose", calyx: 22 }),
  "english-rose": singleHead(HEADS_1["english-rose"], { r: 45, nod: 0.4, stemR: 3.2, leaves: "rose", calyx: 20 }),
  peony: singleHead(HEADS_1.peony, { r: 68, nod: 0.2, stemR: 4.5, leaves: "peony" }),
  hypericum: singleHead(HEADS_1.hypericum, { r: 30, nod: 0.05, stemR: 2.5, leaves: "rose" }),
  hydrangea: singleHead(HEADS_1.hydrangea, { r: 92, nod: 0.12, stemR: 6, leaves: "hydrangea" }),
  "spray-rose": spray(HEADS_1["spray-rose"], { r: 22, heads: 6, buds: 2, leaf: "rose", budLen: 22, slim: 0.35 }),
  lisianthus: spray(HEADS_1.lisianthus, { r: 37, heads: 3, buds: 3, leaf: "pairs", budLen: 34, slim: 0.26, greenBuds: true }),
  gypsophila: gypsStem,
  phalaenopsis: orchidStem,
  calla: callaStem,
  eucalyptus: greenStem("eucalyptus", 3),
  ruscus: greenStem("ruscus", 0),
  plumosus: greenStem("plumosus", 0),
  ...STEMS_2,
  ...STEMS_3,
  ...STEMS_4,
};

/** The plants whose whole stem is modelled. */
export const STEM_PLANTS: ReadonlySet<string> = new Set(Object.keys(STEMS));

/** The greens that WEEP: past this lean a structured stem of one is its hanging model (`HANGING`), whose
 *  leaves fall plumb whatever way the branch goes. */
export const HANG_FROM_DEG = 75;
const HANGING: Readonly<Record<string, (len: number, rnd: () => number, lean: number, bend: number) => StemMesh>> = { schinus: schinusHanging };
export const HANGING_PLANTS: ReadonlySet<string> = new Set(Object.keys(HANGING));

/** A weeping green's stem leaning `lean`° and arched `bend`°; null for a plant that has no hanging model. */
export function plantHangingMesh(plant: string, len: number, seed: number, lean: number, bend: number): StemMesh | null {
  // At its real length: the instance arches it by `bend` over THAT length (./flowers.ts bentStem), and a
  // 5 cm stem built 12 cm long stood out of its vase up to 2.4 times its cut.
  return HANGING[plant]?.(len, rng(seed), lean, bend) ?? null;
}

/** The modelled plant's whole stem, `len` mm from its cut end (the origin) up; null for a plant not
 *  modelled yet. */
export function plantStemMesh(plant: string, len: number, seed: number): StemMesh | null {
  const build = STEMS[plant];
  if (!build) return null;
  return build(Math.max(120, len), rng(seed), seed);
}

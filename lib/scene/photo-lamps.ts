// TABLE, FLOOR AND WALL LAMPS EACH MEASURED OFF ITS OWN PHOTOGRAPH, pixel by pixel (the review of 2027-01-01). Data
// of the same kind as traced-lamps.ts, and built by it; what an outline cannot say is drawn here as an `extra`.
// Long form: docs/decisions/scene-3d.md "A lamp is measured off its photograph".
//
// PURE — no three. Run: npm run check:scene-craft
import type { PatternColour } from "@/lib/catalog/finish";
import type { PartKey } from "@/lib/catalog/part-registry";
import { rod } from "./cage";
import type { ItemBuild } from "./collect";
import { seededBy } from "./craft";
import { turned } from "./crystal-arms";
import { BRUSHED_BRASS, chased, turnedWood } from "./lamp-details";
import { bulbThrough, ENVELOPE, metalMaterial } from "./materials";
import { fittedPart } from "./pattern";
import { bulbInside, cyl, hairpins, lathe, polar, sphere, torus, tubePart } from "./pendant-kit";
import { curveOf } from "./renaissance";
import type { LampRoom, Trace } from "./traced-lamps";
import { type MaterialRef, type Part, type ScenePattern, tagged, vec3, type Vec3 } from "./types";

type Line = readonly (readonly [number, number])[];
type Extra = (b: ItemBuild, room: LampRoom) => void;
const O = vec3(0, 0, 0);
const at3 = (r: number, deg: number, z: number): Vec3 => {
  const p = polar(r, deg);
  return vec3(p.x, p.y, z);
};
const all = (...xs: Extra[]): Extra => (b, room) => xs.forEach((x) => x(b, room));
const smooth = (line: Line, n = 4) => curveOf(line.map(([r, z]) => [r, z] as [number, number]), n);
const put = (b: ItemBuild, piece: PartKey, p: Part) => b.parts.push(tagged(piece, p));
const sheet = (rows: Vec3[][], material: MaterialRef, closed = false): Part => ({ shape: "sheet", facing: "own", rows, at: O, material, ...(closed ? { closed: true } : {}) }) as Part;

const lit = (colour: string, pattern?: ScenePattern) => (z0: number, z1: number): MaterialRef => bulbThrough({ colour, kind: "lit", twoSided: true, ...(pattern ? { pattern } : {}) }, z0, z1);
/** Ivory cloth with a strong lamp in it: nearly white all over, a little warmer where the lamp is. */
const ivory = (colour = "#f4ead8", hot = "#fff0cc") => (z0: number, z1: number): MaterialRef => ({ colour, kind: "lit", twoSided: true, pattern: LINEN, hot: { colour: hot, zMm: Math.round(z0 + (z1 - z0) * 0.5), mm: Math.round((z1 - z0) * 0.6) } });
const LINEN: ScenePattern = { kind: "linen", fine: true, even: true };
const worn = (colour: string, under: PatternColour, sizeMm: number): MaterialRef => ({ colour, kind: "matte", pattern: { kind: "worn", sizeMm, colour: under } });
const CREAM: MaterialRef = { colour: "#d8c4a4", kind: "gloss", shine: "satin" };
/** A white casting, its paint thin on the edges. */
const CAST: MaterialRef = { colour: "#ddd6ca", kind: "matte" };
const FRAME: MaterialRef = { colour: "#c39a70", kind: "gloss", shine: "satin" };

/** A clear filament lamp standing in its holder: a lit wire you can see through the glass. `long`: a tube, not a pear. */
const filamentBulb = (z: number, r: number, h: number, socket: MaterialRef, long = false): Extra => (b, { R, H }) => {
  const [q, tall, z0] = [r * R, h * H, z * H];
  put(b, "candles", cyl(q * 0.62, tall * 0.34, vec3(0, 0, z0 - tall * 0.34), socket, q * 0.62, 20));
  const line: Line = long ? [[0.5, 0], [0.9, 0.08], [1, 0.2], [1, 0.8], [0.8, 0.95], [0.02, 1]] : [[0.45, 0], [0.55, 0.14], [0.95, 0.42], [1, 0.62], [0.72, 0.86], [0.25, 0.98], [0.02, 1]];
  put(b, "bulb", lathe(smooth(line, 3).map(([a, t]) => ({ r: a * q, z: t * tall })), vec3(0, 0, z0), { colour: "#ffe2a6", kind: "glass", opacity: 0.2, glass: "bulb", noShadow: true }, { segments: 24 }));
  const hot: MaterialRef = { colour: "#fff0bc", kind: "emissive" };
  for (let i = 0; i < 4; i++) {
    const p = at3(q * 0.34, i * 90 + 45, z0);
    put(b, "bulb", rod(vec3(p.x, p.y, z0 + tall * 0.16), vec3(p.x, p.y, z0 + tall * 0.78), Math.max(1, q * 0.11), hot, 6));
  }
  b.emitters.push({ at: vec3(0, 0, z0 + tall * 0.5), radiusMm: q * 3.4, colour: ENVELOPE.bulb, strength: 1 });
};
/** A cage of wires along an outline, and rings where they are tied. */
const cage = (line: Line, count: number, mm: number, rings: Line): Extra => (b, { R, H }) => {
  const c = smooth(line);
  for (let i = 0; i < count; i++) put(b, "shade.outside", tubePart(c.map(([r, z]) => at3(r * R, (i * 360) / count, z * H)), mm, O, FRAME, { radialSegments: 6, tubularSegments: c.length * 2 }));
  for (const [r, z] of rings) put(b, "shade.outside", torus(r * R, mm * 1.1, vec3(0, 0, z * H), FRAME, { segments: 44 }));
};

/** A vine in low relief round a foot's edge. */
const vineBand = (r: number, z: number, h: number): Extra => (b, { R, H }) => {
  const n = 9;
  const q = r * R + 0.6;
  for (const s of [0, 0.5]) put(b, "base", tubePart(Array.from({ length: n * 8 + 1 }, (_, i) => at3(q, (i / (n * 8)) * 360, (z + h * 0.75 * Math.sin((i / 8 + s) * 2 * Math.PI)) * H)), 1.5, O, CREAM, { radialSegments: 6, tubularSegments: n * 24 }));
  for (let i = 0; i < n * 2; i++) put(b, "base", tubePart([at3(q, (i * 180) / n - 4, (z - h * 0.3) * H), at3(q + 1, (i * 180) / n + 3, z * H), at3(q, (i * 180) / n + 9, (z + h * 0.5) * H)], 2, O, CREAM, { radialSegments: 6, tubularSegments: 8 }));
};

/** The square foot cast in leaves on four small toes, turned `deg` to the eye (16924, 16925, 16926). `r` to a toe. */
const castFoot = (r: number, h: number, deg: number, plate: number): Extra => (b, { R, H }) => {
  const [q, tall] = [r * R, h * H];
  const n = 96;
  // How near a corner: 1 on it, 0 mid-side.
  const corner = (i: number) => Math.abs(Math.cos(((i / n) * 2) * 2 * Math.PI)) ** 1.6;
  const on = (i: number) => (i / n) * 360 + deg;
  const rows = [0, 0.18, 0.4, 0.62, 0.82, 1].map((t) => Array.from({ length: n }, (_, i) => {
    const c = corner(i);
    const a = (i / n) * 8 * Math.PI;
    // The cast leaves: ridges that run down and out, deeper toward the hem.
    const ridge = 1 + (0.05 * Math.sin(a * 2.5 + t * 3) + 0.03 * Math.cos(a * 6)) * Math.sin(Math.PI * Math.min(1, t * 1.15));
    const g = Math.sin((t * Math.PI) / 2) ** 0.8;
    const reach = (0.5 + 0.06 * c) * (1 - g) + (0.74 + 0.24 * c) * g;
    const hem = 0.3 * (1 - c) + 0.05 * Math.sin(a * 3) * (1 - c);
    return at3(q * reach * ridge, on(i), tall * (0.86 + (hem - 0.86) * t ** (2 - 0.5 * c)));
  }));
  put(b, "base", sheet(rows, { ...CAST, twoSided: true }, true));
  for (let i = 0; i < 4; i++) {
    const a = i * 90 + deg;
    const toe = (k: number, z: number) => at3(q * k, a, z * tall);
    put(b, "base", tubePart([toe(0.6, 0.86), toe(0.8, 0.74), toe(0.93, 0.44), toe(1.02, 0.12)], q * 0.065, O, CAST, { radialSegments: 8, tubularSegments: 18 }));
    const t = toe(1, 0);
    put(b, "base", cyl(q * 0.12, tall * 0.16, vec3(t.x, t.y, 0), CAST, q * 0.09, 12));
    // A pair of scrolls and a leaf to each side.
    for (const s of [-1, 1]) {
      const mid = a + 45;
      const curl = Array.from({ length: 16 }, (_, k) => { const g = k / 15; const turn = 1.2 + g * 6.2; const w = 0.15 * (1 - 0.75 * g); return at3(q * (0.745 + 0.02 * Math.cos(turn)), mid + s * (15 + (Math.cos(turn) * w * 180) / Math.PI), tall * (0.56 + Math.sin(turn) * w * 1.9)); });
      put(b, "base", tubePart(curl, q * 0.026, O, CAST, { radialSegments: 6, tubularSegments: 28 }));
    }
    put(b, "base", tubePart([at3(q * 0.64, a + 45, tall * 0.8), at3(q * 0.74, a + 45, tall * 0.6), at3(q * 0.77, a + 45, tall * 0.36)], q * 0.035, O, CAST, { radialSegments: 6, tubularSegments: 12 }));
  }
  put(b, "base", fittedPart({ ...lathe(smooth([[0, 0.8], [plate * 1.14, 0.82], [plate * 1.14, 0.92], [plate, 0.95], [plate, 1.08], [plate * 0.72, 1.12]], 1).map(([x, z]) => ({ r: x * R, z: z * tall })), O, CAST, { segments: 48 }) }));
};
/** Knob on knob between two heights, each `[z, r]`, waists between them. */
const knobs = (list: Line, waist: number, m: MaterialRef) => ({
  m,
  line: list.flatMap(([z, r], i): [number, number][] => {
    const next = list[i + 1];
    const mid: [number, number][] = next ? [[Math.min(r, next[1]) * waist, (z + next[0]) / 2]] : [];
    return [[r * 0.94, z - 0.007], [r, z], [r * 0.94, z + 0.007], ...mid];
  }),
});

/** Cloth drawn into crossing folds: cords of its own colour that meet a third of the way down and open again. */
const crossed = (z0: number, r1: number, n: number): Extra => (b, { R, H }) => {
  const cell = 360 / n;
  for (let i = 0; i < n; i++) {
    for (const [offs, mm, tone] of [[[0.5, 0.33, 0.1, 0.02, 0.1, 0.26, 0.42, 0.5], 1.9, "#ecd3a6"], [[0.25, 0.2, 0.16, 0.14, 0.16, 0.2, 0.24, 0.25], 0.9, "#f3dfb8"]] as const)
      for (const s of [-1, 1]) {
        const c = curveOf(offs.map((o, k) => [k / (offs.length - 1), o] as [number, number]), 3);
        put(b, "trim", tubePart(c.map(([t, o]) => at3((1 + (r1 - 1) * (1 - t)) * R + mm * 0.3, (i + s * o) * cell, (z0 + (1 - z0) * (1 - t)) * H)), mm, O, { colour: tone, kind: "lit" }, { radialSegments: 5, tubularSegments: 26 }));
      }
  }
};

/** The shade on its square frame, turned to the eye, a fold to every two centimetres (16924). */
const squareShade = (r0: number, r1: number, z0: number, deg: number): Extra => (b, { R, H }) => {
  const m: MaterialRef = { ...ivory()(z0 * H, H), pattern: undefined };
  const trim: MaterialRef = { colour: "#f3ead9", kind: "matte" };
  const p = (i: number, t: number) => at3((r0 + (r1 - r0) * t) * R * Math.SQRT2, i * 90 + deg + 45, (z0 + (1 - z0) * t) * H);
  for (let i = 0; i < 4; i++) {
    const n = 26;
    const rows = [0, 0.5, 1].map((t) => Array.from({ length: n * 2 + 1 }, (_, k) => {
      const [a, c] = [p(i, t), p(i + 1, t)];
      const u = k / (n * 2);
      const out = k % 2 ? 1.5 : 0;
      const d = at3(out, i * 90 + deg + 90, 0);
      return vec3(a.x + (c.x - a.x) * u + d.x, a.y + (c.y - a.y) * u + d.y, a.z);
    }));
    put(b, "shade.outside", sheet(rows, m));
    for (let k = 1; k < n; k++) put(b, "trim", rod(rows[0][k * 2], rows[2][k * 2], 0.8, { colour: "#e6d5b4", kind: "lit" }, 4));
    for (const t of [0, 1]) put(b, "trim", rod(p(i, t), p(i + 1, t), 3, trim, 6));
  }
  const z = ((z0 + 1) / 2) * H;
  bulbInside(b, vec3(0, 0, z), 26);
  b.emitters.push({ at: vec3(0, 0, z), radiusMm: R * 0.7, colour: ENVELOPE.bulb, strength: 1 });
};
/** The seams of a bell shade's panels, laid just off the cloth. */
const seams = (from: readonly [number, number], to: readonly [number, number], via: Line, n: number, colour: string): Extra => (b, { R, H }) => {
  const line = curveOf([[from[0], 0], ...via.map(([r, q]) => [r, q] as [number, number]), [to[0], 1]], 4);
  for (let i = 0; i < n; i++) put(b, "trim", tubePart(line.map(([r, q]) => at3(r * R + 1, (i * 360) / n + 22, (from[1] + (to[1] - from[1]) * q) * H)), 2, O, { colour, kind: "lit" }, { radialSegments: 6, tubularSegments: line.length * 2 }));
};
const BELL: Line = [[0.79, 0.16], [0.6, 0.44], [0.48, 0.74]];
const ranch = (cloth: Trace["shade"], seam: string): Trace => ({
  stand: [
    { m: CAST, line: [[0.13, 0.088], [0.13, 0.112], [0.08, 0.12], [0.088, 0.137], [0.07, 0.147], [0.092, 0.158], [0.076, 0.19], [0.09, 0.204]] },
    { m: CAST, line: [[0.09, 0.2], [0.096, 0.212], [0.082, 0.222], [0.096, 0.232], [0.07, 0.25], [0.066, 0.29], [0.07, 0.325], [0.09, 0.336], [0.08, 0.346], [0.092, 0.357], [0.07, 0.37], [0.066, 0.41], [0.076, 0.45], [0.094, 0.462], [0.08, 0.473], [0.092, 0.484], [0.066, 0.5], [0.06, 0.59]] },
  ],
  shade: cloth,
  extra: all(castFoot(0.42, 0.083, 52, 0.19), seams([1, 0.58], [0.42, 1], BELL, 8, seam)),
});

/** A scroll in leaf printed twice round a drum, mirrored about a pair of bars (46373). */
const leafScroll = (z0: number, z1: number): Extra => (b, { R, H }) => {
  const ink: MaterialRef = { colour: "#84705f", kind: "matte" };
  const [lo, tall, n] = [z0 * H, (z1 - z0) * H, 3];
  const mm = (x: number) => (x / R) * (180 / Math.PI);
  const at = (c: number, s: number, x: number, z: number): Vec3 => at3(R + 2, c + s * mm(x * 0.88 * tall), lo + z * tall);
  const line = (c: number, s: number, pts: Line, w: number) => put(b, "trim", tubePart(pts.map(([x, z]) => at(c, s, x, z)), w, O, ink, { radialSegments: 5, tubularSegments: pts.length * 2 }));
  const spiral = (x: number, z: number, r: number, from: number, turns: number): Line => Array.from({ length: 30 }, (_, i) => { const t = i / 29; const a = from + turns * 2 * Math.PI * t; const q = r * (1 - t * 0.88); return [x + Math.cos(a) * q, z + Math.sin(a) * q]; });
  const leaf = (c: number, s: number, x: number, z: number, a: number, len: number) => {
    const rows = [0, 0.3, 0.65, 1].map((t) => [-1, 1].map((v) => { const w = len * 0.3 * Math.sin(Math.PI * Math.min(0.97, t * 0.85 + 0.1)) * v; return at(c, s, x + Math.cos(a) * len * t - Math.sin(a) * w, z + Math.sin(a) * len * t + Math.cos(a) * w); }));
    put(b, "trim", sheet(rows, { ...ink, twoSided: true }));
  };
  for (let i = 0; i < n; i++)
    for (const s of [-1, 1]) {
      const c = (i * 360) / n + 98;
      for (const x of [0.1, 0.16]) line(c, s, [[x, 0.52], [x, 0.98]], 0.9);
      for (const [x, z, r, from, turns] of [[1.02, 0.36, 0.36, 1.1, 1.9], [0.62, 0.24, 0.17, 2.9, -1.5], [0.38, 0.44, 0.13, -0.6, 1.4], [1.34, 0.76, 0.14, -1.6, 1.4], [0.72, 0.62, 0.1, 3.6, -1.2]] as const) {
        const p = spiral(x, z, r, from, turns);
        line(c, s, p, r > 0.3 ? 1.5 : 1.1);
        for (let k = 0; k < 20; k += r > 0.3 ? 3 : 5) {
          const [px, pz] = p[k];
          const out = Math.atan2(pz - z, px - x);
          for (const o of [0.7, -0.5]) leaf(c, s, px, pz, out + o * Math.sign(turns), r * 0.42 * (1 - k / 34));
        }
      }
      // The stem that joins them, and what it throws up and down.
      line(c, s, smooth([[0.28, 0.5], [0.5, 0.4], [0.72, 0.52], [0.92, 0.72], [1.2, 0.7], [1.32, 0.9], [1.3, 1.02]]), 1.2);
      for (const [x, z, a, len] of [[0.5, 0.4, -1.9, 0.15], [0.72, 0.5, 2.2, 0.13], [0.46, 0.12, -1.2, 0.17], [1.3, 1, 1.9, 0.13], [1.22, 0.7, 0.3, 0.12], [0.3, 0.3, -2.4, 0.13], [1.5, 0.6, 0.4, 0.13], [0.84, 0.03, -2.6, 0.13]] as const) leaf(c, s, x, z, a, len);
    }
};

/** A net of soft six-sided rings round a dark pole, its wires standing free at the top (46244). */
const ringNet = (r: number, z0: number, z1: number, n: number, rows: number, m: MaterialRef): Extra => (b, { R, H }) => {
  for (let i = 0; i < n * 2; i++) {
    const s = i % 2 ? -1 : 1;
    const pts = Array.from({ length: rows * 6 + 1 }, (_, j) => {
      const t = j / 6;
      // Square-shouldered waves: a wire runs by its neighbour, then swings over.
      const w = Math.tanh(2.1 * Math.cos(t * Math.PI)) / Math.tanh(2.1);
      return at3(r * R, ((i + 0.5 + s * 0.5 * w * 0.94) * 360) / (n * 2), (z0 + ((z1 - z0) * j) / (rows * 6)) * H);
    });
    put(b, "stem", tubePart(pts, 2.3, O, m, { radialSegments: 5, tubularSegments: rows * 8 }));
  }
  for (let i = 0; i < n; i++) put(b, "stem", rod(at3(r * R, (i * 360) / n, z1 * H), at3(r * 1.25 * R, (i * 360) / n, (z1 + 0.025) * H), 2.3, m, 5));
};

/** A globe of crackled gold glass with white mosaic zigzags down it, lit from inside (46235). */
const crackled = (zc: number, r: number): Extra => (b, { R, H }) => {
  const q = r * R;
  const c = vec3(0, 0, zc * H);
  const e1 = 1.2;
  put(b, "shade.outside", lathe(Array.from({ length: 29 }, (_, i) => { const e = -e1 + (i / 28) * 2 * e1; return { r: q * 0.985 * Math.cos(e), z: q * 0.985 * Math.sin(e) }; }), c, bulbThrough({ colour: "#a06c34", kind: "lit" }, -q, q), { segments: 48 }));
  const on = (deg: number, e: number, k = 1): Vec3 => { const p = polar(q * k * Math.cos(e), deg); return vec3(p.x, p.y, c.z + q * k * Math.sin(e)); };
  const rnd = seededBy(46235);
  const [cols, rows] = [44, 19];
  const cellDeg = 360 / cols;
  const cellE = (2 * e1) / rows;
  const bands = [52, 128, 232, 308];
  const zig = (e: number) => 12 * (Math.abs((((e / (2 * e1) + 0.5) * 3) % 1) * 2 - 1) * 2 - 1);
  const inBand = (deg: number, e: number, w: number) => bands.some((m) => Math.abs(((deg - m - (m % 180 === 52 ? 1 : -1) * zig(e) + 540) % 360) - 180) * Math.cos(e) < w);
  const jog = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: cols }, () => [(rnd() - 0.5) * 0.75, j === 0 || j === rows ? 0 : (rnd() - 0.5) * 0.75]));
  const node = (i: number, j: number): [number, number] => { const [a, t] = jog[j][((i % cols) + cols) % cols]; return [(i + a + (j % 2) * 0.5) * cellDeg, -e1 + (j + t) * cellE]; };
  const tones = ["#fff3cf", "#ffe8b8", "#f6d292", "#fff8e2", "#fff0c8"];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++)
      for (const tri of j % 2 ? [[[i, j], [i + 1, j], [i + 1, j + 1]], [[i, j], [i + 1, j + 1], [i, j + 1]]] : [[[i, j], [i + 1, j], [i, j + 1]], [[i + 1, j], [i + 1, j + 1], [i, j + 1]]]) {
        const pts = tri.map(([a, d]) => node(a, d));
        const [md, me] = [(pts[0][0] + pts[1][0] + pts[2][0]) / 3, (pts[0][1] + pts[1][1] + pts[2][1]) / 3];
        if (inBand(md, me, 10)) continue;
        const [p0, p1, p2] = pts.map(([d, e]) => on(md + (d - md) * 0.86, me + (e - me) * 0.86));
        put(b, "shade.outside", sheet([[p0, p1], [p2, p2]], { colour: tones[Math.floor(rnd() * tones.length)], kind: "lit", twoSided: true }));
      }
  // The zigzags: little white tiles in slanting rows, a band of them to each.
  const lines = 46;
  for (const m of bands)
    for (let j = 0; j < lines; j++) {
      const e = -e1 + ((j + 0.5) / lines) * 2 * e1;
      const mid = m + (m % 180 === 52 ? 1 : -1) * zig(e);
      for (let k = -2; k <= 2; k++) {
        const wide = 4.1 / Math.cos(e);
        const d = mid + k * wide;
        const [x, y] = [wide * 0.43, (e1 / lines) * 0.8];
        put(b, "shade.outside", sheet([[on(d - x, e - y, 1.004), on(d + x, e - y, 1.004)], [on(d - x, e + y, 1.004), on(d + x, e + y, 1.004)]], { colour: Math.abs(k) === 1 && j % 2 ? "#e9cf9c" : "#fffdf4", kind: "lit", twoSided: true }));
      }
    }
  b.emitters.push({ at: c, radiusMm: q * 1.5, colour: ENVELOPE.bulb, strength: 1 });
};
const AGED = metalMaterial("#5e442a");
/** A ring of beads. */
const beads = (r: number, z: number, n: number, mm: number, m: MaterialRef, piece: PartKey = "base"): Extra => (b, { R, H }) => { for (let i = 0; i < n; i++) put(b, piece, sphere(mm, at3(r * R, (i * 360) / n, z * H), m, 10)); };

/** One pierced lantern of old brass on its own links, a long turned drop under it (34988). `top`: where it hangs from. */
const hangingLantern = (b: ItemBuild, x: number, top: number, r: number, h: number) => {
  const old = metalMaterial("#5f4426");
  const z = (t: number) => top - h + t * h;
  const spin = (line: Line, piece: PartKey = "trim", m = old) => put(b, piece, lathe(smooth(line, 3).map(([q, t]) => ({ r: q * r, z: z(t) })), vec3(x, 0, 0), m, { segments: 36 }));
  // A finial of balls and a spike; the cup; the belly; the cap; a turned neck; links up to the arm.
  spin([[0.01, 0], [0.05, 0.03], [0.03, 0.045], [0.1, 0.065], [0.05, 0.085], [0.13, 0.11], [0.07, 0.13], [0.17, 0.155], [0.2, 0.185], [0.26, 0.2]]);
  const pierced = (sizeMm: number): MaterialRef => ({ colour: "#50341b", kind: "matte", twoSided: true, pattern: { kind: "openwork", motif: "paisley", sizeMm, glow: "#ffe196" } });
  const shell = (line: Line, sizeMm: number) => put(b, "shade.outside", fittedPart(lathe(smooth(line, 4).map(([q, t]) => ({ r: q * r, z: z(t) })), vec3(x, 0, 0), pierced(sizeMm), { segments: 56 })));
  shell([[0.26, 0.2], [0.42, 0.225], [0.5, 0.262], [0.56, 0.28]], r * 0.5);
  shell([[0.72, 0.3], [0.94, 0.355], [1, 0.43], [0.99, 0.51], [0.87, 0.59], [0.5, 0.675]], r * 0.85);
  shell([[0.46, 0.685], [0.36, 0.72], [0.24, 0.755], [0.17, 0.77]], r * 0.45);
  spin([[0.54, 0.278], [0.76, 0.292], [0.78, 0.302], [0.72, 0.308]]);
  spin([[0.5, 0.67], [0.54, 0.678], [0.47, 0.69]]);
  spin([[0.18, 0.765], [0.2, 0.78], [0.1, 0.795], [0.16, 0.82], [0.08, 0.84], [0.13, 0.86], [0.06, 0.88], [0.09, 0.895], [0.03, 0.91]]);
  for (let i = 0; i < 3; i++) put(b, "trim", torus(r * 0.05, r * 0.014, vec3(x, 0, z(0.925 + i * 0.026)), old, { tiltDeg: 90, segments: 18 }));
  const c = vec3(x, 0, z(0.45));
  for (const [dx, dy] of [[-0.25, -0.2], [0.25, -0.2], [0, 0.26]] as const) bulbInside(b, vec3(c.x + dx * r, dy * r, c.z), r * 0.2);
  b.emitters.push({ at: c, radiusMm: r * 1.4, colour: ENVELOPE.bulb, strength: 0.9 });
};

/** A milk-glass bracket: a slim plate in beads and scrolls, a fluted half cup, two arms out of brass collars (16932). */
const milkBracket: Extra = (b, { W, D, H, mount }) => {
  const y0 = -D / 2;
  const milk: MaterialRef = { colour: "#e0c9a8", kind: "gloss", shine: "satin" };
  const z = (t: number) => mount + t * H;
  const base = (p: Part) => put(b, "base", p);
  const edge = smooth([[0.012, 0], [0.03, 0.03], [0.05, 0.05], [0.055, 0.085], [0.09, 0.1], [0.105, 0.13], [0.07, 0.165], [0.1, 0.19], [0.155, 0.22], [0.17, 0.25], [0.15, 0.3], [0.17, 0.37], [0.15, 0.415], [0.1, 0.45], [0.055, 0.48], [0.045, 0.53], [0.035, 0.56], [0.03, 0.58]], 3);
  base(sheet(edge.map(([r, t]) => [-1, -1, -0.6, -0.25, 0.25, 0.6, 1, 1].map((u, i) => vec3(u * r * W, y0 + (i === 0 || i === 7 ? 0 : 9 + 5 * (1 - u * u)), z(t)))), { ...milk, twoSided: true }));
  // Scrolls along its edge, by pairs.
  const curl = (x: number, t: number, r: number, from: number, turns: number, wide: number) => {
    for (const s of [-1, 1]) base(tubePart(Array.from({ length: 18 }, (_, i) => { const g = i / 17; const a = from + turns * 2 * Math.PI * g; const q = r * W * (1 - 0.8 * g); return vec3(s * (x * W + Math.cos(a) * q), y0 + 14, z(t) + Math.sin(a) * q); }), wide * W, O, milk, { radialSegments: 7, tubularSegments: 32 }));
  };
  for (const [x, t, r, from, turns] of [[0.15, 0.405, 0.032, 2.4, -1.2], [0.165, 0.345, 0.026, 1.6, -1.2], [0.15, 0.245, 0.032, -2.4, 1.2], [0.165, 0.29, 0.024, -1.6, 1.1], [0.075, 0.125, 0.034, 1.8, -1.3], [0.04, 0.065, 0.026, -1.4, 1.2], [0.06, 0.465, 0.026, 2.6, -1.1]] as const) curl(x, t, r, from, turns, 0.011);
  // Beads round the oval, and round one inside it.
  for (const [rx, rz, n, mm] of [[0.13, 0.115, 40, 0.008], [0.105, 0.09, 1, 0]] as const) {
    if (mm) for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI; base(sphere(mm * W, vec3(Math.cos(a) * rx * W, y0 + 16, z(0.318) + Math.sin(a) * rz * H), milk, 8)); }
    else base(tubePart(Array.from({ length: 33 }, (_, i) => { const a = (i / 32) * 2 * Math.PI; return vec3(Math.cos(a) * rx * W, y0 + 16, z(0.318) + Math.sin(a) * rz * H); }), 0.006 * W, O, milk, { radialSegments: 6, tubularSegments: 60 }));
  }
  for (const t of [0.145, 0.475]) base(sphere(0.017 * W, vec3(0, y0 + 15, z(t)), { colour: "#eef2f4", kind: "crystal", opacity: 0.5 }, 10));
  for (let i = -2; i <= 2; i++) base(tubePart([vec3(0, y0 + 12, z(0.5)), vec3(i * 0.011 * W, y0 + 17, z(0.54)), vec3(i * 0.015 * W, y0 + 12, z(0.585))], 0.009 * W, O, milk, { radialSegments: 6, tubularSegments: 10 }));
  // The half cup the arms come out of.
  base({ ...turned(smooth([[0.06, 0], [0.5, 0.16], [0.86, 0.5], [1, 0.86], [1.08, 0.9], [1.08, 1], [0.1, 0.99]], 3), W * 0.118, H * 0.16, vec3(0, y0 + 26, z(0.158)), milk, 56, { count: 20, depthMm: W * 0.014 }) });
  const y = y0 + 30;
  for (const s of [-1, 1]) {
    put(b, "trim", cyl(W * 0.036, H * 0.075, vec3(s * W * 0.052, y, z(0.312)), BRUSHED_BRASS, W * 0.036, 24));
    const out = y0 + D * 0.56;
    const path: readonly (readonly [number, number, number])[] = [[0.052, 0.35, 0], [0.052, 0.42, 0], [0.075, 0.478, 0.1], [0.13, 0.49, 0.3], [0.18, 0.445, 0.5], [0.235, 0.435, 0.75], [0.285, 0.5, 0.95], [0.295, 0.6, 1]];
    put(b, "arm", tubePart(path.map(([x, t, k]) => vec3(s * x * W, y + (out - y) * k, z(t))), W * 0.043, O, milk, { radialSegments: 16, tubularSegments: 56 }));
    const [px, py] = [s * W * 0.295, out];
    put(b, "trim", lathe(smooth([[0.046, 0.585], [0.066, 0.592], [0.07, 0.612], [0.05, 0.62]], 2).map(([r, t]) => ({ r: r * W, z: z(t) })), vec3(px, py, 0), BRUSHED_BRASS, { segments: 28 }));
    // The pan: a deep dish, its lip in eight waves.
    const dish = smooth([[0.05, 0], [0.12, 0.08], [0.165, 0.34], [0.18, 0.62], [0.184, 0.8], [0.2, 1]], 3);
    put(b, "trim", sheet(dish.map(([r, t]) => Array.from({ length: 65 }, (_, i) => { const a = (i / 64) * 2 * Math.PI; const w = Math.max(0, t - 0.5) * 2; const p = polar(r * W * (1 + 0.045 * w * Math.cos(a * 8)), (a * 180) / Math.PI); return vec3(px + p.x, py + p.y, z(0.615) + H * 0.125 * t + H * 0.007 * w * Math.cos(a * 8)); })), { ...milk, twoSided: true }));
    const sleeve = H * 0.15;
    put(b, "candles", cyl(W * 0.042, sleeve, vec3(px, py, z(0.67)), { colour: "#f0e2c4", kind: "matte" }, W * 0.04, 20));
    for (const [a, len] of [[10, 0.5], [75, 0.32], [140, 0.55], [200, 0.36], [265, 0.6], [320, 0.4]] as const) { const p = polar(W * 0.041, a); put(b, "candles", tubePart([vec3(px + p.x, py + p.y, z(0.67) + sleeve), vec3(px + p.x, py + p.y, z(0.67) + sleeve * (1 - len))], W * 0.008, O, { colour: "#f0e2c4", kind: "matte" }, { radialSegments: 6, tubularSegments: 4 })); }
    const at = vec3(px, py, z(0.82));
    put(b, "bulb", lathe(smooth([[0.5, 0], [0.95, 0.24], [1, 0.42], [0.7, 0.72], [0.25, 0.94], [0.02, 1]], 3).map(([r, q]) => ({ r: r * W * 0.055, z: q * H * 0.18 })), at, { colour: "#fff6e6", kind: "glass", opacity: 0.16, glass: "bulb", noShadow: true }, { segments: 22 }));
    put(b, "bulb", lathe(smooth([[0.2, 0.1], [0.55, 0.28], [0.42, 0.5], [0.05, 0.72]], 3).map(([r, q]) => ({ r: r * W * 0.055, z: q * H * 0.18 })), at, { colour: "#fff0cc", kind: "emissive" }, { segments: 14 }));
    put(b, "bulb", hairpins(vec3(px, py, z(0.84)), W * 0.018, H * 0.09, 4));
    b.emitters.push({ at: vec3(px, py, z(0.88)), radiusMm: W * 0.24, colour: ENVELOPE.bulb, strength: 0.8 });
  }
};

/** A basket of thin brown wire, its loops standing over a wound ring, on a cast arm off a round plate (16929). */
const wireBasket: Extra = (b, { W, D, H, mount }) => {
  const y0 = -D / 2;
  const iron: MaterialRef = metalMaterial("#4a3220");
  const wire: MaterialRef = { colour: "#2a1c13", kind: "gloss", shine: "satin" };
  const z = (t: number) => mount + t * H;
  const y = y0 + D * 0.6;
  // The plate, flat, its edge turned back, with its screw.
  const ring = (r: number, d: number) => Array.from({ length: 49 }, (_, i) => { const a = (i / 48) * 2 * Math.PI; return vec3(Math.cos(a) * r * W, y0 + d, z(0.24) + Math.sin(a) * r * W); });
  put(b, "base", sheet([ring(0.235, 0), ring(0.235, 10), ring(0.225, 14), ring(0.002, 15)], { ...iron, twoSided: true }));
  put(b, "base", sphere(W * 0.016, vec3(W * 0.02, y0 + 16, z(0.08)), iron, 10));
  // The arm: out of the plate, over, down round and up.
  const arm = smooth([[0.02, 0.24], [0.16, 0.33], [0.32, 0.34], [0.46, 0.24], [0.62, 0.09], [0.78, 0.04], [0.93, 0.08], [1, 0.19], [1, 0.3]]);
  put(b, "arm", tubePart(arm.map(([k, t]) => vec3(0, y0 + (y - y0) * k, z(t))), W * 0.032, O, iron, { radialSegments: 12, tubularSegments: 60 }));
  put(b, "arm", sphere(W * 0.03, vec3(0, y0 + (y - y0) * 0.78, z(0.005)), iron, 12));
  const turnedUp = (line: Line) => put(b, "arm", lathe(smooth(line, 3).map(([r, t]) => ({ r: r * W, z: z(t) })), vec3(0, y, 0), iron, { segments: 28 }));
  turnedUp([[0.036, 0.15], [0.06, 0.17], [0.056, 0.23], [0.042, 0.27], [0.05, 0.285], [0.04, 0.3], [0.05, 0.312], [0.026, 0.325]]);
  for (const a of [20, 110, 200, 290]) put(b, "arm", tubePart([at3(W * 0.05, a, z(0.27)), at3(W * 0.068, a, z(0.21)), at3(W * 0.05, a, z(0.14)), at3(W * 0.064, a, z(0.12))].map((p) => vec3(p.x, p.y + y, p.z)), W * 0.014, O, iron, { radialSegments: 7, tubularSegments: 18 }));
  turnedUp([[0.02, 0.322], [0.11, 0.33], [0.115, 0.345], [0.1, 0.352], [0.02, 0.353]]);
  // The wires: up from the plate, through the ring, over in a loop and back.
  const n = 8;
  const [r0, r1] = [0.085, 0.262];
  const on = (r: number, deg: number, t: number): Vec3 => { const p = at3(r * W, deg, z(t)); return vec3(p.x, p.y + y, p.z); };
  for (let i = 0; i < n; i++) {
    const c = (i * 360) / n + 8;
    const half = 31;
    const top = Array.from({ length: 15 }, (_, k) => { const a = Math.PI - (k / 14) * Math.PI; return on(r1 * (1 + 0.03 * Math.sin(a)), c + Math.cos(a) * half * (0.9 + 0.1 * Math.sin(a)), 0.86 + 0.14 * Math.sin(a)); });
    const side = (s: number) => [on(r0, c + s * half * 0.62, 0.352), on(r0 + (r1 - r0) * 0.12, c + s * half * 0.64, 0.375), on(r0 + (r1 - r0) * 0.55, c + s * half * 0.75, 0.55), on(r1 * 0.985, c + s * half * 0.86, 0.735)];
    put(b, "shade.outside", tubePart([...side(-1), ...top, ...side(1).reverse()], 1.7, O, wire, { radialSegments: 6, tubularSegments: 72 }));
    // Where it crosses the ring the wire is wound round it.
    for (const s of [-1, 1]) for (const d of [-3.5, 0, 3.5]) put(b, "shade.outside", tubePart([on(r1 * 0.97, c + s * half * 0.86 + d, 0.728), on(r1 * 1.035, c + s * half * 0.86 + d + 1, 0.744), on(r1 * 0.97, c + s * half * 0.86 + d + 2, 0.76)], 1.5, O, wire, { radialSegments: 5, tubularSegments: 8 }));
  }
  put(b, "shade.outside", torus(r1 * W, 1.9, vec3(0, y, z(0.744)), wire, { segments: 48 }));
  put(b, "shade.outside", torus(r0 * W, 1.9, vec3(0, y, z(0.355)), wire, { segments: 32 }));
  put(b, "candles", cyl(W * 0.042, H * 0.17, vec3(0, y, z(0.353)), { colour: "#2b1d15", kind: "gloss", shine: "satin" }, W * 0.042, 18));
  const at = vec3(0, y, z(0.52));
  put(b, "bulb", lathe(smooth([[0.6, 0], [0.95, 0.22], [1, 0.48], [0.75, 0.82], [0.2, 0.98], [0.02, 1]], 3).map(([r, q]) => ({ r: r * W * 0.052, z: q * H * 0.17 })), at, { colour: "#ffe8b8", kind: "glass", opacity: 0.32, glass: "bulb", noShadow: true }, { segments: 20 }));
  put(b, "bulb", sphere(W * 0.03, vec3(0, y, z(0.6)), { colour: "#fff0c4", kind: "emissive" }, 14));
  b.emitters.push({ at: vec3(0, y, z(0.6)), radiusMm: W * 0.4, colour: ENVELOPE.bulb, strength: 0.9 });
};

const WOOD = turnedWood("#94602f", 520, true);
const STONE = worn("#b5a18f", "#8c7868", 70);
const BRONZE = metalMaterial("#3a2b20");
export const PHOTO_LAMPS: Record<string, Trace> = {
  "16868": {
    stand: [{ m: CREAM, line: [[0.97, 0], [1, 0.014], [0.95, 0.032], [0.76, 0.06], [0.46, 0.086], [0.2, 0.1], [0.17, 0.104]] }],
    extra: all(cage([[0.17, 0.1], [0.19, 0.14], [0.27, 0.175], [0.37, 0.205], [0.34, 0.235], [0.2, 0.275], [0.17, 0.31], [0.24, 0.345], [0.43, 0.38], [0.36, 0.41], [0.24, 0.45], [0.28, 0.475], [0.43, 0.5], [0.34, 0.53], [0.18, 0.565], [0.34, 0.63], [0.66, 0.71], [0.86, 0.8], [0.93, 0.88], [0.9, 0.95], [0.82, 0.985], [0.74, 0.998]], 18, 2.7, [[0.74, 0.996], [0.17, 0.308], [0.18, 0.565]]), filamentBulb(0.695, 0.24, 0.135, CREAM, true)),
  },
  "16869": {
    stand: [
      { m: CREAM, hard: true, line: [[0.6, 0], [0.61, 0.006], [0.61, 0.044], [0.6, 0.05]] },
      { m: CREAM, line: [[0.6, 0.049], [0.61, 0.056], [0.56, 0.062], [0.55, 0.075], [0.46, 0.1], [0.31, 0.117], [0.31, 0.127], [0.22, 0.134], [0.13, 0.15], [0.13, 0.168], [0.21, 0.178], [0.2, 0.19]] },
    ],
    extra: all(cage([[0.17, 0.188], [0.2, 0.23], [0.25, 0.285], [0.29, 0.315], [0.32, 0.335], [0.26, 0.365], [0.19, 0.39], [0.2, 0.41], [0.42, 0.43], [0.56, 0.45], [0.58, 0.475], [0.76, 0.5], [0.86, 0.52], [0.8, 0.555], [0.68, 0.63], [0.64, 0.73], [0.67, 0.83], [0.79, 0.92], [0.9, 0.965], [1, 0.992]], 20, 2.8, [[0.19, 0.395], [0.86, 0.952]]), filamentBulb(0.49, 0.26, 0.15, CREAM), vineBand(0.61, 0.025, 0.016)),
  },
  "16916": {
    stand: [{ m: CREAM, line: [[0.55, 0], [0.56, 0.01], [0.5, 0.018], [0.51, 0.03], [0.44, 0.038], [0.3, 0.06], [0.17, 0.085], [0.1, 0.115], [0.1, 0.13], [0.14, 0.138], [0.1, 0.147], [0.14, 0.156], [0.085, 0.168], [0.095, 0.185], [0.068, 0.2], [0.064, 0.4], [0.064, 0.6], [0.11, 0.61], [0.078, 0.62], [0.125, 0.645], [0.13, 0.665], [0.09, 0.688], [0.13, 0.698], [0.08, 0.708], [0.11, 0.718], [0.05, 0.73]] }],
    shade: { from: [1, 0.725], to: [0.79, 1], cloth: ivory("#f3e6cd", "#fff0c8"), trim: ["#efe0c4", 4] },
    extra: crossed(0.725, 0.79, 26),
  },
  "16924": {
    stand: [
      { m: CAST, line: [[0.15, 0.085], [0.15, 0.1], [0.09, 0.11]] },
      { ...knobs([[0.108, 0.1], [0.135, 0.094], [0.163, 0.09]], 0.74, CAST) },
      { m: CAST, line: [[0.085, 0.166], [0.07, 0.185], [0.105, 0.212], [0.108, 0.226], [0.078, 0.245], [0.07, 0.285], [0.095, 0.32], [0.1, 0.34], [0.075, 0.352], [0.085, 0.364]] },
      { ...knobs([[0.37, 0.09], [0.403, 0.09], [0.44, 0.115], [0.478, 0.09], [0.513, 0.09], [0.555, 0.108]], 0.72, CAST) },
      { m: CAST, line: [[0.1, 0.558], [0.095, 0.568], [0.07, 0.6], [0.066, 0.64], [0.085, 0.66], [0.06, 0.7]] },
    ],
    extra: all(castFoot(0.47, 0.08, 62, 0.21), squareShade(0.74, 0.39, 0.69, 22)),
  },
  "16925": ranch({ from: [1, 0.58], to: [0.42, 1], via: BELL, cloth: ivory(), trim: ["#efe5d2", 3.2] }, "#e2d2b2"),
  "16926": ranch({ from: [1, 0.58], to: [0.42, 1], via: BELL, cloth: lit("#e2a763", { kind: "worn", sizeMm: 200, colour: "#c58a48", colours: ["#edbf80", "#c98b48"] }), trim: ["#b98548", 3.2] }, "#b07c40"),
  "16929": { extra: wireBasket },
  "16932": { extra: milkBracket },
  "34988": {
    stand: [{ m: BRUSHED_BRASS, hard: true, line: [[0.3, 0], [0.3, 0.004], [0.28, 0.006], [0.07, 0.008], [0.06, 0.03], [0.045, 0.034], [0.045, 0.985]] }],
    extra: (b, { W, H }) => {
      const x = W * 0.325;
      for (const s of [-1, 1]) {
        put(b, "arm", tubePart([vec3(0, 0, H - 15), vec3(s * x * 0.45, 0, H - 15), vec3(s * (x - 48), 0, H - 15), vec3(s * (x - 14), 0, H - 26), vec3(s * x, 0, H - 62), vec3(s * x, 0, H * 0.88)], 13, O, BRUSHED_BRASS, { radialSegments: 12, tubularSegments: 48 }));
        hangingLantern(b, s * x, H * 0.885, W * 0.172, H * 0.5);
      }
    },
  },
  "45471": {
    stand: [
      { m: chased({ colour: "#2b2826", kind: "matte" }, 190, "rough"), lobes: [6, 0.12], line: [[0.02, 0], [0.45, 0], [0.5, 0.012], [0.56, 0.1], [0.595, 0.24], [0.6, 0.34], [0.57, 0.44], [0.5, 0.505], [0.4, 0.535], [0.3, 0.543], [0.02, 0.543]] },
      { m: metalMaterial("#7a4a34"), hard: true, line: [[0.06, 0.54], [0.06, 0.6]] },
    ],
    shade: { from: [1, 0.582], to: [0.62, 1], cloth: lit("#1b1918", { kind: "stripes", colours: ["#0d0c0c", "#171413", "#6d5140", "#1c1715"], widthsMm: [12, 3, 8, 2], direction: "along" }), trim: ["#121213", 4] },
  },
  "45476": {
    stand: [
      { m: worn("#ddd6bd", "#aea182", 240), lobes: [9, 0.016], line: [[0.02, 0], [0.3, 0], [0.33, 0.012], [0.42, 0.09], [0.56, 0.21], [0.65, 0.33], [0.665, 0.42], [0.6, 0.495], [0.43, 0.555], [0.35, 0.572]] },
      { m: worn("#ddd6bd", "#aea182", 240), line: [[0.35, 0.568], [0.345, 0.58], [0.375, 0.596], [0.36, 0.606], [0.12, 0.604]] },
      { m: { colour: "#19191b", kind: "gloss", shine: "satin" }, hard: true, line: [[0.11, 0.6], [0.11, 0.616], [0.07, 0.62], [0.07, 0.66]] },
    ],
    shade: { from: [1, 0.628], to: [0.3, 1], cloth: ivory("#efe7cc", "#f6ecca"), trim: ["#e8e0c8", 2] },
  },
  "46235": {
    stand: [
      { m: AGED, line: [[0.92, 0], [0.95, 0.012], [0.93, 0.024], [0.84, 0.03], [0.86, 0.04]] },
      { m: AGED, lobes: [18, 0.055], line: [[0.86, 0.038], [0.92, 0.055], [0.86, 0.082], [0.72, 0.095]] },
      { m: AGED, lobes: [18, 0.03], line: [[0.7, 0.093], [0.66, 0.105], [0.46, 0.135], [0.28, 0.175], [0.19, 0.215]] },
      { m: AGED, line: [[0.19, 0.212], [0.25, 0.222], [0.25, 0.232], [0.13, 0.245], [0.17, 0.27], [0.17, 0.29], [0.11, 0.305], [0.15, 0.32], [0.1, 0.34], [0.14, 0.36], [0.2, 0.372]] },
      { m: AGED, lobes: [14, 0.02], line: [[0.2, 0.37], [0.34, 0.385], [0.43, 0.41], [0.42, 0.432]] },
      { m: AGED, line: [[0.42, 0.43], [0.45, 0.438], [0.38, 0.446], [0.4, 0.456], [0.3, 0.46]] },
    ],
    extra: all(crackled(0.62, 0.97), beads(0.93, 0.062, 18, 4.5, AGED), beads(0.43, 0.415, 10, 3.6, AGED), beads(0.36, 0.835, 12, 3.2, AGED, "trim"), (b, { R, H }) => {
      const cap = (line: Line, lobes?: number) => put(b, "trim", turned(smooth(line, 3), R, H, O, AGED, 40, lobes ? { count: lobes, depthMm: R * 0.02 } : undefined));
      cap([[0.34, 0.788], [0.42, 0.795], [0.42, 0.806], [0.36, 0.812]]);
      cap([[0.36, 0.81], [0.43, 0.826], [0.42, 0.85], [0.3, 0.872], [0.24, 0.878]], 12);
      cap([[0.25, 0.875], [0.27, 0.884], [0.22, 0.892], [0.16, 0.915], [0.1, 0.93], [0.13, 0.938], [0.06, 0.948], [0.1, 0.96], [0.05, 0.972], [0.05, 0.98], [0.01, 1]]);
    }),
  },
  "46244": {
    stand: [
      { m: BRONZE, line: [[0.46, 0], [0.48, 0.006], [0.48, 0.018], [0.42, 0.024], [0.43, 0.034], [0.35, 0.04], [0.36, 0.05], [0.28, 0.056], [0.26, 0.066], [0.05, 0.07]] },
      { m: BRONZE, hard: true, line: [[0.04, 0.066], [0.04, 0.9]] },
    ],
    shade: { from: [1, 0.79], to: [1, 1], cloth: lit("#fbf3e4", LINEN), trim: ["#e8d9c0", 3] },
    extra: ringNet(0.25, 0.066, 0.768, 6, 30, BRONZE),
  },
  "46371": {
    stand: [
      { m: WOOD, square: true, hard: true, line: [[0.52, 0], [0.53, 0.006], [0.53, 0.05], [0.52, 0.056], [0.01, 0.056]] },
      { m: WOOD, line: [[0.43, 0.055], [0.44, 0.07], [0.43, 0.088], [0.35, 0.094], [0.35, 0.112], [0.33, 0.122], [0.26, 0.132], [0.25, 0.15], [0.27, 0.158], [0.26, 0.17], [0.2, 0.178]] },
      { m: WOOD, line: [[0.2, 0.177], [0.3, 0.195], [0.43, 0.245], [0.485, 0.32], [0.44, 0.395], [0.32, 0.443], [0.22, 0.46], [0.24, 0.466], [0.24, 0.482], [0.19, 0.49], [0.18, 0.515], [0.2, 0.535], [0.24, 0.55], [0.24, 0.572], [0.05, 0.573]] },
    ],
    shade: { from: [1, 0.575], to: [0.93, 1], cloth: lit("#edbd74", LINEN), trim: ["#dfb26c", 2.4] },
  },
  "46373": {
    stand: [
      { m: STONE, square: true, hard: true, line: [[0.36, 0], [0.36, 0.09], [0.35, 0.095], [0.01, 0.095]] },
      { m: STONE, line: [[0.33, 0.094], [0.335, 0.11], [0.31, 0.12], [0.24, 0.135], [0.16, 0.16], [0.15, 0.18], [0.2, 0.195], [0.235, 0.208], [0.2, 0.22], [0.16, 0.232], [0.18, 0.245]] },
      { m: STONE, line: [[0.18, 0.243], [0.25, 0.27], [0.295, 0.315], [0.31, 0.365], [0.32, 0.372], [0.32, 0.384], [0.28, 0.39], [0.285, 0.402], [0.25, 0.418], [0.2, 0.45], [0.16, 0.5], [0.145, 0.535], [0.18, 0.542], [0.18, 0.553], [0.145, 0.56], [0.15, 0.58], [0.19, 0.595], [0.23, 0.608], [0.235, 0.62], [0.07, 0.622]] },
      { m: { colour: "#19191b", kind: "gloss", shine: "satin" }, hard: true, line: [[0.07, 0.62], [0.07, 0.68]] },
    ],
    shade: { from: [1, 0.655], to: [1, 1], cloth: { colour: "#c9b39c", kind: "lit", twoSided: true, pattern: LINEN }, trim: ["#bba48c", 2.6] },
    extra: leafScroll(0.72, 0.9),
  },
};

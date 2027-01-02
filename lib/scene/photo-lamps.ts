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
const FRAME: MaterialRef = { colour: "#c99b74", kind: "gloss", shine: "satin" };

/** A clear filament lamp standing in its holder: a lit wire you can see through the glass. `long`: a tube, not a pear. */
const filamentBulb = (z: number, r: number, h: number, socket: MaterialRef, long = false): Extra => (b, { R, H }) => {
  const [q, tall, z0] = [r * R, h * H, z * H];
  put(b, "candles", cyl(q * 0.62, tall * 0.34, vec3(0, 0, z0 - tall * 0.34), socket, q * 0.62, 20));
  const line: Line = long ? [[0.5, 0], [0.9, 0.08], [1, 0.2], [1, 0.8], [0.8, 0.95], [0.02, 1]] : [[0.45, 0], [0.55, 0.14], [0.95, 0.42], [1, 0.62], [0.72, 0.86], [0.25, 0.98], [0.02, 1]];
  put(b, "bulb", lathe(smooth(line, 3).map(([a, t]) => ({ r: a * q, z: t * tall })), vec3(0, 0, z0), { colour: "#ffe9bd", kind: "glass", opacity: 0.12, glass: "bulb", noShadow: true }, { segments: 24 }));
  // Lit, the wire is one bright bar, its light in the glass round it.
  put(b, "bulb", lathe([[0.1, 0.1], [0.5, 0.18], [0.66, 0.45], [0.58, 0.74], [0.1, 0.88]].map(([a, t]) => ({ r: a * q, z: t * tall })), vec3(0, 0, z0), { colour: "#ffe9b4", kind: "emissive" }, { segments: 16 }));
  const hot: MaterialRef = { colour: "#fff4cc", kind: "emissive" };
  for (let i = 0; i < 4; i++) {
    const p = at3(q * 0.34, i * 90 + 45, z0);
    put(b, "bulb", rod(vec3(p.x, p.y, z0 + tall * 0.16), vec3(p.x, p.y, z0 + tall * 0.78), Math.max(1.3, q * 0.15), hot, 6));
  }
  b.emitters.push({ at: vec3(0, 0, z0 + tall * 0.5), radiusMm: q * 3.4, colour: ENVELOPE.bulb, strength: 1 });
};
/** A cage of wires along an outline, and rings where they are tied. `lean`: how far round a folded top comes back down. */
const cage = (line: Line, count: number, mm: number, rings: Line, lean = 0): Extra => (b, { R, H }) => {
  const c = smooth(line);
  // A wire that folds over at its top comes back down to one side of itself.
  const from = lean ? c.reduce((best, [, z], i) => (z > c[best][1] ? i : best), 0) - 2 : c.length;
  for (let i = 0; i < count; i++) put(b, "shade.outside", tubePart(c.map(([r, z], k) => at3(r * R, (i * 360) / count + (k > from ? (lean * (k - from)) / (c.length - 1 - from) : 0), z * H)), mm, O, FRAME, { radialSegments: 6, tubularSegments: c.length * 2 }));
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
/** A solid drawn along a path that lies in one upright plane, oval where it is cut: `[across, deep]` at each step. */
const loft = (path: readonly Vec3[], deg: number, sizes: Line): Vec3[][] => path.map((p, i) => {
  const [q, t] = [path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]];
  const e = (deg * Math.PI) / 180;
  const out = (t.x - q.x) * Math.cos(e) + (t.y - q.y) * Math.sin(e);
  const l = Math.hypot(out, t.z - q.z) || 1;
  const [nr, nz] = [-(t.z - q.z) / l, out / l];
  const [w, d] = sizes[i];
  return Array.from({ length: 12 }, (_, k) => {
    const a = (k / 12) * 2 * Math.PI;
    const [u, v] = [Math.cos(a) * w, Math.sin(a) * d];
    return vec3(p.x - Math.sin(e) * u + Math.cos(e) * nr * v, p.y + Math.cos(e) * u + Math.sin(e) * nr * v, p.z + nz * v);
  });
});
/** The low cast foot of the bell lamps (16925, 16926): a stepped round plate on four short acanthus legs that bow out
 *  and end in square toes, overlapping leaves for an apron between them. `deg` turns it to the eye. */
const acanthusFoot = (deg: number): Extra => (b, { R, H }) => {
  const white: MaterialRef = { ...CAST, pattern: { kind: "worn", sizeMm: 130, colour: "#b79b78", colours: ["#e6dfd3", "#ddd5c7"] } };
  const soft: MaterialRef = { ...CAST, twoSided: true };
  const plate: [number, number][] = [[0.1, 0.044], [0.225, 0.046], [0.232, 0.052], [0.222, 0.058], [0.19, 0.06], [0.186, 0.066], [0.176, 0.07], [0.14, 0.072], [0.146, 0.077], [0.134, 0.081], [0.124, 0.083]];
  put(b, "base", fittedPart(lathe(plate.map(([r, z]) => ({ r: r * R, z: z * H })), O, white, { segments: 56 })));
  // The apron: a skirt in lobes, its hem arched between two legs.
  const n = 120;
  const rows = [0, 0.16, 0.34, 0.54, 0.76, 1].map((t) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * 360;
    const near = Math.abs(Math.cos((a * 2 * Math.PI) / 180)) ** 2;
    const lobe = Math.abs(Math.sin((a * 6 * Math.PI) / 180)) ** 0.7;
    const r = 0.2 + (0.095 + 0.05 * near) * Math.sin((t * Math.PI) / 2) + 0.014 * lobe * Math.sin(Math.PI * Math.min(1, t * 1.1));
    const hem = 0.012 + 0.012 * (1 - near) - 0.004 * lobe;
    return at3(r * R, a + deg, (0.05 + (hem - 0.05) * t ** 1.5) * H);
  }));
  put(b, "base", sheet(rows, soft, true));
  const leaf = (a: number, r0: number, z0: number, r1: number, z1: number, half: number, puff: number) => {
    const steps = 9;
    const rowsOf = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      const w = half * (0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.8))) * (1 - 0.82 * Math.max(0, (t - 0.72) / 0.28) ** 1.4) * (1 + 0.07 * Math.cos(t * 13));
      const r = r0 + (r1 - r0) * Math.sin((t * Math.PI) / 2);
      const z = z0 + (z1 - z0) * t ** 1.5;
      const tip = Math.max(0, (t - 0.8) / 0.2) ** 2 * 0.012;
      return [-1, -0.62, -0.2, 0, 0.2, 0.62, 1].map((u) => at3((r + puff * (1 - Math.abs(u) ** 1.6) * (u === 0 ? 0.62 : 1) + tip) * R, a + u * w, z * H));
    });
    put(b, "base", sheet(rowsOf, soft));
  };
  for (let i = 0; i < 4; i++) {
    const a = i * 90 + deg;
    const path = [[0.19, 0.049], [0.245, 0.05], [0.295, 0.045], [0.335, 0.034], [0.36, 0.022], [0.38, 0.012], [0.4, 0.008]].map(([r, z]) => at3(r * R, a, z * H));
    const k = R * 0.01;
    put(b, "base", sheet(loft(path, a, [[3.4, 1.4], [5.6, 2.2], [5.2, 2.4], [4.3, 2.3], [3.8, 2.2], [3.9, 2.2], [3.5, 1.8]].map(([w, d]) => [w * k, d * k] as const)), soft, true));
    // The toe: a square block, its front sloped.
    const e = (a * Math.PI) / 180;
    const block = (r: number, half: number, z: number) => [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([u, v]) => vec3((r + v * half) * R * Math.cos(e) - u * 0.043 * R * Math.sin(e), (r + v * half) * R * Math.sin(e) + u * 0.043 * R * Math.cos(e), z * H));
    put(b, "base", sheet([block(0.385, 0.045, 0), block(0.385, 0.045, 0.011), block(0.378, 0.034, 0.017), block(0.37, 0.004, 0.019)], soft, true));
    // Leaves: one down the leg's back, one to each side of it, and two that lap over the arch between two legs.
    leaf(a, 0.2, 0.056, 0.352, 0.036, 13, 0.012);
    for (const s of [-1, 1]) leaf(a + s * 22, 0.205, 0.053, 0.32, 0.016, 12, 0.018);
    leaf(a + 45, 0.21, 0.052, 0.3, 0.019, 11, 0.032);
    put(b, "base", sphere(R * 0.017, at3(0.262 * R, a + 45, 0.046 * H), CAST, 10));
  }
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
/** A bell sewn of flat panels, each in its own light: eight planes that meet on the seams, not one round skin. */
const panels = (from: readonly [number, number], to: readonly [number, number], via: Line, n: number, turn: number, cloth: (z0: number, z1: number) => MaterialRef, tones: readonly string[], edge: string): Extra => (b, { R, H }) => {
  const line = curveOf([[from[0], 0], ...via.map(([r, q]) => [r, q] as [number, number]), [to[0], 1]], 4).map(([r, q]) => [r * R, (from[1] + (to[1] - from[1]) * q) * H] as const);
  const m = cloth(from[1] * H, to[1] * H);
  for (let i = 0; i < n; i++) {
    const [a, c] = [(i * 360) / n + turn, ((i + 1) * 360) / n + turn];
    const rows = line.map(([r, z]) => { const [p, q] = [at3(r, a, z), at3(r, c, z)]; 
      // The frame's rings are round and the cloth is pulled flat between: half way from a plane to a round skin.
      return [0, 0.25, 0.5, 0.75, 1].map((t) => { const o = at3(r, a + (c - a) * t, z); return vec3((p.x + (q.x - p.x) * t) * 0.45 + o.x * 0.55, (p.y + (q.y - p.y) * t) * 0.45 + o.y * 0.55, z); });
    });
    for (const row of [rows[0], rows[rows.length - 1]]) put(b, "trim", tubePart(row, 2.6, O, { colour: edge, kind: "matte" }, { radialSegments: 6, tubularSegments: 8 }));
    put(b, "shade.outside", sheet(rows, tones.length ? { ...m, colour: tones[i % tones.length] } : m));
  }
  const z = ((from[1] + to[1]) / 2) * H;
  bulbInside(b, vec3(0, 0, z), 26);
  b.emitters.push({ at: vec3(0, 0, z), radiusMm: R * 0.7, colour: ENVELOPE.bulb, strength: 1 });
};
const BELL: Line = [[0.79, 0.16], [0.6, 0.44], [0.48, 0.74]];
/** Turned and painted white, the paint rubbed thin: a base like an urn, then lengths that swell at both ends. */
const RUBBED: MaterialRef = { ...CAST, pattern: { kind: "worn", sizeMm: 120, colour: "#d2c1a6", colours: ["#e4ddd1", "#ddd5c8"] } };
const ranch = (cloth: (z0: number, z1: number) => MaterialRef, tones: readonly string[], edge: string, seam: string): Trace => ({
  stand: [
    { m: RUBBED, line: [[0.136, 0.08], [0.134, 0.094], [0.128, 0.108], [0.1, 0.116], [0.088, 0.124], [0.098, 0.13], [0.084, 0.139], [0.098, 0.149], [0.078, 0.158], [0.076, 0.182], [0.09, 0.204]] },
    { m: RUBBED, line: [[0.09, 0.202], [0.108, 0.212], [0.088, 0.224], [0.108, 0.235], [0.09, 0.25], [0.074, 0.275], [0.074, 0.305], [0.088, 0.33], [0.106, 0.341], [0.086, 0.351], [0.104, 0.362], [0.086, 0.378], [0.074, 0.405], [0.076, 0.435], [0.09, 0.458], [0.108, 0.469], [0.086, 0.48], [0.102, 0.491], [0.082, 0.506], [0.078, 0.53], [0.094, 0.575], [0.09, 0.62]] },
  ],
  extra: all(acanthusFoot(64), panels([1, 0.58], [0.42, 1], BELL, 8, 22, cloth, tones, edge), seams([1, 0.58], [0.42, 1], BELL, 8, seam)),
});

/** The scrolls printed round a drum (46373), traced stroke by stroke off the photograph: one half of the motif, from the
 *  pair of bars to the great scroll at its end, set down four times, mirrored by turns. Shares of a quarter turn and of
 *  the shade's height. */
const SCROLLS: readonly { w: number; p: Line; twin?: number }[] = ([
  // The bar, and the spray it bends into.
  [1, [[25, 733], [26, 790], [25, 850], [40, 876], [62, 888], [84, 884]]], [1.5, [[22, 728], [29, 736], [25, 745]]],
  [1.1, [[50, 882], [44, 905], [50, 930], [46, 936]]], [0.9, [[60, 888], [76, 900], [100, 905], [118, 925]]],
  // The small upright scroll beside it.
  [1.2, [[100, 905], [104, 870], [96, 842], [80, 818], [62, 820], [60, 838], [72, 846]], 7], [1, [[84, 815], [92, 795], [82, 776]]], [1, [[74, 812], [66, 794], [84, 772]]],
  // The low scroll that hangs between them.
  [1.3, [[112, 870], [104, 920], [124, 962], [160, 982], [190, 972], [204, 944], [196, 918], [174, 912], [162, 928], [172, 942]], 8], [1, [[118, 885], [124, 925], [144, 955], [168, 964], [184, 950]]],
  [1, [[104, 960], [96, 985], [104, 1012]]], [1, [[118, 972], [100, 968], [92, 978]]], [0.9, [[150, 984], [140, 1000], [126, 1004]]],
  // The long stem up to the crown of the motif.
  [1.3, [[112, 900], [150, 890], [180, 868], [212, 826], [248, 798], [275, 785]], 8], [0.9, [[186, 866], [200, 846], [222, 850], [236, 868], [226, 888], [208, 884]]],
  [1, [[236, 866], [246, 890], [244, 915], [236, 935]]], [0.9, [[150, 890], [160, 872], [156, 856]]],
  // The crown: a curl with a flame over it.
  [1.3, [[275, 785], [246, 776], [224, 756], [226, 734], [244, 726], [262, 734], [260, 752], [244, 756]], 6], [1, [[240, 726], [244, 712], [238, 696]]], [0.9, [[228, 740], [234, 716], [238, 698]]],
  // The great scroll at the end, a stem within a stem.
  [1.5, [[275, 785], [318, 790], [356, 818], [376, 858], [380, 905], [366, 955], [334, 990], [296, 1003], [262, 994]], 9], [1.2, [[262, 840], [300, 842], [332, 862], [348, 896], [342, 938], [316, 968], [284, 972], [258, 950]], 7],
  [1.2, [[258, 952], [264, 920], [290, 884], [316, 878], [330, 896], [326, 920], [306, 930], [292, 918]], 6], [1, [[262, 842], [250, 866], [244, 895]]], [1, [[306, 930], [318, 944], [334, 940]]], [1, [[300, 880], [296, 862], [306, 856]]],
  // What it throws down.
  [1, [[262, 994], [246, 985], [240, 1000], [222, 1012], [200, 1008]]], [1, [[244, 940], [238, 965], [220, 990], [214, 1012]]], [0.9, [[256, 975], [250, 1000], [256, 1012]]], [1.1, [[330, 830], [318, 812], [322, 800]]], [1, [[366, 955], [352, 940], [350, 924]]],
] as const).map(([w, p, twin]) => ({ w, twin, p: p.map(([x, y]) => [Math.asin(Math.min(0.999, x / 397)) / (Math.PI / 2) * 1.1, (1115 - y) / 503] as const) }));
const leafScroll = (z0: number): Extra => (b, { R, H }) => {
  const ink: MaterialRef = { colour: "#6a5440", kind: "matte", twoSided: true };
  const at = (k: number, x: number, t: number): Vec3 => at3(R + 1.4, (k % 2 ? 90 * (k + 1) - 90 * x : 90 * k + 90 * x) + 98, (z0 + (1 - z0) * t) * H);
  const px = ((1 - z0) * H) / 503;
  const quarter = (Math.PI * R) / 2;
  for (let k = 0; k < 4; k++)
    for (const { w, p, twin } of SCROLLS) {
      const c = smooth(p, 4);
      // A pen's stroke: thin where it starts and ends, full between; a second, finer one runs inside a leafy stem.
      const stroke = (off: number, wide: number, from = 0) => {
        const rows = c.slice(from).map(([x, t], i, all) => {
          const [a, e] = [all[Math.max(0, i - 1)], all[Math.min(all.length - 1, i + 1)]];
          const [dx, dt] = [(e[0] - a[0]) * quarter, (e[1] - a[1]) * (1 - z0) * H];
          const l = Math.hypot(dx, dt) || 1;
          const u = i / (all.length - 1);
          const half = wide * px * (0.4 + 0.6 * Math.sin(Math.PI * u) ** 0.5) * (1 + 0.28 * Math.sin(i * 1.9));
          return [-1, 1].map((v) => at(k, x - ((dt / l) * (off * px + v * half)) / quarter, t + ((dx / l) * (off * px + v * half)) / ((1 - z0) * H)));
        });
        put(b, "trim", sheet(rows, ink));
      };
      stroke(0, 2.7 * w);
      if (!twin) continue;
      stroke(twin, 1.7, 2);
      // Short nicks across it, the veins of its leaf.
      for (let i = 3; i < c.length - 2; i += 3) {
        const [x, t] = c[i];
        const [nx, nt] = [c[i + 1][0] - c[i - 1][0], c[i + 1][1] - c[i - 1][1]];
        const l = Math.hypot(nx * quarter, nt * (1 - z0) * H) || 1;
        const to = [x - ((nt * (1 - z0) * H) / l) * ((twin * px) / quarter) + nx * 0.5, t + ((nx * quarter) / l) * ((twin * px) / ((1 - z0) * H)) + nt * 0.5];
        const d = 1.1 * px;
        put(b, "trim", sheet([[at(k, x, t - d / H), at(k, x, t + d / H)], [at(k, to[0], to[1] - d / H), at(k, to[0], to[1] + d / H)]], ink));
      }
    }
};

/** A net of soft six-sided rings round a dark pole, narrow at its foot and twice as wide at its top, the rings growing
 *  with it; its wires stand free at the top (46244). `r0`, `r1`: at the foot and at the top. */
const ringNet = (r0: number, r1: number, z0: number, z1: number, n: number, rows: number, m: MaterialRef): Extra => (b, { R, H }) => {
  const grow = r1 / r0 - 1;
  const up = (s: number) => (s + (grow * s * s) / 2) / (1 + grow / 2);
  const wide = (t: number) => r0 + (r1 - r0) * t;
  for (let i = 0; i < n * 2; i++) {
    const s = i % 2 ? -1 : 1;
    const pts = Array.from({ length: rows * 6 + 1 }, (_, j) => {
      const t = up(j / (rows * 6));
      // Square-shouldered waves: a wire runs by its neighbour, then swings over.
      const w = Math.tanh(2.1 * Math.cos((j / 6) * Math.PI)) / Math.tanh(2.1);
      return at3(wide(t) * R, ((i + 0.5 + s * 0.5 * w * 0.94) * 360) / (n * 2), (z0 + (z1 - z0) * t) * H);
    });
    put(b, "stem", tubePart(pts, 2, O, m, { radialSegments: 5, tubularSegments: rows * 8 }));
  }
  for (let i = 0; i < n * 2; i++) put(b, "stem", rod(at3(r1 * R, ((i + 0.5) * 180) / n, z1 * H), at3(r1 * 1.06 * R, ((i + 0.5) * 180) / n, (z1 + 0.018) * H), 2, m, 5));
};

/** Which way the first of the globe's stars looks. */
const STAR_TURN = 32;
/** A globe of mosaic glass, lit from inside (46235): three great eight-pointed stars round it, each a nest of white
 *  outlines laid in small beads with slanting lozenges between, splintered mirror glass in the field round them, and
 *  courses of small tiles over the poles. */
const crackled = (zc: number, r: number): Extra => (b, { R, H }) => {
  const q = r * R;
  // Blown a little wider than it is tall.
  const wide = q * 1.03;
  const c = vec3(0, 0, zc * H);
  const e1 = 1.2;
  const rad = Math.PI / 180;
  // The grout: pale, the light in it.
  put(b, "shade.outside", lathe(Array.from({ length: 29 }, (_, i) => { const e = -e1 + (i / 28) * 2 * e1; return { r: wide * 0.985 * Math.cos(e), z: q * 0.985 * Math.sin(e) }; }), c, { colour: "#f1d9b8", kind: "lit", hot: { colour: "#fff3e0", zMm: 0, mm: Math.round(q * 1.1) } }, { segments: 48 }));
  const on = (deg: number, e: number, k = 1): Vec3 => { const p = polar(wide * k * Math.cos(e), deg); return vec3(p.x, p.y, c.z + q * k * Math.sin(e)); };
  const rnd = seededBy(46235);
  const tile = (pts: readonly (readonly [number, number])[], colour: string, k = 1) => put(b, "shade.outside", sheet([[on(...pts[0], k), on(...pts[1], k)], [on(...pts[3], k), on(...pts[2], k)]], { colour, kind: "lit", twoSided: true }));
  const pole = 0.78;
  const [amber, pale] = [["#b8742c", "#d9a04a", "#94581c", "#ecc06c"], ["#fff6d8", "#ffe9b0", "#fffdf2", "#f7d48a"]];
  const pick = (list: readonly string[]) => list[Math.floor(rnd() * list.length)];
  const stars = [0, 1, 2].map((f) => f * 120 + STAR_TURN);
  // A star's edge, by the angle round its middle: a point at each eighth, a hollow between two. Degrees over the glass.
  const reach = (round: number) => {
    const t = Math.abs((((round / 45) % 1) + 1.5) % 1 - 0.5) * 2;
    const [tip, hollow] = [51, 33.5];
    // The corners are round: the beads run in a wave, not in a saw's teeth.
    const soft = t < 0.16 ? 0.08 + (t * t) / 0.32 : t > 0.84 ? 0.92 - ((1 - t) * (1 - t)) / 0.32 : t;
    return hollow + ((tip - hollow) * (soft - 0.08)) / 0.84;
  };
  /** From a star's own compass (how far from its middle, which way) to the globe. */
  const from = (mid: number, far: number, round: number): [number, number] => {
    const [d, w] = [far * rad, round * rad];
    const e = Math.asin(Math.sin(d) * Math.sin(w));
    return [mid + Math.atan2(Math.sin(d) * Math.cos(w), Math.cos(d)) / rad, e];
  };
  const inStar = (deg: number, e: number, more: number) => stars.some((mid) => {
    const a = (((deg - mid + 180) % 360) + 360) % 360 - 180;
    const [x, y, z] = [Math.cos(e) * Math.cos(a * rad), Math.cos(e) * Math.sin(a * rad), Math.sin(e)];
    return Math.acos(Math.max(-1, Math.min(1, x))) / rad < reach(Math.atan2(z, y) / rad) + more;
  });
  // Splinters, from a net of points thrown about.
  const [cols, rows] = [72, 24];
  const jog = Array.from({ length: rows + 1 }, () => Array.from({ length: cols }, () => [(rnd() - 0.5) * 0.85, (rnd() - 0.5) * 0.85]));
  const node = (i: number, j: number): [number, number] => { const [x, y] = jog[j][i % cols]; return [(i + x + (j % 2) * 0.5) * 5, (-1 + (2 * (j + y)) / rows) * pole]; };
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++)
    for (const t of j % 2 ? [[[i, j], [i + 1, j], [i + 1, j + 1]], [[i, j], [i + 1, j + 1], [i, j + 1]]] : [[[i, j], [i + 1, j], [i, j + 1]], [[i + 1, j], [i + 1, j + 1], [i, j + 1]]]) {
      const pts = t.map(([a, d]) => node(a, d));
      const [md, me] = [(pts[0][0] + pts[1][0] + pts[2][0]) / 3, (pts[0][1] + pts[1][1] + pts[2][1]) / 3];
      if (inStar(md, me, 1.6)) continue;
      const [p0, p1, p2] = pts.map(([d, e]): [number, number] => [md + (d - md) * 0.76, me + (e - me) * 0.76]);
      // Each splinter is a low pyramid of mirror glass: its three sides catch the light apart.
      const tip: [number, number] = [md + (rnd() - 0.5) * 1.2, me + (rnd() - 0.5) * 0.02];
      const dim = rnd() < 0.45;
      if (rnd() < 0.5) {
        tile([p0, p1, p2, p2], dim ? pick(amber) : pick(pale));
        continue;
      }
      for (const [u, v, face] of [[p0, p1, 0], [p1, p2, 1], [p2, p0, 2]] as const) tile([u, v, tip, tip], face === 0 ? pick(dim ? amber : pale) : face === 1 ? (dim ? "#94581c" : "#f7d48a") : dim ? "#ecc06c" : "#fffdf2");
    }
  // The stars, ring in ring. `[from, to, white]` as shares of the star's own reach.
  for (const mid of stars) for (const [k0, k1, white] of [[0.945, 1, 1], [0.885, 0.938, 1], [0.775, 0.868, 0], [0.7, 0.758, 1], [0.595, 0.685, 0], [0.525, 0.58, 1], [0.425, 0.51, 0], [0.36, 0.41, 1], [0.255, 0.345, 0], [0.19, 0.24, 1], [0.09, 0.175, 0]] as const) {
    const n = Math.max(8, Math.round(((k0 + k1) * (white ? 104 : 40)) / 8) * 8);
    for (let i = 0; i < n; i++) {
      const [a, w] = [(i * 360) / n, 360 / n];
      const lean = white ? 0 : w * 0.55;
      const [u, v] = [a + w * 0.06, a + w * (white ? 0.94 : 0.7)];
      const at = (k: number, o: number) => from(mid, reach(o) * k, o);
      tile([at(k0, u), at(k0, v), at(k1, v + lean), at(k1, u + lean)], white ? (k0 > 0.8 ? "#fffaf0" : "#fff3dc") : pick(rnd() < 0.82 ? amber : pale), 1.003);
    }
  }
  for (const mid of stars) for (let i = 0; i < 8; i++) tile([from(mid, 0.4, i * 45), from(mid, 3.6, i * 45 - 18), from(mid, 4.4, i * 45), from(mid, 3.6, i * 45 + 18)], "#fffaf0", 1.003);
  // Over the poles: small tiles in courses, mostly pale.
  for (const s of [-1, 1]) for (let j = 0; j < 8; j++) {
    const e = pole + 0.025 + j * 0.05;
    const n = Math.round((2 * Math.PI * Math.cos(e)) / 0.085);
    for (let i = 0; i < n; i++) {
      const [a, w] = [((i + (j % 2) * 0.5) * 360) / n, (360 / n) * (0.33 + rnd() * 0.1)];
      const lean = (rnd() - 0.5) * w;
      if (inStar(a, s * e, 1)) continue;
      tile([[a - w, s * (e - 0.019)], [a + w, s * (e - 0.019)], [a + w + lean, s * (e + 0.019)], [a - w + lean, s * (e + 0.019)]], pick(rnd() < 0.35 ? amber : pale));
    }
  }
  b.emitters.push({ at: c, radiusMm: q * 1.5, colour: ENVELOPE.bulb, strength: 1 });
};
const AGED = metalMaterial("#70502c");
/** The same brass cast in flowers, black down in them. */
const FLOWERED = chased(AGED, 62);
const PITCH: MaterialRef = { colour: "#120c07", kind: "matte" };
/** A ring of beads. */
const beads = (r: number, z: number, n: number, mm: number, m: MaterialRef, piece: PartKey = "base"): Extra => (b, { R, H }) => { for (let i = 0; i < n; i++) put(b, piece, sphere(mm, at3(r * R, (i * 360) / n, z * H), m, 10)); };

/** One pierced lantern of old brass on its own links, a long turned drop under it (34988). `top`: where it hangs from. */
const hangingLantern = (b: ItemBuild, x: number, top: number, r: number, h: number) => {
  const old = metalMaterial("#6b4c28");
  const z = (t: number) => top - h + t * h;
  const spin = (line: Line, piece: PartKey = "trim", m = old) => put(b, piece, lathe(smooth(line, 3).map(([q, t]) => ({ r: q * r, z: z(t) })), vec3(x, 0, 0), m, { segments: 36 }));
  // From the foot: a finial of balls, the cup, the broad belly, its collar, a small dome, a turned neck.
  spin([[0.01, 0], [0.05, 0.016], [0.035, 0.03], [0.06, 0.05], [0.09, 0.075], [0.07, 0.094], [0.13, 0.12], [0.1, 0.134], [0.14, 0.16], [0.1, 0.186], [0.17, 0.2], [0.22, 0.23], [0.2, 0.245], [0.23, 0.25]]);
  const pierced = (sizeMm: number): MaterialRef => ({ colour: "#3a2712", kind: "gloss", shine: "satin", twoSided: true, pattern: { kind: "openwork", motif: "arabesque", sizeMm, glow: "#ffd05c" } });
  const dotted = (sizeMm: number): MaterialRef => ({ ...pierced(sizeMm), pattern: { kind: "openwork", motif: "dots", sizeMm, glow: "#ffd05c" } });
  const shell = (line: Line, m: MaterialRef) => put(b, "shade.outside", fittedPart(lathe(smooth(line, 5).map(([q, t]) => ({ r: q * r, z: z(t) })), vec3(x, 0, 0), m, { segments: 64 })));
  shell([[0.23, 0.25], [0.33, 0.28], [0.39, 0.31], [0.38, 0.346]], dotted(r * 0.8));
  shell([[0.5, 0.358], [0.7, 0.381], [0.84, 0.414], [0.97, 0.46], [1, 0.518], [0.96, 0.577], [0.83, 0.629], [0.62, 0.668], [0.5, 0.687]], pierced((2 * Math.PI * r) / 4));
  shell([[0.4, 0.712], [0.35, 0.735], [0.25, 0.757], [0.18, 0.77]], dotted(r * 0.7));
  spin([[0.38, 0.344], [0.44, 0.347], [0.5, 0.353], [0.5, 0.36]]);
  spin([[0.51, 0.684], [0.53, 0.69], [0.44, 0.7], [0.45, 0.708], [0.4, 0.714]]);
  spin([[0.17, 0.768], [0.21, 0.79], [0.17, 0.818], [0.09, 0.83], [0.12, 0.85], [0.1, 0.876], [0.05, 0.899], [0.11, 0.915], [0.08, 0.935], [0.045, 0.95]]);
  for (let i = 0; i < 2; i++) put(b, "trim", torus(r * 0.05, r * 0.014, vec3(x, 0, z(0.962 + i * 0.024)), old, { tiltDeg: 90, segments: 18 }));
  const c = vec3(x, 0, z(0.49));
  for (const [dx, dy] of [[-0.2, -0.16], [0.2, -0.16], [0, 0.22]] as const) bulbInside(b, vec3(c.x + dx * r, dy * r, c.z), r * 0.15);
  b.emitters.push({ at: c, radiusMm: r * 1.2, colour: "#fff1c4", strength: 1.5 });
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
/** Old wood under thin white paint, pink where it is bare. */
const STONE = worn("#c9ab94", "#a07d66", 90);
const BRONZE = metalMaterial("#3a2b20");
export const PHOTO_LAMPS: Record<string, Trace> = {
  "16868": {
    stand: [{ m: CREAM, line: [[0.97, 0], [1, 0.008], [0.985, 0.02], [0.89, 0.044], [0.68, 0.067], [0.4, 0.082], [0.17, 0.088]] }],
    extra: all(cage([[0.15, 0.084], [0.18, 0.12], [0.27, 0.16], [0.2, 0.195], [0.26, 0.212], [0.38, 0.235], [0.34, 0.258], [0.22, 0.285], [0.19, 0.31], [0.26, 0.355], [0.42, 0.39], [0.43, 0.41], [0.32, 0.437], [0.24, 0.462], [0.3, 0.478], [0.43, 0.497], [0.38, 0.517], [0.24, 0.54], [0.19, 0.562], [0.22, 0.59], [0.4, 0.638], [0.64, 0.704], [0.81, 0.79], [0.88, 0.88], [0.875, 0.94], [0.82, 0.972], [0.74, 0.992], [0.64, 0.998]], 22, 2.3, [[0.64, 0.998], [0.185, 0.308], [0.19, 0.562]]), filamentBulb(0.675, 0.25, 0.165, CREAM, true)),
  },
  "16869": {
    stand: [
      { m: CREAM, hard: true, line: [[0.6, 0], [0.61, 0.006], [0.61, 0.036], [0.6, 0.042]] },
      { m: CREAM, line: [[0.6, 0.041], [0.61, 0.046], [0.57, 0.052], [0.55, 0.066], [0.46, 0.088], [0.35, 0.1], [0.34, 0.108], [0.24, 0.114], [0.16, 0.128], [0.15, 0.142], [0.19, 0.152], [0.19, 0.166]] },
    ],
    // Every wire folds over at the top and runs in, level, to the ring: the lamp ends in one flat rim.
    extra: all(cage([[0.17, 0.163], [0.18, 0.24], [0.22, 0.286], [0.34, 0.318], [0.36, 0.334], [0.27, 0.355], [0.19, 0.376], [0.22, 0.395], [0.33, 0.41], [0.47, 0.438], [0.53, 0.475], [0.68, 0.496], [0.86, 0.512], [0.89, 0.527], [0.85, 0.565], [0.76, 0.645], [0.71, 0.735], [0.75, 0.825], [0.87, 0.9], [0.955, 0.95], [0.995, 0.98], [0.985, 0.994], [0.93, 0.997], [0.78, 0.997]], 20, 2.4, [[0.78, 0.997], [0.19, 0.377]], 9), filamentBulb(0.475, 0.3, 0.165, CREAM), vineBand(0.61, 0.021, 0.014)),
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
  "16925": ranch(ivory("#f1e6d2", "#ffeabf"), [], "#f3ead9", "#e6d8ba"),
  "16926": ranch(lit("#dfa055", { kind: "worn", sizeMm: 330, colour: "#d99b52", colours: ["#e3a860", "#db9e55"] }), ["#d9984e", "#e6ae66"], "#b98548", "#b57f40"),
  "16929": { extra: wireBasket },
  "16932": { extra: milkBracket },
  "34988": {
    stand: [{ m: BRUSHED_BRASS, hard: true, line: [[0.3, 0], [0.3, 0.004], [0.28, 0.006], [0.07, 0.008], [0.06, 0.03], [0.045, 0.034], [0.045, 0.985]] }],
    extra: (b, { W, H }) => {
      const x = W * 0.325;
      for (const s of [-1, 1]) {
        put(b, "arm", tubePart([vec3(0, 0, H - 15), vec3(s * x * 0.45, 0, H - 15), vec3(s * (x - 48), 0, H - 15), vec3(s * (x - 14), 0, H - 26), vec3(s * x, 0, H - 62), vec3(s * x, 0, H * 0.88)], 13, O, BRUSHED_BRASS, { radialSegments: 12, tubularSegments: 48 }));
        hangingLantern(b, s * x, H * 0.915, W * 0.2, H * 0.52);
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
      { m: FLOWERED, lobes: [18, 0.055], line: [[0.86, 0.038], [0.92, 0.055], [0.86, 0.082], [0.72, 0.095]] },
      { m: AGED, lobes: [18, 0.03], line: [[0.7, 0.093], [0.66, 0.105], [0.46, 0.135], [0.28, 0.175], [0.19, 0.215]] },
      { m: AGED, line: [[0.19, 0.212], [0.25, 0.222], [0.25, 0.232], [0.13, 0.245], [0.17, 0.27], [0.17, 0.29], [0.11, 0.305], [0.15, 0.32], [0.1, 0.34], [0.14, 0.36], [0.2, 0.372]] },
      { m: FLOWERED, lobes: [14, 0.02], line: [[0.2, 0.37], [0.34, 0.385], [0.43, 0.41], [0.42, 0.432]] },
      { m: AGED, line: [[0.42, 0.43], [0.45, 0.438], [0.38, 0.446], [0.4, 0.456], [0.3, 0.46]] },
    ],
    extra: all(crackled(0.62, 0.97), beads(0.91, 0.058, 18, 5.2, AGED), beads(0.885, 0.072, 18, 3.4, PITCH), beads(0.4, 0.404, 9, 5, PITCH), beads(0.36, 0.392, 18, 2.6, AGED), beads(0.44, 0.421, 22, 2.2, AGED), beads(0.36, 0.835, 12, 3.2, AGED, "trim"), (b, { R, H }) => {
      const cap = (line: Line, lobes?: number) => put(b, "trim", turned(smooth(line, 3), R, H, O, AGED, 40, lobes ? { count: lobes, depthMm: R * 0.02 } : undefined));
      cap([[0.34, 0.788], [0.42, 0.795], [0.42, 0.806], [0.36, 0.812]]);
      cap([[0.36, 0.81], [0.43, 0.826], [0.42, 0.85], [0.3, 0.872], [0.24, 0.878]], 12);
      cap([[0.25, 0.875], [0.27, 0.884], [0.22, 0.892], [0.16, 0.915], [0.1, 0.93], [0.13, 0.938], [0.06, 0.948], [0.1, 0.96], [0.05, 0.972], [0.05, 0.98], [0.01, 1]]);
    }),
  },
  "46244": {
    stand: [
      { m: BRONZE, line: [[0.46, 0], [0.48, 0.006], [0.48, 0.018], [0.42, 0.024], [0.43, 0.034], [0.35, 0.04], [0.36, 0.05], [0.28, 0.056], [0.26, 0.066], [0.05, 0.07]] },
      { m: BRONZE, hard: true, line: [[0.035, 0.066], [0.035, 0.9]] },
    ],
    shade: { from: [1, 0.815], to: [1, 1], cloth: lit("#fbf3e4", LINEN), trim: ["#e8d9c0", 3] },
    extra: ringNet(0.17, 0.36, 0.066, 0.788, 8, 30, BRONZE),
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
      { m: STONE, line: [[0.18, 0.243], [0.25, 0.27], [0.295, 0.315], [0.31, 0.365], [0.32, 0.372], [0.32, 0.384], [0.28, 0.39], [0.285, 0.402], [0.245, 0.418], [0.18, 0.45], [0.135, 0.495], [0.122, 0.535], [0.165, 0.542], [0.165, 0.553], [0.13, 0.56], [0.14, 0.58], [0.19, 0.595], [0.23, 0.608], [0.235, 0.62], [0.07, 0.622]] },
      { m: { colour: "#19191b", kind: "gloss", shine: "satin" }, hard: true, line: [[0.07, 0.62], [0.07, 0.68]] },
    ],
    shade: { from: [1, 0.655], to: [1, 1], cloth: { colour: "#bea28c", kind: "matte", twoSided: true, pattern: LINEN }, trim: ["#c2a791", 2.6] },
    lamp: 0,
    extra: leafScroll(0.655),
  },
};

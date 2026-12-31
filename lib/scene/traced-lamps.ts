// TABLE AND FLOOR LAMPS traced from their own photographs, as data: the outline of what stands (r in half the
// lamp's width, z in its height), what each stretch is made of, and the shade over it. A lamp of the usual kind is
// one entry here; what no outline says (a wire cage, a facet shade) is an `extra`.
// Long form: docs/decisions/scene-3d.md "A surface has a craft".
//
// PURE — no three. Run: npm run check:scene-craft
import type { PatternColour } from "@/lib/catalog/finish";
import type { PartKey } from "@/lib/catalog/part-registry";
import { rod } from "./cage";
import { fringe } from "./cloth-shades";
import type { ItemBuild } from "./collect";
import { WIRE_KEY } from "./crystal-skin";
import { seededBy } from "./craft";
import { turned } from "./crystal-arms";
import { acanthus } from "./lanterns";
import { bulbThrough, ENVELOPE, metalMaterial } from "./materials";
import { fittedPart } from "./pattern";
import { addEdisonBulb, BLACK_M, box, bulbInside, cyl, lathe, polar, sphere, torus, tubePart } from "./pendant-kit";
import { curveOf } from "./renaissance";
import { petal } from "./woven-shades";
import { type MaterialRef, type Part, type ScenePattern, tagged, vec3, type Vec3 } from "./types";

export interface LampRoom {
  R: number;
  H: number;
  W: number;
  D: number;
  /** How high a wall lamp hangs, mm. */
  mount: number;
}
type Line = readonly (readonly [number, number])[];
type Extra = (b: ItemBuild, room: LampRoom) => void;
interface Stretch {
  line: Line;
  m: MaterialRef;
  /** Straight from point to point (a ring, a block), not a curve. */
  hard?: true;
  /** Square, its flats to the front. */
  square?: true;
  flutes?: readonly [count: number, depth: number];
}
interface Shade {
  /** Bottom and top: its half-width and its height. */
  from: readonly [number, number];
  to: readonly [number, number];
  cloth: MaterialRef | ((z0: number, z1: number, R: number) => MaterialRef);
  /** The points between, for a bell or a dome (`t` 0–1 up it). */
  via?: Line;
  /** Its edges' colour, and how thick, mm. */
  trim?: readonly [colour: string, mm: number, metal?: true];
  /** An opaque shade's lining. */
  inside?: string;
  square?: true;
  gores?: readonly [count: number, colour: string];
}
interface Trace {
  stand?: Stretch[];
  shade?: Shade;
  extra?: Extra;
}

const O = vec3(0, 0, 0);
const at3 = (r: number, deg: number, z: number): Vec3 => {
  const p = polar(r, deg);
  return vec3(p.x, p.y, z);
};

// ── what they are made of ───────────────────────────────────────────────────────────────────────
const worn = (colour: string, under: PatternColour, sizeMm: number, kind: "matte" | "gloss" = "matte"): MaterialRef => ({ colour, kind, pattern: { kind: "worn", sizeMm, colour: under } });
const painted = (colour: string, ink: PatternColour, sizeMm: number, full?: true): MaterialRef => ({ colour, kind: "gloss", pattern: { kind: "vines", sizeMm, colour: ink, ...(full ? { full } : {}) } });
const BRASS = metalMaterial("#c39243");
const BLACK: MaterialRef = { colour: "#19191b", kind: "gloss", shine: "satin" };
const IVORY: MaterialRef = { colour: "#ded4c0", kind: "gloss", shine: "satin" };
const WHITE: MaterialRef = { colour: "#d6d3cc", kind: "gloss", shine: "satin" };
const wood = (colour: string): MaterialRef => ({ colour, kind: "matte", texture: "timber" });

const glowing = (colour: string, pattern?: ScenePattern) => (z0: number, z1: number): MaterialRef => bulbThrough({ colour, kind: "lit", twoSided: true, ...(pattern ? { pattern } : {}) }, z0, z1);
const linen = (colour = "#f1e4cb") => glowing(colour, { kind: "linen", fine: true });
const pleats = (colour: string, k: number) => (z0: number, z1: number, R: number) => glowing(colour, { kind: "pleats", sizeMm: Math.max(5, Math.round(R * k)) })(z0, z1);
const dark = (colour = "#17171a"): MaterialRef => ({ colour, kind: "fabric", twoSided: true });

// ── turned posts ────────────────────────────────────────────────────────────────────────────────
/** A classic turned post between two heights, `w` its widest swell. */
const post = (z0: number, z1: number, w: number, m: MaterialRef): Stretch => ({
  m,
  line: ([[0.62, 0], [0.42, 0.05], [0.72, 0.1], [0.5, 0.14], [0.8, 0.24], [1, 0.34], [0.78, 0.44], [0.42, 0.52], [0.66, 0.55], [0.4, 0.58], [0.56, 0.66], [0.72, 0.73], [0.46, 0.82], [0.36, 0.88], [0.6, 0.91], [0.34, 0.94], [0.36, 1]] as const).map(([r, t]) => [r * w, z0 + (z1 - z0) * t] as const),
});
/** Long and thin, a ring here and there (a floor lamp's). */
const pole = (z0: number, z1: number, w: number, m: MaterialRef): Stretch => ({
  m,
  line: ([[1, 0], [0.62, 0.04], [0.95, 0.07], [0.6, 0.1], [0.66, 0.2], [0.9, 0.42], [0.92, 0.5], [0.6, 0.55], [1, 0.58], [0.6, 0.61], [0.54, 0.7], [0.95, 0.82], [1, 0.88], [0.5, 0.93], [0.8, 0.95], [0.5, 1]] as const).map(([r, t]) => [r * w, z0 + (z1 - z0) * t] as const),
});
/** A round foot, spread and stepped, up to the post's `w`. */
const foot = (r: number, h: number, w: number, m: MaterialRef): Stretch => ({ m, line: [[r, 0], [r, h * 0.16], [r * 0.94, h * 0.26], [r * 0.84, h * 0.36], [r * 0.62, h * 0.5], [Math.max(w * 1.2, r * 0.36), h * 0.72], [w, h]] });
const disc = (r: number, h: number, m: MaterialRef = BLACK): Stretch => ({ m, hard: true, line: [[r * 0.97, 0], [r, h * 0.2], [r, h * 0.86], [r * 0.96, h], [0.01, h]] });
/** The black socket between a jar and its shade. */
const neck = (z0: number, z1: number, m: MaterialRef = BLACK, r = 0.075): Stretch => ({ m, hard: true, line: [[r * 1.7, z0], [r * 1.7, z0 + 0.012], [r, z0 + 0.016], [r, z1 - 0.03], [r * 1.5, z1 - 0.026], [r * 1.5, z1]] });
/** A foot cast in scrolls: four toes under a leafed dome (16921, 16924, 16925, 46369). */
const scrollFoot = (r: number, h: number, m: MaterialRef): Extra => (b, { R, H }) => {
  for (let i = 0; i < 4; i++) {
    const a = i * 90 + 45;
    const p = (q: number, z: number) => at3(q * r * R, a, z * h * H);
    b.parts.push(tagged("base", tubePart([p(0.25, 0.92), p(0.55, 0.78), p(0.82, 0.42), p(0.98, 0.2), p(1.08, 0.3), p(0.98, 0.42), p(0.9, 0.3)], r * R * 0.12, O, m, { radialSegments: 8, tubularSegments: 28 })));
    b.parts.push(tagged("base", sphere(r * R * 0.13, p(0.99, 0.13), m, 12)));
  }
  // The leafed dome the toes come out of.
  b.parts.push(tagged("base", turned(curveOf([[0.86, 0.3], [0.82, 0.42], [0.6, 0.6], [0.34, 0.8], [0.2, 1]], 3), r * R, h * H, O, m, 48, { count: 8, depthMm: r * R * 0.09 })));
  acanthus(b, r * R * 0.18, h * H * 1.02, 8, r * R * 0.85, r * R * 0.2, -56, { ...m, twoSided: true }, "base");
};
/** A small loop handle at a jar's shoulder, its mirror across. */
const handles = (line: Line, thick: number, m: MaterialRef): Extra => (b, { R, H }) => {
  for (const s of [0, 180]) b.parts.push(tagged("base", tubePart(line.map(([r, z]) => at3(r * R, s, z * H)), thick * R, O, m, { radialSegments: 8, tubularSegments: 24 })));
};
/** Wires laid along an outline, all round. */
const wires = (line: Line, count: number, mm: number, m: MaterialRef, piece: PartKey, twistDeg = 0): Extra => (b, { R, H }) => {
  const c = curveOf(line.map(([r, z]) => [r, z] as [number, number]), 4);
  for (let i = 0; i < count; i++) b.parts.push(tagged(piece, tubePart(c.map(([r, z], j) => at3(r * R, (i * 360) / count + (twistDeg * j) / (c.length - 1), z * H)), mm, O, m, { radialSegments: 5, tubularSegments: Math.max(18, c.length) })));
};
const all = (...xs: Extra[]): Extra => (b, room) => xs.forEach((x) => x(b, room));
const bareBulb = (z: number, r: number, m: MaterialRef = BLACK_M): Extra => (b, { R, H }) => {
  addEdisonBulb(b, 0, 0, z * H, r * R, m);
};
/** A shade folded from card: long triangles, one point up and one down by turns (45515, 46019). */
const facets = (r0: number, r1: number, z0: number, n: number): Extra => (b, { R, H }) => {
  const down = (i: number) => at3(r0 * R, (i * 360) / n, z0 * H);
  const up = (i: number) => at3(r1 * R, ((i + 0.5) * 360) / n, H);
  const card: MaterialRef = { colour: "#1b1b1e", kind: "gloss", shine: "satin", twoSided: true };
  for (let i = 0; i < n; i++) {
    for (const [p, q, s] of [[down(i), up(i), up(i - 1)], [down(i), down(i + 1), up(i)]] as const) {
      const mid = vec3((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
      b.parts.push(tagged("shade.outside", { shape: "sheet", facing: "own", rows: [[p, p], [mid, s], [q, s]], at: O, material: card } as Part));
    }
    b.parts.push(tagged("shade.outside", rod(down(i), up(i), 1.4, { colour: "#2a2a2d", kind: "matte" }, 4)), tagged("shade.outside", rod(down(i + 1), up(i), 1.4, { colour: "#2a2a2d", kind: "matte" }, 4)));
  }
  const ring = (r: number, z: number, turn: number) => Array.from({ length: n }, (_, i) => at3(r * R, ((i + turn) * 360) / n, z * H));
  for (const [r, z, t] of [[r0, z0, 0], [r1, 1, 0.5]] as const) {
    const p = ring(r, z, t);
    p.forEach((q, i) => b.parts.push(tagged("trim", rod(q, p[(i + 1) % n], 2, BRASS, 5))));
  }
  b.parts.push(tagged("shade.inside", lathe([{ r: r0 * R * 0.93, z: z0 * H + 3 }, { r: r1 * R * 0.9, z: H - 3 }], O, { colour: "#d29a3c", kind: "lit", side: "back" }, { segments: n })));
};
/** Black waves down a drum between two chrome bands (16918). */
const zebra = (r0: number, r1: number, z0: number): Extra => (b, { R, H }) => {
  const n = 18;
  const [a, c] = [z0 * H, H];
  const band = (c - a) * 0.075;
  for (let i = 0; i < n; i++) {
    const rows = Array.from({ length: 17 }, (_, j) => {
      const t = j / 16;
      const z = a + band + (c - a - 2 * band) * t;
      const r = (r0 + ((r1 - r0) * (z - a)) / (c - a)) * R + 1.5;
      return [-1, -0.33, 0.33, 1].map((u) => at3(r, (i + 0.27 * u) * (360 / n) + 9 * Math.sin(t * Math.PI * 2 + 0.6), z));
    });
    b.parts.push(tagged("shade.outside", { shape: "sheet", facing: "own", rows, at: O, material: { colour: "#151516", kind: "fabric", twoSided: true } } as Part));
  }
  const chrome = metalMaterial("#c9ccd1");
  const k = ((r1 - r0) * R * band) / (c - a);
  b.parts.push(tagged("trim", cyl(r0 * R + 2, band, vec3(0, 0, a), chrome, r0 * R + 2 + k, 64)), tagged("trim", cyl(r1 * R + 2 - k, band, vec3(0, 0, c - band), chrome, r1 * R + 2, 64)));
};
/** A dome's hem in scallops, a panel to each (46382, 46383, 46744). */
const scallops = (o: { n: number; line: Line; dip: number; cloth: (z0: number, z1: number) => MaterialRef; rib: MaterialRef; ribMm: number; puff?: number; ruffle?: number }): Extra => (b, { R, H }) => {
  const c = curveOf(o.line.map(([r, z]) => [r, z] as [number, number]), 4);
  const z0 = c[0][1] * H;
  const m = o.cloth(z0, c[c.length - 1][1] * H);
  for (let i = 0; i < o.n; i++) {
    const deg = (u: number) => ((i + u) * 360) / o.n;
    const rows = c.map(([r, z], j) => Array.from({ length: 9 }, (_, k) => {
      const u = k / 8;
      const arch = Math.sin(u * Math.PI);
      const hem = Math.max(0, 1 - j / (c.length * 0.4));
      return at3(r * R * (1 + (o.puff ?? 0) * arch * Math.sin((Math.PI * (j + 2)) / (c.length + 3))), deg(u), z * H - o.dip * H * hem * arch);
    }));
    b.parts.push(tagged("shade.outside", { shape: "sheet", facing: "own", rows, at: O, material: m } as Part));
    b.parts.push(tagged("trim", tubePart(rows.map((q) => q[0]), o.ribMm, O, o.rib, { radialSegments: 5 })), tagged("trim", tubePart(rows[0], o.ribMm, O, o.rib, { radialSegments: 5, tubularSegments: 16 })));
    // A frill gathered along the hem.
    if (o.ruffle) {
      const frill = [0, 0.5, 1].map((t) => Array.from({ length: 33 }, (_, k) => {
        const u = k / 32;
        const p = polar(c[0][0] * R * (1 + 0.035 * t * Math.sin(k * 1.9)), deg(u));
        return vec3(p.x, p.y, z0 - o.dip * H * Math.sin(u * Math.PI) - o.ruffle! * H * t);
      }));
      b.parts.push(tagged("fringe", { shape: "sheet", facing: "own", rows: frill, at: O, material: m } as Part));
    }
  }
};

// ── the lamps ───────────────────────────────────────────────────────────────────────────────────
const LIME = (size: number) => worn("#b3a78f", "#5e3d22", size);
const TRACES: Record<string, Trace> = {
  // Jars of worn glaze and lime.
  "45477": { stand: [disc(0.42, 0.055), { m: worn("#7c775a", "#45290f", 230, "gloss"), line: [[0.36, 0.055], [0.38, 0.075], [0.56, 0.17], [0.76, 0.27], [0.8, 0.32], [0.7, 0.38], [0.42, 0.435], [0.31, 0.455], [0.32, 0.475], [0.39, 0.495], [0.36, 0.505], [0.1, 0.5]] }, neck(0.49, 0.64)], shade: { from: [1, 0.62], to: [0.45, 1], cloth: linen("#efe2c8") } },
  "45478": { stand: [disc(0.4, 0.05), { m: worn("#54412c", "#241b11", 260), line: [[0.32, 0.05], [0.34, 0.07], [0.5, 0.18], [0.6, 0.3], [0.56, 0.38], [0.38, 0.42], [0.33, 0.43], [0.35, 0.455], [0.34, 0.51], [0.3, 0.53], [0.09, 0.525]] }, neck(0.52, 0.65)], shade: { from: [1, 0.63], to: [0.45, 1], cloth: linen("#dcc08e") } },
  "45479": { stand: [disc(0.42, 0.045), { m: worn("#5e412b", "#20160f", 300), line: [[0.34, 0.045], [0.4, 0.09], [0.56, 0.2], [0.62, 0.32], [0.56, 0.43], [0.36, 0.5], [0.25, 0.52], [0.3, 0.545], [0.27, 0.55], [0.08, 0.545]] }, neck(0.54, 0.62)], shade: { from: [1, 0.6], to: [0.6, 1], cloth: linen("#e0c691") } },
  "45476": { stand: [disc(0.36, 0.03), { m: worn("#b5b0a2", "#6b655a", 220), line: [[0.32, 0.03], [0.34, 0.06], [0.48, 0.2], [0.61, 0.34], [0.58, 0.43], [0.4, 0.49], [0.3, 0.51], [0.35, 0.53], [0.32, 0.54], [0.09, 0.535]] }, neck(0.53, 0.66)], shade: { from: [1, 0.64], to: [0.44, 1], cloth: linen("#efe4cd") } },
  "45480": { stand: [{ m: worn("#b0aa9c", "#5b554a", 200), line: [[0.27, 0], [0.3, 0.02], [0.38, 0.14], [0.45, 0.3], [0.45, 0.39], [0.36, 0.46], [0.24, 0.5], [0.22, 0.56], [0.27, 0.61], [0.3, 0.62], [0.27, 0.625], [0.08, 0.62]] }, neck(0.6, 0.66)], shade: { from: [1, 0.645], to: [0.43, 1], cloth: linen("#ead9b8") }, extra: handles([[0.26, 0.615], [0.42, 0.62], [0.46, 0.6], [0.45, 0.5], [0.42, 0.41]], 0.035, worn("#b0aa9c", "#5b554a", 200)) },
  "45503": { stand: [disc(0.52, 0.055), { m: LIME(260), line: [[0.44, 0.055], [0.48, 0.08], [0.6, 0.2], [0.63, 0.32], [0.58, 0.46], [0.42, 0.55], [0.27, 0.58], [0.25, 0.6], [0.09, 0.6]] }, neck(0.59, 0.71)], shade: { from: [1, 0.69], to: [0.46, 1], cloth: linen("#f1e3c8") } },
  "45504": { stand: [disc(0.44, 0.05), { m: LIME(240), line: [[0.36, 0.05], [0.36, 0.08], [0.48, 0.13], [0.65, 0.24], [0.67, 0.31], [0.6, 0.41], [0.4, 0.48], [0.26, 0.5], [0.27, 0.53], [0.25, 0.54], [0.09, 0.54]] }, neck(0.53, 0.67)], shade: { from: [1, 0.65], to: [0.44, 1], cloth: linen("#f1e3c8") } },
  "45505": { stand: [disc(0.52, 0.055), { m: LIME(250), line: [[0.44, 0.055], [0.5, 0.08], [0.7, 0.18], [0.78, 0.29], [0.72, 0.41], [0.5, 0.5], [0.27, 0.53], [0.24, 0.56], [0.28, 0.59], [0.26, 0.6], [0.09, 0.595]] }, neck(0.59, 0.71)], shade: { from: [1, 0.69], to: [0.43, 1], cloth: linen("#f1e3c8") }, extra: handles([[0.44, 0.52], [0.6, 0.545], [0.68, 0.52], [0.66, 0.46]], 0.04, LIME(250)) },
  "45472": { stand: [{ m: { colour: "#1c1b1c", kind: "gloss", shine: "satin", pattern: { kind: "dots", colours: ["#1b1a1b", "#2a2523"], dotMm: 7, gapMm: 4 } }, line: [[0.28, 0], [0.3, 0.035], [0.3, 0.06], [0.52, 0.13], [0.8, 0.25], [0.84, 0.31], [0.74, 0.41], [0.42, 0.52], [0.18, 0.56], [0.17, 0.585], [0.21, 0.6], [0.08, 0.6]] }, neck(0.59, 0.65)], shade: { from: [1, 0.63], to: [0.83, 1], cloth: dark(), inside: "#c98f3a", trim: ["#c39243", 4, true] } },
  // Painted porcelain.
  "45500": { stand: [disc(0.47, 0.045), { m: painted("#cbc4a4", "#8a5826", 210), line: [[0.4, 0.045], [0.42, 0.07], [0.52, 0.2], [0.63, 0.37], [0.61, 0.47], [0.46, 0.53], [0.32, 0.545], [0.32, 0.58]] }, { m: { colour: "#c8c0a0", kind: "gloss" }, line: [[0.4, 0.58], [0.41, 0.592], [0.34, 0.6], [0.32, 0.63], [0.16, 0.66], [0.1, 0.665], [0.1, 0.69]] }, neck(0.67, 0.72)], shade: { from: [1, 0.7], to: [0.42, 1], cloth: linen("#f3e8d0") } },
  "45501": { stand: [{ m: BRASS, line: [[0.42, 0], [0.42, 0.012], [0.36, 0.025], [0.32, 0.06], [0.34, 0.075]] }, { m: painted("#cdd4e0", "#14308a", 150, true), line: [[0.34, 0.075], [0.36, 0.1], [0.44, 0.26], [0.51, 0.39], [0.48, 0.45], [0.31, 0.49], [0.28, 0.52], [0.34, 0.555], [0.33, 0.56], [0.1, 0.56]] }, { m: BRASS, line: [[0.2, 0.555], [0.2, 0.57], [0.09, 0.58], [0.14, 0.61], [0.07, 0.63], [0.07, 0.67]] }], shade: { from: [1, 0.65], to: [0.4, 1], cloth: glowing("#e6ebf4", { kind: "vines", sizeMm: 200, colour: "#0f2f96", full: true }) } },
  "45502": { stand: [{ m: BRASS, line: [[0.44, 0], [0.44, 0.012], [0.37, 0.025], [0.33, 0.055], [0.35, 0.07]] }, { m: painted("#cdd4e0", "#14308a", 170, true), line: [[0.35, 0.07], [0.36, 0.1], [0.45, 0.22], [0.52, 0.35], [0.48, 0.42], [0.3, 0.46], [0.26, 0.475]] }, { m: painted("#cdd4e0", "#14308a", 120, true), line: [[0.3, 0.475], [0.31, 0.485], [0.25, 0.5], [0.22, 0.53], [0.11, 0.55], [0.08, 0.555]] }, { m: BRASS, line: [[0.12, 0.55], [0.12, 0.565], [0.07, 0.575], [0.11, 0.6], [0.06, 0.61], [0.06, 0.63]] }], shade: { from: [1, 0.61], to: [0.42, 1], cloth: glowing("#e6ebf4", { kind: "vines", sizeMm: 260, colour: "#0f2f96", full: true }) } },
  "46373": { stand: [{ m: LIME(300), square: true, hard: true, line: [[0.36, 0], [0.36, 0.09], [0.3, 0.1], [0.01, 0.1]] }, { m: worn("#b8ae9c", "#7d6850", 260), line: [[0.3, 0.1], [0.32, 0.12], [0.18, 0.15], [0.14, 0.19], [0.24, 0.21], [0.14, 0.23], [0.28, 0.3], [0.33, 0.37], [0.31, 0.41], [0.35, 0.42], [0.35, 0.435], [0.22, 0.45], [0.16, 0.5], [0.15, 0.58], [0.24, 0.6], [0.24, 0.62], [0.08, 0.625]] }, neck(0.62, 0.67)], shade: { from: [1, 0.65], to: [1, 1], cloth: linen("#dcc9ae") }, extra: (b, { R, H }) => { b.parts.push(fittedPart(tagged("trim", lathe([{ r: R + 1.2, z: H * 0.77 }, { r: R + 1.2, z: H * 0.93 }], O, bulbThrough({ colour: "#dcc9ae", kind: "lit", twoSided: true, pattern: { kind: "vines", sizeMm: Math.round(H * 0.16), colour: "#8a6a4a" } }, H * 0.65, H), { segments: 72 })))); } },
  // Stone, card and metal.
  "45471": { stand: [{ m: { colour: "#252527", kind: "matte" }, flutes: [8, 0.05], line: [[0.46, 0], [0.54, 0.02], [0.59, 0.14], [0.6, 0.36], [0.55, 0.47], [0.4, 0.525], [0.1, 0.53]] }, neck(0.52, 0.6, metalMaterial("#7a4a34"))], shade: { from: [1, 0.58], to: [0.6, 1], cloth: glowing("#1b1918", { kind: "stripes", colours: ["#121112", "#1d1b1a", "#6a4a2a"], widthsMm: [9, 5, 5], direction: "along" }), trim: ["#141415", 4] } },
  "45495": { stand: [{ m: { colour: "#1d1d1f", kind: "matte" }, line: [[0.29, 0], [0.29, 0.09], [0.26, 0.1]], hard: true }, { m: BLACK, hard: true, line: Array.from({ length: 9 }, (_, i) => { const z = 0.1 + i * 0.047; const r = 0.47 - i * 0.012; return [[0.26, z], [r - 0.02, z + 0.008], [r, z + 0.013], [r, z + 0.018], [0.28, z + 0.03], [0.26, z + 0.046]] as [number, number][]; }).flat() }, neck(0.52, 0.66, BRASS, 0.06)], shade: { from: [1, 0.64], to: [1, 1], cloth: { colour: "#1c1d20", kind: "gloss", shine: "satin", twoSided: true }, inside: "#d9b06a" } },
  "45515": { stand: [disc(0.64, 0.035), { m: BLACK, hard: true, line: [[0.24, 0.035], [0.24, 0.53], [0.01, 0.53]] }, { m: BRASS, hard: true, line: [[0.05, 0.6], [0.05, 0.7]] }], extra: all(facets(1, 0.68, 0.68, 8), (b, { R, H }) => { const [w, z0, z1] = [0.29 * R, 0.035 * H, 0.6 * H]; for (const s of [-1, 1]) b.parts.push(tagged("base", box(7, 7, z1 - z0, vec3(s * w, 0, z0), BRASS))); b.parts.push(tagged("base", box(2 * w + 7, 7, 7, vec3(0, 0, z1 - 7), BRASS))); }) },
  "46019": { stand: [{ m: BRASS, hard: true, line: [[0.42, 0], [0.42, 0.03], [0.38, 0.035]] }, { m: { ...metalMaterial("#b8862f"), pattern: { kind: "dots", colours: ["#b8862f", "#dcb05a"], dotMm: 9, gapMm: 4 } }, line: [[0.38, 0.035], [0.44, 0.08], [0.66, 0.2], [0.8, 0.33], [0.76, 0.42], [0.5, 0.48], [0.36, 0.5], [0.34, 0.54], [0.4, 0.57], [0.1, 0.57]] }, neck(0.56, 0.62, BRASS)], extra: facets(1, 0.66, 0.6, 7) },
  "46202": { stand: [disc(0.52, 0.04), { m: { colour: "#2a2a2c", kind: "matte" }, line: [[0.38, 0.04], [0.5, 0.14], [0.6, 0.25], [0.58, 0.34], [0.46, 0.44], [0.38, 0.485], [0.08, 0.49]] }, neck(0.49, 0.66)], shade: { from: [1, 0.64], to: [1, 1], cloth: linen("#f4e6d4") }, extra: (b, { R, H }) => {
    // Prisms in courses: a white face and a black one, each course turned half a block.
    const rows = [[0.05, 0.5], [0.135, 0.62], [0.225, 0.7], [0.315, 0.68], [0.4, 0.57]] as const;
    rows.forEach(([z, r], j) => {
      const [n, h] = [13, 0.083 * H];
      for (let i = 0; i < n; i++) {
        const a = ((i + (j % 2) * 0.5) * 360) / n;
        const w = 180 / n;
        const next = rows[j + 1]?.[1] ?? 0.46;
        const p = (d: number, t: number, out: number) => at3((r + (next - r) * t) * R * out, a + d, z * H + h * t);
        for (const [from, to, colour] of [[-w * 0.94, w * 0.2, "#e4ded2"], [w * 0.2, w * 0.94, "#161617"]] as const) {
          const [q, s] = [from < 0 ? 0.93 : 1.05, from < 0 ? 1.05 : 0.93];
          b.parts.push(tagged("base", { shape: "sheet", facing: "own", rows: [[p(from, 0, q), p(to, 0, s)], [p(from, 1, q), p(to, 1, s)]], at: O, material: { colour, kind: "matte", twoSided: true } } as Part));
        }
      }
    });
  } },
  "46378": { stand: [disc(0.54, 0.065), { m: { colour: "#ece3bf", kind: "fabric", pattern: { kind: "stripes", colours: ["#2c2b2c", "#ece3bf"], widthsMm: [26, 26], direction: "along" } }, hard: true, line: [[0.43, 0.065], [0.4, 0.54]] }], shade: { from: [1, 0.53], to: [1, 1], cloth: glowing("#efe6c4", { kind: "stripes", colours: ["#2c2b2c", "#efe6c4"], widthsMm: [36, 36], direction: "along" }) } },
  // Domes of cloth and of milk glass.
  "46382": { stand: [foot(0.4, 0.1, 0.07, metalMaterial("#b7a68c")), { m: metalMaterial("#b7a68c"), hard: true, line: [[0.045, 0.09], [0.045, 0.6]] }], extra: all(scallops({ n: 10, line: [[1, 0.47], [0.97, 0.6], [0.84, 0.78], [0.58, 0.92], [0.24, 0.99], [0.04, 1]], dip: 0.05, cloth: linen("#ecd6a4"), rib: { colour: "#c9ad78", kind: "matte" }, ribMm: 1.6, puff: 0.02, ruffle: 0.045 })) },
  "46383": { stand: [foot(0.48, 0.11, 0.07, BRASS), { m: BRASS, hard: true, line: [[0.04, 0.1], [0.04, 0.7]] }], extra: all(scallops({ n: 8, line: [[1, 0.63], [0.92, 0.75], [0.74, 0.87], [0.48, 0.95], [0.18, 0.975]], dip: 0.035, cloth: linen("#f3e4c8"), rib: { colour: "#d8c39c", kind: "matte" }, ribMm: 2 }), (b, { R, H }) => { b.parts.push(tagged("trim", cyl(R * 0.19, H * 0.028, vec3(0, 0, H * 0.97), { colour: "#ead9bb", kind: "fabric" }, R * 0.19, 28))); }) },
  "46744": { stand: [{ m: BRASS, line: [[0.5, 0], [0.5, 0.06], [0.46, 0.08], [0.22, 0.1], [0.12, 0.125], [0.13, 0.15], [0.09, 0.17], [0.14, 0.19], [0.1, 0.21], [0.12, 0.26], [0.2, 0.37], [0.22, 0.4], [0.12, 0.43], [0.09, 0.47], [0.08, 0.55]] }], extra: all(scallops({ n: 8, line: [[0.84, 0.5], [0.96, 0.6], [1, 0.7], [0.88, 0.82], [0.6, 0.9], [0.2, 0.93]], dip: -0.012, cloth: (z0, z1) => bulbThrough({ colour: "#f4e2b4", kind: "lit", twoSided: true }, z0, z1), rib: BRASS, ribMm: 2.6, puff: 0.05 }), (b, { R, H }) => { b.parts.push(tagged("trim", lathe(curveOf([[0.22, 0.92], [0.2, 0.94], [0.08, 0.955], [0.11, 0.97], [0.03, 0.99], [0.01, 1]], 3).map(([r, z]) => ({ r: r * R, z: z * H })), O, BRASS, { segments: 24 }))); }) },
  // Turned posts under cloth.
  "45498": { stand: [foot(0.58, 0.07, 0.3, BRASS), { m: { colour: "#eef2f4", kind: "crystal", opacity: 0.4 }, square: true, hard: true, line: [[0.2, 0.07], [0.22, 0.08], [0.22, 0.12], [0.2, 0.13]] }, { m: BRASS, line: [[0.12, 0.125], [0.2, 0.14], [0.08, 0.17], [0.14, 0.185]] }, { m: { colour: "#eef2f4", kind: "crystal", opacity: 0.4 }, flutes: [12, 0.02], line: [[0.12, 0.185], [0.2, 0.24], [0.31, 0.35], [0.33, 0.42], [0.24, 0.46], [0.16, 0.47]] }, { m: BRASS, line: [[0.22, 0.465], [0.22, 0.48], [0.08, 0.505], [0.12, 0.52]] }, { m: { colour: "#eef2f4", kind: "crystal", opacity: 0.4 }, line: [[0.12, 0.52], [0.2, 0.545], [0.12, 0.565], [0.18, 0.585], [0.06, 0.59]] }, { m: BRASS, hard: true, line: [[0.05, 0.585], [0.05, 0.68]] }], shade: { from: [1, 0.655], to: [0.6, 1], cloth: linen("#f3eadb"), trim: ["#c39243", 3.4, true] } },
  "16916": { stand: [foot(0.56, 0.07, 0.12, IVORY), pole(0.06, 0.76, 0.14, IVORY)], shade: { from: [1, 0.74], to: [0.7, 1], cloth: pleats("#f0dfc2", 0.1), trim: ["#e6d3b0", 3] } },
  "16917": { stand: [foot(0.35, 0.09, 0.08, IVORY), post(0.08, 0.57, 0.13, IVORY)], shade: { from: [1, 0.55], to: [0.7, 1], cloth: pleats("#ecd3b0", 0.085), trim: ["#dcc19a", 3.4] } },
  "16918": { stand: [foot(0.38, 0.09, 0.08, IVORY), post(0.08, 0.57, 0.14, IVORY)], shade: { from: [1, 0.55], to: [0.85, 1], cloth: glowing("#f3e6d2") }, extra: zebra(1, 0.85, 0.55) },
  "16924": { stand: [post(0.06, 0.71, 0.1, WHITE)], shade: { from: [1, 0.69], to: [0.55, 1], square: true, cloth: pleats("#f5ebdb", 0.05), trim: ["#efe4d2", 2.4] }, extra: scrollFoot(0.42, 0.08, WHITE) },
  "16921": { stand: [post(0.06, 0.57, 0.08, WHITE)], extra: all(scrollFoot(0.32, 0.08, WHITE), (b, { R, H }) => { for (const [r0, z0, r1, z1] of [[1, 0.55, 0.78, 0.695], [0.75, 0.71, 0.58, 0.84], [0.56, 0.855, 0.36, 1]] as const) { b.parts.push(tagged("shade.outside", lathe([{ r: r0 * R, z: z0 * H }, { r: r1 * R, z: z1 * H }], O, linen("#f3e2ce")(z0 * H, z1 * H), { segments: 64 }))); for (const [r, z] of [[r0, z0], [r1, z1]] as const) b.parts.push(tagged("trim", torus(r * R, 2.6, vec3(0, 0, z * H), { colour: "#e8d2b6", kind: "matte" }, { segments: 64 }))); } }) },
  "16925": { stand: [post(0.07, 0.59, 0.11, WHITE)], shade: { from: [1, 0.57], to: [0.43, 1], via: [[0.79, 0.16], [0.6, 0.44], [0.48, 0.74]], cloth: linen("#f3e8d6"), gores: [8, "#dccdb2"], trim: ["#e2d3b8", 2.6] }, extra: scrollFoot(0.42, 0.09, WHITE) },
  "16926": { stand: [post(0.07, 0.59, 0.11, WHITE)], shade: { from: [1, 0.57], to: [0.43, 1], via: [[0.79, 0.16], [0.6, 0.44], [0.48, 0.74]], cloth: glowing("#d59a50", { kind: "worn", sizeMm: 160, colour: "#b87a34" }), gores: [8, "#a8743a"], trim: ["#a8743a", 2.6] }, extra: scrollFoot(0.42, 0.09, WHITE) },
  "15727": { stand: [disc(0.64, 0.025, WHITE), foot(0.42, 0.13, 0.14, WHITE), pole(0.12, 0.68, 0.16, WHITE)], shade: { from: [1, 0.66], to: [0.7, 1], cloth: linen("#f7f1e6"), gores: [12, "#e2d8c6"], trim: ["#efe6d6", 5] } },
  "15737": { stand: [disc(0.56, 0.03, WHITE), foot(0.4, 0.13, 0.15, WHITE), pole(0.12, 0.62, 0.19, WHITE)], shade: { from: [1, 0.59], to: [0.7, 1], cloth: pleats("#8fae3a", 0.05), trim: ["#6d8a2a", 6] }, extra: (b, { R, H }) => { const ring = (r: number, z: number, a: number, w: number) => Array.from({ length: 9 }, (_, i) => at3(r * R, a - w + (i * w) / 4, z * H)); for (const [a, len] of [[20, 0.22], [160, 0.27], [205, 0.18]] as const) fringe(b, ring(1.03, 0.68, a, 18), len * H, "#4c7a2c", { hankMm: 60, threads: 9, seed: Math.round(a) }); } },
  "15741": { stand: [disc(0.72, 0.03, WHITE), { m: { colour: "#e2ddd2", kind: "matte", pattern: { kind: "weave", style: "rope", sizeMm: 26 } }, hard: true, line: [[0.36, 0.03], [0.34, 0.2], [0.24, 0.76], [0.05, 0.77]] }, { m: WHITE, hard: true, line: [[0.05, 0.76], [0.05, 0.84]] }], shade: { from: [1, 0.78], to: [0.75, 1], cloth: linen("#f7efe2"), trim: ["#efe6d6", 3] } },
  "16699": { stand: [{ m: wood("#9c7040"), square: true, hard: true, line: [[0.72, 0], [0.72, 0.02], [0.01, 0.02]] }, { m: wood("#9c7040"), square: true, hard: true, line: [[0.17, 0.02], [0.17, 0.76], [0.01, 0.76]] }], shade: { from: [1, 0.75], to: [0.76, 1], cloth: pleats("#f2e0c0", 0.12), trim: ["#e6d3ae", 3] } },
  "45499": { stand: [{ m: wood("#94632f"), hard: true, line: [[0.68, 0], [0.7, 0.01], [0.7, 0.035], [0.01, 0.036]] }, { m: wood("#966633"), hard: true, line: [[0.5, 0.035], [0.3, 0.6], [0.01, 0.6]] }], shade: { from: [1, 0.58], to: [0.86, 1], cloth: linen("#f0dfbf") } },
  "46369": { stand: [{ ...post(0.1, 0.63, 0.15, worn("#aa9e8a", "#6b5a46", 160)) }], shade: { from: [1, 0.61], to: [0.97, 0.985], cloth: linen("#efe3cf") }, extra: all(scrollFoot(0.42, 0.13, worn("#aa9e8a", "#6b5a46", 160)), (b, { H }) => { b.parts.push(tagged("trim", sphere(8, vec3(0, 0, H - 8), { colour: "#b3a58e", kind: "matte" }, 12))); }) },
  "46370": { stand: [{ m: worn("#a08c72", "#6b583f", 240), hard: true, line: [[0.33, 0], [0.33, 0.55], [0.3, 0.565], [0.01, 0.57]] }, neck(0.56, 0.64, BRASS, 0.05)], shade: { from: [1, 0.61], to: [0.97, 1], cloth: linen("#efe3cf") } },
  "46371": { stand: [{ m: wood("#8a5c2a"), square: true, hard: true, line: [[0.52, 0], [0.52, 0.055], [0.01, 0.056]] }, { m: wood("#946430"), line: [[0.4, 0.055], [0.42, 0.085], [0.28, 0.11], [0.3, 0.135], [0.22, 0.155], [0.3, 0.18], [0.45, 0.24], [0.5, 0.32], [0.45, 0.4], [0.28, 0.46], [0.2, 0.475], [0.27, 0.5], [0.3, 0.52], [0.2, 0.54], [0.05, 0.55]] }], shade: { from: [1, 0.56], to: [0.93, 1], cloth: linen("#eac07e"), trim: ["#d9a861", 3] } },
  "46374": { stand: [{ m: wood("#8f7656"), square: true, hard: true, line: [[0.52, 0], [0.52, 0.06], [0.42, 0.07], [0.42, 0.09], [0.01, 0.09]] }, { m: { colour: "#8f785a", kind: "matte" }, flutes: [10, 0.018], line: [[0.26, 0.09], [0.2, 0.12], [0.24, 0.14], [0.36, 0.24], [0.5, 0.36], [0.48, 0.42], [0.36, 0.46], [0.24, 0.48], [0.28, 0.51], [0.24, 0.53], [0.05, 0.54]] }, neck(0.53, 0.63, BRASS, 0.05)], shade: { from: [1, 0.61], to: [0.86, 1], cloth: linen("#f3ebe0") } },
  "45491": { stand: [{ m: BRASS, line: [[0.42, 0], [0.42, 0.02], [0.34, 0.035], [0.32, 0.06], [0.2, 0.065]] }, { m: { colour: "#efe6c8", kind: "glass", opacity: 0.3, thin: true }, flutes: [9, 0.03], line: [[0.3, 0.06], [0.38, 0.09], [0.42, 0.22], [0.43, 0.4], [0.38, 0.49], [0.27, 0.53]] }, { m: { colour: "#e9ddb8", kind: "crystal", opacity: 0.3 }, flutes: [13, 0.03], line: [[0.2, 0.065], [0.36, 0.1], [0.39, 0.25], [0.39, 0.42], [0.26, 0.51]] }, { m: BRASS, hard: true, line: [[0.28, 0.525], [0.28, 0.545], [0.06, 0.555], [0.06, 0.66]] }], shade: { from: [1, 0.635], to: [0.37, 1], cloth: linen("#d7ac6a") } },
  "15640": { stand: [disc(0.42, 0.02), { m: BRASS, line: [[0.34, 0.02], [0.36, 0.03], [0.2, 0.055], [0.08, 0.075]] }, { m: { colour: "#eef2f4", kind: "crystal", opacity: 0.4 }, line: Array.from({ length: 19 }, (_, i) => { const z = 0.075 + i * 0.037; const r = i % 6 === 3 ? 0.075 : 0.05 + 0.05 * Math.abs(Math.sin(i * 1.9)); return [[0.03, z], [r, z + 0.018], [0.03, z + 0.036]] as [number, number][]; }).flat() }], shade: { from: [1, 0.77], to: [0.72, 1], cloth: glowing("#5b4590", { kind: "worn", sizeMm: 220, colour: "#9d8cc8" }), trim: ["#4a3778", 3] } },
  // Wire.
  "16868": { stand: [{ m: IVORY, line: [[1, 0], [1, 0.012], [0.86, 0.05], [0.5, 0.085], [0.2, 0.1]] }], extra: all(wires([[0.2, 0.09], [0.22, 0.14], [0.4, 0.2], [0.2, 0.26], [0.2, 0.3], [0.44, 0.37], [0.2, 0.44], [0.32, 0.5], [0.2, 0.55], [0.5, 0.66], [0.86, 0.8], [0.93, 0.9], [0.84, 0.97], [0.76, 1]], 16, 2.4, IVORY, "shade.outside"), (b, { R, H }) => { for (const [r, z] of [[0.76, 1], [0.93, 0.9], [0.2, 0.55]] as const) b.parts.push(tagged("shade.outside", torus(r * R, 2.6, vec3(0, 0, z * H - 2.6), IVORY, { segments: 40 }))); }, bareBulb(0.83, 0.26, IVORY)) },
  "16869": { stand: [{ m: IVORY, line: [[0.62, 0], [0.64, 0.03], [0.58, 0.05], [0.6, 0.065], [0.42, 0.1], [0.2, 0.125], [0.26, 0.145], [0.17, 0.16]] }], extra: all(wires([[0.17, 0.15], [0.2, 0.2], [0.42, 0.28], [0.44, 0.31], [0.22, 0.36], [0.3, 0.4], [0.68, 0.45], [0.8, 0.5], [0.72, 0.6], [0.64, 0.7], [0.72, 0.84], [0.95, 0.96], [1, 0.985]], 18, 2.4, IVORY, "shade.outside"), (b, { R, H }) => { for (const [r, z] of [[0.97, 0.975], [0.8, 0.5], [0.22, 0.36]] as const) b.parts.push(tagged("shade.outside", torus(r * R, 2.6, vec3(0, 0, z * H), IVORY, { segments: 44 }))); }, bareBulb(0.62, 0.26, IVORY)) },
  "16864": { stand: [{ m: BLACK, line: [[0.5, 0], [0.5, 0.04], [0.42, 0.06], [0.18, 0.08], [0.12, 0.12], [0.2, 0.14], [0.1, 0.17], [0.16, 0.2], [0.19, 0.23], [0.1, 0.27], [0.2, 0.31], [0.23, 0.35], [0.1, 0.4], [0.14, 0.43]] }], extra: all(wires([[0.12, 0.42], [0.22, 0.46], [0.24, 0.5], [0.14, 0.53], [0.5, 0.57], [0.86, 0.65], [1, 0.76], [0.92, 0.88], [0.66, 0.97], [0.52, 1]], 26, 2.2, BLACK_M, "shade.outside"), (b, { R, H }) => { for (const [r, z] of [[0.52, 0.995], [0.14, 0.53]] as const) b.parts.push(tagged("shade.outside", torus(r * R, 3, vec3(0, 0, z * H), BLACK_M, { segments: 40 }))); }, bareBulb(0.79, 0.2)) },
  "16865": { stand: [{ m: metalMaterial("#3a2a20"), line: [[0.2, 0.09], [0.22, 0.12], [0.14, 0.18], [0.18, 0.26], [0.22, 0.32], [0.14, 0.38], [0.18, 0.41], [0.12, 0.43]] }], shade: { from: [0.54, 0.66], to: [0.54, 0.985], cloth: glowing("#9a5a28", { kind: "linen", fine: true }), trim: ["#2a1c14", 4] }, extra: all(scrollFoot(0.62, 0.1, metalMaterial("#3a2a20")), wires([[0.12, 0.42], [0.34, 0.47], [0.37, 0.51], [0.3, 0.56], [0.14, 0.6]], 16, 2, BLACK_M, "body", 60), wires([[0.14, 0.6], [0.62, 0.66], [0.94, 0.76], [1, 0.83], [0.92, 0.92], [0.62, 0.985]], 20, 2.4, metalMaterial("#3a2a20"), "shade.outside")) },
  "16881": { stand: [{ m: BRASS, line: [[0.62, 0], [0.62, 0.02], [0.56, 0.035], [0.3, 0.05], [0.3, 0.075], [0.22, 0.08]] }, { m: BRASS, line: [[0.2, 0.5], [0.24, 0.515], [0.24, 0.53], [0.08, 0.54], [0.08, 0.58]] }], shade: { from: [1, 0.53], to: [0.58, 1], cloth: { colour: "#101012", kind: "glass", opacity: 0.72, twoSided: true }, trim: ["#141416", 3] }, extra: all(wires([[0.22, 0.075], [0.38, 0.19], [0.26, 0.3], [0.38, 0.4], [0.2, 0.505]], 7, 4.4, BRASS, "base", 260), wires([[0.22, 0.075], [0.38, 0.19], [0.26, 0.3], [0.38, 0.4], [0.2, 0.505]], 7, 4.4, BRASS, "base", -260), (b, { H }) => { b.parts.push(tagged("candles", cyl(9, H * 0.1, vec3(0, 0, H * 0.57), { colour: "#e9dcc0", kind: "matte" }, 9, 14))); flameBulb(b, [{ r: 6, z: 0 }, { r: 13, z: 18 }, { r: 8, z: 38 }, { r: 1, z: 62 }], vec3(0, 0, H * 0.67), "#ffd68c"); }) },
  "46244": { stand: [foot(0.48, 0.05, 0.14, metalMaterial("#4a3a2c")), { m: metalMaterial("#4a3a2c"), hard: true, line: [[0.05, 0.04], [0.05, 0.86]] }], shade: { from: [1, 0.78], to: [1, 1], cloth: linen("#f4e7d3"), trim: ["#e8d9c0", 3] }, extra: all(wires(Array.from({ length: 29 }, (_, i) => [0.2 + (i % 2 ? 0.09 : 0) + i * 0.0035, 0.05 + (i / 28) * 0.73] as const), 8, 2.6, metalMaterial("#4a3a2c"), "stem", 0), wires([[0.2, 0.05], [0.24, 0.4], [0.3, 0.78]], 8, 2.6, metalMaterial("#4a3a2c"), "stem", 45)) },
};

const GOLD_LEAF = metalMaterial("#8a6a34");
const OLD_IRON = metalMaterial("#4b4a48");
/** A tapering tower of riveted flats, cross plates between its four legs, a mesh drum with banded edges on it
 *  (16697, 16711). */
const tower = (o: { top: number; from: number; plates: readonly number[]; foot: number; head: number; m: MaterialRef }): Extra => (b, { R, H }) => {
  const half = (z: number) => R * (o.foot + (o.head - o.foot) * (z / o.top));
  const c = (k: number, z: number) => vec3(half(z) * [1, -1, -1, 1][k % 4], half(z) * [1, 1, -1, -1][k % 4], z * H);
  const rivet = (p: Vec3, r = R * 0.028) => b.parts.push(tagged("base", sphere(r, p, o.m, 8)));
  for (let k = 0; k < 4; k++) {
    b.parts.push(tagged("base", rod(c(k, 0), c(k, o.top), R * 0.075, o.m, 4)), tagged("base", box(R * 0.24, R * 0.24, H * 0.012, c(k, 0), o.m)));
    for (const z of o.plates) {
      b.parts.push(tagged("base", rod(c(k, z), c(k + 1, z), R * 0.085, o.m, 4)));
      // The gusset under each plate's end.
      b.parts.push(tagged("base", rod(c(k, z - 0.035), vec3(c(k, z).x + (c(k + 1, z).x - c(k, z).x) * 0.24, c(k, z).y + (c(k + 1, z).y - c(k, z).y) * 0.24, z * H), R * 0.035, o.m, 4)));
      for (const u of [0.06, 0.94]) { const [p, q] = [c(k, z), c(k + 1, z)]; rivet(vec3((p.x + (q.x - p.x) * u) * 1.12, (p.y + (q.y - p.y) * u) * 1.12, p.z)); }
    }
  }
  b.parts.push(tagged("base", cyl(R * (o.head + 0.24), H * 0.014, vec3(0, 0, o.top * H), o.m, R * (o.head + 0.24), 28)));
  const [z0, z1] = [o.from * H, H];
  b.parts.push(fittedPart(tagged("shade.outside", lathe([{ r: R * 0.97, z: z0 }, { r: R * 0.97, z: z1 }], O, { ...o.m, twoSided: true, pattern: { kind: "weave", style: "hex", sizeMm: Math.max(6, R * 0.055) } }, { segments: 56 }))));
  for (const z of [z0, z1 - R * 0.13]) {
    b.parts.push(tagged("trim", lathe([{ r: R * 0.975, z: 0 }, { r: R, z: 0 }, { r: R, z: R * 0.13 }, { r: R * 0.975, z: R * 0.13 }, { r: R * 0.975, z: 0 }], vec3(0, 0, z), o.m, { segments: 56 })));
    for (let i = 0; i < 10; i++) rivet(at3(R, i * 36, z + R * 0.065), R * 0.03);
  }
  for (let i = 0; i < 3; i++) b.parts.push(tagged("frame", rod(at3(0, 0, z0 + 6), at3(R * 0.97, i * 120, z0 + 6), 3, o.m, 5)));
  b.parts.push(tagged("frame", cyl(R * 0.12, H * 0.05, vec3(0, 0, z0), BLACK_M, R * 0.12, 16)));
};
/** An upright filament lamp standing in its holder. */
const uprightBulb = (z: number, r: number): Extra => (b, { R, H }) => {
  const q = r * R;
  b.parts.push(tagged("bulb", lathe([[0.36, 0], [0.4, 0.3], [0.9, 1.1], [1, 1.7], [0.7, 2.5], [0.02, 2.9]].map(([a, c]) => ({ r: a * q, z: c * q })), vec3(0, 0, z * H), { colour: "#ffdca0", kind: "glass", opacity: 0.35, thin: true }, { segments: 24 })));
  for (const s of [-1, 1]) b.parts.push(tagged("bulb", rod(vec3(s * q * 0.18, 0, z * H + q * 0.6), vec3(s * q * 0.12, 0, z * H + q * 2.2), 1.6, { colour: "#ffb648", kind: "emissive" }, 5)));
  b.emitters.push({ at: vec3(0, 0, z * H + q * 1.4), radiusMm: q * 4, colour: ENVELOPE.bulb, strength: 1 });
};
/** A six-sided pyramid of black rod, its ring part way up (16695, 16696). */
const pyramid = (top: number, ring: number, foot: number): Extra => (b, { R, H }) => {
  const at = (i: number, z: number) => at3(R * (foot + (0.05 - foot) * (z / top)), i * 60 + 30, z * H);
  for (let i = 0; i < 6; i++) b.parts.push(tagged("base", rod(at(i, 0.002), at(i, top), 4, BLACK_M, 6)), tagged("base", rod(at(i, 0.004), at(i + 1, 0.004), 4, BLACK_M, 6)), tagged("base", rod(at(i, ring), at(i + 1, ring), 3.4, BLACK_M, 6)));
  b.parts.push(tagged("base", cyl(R * 0.09, H * 0.02, vec3(0, 0, top * H - H * 0.004), BLACK_M, R * 0.09, 14)));
};
/** White down all over a drum, layer on layer (15766). */
const feathers = (z0: number, z1: number, r: number): Extra => (b, { R, H }) => {
  const m: MaterialRef = { colour: "#f4efe6", kind: "lit", twoSided: true };
  const len = R * 0.42;
  const rnd = seededBy(15766);
  const kinds = Array.from({ length: 5 }, (_, k) => {
    const curl = 0.18 + k * 0.09;
    const spine = [0, 0.25, 0.5, 0.75, 1].map((t) => ({ r: len * curl * Math.sin(t * 2.4), z: -len * t * (0.8 + k * 0.06) }));
    return tagged("shade.outside", petal(spine, (t) => Math.max(0.6, len * 0.13 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.12)) ** 0.7), 0, m, 0.5, 2));
  });
  b.parts.push(tagged("shade.outside", lathe([{ r: r * R * 0.96, z: z0 * H }, { r: r * R * 0.96, z: z1 * H }], O, bulbThrough({ colour: "#f7ecda", kind: "lit", twoSided: true }, z0 * H, z1 * H), { segments: 40 })));
  const rows = 11;
  for (let j = 0; j < rows; j++) for (let i = 0; i < 40; i++) {
    const k = Math.floor(rnd() * 5);
    const deg = Math.round(((i + (j % 2) / 2) / 40) * 360 + (rnd() - 0.5) * 9);
    const z = Math.round((z0 + ((z1 - z0) * (j + 0.9)) / rows) * H + (rnd() - 0.5) * 14);
    b.instanced.push({ key: `${WIRE_KEY}feather-${Math.round(len)}-${k}`, parts: [kinds[k]], material: m, tag: { type: "item" }, castShadow: false, fine: true, at: { at: at3(r * R * 0.96, deg, z), rotationDeg: deg } });
  }
};
/** A half-moon box of linen edged in black over a block of ribbed dark wood (45470). */
const halfMoon: Extra = (b, { W, D, H }) => {
  const [z0, z1] = [0.655 * H, H];
  const arch: [number, number][] = Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * Math.PI; return [(W / 2) * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.7, z0 + (z1 - z0) * Math.sin(a) ** 0.62]; });
  const m = linen("#f0e4ce")(z0, z1);
  const edge: MaterialRef = { colour: "#161618", kind: "matte" };
  for (const s of [-1, 1]) {
    const y = (s * D) / 2;
    b.parts.push(tagged("shade.outside", { shape: "sheet", facing: "own", rows: [arch.map(([x]) => vec3(x, y, z0)), arch.map(([x, z]) => vec3(x, y, z))], at: O, material: m } as Part));
    b.parts.push(tagged("trim", tubePart(arch.map(([x, z]) => vec3(x, y, z)), 4, O, edge, { radialSegments: 6, tubularSegments: 48 })), tagged("trim", rod(vec3(-W / 2, y, z0), vec3(W / 2, y, z0), 4, edge, 6)), tagged("trim", rod(vec3((s * W) / 2, -D / 2, z0), vec3((s * W) / 2, D / 2, z0), 4, edge, 6)));
  }
  b.parts.push(tagged("shade.outside", { shape: "sheet", facing: "own", rows: [-1, 0, 1].map((s) => arch.map(([x, z]) => vec3(x, (s * D) / 2, z))), at: O, material: m } as Part));
  const [w, d] = [W * 0.46, D * 0.42];
  b.parts.push(tagged("base", box(W * 0.62, D * 0.6, H * 0.035, O, BRASS)), tagged("base", box(w, d, H * 0.45, vec3(0, 0, H * 0.035), wood("#241a14"))));
  const n = 15;
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) b.parts.push(tagged("base", box((w / n) * 0.55, 7, H * 0.45, vec3(-w / 2 + (w * (i + 0.5)) / n, (s * d) / 2, H * 0.035), wood(i % 2 ? "#2f221a" : "#1d1510"))));
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) b.parts.push(tagged("base", box(7, (d / 7) * 0.55, H * 0.45, vec3((s * w) / 2, -d / 2 + (d * (i + 0.5)) / 7, H * 0.035), wood("#2a1e17"))));
  b.parts.push(tagged("stem", cyl(9, H * 0.2, vec3(0, 0, H * 0.48), BRASS, 9, 16)));
};
/** One lantern of leaded glass or cut metal hung from a hook (15652, 34988). */
const hungLantern = (b: ItemBuild, at: Vec3, r: number, h: number, line: Line, glass: MaterialRef, metal: MaterialRef, belt: number) => {
  const c = curveOf(line.map(([q, z]) => [q, z] as [number, number]), 3).map(([q, z]) => ({ r: q * r, z: z * h }));
  b.parts.push(fittedPart(tagged("shade.outside", lathe(c, at, glass, { segments: 44 }))));
  const wide = c.reduce((m, p) => (Math.abs(p.z - belt * h) < Math.abs(m.z - belt * h) ? p : m)).r;
  for (const [q, z] of [[wide + 1, belt * h], [c[c.length - 1].r, h], [c[0].r, 0]] as const) b.parts.push(tagged("trim", torus(q, Math.max(2, r * 0.035), vec3(at.x, at.y, at.z + z), metal, { segments: 44 })));
  b.parts.push(tagged("trim", lathe([[0.02, -0.12], [0.08, -0.08], [0.04, -0.05], [0.18, 0]].map(([q, z]) => ({ r: q * r, z: z * h })), at, metal, { segments: 16 })));
  b.parts.push(tagged("trim", lathe([[0.3, 0], [0.26, 0.05], [0.1, 0.1], [0.05, 0.16]].map(([q, z]) => ({ r: q * r, z: h + z * h })), at, metal, { segments: 20 })));
  bulbInside(b, vec3(at.x, at.y, at.z + h * 0.42), r * 0.24);
  b.emitters.push({ at: vec3(at.x, at.y, at.z + h * 0.42), radiusMm: r * 1.4, colour: ENVELOPE.bulb, strength: 0.9 });
};
const MORE: Record<string, Trace> = {
  "15643": { stand: [disc(0.5, 0.02, metalMaterial("#c0c4c8")), { m: metalMaterial("#c0c4c8"), hard: true, line: [[0.04, 0.02], [0.04, 0.9]] }], shade: { from: [1, 0.82], to: [1, 1], cloth: pleats("#f3e3ca", 0.055), trim: ["#e4d2b4", 3] } },
  "15724": { stand: [foot(0.5, 0.05, 0.08, WHITE), pole(0.045, 0.79, 0.07, WHITE)], shade: { from: [1, 0.77], to: [0.6, 1], cloth: linen("#f8f0e2"), trim: ["#efe3cd", 3] } },
  "15766": { stand: [foot(0.37, 0.09, 0.1, BRASS), { m: BRASS, line: [[0.07, 0.08], [0.06, 0.12], [0.055, 0.3], [0.1, 0.36], [0.06, 0.39], [0.05, 0.42]] }], extra: feathers(0.5, 0.95, 0.84) },
  "16697": { extra: all(tower({ top: 0.745, from: 0.76, plates: [0.06, 0.32, 0.55], foot: 0.66, head: 0.3, m: metalMaterial("#66705e") }), uprightBulb(0.785, 0.11)) },
  "16711": { extra: all(tower({ top: 0.63, from: 0.645, plates: [0.14, 0.43], foot: 0.48, head: 0.2, m: OLD_IRON }), uprightBulb(0.7, 0.13)) },
  "16695": { extra: all(pyramid(0.89, 0.34, 1), (b, { R, H }) => { for (let i = 0; i < 6; i++) b.parts.push(tagged("shade.outside", tubePart([[0.05, 0.88], [0.24, 0.92], [0.26, 0.96], [0.16, 0.99], [0.2, 1]].map(([r, z]) => at3(r * R, i * 60, z * H)), 2.6, O, BLACK_M, { radialSegments: 5, tubularSegments: 18 }))); }, uprightBulb(0.905, 0.12)) },
  "16696": { extra: all(pyramid(0.78, 0.38, 0.8), (b, { R, H }) => { const p = (r: number, i: number, z: number) => at3(r * R, i * 45, z * H); const line = (a: Vec3, c: Vec3) => b.parts.push(tagged("shade.outside", rod(a, c, 3, BLACK_M, 5))); for (let i = 0; i < 8; i++) { line(p(0.04, i, 0.78), p(1, i, 0.945)); line(p(1, i, 0.945), p(1, i + 1, 0.945)); line(p(1, i, 0.945), p(0.62, i + 0.5, 0.995)); line(p(1, i + 1, 0.945), p(0.62, i + 0.5, 0.995)); line(p(0.62, i + 0.5, 0.995), p(0.62, i + 1.5, 0.995)); } }, uprightBulb(0.81, 0.13)) },
  "16704": { stand: [disc(1, 0.03, { colour: "#8d817b", kind: "matte" }), { m: { colour: "#8d817b", kind: "matte" }, flutes: [22, 0.05], line: [[0.86, 0.03], [0.86, 0.06], [0.86, 0.4], [0.86, 0.66], [0.86, 0.69]] }, { m: { colour: "#8d817b", kind: "matte" }, hard: true, line: [[0.92, 0.685], [0.92, 0.71], [0.86, 0.715], [0.86, 0.835], [0.9, 0.84], [0.96, 0.855], [0.96, 0.875]] }, { m: { colour: "#8d817b", kind: "matte" }, line: [[0.96, 0.875], [0.9, 0.93], [0.6, 0.98], [0.02, 1]] }], extra: (b, { R, H }) => { for (let i = 0; i < 6; i++) { const rows = [0, 0.35, 0.7, 0.9, 1].map((t) => [-1, -0.5, 0, 0.5, 1].map((u) => at3(R * 0.875, i * 60 + 30 + u * 20 * Math.sqrt(Math.max(0, 1 - Math.max(0, t - 0.5) ** 2 * 3.9)), (0.725 + t * 0.1) * H))); b.parts.push(tagged("shade.outside", { shape: "sheet", facing: "own", rows, at: O, material: { colour: "#ffcf86", kind: "emissive", twoSided: true } } as Part)); } } },
  "34991": { stand: [disc(0.42, 0.03, { colour: "#1d1815", kind: "matte" }), { m: { colour: "#221c18", kind: "gloss", shine: "satin" }, flutes: [16, 0.02], line: [[0.36, 0.03], [0.34, 0.08], [0.26, 0.13], [0.3, 0.17], [0.2, 0.22], [0.16, 0.32], [0.2, 0.38], [0.26, 0.41], [0.12, 0.44]] }, neck(0.43, 0.52)], extra: (b, { R, H }) => { for (const [r0, z0, r1, z1] of [[1, 0.46, 0.84, 0.62], [0.82, 0.645, 0.65, 0.8], [0.63, 0.825, 0.4, 1]] as const) { b.parts.push(tagged("shade.outside", lathe([{ r: r0 * R, z: z0 * H }, { r: r1 * R, z: z1 * H }], O, linen("#f3e2ca")(z0 * H, z1 * H), { segments: 64 }))); for (const [r, z] of [[r0, z0], [r1, z1]] as const) b.parts.push(tagged("trim", torus(r * R, 2.6, vec3(0, 0, z * H), { colour: "#b99a6a", kind: "matte" }, { segments: 64 }))); } } },
  "34993": { stand: [foot(0.5, 0.08, 0.14, BLACK), { m: BLACK, line: Array.from({ length: 5 }, (_, i) => { const z = 0.08 + i * 0.1; return [[0.1, z], [0.24 - i * 0.02, z + 0.05], [0.1, z + 0.1]] as [number, number][]; }).flat() }, neck(0.57, 0.66)], shade: { from: [1, 0.64], to: [0.92, 1], square: true, cloth: linen("#efdfc4"), trim: ["#241c18", 3] } },
  "34994": { stand: [foot(0.42, 0.07, 0.3, GOLD_LEAF), { m: { colour: "#f0f3f4", kind: "crystal", opacity: 0.34 }, flutes: [18, 0.03], line: [[0.26, 0.07], [0.42, 0.14], [0.5, 0.28], [0.44, 0.42], [0.28, 0.5], [0.2, 0.52]] }, { m: { colour: "#f0f3f4", kind: "crystal", opacity: 0.4 }, line: [[0.12, 0.52], [0.2, 0.55], [0.1, 0.58]] }, neck(0.57, 0.68, GOLD_LEAF)], shade: { from: [1, 0.66], to: [0.6, 1], cloth: linen("#d3a968"), trim: ["#b98d50", 3] } },
  "46235": { stand: [{ m: GOLD_LEAF, flutes: [16, 0.05], line: [[0.92, 0], [0.96, 0.025], [0.8, 0.05], [0.84, 0.065], [0.5, 0.09], [0.26, 0.12], [0.16, 0.15]] }, { m: GOLD_LEAF, line: [[0.16, 0.14], [0.26, 0.165], [0.12, 0.19], [0.1, 0.24], [0.2, 0.27], [0.3, 0.29], [0.16, 0.31]] }, { m: { ...GOLD_LEAF, shine: "satin", twoSided: true, pattern: { kind: "openwork", motif: "leaves", sizeMm: 42 } }, line: [[0.16, 0.31], [0.34, 0.33], [0.46, 0.37], [0.44, 0.42], [0.36, 0.44]] }, { m: { ...GOLD_LEAF, shine: "satin", twoSided: true, pattern: { kind: "openwork", motif: "leaves", sizeMm: 42 } }, line: [[0.5, 0.8], [0.44, 0.85], [0.26, 0.88]] }, { m: GOLD_LEAF, line: [[0.5, 0.795], [0.54, 0.805], [0.48, 0.815]] }, { m: GOLD_LEAF, line: [[0.28, 0.875], [0.3, 0.885], [0.14, 0.905], [0.2, 0.925], [0.08, 0.945], [0.1, 0.96], [0.01, 1]] }], extra: (b, { R, H }) => { const c = vec3(0, 0, 0.62 * H); const r = Math.min(R * 0.97, 0.2 * H); acanthus(b, R * 0.5, H * 0.1, 10, R * 0.4, R * 0.14, -62, { ...GOLD_LEAF, twoSided: true }, "base"); const line = Array.from({ length: 25 }, (_, i) => { const a = -1.3 + (i / 24) * 2.6; return { r: r * Math.cos(a), z: r * Math.sin(a) }; }); b.parts.push(tagged("shade.outside", lathe(line, c, bulbThrough({ colour: "#d8bf92", kind: "lit" }, -r, r), { segments: 48 })));
    // The mosaic: chips of white and clear laid in zigzags round the globe.
    const cols = 40; const rows = 22; const chip = r * 0.115;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const e = -1.2 + (2.4 * (j + 0.5)) / rows; if (Math.cos(e) < 0.42 && i % 2) continue; const zig = Math.abs(((i % 10) - 5) * 1.5); const band = (j + Math.round(zig)) % 8; const colour = band < 3 ? "#fffaf0" : band === 3 || band === 7 ? "#8d6a3c" : (i * 7 + j * 3) % 3 ? "#ecd7ac" : "#f8ecd2"; const a = (i * 360) / cols; const p = polar(r * 1.008 * Math.cos(e), a); const w = (Math.PI * r * Math.cos(e)) / cols; const [ca, sa] = [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)]; const q = (u: number, v: number) => vec3(p.x - sa * u - ca * Math.sin(e) * v, p.y + ca * u - sa * Math.sin(e) * v, c.z + r * 1.008 * Math.sin(e) + Math.cos(e) * v); const h = chip * 0.43; b.parts.push(tagged("shade.outside", { shape: "sheet", facing: "own", rows: [[q(-w * 0.84, -h), q(w * 0.84, -h)], [q(-w * 0.84, h), q(w * 0.84, h)]], at: O, material: { colour, kind: "lit", twoSided: true } } as Part)); }
    b.emitters.push({ at: c, radiusMm: r * 1.5, colour: ENVELOPE.bulb, strength: 1 }); } },
  "34976": { stand: [disc(0.5, 0.006, BLACK), { m: BLACK, hard: true, line: [[0.06, 0.006], [0.06, 0.97]] }], extra: (b, { R, H }) => { const line = curveOf([[1, -0.98], [1, -0.86], [0.96, -0.62], [0.84, -0.34], [0.6, -0.1], [0.3, 0]], 4).map(([r, z]) => ({ r: r * R, z: H + z * R * 1.15 })); const cane = (style: "open" | "wicker", sizeMm: number): MaterialRef => ({ colour: "#b8923f", kind: "matte", twoSided: true, pattern: { kind: "weave", style, sizeMm } }); b.parts.push(fittedPart(tagged("shade.outside", lathe(line, O, cane("open", R * 0.1), { segments: 56 })))); b.parts.push(fittedPart(tagged("shade.outside", lathe(line.slice(0, 5).map((p) => ({ r: p.r + 3, z: p.z })), O, cane("wicker", 9), { segments: 56 })))); b.parts.push(tagged("trim", torus(R, R * 0.022, vec3(0, 0, line[0].z), { colour: "#a67f34", kind: "matte", texture: "wood" }, { segments: 56 }))); bulbInside(b, vec3(0, 0, H - R * 0.6), R * 0.13); b.emitters.push({ at: vec3(0, 0, H - R * 0.6), radiusMm: R * 1.4, colour: ENVELOPE.bulb, strength: 1 }); } },
  "38257": { extra: (b, { R, H }) => { const cane = (style: "wicker" | "herringbone", sizeMm: number, z0: number, z1: number): MaterialRef => bulbThrough({ colour: "#a8743a", kind: "lit", twoSided: true, pattern: { kind: "weave", style, sizeMm } }, z0, z1); const put = (line: Line, style: "wicker" | "herringbone", size: number) => b.parts.push(fittedPart(tagged("shade.outside", lathe(curveOf(line.map(([r, z]) => [r, z] as [number, number]), 4).map(([r, z]) => ({ r: r * R, z: z * H })), O, cane(style, size, 0, H), { segments: 48 })))); put([[1, 0.004], [0.96, 0.014], [0.7, 0.03], [0.56, 0.05]], "wicker", 8); put([[0.56, 0.05], [0.7, 0.12], [0.86, 0.24], [0.88, 0.34], [0.78, 0.42]], "herringbone", 9); put([[0.7, 0.42], [0.72, 0.6], [0.72, 0.8], [0.7, 0.9], [0.5, 0.96], [0.12, 0.995]], "wicker", 9); for (const [r, z] of [[1, 0.008], [0.8, 0.42], [0.58, 0.05]] as const) b.parts.push(tagged("trim", torus(r * R, 6, vec3(0, 0, z * H), { colour: "#8a5c2c", kind: "matte", texture: "wood" }, { segments: 40 }))); for (const z of [0.25, 0.55, 0.8]) b.emitters.push({ at: vec3(0, 0, z * H), radiusMm: R * 2, colour: ENVELOPE.bulb, strength: 0.6 }); } },
  "45470": { extra: halfMoon },
  "15652": { stand: [{ m: GOLD_LEAF, flutes: [18, 0.02], line: [[0.42, 0], [0.4, 0.015], [0.22, 0.05], [0.12, 0.12], [0.1, 0.17]] }, { m: { ...GOLD_LEAF, shine: "satin", twoSided: true, pattern: { kind: "openwork", motif: "fret", sizeMm: 70, glow: "#c9542c" } }, line: [[0.1, 0.17], [0.24, 0.21], [0.3, 0.27], [0.24, 0.33], [0.1, 0.38]] }, { m: GOLD_LEAF, hard: true, line: [[0.045, 0.37], [0.045, 0.96], [0.08, 0.965], [0.01, 1]] }], extra: (b, { R, H }) => { for (const s of [-1, 1]) { b.parts.push(tagged("stem", tubePart(curveOf([[0.04, 0.9], [0.16, 0.97], [0.36, 0.985], [0.5, 0.95], [0.56, 0.9], [0.54, 0.87], [0.48, 0.88]], 4).map(([r, z]) => vec3(s * r * R, 0, z * H)), R * 0.028, O, GOLD_LEAF, { radialSegments: 7, tubularSegments: 40 }))); hungLantern(b, vec3(s * R * 0.56, 0, H * 0.4), R * 0.4, H * 0.4, [[0.12, 0], [0.6, 0.06], [0.94, 0.2], [1, 0.33], [0.84, 0.5], [0.5, 0.72], [0.28, 0.92], [0.24, 1]], bulbThrough({ colour: "#f3d9a0", kind: "lit", pattern: { kind: "vitrage", sizeMm: Math.round(R * 0.5), colours: ["#f0d48c", "#fdf3dc", "#d9a13a", "#a81e36", "#4d7a4a"] } }, 0, H * 0.4), GOLD_LEAF, 0.33); } } },
  "34988": { stand: [disc(0.8, 0.012, BRASS), { m: BRASS, hard: true, line: [[0.09, 0.01], [0.09, 0.95]] }], extra: (b, { W, H }) => { b.parts.push(tagged("stem", tubePart([vec3(0, 0, H * 0.93), vec3(W * 0.03, 0, H * 0.985), vec3(W * 0.14, 0, H - 14), vec3(W * 0.27, 0, H - 14), vec3(W * 0.29, 0, H * 0.96)], 13, O, BRASS, { radialSegments: 8, tubularSegments: 32 }))); const [r, h] = [Math.min(W * 0.2, H * 0.14), H * 0.21]; hungLantern(b, vec3(W * 0.29, 0, H * 0.92 - h), r, h, [[0.16, 0], [0.6, 0.1], [0.94, 0.3], [1, 0.46], [0.9, 0.62], [0.56, 0.78], [0.36, 0.86], [0.3, 1]], { ...metalMaterial("#a8843f"), shine: "satin", twoSided: true, pattern: { kind: "openwork", motif: "paisley", sizeMm: Math.round(r * 0.9), glow: "#ffd28a" } }, BRASS, 0.46); } },
  // On the wall: the back of each is the item's back edge.
  "15691": { extra: (b, { W, D, H, mount }) => { const y0 = -D / 2; const silver = metalMaterial("#a9a6a0"); const glass: MaterialRef = { colour: "#f0f3f5", kind: "crystal", opacity: 0.42 }; const z = (k: number) => mount + k * H; shield(b, W * 0.17, z(0.22), H * 0.5, y0, silver); for (const s of [-1, 1]) { const [x, y] = [s * W * 0.27, y0 + D * 0.6]; b.parts.push(tagged("arm", tubePart(curveOf([[0, 0], [0.3, -0.12], [0.66, -0.14], [0.94, 0], [1, 0.16]], 5).map(([t, k]) => vec3(s * 12 + (x - s * 12) * t, y0 + 26 + (y - y0 - 26) * Math.min(1, t * 1.2), z(0.44) + k * H * 0.7)), 10, O, glass, { radialSegments: 10, tubularSegments: 40 }))); b.parts.push(tagged("trim", turned(curveOf([[0.2, 0], [0.6, 0.2], [1, 0.55], [1.02, 0.7]], 3), 42, 34, vec3(x, y, z(0.545)), glass, 48, { count: 12, depthMm: 6 }))); b.parts.push(tagged("candles", cyl(12, H * 0.13, vec3(x, y, z(0.6)), { colour: "#eee6d4", kind: "matte" }, 12, 16))); const [a, c] = [z(0.66), z(1)]; b.parts.push(fittedPart(tagged("shade.outside", lathe([{ r: W * 0.215, z: 0 }, { r: W * 0.13, z: c - a }], vec3(x, y, a), bulbThrough({ colour: "#f6ecdc", kind: "lit", twoSided: true, pattern: { kind: "pleats", sizeMm: 9 } }, 0, c - a), { segments: 56 })))); for (const [r, q] of [[W * 0.215, a], [W * 0.13, c]] as const) b.parts.push(tagged("trim", torus(r, 2.4, vec3(x, y, q), { colour: "#6d675e", kind: "matte" }, { segments: 48 }))); b.emitters.push({ at: vec3(x, y, (a + c) / 2), radiusMm: W * 0.2, colour: ENVELOPE.bulb, strength: 0.8 }); const drop = (p: Vec3, n: number) => { for (let i = 0; i < n; i++) b.parts.push(tagged("fringe", sphere(5, vec3(p.x, p.y, p.z - i * 11), glass, 8))); b.parts.push(tagged("fringe", lathe([{ r: 0.5, z: -34 }, { r: 9, z: -22 }, { r: 3, z: 0 }], vec3(p.x, p.y, p.z - n * 11), glass, { segments: 8 }))); }; drop(vec3(x + s * 30, y, z(0.55)), 2); drop(vec3(x - s * W * 0.1, y - 20, z(0.36)), 6); for (let i = 1; i < 12; i++) { const t = i / 12; b.parts.push(tagged("fringe", sphere(4.5, vec3(x * (1 - t), y - (y - y0 - 40) * t * 0.6, z(0.46) - Math.sin(t * Math.PI * 0.6) * H * 0.2), glass, 8))); } if (s > 0) drop(vec3(0, y0 + D * 0.3, z(0.26)), 6); } } },
  "16932": { extra: (b, { W, D, H, mount }) => { const y0 = -D / 2; const milk: MaterialRef = { colour: "#d8ccb4", kind: "gloss", shine: "satin" }; const z = (k: number) => mount + k * H; shield(b, W * 0.24, z(0), H * 0.42, y0, { colour: "#d3c6ac", kind: "matte" }); b.parts.push(tagged("base", turned(curveOf([[0.1, 0], [0.5, 0.12], [0.9, 0.5], [1, 0.9], [0.86, 1]], 3), W * 0.13, H * 0.17, vec3(0, y0 + 40, z(0.17)), milk, 48, { count: 12, depthMm: 5 }))); for (const s of [-1, 1]) { const [x, y] = [s * W * 0.34, y0 + D * 0.62]; b.parts.push(tagged("arm", tubePart(curveOf([[0.08, 0], [0.12, 0.14], [0.34, 0.12], [0.6, 0], [0.86, 0.04], [1, 0.24]], 5).map(([t, k]) => vec3(x * t, y0 + 40 + (y - y0 - 40) * t, z(0.32) + k * H * 0.8)), W * 0.045, O, milk, { radialSegments: 12, tubularSegments: 44 }))); b.parts.push(tagged("trim", torus(W * 0.055, 4, vec3(x, y, z(0.52)), BRASS, { segments: 24 }))); b.parts.push(tagged("trim", turned(curveOf([[0.3, 0], [0.8, 0.2], [1, 0.7], [0.94, 1]], 3), W * 0.17, H * 0.07, vec3(x, y, z(0.53)), milk, 48, { count: 9, depthMm: 5 }))); b.parts.push(tagged("candles", cyl(W * 0.055, H * 0.13, vec3(x, y, z(0.58)), { colour: "#efe4cc", kind: "matte" }, W * 0.05, 16))); flameBulb(b, curveOf([[0.5, 0], [1, 0.3], [0.8, 0.6], [0.3, 0.9], [0.02, 1]], 3).map(([r, q]) => ({ r: r * W * 0.055, z: q * H * 0.17 })), vec3(x, y, z(0.71)), "#ffd798"); b.emitters.push({ at: vec3(x, y, z(0.79)), radiusMm: W * 0.24, colour: ENVELOPE.bulb, strength: 0.8 }); } } },
  "16929": { extra: (b, { W, D, H, mount }) => { const y0 = -D / 2; const iron = metalMaterial("#3a2a20"); const z = (k: number) => mount + k * H; roundel(b, vec3(0, y0, z(0.24)), W * 0.24, 22, iron); const y = y0 + D * 0.58; b.parts.push(tagged("arm", tubePart(curveOf([[0.06, 0.24], [0.34, 0.12], [0.7, 0.04], [0.98, 0.12], [1, 0.26], [1, 0.34]], 4).map(([t, k]) => vec3(0, y0 + (y - y0) * t, z(k))), W * 0.045, O, iron, { radialSegments: 9, tubularSegments: 36 })), tagged("arm", cyl(W * 0.09, H * 0.1, vec3(0, y, z(0.32)), iron, W * 0.07, 16))); const n = 12; const c = curveOf([[0.09, 0.4], [0.2, 0.5], [0.3, 0.7], [0.36, 0.86]], 4); for (let i = 0; i < n; i++) { const p = (r: number, q: number, d = 0) => { const v = at3(r * W, (i * 360) / n + d, z(q)); return vec3(v.x, v.y + y, v.z); }; b.parts.push(tagged("shade.outside", tubePart(c.map(([r, q]) => p(r, q)), 2.2, O, iron, { radialSegments: 5 }))); if (i % 2) b.parts.push(tagged("shade.outside", tubePart([p(0.36, 0.86, -30), p(0.4, 0.95, -20), p(0.41, 1, 0), p(0.4, 0.95, 20), p(0.36, 0.86, 30)], 2.2, O, iron, { radialSegments: 5, tubularSegments: 20 }))); } for (const [r, q] of [[0.36, 0.86], [0.22, 0.53]] as const) b.parts.push(tagged("shade.outside", torus(r * W, 2.4, vec3(0, y, z(q)), iron, { segments: 36 }))); b.parts.push(tagged("candles", cyl(9, H * 0.13, vec3(0, y, z(0.42)), { colour: "#e8dcc4", kind: "matte" }, 9, 12)), tagged("bulb", lathe([{ r: 6, z: 0 }, { r: 12, z: 14 }, { r: 7, z: 32 }, { r: 1, z: 48 }], vec3(0, y, z(0.55)), { colour: "#ffd48c", kind: "emissive" }, { segments: 14 }))); b.emitters.push({ at: vec3(0, y, z(0.65)), radiusMm: W * 0.4, colour: ENVELOPE.bulb, strength: 0.9 }); } },
  "15769": { extra: (b, { W, D, H, mount }) => { const y0 = -D / 2; const horn: MaterialRef = { colour: "#a98f68", kind: "gloss", shine: "satin" }; const tip: MaterialRef = { colour: "#cdb78f", kind: "gloss", shine: "satin" }; const p = (x: number, y: number, z: number) => vec3(x * W, y0 + y * D, mount + z * H); const antler = (pts: Vec3[], r: number) => { const parts = 12; const c = curveOf(pts.map((q) => [q.x, q.z] as [number, number]), 8); const ys = (i: number) => { const t = (i / (c.length - 1)) * (pts.length - 1); const k = Math.min(pts.length - 2, Math.floor(t)); return pts[k].y + (pts[k + 1].y - pts[k].y) * (t - k); }; const step = Math.max(1, Math.floor((c.length - 1) / parts)); for (let i = 0; i < parts; i++) { const cut = c.slice(i * step, i === parts - 1 ? undefined : (i + 1) * step + 1); if (cut.length < 2) continue; b.parts.push(tagged("arm", tubePart(cut.map(([x, z], j) => vec3(x, ys(i * step + j), z)), r * (1 - i * 0.065), O, i > 7 ? tip : horn, { radialSegments: 9, tubularSegments: 4 })), tagged("arm", sphere(r * (1 - i * 0.065), vec3(cut[cut.length - 1][0], ys(i * step + cut.length - 1), cut[cut.length - 1][1]), i > 7 ? tip : horn, 9))); } }; const r = W * 0.036; roundel(b, vec3(0.02 * W, y0, mount + 0.5 * H), W * 0.17, 22, { colour: "#9d835c", kind: "matte" }); antler([p(0.02, 0.2, 0.52), p(0.2, 0.4, 0.62), p(0.27, 0.6, 0.78), p(0.2, 0.7, 0.92), p(0.06, 0.66, 1)], r * 1.2); antler([p(0.2, 0.45, 0.64), p(0, 0.6, 0.76), p(-0.22, 0.7, 0.8), p(-0.42, 0.72, 0.86)], r); antler([p(0.02, 0.2, 0.5), p(-0.14, 0.4, 0.38), p(-0.2, 0.6, 0.2), p(-0.4, 0.66, 0.06)], r * 1.2); antler([p(-0.16, 0.46, 0.34), p(0.02, 0.6, 0.28), p(0.24, 0.7, 0.24), p(0.46, 0.72, 0.18)], r); antler([p(-0.14, 0.42, 0.38), p(-0.3, 0.5, 0.44), p(-0.46, 0.62, 0.42)], r * 0.8); antler([p(0.02, 0.6, 0.28), p(0.08, 0.7, 0.14), p(0.04, 0.72, 0)], r * 0.8); for (const [x, z] of [[-0.18, 0.8], [0.26, 0.25]] as const) { const q = p(x, 0.7, z); b.parts.push(tagged("trim", cyl(W * 0.05, 10, vec3(q.x, q.y, q.z + r * 0.5), { colour: "#8a744e", kind: "matte" }, W * 0.05, 14)), tagged("candles", cyl(W * 0.034, H * 0.1, vec3(q.x, q.y, q.z + r * 0.5 + 8), { colour: "#cbb58a", kind: "matte" }, W * 0.03, 14)), tagged("bulb", lathe(curveOf([[0.5, 0], [1, 0.3], [0.8, 0.6], [0.3, 0.9], [0.02, 1]], 3).map(([a, c]) => ({ r: a * W * 0.034, z: c * H * 0.09 })), vec3(q.x, q.y, q.z + r * 0.5 + 8 + H * 0.1), { colour: "#ffd798", kind: "emissive" }, { segments: 14 }))); b.emitters.push({ at: vec3(q.x, q.y, q.z + H * 0.16), radiusMm: W * 0.2, colour: ENVELOPE.bulb, strength: 0.8 }); } } },
};
Object.assign(TRACES, MORE);
/** A lamp the shape of a flame: its glow, and the thin glass round it. */
function flameBulb(b: ItemBuild, line: { r: number; z: number }[], at: Vec3, colour: string): void {
  b.parts.push(tagged("bulb", lathe(line, at, { colour, kind: "emissive" }, { segments: 14 })));
  b.parts.push(tagged("bulb", lathe(line.map((p) => ({ r: p.r * 1.18 + 1, z: p.z * 1.06 })), at, { colour, kind: "glass", opacity: 0.3, noShadow: true, glass: "bulb" }, { segments: 14 })));
}
/** A round backplate flat on the wall, its face stepped. */
function roundel(b: ItemBuild, at: Vec3, r: number, deep: number, m: MaterialRef): void {
  const ring = (q: number, y: number) => Array.from({ length: 33 }, (_, i) => vec3(at.x + Math.cos((i / 32) * 2 * Math.PI) * q, at.y + y, at.z + Math.sin((i / 32) * 2 * Math.PI) * q));
  b.parts.push(tagged("base", { shape: "sheet", facing: "own", rows: [ring(r, 0), ring(r, deep * 0.5), ring(r * 0.94, deep * 0.62), ring(r * 0.72, deep * 0.72), ring(r * 0.66, deep), ring(0.5, deep)], at: O, material: { ...m, twoSided: true } } as Part));
}
/** A backplate cast as a leafed shield: a long heart of metal, scrolls down both its edges. */
function shield(b: ItemBuild, half: number, z0: number, h: number, y0: number, m: MaterialRef): void {
  const line = curveOf([[0.06, 0], [0.34, 0.12], [0.6, 0.34], [0.94, 0.56], [0.82, 0.78], [0.4, 0.88], [0.3, 0.95], [0.04, 1]], 4);
  const rows = line.map(([r, t]) => [-1, -0.5, 0, 0.5, 1].map((u) => vec3(u * r * half, y0 + 6 + 20 * (1 - u * u) * Math.min(1, r * 1.6), z0 + t * h)));
  b.parts.push(tagged("base", { shape: "sheet", facing: "own", rows, at: O, material: { ...m, twoSided: true } } as Part));
  for (const s of [-1, 1]) {
    b.parts.push(tagged("base", tubePart(line.map(([r, t]) => vec3(s * r * half, y0 + 9, z0 + t * h)), half * 0.075, O, m, { radialSegments: 7, tubularSegments: 40 })));
    for (const [x, t, turn] of [[0.8, 0.62, 1], [0.55, 0.3, -1], [0.45, 0.86, 1]] as const) b.parts.push(tagged("base", tubePart(Array.from({ length: 15 }, (_, i) => { const a = (i / 14) * 5.2; const r = half * 0.26 * (1 - i / 20); return vec3(s * (x * half + Math.cos(a) * r), y0 + 18, z0 + t * h + turn * Math.sin(a) * r); }), half * 0.055, O, m, { radialSegments: 6, tubularSegments: 28 })));
  }
}

/** The lamp traced as `id`, or false when there is none. */
export function buildTracedLamp(b: ItemBuild, id: string, room: LampRoom): boolean {
  const t = TRACES[id];
  if (!t) return false;
  const { R, H } = room;
  for (const s of t.stand ?? []) {
    const line = s.hard ? s.line.map(([r, z]) => [r, z] as [number, number]) : curveOf(s.line.map(([r, z]) => [r, z] as [number, number]), 4);
    const profile = line.map(([r, z]) => ({ r: r * R * (s.square ? Math.SQRT2 : 1), z: z * H }));
    const part: Part = s.square ? ({ shape: "lathe", profile, at: O, segments: 4, phiStartDeg: 45, faceted: true, material: s.m } as Part) : s.flutes ? turned(line, R, H, O, s.m, 64, { count: s.flutes[0], depthMm: s.flutes[1] * R }) : lathe(profile, O, s.m, { segments: 64 });
    b.parts.push(s.square ? tagged("base", part) : fittedPart(tagged("base", part)));
  }
  const sh = t.shade;
  if (sh) {
    const [z0, z1] = [sh.from[1] * H, sh.to[1] * H];
    const m = typeof sh.cloth === "function" ? sh.cloth(z0, z1, R) : sh.cloth;
    const up = (t1: number) => z0 + (z1 - z0) * t1;
    const line = sh.via ? curveOf([[sh.from[0], 0], ...sh.via.map(([r, q]) => [r, q] as [number, number]), [sh.to[0], 1]], 4).map(([r, q]) => ({ r: r * R, z: up(q) })) : [0, 0.5, 1].map((q) => ({ r: (sh.from[0] + (sh.to[0] - sh.from[0]) * q) * R, z: up(q) }));
    const trim: MaterialRef | null = sh.trim ? (sh.trim[2] ? metalMaterial(sh.trim[0]) : { colour: sh.trim[0], kind: "matte" }) : null;
    if (sh.square) {
      const c = (i: number, k: number, z: number) => vec3(k * R * [1, -1, -1, 1][i % 4], k * R * [1, 1, -1, -1][i % 4], z);
      for (let i = 0; i < 4; i++) {
        const rows = line.map((p) => { const [a, d] = [c(i, p.r / R, p.z), c(i + 1, p.r / R, p.z)]; return [0, 0.5, 1].map((u) => vec3(a.x + (d.x - a.x) * u, a.y + (d.y - a.y) * u, p.z)); });
        b.parts.push(tagged("shade.outside", { shape: "sheet", facing: "own", rows, at: O, material: m } as Part));
        if (trim) for (const p of [line[0], line[line.length - 1]]) b.parts.push(tagged("trim", rod(c(i, p.r / R, p.z), c(i + 1, p.r / R, p.z), sh.trim![1], trim, 6)));
      }
    } else {
      b.parts.push(fittedPart(tagged("shade.outside", lathe(line, O, m, { segments: 72 }))));
      if (sh.inside) b.parts.push(tagged("shade.inside", lathe(line.map((p) => ({ r: p.r - 3, z: p.z })), O, { colour: sh.inside, kind: "lit", side: "back" }, { segments: 56 })));
      if (trim) for (const p of [line[0], line[line.length - 1]]) b.parts.push(tagged("trim", torus(p.r + 0.6, sh.trim![1], vec3(0, 0, p.z), trim, { segments: 72 })));
      if (sh.gores) for (let i = 0; i < sh.gores[0]; i++) b.parts.push(tagged("trim", tubePart(line.map((p) => at3(p.r + 0.6, (i * 360) / sh.gores![0] + 12, p.z)), 1.6, O, { colour: sh.gores[1], kind: "matte" }, { radialSegments: 5 })));
    }
  }
  t.extra?.(b, room);
  if (!b.emitters.length) {
    const z = ((sh ? sh.from[1] + sh.to[1] : 1.6) / 2) * H;
    bulbInside(b, vec3(0, 0, z), Math.min(32, R * 0.16));
    b.emitters.push({ at: vec3(0, 0, z), radiusMm: R * 0.8, colour: ENVELOPE.bulb, strength: 1 });
  }
  return true;
}
export const TRACED_LAMP_IDS: readonly string[] = Object.keys(TRACES);

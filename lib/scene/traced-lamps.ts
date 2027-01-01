// TABLE AND FLOOR LAMPS traced from their own photographs, as data: the outline of what stands (r in half the
// lamp's width, z in its height), what each stretch is made of, and the shade over it. A lamp of the usual kind is
// one entry here; what no outline says (a wire cage, a facet shade) is an `extra`.
// Long form: docs/decisions/scene-3d.md "A surface has a craft".
//
// PURE — no three. Run: npm run check:scene-craft
import type { PatternColour } from "@/lib/catalog/finish";
import type { PartKey } from "@/lib/catalog/part-registry";
import { rod } from "./cage";
import type { ItemBuild } from "./collect";
import { WIRE_KEY } from "./crystal-skin";
import { PLUME_LONG, seededBy } from "./craft";
import { turned } from "./crystal-arms";
import { BRUSHED_BRASS, cartouche, chased, drawnOn, greenery, horn, smocking, turnedWood } from "./lamp-details";
import { acanthus } from "./lanterns";
import { bulbThrough, ENVELOPE, metalMaterial } from "./materials";
import { fittedPart } from "./pattern";
import { BLACK_M, box, bulbInside, cyl, hairpins, lathe, polar, sphere, torus, tubePart } from "./pendant-kit";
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
  /** How much of the lamp gets out (1): a black shade keeps nearly all of it in. */
  lamp?: number;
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
const BRASS = BRUSHED_BRASS;
const BLACK: MaterialRef = { colour: "#19191b", kind: "gloss", shine: "satin" };
const IVORY: MaterialRef = { colour: "#ded4c0", kind: "gloss", shine: "satin" };
const WHITE: MaterialRef = { colour: "#d6d3cc", kind: "gloss", shine: "satin" };
const wood = (colour: string): MaterialRef => ({ colour, kind: "matte", texture: "timber" });

const glowing = (colour: string, pattern?: ScenePattern) => (z0: number, z1: number): MaterialRef => bulbThrough({ colour, kind: "lit", twoSided: true, ...(pattern ? { pattern } : {}) }, z0, z1);
const linen = (colour = "#f1e4cb") => glowing(colour, { kind: "linen", fine: true, even: true });
const pleats = (colour: string, k: number) => (z0: number, z1: number, R: number) => glowing(colour, { kind: "pleats", sizeMm: Math.max(5, Math.round(R * k)) })(z0, z1);
/** Gathered cloth, each fold its own width. */
const gathers = (colour: string, k: number) => (z0: number, z1: number, R: number) => glowing(colour, { kind: "pleats", sizeMm: Math.max(8, Math.round(R * k)), soft: true })(z0, z1);
/** A white-washed casting. */
const WASHED: MaterialRef = { colour: "#cdc4b4", kind: "matte" };
const WIRE: MaterialRef = { colour: "#b98b60", kind: "gloss", shine: "satin" };
const dark = (colour = "#17171a"): MaterialRef => ({ colour, kind: "fabric", twoSided: true });

// ── turned posts ────────────────────────────────────────────────────────────────────────────────
/** A classic turned post between two heights, `w` its widest swell. */
const post = (z0: number, z1: number, w: number, m: MaterialRef): Stretch => ({
  m,
  line: ([[0.62, 0], [0.42, 0.05], [0.72, 0.1], [0.5, 0.14], [0.8, 0.24], [1, 0.34], [0.78, 0.44], [0.42, 0.52], [0.66, 0.55], [0.4, 0.58], [0.56, 0.66], [0.72, 0.73], [0.46, 0.82], [0.36, 0.88], [0.6, 0.91], [0.34, 0.94], [0.36, 1]] as const).map(([r, t]) => [r * w, z0 + (z1 - z0) * t] as const),
});
/** A slim cast post in lengths, a knuckle of rings between each and the next (16921, 16924, 16925, 16926). */
const jointed = (z0: number, z1: number, w: number, m: MaterialRef): Stretch => ({
  m,
  line: ([[1.1, 0], [0.7, 0.03], [0.95, 0.06], [0.6, 0.09], [0.66, 0.15], [0.52, 0.25], [0.9, 0.285], [0.72, 0.31], [0.98, 0.335], [0.58, 0.365], [0.7, 0.44], [0.54, 0.54], [0.94, 0.575], [0.7, 0.6], [0.92, 0.63], [0.52, 0.66], [0.62, 0.74], [0.5, 0.83], [0.86, 0.865], [0.6, 0.9], [0.5, 1]] as const).map(([r, t]) => [r * w, z0 + (z1 - z0) * t] as const),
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
  b.parts.push(tagged("base", turned(curveOf([[0.86, 0.3], [0.82, 0.42], [0.6, 0.6], [0.34, 0.8], [0.2, 1]], 3), r * R, h * H, O, chased(m, Math.max(24, r * R * 0.5)), 48, { count: 8, depthMm: r * R * 0.06 })));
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
/** An upright filament lamp standing in its holder. */
const uprightBulb = (z: number, r: number, socket: MaterialRef = BLACK_M): Extra => (b, { R, H }) => {
  const q = r * R;
  b.parts.push(tagged("candles", cyl(q * 0.46, q * 1.1, vec3(0, 0, z * H - q * 1.1), socket, q * 0.46, 18)));
  b.parts.push(tagged("bulb", lathe(curveOf([[0.4, 0], [0.42, 0.25], [0.86, 1], [1, 1.7], [0.72, 2.5], [0.2, 2.85], [0.02, 2.9]], 3).map(([a, c]) => ({ r: a * q, z: c * q })), vec3(0, 0, z * H), { colour: "#ffb765", kind: "glass", opacity: 0.26, glass: "bulb", noShadow: true }, { segments: 24 })));
  b.parts.push(tagged("bulb", hairpins(vec3(0, 0, z * H + q * 0.45), q * 0.42, q * 1.8, 6)));
  b.emitters.push({ at: vec3(0, 0, z * H + q * 1.4), radiusMm: q * 3.4, colour: ENVELOPE.bulb, strength: 1 });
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
  const n = 24;
  const [a, c] = [z0 * H, H];
  const band = (c - a) * 0.075;
  for (let i = 0; i < n; i++) {
    const rows = Array.from({ length: 17 }, (_, j) => {
      const t = j / 16;
      const z = a + band + (c - a - 2 * band) * t;
      const r = (r0 + ((r1 - r0) * (z - a)) / (c - a)) * R + 1.5;
      return [-1, -0.33, 0.33, 1].map((u) => at3(r, (i + 0.27 * u) * (360 / n) + -8 * Math.sin(t * Math.PI * 1.7 + 0.5) + 16 * t, z));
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
    // A panel, not a seam, faces the eye.
    const deg = (u: number) => ((i + u - 0.5) * 360) / o.n - 90;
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
        const p = polar(c[0][0] * R * (1 + 0.075 * t * Math.sin(k * 1.15)), deg(u));
        return vec3(p.x, p.y, z0 - o.dip * H * Math.sin(u * Math.PI) - o.ruffle! * H * t);
      }));
      b.parts.push(tagged("fringe", { shape: "sheet", facing: "own", rows: frill, at: O, material: m } as Part));
    }
  }
};

/** An arabesque printed round a drum: pairs of scrolls that throw smaller ones, leaves down their backs (46373). */
const arabesque = (z0: number, z1: number): Extra => (b, { R, H }) => {
  const ink: MaterialRef = { colour: "#8a6650", kind: "matte" };
  const [lo, tall, n] = [z0 * H, (z1 - z0) * H, 6];
  const cell = 360 / n;
  const deg = (mm: number) => (mm / R) * (180 / Math.PI);
  const curl = (cx: number, cz: number, r: number, from: number, turns: number, s: number) => Array.from({ length: 24 }, (_, i) => { const t = i / 23; const a = from + turns * 2 * Math.PI * t; const q = r * (1 - t * 0.86); return [cx + s * deg(Math.cos(a) * q), cz + Math.sin(a) * q] as const; });
  const paths: (readonly (readonly [number, number])[])[] = [];
  for (let i = 0; i < n; i++)
    for (const s of [-1, 1]) {
      const mid = i * cell;
      const big = tall * 0.3;
      const x = mid + s * cell * 0.25;
      paths.push(curl(x, lo + tall * 0.36, big, 2.6, 1.6, s), curl(mid + s * cell * 0.43, lo + tall * 0.72, big * 0.5, -0.6, -1.3, s), curl(mid + s * cell * 0.1, lo + tall * 0.78, big * 0.42, 3.6, 1.2, s));
      paths.push([[mid + s * cell * 0.02, lo + tall * 0.1], [mid + s * cell * 0.04, lo + tall * 0.45], [mid + s * cell * 0.1, lo + tall * 0.72]]);
      for (let k = 0; k < 7; k++) { const a = 1.4 + k * 0.62; const [px, pz] = [x + s * deg(Math.cos(a) * big), lo + tall * 0.36 + Math.sin(a) * big]; paths.push([[px, pz], [px + s * deg(Math.cos(a + 0.5) * big * 0.2), pz + Math.sin(a + 0.5) * big * 0.2], [px + s * deg(Math.cos(a + 0.9) * big * 0.34), pz + Math.sin(a + 0.9) * big * 0.34]]); }
    }
  drawnOn(b, R, paths, 1.5, ink);
};
/** A net of six-sided cells standing round a pole: each wire swings to its neighbour and back (46244). */
const honeycomb = (r: number, z0: number, z1: number, n: number, mm: number, m: MaterialRef): Extra => (b, { R, H }) => {
  const rows = 56;
  for (let i = 0; i < n; i++) {
    const points = Array.from({ length: rows + 1 }, (_, j) => at3(r * R, ((i + ((i + Math.floor(j / 2)) % 2 ? 0.46 : 0.04) * (i % 2 ? -1 : 1)) * 360) / n, (z0 + ((z1 - z0) * j) / rows) * H));
    for (let j = 0; j < rows; j++) b.parts.push(tagged("stem", rod(points[j], points[j + 1], mm, m, 5)));
  }
  for (const z of [z0, z1]) b.parts.push(tagged("stem", torus(r * R, mm, vec3(0, 0, z * H), m, { segments: 40 })));
};
/** Cut crystal threaded on a rod: balls, flat rounds and long blocks by turns, a gilt ring between (15640). */
const crystalStack = (z0: number, z1: number): Stretch[] => {
  const cut: MaterialRef = { colour: "#f3efe6", kind: "crystal", opacity: 0.42 };
  const order = ["ball", "round", "ball", "block", "round", "round", "ball", "long", "round", "ball", "block", "round", "ball", "round", "long", "round", "ball", "round", "ball"] as const;
  const tall = { ball: 1.1, round: 0.55, block: 1.3, long: 2.4, ring: 0.2 };
  const unit = (z1 - z0) / order.reduce((a, k) => a + tall[k] + tall.ring, 0);
  const out: Stretch[] = [];
  let z = z0;
  for (const k of order) {
    const h = tall[k] * unit;
    if (k === "ball") out.push({ m: cut, line: [[0.03, z], [0.085, z + h * 0.3], [0.085, z + h * 0.7], [0.03, z + h]], flutes: [8, 0.014] });
    else if (k === "round") out.push({ m: cut, hard: true, line: [[0.05, z], [0.1, z + h * 0.4], [0.1, z + h * 0.6], [0.05, z + h]] });
    else out.push({ m: cut, hard: true, flutes: [6, 0.02], line: [[0.05, z], [0.05, z + h * 0.04], [0.08, z + h * 0.06], [0.08, z + h * 0.5], [0.08, z + h * 0.94], [0.05, z + h * 0.96], [0.05, z + h]] });
    out.push({ m: BRASS, hard: true, line: [[0.045, z + h], [0.045, z + h + tall.ring * unit]] });
    z += h + tall.ring * unit;
  }
  return out;
};

// ── the lamps ───────────────────────────────────────────────────────────────────────────────────
const LIME = (size: number) => worn("#c9bda6", "#6b452a", size);
const TRACES: Record<string, Trace> = {
  // Jars of worn glaze and lime.
  "45477": { stand: [disc(0.42, 0.055), { m: { colour: "#a08a62", kind: "gloss", shine: "satin", pattern: { kind: "worn", sizeMm: 260, colour: "#3a2413", colours: ["#56683e", "#a4602e", "#d0c09c", "#33231a"] } }, line: [[0.36, 0.055], [0.38, 0.075], [0.56, 0.17], [0.76, 0.27], [0.8, 0.32], [0.7, 0.38], [0.42, 0.435], [0.31, 0.455], [0.32, 0.475], [0.39, 0.495], [0.36, 0.505], [0.1, 0.5]] }, neck(0.49, 0.64)], shade: { from: [1, 0.62], to: [0.45, 1], cloth: linen("#efe2c8") } },
  "45478": { stand: [disc(0.4, 0.05), { m: { colour: "#4c3728", kind: "matte", pattern: { kind: "worn", sizeMm: 240, colour: "#1d140f", colours: ["#5c6b48", "#8a4f28", "#2c2019", "#6b5a44"] } }, line: [[0.32, 0.05], [0.34, 0.07], [0.5, 0.18], [0.6, 0.3], [0.56, 0.38], [0.38, 0.42], [0.33, 0.43], [0.35, 0.455], [0.34, 0.51], [0.3, 0.53], [0.09, 0.525]] }, neck(0.52, 0.65)], shade: { from: [1, 0.63], to: [0.45, 1], cloth: linen("#dcc08e") } },
  "45479": { stand: [disc(0.42, 0.045), { m: worn("#5e412b", "#20160f", 300), line: [[0.34, 0.045], [0.4, 0.09], [0.56, 0.2], [0.62, 0.32], [0.56, 0.43], [0.36, 0.5], [0.25, 0.52], [0.3, 0.545], [0.27, 0.55], [0.08, 0.545]] }, neck(0.54, 0.62)], shade: { from: [1, 0.6], to: [0.6, 1], cloth: linen("#e0c691") } },
  "45476": { stand: [disc(0.36, 0.03), { m: worn("#d3ccb8", "#8d7d66", 220), line: [[0.32, 0.03], [0.34, 0.06], [0.48, 0.2], [0.61, 0.34], [0.58, 0.43], [0.4, 0.49], [0.3, 0.51], [0.35, 0.53], [0.32, 0.54], [0.09, 0.535]] }, neck(0.53, 0.66)], shade: { from: [1, 0.64], to: [0.44, 1], cloth: linen("#efe4cd") } },
  "45480": { stand: [{ m: worn("#b0aa9c", "#5b554a", 200), line: [[0.27, 0], [0.3, 0.02], [0.38, 0.14], [0.45, 0.3], [0.45, 0.39], [0.36, 0.46], [0.24, 0.5], [0.22, 0.56], [0.27, 0.61], [0.3, 0.62], [0.27, 0.625], [0.08, 0.62]] }, neck(0.6, 0.66)], shade: { from: [1, 0.645], to: [0.43, 1], cloth: linen("#ead9b8") }, extra: handles([[0.26, 0.615], [0.42, 0.62], [0.46, 0.6], [0.45, 0.5], [0.42, 0.41]], 0.035, worn("#b0aa9c", "#5b554a", 200)) },
  "45503": { stand: [disc(0.52, 0.055), { m: LIME(260), line: [[0.44, 0.055], [0.48, 0.08], [0.6, 0.2], [0.63, 0.32], [0.58, 0.46], [0.42, 0.55], [0.27, 0.58], [0.25, 0.6], [0.09, 0.6]] }, neck(0.59, 0.71)], shade: { from: [1, 0.69], to: [0.46, 1], cloth: linen("#f1e3c8") } },
  "45504": { stand: [disc(0.44, 0.05), { m: LIME(240), line: [[0.36, 0.05], [0.36, 0.08], [0.48, 0.13], [0.65, 0.24], [0.67, 0.31], [0.6, 0.41], [0.4, 0.48], [0.26, 0.5], [0.27, 0.53], [0.25, 0.54], [0.09, 0.54]] }, neck(0.53, 0.67)], shade: { from: [1, 0.65], to: [0.44, 1], cloth: linen("#f1e3c8") } },
  "45505": { stand: [disc(0.52, 0.055), { m: LIME(250), line: [[0.44, 0.055], [0.5, 0.08], [0.7, 0.18], [0.78, 0.29], [0.72, 0.41], [0.5, 0.5], [0.27, 0.53], [0.24, 0.56], [0.28, 0.59], [0.26, 0.6], [0.09, 0.595]] }, neck(0.59, 0.71)], shade: { from: [1, 0.69], to: [0.43, 1], cloth: linen("#f1e3c8") }, extra: handles([[0.44, 0.515], [0.55, 0.53], [0.62, 0.515], [0.63, 0.47]], 0.04, LIME(250)) },
  "45472": { stand: [{ m: chased({ colour: "#211914", kind: "gloss", shine: "satin" }, 150, "hammered"), line: [[0.33, 0], [0.34, 0.03], [0.32, 0.05], [0.5, 0.09], [0.76, 0.17], [0.92, 0.27], [0.94, 0.305], [0.9, 0.32], [0.84, 0.41], [0.56, 0.51], [0.28, 0.555], [0.22, 0.575], [0.26, 0.595], [0.08, 0.6]] }, neck(0.59, 0.65)], shade: { from: [1, 0.63], to: [0.83, 1], cloth: dark(), inside: "#c98f3a", trim: ["#a8895a", 3, true] } },
  // Painted porcelain.
  "45500": { stand: [disc(0.47, 0.045), { m: painted("#cbc4a4", "#8a5826", 210), line: [[0.4, 0.045], [0.42, 0.07], [0.52, 0.2], [0.63, 0.37], [0.61, 0.47], [0.46, 0.53], [0.32, 0.545], [0.32, 0.58]] }, { m: { colour: "#c8c0a0", kind: "gloss" }, line: [[0.4, 0.58], [0.41, 0.592], [0.34, 0.6], [0.32, 0.63], [0.16, 0.66], [0.1, 0.665], [0.1, 0.69]] }, neck(0.67, 0.72)], shade: { from: [1, 0.7], to: [0.42, 1], cloth: linen("#f3e8d0") } },
  "45501": { stand: [{ m: BRASS, line: [[0.42, 0], [0.42, 0.012], [0.36, 0.025], [0.32, 0.06], [0.34, 0.075]] }, { m: painted("#cdd4e0", "#14308a", 150, true), line: [[0.34, 0.075], [0.36, 0.1], [0.44, 0.26], [0.51, 0.39], [0.48, 0.45], [0.31, 0.49], [0.28, 0.52], [0.34, 0.555], [0.33, 0.56], [0.1, 0.56]] }, { m: BRASS, line: [[0.2, 0.555], [0.2, 0.57], [0.09, 0.58], [0.14, 0.61], [0.07, 0.63], [0.07, 0.67]] }], shade: { from: [1, 0.65], to: [0.4, 1], cloth: glowing("#e6ebf4", { kind: "vines", sizeMm: 200, colour: "#0f2f96", full: true }) } },
  "45502": { stand: [{ m: BRASS, line: [[0.44, 0], [0.44, 0.012], [0.37, 0.025], [0.33, 0.055], [0.35, 0.07]] }, { m: painted("#cdd4e0", "#14308a", 170, true), line: [[0.35, 0.07], [0.36, 0.1], [0.45, 0.22], [0.52, 0.35], [0.48, 0.42], [0.3, 0.46], [0.26, 0.475]] }, { m: painted("#cdd4e0", "#14308a", 120, true), line: [[0.3, 0.475], [0.31, 0.485], [0.25, 0.5], [0.22, 0.53], [0.11, 0.55], [0.08, 0.555]] }, { m: BRASS, line: [[0.12, 0.55], [0.12, 0.565], [0.07, 0.575], [0.11, 0.6], [0.06, 0.61], [0.06, 0.63]] }], shade: { from: [1, 0.61], to: [0.42, 1], cloth: glowing("#e6ebf4", { kind: "vines", sizeMm: 260, colour: "#0f2f96", full: true }) } },
  "46373": { stand: [{ m: worn("#cbbba8", "#a38f79", 200), square: true, hard: true, line: [[0.36, 0], [0.36, 0.09], [0.3, 0.1], [0.01, 0.1]] }, { m: worn("#cdbeac", "#97806a", 220), line: [[0.32, 0.1], [0.34, 0.115], [0.24, 0.14], [0.17, 0.165], [0.26, 0.18], [0.27, 0.19], [0.16, 0.205], [0.28, 0.25], [0.34, 0.31], [0.34, 0.36], [0.36, 0.375], [0.36, 0.39], [0.26, 0.41], [0.2, 0.46], [0.16, 0.54], [0.2, 0.565], [0.25, 0.58], [0.25, 0.6], [0.16, 0.61], [0.08, 0.625]] }, neck(0.62, 0.67)], shade: { from: [1, 0.65], to: [1, 1], cloth: linen("#dcc3ae") }, extra: arabesque(0.7, 0.93) },
  // Stone, card and metal.
  "45471": { stand: [{ m: chased({ colour: "#2b2a2b", kind: "matte" }, 260, "rough"), flutes: [7, 0.17], line: [[0.46, 0], [0.54, 0.02], [0.59, 0.14], [0.6, 0.36], [0.55, 0.47], [0.4, 0.525], [0.1, 0.53]] }, neck(0.52, 0.6, metalMaterial("#7a4a34"))], shade: { from: [1, 0.58], to: [0.6, 1], cloth: glowing("#1b1918", { kind: "stripes", colours: ["#0e0d0e", "#1d1917", "#8a6444"], widthsMm: [9, 4, 7], direction: "along" }), trim: ["#141415", 4] } },
  "45495": { stand: [{ m: { colour: "#1d1d1f", kind: "matte" }, line: [[0.29, 0], [0.29, 0.09], [0.26, 0.1]], hard: true }, { m: { colour: "#020202", kind: "matte" }, hard: true, line: Array.from({ length: 9 }, (_, i) => { const z = 0.1 + i * 0.047; const r = 0.47 + 0.02 * Math.sin(i * 2.1); return [[0.27, z], [r - 0.01, z + 0.019], [r, z + 0.022], [r, z + 0.026], [r - 0.01, z + 0.029], [0.27, z + 0.046]] as [number, number][]; }).flat() }, neck(0.52, 0.66, BRASS, 0.06)], shade: { from: [1, 0.64], to: [1, 1], cloth: { colour: "#1c1d20", kind: "gloss", shine: "satin", twoSided: true }, inside: "#d9b06a" }, lamp: 0.12 },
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
  "46378": { stand: [disc(0.54, 0.065), { m: { colour: "#ece3bf", kind: "fabric", pattern: { kind: "stripes", colours: ["#2c2b2c", "#ece3bf"], widthsMm: [19, 19], direction: "along" } }, hard: true, line: [[0.43, 0.065], [0.4, 0.54]] }], shade: { from: [1, 0.53], to: [1, 1], cloth: glowing("#efe6c4", { kind: "stripes", colours: ["#2c2b2c", "#efe6c4"], widthsMm: [24, 24], direction: "along" }) }, lamp: 0.55 },
  // Domes of cloth and of milk glass.
  "46382": { stand: [foot(0.4, 0.1, 0.07, metalMaterial("#a8885c")), { m: metalMaterial("#a8885c"), hard: true, line: [[0.045, 0.09], [0.045, 0.6]] }], extra: all(scallops({ n: 10, line: [[1, 0.53], [0.97, 0.64], [0.84, 0.8], [0.58, 0.93], [0.26, 0.99], [0.04, 1]], dip: 0.04, cloth: linen("#ecd6a4"), rib: { colour: "#8f7648", kind: "matte" }, ribMm: 1.6, puff: 0.02, ruffle: 0.06 })) },
  "46383": { stand: [{ m: BRASS, line: [[0.48, 0], [0.48, 0.035], [0.45, 0.045], [0.3, 0.06], [0.14, 0.085], [0.09, 0.11], [0.1, 0.125], [0.05, 0.135]] }, { m: BRASS, hard: true, line: [[0.04, 0.1], [0.04, 0.7]] }], extra: all(scallops({ n: 8, line: [[1, 0.63], [0.92, 0.75], [0.74, 0.87], [0.48, 0.95], [0.18, 0.975]], dip: 0.05, cloth: linen("#f3e4c8"), rib: { colour: "#d8c39c", kind: "matte" }, ribMm: 2 }), (b, { R, H }) => { b.parts.push(tagged("trim", cyl(R * 0.19, H * 0.028, vec3(0, 0, H * 0.97), { colour: "#ead9bb", kind: "fabric" }, R * 0.19, 28))); }) },
  "46744": { stand: [{ m: BRASS, hard: true, line: [[0.49, 0], [0.5, 0.006], [0.5, 0.062], [0.48, 0.068], [0.3, 0.072]] }, { m: BRASS, line: [[0.3, 0.072], [0.24, 0.09], [0.12, 0.11], [0.16, 0.125], [0.16, 0.14], [0.09, 0.155], [0.15, 0.175], [0.15, 0.19], [0.08, 0.21], [0.085, 0.32], [0.12, 0.38], [0.2, 0.415], [0.21, 0.43], [0.12, 0.45], [0.16, 0.475], [0.08, 0.55]] }], extra: all(scallops({ n: 8, line: [[0.84, 0.5], [0.96, 0.6], [1, 0.7], [0.88, 0.82], [0.6, 0.9], [0.2, 0.93]], dip: 0.028, cloth: (z0, z1) => bulbThrough({ colour: "#f4e2b4", kind: "lit", twoSided: true }, z0, z1), rib: BRASS, ribMm: 4, puff: 0.09 }), (b, { R, H }) => { b.parts.push(tagged("trim", lathe(curveOf([[0.22, 0.92], [0.2, 0.94], [0.08, 0.955], [0.11, 0.97], [0.03, 0.99], [0.01, 1]], 3).map(([r, z]) => ({ r: r * R, z: z * H })), O, BRASS, { segments: 24 }))); }) },
  // Turned posts under cloth.
  "45498": { stand: [foot(0.58, 0.07, 0.3, BRASS), { m: { colour: "#eef2f4", kind: "crystal", opacity: 0.4 }, square: true, hard: true, line: [[0.2, 0.07], [0.22, 0.08], [0.22, 0.12], [0.2, 0.13]] }, { m: BRASS, line: [[0.12, 0.125], [0.2, 0.14], [0.08, 0.17], [0.14, 0.185]] }, { m: { colour: "#eef2f4", kind: "crystal", opacity: 0.4 }, flutes: [12, 0.02], line: [[0.12, 0.185], [0.2, 0.24], [0.31, 0.35], [0.33, 0.42], [0.24, 0.46], [0.16, 0.47]] }, { m: BRASS, line: [[0.22, 0.465], [0.22, 0.48], [0.08, 0.505], [0.12, 0.52]] }, { m: { colour: "#eef2f4", kind: "crystal", opacity: 0.4 }, line: [[0.12, 0.52], [0.2, 0.545], [0.12, 0.565], [0.18, 0.585], [0.06, 0.59]] }, { m: BRASS, hard: true, line: [[0.05, 0.585], [0.05, 0.68]] }], shade: { from: [1, 0.655], to: [0.6, 1], cloth: linen("#f3eadb"), trim: ["#c39243", 3.4, true] } },
  "16916": { stand: [{ m: IVORY, line: [[0.56, 0], [0.56, 0.012], [0.5, 0.02], [0.52, 0.03], [0.34, 0.045], [0.16, 0.07], [0.15, 0.085], [0.19, 0.095], [0.12, 0.11], [0.09, 0.13], [0.085, 0.4], [0.085, 0.62], [0.15, 0.635], [0.1, 0.65], [0.16, 0.69], [0.13, 0.72], [0.17, 0.735], [0.08, 0.76]] }], shade: { from: [1, 0.74], to: [0.7, 1], cloth: gathers("#f2e2c8", 0.16), trim: ["#ead9ba", 3] }, extra: (b, { R, H }) => smocking(b, R, H * 0.742, R * 0.7, H * 0.998, 16, 2.2, { colour: "#b8946a", kind: "matte" }) },
  "16917": { stand: [{ m: IVORY, line: [[0.36, 0], [0.37, 0.012], [0.32, 0.03], [0.2, 0.05], [0.1, 0.085], [0.07, 0.12], [0.1, 0.17], [0.135, 0.23], [0.12, 0.27], [0.06, 0.315], [0.12, 0.33], [0.06, 0.345], [0.12, 0.36], [0.07, 0.38], [0.13, 0.44], [0.125, 0.48], [0.06, 0.52], [0.14, 0.54], [0.05, 0.57]] }], shade: { from: [1, 0.55], to: [0.7, 1], cloth: gathers("#efdabb", 0.15), trim: ["#e6cfaa", 3.4] }, extra: (b, { R, H }) => smocking(b, R, H * 0.552, R * 0.7, H * 0.998, 18, 2, { colour: "#b8946a", kind: "matte" }) },
  "16918": { stand: [foot(0.38, 0.09, 0.08, IVORY), { m: IVORY, line: [[0.09, 0.08], [0.07, 0.12], [0.11, 0.18], [0.15, 0.24], [0.13, 0.28], [0.06, 0.315], [0.13, 0.345], [0.06, 0.375], [0.13, 0.43], [0.14, 0.48], [0.07, 0.53], [0.06, 0.57]] }], shade: { from: [1, 0.55], to: [0.85, 1], cloth: glowing("#f3e6d2") }, extra: zebra(1, 0.85, 0.55) },
  "16924": { stand: [jointed(0.06, 0.66, 0.1, WASHED)], shade: { from: [1, 0.64], to: [0.6, 1], square: true, cloth: gathers("#f5ebdb", 0.14), trim: ["#efe4d2", 2.4] }, extra: scrollFoot(0.42, 0.08, WASHED) },
  "16921": { stand: [jointed(0.06, 0.57, 0.085, WASHED)], extra: all(scrollFoot(0.32, 0.08, WASHED), (b, { R, H }) => { for (const [r0, z0, r1, z1] of [[1, 0.55, 0.78, 0.695], [0.75, 0.71, 0.58, 0.84], [0.56, 0.855, 0.36, 1]] as const) { b.parts.push(tagged("shade.outside", lathe([{ r: r0 * R, z: z0 * H }, { r: r1 * R, z: z1 * H }], O, linen("#f3e2ce")(z0 * H, z1 * H), { segments: 64 }))); for (const [r, z] of [[r0, z0], [r1, z1]] as const) b.parts.push(tagged("trim", torus(r * R, 2.6, vec3(0, 0, z * H), { colour: "#e8d2b6", kind: "matte" }, { segments: 64 }))); } }) },
  "16925": { stand: [jointed(0.07, 0.59, 0.115, WASHED)], shade: { from: [1, 0.57], to: [0.43, 1], via: [[0.79, 0.16], [0.6, 0.44], [0.48, 0.74]], cloth: linen("#f3e8d6"), gores: [8, "#dccdb2"], trim: ["#e2d3b8", 2.6] }, extra: scrollFoot(0.42, 0.09, WASHED) },
  "16926": { stand: [jointed(0.07, 0.59, 0.115, WASHED)], shade: { from: [1, 0.57], to: [0.43, 1], via: [[0.79, 0.16], [0.6, 0.44], [0.48, 0.74]], cloth: glowing("#e2a763", { kind: "worn", sizeMm: 200, colour: "#c58a48", colours: ["#edbf80", "#c98b48"] }), gores: [8, "#b98548"], trim: ["#b98548", 2.6] }, extra: scrollFoot(0.42, 0.09, WASHED) },
  "15727": { stand: [disc(0.64, 0.025, WHITE), foot(0.42, 0.13, 0.14, WHITE), pole(0.12, 0.68, 0.16, WHITE)], shade: { from: [1, 0.66], to: [0.7, 1], cloth: linen("#f7f1e6"), gores: [12, "#e2d8c6"], trim: ["#efe6d6", 5] } },
  "15737": { stand: [disc(0.56, 0.03, WHITE), foot(0.4, 0.13, 0.15, WHITE), pole(0.12, 0.62, 0.19, WHITE)], shade: { from: [1, 0.59], to: [0.7, 1], cloth: gathers("#86a63c", 0.1), trim: ["#6d8a2a", 6] }, extra: (b, { R, H }) => { for (const [a, w, top, len] of [[250, 26, 0.9, 0.34], [330, 30, 0.84, 0.3], [60, 24, 0.86, 0.3], [140, 26, 0.8, 0.28]] as const) greenery(b, Array.from({ length: 11 }, (_, i) => { const u = i / 10 - 0.5; const z = top - Math.abs(u) * 0.24; const k = 1 - 0.3 * Math.min(1, Math.max(0, (z - 0.59) / 0.41)); return { at: at3((k + 0.05) * R, a + u * w, z * H), mm: len * H * (1.1 - Math.abs(u)) }; }), ["#4d7a2e", "#6b9a3c", "#3c6226"], R * 0.1, a); } },
  "15741": { stand: [disc(0.72, 0.03, WHITE), { m: { colour: "#e6e0d4", kind: "matte" }, hard: true, line: Array.from({ length: 74 }, (_, i) => { const z = 0.03 + (i * 0.73) / 74; const r = 0.38 - 0.1 * (z / 0.76) + 0.008 * Math.sin(i * 2.7); return [[r - 0.014, z], [r, z + 0.003], [r, z + 0.0068], [r - 0.014, z + 0.0096]] as [number, number][]; }).flat() }, { m: WHITE, hard: true, line: [[0.27, 0.76], [0.09, 0.765], [0.09, 0.84]] }], shade: { from: [1, 0.78], to: [0.75, 1], cloth: linen("#f7efe2"), trim: ["#efe6d6", 3] } },
  "16699": { stand: [{ m: wood("#9c7040"), square: true, hard: true, line: [[0.72, 0], [0.72, 0.02], [0.01, 0.02]] }, { m: wood("#9c7040"), square: true, hard: true, line: [[0.17, 0.02], [0.17, 0.76], [0.01, 0.76]] }], shade: { from: [1, 0.75], to: [0.76, 1], cloth: pleats("#f2e0c0", 0.12), trim: ["#e6d3ae", 3] } },
  "45499": { stand: [{ m: turnedWood("#945520", 300), hard: true, line: [[0.68, 0], [0.7, 0.01], [0.7, 0.035], [0.01, 0.036]] }, { m: turnedWood("#9a5b24", 260), hard: true, line: [[0.5, 0.035], [0.3, 0.6], [0.01, 0.6]] }], shade: { from: [1, 0.58], to: [0.86, 1], cloth: linen("#f0dfbf") } },
  "46369": { stand: [{ ...post(0.1, 0.63, 0.15, worn("#aa9e8a", "#6b5a46", 160)) }], shade: { from: [1, 0.61], to: [0.97, 0.985], cloth: linen("#efe3cf") }, extra: all(scrollFoot(0.42, 0.13, worn("#aa9e8a", "#6b5a46", 160)), (b, { H }) => { b.parts.push(tagged("trim", sphere(8, vec3(0, 0, H - 8), { colour: "#b3a58e", kind: "matte" }, 12))); }) },
  "46370": { stand: [{ m: worn("#a08c72", "#6b583f", 240), hard: true, line: [[0.33, 0], [0.33, 0.55], [0.3, 0.565], [0.01, 0.57]] }, neck(0.56, 0.64, BRASS, 0.05)], shade: { from: [1, 0.61], to: [0.97, 1], cloth: linen("#efe3cf") } },
  "46371": { stand: [{ m: turnedWood("#84501f", 300), square: true, hard: true, line: [[0.52, 0], [0.52, 0.055], [0.01, 0.056]] }, { m: turnedWood("#8c5724", 300), line: [[0.4, 0.055], [0.42, 0.085], [0.28, 0.11], [0.3, 0.135], [0.22, 0.155], [0.3, 0.18], [0.45, 0.24], [0.5, 0.32], [0.45, 0.4], [0.28, 0.46], [0.2, 0.475], [0.27, 0.5], [0.3, 0.52], [0.2, 0.54], [0.05, 0.55]] }], shade: { from: [1, 0.56], to: [0.86, 1], cloth: linen("#eac07e"), trim: ["#e0b878", 2] } },
  "46374": { stand: [{ m: worn("#99805f", "#806546", 420), square: true, hard: true, line: [[0.52, 0], [0.52, 0.06], [0.42, 0.07], [0.42, 0.09], [0.01, 0.09]] }, { m: worn("#a58a68", "#8c7150", 420), line: [[0.28, 0.09], [0.3, 0.105], [0.19, 0.125], [0.17, 0.135], [0.26, 0.15], [0.3, 0.17], [0.44, 0.26], [0.5, 0.35], [0.51, 0.365], [0.49, 0.375], [0.49, 0.39], [0.47, 0.42], [0.34, 0.465], [0.24, 0.48], [0.24, 0.49], [0.29, 0.5], [0.29, 0.52], [0.2, 0.535], [0.05, 0.54]] }, neck(0.53, 0.63, BRASS, 0.05)], shade: { from: [1, 0.61], to: [0.86, 1], cloth: linen("#f5eee4") } },
  "45491": { stand: [{ m: BRASS, line: [[0.42, 0], [0.42, 0.02], [0.34, 0.035], [0.32, 0.06], [0.2, 0.065]] }, { m: { colour: "#efe6c8", kind: "glass", opacity: 0.3, thin: true }, flutes: [9, 0.03], line: [[0.3, 0.06], [0.38, 0.09], [0.42, 0.22], [0.43, 0.4], [0.38, 0.49], [0.27, 0.53]] }, { m: { colour: "#e9ddb8", kind: "crystal", opacity: 0.3 }, flutes: [13, 0.03], line: [[0.2, 0.065], [0.36, 0.1], [0.39, 0.25], [0.39, 0.42], [0.26, 0.51]] }, { m: BRASS, hard: true, line: [[0.28, 0.525], [0.28, 0.545], [0.06, 0.555], [0.06, 0.66]] }], shade: { from: [1, 0.635], to: [0.37, 1], cloth: linen("#d7ac6a") } },
  "15640": { stand: [disc(0.42, 0.02), { m: chased(metalMaterial("#a9854c"), 46), line: [[0.34, 0.02], [0.36, 0.03], [0.3, 0.05], [0.14, 0.07], [0.1, 0.08]] }, ...crystalStack(0.08, 0.77)], shade: { from: [1, 0.77], to: [0.72, 1], cloth: { colour: "#6250a8", kind: "metal", shine: "satin", twoSided: true, pattern: { kind: "worn", sizeMm: 560, colour: "#2c2058", colours: ["#8a78d0", "#3b2c7c", "#b9a2c8", "#6a55b8"] } }, inside: "#f0d8a8", trim: ["#3c2d70", 3] } },
  // Wire.
  "16868": { stand: [{ m: { ...IVORY, colour: "#cfb594" }, line: [[1, 0], [1, 0.012], [0.86, 0.05], [0.5, 0.085], [0.2, 0.1]] }], extra: all(wires([[0.2, 0.09], [0.22, 0.14], [0.4, 0.2], [0.2, 0.26], [0.2, 0.3], [0.44, 0.37], [0.2, 0.44], [0.32, 0.5], [0.2, 0.55], [0.6, 0.64], [0.98, 0.79], [1, 0.88], [0.96, 0.96], [0.84, 1]], 18, 2.2, WIRE, "shade.outside"), (b, { R, H }) => { for (const [r, z] of [[0.84, 1], [0.2, 0.55]] as const) b.parts.push(tagged("shade.outside", torus(r * R, 2.6, vec3(0, 0, z * H - 2.6), IVORY, { segments: 40 }))); }, uprightBulb(0.66, 0.36, WIRE)) },
  "16869": { stand: [{ m: { ...IVORY, colour: "#cfb594" }, line: [[0.62, 0], [0.64, 0.03], [0.58, 0.05], [0.6, 0.065], [0.42, 0.1], [0.2, 0.125], [0.26, 0.145], [0.17, 0.16]] }], extra: all(wires([[0.17, 0.15], [0.2, 0.2], [0.42, 0.28], [0.44, 0.31], [0.22, 0.36], [0.3, 0.4], [0.68, 0.45], [0.8, 0.5], [0.72, 0.6], [0.64, 0.7], [0.72, 0.84], [0.95, 0.96], [1, 0.985]], 18, 2.4, WIRE, "shade.outside"), (b, { R, H }) => { for (const [r, z] of [[0.97, 0.975], [0.8, 0.5], [0.22, 0.36]] as const) b.parts.push(tagged("shade.outside", torus(r * R, 2.6, vec3(0, 0, z * H), IVORY, { segments: 44 }))); }, uprightBulb(0.455, 0.32, WIRE)) },
  "16864": { stand: [{ m: BLACK, flutes: [24, 0.012], line: [[0.5, 0], [0.5, 0.04], [0.42, 0.06], [0.18, 0.08], [0.12, 0.12], [0.2, 0.14], [0.1, 0.17], [0.16, 0.2], [0.19, 0.23], [0.1, 0.27], [0.2, 0.31], [0.23, 0.35], [0.1, 0.4], [0.14, 0.43]] }], extra: all(wires([[0.12, 0.42], [0.22, 0.46], [0.24, 0.5], [0.14, 0.53], [0.5, 0.57], [0.86, 0.65], [1, 0.76], [0.92, 0.88], [0.66, 0.97], [0.52, 1]], 26, 2.2, BLACK_M, "shade.outside"), (b, { R, H }) => { for (const [r, z] of [[0.52, 0.995], [0.14, 0.53]] as const) b.parts.push(tagged("shade.outside", torus(r * R, 3, vec3(0, 0, z * H), BLACK_M, { segments: 40 }))); }, uprightBulb(0.66, 0.14)) },
  "16865": { stand: [{ m: metalMaterial("#271c16"), line: [[0.2, 0.09], [0.22, 0.12], [0.14, 0.18], [0.18, 0.26], [0.22, 0.32], [0.14, 0.38], [0.18, 0.41], [0.12, 0.43]] }], shade: { from: [0.54, 0.67], to: [0.58, 0.985], cloth: glowing("#a8642c", { kind: "linen", fine: true }), trim: ["#2a1c14", 4] }, extra: all(scrollFoot(0.7, 0.1, metalMaterial("#271c16")), wires([[0.12, 0.42], [0.34, 0.47], [0.37, 0.51], [0.3, 0.56], [0.14, 0.6]], 16, 2, BLACK_M, "body", 60), wires([[0.14, 0.6], [0.6, 0.63], [0.9, 0.71], [1, 0.81], [0.92, 0.9], [0.62, 0.985]], 22, 2, metalMaterial("#271c16"), "shade.outside")) },
  "16881": { stand: [{ m: BRASS, line: [[0.62, 0], [0.62, 0.02], [0.56, 0.035], [0.3, 0.05], [0.3, 0.075], [0.22, 0.08]] }, { m: BRASS, line: [[0.2, 0.5], [0.24, 0.515], [0.24, 0.53], [0.08, 0.54], [0.08, 0.58]] }], shade: { from: [1, 0.53], to: [0.58, 1], cloth: { colour: "#101012", kind: "glass", opacity: 0.5, twoSided: true }, trim: ["#141416", 3] }, extra: all(wires([[0.22, 0.075], [0.38, 0.19], [0.26, 0.3], [0.38, 0.4], [0.2, 0.505]], 6, 3.4, BRASS, "base", 230), wires([[0.22, 0.075], [0.38, 0.19], [0.26, 0.3], [0.38, 0.4], [0.2, 0.505]], 6, 3.4, BRASS, "base", -230), (b, { H }) => { b.parts.push(tagged("candles", cyl(9, H * 0.05, vec3(0, 0, H * 0.57), BRASS, 9, 14))); flameBulb(b, [{ r: 6, z: 0 }, { r: 13, z: 18 }, { r: 8, z: 38 }, { r: 1, z: 62 }], vec3(0, 0, H * 0.62), "#ffc060"); b.emitters.push({ at: vec3(0, 0, H * 0.7), radiusMm: 34, colour: "#ffb050", strength: 0.8 }); }) },
  "46244": { stand: [foot(0.48, 0.05, 0.14, metalMaterial("#4a3a2c")), { m: metalMaterial("#4a3a2c"), hard: true, line: [[0.05, 0.04], [0.05, 0.86]] }], shade: { from: [1, 0.78], to: [1, 1], cloth: linen("#f4e7d3"), trim: ["#e8d9c0", 3] }, extra: all(honeycomb(0.38, 0.05, 0.78, 8, 2.6, metalMaterial("#3c2c20"))) },
};

const GOLD_LEAF = metalMaterial("#a07c44");
const OLD_IRON: MaterialRef = { ...metalMaterial("#5c5f64"), shine: "satin" };
/** A tapering tower of riveted flats, cross plates between its four legs, a mesh drum with banded edges on it
 *  (16697, 16711). */
const tower = (o: { top: number; from: number; plates: readonly number[]; foot: number; head: number; m: MaterialRef; netted?: true }): Extra => (b, { R, H }) => {
  const half = (z: number) => R * (o.foot + (o.head - o.foot) * (z / o.top));
  const c = (k: number, z: number) => vec3(half(z) * [1, -1, -1, 1][k % 4], half(z) * [1, 1, -1, -1][k % 4], z * H);
  const rivet = (p: Vec3, r = R * 0.036) => b.parts.push(tagged("base", sphere(r, p, o.m, 8)));
  // Flat plates: two legs to a side, a plate across at each height with an arch cut under it, its rivets in rows.
  const plate: MaterialRef = { ...o.m, twoSided: true };
  for (let k = 0; k < 4; k++) {
    const on = (u: number, z: number, out = 1) => { const [p, q] = [c(k, z), c(k + 1, z)]; return vec3((p.x + (q.x - p.x) * u) * out, (p.y + (q.y - p.y) * u) * out, p.z); };
    const sheet = (rows: Vec3[][]) => b.parts.push(tagged("base", { shape: "sheet", facing: "own", rows, at: O, material: plate } as Part));
    const leg = (z: number) => 0.2 * (1 + 0.5 * (z / o.top));
    for (const s of [0, 1]) sheet([0, 0.25, 0.5, 0.75, 1].map((t) => { const z = o.top * t; const w = leg(z); return [0, 1].map((e) => on(s ? 1 - w * e : w * e, z)); }));
    b.parts.push(tagged("base", rod(c(k, 0), c(k, o.top), R * 0.03, o.m, 6)));
    for (const z of [...o.plates, o.top - 0.012]) {
      const arch = Array.from({ length: 13 }, (_, i) => { const u = i / 12; return [u, 0.055 * Math.abs(2 * u - 1) ** 2.2] as const; });
      sheet([arch.map(([u]) => on(u, z + 0.02, 1.02)), arch.map(([u, d]) => on(u, z - 0.012 - d, 1.02))]);
      for (const u of [0.1, 0.9]) for (const dz of [0.006, -0.03]) rivet(on(u, z + dz, 1.06), R * 0.026);
    }
    for (const u of [0.1, 0.9]) rivet(on(u, 0.03, 1.06), R * 0.026);
  }
  b.parts.push(tagged("base", cyl(R * (o.head + 0.24), H * 0.014, vec3(0, 0, o.top * H), o.m, R * (o.head + 0.24), 28)));
  const [z0, z1] = [o.from * H, H];
  // Expanded metal: its diamonds are open, so the bulb inside is seen.
  if (o.netted) for (const s of [-1, 1]) wires([[0.97, o.from], [0.97, 1]], 34, 1.5, o.m, "shade.outside", s * 62)(b, { R, H, W: 2 * R, D: 2 * R, mount: 0 });
  else b.parts.push(fittedPart(tagged("shade.outside", lathe([{ r: R * 0.97, z: z0 }, { r: R * 0.97, z: z1 }], O, { ...o.m, twoSided: true, pattern: { kind: "weave", style: "hex", sizeMm: Math.max(6, R * 0.055) } }, { segments: 56 }))));
  for (const z of [z0, z1 - R * 0.13]) {
    b.parts.push(tagged("trim", lathe([{ r: R * 0.975, z: 0 }, { r: R, z: 0 }, { r: R, z: R * 0.13 }, { r: R * 0.975, z: R * 0.13 }, { r: R * 0.975, z: 0 }], vec3(0, 0, z), o.m, { segments: 56 })));
    for (let i = 0; i < 10; i++) rivet(at3(R, i * 36, z + R * 0.065), R * 0.03);
  }
  for (let i = 0; i < 3; i++) b.parts.push(tagged("frame", rod(at3(0, 0, z0 + 6), at3(R * 0.97, i * 120, z0 + 6), 3, o.m, 5)));
  b.parts.push(tagged("frame", cyl(R * 0.12, H * 0.05, vec3(0, 0, z0), BLACK_M, R * 0.12, 16)));
};
/** A six-sided pyramid of black rod, its ring part way up (16695, 16696). */
const pyramid = (top: number, ring: number, foot: number): Extra => (b, { R, H }) => {
  const at = (i: number, z: number) => at3(R * (foot + (0.05 - foot) * (z / top)), i * 60 + 30, z * H);
  for (let i = 0; i < 6; i++) b.parts.push(tagged("base", rod(at(i, 0.002), at(i, top), 5.5, BLACK_M, 6)), tagged("base", rod(at(i, 0.004), at(i + 1, 0.004), 5.5, BLACK_M, 6)), tagged("base", rod(at(i, ring), at(i + 1, ring), 5, BLACK_M, 6)));
  // The second cage inside the first: from the middle of each side of the foot to the ring's corners.
  for (let i = 0; i < 6; i++) {
    const [p, q] = [at(i, 0.004), at(i + 1, 0.004)];
    const mid = vec3((p.x + q.x) / 2, (p.y + q.y) / 2, p.z);
    for (const k of [i, i + 1]) b.parts.push(tagged("base", rod(mid, at(k, ring), 4, BLACK_M, 5)));
  }
  b.parts.push(tagged("base", cyl(R * 0.09, H * 0.02, vec3(0, 0, top * H - H * 0.004), BLACK_M, R * 0.09, 14)));
};
/** White down all over a drum: feathers of fine cut barbs laid every way, tips off it, the lamp warm through the ones
 *  before it (15766). */
const feathers = (z0: number, z1: number, r: number): Extra => (b, { R, H }) => {
  const wide = Math.round(R * 0.29);
  const len = wide * PLUME_LONG * 0.7;
  const down = (colour: string): MaterialRef => ({ colour, kind: "lit", twoSided: true, pattern: { kind: "plume", sizeMm: wide } });
  const tones = [down("#ffffff"), down("#f3ece2"), down("#ffefd6")];
  const rnd = seededBy(15766);
  // Each falls, leans or turns up by its own angle on the drum, and curls off it.
  const kinds = Array.from({ length: 15 }, (_, k) => {
    const lean = ((k * 7) % 15) / 7 - 1;
    const a = lean * (Math.abs(lean) > 0.8 ? 1.9 : 1.15);
    const lift = 0.22 + ((k * 4) % 15) * 0.034;
    const rows = Array.from({ length: 8 }, (_, i) => {
      const t = i / 7;
      const bent = a + (k % 2 ? 1.5 : -1.5) * t * t * (0.35 + (k % 4) * 0.2);
      const [along, out] = [len * t * (1 - lift * 0.3 * t), len * lift * Math.sin(t * 1.9) * (0.75 + 0.25 * t)];
      return [-1, 0, 1].map((u) => vec3(out + wide * 0.12 * u * u, along * Math.sin(bent) + u * wide * 0.5 * Math.cos(bent), -along * Math.cos(bent) + u * wide * 0.5 * Math.sin(bent)));
    });
    return tones.map((m) => tagged("shade.outside", { shape: "sheet", facing: "own", rows, at: O, material: m } as Part));
  });
  const lit = { colour: "#fff0da", kind: "lit", twoSided: true } as const;
  b.parts.push(tagged("shade.outside", lathe([{ r: r * R * 0.77, z: z0 * H }, { r: r * R * 0.77, z: (z1 - 0.045) * H }], O, bulbThrough(lit, z0 * H, z1 * H), { segments: 40 })));
  const [rows, round] = [17, 44];
  const mid = z0 + (z1 - z0) * 0.62;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < round; i++) {
      // The top row leans out to the sides, over the rim; the rest fall as they like.
      const k = j > rows - 3 ? [1, 8, 3, 6][Math.floor(rnd() * 4)] : Math.floor(rnd() * kinds.length);
      const deg = Math.round((i + rnd()) * (360 / round));
      const share = (j + 0.5 + (rnd() - 0.5)) / (rows - 1);
      const z = z0 + (z1 - z0) * (0.14 + 0.86 * share);
      const warm = rnd() < 0.6 * Math.exp(-(((z - mid) / (0.28 * (z1 - z0))) ** 2)) ? 2 : rnd() < 0.4 ? 1 : 0;
      const off = warm === 2 ? 0.84 : 0.84 + rnd() * 0.06;
      b.instanced.push({ key: `${WIRE_KEY}plume-${wide}-${k}-${warm}`, parts: [kinds[k][warm]], material: tones[warm], tag: { type: "item" }, castShadow: false, fine: true, at: { at: at3(r * R * off, deg, Math.round(z * H)), rotationDeg: deg } });
    }
};
/** A half-moon box of linen edged in black over a block of ribbed dark wood (45470). */
const halfMoon: Extra = (b, { W, D, H }) => {
  const [z0, z1] = [0.655 * H, H];
  const side = curveOf([[1, 0], [0.97, 0.3], [0.88, 0.62], [0.72, 0.88], [0.52, 1]], 3);
  const arch: [number, number][] = [...side.map(([x, t]) => [x, t] as const), ...[...side].reverse().map(([x, t]) => [-x, t] as const)].map(([x, t]) => [(x * W) / 2, z0 + (z1 - z0) * t]);
  const m = linen("#f0e4ce")(z0, z1);
  const edge: MaterialRef = { colour: "#161618", kind: "matte" };
  for (const s of [-1, 1]) {
    const y = (s * D) / 2;
    b.parts.push(tagged("shade.outside", { shape: "sheet", facing: "own", rows: [arch.map(([x]) => vec3(x, y, z0)), arch.map(([x, z]) => vec3(x, y, z))], at: O, material: m } as Part));
    b.parts.push(tagged("trim", tubePart(arch.map(([x, z]) => vec3(x, y, z)), 4, O, edge, { radialSegments: 6, tubularSegments: 48 })), tagged("trim", rod(vec3(-W / 2, y, z0), vec3(W / 2, y, z0), 4, edge, 6)), tagged("trim", rod(vec3((s * W) / 2, -D / 2, z0), vec3((s * W) / 2, D / 2, z0), 4, edge, 6)));
  }
  b.parts.push(tagged("shade.outside", { shape: "sheet", facing: "own", rows: [-1, 0, 1].map((s) => arch.map(([x, z]) => vec3(x, (s * D) / 2, z))), at: O, material: m } as Part));
  const [w, d] = [W * 0.46, D * 0.42];
  b.parts.push(tagged("base", box(W * 0.62, D * 0.6, H * 0.035, O, BRASS)), tagged("base", box(w, d, H * 0.45, vec3(0, 0, H * 0.035), { colour: "#1b1410", kind: "matte" })));
  const n = 26;
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) b.parts.push(tagged("base", box((w / n) * 0.62, 5, H * 0.45, vec3(-w / 2 + (w * (i + 0.5)) / n, (s * d) / 2, H * 0.035), { colour: ["#3a291d", "#231811", "#2e2118"][i % 3], kind: "matte" })));
  for (let i = 0; i < 16; i++) for (const s of [-1, 1]) b.parts.push(tagged("base", box(5, (d / 16) * 0.62, H * 0.45, vec3((s * w) / 2, -d / 2 + (d * (i + 0.5)) / 16, H * 0.035), { colour: i % 2 ? "#38281c" : "#241912", kind: "matte" })));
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
  "15643": { stand: [disc(0.5, 0.02, metalMaterial("#6e5a46")), { m: metalMaterial("#6e5a46"), hard: true, line: [[0.04, 0.02], [0.04, 0.9]] }], shade: { from: [1, 0.82], to: [1, 1], cloth: gathers("#f6e2cc", 0.14), trim: ["#e4d2b4", 3] } },
  "15724": { stand: [foot(0.5, 0.05, 0.08, WHITE), pole(0.045, 0.79, 0.07, WHITE)], shade: { from: [1, 0.77], to: [0.6, 1], cloth: linen("#f8f0e2"), trim: ["#efe3cd", 3] } },
  "15766": { stand: [{ m: BRASS, hard: true, line: [[0.4, 0], [0.41, 0.006], [0.41, 0.034], [0.39, 0.042], [0.3, 0.045], [0.28, 0.05], [0.14, 0.08]] }, { m: { colour: "#eef2f4", kind: "crystal", opacity: 0.4 }, line: [[0.3, 0.046], [0.27, 0.062], [0.16, 0.084], [0.12, 0.09]] }, { m: BRASS, hard: true, line: [[0.12, 0.085], [0.12, 0.1], [0.07, 0.105], [0.07, 0.36], [0.1, 0.365], [0.1, 0.38], [0.04, 0.385]] }, { m: { colour: "#eef2f4", kind: "crystal", opacity: 0.4 }, line: [[0.04, 0.385], [0.1, 0.405], [0.1, 0.42], [0.04, 0.44]] }, { m: BRASS, hard: true, line: [[0.04, 0.44], [0.04, 0.55]] }], extra: feathers(0.5, 0.95, 0.84) },
  "16697": { extra: all(tower({ top: 0.745, from: 0.76, plates: [0.06, 0.32, 0.55], foot: 0.66, head: 0.3, m: metalMaterial("#66705e") }), uprightBulb(0.785, 0.11)) },
  "16711": { extra: all(tower({ top: 0.63, from: 0.645, plates: [0.14, 0.43], foot: 0.5, head: 0.24, m: OLD_IRON, netted: true }), uprightBulb(0.67, 0.25)) },
  "16695": { extra: all(pyramid(0.89, 0.34, 1), (b, { R, H }) => { for (let i = 0; i < 6; i++) b.parts.push(tagged("shade.outside", tubePart([[0.06, 0.885], [0.3, 0.915], [0.34, 0.95], [0.3, 0.98], [0.2, 0.999]].map(([r, z]) => at3(r * R, i * 60, z * H)), 4, O, BLACK_M, { radialSegments: 5, tubularSegments: 18 }))); }, uprightBulb(0.9, 0.2)) },
  "16696": { extra: all(pyramid(0.78, 0.38, 0.8), (b, { R, H }) => { const p = (r: number, i: number, z: number) => at3(r * R, i * 45, z * H); const line = (a: Vec3, c: Vec3) => b.parts.push(tagged("shade.outside", rod(a, c, 3, BLACK_M, 5))); for (let i = 0; i < 8; i++) { line(p(0.04, i, 0.78), p(1, i, 0.945)); line(p(1, i, 0.945), p(1, i + 1, 0.945)); line(p(1, i, 0.945), p(0.62, i + 0.5, 0.995)); line(p(1, i + 1, 0.945), p(0.62, i + 0.5, 0.995)); line(p(0.62, i + 0.5, 0.995), p(0.62, i + 1.5, 0.995)); } }, uprightBulb(0.81, 0.13)) },
  "16704": { stand: [disc(1, 0.03, { colour: "#97786a", kind: "matte" }), { m: { colour: "#97786a", kind: "matte" }, flutes: [22, 0.05], line: [[0.86, 0.03], [0.86, 0.06], [0.86, 0.4], [0.86, 0.66], [0.86, 0.69]] }, { m: { colour: "#97786a", kind: "matte" }, hard: true, line: [[0.92, 0.685], [0.92, 0.71], [0.86, 0.715], [0.86, 0.835], [0.9, 0.84], [0.96, 0.855], [0.96, 0.875]] }, { m: { colour: "#97786a", kind: "matte" }, line: [[0.96, 0.875], [0.9, 0.93], [0.6, 0.98], [0.02, 1]] }], extra: (b, { R, H }) => { for (let i = 0; i < 6; i++) { const rows = [0, 0.35, 0.7, 0.9, 1].map((t) => [-1, -0.5, 0, 0.5, 1].map((u) => at3(R * 0.875, i * 60 + 30 + u * 20 * Math.sqrt(Math.max(0, 1 - Math.max(0, t - 0.5) ** 2 * 3.9)), (0.725 + t * 0.1) * H))); b.parts.push(tagged("shade.outside", { shape: "sheet", facing: "own", rows, at: O, material: bulbThrough({ colour: "#d98a48", kind: "lit", twoSided: true }, 0.7 * H, 0.84 * H) } as Part)); const q = at3(R * 0.9, i * 60 + 30, 0.745 * H); flameBulb(b, [{ r: 3, z: 0 }, { r: R * 0.075, z: H * 0.014 }, { r: R * 0.05, z: H * 0.034 }, { r: 1, z: H * 0.05 }], q, "#ffd890"); b.emitters.push({ at: vec3(q.x * 1.08, q.y * 1.08, q.z + H * 0.02), radiusMm: R * 0.34, colour: ENVELOPE.bulb, strength: 0.8 }); } } },
  "34991": { stand: [disc(0.42, 0.03, { colour: "#1d1a19", kind: "matte" }), { m: { colour: "#232020", kind: "matte" }, flutes: [16, 0.02], line: [[0.36, 0.03], [0.34, 0.08], [0.26, 0.13], [0.3, 0.17], [0.2, 0.22], [0.16, 0.32], [0.2, 0.38], [0.26, 0.41], [0.12, 0.44]] }, neck(0.43, 0.52)], extra: (b, { R, H }) => { for (const [r0, z0, r1, z1] of [[1, 0.46, 0.84, 0.62], [0.82, 0.645, 0.65, 0.8], [0.63, 0.825, 0.4, 1]] as const) { b.parts.push(tagged("shade.outside", lathe([{ r: r0 * R, z: z0 * H }, { r: r1 * R, z: z1 * H }], O, linen("#f3e2ca")(z0 * H, z1 * H), { segments: 64 }))); for (const [r, z] of [[r0, z0], [r1, z1]] as const) b.parts.push(tagged("trim", torus(r * R, 2.6, vec3(0, 0, z * H), { colour: "#e2c79c", kind: "matte" }, { segments: 64 }))); } } },
  "34993": { stand: [foot(0.5, 0.08, 0.14, BLACK), { m: BLACK, line: Array.from({ length: 5 }, (_, i) => { const z = 0.08 + i * 0.1; return [[0.1, z], [0.24 - i * 0.02, z + 0.05], [0.1, z + 0.1]] as [number, number][]; }).flat() }, neck(0.57, 0.66)], shade: { from: [1, 0.64], to: [0.92, 1], square: true, cloth: linen("#efdfc4"), trim: ["#241c18", 3] } },
  "34994": { stand: [foot(0.42, 0.07, 0.3, GOLD_LEAF), { m: { colour: "#f0f3f4", kind: "crystal", opacity: 0.34 }, flutes: [18, 0.03], line: [[0.26, 0.07], [0.42, 0.14], [0.5, 0.28], [0.44, 0.42], [0.28, 0.5], [0.2, 0.52]] }, { m: { colour: "#f0f3f4", kind: "crystal", opacity: 0.4 }, line: [[0.12, 0.52], [0.2, 0.55], [0.1, 0.58]] }, neck(0.57, 0.68, GOLD_LEAF)], shade: { from: [1, 0.66], to: [0.6, 1], cloth: gathers("#c98a48", 0.12), trim: ["#a8743a", 3] } },
  "46235": { stand: [{ m: chased(GOLD_LEAF, 44), flutes: [16, 0.04], line: [[0.92, 0], [0.96, 0.025], [0.8, 0.05], [0.84, 0.065], [0.5, 0.09], [0.26, 0.12], [0.16, 0.15]] }, { m: GOLD_LEAF, line: [[0.16, 0.14], [0.26, 0.165], [0.12, 0.19], [0.1, 0.24], [0.2, 0.27], [0.3, 0.29], [0.16, 0.31]] }, { m: { ...GOLD_LEAF, shine: "satin", twoSided: true, pattern: { kind: "chased", style: "scrolls", sizeMm: 40 } }, line: [[0.16, 0.31], [0.34, 0.33], [0.46, 0.37], [0.44, 0.42], [0.36, 0.44]] }, { m: { ...GOLD_LEAF, shine: "satin", twoSided: true, pattern: { kind: "chased", style: "scrolls", sizeMm: 40 } }, line: [[0.5, 0.8], [0.44, 0.85], [0.26, 0.88]] }, { m: GOLD_LEAF, line: [[0.5, 0.795], [0.54, 0.805], [0.48, 0.815]] }, { m: GOLD_LEAF, line: [[0.28, 0.875], [0.3, 0.885], [0.14, 0.905], [0.2, 0.925], [0.08, 0.945], [0.1, 0.96], [0.01, 1]] }], extra: (b, { R, H }) => { const c = vec3(0, 0, 0.62 * H); const r = Math.min(R * 0.97, 0.2 * H); acanthus(b, R * 0.5, H * 0.1, 10, R * 0.4, R * 0.14, -62, { ...GOLD_LEAF, twoSided: true }, "base"); const line = Array.from({ length: 25 }, (_, i) => { const a = -1.3 + (i / 24) * 2.6; return { r: r * Math.cos(a), z: r * Math.sin(a) }; }); b.parts.push(tagged("shade.outside", lathe(line, c, bulbThrough({ colour: "#d8bf92", kind: "lit" }, -r, r), { segments: 48 })));
    // The mosaic: chips of white and clear laid in zigzags round the globe.
    const cols = 48; const rows = 26; const chip = r * 0.1;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const e = -1.2 + (2.4 * (j + 0.5)) / rows; if (Math.cos(e) < 0.42 && i % 2) continue; const zig = Math.abs((j % 8) - 4); const band = (i + zig) % 12; const colour = band < 4 ? "#fffaf0" : band === 5 || band === 10 ? "#6f4a22" : ["#c08d4c", "#e6c58e", "#9c6c34", "#d8ac6c"][(i * 7 + j * 3) % 4]; const a = (i * 360) / cols; const p = polar(r * 1.008 * Math.cos(e), a); const w = (Math.PI * r * Math.cos(e)) / cols; const [ca, sa] = [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)]; const q = (u: number, v: number) => vec3(p.x - sa * u - ca * Math.sin(e) * v, p.y + ca * u - sa * Math.sin(e) * v, c.z + r * 1.008 * Math.sin(e) + Math.cos(e) * v); const h = chip * 0.43; b.parts.push(tagged("shade.outside", { shape: "sheet", facing: "own", rows: [[q(-w * 0.84, -h), q(w * 0.84, -h)], [q(-w * 0.84, h), q(w * 0.84, h)]], at: O, material: { colour, kind: "lit", twoSided: true } } as Part)); }
    b.emitters.push({ at: c, radiusMm: r * 1.5, colour: ENVELOPE.bulb, strength: 1 }); } },
  "34976": { stand: [disc(0.5, 0.006, BLACK), { m: BLACK, hard: true, line: [[0.06, 0.006], [0.06, 0.97]] }], extra: (b, { R, H }) => { const line = curveOf([[1, -0.98], [1, -0.86], [0.96, -0.62], [0.84, -0.34], [0.6, -0.1], [0.3, 0]], 4).map(([r, z]) => ({ r: r * R, z: H + z * R * 1.15 })); const cane = (style: "open" | "wicker", sizeMm: number): MaterialRef => ({ colour: "#b8923f", kind: "matte", twoSided: true, pattern: { kind: "weave", style, sizeMm } }); b.parts.push(fittedPart(tagged("shade.outside", lathe(line, O, cane("open", R * 0.1), { segments: 56 })))); b.parts.push(fittedPart(tagged("shade.outside", lathe(line.slice(0, 5).map((p) => ({ r: p.r + 3, z: p.z })), O, cane("wicker", 9), { segments: 56 })))); b.parts.push(tagged("trim", torus(R, R * 0.022, vec3(0, 0, line[0].z), { colour: "#a67f34", kind: "matte", texture: "wood" }, { segments: 56 }))); bulbInside(b, vec3(0, 0, H - R * 0.6), R * 0.13); b.emitters.push({ at: vec3(0, 0, H - R * 0.6), radiusMm: R * 1.4, colour: ENVELOPE.bulb, strength: 1 }); } },
  "38257": { extra: (b, { R, H }) => { const cane = (style: "wicker" | "herringbone", sizeMm: number, z0: number, z1: number): MaterialRef => bulbThrough({ colour: "#b88548", kind: "lit", twoSided: true, pattern: { kind: "weave", style, sizeMm } }, z0, z1); const put = (line: Line, style: "wicker" | "herringbone", size: number) => b.parts.push(fittedPart(tagged("shade.outside", lathe(curveOf(line.map(([r, z]) => [r, z] as [number, number]), 4).map(([r, z]) => ({ r: r * R, z: z * H })), O, cane(style, size, 0, H), { segments: 48 })))); put([[1, 0.004], [0.96, 0.014], [0.7, 0.03], [0.56, 0.05]], "wicker", 8); put([[0.5, 0.05], [0.66, 0.1], [0.92, 0.2], [1, 0.3], [0.96, 0.38], [0.84, 0.42]], "wicker", 11); put([[0.8, 0.42], [0.82, 0.6], [0.8, 0.8], [0.74, 0.91], [0.52, 0.965], [0.12, 0.998]], "wicker", 11); for (const [r, z] of [[1, 0.008], [0.86, 0.42], [0.52, 0.05]] as const) b.parts.push(tagged("trim", torus(r * R, 6, vec3(0, 0, z * H), { colour: "#8a5c2c", kind: "matte", texture: "wood" }, { segments: 40 }))); for (const z of [0.25, 0.55, 0.8]) b.emitters.push({ at: vec3(0, 0, z * H), radiusMm: R * 2, colour: ENVELOPE.bulb, strength: 0.9 }); } },
  "45470": { extra: halfMoon },
  "15652": { stand: [{ m: GOLD_LEAF, flutes: [18, 0.02], line: [[0.42, 0], [0.4, 0.015], [0.22, 0.05], [0.12, 0.12], [0.1, 0.17]] }, { m: { ...GOLD_LEAF, shine: "satin", twoSided: true, pattern: { kind: "openwork", motif: "fret", sizeMm: 70, glow: "#c9542c" } }, line: [[0.1, 0.17], [0.24, 0.21], [0.3, 0.27], [0.24, 0.33], [0.1, 0.38]] }, { m: GOLD_LEAF, hard: true, line: [[0.045, 0.37], [0.045, 0.96], [0.08, 0.965], [0.01, 1]] }], extra: (b, { R, H }) => { for (const s of [-1, 1]) { b.parts.push(tagged("stem", tubePart(curveOf([[0.04, 0.9], [0.16, 0.97], [0.36, 0.985], [0.5, 0.95], [0.56, 0.9], [0.54, 0.87], [0.48, 0.88]], 4).map(([r, z]) => vec3(s * r * R, 0, z * H)), R * 0.028, O, GOLD_LEAF, { radialSegments: 7, tubularSegments: 40 }))); hungLantern(b, vec3(s * R * 0.56, 0, H * 0.4), R * 0.4, H * 0.4, [[0.12, 0], [0.6, 0.06], [0.94, 0.2], [1, 0.33], [0.84, 0.5], [0.5, 0.72], [0.28, 0.92], [0.24, 1]], bulbThrough({ colour: "#f3d9a0", kind: "lit", pattern: { kind: "vitrage", sizeMm: Math.round(R * 0.5), colours: ["#f0d48c", "#fdf3dc", "#d9a13a", "#a81e36", "#4d7a4a"] } }, 0, H * 0.4), GOLD_LEAF, 0.33); } } },
  "34988": { stand: [disc(0.8, 0.012, BRASS), { m: BRASS, hard: true, line: [[0.09, 0.01], [0.09, 0.95]] }], extra: (b, { W, H }) => { b.parts.push(tagged("stem", tubePart([vec3(0, 0, H * 0.93), vec3(W * 0.03, 0, H * 0.985), vec3(W * 0.14, 0, H - 14), vec3(W * 0.27, 0, H - 14), vec3(W * 0.29, 0, H * 0.96)], 13, O, BRASS, { radialSegments: 8, tubularSegments: 32 }))); const [r, h] = [Math.min(W * 0.25, H * 0.17), H * 0.26]; hungLantern(b, vec3(W * 0.29, 0, H * 0.92 - h), r, h, [[0.16, 0], [0.6, 0.1], [0.94, 0.3], [1, 0.46], [0.9, 0.62], [0.56, 0.78], [0.36, 0.86], [0.3, 1]], { ...metalMaterial("#b48c40"), shine: "satin", twoSided: true, pattern: { kind: "openwork", motif: "paisley", sizeMm: Math.round(r * 0.9), glow: "#ffdf9a" } }, BRASS, 0.46); } },
  // On the wall: the back of each is the item's back edge.
  "15691": { extra: (b, { W, D, H, mount }) => { const y0 = -D / 2; const silver = metalMaterial("#a9a6a0"); const glass: MaterialRef = { colour: "#f0f3f5", kind: "crystal", opacity: 0.42 }; const z = (k: number) => mount + k * H; cartouche(b, W * 0.19, z(0.14), H * 0.56, y0, silver); for (const s of [-1, 1]) { const [x, y] = [s * W * 0.27, y0 + D * 0.6]; b.parts.push(tagged("arm", tubePart(curveOf([[0, 0], [0.3, -0.12], [0.66, -0.14], [0.94, 0], [1, 0.16]], 5).map(([t, k]) => vec3(s * 12 + (x - s * 12) * t, y0 + 26 + (y - y0 - 26) * Math.min(1, t * 1.2), z(0.44) + k * H * 0.7)), 10, O, glass, { radialSegments: 10, tubularSegments: 40 }))); b.parts.push(tagged("trim", turned(curveOf([[0.2, 0], [0.6, 0.2], [1, 0.55], [1.02, 0.7]], 3), 42, 34, vec3(x, y, z(0.545)), glass, 48, { count: 12, depthMm: 6 }))); b.parts.push(tagged("candles", cyl(12, H * 0.13, vec3(x, y, z(0.6)), { colour: "#eee6d4", kind: "matte" }, 12, 16))); const [a, c] = [z(0.66), z(1)]; b.parts.push(fittedPart(tagged("shade.outside", lathe([{ r: W * 0.215, z: 0 }, { r: W * 0.13, z: c - a }], vec3(x, y, a), bulbThrough({ colour: "#f6ecdc", kind: "lit", twoSided: true, pattern: { kind: "pleats", sizeMm: 12, soft: true } }, 0, c - a), { segments: 56 })))); for (const [r, q] of [[W * 0.215, a], [W * 0.13, c]] as const) b.parts.push(tagged("trim", torus(r, 2.4, vec3(x, y, q), { colour: "#8a8378", kind: "matte" }, { segments: 48 }))); b.emitters.push({ at: vec3(x, y, (a + c) / 2), radiusMm: W * 0.2, colour: ENVELOPE.bulb, strength: 0.8 }); const drop = (p: Vec3, n: number) => { for (let i = 0; i < n; i++) b.parts.push(tagged("fringe", sphere(5, vec3(p.x, p.y, p.z - i * 11), glass, 8))); b.parts.push(tagged("fringe", lathe([{ r: 0.5, z: -34 }, { r: 9, z: -22 }, { r: 3, z: 0 }], vec3(p.x, p.y, p.z - n * 11), glass, { segments: 8 }))); }; drop(vec3(x + s * 30, y, z(0.55)), 2); drop(vec3(x - s * W * 0.1, y - 20, z(0.36)), 6); for (let i = 1; i < 12; i++) { const t = i / 12; b.parts.push(tagged("fringe", sphere(4.5, vec3(x * (1 - t), y - (y - y0 - 40) * t * 0.6, z(0.46) - Math.sin(t * Math.PI * 0.6) * H * 0.2), glass, 8))); } if (s > 0) drop(vec3(0, y0 + D * 0.3, z(0.26)), 6); } } },
  "16932": { extra: (b, { W, D, H, mount }) => { const y0 = -D / 2; const milk: MaterialRef = { colour: "#d8ccb4", kind: "gloss", shine: "satin" }; const z = (k: number) => mount + k * H; cartouche(b, W * 0.27, z(0), H * 0.56, y0, { colour: "#dccdb2", kind: "matte" }); b.parts.push(tagged("base", turned(curveOf([[0.1, 0], [0.5, 0.12], [0.9, 0.5], [1, 0.9], [0.86, 1]], 3), W * 0.13, H * 0.17, vec3(0, y0 + 40, z(0.17)), milk, 48, { count: 12, depthMm: 5 }))); for (const s of [-1, 1]) { const [x, y] = [s * W * 0.34, y0 + D * 0.62]; b.parts.push(tagged("arm", tubePart(curveOf([[0.08, 0], [0.12, 0.14], [0.34, 0.12], [0.6, 0], [0.86, 0.04], [1, 0.24]], 5).map(([t, k]) => vec3(x * t, y0 + 40 + (y - y0 - 40) * t, z(0.32) + k * H * 0.8)), W * 0.036, O, milk, { radialSegments: 12, tubularSegments: 44 }))); b.parts.push(tagged("trim", torus(W * 0.055, 4, vec3(x, y, z(0.52)), BRASS, { segments: 24 }))); b.parts.push(tagged("trim", turned(curveOf([[0.3, 0], [0.8, 0.2], [1, 0.7], [0.94, 1]], 3), W * 0.16, H * 0.085, vec3(x, y, z(0.53)), milk, 48, { count: 9, depthMm: 5 }))); b.parts.push(tagged("candles", cyl(W * 0.055, H * 0.13, vec3(x, y, z(0.58)), { colour: "#efe4cc", kind: "matte" }, W * 0.05, 16))); flameBulb(b, curveOf([[0.5, 0], [1, 0.3], [0.8, 0.6], [0.3, 0.9], [0.02, 1]], 3).map(([r, q]) => ({ r: r * W * 0.055, z: q * H * 0.17 })), vec3(x, y, z(0.71)), "#ffd798"); b.emitters.push({ at: vec3(x, y, z(0.79)), radiusMm: W * 0.24, colour: ENVELOPE.bulb, strength: 0.8 }); } } },
  "16929": { extra: (b, { W, D, H, mount }) => { const y0 = -D / 2; const iron = metalMaterial("#3a2a20"); const z = (k: number) => mount + k * H; roundel(b, vec3(0, y0, z(0.24)), W * 0.24, 22, iron); const y = y0 + D * 0.58; b.parts.push(tagged("arm", tubePart(curveOf([[0.06, 0.24], [0.34, 0.12], [0.7, 0.04], [0.98, 0.12], [1, 0.26], [1, 0.34]], 4).map(([t, k]) => vec3(0, y0 + (y - y0) * t, z(k))), W * 0.045, O, iron, { radialSegments: 9, tubularSegments: 36 })), tagged("arm", cyl(W * 0.09, H * 0.1, vec3(0, y, z(0.32)), iron, W * 0.07, 16))); const n = 12; const c = curveOf([[0.09, 0.4], [0.2, 0.5], [0.3, 0.7], [0.36, 0.86]], 4); for (let i = 0; i < n; i++) { const p = (r: number, q: number, d = 0) => { const v = at3(r * W, (i * 360) / n + d, z(q)); return vec3(v.x, v.y + y, v.z); }; b.parts.push(tagged("shade.outside", tubePart(c.map(([r, q]) => p(r, q)), 2.2, O, iron, { radialSegments: 5 }))); if (i % 2) b.parts.push(tagged("shade.outside", tubePart([p(0.36, 0.86, -30), p(0.4, 0.95, -20), p(0.41, 1, 0), p(0.4, 0.95, 20), p(0.36, 0.86, 30)], 2.2, O, iron, { radialSegments: 5, tubularSegments: 20 }))); } for (const [r, q] of [[0.36, 0.86], [0.22, 0.53]] as const) b.parts.push(tagged("shade.outside", torus(r * W, 2.4, vec3(0, y, z(q)), iron, { segments: 36 }))); b.parts.push(tagged("candles", cyl(9, H * 0.13, vec3(0, y, z(0.42)), { colour: "#2a1f18", kind: "gloss", shine: "satin" }, 9, 12)), tagged("bulb", lathe(curveOf([[6, 0], [12, 14], [9, 28], [3, 42], [1, 48]], 3).map(([r, q]) => ({ r, z: q })), vec3(0, y, z(0.55)), { colour: "#ffd48c", kind: "emissive" }, { segments: 14 }))); b.emitters.push({ at: vec3(0, y, z(0.65)), radiusMm: W * 0.4, colour: ENVELOPE.bulb, strength: 0.9 }); } },
  "15769": { extra: (b, { W, D, H, mount }) => { const y0 = -D / 2; const bone: MaterialRef = { colour: "#a88a5e", kind: "gloss", shine: "satin", pattern: { kind: "worn", sizeMm: 90, colour: "#8a6a42" } }; const p = (x: number, y: number, z: number) => vec3(x * W, y0 + y * D, mount + z * H); const antler = (pts: Vec3[], q: number) => b.parts.push(horn(pts, q * 1.15, q * 0.3, bone)); const r = W * 0.046; roundel(b, vec3(0.02 * W, y0, mount + 0.5 * H), W * 0.15, 30, chased({ colour: "#8f7048", kind: "matte" }, 70, "rough")); antler([p(0.02, 0.2, 0.52), p(0.2, 0.4, 0.62), p(0.27, 0.6, 0.78), p(0.2, 0.7, 0.92), p(0.06, 0.66, 1)], r * 1.2); antler([p(0.2, 0.45, 0.64), p(0, 0.6, 0.76), p(-0.22, 0.7, 0.8), p(-0.42, 0.72, 0.86)], r); antler([p(0.02, 0.2, 0.5), p(-0.14, 0.4, 0.38), p(-0.2, 0.6, 0.2), p(-0.4, 0.66, 0.06)], r * 1.2); antler([p(-0.16, 0.46, 0.34), p(0.02, 0.6, 0.28), p(0.24, 0.7, 0.24), p(0.46, 0.72, 0.18)], r); antler([p(-0.14, 0.42, 0.38), p(-0.3, 0.5, 0.44), p(-0.46, 0.62, 0.42)], r * 0.8); antler([p(0.02, 0.6, 0.28), p(0.08, 0.7, 0.14), p(0.04, 0.72, 0)], r * 0.8); for (const [x, z] of [[-0.18, 0.8], [0.26, 0.25]] as const) { const q = p(x, 0.7, z); b.parts.push(tagged("trim", cyl(W * 0.05, 10, vec3(q.x, q.y, q.z + r * 0.5), { colour: "#8a744e", kind: "matte" }, W * 0.05, 14)), tagged("candles", cyl(W * 0.034, H * 0.1, vec3(q.x, q.y, q.z + r * 0.5 + 8), { colour: "#b9a482", kind: "matte" }, W * 0.03, 14)), tagged("bulb", lathe(curveOf([[0.5, 0], [1, 0.3], [0.8, 0.6], [0.3, 0.9], [0.02, 1]], 3).map(([a, c]) => ({ r: a * W * 0.034, z: c * H * 0.09 })), vec3(q.x, q.y, q.z + r * 0.5 + 8 + H * 0.1), { colour: "#ffd798", kind: "emissive" }, { segments: 14 }))); b.emitters.push({ at: vec3(q.x, q.y, q.z + H * 0.16), radiusMm: W * 0.2, colour: ENVELOPE.bulb, strength: 0.8 }); } } },
};
Object.assign(TRACES, MORE);
/** A lamp the shape of a flame: white at its heart, amber at its edge. */
function flameBulb(b: ItemBuild, line: { r: number; z: number }[], at: Vec3, colour: string): void {
  b.parts.push(tagged("bulb", lathe(curveOf(line.map((p) => [p.r, p.z] as [number, number]), 3).map(([r, z]) => ({ r, z })), at, { colour, kind: "emissive" }, { segments: 20 })));
}
/** A round backplate flat on the wall, its face stepped. */
function roundel(b: ItemBuild, at: Vec3, r: number, deep: number, m: MaterialRef): void {
  const ring = (q: number, y: number) => Array.from({ length: 33 }, (_, i) => vec3(at.x + Math.cos((i / 32) * 2 * Math.PI) * q, at.y + y, at.z + Math.sin((i / 32) * 2 * Math.PI) * q));
  b.parts.push(tagged("base", { shape: "sheet", facing: "own", rows: [ring(r, 0), ring(r, deep * 0.5), ring(r * 0.94, deep * 0.62), ring(r * 0.72, deep * 0.72), ring(r * 0.66, deep), ring(0.5, deep)], at: O, material: { ...m, twoSided: true } } as Part));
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
        // A pleated side is made of its pleats, which fan out from the narrow top; a plain one is one sheet.
        const folds = m.pattern?.kind === "pleats" ? 13 : 1;
        for (let f = 0; f < folds; f++) {
          const rows = line.map((p) => { const [a, d] = [c(i, p.r / R, p.z), c(i + 1, p.r / R, p.z)]; return [0, 0.5, 1].map((u) => vec3(a.x + ((d.x - a.x) * (f + u)) / folds, a.y + ((d.y - a.y) * (f + u)) / folds, p.z)); });
          b.parts.push(tagged("shade.outside", { shape: "sheet", facing: "own", rows, at: O, material: m } as Part));
        }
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
    b.emitters.push({ at: vec3(0, 0, z), radiusMm: R * 0.8, colour: ENVELOPE.bulb, strength: t.lamp ?? 1 });
  }
  return true;
}
export const TRACED_LAMP_IDS: readonly string[] = Object.keys(TRACES);

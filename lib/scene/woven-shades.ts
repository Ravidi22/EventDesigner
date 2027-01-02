// THE WOVEN SHADES: baskets, bells and lanterns of rattan, bamboo, rope and raffia, each in its own outline (read
// off its photo) and its own weave (lib/catalog/finish.ts CraftPattern) — not one straw lathe for all.
// Long form: docs/decisions/scene-3d.md "A surface has a craft".
//
// PURE — no three. Run: npm run check:scene-craft
import type { WeaveStyle } from "@/lib/catalog/finish";
import type { LampSpec } from "@/lib/catalog/lamp";
import type { ItemBuild } from "./collect";
import { curved, hoop, WIRE_KEY, wires, type Point2 } from "./crystal-skin";
import { hashOf } from "./part-forms";
import { bulbThrough, clothMaterial, ENVELOPE } from "./materials";
import { fittedPart, tint } from "./pattern";
import { addChain, addEdisonBulb, BLACK_M, BRASS_M, clamp, cyl, lathe, polar, sphere, torus, tubePart } from "./pendant-kit";
import { type MaterialRef, type Part, tagged, vec3, type Vec3 } from "./types";

/** What a recipe is given: half its width, its height, its chain, its swatch. */
export interface ShadeRoom {
  R: number;
  H: number;
  W: number;
  D: number;
  chainMm?: number;
  tone: string;
  frame: MaterialRef;
  count: number;
  spec: LampSpec;
}
export type ShadeRecipe = (b: ItemBuild, room: ShadeRoom) => void;

type Trace = readonly (readonly [number, number])[];
/** A traced outline (shares of half the width and of the height) as a curve in mm. */
export const outline = (trace: Trace, R: number, H: number, per = 6): Point2[] => curved(trace.map(([r, z]) => ({ r: r * R, z: z * H })), per);
/** The stretch of an outline between two heights (shares of its own). */
export const cutBetween = (line: readonly Point2[], from: number, to: number): Point2[] => {
  const top = line[line.length - 1].z;
  return line.filter((p) => p.z >= from * top - 0.5 && p.z <= to * top + 0.5);
};
/** How wide the outline is at a height, mm. */
export function radiusAt(line: readonly Point2[], z: number): number {
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    if (z <= b.z) return a.r + ((b.r - a.r) * (z - a.z)) / Math.max(1e-6, b.z - a.z);
  }
  return line[line.length - 1].r;
}

/** A woven sheet turned round an outline, seen from both faces, the weave fitted whole round it. */
export function wovenShell(b: ItemBuild, line: readonly Point2[], colour: string, style: WeaveStyle, sizeMm: number, opts: { lit?: boolean; second?: string; at?: Vec3; segments?: number; hot?: [number, number] } = {}): void {
  const zs = line.map((p) => p.z);
  let material: MaterialRef = { colour: opts.lit ? colour : dry(colour), kind: opts.lit ? "lit" : "matte", twoSided: true, pattern: { kind: "weave", style, sizeMm, ...(opts.second ? { colour: opts.second as `#${string}` } : {}) } };
  if (opts.lit) material = bulbThrough(material, Math.min(...zs), Math.max(...zs));
  b.parts.push(fittedPart(tagged("globes", lathe([...line], opts.at ?? vec3(0, 0, 0), material, { segments: opts.segments ?? 56 }))));
}

/** Dry cane is browner and redder than its swatch reads under the hall's lamps. */
const dry = (colour: string): string => tint(colour, "#80481c", 0.3);
const straw = (colour: string): MaterialRef => ({ colour: dry(colour), kind: "matte", texture: "wood" });
/** A hoop bound in the same straw. */
const band = (b: ItemBuild, r: number, z: number, mm: number, m: MaterialRef) => b.parts.push(tagged("frame", torus(r, mm, vec3(0, 0, z), m, { segments: 48 })));
const glowAt = (b: ItemBuild, z: number, r: number, strength = 1) => b.emitters.push({ at: vec3(0, 0, z), radiusMm: r, colour: ENVELOPE.bulb, strength });

/** A flat strip standing on edge down an outline (a bent slat): `deep` mm into the shade, `count` round it. */
export function slats(b: ItemBuild, line: readonly Point2[], deep: number, count: number, m: MaterialRef, piece = "globes"): void {
  const rows = line.map((p) => [vec3(p.r, 0, p.z), vec3(Math.max(2, p.r - deep), 0, p.z)]);
  const part = tagged(piece, { shape: "sheet", rows, at: vec3(0, 0, 0), material: { ...m, twoSided: true } } as Part);
  const key = `${WIRE_KEY}slat-${hashOf(JSON.stringify([rows, m]))}`;
  for (let i = 0; i < count; i++) b.instanced.push({ key, parts: [part], material: m, tag: { type: "item" }, castShadow: false, fine: true, at: { at: vec3(0, 0, 0), rotationDeg: Math.round((i / count) * 36000) / 100 } });
}

/** One pointed petal, bent: `spine` its middle line out from the axis (r, z), `half` its half width along it; given a
 *  hollow down its middle. `at` turns it round the axis. */
export function petal(spine: readonly Point2[], half: (t: number) => number, turnDeg: number, m: MaterialRef, hollow = 0.16, across = 6): Part {
  const a = (turnDeg * Math.PI) / 180;
  const rows = spine.map((p, i) => {
    const w = half(i / (spine.length - 1));
    return Array.from({ length: across + 1 }, (_, k) => {
      const u = (k / across) * 2 - 1;
      const side = u * w;
      const z = p.z - hollow * w * (1 - u * u) * -1;
      return vec3(p.r * Math.cos(a) - side * Math.sin(a), p.r * Math.sin(a) + side * Math.cos(a), z);
    });
  });
  return { shape: "sheet", facing: "own", rows, at: vec3(0, 0, 0), material: { ...m, twoSided: true } } as Part;
}
/** …and the cane bound round its edge. */
export function petalRim(spine: readonly Point2[], half: (t: number) => number, turnDeg: number, mm: number, m: MaterialRef): Part {
  const a = (turnDeg * Math.PI) / 180;
  const side = (s: number) => spine.map((p, i) => ({ p, w: half(i / (spine.length - 1)) * s }));
  const points = [...side(1), ...side(-1).reverse().slice(1)].map(({ p, w }) => vec3(p.r * Math.cos(a) - w * Math.sin(a), p.r * Math.sin(a) + w * Math.cos(a), p.z));
  return tubePart(points, mm, vec3(0, 0, 0), m, { radialSegments: 5, tubularSegments: points.length * 2 });
}

/** A squat basket (34965) of thin honey-coloured strips: six-sided windows on its lean-in shoulder, below its waist
 *  pairs of strips crossing steeply on their way to a flat foot. */
const kagomeBasket: ShadeRecipe = (b, { R, H, chainMm, tone }) => {
  const line = outline([[0.5, 0], [0.57, 0.015], [0.7, 0.08], [0.84, 0.2], [0.95, 0.33], [1, 0.45], [0.985, 0.56], [0.945, 0.67], [0.87, 0.78], [0.77, 0.88], [0.66, 0.965], [0.6, 1]], R, H);
  // Split cane, no two strips of one colour.
  const canes = ["#bd8648", "#aa7036", "#cb9858", "#98602c"].map((c): MaterialRef => ({ colour: tint(c, tone, 0.25), kind: "matte", texture: "wood", twoSided: true }));
  const wide = R * 0.05;
  const waist = 0.45;
  const n = 26;
  /** One flat strip lying on the basket, from height to height, `turn` degrees round on its way, in and out of the others. */
  const strip = (z0: number, z1: number, turn: number, w: number, out: number, wave: number): Part => {
    const steps = 22;
    const mid = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      const z = (z0 + (z1 - z0) * t) * H;
      return { z, a: (turn * t * Math.PI) / 180, r: radiusAt(line, z) + out + R * 0.008 * Math.sin(t * wave * Math.PI) };
    });
    const on = (i: number) => vec3(mid[i].r * Math.cos(mid[i].a), mid[i].r * Math.sin(mid[i].a), mid[i].z);
    const rows = mid.map((m, i) => {
      const [p, q] = [on(Math.max(0, i - 1)), on(Math.min(steps, i + 1))];
      const d = vec3(q.x - p.x, q.y - p.y, q.z - p.z);
      const lean = (radiusAt(line, m.z + 4) - radiusAt(line, m.z - 4)) / 8;
      const nz = -lean / Math.hypot(1, lean);
      const nr = 1 / Math.hypot(1, lean);
      const nn = vec3(nr * Math.cos(m.a), nr * Math.sin(m.a), nz);
      const c = vec3(d.y * nn.z - d.z * nn.y, d.z * nn.x - d.x * nn.z, d.x * nn.y - d.y * nn.x);
      const k = w / 2 / Math.max(1e-6, Math.hypot(c.x, c.y, c.z));
      const o = on(i);
      return [-1, 0, 1].map((u) => vec3(o.x + c.x * k * u + (u ? 0 : nn.x * w * 0.09), o.y + c.y * k * u + (u ? 0 : nn.y * w * 0.09), o.z + c.z * k * u + (u ? 0 : nn.z * w * 0.09)));
    });
    return tagged("globes", { shape: "sheet", facing: "own", rows, at: vec3(0, 0, 0), material: canes[0] } as Part);
  };
  const lay = (part: Part, count: number, at: number, seed: number) => {
    for (let i = 0; i < count; i++) {
      const material = canes[(i * 7 + seed * 3 + Math.floor(i / 3)) % canes.length];
      const key = `${WIRE_KEY}cane-${hashOf(JSON.stringify([part, material]))}`;
      b.instanced.push({ key, parts: [{ ...part, material }], material, tag: { type: "item" }, castShadow: false, fine: true, at: { at: vec3(0, 0, 0), rotationDeg: Math.round((at + (i * 360) / count) * 100) / 100 } });
    }
  };
  // Above the waist: six-sided windows, two slants and the hoops. Each slant goes half a window across from hoop to hoop.
  const cell = 360 / n;
  const rows = 2.8;
  for (const s of [-1, 1]) lay(strip(waist - 0.01, 0.995, (s * cell * rows) / 2, wide, s * 1.6, 7), n, s * cell * 0.1, s + 1);
  // Below it the same strips, narrower and in twos, cross long and steep on their way to the foot.
  for (const s of [-1, 1]) for (const [turn, at] of [[42, 0], [35, 0.34], [20, 0.66]] as const) lay(strip(waist + 0.01, 0.01, s * turn, wide * 0.62, s * 1.6, 5), turn === 20 ? 8 : 14, at * 25.7, s + 2 + turn);
  const hoopOf = (z: number, w: number, out: number, k: number) => {
    const m = 72;
    const r = radiusAt(line, z * H) + out;
    const lean = Math.atan((radiusAt(line, z * H + 4) - radiusAt(line, z * H - 4)) / 8);
    const rowsOf = [-0.5, 0, 0.5].map((u) => Array.from({ length: m }, (_, i) => {
      const a = (i / m) * 2 * Math.PI;
      const off = R * 0.006 * Math.sin(a * 5 + k * 2);
      const q = r + Math.sin(lean) * u * w + (u ? 0 : w * 0.08) + R * 0.005 * Math.sin(a * n + k * Math.PI);
      return vec3(q * Math.cos(a), q * Math.sin(a), Math.min(H, Math.max(0, z * H + Math.cos(lean) * u * w + off)));
    }));
    b.parts.push(tagged("frame", { shape: "sheet", facing: "own", closed: true, rows: rowsOf, at: vec3(0, 0, 0), material: canes[k % canes.length] } as Part));
  };
  for (const [z, k] of [[waist - 0.022, 0], [waist, 1], [waist + 0.024, 2], [0.635, 3], [0.66, 0], [0.83, 1], [0.855, 2], [0.978, 3], [0.022, 1]] as const) hoopOf(z, wide * 0.62, 4, k);
  // The top is closed: the strips turn in over it and cross in the same windows.
  const top = radiusAt(line, H) * 0.99;
  for (let g = 0; g < 3; g++) for (let i = -2; i <= 2; i++) {
    const off = i * top * 0.36;
    const half = Math.sqrt(Math.max(0, top * top - off * off));
    const a = (g * Math.PI) / 3 + 0.2;
    const at = (u: number, v: number) => vec3(u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a), H - 4 + g * 1.6);
    const material = canes[(g + i + 4) % canes.length];
    b.parts.push(tagged("globes", { shape: "sheet", facing: "own", rows: [-1, 0, 1].map((u) => [-1, 1].map((v) => at(u * half, off + (v * wide) / 2))), at: vec3(0, 0, 0), material } as Part));
  }
  addEdisonBulb(b, 0, 0, H * 0.62, clamp(R * 0.15, 40, 60), BLACK_M, true);
  b.parts.push(tagged("frame", tubePart([vec3(-R * 0.6, 0, H * 0.985), vec3(0, 0, H * 0.985), vec3(R * 0.6, 0, H * 0.985)], 3, vec3(0, 0, 0), BLACK_M)));
  b.parts.push(tagged("frame", cyl(3, H * 0.37, vec3(0, 0, H * 0.62), BLACK_M, 3, 6)));
  addChain(b, H * 0.985, chainMm, BLACK_M, 5);
};

/** A close-woven bell with a narrow neck (34967), lit through its reeds. */
const strawBell: ShadeRecipe = (b, { R, H, chainMm }) => {
  const line = outline([[0.94, 0], [1, 0.12], [1, 0.34], [0.93, 0.52], [0.74, 0.68], [0.46, 0.79], [0.24, 0.87], [0.15, 0.94], [0.17, 1]], R, H);
  wovenShell(b, line, "#d08a3c", "wicker", 7, { lit: true });
  wires(b, line.map((p) => ({ r: p.r + 2, z: p.z })), vec3(0, 0, 0), { count: 60, mm: 2.2, material: straw("#b87a38"), piece: "globes" });
  for (const z of [0.01, 0.985]) band(b, radiusAt(line, z * H), z * H, R * 0.022, straw("#b87a38"));
  glowAt(b, H * 0.4, R * 1.2, 1.1);
  addEdisonBulb(b, 0, 0, H * 0.62, 46, BLACK_M, true);
  addChain(b, H, chainMm, BLACK_M, 4);
};

/** An egg laid up of short dark bamboo twigs, course on course (34971): the light in the slits where two meet. */
const twigHive: ShadeRecipe = (b, { R, H, chainMm }) => {
  const line = outline([[0.52, 0], [0.8, 0.09], [0.96, 0.3], [1, 0.5], [0.95, 0.72], [0.78, 0.88], [0.5, 0.98], [0.44, 1]], R, H);
  b.parts.push(tagged("bulb", lathe(line.map((p) => ({ r: p.r * 0.86, z: p.z })), vec3(0, 0, 0), { colour: "#ffb65c", kind: "lit" }, { segments: 28 })));
  const courses = Math.max(12, Math.round(H / 15));
  const step = H / courses;
  const tones = ["#4a3020", "#36241a", "#543824", "#5f4028"].map(straw);
  // Real twigs: each a short straight rod across the round, laid between the two under it.
  const len = R * 0.42;
  for (const [t, m] of tones.entries())
    for (let j = 0; j < courses; j++) {
      const z = (j + 0.5) * step;
      const r = radiusAt(line, z);
      const n = Math.max(6, Math.round((2 * Math.PI * r) / (len * 1.05)));
      const long = ((2 * Math.PI * r) / n) * 0.95;
      const part = tagged("globes", { shape: "tube", points: [vec3(0, -long / 2, 0), vec3(R * 0.03, 0, 0), vec3(0, long / 2, 0)], r: step * 0.52, at: vec3(0, 0, 0), radialSegments: 6, material: m } as Part);
      const key = `${WIRE_KEY}twig-${t}-${Math.round(long)}-${Math.round(step)}`;
      for (let i = 0; i < n; i++) {
        if ((i * 7 + j * 5) % 4 !== t) continue;
        const a = ((i + (j % 2) * 0.5 + (((i * 13 + j * 29) % 7) - 3) * 0.008) / n) * 2 * Math.PI;
        b.instanced.push({ key, parts: [part], material: m, tag: { type: "item" }, castShadow: false, fine: true, at: { at: vec3(r * Math.cos(a), r * Math.sin(a), z), rotationDeg: (a * 180) / Math.PI } });
      }
    }
  glowAt(b, H * 0.5, R * 1.3, 0.9);
  b.parts.push(tagged("frame", torus(R * 0.1, 3, vec3(0, 0, H + R * 0.1), BLACK_M, { tiltDeg: 90, segments: 20 })));
  addChain(b, H + R * 0.18, chainMm, BLACK_M, 5);
};

/** A long-necked drop of bamboo strips (34975): a bundle at the top that opens round its bulb. */
const longNeck: ShadeRecipe = (b, { R, H, chainMm, tone }) => {
  const line = outline([[0.5, 0], [0.86, 0.06], [1, 0.14], [0.86, 0.23], [0.5, 0.33], [0.26, 0.42], [0.17, 0.55], [0.15, 0.8], [0.17, 1]], R, H, 5);
  const m = straw(tone);
  wires(b, line, vec3(0, 0, 0), { count: 26, mm: R * 0.03, material: m, piece: "globes" });
  for (let i = 0; i < 6; i++) b.parts.push(hoop(radiusAt(line, H * (0.03 + i * 0.05)), R * 0.02, vec3(0, 0, H * (0.03 + i * 0.05)), m));
  for (const z of [0.42, 0.55, 0.7, 0.85, 0.97]) band(b, radiusAt(line, z * H) + 1, z * H, R * 0.045, straw("#4a3422"));
  addEdisonBulb(b, 0, 0, H * 0.31, clamp(R * 0.42, 34, 60), BRASS_M, true);
  addChain(b, H, chainMm, BLACK_M, 4);
};

/** A close bottle of dark splints laid round black stakes, the light red through them (38247). */
const beeTrap: ShadeRecipe = (b, { R, H, chainMm }) => {
  const line = outline([[0.76, 0], [0.93, 0.05], [1, 0.22], [0.98, 0.42], [0.87, 0.62], [0.66, 0.78], [0.5, 0.88], [0.48, 0.96], [0.56, 1]], R, H);
  wovenShell(b, line, "#a8451d", "wicker", 5, { lit: true, second: "#3a1a0e" });
  wires(b, line.map((p) => ({ r: p.r + 1.5, z: p.z })), vec3(0, 0, 0), { count: 26, mm: 2.6, material: straw("#2a1710"), piece: "globes" });
  for (const z of [0.985, 0.02]) band(b, radiusAt(line, z * H) + 2, z * H, 4, straw("#22130c"));
  for (let i = 0; i < 12; i++) {
    const p = polar(R * 0.58, i * 30);
    b.parts.push(tagged("frame", cyl(3, 14, vec3(p.x, p.y, H * 0.97), straw("#22130c"), 3, 5)));
  }
  // The funnel in its side, near the foot.
  b.parts.push(tagged("frame", torus(R * 0.32, 4, vec3(0, R * 0.98, H * 0.1), straw("#22130c"), { tiltDeg: 90, segments: 24 })));
  b.parts.push(tagged("bulb", sphere(R * 0.2, vec3(0, R * 0.8, H * 0.1), { colour: "#ff9a4a", kind: "emissive" }, 12)));
  glowAt(b, H * 0.4, R * 1.4, 0.8);
  addChain(b, H, chainMm, BLACK_M, 5);
};

/** A dome of close wicker, its rods laid by hand and none quite level, its edge only turned in; a wrapped handle
 *  stands on it in a pointed loop (38250). */
const wickerDome: ShadeRecipe = (b, { R, H, chainMm, tone }) => {
  const h = H;
  const pale = tint(tone, "#f8dcb0", 0.55);
  const line = outline([[1, 0], [0.985, 0.2], [0.94, 0.5], [0.86, 0.73], [0.72, 0.89], [0.5, 0.97], [0.25, 0.995], [0.02, 1]], R, h);
  wovenShell(b, line, pale, "wicker", 8.5);
  // Single rods over the weave, each on a wandering line of its own.
  for (let k = 0; k < 15; k++) {
    const t = 0.03 + k * 0.055;
    const m = straw(tint(pale, k % 3 ? "#a87a48" : "#fff0d4", 0.28));
    const points = Array.from({ length: 48 }, (_, i) => {
      const a = i * 7.5;
      const z = h * Math.min(0.9, Math.max(0.008, t + 0.011 * Math.sin((a * (2 + (k % 3)) * Math.PI) / 180 + k * 2.1) + 0.006 * Math.sin((a * 7 * Math.PI) / 180 + k)));
      const p = polar(radiusAt(line, z) + 1.5, a);
      return vec3(p.x, p.y, z);
    });
    b.parts.push({ ...tagged("globes", tubePart(points, 1.9 + (k % 3) * 0.5, vec3(0, 0, 0), m, { closed: true, radialSegments: 5, tubularSegments: 96 })), notShell: true });
  }
  band(b, R * 0.995, R * 0.01, R * 0.011, straw(pale));
  const w = R * 0.23;
  const top = H + R * 0.2;
  const cane = straw(tint(pale, "#a87a48", 0.15));
  for (const s of [-1, 1]) {
    const pts = [vec3(s * w * 1.15, 0, h * 0.965), vec3(s * w * 0.85, 0, h + (top - h) * 0.28), vec3(s * w * 0.45, 0, h + (top - h) * 0.78), vec3(s * w * 0.16, 0, top - 2), vec3(0, 0, top)];
    b.parts.push(tagged("frame", tubePart(pts, R * 0.019, vec3(0, 0, 0), { ...cane, pattern: { kind: "weave", style: "rope", sizeMm: 7 } }, { radialSegments: 8 })));
  }
  b.parts.push(tagged("frame", cyl(R * 0.022, R * 0.06, vec3(0, 0, top - R * 0.02), BLACK_M, R * 0.022, 12)), tagged("frame", cyl(3, top - h * 0.9, vec3(0, 0, h * 0.9), BLACK_M, 3, 6)));
  addEdisonBulb(b, 0, 0, h * 0.92, 40, BLACK_M, true);
  addChain(b, top, (chainMm ?? 0) + H - top, BLACK_M, 4);
};

/** A shallow bamboo dome in close herringbone, a rim of lashed strips, the light warm through it (38252). */
const herringboneDome: ShadeRecipe = (b, { R, H, chainMm }) => {
  const line = outline([[1, 0], [0.98, 0.16], [0.88, 0.46], [0.7, 0.72], [0.44, 0.9], [0.18, 0.985], [0.02, 1]], R, H);
  wovenShell(b, line, "#cf8a35", "herringbone", 7, { lit: true, second: "#7a4517" });
  const m = straw("#a8662a");
  band(b, R, 4, R * 0.022, m);
  band(b, R * 0.985, H * 0.11, R * 0.014, m);
  for (let i = 0; i < 40; i++) {
    const p = polar(R * 1.0, i * 9);
    b.parts.push(tagged("frame", cyl(3.4, H * 0.12, vec3(p.x, p.y, 2), m, 3.4, 5)));
  }
  glowAt(b, H * 0.35, R * 1.1, 1.2);
  addEdisonBulb(b, 0, 0, H * 0.86, 38, BLACK_M, true);
  addChain(b, H, chainMm, BLACK_M, 4);
};

/** A rattan whisk (38251): a long handle, a cage of bent ribs that run on past its rings into prongs. */
const whisk: ShadeRecipe = (b, { R, H, chainMm, tone }) => {
  const m = straw(tone);
  const r = R * 0.62;
  const line = curved([[0.72, 0], [0.9, 0.07], [1, 0.15], [0.95, 0.24], [0.62, 0.37], [0.24, 0.47], [0.12, 0.52]].map(([q, z]) => ({ r: q * r, z: z * H })), 4);
  wires(b, line, vec3(0, 0, 0), { count: 11, mm: R * 0.055, material: m, piece: "globes" });
  for (const z of [0.09, 0.15, 0.27, 0.36]) b.parts.push(tagged("frame", torus(radiusAt(line, z * H), R * 0.032, vec3(0, 0, z * H), m, { segments: 32 })));
  b.parts.push(tagged("frame", cyl(R * 0.12, H * 0.38, vec3(0, 0, H * 0.51), m, R * 0.1, 12)));
  for (const z of [0.52, 0.88]) band(b, R * 0.115, z * H, R * 0.03, straw("#3a2416"));
  b.parts.push(tagged("frame", tubePart([vec3(-R * 0.08, 0, H * 0.88), vec3(-R * 0.09, 0, H * 0.95), vec3(0, 0, H), vec3(R * 0.09, 0, H * 0.95), vec3(R * 0.08, 0, H * 0.88)], R * 0.035, vec3(0, 0, 0), clothMaterial("#2f93a8"), { radialSegments: 6 })));
  addEdisonBulb(b, 0, 0, H * 0.33, R * 0.36, BLACK_M, true);
  addChain(b, H, chainMm, BLACK_M, 4);
};

/** A barrel of thin upright splints held by hoops (38255). */
const splintBarrel: ShadeRecipe = (b, { R, H, chainMm }) => {
  const line = outline([[0.93, 0], [1, 0.22], [1, 0.5], [0.96, 0.78], [0.88, 1]], R, H, 3);
  wires(b, line, vec3(0, 0, 0), { count: 84, mm: 2.2, material: straw("#6b3f24"), piece: "globes" });
  wires(b, line.map((p) => ({ r: p.r - 5, z: p.z })), vec3(0, 0, 0), { count: 60, mm: 2.2, material: straw("#4c2c1a"), piece: "globes", turn: 0.5 });
  for (const z of [0.2, 0.39, 0.58, 0.78, 0.97, 0.03]) band(b, radiusAt(line, z * H) + 3, z * H, 4, straw("#7a4a2c"));
  addEdisonBulb(b, 0, 0, H * 0.78, 28, BLACK_M);
  addChain(b, H, chainMm, BLACK_M, 5);
};

/** A straight cone of thin bamboo sticks, a rattan ring at the top, one low down and one at its foot (38263). */
const stripCone: ShadeRecipe = (b, { R, H, chainMm, tone }) => {
  const line = [{ r: R, z: H * 0.02 }, { r: R * 0.5, z: H }];
  wires(b, line, vec3(0, 0, 0), { count: 52, mm: 2.5, material: straw(tone), piece: "globes" });
  const m = straw("#b98a4e");
  for (const [z, mm] of [[0.02, 6], [0.05, 4], [0.29, 4], [0.965, 6], [0.99, 6]] as const) band(b, radiusAt(line, z * H), z * H, mm, m);
  b.parts.push(tagged("frame", cyl(R * 0.48, 5, vec3(0, 0, H * 0.985), m, R * 0.48, 32)));
  addEdisonBulb(b, 0, 0, H * 0.8, 36, BRASS_M);
  addChain(b, H, chainMm, BLACK_M, 5);
};

/** The witch's hat (38390): a bound neck, a tall body, and a skirt that flares into a braided brim. */
const witchHat: ShadeRecipe = (b, { R, H, chainMm, tone }) => {
  const line = outline([[1, 0.02], [0.93, 0.07], [0.76, 0.18], [0.55, 0.29], [0.44, 0.36], [0.4, 0.5], [0.37, 0.66], [0.31, 0.8], [0.26, 0.855], [0.175, 0.88], [0.17, 0.94], [0.175, 1]], R, H, 4);
  const m = straw(tone);
  wires(b, line, vec3(0, 0, 0), { count: 64, mm: 2.6, material: m, piece: "globes", swirlDeg: 46 });
  wires(b, line.map((p) => ({ r: p.r - 7, z: p.z })), vec3(0, 0, 0), { count: 70, mm: 2.2, material: straw("#a87c3c"), piece: "globes", turn: 0.5, swirlDeg: -38 });
  wires(b, line.map((p) => ({ r: p.r - 3, z: p.z })), vec3(0, 0, 0), { count: 58, mm: 2.4, material: straw("#d8b068"), piece: "globes", turn: 0.3 });
  for (let i = 0; i < 17; i++) {
    const z = (0.12 + i * 0.043 + 0.009 * Math.sin(i * 2.7)) * H;
    b.parts.push(tagged("frame", torus(radiusAt(line, z) + 2, 2.6, vec3(0, 0, z), straw("#b58a45"), { segments: 56 })));
  }
  wovenShell(b, cutBetween(line, 0.93, 1).map((p) => ({ r: p.r + 4, z: p.z })), tone, "rope", 9, { segments: 40 });
  // The brim: three cords braided round it.
  for (let k = 0; k < 3; k++) {
    const n = 120;
    const pts = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 2 * Math.PI;
      const t = a * 26 + (k * 2 * Math.PI) / 3;
      return vec3((R * 0.985 + 7 * Math.cos(t)) * Math.cos(a), (R * 0.985 + 7 * Math.cos(t)) * Math.sin(a), H * 0.022 + 9 * Math.sin(t));
    });
    b.parts.push(tagged("frame", tubePart(pts, 7, vec3(0, 0, 0), m, { closed: true, radialSegments: 5, tubularSegments: 220 })));
  }
  addEdisonBulb(b, 0, 0, H * 0.4, 46, BLACK_M);
  addChain(b, H, chainMm, BLACK_M, 5);
};

/** An onion of bent wooden slats on edge, its neck flared open again at the top (34970). */
const slatOnion: ShadeRecipe = (b, { R, H, chainMm, tone }) => {
  const line = outline([[0.5, 0], [0.8, 0.09], [1, 0.27], [0.92, 0.44], [0.58, 0.62], [0.32, 0.76], [0.26, 0.87], [0.32, 1]], R, H);
  const m: MaterialRef = { colour: tint(tone, "#a8703a", 0.45), kind: "matte", texture: "wood" };
  slats(b, line, R * 0.1, 36, m);
  for (const [z, r] of [[0.015, 0.48], [0.97, 0.29]] as const) b.parts.push(tagged("frame", torus(R * r, R * 0.022, vec3(0, 0, z * H), m, { segments: 40 })));
  addEdisonBulb(b, 0, 0, H * 0.62, R * 0.24, BLACK_M, true);
  addChain(b, H, chainMm, BLACK_M, 4);
};

/** Drums wound in jute rope, each in the one over it, the light in the steps between (44764). */
const ropeDrums: ShadeRecipe = (b, { R, H, chainMm, tone }) => {
  for (const [r, z, h] of [[0.52, 0.86, 0.14], [0.76, 0.74, 0.16], [1, 0.42, 0.38], [0.86, 0.27, 0.19], [0.7, 0.13, 0.18], [0.5, 0, 0.17]] as const) {
    const [rr, z0, hh] = [R * r, H * z, H * h];
    wovenShell(b, [{ r: rr, z: 0 }, { r: rr, z: hh }], tone, "rope", 8, { at: vec3(0, 0, z0), segments: 64 });
    // What the photo shows from under it: the lit lining, and the lip's warm edge.
    b.parts.push(tagged("shade.inside", lathe([{ r: rr - 5, z: 1 }, { r: rr - 5, z: hh - 1 }], vec3(0, 0, z0), { colour: "#f3bf8a", kind: "lit", twoSided: true }, { segments: 48 })));
    for (const q of [z0, z0 + hh]) band(b, rr, q, 5, straw(tone));
  }
  // The lit cloth that closes each step from under it.
  for (const [r, z] of [[0.99, 0.42], [0.85, 0.27], [0.69, 0.13]] as const) b.parts.push(tagged("shade.inside", lathe([{ r: 2, z: 0 }, { r: R * r, z: 0 }], vec3(0, 0, H * z + 14), { colour: "#ffd9ae", kind: "lit", twoSided: true }, { segments: 48 })));
  glowAt(b, H * 0.2, R * 1.2, 1.3);
  addChain(b, H, chainMm, BLACK_M, 5);
};

/** Strips of bent bamboo stood in a ring and drawn in under it on white rods, ring over ring (46184). */
const bentRods: ShadeRecipe = (b, { R, H, chainMm }) => {
  const wood: MaterialRef = { colour: "#96602f", kind: "matte", texture: "wood" };
  const white: MaterialRef = { colour: "#c4bbac", kind: "gloss" };
  for (const [r, z0, h] of [[1, 0, 0.56], [0.72, 0.52, 0.48]] as const) {
    const [rr, hh] = [R * r, H * h];
    const at = (t: number, u: number) => ({ r: rr * t, z: H * z0 + hh * u });
    // Each strip: upright outside, over the ring at the bottom and in to the small ring in the middle.
    const strip = curved([at(0.86, 1), at(0.96, 0.7), at(1, 0.42), at(0.98, 0.3)], 4);
    const under = curved([at(0.98, 0.32), at(0.88, 0.12), at(0.66, 0.02), at(0.42, 0.06), at(0.24, 0.2)], 4);
    const n = r === 1 ? 34 : 26;
    slats(b, strip, 22, n, wood, "globes");
    wires(b, strip, vec3(0, 0, 0), { count: n, mm: 9, material: wood, piece: "globes" });
    wires(b, under, vec3(0, 0, 0), { count: n, mm: 6, material: white, piece: "frame" });
    b.parts.push(tagged("frame", torus(rr * 0.95, 9, vec3(0, 0, H * z0 + hh * 0.42), white, { segments: 56 })));
    b.parts.push(tagged("frame", torus(rr * 0.24, 9, vec3(0, 0, H * z0 + hh * 0.2), white, { segments: 32 })));
    for (let i = 0; i < 8; i++) {
      const p = polar(rr * 0.62, i * 45 + 20);
      b.parts.push(tagged("frame", tubePart([vec3(0, 0, H * z0 + hh * 0.22), vec3(p.x * 0.6, p.y * 0.6, H * z0 + hh * 0.16), vec3(p.x, p.y, H * z0 + hh * 0.3)], 6, vec3(0, 0, 0), white)));
      b.parts.push(tagged("candles", cyl(11, hh * 0.18, vec3(p.x, p.y, H * z0 + hh * 0.3), { colour: "#f4efe4", kind: "matte" }, 11, 10)));
      b.parts.push(tagged("candles", lathe(curved([{ r: 4, z: 0 }, { r: 14, z: 18 }, { r: 9, z: 44 }, { r: 1, z: 62 }], 3), vec3(p.x, p.y, H * z0 + hh * 0.48), { colour: "#ffdca0", kind: "emissive" }, { segments: 10 })));
    }
    glowAt(b, H * z0 + hh * 0.5, rr, 1.1);
  }
  b.parts.push(tagged("column", cyl(12, H * 0.92, vec3(0, 0, H * 0.08), white, 12, 12)));
  addChain(b, H, chainMm, BLACK_M, 6);
};

/** A braided cap and a shaggy skirt of raffia, layer on layer (46348). */
const raffiaSkirt: ShadeRecipe = (b, { R, H, chainMm }) => {
  const cap = outline([[0.84, 0.68], [0.83, 0.78], [0.76, 0.85], [0.6, 0.885], [0.3, 0.9], [0.24, 0.915], [0.2, 0.96], [0.15, 1]], R, H);
  wovenShell(b, cap, "#a98a5e", "braid", 17);
  band(b, R * 0.84, H * 0.68, 7, straw("#a98a5e"));
  const ring = (r: number) => Array.from({ length: 73 }, (_, i) => polar(r, i * 5));
  const long = H * 0.72;
  const drop = (r: number, z0: number, h: number, colour: string) => b.parts.push(tagged("globes", { shape: "ribbon", path: ring(r), h, at: vec3(0, 0, z0), pleatMm: 44, amplitudeMm: 12, material: { colour, kind: "fabric", twoSided: true, pattern: { kind: "fringe", lengthMm: h } } } as Part));
  drop(R * 0.76, H * 0.04, long * 0.95, "#74522a");
  drop(R * 0.82, H * 0.02, long * 0.97, "#94703e");
  // Loose stalks over it, each leaning its own way.
  const stalk = (lean: number, len: number, colour: string) => {
    const m = straw(colour);
    const part = tagged("globes", { shape: "tube", points: [vec3(0, 0, 0), vec3(R * 0.06, lean * 0.4, -len * 0.45), vec3(R * 0.1 + Math.abs(lean) * 0.35, lean, -len)], r: Math.max(1.4, R * 0.005), at: vec3(0, 0, 0), radialSegments: 3, material: m } as Part);
    return { key: `${WIRE_KEY}raffia-${Math.round(lean)}-${Math.round(len)}-${colour}`, parts: [part], material: m, tag: { type: "item" as const }, castShadow: false, fine: true as const };
  };
  const kinds = [stalk(-R * 0.16, long * 0.98, "#c09a62"), stalk(R * 0.1, long * 1.0, "#d8b880"), stalk(R * 0.24, long * 0.86, "#9c7644"), stalk(-12, long * 0.92, "#e4cd9e"), stalk(-R * 0.28, long * 0.7, "#b0854c")];
  for (let i = 0; i < 900; i++) {
    const a = i * 137.508;
    const p = polar(R * (0.76 + ((i * 7) % 6) * 0.012), a);
    b.instanced.push({ ...kinds[i % 5], at: { at: vec3(p.x, p.y, H * (0.715 - ((i * 3) % 7) * 0.004)), rotationDeg: a % 360 } });
  }
  glowAt(b, H * 0.45, R * 0.9, 0.7);
  addChain(b, H, chainMm, BLACK_M, 4);
};

/** A lotus of woven cane (46347): eight long petals that spread and droop, eight shorter under them, five round the
 *  bulb, each bound in cane. */
const caneLotus: ShadeRecipe = (b, { R, H, chainMm, tone }) => {
  const weave: MaterialRef = { colour: tint(tone, "#e8b468", 0.4), kind: "lit", pattern: { kind: "weave", style: "wicker", sizeMm: 3.5 }, hot: { colour: "#ffd890", zMm: Math.round(H * 0.3), mm: Math.round(H * 0.3) } };
  const rim = straw("#b07f3c");
  const leaf = (wide: number) => (t: number) => Math.max(1, wide * Math.min(1, 0.42 + t * 1.5) * (t < 0.55 ? 1 : Math.cos(((t - 0.55) / 0.45) * (Math.PI / 2)) ** 0.8));
  const ring = (n: number, turn: number, spine: Point2[], wide: number) => {
    for (let i = 0; i < n; i++) {
      const a = turn + (i * 360) / n;
      b.parts.push(tagged("globes", petal(spine, leaf(wide), a, weave)));
      b.parts.push(tagged("frame", petalRim(spine, leaf(wide), a, 6, rim)));
    }
  };
  ring(8, 22.5, outline([[0.1, 0.97], [0.36, 0.96], [0.64, 0.84], [0.86, 0.6], [1, 0.3]], R, H, 3), R * 0.2);
  ring(8, 0, outline([[0.09, 0.9], [0.24, 0.86], [0.4, 0.68], [0.52, 0.38], [0.58, 0.03]], R, H, 3), R * 0.2);
  ring(5, 0, outline([[0.08, 0.84], [0.15, 0.78], [0.21, 0.56], [0.23, 0.28], [0.19, 0]], R, H, 3), R * 0.13);
  ring(6, 0, outline([[0.05, 1], [0.2, 1], [0.32, 0.92], [0.39, 0.74], [0.41, 0.5]], R, H, 3), R * 0.22);
  b.parts.push(tagged("frame", cyl(R * 0.12, H * 0.05, vec3(0, 0, H * 0.96), BRASS_M, R * 0.05, 24)));
  b.parts.push(tagged("bulb", sphere(R * 0.12, vec3(0, 0, H * 0.32), { colour: "#ffe2ae", kind: "emissive" }, 20)));
  glowAt(b, H * 0.35, R * 0.9, 1.2);
  addChain(b, H, chainMm, BRASS_M, 5);
};

/** The recipes by what a row says (`form` / `variant`, lib/catalog/lamp.ts). */
export const WOVEN_SHADES: Record<string, ShadeRecipe> = {
  "woven-shade/kagome": kagomeBasket,
  "woven-shade/bell": strawBell,
  "woven-shade/long-neck": longNeck,
  "woven-shade/wicker-dome": wickerDome,
  "woven-shade/herringbone": herringboneDome,
  "woven-shade/rope-drums": ropeDrums,
  "bamboo-specialty/brick-egg": twigHive,
  "bamboo-specialty/bee-trap": beeTrap,
  "bamboo-specialty/liroy": splintBarrel,
  "bamboo-specialty/strip-cone": stripCone,
  "bamboo-specialty/witch": witchHat,
  "bamboo-specialty/wood-slat-onion": slatOnion,
  "bamboo-specialty/tulum-raffia": raffiaSkirt,
  "cricket-whisk/": whisk,
  "bamboo-crown/": bentRods,
  "lotus-petals/": caneLotus,
};

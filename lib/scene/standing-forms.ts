// TREES, COLUMNS AND FOUNTAINS, EACH KIND IN ITS OWN SHAPE (2027-01-02, Alik: "other elements like curtain and
// others - need to improve their 3D"). The plan has drawn seven trees, four columns and four fountains for a
// year; the room built one of each, so a palm stood in a hall as a round tree and a display block as a Roman
// column. Each form is built at the row's own size, the whole of it inside its footprint and its height.
//
// Pure: no three. Self-checked: npm run check:scene-standing-forms.
import type { ColumnStyle, FountainStyle, TreeStyle } from "@/lib/catalog/symbols";
import type { Point } from "@/lib/studio/hall";
import type { ItemBuild } from "./collect";
import { box, cyl, darkened, lathe, make, matte, polar } from "./item-primitives";
import { foliageMaterial, waterMaterial } from "./materials";
import { seeded } from "./organic";
import { crownOf, palmParts, POT_MATERIAL, treeEnvelopeParts } from "./plants";
import { type MaterialRef, type Part, vec3, type Vec3 } from "./types";

type Blob = Extract<Part, { shape: "blob" }>;
type Profile = { r: number; z: number }[];
const O = vec3(0, 0, 0);
const turnedIn = (profile: Profile, material: MaterialRef, segments = 48, scaleY?: number): Part => ({ shape: "lathe", profile, at: O, segments, ...(scaleY && Math.abs(scaleY - 1) > 1e-3 ? { scaleY } : {}), material });
/** A quarter-round or a hollow between two points of a profile: `bulge` of their distance, out (+) or in (−).
 *  `unit`: how many of the profile's height units one unit of its radius is. */
function arc(a: [number, number], b: [number, number], bulge: number, n = 5, unit = 1): [number, number][] {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const k = 4 * t * (1 - t) * bulge;
    return [a[0] + dx * t + (dy / unit) * k, a[1] + dy * t - dx * unit * k];
  });
}
const pts = (...runs: ([number, number] | [number, number][])[]): [number, number][] => runs.flatMap((r) => (Array.isArray(r[0]) ? (r as [number, number][]) : [r as [number, number]]));

// ── trees ────────────────────────────────────────────────────────────────────────────────────────

/** Each species' own green, while neither the row nor its shade says a colour (the plan's greens, a little
 *  deeper: a leaf in the room is lit, one on paper is not). */
const LEAF: Record<Exclude<TreeStyle, "canopy">, string> = { olive: "#9aa583", blossom: "#fae3ea", palm: "#6E9B57", cypress: "#4F7A4A", topiary: "#6f9460", potted: "#7f9c6c" };
const BARK: MaterialRef = { colour: "#85735c", kind: "matte" };
/** The bark of a tree in blossom: dark, so the flowers are what is seen. */
const CHERRY_BARK: MaterialRef = { colour: "#5b463b", kind: "matte" };

/** A limb: a tube that bends from `a` to `b` by way of `m`, thinning as it goes. */
const limb = (a: Vec3, m: Vec3, b: Vec3, r0: number, r1: number, material: MaterialRef): Part => ({ shape: "tube", points: [a, m, b], r: r0, radii: [r0, (r0 + r1) / 2, r1], radialSegments: 9, tubularSegments: 14, smooth: true, at: O, material });

/** An open crown: clumps standing apart, each at the end of a limb, the sky between them. */
function openTree(rx: number, ry: number, h: number, leaf: string, bark: MaterialRef, o: { clumps: number; size: number; trunks: number; fork: number; seed: number; shade?: { colour: string; by: number } }): Part[] {
  const R = Math.min(rx, ry);
  const rnd = seeded(o.seed);
  const parts: Part[] = [];
  const fork = o.fork * h;
  const base = 0.075 * R + 30;
  // Two or three stems from one foot, leaning apart and twisting as old ones do.
  const heads: Vec3[] = [];
  for (let k = 0; k < o.trunks; k++) {
    const deg = 40 + (k * 360) / o.trunks;
    const [foot, mid, top] = [polar(base * 0.45, deg), polar(base * (0.2 + 0.9 * rnd()), deg + 70), polar(R * 0.16, deg)];
    const head = vec3(top.x, top.y, fork * (0.94 + 0.12 * rnd()));
    parts.push(limb(vec3(foot.x, foot.y, -4), vec3(mid.x, mid.y, fork * 0.5), head, base * (o.trunks > 1 ? 0.72 : 1), base * 0.5, bark));
    heads.push(head);
    parts.push({ shape: "blob", r: base * 0.56, at: head, seed: k, squash: 1, lumps: 3, rough: 0.1, detail: 2, material: bark });
  }
  const core: Blob[] = [];
  const golden = 137.5;
  for (let i = 0; i < o.clumps; i++) {
    const t = (i + 0.5) / o.clumps;
    const r = R * o.size * (0.82 + 0.36 * rnd());
    const out = Math.sqrt(t);
    const p = polar(1, i * golden + 20);
    const half = r * 0.72;
    // Higher in the middle, lower at the rim: the crown is a dome with holes in it.
    const z = Math.min(h - half, fork + (h - fork) * (0.3 + 0.62 * (1 - out * out * 0.8)) - half * 0.2 + (rnd() - 0.5) * r * 0.5);
    const at = vec3(p.x * (rx - r) * out, p.y * (ry - r) * out, z);
    core.push({ shape: "blob", r, at, seed: o.seed + i, squash: 0.72, lumps: 3, rough: 0.24, detail: 2 });
    // Every other clump hangs on its neighbours: a limb to each was a bundle of sticks.
    if (i % 2) continue;
    const from = heads[(i / 2) % heads.length];
    parts.push(limb(from, vec3((from.x + at.x) * 0.42, (from.y + at.y) * 0.42, from.z + (at.z - from.z) * 0.62), at, base * 0.42, base * 0.12, bark));
  }
  parts.push(...crownOf(core, R, leaf, o.seed, (fork + h) / 2, undefined, undefined, o.shade));
  return parts;
}

/** A round planter: its wall a little wider at the rim, a rolled lip, the soil sunk in it. */
function planter(r: number, h: number, material: MaterialRef): Part[] {
  return [
    lathe(pts([0, 0], [0.76, 0], [0.79, 0.03], [0.94, 0.82], arc([0.94, 0.84], [0.94, 1], 0.5, 5, r / h), [0.86, 1], [0.84, 0.9], [0, 0.9]).map(([x, z]) => ({ r: x * r, z: z * h })), O, material),
    cyl(r * 0.85, 4, vec3(0, 0, h * 0.92), matte("#4a3a2c")),
  ];
}

/** A tree in its style, `own` its own leaf colour (absent = the species'). Null = the canopy, which stays the venue's tree. */
export function treeOfStyle(style: TreeStyle | undefined, rx: number, ry: number, h: number, own: string | undefined): Part[] | null {
  if (!style || style === "canopy") return null;
  const R = Math.min(rx, ry);
  const leaf = own ?? LEAF[style];
  switch (style) {
    case "olive":
      return openTree(rx, ry, h, leaf, BARK, { clumps: 13, size: 0.34, trunks: 3, fork: 0.36, seed: 17 });
    case "blossom":
      return openTree(rx, ry, h, leaf, CHERRY_BARK, { clumps: 17, size: 0.36, trunks: 1, fork: 0.34, seed: 29, shade: { colour: "#a98088", by: 0.22 } });
    case "palm":
      return palmParts(rx, ry, h, leaf);
    case "cypress":
      // A dark flame, its foot a hand over the ground.
      return treeEnvelopeParts(rx, ry, h, leaf, [[0.08, 0], [0.08, 0.05], [0.7, 0.08], [0.96, 0.2], [1, 0.34], [0.84, 0.58], [0.5, 0.82], [0.2, 0.95], [0.05, 1]].map(([r, z]) => ({ r, z })));
    case "topiary": {
      // A clipped ball on a stem, standing in its planter: small leaves, a clean outline.
      const potH = Math.min(h * 0.26, R * 1.1);
      const ball = Math.min(R, (h - potH) * 0.36);
      const zc = h - ball;
      const core: Blob[] = [{ shape: "blob", r: ball * 0.94, at: vec3(0, 0, zc), seed: 3, squash: 1, lumps: 5, rough: 0.035, detail: 3 }];
      return [...planter(Math.min(R * 0.62, potH), potH, matte("#e9e4da")), cyl(Math.max(12, R * 0.05), zc - potH * 0.9, vec3(0, 0, potH * 0.9), BARK, Math.max(10, R * 0.042), 9), ...crownOf(core, R, leaf, 9, zc, Math.max(90, ball * 0.3), 0.06)];
    }
    case "potted": {
      // Broad leaves rising from the pot and falling over its rim.
      const potH = h * 0.3;
      const parts = planter(R * 0.56, potH, POT_MATERIAL);
      const rnd = seeded(51);
      const rings = [{ n: 6, lift: 82, droop: 46, reach: 1 }, { n: 9, lift: 62, droop: 74, reach: 1.25 }, { n: 9, lift: 40, droop: 78, reach: 1.05 }];
      rings.forEach((ring, k) => {
        for (let i = 0; i < ring.n; i++) {
          const deg = (i * 360) / ring.n + k * 23 + (rnd() - 0.5) * 18;
          // Held inside the plant's height and its spread: the steeper leaf is the longer one.
          const len = Math.min((h - potH) * (ring.lift > 70 ? 1 : 0.95), (R * ring.reach) / Math.max(0.35, Math.cos((ring.lift * Math.PI) / 180) + 0.28)) * (0.86 + 0.14 * rnd());
          const p = polar(R * 0.07, deg + 90);
          parts.push({ shape: "frond", len, w: len * 0.4, at: vec3(p.x, p.y, potH * 0.9), rotDeg: deg, liftDeg: ring.lift, droopDeg: ring.droop, foldDeg: 16, material: foliageMaterial(k === 2 ? darkened(leaf, 0.14) : k === 0 ? leaf : darkened(leaf, 0.06)) });
        }
      });
      return parts;
    }
  }
}

// ── columns ──────────────────────────────────────────────────────────────────────────────────────

/** A shaft with `count` hollow flutes meeting in sharp edges, `depthMm` deep: (radius, height) up its length.
 *  A skin of its own, with only the points a flute needs; a relief lathe took twenty times as many. */
function fluted(rows: [number, number][], count: number, depthMm: number, material: MaterialRef): Part {
  // Across one flute: its edge, down into the hollow and up again. The edge is there twice, once for each side.
  const HOLLOW: [number, number][] = [[0, 0], [0.16, 0.62], [0.5, 1], [0.84, 0.62], [1, 0]];
  const skin = rows.map(([r, z]) => Array.from({ length: count }, (_, i) => HOLLOW.map(([t, deep]) => ({ ...polar(r - deep * depthMm, ((i + t) * 360) / count), z }))).flat());
  return { shape: "sheet", closed: true, rows: skin, at: O, material };
}

/** A column `w` × `d`, `h` high, in its style. `flat`: its own outline where it is not square or round. */
export function columnOfStyle(style: ColumnStyle | undefined, w: number, d: number, h: number, round: boolean, stone: MaterialRef): Part[] {
  const R = Math.min(w, d) / 2;
  const at = (rows: [number, number][]): Profile => rows.map(([r, z]) => ({ r: r * R, z }));
  const roll = (a: [number, number], b: [number, number], bulge: number, n = 5) => arc(a, b, bulge, n, R);
  switch (style) {
    case "smooth": {
      // A round base of two steps, a plain shaft drawn in a little as it rises, a plain round cap.
      const [foot, cap] = [Math.min(h * 0.07, R * 0.5), Math.min(h * 0.05, R * 0.34)];
      const shaft = Array.from({ length: 9 }, (_, i): [number, number] => [0.74 - 0.09 * (i / 8) ** 1.6, foot + ((h - foot - cap) * i) / 8]);
      return [turnedIn(at(pts([0, 0], [1, 0], [1, foot * 0.45], roll([0.97, foot * 0.45], [0.84, foot * 0.92], 0.35), [0.78, foot * 0.92], shaft, [0.7, h - cap], roll([0.72, h - cap], [0.9, h - cap * 0.5], -0.25), [0.94, h - cap * 0.45], [0.94, h], [0, h])), stone)];
    }
    case "square":
      {
        // Square all the way up: plinth, a step, the shaft, a necking, and a capital stepping out to its slab.
        const unit = Math.min(R, h * 0.16);
        const foot: [number, number][] = [[1, 0.42], [0.9, 0.16], [0.8, 0.1]];
        const head: [number, number][] = [[0.78, 0.08], [0.7, 0.12], [0.8, 0.1], [0.9, 0.12], [1, 0.18]];
        const tall = (rows: [number, number][]) => rows.reduce((t, [, k]) => t + k * unit, 0);
        const rows: [number, number][] = [...foot.map(([k, t]): [number, number] => [k, t * unit]), [0.7, h - tall(foot) - tall(head)], ...head.map(([k, t]): [number, number] => [k, t * unit])];
        let z = 0;
        return rows.map(([k, hh]) => {
          const part: Part = { shape: "box", w: w * k, d: d * k, h: hh, at: vec3(0, 0, z), bevelMm: 4, material: stone };
          z += hh;
          return part;
        });
      }
    case "pedestal": {
      // A display block: a plinth, a body with a sunk panel in every side, a top plate that stands out.
      const [plinth, top] = [Math.min(h * 0.08, 90), Math.min(h * 0.06, 60)];
      if (round) return [turnedIn(at(pts([0, 0], [0.96, 0], [0.96, plinth * 0.7], [0.9, plinth], [0.84, plinth], [0.84, h - top * 1.6], roll([0.84, h - top * 1.6], [0.97, h - top], -0.3), [1, h - top], [1, h - 6], [0.985, h], [0, h])), stone, 56, d / w)];
      const block = (k: number, hh: number, z: number, bevelMm = 4): Part => ({ ...(box(w * k, d * k, hh, vec3(0, 0, z), stone) as Extract<Part, { shape: "box" }>), bevelMm });
      const [bw, bd, z0, z1] = [w * 0.86, d * 0.86, plinth, h - top];
      const parts = [block(0.97, plinth, 0), block(0.86, z1 - z0, z0, 2), block(0.92, top * 0.5, z1 - top * 0.5), block(1, top, z1, 6)];
      // The panel's frame stands out of the body: the wall inside it is what looks sunk.
      const t = 18;
      const m = Math.min(bw, bd) * 0.13;
      const bar = Math.max(16, m * 0.42);
      for (const [len, off, alongX] of [[bw, bd / 2, true], [bd, bw / 2, false]] as [number, number, boolean][])
        for (const s of [-1, 1]) {
          const put = (l: number, hh: number, u: number, z: number) => parts.push({ ...(box(alongX ? l : t, alongX ? t : l, hh, alongX ? vec3(u, s * (off + t / 2 - 1), z) : vec3(s * (off + t / 2 - 1), u, z), stone) as Extract<Part, { shape: "box" }>), bevelMm: 7 });
          const [pw, pz0, pz1] = [len - 2 * m, z0 + m, z1 - top * 0.5 - m];
          if (pw < 4 * bar || pz1 - pz0 < 4 * bar) continue;
          put(pw, bar, 0, pz0);
          put(pw, bar, 0, pz1 - bar);
          for (const e of [-1, 1]) put(bar, pz1 - pz0 - 2 * bar, e * (pw / 2 - bar / 2), pz0 + bar);
        }
      return parts;
    }
    default: {
      // Roman: a square plinth (the footprint), two rolls and a hollow, a shaft of twenty flutes that swells
      // and thins, a ring under a bell, a square slab on top.
      const plinth = Math.min(h * 0.07, R * 0.6);
      const base = plinth + Math.min(h * 0.05, R * 0.42);
      const slab = Math.min(h * 0.03, R * 0.24);
      const bell = h - slab - Math.min(h * 0.055, R * 0.46);
      const b = base - plinth;
      const swell = (t: number) => 0.74 * (1 - 0.14 * t ** 1.8 + 0.02 * Math.sin(Math.PI * t));
      const shaft = Array.from({ length: 7 }, (_, i): [number, number] => [swell(i / 6), base + ((bell - base) * i) / 6]);
      const slabOf = (k: number, hh: number, z: number): Part => ({ ...(box(2 * R * k, 2 * R * k, hh, vec3(0, 0, z), stone) as Extract<Part, { shape: "box" }>), bevelMm: 4 });
      return [
        ...(round ? [turnedIn(at(pts([0, 0], [1, 0], roll([1, 0], [1, plinth * 0.96], 0.12), [0.9, plinth], [0, plinth])), stone)] : [slabOf(1, plinth, 0)]),
        turnedIn(at(pts([0, plinth], roll([0.88, plinth], [0.88, plinth + b * 0.42], 0.42), roll([0.8, plinth + b * 0.46], [0.77, plinth + b * 0.68], -0.25), roll([0.79, plinth + b * 0.7], [0.77, base], 0.42), [0, base])), stone),
        fluted(shaft.map(([r, z]) => [r * R, z]), 20, Math.max(3, R * 0.055), stone),
        turnedIn(at(pts([0, bell - 2], [0.66, bell - 2], roll([0.66, bell], [0.66, bell + (h - bell) * 0.12], 0.5), [0.65, bell + (h - bell) * 0.16], roll([0.65, bell + (h - bell) * 0.2], [0.93, h - slab], -0.2, 8), [0, h - slab])), stone),
        ...(round ? [turnedIn(at(pts([0, h - slab], [0.97, h - slab], [1, h - slab * 0.8], [1, h], [0, h])), stone)] : [slabOf(1, slab, h - slab)]),
      ];
    }
  }
}

// ── fountains ────────────────────────────────────────────────────────────────────────────────────

/** Water in the air, and the painted floor of a basin under it: seen through a hand of water it is what makes
 *  the water blue. */
const SPRAY: MaterialRef = { colour: "#eef7fb", kind: "water", opacity: 0.72 };
const SHEET: MaterialRef = { colour: "#d9ebf2", kind: "water", opacity: 0.26 };
const BASIN_FLOOR = matte("#4d8796");
export const SPOUT_TONE = "#d3e7f0";

/** A thread of water from `a`, thrown out by `reach` along `deg` and falling to `z`. */
function thread(a: Vec3, deg: number, reach: number, rise: number, z: number, r: number): Part {
  const points = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    const p = polar(reach * t, deg);
    // Up by `rise` at its height, then down to the water.
    const drop = a.z - z;
    return vec3(a.x + p.x, a.y + p.y, a.z + 4 * rise * t * (1 - t) - drop * t * t);
  });
  return { shape: "tube", points, r, radii: points.map((_, i) => r * (1 - 0.45 * (i / 8))), radialSegments: 3, tubularSegments: 7, smooth: true, at: O, material: SPRAY };
}
/** A ring where falling water meets the pool. */
const splash = (x: number, y: number, z: number, r: number): Part => ({ shape: "torus", r, tube: Math.max(2, Math.min(9, r * 0.03)), at: vec3(x, y, z), segments: 20, material: SPRAY });

/** A bowl on a stem: its foot where the stem meets it, its lip rolled, water to just under the lip. */
function bowl(r: number, z: number, deep: number, stone: MaterialRef, water: MaterialRef): Part[] {
  return [
    lathe(pts([0.13 * r, z - deep], arc([0.16 * r, z - deep], [0.93 * r, z - deep * 0.22], 0.17, 9), arc([0.95 * r, z - deep * 0.2], [0.97 * r, z], 0.5), [0.9 * r, z], [0.84 * r, z - deep * 0.2], [0, z - deep * 0.45]).map(([x, y]) => ({ r: Math.max(0, x), z: y })), O, stone),
    cyl(r * 0.885, 3, vec3(0, 0, z - deep * 0.13), water, r * 0.885, 40),
  ];
}
/** The water brimming over a lip of `r` at `z`, down to `to`: a thin sheet and the threads in it. */
function brim(r: number, z: number, to: number, threads: number): Part[] {
  const out = r * 0.99;
  const n = 6;
  const profile = Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return { r: out + r * 0.1 * Math.sqrt(t), z: z + 3 - (z + 3 - to) * t };
  }).reverse();
  const falls: Part[] = Array.from({ length: threads }, (_, i) => {
    const deg = (i * 360) / threads + (i % 3) * 3;
    const p = polar(out, deg);
    return thread(vec3(p.x, p.y, z + 3), deg, r * 0.13, 3, to, 4.5 + (i % 3));
  });
  return [{ shape: "lathe", profile, at: O, segments: 48, material: SHEET }, ...falls];
}
/** A turned stem, `r` at its waist, from `z0` to `z1`. */
const stem = (r: number, z0: number, z1: number, stone: MaterialRef): Part => {
  const at = (t: number) => z0 + (z1 - z0) * t;
  return lathe(pts([1.9, at(0)], arc([1.9, at(0)], [1.5, at(0.1)], 0.2, 5, r), [1.05, at(0.16)], arc([1, at(0.2)], [0.8, at(0.72)], 0.14, 5, r), [1.1, at(0.78)], arc([1.15, at(0.8)], [1.15, at(0.88)], 0.5, 5, r), [0.95, at(0.9)], [1.5, at(1)]).map(([x, z]) => ({ r: x * r, z })), O, stone);
};

const BASIN_MM = 350;
const WATER_MM = 300;

/** A fountain `w` × `d`, `h` high. `outline` its footprint, `inner` that pulled in by the wall's thickness. */
export function fountainOfStyle(style: FountainStyle | undefined, o: { w: number; d: number; h: number; round: boolean; outline: Point[][]; inner: Point[][]; stone: MaterialRef; tone?: string }): ItemBuild {
  const { w, d, round, stone } = o;
  const R = Math.min(w, d) / 2;
  const H = Math.max(o.h, BASIN_MM + 100);
  const water: MaterialRef = o.tone ? { ...waterMaterial(), colour: o.tone } : waterMaterial();
  const b = make(stone);
  const glow = (x: number, y: number, z: number, strength = 0.6) => b.emitters.push({ at: vec3(x, y, z), radiusMm: R * 0.1, colour: SPOUT_TONE, strength });
  const jet = (x: number, y: number, z0: number, z1: number, r: number, falls: number) => {
    b.parts.push(cyl(r, z1 - z0, vec3(x, y, z0), SPRAY, r * 0.55, 8));
    for (let i = 0; i < falls; i++) b.parts.push(thread(vec3(x, y, z1 - r), (i * 360) / falls + 17, (z1 - z0) * 0.26, (z1 - z0) * 0.05, z0 + 2, r * 0.42));
  };
  if (style === "bowl") {
    // One great bowl on a foot, brimming over: no basin under it, the water drains at its foot.
    const lip = H * 0.86;
    const deep = Math.min(R * 0.62, H * 0.4);
    const tray = Math.min(70, H * 0.08);
    b.parts.push(lathe(pts([0, 0], [R * 0.9, 0], arc([R * 0.9, 0], [R * 0.9, tray], 0.4), [R * 0.84, tray], [R * 0.82, tray * 0.6], [0, tray * 0.6]).map(([r, z]) => ({ r, z })), O, stone), cyl(R * 0.82, 3, vec3(0, 0, tray * 0.72), water, R * 0.82, 40));
    b.parts.push(stem(R * 0.17, tray * 0.6, lip - deep * 0.94, stone), ...bowl(R * 0.86, lip, deep, stone, water), ...brim(R * 0.845, lip, tray * 0.76, 22));
    jet(0, 0, lip - deep * 0.12, H, Math.max(8, R * 0.03), 8);
    glow(0, 0, H);
    return b;
  }
  // The basin: round, a turned wall with a foot and a rolled rim; any other outline its own wall, with a coping.
  if (round) {
    const [r, t] = [w / 2, Math.max(60, R * 0.08)];
    const wall = pts([r - t, 20], [r - t, BASIN_MM - 24], arc([r - t * 1.08, BASIN_MM - 20], [r - t * 1.08, BASIN_MM], -0.5), arc([r - t * 0.3, BASIN_MM], [r - t * 0.3, BASIN_MM - 52], -0.35), [r - t * 0.36, BASIN_MM - 62], arc([r - t * 0.36, BASIN_MM - 70], [r - t * 0.16, 74], 0.05), [r - 4, 62], [r, 50], [r, 0]).map(([x, z]) => ({ r: x, z }));
    b.parts.push(turnedIn(wall.reverse(), stone, 72, d / w));
  } else o.outline.forEach((ring, i) => b.parts.push({ shape: "extrude", outline: { outline: ring }, holes: [{ outline: o.inner[i] }], h: BASIN_MM, at: O, bevel: { mm: 10, segments: 2 }, material: stone }));
  for (const ring of o.inner) b.parts.push({ shape: "extrude", outline: { outline: ring }, h: 20, at: O, material: BASIN_FLOOR }, { shape: "plane", outline: { outline: ring }, at: vec3(0, 0, WATER_MM), material: water });
  if (style === "jets") {
    const alongX = w >= d;
    const [L, D] = alongX ? [w, d] : [d, w];
    const rows = D >= 1600 ? 2 : 1;
    const k = Math.max(3, Math.round((L * 0.8) / 450));
    for (let i = 0; i < rows * k; i++) {
      const [row, col] = [Math.floor(i / k), i % k];
      const u = -L * 0.4 + (col + 0.5) * ((L * 0.8) / k);
      const v = rows === 1 ? 0 : (row ? 1 : -1) * D * 0.18;
      const [x, y] = alongX ? [u, v] : [v, u];
      // The middle ones throw highest.
      const top = WATER_MM + (H - WATER_MM) * (1 - 0.34 * Math.abs((2 * col) / Math.max(1, k - 1) - 1) ** 1.4);
      b.parts.push(cyl(22, 26, vec3(x, y, WATER_MM - 8), { colour: "#b9bcc0", kind: "metal" }, 14, 12));
      jet(x, y, WATER_MM + 4, top, 13, 9);
      b.parts.push(splash(x, y, WATER_MM + 2, (top - WATER_MM) * 0.25));
      glow(x, y, top, 0.35);
    }
    return b;
  }
  // Bowls one over another, each brimming into the one below: one of them, or three.
  const tiers: [number, number][] = style === "tiered" ? [[0.6, 0.44], [0.4, 0.66], [0.22, 0.84]] : [[0.46, 0.64]];
  let from = WATER_MM - 200;
  let pool = WATER_MM;
  tiers.forEach(([share, up], i) => {
    const [r, z] = [R * share, Math.max(pool + 90, H * up)];
    const deep = Math.min(r * 0.42, (z - pool) * 0.6);
    b.parts.push(stem(Math.max(16, R * 0.085 * (1 - 0.24 * i)), from, z - deep * 0.94, stone), ...bowl(r, z, deep, stone, water), ...brim(r * 0.975, z, pool + 2, Math.max(10, Math.round(r / 26))), splash(0, 0, pool + 2, r * 1.08));
    from = z - deep * 0.5;
    pool = z - deep * 0.13;
  });
  const top = Math.max(pool + 60, H);
  const finial = pool + (top - pool) * (style === "tiered" ? 0.4 : 0.22);
  b.parts.push(stem(Math.max(9, R * 0.034), pool - 20, finial, stone));
  jet(0, 0, finial, top, Math.max(7, R * 0.02), 9);
  glow(0, 0, top);
  return b;
}

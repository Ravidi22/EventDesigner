// CRYSTAL CHANDELIERS EACH TRACED FROM ITS OWN PHOTOGRAPH (docs/decisions/scene-3d.md "Cut crystal and
// gold"). Where ./crystal-arms.ts's Maria Theresa builds a family from its arms and tiers, a piece here has
// its own rings of arms, its own stem and its own drops, told as lines in shares of its radius and height.
//
// PURE. Run: npm run check:scene-gems
import type { ItemBuild } from "./collect";
import { bead, CRYSTAL, cutArm, dishDrops, flame, garland, pear, put, repeat, socket, strand, turned, type ArmedLook, type Kit, type Line } from "./crystal-arms";
import type { ItemContext } from "./item-context";
import { ENVELOPE, bulbThrough, crystalMaterial, metalMaterial } from "./materials";
import { curveOf } from "./renaissance";
import { vec3, type MaterialRef, type Vec3 } from "./types";

type Ring = { line: Line; n: number; turn?: number };
/** Strands off the lowest ring's arms: how far out, how many round, and where their feet hang. */
type Skirt = { r: number; n: number; to: number };
type Spray = { z: number; r: number; n: number };
export interface TracedCrystal {
  rings: readonly Ring[];
  /** A dish's radius, an arm's thickness: shares of the radius. */
  dish: number;
  arm: number;
  column: Line;
  skirt: readonly Skirt[];
  /** The last stone's length, a share of the height. */
  drop: number;
  sleeve: { r: number; h: number; colour?: string };
  flame: number;
  /** A tall shade on each candle: radius (of R) and height (of H). */
  tube?: { r: number; h: number };
  /** Long strings from the top down to every dish of the upper rings. */
  chains?: number;
  /** Thick glass scrolls round the top. */
  crown?: { line: Line; n: number; tip: number };
  sprays?: readonly Spray[];
  /** Strings let down in a cone round the stem, from its head out to the upper arms: top and foot, as [r, z]. */
  cone?: { n: number; from: readonly [number, number]; to: readonly [number, number] };
  /** Arms wound with fine beads, and everything in this smoky glass. */
  smoke?: { arms: string; stones: string };
  /** Small clear chandeliers on the same stem, each arm with a little shade: how high, how far out, how many. */
  minis?: readonly { z: number; r: number; n: number; shade: string }[];
  /** How low the garlands between the dishes hang, of the height; 0 = none. */
  swag: number;
}

const BALLS = (from: number, to: number, steps: number, wide: number): Line =>
  Array.from({ length: steps * 4 + 1 }, (_, i) => {
    const z = from + ((to - from) * i) / (steps * 4);
    const k = Math.floor(i / 4) % 2 ? 0.6 : 1;
    return [[0.022, 0.75 * wide * k, wide * k, 0.7 * wide * k][i % 4], z] as const;
  });

const DARK = "#26262c";
export const TRACED_CRYSTAL: Record<string, TracedCrystal> = {
  // 15612: two wide rings of long arms in smoky glass wound with beads, the upper one level and then up, the lower one
  // over and down; a small clear chandelier with dark shades rides at the top of its stem and another half way, and
  // strings of beads fall in a cone from the one to the arms.
  "black-open": {
    rings: [
      { n: 12, line: [[0.07, 0.19], [0.13, 0.255], [0.22, 0.27], [0.36, 0.215], [0.52, 0.105], [0.68, 0.055], [0.82, 0.07], [0.91, 0.135], [0.925, 0.2]] },
      { n: 8, turn: 15, line: [[0.07, 0.24], [0.17, 0.285], [0.33, 0.292], [0.5, 0.275], [0.64, 0.295], [0.73, 0.36], [0.755, 0.44]] },
    ],
    dish: 0.07, arm: 0.0165, column: [...BALLS(0.13, 0.96, 8, 0.055), [0.01, 1]],
    skirt: [{ r: 0.09, n: 12, to: 0.05 }, { r: 0.42, n: 12, to: 0.09 }, { r: 0.72, n: 12, to: 0 }], drop: 0.022, sleeve: { r: 0.0125, h: 0.03, colour: DARK }, flame: 0.045, swag: 0.06,
    cone: { n: 26, from: [0.085, 0.73], to: [0.33, 0.3] }, smoke: { arms: "#4b4e57", stones: "#ccd1da" },
    minis: [{ z: 0.775, r: 0.33, n: 6, shade: "#3b2426" }, { z: 0.435, r: 0.19, n: 5, shade: "#8d7480" }],
  },
  // 15722: the same bare black arms in a pyramid of three, the candles the brightest thing in it.
  "black-pyramid": {
    rings: [
      { n: 10, line: [[0.07, 0.215], [0.17, 0.25], [0.3, 0.2], [0.47, 0.11], [0.65, 0.085], [0.82, 0.12], [0.91, 0.215]] },
      { n: 6, turn: 18, line: [[0.07, 0.25], [0.16, 0.29], [0.3, 0.262], [0.46, 0.225], [0.6, 0.262], [0.66, 0.37]] },
      { n: 4, turn: 45, line: [[0.06, 0.33], [0.13, 0.37], [0.24, 0.35], [0.34, 0.385], [0.385, 0.53]] },
    ],
    dish: 0.072, arm: 0.0135, column: [...BALLS(0.14, 0.96, 8, 0.055), [0.01, 1]],
    skirt: [{ r: 0.1, n: 10, to: 0.05 }, { r: 0.45, n: 10, to: 0.045 }], drop: 0.026, sleeve: { r: 0.014, h: 0.035, colour: DARK }, flame: 0.055, chains: 8, swag: 0.07,
  },
  // 15614: thick scarlet arms far out, their candles white, thin strings of stones let straight down.
  "scarlet": {
    rings: [
      { n: 16, line: [[0.08, 0.215], [0.18, 0.24], [0.32, 0.205], [0.48, 0.135], [0.65, 0.095], [0.81, 0.11], [0.91, 0.155], [0.935, 0.215]] },
      { n: 12, turn: 11, line: [[0.08, 0.235], [0.17, 0.27], [0.3, 0.258], [0.44, 0.235], [0.57, 0.255], [0.64, 0.3], [0.655, 0.345]] },
      { n: 8, turn: 22, line: [[0.06, 0.29], [0.13, 0.33], [0.22, 0.325], [0.31, 0.34], [0.37, 0.385], [0.385, 0.435]] },
    ],
    dish: 0.07, arm: 0.0185, column: [...BALLS(0.12, 0.97, 9, 0.065), [0.01, 1]],
    skirt: [{ r: 0.1, n: 12, to: 0.045 }, { r: 0.3, n: 16, to: 0.06 }, { r: 0.55, n: 16, to: 0.025 }, { r: 0.8, n: 16, to: 0.035 }], drop: 0.02,
    sleeve: { r: 0.016, h: 0.034, colour: "#fff6e6" }, flame: 0.034, chains: 12, swag: 0.045,
  },
  // 34952: thirty tall lit tubes, standing on heavy clear arms in three steps.
  "tall-tubes": {
    rings: [
      { n: 14, line: [[0.07, 0.24], [0.17, 0.285], [0.3, 0.255], [0.45, 0.145], [0.62, 0.075], [0.78, 0.09], [0.87, 0.17], [0.885, 0.265]] },
      { n: 10, turn: 12, line: [[0.07, 0.27], [0.16, 0.325], [0.28, 0.305], [0.41, 0.24], [0.53, 0.245], [0.6, 0.31], [0.61, 0.385]] },
      { n: 6, turn: 30, line: [[0.06, 0.34], [0.12, 0.39], [0.2, 0.375], [0.28, 0.395], [0.33, 0.45], [0.34, 0.52]] },
    ],
    dish: 0.082, arm: 0.0175, column: [...BALLS(0.13, 0.97, 8, 0.07), [0.01, 1]],
    skirt: [{ r: 0.09, n: 10, to: 0.055 }, { r: 0.36, n: 14, to: 0.05 }, { r: 0.72, n: 14, to: 0.012 }], drop: 0.024,
    sleeve: { r: 0.012, h: 0.02 }, flame: 0.03, tube: { r: 0.074, h: 0.29 }, chains: 10, swag: 0.06,
  },
  // 46179: a small one in full dress: four great scrolls on top, chromed sleeves, large leaf-shaped stones.
  "small-scrolls": {
    rings: [
      { n: 8, line: [[0.07, 0.345], [0.2, 0.375], [0.34, 0.36], [0.5, 0.33], [0.66, 0.335], [0.79, 0.38], [0.85, 0.44], [0.855, 0.47]] },
      { n: 4, turn: 45, line: [[0.06, 0.375], [0.14, 0.43], [0.25, 0.415], [0.38, 0.405], [0.49, 0.45], [0.515, 0.515]] },
    ],
    dish: 0.14, arm: 0.0265, column: [[0.03, 0.3], [0.13, 0.32], [0.16, 0.345], [0.06, 0.37], [0.04, 0.42], [0.085, 0.47], [0.07, 0.52], [0.035, 0.55], [0.09, 0.6], [0.1, 0.63], [0.04, 0.66], [0.03, 0.72], [0.07, 0.755], [0.03, 0.79], [0.02, 0.9], [0.035, 0.975], [0.01, 0.995]],
    skirt: [{ r: 0.12, n: 10, to: 0.045 }, { r: 0.25, n: 16, to: 0.065 }, { r: 0.38, n: 20, to: 0.095 }, { r: 0.52, n: 24, to: 0.13 }, { r: 0.66, n: 24, to: 0.17 }, { r: 0.8, n: 24, to: 0.215 }], drop: 0.06,
    sleeve: { r: 0.0215, h: 0.07, colour: "#5d6168" }, flame: 0.082, swag: 0.06,
    crown: { n: 8, tip: 0.07, line: [[0.03, 0.66], [0.07, 0.76], [0.1, 0.88], [0.17, 0.965], [0.28, 0.98], [0.38, 0.94], [0.415, 0.88]] },
    sprays: [{ z: 0.6, r: 0.32, n: 12 }, { z: 0.72, r: 0.27, n: 12 }],
  },
  // 35091's inside: a bowl of plain arms, dark sleeves, two bursts of twigs hung with leaves up the stem.
  "caged": {
    rings: [{ n: 15, line: [[0.07, 0.175], [0.25, 0.165], [0.45, 0.17], [0.64, 0.2], [0.78, 0.26], [0.86, 0.34], [0.875, 0.41]] }],
    dish: 0.1, arm: 0.013, column: [[0.03, 0.15], [0.14, 0.165], [0.17, 0.19], [0.06, 0.21], [0.05, 0.24], [0.12, 0.29], [0.1, 0.34], [0.035, 0.39], [0.05, 0.43], [0.12, 0.455], [0.04, 0.48], [0.03, 0.55], [0.11, 0.645], [0.05, 0.665], [0.03, 0.72], [0.045, 0.78], [0.12, 0.86], [0.14, 0.875], [0.04, 0.89], [0.02, 0.95], [0.01, 1]],
    skirt: [{ r: 0.16, n: 10, to: 0.065 }, { r: 0.34, n: 15, to: 0.06 }, { r: 0.52, n: 15, to: 0.085 }, { r: 0.7, n: 15, to: 0.125 }, { r: 0.86, n: 15, to: 0.24 }], drop: 0.036,
    sleeve: { r: 0.022, h: 0.085, colour: "#3a342e" }, flame: 0.045, chains: 0, swag: 0.05,
    sprays: [{ z: 0.655, r: 0.43, n: 14 }, { z: 0.88, r: 0.3, n: 12 }],
  },
};

/** A small clear chandelier on another's stem: its cup, a ring of S arms, a little lit shade on each, drops under all. */
function mini(k: Kit, R: number, H: number, m: { z: number; r: number; n: number; shade: string }): void {
  const clear: MaterialRef = { ...crystalMaterial(), glass: "clear-solid", opacity: 0.4, noShadow: true };
  const own: Kit = { ...k, stone: CRYSTAL, drop: undefined };
  const q = m.r * R;
  // One size of drop on them all: every size is one more shape for the browser to keep.
  const pear = R * 0.035;
  const O = vec3(0, 0, 0);
  put(own, "column", turned(curveOf([[0.04, -0.5], [0.2, -0.42], [0.34, -0.25], [0.16, -0.12], [0.12, 0.02], [0.24, 0.12], [0.3, 0.26], [0.1, 0.36], [0.08, 0.6]], 3), q, q, vec3(0, 0, m.z * H), clear, 24, { count: 10, depthMm: q * 0.02 }));
  const path = curveOf([[0.14, -0.05], [0.3, 0.16], [0.5, 0.1], [0.68, -0.1], [0.84, -0.04], [0.88, 0.12]], 4);
  for (let i = 0; i < m.n; i++) {
    const deg = (360 * i) / m.n + 10;
    repeat(own, "arms", `mini:${Math.round(q)}`, { shape: "tube", points: path.map(([r, z]) => vec3(r * q, 0, z * q)), r: q * 0.042, radialSegments: 7, tubularSegments: 24, at: O, material: clear }, vec3(0, 0, m.z * H), deg);
    const e = (deg * Math.PI) / 180;
    const p = vec3(0.88 * q * Math.cos(e), 0.88 * q * Math.sin(e), m.z * H + 0.16 * q);
    repeat(own, "bobeches", `mini-dish:${Math.round(q)}`, turned([[0.1, -0.3], [0.5, -0.1], [1, 0.3], [0.95, 0.34], [0.2, 0.1]], q * 0.15, q * 0.15, O, clear, 20), p);
    put(own, "armShades", turned([[1, 0], [0.62, 1]], q * 0.19, q * 0.36, vec3(p.x, p.y, p.z + q * 0.1), { colour: m.shade, kind: "fabric", twoSided: true, pattern: { kind: "pleats", sizeMm: 9 } }, 24));
    dishDrops(own, p, q * 0.15, 5, pear, deg);
    for (const s of [0.45, 0.7]) strand(own, [[s * q, m.z * H - q * 0.1], [s * q, m.z * H - q * 0.32]], deg, pear);
  }
  for (let i = 0; i < 8; i++) strand(own, [[0.22 * q, m.z * H - q * 0.36], [0.16 * q, m.z * H - q * (0.6 + (i % 2) * 0.12)]], i * 45, pear);
}

/** A traced piece at the row's own size, in its glass. */
export function tracedCrystal(ctx: ItemContext, look: ArmedLook, t: TracedCrystal): ItemBuild {
  const R = Math.min(ctx.widthMm, ctx.depthMm) / 2;
  const H = ctx.heightMm > 0 ? ctx.heightMm : 2 * R;
  const plain = cutArm(look.arms);
  const glass: MaterialRef = t.smoke ? metalMaterial(t.smoke.arms) : plain.kind === "crystal" && plain.glass === "tinted" ? { ...plain, opacity: 0.8 } : plain;
  const own = look.stone("crystal", CRYSTAL);
  const stone: MaterialRef = t.smoke ? { ...own, colour: t.smoke.stones } : own;
  const metal = glass.kind === "metal" ? glass : look.frame.kind === "metal" ? look.frame : metalMaterial("#C0C4C8");
  const b: ItemBuild = { parts: [], material: metal, instanced: [], emitters: [] };
  const k: Kit = { b, stone, bead: Math.max(4.5, R * (t.drop > 0.05 ? 0.014 : 0.0095)) };
  const O = vec3(0, 0, 0);
  const on = (q: number, deg: number, z: number): Vec3 => vec3(q * R * Math.cos((deg * Math.PI) / 180), q * R * Math.sin((deg * Math.PI) / 180), z * H);
  const fine = (n: number) => Math.round(n * 100) / 100;

  const body = curveOf(t.column, 3);
  put(k, "column", turned(body, R, H, O, look.part("column") ?? glass, 28, { count: 12, depthMm: R * 0.005 }));
  put(k, "column", { shape: "cylinder", rTop: R * 0.006, rBottom: R * 0.006, h: H * (0.995 - t.column[0][1]), at: vec3(0, 0, t.column[0][1] * H), segments: 8, material: metal });
  const hub = t.rings[0].line[0][1];
  put(k, "column", turned([[0.02, -0.03], [0.09, -0.027], [0.12, -0.01], [0.12, 0.012], [0.09, 0.022], [0.03, 0.026]], R, H, vec3(0, 0, hub * H), glass, 32));

  const dish = t.dish * R;
  const lamps = t.rings.reduce((s, r) => s + r.n, 0);
  const lit = Math.min(0.75, 16 / lamps);
  const sleeve: MaterialRef = look.part("candles") ?? (t.sleeve.colour ? { colour: t.sleeve.colour, kind: t.sleeve.colour === "#fff6e6" ? "matte" : "gloss" } : look.candles);
  const len = dish * 0.62 * (t.drop > 0.05 ? 1.1 : 1);
  t.rings.forEach((ring, j) => {
    const path = curveOf(ring.line, 4);
    const [q, z] = path[path.length - 1];
    const at: Vec3[] = [];
    for (let i = 0; i < ring.n; i++) {
      const deg = (360 * i) / ring.n + (ring.turn ?? 0);
      repeat(k, "arms", `traced:${fine(R)}:${fine(H)}:${j}:${ring.n}`, { shape: "tube", points: path.map(([r, h]) => vec3(r * R, 0, h * H)), r: t.arm * R, radialSegments: 8, tubularSegments: 30, at: O, material: glass }, O, deg);
      // Wound with two cords of fine beads, which is what glitters on it.
      if (t.smoke) for (const o of [0, Math.PI]) repeat(k, "arms", `wound:${fine(R)}:${fine(H)}:${j}:${o > 0}`, { shape: "tube", points: curveOf(ring.line, 12).map(([r, h], i) => vec3(r * R, Math.cos(i * 0.85 + o) * t.arm * R, h * H + Math.sin(i * 0.85 + o) * t.arm * R)), r: t.arm * R * 0.3, radialSegments: 4, tubularSegments: 150, at: O, material: metalMaterial("#a4a8b2") }, O, deg);
      const p = on(q, deg, z);
      p.z += dish * 0.34;
      at.push(p);
      const top = socket(k, p, dish, { r: t.sleeve.r * R, h: t.sleeve.h * H }, glass, sleeve, look.part("bobeches"));
      if (t.tube) {
        const cloth = look.armShade("tube");
        const shade = cloth.kind === "lit" ? { ...bulbThrough({ ...cloth, twoSided: true }, 0, 0.7 * t.tube.h * H) } : cloth;
        put(k, "armShades", turned([[1, 0], [1, 1]], t.tube.r * R, t.tube.h * H, vec3(p.x, p.y, p.z + dish * 0.2), shade, 24));
        b.emitters.push({ at: vec3(p.x, p.y, p.z + t.tube.h * H * 0.3), radiusMm: t.tube.r * R, colour: ENVELOPE.bulb, strength: lit });
      } else flame(k, top, t.flame * H, lit);
      dishDrops(k, p, dish, lamps > 24 ? 4 : 6, len, deg);
      // A short string off the arm's belly.
      const [cq, cz] = path[Math.round(path.length * 0.62)];
      strand(k, [[cq * R, cz * H - t.arm * R - k.bead], [cq * R, cz * H - t.arm * R - k.bead - H * 0.018]], deg, len);
    }
    at.forEach((a, i) => {
      const c = at[(i + 1) % at.length];
      if (t.swag) garland(k, vec3(a.x, a.y, a.z - dish * 0.1), vec3(c.x, c.y, c.z - dish * 0.1), Math.min(t.swag * H, Math.hypot(a.x - c.x, a.y - c.y) * 0.34));
      if (t.chains && j === t.rings.length - 1) garland(k, on(0.05, (360 * i) / at.length + (ring.turn ?? 0), 0.95), vec3(a.x * 0.96, a.y * 0.96, a.z), H * 0.05);
      // In from the lower rings to the stem.
      if (!t.cone && (j < t.rings.length - 1 || !t.chains)) garland(k, on(0.06, (360 * i) / at.length + (ring.turn ?? 0), z + 0.13), vec3(a.x * 0.93, a.y * 0.93, a.z), H * 0.045);
    });
    if (t.chains && j === t.rings.length - 2) for (let i = 0; i < t.chains; i++) {
      const a = at[Math.floor((i * at.length) / t.chains)];
      garland(k, on(0.045, (360 * i) / t.chains, 0.93), vec3(a.x * 0.96, a.y * 0.96, a.z), H * 0.06);
    }
  });

  if (t.cone) for (let i = 0; i < t.cone.n; i++) {
    const { from, to, n } = t.cone;
    const wide = i % 2 ? 1 : 0.55;
    strand(k, [[from[0] * R, from[1] * H], [(from[0] + (to[0] - from[0]) * wide) * R, to[1] * H]], (360 * i) / n);
  }
  for (const m of t.minis ?? []) mini(k, R, H, m);

  // The strands under the lowest arms, each from the arm (or a string between two) it hangs on.
  const low = curveOf(t.rings[0].line, 6);
  const over = (q: number) => low.reduce((best, c) => (Math.abs(c[0] - q) < Math.abs(best[0] - q) ? c : best))[1];
  for (const s of t.skirt) {
    const from = over(s.r) * H - t.arm * R - k.bead;
    const drop = t.drop * H;
    for (let i = 0; i < s.n; i++) {
      const deg = (360 * i) / s.n;
      const foot = (s.to + (i % 2 ? 0.018 : 0) + (i % 3 ? 0 : 0.008)) * H;
      if (from - foot > drop) strand(k, [[s.r * R, from], [s.r * R, foot + drop]], deg, drop);
      if (t.drop < 0.05 && s.n > t.rings[0].n / 2) garland(k, on(s.r, deg, from / H), on(s.r, deg + 360 / s.n, from / H), H * 0.012);
    }
  }
  // The stem's own last stone.
  const end = t.column[0][1] * H;
  const last = Math.min(t.drop * 1.35, 0.08) * H;
  if (end - last > k.bead * 3) strand(k, [[0, end], [0, last + k.bead]], 0);
  bead(k, vec3(0, 0, last + k.bead), k.bead * 1.6);
  pear(k, vec3(0, 0, last), last * 0.5, last);

  if (t.crown) {
    const line = curveOf(t.crown.line, 3);
    const [tr, tz] = line[line.length - 1];
    for (let i = 0; i < t.crown.n; i++) {
      const deg = (360 * i) / t.crown.n + 15;
      put(k, "crown", { shape: "tube", points: line.map(([q, z]) => on(q, deg, z)), r: t.arm * R * 0.95, radialSegments: 8, tubularSegments: 28, at: O, material: look.part("crown") ?? glass });
      strand(k, [[tr * R, tz * H - k.bead], [tr * R, (tz - 0.05) * H]], deg, t.crown.tip * H);
      strand(k, [[tr * 0.8 * R, tz * H], [tr * 0.8 * R, (tz - 0.09) * H]], deg, t.crown.tip * H * 0.85);
      garland(k, on(tr, deg, tz), on(tr, deg + 360 / t.crown.n, tz), H * 0.05);
      garland(k, on(0.05, deg, 0.9), on(tr * 0.9, deg, tz + 0.05), H * 0.03);
      strand(k, [[0.14 * R, 0.8 * H], [0.16 * R, 0.66 * H]], deg + 30, t.crown.tip * H * 0.8);
    }
  }
  for (const s of t.sprays ?? []) for (let i = 0; i < s.n; i++) {
    const deg = (360 * i) / s.n;
    const long = s.r * (i % 2 ? 1 : 0.78);
    const line = curveOf([[0.04, s.z - 0.01], [long * 0.4, s.z + 0.022], [long * 0.78, s.z + 0.016], [long, s.z - 0.02]], 3);
    put(k, "crown", { shape: "tube", points: line.map(([q, z]) => on(q, deg, z)), r: t.arm * R * 0.5, radialSegments: 6, tubularSegments: 12, at: O, material: look.part("crown") ?? glass });
    strand(k, [[long * R, (s.z - 0.022) * H], [long * R, (s.z - 0.05) * H]], deg, 0.034 * H);
    if (i % 2) strand(k, [[long * 0.55 * R, (s.z + 0.012) * H], [long * 0.55 * R, (s.z - 0.02) * H]], deg, 0.03 * H);
  }
  if (ctx.chainMm && ctx.chainMm > 0) put(k, "chain", { shape: "cylinder", rTop: 7, rBottom: 7, h: ctx.chainMm, at: vec3(0, 0, H), segments: 8, material: look.part("chain") ?? metal });
  return b;
}

/** נברשת קריסטל בכלוב (BAKARA CAGE, 35091): one ring of cut arms low in a tall round birdcage of thin black bars. */
export function crystalCage(ctx: ItemContext, look: ArmedLook): ItemBuild {
  const R = Math.min(ctx.widthMm, ctx.depthMm) / 2;
  const H = ctx.heightMm > 0 ? ctx.heightMm : 4 * R;
  const black = look.frame;
  const inside = tracedCrystal(
    { ...ctx, widthMm: 1.9 * R, depthMm: 1.9 * R, heightMm: 0.9 * H, chainMm: 0 },
    { ...look, frame: metalMaterial("#C0C4C8"), arms: look.part("arms") ?? crystalMaterial("#fff1da"), stone: (piece) => look.stone(piece, { ...CRYSTAL, colour: "#fff3df" }) },
    TRACED_CRYSTAL.caged,
  );
  const up = (p: Vec3): Vec3 => vec3(p.x, p.y, p.z + 0.06 * H);
  const b: ItemBuild = {
    parts: inside.parts.map((p) => ({ ...p, at: up(p.at) })),
    material: black,
    instanced: inside.instanced.map((c) => ({ ...c, at: { ...c.at, at: up(c.at.at) } })),
    emitters: inside.emitters.map((l) => ({ ...l, at: up(l.at) })),
  };
  const k: Kit = { b, stone: CRYSTAL, bead: 5 };
  const wire = Math.max(2.4, R * 0.0055);
  // Straight bars that turn in over the shoulder to the open ring the cage hangs by.
  const line: Line = [[0.985, 0], [0.985, 0.3], [0.985, 0.6], [0.985, 0.86], [0.965, 0.915], [0.87, 0.96], [0.68, 0.985], [0.4, 0.997], [0.12, 1]];
  const path = curveOf(line, 2).map(([q, z]) => vec3(q * R, 0, z * H));
  for (let i = 0; i < 48; i++) repeat(k, "frame", `cage:${Math.round(R)}:${Math.round(H)}`, { shape: "tube", points: path, r: wire, radialSegments: 5, tubularSegments: 24, at: vec3(0, 0, 0), material: black }, vec3(0, 0, 0), 7.5 * i);
  for (const z of [0.008, 0.2, 0.41, 0.62, 0.86]) put(k, "frame", { shape: "lathe", profile: [{ r: 0.985 * R - 2, z: 0 }, { r: 0.985 * R + 3, z: 0 }, { r: 0.985 * R + 3, z: H * 0.009 }, { r: 0.985 * R - 2, z: H * 0.009 }, { r: 0.985 * R - 2, z: 0 }], at: vec3(0, 0, z * H - H * 0.0045), segments: 64, material: black });
  put(k, "crown", { shape: "cylinder", rTop: 0.13 * R, rBottom: 0.13 * R, h: H * 0.008, at: vec3(0, 0, H * 0.992), segments: 24, material: black });
  put(k, "frame", { shape: "cylinder", rTop: wire, rBottom: wire, h: 0.08 * H, at: vec3(0, 0, 0.915 * H), segments: 6, material: black });
  if (ctx.chainMm && ctx.chainMm > 0) put(k, "chain", { shape: "cylinder", rTop: 7, rBottom: 7, h: ctx.chainMm, at: vec3(0, 0, H), segments: 8, material: look.part("chain") ?? black });
  return b;
}


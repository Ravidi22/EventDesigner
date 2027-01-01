// WIRE CAGES, each in the outline of its own photo: a bottle, a baluster over a globe, a pagoda of hollow tiers, a
// starburst of wire discs, a workman's lamp — and the ones wound with ivy and blossom.
// Long form: docs/decisions/scene-3d.md "A surface has a craft".
//
// PURE — no three. Run: npm run check:scene-craft
import type { ItemBuild } from "./collect";
import { hoop, wires, type Point2 } from "./crystal-skin";
import { seededBy } from "./craft";
import { cluster, ivyLeaf, ivyVine, lay, strand } from "./hung-flowers";
import { ENVELOPE, metalMaterial } from "./materials";
import { rod } from "./cage";
import { addChain, addEdisonBulb, BLACK_M, cyl, lathe, polar, sphere, torus, tubePart } from "./pendant-kit";
import { outline, radiusAt, type ShadeRecipe } from "./woven-shades";
import { tint } from "./pattern";
import { type MaterialRef, tagged, vec3, type Vec3 } from "./types";

const ORIGIN = vec3(0, 0, 0);
/** Powder-coated wire in the row's own colour. */
const coated = (tone: string): MaterialRef => ({ colour: tone, kind: "gloss" });
/** Coated wire round its own lamp: what the eye sees is the lamp's copper on it. */
const warmed = (tone: string): MaterialRef => ({ colour: tint(tone, "#b86f34", parseInt(tone.slice(3, 5), 16) > 0x80 ? 0.75 : 0.28), kind: "gloss", shine: "satin" });
const glowAt = (b: ItemBuild, z: number, r: number, strength = 1) => b.emitters.push({ at: vec3(0, 0, z), radiusMm: r, colour: ENVELOPE.bulb, strength });
/** A cloth cylinder lit from inside, in the belly of a cage. */
const clothCore = (b: ItemBuild, r: number, z0: number, z1: number) => {
  b.parts.push(tagged("shade.inside", lathe([{ r, z: 0 }, { r, z: z1 - z0 }], vec3(0, 0, z0), { colour: "#fff0d2", kind: "lit", twoSided: true }, { segments: 40 })));
  for (const z of [z0, z1]) b.parts.push(tagged("frame", torus(r, 2, vec3(0, 0, z), coated("#e8dcc4"), { segments: 36 })));
  glowAt(b, (z0 + z1) / 2, r * 2.4, 1.1);
};
type Trace = readonly (readonly [number, number])[];
const cage = (trace: Trace, count: number, mmOf: (R: number) => number, rings: readonly number[], inside: (b: ItemBuild, R: number, H: number) => void, neckAt = 1): ShadeRecipe => (b, { R, H, chainMm, tone }) => {
  const m = warmed(tone);
  const line = outline(trace, R, H, 5);
  // Above its lamp the wire is out of the light: slate, not copper.
  const cool: MaterialRef = { colour: tint(tone, "#4d4b54", 0.82), kind: "gloss", shine: "satin" };
  const [lit, neck] = [line.filter((p) => p.z <= neckAt * H + 0.5), line.filter((p) => p.z >= neckAt * H - 0.5)];
  wires(b, lit, ORIGIN, { count, mm: mmOf(R), material: m, piece: "globes" });
  if (neck.length > 1) wires(b, [lit[lit.length - 1], ...neck], ORIGIN, { count, mm: mmOf(R), material: cool, piece: "globes" });
  for (const z of rings) b.parts.push(hoop(radiusAt(line, z * H), mmOf(R) * 1.3, vec3(0, 0, z * H), z > neckAt ? cool : m));
  inside(b, R, H);
  addChain(b, H, chainMm, m, 4);
};

const FOX: Trace = [[0.5, 0], [0.83, 0.06], [1, 0.18], [0.87, 0.29], [0.45, 0.355], [0.18, 0.385], [0.36, 0.44], [0.47, 0.5], [0.34, 0.56], [0.15, 0.605], [0.22, 0.68], [0.26, 0.76], [0.2, 0.86], [0.16, 0.91], [0.3, 0.945], [0.28, 0.98], [0.1, 1]];
const RAPHAEL: Trace = [[0.62, 0], [0.88, 0.045], [1, 0.15], [0.93, 0.25], [0.65, 0.35], [0.24, 0.45], [0.2, 0.49], [0.46, 0.55], [0.26, 0.6], [0.54, 0.66], [0.32, 0.715], [0.19, 0.765], [0.22, 0.8], [0.46, 0.855], [0.3, 0.9], [0.25, 0.93], [0.34, 0.965], [0.16, 1]];
const LOPEZ: Trace = [[1, 0.02], [0.92, 0.055], [0.8, 0.17], [0.73, 0.32], [0.76, 0.43], [0.92, 0.535], [0.94, 0.56], [0.76, 0.585], [0.55, 0.61], [0.53, 0.655], [0.46, 0.685], [0.2, 0.72], [0.15, 0.75], [0.34, 0.8], [0.22, 0.86], [0.16, 0.92], [0.11, 1]];
const SAMANTHA: Trace = [[0.35, 0], [0.72, 0.035], [1, 0.155], [0.9, 0.27], [0.5, 0.36], [0.2, 0.41], [0.31, 0.47], [0.18, 0.53], [0.29, 0.595], [0.15, 0.66], [0.23, 0.72], [0.12, 0.785], [0.1, 0.9]];

/** Black hoops of flat iron with bars that run hollow between them (34909). */
const pagoda: ShadeRecipe = (b, { R, H, chainMm }) => {
  const m = metalMaterial("#1c1b1c");
  const lines: Trace[] = [
    [[0.46, 0.01], [0.5, 0.08], [0.62, 0.16], [0.82, 0.22], [1, 0.25]],
    [[1, 0.27], [0.76, 0.33], [0.58, 0.43], [0.53, 0.52], [0.55, 0.6]],
    [[0.55, 0.61], [0.64, 0.68], [0.78, 0.74], [0.91, 0.775]],
    [[0.91, 0.79], [0.62, 0.84], [0.44, 0.91], [0.35, 1]],
  ];
  for (const t of lines) wires(b, outline(t, R, H, 4), ORIGIN, { count: 44, mm: R * 0.0125, material: m, piece: "globes" });
  const flat = (r: number, z: number, h: number) => b.parts.push(tagged("frame", lathe([{ r: r * R, z: 0 }, { r: r * R + 3, z: 0 }, { r: r * R + 3, z: h * H }, { r: r * R, z: h * H }, { r: r * R, z: 0 }], vec3(0, 0, z * H), { ...m, twoSided: true }, { segments: 56 })));
  for (const [r, z, h] of [[0.46, 0, 0.025], [1, 0.248, 0.027], [0.55, 0.595, 0.018], [0.91, 0.77, 0.027], [0.35, 0.975, 0.025]] as const) flat(r, z, h);
  b.parts.push(tagged("frame", rod(vec3(-R * 0.35, 0, H * 0.99), vec3(R * 0.35, 0, H * 0.99), 4, m, 6)));
  b.parts.push(tagged("chain", cyl(3, H * 0.34, vec3(0, 0, H * 0.65), BLACK_M, 3, 6)));
  addEdisonBulb(b, 0, 0, H * 0.67, R * 0.24, BLACK_M, true);
  addChain(b, H, chainMm, BLACK_M, 5);
};

/** White strap hoops: a dome, a belly and a funnel of wire between them (34911). */
const pear: ShadeRecipe = (b, { R, H, chainMm, tone }) => {
  const m = coated(tone);
  const dome: Trace = [[1, 0.68], [0.93, 0.78], [0.76, 0.88], [0.55, 0.95], [0.34, 1]];
  const belly: Trace = [[0.8, 0.29], [0.93, 0.38], [1, 0.5], [1, 0.68]];
  const funnel: Trace = [[0.14, 0], [0.18, 0.09], [0.32, 0.17], [0.56, 0.235], [0.8, 0.275]];
  for (const s of [-1, 1]) wires(b, outline(dome, R, H, 4), ORIGIN, { count: 18, mm: R * 0.009, material: m, piece: "globes", swirlDeg: s * 26 });
  wires(b, outline(belly, R, H, 4), ORIGIN, { count: 34, mm: R * 0.009, material: m, piece: "globes" });
  wires(b, outline(funnel, R, H, 4), ORIGIN, { count: 40, mm: R * 0.009, material: m, piece: "globes" });
  for (const [r, z, h] of [[1, 0.66, 0.05], [0.99, 0.46, 0.022], [0.8, 0.265, 0.05], [0.14, 0, 0.02], [0.34, 0.975, 0.025], [0.72, 0.885, 0.018]] as const) {
    b.parts.push(tagged("frame", lathe([{ r: r * R, z: 0 }, { r: r * R + 4, z: 0 }, { r: r * R + 4, z: h * H }, { r: r * R, z: h * H }, { r: r * R, z: 0 }], vec3(0, 0, z * H), { ...m, twoSided: true }, { segments: 64 })));
    if (h > 0.04)
      for (let i = 0; i < 10; i++) {
        const p = polar(r * R + 5, i * 36 + 9);
        b.parts.push(tagged("frame", sphere(5, vec3(p.x, p.y, (z + h / 2) * H), metalMaterial("#b9bcc0"), 8)));
      }
  }
  b.parts.push(tagged("chain", cyl(4, H * 0.32, vec3(0, 0, H * 0.67), m, 4, 6)));
  addEdisonBulb(b, 0, 0, H * 0.69, R * 0.17, BLACK_M, true);
  addChain(b, H, chainMm, m, 5);
};

/** The workman's lamp (16694): straight wires from a black socket out to a tied ring, loops closed over its end, a
 *  hook to hang it by. */
const workLamp: ShadeRecipe = (b, { R, H, chainMm }) => {
  const m = metalMaterial("#4a4542");
  wires(b, outline([[1, 0.3], [0.4, 0.8]], R, H, 2), ORIGIN, { count: 12, mm: 2.2, material: m, piece: "globes" });
  for (const [z, r] of [[0.3, 1], [0.285, 1.0], [0.8, 0.4]] as const) b.parts.push(tagged("frame", torus(R * r, 2.4, vec3(0, 0, H * z), m, { segments: 40 })));
  for (let i = 0; i < 12; i++) {
    const p = polar(R, i * 30);
    for (const d of [-3, 0, 3]) b.parts.push(tagged("frame", torus(5, 1.3, vec3(p.x, p.y, H * 0.292 + d), m, { tiltDeg: 70, rotDeg: i * 30, segments: 8 })));
  }
  for (let i = 0; i < 3; i++) {
    const a = i * 60;
    const at = (r: number, z: number) => {
      const p = polar(R * Math.abs(r), r < 0 ? a + 180 : a);
      return vec3(p.x, p.y, H * z);
    };
    b.parts.push(tagged("globes", tubePart([at(1, 0.3), at(0.98, 0.19), at(0.7, 0.1), at(0.25, 0.065), at(-0.25, 0.065), at(-0.7, 0.1), at(-0.98, 0.19), at(-1, 0.3)], 2.2, ORIGIN, m)));
  }
  b.parts.push(tagged("frame", tubePart([vec3(0, 0, H * 0.065), vec3(0, 0, H * 0.04), vec3(R * 0.12, 0, H * 0.012), vec3(R * 0.24, 0, H * 0.02), vec3(R * 0.26, 0, H * 0.05)], 2.2, ORIGIN, m)));
  const bake: MaterialRef = { colour: "#17171a", kind: "gloss" };
  b.parts.push(tagged("frame", lathe([[0.44, 0.78], [0.46, 0.79], [0.46, 0.84], [0.38, 0.85], [0.38, 0.93], [0.3, 0.95], [0.14, 0.965], [0.12, 1]].map(([r, z]) => ({ r: r * R, z: z * H })), ORIGIN, bake, { segments: 24 })));
  addEdisonBulb(b, 0, 0, H * 0.84, R * 0.36, bake);
  addChain(b, H, chainMm, BLACK_M, 4);
};

/** Discs and cones of fine gold wire about one middle, candle bulbs stood in it (42693). */
const starburst: ShadeRecipe = (b, { R, H, chainMm }) => {
  const m = metalMaterial("#c8983f");
  const fan = (r0: number, z0: number, r1: number, z1: number, n: number, sag = 0) => {
    const line: Point2[] = [0, 0.5, 1].map((t) => ({ r: R * (r0 + (r1 - r0) * t), z: H * (z0 + (z1 - z0) * t - sag * 4 * t * (1 - t)) }));
    wires(b, line, ORIGIN, { count: n, mm: 1.7, material: m, piece: "globes" });
    b.parts.push(hoop(R * r1, 2.6, vec3(0, 0, H * z1), m));
  };
  fan(0.08, 0.6, 1, 0.8, 84, 0.03);
  fan(0.08, 0.57, 0.97, 0.47, 84, -0.04);
  fan(0.08, 0.54, 0.6, 0.27, 64);
  fan(0.08, 0.52, 0.42, 0.12, 52);
  fan(0.07, 0.5, 0.3, 0, 44);
  b.parts.push(tagged("frame", lathe([{ r: R * 0.03, z: 0 }, { r: R * 0.1, z: H * 0.03 }, { r: R * 0.1, z: H * 0.1 }, { r: R * 0.03, z: H * 0.14 }], vec3(0, 0, H * 0.5), m, { segments: 28 })));
  const flame = (at: Vec3, tip: Vec3) => {
    b.parts.push(tagged("bulb", tubePart([at, vec3((at.x + tip.x) / 2, (at.y + tip.y) / 2, (at.z + tip.z) / 2), tip], 8, ORIGIN, { colour: "#ffd9a0", kind: "emissive" }, { radii: [6, 11, 1.5], radialSegments: 8, tubularSegments: 8 })));
  };
  for (let i = 0; i < 6; i++) {
    const [p, q] = [polar(R * 0.1, i * 60), polar(R * 0.26, i * 60)];
    b.parts.push(tagged("frame", rod(vec3(0, 0, H * 0.58), vec3(p.x * 1.2, p.y * 1.2, H * 0.62), 6, m, 8)));
    flame(vec3(p.x * 1.2, p.y * 1.2, H * 0.62), vec3(q.x, q.y, H * 0.68));
  }
  for (let i = 0; i < 4; i++) {
    const p = polar(R * 0.07, i * 90 + 45);
    b.parts.push(tagged("candles", cyl(7, H * 0.12, vec3(p.x, p.y, H * 0.64), m, 7, 8)));
    flame(vec3(p.x, p.y, H * 0.76), vec3(p.x, p.y, H * 0.86));
  }
  addEdisonBulb(b, 0, 0, H * 0.5, 34, m);
  glowAt(b, H * 0.62, R * 0.8, 1.3);
  // It hangs by a thick rope.
  const rope = (z0: number, z1: number) => b.parts.push(tagged("chain", tubePart([vec3(0, 0, z0), vec3(0, 0, (z0 + z1) / 2), vec3(0, 0, z1)], 11, ORIGIN, { colour: "#a5875c", kind: "matte", pattern: { kind: "weave", style: "rope", sizeMm: 14 } }, { radialSegments: 10 })));
  rope(H * 0.64, H + (chainMm ?? 0));
};

/** A rose-gold cage of triangles under ivy, white blossom falling off it (34929). */
const ivyGem: ShadeRecipe = (b, { R, H, chainMm }) => {
  const m = metalMaterial("#b8745c");
  const c = H * 0.56;
  const s = Math.min(R, H * 0.44);
  // An icosahedron, its edges in wire.
  const ring = (z: number, r: number, turn: number) => Array.from({ length: 5 }, (_, i) => {
    const p = polar(r, i * 72 + turn);
    return vec3(p.x, p.y, c + z);
  });
  const [up, low] = [ring(s * 0.447, s * 0.894, 0), ring(-s * 0.447, s * 0.894, 36)];
  const [top, foot] = [vec3(0, 0, c + s), vec3(0, 0, c - s)];
  const edges: [Vec3, Vec3][] = [];
  for (let i = 0; i < 5; i++) edges.push([top, up[i]], [up[i], up[(i + 1) % 5]], [up[i], low[i]], [up[(i + 1) % 5], low[i]], [low[i], low[(i + 1) % 5]], [low[i], foot]);
  for (const [p, q] of edges) b.parts.push(tagged("globes", rod(p, q, 3.5, m, 6)));
  const rnd = seededBy(34929);
  const leaves = ["#4a5a26", "#6b6a2c", "#7a4a22", "#35471f"].flatMap((k) => [ivyLeaf(R * 0.17, k), ivyLeaf(R * 0.13, k)]);
  edges.forEach(([p, q], i) => {
    if (i % 6 === 5) return;
    ivyVine(b, [p, vec3((p.x + q.x) / 2 * 1.06, (p.y + q.y) / 2 * 1.06, (p.z + q.z) / 2 + 6), q], leaves, R * 0.085, 100 + i);
  });
  const white = [0, 1, 2].map((k) => cluster(R * 0.095, R * 0.15, 8, k ? "#f4ecdc" : "#fffaf0", k));
  const tip = cluster(R * 0.07, R * 0.22, 7, "#f0e6d2", 9, true);
  for (let i = 0; i < 9; i++) {
    const p = i < 5 ? up[i] : low[i - 5];
    const len = Math.min(p.z - R * 0.2, H * (0.35 + rnd() * 0.35));
    strand(b, [vec3(p.x * 1.04, p.y * 1.04, p.z), vec3(p.x * 1.12, p.y * 1.12, p.z - len * 0.5), vec3(p.x * 1.08, p.y * 1.08, p.z - len)], white, tip, R * 0.13, i);
  }
  addEdisonBulb(b, 0, 0, c + s * 0.62, R * 0.24, BLACK_M, true);
  b.parts.push(tagged("chain", cyl(2.5, H - c - s * 0.6, vec3(0, 0, c + s * 0.6), BLACK_M, 2.5, 6)));
  addChain(b, H, chainMm, BLACK_M, 3);
};

/** A ceiling of ivy (34930): a tangle of leaves on its hoops, trails off it, gold drops and globes of wire with a lamp
 *  in each at their own heights. */
const ivyCeiling: ShadeRecipe = (b, { R, H, chainMm }) => {
  const rnd = seededBy(34930);
  const z = H * 0.88;
  const green = metalMaterial("#31431f");
  for (const r of [0.96, 0.66, 0.34]) b.parts.push(tagged("frame", torus(R * r, 22, vec3(0, 0, z), green, { segments: 56 })));
  for (let i = 0; i < 6; i++) {
    const [p, q] = [polar(R * 0.96, i * 30), polar(R * 0.96, i * 30 + 180)];
    b.parts.push(tagged("frame", rod(vec3(p.x, p.y, z), vec3(q.x, q.y, z), 14, green, 6)));
  }
  const leaves = ["#4f7030", "#6f9040", "#3a5626", "#8aa654"].flatMap((k) => [ivyLeaf(R * 0.075, k), ivyLeaf(R * 0.055, k)]);
  for (let i = 0; i < 1500; i++) {
    const r = R * Math.sqrt((i + 0.5) / 1500);
    const p = polar(r, i * 137.508);
    lay(b, leaves[Math.floor(rnd() * leaves.length)], vec3(p.x, p.y, z + (rnd() - 0.35) * H * 0.09), rnd() * 360);
  }
  for (let i = 0; i < 46; i++) {
    const p = polar(R * (0.2 + rnd() * 0.78), rnd() * 360);
    const len = H * (0.1 + rnd() * 0.24);
    ivyVine(b, [vec3(p.x, p.y, z), vec3(p.x + 30, p.y + 10, z - len * 0.5), vec3(p.x - 10, p.y + 40, z - len)], leaves, R * 0.05, 300 + i);
  }
  const gold = metalMaterial("#cfa03c");
  const DROP: Trace = [[0.72, 0], [0.92, 0.16], [1, 0.36], [0.9, 0.58], [0.62, 0.78], [0.26, 0.93], [0.08, 1]];
  const GLOBE: Trace = [[0.55, 0], [0.9, 0.18], [1, 0.45], [0.85, 0.74], [0.45, 0.94], [0.1, 1]];
  for (let i = 0; i < 12; i++) {
    const p = polar(i < 4 ? R * 0.3 : R * 0.72, i < 4 ? i * 90 + 20 : (i - 4) * 45);
    const [r, h] = i % 3 ? [R * 0.13, R * 0.32] : [R * 0.12, R * 0.22];
    const z0 = H * (0.06 + ((i * 5) % 12) * 0.036);
    const at = vec3(Math.round(p.x), Math.round(p.y), Math.round(z0));
    const line = outline(i % 3 ? DROP : GLOBE, r, h, 4);
    wires(b, line, at, { count: 22, mm: 4, material: gold, piece: "globes" });
    b.parts.push(tagged("frame", torus(line[0].r, 7, at, metalMaterial("#6a5220"), { segments: 36 })));
    b.parts.push(tagged("chain", cyl(4, z - z0 - h, vec3(at.x, at.y, z0 + h), BLACK_M, 4, 6)));
    addEdisonBulb(b, at.x, at.y, z0 + h * 0.92, r * 0.42, BLACK_M, true);
  }
  addChain(b, H * 0.9, chainMm, BLACK_M, 8);
};

export const WIRE_CAGES: Record<string, ShadeRecipe> = {
  "gem-cage/fox": cage(FOX, 24, (R) => R * 0.022, [0.005, 0.385, 0.605], (b, R, H) => clothCore(b, R * 0.56, H * 0.02, H * 0.3)),
  "gem-cage/raphael": cage(RAPHAEL, 24, (R) => R * 0.015, [0.005, 0.47, 0.6, 0.765], (b, R, H) => clothCore(b, R * 0.6, H * 0.01, H * 0.33), 0.47),
  "gem-cage/lopez": cage(LOPEZ, 30, (R) => R * 0.013, [0.055, 0.745, 0.995], (b, R, H) => addEdisonBulb(b, 0, 0, H * 0.69, R * 0.26, metalMaterial("#a8793c"))),
  "gem-cage/samantha": (b, room) => {
    cage(SAMANTHA, 30, (R) => R * 0.013, [0.005, 0.41, 0.53, 0.66], (c, R, H) => addEdisonBulb(c, 0, 0, H * 0.39, R * 0.19, BLACK_M), 0.41)(b, room);
    b.parts.push(tagged("frame", lathe([{ r: room.R * 0.1, z: 0 }, { r: room.R * 0.1, z: room.H * 0.08 }, { r: 4, z: room.H * 0.1 }], vec3(0, 0, room.H * 0.9), coated(room.tone), { segments: 20 })));
  },
  "gem-cage/pagoda-badi": pagoda,
  "gem-cage/pear-tier": pear,
  "gem-cage/shelter-work": workLamp,
  "gem-cage/flower-gem": ivyGem,
  "starburst-discs/": starburst,
  "jungle-cages/": ivyCeiling,
};

// CLOTH SHADES that are sewn: gores of linen between piped ribs, a scalloped hem, thread by thread fringe, knife
// pleats, boxes of panels in a dark frame. The outline of each is read off its photo.
// Long form: docs/decisions/scene-3d.md "A surface has a craft".
//
// PURE — no three. Run: npm run check:scene-craft
import type { ItemBuild } from "./collect";
import { rod } from "./cage";
import { hoop, WIRE_KEY, wires, type Point2 } from "./crystal-skin";
import { seededBy } from "./craft";
import { bulbThrough, ENVELOPE, metalMaterial } from "./materials";
import { fittedPart, tint } from "./pattern";
import { addChain, addEdisonBulb, BLACK_M, BRASS_M, cyl, lathe, polar, sphere, torus, tubePart } from "./pendant-kit";
import { outline, radiusAt, type ShadeRecipe } from "./woven-shades";
import { type MaterialRef, type Part, type ScenePattern, tagged, vec3, type Vec3 } from "./types";

const ORIGIN = vec3(0, 0, 0);
type Trace = readonly (readonly [number, number])[];
const rad = (d: number) => (d * Math.PI) / 180;
const thread = (colour: string): MaterialRef => ({ colour, kind: "matte", twoSided: true, hung: true });
const glowAt = (b: ItemBuild, z: number, r: number, strength = 1) => b.emitters.push({ at: vec3(0, 0, z), radiusMm: r, colour: ENVELOPE.bulb, strength });
/** Linen: slubbed and fine. */
const LINEN: ScenePattern = { kind: "linen", fine: true };

/** Fringe, in hanks: each hank a handful of single threads of slightly different length and lean, laid along a line
 *  of points (closed when its first and last meet). A ribbon of cloth never read as fringe. */
export function fringe(b: ItemBuild, line: readonly Vec3[], len: number, colour: string, opts: { hankMm?: number; threads?: number; piece?: string; seed?: number; material?: MaterialRef } = {}): void {
  const hank = opts.hankMm ?? 26;
  const n = opts.threads ?? 9;
  const m = opts.material ?? thread(colour);
  const hanks = [0, 1, 2].map((k) => {
    const rnd = seededBy((opts.seed ?? 1) * 7 + k);
    const parts: Part[] = Array.from({ length: n }, (_, i) => {
      const u = ((i + 0.5) / n - 0.5) * hank;
      const w = (hank / n) * 0.43;
      const [lean, out, l] = [(rnd() - 0.5) * hank * 0.3, (rnd() - 0.5) * 7, len * (0.94 + rnd() * 0.07)];
      return tagged(opts.piece ?? "fringe", { shape: "sheet", facing: "own", rows: [[vec3(out * 0.3, u - w, 0), vec3(out * 0.3, u + w, 0)], [vec3(out, u + lean - w, -l), vec3(out, u + lean + w, -l)]], at: ORIGIN, material: m } as Part);
    });
    return { key: `${WIRE_KEY}hank-${colour}-${Math.round(len)}-${hank}-${n}-${opts.seed ?? 1}-${k}`, parts };
  });
  let carry = hank / 2;
  let j = 0;
  for (let i = 1; i < line.length; i++) {
    const [p, q] = [line[i - 1], line[i]];
    const run = Math.hypot(q.x - p.x, q.y - p.y);
    const turn = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI - 90;
    for (; carry < run; carry += hank) {
      const t = carry / run;
      const h = hanks[j++ % 3];
      b.instanced.push({ ...h, material: m, tag: { type: "item" }, castShadow: false, fine: true, at: { at: vec3(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t, p.z + (q.z - p.z) * t), rotationDeg: Math.round(turn * 10) / 10 } });
    }
    carry -= run;
  }
}
/** A round of points at a height that may dip with the angle. */
const round = (r: number, zAt: (deg: number) => number, n = 96, turn = 0): Vec3[] => Array.from({ length: n + 1 }, (_, i) => {
  const a = (i / n) * 360 + turn;
  const p = polar(r, a);
  return vec3(p.x, p.y, zAt(a));
});

interface Gored {
  trace: Trace;
  gores: number;
  colours: readonly string[];
  /** Scallops round the hem and how far each hangs below its ribs, a share of the height. */
  scallops: number;
  dip: number;
  /** How far a gore bows out between its ribs (+) or is drawn flat (−), a share of the width there. */
  bow?: number;
  pattern?: ScenePattern;
}
/** A shade sewn of gores: returns the height of its hem at an angle. */
function gored(b: ItemBuild, R: number, H: number, g: Gored): { hem: (deg: number) => number; line: Point2[] } {
  const line = outline(g.trace, R, H, 5);
  const [z0, z1] = [line[0].z, line[line.length - 1].z];
  const step = 360 / g.scallops;
  const hem = (deg: number) => z0 - g.dip * H * Math.sin((((deg % step) + step) % step) / step * Math.PI);
  const across = Math.max(2, Math.round(48 / g.gores));
  const own = 360 / g.gores;
  const rib = 360 / g.scallops;
  g.colours.forEach((colour, c) => {
    const material = bulbThrough({ colour, kind: "lit", twoSided: true, ...(g.pattern ? { pattern: g.pattern } : {}) }, z0, z1);
    for (let i = c; i < g.gores; i += g.colours.length) {
      const rows = line.map((p, k) =>
        Array.from({ length: across + 1 }, (_, u) => {
          const a = (i + u / across) * own;
          const inRib = (((a % rib) + rib) % rib) / rib;
          const r = p.r * (1 + (g.bow ?? 0) * Math.sin(inRib * Math.PI));
          const t = (p.z - z0) / (z1 - z0);
          const q = polar(r, a);
          return vec3(q.x, q.y, k === 0 ? hem(a) : p.z + (hem(a) - z0) * Math.max(0, 1 - t * 4));
        }),
      );
      b.parts.push(tagged("globes", { shape: "sheet", facing: "own", rows, at: ORIGIN, material } as Part));
    }
  });
  return { hem, line };
}
const piping = (b: ItemBuild, line: readonly Point2[], count: number, mm: number, colour: string) => wires(b, line.map((p) => ({ r: p.r + mm * 0.3, z: p.z })), ORIGIN, { count, mm, material: { colour, kind: "matte" }, piece: "trim" });
const cordRound = (b: ItemBuild, r: number, zAt: (d: number) => number, mm: number, colour: string) => b.parts.push(tagged("trim", tubePart(round(r, zAt, 96).slice(0, -1), mm, ORIGIN, { colour, kind: "matte", pattern: { kind: "weave", style: "rope", sizeMm: Math.max(4, mm * 1.6) } }, { closed: true, radialSegments: 6, tubularSegments: 144 })));
const crown = (b: ItemBuild, z: number, r: number, chainMm: number | undefined) => {
  b.parts.push(tagged("frame", lathe([{ r, z: -r * 0.2 }, { r, z: 0 }, { r: r * 0.55, z: r * 0.5 }, { r: r * 0.2, z: r * 0.9 }, { r: 3, z: r }], vec3(0, 0, z), BRASS_M, { segments: 24 })));
  addChain(b, z + r * 0.9, chainMm, BRASS_M, 7);
};
const lampIn = (b: ItemBuild, z: number, R: number) => {
  b.parts.push(tagged("bulb", sphere(R * 0.11, vec3(0, 0, z), { colour: "#ffe2b0", kind: "emissive" }, 14)));
  b.parts.push(tagged("frame", cyl(R * 0.045, R * 0.2, vec3(0, 0, z + R * 0.08), BLACK_M)));
  glowAt(b, z, R * 1.1, 1);
};

const BLACK = "#1b191a";
const CREAM = "#efdfbd";

/** A linen dome, black ribs, black fringe over cream (46328). */
const noma: ShadeRecipe = (b, { R, H, chainMm }) => {
  const { hem, line } = gored(b, R, H, { trace: [[0.98, 0.5], [0.95, 0.62], [0.85, 0.76], [0.66, 0.89], [0.38, 0.975], [0.07, 1]], gores: 8, colours: ["#e6cb96"], scallops: 8, dip: 0.05, bow: -0.015, pattern: LINEN });
  piping(b, line, 8, R * 0.013, BLACK);
  const r = line[0].r;
  for (const d of [0, 1]) cordRound(b, r * (1 + d * 0.006), (a) => hem(a) - d * R * 0.03, R * 0.018, BLACK);
  fringe(b, round(r * 1.012, (a) => hem(a) - R * 0.03), H * 0.25, BLACK, { hankMm: 24, seed: 1 });
  fringe(b, round(r * 0.985, (a) => hem(a) - R * 0.03), H * 0.42, CREAM, { hankMm: 24, seed: 2 });
  lampIn(b, H * 0.62, R);
  crown(b, H, R * 0.07, chainMm);
};
/** The pinched one (46329). */
const norma: ShadeRecipe = (b, { R, H, chainMm }) => {
  const { hem, line } = gored(b, R, H, { trace: [[1, 0.42], [0.99, 0.5], [0.92, 0.61], [0.76, 0.69], [0.52, 0.74], [0.34, 0.8], [0.25, 0.88], [0.17, 0.96], [0.07, 1]], gores: 8, colours: ["#e2c691"], scallops: 8, dip: 0.055, bow: -0.02, pattern: LINEN });
  piping(b, line, 8, R * 0.016, BLACK);
  const r = line[0].r;
  cordRound(b, r * 1.004, hem, R * 0.02, BLACK);
  fringe(b, round(r * 1.012, (a) => hem(a) - R * 0.01), H * 0.27, BLACK, { hankMm: 24, seed: 1 });
  fringe(b, round(r * 0.985, (a) => hem(a) - R * 0.01), H * 0.35, CREAM, { hankMm: 24, seed: 2 });
  lampIn(b, H * 0.6, R);
  crown(b, H, R * 0.07, chainMm);
};
/** A linen bell drawn in at its neck and wide below, two flat black ribbons round it and a scalloped black hem with a
 *  deep fringe (46330); the lamp high in its neck. */
const terra: ShadeRecipe = (b, { R, H, chainMm }) => {
  // Ten gores; the hem hangs lowest on each seam and arches between two.
  const n = 10;
  const { hem, line } = gored(b, R, H, { trace: [[0.985, 0.3], [0.975, 0.36], [0.945, 0.42], [0.905, 0.48], [0.85, 0.54], [0.78, 0.595], [0.66, 0.645], [0.48, 0.695], [0.36, 0.755], [0.29, 0.82], [0.25, 0.885], [0.21, 0.94], [0.12, 0.985], [0.04, 1]], gores: n, colours: ["#f6e6d2"], scallops: n, dip: -0.05, bow: 0.014, pattern: { kind: "linen", fine: true } });
  // The neck is where it shines: the cloth over the lamp, brighter.
  b.parts = b.parts.map((p) => (p.piece === "globes" && p.material?.kind === "lit" ? { ...p, material: { ...p.material, hot: { colour: "#ffcf78", zMm: Math.round(H * 0.72), mm: Math.round(H * 0.2) } } } : p));
  piping(b, line, n, R * 0.006, "#c9b596");
  const cord = "#f4ece0";
  // Two bands with nothing between them but a thin cord: a smooth ribbon, and close under it a deep fringed one that
  // stands a little off the cloth.
  // They hang from the seams, so each dips a little between two and stands off the cloth there.
  const dipAt = (a: number) => Math.sin((((a % 36) + 36) % 36) / 36 * Math.PI);
  const sash = (z0: number, z1: number, off0: number, off1: number) => b.parts.push(tagged("trim", { shape: "sheet", facing: "own", at: ORIGIN, material: { colour: BLACK, kind: "matte", twoSided: true }, rows: [0, 0.5, 1].map((t) => Array.from({ length: 201 }, (_, i) => {
    const a = i * 1.8;
    const z = (z0 + (z1 - z0) * t - 0.013 * dipAt(a)) * H;
    const p = polar(radiusAt(line, z) * (1.008 + 0.012 * dipAt(a)) + off0 + (off1 - off0) * t, a);
    return vec3(p.x, p.y, z);
  })) } as Part));
  const swag = (z: number) => (a: number) => (z - 0.013 * dipAt(a)) * H;
  sash(0.512, 0.55, 4, 3);
  sash(0.478, 0.508, R * 0.02, 5);
  fringe(b, round(radiusAt(line, 0.478 * H) * 1.014 + R * 0.02, swag(0.481), 200), H * 0.014, BLACK, { hankMm: 9, threads: 9, seed: 6 });
  cordRound(b, radiusAt(line, H * 0.51) * 1.014 + 7, swag(0.51), R * 0.0065, cord);
  const r = line[0].r;
  // The hem: a broad black band that follows the scallops, a white cord under it, then the fringe.
  const wall = (up: number) => radiusAt(line, line[0].z + H * up) * 1.014 + 2;
  const hemRows = [0.05, 0.025, 0].map((up) => round(wall(up), (a) => hem(a) + H * up, 200));
  b.parts.push(tagged("trim", { shape: "sheet", facing: "own", rows: hemRows, at: ORIGIN, material: { colour: BLACK, kind: "matte", twoSided: true } } as Part));
  cordRound(b, r * 1.02 + 3, (a) => hem(a) + H * 0.006, R * 0.008, cord);
  for (const [k, seed, len] of [[1.012, 1, 0.235], [0.995, 2, 0.258]] as const) fringe(b, round(r * k, (a) => hem(a), 200), H * len, seed === 1 ? BLACK : "#26221f", { hankMm: 20, threads: seed === 1 ? 7 : 4, seed });
  lampIn(b, H * 0.74, R * 0.6);
  crown(b, H, R * 0.055, chainMm);
};
/** Orange and white stripes on a shade that flares at its collar (46338). */
const soul: ShadeRecipe = (b, { R, H, chainMm }) => {
  const { hem, line } = gored(b, R, H, { trace: [[1, 0.29], [0.985, 0.38], [0.9, 0.5], [0.72, 0.6], [0.5, 0.69], [0.37, 0.79], [0.33, 0.88], [0.36, 0.95], [0.4, 0.99]], gores: 24, colours: ["#f0831f", "#f8e9cf"], scallops: 8, dip: 0.045, bow: 0.012 });
  piping(b, line, 8, R * 0.006, "#d9b878");
  const r = line[0].r;
  cordRound(b, r * 1.004, hem, R * 0.014, "#d9b878");
  cordRound(b, line[line.length - 1].r, (a) => H * 0.985 + R * 0.02 * Math.cos(rad(a * 8)), R * 0.012, "#d9b878");
  fringe(b, round(r * 1.008, hem), H * 0.27, "#f3dfb4", { hankMm: 22, threads: 9, seed: 1 });
  fringe(b, round(r * 0.985, hem), H * 0.275, "#e2c998", { hankMm: 26, seed: 2 });
  for (let i = 0; i < 4; i++) {
    const p = polar(R * 0.38, i * 90);
    b.parts.push(tagged("frame", rod(vec3(0, 0, H * 0.93), vec3(p.x, p.y, H * 0.96), 3, BRASS_M, 6)));
  }
  lampIn(b, H * 0.66, R * 0.9);
  crown(b, H * 0.93, R * 0.05, (chainMm ?? 0) + H * 0.05);
};

/** Gathered silk over a wide drum, a brocade band, tassels, and a small beaded drum under it (46177). */
const safira: ShadeRecipe = (b, { R, H, chainMm }) => {
  const silk = (trace: Trace, size: number) => {
    const line = outline(trace, R, H, 3);
    b.parts.push(fittedPart(tagged("globes", lathe(line, ORIGIN, bulbThrough({ colour: "#ecdcbe", kind: "lit", twoSided: true, pattern: { kind: "pleats", sizeMm: size } }, 0, H), { segments: 72 }))));
    return line;
  };
  silk([[1, 0.555], [0.8, 0.68], [0.6, 0.82], [0.44, 0.93]], R * 0.045);
  silk([[0.97, 0.36], [0.98, 0.42]], R * 0.045);
  silk([[0.46, 0.215], [0.7, 0.29], [0.95, 0.35]], R * 0.045);
  const brocade = (z0: number, z1: number, r0: number, r1: number, colour: string, over: string, motif: "ogee" | "fret") => {
    b.parts.push(tagged("trim", lathe([{ r: r0 * R, z: z0 * H }, { r: r1 * R, z: z1 * H }], ORIGIN, { colour, kind: "matte", twoSided: true }, { segments: 72 })));
    b.parts.push(fittedPart(tagged("trim", lathe([{ r: r0 * R + 1.5, z: z0 * H }, { r: r1 * R + 1.5, z: z1 * H }], ORIGIN, { colour: over, kind: "matte", twoSided: true, pattern: { kind: "openwork", motif, sizeMm: R * 0.16 } }, { segments: 72 }))));
    for (const [z, r] of [[z0, r0], [z1, r1]] as const) b.parts.push(tagged("trim", torus(r * R + 2, R * 0.011, vec3(0, 0, z * H), { colour: "#d9b57a", kind: "matte" }, { segments: 56 })));
  };
  b.parts.push(tagged("trim", lathe([{ r: R * 1.005, z: H * 0.48 }, { r: R * 1.0, z: H * 0.56 }], ORIGIN, { colour: "#8e2436", kind: "matte", twoSided: true, pattern: { kind: "weave", style: "wicker", sizeMm: 6 } }, { segments: 72 })));
  brocade(0.415, 0.48, 1.0, 1.005, "#b5563c", "#e3bd84", "fret");
  brocade(0.915, 0.985, 0.45, 0.43, "#b0603a", "#e6c08a", "fret");
  brocade(0.16, 0.215, 0.44, 0.46, "#a8502f", "#e6c08a", "fret");
  b.parts.push(tagged("trim", torus(R * 1.0, R * 0.014, vec3(0, 0, H * 0.565), { colour: "#c9988c", kind: "matte" }, { segments: 56 })));
  const tasselM: MaterialRef = { colour: "#a77463", kind: "matte", twoSided: true };
  for (let i = 0; i < 14; i++) {
    const p = polar(R * 0.99, i * (360 / 14));
    b.parts.push(tagged("trim", cyl(2, H * 0.05, vec3(p.x, p.y, H * 0.31), tasselM, 2, 6)));
    b.parts.push(tagged("trim", lathe([[0, 0], [0.55, 0.05], [0.7, 0.35], [0.45, 0.6], [0.8, 0.8], [0.3, 1]].map(([r, z]) => ({ r: r * R * 0.04, z: z * R * 0.08 })), vec3(p.x, p.y, H * 0.27), tasselM, { segments: 10 })));
    b.parts.push(fittedPart(tagged("trim", lathe([{ r: R * 0.062, z: 0 }, { r: R * 0.05, z: R * 0.09 }, { r: R * 0.024, z: R * 0.14 }], vec3(p.x, p.y, H * 0.27 - R * 0.135), { ...tasselM, pattern: { kind: "pleats", sizeMm: 5 } }, { segments: 14 }))));
  }
  wires(b, [{ r: R * 0.44, z: H * 0.012 }, { r: R * 0.44, z: H * 0.16 }], ORIGIN, { count: 72, mm: 1.6, material: { colour: "#f2e2c4", kind: "gloss" }, piece: "fringe" });
  for (let i = 0; i < 72; i++) {
    const p = polar(R * 0.44, i * 5);
    const m: MaterialRef = { colour: "#d99a5c", kind: "gloss" };
    b.instanced.push({ key: `${WIRE_KEY}safira-bead`, parts: [tagged("fringe", sphere(R * 0.013, ORIGIN, m, 6))], material: m, tag: { type: "item" }, castShadow: false, fine: true, at: { at: vec3(p.x, p.y, H * (i % 2 ? 0.01 : 0.03)), rotationDeg: 0 } });
  }
  lampIn(b, H * 0.6, R * 0.9);
  b.parts.push(tagged("frame", rod(vec3(-R * 0.43, 0, H * 0.96), vec3(R * 0.43, 0, H * 0.96), 3, BRASS_M, 6)), tagged("frame", rod(vec3(0, -R * 0.43, H * 0.96), vec3(0, R * 0.43, H * 0.96), 3, BRASS_M, 6)));
  crown(b, H * 0.96, R * 0.05, (chainMm ?? 0) + H * 0.03);
};

/** A tall lit cone in broad pleats, a band pinching them at half height (16915). */
const barbara: ShadeRecipe = (b, { R, H, chainMm, tone }) => {
  const line: Point2[] = [[1, 0], [0.93, 0.25], [0.865, 0.5], [0.81, 0.75], [0.75, 1]].map(([r, z]) => ({ r: r * R, z: z * H }));
  const n = Math.round((2 * Math.PI * R) / 58);
  // Real folds: each pleat stands off the round and closes at the band.
  const seg = n * 4;
  const rows = [0, 0.12, 0.3, 0.47, 0.5, 0.53, 0.7, 0.88, 1].map((t) => {
    const r = radiusAt(line, t * H);
    const open = t > 0.46 && t < 0.54 ? 0.8 : 1;
    return Array.from({ length: seg + 1 }, (_, i) => {
      const lift = [0, 1, 0.75, -0.1][i % 4] * 13 * open * (0.55 + 0.45 * Math.abs(Math.sin(Math.floor(i / 4) * 2.3)));
      const p = polar(r + lift, (i / seg) * 360 + (i % 4 === 3 ? 0.35 * (360 / seg) : 0));
      return vec3(p.x, p.y, t * H);
    });
  });
  const cloth = bulbThrough({ colour: tint(tone, "#c07a1e", 0.5), kind: "lit", twoSided: true }, 0, H);
  b.parts.push(tagged("globes", { shape: "sheet", facing: "own", rows, at: ORIGIN, material: cloth } as Part));
  for (const [z, k] of [[0.004, 1], [0.996, 0.75]] as const) b.parts.push(tagged("trim", torus(k * R + 6, 5, vec3(0, 0, z * H), { colour: "#8a6a34", kind: "matte" }, { segments: 72 })));
  b.parts.push(tagged("bulb", cyl(R * 0.93, 3, vec3(0, 0, H * 0.03), { colour: "#fff0cf", kind: "lit" }, R * 0.93, 48)));
  glowAt(b, H * 0.45, R * 1.3, 1.2);
  b.parts.push(tagged("frame", rod(vec3(-R * 0.75, 0, H * 0.985), vec3(R * 0.75, 0, H * 0.985), 5, BLACK_M, 6)));
  addChain(b, H * 0.985, (chainMm ?? 0) + H * 0.015, BLACK_M, 4);
};

/** Threads in three drums, one under another, on cables from a black plate (46342). */
const calma: ShadeRecipe = (b, { R, H, chainMm, spec }) => {
  // The cream one is nearly white; the beige one is camel, darker than its own swatch once lit from within.
  const said = spec.fringe?.colour ?? "#d8c6a2";
  const camel = parseInt(said.slice(5, 7), 16) < 0xc0;
  const thread = (k: number) => tint(said, "#7a5222", camel ? 0.58 + k : k * 0.6);
  const tiers = [[0.98, 0.79, 0.35], [0.73, 0.48, 0.32], [0.5, 0.215, 0.215]] as const;
  const ringM: MaterialRef = { colour: "#c9b183", kind: "matte", pattern: { kind: "weave", style: "rope", sizeMm: 8 } };
  for (const [i, [r, z, l]] of tiers.entries()) {
    const zTop = z * H;
    b.parts.push(tagged("frame", torus(r * R, 7, vec3(0, 0, zTop), ringM, { segments: 72 })));
    b.parts.push(tagged("fringe", lathe([{ r: r * R - 9, z: zTop - l * H * 0.94 }, { r: r * R - 7, z: zTop }], ORIGIN, bulbThrough({ colour: thread(0.2), kind: "lit", twoSided: true, pattern: { kind: "pleats", sizeMm: 6 } }, zTop - l * H, zTop), { segments: 72 })));
    fringe(b, round(r * R + 4, () => zTop), l * H, thread(0), { hankMm: 26, threads: 9, seed: 1 + i, material: bulbThrough({ colour: thread(0), kind: "lit", twoSided: true }, -l * H, 0) });
    fringe(b, round(r * R, () => zTop), l * H * 0.985, thread(0.22), { hankMm: 30, threads: 8, seed: 5 + i });
    addEdisonBulb(b, 0, 0, zTop - l * H * 0.3, R * 0.07, BLACK_M, true);
  }
  for (let i = 0; i < 6; i++) {
    const [p, q] = [polar(R * 0.98, i * 60), polar(R * 0.24, i * 60)];
    b.parts.push(tagged("frame", rod(vec3(p.x, p.y, H * 0.79), vec3(q.x, q.y, H * 0.965), 1.6, BLACK_M, 5)));
  }
  b.parts.push(tagged("frame", rod(vec3(0, 0, H * 0.2), vec3(0, 0, H * 0.96), 4, BLACK_M, 6)));
  b.parts.push(tagged("frame", lathe([{ r: 4, z: 0 }, { r: R * 0.25, z: 0 }, { r: R * 0.25, z: H * 0.03 }, { r: 4, z: H * 0.034 }], vec3(0, 0, H * 0.96), BLACK_M, { segments: 40 })));
  addChain(b, H * 0.99, chainMm, BLACK_M, 7);
};

/** Panels of cloth in a dark frame, stood on an outline in plan (corners in order), lit from within. */
function framed(b: ItemBuild, corners: readonly { x: number; y: number }[], z0: number, z1: number, cloth: string, edge: string, mm: number, opts: { uprights?: boolean; seams?: number; pattern?: ScenePattern; soffit?: boolean } = {}): void {
  const [front, side] = [cloth, tint(cloth, "#6b4a28", 0.4)].map((colour) => bulbThrough({ colour, kind: "lit", twoSided: true, pattern: opts.pattern ?? LINEN }, z0, z1));
  const e: MaterialRef = { colour: edge, kind: "matte" };
  corners.forEach((p, i) => {
    const q = corners[(i + 1) % corners.length];
    // A lit wall has no shadow of its own, so the ones that look sideways are a shade deeper: a box stays a box.
    const m = Math.abs(q.y - p.y) > Math.abs(q.x - p.x) ? side : front;
    b.parts.push(tagged("globes", { shape: "sheet", facing: "own", rows: [z0, (z0 + z1) / 2, z1].map((z) => [0, 0.5, 1].map((t) => vec3(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t, z))), at: ORIGIN, material: m } as Part));
    for (const z of [z0, z1]) b.parts.push(tagged("trim", rod(vec3(p.x, p.y, z), vec3(q.x, q.y, z), mm, e, 5)));
    if (opts.uprights !== false) b.parts.push(tagged("trim", rod(vec3(p.x, p.y, z0), vec3(p.x, p.y, z1), mm, e, 5)));
    for (let k = 1; k <= (opts.seams ?? 0); k++) {
      const t = k / ((opts.seams ?? 0) + 1);
      b.parts.push(tagged("trim", rod(vec3(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t, z0), vec3(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t, z1), mm * 0.3, e, 4)));
    }
  });
}
const lid = (b: ItemBuild, corners: readonly { x: number; y: number }[], z: number, colour: string) => {
  const m: MaterialRef = { colour, kind: "lit", twoSided: true };
  corners.forEach((p, i) => {
    const q = corners[(i + 1) % corners.length];
    b.parts.push(tagged("shade.inside", { shape: "sheet", rows: [[vec3(0, 0, z), vec3(0, 0, z)], [vec3(p.x, p.y, z), vec3(q.x, q.y, z)]], at: ORIGIN, material: m } as Part));
  });
};

/** A lantern of three tiers, each a cross of flat faces with stepped corners (46341). */
const becelino: ShadeRecipe = (b, { R, H, chainMm }) => {
  // Twelve corners: a wide face, a step in, a wide face.
  const star = (r: number) => Array.from({ length: 12 }, (_, i) => {
    const k = Math.floor(i / 2);
    const p = polar(r * (k % 2 ? 0.8 : 1), k * 60 + (i % 2 ? 17 : -17));
    return { x: p.x, y: p.y };
  });
  const tiers = [[0.44, 0, 0.12, "#fff1d8"], [0.7, 0.12, 0.28, "#ffeccd"], [1, 0.28, 0.72, "#edc79c"], [0.72, 0.72, 0.88, "#ffeccd"], [0.46, 0.88, 1, "#fff1d8"]] as const;
  for (const [r, z0, z1, c] of tiers) framed(b, star(r * R), z0 * H + 2, z1 * H - 2, c, "#2a1d16", R * 0.014);
  for (const [r, , z1] of tiers.slice(2)) lid(b, star(r * R * 0.99), z1 * H - 3, "#ffe9c4");
  for (const [r, z0] of tiers.slice(0, 3)) lid(b, star(r * R * 0.99), z0 * H + 3, "#ffe9c4");
  glowAt(b, H * 0.5, R * 1.2, 1.2);
  addChain(b, H, chainMm, BLACK_M, 4);
};

/** A great square box of cloth and a smaller one under it (34979). */
const cube: ShadeRecipe = (b, { R, H, chainMm }) => {
  const sq = (r: number) => [45, 135, 225, 315].map((a) => polar(r * Math.SQRT2, a));
  framed(b, sq(R * 0.985), H * 0.27, H * 0.93, "#f0ddc4", "#8a7660", R * 0.007, { seams: 3 });
  framed(b, sq(R * 0.99), H * 0.27, H * 0.295, "#2a201c", "#2a201c", R * 0.008, { uprights: false });
  framed(b, sq(R * 0.99), H * 0.915, H * 0.93, "#5a4a3c", "#5a4a3c", R * 0.006, { uprights: false });
  framed(b, sq(R * 0.62), H * 0.02, H * 0.25, "#ffeed4", "#8a7660", R * 0.006, { seams: 1 });
  for (const z of [0.01, 0.125, 0.235]) framed(b, sq(R * 0.625), H * z, H * (z + 0.018), "#2a201c", "#2a201c", R * 0.006, { uprights: false });
  lid(b, sq(R * 0.98), H * 0.285, "#ffeac8");
  lid(b, sq(R * 0.61), H * 0.02, "#fff0d4");
  lid(b, sq(R * 0.98), H * 0.925, "#e9d3b4");
  glowAt(b, H * 0.55, R, 1.3);
  glowAt(b, H * 0.12, R * 0.6, 0.8);
  for (const a of [45, 135, 225, 315]) {
    const p = polar(R * 0.98 * Math.SQRT2, a);
    b.parts.push(tagged("frame", rod(vec3(p.x, p.y, H * 0.93), vec3(0, 0, H * 0.985), 5, BRASS_M, 6)));
  }
  b.parts.push(tagged("frame", lathe([{ r: 30, z: 0 }, { r: 42, z: 15 }, { r: 20, z: 32 }, { r: 6, z: 40 }], vec3(0, 0, H * 0.975), BRASS_M, { segments: 20 })));
  addChain(b, H, chainMm, BRASS_M, 8);
};

/** A field of long bamboo tubes, little wound cages with a lamp between them (34972). */
const bambooField: ShadeRecipe = (b, { W, D, H, chainMm }) => {
  const rnd = seededBy(34972);
  const canes = ["#a87440", "#946030", "#bd8d52"].flatMap((colour, k) => [0.5, 0.64, 0.8].map((l) => {
    const len = H * l;
    const r = 21 + k * 3;
    const m: MaterialRef = { colour, kind: "gloss", shine: "satin", texture: "wood" };
    const profile: Point2[] = [{ r, z: 0 }];
    for (let z = len * 0.12 + k * 40; z < len - 40; z += 300) profile.push({ r: r * 0.95, z: z - 9 }, { r: r * 1.16, z }, { r: r * 0.95, z: z + 9 });
    profile.push({ r, z: len });
    return { key: `${WIRE_KEY}cane-${k}-${l}`, len, m, parts: [tagged("globes", lathe(profile, ORIGIN, m, { segments: 9 }))] };
  }));
  const [nx, ny] = [Math.max(6, Math.round(W / 250)), Math.max(3, Math.round(D / 330))];
  const top = H * 0.985;
  const timber: MaterialRef = { colour: "#5a3c26", kind: "matte", texture: "wood" };
  for (let j = 0; j < ny; j++) {
    const y = ((j + 0.5) / ny - 0.5) * D;
    b.parts.push(tagged("frame", rod(vec3(-W / 2, y, top), vec3(W / 2, y, top), 22, timber, 8)));
    for (let i = 0; i < nx; i++) {
      const c = canes[Math.floor(rnd() * canes.length)];
      const at = vec3(Math.round(((i + 0.5) / nx - 0.5) * W + (rnd() - 0.5) * 70), Math.round(y + (rnd() - 0.5) * 60), Math.round(top - c.len));
      b.instanced.push({ key: c.key, parts: c.parts, material: c.m, tag: { type: "item" }, castShadow: false, fine: true, at: { at, rotationDeg: 0 } });
    }
  }
  for (const x of [-0.5, -0.17, 0.17, 0.5]) b.parts.push(tagged("frame", rod(vec3(x * W * 0.99, -D / 2, top + 30), vec3(x * W * 0.99, D / 2, top + 30), 28, timber, 8)));
  const cane: MaterialRef = { colour: "#c08a4a", kind: "matte" };
  const [lx, ly] = [Math.max(3, Math.round(W / 480)), Math.max(1, Math.round(D / 1000))];
  for (let j = 0; j < ly; j++)
    for (let i = 0; i < lx; i++) {
      const x = Math.round(((i + 0.5 + (j % 2 ? 0.25 : -0.25)) / lx - 0.5) * W * 0.94);
      const y = Math.round(((j + 0.5) / ly - 0.5) * D);
      const z = Math.round(H * (0.02 + ((i * 3 + j * 5) % 6) * 0.05));
      const line = outline([[0.55, 0], [1, 0.16], [0.86, 0.36], [0.4, 0.62], [0.16, 0.84], [0.12, 1]], 135, 360, 3);
      wires(b, line, vec3(x, y, z), { count: 14, mm: 3, material: cane, piece: "globes" });
      for (const [r, h] of [[134, 60], [78, 190], [22, 310]] as const) b.parts.push(hoop(r, 3.5, vec3(x, y, z + h), cane));
      addEdisonBulb(b, x, y, z + 262, 54, BLACK_M);
      b.parts.push(tagged("chain", cyl(4, top - z - 290, vec3(x, y, z + 290), { colour: "#3a2a1c", kind: "matte" }, 4, 6)));
    }
  addChain(b, top, chainMm, metalMaterial("#3a3430"), 8);
};

export const CLOTH_SHADES: Record<string, ShadeRecipe> = {
  "boho-shade/noma": noma,
  "boho-shade/norma": norma,
  "boho-shade/terra": terra,
  "boho-shade/soul": soul,
  "boho-shade/safira": safira,
  "cloth-shade/barbara": barbara,
  "macrame-tiers/calma": calma,
  "rect-fabric-box/becelino": becelino,
  "rect-fabric-box/cube-2tier": cube,
  "bamboo-field/": bambooField,
};

// STANDING PIECES drawn from their own photographs: lanterns, candlesticks, a stand and table lamps. Candlesticks,
// lamps and vessels each ask here first (`standingPiece`); what a designer has edited builds the general picture.
// Long form: docs/decisions/scene-3d.md "A surface has a craft".
//
// PURE — no three. Run: npm run check:scene-craft
import { mountOf } from "@/lib/catalog/lamp";
import type { PartKey } from "@/lib/catalog/part-registry";
import { finishFieldsOf } from "@/lib/catalog/part-fields";
import { rod } from "./cage";
import type { ItemBuild } from "./collect";
import { bar, curl, repeat, turned, type Kit, type Line } from "./crystal-arms";
import { petal } from "./woven-shades";
import { dressedIn, type ItemContext, type PartFinishes, saidBelowRoot, saysSurface } from "./item-context";
import { redressed } from "./gems";
import { acanthus } from "./lanterns";
import { bulbThrough, ENVELOPE, crystalMaterial, materialRefOf, metalMaterial } from "./materials";
import { fittedPart } from "./pattern";
import { box, bulbInside, cyl, lathe, polar, sphere, torus, tubePart } from "./pendant-kit";
import { curveOf } from "./renaissance";
import { buildTracedLamp } from "./traced-lamps";
import { chased } from "./lamp-details";
import { type MaterialRef, type Part, type ScenePattern, tagged, vec3, type Vec3 } from "./types";

interface Room {
  R: number;
  H: number;
  count: number;
}
type Recipe = (b: ItemBuild, room: Room) => void;
const O = vec3(0, 0, 0);
const at3 = (r: number, deg: number, z: number): Vec3 => {
  const p = polar(r, deg);
  return vec3(p.x, p.y, z);
};
const mm = (line: Line, R: number, H: number): [number, number][] => line.map(([r, z]) => [r * R, z * H]);
const kit = (b: ItemBuild): Kit => ({ b, stone: crystalMaterial(), bead: 6 });
const spin = (b: ItemBuild, piece: PartKey, line: Line, R: number, H: number, m: MaterialRef, flutes?: { count: number; depthMm: number; twistDeg?: number }) => b.parts.push(tagged(piece, turned(curveOf(line, 3), R, H, O, m, 40, flutes)));
/** A square turning: its outline carried round four corners. */
const square = (b: ItemBuild, piece: PartKey, line: Line, R: number, H: number, m: MaterialRef, at: Vec3 = O) => b.parts.push(tagged(piece, { shape: "lathe", profile: line.map(([r, z]) => ({ r: r * R * Math.SQRT2, z: z * H })), at, segments: 4, phiStartDeg: 45, faceted: true, material: m } as Part));
const candleFlame = (b: ItemBuild, at: Vec3, h: number, strength = 0.8) => {
  b.parts.push(tagged("flame", lathe(curveOf([[0.03, 0], [0.13, 0.12], [0.17, 0.32], [0.11, 0.6], [0.04, 0.85], [0.005, 1]], 3).map(([r, z]) => ({ r: r * h, z: z * h })), at, { colour: "#ffc35e", kind: "emissive" }, { segments: 12 })));
  b.emitters.push({ at: vec3(at.x, at.y, at.z + h * 0.4), radiusMm: h * 1.5, colour: ENVELOPE.bulb, strength });
};

/** A tapering lantern of weathered wood: X braces, fretted bands, a pyramid roof under a metal cap and ring (15707). */
const woodLantern: Recipe = (b, { R, H }) => {
  const wood: MaterialRef = { colour: "#6f543b", kind: "matte", texture: "timber" };
  const dark: MaterialRef = { colour: "#5a4330", kind: "matte", texture: "timber" };
  const metal = metalMaterial("#7d6a55");
  const half = (z: number) => R * (0.86 - (0.86 - 0.6) * ((z - 0.07) / 0.55));
  square(b, "frame", [[1, 0], [1, 0.035], [0.93, 0.037], [0.93, 0.07], [0.01, 0.07]], R, H, wood);
  const corner = (z: number, k: number) => {
    const s = [[-1, -1], [1, -1], [1, 1], [-1, 1]][k % 4];
    return vec3(s[0] * half(z), s[1] * half(z), z * H);
  };
  const post = R * 0.075;
  const [z0, z1, z2, z3] = [0.07, 0.15, 0.53, 0.62];
  for (let k = 0; k < 4; k++) {
    b.parts.push(tagged("frame", rod(corner(z0, k), corner(z3, k), post * 1.25, wood, 4)));
    for (const z of [z0 + 0.012, z1, z2, z3 - 0.008]) b.parts.push(tagged("frame", rod(corner(z, k), corner(z, k + 1), post * 0.85, wood, 4)));
    // The braces, a hair proud of the glass.
    b.parts.push(tagged("frame", rod(corner(z1, k), corner(z2, k + 1), post * 0.42, dark, 4)), tagged("frame", rod(corner(z2, k), corner(z1, k + 1), post * 0.42, dark, 4)));
    const pane = (a: number, c: number, material: MaterialRef, piece: PartKey, inward: number): Part => tagged(piece, { shape: "sheet", facing: "own", rows: [a, (a + c) / 2, c].map((z) => [0, 0.5, 1].map((t) => {
      const [p, q] = [corner(z, k), corner(z, k + 1)];
      return vec3((p.x + (q.x - p.x) * t) * inward, (p.y + (q.y - p.y) * t) * inward, z * H);
    })), at: O, material } as Part);
    b.parts.push(pane(z1, z2, { colour: "#fff1dc", kind: "glass", opacity: 0.14, twoSided: true }, "guard", 0.95));
    for (const [a, c] of [[z0, z1], [z2, z3]] as const) b.parts.push(pane(a, c, { colour: "#7d6146", kind: "matte", twoSided: true, pattern: { kind: "openwork", motif: "paisley", sizeMm: H * 0.09 } }, "frame", 0.99), pane(a, c, { colour: "#1c1410", kind: "matte", twoSided: true }, "frame", 0.93));
  }
  square(b, "frame", [[0.01, 0.618], [0.74, 0.62], [0.76, 0.632], [0.76, 0.65], [0.66, 0.655], [0.46, 0.73], [0.32, 0.785], [0.32, 0.8], [0.01, 0.8]], R, H, wood);
  // The metal cap: a pierced collar, a bell, a ring thrown over it.
  b.parts.push(tagged("frame", lathe([{ r: R * 0.2, z: H * 0.8 }, { r: R * 0.2, z: H * 0.865 }], O, { ...metal, twoSided: true, pattern: { kind: "openwork", motif: "leaves", sizeMm: H * 0.055 } }, { segments: 32 })));
  spin(b, "frame", [[0.24, 0.86], [0.25, 0.87], [0.2, 0.885], [0.17, 0.91], [0.1, 0.95], [0.05, 0.965], [0.06, 0.975], [0.02, 0.985]], R, H, metal);
  spin(b, "frame", [[0.01, 0.8], [0.24, 0.8], [0.24, 0.812], [0.19, 0.815]], R, H, metal);
  b.parts.push(tagged("frame", torus(R * 0.24, R * 0.018, vec3(0, R * 0.1, H * 0.93), metal, { tiltDeg: 68, segments: 36 })));
  const wax: MaterialRef = { colour: "#ffe9c4", kind: "lit", hot: { colour: "#ffc46a", zMm: Math.round(H * 0.36), mm: Math.round(H * 0.16) } };
  b.parts.push(tagged("candles", lathe([[0.3, 0.07], [0.3, 0.37], [0.27, 0.375], [0.05, 0.365]].map(([r, z]) => ({ r: r * R, z: z * H })), O, wax, { segments: 32 })));
  candleFlame(b, vec3(0, 0, H * 0.37), H * 0.09, 1.2);
};

/** A chased silver column on a domed foot, turned ball on ball, scrolled arms in two crowns (16883). */
const chasedSilver: Recipe = (b, { R, H, count }) => {
  const m = metalMaterial("#c4c1bc");
  const cut = chased(m, R * 0.5);
  const lobes = (n: number, deep: number) => ({ count: n, depthMm: R * deep });
  // From the foot up, each turned length in its own dress: gadroons on the swellings, plain rings between, chasing on
  // the dome of the foot and the ball.
  spin(b, "base", [[0.545, 0], [0.55, 0.003], [0.535, 0.02], [0.515, 0.024], [0.5, 0.025], [0.49, 0.029], [0.465, 0.031]], R, H, m);
  // A cushion that draws up into the neck like a bell, in eight ridges, a dark pierced panel of scrolls in each bay.
  const bell = curveOf([[0.455, 0.031], [0.45, 0.043], [0.415, 0.055], [0.345, 0.0655], [0.265, 0.076], [0.19, 0.088], [0.14, 0.1], [0.118, 0.11]], 4);
  spin(b, "base", bell.map(([r, z]) => [r, z] as const), R, H, { ...m, twoSided: true }, lobes(8, 0.03));
  const onBell = (t: number, deg: number, off = 0) => {
    const u = t * (bell.length - 1);
    const i = Math.min(bell.length - 2, Math.floor(u));
    const [p, q] = [bell[i], bell[i + 1]];
    return at3((p[0] + (q[0] - p[0]) * (u - i) + off) * R, deg, (p[1] + (q[1] - p[1]) * (u - i) + off * 0.22) * H);
  };
  for (let i = 0; i < 40; i++) b.parts.push(tagged("base", sphere(R * 0.021, at3(R * 0.474, (i * 360) / 40, H * 0.033), m, 5)));
  for (let i = 0; i < 8; i++) {
    const deg = i * 45 + 22.5;
    for (const s of [-1, 1]) b.parts.push(tagged("base", tubePart([0.05, 0.25, 0.5, 0.75, 0.98].map((t) => onBell(t, i * 45 + s * (2.4 - t), 0.008)), R * 0.0075, O, m, { radialSegments: 4, tubularSegments: 12 })));
    // The panel, dark, then its scrollwork: two curls, a stem, a frame.
    const at = (x: number, y: number, off: number) => onBell(0.33 + y * 0.24, deg + x * (15 - y * 3.5), off);
    b.parts.push(tagged("base", { shape: "sheet", facing: "own", rows: [-1, -0.7, -0.3, 0.1, 0.5, 0.8, 1].map((y) => [-1, -0.5, 0, 0.5, 1].map((x) => at(x * Math.sqrt(Math.max(0.01, 1 - y * y)), y, 0.004))), at: O, material: { colour: "#17130f", kind: "matte", twoSided: true } } as Part));
    const wire = (pts: readonly (readonly [number, number])[], w = 0.0062) => b.parts.push(tagged("base", tubePart(pts.map(([x, y]) => at(x, y, 0.009)), R * w, O, m, { radialSegments: 3, tubularSegments: Math.round(pts.length * 1.3) })));
    wire(Array.from({ length: 19 }, (_, j) => [Math.cos((j / 18) * 2 * Math.PI), Math.sin((j / 18) * 2 * Math.PI)] as const), 0.008);
    for (const s of [-1, 1]) for (const [cx, cy, q, from, turns] of [[0.45, -0.3, 0.38, 2.4, 1.5], [0.36, 0.42, 0.28, -2, -1.4]] as const) wire(Array.from({ length: 14 }, (_, j) => { const g = j / 13; const a = from + turns * 2 * Math.PI * g; const r = q * (1 - g * 0.8); return [s * (cx + Math.cos(a) * r), cy + Math.sin(a) * r] as const; }));
    wire([[0, -0.95], [0.05, -0.3], [-0.05, 0.3], [0, 0.95]]);
  }
  const black: MaterialRef = { colour: "#1f1c1a", kind: "gloss", shine: "satin" };
  spin(b, "body", [[0.124, 0.108], [0.13, 0.112], [0.095, 0.12], [0.062, 0.13], [0.08, 0.14], [0.075, 0.148], [0.05, 0.156], [0.075, 0.168], [0.08, 0.176], [0.055, 0.184]], R, H, m);
  const turnedRing = (r: number, z: number) => b.parts.push(tagged("body", torus(r * R, R * 0.016, vec3(0, 0, z * H), m, { segments: 40 })));
  for (const [line, n, deep] of [
    [[[0.055, 0.184], [0.065, 0.2], [0.085, 0.235], [0.125, 0.258], [0.135, 0.266]], 14, 0.012],
    [[[0.1, 0.27], [0.155, 0.282], [0.18, 0.297], [0.155, 0.312], [0.1, 0.322]], 14, 0.022],
    [[[0.1, 0.394], [0.155, 0.41], [0.178, 0.428], [0.155, 0.446], [0.095, 0.458]], 14, 0.022],
    [[[0.06, 0.464], [0.07, 0.49], [0.1, 0.515], [0.118, 0.526]], 12, 0.012],
    [[[0.075, 0.538], [0.115, 0.55], [0.128, 0.562], [0.1, 0.578], [0.075, 0.592], [0.08, 0.612], [0.11, 0.626]], 12, 0.014],
    [[[0.085, 0.632], [0.145, 0.644], [0.168, 0.657], [0.145, 0.67], [0.08, 0.681]], 14, 0.022],
    [[[0.06, 0.712], [0.12, 0.722], [0.19, 0.738], [0.225, 0.752]], 18, 0.016],
    [[[0.05, 0.8], [0.09, 0.818], [0.118, 0.838], [0.1, 0.86], [0.05, 0.876]], 12, 0.02],
    [[[0.04, 0.886], [0.075, 0.9], [0.088, 0.913], [0.07, 0.926], [0.035, 0.934]], 10, 0.016],
  ] as const) {
    // Silver is black in its grooves: a dark core stands just under the lobes.
    spin(b, "body", line, R, H, { ...m, twoSided: true }, lobes(n, deep * 1.5));
    spin(b, "body", line.map(([r, z], i) => [r - (i === 0 || i === line.length - 1 ? 0.012 : Math.min(deep * 1.5, r * 0.16) * 0.9), z] as const), R, H, black);
  }
  spin(b, "body", [[0.1, 0.322], [0.085, 0.328], [0.15, 0.336], [0.21, 0.346], [0.228, 0.359], [0.21, 0.372], [0.15, 0.383], [0.1, 0.39], [0.095, 0.394]], R, H, cut);
  spin(b, "body", [[0.08, 0.681], [0.055, 0.69], [0.06, 0.712]], R, H, m);
  spin(b, "body", [[0.235, 0.752], [0.24, 0.758], [0.225, 0.762], [0.06, 0.764], [0.06, 0.8]], R, H, m);
  for (const [r, z] of [[0.13, 0.268], [0.1, 0.325], [0.236, 0.359], [0.1, 0.392], [0.09, 0.461], [0.118, 0.529], [0.08, 0.536], [0.11, 0.629], [0.075, 0.684], [0.06, 0.705], [0.075, 0.785], [0.055, 0.88], [0.075, 0.886]] as const) turnedRing(r, z);
  
  const k = kit(b);
  const n = Math.max(6, count || 9);
  const outer = Math.max(4, Math.round((n - 1) * 0.6));
  const ends: Vec3[] = [];
  for (const [c, turn, r, up] of [[outer, 0, 0.94, 0], [n - 1 - outer, 180 / outer, 0.66, 0.035]] as const) {
    const s = r / 0.94;
    const line: Line = [[0.05, 0.775], [0.12 * s, 0.796], [0.22 * s, 0.814], [0.33 * s, 0.816], [0.43 * s, 0.788], [0.52 * s, 0.746], [0.64 * s, 0.722], [0.77 * s, 0.722], [0.88 * s, 0.747], [r, 0.79 + up]];
    const scroll = (cr: number, cz: number, q: number, from: number, turned: number) => bar(curl(cr * s * R, cz * H, R * q * s, from, turned, 18), 0, [R * 0.024, R * 0.013], m, 6);
    const parts: Part[] = [bar(curveOf(mm(line, R, H), 5), 0, [R * 0.038, R * 0.029], m, 9),
      // Carved all along: a cord wound round it, curls that break away over and under, acanthus tufts.
      ...[0, Math.PI].map((o) => tubePart(curveOf(line, 6).map(([q, z], i) => { const a = i * 0.95 + o; return vec3(q * R, Math.cos(a) * R * 0.036, z * H + Math.sin(a) * R * 0.038); }), R * 0.0085, O, m, { radialSegments: 3, tubularSegments: 44 })),
      scroll(0.58, 0.818, 0.13, 3.4, -6),
      ...([[0.26, 0.826, 60, 0.15], [0.44, 0.79, 20, 0.15], [0.66, 0.716, -50, 0.13], [0.82, 0.718, -35, 0.13], [0.9, 0.745, 10, 0.12], [0.7, 0.735, 80, 0.12]] as const).map(([q, z, dir, len]) => tuft(q * s * R, z * H, dir, R * len, R * 0.04, m)),
      scroll(0.6, 0.785, 0.15, -1.3, 7), scroll(0.34, 0.765, 0.12, 1.5, 6), scroll(0.79, 0.752, 0.07, -1.6, 5), armLeafOn(0.28 * s * R, 0.822 * H, R * 0.18, R * 0.045, m), armLeafOn(0.66 * s * R, 0.733 * H, R * 0.17, R * 0.045, m), armLeafOn(0.5 * s * R, 0.74 * H, R * 0.2, R * 0.045, m), armLeafOn(0.78 * s * R, 0.727 * H, R * 0.16, R * 0.04, m)];
    for (let i = 0; i < c; i++) {
      const deg = (360 * i) / c + turn;
      parts.forEach((p, j) => repeat(k, "arms", `silver:${j}:${Math.round(r * R)}`, p, O, deg));
      ends.push(at3(r * R, deg, (0.785 + up) * H));
    }
  }
  const cup = R * 0.112;
  const glass: MaterialRef = { colour: "#eef2f4", kind: "crystal", opacity: 0.4 };
  const spire = (p: Vec3, stand: boolean) => {
    const z0 = stand ? 0 : 3.4;
    if (stand) {
      repeat(k, "cup", "silver-cup", turned(curveOf([[0.3, 0], [0.55, 0.15], [0.6, 0.35], [0.3, 0.55], [0.36, 1], [0.82, 1.2], [0.86, 1.32], [0.5, 1.42]], 3), cup, cup, O, m, 28), p);
      repeat(k, "cup", "silver-dark", turned(curveOf([[0.4, 1.42], [0.72, 1.7], [0.87, 2.05], [0.72, 2.45], [0.38, 2.75]], 3), cup, cup, O, black, 32), p);
      repeat(k, "cup", "silver-lobe", turned(curveOf([[0.45, 1.42], [0.82, 1.7], [0.98, 2.05], [0.82, 2.45], [0.42, 2.75]], 3), cup, cup, O, m, 48, { count: 12, depthMm: cup * 0.2 }), p);
    }
    repeat(k, "cup", "silver-pan", turned(curveOf([[0.4, 2.7], [0.5, 2.95], [1.05, 3.15], [1.1, 3.3], [0.95, 3.32], [0.5, 3.3], [0.5, 3.55]], 3), cup, cup, O, m, 28), vec3(p.x, p.y, p.z - z0 * cup));
    repeat(k, "cup", "silver-flame", turned(curveOf([[0.5, 3.5], [0.66, 3.85], [0.64, 4.3], [0.42, 4.8], [0.2, 5.3], [0.06, 5.9], [0.01, 6.3]], 3), cup, cup, O, glass, 20), vec3(p.x, p.y, p.z - z0 * cup));
  };
  for (const p of ends) spire(p, true);
  spire(vec3(0, 0, H * 0.945), false);
};
/** A leaf that breaks away from an arm, in the arm's own plane, its tip curled back. */
const tuft = (r: number, z: number, dir: number, len: number, half: number, m: MaterialRef): Part => {
  let a = (dir * Math.PI) / 180;
  const spine = [{ r, z }];
  for (let i = 0; i < 7; i++) {
    a += (i * 0.1 + 0.05) * (dir > -20 && dir < 60 ? 1 : -1);
    const p = spine[spine.length - 1];
    spine.push({ r: p.r + (Math.cos(a) * len) / 7, z: p.z + (Math.sin(a) * len) / 7 });
  }
  return petal(spine, (t) => Math.max(0.5, half * (0.72 + 0.28 * Math.abs(Math.cos(t * 9.4))) * Math.sin(Math.PI * Math.min(1, 0.14 + t * 0.86)) ** 0.7), 0, { ...m, twoSided: true }, 0.5, 2);
};
/** A leaf lying along an arm, its edges lifted. */
const armLeafOn = (r: number, z: number, len: number, half: number, m: MaterialRef): Part => petal(Array.from({ length: 9 }, (_, i) => ({ r: r - len / 2 + (len * i) / 8, z: z - half * 0.9 - Math.sin((i / 8) * Math.PI) * half * 0.4 })), (t) => Math.max(0.5, half * (0.75 + 0.25 * Math.abs(Math.cos(t * 9.4))) * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.9)) ** 0.7), 0, m, -0.6, 6);

/** Black lacquer: a square obelisk waisted over its foot, four flat arms, tall flared square cups (16878). */
const obelisk: Recipe = (b, { R, H }) => {
  const m: MaterialRef = { colour: "#121214", kind: "gloss" };
  square(b, "base", [[0.44, 0], [0.44, 0.022], [0.3, 0.05], [0.14, 0.06]], R, H, m);
  square(b, "body", [[0.13, 0.055], [0.21, 0.27], [0.14, 0.283], [0.14, 0.295], [0.23, 0.305], [0.14, 0.66], [0.17, 0.665], [0.17, 0.69], [0.01, 0.7]], R, H, m);
  const cup = (at: Vec3) => {
    square(b, "cup", [[0.12, 0], [0.17, 0.008], [0.17, 0.02], [0.075, 0.025], [0.075, 0.04], [0.09, 0.042], [0.2, 0.195], [0.185, 0.2], [0.09, 0.19], [0.01, 0.185]], R, H, m, at);
  };
  for (let i = 0; i < 4; i++) {
    const a = i * 90 + 45;
    b.parts.push(tagged("arms", { ...bar(curveOf(mm([[0.1, 0.685], [0.35, 0.68], [0.6, 0.665], [0.76, 0.69], [0.8, 0.74]], R, H), 4), a, [R * 0.065, R * 0.055], m, 4) } as Part));
    cup(at3(R * 0.8, a, H * 0.735));
  }
  square(b, "body", [[0.1, 0.69], [0.1, 0.79]], R, H, m);
  cup(vec3(0, 0, H * 0.79));
};

/** A long wax egg, lit right through, its flame drawn out of its tip (16898). */
const waxEgg: Recipe = (b, { R, H }) => {
  const line = curveOf([[0.4, 0.07], [0.52, 0.12], [0.82, 0.24], [0.99, 0.4], [0.97, 0.54], [0.72, 0.69], [0.4, 0.765], [0.2, 0.795]], 4).map(([r, z]) => ({ r: r * R, z: z * H }));
  b.parts.push(tagged("candles", lathe(line, O, { colour: "#e8a868", kind: "lit", hot: { colour: "#ffd08c", zMm: Math.round(H * 0.72), mm: Math.round(H * 0.3) } }, { segments: 40 })));
  spin(b, "base", [[0.01, 0], [0.42, 0], [0.45, 0.01], [0.45, 0.075], [0.4, 0.085], [0.2, 0.09]], R, H, { colour: "#e9cda6", kind: "matte" });
  const tip = curveOf([[0.2, 0.79], [0.21, 0.82], [0.27, 0.86], [0.25, 0.9], [0.13, 0.955], [0.02, 1]], 4).map(([r, z]) => ({ r: r * R, z: z * H }));
  b.parts.push(tagged("flame", lathe(tip, O, { colour: "#ffc545", kind: "emissive" }, { segments: 20 })));
  b.emitters.push({ at: vec3(0, 0, H * 0.88), radiusMm: R * 2, colour: ENVELOPE.bulb, strength: 0.7 });
};

/** A clear blown chimney on a cut red dish, a candle in it (15712). */
const chimney: Recipe = (b, { R, H }) => {
  const red: MaterialRef = { ...crystalMaterial("#c2182b"), opacity: 0.72, glass: "tinted" };
  const wall = curveOf([[0.42, 0.13], [0.62, 0.16], [0.78, 0.27], [0.83, 0.4], [0.76, 0.54], [0.56, 0.68], [0.45, 0.79], [0.44, 0.9], [0.5, 1]], 4).map(([r, z]) => ({ r: r * R, z: z * H }));
  b.parts.push(tagged("guard", lathe(wall, O, { colour: "#f3f7f8", kind: "glass", opacity: 0.2, thin: true }, { segments: 48 })));
  for (const [r, z] of [[0.5, 1], [0.42, 0.13]] as const) b.parts.push(tagged("guard", torus(r * R, 0.9, vec3(0, 0, z * H - 1), { colour: "#e6eef0", kind: "glass", opacity: 0.55 }, { segments: 40 })));
  spin(b, "cup", [[0.01, 0], [0.3, 0], [0.32, 0.02], [0.14, 0.04], [0.16, 0.06], [0.5, 0.075], [0.92, 0.115], [1, 0.145], [0.94, 0.145], [0.5, 0.1], [0.01, 0.095]], R, H, red, { count: 12, depthMm: R * 0.09 });
  spin(b, "cup", [[0.2, 0.09], [0.24, 0.14], [0.3, 0.22], [0.26, 0.225], [0.01, 0.21]], R, H, red);
  b.parts.push(tagged("candles", cyl(R * 0.13, H * 0.42, vec3(0, 0, H * 0.2), { colour: "#fff0d8", kind: "lit" }, R * 0.12, 16)));
  candleFlame(b, vec3(0, 0, H * 0.625), H * 0.2, 0.8);
};

/** A gilt baluster cast all over in leaves: a spread foot, twisted balls, ringed waists, a deep dish (35079). */
const giltStand: Recipe = (b, { R, H }) => {
  const m = metalMaterial("#e0ab4a");
  const cast = chased(m, R * 0.8, "scrolls", true);
  const fine = chased(m, R * 0.6, "scrolls", true);
  const leaf: MaterialRef = { ...m, twoSided: true };
  const body = (line: Line, mat = m) => spin(b, "body", line, R, H, mat);
  const pearls = (r: number, z: number, n = 36) => { for (let i = 0; i < n; i++) repeat(kit(b), "body", "stand-pearl", sphere(R * 0.024, O, m, 8), at3(R * r, (i * 360) / n, z * H)); };
  // The foot: a plain rolled edge, then leaves fanning down a hollow slope.
  spin(b, "base", [[0.97, 0], [1, 0.008], [1, 0.022], [0.96, 0.036], [0.92, 0.042]], R, H, m);
  spin(b, "base", [[0.92, 0.041], [0.84, 0.058], [0.7, 0.084], [0.54, 0.114], [0.44, 0.138]], R, H, cast);
  const fan = curveOf([[0.9, 0.05], [0.84, 0.061], [0.7, 0.087], [0.54, 0.117], [0.45, 0.139]], 3);
  for (let i = 0; i < 10; i++)
    for (const [off, wide, from] of [[0, 9, 0], [-9, 5, 3], [9, 5, 3]] as const) {
      const spine = fan.slice(from);
      const rows = spine.map(([r, z], k) => [-1, -0.5, 0, 0.5, 1].map((u) => { const t = k / (spine.length - 1); const w = wide * Math.sin(Math.PI * (0.12 + 0.8 * t)) * (0.8 + 0.2 * Math.cos(t * 22)); return at3(r * R + R * (0.045 - 0.04 * u * u), i * 36 + off * (1 - t) + w * u, z * H + R * 0.02 * (1 - u * u)); }));
      b.parts.push(tagged("base", { shape: "sheet", facing: "own", rows, at: O, material: leaf } as Part));
    }
  body([[0.44, 0.137], [0.46, 0.143], [0.42, 0.15], [0.34, 0.16]]);
  pearls(0.45, 0.144);
  // Two swelling lengths, chased all over, a leafed branch winding up each.
  for (const line of [
    [[0.33, 0.159], [0.31, 0.172], [0.33, 0.2], [0.37, 0.25], [0.42, 0.31], [0.43, 0.345], [0.38, 0.38], [0.29, 0.408]],
    [[0.3, 0.556], [0.29, 0.575], [0.32, 0.61], [0.38, 0.655], [0.43, 0.7], [0.43, 0.728], [0.36, 0.758], [0.27, 0.785]],
  ] as const) {
    body(line, fine);
    const grown = curveOf(line.map(([r, z]) => [r, z] as [number, number]), 5);
    const at = (t: number, deg: number, out: number) => { const p = grown[Math.max(0, Math.min(grown.length - 1, Math.round(t * (grown.length - 1))))]; const z = line[0][1] + (line[line.length - 1][1] - line[0][1]) * t; return at3(p[0] * R + out, deg, z * H); };
    for (let i = 0; i < 4; i++) {
      const deg = (t: number) => i * 90 + t * 190;
      b.parts.push(tagged("body", tubePart(Array.from({ length: 12 }, (_, k) => at(k / 11, deg(k / 11), R * 0.022)), R * 0.02, O, m, { radialSegments: 6, tubularSegments: 40 })));
      for (let j = 0; j < 9; j++)
        for (const s of [-1, 1]) {
          const t = 0.06 + j * 0.1;
          const rows = [0, 0.3, 0.65, 1].map((u) => [-1, 0, 1].map((v) => { const w = Math.sin(Math.PI * Math.min(1, u * 0.85 + 0.12)) * v; return at(Math.min(1, t + u * (s > 0 ? 0.03 : 0.13) + w * 0.025), deg(t) + s * (3 + u * 24) + w * 4, R * (0.02 + 0.05 * Math.sin(u * Math.PI) - (v ? 0.012 : 0))); }));
          b.parts.push(tagged("body", { shape: "sheet", facing: "own", rows, at: O, material: leaf } as Part));
        }
    }
  }
  // Ringed waists, pearls between the rings.
  body([[0.29, 0.407], [0.34, 0.415], [0.35, 0.425], [0.3, 0.432], [0.38, 0.44], [0.4, 0.45], [0.38, 0.46], [0.33, 0.466]]);
  body([[0.33, 0.465], [0.34, 0.47], [0.34, 0.498], [0.33, 0.502]], fine);
  body([[0.33, 0.501], [0.4, 0.508], [0.41, 0.518], [0.38, 0.527], [0.32, 0.535], [0.35, 0.543], [0.33, 0.551], [0.29, 0.557]]);
  pearls(0.395, 0.45);
  pearls(0.345, 0.484);
  pearls(0.405, 0.518);
  body([[0.27, 0.784], [0.33, 0.792], [0.39, 0.805], [0.41, 0.82], [0.37, 0.833], [0.28, 0.842], [0.25, 0.855], [0.29, 0.866], [0.36, 0.874], [0.34, 0.884], [0.28, 0.892]]);
  // The dish: leaves up its outside under a polished rim.
  spin(b, "body", [[0.28, 0.891], [0.4, 0.905], [0.54, 0.93], [0.66, 0.962], [0.7, 0.978]], R, H, cast);
  acanthus(b, R * 0.32, H * 0.9, 14, H * 0.082, R * 0.09, 46, leaf, "body");
  body([[0.69, 0.977], [0.75, 0.982], [0.76, 0.99], [0.74, 1], [0.66, 0.995], [0.1, 0.982]]);
};

/** A shade's cloth with its lamp on. */
const lit = (colour: string, z0: number, z1: number, pattern?: ScenePattern): MaterialRef => bulbThrough({ colour, kind: "lit", twoSided: true, ...(pattern ? { pattern } : {}) }, z0, z1);
const bulbIn = (b: ItemBuild, z: number, r: number) => {
  bulbInside(b, vec3(0, 0, z), r);
  b.emitters.push({ at: vec3(0, 0, z), radiusMm: r * 5, colour: ENVELOPE.bulb, strength: 1 });
};
/** A brass stick twisted like rope on a gadrooned dome and a stepped six-sided foot (15567, 15568). `foot` is half its width. */
function ropeStick(b: ItemBuild, H: number, top: number, foot: number): void {
  const m = metalMaterial("#cf9a35");
  const hex = (line: Line) => b.parts.push(tagged("base", { shape: "lathe", profile: line.map(([r, z]) => ({ r: r * foot, z: z * H })), at: O, segments: 6, faceted: true, material: m } as Part));
  hex([[0.96, 0], [1, 0.004], [1, 0.028], [0.9, 0.03], [0.9, 0.04], [0.76, 0.042], [0.76, 0.052], [0.01, 0.054]]);
  b.parts.push(tagged("base", turned(curveOf([[0.62, 0.052], [0.62, 0.062], [0.56, 0.066], [0.5, 0.082], [0.36, 0.098], [0.2, 0.106], [0.24, 0.112], [0.24, 0.12], [0.14, 0.126]], 3), foot, H, O, m, 48, { count: 20, depthMm: foot * 0.05 })));
  const r = foot * 0.15;
  const shaft = Array.from({ length: 41 }, (_, i): [number, number] => [1, i / 40]);
  b.parts.push(tagged("stem", { ...turned(shaft, r, (top - 0.125) * H, vec3(0, 0, H * 0.125), m, 24, { count: 5, depthMm: r * 0.3, twistDeg: 1500 }) }));
  b.parts.push(tagged("stem", lathe([[1.4, 0], [1.6, 0.4], [1.2, 0.8], [0.9, 1.4]].map(([q, z]) => ({ r: q * r, z: z * r })), vec3(0, 0, top * H - r), m, { segments: 20 })));
}

/** White silk drawn in fine pleats on a box (15567). */
const pleatedBox: Recipe = (b, { R, H }) => {
  const [z0, z1] = [0.645 * H, 0.985 * H];
  ropeStick(b, H, 0.67, R * 0.62);
  const m: MaterialRef = lit("#f3e2c4", z0, z1, { kind: "pleats", sizeMm: Math.max(6, R * 0.045) });
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    const rows = [z0, (z0 + z1) / 2, z1].map((z) => [-R, 0, R].map((x) => vec3(x * Math.cos(a) - R * Math.sin(a), x * Math.sin(a) + R * Math.cos(a), z)));
    b.parts.push(tagged("shade.outside", { shape: "sheet", facing: "own", rows, at: O, material: m } as Part));
    const c = (i: number, z: number) => vec3(R * [1, -1, -1, 1][i % 4], R * [1, 1, -1, -1][i % 4], z);
    for (const z of [z0, z1]) b.parts.push(tagged("trim", rod(c(k, z), c(k + 1, z), 3, { colour: "#fbf1de", kind: "matte" }, 6)));
  }
  bulbIn(b, H * 0.76, 30);
};
/** Aubergine silk in knife pleats, gold inside (15568). */
const pleatedCone: Recipe = (b, { R, H }) => {
  const [z0, z1] = [0.655 * H, 0.985 * H];
  ropeStick(b, H, 0.69, R * 0.42);
  b.parts.push(fittedPart(tagged("shade.outside", lathe([0, 0.5, 1].map((t) => ({ r: R * (1 - 0.42 * t), z: z0 + (z1 - z0) * t })), O, { colour: "#4a3a4c", kind: "fabric", twoSided: true, pattern: { kind: "pleats", sizeMm: Math.max(8, R * 0.075) } }, { segments: 72 }))));
  b.parts.push(tagged("shade.inside", lathe([{ r: R - 4, z: z0 + 2 }, { r: R * 0.58 - 4, z: z1 }], O, { colour: "#e2a53a", kind: "lit", side: "back" }, { segments: 56 })));
  b.parts.push(tagged("trim", torus(R + R * 0.01, 3.2, vec3(0, 0, z0), { colour: "#c99a45", kind: "matte" }, { segments: 64 })), tagged("trim", torus(R * 0.585, 3, vec3(0, 0, z1), { colour: "#4d3350", kind: "matte" }, { segments: 48 })));
  bulbIn(b, H * 0.76, 30);
};
/** A black jar painted with branches in cream, a bell of silk in gores over it (15575). */
const paintedJar: Recipe = (b, { R, H }) => {
  const glaze: MaterialRef = { colour: "#141416", kind: "gloss", pattern: { kind: "vines", sizeMm: Math.round(R * 0.95), colour: "#efe3cb" } };
  const jar = curveOf([[0.3, 0], [0.34, 0.012], [0.48, 0.06], [0.66, 0.14], [0.74, 0.235], [0.68, 0.33], [0.46, 0.405], [0.22, 0.44], [0.16, 0.465], [0.2, 0.49]], 4).map(([r, z]) => ({ r: r * R, z: z * H }));
  b.parts.push(fittedPart(tagged("base", lathe(jar, O, glaze, { segments: 72 }))));
  b.parts.push(tagged("stem", cyl(R * 0.055, H * 0.1, vec3(0, 0, H * 0.485), metalMaterial("#c39243"), R * 0.055, 20)));
  const [z0, z1] = [0.555 * H, 0.985 * H];
  const bell = curveOf([[1, 0], [0.86, 0.14], [0.7, 0.4], [0.58, 0.7], [0.53, 1]], 4).map(([r, z]) => ({ r: r * R, z: z0 + (z1 - z0) * z }));
  b.parts.push(tagged("shade.outside", lathe(bell, O, lit("#f6e6c6", z0, z1, { kind: "linen", fine: true }), { segments: 56 })));
  for (let i = 0; i < 8; i++) b.parts.push(tagged("trim", tubePart(bell.map((p) => at3(p.r + 0.6, i * 45 + 20, p.z)), 1.7, O, { colour: "#cdbd9c", kind: "matte" }, { radialSegments: 5 })));
  for (const [r, z] of [[1, z0], [0.53, z1]] as const) b.parts.push(tagged("trim", torus(r * R, 2.6, vec3(0, 0, z), { colour: "#d6b478", kind: "matte" }, { segments: 64 })));
  bulbIn(b, H * 0.74, 32);
};

/** The two scrolls cut from plate either side of a lamp's stem, `reach` out and from `z0` to `z1`: a stem that swings
 *  out and in, a volute at its head, hooks down its edge. */
export function cutScrolls(b: ItemBuild, reach: number, z0: number, z1: number, m: MaterialRef, plate?: MaterialRef): void {
  const h = z1 - z0;
  const w = reach * 0.15;
  const line: Line = [[0.16, 0], [0.42, 0.12], [0.5, 0.26], [0.32, 0.42], [0.26, 0.55], [0.46, 0.68], [0.52, 0.8], [0.4, 0.92], [0.66, 1], [0.92, 0.95], [0.96, 0.86], [0.82, 0.82], [0.76, 0.87]];
  const put = (path: [number, number][], r: [number, number], deg: number) => b.parts.push(tagged("base", bar(path, deg, r, m, 8)));
  const at = (r: number, z: number): [number, number] => [r * reach, z0 + z * h];
  // Cut from one plate: what the scrolls stand on, from edge to edge.
  if (plate) b.parts.push(tagged("base", { shape: "sheet", facing: "own", rows: curveOf(line.slice(0, 9).map(([r, z]) => at(r, z)), 4).map(([r, z]) => [-1, -0.5, 0, 0.5, 1].map((u) => vec3(u * r, 0, z))), at: O, material: plate } as Part));
  for (const deg of [0, 180]) {
    put(curveOf(line.map(([r, z]) => at(r, z)), 4), [w, w * 0.7], deg);
    for (const [r, z, s] of [[0.52, 0.27, 1], [0.34, 0.44, -1], [0.44, 0.66, 1], [0.54, 0.79, -1]] as const) put(curveOf([at(r, z), at(r + 0.16, z + 0.02 * s), at(r + 0.26, z + 0.065 * s), at(r + 0.2, z + 0.09 * s)], 3), [w * 0.7, w * 0.2], deg);
    put(curveOf([at(0.1, 0.92), at(0.24, 0.8), at(0.2, 0.62), at(0.1, 0.5)], 3), [w * 0.5, w * 0.4], deg);
  }
}
/** A square nickel foot, a slim pole, scrolls close under a wide white drum (15638). */
const scrollFloor: Recipe = (b, { R, H }) => {
  const m = metalMaterial("#c3beb4");
  const zs = 0.79 * H;
  const plate = R * 0.62;
  b.parts.push(tagged("base", box(plate, plate, 14, O, m)), tagged("base", box(plate * 0.93, plate * 0.93, 22, vec3(0, 0, 14), m)));
  b.parts.push(tagged("base", box(48, 48, 14, vec3(0, 0, 36), m)));
  b.parts.push(tagged("stem", cyl(12, zs - 20, vec3(0, 0, 40), m, 12, 18)));
  for (const z of [0.55, 0.767]) b.parts.push(tagged("stem", cyl(22, 18, vec3(0, 0, z * H), m, 22, 20)));
  cutScrolls(b, R * 0.42, 0.57 * H, 0.775 * H, m);
  b.parts.push(tagged("shade.outside", lathe([{ r: R, z: zs }, { r: R * 0.985, z: (zs + H) / 2 }, { r: R * 0.97, z: H - 4 }], O, lit("#fff6ea", zs, H, { kind: "linen", fine: true }), { segments: 72 })));
  for (const [r, z] of [[1, zs], [0.97, H - 4]] as const) b.parts.push(tagged("trim", torus(r * R, 3, vec3(0, 0, z), { colour: "#e9decb", kind: "matte" }, { segments: 72 })));
  b.parts.push(tagged("bulb", cyl(R * 0.94, 3, vec3(0, 0, zs + 14), { colour: "#ffe9c4", kind: "lit" }, R * 0.94, 48)));
  bulbIn(b, H * 0.88, 34);
};

/** Gilt scrolls either side of a rod on a square plate, a pleated empire shade over them (15725). */
const scrollGold: Recipe = (b, { R, H }) => {
  const m = metalMaterial("#b98a4e");
  const w = R * 0.8;
  b.parts.push(tagged("base", box(w, w, H * 0.02, O, m)), tagged("stem", cyl(R * 0.035, H * 0.6, vec3(0, 0, H * 0.02), m, R * 0.035, 16)));
  for (const z of [0.1, 0.52]) b.parts.push(tagged("stem", cyl(R * 0.07, H * 0.02, vec3(0, 0, z * H), m, R * 0.07, 20)));
  cutScrolls(b, R * 0.52, H * 0.03, H * 0.55, m, { colour: "#c98a34", kind: "gloss", opacity: 0.72, twoSided: true });
  const [z0, z1] = [0.61 * H, H];
  b.parts.push(fittedPart(tagged("shade.outside", lathe([{ r: R, z: z0 }, { r: R * 0.89, z: (z0 + z1) / 2 }, { r: R * 0.78, z: z1 }], O, lit("#f4e8d2", z0, z1, { kind: "pleats", sizeMm: Math.max(12, R * 0.1), soft: true }), { segments: 72 }))));
  for (const [r, z] of [[1, z0], [0.78, z1]] as const) b.parts.push(tagged("trim", torus(r * R, 3.4, vec3(0, 0, z), { colour: "#e6d4b2", kind: "matte" }, { segments: 72 })));
  bulbIn(b, H * 0.78, R * 0.1);
};

export const STANDING: Readonly<Record<string, Recipe>> = {
  "wood-lantern": woodLantern,
  "chased-silver": chasedSilver,
  obelisk,
  "wax-egg": waxEgg,
  chimney,
  "gilt-stand": giltStand,
  "pleated-box": pleatedBox,
  "pleated-cone": pleatedCone,
  "painted-jar": paintedJar,
  "scroll-floor": scrollFloor,
  "scroll-gold": scrollGold,
};
/** The piece this row was photographed as, or null: a form the general recipes build. */
export function standingPiece(ctx: ItemContext, material: MaterialRef, finishes?: PartFinishes): ItemBuild | null {
  if (ctx.lamp?.form !== "traced") return null;
  const b: ItemBuild = { parts: [], material, instanced: [], emitters: [] };
  const [R, H, name] = [Math.min(ctx.widthMm, ctx.depthMm) / 2, ctx.heightMm > 0 ? ctx.heightMm : 400, ctx.lamp.variant ?? ""];
  const recipe = STANDING[name];
  if (recipe) recipe(b, { R, H, count: ctx.count });
  else if (!buildTracedLamp(b, name, { R, H, W: ctx.widthMm, D: ctx.depthMm, mount: mountOf(ctx.lamp) })) return null;
  return worn(b, ctx, name, finishes);
}

/** What wears a row's other shades (the photograph is its first): its foot, unless the shade names the cloth or
 *  the whole piece. */
const SHADE_WEARS: Readonly<Record<string, readonly PartKey[]>> = {
  "16924": ["shade.outside", "trim"],
  "gilt-stand": ["base", "body"],
  "pleated-box": ["base", "stem"],
  "pleated-cone": ["base", "stem"],
  "16864": ["base", "stem", "shade.outside", "trim"],
  "16865": ["base", "stem", "body"],
  "16868": ["base", "stem", "shade.outside", "trim"],
  "16869": ["base", "stem", "shade.outside", "trim"],
  "15691": ["arm", "crystal", "drops"],
};
/** `m` in `colour`: the same stuff, its painting gone when it was painted in colours of its own. */
function inColour(m: MaterialRef, colour: string): MaterialRef {
  const { pattern, hot: _hot, ...plain } = m;
  const kept = pattern && (pattern.kind === "pleats" || pattern.kind === "linen" || pattern.kind === "weave" || pattern.kind === "openwork") ? pattern : undefined;
  return { ...(m.kind === "metal" ? { ...metalMaterial(colour), ...(m.shine ? { shine: m.shine } : {}), ...(m.twoSided ? { twoSided: true } : {}) } : { ...plain, colour }), ...(kept ? { pattern: kept } : {}) };
}
/** The piece in the shade it is asked in, and each part in what the row says of it (lib/catalog/finish.ts): the
 *  recipe's own materials are only what the photograph shows when nothing else is asked. */
function worn(b: ItemBuild, ctx: ItemContext, name: string, finishes?: PartFinishes): ItemBuild {
  const v = ctx.resolved?.variant;
  const shade = v && ctx.product?.variants?.length && ctx.product.variants[0].id !== v.id ? v.swatch : undefined;
  const wears = SHADE_WEARS[name] ?? ["base"];
  // Only the parts this style's editor offers: a level it withholds is never read, not even through a child.
  const said = finishes && { ...finishes, own: Object.fromEntries(Object.entries(finishes.own).filter(([key]) => finishFieldsOf(finishes.kind, ctx.drawStyle, key).length > 0)) };
  const dress = (piece: PartKey | undefined, m: MaterialRef): MaterialRef => {
    // A flame or a filament is the light: never finished.
    if (m.kind === "emissive") return m;
    const now = shade && piece && wears.includes(piece) ? inColour(m, shade) : m;
    const f = piece && said ? saidBelowRoot(said, piece, ctx.drawStyle) : undefined;
    if (!f || !saysSurface(f)) return now;
    const lit = now.kind === "lit" && !f.material;
    return { ...dressedIn(f.material ? materialRefOf(f.material, f.colour) : f.colour ? inColour(now, f.colour) : now, f), ...(lit ? { kind: "lit" as const } : {}), ...(now.twoSided ? { twoSided: true } : {}), ...(now.side ? { side: now.side } : {}) };
  };
  const parts = b.parts.map((p) => {
    const m = p.material ?? b.material;
    const own = dress(p.piece, m);
    return own === m ? p : fittedPart({ ...p, material: own });
  });
  const instanced = b.instanced.map((req) => {
    const own = dress(req.parts[0]?.piece, req.material);
    return own === req.material ? req : redressed(req, own);
  });
  // Nothing here is drawn in the kind's own surface: the build is its first part's, so what that surface says changes nothing.
  return { ...b, material: parts.every((p) => p.material) && parts[0]?.material ? parts[0].material : b.material, parts, instanced };
}

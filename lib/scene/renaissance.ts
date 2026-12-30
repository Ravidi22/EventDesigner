// נברשת רנסנס זהב (Sami 667, row 46016), measured off its photographs: a tall neck of crystal strands,
// a small gold ring with eight candle arms, a wide one with ten, and under it a basket of fifty-two
// strands closing in to a tail of drops. Every stone hangs by itself (./gems.ts).
//
// Heights and radii are the piece's own in metres about the wide ring (z 0), scaled to the row's size:
// 1.25 m across its candles and 2 m tall as the supplier lists it.
//
// PURE. Run: npm run check:scene-gems
import type { ItemBuild } from "./collect";
import { octagonBead, pearDrop } from "./gems";
import type { ItemContext } from "./item-context";

import { ENVELOPE, crystalMaterial, emissiveMaterial } from "./materials";
import { tagged, vec3, type MaterialRef, type Part, type Vec3 } from "./types";

type Line = readonly (readonly [number, number])[];

/** The piece's own reach (a candle's pan), its lowest drop and its crown, metres about the wide ring. */
const REACH = 0.656;
const FOOT = -0.753;
const CROWN = 1.35;

const PLATE: Line = [[0.004, -0.012], [0.03, -0.009], [0.055, 0.002], [0.069, 0.014], [0.071, 0.016], [0.069, 0.017], [0.054, 0.0171], [0.03, 0.0172]];
const PLATE_IN: Line = [[0.004, -0.004], [0.03, -0.002], [0.054, 0.007], [0.069, 0.017]];
const SLEEVE: Line = [[0.004, -0.02], [0.012, -0.016], [0.012, -0.008], [0.0145, -0.006], [0.0145, 0.066], [0.001, 0.068]];
export const BULB: Line = [[0.009, 0.066], [0.012, 0.072], [0.0175, 0.088], [0.0185, 0.098], [0.0165, 0.112], [0.01, 0.13], [0.004, 0.143], [0.001, 0.147]];
export const FILAMENT: Line = [[0.001, 0.08], [0.0042, 0.086], [0.0048, 0.1], [0.0034, 0.114], [0.001, 0.12]];
const BIG_ARM: Line = [[0.418, 0.045], [0.435, 0.082], [0.455, 0.094], [0.474, 0.075], [0.482, 0.02], [0.505, -0.03], [0.54, -0.04], [0.575, -0.012], [0.585, 0.035], [0.585, 0.075]];
const SMALL_ARM: Line = [[0.198, 0.346], [0.212, 0.374], [0.228, 0.382], [0.243, 0.366], [0.25, 0.326], [0.268, 0.294], [0.295, 0.286], [0.322, 0.306], [0.332, 0.346], [0.332, 0.401]];

/** One family of strands: the line each hangs along (top first), how many stand round, the stones'
 *  pitch and radius, and whether each opens on a larger stone. */
const STRANDS: readonly { line: Line; count: number; pitch: number; turn: number; first?: true }[] = [
  { line: [[0.417, -0.004], [0.423, -0.09], [0.424, -0.19], [0.408, -0.3], [0.365, -0.385], [0.295, -0.435], [0.215, -0.45], [0.172, -0.44]], count: 52, pitch: 0.0302, turn: 0, first: true },
  { line: [[0.17, -0.425], [0.176, -0.465], [0.16, -0.515], [0.128, -0.555], [0.098, -0.572]], count: 32, pitch: 0.0285, turn: 2 },
  { line: [[0.194, 0.318], [0.203, 0.25], [0.222, 0.17], [0.25, 0.085]], count: 36, pitch: 0.0295, turn: 1 },
  { line: [[0.09, 1.31], [0.094, 1], [0.092, 0.6], [0.097, 0.38]], count: 16, pitch: 0.0302, turn: 0 },
  { line: [[0.06, 1.31], [0.062, 1], [0.06, 0.6], [0.062, 0.38]], count: 8, pitch: 0.0302, turn: 6 },
];
const CRYSTAL = crystalMaterial();
const STONE = 0.0142;
const LARGE_STONE = 0.0195;

export const WARM: MaterialRef = { colour: "#ffc98a", kind: "glass", opacity: 0.34 };

const rad = (d: number) => (d * Math.PI) / 180;

/** `line` run through a smooth curve, `n` steps a span. */
export function curveOf(line: Line, n: number): [number, number][] {
  const p = [line[0], ...line, line[line.length - 1]];
  const out: [number, number][] = [];
  for (let i = 1; i < p.length - 2; i++)
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const at = (c: 0 | 1) => 0.5 * (2 * p[i][c] + (p[i + 1][c] - p[i - 1][c]) * t + (2 * p[i - 1][c] - 5 * p[i][c] + 4 * p[i + 1][c] - p[i + 2][c]) * t * t + (3 * p[i][c] - 3 * p[i + 1][c] + p[i + 2][c] - p[i - 1][c]) * t ** 3);
      out.push([at(0), at(1)]);
    }
  out.push([line[line.length - 1][0], line[line.length - 1][1]]);
  return out;
}

/** The stones along a line: where each hangs, and how far its strand leans there (degrees). */
export function stonesAlong(line: Line, pitch: number, first?: number): { r: number; z: number; leanDeg: number; large: boolean }[] {
  const c = curveOf(line, 14);
  const run = [0];
  for (let i = 1; i < c.length; i++) run.push(run[i - 1] + Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]));
  const whole = run[run.length - 1];
  const at = (s: number): [number, number] => {
    let i = 1;
    while (i < run.length - 1 && run[i] < s) i++;
    const t = Math.min(1, Math.max(0, (s - run[i - 1]) / (run[i] - run[i - 1] || 1)));
    return [c[i - 1][0] + (c[i][0] - c[i - 1][0]) * t, c[i - 1][1] + (c[i][1] - c[i - 1][1]) * t];
  };
  const out: { r: number; z: number; leanDeg: number; large: boolean }[] = [];
  for (let s = 0; s < whole - pitch * 0.3; ) {
    const large = first !== undefined && !out.length;
    const step = large ? first : pitch;
    const [r, z] = at(s + step / 2);
    const [r1, z1] = at(s + step / 2 - 0.002);
    const [r2, z2] = at(s + step / 2 + 0.002);
    out.push({ r, z, leanDeg: (Math.atan2(r2 - r1, z1 - z2) * 180) / Math.PI, large });
    s += step;
  }
  return out;
}

export function renaissanceBasket(ctx: ItemContext, frame: MaterialRef): ItemBuild {
  const across = Math.min(ctx.widthMm, ctx.depthMm) / 2 / REACH;
  const up = (ctx.heightMm > 0 ? ctx.heightMm : (2 * across * (CROWN - FOOT)) / 2) / (CROWN - FOOT);
  const size = Math.min(across, up);
  const Z = (z: number) => (z - FOOT) * up;
  const b: ItemBuild = { parts: [], material: frame, instanced: [], emitters: [] };
  const add = (piece: "frame" | "column" | "crown" | "arms" | "bobeches" | "candles" | "bulb" | "chain", p: Part) => b.parts.push(tagged(piece, p));
  const place = (r: number, deg: number, z: number): Vec3 => vec3(r * across * Math.cos(rad(deg)), r * across * Math.sin(rad(deg)), Z(z));
  const turned = (line: Line, at: Vec3, material: MaterialRef, segments: number, scale = size): Part => ({ shape: "lathe", profile: line.map(([r, z]) => ({ r: r * scale, z: z * scale })), at, segments, material });
  const twoSided: MaterialRef = { ...frame, twoSided: true };

  // The rings: a band seen from outside and in, a lip under the wide one.
  const band = (r: number, h: number, z: number, piece: "frame" | "crown" = "frame") =>
    add(piece, { shape: "lathe", profile: [{ r: r * across, z: 0 }, { r: (r + 0.003) * across, z: 0.003 * up }, { r: (r + 0.003) * across, z: (h - 0.003) * up }, { r: r * across, z: h * up }], at: vec3(0, 0, Z(z)), segments: 72, material: twoSided });
  band(0.42, 0.106, 0);
  band(0.425, 0.007, -0.006);
  band(0.2, 0.066, 0.318);
  band(0.17, 0.008, -0.418);
  band(0.098, 0.012, -0.572);
  band(0.1, 0.05, 1.3, "crown");
  const bar = (r: number, from: number, to: number, x: number, deg: number, piece: "frame" | "column" = "frame", segments = 6) => {
    const p = place(x, deg, from);
    add(piece, { shape: "cylinder", rTop: r * size, rBottom: r * size, h: (to - from) * up, at: p, segments, material: frame });
  };
  bar(0.011, -0.6, 1.35, 0, 0, "column", 12);
  for (let i = 0; i < 8; i++) bar(0.0035, -0.41, 0.03, 0.165, 45 * i + 11);
  for (let i = 0; i < 4; i++) bar(0.003, 0.35, 1.3, 0.05, 90 * i + 17);
  for (const [z, r] of [[0.03, 0.41], [0.35, 0.19], [-0.41, 0.165], [1.31, 0.1]] as const)
    for (let i = 0; i < 4; i++) add("frame", { shape: "tube", points: [vec3(0, 0, Z(z)), place(r, 90 * i, z)], r: 0.005 * size, radialSegments: 6, tubularSegments: 1, at: vec3(0, 0, 0), material: frame });

  // The candles: a pan, a gold sleeve, a clear flame of a bulb round its filament.
  const lit = emissiveMaterial(ENVELOPE.bulb);
  const bulb = (at: Vec3) => {
    add("bulb", turned(BULB, at, WARM, 12));
    add("bulb", turned(FILAMENT, at, lit, 8));
    b.emitters.push({ at: vec3(at.x, at.y, at.z + 0.1 * size), radiusMm: 34 * (size / 1000) * 1.6, colour: ENVELOPE.bulb, strength: 0.7 });
  };
  const candles = (count: number, turn: number, arm: Line, r: number, z: number, tubeR: number) => {
    const line = curveOf(arm, 3);
    for (let i = 0; i < count; i++) {
      const deg = (360 * i) / count + turn;
      add("arms", { shape: "tube", points: line.map(([q, y]) => place(q, deg, y)), r: tubeR * size, radialSegments: 8, tubularSegments: 36, at: vec3(0, 0, 0), material: frame });
      const at = place(r, deg, z);
      add("bobeches", turned(PLATE, at, twoSided, 24));
      add("bobeches", turned(PLATE_IN, at, twoSided, 24));
      add("candles", turned(SLEEVE, at, frame, 14));
      bulb(at);
    }
  };
  candles(10, 10, BIG_ARM, 0.585, 0.095, 0.0062);
  candles(8, 3, SMALL_ARM, 0.332, 0.421, 0.0056);
  // The lamps inside the basket and over the wide ring.
  for (let i = 0; i < 6; i++)
    for (const [r, z] of [[0.1, -0.33], [0.12, 0.06]] as const) {
      const at = place(r, 60 * i + 23, z);
      add("candles", turned(SLEEVE, at, frame, 10));
      bulb(at);
    }

  // The crystal.
  const stone = (r: number, deg: number, z: number, radius: number, leanDeg = 0) => b.instanced.push(octagonBead(radius * size, { at: place(r, deg, z), material: CRYSTAL, piece: "crystal", leanDeg }));
  for (const f of STRANDS) {
    const stones = stonesAlong(f.line, f.pitch, f.first ? 0.041 : undefined);
    for (let i = 0; i < f.count; i++) for (const s of stones) stone(s.r, (360 * i) / f.count + f.turn, s.z, s.large ? LARGE_STONE : STONE, s.leanDeg);
  }
  const drop = (r: number, deg: number, z: number, w: number, len: number) => b.instanced.push(pearDrop(w * size, len * size, { at: place(r, deg, z), material: CRYSTAL, piece: "crystal" }));
  for (let i = 0; i < 12; i++) {
    stone(0.096, 30 * i, -0.586, STONE);
    drop(0.096, 30 * i, -0.6, 0.039, 0.072);
  }
  for (let i = 0; i < 6; i++) {
    stone(0.058, 60 * i + 11, -0.6, STONE);
    drop(0.058, 60 * i + 11, -0.616, 0.039, 0.072);
  }
  stone(0, 0, -0.625, LARGE_STONE);
  stone(0, 0, -0.652, STONE);
  drop(0, 0, -0.668, 0.04, 0.085);

  if (ctx.chainMm && ctx.chainMm > 0) add("chain", { shape: "cylinder", rTop: 7, rBottom: 7, h: ctx.chainMm, at: vec3(0, 0, Z(CROWN)), segments: 8, material: frame });
  return b;
}

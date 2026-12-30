// מנורת שולחן אפריקאי (Sami 64, row 15570), measured off its photograph: a six-panelled bell of dark
// lace lit from within, two rows of crystal drops along its hem, on a black turned baluster picked out
// in gold over a stepped square plinth.
//
// Radii and heights are the photograph's pixels (966 from plinth to crown), scaled to the row's size.
//
// PURE. Run: npm run check:scene-gems
import type { ItemBuild } from "./collect";
import { octagonBead, pearDrop } from "./gems";
import { mixHex } from "./flowers";
import type { ItemContext } from "./item-context";
import { ENVELOPE, crystalMaterial, metalMaterial } from "./materials";
import { curveOf } from "./renaissance";
import { tagged, vec3, type LatheRelief, type MaterialRef, type Part, type Vec3 } from "./types";

type Line = readonly (readonly [number, number])[];
const TALL = 966;
const REACH = 272;

const BELL: Line = [[272, 603], [248, 642], [205, 692], [165, 750], [137, 812], [116, 880], [102, 930], [98, 966]];
const BASE: readonly { line: Line; gold?: true; relief?: LatheRelief }[] = [
  { line: [[60, 114], [57, 122], [42, 138], [36, 160], [38, 176], [42, 182]] },
  { line: [[38, 180], [43, 184], [43, 189], [38, 193]], gold: true, relief: { kind: "fluted", count: 26, depthMm: 3, zMin: 0, zMax: 1 } },
  { line: [[34, 190], [60, 206], [74, 232], [77, 252], [70, 276], [52, 294], [34, 300]], relief: { kind: "fluted", count: 10, depthMm: 8, zMin: 0, zMax: 1 } },
  { line: [[36, 298], [43, 303], [43, 310], [36, 314]], gold: true, relief: { kind: "fluted", count: 24, depthMm: 3, zMin: 0, zMax: 1 } },
  { line: [[33, 312], [38, 324], [32, 340], [31, 354]] },
  { line: [[30, 352], [38, 366], [43, 384], [42, 398], [34, 408]], relief: { kind: "hobnail", count: 16, depthMm: 4, zMin: 0, zMax: 1 } },
  { line: [[30, 406], [26, 430], [27, 454], [33, 468]] },
  { line: [[34, 466], [44, 474], [42, 482], [30, 490]], gold: true, relief: { kind: "fluted", count: 22, depthMm: 3, zMin: 0, zMax: 1 } },
  { line: [[25, 488], [22, 560], [19, 640], [10, 700]] },
];

export function bellLamp(ctx: ItemContext, shadeColour: string, fringe: MaterialRef): ItemBuild {
  const across = Math.min(ctx.widthMm, ctx.depthMm) / 2 / REACH;
  const up = ctx.heightMm > 0 ? ctx.heightMm / TALL : across;
  const size = Math.min(across, up);
  const black = metalMaterial("#2a2624");
  const gold = metalMaterial("#a9772f");
  const b: ItemBuild = { parts: [], material: black, instanced: [], emitters: [] };
  const add = (piece: "base" | "stem" | "shade.outside" | "shade.inside" | "trim" | "fringe", p: Part) => b.parts.push(tagged(piece, p));
  const at0 = vec3(0, 0, 0);
  const lathe = (line: Line, material: MaterialRef, segments: number, relief?: LatheRelief, scale = size): Part => ({
    shape: "lathe",
    profile: line.map(([r, z]) => ({ r: r * scale, z: z * up })),
    at: at0,
    segments,
    material,
    ...(relief ? { relief: { ...relief, depthMm: relief.depthMm * size } } : {}),
  });

  // The plinth: a slab, a step, the block the baluster stands on.
  const box = (side: number, from: number, to: number, m: MaterialRef, bevel: number) => {
    add("base", { shape: "box", w: side * size, d: side * size, h: (to - from) * up, at: vec3(0, 0, from * up), bevelMm: bevel * size, material: m });
  };
  box(204, 0, 22, black, 3);
  box(186, 22, 34, gold, 3);
  box(176, 34, 44, black, 3);
  box(146, 44, 114, black, 7);
  for (const c of BASE) add("base", lathe(curveOf(c.line, 4), c.gold ? gold : black, 48, c.relief));

  // The cloth, lit from within: warm in front of the bulb, its own dark toward the outline (`lit`).
  const line = curveOf(BELL, 4);
  add("shade.outside", lathe(line, { colour: mixHex(shadeColour, "#6b645c", 0.45), kind: "lit", hot: { colour: "#f0b469", zMm: 775 * up, mm: 118 * up } }, 48, undefined, across));
  add("shade.inside", lathe(line.map(([r, z]) => [r - 3, z] as const), { colour: "#ffdca8", kind: "lit", side: "back" }, 48, undefined, across));
  // The seams of its six panels, and a braid round hem and crown.
  const cord: MaterialRef = { colour: "#26221f", kind: "fabric" };
  for (let k = 0; k < 6; k++) {
    const a = ((60 * k + 30) * Math.PI) / 180;
    add("trim", { shape: "tube", points: line.map(([r, z]) => vec3((r + 1.5) * across * Math.cos(a), (r + 1.5) * across * Math.sin(a), z * up)), r: 3.4 * size, radialSegments: 6, tubularSegments: 28, at: at0, material: cord });
  }
  const braid = (r: number, z: number, h: number) => {
    add("trim", lathe([[r, z], [r + 4, z + h * 0.25], [r + 4, z + h * 0.75], [r - 1, z + h]], cord, 48, undefined, across));
    add("trim", { shape: "torus", r: (r + 3.5) * across, tube: 2.4 * size, at: vec3(0, 0, (z + h * 0.5) * up), segments: 60, material: gold });
  };
  braid(272, 598, 16);
  braid(98, 950, 16);

  // The drops: a thread in the fringe's own finish, a small bead and a pear, long and short by turns.
  const amber: MaterialRef = { ...crystalMaterial(), colour: mixHex(fringe.colour, "#ffc47c", 0.55) };
  const N = 44;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const p = (z: number): Vec3 => vec3(268 * across * Math.cos(a), 268 * across * Math.sin(a), z * up);
    const low = i % 2 ? 40 : 14;
    add("fringe", { shape: "cylinder", rTop: 0.8 * size, rBottom: 0.8 * size, h: (low + 4) * up, at: p(598 - low), segments: 5, material: fringe });
    b.instanced.push(octagonBead(4.2 * size, { at: p(598 - low), material: amber, piece: "fringe" }));
    b.instanced.push(pearDrop(15 * size, 30 * size, { at: p(594 - low), material: amber, piece: "fringe" }));
  }
  b.emitters.push({ at: vec3(0, 0, 745 * up), radiusMm: 60 * size, colour: ENVELOPE.bulb, strength: 1 });
  return b;
}

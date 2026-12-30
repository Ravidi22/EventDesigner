// פמוט ריקו חריטות (Sami 143, row 15757), measured off its photograph: a cast
// column of fluted balls and waisted vases, a chased globe low on it, six acanthus arms with five more
// standing inside them, and a clear glass flame in every socket.
//
// Radii and heights are read off the photograph in its pixels (1,100 from foot to tip), scaled to the
// row's size.
//
// PURE. Run: npm run check:scene-gems
import type { ItemBuild } from "./collect";
import type { ItemContext } from "./item-context";
import { ENVELOPE, crystalMaterial } from "./materials";
import { curveOf } from "./renaissance";
import { tagged, vec3, type LatheRelief, type MaterialRef, type Part, type Vec3 } from "./types";

type Line = readonly (readonly [number, number])[];
const TALL = 1100;
const REACH = 250;

/** The column, foot to bowl: each casting its own turning and its own chasing. */
const COLUMN: readonly { line: Line; relief?: LatheRelief; piece?: "base" }[] = [
  { piece: "base", line: [[0, 0], [104, 0], [106, 8], [103, 17], [95, 22]], relief: { kind: "fluted", count: 24, depthMm: 2.5, zMin: 0, zMax: 1 } },
  { piece: "base", line: [[96, 20], [92, 34], [74, 52], [56, 68], [42, 84], [30, 100], [25, 108]], relief: { kind: "swirl", count: 14, depthMm: 5, zMin: 0, zMax: 1 } },
  { line: [[22, 106], [27, 112], [27, 118], [20, 124], [23, 134], [23, 146], [17, 152]] },
  { line: [[17, 150], [15, 168], [17, 190], [23, 216], [30, 234], [30, 240], [22, 244]], relief: { kind: "fluted", count: 12, depthMm: 2.4, zMin: 0.05, zMax: 0.9 } },
  { line: [[18, 242], [31, 254], [37, 270], [31, 286], [18, 298]], relief: { kind: "fluted", count: 14, depthMm: 4, zMin: 0, zMax: 1 } },
  { line: [[18, 296], [34, 306], [46, 322], [50, 340], [50, 343], [46, 344], [46, 348], [50, 349], [47, 366], [34, 384], [19, 394]], relief: { kind: "hobnail", count: 26, depthMm: 2.4, zMin: 0, zMax: 1 } },
  { line: [[17, 392], [31, 404], [37, 420], [31, 436], [18, 448]], relief: { kind: "fluted", count: 14, depthMm: 4, zMin: 0, zMax: 1 } },
  { line: [[25, 446], [25, 452], [17, 468], [16, 484], [21, 510], [26, 528], [26, 534], [20, 537]], relief: { kind: "fluted", count: 10, depthMm: 2.2, zMin: 0.1, zMax: 0.9 } },
  { line: [[22, 535], [24, 545], [17, 562], [16, 580], [19, 604], [27, 628], [28, 636], [20, 640]], relief: { kind: "fluted", count: 10, depthMm: 2.2, zMin: 0.1, zMax: 0.9 } },
  { line: [[18, 638], [32, 650], [37, 664], [32, 678], [18, 690]], relief: { kind: "fluted", count: 14, depthMm: 4, zMin: 0, zMax: 1 } },
  { line: [[20, 688], [24, 696], [16, 708], [17, 724], [24, 742], [40, 758], [54, 776]], relief: { kind: "fluted", count: 12, depthMm: 2.6, zMin: 0.2, zMax: 1 } },
  { line: [[54, 774], [60, 780], [60, 788], [54, 791], [30, 794], [16, 800]] },
  { line: [[16, 798], [20, 812], [13, 830], [15, 860], [21, 884], [13, 904], [12, 930], [17, 948]], relief: { kind: "fluted", count: 8, depthMm: 2, zMin: 0.05, zMax: 0.95 } },
];
/** A socket about its arm's end: a collar, the fluted bulb, the cup the glass stands in. */
const COLLAR: Line = [[6, -12], [15, -8], [15, -4], [8, 0], [8, 6], [13, 9], [9, 13]];
const KNOB: Line = [[8, 12], [17, 22], [21, 34], [17, 46], [9, 54]];
const CUP: Line = [[9, 53], [19, 60], [20, 63], [16, 64], [6, 62]];
const FLAME: Line = [[4, 63], [12, 68], [15, 78], [13, 92], [7, 104], [2.4, 110], [1.6, 122], [0, 123]];
/** An arm from the bowl up over its shoulder, down and out to its socket; the inner arms stand up. */
const ARM: Line = [[46, 786], [66, 826], [98, 838], [126, 812], [142, 766], [164, 734], [190, 730], [212, 754], [219, 796]];
const INNER: Line = [[34, 792], [50, 836], [76, 846], [96, 820], [110, 812], [116, 836], [113, 862]];

export function ricoCandelabrum(ctx: ItemContext, frame: MaterialRef): ItemBuild {
  const across = Math.min(ctx.widthMm, ctx.depthMm) / 2 / REACH;
  const up = ctx.heightMm > 0 ? ctx.heightMm / TALL : across;
  const size = Math.min(across, up);
  const b: ItemBuild = { parts: [], material: frame, instanced: [], emitters: [] };
  const add = (piece: "base" | "body" | "arms" | "cup" | "candles", p: Part) => b.parts.push(tagged(piece, p));
  const lathe = (line: Line, at: Vec3, material: MaterialRef, segments: number, relief?: LatheRelief): Part => ({
    shape: "lathe",
    profile: curveOf(line, 3).map(([r, z]) => ({ r: Math.max(0, r) * size, z: z * up })),
    at,
    segments,
    material,
    ...(relief ? { relief: { ...relief, depthMm: relief.depthMm * size } } : {}),
  });
  for (const c of COLUMN) add(c.piece ?? "body", lathe(c.line, vec3(0, 0, 0), frame, 48, c.relief));

  const glass: MaterialRef = { ...crystalMaterial(), opacity: 0.28, glass: "clear-solid" };
  const socket = (at: Vec3) => {
    add("cup", lathe(COLLAR, at, frame, 16));
    add("cup", lathe(KNOB, at, frame, 30, { kind: "fluted", count: 10, depthMm: 3, zMin: 0, zMax: 1 }));
    add("cup", lathe(CUP, at, frame, 18));
    add("candles", lathe(FLAME, at, glass, 14));
    b.emitters.push({ at: vec3(at.x, at.y, at.z + 84 * up), radiusMm: 15 * size, colour: ENVELOPE.bulb, strength: 0.1 });
  };
  // A cast curl or leaf in an arm's own plane: thick where it leaves the arm, a point at its end.
  const scroll = (deg: number, line: readonly (readonly [number, number])[], r: [number, number]) => {
    const a = (deg * Math.PI) / 180;
    add("arms", { shape: "sweep", path: line.map(([q, z]) => vec3(q * across * Math.cos(a), q * across * Math.sin(a), z * up)), r: [r[0] * size, r[1] * size], section: "round", at: vec3(0, 0, 0), segments: 7, material: frame });
  };
  const curl = (cr: number, cz: number, from: number, start: number, turn: number): [number, number][] =>
    Array.from({ length: 15 }, (_, i) => {
      const t = i / 14;
      const q = from * (1 - 0.78 * t);
      const g = start + turn * t;
      return [cr + q * Math.cos(g), cz + q * Math.sin(g)];
    });
  const arms = (n: number, turn: number, line: Line, inner: boolean) => {
    const c = curveOf(line, 6);
    for (let i = 0; i < n; i++) {
      const deg = (360 * i) / n + turn;
      const a = (deg * Math.PI) / 180;
      const end = line[line.length - 1];
      scroll(deg, c, inner ? [8, 6] : [10, 7]);
      if (inner) scroll(deg, curl(62, 822, 20, 2.2, -5), [5, 2.4]);
      else {
        // The volute under the shoulder, the one that turns out over the dip, and the leaves along it.
        scroll(deg, curl(88, 800, 27, 1.9, -5.4), [6.5, 2.6]);
        scroll(deg, curl(158, 782, 26, 3.6, -5.2), [6, 2.4]);
        for (const [k, back] of [[8, 1], [15, 1], [23, -1], [30, -1], [37, -1], [44, -1]] as const) {
          const [q, z] = c[k];
          const [q1, z1] = c[k + 1];
          const l = Math.hypot(q1 - q, z1 - z) || 1;
          const [tx, tz] = [(q1 - q) / l, (z1 - z) / l];
          // Out of the arm's outer side, bent along it.
          const [nx, nz] = [tz * -back, tx * back];
          scroll(deg, [0, 0.35, 0.7, 1].map((t): [number, number] => [q + tx * 26 * t + nx * (6 + 13 * t * t), z + tz * 26 * t + nz * (6 + 13 * t * t)]), [7, 1]);
        }
      }
      socket(vec3(end[0] * across * Math.cos(a), end[0] * across * Math.sin(a), end[1] * up));
    }
  };
  arms(6, 100, ARM, false);
  arms(5, 126, INNER, true);
  socket(vec3(0, 0, 948 * up));
  return b;
}

// THE ARMED PIECES, measured off the suppliers' photographs (docs/decisions/scene-3d.md "Cut crystal
// and gold"): the Maria Theresa chandelier in all its sizes and colours, the crystal candelabrum with
// cloth shades, the EAST candlestick and the gold IRON chandelier. Each is built from one kit - an arm
// run through a curve, a scalloped dish, a candle, stones that each hang by themselves - to the row's
// own width and height.
//
// PURE. Run: npm run check:scene-gems
import { ITEM_COPIES_MAX } from "@/lib/catalog/arrange";
import type { PartKey } from "@/lib/catalog/part-registry";
import type { ItemBuild } from "./collect";
import { octagonBead, pearDrop } from "./gems";
import type { ItemContext } from "./item-context";
import { ENVELOPE, crystalMaterial, emissiveMaterial, metalMaterial } from "./materials";
import { BULB, FILAMENT, WARM, curveOf, stonesAlong } from "./renaissance";
import { tint } from "./pattern";
import { tagged, vec3, type MaterialRef, type Part, type Vec3 } from "./types";

export type Line = readonly (readonly [number, number])[];
const rad = (d: number) => (d * Math.PI) / 180;
const polar = (r: number, deg: number, z: number): Vec3 => vec3(r * Math.cos(rad(deg)), r * Math.sin(rad(deg)), z);
export const CRYSTAL: MaterialRef = { ...crystalMaterial(), glass: "beads" };
const ENVELOPE_GLASS: MaterialRef = { ...WARM, glass: "bulb", noShadow: true };
const FILAMENT_LIT: MaterialRef = { ...emissiveMaterial(ENVELOPE.bulb), noShadow: true };
const SILVER = metalMaterial("#C0C4C8");

/** An arm of glass is a solid of cut crystal in its colour; of anything else, itself. Black glass
 *  is built as a black mirror: seen through it was smoke, and in gloss the candles beside it turned it to pewter. */
export function cutArm(m: MaterialRef): MaterialRef {
  if (m.kind !== "glass" && m.kind !== "crystal") return m;
  const n = parseInt(m.colour.slice(1), 16);
  const [low, high] = [Math.min(n >> 16, (n >> 8) & 255, n & 255) / 255, Math.max(n >> 16, (n >> 8) & 255, n & 255) / 255];
  if (high < 0.3) return metalMaterial(m.colour);
  return { ...crystalMaterial(low > 0.7 ? undefined : m.colour), opacity: low > 0.7 ? 0.28 : 0.62, noShadow: true, glass: low > 0.7 ? "clear-solid" : "tinted" };
}

/** What the kit is told about the piece it builds. */
export interface Kit {
  b: ItemBuild;
  stone: MaterialRef;
  /** The pears', where the strands are another glass than they (pale chains, blue drops): those are the arms' glass,
   *  since the row's crystal colour is the pears'. */
  drop?: MaterialRef;
  /** The part its stones are, where they are a ring's own; absent = the crystal. */
  stones?: PartKey;
  /** A strung bead's radius, mm. */
  bead: number;
}

/** Flutes round a turning: how many, how deep, and how far they turn as they climb (degrees over its height). */
interface Flutes {
  count: number;
  depthMm: number;
  twistDeg?: number;
}

/** A turned body, plain or fluted. A fluted one is a skin of its own few rows, each flute four points: the
 *  lathe's pressed relief is for one vase looked at closely, and forty dishes of it were half a million
 *  triangles. The flutes fade in from the body's foot and lie flat where it is too thin to carry them. */
export function turned(line: Line, r: number, h: number, at: Vec3, material: MaterialRef, segments: number, flutes?: Flutes): Part {
  if (!flutes) return { shape: "lathe", profile: line.map(([q, z]) => ({ r: Math.max(0, q) * r, z: z * h })), at, segments, material };
  const round = flutes.count * 4;
  const rows = line.map(([q, z], i) => {
    const R = Math.max(0.2, q * r);
    const depth = Math.min(flutes.depthMm, R * 0.16) * Math.min(1, i / 2, (line.length - 1 - i) / 2);
    const turn = rad(flutes.twistDeg ?? 0) * (i / (line.length - 1));
    return Array.from({ length: round }, (_, j) => {
      const g = (2 * Math.PI * j) / round;
      const out = R - depth * (0.5 - 0.5 * Math.cos(g * flutes.count));
      return vec3(out * Math.cos(g + turn), out * Math.sin(g + turn), z * h);
    });
  });
  return { shape: "sheet", rows, closed: true, at, material };
}

export const put = (k: Kit, piece: PartKey, p: Part) => k.b.parts.push(tagged(piece, p));
/** A thing the piece holds many of (an arm, a dish, a lamp), built once at its own origin and stood wherever it
 *  is wanted: a hall's chandeliers of one size share it, and the viewer draws the far ones simpler
 *  (components/scene/scene-forms.ts). `what` tells it from the piece's other parts. */
export function repeat(k: Kit, piece: PartKey, what: string, p: Part, at: Vec3, rotationDeg = 0) {
  const material = p.material!;
  k.b.instanced.push({ key: `armed:${what}:${JSON.stringify(material)}`, parts: [tagged(piece, p)], material, tag: { type: "item" }, at: { at: vec3(fine(at.x), fine(at.y), fine(at.z)), rotationDeg: fine(rotationDeg) } });
}
const fine = (n: number) => Math.round(n * 100) / 100;
const O = vec3(0, 0, 0);
export const bead = (k: Kit, at: Vec3, r = k.bead, leanDeg = 0) => k.b.instanced.push(octagonBead(r, { at, material: k.stone, piece: k.stones ?? (k.drop ? "arms" : "crystal"), leanDeg }));
export const pear = (k: Kit, at: Vec3, w: number, len: number) => k.b.instanced.push(pearDrop(w, len, { at, material: k.drop ?? k.stone, piece: k.stones ?? "crystal" }));

/** A strand of stones along a line of (r, z) in mm at one bearing, a pear at its end. */
export function strand(k: Kit, line: Line, deg: number, drop = 0) {
  for (const s of stonesAlong(line, k.bead * 2.15)) bead(k, polar(s.r, deg, s.z), k.bead, s.leanDeg);
  if (!drop) return;
  const [r, z] = line[line.length - 1];
  pear(k, polar(r, deg, z), drop * 0.46, drop);
}

/** Stones on a chain that hangs between two points, `sag` below their chord. */
export function garland(k: Kit, a: Vec3, c: Vec3, sag: number) {
  const n = Math.max(3, Math.round((Math.hypot(c.x - a.x, c.y - a.y, c.z - a.z) + sag) / (k.bead * 2.3)));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    bead(k, vec3(a.x + (c.x - a.x) * t, a.y + (c.y - a.y) * t, a.z + (c.z - a.z) * t - sag * 4 * t * (1 - t)));
  }
}

/** A tapering bar bent in the plane of one bearing. */
export const bar = (line: Line, deg: number, r: [number, number], material: MaterialRef, segments = 8): Part => ({
  shape: "sweep",
  path: line.map(([q, z]) => polar(q, deg, z)),
  r,
  section: "round",
  at: vec3(0, 0, 0),
  segments,
  material,
});

/** A curl in the plane of a bearing: from its outer turn in to its eye. */
export const curl = (cr: number, cz: number, from: number, start: number, turn: number, n = 16): [number, number][] =>
  Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    const q = from * (1 - 0.8 * t);
    return [cr + q * Math.cos(start + turn * t), cz + q * Math.sin(start + turn * t)];
  });

/** A cut dish, its rim in scallops: outside and in, z 0 at its foot and .3 at its lip. */
export const DISH: Line = [[0.1, 0], [0.42, 0.02], [0.72, 0.09], [0.93, 0.21], [1, 0.3], [0.95, 0.3], [0.8, 0.19], [0.5, 0.09], [0.1, 0.07]];
/** The turned knob a dish stands on. */
export const KNOB: Line = [[0.02, -0.42], [0.2, -0.36], [0.26, -0.24], [0.13, -0.12], [0.3, 0], [0.12, 0.05]];

/** A candle's place at an arm's end: the knob, the dish, the sleeve. Returns the sleeve's top. */
export function socket(k: Kit, at: Vec3, r: number, sleeve: { r: number; h: number }, glass: MaterialRef, wax: MaterialRef, pans?: MaterialRef): Vec3 {
  const pan = pans ?? glass;
  const size = `${fine(r)}:${fine(sleeve.r)}:${fine(sleeve.h)}`;
  repeat(k, "bobeches", `knob:${size}`, turned(KNOB, r, r, O, pan, 12), at);
  repeat(k, "bobeches", `dish:${size}`, turned(DISH, r, r, O, pan, 36, { count: 12, depthMm: r * 0.07 }), at);
  repeat(k, "candles", `sleeve:${size}`, { shape: "cylinder", rTop: sleeve.r, rBottom: sleeve.r, h: sleeve.h, at: O, segments: 12, material: wax }, vec3(at.x, at.y, at.z + r * 0.07));
  return vec3(at.x, at.y, at.z + r * 0.07 + sleeve.h);
}

/** A flame-shaped lamp, `h` tall, standing on `at`. */
export function flame(k: Kit, at: Vec3, h: number, strength: number) {
  const s = h / 0.081;
  const from = (line: Line): Line => line.map(([r, z]) => [r, z - 0.066]);
  repeat(k, "bulb", `bulb:${fine(h)}`, turned(from(BULB), s, s, O, ENVELOPE_GLASS, 8), at);
  repeat(k, "bulb", `filament:${fine(h)}`, turned(from(FILAMENT), s * 1.9, s * 1.08, O, FILAMENT_LIT, 8), at);
  k.b.emitters.push({ at: vec3(at.x, at.y, at.z + h * 0.45), radiusMm: h * 0.6, colour: ENVELOPE.bulb, strength });
}

/** The pears round a dish: `n` on two stones each, a longer one under its middle. */
export function dishDrops(k: Kit, at: Vec3, r: number, n: number, len: number, turn: number) {
  for (let i = 0; i < n; i++) {
    const p = polar(r * 0.93, (360 * i) / n + turn, 0);
    const z = at.z + r * 0.2;
    bead(k, vec3(at.x + p.x, at.y + p.y, z - k.bead), k.bead);
    pear(k, vec3(at.x + p.x, at.y + p.y, z - k.bead * 2), len * 0.44, len);
  }
  bead(k, vec3(at.x, at.y, at.z - r * 0.42 - k.bead * 1.4), k.bead * 1.4);
  pear(k, vec3(at.x, at.y, at.z - r * 0.42 - k.bead * 2.8), len * 0.56, len * 1.25);
}

/** What a chandelier here is dressed in: lib/scene/overhead.ts ChandelierLook. */
export interface ArmedLook {
  frame: MaterialRef;
  arms: MaterialRef;
  part: (key: PartKey) => MaterialRef | undefined;
  candles: MaterialRef;
  armShade: (kind: true | "tube") => MaterialRef;
  stone: (piece: PartKey, built?: MaterialRef) => MaterialRef;
}

/** A tier's dishes: how far out and how high, as shares of the radius and the height, and its share of the arms. */
const TIERS: Record<number, readonly (readonly [number, number, number])[]> = {
  1: [[0.87, 0.505, 1]],
  2: [[0.87, 0.505, 0.64], [0.55, 0.62, 0.36]],
  3: [[0.87, 0.505, 0.44], [0.6, 0.6, 0.33], [0.36, 0.69, 0.23]],
  4: [[0.87, 0.48, 0.38], [0.64, 0.575, 0.28], [0.42, 0.67, 0.2], [0.23, 0.77, 0.14]],
};
/** A great one, far taller than it is wide, traced from the blue one's photograph (46216): every ring of arms on its own
 *  curve, the third rising beside the column and arching out. Each line in shares of the radius and the height, and
 *  its share of the arms. */
const TALL: readonly (readonly [Line, number])[] = [
  [[[0.05, 0.235], [0.22, 0.222], [0.48, 0.226], [0.72, 0.262], [0.86, 0.308], [0.93, 0.348]], 0.38],
  [[[0.05, 0.25], [0.2, 0.25], [0.36, 0.276], [0.5, 0.33], [0.6, 0.392], [0.69, 0.448]], 0.24],
  [[[0.05, 0.262], [0.2, 0.28], [0.33, 0.345], [0.36, 0.43], [0.28, 0.505], [0.24, 0.55], [0.34, 0.573], [0.48, 0.578], [0.57, 0.608]], 0.2],
  [[[0.03, 0.655], [0.1, 0.66], [0.19, 0.685], [0.27, 0.728], [0.33, 0.778]], 0.18],
];
/** The column from the hub up: cut balls and waists. */
const COLUMN: Line = [[0.02, 0.34], [0.045, 0.35], [0.07, 0.375], [0.06, 0.4], [0.028, 0.415], [0.022, 0.44], [0.05, 0.47], [0.058, 0.49], [0.026, 0.52], [0.02, 0.56], [0.036, 0.6], [0.052, 0.63], [0.024, 0.655], [0.02, 0.7], [0.042, 0.735], [0.046, 0.755], [0.02, 0.785], [0.018, 0.84], [0.034, 0.87], [0.036, 0.885], [0.014, 0.91], [0.012, 0.96], [0.026, 0.975], [0.02, 0.992], [0.004, 1]];

/** נברשת מריה תרזה: tiers of cut arms from one hub, a dish and a candle on each, garlands from dish to
 *  dish, a crown of six scrolls, and strands off the lowest arms themselves, longest in the middle. */
export function mariaTheresa(ctx: ItemContext, look: ArmedLook): ItemBuild {
  const R = Math.min(ctx.widthMm, ctx.depthMm) / 2;
  const spec = ctx.chandelier;
  const cut = cutArm(look.arms);
  const tinted = cut.glass === "tinted";
  const stands = ctx.heightMm > 0 ? ctx.heightMm : 2 * R;
  const tall = (spec?.tiers ?? 2) >= 4 && stands > 3 * R;
  // How long the strands under the arms are: a coloured one wears few and short, a clear one a whole skirt. What they
  // leave empty the arms take, so the piece keeps its height: it is built taller and lowered (`down`).
  const few = cut.glass !== "clear-solid" || (spec?.crystals === "garlands" && (spec?.tiers ?? 2) < 3);
  // The great one's coloured glass is clearer: light runs through it.
  const glass: MaterialRef = tall && tinted ? { ...cut, colour: tint(cut.colour, "#7fc0ff", 0.4), opacity: 0.6 } : cut;
  const full = tall ? 1 : spec?.tiers === 1 ? 0.3 : few ? 0.5 : 0.85;
  const down = tall ? 0 : 0.34 * (1 - full);
  const H = stands / (1 - down);
  // Every arm the row states: the count a picture draws stops at 24, and these go to 45.
  const stated = Math.round(Number(ctx.product?.categoryFields?.arms));
  const n = Math.min(ITEM_COPIES_MAX, Math.max(3, stated > ctx.count ? stated : Math.round(ctx.count)));
  const tiers = TIERS[Math.min(4, Math.max(1, spec?.tiers ?? 2))];
  const metal = look.frame.kind === "metal" ? look.frame : glass.kind === "metal" ? glass : SILVER;
  const hub = tall ? 0.225 : 0.395;
  const core = look.part("column") ?? (tall && tinted ? { ...crystalMaterial(tint(look.arms.colour, "#d2e8ff", 0.5)), opacity: 0.6, glass: "tinted" } : look.frame.kind === "metal" ? glass : cutArm(look.frame));
  const b: ItemBuild = { parts: [], material: metal, instanced: [], emitters: [] };
  const pale: MaterialRef | null = tinted ? { ...crystalMaterial(tint(look.arms.colour, "#ffffff", tall ? 0.58 : 0.22)), opacity: 0.7, noShadow: true, glass: "tinted" } : null;
  const stone = look.stone("crystal", CRYSTAL);
  const k: Kit = { b, stone: tall && tinted ? { ...stone, colour: tint(look.arms.colour, "#d8ecff", 0.72) } : stone, drop: tall && tinted ? stone : undefined, bead: Math.max(5, R * (tall ? 0.0085 : 0.0098)) };
  const shares = tall ? TALL.map(([, share]) => share) : tiers.map(([, , share]) => share);
  const counts = shares.map((share) => Math.max(3, Math.round(n * share)));
  counts[0] = Math.max(3, n - counts.slice(1).reduce((a, c) => a + c, 0));

  put(k, "column", { shape: "cylinder", rTop: R * 0.005, rBottom: R * 0.005, h: H * (0.985 - hub), at: vec3(0, 0, H * hub), segments: 8, material: metal });
  put(k, "column", turned(curveOf(tall ? COLUMN.map(([q, z]): [number, number] => [q * 0.95, 0.2 + ((z - 0.34) / 0.66) * 0.8]) : COLUMN, 3), R * 1.15, H, vec3(0, 0, 0), core, 24, { count: 12, depthMm: R * 0.006 }));
  // The hub every arm is held in.
  put(k, "column", turned([[0.02, -0.03], [0.1, -0.026], [0.125, -0.008], [0.125, 0.012], [0.1, 0.022], [0.03, 0.026]], R, H, vec3(0, 0, H * hub), tinted ? glass : metal, 40));

  const dish = R * (tall ? 0.075 : Math.min(0.125, (2.5 * tiers[0][0]) / counts[0]));
  // The great one's cups are clear, and its sleeves dark.
  const cups = look.part("bobeches") ?? (tall && tinted ? { ...CRYSTAL, opacity: 0.4 } : undefined);
  const sleeve: MaterialRef = tall && !look.part("candles") ? { colour: "#22252c", kind: "gloss" } : look.candles;
  let low: Line = [];
  const wax = { r: R * (tall ? 0.012 : 0.0165), h: H * (tall ? 0.026 : 0.052) };
  const lamp = Math.min(0.7, 16 / n);
  const rings = tall ? TALL.map(([line]): readonly [number, number] => [line[line.length - 1][0], line[line.length - 1][1] + 0.012]) : tiers;
  rings.forEach(([tr, tz], t) => {
    const r = tr * R - (tr > 0.8 ? Math.max(0, tr * R + dish - R) : 0);
    const h = 0.4 + 0.035 * t;
    const up = tz - h;
    const line: Line = tall ? TALL[t][0] : [[0.05, h], [0.17 * tr, h + 0.028], [0.34 * tr, h + 0.02], [0.55 * tr, h - 0.025 + up * 0.1], [0.77 * tr, h - 0.022 + up * 0.36], [0.94 * tr, h + up * 0.74], [r / R, tz - 0.012]];
    const path = curveOf(line, 4);
    if (!t) low = path;
    const m = counts[t];
    const turn = (180 / m) * (t % 2) + 7 * t;
    const len = Math.min(dish * 0.6, H * 0.036);
    const at: Vec3[] = [];
    for (let i = 0; i < m; i++) {
      const deg = (360 * i) / m + turn;
      repeat(k, "arms", `arm:${fine(R)}:${fine(H)}:${tiers.length}:${t}:${m}`, { shape: "tube", points: path.map(([q, z]) => vec3(q * R, 0, z * H)), r: R * 0.0125, radialSegments: 7, tubularSegments: tall ? 36 : 26, at: O, material: glass }, O, deg);
      // Coloured glass is drawn in a twist: a paler thread winds round it, and collars join its lengths.
      if (pale) {
        const winds = Math.round(path.length * 1.6);
        const thread = Array.from({ length: winds * 6 + 1 }, (_, j) => {
          const u = (j / (winds * 6)) * (path.length - 1);
          const from = Math.min(path.length - 2, Math.floor(u));
          const [[q0, z0], [q1, z1]] = [path[from], path[from + 1]];
          const [dx, dz] = [(q1 - q0) * R, (z1 - z0) * H];
          const long = Math.hypot(dx, dz) || 1;
          const [side, out] = [Math.cos((j / 6) * 2 * Math.PI) * R * 0.0115, Math.sin((j / 6) * 2 * Math.PI) * R * 0.0115];
          return vec3(q0 * R + dx * (u - from) - (dz / long) * out, side, z0 * H + dz * (u - from) + (dx / long) * out);
        });
        repeat(k, "arms", `twist:${fine(R)}:${fine(H)}:${tiers.length}:${t}:${m}`, { shape: "tube", points: thread, r: R * 0.0042, radialSegments: 4, tubularSegments: winds * 6, at: O, material: pale }, O, deg);
        for (let j = 3; j < path.length - 1; j += 4) repeat(k, "arms", `collar:${fine(R)}`, { shape: "sphere", r: R * 0.019, at: O, segments: 10, material: { ...glass, colour: tint(look.arms.colour, "#08104a", 0.35), opacity: 0.85 } } as Part, polar(path[j][0] * R, deg, path[j][1] * H));
      }
      const p = polar(r, deg, tz * H + dish * 0.3);
      at.push(p);
      const top = socket(k, p, dish, wax, glass, sleeve, cups);
      if (spec?.armShades === "tube") {
        put(k, "armShades", turned([[1, 0], [1, 1]], dish * 0.44, H * 0.115, vec3(p.x, p.y, p.z + dish * 0.12), look.armShade("tube"), 20));
        b.emitters.push({ at: vec3(top.x, top.y, top.z), radiusMm: dish * 0.5, colour: ENVELOPE.bulb, strength: lamp });
      } else flame(k, top, H * 0.032, spec?.armShades ? lamp * 0.3 : lamp);
      if (spec?.armShades === true) put(k, "armShades", turned([[1, 0], [0.56, 1]], dish * 0.92, H * 0.085, vec3(p.x, p.y, top.z - H * 0.024), look.armShade(true), 28));
      dishDrops(k, p, dish, n > 24 ? 5 : 6, len, deg);
      // Pears along the arm's underside.
      for (const s of full > 0.6 && !t ? [] : n > 24 ? [12, 19] : [9, 15, 20]) {
        const [q, z] = path[Math.min(path.length - 1, s)];
        const c = polar(q * R, deg, z * H - R * 0.0125 - k.bead);
        bead(k, c);
        pear(k, vec3(c.x, c.y, c.z - k.bead), len * 0.4, len * 0.9);
      }
    }
    // The garlands from dish to dish, and from every dish in to the column.
    for (let i = 0; i < m; i++) {
      const [a, c] = [at[i], at[(i + 1) % m]];
      const gap = Math.hypot(a.x - c.x, a.y - c.y);
      garland(k, vec3(a.x, a.y, a.z - dish * 0.1), vec3(c.x, c.y, c.z - dish * 0.1), Math.min(gap * 0.28, H * 0.07));
      const next = rings[t + 1];
      const inner = polar(next ? next[0] * R * 0.6 : R * 0.05, (360 * i) / m + turn, H * (next ? next[1] + 0.03 : 0.8));
      if (m <= 12 || i % 2 === 0) garland(k, inner, vec3(a.x * 0.9, a.y * 0.9, a.z + dish * 0.2), H * 0.035);
    }
  });

  // The crown: scrolls out of the column, strands from each to the next and down to the column.
  const scroll: [number, number][] = [[0.02, 0.8], [0.1, 0.815], [0.2, 0.845], [0.255, 0.885], [0.24, 0.93], [0.185, 0.945], [0.155, 0.92], [0.175, 0.9]];
  const upper: [number, number][] = [[0.015, 0.9], [0.06, 0.915], [0.115, 0.945], [0.12, 0.975], [0.085, 0.985], [0.07, 0.968]];
  for (let i = 0; i < 6; i++) {
    const deg = 60 * i + 15;
    const crown = look.part("crown") ?? glass;
    put(k, "crown", { shape: "tube", points: curveOf(scroll, 3).map(([q, z]) => polar(q * R, deg, z * H)), r: R * 0.0095, radialSegments: 7, tubularSegments: 26, at: vec3(0, 0, 0), material: crown });
    put(k, "crown", { shape: "tube", points: curveOf(upper, 3).map(([q, z]) => polar(q * R, deg + 30, z * H)), r: R * 0.0075, radialSegments: 7, tubularSegments: 20, at: vec3(0, 0, 0), material: crown });
    const tip = polar(0.25 * R, deg, 0.885 * H);
    garland(k, vec3(tip.x * 0.96, tip.y * 0.96, tip.z), polar(0.25 * R * 0.96, deg + 60, 0.885 * H), H * 0.045);
    strand(k, [[0.255 * R, 0.875 * H], [0.257 * R, 0.8 * H]], deg, H * 0.032);
    strand(k, [[0.12 * R, 0.94 * H], [0.123 * R, 0.86 * H]], deg + 30, H * 0.028);
    garland(k, polar(0.02 * R, deg, 0.985 * H), vec3(tip.x * 0.92, tip.y * 0.92, tip.z + H * 0.055), H * 0.02);
  }

  // The strands: each off an arm of the lowest ring, or off a string of stones drawn from arm to arm, so nothing hangs
  // on a ring of its own. Their feet lie in a bowl: lowest under the hub, rising to the dishes.
  const lows = counts[0];
  const step = 360 / lows;
  const armAt = (q: number) => {
    const past = low.findIndex(([x]) => x >= q);
    if (past < 1) return low[past < 0 ? low.length - 1 : 0][1];
    const [[x0, z0], [x1, z1]] = [low[past - 1], low[past]];
    return z0 + ((z1 - z0) * (q - x0)) / (x1 - x0 || 1);
  };
  const foot = down + 0.045;
  const edge = low[low.length - 1][0];
  const deep = (armAt(edge * 0.2) - foot) * H * 1.06;
  for (const [s, between] of [[0.14, 1], [0.28, 1], [0.43, 1], [0.58, 2], [0.74, 2], [0.89, 3], [1, 0]] as const) {
    const q = edge * s;
    const gap = (2 * Math.PI * q * R) / lows;
    const top = armAt(q) * H - R * 0.0125 - k.bead;
    const sag = Math.min(gap * 0.16, H * 0.022);
    // No more of them than hang clear of each other.
    const room = between ? Math.max(1, Math.min(between + 1, Math.floor(gap / (k.bead * (n > 30 ? 11 : 6))))) : 1;
    const close = gap < k.bead * (n > 30 ? 11 : 5);
    for (let i = 0; i < lows; i += close ? 2 : 1) {
      if (between && !close) garland(k, polar(q * R, step * i, top), polar(q * R, step * (i + 1), top), sag);
      for (let j = 0; j < room; j++) {
        const u = j / room;
        const z = top - sag * 4 * u * (1 - u);
        const long = deep * (1 - 0.7 * s) * ((i * 3 + j) % 3 === 1 ? 0.86 : 1) * (full < 0.6 && j ? 0.7 : 1);
        const drop = H * ((i + j) % 2 ? 0.03 : 0.038) * (tall ? 0.6 : 1);
        if (long > drop) strand(k, [[q * R, z - k.bead], [q * R, z - long + drop]], step * (i + u), drop);
      }
    }
  }
  strand(k, [[0, (hub - 0.035) * H], [0, (foot + 0.03) * H]], 0);
  bead(k, vec3(0, 0, (foot + 0.023) * H), k.bead * 1.6);
  pear(k, vec3(0, 0, (foot + 0.011) * H), H * 0.03, H * 0.056);

  if (ctx.chainMm && ctx.chainMm > 0) put(k, "chain", { shape: "cylinder", rTop: 7, rBottom: 7, h: ctx.chainMm, at: vec3(0, 0, H), segments: 8, material: look.part("chain") ?? metal });
  if (down) {
    const lower = (p: Vec3): Vec3 => vec3(p.x, p.y, p.z - down * H);
    b.parts = b.parts.map((p) => ({ ...p, at: lower(p.at) }));
    b.instanced = b.instanced.map((c) => ({ ...c, at: { ...c.at, at: lower(c.at.at) } }));
    b.emitters = b.emitters.map((l) => ({ ...l, at: lower(l.at) }));
  }
  return b;
}

/** נברשת קריסטל בכלוב (BAKARA CAGE, 35091): one ring of cut arms low in a tall round birdcage of thin black bars. */
export function crystalCage(ctx: ItemContext, look: ArmedLook): ItemBuild {
  const R = Math.min(ctx.widthMm, ctx.depthMm) / 2;
  const H = ctx.heightMm > 0 ? ctx.heightMm : 4 * R;
  const black = look.frame;
  const inside = mariaTheresa(
    { ...ctx, widthMm: 1.86 * R, depthMm: 1.86 * R, heightMm: 0.84 * H, chainMm: 0, chandelier: { ...ctx.chandelier, tiers: 1, crystals: "strands" } },
    { ...look, frame: SILVER, arms: look.part("arms") ?? crystalMaterial() },
  );
  const up = (p: Vec3): Vec3 => vec3(p.x, p.y, p.z + 0.09 * H);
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
  for (let i = 0; i < 48; i++) repeat(k, "frame", `cage:${fine(R)}:${fine(H)}`, { shape: "tube", points: path, r: wire, radialSegments: 5, tubularSegments: 24, at: O, material: black }, O, 7.5 * i);
  for (const z of [0.008, 0.2, 0.41, 0.62, 0.86]) put(k, "frame", { shape: "lathe", profile: [{ r: 0.985 * R - 2, z: 0 }, { r: 0.985 * R + 3, z: 0 }, { r: 0.985 * R + 3, z: H * 0.009 }, { r: 0.985 * R - 2, z: H * 0.009 }, { r: 0.985 * R - 2, z: 0 }], at: vec3(0, 0, z * H - H * 0.0045), segments: 64, material: black });
  put(k, "crown", { shape: "cylinder", rTop: 0.13 * R, rBottom: 0.13 * R, h: H * 0.008, at: vec3(0, 0, H * 0.992), segments: 24, material: black });
  put(k, "frame", { shape: "cylinder", rTop: wire, rBottom: wire, h: 0.08 * H, at: vec3(0, 0, 0.915 * H), segments: 6, material: black });
  if (ctx.chainMm && ctx.chainMm > 0) put(k, "chain", { shape: "cylinder", rTop: 7, rBottom: 7, h: ctx.chainMm, at: vec3(0, 0, H), segments: 8, material: look.part("chain") ?? black });
  return b;
}

/** נברשת איירון גולד: two crowns of thick feathered arms on one stem, long strands under the lower. */
export function ironGold(ctx: ItemContext, look: ArmedLook): ItemBuild {
  const R = Math.min(ctx.widthMm, ctx.depthMm) / 2;
  const H = ctx.heightMm > 0 ? ctx.heightMm : 2 * R;
  const gold = look.frame;
  const arms = look.arms;
  const n = Math.max(6, Math.round(ctx.count));
  const b: ItemBuild = { parts: [], material: gold, instanced: [], emitters: [] };
  const k: Kit = { b, stone: look.stone("crystal", CRYSTAL), bead: Math.max(5, R * 0.0105) };
  const stem: Line = [[0.03, 0.34], [0.09, 0.36], [0.15, 0.4], [0.16, 0.44], [0.1, 0.475], [0.04, 0.5], [0.025, 0.54], [0.045, 0.565], [0.028, 0.59], [0.022, 0.64], [0.05, 0.67], [0.1, 0.7], [0.115, 0.735], [0.07, 0.77], [0.03, 0.8], [0.024, 0.85], [0.05, 0.875], [0.03, 0.905], [0.02, 0.95], [0.036, 0.97], [0.012, 1]];
  put(k, "column", turned(curveOf(stem, 3), R, H, vec3(0, 0, 0), look.part("column") ?? gold, 48, { count: 16, depthMm: R * 0.007 }));
  const pan: Line = [[0.02, -0.5], [0.24, -0.4], [0.3, -0.2], [0.16, -0.06], [0.62, 0.06], [1, 0.22], [1, 0.28], [0.6, 0.15], [0.1, 0.12]];
  const lamp = Math.min(0.7, 16 / n);
  const upperN = Math.max(3, Math.round(n / 3));
  for (const [m, line, thick, turn] of [
    [n - upperN, [[0.1, 0.44], [0.2, 0.4], [0.36, 0.315], [0.55, 0.268], [0.74, 0.29], [0.88, 0.355], [0.935, 0.44]], 0.042, 0],
    [upperN, [[0.07, 0.735], [0.14, 0.7], [0.25, 0.63], [0.38, 0.6], [0.5, 0.635], [0.585, 0.71], [0.61, 0.79]], 0.034, 180 / upperN],
  ] as const) {
    const c = curveOf(line as Line, 5).map(([q, z]): [number, number] => [q * R, z * H]);
    const end = c[c.length - 1];
    const w = thick * R;
    // One arm with its leaves, at bearing 0, and the pan at its end.
    const arm: Part[] = [];
    {
      const deg = 0;
      arm.push(bar(c, deg, [w * 0.62, w * 0.34], arms, 10));
      // Leaves lying along the arm, over it and under it, each lapping the one before.
      for (let j = 2; j < c.length - 3; j += 2)
        for (const side of [1, -1]) {
          const [q, z] = c[j];
          const [q1, z1] = c[j + 1];
          const l = Math.hypot(q1 - q, z1 - z) || 1;
          const [tx, tz] = [(q1 - q) / l, (z1 - z) / l];
          const [nx, nz] = [-tz * side, tx * side];
          const s = w * (1.15 - (0.45 * j) / c.length);
          arm.push(bar([0, 0.3, 0.62, 0.85, 1].map((v): [number, number] => [q + tx * s * 3 * v + nx * s * (0.3 + 0.42 * v * v), z + tz * s * 3 * v + nz * s * (0.3 + 0.42 * v * v)]), deg, [s * 0.5, s * 0.06], arms, 6));
        }
      // The scroll under the arm's shoulder.
      arm.push(bar(curl(c[7][0], c[7][1] + w * 1.5, w * 1.5, -1.5, side(m) * 5.2), deg, [w * 0.3, w * 0.1], arms, 6));
    }
    const name = `iron:${fine(R)}:${fine(H)}:${m}:${thick}`;
    for (let i = 0; i < m; i++) {
      const deg = (360 * i) / m + turn;
      const material = arm[0].material!;
      b.instanced.push({ key: `armed:${name}:${JSON.stringify(material)}`, parts: arm.map((p) => tagged("arms", p)), material, tag: { type: "item" }, at: { at: O, rotationDeg: fine(deg) } });
      const at = polar(end[0], deg, end[1]);
      const r = R * 0.05;
      repeat(k, "bobeches", `pan:${name}`, turned(pan, r, r, O, look.part("bobeches") ?? arms, 24, { count: 12, depthMm: r * 0.05 }), vec3(at.x, at.y, at.z + r * 0.45));
      const sleeve = H * 0.045;
      repeat(k, "candles", `sleeve:${name}`, { shape: "cylinder", rTop: R * 0.015, rBottom: R * 0.017, h: sleeve, at: O, segments: 12, material: gold }, vec3(at.x, at.y, at.z + r * 0.55));
      flame(k, vec3(at.x, at.y, at.z + r * 0.55 + sleeve), H * 0.04, lamp);
      // Strands from the arm's belly, a ball and a pear at their ends.
      if (thick > 0.04)
        for (const [j, foot] of [[6, 0.1], [11, 0.03], [17, 0.06], [22, 0.14]] as const) {
          const [q, z] = c[Math.min(j, c.length - 1)];
          strand(k, [[q, z - w * 0.6], [q, (z + foot * H) / 2], [q, foot * H + H * 0.035]], deg + (j % 2 ? 4 : -4), H * 0.035);
        }
      else for (const j of [8, 14, 20]) strand(k, [[c[j][0], c[j][1] - w * 0.6], [c[j][0], c[j][1] - H * 0.075]], deg, H * 0.03);
    }
  }
  // Under the hub, and the crown's leaves.
  for (let i = 0; i < 9; i++) strand(k, [[0.1 * R, 0.355 * H], [0.1 * R, (0.25 + 0.035 * (i % 2)) * H]], 40 * i, H * 0.034);
  strand(k, [[0, 0.335 * H], [0, 0.17 * H]], 0, H * 0.05);
  for (let i = 0; i < 8; i++) {
    put(k, "crown", bar(curveOf([[0.03, 0.86], [0.09, 0.875], [0.15, 0.91], [0.16, 0.95], [0.12, 0.965], [0.1, 0.94]], 3).map(([q, z]): [number, number] => [q * R, z * H]), 45 * i, [R * 0.017, R * 0.005], look.part("crown") ?? gold, 7));
    strand(k, [[0.158 * R, 0.93 * H], [0.16 * R, 0.85 * H]], 45 * i, H * 0.028);
  }
  if (ctx.chainMm && ctx.chainMm > 0) put(k, "chain", { shape: "cylinder", rTop: 9, rBottom: 9, h: ctx.chainMm, at: vec3(0, 0, H), segments: 8, material: look.part("chain") ?? gold });
  return b;
}
const side = (n: number) => (n % 2 ? 1 : -1);

/** What a candlestick here is dressed in: lib/scene/items.ts CandlestickLook. */
export interface ArmedCandleLook {
  frame: MaterialRef;
  arms: MaterialRef;
  candles: (built: MaterialRef) => MaterialRef;
  drops: (built: MaterialRef) => MaterialRef;
  shade: MaterialRef;
}
const WAX: MaterialRef = { colour: "#f6f0e2", kind: "matte" };

/** פמוט קריסטל עם אהילונים: a stem of cut crystal in stacked castings, arms of glass, a dish hung with
 *  stones under each candle and a pleated cloth shade over it, one more standing in the middle. */
export function crystalCandelabrum(ctx: ItemContext, look: ArmedCandleLook): ItemBuild {
  const S = Math.min(ctx.widthMm, ctx.depthMm) / 2 / 382;
  const H = ctx.heightMm > 0 ? ctx.heightMm : 1372 * S;
  const V = H / 1372;
  const u = Math.min(S, V);
  const glass = cutArm(look.arms);
  const body = cutArm(look.frame);
  const b: ItemBuild = { parts: [], material: body, instanced: [], emitters: [] };
  const k: Kit = { b, stone: look.drops(CRYSTAL), bead: 6.4 * u };
  put(k, "base", turned(curveOf([[0, 0], [118, 0], [122, 10], [112, 24], [80, 40], [44, 62], [26, 88], [20, 104]], 3), S, V, vec3(0, 0, 0), body, 48, { count: 16, depthMm: 6 * S }));
  // The stem, casting on casting: a fluted baluster and the ball between it and the next.
  const casting: Line = [[14, 0], [30, 14], [34, 30], [22, 48], [18, 70], [26, 100], [40, 124], [42, 136], [24, 146], [14, 150]];
  for (let i = 0; i < 5; i++) {
    const z = 100 + i * 148;
    put(k, "body", turned(curveOf(casting, 3), S, V * 0.99, vec3(0, 0, z * V), body, 40, { count: 10, depthMm: 5 * S }));
    // The stones that skirt each joint.
    for (let j = 0; j < 12; j++) {
      const p = polar(42 * S, 30 * j + 12 * i, (z + 128) * V);
      bead(k, p, 7 * u);
      pear(k, vec3(p.x, p.y, p.z - 7 * u), 15 * u, (j % 2 ? 34 : 44) * u);
    }
  }
  put(k, "body", { shape: "cylinder", rTop: 5 * S, rBottom: 5 * S, h: 1010 * V, at: vec3(0, 0, 60 * V), segments: 8, material: SILVER });
  // A dish low on the stem, hung round.
  const low = vec3(0, 0, 640 * V);
  put(k, "bobeches", turned(DISH, 92 * S, 92 * S, low, glass, 40, { count: 14, depthMm: 5 * S }));
  dishDrops(k, low, 92 * S, 14, 52 * u, 0);

  const outer = Math.max(3, Math.round(ctx.count) - 1);
  const dish = 74 * S;
  const stand = (at: Vec3) => {
    const top = socket(k, at, dish, { r: 13 * S, h: 78 * V }, glass, look.candles(WAX));
    put(k, "shades", turned([[93, 0], [55, 178]], S, V, vec3(at.x, at.y, at.z + 62 * V), look.shade, 32));
    b.emitters.push({ at: vec3(top.x, top.y, top.z + 45 * V), radiusMm: 60 * S, colour: ENVELOPE.bulb, strength: 0.12 });
  };
  const line = curveOf([[16, 840], [50, 880], [96, 896], [140, 866], [190, 838], [240, 862], [276, 920], [288, 976]], 4);
  const at: Vec3[] = [];
  for (let i = 0; i < outer; i++) {
    const deg = (360 * i) / outer + 90;
    repeat(k, "arms", `candelabrum:${fine(S * 1000)}:${fine(H)}`, { shape: "tube", points: line.map(([q, z]) => vec3(q * S, 0, z * V)), r: 9.5 * S, radialSegments: 8, tubularSegments: 28, at: O, material: glass }, O, deg);
    const p = polar(288 * S, deg, 986 * V + dish * 0.3);
    at.push(p);
    stand(p);
    dishDrops(k, p, dish, 9, 46 * u, deg);
    for (const j of [8, 13, 18, 22]) {
      const [q, z] = line[j];
      const c = polar(q * S, deg, z * V - 16 * u);
      bead(k, c);
      pear(k, vec3(c.x, c.y, c.z - 6 * u), 18 * u, 42 * u);
    }
  }
  for (let i = 0; i < outer; i++) {
    const [a, c] = [at[i], at[(i + 1) % outer]];
    garland(k, a, c, 70 * V);
    garland(k, polar(30 * S, (360 * i) / outer + 90, 1040 * V), vec3(a.x * 0.8, a.y * 0.8, a.z), 46 * V);
  }
  const mid = vec3(0, 0, 1112 * V);
  put(k, "body", turned(curveOf([[16, 838], [34, 862], [44, 892], [26, 926], [18, 956], [30, 990], [36, 1010], [20, 1040], [14, 1080], [22, 1100]], 3), S, V, vec3(0, 0, 0), body, 40, { count: 10, depthMm: 5 * S }));
  stand(mid);
  dishDrops(k, mid, dish, 9, 46 * u, 0);
  return b;
}

/** פמוט איסט: a chased foot, a cage of six cast rods with a collar at every joint, five arms with a
 *  plate each and drops under it, lyre scrolls, and a last plate at the top. */
export function eastCandlestick(ctx: ItemContext, look: ArmedCandleLook): ItemBuild {
  const S = Math.min(ctx.widthMm, ctx.depthMm) / 2 / 258;
  const H = ctx.heightMm > 0 ? ctx.heightMm : 885 * S;
  const V = H / 885;
  const u = Math.min(S, V);
  const cast = look.frame;
  const arms = look.arms;
  const b: ItemBuild = { parts: [], material: cast, instanced: [], emitters: [] };
  const k: Kit = { b, stone: look.drops(CRYSTAL), bead: 5 * u };
  const cl = (piece: PartKey, line: Line, relief?: Flutes, seg = 40) => put(k, piece, turned(curveOf(line, 3), S, V, vec3(0, 0, 0), cast, seg, relief && { ...relief, depthMm: relief.depthMm * S }));
  const mm = (line: Line) => line.map(([q, z]): [number, number] => [q * S, z * V]);
  // The foot: a chased hem, leaves in a swirl up its bell, a neck.
  cl("base", [[0, 0], [136, 0], [140, 8], [137, 18], [126, 24]], { count: 40, depthMm: 3 }, 72);
  cl("base", [[127, 22], [118, 34], [92, 52], [66, 72], [46, 96], [36, 118], [34, 132]], { count: 16, depthMm: 7, twistDeg: 70 }, 80);
  cl("base", [[34, 130], [46, 136], [48, 144], [40, 150]], { count: 18, depthMm: 2 }, 54);
  // The cage.
  const rod = curveOf([[42, 142], [44, 180], [41, 222], [37, 290], [38, 340], [46, 392], [60, 432], [58, 466], [44, 500], [34, 528]], 3);
  for (let i = 0; i < 6; i++) put(k, "body", bar(mm(rod), 60 * i + 30, [6.4 * u, 5.4 * u], cast, 9));
  put(k, "body", { shape: "cylinder", rTop: 7 * S, rBottom: 7 * S, h: 400 * V, at: vec3(0, 0, 140 * V), segments: 12, material: cast });
  for (const z of [210, 280, 355, 425, 495]) {
    const near = rod.reduce((m, p) => (Math.abs(p[1] - z) < Math.abs(m[1] - z) ? p : m));
    for (let i = 0; i < 6; i++) {
      const p = polar(near[0] * S, 60 * i + 30, z * V);
      put(k, "body", turned(curveOf([[0.5, -13], [8, -9], [10, -4], [8, -1], [11, 0], [8, 1], [10, 4], [8, 9], [0.5, 13]], 2), S, V, p, cast, 14));
    }
  }
  cl("body", [[20, 520], [40, 526], [52, 534], [50, 544], [30, 552], [24, 562], [34, 574], [52, 586], [54, 594], [30, 602], [14, 612]], { count: 14, depthMm: 2.6 }, 56);
  // The core between the scrolls, up to the fluted knob and the top plate.
  cl("body", [[14, 608], [18, 624], [25, 646], [26, 660], [16, 682], [10, 706], [17, 726], [12, 744], [12, 776], [20, 792], [30, 806], [34, 826], [30, 844], [18, 852], [16, 858]], { count: 12, depthMm: 3 }, 48);
  const plate: Line = [[8, -14], [18, -8], [12, 0], [30, 6], [50, 12], [55, 20], [55, 26], [51, 26], [46, 17], [20, 13], [17, 15], [17, 30], [14, 30], [14, 16], [0, 15]];
  const cup = (at: Vec3, scale: number) => put(k, "cup", turned(plate, S * scale, V * scale, at, cast, 40, { count: 20, depthMm: 1.6 * S }));
  cup(vec3(0, 0, 858 * V), 0.88);

  const outer = Math.max(3, Math.round(ctx.count) - 1);
  const line = curveOf([[26, 600], [48, 626], [74, 634], [104, 606], [142, 588], [178, 602], [199, 632], [203, 652]], 4);
  for (let i = 0; i < outer; i++) {
    const deg = (360 * i) / outer + 90;
    put(k, "arms", bar(mm(line), deg, [10.5 * u, 7.5 * u], arms, 9));
    put(k, "arms", bar(mm(curl(92, 632, 17, 2.6, -5.4)), deg, [5 * u, 2 * u], arms, 7));
    put(k, "arms", bar(mm(curl(160, 612, 15, 3.4, -5.2)), deg, [4.6 * u, 1.8 * u], arms, 7));
    for (const [j, s] of [[9, 1], [13, -1], [17, -1], [20, -1]] as const) {
      const [q, z] = line[j];
      const [q1, z1] = line[j + 1];
      const l = Math.hypot(q1 - q, z1 - z) || 1;
      const [tx, tz] = [(q1 - q) / l, (z1 - z) / l];
      put(k, "arms", bar(mm([0, 0.4, 0.75, 1].map((v): [number, number] => [q + tx * 24 * v - tz * s * (5 + 11 * v * v), z + tz * 24 * v + tx * s * (5 + 11 * v * v)])), deg, [5.5 * u, 1 * u], arms, 7));
    }
    const at = polar(203 * S, deg, 662 * V);
    cup(at, 1);
    // Two drops under each plate, one on a longer chain.
    for (const [d, n, len] of [[-34, 2, 40], [34, 4, 46]] as const) {
      const p = polar(d * S, deg + 90, 0);
      for (let j = 0; j < n; j++) bead(k, vec3(at.x + p.x, at.y + p.y, at.z - (2 + 11 * j) * V), 5 * u);
      pear(k, vec3(at.x + p.x, at.y + p.y, at.z - (2 + 11 * n - 5) * V), 24 * u, len * V);
    }
    // The lyre: a scroll up from the hub, in at its waist and out to its curl.
    const lyre = curveOf([[18, 600], [48, 632], [74, 676], [66, 724], [44, 756], [42, 786], [62, 812], [86, 806], [94, 786], [80, 776]], 3);
    put(k, "arms", bar(mm(lyre), deg + 180 / outer, [10 * u, 5 * u], arms, 9));
    put(k, "arms", bar(mm(curl(48, 690, 18, 0.6, 5.2)), deg + 180 / outer, [5 * u, 2 * u], arms, 7));
    put(k, "arms", bar(mm([[62, 730], [74, 744], [80, 764], [76, 778]]), deg + 180 / outer, [5 * u, 1 * u], arms, 6));
  }
  return b;
}

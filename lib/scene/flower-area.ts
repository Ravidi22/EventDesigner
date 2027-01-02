// A FLOWER AREA in the room (EVE-211): a garden on the floor or a layer under the ceiling, many square
// metres of flowers at their REAL size (FlowerDrawSpec.area; lib/catalog/flower-draw.ts composeArea).
//
// Its section is a BED: the flowers rise over the first stretch from the rim — as wide as the bed is
// high, or as the shape is deep — and then stay level, a little uneven. A ceiling is the same body turned
// over by its caller (./overhead.ts), as every hung arrangement is. Under the flowers lies dark foliage in
// clumps that follow the same section, and on the ground between them. Where the area has more ground than
// the budget has flowers, the clumps carry a SECOND LAYER of far flowers of their own (`lowOnes`), so a
// hundred square metres are as full of flowers as five.
//
// DETAIL FALLS WITH DISTANCE, in cells of CELL_MM as the place settings are (./tableware.ts): near, each
// flower is a simple head (./area-heads.ts), a few of them the plant's own model; past the budget's
// `nearMm` every one is its far form, 24 triangles. The two of a pair share a cell and a group, so they swap at the same moment.
// Pure. Run: npm run check:scene-flower-area
import { areaShapes, composeArea, COVER_PACK, type FlowerDrawSpec, type FlowerItem } from "@/lib/catalog/flower-draw";
import { coverSpots, insidePoly, polyArea, type CoverPoint } from "@/lib/catalog/flower-cover";
import type { InstanceRequest, ItemBuild } from "./collect";
import type { CoverPiece } from "./flower-cover";
import { headLook, headPart, mixHex, plantOfItem } from "./flowers";
import { foliageMaterial } from "./materials";
import { HEADED_PLANTS } from "./plant-mesh";
import { type LeafCard, type MaterialRef, type NodeTag, type Part, type Transform, transform, vec3 } from "./types";

/** What the flower areas of a scene may draw TOGETHER (spec §7): instances of every sort, a near and a far
 *  one for each flower and the foliage under them included; how many flowers are the plant's own model;
 *  and up to where a flower is its near head — before the viewer's `lodScale`. */
export interface AreaBudget {
  instances: number;
  modelled: number;
  nearMm: number;
}
export const AREA_BUDGET: AreaBudget = { instances: 12000, modelled: 400, nearMm: 5500 };
/** A phone's: the same flowers, fewer of them modelled, petals up to 2 m (its lodScale halves this). */
export const AREA_BUDGET_PHONE: AreaBudget = { instances: 12000, modelled: 150, nearMm: 4000 };

const CELL_MM = 2000;
/** The bed's top is uneven by this share of its height at most, and never by more than this. */
const UNEVEN_SHARE = 0.08;
const UNEVEN_MM = 25;
/** How far a ceiling's flowers bulge out of its bed, in clouds. */
const BULGE_MM = 70;
/** A foliage clump every this far; at most this many, and past that each covers more ground. */
const CLUMP_STEP_MM = 200;
const CLUMP_MAX = 900;
/** A clump's height over its width, at most: flatter in a low bed, so it stays under the flowers. */
const CLUMP_SQUASH = 0.6;
/** …and in mm: a very wide one is a mat, not a hill the flowers float over. */
const CLUMP_UP_MM = 150;
/** How far past the outline the foliage may reach. */
const CLUMP_OVER_MM = 80;
/** …and how near it, and how near its middle, overhead: at the top of a ceiling's edge are flowers. */
const CLUMP_HUNG_MM = -25;
const HUNG_RIM_MM = 90;
/** Overhead, the row of small ones right behind the edge's flowers: what those stand in. */
const RIM_HUNG_MM = [105, 190];
/** …and in a high one a row of them under its very top too, once that is this far from the first. */
const TOP_ROW_MM = 50;
/** The rim's own clumps, this far apart, a row at each distance in: the wide ones inside cannot reach it. */
const RIM_STEP_MM = 150;
const RIM_IN_MM = [45, 190];
const RIM_MAX = 600;
/** …and neither takes more than this share of the budget, so a small one is flowers before it is leaves. */
const CLUMP_SHARE = 0.15;
const RIM_SHARE = 0.1;
const FOLIAGE_LEAST = 30;
/** When the budget is full, the small flowers go first, down to this share of them. */
const FILL_LEAST = 0.25;
/** On one clump at most this many flowers of the second layer; one no wider than this (its radius) is small. */
const LOW_MOST = 12;
const LOW_R = 65;
/** …over the leaves of their clump, a wide one sunk among them so it stands no higher than the rest. */
const LOW_LIFT_MM = 22;
/** The rows of flowers along the edge: how far in, and how far apart; the share of the budget they may take;
 *  and how uneven they stand. A bed is a wall at its rim, so the rows are even up its SIDE (about 6, 15, 24, 31 and
 *  37 cm up one of 45 cm), not across the ground: twelve cm in was ten cm up, and the next row already 24. */
const EDGE_ROWS = [[4, 92], [28, 98], [70, 104], [130, 112], [205, 122]] as const;
/** …overhead: its top line, its foot, and between the two. */
const EDGE_ROWS_HUNG = [[12, 125], [70, 150], [35, 150]] as const;
const EDGE_SHARE = 0.2;
const EDGE_RAGGED_MM = 90;
/** The clumps at a bed's rim carry this many far flowers of their own: they fill its side between the rows, and
 *  cost the budget nothing however many areas share it. */
const RIM_LOW = 4;
/** An area no larger than this has its rim's flowers in their near form. */
const BESIDE_MM2 = 12e6;
/** Half as wide as one of these is. */
const RIM_WIDE = 125;
/** …and none of its flowers' middles is nearer the ground than this share of itself: dipped into the bed's own
 *  contact shadow, a white one was grey underneath. The ground is where it is to one of these steps. */
const LOW_CLEAR = 0.9;
const RIM_GROUND_MM = 20;
/** The slope at the edge is filled in with one more of every flower on it no wider than this. */
const EDGE_MOST_R = 100;
/** The lowest a clump's top may be: at the very rim the bed is lower than its flowers are thick. */
const LOWEST_TOP_MM = 20;
/** The leaves on the ground lie this high: clear of the floor and of its contact shadow. */
const GROUND_MM = 12;
const LEAF = "#8fae84";
/** What every area's own green is drawn toward under its flowers: living leaves, in their shade. */
const UNDER_GREEN = "#43643a";

type Head = Extract<FlowerItem, { t: "head" | "fill" }>;
const deg = (rad: number) => (rad * 180) / Math.PI;

/** The bed's surface `d` mm in from the rim of a shape `dep` deep: how high, and how far a flower on it
 *  leans out. */
export function bedAt(heightMm: number, dep: number, d: number): { z: number; lean: number } {
  const edge = Math.max(1, Math.min(heightMm, dep));
  const u = 1 - Math.min(1, d / edge);
  const s = Math.sqrt(Math.max(0, 1 - u * u));
  return { z: heightMm * s, lean: deg(Math.atan2(u * heightMm, Math.max(1e-6, s * edge))) };
}

/** Points along an outline `every` mm (farther, past `max` of them), `inMm` inside it, each with how far in it really is (less at a corner). */
export function rimSpots(poly: readonly CoverPoint[], every: number, inMm: number, max: number): { x: number; y: number; d: number }[] {
  const sides = poly.map((a, i) => ({ a, b: poly[(i + 1) % poly.length] })).map((e) => ({ ...e, len: Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y) })).filter((e) => e.len > 0);
  const step = Math.max(every, sides.reduce((n, e) => n + e.len, 0) / Math.max(1, max));
  const out: { x: number; y: number; d: number }[] = [];
  let next = step / 2;
  for (const { a, b, len } of sides) {
    const [ux, uy] = [(b.x - a.x) / len, (b.y - a.y) / len];
    for (; next < len; next += step) {
      const [x, y] = [a.x + ux * next, a.y + uy * next];
      // Inside is one side or the other; a band thinner than this has neither, and the clump stands on the line.
      const q = [1, -1].map((w) => ({ x: x - uy * w * inMm, y: y + ux * w * inMm })).find((c) => insidePoly(poly, c.x, c.y)) ?? { x, y };
      const d = Math.min(...sides.map((e) => {
        const u = Math.max(0, Math.min(1, ((q.x - e.a.x) * (e.b.x - e.a.x) + (q.y - e.a.y) * (e.b.y - e.a.y)) / e.len ** 2));
        return Math.hypot(q.x - e.a.x - u * (e.b.x - e.a.x), q.y - e.a.y - u * (e.b.y - e.a.y));
      }));
      out.push({ ...q, d });
    }
    next -= len;
  }
  return out;
}

/** What a head is in an area: a mophead, a rose or a peony wears its picture (./area-heads.ts); a small
 *  flower is a cloud of florets; any other is the plant's own petals. Never a ball. */
type Look = "mop" | "rosette" | "rosette-full" | "cloud" | null;
function lookOf(it: { t: string; kind: string; r: number }): Look {
  const p = headPart(it);
  if (p.shape === "blob") return it.kind === "hydrangea" ? "mop" : "cloud";
  return p.shape === "bloom" && p.form === "rose" ? "rosette" : p.shape === "bloom" && p.form === "peony" ? "rosette-full" : null;
}
/** A far flower: 24 triangles, in the same picture. */
const FAR = { mop: "mop-far", rosette: "rosette-far", "rosette-full": "rosette-far", cloud: "bump" } as const;
const farForm = (look: Look) => (look ? FAR[look] : ("bump" as const));
const bump = (it: Head): Part => ({ shape: "bloom", form: farForm(lookOf(it)), r: Math.round(it.r), at: vec3(0, 0, 0), seed: 1 });
/** What a head is made of: its picture, cut out where single florets are its outline, or plain petals (a
 *  plant's own model, and what has no picture). */
function skin(look: Look, colour: string, hung: boolean, as: "near" | "far" | "own"): MaterialRef {
  const petals = !look || as === "own" || (look === "cloud" && as === "far");
  const kind = petals ? "petal" : as === "near" && (look === "mop" || look === "cloud") ? "florets" : "blooms";
  return { colour, kind, ...(hung ? { hung: true as const } : {}) };
}

/** A daisy's heart, before the flower's own colour tints it. */
const DAISY_HEART = "#ffd75e";
/** How much wider or narrower than the mix's size one mophead is than the next. */
const MOP_VARIES = 0.15;
const mopScale = (look: Look, x: number, y: number) => (look === "mop" ? 1 + MOP_VARIES * Math.sin(x * 0.0371 + y * 0.0523) : 1);

/** The simple near head. */
function simple(it: Head): Part {
  const look = lookOf(it);
  const p = headPart(it);
  if (look && "seed" in p) return { shape: "bloom", form: look, r: it.r, at: vec3(0, 0, 0), seed: p.seed ?? 1 };
  // A daisy's sixteen thin rays round a brown button were a burr from a metre off.
  return it.kind === "daisy" && p.shape === "bloom" ? { ...p, form: "ray", petals: undefined, disc: DAISY_HEART } : p;
}

/** Sprigs over a clump `r` wide and `up` high: leaves are what the eye finds between the flowers, not a
 *  smooth mound. They stand up among the heads with their tips level with them, never lie across one. Two
 *  triangles each, cut out by their own alpha. */
const SPRIG_MM = 118;
function sprigs(r: number, up: number): LeafCard[] {
  const n = Math.max(4, Math.min(12, Math.round((r / 50) ** 2)));
  return Array.from({ length: n }, (_, i) => {
    const out = Math.sqrt((i + 0.5) / n);
    const a = i * 2.39996;
    const j = ((i * 37) % 11) / 11;
    return {
      x: Math.round(r * 0.95 * out * Math.cos(a)), y: Math.round(r * 0.95 * out * Math.sin(a)), z: Math.round(up * Math.sqrt(1 - out * out * 0.9) + 6),
      size: Math.round(SPRIG_MM * (0.8 + 0.4 * j)), yawDeg: Math.round((a * 180) / Math.PI - 90 + (j - 0.5) * 60 + 360) % 360, pitchDeg: Math.round(38 + 22 * j), tile: i % 4, shade: 0.72 + 0.34 * j,
    };
  });
}

/** …and over the BACK of one near a ceiling's edge, where it is open above: seen from outside its smooth back
 *  was a green hump behind the flowers. In the clump's frame, z up into the room below. */
const BACK_MM = 420;
const BACK_OPEN_MM = 100;
const backs = (r: number, up: number): LeafCard[] =>
  [0, 70].flatMap((turn) => sprigs(r, up).map((c, i) => {
    const [s, k] = [Math.sin((turn * Math.PI) / 180), Math.cos((turn * Math.PI) / 180)];
    return { ...c, x: Math.round(c.x * k - c.y * s), y: Math.round(c.x * s + c.y * k), yawDeg: (c.yawDeg + turn) % 360, z: 4 - Math.round(c.z * 0.85), size: Math.round(c.size * (turn ? 0.95 : 1.25)), pitchDeg: 180 - c.pitchDeg, shade: c.shade * (i % 2 ? 1 : 0.8) };
  }));

/** One sprig of the mix's own greens at the edge: from its foot out along +x and up, 100 long. */
const EDGE_SPRIG: LeafCard[] = [[34, 0, 0, 58], [22, 24, 42, 46], [22, -24, -42, 50]].map(([x, y, turn, pitchDeg], i) => ({ x, y, z: 26, size: 92 - i * 8, yawDeg: (270 + turn) % 360, pitchDeg, tile: i, shade: 1 - i * 0.08 }));

/** GREENERY TRAILING from a ceiling area, in its hung frame (z 0 its underside, `H` its top): strands off
 *  its edge, no two beside each other alike, a few short ones from under it, and, where the space above it is
 *  open (`overMm`), sprigs standing up and out along the top: what keeps the layer from reading as a slab with a cut edge. At most `max` of them. */
const TRAIL_STEP_MM = 210;
const TRAIL_LONG_MM = [130, 210, 300, 430];
/** No strand reaches further than this under the underside the crew hangs it by. */
const TRAIL_UNDER_MM = 140;
/** Along a strand, a card every this many mm: closer than a card is long, so it never comes apart. */
const TRAIL_CARD_MM = 34;
/** One from under the layer starts this far up in it, where even its hollows have flowers. */
const TRAIL_FROM_MM = 90;
const trailCards = (long: number) => Math.round(long / TRAIL_CARD_MM);
const trailSize = (i: number, of: number) => Math.round(104 - (36 * i) / of);
/** How far down a strand's last leaf reaches from where it starts. */
const trailReach = (long: number) => (trailCards(long) - 1) * TRAIL_CARD_MM + 30 + trailSize(trailCards(long) - 1, trailCards(long)) / 2;
export function areaTrails(spec: FlowerDrawSpec, H: number, tag: NodeTag, max: number, overMm: number): InstanceRequest[] {
  const { clusters } = composeArea(spec);
  const col = clusters.flat().find((it): it is Extract<FlowerItem, { t: "green" }> => it.t === "green")?.col ?? LEAF;
  const material: MaterialRef = { colour: mixHex(col, UNDER_GREEN, 0.7), kind: "leaves" };
  const strand = (long: number): LeafCard[] => Array.from({ length: trailCards(long) }, (_, i) => {
    return { x: Math.round(9 * Math.sin(i * 1.9)), y: Math.round(9 * Math.cos(i * 2.3)), z: -(i * TRAIL_CARD_MM + 30), size: trailSize(i, trailCards(long)), yawDeg: (i * 97) % 360, pitchDeg: 168, tile: i % 4, shade: 1 - 0.22 * ((i * 5) % 3) / 2 };
  });
  const out: InstanceRequest[] = [];
  const put = (key: string, cards: LeafCard[], x: number, y: number, z: number, turn: number) => out.push({ key: `area-trail:${col}:${key}`, parts: [{ shape: "leaves", at: vec3(0, 0, 0), centre: vec3(0, 0, 60), cards }], material, tag, at: transform(vec3(x, y, z), turn), castShadow: false });
  const shapes = areaShapes(spec);
  const each = Math.floor(max / shapes.length);
  for (const [k, s] of shapes.entries()) {
    rimSpots(s.poly, TRAIL_STEP_MM, 25, Math.floor(each * 0.4)).forEach((q, i) => {
      // Even numbers of their own, from the place alone, so the same drawing trails the same.
      const j = Math.abs(Math.sin(i * 12.9898 + spec.seed + k) * 43758.5453) % 1;
      const from = H * (0.72 + 0.25 * ((j * 7) % 1));
      const long = TRAIL_LONG_MM.filter((l) => trailReach(l) <= from + TRAIL_UNDER_MM);
      if (long.length) put(`l${long[Math.floor(j * long.length)]}`, strand(long[Math.floor(j * long.length)]), q.x, q.y, from, j * 360);
      if (j > 0.35 && overMm > 100) put("up", UP_SPRIG, q.x, q.y, H - 75 + 75 * ((j * 13) % 1), (j * 1777) % 360);
    });
    coverSpots([s], { step: 620, inset: 260, seed: spec.seed + 5, max: Math.floor(each * 0.2) }).spots.forEach((q, i) => put(`l${TRAIL_LONG_MM[i % 2]}`, strand(TRAIL_LONG_MM[i % 2]), q.x, q.y, Math.max(TRAIL_FROM_MM, trailReach(TRAIL_LONG_MM[i % 2]) - TRAIL_UNDER_MM), (i * 137) % 360));
  }
  return out;
}
const UP_SPRIG: LeafCard[] = [0, 1, 2].map((i) => ({ x: i * 14 - 14, y: 12 - i * 12, z: 34, size: 150 - i * 16, yawDeg: i * 120, pitchDeg: 32 + i * 9, tile: i + 1, shade: 0.94 - i * 0.07 }));

/** A clump of foliage as what a flower may stand in: a ball `r` wide, `squash` of it high. */
interface Mound {
  x: number;
  y: number;
  z: number;
  r: number;
  squash: number;
}
/** The sprigs on a clump stand this far over it, and a head sits in them by this share of itself. */
const HELD_OVER_MM = 35;
const HELD_SHARE = 0.65;
/** The height nearest to `z` at which a head `r` wide at (`x`, `y`) touches one of `mounds`; null where none is in reach: no flower can be there. */
function settler(mounds: readonly Mound[]): (x: number, y: number, z: number, r: number) => number | null {
  if (!mounds.length) return (_x, _y, z) => z;
  const cell = mounds.reduce((n, m) => Math.max(n, m.r), 0) + HELD_OVER_MM + 120;
  const cells = new Map<string, Mound[]>();
  const key = (i: number, j: number) => `${i}:${j}`;
  for (const m of mounds) {
    const k = key(Math.floor(m.x / cell), Math.floor(m.y / cell));
    cells.set(k, [...(cells.get(k) ?? []), m]);
  }
  return (x, y, z, r) => {
    let best = Infinity;
    const [i, j] = [Math.floor(x / cell), Math.floor(y / cell)];
    for (let a = i - 1; a <= i + 1; a++)
      for (let b = j - 1; b <= j + 1; b++)
        for (const m of cells.get(key(a, b)) ?? []) {
          const reach = (m.r + HELD_OVER_MM + r * HELD_SHARE) ** 2 - (x - m.x) ** 2 - (y - m.y) ** 2;
          if (reach < 0) continue;
          const half = m.squash * Math.sqrt(reach);
          const near = Math.max(m.z - half, Math.min(m.z + half, z));
          if (near === z) return z;
          if (Math.abs(near - z) < Math.abs(best - z)) best = near;
        }
    return best === Infinity ? null : best;
  };
}

/** `spec` (an area) as a bed at the bottom and height `pieceAt` says, in the footprint's frame, z up. `hungMm`:
 *  its caller turns it over for a ceiling, with this much open above it, and it is seen from below. */
export function areaBuild(spec: FlowerDrawSpec, pieceAt: (shape: number) => CoverPiece, tag: NodeTag, whole: AreaBudget = AREA_BUDGET, hungMm?: number): ItemBuild {
  const hung = hungMm !== undefined;
  // The leaves on the ground are one body of the budget too.
  const budget = { ...whole, instances: whole.instances - 1 };
  const { clusters } = composeArea(spec);
  const items = clusters.flat();
  const greenCol = items.find((it): it is Extract<FlowerItem, { t: "green" }> => it.t === "green")?.col ?? LEAF;
  const build: ItemBuild = { parts: [], material: foliageMaterial(greenCol), instanced: [], emitters: [] };
  const blooms = items.filter((it): it is Head => it.t === "head");
  const rbar = blooms.length ? blooms.reduce((s, it) => s + it.r, 0) / blooms.length : 40;
  // Two areas of one mix never share a body: each is cut into its own cells.
  const at = (x: number, y: number) => `${tag.id ?? ""}:${Math.floor(x / CELL_MM)}:${Math.floor(y / CELL_MM)}`;
  const put = (req: Omit<InstanceRequest, "tag">) => build.instanced.push({ ...req, tag });
  const leafy = foliageMaterial(mixHex(mixHex(greenCol, UNDER_GREEN, 0.9), "#1d2a1c", 0.45));
  // Overhead its flowers bulge out of the bed in soft clouds, so the bed itself is that much shallower.
  const bulge = hung ? BULGE_MM : 0;
  const ph = [spec.seed % 6.28, (spec.seed >>> 7) % 6.28];
  const cloud = (x: number, y: number) => bulge * (0.5 + 0.5 * Math.sin(x / 260 + ph[1]) * Math.cos(y / 230 + x / 700 + ph[0]));
  const heightOf = (shape: number) => Math.max(20, pieceAt(shape).heightMm - Math.min(bulge, pieceAt(shape).heightMm / 4));

  // The foliage.
  const shapes = areaShapes(spec);
  // Leaves on the ground first: no bare floor shows between two clumps from any side.
  shapes.forEach((s, i) => {
    const piece = pieceAt(i);
    // Overhead it would be a green slab: there the clumps close it.
    if (!piece.skip && !hung) build.parts.push({ shape: "plane", outline: { outline: s.poly.map((q) => ({ x: q.x, y: q.y })) }, at: vec3(0, 0, piece.zMm + GROUND_MM), material: leafy });
  });
  const share = (of: number) => Math.max(FOLIAGE_LEAST, Math.floor(budget.instances * of));
  const mass = coverSpots(shapes, { step: CLUMP_STEP_MM, inset: CLUMP_STEP_MM * 0.3, seed: spec.seed, max: Math.min(CLUMP_MAX, share(CLUMP_SHARE)) });
  const deep = shapes.map(() => 0);
  for (const c of clusters) for (const it of c) if ("on" in it && it.on) deep[it.on.shape] = Math.max(deep[it.on.shape], it.on.dep);
  mass.depth.forEach((d, i) => (deep[i] = Math.max(deep[i], d)));
  // More ground than the budget has flowers: the ones it cannot stand by themselves sit on the clumps, a
  // second layer under the first, so a hundred square metres are as full of flowers as five.
  const mm2 = shapes.reduce((n, s) => n + Math.abs(polyArea(s.poly)), 0);
  const apart = rbar * 2 * COVER_PACK * (spec.areaSpread ?? 1);
  const short = mm2 / (apart * apart * 0.866) - Math.min(blooms.length, (budget.instances - mass.spots.length * 1.6) / 2.4);
  const low = Math.max(0, Math.min(LOW_MOST, Math.round((short / mm2) * mass.step * mass.step * 0.866)));
  const kinds = new Map<string, { look: Look; col: string; r: number; n: number }>();
  for (const it of blooms) {
    const k = `${it.kind}:${it.col}`;
    kinds.set(k, { look: lookOf(it), col: it.col, r: Math.round(it.r), n: (kinds.get(k)?.n ?? 0) + 1 });
  }
  // One wide flower to two small ones, where the mix has both.
  const all = [...kinds.values()].sort((a, b) => b.n - a.n);
  const little = all.filter((k) => k.r <= LOW_R);
  const wide = all.find((k) => k.r > LOW_R);
  const most = (little.length ? [little[0], wide, little[1] ?? little[0]] : all.slice(0, 3)).filter((k) => k !== undefined);
  const lowOnes = (r: number, up: number, low: number, ground = -Infinity): Part[] => (most.length ? Array.from({ length: low }, (_, i) => {
    const k = most[i % most.length];
    const out = Math.sqrt((i + 0.6) / low) * 0.86;
    const a = i * 2.39996 + 1;
    return { shape: "bloom" as const, form: k.look === "mop" ? ("mop-low" as const) : closeTo && (k.look === "rosette" || k.look === "rosette-full") ? k.look : farForm(k.look), r: k.r, seed: 1, at: vec3(r * out * Math.cos(a), r * out * Math.sin(a), Math.max(ground + k.r * LOW_CLEAR, up * Math.sqrt(1 - out * out) + k.r * (k.r > LOW_R ? -0.12 : 0.2) + LOW_LIFT_MM)), // The mound casts the shadow; its flowers do not, as none of the others does.
      material: { ...skin(k.look, k.col, hung, k.look === "mop" ? "near" : "far"), noShadow: true } };
  }) : []);
  // A small bed is looked at from beside it: there a rose low at its rim is a rose, not its far form.
  const closeTo = !hung && mm2 <= BESIDE_MM2;
  // Room above it for leaves on the back of the clumps by its edge, which from outside are its top line.
  const ragged = hung && hungMm >= BACK_OPEN_MM;
  const mounds: Mound[] = [];
  const clump = (shape: number, x: number, y: number, d: number, wide: number, lows = 0, atTop = false) => {
    const piece = pieceAt(shape);
    if (piece.skip) return;
    // Its top lies under the heads. In a low bed it is flat, and no wider than it can be flat for.
    const swell = cloud(x, y);
    const under = (at: number) => Math.max(LOWEST_TOP_MM, bedAt(heightOf(shape), deep[shape], Math.max(0, at)).z + swell - rbar * 1.1);
    // A few sizes and a few squashes only: each is one geometry.
    const flat = (top: number, r: number) => Math.max(1, Math.min(CLUMP_SQUASH * 10, Math.floor((Math.min(top / (hung ? 2 : 1.1), CLUMP_UP_MM) / r) * 10))) / 10;
    const r = Math.max(50, Math.floor(Math.min(wide, d + (hung ? CLUMP_HUNG_MM : CLUMP_OVER_MM), under(d) / 0.11) / 25) * 25);
    // On the slope the bed falls away toward the rim faster than the clump does: under it there too.
    const up = r * flat(under(d), r);
    const top = Math.max(LOWEST_TOP_MM, Math.min(...[0, 0.3, 0.6, 0.8].map((t) => under(d - t * r) + up * (1 - Math.sqrt(1 - t * t)))));
    const squash = flat(top, r);
    const middle = atTop ? r * squash : top - r * squash;
    if (atTop && top - r * squash - middle < TOP_ROW_MM) return;
    mounds.push({ x, y, z: piece.zMm + middle, r, squash });
    const rim = lows > 0 && wide === RIM_WIDE;
    const ground = rim ? Math.ceil((GROUND_MM - middle) / RIM_GROUND_MM) * RIM_GROUND_MM : undefined;
    put({
      key: `area-mass:${tag.id ?? ""}:${greenCol}:${r}:${squash}${d < BACK_MM && ragged ? ":back" : ""}${rim ? `:${ground}:rim` : lows ? ":low" : ""}`,
      parts: [
        { shape: "blob", r, at: vec3(0, 0, 0), seed: 5, lumps: 9, rough: 0.2, squash, detail: 1, flatUv: true },
        { shape: "leaves", at: vec3(0, 0, 0), centre: vec3(0, 0, -r), cards: d < BACK_MM && ragged ? [...sprigs(r, r * squash), ...backs(r, r * squash)] : sprigs(r, r * squash), material: { colour: mixHex(greenCol, UNDER_GREEN, 0.92), kind: "leaves" } },
        ...lowOnes(r, r * squash, lows, ground),
      ],
      material: leafy,
      at: transform(vec3(x, y, piece.zMm + middle), (build.instanced.length * 67) % 360),
      castShadow: true,
    });
  };
  for (const s of mass.spots) if (!hung || s.d > HUNG_RIM_MM) clump(s.shape, s.x, s.y, s.d, mass.step * 0.9, s.d > mass.step * 0.9 + LOW_R ? low : 0);
  // Overhead the outermost row would be a green rope along the top: there the flowers themselves are the edge.
  const rows = hung ? RIM_HUNG_MM : RIM_IN_MM;
  shapes.forEach((s, i) => rows.forEach((inMm, row) => rimSpots(s.poly, RIM_STEP_MM, inMm, Math.min(RIM_MAX, share(RIM_SHARE) / shapes.length / (hung ? 3 : 2))).forEach((q) => {
    clump(i, q.x, q.y, q.d, RIM_WIDE, hung ? 0 : RIM_LOW);
    if (hung && !row) clump(i, q.x, q.y, q.d, RIM_WIDE, 0, true);
  })));

  // Overhead nothing hides a head that stands in nothing: each is drawn in to the leaves nearest to it.
  const settle = hung ? settler(mounds) : (_x: number, _y: number, z: number) => z;

  // THE EDGE is what everyone standing beside it sees, and the plan's even spacing leaves it thin there: rows
  // of the mix's own flowers along it, no two at one height, looking out.
  const pair = (it: Head, kind: string, cell: string, at: Transform) => {
    const flower = lookOf(it);
    const key = `flower:${it.kind}:${it.col}:${Math.round(it.r)}`;
    put({ key: `area-${kind}:${key}:${cell}`, parts: [simple(it)], material: skin(flower, it.col, hung, "near"), at, lod: { tier: "near", beyondMm: budget.nearMm, area: true }, castShadow: false });
    put({ key: `area-${kind}-far:${key}:${cell}`, parts: [bump(it)], material: skin(flower, it.col, hung, "far"), at, lod: { tier: "far", beyondMm: budget.nearMm, area: true }, castShadow: false });
  };
  /** How near the top of a ceiling the middle of a head `r` wide may be: half of it over, where that is open. */
  const topmost = (r: number) => Math.max(0, Math.min(r * 0.5, r - (hungMm ?? 0)));
  if (blooms.length)
    shapes.forEach((s, i) => {
      const piece = pieceAt(i);
      if (piece.skip) return;
      const edges = hung ? EDGE_ROWS_HUNG : EDGE_ROWS;
      edges.forEach(([inMm, step], k) => {
        const spots = rimSpots(s.poly, step, inMm, share(EDGE_SHARE) / 2 / shapes.length / edges.length);
        spots.forEach((q, n) => {
          const it = blooms[(n * 7 + k * 3) % blooms.length];
          const [a, b] = [spots[(n + spots.length - 1) % spots.length], spots[(n + 1) % spots.length]];
          // Outward: square to the run of the edge, whichever side of it is not the area.
          const along = Math.atan2(b.y - a.y, b.x - a.x);
          const out = [along + Math.PI / 2, along - Math.PI / 2].find((w) => !insidePoly(s.poly, q.x + Math.cos(w) * (inMm + 20), q.y + Math.sin(w) * (inMm + 20))) ?? along;
          const j = Math.abs(Math.sin((n + k * 71) * 12.9898 + spec.seed) * 43758.5453) % 1;
          const bed = bedAt(heightOf(i), deep[i], q.d);
          // Overhead the outer row IS the top line: uneven, but its middle never over it, where nothing holds it.
          const z = hung && !k ? topmost(it.r) + j * EDGE_RAGGED_MM : hung && k === 2 ? heightOf(i) * (0.35 + 0.35 * j) : Math.max(it.r * 0.35, bed.z - it.r * 0.5 + (j - (k > 1 ? 0.8 : 0.5)) * EDGE_RAGGED_MM);
          const held = settle(q.x, q.y, piece.zMm + z, it.r);
          if (held === null) return;
          pair(it, "edge", at(q.x, q.y), { ...transform(vec3(q.x, q.y, held), deg(out) - 90, false, mopScale(lookOf(it), q.x, q.y)), spinDeg: j * 360, tiltDeg: Math.round(Math.min(88, Math.max(20, bed.lean)) + (j - 0.5) * 24) });
        });
      });
    });

  // The flowers, from the front of their even order until the budget is spent.
  const uneven = (H: number, x: number, y: number) => -cloud(x, y) + Math.min(UNEVEN_MM, H * UNEVEN_SHARE) * (0.5 + 0.25 * Math.sin(x / 210 + ph[0]) + 0.25 * Math.sin(y / 170 + x / 390 + ph[1]));
  // Too many for what is left: the small ones thin out first, then all of them. The clusters come in even
  // order, so the first of them keeping their small flower keeps those even too.
  const fills = items.reduce((n, it) => n + (it.t === "fill" ? 1 : 0), 0);
  const others = items.reduce((n, it) => n + (it.t === "head" ? 2 : it.t === "green" ? 1 : 0), 0);
  const left = budget.instances - build.instanced.length;
  const kept = fills ? Math.min(1, Math.max(FILL_LEAST, (left - others) / fills)) : 1;
  const filled = kept < 1 ? kept * Math.min(clusters.length, (left / (others + kept * fills)) * clusters.length) : clusters.length;
  let modelled = 0;
  let edged = 0;
  for (const [ci, full] of clusters.entries()) {
    const cluster = ci < filled ? full : full.filter((it) => it.t !== "fill");
    const cost = cluster.reduce((n, it) => n + (it.t === "head" ? 2 : 1), 0);
    if (build.instanced.length + cost > budget.instances) break;
    for (const it of cluster) {
      if (it.t === "green") {
        const piece = pieceAt(it.sh ?? 0);
        if (piece.skip) continue;
        put({
          key: `area-leaf:${it.col}:${at(it.x, it.y)}`,
          parts: [{ shape: "leaves", at: vec3(0, 0, 0), centre: vec3(-40, 0, -40), cards: EDGE_SPRIG }],
          // The mix's own green, alive: a eucalyptus is not a grey stone.
          material: { colour: mixHex(it.col, UNDER_GREEN, 0.5), kind: "leaves" },
          at: transform(vec3(it.x, it.y, piece.zMm + Math.min(rbar * 1.1, heightOf(it.sh ?? 0) * 0.5)), deg(it.ang), false, it.len / 100),
          lod: { tier: "near", beyondMm: budget.nearMm, area: true },
          castShadow: false,
        });
        continue;
      }
      if ((it.t !== "head" && it.t !== "fill") || !it.on) continue;
      const piece = pieceAt(it.on.shape);
      if (piece.skip) continue;
      const H = heightOf(it.on.shape);
      const bed = bedAt(H, it.on.dep, it.on.d);
      const z = settle(it.x, it.y, piece.zMm + Math.max(hung ? topmost(it.r) + it.r * 0.3 * (1 + Math.sin(it.rot * 5)) : it.r * 0.3, bed.z - it.r * 0.6 - uneven(H, it.x, it.y) - (it.t === "fill" ? rbar * 0.4 : 0)), it.r);
      if (z === null) continue;
      const cell = at(it.x, it.y);
      // A mophead, a rose or a peony reads better in its picture than as its plant's model, whose open rose is
      // a little bell from a metre off; the others are themselves, as many as the budget has.
      const flower = lookOf(it);
      const own = it.t === "head" && !flower && modelled < budget.modelled && HEADED_PLANTS.has(plantOfItem(it) ?? "");
      if (own) modelled++;
      // One version of a plant's model to a cell: each would be a body of its own.
      const look = own ? headLook({ ...it, rot: Math.abs(Math.floor(it.x / CELL_MM) + Math.floor(it.y / CELL_MM)) / 7.31 + 0.001 }) : { key: `flower:${it.kind}:${it.col}:${Math.round(it.r)}`, parts: [simple(it)] };
      const place = { ...transform(vec3(it.x, it.y, z), deg(Math.atan2(it.on.ny, it.on.nx)) - 90, false, mopScale(flower, it.x, it.y)), spinDeg: deg(it.rot), ...(bed.lean > 0.5 ? { tiltDeg: Math.round(bed.lean * 10) / 10 } : {}) };
      const material = skin(flower, it.col, hung, own ? "own" : "near");
      const farOff = skin(flower, it.col, hung, "far");
      put({ key: `area-${own ? "model" : it.t === "fill" ? "fill" : "near"}:${look.key}:${cell}`, parts: look.parts, material, at: place, lod: { tier: "near", beyondMm: budget.nearMm, area: true }, castShadow: false });
      if (it.t !== "head") continue;
      put({ key: `area-far${own ? "-model" : ""}:${look.key}:${cell}`, parts: [bump(it)], material: farOff, at: place, lod: { tier: "far", beyondMm: budget.nearMm, area: true }, castShadow: false });
      // The plan sees the edge from above and spaces its flowers so; the slope is longer than it is wide.
      if (it.r > EDGE_MOST_R || it.on.d > Math.min(H, it.on.dep) || build.instanced.length + cost > budget.instances) continue;
      const side = edged++ % 2 ? 1 : -1;
      const inward = it.r * (side > 0 ? 1.3 : 0.7);
      const [x, y] = [it.x - it.on.nx * inward - it.on.ny * side * it.r * 1.2, it.y - it.on.ny * inward + it.on.nx * side * it.r * 1.2];
      if (!insidePoly(shapes[it.on.shape].poly, x, y)) continue;
      const slope = bedAt(H, it.on.dep, it.on.d + inward);
      const beside = settle(x, y, piece.zMm + Math.max(it.r * 0.3, slope.z - it.r * 0.9), it.r);
      if (beside === null) continue;
      const also = { ...place, at: vec3(x, y, beside), spinDeg: deg(it.rot) + 90, tiltDeg: Math.max(0.6, Math.round(slope.lean * 10) / 10) };
      pair(it, "edge", cell, also);
    }
  }
  return build;
}

/** At most how many instances an area draws when nothing holds it back: what it asks of the budget. */
export function areaCost(spec: FlowerDrawSpec): number {
  const { clusters } = composeArea(spec);
  const flowers = clusters.reduce((n, c) => n + c.reduce((k, it) => k + (it.t === "head" ? 2 : 1), 0), 0);
  const clumps = areaShapes(spec).reduce((n, s) => {
    const round = s.poly.reduce((k, a, i) => k + Math.hypot(s.poly[(i + 1) % s.poly.length].x - a.x, s.poly[(i + 1) % s.poly.length].y - a.y), 0);
    return n + Math.min(CLUMP_MAX, Math.ceil((Math.abs(polyArea(s.poly)) / CLUMP_STEP_MM ** 2) * 1.4)) + Math.min(RIM_MAX, RIM_IN_MM.length * (Math.ceil(round / RIM_STEP_MM) + 1));
  }, 0);
  return flowers + clumps;
}

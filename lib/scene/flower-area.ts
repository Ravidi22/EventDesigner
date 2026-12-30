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
import { type LeafCard, type NodeTag, type Part, transform, vec3 } from "./types";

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
/** A foliage clump every this far; at most this many, and past that each covers more ground. */
const CLUMP_STEP_MM = 200;
const CLUMP_MAX = 900;
/** A clump's height over its width, at most: flatter in a low bed, so it stays under the flowers. */
const CLUMP_SQUASH = 0.6;
/** …and in mm: a very wide one is a mat, not a hill the flowers float over. */
const CLUMP_UP_MM = 150;
/** How far past the outline the foliage may reach. */
const CLUMP_OVER_MM = 80;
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
/** …over the leaves of their clump. */
const LOW_LIFT_MM = 22;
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

/** A mophead wears its florets (./area-heads.ts mopInto); every other flower is petals. */
const skin = (kind: string, colour: string) => ({ colour, kind: kind === "hydrangea" ? ("florets" as const) : ("petal" as const) });
/** A far flower: 24 triangles. */
const farForm = (kind: string) => (kind === "hydrangea" ? ("mop-far" as const) : ("bump" as const));
const bump = (it: Head): Part => ({ shape: "bloom", form: farForm(it.kind), r: Math.round(it.r), at: vec3(0, 0, 0), seed: 1 });

/** The simple head: a mophead or a cloud of small flowers in florets (./area-heads.ts), never a ball. */
function simple(it: Head): Part {
  const p = headPart(it);
  const form = p.shape === "blob" ? (it.kind === "hydrangea" ? "mop" : "cloud") : p.shape === "bloom" && p.form === "rose" ? "rosette" : p.shape === "bloom" && p.form === "peony" ? "rosette-full" : null;
  return form && "seed" in p ? { shape: "bloom", form, r: it.r, at: vec3(0, 0, 0), seed: p.seed ?? 1 } : p;
}

/** Sprigs over a clump `r` wide and `up` high: leaves are what the eye finds between the flowers, not a
 *  smooth mound. Two triangles each, cut out by their own alpha. */
const SPRIG_MM = 165;
function sprigs(r: number, up: number): LeafCard[] {
  const n = Math.max(4, Math.min(12, Math.round((r / 55) ** 2)));
  return Array.from({ length: n }, (_, i) => {
    const out = Math.sqrt((i + 0.5) / n);
    const a = i * 2.39996;
    const j = ((i * 37) % 11) / 11;
    return {
      x: Math.round(r * 0.95 * out * Math.cos(a)), y: Math.round(r * 0.95 * out * Math.sin(a)), z: Math.round(up * Math.sqrt(1 - out * out * 0.9) + 4),
      size: Math.round(SPRIG_MM * (0.8 + 0.4 * j)), yawDeg: Math.round((a * 180) / Math.PI + 90 + (j - 0.5) * 60) % 360, pitchDeg: Math.round(66 + 14 * j), tile: i % 4, shade: 0.62 + 0.3 * j,
    };
  });
}

/** `spec` (an area) as a bed at the bottom and height `pieceAt` says, in the footprint's frame, z up. */
export function areaBuild(spec: FlowerDrawSpec, pieceAt: (shape: number) => CoverPiece, tag: NodeTag, whole: AreaBudget = AREA_BUDGET): ItemBuild {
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
  const leafy = foliageMaterial(mixHex(greenCol, UNDER_GREEN, 0.9));
  const heightOf = (shape: number) => Math.max(20, pieceAt(shape).heightMm);

  // The foliage.
  const shapes = areaShapes(spec);
  // Leaves on the ground first: no bare floor shows between two clumps from any side.
  shapes.forEach((s, i) => {
    const piece = pieceAt(i);
    if (!piece.skip) build.parts.push({ shape: "plane", outline: { outline: s.poly.map((q) => ({ x: q.x, y: q.y })) }, at: vec3(0, 0, piece.zMm + GROUND_MM), material: leafy });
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
  const kinds = new Map<string, { kind: string; col: string; r: number; n: number }>();
  for (const it of blooms) {
    const k = `${it.kind}:${it.col}`;
    kinds.set(k, { kind: it.kind, col: it.col, r: Math.round(it.r), n: (kinds.get(k)?.n ?? 0) + 1 });
  }
  // One wide flower to two small ones, where the mix has both.
  const all = [...kinds.values()].sort((a, b) => b.n - a.n);
  const little = all.filter((k) => k.r <= LOW_R);
  const wide = all.find((k) => k.r > LOW_R);
  const most = (little.length ? [little[0], wide, little[1] ?? little[0]] : all.slice(0, 3)).filter((k) => k !== undefined);
  const lowOnes = (r: number, up: number): Part[] => (most.length ? Array.from({ length: low }, (_, i) => {
    const k = most[i % most.length];
    const out = Math.sqrt((i + 0.6) / low) * 0.86;
    const a = i * 2.39996 + 1;
    return { shape: "bloom" as const, form: farForm(k.kind), r: k.r, seed: 1, at: vec3(r * out * Math.cos(a), r * out * Math.sin(a), up * Math.sqrt(1 - out * out) + k.r * 0.2 + LOW_LIFT_MM), material: skin(k.kind, k.col) };
  }) : []);
  const clump = (shape: number, x: number, y: number, d: number, wide: number, inner = false) => {
    const piece = pieceAt(shape);
    if (piece.skip) return;
    // Its top lies under the heads. In a low bed it is flat, and no wider than it can be flat for.
    const under = (at: number) => Math.max(LOWEST_TOP_MM, bedAt(heightOf(shape), deep[shape], Math.max(0, at)).z - rbar * 1.1);
    // A few sizes and a few squashes only: each is one geometry.
    const flat = (top: number, r: number) => Math.max(1, Math.min(CLUMP_SQUASH * 10, Math.floor((Math.min(top / 1.1, CLUMP_UP_MM) / r) * 10))) / 10;
    const r = Math.max(50, Math.floor(Math.min(wide, d + CLUMP_OVER_MM, under(d) / 0.11) / 25) * 25);
    // On the slope the bed falls away toward the rim faster than the clump does: under it there too.
    const up = r * flat(under(d), r);
    const top = Math.max(LOWEST_TOP_MM, Math.min(...[0, 0.3, 0.6, 0.8].map((t) => under(d - t * r) + up * (1 - Math.sqrt(1 - t * t)))));
    const squash = flat(top, r);
    put({
      key: `area-mass:${tag.id ?? ""}:${greenCol}:${r}:${squash}${inner && low ? ":low" : ""}`,
      parts: [
        { shape: "blob", r, at: vec3(0, 0, 0), seed: 5, lumps: 9, rough: 0.2, squash, detail: 1, flatUv: true },
        { shape: "leaves", at: vec3(0, 0, 0), centre: vec3(0, 0, -r), cards: sprigs(r, r * squash), material: { colour: mixHex(greenCol, UNDER_GREEN, 0.7), kind: "leaves" } },
        ...(inner ? lowOnes(r, r * squash) : []),
      ],
      material: leafy,
      at: transform(vec3(x, y, piece.zMm + top - r * squash), (build.instanced.length * 67) % 360),
      castShadow: true,
    });
  };
  for (const s of mass.spots) clump(s.shape, s.x, s.y, s.d, mass.step * 0.9, s.d > mass.step * 0.9 + LOW_R);
  shapes.forEach((s, i) => RIM_IN_MM.forEach((inMm) => rimSpots(s.poly, RIM_STEP_MM, inMm, Math.min(RIM_MAX, share(RIM_SHARE) / shapes.length / RIM_IN_MM.length)).forEach((q) => clump(i, q.x, q.y, q.d, 125))));

  // The flowers, from the front of their even order until the budget is spent.
  const ph = [spec.seed % 6.28, (spec.seed >>> 7) % 6.28];
  const uneven = (H: number, x: number, y: number) => Math.min(UNEVEN_MM, H * UNEVEN_SHARE) * (0.5 + 0.25 * Math.sin(x / 210 + ph[0]) + 0.25 * Math.sin(y / 170 + x / 390 + ph[1]));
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
          parts: [{ shape: "frond", len: 100, w: 38, at: vec3(0, 0, 0), rotDeg: -90, liftDeg: 18, droopDeg: 55, foldDeg: 22 }],
          material: foliageMaterial(it.col),
          at: transform(vec3(it.x, it.y, piece.zMm + Math.min(rbar * 1.1, heightOf(it.sh ?? 0) * 0.5)), deg(it.ang), false, it.len / 100),
          lod: { tier: "near", beyondMm: budget.nearMm },
          castShadow: false,
        });
        continue;
      }
      if ((it.t !== "head" && it.t !== "fill") || !it.on) continue;
      const piece = pieceAt(it.on.shape);
      if (piece.skip) continue;
      const H = heightOf(it.on.shape);
      const bed = bedAt(H, it.on.dep, it.on.d);
      const z = piece.zMm + Math.max(it.r * 0.3, bed.z - it.r * 0.6 - uneven(H, it.x, it.y) - (it.t === "fill" ? rbar * 0.4 : 0));
      const cell = at(it.x, it.y);
      // A mophead is better in its florets than as its plant's model, for a fraction of the triangles.
      const own = it.t === "head" && it.kind !== "hydrangea" && modelled < budget.modelled && HEADED_PLANTS.has(plantOfItem(it) ?? "");
      if (own) modelled++;
      // One version of a plant's model to a cell: each would be a body of its own.
      const look = own ? headLook({ ...it, rot: Math.abs(Math.floor(it.x / CELL_MM) + Math.floor(it.y / CELL_MM)) / 7.31 + 0.001 }) : { key: `flower:${it.kind}:${it.col}:${Math.round(it.r)}`, parts: [simple(it)] };
      const place = { ...transform(vec3(it.x, it.y, z), deg(Math.atan2(it.on.ny, it.on.nx)) - 90), spinDeg: deg(it.rot), ...(bed.lean > 0.5 ? { tiltDeg: Math.round(bed.lean * 10) / 10 } : {}) };
      const material = skin(it.kind, it.col);
      put({ key: `area-${own ? "model" : it.t === "fill" ? "fill" : "near"}:${look.key}:${cell}`, parts: look.parts, material, at: place, lod: { tier: "near", beyondMm: budget.nearMm }, castShadow: false });
      if (it.t !== "head") continue;
      put({ key: `area-far${own ? "-model" : ""}:${look.key}:${cell}`, parts: [bump(it)], material, at: place, lod: { tier: "far", beyondMm: budget.nearMm }, castShadow: false });
      // The plan sees the edge from above and spaces its flowers so; the slope is longer than it is wide.
      if (it.r > EDGE_MOST_R || it.on.d > Math.min(H, it.on.dep) || build.instanced.length + cost > budget.instances) continue;
      const side = edged++ % 2 ? 1 : -1;
      const inward = it.r * (side > 0 ? 1.3 : 0.7);
      const [x, y] = [it.x - it.on.nx * inward - it.on.ny * side * it.r * 1.2, it.y - it.on.ny * inward + it.on.nx * side * it.r * 1.2];
      if (!insidePoly(shapes[it.on.shape].poly, x, y)) continue;
      const slope = bedAt(H, it.on.dep, it.on.d + inward);
      const also = { ...place, at: vec3(x, y, piece.zMm + Math.max(it.r * 0.3, slope.z - it.r * 0.9)), spinDeg: deg(it.rot) + 90, tiltDeg: Math.max(0.6, Math.round(slope.lean * 10) / 10) };
      const small = { key: `flower:${it.kind}:${it.col}:${Math.round(it.r)}`, parts: [simple(it)] };
      put({ key: `area-edge:${small.key}:${cell}`, parts: small.parts, material, at: also, lod: { tier: "near", beyondMm: budget.nearMm }, castShadow: false });
      put({ key: `area-edge-far:${small.key}:${cell}`, parts: [bump(it)], material, at: also, lod: { tier: "far", beyondMm: budget.nearMm }, castShadow: false });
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

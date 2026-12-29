// A FLOWER AREA in the room (EVE-211): a garden on the floor or a layer under the ceiling, many square
// metres of flowers at their REAL size (FlowerDrawSpec.area; lib/catalog/flower-draw.ts composeArea).
//
// Its section is a BED: the flowers rise over the first stretch from the rim — as wide as the bed is
// high, or as the shape is deep — and then stay level, a little uneven. A ceiling is the same body turned
// over by its caller (./overhead.ts), as every hung arrangement is. Under the flowers lies dark foliage in
// clumps that follow the same section: it fills the gaps, and where the area has more ground than the
// budget has flowers it carries the colour.
//
// DETAIL FALLS WITH DISTANCE, in cells of CELL_MM as the place settings are (./tableware.ts): near, each
// flower is a head of simple petals, a few of them the plant's own model; past AREA_NEAR_MM every one is a
// bump in its colour. The two of a pair share a cell and a group, so they swap at the same moment.
// Pure. Run: npm run check:scene-flower-area
import { areaShapes, composeArea, type FlowerDrawSpec, type FlowerItem } from "@/lib/catalog/flower-draw";
import { coverSpots } from "@/lib/catalog/flower-cover";
import type { InstanceRequest, ItemBuild } from "./collect";
import type { CoverPiece } from "./flower-cover";
import { headLook, headPart, massColour, plantOfItem } from "./flowers";
import { foliageMaterial } from "./materials";
import { HEADED_PLANTS } from "./plant-mesh";
import { type NodeTag, type Part, transform, vec3 } from "./types";

/** What the flower areas of a scene may draw TOGETHER (spec §7): instances of every sort, a near and a far
 *  one for each flower and the foliage under them included; and how many flowers are the plant's own model. */
export interface AreaBudget {
  instances: number;
  modelled: number;
}
export const AREA_BUDGET: AreaBudget = { instances: 12000, modelled: 400 };
/** A phone's: the same flowers, fewer of them modelled. */
export const AREA_BUDGET_PHONE: AreaBudget = { instances: 12000, modelled: 150 };

/** Up to here a flower has petals; past it, it is a bump. */
export const AREA_NEAR_MM = 8000;
const CELL_MM = 2000;
/** The bed's top is uneven by this share of its height at most, and never by more than this. */
const UNEVEN_SHARE = 0.08;
const UNEVEN_MM = 25;
/** A foliage clump every this far; at most this many, and past that each covers more ground. */
const CLUMP_STEP_MM = 200;
const CLUMP_MAX = 900;
/** A clump's height over its width. */
const CLUMP_SQUASH = 0.6;
const LEAF = "#8fae84";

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

/** A far flower: six sides and two rows, 24 triangles. */
function bump(r: number): Part {
  return { shape: "lathe", profile: [{ r: r * 0.8, z: -r * 0.35 }, { r: r * 0.95, z: r * 0.1 }, { r: 0, z: r * 0.5 }], at: vec3(0, 0, 0), segments: 6 };
}

/** The simple head, never above a near flower's triangles: a mophead or a filler is the plain ball. */
function simple(it: Head): Part {
  const p = headPart(it);
  return p.shape === "blob" ? { ...p, detail: 1 } : p;
}

/** `spec` (an area) as a bed at the bottom and height `pieceAt` says, in the footprint's frame, z up. */
export function areaBuild(spec: FlowerDrawSpec, pieceAt: (shape: number) => CoverPiece, tag: NodeTag, budget: AreaBudget = AREA_BUDGET): ItemBuild {
  const { clusters } = composeArea(spec);
  const items = clusters.flat();
  const greenCol = items.find((it): it is Extract<FlowerItem, { t: "green" }> => it.t === "green")?.col ?? LEAF;
  const build: ItemBuild = { parts: [], material: foliageMaterial(greenCol), instanced: [], emitters: [] };
  const blooms = items.filter((it): it is Head => it.t === "head");
  const rbar = blooms.length ? blooms.reduce((s, it) => s + it.r, 0) / blooms.length : 40;
  // Two areas of one mix never share a body: each is cut into its own cells.
  const at = (x: number, y: number) => `${tag.id ?? ""}:${Math.floor(x / CELL_MM)}:${Math.floor(y / CELL_MM)}`;
  const put = (req: Omit<InstanceRequest, "tag">) => build.instanced.push({ ...req, tag });
  const heightOf = (shape: number) => Math.max(20, pieceAt(shape).heightMm);

  // The foliage.
  const shapes = areaShapes(spec);
  const mass = coverSpots(shapes, { step: CLUMP_STEP_MM, inset: CLUMP_STEP_MM * 0.3, seed: spec.seed, max: CLUMP_MAX });
  const deep = shapes.map(() => 0);
  for (const c of clusters) for (const it of c) if ("on" in it && it.on) deep[it.on.shape] = Math.max(deep[it.on.shape], it.on.dep);
  mass.depth.forEach((d, i) => (deep[i] = Math.max(deep[i], d)));
  for (const s of mass.spots) {
    const piece = pieceAt(s.shape);
    if (piece.skip) continue;
    // Wide enough to meet its neighbours, never far past the rim, and a few sizes only (each is one geometry).
    const r = Math.max(50, Math.floor(Math.min(mass.step * 0.9, s.d + mass.step * 0.4) / 25) * 25);
    const top = bedAt(heightOf(s.shape), deep[s.shape], s.d).z - rbar * 1.1;
    put({
      key: `area-mass:${tag.id ?? ""}:${greenCol}:${r}`,
      parts: [{ shape: "blob", r, at: vec3(0, 0, 0), seed: 5, lumps: 9, rough: 0.2, squash: CLUMP_SQUASH, detail: 1 }],
      material: { colour: massColour(greenCol), kind: "matte" },
      at: transform(vec3(s.x, s.y, piece.zMm + Math.max(r * 0.1, top - r * CLUMP_SQUASH)), (build.instanced.length * 67) % 360),
      castShadow: true,
    });
  }

  // The flowers, from the front of their even order until the budget is spent.
  const ph = [spec.seed % 6.28, (spec.seed >>> 7) % 6.28];
  const uneven = (H: number, x: number, y: number) => Math.min(UNEVEN_MM, H * UNEVEN_SHARE) * (0.5 + 0.25 * Math.sin(x / 210 + ph[0]) + 0.25 * Math.sin(y / 170 + x / 390 + ph[1]));
  let modelled = 0;
  for (const cluster of clusters) {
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
          lod: { tier: "near", beyondMm: AREA_NEAR_MM },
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
      const own = it.t === "head" && modelled < budget.modelled && HEADED_PLANTS.has(plantOfItem(it) ?? "");
      if (own) modelled++;
      // One version of a plant's model to a cell: each would be a body of its own.
      const look = own ? headLook({ ...it, rot: Math.abs(Math.floor(it.x / CELL_MM) + Math.floor(it.y / CELL_MM)) / 7.31 + 0.001 }) : { key: `flower:${it.kind}:${it.col}:${Math.round(it.r)}`, parts: [simple(it)] };
      const place = { ...transform(vec3(it.x, it.y, z), deg(Math.atan2(it.on.ny, it.on.nx)) - 90), spinDeg: deg(it.rot), ...(bed.lean > 0.5 ? { tiltDeg: Math.round(bed.lean * 10) / 10 } : {}) };
      const material = { colour: it.col, kind: "petal" as const };
      put({ key: `area-${own ? "model" : it.t === "fill" ? "fill" : "near"}:${look.key}:${cell}`, parts: look.parts, material, at: place, lod: { tier: "near", beyondMm: AREA_NEAR_MM }, castShadow: false });
      if (it.t === "head") put({ key: `area-far${own ? "-model" : ""}:${look.key}:${cell}`, parts: [bump(Math.round(it.r))], material, at: place, lod: { tier: "far", beyondMm: AREA_NEAR_MM }, castShadow: false });
    }
  }
  return build;
}

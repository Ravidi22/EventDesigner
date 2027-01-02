// The FLOWER AREAS of one scene (EVE-211), each built once and KEPT: a garden of 40 m² is ten thousand
// instances, and moving a chair rebuilds the room. What is kept is the finished nodes, already standing
// in the room; the viewer keeps its meshes for the same objects (components/scene/drawn-bodies.ts).
//
// They share one budget (`splitBudget`): by m², and what a small one does not need goes to the others.
// Pure. Run: npm run check:scene-flower-areas
import { CONTACT_MATERIAL, CONTACT_LIFT_MM } from "./contact";
import { SceneCollector, type ItemBuild } from "./collect";
import { AREA_BUDGET, AREA_BUDGET_PHONE, areaBuild, areaCost, areaTrails, rimSpots, type AreaBudget } from "./flower-area";
import { areaShapes, type FlowerDrawSpec } from "@/lib/catalog/flower-draw";
import type { FlowerAreaView } from "@/lib/studio/flower-area";
import { applyTransform } from "./frame";
import { metalMaterial } from "./materials";
import { CABLE_R_MM, flipZ } from "./overhead";
import { cyl } from "./item-primitives";
import { type BodyNode, type NodeTag, type Transform, transform, vec3 } from "./types";

/** What each area may draw, of `total` instances: its share by m², and what the ones that need less
 *  leave over goes to the rest, by m² again. */
export function splitBudget(areas: readonly { mm2: number; cost: number }[], total: number): number[] {
  const out = areas.map(() => 0);
  let open = areas.map((_, i) => i);
  let left = total;
  while (open.length) {
    const m2 = open.reduce((n, i) => n + areas[i].mm2, 0);
    const share = (i: number) => (left * areas[i].mm2) / m2;
    const sated = open.filter((i) => areas[i].cost <= share(i));
    if (sated.length === 0) {
      for (const i of open) out[i] = Math.floor(share(i));
      break;
    }
    for (const i of sated) out[i] = areas[i].cost;
    left -= sated.reduce((n, i) => n + areas[i].cost, 0);
    open = open.filter((i) => !sated.includes(i));
  }
  return out;
}

/** The budgets of a scene's areas, in their order. */
export function areaBudgets(views: readonly FlowerAreaView[], phone: boolean): AreaBudget[] {
  const whole = phone ? AREA_BUDGET_PHONE : AREA_BUDGET;
  const instances = splitBudget(views.map((v) => ({ mm2: v.mm2, cost: areaCost(v.spec) })), whole.instances);
  const m2 = views.reduce((n, v) => n + v.mm2, 0) || 1;
  return views.map((v, i) => ({ instances: instances[i], modelled: Math.floor((whole.modelled * v.mm2) / m2), nearMm: whole.nearMm }));
}

/** A hung area's cables: one every this far along its edge, a little inside it, and never this many. */
const CABLE_STEP_MM = 1500;
const CABLE_IN_MM = 120;
const CABLE_MAX = 80;
/** Nearer the ceiling than this it lies against it, and nothing is seen of what holds it. */
const CABLE_LEAST_MM = 40;
const CABLE = "#8d8a86";

/** The greenery trailing from one: at most this many, and this share of what it may draw. */
const TRAIL_MOST = 420;
const TRAIL_SHARE = 0.08;
/** Room enough above it for anything that stands up from it. */
const OPEN_MM = 150;

/** A garden's contact shadow: soft squares along its edge, so its own outline is what darkens the floor. */
const SHADE_MM = 520;
const SHADE_STEP_MM = 260;
const SHADE_MAX = 700;

function grounded(spec: FlowerDrawSpec): ItemBuild["instanced"] {
  const h = SHADE_MM / 2;
  const outline = [{ x: -h, y: -h }, { x: h, y: -h }, { x: h, y: h }, { x: -h, y: h }];
  return areaShapes(spec).flatMap((s) => rimSpots(s.poly, SHADE_STEP_MM, 0, SHADE_MAX)).map((q) => ({
    key: `contact:${SHADE_MM}x${SHADE_MM}`,
    parts: [{ shape: "plane" as const, outline: { outline }, at: vec3(0, 0, CONTACT_LIFT_MM) }],
    material: CONTACT_MATERIAL,
    tag: { type: "contact" as const },
    castShadow: false,
    at: transform(vec3(q.x, q.y, 0)),
  }));
}

/** How a ceiling area hangs: what roofs a point of the room over it. */
export interface HungArea {
  roofAt: (q: { x: number; y: number }) => number | null;
  /** The lowest roof over it, part of what is kept; null = open sky, which holds nothing. */
  roofMm: number | null;
}

const kept = new WeakMap<FlowerDrawSpec, { key: string; nodes: BodyNode[] }[]>();
/** The plan's pane, the room and a still may each want their own. */
const KEPT_LOOKS = 3;

/** One area as nodes of the room, at `at` (its floor, or its underside). The SAME array while its shape,
 *  its mix, its place and its share are the same. */
export function areaNodes(view: FlowerAreaView, tag: NodeTag, at: Transform, budget: AreaBudget, hung?: HungArea, /** False where it stands on soil of its own (./garden-bed.ts): no shadow round it on the floor. */ shaded = true): BodyNode[] {
  // The spec holds the mix, the outline, the density and the seed; the rest is here. The cables' own tops
  // are read before the key, so a sloped roof changed over an area that did not move is built again.
  const H = Math.round(view.heightMm);
  const top = at.at.z + H;
  const held = hung && hung.roofMm !== null && hung.roofMm - top > CABLE_LEAST_MM
    ? areaShapes(view.spec).flatMap((s) => rimSpots(s.poly, CABLE_STEP_MM, CABLE_IN_MM, CABLE_MAX)).flatMap((q) => {
        const roof = hung.roofAt(applyTransform(at, vec3(q.x, q.y, 0)));
        return roof !== null && roof - top > CABLE_LEAST_MM ? [{ x: q.x, y: q.y, long: Math.round(roof - top) }] : [];
      })
    : [];
  // How much is open above it: its top edge is ragged only where there is room for it.
  const over = hung ? (hung.roofMm === null ? OPEN_MM : Math.min(OPEN_MM, Math.max(0, Math.round(hung.roofMm - top)))) : undefined;
  const key = JSON.stringify([H, at, budget, tag, over ?? null, held.map((c) => c.long), shaded]);
  let looks = kept.get(view.spec);
  if (!looks) kept.set(view.spec, (looks = []));
  const have = looks.findIndex((l) => l.key === key);
  if (have >= 0) {
    const [hit] = looks.splice(have, 1);
    looks.unshift(hit);
    return hit.nodes;
  }
  // What trails from a ceiling is of its budget too.
  const trails = over === undefined ? [] : areaTrails(view.spec, H, tag, Math.min(TRAIL_MOST, Math.floor(budget.instances * TRAIL_SHARE)), over);
  const upright = areaBuild(view.spec, () => ({ zMm: 0, heightMm: H }), tag, { ...budget, instances: budget.instances - trails.length }, over);
  const build = hung ? flipZ(upright, H) : upright;
  build.instanced.push(...trails);
  if (!hung && shaded) build.instanced.push(...grounded(view.spec));
  const out = new SceneCollector();
  out.item(tag.id ?? view.name, tag, build, at);
  if (held.length) {
    const steel = metalMaterial(CABLE);
    // Down into the flowers, so none ends in the air where the edge is uneven.
    const sunk = H / 2;
    out.body(`${tag.id}~cables`, tag, steel, held.map((c) => cyl(CABLE_R_MM, c.long + sunk, vec3(c.x, c.y, H - sunk), steel, 6)), [at], { castShadow: false });
  }
  const nodes = out.nodes().filter((n): n is BodyNode => n.kind === "body").map((n) => ({ ...n, id: `area:${tag.id}:${n.id}`, kept: true as const }));
  looks.unshift({ key, nodes });
  looks.length = Math.min(looks.length, KEPT_LOOKS);
  return nodes;
}

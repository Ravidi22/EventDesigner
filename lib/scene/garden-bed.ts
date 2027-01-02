// A venue's planted bed: REAL flowers over soil — the flower area's own (./flower-area.ts), which a garden of
// flowers placed on the sketch is made of. It was a soil slab with plain balls on sticks of nothing over two
// green lumps (Alik, 2027-01-02: "the flower outside").
//
// The bed's colour is its main flower's; a paler one of it, white and a small blue-violet grow among them, with
// the leaves between: an event's carpet of roses packed shoulder to shoulder is not a garden. All the beds of a venue share one budget (`bedBudgets`), by m², so a long
// border costs the room no more than a dance floor of flowers does. Each is built once and kept.
// Pure. Run: npm run check:garden-bed
import type { FlowerDrawSpec } from "@/lib/catalog/flower-draw";
import { polyArea } from "@/lib/catalog/flower-cover";
import { footprintOutlines, type BuiltOutline } from "@/lib/studio/footprint";
import { PLANT_DEFAULTS, featureFootprint, type StructureFeature } from "@/lib/venues/structure";
import { AREA_BUDGET, AREA_BUDGET_PHONE, areaCost, type AreaBudget } from "./flower-area";
import { areaNodes, splitBudget } from "./flower-area-nodes";
import { mixHex } from "./flowers";
import { seedOf } from "./organic";
import { flatOutline } from "./tables";
import type { BodyNode, NodeTag, Transform } from "./types";

/** The soil stands this high, and shows this far round the plants. */
export const BED_SOIL_MM = 80;
const SOIL_SHOWS_MM = 90;
/** What every bed of a venue may draw together, in instances; the flowers of the sketch have their own. */
export const BEDS_INSTANCES = 5000;
/** Planted apart, so the leaves show: this many times the distance flowers stand at in an arrangement. */
const BED_SPREAD = 1.12;
const BED_GREEN = "#6b9650";
const LEAST_HIGH_MM = 120;

/** A feature's outlines drawn in toward its middle, so the soil shows all round. */
function planted(outlines: readonly BuiltOutline[], w: number, d: number): { poly: { x: number; y: number }[] }[] {
  const k = (side: number) => Math.max(0.6, (side - 2 * SOIL_SHOWS_MM) / side);
  const [kx, ky] = [k(w), k(d)];
  return outlines.map((o) => ({ poly: flatOutline(o).map((q) => ({ x: q.x * kx, y: q.y * ky })) }));
}

interface Bed {
  spec: FlowerDrawSpec;
  heightMm: number;
  mm2: number;
}
const beds = new Map<string, Bed>();
const BEDS_KEPT = 200;

/** A bed's flowers as the flower area reads them: the SAME object while the bed is the same, which is what
 *  keeps its built nodes (./flower-area-nodes.ts). */
export function bedOf(f: StructureFeature, colour: string): Bed {
  const w = Math.max(1, Math.round(f.widthMm));
  const d = Math.max(1, Math.round(f.depthMm));
  const h = f.heightMm > 0 ? f.heightMm : PLANT_DEFAULTS.flowers.heightMm;
  const cover = planted(footprintOutlines(featureFootprint(f)), w, d);
  const key = JSON.stringify([f.id, colour, h, cover]);
  const hit = beds.get(key);
  if (hit) return hit;
  const spec: FlowerDrawSpec = {
    form: "shape",
    w,
    h: d,
    lines: [
      { kind: "ranunculus", qty: 5, colour },
      { kind: "rose", qty: 3, colour: mixHex(colour, "#ffffff", 0.45) },
      { kind: "daisy", qty: 2, colour: "#fbf8f0", headMm: 70 },
      { kind: "phlox", qty: 5, colour: mixHex(colour, "#ffffff", 0.7) },
      { kind: "lavender", qty: 3, colour: "#8f83c9" },
      { kind: "green", qty: 6, colour: BED_GREEN },
    ],
    shade: colour,
    seed: seedOf(`bed:${f.id}`),
    cover,
    area: true,
    areaSpread: BED_SPREAD,
  };
  const bed = { spec, heightMm: Math.max(LEAST_HIGH_MM, h - BED_SOIL_MM), mm2: cover.reduce((n, s) => n + Math.abs(polyArea(s.poly)), 0) };
  if (beds.size >= BEDS_KEPT) beds.clear();
  beds.set(key, bed);
  return bed;
}

/** What each of a venue's beds may draw, by its id. */
export function bedBudgets(features: readonly { id: string; bed: Bed }[], phone: boolean): Map<string, AreaBudget> {
  const whole = phone ? AREA_BUDGET_PHONE : AREA_BUDGET;
  const shares = splitBudget(features.map(({ bed }) => ({ mm2: bed.mm2, cost: areaCost(bed.spec) })), BEDS_INSTANCES);
  return new Map(features.map(({ id }, i) => [id, { instances: shares[i], modelled: 0, nearMm: whole.nearMm }]));
}

/** The flowers of one bed, standing on its soil. `at` is the bed's own place on the floor. */
export function bedFlowers(bed: Bed, label: string, tag: NodeTag, at: Transform, budget: AreaBudget): BodyNode[] {
  const view = { footprint: { kind: "rect" as const, widthMm: bed.spec.w, depthMm: bed.spec.h }, spec: bed.spec, mm2: bed.mm2, heightMm: bed.heightMm, density: "regular" as const, name: label };
  return areaNodes(view, tag, { ...at, at: { ...at.at, z: at.at.z + BED_SOIL_MM } }, budget, undefined, false);
}

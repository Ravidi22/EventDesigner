// Flower areas on a drawing (EVE-211 step 6, events:write, studios only): draw_flower_area and
// set_flower_area. Written through ./design-change.ts like every other change; what an area may be is
// lib/studio/flower-area-shape.ts, the very question the studio's pen asks. A shape is given in a zone's
// frame (cm from its top-left corner, as `atCm` reads) and refused whole, in Hebrew.
// Not offered while FLOWER_AREAS_OPEN is off (./tools.ts toolsFor): a drawing's save drops an area's mark.
//
// ⚠ SERVER ONLY.
import * as z from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Product } from "@/lib/catalog/types";
import type { Action } from "@/lib/design-document/actions";
import { arrangedStructure } from "@/lib/design-document/features";
import { AREA_MIN_MM2 } from "@/lib/catalog/flower-cover";
import { AREA_MAX_MM, AREA_MIN_WORDS, isAreaMix, isFlowerArea, type FlowerDensity } from "@/lib/design-document/flower-area";
import { heightEdit } from "@/lib/design-document/placed-size";
import type { Placement, Point } from "@/lib/design-document/types";
import { resolve } from "@/lib/studio/catalog-resolver";
import { areaNotes, areaOutline, areaSizeWords } from "@/lib/studio/flower-area";
import { AREA_MAX_WORDS, areaFields, areaShapeProblem, ellipseAt, rectangleAt, ringProblem, zoneShape, type AreaProblem, type AreaShape } from "@/lib/studio/flower-area-shape";
import { HANG_MAX_MM } from "@/lib/studio/hang";
import { wallPolylines } from "@/lib/studio/wall-clip";
import { roofHeightAt, sketchPergolas } from "@/lib/venues/roofs";
import { areaView, zoneAt, zoneBoxes, type ZoneBox } from "./event-view";
import type { EventScope } from "./event-read";
import { applied, changeDesign, type Planned } from "./design-change";
import { answer, EVENT_ID, liveProduct, PRODUCT_ID, variantOf, WRITE, zoneOf } from "./design-shared";

const CM = z.number().min(0).max(20_000);
const AT = z.object({ x: CM, y: CM });
const SPAN = z.number().min(10).max(20_000);
const SHAPE = z
  .discriminatedUnion("kind", [
    z.object({ kind: z.literal("zone"), marginCm: z.number().min(0).max(2000).optional().describe("Kept clear of the zone's edges; default 50.") }),
    z.object({ kind: z.literal("rectangle"), atCm: AT.describe("Its MIDDLE."), widthCm: SPAN, depthCm: SPAN }),
    z.object({ kind: z.literal("ellipse"), atCm: AT.describe("Its MIDDLE."), widthCm: SPAN, depthCm: SPAN.describe("The same as widthCm = a circle.") }),
    z.object({ kind: z.literal("points"), pointsCm: z.array(AT).min(3).max(60).describe("The corners in order, round the outline.") }),
  ])
  .describe("One shape, in cm from the zone's top-left corner: the whole zone, a rectangle, an ellipse, or 3-60 corners.");
const DENSITY = z.enum(["light", "regular", "dense"]).describe("How dense it is planted: changes the stems only, never the m² or the price.");
const HEIGHT = z.number().int().min(1).max(3000);
const HANG = z.number().int().min(1).max(HANG_MAX_MM / 10);

export type ShapeInput = z.infer<typeof SHAPE>;
export interface DrawAreaInput {
  mixId: string;
  shade?: string;
  surface: "floor" | "ceiling";
  zone?: string;
  shape: ShapeInput;
  density?: FlowerDensity;
  heightCm?: number;
  hangCm?: number;
}
export interface SetAreaInput {
  itemId: string;
  mixId?: string;
  shade?: string;
  density?: FlowerDensity;
  heightCm?: number | null;
  hangCm?: number | null;
  zone?: string;
  shape?: ShapeInput;
}

type Register = (server: McpServer) => void;

export const AREA_TOOLS = {
  draw_flower_area: (server) =>
    server.registerTool(
      "draw_flower_area",
      {
        title: "Draw a flower area",
        description: [
          "Draws one area filled with flowers on the event's plan: a garden on the floor, or flowers under the ceiling. It is filled with a flower mix (a search_catalog product with flowerMix: true, or a new one from create_flower_mix), counted in m² and priced by the mix's price per m².",
          `The shape stays inside one zone; one that leaves it, crosses itself, goes through a wall, is over ${AREA_MAX_MM / 1000} m either way or under ${AREA_MIN_MM2 / 1e6} m² is refused and nothing is drawn.`,
          "A floor area lies under everything, so tables may stand in it. A ceiling area with no hangCm lies against the ceiling.",
        ].join(" "),
        inputSchema: {
          eventId: EVENT_ID,
          mixId: PRODUCT_ID.describe("A flower mix's id."),
          shade: z.string().max(80).optional().describe("A shade of the mix, by name."),
          surface: z.enum(["floor", "ceiling"]),
          zone: z.string().max(120).optional().describe("A zone of the event's venue, by name (optional when the event stands in one zone)."),
          shape: SHAPE,
          density: DENSITY.optional(),
          heightCm: HEIGHT.optional().describe("How tall the flowers are (under a ceiling: how deep the layer is), whole cm; default the mix's."),
          hangCm: HANG.optional().describe("Ceiling only: the underside of the flowers above the floor, whole cm. Greenery may hang about 15 cm lower."),
        },
        annotations: WRITE,
      },
      async (input) => answer(await changeDesign(input.eventId, "draw_flower_area", (scope) => planDrawArea(scope, input))),
    ),

  set_flower_area: (server) =>
    server.registerTool(
      "set_flower_area",
      {
        title: "Change a flower area",
        description:
          "Changes one flower area (its id from get_event_design): its mix, shade, density, height, hang height or shape. Only what is named changes; a new shape keeps all the rest. Move it with move_items, take it off with remove_items. A locked one is not changed.",
        inputSchema: {
          eventId: EVENT_ID,
          itemId: z.string().uuid().describe("The flower area's id from get_event_design."),
          mixId: PRODUCT_ID.optional().describe("Another flower mix's id."),
          shade: z.string().max(80).optional().describe("A shade of its mix (the new one, when mixId is given), by name."),
          density: DENSITY.optional(),
          heightCm: HEIGHT.nullable().optional().describe("Whole cm; null = the mix's own."),
          hangCm: HANG.nullable().optional().describe("Ceiling only: the underside of the flowers above the floor, whole cm; null = against the ceiling."),
          zone: z.string().max(120).optional().describe("The zone the new shape is measured in; default the one the area stands in."),
          shape: SHAPE.optional(),
        },
        annotations: WRITE,
      },
      async (input) => answer(await changeDesign(input.eventId, "set_flower_area", (scope) => planSetArea(scope, input))),
    ),
} satisfies Record<string, Register>;

const REFUSAL: Record<AreaProblem, (zone: string) => string> = {
  big: () => `האזור גדול מדי: אזור פרחים אחד הוא עד ${AREA_MAX_WORDS} לכל כיוון. חלקו אותו לכמה אזורים.`,
  crossed: () => "הקווים של האזור חוצים זה את זה. שלחו את הפינות לפי הסדר, מסביב לאזור.",
  small: () => `האזור קטן מ־${AREA_MIN_WORDS}. שלחו אזור גדול יותר.`,
  wall: () => "האזור עובר דרך קיר. הקיר צריך להישאר מחוץ לאזור.",
  outside: (zone) => `האזור יוצא מהגבול של ״${zone}״. כל הצורה צריכה להיות בתוך האזור במתחם.`,
};

/** The venue's walls in the room's millimetres, as the pen is held to them. */
const wallsOf = (scope: EventScope): Point[][] => wallPolylines(scope.plan.structure).map((w) => w.map((q) => ({ x: q.x * scope.plan.mmPerUnit, y: q.y * scope.plan.mmPerUnit })));

/** A shape asked for in a zone's frame, in the room's millimetres, or why it may not be drawn. */
export function shapeInZone(input: ShapeInput, zone: ZoneBox, walls: readonly (readonly Point[])[]): AreaShape | { error: string } {
  const at = (p: Point): Point => ({ x: Math.round(zone.minX + p.x * 10), y: Math.round(zone.minY + p.y * 10) });
  const shape =
    input.kind === "zone" ? zoneShape(zone.polygon, (input.marginCm ?? 50) * 10)
    : input.kind === "points" ? { outline: input.pointsCm.map(at) }
    : (input.kind === "ellipse" ? ellipseAt : rectangleAt)(at(input.atCm), input.widthCm * 10, input.depthCm * 10);
  if (!shape) return { error: `בשוליים האלה לא נשאר מקום לאזור ב״${zone.name}״.` };
  const problem = areaShapeProblem(shape, walls, zone.polygon);
  return problem ? { error: REFUSAL[problem](zone.name) } : shape;
}

/** Why an area moved to `position` (the drawing's units) may not stand there, or null: move_items asks. */
export function movedAreaProblem(scope: EventScope, p: Placement, position: Point, zone: ZoneBox): string | null {
  const mm = scope.doc.calibration?.mmPerUnit || 1;
  const problem = ringProblem(areaOutline({ ...p, position: { x: position.x * mm, y: position.y * mm } }), wallsOf(scope), zone.polygon);
  return problem ? REFUSAL[problem](zone.name) : null;
}

function mixOf(scope: EventScope, id: string): Product | { error: string } {
  const p = liveProduct(scope, id);
  if (!p) return { error: "אין מיקס פעיל עם המזהה הזה - חפשו אותו ב־search_catalog." };
  return isAreaMix(p) ? p : { error: `״${p.name}״ אינו מיקס לאזור פרחים. בחרו מיקס (flowerMix ב־search_catalog) או צרו אחד ב־create_flower_mix.` };
}

/** The area as it stands after the change, with what its panel in the studio would warn of. */
function report(scope: EventScope, actions: Action[], id: string): Record<string, unknown> {
  const doc = applied(scope.doc, actions);
  const mm = doc.calibration?.mmPerUnit || 1;
  const inMm = (p: Placement): Placement => ({ ...p, position: { x: p.position.x * mm, y: p.position.y * mm } });
  const p = doc.placements.find((x) => x.id === id)!;
  const product = resolve(p.variantId)?.product;
  const unit = scope.plan.mmPerUnit || 1;
  const roof = roofHeightAt(arrangedStructure(scope.plan.structure, doc), scope.plan.all, sketchPergolas(doc.placements, (v) => resolve(v)?.product));
  const notes = areaNotes(inMm(p), product, (q) => roof({ x: q.x / unit, y: q.y / unit }), doc.placements.filter((q) => isFlowerArea(q, resolve(q.variantId)?.product)).map(inMm));
  return { itemId: id, mix: product?.name, ...areaView(inMm(p), product), ...(notes.length ? { notes } : {}) };
}

export function planDrawArea(scope: EventScope, input: DrawAreaInput): Planned {
  const mix = mixOf(scope, input.mixId);
  if ("error" in mix) return mix;
  const variantId = variantOf(mix, input.shade);
  if (typeof variantId !== "string") return variantId;
  if (input.hangCm !== undefined && input.surface === "floor") return { error: "גובה תלייה הוא רק לאזור תקרה." };
  const zone = zoneOf(scope, input.zone);
  if ("error" in zone) return zone;
  const shape = shapeInZone(input.shape, zone, wallsOf(scope));
  if ("error" in shape) return shape;
  const id = crypto.randomUUID();
  const placement: Placement = {
    id,
    variantId,
    layer: input.surface,
    quantity: 1,
    rotation: 0,
    scale: 1,
    ...areaFields(shape, scope.doc.calibration?.mmPerUnit || 1),
    flowerArea: input.density && input.density !== "regular" ? { density: input.density } : {},
  };
  const actions: Action[] = [{ type: "addPlacement", placement }];
  if (input.heightCm !== undefined) actions.push({ type: "setPlacementHeight", id, heightMm: heightEdit(placement, mix, input.heightCm * 10) });
  if (input.hangCm !== undefined) actions.push({ type: "setPlacementHang", id, heightMm: input.hangCm * 10 });
  const area = report(scope, actions, id);
  return { actions, what: `אזור פרחים ״${mix.name}״ (${areaSizeWords(Number(area.areaM2) * 1e6)})`, answer: { ...area, zone: zone.name } };
}

export function planSetArea(scope: EventScope, input: SetAreaInput): Planned {
  const { itemId: id } = input;
  const p = scope.doc.placements.find((x) => x.id === id);
  if (!p) return { error: `אין בשרטוט פריט ${id}.` };
  const was = resolve(p.variantId)?.product;
  if (!was || !isFlowerArea(p, was)) return { error: `״${was?.name ?? id}״ אינו אזור פרחים.` };
  if (p.locked) return { error: "האזור נעול. פותחים את הנעילה ב־Eve." };
  if ([input.mixId, input.shade, input.density, input.heightCm, input.hangCm, input.shape].every((v) => v === undefined)) return { error: "לא נאמר מה לשנות באזור." };
  if (input.hangCm != null && p.layer !== "ceiling") return { error: "גובה תלייה הוא רק לאזור תקרה." };
  const mix = input.mixId !== undefined ? mixOf(scope, input.mixId) : was;
  if ("error" in mix) return mix;
  const actions: Action[] = [];
  if (input.mixId !== undefined || input.shade !== undefined) {
    const variantId = variantOf(mix, input.shade);
    if (typeof variantId !== "string") return variantId;
    actions.push({ type: "setPlacementVariant", id, variantId });
  }
  if (input.density) actions.push({ type: "setPlacementDensity", id, density: input.density });
  if (input.heightCm !== undefined) actions.push({ type: "setPlacementHeight", id, heightMm: heightEdit(p, mix, input.heightCm === null ? null : input.heightCm * 10) });
  if (input.hangCm !== undefined) actions.push({ type: "setPlacementHang", id, heightMm: input.hangCm === null ? null : input.hangCm * 10 });
  if (input.shape) {
    const mm = scope.doc.calibration?.mmPerUnit || 1;
    const zone = zoneOf(scope, input.zone ?? zoneAt({ x: p.position.x * mm, y: p.position.y * mm }, [], zoneBoxes(scope.plan.all, scope.plan.mmPerUnit))?.name);
    if ("error" in zone) return zone;
    const shape = shapeInZone(input.shape, zone, wallsOf(scope));
    if ("error" in shape) return shape;
    const laid = areaFields(shape, mm);
    actions.push({ type: "setPlacementOutline", id, shape: { outline: laid.outline!, ...(laid.edgeCurves ? { edgeCurves: laid.edgeCurves } : {}) }, position: laid.position, rotation: 0 });
  }
  const area = report(scope, actions, id);
  return { actions, what: `שינוי אזור פרחים ״${mix.name}״ (${areaSizeWords(Number(area.areaM2) * 1e6)})`, answer: area };
}

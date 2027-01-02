// Stages and carpets on a drawing (events:write, studios only): draw_stage and draw_rug. A stage is told as
// what it is built of - shapes, each at its own height - and becomes ONE stage through the studio's own merge
// (mergeStages: the lowest part is the base, every higher one a level on it), laid in the studio's own decks.
// Shapes are given in a zone's frame (cm from its top-left corner, as `atCm` reads) and refused whole, in Hebrew.
//
// ⚠ SERVER ONLY.
import * as z from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { STAGE_PIECE_CATEGORIES } from "@/lib/catalog/categories";
import type { Product } from "@/lib/catalog/types";
import type { Action } from "@/lib/design-document/actions";
import { isAreaMix } from "@/lib/design-document/flower-area";
import { layStage, mergeStages, missingByShape, stageAreaMm2, stageFromArea, stageHeight, stageOutlineInRoom, deckTypeOf, type StagePlacement } from "@/lib/design-document/stage";
import { DEFAULT_ORDER } from "@/lib/design-document/stacking";
import { READY_PRINTS, readyPrint, type ReadyPrint } from "@/lib/studio/rug-print";
import type { Placement, Point, StageBuild } from "@/lib/design-document/types";
import { fetchStageRules } from "@/lib/settings/actions";
import { customShapeBounds } from "@/lib/studio/footprint";
import { firstVariantId } from "@/lib/studio/catalog-resolver";
import { AREA_MAX_WORDS, areaFields, areaShapeProblem, ellipseAt, rectangleAt, shapeMm2, zoneShape, type AreaProblem, type AreaShape } from "@/lib/studio/flower-area-shape";
import { cleanOutline, ellipseArea, halfRoundArea } from "@/lib/studio/stage-draw";
import { defaultFront, type DeckType } from "@/lib/studio/stage-fill";
import { pieceName } from "@/lib/studio/stage-rim";
import { pointInPolygon } from "@/lib/venues/faces";
import { wallDistanceOf } from "@/lib/venues/stage-edges";
import type { ZoneBox } from "./event-view";
import type { EventScope } from "./event-read";
import { changeDesign, type Planned } from "./design-change";
import { answer, EVENT_ID, liveProduct, PRODUCT_ID, variantOf, WRITE, zoneOf } from "./design-shared";
import { wallsOf } from "./tools-areas";
import { onTop, RUGS } from "./tools-design";

/** The new stage or carpet, and the tables that stand on it drawn on it. */
const seen = (scope: EventScope, placement: Placement): Action[] => {
  const add: Action = { type: "addPlacement", placement };
  return [add, ...onTop(scope, [add], [{ kind: "placement", id: placement.id }])];
};

const CM = z.number().min(0).max(20_000);
const AT = z.object({ x: CM, y: CM });
const SPAN = z.number().min(10).max(20_000);
const SIDE = z.enum(["top", "right", "bottom", "left"]);
type Side = z.infer<typeof SIDE>;
const OUT: Record<Side, Point> = { top: { x: 0, y: -1 }, right: { x: 1, y: 0 }, bottom: { x: 0, y: 1 }, left: { x: -1, y: 0 } };

const RECTANGLE = z.object({ kind: z.literal("rectangle"), atCm: AT.describe("Its MIDDLE."), widthCm: SPAN.describe("Along x."), depthCm: SPAN.describe("Along y.") });
const ELLIPSE = z.object({ kind: z.literal("ellipse"), atCm: AT.describe("Its MIDDLE."), widthCm: SPAN, depthCm: SPAN.describe("The same as widthCm = a circle.") });
const POINTS = z.object({ kind: z.literal("points"), pointsCm: z.array(AT).min(3).max(60).describe("The corners in order, round the outline.") });
const HALF = z.object({
  kind: z.literal("half_round"),
  atCm: AT.describe("The middle of its STRAIGHT side."),
  widthCm: SPAN.describe("The straight side's length: twice the radius."),
  bulges: SIDE.describe("The side of the zone's plan its round side faces."),
});
const STAGE_SHAPE = z.discriminatedUnion("kind", [RECTANGLE, ELLIPSE, HALF, POINTS]);
const RUG_SHAPE = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("zone"), marginCm: z.number().min(0).max(2000).optional().describe("Kept clear of the zone's edges; default 0.") }),
  RECTANGLE,
  ELLIPSE,
  POINTS,
]);

/** A stage higher than this is not one anybody builds of decks. */
const STAGE_MAX_CM = 300;
const MAX_PARTS = 40;

export interface DrawStageInput {
  zone?: string;
  parts: { shape: z.infer<typeof STAGE_SHAPE>; heightCm: number }[];
  front?: Side;
  surfaceId?: string;
  surfaceShade?: string;
  deckIds?: string[];
}
export interface DrawRugInput {
  productId: string;
  shade?: string;
  zone?: string;
  shape: z.infer<typeof RUG_SHAPE>;
  print?: ReadyPrint;
  onStage?: boolean;
}
/** The stairs' own step, when the studio has said one (StageRules). */
export type StairModule = { riserMm?: number; treadMm?: number };

type Register = (server: McpServer) => void;

export const STAGE_TOOLS = {
  draw_stage: (server) =>
    server.registerTool(
      "draw_stage",
      {
        title: "Draw a stage",
        description: [
          "Draws ONE stage on the event's plan: a straight one, a round one, or a stage of several heights. parts: every piece of it with its own height above the FLOOR (heightCm), touching or overlapping each other; where two overlap the HIGHER one shows. They become one stage: the lowest height is its base, every higher part a level on it.",
          "Steps are parts too: a half round of radius 300 at 20 cm, 240 at 40 and 180 at 60 are three round steps; a runway, a ledge along a wall and a landing are parts like any other.",
          "Eve lays it in the business's own decks and skirts its open sides; the answer says how many of each deck it takes and which pieces the decks do not cover. Pieces that do not touch are separate stages: one call for each.",
          "surfaceId covers the whole stage (a carpet, a floor). Not drawn here: a flight of stairs, a banquette or a railing on a side, which the person adds by a click on that side in Eve.",
          "A part that leaves the zone, crosses itself or goes through a wall is refused and nothing is drawn.",
        ].join(" "),
        inputSchema: {
          eventId: EVENT_ID,
          zone: z.string().max(120).optional().describe("A zone of the event's venue, by name (optional when the event stands in one zone)."),
          parts: z
            .array(z.object({ shape: STAGE_SHAPE, heightCm: z.number().int().min(5).max(STAGE_MAX_CM) }).strict())
            .min(1)
            .max(MAX_PARTS)
            .describe("Shapes in cm from the zone's top-left corner."),
          front: SIDE.optional().describe("The side of the plan the audience is on; default: away from the wall it stands by."),
          surfaceId: PRODUCT_ID.optional().describe("What covers it: a product of stage-surfaces, rugs or dance-floors."),
          surfaceShade: z.string().max(80).optional().describe("A shade of the surface, by name."),
          deckIds: z.array(PRODUCT_ID).min(1).max(20).optional().describe("Build it only of these decks (stages or stage-decks rows); default: any of the business's."),
        },
        annotations: WRITE,
      },
      async (input) => {
        const rules = await fetchStageRules();
        const step: StairModule = { ...(rules.stairRiserMm ? { riserMm: rules.stairRiserMm } : {}), ...(rules.stairTreadMm ? { treadMm: rules.stairTreadMm } : {}) };
        return answer(await changeDesign(input.eventId, "draw_stage", (scope) => planDrawStage(scope, input, step)));
      },
    ),

  draw_rug: (server) =>
    server.registerTool(
      "draw_rug",
      {
        title: "Lay a carpet or a dance floor",
        description: [
          "Lays one carpet, rug or dance floor (a product of rugs or dance-floors) on the event's plan, to its size: a whole zone, a rectangle, a round or oval one, or any outline. It lies on the floor under everything, or on the stage it is drawn over, and is counted in m².",
          "Several lie on each other in the order they are laid: the big one first. A stage's own carpet is draw_stage's surfaceId. A carved round medallion (leaves, scrolls, a ring of beads, in sand tones) can be printed over it: print \"medallion\", for a round or square one. Any other picture on a rug is added by the person in Eve.",
          "One that leaves the zone, crosses itself or goes through a wall is refused. Change its shade with edit_items, move it with move_items, take it up with remove_items.",
        ].join(" "),
        inputSchema: {
          eventId: EVENT_ID,
          productId: PRODUCT_ID.describe("A product of rugs or dance-floors."),
          shade: z.string().max(80).optional().describe("A shade of it, by name."),
          zone: z.string().max(120).optional().describe("A zone of the event's venue, by name (optional when the event stands in one zone)."),
          shape: RUG_SHAPE.describe("In cm from the zone's top-left corner."),
          print: z.enum(READY_PRINTS.map((p) => p.id) as [ReadyPrint, ...ReadyPrint[]]).optional().describe("A design of Eve's own printed over the whole of it."),
          onStage: z.boolean().optional().describe("true = it lies on the stage it is drawn on. Without it a rug runs under a stage."),
        },
        annotations: WRITE,
      },
      async (input) => answer(await changeDesign(input.eventId, "draw_rug", (scope) => planDrawRug(scope, input))),
    ),
} satisfies Record<string, Register>;

const REFUSAL: Record<AreaProblem, (what: string, zone: string) => string> = {
  big: (what) => `${what}: הצורה גדולה מדי. המידה היא עד ${AREA_MAX_WORDS} לכל כיוון.`,
  crossed: (what) => `${what}: הקווים חוצים זה את זה. שלחו את הפינות לפי הסדר, מסביב לצורה.`,
  small: (what) => `${what}: הצורה קטנה מדי.`,
  wall: (what) => `${what}: הצורה עוברת דרך קיר. הקיר צריך להישאר מחוץ לה.`,
  outside: (what, zone) => `${what}: הצורה יוצאת מהגבול של ״${zone}״.`,
};

/** A point of the zone's frame, cm, in the room's millimetres. */
const inRoom = (zone: ZoneBox) => (p: Point): Point => ({ x: Math.round(zone.minX + p.x * 10), y: Math.round(zone.minY + p.y * 10) });

/** One part's outline in the room, and its corners along a curve. */
function partOutline(shape: DrawStageInput["parts"][number]["shape"], zone: ZoneBox): { outline: Point[]; smooth: number[] } {
  const at = inRoom(zone);
  if (shape.kind === "points") return { outline: shape.pointsCm.map(at), smooth: [] };
  const c = at(shape.atCm);
  const w = shape.widthCm * 10;
  if (shape.kind === "ellipse") return ellipseArea(c, w, shape.depthCm * 10);
  if (shape.kind === "rectangle") return { outline: rectangleAt(c, w, shape.depthCm * 10).outline, smooth: [] };
  // The chord runs so that the arc is always on the same side of it.
  const n = OUT[shape.bulges];
  const a = { x: c.x + (n.y * w) / 2, y: c.y - (n.x * w) / 2 };
  const b = { x: c.x - (n.y * w) / 2, y: c.y + (n.x * w) / 2 };
  return halfRoundArea(a, b, -1);
}

/** The edge that looks most squarely to `side`: of those, the longest. */
function edgeFacing(outline: readonly Point[], side: Side): number {
  const area = outline.reduce((s, p, i) => s + p.x * outline[(i + 1) % outline.length].y - outline[(i + 1) % outline.length].x * p.y, 0);
  const wind = area >= 0 ? 1 : -1;
  const edges = outline.map((a, i) => {
    const b = outline[(i + 1) % outline.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { i, len, to: (wind * ((b.y - a.y) * OUT[side].x - (b.x - a.x) * OUT[side].y)) / len };
  });
  const best = Math.max(...edges.map((e) => e.to));
  return edges.filter((e) => e.to > best - 0.02).sort((a, b) => b.len - a.len)[0].i;
}

/** The studio's decks as the stage tool lays them: every row that is one piece. */
function decksOf(scope: EventScope, ids: readonly string[] | undefined): { type: DeckType; product: Product }[] | { error: string } {
  const rows = scope.products.filter((p) => STAGE_PIECE_CATEGORIES.includes(p.category) && !p.archived && !p.appearance?.parts?.length);
  const wrong = ids?.filter((id) => !rows.some((p) => p.id === id));
  if (wrong?.length) return { error: `לא נמצאו פלטות במה פעילות עם המזהים ${wrong.join(", ")}.` };
  const out = rows.filter((p) => !ids || ids.includes(p.id)).map((p) => ({ product: p, type: deckTypeOf(firstVariantId(p), p) })).filter((d) => d.type.widthMm > 0 && d.type.depthMm > 0);
  return out.length ? out : { error: "אין בקטלוג פלטות במה. הוסיפו פלטה אחת לפחות בקטגוריית הבמות, ואז שרטטו במה." };
}

const SURFACES: readonly string[] = ["stage-surfaces", "rugs", "dance-floors"];

export function planDrawStage(scope: EventScope, input: DrawStageInput, step: StairModule = {}): Planned {
  const zone = zoneOf(scope, input.zone);
  if ("error" in zone) return zone;
  const decks = decksOf(scope, input.deckIds);
  if ("error" in decks) return decks;
  const surface = input.surfaceId ? liveProduct(scope, input.surfaceId) : undefined;
  if (input.surfaceId && (!surface || !SURFACES.includes(surface.category) || isAreaMix(surface))) return { error: "ציפוי הבמה צריך להיות מוצר פעיל של משטחי במה, שטיחים או רחבות ריקודים." };
  const surfaceVariant = surface ? variantOf(surface, input.surfaceShade) : undefined;
  if (surfaceVariant && typeof surfaceVariant !== "string") return surfaceVariant;

  const walls = wallsOf(scope);
  const mm = scope.plan.mmPerUnit || 1;
  const toWall = wallDistanceOf(scope.plan.structure);
  const problems: string[] = [];
  const parts: StagePlacement[] = input.parts.flatMap(({ shape, heightCm }, i) => {
    const drawn = partOutline(shape, zone);
    const problem = areaShapeProblem({ outline: drawn.outline }, walls, zone.polygon);
    if (problem) {
      problems.push(REFUSAL[problem](`חלק ${i + 1}`, zone.name));
      return [];
    }
    const first = input.front ? edgeFacing(drawn.outline, input.front) : defaultFront(drawn.outline, (p) => toWall({ x: p.x / mm, y: p.y / mm }) * mm);
    const clean = drawn.smooth.length ? { outline: drawn.outline, front: first } : cleanOutline(drawn.outline, first);
    const at = stageFromArea(clean.outline, clean.front);
    const stage: StageBuild = { outline: at.outline, front: at.front, decks: decks.map((d) => d.type.id), heightMm: heightCm * 10, ...(drawn.smooth.length ? { smooth: drawn.smooth } : {}) };
    return [{ id: crypto.randomUUID(), variantId: "", layer: "floor", quantity: 1, scale: 1, position: at.position, rotation: at.rotation, stage } as StagePlacement];
  });
  if (problems.length) return { error: `הבמה לא שורטטה. ${problems.join(" ")}`, problems };

  const deckOf = (id: string) => decks.find((d) => d.type.id === id)?.type;
  // The biggest part first: the merged stage takes its front and its rows of decks from it.
  const ordered = [...parts].sort((a, b) => stageAreaMm2(b.stage) - stageAreaMm2(a.stage));
  const one = ordered.length === 1 ? { stage: ordered[0].stage, position: ordered[0].position, rotation: ordered[0].rotation } : mergeStages(ordered, deckOf);
  if (!one) return { error: "החלקים אינם במה אחת: יש ביניהם רווח, או חור שהם סוגרים עליו. הצמידו אותם, או שרטטו כל במה בקריאה נפרדת." };

  const first = (category: string) => {
    const p = scope.products.find((x) => x.category === category && !x.archived);
    return p ? firstVariantId(p) : undefined;
  };
  const stage: StageBuild = {
    ...one.stage,
    heightMm: stageHeight(one.stage, deckOf),
    // What the studio's own stage tool gives a new stage: the rows its edges are counted as, its step.
    stairsVariant: first("stage-stairs"),
    skirtVariant: first("stage-skirts"),
    benchVariant: first("stage-benches"),
    barrierVariant: first("stage-barriers"),
    backdropVariant: first("stage-backdrops"),
    rampVariant: first("stage-ramps"),
    ...step,
    ...(surfaceVariant ? { surfaceVariant } : {}),
    stairs: [],
  };
  const laid = layStage(stage, deckOf);
  if (!laid.decks.length) return { error: "אף פלטת במה בקטלוג לא נכנסת בצורה הזאת. הגדילו אותה, או הוסיפו לקטלוג פלטה קטנה יותר." };
  const tally = new Map<string, number>();
  for (const d of laid.decks) tally.set(d.typeId, (tally.get(d.typeId) ?? 0) + 1);
  const counted = [...tally].sort((a, b) => b[1] - a[1]);
  const scale = scope.doc.calibration?.mmPerUnit || 1;
  const id = crypto.randomUUID();
  const placement: Placement = {
    id,
    variantId: counted[0][0],
    layer: "floor",
    quantity: 1,
    scale: 1,
    position: { x: Math.round(one.position.x / scale), y: Math.round(one.position.y / scale) },
    rotation: one.rotation,
    stage,
  };
  const missing = missingByShape(laid.missing).map((m) => ({ piece: pieceName(m.info), count: m.count }));
  const areaM2 = Math.round(stageAreaMm2(stage) / 1e4) / 100;
  const heights = [...new Set([stage.heightMm!, ...(stage.levels ?? []).map((l) => l.heightMm)])].sort((a, b) => a - b).map((h) => Math.round(h / 10));
  return {
    actions: seen(scope, placement),
    what: `במה של ${areaM2} מ״ר`,
    answer: {
      itemId: id,
      zone: zone.name,
      areaM2,
      heightsCm: heights,
      decks: counted.map(([typeId, count]) => ({ deck: decks.find((d) => d.type.id === typeId)!.product.name, count })),
      ...(missing.length ? { missing } : {}),
      ...(laid.coverage < 0.98 ? { covered: `${Math.round(laid.coverage * 100)}%` } : {}),
      ...(surface ? { surface: surface.name } : {}),
    },
  };
}


export function planDrawRug(scope: EventScope, input: DrawRugInput): Planned {
  const product = liveProduct(scope, input.productId);
  if (!product || !RUGS.includes(product.category)) return { error: "צריך מוצר פעיל של שטיחים או רחבות ריקודים - חפשו אותו ב־search_catalog." };
  const variantId = variantOf(product, input.shade);
  if (typeof variantId !== "string") return variantId;
  const zone = zoneOf(scope, input.zone);
  if ("error" in zone) return zone;

  const at = inRoom(zone);
  const { shape } = input;
  const drawn: AreaShape | null =
    shape.kind === "zone" ? zoneShape(zone.polygon, (shape.marginCm ?? 0) * 10)
    : shape.kind === "points" ? { outline: shape.pointsCm.map(at) }
    : (shape.kind === "ellipse" ? ellipseAt : rectangleAt)(at(shape.atCm), shape.widthCm * 10, shape.depthCm * 10);
  if (!drawn) return { error: `בשוליים האלה לא נשאר מקום ב״${zone.name}״.` };
  const problem = areaShapeProblem(drawn, wallsOf(scope), zone.polygon);
  if (problem) return { error: REFUSAL[problem](`״${product.name}״`, zone.name) };

  const scale = scope.doc.calibration?.mmPerUnit || 1;
  const { outline, edgeCurves, ...fields } = areaFields(drawn, scale);
  const id = crypto.randomUUID();
  const placement: Placement = {
    id,
    variantId,
    layer: "floor",
    quantity: 1,
    rotation: 0,
    scale: 1,
    ...fields,
    // A rectangle is a rug's own shape: its corners and sides keep their grips in the studio.
    ...(shape.kind === "rectangle" ? {} : { outline, ...(edgeCurves ? { edgeCurves } : {}) }),
  };
  if (input.print) {
    if (product.category !== "rugs") return { error: "הדפס מונח רק על שטיח, לא על רחבת ריקודים." };
    const around = customShapeBounds(drawn.outline, drawn.edgeCurves);
    placement.print = readyPrint(input.print, { widthMm: around.w, depthMm: around.h });
  }
  if (input.onStage) {
    // A new rug runs under a stage (EVE-124), and is brought over it by hand. The stage's own place in the stack, and
    // later in it: over the deck, under what stands there.
    const under = scope.doc.placements.filter((p): p is StagePlacement => !!p.stage && drawn.outline.every((q) => pointInPolygon({ x: q.x / scale, y: q.y / scale }, stageOutlineInRoom(p as StagePlacement))));
    if (!under.length) return { error: `השטיח לא נמצא כולו על במה - הקטינו או הזיזו אותו, או בלי onStage.` };
    placement.order = Math.max(...under.map((p) => p.order ?? DEFAULT_ORDER.item));
  }
  const actions = seen(scope, placement);
  const areaM2 = Math.round(shapeMm2(drawn) / 1e4) / 100;
  return { actions, what: `״${product.name}״ (${areaM2} מ״ר)`, answer: { itemId: id, zone: zone.name, areaM2 } };
}

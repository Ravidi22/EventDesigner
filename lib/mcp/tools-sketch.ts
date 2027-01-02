// Tables read off a picture of a hall's sketch, put on an event's drawing by an AI app (events:write,
// studios only): place_sketch_tables. Any venue's sketch, in any style: the AI looks at the picture and
// says what it sees in the PICTURE's own units; where that is in the room is ./sketch-fit.ts. Eve is never
// handed the picture.
//
// Every problem is told at once and nothing is placed until there is none: a wrong reading is put right in
// one go, and the person is shown a list before anything is drawn.
//
// ⚠ SERVER ONLY.
import * as z from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { groupAction } from "@/app/(app)/studio/moves";
import { tableFootprint } from "@/components/footprint-shape";
import type { Action } from "@/lib/design-document/actions";
import { isUnnumbered, tableNumber } from "@/lib/design-document/groups";
import type { DesignTable } from "@/lib/design-document/types";
import { defaultVariantId } from "@/lib/studio/catalog-resolver";
import { footprintBounds } from "@/lib/studio/footprint";
import { footprintPolygons, polysGap, type Poly } from "@/lib/studio/proximity";
import { pointInPolygon } from "@/lib/venues/faces";
import { inCatalog } from "./catalog-scope";
import { applied, changeDesign, type Planned } from "./design-change";
import { answer, EVENT_ID, liveProduct, PRODUCT_ID, variantOf, WRITE, zoneOf } from "./design-shared";
import { readEventScope, type EventScope } from "./event-read";
import { fitPicture, pointsTo, readTurn } from "./sketch-fit";
import { json, refused } from "./tool-kit";
import { floorBoxes, inTheWay, nextNumbers, onTop, tableMaker } from "./tools-design";
import { NO_EVENT } from "./tools-events";

type Register = (server: McpServer) => void;

/** As many as one call may place; the same as place_items. */
const MAX_TABLES = 200;
/** Points that disagree by more than this are a wrong pairing, not a hand's tremble. */
const FIT_MAX_CM = 100;
/** Two tables that only touch are as the sketch drew them: each is held against the others this much smaller. */
const TOUCH = 0.94;
/** Pieces of one table stand this close on the sketch, or closer: they are drawn TOUCH smaller, and a sketch is drawn by hand. */
const JOIN_MAX_MM = 400;
/** A table drawn this far from its row's size is worth a second look. */
const SIZE_OFF = 0.1;

const SPOT = z.object({ x: z.number().finite(), y: z.number().finite() });

export const SKETCH_TOOLS = {
  place_sketch_tables: (server) =>
    server.registerTool(
      "place_sketch_tables",
      {
        title: "Place tables from a picture of a hall's sketch",
        description: [
          "Puts on the event's plan the tables you READ off a picture of a hall's layout: a venue's sketch from any program, a scan, a drawing by hand, a photo of a page. You say where things are IN THE PICTURE, in any one unit (pixels, or fractions of its width for both x and y), y down; Eve does the sums into the hall, also for a photo taken at an angle. Do not turn them into centimetres yourself.",
          "First: get_venue, for the zone's corners (outlineCm), its openings and features. search_catalog, for the table rows. get_event_design, for what stands there already.",
          "fit: points you can see in the picture AND know in the zone, 4 or more when the page is photographed at an angle, the farther apart the better. Corners of the walls are best; a door or a stage of get_venue does too. Check the doors and the stage before you pair corners: a sketch may be drawn turned round from Eve's plan, and four corners fit the wrong way round as well.",
          "tables: for each, productId (by its shape and size, from the sketch's legend, its chairs or its size beside a wall), at = its middle, edge = a round table: a point on its rim; a table with one pointed or narrow end (a drop, a triangle, a half round): that end; any other: the middle of one of its SHORT sides. From edge Eve reads the table's turn and its size (onSketchCm: across a round one, along any other): when two rows are close, such as a 160 and a 180, compare it with them and send the nearer. number = as written on the sketch, left out when there is none or you cannot read it. One table made of several pieces pushed together (two long ones end to end, curved pieces in a row, a long one with half rounds at its ends): send every piece with the SAME number, each touching another; they become one table. seats when the sketch shows them.",
          "ALWAYS call first with check: true. Nothing is drawn, and the answer lists each table as Eve would place it and every problem. Show the person a short list (how many of each table, the numbers, what you were not sure of, what has no match in their catalog) and call again without check once they agree. undo_last_change takes it all back.",
          "A table with no match: ask the person, then use the nearest row (edit_tables can give it its own size where its row allows) or create_products. Not placed here: bars and furniture (place_items, layout at), a dance floor or a passage to keep free of tables (place_items, clearAreas), stages (draw_stage), carpets (draw_rug).",
        ].join(" "),
        inputSchema: {
          eventId: EVENT_ID,
          zone: z.string().max(120).optional().describe("The zone the sketch shows, by name (optional when the event stands in one zone)."),
          fit: z
            .array(z.object({ picture: SPOT, roomCm: SPOT.describe("The same point, cm from the zone's top-left corner.") }))
            .min(2)
            .max(20),
          tables: z
            .array(
              z
                .object({
                  productId: PRODUCT_ID,
                  shade: z.string().max(80).optional(),
                  number: z.number().int().min(0).max(9999).optional(),
                  seats: z.number().int().min(0).max(60).optional(),
                  at: SPOT,
                  edge: SPOT.optional(),
                })
                .strict(),
            )
            .min(1)
            .max(MAX_TABLES),
          chair: PRODUCT_ID.optional().describe("The chair round every one of them (a chairs row)."),
          check: z.boolean().optional().describe("true: only say what would be placed and what is wrong."),
        },
        annotations: WRITE,
      },
      async ({ eventId, check, ...input }) => {
        if (!check) return answer(await changeDesign(eventId, "place_sketch_tables", (scope) => planSketch(scope, input)));
        const scope = await readEventScope(eventId);
        if (!scope) return refused({ error: NO_EVENT });
        const planned = inCatalog(scope.products, () => planSketch(scope, input), scope.event.shades);
        return "error" in planned ? refused(planned) : json({ checked: true, drawn: false, ...planned.answer });
      },
    ),
} satisfies Record<string, Register>;

export interface SketchInput {
  zone?: string;
  fit: { picture: { x: number; y: number }; roomCm: { x: number; y: number } }[];
  tables: { productId: string; shade?: string; number?: number; seats?: number; at: { x: number; y: number }; edge?: { x: number; y: number } }[];
  chair?: string;
}

const FIT_PROBLEM = {
  line: "מהנקודות ב־fit אי אפשר לדעת איפה האולם בתמונה: הן על קו אחד או באותו מקום. בחרו נקודות רחוקות זו מזו, למשל פינות הקירות.",
  mirrored: "הנקודות ב־fit הופכות את האולם כמו במראה, או שזוגות מהן התחלפו. בדקו איזו פינה בתמונה היא איזו פינה באולם.",
} as const;

export function planSketch(scope: EventScope, input: SketchInput): Planned {
  const zone = zoneOf(scope, input.zone);
  if ("error" in zone) return zone;
  const fit = fitPicture(input.fit.map((f) => ({ picture: f.picture, room: f.roomCm })));
  if ("problem" in fit) return { error: FIT_PROBLEM[fit.problem] };
  if (fit.error > FIT_MAX_CM) return { error: `הנקודות ב־fit לא מסתדרות זו עם זו (הפרש של ${Math.round(fit.error)} ס״מ). בדקו את הזוגות, או שלחו רק את פינות הקירות.` };
  const chair = input.chair ? liveProduct(scope, input.chair) : undefined;
  if (input.chair && chair?.category !== "chairs") return { error: "הכיסא צריך להיות מוצר פעיל בקטגוריית כיסאות." };

  const { doc } = scope;
  const mmPer = doc.calibration?.mmPerUnit || 1;
  const problems: string[] = [];
  const taken = new Set(doc.tables.filter((t) => !isUnnumbered(doc, t)).map((t) => tableNumber(doc, t)));
  const given = input.tables.flatMap((t) => t.number ?? []);
  const already = [...new Set(given.filter((n) => taken.has(n)))];
  if (already.length) problems.push(`השולחנות ${already.join(", ")} כבר בשרטוט. הסירו אותם קודם, או שלחו רק את החדשים.`);
  // A table with no number takes the next one after every number there is, on the plan or on the sketch.
  let free = Math.max(0, nextNumbers(doc, 1)[0] - 1, ...given);

  const make = tableMaker(scope);
  const made: { table: DesignTable; name: string; poly: Poly[]; row: Record<string, unknown> }[] = [];
  input.tables.forEach((t, i) => {
    const name = t.number === undefined ? `השולחן ה־${i + 1} ברשימה` : `שולחן ${t.number}`;
    const product = liveProduct(scope, t.productId);
    if (product?.category !== "tables" || product.composition) return void problems.push(`${name}: המוצר ${t.productId} אינו שולחן פעיל בקטלוג.`);
    const variantId = t.shade ? variantOf(product, t.shade) : defaultVariantId(product);
    if (typeof variantId !== "string") return void problems.push(`${name}: ${variantId.error}`);
    const at = fit.at(t.at);
    const edge = t.edge ? fit.at(t.edge) : undefined;
    if (!at || edge === null) return void problems.push(`${name}: הנקודה מחוץ לדף שבתמונה.`);

    const number = t.number ?? ++free;
    const position = { x: Math.round((zone.minX + at.x * 10) / mmPer), y: Math.round((zone.minY + at.y * 10) / mmPer) };
    const table = make(product, { variantId, number, position, ...(t.seats !== undefined ? { seats: t.seats } : {}) });
    const shape = tableFootprint(table);
    const box = footprintBounds(shape);
    const round = shape.kind === "circle";
    const outlines = round ? [] : footprintPolygons(shape, { x: 0, y: 0 });
    const points = outlines.length === 1 ? pointsTo(outlines[0]) : null;
    const long = (points === null ? Math.max(box.w, box.h) : points % 180 === 0 ? box.w : box.h) / 10;
    let drawn: number | undefined;
    if (edge) {
      drawn = Math.round(2 * Math.hypot(edge.x - at.x, edge.y - at.y));
      if (!round && drawn > 0) {
        // A row whose depth is its longer side lies along y before it is turned.
        const along = (Math.atan2(edge.y - at.y, edge.x - at.x) * 180) / Math.PI;
        if (points !== null) table.rotation = readTurn(along - points, 360);
        else table.rotation = readTurn(along - (box.h > box.w ? 90 : 0), Math.abs(box.w - box.h) < 20 ? 90 : 180);
      }
    }
    const poly = footprintPolygons(shape, { x: position.x * mmPer, y: position.y * mmPer }, table.rotation, false, TOUCH);
    if (!poly.flat().every((p) => pointInPolygon(p, zone.polygon))) problems.push(`${name}: יוצא מהאזור ״${zone.name}״ (המרכז ב־${Math.round(at.x)}, ${Math.round(at.y)} ס״מ).`);
    made.push({
      table,
      name,
      poly,
      row: {
        number,
        row: product.name,
        atCm: { x: Math.round(at.x), y: Math.round(at.y) },
        ...(table.rotation ? { degrees: table.rotation } : {}),
        ...(table.seats ? { seats: table.seats } : {}),
...(drawn !== undefined ? { onSketchCm: drawn } : {}),
        ...(drawn !== undefined && Math.abs(drawn - long) > long * SIZE_OFF ? { sizeOff: `the row is ${Math.round(long)}` } : {}),
      },
    });
  });

  // What stands there already: tables by their own outline, the rest by its box.
  const standing = inTheWay(floorBoxes(scope), true).map((b) => {
    const t = doc.tables.find((x) => x.id === b.id);
    if (t) return { name: isUnnumbered(doc, t) ? "שולחן שכבר בשרטוט" : `שולחן ${tableNumber(doc, t)} שכבר בשרטוט`, poly: footprintPolygons(tableFootprint(t), { x: b.x, y: b.y }, t.rotation ?? 0, t.mirrored, TOUCH) };
    return { name: "פריט שכבר בשרטוט", poly: footprintPolygons({ kind: "rect", widthMm: b.widthMm, depthMm: b.depthMm }, b, 0, false, TOUCH) };
  });
  made.forEach((a, i) => {
    for (const b of [...made.slice(i + 1), ...standing]) if (polysGap(a.poly, b.poly).distance === 0) problems.push(`${a.name} עולה על ${b.name}.`);
  });
  // Pieces sent with one number are ONE table, so each has to reach all the others through pieces that touch.
  const blocks = [...new Set(given)].map((n) => made.filter((m) => m.row.number === n)).filter((b) => b.length > 1);
  for (const block of blocks) {
    const reached = new Set([block[0]]);
    for (const a of reached) for (const b of block) if (!reached.has(b) && polysGap(a.poly, b.poly).distance <= JOIN_MAX_MM) reached.add(b);
    if (reached.size < block.length) problems.push(`המספר ${block[0].row.number} מופיע על ${block.length} שולחנות שלא נוגעים זה בזה. לשולחן אחד מכמה חלקים הם צריכים לגעת, ולשולחנות נפרדים צריך מספר לכל אחד.`);
  }
  const off = made.filter((m) => m.row.sizeOff).length;
  const shown = {
    zone: zone.name,
    fitErrorCm: Math.round(fit.error),
    tables: made.map((m) => m.row),
    ...(off ? { note: "sizeOff: the table is drawn at another size than its catalog row. Sketch symbols are often not to scale; when other rows fit better, ask the person." } : {}),
  };
  if (problems.length) return { error: `שום שולחן לא הונח. ${problems.slice(0, 30).join(" ")}`, problems: problems.slice(0, 30), ...(problems.length > 30 ? { moreProblems: problems.length - 30 } : {}), ...shown };

  const actions: Action[] = made.map((m) => ({ type: "addTable", table: m.table }));
  const laid = applied(doc, actions);
  for (const block of blocks) actions.push(groupAction(laid, block.map((m) => ({ kind: "table" as const, id: m.table.id })), crypto.randomUUID()));
  if (chair) actions.push({ type: "setTableChair", ids: made.map((m) => m.table.id), variantId: defaultVariantId(chair) });
  actions.push(...onTop(scope, actions, made.map((m) => ({ kind: "table", id: m.table.id }))));
  return { actions, what: `${made.length} שולחנות מסקיצה של האולם`, answer: { placed: made.length - blocks.reduce((n, b) => n + b.length - 1, 0), ...(blocks.length ? { joined: blocks.map((b) => b[0].row.number) } : {}), ...shown } };
}

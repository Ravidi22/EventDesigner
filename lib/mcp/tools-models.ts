// A product's 3D designed by an AI app (2026-12-31): the one place an AI writes a row's LOOK, and only
// as a list of simple solids in centimetres (lib/catalog/item-model.ts) — read back as numbers, held to
// the product's own size, and capped at what a room can carry. Never a file, an address or a material
// of its own.
//
// ⚠ SERVER ONLY. Runs inside runAsAiConnection: currentActor() here IS the person who connected.
import * as z from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { appNameOf } from "@/lib/ai-connections/audit";
import { auditText } from "@/lib/audit/render";
import { peopleOf, recordAudit } from "@/lib/audit/write";
import { CATEGORY_BY_ID } from "@/lib/catalog/categories";
import { MODEL_CATEGORIES, MODEL_NAME_MAX, MODEL_PARTS_MAX, MODEL_POINTS_MAX, MODEL_SOLIDS_MAX, MODEL_STONES_MAX, MODEL_TRIANGLES_MAX, CHAIR_TRIANGLES_MAX, SHELL_ACROSS_MAX, SHELL_ROWS_MAX, modelFrom, modelTrianglesMax, type ItemModel } from "@/lib/catalog/item-model";
import { CHASED_STYLES, CRAFT_MM, QUILT_STYLES, SHINES } from "@/lib/catalog/finish";
import { MATERIALS } from "@/lib/catalog/material";
import { carriedFinishes, modelGroups, takesShade } from "@/lib/catalog/model-groups";
import { writeProduct } from "@/lib/catalog/product-write";
import type { Product } from "@/lib/catalog/types";
import { footprintBounds, resolveFootprint } from "@/lib/studio/footprint";
import { readProduct } from "./catalog-read";
import { editRefusal } from "./product-input";
import { spendLimit } from "./rate-limit";
import { attempt, caller, json, refused } from "./tool-kit";

const n = z.number().min(-3000).max(3000);
const size = z.number().min(0.02).max(3000);
const P2 = z.array(n).length(2);
const P3 = z.array(n).length(3);
const COMMON = {
  name: z.string().min(1).max(MODEL_NAME_MAX).optional().describe("What the person calls this part, short, in the product's language (Hebrew: בסיס, גוף, צוואר, אהיל, פס האהיל, דוגמת הפס, נורה)."),
  colour: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().describe("#rrggbb. Omit = the product's shade."),
  material: z.enum(MATERIALS as [string, ...string[]]).optional().describe("Omit = plain matt."),
  shine: z.enum(SHINES as [string, ...string[]]).optional().describe("Omit = the material's own."),
  quilt: z
    .object({ size: z.number().min(CRAFT_MM.quilted.min / 10).max(CRAFT_MM.quilted.max / 10).describe("Seam to seam, cm."), style: z.enum(QUILT_STYLES).optional().describe("Omit = diamonds."), border: z.number().min(0).max(50).optional().describe("A cushion's or a shell's: only its front is stitched, this many cm of its edge left plain. Omit = stitched all over. A shell's front is the side from which its rows run left to right: for an outer back stitched behind, write them right to left.") })
    .optional()
    .describe("Stitched upholstery: sunken seams with the padding swelling between them. Never draw seams as rods."),
  brushed: z.literal(true).optional().describe("A worn, mottled velvet or suede: pale veins and darker clouds in the part's colour. With material velvet."),
  woven: z.literal("cane").optional().describe("Woven cane, seen through its holes: a chair's cane back or seat, a screen. On a thin plate, shell or cushion in the straw's colour. Never draw the weave with rods."),
  relief: z
    .object({ style: z.enum(CHASED_STYLES), size: z.number().min(CRAFT_MM.chased.min / 10).max(CRAFT_MM.chased.max / 10).optional().describe("One repeat, cm.") })
    .optional()
    .describe("The surface is worked or rough by nature: pitted = a pale stone full of small dark holes (travertine); cast = weathered garden stone with fine pores and soft stains; rough = hewn stone or raw clay; acanthus = a running scroll of leaves carved in plaster or stone, a frieze `size` cm high (give the part that height); scrolls = chased metal; hammered. Never draw these with rods."),
  flame: z
    .object({ z: n.describe("Its height, cm."), reach: z.number().min(0.5).max(3000).describe("How far its light fades into the part, cm."), colour: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional() })
    .optional()
    .describe("With glows: where inside it the light is. A lit pillar candle = its wax colour below, glows, flame at its top in orange."),
  glows: z.literal(true).optional().describe("Lit from inside (a lamp's shade, a bulb)."),
  at: P3.optional().describe("[x, y, z] of its middle, z its BOTTOM (a ball's and a ring's z is their centre). Omit = 0,0,0."),
  turn: z.number().min(-360).max(360).optional().describe("Degrees about its own upright axis."),
  on: z
    .object({ part: z.string().min(1).max(MODEL_NAME_MAX), edge: z.enum(["top", "bottom"]), size: z.number().min(0.1).max(200) })
    .optional()
    .describe("Written by Eve's own editor on a contour or a fringe the person sewed to the part of that name. Never write it yourself; when you send a design you read with get_product, keep these parts as they are (move them with their part if you move its edge)."),
  repeat: z
    .array(z.union([z.object({ count: z.number().int().min(1).max(200), step: P3 }), z.object({ count: z.number().int().min(1).max(200), around: z.literal(true), about: P2.optional() })]))
    .max(2)
    .optional()
    .describe("Copies: {count, step} = in a row; {count, around: true} = evenly round the item's upright axis, or round the upright line at about: [x, y] (one of several chandeliers in a row). Two = the first row repeated by the second."),
};
const SOFT = {
  crown: z.number().min(-20).max(50).optional().describe("How far its middle swells over its edge, cm (a seat: 1.5-3; below 0 = dished)."),
  piping: z.number().min(0.1).max(10).optional().describe("A cord sewn round its seam: its thickness, cm (usually 0.6-1)."),
};
/** One solid of a design, as the AI writes it. */
export const MODEL_PART = z.discriminatedUnion("shape", [
  z.object({
    shape: z.literal("turned"),
    profile: z.array(P2).min(2).max(MODEL_POINTS_MAX).describe("[radius, z] from bottom to top, turned round the upright axis: a body, a neck, a drum shade (open where the radius is not 0)."),
    flutes: z.object({ count: z.number().int().min(3).max(80), depth: z.number().min(0.02).max(20) }).optional().describe("Grooves up the body."),
    sides: z.number().int().min(3).max(12).optional().describe("Flat sides instead of round: 4 = a square stepped foot. The radius is then to the middle of a side."),
    ...COMMON,
  }),
  z.object({ shape: z.literal("box"), size: z.array(size).length(3).describe("[width, depth, height]"), rounded: z.number().min(0).max(50).optional().describe("Rounded edges, cm."), ...COMMON }),
  z.object({ shape: z.literal("ball"), radius: size, ...COMMON }),
  z.object({ shape: z.literal("ring"), radius: size, thickness: size.max(200), ...COMMON }),
  z.object({
    shape: z.literal("rod"),
    points: z.array(P3).min(2).max(MODEL_POINTS_MAX).describe("The line it follows, a smooth curve through the points."),
    thickness: size.max(200).describe("Its diameter."),
    endThickness: size.max(200).optional(),
    closed: z.literal(true).optional().describe("A loop."),
    straight: z.literal(true).optional().describe("Straight between the points, with corners."),
    ...COMMON,
  }),
  z.object({
    shape: z.literal("plate"),
    outline: z.array(P2).min(3).max(MODEL_POINTS_MAX).describe("A flat shape: [x, y] lying down, or [x, z] when upright."),
    thickness: size,
    upright: z.literal(true).optional().describe("Standing, facing the front."),
    ...COMMON,
  }),
  z.object({
    shape: z.literal("cushion"),
    outline: z.array(P2).min(3).max(MODEL_POINTS_MAX).describe("Its outline, a smooth closed curve through 8-16 points: [x, y] lying down (a seat), or [x, z] when upright (a flat back)."),
    thickness: z.number().min(0.3).max(200),
    rounded: z.number().min(0).max(100).optional().describe("Radius of its edge. Omit = fully round."),
    upright: z.literal(true).optional(),
    ...SOFT,
    ...COMMON,
  }),
  z.object({
    shape: z.literal("shell"),
    rows: z
      .array(z.array(P3).min(3).max(SHELL_ACROSS_MAX))
      .min(2)
      .max(SHELL_ROWS_MAX)
      .describe("A padded skin curved both ways, as a chair's back that wraps the sitter: rows of [x, y, z] from the bottom up, each from left to right with the same number of points, through the MIDDLE of the padding. 5-7 rows of 7-9 points. The first and last row and the two ends are its edge: narrow a row for a waist, raise its middle points for an arched top, bring its end points forward (larger y) for wings."),
    thickness: z.number().min(0.3).max(100),
    ...SOFT,
    crown: z.number().min(0).max(30).optional().describe("How far each face swells in its middle, cm."),
    ...COMMON,
  }),
  z.object({
    shape: z.literal("curtain"),
    from: P2.describe("[x, y] where its top edge begins."),
    to: P2.describe("[x, y] where its top edge ends."),
    height: size.describe("Of the cloth, cm: it falls to the z of `at` (the floor when omitted)."),
    sheer: z.literal(true).optional().describe("A voile or chiffon that is seen through. Omit = closed cloth."),
    tie: z.object({ z: n.describe("Height of the tie, cm."), along: n.describe("Where the gathered cloth is held: cm from `from` along its line, past either end too."), width: z.number().min(1).max(200).describe("How wide it is there, usually 8-16.") }).optional().describe("Swept to one side and held, as at a chuppah's column. Omit = it hangs straight."),
    foot: P2.optional().describe("How far the cloth spreads on the floor: [from, to], cm along the same line."),
    ...COMMON,
  }).describe("A cloth hanging in soft folds: a chuppah's or an arch's curtain. Never build one from shells or rods."),
  z.object({
    shape: z.literal("fringe"),
    length: z.number().min(0.5).max(200).describe("How far the strands hang down from `at`, cm."),
    radius: size.min(0.5).optional().describe("Round a circle: a round shade's hem."),
    sides: z.number().int().min(3).max(12).optional().describe("With radius: a flat-sided shade's hem; the radius is then to the middle of a side."),
    outline: z.array(P2).min(3).max(MODEL_POINTS_MAX).optional().describe("Or round any closed outline, [x, y]."),
    ...COMMON,
  }),
]);

/** The size a design is held to

/** The size a design is held to: the product's own footprint and height, in cm. */
export function modelSizeOf(p: Product): ItemModel["sizeCm"] | null {
  const b = footprintBounds(resolveFootprint(p));
  const [width, depth, height] = [b.w, b.h, p.dimensions.heightMm].map((v) => Math.round(v) / 10);
  return width > 0 && depth > 0 && height > 0 ? { width, depth, height } : null;
}

/** Why this row takes no design, or null. */
export function modelRefusal(p: Product): string | null {
  const refusal = editRefusal(p);
  if (refusal) return refusal;
  if (!MODEL_CATEGORIES.has(p.category)) return `לפריט מהקטגוריה ״${CATEGORY_BY_ID[p.category]?.label ?? p.category}״ אי אפשר לבנות עיצוב תלת־ממד מחלקים. אפשר ב: ${[...MODEL_CATEGORIES].map((c) => CATEGORY_BY_ID[c]?.label ?? c).join(", ")}.`;
  if (!modelSizeOf(p)) return `ל״${p.name}״ חסרות מידות - קודם מעדכנים אותן ב־update_product.`;
  return null;
}

/** Said in the ANSWER about a row that may take a design and has none. An AI app keeps its own copy of
 *  the tool list for hours after a deploy (Claude: about six), so a new tool is unknown to it while it
 *  tells the person that Eve cannot do this; an answer is never such a copy. */
const DESIGN_NOTE =
  "3D: Eve shows its own general picture for this category. To make it look like the real item, use Eve's design_product tool (simple parts in cm; Eve takes no .glb). " +
  "If you do not have design_product, your copy of Eve's tool list is old, and Eve can do this: ask the person to refresh the tools list of the Eve connector in their AI app's connector settings (in Claude: Settings > Connectors > Eve > Refresh tools list) and then to start a new chat.";
export function designNote(products: readonly Product[], scopes: readonly string[]): { about3d?: string } {
  return scopes.includes("catalog:write") && products.some((p) => !p.appearance?.model && modelRefusal(p) === null) ? { about3d: DESIGN_NOTE } : {};
}

export const MODEL_TOOLS = {
  design_product: (server: McpServer) =>
    server.registerTool(
      "design_product",
      {
        title: "Design a product's 3D",
        description:
          "Build a product's 3D in Eve from simple solids and upholstered shapes, so it stands in the 3D room looking like the real thing - from a photo in this chat, a description, or a model you already made. This is how a 3D design reaches Eve: it takes no 3D file (.glb, .obj). Create the product first (create_products) with its real sizes. " +
          "Centimetres, in the item's own frame: x to the right, y toward the front, z up; the middle at x=0, y=0 and the bottom at z=0. The whole design must measure what the product measures (it is checked, and refused with both numbers); one measured by its diameter is that wide at its widest - a vase with two handles may be less deep. Arms round a stem (a candlestick of three): the stem is the middle, and the product's diameter, or its equal width and depth, is twice the reach of an arm. " +
          "Look at the photo closely and work from the bottom up: read each height and width as a share of the whole, one part for each thing you can see - foot, steps, rings, neck, body, shade, trims. A round body is `turned` with its true outline; grooves are `flutes`; a square stepped foot is `turned` with sides 4; beads are a ball with repeat; a printed or embroidered pattern on a band is thin rods or balls just off its surface, with repeat around. A padded seat is a `cushion` and a curved padded back a `shell` - never a plate, a ball or a tube round an edge; stitching is `quilt`, mottled velvet `brushed`. Look at where the back meets the seat: a back that wraps the seat is WIDER than the seat there, its ends come forward along the seat's sides and run down to its underside, and the seat narrows to sit inside it; a thick back is two shells, the pad and behind it the outer back with its `piping`. Name every part: solids with one name are ONE part in Eve's editor, where the person picks it and changes its colour, material, shine and pattern - so give one name to what is one surface (a body and its grooves), and another to what has another colour (a band, its print). Give each part its colour from the photo as it would look in plain daylight, not under coloured light. A part that comes in the product's shades gets NO colour (or exactly its first shade's): it then follows the shade chosen in Eve; any other colour stays the same in every shade. " +
          `At most ${MODEL_PARTS_MAX} parts, ${MODEL_SOLIDS_MAX} solids with their copies and about ${MODEL_TRIANGLES_MAX} triangles: small repeated things need few points. Hanging crystals are thin upright boxes of material crystal (up to 4 cm wide) and beads are crystal balls: Eve draws them as cut stones, up to ${MODEL_STONES_MAX} beside that limit, so hang hundreds, in tiers, round a glowing core. Crystal arms, feet and vases are seen through; a glass chimney or cylinder is a turned part of glass-clear with the candle inside. A chair: at most ${CHAIR_TRIANGLES_MAX} triangles, for it is drawn again at every seat round the tables; its back stands at y below 0 and the sitter faces +y. ` +
          "A call replaces the whole design; get_product returns it as design3d with what the person changed in Eve since: to change a part, read it first, and send it all again with the same names. Outline bands and fringes the person sewed on in Eve come back marked `on`: send them back as they are. parts: null removes it and brings back Eve's own picture. The 2D plan is drawn from the same parts, seen from above. For chairs, lamps, candlesticks, vases, chandeliers, columns, fountains, arches, gates, sofas, bars, chuppahs, backdrops, trees, centrepieces, game tables and other items (takes3d in list_categories). You cannot see the result: tell the person to open the product's 3D in Eve and say what to correct.",
        inputSchema: {
          productId: z.string().uuid().describe("The product's id from search_catalog."),
          parts: z.array(MODEL_PART).min(1).max(MODEL_PARTS_MAX).nullable(),
        },
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      },
      async ({ productId, parts }) => {
        const c = await caller();
        const limit = await spendLimit("design_product", c);
        if ("retryAfter" in limit) return refused({ error: `יותר מדי עיצובים בדקה. נסו שוב בעוד ${limit.retryAfter} שניות.` });
        const existing = await readProduct(productId);
        if (!existing) return refused({ error: "אין בקטלוג מוצר עם המזהה הזה - חפשו אותו ב־search_catalog." });
        const refusal = parts ? modelRefusal(existing) : editRefusal(existing);
        if (refusal) return refused({ error: refusal });
        if (!parts && !existing.appearance?.model) return refused({ error: `ל״${existing.name}״ אין עיצוב שנבנה מחלקים.` });
        const read = parts ? modelFrom(parts, modelSizeOf(existing)!, modelTrianglesMax(existing.category), !!existing.dimensions.diameterMm) : null;
        if (read && "error" in read) return refused(read);
        const live = existing.variants.filter((v) => !v.archived);
        const first = live[0]?.swatch;
        const model: ItemModel | null = read && { ...read.model, ...(first ? { shade: first } : {}) };
        const { model: _old, ...look } = existing.appearance ?? { shape: existing.dimensions.diameterMm ? ("circle" as const) : ("rect" as const), content: "none" as const };
        const product: Product = { ...existing, appearance: carriedFinishes(existing.appearance, model ? { ...look, model } : look, existing.category, existing.variants) };
        const written = await attempt("design_product", () =>
          writeProduct(
            product,
            async (tx) => {
              const app = await appNameOf(tx, c.clientId);
              await recordAudit(tx, {
                organizationId: c.organizationId,
                actorUserId: c.userId,
                action: "ai.product_updated",
                target: { kind: "product", id: productId },
                summary: read ? `דרך ${app}: עיצוב תלת־ממד ל״${auditText(product.name)}״` : `דרך ${app}: הוסר עיצוב התלת־ממד של ״${auditText(product.name)}״`,
                people: await peopleOf(tx, [c.userId]),
                details: { clientId: c.clientId, app, changed: ["design3d"], ...(read ? { parts: read.model.parts.length } : {}) },
              });
            },
            { unchangedSince: existing.updatedAt },
          ),
        );
        if ("error" in written) return refused({ error: written.error });
        if (!read || !model) return json({ removed: product.name });
        const inShade = modelGroups(model, existing.category).filter((g) => takesShade(g, first)).map((g) => g.label);
        return json({
          designed: product.name,
          measuredCm: read.measuredCm,
          solids: read.solids,
          triangles: read.triangles,
          ...(live.length > 1 ? { partsInTheShades: inShade } : {}),
          ...(live.length > 1 && !inShade.length ? { note: `No part is in the first shade's colour (${live[0].name}), so the product looks the same in all its ${live.length} shades. Send it again with no colour on the parts that come in the shades.` } : {}),
        });
      },
    ),
} satisfies Record<string, (server: McpServer) => void>;

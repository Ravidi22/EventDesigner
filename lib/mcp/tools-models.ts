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
import { MODEL_CATEGORIES, MODEL_NAME_MAX, MODEL_PARTS_MAX, MODEL_POINTS_MAX, MODEL_SOLIDS_MAX, MODEL_TRIANGLES_MAX, modelFrom, type ItemModel } from "@/lib/catalog/item-model";
import { SHINES } from "@/lib/catalog/finish";
import { MATERIALS } from "@/lib/catalog/material";
import { carriedFinishes } from "@/lib/catalog/model-groups";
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
  glows: z.literal(true).optional().describe("Lit from inside (a lamp's shade, a bulb)."),
  at: P3.optional().describe("[x, y, z] of its middle, z its BOTTOM (a ball's and a ring's z is their centre). Omit = 0,0,0."),
  turn: z.number().min(-360).max(360).optional().describe("Degrees about its own upright axis."),
  repeat: z
    .array(z.union([z.object({ count: z.number().int().min(1).max(200), step: P3 }), z.object({ count: z.number().int().min(1).max(200), around: z.literal(true) })]))
    .max(2)
    .optional()
    .describe("Copies: {count, step} = in a row; {count, around: true} = evenly round the item's upright axis. Two = the first row repeated by the second."),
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
]);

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
          "Build a product's 3D in Eve from simple solids, so it stands in the 3D room looking like the real thing - from a photo in this chat, a description, or a model you already made. This is how a 3D design reaches Eve: it takes no 3D file (.glb, .obj). Create the product first (create_products) with its real sizes. " +
          "Centimetres, in the item's own frame: x to the right, y toward the front, z up; the middle at x=0, y=0 and the bottom at z=0. The whole design must measure what the product measures (it is checked, and refused with both numbers). " +
          "Look at the photo closely and work from the bottom up: read each height and width as a share of the whole, one part for each thing you can see - foot, steps, rings, neck, body, shade, trims. A round body is `turned` with its true outline; grooves are `flutes`; a square stepped foot is `turned` with sides 4; beads are a ball with repeat; a printed or embroidered pattern on a band is thin rods or balls just off its surface, with repeat around. Name every part: solids with one name are ONE part in Eve's editor, where the person picks it and changes its colour, material, shine and pattern - so give one name to what is one surface (a body and its grooves), and another to what has another colour (a band, its print). Give each part its colour from the photo as it would look in plain daylight, not under coloured light. " +
          `At most ${MODEL_PARTS_MAX} parts, ${MODEL_SOLIDS_MAX} solids with their copies and about ${MODEL_TRIANGLES_MAX} triangles: small repeated things need few points. ` +
          "A call replaces the whole design; get_product returns it as design3d with what the person changed in Eve since: to change a part, read it first, and send it all again with the same names. parts: null removes it and brings back Eve's own picture. The plan keeps its symbol. For lamps, candlesticks, vases, chandeliers, columns, fountains, arches, gates, sofas, bars, chuppahs, backdrops, trees, centrepieces, game tables and other items (takes3d in list_categories). You cannot see the result: tell the person to open the product's 3D in Eve and say what to correct.",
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
        const read = parts ? modelFrom(parts, modelSizeOf(existing)!) : null;
        if (read && "error" in read) return refused(read);
        const { model: _old, ...look } = existing.appearance ?? { shape: existing.dimensions.diameterMm ? ("circle" as const) : ("rect" as const), content: "none" as const };
        const product: Product = { ...existing, appearance: carriedFinishes(existing.appearance, read ? { ...look, model: read.model } : look, existing.category) };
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
        return json(read ? { designed: product.name, measuredCm: read.measuredCm, solids: read.solids, triangles: read.triangles } : { removed: product.name });
      },
    ),
} satisfies Record<string, (server: McpServer) => void>;

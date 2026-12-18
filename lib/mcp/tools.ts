// The tools an AI app may call at /api/mcp (EVE-117) — a FIXED registry (DECIDE-9): nothing here is
// built from what a request asks for, and every tool is a thin wrapper over the app's own lib/
// functions, so every rule they enforce holds for the AI too. Tool descriptions are English (the AI
// reads them); everything a person reads stays Hebrew (DECIDE-10).
//
// ⚠ SERVER ONLY. Runs inside runAsAiConnection (lib/auth/acting-person.ts): currentActor() here IS
// the person who approved the connection.
import * as z from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { writeNewProducts, writeProduct } from "@/lib/catalog/product-write";
import { fetchSuppliers } from "@/lib/suppliers/actions";
import { actingAiConnection } from "@/lib/auth/acting-person";
import { appNameOf } from "@/lib/ai-connections/audit";
import { peopleOf, recordAudit } from "@/lib/audit/write";
import { auditText } from "@/lib/audit/render";
import { currentActor } from "@/lib/db/org";
import { ROLE_CAPABILITIES } from "@/lib/team/types";
import type { Product } from "@/lib/catalog/types";
import { readLiveProducts, readProduct } from "./catalog-read";
import { categoriesFor, searchProducts, summarize } from "./catalog-view";
import { changedKeys, changedProduct, meaningfulChanges, newProductFrom, type InputContext, type ProductChanges, type ProductInput } from "./product-input";
import { spendInOrder, spendLimit } from "./rate-limit";
import { attachPhoto } from "./photo";

export const SERVER_INSTRUCTIONS = [
  "Eve is a Hebrew, right-to-left studio app for event designers and their suppliers.",
  "You act as the person who connected you, in their business's catalog only: products and categories.",
  "Names, categories and shades are Hebrew; keep them in Hebrew unless the person asks otherwise.",
  "Every size is in centimetres. Prices are in Israeli shekels (₪); `price` is what the client pays, `costPrice` what the business pays.",
  "Call list_categories before creating products, and search_catalog first to avoid duplicates.",
  "New products are private to the business. You can create and edit products, never delete or archive them.",
  "Refusals come back in Hebrew: pass them on to the person as they are.",
  "A photo is added from a public https address of the image itself (attach_photo); never invent an address, and a picture pasted into the chat is added in Eve's own product drawer.",
].join(" ");

/** The money fields before and after an edit, when any of them changed — for the audit row. */
function moneyChange(before: Product, after: Product): { money?: { before: Record<string, unknown>; after: Record<string, unknown> } } {
  const pick = (p: Product) => ({ unitPrice: p.unitPrice ?? null, priceUnit: p.priceUnit ?? "unit", costPrice: p.costPrice ?? null });
  const [a, b] = [pick(before), pick(after)];
  return JSON.stringify(a) === JSON.stringify(b) ? {} : { money: { before: a, after: b } };
}

const json = (value: unknown): CallToolResult => ({ content: [{ type: "text", text: JSON.stringify(value) }] });
/** A refusal the person can act on — the AI reads it back to them (Hebrew, DECIDE-10). */
const refused = (value: unknown): CallToolResult => ({ isError: true, content: [{ type: "text", text: JSON.stringify(value) }] });
const FAILED = "השמירה נכשלה. נסו שוב בעוד רגע.";

// ── What an AI may write (lib/mcp/product-input.ts turns it into a row) ──
// Never an id, who may see the row, its look, a composite's parts or a flower spec: those keys are
// not here, and zod drops a key it does not know (check:mcp-tools holds the list).
const money = z.number().min(0).max(1_000_000_000);
const SIZE = z
  .object({
    diameter: z.number().min(0).max(100_000).optional(),
    width: z.number().min(0).max(100_000).optional(),
    depth: z.number().min(0).max(100_000).optional(),
    height: z.number().min(0).max(100_000).optional(),
  })
  .describe("Centimetres. Which ones a category needs is its measuredBy (list_categories); a height in whole cm.");
const SHADE = z.object({
  name: z.string().min(1).max(60).describe("The shade or version, in Hebrew (\"זהב\", \"לבן\")."),
  colour: z.string().max(7).optional().describe("Hex colour of the shade, e.g. #c8a24a."),
  price: money.optional().describe("This shade's own client price in ₪, only when it differs from the product's."),
});
export const PRODUCT_FIELDS = {
  name: z.string().min(1).max(200).describe("The product's name, in Hebrew as the person writes it."),
  category: z.string().min(1).max(60).describe("A category id (or its Hebrew label) from list_categories with creatable: true."),
  sizeCm: SIZE.optional(),
  fields: z.record(z.string().max(40), z.number().int().min(0).max(10_000)).optional().describe("The category's count fields by key (list_categories), e.g. {\"seats\": 10}."),
  spec: z.string().max(2000).optional().describe("Free specification text (materials, what is included)."),
  price: money.optional().describe("What the CLIENT pays, in ₪, per priceUnit."),
  priceUnit: z.enum(["unit", "m", "m2"]).optional().describe("What the price is per; default: the category's."),
  costPrice: money.optional().describe("What the BUSINESS pays, in ₪, per priceUnit."),
  supplier: z.string().max(120).optional().describe("The NAME of one of the business's suppliers, as it appears in Eve."),
  stockKind: z.enum(["owned", "rented", "consumable"]).optional().describe("owned = from the business's store; rented = hired per event; consumable = bought per event."),
  stockQty: z.number().int().min(0).max(1_000_000_000).optional().describe("How many the business owns (owned stock only)."),
  styleTags: z.array(z.string().min(1).max(40)).max(20).optional().describe("Style words in Hebrew, e.g. קלאסי, מודרני."),
  shades: z.array(SHADE).max(50).optional().describe("Shades / versions of the product."),
};
export const CHANGE_FIELDS = {
  name: PRODUCT_FIELDS.name.optional(),
  category: PRODUCT_FIELDS.category.optional(),
  sizeCm: SIZE.optional(),
  fields: PRODUCT_FIELDS.fields,
  spec: z.string().max(2000).nullable().optional().describe("New specification text; null clears it."),
  price: money.nullable().optional().describe("New client price in ₪; null clears it."),
  priceUnit: PRODUCT_FIELDS.priceUnit,
  costPrice: money.nullable().optional().describe("New cost in ₪; null clears it."),
  supplier: z.string().max(120).nullable().optional().describe("A supplier's name; null clears it."),
  stockKind: PRODUCT_FIELDS.stockKind,
  stockQty: z.number().int().min(0).max(1_000_000_000).nullable().optional().describe("New owned count; null clears it."),
  styleTags: PRODUCT_FIELDS.styleTags.describe("Replaces the product's style tags."),
  shades: z.array(SHADE).max(50).optional().describe("Shades to add or change, matched by name. A shade not listed stays as it is."),
};
export const CREATE_MAX = 100;

/** The person, the app and what they may write — for one write tool call. */
async function writeContext(needsSuppliers: boolean): Promise<{ ctx: InputContext; organizationId: string; userId: string; clientId: string; seesMoney: boolean }> {
  const actor = await currentActor();
  const person = actingAiConnection();
  if (!person) throw new Error("a write tool ran outside an AI connection");
  const seesMoney = ROLE_CAPABILITIES[actor.role].money;
  const suppliers = needsSuppliers && seesMoney ? (await fetchSuppliers()).filter((s) => !s.archived).map((s) => ({ id: s.id, name: s.name })) : [];
  return {
    ctx: { isSupplier: actor.organizationKind === "supplier", seesMoney, suppliers, newId: () => crypto.randomUUID() },
    organizationId: actor.organizationId,
    userId: person.userId,
    clientId: person.clientId,
    seesMoney,
  };
}

/** Every tool, the scope it needs, and how it registers. Read tools need catalog:read, writes catalog:write. */
export const TOOL_SCOPES = {
  list_categories: "catalog:read",
  search_catalog: "catalog:read",
  create_products: "catalog:write",
  update_product: "catalog:write",
  attach_photo: "catalog:write",
} as const;
export type ToolName = keyof typeof TOOL_SCOPES;

const SEARCH_MAX = 50;

function register(server: McpServer, name: ToolName): void {
  switch (name) {
    case "list_categories":
      server.registerTool(
        name,
        {
          title: "List catalog categories",
          description:
            "The catalog's categories: id, Hebrew label, group, shape (round = diameter, box = width × depth, both), whether a height is needed, count fields, the price unit, and whether a new product may be created in it. Call before creating products.",
          annotations: { readOnlyHint: true, openWorldHint: false },
        },
        async () => {
          const { organizationKind } = await currentActor();
          return json({ categories: categoriesFor(organizationKind === "supplier") });
        },
      );
      return;
    case "search_catalog":
      server.registerTool(
        name,
        {
          title: "Search the catalog",
          description:
            "Find products in the business's catalog by words (name, spec, category, shade) and/or a category id. Returns id, name, category, size in cm, price, shades and whether it has a photo. Archived products are left out. Use it to avoid duplicates and to find a product to edit.",
          inputSchema: {
            query: z.string().max(200).optional().describe("Words to match, in Hebrew or as written in the catalog. Empty = everything."),
            category: z.string().max(60).optional().describe("A category id from list_categories."),
            limit: z.number().int().min(1).max(SEARCH_MAX).optional().describe(`How many to return (default 25, at most ${SEARCH_MAX}).`),
          },
          annotations: { readOnlyHint: true, openWorldHint: false },
        },
        async ({ query, category, limit }) => {
          const actor = await currentActor();
          const found = searchProducts(await readLiveProducts({ category }), query, category);
          const seesMoney = ROLE_CAPABILITIES[actor.role].money;
          return json({ total: found.length, products: found.slice(0, limit ?? 25).map((p) => summarize(p, seesMoney)) });
        },
      );
      return;
    case "create_products":
      server.registerTool(
        name,
        {
          title: "Create catalog products",
          description: `Add 1–${CREATE_MAX} new products to the business's catalog in one call — all of them or none. Sizes in centimetres, prices in ₪. Each product needs a name and a creatable category, plus the sizes its category's measuredBy asks for (and a height unless the category has a default). If any product is refused, nothing is created and the answer lists each refused product by its index with the reason, in Hebrew. Photos cannot be added here.`,
          inputSchema: { products: z.array(z.object(PRODUCT_FIELDS)).min(1).max(CREATE_MAX) },
          annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
        },
        async ({ products: input }) => {
          const w = await writeContext(input.some((p) => p.supplier !== undefined));
          const limit = await spendLimit("create_products", w);
          if ("retryAfter" in limit) return refused({ error: `יותר מדי בקשות יצירה בדקה. נסו שוב בעוד ${limit.retryAfter} שניות.` });
          const built = input.map((p) => newProductFrom(p as ProductInput, w.ctx));
          const refusals = built.flatMap((b, index) => ("error" in b ? [{ index, name: input[index].name, reason: b.error }] : []));
          if (refusals.length) return refused({ created: 0, refused: refusals });
          const list = built.flatMap((b) => ("product" in b ? [b.product] : []));
          try {
            await writeNewProducts(list, async (tx) => {
              const app = await appNameOf(tx, w.clientId);
              await recordAudit(tx, {
                organizationId: w.organizationId,
                actorUserId: w.userId,
                action: "ai.products_created",
                ...(list.length === 1 ? { target: { kind: "product", id: list[0].id } } : {}),
                summary: list.length === 1 ? `דרך ${app}: מוצר חדש בקטלוג — ״${auditText(list[0].name)}״` : `דרך ${app}: ${list.length} מוצרים חדשים בקטלוג`,
                people: await peopleOf(tx, [w.userId]),
                details: { clientId: w.clientId, app, productIds: list.map((p) => p.id) },
              });
            });
          } catch (error) {
            console.error("[mcp] create_products failed", error);
            return refused({ error: FAILED });
          }
          return json({ created: list.map((p) => summarize(p, w.seesMoney)) });
        },
      );
      return;
    case "attach_photo":
      server.registerTool(
        name,
        {
          title: "Attach a photo to a product",
          description:
            "Set a product's photo (or one shade's) from a PUBLIC https address of the image file itself — a JPEG, PNG, WebP or AVIF on a supplier's site or a CDN, not a page that shows it. Eve downloads it, redraws it without its metadata, and stores its own copy; the old photo is replaced. A picture pasted into this chat has no such address: tell the person to add it in Eve's product drawer. Never make up an address.",
          inputSchema: {
            productId: z.string().uuid().describe("The product's id from search_catalog."),
            imageUrl: z.string().min(9).max(2048).describe("https:// address of the image file."),
            shadeId: z.string().uuid().optional().describe("A shade's id from search_catalog — the photo is that shade's. Omit for the product's own photo."),
          },
          annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
        },
        async ({ productId, imageUrl, shadeId }) => {
          const w = await writeContext(false);
          // Three counts: this connection, this person across every app they approved, this business —
          // in that order, stopping at the first refusal, so a connection over its own count does not
          // spend the person's or the business's on every retry.
          const limit = await spendInOrder([
            () => spendLimit("attach_photo", w),
            () => spendLimit("attach_photo_person", { userId: w.userId, clientId: "*" }),
            () => spendLimit("attach_photo_business", { userId: w.organizationId, clientId: "#business" }),
          ]);
          if ("retryAfter" in limit) return refused({ error: `יותר מדי תמונות בדקה. נסו שוב בעוד ${limit.retryAfter} שניות.` });
          const done = await attachPhoto({ productId, imageUrl, shadeId }, w);
          return "error" in done ? refused(done) : json(done);
        },
      );
      return;
    case "update_product":
      server.registerTool(
        name,
        {
          title: "Edit a catalog product",
          description:
            "Change one existing product (find its id with search_catalog). Only the fields given change; null clears a value. Shades are matched by name — a listed one is added or changed, an unlisted one stays. A built-in product keeps its category; a product drawn in Eve's shape editor keeps its sizes; composite and archived products are edited in Eve. A refusal comes back in Hebrew.",
          inputSchema: { productId: z.string().uuid().describe("The product's id from search_catalog."), changes: z.object(CHANGE_FIELDS) },
          annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
        },
        async ({ productId, changes: given }) => {
          const changes = meaningfulChanges(given as ProductChanges);
          const w = await writeContext(changes.supplier !== undefined && changes.supplier !== null);
          const keys = changedKeys(changes);
          if (!keys.length) return refused({ error: "לא נאמר מה לשנות." });
          // One row, of the acting person's business only (readProduct scopes it by currentActor()).
          const existing = await readProduct(productId);
          if (!existing) return refused({ error: "אין בקטלוג מוצר עם המזהה הזה — חפשו אותו ב־search_catalog." });
          const built = changedProduct(existing, changes, w.ctx);
          if ("error" in built) return refused({ error: built.error });
          try {
            const written = await writeProduct(built.product, async (tx) => {
              const app = await appNameOf(tx, w.clientId);
              await recordAudit(tx, {
                organizationId: w.organizationId,
                actorUserId: w.userId,
                action: "ai.product_updated",
                target: { kind: "product", id: productId },
                summary: `דרך ${app}: עריכת ״${auditText(built.product.name)}״`,
                people: await peopleOf(tx, [w.userId]),
                // The money as it was and as it is: a page the AI read may have been written to steer it
                // (prompt injection), so an owner can see exactly what a price change was, and undo it.
                details: { clientId: w.clientId, app, changed: keys, ...moneyChange(existing, built.product) },
              });
            }, { unchangedSince: existing.updatedAt });
            if ("error" in written) return refused({ error: written.error });
          } catch (error) {
            console.error("[mcp] update_product failed", error);
            return refused({ error: FAILED });
          }
          return json({ updated: summarize(built.product, w.seesMoney), changed: keys });
        },
      );
      return;
  }
}

/** A server for one request, with the tools the token's scopes allow — nothing else is listed. */
export function buildMcpServer(scopes: readonly string[]): McpServer {
  const server = new McpServer({ name: "eve", version: "1.0.0" }, { instructions: SERVER_INSTRUCTIONS });
  for (const name of Object.keys(TOOL_SCOPES) as ToolName[]) {
    if (scopes.includes(TOOL_SCOPES[name])) register(server, name);
  }
  return server;
}

// The catalog tools (EVE-117 round 1, completed in round 2's stage 1): read the categories and the
// products, create and edit products, attach a photo, and the business's suppliers. Every tool is a
// thin wrapper over the app's own lib/ functions, so every rule they enforce holds for the AI too.
// Descriptions are English (the AI reads them); everything a person reads stays Hebrew (DECIDE-10).
//
// ⚠ SERVER ONLY. Runs inside runAsAiConnection: currentActor() here IS the person who connected.
import * as z from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { writeNewProducts, writeProduct } from "@/lib/catalog/product-write";
import { fetchSuppliers } from "@/lib/suppliers/actions";
import { readSupplier, readSupplierNames, writeSupplier } from "@/lib/suppliers/supplier-write";
import { appNameOf } from "@/lib/ai-connections/audit";
import { peopleOf, recordAudit } from "@/lib/audit/write";
import { auditText } from "@/lib/audit/render";
import { isAreaMix } from "@/lib/catalog/area-mix";
import { QUOTE_INCLUDES_MAX, type Product } from "@/lib/catalog/types";
import { HANG_MAX_MM } from "@/lib/studio/hang";
import { UNPRICED_NOTE, unpricedMix } from "@/lib/studio/flower-area";
import type { Supplier } from "@/lib/suppliers/types";
import { readLiveNames, readLiveProducts, readProduct } from "./catalog-read";
import { categoriesFor, detail, examplesOf, findDuplicates, searchProducts, summarize, type SummaryContext } from "./catalog-view";
import { supplierNameTaken } from "./names";
import { changedKeys, changedProduct, meaningfulChanges, newProductFrom, type InputContext, type ProductChanges, type ProductInput } from "./product-input";
import { newArrangementFrom, newMixFrom } from "./mix-input";
import { spendInOrder, spendLimit } from "./rate-limit";
import { attachPhoto } from "./photo";
import { designNote } from "./tools-models";
import { caller, FAILED, json, NO_MONEY, refused, type Caller } from "./tool-kit";

/** The money fields before and after an edit, when any of them changed — for the audit row. */
function moneyChange(before: Product, after: Product): { money?: { before: Record<string, unknown>; after: Record<string, unknown> } } {
  const pick = (p: Product) => ({ unitPrice: p.unitPrice ?? null, priceUnit: p.priceUnit ?? "unit", costPrice: p.costPrice ?? null });
  const [a, b] = [pick(before), pick(after)];
  return JSON.stringify(a) === JSON.stringify(b) ? {} : { money: { before: a, after: b } };
}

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
const SEAT = z.number().min(20).max(100).optional().describe("Chairs only: the seat's height above the floor, whole cm (a dining chair 45, a bar stool 75). The chair's own height is sizeCm.height.");
const HANG = z.number().int().min(1).max(HANG_MAX_MM / 10);
const CLEAR = z.number().int().min(0).max(10_000);
const SHADE = z.object({
  name: z.string().min(1).max(60).describe("The shade or version, in Hebrew (\"זהב\", \"לבן\")."),
  colour: z.string().max(7).optional().describe("Hex colour of the shade, e.g. #c8a24a."),
  price: money.optional().describe("This shade's own client price in ₪, only when it differs from the product's."),
});
export const PRODUCT_FIELDS = {
  name: z.string().min(1).max(200).describe("The product's name, in Hebrew as the person writes it."),
  category: z.string().min(1).max(60).describe("A category id (or its Hebrew label) from list_categories with creatable: true."),
  sizeCm: SIZE.optional(),
  seatHeightCm: SEAT,
  fields: z.record(z.string().max(40), z.number().int().min(0).max(10_000)).optional().describe("The category's count fields by key (list_categories), e.g. {\"seats\": 10}."),
  spec: z.string().max(2000).optional().describe("Free specification text (materials, what is included)."),
  hangHeightCm: HANG.optional().describe("Items hung from the ceiling only (a chandelier): how high its bottom hangs above the floor, whole cm. Never only in spec."),
  clearanceCm: CLEAR.optional().describe("Clear room the item needs around it, whole cm: the sketch warns when something stands closer."),
  quoteIncludes: z.string().max(QUOTE_INCLUDES_MAX).optional().describe("What the item includes, as the CLIENT reads it under its name in the quote. No internal facts."),
  price: money.optional().describe("What the CLIENT pays, in ₪, per priceUnit."),
  priceUnit: z.enum(["unit", "m", "m2"]).optional().describe("What the price is per; default: the category's."),
  costPrice: money.optional().describe("What the BUSINESS pays, in ₪, per priceUnit."),
  supplier: z.string().max(120).optional().describe("The NAME of one of the business's suppliers (list_suppliers)."),
  stockKind: z.enum(["owned", "rented", "consumable"]).optional().describe("owned = from the business's store; rented = hired per event; consumable = bought per event."),
  stockQty: z.number().int().min(0).max(1_000_000_000).optional().describe("How many the business owns (owned stock only)."),
  styleTags: z.array(z.string().min(1).max(40)).max(20).optional().describe("Style words in Hebrew, e.g. קלאסי, מודרני."),
  shades: z.array(SHADE).max(50).optional().describe("Shades / versions of the product."),
};
export const CHANGE_FIELDS = {
  name: PRODUCT_FIELDS.name.optional(),
  category: PRODUCT_FIELDS.category.optional(),
  sizeCm: SIZE.optional(),
  seatHeightCm: SEAT,
  fields: PRODUCT_FIELDS.fields,
  spec: z.string().max(2000).nullable().optional().describe("New specification text; null clears it."),
  hangHeightCm: HANG.nullable().optional().describe("New hanging height (see create_products); null clears it."),
  clearanceCm: CLEAR.nullable().optional().describe("New clear room around it, whole cm; null clears it."),
  quoteIncludes: z.string().max(QUOTE_INCLUDES_MAX).nullable().optional().describe("New text of what it includes, read by the client in the quote; null clears it."),
  price: money.nullable().optional().describe("New client price in ₪; null clears it."),
  priceUnit: PRODUCT_FIELDS.priceUnit,
  costPrice: money.nullable().optional().describe("New cost in ₪; null clears it."),
  supplier: z.string().max(120).nullable().optional().describe("A supplier's name; null clears it."),
  stockKind: PRODUCT_FIELDS.stockKind,
  stockQty: z.number().int().min(0).max(1_000_000_000).nullable().optional().describe("New owned count; null clears it."),
  styleTags: PRODUCT_FIELDS.styleTags.describe("Replaces the product's style tags."),
  shades: z.array(SHADE).max(50).optional().describe("Shades to add or change, matched by name. A shade not listed stays as it is."),
};
/** What an AI may write into a supplier row — never an id, never archived. */
export const SUPPLIER_FIELDS = {
  name: z.string().min(1).max(120).describe("The supplier's name, as the business calls them."),
  contactName: z.string().max(120).optional().describe("Who to talk to there."),
  phone: z.string().max(40).optional(),
  supplies: z.string().max(300).optional().describe("What they supply, free text in Hebrew (\"פרחים, ירק, אגרטלים\")."),
  note: z.string().max(2000).optional(),
};
/** A flower mix (EVE-211): the only place a flower spec is written by an AI. */
export const MIX_FIELDS = {
  name: PRODUCT_FIELDS.name,
  pricePerM2: money.optional().describe("What the CLIENT pays per m², in ₪, as the person says it. Without one the area is quoted with no price."),
  heightCm: z.number().int().min(1).max(3000).optional().describe("How tall the flowers are, whole cm; default 40."),
  shade: z.object({ name: SHADE.shape.name, colour: SHADE.shape.colour }).optional().describe("The mix's shade: flowers with no colour of their own take it."),
  flowers: z
    .array(
      z.object({
        name: z.string().min(1).max(80).describe("The flower or greenery, in Hebrew, singular (\"ורד\", \"אקליפטוס\")."),
        stemsPerM2: z.number().int().min(1).max(1000).describe("Its stems in one m²."),
        colour: z.string().max(7).optional().describe("Its own hex colour, when not the mix's shade."),
        lengthCm: z.number().int().min(5).max(250).optional().describe("The stem's length, whole cm."),
      }),
    )
    .min(1)
    .max(40),
};
/** A flower arrangement with its flowers (EVE-224), per one arrangement. */
export const ARRANGEMENT_FIELDS = {
  name: PRODUCT_FIELDS.name,
  sizeCm: z
    .object({ diameter: z.number().positive().max(3000).optional(), width: z.number().positive().max(3000).optional(), depth: z.number().positive().max(3000).optional(), height: z.number().positive().max(3000) })
    .describe("The whole arrangement, flowers included: diameter (or width and depth), and height."),
  price: money.optional().describe("What the CLIENT pays for one, in ₪, as the person says it."),
  shades: z.array(z.object({ name: SHADE.shape.name, colour: SHADE.shape.colour })).max(20).optional().describe("Shades it comes in: a flower with no colour of its own takes the shade's."),
  flowers: z
    .array(
      z.object({
        name: MIX_FIELDS.flowers.element.shape.name,
        stems: z.number().int().min(1).max(2000).describe("Its stems in ONE arrangement."),
        colour: z.string().max(7).optional().describe("Its own hex colour, when not the shade's."),
        lengthCm: z.number().int().min(5).max(250).optional().describe("The stem's length, whole cm."),
      }),
    )
    .min(1)
    .max(40),
};
export const CREATE_MAX = 100;
const SEARCH_MAX = 50;

/** The live suppliers, for naming one on a write and on a read: id and name only (PR #91 review). */
async function suppliersOf(c: Caller): Promise<{ id: string; name: string }[]> {
  return c.seesMoney ? readSupplierNames() : [];
}

async function summaryContext(c: Caller): Promise<SummaryContext> {
  const names = new Map((await suppliersOf(c)).map((s) => [s.id, s.name]));
  return { seesMoney: c.seesMoney, supplierName: (id) => names.get(id) };
}

/** The person, the app and what they may write — for one write tool call. */
async function writeContext(needsSuppliers: boolean): Promise<{ ctx: InputContext } & Caller> {
  const c = await caller();
  const suppliers = needsSuppliers ? await suppliersOf(c) : [];
  return { ...c, ctx: { isSupplier: c.organizationKind === "supplier", seesMoney: c.seesMoney, suppliers, newId: () => crypto.randomUUID() } };
}

/** New private rows and their one audit row, all or none (create_products, create_flower_mix). */
async function createRows(w: Caller, list: Product[]) {
  try {
    await writeNewProducts(list, async (tx) => {
      const app = await appNameOf(tx, w.clientId);
      await recordAudit(tx, {
        organizationId: w.organizationId,
        actorUserId: w.userId,
        action: "ai.products_created",
        ...(list.length === 1 ? { target: { kind: "product", id: list[0].id } } : {}),
        summary: list.length === 1 ? `דרך ${app}: מוצר חדש בקטלוג - ״${auditText(list[0].name)}״` : `דרך ${app}: ${list.length} מוצרים חדשים בקטלוג`,
        people: await peopleOf(tx, [w.userId]),
        details: { clientId: w.clientId, app, productIds: list.map((p) => p.id) },
      });
    });
  } catch (error) {
    console.error("[mcp] creating catalog rows failed", error);
    return refused({ error: FAILED });
  }
  const ctx = await summaryContext(w);
  const unpriced = list.some((p) => isAreaMix(p) && unpricedMix(p));
  return json({ created: list.map((p) => summarize(p, ctx)), ...(unpriced ? { notes: [UNPRICED_NOTE] } : {}), ...designNote(list, w.scopes) });
}

type Register = (server: McpServer) => void;
const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;
const WRITES = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } as const;

// `satisfies`, not a type annotation: the keys stay literal, so tools.ts can check at compile time
// that every name in TOOL_SCOPES has a registration (PR #91 review).
export const CATALOG_TOOLS = {
  list_categories: (server) =>
    server.registerTool(
      "list_categories",
      {
        title: "List catalog categories",
        description:
          "The catalog's categories: id, Hebrew label, group, where a product of it stands (placement), other names people use for it (aliases), up to three of the business's own products in it (examples), shape (measuredBy), whether a height is needed, count fields, the price unit, whether a new product may be created in it, and whether a product of it may be given a 3D of its own with design_product (takes3d; the others Eve builds from the drawing or from their own fields). Call before creating products.",
        annotations: READ_ONLY,
      },
      async () => {
        const c = await caller();
        return json({ categories: categoriesFor(c.organizationKind === "supplier", examplesOf(await readLiveNames())) });
      },
    ),

  search_catalog: (server) =>
    server.registerTool(
      "search_catalog",
      {
        title: "Search the catalog",
        description:
          "Find products in the business's catalog by words (name, spec, category, shade) and/or a category id. Returns, per product, everything create_products can write: id, name, category, size in cm, a chair's seat height, price, count fields, stock, style tags, supplier (money roles), shades with their colour and own price, and whether it has a photo. Archived products are left out. Page with offset.",
        inputSchema: {
          query: z.string().max(200).optional().describe("Words to match, in Hebrew or as written in the catalog. Empty = everything."),
          category: z.string().max(60).optional().describe("A category id from list_categories."),
          limit: z.number().int().min(1).max(SEARCH_MAX).optional().describe(`How many to return (default 25, at most ${SEARCH_MAX}).`),
          offset: z.number().int().min(0).max(100_000).optional().describe("How many matches to skip (paging; default 0)."),
        },
        annotations: READ_ONLY,
      },
      async ({ query, category, limit, offset }) => {
        const c = await caller();
        const found = searchProducts(await readLiveProducts({ category }), query, category);
        const ctx = await summaryContext(c);
        const from = offset ?? 0;
        const page = found.slice(from, from + (limit ?? 25));
        return json({ total: found.length, offset: from, products: page.map((p) => summarize(p, ctx)), ...(from + page.length < found.length ? { nextOffset: from + page.length } : {}) });
      },
    ),

  get_product: (server) =>
    server.registerTool(
      "get_product",
      {
        title: "Read one product",
        description: "One product in full - everything search_catalog returns, plus the addresses of its photo and its shades' photos, and its 3D design when it has one (design3d). Archived products are found too (archived: true).",
        inputSchema: { productId: z.string().uuid().describe("The product's id from search_catalog.") },
        annotations: READ_ONLY,
      },
      async ({ productId }) => {
        const c = await caller();
        const p = await readProduct(productId);
        if (!p) return refused({ error: "אין בקטלוג מוצר עם המזהה הזה - חפשו אותו ב־search_catalog." });
        return json({ product: { ...detail(p, await summaryContext(c)), ...(p.archived ? { archived: true } : {}) }, ...designNote([p], c.scopes) });
      },
    ),

  find_duplicates: (server) =>
    server.registerTool(
      "find_duplicates",
      {
        title: "Find duplicate products",
        description:
          "Groups of live products that look like the same thing: in one category, the same name, or one name inside the other with every size within 5%. Use it before importing a supplier's list and to tidy the catalog - merging is done by the person in Eve (you cannot delete).",
        inputSchema: { category: z.string().max(60).optional().describe("Only this category id.") },
        annotations: READ_ONLY,
      },
      async ({ category }) => {
        const c = await caller();
        const ctx = await summaryContext(c);
        const groups = findDuplicates(await readLiveProducts({ category }), category);
        return json({ groups: groups.slice(0, 50).map((g) => g.map((p) => summarize(p, ctx))), total: groups.length });
      },
    ),

  list_suppliers: (server) =>
    server.registerTool(
      "list_suppliers",
      {
        title: "List suppliers",
        description: "The business's suppliers: id, name, contact, phone, what they supply, how many catalog products name them. A product's `supplier` is written by one of these NAMES. Roles without money access are refused.",
        annotations: READ_ONLY,
      },
      async () => {
        const c = await caller();
        if (!c.seesMoney) return refused({ error: NO_MONEY });
        const list = (await fetchSuppliers()).filter((s) => !s.archived);
        return json({
          suppliers: list.map((s) => ({
            id: s.id,
            name: s.name,
            ...(s.contactName ? { contactName: s.contactName } : {}),
            ...(s.phone ? { phone: s.phone } : {}),
            ...(s.supplies ? { supplies: s.supplies } : {}),
            ...(s.note ? { note: s.note } : {}),
            products: s.productCount ?? 0,
          })),
        });
      },
    ),

  create_supplier: (server) =>
    server.registerTool(
      "create_supplier",
      {
        title: "Add a supplier",
        description: "Add one supplier to the business (list_suppliers first, to avoid a duplicate). Roles without money access are refused.",
        inputSchema: SUPPLIER_FIELDS,
        annotations: WRITES,
      },
      async (given) => {
        const c = await caller();
        if (!c.seesMoney) return refused({ error: NO_MONEY });
        const name = given.name.trim();
        // The same fold as supplierOf, which later resolves a product's `supplier: "<name>"`: a name
        // that passes here can never be one that lookup confuses with another (PR #91 review).
        const taken = supplierNameTaken(name, await suppliersOf(c));
        if (taken) return refused({ error: `כבר יש ספק בשם ״${taken.name}״ - עדכנו אותו ב־update_supplier.` });
        const supplier: Supplier = { id: crypto.randomUUID(), name, ...cleanSupplierText(given) };
        return saveSupplierAs(c, supplier, null);
      },
    ),

  update_supplier: (server) =>
    server.registerTool(
      "update_supplier",
      {
        title: "Edit a supplier",
        description: "Change one supplier (its id from list_suppliers). Only the fields given change; an empty string clears one. Roles without money access are refused.",
        inputSchema: {
          supplierId: z.string().uuid(),
          changes: z.object({
            name: SUPPLIER_FIELDS.name.optional(),
            contactName: SUPPLIER_FIELDS.contactName,
            phone: SUPPLIER_FIELDS.phone,
            supplies: SUPPLIER_FIELDS.supplies,
            note: SUPPLIER_FIELDS.note,
          }),
        },
        annotations: WRITES,
      },
      async ({ supplierId, changes }) => {
        const c = await caller();
        if (!c.seesMoney) return refused({ error: NO_MONEY });
        const existing = await readSupplier(supplierId);
        if (!existing) return refused({ error: "אין ספק עם המזהה הזה - חפשו אותו ב־list_suppliers." });
        if (existing.archived) return refused({ error: `הספק ״${existing.name}״ בארכיון - מחזירים אותו מהארכיון ב־Eve.` });
        const name = changes.name?.trim() || existing.name;
        // A rename may not take another supplier's name: two of one name make a product's
        // `supplier: "<name>"` bind to whichever comes first (PR #91 review).
        const taken = name !== existing.name ? supplierNameTaken(name, await suppliersOf(c), existing.id) : undefined;
        if (taken) return refused({ error: `כבר יש ספק בשם ״${taken.name}״ - בחרו שם אחר.` });
        // The text fields are rebuilt from the merge, so one given as "" is left out — cleared.
        const { contactName: _c, phone: _p, supplies: _s, note: _n, ...rest } = existing;
        const next: Supplier = { ...rest, name, ...cleanSupplierText({ ...existing, ...changes }) };
        const changed = SUPPLIER_KEYS.filter((k) => (existing[k] ?? "") !== (next[k] ?? ""));
        // Nothing to change writes nothing and leaves no audit line, as update_product refuses it.
        if (!changed.length) return refused({ error: "לא נאמר מה לשנות." });
        return saveSupplierAs(c, next, { before: existing, changed });
      },
    ),

  create_products: (server) =>
    server.registerTool(
      "create_products",
      {
        title: "Create catalog products",
        description: `Add 1–${CREATE_MAX} new products to the business's catalog in one call - all of them or none. Sizes in centimetres, prices in ₪. Each product needs a name and a creatable category, plus the sizes its category's measuredBy asks for (and a height unless the category has a default). If any product is refused, nothing is created and the answer lists each refused product by its index with the reason, in Hebrew. Photos and the 3D look cannot be added here: design_product builds the 3D afterwards.`,
        inputSchema: { products: z.array(z.object(PRODUCT_FIELDS)).min(1).max(CREATE_MAX) },
        annotations: WRITES,
      },
      async ({ products: input }) => {
        const w = await writeContext(input.some((p) => p.supplier !== undefined));
        const limit = await spendLimit("create_products", w);
        if ("retryAfter" in limit) return refused({ error: `יותר מדי בקשות יצירה בדקה. נסו שוב בעוד ${limit.retryAfter} שניות.` });
        const built = input.map((p) => newProductFrom(p as ProductInput, w.ctx));
        const refusals = built.flatMap((b, index) => ("error" in b ? [{ index, name: input[index].name, reason: b.error }] : []));
        if (refusals.length) return refused({ created: 0, refused: refusals });
        const list = built.flatMap((b) => ("product" in b ? [b.product] : []));
        return createRows(w, list);
      },
    ),

  create_flower_mix: (server) =>
    server.registerTool(
      "create_flower_mix",
      {
        title: "Create a flower mix",
        description:
          "Add one FLOWER MIX to the business's catalog: the flowers that fill a drawn flower area (draw_flower_area), by stems per m², with one price per m² that the person decides. Ask for the price, never work it out from the stems. Private to the business. Call search_catalog first: an existing mix has flowerMix: true.",
        inputSchema: MIX_FIELDS,
        annotations: WRITES,
      },
      async (input) => {
        const w = await writeContext(false);
        const limit = await spendLimit("create_products", w);
        if ("retryAfter" in limit) return refused({ error: `יותר מדי בקשות יצירה בדקה. נסו שוב בעוד ${limit.retryAfter} שניות.` });
        const built = newMixFrom(input, w.ctx);
        return "error" in built ? refused({ created: 0, error: built.error }) : createRows(w, [built.product]);
      },
    ),

  create_arrangement: (server) =>
    server.registerTool(
      "create_arrangement",
      {
        title: "Create a flower arrangement",
        description:
          "Add one flower arrangement to the business's catalog WITH its flowers: each flower by name and its stems in one arrangement. Eve draws it from them and counts them in the packing list and the florist's order; its stem count is their sum. Ask for the price, never work it out from the stems. Private to the business. Call search_catalog first. The vase it stands in is chosen on the drawing (edit_items) or in Eve. Flowers that fill an area of the floor or ceiling are not an arrangement.",
        inputSchema: ARRANGEMENT_FIELDS,
        annotations: WRITES,
      },
      async (input) => {
        const w = await writeContext(false);
        const limit = await spendLimit("create_products", w);
        if ("retryAfter" in limit) return refused({ error: `יותר מדי בקשות יצירה בדקה. נסו שוב בעוד ${limit.retryAfter} שניות.` });
        const built = newArrangementFrom(input, w.ctx);
        return "error" in built ? refused({ created: 0, error: built.error }) : createRows(w, [built.product]);
      },
    ),

  attach_photo: (server) =>
    server.registerTool(
      "attach_photo",
      {
        title: "Attach a photo to a product",
        description:
          "Set a product's photo (or one shade's) from a PUBLIC https address of the image file itself - a JPEG, PNG, WebP or AVIF on a supplier's site or a CDN, not a page that shows it. Eve downloads it, redraws it without its metadata, and stores its own copy; the old photo is replaced. A picture pasted into this chat has no such address: tell the person to add it in Eve's product drawer. Never make up an address.",
        inputSchema: {
          productId: z.string().uuid().describe("The product's id from search_catalog."),
          imageUrl: z.string().min(9).max(2048).describe("https:// address of the image file."),
          shadeId: z.string().uuid().optional().describe("A shade's id from search_catalog - the photo is that shade's. Omit for the product's own photo."),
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
    ),

  update_product: (server) =>
    server.registerTool(
      "update_product",
      {
        title: "Edit a catalog product",
        description:
          "Change one existing product (find its id with search_catalog). Only the fields given change; null clears a value. Shades are matched by name - a listed one is added or changed, an unlisted one stays. A built-in product keeps its category; a product drawn in Eve's shape editor keeps its sizes; composite and archived products are edited in Eve. A refusal comes back in Hebrew.",
        inputSchema: { productId: z.string().uuid().describe("The product's id from search_catalog."), changes: z.object(CHANGE_FIELDS) },
        annotations: WRITES,
      },
      async ({ productId, changes: given }) => {
        const changes = meaningfulChanges(given as ProductChanges);
        const w = await writeContext(changes.supplier !== undefined && changes.supplier !== null);
        const keys = changedKeys(changes);
        if (!keys.length) return refused({ error: "לא נאמר מה לשנות." });
        // One row, of the acting person's business only (readProduct scopes it by currentActor()).
        const existing = await readProduct(productId);
        if (!existing) return refused({ error: "אין בקטלוג מוצר עם המזהה הזה - חפשו אותו ב־search_catalog." });
        const built = changedProduct(existing, changes, w.ctx);
        if ("error" in built) return refused({ error: built.error });
        let note: string | undefined;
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
          // A photo the row named that was deleted meanwhile was left out (EVE-198): the app is told.
          note = written.note;
        } catch (error) {
          console.error("[mcp] update_product failed", error);
          return refused({ error: FAILED });
        }
        return json({ updated: summarize(built.product, await summaryContext(w)), changed: keys, ...(note ? { note } : {}), ...designNote([built.product], w.scopes) });
      },
    ),
} satisfies Record<string, Register>;

/** The optional text fields, trimmed; an empty one is left out (cleared). */
function cleanSupplierText(s: { contactName?: string; phone?: string; supplies?: string; note?: string }): Partial<Supplier> {
  const out: Partial<Supplier> = {};
  for (const k of ["contactName", "phone", "supplies", "note"] as const) {
    const v = s[k]?.trim();
    if (v) out[k] = v;
  }
  return out;
}

const SUPPLIER_KEYS = ["name", "contactName", "phone", "supplies", "note"] as const;
/** The fields an injected page would most want to steer (whom the studio calls): their before/after
 *  goes on the audit row, as a price change does on update_product's (PR #91 review). */
const CONTACT_KEYS = ["name", "contactName", "phone"] as const;

/** Write a supplier and its audit row. `edit` is null for a new supplier; for an edit, the row as it
 *  was and which fields changed. */
async function saveSupplierAs(c: Caller, supplier: Supplier, edit: { before: Supplier; changed: string[] } | null) {
  const contact = edit
    ? CONTACT_KEYS.filter((k) => edit.changed.includes(k)).map((k) => [k, { before: edit.before[k] ?? null, after: supplier[k] ?? null }] as const)
    : [];
  try {
    await writeSupplier(supplier, async (tx) => {
      const app = await appNameOf(tx, c.clientId);
      await recordAudit(tx, {
        organizationId: c.organizationId,
        actorUserId: c.userId,
        action: "ai.supplier_saved",
        target: { kind: "supplier", id: supplier.id },
        summary: edit ? `דרך ${app}: עריכת הספק ״${auditText(supplier.name)}״` : `דרך ${app}: ספק חדש - ״${auditText(supplier.name)}״`,
        people: await peopleOf(tx, [c.userId]),
        details: {
          clientId: c.clientId,
          app,
          supplierId: supplier.id,
          ...(edit ? { changed: edit.changed } : {}),
          ...(contact.length ? { contact: Object.fromEntries(contact) } : {}),
        },
      });
    });
  } catch (error) {
    console.error("[mcp] supplier write failed", error);
    return refused({ error: FAILED });
  }
  return json({ [edit ? "updated" : "created"]: { id: supplier.id, name: supplier.name }, ...(edit ? { changed: edit.changed } : {}) });
}

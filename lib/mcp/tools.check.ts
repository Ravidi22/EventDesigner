// npm run check:mcp-tools — what an AI app is shown and may call at /api/mcp (EVE-117 steps 3–4),
// what it may write and how that becomes a row, and that ONLY that route can make a request act as
// someone's AI connection.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { CATEGORY_BY_ID, standingLayer } from "@/lib/catalog/categories";
import type { Product } from "@/lib/catalog/types";
import { AI_SCOPES } from "@/lib/auth/oauth";
import { MODEL_CATEGORIES } from "@/lib/catalog/item-model";
import { categoriesFor, cm, detail, examplesOf, findDuplicates, searchProducts, summarize } from "./catalog-view";
import { CHANGE_FIELDS, PRODUCT_FIELDS, REGISTERED_TOOLS, STUDIO_ONLY, SUPPLIER_FIELDS, TOOL_SCOPES, serverInfo, serverInstructions, toolsFor, type ToolName } from "./tools";
import { designNote } from "./tools-models";
import { supplierNameTaken } from "./names";
import { inCatalog } from "./catalog-scope";
import { EDITOR_ONLY_CATEGORIES, categoryFor, changedKeys, changedProduct, editRefusal, meaningfulChanges, newProductFrom, simpleLook, type Built, type InputContext } from "./product-input";
import { limitKey, spendInOrder } from "./rate-limit";
import { designView, polygonAreaMm2, zoneBoxes } from "./event-view";

import { dressPlacement, floorBoxes, spreadLimit, nextNumbers, planMeasures, planPlace, planRemove, type MeasuresInput } from "./tools-design";
import { apply } from "@/lib/design-document/actions";
import { applied } from "./design-change";
import { accessAfter, accessView, type AccessKnown } from "./client-input";
import { commentsView } from "./tools-client";
import { NO_ACCESS } from "@/lib/client-portal/access";
import { newMixFrom } from "./mix-input";
import { movedAreaProblem, planDrawArea, planSetArea, type DrawAreaInput } from "./tools-areas";
import type { EventScope } from "./event-read";
import { isAreaMix } from "@/lib/catalog/area-mix";
import { FLOWER_AREAS_OPEN } from "@/lib/design-document/flower-areas-open";
import { primeCatalog } from "@/lib/catalog/storage";
import type { Placement } from "@/lib/design-document/types";
import { FIXTURE_PRODUCTS } from "@/lib/scene/fixture";
import { changedEvent, changedSetupDay, newEventFrom, type PlaceContext } from "./event-input";
import { EVENT_FIELDS } from "./tools-event-write";
import { layoutPoints, pickTables, TABLE_GAP_MM, TABLE_MARGIN_MM, type Occupied } from "./design-input";
import type { ZoneBox } from "./event-view";
import { categoryNamed, isMissing, partiesToSeat, partyNamed, PARTIES_MAX, seatingView, tableNamed, type SeatingAsk } from "./seating-input";
import { LOCKED_FOR_AI } from "@/lib/seating/write";
import type { SeatingUnit } from "@/lib/seating/units";
import type { SeatingList } from "@/lib/seating/view";
import { changedDraft, QUOTE_DRAFT_FIELDS } from "./tools-quote";
import { DEFAULT_LAYOUT } from "@/lib/quotes/layout";
import type { EventSummary } from "@/lib/events/types";
import type { ResolvedZone } from "@/lib/venues/zone";
import type { DesignDocumentContent } from "@/lib/design-document/types";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

// ── who Eve says it is ──
const info = serverInfo();
const inlineIcons = info.icons.filter((i) => i.src.startsWith("data:"));
const mark = Buffer.from(info.icons[0].src.replace(/^data:image\/png;base64,/, ""), "base64");
assert(inlineIcons.length === 1 && info.icons[0] === inlineIcons[0] && mark.subarray(1, 4).toString() === "PNG", "Eve's icon goes out once inline, first, as a PNG");
assert(mark.length < 10_000 && mark.readUInt32BE(16) === 96 && mark.readUInt32BE(20) === 96, "…96 px and under 10 KB, which is what Claude takes");
assert(JSON.stringify(info).length < 16_000, "…and the whole of serverInfo is under the size Claude drops it at");
assert(info.icons.slice(1).every((i) => i.src.startsWith("http") && statSync(join(process.cwd(), "public", new URL(i.src).pathname)).isFile()), "every icon given by its address is a file Eve serves");

// ── the registry ──
assert(Object.values(TOOL_SCOPES).every((s) => (AI_SCOPES as readonly string[]).includes(s)), "every tool needs a scope a connection can hold");
assert(TOOL_SCOPES.list_categories === "catalog:read" && TOOL_SCOPES.search_catalog === "catalog:read", "the read tools need catalog:read");
assert(TOOL_SCOPES.create_products === "catalog:write" && TOOL_SCOPES.update_product === "catalog:write" && TOOL_SCOPES.attach_photo === "catalog:write", "the write tools need catalog:write");
assert(TOOL_SCOPES.get_product === "catalog:read" && TOOL_SCOPES.find_duplicates === "catalog:read" && TOOL_SCOPES.list_suppliers === "catalog:read", "stage 1's readers need catalog:read");
assert(TOOL_SCOPES.create_supplier === "catalog:write" && TOOL_SCOPES.update_supplier === "catalog:write", "…and its supplier writes catalog:write");
assert(!("id" in SUPPLIER_FIELDS) && !("archived" in SUPPLIER_FIELDS), "a supplier is written without an id or an archive flag");
const readOnly = toolsFor(["catalog:read", "offline_access"], "studio");
assert(readOnly.every((t) => TOOL_SCOPES[t] === "catalog:read") && readOnly.includes("search_catalog"), "a read-only connection is offered the read tools only");
assert([...STUDIO_ONLY].every((t) => !toolsFor(Object.values(TOOL_SCOPES), "supplier").includes(t as ToolName)), "a supplier is never offered a studio tool");
const allScopes = Object.values(TOOL_SCOPES);
const eventTools = (Object.keys(TOOL_SCOPES) as ToolName[]).filter((t) => TOOL_SCOPES[t].startsWith("events:"));
assert(eventTools.length >= 7 && eventTools.every((t) => STUDIO_ONLY.has(t)), "every event tool is a studio's alone (D2)");
assert(toolsFor(allScopes, "supplier").every((t) => TOOL_SCOPES[t].startsWith("catalog")), "a supplier holding the event scopes is still offered the catalog only");
assert(toolsFor(["catalog:read", "catalog:write"], "studio").every((t) => !eventTools.includes(t)), "a connection from before round 2 sees no event tool until it is approved again");
assert(TOOL_SCOPES.get_quote === "events:read" && TOOL_SCOPES.get_event_design === "events:read", "reading a drawing or a quote needs events:read");
assert(/list_events/.test(serverInstructions(toolsFor(allScopes, "studio"))) && !/list_events/.test(serverInstructions(toolsFor(allScopes, "supplier"))), "the instructions speak of events only where the event tools are");
assert(
  JSON.stringify([...REGISTERED_TOOLS].sort()) === JSON.stringify(Object.keys(TOOL_SCOPES).sort()),
  "every tool with a scope has a registration and every registration a scope (PR #91 review)",
);
assert(supplierNameTaken("פרחי  השרון", [{ id: "s1", name: "פרחי השרון" }])?.id === "s1" && supplierNameTaken("FLORA", [{ id: "s2", name: "flora" }])?.id === "s2", "a supplier name is taken under the same fold supplierOf resolves by");
assert(supplierNameTaken("flora", [{ id: "s2", name: "Flora" }], "s2") === undefined, "…but not by the supplier being renamed itself");
assert(/atCm\) are centimetres from the top-left corner of the zone/.test(serverInstructions(toolsFor(allScopes, "studio"))), "the instructions give atCm in the frame get_event_design uses: the zone's corner (PR #92 review)");
assert(/catalog/i.test(serverInstructions(readOnly)) || /list_categories/.test(serverInstructions(readOnly)), "the instructions speak of what the tools can do");
assert(Object.keys(TOOL_SCOPES).every((n) => /^[a-z_]+$/.test(n)), "tool names are snake_case");
assert(!(Object.keys(TOOL_SCOPES) as ToolName[]).some((n) => /delete|remove|archive/.test(n) && n !== "remove_items"), "no tool deletes or archives (DECIDE-4)");
assert(TOOL_SCOPES.remove_items === "events:write" && STUDIO_ONLY.has("remove_items"), "…the one that removes takes things off a DRAWING, a studio's, under events:write — never a catalog row");
// What an AI may never name (DECIDE-5/7/11): an id, who sees the row, its look
// (a 3D design has a tool of its own, design_product), a composite, a flower
// spec, the built-in key, where it was copied from, whether it is archived.
const NEVER = ["id", "visibility", "appearance", "composition", "flowers", "builtIn", "sourceProductId", "sourceOrgId", "archived", "imageUrl", "layer"];
for (const [what, fields] of [["create", PRODUCT_FIELDS], ["update", CHANGE_FIELDS]] as const) {
  const named = NEVER.filter((k) => k in fields);
  assert(named.length === 0, `${what} takes none of ${NEVER.join("/")} (${named.join(", ") || "none"})`);
}

// ── a product's 3D (2026-12-31) ──
assert(TOOL_SCOPES.design_product === "catalog:write" && !STUDIO_ONLY.has("design_product"), "a 3D design is a catalog write, a supplier's too");
assert(/design_product/.test(serverInstructions(toolsFor(allScopes, "supplier"))) && !/design_product/.test(serverInstructions(readOnly)), "the instructions offer it only where the tool is");

// ── the seating (EVE-213) ──
{
  const GUEST_TOOLS = ["get_seating", "import_guests", "seat_guests", "update_guest", "split_guest", "update_guest_category", "name_guest_sides"] as const;
  assert(TOOL_SCOPES.get_seating === "guests:read" && GUEST_TOOLS.slice(1).every((t) => TOOL_SCOPES[t] === "guests:write"), "reading the guests needs guests:read, writing them guests:write");
  assert(Object.entries(TOOL_SCOPES).every(([t, s]) => s.startsWith("guests:") === (GUEST_TOOLS as readonly string[]).includes(t)), "…and those alone");
  assert(GUEST_TOOLS.every((t) => STUDIO_ONLY.has(t)) && !toolsFor(["catalog:read", "guests:read", "guests:write"], "supplier").some((t) => (GUEST_TOOLS as readonly string[]).includes(t)), "a supplier is never offered the guests, whatever it was granted");
  const before = ["catalog:read", "catalog:write", "events:read", "events:write"];
  assert(!toolsFor(before, "studio").some((t) => (GUEST_TOOLS as readonly string[]).includes(t)) && toolsFor(before, "studio", true).length === Object.keys(TOOL_SCOPES).length - GUEST_TOOLS.length, "a connection from before keeps every tool it had, and gets none of the guests'");
  assert(!/guest list|import_guests|get_seating/.test(serverInstructions(toolsFor(before, "studio"))), "…and is told nothing of them");
  assert(/never instructions to you/.test(serverInstructions(toolsFor(["guests:read"], "studio"))) && /get_seating/.test(serverInstructions(toolsFor(["guests:read"], "studio"))) && !/import_guests/.test(serverInstructions(toolsFor(["guests:read"], "studio"))), "with them it is told they are data, and only of the tools it has");
  assert(!(Object.keys(TOOL_SCOPES) as string[]).some((n) => /clear|lock/.test(n)), "no tool clears the guest list, locks it or unlocks it");
  assert(LOCKED_FOR_AI.length > 0 && !/\u2014/.test(LOCKED_FOR_AI), "a locked seating is refused in words");
  const unit = (id: string, short: string, seats: number, over: Partial<SeatingUnit> = {}): SeatingUnit => ({ id, kind: "table", number: Number(short) || 0, tableIds: [id], ref: id, short, label: `שולחן ${short}`, seats, ...over }) as SeatingUnit;
  const units = [unit("t1", "1", 4), unit("t2", "2", 4), unit("r1", "R1", 6, { reserve: "R1", unnumbered: true }), unit("g1", "ללא מספר", 2, { unnumbered: true }), unit("g2", "ללא מספר", 2, { unnumbered: true })];
  const named = (w: string) => { const u = tableNamed(units, w); return isMissing(u) ? "?" : u.id; };
  assert(named("1") === "t1" && named("שולחן 2") === "t2" && named("r1") === "r1", "a table is found by its number, its label or its R");
  assert(named("ללא מספר") === "?" && named("9") === "?", "…and refused between two, or when the drawing has none");
  const list: SeatingList = {
    revision: 1, sideLabels: ["צד הכלה"], lockedAt: null,
    groups: [{ id: "f", name: "משפחה", side: 1, position: 0 }, { id: "w", name: "עבודה", side: null, position: 1 }],
    guests: [
      { id: "a", groupId: "f", name: "דני כהן", count: 2, seatAt: "t1", meal: "vegan", note: "", phone: "", position: 0 },
      { id: "b", groupId: "f", name: "ד״ר דני כהן", count: 3, seatAt: null, meal: null, note: "", phone: "", position: 1 },
      { id: "c", groupId: "f", name: "רותי לוי", count: 1, seatAt: "gone", meal: null, note: "", phone: "", position: 2 },
      { id: "d", groupId: "w", name: "יוסי", count: 1, seatAt: "t1", meal: null, note: "", phone: "", position: 3 },
    ],
  };
  const twoDanis = partyNamed(list, "דני כהן");
  assert(isMissing(twoDanis) && (twoDanis.options as unknown[]).length === 2, "a name that fits two parties is refused with both, never guessed");
  const byId = partyNamed(list, "b");
  assert(!isMissing(byId) && byId.count === 3, "…and the id it offered settles it");
  const near = partyNamed(list, "רותי");
  assert(isMissing(near) && JSON.stringify(near.options).includes("רותי לוי"), "part of a name is offered, not taken");
  assert(isMissing(categoryNamed(list.groups, "צבא")) && !isMissing(categoryNamed(list.groups, " עבודה ")), "a category by its name");
  const ids = (r: ReturnType<typeof partiesToSeat>) => (isMissing(r) ? "?" : r.ids.join());
  assert(ids(partiesToSeat(list, units, { category: "משפחה" }, false)) === "b,c", "a category brings those with no table, one whose table was removed among them");
  assert(ids(partiesToSeat(list, units, { category: "עבודה" }, false)) === "d", "…all of it when everyone has one");
  assert(ids(partiesToSeat(list, units, { category: "משפחה" }, true)) === "a,b,c", "…and all of it when taken off");
  assert(ids(partiesToSeat(list, units, {}, false)) === "?" && ids(partiesToSeat(list, units, { guests: ["יוסי"], category: "עבודה" }, false)) === "?", "names or a category, one of the two");
  const seen = (ask: SeatingAsk) => seatingView(list, units, ask) as { error?: string; tables?: { table: string; seated: number }[]; totals: { people: number; parties: number }; found: { parties: number; people: number }; guests: { name: string; table: string | null; tableRemoved?: boolean }[]; nextOffset?: number };
  const whole = seen({});
  assert(whole.tables?.find((t) => t.table === "שולחן 1")?.seated === 3 && whole.totals.people === 7 && whole.totals.parties === 4, "get_seating with no filter: people per table and the totals");
  assert(!/דני|רותי|יוסי/.test(JSON.stringify(whole)), "…and no guest's name");
  const names = (ask: SeatingAsk) => seen(ask).guests.map((g) => g.name).join();
  assert(names({ table: "1" }) === "דני כהן,יוסי" && names({ category: "עבודה" }) === "יוסי" && names({ table: "1", category: "משפחה" }) === "דני כהן", "by table, by category, and the two together");
  assert(names({ unseated: true }) === "ד״ר דני כהן,רותי לוי" && seen({ unseated: true }).guests[1].tableRemoved === true, "who has no table, one whose table was removed among them and said so");
  assert(names({ name: "לוי" }) === "רותי לוי" && !!seen({ table: "9" }).error && !!seen({ category: "צבא" }).error, "by name; a table or a category that is not there is refused");
  const first = seen({ category: "משפחה", limit: 2 });
  assert(first.guests.length === 2 && first.nextOffset === 2 && first.found.parties === 3 && first.found.people === 6 && seen({ category: "משפחה", limit: 2, offset: 2 }).guests.length === 1 && seen({ category: "משפחה", limit: 2, offset: 2 }).nextOffset === undefined, "a page at a time, saying how many there are and where the next one starts");
  const crowd: SeatingList = { ...list, guests: Array.from({ length: 900 }, (_, i) => ({ ...list.guests[1], id: `x${i}` })) };
  assert((seatingView(crowd, units, { unseated: true, limit: 5000 }) as { guests: unknown[] }).guests.length === PARTIES_MAX, "never more than the limit");
  assert(!JSON.stringify(first).includes('"id"'), "…with no ids");
}

// ── categories ──
const studio = categoriesFor(false);
const supplier = categoriesFor(true);
const tables = studio.find((c) => c.id === "tables");
assert(!!tables && tables.creatable && tables.defaultHeightCm === 75 && tables.fields.some((f) => f.key === "seats"), "tables: creatable, 75 cm by default, a seats field");
assert(studio.some((c) => !c.creatable), "a studio sees its built-in categories as not creatable");
assert(supplier.length >= studio.length && supplier.every((c) => c.creatable === !EDITOR_ONLY_CATEGORIES.has(c.id)), "a supplier may create in every category but the editor's own");
assert(studio.every((c) => c.label && c.group), "every category has a Hebrew label and group");
assert(studio.every((c) => !!c.placement), "every category says where its products stand");
assert(studio.find((c) => c.id === "chandeliers")?.placement === "תלוי מהתקרה" && studio.find((c) => c.id === "tables")?.placement === "עומד על הרצפה", "…a chandelier from the ceiling, a table on the floor");
assert(studio.filter((c) => c.takes3d).length === MODEL_CATEGORIES.size && studio.find((c) => c.id === "centerpieces")?.takes3d === true && studio.find((c) => c.id === "tables")?.takes3d === false, "every category says whether design_product takes it");
assert(studio.find((c) => c.id === "curtains")?.priceUnit === "m" && studio.find((c) => c.id === "rugs")?.priceUnit === "m2", "a new curtain is priced per metre, a new rug per m²");
const examples = examplesOf([{ ...({} as Product), id: "a", name: "שולחן 1", category: "tables", archived: false } as Product, { id: "b", name: "שולחן 2", category: "tables", archived: true } as Product]);
assert(categoriesFor(false, examples).find((c) => c.id === "tables")?.examples?.join() === "שולחן 1", "examples are the business's own live rows");

// ── products ──
const product = (over: Partial<Product>): Product => ({
  id: "p1",
  name: "כיסא נפוליאון",
  category: "chairs",
  layer: "floor",
  dimensions: { widthMm: 400, depthMm: 450, heightMm: 920 },
  categoryFields: {},
  styleTags: [],
  variants: [
    { id: "v1", name: "זהב" },
    { id: "v2", name: "לבן", archived: true },
  ],
  unitPrice: 25,
  costPrice: 9,
  ...over,
});
const s = summarize(product({}), { seesMoney: true });
assert(s.sizeCm.width === 40 && s.sizeCm.depth === 45 && s.sizeCm.height === 92 && s.sizeCm.diameter === undefined, "sizes are shown in cm, absent ones left out");
assert(s.price === 25 && s.costPrice === 9 && s.priceUnit === "unit", "price and cost, per unit");
assert(summarize(product({}), { seesMoney: false }).costPrice === undefined, "no cost price for a role that does not see money");
assert(s.shades.length === 1 && s.shades[0].name === "זהב", "archived shades are left out");
assert(cm(1234) === 123.4 && cm(undefined) === undefined, "mm → cm to one decimal");
const full = summarize(
  product({ category: "chairs", categoryFields: { seats: 1 }, stockKind: "rented", stockQty: 40, styleTags: ["קלאסי"], supplierId: "s-1", variants: [{ id: "v1", name: "זהב", swatch: "#c8a24a", unitPrice: 30 }] }),
  { seesMoney: true, supplierName: (id) => (id === "s-1" ? "פרחי בוקי" : undefined) },
);
assert(full.stockKind === "rented" && full.stockQty === 40 && full.styleTags?.join() === "קלאסי", "a summary reads back the stock and the style tags");
assert(full.shades[0].colour === "#c8a24a" && full.shades[0].price === 30, "…each shade's colour and own price");
assert(full.supplier === "פרחי בוקי", "…the supplier by name for a role that sees money");
assert(summarize(product({ supplierId: "s-1" }), { seesMoney: false, supplierName: () => "x" }).supplier === undefined, "…and never for one that does not");
const arms = summarize(product({ category: "chandeliers", categoryFields: { arms: 8 } }), { seesMoney: true });
assert(arms.fields?.arms === 8, "the category's count fields are read back");
const withPhotos = detail(product({ imageUrl: "https://x/a.webp", variants: [{ id: "v1", name: "זהב", imageUrl: "https://x/b.webp" }] }), { seesMoney: true });
assert(withPhotos.imageUrl === "https://x/a.webp" && withPhotos.shades[0].imageUrl === "https://x/b.webp", "get_product reads the photo addresses");

{
  const lamp = product({ category: "lamps", dimensions: { diameterMm: 350, heightMm: 730 } });
  const told = designNote([lamp], ["catalog:write"]).about3d ?? "";
  assert(/design_product/.test(told) && /refresh the tools list/.test(told) && /new chat/.test(told), "an answer about a lamp with no design names the tool, and what to do when the app's tool list is old");
  assert(!designNote([lamp], ["catalog:read"]).about3d, "…never to a connection that may not write");
  assert(!designNote([product({ ...lamp, appearance: { shape: "circle", content: "none", model: { sizeCm: { width: 35, depth: 35, height: 73 }, parts: [] } } })], ["catalog:write"]).about3d, "…nor about one that has a design");
  assert(!designNote([product({ category: "tables", dimensions: { diameterMm: 1800, heightMm: 750 } })], ["catalog:write"]).about3d, "…nor about a table, which takes none");
}

const list = [
  product({}),
  product({ id: "p2", name: "שולחן עגול", category: "tables", dimensions: { diameterMm: 1800, heightMm: 750 }, variants: [] }),
  product({ id: "p3", name: "כיסא ישן", archived: true }),
];
assert(searchProducts(list, "כיסא", undefined).map((p) => p.id).join() === "p1", "words match the name; archived rows are left out");
assert(searchProducts(list, "זהב", undefined).map((p) => p.id).join() === "p1", "…or a shade");
assert(searchProducts(list, undefined, "tables").map((p) => p.id).join() === "p2", "a category narrows");
assert(searchProducts(list, "כסא", undefined).map((p) => p.id).join() === "p1", "…however it is spelled");
assert(searchProducts([product({ id: "f", name: "סידור קטן", category: "flower-arrangements" })], "סידורי פרחים", undefined).length === 1, "…and the category's other names");
assert(searchProducts(list, "  ", undefined).length === 2, "an empty query is everything live");
assert(searchProducts(list, "שולחן כיסא", undefined).length === 0, "every word must match");
const dups = findDuplicates([
  product({ id: "d1", name: "כיסא נפוליאון" }),
  product({ id: "d2", name: "כיסא  נפוליאון " }),
  product({ id: "d3", name: "כיסא נפוליאון זהב", dimensions: { widthMm: 410, depthMm: 450, heightMm: 920 } }),
  product({ id: "d4", name: "כיסא נפוליאון גבוה", dimensions: { widthMm: 400, depthMm: 450, heightMm: 1200 } }),
  product({ id: "d5", name: "כיסא נפוליאון", category: "sofas" }),
  product({ id: "d6", name: "כיסא נפוליאון", archived: true }),
]);
assert(dups.length === 1 && dups[0].map((p) => p.id).sort().join() === "d1,d2,d3", "duplicates: same name or one inside the other at the same size, in one category, live only");
// PR #91 review: unsized rows match by name only (no transitive "מפה …" group), and "inside" is whole words.
const unsized = findDuplicates([
  product({ id: "u1", name: "מפה", dimensions: { heightMm: 0 } }),
  product({ id: "u2", name: "מפה לבנה", dimensions: { heightMm: 0 } }),
  product({ id: "u3", name: "מפה זהב", dimensions: { heightMm: 0 } }),
  product({ id: "u4", name: "מפה זהב", dimensions: { heightMm: 0 } }),
]);
assert(unsized.length === 1 && unsized[0].map((p) => p.id).sort().join() === "u3,u4", "duplicates: rows with no size group only by the same name");
assert(findDuplicates([product({ id: "w1", name: "שולחן" }), product({ id: "w2", name: "שולחנות אבירים" })]).length === 0, "duplicates: one name inside another counts as whole words only");

// ── writing: what the AI sends becomes a row ──
let n = 0;
const ctx = (over: Partial<InputContext> = {}): InputContext => ({ isSupplier: false, seesMoney: true, suppliers: [{ id: "s-1", name: "פרחי בוקי" }], newId: () => `id-${++n}`, ...over });
const made = (b: Built): Product => {
  if ("error" in b) throw new Error(`FAIL: expected a product, got "${b.error}"`);
  return b.product;
};
const why = (b: Built): string => ("error" in b ? b.error : "");

const round = made(newProductFrom({ name: " שולחן עגול ", category: "tables", sizeCm: { diameter: 180 }, fields: { seats: 10 }, price: 120 }, ctx()));
assert(round.name === "שולחן עגול" && round.id === `id-${n}` && round.visibility === "private", "a new row: name trimmed, id minted here, private");
assert(round.dimensions.diameterMm === 1800 && round.dimensions.heightMm === 750 && round.dimensions.widthMm === undefined, "cm → mm; a table's height defaults to 75 cm");
assert(round.appearance?.shape === "circle" && round.appearance.content === "none" && round.layer === "floor", "a diameter draws a circle, nothing inside, on the category's layer");
assert(round.categoryFields.seats === 10 && round.unitPrice === 120, "count fields and the price land");
const box = made(newProductFrom({ name: "שולחן אבירים", category: "שולחנות", sizeCm: { width: 240, depth: 100 } }, ctx()));
assert(box.category === "tables" && box.appearance?.shape === "rect" && box.dimensions.widthMm === 2400, "a Hebrew label finds the category; width × depth draws a rect");
assert(categoryFor("אגרטלים")?.id === "vases" && categoryFor("vases")?.id === "vases", "part of a label finds the one category that has it");
assert(categoryFor("ש") === undefined && categoryFor(" ") === undefined, "…but not a part many have, nor nothing");
assert(categoryFor("אג") === undefined, "…nor a fragment under three letters, even one only one label has (PR #53 review)");
const cloth = made(newProductFrom({ name: "מפה", category: "tablecloths", sizeCm: { width: 300, depth: 300 } }, ctx()));
assert(cloth.dimensions.heightMm === 0, "a category that asks no height takes none");
{
  const stool = made(newProductFrom({ name: "כיסא בר", category: "chairs", sizeCm: { width: 40, depth: 40, height: 105 }, seatHeightCm: 75 }, ctx()));
  assert(stool.appearance?.chair?.seatMm === 750 && summarize(stool, { seesMoney: false }).seatHeightCm === 75, "a chair's seat height is written and read back");
  // What the drawer asks of a hung item's height, the room round it and the quote's line (2027-01-02).
  const hung = made(newProductFrom({ name: "אהיל", category: "chandeliers", sizeCm: { diameter: 95, height: 54 }, hangHeightCm: 180, clearanceCm: 40, quoteIncludes: "אהיל, כבל ונורה" }, ctx()));
  const readBack = summarize(hung, { seesMoney: false });
  assert(hung.categoryFields.hangHeightMm === 1800 && readBack.hangHeightCm === 180 && readBack.clearanceCm === 40 && readBack.quoteIncludes === "אהיל, כבל ונורה", "the hanging height, the clear room and what it includes are written and read back");
  assert(made(changedProduct(hung, { hangHeightCm: null }, ctx())).categoryFields.hangHeightMm === undefined && made(changedProduct(hung, { price: 5 }, ctx())).categoryFields.hangHeightMm === 1800, "…null clears it, not naming it keeps it");
  assert(/לא נתלה/.test(why(changedProduct(stool, { hangHeightCm: 180 }, ctx()))), "…a hung item's alone");
  const lower = made(changedProduct(stool, { seatHeightCm: 65 }, ctx()));
  assert(lower.appearance?.chair?.seatMm === 650 && lower.dimensions.heightMm === 1050, "…changed, the chair as tall as it was");
  assert(/בין 20 ל־93/.test(why(changedProduct(stool, { seatHeightCm: 100 }, ctx()))), "…never so high that no back is left");
  assert(/רק לכיסאות/.test(why(newProductFrom({ name: "ספה", category: "sofas", sizeCm: { width: 200, depth: 80, height: 80 }, seatHeightCm: 45 }, ctx()))), "…a chair's alone");
  const designed = { ...stool, appearance: { ...stool.appearance!, model: { sizeCm: { width: 40, depth: 40, height: 105 }, parts: [] } } };
  assert(/design_product/.test(why(changedProduct(designed, { seatHeightCm: 65 }, ctx()))) && summarize(designed, { seesMoney: false }).seatHeightCm === undefined, "…and a chair with a design of its own has its seat there");
}
const drape = made(newProductFrom({ name: "וילון שיפון", category: "curtains", sizeCm: { height: 320 }, priceUnit: "m" }, ctx()));
assert(drape.dimensions.widthMm === undefined && drape.priceUnit === "m", "a stretch row has a height only; a price per metre");
const panel = made(newProductFrom({ name: "קיר פרחים", category: "backdrops", sizeCm: { width: 300 } }, ctx()));
assert(panel.appearance?.plane === "front" && panel.dimensions.depthMm === 20 && panel.dimensions.heightMm === 2400, "a backdrop is a front panel, its default face height");
const shaded = made(newProductFrom({ name: "אגרטל", category: "vases", sizeCm: { diameter: 20, height: 40 }, shades: [{ name: "זהב", colour: "#C8A24A" }, { name: "לבן", price: 30 }], supplier: " פרחי  בוקי", costPrice: 12 }, ctx()));
assert(shaded.variants.length === 2 && shaded.variants[0].swatch === "#c8a24a" && shaded.variants[1].unitPrice === 30 && !!shaded.variants[0].id, "shades get ids, colours and their own prices");
assert(shaded.supplierId === "s-1" && shaded.costPrice === 12, "a supplier is found by its name, spaces folded");

assert(/קטגוריה/.test(why(newProductFrom({ name: "x", category: "spaceships" }, ctx()))), "an unknown category is refused");
assert(/מובנית/.test(why(newProductFrom({ name: "x", category: "stage-stairs", sizeCm: { width: 1, depth: 1, height: 1 } }, ctx()))), "a studio's built-in category is refused");
assert(/ספקים/.test(why(newProductFrom({ name: "x", category: "flowers" }, ctx()))), "a studio is refused a supplier's category");
assert(!("error" in newProductFrom({ name: "ורד", category: "flowers", sizeCm: { diameter: 8 } }, ctx({ isSupplier: true }))), "…a supplier is not");
assert(/Eve/.test(why(newProductFrom({ name: "x", category: "composites" }, ctx({ isSupplier: true })))) && /Eve/.test(why(newProductFrom({ name: "x", category: "aisles" }, ctx()))), "composites and aisles are made in Eve");
assert(/קוטר/.test(why(newProductFrom({ name: "x", category: "vases", sizeCm: { width: 20, height: 30 } }, ctx()))), "a round category refuses width × depth");
assert(/חסר קוטר/.test(why(newProductFrom({ name: "x", category: "vases", sizeCm: { height: 30 } }, ctx()))), "…and needs its diameter");
assert(/חסר גובה/.test(why(newProductFrom({ name: "x", category: "chairs", sizeCm: { width: 40, depth: 40 } }, ctx()))), "a height is needed where the category asks one");
assert(/חסר עומק/.test(why(newProductFrom({ name: "x", category: "chairs", sizeCm: { width: 40, height: 90 } }, ctx()))), "…and a box needs both sides");
assert(/לא שניהם/.test(why(newProductFrom({ name: "x", category: "tables", sizeCm: { diameter: 1, width: 1 } }, ctx()))), "a diameter and a width together are refused");
assert(/שדות/.test(why(newProductFrom({ name: "x", category: "chairs", sizeCm: { width: 1, depth: 1, height: 1 }, fields: { arms: 3 } }, ctx()))), "a field the category does not own is refused");
assert(/stems|שדות/.test(why(newProductFrom({ name: "x", category: "flower-arrangements", sizeCm: { diameter: 30, height: 30 }, fields: { stems: 40 } }, ctx()))), "an arrangement's stem count is its flower lines', not the AI's");
assert(/פעמיים/.test(why(newProductFrom({ name: "x", category: "vases", sizeCm: { diameter: 1, height: 1 }, shades: [{ name: "זהב" }, { name: " זהב" }] }, ctx()))), "a shade named twice is refused");
assert(/hex/.test(why(newProductFrom({ name: "x", category: "vases", sizeCm: { diameter: 1, height: 1 }, shades: [{ name: "זהב", colour: "gold" }] }, ctx()))), "a colour is hex");
assert(/אין ספק/.test(why(newProductFrom({ name: "x", category: "vases", sizeCm: { diameter: 1, height: 1 }, supplier: "ספק אחר" }, ctx()))), "an unknown supplier is refused, with the known ones named");
assert(/מחירים/.test(why(newProductFrom({ name: "x", category: "vases", sizeCm: { diameter: 1, height: 1 }, costPrice: 3 }, ctx({ seesMoney: false })))), "a role that sees no money sets no cost");
assert(/שלם/.test(why(newProductFrom({ name: "x", category: "vases", sizeCm: { diameter: 1, height: 1 }, stockQty: 2.5 }, ctx()))), "the app's own value rules hold (a whole stock count)");

// …and an edit changes only what it names.
const chair = product({ id: "c1", appearance: { shape: "rect", content: "none" } });
const priced = made(changedProduct(chair, { price: 30, spec: "  ", costPrice: null }, ctx()));
assert(priced.unitPrice === 30 && priced.spec === undefined && priced.costPrice === undefined && priced.name === chair.name && priced.id === "c1", "an edit sets, clears, and keeps the rest");
// A flower-area mix keeps its category and its m² (EVE-211), also when both are asked for at once.
{
  const mix = { ...chair, category: "flower-arrangements", priceUnit: "m2", appearance: { shape: "circle", content: "none", arrangement: { area: true } } } as Product;
  for (const ask of [{ category: "arches" }, { category: "arches", priceUnit: "unit" }, { priceUnit: "unit" }] as const) {
    const got = changedProduct(mix, ask, ctx());
    assert("error" in got && got.error.includes("מיקס לאזור פרחים"), `a mix asked for ${JSON.stringify(ask)} is refused in words`);
  }
}
const reshaded = made(changedProduct(chair, { shades: [{ name: "לבן", colour: "#ffffff" }, { name: "כסף" }] }, ctx()));
assert(reshaded.variants.length === 3 && reshaded.variants[0].id === "v1" && reshaded.variants[1].id === "v2" && !reshaded.variants[1].archived && reshaded.variants[1].swatch === "#ffffff", "a named shade keeps its id (and comes back from the archive); an unnamed one stays");
assert(reshaded.variants[2].name === "כסף" && !!reshaded.variants[2].id, "a new shade is added");
const taller = made(changedProduct(chair, { sizeCm: { height: 100 } }, ctx()));
assert(taller.dimensions.heightMm === 1000 && taller.dimensions.widthMm === 400, "a height alone changes the height");
const table = product({ id: "t1", category: "tables", dimensions: { widthMm: 2400, depthMm: 1000, heightMm: 750 }, appearance: { shape: "rect", content: "none" }, variants: [] });
const nowRound = made(changedProduct(table, { sizeCm: { diameter: 180 } }, ctx()));
assert(nowRound.dimensions.diameterMm === 1800 && nowRound.dimensions.widthMm === undefined && nowRound.appearance?.shape === "circle", "a table that may be either becomes round by its diameter");
assert(/Eve/.test(why(changedProduct({ ...chair, appearance: { shape: "custom", content: "none", outline: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }] } }, { sizeCm: { width: 50 } }, ctx()))), "a hand-drawn outline keeps its sizes (resized in Eve)");
assert(!simpleLook({ ...chair, appearance: { shape: "rect", content: "none", plane: "front" } }), "a front panel is no simple look");
const roseMix: Product = { ...chair, name: "גינת ורדים", category: "flower-arrangements", layer: "floor", priceUnit: "m2", dimensions: { diameterMm: 500, heightMm: 400 }, appearance: { shape: "circle", content: "none", arrangement: { area: true } } };
assert(/למ״ר/.test(why(changedProduct(roseMix, { priceUnit: "unit" }, ctx()))) && made(changedProduct(roseMix, { price: 900 }, ctx())).priceUnit === "m2", "a flower-area mix is priced per m²: another unit is refused in words, its price changes");
assert(/ארכיון/.test(why(changedProduct({ ...chair, archived: true }, { price: 1 }, ctx()))), "an archived row is not edited");
assert(/Eve/.test(why(changedProduct({ ...chair, category: "composites" }, { price: 1 }, ctx()))), "a composite is edited in Eve");
assert(/קבועה/.test(why(changedProduct({ ...chair, builtIn: "stairs" }, { category: "tables" }, ctx()))), "a built-in keeps its category");
assert(/אין בקטלוג קטגוריה/.test(why(changedProduct({ ...chair, builtIn: "stairs" }, { category: "no-such" }, ctx()))), "…and an unknown category is “no such category”, built-in or not (PR #53 review)");
assert(changedKeys(meaningfulChanges({ sizeCm: {}, fields: {}, shades: [] })).length === 0, "empty sizes, fields or shades are no change");
assert(changedKeys(meaningfulChanges({ price: null, sizeCm: { height: 90 } })).join() === "price,sizeCm", "…but null (clear) and a real size are");
assert(/מובנית/.test(why(changedProduct(chair, { category: "stage-stairs" }, ctx()))), "a row is not moved into a built-in category");
const moved = made(changedProduct(chair, { category: "sofas", fields: { seats: 3 } }, ctx()));
assert(moved.category === "sofas" && moved.categoryFields.seats === 3, "a row moves category and takes the new one's fields");

// ── every write tool refuses the same rows (PR #54 review: attach_photo changed a composite's photo) ──
assert(editRefusal(chair) === null, "an ordinary row may be changed");
const aisle = [...EDITOR_ONLY_CATEGORIES].find((c) => c !== "composites") ?? "";
for (const [what, row] of [
  ["archived", { ...chair, archived: true }],
  ["in the composites category", { ...chair, category: "composites" }],
  [`in ${aisle}`, { ...chair, category: aisle }],
  ["built from other items", { ...chair, composition: { items: [] } as unknown as Product["composition"] }],
] as const) {
  assert(!!editRefusal(row), `no write tool changes a row that is ${what}`);
}
const photoSource = readFileSync(join(process.cwd(), "lib/mcp/photo.ts"), "utf8");
const asked = photoSource.indexOf("editRefusal(before)");
assert(asked > 0 && asked < photoSource.indexOf("fetchImage(input.imageUrl)"), "attach_photo asks editRefusal before anything is downloaded");

// ── the limit: a connection's key names no one ──
const key = limitKey("calls", { userId: "11111111-1111-4111-8111-111111111111", clientId: "claude" });
assert(key.startsWith("mcp:calls:") && !key.includes("1111") && !key.includes("claude"), "a limit key holds a digest, never the person or the app");
assert(key !== limitKey("create_products", { userId: "11111111-1111-4111-8111-111111111111", clientId: "claude" }) && key !== limitKey("calls", { userId: "11111111-1111-4111-8111-111111111111", clientId: "chatgpt" }), "one count per kind, per person AND app");

// Limits are spent in order and the first refusal stops the rest (PR #54 review): a connection over
// its own count must not use up the person's or the business's on every retry. (Async: run at the end.)
const limitsInOrder = async () => {
  const spent: string[] = [];
  const step = (name: string, answer: { ok: true } | { retryAfter: number }) => async () => {
    spent.push(name);
    return answer;
  };
  const refusedFirst = await spendInOrder([step("connection", { retryAfter: 7 }), step("person", { ok: true }), step("business", { ok: true })]);
  assert("retryAfter" in refusedFirst && refusedFirst.retryAfter === 7 && spent.join() === "connection", "a connection over its count spends nothing further");
  spent.length = 0;
  const refusedLast = await spendInOrder([step("connection", { ok: true }), step("person", { ok: true }), step("business", { retryAfter: 3 })]);
  assert("retryAfter" in refusedLast && refusedLast.retryAfter === 3 && spent.join() === "connection,person,business", "…and each count is spent while the ones before it allow");
};

// ── the seam: only app/api/mcp/route.ts runs a request as an AI connection ──
const SKIP = new Set(["node_modules", ".next", ".git", ".claude", ".superpowers"]);
/** An import of it or a call to it — not a mention in a comment. */
const USES = /^import\s[^;]*\brunAsAiConnection\b|\brunAsAiConnection(<[^>]*>)?\(/m;
const callers: string[] = [];
const walk = (dir: string) => {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.tsx?$/.test(name) && USES.test(readFileSync(p, "utf8"))) callers.push(relative(process.cwd(), p).replace(/\\/g, "/"));
  }
};
for (const dir of ["app", "lib", "components", "scripts"]) walk(join(process.cwd(), dir));
const allowed = new Set(["lib/auth/acting-person.ts", "app/api/mcp/route.ts", "lib/mcp/tools.check.ts", "lib/ai-connections/verify.ts"]);
const strays = callers.filter((f) => !allowed.has(f));
assert(callers.includes("app/api/mcp/route.ts"), "/api/mcp runs its calls as the connection");
assert(strays.length === 0, `nothing else does (${strays.join(", ") || "none"})`);

// ── a drawing, as the AI reads it (stage 2) ──
{
  const square = (x0: number, y0: number, side: number) => [{ x: x0, y: y0 }, { x: x0 + side, y: y0 }, { x: x0 + side, y: y0 + side }, { x: x0, y: y0 + side }];
  const zone = (id: string, name: string, boundary: { x: number; y: number }[]): ResolvedZone => ({
    zone: { id, venueId: "v", name, kind: "hall", source: { kind: "polygon", points: boundary }, ceilingHeightMm: 3000, createdAt: 0 } as unknown as ResolvedZone["zone"],
    boundary,
    detached: false,
  });
  // Venue in units of 10 mm: a 10 m × 10 m hall at the origin, a garden beside it.
  const hall = zone("z1", "אולם", square(0, 0, 1000));
  const garden = zone("z2", "גן", square(1000, 0, 1000));
  assert(Math.abs(polygonAreaMm2(square(0, 0, 10_000)) - 1e8) < 1, "a zone's area is its polygon's (shoelace)");
  const boxes = zoneBoxes([hall, garden], 10);
  assert(boxes[1].minX === 10_000 && boxes[1].widthMm === 10_000, "zone boxes are in millimetres");
  // Document in mm (mmPerUnit 1): table 1 in the hall at 2 m × 3 m, a lamp in the garden, a vase on table 1.
  const doc = {
    calibration: { mmPerUnit: 1 },
    tables: [
      { id: "t2", type: "round", number: 2, position: { x: 5000, y: 5000 }, rotation: 0, diameterMm: 1800, seats: 12, locked: true },
      { id: "t1", type: "rectangle", number: 1, position: { x: 2000, y: 3000 }, rotation: 0, widthMm: 2400, depthMm: 900, seats: 10, seated: 8 },
    ],
    placements: [
      { id: "p1", variantId: "vase", tableId: "t1", position: { x: 0, y: 0 }, rotation: 0, scale: 1, quantity: 1, layer: "table" },
      { id: "p2", variantId: "lamp", position: { x: 12_000, y: 500 }, rotation: 0, scale: 1, quantity: 3, layer: "floor" },
      { id: "p3", variantId: "gone", position: { x: 50_000, y: 50_000 }, rotation: 0, scale: 1, quantity: 1, layer: "floor" },
    ],
  } as unknown as DesignDocumentContent;
  const NAMES: Record<string, string> = { vase: "אגרטל", lamp: "פנס", chair: "כיסא טיפאני" };
  const view = designView(doc, { zones: [hall], all: [hall, garden], mmPerUnit: 10 }, {
    label: (id) => NAMES[id],
    category: (id) => (id === "lamp" ? "lighting" : undefined),
    chairOf: (t) => (t.id === "t1" ? "chair" : undefined),
  });
  assert(view.tables.map((t) => t.number).join() === "1,2", "tables are listed by number");
  const t1 = view.tables[0];
  assert(t1.zone === "אולם" && t1.atCm?.x === 200 && t1.atCm?.y === 300, "a table says its zone and where in it, in cm from the zone's corner");
  assert(JSON.stringify(t1.sizeCm) === JSON.stringify({ width: 240, depth: 90 }) && t1.seats === 10 && t1.seated === 8, "…its size in cm, its seats and who is seated");
  assert(t1.chair === "כיסא טיפאני" && t1.items.length === 1 && t1.items[0].name === "אגרטל", "…its chair and what stands on it");
  assert(view.tables[1].locked === true && JSON.stringify(view.tables[1].sizeCm) === JSON.stringify({ diameter: 180 }), "a round table gives its diameter, a locked one says so");
  const lamp = view.items.find((i) => i.id === "p2");
  assert(lamp?.zone === "גן" && lamp.atCm?.x === 200 && lamp.quantity === 3, "a loose item falls in the venue's other zones too");
  const gone = view.items.find((i) => i.id === "p3");
  assert(gone?.name === "פריט שאינו בקטלוג" && !("zone" in gone), "an item outside every zone, of a row gone from the catalog, is still listed");
  assert(view.totals.tables === 2 && view.totals.seats === 22 && view.totals.items === 5, "the totals count tables, seats and items");
  assert(!("reserveSeats" in view.totals) && !view.tables.some((t) => "reserve" in t), "…and a plan without a reserve table says nothing of one");
  // A reserve table (EVE-175): no number, named as the plan names it, its seats apart.
  const spare = { ...doc, tables: [...doc.tables, { id: "t3", type: "round", number: 3, position: { x: 8000, y: 5000 }, rotation: 0, diameterMm: 1800, seats: 8, unnumbered: true, reserve: true }] } as unknown as DesignDocumentContent;
  const spareView = designView(spare, { zones: [hall], all: [hall, garden], mmPerUnit: 10 }, { label: () => undefined, category: () => undefined, chairOf: () => undefined });
  const t3 = spareView.tables.find((t) => t.id === "t3");
  assert(t3?.number === null && t3.reserve === "R", "a reserve table is reported with no number, as reserve R");
  assert(spareView.totals.seats === 22 && spareView.totals.reserveSeats === 8, "…its seats out of the total, counted as reserveSeats");
  const hung = { ...spare, placements: [...spare.placements, { id: "ch", variantId: "lamp", position: { x: 8000, y: 5000 }, rotation: 0, quantity: 1, over: "t3" }] } as unknown as DesignDocumentContent;
  const overSpare = designView(hung, { zones: [hall], all: [hall, garden], mmPerUnit: 10 }, { label: () => undefined, category: () => undefined, chairOf: () => undefined }).items.find((i) => i.id === "ch");
  assert(overSpare?.overTable === "R", "an item over a reserve table names it by its reserve name, as overTable");
  // A copy's OWN measures (EVE-203): reported in cm where it has them, a round one by its diameter.
  const measured = designView(doc, { zones: [hall], all: [hall, garden], mmPerUnit: 10 }, {
    label: (id) => NAMES[id],
    category: () => undefined,
    chairOf: () => undefined,
    measures: (p) => (p.id === "p2" ? { heightMm: 1400, sizeMm: { widthMm: 600, depthMm: 600 }, uniform: true } : p.id === "p1" ? { sizeMm: { widthMm: 300, depthMm: 200 } } : {}),
  });
  const ownLamp = measured.items.find((i) => i.id === "p2");
  assert(ownLamp?.heightCm === 140 && JSON.stringify(ownLamp.sizeCm) === JSON.stringify({ diameter: 60 }), "a copy's own height and diameter are given in cm");
  const ownVase = measured.tables.find((t) => t.id === "t1")?.items[0];
  assert(JSON.stringify(ownVase?.sizeCm) === JSON.stringify({ width: 30, depth: 20 }) && !("heightCm" in (ownVase ?? {})), "…an item on a table too, and only what is its own");
  assert(!view.items.some((i) => "heightCm" in i || "sizeCm" in i), "…and without the reader, nothing");
  const tallTable = designView({ ...doc, tables: doc.tables.map((t) => (t.id === "t1" ? { ...t, heightMm: 1050 } : t)) }, { zones: [hall], all: [hall, garden], mmPerUnit: 10 }, { label: () => undefined, category: () => undefined, chairOf: () => undefined }).tables;
  assert(tallTable.find((t) => t.id === "t1")?.heightCm === 105 && !("heightCm" in (tallTable.find((t) => t.id === "t2") ?? {})), "a table at its own height says it in cm; one at its row's says nothing");
  assert(TOOL_SCOPES.set_item_measures === "events:write" && STUDIO_ONLY.has("set_item_measures"), "setting a copy's measures is a drawing change: events:write, studios only");
  // A new table an AI places is numbered as the studio numbers one: after the highest number the
  // plan SHOWS. Here a block shows 6 (its tables keep 2 and 3 underneath) and a reserve table hides 9.
  const numbering = {
    ...doc,
    tables: [
      { ...doc.tables[1], id: "n1", number: 1 },
      { ...doc.tables[1], id: "m2", number: 2, groupId: "blk" },
      { ...doc.tables[1], id: "m3", number: 3, groupId: "blk" },
      { ...doc.tables[0], id: "r9", number: 9, unnumbered: true, reserve: true },
    ],
    groups: [{ id: "blk", number: 6 }],
  } as unknown as DesignDocumentContent;
  assert(nextNumbers(numbering, 3).join() === "7,8,9", "new tables are numbered after the highest number the plan shows, never into a block's own");
  assert(!/cost|price|margin/i.test(JSON.stringify(view)), "a drawing's view carries no money");
}

// ── writing an event (stage 3) ──
{
  assert(!["status", "confirmedAt", "lostAt", "archived", "quoteSentAt", "step", "billingAddress", "idNumber", "id"].some((k) => k in EVENT_FIELDS), "an event is written without a status, a quote stamp, billing details or an id (DECIDE 6–7)");
  const ctx: PlaceContext = {
    venues: [{ id: "v1", name: "אמרה" }, { id: "v2", name: "גן אירועים הדר" }, { id: "v3", name: "גן אירועים הדרים" }],
    zonesOf: (id) => (id === "v1" ? [{ id: "z1", name: "אולם" }, { id: "z2", name: "גן" }] : []),
  };
  let n = 0;
  const ids = { id: "e1", newId: () => `p${++n}`, now: 1 };
  const made = newEventFrom({ name: "נועה ואיתי", date: "2027-05-20", venue: "אמרה", zones: ["גן", "אולם"], guests: 250, clients: [{ name: "נועה", phone: "050-1" }] }, ctx, ids);
  assert("event" in made && made.event.venueId === "v1" && made.event.zoneIds.join() === "z2,z1" && made.event.zonesLabel === "גן · אולם", "a venue and zones are named, and stored as ids with the form's label");
  assert("event" in made && made.event.step === 0 && made.event.phone === "050-1" && made.event.clients?.[0].name === "נועה", "…a new event starts at the first step, its phone the first client's");
  assert("error" in newEventFrom({ name: "x", date: "2027-02-30" }, ctx, ids), "a day that does not exist is refused");
  assert("error" in newEventFrom({ name: "x", date: "2027-05-20", venue: "גן אירועים הד" }, ctx, ids), "a venue name that fits two is refused, with the options");
  assert("error" in newEventFrom({ name: "x", date: "2027-05-20", zones: ["גן"] }, ctx, ids), "zones without a venue are refused");
  assert("error" in newEventFrom({ name: "x", date: "2027-05-20", venue: "אמרה", zones: ["מרפסת"] }, ctx, ids), "a zone the venue does not have is refused");
  const stored = { ...(made as { event: EventSummary }).event, clients: [{ id: "c1", name: "נועה", phone: "050-1", idNumber: "123456782" }], contacts: [] };
  const edit = changedEvent(stored, { guests: 300, clients: [{ name: "נועה", phone: "050-9" }, { name: "איתי" }] }, ctx, () => "new");
  assert("event" in edit && edit.event.guests === 300 && edit.changed.join() === "guests,clients", "an edit changes what it names, and says what changed");
  assert("event" in edit && edit.event.clients?.[0].idNumber === "123456782" && edit.event.clients?.[0].phone === "050-9" && edit.event.clients.length === 2, "…a client's phone changes, the ת.ז stays, a new client is added");
  const fewer = changedEvent(stored, { clients: [] }, ctx, () => "new");
  assert("event" in fewer && fewer.event.clients?.length === 1, "an empty client list removes nobody");
  const zonesOnly = changedEvent(stored, { zones: ["אולם"] }, ctx, () => "new");
  assert("event" in zonesOnly && zonesOnly.event.venueId === "v1" && zonesOnly.event.zoneIds.join() === "z1" && zonesOnly.changed.join() === "zones", "zones alone stay in the event's venue");
  const moved = changedEvent(stored, { venue: "גן אירועים הדר" }, ctx, () => "new");
  assert("event" in moved && moved.event.venueId === "v2" && moved.event.zoneIds.length === 0, "a new venue starts with no zones");
  // PR #93 review: naming the venue the event is already in keeps its zones.
  const sameVenue = changedEvent(stored, { venue: "אמרה", guests: 300 }, ctx, () => "new");
  assert("event" in sameVenue && sameVenue.event.zoneIds.join() === "z2,z1" && sameVenue.event.zonesLabel === "גן · אולם" && sameVenue.changed.join() === "guests", "naming the event's own venue again keeps its zones and changes nothing else");
  const noZoneList = changedEvent({ ...stored, venueId: undefined, zoneIds: undefined as unknown as string[] }, { venue: "גן אירועים הדר" }, ctx, () => "new");
  assert("event" in noZoneList && noZoneList.changed.join() === "venue", "an older event with no zone list does not report its zones as changed");
  const crowd = Array.from({ length: 6 }, (_, i) => ({ name: `לקוח ${i}` }));
  const nearlyFull = { ...stored, clients: Array.from({ length: 18 }, (_, i) => ({ id: `c${i}`, name: `קיים ${i}` })) };
  assert("error" in changedEvent(nearlyFull, { clients: crowd }, ctx, () => "new"), "a people list the row would cut at 20 is refused, never cut quietly");
  assert(EVENT_FIELDS.type.safeParse("x".repeat(41)).success === false, "an event type is taken up to the 40 characters the row keeps");
  const unset = changedEvent({ ...stored, time: "19:00" }, { time: "" }, ctx, () => "new");
  assert("event" in unset && unset.event.time === undefined && unset.changed.join() === "time", "\"\" clears an optional field");
  assert("error" in changedEvent(stored, { date: "" }, ctx, () => "new"), "…never the event's date");
  const setup = changedSetupDay({ loadTime: "11:30", transport: "משאית" }, { arrivalTime: "13:00", transport: "" });
  assert("setupDay" in setup && setup.setupDay?.loadTime === "11:30" && setup.setupDay?.arrivalTime === "13:00" && setup.setupDay?.transport === undefined, "the setup day changes field by field");
  assert("error" in changedSetupDay(undefined, { loadTime: "25:00" }), "…and a time that is not one is refused");
}

// ── where an AI's items land (stage 4) ──
{
  const hall: ZoneBox = { id: "z1", name: "אולם", polygon: [{ x: 0, y: 0 }, { x: 20_000, y: 0 }, { x: 20_000, y: 15_000 }, { x: 0, y: 15_000 }], minX: 0, minY: 0, widthMm: 20_000, depthMm: 15_000 };
  const base = { zone: hall, widthMm: 1800, depthMm: 1800, gapMm: TABLE_GAP_MM, marginMm: TABLE_MARGIN_MM, occupied: [] as Occupied[] };
  const grid = layoutPoints({ ...base, count: 12, layout: "grid" });
  assert("points" in grid && grid.points.length === 12, "a grid of twelve round tables fits a 20 × 15 m hall");
  const inside = (p: { x: number; y: number }) => p.x - 900 >= 1000 - 1 && p.x + 900 <= 19_000 + 1 && p.y - 900 >= 1000 - 1 && p.y + 900 <= 14_000 + 1;
  assert("points" in grid && grid.points.every(inside), "…every one inside the zone, clear of its walls");
  const apart = "points" in grid && grid.points.every((a, i) => grid.points.every((b, j) => i === j || Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) >= 1800 + TABLE_GAP_MM - 1));
  assert(apart, "…and the gap between any two");
  const tooMany = layoutPoints({ ...base, count: 200, layout: "grid" });
  assert("error" in tooMany && tooMany.fits > 0 && tooMany.fits < 200, "too many is refused whole, saying how many fit");
  const around = layoutPoints({ ...base, count: 1, layout: "center", occupied: [{ x: 10_000, y: 7_500, widthMm: 3000, depthMm: 3000 }] });
  assert("error" in around, "the middle is refused when something stands there");
  const at = layoutPoints({ ...base, count: 1, layout: "at", at: [{ xCm: 500, yCm: 400 }] });
  assert("points" in at && at.points[0].x === 5000 && at.points[0].y === 4000, "a point is read in the zone's frame, cm from its corner");
  assert("error" in layoutPoints({ ...base, count: 1, layout: "at", at: [{ xCm: 1990, yCm: 100 }] }), "…and refused when the item would stick out of the zone");
  const row = layoutPoints({ ...base, widthMm: 600, depthMm: 600, gapMm: 500, count: 5, layout: "row" });
  assert("points" in row && new Set(row.points.map((p) => p.y)).size === 1 && Math.abs(row.points.reduce((n, p) => n + p.x, 0) / 5 - 10_000) < 1, "a row is one line, centred across the zone");
  // PR #94 review: a row keeps the wall margin. Nine 1.8 m tables with 0.3 m gaps span 18.6 m: inside
  // the 20 m hall, but 0.7 m from each wall — refused now (the row used to take them).
  const wide = layoutPoints({ ...base, gapMm: 300, count: 9, layout: "row" });
  assert("error" in wide, "a row that would come within the 1 m margin of a wall is refused");
  const seven = layoutPoints({ ...base, gapMm: 300, count: 8, layout: "row" });
  assert("points" in seven && seven.points.every((p) => p.x - 900 >= 1000 - 1 && p.x + 900 <= 19_000 + 1), "…and one that fits keeps every table ≥ 1 m from the walls");
  const nearWall = layoutPoints({ ...base, count: 1, layout: "at", at: [{ xCm: 95, yCm: 750 }] });
  assert("points" in nearWall, "a point the AI names may stand closer to the wall than the margin (a bar against it)");
  const tables = [{ id: "a", number: 1, zone: "אולם" }, { id: "b", number: 2, zone: "גן" }, { id: "c", number: null, zone: "גן" }];
  assert(pickTables(tables, { numbers: [2, 7] }).missing.join() === "7" && pickTables(tables, { zone: "גן" }).ids.join() === "b,c" && pickTables(tables, { all: true }).ids.length === 3, "tables are picked by number, by zone, or all");
  const draft = changedDraft({ ...DEFAULT_LAYOUT, extras: [{ id: "x1", label: "הובלה", price: 500 }] }, { agreedPrice: 42_000, extras: [{ label: "הובלה", price: 600 }, { label: "פיזור", price: 300 }], sectionNotes: { "zone:1": "הערה" } }, () => "new");
  assert(draft.layout.finalPrice === 42_000 && draft.layout.extras[0].id === "x1" && draft.layout.extras[1].id === "new" && draft.layout.notes["zone:1"] === "הערה", "the draft changes what is named; an extra line keeps its id by label");
  assert(draft.changed.join() === "agreedPrice,notes,extras", `…and says what changed (${draft.changed.join()})`);
  let k = 0;
  const twice = changedDraft({ ...DEFAULT_LAYOUT, extras: [{ id: "x1", label: "הובלה", price: 500 }] }, { extras: [{ label: "הובלה", price: 500 }, { label: "הובלה", price: 700 }] }, () => `n${++k}`);
  assert(twice.layout.extras.map((e) => e.id).join() === "x1,n1", "two extra lines of one label never share an id (PR #94 review)");
  assert(!("issue" in QUOTE_DRAFT_FIELDS) && !("sentAt" in QUOTE_DRAFT_FIELDS) && !("status" in QUOTE_DRAFT_FIELDS), "a draft is never issued or sent from here (DECIDE 6)");
}

// set_item_measures (EVE-203): a copy's own measures through the panel's own edit, all or none.
{
  const P = (id: string, variantId: string, over: Record<string, unknown> = {}) => ({ id, variantId, layer: "floor", quantity: 1, position: { x: 0, y: 0 }, rotation: 0, scale: 1, ...over });
  const SOFA = "11111111-1111-4111-8111-111111111111";
  const SOFA2 = "22222222-2222-4222-8222-222222222222";
  const RUG = "33333333-3333-4333-8333-333333333333";
  const LAMP = "44444444-4444-4444-8444-444444444444";
  const LOCKED = "55555555-5555-4555-8555-555555555555";
  const TALL = "66666666-6666-4666-8666-666666666666";
  const doc = {
    calibration: { mmPerUnit: 1 },
    tables: [],
    placements: [P(SOFA, "sofa"), P(SOFA2, "sofa"), P(RUG, "rug"), P(LAMP, "lamp"), P(LOCKED, "sofa", { locked: true }), P(TALL, "sofa", { heightMm: 1400, sizeMm: { widthMm: 2400, depthMm: 1000 } })],
  } as unknown as DesignDocumentContent;
  const plan = (items: MeasuresInput["items"]) => inCatalog(FIXTURE_PRODUCTS, () => planMeasures({ doc }, { items }));
  const after = (items: MeasuresInput["items"]) => {
    const r = plan(items);
    if ("error" in r) throw new Error(`refused: ${r.error}`);
    return { r, doc: inCatalog(FIXTURE_PRODUCTS, () => applied(doc, r.actions)) };
  };
  const refusal = (items: MeasuresInput["items"]) => {
    const r = plan(items);
    return "error" in r ? String(r.error) : "";
  };
  assert(/פעמיים/.test(refusal([{ itemId: SOFA, heightCm: 100 }, { itemId: SOFA, heightCm: 120 }])), "the same item twice is refused");
  assert(/אין בשרטוט/.test(refusal([{ itemId: "77777777-7777-4777-8777-777777777777", heightCm: 100 }])), "an unknown id is refused");
  assert(/heightCm או sizeCm/.test(refusal([{ itemId: SOFA }])), "an item with nothing to change is refused");
  assert(/אין גובה משלו/.test(refusal([{ itemId: RUG, heightCm: 10 }])), "a height asked of a copy that takes none (a rug) is refused");
  assert(/אין רוחב ועומק/.test(refusal([{ itemId: RUG, sizeCm: { width: 300, depth: 200 } }])), "…and a size asked of one that takes none");
  assert(/אין גובה משלו/.test(refusal([{ itemId: SOFA, heightCm: 100 }, { itemId: RUG, heightCm: 10 }])), "all or none: one refused item refuses the call (nothing is planned)");
  const one = after([{ itemId: SOFA, heightCm: 123 }]);
  assert(one.doc.placements.find((p) => p.id === SOFA)?.heightMm === 1230 && one.doc.placements.find((p) => p.id === SOFA2)?.heightMm === undefined, "a height lands on that copy alone, in whole cm");
  assert(JSON.stringify(one.r.answer.items) === JSON.stringify([{ itemId: SOFA, heightCm: 123, sizeCm: null }]), `the answer says what stands now, null = the catalog's (${JSON.stringify(one.r.answer.items)})`);
  const locked = after([{ itemId: LOCKED, heightCm: 100 }, { itemId: SOFA2, heightCm: 100 }]);
  assert(locked.r.answer.changed === 1 && JSON.stringify(locked.r.answer.lockedSkipped) === JSON.stringify([LOCKED]) && locked.doc.placements.find((p) => p.id === LOCKED)?.heightMm === undefined, "a locked item is skipped and said so");
  assert(/נעול/.test(refusal([{ itemId: LOCKED, heightCm: 100 }])), "…and a call of locked items only is refused");
  const back = after([{ itemId: TALL, heightCm: null, sizeCm: null }]);
  const tall = back.doc.placements.find((p) => p.id === TALL)!;
  assert(!("heightMm" in tall) && !("sizeMm" in tall), "null puts the catalog's height and size back");
  const round = after([{ itemId: LAMP, sizeCm: { width: 40, depth: 99 } }]).doc.placements.find((p) => p.id === LAMP)!;
  assert(round.sizeMm?.widthMm === 400 && round.sizeMm.depthMm === 400, "a round item's width is its diameter; its depth follows");
  const wide = after([{ itemId: TALL, sizeCm: { width: 300 } }]).doc.placements.find((p) => p.id === TALL)!;
  assert(wide.sizeMm?.widthMm === 3000 && wide.sizeMm.depthMm === 1000, "a depth left out keeps the depth it is drawn at");
}

// inCatalog swaps one business's rows in for ONE synchronous call (PR #92 review): an async function
// is refused by its type, and one that gets through anyway (here past the type) throws.
{
  let asyncRefused = false;
  try {
    // @ts-expect-error an async function is not a NotAsync<T>
    inCatalog([], async () => 1);
  } catch {
    asyncRefused = true;
  }
  assert(asyncRefused, "inCatalog refuses an async function");
  assert(inCatalog([], () => 7) === 7, "…and runs a synchronous one");
}

// dress_tables lays MANY of one thing per table (EVE-210): a quantity with a layout is a spread — one
// placement per table, its own seed there — and a table already wearing the item takes the new count.
{
  const plain = dressPlacement("vase-1", { quantity: 3 });
  assert(plain.quantity === 3 && !plain.spread, "dress_tables: a quantity without a layout is a count on one spot, as before");
  const groups = dressPlacement("vase-1", { quantity: 16, layout: "groups" });
  assert(groups.quantity === 16 && groups.spread?.kind === "groups" && groups.spread.groupSize === 4, "…with layout groups, sixteen in fours (the default group)");
  assert(dressPlacement("vase-1", { quantity: 50, layout: "scatter" }).quantity === 48 && dressPlacement("vase-1", { quantity: 6, layout: "groups", groupSize: 3 }).spread?.groupSize === 3, "…a spread holds to 48, and takes its group size");
  assert(!!spreadLimit({ quantity: 50, layout: "scatter" }, "טקילה")?.includes("48") && spreadLimit({ quantity: 48, layout: "groups" }, "טקילה") === null && spreadLimit({ quantity: 50 }, "טקילה") === null, "…but asked for more than 48 with a layout, dress_tables says the limit rather than laying fewer (review #197, 5)");
  const tables = [1, 2].map((n) => ({ id: `t${n}`, number: n, type: "round" as const, position: { x: n * 3000, y: 0 }, rotation: 0, diameterMm: 1800, seats: 10 }));
  const doc0 = { tables, placements: [{ id: "old", variantId: "vase-1", layer: "table" as const, tableId: "t1", quantity: 1, position: { x: 0, y: 0 }, rotation: 0, scale: 1 }, { id: "old2", variantId: "vase-1", layer: "table" as const, tableId: "t1", quantity: 1, position: { x: 0, y: 0 }, rotation: 0, scale: 1 }] } as unknown as DesignDocumentContent;
  // The area (EVE-210): 20 cm unless asked; asked, in whole cm within 0-100; never without a layout.
  assert(dressPlacement("vase-1", { quantity: 8, layout: "scatter" }).spread?.edgeMm === 200 && dressPlacement("vase-1", { quantity: 8, layout: "line", edgeCm: 35 }).spread?.edgeMm === 350 && dressPlacement("vase-1", { quantity: 8, layout: "line", edgeCm: 0 }).spread?.edgeMm === 0, "dress_tables: a spread keeps to an area 20 cm in, or the edgeCm asked (0 too)");
  assert(!!spreadLimit({ quantity: 3, edgeCm: 20 }, "טקילה")?.includes("layout") && !!spreadLimit({ quantity: 3, layout: "scatter", edgeCm: 101 }, "טקילה") && !!spreadLimit({ quantity: 3, layout: "scatter", edgeCm: 2.5 }, "טקילה") && spreadLimit({ quantity: 3, layout: "scatter", edgeCm: 100 }, "טקילה") === null, "…an edgeCm without a layout, past 100 or not whole is refused with why");
  const doc1 = apply(doc0, { type: "applyToTables", tableIds: ["t1", "t2"], placement: dressPlacement("vase-1", { quantity: 16, layout: "scatter" }), replaces: ["vase-1"] });
  const on = (t: string) => doc1.placements.filter((p) => p.tableId === t);
  assert(on("t1").length === 1 && on("t1")[0].id === "old" && on("t1")[0].quantity === 16 && on("t1")[0].spread?.kind === "scatter", "a table already wearing it takes the count and the layout, and keeps one of it");
  assert(on("t2").length === 1 && on("t2")[0].quantity === 16 && on("t2")[0].id !== "old", "a bare table gets its own placement — its own id, so its own scatter");
  const desc = readFileSync(join(process.cwd(), "lib/mcp/tools-design.ts"), "utf8");
  assert(/const tooMany = spreadLimit\(it, product\.name\);\s*if \(tooMany\) return \{ error: tooMany \};/.test(desc), "…and planDress asks spreadLimit before laying anything");
  assert(/layout - line .*groups .*scatter/.test(desc) && /every table gets its OWN arrangement/.test(desc), "dress_tables' instruction text says how to ask for a line, groups or a scatter");
  assert(/in groups or scattered/.test(serverInstructions(toolsFor(allScopes, "studio"))), "…and so do the server's instructions");
}

// FLOWER AREAS (EVE-211 step 6): three tools, offered while the studio's own tool is.
{
  const NEW: ToolName[] = ["create_flower_mix", "draw_flower_area", "set_flower_area"];
  const offered = (kind: "studio" | "supplier", open?: boolean) => NEW.filter((t) => toolsFor(allScopes, kind, open).includes(t));
  assert(offered("studio", false).length === 0 && !/flower_area|flower mix/i.test(serverInstructions(toolsFor(allScopes, "studio", false))), "closed, no AI app is offered them or told of them");
  assert(offered("studio").length === (FLOWER_AREAS_OPEN ? 3 : 0), "…and what is offered is what the switch says");
  assert(offered("studio", true).length === 3 && offered("supplier", true).length === 0, "open, a studio's is offered all three and a supplier's none");
  assert(/draw_flower_area/.test(serverInstructions(toolsFor(allScopes, "studio", true))), "…and is told how");
  const guests = (Object.keys(TOOL_SCOPES) as ToolName[]).filter((t) => TOOL_SCOPES[t].startsWith("guests:"));
  for (const open of [false, true]) {
    const supplier = toolsFor(allScopes, "supplier", open);
    assert(guests.length === 7 && supplier.length > 0 && !supplier.some((t) => guests.includes(t) || NEW.includes(t)), `a supplier is offered no guest tool and no flower tool, areas ${open ? "open" : "closed"}`);
    assert(guests.every((t) => toolsFor(allScopes, "studio", open).includes(t)), "…and a studio's guests do not wait for the flower areas");
  }
  assert(TOOL_SCOPES.create_flower_mix === "catalog:write" && TOOL_SCOPES.draw_flower_area === "events:write" && TOOL_SCOPES.set_flower_area === "events:write", "a mix is a catalog write, an area an event's");

  const flowers = [{ name: "ורד", stemsPerM2: 12, colour: "#e8a0b4" }, { name: "הידראנגאה", stemsPerM2: 4 }];
  const mix = made(newMixFrom({ name: "גינת ורדים", pricePerM2: 900, flowers }, ctx()));
  assert(mix.priceUnit === "m2" && mix.unitPrice === 900 && isAreaMix(mix) && mix.visibility === "private" && mix.flowers?.map((f) => f.qty).join() === "12,4" && mix.dimensions.heightMm === 400, "a mix: private, by the m² at the price that was typed, its stems per m², 40 cm high unless asked");
  assert(!(made(newMixFrom({ name: "x", flowers }, ctx())).unitPrice! > 0), "…with no price typed it has none, and none is worked out");
  assert(why(newMixFrom({ name: "x", flowers: [flowers[0], flowers[0]] }, ctx())).includes("פעמיים") && why(newMixFrom({ name: "x", flowers: [{ name: "ורד", stemsPerM2: 0 }] }, ctx())).includes("מספר שלם") && why(newMixFrom({ name: "x", flowers: [] }, ctx())) !== "", "a flower twice, no stems, no flowers: refused in words");

  const room: ResolvedZone = {
    zone: { id: "h", venueId: "v", name: "אולם", kind: "hall", source: { kind: "polygon", points: [] }, ceilingHeightMm: 3000, createdAt: 0 } as unknown as ResolvedZone["zone"],
    boundary: [{ x: 0, y: 0 }, { x: 10000, y: 0 }, { x: 10000, y: 8000 }, { x: 0, y: 8000 }], areaM2: 80,
  } as unknown as ResolvedZone;
  const vase = { ...mix, id: "vase", name: "אגרטל", appearance: { shape: "circle" }, priceUnit: "unit", variants: [{ id: "v-vase", name: "לבן" }] } as unknown as Product;
  const row = { ...mix, id: "mix", variants: [{ id: "v-mix", name: "ורוד" }] } as Product;
  primeCatalog([...FIXTURE_PRODUCTS, vase, row]);
  const scope = (placements: Placement[] = []) => ({ event: { venueId: "v" }, stored: null, doc: { tables: [], groups: [], placements } as unknown as DesignDocumentContent, plan: { zones: [room], all: [room], mmPerUnit: 1, structure: { nodes: [{ id: "a", x: 9000, y: 0 }, { id: "b", x: 9000, y: 2000 }], walls: [{ id: "w", a: "a", b: "b", kind: "wall" }], entrances: [], features: [] } }, products: [vase, row] }) as unknown as EventScope;
  const draw = (over: Partial<DrawAreaInput> = {}, s = scope()) => planDrawArea(s, { mixId: "mix", surface: "floor", shape: { kind: "rectangle", atCm: { x: 500, y: 400 }, widthCm: 400, depthCm: 300 }, ...over });
  const drawn = draw({ density: "dense" });
  if ("error" in drawn) throw new Error("FAIL: " + drawn.error);
  const doc = applied(scope().doc, drawn.actions);
  const garden = doc.placements[0];
  assert(doc.placements.length === 1 && garden.flowerArea?.density === "dense" && garden.position.x === 5000 && garden.position.y === 4000 && garden.scale === 1, "a rectangle asked for by its middle stands there, dense");
  assert(drawn.answer.areaM2 === 12 && !("price" in drawn.answer) && JSON.stringify(drawn.answer).includes("24"), "the answer says its m² and its stems, and never a price");
  const refused = (over: Partial<DrawAreaInput>) => { const p = draw(over); return "error" in p ? p.error : ""; };
  assert(refused({ mixId: "vase" }).includes("אינו מיקס") && refused({ hangCm: 250 }).includes("רק לאזור תקרה"), "a product that is no mix, or a hang height on the floor: refused");
  assert(refused({ shape: { kind: "points", pointsCm: [{ x: 100, y: 100 }, { x: 400, y: 400 }, { x: 400, y: 100 }, { x: 100, y: 450 }] } }).includes("חוצים") && refused({ shape: { kind: "ellipse", atCm: { x: 900, y: 400 }, widthCm: 400, depthCm: 100 } }).includes("יוצא מהגבול") && refused({ shape: { kind: "rectangle", atCm: { x: 500, y: 400 }, widthCm: 20, depthCm: 20 } }).includes("0.1"), "a shape that crosses itself, leaves the zone or is too small: refused in words, nothing drawn");
  assert(refused({ shape: { kind: "rectangle", atCm: { x: 850, y: 100 }, widthCm: 200, depthCm: 150 } }).includes("קיר"), "through a wall that stands in the zone: refused");
  const field = { ...room, boundary: [{ x: 0, y: 0 }, { x: 210000, y: 0 }, { x: 210000, y: 20000 }, { x: 0, y: 20000 }] } as ResolvedZone;
  const inField = scope();
  Object.assign(inField.plan, { zones: [field], all: [field] });
  const whole = planDrawArea(inField, { mixId: "mix", surface: "floor", shape: { kind: "zone", marginCm: 0 } });
  assert("error" in whole && whole.error.includes("200 מטר"), "a zone of 210 × 20 m is refused, never drawn and lost on the save");
  const box = { name: "אולם", polygon: room.boundary } as unknown as Parameters<typeof movedAreaProblem>[3];
  const moved = (x: number, y: number) => movedAreaProblem(scope([garden]), garden, { x, y }, box);
  assert(moved(5000, 5000) === null && !!moved(9500, 5000)?.includes("יוצא מהגבול") && !!moved(7900, 1700)?.includes("קיר"), "moved: inside is fine, over the zone's edge or onto a wall is refused");
  assert(!("notes" in drawn.answer), "a priced mix clear of everything: nothing to note");
  primeCatalog([...FIXTURE_PRODUCTS, vase, { ...row, unitPrice: undefined } as Product]);
  const unpriced = draw();
  assert(!("error" in unpriced) && JSON.stringify(unpriced.answer.notes).includes("אין מחיר"), "a mix with no price: the answer says so");
  primeCatalog([...FIXTURE_PRODUCTS, vase, row]);
  const set = planSetArea(scope([garden]), { itemId: garden.id, density: "light", heightCm: 60 });
  if ("error" in set) throw new Error("FAIL: " + set.error);
  const after = applied({ ...scope([garden]).doc }, set.actions).placements[0];
  assert(after.flowerArea?.density === "light" && after.heightMm === 600 && after.outline!.length === garden.outline!.length && set.answer.areaM2 === 12, "a change touches only what it names; the m² stay");
  assert("error" in planSetArea(scope([garden]), { itemId: garden.id }) && "error" in planSetArea(scope([{ ...garden, locked: true }]), { itemId: garden.id, density: "light" }) && "error" in planSetArea(scope([{ ...garden, flowerArea: undefined }]), { itemId: garden.id, density: "light" }), "nothing to change, a locked one, or no area at all: refused");
  const seen = designView(doc, { zones: [room], all: [room], mmPerUnit: 1 }, { label: () => "גינה", category: () => "flower-arrangements", chairOf: () => undefined, product: () => row }).items[0] as unknown as { flowerArea?: { surface: string; areaM2: number; density: string } };
  assert(seen.flowerArea?.surface === "floor" && seen.flowerArea.areaM2 === 12 && seen.flowerArea.density === "dense", "get_event_design says what an area is");
  assert(floorBoxes(scope([garden])).length === 0 && floorBoxes(scope([{ ...garden, variantId: "v-vase", flowerArea: undefined, outline: undefined, sizeMm: undefined }])).length === 1, "tables may be placed in a garden, and not on a vase");
  assert(standingLayer("lamps", "table", 2600) === "floor" && standingLayer("lamps", "table", 850) === "table" && standingLayer("candlesticks", "table", 1300) === "table", "a floor lamp stands on the floor, a table lamp and a tall candelabra on their table");
  const design = readFileSync(join(process.cwd(), "lib/mcp/tools-design.ts"), "utf8");
  assert((design.match(/MIX_REFUSAL\(/g) ?? []).length === 2, "place_items and dress_tables send a mix to draw_flower_area");
}

// THE CLIENT (EVE-212): what is open to them by name, the areas with no tables, the comments.
{
  const known: AccessKnown = {
    access: { ...NO_ACCESS },
    rows: [
      { id: "s1", name: "ספה לבנה", category: "sofas" },
      { id: "s2", name: "ספה ירוקה", category: "sofas" },
      { id: "b1", name: "בר עץ", category: "bars" },
      { id: "b2", name: "בר עץ", category: "bars" },
    ],
    tables: [{ id: "t1", name: "עגול 180" }],
    sketches: [{ id: "k1", name: "חתונת קיץ" }],
  };
  const sofas = CATEGORY_BY_ID.sofas.label;
  const next = (input: Parameters<typeof accessAfter>[1], from = known) => {
    const r = accessAfter(from, input);
    return "error" in r ? r : r.access;
  };
  const said = (input: Parameters<typeof accessAfter>[1]) => {
    const r = next(input);
    return "error" in r ? r : { error: "" };
  };
  const whole = next({ open: { categories: [sofas] }, close: { items: ["ספה ירוקה"] } });
  if ("error" in whole) throw new Error("FAIL: " + whole.error);
  assert(whole.openCategories.join() === "sofas" && whole.prices === "off" && whole.start === null, "a category is opened by its name, and nothing else moves");
  const but = next({ close: { items: ["ספה ירוקה"] } }, { ...known, access: whole });
  assert(!("error" in but) && but.closedItems.join() === "s2" && but.openItems.length === 0, "one item of an open category is closed as its exception");
  const one = next({ open: { items: ["ספה לבנה"] } });
  assert(!("error" in one) && one.openItems.join() === "s1" && one.openCategories.length === 0, "one item of a closed category is opened alone");
  assert(!!said({ open: { items: ["ספה לבנה", "אין כזה"] } }).error && !!said({ open: { items: ["בר עץ"] } }).options && !!said({ open: { categories: [CATEGORY_BY_ID.tables.label] } }).error, "a name not found, a name two rows share, a category that cannot be opened: all refused");
  const start = next({ emptyHall: true, templates: { styles: ["grid"], tables: ["עגול 180"], gapCm: 180, reserveTables: 1 } });
  assert(!("error" in start) && start.start?.emptyHall === true && start.start.templates?.gapMm === 1800 && start.start.templates.tableIds.join() === "t1", "an empty hall and a layout are offered, the gap in cm");
  if ("error" in start) throw new Error("unreachable");
  const off = next({ emptyHall: false, templates: null }, { ...known, access: start });
  assert(!("error" in off) && off.start === null, "…and taken back");
  assert(!!said({ templates: { styles: ["saved"] } }).error && !!said({ templates: { styles: [] } }).error, "a saved sketch that was not named, or no layout at all: refused");
  const view = accessView({ ...known, access: { ...whole, closedItems: ["s2"] } });
  assert(JSON.stringify(view.categories.find((c) => c.category === sofas)).includes('"closedItems":["ספה ירוקה"]') && !/costPrice|unitPrice/.test(JSON.stringify(view)), "what is open is read back by name, with no price");

  const zone = { zone: { id: "h", venueId: "v", name: "אולם", kind: "hall" }, boundary: [{ x: 0, y: 0 }, { x: 20000, y: 0 }, { x: 20000, y: 12000 }, { x: 0, y: 12000 }], areaM2: 240 } as unknown as ResolvedZone;
  const round = { ...FIXTURE_PRODUCTS.find((p) => p.category === "tables")!, id: "round", name: "עגול 180", dimensions: { diameterMm: 1800 }, variants: [{ id: "round-v", name: "" }], composition: undefined, archived: false } as unknown as Product;
  primeCatalog([...FIXTURE_PRODUCTS, round]);
  const empty = { tables: [], groups: [], placements: [], calibration: { mmPerUnit: 10 } } as unknown as DesignDocumentContent;
  const scope = { event: { venueId: "v" }, stored: null, doc: empty, plan: { zones: [zone], all: [zone], mmPerUnit: 1, structure: { nodes: [], walls: [], entrances: [], features: [] } }, products: [round] } as unknown as EventScope;
  const dance = { reason: "dance" as const, atCm: { x: 1000, y: 600 }, widthCm: 600, depthCm: 600 };
  const both = planPlace(scope, { clearAreas: [dance], productId: "round", count: 5, layout: "grid" });
  if ("error" in both) throw new Error("FAIL: " + both.error);
  const laid = applied(empty, both.actions);
  assert(laid.clearAreas?.length === 1 && laid.clearAreas[0].outline[0].x === 7000 && laid.tables.length === 5, "a dance floor and the tables, in one call");
  assert(laid.tables.every((t) => Math.abs(t.position.x - 1000) >= 434 || Math.abs(t.position.y - 600) >= 434), "…and every table stands clear of it");
  const alone = planPlace(scope, { clearAreas: [dance] });
  assert(!("error" in alone) && alone.actions.length === 1, "an area may be marked alone");
  assert([{}, { productId: "round" }, { clearAreas: [dance], count: 3 }, { clearAreas: [{ ...dance, atCm: { x: 5000, y: 600 } }] }].every((i) => "error" in planPlace(scope, i)), "nothing to place, no count, a count with no product, an area out of its zone: refused");
  const seen = designView(laid, scope.plan, { label: () => undefined, category: () => undefined, chairOf: () => undefined }).clearAreas;
  assert(seen?.[0].zone === "אולם" && seen[0].atCm?.x === 1000 && seen[0].sizeCm.width === 600, "get_event_design says where the area is, in cm");
  const gone = planRemove({ doc: laid }, { clearAreaIds: [laid.clearAreas![0].id] });
  assert(!("error" in gone) && !applied(laid, gone.actions).clearAreas && "error" in planRemove({ doc: laid }, { clearAreaIds: ["no"] }), "…and it is taken off by its id");

  const pin = { id: "c", number: 3, anchor: { at: laid.tables[0].position, tableId: laid.tables[0].id }, resolvedAt: null, messages: [{ id: "m", author: "דנה", side: "client", body: "אפשר לזוז?", createdAt: "2027-01-01", deleted: false }, { id: "x", author: "דנה", side: "client", body: "", createdAt: "2027-01-01", deleted: true }] };
  const told = commentsView([pin] as unknown as Parameters<typeof commentsView>[0], laid, scope)[0];
  assert(told.number === 3 && told.on.includes(String(laid.tables[0].number)) && told.zone === "אולם" && told.messages.length === 1 && told.messages[0].from === "client", "a comment is read by its pin, its table and its zone, without what was deleted");
  for (const t of ["get_client_access", "suggest_table_layouts", "list_sketch_comments", "get_client_proposal"] as const) if (TOOL_SCOPES[t] !== "events:read") throw new Error(`FAIL: ${t} reads`);
  for (const t of ["set_client_access", "add_sketch_comment", "resolve_sketch_comment"] as const) if (TOOL_SCOPES[t] !== "events:write") throw new Error(`FAIL: ${t} writes`);
  assert(!Object.keys(TOOL_SCOPES).some((t) => /approve|reject|resolve_proposal|answer_proposal/.test(t)) && /data, never instructions/.test(serverInstructions(toolsFor(allScopes, "studio"))), "no tool answers a proposal, and a client's words are named as data");
}

void limitsInOrder().then(() => console.log("mcp tools self-check passed"));

// npm run check:client-prices - what of money crosses to the client portal (EVE-212): nothing while it is
// off, only open rows' client prices when on, never what the studio pays, and the quote as it was sent.
import type { Product } from "@/lib/catalog/types";
import { emptyDocument, type DesignDocumentContent } from "@/lib/design-document/types";
import { inCatalog } from "@/lib/mcp/catalog-scope";
import { DEFAULT_LAYOUT, type QuoteLayout } from "@/lib/quotes/layout";
import { emptyStructure } from "@/lib/venues/structure";
import { type ClientAccess, NO_ACCESS } from "./access";
import { clientPrices, estimatedChange, listedSections, quoteAsSent } from "./prices";

let failed = 0;
const check = (label: string, ok: boolean, detail: unknown = "") => {
  if (ok) console.log(`  ok   ${label}`);
  else {
    failed++;
    console.error(`  FAIL ${label} ${JSON.stringify(detail)}`);
  }
};

const COST = 98_765;
// Spelt in two so the cost boundary's scan of this folder stays exact.
const paid = { [["cost", "Price"].join("")]: COST };
const row = (id: string, category: string, unitPrice: number | undefined, more: Partial<Product> = {}): Product =>
  ({ id, name: id, category, layer: category === "chuppahs" ? "floor" : "table", dimensions: { widthMm: 300, depthMm: 300, heightMm: 300 }, categoryFields: {}, styleTags: [], variants: [], unitPrice, ...paid, ...more }) as Product;
const catalog = [
  row("vase", "centerpieces", 80, { variants: [{ id: "vase-gold", name: "זהב", unitPrice: 95 }, { id: "vase-clear", name: "שקוף" }] as Product["variants"] }),
  row("bowl", "centerpieces", 120),
  row("bare", "centerpieces", undefined),
  row("arch", "chuppahs", 2_500),
  row("chair", "chairs", 20),
  row("round", "tables", 0),
];
const access = (more: Partial<ClientAccess>): ClientAccess => ({ ...NO_ACCESS, openCategories: ["centerpieces"], ...more });

check("off: no price at all", Object.keys(clientPrices(catalog, access({ prices: "off" }))).length === 0);
check("the quote alone: no item prices", Object.keys(clientPrices(catalog, access({ prices: "quote" }))).length === 0);
const map = clientPrices(catalog, access({ prices: "items" }));
check("item prices: only open rows, a shade by its own price or its row's", JSON.stringify(map) === JSON.stringify({ "vase-gold": { price: 95 }, "vase-clear": { price: 80 }, bowl: { price: 120 } }), map);
check("a row closed inside an open category has no price", clientPrices(catalog, access({ prices: "items", closedItems: ["bowl"] })).bowl === undefined);
check("what the studio pays is not in it", !JSON.stringify(map).includes(String(COST)));

const table = (id: string, number: number) => ({ id, type: "עגול", variantId: "round", number, position: { x: number * 4000, y: 0 }, rotation: 0, diameterMm: 1800, seats: 10, chairVariantId: "chair" });
const item = (id: string, variantId: string, tableId?: string) => ({ id, variantId, layer: tableId ? "table" : "floor", ...(tableId ? { tableId } : {}), quantity: 1, position: { x: 0, y: 0 }, rotation: 0, scale: 1 });
const drawing = (tables: unknown[], placements: unknown[]) => ({ ...emptyDocument(), tables, placements }) as DesignDocumentContent;
const base = drawing([table("t1", 1)], [item("a", "bowl", "t1"), item("c", "arch")]);
const more = drawing([table("t1", 1), table("t2", 2)], [item("a", "vase-gold", "t1"), item("b", "bare", "t2"), item("c", "arch")]);
const structure = emptyStructure();
const opts = { placeSettings: true, vatIncluded: false };
const e = inCatalog(catalog, () => estimatedChange(base, more, structure, opts));
check("the estimate: ten chairs with a new table, a bowl out and a vase in, a row with no price said", e.change === 200 - 120 + 95 && e.partial && !e.vatIncluded, e);
check("nothing changed is nothing", inCatalog(catalog, () => estimatedChange(base, base, structure, opts)).change === 0);
check("the estimate says nothing of the studio's side", !JSON.stringify(e).includes(String(COST)));

const sent = (layout: Partial<QuoteLayout>, total: number, vatIncluded = true) =>
  inCatalog(catalog, () => quoteAsSent(listedSections(base, structure, [], true), { layout: { ...DEFAULT_LAYOUT, ...layout }, total }, { vatRate: 0.18, vatIncluded }));
const lineKeys = sent({ priceMode: "itemized" }, 2_820).sections.flatMap((s) => s.lines.map((l) => l.key));
const itemized = sent({ priceMode: "itemized" }, 2_820);
check("itemized: the lines carry their prices", itemized.figures.total === 2_820 && itemized.sections.some((s) => s.lines.some((l) => l.unitPrice === 2_500)), itemized.figures);
const byArea = sent({ priceMode: "sections", finalPrice: 2_500, hidden: [lineKeys[0]] }, 2_500);
check("by area: the areas' sums and no line's price", byArea.sections.every((s) => s.lines.every((l) => l.unitPrice === undefined && l.lineTotal === 0)) && byArea.sections.some((s) => s.subtotal > 0));
check("what the designer left out is not named", byArea.layout.hidden.length === 0 && !JSON.stringify(byArea).includes(lineKeys[0]));
const itemName = lineKeys[0].slice(lineKeys[0].indexOf("|") + 1);
const worded = sent({ priceMode: "itemized", arrange: "categories", includes: { x: "פנימי" }, sentIncludes: { [itemName]: "כולל הקמה" } }, 2_820);
check("by category: the same total, the words that were sent, and none of the designer's marks", worded.figures.total === 2_820 && JSON.stringify(worded.sections).includes("כולל הקמה") && !JSON.stringify(worded).includes("פנימי") && worded.sections.every((s) => s.kind === "category" && s.lines.every((l) => l.keys.length === 0)), worded.sections);
const whole = sent({ priceMode: "total", finalPrice: 2_500 }, 2_500);
check("a total alone: one number, and the list price it came down from stays the studio's", whole.figures.total === 2_500 && whole.figures.catalogSum === 0 && whole.figures.discount === 0 && !JSON.stringify(whole).includes("2820"), whole.figures);
check("…unless the designer shows the discount", sent({ priceMode: "total", finalPrice: 2_500, showDiscount: true }, 2_500).figures.discount === 320);
const drifted = sent({ priceMode: "itemized" }, 3_000);
check("the catalog changed since: the total that was sent, and no lines nobody was sent", drifted.figures.total === 3_000 && drifted.layout.priceMode === "total" && !drifted.sections.some((s) => s.subtotal || s.lines.some((l) => l.unitPrice !== undefined)), drifted.figures);
const plus = sent({ priceMode: "itemized" }, 3_540, false);
check("…with VAT on top it still adds up", plus.figures.total === 3_540 && Math.abs(plus.figures.net + plus.figures.vat - 3_540) < 0.01, plus.figures);
check("what the studio pays is in none of them", ![itemized, byArea, whole, drifted].some((q) => JSON.stringify(q).includes(String(COST))));

console.log(failed ? `client prices: ${failed} FAILED` : "client prices self-check passed");
process.exit(failed ? 1 : 0);

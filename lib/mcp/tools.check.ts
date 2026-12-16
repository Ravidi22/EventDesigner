// npm run check:mcp-tools — what an AI app is shown and may call at /api/mcp (EVE-117 step 3), and
// that ONLY that route can make a request act as someone's AI connection.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import type { Product } from "@/lib/catalog/types";
import { AI_SCOPES } from "@/lib/auth/oauth";
import { categoriesFor, cm, searchProducts, summarize } from "./catalog-view";
import { TOOL_SCOPES } from "./tools";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

// ── the registry ──
assert(Object.values(TOOL_SCOPES).every((s) => (AI_SCOPES as readonly string[]).includes(s)), "every tool needs a scope a connection can hold");
assert(TOOL_SCOPES.list_categories === "catalog:read" && TOOL_SCOPES.search_catalog === "catalog:read", "the read tools need catalog:read");
assert(Object.keys(TOOL_SCOPES).every((n) => /^[a-z_]+$/.test(n)), "tool names are snake_case");

// ── categories ──
const studio = categoriesFor(false);
const supplier = categoriesFor(true);
const tables = studio.find((c) => c.id === "tables");
assert(!!tables && tables.creatable && tables.defaultHeightCm === 75 && tables.fields.some((f) => f.key === "seats"), "tables: creatable, 75 cm by default, a seats field");
assert(studio.some((c) => !c.creatable), "a studio sees its built-in categories as not creatable");
assert(supplier.length >= studio.length && supplier.every((c) => c.creatable), "a supplier may create in every category");
assert(studio.every((c) => c.label && c.group), "every category has a Hebrew label and group");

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
const s = summarize(product({}), true);
assert(s.sizeCm.width === 40 && s.sizeCm.depth === 45 && s.sizeCm.height === 92 && s.sizeCm.diameter === undefined, "sizes are shown in cm, absent ones left out");
assert(s.price === 25 && s.costPrice === 9 && s.priceUnit === "unit", "price and cost, per unit");
assert(summarize(product({}), false).costPrice === undefined, "no cost price for a role that does not see money");
assert(s.shades.length === 1 && s.shades[0].name === "זהב", "archived shades are left out");
assert(cm(1234) === 123.4 && cm(undefined) === undefined, "mm → cm to one decimal");

const list = [
  product({}),
  product({ id: "p2", name: "שולחן עגול", category: "tables", dimensions: { diameterMm: 1800, heightMm: 750 }, variants: [] }),
  product({ id: "p3", name: "כיסא ישן", archived: true }),
];
assert(searchProducts(list, "כיסא", undefined).map((p) => p.id).join() === "p1", "words match the name; archived rows are left out");
assert(searchProducts(list, "זהב", undefined).map((p) => p.id).join() === "p1", "…or a shade");
assert(searchProducts(list, undefined, "tables").map((p) => p.id).join() === "p2", "a category narrows");
assert(searchProducts(list, "  ", undefined).length === 2, "an empty query is everything live");
assert(searchProducts(list, "שולחן כיסא", undefined).length === 0, "every word must match");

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

console.log("mcp tools self-check passed");

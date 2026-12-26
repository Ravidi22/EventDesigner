// npm run check:product-copy — the self-check of ./product-copy.ts, kept beside it so it never ships in the browser bundle.
//
// EVE-196: the studio's "שכפול" (the rail, opened in the drawer as a new row) copied `...p` whole, so a
// row counted 40 made a copy counted 40, and procurement counted 80 on the shelf; it also kept the
// original's visibility (a public row's copy public at once) and its marketplace source. The catalog's
// own "שכפול" cleared those. Both now build the copy with ONE helper, and the second half of this
// check holds the screens to it.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type Product } from "./types";
import { productCopy } from "./product-copy";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};

const original: Product = {
  id: "row-1",
  name: "כיסא קיאווארי",
  category: "chairs",
  layer: "floor",
  dimensions: { widthMm: 400, depthMm: 400, heightMm: 900 },
  categoryFields: { seats: 1 },
  styleTags: ["קלאסי"],
  unitPrice: 25,
  costPrice: 9,
  supplierId: "supplier-1",
  stockKind: "owned",
  stockQty: 40,
  visibility: "public",
  sourceProductId: "their-row",
  sourceOrgId: "their-org",
  defaultChair: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-02-01T00:00:00.000Z",
  variants: [
    { id: "v-gold", name: "זהב", swatch: "#c9a227" },
    { id: "v-white", name: "לבן", swatch: "#ffffff", unitPrice: 27 },
  ],
  appearance: {
    shape: "rect",
    content: "none",
    symbol: false,
    shadeFinishes: { "v-gold": { item: { colour: "#c9a227" } }, "row-1": { item: { colour: "#000000" } } },
  },
} as Product;
const before = JSON.stringify(original);

let n = 0;
const newId = () => `new-${++n}`;

console.log("a copy is a NEW row of the business's own (EVE-196)");
const copy = productCopy(original, "copy-1", newId);
assert(copy.id === "copy-1" && copy.name === "כיסא קיאווארי (עותק)", "the copy takes the id it is given and is named as a copy");
assert(copy.stockQty === undefined, "a row counted 40 makes a copy that is NOT counted (procurement would have counted 80)");
assert(copy.visibility === undefined, "…private until published: a public row's copy is not public at once");
assert(copy.sourceProductId === undefined && copy.sourceOrgId === undefined, "…and no marketplace copy: no source to offer a price from");
assert(copy.defaultChair === undefined && copy.builtIn === undefined, "…and neither the default chair nor a built-in (both derived on read, for the original)");
assert(copy.createdAt === undefined && copy.updatedAt === undefined, "…and with no dates of its own until the server's list comes back");
assert(
  copy.variants.length === 2 && copy.variants.every((v, i) => v.id !== original.variants[i].id && v.name === original.variants[i].name) && copy.variants[1].unitPrice === 27,
  "every shade gets a fresh id and keeps the rest of itself",
);
assert(
  copy.unitPrice === 25 && copy.costPrice === 9 && copy.supplierId === "supplier-1" && copy.stockKind === "owned" && copy.categoryFields.seats === 1 && copy.styleTags[0] === "קלאסי",
  "the price, the cost, the supplier and the stock KIND are kept: the copy is still bought and owned the same way",
);
const finishes = copy.appearance?.shadeFinishes ?? {};
assert(
  finishes[copy.variants[0].id]?.item?.colour === "#c9a227" && !("v-gold" in finishes),
  "a shade's finish follows the shade's new id (DECIDE 29): the copy's gold chair keeps its gold",
);
assert(finishes["copy-1"]?.item?.colour === "#000000" && !("row-1" in finishes), "…and one keyed by the row itself (a variantless row's shade) follows the copy's id");
assert(JSON.stringify(original) === before, "the original is not touched");
assert(copy.variants !== original.variants && copy.categoryFields === original.categoryFields, "the shade list is a new one (a copy never aliases the original's variants)");

const unsaved = productCopy(original, "", newId);
assert(unsaved.id === "" && unsaved.stockQty === undefined && unsaved.visibility === undefined, "with no id yet (the studio's drawer mints it at the save) it is cleared the same way");
assert(!("" in (unsaved.appearance?.shadeFinishes ?? {})) && !("row-1" in (unsaved.appearance?.shadeFinishes ?? {})), "…and a finish keyed by the row itself has no id to follow, so it goes (as the studio's copy did before)");
assert(productCopy({ ...original, appearance: undefined }, "copy-2", newId).appearance === undefined, "a row with no appearance makes a copy with none");

// ── The screens build it with the helper, never by hand ──────────────────────────────────────────
console.log("both duplicates build the copy with productCopy");
const root = join(__dirname, "..", "..");
/** The source without its comments, so a call named only in a comment is no call. Rough (a `//` inside
 *  a string goes too), which is fine for what is asked of it here. */
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
for (const file of ["app/(app)/catalog/catalog-screen.tsx", "app/(app)/studio/studio-screen.tsx"]) {
  const text = code(readFileSync(join(root, file), "utf8"));
  assert(/\bproductCopy\(/.test(text), `${file} calls productCopy (in code, not only in a comment)`);
  // A copy by hand re-ids the shades itself: that line is the helper's alone.
  assert(!/variants\.map\(\(v\) => \(\{ \.\.\.v, id:/.test(text), `${file} re-ids no shade by hand`);
}
// …and nothing, anywhere, makes a copy some other way (#147 review): a spread of the helper's copy
// exists only to lay fields back over it (`{ ...productCopy(p, "", uid), stockQty: p.stockQty }`), and
// a row named "(עותק)" is a copy, so the suffix is the helper's alone: a third "שכפול" that builds its
// own copy fails here too.
const sources = (dir: string): string[] =>
  (readdirSync(join(root, dir), { recursive: true }) as string[]).filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => join(dir, f).replace(/\\/g, "/"));
const HELPER = "lib/catalog/product-copy.ts";
const SELF = "lib/catalog/product-copy.check.ts";
const scanned = ["app", "lib", "components"].flatMap(sources).filter((f) => f !== SELF);
const spreads = scanned.filter((f) => /\.\.\.\s*productCopy\s*\(/.test(code(readFileSync(join(root, f), "utf8"))));
assert(spreads.length === 0, `no file spreads productCopy's copy to lay fields over it (got ${spreads.join(", ")})`);
const suffixed = scanned.filter((f) => f !== HELPER && readFileSync(join(root, f), "utf8").includes("(עותק)"));
assert(suffixed.length === 0, `only ${HELPER} names a copy "(עותק)" (got ${suffixed.join(", ")})`);
assert(scanned.includes(HELPER) && scanned.length > 100, `the scan reads the app (${scanned.length} files)`);

console.log("product-copy self-check passed");

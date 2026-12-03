// npm run check:product-viewer — the self-check of ./product-viewer-key.ts, kept beside it so it never
// ships in the browser bundle (EVE-54).
import type { Product } from "@/lib/catalog/types";
import { productViewerKey, shownShade } from "./product-viewer-key";

const assert = (cond: unknown, msg: string) => {
  if (!cond) {
    console.error(`check:product-viewer FAILED — ${msg}`);
    process.exit(1);
  }
};

const row: Product = {
  id: "p1",
  name: "שנדליר מריה תרזה",
  category: "chandeliers",
  layer: "ceiling",
  dimensions: { diameterMm: 900, heightMm: 1100 },
  categoryFields: { arms: 8 },
  styleTags: [],
  variants: [
    { id: "v-gold", name: "זהב", swatch: "#d9b65a", unitPrice: 1200 },
    { id: "v-silver", name: "כסף", swatch: "#c9ccd3" },
  ],
  unitPrice: 1500,
  costPrice: 600,
  supplierId: "s1",
} as Product;

// What the room is not built from — the price, the cost, the supplier, a shade's price — names no other room.
const priced = { ...row, unitPrice: 9999, costPrice: 1, supplierId: "s2", variants: row.variants.map((v) => ({ ...v, unitPrice: 5 })) } as Product;
assert(productViewerKey(row, "v-gold") === productViewerKey(priced, "v-gold"), "a price, a cost or a supplier changed the key");
const unpriced = { ...row, unitPrice: undefined, costPrice: undefined, supplierId: undefined } as Product;
assert(productViewerKey(row, "v-gold") === productViewerKey(unpriced, "v-gold"), "dropping the price changed the key");

// The shade is what the room is drawn in.
assert(productViewerKey(row, "v-gold") !== productViewerKey(row, "v-silver"), "two shades gave one key");
assert(productViewerKey(row, undefined) !== productViewerKey(row, "v-gold"), "no shade and a shade gave one key");

// Another row is another room, even drawn alike (the id travels into the build).
assert(productViewerKey(row, "v-gold") !== productViewerKey({ ...row, id: "p2" }, "v-gold"), "two rows gave one key");
// …and a change to its drawing is another room too.
assert(productViewerKey(row, "v-gold") !== productViewerKey({ ...row, dimensions: { diameterMm: 600, heightMm: 1100 } }, "v-gold"), "a new size kept the key");

// The shade shown: the one picked while it is still a live shade of the row, else the row's first.
const live = [{ id: "v-gold" }, { id: "v-silver" }];
assert(shownShade("v-silver", live) === "v-silver", "a live picked shade is shown");
assert(shownShade(undefined, live) === "v-gold", "nothing picked: the first live shade");
assert(shownShade("v-gone", live) === "v-gold", "a picked shade no longer live (archived, deleted): back to the first");
assert(shownShade("v-gone", []) === undefined, "no live shades: none");

console.log("check:product-viewer — ok");

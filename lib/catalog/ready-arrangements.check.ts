// npm run check:ready-arrangements — the self-check of ./ready-arrangements.ts, kept beside it so it never ships in the browser bundle.
import { resolveFootprint } from "@/lib/studio/footprint";
import { flowerBuild, STALKED } from "@/lib/scene/flowers";
import { CATEGORY_BY_ID } from "./categories";
import { plantOfLine } from "./flower-library";
import { flowerDrawSpecOf } from "./flower-spec";
import { productProblem } from "./product-values";
import { READY_ARRANGEMENTS, READY_PLACES, readyProduct } from "./ready-arrangements";
import { stemCount } from "./flowers";
import type { Product } from "./types";

const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    console.error("FAIL", msg);
    process.exit(1);
  }
};
const blank: Product = { id: "", name: "", category: "flower-arrangements", layer: "table", dimensions: {}, categoryFields: {}, styleTags: [], variants: [], unitPrice: 120 } as unknown as Product;
assert(!!CATEGORY_BY_ID[blank.category], "the category stands");
assert(new Set(READY_ARRANGEMENTS.map((r) => r.key)).size === READY_ARRANGEMENTS.length, "each has its own key");
for (const place of READY_PLACES) assert(READY_ARRANGEMENTS.some((r) => r.place === place.id), `${place.label} has an arrangement`);

for (const r of READY_ARRANGEMENTS) {
  let n = 0;
  const p = readyProduct(r, blank, () => `x${n++}`);
  const say = (m: string) => `${r.key}: ${m}`;
  assert(productProblem(p) === null, say(`can be saved as it is (${productProblem(p)})`));
  assert(p.unitPrice === 120 && p.category === blank.category && p.id === "", say("the studio's own price and the row's identity are left alone"));
  assert((p.flowers ?? []).length === r.flowers.length && (p.flowers ?? []).every((l) => !!plantOfLine(l)), say("every flower is one the library knows"));
  assert(stemCount(p.flowers ?? []) === r.flowers.reduce((s, [, q]) => s + q, 0), say("its stems are its spec's, for the packing list and the quote"));
  const ids = [...(p.flowers ?? []), ...p.variants].map((v) => v.id);
  assert(new Set(ids).size === ids.length, say("no two of its rows share an id"));
  assert(!/[—–]/.test(r.name + r.hint), say("no dash in its words"));
  if (r.arrangement?.branches) assert((p.flowers ?? []).some((l) => STALKED.has(plantOfLine(l)?.id ?? "")), say("says its branches stand up, so it has branches"));
  // It builds, in each of its shades, within what one arrangement may cost the room.
  const spec = flowerDrawSpecOf(p, resolveFootprint(p), p.variants[0].swatch);
  assert(!!spec, say("is drawn as flowers"));
  const build = flowerBuild(spec!, p.dimensions.heightMm!, { type: "flowers" });
  assert(build.instanced.length > 50 && build.instanced.length <= 800, say(`is full, and not too much (${build.instanced.length})`));
}
console.log("ready arrangements ok");

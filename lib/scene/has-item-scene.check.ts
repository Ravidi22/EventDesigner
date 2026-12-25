// npm run check:has-item-scene — the self-check of ./has-item-scene.ts, kept beside it so it never ships in the browser bundle (EVE-54).
// The predicate is cheap and never imports the builder; this file is where it is held to what the builder really draws.
import { CATEGORIES } from "@/lib/catalog/categories";
import type { Product } from "@/lib/catalog/types";
import { emptyDocument } from "@/lib/design-document/types";
import { buildScene } from "./build";
import { ITEM_SCENE_SETTINGS, itemPlan, itemScene } from "./item-scene";
import { dependsOnRows, hasItemScene } from "./has-item-scene";

const failures: string[] = [];
const assert = (cond: unknown, msg: string) => {
  if (!cond) failures.push(msg);
};

const sample = (categoryId: string, over: Partial<Product> = {}): Product => {
  const c = CATEGORIES.find((x) => x.id === categoryId)!;
  return {
    id: `chk-${categoryId}`,
    name: `chk ${categoryId}`,
    category: categoryId,
    layer: c.defaultLayer,
    dimensions: { widthMm: 600, depthMm: 600, heightMm: c.defaultHeightMm ?? 750 },
    categoryFields: {},
    styleTags: [],
    variants: [],
    ...over,
  };
};

/** Does the one-item room hold more than the bare room on the same plan? */
const draws = (p: Product): boolean => {
  const plan = itemPlan(p);
  const empty = buildScene({ doc: emptyDocument(), plan, structure: plan.structure, settings: ITEM_SCENE_SETTINGS, author: true, railingAboveMm: null });
  return itemScene(p).scene.nodes.length > empty.nodes.length;
};

// Rows the product DELIBERATELY gives no 3D although the one-item room puts a stand-in body on the
// floor for them: they hang on a rail or over a table, so the pane shows a rail-less lump, not the
// product (the editor has no 3D tab for a stretch row either). The predicate says false; the builder
// is asserted to still draw a stand-in, so a day it stops, this list is the thing to shrink.
// (A set with no pieces is here; one WITH pieces is one place on a cloth — check:scene-setting-pieces.)
const NO_3D_BY_DESIGN = new Set(["tablecloths", "place-settings", "sails", "ceiling-drapes", "curtains", "curtain-rods"]);

for (const c of CATEGORIES) {
  const p = sample(c.id);
  if (NO_3D_BY_DESIGN.has(c.id)) {
    assert(hasItemScene(p) === false, `category "${c.id}" is a rail/cloth row: no 3D by design`);
    // …while the builder still puts a stand-in on the floor: the day it stops, drop it from the list.
    assert(draws(p), `category "${c.id}": the builder no longer draws a stand-in — take it off NO_3D_BY_DESIGN`);
    continue;
  }
  const want = draws(p);
  const got = hasItemScene(p);
  assert(got === want, `category "${c.id}": hasItemScene ${got}, the builder ${want ? "draws" : "draws nothing"}`);
}

// A sized row with no dimensions draws nothing.
{
  const p = sample("sofas", { dimensions: { heightMm: 750 } });
  assert(hasItemScene(p) === false, "a row with no size has no 3D");
  assert(hasItemScene({ ...p, dimensions: { heightMm: 750, widthMm: 600 } }) === false, "a row with a width and no depth has no 3D");
  assert(hasItemScene({ ...p, dimensions: { heightMm: 750, diameterMm: 600 } }) === true, "a round row with a diameter has a 3D");
}

// An arrangement standing in a vessel: the catalog builds with the vase's row, the market (no catalog) does not.
{
  const p = sample("flower-arrangements", { categoryFields: { vessel: "some-vase" } });
  assert(dependsOnRows(p), "a vessel is a row dependency");
  assert(hasItemScene(p) === true, "an arrangement in a vessel has a 3D in the catalog");
  assert(hasItemScene(p, "catalog") === true, "…explicitly in the catalog");
  assert(hasItemScene(p, "market") === false, "…but not in the market, which cannot resolve the vase");
  const plain = sample("flower-arrangements");
  assert(!dependsOnRows(plain), "a plain arrangement depends on no row");
  assert(hasItemScene(plain, "market") === true, "a plain arrangement has a 3D in the market");
  const aisle = sample("aisles");
  assert(dependsOnRows(aisle), "an aisle depends on its piece's row");
  assert(hasItemScene(aisle, "market") === false, "an aisle has no 3D in the market");
  const lined = sample("aisles", { categoryFields: { piece: "some-piece" } });
  assert(hasItemScene(lined, "catalog") === true, "an aisle with a piece has a 3D in the catalog");
  assert(hasItemScene(lined, "market") === false, "…and none in the market");
}

// A composite has no scene of its own (the composite editor builds the arrangement).
{
  const p = sample("composites", {
    composition: { tables: [], placements: [] } as unknown as NonNullable<Product["composition"]>,
  });
  assert(dependsOnRows(p), "a composition depends on rows");
  assert(hasItemScene(p, "catalog") === false && hasItemScene(p, "market") === false, "a composite has no item 3D");
}

if (failures.length) {
  console.error(`check:has-item-scene FAILED —\n  ${failures.join("\n  ")}`);
  process.exit(1);
}
console.log(`check:has-item-scene OK — ${CATEGORIES.length} categories held to the builder`);

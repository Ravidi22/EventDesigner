// Run: npm run check:model-vessel
import assert from "node:assert/strict";
import { cleanPart } from "./item-model";
import { modelVesselOf } from "./model-vessel";
import { vesselBaseShare, vesselRimShare } from "@/lib/scene/items";
import type { Product } from "./types";

const vase = (parts: unknown[], category = "vases"): Product => ({
  id: "v", name: "אגרטל", category, layer: "table", categoryFields: {}, styleTags: [], visibility: "private", variants: [],
  dimensions: { heightMm: 400, diameterMm: 200 },
  appearance: { shape: "circle", content: "none", model: { sizeCm: { width: 20, depth: 20, height: 40 }, parts: parts.map((p) => cleanPart(p)!) } },
});
const near = (a: number | undefined, b: number) => assert.ok(a !== undefined && Math.abs(a - b) < 0.011, `${a} ≈ ${b}`);

const open = vase([{ shape: "turned", material: "glass-clear", profile: [[0, 0], [6, 0], [10, 20], [5, 40]] }]);
const v = modelVesselOf(open)!;
near(v.rim, 0.9);
near(v.base, 0.6);
assert.ok(v.glass && v.inner && v.inner[0][1] === 1, "an open wall is a mouth at its top");
near(vesselRimShare(open), 0.9);
near(vesselBaseShare(open, 200, 200, 400), 0.6);

// The mouth is the body's, under handles that reach above it.
const handled = modelVesselOf(vase([{ shape: "turned", profile: [[8, 0], [10, 30]] }, { shape: "rod", points: [[10, 0, 20], [10, 0, 40]], thickness: 1 }]))!;
near(handled.rim, 0.75 - 0.075);
// A line that comes back down is its inside, as it was drawn.
near(modelVesselOf(vase([{ shape: "turned", profile: [[0, 0], [10, 0], [10, 40], [7, 40], [7, 10], [0, 10]] }]))!.inner!.at(-1)![1], 0.25);
// A closed top is stood on.
const plinth = modelVesselOf(vase([{ shape: "turned", profile: [[0, 0], [10, 0], [10, 40], [0, 40]] }]))!;
assert.ok(plinth.rim === 1 && !plinth.inner);
assert.equal(modelVesselOf(vase([{ shape: "turned", profile: [[8, 0], [10, 40]] }], "lamps")), undefined);
assert.equal(modelVesselOf({ ...open, appearance: { shape: "circle", content: "none" } }), undefined, "a vase of Eve's own reads as it did");
console.log("model-vessel: ok");

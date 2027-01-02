// Self-check for a design made of parts (lib/catalog/item-model.ts, lib/scene/model-body.ts,
// lib/mcp/tools-models.ts). Run: npm run check:item-model
import assert from "node:assert/strict";
import { MODEL_CATEGORIES, MODEL_SOLIDS_MAX, MODEL_TRIANGLES_MAX, cleanModel, cleanPart, modelBox, modelFrom, type ItemModel, type P3 } from "@/lib/catalog/item-model";
import { CATEGORY_BY_ID } from "@/lib/catalog/categories";
import type { Product } from "@/lib/catalog/types";
import { FLUTED_LAMP } from "@/lib/catalog/item-model.sample";
import { MODEL_PART, modelRefusal, modelSizeOf } from "@/lib/mcp/tools-models";
import { bodyGeometry } from "@/components/scene/scene-geometry";
import { itemScene } from "./item-scene";
import type { BodyNode } from "./types";

const lamp: Product = {
  id: "2ffe38c2-8de4-40e1-89d7-aaacbde895f8", name: "מנורה", category: "lamps", layer: "table", dimensions: { heightMm: 730, diameterMm: 350 }, categoryFields: {}, styleTags: [],
  variants: [{ id: "0e4aad88-e050-4b9c-b109-296aeb6c994c", name: "שמנת", swatch: "#ede6da" }], appearance: { shape: "circle", content: "none" }, visibility: "private",
};
const sizeCm = { width: 35, depth: 35, height: 73 };
const near = (a: number, b: number, tol: number, what: string) => assert(Math.abs(a - b) <= tol, `${what}: ${a} is not ${b}`);

// ── the lamp of the photograph: read, measured, stored and read back ──
for (const p of FLUTED_LAMP) assert(MODEL_PART.safeParse(p).success, `the tool's own schema takes ${JSON.stringify(p).slice(0, 80)}`);
const read = modelFrom(FLUTED_LAMP, sizeCm);
if ("error" in read) throw new Error(read.error);
near(read.measuredCm.height, 73, 0.01, "its height");
near(read.measuredCm.width, 35, 0.7, "its width");
assert.deepEqual(cleanModel(JSON.parse(JSON.stringify(read.model))), read.model, "what is stored is what is read back");
assert.deepEqual(modelSizeOf(lamp), sizeCm, "a product's size, as the design is held to");

// ── a design must be the product, standing where it stands ──
const wrong = (parts: unknown[], word: RegExp, what: string) => {
  const r = modelFrom(parts, sizeCm);
  assert("error" in r && word.test(r.error), `${what}: ${JSON.stringify(r).slice(0, 160)}`);
};
const drum = (h: number, r = 17.5, at?: P3) => ({ shape: "turned", profile: [[r, 0], [r, h]], ...(at ? { at } : {}) });
wrong([drum(60)], /הגובה בעיצוב 60 ס״מ ובקטלוג 73/, "too short is refused with both numbers");
wrong([drum(73, 20)], /הרוחב/, "too wide is refused");
wrong([drum(53, 17.5, [0, 0, 20])], /מרחף/, "floating is refused");
wrong([drum(83, 17.5, [0, 0, -10])], /מתחת/, "through the floor is refused");
wrong([drum(73, 17.5, [5, 0, 0])], /ממורכז/, "off its middle is refused");
wrong([], /אף חלק/, "nothing is refused");
wrong([drum(73), { shape: "ball" }], /חלק 2/, "a part that lacks its measure is named");
wrong([drum(73), { shape: "ball", radius: 1, at: [0, 0, 30], repeat: [{ count: 200, around: true }, { count: 10, step: [0, 0, 1] }] }], new RegExp(String(MODEL_SOLIDS_MAX)), "too many copies are refused");
wrong([drum(73), { shape: "ball", radius: 5, at: [0, 0, 30], repeat: [{ count: 30, around: true }] }], new RegExp(String(MODEL_TRIANGLES_MAX)), "too many triangles are refused");

// ── what is stored is never trusted ──
assert(!cleanPart({ shape: "ball", radius: Number.NaN }) && !cleanPart({ shape: "ball", radius: 1, colour: "url(x)" }) && !cleanPart({ shape: "mesh", url: "https://x" }) && !cleanPart({ shape: "ball", radius: 1, material: "gold" }), "a part that is not one is none");
assert(cleanModel({ sizeCm, parts: "x" }) === undefined && cleanModel(null) === undefined && cleanModel({ sizeCm, parts: [] }) === undefined, "a model that is not one is none");
assert(cleanModel({ sizeCm, parts: [{ shape: "ball", radius: 5, repeat: [{ count: 200, around: true }, { count: 200, around: true }] }] }) === undefined, "a stored model too heavy for a room is none");
assert.deepEqual(Object.keys(cleanPart({ shape: "ball", radius: 1, url: "x", onClick: "y" })!).sort(), ["radius", "shape"], "a key it does not know is dropped");

// ── copies ──
const beads = modelBox([{ shape: "ball", radius: 1, at: [10, 0, 5], repeat: [{ count: 3, step: [0, 2, 0] }, { count: 4, around: true }] }]);
near(beads.max[0], 11, 1e-6, "a row turned round stands on every side, right");
near(beads.min[0], -11, 1e-6, "…and left");
near(beads.min[1], -11, 1e-6, "…and behind");
const square = modelBox([{ shape: "turned", profile: [[5, 0], [5, 1]], sides: 4 }]);
near(square.max[0], 5, 1e-6, "a square foot's radius is to the middle of its side");

// ── the room ──
const bodyOf = (p: Product): BodyNode => {
  const nodes = itemScene(p).scene.nodes.filter((n): n is BodyNode => n.kind === "body" && n.tag.type === "item");
  assert(nodes.length === 1, `one body (${nodes.length})`);
  return nodes[0];
};
/** The box the viewer really draws, in mm. */
const drawn = (body: BodyNode) => {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  let triangles = 0;
  for (const { geometry: g } of bodyGeometry(body)) {
    g.computeBoundingBox();
    const b = g.boundingBox!;
    [b.min.x, b.min.z, b.min.y].forEach((v, i) => (lo[i] = Math.min(lo[i], v * 1000)));
    [b.max.x, b.max.z, b.max.y].forEach((v, i) => (hi[i] = Math.max(hi[i], v * 1000)));
    triangles += (g.index?.count ?? g.getAttribute("position").count) / 3;
    g.dispose();
  }
  return { w: hi[0] - lo[0], d: hi[1] - lo[1], h: hi[2], floor: lo[2], triangles };
};
const withModel = (p: Product, model: ItemModel): Product => ({ ...p, appearance: { ...p.appearance!, model } });
const designed = withModel(lamp, read.model);
const body = bodyOf(designed);
assert(body.parts.length === read.solids, "every copy is a solid of the room");
const box = drawn(body);
near(box.h, 730, 1.5, "the room draws it 73 cm high");
near(box.w, 350, 8, "…and 35 cm wide");
near(box.floor, 0, 1, "…standing on its floor");
assert(box.triangles <= read.triangles * 1.1 && box.triangles >= read.triangles * 0.5, `the triangles counted are the triangles drawn (${read.triangles}, ${Math.round(box.triangles)})`);

// Resized later, it is its new size; without its model it is the category's lamp; another category's row ignores one.
const big = drawn(bodyOf({ ...designed, dimensions: { heightMm: 1460, diameterMm: 700 } }));
near(big.h, 1460, 3, "a resized row scales its design");
near(big.w, 700, 16, "…on the plan too");
assert(bodyOf(lamp).parts.length < 10, "a row with no model keeps its picture");
assert(modelRefusal(lamp) === null && /כיסאות/.test(modelRefusal({ ...lamp, category: "chairs" }) ?? "") && !!modelRefusal({ ...lamp, archived: true }) && !!modelRefusal({ ...lamp, dimensions: { heightMm: 0, diameterMm: 350 } }), "a chair, an archived row and one with no height take none");
assert([...MODEL_CATEGORIES].every((c) => CATEGORY_BY_ID[c]), "every category named exists");

// A centrepiece and a game table stand as their designs — a centrepiece hung from the ceiling too, never as a cloud of flowers.
for (const [category, layer] of [["centerpieces", "table"], ["centerpieces", "ceiling"], ["game-tables", "floor"]] as const) {
  const own = { ...designed, category, layer };
  assert(modelRefusal(own) === null, `${category}: takes a design`);
  const parts = bodyOf(own).parts.filter((p) => p.piece?.startsWith("model:"));
  assert(parts.length === read.solids, `${category} on ${layer}: drawn from its parts (${parts.length} of ${read.solids})`);
}

// Every solid, turned and moved, drawn where it was measured.
for (const part of [
  { shape: "box", size: [10, 4, 6], at: [5, 3, 2], turn: 30 },
  { shape: "turned", profile: [[5, 0], [3, 4]], sides: 4, at: [2, 1, 1], turn: 30 },
  { shape: "turned", profile: [[5, 0], [3, 4]], sides: 6, at: [6, 1, 1], repeat: [{ count: 3, around: true }] },
  { shape: "ring", radius: 6, thickness: 1, at: [0, 0, 8] },
  { shape: "ball", radius: 3, at: [4, 4, 4] },
  { shape: "rod", points: [[0, 0, 0], [6, 0, 6]], thickness: 1, turn: 40, at: [1, 2, 3] },
  { shape: "plate", outline: [[0, 0], [8, 0], [8, 5]], thickness: 1, turn: 25, at: [2, 0, 1] },
  { shape: "plate", outline: [[0, 0], [8, 0], [8, 5]], thickness: 1, upright: true, turn: 25, at: [2, 0, 1] },
] as unknown[]) {
  const p = cleanPart(part)!;
  const m = modelBox([p]);
  // Held at 1:1: the product is whatever size the model says it was designed at.
  const got = drawn(bodyOf(withModel({ ...lamp, dimensions: { heightMm: 730, diameterMm: 350 } }, { sizeCm, parts: [p] })));
  const what = JSON.stringify(part);
  near(got.w, (m.max[0] - m.min[0]) * 10, 5, `width of ${what}`);
  near(got.d, (m.max[1] - m.min[1]) * 10, 5, `depth of ${what}`);
  near(got.h, m.max[2] * 10, 5, `top of ${what}`);
  near(got.floor, m.min[2] * 10, 5, `bottom of ${what}`);
}

console.log("item-model: all checks passed");

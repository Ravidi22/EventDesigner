// Self-check for a design made of parts (lib/catalog/item-model.ts, lib/scene/model-body.ts,
// lib/mcp/tools-models.ts). Run: npm run check:item-model
import assert from "node:assert/strict";
import { CHAIR_TRIANGLES_MAX, MODEL_CATEGORIES, MODEL_SOLIDS_MAX, MODEL_TRIANGLES_MAX, cleanModel, cleanPart, modelBox, modelFrom, type ItemModel, type ModelPart, type P3 } from "@/lib/catalog/item-model";
import { CATEGORY_BY_ID } from "@/lib/catalog/categories";
import type { Product } from "@/lib/catalog/types";
import { FLUTED_LAMP, QUILTED_CHAIR } from "@/lib/catalog/item-model.sample";
import { MODEL_PART, modelRefusal, modelSizeOf } from "@/lib/mcp/tools-models";
import { maskField } from "@/components/scene/craft-mask";
import { scrollField } from "@/components/scene/craft-scroll";
import { bodyGeometry, partGeometry } from "@/components/scene/scene-geometry";
import { softGrid } from "@/lib/catalog/soft-shapes";
import { primeCatalog } from "@/lib/catalog/storage";
import type { DesignDocumentContent } from "@/lib/design-document/types";
import { SceneCollector } from "./collect";
import { itemScene } from "./item-scene";
import { puffAt } from "./craft";
import { tableNodes } from "./tables";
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

// ── measured by its diameter: what stands in it need not be round ──
{
  const say = (parts: unknown[], round: boolean) => { const r = modelFrom(parts, { width: 40, depth: 40, height: 60 }, undefined, round); return "error" in r ? r.error : ""; };
  const arm = (count: number, r = 19) => [{ shape: "turned", profile: [[4, 0], [4, 60]] }, { shape: "rod", points: [[0, 0, 20], [r, 0, 40]], thickness: 2, repeat: [{ count, around: true }] }];
  for (const n of [2, 3, 5]) assert(!say(arm(n), true), `${n} arms reach the diameter without filling its square: ${say(arm(n), true)}`);
  const oblong = modelFrom(arm(3), { width: 31, depth: 35, height: 60 });
  assert(!say(arm(3), false) && "error" in oblong && /פעמיים המרחק/.test(oblong.error), "a row as wide as it is deep is reached the same way, and a refusal says so");
  assert(say(arm(2), false) === "" && /העומק/.test((modelFrom(arm(2), { width: 40, depth: 30, height: 60 }) as { error: string }).error), "…and another is held to both its sides");
  assert(/הקוטר בעיצוב 30 ס״מ ובקטלוג 40/.test(say(arm(2, 14), true)), `arms too short are refused by the diameter: ${say(arm(2, 14), true)}`);
  assert(/הקוטר/.test(say(arm(2, 25), true)), "…and too long");
}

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
assert(modelRefusal(lamp) === null && /שולחנות/.test(modelRefusal({ ...lamp, category: "tables" }) ?? "") && !!modelRefusal({ ...lamp, archived: true }) && !!modelRefusal({ ...lamp, dimensions: { heightMm: 0, diameterMm: 350 } }), "a table, an archived row and one with no height take none");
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
  { shape: "cushion", outline: [[10, 8], [-10, 8], [-10, -8], [10, -8]], thickness: 6, crown: 1, at: [1, 2, 3], turn: 20 },
  { shape: "cushion", outline: [[10, 0], [-10, 0], [-10, 20], [10, 20]], thickness: 6, rounded: 1, upright: true, piping: 1, at: [0, 2, 3] },
  { shape: "shell", rows: [[[-10, 0, 0], [0, -6, 0], [10, 0, 0]], [[-12, 0, 20], [0, -8, 20], [12, 0, 20]]], thickness: 3, crown: 1, piping: 1, turn: 90, at: [0, 2, 1] },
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

// ── the upholstered chair of the photograph ──
for (const p of QUILTED_CHAIR) assert(MODEL_PART.safeParse(p).success, `the tool's own schema takes ${JSON.stringify(p).slice(0, 80)}`);
const chairCm = { width: 50, depth: 56, height: 87 };
const chairRead = modelFrom(QUILTED_CHAIR, chairCm, CHAIR_TRIANGLES_MAX);
if ("error" in chairRead) throw new Error(chairRead.error);
assert.deepEqual(cleanModel(JSON.parse(JSON.stringify(chairRead.model))), chairRead.model, "a chair stored is the chair read back");
const chairRow: Product = {
  ...lamp, id: "designed-chair", name: "כיסא", category: "chairs", layer: "floor", dimensions: { widthMm: 500, depthMm: 560, heightMm: 870 },
  variants: [{ id: "designed-mocha", name: "מוקה", swatch: "#9c867c" }, { id: "designed-red", name: "אדום", swatch: "#a03030" }], appearance: { shape: "rect", content: "none", model: chairRead.model },
};
const bodies = (nodes: { kind: string }[]) => nodes.filter((x): x is BodyNode => x.kind === "body" && (x as BodyNode).tag.type === "chair");
const alone = itemScene(chairRow).scene.nodes.filter((x): x is BodyNode => x.kind === "body" && x.parts.some((p) => p.piece?.startsWith("model:")));
assert(alone.length === 1, "a designed chair standing alone is its design");
const chairBox = drawn(alone[0]);
near(chairBox.h, 870, 5, "…87 cm high");
near(chairBox.w, 500, 10, "…50 wide");
assert(chairBox.triangles <= chairRead.triangles * 1.1 && chairBox.triangles >= chairRead.triangles * 0.8, `…its triangles as counted (${chairRead.triangles}, ${Math.round(chairBox.triangles)})`);

const round: Product = { id: "designed-table", name: "שולחן", category: "tables", layer: "floor", dimensions: { diameterMm: 1800, heightMm: 750 }, categoryFields: { seats: 8 }, styleTags: [], variants: [] } as unknown as Product;
// An old reshaping of Eve's own chair, left on the row, never touches the design.
const reshaped: Product = { ...chairRow, id: "designed-reshaped", variants: [{ id: "designed-reshaped-1", name: "מוקה", swatch: "#9c867c" }], appearance: { ...chairRow.appearance!, forms: { legs: { preset: "sabre" }, seat: { preset: "round" } } } } as unknown as Product;
primeCatalog([chairRow, reshaped, round]);
const ring = (...chairs: string[]) => {
  const doc: DesignDocumentContent = { calibration: { mmPerUnit: 1 }, tables: chairs.map((chairVariantId, i) => ({ id: `t${i}`, type: "round", number: i + 1, position: { x: 5000 + i * 4000, y: 5000 }, rotation: 0, seats: 8, variantId: "designed-table", chairVariantId })), placements: [] };
  const out = new SceneCollector();
  tableNodes({ doc, author: true }, out, () => 0);
  return bodies(out.nodes());
};
const seated = ring("designed-mocha", "designed-mocha");
assert(seated.length === 1 && seated[0].instances.length === 16, "round two tables it is ONE geometry, at every seat");
assert.deepEqual(seated[0].parts, alone[0].parts, "…and the very chair that stands alone");
assert(ring("designed-mocha", "designed-red").length === 2, "two shades are two chairs");
assert.deepEqual(ring("designed-reshaped-1")[0].parts, seated[0].parts, "a reshaping of Eve's own chair does not reach a design");
// It faces its table: the back is the far side.
const seat = seated[0].instances[0];
const back = softGrid(cleanPart(QUILTED_CHAIR.find((p) => (p as { shape: string }).shape === "shell"))! as never).rows.flat().map(([, y]) => y);
assert(back.reduce((sum, y) => sum + y, 0) / back.length < -10, "its back stands behind the sitter");
const turned = ((seat.rotationDeg ?? 0) * Math.PI) / 180;
const toTable = [5000 - seat.at.x, 5000 - seat.at.y];
assert(-Math.sin(turned) * toTable[0] + Math.cos(turned) * toTable[1] > 0, "its front is turned to the table");

// Its cloth: measured along the surface, so a stitching keeps its size round the wings.
const shell = softGrid(cleanPart({ shape: "shell", rows: [0, 20].map((z) => [-90, -45, 0, 45, 90].map((a) => [20 * Math.sin((a * Math.PI) / 180), 20 - 20 * Math.cos((a * Math.PI) / 180), z])), thickness: 2 }) as never);
const half = shell.laid[6].slice(0, shell.laid[6].length / 2).map(([x]) => x);
near(Math.max(...half) - Math.min(...half), 19.5 * Math.PI, 2, "a half circle of cloth is as long as its arc (its inner face, a centimetre in)");
// A border leaves the edge and the far face plain: two parts of one skin, every cell in exactly one.
const bordered = cleanPart({ shape: "shell", rows: [0, 20, 40].map((z) => [-20, 0, 20].map((x) => [x, 0, z])), thickness: 4, quilt: { size: 5, border: 4 } })!;
const halves = bodyOf(withModel({ ...lamp, dimensions: { heightMm: 730, diameterMm: 350 } }, { sizeCm, parts: [bordered] })).parts.filter((p) => p.shape === "sheet");
assert(halves.length === 2 && halves[0].material?.pattern?.kind === "quilted" && !halves[1].material?.pattern, "stitched inside its border, plain outside it");
const [stitched, bare] = halves.map((p) => (p.shape === "sheet" ? p.only! : []));
assert(stitched.some((r) => r.some(Boolean)) && stitched.every((r, j) => r.every((on, i) => on !== bare[j][i])), "…every cell in one of them");
assert(stitched.every((r) => r.slice(r.length / 2).every((on) => !on)), "…and the far face plain");
near(puffAt("diamonds", 0.5, 0), 1, 1e-9, "a puff is full at its middle");
near(puffAt("diamonds", 0.5, 0.5), 0, 1e-5, "…and sunk in its seam");
assert(!cleanPart({ shape: "shell", rows: [[[0, 0, 0], [1, 0, 0], [2, 0, 0]], [[0, 0, 1], [1, 0, 1]]], thickness: 1 }) && !cleanPart({ shape: "cushion", outline: [[0, 0], [1, 0], [1, 1]], thickness: 1, piping: "x" }) && !cleanPart({ shape: "ball", radius: 1, quilt: { size: 900 } }), "a shell of uneven rows, a piping and a stitching that are no measure are refused");

// ── what a real event's pieces asked for (2027-01-02) ──
const kept = (p: unknown): ModelPart => {
  assert(MODEL_PART.safeParse(p).success, `the tool takes ${JSON.stringify(p)}`);
  const c = cleanPart(p);
  assert(c, `it is kept: ${JSON.stringify(p)}`);
  assert.deepEqual(cleanPart(JSON.parse(JSON.stringify(c))), c, "…and read back as it was stored");
  return c;
};
const built = (...parts: unknown[]) => bodyOf(withModel(lamp, { sizeCm, parts: parts.map(kept) })).parts;
// A voile is seen through, a curtain is not.
const cloth = { shape: "curtain", from: [-15, 0], to: [15, 0], height: 73 };
assert(built(cloth)[0].material?.opacity === undefined && built({ ...cloth, sheer: true })[0].material!.opacity! < 1, "a sheer curtain is seen through");
assert(!("sheer" in cleanPart({ ...cloth, sheer: "yes" })!), "…and only `true` says so");
// A carved body turns with its part: a face looks where it is told.
const urn = { shape: "turned", profile: [[12, 0], [17.5, 30], [17.5, 73]], relief: { style: "masks", size: 55 }, turn: 90 };
const face = built(urn)[0];
assert(face.shape === "lathe" && face.relief?.kind === "carved" && face.phiStartDeg === -90, "a carved body is turned");
// A narrow piece of wood is one timber; a wide top is laid of boards.
const wooden = (size: P3) => built({ shape: "box", size, material: "wood" })[0].material?.texture;
assert(wooden([4, 4, 73]) === "timber", "a leg is one timber");
assert(wooden([120, 90, 4]) === "wood", "a table's top is boards");
// Copies go round any upright line, and a cane back is woven open.
const about = kept({ shape: "ball", radius: 2, at: [13, 0, 10], repeat: [{ count: 4, around: true, about: [10, 0] }] });
const roundIt = modelBox([about]);
near(roundIt.max[0], 15, 0.01, "a copy's far side, round its own line");
near(roundIt.min[0], 5, 0.01, "…and its near side");
assert(built({ shape: "plate", outline: [[-10, 0], [10, 0], [10, 30], [-10, 30]], thickness: 1, upright: true, woven: "cane" })[0].material?.pattern?.kind === "cane", "a cane back is woven");

// ── the carvings themselves: heights between flat and full, the same every time, meeting at the edges ──
for (const [name, field] of [["a face", maskField], ["a scroll", scrollField]] as const) {
  const n = 128, f = field(n);
  assert(f.length === n * n && f.every((v) => v >= 0 && v <= 1), `${name} stands between 0 and 1`);
  assert(Math.max(...f) > 0.6 && Math.min(...f) < 0.1, `${name} is carved, not flat`);
  assert.deepEqual(field(n), f, `${name} is the same every time`);
  for (let y = 0; y < n; y++) assert(Math.abs(f[y * n] - f[y * n + n - 1]) < 0.45, `${name} meets itself round the body (${y})`);
}
// A round body's seam: both of its edges lean one way, so no flute is drawn flat there.
for (const relief of [{ kind: "fluted", count: 12, depthMm: 12 }, { kind: "carved", count: 2, depthMm: 30 }] as const) {
  const g = partGeometry({ shape: "lathe", profile: [{ r: 150, z: 0 }, { r: 170, z: 300 }], at: { x: 0, y: 0, z: 0 }, relief });
  const [pos, nor] = [g.getAttribute("position"), g.getAttribute("normal")];
  let per = 1;
  while (per < pos.count && Math.abs(Math.atan2(pos.getX(per), pos.getZ(per)) - Math.atan2(pos.getX(0), pos.getZ(0))) < 1e-6) per++;
  for (let j = 0; j < per; j++) for (const at of ["getX", "getY", "getZ"] as const) near(nor[at](j), nor[at](pos.count - per + j), 1e-6, `a ${relief.kind} body's seam`);
}

console.log("item-model: all checks passed");

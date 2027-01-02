// Self-check for what the item editor adds to a part of an AI's design (model-extras.ts). Run: npm run check:model-extras
import assert from "node:assert/strict";
import { itemScene } from "@/lib/scene/item-scene";
import { builtPieces, pieceLooks } from "@/lib/scene/pieces";
import { modelTree } from "./editor-tree";
import { patchFinish } from "./finish-edit";
import { cleanModel, modelBox, modelFrom, type ItemModel, type ModelPart } from "./item-model";
import { DRUM_SHADE, FLUTED_LAMP, QUILTED_CHAIR, UNNAMED_LAMP } from "./item-model.sample";
import { mainPart, modelExtras, withExtras } from "./model-extras";
import { modelAsShown, modelGroups } from "./model-groups";
import type { Product } from "./types";

const near = (a: number, b: number, by: number, what: string) => assert(Math.abs(a - b) <= by, `${what}: ${a} is not ${b}`);
const made = (parts: readonly unknown[], width: number, depth: number, height: number): ItemModel => {
  const r = modelFrom(parts, { width, depth, height });
  if ("error" in r) throw new Error(r.error);
  return r.model;
};
const shade = made(DRUM_SHADE, 95, 95, 54);
const S = "אהיל";
const extras = (m: ItemModel) => modelExtras(m, "chandeliers", S, true)!;
const set = (m: ItemModel, patch: Parameters<typeof withExtras>[3]) => withExtras(m, "chandeliers", S, patch, true)!;
const row = (m: ItemModel): Product => ({
  id: "p", name: "אהיל", category: "chandeliers", layer: "ceiling", categoryFields: {}, styleTags: [], visibility: "private",
  dimensions: { heightMm: 540, diameterMm: 950 }, variants: [{ id: "red", name: "בורדו", swatch: "#5a2430" }], appearance: { shape: "circle", content: "none", model: m },
});

// ── offered, and off ──
assert.deepEqual(extras(shade), { edges: ["bottom", "top"], contour: null, fringeMax: 60, fringe: null, pleats: false, sides: 0, piping: null });
assert.equal(mainPart(shade, "chandeliers", true)!.label, S, "the item's own additions are its shade's, not its lining's");
assert.equal(modelExtras(shade, "chandeliers", "נורה", true), null, "a bulb takes none");

// ── a contour and a fringe: parts of their own, under the shade, built and coloured ──
const dressed = set(set(shade, { contour: { width: 3, edges: "both" } }), { fringe: { length: 10 } });
assert.deepEqual([extras(dressed).contour, extras(dressed).fringe], [{ width: 3, edges: "both" }, { length: 10 }]);
assert.deepEqual(cleanModel(JSON.parse(JSON.stringify(dressed))), dressed, "what is stored is what is read");
const labels = modelGroups(dressed, "chandeliers").map((g) => g.label);
assert.deepEqual(labels.slice(labels.indexOf(S), labels.indexOf(S) + 3).sort(), [S, `פרנזים ${S}`, `קונטור ${S}`].sort(), `sewn parts follow their part: ${labels}`);
const tree = modelTree({ product: row(dressed), model: dressed, groups: modelGroups(dressed, "chandeliers"), shade: null, open: new Set(["item", ""]) });
if (tree.length > 1) assert.equal(tree.find((r) => r.label === `קונטור ${S}`)!.depth, 2, "…one step in");
const built = pieceLooks(itemScene(row(dressed)).scene);
assert.equal(built.get(`model:פרנזים ${S}`)!.pattern?.kind, "fringe", "the room hangs strands");
const red = { ...row(dressed), appearance: patchFinish(row(dressed).appearance, `model:קונטור ${S}`, { shade: null }, { colour: "#aa0011" }) };
assert.equal(pieceLooks(itemScene(red).scene).get(`model:קונטור ${S}`)!.colour, "#aa0011", "…and a contour takes a colour");
const bands = dressed.parts.filter((p) => p.on && p.shape === "turned");
assert.equal(bands.length, 2, "one band an edge");
for (const b of bands) near(modelBox([b]).max[0], 47.65, 0.01, "a band lies on the cloth");
near(modelBox(dressed.parts.filter((p) => p.shape === "fringe")).min[2], 0.4 - 10, 0.01, "the fringe hangs from the hem");
assert.deepEqual(extras(set(dressed, { contour: { width: 5, edges: "top" } })).contour, { width: 5, edges: "top" });
assert.deepEqual(set(set(dressed, { contour: null }), { fringe: null }), shade, "taken off, the design is what it was");
// An AI reads it and sends it back, and the shade still measures 54 cm.
const again = modelFrom(modelAsShown(row(dressed).appearance, "chandeliers")!, shade.sizeCm);
assert(!("error" in again), JSON.stringify(again));
assert.deepEqual(extras(again.model).fringe, { length: 10 }, "…with what was sewn on");

// ── pleats stop short of the lining ──
const pleated = set(dressed, { pleats: true });
const folds = pleated.parts.find((p): p is Extract<ModelPart, { shape: "turned" }> => p.name === S)!.flutes!;
assert(extras(pleated).pleats && 47.5 - folds.depth > 46.8 && folds.count > 27, `pleats ${JSON.stringify(folds)}`);
assert.deepEqual(set(pleated, { pleats: false }), dressed);

// ── a flat-sided shade, with its lining, its hems and what is sewn to it ──
for (const sides of [4, 6, 8]) {
  const flat = set(pleated, { sides });
  assert.equal(extras(flat).sides, sides);
  assert.equal(extras(flat).pleats, false, "flat sides have no pleats");
  for (const p of flat.parts) if ((p.shape === "turned" && Math.max(...p.profile.map(([r]) => r)) > 35) || p.shape === "fringe") assert.equal(p.sides, sides, `${p.name} follows`);
  const box = modelBox(flat.parts.filter((p) => !p.on));
  near(box.max[0] - box.min[0], 95, 0.1, `a shade of ${sides} sides is as wide`);
  const round = set(flat, { sides: 0 });
  near(modelBox(round.parts.filter((p) => !p.on)).max[1], 47.5, 0.01, "…and round again it is the size it was");
}

// ── other designs ──
const lamp = made(UNNAMED_LAMP, 35, 35, 73);
const before = modelGroups(lamp, "lamps").map((g) => g.label);
const hemmed = withExtras(lamp, "lamps", S, { contour: { width: 1, edges: "bottom" } }, false)!;
assert.deepEqual(modelGroups(hemmed, "lamps").map((g) => g.label).filter((l) => l !== `קונטור ${S}`).sort(), [...before].sort(), "a design with no names keeps the ones it was read by");
assert(modelExtras(made(FLUTED_LAMP, 35, 35, 73), "lamps", "בסיס", false)!.fringeMax === 0, "nothing hangs from a foot on the floor");
const chair = made(QUILTED_CHAIR, 50, 56, 87);
const seat = withExtras(chair, "chairs", "מושב", { piping: 1, fringe: { length: 12 } }, false)!;
assert.deepEqual([modelExtras(seat, "chairs", "מושב", false)!.piping, modelExtras(seat, "chairs", "מושב", false)!.fringe], [1, { length: 12 }], "a seat takes a cord and a fringe");
const bar = made([{ name: "דלפק", shape: "box", size: [200, 60, 110] }], 200, 60, 110);
const edged = withExtras(bar, "bars", "דלפק", { contour: { width: 4, edges: "top" }, fringe: { length: 300 } }, false)!;
assert.deepEqual(modelExtras(edged, "bars", "דלפק", false)!.contour, { width: 4, edges: "top" }, "a box is edged with four strips");
assert.equal(edged.parts.filter((p) => p.on && p.shape === "box").length, 4);
assert.equal(modelExtras(edged, "bars", "דלפק", false)!.fringe, null, "…and nothing hangs below the floor");
assert([...builtPieces(itemScene({ ...row(edged), category: "bars", layer: "floor", dimensions: { widthMm: 2000, depthMm: 600, heightMm: 1100 } }).scene)].includes("model:קונטור דלפק"));
// ── three glasses of one name are three rims; what stands one on another is one ──
const cup = (x: number, y: number, h: number) => ({ name: "כוסות", shape: "turned", at: [x, y, 2], profile: [[4, 0], [4, h]], material: "glass-clear" });
const tray = made([{ name: "מגש", shape: "turned", profile: [[20, 0], [20, 2]] }, cup(0, -7, 38), cup(9, 5, 26), cup(-9, 5, 18)], 40, 40, 40);
const rims = withExtras(tray, "centerpieces", "כוסות", { contour: { width: 1, edges: "top" } }, false)!.parts.filter((p) => p.on);
assert.deepEqual(rims.map((p) => [p.at![0], modelBox([p]).max[2]]), [[0, 40], [9, 28], [-9, 20]], "a rim on each glass, at its own height");
const stacked = made([{ name: "גוף", shape: "turned", profile: [[10, 0], [10, 20]] }, { name: "גוף", shape: "turned", profile: [[8, 20], [8, 40]] }], 20, 20, 40);
assert.equal(withExtras(stacked, "vases", "גוף", { contour: { width: 1, edges: "both" } }, false)!.parts.filter((p) => p.on).length, 2, "a body of two solids has one top and one foot");
console.log("model-extras: ok");

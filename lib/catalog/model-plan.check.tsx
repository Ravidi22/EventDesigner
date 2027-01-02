// Self-check for a design made of parts seen from above (model-plan.ts). Run: npm run check:model-plan
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { ItemSymbol } from "@/components/item-symbol";
import { resolveFootprint } from "@/lib/studio/footprint";
import { chairDrawOf } from "./plan-draw";
import { patchFinish } from "./finish-edit";
import { cleanPart, modelFrom, type ItemModel } from "./item-model";
import { DRUM_SHADE, FLUTED_LAMP, QUILTED_CHAIR } from "./item-model.sample";
import { CHAIR_MARKS_MAX, planDesignOf, planSymbolOf } from "./model-plan";
import type { Product } from "./types";

const near = (a: number, b: number, by: number, what: string) => assert(Math.abs(a - b) <= by, `${what}: ${a} is not ${b}`);
const model = (parts: readonly unknown[], width: number, depth: number, height: number): ItemModel => {
  const r = modelFrom(parts, { width, depth, height });
  if ("error" in r) throw new Error(r.error);
  return r.model;
};
const row = (category: string, m: ItemModel, round: boolean, layer: Product["layer"] = "table"): Product => ({
  id: "p", name: "פריט", category, layer, categoryFields: {}, styleTags: [], visibility: "private",
  dimensions: { heightMm: m.sizeCm.height * 10, ...(round ? { diameterMm: m.sizeCm.width * 10 } : { widthMm: m.sizeCm.width * 10, depthMm: m.sizeCm.depth * 10 }) },
  variants: [{ id: "red", name: "בורדו", swatch: "#5a2430" }, { id: "sand", name: "שמנת", swatch: "#e0d0b0" }],
  appearance: { shape: round ? "circle" : "rect", content: "none", model: m },
});

// ── Alik's drum shade: a ring, its spokes and its bulb — not a chandelier of eight arms ──
const shade = row("chandeliers", model(DRUM_SHADE, 95, 95, 54), true, "ceiling");
const seen = planDesignOf(shade, "red")!;
assert.equal(seen.marks.filter((m) => m.kind === "wash").length, 1, "its cloth is washed inside its rim once, not its lining over it");
assert.equal(seen.marks.find((m) => m.kind === "wash")!.colour, undefined, "…in the shade the item is shown in");
assert(seen.marks.some((m) => m.kind === "line" && /A47\.5 47\.5/.test(m.d)), "its rim is its full size");
assert.equal(seen.marks.filter((m) => m.kind === "line" && /A4[67]/.test(m.d)).length, 1, "the rim, its hems and its lining are one line");
assert(seen.marks.some((m) => m.kind === "line" && m.d.split("M").length === 4), "the three spokes of its frame");
assert(seen === planDesignOf(shade, "red"), "one object a shade, so the plan's memo holds");
const draw = (p: Product, more: object = {}, shadeId = "red") => renderToStaticMarkup(createElement(ItemSymbol, { kind: planSymbolOf(p, resolveFootprint(p))!, footprint: resolveFootprint(p), count: 8, tone: p.variants.find((v) => v.id === shadeId)!.swatch, design: planDesignOf(p, shadeId), ...more }));
assert(draw(shade).includes("#5a2430") && draw(shade, {}, "sand").includes("#e0d0b0"), "each shade is drawn in its colour");
assert(draw(shade).includes("scale(10)"), "centimetres at the item's size");
assert(!/#[0-9a-f]{6}/i.test(draw(shade, { print: true, overhead: true, ink: "black", tone: undefined }).replaceAll("#ffffff", "")), "no colour on the black and white sheet");
// Made twice as wide, it is drawn twice as wide.
assert(draw({ ...shade, dimensions: { ...shade.dimensions, diameterMm: 1900 } }).includes("scale(20)"), "a resized item is drawn at its size");

// ── a part's colour, on the row and in a shade ──
const key = "model:נורה";
const lit = { ...shade, appearance: patchFinish(shade.appearance, key, { shade: null }, { colour: "#123456" }) };
assert(planDesignOf(lit, "red")!.marks.some((m) => m.colour === "#123456"), "a part recoloured in the editor is recoloured here");

// ── what is covered is not drawn; what stands is ──
const lamp = row("lamps", model(FLUTED_LAMP, 35, 35, 73), true);
assert(planDesignOf(lamp)!.marks.length > 1 && planDesignOf(lamp)!.marks.length < 20, `a lamp is a few marks: ${planDesignOf(lamp)!.marks.length}`);
const table = (parts: unknown[]) => planDesignOf(row("other", { sizeCm: { width: 60, depth: 60, height: 60 }, parts: parts.map((p) => cleanPart(p)!) }, false))!.marks;
const leg = { shape: "box", size: [5, 5, 50], at: [20, 20, 0] };
const top = { shape: "box", size: [60, 60, 5], at: [0, 0, 50], colour: "#aabbcc" };
assert.equal(table([leg, top]).length, 1, "a leg under a top is not seen");
assert.equal(table([leg, { ...top, size: [20, 20, 5] }]).length, 2, "…and beside one it is");
assert.equal(table([{ shape: "rod", points: [[0, 0, 0], [0, 0, 50]], thickness: 4 }])[0].d.includes("A2 2"), true, "an upright rod is its section");

// ── a category with no picture is drawn as its design; switched off, or with none, as before ──
const box = row("other", model([{ ...top, size: [60, 40, 55], at: [0, 0, 0] }], 60, 40, 55), false);
assert.equal(planSymbolOf(box, resolveFootprint(box)), "design");
assert.equal(planSymbolOf({ ...box, appearance: { ...box.appearance!, model: undefined } }, resolveFootprint(box)), null);
assert.equal(planSymbolOf({ ...box, appearance: { ...box.appearance!, symbol: false } }, resolveFootprint(box)), null);

// ── a chair, at every seat ──
const chair = row("chairs", model(QUILTED_CHAIR, 50, 56, 87), false, "floor");
const d = chairDrawOf(chair, "red")!.design!;
assert(d.marks.length > 2 && d.marks.length <= CHAIR_MARKS_MAX, `a chair is a few marks: ${d.marks.length}`);
const ys = d.marks.flatMap((m) => [...m.d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((q) => Number(q[2])));
near(Math.min(...ys), -28, 2, "its back is at the back");
console.log("model-plan: ok");

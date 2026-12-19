// npm run check:setting-draw — the self-check of ./setting-draw.ts (EVE-132): what a place setting
// draws as on the plan and the crew's card.
import type { Product } from "../catalog/types";
import type { DesignTable, PlaceSetting } from "../design-document/types";
import { blockSettingCache, settingShapes, type PieceLook } from "./setting-draw";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
  console.log("  ok   " + m);
};
const row = (id: string, category: string, dimensions: Product["dimensions"], extra: Partial<Product> = {}): Product => ({ id, name: id, category, layer: "table", dimensions, categoryFields: {}, styleTags: [], variants: [], ...extra });
const ROWS: Record<string, PieceLook> = {
  charger: { product: row("charger", "plates", { diameterMm: 330, heightMm: 20 }, { appearance: { shape: "circle", content: "none", style: { fill: "#c9a75c" } } }) },
  plate: { product: row("plate", "plates", { diameterMm: 270, heightMm: 25 }), swatch: "#ffffff" },
  fork: { product: row("fork", "cutlery", { widthMm: 25, depthMm: 200, heightMm: 15 }) },
  glass: { product: row("glass", "tableware", { diameterMm: 85, heightMm: 180 }) },
  napkin: { product: row("napkin", "napkins", { widthMm: 120, depthMm: 200, heightMm: 20 }) },
};
const lookOf = (v: string) => ROWS[v];
const setting: PlaceSetting = {
  pieces: [
    { id: "g", variantId: "glass", x: 120, y: 400, rotationDeg: 0 },
    { id: "p", variantId: "plate", x: 0, y: 180, rotationDeg: 0, on: "c" },
    { id: "c", variantId: "charger", x: 0, y: 180, rotationDeg: 0 },
    { id: "f", variantId: "fork", x: -195, y: 180, rotationDeg: 0 },
    { id: "x", variantId: "gone", x: 0, y: 0, rotationDeg: 0 },
  ],
};
const frames = [{ origin: { x: 0, y: 900 }, angleDeg: -90 }, { origin: { x: 0, y: -900 }, angleDeg: 90 }];
const shapes = settingShapes(setting, frames, lookOf);
assert(shapes.length === 8, "four drawable pieces at each of two places — the missing row is skipped");
const first = shapes.filter((s) => s.place === 0).map((s) => s.pieceId);
assert(first.indexOf("c") < first.indexOf("p"), "the charger is drawn under the plate that stands on it");
assert(first[first.length - 1] === "g", "the glass is drawn last, over everything");
const charger = shapes.find((s) => s.place === 0 && s.pieceId === "c")!;
assert(charger.kind === "circle" && charger.widthMm === 330 && Math.abs(charger.x) < 1e-6 && Math.abs(charger.y - (900 - 180)) < 1e-6, "the charger: a ⌀330 disc 180 mm in from the edge, toward the middle");
assert(charger.fill === "#c9a75c", "…in the row's own fill");
assert(shapes.find((s) => s.pieceId === "p")!.fill === "#ffffff", "a shade's swatch wins over the row's fill");
const fork = shapes.find((s) => s.place === 0 && s.pieceId === "f")!;
assert(fork.kind === "rect" && fork.widthMm === 25 && fork.depthMm === 200, "cutlery is its own box");
// The diner at y=+900 looks up the page (−y): their left is −x.
assert(fork.x < -150, "…the fork at the diner's left");
assert(settingShapes({ pieces: [] }, frames, lookOf).length === 0 && settingShapes(setting, [], lookOf).length === 0, "nothing to lay, nothing drawn");
// A block's setting on the plan is remembered under its first member (review, EVE-132): a drag frame
// of anything else hands the memo'd layer the SAME view, so no other block's pieces re-render.
{
  let lays = 0;
  const viewOf = blockSettingCache<string>(() => {
    lays++;
    return frames;
  });
  const a = { id: "a", setting } as DesignTable;
  const b = { id: "b" } as DesignTable;
  const first = viewOf([a, b], 20, "chair", 1);
  assert(!!first && first.setting === setting && first.ids.join() === "a,b" && lays === 1, "blockSettingCache: the block's view, laid once");
  assert(viewOf([a, b], 20, "chair", 1) === first && lays === 1, "…a new list of the SAME members is the same view, not laid again");
  const moved = { ...b, position: { x: 1, y: 1 } } as DesignTable;
  assert(viewOf([a, moved], 20, "chair", 1) !== first && lays === 2, "…a member that moved lays it again");
  assert(viewOf([a, moved], 18, "chair", 1)?.frames === frames && lays === 3, "…so does a new seat count");
  assert(viewOf([a, moved], 18, "chair", 2) !== null && lays === 4, "…and a new catalog");
  assert(viewOf([b, { id: "c" } as DesignTable], 20, "chair", 1) === null, "…a block that wears no setting has none");
}
console.log("setting-draw: all good");

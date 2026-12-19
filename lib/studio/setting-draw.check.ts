// npm run check:setting-draw — the self-check of ./setting-draw.ts (EVE-132): what a place setting
// draws as on the plan and the crew's card.
import type { Product } from "../catalog/types";
import type { DesignTable, PlaceSetting } from "../design-document/types";
import { STANDARD_SETTING } from "../catalog/standard/items";
import { pieceDesignOf, type PieceDesign } from "../catalog/piece-look";
import { pieceTopView } from "../catalog/piece-glyph";
import { blockSettingCache, lookDomId, settingLookUnion, settingLooks, settingShapes, type PieceLook } from "./setting-draw";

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

// ── round 2 (EVE-147): one drawing per distinct look ──
{
  const many = Array.from({ length: 240 * 10 }, (_, i) => ({ origin: { x: i * 10, y: 0 }, angleDeg: (i * 36) % 360 }));
  const all = settingShapes(setting, many, lookOf);
  const looks = settingLooks(all);
  assert(looks.size === 4, `240 tables × 10 places draw 4 looks, not ${all.length} drawings (${looks.size})`);
  assert(all.every((s) => looks.has(s.lookKey)), "…every place's piece names one of them");
  const shaded: PlaceSetting = { pieces: [{ id: "a", variantId: "plate", x: 0, y: 0, rotationDeg: 0 }, { id: "b", variantId: "plate2", x: 0, y: 0, rotationDeg: 0 }, { id: "v", variantId: "plate", x: 9, y: 0, rotationDeg: 0, venue: true }] };
  const two = settingShapes(shaded, frames.slice(0, 1), (v) => (v === "plate2" ? { ...ROWS.plate, swatch: "#222222" } : ROWS[v]));
  const keyOf = (id: string) => two.find((s) => s.pieceId === id)!.lookKey;
  assert(keyOf("a") !== keyOf("b"), "another shade is another look");
  assert(keyOf("a") === keyOf("v"), "a venue piece and ours draw the same picture");
}
// …AS THE CANVAS DRAWS THEM (review, Important 2): one layer per table, each its own copy of the
// setting and its own settingShapes call. The canvas defines the union of their looks ONCE, under ids
// every layer can name by itself (lookDomId), and no layer defines any.
{
  const tables = Array.from({ length: 240 }, () => structuredClone(setting));
  const union = settingLookUnion(tables, lookOf);
  assert(union.size === 4, `240 tables, one <defs>: 4 looks, not ${union.size}`);
  const ten = frames.slice(0, 1);
  const hrefs = new Set(tables.flatMap((t) => settingShapes(t, ten, lookOf).map((sh) => lookDomId("c", sh.lookKey))));
  const defined = new Set([...union.keys()].map((k) => lookDomId("c", k)));
  assert([...hrefs].every((h) => defined.has(h)), "…every table's pieces name a look the one <defs> holds");
  assert(lookDomId("c", "a|b") === lookDomId("c", "a|b") && lookDomId("c", "a|b") !== lookDomId("c", "a|c") && /^[A-Za-z][\w-]*$/.test(lookDomId("c", "x|{\"a\":1}")), "…ids are stable, distinct and safe in an href");
}
const starterLooks = STANDARD_SETTING.map((i) => ({ key: i.key, design: pieceDesignOf({ id: i.key, variants: [], ...i.product } as Product)!, d: i.product.dimensions }));
for (const { key, design, d } of starterLooks) {
  const prims = pieceTopView(design, d.widthMm ?? d.diameterMm ?? 0, d.depthMm ?? d.diameterMm ?? 0, undefined, undefined);
  assert(prims.length > 0 && !JSON.stringify(prims).includes("NaN") && !JSON.stringify(prims).includes("null"), `${key}: drawn, with no NaN`);
  assert(prims.some((p) => p.role === "body"), `${key}: has a body the crew card outlines`);
}
const plateD = (piece: Partial<PieceDesign>) => ({ kind: "plate", role: "charger", shape: "round", rim: "plain", band: "none", pattern: "none", finish: "gloss", ...piece }) as PieceDesign;
assert(pieceTopView(plateD({ rim: "beaded" }), 330, 330).filter((p) => p.role === "dot").length >= 40, "a beaded charger shows its beads");
assert(pieceTopView(plateD({ band: "gold" }), 270, 270).some((p) => p.role === "line" && p.stroke === "metal-gold"), "a gold band is a gold line");
assert(pieceTopView(plateD({}), 0, 0).every((p) => !JSON.stringify(p).includes("NaN")), "a plate of no size draws no NaN (Review Focus 3)");
const forkD = pieceDesignOf(row("f2", "cutlery", { widthMm: 25, depthMm: 200, heightMm: 15 }, { appearance: { shape: "rect", content: "none", symbolStyle: "fork" } }), "#c9a24a")!;
const forkPrims = pieceTopView(forkD, 25, 200);
assert(forkPrims.some((p) => p.role === "body" && p.paint === "metal-gold" && !!p.d), "a gold fork is a gold silhouette");
assert(forkPrims.some((p) => p.role === "shadow"), "…with its shadow baked under it (no filter)");
// #85 review: a look with no design keeps its round shape (a circle, as the crew card draws it).
{
  const loose = { product: row("bowl", "vases", { diameterMm: 160, heightMm: 80 }) };
  const sh = settingShapes({ pieces: [{ id: "b", variantId: "bowl", x: 0, y: 100, rotationDeg: 0 }] }, frames.slice(0, 1), () => loose);
  assert(sh.length === 1 && sh[0].look.design === null && sh[0].look.round === true, `a design-less round row is drawn round (${JSON.stringify(sh[0]?.look)})`);
}
// #85 review: two looks never share one <defs> id — a 64-bit name, checked over many keys.
{
  const ids = new Set<string>();
  for (let i = 0; i < 50000; i++) ids.add(lookDomId("c", `v${i}|{"w":${i % 97}}`));
  assert(ids.size === 50000, `lookDomId: 50 000 looks, 50 000 ids (${ids.size})`);
}
console.log("setting-draw: all good");

// npm run check:flower-area-look — a drawn flower area as the plan, the placement map and the room read
// it (EVE-211 step 5): its shape and m², where its name goes, the corners the crew marks, how a ceiling
// one hangs, and that it lies as a rug lies, never as a thing that stands. The room's own drawing is
// check:scene-flower-areas'.
import { readFileSync } from "node:fs";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FlowerAreaDrawing, FlowerHatchDefs } from "@/components/flower-area-mark";
import { primeCatalog } from "@/lib/catalog/storage";
import type { Product } from "@/lib/catalog/types";
import { floorStack } from "@/lib/design-document/stacking";
import type { DesignDocumentContent, Placement, Point } from "@/lib/design-document/types";
import { pointInPolygon } from "@/lib/venues/faces";
import { areaPanelOf } from "@/app/(app)/studio/area-panel";
import { measureContext, priceLookup } from "@/lib/outputs/lookup";
import { quoteSections } from "@/lib/outputs/quote-sections";
import { flowerAreaIn, lies } from "./catalog-resolver";
import { areaCorners, areaNotes, unpricedMix, UNPRICED_NOTE, areaStemsPerM2, areaHangOf, areaLabelPoint, areaNameFit, areaOutline, areaSizeWords, flowerAreaOf } from "./flower-area";
import { HANG_OPEN_SKY_MM } from "./hang";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const near = (a: number, b: number, by = 1) => Math.abs(a - b) <= by;
const mix = {
  id: "mix", name: "גינת ורדים", category: "flower-arrangements", layer: "floor", dimensions: { diameterMm: 500, heightMm: 400 }, categoryFields: { stems: 16 }, styleTags: [],
  variants: [{ id: "v-mix", name: "ורוד", swatch: "#e8a0b4" }], flowers: [{ id: "r", name: "ורד", qty: 12, kind: "rose" }, { id: "h", name: "הידראנגאה", qty: 4, kind: "hydrangea" }],
  priceUnit: "m2", unitPrice: 1000, appearance: { shape: "circle", arrangement: { area: true } },
} as unknown as Product;
const above = { ...mix, id: "above", layer: "ceiling", variants: [{ id: "v-above", name: "לבן", swatch: "#ffffff" }] } as Product;
const bar = { ...mix, id: "bar", category: "bars", flowers: undefined, appearance: { shape: "rect" }, dimensions: { widthMm: 2000, depthMm: 600, heightMm: 1100 }, variants: [{ id: "v-bar", name: "לבן", swatch: "#ffffff" }] } as unknown as Product;
primeCatalog([mix, above, bar]);

// An L of 4 × 4 m less 2 × 1.8: 12.4 m².
const L = [[-2, -2], [2, -2], [2, 0.2], [0, 0.2], [0, 2], [-2, 2]].map(([x, y]) => ({ x: x * 1000, y: y * 1000 }));
const area = (id: string, patch: Partial<Placement> = {}): Placement =>
  ({ id, variantId: "v-mix", layer: "floor", quantity: 1, position: { x: 10000, y: 5000 }, rotation: 0, scale: 1, sizeMm: { widthMm: 4000, depthMm: 4000 }, outline: L, flowerArea: {}, ...patch }) as Placement;

// ── what it is ──
const seen = flowerAreaIn(area("a"))!;
assert(seen.name === "גינת ורדים" && near(seen.mm2, 12.4e6, 1) && seen.heightMm === 400 && seen.density === "regular", "an area reads its name, its m², its height and its density");
assert(areaSizeWords(seen.mm2) === "12.4 מ״ר", "…and its size is said to one decimal");
assert(!flowerAreaIn(area("a", { flowerArea: undefined })) && !flowerAreaIn(area("a", { variantId: "v-bar" })) && !flowerAreaOf(area("a"), undefined), "no other placement is one");
assert(flowerAreaIn(area("a"))!.spec === seen.spec, "an area untouched keeps the very same flowers");
assert(flowerAreaIn(area("b"))!.spec.seed !== seen.spec.seed, "two areas of one mix are not the same picture twice");
assert(flowerAreaIn(area("a", { position: { x: 0, y: 0 } }))!.spec === seen.spec, "moved, it keeps its flowers");

// The plan keeps its drawing by the VIEW, so a drag must hand it the very same one, frame after frame.
for (const patch of [{ position: { x: 1, y: 2 } }, { rotation: 33 }, { mirrored: true }, { scale: 1, hangHeightMm: 2500 }] as Partial<Placement>[]) assert(flowerAreaIn(area("a", patch))! === seen, `the same view with ${JSON.stringify(patch)}: nothing is drawn again`);
assert(flowerAreaIn(area("a", { heightMm: 700 }))!.heightMm === 700 && flowerAreaIn(area("a", { flowerArea: { density: "dense" } }))!.density === "dense" && flowerAreaIn(area("a", { outline: L.map((q) => ({ x: q.x, y: q.y * 1.1 })), sizeMm: undefined }))! !== seen, "…and another one when its height, its density or its shape changed");

// ── what is drawn ──
const elements = (node: ReactElement) => (renderToStaticMarkup(node).match(/<[a-z]/g) ?? []).length;
for (const side of [1, 1.4, 2.3, 4, 6.4, 10]) {
  const view = flowerAreaIn(area(`e${side}`, { sizeMm: undefined, outline: [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => ({ x: x * side * 1000, y: y * side * 1000 })) }))!;
  const n = elements(createElement(FlowerAreaDrawing, { view }));
  assert(n < 2000, `${areaSizeWords(view.mm2)} are ${n} elements on the plan`);
}
// The key: a box of 5 mm, where the three must differ in black and white.
const defs = renderToStaticMarkup(createElement(FlowerHatchDefs, { ink: "#000" }));
const inBox = ["light", "regular", "dense"].map((d) => {
  const [, w, h, body] = new RegExp(`<pattern id="flowers-${d}-sw" patternUnits="objectBoundingBox" width="([^"]+)" height="([^"]+)">(.*?)</pattern>`).exec(defs)!;
  return Math.round((body.match(/<circle/g) ?? []).length / (Number(w) * Number(h)));
});
assert(inBox.every((n, i) => n >= 2 && (!i || n >= inBox[i - 1] * 2)), `the key shows ${inBox.join(", ")} flowers for the three densities`);

// ── where things are on the plan ──
for (const [what, patch] of [["as drawn", {}], ["turned", { rotation: 40 }], ["mirrored", { mirrored: true }], ["turned, mirrored and scaled", { rotation: 115, mirrored: true, scale: 1.5 }]] as [string, Partial<Placement>][]) {
  const p = area("a", patch);
  const ring = areaOutline(p);
  assert(ring.length === 6 && pointInPolygon(areaLabelPoint(p), ring) && areaCorners(p).every((q, i) => near(q.x, ring[i].x) && near(q.y, ring[i].y)), `${what}: its name is inside it, and its six corners are the drawn ones`);
}
assert(near(areaOutline(area("a", { rotation: 90 }))[0].x, 12000) && near(areaOutline(area("a", { rotation: 90 }))[0].y, 3000), "a quarter turn is the plan's, clockwise");
const round = area("a", { outline: Array.from({ length: 40 }, (_, i) => ({ x: 2000 * Math.cos((i * Math.PI) / 20), y: 2000 * Math.sin((i * Math.PI) / 20) })) });
assert(areaCorners(round).length === 4 && areaCorners(round).every((q) => near(Math.hypot(q.x - 10000, q.y - 5000), 2000)), "a round one is marked by the four points farthest out");
const fit = areaNameFit(area("a"), 12, 2, 100, 300)!;
assert(fit.size === 300, "a name goes inside at its full size where there is room");
assert(areaNameFit(area("a"), 90, 1, 200, 300) === null, "…and nowhere when even its smallest does not fit");
assert(areaNameFit(area("a"), 12, 2, 100, 300, () => false) === null, "…or a table stands on it");
const turned = areaNameFit(area("a", { rotation: 90 }), 22, 1, 60, 400)!;
assert(turned.size !== areaNameFit(area("a"), 22, 1, 60, 400)!.size || turned.size === 400, "the name stays upright, so a turned area is asked again");

// ── how a ceiling one hangs ──
const up = (patch: Partial<Placement> = {}) => area("c", { layer: "ceiling", variantId: "v-above", ...patch });
const flat = () => 4000;
assert(areaHangOf(up(), above, 400, flat).zMm === 3600, "with no height typed it lies against the ceiling");
assert(areaHangOf(up({ hangHeightMm: 2600 }), above, 400, flat).zMm === 2600, "a typed height is its underside");
assert(areaHangOf(up({ hangHeightMm: 3900 }), above, 400, flat).zMm === 3600, "…and never pushes it through the ceiling");
const slope = (q: Point) => 3000 + (q.x - 8000) / 4;
assert(near(areaHangOf(up(), above, 400, slope).roofMm!, 3000) && near(areaHangOf(up(), above, 400, slope).zMm, 2600), "under a slope it lies level against the lowest of it");
assert(areaHangOf(up(), above, 400, () => null).zMm === HANG_OPEN_SKY_MM && areaHangOf(up(), above, 400, () => null).roofMm === null, "over an open terrace it hangs at the open sky's height");

// ── what its panel and the AI's tools say of it ──
{
  const says = (p: Placement, roof: (q: Point) => number | null, others: Placement[] = []) => areaNotes(p, above, roof, others);
  assert(says(up({ hangHeightMm: 2600 }), flat).length === 0 && says(up(), flat).length === 0, "nothing to say of a ceiling area that hangs clear, or against the ceiling");
  assert(says(up({ hangHeightMm: 3900 }), flat)[0]?.includes("360 ס״מ"), "typed through the ceiling: said, with where it hangs");
  assert(says(up(), () => null)[0]?.includes("אין תקרה") && says(up({ hangHeightMm: 2600 }), () => null).length === 0, "open sky: said until a height is typed");
  assert(says(up(), slope).some((n) => n.includes("בכמה גבהים")), "several ceiling heights: said");
  const beside = up({ id: "b", position: { x: 20000, y: 5000 } });
  const over = up({ id: "b", position: { x: 11000, y: 5000 } });
  assert(says(up(), flat, [beside]).length === 0 && says(up(), flat, [over]).some((n) => n.includes("חופף")), "two that lie over each other are both billed in full: said");
  assert(says(up(), flat, [{ ...over, layer: "floor" }]).length === 0, "…a garden under a ceiling is no overlap");
  const free = { ...above, unitPrice: undefined } as unknown as Product;
  assert(areaNotes(up({ hangHeightMm: 2600 }), free, flat, []).join() === UNPRICED_NOTE && !/[0-9₪]/.test(UNPRICED_NOTE), "a mix with no price: said, with no price in the words");
  // The price is the SHADE's when it has one, as the quote bills it.
  const shades = { ...free, variants: [{ id: "v-above", name: "לבן", unitPrice: 800 }, { id: "v-none", name: "ורוד" }] } as unknown as Product;
  const noteOf = (variantId: string, product: Product) => areaNotes(up({ hangHeightMm: 2600, variantId }), product, flat, []).includes(UNPRICED_NOTE);
  assert(!noteOf("v-above", shades) && noteOf("v-none", shades), "priced on its shade alone: nothing is said of that shade, and it is said of the one with none");
  assert(noteOf("v-above", { ...shades, unitPrice: 900, variants: [{ ...shades.variants[0], unitPrice: 0 }] }) && !noteOf("v-none", { ...shades, unitPrice: 900 }), "…a shade at 0 bills 0 whatever the row says, and one with none takes the row's");
  assert(!unpricedMix(shades) && unpricedMix(free) && unpricedMix({ ...free, variants: [] }) && !unpricedMix({ ...above, variants: [] }), "a row just made: unpriced when neither it nor any shade of it has a price");
  // …and the quote end to end, through the catalog's own price lookup: 10 m² at the shade's 800.
  primeCatalog([mix, shades, bar]);
  const ten = [{ x: -2000, y: -1250 }, { x: 2000, y: -1250 }, { x: 2000, y: 1250 }, { x: -2000, y: 1250 }];
  const drawn = (variantId: string) => ({ calibration: { mmPerUnit: 1 }, tables: [], groups: [], placements: [area("q", { variantId, layer: "floor", outline: ten, sizeMm: { widthMm: 4000, depthMm: 2500 } })] }) as unknown as DesignDocumentContent;
  const billed = (variantId: string) => { const d = drawn(variantId); return quoteSections(d, { lookup: priceLookup, ctx: measureContext(undefined, d) }).flatMap((s) => s.lines)[0]; };
  assert(billed("v-above").quantity === 10 && billed("v-above").lineTotal === 8000 && billed("v-above").priced, "10 m² of a mix priced on its shade alone are billed 8,000");
  assert(!billed("v-none").priced && billed("v-none").lineTotal === 0, "…and its other shade, with no price, bills nothing, as the note says");
  // WHO sees a price in the panel: the studio's own screen, for a role that sees money. Nobody else, and
  // nobody else is told it is missing (crew's rows come with no prices at all).
  const panel = (variantId: string, internal: boolean, money: boolean) => areaPanelOf(drawn(variantId), "q", flat, internal, money)!;
  for (const [internal, money] of [[true, true], [true, false], [false, true], [false, false]]) {
    const sees = internal && money;
    assert(("price" in panel("v-above", internal, money)) === sees && (panel("v-none", internal, money).notes.includes(UNPRICED_NOTE)) === sees, `${internal ? "the studio" : "a client's meeting"}, a role ${money ? "with" : "without"} money: the price is ${sees ? "" : "not "}shown`);
  }
  assert(panel("v-above", true, true).price === 800 && panel("v-none", true, true).price === null, "…the shade's own");
  const screen = readFileSync("app/(app)/studio/studio-screen.tsx", "utf8");
  assert(screen.includes('areaPanelOf(doc, sole.id, areaRoofAt, mode === "full", seesMoney)'), "…and the studio asks it with its own mode and the role's right to money");
  primeCatalog([mix, above, bar]);
  // Kept by the placement: the answers of a big outline are read once, until it or the roof changes.
  let asked = 0;
  const roof = () => (asked++, flat());
  const big = up();
  areaNotes(big, above, roof, [over]);
  const once = asked;
  areaNotes(big, above, roof, [over]);
  areaHangOf(big, above, 400, roof);
  assert(once > 0 && asked === once && areaOutline(big) === areaOutline(big), `the roof over an area is asked once (${once} points)`);
  areaNotes({ ...big, position: { x: 5100, y: 5000 } }, above, roof, []);
  assert(asked === 2 * once, "…and again once it has moved");
  assert(areaStemsPerM2(mix, "light") === 10 && areaStemsPerM2(mix, "regular") === 16 && areaStemsPerM2(mix, "dense") === 24, "16 stems per m² are 10 thin and 24 dense");
}

// ── it lies, as a rug does ──
assert(lies(area("a")) === "carpet" && lies(area("b", { variantId: "v-bar", outline: undefined, flowerArea: undefined })) !== "carpet", "a garden lies on the floor; a bar stands");
const doc = { tables: [], groups: [], placements: [{ ...area("bar"), variantId: "v-bar", outline: undefined, flowerArea: undefined }, area("garden")] } as unknown as DesignDocumentContent;
const order = floorStack(doc, lies);
assert(JSON.stringify(order).indexOf("garden") < JSON.stringify(order).indexOf('bar"'), "laid after the bar, it is still under it");
console.log("flower-area look self-check passed");

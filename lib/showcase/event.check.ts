// npm run check:showcase — the self-check of ./event.ts, kept beside it so it never ships in the browser bundle.
import { buildScene } from "@/lib/scene/build";
import { DRESS_ORDER, SHOWCASE_CAPTION, SHOWCASE_COUNTS, SHOWCASE_DOC, SHOWCASE_PRODUCTS, SHOWCASE_STRUCTURE, SHOWCASE_CEILING_MM, showcaseInput } from "./event";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

const full = showcaseInput({ dressed: 1, wallsMm: SHOWCASE_CEILING_MM, mood: "evening" });
const bare = showcaseInput({ dressed: 0, wallsMm: 0, mood: "day" });
const round = SHOWCASE_DOC.tables.filter((t) => t.type === "round");
assert(round.length === 15 && round.every((t) => t.seats === 10), "15 round tables of 10");
assert(SHOWCASE_COUNTS.seats === 150, "150 seats");
assert(SHOWCASE_COUNTS.arrangements === 15, "one arrangement per table");
assert(SHOWCASE_COUNTS.lights === SHOWCASE_DOC.placements.filter((p) => p.variantId.startsWith("v-chand")).length, "lights = chandeliers");
assert(DRESS_ORDER.length === 15 && new Set(DRESS_ORDER).size === 15, "every table dressed once");
assert(bare.doc.placements.every((p) => p.layer !== "table"), "bare: nothing on a table");
assert(bare.doc.tables.every((t) => t.seats === 0), "bare: no chairs");
assert(bare.structure.walls.every((w) => (w.heightMm ?? 0) >= 1 && (w.heightMm ?? 0) <= 1), "bare: walls at 1 mm");
assert(full.structure.walls.every((w) => w.heightMm === undefined), "full: walls are the zone's");
assert(bare.settings.mood === "day" && full.settings.mood === "evening", "mood passes through");
const scene = buildScene(full);
assert(scene.bounds.widthMm >= 30000 && scene.bounds.heightMm >= 18000, "the hall's bounds");
assert(scene.stats.emitters > 0, "chandeliers emit");
assert(!JSON.stringify(SHOWCASE_PRODUCTS).includes("costPrice"), "no studio cost");

// --- states between the two
const half = showcaseInput({ dressed: 0.5, wallsMm: 2000, mood: "night" });
const nDressed = Math.floor(0.5 * 15);
const dressedTables = new Set(DRESS_ORDER.slice(0, nDressed));
assert(half.doc.tables.filter((t) => t.seats === 10).length === nDressed, "half: floor(dressed × 15) tables seated");
assert(half.doc.tables.every((t) => (t.seats === 10) === dressedTables.has(t.id)), "half: DRESS_ORDER decides which");
assert(half.doc.placements.filter((p) => p.layer === "table").every((p) => dressedTables.has(p.tableId ?? "")), "half: only dressed tables carry pieces");
assert(half.doc.placements.filter((p) => p.layer === "table").length === nDressed * 3, "half: a cloth, flowers and a candle piece each");
assert(half.structure.walls.every((w) => w.heightMm === 2000), "half: walls at the state's height");
assert(half.structure.features.filter((f) => f.kind === "column").length === 6, "six columns");
assert(half.structure.features.filter((f) => f.kind === "column").every((f) => f.heightMm === 2000), "half: columns at the state's height");
assert(full.structure.features.filter((f) => f.kind === "column").every((f) => f.heightMm === SHOWCASE_CEILING_MM), "full: columns at the ceiling");
assert(bare.structure.features.filter((f) => f.kind === "column").every((f) => f.heightMm === 1), "bare: columns at 1 mm");
assert(bare.structure.entrances.length === 2 && bare.structure.entrances.every((e) => e.doubleDoor), "two double doors");
const fixedIds = (i: typeof full) => i.doc.placements.filter((p) => p.layer !== "table").map((p) => p.id).join();
assert(fixedIds(bare) === fixedIds(full), "dance floor, chuppah, bar and chandeliers are always there");
assert(SHOWCASE_DOC.tables.every((t) => t.seats === 10) && SHOWCASE_DOC.placements.some((p) => p.layer === "table"), "the document itself is never edited by a state");
assert(SHOWCASE_DOC.placements.filter((p) => p.over).length === 5, "a chandelier over every third table");
assert(SHOWCASE_DOC.placements.filter((p) => p.variantId.startsWith("v-chand")).length === 7, "two more over the dance floor");
assert(/150/.test(SHOWCASE_CAPTION) && SHOWCASE_CAPTION.includes("30×18"), "the caption");
const sceneBare = buildScene(bare);
assert(sceneBare.stats.instances < scene.stats.instances, "chairs come with dressing");

// --- the layout, pinned (a table with its chairs is a circle of CHAIR_R round its centre)
const CHAIR_R = 900 + 230; // the table's radius and a chair's depth, as the scene seats them
// Two such circles may touch, and no closer; the plan keeps a person's width (600 mm) between
// neighbouring chairs, and the check allows 50 mm for rounding the hand-set coordinates.
const MIN_CENTRES = 2 * CHAIR_R + 600 - 50;
const AISLE_CLEAR = 1500;
type Rect = { minX: number; maxX: number; minY: number; maxY: number };
const rectAt = (x: number, y: number, w: number, d: number): Rect => ({ minX: x - w / 2, maxX: x + w / 2, minY: y - d / 2, maxY: y + d / 2 });
const gap = (c: { x: number; y: number }, r: Rect) => Math.hypot(c.x - Math.max(r.minX, Math.min(c.x, r.maxX)), c.y - Math.max(r.minY, Math.min(c.y, r.maxY)));
const placed = (id: string) => {
  const p = SHOWCASE_DOC.placements.find((q) => q.id === id);
  assert(!!p && !!p.sizeMm, `${id} is laid at a size`);
  return rectAt(p!.position.x, p!.position.y, p!.sizeMm!.widthMm, p!.sizeMm!.depthMm);
};
const dance = placed("p-dance");
const rug = placed("p-rug");
const barAt = SHOWCASE_DOC.placements.find((p) => p.id === "p-bar")!.position;
const bar = rectAt(barAt.x, barAt.y, 3000, 600);
const columns = SHOWCASE_STRUCTURE.features.filter((f) => f.kind === "column").map((f) => rectAt(f.x, f.y, f.widthMm, f.depthMm));
const centres = SHOWCASE_DOC.tables.map((t) => t.position);
const aisle = { x0: dance.maxX, x1: rug.minX, y: (dance.minY + dance.maxY) / 2 };
assert(aisle.y === 9000 && aisle.x0 < aisle.x1, "the film's aisle runs along y = 9000, dance floor to rug");
for (let i = 0; i < centres.length; i++) {
  const c = centres[i];
  for (let j = i + 1; j < centres.length; j++) {
    assert(Math.hypot(c.x - centres[j].x, c.y - centres[j].y) >= MIN_CENTRES, `tables ${i + 1} and ${j + 1} leave room between their chairs`);
  }
  assert(gap(c, dance) >= CHAIR_R, `table ${i + 1} clears the dance floor`);
  assert(gap(c, rug) >= CHAIR_R, `table ${i + 1} clears the chuppah's rug`);
  assert(gap(c, bar) >= CHAIR_R, `table ${i + 1} clears the bar`);
  assert(columns.every((col) => gap(c, col) >= CHAIR_R), `table ${i + 1} clears every column`);
  assert(c.x - CHAIR_R >= 0 && c.x + CHAIR_R <= 30000 && c.y - CHAIR_R >= 0 && c.y + CHAIR_R <= 18000, `table ${i + 1} is inside the hall`);
  const nearest = gap(c, { minX: aisle.x0, maxX: aisle.x1, minY: aisle.y, maxY: aisle.y });
  assert(nearest >= CHAIR_R + AISLE_CLEAR, `table ${i + 1} keeps ${AISLE_CLEAR} mm off the aisle (${Math.round(nearest - CHAIR_R)} mm)`);
}
assert(DRESS_ORDER[DRESS_ORDER.length - 1] === "t15", "the table nearest the chuppah is dressed last");

// --- the dressing (Task 4b)
const variant = (id: string) => SHOWCASE_PRODUCTS.flatMap((p) => p.variants.map((v) => ({ p, v }))).find((x) => x.v.id === id);
assert(SHOWCASE_DOC.tables.every((t) => t.chairVariantId === "v-sc-chair-gold"), "every table is set with the gold chiavari");
assert(variant("v-sc-chair-gold")?.p.appearance?.symbolStyle === "chiavari", "the chair is a chiavari");
const aisleP = placed("p-aisle");
assert(aisleP.minX === aisle.x0 && aisleP.maxX === aisle.x1 && (aisleP.minY + aisleP.maxY) / 2 === aisle.y, "the runner fills the film's aisle, dance floor to rug");
assert(centres.every((c) => gap(c, aisleP) >= CHAIR_R), "no table's chairs reach the runner's lanterns");
// Phases 1–2 look down through the ceiling: nothing hung may cover the plan but the chandeliers
// and the curtains on the walls.
const hung = SHOWCASE_DOC.placements.filter((p) => p.layer === "ceiling");
assert(hung.every((p) => p.variantId.startsWith("v-chand") || (p.variantId === "v-sc-curtain-ivory" && p.rail?.type === "wall")), "only chandeliers and wall curtains hang");
// The curtains on the south wall leave both doors clear (a door's middle is `distanceMm` from node a).
const south = 30000;
for (const e of SHOWCASE_STRUCTURE.entrances) {
  const [a, b] = [(e.distanceMm - e.widthMm / 2) / south, (e.distanceMm + e.widthMm / 2) / south];
  assert(hung.every((p) => p.rail?.type !== "wall" || p.rail.wallId !== e.wallId || p.rail.to <= a || p.rail.from >= b), `no curtain over door ${e.id}`);
}
assert(SHOWCASE_COUNTS.arrangements === SHOWCASE_DOC.placements.filter((p) => SHOWCASE_PRODUCTS.find((q) => q.variants.some((v) => v.id === p.variantId))?.category === "flower-arrangements").length, "arrangements = every flower arrangement placed");

console.log("showcase: ok");

// npm run check:showcase — the self-check of ./event.ts, kept beside it so it never ships in the browser bundle.
import { buildScene } from "@/lib/scene/build";
import { DRESS_ORDER, SHOWCASE_CAPTION, SHOWCASE_COUNTS, SHOWCASE_DOC, SHOWCASE_PRODUCTS, SHOWCASE_CEILING_MM, showcaseInput } from "./event";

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

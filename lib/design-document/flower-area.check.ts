// npm run check:flower-area-model — a drawn flower area's data and counts (EVE-211 step 4): its density
// cleaned, the row that is a mix, and the stems packed equal to the stems ordered. Its price and its
// quote line are held by check:measure and check:quote-sections, its packing row by check:aggregate.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Product } from "@/lib/catalog/types";
import { copySpareOf, packingList, partsWithSpare, stemsWithSpare, type ItemLookup } from "@/lib/outputs/aggregate";
import { buildItemIndex, demandRows, serverMeasureContext } from "@/lib/suppliers/demand";
import { procurementReport } from "@/lib/suppliers/procurement";
import { ownMeasureWords } from "./placed-size";
import { switchesMix } from "@/lib/catalog/area-mix";
import { canBeAislePiece } from "@/lib/catalog/aisle";
import { AREA_MAX_MM, AREA_MAX_POINTS, areaCrosses, areaTooSmall, cleanFlowerArea, cleanFlowerAreas, densityOf, DENSITY_FACTOR, isAreaMix, withAreaMix as asMix } from "./flower-area";
import { apply, type Action } from "./actions";
import { partsKey } from "./composites";
import { measureTotals, stemAmounts } from "./measure";
import type { DesignDocumentContent, Placement } from "./types";

const withAreaMix = (p: Product): Product => asMix(p);

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const freeze = <T,>(v: T): T => {
  if (v && typeof v === "object") {
    Object.values(v).forEach(freeze);
    Object.freeze(v);
  }
  return v;
};

const row = (id: string, patch: Partial<Product> = {}): Product => ({
  id, name: id, category: "flower-arrangements", layer: "floor", dimensions: { diameterMm: 500, heightMm: 400 }, categoryFields: { stems: 16 }, styleTags: [], variants: [],
  flowers: [{ id: "r", name: "ורד", qty: 12 }, { id: "h", name: "הידראנגאה", qty: 4 }], stockKind: "consumable", ...patch,
} as Product);
const look = (arrangement: unknown) => ({ shape: "circle", arrangement }) as Product["appearance"];
const mix = row("mix", { priceUnit: "m2", unitPrice: 1000, appearance: look({ area: true }) });
const plain = row("plain");

// ── the row ──
assert(isAreaMix(mix) && !isAreaMix(plain) && !isAreaMix(undefined), "a flowers row marked as an area mix is one; no other is");
assert(!isAreaMix(row("x", { category: "arches", appearance: look({ area: true }) })) && !isAreaMix(row("x", { appearance: look({ area: "yes" }) })) && !isAreaMix(row("x", { appearance: look({ area: true, structure: { base: {}, stems: [] } }) })), "…not a row of another category, a value that is not true, or an arrangement put together stem by stem");
const saved = withAreaMix(row("x", { layer: "table", priceUnit: "unit", categoryFields: { stems: 16, vessel: "v" }, appearance: look({ area: true, bed: { widthMm: 300 }, fullness: "spec" }) }));
assert(saved.priceUnit === "m2" && saved.layer === "floor" && !("vessel" in saved.categoryFields) && saved.categoryFields.stems === 16, "saved, a mix is priced per m², never stands on a table and never in a vase");
assert(same(saved.appearance?.arrangement, { area: true, fullness: "spec" }), "…and is no table garden; the rest of its look is kept");
assert(withAreaMix(row("x", { layer: "ceiling", appearance: look({ area: true }) })).layer === "ceiling", "…a ceiling mix stays one");
const moved = withAreaMix(row("x", { category: "arches", appearance: look({ area: true }) }));
assert(!moved.appearance?.arrangement && moved.priceUnit === undefined, "a row filed elsewhere is no mix, and its price unit is its own");
assert(same(withAreaMix(row("x", { appearance: look({ area: 1, bed: {} }) })).appearance?.arrangement, { bed: {} }), "a bad mark is dropped, the bed kept");
assert(withAreaMix(plain) === plain && withAreaMix(row("y", { priceUnit: "m", appearance: look({ bed: {} }) })).priceUnit === "m", "any other row is saved exactly as it was");

// A row in use never switches, by its mark or by its category: the save asks (product-write.ts).
const filed = { ...mix, category: "arches" };
assert(switchesMix(plain, mix) && switchesMix(mix, plain) && switchesMix(mix, filed) && switchesMix({ ...mix, appearance: null }, mix), "marked, unmarked or filed elsewhere, a mix has switched");
assert(!switchesMix(mix, { ...mix, name: "x" } as Product) && !switchesMix(plain, { ...plain, category: "arches" }), "…and any other save has not");
assert(/transaction\([^]*newlyNamedGone\(tx[^]*\.for\("no key update"\);\s*if \(stored\) replaced = stored\.imageUrl;\s*if \(stored && switchesMix\(stored, row\)\) \{[^]{0,400}isPlacedIn\([^]{0,90}, tx\)\) throw new AreaMixPlaced[^]{0,60}leaveOutGoneFiles\(tx/.test(readFileSync("lib/catalog/product-write.ts", "utf8")), "…the save compares the STORED row, held inside its own transaction once the file store has answered, and refuses one in use");

// ── the placement ──
assert(same(cleanFlowerArea({ density: "dense" }), { density: "dense" }) && same(cleanFlowerArea({ density: "light", x: 1 }), { density: "light" }), "a known density is kept, nothing else");
for (const bad of [{ density: "huge" }, { density: 3 }, { density: null }, { density: "toString" }, { density: "regular" }, {}]) assert(same(cleanFlowerArea(bad), {}), `${JSON.stringify(bad)} is an area at רגיל`);
for (const bad of [undefined, null, 0, "dense", true, []]) assert(cleanFlowerArea(bad) === undefined, `${JSON.stringify(bad)} is no area`);

// An L of 4 × 4 m less 2 × 1.8: 12.4 m².
const outline = [[-2, -2], [2, -2], [2, 0.2], [0, 0.2], [0, 2], [-2, 2]].map(([x, y]) => ({ x: x * 1000, y: y * 1000 }));
const area = (id: string, flowerArea: unknown, patch: Partial<Placement> = {}): Placement => ({
  id, variantId: "mix", layer: "floor", quantity: 1, position: { x: 0, y: 0 }, rotation: 0, scale: 1, sizeMm: { widthMm: 4000, depthMm: 4000 }, outline, ...(flowerArea === undefined ? {} : { flowerArea }), ...patch,
} as Placement);
const docOf = (...placements: Placement[]): DesignDocumentContent => ({ calibration: { mmPerUnit: 1 }, tables: [], placements });

assert(densityOf(area("a", { density: "dense" }), isAreaMix(mix)) === "dense" && densityOf(area("a", {}), isAreaMix(mix)) === "regular" && densityOf(area("a", { density: "huge" }), isAreaMix(mix)) === "regular", "the density is read, an unknown one as רגיל");
assert(densityOf(area("a", { density: "dense" }), isAreaMix(plain)) === "regular" && densityOf(area("a", { density: "dense" }), isAreaMix(undefined)) === "regular", "…and ignored on a row that is no mix, or is gone");

const old = freeze(docOf(area("a", undefined), area("b", undefined, { variantId: "plain" })));
assert(cleanFlowerAreas(old) === old, "a document with no area is the very same object: written byte for byte as it was");
const good = freeze(docOf(area("a", { density: "light" }), area("b", {})));
assert(cleanFlowerAreas(good) === good, "…so is one whose areas are sound");
const dirty = cleanFlowerAreas(freeze(docOf(area("a", { density: "huge" }), area("b", 7), area("c", { density: "dense", x: 1 }), area("d", undefined))));
assert(same(dirty.placements.map((p) => p.flowerArea), [{}, undefined, { density: "dense" }, undefined].map((v) => v ?? null).map((v) => v ?? undefined)) && !("flowerArea" in dirty.placements[1]), "a bad stored value is cleaned on the way to the database, the item kept");
const sized = (w: number, d: number): Partial<Placement> => ({ sizeMm: { widthMm: w, depthMm: d }, outline: [{ x: -w / 2, y: -d / 2 }, { x: w / 2, y: -d / 2 }, { x: w / 2, y: d / 2 }, { x: -w / 2, y: d / 2 }] });
const kept = (patch: Partial<Placement>) => "flowerArea" in cleanFlowerAreas(docOf(area("a", { density: "dense" }, patch))).placements[0];
assert(kept(sized(400, 250)) && !kept(sized(390, 250)) && !kept(sized(20, 20)) && !kept(sized(4000, 0)) && !kept({ outline: undefined }) && !kept({ outline: [{ x: 0, y: 0 }, { x: NaN, y: 0 }, { x: 0, y: 9 }] }), "an area under 0.1 m², or with no shape at all, is let go of; 0.1 m² is one");
{
  // A figure eight measures 1.5 m² by its corners and has flowers on more: refused, its shape kept.
  const eight = { sizeMm: undefined, outline: [{ x: -1500, y: -1000 }, { x: 1500, y: 1000 }, { x: 1500, y: -1000 }, { x: -1500, y: 1500 }] };
  const crossed = cleanFlowerAreas(docOf(area("a", {}, eight))).placements[0];
  assert(areaCrosses(area("a", {}, eight)) && !areaTooSmall(area("a", {}, eight)) && !("flowerArea" in crossed) && same(crossed.outline, eight.outline), "an outline that crosses itself is no area, and is kept as it was drawn");
  // Through a corner, not between two: 3 m² by its corners, flowers on 5.
  const at = (...q: [number, number][]) => ({ sizeMm: undefined, outline: q.map(([x, y]) => ({ x: x * 1000, y: y * 1000 })) });
  assert(!kept(at([-2, -2], [0, 0], [1, 1], [1, -1], [0, 0], [-2, 2])), "…nor one that crosses exactly at a corner it comes back to");
  assert(!kept(at([-2, -2], [1, 1], [1, -1], [0, 0], [-2, 2])), "…or at a corner lying on another side");
  assert(!kept(at([0, 0], [4, 0], [4, 4], [0, 4], [0, 0], [2, 1], [2, 2], [1, 2])), "…or that goes round one part twice");
  assert(kept(at([0, 0], [4, 0], [4, 4], [2, 4], [2, 3], [3, 3], [3, 1], [1, 1], [1, 3], [2, 3], [2, 4], [0, 4])), "a ring, in along a line and out along it, fills what it bills");
  assert(kept(at([-2, -2], [0, 0], [2, -2], [2, 2], [0, 0], [-2, 2])), "…and so do two halves that meet at a point");
  const square = sized(2000, 2000);
  const loop = { ...square, sizeMm: undefined, edgeCurves: [{ c1: { x: 0, y: 3500 }, c2: { x: 0, y: 3500 } }, null, null, null] };
  assert(kept(square) && !kept(loop), "…a curve that crosses the far side too");
}
{
  // Two points meant to be one are a rounding error apart, and which side they fall on is chance: an
  // honest outline was refused in 118 and 87 of these 300 (2026-12-30).
  const turned = (q: readonly [number, number][], i: number, round: boolean) => {
    const [c, s] = [Math.cos(i * 0.7131), Math.sin(i * 0.7131)];
    const to = (v: number) => (round ? Math.round(v) : v);
    return q.map(([x, y]) => ({ x: to((x * c - y * s) * 1000), y: to((x * s + y * c) * 1000) }));
  };
  const each = (n: number, ok: (i: number) => boolean) => Array.from({ length: n }, (_, i) => i).filter(ok).length;
  const crosses = (outline: { x: number; y: number }[], patch: Partial<Placement> = {}) => areaCrosses(area("a", {}, { sizeMm: undefined, outline, ...patch }));
  const touching: [number, number][] = [[0, 0], [4, 1.3], [4, 4], [2, 0.65], [0, 3]];
  assert(each(300, (i) => crosses(turned(touching, i, i % 2 === 0))) === 0, "a corner laid on the middle of a slanted side touches it, whichever way the shape is turned");
  const closed = (i: number) => {
    const ring = turned([[0, 0], [4, 0.4], [4.4, 3], [0.6, 3.3]], i, false);
    return [...ring, { x: ring[0].x + Math.sin(i * 3.1) * 0.4, y: ring[0].y + Math.cos(i * 1.7) * 0.4 }];
  };
  assert(each(300, (i) => crosses(closed(i))) === 0, "…and so does a ring whose last point is its first, but for a rounding error");
  const over: [number, number][] = [[0, 0], [4, 1.3], [4, 4], [2, 0.62], [0, 3]];
  assert(each(300, (i) => crosses(turned(over, i, i % 2 === 0))) === 300, "3 cm past the side is a crossing, whichever way it is turned");
  // Stretched, the answer is the drawing's: a save after a stretch would otherwise drop the mark unasked.
  const flips = each(300, (i) => [0.3, 0.9, 1.7, 6].some((k) => crosses(turned(touching, i, true), { sizeMm: { widthMm: 5000 * k, depthMm: 5000 / k } }) || !crosses(turned(over, i, true), { sizeMm: { widthMm: 5000 * k, depthMm: 5000 / k } })));
  assert(flips === 0, "a stretch never changes whether it crosses");
  const small = turned([[0, 0], [0.4, 0], [0.4, 0.4], [0.2, -0.004], [0, 0.4]], 3, false);
  assert(crosses(small), "a small shape is allowed less");
}
assert(cleanFlowerAreas({} as DesignDocumentContent) !== null && cleanFlowerAreas({ ...old, placements: [null as never] }).placements[0] === null, "…and a document that is not one does not throw here");

{
  const cleaned = (patch: object) => cleanFlowerAreas(docOf(area("a", { density: "dense" }, patch as Partial<Placement>))).placements[0];
  const three = cleaned({ quantity: 3, holes: [[{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 100 }]] });
  assert(three.quantity === 1 && !("holes" in three) && same(three.flowerArea, { density: "dense" }), "an area is one, with no holes");
  const many = (n: number) => Array.from({ length: n }, (_, i) => ({ x: Math.round(3000 * Math.cos((i / n) * 2 * Math.PI)), y: Math.round(3000 * Math.sin((i / n) * 2 * Math.PI)) }));
  assert("flowerArea" in cleaned({ outline: many(AREA_MAX_POINTS) }), `${AREA_MAX_POINTS} corners are an area`);
  const far = AREA_MAX_MM + 1;
  const bad: Record<string, object> = {
    "too many corners": { outline: many(AREA_MAX_POINTS + 1) }, "no list": { outline: "x" }, "a corner that is none": { outline: [null, { x: 0, y: 0 }, { x: 9, y: 9 }] }, "two corners": { outline: many(2) },
    "a corner past any hall": { outline: [{ x: far, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 9000 }] }, "a size past any hall": { sizeMm: { widthMm: far, depthMm: 100 } }, "a size that is none": { sizeMm: null },
    "curves that are none": { edgeCurves: [{}] }, "a curve that is a word": { edgeCurves: ["x"] },
  };
  for (const [what, patch] of Object.entries(bad)) {
    const p = cleaned(patch);
    assert(!("flowerArea" in p) && !("outline" in p) && !("edgeCurves" in p) && !("sizeMm" in p) && p.variantId === "mix", `${what}: cleaned to a plain item, and nothing throws`);
  }
  assert(!canBeAislePiece(mix) && canBeAislePiece(plain), "a mix lines no aisle: it is an amount per m², not a piece");
}
{
  const one = { tables: [], placements: [area("a", {})] };
  const with_ = (patch: Partial<Placement>) => partsKey({ tables: [], placements: [area("b", {}, patch)] });
  assert(partsKey(one) === with_({ position: { x: 5, y: 5 }, rotation: 90 }), "a composite's area moved or turned is the same composite");
  assert(partsKey(one) !== with_({ outline: outline.map((p, i) => (i === 3 ? { x: 500, y: 200 } : p)) }) && partsKey(one) !== with_({ flowerArea: { density: "dense" } }), "…redrawn in the same box, or at another density, it is changed");
  const rug = (o: typeof outline) => partsKey({ tables: [], placements: [area("r", undefined, { variantId: "rug", outline: o })] });
  assert(rug(outline) === rug(outline.slice(1)) && !rug(outline).includes("area"), "…any other placement's key is what it was");
}

// ── packed = ordered ──
const catalog = [mix, plain];
const byVariant = new Map(catalog.map((p) => [p.id, p]));
const { index, derived } = buildItemIndex(catalog, new Map());
const lookup: ItemLookup = (id) => {
  const p = byVariant.get(id);
  return p && {
    productName: p.name, variantLabel: p.name, categoryId: p.category, categoryLabel: "פרחים", categoryOrder: 0, priceUnit: p.priceUnit ?? "unit",
    armsMultiplier: { label: "גבעולים", count: 16 }, components: p.flowers!.map((f) => ({ label: f.name, count: f.qty })), ...(isAreaMix(p) ? { areaMix: true as const } : {}),
  };
};
type Spares = Record<string, number>;
const RATE = 10;
/** What the ORDER asks of a row's flowers over `docs`, one confirmed event each: the real report, end to
 *  end. The florist's פחת is off, as the packing list has none; `rate` puts it back on. */
const orderedStems = (docs: DesignDocumentContent[], id: string, spares: Spares = {}, rate = 0) => {
  const itemOf = (v: string) => index.get(v) && { ...index.get(v)!, spareRate: rate };
  const typed = Object.entries(spares).map(([variantId, quantity]) => ({ variantId, quantity }));
  const demands = docs.map((doc, i) => ({ eventId: `e${i}`, label: `e${i}`, date: `2027-01-${10 + i}`, part: "evening" as const, committed: true, drawn: true, measured: true, rows: demandRows(doc, undefined, typed, { byVariant, derivedOf: derived, itemOf }) }));
  const lines = procurementReport(demands, itemOf, { from: "2027-01-01", to: "2027-01-31" }).order.flatMap((g) => g.lines);
  return derived.get(id)!.map((key) => lines.find((l) => l.variantId === key)!);
};
/** The stems of one row, packed and ordered, with `spares` typed on the packing list. */
const stemsOfRow = (doc: DesignDocumentContent, id: string, spares: Spares = {}, look: ItemLookup = lookup) => {
  const packed = packingList(doc, look).flatMap((g) => g.rows).find((r) => r.variantId === id)!;
  const stems = stemsWithSpare(packed, spares[id] ?? 0, copySpareOf(packed, spares));
  return { row: packed, m2: packed.quantity, packed: stems.breakdown!.map((b) => b.quantity), total: stems.derived, ordered: orderedStems([doc], id, spares).map((l) => l.quantity) };
};
const expected = { light: [90, 30], regular: [149, 50], dense: [224, 75] };
for (const [density, stems] of Object.entries(expected)) {
  const got = stemsOfRow(docOf(area("a", density === "regular" ? {} : { density })), "mix");
  assert(got.m2 === 12.4 && same(got.packed, stems) && same(got.ordered, stems) && got.total === stems[0] + stems[1], `${density} (× ${DENSITY_FACTOR[density as keyof typeof DENSITY_FACTOR]}): 12.4 m², ${got.packed.join(" + ")} stems packed and ordered`);
}
const both = docOf(area("a", { density: "light" }), area("b", { density: "dense" }, { layer: "ceiling" }));
const two = stemsOfRow(both, "mix");
assert(two.m2 === 24.8 && same(two.packed, [313, 105]) && same(two.ordered, two.packed), `two densities are summed first and rounded up once (${two.packed.join(" + ")})`);
for (const spare of [1, 3]) {
  const more = stemsOfRow(both, "mix", { mix: spare });
  assert(more.packed.every((n, i) => n > two.packed[i]) && same(more.ordered, more.packed), `…with ${spare} m² to spare too (${more.packed.join(" + ")})`);
}
const withPlain = docOf(area("a", { density: "dense" }), area("b", { density: "dense" }, { variantId: "plain", outline: undefined, sizeMm: undefined, quantity: 3 }));
const three = stemsOfRow(withPlain, "plain");
assert(same(three.packed, [36, 12]) && same(three.ordered, [36, 12]), "an ordinary arrangement beside it is counted as ever, a stray density on it unread");
{
  const ctx = serverMeasureContext(byVariant, undefined, withPlain);
  const [m2, stems] = [measureTotals(withPlain, ctx), stemAmounts(withPlain, ctx)];
  assert(m2.get("mix") === 12.4 && stems.get("mix") === 18.6 && stems.get("plain") === m2.get("plain") && stems.size === m2.size, "the m² never follow the density; everything that is no area is one amount in both");
  const plainDoc = docOf(area("a", undefined), area("b", undefined, { variantId: "plain" }));
  const c = serverMeasureContext(byVariant, undefined, plainDoc);
  assert(same([...stemAmounts(plainDoc, c)], [...measureTotals(plainDoc, c)]), "a document with no area: the same amounts exactly");
}

// SEVERAL EVENTS in one order: each event's own whole stems, summed. The florist's פחת comes on top.
{
  const docs = [docOf(area("a", { density: "dense" })), docOf(area("a", { density: "light" })), docOf(area("a", {}), area("b", { density: "dense" }))];
  const packed = docs.map((d) => stemsOfRow(d, "mix").packed);
  const lines = orderedStems(docs, "mix");
  assert(lines.every((l, i) => l.quantity === packed.reduce((n, p) => n + p[i], 0)), `three events: ${lines.map((l) => l.quantity).join(" + ")} stems, the sum of what each packs`);
  assert(lines.every((l, i) => same(l.parts!.map((p) => p.quantity), packed.map((p) => p[i]))), "…and each event's share is what it packs");
  const over = orderedStems(docs, "mix", {}, RATE);
  assert(over.every((l, i) => l.quantity === Math.round(lines[i].quantity * (100 + RATE)) / 100 && l.spare!.rate === RATE), "…with the florist's פחת on top of the whole stems, as on every flower");
}

// IN A PLACED COMPOSITE: 5.2 m² in each of two copies and 5.2 loose, at דליל, are 15.6 m² → 112.32 + 37.44
// stems. Rounded in three places they would be 114 + 39; the packing list and the order both sum
// the whole drawing and round once. The arches beside them stay parts of the composite.
{
  const small = (id: string, c?: string, patch: Partial<Placement> = {}) => area(id, { density: "light" }, { ...sized(2000, 2600), ...(c ? { compositeId: c } : {}), ...patch });
  const inside: DesignDocumentContent = {
    ...docOf(small("a", "k1"), area("p1", undefined, { variantId: "plain", outline: undefined, sizeMm: undefined, compositeId: "k1" }), small("b", "k2"), area("p2", undefined, { variantId: "plain", outline: undefined, sizeMm: undefined, compositeId: "k2" }), small("c")),
    composites: [{ id: "k1", productId: "chuppah" }, { id: "k2", productId: "chuppah" }],
  } as DesignDocumentContent;
  byVariant.set("chuppah", row("chuppah", { category: "composites", flowers: undefined, composition: { tables: [], placements: [] } as never }));
  const withComposite: ItemLookup = (id) => (id === "chuppah" ? { productName: id, variantLabel: id, categoryId: "composites", categoryLabel: "", categoryOrder: 0, composition: { tables: [], placements: [] } as never } : lookup(id));
  const alone = { ...inside, placements: inside.placements.map(({ compositeId: _c, ...p }) => (void _c, p)), composites: undefined } as DesignDocumentContent;
  for (const spare of [0, 1, 4]) {
    const got = stemsOfRow(inside, "mix", { mix: spare }, withComposite);
    assert(same(got.packed, got.ordered) && same(got.packed, stemsOfRow(alone, "mix", { mix: spare }).packed), `areas inside composites and one outside, ${spare} m² to spare: ${got.packed.join(" + ")} stems packed, ordered, and as if none were in a composite`);
  }
  assert(stemsOfRow(inside, "mix", {}, withComposite).m2 === 15.6 && same(stemsOfRow(inside, "mix", {}, withComposite).packed, [113, 38]), "…in one row of the mix, all its m², 113 + 38 and not 114 + 39");
  const parts = packingList(inside, withComposite).flatMap((g) => g.rows).find((r) => r.variantId === "chuppah")!;
  assert(parts.quantity === 2 && parts.parts!.map((q) => `${q.label} ${q.quantity}${q.countedApart ? " apart" : ""}`).join() === "mix 10.4 apart,plain 2", "…the composite still says it holds 10.4 m² of it, counted apart");
  const mixRow = stemsOfRow(inside, "mix", {}, withComposite).row;
  assert(mixRow.inside?.length === 1 && mixRow.inside[0].label === "chuppah" && mixRow.inside[0].m2 === 10.4, "…and the mix's row says 10.4 of its 15.6 m² are the composite's");
  const lone: DesignDocumentContent = { ...inside, placements: inside.placements.filter((p) => p.compositeId === "k1" && p.variantId === "mix"), composites: [{ id: "k1", productId: "chuppah" }] } as DesignDocumentContent;
  assert(packingList(lone, withComposite).flatMap((g) => g.rows).find((r) => r.variantId === "chuppah")!.parts?.length === 1, "a composite of flowers alone is still explained");
  // A SPARE COPY of the composite (typed on ITS row) brings its flowers: 1 of 2 copies is 5.2 m² more.
  for (const spares of [{ chuppah: 1 }, { chuppah: 3 }, { chuppah: 1, mix: 2 }] as Spares[]) {
    const got = stemsOfRow(inside, "mix", spares, withComposite);
    assert(same(got.packed, got.ordered) && got.packed[0] > 113, `a spare of ${JSON.stringify(spares)}: ${got.packed.join(" + ")} stems packed and ordered`);
  }
  assert(copySpareOf(mixRow, { chuppah: 1 }).m2 === 5.2 && partsWithSpare(parts, 1)[0].quantity === 15.6, "…5.2 m² more in the mix's row, and in what the composite says it holds");
}

// ── the switch hides the offer, and nothing else ──
// FLOWER_AREAS_OPEN is a kill switch: turned off after studios have drawn areas, it must lose none of them.
// So these hold whichever way it stands.
{
  const area1 = docOf(area("a", { density: "dense" }), area("b", undefined));
  assert(cleanFlowerAreas(area1) === area1 && same(area1.placements[0].flowerArea, { density: "dense" }), "a drawn area is saved as it is, switch on or off");
  assert(isAreaMix(asMix(mix)) && asMix(plain) === plain, "…and so is a mix");
  const made = row("c", { category: "composites", composition: docOf(area("a", { density: "huge" })) as never });
  assert(JSON.stringify(asMix(made)).includes('"flowerArea":{}'), "…and an area inside a composite's own drawing, cleaned");
  // Every server write that makes a row or a drawing passes through one of the two.
  const writes: Record<string, RegExp> = {
    "lib/catalog/product-write.ts": /withAreaMix\(withCleanPieceDesign\(withCleanSetting[^]*withAreaMix\(withCleanPieceDesign\(p\)\)/,
    "lib/marketplace/actions.ts": /toProductRow\(withAreaMix\(copy\)/, "lib/team/join-studio.ts": /areaMixColumns\(toProduct\(/,
    "lib/studio/document-write.ts": /content = cleanFlowerAreas\(content\)/, "lib/studio/sketch-actions.ts": /cleanFlowerAreas\(cleaned\)/,
  };
  for (const [file, clean] of Object.entries(writes)) assert(clean.test(readFileSync(file, "utf8")), `${file} cleans what it writes`);
}
{
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) && !/\.check\./.test(e.name) ? [join(dir, e.name)] : []));
  const offers: string[] = [];
  for (const f of ["app", "components", "lib/mcp"].flatMap(files)) {
    const text = readFileSync(f, "utf8");
    // What writes the mark on a row, or on a placement: the drawer's one switch, behind the constant.
    if (/\barea: true|flowerArea:/.test(text)) offers.push(f.replaceAll("\\", "/"));
  }
  // Who asks the switch: only what OFFERS. A save, a drawing, a count or a quote that asked it would lose
  // or hide the areas there are when it is turned off.
  const asks = ["app", "components", "lib", "scripts"].flatMap(files).filter((f) => /FLOWER_AREAS_OPEN/.test(readFileSync(f, "utf8").replace(/\/\*[^]*?\*\/|\/\/.*$/gm, ""))).map((f) => f.replaceAll("\\", "/"));
  assert(same(asks.sort(), ["app/(app)/catalog/product-drawer.tsx", "app/(app)/studio/studio-screen.tsx", "lib/ai-connections/verify.ts", "lib/design-document/flower-area.ts", "lib/design-document/flower-areas-open.ts", "lib/guide/tour.ts", "lib/help/articles.ts", "lib/mcp/tools.ts"].sort()), `only the tool, the drawer's switch, the AI's tools, the tour and the help ask it (${asks.join(", ")})`);
  assert((readFileSync("lib/design-document/flower-area.ts", "utf8").match(/^(?! \*|\/\*).*FLOWER_AREAS_OPEN/gm) ?? []).length === 1, "…and the module that cleans what is written only hands it on");
  // The AI's three tools are behind it too (./tools.ts toolsFor, check:mcp-tools); event-view only reads.
  assert(same(offers, ["app/(app)/catalog/product-drawer.tsx", "lib/mcp/event-view.ts", "lib/mcp/mix-input.ts", "lib/mcp/tools-areas.ts"]), `the drawer and the AI's own tools make a mix or an area; no other screen does (${offers.join(", ")})`);
  const drawer = readFileSync(offers[0], "utf8");
  assert((drawer.match(/setAreaMix\(/g) ?? []).length === 1 && /\{\(FLOWER_AREAS_OPEN \|\| areaMix \|\| isAreaMix\(baseline\)\) && [^\n]*\n(?:[^\n]*\n){0,2}[^\n]*setAreaMix\(/.test(drawer), "…from one switch, shown when it is offered, or on a row that is a mix already");
}

// ── what its panel and the AI's tools change (step 6) ──
{
  const at = docOf(area("a", { density: "dense" }, { heightMm: 600, hangHeightMm: 2500 }));
  const act = (d: DesignDocumentContent, action: Action) => apply(d, action).placements[0];
  const light = act(at, { type: "setPlacementDensity", id: "a", density: "light" });
  assert(same(light.flowerArea, { density: "light" }) && same(act(at, { type: "setPlacementDensity", id: "a", density: "regular" }).flowerArea, {}), "a density is set, and רגיל is none");
  assert(apply(at, { type: "setPlacementDensity", id: "a", density: "dense" }) === at && apply(old, { type: "setPlacementDensity", id: old.placements[0].id, density: "dense" }) === old, "…the same one again, or one on an ordinary item, changes nothing");
  assert(apply(at, { type: "setPlacementDensity", id: "a", density: "huge" as never }).placements[0].flowerArea?.density !== ("huge" as never), "…and one that is none is never stored");
  assert(apply(at, { type: "setPlacementScale", id: "a", scale: 2 }) === at, "an area takes no drawing scale: it would look bigger and be billed the same");
  const swapped = act(at, { type: "setPlacementVariant", id: "a", variantId: "other" });
  assert(swapped.variantId === "other" && same([swapped.outline, swapped.heightMm, swapped.hangHeightMm, swapped.flowerArea], [at.placements[0].outline, 600, 2500, { density: "dense" }]), "another mix keeps its shape, height, hang height and density");
  const square = [[0, 0], [3000, 0], [3000, 3000], [0, 3000]].map(([x, y]) => ({ x, y }));
  const redrawn = act(at, { type: "setPlacementOutline", id: "a", shape: { outline: square }, position: { x: 0, y: 0 }, rotation: 0 });
  assert(redrawn.outline!.length === 4 && same([redrawn.heightMm, redrawn.hangHeightMm, redrawn.flowerArea], [600, 2500, { density: "dense" }]), "drawn again, it keeps them too");
  const eight = [[0, 0], [3000, 3000], [3000, 0], [0, 3500]].map(([x, y]) => ({ x, y }));
  const tiny = square.map((q) => ({ x: q.x / 20, y: q.y / 20 }));
  for (const [what, shape] of [["none", null], ["one with a hole", { outline: square, holes: [tiny] }], ["one that crosses itself", { outline: eight }], ["one too small", { outline: tiny }]] as const)
    assert(apply(at, { type: "setPlacementOutline", id: "a", shape: shape as never, position: { x: 0, y: 0 }, rotation: 0 }) === at, `an outline that would lose the mark, ${what}, leaves the area as it was`);
  assert(apply(at, { type: "resizePlacement", id: "a", sizeMm: { widthMm: 100, depthMm: 100 } }).placements[0] === at.placements[0], "…and so does a stretch to nothing");
  assert(apply(at, { type: "resizePlacement", id: "a", sizeMm: { widthMm: 210000, depthMm: 3000 }, position: { x: 90000, y: 0 } }).placements[0] === at.placements[0], "…or past 200 m, which the save would drop: neither its size nor its place changes");
  const wider = act(at, { type: "resizePlacement", id: "a", sizeMm: { widthMm: 4000, depthMm: 3000 }, position: { x: 500, y: 0 } });
  assert(wider.sizeMm?.widthMm === 4000 && wider.position.x === 500, "one that is taken lands where its other side stays");
}

// ── the sealed, the archived, the deleted ──
const sealed = freeze(docOf(area("a", { density: "huge" })));
assert(same(stemsOfRow(sealed, "mix").packed, expected.regular), "a sealed drawing with a bad density is read as רגיל, and never written");
const archived = new Map([["mix", { ...mix, archived: true }]]);
const dense = docOf(area("a", { density: "dense" }));
assert(stemAmounts(dense, serverMeasureContext(archived, undefined, dense)).get("mix") === 18.6, "an archived mix still counts, at its density");
assert(packingList(dense, () => undefined).length === 0 && stemAmounts(dense, serverMeasureContext(new Map(), undefined, dense)).get("mix") === 1, "a deleted one leaves the list as any deleted row does, and breaks nothing");

// ── its height ──
assert(ownMeasureWords(area("a", {}), mix) === "" && ownMeasureWords(area("a", {}, { heightMm: 600 }), mix) === "גובה 60 ס״מ", "an area says its own height under the row, never its box as a size");
console.log("flower-area model self-check passed");

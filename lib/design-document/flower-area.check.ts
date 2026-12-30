// npm run check:flower-area-model — a drawn flower area's data and counts (EVE-211 step 4): its density
// cleaned, the row that is a mix, and the stems packed equal to the stems ordered. Its price and its
// quote line are held by check:measure and check:quote-sections, its packing row by check:aggregate.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Product } from "@/lib/catalog/types";
import { packingList, stemsWithSpare, type ItemLookup } from "@/lib/outputs/aggregate";
import { buildItemIndex, derivedRows, serverMeasureContext } from "@/lib/suppliers/demand";
import { orderQuantity } from "@/lib/suppliers/procurement";
import { ownMeasureWords } from "./placed-size";
import { cleanFlowerArea, cleanFlowerAreas, densityOf, DENSITY_FACTOR, FLOWER_AREAS_OPEN, isAreaMix, withAreaMix } from "./flower-area";
import { measureTotals, stemAmounts } from "./measure";
import type { DesignDocumentContent, Placement } from "./types";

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
assert(cleanFlowerAreas({} as DesignDocumentContent) !== null && cleanFlowerAreas({ ...old, placements: [null as never] }).placements[0] === null, "…and a document that is not one does not throw here");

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
/** The stems of one row, packed and ordered, with `spare` more of it. */
const stemsOfRow = (doc: DesignDocumentContent, id: string, spare = 0, look: ItemLookup = lookup) => {
  const packed = packingList(doc, look).flatMap((g) => g.rows).find((r) => r.variantId === id)!;
  const ctx = serverMeasureContext(byVariant, undefined, doc);
  const planned = measureTotals(doc, ctx);
  const rows = [...planned].map(([variantId, q]) => ({ variantId, quantity: variantId === id ? q + spare : q }));
  const ordered = derivedRows(rows, { planned, stems: stemAmounts(doc, ctx), derivedOf: derived, itemOf: (v) => index.get(v), isMix: (v) => isAreaMix(byVariant.get(v)) });
  const without = (key: string) => ({ ...index.get(key)!, spareRate: 0 });
  return {
    m2: packed.quantity,
    packed: stemsWithSpare(packed, spare).breakdown!.map((b) => b.quantity),
    total: stemsWithSpare(packed, spare).derived!,
    ordered: ordered.filter((r) => r.variantId.startsWith(`derived:${id}:`)).map((r) => orderQuantity(r.quantity, without(r.variantId))),
  };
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
  const more = stemsOfRow(both, "mix", spare);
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

// IN A PLACED COMPOSITE: 5.2 m² in each of two copies and 5.2 loose, at דליל, are 15.6 m² → 112.32 + 37.44
// stems. Rounded in three places they would be 114 + 39; the packing list and the order both sum
// the whole drawing and round once. The arches beside them stay parts of the composite.
{
  const small = (id: string, c?: string, patch: Partial<Placement> = {}) => area(id, { density: "light" }, { ...sized(2000, 2600), ...(c ? { compositeId: c } : {}), ...patch });
  const inside: DesignDocumentContent = {
    ...docOf(small("a", "k1"), area("p1", undefined, { variantId: "plain", outline: undefined, sizeMm: undefined, compositeId: "k1" }), small("b", "k2"), area("p2", undefined, { variantId: "plain", outline: undefined, sizeMm: undefined, compositeId: "k2" }), small("c")),
    composites: [{ id: "k1", productId: "chuppah" }, { id: "k2", productId: "chuppah" }],
  } as DesignDocumentContent;
  byVariant.set("chuppah", row("chuppah", { category: "composites", flowers: undefined }));
  const withComposite: ItemLookup = (id) => (id === "chuppah" ? { productName: id, variantLabel: id, categoryId: "composites", categoryLabel: "", categoryOrder: 0, composition: { tables: [], placements: [] } as never } : lookup(id));
  const alone = { ...inside, placements: inside.placements.map(({ compositeId: _c, ...p }) => (void _c, p)), composites: undefined } as DesignDocumentContent;
  for (const spare of [0, 1, 4]) {
    const got = stemsOfRow(inside, "mix", spare, withComposite);
    assert(same(got.packed, got.ordered) && same(got.packed, stemsOfRow(alone, "mix", spare).packed), `areas inside composites and one outside, ${spare} m² to spare: ${got.packed.join(" + ")} stems packed, ordered, and as if none were in a composite`);
  }
  assert(stemsOfRow(inside, "mix", 0, withComposite).m2 === 15.6 && same(stemsOfRow(inside, "mix", 0, withComposite).packed, [113, 38]), "…in one row of the mix, all its m², 113 + 38 and not 114 + 39");
  const parts = packingList(inside, withComposite).flatMap((g) => g.rows).find((r) => r.variantId === "chuppah")!;
  assert(parts.quantity === 2 && parts.parts!.map((q) => `${q.label} ${q.quantity}`).join() === "plain 2", "…and not listed again among the composite's parts");
}

// ── closed until step 7 ──
// No tool draws an area yet, so nothing may offer a mix. STEP 7 (the studio's tool) opens it: turn
// FLOWER_AREAS_OPEN on, and this line with it.
assert(FLOWER_AREAS_OPEN === false, "no mix is offered before the studio can draw an area (step 7 turns it on)");
{
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) && !/\.check\./.test(e.name) ? [join(dir, e.name)] : []));
  const offers: string[] = [];
  for (const f of ["app", "components", "lib/mcp"].flatMap(files)) {
    const text = readFileSync(f, "utf8");
    // What writes the mark on a row, or on a placement: the drawer's one switch, behind the constant.
    if (/\barea: true|flowerArea:/.test(text)) offers.push(f.replaceAll("\\", "/"));
  }
  assert(same(offers, ["app/(app)/catalog/product-drawer.tsx"]), `the drawer alone makes a mix; no other screen and no AI tool does (${offers.join(", ")})`);
  const drawer = readFileSync(offers[0], "utf8");
  assert((drawer.match(/setAreaMix\(/g) ?? []).length === 1 && /\{FLOWER_AREAS_OPEN && [^\n]*\n(?:[^\n]*\n){0,2}[^\n]*setAreaMix\(/.test(drawer), "…from one switch, shown only when the constant is on");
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

// npm run check:flower-structure — the self-check of ./flower-structure.ts (spec 2026-12-15-flower-library §4).
import type { FlowerStructure, PlacedStem, Product } from "./types";
import { composeFlowers, lineHeadRadius, stemPoint, type FlowerDrawSpec } from "./flower-draw";
import { flowerDrawSpecOf } from "./flower-spec";
import { cleanStructure, MAX_STEMS, structureBounds, structureCounts, templateStructure, TEMPLATE_FORMS, withStructure } from "./flower-structure";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

const product: Product = {
  id: "p-dome",
  name: "כיפת ורדים",
  category: "flower-arrangements",
  layer: "table",
  dimensions: { diameterMm: 600, heightMm: 400 },
  categoryFields: {},
  styleTags: [],
  variants: [],
  flowers: [
    { id: "l1", name: "ורד", qty: 40 },
    { id: "l2", name: "ליזיאנטוס", qty: 15 },
    { id: "l3", name: "גיפסנית", qty: 10 },
    { id: "l4", name: "אקליפטוס", qty: 12 },
    { id: "l5", name: "סחלב", qty: 4 },
  ],
} as Product;
const ids = new Set(product.flowers!.map((l) => l.id));
const fp = { kind: "circle" as const, diameterMm: 600 };

// ── cleanStructure ──────────────────────────────────────────────────────────────────────────────
const stem = (o: Partial<PlacedStem> = {}): PlacedStem => ({ id: "a", line: "l1", at: [0, 0, 50], az: 0, tilt: 0, cutMm: 300, spin: 0, ...o });
const base = { kind: "foam" as const, shape: "dome" as const, wMm: 200, dMm: 200, hMm: 120 };
assert(cleanStructure(undefined) === undefined && cleanStructure("x") === undefined && cleanStructure({ base, stems: "no" }) === undefined, "garbage is no structure");
assert(cleanStructure({ base: { ...base, kind: "plastic" }, stems: [stem()] }) === undefined, "an unknown base kind is no structure");
assert(cleanStructure({ base, stems: [] }) === undefined, "no stems is absent — the automatic layout");
const cleaned = cleanStructure({ base: { ...base, wMm: 5, hMm: 99999 }, stems: [stem(), stem({ id: "a" }), stem({ id: "b", line: "gone" }), stem({ id: "c", tilt: 200, cutMm: 10, az: -90, spin: 725, bend: 0.2, at: [9999, -9999, 1.234] }), { id: "d" }] }, ids)!;
assert(cleaned.stems.length === 2, `a repeated id, an unknown line and a stem with no numbers are dropped (${cleaned.stems.length})`);
const c = cleaned.stems[1];
assert(c.tilt === 180 && c.cutMm === 30 && c.az === 270 && c.spin === 5 && c.bend === undefined, "tilt, cut, turns and a nothing bend are held to their ranges");
assert(c.at[0] === 3000 && c.at[1] === -3000 && c.at[2] === 1.2, "a point is held within ±3 m, to a tenth of a mm");
assert(cleaned.base.wMm === 20 && cleaned.base.hMm === 3000, "a base's size is held to 20–3000 mm");
assert(cleanStructure({ base: { ...base, kind: "vessel" }, stems: [stem()] })!.base.shape === undefined, "a vessel's mouth has no shape of its own");
const many = cleanStructure({ base, stems: Array.from({ length: MAX_STEMS + 50 }, (_, i) => stem({ id: `s${i}` })) })!;
assert(many.stems.length === MAX_STEMS, `at most ${MAX_STEMS} stems (DECIDE 17)`);

// ── derived: counts and size ────────────────────────────────────────────────────────────────────
const one: FlowerStructure = { base: { kind: "foam", shape: "dome", wMm: 100, dMm: 100, hMm: 60 }, stems: [stem({ at: [0, 0, 0], cutMm: 300 })] };
const b1 = structureBounds(one, () => 38);
assert(b1.hMm === 300 && b1.wMm === 100 && b1.dMm === 100, `one rose straight up, cut 300: 30 cm tall, the base's 10 cm wide (${JSON.stringify(b1)})`);
const leaning = structureBounds({ ...one, stems: [stem({ at: [0, 0, 0], az: 0, tilt: 90, cutMm: 400 })] }, () => 38);
assert(leaning.wMm === 800 && leaning.dMm === 100, `a stem lying out 40 cm along +x makes the footprint 80 cm across, centred on the base (${JSON.stringify(leaning)})`);
const tip = stemPoint(stem({ at: [0, 0, 0], tilt: 0, bend: 90, cutMm: 200 }), 200);
assert(Math.abs(Math.hypot(tip[0], tip[2]) - (200 / (Math.PI / 2)) * Math.SQRT2) < 0.5, "a stem bent 90° over its length ends on its quarter circle");

// ── templates ───────────────────────────────────────────────────────────────────────────────────
const auto = flowerDrawSpecOf(product, fp, "#e8bcce");
assert(!("structure" in auto), "a row with no structure draws as it always did: no structure on its spec");
assert(flowerDrawSpecOf(product, fp, "#e8bcce") === auto, "…and the same object to every reader");
for (const form of TEMPLATE_FORMS) {
  const spec: FlowerDrawSpec = form === "runner" ? flowerDrawSpecOf(product, { kind: "rect", widthMm: 1600, depthMm: 400 }, "#e8bcce") : auto;
  const st = templateStructure({ form, spec, heightMm: form === "runner" ? 250 : 400 })!;
  assert(!!st && st.stems.length > 20, `a ${form} lays stems (${st?.stems.length})`);
  assert(st.stems.length <= MAX_STEMS, `a ${form} lays at most ${MAX_STEMS}`);
  assert(st.stems.every((s) => ids.has(s.line)), `every stem of a ${form} is one of the row's lines`);
  assert(JSON.stringify(templateStructure({ form, spec, heightMm: form === "runner" ? 250 : 400 })) === JSON.stringify(st), `a ${form} lays the same stems every time`);
  assert(JSON.stringify(cleanStructure(st, ids)) === JSON.stringify(st), `a ${form}'s stems are already clean`);
  assert(st.base.kind === "foam" && st.base.shape === (form === "runner" ? "brick" : "dome"), `a ${form} stands in foam`);
  const lines = new Set(st.stems.map((s) => s.line));
  assert(lines.has("l1") && lines.has("l4"), `a ${form} has its roses and its eucalyptus`);
}

// A converted dome, seen from above, is the dome it was: every head the automatic layout put down is
// where a stem's head is now (DECIDE 13).
const dome = templateStructure({ form: "dome", spec: auto, heightMm: 400 })!;
const structured: FlowerDrawSpec = { ...auto, structure: dome };
const before = composeFlowers(auto).filter((it) => it.t === "head" && it.ln === "l1");
const after = composeFlowers(structured).filter((it) => it.t === "head" && it.ln === "l1");
assert(after.length >= before.length, `the converted dome keeps its roses and dresses its side (${before.length} → ${after.length})`);
const rose = lineHeadRadius({ kind: "rose" });
const kept = before.filter((h) => h.t === "head" && Math.abs(h.r - rose) < 0.01);
const found = kept.filter((h) => h.t === "head" && after.some((a) => a.t === "head" && Math.hypot(a.x - h.x, a.y - h.y) < 3));
assert(kept.length > 10 && found.length === kept.length, `every full-size rose of the dome is where it was, seen from above (${found.length}/${kept.length})`);
const heads = composeFlowers(structured).filter((it) => it.t === "head" || it.t === "fill").length;
const flowerStems = dome.stems.filter((s) => s.line === "l1" || s.line === "l2" || s.line === "l3").length;
assert(heads === flowerStems, `the plan draws one head per flower stem (${heads} / ${flowerStems})`);

// In a vessel: its mouth is the base, every flower goes in through it.
const vased = templateStructure({ form: "dome", spec: auto, heightMm: 400, vessel: { wMm: 160, dMm: 160, hMm: 300 } })!;
assert(vased.base.kind === "vessel" && vased.base.wMm === 128, `a vessel's mouth is the base (${JSON.stringify(vased.base)})`);
assert(vased.stems.every((s) => s.at[2] === 0 && Math.hypot(s.at[0], s.at[1]) <= 64.1), "every stem goes in at the mouth, inside it");

// ── on save ─────────────────────────────────────────────────────────────────────────────────────
assert(withStructure(product) === product, "a row with no structure is saved as it is");
const added = { id: "l6", name: "פיאוני", qty: 7 };
const saved = withStructure({ ...product, flowers: [...product.flowers!, added], appearance: { arrangement: { structure: dome } } as Product["appearance"] });
const counts = structureCounts(dome);
assert(saved.flowers!.every((l) => (counts.has(l.id) ? l.qty === counts.get(l.id) : l.qty === 7)), "a line's count is its stems (DECIDE 6); a line with none yet keeps its typed count");
assert(saved.categoryFields.stems === saved.flowers!.reduce((n, l) => n + l.qty, 0), "the stem total is written into the stems field");
const sz = structureBounds(dome, (id) => (id === "l4" || id === "l5" ? 20 : lineHeadRadius({ kind: id === "l1" ? "rose" : id === "l2" ? "lisianthus" : "gyps" })));
assert(saved.dimensions.heightMm === sz.hMm && saved.dimensions.diameterMm === Math.max(sz.wMm, sz.dMm), `the row's size follows its stems (${JSON.stringify(saved.dimensions)})`);
assert(saved.dimensions.heightMm % 10 === 0 && saved.dimensions.diameterMm! % 10 === 0, "whole cm");
const dropped = withStructure({ ...product, flowers: [product.flowers![0]], appearance: { arrangement: { fullness: "spec", structure: { base, stems: [stem({ line: "gone" })] } } } as Product["appearance"] });
assert(!dropped.appearance?.arrangement?.structure && dropped.appearance?.arrangement?.fullness === "spec", "a structure with nothing left is dropped, the rest kept");

console.log(`check:flower-structure ✓ (${TEMPLATE_FORMS.length} templates, dome ${dome.stems.length} stems)`);

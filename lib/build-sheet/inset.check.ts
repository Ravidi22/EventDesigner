// npm run check:part-inset — the self-check of ./inset.ts (part mode's inset: the whole item from the
// front, the part marked; plan docs/superpowers/plans/2026-12-11-part-shapes-3-sizes.md Task 6, S7).
// Kept beside it so it never ships in the browser bundle (EVE-54).
import type { MapAppearance, Product } from "@/lib/catalog/types";
import { itemScene } from "@/lib/scene/item-scene";
import { partInset } from "./inset";
import { grounded, solidsOf } from "./solids";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};

/** A draft in the catalog's shape (as part-fit's check builds one). */
const row = (over: Partial<Product>, appearance: Record<string, unknown>): Product => ({
  id: "inset-row",
  name: "פמוט",
  category: "candlesticks",
  layer: "table",
  dimensions: { diameterMm: 400, heightMm: 500 },
  categoryFields: { arms: 5 },
  styleTags: [],
  variants: [],
  ...over,
  appearance: { shape: "circle", content: "none", symbolStyle: "ring", ...appearance } as unknown as MapAppearance,
});

/** The solids' front box: x across, z up (item mm). */
function frontBox(p: Product) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const s of grounded(solidsOf(itemScene(p).scene))) {
    minX = Math.min(minX, s.box.min.x);
    maxX = Math.max(maxX, s.box.max.x);
    minZ = Math.min(minZ, s.box.min.z);
    maxZ = Math.max(maxZ, s.box.max.z);
  }
  return { w: maxX - minX, h: maxZ - minZ };
}
/** Every number a path string holds. */
const numbers = (d: string) => (d.match(/-?\d+(\.\d+)?|NaN|Infinity/g) ?? []).map(Number);
const clean = (d: string) => !/NaN|Infinity/.test(d) && numbers(d).every(Number.isFinite);

// ── a ring candlestick's body ────────────────────────────────────────────────────────────────────
const ring = row({}, {});
const scene = itemScene(ring).scene;
const inset = partInset(scene, "body");
assert(!!inset, "a ring candlestick's body has an inset");
const box = frontBox(ring);
assert(!!inset && inset.mine.length > 0 && inset.others.length > 0, `…with the body (${inset?.mine.length} chars) and the rest (${inset?.others.length} chars)`);
assert(!!inset && Math.abs(inset.w - box.w) <= 1 && Math.abs(inset.h - box.h) <= 1, `…${inset?.w.toFixed(1)} × ${inset?.h.toFixed(1)}, the solids' front box ${box.w.toFixed(1)} × ${box.h.toFixed(1)} within 1 mm`);
assert(!!inset && clean(inset.mine) && clean(inset.others), "…no NaN or infinity in either path");
const all = inset ? [...numbers(inset.mine), ...numbers(inset.others)] : [];
const xs = all.filter((_, i) => i % 2 === 0);
const ys = all.filter((_, i) => i % 2 === 1);
assert(!!inset && Math.min(...xs) >= -0.01 && Math.min(...ys) >= -0.01 && Math.max(...xs) <= inset.w + 0.01 && Math.max(...ys) <= inset.h + 0.01, "…every point inside (0, 0)–(w, h): the box's top-start corner at the origin, y down");
// The body stands in the base and carries the arms, cups and candles: its top is well under the item's
// (y down — the candles' tips are at 0).
const mineYs = inset ? numbers(inset.mine).filter((_, i) => i % 2 === 1) : [];
assert(!!inset && Math.min(...mineYs) > inset.h * 0.3, `…the body's top is under the candles (${Math.min(...mineYs).toFixed(0)} mm down of ${inset?.h.toFixed(0)})`);

// ── a part the scene has not got ───────────────────────────────────────────────────────────────────
assert(partInset(scene, "nope") === null, "a part the scene has no solid of: null");

// ── a reshaped body is still found ─────────────────────────────────────────────────────────────────
const shaped = row({}, { forms: { body: { preset: "baluster" } } });
const shapedInset = partInset(itemScene(shaped).scene, "body");
assert(!!shapedInset && shapedInset.mine.length > 0 && clean(shapedInset.mine) && shapedInset.mine !== inset?.mine, "a reshaped body (a baluster) is still found, and drawn otherwise");

// ── a chandelier's arms, and the time it takes ─────────────────────────────────────────────────────
const ch = row({ id: "inset-chandelier", name: "נברשת", category: "chandeliers", layer: "ceiling", dimensions: { diameterMm: 1000, heightMm: 800 }, categoryFields: { arms: 8 } }, { symbolStyle: "arms" });
const chScene = itemScene(ch).scene;
partInset(chScene, "arms"); // warm
const t0 = performance.now();
const arms = partInset(chScene, "arms");
const ms = performance.now() - t0;
console.log(`  time ${ms.toFixed(1)} ms — the classic chandelier's arms`);
const chBox = frontBox(ch);
assert(!!arms && arms.mine.length > 0 && arms.others.length > 0 && clean(arms.mine) && clean(arms.others), "a chandelier's arms have an inset, the rest beside them");
assert(!!arms && Math.abs(arms.w - chBox.w) <= 1 && Math.abs(arms.h - chBox.h) <= 1, `…its box the solids' front box (${arms?.w.toFixed(1)} × ${arms?.h.toFixed(1)})`);
assert(ms < 2000, `…in under 2 s (${ms.toFixed(1)} ms; aim 50)`);

console.log("part-inset: all ok");

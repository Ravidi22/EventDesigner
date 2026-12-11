// npm run check:part-fit — the self-check of ./part-fit.ts (the item grows to fit its typed parts, plan
// docs/superpowers/plans/2026-12-11-part-shapes-3-sizes.md Task 4), on whole rows through the shape
// editor's own room (lib/scene/item-scene.ts). Kept beside it so it never ships in the browser bundle
// (EVE-54).
import { grounded, solidsOf } from "@/lib/build-sheet/solids";
import { itemScene, ITEM_ID } from "@/lib/scene/item-scene";
import { turnedStacks } from "@/lib/scene/part-forms";
import { rodRuns, type RodRun } from "@/lib/scene/rod-forms";
import type { BodyNode } from "@/lib/scene/types";
import { fitDimensions } from "./part-fit";
import type { Dimensions, MapAppearance, Product } from "./types";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
const RAD = Math.PI / 180;

/** A row as the item-scene check builds one: a draft in the catalog's shape. */
const row = (over: Partial<Product>, appearance: Record<string, unknown>): Product => ({
  id: "fit-row",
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
const at = (p: Product, dimensions: Dimensions): Product => ({ ...p, dimensions });
const bare = (p: Product): Product => {
  const appearance = { ...p.appearance } as MapAppearance;
  delete appearance.sizes;
  return { ...p, appearance };
};
/** The built item's extents, x × y × z (mm). */
function extents(p: Product) {
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const s of grounded(solidsOf(itemScene(p).scene)))
    for (const k of ["x", "y", "z"] as const) {
      min[k] = Math.min(min[k], s.box.min[k]);
      max[k] = Math.max(max[k], s.box.max[k]);
    }
  return { x: max.x - min.x, y: max.y - min.y, z: max.z - min.z };
}
const itemParts = (p: Product) => itemScene(p).scene.nodes.find((n): n is BodyNode => n.kind === "body" && n.tag.id === ITEM_ID)!.parts;
/** Where a run's built end stands out along its bearing from its start. */
const reachOf = (r: RodRun) => (r.end.x - r.a.x) * Math.cos(r.bearingDeg * RAD) + (r.end.y - r.a.y) * Math.sin(r.bearingDeg * RAD);
const longest = (rs: RodRun[]) => rs.reduce((best, r) => (Math.hypot(r.b.x - r.a.x, r.b.y - r.a.y, r.b.z - r.a.z) > Math.hypot(best.b.x - best.a.x, best.b.y - best.a.y, best.b.z - best.a.z) + 1e-6 ? r : best));
const fmt = (d: Dimensions | null) => (d ? JSON.stringify(d) : "null");
/** Never smaller than the row's own, on every axis the row has. */
const neverSmaller = (before: Dimensions, after: Dimensions) =>
  (["widthMm", "depthMm", "heightMm", "diameterMm"] as const).every((k) => before[k] === undefined || (after[k] ?? 0) >= before[k]!);

const upToCm = (mm: number) => Math.ceil(mm / 10 - 1e-6) * 10;

// ── a ring candlestick ⌀40 × 50, its body typed 60 cm (ruling R12: ONE round, at its own size) ────
{
  const tall = row({}, { sizes: { body: { heightMm: 600 } } });
  const own = extents(tall);
  const d = fitDimensions(tall);
  console.log(`  body 600: the row 500 high, its sized build ${own.z.toFixed(1)} → ${fmt(d)}`);
  assert(!!d && d.heightMm === upToCm(own.z) && d.heightMm > 500 && d.heightMm % 10 === 0, `a body typed 60 cm grows the height to the sized build's, up to whole cm (${d?.heightMm} = ⌈${own.z.toFixed(1)}⌉)`);
  assert(!!d && d.diameterMm === 400, "…and leaves the ⌀ as it was");
  assert(!!d && neverSmaller(tall.dimensions, d), "…never smaller on any axis");
  const grown = at(tall, d!);
  const body = turnedStacks(itemParts(grown)).filter((s) => s.piece === "body")[0];
  assert(!!body && near(body.z1 - body.z0, 600, 1), `…built at it, the body is the typed 600 (${body && (body.z1 - body.z0).toFixed(2)})`);
}

// ── the same row, its arms typed to a reach of 30 cm ──────────────────────────────────────────────
{
  const wide = row({}, { sizes: { arms: { reachMm: 300 } } });
  const own = extents(wide);
  const d = fitDimensions(wide);
  console.log(`  reach 300: the row ⌀400, its sized build ${own.x.toFixed(1)} × ${own.y.toFixed(1)} → ${fmt(d)}`);
  assert(!!d && d.diameterMm === upToCm(Math.max(own.x, own.y)) && d.diameterMm > 400 && d.diameterMm % 10 === 0, `arms typed to a 30 cm reach grow the ⌀ to the sized build's larger extent, up to whole cm (${d?.diameterMm})`);
  assert(!!d && d.heightMm === 500 && neverSmaller(wide.dimensions, d), "…the height as it was, nothing smaller");
  const grown = at(wide, d!);
  const L = longest(rodRuns(itemParts(grown)));
  assert(near(reachOf(L), 300, 1), `…built at it, the longest arm's end stands at the typed reach (${reachOf(L).toFixed(2)})`);
  const after = extents(grown);
  console.log(`  …built at ⌀${d!.diameterMm}: the sized build ${after.x.toFixed(1)} × ${after.y.toFixed(1)}`);
  assert(after.x <= d!.diameterMm! + 10 && after.y <= d!.diameterMm! + 10, `…and its sized footprint is within the new ⌀ + 1 cm (${after.x.toFixed(1)} × ${after.y.toFixed(1)} vs ${d!.diameterMm})`);
}

// ── a square row grows its width and depth, not a ⌀ ──────────────────────────────────────────────
{
  const square = row({ dimensions: { widthMm: 400, depthMm: 400, heightMm: 500 } }, { shape: "square", sizes: { arms: { reachMm: 300 } } });
  const own = extents(square);
  const d = fitDimensions(square);
  const side = upToCm(Math.max(own.x, own.y));
  assert(!!d && d.diameterMm === undefined && d.widthMm === side && d.depthMm === side && d.heightMm === 500, `a square row's arms grow its one side, width = depth, to the sized build's (${fmt(d)})`);
}

// ── what grows nothing ────────────────────────────────────────────────────────────────────────────
const none: [string, Product][] = [
  ["a body typed SMALLER than built", row({}, { sizes: { body: { heightMm: 100 } } })],
  ["no sizes", row({}, {})],
  ["a drawn arm alone, reaching past the box (S4: forms never grow the item)", row({}, { forms: { arms: { path: [{ x: 0, y: 0 }, { x: 1.4, y: 0 }] } } })],
  ["the same drawn arm with a smaller body typed", row({}, { forms: { arms: { path: [{ x: 0, y: 0 }, { x: 1.4, y: 0 }] } }, sizes: { body: { heightMm: 100 } } })],
  ["a holder-only candlestick (its candle above the row's height) with no sizes", row({}, { candles: { holderOnly: true } })],
  ["a holder-only candlestick with a smaller body typed", row({}, { candles: { holderOnly: true }, sizes: { body: { heightMm: 100 } } })],
  ["a candlestick's candles in `sizes` (theirs is CandleSpec — R1)", row({}, { sizes: { candles: { heightMm: 2000 } } })],
  ["a size on a part the style does not build", row({}, { sizes: { shade: { heightMm: 2000 } } })],
];
for (const [what, p] of none) assert(fitDimensions(p) === null, `${what}: null`);
// Why the no-sizes build is still made (S4): the drawn arm reaches past the ⌀ with or without a size,
// so the sized build alone would read "wider than the row" and grow it for a FORM.
{
  const drawn = none[3][1];
  const sized = extents(drawn);
  const plain = extents(bare(drawn));
  console.log(`  drawn arm + body 100: the row ⌀400, built ${sized.x.toFixed(1)} sized / ${plain.x.toFixed(1)} without sizes`);
  assert(sized.x > 400 && sized.x <= plain.x + 1, "…the drawn arm passes the ⌀ only as far as it does without sizes — the baseline is what says null");
}

// ── a row the room cannot build is no growth, never a throw ───────────────────────────────────────
{
  const broken = row({ dimensions: { heightMm: Number.NaN } as Dimensions }, { sizes: { body: { heightMm: 600 } } });
  let threw = false;
  let out: Dimensions | null = null;
  try {
    out = fitDimensions(broken);
  } catch {
    threw = true;
  }
  assert(!threw && (out === null || neverSmaller({ heightMm: 0 }, out)), `a row with no height to build does not throw (${fmt(out)})`);
}

// ── the classic chandelier: how long a fit takes ──────────────────────────────────────────────────
{
  const ch = row(
    { id: "fit-chandelier", name: "נברשת", category: "chandeliers", layer: "ceiling", dimensions: { diameterMm: 1000, heightMm: 800 }, categoryFields: { arms: 8 } },
    { symbolStyle: "arms", sizes: { arms: { reachMm: 700 }, column: { heightMm: 900 } } },
  );
  fitDimensions(ch); // warm
  const t0 = performance.now();
  const d = fitDimensions(ch);
  const ms = performance.now() - t0;
  console.log(`  time ${ms.toFixed(0)} ms — the classic chandelier, its arms and column typed (${fmt(d)})`);
  assert(!!d && d.diameterMm! > 1000 && d.heightMm > 800 && neverSmaller(ch.dimensions, d), "…grows both its ⌀ and its height");
  assert(ms < 2000, `…in under 2 s (${ms.toFixed(0)} ms; aim 400)`);
}

console.log("part-fit: all ok");

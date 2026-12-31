// npm run check:added-parts — "+ חלק" (plan docs/superpowers/plans/2026-12-16-part-shapes-6-arrange.md
// Task 12): over EVERY parity row of the kinds with parts, each part offered changes the build and shows
// it, add then remove gives back the look it started from as its panels store it (and its build, to the
// digit), and `addedParts` is cleaned;
// the candlestick's finial stands on the turned axis, takes the turned pass and a size, and lifts the
// centre candle onto it.
import { inItsStyle, parityRows } from "@/scripts/scene-parity-core";
import { solidsOf, type Solid } from "@/lib/build-sheet/solids";
import { itemScene } from "@/lib/scene/item-scene";
import { sceneHash } from "@/lib/scene/parity";
import { builtPieces } from "@/lib/scene/pieces";
import { resolveFootprint } from "@/lib/studio/footprint";
import { addablePartsOf, addPart, addsPart, cleanAddedParts, removable, removePart, removesPart } from "./added-parts";
import { turnedGallery } from "./part-forms";
import { formOf } from "./part-registry";
import { candlePatch, candleSpecOf } from "./candles";
import { chandelierPatch } from "./chandelier";
import { chairDesignOf, chairDesignPatch } from "./chair";
import { lampPatch, lampSpecOf } from "./lamp";
import { drawStyleOf, symbolOf, type SymbolKind } from "./symbols";
import type { MapAppearance, Product } from "./types";

const started = Date.now();
let failed = 0;
const fail = (what: string) => {
  failed++;
  console.error(`  FAIL ${what}`);
};
const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};

// ── Cleaned: only the parts a kind builds when added, once, in the registry's order ─────────────────
assert(JSON.stringify(cleanAddedParts("candlestick", ["seat", "finial", 3, "finial", "guards"])) === '["finial"]', "a candlestick keeps its finial alone — a seat, a number, a repeat and a switched part dropped");
assert(cleanAddedParts("chair", ["finial"]) === undefined && cleanAddedParts("candlestick", "finial") === undefined && cleanAddedParts(undefined, ["finial"]) === undefined, "another kind, a string, no kind: nothing");
assert(cleanAddedParts("candlestick", []) === undefined, "an empty list is no list");
assert(formOf("candlestick", "finial") === "turned" && turnedGallery("candlestick", "finial").length === 4, "the finial is a turned part with its four tiles (L13)");
assert(addsPart("candlestick", "guards") && addsPart("candlestick", "finial") && !addsPart("candlestick", "cup") && !addsPart("vase", "handles"), "added by a switch, or as an added part; a cup and a vase's handles are not (census)");

// ── Every row: what is offered shows, changes the build, and comes off again ─────────────────────────
const KINDS: readonly SymbolKind[] = ["candlestick", "chandelier", "chair", "lamp", "vase"];
const hashOf = (p: Product) => {
  try {
    return sceneHash(itemScene(p).scene);
  } catch {
    return null;
  }
};
/** The look as its panels store it: each switched field through its panel's own patch, keys sorted — a
 *  row saved before a panel normalised it (`armShades: false`, an upper-case trim) compares as the panel
 *  would have stored it. */
const sorted = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(sorted) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted((v as Record<string, unknown>)[k])])) : v;
const canon = (a: MapAppearance, style: string | undefined) =>
  JSON.stringify(
    sorted({
      ...a,
      candles: candlePatch(candleSpecOf(a), {}),
      chandelier: chandelierPatch(style, a.chandelier, {}),
      chair: chairDesignPatch(chairDesignOf(a), {}),
      lamp: lampPatch(lampSpecOf(a), {}),
    }),
  );
let rows = 0;
let offered = 0;
let had = 0;
const byPart = new Map<string, number>();
// Parts a row builds itself that "הסרת החלק" offers (removable): taken out, or withheld by the probe.
let removed = 0;
const withheld: string[] = [];
for (const { product } of parityRows()) {
  const kind = symbolOf(product, resolveFootprint(product));
  if (!kind || !KINDS.includes(kind) || !product.appearance) continue;
  rows++;
  const style = drawStyleOf(product);
  const built = builtPieces(itemScene(product).scene);
  const before = hashOf(product);
  for (const part of addablePartsOf(kind, style, built, product)) {
    if (part.has) {
      had++;
      // A part the row builds ITSELF (PR #62 review): the button is offered only where the probe shows it
      // gone, and what it offers really takes the part out.
      if (!removable(product.appearance, kind, part.key)) continue;
      const tag = `${kind}/${style ?? "-"}/${part.key} on ${product.id.slice(0, 8)}`;
      if (removesPart(product, kind, part.key, style)) {
        removed++;
        const gone = builtPieces(itemScene({ ...product, appearance: removePart(product.appearance, kind, part.key, style) }).scene);
        if (gone.has(part.key)) fail(`${tag}: offered for removal, but still built`);
      } else withheld.push(tag);
      continue;
    }
    offered++;
    const tag = `${kind}/${style ?? "-"}/${part.key} on ${product.id.slice(0, 8)}`;
    byPart.set(`${kind}.${part.key}`, (byPart.get(`${kind}.${part.key}`) ?? 0) + 1);
    if (!part.hint) fail(`${tag}: no hint`);
    const look = addPart(product.appearance, kind, part.key, style);
    const added: Product = { ...product, appearance: look };
    if (hashOf(added) === before) fail(`${tag}: adding it changes nothing`);
    if (!builtPieces(itemScene(added).scene).has(part.key)) fail(`${tag}: added, but not built`);
    const back = removePart(look, kind, part.key, style);
    if (canon(back, style) !== canon(product.appearance, style)) fail(`${tag}: add then remove is not the look it started from`);
    if (hashOf({ ...product, appearance: back }) !== before) fail(`${tag}: add then remove is not the build it started from`);
  }
}
console.log(`  ..   built parts: ${removed} come off, ${withheld.length} withheld by the probe${withheld.length ? ` (${withheld.slice(0, 6).join("; ")}${withheld.length > 6 ? "; …" : ""})` : ""}`);
console.log(`  ..   ${rows} rows: ${offered} parts offered, ${had} listed as had — ${[...byPart].map(([k, n]) => `${k} ${n}`).join(", ")}`);
assert(offered > 0 && (byPart.get("candlestick.finial") ?? 0) > 0 && (byPart.get("candlestick.guards") ?? 0) > 0 && (byPart.get("chandelier.armShades") ?? 0) > 0, "the census's parts are offered: a finial, guards, arm shades");

// ── A tiered candelabrum's own drops come off (PR #62 review): its style hangs some unasked, so the
// off-switch stores an explicit "none" — it used to be dropped as the default, and the drops stayed.
{
  // A row laid by candleTiers (a turned ring lays its own tiers, and hangs no drops unasked).
  const asTiered = (p: Product): Product => {
    const own = { ...p.appearance!, symbolStyle: "tiered" } as MapAppearance;
    return { ...p, appearance: { ...own, candles: candlePatch(candleSpecOf(own), { drops: null }) as MapAppearance["candles"] } };
  };
  const tiered = parityRows()
    .map((r) => r.product)
    .filter((p) => symbolOf(p, resolveFootprint(p)) === "candlestick")
    .map(asTiered)
    .find((p) => builtPieces(itemScene(p).scene).has("drops"))!;
  assert(!!tiered, "a tiered candelabrum hangs drops unasked");
  assert(removesPart(tiered, "candlestick", "drops", "tiered") && removePart(tiered.appearance!, "candlestick", "drops", "tiered").candles?.drops === "none", "…\"הסרת החלק\" takes them off, storing drops: none");
}

// ── The finial: on the axis's top, the centre candle on it, shaped and sized as a turned part ─────────
const axial = (p: Product, piece: string): Solid[] =>
  solidsOf(itemScene(p).scene).filter((s) => s.piece === piece && Math.abs(s.box.min.x + s.box.max.x) < 4 && Math.abs(s.box.min.y + s.box.max.y) < 4);
const ring = parityRows()
  .map((r) => inItsStyle(r.product))
  .find((p) => symbolOf(p, resolveFootprint(p)) === "candlestick" && drawStyleOf(p) === "ring" && axial(p, "candles").length > 0 && axial(p, "neck").length > 0);
assert(!!ring, "a ring candelabrum with a centre candle and a neck");
const look = (extra: Partial<MapAppearance>): Product => ({ ...ring!, appearance: { ...ring!.appearance!, ...extra } });
const crowned = look({ addedParts: ["finial"] });
const top = Math.max(...axial(ring!, "neck").map((s) => s.box.max.z), ...axial(ring!, "body").map((s) => s.box.max.z));
const finial = axial(crowned, "finial");
assert(finial.length === 1 && Math.abs(finial[0].box.min.z - top) < 1, `the finial stands on the axis's top (${Math.round(top)} mm)`);
const lift = finial[0].box.max.z - finial[0].box.min.z;
const candleZ = (p: Product) => Math.min(...axial(p, "candles").map((s) => s.box.min.z));
assert(Math.abs(candleZ(crowned) - candleZ(ring!) - lift) < 1, `the centre candle stands on it — lifted ${Math.round(lift)} mm`);
assert(Math.abs(Math.min(...axial(crowned, "cup").map((s) => s.box.min.z)) - finial[0].box.max.z) < 1, "its cup sits on the finial's top");
// …and its flame with it (PR #62 review): the centre emitter, on the axis, is lifted by the finial too.
const centreFlameZ = (p: Product) => Math.max(...itemScene(p).scene.nodes.flatMap((n) => (n.kind === "emitter" && Math.hypot(n.at.x, n.at.y) < 4 ? [n.at.z] : [])));
assert(Math.abs(centreFlameZ(crowned) - centreFlameZ(ring!) - lift) < 1, `the centre flame rises with it (${Math.round(centreFlameZ(ring!))} → ${Math.round(centreFlameZ(crowned))} mm)`);
const hc = hashOf(crowned);
assert(hashOf(look({ addedParts: ["finial"], forms: { finial: { preset: "spire" } } })) !== hc, "the finial takes the turned pass (חוד)");
const sized = look({ addedParts: ["finial"], sizes: { finial: { heightMm: 120, diameterMm: 80 } } });
const sf = axial(sized, "finial")[0];
assert(!!sf && Math.abs(sf.box.max.z - sf.box.min.z - 120) < 2 && Math.abs(sf.box.max.x - sf.box.min.x - 80) < 2, "and a size: 12 ס״מ tall, ⌀ 8 ס״מ");
assert(hashOf(look({ addedParts: [] })) === hashOf(ring!) && hashOf(look({ addedParts: ["seat"] as string[] })) === hashOf(ring!), "an empty or a foreign list builds as none");
const lantern = parityRows()
  .map((r) => r.product)
  .find((p) => symbolOf(p, resolveFootprint(p)) === "candlestick" && drawStyleOf(p) === "lantern");
assert(!!lantern && !builtPieces(itemScene({ ...lantern, appearance: { ...lantern.appearance!, addedParts: ["finial"] } }).scene).has("finial"), "a lantern has no turned axis: no finial, so none is offered");

if (failed) {
  console.error(`check:added-parts: ${failed} failed`);
  process.exit(1);
}
console.log(`check:added-parts: ok (${((Date.now() - started) / 1000).toFixed(1)} s)`);

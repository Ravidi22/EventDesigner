// npm run check:items — the self-check of ./items.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { Footprint } from "@/lib/studio/footprint";
import { resolveFootprint } from "@/lib/studio/footprint";
import type { MapAppearance, Product } from "@/lib/catalog/types";
import { CANDLE_STYLES, SYMBOL_STYLES, type SymbolKind, symbolOf } from "@/lib/catalog/symbols";
import { flowerDrawSpecOf } from "@/lib/catalog/flower-spec";
import { DEFAULT_TONE } from "@/components/item-symbol";
import { type ItemBuild } from "./collect";
import { type ItemContext } from "./item-context";
import { polygonAreaMm2 } from "@/lib/studio/geometry";
import { ENVELOPE } from "./materials";
import { type MaterialRef, type Part, transform, vec3 } from "./types";
import type { Material } from "@/lib/catalog/material";
import type { PieceLooks } from "@/lib/catalog/pieces";
import type { CandleSpec } from "@/lib/catalog/candles";
import { RELIEF_MM, type GlassSpec } from "@/lib/catalog/glass";
import { WALL_MOUNT_MM, type LampSpec } from "@/lib/catalog/lamp";
import { candlesIn, candlestickFinishesOf, candlestickLookOf, chairFinishesOf, chairLookOf, chairLookOfRow, chairParts, chairRequest, darkened, FIRE, itemBody, PLAN_ONLY_STYLES, PLATE_MM, ROD_MM, turnPart, vesselFinishesOf, vesselForm, vesselFormOf, vesselInside, vesselLookOf, vesselRimShare, WAX, withGlass } from "./items";
import { itemScene } from "./item-scene";
import { applyTransform } from "./frame";
import { normalizeScene } from "./parity";
import { SceneCollector } from "./collect";
import { refKey } from "./item-primitives";
import { partBox } from "@/lib/build-sheet/solids";
import { chairRing } from "./tables";
import type { BodyNode, SceneNode } from "./types";
import { finishesFor, type Pattern } from "@/lib/catalog/finish";
import type { ChairFinishes, ChairLook } from "./items";
import { MATERIAL_TONE } from "@/lib/catalog/material";
import type { DesignTable } from "@/lib/design-document/types";

// ponytail: self-check. Run: npm run check:items
const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    console.error("FAIL", msg);
    process.exit(1);
  }
};
const ctxOf = (footprint: Footprint, heightMm: number, extra: Partial<ItemContext> = {}): ItemContext => {
  const w = footprint.kind === "circle" ? footprint.diameterMm : footprint.kind === "rect" || footprint.kind === "ellipse" ? footprint.widthMm : 0;
  const d = footprint.kind === "circle" ? footprint.diameterMm : footprint.kind === "rect" || footprint.kind === "ellipse" ? footprint.depthMm : 0;
  return { product: undefined, resolved: undefined, footprint, widthMm: w, depthMm: d, heightMm, tone: DEFAULT_TONE.candlestick, count: 1, author: false, ...extra };
};
/** A lamp ROW's context, as lib/scene/tables.ts builds one: the appearance on its product and its
 *  finishes resolved off it (a lamp reads its parts' own levels off the row). */
const lampRowCtx = (footprint: Footprint, heightMm: number, appearance: Record<string, unknown>, extra: Partial<ItemContext> = {}): ItemContext => {
  const a = appearance as unknown as MapAppearance;
  const product: Product = { id: "lamp-ctx", name: "מנורה", category: "lamps", layer: "table", dimensions: { widthMm: 400, depthMm: 400, heightMm }, categoryFields: {}, styleTags: [], variants: [], appearance: a };
  const finishes = finishesFor(a, "lamp", product.id);
  return ctxOf(footprint, heightMm, { product, ...(Object.keys(finishes).length ? { finishes } : {}), ...extra });
};
/** A candlestick ROW's context, as lib/scene/tables.ts builds one: the appearance on its product and
 *  its finishes resolved off it (a candlestick reads its parts' own levels off the row). */
const candleRowCtx = (footprint: Footprint, heightMm: number, appearance: Record<string, unknown>, extra: Partial<ItemContext> = {}): ItemContext => {
  const a = appearance as unknown as MapAppearance;
  const style = (extra.drawStyle ?? a.symbolStyle) as string | undefined;
  const product: Product = { id: "candle-ctx", name: "פמוט", category: "candlesticks", layer: "table", dimensions: { widthMm: 400, depthMm: 400, heightMm }, categoryFields: {}, styleTags: [], variants: [], appearance: a };
  const finishes = finishesFor(a, "candlestick", product.id, style);
  return ctxOf(footprint, heightMm, { product, ...(Object.keys(finishes).length ? { finishes } : {}), ...extra });
};
/** A chair's finishes read off an appearance — the one way in (chairFinishesOf). */
const looksOf = (appearance: Record<string, unknown>): ChairFinishes => chairFinishesOf(appearance as unknown as MapAppearance);
const waxCandles = (b: ItemBuild) => b.parts.filter((p) => p.shape === "cylinder" && p.material?.colour === WAX);

// §5.3 — the candle spec (lib/catalog/candles.ts). No spec = the candles it always built.
const ring5 = (extra: Partial<ItemContext>) => itemBody("candlestick", ctxOf({ kind: "circle", diameterMm: 400 }, 600, { count: 5, drawStyle: "ring", ...extra }));
const lathesOf = (b: ItemBuild) => b.parts.filter((p) => p.shape === "lathe").length;
assert(lathesOf(ring5({})) === lathesOf(ring5({ candles: undefined })), "(no spec builds what it built)");
assert(lathesOf(ring5({ candles: { guard: "tulip" } })) - lathesOf(ring5({})) === 5, "a tulip guard round each of five candles");
const tallPillar = ring5({ candles: { kind: "pillar", heightMm: 200 } });
assert(waxCandles(tallPillar).some((p) => (p as { h: number }).h > 150), "a pillar candle stands its own real height");
const hadorit = ring5({ candles: { kind: "hadorit" } });
assert(lathesOf(hadorit) >= 5, "a הידורית is a glass cup with its wax in it");
assert(ring5({ candles: { armShape: "s" } }).parts.filter((p) => p.shape === "sphere").length > ring5({}).parts.filter((p) => p.shape === "sphere").length + 40, "S-arms are curves of beads, not bars");
assert(ring5({ candles: { drops: "full" } }).parts.filter((p) => p.shape === "sphere").length - ring5({}).parts.filter((p) => p.shape === "sphere").length === 4 * 8, "full drops: a chain of three and a pear under each of the four arms and between them");
const rods = itemBody("candlestick", ctxOf({ kind: "rect", widthMm: 600, depthMm: 160 }, 600, { count: 5, drawStyle: "rods" }));
const rodTops = rods.parts.filter((p) => p.shape === "cylinder" && (p as { rBottom: number }).rBottom === ROD_MM).map((p) => (p as { h: number }).h);
assert(rodTops.length === 5 && new Set(rodTops.map((x) => Math.round(x))).size === 5, "rods on a base: five rods at five heights (stepped)");
assert(lathesOf(rods) === 5, "…each candle in its glass");

// SH-3: which pictures' versions the ROOM builds. Every style of a kind built at one size: a kind in
// PLAN_ONLY_STYLES builds one body whatever its style, every other kind at least two — the editor's
// "plan only" label is true, and turns stale (this fails) the day one of them is built. A curtain is
// built on its rail (build.ts), not here.
for (const [k, set] of Object.entries(SYMBOL_STYLES)) {
  if (!set || k === "curtain") continue;
  const kind = k as SymbolKind;
  const f = set.sample(set.styles[0]);
  const built = (st: string) => JSON.stringify(itemBody(kind, ctxOf(f, 1200, { drawStyle: st as ItemContext["drawStyle"], count: 6, tone: "#b08850" })));
  const first = built(set.styles[0]);
  assert(first === built(set.styles[0]), `${kind}: one style builds the same body twice`);
  const varies = set.styles.slice(1).some((st) => built(st) !== first);
  assert(varies === !PLAN_ONLY_STYLES.has(kind), `${kind}: its styles ${varies ? "change" : "do not change"} the room — PLAN_ONLY_STYLES says otherwise`);
}

const top = (p: Part) => (p.shape === "box" || p.shape === "cylinder" || p.shape === "extrude" || p.shape === "ribbon" ? p.at.z + p.h : p.shape === "sphere" ? p.at.z + p.r : p.shape === "lathe" ? Math.max(...p.profile.map((q) => q.z)) + p.at.z : p.at.z);

// A five-arm ring: five candles, five flames at the top.
const ring = itemBody("candlestick", ctxOf({ kind: "circle", diameterMm: 300 }, 600, { count: 5, drawStyle: "ring" }));
assert(waxCandles(ring).length === 5, `a 5-arm ring has 5 candles (${waxCandles(ring).length})`);
assert(ring.emitters.length === 5 && ring.emitters.every((e) => e.at.z >= 540 && e.at.z <= 600), "…and five flames at the candles' tops, within a tenth of 600");
assert(ring.emitters.some((e) => e.at.z === 600 && e.at.x === 0 && e.at.y === 0), "the odd count's centre candle crowns it at h");
assert(ring.parts.every((p) => top(p) <= 600 + 1e-9), "nothing stands above the row's height");

// A row: three candles along x on a bar at half height.
const row = itemBody("candlestick", ctxOf({ kind: "rect", widthMm: 800, depthMm: 120 }, 300, { count: 3 }));
const rowCandles = waxCandles(row);
assert(rowCandles.length === 3, "a long piece with no style is a row of 3");
const xs = rowCandles.map((p) => p.at.x).sort((a, b) => a - b);
assert(xs[0] < -300 && xs[2] > 300 && Math.abs(xs[1]) < 1e-6 && rowCandles.every((p) => Math.abs(p.at.y) < 1e-6), `…spread along x over 0.84 L (${xs.map((x) => Math.round(x)).join(", ")})`);
const tall = itemBody("candlestick", ctxOf({ kind: "rect", widthMm: 120, depthMm: 800 }, 300, { count: 3 }));
assert(waxCandles(tall).every((p) => Math.abs(p.at.x) < 1e-6) && waxCandles(tall).some((p) => p.at.y > 300), "a row stored deep runs along y");

// Every style builds, lights as many flames as it has candles, and keeps under its height.
const thirteen = itemBody("candlestick", ctxOf({ kind: "circle", diameterMm: 500 }, 900, { count: 13, drawStyle: "tiered" }));
assert(thirteen.emitters.length === 13 && waxCandles(thirteen).length === 13, "a 13-arm tiered piece lights 13");
for (const style of ["sleeves", "cluster", "floating", "powder", "pillars"] as const) {
  const b = itemBody("candlestick", ctxOf({ kind: "circle", diameterMm: 300 }, 400, { count: 5, drawStyle: style }));
  assert(b.emitters.length === 5, `${style}: 5 flames (${b.emitters.length})`);
  assert(b.parts.every((p) => top(p) <= 400 + 1e-9) && b.emitters.every((e) => e.at.z <= 400), `${style}: under its height`);
}
const lantern = itemBody("candlestick", ctxOf({ kind: "rect", widthMm: 200, depthMm: 200 }, 350, { count: 5, drawStyle: "lantern" }));
assert(lantern.emitters.length === 1 && lantern.parts.every((p) => top(p) <= 350 + 1e-9), "a square lantern is one lantern whatever its count, under its height");
const sleeves = itemBody("candlestick", ctxOf({ kind: "circle", diameterMm: 300 }, 400, { count: 5, drawStyle: "sleeves" }));
assert(sleeves.parts.filter((p) => p.material?.kind === "glass").length === 5, "sleeves: a glass round every candle");
const glasses = sleeves.parts.filter((p) => p.material?.kind === "glass");
assert(glasses.every((p) => p.shape === "lathe" && p.profile[p.profile.length - 1].r === 0 && p.profile[2].z > p.profile[1].z), "…open at the top (a lathe with a floor and a rim, never a lidded cylinder — QA CN-1)");
const flameTop = Math.max(...sleeves.emitters.map((e) => e.at.z));
assert(glasses.some((p) => p.shape === "lathe" && p.at.z + p.profile[2].z > flameTop), "…and taller than the flame it shelters");
const lanternRow = itemBody("candlestick", ctxOf({ kind: "rect", widthMm: 900, depthMm: 200 }, 350, { count: 3, drawStyle: "lantern" }));
assert(lanternRow.emitters.length === 3, "three lanterns in a row");
const trough = itemBody("candlestick", ctxOf({ kind: "rect", widthMm: 1200, depthMm: 300 }, 250, { count: 1, drawStyle: "fire", fire: { flame: "burner" } }));
assert(trough.emitters.length === Math.floor((1200 - 180) / 130) && trough.emitters.every((e) => e.strength === FIRE), "a fire trough's flames follow its length, not its count");
const bowl = itemBody("candlestick", ctxOf({ kind: "circle", diameterMm: 600 }, 300, { count: 1, drawStyle: "fire" }));
assert(bowl.emitters.length >= 6, "a fire bowl has a ring of flames");
// §5.4: a LOW body (12 cm, never the row's height), white pebbles round the burner, a frame on ask.
const troughTop = Math.max(...trough.parts.filter((p) => p.shape === "box").map((p) => (p as { at: { z: number }; h: number }).at.z + (p as { h: number }).h));
assert(troughTop <= 130, `the trough is a low body, not a block the row's height (${troughTop})`);
assert(trough.instanced.length > 50 && trough.instanced.every((r) => r.key.startsWith("pebble:#f2f0ea")), "white pebbles fill the trough round its burner");
const framedT = itemBody("candlestick", ctxOf({ kind: "rect", widthMm: 1200, depthMm: 300 }, 250, { count: 1, drawStyle: "fire", fire: { flame: "burner", stones: "frame", guard: true } }));
assert(framedT.instanced.some((r) => r.at.at.z === 0) && framedT.parts.filter((p) => p.material?.kind === "glass").length === 4, "a frame of stones on the table round it; a glass guard of four panes");
// A long one burns candles unless the row says burner (Alik's photograph, 2027-01-02): a white box, stones
// shared by the room, a flame in every glass — and only a few real lights, held off the white stones.
const candles = itemBody("candlestick", ctxOf({ kind: "rect", widthMm: 3000, depthMm: 300 }, 50, { count: 1, drawStyle: "fire" }));
const votives = candles.instanced.filter((r) => r.key.startsWith("votive:"));
const glows = candles.emitters.filter((e) => e.glowOnly);
const lights = candles.emitters.filter((e) => !e.glowOnly);
assert(votives.length > 30 && glows.length === votives.length && new Set(votives.map((r) => r.key)).size === 1, "a candle trough: one flame to a glass, every glass one shared shape");
assert(lights.length > 5 && lights.length <= Math.ceil(votives.length / 3) && Math.min(...lights.map((e) => e.at.z)) > Math.max(...glows.map((e) => e.at.z)) + 80, "…one real light to three, over the row");
assert(new Set(candles.instanced.map((r) => r.key)).size <= 25 && candles.instanced.every((r) => r.fine), "…its stones at most six shapes in four colours, drawn simpler far off");
assert(candles.parts.filter((p) => p.shape === "box").every((p) => top(p) <= 90 + 1e-9), "…in a box 9 cm high");
const turnedTrough = itemBody("candlestick", ctxOf({ kind: "rect", widthMm: 300, depthMm: 3000 }, 50, { count: 1, drawStyle: "fire" }));
assert(turnedTrough.emitters.length === candles.emitters.length && turnedTrough.emitters.every((e) => Math.abs(e.at.x) < 1), "…and runs along its longer side");
const crystal = itemBody("candlestick", ctxOf({ kind: "circle", diameterMm: 300 }, 600, { count: 4, drawStyle: "ring", tone: "#f7f6fc" }));
assert(crystal.parts.some((p) => p.shape === "box" && p.material?.kind === "glass"), "a crystal piece's arms are faint glass, not white metal");

// Chairs.
// Plain, a style is drawn as its measured model (chairs.ts STYLE_MODEL): a turned Tiffany, not a sketch of
// one. A design no model reads (a skirt) keeps the style's own recipe.
const tiffany = chairParts("chiavari", 420, 340, 900, "#f7f6fc");
assert(tiffany.parts.length > 20 && tiffany.parts.filter((p) => p.piece === "seat").every((p) => (p.material ?? tiffany.material).colour === "#f7f6fc") && !tiffany.parts.some((p) => p.shape === "sphere" && p.r > 20), "a plain chiavari is the measured one: bamboo rods, its seat in the row's own colour, no ball on a post");
const SKIRTED = { skirt: "straight" } as const;
const recipeLook = (tone: string, extra: Record<string, unknown> = {}) => chairLookOf(tone, undefined, undefined, { ...SKIRTED, ...extra });
const chiavari = chairParts("chiavari", 420, 340, 900, recipeLook("#f7f6fc"));
assert(chiavari.parts.filter((p) => p.piece === "seat").every((p) => p.shape === "sheet" && !!p.closed && Math.min(...p.rows.flat().map((v) => v.z)) === 410 && Math.max(...p.rows.flat().map((v) => v.z)) === 450), "the recipe: a stuffed seat 40 thick under 450");
assert(chairParts("chiavari", 420, 340, 900, chairLookOf("#b98c5e", "wood", undefined, SKIRTED)).parts.some((p) => p.shape === "extrude" && p.piece === "seat" && p.at.z === 410 && p.h === 40), "…a wooden one a flat board, its edge rounded");
assert(Math.abs(Math.max(...chiavari.parts.map(top)) - 900) < 1e-6, "…and its posts reach 900");
// Its back legs run on up as the posts, built as two pieces split at the seat's underside (plan
// 2026-12-16 part shapes 7, G8): four round legs, two round posts over the back two.
assert(chiavari.parts.filter((p) => p.shape === "cylinder" && p.piece === "legs").length === 4 && chiavari.parts.filter((p) => p.shape === "cylinder" && p.piece === "frame").length === 2, "…on four round legs, the back two running on up as its posts");
for (const style of ["dining", "crossback", "ghost", "folding", "armchair", "bench"] as const) {
  const c = chairParts(style, 450, 450, 900, "#e4dfd6");
  assert(c.parts.length > 0 && Math.max(...c.parts.map((p) => partBox(p)?.max.z ?? 0)) <= 900 + 1e-9, `${style} builds under 900`);
  assert(Math.min(...c.parts.map((p) => p.at.z)) === 0, `${style} stands on the floor`);
}
assert(chairParts("ghost", 450, 450, 900, "#f7f6fc").material.opacity === 0.35, "a ghost chair is see-through");
assert(Math.max(...chairParts("bench", 1500, 400, 900, "#e4dfd6").parts.map(top)) === 450, "a bench has no back: nothing above its seat");
const pouf = chairParts("stool", 400, 400, 450, "#ece7f5");
assert(pouf.parts.some((p) => p.shape === "cylinder" && p.rBottom === 200), "a stool is a pouf: a cylinder of the footprint's radius");
assert(chairRequest("chiavari", 420.4, 340, 900, "#f7f6fc", transform(vec3(0, 0, 0)), { type: "chair" }).key === "chair:chiavari:#f7f6fc:420x340x900", "a chair's instance key");
const roundChair = itemBody("chair", ctxOf({ kind: "circle", diameterMm: 400 }, 450, { tone: "#ece7f5" }));
assert(roundChair.instanced.length === 1 && roundChair.instanced[0].key.startsWith("chair:stool:"), "a round chair footprint is a pouf, instanced");

// A lamp glows once; a vase is two lathes; a runner is a strip with two points.
const lamp = itemBody("lamp", ctxOf({ kind: "circle", diameterMm: 300 }, 500, { tone: DEFAULT_TONE.lamp }));
assert(lamp.emitters.length === 1 && lamp.emitters[0].colour === ENVELOPE.bulb && lamp.emitters[0].strength === 1, "a lamp has one bulb");
assert(lamp.parts.some((p) => p.shape === "lathe" && p.profile[0].r === 150 && p.profile[1].r === 96 && p.profile[1].z === 500), "its shade runs from the full rim to 0.64 of it at the top");
const vase = itemBody("vase", ctxOf({ kind: "circle", diameterMm: 200 }, 300, { tone: DEFAULT_TONE.vase }));
assert(vase.parts.length === 2 && vase.parts.every((p) => p.shape === "lathe") && vase.material.kind === "glass", "a pale vase is two lathes of glass");
assert(itemBody("vase", ctxOf({ kind: "circle", diameterMm: 200 }, 300, { tone: "#c9a24a" })).material.kind === "gloss", "a gold one is glazed");
// §4 / QA MT-1: a material the row says wins over the guess — a white vase in CERAMIC is glazed, not
// clear glass; a gold one in METAL is metal; clear glass stays clear whatever the colour.
assert(itemBody("vase", ctxOf({ kind: "circle", diameterMm: 200 }, 300, { tone: "#ffffff", material: "ceramic" })).material.kind === "gloss", "a white vase made of ceramic is glazed, not glass");
assert(itemBody("vase", ctxOf({ kind: "circle", diameterMm: 200 }, 300, { tone: "#c9a24a", material: "metal" })).material.kind === "metal", "a gold vase made of metal is metal");
const clear = itemBody("vase", ctxOf({ kind: "circle", diameterMm: 200 }, 300, { tone: "#c9a24a", material: "glass-clear" })).material;
assert(clear.kind === "glass" && clear.colour !== "#c9a24a", "clear glass stays clear whatever the shade's colour");
assert(itemBody(null, ctxOf({ kind: "rect", widthMm: 600, depthMm: 600 }, 400, { tone: "#888888", material: "marble" })).material.texture === "marble", "the fallback body is built in its material");
const runner = itemBody("runner", ctxOf({ kind: "rect", widthMm: 400, depthMm: 2400 }, 8, { tone: DEFAULT_TONE.runner }));
assert(runner.parts.filter((p) => p.shape === "extrude").length === 2 && runner.parts.some((p) => p.shape === "box" && p.rotDeg === 90 && p.w === 2400 - 240), "a runner stored deep runs along y with a point at each end");
// …with a contour (lib/catalog/border.ts): a ring on its top in the band's colour, no tassels when
// it says no fringe.
const hemmed = itemBody("runner", ctxOf({ kind: "rect", widthMm: 400, depthMm: 2400 }, 8, { tone: DEFAULT_TONE.runner, border: { widthMm: 30, colour: "#c9a24a", fringe: false } }));
const runnerRings = hemmed.parts.filter((p) => p.shape === "extrude" && p.at.z === 8);
assert(runnerRings.length === 1 && runnerRings[0].shape === "extrude" && runnerRings[0].holes?.length === 1 && runnerRings[0].material?.colour === "#c9a24a", "a hemmed runner wears its band on top");
assert(!hemmed.parts.some((p) => p.shape === "sphere"), "…and no tassels when the contour says no fringe");

// A centrepiece stands its flowers on a plate; an arrangement has none.
const centre = itemBody("centerpiece", ctxOf({ kind: "circle", diameterMm: 400 }, 350, { tone: DEFAULT_TONE.centerpiece }));
assert(centre.parts[0].shape === "cylinder" && centre.parts[0].h === PLATE_MM && centre.instanced.length > 0, "a centrepiece: a plate and instanced heads");
assert(centre.instanced.every((r) => r.at.at.z >= PLATE_MM - 1e-9), "…standing on the plate");
const flowers = itemBody("flowers", ctxOf({ kind: "circle", diameterMm: 400 }, 350, { tone: DEFAULT_TONE.flowers }));
assert(flowers.instanced.some((r) => r.key.startsWith("flower:")) && !flowers.parts.some((p) => p.shape === "cylinder" && p.h === PLATE_MM), "an arrangement with no row still blooms, without a plate");
assert(JSON.stringify(flowers) === JSON.stringify(itemBody("flowers", ctxOf({ kind: "circle", diameterMm: 400 }, 350, { tone: DEFAULT_TONE.flowers }))), "the same arrangement builds the same twice");

// The floor kinds are ./floor-kinds.ts's now, and an unknown picture is the fallback.
const sofa = itemBody("sofa", ctxOf({ kind: "rect", widthMm: 1800, depthMm: 900 }, 800, { tone: DEFAULT_TONE.sofa }));
assert(sofa.parts.length > 1 && !sofa.parts.some((q) => q.shape === "extrude" && q.h === 800), "a sofa is built by the floor kinds (back, arms, cushions), not the fallback box");
assert(itemBody(null, ctxOf({ kind: "rect", widthMm: 300, depthMm: 300 }, 0)).parts[0].shape === "extrude", "no picture: the fallback");
// Lines only (a |_| drawn and never closed): a thin wall along the three drawn sides, not the box.
const cup = itemBody(null, ctxOf({ kind: "custom", open: true, outline: [{ x: -1000, y: -500 }, { x: -1000, y: 500 }, { x: 1000, y: 500 }, { x: 1000, y: -500 }] }, 900));
const cupArea = cup.parts.reduce((s, q) => s + (q.shape === "extrude" ? Math.abs(polygonAreaMm2(q.outline.outline)) : 0), 0);
assert(cupArea > 0 && cupArea < 4000 * 60, `lines only stands as a thin wall (${Math.round(cupArea)} mm²)`);
// Vessels by what their name says, else by their proportions.
assert(vesselForm("אגרטל מרטיני זהב 80", 200, 200, 800) === "trumpet", "a martini vase stands on a stem");
assert(vesselForm("פודיום לבן 90", 450, 450, 900) === "plinth" && vesselForm("מעמד פרספקס", 300, 300, 1000) === "plinth", "a plinth is a stand the flowers are set on");
assert(vesselRimShare({ name: "פודיום לבן 90", dimensions: { widthMm: 450, depthMm: 450, heightMm: 900 } }) === 1 && vesselRimShare({ name: "אגרטל", dimensions: { diameterMm: 200, heightMm: 300 } }) === 0.9, "…at its very top; flowers in a vase start just under its rim");
assert(vesselForm("צילינדר זכוכית מפוספס 50", 60, 60, 500) === "cylinder", "a cylinder is straight");
assert(vesselForm("קערה אובלית על רגל 60", 600, 300, 200) === "pedestal" && vesselForm("קערה שטוחה", 400, 400, 120) === "bowl", "a bowl on a foot has a pedestal; a bowl does not");
assert(vesselForm(undefined, 200, 200, 300) === "vase" && vesselForm(undefined, 60, 60, 500) === "cylinder" && vesselForm(undefined, 400, 400, 150) === "bowl", "…and nameless ones go by their proportions");
// §5.2 / QA VS-2: the style picked is the body built; no style = the guess, as before.
assert(vesselFormOf("bowl", "אגרטל מרטיני", 200, 200, 300) === "bowl" && vesselFormOf(undefined, "אגרטל מרטיני", 200, 200, 300) === "trumpet", "a style picked wins over the name; none = the name's guess");
const plainV = itemBody("vase", ctxOf({ kind: "circle", diameterMm: 300 }, 400, { tone: "#c9a24a" }));
const jar = itemBody("vase", ctxOf({ kind: "circle", diameterMm: 300 }, 400, { tone: "#c9a24a", drawStyle: "urn" }));
assert(plainV.parts.length === 2 && jar.parts.filter((p) => p.shape === "lathe").length === 2 && jar.parts.filter((p) => p.shape === "sphere").length > 20, "כד עם ידיות is a jar with two handles; a plain vase has none");
const handleXs = jar.parts.filter((p) => p.shape === "sphere").map((p) => (p as { at: { x: number } }).at.x);
assert(Math.max(...handleXs) > 150 && Math.min(...handleXs) < -150, "…one handle each side, standing out past the belly");
const latheSig = (bb: typeof jar) => JSON.stringify(bb.parts.filter((p) => p.shape === "lathe").map((p) => (p as { profile: unknown }).profile));
assert(new Set(["vase", "cylinder", "trumpet", "urn", "pedestal", "bowl"].map((st) => latheSig(itemBody("vase", ctxOf({ kind: "circle", diameterMm: 300 }, 400, { tone: "#c9a24a", drawStyle: st as ItemContext["drawStyle"] }))))).size === 6, "every vase style builds a body of its own");
// A row whose shapes carry their own body is built from them, whatever its category: a vase whose
// designer drew a bowl's profile is a lathe of that profile, not the vase recipe's guess from its
// name; the same row without a profile is the recipe's.
const drawnVase: Product = { id: "v", name: "אגרטל", category: "vases", layer: "table", dimensions: { diameterMm: 300, heightMm: 400 }, categoryFields: {}, styleTags: [], variants: [], appearance: { shape: "circle", content: "none", revolve: [{ r: 0.3, z: 0 }, { r: 1, z: 0.7 }, { r: 0.6, z: 1 }] } };
const own = itemBody("vase", ctxOf({ kind: "circle", diameterMm: 300 }, 400, { product: drawnVase, profile: drawnVase.appearance!.revolve, tone: "#ffffff" }));
assert(own.parts.length === 2 && own.parts[0].shape === "lathe" && Math.abs(Math.max(...(own.parts[0] as { profile: { r: number }[] }).profile.map((q) => q.r)) - 150) < 1e-6 && top(own.parts[0]) === 400, "a vase with a drawn profile is that profile, turned — and hollow");
assert(own.material.kind === "glass", "…in the vessel's own glass, not a flat solid (2026-11-13)");
assert(vesselInside([[0.3, 0], [1, 0.7], [0.6, 1]])[0][0] < 0.6 && vesselInside([[0.2, 0], [1, 0.5], [0.02, 1]]).length === 0, "a vessel's inside is a wall in from its opening; a closed top has none");
const { appearance: _a, ...plainVase } = drawnVase;
const recipe = itemBody("vase", ctxOf({ kind: "circle", diameterMm: 300 }, 400, { product: { ...plainVase, appearance: { shape: "circle", content: "none" } } }));
assert(recipe.parts.length !== own.parts.length || recipe.parts[0].shape !== "lathe" || JSON.stringify(recipe.parts[0]) !== JSON.stringify(own.parts[0]), "…and without one it is the recipe's vase");
// ── The profile is READ, never built beside the picture (2026-11-13, lib/catalog/body-profiles.ts) ──
const withProfile = (category: string, revolve: { r: number; z: number }[], d = 400, h = 600): Product => ({ id: "pp-" + category, name: "בדיקה", category, layer: "table", dimensions: { diameterMm: d, heightMm: h }, categoryFields: {}, styleTags: [], variants: [], appearance: { shape: "circle", content: "none", revolve } });
const cone = [{ r: 1, z: 0 }, { r: 0.1, z: 1 }];
// A lamp: the profile is its SHADE — still cloth, still lit; no stem under a shade that reaches the table.
const coneLamp = itemBody("lamp", ctxOf({ kind: "circle", diameterMm: 400 }, 600, { product: withProfile("lamps", cone), profile: cone, tone: DEFAULT_TONE.lamp }));
assert(coneLamp.emitters.length === 1 && coneLamp.material.kind !== "matte" && coneLamp.parts.filter((p) => p.shape === "lathe").length === 1, "a lamp whose profile has no neck is a lit shade standing on the table — not a matte solid with no light");
const wholeLamp = [{ r: 0.4, z: 0 }, { r: 0.08, z: 0.1 }, { r: 0.08, z: 0.5 }, { r: 1, z: 0.5 }, { r: 1, z: 1 }];
const drumProfile = itemBody("lamp", ctxOf({ kind: "circle", diameterMm: 400 }, 600, { product: withProfile("lamps", wholeLamp), profile: wholeLamp, tone: DEFAULT_TONE.lamp }));
const lathes = drumProfile.parts.filter((p) => p.shape === "lathe") as { profile: { r: number; z: number }[]; material?: MaterialRef }[];
assert(lathes.length === 2 && lathes[0].profile[0].z === 300 && lathes[0].profile.every((q) => q.r === 200) && lathes[1].material?.kind === "metal" && lathes[1].profile[0].r === 80, "a whole lamp's profile is split at its neck: a drum shade over the top half, its base turned in metal below");
// The plan's four lamp styles are built, each its own shade; the default is the lamp it always was.
const styled = (s: string) => itemBody("lamp", ctxOf({ kind: "circle", diameterMm: 300 }, 500, { tone: DEFAULT_TONE.lamp, drawStyle: s as ItemContext["drawStyle"] }));
const shadeOf = (b: ItemBuild) => (b.parts[0] as { profile: { r: number; z: number }[] }).profile;
assert(JSON.stringify(shadeOf(styled("empire"))) === JSON.stringify(shadeOf(lamp)) && shadeOf(styled("drum")).every((q) => q.r === 150), "an empire lamp is the default's shade; a drum's is straight");
assert(shadeOf(styled("mushroom")).length > 3 && styled("globe").material.kind === "glass" && shadeOf(styled("globe"))[shadeOf(styled("globe")).length - 1].r < 1, "a mushroom is a dome; a globe is a ball of glass closed at the top");
// A candlestick: its turned body in its metal, its candle on top.
const baluster = [{ r: 0.9, z: 0 }, { r: 0.2, z: 0.3 }, { r: 0.5, z: 0.8 }, { r: 0.3, z: 1 }];
const turnedStick = itemBody("candlestick", ctxOf({ kind: "circle", diameterMm: 120 }, 400, { product: withProfile("candlesticks", baluster, 120, 400), profile: baluster, count: 1 }));
assert(turnedStick.parts.filter((p) => p.shape === "lathe").length === 1 && waxCandles(turnedStick).length === 1 && turnedStick.emitters.length === 1 && turnedStick.emitters[0].at.z === 400, "a candlestick with a profile is that body turned, one candle burning at its top");
// A round chair: a pouf turned to it.
const turnedPouf = itemBody("chair", ctxOf({ kind: "circle", diameterMm: 500 }, 450, { product: withProfile("chairs", baluster, 500, 450), profile: baluster, tone: DEFAULT_TONE.chair }));
assert(turnedPouf.parts.length === 1 && turnedPouf.parts[0].shape === "lathe", "a round seat with a profile is a pouf turned to it — not a stool inside a solid");
// A kind that does not read the profile still combines: its picture on its true footprint + the lathe.
// (A screen on a round base with a profile — rare, and exactly what it was.)

// ── The picture stands in its FIRST SHAPE'S box (lib/catalog/picture-frame.ts) ──
const hexOutline = Array.from({ length: 6 }, (_, i) => ({ x: 200 * Math.cos((i * Math.PI) / 3), y: 200 * Math.sin((i * Math.PI) / 3) }));
const hexLamp: Product = { id: "hx", name: "מנורה משושה", category: "lamps", layer: "table", dimensions: { widthMm: 400, depthMm: 346, heightMm: 500 }, categoryFields: {}, styleTags: [], variants: [], appearance: { shape: "custom", content: "none", outline: hexOutline } };
const onHex = itemBody("lamp", { ...ctxOf({ kind: "custom", outline: hexOutline }, 500, { product: hexLamp, tone: DEFAULT_TONE.lamp }), widthMm: 400, depthMm: 346 });
assert(onHex.emitters.length === 1 && onHex.parts.some((p) => p.shape === "lathe"), "a lamp on a hexagon is still a lamp — its shade and its bulb, in the hexagon's box");

// ── FLOWERS FOLLOW THEIR SHAPES (./flower-cover.ts), from the row to the room ──
const flowerRow = (appearance: NonNullable<Product["appearance"]>, dimensions: Product["dimensions"]): Product => ({ id: "fl-" + JSON.stringify(dimensions), name: "זר", category: "flower-arrangements", layer: "table", dimensions, categoryFields: {}, styleTags: [], variants: [], appearance });
const flowered = (row: Product, extra: Partial<ItemContext> = {}) => {
  const fp = resolveFootprint(row);
  const kind = symbolOf(row, fp);
  return { kind, build: itemBody(kind, { ...ctxOf(fp, row.dimensions.heightMm ?? 0, { product: row, flowers: flowerDrawSpecOf(row, fp, "#e8bcce"), ...extra }) }) };
};
const headsOf = (b: ItemBuild) => b.instanced.filter((r) => r.key.startsWith("flower:"));
// A ring: a wreath — heads on its band, nothing across its hole, nothing built as a solid. A head may lean over the rim, by less than itself.
const wreath = flowered(flowerRow({ shape: "circle", content: "none", hollow: { bandMm: 150 } }, { diameterMm: 1000, heightMm: 160 }));
assert(wreath.kind === "flowers", "an arrangement drawn as a ring is still drawn as flowers");
assert(headsOf(wreath.build).length > 80 && headsOf(wreath.build).every((r) => Math.hypot(r.at.at.x, r.at.at.y) > 350 - 70), `…a wreath: its heads on the band, none in the hole (${headsOf(wreath.build).length})`);
assert(!wreath.build.parts.some((p) => p.shape === "extrude" || p.shape === "lathe"), "…and no solid the shape of the ring");
// A shape drawn on the FRONT plane: a flower wall — its board, and heads in front of it.
const wallRow = flowered(flowerRow({ shape: "rect", content: "none", plane: "front" }, { widthMm: 3000, depthMm: 20, heightMm: 2400 }));
assert(wallRow.build.parts.some((p) => p.shape === "panel") && headsOf(wallRow.build).length > 400 && headsOf(wallRow.build).every((r) => r.at.at.y > 0 && r.at.at.z > 0 && r.at.at.z < 2400), `a front panel of flowers is a flower wall: heads over its face (${headsOf(wallRow.build).length})`);
// A plain circle keeps its dome; "by the spec" keeps the stems it lists.
const domeRow = flowered(flowerRow({ shape: "circle", content: "none" }, { diameterMm: 600, heightMm: 500 }));
const bareRow = flowered(flowerRow({ shape: "circle", content: "none", arrangement: { fullness: "spec" } }, { diameterMm: 600, heightMm: 500 }));
assert(domeRow.build.parts.some((p) => p.shape === "blob") && headsOf(domeRow.build).length > headsOf(bareRow.build).length * 1.5, `a plain round arrangement is its dome, FULL unless the row says "by the spec" (${headsOf(domeRow.build).length} vs ${headsOf(bareRow.build).length})`);
// A runner that falls off its table: to the floor under the table's top; nowhere near a table, shown afloat.
const fallRow = flowerRow({ shape: "rect", content: "none", arrangement: { fall: "end" } }, { widthMm: 1800, depthMm: 400, heightMm: 250 });
const onTable = headsOf(flowered(fallRow, { standMm: 760 }).build);
assert(Math.min(...onTable.map((r) => r.at.at.z)) < -700 && Math.min(...onTable.map((r) => r.at.at.z)) >= -760, "a runner's fall hangs from the table's top to the floor under it");
const afloat = headsOf(flowered(fallRow).build);
assert(Math.min(...afloat.map((r) => r.at.at.z)) >= 0 && Math.max(...afloat.map((r) => r.at.at.z)) > 750, "…and set down on its own it is shown at a table's height, the fall reaching the floor");

// The supplier gaps round 1 — a picture's pieces in their own colour and material (lib/catalog/pieces.ts).
{
  const plain = chairLookOf("#8b2d3a");
  assert(plain.key === "#8b2d3a" && plain.seat.kind === "matte" && plain.frame.colour === darkened("#8b2d3a") && !plain.cushion, "no pieces, no material: today's chair — the seat in the tone, the frame a step darker");
  const same = (a: { parts: Part[] }, b: { parts: Part[] }) => JSON.stringify(a.parts) === JSON.stringify(b.parts);
  assert(same(chairParts("chiavari", 450, 450, 900, "#c9a24a"), chairParts("chiavari", 450, 450, 900, chairLookOf("#c9a24a"))), "a bare tone and its look build the same chair");
  const velvet = chairLookOf("#8b2d3a", "velvet", looksOf({ pieces: { frame: { colour: "#c9a24a", material: "metal" } } }), "seat");
  assert(velvet.seat.kind === "fabric" && velvet.seat.colour === "#8b2d3a" && velvet.frame.kind === "metal" && velvet.frame.colour === "#c9a24a", "a velvet chair on a gold frame: the seat velvet in the shade, the frame gold metal");
  assert(velvet.cushion?.material.colour === "#8b2d3a" && velvet.key !== plain.key, "…its cushion in the seat's colour; a key of its own");
  const withCushion = chairParts("chiavari", 450, 450, 900, chairLookOf("#c9a24a", "metal", looksOf({ pieces: { cushion: { colour: "#ffffff" } } }), "seat"));
  const bare = chairParts("chiavari", 450, 450, 900, chairLookOf("#c9a24a", "metal"));
  const added = withCushion.parts.filter((p) => p.piece === "cushion");
  assert(added.length === withCushion.parts.length - bare.parts.length && added.length === 2 && added.every((p) => p.material?.kind === "fabric" && p.material.colour === "#ffffff"), "a gold chiavari's white cushion and its welt are all that is added, in cloth");
  assert(bare.parts.every((p) => !p.material || p.material.kind === "metal"), "…and a metal chair is metal throughout");
  const ownFrame = chairLookOf("#ffffff", undefined, looksOf({ pieces: { frame: { material: "wood" } } }));
  assert(ownFrame.frame.kind === "matte" && ownFrame.frame.texture === "timber" && ownFrame.seat.kind === "matte", "a frame with a material of its own and no colour is in that material's tone (a chair's wood drawn as solid timber, QA cycle 3 R8)");
  // A grain is part of what a ref draws with (refKey; PR #184 review): legs limed under a plain wood
  // frame of the same colour are a look of their own, never folded into the frame's, and the chair's key says so.
  const wood = { material: "wood", colour: "#8a6a4a" };
  const plainWood = chairLookOf("#ffffff", undefined, looksOf({ finishes: { frame: wood, legs: wood } }));
  const limedLegs = chairLookOf("#ffffff", undefined, looksOf({ finishes: { frame: wood, legs: { ...wood, grain: "limed" } } }));
  assert(plainWood.legs === plainWood.frame && limedLegs.legs !== limedLegs.frame && limedLegs.legs.grain === "limed" && !limedLegs.frame.grain, "legs differing from their frame by grain alone keep their own ref, in the grain");
  assert(refKey(limedLegs.legs) !== refKey(limedLegs.frame) && limedLegs.key !== plainWood.key, "…refKey reads the grain, so the chair's look key (its instance key) differs");
  // Lamps: the base in its own material, the shade in its own.
  const lampOf = (pieces?: PieceLooks, material?: Material) => itemBody("lamp", lampRowCtx({ kind: "circle", diameterMm: 400 }, 600, { ...(pieces ? { pieces } : {}), ...(material ? { material } : {}) }, { tone: "#f4efe6", ...(material ? { material } : {}) }));
  const lathesOf = (b: ItemBuild) => b.parts.filter((p) => p.shape === "lathe");
  assert(lathesOf(lampOf())[0].material?.kind === "fabric" && lathesOf(lampOf()).length === 2, "a plain lamp: a cloth shade over its base");
  const ceramic = lampOf({ base: { colour: "#1f4e79", material: "ceramic" }, shade: { material: "rattan", colour: "#c9a66b" } });
  assert(ceramic.parts.some((p) => p.material?.kind === "gloss" && p.material.colour === "#1f4e79") && lathesOf(ceramic)[0].material?.colour === "#c9a66b", "a blue ceramic base under a straw shade");
  assert(lathesOf(ceramic)[0].material?.pattern?.kind === "basket", "…the straw woven: rattan carries the basket pattern");
  assert(lampOf(undefined, "marble").parts.some((p) => p.material?.texture === "marble"), "a lamp row made of marble: its base is marble");
  const velvetLamp = lampOf(undefined, "velvet");
  assert(lathesOf(velvetLamp)[0].material?.kind === "fabric" && velvetLamp.parts.some((p) => p.material?.kind === "metal"), "a velvet lamp row: a velvet shade on a metal base, never a velvet base");
  // Smoked glass is drawn exactly as tinted until G5 (glass kinds R-1, PR #170 review): it dresses the shade.
  const shadeOf = (m: Material) => lathesOf(lampOf(undefined, m))[0].material;
  assert(shadeOf("glass-smoked")?.kind === "glass" && JSON.stringify({ ...shadeOf("glass-smoked"), glass: undefined }) === JSON.stringify({ ...shadeOf("glass-tinted"), glass: undefined }), "a smoked-glass lamp row: its shade in the glass, as a tinted row's (only the kind's tag differs)");
  // Candlesticks: black tapers, glass arms.
  const black = itemBody("candlestick", candleRowCtx({ kind: "circle", diameterMm: 400 }, 600, { pieces: { candles: { colour: "#111111" }, arms: { material: "glass-clear" } } }, { count: 5, drawStyle: "ring" }));
  assert(waxCandles(black).length === 0 && black.parts.filter((p) => p.material?.colour === "#111111").length === 5, "black tapers: every candle in its colour, none left white");
  assert(black.parts.some((p) => p.shape === "box" && p.material?.kind === "glass"), "…on clear glass arms");
}

// The supplier gaps round 2 — glass with relief (lib/catalog/glass.ts): the vessel's lathes pressed,
// its lip scalloped, a gold band round it; a smooth one untouched.
{
  const vase = (glass?: GlassSpec) => itemBody("vase", ctxOf({ kind: "circle", diameterMm: 200 }, 300, { tone: "#ffffff", material: "glass-clear", ...(glass ? { glass } : {}) }));
  const smooth = vase();
  assert(smooth.parts.every((p) => p.shape !== "lathe" || !p.relief), "no glass spec: a smooth vase, as before");
  const ribbed = vase({ relief: "ribbed", rim: "scalloped", rimBand: "#c9a24a" });
  const pressed = ribbed.parts.filter((p) => p.shape === "lathe" && p.relief);
  assert(pressed.length >= 1 && pressed.every((p) => p.shape === "lathe" && p.relief?.kind === "ribbed" && p.relief.rim === "scalloped" && p.relief.depthMm >= RELIEF_MM.min && p.relief.depthMm <= RELIEF_MM.max), "a ribbed vase with a scalloped lip: every lathe of the glass pressed");
  assert(ribbed.parts.some((p) => p.shape === "torus" && p.material?.kind === "metal" && p.material.colour === "#c9a24a"), "…and a gold band round its lip");
  assert(vase({ lustre: true }).parts.some((p) => p.shape === "lathe" && p.material?.kind === "metal"), "lustre: the glass a see-through metallic sheen");
}

// The supplier gaps round 3 — an open lamp shade is a cage with its bulb seen.
{
  const cage = itemBody("lamp", lampRowCtx({ kind: "circle", diameterMm: 400 }, 600, { pieces: { shade: { material: "rattan", open: true } } }, { tone: "#c9a66b" }));
  assert(cage.parts.filter((p) => p.shape === "torus").length >= 2 && cage.parts.some((p) => p.shape === "lathe" && p.material?.kind === "glass"), "an open straw shade: ribs and rings round a bulb you can see");
  assert(cage.parts.filter((p) => p.shape === "torus").every((p) => !p.material?.pattern), "…its sticks the colour alone, never the basket's weave");
}

// The supplier gaps round 4 — a lamp's construction (lib/catalog/lamp.ts).
{
  const lamp = (spec: LampSpec, fp: Footprint = { kind: "circle", diameterMm: 400 }, h = 600) => itemBody("lamp", ctxOf(fp, h, { tone: "#f4efe6", lamp: spec }));
  const shades = (b: ItemBuild) => b.parts.filter((p): p is Extract<Part, { shape: "lathe" }> => p.shape === "lathe" && p.material?.kind === "fabric");
  const box4 = lamp({ sides: 4 });
  assert(shades(box4).length === 1 && shades(box4)[0].segments === 4 && shades(box4)[0].faceted === true && shades(box4)[0].phiStartDeg === 45, "a box shade: four flat faces, square to the axes");
  const dressed = lamp({ fringe: { lengthMm: 80 }, trim: "#c9a24a", pleats: true });
  assert(dressed.parts.some((p) => p.shape === "ribbon" && p.h === 80) && dressed.parts.filter((p) => p.shape === "torus" && p.material?.colour === "#c9a24a").length === 2 && shades(dressed)[0].relief?.kind === "fluted", "a pleated shade, trimmed top and bottom, its fringe hanging");
  assert(shades(lamp({ heads: 3 })).length === 3 && lamp({ heads: 3 }).emitters.length === 3, "three heads: three shades on their arms, each lit");
  assert(shades(lamp({ stack: 3 })).length === 3, "a totem of three");
  // A totem of GLOBES stays round (the supplier audit of 2026-11-25): each ball as wide as it is tall.
  const globeTotem = itemBody("lamp", ctxOf({ kind: "circle", diameterMm: 300 }, 900, { tone: "#f4efe6", lamp: { stack: 3 }, drawStyle: "globe" })).parts.filter((p): p is Extract<Part, { shape: "lathe" }> => p.shape === "lathe" && p.material?.kind !== "metal");
  assert(globeTotem.length === 3 && globeTotem.every((g) => { const w = Math.max(...g.profile.map((q) => q.r)) * 2, t = Math.max(...g.profile.map((q) => q.z)) - Math.min(...g.profile.map((q) => q.z)); return Math.abs(w - t) < t * 0.2; }), "a totem of three globes: three balls");
  const wall = lamp({ mount: "wall" }, { kind: "rect", widthMm: 300, depthMm: 250 }, 400);
  assert(wall.parts.some((p) => p.shape === "box") && Math.min(...shades(wall)[0].profile.map((q) => q.z)) >= WALL_MOUNT_MM, "a wall lamp: a backplate, the shade hung at its mount height");
  const bare = lamp({ bare: true });
  assert(shades(bare).length === 0 && bare.parts.some((p) => p.shape === "lathe" && p.material?.kind === "glass"), "a bare bulb: no shade, the bulb on its socket");
  const arc = lamp({ arms: "arc" }, { kind: "rect", widthMm: 1600, depthMm: 400 }, 2000);
  assert(arc.parts.filter((p) => p.shape === "cylinder" && p.tiltDeg).length >= 10 && shades(arc)[0].at.x > 400, "an arc lamp: the arc over, the shade at the far end");
  assert(JSON.stringify(lamp({}).parts) === JSON.stringify(itemBody("lamp", ctxOf({ kind: "circle", diameterMm: 400 }, 600, { tone: "#f4efe6" })).parts), "an empty spec is the lamp it always was");
}

// The supplier gaps round 5 — chair backs and construction (lib/catalog/chair.ts).
{
  for (const st of ["ring", "loops", "napoleon", "lattice", "bentwood", "wishbone", "scroll", "bolster"] as const) {
    const built = chairParts(st, 450, 480, 950, chairLookOf("#c9a24a", "metal"));
    assert(built.parts.length >= 6 && Math.max(...built.parts.map((p) => partBox(p)?.max.z ?? 0)) > 800, `${st}: a back reaching up`);
  }
  const bar = chairParts("dining", 450, 480, 1050, chairLookOf("#1f1f1f", "velvet", undefined, { seatMm: 750, seat: "round", skirt: "scalloped", pattern: "stripes", patternColour: "#e8b23a" }));
  const disc = bar.parts.find((p) => p.piece === "seat" && p.shape === "lathe" && p.at.z === 750 - 40);
  assert(!!disc && disc.material?.pattern?.kind === "stripes" && disc.material.pattern.colours.join() === "tone,#e8b23a" && disc.material.pattern.widthsMm.join() === "45,45", "a bar chair: its round seat at 75 cm, striped");
  assert(bar.parts.some((p) => p.shape === "ribbon" && p.pleatMm) && bar.parts.some((p) => p.shape === "torus" && p.at.z < 300), "…a scalloped skirt, and the ring for the feet");
  // The pattern is the finish model's reading (lib/catalog/finish.ts chairPatternOf): the seat's own
  // colour is the word "tone" — or the seat piece's colour when it has one, as resolveFinish settles it.
  const ownSeat = chairLookOf("#ffffff", undefined, looksOf({ pieces: { seat: { colour: "#112233" } } }), { pattern: "stripes" });
  assert(ownSeat.seat.pattern?.kind === "stripes" && ownSeat.seat.pattern.colours.join() === "#112233,darker", "a seat in its own colour: the stripes' first colour is it, the second the darker cut");
  const chevron = chairLookOf("#f4f2ee", "wood", undefined, { pattern: "chevron", patternColour: "#f4f2ee" }).seat.pattern;
  assert(chevron?.kind === "chevron" && chevron.sizeMm === 60 && chevron.direction === "along", "a chevron: today's 60 mm, along");
  assert(chairLookOf("#ffffff", "velvet", undefined, { pattern: "stripes" }).key !== chairLookOf("#ffffff", "velvet", undefined, { pattern: "stripes", patternColour: "#000000" }).key, "two chairs that differ only by their pattern never share a geometry");
  const folding = chairParts("dining", 450, 480, 900, chairLookOf("#b98c5e", "wood", undefined, { legs: "cross" }));
  assert(folding.parts.filter((p) => p.shape === "cylinder" && p.tiltDeg).length === 4, "folding legs: an X on each side");
  assert(chairLookOf("#c9a24a", undefined, undefined, {}).key === "#c9a24a", "an empty design is today's chair");
}

// The item editor round (task 7) — a chair's seat, back, legs and frame in their own finishes
// (lib/catalog/finish.ts; the parts lib/catalog/part-registry.ts names). A part that says nothing of
// its own is its parent's — the back the seat's, the legs the frame's — and today's exceptions stand:
// a cushion is velvet in the seat's colour unless it says, a frame with a material of its own and no
// colour is in that material's tone, a material on the row builds every piece in it in the tone.
{
  const ST: Pattern = { kind: "stripes", colours: ["#ffffff", "#1f3a5f"], widthsMm: [30, 30], direction: "along" };
  const plain = chairLookOf("#ffffff", undefined, undefined, "none");
  assert(plain.back === plain.seat && plain.legs === plain.frame, "nothing set: back = seat, legs = frame, as today");
  const striped = chairLookOf("#ffffff", "velvet", looksOf({ finishes: { seat: { pattern: ST } } }), "none");
  assert(striped.back.pattern?.kind === "stripes", "the back inherits the seat's stripes");
  assert(chairLookOf("#ffffff", "velvet", looksOf({ finishes: { seat: { pattern: ST } } }), "none").key !== chairLookOf("#ffffff", "velvet", looksOf({ finishes: { seat: { pattern: { ...ST, colours: ["#000000", "#ffffff"] } } } }), "none").key, "two patterns never share a chair");
  // A room of chairs, seated the way lib/scene/tables.ts seats a table: fifty rounds of twelve, every
  // chair of one row in one shade — a row whose seat is striped.
  const chairRow = (id: string, appearance: Record<string, unknown>): Product => ({ id, name: id, category: "chairs", variants: [], dimensions: { widthMm: 450, depthMm: 500, heightMm: 900 }, appearance: { symbolStyle: "chiavari", ...appearance } }) as unknown as Product;
  const roomOf = (rows: Product[]) => {
    const out = new SceneCollector();
    for (let i = 0; i < 50; i++) {
      const table = { id: `t${i}`, type: "round", number: i + 1, position: { x: (i % 10) * 3000, y: Math.floor(i / 10) * 3000 }, rotation: 0, diameterMm: 1500, seats: 12 } as DesignTable;
      chairRing(table, 0, out, { style: "chiavari", widthMm: 450, depthMm: 500, heightMm: 900, tone: "#ffffff", look: chairLookOfRow(rows[i % rows.length], undefined, "#ffffff") });
    }
    return { nodes: out.nodes() };
  };
  const roomOf600Chairs = () => roomOf([chairRow("striped", { finishes: { seat: { pattern: ST } } })]);
  const chairBodies = (room: { nodes: SceneNode[] }) => room.nodes.filter((n): n is BodyNode => n.kind === "body" && n.tag.type === "chair");
  assert(chairBodies(roomOf600Chairs()).length === 1 && chairBodies(roomOf600Chairs())[0].instances.length === 600, "one body, 600 transforms");
  const two = chairBodies(roomOf([chairRow("a", { finishes: { seat: { pattern: ST } } }), chairRow("b", { finishes: { seat: { pattern: { ...ST, colours: ["#000000", "#ffffff"] } } } })]));
  assert(two.length === 2 && two.every((b) => b.instances.length === 300), "…and two rows that differ only by their stripes are two bodies of 300");

  // The row's finishes, read up the chair's tree.
  const look = (appearance: Record<string, unknown>, tone = "#8b2d3a", variant?: string) => chairLookOfRow(chairRow("r", appearance), variant, tone);
  const rowStriped = look({ finishes: { seat: { pattern: ST } } });
  assert(rowStriped.back === rowStriped.seat && rowStriped.seat.pattern?.kind === "stripes", "a row's striped seat: the back is the seat, stripes and all");
  const velvetRow = look({ material: "velvet" });
  assert(velvetRow.seat.kind === "fabric" && velvetRow.seat.colour === "#8b2d3a" && velvetRow.frame.kind === "fabric" && velvetRow.frame.colour === "#8b2d3a" && velvetRow.back === velvetRow.seat && velvetRow.legs === velvetRow.frame, "a material on the row builds every piece in it, in the tone");
  // A frame with a material of its own and no colour is in that material's tone — also when it is the
  // row's own material (the tree alone would read it as inherited, in the tone).
  const ownMetal = look({ material: "metal", pieces: { frame: { material: "metal" } } }, "#c9a24a");
  const rowMetal = look({ material: "metal" }, "#c9a24a");
  assert(ownMetal.frame.colour === MATERIAL_TONE.metal && rowMetal.frame.colour === "#c9a24a", "a frame that names its own metal is metal's tone; the row's metal is the tone");
  assert(look({ material: "metal", finishes: { frame: { material: "wood" } } }, "#c9a24a").frame.texture === "timber" && look({ material: "metal", finishes: { frame: { material: "wood" } } }, "#c9a24a").frame.colour === MATERIAL_TONE.wood, "…a new frame finish too");
  // The cushion: velvet in the seat's colour unless it says — never the row's metal.
  const cushioned = look({ material: "metal", pieces: { seat: { colour: "#112233" } }, chair: { cushion: "seat" } });
  assert(cushioned.cushion?.material.kind === "fabric" && cushioned.cushion.material.colour === "#112233", "a metal chair's cushion: velvet in the seat's colour");
  const whiteCushion = look({ material: "metal", finishes: { cushion: { colour: "#ffffff" } }, chair: { cushion: "seat" } });
  assert(whiteCushion.cushion?.material.kind === "fabric" && whiteCushion.cushion.material.colour === "#ffffff", "…a cushion that says white is white velvet");
  // Each part its own.
  const goldFrame = look({ finishes: { frame: { colour: "#c9a24a" } } });
  assert(goldFrame.legs === goldFrame.frame && goldFrame.frame.colour === "#c9a24a" && chairParts("chiavari", 450, 480, 900, goldFrame).parts.filter((p) => p.piece === "legs").every((p) => p.material?.colour === "#c9a24a"), "a new frame colour reaches the legs through the model: the legs ARE the frame's");
  const goldLegs = look({ finishes: { legs: { colour: "#c9a24a", material: "metal" } } });
  assert(goldLegs.legs.kind === "metal" && goldLegs.legs.colour === "#c9a24a" && goldLegs.frame.colour === darkened("#8b2d3a") && goldLegs.key !== look({}).key, "gold legs under a frame a step darker; a key of their own");
  const chiavariGold = chairParts("chiavari", 450, 480, 900, goldLegs);
  assert(chiavariGold.parts.filter((p) => p.piece === "legs").every((p) => p.material?.kind === "metal") && chiavariGold.parts.filter((p) => p.piece === "frame").every((p) => p.material?.kind !== "metal"), "…the legs in gold, the posts and rails the frame's");
  const blackBack = look({ finishes: { back: { colour: "#111111" } } });
  assert(blackBack.back !== blackBack.seat && blackBack.back.colour === "#111111" && blackBack.seat.colour === "#8b2d3a", "a back of its own colour, the seat in the tone");
  const arm = chairParts("armchair", 700, 700, 850, blackBack);
  assert(arm.parts.filter((p) => p.piece === "back").length === 3 && arm.parts.filter((p) => p.piece === "back").every((p) => p.material?.colour === "#111111"), "an armchair's back and both arms (its upholstery wrapped round) in the back's colour");
  const skirted = (extra: Record<string, unknown>) => chairParts("dining", 450, 480, 900, look({ chair: { skirt: "straight", cushion: "seat" }, ...extra })).parts.find((p) => p.piece === "skirt")?.material;
  assert(skirted({})?.kind === "fabric" && skirted({ finishes: { skirt: { colour: "#ffffff", material: "linen" } } })?.colour === "#ffffff", "a skirt: the cushion's cloth, unless it says");
  // A plain skirt under a striped seat (controller ruling R20 — San Tropez bar): the skirt is drawn in
  // no pattern, in the seat's colour and stuff; seat and back keep their stripes.
  const plainSkirt = chairParts("dining", 450, 480, 900, look({ material: "velvet", chair: { skirt: "scalloped" }, finishes: { seat: { pattern: ST }, skirt: { pattern: { kind: "plain" } } } }));
  const skirtM = plainSkirt.parts.filter((p) => p.piece === "skirt").map((p) => p.material ?? plainSkirt.material);
  assert(skirtM.length > 0 && skirtM.every((m) => m.pattern === undefined && m.kind === "fabric" && m.colour === "#8b2d3a"), "a plain skirt under a striped seat: no pattern, the seat's velvet in the tone");
  assert(["seat", "back"].every((k) => plainSkirt.parts.filter((p) => p.piece === k).every((p) => (p.material ?? plainSkirt.material).pattern?.kind === "stripes")), "…the seat and the back still striped");
  const inheritedSkirt = chairParts("dining", 450, 480, 900, look({ material: "velvet", chair: { skirt: "scalloped" }, finishes: { seat: { pattern: ST } } }));
  assert(inheritedSkirt.parts.filter((p) => p.piece === "skirt").every((p) => (p.material ?? inheritedSkirt.material).pattern?.kind === "stripes"), "…without the stop the skirt wears the seat's stripes, as before");
  const panel = look({ chair: { backPanel: true }, finishes: { backPanel: { material: "rattan", colour: "#c9a66b" } } });
  assert(chairParts("ring", 450, 480, 950, panel).parts.find((p) => p.piece === "backPanel")?.material?.pattern?.kind === "basket", "a filled back of its own: woven straw in a painted ring");
  // The shade before the row.
  const shaded = chairLookOfRow({ ...chairRow("s", { finishes: { seat: { colour: "#ffffff" } }, shadeFinishes: { v1: { seat: { colour: "#000000", shine: "gloss" } } } }), variants: [{ id: "v1", name: "שחור" }] } as Product, "v1", "#8b2d3a");
  assert(shaded.seat.colour === "#000000" && shaded.seat.shine === "gloss" && shaded.back === shaded.seat, "a shade's seat over the row's, its shine with it; the back follows");
  // The resolved record alone is not what a chair is made from (fix round 1): `own` is required, so
  // the call that once built a metal row's cushion and skirt in metal does not compile — and, forced,
  // it gives today's answer, the record never read as the parts' own.
  const trapRow = { material: "metal", chair: { cushion: "seat", skirt: "straight" } };
  const good = look(trapRow, "#c9a24a");
  const resolvedOnly = finishesFor({ symbolStyle: "chiavari", ...trapRow } as unknown as MapAppearance, "chair", "r");
  // @ts-expect-error — a resolved record without `own` is no ChairFinishes.
  const forced = chairLookOf("#c9a24a", resolvedOnly.item?.material, resolvedOnly, { cushion: "seat", skirt: "straight" });
  const show = (l: ChairLook) => [l.frame.colour, l.frame.kind, l.cushion?.material.kind, l.skirt ? l.skirt.kind : "cushion cloth"].join();
  assert(show(good) === "#c9a24a,metal,fabric,cushion cloth" && show(forced) === show(good), `a metal row: the frame in the tone, a velvet cushion, the skirt its cloth — and the forced resolved-only call the same (${show(forced)})`);
  // The chair standing on its own reads the same finishes (ctx.finishes, lib/scene/tables.ts).
  const alone = itemBody("chair", ctxOf({ kind: "rect", widthMm: 450, depthMm: 480 }, 900, { tone: "#ffffff", chairStyle: "dining", finishes: { seat: { pattern: ST } } }));
  assert(alone.instanced[0].parts.filter((p) => p.piece === "back").every((p) => p.material?.pattern?.kind === "stripes"), "a chair on its own: its back striped as its seat");
}

// The supplier gaps round 6 — a fan of arms, a holder at its real height, a candle on every holder of a set.
{
  const fan = itemBody("candlestick", ctxOf({ kind: "rect", widthMm: 500, depthMm: 150 }, 800, { count: 13, drawStyle: "fan" }));
  assert(waxCandles(fan).length === 13 && fan.emitters.length === 13, "a fan of thirteen candles");
  const profile = [{ r: 0.6, z: 0 }, { r: 0.3, z: 0.5 }, { r: 0.5, z: 1 }];
  const holder = (holderOnly: boolean) => itemBody("candlestick", ctxOf({ kind: "circle", diameterMm: 100 }, 300, { count: 1, profile, candles: { kind: "pillar", ...(holderOnly ? { holderOnly } : {}) } }));
  const bodyTop = (b: ItemBuild) => Math.max(...b.parts.filter((p): p is Extract<Part, { shape: "lathe" }> => p.shape === "lathe").map((p) => p.at.z + Math.max(...p.profile.map((q) => q.z))));
  assert(bodyTop(holder(false)) === 300 * 0.78 && bodyTop(holder(true)) === 300, "the holder is the row's height when the row says so; 0.78 of it otherwise");
}

// The hard pass of 2026-11-26 — a floating pad back, a filled back, a tripod, shades on the candles,
// see-through crystal vessels.
{
  const pad = chairParts("pad", 500, 550, 800, chairLookOf("#6e1e2e", "velvet", looksOf({ pieces: { frame: { colour: "#c9a24a", material: "metal" } } }), { seat: "round" }));
  const bolster = pad.parts.find((p): p is Extract<Part, { shape: "cylinder" }> => p.shape === "cylinder" && p.rTop >= 60 && p.at.z > 600);
  assert(!!bolster && bolster.material?.kind === "fabric", "a pad back: a velvet bolster floating high");
  // The posts rise from the back legs, split at the seat's underside (plan 2026-12-16 part shapes 7, G8).
  assert(pad.parts.filter((p) => p.shape === "cylinder" && p.rTop === 7 && p.piece === "frame").length === 2 && pad.parts.filter((p) => p.shape === "cylinder" && p.rTop === 7 && p.piece === "legs").length === 2, "…on two thin posts, rising from two thin back legs");
  const filled = chairParts("ring", 450, 480, 950, chairLookOf("#b98c5e", "wood", undefined, { ...SKIRTED, pattern: "cane", backPanel: true }));
  const open = chairParts("ring", 450, 480, 950, chairLookOf("#b98c5e", "wood", undefined, { ...SKIRTED, pattern: "cane" }));
  assert(filled.parts.length === open.parts.length + 1 && filled.parts.some((p) => p.shape === "cylinder" && p.tiltDeg === 90 && p.material?.pattern?.kind === "cane"), "a filled ring: one cane disc inside it");
  assert(chairParts("chiavari", 420, 340, 900, chairLookOf("#b98c5e", "wood", undefined, { ...SKIRTED, backPanel: true })).parts.length === chiavari.parts.length + 1, "a filled chiavari: one panel behind the rails");
  const tripod = itemBody("lamp", ctxOf({ kind: "circle", diameterMm: 450 }, 1600, { tone: "#f4efe6", lamp: { base: "tripod" } }));
  assert(tripod.parts.filter((p) => p.shape === "cylinder" && p.tiltDeg && p.at.z === 0).length === 3, "a tripod: three legs leaning in from the floor");
  const shaded = itemBody("candlestick", candleRowCtx({ kind: "circle", diameterMm: 400 }, 600, { pieces: { shade: { material: "velvet", colour: "#ede3cf" } } }, { count: 5, drawStyle: "ring", candles: { shades: true } }));
  const cones = shaded.parts.filter((p): p is Extract<Part, { shape: "lathe" }> => p.shape === "lathe" && p.profile.length === 2 && p.profile[0].r > p.profile[1].r);
  assert(cones.length === 5 && cones.every((p) => p.material?.kind === "fabric"), `shades on the candles: a cloth cone over every one (${cones.length})`);
  const vase = itemBody("vase", ctxOf({ kind: "circle", diameterMm: 150 }, 300, { material: "crystal", tone: "#eef3f6" }));
  assert(vase.material.kind === "crystal" && (vase.material.opacity ?? 1) < 0.6, "a crystal vessel is seen through");
}

// Item editor plan 1, task 8 — a lamp's base, shade inside and out, trim, fringe, bulb, finial and arm
// in their own finishes (lib/catalog/finish.ts), read off the row the way the room reads it
// (./item-scene.ts — lib/scene/tables.ts resolves `ctx.finishes`).
{
  const TONE = "#f4efe6";
  const lampRow = (appearance: Record<string, unknown>, extra: Partial<Product> = {}): Product => ({
    id: "lamp-row",
    name: "מנורת שולחן",
    category: "lamps",
    layer: "table",
    dimensions: { widthMm: 400, depthMm: 400, heightMm: 600 },
    categoryFields: {},
    styleTags: [],
    variants: [],
    appearance: { shape: "circle", content: "none", style: { fill: TONE }, ...appearance } as unknown as MapAppearance,
    ...extra,
  });
  /** Every part of the lamp's bodies, each with the material it is drawn in. */
  const partsOfRow = (p: Product): Part[] =>
    itemScene(p)
      .scene.nodes.filter((n): n is BodyNode => n.kind === "body" && n.tag.type !== "ground" && n.tag.type !== "contact")
      .flatMap((n) => n.parts.map((q) => ({ ...q, material: q.material ?? n.material })));
  const tagged = (p: Product, piece: string) => partsOfRow(p).filter((q) => q.piece === piece);
  const outside = (p: Product) => tagged(p, "shade.outside").find((q): q is Extract<Part, { shape: "lathe" }> => q.shape === "lathe")!;
  const one = (parts: Part[]) => (parts.length ? parts.every((q) => JSON.stringify(q.material) === JSON.stringify(parts[0].material)) && parts[0].material : undefined);

  // No finishes: the lamp it always was — a cloth shade in the tone, seen from inside too, on a turned
  // foot and stem a step darker in metal, its finial in the same metal; nothing tagged inside.
  const plain = partsOfRow(lampRow({}));
  const plainShade = plain.find((q) => q.piece === "shade.outside")!;
  const metalDark = { colour: darkened(TONE), kind: "metal" };
  assert(plain.length === 4 && plainShade.shape === "lathe" && JSON.stringify(plainShade.material) === JSON.stringify({ colour: TONE, kind: "fabric", twoSided: true }), `no finishes: one two-sided cloth shade in the tone (${plain.length} parts)`);
  // Plan 2026-12-16 part shapes 7 (G2): the foot is `base`, the stem built apart from it `stem` — one surface.
  assert(plain.filter((q) => q.piece === "base").length === 1 && plain.filter((q) => q.piece === "stem").length === 1 && plain.filter((q) => q.piece === "base" || q.piece === "stem" || q.piece === "finial").every((q) => JSON.stringify(q.material) === JSON.stringify(metalDark)), "…on its foot, its stem and under its finial, metal a step darker than the tone");
  assert(!plain.some((q) => q.piece === "shade.inside"), "…and no inside of its own");
  // The old fields and the new say the same thing, and build the same lamp.
  const scene = (p: Product) => normalizeScene(itemScene(p).scene);
  const legacy = lampRow({ pieces: { base: { colour: "#1f4e79", material: "ceramic" }, shade: { material: "rattan", colour: "#c9a66b", open: true } }, lamp: { fringe: { lengthMm: 80, colour: "#222222" }, trim: "#c9a24a" } });
  const rewritten = lampRow({ finishes: { base: { colour: "#1f4e79", material: "ceramic" }, shade: { material: "rattan", colour: "#c9a66b", open: true }, fringe: { colour: "#222222" }, trim: { colour: "#c9a24a" } }, lamp: { fringe: { lengthMm: 80 }, trim: "#c9a24a" } });
  assert(scene(legacy) === scene(rewritten), "the old pieces, trim and fringe colours read as finishes build the same lamp as the finishes written out");

  // The inside, finished apart: ONE inner shell on the outside's own lathe, seen only from within.
  const lined = lampRow({ finishes: { "shade.inside": { colour: "#c9a24a", material: "metal" } } });
  const inner = tagged(lined, "shade.inside");
  const lout = outside(lined);
  assert(inner.length === 1 && inner[0].shape === "lathe" && inner[0].material?.kind === "metal" && inner[0].material.colour === "#c9a24a" && inner[0].material.side === "back", "a gold inside: exactly one inner shell, metal, seen from its back");
  assert(inner[0].shape === "lathe" && JSON.stringify(inner[0].profile) === JSON.stringify(lout.profile) && JSON.stringify(inner[0].at) === JSON.stringify(lout.at), "…on the outside's own lathe");
  assert(!lout.material?.twoSided && lout.material?.side === "front" && lout.material.kind === "fabric", "…and the outside one-sided, its cloth unchanged");
  assert(partsOfRow(lined).length === plain.length + 1, "…one part more than the plain lamp");
  // A colour on the whole shade reaches the inside (its parent); the outside's own does not.
  const greenShade = lampRow({ finishes: { shade: { colour: "#2f5d3a" }, "shade.inside": { material: "velvet" }, "shade.outside": { colour: "#ffffff" } } });
  assert(tagged(greenShade, "shade.inside")[0].material?.colour === "#2f5d3a" && outside(greenShade).material?.colour === "#ffffff", "the inside takes the shade's colour, the outside its own");

  // Stripes running down a shade are fitted round it: a whole number of repeats round its widest circle.
  const ST: Pattern = { kind: "stripes", colours: ["#ffffff", "#1f3a5f"], widthsMm: [30, 30], direction: "along" };
  const striped = outside(lampRow({ finishes: { "shade.outside": { pattern: ST } } }));
  const fitted = striped.material?.pattern;
  const round = 2 * Math.PI * Math.max(...striped.profile.map((q) => q.r));
  const repeats = fitted?.kind === "stripes" ? round / fitted.widthsMm.reduce((a, b) => a + b, 0) : NaN;
  assert(fitted?.kind === "stripes" && Math.abs(repeats - Math.round(repeats)) < 1e-6 && fitted.widthsMm[0] !== 30, `a striped shade: its repeat divides the circumference (${repeats.toFixed(4)} repeats)`);
  assert(ST.widthsMm[0] === 30, "…the stored pattern untouched");

  // Today's exceptions, kept.
  // The ROOT's material goes to the piece it can be: a ceramic row is a ceramic base under a cloth
  // shade, a velvet row a velvet shade on a metal base — never the tree's "every part the root's".
  const ceramicRow = lampRow({ material: "ceramic" });
  assert(outside(ceramicRow).material?.kind === "fabric" && tagged(ceramicRow, "base").every((q) => q.material?.kind === "gloss"), "a ceramic row: a ceramic base under a cloth shade");
  const velvetRow = lampRow({ material: "velvet" });
  assert(outside(velvetRow).material?.kind === "fabric" && tagged(velvetRow, "base").every((q) => q.material?.kind === "metal"), "a velvet row: a velvet shade on a metal base");
  // The base is the tone a step darker when it says nothing — not the shade's colour.
  const blueShade = lampRow({ finishes: { shade: { colour: "#1f3a5f" } } });
  assert(outside(blueShade).material?.colour === "#1f3a5f" && tagged(blueShade, "base").every((q) => q.material?.colour === darkened(TONE)), "a blue shade: the base still a step darker than the tone");
  // A fringe falls back to the trim's colour, then the shade's — its own level, not the tree's root.
  const fringeOf = (a: Record<string, unknown>) => tagged(lampRow({ lamp: { fringe: { lengthMm: 80 } }, ...a }), "fringe")[0]?.material?.colour;
  assert(fringeOf({ finishes: { trim: { colour: "#c9a24a" } } }) === "#c9a24a", "a fringe with nothing of its own is the trim's colour");
  assert(fringeOf({ finishes: { trim: { colour: "#c9a24a" }, fringe: { colour: "#222222" } } }) === "#222222", "…its own colour first");
  assert(fringeOf({ finishes: { item: { colour: "#ff0000" }, shade: { colour: "#334455" } } }) === "#334455", "…else the shade's — never the root's, which the tree would hand it");
  assert(fringeOf({}) === TONE, "…and with nothing said anywhere, the shade's tone");
  // A trim finish of its own builds a trim, in its own material.
  const velvetTrim = tagged(lampRow({ finishes: { trim: { colour: "#222222", material: "velvet" } } }), "trim");
  assert(velvetTrim.length === 2 && velvetTrim.every((q) => q.shape === "torus" && q.material?.kind === "fabric" && q.material.colour === "#222222"), "a velvet trim: two bands of black velvet at the rims");
  // An open shade is read off the finish: on the shade, or on its outside.
  for (const f of [{ shade: { open: true, material: "rattan" } }, { "shade.outside": { open: true } }]) {
    const cage = partsOfRow(lampRow({ finishes: f }));
    assert(cage.filter((q) => q.shape === "torus" && q.piece === "shade.outside").length >= 2 && cage.some((q) => q.piece === "bulb" && q.shape === "lathe"), `an open shade (${Object.keys(f)[0]}): ribs and rings round its bulb`);
  }
  // The bulb in its own glass; the filament still the light.
  const amber = partsOfRow(lampRow({ finishes: { shade: { open: true }, bulb: { colour: "#e0a040" } } })).filter((q) => q.piece === "bulb");
  assert(amber.some((q) => q.shape === "lathe" && q.material?.kind === "glass" && q.material.colour === "#e0a040") && amber.some((q) => q.material?.kind === "emissive"), "an amber bulb: its glass amber, its filament lit");
  // The arm and the finial are the base's until they say otherwise.
  const arcRow = (a: Record<string, unknown>) => lampRow({ lamp: { arms: "arc" }, ...a }, { dimensions: { widthMm: 1600, depthMm: 400, heightMm: 2000 }, appearance: { shape: "rect", content: "none", style: { fill: TONE }, lamp: { arms: "arc" }, ...a } as unknown as MapAppearance });
  const arcPlain = partsOfRow(arcRow({}));
  assert(one(arcPlain.filter((q) => q.piece === "arm")) !== undefined && JSON.stringify(one(arcPlain.filter((q) => q.piece === "arm"))) === JSON.stringify(one(arcPlain.filter((q) => q.piece === "base"))), "an arc lamp's arm is its base's metal");
  const goldArm = partsOfRow(arcRow({ finishes: { arm: { colour: "#c9a24a", material: "metal" } } }));
  assert(goldArm.filter((q) => q.piece === "arm").every((q) => q.material?.colour === "#c9a24a") && goldArm.filter((q) => q.piece === "base").every((q) => q.material?.colour !== "#c9a24a"), "…a gold arm of its own, the base unchanged");

  // Glass relief presses the SHADE, never the base (the allowed break: a lamp's foot was pressed too).
  const globeGlass = lampRow({ symbolStyle: "globe", material: "glass-clear", glass: { relief: "ribbed", rimBand: "#c9a24a" } });
  const gp = partsOfRow(globeGlass);
  assert(gp.some((q) => q.piece === "shade.outside" && q.shape === "lathe" && q.relief?.kind === "ribbed"), "a ribbed glass globe: its shade pressed");
  assert(gp.filter((q) => q.piece === "base").every((q) => q.shape !== "lathe" || !q.relief), "…its foot never");
  // A lined pressed shade: the inside pressed with it (the same surface) in its own finish, one band.
  const linedGlass = partsOfRow(lampRow({ symbolStyle: "globe", material: "glass-clear", glass: { relief: "ribbed", rimBand: "#c9a24a" }, finishes: { "shade.inside": { colour: "#c9a24a", material: "metal" } } }));
  const lin = linedGlass.find((q) => q.piece === "shade.inside");
  const lo = linedGlass.find((q) => q.piece === "shade.outside");
  assert(lin?.shape === "lathe" && lo?.shape === "lathe" && JSON.stringify(lin.relief) === JSON.stringify(lo.relief) && lin.material?.kind === "metal" && lin.material.side === "back", "a lined ribbed shade: its inside pressed as its outside, in its own gold");
  assert(linedGlass.filter((q) => q.shape === "torus" && q.piece === "trim").length === gp.filter((q) => q.shape === "torus" && q.piece === "trim").length, "…and no second band round the lip");
  // A band round a lip is the part's: a vessel's rim, a lamp shade's trim, a candlestick's shades its
  // own (`shades` is not `shade`).
  const banded = (piece: string) => withGlass({ material: { colour: "#ffffff", kind: "glass" }, parts: [{ shape: "lathe", profile: [{ r: 0, z: 0 }, { r: 50, z: 0 }, { r: 50, z: 80 }], at: vec3(0, 0, 0), piece }], instanced: [], emitters: [] }, { rimBand: "#c9a24a" }).parts.find((q) => q.shape === "torus")?.piece;
  assert(banded("body.outside") === "rim" && banded("body") === "rim" && banded("shade.outside") === "trim" && banded("shade") === "trim" && banded("shades") === "shades" && banded("bodyguard") === "bodyguard", "a band is the rim of a body, the trim of a shade, else its own part's — never by a prefix");
}

// Item editor plan 1, task 9 — a candlestick's frame, arms, candles, guards, drops and shades in their
// own finishes (lib/catalog/finish.ts), read off the row's own levels. The ROOT is the frame's: the
// whole item's colour builds the foot, the stem and the cups (and the arms with them) — never the wax,
// the glass round it, the crystal or the shades.
{
  const CIRCLE: Footprint = { kind: "circle", diameterMm: 400 };
  const LONG: Footprint = { kind: "rect", widthMm: 600, depthMm: 160 };
  const stick = (appearance: Record<string, unknown>, extra: Partial<ItemContext> = {}, fp: Footprint = CIRCLE, h = 600) => itemBody("candlestick", candleRowCtx(fp, h, appearance, { count: 5, ...extra }));
  const bare = (extra: Partial<ItemContext> = {}, fp: Footprint = CIRCLE, h = 600) => itemBody("candlestick", ctxOf(fp, h, { count: 5, ...extra }));
  // (An instanced request names its row — a context with no row has none to name: not what is built.)
  const json = (b: ItemBuild) => JSON.stringify(b, (k, v) => (k === "tag" ? undefined : v));
  const tagged = (b: ItemBuild, piece: string) => b.parts.filter((p) => p.piece === piece);
  const is = (p: Part, colour: string, kind: string) => p.material?.colour === colour && p.material.kind === kind;
  const SPECS: (CandleSpec | undefined)[] = [undefined, { shades: true }, { drops: "full" }, { drops: "some" }, { guard: "tulip" }, { guard: "cylinder", kind: "pillar" }, { kind: "hadorit" }, { kind: "floating" }, { kind: "led", shades: true }];
  // The old pieces, and the same written as finishes (the old `shade` piece is the shades').
  const OLD = [
    { frame: { colour: "#1f1f1f", material: "metal" }, arms: { material: "glass-clear" }, candles: { colour: "#111111" }, shade: { material: "velvet", colour: "#ede3cf" } },
    { frame: { material: "crystal" }, candles: { colour: "#f0e6d2" }, shade: { colour: "#a3182a" } },
    { frame: { colour: "#f4f2ee" }, arms: { colour: "#334455" } },
  ];
  const asFinishes = (old: Record<string, unknown>) => {
    const { shade, ...rest } = old;
    return { ...rest, ...(shade ? { shades: shade } : {}) };
  };
  for (const style of CANDLE_STYLES)
    for (const spec of SPECS)
      for (const tone of [DEFAULT_TONE.candlestick, "#f7f6fc"]) {
        const fp = style === "row" || style === "rods" || style === "fan" ? LONG : CIRCLE;
        const extra: Partial<ItemContext> = { drawStyle: style, tone, count: style === "tiered" ? 9 : 5, ...(spec ? { candles: spec } : {}) };
        const what = `${style} ${JSON.stringify(spec ?? {})} ${tone}`;
        // No finishes: a row that says nothing builds the candlestick a context with no row builds.
        assert(json(stick({}, extra, fp)) === json(bare(extra, fp)), `no finishes, the candlestick it always was: ${what}`);
        for (const old of OLD) assert(json(stick({ pieces: old }, extra, fp)) === json(stick({ finishes: asFinishes(old) }, extra, fp)), `the old pieces and the same finishes build the same candlestick: ${what} ${JSON.stringify(old)}`);
      }

  // The look itself (candlestickLookOf): nothing said, every surface the one its recipe built (the
  // same object); a metal row, the metal the frame's — never the wax's, the glass's or the shades'.
  const WAX_REF: MaterialRef = { colour: WAX, kind: "matte" };
  const GLASS_REF: MaterialRef = { colour: "#eef5f9", kind: "glass", opacity: 0.34 };
  const C0 = candlestickLookOf(DEFAULT_TONE.candlestick, undefined, undefined);
  assert(C0.candles(WAX_REF) === WAX_REF && C0.guards(GLASS_REF) === GLASS_REF && C0.drops(GLASS_REF) === GLASS_REF && C0.shade.kind === "lit" && C0.frame.kind === "metal" && C0.arms.kind === "metal", "the look with nothing said: every candle, guard and drop as built, a lit cream shade, a metal frame and arms");
  const CM = candlestickLookOf(DEFAULT_TONE.candlestick, "metal", candlestickFinishesOf({ material: "metal", pieces: { candles: { colour: "#111111" } } } as unknown as MapAppearance, "row"));
  assert(CM.candles(WAX_REF).colour === "#111111" && CM.candles(WAX_REF).kind === "matte" && CM.guards(GLASS_REF) === GLASS_REF && CM.shade.kind === "lit", "a metal row with black candles: black wax, the glass and the shades untouched");

  // The candles' colour reaches the wax: every candle, none left white, the flames as they were.
  for (const extra of [{ drawStyle: "ring" }, { drawStyle: "tiered", count: 9 }, { drawStyle: "pillars" }, { drawStyle: "cluster" }, { drawStyle: "floating" }, { drawStyle: "lantern" }, { drawStyle: "ring", candles: { kind: "hadorit" } }, { drawStyle: "ring", candles: { kind: "led" } }, { drawStyle: "ring", candles: { kind: "floating" } }, { drawStyle: "sleeves" }] as Partial<ItemContext>[]) {
    const what = `${extra.drawStyle} ${JSON.stringify(extra.candles ?? {})}`;
    const plain = stick({}, extra);
    const black = stick({ finishes: { candles: { colour: "#111111" } } }, extra);
    assert(tagged(black, "candles").length === tagged(plain, "candles").length && tagged(black, "candles").length > 0 && tagged(black, "candles").every((p) => is(p, "#111111", "matte")) && waxCandles(black).length === 0, `candle colour reaches the wax: ${what}`);
    assert(JSON.stringify(black.emitters) === JSON.stringify(plain.emitters) && JSON.stringify(black.parts.filter((p) => p.piece !== "candles")) === JSON.stringify(plain.parts.filter((p) => p.piece !== "candles")), `…nothing else changed: ${what}`);
  }
  // Powdered wax IS the candle (ruling R7): its colour colours the powder, never the glass it fills; and
  // a shade still stands over every glass, in the shades' own colour — never the candles'.
  const powder = (appearance: Record<string, unknown>, candles?: CandleSpec) => stick(appearance, { drawStyle: "powder", ...(candles ? { candles } : {}) });
  const p0 = powder({});
  const pBlack = powder({ finishes: { candles: { colour: "#3b2a1a" } } });
  assert(tagged(pBlack, "candles").length === 5 && tagged(pBlack, "candles").every((p) => is(p, "#3b2a1a", "matte")), "powder: a candles colour colours the powdered wax in all five glasses");
  assert(JSON.stringify(pBlack.parts.filter((p) => p.piece !== "candles")) === JSON.stringify(p0.parts.filter((p) => p.piece !== "candles")), "…the glasses it fills as they were");
  const pShaded = powder({ finishes: { candles: { colour: "#3b2a1a" } } }, { shades: true });
  assert(tagged(pShaded, "shades").length === 5 && tagged(pShaded, "shades").every((p) => is(p, "#efe7d6", "lit")), "…with candle shades: a lit cream cone over every glass, never in the candles' colour");
  const pOwnShades = powder({ finishes: { candles: { colour: "#3b2a1a" }, shades: { colour: "#ede3cf" } } }, { shades: true });
  assert(tagged(pOwnShades, "shades").every((p) => is(p, "#ede3cf", "lit")) && tagged(pOwnShades, "candles").every((p) => is(p, "#3b2a1a", "matte")), "…a shades colour of their own on the cones, the powder its own");

  // Guards: the glass in its own colour, as clear as it was; a floating candle's water stays water.
  const guarded = stick({ finishes: { guards: { colour: "#88aacc" } } }, { drawStyle: "ring", candles: { guard: "cylinder" } });
  const plainG = stick({}, { drawStyle: "ring", candles: { guard: "cylinder" } });
  assert(tagged(guarded, "guards").length === 5 && tagged(guarded, "guards").every((p, i) => is(p, "#88aacc", "glass") && p.material?.opacity === tagged(plainG, "guards")[i].material?.opacity), "a guards colour: every hurricane tinted, as see-through as it was");
  const floated = stick({ finishes: { guards: { colour: "#88aacc" } } }, { drawStyle: "ring", candles: { kind: "floating" } });
  assert(tagged(floated, "guards").filter((p) => p.material?.kind === "water").length === 5 && tagged(floated, "guards").filter((p) => p.material?.kind === "glass").every((p) => p.material?.colour === "#88aacc"), "…a floating candle's bowl tinted, its water untouched");
  const frosted = stick({ finishes: { guards: { material: "glass-frosted" } } }, { drawStyle: "lantern" }, { kind: "rect", widthMm: 200, depthMm: 200 }, 350);
  assert(tagged(frosted, "guards").length === 1 && tagged(frosted, "guards").every((p) => p.material?.kind === "glass" && p.material.opacity === 0.72), "…a lantern's pane in frosted glass");
  // Drops: crystal of their own.
  const goldDrops = stick({ finishes: { drops: { material: "metal", colour: "#c9a24a" } } }, { drawStyle: "ring", candles: { drops: "full" } });
  assert(tagged(goldDrops, "drops").length === 4 * 8 && tagged(goldDrops, "drops").every((p) => is(p, "#c9a24a", "metal")), "drops of their own: every bead gold metal");
  const amberDrops = stick({ finishes: { drops: { colour: "#d9a441" } } }, { drawStyle: "tiered", count: 9 });
  assert(tagged(amberDrops, "drops").length > 0 && tagged(amberDrops, "drops").every((p) => is(p, "#d9a441", "glass")), "…a tiered piece's glass drops amber, still glass");
  // Shades of their own.
  const velvet = stick({ finishes: { shades: { material: "velvet", colour: "#ede3cf" } } }, { drawStyle: "ring", candles: { shades: true } });
  assert(tagged(velvet, "shades").length === 5 && tagged(velvet, "shades").every((p) => is(p, "#ede3cf", "fabric") && p.material?.twoSided === true), "shades of their own: a velvet cone over every candle");

  // The root is the frame's: a black item is a black foot, stem, cups and arms — white wax on it.
  const blackItem = stick({ finishes: { item: { colour: "#1f1f1f" } } }, { drawStyle: "ring", candles: { drops: "full" } });
  // (The frame's family: since 2026-12-08 its foot, collar, stem and cups are parts of their own.)
  const frameFamily = (b: ItemBuild) => ["frame", "base", "neck", "body", "cup"].flatMap((k) => tagged(b, k));
  assert(frameFamily(blackItem).length > 0 && [...frameFamily(blackItem), ...tagged(blackItem, "arms")].every((p) => is(p, "#1f1f1f", "metal")) && blackItem.material.colour === "#1f1f1f", "{ item: black }: a black frame and arms");
  assert(waxCandles(blackItem).length === 5 && tagged(blackItem, "drops").every((p) => p.material?.kind === "glass" && p.material.colour !== "#1f1f1f"), "…its candles white wax, its drops crystal");
  const ownArms = stick({ finishes: { frame: { colour: "#1f1f1f", material: "metal" }, arms: { material: "glass-clear" } } }, { drawStyle: "ring" });
  assert(tagged(ownArms, "arms").every((p) => p.material?.kind === "glass") && tagged(ownArms, "frame").every((p) => is(p, "#1f1f1f", "metal")), "clear glass arms on a black frame");
  // A body of its own — a cluster's glasses, a tray, a lantern, a fire trough — is not the frame's yet
  // (Plan 2 decides): neither the frame's finish nor the item's moves it.
  for (const style of ["cluster", "floating", "powder", "pillars", "lantern", "fire"] as const)
    assert(json(stick({ finishes: { frame: { colour: "#1f1f1f", material: "metal" }, item: { colour: "#1f1f1f" } } }, { drawStyle: style })) === json(stick({}, { drawStyle: style })), `a ${style}'s body is its own: the frame's finish leaves it`);
  // A pattern on a turned candlestick runs a whole number of times round it.
  const ST: Pattern = { kind: "stripes", colours: ["#ffffff", "#1f3a5f"], widthsMm: [20, 20], direction: "along" };
  const baluster = [{ r: 0.6, z: 0 }, { r: 0.3, z: 0.5 }, { r: 0.5, z: 1 }];
  const turned = stick({ finishes: { frame: { pattern: ST } } }, { drawStyle: "ring", count: 1, profile: baluster }, { kind: "circle", diameterMm: 120 }, 400);
  const body = turned.parts.find((p): p is Extract<Part, { shape: "lathe" }> => p.shape === "lathe" && p.piece === "body")!;
  const rep = body.material?.pattern?.kind === "stripes" ? body.material.pattern.widthsMm.reduce((a, b) => a + b, 0) : NaN;
  const turns = (2 * Math.PI * Math.max(...body.profile.map((q) => q.r))) / rep;
  assert(Math.abs(turns - Math.round(turns)) < 1e-6 && rep !== 40, `a striped turned body: a whole number of stripes round it (${turns.toFixed(4)})`);
  // An INSTANCED request's parts are fitted in the request's own surface, never the frame's (ruling
  // R21): a lathe with no surface of its own in a plain request stays as it is — it is drawn in that
  // request's material — however striped the frame round it; in a striped request it is fitted round.
  {
    const stripedLook = candlestickLookOf(DEFAULT_TONE.candlestick, undefined, candlestickFinishesOf({ finishes: { frame: { pattern: ST } } } as unknown as MapAppearance, "row"));
    const lathe: Part = { shape: "lathe", profile: [{ r: 30, z: 0 }, { r: 30, z: 60 }], at: vec3(0, 0, 0) };
    const plainReq = { key: "pebble", parts: [lathe], material: { colour: "#eeeeee", kind: "matte" } as MaterialRef, tag: { type: "item" as const }, at: transform(vec3(0, 0, 0)) };
    const stripedReq = { ...plainReq, key: "striped", material: { colour: "#eeeeee", kind: "fabric", pattern: ST } as MaterialRef };
    const built = candlesIn({ parts: [], material: stripedLook.frame, instanced: [plainReq, stripedReq], emitters: [] }, stripedLook);
    assert(stripedLook.frame.pattern?.kind === "stripes", "(the frame round them is striped)");
    assert(built.instanced[0] === plainReq && built.instanced[0].parts[0] === lathe && lathe.material === undefined, "a material-less lathe in a plain instanced request is not dressed in the striped frame's surface");
    const fitted = built.instanced[1].parts[0];
    assert(fitted !== lathe && fitted.material?.pattern?.kind === "stripes" && fitted.material.colour === "#eeeeee" && built.instanced[1].key === `striped:${stripedLook.key}`, "…in a striped request it is fitted round in THAT surface, a geometry of its own");
  }
  // A SET of holders: the candle on every holder in the candles' colour.
  const setRow = (finishes?: Record<string, unknown>): Product => ({
    id: "set-row",
    name: "סט פמוטים",
    category: "candlesticks",
    layer: "table",
    dimensions: { diameterMm: 100, heightMm: 300 },
    categoryFields: { arms: 1 },
    styleTags: [],
    variants: [],
    appearance: {
      shape: "circle",
      content: "none",
      symbolStyle: "ring",
      revolve: baluster,
      material: "glass-clear",
      candles: { kind: "pillar", holderOnly: true, holderSet: true },
      parts: [{ id: "piece-2", shape: "circle", diameterMm: 100, widthMm: 100, depthMm: 100, x: 125, y: 0, rotation: 0, heightMm: 200, revolve: baluster, material: "glass-clear" }],
      ...(finishes ? { finishes } : {}),
    } as unknown as MapAppearance,
  });
  const setParts = (p: Product) => itemScene(p).scene.nodes.filter((n): n is BodyNode => n.kind === "body" && n.tag.type !== "ground" && n.tag.type !== "contact").flatMap((n) => n.parts);
  const setWax = setParts(setRow({ candles: { colour: "#111111" } })).filter((p) => p.piece === "candles");
  assert(setWax.length === setParts(setRow()).filter((p) => p.piece === "candles").length && setWax.length >= 2 && setWax.every((p) => is(p, "#111111", "matte")), `a set of holders: every holder's candle in the candles' colour (${setWax.length})`);
}
// Item editor plan 1, task 10 — a vessel's body inside and out, its rim and its handles in their own
// finishes (lib/catalog/finish.ts), and glass relief on the part that says it: a part whose own finish
// (or a parent's below the root — `body` for `body.outside`) carries a relief is pressed with it, and
// only it; the row's old `glass` — the whole item's relief — presses by today's rule.
{
  const vaseRow = (appearance: Record<string, unknown>, extra: Partial<Product> = {}): Product => ({
    id: "vase-row",
    name: "אגרטל",
    category: "vases",
    layer: "table",
    dimensions: { diameterMm: 250, heightMm: 400 },
    categoryFields: {},
    styleTags: [],
    variants: [],
    appearance: { shape: "circle", content: "none", ...appearance } as unknown as MapAppearance,
    ...extra,
  });
  /** Every part of the vessel's bodies, each with the material it is drawn in. */
  const partsOfRow = (p: Product): Part[] =>
    itemScene(p)
      .scene.nodes.filter((n): n is BodyNode => n.kind === "body" && n.tag.type !== "ground" && n.tag.type !== "contact")
      .flatMap((n) => n.parts.map((q) => ({ ...q, material: q.material ?? n.material })));
  const scene = (p: Product) => normalizeScene(itemScene(p).scene);
  const tagged = (parts: Part[], piece: string) => parts.filter((q) => q.piece === piece);
  const lathes = (parts: Part[]) => parts.filter((q): q is Extract<Part, { shape: "lathe" }> => q.shape === "lathe");
  const is = (p: Part | undefined, colour: string, kind: string) => p?.material?.colour === colour && p.material.kind === kind;
  const json = (b: ItemBuild) => JSON.stringify(b, (k, v) => (k === "tag" ? undefined : v));
  const RIBBED: GlassSpec = { relief: "ribbed", count: 24 };
  const CIRCLE: Footprint = { kind: "circle", diameterMm: 250 };

  // The look itself (vesselLookOf): nothing said, the inside and the handles ARE the outside (the same
  // object — one surface, as a vessel always was). The inside is read up the TREE (body.inside → body →
  // the item), never off the outside's own finish: a gilded outside is plain glass inside.
  const V0 = vesselLookOf("#ffffff", undefined, undefined);
  assert(V0.inside === V0.outside && V0.handles === V0.outside && V0.outside.kind === "glass", "the look with nothing said: one pale glass, inside, outside and handles");
  const VG = vesselLookOf("#ffffff", undefined, vesselFinishesOf({ finishes: { "body.outside": { colour: "#c9a24a", material: "metal" } } } as unknown as MapAppearance));
  assert(VG.outside.kind === "metal" && VG.outside.colour === "#c9a24a" && VG.inside !== VG.outside && JSON.stringify(VG.inside) === JSON.stringify(V0.inside), '{ "body.outside": gold } alone: gold outside, the vessel\'s own glass inside');
  const VR = vesselLookOf("#ffffff", undefined, vesselFinishesOf({ finishes: { body: { colour: "#aa2222" }, "body.outside": { colour: "#c9a24a", material: "metal" } } } as unknown as MapAppearance));
  assert(VR.outside.kind === "metal" && VR.outside.colour === "#c9a24a" && VR.inside.colour === "#aa2222" && VR.inside.kind === "gloss", '{ body: red, "body.outside": gold }: gold outside, red inside (its part\'s)');
  const VI = vesselLookOf("#ffffff", undefined, vesselFinishesOf({ finishes: { "body.inside": { colour: "#1f3a5f" } } } as unknown as MapAppearance));
  assert(VI.inside !== VI.outside && VI.inside.colour === "#1f3a5f" && VI.inside.kind === "gloss" && VI.outside.kind === "glass", "…an inside of its own: navy glaze inside clear glass");

  // A row that says nothing new builds the vessel a context with no finishes builds: every style, in
  // the row's glass, metal, glaze or crystal and by its tone — and a plinth by its name.
  for (const name of ["אגרטל", "פודיום עגול"])
    for (const drawStyle of [undefined, ...SYMBOL_STYLES.vase!.styles])
      for (const material of [undefined, "metal", "ceramic", "crystal", "glass-clear", "wood"] as (Material | undefined)[])
        for (const tone of ["#ffffff", "#c9a24a"]) {
          const extra: Partial<ItemContext> = { tone, ...(drawStyle ? { drawStyle: drawStyle as ItemContext["drawStyle"] } : {}), ...(material ? { material } : {}) };
          const row = vaseRow(material ? { material } : {}, { name });
          const finishes = finishesFor(row.appearance, "vase", row.id, drawStyle);
          const withRow = itemBody("vase", ctxOf(CIRCLE, 400, { product: row, ...(Object.keys(finishes).length ? { finishes } : {}), ...extra }));
          const bare = itemBody("vase", ctxOf(CIRCLE, 400, { product: vaseRow({}, { name }), ...extra }));
          assert(json(withRow) === json(bare), `no finishes, the vessel it always was: ${name} ${drawStyle ?? "-"} ${material ?? "-"} ${tone}`);
        }

  // The old `glass` is the whole item's relief: the same vessel as the relief written on the root.
  for (const glass of [RIBBED, { relief: "cut", rim: "scalloped", rimBand: "#c9a24a" }, { lustre: true, relief: "fluted" }] as GlassSpec[])
    for (const material of [undefined, "glass-clear", "crystal"] as (Material | undefined)[]) {
      const m = material ? { material } : {};
      assert(scene(vaseRow({ glass, ...m })) === scene(vaseRow({ finishes: { item: { relief: glass } }, ...m })), `the old glass and the item's relief build the same vessel: ${JSON.stringify(glass)} ${material ?? "-"}`);
    }
  // …by today's rule: every turned part of the glass pressed, its inside with its outside.
  const legacyVase = partsOfRow(vaseRow({ glass: RIBBED }));
  assert(lathes(legacyVase).length === 2 && lathes(legacyVase).every((q) => q.relief?.kind === "ribbed" && q.relief.count === 24), "a legacy ribbed vase: its outside and its inside pressed, 24 ribs");

  // A FOOTED vessel — a bowl turned to its own profile, standing on a turned foot of its own (a second
  // shape, the element model's): the row's glass presses the foot too (today's rule); a relief on the
  // body's OUTSIDE presses the outside alone — not the foot, not the inside.
  const BOWL = [{ r: 0.3, z: 0 }, { r: 1, z: 0.6 }, { r: 0.8, z: 1 }];
  const FOOT = [{ r: 1, z: 0 }, { r: 0.6, z: 1 }];
  const footed = (appearance: Record<string, unknown>) =>
    vaseRow({ revolve: BOWL, parts: [{ id: "foot", shape: "circle", diameterMm: 180, widthMm: 180, depthMm: 180, x: 0, y: 0, rotation: 0, heightMm: 40, revolve: FOOT }], ...appearance });
  const footOf = (parts: Part[]) => lathes(parts).filter((q) => !q.piece?.startsWith("body"));
  const old = partsOfRow(footed({ glass: RIBBED }));
  assert(footOf(old).length === 1 && footOf(old)[0].relief?.kind === "ribbed" && lathes(tagged(old, "body.outside"))[0]?.relief?.kind === "ribbed", "a footed vessel with the row's glass: its foot pressed with its body (today's rule)");
  const own = partsOfRow(footed({ finishes: { "body.outside": { relief: RIBBED } } }));
  const ownBody = lathes(tagged(own, "body.outside"));
  assert(ownBody.length === 1 && ownBody[0].relief?.kind === "ribbed" && ownBody[0].relief.count === 24 && ownBody[0].relief.depthMm >= RELIEF_MM.min, '{ "body.outside": ribbed ×24 }: the body\'s outside pressed, 24 ribs');
  assert(footOf(own).length === 1 && !footOf(own)[0].relief, "…and not the foot");
  assert(lathes(tagged(own, "body.inside")).every((q) => !q.relief), "…nor the inside: only the outside says it");
  const whole = partsOfRow(footed({ finishes: { body: { relief: RIBBED } } }));
  const wholeBody = lathes(whole).filter((q) => q.piece?.startsWith("body"));
  assert(wholeBody.length === 2 && wholeBody.every((q) => q.relief?.count === 24) && !footOf(whole)[0].relief, "{ body: ribbed }: the outside and the inside, never the foot");
  // A relief on a part of a lamp: its shade alone, its inner shell with it (the same surface).
  const lampOwn = partsOfRow({ ...vaseRow({ symbolStyle: "globe", material: "glass-clear", finishes: { "shade.outside": { relief: RIBBED }, "shade.inside": { colour: "#c9a24a", material: "metal" } } }), id: "lamp-row", category: "lamps", name: "מנורה" });
  assert(lathes(tagged(lampOwn, "shade.outside"))[0]?.relief?.count === 24 && lathes(tagged(lampOwn, "shade.inside"))[0]?.relief?.count === 24 && lathes(tagged(lampOwn, "base")).every((q) => !q.relief), '{ "shade.outside": ribbed }: a lamp\'s shade pressed, its lining with it, its base never');

  // The body in its own finish, each slot read up the tree from its part (DECIDE 24): the outside's own
  // finish is the outside's alone.
  const plainInside = JSON.stringify(lathes(tagged(partsOfRow(vaseRow({})), "body.inside"))[0]?.material);
  const gold = partsOfRow(vaseRow({ finishes: { "body.outside": { colour: "#c9a24a", material: "metal" } } }));
  assert(is(lathes(tagged(gold, "body.outside"))[0], "#c9a24a", "metal") && JSON.stringify(lathes(tagged(gold, "body.inside"))[0]?.material) === plainInside && lathes(tagged(gold, "body.inside"))[0]?.material?.kind === "glass", '{ "body.outside": gold metal }: a gilded outside, the vessel\'s own glass inside');
  const redGold = partsOfRow(vaseRow({ finishes: { body: { colour: "#aa2222" }, "body.outside": { colour: "#c9a24a", material: "metal" } } }));
  assert(is(lathes(tagged(redGold, "body.outside"))[0], "#c9a24a", "metal") && is(lathes(tagged(redGold, "body.inside"))[0], "#aa2222", "gloss"), '{ body: red, "body.outside": gold }: gold outside, red inside — the inside is its part\'s, not the outside\'s');
  const lined = partsOfRow(vaseRow({ finishes: { "body.outside": { colour: "#c9a24a", material: "metal" }, "body.inside": { colour: "#ffffff", material: "ceramic" } } }));
  assert(is(lathes(tagged(lined, "body.outside"))[0], "#c9a24a", "metal") && is(lathes(tagged(lined, "body.inside"))[0], "#ffffff", "gloss"), "…an inside of its own: white glaze in a gold vase");
  const navy = partsOfRow(vaseRow({ finishes: { body: { colour: "#1f3a5f" } } }));
  assert(lathes(navy).length === 2 && lathes(navy).every((q) => is(q, "#1f3a5f", "gloss")), "{ body: navy }: outside and inside, glazed (not pale, not metal)");
  const item = partsOfRow(vaseRow({ finishes: { item: { colour: "#334455" } } }));
  assert(lathes(item).length === 2 && lathes(item).every((q) => is(q, "#334455", "gloss")), "{ item: colour }: the whole vessel in it");
  const crystalBody = partsOfRow(vaseRow({ material: "crystal", finishes: { "body.outside": { colour: "#d9a441" } } }));
  const crystalIn = lathes(tagged(crystalBody, "body.inside"))[0];
  assert(lathes(crystalBody).length === 2 && lathes(crystalBody).every((q) => q.material?.kind === "crystal" && (q.material.opacity ?? 1) < 0.6) && is(lathes(tagged(crystalBody, "body.outside"))[0], "#d9a441", "crystal") && crystalIn?.material?.colour !== "#d9a441", "a crystal vessel with an amber outside: still seen through, its inside the clear crystal");
  const plinth = partsOfRow(vaseRow({ shape: "rect", finishes: { "body.outside": { colour: "#111111" } } }, { name: "פודיום 60×45", dimensions: { widthMm: 450, depthMm: 450, heightMm: 600 } }));
  assert(plinth.length === 1 && plinth[0].shape === "box" && is(plinth[0], "#111111", "matte"), "a plinth in its own colour: a matte black block");
  // A striped body: its stripes fitted round each turned wall — the body's on both walls, the outside's
  // on the outside alone.
  const ST: Pattern = { kind: "stripes", colours: ["#ffffff", "#1f3a5f"], widthsMm: [20, 20], direction: "along" };
  const wholeTurns = (q: Extract<Part, { shape: "lathe" }>) => {
    const pt = q.material?.pattern;
    const rep = pt?.kind === "stripes" ? pt.widthsMm.reduce((a, b) => a + b, 0) : NaN;
    const turns = (2 * Math.PI * Math.max(...q.profile.map((x) => x.r))) / rep;
    return Math.abs(turns - Math.round(turns)) < 1e-6 && rep !== 40;
  };
  const striped = lathes(partsOfRow(vaseRow({ finishes: { body: { pattern: ST } } })));
  assert(striped.length === 2 && striped.every(wholeTurns), "{ body: stripes }: a whole number of stripes round its outside and its inside, each fitted to its own wall");
  const stripedOut = partsOfRow(vaseRow({ finishes: { "body.outside": { pattern: ST } } }));
  assert(lathes(tagged(stripedOut, "body.outside")).every(wholeTurns) && lathes(tagged(stripedOut, "body.inside")).every((q) => !q.material?.pattern), '{ "body.outside": stripes }: the outside striped and fitted, the inside plain');
  assert(ST.widthsMm[0] === 20, "…the stored pattern untouched");

  // Handles in their own finish; the jar in its own.
  const urnRow = (finishes?: Record<string, unknown>) => vaseRow({ symbolStyle: "urn", ...(finishes ? { finishes } : {}) }, { dimensions: { diameterMm: 300, heightMm: 500 } });
  const plainUrn = partsOfRow(urnRow());
  const jar = JSON.stringify(lathes(tagged(plainUrn, "body.outside"))[0]?.material);
  assert(tagged(plainUrn, "handles").length > 20 && tagged(plainUrn, "handles").every((q) => JSON.stringify(q.material) === jar), "a jar's handles in the jar's own material, as before");
  const goldHandles = partsOfRow(urnRow({ handles: { colour: "#c9a24a", material: "metal" } }));
  assert(tagged(goldHandles, "handles").length > 20 && tagged(goldHandles, "handles").every((q) => is(q, "#c9a24a", "metal")) && JSON.stringify(lathes(goldHandles).map((q) => q.material)) === JSON.stringify(lathes(plainUrn).map((q) => q.material)), "{ handles: gold metal }: gold handles on the same jar");

  // The rim — the gold band round a pressed glass's lip — in its own finish; a material alone keeps
  // the band's colour.
  const bandOf = (finishes?: Record<string, unknown>) => tagged(partsOfRow(vaseRow({ material: "glass-clear", glass: { relief: "ribbed", rimBand: "#c9a24a" }, ...(finishes ? { finishes } : {}) })), "rim").filter((q) => q.shape === "torus");
  assert(bandOf().length > 0 && bandOf().every((q) => is(q, "#c9a24a", "metal")), "a gold rim, as before");
  assert(bandOf({ rim: { colour: "#b0b0b0" } }).length > 0 && bandOf({ rim: { colour: "#b0b0b0" } }).every((q) => is(q, "#b0b0b0", "metal")), "{ rim: silver }: a silver band");
  assert(bandOf({ rim: { material: "ceramic" } }).length > 0 && bandOf({ rim: { material: "ceramic" } }).every((q) => is(q, "#c9a24a", "gloss")), "{ rim: ceramic }: a glazed band, still its gold");
  // The band a candlestick's shade wears is its part's own (`shades`), never re-dressed in the shades'.
  const shadeBand = withGlass(
    { material: { colour: "#ffffff", kind: "glass" }, parts: [{ shape: "lathe", profile: [{ r: 0, z: 0 }, { r: 50, z: 0 }, { r: 50, z: 80 }], at: vec3(0, 0, 0), piece: "shades" }], instanced: [], emitters: [] },
    { rimBand: "#c9a24a" },
    { finishes: candlestickFinishesOf({ finishes: { shades: { material: "velvet", colour: "#ede3cf" } } } as unknown as MapAppearance), band: () => ({ material: "velvet", colour: "#ede3cf" }) },
  ).parts.find((q) => q.shape === "torus");
  assert(shadeBand?.material?.kind === "metal" && shadeBand.material.colour === "#c9a24a", "…a band that is its part's own (a candlestick's shades) stays the glass's gold");

  // Ruling R17: an old `glass.rimBand` keeps its own colour against an old lamp `trim` colour — only a
  // trim finish written as one recolours the band.
  const lampRowOf = (appearance: Record<string, unknown>): Product => ({ ...vaseRow({ symbolStyle: "globe", material: "glass-clear", glass: { relief: "ribbed", rimBand: "#c9a24a" }, ...appearance }), id: "lamp-band", category: "lamps", name: "מנורה" });
  const trimTori = (p: Product) => tagged(partsOfRow(p), "trim").filter((q) => q.shape === "torus");
  const goldBands = trimTori(lampRowOf({})).length;
  const oldTrim = trimTori(lampRowOf({ lamp: { trim: "#aa0000" } }));
  assert(goldBands > 0 && oldTrim.filter((q) => is(q, "#c9a24a", "metal")).length === goldBands && oldTrim.some((q) => is(q, "#aa0000", "metal")), "an old rimBand beside an old lamp trim: the glass's band still gold, the lamp's trim its red — today's look");
  const newTrim = trimTori(lampRowOf({ finishes: { trim: { colour: "#b0b0b0" } } }));
  assert(newTrim.length >= goldBands && newTrim.every((q) => is(q, "#b0b0b0", "metal")), "…a trim finish written as one recolours the band, and the trim with it");

  // Every part is read up the tree (DECIDE 24): a jar's handles are its BODY's (their parent is `body`,
  // lib/catalog/part-registry.ts) — the body's finish reaches them, the outside's never does.
  const gildedJar = partsOfRow(urnRow({ "body.outside": { colour: "#c9a24a", material: "metal" } }));
  assert(is(lathes(tagged(gildedJar, "body.outside"))[0], "#c9a24a", "metal") && tagged(gildedJar, "handles").length > 20 && tagged(gildedJar, "handles").every((q) => JSON.stringify(q.material) === jar), '{ "body.outside": gold }: a gilded jar on its own handles — the outside\'s finish never reaches them');
  const redJar = partsOfRow(urnRow({ body: { colour: "#aa2222" } }));
  assert(tagged(redJar, "handles").length > 20 && tagged(redJar, "handles").every((q) => is(q, "#aa2222", "gloss")) && lathes(redJar).every((q) => is(q, "#aa2222", "gloss")), "{ body: red }: a red jar on red handles — the body's finish reaches them through the tree");
}

// Item editor plan 1, task 10, fix round 1 — a FOOTED vessel's foot (a shape of its own, the element
// model's) is the WHOLE vessel's, never a slot's: neither the outside's colour nor the body's stripes
// reach it, and a pattern on the whole vessel is fitted round it.
{
  const BOWL = [{ r: 0.3, z: 0 }, { r: 1, z: 0.6 }, { r: 0.8, z: 1 }];
  const FOOT = [{ r: 1, z: 0 }, { r: 0.6, z: 1 }];
  const ST: Pattern = { kind: "stripes", colours: ["#ffffff", "#1f3a5f"], widthsMm: [20, 20], direction: "along" };
  const footedRow = (finishes?: Record<string, unknown>): Product => ({
    id: "vase-footed",
    name: "אגרטל",
    category: "vases",
    layer: "table",
    dimensions: { diameterMm: 250, heightMm: 400 },
    categoryFields: {},
    styleTags: [],
    variants: [],
    appearance: { shape: "circle", content: "none", revolve: BOWL, parts: [{ id: "foot", shape: "circle", diameterMm: 180, widthMm: 180, depthMm: 180, x: 0, y: 0, rotation: 0, heightMm: 40, revolve: FOOT }], ...(finishes ? { finishes } : {}) } as unknown as MapAppearance,
  });
  const lathesOf = (p: Product) =>
    itemScene(p)
      .scene.nodes.filter((n): n is BodyNode => n.kind === "body" && n.tag.type !== "ground" && n.tag.type !== "contact")
      .flatMap((n) => n.parts.map((q): Part => ({ ...q, material: q.material ?? n.material })))
      .filter((q): q is Extract<Part, { shape: "lathe" }> => q.shape === "lathe");
  const foot = (p: Product) => lathesOf(p).find((q) => !q.piece?.startsWith("body"));
  const turns = (q: Extract<Part, { shape: "lathe" }> | undefined) => {
    const pt = q?.material?.pattern;
    const rep = pt?.kind === "stripes" ? pt.widthsMm.reduce((a, b) => a + b, 0) : NaN;
    return q ? (2 * Math.PI * Math.max(...q.profile.map((x) => x.r))) / rep : NaN;
  };
  const plainFoot = JSON.stringify(foot(footedRow())?.material);
  const gilded = footedRow({ "body.outside": { colour: "#c9a24a", material: "metal" } });
  const gOut = lathesOf(gilded).find((q) => q.piece === "body.outside");
  assert(gOut?.material?.kind === "metal" && gOut.material.colour === "#c9a24a" && JSON.stringify(foot(gilded)?.material) === plainFoot && foot(gilded)?.material?.kind === "glass", '{ "body.outside": gold }: a gilded body on its own glass foot');
  const stripedBody = footedRow({ body: { pattern: ST } });
  assert(lathesOf(stripedBody).filter((q) => q.piece?.startsWith("body")).every((q) => Math.abs(turns(q) - Math.round(turns(q))) < 1e-6) && !foot(stripedBody)?.material?.pattern, "{ body: stripes }: the body striped and fitted, the foot plain");
  const stripedAll = foot(footedRow({ item: { pattern: ST } }));
  assert(!!stripedAll?.material?.pattern && Math.abs(turns(stripedAll) - Math.round(turns(stripedAll))) < 1e-6, `{ item: stripes }: the whole vessel striped — its foot too, a whole number of stripes round it (${turns(stripedAll).toFixed(3)})`);
}

// Item editor plan 1, task 10, fix round 1 — a SET of holders whose second holder has no surface of
// its own wears the frame's stripes FITTED round it, as the first does.
{
  const baluster = [{ r: 0.6, z: 0 }, { r: 0.3, z: 0.5 }, { r: 0.5, z: 1 }];
  const ST: Pattern = { kind: "stripes", colours: ["#ffffff", "#1f3a5f"], widthsMm: [7, 7], direction: "along" };
  const setRow: Product = {
    id: "set-row-frame",
    name: "סט פמוטים",
    category: "candlesticks",
    layer: "table",
    dimensions: { diameterMm: 100, heightMm: 300 },
    categoryFields: { arms: 1 },
    styleTags: [],
    variants: [],
    appearance: {
      shape: "circle",
      content: "none",
      symbolStyle: "ring",
      revolve: baluster,
      candles: { kind: "pillar", holderOnly: true, holderSet: true },
      parts: [{ id: "piece-2", shape: "circle", diameterMm: 100, widthMm: 100, depthMm: 100, x: 125, y: 0, rotation: 0, heightMm: 200, revolve: baluster }],
      finishes: { frame: { colour: "#111111", pattern: ST } },
    } as unknown as MapAppearance,
  };
  const bodies = itemScene(setRow)
    .scene.nodes.filter((n): n is BodyNode => n.kind === "body" && n.tag.type !== "ground" && n.tag.type !== "contact")
    .flatMap((n) => n.parts.map((q): Part => ({ ...q, material: q.material ?? n.material })))
    .filter((p): p is Extract<Part, { shape: "lathe" }> => p.shape === "lathe" && p.piece !== "candles" && !!p.material?.pattern);
  const turnsOf = (q: Extract<Part, { shape: "lathe" }>) => {
    const pt = q.material?.pattern;
    const rep = pt?.kind === "stripes" ? pt.widthsMm.reduce((a, b) => a + b, 0) : NaN;
    return (2 * Math.PI * Math.max(...q.profile.map((x) => x.r))) / rep;
  };
  const xs = new Set(bodies.map((q) => Math.round(q.at.x)));
  assert(xs.size === 2 && bodies.every((q) => Math.abs(turnsOf(q) - Math.round(turnsOf(q))) < 1e-6 && q.material?.colour === "#111111"), `a set of holders in a striped black frame: BOTH holders' bodies fitted (${bodies.map((q) => turnsOf(q).toFixed(3)).join(", ")})`);
}

// Item editor plan 1, task 10 — withGlass as today's rule reads literally (controller ruling R14): the
// widest turned part is counted over EVERY one, a lamp's foot too, and only the pressing skips it; a
// swap to crystal or lustre keeps the side a lined shade is seen from.
{
  const GLASSY: MaterialRef = { colour: "#ffffff", kind: "glass", opacity: 0.3 };
  const turned = (r: number, piece?: string, material?: MaterialRef): Part => ({ shape: "lathe", profile: [{ r: 0, z: 0 }, { r, z: 0 }, { r, z: 100 }], at: vec3(0, 0, 0), ...(piece ? { piece } : {}), ...(material ? { material } : {}) });
  const pressed = (parts: Part[]) => parts.map((q) => q.shape === "lathe" && !!q.relief);
  const footed = withGlass({ material: GLASSY, parts: [turned(200, "base"), turned(80, "shade.outside"), turned(50, "finial")], instanced: [], emitters: [] }, { relief: "ribbed" });
  assert(JSON.stringify(pressed(footed.parts)) === JSON.stringify([false, true, false]), "the foot counts toward the widest (a 50 under 0.3 of a 200 foot is a fitting) but is never pressed itself");
  const lined = (spec: GlassSpec) => withGlass({ material: GLASSY, parts: [turned(100, "shade.outside", { ...GLASSY, side: "front" })], instanced: [], emitters: [] }, spec).parts[0].material;
  assert(lined({ relief: "cut" })?.kind === "crystal" && lined({ relief: "cut" })?.side === "front", "a lined shade pressed into cut crystal: still seen from its front only");
  assert(lined({ lustre: true })?.kind === "metal" && lined({ lustre: true })?.side === "front", "…lustred: still its front only");
  assert(lined({ relief: "ribbed" })?.side === "front", "…ribbed: still its front only");
}

// Item editor plan 1, task 10 — a SET of holders: every holder's candle dressed once, and every turned
// guard's pattern fitted round it (the first holder's too — a second dressing used to put the stored,
// unfitted stripes back on it).
{
  const baluster = [{ r: 0.6, z: 0 }, { r: 0.3, z: 0.5 }, { r: 0.5, z: 1 }];
  const ST: Pattern = { kind: "stripes", colours: ["#ffffff", "#1f3a5f"], widthsMm: [7, 7], direction: "along" };
  const setRow: Product = {
    id: "set-row-guards",
    name: "סט פמוטים",
    category: "candlesticks",
    layer: "table",
    dimensions: { diameterMm: 100, heightMm: 300 },
    categoryFields: { arms: 1 },
    styleTags: [],
    variants: [],
    appearance: {
      shape: "circle",
      content: "none",
      symbolStyle: "ring",
      revolve: baluster,
      material: "glass-clear",
      candles: { kind: "pillar", holderOnly: true, guard: "cylinder", holderSet: true },
      parts: [{ id: "piece-2", shape: "circle", diameterMm: 100, widthMm: 100, depthMm: 100, x: 125, y: 0, rotation: 0, heightMm: 200, revolve: baluster, material: "glass-clear" }],
      finishes: { guards: { pattern: ST } },
    } as unknown as MapAppearance,
  };
  const guards = itemScene(setRow)
    .scene.nodes.filter((n): n is BodyNode => n.kind === "body" && n.tag.type !== "ground" && n.tag.type !== "contact")
    .flatMap((n) => n.parts)
    .filter((p): p is Extract<Part, { shape: "lathe" }> => p.shape === "lathe" && p.piece === "guards");
  const whole = (q: Extract<Part, { shape: "lathe" }>) => {
    const pt = q.material?.pattern;
    const rep = pt?.kind === "stripes" ? pt.widthsMm.reduce((a, b) => a + b, 0) : NaN;
    const turns = (2 * Math.PI * Math.max(...q.profile.map((x) => x.r))) / rep;
    return Math.abs(turns - Math.round(turns)) < 1e-6;
  };
  assert(guards.length >= 2 && guards.every(whole), `a set of holders: every holder's guard wears its stripes a whole number of times round (${guards.filter(whole).length}/${guards.length})`);
}

// PR #8 review — only a SET of holders (CandleSpec.holderSet) puts a candle on every turned shape: a
// candlestick whose added shape is a turned finial or ball is built beside the picture, no flame on it.
{
  const ball = [{ r: 0, z: 0 }, { r: 1, z: 0.5 }, { r: 0, z: 1 }];
  const row = (candles: CandleSpec): Product => ({
    id: "finial-row",
    name: "פמוט עם כדור",
    category: "candlesticks",
    layer: "table",
    dimensions: { diameterMm: 100, heightMm: 300 },
    categoryFields: { arms: 1 },
    styleTags: [],
    variants: [],
    appearance: {
      shape: "circle",
      content: "none",
      symbolStyle: "ring",
      revolve: [{ r: 0.6, z: 0 }, { r: 0.3, z: 0.5 }, { r: 0.5, z: 1 }],
      candles,
      parts: [{ id: "piece-2", shape: "circle", diameterMm: 60, widthMm: 60, depthMm: 60, x: 120, y: 0, rotation: 0, heightMm: 60, revolve: ball }],
    } as unknown as MapAppearance,
  });
  const built = (candles: CandleSpec) => {
    const nodes = itemScene(row(candles)).scene.nodes;
    return {
      emitters: nodes.filter((n) => n.kind === "emitter").length,
      candles: nodes.filter((n): n is BodyNode => n.kind === "body" && n.tag.type !== "ground" && n.tag.type !== "contact").flatMap((n) => n.parts).filter((p) => p.piece === "candles").length,
    };
  };
  const plain = built({ kind: "pillar", holderOnly: true });
  const set = built({ kind: "pillar", holderOnly: true, holderSet: true });
  assert(plain.emitters === 1 && plain.candles === 1, `a turned ball beside a candlestick grows no candle: one candle, one flame (${plain.candles}, ${plain.emitters})`);
  assert(set.emitters === 2 && set.candles === 2, `a SET of holders: a candle and a flame on the turned shape too (${set.candles}, ${set.emitters})`);
}

// An UNCONVERTED kind's root (plan 2 task 8): its finish's material and shine — STATED, in the new
// fields — dress the recipe's body, the colour staying the shade's tone; with nothing stated (an old
// `material` included) it is what it was; a drawn shape's own finish is never overridden.
{
  const fp: Footprint = { kind: "rect", widthMm: 1800, depthMm: 900 };
  const sofaRow = (appearance: Record<string, unknown>): Product => ({ id: "sofa-row", name: "ספה", category: "sofas", layer: "floor", dimensions: { widthMm: 1800, depthMm: 900, heightMm: 800 }, categoryFields: {}, styleTags: [], variants: [], appearance: appearance as unknown as MapAppearance });
  /** A sofa row as the room builds it: the context carries the row, its resolved finishes and its material. */
  const sofaOf = (appearance: Record<string, unknown>) => {
    const product = sofaRow(appearance);
    const finishes = finishesFor(product.appearance, "sofa", product.id);
    const material = finishes.item?.material;
    return itemBody("sofa", ctxOf(resolveFootprint(product), 800, { tone: DEFAULT_TONE.sofa, product, ...(Object.keys(finishes).length ? { finishes } : {}), ...(material ? { material } : {}) }));
  };
  const plainSofa = sofaOf({ shape: "rect", content: "none" });
  assert(JSON.stringify(sofaOf({ shape: "rect", content: "none", finishes: { item: {} } })) === JSON.stringify(plainSofa), "a sofa whose root says nothing is the sofa it was");
  const glossy = sofaOf({ shape: "rect", content: "none", finishes: { item: { material: "leather", shine: "gloss" } } });
  assert(glossy.material.shine === "gloss" && glossy.parts.every((q) => (q.material ?? glossy.material).shine === "gloss"), "a sofa with a gloss root: every part of it is glossy");
  assert(glossy.parts.length === plainSofa.parts.length && glossy.parts.every((q, i) => (q.material?.colour ?? glossy.material.colour) === (plainSofa.parts[i].material?.colour ?? plainSofa.material.colour).toLowerCase()), "…in the shade's tone, each part its own colour");
  const marble = sofaOf({ shape: "rect", content: "none", finishes: { item: { material: "marble" } } });
  assert(marble.parts.every((q) => (q.material ?? marble.material).texture === "marble"), "a sofa made of marble wears marble on every part");
  const shineOnly = sofaOf({ shape: "rect", content: "none", finishes: { item: { shine: "matte" } } });
  assert(shineOnly.material.shine === "matte" && !shineOnly.material.texture, "a shine alone leaves the material as it was");
  // A shade's own finish over the row's, in the shown shade.
  const shaded = () => {
    const product = { ...sofaRow({ shape: "rect", content: "none", finishes: { item: { shine: "satin" } }, shadeFinishes: { v2: { item: { shine: "gloss" } } } }), variants: [{ id: "v2", name: "ב", swatch: "#223344" }] } as Product;
    return itemBody("sofa", ctxOf(fp, 800, { tone: DEFAULT_TONE.sofa, product, resolved: { product, variant: product.variants[0], swatch: "#223344" } as unknown as ItemContext["resolved"] })).material.shine;
  };
  assert(shaded() === "gloss", "the shown shade's root finish is read over the row's");
  // DECIDE 23: an OLD root material (material, baseMaterial, a shade's) builds nothing on such a kind.
  for (const old of [{ material: "marble" }, { baseMaterial: "marble" }, { shadeMaterials: { v2: "marble" } }]) {
    const b = sofaOf({ shape: "rect", content: "none", ...old });
    assert(JSON.stringify(b) === JSON.stringify(plainSofa), `a sofa with only an old root material (${Object.keys(old)[0]}) builds exactly as before`);
  }
  // DECIDE 26: a drawn shape's own finish is the model's, whatever the root says.
  const shaped = sofaOf({
    shape: "rect",
    content: "none",
    finishes: { item: { material: "marble", shine: "gloss" } },
    parts: [{ id: "end", shape: "rect", widthMm: 400, depthMm: 400, x: 1100, y: 0, rotation: 0, zMm: 0, heightMm: 300, finish: { material: "wood", colour: "#7a4b21", shine: "satin" } }],
  });
  const own = shaped.parts.filter((q) => q.material?.texture === "wood");
  assert(own.length > 0 && own.every((q) => q.material?.shine === "satin" && q.material?.colour === "#7a4b21"), "an added shape's own finish keeps its material, colour and shine under a root finish");
  assert(shaped.parts.some((q) => (q.material ?? shaped.material).texture === "marble" && (q.material ?? shaped.material).shine === "gloss"), "…and the recipe's parts still wear the root's");
  // Water takes no shine.
  const fountainProduct: Product = { ...sofaRow({ shape: "circle", content: "none", finishes: { item: { shine: "gloss" } } }), category: "fountains", dimensions: { diameterMm: 1200, heightMm: 900 } };
  const fountain = itemBody("fountain", ctxOf({ kind: "circle", diameterMm: 1200 }, 900, { tone: DEFAULT_TONE.fountain, product: fountainProduct }));
  assert(fountain.parts.some((q) => (q.material ?? fountain.material).kind === "water") && fountain.parts.filter((q) => (q.material ?? fountain.material).kind === "water").every((q) => !(q.material ?? fountain.material).shine), "a fountain's water takes no shine");
}

// Part shapes, Plan 1 task 1 (2026-12-08) — a candlestick's frame split into the parts a designer
// names: its base (the foot), neck (the collar the arms leave), body (the stem, a turned body) and
// cup (under every candle). The frame stays their parent: what it says reaches all four; what one says
// reaches only it.
{
  const CIRCLE: Footprint = { kind: "circle", diameterMm: 400 };
  const stick = (appearance: Record<string, unknown>, extra: Partial<ItemContext> = {}) => itemBody("candlestick", candleRowCtx(CIRCLE, 600, appearance, { count: 6, drawStyle: "ring", ...extra }));
  const of = (b: ItemBuild, piece: string) => b.parts.filter((p) => p.piece === piece);
  const plain = stick({});
  assert(of(plain, "base").length === 1 && of(plain, "base")[0].shape === "lathe", "a ring candlestick's foot is its base (one lathe)");
  assert(of(plain, "neck").length === 1 && of(plain, "body").length === 1 && of(plain, "body")[0].shape === "cylinder", "…its collar its neck, its stem its body");
  assert(of(plain, "cup").length === 6 && of(plain, "arms").length === 6, "…a cup under each of its six candles, one per arm");
  assert(of(plain, "frame").length === 0, "…and nothing of it is left untagged as the frame");
  const baluster = [{ r: 0.6, z: 0 }, { r: 0.3, z: 0.5 }, { r: 0.5, z: 1 }];
  const turnedStick = itemBody("candlestick", candleRowCtx({ kind: "circle", diameterMm: 120 }, 400, {}, { count: 1, profile: baluster }));
  assert(of(turnedStick, "body").length === 1 && of(turnedStick, "body")[0].shape === "lathe" && of(turnedStick, "neck").length === 0 && of(turnedStick, "cup").length === 1, "a turned candlestick: its body the lathe, no neck (P5), one cup");
  // A row of candles on a bar: the bar is still the frame's.
  const rowStick = itemBody("candlestick", candleRowCtx({ kind: "rect", widthMm: 800, depthMm: 120 }, 300, {}, { count: 3 }));
  assert(of(rowStick, "frame").some((p) => p.shape === "box") && of(rowStick, "body").length === 2, "a long row: its bar the frame's, its two posts its body");

  // Finish inheritance after the split (review focus 5).
  const marble = stick({ finishes: { frame: { material: "marble" } } });
  for (const k of ["base", "neck", "body", "cup"]) assert(of(marble, k).length > 0 && of(marble, k).every((p) => p.material?.texture === "marble"), `{ frame: marble } reaches the ${k}`);
  const bodyOnly = stick({ finishes: { body: { material: "marble" } } });
  assert(of(bodyOnly, "body").every((p) => p.material?.texture === "marble"), "{ body: marble } builds the body in marble");
  const others = (b: ItemBuild) => JSON.stringify(b.parts.filter((p) => p.piece !== "body"));
  assert(others(bodyOnly) === others(plain), "…and changes nothing else");
  const bodyColour = stick({ finishes: { frame: { material: "marble" }, body: { colour: "#13ab37" } } });
  assert(of(bodyColour, "body").every((p) => p.material?.texture === "marble" && p.material.colour === "#13ab37") && of(bodyColour, "base").every((p) => p.material?.colour !== "#13ab37"), "a body that says a colour alone takes the frame's marble in it; the foot keeps the frame's");
  // A cluster's candle cups are their own metal: the frame never reached them, nor does a cup finish.
  const cluster = (a: Record<string, unknown>) => JSON.stringify(stick(a, { drawStyle: "cluster", count: 5 }));
  assert(cluster({ finishes: { cup: { colour: "#13ab37" } } }) === cluster({}), "a cluster's cups are not the frame's: a cup finish leaves them");
  // The whole item's relief presses a candlestick's turned foot (`base`) as it did while it was the
  // frame's — only a LAMP's base is never pressed (withGlass).
  const relieved = stick({ finishes: { item: { relief: { relief: "ribbed" } } } });
  const foot = of(relieved, "base")[0];
  assert(foot.shape === "lathe" && !!foot.relief, "the item's relief still presses the candlestick's foot, now its base");
}

// Every arm a recipe builds is NAMED (Part.run, plan 2026-12-10 P6): one name per arm, unique in the
// build, on each of its primitives — what the rod pass (./rod-forms.ts) sweeps as one.
{
  const armsOf = (b: ItemBuild) => b.parts.filter((p) => p.piece === "arms");
  const runsOf = (b: ItemBuild) => new Set(armsOf(b).map((p) => p.run));
  const stick = (extra: Partial<ItemContext>) => itemBody("candlestick", ctxOf({ kind: "circle", diameterMm: 400 }, 600, { count: 6, drawStyle: "ring", ...extra }));
  const six = stick({});
  assert(armsOf(six).length === 6 && runsOf(six).size === 6, "a 6-arm ring builds exactly 6 runs");
  const s = stick({ candles: { armShape: "s" } });
  const beads = armsOf(s).filter((p) => p.shape === "sphere");
  assert(runsOf(s).size === 6 && beads.length > 60 && [...runsOf(s)].every((r) => beads.filter((p) => p.run === r).length > 10), "an S-arm's beads are one run each: 6 runs of many beads");
  const tiers = stick({ drawStyle: "tiered", count: 9 });
  assert(runsOf(tiers).size === armsOf(tiers).length && [...runsOf(tiers)].some((r) => r?.startsWith("o")) && [...runsOf(tiers)].some((r) => r?.startsWith("i")), "tiers: an outer and an inner ring of runs, every arm its own name");
  const turnedStick = stick({ count: 5, profile: [{ r: 1, z: 0 }, { r: 0.5, z: 1 }] });
  for (const [name, b] of [["ring", six], ["S", s], ["tiered", tiers], ["turned", turnedStick], ["fan", stick({ drawStyle: "fan", count: 5 })], ["fan of one", stick({ drawStyle: "fan", count: 1 })], ["sleeves", stick({ drawStyle: "sleeves" })]] as const)
    assert(armsOf(b).length > 0 && armsOf(b).every((p) => typeof p.run === "string" && p.run.length > 0), `every primitive tagged arms has a run (${name})`);
  for (const st of CANDLE_STYLES) {
    const b = stick({ drawStyle: st });
    assert(armsOf(b).every((p) => typeof p.run === "string"), `…on every candle style (${st})`);
  }
}

// A part TIED along an arm (Part.tie) carries `from`, where the recipe put its `at`, in the item frame:
// a turned build (`turnPart`) turns `from` exactly as it turns `at` — else a second rod pass moves it
// from a stale place (plan 2026-12-11-part-shapes-3-sizes Task 8).
{
  const t = transform(vec3(0, 0, 0), 90);
  const near = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-9;
  const from = vec3(100, 20, 300);
  const tied: Part[] = [
    { shape: "sphere", r: 4, at: vec3(110, 25, 310), piece: "crystal", tie: { piece: "arms", runs: "0", f: 0.4, from } },
    { shape: "box", w: 6, d: 6, h: 20, at: vec3(110, 25, 290), piece: "drops", tie: { piece: "arms", runs: "1", f: 0.7, from } },
    { shape: "sweep", path: [vec3(0, 0, 0), vec3(40, 0, -10)], r: [3, 3], section: "round", at: vec3(110, 25, 310), piece: "drops", tie: { piece: "arms", runs: "2", f: 0.5, from } },
  ];
  for (const p of tied) {
    const q = turnPart(p, t, 90);
    assert(near(q.at, applyTransform(t, p.at)) && !!q.tie?.from && near(q.tie.from, applyTransform(t, from)), `items turnPart, a tied ${p.shape}: its tie's from turns as its at does`);
    assert(q.tie!.piece === p.tie!.piece && q.tie!.runs === p.tie!.runs && q.tie!.f === p.tie!.f && p.tie!.from === from && from.x === 100, "…the rest of the tie kept, the one it was given untouched");
  }
  const fresh: Part = { shape: "sphere", r: 4, at: vec3(110, 25, 310), piece: "crystal", tie: { piece: "arms", runs: "0", f: 0.4 } };
  assert(turnPart(fresh, t, 90).tie === fresh.tie, "items turnPart, a tie the rod pass has not set: no from invented");
}
console.log("scene items ok");

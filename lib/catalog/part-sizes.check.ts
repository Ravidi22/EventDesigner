// npm run check:part-sizes — the self-check of ./part-sizes.ts (a part's own size, plan
// docs/superpowers/plans/2026-12-11-part-shapes-3-sizes.md Task 1), kept beside it so it never ships in
// the browser bundle (EVE-54).
import { SIZE_DIAMETER_MM, SIZE_HEIGHT_MM, SIZE_REACH_MM, SIZE_RISE_MM, cleanSizes, growthWords, patchSize, sizeAt, sizedByCandleSpec, sizeFieldsOf } from "./part-sizes";
import type { MapAppearance } from "./types";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const bad = (v: unknown) => v as never;
const A = { shape: "circle", content: "none" } as unknown as MapAppearance;

// ── cleanSizes: whole units, by the part's own kind ───────────────────────────────────────────────
assert(same(cleanSizes("candlestick", { body: { heightMm: 455, diameterMm: 33.4 } }), { body: { heightMm: 460, diameterMm: 33 } }), "a turned part: height to 10 mm, ⌀ to 1 mm");
assert(same(cleanSizes("chandelier", { arms: { reachMm: 301.6, riseMm: -84 } }), { arms: { reachMm: 302, riseMm: -80 } }), "a rod: reach to 1 mm, rise to 10 mm");
assert(same(cleanSizes("candlestick", { body: { heightMm: 455 } }), { body: { heightMm: 460 } }), "one field alone is kept");

// ── hostile input (review focus 4) ────────────────────────────────────────────────────────────────
for (const v of [NaN, "40", 0, -10, Infinity, null, undefined, {}, [40]]) {
  assert(cleanSizes("candlestick", { body: { heightMm: bad(v) } }) === undefined, `a height of ${typeof v === "object" ? JSON.stringify(v) : String(v)} is dropped`);
}
assert(cleanSizes("candlestick", { body: { diameterMm: -3 } }) === undefined && cleanSizes("candlestick", { body: { diameterMm: 0 } }) === undefined, "a ⌀ of 0 or less is dropped (clamping would invent a part)");
assert(cleanSizes("candlestick", { body: { reachMm: 300 } }) === undefined && cleanSizes("candlestick", { body: { riseMm: 300 } }) === undefined, "a rod field on a turned part is dropped");
assert(cleanSizes("candlestick", { arms: { heightMm: 300 } }) === undefined && cleanSizes("candlestick", { arms: { diameterMm: 30 } }) === undefined, "a turned field on a rod is dropped");
assert(cleanSizes("candlestick", { candles: { heightMm: 200 } }) === undefined && cleanSizes("candlestick", { candles: { diameterMm: 20 } }) === undefined, "ANY field on a candlestick's candles is dropped (CandleSpec's — S6)");
assert(sizedByCandleSpec("candlestick", "candles") && !sizedByCandleSpec("chandelier", "candles") && !sizedByCandleSpec("candlestick", "body") && !sizedByCandleSpec(undefined, "candles"), "sizedByCandleSpec: a candlestick's candles only");
assert(same(cleanSizes("chandelier", { candles: { heightMm: 200 } }), { candles: { heightMm: 200 } }), "a chandelier's candles are KEPT (no CandleSpec there)");
for (const key of ["frame", "crystal", "tiers", "tier:0", "wings", "__proto__"]) {
  assert(cleanSizes("chandelier", JSON.parse(`{"${key}":{"heightMm":300,"reachMm":300}}`)) === undefined, `an unknown key "${key}" is dropped`);
}
assert(cleanSizes("candlestick", { body: "x" }) === undefined && cleanSizes("candlestick", { body: 5 }) === undefined && cleanSizes("candlestick", { body: [1] }) === undefined && cleanSizes("candlestick", { body: null }) === undefined, "a value that is no object (or an array) is dropped");
assert(cleanSizes("candlestick", undefined) === undefined && cleanSizes("candlestick", null) === undefined && cleanSizes("candlestick", "x") === undefined && cleanSizes("candlestick", [1, 2]) === undefined && cleanSizes("candlestick", {}) === undefined && cleanSizes(undefined, { body: { heightMm: 300 } }) === undefined, "nothing, a string, an array, an empty map, no kind: no sizes");
assert(cleanSizes("candlestick", { body: { heightMm: "40", foo: 3 } }) === undefined, "a key left with no field is dropped; nothing left is undefined");
assert(same(cleanSizes("candlestick", { body: { heightMm: "40", diameterMm: 30 }, base: { heightMm: NaN } }), { body: { diameterMm: 30 } }), "a bad field goes, its good sibling stays, an empty key goes");

// ── clamped ───────────────────────────────────────────────────────────────────────────────────────
assert(cleanSizes("candlestick", { body: { heightMm: 1e9 } })?.body.heightMm === 5000, "a height of 10⁹ → 5000");
assert(cleanSizes("candlestick", { body: { heightMm: 3 } })?.body.heightMm === 10, "a height of 3 → 10");
assert(cleanSizes("candlestick", { body: { diameterMm: 1 } })?.body.diameterMm === 2, "a ⌀ of 1 → 2");
assert(cleanSizes("candlestick", { body: { diameterMm: 1e12 } })?.body.diameterMm === 5000, "a ⌀ of 10¹² → 5000");
assert(cleanSizes("chandelier", { arms: { riseMm: -1e9 } })?.arms.riseMm === -5000 && cleanSizes("chandelier", { arms: { riseMm: 1e9 } })?.arms.riseMm === 5000, "a rise of ±10⁹ → ±5000");
assert(cleanSizes("chandelier", { arms: { reachMm: 1 } })?.arms.reachMm === 10 && cleanSizes("chandelier", { arms: { reachMm: 1e9 } })?.arms.reachMm === 5000, "a reach is held to 10..5000");
assert(cleanSizes("chandelier", { arms: { riseMm: 0 } })?.arms.riseMm === 0, "a rise of 0 is a rise (level)");
assert(SIZE_HEIGHT_MM[0] === 10 && SIZE_HEIGHT_MM[1] === 5000 && SIZE_DIAMETER_MM[0] === 2 && SIZE_REACH_MM[0] === 10 && SIZE_RISE_MM[0] === -5000, "the bounds are the plan's");
const once = cleanSizes("candlestick", { body: { heightMm: 455.5, diameterMm: 33.4 }, base: { diameterMm: 90.5 } });
assert(same(cleanSizes("candlestick", once), once), "cleaning is idempotent");

// ── a lantern's cup takes its ⌀ only (ruling R24) ──────────────────────────────────────────────────
assert(same(sizeFieldsOf("candlestick", "cup", "lantern"), ["diameterMm"]), "a lantern's cup offers its ⌀ alone");
assert(same(sizeFieldsOf("candlestick", "cup", "ring"), ["heightMm", "diameterMm"]) && same(sizeFieldsOf("candlestick", "cup", undefined), ["heightMm", "diameterMm"]), "…any other style's cup its height and ⌀");
assert(same(sizeFieldsOf("candlestick", "arms", "ring"), ["reachMm", "riseMm"]) && same(sizeFieldsOf("candlestick", "candles", "ring"), []) && same(sizeFieldsOf("chandelier", "nope", undefined), []), "…an arm its reach and rise; a candlestick's candles (CandleSpec) and an unknown key nothing");
assert(same(cleanSizes("candlestick", { cup: { heightMm: 100, diameterMm: 40 }, body: { heightMm: 300 } }, "lantern"), { cup: { diameterMm: 40 }, body: { heightMm: 300 } }), "cleaned on a lantern, the cup's height goes, its ⌀ and the other parts stay");
assert(cleanSizes("candlestick", { cup: { heightMm: 100 } }, "lantern") === undefined, "…a lantern's cup typed by height alone leaves nothing");
assert(same(cleanSizes("candlestick", { cup: { heightMm: 100, diameterMm: 40 } }), { cup: { heightMm: 100, diameterMm: 40 } }), "…with no style said (or another), the cup keeps both");
// ── the crystal style's arms take no reach or rise (ruling R23) ────────────────────────────────────
assert(same(sizeFieldsOf("chandelier", "arms", "crystal"), []) && same(sizeFieldsOf("chandelier", "arms", "arms"), ["reachMm", "riseMm"]), "a crystal chandelier's arms offer no reach or rise; an arms chandelier's do");
assert(cleanSizes("chandelier", { arms: { reachMm: 600, riseMm: 80 } }, "crystal") === undefined && same(cleanSizes("chandelier", { arms: { reachMm: 600 }, column: { heightMm: 900 } }, "crystal"), { column: { heightMm: 900 } }), "…cleaned on the crystal style, the arms' size goes, the column's stays");

// ── sizeAt / patchSize ────────────────────────────────────────────────────────────────────────────
const row: MapAppearance = { ...A, sizes: { body: { heightMm: 400 } } };
assert(sizeAt(row, "body")?.heightMm === 400 && sizeAt(row, "base") === undefined && sizeAt(undefined, "body") === undefined && sizeAt(A, "body") === undefined, "sizeAt reads a part's size, or nothing");
const set = patchSize({ ...A, forms: { body: { preset: "pear" } } }, "body", { heightMm: 400 });
assert(same(set, { ...A, forms: { body: { preset: "pear" } }, sizes: { body: { heightMm: 400 } } }), "patchSize sets a part's size and leaves the rest");
assert(!("sizes" in patchSize(row, "body", null)) && same(patchSize(row, "body", null), A), "clearing the only size leaves no `sizes` key at all (byte-equal to a row never touched)");
assert(same(patchSize({ ...A, sizes: { body: { heightMm: 400 }, base: { diameterMm: 90 } } }, "body", null), { ...A, sizes: { base: { diameterMm: 90 } } }), "clearing one of two keeps the other");
const before: MapAppearance = { ...A, sizes: { body: { heightMm: 400 } } };
patchSize(before, "body", null);
assert(same(before, { ...A, sizes: { body: { heightMm: 400 } } }), "patchSize does not mutate its input");

// ── growthWords ───────────────────────────────────────────────────────────────────────────────────
assert(growthWords({ heightMm: 500, diameterMm: 400 }, { heightMm: 630, diameterMm: 400 }, true) === "הפריט גדל: גובה 63 ס״מ", "a round item that grew in height");
assert(growthWords({ widthMm: 400, depthMm: 400, heightMm: 500 }, { widthMm: 640, depthMm: 400, heightMm: 630 }, false) === "הפריט גדל: רוחב 64 · גובה 63 ס״מ", "a non-round item: the axes that grew, רוחב before גובה");
assert(growthWords({ heightMm: 500, diameterMm: 400 }, { heightMm: 630, diameterMm: 640 }, true) === "הפריט גדל: קוטר 64 · גובה 63 ס״מ", "a round item: קוטר then גובה");
assert(growthWords({ widthMm: 400, depthMm: 400, heightMm: 500 }, { widthMm: 640, depthMm: 520, heightMm: 500 }, false) === "הפריט גדל: רוחב 64 · עומק 52 ס״מ", "רוחב · עומק");
assert(growthWords({ widthMm: 400, depthMm: 300 }, { widthMm: 400, depthMm: 640 }, true) === "הפריט גדל: קוטר 64 ס״מ", "a round item with no diameter: the larger of width/depth");
assert(growthWords({ heightMm: 500, diameterMm: 400 }, { heightMm: 500, diameterMm: 400 }, true) === null && growthWords({ widthMm: 1, depthMm: 2, heightMm: 3 }, { widthMm: 1, depthMm: 2, heightMm: 3 }, false) === null, "equal dims: null");
assert(growthWords({ heightMm: 630 }, { heightMm: 500 }, true) === null, "an item that shrank: null (it never does)");

// ── shells (Plan 5, W12) ──────────────────────────────────────────────────────────────────────────
assert(same(sizeFieldsOf("lamp", "shade"), ["heightMm", "topDiameterMm", "bottomDiameterMm"]) && same(sizeFieldsOf("chandelier", "armShades"), ["heightMm", "topDiameterMm", "bottomDiameterMm"]) && same(sizeFieldsOf("candlestick", "shades"), ["heightMm", "topDiameterMm", "bottomDiameterMm"]), "a shade: its height and its ⌀ top and bottom");
assert(same(sizeFieldsOf("chandelier", "globes"), ["heightMm", "diameterMm"]), "a globe: its height and its widest ⌀");
assert(same(sizeFieldsOf("chair", "skirt"), ["heightMm"]), "a skirt: its length alone");
// A chair's legs are read from the seat down (plan 2026-12-16 part shapes 7, G8): their reach — the splay — alone;
// a rise would lift their feet off the floor, and their height is the seat's (G9).
assert(same(sizeFieldsOf("chair", "legs"), ["reachMm"]) && JSON.stringify(cleanSizes("chair", { legs: { reachMm: 60, riseMm: -40, heightMm: 300 } })) === JSON.stringify({ legs: { reachMm: 60 } }), "a chair's legs: their splay (reach) alone — a stored rise or height is dropped");
assert(JSON.stringify(cleanSizes("chair", { legs: { reachMm: 0 } })) === JSON.stringify({ legs: { reachMm: 0 } }) && JSON.stringify(cleanSizes("chair", { legs: { reachMm: 4.4 } })) === JSON.stringify({ legs: { reachMm: 4 } }) && cleanSizes("chair", { legs: { reachMm: -5 } }) === undefined && JSON.stringify(cleanSizes("candlestick", { arms: { reachMm: 0 } }) ?? null) === "null", "…a splay of 0 is kept (splayed legs set upright), whole mm, never below 0; an arm's reach of 0 is still no size");
assert(sizeFieldsOf("candlestick", "guards").length === 0 && !sizedByCandleSpec("candlestick", "guards"), "a wind guard: none here — the candle panel's guard ⌀ and height (not the candle's door)");
assert(same(cleanSizes("lamp", { shade: { heightMm: 296, topDiameterMm: 220.4, bottomDiameterMm: 400, diameterMm: 300 } }), { shade: { heightMm: 300, topDiameterMm: 220, bottomDiameterMm: 400 } }), "a shade keeps its three, rounded; a widest ⌀ is dropped");
assert(same(cleanSizes("chandelier", { globes: { heightMm: 200, diameterMm: 180, topDiameterMm: 40 } }), { globes: { heightMm: 200, diameterMm: 180 } }), "a globe drops a top ⌀");
assert(same(cleanSizes("chair", { skirt: { heightMm: 150, bottomDiameterMm: 500 } }), { skirt: { heightMm: 150 } }), "a skirt keeps its length alone");
assert(cleanSizes("candlestick", { guards: { heightMm: 200 } }) === undefined, "a guard's size is dropped");
assert(cleanSizes("lamp", { shade: { topDiameterMm: -4, bottomDiameterMm: NaN } }) === undefined && cleanSizes("lamp", { shade: { topDiameterMm: 1e9 } })?.shade.topDiameterMm === SIZE_DIAMETER_MM[1], "a hostile ⌀ is dropped or held");

// A vase (plan 2026-12-16 part shapes 7, G13): its body has no size of its own (the item's ⌀ × height is it), its
// foot its height and ⌀, its rim its height alone.
assert(same(sizeFieldsOf("vase", "body"), []) && same(sizeFieldsOf("vase", "foot"), ["heightMm", "diameterMm"]) && same(sizeFieldsOf("vase", "rim"), ["heightMm"]), "a vase: its body none, its foot height and ⌀, its rim its height");
assert(same(cleanSizes("vase", { body: { heightMm: 300, diameterMm: 200 }, foot: { heightMm: 154, diameterMm: 90.4 }, rim: { heightMm: 20, diameterMm: 100 } }), { foot: { heightMm: 150, diameterMm: 90 }, rim: { heightMm: 20 } }), "…a stored body size dropped, the foot's kept to whole cm and mm, the rim's ⌀ dropped");

console.log("part-sizes: all ok");

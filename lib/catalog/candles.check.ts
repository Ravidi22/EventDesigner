// npm run check:candles — the self-check of ./candles.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { MapAppearance } from "./types";
import { armLevels, candleLook, candlePatch, candleSpecOf } from "./candles";

// Self-check. Run: npm run check:candles
const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
assert(candleSpecOf(undefined) === undefined && candleSpecOf({ candles: {} } as unknown as MapAppearance) === undefined, "no spec = undefined");
assert(candleLook(undefined) === null, "no spec = no look: every recipe keeps its own candles, to the digit");
const taper = candleLook({ kind: "taper" })!;
assert(taper.kind === "taper" && taper.dMm === 22 && taper.hMm === 250 && taper.guard === "none", "a taper is ⌀2.2 × 25 cm with no guard");
const sleeved = candleLook({ kind: "taper" }, true)!;
assert(sleeved.guard === "cylinder" && sleeved.guardDMm === 90 && sleeved.guardHMm === 300, "…in the sleeves style its guard is a cylinder ⌀9 × 30");
// Only what says something of the CANDLE asks for a look (PR #8 review): the arms' layout, the
// holder's height, the shades and a set of holders leave the recipe's own candles alone.
for (const spec of [{}, { shades: true }, { holderOnly: true }, { holderSet: true }, { heights: "centre" as const }, { drops: "full" as const, armShape: "s" as const }])
  assert(candleLook(spec) === null && candleLook(spec, true) === null, `${JSON.stringify(spec)} says nothing of the candle: no look, the recipe's own candles`);
assert(candleLook({ kind: "pillar" })?.kind === "pillar", "a kind is the candle's: a look");
assert(candleLook({ guard: "tulip" })?.guard === "tulip" && candleLook({ guard: "tulip" })?.kind === "taper", "a guard is the candle's: a look, a taper in a tulip");
assert(candleLook({ heightMm: 300, shades: true })?.hMm === 300, "a size beside the shades: a look");
const h = candleLook({ kind: "hadorit", guard: "tulip" })!;
assert(h.dMm === 60 && h.hMm === 90 && h.guardDMm === 120 && h.guardHMm === 250, "a הידורית ⌀6 × 9 in a tulip ⌀12 × 25");
assert(candleLook({ kind: "pillar", diameterMm: 80 })!.dMm === 80 && candleLook({ kind: "pillar" })!.hMm === 150, "a typed size wins; the kind's height otherwise");
assert(candlePatch(undefined, { kind: "pillar", diameterMm: 70 })?.diameterMm === undefined, "a size equal to the kind's is not stored");
assert(candlePatch({ guard: "tulip", guardHeightMm: 300 }, { guard: "none" })?.guardHeightMm === undefined, "no guard drops its sizes");
assert(candlePatch({ heights: "typed", stepHeightsMm: [1, 2] }, { heights: "equal" }) === undefined, "back to equal heights stores nothing");
assert(candlePatch({ drops: "some" }, { drops: "none" }) === undefined && candlePatch({ armShape: "s" }, { armShape: "straight" }) === undefined, "the defaults are not stored");
assert(candlePatch({ drops: "some" }, { drops: "none" }, "ring") === undefined && candlePatch(undefined, { drops: "none" }, "tiered")?.drops === "none", "a tiered piece hangs drops unasked: its \"none\" is stored, a ring's is not (PR #62 review)");
assert(candlePatch(undefined, { shades: true })?.shades === true && candlePatch({ shades: true }, { shades: false }) === undefined, "shades on the candles are kept; off stores nothing");
assert(candlePatch(undefined, { holderSet: true })?.holderSet === true && candlePatch({ holderSet: true }, { holderSet: null }) === undefined && candlePatch({ holderSet: true }, { holderSet: false }) === undefined, "a set of holders is kept; off stores nothing");
const step = armLevels(5, "stepped", 100, 400);
assert(step[0] === 100 && step[4] === 500 && step[2] === 300, "stepped: from the low one to the high one, evenly");
assert(armLevels(5, "centre", 100, 400)[2] === 500 && armLevels(5, "centre", 100, 400)[0] === 100, "centre highest");
assert(armLevels(5, "ends", 100, 400)[0] === 500 && armLevels(5, "ends", 100, 400)[2] === 100, "ends highest");
assert(armLevels(3, "typed", 100, 400, [200, 0, 600]).join() === "200,100,600", "typed: each its own, a blank one at the default");
assert(armLevels(4, undefined, 100, 400).every((z) => z === 100), "equal: all at the default");
console.log("candles self-check passed");

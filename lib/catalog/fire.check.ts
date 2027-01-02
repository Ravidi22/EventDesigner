// npm run check:fire — the self-check of ./fire.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { CUP, TROUGH_BOARD_MM, fireLayout, firePatch } from "./fire";
import { drawStyleOf } from "./symbols";
import type { Product } from "./types";

// Self-check. Run: npm run check:fire
const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
// The gas burner: what a trough was before the candles (2027-01-02), asked for by name.
const BURNER = { flame: "burner" } as const;
const def = fireLayout(1200, 250, false, BURNER);
assert(def.bodyH === 120 && def.colour === "#F2F0EA" && !def.guard && def.frameMm === 0, "no spec: a 12 cm body, white stones inside, no guard, no frame");
assert(def.stones.length > 50 && def.stones.every((s) => Math.abs(s.x) <= 600 && Math.abs(s.y) <= 125), "…the stones all inside the trough");
assert(def.stones.every((s) => !(Math.abs(s.x) < def.slot.halfL && Math.abs(s.y) < def.slot.halfD)), "…and none on the burner");
const framed = fireLayout(1200, 250, false, { ...BURNER, stones: "frame" });
assert(framed.frameMm === 75 && framed.stones.length > 50 && framed.stones.every((s) => Math.abs(s.x) > 600 || Math.abs(s.y) > 125), "a frame: the stones round the trough on the table, none in it");
assert(fireLayout(1200, 250, false, { ...BURNER, stones: "both" }).stones.length > def.stones.length + framed.stones.length * 0.8, "both: in it and round it");
assert(fireLayout(1200, 250, false, { ...BURNER, stones: "none" }).stones.length === 0, "none: no stones");
assert(JSON.stringify(fireLayout(1200, 250, false, BURNER).stones) === JSON.stringify(def.stones), "the same trough lays the same stones");
const round = fireLayout(600, 600, true, undefined);
assert(round.stones.length > 20 && round.stones.every((s) => Math.hypot(s.x, s.y) <= 300 && Math.hypot(s.x, s.y) > round.slot.halfL), "a round trough: a ring of stones round the burner");
assert(firePatch(BURNER, { stones: "inside", stoneColour: "#F2F0EA" })?.stones === undefined && firePatch(undefined, { guard: true })?.guard === true, "defaults are not stored");

// The candle trough, the default of a long one: a box of mixed stones, a close row of glasses down it.
const lit = fireLayout(3000, 300, false, undefined);
assert(lit.flame === "candles" && lit.bodyH === 90 && !lit.guard, "a long trough burns candles in a 9 cm box");
assert(lit.cups.length > 30 && lit.cups.every((c, i) => Math.abs(c.x) + lit.cupR < 1500 - TROUGH_BOARD_MM && (!i || c.x - lit.cups[i - 1].x > 2 * lit.cupR)), "…its glasses in one close row, in the box, none touching the next");
assert(lit.cups.every((c) => c.z + CUP.h > lit.bodyH + 20 && c.z < lit.bodyH), "…sunk in the stones, their rims over the box's");
const inBox = (s: { x: number; y: number }) => Math.abs(s.x) < 1500 && Math.abs(s.y) < 150;
assert(lit.stones.length > 300 && lit.stones.length < 1000 && lit.stones.every(inBox), `…heaped with stones, all in the box (${lit.stones.length})`);
assert(lit.stones.every((s) => lit.cups.every((c) => Math.hypot(c.x - s.x, s.y) > lit.cupR * 0.95)), "…none of them in a glass");
assert(new Set(lit.stones.map((s) => s.colour)).size === 4 && new Set(lit.stones.map((s) => s.form)).size === 6, "…of four colours and six shapes");
assert(fireLayout(3000, 300, false, { stoneColour: "#333333" }).stones.every((s) => s.colour === "#333333"), "one colour asked for is every stone's");
assert(fireLayout(3000, 300, false, { stones: "none" }).stones.length === 0 && fireLayout(3000, 300, false, { stones: "frame" }).stones.every((s) => !inBox(s)), "no stones; or only round it on the table");
assert(fireLayout(600, 600, true, { flame: "candles" }).flame === "burner", "a round one is a burner's bowl");
for (const [L, D] of [[300, 60], [200, 200], [90, 40]]) assert(fireLayout(L, D, false, undefined).cups.length > 0, `a small one (${L}×${D}) still has a candle`);
assert(firePatch(undefined, { flame: "candles", bodyHeightMm: 90, stoneSizeMm: 50 }) === undefined && firePatch(undefined, { flame: "burner" })?.flame === "burner", "the candles' own defaults are not stored");

// A row CALLED one is one until a style is picked.
const row = (name: string, symbolStyle?: string, category = "candlesticks") => ({ name, category, ...(symbolStyle ? { appearance: { symbolStyle } } : {}) }) as unknown as Product;
assert(drawStyleOf(row("תעלת אש")) === "fire" && drawStyleOf(row("תעלות אש לבנות")) === "fire" && drawStyleOf(row("תעלת אש", "row")) === "row", "by its name, until another style is picked");
assert(drawStyleOf(row("פמוט")) === undefined && drawStyleOf(row("תעלת אש", undefined, "vases")) === undefined, "…and nothing else is");
console.log("fire self-check passed");

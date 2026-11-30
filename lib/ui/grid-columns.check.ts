// npm run check:grid-columns — the self-check of ./grid-columns.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { chunkRows, gridColumns, gridDraw } from "./grid-columns";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

// The catalog's template: minmax(190px, 1fr), gap 16.
assert(gridColumns(1100, 190, 16) === 5, "1100px holds five 190px columns");
assert(gridColumns(189, 190, 16) === 1, "narrower than one cell is still one column");
assert(gridColumns(0, 190, 16) === 1, "an unmeasured list is one column, never zero");
assert(gridColumns(412, 190, 16) === 2, "two cells and the gap between them fit exactly");

assert(JSON.stringify(chunkRows([1, 2, 3, 4, 5], 2)) === JSON.stringify([[1, 2], [3, 4], [5]]), "the last row takes what is left");
assert(chunkRows([], 3).length === 0, "nothing to lay out is no rows");
let threw = false;
try {
  chunkRows([1, 2], 0);
} catch {
  threw = true;
}
assert(threw, "zero columns is a bug, not a layout");

// How a virtual grid draws (PR #7 review: outside the shell it drew its first 24 items and never more).
assert(gridDraw(0, "ready") === "first-paint", "unmeasured, it draws the first items as the plain grid");
assert(gridDraw(0, "pending") === "first-paint", "so it does while the shell is still mounting");
assert(gridDraw(1100, "pending") === "first-paint", "measured, but no scroller yet: still the first items");
assert(gridDraw(1100, "ready") === "virtual", "measured, with the shell's scroller: only the rows on screen");
assert(gridDraw(0, "absent") === "all", "no shell above it at all: every item, never a silent 24");
assert(gridDraw(1100, "absent") === "all", "measured or not");

console.log("check:grid-columns ok");

// npm run check:section-items — the self-check of ./section-items.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { flattenSections } from "./section-items";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

const flat = flattenSections([
  { id: "a", label: "א", count: 2, items: ["x", "y"] },
  { id: "b", label: "ב", items: [] },
]);
assert(flat.length === 3, "a heading and its two rows; the empty section emits nothing");
assert(flat[0].kind === "heading" && flat[0].id === "a" && flat[0].count === 2, "the heading comes first, with its count");
assert(flat[1].kind === "row" && flat[1].item === "x" && flat[1].sectionId === "a", "then its rows, in order");

// The same product may stand in two sections (pinned and its department) — keys stay unique.
const twice = flattenSections([
  { id: "pinned", label: "מובנים", items: ["p1"] },
  { id: "dept", label: "מחלקה", items: ["p1"] },
]);
const keys = twice.filter((i) => i.kind === "row").map((i) => (i.kind === "row" ? i.key : ""));
assert(new Set(keys).size === keys.length, "row keys are unique across sections holding the same item");

// A headless section emits its rows only — no zero-height heading for the list to measure.
const headless = flattenSections([{ id: "only", label: "", headless: true, items: ["r1", "r2"] }]);
assert(headless.length === 2 && headless.every((i) => i.kind === "row"), "a headless section emits only its rows");

console.log("check:section-items ok");

// npm run check:kant — the self-check of ./kant.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { kantBorderStrips, kantDropOf, kantRunMm, kantSegments, kantStrips, kantTableOf, sameKantSides, sideCount, toggleKantSide } from "./kant";

// Self-check. Run: npm run check:kant
const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const rect = { widthMm: 2400, depthMm: 1200 };
assert(sideCount(rect) === 4 && sideCount({ diameterMm: 1800 }) === 1, "a box table has four sides, a round one one");
assert(Math.round(kantRunMm(rect)) === 7200, "absent = every side: 7.2 m round a 2.4 × 1.2 table");
assert(Math.round(kantRunMm(rect, [0])) === 2400, "a head table's front only: its 2.4 m");
assert(Math.abs(kantRunMm({ diameterMm: 1800 }) - Math.PI * 1800) < 30, "round a ⌀180 table: its circumference");
assert(kantRunMm({ diameterMm: 1800 }, []) === 0, "a round table with its one side unticked: none");
const strips = kantStrips(rect, [0], 50, 90);
assert(strips.length === 1 && strips[0].every((p) => p.y <= -600 - 50 + 1e-6), "the band stands OUTSIDE the side it runs on");
assert(kantDropOf(undefined) === 150 && kantDropOf({ kant: { dropMm: 200 } }) === 200, "a 15 cm drop unless the row says");
// Sides picked on the plan: from "all", off one lists the rest; the last stays; all on again is absent.
assert(JSON.stringify(toggleKantSide(rect, undefined, 2)) === "[0,1,3]", "toggle from all: turning side 2 off lists the rest");
assert(JSON.stringify(toggleKantSide(rect, [1], 1)) === "[1]", "last side stays: it cannot be turned off");
assert(toggleKantSide(rect, [0, 1, 3], 2) === undefined, "all again is absent");
assert(JSON.stringify(toggleKantSide(rect, [0], 3)) === "[0,3]", "turning a side on keeps the list sorted");
assert(toggleKantSide({ diameterMm: 1800 }, undefined, 0) === undefined, "a round table has one side: nothing to toggle");

// The contour band: the outermost border width of the plan strip, along the chosen sides only.
const dist = (p: { x: number; y: number }) => -600 - p.y; // outward from the top side (y = -600)
const bs = kantBorderStrips(rect, [0], 90, { widthMm: 30, colour: "#c9a24a" });
assert(bs.length === 1 && bs[0].every((p) => dist(p) >= 60 - 1e-6 && dist(p) <= 90 + 1e-6), "border strip sits outside: the outer 30 of the 90 band");
const wide = kantBorderStrips(rect, [0, 2], 90, { widthMm: 500, colour: "#000" });
assert(wide.length === 2 && wide.every((s) => s.every((p) => Math.abs(p.y) >= 600 - 1e-6 && Math.abs(p.y) <= 690 + 1e-6)), "a contour wider than the band is the whole band, never inside the table");

// The side indices name the same side after the table is resized (read through kantTableOf).
const big = kantTableOf({ kind: "rect", widthMm: 2400, depthMm: 1200 });
const small = kantTableOf({ kind: "rect", widthMm: 1800, depthMm: 900 });
for (let i = 0; i < 4; i++) {
  const [a1, b1] = kantSegments(big, [i])[0];
  const [a2, b2] = kantSegments(small, [i])[0];
  assert(Math.sign(a1.x + b1.x) === Math.sign(a2.x + b2.x) && Math.sign(a1.y + b1.y) === Math.sign(a2.y + b2.y), "indices follow a resized table (side " + i + ")");
}
assert(sameKantSides(undefined, undefined) && sameKantSides([0, 1], [0, 1]) && !sameKantSides(undefined, [0]) && !sameKantSides([0], [1]), "side lists compare by value, absent only equals absent");
console.log("kant self-check passed");

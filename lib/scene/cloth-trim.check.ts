// npm run check:cloth-trim
import assert from "node:assert/strict";
import { fringeMaterial, fringeTrim, gatheredTop } from "./cloth-trim";
import type { Part } from "./types";

const round = (r: number, n = 60) => Array.from({ length: n }, (_, i) => ({ x: r * Math.cos((i / n) * 2 * Math.PI), y: r * Math.sin((i / n) * 2 * Math.PI) }));
const points = (parts: Part[]) => parts.flatMap((p) => (p.shape === "sheet" ? p.rows.flat().map((q) => ({ ...q, z: q.z + p.at.z })) : []));

// A round top: an even number of wedges in two tones, over the whole of it, under a plate's foot.
const g = gatheredTop(round(900), 750)!;
assert.equal(g.first.length, g.second.length, "as many wedges of one tone as of the other");
const all = points([...g.first, ...g.second]);
assert(all.every((p) => p.z > 750 && p.z <= 753), "the folds stand over the table's height and under a plate's foot");
assert(all.every((p) => Math.hypot(p.x, p.y) <= 901), "nothing of it past the edge");
assert(Math.min(...all.map((p) => Math.hypot(p.x, p.y))) < 1, "no hole in the middle");
assert.deepEqual(gatheredTop(round(900), 750), g, "the same table gathers the same way");
for (const p of [...g.first, ...g.second]) assert(p.shape === "sheet" && p.shade?.left.length === p.rows.length && p.shade.left[0].length === p.rows[0].length, "every point has its shade");

// A long table is gathered to a line, and what answers a wedge across it is its own tone.
const rim = [{ x: -1200, y: -500 }, { x: 1200, y: -500 }, { x: 1200, y: 500 }, { x: -1200, y: 500 }];
const long = gatheredTop(rim, 750)!;
const toneAt = (x: number, y: number) => {
  const near = (ps: Part[]) => Math.min(...points(ps).map((p) => Math.hypot(p.x - x, p.y - y)));
  return near(long.first) < near(long.second);
};
for (const x of [-400, -200, 0, 200, 400]) assert.equal(toneAt(x, -400), toneAt(x, 400), `one tone across the table at ${x}`);
// A curved bank has no middle its edge can see: it stays flat.
assert.equal(gatheredTop([{ x: 0, y: 0 }, { x: 900, y: 300 }, { x: 1800, y: 0 }, { x: 1800, y: 900 }, { x: 900, y: 1200 }, { x: 0, y: 900 }], 750), undefined, "a curved bank stays flat");

// The fringe hangs from its cord to its length, no longer.
const t = fringeTrim((o) => round(905 + o), 752, 100);
assert(t.strands.length === 2 && t.strands.every((p) => p.shape === "ribbon" && Math.abs(p.at.z - 652) < 1e-9 && p.at.z + p.h < 752), "two layers of strands, from the cord to 10 cm");
assert(t.cord.every((p) => p.shape === "tube" && p.at.z + p.r === 752), "the cord is the top of it");
assert.deepEqual(fringeMaterial("#b8935a", 99.6).pattern, { kind: "fringe", lengthMm: 100, cords: true });

console.log("cloth-trim: ok");

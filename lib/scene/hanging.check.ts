// Self-check of lib/scene/hanging.ts. Run: npm run check:scene-hanging
import { GATHERS, domedCloth, foldTurn, foldsOf, hangingCloth, shadeOf, slungCloth, walk, type HangStyle } from "./hanging";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const near = (a: number, b: number, e = 1e-6) => Math.abs(a - b) <= e;

const folds = foldsOf(6000, GATHERS.waves, 3);
const last = folds[folds.length - 1];
assert(folds[0].at === 0 && near(last.at + last.wide, 1), "the folds fill the cloth exactly");
assert(Math.max(...folds.map((f) => f.wide)) > 2.5 * Math.min(...folds.map((f) => f.wide)), "…and no two need be alike: a broad one is over twice a tight one");
assert(JSON.stringify(foldsOf(6000, GATHERS.waves, 3)) === JSON.stringify(folds), "the same cloth hangs the same way every time");
assert(near(foldTurn(0, 1).turn, 0) && near(foldTurn(1, 1).turn, 0, 1e-6), "a fold starts and ends on its line, so neighbours meet");

const wall = [{ x: 0, y: 0 }, { x: 5000, y: 0 }];
for (const style of Object.keys(GATHERS) as HangStyle[]) {
  const c = hangingCloth(wall, 3000, { style });
  const pts = c.rows.flat();
  assert(pts.every((p) => Number.isFinite(p.x + p.y + p.z)) && c.rows[0].every((p) => near(p.z, 3000)) && c.rows[c.rows.length - 1].every((p) => near(p.z, 0)), `${style}: from its rod to the floor`);
  assert(c.rows.every((r) => near(r[0].x, 0) && near(r[r.length - 1].x, 5000)) && pts.every((p) => p.x >= -1e-6 && p.x <= 5000 + 1e-6), `${style}: no wider than its path`);
  assert([...c.left.flat(), ...c.right.flat()].every((v) => v > 0.1 && v <= 1.05), `${style}: never black, never brighter than its colour`);
}
// Before a wall 60 mm behind its line, no fold goes through it — the light slits the old cloth showed.
for (const side of [1, -1] as const) {
  const c = hangingCloth(wall, 3000, { style: "waves", side });
  const off = c.rows.flat().map((p) => p.y * side);
  assert(Math.min(...off) > -40 && Math.max(...off) > 40, `on side ${side} it stands clear of its wall (${Math.min(...off).toFixed(0)})`);
}
const mid = hangingCloth(wall, 3000, { style: "waves" });
const row = mid.rows[4];
const front = row.reduce((a, p, i) => (p.y > row[a].y ? i : a), 0);
assert(mid.left[4][front] > mid.right[4][front], "a crest on the left is light from the left and dark from the right");
assert(hangingCloth([{ x: 0, y: 0 }, { x: 60000, y: 0 }], 3000).rows[0].length < 60000 / GATHERS.waves.pitchMm * 9, "a very long cloth has fewer points a fold");
assert(near(walk(wall).at(1000).n.y, 1), "the way out of a path is to its left");

const bowl = [0, 1, 2].map((j) => [0, 1, 2].map((i) => ({ x: i * 100, y: j * 100, z: i === 1 && j === 1 ? 0 : 50 })));
const s = shadeOf(bowl, 40, { reach: 1 });
assert(Math.min(s.left[1][1], s.right[1][1]) < 0.6 && Math.max(s.left[1][1], s.right[1][1]) === 1, "a hollow is dark from the side it opens to, and light from the other");

const sl = slungCloth({ a: [{ x: 0, y: 0 }, { x: 3000, y: 0 }], b: [{ x: 0, y: 3000 }, { x: 3000, y: 3000 }], z: 2600, sagMm: 200, waves: 2, hemMm: 200 });
const z = sl.rows.flat().map((p) => p.z);
assert(Math.max(...z) < 2640 && near(Math.min(...z), 2400, 30), "a slung roof sags to its depth and falls by its hem");
const dome = domedCloth([{ x: 1000, y: 0 }, { x: 0, y: 1000 }, { x: -1000, y: 0 }, { x: 0, y: -1000 }], 2600, 150, 0);
assert(near(dome.rows[dome.rows.length - 1][0].z, 2450, 30), "a roof on any outline sags to its middle");
console.log("scene-hanging: all checks passed");

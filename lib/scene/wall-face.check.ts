// npm run check:wall-face — the self-check of ./wall-face.ts (EVE-168): a stretch of wall round its
// openings is ONE face per piece, each opening's corners corners of it, the wall over a door the same
// face as the wall beside it.
import type { Point } from "@/lib/studio/hall";
import { wallFaceLoops, type FaceCut } from "./wall-face";

let failed = 0;
const assert = (ok: boolean, msg: string) => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${msg}`);
};

const area = (ring: Point[]) => {
  let a = 0;
  for (let k = 0; k < ring.length; k++) {
    const p = ring[k];
    const q = ring[(k + 1) % ring.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
};
const corners = (ring: Point[]) => ring.map((p) => `${p.x},${p.y}`).sort().join(" ");

/** What every face must hold, whatever its cuts: closed rings of corners only, square, each corner
 *  once, the outside counter-clockwise and a hole clockwise; the wall's area exactly what the cuts
 *  leave (so no two pieces overlap and none is missing); and no corner part way along another side
 *  (the wall over a door meets the wall beside it AT a corner: no T-junction). */
function holds(what: string, len: number, h: number, cuts: FaceCut[], quiet = false) {
  const { outer, holes } = wallFaceLoops(len, h, cuts);
  const rings = [...outer, ...holes];
  const square = rings.every((r) => r.every((p, k) => {
    const q = r[(k + 1) % r.length];
    return (p.x === q.x) !== (p.y === q.y);
  }));
  const turns = rings.every((r) => r.every((p, k) => {
    const o = r[(k + r.length - 1) % r.length];
    const q = r[(k + 1) % r.length];
    return (o.x === p.x) !== (p.x === q.x); // a corner: the side before and after run different ways
  }));
  const once = rings.every((r) => new Set(r.map((p) => `${p.x},${p.y}`)).size === r.length);
  const wound = outer.every((r) => area(r) > 0) && holes.every((r) => area(r) < 0);
  // The wall's area, sampled on a grid of cell middles against the cuts themselves (a cut under a
  // millimetre either way cuts nothing).
  const xs = [...new Set([0, len, ...cuts.flatMap((c) => [c.s, c.e])].map((v) => Math.max(0, Math.min(len, v))))].sort((a, b) => a - b);
  const ys = [...new Set([0, h, ...cuts.flatMap((c) => [c.lo, c.hi])].map((v) => Math.max(0, Math.min(h, v))))].sort((a, b) => a - b);
  let wall = 0;
  for (let i = 0; i + 1 < xs.length; i++)
    for (let j = 0; j + 1 < ys.length; j++) {
      const x = (xs[i] + xs[i + 1]) / 2;
      const y = (ys[j] + ys[j + 1]) / 2;
      if (!cuts.some((c) => c.e - c.s >= 1 && c.hi - c.lo >= 1 && x > c.s && x < c.e && y > c.lo && y < c.hi)) wall += (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j]);
    }
  const drawn = rings.reduce((t, r) => t + area(r), 0);
  // No corner of any ring lies part way along a side of another (or of its own): that is a T-junction,
  // the crack a lintel box butted against a full-height jamb drew (EVE-168).
  const tees: string[] = [];
  for (const r of rings)
    for (let k = 0; k < r.length; k++) {
      const p = r[k];
      const q = r[(k + 1) % r.length];
      for (const v of rings.flat()) {
        const along = p.x === q.x ? v.x === p.x && v.y > Math.min(p.y, q.y) && v.y < Math.max(p.y, q.y) : v.y === p.y && v.x > Math.min(p.x, q.x) && v.x < Math.max(p.x, q.x);
        if (along) tees.push(`${v.x},${v.y}`);
      }
    }
  const good = square && turns && once && wound && Math.abs(drawn - wall) < 1e-6 && tees.length === 0;
  if (!quiet || !good) assert(good, `${what}: square rings of corners, the wall's area ${wall} drawn ${drawn}, no corner part way along a side${tees.length ? ` (got ${tees.join(" ")})` : ""}`);
  return { outer, holes, good };
}

// A plain stretch: its rectangle.
{
  const { outer, holes } = holds("a stretch with no opening", 6000, 3200, []);
  assert(outer.length === 1 && holes.length === 0 && corners(outer[0]) === "0,0 0,3200 6000,0 6000,3200", "a stretch with no opening is its rectangle");
}
// A door: ONE face round it, the opening's top corners corners of the same ring as the wall beside it.
{
  const { outer, holes } = holds("a door", 6000, 3200, [{ s: 2500, e: 3500, lo: 0, hi: 2100 }]);
  assert(outer.length === 1 && holes.length === 0 && corners(outer[0]) === "0,0 0,3200 2500,0 2500,2100 3500,0 3500,2100 6000,0 6000,3200", `a door: one ring round it, the wall over it the same face as beside it (got ${outer.map(corners).join(" | ")})`);
}
// A window: the stretch's rectangle and the window a hole in it.
{
  const { outer, holes } = holds("a window", 6000, 3200, [{ s: 1000, e: 3000, lo: 900, hi: 2200 }]);
  assert(outer.length === 1 && holes.length === 1 && corners(holes[0]) === "1000,2200 1000,900 3000,2200 3000,900", "a window: a hole from its sill to its head");
}
// Openings that reach an end or the top, or the whole height.
{
  const { outer } = holds("a door in a wall lower than it", 6000, 1000, [{ s: 2500, e: 3500, lo: 0, hi: 1000 }]);
  assert(outer.length === 2 && outer.every((r) => r.length === 4), "a door in a wall no taller than itself leaves two pieces, nothing over it");
  const top = holds("a window to the top", 6000, 3200, [{ s: 1000, e: 3000, lo: 900, hi: 3200 }]);
  assert(top.outer.length === 1 && top.holes.length === 0 && top.outer[0].length === 8, "a window to the wall's top is a notch from the top");
  const end = holds("a door at the stretch's end", 6000, 3200, [{ s: 5000, e: 6000, lo: 0, hi: 2100 }]);
  assert(end.outer.length === 1 && end.outer[0].length === 6, "a door at the end of a stretch is a notch in its corner");
}
// Two doors and a window, a double door, an overlap, two openings side by side, two touching at a corner.
holds("two doors and a window", 12000, 3200, [
  { s: 2500, e: 3500, lo: 0, hi: 2100 },
  { s: 7100, e: 8900, lo: 0, hi: 2100 },
  { s: 10000, e: 11000, lo: 900, hi: 2200 },
]);
{
  const { holes } = holds("two windows overlapping", 6000, 3200, [
    { s: 1000, e: 2500, lo: 900, hi: 2200 },
    { s: 2000, e: 3500, lo: 1200, hi: 2600 },
  ]);
  assert(holes.length === 1 && holes[0].length === 8, "two windows overlapping are one hole, their union");
}
{
  const { outer, holes } = holds("a door with a window beside it, touching", 6000, 3200, [
    { s: 2000, e: 3000, lo: 0, hi: 2100 },
    { s: 3000, e: 4000, lo: 900, hi: 2100 },
  ]);
  assert(outer.length === 1 && holes.length === 0, "a window touching a door opens into it: one ring");
}
{
  // Two windows meeting only at a corner: the wall between them is two pieces of the hole's edge,
  // and the ring never crosses itself there.
  const { holes } = holds("two windows touching at a corner", 6000, 3200, [
    { s: 1000, e: 2000, lo: 900, hi: 1500 },
    { s: 2000, e: 3000, lo: 1500, hi: 2200 },
  ]);
  assert(holes.length === 2 && holes.every((r) => r.length === 4), "two windows touching at a corner are two holes, each square");
}
// Slivers: an opening narrower than a millimetre is none; a wall thinner than a millimetre is none.
{
  const thin = holds("a sliver of an opening", 6000, 3200, [{ s: 3000, e: 3000.5, lo: 0, hi: 2100 }]);
  assert(thin.outer.length === 1 && thin.outer[0].length === 4, "an opening under a millimetre wide cuts nothing");
  const edge = wallFaceLoops(6000, 3200, [{ s: 0.4, e: 1000, lo: 0, hi: 2100 }]);
  assert(edge.outer.length === 1 && edge.outer[0].length === 6 && edge.outer[0].every((p) => p.x === 0 || p.x >= 1000), "a door 0.4 mm from the end leaves no sliver of wall: it reaches the end");
  assert(wallFaceLoops(6000, 3200, [{ s: 0, e: 6000, lo: 0, hi: 3200 }]).outer.length === 0, "an opening the whole stretch leaves nothing");
}

// Any openings at all, on a 100 mm grid so they touch, overlap and meet at corners: the same holds.
{
  let seed = 168;
  const rand = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor((seed / 2147483648) * n);
  };
  let good = 0;
  const runs = 400;
  for (let r = 0; r < runs; r++) {
    const len = 1000 + rand(60) * 100;
    const h = 1000 + rand(30) * 100;
    const cuts: FaceCut[] = Array.from({ length: 1 + rand(5) }, () => {
      const s = rand(len / 100) * 100;
      const lo = rand(3) === 0 ? 0 : rand(h / 100) * 100;
      return { s, e: s + 100 + rand(20) * 100, lo, hi: lo + 100 + rand(25) * 100 };
    });
    if (holds(`random stretch ${r}`, len, h, cuts, true).good) good++;
  }
  assert(good === runs, `${runs} stretches with openings anywhere — touching, overlapping, corner to corner, past the ends: every one holds (${good})`);
}

if (failed) {
  console.error(`${failed} check(s) failed`);
  process.exit(1);
}
console.log("check:wall-face — ok");

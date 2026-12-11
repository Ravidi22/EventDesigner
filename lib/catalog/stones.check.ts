// npm run check:stones — the self-check of ./stones.ts (stones, strands and a studio's own stones, plan
// docs/superpowers/plans/2026-12-11-part-shapes-4-cut.md Task 1), kept beside it so it never ships in the
// browser bundle (EVE-54).
import {
  CUSTOM_STONES_MAX,
  CUT_MAX_POINTS,
  STONE_COUNT,
  STONE_LABEL,
  STONE_SHAPES,
  STONE_SHAPE_KEYS,
  STONE_SIZE_MM,
  STONE_THICK_MM,
  STRAND_GAP_MM,
  STRAND_RUNS_MAX,
  STONE_ASPECT_MAX,
  STONE_FRAME,
  STONE_MIN_HEIGHT_MM,
  cleanCustomStones,
  cleanOutline,
  cleanStrand,
  insideOutline,
  sampledOutline,
  stoneOutline,
  stoneProblemWords,
  strandWords,
  type CustomStone,
  type Strand,
} from "./stones";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const xy = (x: number, y: number) => ({ x, y });

// ── the bounds and the shapes table ───────────────────────────────────────────────────────────────
assert(same(STONE_SIZE_MM, [4, 150]) && same(STONE_COUNT, [1, 40]) && STRAND_RUNS_MAX === 8 && same(STRAND_GAP_MM, [0, 30]), "a stone's size 4–150 mm, 1–40 in a run, at most 8 runs, a gap 0–30 mm");
assert(same(STONE_THICK_MM, [2, 60]) && CUT_MAX_POINTS === 24 && CUSTOM_STONES_MAX === 24, "a custom stone 2–60 mm thick, its outline at most 24 points, at most 24 of them on a row");
assert(STONE_SHAPE_KEYS.join() === "octagon,pear,drop,prism,ball,bead,square,star,k9,custom", "ten shapes, in the picker's order");
assert(STONE_SHAPE_KEYS.map((s) => STONE_LABEL[s]).join(" ") === "מתומן אגס טיפה מנסרה כדור חרוז ריבוע כוכב K9 משלכם", "…each with B4's word");
const TABLE: [string, number | null, number | null, string, string | undefined][] = [
  ["octagon", 1, 0.5, "panel", "cut"],
  ["pear", 0.62, 0.38, "panel", "cut"],
  ["drop", 0.5, 0.35, "panel", "cut"],
  ["prism", 0.22, 0.22, "cylinder", undefined],
  ["ball", 1, 1, "sphere", undefined],
  ["bead", 1, 1, "sphere", undefined],
  ["square", 1, 0.45, "panel", "cut"],
  ["star", 1, 0.4, "panel", "cut"],
  ["k9", 0.85, 0.85, "blob", undefined],
  ["custom", null, null, "panel", undefined],
];
for (const [shape, w, d, build, facet] of TABLE) {
  const def = STONE_SHAPES[shape as keyof typeof STONE_SHAPES];
  assert(def.width === w && def.depth === d && def.build === build && def.facet === facet, `${shape}: width ${w ?? "its outline's"} · depth ${d ?? "its thickness"} of its size, built as a ${build}${facet ? `, facets ${facet}` : ""}`);
}
assert(STONE_SHAPES.prism.segments === 6 && STONE_SHAPES.ball.segments === 8 && STONE_SHAPES.bead.segments === 6 && STONE_SHAPES.star.points === 5 && STONE_SHAPES.star.innerRadius === 0.45, "a prism of 6 sides, a ball of 8 segments, a bead of 6, a star of 5 points with an inner radius 0.45");
assert(same(STONE_SHAPES.k9.blob, { detail: 1, rough: 0.3, squash: 1.2 }), "K9: a blob of detail 1, rough 0.3, squash 1.2 (seeded)");

// ── cleanStrand: a good strand to the digit ───────────────────────────────────────────────────────
const leaf: CustomStone = { id: "leaf", name: "עלה 30", outline: [xy(0, 0), xy(9, -15), xy(0, -30), xy(-9, -15)], thicknessMm: 8, facet: "polished", hang: "top" };
const CUSTOM: CustomStone[] = [leaf];
const good: Strand = {
  run: [
    { stone: { shape: "octagon", sizeMm: 14 }, count: 6 },
    { stone: { shape: "custom", sizeMm: 30, customId: "leaf" }, count: 1 },
  ],
  end: { shape: "pear", sizeMm: 38 },
  gapMm: 3,
  colours: { kind: "alternate", colours: ["#ffffff", "#d9a441"] },
};
assert(same(cleanStrand(good, CUSTOM), good), "B4's strand — six octagons 14 mm, a leaf of their own, a 38 mm pear at the end, clear and amber by turns — is kept to the digit");
const oct = (sizeMm: number, count = 1) => ({ stone: { shape: "octagon", sizeMm }, count });
const strand = (x: unknown) => cleanStrand(x, CUSTOM);
assert(same(strand({ run: [oct(14)], colours: { kind: "bands", colours: ["#ffffff", "#d9a441"] } })?.colours, { kind: "bands", colours: ["#ffffff", "#d9a441"] }), "bands are kept");
assert(same(strand({ run: [oct(14)], colours: { kind: "mix", colours: ["#ffffff", "#d9a441", "#112233"], seed: 7 } })?.colours, { kind: "mix", colours: ["#ffffff", "#d9a441", "#112233"], seed: 7 }), "a mix with its seed is kept");
assert(same(strand({ run: [oct(14)], colours: { kind: "one" } })?.colours, { kind: "one" }) && strand({ run: [oct(14)] })?.colours === undefined, "one is kept as one, none stays none");
assert(strand(undefined) === undefined && strand("x") === undefined && strand([oct(14)]) === undefined && strand({}) === undefined && strand({ run: "x" }) === undefined && strand({ run: [] }) === undefined, "nothing, a string, a list, no run: no strand");

// ── sizes, counts and gaps ────────────────────────────────────────────────────────────────────────
assert(same(strand({ run: [oct(14.4, 5.6)] })?.run, [oct(14, 6)]), "a size and a count are rounded to whole mm and whole stones");
assert(same(strand({ run: [oct(1, 1e9)] })?.run, [oct(STONE_SIZE_MM[0], STONE_COUNT[1])]) && same(strand({ run: [oct(1e9, 0.4)] })?.run, [oct(STONE_SIZE_MM[1], STONE_COUNT[0])]), "…and clamped: 1 mm → 4, 10⁹ mm → 150; 10⁹ stones → 40, 0.4 → 1");
for (const v of [NaN, Infinity, "14", 0, -3, null]) {
  assert(strand({ run: [{ stone: { shape: "octagon", sizeMm: v }, count: 2 }] }) === undefined, `a size of ${String(v)} drops its entry — a strand with no entry left is none`);
  assert(strand({ run: [{ stone: { shape: "octagon", sizeMm: 14 }, count: v }] }) === undefined, `…and so does a count of ${String(v)}`);
}
assert(same(strand({ run: [oct(NaN), oct(20, 3)] })?.run, [oct(20, 3)]), "a bad entry is dropped, the rest stays in order");
assert(strand({ run: ["x", { stone: "x", count: 2 }, { count: 2 }] }) === undefined, "an entry that is no entry, or has no stone: dropped");
assert(strand({ run: [oct(14)], gapMm: 2.6 })?.gapMm === 3 && strand({ run: [oct(14)], gapMm: 99 })?.gapMm === STRAND_GAP_MM[1] && strand({ run: [oct(14)], gapMm: 0 })?.gapMm === 0, "a gap to whole mm, held to 0–30 (0 is a gap: stone touching stone)");
assert(["gapMm" in (strand({ run: [oct(14)], gapMm: NaN }) ?? {}), "gapMm" in (strand({ run: [oct(14)], gapMm: "3" }) ?? {}), "gapMm" in (strand({ run: [oct(14)], gapMm: -1 }) ?? {})].every((has) => !has), "a gap of NaN, a string or a negative is dropped (the default gap)");
assert(strand({ run: [oct(14)], end: { shape: "pear", sizeMm: NaN } })?.end === undefined && strand({ run: [oct(14)], end: "x" })?.end === undefined && same(strand({ run: [oct(14)], end: { shape: "pear", sizeMm: 200 } })?.end, { shape: "pear", sizeMm: 150 }), "an end stone is cleaned as a run's is");
assert(same(strand({ run: [oct(14)], extra: 1, end: { shape: "pear", sizeMm: 38, colour: "red" } }), { run: [oct(14)], end: { shape: "pear", sizeMm: 38 } }), "fields nobody knows are dropped");

// ── runs and colours ──────────────────────────────────────────────────────────────────────────────
const nine = Array.from({ length: 9 }, (_, i) => oct(10 + i));
assert(same(strand({ run: nine })?.run, nine.slice(0, STRAND_RUNS_MAX)), "the 9th run is dropped");
assert(strand({ run: Array.from({ length: 1e6 }, () => oct(14)) })?.run.length === STRAND_RUNS_MAX, "…of 10⁶, the first 8 are kept");
assert(strand({ run: [oct(14, 41)] })?.run[0].count === 40, "a count of 41 reads 40");
assert(same(strand({ run: [{ stone: { shape: "heart", sizeMm: 14 }, count: 2 }, oct(20)] })?.run, [oct(20)]), "an unknown shape drops its entry");
const ONE = { kind: "one" };
assert(same(strand({ run: [oct(14)], colours: { kind: "alternate", colours: ["red", "#000000"] } })?.colours, ONE), "a non-#rrggbb colour drops the sequence: it reads one");
assert(same(strand({ run: [oct(14)], colours: { kind: "alternate", colours: ["#fff", "#000000"] } })?.colours, ONE) && same(strand({ run: [oct(14)], colours: { kind: "bands", colours: ["#ffffff", 7] } })?.colours, ONE), "…a short #rgb, or a number, the same");
assert(same(strand({ run: [oct(14)], colours: { kind: "alternate", colours: ["#ffffff"] } })?.colours, ONE) && same(strand({ run: [oct(14)], colours: { kind: "alternate", colours: ["#ffffff", "#000000", "#111111"] } })?.colours, ONE), "alternate is exactly two");
assert(same(strand({ run: [oct(14)], colours: { kind: "mix", colours: ["#ffffff"], seed: 1 } })?.colours, ONE), "a mix palette of 1 reads one");
const palette9 = Array.from({ length: 9 }, (_, i) => `#00000${i}`);
assert(same(strand({ run: [oct(14)], colours: { kind: "mix", colours: palette9, seed: 3 } })?.colours, { kind: "mix", colours: palette9.slice(0, 6), seed: 3 }), "…one of 9 keeps the first 6");
assert(same(strand({ run: [oct(14)], colours: { kind: "mix", colours: ["#ffffff", "#000000"], seed: NaN } })?.colours, { kind: "mix", colours: ["#ffffff", "#000000"], seed: 0 }) && same(strand({ run: [oct(14)], colours: { kind: "mix", colours: ["#ffffff", "#000000"], seed: 2.6 } })?.colours, { kind: "mix", colours: ["#ffffff", "#000000"], seed: 3 }), "a mix's seed is a whole number (none: 0)");
assert(same(strand({ run: [oct(14)], colours: { kind: "bands", colours: Array.from({ length: 10 }, () => "#123456") } })?.colours, { kind: "bands", colours: Array.from({ length: 8 }, () => "#123456") }) && same(strand({ run: [oct(14)], colours: { kind: "bands", colours: [] } })?.colours, ONE), "bands hold 1–8 colours: 10 keep the first 8, none reads one");
assert(same(strand({ run: [oct(14)], colours: { kind: "rainbow" } })?.colours, ONE) && same(strand({ run: [oct(14)], colours: "x" })?.colours, ONE), "a sequence nobody knows reads one");
assert(same(strand({ run: [oct(14)], colours: { kind: "alternate", colours: ["#FFFFFF", "#D9A441"] } })?.colours, { kind: "alternate", colours: ["#ffffff", "#d9a441"] }), "colours are stored in lower case");

// ── customId ──────────────────────────────────────────────────────────────────────────────────────
assert(same(strand({ run: [{ stone: { shape: "custom", sizeMm: 30, customId: "nope" }, count: 2 }] })?.run, [{ stone: { shape: "octagon", sizeMm: 30 }, count: 2 }]), "a customId naming nothing reads as an octagon of its size");
assert(same(strand({ run: [{ stone: { shape: "custom", sizeMm: 30 }, count: 2 }] })?.run, [{ stone: { shape: "octagon", sizeMm: 30 }, count: 2 }]), "a custom shape without a customId reads as an octagon too");
assert(same(cleanStrand(good, [])?.run[1].stone, { shape: "octagon", sizeMm: 30 }), "…and so does one whose stone the row no longer holds");
assert(same(strand({ run: [{ stone: { shape: "pear", sizeMm: 20, customId: "leaf" }, count: 1 }] })?.run[0].stone, { shape: "pear", sizeMm: 20 }), "a customId on a shape that is not custom is dropped");
assert(same(strand({ run: [oct(14)], end: { shape: "custom", sizeMm: 30, customId: "nope" } })?.end, { shape: "octagon", sizeMm: 30 }), "an end stone naming nothing reads as an octagon");

// ── cleanCustomStones ─────────────────────────────────────────────────────────────────────────────
const stones = (x: unknown) => cleanCustomStones(x);
const stone = (over: Record<string, unknown>) => ({ ...leaf, ...over });
assert(same(stones([leaf]), [leaf]), "a good stone is kept to the digit");
assert(stones(undefined) === undefined && stones("x") === undefined && stones({}) === undefined && stones([]) === undefined && stones(["x"]) === undefined, "nothing, a string, a map, none, a stone that is no stone: none");
assert(stones([stone({ outline: [xy(0, 0), xy(0, -30)] })]) === undefined, "an outline of fewer than 3 points drops the stone");
const ring = (n: number) => Array.from({ length: n }, (_, i) => xy(Math.round(Math.sin((i / n) * 2 * Math.PI) * 100) / 10, Math.round((Math.cos((i / n) * 2 * Math.PI) * 10 - 10) * 10) / 10));
assert(stones([stone({ outline: ring(CUT_MAX_POINTS) })])?.[0].outline.length === CUT_MAX_POINTS, `an outline of ${CUT_MAX_POINTS} points is kept`);
assert(stones([stone({ outline: ring(1e6) })]) === undefined && stones([stone({ outline: ring(CUT_MAX_POINTS + 1) })]) === undefined, `one of 10⁶ points (or ${CUT_MAX_POINTS + 1}) is dropped, not cut — half an outline is no stone`);
assert(stones([stone({ outline: [xy(-10, 0), xy(10, -20), xy(10, 0), xy(-10, -20)] })]) === undefined, "a self-crossing outline (a bow tie) is dropped");
assert(stones([stone({ outline: [xy(0, 0), xy(0, -10), xy(0, -20)] })]) === undefined, "…and one with no area");
assert(stones([stone({ outline: [xy(0, 0), xy(NaN, -15), xy(0, -30)] })]) === undefined && stones([stone({ outline: [xy(0, 0), "x", xy(0, -30), xy(5, -5)] })]) === undefined, "a NaN or a point that is no point drops it");
assert(same(stones([stone({ outline: [xy(0, 0), xy(500, -15.04), xy(0, -999)] })])?.[0].outline, [xy(0, 0), xy(150, -15), xy(0, -150)]), "points held to ±150 mm, one decimal");
assert(stones([stone({ thicknessMm: 0.5 })])?.[0].thicknessMm === STONE_THICK_MM[0] && stones([stone({ thicknessMm: 999 })])?.[0].thicknessMm === STONE_THICK_MM[1] && stones([stone({ thicknessMm: 7.6 })])?.[0].thicknessMm === 8, "thickness held to 2–60 whole mm");
assert(stones([stone({ thicknessMm: NaN })]) === undefined && stones([stone({ thicknessMm: "8" })]) === undefined && stones([stone({ thicknessMm: -4 })]) === undefined, "…a thickness that is none drops the stone");
assert(same(stones([leaf, stone({ name: "שני" }), stone({ id: "other" })])?.map((s) => [s.id, s.name]), [["leaf", "עלה 30"], ["other", "עלה 30"]]), "ids are de-duplicated: the first keeps its id");
assert(stones([stone({ id: "" })]) === undefined && stones([stone({ id: 7 })]) === undefined && stones([stone({ id: "x".repeat(65) })]) === undefined, "an id that is empty, a number or over 64 characters drops the stone");
assert(stones([stone({ name: "  עלה גדול  " })])?.[0].name === "עלה גדול" && stones([stone({ name: "א".repeat(100) })])?.[0].name.length === 40 && stones([stone({ name: 7 })]) === undefined, "a name trimmed and held to 40 characters; no name, no stone");
assert(stones([stone({ name: "   " })])?.[0].name === "משלכם" && stones([stone({ name: "" })])?.[0].name === "משלכם", "a name blank after trimming reads משלכם");
assert(stones(Array.from({ length: 30 }, (_, i) => stone({ id: `s${i}` })))?.length === CUSTOM_STONES_MAX && stones(Array.from({ length: 1e6 }, (_, i) => stone({ id: `s${i}` })))?.length === CUSTOM_STONES_MAX, "at most 24 stones (of 30, or of 10⁶)");
assert(stones([stone({ facet: "glossy", hang: "side" })])?.[0].facet === "polished" && stones([stone({ facet: "glossy", hang: "side" })])?.[0].hang === "top", "an unknown facet reads B4's ליטוש, an unknown hang למעלה");
assert(stones([stone({ facet: "flat", hang: "both" })])?.[0].facet === "flat" && stones([stone({ facet: "cut", hang: "both" })])?.[0].hang === "both", "…a known one is kept");
const bend = { c1: xy(6, -2), c2: xy(9, -8) };
assert(same(stones([stone({ edgeCurves: [bend, null, null, null] })])?.[0].edgeCurves, [bend, null, null, null]), "a curve per edge (the outline is closed: as many edges as points) is kept");
assert(stones([stone({ edgeCurves: [bend] })])?.[0].edgeCurves === undefined && same(stones([stone({ edgeCurves: [bend, "x", { c1: xy(NaN, 0), c2: xy(0, 0) }, null] })])?.[0].edgeCurves, [bend, null, null, null]), "curves of the wrong length are dropped; a curve that is no curve is straight");
assert(same(stones([stone({ extra: 1, price: 9 })]), [leaf]), "fields nobody knows are dropped");

// ── the outline maths (the chair's openings read it too) ─────────────────────────────────────────
const unit = [xy(0, 0), xy(1, 0), xy(1, 1), xy(0, 1)];
const box = (x0: number, y0: number, x1: number, y1: number) => [xy(x0, y0), xy(x1, y0), xy(x1, y1), xy(x0, y1)];
const F = { x: [0, 1], y: [0, 1], decimals: 3 } as const;
assert(same(cleanOutline(unit, null, F), { points: unit, curves: [null, null, null, null] }), "cleanOutline keeps a square in the fraction frame");
assert(insideOutline({ points: box(0.2, 0.2, 0.8, 0.8), curves: [null, null, null, null] }, { points: unit, curves: [null, null, null, null] }), "a box well inside is inside");
assert(!insideOutline({ points: box(0, 0.2, 0.5, 0.8), curves: [null, null, null, null] }, { points: unit, curves: [null, null, null, null] }), "…one touching the edge is not (an opening leaves material round it)");
const notch = { points: [xy(0, 0), xy(1, 0), xy(1, 1), xy(0.5, 0.3), xy(0, 1)], curves: [null, null, null, null, null] };
assert(!insideOutline({ points: box(0.4, 0.2, 0.6, 0.6), curves: [null, null, null, null] }, notch), "…one across a notch is not, though its corners may be");
const bulge = sampledOutline({ points: [xy(0, 0), xy(1, 0)], curves: [{ c1: xy(0.2, 0.5), c2: xy(0.8, 0.5) }, null] });
assert(bulge.length > 4 && bulge.some((p) => p.y > 0.3), "a curved edge is sampled along its curve");

// ── strandWords: B4's line ────────────────────────────────────────────────────────────────────────
const words = strandWords(good, CUSTOM);
assert(words === "מתומן \u206614\u2069 מ״מ \u2066×6\u2069 ← עלה 30 ← אגס \u206638\u2069 בסוף", "B4's line: a drawn stone by its name alone (\"עלה 30\"), each typed number (and ×6) in a left-to-right isolate");
assert(words.replace(/[\u2066-\u2069]/g, "") === "מתומן 14 מ״מ ×6 ← עלה 30 ← אגס 38 בסוף", "…which reads B4's words, each arrow pointing onward in the right-to-left line (ruling T6-a: \"←\", not B4's \"→\")");
assert(strandWords({ run: [{ stone: { shape: "custom", sizeMm: 30, customId: "gone" }, count: 2 }] }, CUSTOM).replace(/[\u2066-\u2069]/g, "") === "מתומן 30 מ״מ ×2", "a stone the row no longer holds is named as it is built: an octagon");
assert(strandWords({ run: [{ stone: { shape: "k9", sizeMm: 20 }, count: 1 }] }, []).replace(/[\u2066-\u2069]/g, "") === "K9 20 מ״מ", "one stone alone: its word and size, no ×1");
assert(strandWords({ run: [{ stone: { shape: "custom", sizeMm: 30, customId: "leaf" }, count: 3 }], end: { shape: "custom", sizeMm: 12, customId: "leaf" } }, CUSTOM) === "עלה 30 \u2066×3\u2069 ← עלה 30 בסוף", "a drawn stone first, or at the end: its name, never its size, and no unit after it");

// ── a drawn stone is held to a stone (I-5 of the final review): hung from (0, 0), high enough, in frame ──
const problemOf = (pts: unknown) => {
  const r = stoneOutline(pts, null);
  return "problem" in r ? r.problem : null;
};
assert(problemOf([xy(0, 0), xy(150, 0), xy(0, -0.1)]) === "thin" && stones([stone({ outline: [xy(0, 0), xy(150, 0), xy(0, -0.1)] })]) === undefined, `a sliver 0.1 mm high (it built a stone 21 m wide) is "thin" and dropped: at least ${STONE_MIN_HEIGHT_MM} mm`);
assert(problemOf([xy(0, 0), xy(60, 0), xy(60, -5), xy(0, -5)]) === "aspect" && problemOf([xy(0, 0), xy(5, 0), xy(5, -60), xy(0, -60)]) === "aspect", `one more than ${STONE_ASPECT_MAX} times as wide as high, or as high as wide, is "aspect"`);
assert(problemOf([xy(0, 0), xy(30, 0), xy(30, -30), xy(0, -30)]) === null, "…a square 30 mm is a stone");
const far = stones([stone({ outline: [xy(140, 140), xy(150, 140), xy(150, 130), xy(140, 130)] })])?.[0].outline;
assert(same(far, [xy(0, 0), xy(10, 0), xy(10, -10), xy(0, -10)]), "a stone drawn away from (0, 0) is re-anchored: its point 0 is its hang point, so it hangs at its strand, not 20 cm off it");
const bent = stoneOutline([xy(10, 10), xy(20, 10), xy(20, 0)], [{ c1: xy(12, 14), c2: xy(18, 14) }, null, null]);
assert("outline" in bent && same(bent.outline.curves[0], { c1: xy(2, 4), c2: xy(8, 4) }), "…and its curves move with it");
assert(problemOf([xy(-150, 0), xy(150, 0), xy(150, -40), xy(-150, -40)]) === "frame", `an outline reaching past ${STONE_FRAME.x[1]} mm from its point 0 is "frame"`);
assert(problemOf([xy(0, 0), xy(1, 0)]) === "points" && problemOf("x") === "points" && problemOf([xy(-10, 0), xy(10, -20), xy(10, 0), xy(-10, -20)]) === "crossing", "too few points, no points, a bow tie: each its own problem");
assert((["points", "crossing", "thin", "aspect", "frame"] as const).every((p) => stoneProblemWords(p).length > 0 && !/[\u2014\u2013]/.test(stoneProblemWords(p))), "every problem has its words, none with a long dash");

console.log("check:stones ok");

// npm run check:stem-tools — the self-check of ./stem-tools.ts (spec 2026-12-15-flower-library §3, step 4).
import type { FlowerStructure, PlacedStem } from "./types";
import { MAX_STEMS, structureCounts } from "./flower-structure";
import { addStem, aimedStems, brushStems, deletedStems, filledGreens, groupStems, headOfStem, movedStems, newStemIds, patchedStems, repeatAround, seatOf, stemsInBox, typicalCut } from "./stem-tools";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const near = (a: number, b: number, eps = 0.6) => Math.abs(a - b) <= eps;

const dome = { kind: "foam" as const, shape: "dome" as const, wMm: 200, dMm: 200, hMm: 100 };
const stem = (o: Partial<PlacedStem> = {}): PlacedStem => ({ id: "s0", line: "rose", at: [0, 0, 100], az: 0, tilt: 0, cutMm: 300, spin: 0, ...o });
const st: FlowerStructure = { base: dome, stems: [stem()] };
const headOf = (line: string) => (line === "green" ? 20 : 38);

// ── the base ────────────────────────────────────────────────────────────────────────────────────
const top = seatOf(dome, 0, 0);
assert(near(top.at[2], 100) && top.pivot[2] === 25, "a dome's top is its height; its pivot a quarter up");
const side = seatOf(dome, 300, 0);
assert(near(side.at[0], 98) && side.at[2] > 0 && side.at[2] < 30, `a point past the rim comes in to it, low (${side.at})`);
const mouth = seatOf({ kind: "vessel", wMm: 120, dMm: 120, hMm: 300 }, 0, 500);
assert(mouth.at[2] === 0 && near(mouth.at[1], 55.2) && mouth.pivot[2] === -135, `a vessel's stems go in at its mouth, inside it, aimed from under it (${mouth.at}, ${mouth.pivot})`);
const brick = seatOf({ kind: "foam", shape: "brick", wMm: 800, dMm: 100, hMm: 80 }, 200, 40);
assert(brick.at[2] === 80 && brick.pivot[0] === 200 && brick.pivot[1] === 0, "a brick's stems go in on its top, aimed from its long axis");

// ── ids ─────────────────────────────────────────────────────────────────────────────────────────
assert(newStemIds({ base: dome, stems: [stem({ id: "sz" }), stem({ id: "x" })] }, 2).join() === "s10,s11", "new ids follow the highest");

// ── place ───────────────────────────────────────────────────────────────────────────────────────
const placed = addStem(st, "rose", 0, 0, 250).structure;
const p = placed.stems[1];
assert(placed.stems.length === 2 && p.id === "s1" && p.tilt === 0 && p.cutMm === 250 && near(p.at[2], 100), "a stem placed on the dome's top stands straight up from it");
const out = addStem(st, "rose", 60, 0, 250).structure.stems[1];
assert(out.tilt > 5 && out.tilt < 70 && out.az === 0 && near(headOfStem(out, 0)[0], 60, 1.5), `a stem placed off the centre leans out, its head where it was put (${out.tilt}°, ${out.az}°)`);
assert(st.stems.length === 1, "a tool never changes the structure it was handed");
const far = addStem(st, "rose", 180, 0, 300, 38).structure.stems[1];
const farHead = headOfStem(far, 38);
assert(Math.abs(farHead[0] - 180) < 2 && Math.abs(farHead[1]) < 1, `a press past the base puts the HEAD there: the stem goes in nearer the centre, aimed out (head at ${farHead.map(Math.round)})`);
assert(far.at[0] < 98 && far.cutMm === 300, `…set into the base, the length kept (in at ${far.at[0]})`);
const beyond = headOfStem(addStem(st, "rose", 2000, 0, 150, 38).structure.stems[1], 38);
assert(beyond[0] < 2000 && beyond[0] > 100, `a point no stem that long can reach gets the rim's furthest (${Math.round(beyond[0])})`);
const full: FlowerStructure = { base: dome, stems: Array.from({ length: MAX_STEMS }, (_, i) => stem({ id: `s${i.toString(36)}` })) };
const refused = addStem(full, "rose", 0, 0, 200);
assert(refused.structure === full && /600/.test(refused.refused ?? ""), "at the cap a stem is refused, with the number (DECIDE 17)");

// ── brush ───────────────────────────────────────────────────────────────────────────────────────
const empty: FlowerStructure = { base: { ...dome, wMm: 400, dMm: 400 }, stems: [stem({ id: "s0", at: [-150, 0, 40], az: 180, tilt: 60, cutMm: 120 })] };
const stroke = [
  { x: -120, y: 0 },
  { x: 120, y: 0 },
];
const brushed = brushStems(empty, "rose", stroke, 200, 76, headOf).structure;
const laid = brushed.stems.slice(1);
assert(laid.length >= 2 && laid.length <= 4, `a 24 cm stroke at 7.6 cm lays a few stems (${laid.length})`);
for (let i = 0; i < brushed.stems.length; i++)
  for (let j = i + 1; j < brushed.stems.length; j++) {
    const a = headOfStem(brushed.stems[i], 38);
    const b = headOfStem(brushed.stems[j], 38);
    assert(Math.hypot(a[0] - b[0], a[1] - b[1]) >= 76 * 0.8 - 0.5, "no two heads brushed on top of each other");
  }
assert(brushStems(brushed, "rose", stroke, 200, 76, headOf).structure === brushed, "brushing again over the same place adds nothing");
assert(JSON.stringify(brushStems(empty, "rose", stroke, 200, 76, headOf)) === JSON.stringify(brushStems(empty, "rose", stroke, 200, 76, headOf)), "the same stroke lays the same stems");

// ── group ───────────────────────────────────────────────────────────────────────────────────────
const grouped = groupStems(st, "rose", 20, 0, 5, 300, 76).structure;
const g = grouped.stems.slice(1);
assert(g.length === 5 && g.every((s) => s.group === "g1"), "a group is N stems of one group id");
assert(new Set(g.map((s) => s.cutMm)).size > 1, "a group's lengths step, so its heads are not in one plane");
const g2 = groupStems(grouped, "rose", -20, 0, 3, 300, 76).structure;
assert(
  g2.stems.slice(6).every((s) => s.group === "g2"),
  "the next group gets the next id",
);

// ── repeat ──────────────────────────────────────────────────────────────────────────────────────
const one = addStem(st, "rose", 60, 0, 250).structure;
const rep = repeatAround(one, ["s1"], 4).structure;
assert(rep.stems.length === 5, `×4 round the centre adds three copies (${rep.stems.length})`);
const quarter = rep.stems[2];
assert(near(quarter.at[0], 0, 0.2) && near(quarter.at[1], one.stems[1].at[0], 0.2) && quarter.az === 90, `the first copy is a quarter turn round (${quarter.at}, ${quarter.az}°)`);
assert(structureCounts(rep).get("rose") === 5, "copies count with their line");
const repCap = repeatAround({ ...full, stems: full.stems.slice(0, MAX_STEMS - 1) }, ["s0"], 6);
assert(repCap.structure.stems.length === MAX_STEMS && /600/.test(repCap.refused ?? ""), "a repeat past the cap lays what fits and says so");
// …on a base that is not round, every copy stays ON it (PR #61 review, blocking: a runner's brick
// 600×100 with a stem at x 250, ×4, put copies 20 cm off its side, in mid-air — and the saved size grew).
const onBase = (s: FlowerStructure, what: string) => {
  for (const c of s.stems) {
    const seat = seatOf(s.base, c.at[0], c.at[1]).at;
    assert(near(c.at[0], seat[0], 0.2) && near(c.at[1], seat[1], 0.2) && near(c.at[2], seat[2], 0.2), `${what}: copy ${c.id} sits on the base (${c.at} — the base there is ${seat.map((v) => Math.round(v * 10) / 10)})`);
  }
};
const runner: FlowerStructure = { base: { kind: "foam", shape: "brick", wMm: 600, dMm: 100, hMm: 80 }, stems: [{ id: "s0", line: "rose", at: [250, 0, 80], az: 0, tilt: 30, cutMm: 300, spin: 0 }] };
const onBrick = repeatAround(runner, ["s0"], 4).structure;
assert(onBrick.stems.length === 4, "a runner's ×4 lays three copies");
onBase(onBrick, "a brick");
assert(onBrick.stems.every((c) => Math.abs(c.at[0]) <= 300 && Math.abs(c.at[1]) <= 50), "…every copy inside the runner's outline");
assert(near(onBrick.stems[2].at[0], -250, 0.2), "…the half-turn copy at the runner's far end");
const oval: FlowerStructure = { base: { kind: "foam", shape: "dome", wMm: 400, dMm: 200, hMm: 80 }, stems: [{ id: "s0", line: "rose", at: [180, 0, seatOf({ kind: "foam", shape: "dome", wMm: 400, dMm: 200, hMm: 80 }, 180, 0).at[2]], az: 0, tilt: 30, cutMm: 300, spin: 0 }] };
const onOval = repeatAround(oval, ["s0"], 4).structure;
onBase(onOval, "an oval dome");
assert(onOval.stems.every((c) => (c.at[0] / 200) ** 2 + (c.at[1] / 100) ** 2 <= 1.0001), "…every copy inside the oval");
// A group's copies are their own group each: two groups repeated at once never share one.
const two: FlowerStructure = { ...runner, base: { kind: "foam", shape: "dome", wMm: 400, dMm: 400, hMm: 80 }, stems: [{ ...runner.stems[0], id: "s0", at: [100, 0, 40], group: "g1" }, { ...runner.stems[0], id: "s1", at: [0, 100, 40], group: "g2" }] };
const twoRep = repeatAround(two, ["s0", "s1"], 3).structure.stems.slice(2);
const groupsOf = (src: string) => new Set(twoRep.filter((c, i) => (i % 2 === 0 ? "g1" : "g2") === src).map((c) => c.group));
const g1copies = groupsOf("g1");
const g2copies = groupsOf("g2");
assert([...g1copies].every((g) => !g2copies.has(g)) && g1copies.size === 2 && g2copies.size === 2, `two groups ×3: each copy of each group its own group (${twoRep.map((c) => c.group)})`);

// ── move / aim ──────────────────────────────────────────────────────────────────────────────────
const moved = movedStems(one, ["s1"], -one.stems[1].at[0], 0);
assert(near(moved.stems[1].at[0], 0) && near(moved.stems[1].at[2], 100) && moved.stems[1].tilt === one.stems[1].tilt, "a moved stem is re-seated on the surface, its aim kept");
assert(moved.stems[0] === one.stems[0], "the others are the same objects");
const h0 = headOfStem(st.stems[0], 38);
const aimed = aimedStems(st, ["s0"], [100, 0, -50], headOf).stems[0];
const h1 = headOfStem(aimed, 38);
assert(near(h1[0], h0[0] + 100, 1) && near(h1[2], h0[2] - 50, 1) && near(h1[1], h0[1], 1), `an aimed head lands where it was dragged (${h1})`);
assert(aimed.tilt > 0 && aimed.az === 0, "…the stem tilted toward it");
const longer = aimedStems(st, ["s0"], [0, 0, 80], headOf).stems[0];
assert(longer.cutMm === 380 && longer.tilt === 0, "dragging a head straight up lengthens the stem");
const bent = stem({ bend: 30, tilt: 40 });
const bh = headOfStem(bent, 38);
const ba = headOfStem(aimedStems({ base: dome, stems: [bent] }, ["s0"], [0, 0, 0], headOf).stems[0], 38);
assert(Math.hypot(ba[0] - bh[0], ba[2] - bh[2]) < 12, `aiming a bent stem where it already is leaves its head about there (${bh} → ${ba})`);

// ── patch / delete ──────────────────────────────────────────────────────────────────────────────
const patched = patchedStems(st, ["s0"], { tilt: 999, cutMm: 5, bend: 0.1, az: -90, line: "green" }).stems[0];
assert(patched.tilt === 180 && patched.cutMm === 30 && patched.bend === undefined && patched.az === 270 && patched.line === "green", "typed numbers are held to their ranges; a nothing bend is none");
assert(patchedStems({ base: dome, stems: [stem({ bend: 20 })] }, ["s0"], { bend: 0 }).stems[0].bend === undefined, "a bend typed 0 is taken off");
const del = deletedStems(rep, ["s1", "s2"]);
assert(del.structure.stems.length === 3 && !del.refused, "delete takes the stems out");
const last = deletedStems(st, ["s0"]);
assert(last.structure === st && !!last.refused, "the last stem is never deleted — an empty structure is the automatic layout");

// ── fill greens ─────────────────────────────────────────────────────────────────────────────────
const domeFull = groupStems(st, "rose", 0, 0, 7, 260, 76).structure;
const filled = filledGreens(domeFull, "green", 180, 76, headOf);
const greens = filled.structure.stems.filter((s) => s.line === "green");
assert(greens.length >= 6, `greens fill the gaps round the flowers (${greens.length})`);
assert(
  greens.some((s) => s.tilt >= 78),
  "the rim's greens lie out",
);
assert(filledGreens(filled.structure, "green", 180, 76, headOf).structure.stems.length - filled.structure.stems.length <= 2, "filling again adds next to nothing");
assert(structureCounts(filled.structure).get("green") === greens.length, "each green is a stem, counted");

// ── select / typical ────────────────────────────────────────────────────────────────────────────
assert(stemsInBox(rep, "top", { x0: 30, y0: -20, x1: 400, y1: 20 }, headOf).join() === "s1", "a box from above takes the heads inside it");
assert(stemsInBox(st, "front", { x0: -50, y0: 300, x1: 50, y1: 400 }, headOf).join() === "s0", "a box from the front reads heights");
assert(typicalCut(rep, "rose") === 250 && typicalCut(rep, "green") === 250 && typicalCut(undefined, "x") === 150, "a new stem's length: its line's middle, else the arrangement's, else 15 cm");

console.log("stem-tools: ok");

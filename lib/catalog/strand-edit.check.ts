// npm run check:strand-edit — the self-check of ./strand-edit.ts (the strand card's edits, plan
// docs/superpowers/plans/2026-12-11-part-shapes-4-cut.md Task 6), kept beside it so it never ships in the
// browser bundle (EVE-54). Every edit keeps the strand CLEAN — what a save would store is what the edit
// gave (`cleanStrand(edit(s)) == edit(s)`) — and removing the last run leaves no strand at all.
import { cleanStrand, STONE_COUNT, STONE_SIZE_MM, STRAND_GAP_MM, STRAND_RUNS_MAX, type CustomStone, type Strand } from "./stones";
import { colourName, colourWords, defaultDropsStrand, movedRun, strandLengthMm, withColours, withEnd, withGap, withoutRun, withRun } from "./strand-edit";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const LEAF: CustomStone = { id: "leaf", name: "עלה 30", outline: [{ x: 0, y: 0 }, { x: 9, y: -15 }, { x: 0, y: -30 }, { x: -9, y: -15 }], thicknessMm: 8, facet: "polished", hang: "top" };
const CUSTOM = [LEAF];
const clean = (s: Strand | null) => (s ? cleanStrand(s, CUSTOM) : null);
const stays = (s: Strand | null, what: string) => assert(s !== null && same(clean(s), s), `${what} — clean as it is`);

const S: Strand = { run: [{ stone: { shape: "octagon", sizeMm: 14 }, count: 6 }] };

// ── withRun ──
const two = withRun(S, null, { stone: { shape: "custom", sizeMm: 30, customId: "leaf" }, count: 1 });
assert(two.run.length === 2 && two.run[1].stone.customId === "leaf", "withRun(null) appends a run");
stays(two, "an appended drawn stone");
const swapped = withRun(two, 0, { stone: { shape: "pear", sizeMm: 38 }, count: 2 });
assert(swapped.run[0].stone.shape === "pear" && swapped.run.length === 2, "withRun(i) replaces run i");
stays(swapped, "a replaced run");
const wild = withRun(S, 0, { stone: { shape: "ball", sizeMm: 999.6 }, count: 77.4 });
assert(wild.run[0].stone.sizeMm === STONE_SIZE_MM[1] && wild.run[0].count === STONE_COUNT[1], "a size and a count past their bounds are held to them");
stays(wild, "a held run");
const tiny = withRun(S, 0, { stone: { shape: "ball", sizeMm: 2.2 }, count: 0 });
assert(tiny.run[0].stone.sizeMm === STONE_SIZE_MM[0] && tiny.run[0].count === STONE_COUNT[0], "…and below them too (a count of 0 reads 1)");
stays(tiny, "a run held from below");
assert(same(withRun(S, 0, { stone: { shape: "octagon", sizeMm: 14.4 }, count: 6 }), S), "a size rounded to whole mm");
const leafless = withRun(S, 0, { stone: { shape: "pear", sizeMm: 20, customId: "leaf" }, count: 1 });
assert(leafless.run[0].stone.customId === undefined, "a customId on a shape that is not drawn is dropped");
stays(leafless, "a pear with no customId");
let full: Strand = S;
for (let i = 0; i < 12; i++) full = withRun(full, null, { stone: { shape: "bead", sizeMm: 10 }, count: 1 });
assert(full.run.length === STRAND_RUNS_MAX, `appending stops at ${STRAND_RUNS_MAX} runs`);
stays(full, "a full strand");
assert(withRun(S, 5, { stone: { shape: "ball", sizeMm: 10 }, count: 1 }) === S, "a run index that names nothing changes nothing");

// ── withoutRun ──
assert(withoutRun(S, 0) === null, "removing the last run leaves no strand");
const one = withoutRun(two, 0);
stays(one, "a strand with a run removed");
assert(one!.run.length === 1 && one!.run[0].stone.customId === "leaf", "withoutRun removes that run alone");
const banded = withColours(two, { kind: "bands", colours: ["#EEF3F7", "#d9a441"] });
const unbanded = withoutRun(banded, 0)!;
assert(unbanded.colours?.kind === "bands" && same(unbanded.colours.colours, ["#d9a441"]), "a band goes with its run");
stays(unbanded, "bands after a run removed");
assert(withoutRun(two, 9) === two, "removing a run that is not there changes nothing");

// ── movedRun ──
const three = withRun(two, null, { stone: { shape: "drop", sizeMm: 20 }, count: 3 });
const moved = movedRun(withColours(three, { kind: "bands", colours: ["#111111", "#222222", "#333333"] }), 0, 2);
assert(moved.run.map((r) => r.stone.shape).join() === "custom,drop,octagon", "movedRun takes a run to another place");
assert(moved.colours?.kind === "bands" && same(moved.colours.colours, ["#222222", "#333333", "#111111"]), "…its band with it");
stays(moved, "a moved run");
assert(movedRun(three, 0, 0) === three && movedRun(three, 0, 7) === three, "a move to itself or out of range changes nothing");

// ── withEnd ──
const ended = withEnd(S, { shape: "pear", sizeMm: 38.2 });
assert(same(ended.end, { shape: "pear", sizeMm: 38 }), "withEnd sets the end stone, whole mm");
stays(ended, "an end stone");
const unended = withEnd(ended, null);
assert(!("end" in unended), "withEnd(null) takes it away");
stays(unended, "no end stone");

// ── withGap ──
stays(withGap(S, 4.6), "a gap");
assert(withGap(S, 4.6).gapMm === 5 && withGap(S, 99).gapMm === STRAND_GAP_MM[1] && withGap(S, -3).gapMm === STRAND_GAP_MM[0], "a gap whole, held to 0–30 mm");
assert(!("gapMm" in withGap(withGap(S, 4), null)), "withGap(null) goes back to the layout's own");
stays(withGap(S, 0), "a gap of 0");
stays(withGap(withColours(S, { kind: "alternate", colours: ["#eef3f7", "#d9a441"] }), 6), "a gap set after the colours (the fields in a save's order)");
stays(withEnd(withGap(withColours(S, { kind: "mix", colours: ["#eef3f7", "#d9a441"], seed: 2 }), 6), { shape: "drop", sizeMm: 20 }), "an end set last");

// ── withColours ──
for (const c of [
  { kind: "alternate", colours: ["#EEF3F7", "#D9A441"] },
  { kind: "bands", colours: ["#eef3f7"] },
  { kind: "bands", colours: Array.from({ length: 11 }, (_, i) => `#0000${String(i).padStart(2, "0")}`) },
  { kind: "mix", colours: ["#eef3f7", "#d9a441", "#7d7a80"], seed: 3.6 },
  { kind: "mix", colours: Array.from({ length: 9 }, () => "#abcdef"), seed: 0 },
] as const) {
  const s = withColours(S, c as never);
  stays(s, `colours ${c.kind} of ${c.colours.length}`);
}
assert(withColours(S, { kind: "alternate", colours: ["#EEF3F7", "#D9A441"] }).colours?.kind === "alternate", "alternate kept, in lower case");
assert(!("colours" in withColours(withColours(S, { kind: "mix", colours: ["#eef3f7", "#d9a441"], seed: 0 }), { kind: "one" })), "\"one\" stores no colours (the finish's own)");
assert(!("colours" in withColours(S, { kind: "alternate", colours: ["red", "#d9a441"] })), "a colour that is no #rrggbb reads as one");
assert(!("colours" in withColours(S, { kind: "mix", colours: ["#d9a441"], seed: 0 })), "a mix of one is one");
stays(withColours(S, { kind: "one" }), "one");

// ── words and lengths ──
assert(strandLengthMm({ run: [{ stone: { shape: "octagon", sizeMm: 14 }, count: 6 }, { stone: { shape: "custom", sizeMm: 30, customId: "leaf" }, count: 1 }], end: { shape: "pear", sizeMm: 38 }, gapMm: 3 }) === 6 * 14 + 30 + 38 + 7 * 3, "a strand's length: its stones and the gaps between them");
assert(strandLengthMm({ run: [{ stone: { shape: "ball", sizeMm: 10 }, count: 2 }] }) === 2 * 10 + 3, "…the layout's own gap when it names none");
assert(colourName("#d9a441") === "ענבר" && colourName("#eef3f7") === "שקוף", "a crystal tone reads by its name");
assert(colourWords(undefined) === "בצבע הגימור" && colourWords({ kind: "alternate", colours: ["#eef3f7", "#d9a441"] }) === "לסירוגין שקוף / ענבר", "the colours in words (B4's line)");
assert(colourName("#123456").includes("123456"), "a colour with no name reads as its code");

// ── a candlestick's drops as built ──
const some = defaultDropsStrand("some", 300);
const fullDrops = defaultDropsStrand("full", 300);
stays(some, "the drops as built (some)");
stays(fullDrops, "the drops as built (full)");
assert(some.run.length === 1 && some.run[0].count === 1 && !some.end, "a drop as built: one stone");
assert(fullDrops.run[0].count === 3 && !!fullDrops.end, "a full drop as built: three beads and a stone at its end");

console.log("check:strand-edit ok");

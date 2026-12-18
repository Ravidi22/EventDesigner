// npm run check:arrange — the self-check of ./arrange.ts (סידור in levels, plan
// docs/superpowers/plans/2026-12-16-part-shapes-6-arrange.md Tasks 1–3), kept beside it so it never ships
// in the browser bundle (EVE-54).
import { ARRANGE_LEVELS_MAX, ITEM_COPIES_MAX, cappedCopies, nextLevelId, LEVEL_COUNT_MAX, LEVEL_DIAMETER_MM, arrangeSummary, arrangeableParts, cleanArrange, levelFieldsOf, levelFormAt, levelLine, levelsWord, styleLayout, treeLevelsWords, withLevelForm } from "./arrange";
import type { CustomStone } from "./stones";
import { ARRANGED_COUNT_MAX } from "./symbols";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const bad = (v: unknown) => v as never;
const strand = { run: [{ stone: { shape: "octagon", sizeMm: 14 }, count: 1 }], gapMm: 2 };

// ── which parts arrange (L5) ──────────────────────────────────────────────────────────────────────
const keys = (kind: Parameters<typeof arrangeableParts>[0], style?: string) => arrangeableParts(kind, style).map((p) => p.key);
assert(same(keys("chandelier", "arms"), ["arms", "crystal"]) && same(keys("chandelier"), ["arms", "crystal"]) && same(keys("chandelier", "crystal"), ["arms", "crystal"]), "a chandelier's arms tiers and its crystal per tier (the absent style is arms)");
assert(arrangeableParts("chandelier", "arms").find((p) => p.key === "crystal")!.mirrors === "arms", "…the crystal's levels are the arms' (same ids)");
assert(same(keys("chandelier", "empire"), ["crystal"]) && same(keys("chandelier", "prisms"), ["crystal"]), "empire and prisms: the crystal's own levels");
for (const s of ["spiral", "hoop", "drums", "rings", "pendants", "linear", "sputnik", "floral", "nonsense"]) assert(keys("chandelier", s).length === 0, `no levels on a ${s} chandelier (Q3a, L5)`);
assert(same(keys("candlestick", "ring"), ["arms", "drops"]) && same(keys("candlestick"), ["arms", "drops"]) && same(keys("candlestick", "tiered"), ["arms", "drops"]) && same(keys("candlestick", "sleeves"), ["arms", "drops"]), "a ring, tiered or sleeves candlestick: arms and drops");
assert(same(keys("candlestick", "fan"), ["arms"]), "a fan: arms (no drops are built on a fan)");
for (const s of ["row", "rods", "cluster", "floating", "pillars", "powder", "lantern", "fire"]) assert(keys("candlestick", s).length === 0, `no levels on a ${s} candlestick (no arms)`);
for (const k of ["lamp", "chair", "vase", undefined] as const) assert(keys(k).length === 0, `nothing arranges on a ${k ?? "kindless"} picture`);
assert(styleLayout("candlestick", "fan") === "fan" && styleLayout("candlestick", "ring") === "ring" && styleLayout("chandelier", "arms") === "ring", "a fan stands in a fan, everything else in a ring");
const arms = arrangeableParts("candlestick", "ring")[0];
assert(!levelFieldsOf(arms, "fan").includes("turn") && levelFieldsOf(arms, "ring").includes("turn"), "a fan level has no turn (its copies stand in one plane)");

// ── cleanArrange: ids and only what was typed ─────────────────────────────────────────────────────
assert(cleanArrange("chandelier", "arms", undefined) === undefined && cleanArrange("chandelier", "arms", {}) === undefined && cleanArrange("chandelier", "arms", []) === undefined, "nothing = undefined");
assert(same(cleanArrange("chandelier", "arms", { arms: { levels: [{ id: "0" }, { id: "1", count: 6 }] } }), { arms: { levels: [{ id: "0" }, { id: "1", count: 6 }] } }), "ids and only what was typed are kept");
assert(same(cleanArrange("chandelier", "arms", { arms: { levels: [{ id: "0", heightMm: 455.4, diameterMm: 701.6, turn: "half", count: 5.4 }] } }), { arms: { levels: [{ id: "0", count: 5, heightMm: 455, turn: "half", diameterMm: 702 }] } }), "whole mm, a whole count");
assert(same(cleanArrange("chandelier", "arms", { arms: { levels: [{ id: "0" }, { id: "0", count: 3 }, { id: "x" }, { id: "1234" }, { count: 4 }, "0", null] } }), { arms: { levels: [{ id: "0" }] } }), "a duplicate id, a non-number id, a long id, no id, a non-object: dropped");
assert(cleanArrange("chandelier", "arms", { arms: { levels: [] } }) === undefined, "an empty list is dropped (a part always has a level)");
const many = Array.from({ length: 40 }, (_, i) => ({ id: String(i) }));
assert(cleanArrange("chandelier", "arms", { arms: { levels: many } })!.arms.levels!.length === ARRANGE_LEVELS_MAX, `at most ${ARRANGE_LEVELS_MAX} levels`);

// ── hostile values (review focus 5) ───────────────────────────────────────────────────────────────
for (const v of [NaN, "4", -3, 0, 0.2, Infinity, null, {}, [4]]) {
  const got = cleanArrange("chandelier", "arms", { arms: { levels: [{ id: "0", count: bad(v) }] } });
  assert(same(got, { arms: { levels: [{ id: "0" }] } }), `a count of ${typeof v === "object" ? JSON.stringify(v) : String(v)} is dropped`);
}
assert(cleanArrange("chandelier", "arms", { arms: { levels: [{ id: "0", count: 1e6 }] } })!.arms.levels![0].count === LEVEL_COUNT_MAX, `a count is held to ${LEVEL_COUNT_MAX}`);
assert(cleanArrange("chandelier", "arms", { arms: { levels: [{ id: "0", heightMm: -40 }] } })!.arms.levels![0].heightMm === undefined && cleanArrange("chandelier", "arms", { arms: { levels: [{ id: "0", heightMm: NaN }] } })!.arms.levels![0].heightMm === undefined, "a negative or NaN height is dropped");
assert(cleanArrange("chandelier", "arms", { arms: { levels: [{ id: "0", diameterMm: 3 }] } })!.arms.levels![0].diameterMm === LEVEL_DIAMETER_MM[0] && cleanArrange("chandelier", "arms", { arms: { levels: [{ id: "0", diameterMm: 1e9 }] } })!.arms.levels![0].diameterMm === LEVEL_DIAMETER_MM[1], "a ⌀ is held in bounds");
assert(cleanArrange("chandelier", "arms", { arms: { levels: [{ id: "0", turn: "quarter" }] } })!.arms.levels![0].turn === undefined, "an unknown turn is dropped");
assert(cleanArrange("chandelier", "arms", { arms: { layout: "fan", levels: [{ id: "0" }] } })!.arms.layout === undefined, "a chandelier takes no layout (its tiers are rings)");
assert(cleanArrange("chandelier", "arms", { arms: { layout: "row" } }) === undefined && cleanArrange("candlestick", "ring", { arms: { layout: "row" } }) === undefined, "a row is no layout of levels (Q4a)");
assert(cleanArrange("candlestick", "ring", { arms: { layout: "fan" } })!.arms.layout === "fan", "a ring candlestick may stand its arms in a fan");
assert(cleanArrange("candlestick", "ring", { arms: { layout: "fan", levels: [{ id: "0", turn: "half" }] } })!.arms.levels![0].turn === undefined, "…and a fan level drops its turn");
assert(cleanArrange("candlestick", "fan", { arms: { levels: [{ id: "0", turn: "half" }] } })!.arms.levels![0].turn === undefined, "a fan candlestick's level drops its turn too");
assert(cleanArrange("candlestick", "fan", { arms: { layout: "ring", levels: [{ id: "0", turn: "half" }] } })!.arms.levels![0].turn === "half", "…unless it stands its arms in a ring");
assert(cleanArrange("candlestick", "ring", { seat: { levels: [{ id: "0" }] }, body: { levels: [{ id: "0" }] }, __proto__: { levels: [{ id: "0" }] } }) === undefined, "a part that does not arrange is dropped");
assert(cleanArrange("chandelier", "spiral", { crystal: { levels: [{ id: "0", count: 4 }] } }) === undefined, "a spiral's crystal is not arranged (Q3a)");
assert(cleanArrange("chandelier", "empire", { arms: { levels: [{ id: "0" }] } }) === undefined, "an empire has no arm tiers to arrange");

// ── the item's copies (L4) ─────────────────────────────────────────────────────────────────────────
const crowded = cleanArrange("candlestick", "ring", { arms: { levels: [{ id: "0", count: 24 }, { id: "1", count: 24 }, { id: "2", count: 24 }] } })!.arms.levels!;
assert(crowded.reduce((s, l) => s + (l.count ?? 0), 0) === ITEM_COPIES_MAX && crowded[0].count === 24 && crowded[2].count === 1, `the item's copies held to ${ITEM_COPIES_MAX}, taken off the top levels`);
assert(ARRANGED_COUNT_MAX === ITEM_COPIES_MAX, "an arranged candlestick's picture counts up to the item's copies (symbols.ts ARRANGED_COUNT_MAX)");
{
  const few = [{ id: "0", count: 4 }, { id: "1" }];
  assert(cappedCopies(few, 10) === few, "cappedCopies: nothing over the cap = the same array");
  const held = cappedCopies([{ id: "0", count: 24 }, { id: "1", count: 24 }, { id: "2", count: 1 }], ITEM_COPIES_MAX - 1);
  assert(held.reduce((s, l) => s + (l.count ?? 0), 0) === ITEM_COPIES_MAX - 1 && held[2].count === 1 && held[1].count === 23, "…held under a lower cap (room for a centre candle), no level below one");
}

assert(nextLevelId([{ id: "0" }, { id: "3" }, { id: "1" }]) === "4" && nextLevelId([]) === "0" && nextLevelId([{ id: "tier:a3" }, { id: "2" }]) === "3" && nextLevelId([{ id: "x" }]) === "0", "nextLevelId: one past the highest, a non-number id passed over (never \"NaN\")");

// ── a mirrored part keeps only the levels its part lists (PR #60 review) ─────────────────────────────
{
  const two = { arms: { levels: [{ id: "0" }, { id: "1" }] }, crystal: { levels: [{ id: "1", form: { strand } }, { id: "2", form: { strand } }] } };
  const kept = cleanArrange("chandelier", "arms", two);
  assert(same(kept?.crystal.levels?.map((l) => l.id), ["1"]), "a crystal level whose arms level was removed goes with it");
  const reused = cleanArrange("chandelier", "arms", { ...two, arms: { levels: [{ id: "0" }, { id: "1" }, { id: "2" }] } });
  assert(same(cleanArrange("chandelier", "arms", { arms: { levels: [{ id: "0" }, { id: "1" }, { id: "2" }] }, crystal: kept!.crystal })?.crystal.levels?.map((l) => l.id), ["1"]) && reused?.crystal.levels?.length === 2, "…so the next level added under that id starts without the old strand");
  assert(same(cleanArrange("chandelier", "arms", { crystal: { levels: [{ id: "4", form: { strand } }] } })?.crystal.levels?.map((l) => l.id), ["4"]), "with no stored arms the ids are the style's own: kept");
  const drops = cleanArrange("candlestick", "ring", { arms: { levels: [{ id: "0", count: 4 }] }, drops: { levels: [{ id: "1", form: { strand } }] } });
  assert(drops?.drops === undefined, "a candlestick's drops level goes with its arms level");
}

// ── a DENSE prism cascade types no count, on save as on the card (PR #60 review) ─────────────────────
{
  const band = { crystal: { levels: [{ id: "0", count: 7, heightMm: 300 }] } };
  assert(same(cleanArrange("chandelier", "prisms", band, [], { lamp: { dense: true } }), { crystal: { levels: [{ id: "0", heightMm: 300 }] } }), "a dense cascade's level drops its count, keeps its height");
  assert(cleanArrange("chandelier", "prisms", band, [], { lamp: {} })?.crystal.levels?.[0].count === 7, "…a cascade of rods keeps it");
}

// ── a level's own form, cleaned by the PART's kind ───────────────────────────────────────────────────
const sArm = cleanArrange("chandelier", "arms", { arms: { levels: [{ id: "1", form: { preset: "s", thickMm: [14, 8] } }] } });
assert(same(sArm, { arms: { levels: [{ id: "1", form: { preset: "s", thickMm: [14, 8] } }] } }), "an arm level keeps its own rod form");
assert(cleanArrange("chandelier", "arms", { arms: { levels: [{ id: "1", form: { strand } }] } })!.arms.levels![0].form === undefined, "…and drops a strand on an arm level");
assert(same(cleanArrange("chandelier", "arms", { crystal: { levels: [{ id: "1", form: { strand } }] } })?.crystal.levels![0].form?.strand?.run[0].stone, { shape: "octagon", sizeMm: 14 }), "a crystal level keeps its own strand");
assert(same(cleanArrange("chandelier", "arms", { crystal: { levels: [{ id: "1", count: 4, heightMm: 300, form: { preset: "s" } }] } }), { crystal: { levels: [{ id: "1" }] } }), "a mirrored crystal level takes its form alone — no count, height, or a rod form");
assert(same(cleanArrange("candlestick", "ring", { drops: { levels: [{ id: "0", count: 3, form: { strand } }] } })?.drops.levels![0].count, undefined), "a candlestick's drops mirror its arms: no count of their own");
assert(cleanArrange("chandelier", "prisms", { crystal: { levels: [{ id: "0", count: 30, form: { strand } }] } })!.crystal.levels![0].form === undefined, "a prism band takes no strand (its crystal is the rod)");
const drawn: CustomStone[] = [{ id: "st1", name: "עלה", outline: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 20 }], thicknessMm: 6 } as CustomStone];
const custom = { run: [{ stone: { shape: "custom", sizeMm: 30, customId: "st1" }, count: 2 }] };
assert(cleanArrange("chandelier", "empire", { crystal: { levels: [{ id: "0", form: { strand: custom } }] } }, drawn)?.crystal.levels![0].form?.strand !== undefined, "a level's strand may name a drawn stone of the row");
assert(cleanArrange("chandelier", "empire", { crystal: { levels: [{ id: "0", form: { strand: custom } }] } }, [])?.crystal.levels![0].form?.strand?.run[0].stone.shape === "octagon", "…and one the row does not have reads as an octagon, as cleanStrand does for `forms`");


// ── the card's words and a level's own form (L10, L11) ──
{
  assert(arrangeSummary("ring", "arms", [4, 4], "ring") === "8 זרועות · שתי קומות · טבעת", "the header: 8 זרועות · שתי קומות · טבעת");
  assert(arrangeSummary("empire", "crystal", [undefined, undefined, undefined]) === "3 קומות", "…a crystal's rings whose strands are the style's: the levels alone");
  assert(levelLine("ring", "arms", 1, 4, 384) === "קומה 2 · 4 זרועות · גובה 38 ס״מ", "a level's line, numbered by order, its height whole ס״מ");
  assert(levelsWord(1) === "קומה אחת" && levelsWord(2) === "שתי קומות" && levelsWord(5) === "5 קומות", "levels in words");
  assert(treeLevelsWords({ arms: { levels: [{ id: "0" }, { id: "1" }] } }, "arms", "chandelier", "arms") === "שתי קומות" && treeLevelsWords(undefined, "arms", "chandelier", "arms") === null, "the tree says the levels only when arranged");
  // A row switched to a style that does not arrange the part keeps its levels, but the tree does not
  // name what the build ignores (an arms chandelier switched to an empire; a crystal mirroring arms).
  assert(treeLevelsWords({ arms: { levels: [{ id: "0" }, { id: "1" }] } }, "arms", "chandelier", "empire") === null && treeLevelsWords({ crystal: { levels: [{ id: "0" }, { id: "1" }] } }, "crystal", "chandelier", "arms") === null, "the tree names only levels the style builds");
  const s = { preset: "s" };
  const on = withLevelForm({ arms: { levels: [{ id: "0" }, { id: "1", count: 4 }] } }, "arms", "1", s);
  assert(same(levelFormAt(on, "arms", "1"), s) && on?.arms?.levels?.[1].count === 4, "a level's own form set, its other fields kept");
  assert(levelFormAt(withLevelForm(on, "arms", "1", null), "arms", "1") === undefined && withLevelForm(on, "arms", "1", null)?.arms?.levels?.length === 2, "…turned off: the level stays, its form gone");
  const mirrored = withLevelForm(undefined, "drops", "1", { strand: { run: [{ stone: { shape: "pear", sizeMm: 38 }, count: 1 }], gapMm: 2 } });
  assert(mirrored?.drops?.levels?.length === 1 && mirrored.drops.levels[0].id === "1", "a mirrored part's level is added with its form alone");
  assert(withLevelForm(mirrored, "drops", "1", null) === undefined, "…and goes again with it");
}
console.log("arrange: all ok");

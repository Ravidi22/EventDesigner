// npm run check:finish-edit — the self-check of ./finish-edit.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { ShapePart, Variant } from "./types";
import { diffCount, differsInShade, finishAt, finishWords, patchFinish, patchShapeFinish, patternRepeatMm, shadesThatDiffer, shapeFinishAt, shownShadeOf } from "./finish-edit";
import type { Pattern } from "./finish";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const row = { shade: null };
const v1 = { shade: "v1" };
const stripes3: Pattern = { kind: "stripes", colours: ["#111111", "#222222", "#333333"], widthsMm: [30, 10, 10], direction: "along" };

// — The row —
const a = patchFinish(undefined, "seat", row, { colour: "#AABBCC" });
assert(a.finishes?.seat?.colour === "#aabbcc", "a row colour is written lower-case");
const b = patchFinish(a, "seat", row, { colour: undefined });
assert(!("seat" in (b.finishes ?? {})) && !("finishes" in b), "an emptied finish removes its key, then `finishes` itself");
assert(patchFinish(a, "seat", row, null).finishes === undefined, "null removes the part's finish");
const keep = patchFinish(patchFinish(undefined, "seat", row, { colour: "#111111" }), "seat", row, { shine: "satin" });
assert(keep.finishes?.seat?.colour === "#111111" && keep.finishes?.seat?.shine === "satin", "a patch adds to what is stated, never replaces it");

// — One shade —
const s = patchFinish(undefined, "seat", v1, { colour: "#AABBCC" });
assert(s.shadeFinishes?.v1?.seat?.colour === "#aabbcc" && s.finishes === undefined, "a shade patch writes shadeFinishes.v1.seat and no row finish");
assert(patchFinish(s, "seat", v1, null).shadeFinishes === undefined, "a null patch removes it, and shadeFinishes ends absent");
const two = patchFinish(s, "back", v1, { material: "velvet" });
assert(patchFinish(two, "seat", v1, null).shadeFinishes?.v1?.back?.material === "velvet", "a shade keeps its other parts");

// — finishAt is the level's own —
const both = patchFinish(patchFinish(undefined, "seat", row, { colour: "#111111" }), "seat", v1, { shine: "gloss" });
assert(finishAt(both, "seat", v1).colour === undefined && finishAt(both, "seat", v1).shine === "gloss", "a row colour is not visible at a shade's level");
assert(finishAt(both, "seat", row).shine === undefined && finishAt(undefined, "seat", row) !== undefined, "a shade's finish is not visible at the row, and nothing is {}");

// — Patterns —
const p = patchFinish(undefined, "seat", row, { pattern: { kind: "stripes", colours: ["#AA0000", "#00BB00"], widthsMm: [30, 30], direction: "along" } });
assert(p.finishes?.seat?.pattern !== undefined && (finishAt(p, "seat", row).pattern as { colours: string[] }).colours[0] === "#aa0000", "pattern colours are lower-cased");
const one = patchFinish(p, "seat", row, { pattern: { kind: "stripes", colours: ["#111111"], widthsMm: [30], direction: "along" } });
assert(JSON.stringify(finishAt(one, "seat", row).pattern) === JSON.stringify(finishAt(p, "seat", row).pattern), "one stripe colour is refused: the previous pattern stays");
const zero = patchFinish(p, "seat", row, { colour: "#123456", pattern: { kind: "stripes", colours: ["#111111", "#222222"], widthsMm: [0, 30], direction: "along" } });
assert(JSON.stringify(finishAt(zero, "seat", row).pattern) === JSON.stringify(finishAt(p, "seat", row).pattern), "widths [0, 30] are refused the same way: the previous pattern is kept");
assert(finishAt(zero, "seat", row).colour === "#123456", "a refused pattern does not refuse the rest of the patch");
assert(patchFinish(undefined, "seat", row, { pattern: { kind: "stripes", colours: ["#111111"], widthsMm: [30], direction: "along" } }).finishes === undefined, "a refused first pattern leaves nothing");
const removed = patchFinish(p, "seat", row, { pattern: undefined });
assert(removed.finishes === undefined, "a pattern given as undefined is removed");

// — Shapes —
const shape = { shape: "rect", widthMm: 100, depthMm: 100, x: 0, y: 0 } as unknown as ShapePart;
const sh1 = patchShapeFinish(shape, row, { colour: "#ABCDEF" });
assert(sh1.finish?.colour === "#abcdef" && shapeFinishAt(sh1, row).colour === "#abcdef", "a shape's row finish");
const sh2 = patchShapeFinish(sh1, v1, { material: "wood" });
assert(sh2.shadeFinishes?.v1?.material === "wood" && shapeFinishAt(sh2, v1).colour === undefined, "a shape's shade finish is its own level");
const sh3 = patchShapeFinish(patchShapeFinish(sh2, v1, null), row, null);
assert(!("finish" in sh3) && !("shadeFinishes" in sh3), "emptied, a shape carries neither key");

// — Which shades differ —
const ap = patchFinish(patchFinish(undefined, "seat", v1, { colour: "#111111" }), "back", { shade: "v2" }, { shine: "matte" });
const shapes = [patchShapeFinish(shape, v1, { colour: "#222222" }), shape];
assert(differsInShade(ap, "seat", "v1") && !differsInShade(ap, "seat", "v2") && !differsInShade(ap, "back", "v1"), "differsInShade is per part and shade");
assert([...shadesThatDiffer(ap, shapes)].sort().join() === "v1,v2", "shadesThatDiffer collects the ids from parts and shapes");
assert(shadesThatDiffer(undefined, []).size === 0, "none differ on a bare row");
assert(diffCount(ap, shapes, "v1") === 2 && diffCount(ap, shapes, "v2") === 1 && diffCount(undefined, [], "v1") === 0, "diffCount counts a part and a shape that each differ as 2");

// — The shade shown —
const live = (...ids: string[]): Variant[] => ids.map((id) => ({ id, name: id }));
assert(shownShadeOf("v1", live("v1")) === null, "one shade: no shade shown");
assert(shownShadeOf("v3", live("v1", "v2")) === null, "a shade not among the live ones: the row");
assert(shownShadeOf("v2", live("v1", "v2")) === "v2", "a live shade is shown");
assert(shownShadeOf(null, live("v1", "v2")) === null, "null stays the row");

// — Words and repeat —
assert(finishWords({ material: "velvet", shine: "satin", pattern: stripes3 }) === "קטיפה · סאטן · פסים 3 צבעים", "the finish in words");
assert(finishWords({}) === "" && finishWords({ shine: "gloss" }) === "מבריק", "absent parts are left out");
const pair: [`#${string}`, `#${string}`] = ["#111111", "#222222"];
const words = (pattern: Pattern) => finishWords({ pattern });
assert(
  words({ kind: "plain" }) === "חלק" && words({ kind: "checks", colours: pair, sizeMm: 40 }) === "משבצות" && words({ kind: "chevron", colours: pair, sizeMm: 60, direction: "along" }) === "שברון" && words({ kind: "dots", colours: pair, dotMm: 8, gapMm: 20 }) === "נקודות",
  "plain, checks, chevron and dots take the boards' words",
);
assert(words({ kind: "cane" }) === "קש" && words({ kind: "boucle" }) === "בוקלה" && words({ kind: "image", url: "/x.png", tileMm: 300, rotationDeg: 0 }) === "תמונת בד" && words(stripes3) === "פסים 3 צבעים", "cane is קש, bouclé בוקלה, image תמונת בד, stripes פסים");
const keptShape = patchShapeFinish(patchShapeFinish(shape, row, { pattern: { kind: "stripes", colours: ["#111111", "#222222"], widthsMm: [30, 30], direction: "along" } }), row, { pattern: { kind: "stripes", colours: ["#111111"], widthsMm: [30], direction: "along" } });
assert((shapeFinishAt(keptShape, row).pattern as { colours: string[] }).colours.length === 2, "a shape's refused pattern keeps the previous one");
const loudShape = patchShapeFinish(shape, v1, { colour: "#AABBCC", pattern: { kind: "checks", colours: ["#AA0000", "#00BB00"], sizeMm: 40 } });
assert(shapeFinishAt(loudShape, v1).colour === "#aabbcc" && (shapeFinishAt(loudShape, v1).pattern as { colours: string[] }).colours.join() === "#aa0000,#00bb00", "a shape's colours are lower-cased, pattern colours too");
assert(patternRepeatMm(stripes3) === 50, "stripes repeat by the sum of their widths");
assert(patternRepeatMm({ kind: "checks", colours: ["#111111", "#222222"], sizeMm: 40 }) === 40 && patternRepeatMm({ kind: "dots", colours: ["#111111", "#222222"], dotMm: 8, gapMm: 20 }) === 28, "checks size, dots dot + gap");
assert(patternRepeatMm({ kind: "image", url: "/x.png", tileMm: 300, rotationDeg: 0 }) === 300 && patternRepeatMm({ kind: "cane" }) === null && patternRepeatMm({ kind: "plain" }) === null, "image tile; cane and plain none");

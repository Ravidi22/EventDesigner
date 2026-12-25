// npm run check:part-forms — the self-check of ./part-forms.ts (a part's own shape, spec
// docs/superpowers/specs/2026-12-08-part-shapes-design.md §2), kept beside it so it never ships in the
// browser bundle (EVE-54).
import { cleanRevolve } from "@/lib/element/revolve";
import { ROUND_ARM, ROUND_BOW, ROUND_BOW_MAX, ROUND_BOW_MIN, bowWords, cleanBow, CUT_THICK_MM, OPENINGS_MAX, OPENING_PRESETS, PROFILE_MAX_POINTS, PROFILE_MAX_R, PROFILE_MIN_R, ROD_MAX_POINTS, ROD_MIN_END, ROD_THICK_MM, ROD_X, ROD_Y, addedFormPoint, cleanForms, cleanRodPath, cutGallery, formAt, formWords, movedFormPoint, patchForm, removedFormPoint, reshapeable, rodGallery, rodOrnamentOf, rodPathOf, SHELL_WALL_MM, shellFieldsOf, shellGallery, shellProfileOf, shellSidesOf, thickWords, turnedGallery, turnedProfileOf } from "./part-forms";
import { partsOf } from "./part-registry";
import { cleanOutline, insideOutline, type CustomStone } from "./stones";
import type { MapAppearance } from "./types";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// ── the galleries ──────────────────────────────────────────────────────────────────────────────────
const TURNED: [Parameters<typeof turnedGallery>[0], string, string[]][] = [
  ["candlestick", "body", ["עמוד", "בלוסטר", "אגס", "טבעות", "כד", "שעון חול"]],
  ["candlestick", "base", ["עגול", "פעמון", "מדרגות", "טבעת"]],
  ["candlestick", "neck", ["טבעת", "כדור", "קערה"]],
  ["candlestick", "cup", ["כוס", "פעמון", "קערה", "צלחת"]],
  ["candlestick", "candles", ["ישר", "מחודד", "מסולסל"]],
  ["chandelier", "column", ["עמוד", "בלוסטר", "אגס", "טבעות", "כד", "שעון חול"]],
  ["chandelier", "crown", ["פעמון", "כיפה", "צלחת"]],
  ["chandelier", "bobeches", ["כוס", "פעמון", "קערה", "צלחת"]],
  ["chandelier", "candles", ["ישר", "מחודד", "מסולסל"]],
  ["vase", "body", ["כד", "חצוצרה", "גליל", "רגל גבוהה", "אמפורה", "קערה"]],
  ["vase", "foot", ["דיסק", "מדרגה", "חצוצרה", "כפתור"]],
];
for (const [kind, key, labels] of TURNED) {
  const g = turnedGallery(kind, key);
  assert(same(g.map((p) => p.label), labels), `${kind} ${key}: the gallery ${labels.join(" · ")}`);
  assert(g.every((p) => same(cleanRevolve(p.points), p.points)), `…every tile's points pass cleanRevolve unchanged`);
  assert(g.every((p) => p.points[0].z === 0 && p.points[p.points.length - 1].z === 1 && Math.max(...p.points.map((q) => q.r)) === 1), "…each runs bottom to top and reaches r = 1 (the part's widest as built)");
  assert(new Set(g.map((p) => p.key)).size === g.length, "…its keys distinct");
}
// A vase's rim (plan 2026-12-16 part shapes 7, G13) is a ring round the lip, never a line from the axis: its
// tiles are SECTIONS — closed loops in the band's unit square, inside-bottom → outside → top → inside.
{
  const g = turnedGallery("vase", "rim");
  assert(same(g.map((p) => p.label), ["מגולגלת", "שטוחה", "חרוזים"]), "vase rim: the gallery מגולגלת · שטוחה · חרוזים");
  const area = (pts: readonly { r: number; z: number }[]) => pts.reduce((a, p, i) => (i ? a + (pts[i - 1].r * p.z - p.r * pts[i - 1].z) : a), 0) / 2;
  for (const t of g) {
    const a = t.points[0];
    const z = t.points[t.points.length - 1];
    assert(t.points.length >= 4 && a.r === z.r && a.z === z.z, `…${t.label} is one closed loop`);
    assert(t.points.every((p) => p.r >= 0 && p.r <= 1 && p.z >= 0 && p.z <= 1) && Math.max(...t.points.map((p) => p.r)) === 1, `…${t.label} stays in the band's square and reaches its outside`);
    assert(Math.min(...t.points.map((p) => p.z)) === 0 && Math.max(...t.points.map((p) => p.z)) === 1, `…${t.label} runs from the band's bottom to the lip`);
    assert(area(t.points) > 0.1, `…${t.label} runs counter-clockwise (its faces outward) and has a body`);
  }
}
assert(reshapeable("candlestick") && reshapeable("chandelier") && reshapeable("vase") && !reshapeable(undefined), "the candlestick and the chandelier are reshaped (Plan 1); the vase too (Plan 7c)");
assert(reshapeable("lamp") && ["shade", "base", "stem", "finial", "bulb", "arm"].every((k) => reshapeable("lamp", k)) && !["trim", "fringe", "shade.outside"].some((k) => reshapeable("lamp", k)), "the lamp opens part by part (Plan 7): its shade, base, stem, finial, bulb and arm — never its trim or fringe");
assert(["candlestick", "chandelier", "chair"].every((k) => reshapeable(k as never, "anything")) && !reshapeable("sofa"), "the candlestick, the chandelier and the chair stay whole");
assert(["body", "foot", "rim"].every((k) => reshapeable("vase", k)) && !reshapeable("vase", "body.inside"), "the vase opens part by part (Plan 7c): its body, foot and rim — never its inside");
assert(reshapeable("candlestick", "body") && reshapeable("candlestick", "guards") && reshapeable("chair", "skirt") && reshapeable("chandelier", "globes"), "…every part of a reshaped product asks the same, a shell included");
assert(reshapeable("chair"), "the chair is reshaped too: its seat, back and back fill are cut parts (Plan 4, Task 5)");
assert(turnedGallery("candlestick", "arms").length === 0 && turnedGallery("lamp", "trim").length === 0 && turnedGallery("chandelier", "frame").length === 0, "no gallery for a rod, a part no plan shapes (a lamp's trim), or the frame");
assert(turnedGallery("lamp", "base").map((p) => p.key).join() === "round,bell,steps,ring" && turnedGallery("lamp", "stem").map((p) => p.key).join() === "column,baluster,pear,rings,urn,hourglass" && turnedGallery("lamp", "finial").map((p) => p.key).join() === "ball,pear,spire,crown" && turnedGallery("lamp", "bulb").map((p) => p.key).join() === "edison,globe,candle,tube", "the lamp's galleries (G15): its foot a base's, its stem a body's, its finial a finial's, its bulb a bulb's");
// The body's baluster IS the element model's (REVOLVE_PRESETS), not a second copy.
assert(same(turnedGallery("candlestick", "body").find((p) => p.key === "baluster")!.points, cleanRevolve([{ r: 1, z: 0 }, { r: 1, z: 0.08 }, { r: 0.45, z: 0.15 }, { r: 0.9, z: 0.45 }, { r: 0.5, z: 0.75 }, { r: 0.45, z: 0.92 }, { r: 1, z: 1 }])), "the baluster tile is revolve.ts's baluster");

// ── turnedProfileOf ───────────────────────────────────────────────────────────────────────────────
const drawn = [{ r: 0.5, z: 0 }, { r: 1.2, z: 0.5 }, { r: 0.3, z: 1 }];
assert(turnedProfileOf("candlestick", "body", undefined) === null && turnedProfileOf("candlestick", "body", {}) === null, "no form, no outline");
assert(same(turnedProfileOf("candlestick", "body", { preset: "pear" }), turnedGallery("candlestick", "body").find((p) => p.key === "pear")!.points), "a preset: its tile's points");
assert(same(turnedProfileOf("candlestick", "body", { preset: "pear", profile: drawn }), drawn), "a drawn profile wins over the preset");
assert(turnedProfileOf("candlestick", "body", { preset: "nope" }) === null, "a preset not in the part's gallery: none");

// ── cleanForms (review focus 3: a hostile payload) ────────────────────────────────────────────────
assert(cleanForms("candlestick", undefined) === undefined && cleanForms("candlestick", null) === undefined && cleanForms("candlestick", "x") === undefined && cleanForms("candlestick", [1, 2]) === undefined && cleanForms("candlestick", {}) === undefined, "nothing, a string, an array, an empty map: no forms");
assert(same(cleanForms("candlestick", { body: { preset: "baluster" }, cup: { profile: drawn } }), { body: { preset: "baluster" }, cup: { profile: drawn } }), "a valid preset and a valid drawn profile are kept exactly");
assert(cleanForms("candlestick", { wings: { preset: "baluster" } }) === undefined, "a key that is no part of the kind is dropped");
assert(cleanForms("candlestick", { "tier:0": { preset: "baluster" } }) === undefined && cleanForms("candlestick", { arms: { preset: "baluster" } }) === undefined, "…and so is a tier, or a rod's preset that is not in the rod gallery (Plan 2: an arm's own are straight · s · c · scroll · swan)");
assert(cleanForms("candlestick", { body: { preset: "bell" } }) === undefined, "a preset not in that part's gallery is dropped (a bell is a base's, not a body's)");
assert(same(cleanForms("chandelier", { column: { preset: "rings" }, bobeches: { preset: "plate" } }), { column: { preset: "rings" }, bobeches: { preset: "plate" } }), "a chandelier's column and drip pans keep theirs");
const huge = Array.from({ length: 10_000 }, (_, i) => ({ r: 0.5, z: i / 9999 }));
assert(cleanForms("candlestick", { body: { profile: huge } }) === undefined, `a profile of 10 000 points is DROPPED (more than ${PROFILE_MAX_POINTS} — cut, it would be half a shape)`);
assert(cleanForms("candlestick", { body: { profile: huge, preset: "pear" } })?.body.profile === undefined && cleanForms("candlestick", { body: { profile: huge, preset: "pear" } })?.body.preset === "pear", "…the preset beside it stays");
const at48 = Array.from({ length: PROFILE_MAX_POINTS }, (_, i) => ({ r: 0.5, z: Math.round((i / (PROFILE_MAX_POINTS - 1)) * 1000) / 1000 }));
assert(cleanForms("candlestick", { body: { profile: at48 } })?.body.profile?.length === PROFILE_MAX_POINTS, `…${PROFILE_MAX_POINTS} points are kept`);
assert(cleanForms("candlestick", { body: { profile: [{ r: NaN, z: 0 }, { r: 0.5, z: 1 }] } }) === undefined && cleanForms("candlestick", { body: { profile: [{ r: 0.5, z: Infinity }, { r: 0.5, z: 1 }] } }) === undefined, "a NaN or an infinity: the profile is dropped");
assert(cleanForms("candlestick", { body: { profile: [{ r: 0.5, z: 0 }, "x", { r: 0.5, z: 1 }] } }) === undefined && cleanForms("candlestick", { body: { profile: [{ r: 0.5, z: 0 }] } }) === undefined, "a point that is no point, or fewer than two: dropped");
const clamped = cleanForms("candlestick", { body: { profile: [{ r: -1, z: 0 }, { r: 9, z: 0.5 }, { r: 0.4, z: 1 }] } })?.body.profile;
assert(same(clamped, [{ r: 0, z: 0 }, { r: PROFILE_MAX_R, z: 0.5 }, { r: 0.4, z: 1 }]), `radii −1 and 9 are held to [0, ${PROFILE_MAX_R}]`);
const reversed = cleanForms("candlestick", { body: { profile: [{ r: 0.3, z: 1 }, { r: 1, z: 0.5 }, { r: 0.5, z: 0 }] } })?.body.profile;
assert(same(reversed, [{ r: 0.5, z: 0 }, { r: 1, z: 0.5 }, { r: 0.3, z: 1 }]), "a profile whose z runs backwards is sorted bottom to top");
const stretched = cleanForms("candlestick", { body: { profile: [{ r: 0.5, z: 0.2 }, { r: 0.5, z: 3 }] } })?.body.profile;
assert(same(stretched, [{ r: 0.5, z: 0 }, { r: 0.5, z: 1 }]), "heights held to [0, 1], the first at the bottom and the last at the top");
assert(same(cleanForms("candlestick", { body: { preset: "pear", libraryId: "x", path: [1] } }), { body: { preset: "pear" } }), "fields no kind knows are dropped, and a turned part keeps no rod field");
assert(same(cleanForms("candlestick", { neck: { preset: "ball" } }), { neck: { preset: "ball" } }), "a form on a part the style may not build (a neck on a single candlestick) is stored all the same (review focus 4)");
// Every turned part of the two products takes a form; a lamp's turned base is not cleaned away either
// (its gallery is Plan 6's), though it holds a drawn outline only.
for (const p of partsOf("candlestick").filter((d) => d.form === "turned")) assert(!!cleanForms("candlestick", { [p.key]: { profile: drawn } }), `candlestick ${p.key} keeps a drawn outline`);
assert(same(cleanForms("lamp", { base: { profile: drawn } }), { base: { profile: drawn } }) && cleanForms("lamp", { base: { preset: "pear" } }) === undefined, "a lamp's base keeps a drawn outline, never a preset of a gallery it has not got");

// ── the rod gallery (Plan 2): an arm's own line ───────────────────────────────────────────────────
const ROD_KEYS = "straight,round,s,c,scroll,swan";
const ROD_LABELS = "ישר,מעוגל,S,C,מגילה,ברבור";
for (const kind of ["chandelier", "candlestick"] as const) {
  const g = rodGallery(kind, "arms");
  assert(g.map((p) => p.key).join() === ROD_KEYS && g.map((p) => p.label).join() === ROD_LABELS, `${kind} arms: the gallery ${ROD_LABELS.replaceAll(",", " · ")}`);
  assert(g.every((p) => same(p.path[0], { x: 0, y: 0 }) && same(p.path[p.path.length - 1], { x: 1, y: 0 })), "…each line runs from (0, 0) to (1, 0), the chord");
  assert(g.every((p) => p.edgeCurves.length === p.path.length - 1), "…one curve slot per edge");
  assert(g.every((p) => same(cleanForms(kind, { arms: { preset: p.key } }), { arms: { preset: p.key } })), "…each pick passes cleanForms unchanged");
  assert(g.every((p) => same(cleanRodPath(p.path, p.edgeCurves), { points: p.path, curves: p.edgeCurves })), "…and each line passes cleanRodPath unchanged");
}
assert(rodGallery("candlestick", "body").length === 0 && rodGallery("chandelier", "column").length === 0 && rodGallery(undefined, "arms").length === 0 && rodGallery("lamp", "arm").length === 6 && rodGallery("lamp", "arm") === rodGallery("chandelier", "arms"), "no rod gallery for a turned part or no kind; a lamp's arm takes the ARM tiles, מעוגל included (Plan 7, G7; EVE-139)");
// A vase's handles (plan 2026-12-16 part shapes 7, G14): the HANDLE tiles, each from the shoulder (0, 0) to
// under the lip (1, 0), bowing OUT (+y, away from the body: the chord runs up and in).
{
  const g = rodGallery("vase", "handles");
  assert(g.map((t) => t.label).join(" · ") === "C · אוזן · S · לולאה" && reshapeable("vase", "handles"), "a vase's handles take the HANDLE tiles: C · אוזן · S · לולאה");
  assert(g.every((t) => same(t.path[0], { x: 0, y: 0 }) && same(t.path[t.path.length - 1], { x: 1, y: 0 }) && t.edgeCurves.length === t.path.length - 1), "…each from the shoulder (0, 0) to under the lip (1, 0), a curve or none per edge");
  assert(g.every((t) => same(cleanForms("vase", { handles: { preset: t.key } }), { handles: { preset: t.key } }) && same(cleanRodPath(t.path, t.edgeCurves), { points: t.path, curves: t.edgeCurves })), "…each pick passes cleanForms, and each line cleanRodPath, unchanged");
  assert(g.every((t) => Math.max(...t.path.map((p) => p.y), ...t.edgeCurves.flatMap((c) => (c ? [c.c1.y, c.c2.y] : []))) >= 0.2), "…each bows out, away from the body");
}
// A chair's legs (plan 2026-12-16 part shapes 7, G15): the LEGS tiles, every one from the top (0, 0) to the
// foot (1, 0) — a tile never moves the foot — and the turned leg's beads its own while it is the line.
{
  const legs = rodGallery("chair", "legs");
  assert(legs.map((t) => t.label).join(" · ") === "ישרה · סייבר · קבריולה · חרב · מסובבת" && reshapeable("chair", "legs"), "a chair's legs take the LEGS tiles: ישרה · סייבר · קבריולה · חרב · מסובבת");
  assert(legs.every((t) => t.path[0].x === 0 && t.path[0].y === 0 && t.path[t.path.length - 1].x === 1 && t.path[t.path.length - 1].y === 0 && t.edgeCurves.length === t.path.length - 1), "…each from the leg's top (0, 0) to its foot (1, 0), a curve or none per edge");
  assert(rodOrnamentOf("chair", "legs", { preset: "turned" }) === "beads" && rodOrnamentOf("chair", "legs", { preset: "turned", ornament: "leaves" }) === "leaves" && rodOrnamentOf("chair", "legs", { preset: "turned", path: [{ x: 0, y: 0 }, { x: 1, y: 0.1 }] }) === undefined && rodOrnamentOf("chair", "legs", { preset: "sabre" }) === undefined, "…מסובבת carries its beads while it is the line: the form's own ornament wins, a drawn line has none of the tile's");
  assert(JSON.stringify(cleanForms("chair", { legs: { preset: "cabriole", section: "square", thickMm: [25, 15] } })) === JSON.stringify({ legs: { preset: "cabriole", section: "square", thickMm: [25, 15] } }) && cleanForms("chair", { legs: { preset: "swan" } }) === undefined, "…a LEGS tile, a section and a taper are kept on save; an arm's tile is not a leg's");
}
assert(ROD_MAX_POINTS === 24 && same(ROD_X, [-0.5, 2]) && same(ROD_Y, [-1.5, 1.5]) && same(ROD_THICK_MM, [2, 60]), "the rod's bounds");

// ── rodPathOf ────────────────────────────────────────────────────────────────────────────────────
const line4 = [{ x: 0, y: 0 }, { x: 0.3, y: 0.1 }, { x: 0.6, y: -0.1 }, { x: 1, y: 0 }];
assert(rodPathOf("chandelier", "arms", undefined) === null && rodPathOf("chandelier", "arms", {}) === null && rodPathOf("chandelier", "arms", { section: "rope" }) === null, "no form, or one with no line: no path (the arm as built)");
assert(same(rodPathOf("chandelier", "arms", { preset: "c" }), { points: rodGallery("chandelier", "arms").find((p) => p.key === "c")!.path, curves: rodGallery("chandelier", "arms").find((p) => p.key === "c")!.edgeCurves }), "a preset: its tile's line");
assert(same(rodPathOf("chandelier", "arms", { preset: "c", path: line4 }), { points: line4, curves: [null, null, null] }), "a drawn path wins over the preset, straight where no curves are given");
const bow = { c1: { x: 0.1, y: 0.2 }, c2: { x: 0.9, y: 0.2 } };
assert(same(rodPathOf("chandelier", "arms", { path: [{ x: 0, y: 0 }, { x: 1, y: 0 }], edgeCurves: [bow] }), { points: [{ x: 0, y: 0 }, { x: 1, y: 0 }], curves: [bow] }), "…its own curves with it");
assert(rodPathOf("chandelier", "arms", { preset: "nope" }) === null && rodPathOf("candlestick", "body", { preset: "straight" }) === null, "a preset not in the part's gallery: none");

// ── The round arm (EVE-139) ──────────────────────────────────────────────────────────────────────
{
  const midY = (p: { points: { x: number; y: number }[]; curves: ({ c1: { x: number; y: number }; c2: { x: number; y: number } } | null)[] } | null) => {
    const c = p!.curves[0]!;
    return 0.125 * p!.points[0].y + 0.375 * c.c1.y + 0.375 * c.c2.y + 0.125 * p!.points[1].y;
  };
  for (const kind of ["chandelier", "candlestick"] as const) assert(rodGallery(kind, "arms").some((p) => p.key === ROUND_ARM), `${kind}: the arm gallery offers מעוגל`);
  assert(Math.abs(midY(rodPathOf("chandelier", "arms", { preset: ROUND_ARM })) - ROUND_BOW) < 0.002, "round arm, no bow: rises ROUND_BOW at its middle");
  assert(Math.abs(midY(rodPathOf("chandelier", "arms", { preset: ROUND_ARM, bow: 0.4 })) - 0.4) < 0.002, "round arm: rises its bow at its middle");
  assert(Math.abs(midY(rodPathOf("candlestick", "arms", { preset: ROUND_ARM, bow: -0.2 })) + 0.2) < 0.002, "a negative bow bows down");
  assert(same(rodPathOf("chandelier", "arms", { preset: ROUND_ARM, bow: 0.4, path: line4 })!.points, line4), "a drawn line still wins over the round arm");
  assert(cleanBow(0.999) === ROUND_BOW_MAX && cleanBow(-0.01) === -ROUND_BOW_MIN && cleanBow(0.333) === 0.33 && cleanBow("x") === undefined && cleanBow(NaN) === undefined, "cleanBow: held to its range, whole hundredths, sign kept");
  assert(same(cleanForms("chandelier", { arms: { preset: ROUND_ARM, bow: 0.4 } }), { arms: { preset: ROUND_ARM, bow: 0.4 } }), "cleanForms keeps a round arm's bow");
  assert(same(cleanForms("chandelier", { arms: { preset: ROUND_ARM, bow: ROUND_BOW } }), { arms: { preset: ROUND_ARM } }), "…stores the default bow as nothing");
  assert(same(cleanForms("chandelier", { arms: { preset: "s", bow: 0.4 } }), { arms: { preset: "s" } }), "…drops a bow beside any other preset");
  assert(cleanForms("chandelier", { arms: { preset: ROUND_ARM, bow: 0.4, path: line4 } })?.arms?.bow === undefined, "…and beside a drawn line");
  assert(formWords("chandelier", "arms", { preset: ROUND_ARM, bow: -0.3 }) === "מעוגל 30% למטה" && bowWords(0.25) === "25% למעלה", "the round arm in words: its bow and which way");
}

// ── cleanRodPath ─────────────────────────────────────────────────────────────────────────────────
assert(cleanRodPath("x", null) === null && cleanRodPath([{ x: 0, y: 0 }], null) === null && cleanRodPath(undefined, undefined) === null, "not a list, or fewer than two points: none");
assert(cleanRodPath([{ x: 0, y: 0 }, { x: NaN, y: 0 }], null) === null && cleanRodPath([{ x: 0, y: 0 }, "x"], null) === null && cleanRodPath([{ x: 0, y: 0 }, { x: 1 }], null) === null, "a NaN, a non-point, a point missing a coordinate: none");
assert(same(cleanRodPath([{ x: 0.2, y: 0.1 }, { x: 1, y: 0 }], null)?.points[0], { x: 0, y: 0 }), "the first point is set to (0, 0)");
assert(same(cleanRodPath([{ x: 0, y: 0 }, { x: 9, y: -7 }], null)?.points[1], { x: ROD_X[1], y: ROD_Y[0] }), "x 9 and y −7 are held to ROD_X and ROD_Y");
assert(same(cleanRodPath([{ x: 0, y: 0 }, { x: 0.123456, y: 0.98765 }], null)?.points[1], { x: 0.123, y: 0.988 }), "three decimals");
assert(same(cleanRodPath([{ x: 0, y: 0 }, { x: 1, y: 0 }], null)?.curves, [null]), "no curves: every edge straight");
assert(same(cleanRodPath(line4, [null, null])?.curves, [null, null, null]) && same(cleanRodPath(line4, "x")?.curves, [null, null, null]), "curves of the wrong length (or none at all) are dropped: the line stays, straight");
assert(same(cleanRodPath(line4, [null, bow, "x"])?.curves, [null, bow, null]) && same(cleanRodPath(line4, [null, { c1: { x: 0, y: 0 }, c2: { x: NaN, y: 0 } }, null])?.curves, [null, null, null]), "a curve that is no curve, or has a NaN, is straight");
assert(same(cleanRodPath([{ x: 0, y: 0 }, { x: 1, y: 0 }], [{ c1: { x: 9, y: -9 }, c2: { x: 0.123456, y: 0 } }])?.curves, [{ c1: { x: ROD_X[1], y: ROD_Y[0] }, c2: { x: 0.123, y: 0 } }]), "a curve's control points are held to the same bounds, to three decimals");
assert(cleanRodPath([{ x: 0, y: 0 }, { x: 0, y: 0 }], null) === null && cleanRodPath([{ x: 0.3, y: 0.2 }, { x: 0.5, y: 0.4 }, { x: 0.02, y: -0.03 }], null) === null, `an end within ${ROD_MIN_END} chord of the start: no line (null — by the drawing)`);
assert(cleanRodPath([{ x: 0, y: 0 }, { x: 0.5, y: 0.4 }, { x: 0.06, y: 0 }], null)?.points.length === 3, "…an end just past it is a line");
const rodHuge = Array.from({ length: 10_000 }, (_, i) => ({ x: i / 9999, y: 0 }));
assert(cleanRodPath(rodHuge, null) === null && cleanRodPath(rodHuge.slice(0, ROD_MAX_POINTS + 1), null) === null && cleanRodPath(Array.from({ length: ROD_MAX_POINTS }, (_, i) => ({ x: i / (ROD_MAX_POINTS - 1), y: 0 })), null)?.points.length === ROD_MAX_POINTS, `more than ${ROD_MAX_POINTS} points: none (dropped, not cut); ${ROD_MAX_POINTS} are kept`);

// ── cleanForms on a rod ──────────────────────────────────────────────────────────────────────────
const rod = (x: unknown) => cleanForms("chandelier", { arms: x })?.arms;
assert(rod({ path: rodHuge }) === undefined && rod({ path: rodHuge, preset: "s" })?.path === undefined && rod({ path: rodHuge, preset: "s" })?.preset === "s", "a path of 10 000 points is DROPPED, not cut — the preset beside it stays");
assert(rod({ path: [{ x: 0, y: 0 }, { x: NaN, y: 0 }], section: "rope" })?.path === undefined && rod({ path: [{ x: 0, y: 0 }, { x: NaN, y: 0 }], section: "rope" })?.section === "rope", "a NaN point: the path is dropped, the rest stays");
assert(rod({ path: [{ x: 0, y: 0 }, { x: 0, y: 0 }], section: "rope" })?.path === undefined && rod({ path: [{ x: 0, y: 0 }, { x: 0, y: 0 }], section: "rope" })?.section === "rope" && rod({ path: [{ x: 0, y: 0 }, { x: 0, y: 0 }] }) === undefined, "a stored line of no length is dropped — the part as drawn, the rest of its form kept");
assert(same(rod({ path: [{ x: 0.2, y: 0.1 }, { x: 1, y: 0 }] })?.path, [{ x: 0, y: 0 }, { x: 1, y: 0 }]), "a first point (0.2, 0.1) is set to (0, 0)");
assert(same(rod({ path: [{ x: 0, y: 0 }, { x: 9, y: -7 }] })?.path?.[1], { x: 2, y: -1.5 }), "x 9 / y −7 are clamped");
const wrong = rod({ path: line4, edgeCurves: [bow] });
assert(same(wrong?.path, line4) && wrong?.edgeCurves === undefined, "edgeCurves of the wrong length: the curves dropped, the path kept straight");
assert(same(rod({ path: line4, edgeCurves: [null, null, null] })?.edgeCurves, [null, null, null]) && rod({ preset: "s", edgeCurves: [bow] })?.edgeCurves === undefined, "…curves ride only with a drawn path: with none beside them (a preset) they are dropped");
assert(same(rod({ thickMm: [0, 1000], section: "rope" })?.thickMm, [2, 60]), "thickness 0 → 2, 1000 → 60");
assert(rod({ thickMm: [5], section: "rope" })?.thickMm === undefined && rod({ thickMm: "8", section: "rope" })?.thickMm === undefined && rod({ thickMm: [5, NaN], section: "rope" })?.thickMm === undefined && rod({ thickMm: [5, "8"], section: "rope" })?.thickMm === undefined, "thickness `[5]`, `\"8\"`, a NaN: dropped");
assert(rod({ section: "zigzag", ornament: "fire" }) === undefined, "a section or ornament nobody knows is dropped — and a form left with nothing is dropped whole");
assert(rod({ section: "zigzag", ornament: "fire", preset: "s" })?.section === undefined && rod({ section: "zigzag", ornament: "fire", preset: "s" })?.ornament === undefined, "…the rest of the form stays");
const good = { path: [{ x: 0, y: 0 }, { x: 0.5123, y: -0.1234 }, { x: 1, y: 0 }], edgeCurves: [bow, null], section: "rope", thickMm: [14.5, 8], ornament: "beads" };
assert(same(rod(good), { path: [{ x: 0, y: 0 }, { x: 0.512, y: -0.123 }, { x: 1, y: 0 }], edgeCurves: [bow, null], section: "rope", thickMm: [15, 8], ornament: "beads" }), "a valid drawn form with curves is kept to three decimals, its thickness to whole millimetres");
assert(same(cleanForms("candlestick", { arms: { preset: "swan", section: "flat" } }), { arms: { preset: "swan", section: "flat" } }), "a candlestick's arms take the same");
assert(cleanForms("chandelier", { arms: { profile: drawn } }) === undefined && cleanForms("chandelier", { arms: { profile: drawn, preset: "c" } })?.arms.profile === undefined, "a profile on `arms` is dropped (each kind keeps only its own fields)");
assert(cleanForms("chandelier", { column: { path: line4 } }) === undefined && cleanForms("chandelier", { column: { path: line4, section: "rope", ornament: "leaves", thickMm: [5, 5], preset: "rings" } })?.column.section === undefined, "a path (and every rod field) on `column` is dropped");
assert(cleanForms("chandelier", { crystal: { path: line4 }, shade: { path: line4 } }) === undefined, "a rod's path on a stone part (the crystal) or on a part with no kind (the shade) keeps nothing");

// ── the cut galleries (Plan 4, board S4) ──────────────────────────────────────────────────────────
const FRAME = { x: [0, 1], y: [0, 1], decimals: 3 } as const;
const CUT_TILES: [string, string, string][] = [
  ["back", "rect,medallion,shield,ladder,arch", "מלבן,מדליון,מגן,סולם,קשת"],
  ["backPanel", "rect,medallion,shield,ladder,arch", "מלבן,מדליון,מגן,סולם,קשת"],
  ["seat", "square,round,trapezoid,rounded", "ריבוע,עגול,טרפז,מעוגל"],
];
for (const [key, keys, labels] of CUT_TILES) {
  const g = cutGallery("chair", key);
  assert(g.map((p) => p.key).join() === keys && g.map((p) => p.label).join() === labels, `chair ${key}: the gallery ${labels.replaceAll(",", " · ")}`);
  assert(g.every((p) => same(cleanOutline(p.outline, p.edgeCurves, FRAME), { points: p.outline, curves: p.edgeCurves })), "…every tile's outline passes cleanOutline unchanged (fractions, one curve slot per edge, no crossing)");
  assert(g.every((p) => Math.min(...p.outline.map((q) => q.x)) === 0 && Math.max(...p.outline.map((q) => q.x)) === 1 && Math.min(...p.outline.map((q) => q.y)) === 0 && Math.max(...p.outline.map((q) => q.y)) === 1), "…and fills its envelope, 0..1 both ways");
  assert(g.every((p) => (p.openings ?? []).every((o) => insideOutline({ points: o.outline, curves: o.edgeCurves ?? o.outline.map(() => null) }, { points: p.outline, curves: p.edgeCurves }))), "…its openings inside its outline");
  assert(g.every((p) => same(cleanForms("chair", { [key]: { preset: p.key } }), { [key]: { preset: p.key } })), "…each pick passes cleanForms unchanged");
}
const ladder = cutGallery("chair", "back").find((p) => p.key === "ladder")!;
assert(ladder.openings?.length === 4 && ladder.openings.every((o) => o.fill === "empty") && ladder.openings.every((o) => Math.max(...o.outline.map((q) => q.x)) - Math.min(...o.outline.map((q) => q.x)) > Math.max(...o.outline.map((q) => q.y)) - Math.min(...o.outline.map((q) => q.y))), "the ladder: four empty slots, each wider than tall");
const trapezoid = cutGallery("chair", "seat").find((p) => p.key === "trapezoid")!.outline;
assert(Math.max(...trapezoid.filter((q) => q.y === 0).map((q) => q.x)) - Math.min(...trapezoid.filter((q) => q.y === 0).map((q) => q.x)) === 1 && trapezoid.filter((q) => q.y === 1).every((q) => q.x > 0 && q.x < 1), "the trapezoid seat is wider at the front (y 0, the edge you sit at)");
assert(cutGallery("chair", "cushion").length === 0 && cutGallery("chandelier", "crystal").length === 0 && cutGallery("candlestick", "drops").length === 0 && cutGallery(undefined, "seat").length === 0, "no gallery for the cushion (it follows the seat) or a stone (a strand is its own editor, C3)");
assert(OPENING_PRESETS.map((p) => p.key).join() === "ellipse,rect,arch,circle" && OPENING_PRESETS.map((p) => p.label).join() === "אליפסה,מלבן,קשת,עיגול", "the openings: אליפסה · מלבן · קשת · עיגול");
assert(OPENING_PRESETS.every((p) => same(cleanOutline(p.outline, p.edgeCurves, FRAME), { points: p.outline, curves: p.edgeCurves })), "…each a clean outline in the fraction frame");

// ── cleanForms on a cut part (Plan 4): only where the cut fields mean something ───────────────────
const SQ = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
const rect = (x0: number, y0: number, x1: number, y1: number) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const opening = (x0: number, y0: number, x1: number, y1: number, fill = "cane") => ({ outline: rect(x0, y0, x1, y1), fill });
const cutForm = { outline: SQ, edgeCurves: [null, { c1: { x: 1, y: 0.3 }, c2: { x: 1, y: 0.7 } }, null, null], thicknessMm: 40, edge: "carved", openings: [opening(0.2, 0.2, 0.8, 0.8)] };
for (const key of ["seat", "back", "backPanel"]) assert(same(cleanForms("chair", { [key]: cutForm })?.[key], cutForm), `a chair's ${key} keeps its outline, curves, thickness, edge and openings to the digit`);
const chair = (key: string, x: unknown) => cleanForms("chair", { [key]: x })?.[key];
const crystalStrand = { run: [{ stone: { shape: "octagon", sizeMm: 14 }, count: 6 }], end: { shape: "pear", sizeMm: 38 } };
assert(chair("cushion", cutForm) === undefined && chair("cushion", { strand: crystalStrand }) === undefined, "the cushion takes no form (it follows the seat)");
assert(chair("seat", { strand: crystalStrand }) === undefined && same(chair("back", { ...cutForm, strand: crystalStrand }), cutForm), "a strand on a chair part is dropped");
assert(same(cleanForms("chandelier", { crystal: { strand: crystalStrand } }), { crystal: { strand: crystalStrand } }) && same(cleanForms("candlestick", { drops: { strand: crystalStrand } }), { drops: { strand: crystalStrand } }), "a strand is kept on a chandelier's crystal and a candlestick's drops");
assert(same(cleanForms("chandelier", { crystal: { ...cutForm, preset: "rect", strand: crystalStrand } }), { crystal: { strand: crystalStrand } }) && cleanForms("candlestick", { drops: cutForm }) === undefined, "…and on a stone part an outline, an edge, a thickness, openings and a preset are dropped");
assert(cleanForms("chandelier", { arms: { strand: crystalStrand } }) === undefined && cleanForms("candlestick", { body: { strand: crystalStrand } }) === undefined && cleanForms("chair", { frame: { strand: crystalStrand } }) === undefined, "never a strand on a rod or a turned part");
assert(cleanForms("candlestick", { body: { ...cutForm } }) === undefined && cleanForms("chandelier", { arms: { outline: SQ, thicknessMm: 40, edge: "rounded", openings: cutForm.openings } }) === undefined && cleanForms("chair", { legs: { outline: SQ, edge: "rounded" } }) === undefined, "…nor a cut field");
assert(same(cleanForms("chandelier", { crystal: { strand: crystalStrand }, arms: { preset: "s" }, column: { preset: "rings" } }), { crystal: { strand: crystalStrand }, arms: { preset: "s" }, column: { preset: "rings" } }), "a strand beside a rod's and a turned part's forms leaves theirs as they were");
const leafStone: CustomStone = { id: "leaf", name: "עלה", outline: [{ x: 0, y: 0 }, { x: 9, y: -15 }, { x: 0, y: -30 }, { x: -9, y: -15 }], thicknessMm: 8, facet: "polished", hang: "top" };
const leafStrand = { run: [{ stone: { shape: "custom", sizeMm: 30, customId: "leaf" }, count: 2 }] };
assert(same(cleanForms("chandelier", { crystal: { strand: leafStrand } }, [leafStone])?.crystal.strand, leafStrand), "a strand naming the row's own stone keeps it (the row's stones handed in)");
assert(same(cleanForms("chandelier", { crystal: { strand: leafStrand } })?.crystal.strand?.run[0].stone, { shape: "octagon", sizeMm: 30 }), "…handed none, it reads as an octagon");
assert(cleanForms("chandelier", { crystal: { strand: { run: [] } } }) === undefined, "a strand with nothing left: the form is dropped");

// thickness, edge, preset
assert(chair("back", { thicknessMm: 2 })?.thicknessMm === CUT_THICK_MM[0] && chair("back", { thicknessMm: 1000 })?.thicknessMm === CUT_THICK_MM[1] && chair("back", { thicknessMm: 40.4 })?.thicknessMm === 40, "a thickness held to 5–200 whole mm");
assert(chair("back", { thicknessMm: NaN }) === undefined && chair("back", { thicknessMm: "40" }) === undefined && chair("back", { thicknessMm: -1 }) === undefined, "…NaN, a string, a negative: dropped");
assert(chair("back", { edge: "wavy" }) === undefined && chair("seat", { edge: "rounded" })?.edge === "rounded", "an edge nobody knows is dropped");
assert(same(chair("back", { preset: "medallion" }), { preset: "medallion" }) && chair("back", { preset: "round" }) === undefined && chair("seat", { preset: "ladder" }) === undefined && same(chair("seat", { preset: "round" }), { preset: "round" }), "a preset of the part's own gallery only (a round is a seat's, a ladder a back's)");

// the outline
assert(chair("back", { outline: [{ x: 0, y: 0 }, { x: 1, y: 0 }] }) === undefined && chair("back", { outline: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 1, y: 0 }, { x: 0, y: 1 }] }) === undefined, "an outline of 2 points, or a self-crossing one, is dropped");
const cutHuge = Array.from({ length: 1e6 }, (_, i) => ({ x: 0.5 + 0.5 * Math.cos(i), y: 0.5 + 0.5 * Math.sin(i) }));
assert(chair("back", { outline: cutHuge }) === undefined && same(chair("back", { outline: cutHuge, edge: "rounded" }), { edge: "rounded" }), "an outline of 10⁶ points is DROPPED, not cut — the rest of the form stays");
assert(same(chair("back", { outline: [{ x: -1, y: 0 }, { x: 9, y: 0.12345 }, { x: 0.5, y: 2 }] })?.outline, [{ x: 0, y: 0 }, { x: 1, y: 0.123 }, { x: 0.5, y: 1 }]), "points held to the part's envelope (0..1), three decimals");
assert(chair("back", { outline: SQ, edgeCurves: [null] })?.edgeCurves === undefined && chair("back", { preset: "rect", edgeCurves: [null, null, null, null] })?.edgeCurves === undefined, "curves of the wrong length, or with no drawn outline beside them, are dropped");

// openings
const inUnit = (os: unknown[]) => chair("back", { openings: os })?.openings;
assert(same(inUnit([opening(0.2, 0.2, 0.4, 0.4), opening(0.6, 0.6, 0.8, 0.8, "lattice")]), [opening(0.2, 0.2, 0.4, 0.4), opening(0.6, 0.6, 0.8, 0.8, "lattice")]), "with no outline the part's envelope is the outline: two openings inside it are kept");
assert(same(inUnit([opening(0.2, 0.2, 0.5, 0.5), opening(0.4, 0.4, 0.7, 0.7)]), [opening(0.2, 0.2, 0.5, 0.5)]), "an opening whose box overlaps an earlier one's is dropped");
assert(same(inUnit([opening(0, 0.2, 0.3, 0.4), opening(0.5, 0.5, 0.7, 0.7)]), [opening(0.5, 0.5, 0.7, 0.7)]), "an opening touching the outline is dropped (it would cut the part through)");
const medallion = cutGallery("chair", "back").find((p) => p.key === "medallion")!;
assert(same(chair("back", { preset: "medallion", openings: [opening(0.02, 0.02, 0.12, 0.12), opening(0.4, 0.4, 0.6, 0.6)] })?.openings, [opening(0.4, 0.4, 0.6, 0.6)]), "an opening outside the preset's outline (a corner the medallion has not got) is dropped, one inside kept");
assert(same(chair("back", { outline: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0.5, y: 1 }], openings: [opening(0.05, 0.7, 0.2, 0.9), opening(0.4, 0.1, 0.6, 0.3)] })?.openings, [opening(0.4, 0.1, 0.6, 0.3)]), "…and the form's own outline wins over the envelope");
assert(medallion.outline.length >= 4, "(the medallion is an outline of its own)");
assert(inUnit(Array.from({ length: 8 }, (_, i) => opening(0.05 + i * 0.11, 0.4, 0.13 + i * 0.11, 0.6)))?.length === OPENINGS_MAX, `at most ${OPENINGS_MAX} openings`);
assert(inUnit([opening(0.2, 0.2, 0.4, 0.4, "glass")]) === undefined && inUnit([{ outline: [{ x: 0.2, y: 0.2 }, { x: 0.4, y: 0.4 }], fill: "cane" }]) === undefined && inUnit([{ outline: [{ x: 0.2, y: 0.2 }, { x: 0.4, y: 0.4 }, { x: 0.4, y: 0.2 }, { x: 0.2, y: 0.4 }], fill: "cane" }]) === undefined && inUnit(["x"]) === undefined, "an opening with an unknown fill, 2 points, or crossing itself is dropped");
assert(same(inUnit([{ ...opening(0.2, 0.2, 0.4, 0.4), edgeCurves: [{ c1: { x: 0.25, y: 0.15 }, c2: { x: 0.35, y: 0.15 } }, null, null, null] }]), [{ ...opening(0.2, 0.2, 0.4, 0.4), edgeCurves: [{ c1: { x: 0.25, y: 0.15 }, c2: { x: 0.35, y: 0.15 } }, null, null, null] }]) && chair("back", { outline: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0.5, y: 1 }], openings: [{ ...opening(0.4, 0.5, 0.6, 0.7), edgeCurves: [null, null, { c1: { x: 0.6, y: 1 }, c2: { x: 0.4, y: 1 } }, null] }] })?.openings === undefined && chair("back", { outline: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0.5, y: 1 }], openings: [opening(0.4, 0.5, 0.6, 0.7)] })?.openings?.length === 1, "an opening's curves are its own: inside, kept; one bent out through the outline's edge, dropped");

assert(same(chair("back", { preset: "ladder", openings: [] }), { preset: "ladder", openings: [] }) && same(chair("back", { openings: [] }), { openings: [] }), "an explicit EMPTY openings list is kept — \"none\", distinct from absent (the ladder with its slots taken out)");
assert(chair("back", { preset: "ladder" })?.openings === undefined, "…and an absent one stays absent (the preset's own apply)");

// absent stays absent
assert(cleanForms("chair", { seat: {}, back: { foo: 1 }, backPanel: { strand: crystalStrand } }) === undefined && cleanForms("chair", undefined) === undefined, "with no cut fields an absent form stays absent");

// ── formAt / patchForm ────────────────────────────────────────────────────────────────────────────
const untouched = { shape: "circle", content: "none", finishes: { frame: { colour: "#111111" } } } as unknown as MapAppearance;
const shaped = patchForm(untouched, "body", { preset: "baluster" });
assert(shaped !== untouched && untouched.forms === undefined && same(formAt(shaped, "body"), { preset: "baluster" }), "patchForm sets a part's form on a new appearance, the old one untouched");
assert(formAt(shaped, "neck") === undefined && formAt(undefined, "body") === undefined, "formAt of a part with none: undefined");
const two = patchForm(shaped, "cup", { profile: drawn });
assert(same(Object.keys(two.forms!), ["body", "cup"]) && same(formAt(two, "body"), { preset: "baluster" }), "a second part's form leaves the first's");
const cleared = patchForm(patchForm(two, "cup", null), "body", null);
assert(same(cleared, untouched) && !("forms" in cleared), "null clears a part's form, and an empty `forms` is deleted: a cleared row is byte-equal to one never touched");

// ── formWords ─────────────────────────────────────────────────────────────────────────────────────
assert(formWords("candlestick", "body", { preset: "baluster" }) === "בלוסטר", "a preset by its label");
assert(formWords("candlestick", "body", { profile: drawn }) === "משלכם · 3 נקודות" && formWords("candlestick", "body", { preset: "pear", profile: drawn }) === "משלכם · 3 נקודות", "a drawn outline by its point count");
assert(formWords("chandelier", "arms", { preset: "s" }) === "S" && formWords("candlestick", "arms", { preset: "swan" }) === "ברבור", "a rod's preset by its label");
assert(formWords("chandelier", "arms", { path: line4 }) === "משלכם · 4 נקודות", "a drawn line by its point count");
assert(formWords("chandelier", "arms", { section: "rope", thickMm: [14, 8] }) === "לפי הציור · חבל · \u206714 ← 8 מ״מ\u2069", "no line: \"as drawn\", then the section and the thickness — start ← end, read right to left");
assert(formWords("chandelier", "arms", { preset: "c", thickMm: [14, 8] }) === "C · \u206714 ← 8 מ״מ\u2069" && formWords("chandelier", "arms", { thickMm: [9, 9] }) === "לפי הציור · 9 מ״מ", "a pair is held in a right-to-left isolate (after a Latin \"C\" too); one thickness is one number");
assert(thickWords([14, 8]).startsWith("\u2067") && thickWords([14, 8]).endsWith("\u2069") && thickWords([14, 8]).indexOf("14") < thickWords([14, 8]).indexOf("←") && thickWords([14, 8]).indexOf("←") < thickWords([14, 8]).indexOf("8"), "…start, then ←, then end, in reading order");
assert(formWords("chandelier", "arms", { preset: "c", ornament: "beads" }) === "C · חרוזים" && formWords("chandelier", "arms", { section: "ornate", ornament: "leaves" }) === "לפי הציור · מעוטר · עלים", "the ornament last");
assert(formWords("chandelier", "arms", undefined) === null && formWords("chandelier", "arms", {}) === null, "a rod with nothing stated: no words");
assert(formWords("candlestick", "body", undefined) === null && formWords("candlestick", "body", { preset: "nope" }) === null, "nothing, or a preset it does not know: no words");

// ── part mode's point edits (Task 6): the form's own bounds, not the plan rim's ──
{
  const cyl = [
    { r: 1, z: 0 },
    { r: 1, z: 1 },
  ];
  const three = addedFormPoint(cyl, 1.3, 0.5);
  assert(three.length === 3 && three[1].r === 1.3 && three[1].z === 0.5, "a point added past r 1 stays there — a part may be drawn wider than the stack it replaces");
  assert(movedFormPoint(three, 1, 9, 0.5)[1].r === PROFILE_MAX_R && movedFormPoint(three, 1, -1, 0.5)[1].r === PROFILE_MIN_R, "…a drag holds r to [PROFILE_MIN_R, PROFILE_MAX_R]");
  assert(movedFormPoint(three, 1, 1, 2)[1].z === 1 && movedFormPoint(three, 0, 0.5, 0.7)[0].z === 0 && movedFormPoint(three, 2, 0.5, 0.2)[2].z === 1, "…between its neighbours' heights; the ends only sideways");
  assert(movedFormPoint(three, 0, 1.4, 0)[1].r === 1.3, "…and an edit elsewhere never clips a wide point back to 1 (cleanRevolve would)");
  assert(same(removedFormPoint(three, 1), cyl) && same(removedFormPoint(three, 0), three) && same(removedFormPoint(cyl, 1), cyl), "a point taken out — never an end, never below two");
  const full = Array.from({ length: PROFILE_MAX_POINTS }, (_, i) => ({ r: 1, z: i / (PROFILE_MAX_POINTS - 1) }));
  assert(addedFormPoint(full, 1, 0.5).length === PROFILE_MAX_POINTS, "never past PROFILE_MAX_POINTS");
  assert(same(movedFormPoint(three, 1, Number.NaN, 0.5), three), "a NaN changes nothing");
}


// ── the shell galleries and fields (Plan 5, W8–W9) ─────────────────────────────────────────────────
const SHELLS: [Parameters<typeof shellGallery>[0], string, string[]][] = [
  ["lamp", "shade", ["תוף", "חרוט", "פעמון", "אימפריה", "מרובע"]],
  ["chandelier", "armShades", ["תוף", "חרוט", "פעמון", "אימפריה", "מרובע"]],
  ["chandelier", "drum", ["תוף", "חרוט", "פעמון", "אימפריה", "מרובע"]],
  ["candlestick", "shades", ["תוף", "חרוט", "פעמון", "אימפריה", "מרובע"]],
  ["candlestick", "guards", ["גליל", "צבעוני", "ארובה", "פעמון הפוך"]],
  ["chandelier", "globes", ["כדור", "ביצה", "פטרייה", "פעמון"]],
  ["chair", "skirt", ["ישרה", "מתרחבת", "פעמון"]],
];
for (const [kind, key, labels] of SHELLS) {
  const g = shellGallery(kind, key);
  assert(same(g.map((p) => p.label), labels), `${kind} ${key}: the shell gallery ${labels.join(" · ")}`);
  assert(g.every((p) => p.points[0].z === 0 && p.points[p.points.length - 1].z === 1 && p.points.every((q, i) => i === 0 || q.z >= p.points[i - 1].z)), "…each tile runs bottom to top");
  assert(g.every((p) => same(cleanForms(kind, { [key]: { profile: p.points } })?.[key]?.profile, p.points)), "…and its points survive cleanForms unchanged");
  assert(new Set(g.map((p) => p.key)).size === g.length, "…its keys distinct");
}
assert(shellGallery("lamp", "base").length === 0 && shellGallery("chandelier", "arms").length === 0 && shellGallery("chair", "seat").length === 0, "no shell gallery on a turned, rod or cut part");
assert(same(shellFieldsOf("lamp", "shade"), ["outline", "sides", "pleats", "ends", "wall"]) && same(shellFieldsOf("candlestick", "guards"), ["outline", "sides", "pleats", "ends", "wall"]), "a shade and a guard offer every shell field");
assert(same(shellFieldsOf("chair", "skirt"), ["outline", "pleats"]), "a skirt offers its flare and its pleats alone (it follows its seat)");
assert(shellFieldsOf("lamp", "base").length === 0, "a turned part offers no shell field");
assert(shellSidesOf("lamp", "shade", { preset: "square" }) === 4 && shellSidesOf("lamp", "shade", { preset: "square", sides: 6 }) === 6 && shellSidesOf("lamp", "shade", { preset: "bell" }) === undefined, "מרובע brings four sides; a stated count wins; another tile brings none");
assert(same(shellProfileOf("lamp", "shade", { preset: "cone" }), [{ r: 1, z: 0 }, { r: 0.6, z: 1 }]) && shellProfileOf("lamp", "shade", { preset: "nope" }) === null && shellProfileOf("lamp", "shade", undefined) === null, "shellProfileOf: a tile's points, none for an unknown tile or no form");

// ── cleanForms on a shell (review focus 4) ────────────────────────────────────────────────────────
{
  const full = cleanForms("lamp", { shade: { preset: "bell", sides: 6, pleats: "fine", topOpen: true, bottomOpen: false, wallMm: 3.4 } });
  assert(same(full, { shade: { preset: "bell", sides: 6, pleats: "fine", topOpen: true, bottomOpen: false, wallMm: 3 } }), "a shade keeps its tile, sides, pleats, ends and its wall to whole mm");
  for (const sides of [5, 3, 12, "6", -4, NaN]) assert(cleanForms("lamp", { shade: { sides } }) === undefined, `sides ${String(sides)} are dropped`);
  assert(same(cleanForms("lamp", { shade: { sides: 0 } }), { shade: { sides: 0 } }), "round (0) is a stated side count, kept");
  for (const wallMm of [NaN, 0, -2, "3", Infinity]) assert(cleanForms("lamp", { shade: { wallMm } }) === undefined, `a wall of ${String(wallMm)} is dropped`);
  assert(cleanForms("lamp", { shade: { wallMm: 1e9 } })?.shade.wallMm === SHELL_WALL_MM[1] && cleanForms("lamp", { shade: { wallMm: 0.2 } })?.shade.wallMm === SHELL_WALL_MM[0], "a wall is held to [1, 20] mm");
  assert(cleanForms("lamp", { shade: { pleats: "box", topOpen: "yes", bottomOpen: 1 } }) === undefined, "an unknown pleat and a non-boolean end are dropped");
  assert(same(cleanForms("chair", { skirt: { preset: "flared", sides: 6, wallMm: 3, topOpen: true, pleats: "wide" } }), { skirt: { preset: "flared", pleats: "wide" } }), "a skirt keeps its flare and pleats, never sides, ends or a wall");
  assert(cleanForms("lamp", { base: { sides: 6, pleats: "fine", wallMm: 3 } }) === undefined, "shell fields on a turned part are dropped");
  assert(cleanForms("chair", { seat: { sides: 6 } }) === undefined && cleanForms("chandelier", { arms: { pleats: "fine" } }) === undefined, "…and on a cut part and a rod");
  assert(cleanForms("lamp", { shade: { profile: [{ r: 1, z: 0 }] } }) === undefined, "a one-point outline is dropped");
  assert(cleanForms("lamp", { shade: { profile: Array.from({ length: 1e4 }, (_, i) => ({ r: 1, z: i / 1e4 })) } }) === undefined, "an outline past PROFILE_MAX_POINTS is dropped");
}

// ── formWords on a shell (W18) ────────────────────────────────────────────────────────────────────
assert(formWords("lamp", "shade", { preset: "bell", sides: 6, pleats: "fine", wallMm: 3, bottomOpen: false }) === "פעמון · משושה · קפלים דקים · דופן 3 מ״מ · סגור למטה", "a shade in words: tile · sides · pleats · wall · an end");
assert(formWords("lamp", "shade", { preset: "square" }) === "מרובע" && formWords("lamp", "shade", { preset: "square", sides: 8 }) === "מרובע · מתומן", "a tile's own sides go unsaid; other sides are said");
assert(formWords("lamp", "shade", { pleats: "none" }) === "כפי שנבנה · ללא קפלים", "a field without an outline says the outline is as built");
assert(formWords("chair", "skirt", { profile: [{ r: 1.2, z: 0 }, { r: 1, z: 1 }] }) === "משלכם · 2 נקודות", "a drawn skirt");
assert(formWords("lamp", "shade", undefined) === null, "no form, no words");
assert(formWords("lamp", "stem", { preset: "baluster" }) === "בלוסטר" && formWords("lamp", "bulb", { preset: "candle" }) === "נר" && formWords("lamp", "finial", { preset: "spire" }) === "חוד" && formWords("lamp", "base", { profile: [{ r: 1, z: 0 }, { r: 0.4, z: 1 }] }) === "משלכם · 2 נקודות", "a lamp's turned parts in words: a tile's name, or the drawn outline's points (Plan 7)");

console.log("check:part-forms ok");

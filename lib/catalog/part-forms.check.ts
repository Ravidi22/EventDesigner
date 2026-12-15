// npm run check:part-forms — the self-check of ./part-forms.ts (a part's own shape, spec
// docs/superpowers/specs/2026-12-08-part-shapes-design.md §2), kept beside it so it never ships in the
// browser bundle (EVE-54).
import { cleanRevolve } from "@/lib/element/revolve";
import { PROFILE_MAX_POINTS, PROFILE_MAX_R, PROFILE_MIN_R, ROD_MAX_POINTS, ROD_MIN_END, ROD_THICK_MM, ROD_X, ROD_Y, addedFormPoint, cleanForms, cleanRodPath, formAt, formWords, movedFormPoint, patchForm, removedFormPoint, reshapeable, rodGallery, rodPathOf, thickWords, turnedGallery, turnedProfileOf } from "./part-forms";
import { partsOf } from "./part-registry";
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
];
for (const [kind, key, labels] of TURNED) {
  const g = turnedGallery(kind, key);
  assert(same(g.map((p) => p.label), labels), `${kind} ${key}: the gallery ${labels.join(" · ")}`);
  assert(g.every((p) => same(cleanRevolve(p.points), p.points)), `…every tile's points pass cleanRevolve unchanged`);
  assert(g.every((p) => p.points[0].z === 0 && p.points[p.points.length - 1].z === 1 && Math.max(...p.points.map((q) => q.r)) === 1), "…each runs bottom to top and reaches r = 1 (the part's widest as built)");
  assert(new Set(g.map((p) => p.key)).size === g.length, "…its keys distinct");
}
assert(reshapeable("candlestick") && reshapeable("chandelier") && !reshapeable("lamp") && !reshapeable("vase") && !reshapeable(undefined), "only the candlestick and the chandelier are reshaped in Plan 1 (P1: the lamp and the vase are Plan 6)");
assert(turnedGallery("candlestick", "arms").length === 0 && turnedGallery("lamp", "base").length === 0 && turnedGallery("chandelier", "frame").length === 0, "no gallery for a rod, a part Plan 1 does not shape (a lamp's base: Plan 6), or the frame");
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
const ROD_KEYS = "straight,s,c,scroll,swan";
const ROD_LABELS = "ישר,S,C,מגילה,ברבור";
for (const kind of ["chandelier", "candlestick"] as const) {
  const g = rodGallery(kind, "arms");
  assert(g.map((p) => p.key).join() === ROD_KEYS && g.map((p) => p.label).join() === ROD_LABELS, `${kind} arms: the gallery ${ROD_LABELS.replaceAll(",", " · ")}`);
  assert(g.every((p) => same(p.path[0], { x: 0, y: 0 }) && same(p.path[p.path.length - 1], { x: 1, y: 0 })), "…each line runs from (0, 0) to (1, 0), the chord");
  assert(g.every((p) => p.edgeCurves.length === p.path.length - 1), "…one curve slot per edge");
  assert(g.every((p) => same(cleanForms(kind, { arms: { preset: p.key } }), { arms: { preset: p.key } })), "…each pick passes cleanForms unchanged");
  assert(g.every((p) => same(cleanRodPath(p.path, p.edgeCurves), { points: p.path, curves: p.edgeCurves })), "…and each line passes cleanRodPath unchanged");
}
assert(rodGallery("candlestick", "body").length === 0 && rodGallery("chandelier", "column").length === 0 && rodGallery("lamp", "arm").length === 0 && rodGallery(undefined, "arms").length === 0, "no rod gallery for a turned part, a lamp's arm (Plan 6) or no kind");
assert(ROD_MAX_POINTS === 24 && same(ROD_X, [-0.5, 2]) && same(ROD_Y, [-1.5, 1.5]) && same(ROD_THICK_MM, [2, 60]), "the rod's bounds");

// ── rodPathOf ────────────────────────────────────────────────────────────────────────────────────
const line4 = [{ x: 0, y: 0 }, { x: 0.3, y: 0.1 }, { x: 0.6, y: -0.1 }, { x: 1, y: 0 }];
assert(rodPathOf("chandelier", "arms", undefined) === null && rodPathOf("chandelier", "arms", {}) === null && rodPathOf("chandelier", "arms", { section: "rope" }) === null, "no form, or one with no line: no path (the arm as built)");
assert(same(rodPathOf("chandelier", "arms", { preset: "c" }), { points: rodGallery("chandelier", "arms").find((p) => p.key === "c")!.path, curves: rodGallery("chandelier", "arms").find((p) => p.key === "c")!.edgeCurves }), "a preset: its tile's line");
assert(same(rodPathOf("chandelier", "arms", { preset: "c", path: line4 }), { points: line4, curves: [null, null, null] }), "a drawn path wins over the preset, straight where no curves are given");
const bow = { c1: { x: 0.1, y: 0.2 }, c2: { x: 0.9, y: 0.2 } };
assert(same(rodPathOf("chandelier", "arms", { path: [{ x: 0, y: 0 }, { x: 1, y: 0 }], edgeCurves: [bow] }), { points: [{ x: 0, y: 0 }, { x: 1, y: 0 }], curves: [bow] }), "…its own curves with it");
assert(rodPathOf("chandelier", "arms", { preset: "nope" }) === null && rodPathOf("candlestick", "body", { preset: "straight" }) === null, "a preset not in the part's gallery: none");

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
assert(cleanForms("chandelier", { crystal: { path: line4 }, shade: { path: line4 } }) === undefined, "a cut part or a part with no kind keeps nothing (Plans 3–4)");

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

console.log("check:part-forms ok");

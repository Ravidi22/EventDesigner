// npm run check:part-forms — the self-check of ./part-forms.ts (a part's own shape, spec
// docs/superpowers/specs/2026-12-08-part-shapes-design.md §2), kept beside it so it never ships in the
// browser bundle (EVE-54).
import { cleanRevolve } from "@/lib/element/revolve";
import { PROFILE_MAX_POINTS, PROFILE_MAX_R, PROFILE_MIN_R, addedFormPoint, cleanForms, formAt, formWords, movedFormPoint, patchForm, removedFormPoint, reshapeable, turnedGallery, turnedProfileOf } from "./part-forms";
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
assert(cleanForms("candlestick", { "tier:0": { preset: "baluster" } }) === undefined && cleanForms("candlestick", { arms: { preset: "baluster" } }) === undefined, "…and so is a tier or a part that is not turned (an arm is a rod: Plan 2)");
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
assert(same(cleanForms("candlestick", { body: { preset: "pear", libraryId: "x", path: [1] } }), { body: { preset: "pear" } }), "fields Plan 1 does not know are dropped");
assert(same(cleanForms("candlestick", { neck: { preset: "ball" } }), { neck: { preset: "ball" } }), "a form on a part the style may not build (a neck on a single candlestick) is stored all the same (review focus 4)");
// Every turned part of the two products takes a form; a lamp's turned base is not cleaned away either
// (its gallery is Plan 6's), though it holds a drawn outline only.
for (const p of partsOf("candlestick").filter((d) => d.form === "turned")) assert(!!cleanForms("candlestick", { [p.key]: { profile: drawn } }), `candlestick ${p.key} keeps a drawn outline`);
assert(same(cleanForms("lamp", { base: { profile: drawn } }), { base: { profile: drawn } }) && cleanForms("lamp", { base: { preset: "pear" } }) === undefined, "a lamp's base keeps a drawn outline, never a preset of a gallery it has not got");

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

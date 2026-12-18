// npm run check:library — the self-check of ./library.ts, kept beside it so it never ships in the browser bundle.
import { CUSTOM_STONES_FULL, CUSTOM_STONES_MAX, cleanCustomStones, type CustomStone } from "./stones";
import type { Finish } from "./finish";
import type { ShapePart } from "./types";
import { cutGallery, rodGallery, shellFieldsOf, shellGallery, turnedGallery, type PartForm } from "./part-forms";
import { LIBRARY_DATA_MAX, SAVED_OUTLINE_MAX, libraryDataBytes, cleanLibraryData, cleanSavedShape, shapeFromLibrary, shapeToLibrary, cleanLibraryName, finishForPart, finishToLibrary, formFamilyOf, formFromLibrary, formGeometry, formToLibrary, mapLibraryFiles, sameStone, stoneFromLibrary, stoneToLibrary, type FormFamily, type LibraryData } from "./library";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

assert(cleanLibraryName("  א  ") === "א", "name trimmed");
assert(cleanLibraryName("") === null && cleanLibraryName("   ") === null && cleanLibraryName(7) === null, "empty or non-string name refused");
assert(cleanLibraryName("x".repeat(70)) === "x".repeat(60), "name cut to 60");

const fin = cleanLibraryData({ kind: "finish", finish: { colour: "#C9A227", material: "metal", shine: "satin", junk: 1 } });
assert(same(fin, { kind: "finish", finish: { colour: "#c9a227", material: "metal", shine: "satin" } }), "finish cleaned");
assert(cleanLibraryData({ kind: "finish", finish: {} }) === null, "empty finish refused");
assert(cleanLibraryData({ kind: "nope" }) === null, "unknown kind refused");
assert(cleanLibraryData({ kind: "finish", finish: { colour: "#111111" }, pad: "x".repeat(LIBRARY_DATA_MAX) }) === null, "oversize refused");
// The limit is BYTES of UTF-8: Hebrew is two bytes a letter, so a pad of LIBRARY_DATA_MAX / 2 + 16 letters
// is under the limit in UTF-16 units (what `.length` counts) and over it in bytes.
assert(cleanLibraryData({ kind: "finish", finish: { colour: "#111111" }, pad: "א".repeat(LIBRARY_DATA_MAX / 2 + 16) }) === null, "oversize measured in UTF-8 bytes, not UTF-16 units");
assert(cleanLibraryData({ kind: "finish", finish: { colour: "#111111" }, pad: "א".repeat(LIBRARY_DATA_MAX / 2 - 64) }) !== null, "…and a pad just under the byte limit is kept");
assert(cleanLibraryData({ kind: "form" }) === null && cleanLibraryData({ kind: "shape" }) === null, "a form with no family, a shape with no shape: refused");

const R = { lip: true } as unknown as Finish["relief"];
const offered = finishForPart({ colour: "#111111", relief: R, open: true }, ["colour", "material"]);
assert(same(offered, { colour: "#111111" }), "finishForPart keeps only offered fields");
assert(same(finishToLibrary({ colour: "#C9A227" }), { colour: "#c9a227" }) && finishToLibrary({}) === null, "finishToLibrary cleans");

const img: Finish = { pattern: { kind: "image", url: "https://x/a.jpg", tileMm: 300, rotationDeg: 0 } };
const fd = { kind: "finish", finish: img } as const;
const dropped = mapLibraryFiles(fd, () => null);
assert(dropped.kind === "finish" && !("pattern" in dropped.finish), "file mapped away drops the pattern");
assert(mapLibraryFiles(fd, (u) => u) === fd, "unchanged files give the same object");

const stone: CustomStone = { id: "s1", name: "עלה", outline: [{ x: 0, y: 0 }, { x: 10, y: -20 }, { x: 0, y: -40 }, { x: -10, y: -20 }], thicknessMm: 8, facet: "cut", hang: "top" };
const kept = cleanCustomStones([stone])![0];
const lib = stoneToLibrary(kept);
assert(!("id" in lib), "stoneToLibrary strips id");
const sd = cleanLibraryData({ kind: "stone", stone: lib });
assert(sd?.kind === "stone" && same(sd.stone, lib), "valid stone kept exactly");
assert(cleanLibraryData({ kind: "stone", stone: { ...lib, outline: [{ x: 0, y: 0 }] } }) === null, "1-point outline refused");

let n = 0;
const mint = () => `m${++n}`;
const added = stoneFromLibrary(lib, [], mint);
assert("stones" in added && added.stones.length === 1 && added.stone.id === "m1", "added under a minted id");
const row = [{ ...lib, id: "mine" }];
const again = stoneFromLibrary(lib, row, mint);
assert("stones" in again && again.stone === row[0] && again.stones === row, "already held: nothing added");
assert(sameStone(lib, { ...lib }) && !sameStone(lib, { ...lib, thicknessMm: 9 }), "sameStone");
const full = Array.from({ length: CUSTOM_STONES_MAX }, (_, i) => ({ ...lib, name: "n" + i, id: "f" + i }));
const no = stoneFromLibrary(lib, full, mint);
assert("problem" in no && no.problem === "אפשר עד 24 אבנים משלכם בפריט", "full row refused");

// ── a part's shape to and from the library (Task 3) ──────────────────────────────────────────────────
/** Deep equality whatever the key order (the cleaners write keys in their own order). */
const canon = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(canon) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, canon(x)])) : v;
const deq = (a: unknown, b: unknown) => same(canon(a), canon(b));
type FormData = Extract<LibraryData, { kind: "form" }>;
const asSaved = (t: ReturnType<typeof formToLibrary>): FormData => ({ kind: "form", ...t! });
const noMint = () => {
  throw new Error("minted where nothing is added");
};

assert(formFamilyOf("candlestick", "body") === "turned" && formFamilyOf("lamp", "stem") === "turned", "turned parts");
assert(formFamilyOf("chandelier", "arms") === "rod" && formFamilyOf("chair", "legs") === "rod", "rod parts");
assert(formFamilyOf("chair", "back") === "cut" && formFamilyOf("chair", "seat") === "cut", "cut parts (an outline)");
assert(formFamilyOf("lamp", "shade") === "shell" && formFamilyOf("chair", "skirt") === "shell", "shell parts");
assert(formFamilyOf("chandelier", "crystal") === "strand" && formFamilyOf("candlestick", "drops") === "strand", "a stone part is a strand");
assert(formFamilyOf("vase", "rim") === null, "a ring's section has no family (a tile alone)");
assert(formFamilyOf("chair", "cushion") === null && formFamilyOf("chair", "nope") === null && formFamilyOf(undefined, "body") === null, "the cushion, an unknown key, no kind: none");

// turned
const col = turnedGallery("candlestick", "body")[0];
const turned = formToLibrary("candlestick", "body", { preset: col.key }, []);
assert(!!turned && turned.family === "turned" && deq(turned.form, { profile: col.points }) && !("preset" in turned.form) && turned.stones === undefined, "turned: a tile saved as its points, no preset");
const onStem = formFromLibrary("lamp", "stem", asSaved(turned), [], noMint);
assert(!!onStem && "form" in onStem && deq(onStem.form.profile, col.points), "turned: onto a lamp's stem, the profile kept");
assert(formFromLibrary("vase", "rim", asSaved(turned), [], noMint) === null, "turned: never onto a vase's rim (a section: nothing to offer)");
assert(formFromLibrary("chandelier", "arms", asSaved(turned), [], noMint) === null, "a family mismatch: a turned shape on a rod part → null");
assert(formToLibrary("vase", "rim", { preset: "rolled" }, []) === null, "a rim's section is never saved");

// rod
const s = rodGallery("chandelier", "arms").find((p) => p.key === "s")!;
const rod = formToLibrary("chandelier", "arms", { preset: "s", section: "rope", thickMm: [14, 8] }, []);
assert(!!rod && rod.family === "rod" && deq(rod.form, { path: s.path, edgeCurves: s.edgeCurves, section: "rope", thickMm: [14, 8] }), "rod: the tile's line and curves, its section and thickness kept, no preset");
const onLegs = formFromLibrary("chair", "legs", asSaved(rod), [], noMint);
assert(!!onLegs && "form" in onLegs && deq(onLegs.form, rod!.form), "rod: onto a chair's legs, the line kept");
const beads = formToLibrary("chair", "legs", { preset: "turned" }, []);
assert(beads?.form.ornament === "beads" && !!beads.form.path, "rod: a tile that is its ornament saves the ornament with its line");
assert(formToLibrary("chandelier", "arms", { thickMm: [10, 10] }, []) === null, "rod: thickness alone (the line lives in the room) is not saved");

// cut
const ladder = cutGallery("chair", "back").find((p) => p.key === "ladder")!;
const cut = formToLibrary("chair", "back", { preset: "ladder", thicknessMm: 30, edge: "rounded" }, []);
assert(!!cut && cut.family === "cut" && deq(cut.form, { outline: ladder.outline, edgeCurves: ladder.edgeCurves, thicknessMm: 30, edge: "rounded", openings: ladder.openings }), "cut: a back's tile — outline, curves and openings resolved");
const onSeat = formFromLibrary("chair", "seat", asSaved(cut), [], noMint);
assert(!!onSeat && "form" in onSeat && deq(onSeat.form, cut!.form), "cut: onto a chair's seat, kept");
assert(formToLibrary("chair", "back", { thicknessMm: 30 }, []) === null, "cut: a thickness alone is not saved");

// shell. The brief named a candlestick's guards as the part with no sides — but shellFieldsOf gives every
// shell part but a chair's skirt all five fields, guards included: the SKIRT (outline and pleats) is the part
// that takes no sides.
assert(shellFieldsOf("candlestick", "guards").includes("sides") && !shellFieldsOf("chair", "skirt").includes("sides"), "guards offer sides; the skirt does not");
const bell = shellGallery("lamp", "shade").find((p) => p.key === "bell")!;
const shell = formToLibrary("lamp", "shade", { preset: "bell", sides: 6 }, []);
assert(!!shell && shell.family === "shell" && deq(shell.form, { profile: bell.points, sides: 6 }), "shell: a shade's tile with 6 sides — profile and sides");
const squareTile = formToLibrary("lamp", "shade", { preset: "square" }, []);
assert(squareTile?.form.sides === 4, "shell: a tile's own sides are resolved (מרובע)");
const onSkirt = formFromLibrary("chair", "skirt", asSaved(shell), [], noMint);
assert(!!onSkirt && "form" in onSkirt && deq(onSkirt.form, { profile: bell.points }), "shell: onto a skirt (no sides), the profile kept and the sides dropped");
const onGuards = formFromLibrary("candlestick", "guards", asSaved(shell), [], noMint);
assert(!!onGuards && "form" in onGuards && deq(onGuards.form, shell!.form), "shell: onto a candlestick's guards, all kept");

// strand
const stoneA: CustomStone = { id: "a", name: "עלה", outline: [{ x: 0, y: 0 }, { x: 10, y: -20 }, { x: 0, y: -40 }, { x: -10, y: -20 }], thicknessMm: 8, facet: "cut", hang: "top" };
const stoneB: CustomStone = { ...stoneA, id: "b", name: "טיפה", thicknessMm: 6 };
const stoneX: CustomStone = { ...stoneA, id: "x", name: "לא בשימוש", thicknessMm: 12 };
const one: PartForm = { strand: { run: [{ stone: { shape: "custom", sizeMm: 40, customId: "a" }, count: 3 }, { stone: { shape: "octagon", sizeMm: 14 }, count: 2 }] } };
const two: PartForm = { strand: { ...one.strand!, end: { shape: "custom", sizeMm: 30, customId: "b" } } };
const strand1 = formToLibrary("chandelier", "crystal", one, [stoneX, stoneA, stoneB]);
assert(!!strand1 && strand1.family === "strand" && strand1.stones?.length === 1 && strand1.stones[0].id === "a", "strand: saved with only the stone it hangs");
const strand2 = formToLibrary("chandelier", "crystal", two, [stoneX, stoneA, stoneB]);
assert(strand2?.stones?.length === 2, "strand: run and end stones both travel");
const plain = formToLibrary("chandelier", "crystal", { strand: { run: [{ stone: { shape: "octagon", sizeMm: 14 }, count: 6 }] } }, []);
assert(!!plain && plain.stones === undefined, "strand: no drawn stone, no stones");

let k = 0;
const mint2 = () => `n${++k}`;
const fresh = formFromLibrary("candlestick", "drops", asSaved(strand1), [], mint2);
assert(!!fresh && "form" in fresh && fresh.stones.length === 1 && fresh.stones[0].id === "n1" && fresh.form.strand?.run[0].stone.customId === "n1", "strand: the stone copied under a fresh id, customId remapped");

const row23 = Array.from({ length: CUSTOM_STONES_MAX - 1 }, (_, i) => ({ ...stoneA, id: "r" + i, name: "r" + i }));
const before = JSON.stringify(row23);
const fits = formFromLibrary("chandelier", "crystal", asSaved(strand1), row23, mint2);
assert(!!fits && "form" in fits && fits.stones.length === CUSTOM_STONES_MAX && fits.stones !== row23, "strand: 23 stones + 1 needed → fits");
const over = formFromLibrary("chandelier", "crystal", asSaved(strand2), row23, mint2);
assert(!!over && "problem" in over && over.problem === CUSTOM_STONES_FULL, "strand: 23 stones + 2 needed → refused with the limit's words");
assert(row23.length === CUSTOM_STONES_MAX - 1 && JSON.stringify(row23) === before, "…and the row is untouched (never half the stones)");

const theirs = [{ ...stoneA, id: "theirs" }];
const reused = formFromLibrary("chandelier", "crystal", asSaved(strand1), theirs, noMint);
assert(!!reused && "form" in reused && reused.stones === theirs && reused.form.strand?.run[0].stone.customId === "theirs", "strand: an identical stone in the row is reused, the row the same object");

// refusals
assert(formToLibrary("candlestick", "body", undefined, []) === null && formToLibrary("chandelier", "crystal", undefined, []) === null, "no form → null");
assert(formToLibrary("candlestick", "body", {}, []) === null && formToLibrary("candlestick", "body", { preset: "nope" }, []) === null, "an empty form or an unknown tile → null");
assert(formGeometry({ profile: col.points }, "turned") && !formGeometry({ sides: 6 }, "shell") && !formGeometry({ thickMm: [4, 4] }, "rod") && !formGeometry({ edge: "carved" }, "cut") && !formGeometry({}, "strand"), "formGeometry: the family's geometry, nothing else");

// the stored form: every family through its carrier, a full form unchanged
const FULL: [FormFamily, PartForm, CustomStone[]?][] = [
  ["turned", { profile: col.points }],
  ["rod", { path: s.path, edgeCurves: s.edgeCurves, section: "ornate", thickMm: [14, 8], ornament: "leaves" }],
  ["cut", { outline: ladder.outline, edgeCurves: ladder.edgeCurves, thicknessMm: 40, edge: "carved", openings: [{ ...ladder.openings![0], fill: "cane" }] }],
  ["shell", { profile: bell.points, sides: 6, pleats: "fine", topOpen: true, bottomOpen: false, wallMm: 3 }],
  ["strand", { strand: { ...two.strand!, gapMm: 4, colours: { kind: "alternate", colours: ["#aabbcc", "#112233"] } } }, cleanCustomStones([stoneA, stoneB])],
];
for (const [family, form, stones] of FULL) {
  const data = { kind: "form", family, form, ...(stones ? { stones } : {}) };
  assert(deq(cleanLibraryData(data), data), `stored ${family}: its carrier keeps a full form unchanged`);
}
assert(cleanLibraryData({ kind: "form", family: "blob", form: { profile: col.points } }) === null, "stored: an unknown family refused");
assert(cleanLibraryData({ kind: "form", family: "rod", form: { thickMm: [4, 4] } }) === null, "stored: a form with no geometry refused");
assert(cleanLibraryData({ kind: "form", family: "turned", form: { section: "rope" } }) === null, "stored: another family's fields only → refused");
const stripped = cleanLibraryData({ kind: "form", family: "turned", form: { preset: "column", profile: col.points }, stones: [stoneA] });
assert(!!stripped && stripped.kind === "form" && !("preset" in stripped.form) && stripped.stones === undefined, "stored: a gallery key and stones on a non-strand are dropped");
const pruned = cleanLibraryData({ kind: "form", family: "strand", form: one, stones: [stoneX, stoneA, stoneB] });
assert(pruned?.kind === "form" && pruned.stones?.length === 1 && pruned.stones[0].id === "a", "stored: a strand keeps only the stones it hangs");
// ── a free shape (Task 7, ruling L6) ─────────────────────────────────────────────────────────────────
const hex = (r: number) => Array.from({ length: 6 }, (_, i) => ({ x: Math.round(r * Math.cos((i * Math.PI) / 3)), y: Math.round(r * Math.sin((i * Math.PI) / 3)) }));
const drawnHex: ShapePart = {
  id: "p1",
  shape: "custom",
  outline: hex(500),
  edgeCurves: [{ c1: { x: 10, y: -40 }, c2: { x: -10, y: -40 } }, null, null, { c1: { x: 0, y: 30 }, c2: { x: 0, y: 30 } }, null, null],
  widthMm: 1000,
  depthMm: 866,
  x: 1200,
  y: -300,
  rotation: 30,
  zMm: 400,
  heightMm: 750,
  body: "none",
  pin: { x: "start" },
  repeat: { along: "grid", spacingMm: 300, spacingYMm: 400 },
  hollow: { bandMm: 120, openSides: [0, 3], gapAt: "center" },
  style: { fill: "#112233", fillOpacity: 0.5, stroke: "#445566", strokeWidthPx: 2, dash: "dashed" },
  material: "marble",
  texture: "wood",
  textureImage: { url: "https://x/t.jpg", fit: "tile", tileMm: 400 },
  finish: { colour: "#c9a227", material: "metal", shine: "satin" },
  shadeFinishes: { v1: { colour: "#111111" } },
};
const savedHex = shapeToLibrary(drawnHex);
const { id: _i, x: _x, y: _y, pin: _p, shadeFinishes: _sf, ...rest } = drawnHex;
assert(!!savedHex && !("id" in savedHex) && !("x" in savedHex) && !("y" in savedHex) && !("pin" in savedHex) && !("shadeFinishes" in savedHex), "shapeToLibrary: no id, x, y, pin, shadeFinishes");
assert(deq(savedHex, rest), "shapeToLibrary: a curved custom outline, its body, finish and look kept as they are");
assert(deq(cleanLibraryData({ kind: "shape", shape: savedHex }), { kind: "shape", shape: rest }), "stored shape: cleanLibraryData keeps it unchanged");
const placedHex = shapeFromLibrary(savedHex!, { x: 5, y: 7 }, "n1");
assert(placedHex.id === "n1" && placedHex.x === 5 && placedHex.y === 7 && placedHex.rotation === 30 && deq({ ...placedHex, id: "p1", x: 1200, y: -300, pin: drawnHex.pin, shadeFinishes: drawnHex.shadeFinishes }, drawnHex), "shapeFromLibrary: placed at the point under the id, the rest as saved");

const bowl: ShapePart = { id: "b", shape: "circle", diameterMm: 600, x: 0, y: 0, rotation: 0, revolve: [{ r: 0.4, z: 0.1 }, { r: 1.4, z: 0.5 }, { r: 0.7, z: 0.95 }] };
const savedBowl = cleanSavedShape({ ...bowl, id: undefined });
assert(!!savedBowl && deq(savedBowl.revolve, [{ r: 0.4, z: 0 }, { r: 1, z: 0.5 }, { r: 0.7, z: 1 }]), "revolve passes through cleanRevolve (held to 0..1, ends at the bottom and the top)");
const panel = cleanSavedShape({ shape: "rect", plane: "front", widthMm: 1600, depthMm: 900, thicknessMm: 40, bendDeg: 60, faceTurnDeg: -15, rotation: 0 });
assert(panel?.plane === "front" && panel.thicknessMm === 40 && panel.bendDeg === 60 && panel.faceTurnDeg === -15, "a front shape keeps its plane, thickness, bend and face turn");
const junk = cleanSavedShape({ shape: "rect", widthMm: 1200, depthMm: 600, rotation: 0, evil: "<script>", libraryId: "x", plane: "back", body: "glass", open: "yes" });
assert(deq(junk, { shape: "rect", widthMm: 1200, depthMm: 600, rotation: 0 }), "unknown fields and unknown enum values dropped");
assert(deq(cleanSavedShape({ shape: "rect", widthMm: 0, depthMm: 1e9, rotation: 450 }), { shape: "rect", widthMm: 1, depthMm: 100_000, rotation: 90 }), "sizes held to 1..100,000 mm, a turn to −360..360");

assert(cleanSavedShape({ shape: "arc", diameterMm: 2000, arc: { sweepDeg: 340, bandMm: 600 }, rotation: 0 })?.arc?.sweepDeg === 330, "an arc's sweep held to ARC_SWEEP.max");
assert(cleanSavedShape({ shape: "circle", diameterMm: 1200, arc: { sweepDeg: 340, bandMm: 0 }, rotation: 0 })?.arc?.sweepDeg === 340, "…a circle's slice may go past it, under the whole circle");
const cyclic: Record<string, unknown> = {};
cyclic.self = cyclic;
assert(libraryDataBytes("א") === 4 && libraryDataBytes(cyclic) === Infinity, "libraryDataBytes: UTF-8 bytes of the JSON; Infinity when it is no JSON");

// refusals
const hexPart = { shape: "custom", outline: hex(500), rotation: 0 };
assert(cleanSavedShape(hexPart) !== null, "(the refusals' control: a bare custom hexagon is kept)");
assert(cleanSavedShape({ ...hexPart, shape: "blob" }) === null && cleanSavedShape({ ...hexPart, shape: undefined }) === null, "a shape not in MAP_SHAPES refused");
assert(cleanSavedShape({ shape: "custom", rotation: 0 }) === null && cleanSavedShape({ ...hexPart, outline: hex(500).slice(0, 2) }) === null && cleanSavedShape({ ...hexPart, outline: "M0 0" }) === null, "custom without an outline of ≥ 3 points refused");
assert(cleanSavedShape({ ...hexPart, outline: Array.from({ length: SAVED_OUTLINE_MAX + 1 }, (_, i) => ({ x: Math.cos(i / 70) * 500, y: Math.sin(i / 70) * 500 })) }) === null, "an outline over SAVED_OUTLINE_MAX refused");
assert(cleanSavedShape({ ...hexPart, outline: Array.from({ length: SAVED_OUTLINE_MAX }, (_, i) => ({ x: Math.cos(i / 70) * 500, y: Math.sin(i / 70) * 500 })) }) !== null, "…and one of exactly SAVED_OUTLINE_MAX kept");
const NaNs: [string, unknown][] = [
  ["widthMm", { shape: "rect", widthMm: NaN, depthMm: 600, rotation: 0 }],
  ["rotation", { shape: "rect", widthMm: 1200, depthMm: 600, rotation: Infinity }],
  ["a point", { ...hexPart, outline: [...hex(500).slice(0, 5), { x: NaN, y: 0 }] }],
  ["a curve", { ...hexPart, edgeCurves: [{ c1: { x: 0, y: NaN }, c2: { x: 0, y: 0 } }] }],
  ["zMm", { ...hexPart, zMm: NaN }],
  ["a size typed as text", { shape: "rect", widthMm: "1200", depthMm: 600, rotation: 0 }],
  ["arc", { shape: "arc", diameterMm: 2000, arc: { sweepDeg: NaN, bandMm: 600 }, rotation: 0 }],
  ["ring", { shape: "oval-ring", widthMm: 2400, depthMm: 1200, ring: { bandMm: 600, gapMm: NaN }, rotation: 0 }],
  ["hollow", { shape: "rect", widthMm: 1200, depthMm: 600, hollow: { bandMm: 100, openSides: [NaN] }, rotation: 0 }],
  ["repeat", { ...hexPart, repeat: { along: "row", spacingMm: NaN } }],
  ["revolve", { shape: "circle", diameterMm: 600, revolve: [{ r: NaN, z: 0 }, { r: 1, z: 1 }], rotation: 0 }],
  ["style", { ...hexPart, style: { fill: "#111111", fillOpacity: NaN } }],
  ["textureImage", { ...hexPart, textureImage: { url: "https://x/t.jpg", fit: "tile", tileMm: NaN } }],
];
for (const [what, raw] of NaNs) assert(cleanSavedShape(raw) === null, `NaN (or not a number) in ${what} refused`);
assert(cleanSavedShape(null) === null && cleanSavedShape([hexPart]) === null && cleanSavedShape("custom") === null, "not an object refused");
assert(cleanLibraryData({ kind: "shape", shape: { ...hexPart, shape: "blob" } }) === null, "cleanLibraryData's shape branch refuses what cleanSavedShape refuses");

// files: a shape's texture picture and its finish's image pattern
const pictured = cleanLibraryData({ kind: "shape", shape: { ...hexPart, textureImage: { url: "https://x/t.jpg", fit: "stretch" }, finish: { pattern: { kind: "image", url: "https://x/f.jpg", tileMm: 300, rotationDeg: 0 } } } })!;
const unpictured = mapLibraryFiles(pictured, () => null);
assert(unpictured.kind === "shape" && !("textureImage" in unpictured.shape) && !unpictured.shape.finish?.pattern, "a shape's files mapped away drop its texture picture and its image pattern");
console.log("library: all ok");

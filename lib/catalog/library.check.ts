// npm run check:library — the self-check of ./library.ts, kept beside it so it never ships in the browser bundle.
import { CUSTOM_STONES_MAX, cleanCustomStones, type CustomStone } from "./stones";
import type { Finish } from "./finish";
import { LIBRARY_DATA_MAX, cleanLibraryData, cleanLibraryName, finishForPart, finishToLibrary, mapLibraryFiles, sameStone, stoneFromLibrary, stoneToLibrary } from "./library";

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
assert(cleanLibraryData({ kind: "form" }) === null && cleanLibraryData({ kind: "shape" }) === null, "form and shape wait for their tasks");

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
console.log("library: all ok");

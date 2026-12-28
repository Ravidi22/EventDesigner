// npm run check:flower-library — the self-check of ./index.ts and ./plants.ts (spec
// 2026-12-15-flower-library), kept beside them so it never ships in the browser bundle.
//
// The בוקי price list (scripts/data/buki-flowers.json) is read HERE only, as the fixture the plant
// list was taken from: every one of its rows must read as a plant. The app never reads it (DECIDE 11).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FLOWER_KINDS, FLOWER_VOCABULARY } from "../flower-kinds";
import type { FlowerLine } from "../types";
import { cleanFlowers, flowerPickPatch, flowerSummary, knownFlowersOf, type KnownFlower } from "../flowers";
import { drawKindOfLine } from "../flower-spec";
import {
  HEADED,
  PLANTS,
  PLANT_BY_ID,
  PLANT_OF_KIND,
  STRUCTURE_BY_ID,
  cleanLengthCm,
  cleanLinePlant,
  drawKindOf,
  flowerLineLabel,
  lengthOfName,
  libraryNames,
  plantOfLine,
  plantOfName,
  resolveFlowerName,
  shownVarietyOf,
  varietyOfName,
  varietyPatch,
  withoutLength,
} from "./index";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

// ── the list itself ──────────────────────────────────────────────────────────────────────────────
assert(new Set(PLANTS.map((p) => p.id)).size === PLANTS.length, "every plant id is one plant");
assert(new Set(PLANTS.map((p) => p.label)).size === PLANTS.length, "no two plants share a label");
for (const p of PLANTS) {
  assert(!!STRUCTURE_BY_ID[p.structure], `${p.id}: a structure the library knows`);
  assert(HEADED.has(p.structure) === !!p.head, `${p.id}: a head form exactly when the stem carries a bloom (${p.structure})`);
  assert(p.words.length > 0 && p.words.every((w) => w.trim() !== ""), `${p.id}: words to be found by`);
  const ids = (p.varieties ?? []).map((v) => v.id);
  assert(new Set(ids).size === ids.length, `${p.id}: its varieties are one each`);
  for (const v of p.varieties ?? []) if (v.colour) assert(/^#[0-9a-f]{6}$/.test(v.colour), `${p.id}.${v.id}: a variety's colour is a lower-case hex`);
  if (p.natural) assert(/^#[0-9a-f]{6}$/.test(p.natural), `${p.id}: a natural colour is a lower-case hex`);
  // A plant's own label must read back as the plant — else the picker would offer a name that, typed,
  // is somebody else.
  assert(plantOfName(p.label, { dried: !!p.dried })?.id === p.id, `${p.id}: its own label "${p.label}" reads as itself (read ${plantOfName(p.label, { dried: !!p.dried })?.id})`);
  for (const v of p.varieties ?? []) {
    const r = resolveFlowerName(`${p.label} ${v.label}`, { dried: !!p.dried });
    assert(r.plant?.id === p.id && r.variety?.id === v.id, `${p.id}: "${p.label} ${v.label}" reads as its plant and variety (read ${r.plant?.id}.${r.variety?.id})`);
  }
}
for (const b of [1, 2, 3, 4] as const) assert(PLANTS.some((p) => p.batch === b), `batch ${b} has plants`);
assert(PLANTS.filter((p) => p.batch === 1).length === 12, "batch 1 is the twelve plants of the first board (plants.md)");

// ── every בוקי row reads as a plant ──────────────────────────────────────────────────────────────
interface BukiRow {
  code: string;
  section: "flowers" | "roses" | "imported" | "greenery" | "dried";
  name: string;
}
const buki = JSON.parse(readFileSync(join(process.cwd(), "scripts/data/buki-flowers.json"), "utf8")) as BukiRow[];
// At least the rows the list was read from: a refresh of the fixture adds rows, and every one must
// still read as a plant (below). The count itself is no invariant.
assert(buki.length >= 293, `the בוקי fixture holds the 293 rows the list was read from (has ${buki.length})`);
const missed = buki.filter((r) => !plantOfName(r.name, r.section === "dried" ? { dried: true } : {}));
assert(missed.length === 0, `every בוקי row reads as a plant — not: ${missed.map((r) => r.name).join(" | ")}`);
const read = (name: string, dried = false) => {
  const r = resolveFlowerName(name, dried ? { dried: true } : {});
  return `${r.plant?.id ?? "-"}${r.variety ? `.${r.variety.id}` : ""}${r.lengthCm ? `@${r.lengthCm}` : ""}`;
};
const cases: [string, string, boolean?][] = [
  ['ורד אוולנש 60 ס"מ', "rose.avalanche@60"],
  ['ורד סוויט אוולנש 70 ס"מ', "rose.sweet-avalanche@70"],
  ['ורד פיץ אוולנש 50 ס"מ', "rose.peach-avalanche@50"],
  ["ורד פיץ - שטח", "rose.peach-avalanche"],
  ["ורד אוולנש - שטח", "rose.avalanche"],
  ["ורד לוולי רד גובה מטר", "rose.lovely-red@100"],
  ['ורד קולווטר 80 ס"מ', "rose.cool-water@80"],
  ["ורד קורונוס - שטח", "rose.kronos"],
  ["כותרות ורדים", "rose.heads"],
  ['ורד ספרי 60 ס"מ', "spray-rose@60"],
  ["ורד אנגלי פוקסיה", "english-rose.fuchsia"],
  ['ליזיאנטוס 80 ס"מ ורוד בהיר', "lisianthus@80"],
  ['ליזיאנטוס באלה 50 ס"מ', "lisianthus.bella@50"],
  ["ליזיאנטוס קיטומים שמפיין", "lisianthus.cuts"],
  ["גיפסנית פרח גדול", "gypsophila.large"],
  ["כיסופית", "gypsophila.kisufit"],
  ["סחלב פילנופסיס-ענף", "phalaenopsis"],
  ["סחלב פינלופסיס-פעמון יבוא", "phalaenopsis.bell"],
  ["סחלב וונדה ענף יבוא", "vanda"],
  ["סחלב צימבידיום מיני יבוא", "cymbidium.mini"],
  ["קאלות צבעוניות", "calla"],
  ["קלות לבן יבוא", "calla"],
  ["צבעוני יבוא", "tulip"],
  ["אקליפטוס פרובלנטה גיינט", "eucalyptus.parvifolia-giant"],
  ["אקליפטוס מטבעות חנוט יבוא", "eucalyptus-dried.coins", true],
  ["אקליפוטוס גוני יבוא", "eucalyptus-dried.tinted", true],
  ["שושן אוריינטלי רב פעמונים כפול", "lily.oriental-double"],
  ["שושן אוריינטלי רב פעמונים", "lily.oriental"],
  ["שושן יפני שני פעומונים", "lily.japanese-two"],
  ["ליליות sweet sugar", "asiatic-lily.sweet-sugar"],
  ["ציפורן ברבטוס", "sweet-william"],
  ["ציפורן אמריקאית", "carnation.american"],
  ["חרצית יבוא סנטיני בלבד", "chrysanthemum.santini"],
  ["גרברה ספיידר", "gerbera.spider"],
  ["אמרנטוס זקוף", "amaranthus-upright"],
  ["אמרנטוס", "amaranthus"],
  ["אנטורים מיני בורדו", "anthurium.mini-bordeaux"],
  ["פרח פמפס טרי מקומי", "pampas"],
  ["פמפס", "pampas"],
  ["פמפס חנוט יבוא", "pampas-dried.preserved", true],
  ["אספרגוס מאירי", "asparagus-meyeri"],
  ["אספרגוס פלימוזיס", "plumosus"],
  ["אספרגוס ורגטוס חנוט", "asparagus-dried.virgatus", true],
  ["אספרגוס פלומוזיס מולבן", "asparagus-dried.bleached", true],
  ['ארליה 20 ס"מ', "aralia.20"],
  ['גזע ארליה 2 מטר', "aralia-trunk"],
  ["דקל וושינגטונה צבוע", "washingtonia.dyed"],
  ["ענפי דקל אריקה", "areca"],
  ["דקל יבש טבעי מעוגל", "palm-dried.round", true],
  ["קיסוסית קוצנית", "ivy.thorny"],
  ["גומא מיני יבש כדורי", "cyperus-ball", true],
  ["גומא פפירוס", "cyperus.papyrus"],
  ["גרין בל עופרים", "bells-of-ireland"],
  ["גרינבל מיובש טבעי", "bells-of-ireland-dried", true],
  ["לבנדר יבש מקומי", "lavender-dried", true],
  ["לגורוס-זנב ארנב יבוא 100 יח", "lagurus", true],
  ['סילבר גראס 70 ס"מ(עטוף נייר חום)', "grass-dried.silver", true],
  ["באלה חציר גדולה", "hay", true],
  ["מוס חנוט 0.5 קילו", "moss-dried", true],
  ["מוס טרי-BALL", "moss.ball"],
  ["מוזהבת יבשה", "muzehevet", true],
  ["גרבילאה מוזהבת", "grevillea.golden"],
];
for (const [name, want, dried] of cases) assert(read(name, dried) === want, `"${name}" reads as ${want} (read ${read(name, dried)})`);
assert(lengthOfName('ארליה 60 ס"מ') === 60 && resolveFlowerName('ארליה 60 ס"מ').lengthCm === undefined, "a green's number is its leaf, not a stem length");
// The trade's word for it (2026-12-26): a spec that says עדעד orders limonium, dried where the row is.
assert(plantOfName("עדעד")?.id === "limonium" && plantOfName("עדעד לבן")?.id === "limonium" && plantOfName("עדעד", { dried: true })?.id === "limonium-dried", "עדעד is limonium");
assert(plantOfName("פרוטאה") === undefined && plantOfName("") === undefined, "a name no plant knows is no plant");

// ── the old kinds and the old vocabulary: nothing is drawn differently in this step ─────────────────
for (const k of FLOWER_KINDS) {
  const id = PLANT_OF_KIND[k.id];
  if (!id) {
    assert(["filler", "green", "dried"].includes(k.id), `${k.id}: only the kinds that were never one plant have none`);
    continue;
  }
  assert(!!PLANT_BY_ID[id], `${k.id} → ${id}: a plant the library has`);
  assert(drawKindOf(PLANT_BY_ID[id]) === k.id, `${k.id} → ${id} draws as ${k.id} (draws ${drawKindOf(PLANT_BY_ID[id])})`);
}
for (const v of FLOWER_VOCABULARY) {
  const p = plantOfName(v.name);
  if (p) assert(drawKindOf(p) === v.kind, `the old vocabulary's ${v.name} → ${p.id} draws as ${v.kind} (draws ${drawKindOf(p)})`);
}
// A picked line draws what its name, typed, would have; an old row's kind still wins.
assert(drawKindOfLine({ name: "ורד", plant: "rose" }) === "rose" && drawKindOfLine({ name: "ורד" }) === "rose", "a picked rose and a typed one draw alike");
assert(drawKindOfLine({ name: "ורד", kind: "peony", plant: "rose" }) === "peony", "an old row's kind wins");
assert(drawKindOfLine({ name: "שושן", plant: "lily" }) === "lily" && drawKindOfLine({ name: "הורטנזיה", plant: "hydrangea" }) === "hydrangea", "a plant draws as its old kind");

// ── a line: label, cleaning, the library names offered ─────────────────────────────────────────────
assert(flowerLineLabel({ name: "ורד", plant: "rose", variety: "avalanche", lengthCm: 60 }) === "ורד אוולנש 60 ס״מ", "name, variety, length");
assert(flowerLineLabel({ name: "ורד אוולנש", plant: "rose", variety: "avalanche" }) === "ורד אוולנש", "a variety the name already says is not said twice");
assert(flowerLineLabel({ name: "פיאוני" }) === "פיאוני", "a bare name is itself");
assert(flowerLineLabel({ name: "ורד", variety: "avalanche" }) === "ורד", "a variety with no stored plant is not read");
assert(flowerSummary([{ id: "a", name: "ורד", qty: 24, plant: "rose", variety: "ocean-song", lengthCm: 70 }, { id: "b", name: "פיאוני", qty: 5 }]) === "ורד אושן סונג 70 ס״מ ×24 · פיאוני ×5", "the summary reads each line as a spec does");
assert(cleanLengthCm(59.6) === 60 && cleanLengthCm(4) === undefined && cleanLengthCm(251) === undefined && cleanLengthCm("x") === undefined, "a length is whole, 5–250");
assert(JSON.stringify(cleanLinePlant({ id: "a", name: "ורד", qty: 1, plant: "rose", variety: "nope", lengthCm: 60 })) === JSON.stringify({ plant: "rose", lengthCm: 60 }), "a variety the plant does not have is dropped");
assert(JSON.stringify(cleanLinePlant({ id: "a", name: "ורד", qty: 1, plant: "bogus", variety: "avalanche" })) === "{}", "an unknown plant and its variety are dropped");
const cleaned = cleanFlowers([{ id: "a", name: " ורד ", qty: 3, plant: "rose", variety: "avalanche", lengthCm: 60.2 }, { id: "b", name: "פיאוני", qty: 2 }])!;
assert(cleaned[0].plant === "rose" && cleaned[0].variety === "avalanche" && cleaned[0].lengthCm === 60, "cleanFlowers keeps the library's fields");
assert(!("plant" in cleaned[1]) && !("lengthCm" in cleaned[1]), "and adds none to a line that had none");
assert(plantOfLine({ name: "ורד אוולנש" })?.id === "rose" && plantOfLine({ name: "שם", plant: "peony" })?.id === "peony", "a line's plant: stored, else its name's");
const names = libraryNames();
assert(new Set(names.map((n) => n.name)).size === names.length, "the library offers each name once");
assert(varietyOfName(PLANT_BY_ID.rose, "ורד בלי זן") === undefined, "no variety word, no variety");

// ── a word is a word: no plant inside another word (PR #56 review) ────────────────────────────────
assert(plantOfName("פרוטאה ורדרדה") === undefined, "a pinkish (ורדרדה) protea is no rose");
assert(plantOfName("ורוד ורדרד") === undefined, "ורדרד is a colour, not a rose");
assert(plantOfName("סטטיס בורדו") === undefined, "בורדו is a colour; the ורד inside it is no rose");
assert(plantOfName("ורדים ורודים")?.id === "rose", "a word at a word's start still reads");

// ── a legacy row: its kind names the plant its name cannot ─────────────────────────────────────────
assert(plantOfLine({ name: "פרח הבית", kind: "rose" })?.id === "rose", "an old row's kind gives the plant its name does not");
assert(plantOfLine({ name: "פיאוני", kind: "rose" })?.id === "peony", "the name still comes first");
assert(plantOfLine({ name: "פרח הבית", kind: "filler" }) === undefined, "a kind that was never one plant gives none");

// ── changing a variety never leaves the OLD variety's colour pinned (DECIDE 15) ───────────────────
const rose = PLANT_BY_ID.rose;
const avalanche = rose.varieties!.find((v) => v.id === "avalanche")!;
const plain = rose.varieties!.find((v) => v.id === "milva")!;
const coloured = rose.varieties!.find((v) => v.id === "ocean-song")!;
assert(!!avalanche.colour && !plain.colour && !!coloured.colour, "avalanche and ocean song are colours, milva is not");
const pinned = { id: "a", name: "ורד", qty: 1, plant: "rose", variety: "avalanche", colour: avalanche.colour };
assert(varietyPatch(pinned, rose, "").colour === undefined && varietyPatch(pinned, rose, "").variety === undefined, "avalanche → no variety: its cream is unpinned");
assert(varietyPatch(pinned, rose, plain.id).colour === undefined, "avalanche → a variety of no colour: its cream is unpinned");
assert(varietyPatch(pinned, rose, coloured.id).colour === coloured.colour, "a coloured variety pins its own colour");
assert(varietyPatch({ ...pinned, colour: "#112233" }, rose, plain.id).colour === "#112233", "a colour the designer chose stays");
assert(varietyPatch({ ...pinned, colour: avalanche.colour!.toUpperCase() }, rose, "").colour === undefined, "the pin is recognised whatever its case");
// A name that SAYS the old variety is rebuilt from the plant, so it never reads "ורד אוולנש" beside מילווה.
const typed = { id: "a", name: 'ורד אוולנש 60 ס"מ', qty: 1 };
assert(shownVarietyOf(typed, rose)?.id === "avalanche", "a typed variety is shown in the select");
const tp = varietyPatch(typed, rose, plain.id);
assert(tp.name === "ורד" && tp.variety === plain.id && tp.lengthCm === 60, `a typed "ורד אוולנש 60" changed to milva reads ורד, milva, 60 (got ${JSON.stringify(tp)})`);
assert(varietyPatch({ ...pinned, name: "ורד לבן" }, rose, plain.id).name === undefined, "a name that says no variety is left alone");
assert(shownVarietyOf({ ...pinned, variety: undefined, name: "ורד" }, rose) === undefined, "no variety stored and none said: none shown");

// ── picking a name ─────────────────────────────────────────────────────────────────────────────────
const known = knownFlowersOf([]);
const k = (name: string) => known.find((x) => x.name === name)!;
const pick = (line: FlowerLine, kf: KnownFlower) => ({ ...line, ...flowerPickPatch(line, kf) });
const picked = pick(pinned, k(`ורד ${plain.label}`));
assert(picked.variety === plain.id && picked.colour === undefined && picked.name === "ורד", `re-picking avalanche → milva unpins the cream (got ${JSON.stringify(picked)})`);
assert(pick({ ...pinned, colour: "#112233" }, k(`ורד ${plain.label}`)).colour === "#112233", "a designer's own colour survives a pick");
assert(pick(pinned, k("פיאוני")).colour === undefined, "picking another plant unpins the old variety's colour");
assert(pick({ id: "d", name: "", qty: 1 }, k(`ורד ${coloured.label}`)).colour === coloured.colour, "picking a coloured variety pins it");
const market: KnownFlower = { name: 'ליזיאנטוס 80 ס"מ ורוד בהיר', kind: "lisianthus", plant: "lisianthus", source: "בוקי פרחים", colour: "#f4c6d6" };
const mp = pick({ id: "b", name: "", qty: 3 }, market);
assert(mp.name === "ליזיאנטוס ורוד בהיר" && mp.lengthCm === 80 && mp.plant === "lisianthus" && mp.colour === "#f4c6d6", `a market stem keeps its words, its length a field (got ${JSON.stringify(mp)})`);
assert(flowerLineLabel(mp) === "ליזיאנטוס ורוד בהיר 80 ס״מ", `and prints whole (got ${flowerLineLabel(mp)})`);
const own: KnownFlower = { name: "ורדים לבנים", kind: "rose", plant: "rose" };
assert(pick({ id: "c", name: "", qty: 3 }, own).name === "ורדים לבנים", "the studio's own spelling is kept as clicked");
assert(withoutLength("ורד אוולנש גובה מטר") === "ורד אוולנש" && withoutLength("ורד 60 ס״מ - שטח") === "ורד - שטח" && withoutLength("ארליה") === "ארליה", "withoutLength drops the length phrase only");

// ── a marketplace stem named as a library entry lends it its supplier, never its shade ────────────
const merged = knownFlowersOf([], [{ name: "ורד אוולנש", kind: "rose", plant: "rose", source: "בוקי פרחים", colour: "#ffffff" }]).find((x) => x.name === "ורד אוולנש")!;
assert(merged.source === "בוקי פרחים" && merged.variety === "avalanche" && merged.colour === avalanche.colour, "the library entry keeps its variety and colour and gains the supplier");
const mergedPlain = knownFlowersOf([], [{ name: `ורד ${plain.label}`, kind: "rose", plant: "rose", source: "בוקי פרחים", colour: "#abcdef" }]).find((x) => x.name === `ורד ${plain.label}`)!;
assert(mergedPlain.source === "בוקי פרחים" && mergedPlain.colour === undefined, "a variety of no colour still takes the arrangement's shade, not one supplier's swatch");
const studioOwn = knownFlowersOf([{ flowers: [{ id: "x", name: "ורד אוולנש", qty: 1, colour: "#000000" }] }]).find((x) => x.name === "ורד אוולנש")!;
assert(studioOwn.colour === avalanche.colour && !studioOwn.source, "a studio row's pinned colour never lands on the library's entry");

console.log(`catalog/flower-library self-check passed — ${PLANTS.length} plants, ${buki.length} בוקי rows`);

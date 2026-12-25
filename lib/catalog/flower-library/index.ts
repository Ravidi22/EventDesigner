// THE FLOWER LIBRARY — from a name or a flower line to the PLANT it is (spec 2026-12-15-flower-library).
//
// A designer types "ורד", picks "ורד אוולנש 60 ס״מ" off a supplier's list, or opens a row saved
// before the library: every one of them is read here to a plant (./plants.ts), a variety and a stem
// length. The drawing of this step is still the 26 kinds of ../flower-kinds.ts — a plant draws as the
// kind its own label reads as (`drawKindOf`), so nothing on the plan or in the room changes until the
// plant models land (step 2).
//
// The library is by PLANT, never by supplier (DECIDE 11): a length read off a name is the line's
// length, nothing more.
//
// Pure, no React. `npm run check:flower-library`.
import type { FlowerLine } from "../types";
import { isFlowerKindId, kindOfName, normalizeFlowerName, type FlowerKindId } from "../flower-kinds";
import { PLANTS, type PlantDef, type VarietyDef } from "./plants";
import { STRUCTURE_BY_ID } from "./structures";

export { PLANTS, type PlantDef, type VarietyDef } from "./plants";
export { HEADED, HEAD_FORMS, STRUCTURES, STRUCTURE_BY_ID, type HeadForm, type StructureDef, type StructureId } from "./structures";

export const PLANT_BY_ID: Readonly<Record<string, PlantDef>> = Object.fromEntries(PLANTS.map((p) => [p.id, p]));

export const isPlantId = (value: unknown): value is string => typeof value === "string" && Object.hasOwn(PLANT_BY_ID, value);

/** A stem length shorter or longer than this is no stem anybody sells. */
export const LENGTH_MIN_CM = 5;
export const LENGTH_MAX_CM = 250;

/** The words that say a stem is dried or preserved. */
const DRIED_WORDS = ["יבש", "חנוט", "מיובש", "מולבן"];

/** A name as the library compares it: as the kinds compare it (no niqqud, quotes, case), and no
 *  geresh either — "פיץ׳" and "פיץ" are one word. */
const norm = (s: string): string => normalizeFlowerName(s).replace(/׳/g, "");

const plantWords = new Map<PlantDef, string[]>(PLANTS.map((p) => [p, p.words.map(norm)]));
// A variety is found by its own label too, whatever else it is called.
const varietyWords = new Map<VarietyDef, string[]>(PLANTS.flatMap((p) => (p.varieties ?? []).map((v) => [v, [v.label, ...(v.words ?? [])].map(norm)] as const)));

/** Words that hold a plant's word but name no plant: colours, mostly ("ורדרדה" is pinkish, not a
 *  rose). They are blanked out of a name before it is read. */
const NOT_PLANT_WORDS = ["ורדרד"];

/** A name as the library READS it: normalised, with the words that are no plant blanked out. */
const readable = (s: string): string => NOT_PLANT_WORDS.reduce((n, w) => n.split(w).join(" "), norm(s));

const LETTER = /[a-zא-ת]/;

/** Does `w` start a word of `n`? A word inside another word is not it: the "ורד" in "בורדו" is the
 *  colour, not a rose. The END of a word stays free, so a plural ("ורדים", "חמניות") still reads. */
function startsWord(n: string, w: string): boolean {
  for (let i = n.indexOf(w); i !== -1; i = n.indexOf(w, i + 1)) if (i === 0 || !LETTER.test(n[i - 1])) return true;
  return false;
}

/** The longest of `words` that starts a word of `n`, by its length; 0 = none. */
const longest = (n: string, words: readonly string[]): number => words.reduce((best, w) => (w && w.length > best && startsWord(n, w) ? w.length : best), 0);

/**
 * The plant a name is. The plant with the LONGEST word found in the name wins; ties go to the
 * earlier plant. A dried plant and its fresh twin share their words — the name says which ("פמפס
 * חנוט"), or `dried` does (the row is filed under dried flowers): the matching state wins over a
 * longer word in the other. Undefined = no plant knows the name (it draws as a filler, as before).
 */
export function plantOfName(name: string, opts: { dried?: boolean } = {}): PlantDef | undefined {
  const n = readable(name);
  if (!n) return undefined;
  const wantDried = opts.dried ?? DRIED_WORDS.some((w) => n.includes(w));
  let best: PlantDef | undefined;
  let bestScore = 0;
  for (const p of PLANTS) {
    const len = longest(n, plantWords.get(p)!);
    if (!len) continue;
    const score = (!!p.dried === wantDried ? 1000 : 0) + len;
    if (score > bestScore) {
      best = p;
      bestScore = score;
    }
  }
  return best;
}

/** The variety of `plant` a name says — its longest word wins, ties to the earlier variety. */
export function varietyOfName(plant: PlantDef, name: string): VarietyDef | undefined {
  const n = readable(name);
  let best: VarietyDef | undefined;
  let bestLen = 0;
  for (const v of plant.varieties ?? []) {
    const len = longest(n, varietyWords.get(v)!);
    if (len > bestLen) {
      best = v;
      bestLen = len;
    }
  }
  return best;
}

export const varietyById = (plant: PlantDef | undefined, id: string | undefined): VarietyDef | undefined =>
  id ? plant?.varieties?.find((v) => v.id === id) : undefined;

/** A whole length in ס״מ, or undefined when it is not one a stem can be. */
export function cleanLengthCm(value: unknown): number | undefined {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  if (!Number.isFinite(n)) return undefined;
  const r = Math.round(n);
  return r >= LENGTH_MIN_CM && r <= LENGTH_MAX_CM ? r : undefined;
}

/** The stem length a name states — "60 ס״מ", "80 סמ", "גובה מטר" — in whole ס״מ. */
export function lengthOfName(name: string): number | undefined {
  const n = norm(name);
  if (/גובה מטר|באורך מטר/.test(n)) return 100;
  const m = n.match(/(\d{2,3})\s*(?:סמ|ס מ|cm)/);
  return m ? cleanLengthCm(Number(m[1])) : undefined;
}

/** What a name says: its plant, the variety and — for a flower, never a green, whose numbers are a
 *  leaf's size — the stem length. */
export function resolveFlowerName(name: string, opts: { dried?: boolean } = {}): { plant?: PlantDef; variety?: VarietyDef; lengthCm?: number } {
  const plant = plantOfName(name, opts);
  if (!plant) return {};
  const variety = varietyOfName(plant, name);
  const lengthCm = STRUCTURE_BY_ID[plant.structure].bloom ? lengthOfName(name) : undefined;
  return { plant, ...(variety ? { variety } : {}), ...(lengthCm ? { lengthCm } : {}) };
}

/** The plant a line is: the one it stores, else the one its name reads as, else the one an OLD row's
 *  kind stands for (a row picked before the library, whose name the library cannot read). */
export function plantOfLine(line: Pick<FlowerLine, "name" | "plant" | "kind">): PlantDef | undefined {
  if (isPlantId(line.plant)) return PLANT_BY_ID[line.plant];
  const byName = plantOfName(line.name);
  if (byName) return byName;
  const byKind = isFlowerKindId(line.kind) ? PLANT_OF_KIND[line.kind] : undefined;
  return byKind ? PLANT_BY_ID[byKind] : undefined;
}

/** The variety a line shows: the one it stores, else (none stored) the one its name says. A typed
 *  "ורד אוולנש" shows אוולנש just as a picked one does; nothing is written by showing it. */
export const shownVarietyOf = (line: Pick<FlowerLine, "name" | "variety">, plant: PlantDef): VarietyDef | undefined =>
  line.variety ? varietyById(plant, line.variety) : varietyOfName(plant, line.name);

const sameColour = (a: string | undefined, b: string | undefined): boolean => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The colour a line keeps when its variety goes from `prev` to `next` (DECIDE 15): the new variety's
 * own colour where it has one; nothing, when the colour on the row was only the OLD variety's pin (an
 * avalanche's cream must not outlive the avalanche); else the colour the designer chose.
 */
export function colourAfterVariety(colour: string | undefined, prev: VarietyDef | undefined, next: VarietyDef | undefined): string | undefined {
  if (next?.colour) return next.colour;
  return prev?.colour && sameColour(colour, prev.colour) ? undefined : colour;
}

/** A name without the stem length it states — "ליזיאנטוס 80 ס״מ ורוד בהיר" → "ליזיאנטוס ורוד בהיר" —
 *  for a line that keeps the length as its own field (flowerLineLabel prints it back). */
export function withoutLength(name: string): string {
  const out = name
    .replace(/(?:\d{2,3}\s*(?:ס\s*["״'׳]?\s*מ(?![א-ת])|cm\b)|(?:גובה|באורך) מטר)/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[\s\-–]+$/, "");
  return out || name.trim();
}

/**
 * What choosing variety `id` (or "" for none) in a line's זן select writes: the plant, the variety, the
 * colour as colourAfterVariety says — and, when the line's NAME says another variety ("ורד אוולנש",
 * typed or picked off a supplier's list), the name rebuilt from the plant, with the length it stated
 * kept as the field, so it never reads "ורד אוולנש" beside מילווה.
 */
export function varietyPatch(line: Pick<FlowerLine, "name" | "variety" | "colour" | "lengthCm">, plant: PlantDef, id: string): Partial<FlowerLine> {
  const prev = shownVarietyOf(line, plant);
  const next = varietyById(plant, id);
  const patch: Partial<FlowerLine> = { plant: plant.id, variety: next?.id, colour: colourAfterVariety(line.colour, prev, next) };
  const said = varietyOfName(plant, line.name);
  if (said && said.id !== next?.id) {
    patch.name = plant.label;
    const stated = STRUCTURE_BY_ID[plant.structure].bloom ? lengthOfName(line.name) : undefined;
    if (!cleanLengthCm(line.lengthCm) && stated) patch.lengthCm = stated;
  }
  return patch;
}

/** Its typical stem, whole ס״מ (0 for bulk). */
export const typicalLengthCm = (plant: PlantDef): number => plant.lengthCm ?? STRUCTURE_BY_ID[plant.structure].lengthCm;

const drawKinds = new Map<PlantDef, FlowerKindId>();
/** What a plant is DRAWN as until its model lands (step 2): the kind its label reads as — a green's
 *  fallback is the green, a flower's the filler — so a picked plant draws exactly what its name typed
 *  would have. */
export function drawKindOf(plant: PlantDef): FlowerKindId {
  let k = drawKinds.get(plant);
  if (!k) {
    k = kindOfName(plant.label, STRUCTURE_BY_ID[plant.structure].bloom ? "filler" : plant.dried ? "dried" : "green");
    drawKinds.set(plant, k);
  }
  return k;
}

/** The plant an OLD kind stands for — a row saved before the library, which carries `kind`. The
 *  kinds that were never one plant (a filler, a green, a dried flower) have none. */
export const PLANT_OF_KIND: Readonly<Partial<Record<FlowerKindId, string>>> = {
  rose: "rose",
  spray: "spray-rose",
  peony: "peony",
  hydrangea: "hydrangea",
  lisianthus: "lisianthus",
  ranunculus: "ranunculus",
  carnation: "carnation",
  anemone: "anemone",
  daisy: "gerbera",
  sunflower: "sunflower",
  lily: "lily",
  calla: "calla",
  tulip: "tulip",
  orchid: "phalaenopsis",
  phlox: "phlox",
  delphinium: "delphinium",
  lavender: "lavender",
  gyps: "gypsophila",
  euca: "eucalyptus",
  ruscus: "ruscus",
  fern: "fern",
  monstera: "monstera",
  grass: "pampas",
};

/**
 * A line as a spec reads it: its name, its variety where the name does not already say it, and its
 * length — "ורד אוולנש 60 ס״מ". The packing list, procurement's label, the product card and the CSV
 * all print this.
 */
export function flowerLineLabel(line: Pick<FlowerLine, "name" | "plant" | "variety" | "lengthCm">): string {
  const name = line.name.trim();
  const variety = varietyById(isPlantId(line.plant) ? PLANT_BY_ID[line.plant] : undefined, line.variety);
  const withVariety = variety && !norm(name).includes(norm(variety.label)) ? `${name} ${variety.label}` : name;
  const len = cleanLengthCm(line.lengthCm);
  return len ? `${withVariety} ${len} ס״מ` : withVariety;
}

/** The library as names to offer: every plant, then every variety as "plant variety". */
export function libraryNames(): { name: string; plant: PlantDef; variety?: VarietyDef }[] {
  return PLANTS.flatMap((plant) => [{ name: plant.label, plant }, ...(plant.varieties ?? []).map((variety) => ({ name: `${plant.label} ${variety.label}`, plant, variety }))]);
}

/** A line's library fields as saved: a plant only when the library knows it, a variety only beside
 *  it and only one of ITS varieties, a length only when it is one. Absent stays absent. */
export function cleanLinePlant(line: FlowerLine): Pick<FlowerLine, "plant" | "variety" | "lengthCm"> {
  const out: Pick<FlowerLine, "plant" | "variety" | "lengthCm"> = {};
  if (isPlantId(line.plant)) {
    out.plant = line.plant;
    if (varietyById(PLANT_BY_ID[line.plant], line.variety)) out.variety = line.variety;
  }
  const len = cleanLengthCm(line.lengthCm);
  if (len) out.lengthCm = len;
  return out;
}

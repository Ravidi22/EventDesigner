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
import { kindOfName, normalizeFlowerName, type FlowerKindId } from "../flower-kinds";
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

/** The longest of `words` found in `n`, by its length; 0 = none. */
const longest = (n: string, words: readonly string[]): number => words.reduce((best, w) => (w && n.includes(w) && w.length > best ? w.length : best), 0);

/**
 * The plant a name is. The plant with the LONGEST word found in the name wins; ties go to the
 * earlier plant. A dried plant and its fresh twin share their words — the name says which ("פמפס
 * חנוט"), or `dried` does (the row is filed under dried flowers): the matching state wins over a
 * longer word in the other. Undefined = no plant knows the name (it draws as a filler, as before).
 */
export function plantOfName(name: string, opts: { dried?: boolean } = {}): PlantDef | undefined {
  const n = norm(name);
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
  const n = norm(name);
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

/** The plant a line is: the one it stores, else the one its name reads as. */
export const plantOfLine = (line: Pick<FlowerLine, "name" | "plant">): PlantDef | undefined => (isPlantId(line.plant) ? PLANT_BY_ID[line.plant] : plantOfName(line.name));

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

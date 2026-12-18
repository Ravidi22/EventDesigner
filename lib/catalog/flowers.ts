// The flower spec of an arrangement — what it is MADE of, as rows, not as a note.
//
// A סידור פרחים used to carry one number (categoryFields.stems) and whatever the designer typed in
// the free spec: "12 ורדים, 5 פיאוניות, אקליפטוס". The number fed the packing list and the florist
// order; the text fed nobody. These helpers are the seam between the structured list a drawer edits
// (Product.flowers) and the two things downstream actually need from it: the stem total, which
// stays the count-multiplier every other surface already reads, and the per-flower breakdown the
// florist is phoned with.
//
// THE TOTAL IS DERIVED. When an arrangement has lines, `categoryFields.stems` is their sum and the
// drawer will not let it be typed — the one place a typed total still lives is an arrangement with
// no lines at all, which is the designer saying "180 stems, don't ask me which". Pure, no React, no
// catalog registry: `npm run check:flowers`.
import type { FlowerLine, Product } from "./types";
import { FLOWER_VOCABULARY, colourOfName, isFlowerKindId, kindOfName, normalizeFlowerName, type FlowerKindId } from "./flower-kinds";
import {
  cleanLengthCm,
  cleanLinePlant,
  colourAfterVariety,
  drawKindOf,
  flowerLineLabel,
  isPlantId,
  lengthOfName,
  libraryNames,
  PLANT_BY_ID,
  plantOfLine,
  plantOfName,
  shownVarietyOf,
  STRUCTURE_BY_ID,
  varietyById,
  varietyOfName,
  withoutLength,
} from "./flower-library";

/** A starting vocabulary for the name field, the way STYLE_TAGS is for tags: the flowers an Israeli
 *  event florist is asked for most, singular, as a spec would list them — the kinds the plan can
 *  draw (lib/catalog/flower-kinds.ts). The drawer offers them as suggestions and takes anything
 *  typed — see knownFlowersOf. */
export const FLOWER_NAMES: string[] = FLOWER_VOCABULARY.map((v) => v.name);

/** The names to suggest: the built-ins first, then every name this catalog already uses — so an
 *  arrangement's "ורד" and the next one's are spelt the same way, and a flower the list never heard
 *  of appears once it has been typed once. */
export const flowerNamesOf = (products: readonly { flowers?: FlowerLine[] }[]): string[] => [
  ...new Set([...FLOWER_NAMES, ...products.flatMap((p) => (p.flowers ?? []).map((f) => f.name))]),
];

/** One flower the drawer can offer by name: what it draws as, the colour it comes in when it is a
 *  real product of one colour, and where it is from (a supplier's name, for the row's hint). */
export interface KnownFlower {
  name: string;
  /** What it draws as until its plant's model lands (lib/catalog/flower-library drawKindOf). */
  kind: FlowerKindId;
  /** The library's plant (a PlantId) and variety it is, when the library knows it. */
  plant?: string;
  variety?: string;
  /** The picker's quiet word for what it is: the plant's structure ("ענף מסתעף"). */
  structure?: string;
  colour?: string;
  /** "בוקי פרחים" for a marketplace row, absent for the built-in vocabulary and the studio's own. */
  source?: string;
  /** One of the flower library's own names ("ורד", "ורד אוולנש"): a pick stores it by the plant's
   *  label, its variety a field. Any other name is kept as it was clicked. */
  library?: true;
}

/**
 * Everything the drawer offers in a flower row: the flower library (every plant, then every variety
 * as "plant variety" — spec 2026-12-15-flower-library), the old vocabulary's spellings, then the names this
 * catalog's arrangements already use (so one studio spells "ורד" one way), then the stems the
 * marketplace sells (`market` — fetched by the catalog page from lib/marketplace/actions.ts).
 * One entry per name; the first wins, so a built-in keeps its kind and a marketplace flower keeps
 * its colour.
 */
export function knownFlowersOf(products: readonly { flowers?: FlowerLine[] }[], market: readonly KnownFlower[] = []): KnownFlower[] {
  const out: KnownFlower[] = [];
  const seen = new Map<string, KnownFlower>();
  const add = (k: KnownFlower) => {
    const key = normalizeFlowerName(k.name);
    if (!key || seen.has(key)) return;
    seen.set(key, k);
    out.push(k);
  };
  for (const l of libraryNames()) {
    const colour = l.variety?.colour;
    add({ name: l.name, kind: drawKindOf(l.plant), plant: l.plant.id, ...(l.variety ? { variety: l.variety.id } : {}), structure: STRUCTURE_BY_ID[l.plant.structure].label, ...(colour ? { colour } : {}), library: true });
  }
  for (const v of FLOWER_VOCABULARY) add({ name: v.name, kind: v.kind });
  for (const p of products)
    for (const f of p.flowers ?? []) {
      const plant = plantOfLine(f);
      add({ name: f.name.trim(), kind: isFlowerKindId(f.kind) ? f.kind : plant ? drawKindOf(plant) : kindOfName(f.name), colour: f.colour, ...(plant ? { plant: plant.id } : {}) });
    }
  // A supplier's stem spelt as a name already offered keeps that entry (its plant, variety, colour)
  // and lends it where it is from. Not its shade: a library name is the PLANT, which takes the
  // arrangement's shade, and one supplier's swatch must not pin every studio's pick of it.
  for (const m of market) {
    const had = seen.get(normalizeFlowerName(m.name));
    if (!had) add(m);
    else if (m.source && !had.source) had.source = m.source;
  }
  return out;
}

/** A marketplace stem as a known flower: its kind by its name (with the category's fallback — an
 *  unrecognised green is still green), its colour from its one shade, else from its name. */
export function knownFlowerOfProduct(p: Pick<Product, "name" | "category" | "variants">, source: string | undefined, fallback: FlowerKindId): KnownFlower {
  const swatches = p.variants.filter((v) => !v.archived && v.swatch);
  // Its plant too — a dried stem read among the dried plants — by its name, never by a supplier's code.
  const plant = plantOfName(p.name, p.category === "dried-flowers" ? { dried: true } : {});
  return {
    name: p.name.trim(),
    kind: kindOfName(p.name, fallback),
    colour: swatches.length === 1 ? swatches[0].swatch : colourOfName(p.name),
    ...(plant ? { plant: plant.id, structure: STRUCTURE_BY_ID[plant.structure].label } : {}),
    source,
  };
}

/**
 * What picking a known flower in a row writes. The plant, the variety and the length the name says.
 * A library name is stored by the plant's own label, its variety a field; any other name (a
 * supplier's stem, the studio's own spelling) is kept as clicked, less the length it states, which
 * becomes the field. The colour: the pick's own (a supplier's one shade, a variety's colour), else as
 * colourAfterVariety says, so the OLD variety's pin never outlives it (DECIDE 15).
 */
export function flowerPickPatch(line: Pick<FlowerLine, "name" | "plant" | "kind" | "variety" | "colour" | "lengthCm">, k: KnownFlower): Partial<FlowerLine> {
  const before = plantOfLine(line);
  const prev = before ? shownVarietyOf(line, before) : undefined;
  const picked = isPlantId(k.plant) ? PLANT_BY_ID[k.plant] : undefined;
  if (!picked) return { name: k.name, kind: undefined, plant: undefined, variety: undefined, colour: k.colour ?? colourAfterVariety(line.colour, prev, undefined) };
  const variety = varietyById(picked, k.variety) ?? varietyOfName(picked, k.name);
  const lengthCm = STRUCTURE_BY_ID[picked.structure].bloom ? lengthOfName(k.name) : undefined;
  return {
    name: k.library ? picked.label : lengthCm ? withoutLength(k.name) : k.name,
    kind: undefined,
    plant: picked.id,
    variety: variety?.id,
    lengthCm: lengthCm ?? cleanLengthCm(line.lengthCm),
    colour: k.colour ?? colourAfterVariety(line.colour, prev, variety),
  };
}

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** What is kept on save: trimmed names, whole positive quantities, and no row without both; a kind
 *  only when it is one the plan knows, a colour only when it is a colour. An empty list is
 *  `undefined` — absent IS "no spec", the same way an absent variant list is "no shades", and
 *  keeping one spelling is what makes save → reload lossless. */
export function cleanFlowers(lines: readonly FlowerLine[] | undefined): FlowerLine[] | undefined {
  const kept = (lines ?? [])
    .map((l): FlowerLine => {
      // The library's fields are kept only as cleanLinePlant says: a known plant, one of its varieties,
      // a length a stem can be.
      const { kind, colour, plant: _plant, variety: _variety, lengthCm: _lengthCm, ...rest } = l;
      const out: FlowerLine = { ...rest, name: l.name.trim(), qty: Math.max(0, Math.round(l.qty)), ...cleanLinePlant(l) };
      if (isFlowerKindId(kind)) out.kind = kind;
      if (typeof colour === "string" && HEX.test(colour.trim())) out.colour = colour.trim().toLowerCase();
      return out;
    })
    .filter((l) => l.name !== "" && l.qty > 0);
  return kept.length ? kept : undefined;
}

/** Stems in one arrangement, from its lines. 0 for no lines — callers that want the typed fallback
 *  use stemsOf. */
export const stemCount = (lines: readonly FlowerLine[] | undefined): number =>
  (lines ?? []).reduce((n, l) => n + (l.qty > 0 ? l.qty : 0), 0);

/** The stem count every surface multiplies by: the lines' sum when there are lines, else whatever
 *  was typed into the category field. One answer, so the drawer, the packing list and procurement
 *  cannot disagree about how many stems an arrangement is. */
export function stemsOf(p: Pick<Product, "flowers" | "categoryFields">): number {
  if (p.flowers?.length) return stemCount(p.flowers);
  const typed = Number(p.categoryFields?.stems ?? 0);
  return Number.isFinite(typed) && typed > 0 ? typed : 0;
}

/** "ורד אוולנש 60 ס״מ ×12 · פיאוני ×5" — one line for a card or a sheet, each line as a spec reads it
 *  (flowerLineLabel: its variety and length). Name × count rather than a Hebrew plural, which no list
 *  of flower names can supply for every entry. */
export const flowerSummary = (lines: readonly FlowerLine[] | undefined): string =>
  (lines ?? [])
    .filter((l) => l.name.trim() !== "" && l.qty > 0)
    .map((l) => `${flowerLineLabel(l)} ×${l.qty}`)
    .join(" · ");

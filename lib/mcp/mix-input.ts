// A flower mix as an AI app sends it, made a private catalog row (EVE-211 step 6). PLAIN and pure: the
// tool is create_flower_mix (./tools-catalog.ts) - and an ARRANGEMENT with its flowers (EVE-224,
// create_arrangement). create_products still takes no flower spec.
import { AREA_MIX_CATEGORY } from "@/lib/catalog/area-mix";
import { cleanFlowers, flowerPickPatch, knownFlowersOf } from "@/lib/catalog/flowers";
import { normalizeFlowerName } from "@/lib/catalog/flower-kinds";
import type { FlowerLine } from "@/lib/catalog/types";
import { withAreaMix } from "@/lib/design-document/flower-area";
import { newProductFrom, type Built, type InputContext, type ShadeInput } from "./product-input";

export interface MixInput {
  name: string;
  /** What the client pays per m², typed by the person: nothing here works it out. */
  pricePerM2?: number;
  heightCm?: number;
  shade?: Pick<ShadeInput, "name" | "colour">;
  flowers: { name: string; stemsPerM2: number; colour?: string; lengthCm?: number }[];
}

/** The category an arrangement is filed under (lib/catalog/categories.ts). */
const ARRANGEMENTS = "flower-arrangements";
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
export const MIX_HEIGHT_CM = 40;
/** A mix's own box, which only its picture in the catalog is drawn in: an area's size is its outline's. */
const SAMPLE_CM = 50;

/** The flower lines of a row, as the drawer writes them, or why not. `per`: what the stems are counted in. */
function flowerLines(flowers: readonly { name: string; stems: number; colour?: string; lengthCm?: number }[], per: string, newId: () => string): { flowers: FlowerLine[] } | { error: string } {
  const known = knownFlowersOf([]);
  const seen = new Set<string>();
  const lines: FlowerLine[] = [];
  for (const f of flowers) {
    const name = f.name.trim();
    const key = normalizeFlowerName(name);
    if (!key) return { error: "לכל פרח צריך שם." };
    if (seen.has(`${key}|${f.colour?.toLowerCase() ?? ""}`)) return { error: `הפרח ״${name}״ מופיע פעמיים באותו צבע. שלחו אותו פעם אחת, עם כל הגבעולים שלו.` };
    seen.add(`${key}|${f.colour?.toLowerCase() ?? ""}`);
    if (!(Number.isInteger(f.stems) && f.stems > 0)) return { error: `הגבעולים${per} של ״${name}״ הם מספר שלם, 1 או יותר.` };
    if (f.colour !== undefined && !HEX.test(f.colour)) return { error: `הצבע של ״${name}״ צריך להיות hex, למשל #e8a0b4.` };
    const line: FlowerLine = { id: newId(), name, qty: f.stems };
    const hit = known.find((k) => normalizeFlowerName(k.name) === key);
    // As the drawer writes a flower picked from its list: the plant, its variety and the colour it comes in.
    lines.push({ ...line, ...(hit ? flowerPickPatch(line, hit) : {}), ...(f.colour ? { colour: f.colour } : {}), ...(f.lengthCm ? { lengthCm: f.lengthCm } : {}) });
  }
  const clean = cleanFlowers(lines);
  return clean ? { flowers: clean } : { error: `צריך לפחות פרח אחד, עם גבעולים${per}.` };
}

export interface ArrangementInput {
  name: string;
  sizeCm: { diameter?: number; width?: number; depth?: number; height: number };
  /** What the client pays for one, typed by the person. */
  price?: number;
  shades?: Pick<ShadeInput, "name" | "colour">[];
  flowers: { name: string; stems: number; colour?: string; lengthCm?: number }[];
}

/** A new arrangement with its flowers (EVE-224). Its stem count is their sum, never typed beside them. */
export function newArrangementFrom(input: ArrangementInput, ctx: InputContext): Built {
  const made = flowerLines(input.flowers, "", ctx.newId);
  if ("error" in made) return made;
  const built = newProductFrom({ name: input.name, category: ARRANGEMENTS, sizeCm: input.sizeCm, ...(input.price !== undefined ? { price: input.price } : {}), ...(input.shades ? { shades: input.shades } : {}) }, ctx);
  return "error" in built ? built : { product: { ...built.product, flowers: made.flowers } };
}

/** A new area mix from what the AI sent, or why not. */
export function newMixFrom(input: MixInput, ctx: InputContext): Built {
  const made = flowerLines(input.flowers.map(({ stemsPerM2, ...f }) => ({ ...f, stems: stemsPerM2 })), " למ״ר", ctx.newId);
  if ("error" in made) return made;
  const { flowers } = made;
  const built = newProductFrom(
    {
      name: input.name,
      category: AREA_MIX_CATEGORY,
      sizeCm: { diameter: SAMPLE_CM, height: input.heightCm ?? MIX_HEIGHT_CM },
      priceUnit: "m2",
      ...(input.pricePerM2 !== undefined ? { price: input.pricePerM2 } : {}),
      ...(input.shade ? { shades: [input.shade] } : {}),
    },
    ctx,
  );
  if ("error" in built) return built;
  const p = built.product;
  return { product: withAreaMix({ ...p, flowers, appearance: { ...p.appearance!, arrangement: { area: true } } }) };
}

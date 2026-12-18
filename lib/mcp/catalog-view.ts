// What an AI app is shown of the catalog (EVE-117 step 3). PLAIN and pure — the tools in ./tools.ts
// hand it rows the app's own reads returned, and check:mcp-tools runs it.
//
// Sizes are in CENTIMETRES, as a person types them everywhere in Eve (CLAUDE.md: a height is typed in
// cm), so what the AI reads back matches what the designer sees in the drawer; the catalog stores mm.
// Prices are shekels. The cost price is shown only to a role that sees money (ROLE_CAPABILITIES) —
// today every role that can connect does, but the rule lives here, not in that coincidence.
import { CATEGORIES, CATEGORY_BY_ID, CATEGORY_GROUPS, type CategoryDef } from "@/lib/catalog/categories";
import { aiCreatable, settableFields } from "./product-input";
import type { Product } from "@/lib/catalog/types";

const GROUP_LABEL = Object.fromEntries(CATEGORY_GROUPS.map((g) => [g.id, g.label]));

/** mm → cm, to one decimal; absent stays absent. */
export const cm = (mm: number | undefined): number | undefined => (typeof mm === "number" && Number.isFinite(mm) ? Math.round(mm) / 10 : undefined);

export interface CategoryInfo {
  id: string;
  label: string;
  group: string;
  /** Which sizes a product of it is given (create_products' sizeCm). */
  measuredBy: "diameter" | "width-depth" | "diameter-or-width-depth" | "width-height" | "height-only";
  /** False = a height is not asked (a cloth, a rug). */
  needsHeight: boolean;
  defaultHeightCm?: number;
  /** Count multipliers the packing list reads (arms of a chandelier, chairs per table) — create_products' `fields`. */
  fields: { key: string; label: string }[];
  priceUnit: "unit" | "m" | "m2";
  /** May the AI create a product here (not the built-in kit, a supplier's categories for a studio, or
   *  a category built from other rows in Eve's editor). */
  creatable: boolean;
}

const measuredBy = (c: CategoryDef): CategoryInfo["measuredBy"] =>
  c.front ? "width-height" : c.sizing === "stretch" ? "height-only" : c.dims === "round" ? "diameter" : c.dims === "box" ? "width-depth" : "diameter-or-width-depth";

export function categoriesFor(isSupplier: boolean): CategoryInfo[] {
  return CATEGORIES.filter((c) => isSupplier || !c.supplierOnly).map((c) => ({
    id: c.id,
    label: c.label,
    group: GROUP_LABEL[c.group] ?? c.group,
    measuredBy: measuredBy(c),
    needsHeight: c.needsHeight !== false,
    ...(c.defaultHeightMm ? { defaultHeightCm: cm(c.defaultHeightMm) } : {}),
    fields: c.fields.filter((f) => settableFields(c).includes(f.key)).map((f) => ({ key: f.key, label: f.label })),
    priceUnit: c.defaultPriceUnit ?? "unit",
    creatable: aiCreatable(c.id, isSupplier),
  }));
}

export interface ProductSummary {
  id: string;
  name: string;
  category: string;
  categoryLabel: string;
  sizeCm: { diameter?: number; width?: number; depth?: number; height?: number };
  /** What the CLIENT pays, in shekels, per priceUnit. */
  price?: number;
  priceUnit: "unit" | "m" | "m2";
  /** What the STUDIO pays — only for a role that sees money. */
  costPrice?: number;
  shades: { id: string; name: string }[];
  spec?: string;
  hasImage: boolean;
  /** One of the business's built-in kit rows (editable only in Eve). */
  builtIn?: true;
}

export function summarize(p: Product, seesMoney: boolean): ProductSummary {
  const d = p.dimensions;
  const size = { diameter: cm(d.diameterMm), width: cm(d.widthMm), depth: cm(d.depthMm), height: cm(d.heightMm) };
  return {
    id: p.id,
    name: p.name,
    category: p.category,
    categoryLabel: CATEGORY_BY_ID[p.category]?.label ?? p.category,
    sizeCm: Object.fromEntries(Object.entries(size).filter(([, v]) => v !== undefined)),
    ...(p.unitPrice !== undefined ? { price: p.unitPrice } : {}),
    priceUnit: p.priceUnit ?? "unit",
    ...(seesMoney && p.costPrice !== undefined ? { costPrice: p.costPrice } : {}),
    shades: p.variants.filter((v) => !v.archived).map((v) => ({ id: v.id, name: v.name })),
    ...(p.spec ? { spec: p.spec } : {}),
    hasImage: !!p.imageUrl || p.variants.some((v) => !!v.imageUrl),
    ...(p.builtIn ? { builtIn: true as const } : {}),
  };
}

const fold = (s: string) => s.normalize("NFKC").toLocaleLowerCase("he").replace(/\s+/g, " ").trim();

/** The live rows that match: every word of the query in the name, spec, category or a shade. */
export function searchProducts(list: readonly Product[], query: string | undefined, category: string | undefined): Product[] {
  const words = fold(query ?? "").split(" ").filter(Boolean);
  return list.filter((p) => {
    if (p.archived) return false;
    if (category && p.category !== category) return false;
    if (!words.length) return true;
    const hay = fold([p.name, p.spec ?? "", CATEGORY_BY_ID[p.category]?.label ?? "", ...p.variants.map((v) => v.name)].join(" "));
    return words.every((w) => hay.includes(w));
  });
}

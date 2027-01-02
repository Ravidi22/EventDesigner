// What an AI app is shown of the catalog (EVE-117 step 3). PLAIN and pure — the tools in ./tools.ts
// hand it rows the app's own reads returned, and check:mcp-tools runs it.
//
// Sizes are in CENTIMETRES, as a person types them everywhere in Eve (CLAUDE.md: a height is typed in
// cm), so what the AI reads back matches what the designer sees in the drawer; the catalog stores mm.
// Prices are shekels. The cost price is shown only to a role that sees money (ROLE_CAPABILITIES) —
// today every role that can connect does, but the rule lives here, not in that coincidence.
import { isTableSet } from "@/lib/catalog/composition";
import { MODEL_CATEGORIES, type ModelPart } from "@/lib/catalog/item-model";
import { seatHeightOf } from "@/lib/catalog/chair";
import { wordsMatch } from "@/lib/catalog/search";
import { modelAsShown } from "@/lib/catalog/model-groups";
import { isAreaMix } from "@/lib/catalog/area-mix";
import { CATEGORIES, CATEGORY_BY_ID, CATEGORY_GROUPS, type CategoryDef } from "@/lib/catalog/categories";
import { aiCreatable, settableFields } from "./product-input";
import { fold } from "./names";
import type { Product } from "@/lib/catalog/types";
import { arcSpecOf } from "@/lib/studio/footprint";
import { HANG_FIELD } from "@/lib/studio/hang";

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
  /** May a product of it be given a 3D of its own (design_product). */
  takes3d: boolean;
  /** Where a product of it stands, in Hebrew: on a table, on the floor, from the ceiling, on a wall. */
  placement: string;
  /** Other names people use for it ("מפה" for a tablecloth) — what the AI matches a price list by. */
  aliases?: string[];
  /** Up to three of the business's own products in it — what "a product of this category" means here. */
  examples?: string[];
}

const measuredBy = (c: CategoryDef): CategoryInfo["measuredBy"] =>
  c.front ? "width-height" : c.sizing === "stretch" ? "height-only" : c.dims === "round" && !c.oblong ? "diameter" : c.dims === "box" ? "width-depth" : "diameter-or-width-depth";

/** Where a product of a category stands — DERIVED from its layer, anchor and sizing, never typed per
 *  category (a hand-written line per category would drift from what the plan does with it). */
export function placementOf(c: CategoryDef): string {
  if (c.anchor === "wall") return "תלוי לאורך קיר או מוט (וילון, בד)";
  if (c.anchor === "table" || c.defaultLayer === "table") return "על השולחן";
  if (c.defaultLayer === "ceiling") return "תלוי מהתקרה";
  if (c.sizing === "stretch") return "על הרצפה, נמתח לגודל שמשרטטים";
  return "עומד על הרצפה";
}

export function categoriesFor(isSupplier: boolean, examples: ReadonlyMap<string, readonly string[]> = new Map()): CategoryInfo[] {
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
    takes3d: MODEL_CATEGORIES.has(c.id),
    placement: placementOf(c),
    ...(c.aliases?.length ? { aliases: [...c.aliases] } : {}),
    ...(examples.get(c.id)?.length ? { examples: examples.get(c.id)!.slice(0, 3) } : {}),
  }));
}

/** The first few product names per category — list_categories' examples. */
export function examplesOf(list: readonly Pick<Product, "name" | "category" | "archived">[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const p of list) {
    if (p.archived) continue;
    const names = out.get(p.category) ?? [];
    if (names.length < 3) names.push(p.name);
    out.set(p.category, names);
  }
  return out;
}

export interface ProductSummary {
  id: string;
  name: string;
  category: string;
  categoryLabel: string;
  sizeCm: { diameter?: number; width?: number; depth?: number; height?: number };
  /** A curved piece of a ring (a "banana"): how much of the circle it is, and how deep its band. Its diameter is the circle's. */
  arc?: { sweepDegrees: number; bandCm: number };
  /** A chair's seat above the floor, as Eve draws it. Absent when its 3D is a design of its own. */
  seatHeightCm?: number;
  hangHeightCm?: number;
  clearanceCm?: number;
  quoteIncludes?: string;
  /** What the CLIENT pays, in shekels, per priceUnit. */
  price?: number;
  priceUnit: "unit" | "m" | "m2";
  /** What the STUDIO pays — only for a role that sees money. */
  costPrice?: number;
  /** Each live shade: its colour and its own client price when it differs from the product's. */
  shades: { id: string; name: string; colour?: string; price?: number }[];
  spec?: string;
  hasImage: boolean;
  /** A mix that fills drawn flower areas (EVE-211): its price and its stems are per m². */
  flowerMix?: true;
  /** A table's whole design, saved: apply_table_design puts it on tables (EVE-224). */
  tableDesign?: true;
  /** A saved arrangement of several things: place_items puts it down whole. */
  composite?: true;
  /** One of the business's built-in kit rows (editable only in Eve). */
  builtIn?: true;
  /** The category's count fields as set (seats, arms) — what create_products' `fields` writes. */
  fields?: Record<string, number>;
  stockKind?: "owned" | "rented" | "consumable";
  stockQty?: number;
  styleTags?: string[];
  /** The supplier's NAME — only for a role that sees money (as costPrice). */
  supplier?: string;
}

/** get_product's answer: the summary plus what only one row is worth reading — its photos. */
export interface ProductDetail extends ProductSummary {
  imageUrl?: string;
  /** Its 3D made of parts (design_product), as it was sent. */
  design3d?: ModelPart[];
  shades: { id: string; name: string; colour?: string; price?: number; imageUrl?: string }[];
}

/** What a summary needs besides the row: whether the role sees money, and the suppliers' names. */
export interface SummaryContext {
  seesMoney: boolean;
  supplierName?: (id: string) => string | undefined;
}

/** The height a hung row hangs at unless a sketch says otherwise (lib/studio/hang.ts), mm. */
const hangOf = (p: Product): number => (p.layer === "ceiling" ? Number(p.categoryFields?.[HANG_FIELD]) || 0 : 0);

export function summarize(p: Product, ctx: SummaryContext): ProductSummary {
  const seesMoney = ctx.seesMoney;
  const d = p.dimensions;
  const size = { diameter: cm(d.diameterMm), width: cm(d.widthMm), depth: cm(d.depthMm), height: cm(d.heightMm) };
  return {
    id: p.id,
    name: p.name,
    category: p.category,
    categoryLabel: CATEGORY_BY_ID[p.category]?.label ?? p.category,
    sizeCm: Object.fromEntries(Object.entries(size).filter(([, v]) => v !== undefined)),
    ...arcView(p),
    ...(p.category === "chairs" && !p.appearance?.model ? { seatHeightCm: cm(seatHeightOf(p)) } : {}),
    ...(p.unitPrice !== undefined ? { price: p.unitPrice } : {}),
    priceUnit: p.priceUnit ?? "unit",
    ...(seesMoney && p.costPrice !== undefined ? { costPrice: p.costPrice } : {}),
    shades: p.variants
      .filter((v) => !v.archived)
      .map((v) => ({ id: v.id, name: v.name, ...(v.swatch ? { colour: v.swatch } : {}), ...(v.unitPrice !== undefined ? { price: v.unitPrice } : {}) })),
    ...(p.spec ? { spec: p.spec } : {}),
    ...(hangOf(p) ? { hangHeightCm: cm(hangOf(p)) } : {}),
    ...(p.clearanceMm ? { clearanceCm: cm(p.clearanceMm) } : {}),
    ...(p.quoteIncludes ? { quoteIncludes: p.quoteIncludes } : {}),
    hasImage: !!p.imageUrl || p.variants.some((v) => !!v.imageUrl),
    ...(isAreaMix(p) ? { flowerMix: true as const } : {}),
    ...(p.composition ? (isTableSet(p.composition) ? { tableDesign: true as const } : { composite: true as const }) : {}),
    ...(p.builtIn ? { builtIn: true as const } : {}),
    ...countFields(p),
    ...(p.stockKind ? { stockKind: p.stockKind } : {}),
    ...(p.stockQty !== undefined ? { stockQty: p.stockQty } : {}),
    ...(p.styleTags.length ? { styleTags: [...p.styleTags] } : {}),
    ...(seesMoney && p.supplierId && ctx.supplierName?.(p.supplierId) ? { supplier: ctx.supplierName(p.supplierId) } : {}),
  };
}

function arcView(p: Product): Pick<ProductSummary, "arc"> {
  if (p.appearance?.shape !== "arc" || !p.dimensions.diameterMm) return {};
  const { sweepDeg, bandMm } = arcSpecOf(p.dimensions.diameterMm, p.appearance.arc);
  return { arc: { sweepDegrees: Math.round(sweepDeg), bandCm: cm(bandMm)! } };
}

/** The category's settable count fields that hold a number on this row. */
function countFields(p: Product): { fields?: Record<string, number> } {
  const c = CATEGORY_BY_ID[p.category];
  if (!c) return {};
  const out: Record<string, number> = {};
  for (const key of settableFields(c)) {
    const v = p.categoryFields?.[key];
    if (typeof v === "number" && Number.isFinite(v)) out[key] = v;
  }
  return Object.keys(out).length ? { fields: out } : {};
}

export function detail(p: Product, ctx: SummaryContext): ProductDetail {
  const s = summarize(p, ctx);
  const images = new Map(p.variants.map((v) => [v.id, v.imageUrl]));
  const design3d = modelAsShown(p.appearance, p.category, p.variants);
  return {
    ...s,
    ...(p.imageUrl ? { imageUrl: p.imageUrl } : {}),
    ...(design3d ? { design3d } : {}),
    shades: s.shades.map((sh) => (images.get(sh.id) ? { ...sh, imageUrl: images.get(sh.id) } : sh)),
  };
}

/** The live rows that match: every word of the query in the name, spec, category (its other names too) or a
 *  shade, however it is spelled (lib/catalog/search.ts). */
export function searchProducts(list: readonly Product[], query: string | undefined, category: string | undefined): Product[] {
  return list.filter((p) => {
    if (p.archived) return false;
    if (category && p.category !== category) return false;
    if (!query?.trim()) return true;
    const cat = CATEGORY_BY_ID[p.category];
    return wordsMatch([p.name, p.spec ?? "", cat?.label ?? "", ...(cat?.aliases ?? []), ...p.variants.map((v) => v.name)].join(" "), query);
  });
}

/** The size a duplicate check compares: the larger of diameter and width, then depth, then height. */
const sizeKey = (p: Product): number[] => [Math.max(p.dimensions.diameterMm ?? 0, p.dimensions.widthMm ?? 0), p.dimensions.depthMm ?? 0, p.dimensions.heightMm ?? 0];
const near = (a: number, b: number) => (a === 0 && b === 0) || (a > 0 && b > 0 && Math.abs(a - b) <= Math.max(a, b) * 0.05);
/** `short` appears in `long` as whole words ("מפה" in "מפה לבנה", never "מפה" in "מפהקת"). */
const wordsInside = (long: string, short: string) => short.length >= 3 && ` ${long} `.includes(` ${short} `);

/** Live rows that look like the same thing: in ONE category, the same name once folded, or one name
 *  inside the other as whole words with every size within 5% and at least one size given. Groups of
 *  two or more, the biggest first.
 *
 *  PR #91 review: rows with NO size do not match by "inside" (it would be a bare substring test, and
 *  the grouping is transitive: every "מפה …" became one group). Each row's fold and size are worked
 *  out once; equal names are bucketed in one pass, so only the "inside" test compares pairs. */
export function findDuplicates(list: readonly Product[], category?: string): Product[][] {
  const live = list.filter((p) => !p.archived && (!category || p.category === category));
  const parent = new Map<string, string>(live.map((p) => [p.id, p.id]));
  const root = (id: string): string => {
    let r = id;
    while (parent.get(r) !== r) r = parent.get(r)!;
    // Path compression: every row on the way now points at the root.
    for (let at = id; at !== r; ) {
      const next = parent.get(at)!;
      parent.set(at, r);
      at = next;
    }
    return r;
  };
  const join = (a: string, b: string) => parent.set(root(a), root(b));

  type Row = { id: string; name: string; size: number[]; sized: boolean };
  const byCategory = new Map<string, Row[]>();
  for (const p of live) {
    const size = sizeKey(p);
    const row = { id: p.id, name: fold(p.name), size, sized: size.some((v) => v > 0) };
    byCategory.set(p.category, [...(byCategory.get(p.category) ?? []), row]);
  }
  for (const rows of byCategory.values()) {
    // The same name: one bucket per folded name.
    const byName = new Map<string, string>();
    for (const r of rows) {
      const first = byName.get(r.name);
      if (first) join(r.id, first);
      else byName.set(r.name, r.id);
    }
    // One name inside the other: sized rows only.
    const sized = rows.filter((r) => r.sized);
    for (let i = 0; i < sized.length; i++) {
      for (let j = i + 1; j < sized.length; j++) {
        const [a, b] = [sized[i], sized[j]];
        if (a.name === b.name) continue;
        const inside = wordsInside(a.name, b.name) || wordsInside(b.name, a.name);
        if (inside && a.size.every((v, k) => near(v, b.size[k]))) join(a.id, b.id);
      }
    }
  }
  const groups = new Map<string, Product[]>();
  for (const p of live) groups.set(root(p.id), [...(groups.get(root(p.id)) ?? []), p]);
  return [...groups.values()].filter((g) => g.length > 1).sort((x, y) => y.length - x.length);
}

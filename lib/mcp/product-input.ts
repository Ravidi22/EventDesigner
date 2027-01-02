// What an AI app may write into a catalog row, and how it becomes one (EVE-117 step 4). PLAIN and pure:
// the tools in ./tools.ts hand it what the AI sent (already shape-checked by the tool's zod schema)
// and the business's own suppliers; check:mcp-tools runs it.
//
// The AI speaks the person's units — CENTIMETRES, shekels, a supplier by its name — and never names
// what the plan or the 3D room derive (the look, the plane, a composite's parts, a flower spec; a 3D
// design is ./tools-models.ts's), an id (minted here, DECIDE-11) or who may see the row (always private, DECIDE-5). A refusal is a
// Hebrew sentence the person can act on (DECIDE-10): the AI reads it back to them.
//
// Edits never remove: a shade the AI does not name stays as it was (DECIDE-4 — create and edit, never
// delete), and a row whose shape was drawn in Eve's editor keeps its sizes until it is resized there.
import { CATEGORY_BY_ID, type CategoryDef } from "@/lib/catalog/categories";
import { chairDesignOf, chairDesignPatch, SEAT_MM, SEAT_UNDER_TOP_MM } from "@/lib/catalog/chair";
import { creatableCategories } from "@/lib/catalog/built-in";
import { CATEGORIES } from "@/lib/catalog/categories";
import { AISLE_CATEGORY } from "@/lib/catalog/aisle";
import { COMPOSITE_CATEGORY } from "@/lib/catalog/composition";
import { MAX_SIZE_MM, productProblem } from "@/lib/catalog/product-values";
import { fold, supplierNameTaken } from "./names";
import { isAreaMix } from "@/lib/design-document/flower-area";
import { HANG_FIELD, HANG_MAX_MM } from "@/lib/studio/hang";
import { defaultShapeOf, recategorized } from "@/lib/catalog/product-rules";
import { FRONT_THICK_MM, QUOTE_INCLUDES_MAX, usesDiameter, type MapAppearance, type MapShape, type PriceUnit, type Product, type StockKind, type Variant } from "@/lib/catalog/types";

/** Sizes as a person types them: centimetres. */
export interface SizeCm {
  diameter?: number;
  width?: number;
  depth?: number;
  height?: number;
}

export interface ShadeInput {
  name: string;
  /** "#rrggbb" or "#rgb". */
  colour?: string;
  /** This shade's own client price, when it differs from the row's. */
  price?: number;
}

/** A new product, as the AI hands it. */
export interface ProductInput {
  name: string;
  category: string;
  sizeCm?: SizeCm;
  seatHeightCm?: number;
  fields?: Record<string, number>;
  spec?: string;
  hangHeightCm?: number;
  clearanceCm?: number;
  quoteIncludes?: string;
  price?: number;
  priceUnit?: PriceUnit;
  costPrice?: number;
  supplier?: string;
  stockKind?: StockKind;
  stockQty?: number;
  styleTags?: string[];
  shades?: ShadeInput[];
}

/** An edit: only what is given changes. `null` clears a value that may be empty. */
export interface ProductChanges {
  name?: string;
  category?: string;
  sizeCm?: SizeCm;
  seatHeightCm?: number;
  fields?: Record<string, number>;
  spec?: string | null;
  hangHeightCm?: number | null;
  clearanceCm?: number | null;
  quoteIncludes?: string | null;
  price?: number | null;
  priceUnit?: PriceUnit;
  costPrice?: number | null;
  supplier?: string | null;
  stockKind?: StockKind;
  stockQty?: number | null;
  styleTags?: string[];
  shades?: ShadeInput[];
}

export interface InputContext {
  isSupplier: boolean;
  /** ROLE_CAPABILITIES[role].money: may set the cost price and the supplier. */
  seesMoney: boolean;
  /** The business's own suppliers — a supplier is named, never given by id. */
  suppliers: readonly { id: string; name: string }[];
  newId: () => string;
}

export type Built = { product: Product } | { error: string };

/** Categories whose rows are made of other rows or lined with one — built in Eve's own editor. */
export const EDITOR_ONLY_CATEGORIES: ReadonlySet<string> = new Set([COMPOSITE_CATEGORY, AISLE_CATEGORY]);

/** May an AI make (or move) a row into category `id` for this business. */
export function aiCreatable(id: string, isSupplier: boolean): boolean {
  if (EDITOR_ONLY_CATEGORIES.has(id)) return false;
  return creatableCategories(CATEGORIES, isSupplier).some((c) => c.id === id);
}

/** The count fields an AI may set: the category's own, but never a flower arrangement's stem count,
 *  which is the sum of its flower lines (lib/catalog/flowers.ts) — and those are out of round 1. */
export const settableFields = (c: CategoryDef): string[] => c.fields.map((f) => f.key).filter((k) => !(c.flowers && k === "stems"));

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const mm = (cm: number | undefined) => (cm === undefined ? undefined : Math.round(cm * 10));

/** The shortest part of a label that may name a category: a two-letter fragment is a guess. */
const MIN_FRAGMENT = 3;

/** A category by its id or its Hebrew label (or an old name of it) — or by part of one, at least
 *  MIN_FRAGMENT letters, when exactly one category has it ("אגרטלים" for "אגרטלים וכלים"); two that
 *  do is no answer. The tool's answer names the category it chose (summarize), so a guess shows. */
export function categoryFor(text: string): CategoryDef | undefined {
  const byId = CATEGORY_BY_ID[text];
  if (byId) return byId;
  const want = fold(text);
  if (!want) return undefined;
  const exact = CATEGORIES.find((c) => fold(c.label) === want || c.aliases?.some((a) => fold(a) === want));
  if (exact) return exact;
  if ([...want].length < MIN_FRAGMENT) return undefined;
  const partial = CATEGORIES.filter((c) => fold(c.label).includes(want) || c.aliases?.some((a) => fold(a).includes(want)));
  return partial.length === 1 ? partial[0] : undefined;
}

function categoryProblem(c: CategoryDef | undefined, text: string, isSupplier: boolean): string | null {
  if (!c) return `אין בקטלוג קטגוריה "${text}" - בחרו אחת מ־list_categories.`;
  if (EDITOR_ONLY_CATEGORIES.has(c.id)) return `"${c.label}" נבנית מפריטים אחרים - יוצרים אותה ב־Eve עצמה.`;
  if (!aiCreatable(c.id, isSupplier)) {
    return c.supplierOnly ? `"${c.label}" היא קטגוריה של ספקים - פרחים נבחרים בשורות המפרט של סידור פרחים.` : `"${c.label}" היא קטגוריה מובנית - יש בקטלוג פריט אחד כזה, ועורכים אותו ב־Eve.`;
  }
  return null;
}

/** What is missing or contradictory in a row's sizes for its category and shape — or null. */
export function sizeProblem(p: Product, c: CategoryDef): string | null {
  if (c.usualSize) return null;
  const d = p.dimensions;
  const front = p.appearance?.plane === "front";
  const round = !front && usesDiameter(p.appearance?.shape ?? (d.diameterMm ? "circle" : "rect"));
  if (c.needsHeight !== false && !(d.heightMm > 0)) return `ל"${p.name}" חסר גובה (ס״מ).`;
  if (c.sizing === "stretch") return null;
  if (round) return d.diameterMm && d.diameterMm > 0 ? null : `ל"${p.name}" חסר קוטר (ס״מ).`;
  if (!(d.widthMm && d.widthMm > 0)) return `ל"${p.name}" חסר רוחב (ס״מ).`;
  if (!front && !(d.depthMm && d.depthMm > 0)) return `ל"${p.name}" חסר עומק (ס״מ).`;
  return null;
}

/** Sizes the AI gave, checked against what the category is measured by. */
function sizeInputProblem(size: SizeCm | undefined, c: CategoryDef): string | null {
  if (!size) return null;
  for (const [k, v] of Object.entries(size)) {
    if (v !== undefined && !(Number.isFinite(v) && v >= 0 && v * 10 <= MAX_SIZE_MM)) return `המידה "${k}" לא תקינה - מספר ס״מ, 0 או יותר.`;
  }
  const hasRound = size.diameter !== undefined;
  const hasBox = size.width !== undefined || size.depth !== undefined;
  if (hasRound && hasBox) return "מידה עגולה (קוטר) או רוחב ועומק - לא שניהם.";
  if (c.front && hasRound) return `"${c.label}" נמדדת ברוחב ובגובה, בלי קוטר.`;
  if (c.sizing === "stretch" && (hasRound || hasBox)) return `"${c.label}" נמתחת לפי המקום בתוכנית - יש לה רק גובה.`;
  if (c.dims === "round" && !c.oblong && hasBox) return `"${c.label}" נמדדת בקוטר, לא ברוחב ועומק.`;
  if (c.dims === "box" && hasRound) return `"${c.label}" נמדדת ברוחב ועומק, לא בקוטר.`;
  return null;
}

function fieldsProblem(fields: Record<string, number> | undefined, c: CategoryDef): string | null {
  if (!fields) return null;
  const allowed = settableFields(c);
  for (const [k, v] of Object.entries(fields)) {
    if (!allowed.includes(k)) return allowed.length ? `ל"${c.label}" אין שדה "${k}" - השדות: ${allowed.join(", ")}.` : `ל"${c.label}" אין שדות ספירה.`;
    if (!(Number.isInteger(v) && v >= 0 && v <= 10_000)) return `השדה "${k}" הוא מספר שלם, 0 או יותר.`;
  }
  return null;
}

/** The supplier named, among the business's own — or a sentence. */
function supplierOf(name: string, ctx: InputContext): { id: string } | { error: string } {
  // The same match create_supplier/update_supplier refuse a duplicate name by (./names.ts).
  const found = supplierNameTaken(name, ctx.suppliers);
  if (found) return { id: found.id };
  const known = ctx.suppliers.slice(0, 20).map((s) => s.name);
  // Only a role that sees money names a supplier, and that role may add one (create_supplier).
  return { error: known.length ? `אין ספק בשם "${name}". הספקים בקטלוג: ${known.join(", ")}. ספק חדש אפשר להוסיף עם create_supplier.` : `אין ספק בשם "${name}" - עדיין אין ספקים בקטלוג; אפשר להוסיף אותו עם create_supplier.` };
}

function tagsOf(tags: readonly string[]): string[] {
  return [...new Set(tags.map((t) => t.trim()).filter(Boolean))];
}

function shadesProblem(shades: readonly ShadeInput[]): string | null {
  const seen = new Set<string>();
  for (const s of shades) {
    const name = s.name.trim();
    if (!name) return "לכל גוון צריך שם.";
    if (seen.has(fold(name))) return `הגוון "${name}" מופיע פעמיים.`;
    seen.add(fold(name));
    if (s.colour !== undefined && !HEX.test(s.colour)) return `הצבע של "${name}" צריך להיות hex, למשל #c8a24a.`;
  }
  return null;
}

const shadeOf = (s: ShadeInput, id: string): Variant => ({
  id,
  name: s.name.trim(),
  ...(s.colour ? { swatch: s.colour.toLowerCase() } : {}),
  ...(s.price !== undefined ? { unitPrice: s.price } : {}),
});

/** The shades after an edit: each named one updated (and brought back if it was archived), each new
 *  one added; one not named stays exactly as it was. */
function mergedShades(existing: readonly Variant[], given: readonly ShadeInput[], newId: () => string): Variant[] {
  const out = existing.map((v) => ({ ...v }));
  for (const s of given) {
    const at = out.findIndex((v) => fold(v.name) === fold(s.name));
    if (at < 0) {
      out.push(shadeOf(s, newId()));
      continue;
    }
    // A shade the AI names is live again: its archived flag is dropped.
    const { archived, ...live } = out[at];
    out[at] = {
      ...live,
      ...(s.colour ? { swatch: s.colour.toLowerCase() } : {}),
      ...(s.price !== undefined ? { unitPrice: s.price } : {}),
    };
  }
  return out;
}

/** The first shape the plan draws a NEW row of `c` with, from the sizes given. */
function seedShape(c: CategoryDef, size: SizeCm | undefined): MapShape {
  if (c.front) return "rect";
  if (size?.diameter !== undefined) return "circle";
  if (size?.width !== undefined || size?.depth !== undefined) return "rect";
  return defaultShapeOf(c);
}

/** A new private row from what the AI sent — what the drawer's blank product would be, filled in. */
export function newProductFrom(input: ProductInput, ctx: InputContext): Built {
  const name = input.name.trim();
  if (!name) return { error: "לכל מוצר צריך שם." };
  const c = categoryFor(input.category);
  const refused = categoryProblem(c, input.category, ctx.isSupplier);
  if (refused || !c) return { error: refused ?? "" };
  const problem = sizeInputProblem(input.sizeCm, c) ?? fieldsProblem(input.fields, c) ?? shadesProblem(input.shades ?? []);
  if (problem) return { error: problem };
  if (!ctx.seesMoney && (input.costPrice !== undefined || input.supplier !== undefined)) return { error: "העלות והספק נראים רק למי שרואה מחירים בעסק." };
  const supplier = input.supplier !== undefined ? supplierOf(input.supplier, ctx) : undefined;
  if (supplier && "error" in supplier) return supplier;

  const size = input.sizeCm ?? {};
  const shape = seedShape(c, input.sizeCm);
  const round = !c.front && usesDiameter(shape);
  const priceUnit = input.priceUnit ?? c.defaultPriceUnit ?? "unit";
  const stockKind = input.stockKind ?? c.defaultStock ?? "owned";
  const product: Product = {
    id: ctx.newId(),
    name,
    category: c.id,
    layer: c.defaultLayer,
    dimensions: {
      heightMm: mm(size.height) ?? c.defaultHeightMm ?? 0,
      ...(round ? { diameterMm: mm(size.diameter) } : {}),
      ...(!round && c.sizing !== "stretch" ? { widthMm: mm(size.width) } : {}),
      ...(c.front ? { depthMm: FRONT_THICK_MM } : !round && c.sizing !== "stretch" ? { depthMm: mm(size.depth) } : {}),
    },
    categoryFields: { ...(input.fields ?? {}) },
    ...(input.spec?.trim() ? { spec: input.spec.trim() } : {}),
    ...(input.price !== undefined ? { unitPrice: input.price } : {}),
    ...(priceUnit !== "unit" ? { priceUnit } : {}),
    ...(input.costPrice !== undefined ? { costPrice: input.costPrice } : {}),
    ...(supplier ? { supplierId: supplier.id } : {}),
    ...(stockKind !== "owned" ? { stockKind } : {}),
    ...(input.stockQty !== undefined ? { stockQty: input.stockQty } : {}),
    styleTags: tagsOf(input.styleTags ?? []),
    variants: (input.shades ?? []).map((s) => shadeOf(s, ctx.newId())),
    // As the drawer seeds it (app/(app)/catalog/product-drawer.tsx blankProduct): the shape the sizes
    // measure, nothing written inside it, a front category's panel on the front plane. Private.
    appearance: c.front ? { shape: "rect", content: "none", plane: "front" } : { shape, content: "none" },
    visibility: "private",
  };
  const placed = withPlacing(product, input, c);
  if ("error" in placed) return placed;
  const sized = checked(placed.product, c);
  return "error" in sized || input.seatHeightCm === undefined ? sized : withSeat(product, input.seatHeightCm);
}

function checked(product: Product, c: CategoryDef): Built {
  const problem = sizeProblem(product, c) ?? productProblem(product);
  return problem ? { error: problem } : { product };
}

/** A look whose sizes are its two or three numbers — not a hand-drawn outline, not a front panel, not
 *  one of the fancier plan shapes (a crescent's size is more than a box). */
const SIMPLE_SHAPES: ReadonlySet<MapShape> = new Set(["rect", "circle", "square", "ellipse"]);
export const simpleLook = (p: Product): boolean => !p.appearance || (!p.appearance.plane && SIMPLE_SHAPES.has(p.appearance.shape) && !p.appearance.outline);

/** Why no AI tool may change this row at all, or null. Archived, composite and aisle rows are Eve's
 *  alone — every write tool asks this one question (update_product, attach_photo; PR #54 review). */
export function editRefusal(p: Pick<Product, "name" | "archived" | "composition" | "category">): string | null {
  if (p.archived) return `"${p.name}" בארכיון - מחזירים אותו ב־Eve קודם.`;
  if (p.composition || EDITOR_ONLY_CATEGORIES.has(p.category)) return `"${p.name}" נבנה מפריטים אחרים - עורכים אותו ב־Eve.`;
  return null;
}

/** `existing` with the AI's changes — read, modify, and the caller writes it whole. */
export function changedProduct(existing: Product, changes: ProductChanges, ctx: InputContext): Built {
  const refusal = editRefusal(existing);
  if (refusal) return { error: refusal };
  if (!ctx.seesMoney && (changes.costPrice !== undefined || changes.supplier !== undefined)) return { error: "העלות והספק נראים רק למי שרואה מחירים בעסק." };

  let p: Product = { ...existing, dimensions: { ...existing.dimensions }, categoryFields: { ...existing.categoryFields } };
  if (changes.category !== undefined) {
    const c = categoryFor(changes.category);
    // An unknown category is "no such category", whatever the row is (PR #53 review).
    if (!c) return { error: categoryProblem(undefined, changes.category, ctx.isSupplier) ?? "" };
    if (c.id !== existing.category) {
      if (existing.builtIn) return { error: `"${existing.name}" הוא פריט מובנה - הקטגוריה שלו קבועה.` };
      // Its flowers and its price are per m² of an area, which no other category has: refiled, they would
      // be a price per piece. Asked of the row as it IS, before the category changes under it.
      if (isAreaMix(existing)) return { error: `"${existing.name}" הוא מיקס לאזור פרחים - הקטגוריה שלו קבועה.` };
      const refused = categoryProblem(c, changes.category, ctx.isSupplier);
      if (refused || !c) return { error: refused ?? "" };
      p = recategorized(p, c.id);
    }
  }
  const c = CATEGORY_BY_ID[p.category];
  if (!c) return { error: `הקטגוריה של "${existing.name}" לא מוכרת - עורכים אותו ב־Eve.` };

  if (changes.name !== undefined) {
    const name = changes.name.trim();
    if (!name) return { error: "לכל מוצר צריך שם." };
    p.name = name;
  }
  const size = changes.sizeCm;
  if (size && Object.values(size).some((v) => v !== undefined)) {
    const problem = sizeInputProblem(size, c);
    if (problem) return { error: problem };
    // A front panel's height is its face's (and a round face's diameter moves with it), and a drawn
    // outline is rescaled to its sizes — both are the editor's.
    const footprint = size.diameter !== undefined || size.width !== undefined || size.depth !== undefined;
    if ((footprint || p.appearance?.plane === "front") && !simpleLook(p)) return { error: `הצורה של "${p.name}" צוירה בעורך של Eve - משנים את המידות שלה שם.` };
    if (size.height !== undefined) p.dimensions.heightMm = mm(size.height) ?? 0;
    if (size.diameter !== undefined) {
      p.dimensions = { ...p.dimensions, diameterMm: mm(size.diameter), widthMm: undefined, depthMm: undefined };
      if (p.appearance) p.appearance = { ...p.appearance, shape: usesDiameter(p.appearance.shape) ? p.appearance.shape : "circle" };
    } else if (size.width !== undefined || size.depth !== undefined) {
      const wasRound = !!p.dimensions.diameterMm && (!p.appearance || usesDiameter(p.appearance.shape));
      p.dimensions = {
        ...p.dimensions,
        diameterMm: undefined,
        widthMm: size.width !== undefined ? mm(size.width) : wasRound ? p.dimensions.diameterMm : p.dimensions.widthMm,
        depthMm: size.depth !== undefined ? mm(size.depth) : wasRound ? p.dimensions.diameterMm : p.dimensions.depthMm,
      };
      if (p.appearance && usesDiameter(p.appearance.shape)) p.appearance = { ...p.appearance, shape: "rect" };
    }
  }
  if (changes.seatHeightCm !== undefined) {
    const seated = withSeat(p, changes.seatHeightCm);
    if ("error" in seated) return seated;
    p = seated.product;
  }
  const fieldProblem = fieldsProblem(changes.fields, c);
  if (fieldProblem) return { error: fieldProblem };
  if (changes.fields) p.categoryFields = { ...p.categoryFields, ...changes.fields };

  const placed = withPlacing(p, changes, c);
  if ("error" in placed) return placed;
  p = placed.product;
  if (changes.spec !== undefined) p.spec = changes.spec?.trim() || undefined;
  if (changes.price !== undefined) p.unitPrice = changes.price ?? undefined;
  // An area mix (EVE-211) is priced per m² whatever is asked: said, not written over in silence.
  if (changes.priceUnit !== undefined && changes.priceUnit !== "m2" && isAreaMix(p)) return { error: `"${p.name}" הוא מיקס לאזור פרחים, והמחיר שלו תמיד למ״ר.` };
  if (changes.priceUnit !== undefined) p.priceUnit = changes.priceUnit === "unit" ? undefined : changes.priceUnit;
  if (changes.costPrice !== undefined) p.costPrice = changes.costPrice ?? undefined;
  if (changes.supplier !== undefined) {
    if (changes.supplier === null) p.supplierId = undefined;
    else {
      const s = supplierOf(changes.supplier, ctx);
      if ("error" in s) return s;
      p.supplierId = s.id;
    }
  }
  if (changes.stockKind !== undefined) p.stockKind = changes.stockKind === "owned" ? undefined : changes.stockKind;
  if (changes.stockQty !== undefined) p.stockQty = changes.stockQty ?? undefined;
  if (changes.styleTags !== undefined) p.styleTags = tagsOf(changes.styleTags);
  if (changes.shades) {
    const problem = shadesProblem(changes.shades);
    if (problem) return { error: problem };
    p.variants = mergedShades(p.variants, changes.shades, ctx.newId);
  }
  return checked(p, c);
}

/** `p` with what the drawer asks of an item's place and its quote line: how high a hung one hangs, the clear
 *  room it needs, what the client reads it includes. Not named = as it is; null clears. */
function withPlacing(p: Product, given: Pick<ProductChanges, "hangHeightCm" | "clearanceCm" | "quoteIncludes">, c: CategoryDef): Built {
  let next = p;
  if (given.hangHeightCm !== undefined) {
    const { [HANG_FIELD]: _was, ...rest } = p.categoryFields;
    void _was;
    if (given.hangHeightCm !== null) {
      if (p.layer !== "ceiling" || c.anchor === "wall") return { error: `"${p.name}" לא נתלה מהתקרה, ולכן אין לו גובה תלייה.` };
      if (!(given.hangHeightCm > 0 && given.hangHeightCm * 10 <= HANG_MAX_MM)) return { error: `גובה התלייה צריך להיות בין 1 ל־${HANG_MAX_MM / 10} ס״מ.` };
    }
    next = { ...next, categoryFields: given.hangHeightCm === null ? rest : { ...rest, [HANG_FIELD]: Math.round(given.hangHeightCm * 10) } };
  }
  if (given.clearanceCm !== undefined) next = { ...next, clearanceMm: given.clearanceCm ? Math.round(given.clearanceCm * 10) : undefined };
  if (given.quoteIncludes !== undefined) {
    const text = given.quoteIncludes?.trim();
    if (text && text.length > QUOTE_INCLUDES_MAX) return { error: `"מה כולל" ארוך מדי - עד ${QUOTE_INCLUDES_MAX} תווים.` };
    next = { ...next, quoteIncludes: text || undefined };
  }
  return { product: next };
}

/** `p` with its seat at `cm` above the floor (MapAppearance.chair, as the drawer's גובה המושב writes it), or
 *  why not: a chair's alone, in the editor's bounds, with room for a back over it. Its height stays. */
function withSeat(p: Product, seatCm: number): Built {
  if (p.category !== "chairs") return { error: `גובה מושב יש רק לכיסאות, ו"${p.name}" בקטגוריה אחרת.` };
  if (p.appearance?.model) return { error: `ל"${p.name}" יש עיצוב תלת־ממד משלו - גובה המושב הוא חלק מהעיצוב, ומשנים אותו ב־design_product.` };
  const seatMm = Math.round(seatCm * 10);
  const top = Math.min(SEAT_MM[1], p.dimensions.heightMm - SEAT_UNDER_TOP_MM);
  if (seatMm < SEAT_MM[0] || seatMm > top) return { error: `גובה המושב של "${p.name}" צריך להיות בין ${SEAT_MM[0] / 10} ל־${Math.floor(top / 10)} ס״מ (הכיסא כולו בגובה ${p.dimensions.heightMm / 10} ס״מ).` };
  const look = p.appearance ?? { shape: "rect" as const, content: "none" as const };
  return { product: { ...p, appearance: { ...look, chair: chairDesignPatch(chairDesignOf(look), { seatMm }) as MapAppearance["chair"] } } };
}

/** What changed, in field names — for the audit row and the tool's answer. */
export const changedKeys = (changes: ProductChanges): string[] => Object.entries(changes).filter(([, v]) => !emptyChange(v)).map(([k]) => k);

/** Not given, or given empty (`{}`, `[]`): an empty object or list changes nothing, and must not
 *  rewrite the row or leave an audit line saying it did (PR #53 review). null is a change: it clears. */
export const emptyChange = (v: unknown): boolean =>
  v === undefined || (Array.isArray(v) ? v.length === 0 : v !== null && typeof v === "object" && Object.keys(v).length === 0);

/** The changes without the empty ones — what changedProduct is handed. */
export const meaningfulChanges = (changes: ProductChanges): ProductChanges =>
  Object.fromEntries(Object.entries(changes).filter(([, v]) => !emptyChange(v))) as ProductChanges;

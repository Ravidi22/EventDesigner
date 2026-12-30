// What an AI says about an event's CLIENT, turned into what Eve keeps (EVE-212, spec 2026-12-28 §5): which
// items are open to them, and what a proposal of theirs may start from. By the words the person uses, all
// of it or nothing. `check:mcp-tools`.
//
// PURE. The refusals are Hebrew: the AI reads them back to the person.
import { CATEGORY_BY_ID } from "@/lib/catalog/categories";
import { CLIENT_OPENABLE, LAYOUT_GAPS, type ClientAccess, type ClientPrices, type LayoutStyle, type TemplateOffer } from "@/lib/client-portal/access";

type Named = { id: string; name: string };
export interface AccessKnown {
  access: ClientAccess;
  rows: readonly (Named & { category: string })[];
  tables: readonly Named[];
  sketches: readonly Named[];
}

export interface AccessInput {
  open?: { categories?: string[]; items?: string[] };
  close?: { categories?: string[]; items?: string[] };
  prices?: ClientPrices;
  emptyHall?: boolean;
  templates?: { styles?: LayoutStyle[]; tables?: string[]; gapCm?: number; reserveTables?: number; savedSketches?: string[] } | null;
}

const OPTIONS_MAX = 20;
const fold = (s: string) => s.normalize("NFKC").toLocaleLowerCase("he").replace(/["'״׳]/g, "").replace(/\s+/g, " ").trim();
const categoryLabel = (id: string) => CATEGORY_BY_ID[id]?.label ?? id;

type Miss = { error: string; options?: unknown };
/** One of a list by its name, or by the id a refusal offered. */
function named<T extends Named>(list: readonly T[], wanted: string, what: string): T | Miss {
  const byId = list.find((x) => x.id === wanted);
  if (byId) return byId;
  const hits = list.filter((x) => fold(x.name) === fold(wanted));
  if (hits.length === 1) return hits[0];
  if (hits.length) return { error: `יש כמה ${what} בשם ״${wanted}״. שלחו את המזהה של אחד מהם.`, options: hits.slice(0, OPTIONS_MAX).map(({ id, name }) => ({ id, name })) };
  const near = list.filter((x) => fold(x.name).includes(fold(wanted)));
  return { error: `אין ״${wanted}״ בין ה${what} שאפשר לבחור.`, ...(near.length ? { options: near.slice(0, OPTIONS_MAX).map((x) => x.name) } : {}) };
}

/** The access after the change: only what is named moves. */
export function accessAfter(known: AccessKnown, input: AccessInput): { access: ClientAccess } | Miss {
  const { rows } = known;
  const next: ClientAccess = { ...known.access, openCategories: [...known.access.openCategories], openItems: [...known.access.openItems], closedItems: [...known.access.closedItems] };
  const drop = (list: string[], id: string) => list.filter((x) => x !== id);

  for (const [on, group] of [[false, input.close], [true, input.open]] as const) {
    for (const wanted of group?.categories ?? []) {
      const id = CLIENT_OPENABLE.find((c) => c === wanted || fold(categoryLabel(c)) === fold(wanted));
      if (!id) return { error: `״${wanted}״ אינה קטגוריה שאפשר לפתוח ללקוח.`, options: CLIENT_OPENABLE.map(categoryLabel) };
      const own = new Set(rows.filter((r) => r.category === id).map((r) => r.id));
      next.openCategories = on ? [...drop(next.openCategories, id), id] : drop(next.openCategories, id);
      // The exceptions of the other state mean nothing in this one, as on the screen.
      next.openItems = next.openItems.filter((x) => !own.has(x));
      next.closedItems = next.closedItems.filter((x) => !own.has(x));
    }
    for (const wanted of group?.items ?? []) {
      const row = named(rows, wanted, "פריטים");
      if ("error" in row) return row;
      const whole = next.openCategories.includes(row.category);
      if (whole) next.closedItems = on ? drop(next.closedItems, row.id) : [...drop(next.closedItems, row.id), row.id];
      else next.openItems = on ? [...drop(next.openItems, row.id), row.id] : drop(next.openItems, row.id);
    }
  }
  if (input.prices !== undefined) next.prices = input.prices;

  if (input.emptyHall !== undefined || input.templates !== undefined) {
    const was = next.start ?? { emptyHall: false, templates: null };
    let templates = input.templates === undefined ? was.templates : null;
    if (input.templates) {
      const offer = offerAfter(known, was.templates, input.templates);
      if ("error" in offer) return offer;
      templates = offer;
    }
    const emptyHall = input.emptyHall ?? was.emptyHall;
    next.start = emptyHall || templates ? { emptyHall, templates } : null;
  }
  return { access: next };
}

/** An offer of layouts with what was named changed. */
export function offerAfter(known: Pick<AccessKnown, "tables" | "sketches">, was: TemplateOffer | null, input: NonNullable<AccessInput["templates"]>): TemplateOffer | Miss {
  const offer: TemplateOffer = was ?? { styles: ["grid", "staggered"], tableIds: [], gapMm: 1500, reserve: 0, savedSketchIds: [] };
  const ids = (list: readonly Named[], names: readonly string[], what: string): string[] | Miss => {
    const out: string[] = [];
    for (const n of names) {
      const hit = named(list, n, what);
      if ("error" in hit) return hit;
      out.push(hit.id);
    }
    return [...new Set(out)];
  };
  const tableIds = input.tables ? ids(known.tables, input.tables, "שולחנות") : offer.tableIds;
  if ("error" in tableIds) return tableIds;
  const savedSketchIds = input.savedSketches ? ids(known.sketches, input.savedSketches, "סקיצות שמורות") : offer.savedSketchIds;
  if ("error" in savedSketchIds) return savedSketchIds;
  const styles = input.styles ?? offer.styles;
  if (!styles.length) return { error: "צריך לפחות סידור אחד. כדי לא להציע תבניות שלחו templates: null." };
  if (styles.includes("saved") && !savedSketchIds.length) return { error: "כדי להציע סקיצה שמורה צריך לבחור איזו (savedSketches).", options: known.sketches.map((s) => s.name) };
  return { styles, tableIds, gapMm: input.gapCm !== undefined ? input.gapCm * 10 : offer.gapMm, reserve: input.reserveTables ?? offer.reserve, savedSketchIds };
}

export const GAPS_CM = LAYOUT_GAPS.map((mm) => mm / 10);

/** What is open now, in the person's words. */
export function accessView({ access, rows, tables, sketches }: AccessKnown) {
  const nameOf = (list: readonly Named[], ids: readonly string[]) => ids.map((id) => list.find((x) => x.id === id)?.name).filter((n): n is string => !!n);
  const t = access.start?.templates;
  return {
    tables: "Always the client's to move, add and remove.",
    categories: CLIENT_OPENABLE.filter((c) => rows.some((r) => r.category === c)).map((c) => {
      const own = new Set(rows.filter((r) => r.category === c).map((r) => r.id));
      const open = access.openCategories.includes(c);
      const except = nameOf(rows, (open ? access.closedItems : access.openItems).filter((id) => own.has(id)));
      return { category: categoryLabel(c), open, products: own.size, ...(except.length ? (open ? { closedItems: except } : { openItems: except }) : {}) };
    }),
    prices: access.prices,
    start: {
      studioSketch: true,
      emptyHall: access.start?.emptyHall ?? false,
      templates: t ? { styles: t.styles, tables: nameOf(tables, t.tableIds), gapCm: t.gapMm / 10, reserveTables: t.reserve, savedSketches: nameOf(sketches, t.savedSketchIds) } : null,
    },
    savedSketchesOfThisVenue: sketches.map((s) => s.name),
  };
}

// What an event's client may do besides moving tables (EVE-212, spec 2026-12-28 §2.1, §2.4). PURE: the
// server's filter, the designer's card, the client's screen and the self-check read the same rules.
import { isAreaMix } from "@/lib/catalog/area-mix";
import type { Product } from "@/lib/catalog/types";

/** What the client sees of money: nothing, the issued quote, or that and each open item's client price. */
export type ClientPrices = "off" | "quote" | "items";

export type LayoutStyle = "grid" | "staggered" | "long-rows" | "venue" | "saved";
export const LAYOUT_STYLES: readonly LayoutStyle[] = ["grid", "staggered", "long-rows", "venue", "saved"];
export const LAYOUT_GAPS = [1200, 1500, 1800] as const;

/** The table layouts a client may start from. The layouts themselves are worked out from the guest
 *  count and the venue when they are looked at, never stored. */
export interface TemplateOffer {
  styles: LayoutStyle[];
  /** The studio's table rows to lay with (product ids). */
  tableIds: string[];
  /** Edge to edge, the chairs aside. */
  gapMm: number;
  /** Reserve tables beyond the guests'. */
  reserve: number;
  /** Saved sketches of this studio, for "saved". */
  savedSketchIds: string[];
}

export interface ClientStart {
  emptyHall: boolean;
  templates: TemplateOffer | null;
}

export interface ClientAccess {
  openCategories: string[];
  /** Product ids open inside a category that is closed. */
  openItems: string[];
  /** Product ids closed inside a category that is open. */
  closedItems: string[];
  prices: ClientPrices;
  /** Null = every proposal starts from the studio's own drawing. */
  start: ClientStart | null;
}

/** An event nobody set anything for: tables only, as before this existed. */
export const NO_ACCESS: ClientAccess = { openCategories: [], openItems: [], closedItems: [], prices: "off", start: null };

/** The categories a designer may open AT ALL. Not here, and why: stages and their pieces are laid by
 *  the fill tool; curtains, rods, ceiling cloths and LED hang on rails and spans; a קאנט is a band round
 *  a block; aisles and composites are one row placed as many; a place setting is per seat (DECIDE 6). */
export const CLIENT_OPENABLE = [
  "tablecloths",
  "centerpieces",
  "flower-arrangements",
  "vases",
  "candlesticks",
  "lamps",
  "chairs",
  "sofas",
  "game-tables",
  "bars",
  "chuppahs",
  "arches",
  "gates",
  "backdrops",
  "trees",
  "columns",
  "rugs",
  "dance-floors",
  "chandeliers",
] as const;
const OPENABLE: ReadonlySet<string> = new Set(CLIENT_OPENABLE);

type OpenRow = Pick<Product, "id" | "category" | "archived"> & Partial<Pick<Product, "composition" | "appearance">>;

/** A row that CAN be opened: of one of the categories above, and one thing. A composite is many, and an
 *  area mix is sold by the m² of an area the studio draws. */
export function canOpen(product: OpenRow): boolean {
  return OPENABLE.has(product.category) && !product.composition && !isAreaMix(product as Product);
}

/** Whether this event's client may place, swap, move and remove this row. An archived row is open to
 *  nobody. Every shade of an open row is open (DECIDE 5). */
export function isOpenFor(product: OpenRow, access: ClientAccess): boolean {
  if (product.archived || !canOpen(product)) return false;
  return access.openCategories.includes(product.category) ? !access.closedItems.includes(product.id) : access.openItems.includes(product.id);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const strings = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string"))] : []);
const MAX_ITEMS = 2000;

/** What a browser sent, as an access. `owned` = the studio's products, `tables` its table rows,
 *  `sketches` its saved sketches: an id of anybody else's is left out, never named. */
export function cleanAccess(sent: unknown, known: { owned: ReadonlyMap<string, { category: string }>; tables: ReadonlySet<string>; sketches: ReadonlySet<string> }): ClientAccess {
  const s = (sent && typeof sent === "object" ? sent : {}) as Partial<Record<keyof ClientAccess, unknown>>;
  const openCategories = strings(s.openCategories).filter((c) => OPENABLE.has(c));
  const items = (v: unknown, inOpen: boolean) =>
    strings(v)
      .filter((id) => {
        const category = UUID_RE.test(id) ? known.owned.get(id)?.category : undefined;
        return category !== undefined && OPENABLE.has(category) && openCategories.includes(category) === inOpen;
      })
      .slice(0, MAX_ITEMS);
  return {
    openCategories,
    openItems: items(s.openItems, false),
    closedItems: items(s.closedItems, true),
    prices: s.prices === "quote" || s.prices === "items" ? s.prices : "off",
    start: cleanStart(s.start, known),
  };
}

function cleanStart(sent: unknown, known: { tables: ReadonlySet<string>; sketches: ReadonlySet<string> }): ClientStart | null {
  if (!sent || typeof sent !== "object") return null;
  const s = sent as { emptyHall?: unknown; templates?: unknown };
  const t = (s.templates && typeof s.templates === "object" ? s.templates : null) as Partial<Record<keyof TemplateOffer, unknown>> | null;
  let templates: TemplateOffer | null = null;
  if (t) {
    const reserve = Math.round(Number(t.reserve));
    const offer: TemplateOffer = {
      styles: strings(t.styles).filter((x): x is LayoutStyle => (LAYOUT_STYLES as readonly string[]).includes(x)),
      tableIds: strings(t.tableIds).filter((id) => known.tables.has(id)).slice(0, 6),
      gapMm: (LAYOUT_GAPS as readonly number[]).includes(Number(t.gapMm)) ? Number(t.gapMm) : 1500,
      reserve: Number.isFinite(reserve) ? Math.min(10, Math.max(0, reserve)) : 0,
      savedSketchIds: strings(t.savedSketchIds).filter((id) => known.sketches.has(id)).slice(0, 10),
    };
    // An offer nothing can be laid from is none.
    if (offer.styles.length) templates = offer;
  }
  const emptyHall = s.emptyHall === true;
  return emptyHall || templates ? { emptyHall, templates } : null;
}

/** Something the client can do now that they could not before: what the bell is rung for (DECIDE 15). */
export function opensMore(before: ClientAccess, after: ClientAccess): { items: boolean; prices: boolean } {
  const reopened = before.closedItems.some((id) => !after.closedItems.includes(id)) && after.openCategories.some((c) => before.openCategories.includes(c));
  const items = after.openCategories.some((c) => !before.openCategories.includes(c)) || after.openItems.some((id) => !before.openItems.includes(id)) || reopened || (!!after.start && !before.start);
  const rank = { off: 0, quote: 1, items: 2 };
  return { items, prices: rank[after.prices] > rank[before.prices] };
}

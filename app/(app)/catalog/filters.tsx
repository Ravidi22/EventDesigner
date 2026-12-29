"use client";

import { Combine, FileDown, FileSpreadsheet, FileUp, Grid3x3, List, Plus, UtensilsCrossed } from "lucide-react";
import { CATEGORIES, CATEGORY_BY_ID, CATEGORY_GROUPS, LAYERS } from "@/lib/catalog/categories";
import { styleTagsOf } from "@/lib/catalog/categories";
import { shownCategories, shownGroups } from "@/lib/catalog/built-in";
import { useIsSupplier } from "@/components/org-kind-context";
import type { Layer, Product } from "@/lib/catalog/types";
import { TagToggle } from "@/components/tag-toggle";
import { Select } from "@/components/select";
import { Button } from "@/components/button";
import { Menu, type MenuItem } from "@/components/menu";
import { SearchInput } from "@/components/search-input";
import { Tooltip } from "@/components/tooltip";
import { matchesSourcing, SOURCING_FILTER_LABEL, SOURCING_FILTERS, type SourcingFilter } from "./sourcing";
import { CATALOG_SORTS, type CatalogSort } from "@/lib/catalog/order";
import { SkeletonText } from "@/components/skeleton";

export type { SourcingFilter } from "./sourcing";

export interface FilterState {
  search: string;
  category: string | null; // a CategoryGroupId (lib/catalog/categories.ts) — "הקטגוריות" in the UI
  subcategory: string | null; // a CategoryDef id — "המוצרים" in the UI, scoped to the chosen category
  layer: Layer | null; // where the product sits — "השכבות" in the UI; orthogonal to the two above
  tags: string[];
  /** Absent on the studio's rail, which never asks. */
  sourcing?: SourcingFilter | null;
}

export const EMPTY_FILTERS: FilterState = { search: "", category: null, subcategory: null, layer: null, tags: [], sourcing: null };

export function hasActiveFilters(f: FilterState): boolean {
  return f.search !== "" || f.category !== null || f.subcategory !== null || f.layer !== null || f.tags.length > 0 || !!f.sourcing;
}

/** The predicate itself, apart from the control bar below — the studio's catalog rail filters the
 *  same products by the same rules from a much narrower strip of UI, and two copies of "does this
 *  product match" is exactly the kind of pair that drifts.
 *
 *  `category` is a department (CategoryGroupId) and `subcategory` the fine CategoryDef under it, so
 *  the two narrow together rather than competing; `layer` cuts across both. */
export function matchesFilters(p: Product, f: FilterState): boolean {
  if (f.category && CATEGORY_BY_ID[p.category]?.group !== f.category) return false;
  if (f.subcategory && p.category !== f.subcategory) return false;
  if (f.layer && p.layer !== f.layer) return false;
  if (f.tags.length > 0 && !f.tags.some((t) => p.styleTags.includes(t))) return false; // OR within tags
  if (f.sourcing && !matchesSourcing(p, f.sourcing)) return false;
  if (f.search.trim()) {
    const q = f.search.trim().toLowerCase();
    const cat = CATEGORY_BY_ID[p.category];
    const hay = `${p.name} ${cat?.label ?? ""} ${cat?.aliases?.join(" ") ?? ""}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

// ONE white card in two rows, each read start → end (the user, after round 2 of the lists-and-loading
// spec: "didn't like the header — rearrange it"). It had been one long row of eleven equal controls —
// the count, four dropdowns, the search, four bare icons, the sort pushed alone to the far end and the
// view toggle wrapping onto a line of its own.
//
//   FIND · ACT     the search and the four dropdowns that narrow the list, then the page's own
//                  actions at the end: "מוצר חדש" as a labelled button (it was an anonymous +) and
//                  the rare ones — a composite, CSV in and out — behind one "…".
//   REFINE · SHOW  the style tags, then what the list shows and how: the count (out of how many, with
//                  a way back to everything, once something is filtered), the order, the view.
//
// Narrow (a tablet held upright), each row wraps rather than overflowing the card: the actions drop
// to the end of a line of their own, and the count and the sort-and-view go under the tags, each pair
// kept whole. The top header's own search box is hidden on this
// page (AppShell), so the one here is still the only one.
export function Filters({
  value,
  onChange,
  products,
  resultCount,
  viewMode,
  onViewModeChange,
  onAddProduct,
  onAddComposite,
  onAddSet,
  onImportCsv,
  onCsvTemplate,
  onExportCsv,
  searchValue,
  onSearchChange,
  sort,
  onSortChange,
  pending = false,
  priced = true,
}: {
  value: FilterState;
  onChange: (next: FilterState) => void;
  /** The whole catalog, unfiltered — read for the style pills, which are the built-in vocabulary
   *  plus whatever tags this studio has typed on its own products (styleTagsOf), and for the total
   *  the count is read against. */
  products: Product[];
  resultCount: number;
  viewMode: "grid" | "list";
  onViewModeChange: (mode: "grid" | "list") => void;
  /** "מוצר חדש" — absent for a role that does not edit the catalog (crew, EVE-182), with the import. */
  onAddProduct?: () => void;
  /** A composite item — tables and the things on them, as one catalog row (lib/catalog/composition.ts). */
  onAddComposite?: () => void;
  /** A "סט כלי שולחן" — one place laid with the catalog's plates, glasses and cutlery (EVE-147). */
  onAddSet?: () => void;
  onImportCsv?: () => void;
  /** The sheet to fill for that import (lib/catalog/csv-template.ts). */
  onCsvTemplate?: () => void;
  /** The stock sheet — absent for crew: it is the studio's costs as well as its counts. */
  onExportCsv?: () => void;
  searchValue: string;
  onSearchChange: (v: string) => void;
  /** The catalog's order (lib/catalog/order.ts) as the screen SHOWS it: remembered per device, and a
   *  price sort already turned to newest when `priced` is false (shownSort, EVE-192), so this Select
   *  and the list the screen sorts by it agree. */
  sort: CatalogSort;
  onSortChange: (sort: CatalogSort) => void;
  /** The rows have not arrived: the count is a bar in its place and there is nothing to export yet.
   *  Every other control is real (spec 2026-11-29 §4.6). */
  pending?: boolean;
  /** The rows carry prices. False for a role without the money (crew, EVE-182), whose catalog comes
   *  priceless from the server: the price sorts are not offered. */
  priced?: boolean;
}) {
  const supplierOrg = useIsSupplier();
  const set = (patch: Partial<FilterState>) => onChange({ ...value, ...patch });
  const toggleTag = (tag: string) =>
    set({ tags: value.tags.includes(tag) ? value.tags.filter((t) => t !== tag) : [...value.tags, tag] });
  const filtering = hasActiveFilters({ ...value, search: searchValue });
  const clearAll = () => {
    onChange(EMPTY_FILTERS);
    onSearchChange("");
  };

  // The departments and categories THIS organisation browses by: a supplier's categories (the cut
  // stems, lib/catalog/built-in.ts) are not a studio's — unless a row of its own is filed there.
  const groupOptions = shownGroups(CATEGORY_GROUPS, supplierOrg, products);
  const categoryOptions = shownCategories(CATEGORIES, supplierOrg, products);
  // The product dropdown cascades from the category: once a category is picked, only its own
  // products make sense to offer (picking one from a different category would just zero out the
  // results). Changing the category clears whatever product was picked, since it may no longer
  // belong to the new one.
  const subcategoryOptions = value.category ? categoryOptions.filter((c) => c.group === value.category) : categoryOptions;

  // The rare page actions, behind one "…". Export writes exactly the rows the count reports — the
  // filters narrow the sheet the way they narrow the screen — so it is offered only when some match.
  const more: MenuItem[] = [
    ...(onAddComposite ? [{ label: "פריט מורכב חדש", icon: Combine, onSelect: onAddComposite, hint: "כמה פריטים כאחד" }] : []),
    ...(onAddSet ? [{ label: "סט כלי שולחן חדש", icon: UtensilsCrossed, onSelect: onAddSet, hint: "צלחות, כוסות וסכו״ם למקום אחד" }] : []),
    ...(onImportCsv ? [{ label: "ייבוא מוצרים מקובץ CSV", icon: FileUp, onSelect: onImportCsv, separated: !!(onAddComposite || onAddSet) }] : []),
    ...(onCsvTemplate ? [{ label: "הורדת תבנית CSV", icon: FileSpreadsheet, onSelect: onCsvTemplate }] : []),
    ...(onExportCsv && !pending && resultCount > 0
      ? [{ label: filtering ? "ייצוא המסוננים לקובץ CSV" : "ייצוא הקטלוג לקובץ CSV", icon: FileDown, onSelect: onExportCsv }]
      : []),
  ];
  const sorts = priced ? CATALOG_SORTS : CATALOG_SORTS.filter((s) => !s.id.startsWith("price"));

  return (
    <div className="rounded-lg card px-4 py-3">
      {/* FIND · ACT */}
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 basis-[22rem] flex-wrap items-center gap-2">
          <SearchInput
            value={searchValue}
            onChange={onSearchChange}
            placeholder="חיפוש מוצר..."
            aria-label="חיפוש מוצר"
            className="min-w-48 max-w-80 grow basis-56"
          />

          <Select
            value={value.category ?? ""}
            onChange={(v) => set({ category: v || null, subcategory: null })}
            aria-label="קטגוריה"
            options={[{ value: "", label: "כל הקטגוריות" }, ...groupOptions.map((g) => ({ value: g.id, label: g.label }))]}
            className="w-36 shrink-0"
          />

          <Select
            value={value.subcategory ?? ""}
            onChange={(v) => set({ subcategory: v || null })}
            aria-label="מוצר"
            options={[{ value: "", label: "כל המוצרים" }, ...subcategoryOptions.map((c) => ({ value: c.id, label: c.label }))]}
            className="w-36 shrink-0"
          />

          <Select
            value={value.layer ?? ""}
            onChange={(v) => set({ layer: (v as Layer) || null })}
            aria-label="שכבה"
            options={[{ value: "", label: "כל השכבות" }, ...LAYERS.map((l) => ({ value: l.id, label: l.label }))]}
            className="w-32 shrink-0"
          />

          {/* The procurement lens — the same three words the drawer's chip uses, and the two states
              the רכש screen sends the designer here to fix. */}
          <Select
            value={value.sourcing ?? ""}
            onChange={(v) => set({ sourcing: (v as SourcingFilter) || null })}
            aria-label="רכש"
            options={[{ value: "", label: "רכש: הכול" }, ...SOURCING_FILTERS.map((s) => ({ value: s, label: SOURCING_FILTER_LABEL[s] }))]}
            className="w-36 shrink-0"
          />
        </div>

        <div className="ms-auto flex h-10 shrink-0 items-center gap-1.5">
          {more.length > 0 && <Menu label="עוד פעולות בקטלוג" items={more} panelClassName="w-64" />}
          {onAddProduct && (
            <Button size="sm" onClick={onAddProduct} icon={<Plus className="h-3.5 w-3.5" strokeWidth={2.5} />}>
              מוצר חדש
            </Button>
          )}
        </div>
      </div>

      {/* REFINE · SHOW */}
      <div className="mt-3 flex flex-wrap items-start gap-x-3 gap-y-2 border-t border-border-soft pt-3">
        <div className="flex min-w-0 flex-1 basis-64 flex-wrap items-center gap-1.5 py-[3px]">
          <TagToggle active={value.tags.length === 0} onClick={() => set({ tags: [] })}>
            הכל
          </TagToggle>
          {styleTagsOf(products).map((tag) => (
            <TagToggle key={tag} active={value.tags.includes(tag)} onClick={() => toggleTag(tag)}>
              {tag}
            </TagToggle>
          ))}
        </div>

        <div className="ms-auto flex min-h-10 flex-wrap items-center justify-end gap-x-4 gap-y-2">
          <div className="flex items-center gap-2">
            <span className="nums whitespace-nowrap text-sm text-muted" aria-live="polite">
              {pending ? <SkeletonText width="4rem" /> : filtering ? `${resultCount} מתוך ${products.length}` : `${resultCount} מוצרים`}
            </span>
            {!pending && filtering && (
              <button
                type="button"
                onClick={clearAll}
                className="whitespace-nowrap rounded-sm text-sm font-semibold text-accent transition-colors hover:text-accent-hover"
              >
                ניקוי הסינון
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Select
              value={sort}
              onChange={(v) => onSortChange(v as CatalogSort)}
              aria-label="מיון"
              options={sorts.map((s) => ({ value: s.id, label: s.label }))}
              className="w-36 shrink-0"
            />

            <div className="flex shrink-0 gap-1 rounded-pill bg-bg p-1" role="group" aria-label="תצוגה">
              {([
                ["grid", Grid3x3, "תצוגת רשת"],
                ["list", List, "תצוגת רשימה"],
              ] as const).map(([m, Icon, label]) => (
                <Tooltip key={m} label={label}>
                  <button
                    type="button"
                    onClick={() => onViewModeChange(m)}
                    aria-pressed={viewMode === m}
                    aria-label={label}
                    className={
                      "rounded-pill p-1.5 transition-colors " +
                      (viewMode === m ? "bg-surface text-accent-hover shadow-floating" : "text-ink-soft hover:text-accent-hover")
                    }
                  >
                    <Icon className="h-4 w-4" strokeWidth={2} />
                  </button>
                </Tooltip>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

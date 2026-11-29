"use client";

import { Combine, FileDown, FileUp, Grid3x3, List, Plus } from "lucide-react";
import { CATEGORIES, CATEGORY_BY_ID, CATEGORY_GROUPS, LAYERS } from "@/lib/catalog/categories";
import { styleTagsOf } from "@/lib/catalog/categories";
import { shownCategories, shownGroups } from "@/lib/catalog/built-in";
import { useIsSupplier } from "@/components/org-kind-context";
import type { Layer, Product } from "@/lib/catalog/types";
import { TagToggle } from "@/components/tag-toggle";
import { Select } from "@/components/select";
import { IconButton } from "@/components/icon-button";
import { SearchInput } from "@/components/search-input";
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

// The bordered white bar holds count → category dropdown → product dropdown → layer dropdown →
// search → the page actions (export/import/add) → view mode at the far end (`ms-auto`) — the top
// header's own search box is hidden on this page (AppShell), so this is still the only one, just
// moved down here. Style pills sit outside that white frame, as their own plain row underneath.
export function Filters({
  value,
  onChange,
  products,
  resultCount,
  viewMode,
  onViewModeChange,
  onAddProduct,
  onAddComposite,
  onImportCsv,
  onExportCsv,
  searchValue,
  onSearchChange,
  sort,
  onSortChange,
  pending = false,
}: {
  value: FilterState;
  onChange: (next: FilterState) => void;
  /** The whole catalog, unfiltered — read only for the style pills, which are the built-in
   *  vocabulary plus whatever tags this studio has typed on its own products (styleTagsOf). */
  products: Product[];
  resultCount: number;
  viewMode: "grid" | "list";
  onViewModeChange: (mode: "grid" | "list") => void;
  onAddProduct: () => void;
  /** A composite item — tables and the things on them, as one catalog row (lib/catalog/composition.ts). */
  onAddComposite?: () => void;
  onImportCsv: () => void;
  onExportCsv: () => void;
  searchValue: string;
  onSearchChange: (v: string) => void;
  /** The catalog's order (lib/catalog/order.ts), remembered per device by the screen. */
  sort: CatalogSort;
  onSortChange: (sort: CatalogSort) => void;
  /** The rows have not arrived: the count is a bar in its place and there is nothing to export yet.
   *  Every other control is real (spec 2026-11-29 §4.6). */
  pending?: boolean;
}) {
  const supplierOrg = useIsSupplier();
  const set = (patch: Partial<FilterState>) => onChange({ ...value, ...patch });
  const toggleTag = (tag: string) =>
    set({ tags: value.tags.includes(tag) ? value.tags.filter((t) => t !== tag) : [...value.tags, tag] });

  // The departments and categories THIS organisation browses by: a supplier's categories (the cut
  // stems, lib/catalog/built-in.ts) are not a studio's — unless a row of its own is filed there.
  const groupOptions = shownGroups(CATEGORY_GROUPS, supplierOrg, products);
  const categoryOptions = shownCategories(CATEGORIES, supplierOrg, products);
  // The product dropdown cascades from the category: once a category is picked, only its own
  // products make sense to offer (picking one from a different category would just zero out the
  // results). Changing the category clears whatever product was picked, since it may no longer
  // belong to the new one.
  const subcategoryOptions = value.category ? categoryOptions.filter((c) => c.group === value.category) : categoryOptions;

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface px-4 py-2.5">
        <span className="nums shrink-0 text-sm text-muted">{pending ? <SkeletonText width="4rem" /> : `${resultCount} מוצרים`}</span>

        <Select
          value={value.category ?? ""}
          onChange={(v) => set({ category: v || null, subcategory: null })}
          aria-label="קטגוריה"
          options={[{ value: "", label: "כל הקטגוריות" }, ...groupOptions.map((g) => ({ value: g.id, label: g.label }))]}
          className="w-40 shrink-0"
        />

        <Select
          value={value.subcategory ?? ""}
          onChange={(v) => set({ subcategory: v || null })}
          aria-label="מוצר"
          options={[{ value: "", label: "כל המוצרים" }, ...subcategoryOptions.map((c) => ({ value: c.id, label: c.label }))]}
          className="w-40 shrink-0"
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
          className="w-40 shrink-0"
        />

        <SearchInput
          value={searchValue}
          onChange={onSearchChange}
          placeholder="חיפוש מוצר..."
          aria-label="חיפוש מוצר"
          className="w-48 shrink-0"
        />

        <div className="flex shrink-0 items-center gap-1">
          {/* Exports exactly the rows the count at the start of this bar reports — the filters
              narrow the sheet the way they narrow the screen. Nothing to write when none matched. */}
          <IconButton
            label="ייצוא מלאי לקובץ CSV"
            onClick={onExportCsv}
            disabled={pending || resultCount === 0}
          >
            <FileDown className="h-4 w-4" strokeWidth={2} />
          </IconButton>
          <IconButton label="ייבוא מוצרים מקובץ CSV" onClick={onImportCsv}>
            <FileUp className="h-4 w-4" strokeWidth={2} />
          </IconButton>
          <IconButton label="הוספת מוצר חדש" onClick={onAddProduct}>
            <Plus className="h-4 w-4" strokeWidth={2.5} />
          </IconButton>
          {onAddComposite && (
            <IconButton label="פריט מורכב חדש — כמה פריטים מהקטלוג כפריט אחד" onClick={onAddComposite}>
              <Combine className="h-4 w-4" strokeWidth={2} />
            </IconButton>
          )}
        </div>

        {/* The order, then the view — the two things about how the list is SHOWN, together at the end. */}
        <Select
          value={sort}
          onChange={(v) => onSortChange(v as CatalogSort)}
          aria-label="מיון"
          options={CATALOG_SORTS.map((s) => ({ value: s.id, label: s.label }))}
          className="ms-auto w-40 shrink-0"
        />

        <div className="flex shrink-0 gap-1 rounded-pill bg-bg p-1">
          {([
            ["grid", Grid3x3, "תצוגת רשת"],
            ["list", List, "תצוגת רשימה"],
          ] as const).map(([m, Icon, label]) => (
            <button
              key={m}
              type="button"
              onClick={() => onViewModeChange(m)}
              aria-pressed={viewMode === m}
              aria-label={label}
              title={label}
              className={
                "rounded-pill p-1.5 transition-colors " +
                (viewMode === m ? "bg-surface text-accent-hover shadow-floating" : "text-ink-soft hover:text-accent-hover")
              }
            >
              <Icon className="h-4 w-4" strokeWidth={2} />
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 px-1">
        <TagToggle active={value.tags.length === 0} onClick={() => set({ tags: [] })}>
          הכל
        </TagToggle>
        {styleTagsOf(products).map((tag) => (
          <TagToggle key={tag} active={value.tags.includes(tag)} onClick={() => toggleTag(tag)}>
            {tag}
          </TagToggle>
        ))}
      </div>
    </div>
  );
}

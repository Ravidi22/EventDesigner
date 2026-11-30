"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { MarketItem } from "@/lib/marketplace/types";
import { CATEGORY_BY_ID } from "@/lib/catalog/categories";
import { Select } from "@/components/select";
import { SkeletonText } from "@/components/skeleton";
import { TagToggle } from "@/components/tag-toggle";

// The shop's back link and its bar, drawn by the shop and by its pending view alike (spec 2026-11-29
// §5) — so the bar the designer sees while the rows are out is the bar that stays.

export type ShopSort = "name" | "price-asc" | "price-desc";

const SORTS: { value: ShopSort; label: string }[] = [
  { value: "name", label: "לפי שם" },
  { value: "price-asc", label: "מחיר: מהנמוך" },
  { value: "price-desc", label: "מחיר: מהגבוה" },
];

/** The shop's categories with their counts, the fullest first. */
export function shopCategories(items: readonly MarketItem[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const i of items) counts.set(i.product.category, (counts.get(i.product.category) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

export function BackToSuppliers() {
  return (
    <Link href="/marketplace" className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-muted transition-colors hover:text-accent">
      <ArrowRight className="h-4 w-4" strokeWidth={2} />
      כל הספקים
    </Link>
  );
}

/** The category chips, "רק מה שאין לי" and the sort. With no `items` yet, "הכל" stands alone with a bar
 *  where its count goes, the other chips join when the rows land, and "רק מה שאין לי" — a control only
 *  some shops have — is not drawn until the rows say so (spec §3.3). The sort is live either way. */
export function ShopBar({
  items,
  category,
  onCategory,
  notMine,
  onNotMine,
  sort,
  onSort,
}: {
  items?: readonly MarketItem[];
  category: string;
  onCategory: (category: string) => void;
  notMine: boolean;
  onNotMine: (notMine: boolean) => void;
  sort: ShopSort;
  onSort: (sort: ShopSort) => void;
}) {
  const categories = useMemo(() => (items ? shopCategories(items) : []), [items]);
  const inCatalog = items ? items.filter((i) => i.inCatalog).length : 0;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <TagToggle active={!category} onClick={() => onCategory("")}>
        הכל <span className="nums opacity-70">{items ? items.length : <SkeletonText width="1.5rem" />}</span>
      </TagToggle>
      {categories.map(([id, count]) => (
        <TagToggle key={id} active={category === id} onClick={() => onCategory(category === id ? "" : id)}>
          {CATEGORY_BY_ID[id]?.label ?? id} <span className="nums opacity-70">{count}</span>
        </TagToggle>
      ))}
      <div className="ms-auto flex items-center gap-2">
        {inCatalog > 0 && (
          <TagToggle active={notMine} onClick={() => onNotMine(!notMine)}>
            רק מה שאין לי
          </TagToggle>
        )}
        <Select aria-label="מיון" value={sort} onChange={(v) => onSort(v as ShopSort)} options={SORTS} className="w-40" />
      </div>
    </div>
  );
}

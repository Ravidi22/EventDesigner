"use client";

import { useMemo, useState } from "react";
import { Store } from "lucide-react";
import type { MarketShop } from "@/lib/marketplace/types";
import { CATEGORIES, CATEGORY_BY_ID } from "@/lib/catalog/categories";
import { useHeaderSearch } from "@/components/header-search-context";
import { EmptyState, NoResults } from "@/components/empty-state";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { Button } from "@/components/button";
import { useResolved } from "@/components/use-resolved";
import { ShopCard } from "./shop-card";
import { MarketplaceBar, MarketplaceChips, MarketplaceSkeletonRegion, SHOP_GRID } from "./marketplace-pending";

// The marketplace's first page is the SUPPLIERS, not a wall of every row they publish: a designer
// buys from a supplier, so the supplier is what they choose first, then what that supplier has
// (./[supplierId]). The search and the category chip still look inside the shops — typing "ורד"
// keeps the suppliers who sell roses and says how many — and both are carried into the shop opened.
//
// The page hands over the shops as the read it started and did not wait for (spec 2026-11-29 §3.6):
// until it lands, "כל הספקים" over shop card skeletons (./marketplace-pending.tsx).
export function MarketplaceScreen({ data }: { data: MarketShop[] | Promise<MarketShop[]> }) {
  const { value, error, retry } = useResolved(data);
  const [category, setCategory] = useState("");
  const { value: search, setValue: setSearch } = useHeaderSearch();
  if (!value) {
    return (
      <div className={PAGE_GUTTER} aria-busy={!error}>
        <MarketplaceBar search={search} onSearch={setSearch} />
        <MarketplaceChips category={category} onCategory={setCategory} />
        {error ? (
          <p role="alert" className="flex items-center gap-3 rounded-md border border-alert bg-alert-tint px-4 py-2.5 text-sm text-ink">
            לא ניתן לטעון את הספקים
            <Button variant="outline" size="sm" className="ms-auto" onClick={retry}>
              נסו שוב
            </Button>
          </p>
        ) : (
          <MarketplaceSkeletonRegion />
        )}
      </div>
    );
  }
  return <MarketplaceBody shops={value} category={category} setCategory={setCategory} />;
}

function MarketplaceBody({ shops, category, setCategory }: { shops: MarketShop[]; category: string; setCategory: (id: string) => void }) {
  const { value: search, setValue: setSearch } = useHeaderSearch();

  // Only what is actually on offer, the most widely supplied first.
  const categories = useMemo(() => {
    const suppliers = new Map<string, number>();
    for (const s of shops) for (const c of s.categories) suppliers.set(c.id, (suppliers.get(c.id) ?? 0) + 1);
    return CATEGORIES.filter((c) => suppliers.has(c.id)).sort((a, b) => suppliers.get(b.id)! - suppliers.get(a.id)!);
  }, [shops]);

  const q = search.trim().toLowerCase();
  const visible = shops
    .filter((s) => !category || s.categories.some((c) => c.id === category))
    .map((shop) => {
      if (!q) return { shop };
      const own = `${shop.supplier.name} ${shop.supplier.address ?? ""} ${shop.categories.map((c) => CATEGORY_BY_ID[c.id]?.label ?? "").join(" ")}`;
      if (own.toLowerCase().includes(q)) return { shop };
      const matches = shop.names.filter((n) => n.toLowerCase().includes(q)).length;
      return matches > 0 ? { shop, matches } : null;
    })
    .filter((x): x is { shop: MarketShop; matches?: number } => x !== null);

  const hrefOf = (shop: MarketShop, matched: boolean) => {
    const params = new URLSearchParams();
    if (matched) params.set("q", search.trim());
    if (category) params.set("category", category);
    const query = params.toString();
    return `/marketplace/${shop.supplier.orgId}${query ? `?${query}` : ""}`;
  };

  if (shops.length === 0) {
    return (
      <div className={PAGE_GUTTER}>
        <MarketplaceBar search={search} onSearch={setSearch} />
        <EmptyState
          icon={Store}
          title="עדיין אין ספקים בשוק"
          body="ספקים שנרשמים ל-Eve מפרסמים כאן את הקטלוג שלהם. פריט שתוסיפו הופך לשורה בקטלוג שלכם — עם המחיר שלהם כעלות, והמחיר ללקוח שלכם."
        />
      </div>
    );
  }

  return (
    <div className={PAGE_GUTTER}>
      <MarketplaceBar search={search} onSearch={setSearch} />
      <MarketplaceChips category={category} onCategory={setCategory} categories={categories} shown={visible.length} />

      {visible.length === 0 ? (
        <NoResults
          title="לא נמצאו ספקים"
          body="נסו חיפוש אחר או הסירו סינון."
          onClear={() => {
            setSearch("");
            setCategory("");
          }}
        />
      ) : (
        <div className="grid gap-5" style={SHOP_GRID}>
          {visible.map(({ shop, matches }) => (
            <ShopCard key={shop.supplier.orgId} shop={shop} matches={matches} href={hrefOf(shop, matches !== undefined)} />
          ))}
        </div>
      )}
    </div>
  );
}

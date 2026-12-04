"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, LayoutGrid, Store, X } from "lucide-react";
import type { MarketItem, MarketShop } from "@/lib/marketplace/types";
import { addToCatalog, fetchMarketplace } from "@/lib/marketplace/actions";
import { alternatives, regionOf } from "@/lib/marketplace/compare";
import { CATEGORIES, CATEGORY_BY_ID } from "@/lib/catalog/categories";
import { useHeaderSearch } from "@/components/header-search-context";
import { ControlBar, FilterChip } from "@/components/control-bar";
import { EmptyState, NoResults } from "@/components/empty-state";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { Button } from "@/components/button";
import { SearchInput } from "@/components/search-input";
import { Select } from "@/components/select";
import { SkeletonText } from "@/components/skeleton";
import { useResolved } from "@/components/use-resolved";
import { VirtualGrid } from "@/components/virtual-grid";
import { SuppliersRail } from "../suppliers/suppliers-rail";
import { ShopCard } from "./shop-card";
import { MarketProductCard } from "./market-product-card";
import { MarketplaceSkeletonRegion, SHOP_GRID } from "./marketplace-pending";

// גילוי ספקים — /suppliers' third tab (2026-12-03, the user's claude.ai/design board "Marketplace").
// TWO VIEWS of the same published rows. By SHOP (3a, the default): a designer buys from a supplier,
// so the supplier is what they choose first — each card says whether the shop is already one of
// theirs. By PRODUCT (3b): "white rose" across every shop, the price shown as the studio's cost, the
// same item at other shops beside it (lib/marketplace/compare.ts), and add to catalog in one step.
//
// The shops come as the read the page started and did not wait for (spec 2026-11-29 §3.6); the rows
// for the by-product view are read the first time that view is opened.

type View = "shops" | "products";
/** How many category chips the bar draws before the rest go behind "עוד קטגוריות". */
const CHIPS = 7;
type ShopSort = "active" | "mine" | "name";
type ItemSort = "cheap" | "dear" | "name";
const SHOP_SORT: Record<ShopSort, string> = { active: "מיון: הכי פעילים", mine: "מיון: בקטלוג שלי", name: "מיון: שם" };
const ITEM_SORT: Record<ItemSort, string> = { cheap: "הזול קודם", dear: "היקר קודם", name: "לפי שם" };

export function MarketplaceScreen({ data }: { data: MarketShop[] | Promise<MarketShop[]> }) {
  const router = useRouter();
  const { value: shops, error, retry } = useResolved(data);
  const { value: search, setValue: setSearch } = useHeaderSearch();
  const [view, setView] = useState<View>("shops");
  const [category, setCategory] = useState("");
  const [region, setRegion] = useState("");
  const [onlyMine, setOnlyMine] = useState(false);
  const [shopSort, setShopSort] = useState<ShopSort>("active");
  const [itemSort, setItemSort] = useState<ItemSort>("cheap");
  const [items, setItems] = useState<MarketItem[] | null>(null);
  const [itemsError, setItemsError] = useState(false);
  const [compare, setCompare] = useState<MarketItem | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // The rows are read when the by-product view is first opened (and again after an add).
  const [itemsWanted, setItemsWanted] = useState(0);
  useEffect(() => {
    if (view !== "products" || (items && itemsWanted === 0)) return;
    let live = true;
    fetchMarketplace()
      .then((list) => {
        if (live) {
          setItems(list);
          setItemsWanted(0);
        }
      })
      .catch(() => live && setItemsError(true));
    return () => {
      live = false;
    };
  }, [view, items, itemsWanted]);

  const all = useMemo(() => shops ?? [], [shops]);
  const mineOrg = useMemo(() => new Set(all.filter((s) => s.mine).map((s) => s.supplier.orgId)), [all]);
  const regions = useMemo(() => [...new Set(all.map((s) => regionOf(s.supplier.address)).filter((r): r is string => !!r))].sort((a, b) => a.localeCompare(b, "he")), [all]);
  const inRegion = (address?: string) => !region || regionOf(address) === region;
  const q = search.trim().toLowerCase();

  // ── by shop ──
  const shopCategories = useMemo(() => {
    const n = new Map<string, number>();
    for (const s of all) {
      if ((region && regionOf(s.supplier.address) !== region) || (onlyMine && !s.mine)) continue;
      for (const c of s.categories) n.set(c.id, (n.get(c.id) ?? 0) + 1);
    }
    return CATEGORIES.filter((c) => n.has(c.id)).map((c) => ({ id: c.id, label: c.label, count: n.get(c.id)! })).sort((a, b) => b.count - a.count);
  }, [all, region, onlyMine]);
  const shownShops = all
    .filter((s) => inRegion(s.supplier.address) && (!onlyMine || s.mine) && (!category || s.categories.some((c) => c.id === category)))
    .map((shop) => {
      if (!q) return { shop };
      const own = `${shop.supplier.name} ${shop.supplier.address ?? ""} ${shop.categories.map((c) => CATEGORY_BY_ID[c.id]?.label ?? "").join(" ")}`;
      if (own.toLowerCase().includes(q)) return { shop };
      const matches = shop.names.filter((n) => n.toLowerCase().includes(q)).length;
      return matches > 0 ? { shop, matches } : null;
    })
    .filter((x): x is { shop: MarketShop; matches?: number } => x !== null)
    .sort((a, b) => (shopSort === "name" ? a.shop.supplier.name.localeCompare(b.shop.supplier.name, "he") : shopSort === "mine" ? b.shop.inCatalog - a.shop.inCatalog : b.shop.count - a.shop.count));

  // ── by product ──
  const alt = useMemo(
    () => (items ? alternatives(items.map((i) => ({ id: i.product.id, name: i.product.name, category: i.product.category, supplierId: i.supplier.orgId, price: i.wholesalePrice, item: i }))) : null),
    [items],
  );
  const inView = useMemo(
    () => (items ?? []).filter((i) => (!region || regionOf(i.supplier.address) === region) && (!onlyMine || mineOrg.has(i.supplier.orgId))),
    [items, region, onlyMine, mineOrg],
  );
  // The chips count what the search finds ("ורד" → פרחים 38 · בדים 3), as the board draws them.
  const itemCounts = new Map<string, number>();
  for (const i of inView) if (!q || `${i.product.name} ${i.supplier.name}`.toLowerCase().includes(q)) itemCounts.set(i.product.category, (itemCounts.get(i.product.category) ?? 0) + 1);
  const itemCategories = CATEGORIES.filter((c) => itemCounts.has(c.id))
    .map((c) => ({ id: c.id, label: c.label, count: itemCounts.get(c.id)! }))
    .sort((a, b) => b.count - a.count);
  const compareIds = compare && alt ? new Set([compare.product.id, ...(alt.get(compare.product.id) ?? []).map((o) => o.id)]) : null;
  const shownItems = inView
    .filter((i) => (compareIds ? compareIds.has(i.product.id) : (!category || i.product.category === category) && (!q || `${i.product.name} ${i.supplier.name}`.toLowerCase().includes(q))))
    .sort((a, b) => {
      if (itemSort === "name") return a.product.name.localeCompare(b.product.name, "he");
      const pa = a.wholesalePrice ?? Infinity;
      const pb = b.wholesalePrice ?? Infinity;
      if (pa === pb) return 0;
      if (pa === Infinity) return 1;
      if (pb === Infinity) return -1;
      return itemSort === "cheap" ? pa - pb : pb - pa;
    });
  const shopsInItems = new Set(shownItems.map((i) => i.supplier.orgId)).size;

  const add = async (item: MarketItem) => {
    setBusy(item.product.id);
    setNotice(null);
    try {
      const result = await addToCatalog(item.product.id);
      if ("error" in result) setNotice(result.error);
      else {
        setNotice(`״${item.product.name}״ נוסף לקטלוג שלכם, והספק ״${item.supplier.name}״ ברשימת הספקים שלכם. המחיר ללקוח עדיין ריק — קבעו אותו במגירת המוצר.`);
        setItemsWanted((n) => n + 1);
        router.refresh();
      }
    } catch {
      setNotice("לא ניתן להוסיף את הפריט כרגע");
    } finally {
      setBusy(null);
    }
  };

  const cats = view === "shops" ? shopCategories : itemCategories;
  const bar = (
    <ControlBar
      start={
        <>
          <SuppliersRail tab="discover" />
          <SearchInput value={search} onChange={setSearch} placeholder="חיפוש ספק, מוצר או אזור…" aria-label="חיפוש ספק, מוצר או אזור" className="min-w-48 max-w-80 flex-[1_1_224px]" />
          <Select value={region} onChange={setRegion} aria-label="אזור" options={[{ value: "", label: "כל האזורים" }, ...regions.map((r) => ({ value: r, label: r }))]} className="w-40 shrink-0" disabled={!shops} />
        </>
      }
      chips={
        <>
          {compare ? (
            <FilterChip active onClick={() => setCompare(null)}>
              השוואה: {compare.product.name}
              <X className="h-3.5 w-3.5" strokeWidth={2.5} aria-label="סגירת ההשוואה" />
            </FilterChip>
          ) : (
            <>
              <FilterChip active={!category} onClick={() => setCategory("")}>
                הכול
              </FilterChip>
              {/* The most supplied categories as chips; the rest behind one picker, so the bar stays two rows. */}
              {cats.slice(0, CHIPS).map((c) => (
                <FilterChip key={c.id} active={category === c.id} count={c.count} onClick={() => setCategory(category === c.id ? "" : c.id)}>
                  {c.label}
                </FilterChip>
              ))}
              {cats.length > CHIPS && (
                <Select
                  value={cats.slice(CHIPS).some((c) => c.id === category) ? category : ""}
                  onChange={setCategory}
                  aria-label="עוד קטגוריות"
                  options={[{ value: "", label: `עוד ${cats.length - CHIPS} קטגוריות` }, ...cats.slice(CHIPS).map((c) => ({ value: c.id, label: `${c.label} · ${c.count}` }))]}
                  className="w-44 shrink-0"
                />
              )}
            </>
          )}
          <span className="mx-1 h-5 w-px bg-border" aria-hidden />
          <FilterChip active={onlyMine} onClick={() => setOnlyMine((v) => !v)}>
            <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
            רק מהספקים שלי
          </FilterChip>
        </>
      }
      info={
        <>
          <span className="nums whitespace-nowrap text-sm text-muted" aria-live="polite">
            {view === "shops" ? (shops ? `${shownShops.length} ספקים` : <SkeletonText width="4rem" />) : items ? `${shownItems.length} פריטים · ${shopsInItems} ספקים` : <SkeletonText width="6rem" />}
          </span>
          {view === "shops" ? (
            <Select value={shopSort} onChange={(v) => setShopSort(v as ShopSort)} aria-label="מיון" options={(Object.keys(SHOP_SORT) as ShopSort[]).map((s) => ({ value: s, label: SHOP_SORT[s] }))} className="w-44 shrink-0" />
          ) : (
            <Select value={itemSort} onChange={(v) => setItemSort(v as ItemSort)} aria-label="מיון" options={(Object.keys(ITEM_SORT) as ItemSort[]).map((s) => ({ value: s, label: ITEM_SORT[s] }))} className="w-36 shrink-0" />
          )}
          <ViewToggle view={view} onView={(v) => (setView(v), setCompare(null))} />
        </>
      }
    />
  );

  return (
    <div className={PAGE_GUTTER} aria-busy={!shops && !error}>
      {bar}
      {notice && (
        <p className="mb-4 rounded-md border border-border bg-surface px-4 py-2.5 text-sm text-ink-soft" role="status">
          {notice}
        </p>
      )}
      {(error || itemsError) && (
        <p role="alert" className="mb-4 flex items-center gap-3 rounded-md border border-alert bg-alert-tint px-4 py-2.5 text-sm text-ink">
          לא ניתן לטעון את {itemsError ? "הפריטים" : "הספקים"}
          <Button
            variant="outline"
            size="sm"
            className="ms-auto"
            onClick={() => {
              if (itemsError) {
                setItemsError(false);
                setItemsWanted((n) => n + 1);
              } else retry();
            }}
          >
            נסו שוב
          </Button>
        </p>
      )}

      {!shops ? (
        !error && <MarketplaceSkeletonRegion />
      ) : all.length === 0 ? (
        <EmptyState
          icon={Store}
          title="עדיין אין ספקים בשוק"
          body="ספקים שנרשמים ל-Eve מפרסמים כאן את הקטלוג שלהם. פריט שתוסיפו הופך לשורה בקטלוג שלכם — עם המחיר שלהם כעלות, והמחיר ללקוח שלכם."
        />
      ) : view === "shops" ? (
        shownShops.length === 0 ? (
          <NoResults title="לא נמצאו ספקים" body="נסו חיפוש אחר או הסירו סינון." onClear={clearAll} />
        ) : (
          <div className="grid gap-5" style={SHOP_GRID}>
            {shownShops.map(({ shop, matches }) => (
              <ShopCard key={shop.supplier.orgId} shop={shop} matches={matches} href={hrefOf(shop, matches !== undefined)} />
            ))}
          </div>
        )
      ) : !items ? (
        !itemsError && <MarketplaceSkeletonRegion />
      ) : shownItems.length === 0 ? (
        <NoResults title="לא נמצאו פריטים" body="נסו חיפוש אחר או הסירו סינון." onClear={clearAll} />
      ) : (
        <VirtualGrid
          items={shownItems}
          getKey={(i) => i.product.id}
          minCellPx={190}
          gapPx={16}
          estimateRowPx={360}
          resetKey={`${category}|${region}|${onlyMine}|${q}|${itemSort}|${compare?.product.id ?? ""}`}
          renderItem={(i) => {
            const others = alt?.get(i.product.id) ?? [];
            return <MarketProductCard item={i} others={others.length} cheapest={others[0]?.price} busy={busy === i.product.id} onAdd={add} onCompare={setCompare} />;
          }}
        />
      )}
    </div>
  );

  function clearAll() {
    setSearch("");
    setCategory("");
    setRegion("");
    setOnlyMine(false);
    setCompare(null);
  }

  function hrefOf(shop: MarketShop, matched: boolean) {
    const params = new URLSearchParams();
    if (matched) params.set("q", search.trim());
    if (category) params.set("category", category);
    const query = params.toString();
    return `/marketplace/${shop.supplier.orgId}${query ? `?${query}` : ""}`;
  }
}

/** לפי ספק | לפי מוצר — two icons in the page-tabs well. */
function ViewToggle({ view, onView }: { view: View; onView: (v: View) => void }) {
  const opts: { id: View; label: string; Icon: typeof Store }[] = [
    { id: "shops", label: "לפי ספק", Icon: Store },
    { id: "products", label: "לפי מוצר", Icon: LayoutGrid },
  ];
  return (
    <div role="group" aria-label="תצוגה" className="flex shrink-0 gap-1 rounded-pill bg-bg p-1">
      {opts.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          title={label}
          aria-label={label}
          aria-pressed={view === id}
          onClick={() => onView(id)}
          className={"flex rounded-pill p-1.5 transition-colors " + (view === id ? "bg-surface text-accent-hover shadow-floating" : "text-ink-soft hover:text-accent-hover")}
        >
          <Icon className="h-4 w-4" strokeWidth={2} />
        </button>
      ))}
    </div>
  );
}

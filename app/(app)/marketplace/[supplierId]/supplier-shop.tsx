"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AtSign, MapPin, MessageCircle, PackageOpen, Phone } from "lucide-react";
import type { MarketItem } from "@/lib/marketplace/types";
import { addToCatalog } from "@/lib/marketplace/actions";
import { CATEGORY_BY_ID } from "@/lib/catalog/categories";
import { textMatches } from "@/lib/catalog/search";
import { isSupplierCategory } from "@/lib/catalog/built-in";
import { useProductViewer } from "../../catalog/use-product-viewer";
import { useHeaderSearch } from "@/components/header-search-context";
import { EmptyState, NoResults } from "@/components/empty-state";
import { Button } from "@/components/button";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { useResolved } from "@/components/use-resolved";
import { VirtualGrid } from "@/components/virtual-grid";
import { MarketCard } from "../market-card";
import { ShopAvatar, ShopCover } from "../shop-face";
import { BackToSuppliers, ShopBar, shopCategories, type ShopSort } from "./shop-bar";
import { SHOP_GRID, SHOP_HEADER_FRAME, SHOP_HEADER_ROW, ShopHeaderSkeleton, ShopSkeletonRegion } from "./shop-pending";

/** wa.me wants the number in international form, digits only: 050-1234567 → 972501234567. */
function waNumber(phone: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 9) return null;
  if (digits.startsWith("972")) return digits;
  if (digits.startsWith("0")) return `972${digits.slice(1)}`;
  return digits;
}

const NO_ITEMS: MarketItem[] = [];

const contactClass =
  "inline-flex h-9 items-center gap-2 rounded-pill border-[1.5px] border-accent-line px-4 text-[13px] font-bold text-accent transition-colors hover:bg-accent-tint";

// A supplier's shop, the way a business page is: a cover of what they sell, their logo and how to
// reach them, then their rows. The search and category the designer came in with (from the first
// page) are where it opens.
//
// The rows come as the read the page started and did not wait for (spec 2026-11-29 §5): until it
// lands the shop draws its back link, a header skeleton, its live bar and card skeletons; a shop
// whose supplier has published nothing says so in place (a streamed page has already sent its 200,
// so it cannot be a 404 any more). The cards are drawn a row at a time as they come on screen.
export function SupplierShop({
  items: source,
  initialQuery,
  initialCategory,
}: {
  items: MarketItem[] | Promise<MarketItem[]>;
  initialQuery: string;
  initialCategory: string;
}) {
  const router = useRouter();
  const { value: items, error, retry } = useResolved(source);
  const { value: search, setValue: setSearch } = useHeaderSearch();
  const [category, setCategory] = useState(initialCategory);
  const [sort, setSort] = useState<ShopSort>("name");
  const [notMine, setNotMine] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // The "3D" chip on a card opens ONE product dialog for the shop (../../catalog/use-product-viewer.tsx).
  const { open3d, viewer } = useProductViewer();
  // What the dialog's verb reads when it OPENS, without making the card's callback change with it.
  const busyRef = useRef(busy);
  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  // The header's search is per page (AppShell keys it by pathname), so what was typed on the first
  // page is handed over in the URL and put back once — on arrival, not when the rows land, or it
  // would overwrite what was typed meanwhile.
  useEffect(() => {
    if (initialQuery) setSearch(initialQuery);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, []);

  const all = items ?? NO_ITEMS;
  const categoryCount = useMemo(() => shopCategories(all).length, [all]);
  const cover = useMemo(
    () => [...all.filter((i) => i.product.imageUrl), ...all.filter((i) => !i.product.imageUrl)].slice(0, 3).map((i) => i.product),
    [all],
  );
  const inCatalog = all.filter((i) => i.inCatalog).length;

  const q = search.trim().toLowerCase();
  const visible = all
    .filter(
      (i) =>
        (!category || i.product.category === category) &&
        (!notMine || !i.inCatalog) &&
        (!q || textMatches(`${i.product.name} ${CATEGORY_BY_ID[i.product.category]?.label ?? ""}`, q)),
    )
    .sort((a, b) => {
      if (sort === "name") return 0; // the server's order is by name
      // A row with no price goes last either way — it is not the cheapest.
      const pa = a.wholesalePrice ?? Infinity;
      const pb = b.wholesalePrice ?? Infinity;
      if (pa === pb) return 0;
      if (pa === Infinity) return 1;
      if (pb === Infinity) return -1;
      return sort === "price-asc" ? pa - pb : pb - pa;
    });

  const add = useCallback(async (item: MarketItem) => {
    setBusy(item.product.id);
    setNotice(null);
    try {
      const result = await addToCatalog(item.product.id);
      if ("error" in result) setNotice(result.error);
      else {
        setNotice(`״${item.product.name}״ נוסף לקטלוג שלכם. המחיר ללקוח עדיין ריק - קבעו אותו במגירת המוצר.`);
        router.refresh();
      }
    } catch {
      setNotice("לא ניתן להוסיף את הפריט כרגע");
    } finally {
      setBusy(null);
    }
  }, [router]);

  // The dialog's verb is the card's own: add to my catalog — none when the row is already there or is
  // a cut stem (a studio's flowers are the spec lines of an arrangement). Stable: MarketCard is memo.
  const onView3D = useCallback(
    (item: MarketItem) =>
      open3d(
        item.product,
        item.inCatalog || isSupplierCategory(item.product.category)
          ? undefined
          : { label: "הוספה לקטלוג", onClick: () => void add(item), disabled: busyRef.current === item.product.id },
      ),
    [open3d, add],
  );

  // The error line of a failed read — under the bar while rows are on screen, alone when none came.
  const readFailed = error && (
    <p className="mb-4 flex items-center gap-3 rounded-md border border-alert bg-alert-tint px-4 py-2.5 text-sm text-ink" role="alert">
      לא ניתן לטעון את החנות
      <Button variant="outline" size="sm" className="ms-auto" onClick={retry}>
        נסו שוב
      </Button>
    </p>
  );

  if (items !== undefined && items.length === 0) {
    return (
      <div className={PAGE_GUTTER}>
        <BackToSuppliers />
        <EmptyState icon={PackageOpen} title="לספק אין פריטים מפורסמים" body="הספק עדיין לא פרסם פריטים בשוק, או שהסיר את כולם." />
      </div>
    );
  }

  const supplier = items?.[0].supplier;
  const wa = supplier?.phone ? waNumber(supplier.phone) : null;

  // ONE tree while the items load and once they are here (the final review, 2026-12-01): the bar keeps
  // its place — and an open sort or a chip in focus keeps its node — when they land.
  return (
    <div className={PAGE_GUTTER} aria-busy={items === undefined && !error}>
      <BackToSuppliers />

      {!supplier ? (
        !error && <ShopHeaderSkeleton />
      ) : (
        <header className={SHOP_HEADER_FRAME}>
          <ShopCover products={cover} className="h-36" />
          <div className={SHOP_HEADER_ROW}>
            <ShopAvatar supplier={supplier} className="-mt-10 h-24 w-24" />
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-2xl leading-tight text-ink">{supplier.name}</h2>
              <p className="nums mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                {supplier.address && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" strokeWidth={2} />
                    {supplier.address}
                  </span>
                )}
                <span>{all.length} פריטים</span>
                <span>{categoryCount} קטגוריות</span>
                {inCatalog > 0 && <span>{inCatalog} כבר בקטלוג שלי</span>}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {supplier.phone && (
                <a href={`tel:${supplier.phone}`} className={contactClass}>
                  <Phone className="h-4 w-4" strokeWidth={2} />
                  <span className="nums" dir="ltr">
                    {supplier.phone}
                  </span>
                </a>
              )}
              {wa && (
                <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className={contactClass}>
                  <MessageCircle className="h-4 w-4" strokeWidth={2} />
                  וואטסאפ
                </a>
              )}
              {supplier.instagram && (
                <a
                  href={`https://instagram.com/${encodeURIComponent(supplier.instagram)}`}
                  target="_blank"
                  rel="noreferrer"
                  className={contactClass}
                >
                  <AtSign className="h-4 w-4" strokeWidth={2} />
                  <span dir="ltr">{supplier.instagram}</span>
                </a>
              )}
            </div>
          </div>
        </header>
      )}

      {(items !== undefined || !error) && (
        <ShopBar
          items={items}
          category={category}
          onCategory={setCategory}
          notMine={notMine}
          onNotMine={setNotMine}
          sort={sort}
          onSort={setSort}
        />
      )}

      {readFailed}
      {notice && (
        <p className="mb-4 rounded-lg card px-4 py-2.5 text-sm text-ink-soft" role="status">
          {notice}
        </p>
      )}

      {items === undefined ? (
        !error && <ShopSkeletonRegion />
      ) : visible.length === 0 ? (
        <NoResults
          title="לא נמצאו פריטים"
          body="נסו חיפוש אחר או הסירו סינון."
          onClear={() => {
            setSearch("");
            setCategory("");
            setNotMine(false);
          }}
        />
      ) : (
        // Only the rows on screen are drawn (spec 2026-11-29 §5) — in the template the plain grid had.
        <VirtualGrid
          items={visible}
          getKey={(i) => i.product.id}
          {...SHOP_GRID}
          resetKey={JSON.stringify({ category, notMine, sort, q })}
          renderItem={(item) => <MarketCard item={item} busy={busy === item.product.id} onAdd={add} onView3D={onView3D} />}
        />
      )}

      {viewer}
    </div>
  );
}

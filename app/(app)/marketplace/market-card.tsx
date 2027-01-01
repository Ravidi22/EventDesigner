"use client";

import { memo } from "react";
import Link from "next/link";
import { Check, Palette, Plus } from "lucide-react";
import type { MarketItem } from "@/lib/marketplace/types";
import { CATEGORY_BY_ID } from "@/lib/catalog/categories";
import { isSupplierCategory } from "@/lib/catalog/built-in";
import { formatSize, formatPrice } from "@/lib/catalog/format";
import { Button } from "@/components/button";
import { Skeleton, SkeletonText } from "@/components/skeleton";
import { ProductImage } from "../catalog/product-image";
import { View3DChip } from "../catalog/view-3d-chip";
import { hasItemScene } from "@/lib/scene/has-item-scene";

// The catalog card's shape, without its menu: a marketplace row is not the designer's to edit,
// duplicate or delete, so the one action is the button at the foot. It stands in its supplier's
// shop, so the supplier is the page's header, not a line on every card; and with a grid of them
// the add button is outline weight — one filled CTA per screen.

/** The card's frame and its foot, shared with MarketCardSkeleton below so the two cannot drift
 *  (spec 2026-11-29 §3.2). */
export const MARKET_CARD_FRAME = "flex flex-col rounded-lg card p-2 text-right";
const MARKET_CARD_FOOT = "-mx-2 mt-auto flex items-center justify-between gap-2 border-t border-border px-3 pt-2.5";

// MEMO, for the reason ProductCard gives: the shop's virtual grid re-renders on every range change
// while it scrolls, and every prop here is stable meanwhile — `onAdd` takes the item, so the shop
// hands every card the same function.
export const MarketCard = memo(function MarketCard({
  item,
  busy,
  onAdd,
  onView3D,
}: {
  item: MarketItem;
  busy: boolean;
  onAdd: (item: MarketItem) => void;
  /** Opens the row's 3D dialog (the shop owns the one viewer). The chip shows only on a row that
   *  stands alone — one that depends on other rows (a vessel, an aisle's piece) has no room here. */
  onView3D?: (item: MarketItem) => void;
}) {
  const { product, wholesalePrice, inCatalog } = item;
  const category = CATEGORY_BY_ID[product.category];
  return (
    <div
      className={`${MARKET_CARD_FRAME} transition duration-150 ease-fluid hover:-translate-y-0.5 hover:shadow-floating`}
      data-market-card
    >
      <div className="relative mb-2 aspect-[4/3] overflow-hidden rounded-md border border-border">
        <ProductImage product={product} />
        {product.variants.length > 0 && (
          <span className="absolute start-1.5 top-1.5 inline-flex items-center gap-1 rounded-pill border border-canvas/50 bg-canvas/70 px-2 py-0.5 text-xs font-medium text-ink-soft backdrop-blur-sm">
            <Palette className="h-3 w-3" strokeWidth={2} />
            {product.variants.length === 1 ? (
              "גוון אחד"
            ) : (
              <>
                <span className="nums">{product.variants.length}</span> גוונים
              </>
            )}
          </span>
        )}
        {onView3D && hasItemScene(product, "market") && <View3DChip product={product} onOpen={() => onView3D(item)} />}
      </div>

      <h2 className="font-display text-base leading-tight text-ink">{product.name}</h2>
      <p className="nums mt-1 mb-3 text-sm text-muted">
        {[formatSize(product), category?.label].filter(Boolean).join(" · ")}
      </p>
      <div className={MARKET_CARD_FOOT}>
        <span className="flex flex-col">
          <span className="text-xs text-muted">מחיר ספק</span>
          <span className="nums text-lg font-bold text-ink">{formatPrice(wholesalePrice)}</span>
        </span>
        {inCatalog ? (
          <Link
            href="/catalog"
            className="inline-flex items-center gap-1 rounded-pill border border-border px-3 py-1.5 text-xs font-semibold text-ink-soft transition-colors hover:text-accent-hover"
          >
            <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
            בקטלוג שלי
          </Link>
        ) : isSupplierCategory(product.category) ? (
          // A cut stem is not copied: it reaches the studio as a line of an arrangement's spec
          // (lib/catalog/built-in.ts — CategoryDef.supplierOnly).
          <span className="max-w-[11rem] text-end text-xs leading-snug text-muted">נבחר בשורות המפרט של סידור פרחים</span>
        ) : (
          <Button size="sm" variant="outline" disabled={busy} onClick={() => onAdd(item)}>
            <Plus className="h-4 w-4" strokeWidth={2.5} />
            {busy ? "מוסיפים…" : "הוספה לקטלוג"}
          </Button>
        )}
      </div>
    </div>
  );
});

/** A card before the shop's rows have arrived: the photo, the name, the size and category line, and
 *  the foot with the supplier's price and the add button's room. Every line sits in an element with
 *  the real line's typography, so it is as tall. */
export function MarketCardSkeleton() {
  return (
    <div className={MARKET_CARD_FRAME} aria-hidden data-card-skeleton>
      <Skeleton className="mb-2 aspect-[4/3] w-full rounded-md" />
      <h2 className="font-display text-base leading-tight">
        <SkeletonText width="70%" />
      </h2>
      <p className="mt-1 mb-3 text-sm">
        <SkeletonText width="55%" />
      </p>
      <div className={MARKET_CARD_FOOT}>
        <span className="flex flex-col">
          <span className="text-xs">
            <SkeletonText width="3rem" />
          </span>
          <span className="text-lg font-bold">
            <SkeletonText width="3.5rem" />
          </span>
        </span>
        <Skeleton className="h-9 w-28 rounded-pill" />
      </div>
    </div>
  );
}

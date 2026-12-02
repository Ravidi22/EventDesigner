"use client";

import { memo } from "react";
import Link from "next/link";
import { Check, Plus } from "lucide-react";
import type { MarketItem } from "@/lib/marketplace/types";
import { PRICE_UNIT_LABEL } from "@/lib/catalog/types";
import { isSupplierCategory } from "@/lib/catalog/built-in";
import { formatPrice } from "@/lib/catalog/format";
import { ProductImage } from "../catalog/product-image";

// A row on the marketplace's BY-PRODUCT view (the "Marketplace" board, 3b): the photo, the name, whose
// it is, its price as the studio's COST, the same item at other shops ("עוד 3 ספקים · מ־₪7.90",
// lib/marketplace/compare.ts), and add-to-catalog. Adding it makes the shop one of the studio's
// suppliers — `addToCatalog` links them — so procurement orders it from them from then on.

export const MarketProductCard = memo(function MarketProductCard({
  item,
  others,
  cheapest,
  busy,
  onAdd,
  onCompare,
}: {
  item: MarketItem;
  /** The same item at other shops, cheapest first. */
  others: number;
  cheapest?: number;
  busy: boolean;
  onAdd: (item: MarketItem) => void;
  onCompare: (item: MarketItem) => void;
}) {
  const { product, wholesalePrice, supplier, inCatalog } = item;
  return (
    <div className="flex flex-col rounded-md border border-border bg-surface p-2 text-right" data-market-card>
      <div className="aspect-[4/3] overflow-hidden rounded-sm border border-inset-border">
        <ProductImage product={product} />
      </div>
      <div className="flex flex-1 flex-col px-1 pb-0.5 pt-2">
        <h3 className="text-sm font-bold leading-tight text-ink">{product.name}</h3>
        <p className="mt-[3px] flex items-center gap-[5px] text-xs text-muted">
          <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-accent-tint text-[10px] font-bold text-accent">{supplier.name.slice(0, 1)}</span>
          <span className="truncate">{supplier.name}</span>
        </p>
        <p className="nums mt-2 text-[15px] font-bold text-ink">
          {formatPrice(wholesalePrice)}{" "}
          <span className="text-xs font-medium text-muted">
            {PRICE_UNIT_LABEL[product.priceUnit ?? "unit"]} · עלות
          </span>
        </p>
        {others > 0 ? (
          <button type="button" onClick={() => onCompare(item)} className="nums mt-0.5 self-start text-xs font-semibold text-accent hover:text-accent-hover">
            {others === 1 ? "עוד ספק 1" : `עוד ${others} ספקים`}
            {cheapest !== undefined && ` · מ־${formatPrice(cheapest)}`}
          </button>
        ) : (
          <span className="mt-0.5 text-xs text-muted">ספק יחיד</span>
        )}
        <div className="mt-auto pt-2.5">
          {inCatalog ? (
            <Link href="/catalog" className="inline-flex h-8 w-full items-center justify-center gap-[5px] rounded-pill bg-success-tint text-[13px] font-bold text-success-ink">
              <Check className="h-[13px] w-[13px]" strokeWidth={2.5} />
              בקטלוג שלי
            </Link>
          ) : isSupplierCategory(product.category) ? (
            <span className="block text-center text-xs leading-snug text-muted">נבחר בשורות המפרט של סידור פרחים</span>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => onAdd(item)}
              className="inline-flex h-8 w-full items-center justify-center gap-[5px] whitespace-nowrap rounded-pill border-[1.5px] border-accent-line text-[13px] font-bold text-accent transition-colors hover:bg-accent-tint disabled:opacity-50"
            >
              <Plus className="h-[13px] w-[13px]" strokeWidth={2.5} />
              {busy ? "מוסיפים…" : "הוספה לקטלוג"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
});

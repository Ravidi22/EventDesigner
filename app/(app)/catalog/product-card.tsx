"use client";

import { memo, useState } from "react";
import { Copy, Globe, Layers, PackageCheck, Palette, Pencil, Ruler, Trash2 } from "lucide-react";
import { PRICE_UNIT_LABEL, type Product } from "@/lib/catalog/types";
import { CATEGORY_BY_ID, LAYER_LABEL } from "@/lib/catalog/categories";
import { formatSize, formatPrice } from "@/lib/catalog/format";
import { flowerSummary } from "@/lib/catalog/flowers";
import { Menu, type MenuItem } from "@/components/menu";
import { ProductImage } from "./product-image";
import { compositeLine, compositeTotal } from "./composite-summary";
import { derivedSettingPrice } from "./setting-pieces";
import { SourcingChip } from "./sourcing-chip";
import { canDelete, canDuplicate } from "@/lib/catalog/built-in";
import { useIsSupplier } from "@/components/org-kind-context";
import { Skeleton, SkeletonText } from "@/components/skeleton";
import { IconButton } from "@/components/icon-button";
import { hasItemScene } from "@/lib/scene/has-item-scene";
import { View3DChip } from "./view-3d-chip";

/** The card's frames, shared with ProductCardSkeleton below so the two cannot drift (spec 2026-11-29
 *  §3.2). The hover lift and the open-menu lift are the card's own, added on top. */
export const PRODUCT_CARD_FRAME = "relative flex flex-col rounded-lg card p-2 text-right";
export const PRODUCT_CARD_ROW_FRAME = "relative flex items-center gap-3 rounded-lg card p-2 text-right";

/** A set with no typed price: one place's pieces of ours summed (settingPrice, as the quote reads it);
 *  null for any other row, or a set that has a price. */
function setPartsPrice(product: Product): number | null {
  const setting = product.category === "place-settings" && product.unitPrice == null ? product.appearance?.setting : undefined;
  return setting ? derivedSettingPrice(setting) : null;
}

/** A set's line: how many pieces one place holds, and how many are the venue's. */
function setLine(product: Product): string | null {
  const pieces = product.category === "place-settings" ? product.appearance?.setting?.pieces : undefined;
  if (!pieces?.length) return null;
  const venue = pieces.filter((p) => p.venue).length;
  return [pieces.length === 1 ? "חלק אחד" : `${pieces.length} חלקים`, venue ? `${venue} של האולם` : ""].filter(Boolean).join(" · ");
}

/** The price the card shows: a composite's package price when it has one (EVE-125), else its parts'
 *  sum (none when nothing in it is priced); anything else its own. The catalog's price sorts read
 *  this, so the order follows the cards. */
export function shownPrice(product: Product): number | undefined {
  // A set with no price of its own (EVE-147): one place's pieces of ours, as the quote reads it.
  const set = setPartsPrice(product);
  if (set !== null) return set > 0 ? set : undefined;
  if (!product.composition || product.unitPrice != null) return product.unitPrice;
  const total = compositeTotal(product.composition).total;
  return total > 0 ? total : undefined;
}

// The whole card is one click target (opens the drawer), but the actions need their own click
// handlers — nesting a <button> in a <button> isn't valid HTML, so the "whole card clickable"
// affordance is an absolutely-positioned cover <button> BEHIND the visible content (which is
// pointer-events-none so clicks fall through to it), and anything interactive inside that content
// re-enables pointer-events for itself and sits on top.
//
// The actions live behind one "…" (components/menu.tsx) rather than appearing on hover. Two buttons
// fading in over the card had three problems and no advantage: they landed on the corner where the
// ציבורי badge already is, they told a touch screen nothing at all, and a third action would have
// had nowhere to go. The dot is always there, in the title row, at the weight of ordinary muted
// text — one quiet affordance instead of an interface that appears and disappears.
//
// MEMO, because the virtual grid re-renders on every range change and every start and stop of a
// scroll, handing each mounted card the same props again — without it, twelve short scroll steps
// redrew the cards already on screen 1,100 times, every plan preview with them (review of PR #7).
// Every prop the catalog passes is stable while it scrolls.
export const ProductCard = memo(function ProductCard({
  product,
  layout = "grid",
  onEdit,
  onDuplicate,
  onDelete,
  onView3D,
  onBuildSheet,
  editLabel = "עריכה",
  priced = true,
}: {
  product: Product;
  layout?: "grid" | "list";
  /** The card's click and its menu's first row: the drawer — or, for a role that does not edit the
   *  catalog (crew, EVE-182), the stock count (`editLabel` "ספירת מלאי"). */
  onEdit: (p: Product) => void;
  /** Absent = not offered (crew copies and deletes nothing). */
  onDuplicate?: (p: Product) => void;
  /** ASKS to delete — the card raises the question and the screen owns the confirmation, so there
   *  is one dialog on the page rather than one per card. Absent = not offered. */
  onDelete?: (p: Product) => void;
  /** Opens the product's 3D dialog (the screen owns the one viewer). The chip shows only on a row
   *  that draws something (`hasItemScene`); a screen with no viewer passes none. */
  onView3D?: (p: Product) => void;
  /** Opens the manufacturing drawing (app/(app)/catalog/build-sheet). The menu row shows for a row that
   *  is built of shapes — never a composite, which is made of other rows. */
  onBuildSheet?: (p: Product) => void;
  editLabel?: string;
  /** False for a role without the money: its catalog comes priceless from the server (EVE-182), and
   *  the card shows no price row at all rather than "חסר מחיר" on every card. */
  priced?: boolean;
}) {
  const category = CATEGORY_BY_ID[product.category];
  const size = formatSize(product);
  const tags = product.styleTags;
  // An arrangement's spec, as one line — the thing that tells two "סידור נמוך" cards apart.
  // …and a composite's, what it is made of — its parts are what tell two head tables apart.
  // …and a set's, what one place holds — "9 חלקים · 2 של האולם" (EVE-147).
  const flowers = product.composition ? compositeLine(product.composition) : (setLine(product) ?? flowerSummary(product.flowers));
  // A composite without a package price shows what its parts add up to, and says so.
  const parts = product.composition && product.unitPrice == null ? compositeTotal(product.composition) : null;
  const price = shownPrice(product);
  const priceNote = parts
    ? parts.partial && parts.total > 0
      ? "לפי הרכיבים, לפחות"
      : "לפי הרכיבים"
    : setPartsPrice(product)
      ? "למקום, לפי החלקים"
      : product.category === "place-settings" && product.unitPrice != null
        ? "למקום"
        : product.composition && product.unitPrice != null
          ? "מחיר חבילה"
          : product.unitPrice != null
            ? PRICE_UNIT_LABEL[product.priceUnit ?? "unit"]
            : null;
  // The open panel hangs past the bottom of the card, and the next card in the grid is later in the
  // DOM — so without lifting this one out of the flow the menu is painted underneath its neighbour.
  // (The card also becomes its own stacking context while hovered, because of the -translate-y, so
  // a z-index on the panel alone cannot reach past the card.)
  const [menuOpen, setMenuOpen] = useState(false);
  const lifted = menuOpen ? " z-30" : "";

  // A built-in (lib/catalog/built-in.ts) is never copied or deleted — and nothing in a built-in-only
  // category is copied, since a studio makes no second row there.
  const supplierOrg = useIsSupplier();
  const chip3d = onView3D && hasItemScene(product);
  const editAria = editLabel === "עריכה" ? `עריכת ${product.name}` : `${editLabel} - ${product.name}`;
  const actions: MenuItem[] = [
    { label: editLabel, icon: editLabel === "עריכה" ? Pencil : PackageCheck, onSelect: () => onEdit(product) },
    ...(onBuildSheet && !product.composition ? [{ label: "מפרט ייצור (PDF)", icon: Ruler, onSelect: () => onBuildSheet(product) }] : []),
    ...(onDuplicate && canDuplicate(product, supplierOrg) ? [{ label: "שכפול", icon: Copy, onSelect: () => onDuplicate(product) }] : []),
    ...(onDelete && canDelete(product) ? [{ label: "מחיקה", icon: Trash2, onSelect: () => onDelete(product), danger: true }] : []),
  ];
  // "מובנה" — the studio's one row of this thing, installed with the studio and shaped on the plan.
  const builtInTag = product.builtIn ? (
    <span className="inline-flex shrink-0 items-center rounded-sm bg-accent-tint px-1.5 py-0.5 text-xs font-medium text-accent" title="פריט מובנה - לא נמחק ולא משוכפל; כל השדות שלו ניתנים לעריכה">
      מובנה
    </span>
  ) : null;
  const menu = (
    <Menu
      label={`אפשרויות ל${product.name}`}
      items={actions}
      onOpenChange={setMenuOpen}
      // -me-1 pulls the dot's own padding back out, so the icon lines up with the card's content
      // edge rather than sitting a button's worth of air inside it.
      className="pointer-events-auto -me-1 shrink-0"
    />
  );

  if (layout === "list") {
    return (
      <div
        data-product-card
        className={`${PRODUCT_CARD_ROW_FRAME} transition duration-150 ease-fluid hover:shadow-floating${lifted}`}
      >
        <button
          type="button"
          onClick={() => onEdit(product)}
          aria-label={editAria}
          className="absolute inset-0 z-0 rounded-lg"
        />

        <div className="pointer-events-none relative h-14 w-14 shrink-0 overflow-hidden rounded-md border border-border">
          <ProductImage product={product} />
        </div>

        <div className="pointer-events-none relative min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="font-display truncate text-sm text-ink">{product.name}</h2>
            {product.variants.length > 0 && (
              <span className="nums inline-flex shrink-0 items-center gap-1 text-xs text-muted">
                <Palette className="h-3 w-3" strokeWidth={2} />
                {product.variants.length}
              </span>
            )}
          </div>
          <div className="nums mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
            {size && (
              <>
                <span>{size}</span>
                <span className="text-border" aria-hidden="true">·</span>
              </>
            )}
            <span>{category?.label}</span>
            {builtInTag}
            {flowers && (
              <>
                <span className="text-border" aria-hidden="true">·</span>
                <span className="truncate">{flowers}</span>
              </>
            )}
            {tags.length > 0 && (
              <>
                <span className="text-border" aria-hidden="true">·</span>
                <span className="truncate">{tags.join(", ")}</span>
              </>
            )}
          </div>
        </div>

        <SourcingChip product={product} className="pointer-events-none relative shrink-0" />

        {priced && (
          <span className="pointer-events-none relative flex shrink-0 items-baseline gap-1">
            <span className="nums text-lg font-bold text-ink">{formatPrice(price)}</span>
            {priceNote && <span className="text-xs text-muted">{priceNote}</span>}
          </span>
        )}

        {chip3d && (
          <View3DChip product={product} onOpen={() => onView3D(product)} className="!relative !bottom-auto !end-auto shrink-0" />
        )}

        {menu}
      </div>
    );
  }

  const shownTags = tags.slice(0, 2);
  const extraTags = tags.length - shownTags.length;

  return (
    <div
      data-product-card
      className={`${PRODUCT_CARD_FRAME} transition duration-150 ease-fluid hover:-translate-y-0.5 hover:shadow-floating${lifted}`}
    >
      <button
        type="button"
        onClick={() => onEdit(product)}
        aria-label={editAria}
        className="absolute inset-0 z-0 rounded-lg"
      />

      <div className="pointer-events-none relative flex flex-col">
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
          {/* Only PUBLIC is marked. Private is the default and the overwhelming majority, so a badge
              on every card would be noise; the badge means "this one leaves the studio". */}
          {product.visibility === "public" && (
            <span className="absolute end-1.5 top-1.5 inline-flex items-center gap-1 rounded-pill border border-accent-line bg-accent-tint/90 px-2 py-0.5 text-xs font-semibold text-accent backdrop-blur-sm">
              <Globe className="h-3 w-3" strokeWidth={2} />
              ציבורי
            </span>
          )}
          {/* Always visible, bottom-end: the two top corners are the גוונים and ציבורי badges. */}
          {chip3d && <View3DChip product={product} onOpen={() => onView3D(product)} />}
        </div>

        {/* The "…" sits beside the title rather than over the image: the two corners of the image
            are already spoken for by the גוונים and ציבורי badges, and a menu button that lands on
            top of a badge is a menu button that lands on top of a badge. */}
        <div className="flex items-start justify-between gap-1">
          <h2 className="font-display text-base leading-tight text-ink">{product.name}</h2>
          {menu}
        </div>

        {size && <p className="nums mt-1 text-sm text-muted">{size}</p>}
        {flowers && <p className="nums mt-0.5 truncate text-xs text-muted">{flowers}</p>}

        <div className="mt-1.5 flex items-center gap-1.5 text-sm text-muted">
          <span>{category?.label}</span>
          {builtInTag}
          {/* A composite stands on no one layer — its parts each have their own. */}
          {!product.composition && (
            <>
              <span className="text-border" aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Layers className="h-3.5 w-3.5" strokeWidth={2} />
                {LAYER_LABEL[product.layer]}
              </span>
            </>
          )}
          <SourcingChip product={product} className="ms-auto" />
        </div>

        {tags.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1">
            {shownTags.map((t) => (
              <span key={t} className="rounded-sm border border-border px-1.5 py-0.5 text-xs text-ink-soft">
                {t}
              </span>
            ))}
            {extraTags > 0 && <span className="nums px-1 py-0.5 text-xs text-muted">+{extraTags}</span>}
          </div>
        )}

        {priced && (
          <div className="-mx-2 mt-3 flex items-baseline justify-between gap-1 border-t border-border px-4 pb-1 pt-2.5">
            {priceNote && <span className="text-xs text-muted">{product.composition ? priceNote : `מחיר ${priceNote}`}</span>}
            <span className="nums text-lg font-bold text-ink">{formatPrice(price)}</span>
          </div>
        )}
      </div>
    </div>
  );
});

/** A card before its row has arrived: the card's COMMON shape — photo, name (beside the "…"), size,
 *  category and sourcing, price — without the tag row or a flower line, which most cards do not have
 *  (spec DECIDE 2). Every line sits in an element with the real line's typography, so it is as tall. */
export function ProductCardSkeleton({ layout = "grid" }: { layout?: "grid" | "list" }) {
  if (layout === "list") {
    return (
      <div className={PRODUCT_CARD_ROW_FRAME} aria-hidden data-card-skeleton>
        <Skeleton className="h-14 w-14 shrink-0 rounded-md" />
        <div className="min-w-0 flex-1">
          <p className="font-display text-sm">
            <SkeletonText width="45%" />
          </p>
          <p className="mt-0.5 text-xs">
            <SkeletonText width="65%" />
          </p>
        </div>
        <Skeleton className="h-[22px] w-14 shrink-0" />
        <span className="shrink-0 text-lg font-bold">
          <SkeletonText width="3.5rem" />
        </span>
        <MenuSpace />
      </div>
    );
  }
  return (
    <div className={PRODUCT_CARD_FRAME} aria-hidden data-card-skeleton>
      <Skeleton className="mb-2 aspect-[4/3] w-full rounded-md" />
      <div className="flex items-start justify-between gap-1">
        <h2 className="font-display min-w-0 flex-1 text-base leading-tight">
          <SkeletonText width="70%" />
        </h2>
        <MenuSpace />
      </div>
      <p className="mt-1 text-sm">
        <SkeletonText width="45%" />
      </p>
      {/* Category · layer · sourcing wraps onto two lines at a card's width — on almost every card. */}
      <div className="mt-1.5 text-sm">
        <p>
          <SkeletonText width="60%" />
        </p>
        <p>
          <SkeletonText width="35%" />
        </p>
      </div>
      <div className="-mx-2 mt-3 flex items-baseline justify-between gap-1 border-t border-border px-4 pb-1 pt-2.5">
        <span className="text-xs">
          <SkeletonText width="3.5rem" />
        </span>
        <span className="text-lg font-bold">
          <SkeletonText width="3rem" />
        </span>
      </div>
    </div>
  );
}

/** The room the "…" takes: the same IconButton the Menu draws, never seen and never focused, so the
 *  title row is exactly as tall as a real card's. */
function MenuSpace() {
  return (
    <div className="invisible relative -me-1 shrink-0">
      <IconButton label="" tabIndex={-1}>
        <span className="block h-4 w-4" />
      </IconButton>
    </div>
  );
}

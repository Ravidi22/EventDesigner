"use client";
// The items the studio opened to this client (EVE-212, spec 2026-12-28 §4.2): the catalog of them, and
// the bar of the one that is selected. What each does to the drawing is lib/client-portal/item-edits.ts,
// and what is kept of it is the server's filter.
import { useMemo, useState, type ReactNode } from "react";
import { Copy, RefreshCw, Shapes, Trash2, type LucideIcon } from "lucide-react";
import { ProductImage } from "@/app/(app)/catalog/product-image";
import { CATEGORY_BY_ID } from "@/lib/catalog/categories";
import type { Product } from "@/lib/catalog/types";
import type { Placement } from "@/lib/design-document/types";
import { defaultVariantId, resolve } from "@/lib/studio/catalog-resolver";
import { carryProduct, dropCarried } from "@/lib/studio/drag-payload";
import { Bar, BarButton, Rotation } from "@/components/inspector-bar";
import { Popover } from "@/components/popover";
import { SearchInput } from "@/components/search-input";
import { Swatch } from "@/components/swatch-field";

/** One row and one of its shades: what is placed, or swapped to. */
export interface Pick {
  product: Product;
  variantId: string;
}

/** Past this many rows a list is searched rather than read. */
export const SEARCH_FROM = 12;

/** The rows, by category: a photo or the plan's own drawing, the name, the shades. `priceOf`: what the
 *  client pays for one, when the studio shows prices. */
export function OpenRows({
  products,
  chosen,
  draggable = false,
  priceOf,
  onPick,
}: {
  products: readonly Product[];
  /** The variant that is armed, or what the item is now. */
  chosen?: string;
  draggable?: boolean;
  priceOf?: (pick: Pick) => string | null;
  onPick: (pick: Pick) => void;
}) {
  const [query, setQuery] = useState("");
  const groups = useMemo(() => {
    const q = query.trim();
    const out = new Map<string, Product[]>();
    for (const p of products) if (!q || p.name.includes(q)) out.set(p.category, [...(out.get(p.category) ?? []), p]);
    return [...out];
  }, [products, query]);
  return (
    <div className="flex flex-col gap-3">
      {products.length > SEARCH_FROM && <SearchInput value={query} onChange={setQuery} aria-label="חיפוש פריט" placeholder="חיפוש פריט" />}
      {groups.length === 0 && <p className="text-[13px] text-muted">לא נמצא פריט כזה</p>}
      {groups.map(([category, rows]) => (
        <section key={category}>
          {(groups.length > 1 || draggable) && <h4 className="mb-1 text-xs font-semibold text-muted">{CATEGORY_BY_ID[category]?.label ?? ""}</h4>}
          <ul className="flex flex-col gap-0.5">
            {rows.map((p) => (
              <OpenRow key={p.id} product={p} chosen={chosen} draggable={draggable} priceOf={priceOf} onPick={onPick} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function OpenRow({ product: p, chosen, draggable, priceOf, onPick }: { product: Product; chosen?: string; draggable: boolean; priceOf?: (pick: Pick) => string | null; onPick: (pick: Pick) => void }) {
  const shades = p.variants.filter((v) => !v.archived);
  const mine = shades.find((v) => v.id === chosen) ?? (chosen === p.id ? p : undefined);
  const now: Pick = { product: p, variantId: mine?.id ?? defaultVariantId(p) };
  const price = priceOf?.(now);
  return (
    <li className={"rounded-sm transition-colors " + (mine ? "bg-accent-wash" : "hover:bg-accent-tint")}>
      <button
        type="button"
        aria-pressed={!!mine}
        onClick={() => onPick(now)}
        draggable={draggable}
        onDragStart={
          draggable
            ? (e) => {
                e.dataTransfer.setData("text/product", p.id);
                e.dataTransfer.effectAllowed = "copy";
                // The plan cannot ask a drag what it carries until it lands, and draws its lines before.
                carryProduct(p);
              }
            : undefined
        }
        onDragEnd={draggable ? dropCarried : undefined}
        className="flex min-h-11 w-full items-center gap-2.5 px-2 py-1.5 text-start"
      >
        <span className="h-10 w-10 shrink-0 overflow-hidden rounded-sm bg-inset">
          <ProductImage product={p} />
        </span>
        <span className="min-w-0 flex-1">
          <span className={"block truncate text-sm font-medium " + (mine ? "text-accent" : "text-ink")}>{p.name}</span>
          {price && <span className="nums block text-xs text-muted">{price}</span>}
        </span>
      </button>
      {shades.length > 1 && (
        <span className="flex flex-wrap gap-1 px-2 pb-2 ps-14">
          {shades.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={v.id === chosen}
              aria-label={`${p.name} · ${v.name}`}
              title={v.name}
              onClick={() => onPick({ product: p, variantId: v.id })}
              className={"flex h-8 items-center gap-1 rounded-md border px-1.5 text-xs " + (v.id === chosen ? "border-accent text-accent" : "border-border text-ink-soft hover:border-accent-line")}
            >
              {v.swatch && <Swatch color={v.swatch} size={16} />}
              {(!v.swatch || v.id === chosen) && <span className="max-w-24 truncate">{v.name}</span>}
            </button>
          ))}
        </span>
      )}
    </li>
  );
}

/** One open item, selected: what it is, and what can be done with it. */
export function ItemBar({
  item,
  where,
  options,
  priceOf,
  onSwap,
  onEvery,
  onRotate,
  onDelete,
  onClose,
}: {
  item: Placement;
  /** "על שולחן 4", or nothing for what stands on the floor. */
  where?: string;
  /** The open rows of its category. */
  options: readonly Product[];
  priceOf?: (pick: Pick) => string | null;
  onSwap: (pick: Pick) => void;
  /** Only for what stands on a table. */
  onEvery?: () => void;
  onRotate?: (deg: number) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const row = resolve(item.variantId);
  // One row in one shade is nothing to choose from.
  const choices = options.reduce((n, p) => n + Math.max(1, p.variants.filter((v) => !v.archived).length), 0);
  return (
    <Bar icon={Shapes} title={row?.label ?? "פריט"} facts={where} onClose={onClose}>
      {choices > 1 && (
        <PickPopover label="החלפה" value="החלפה" options={options} chosen={item.variantId} priceOf={priceOf} onPick={onSwap} />
      )}
      {onRotate && <Rotation value={item.rotation} onChange={onRotate} />}
      {onEvery && (
        <button type="button" onClick={onEvery} className="flex h-9 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-[13px] font-semibold text-ink-soft hover:text-accent">
          <Copy className="h-4 w-4" strokeWidth={1.75} />
          לכל השולחנות כמו זה
        </button>
      )}
      <div className="ms-auto flex items-center gap-1">
        <BarButton icon={Trash2} label="הסרת הפריט · Delete" tone="danger" onClick={onDelete} />
      </div>
    </Bar>
  );
}

/** A chip that opens the rows to choose from: "החלפה", "מפה", "כיסאות". */
export function PickPopover({ label, icon = RefreshCw, value, options, chosen, priceOf, onPick, children }: { label: string; icon?: LucideIcon; value?: string; options: readonly Product[]; chosen?: string; priceOf?: (pick: Pick) => string | null; onPick: (pick: Pick) => void; children?: (close: () => void) => ReactNode }) {
  return (
    <Popover label={label} icon={icon} value={value} panelClassName="w-80">
      {(close) => (
        <>
          <OpenRows
            products={options}
            chosen={chosen}
            priceOf={priceOf}
            onPick={(pick) => {
              onPick(pick);
              close();
            }}
          />
          {children?.(close)}
        </>
      )}
    </Popover>
  );
}

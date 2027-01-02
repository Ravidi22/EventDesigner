"use client";
// What a client may add to their sketch: the studio's table types, and the items it opened to them. The
// studio's own catalog rail (app/(app)/studio/catalog-rail.tsx) in its frame and its rows, and on a phone the
// same sheet. A row is pressed and then the plan, or dragged onto it.
import { useMemo, useState } from "react";
import { MousePointerClick } from "lucide-react";
import { ProductImage } from "@/app/(app)/catalog/product-image";
import { RAIL_FRAME, RAIL_HEAD, RAIL_LIST, RAIL_ROW_FRAME } from "@/components/catalog-rail-frame";
import { SheetPanel } from "@/components/panel-sheet";
import { SearchInput } from "@/components/search-input";
import { Swatch } from "@/components/swatch-field";
import { CATEGORY_BY_ID } from "@/lib/catalog/categories";
import type { Product } from "@/lib/catalog/types";
import { defaultVariantId } from "@/lib/studio/catalog-resolver";
import { carryProduct, dropCarried } from "@/lib/studio/drag-payload";
import { SEARCH_FROM, type Pick } from "./open-items";

export function AddRail({
  tables,
  items,
  armed,
  priceOf,
  onArm,
}: {
  tables: readonly Product[];
  items: readonly Product[];
  /** What is in hand: a table's type by its id, an item by its shade. */
  armed: string | null;
  priceOf: (pick: Pick) => string | null;
  /** Null puts back what is in hand. */
  onArm: (pick: Pick | null) => void;
}) {
  const [query, setQuery] = useState("");
  const groups = useMemo(() => {
    const q = query.trim();
    const out = new Map<string, Product[]>();
    for (const p of [...tables, ...items]) if (!q || p.name.includes(q)) out.set(p.category, [...(out.get(p.category) ?? []), p]);
    return [...out];
  }, [tables, items, query]);
  const long = tables.length + items.length > SEARCH_FROM;
  return (
    <SheetPanel id="rail" title="הוספה לסקיצה" className={RAIL_FRAME}>
      {/* On a phone the sheet has the name, and the head is there only for the search. */}
      <div className={RAIL_HEAD + (long ? "" : " max-md:hidden")}>
        <div>
          <h2 className="text-[13px] font-bold text-ink">הוספה לסקיצה</h2>
        </div>
        {long && <SearchInput value={query} onChange={setQuery} placeholder="חיפוש…" aria-label="חיפוש שולחן או פריט" className="min-w-0 flex-1" />}
        <p className="rail-hint text-xs leading-relaxed text-muted">לחצו על שורה ואז על התוכנית, או גררו אותה אליה.</p>
      </div>
      <div className={RAIL_LIST + " overflow-y-auto"}>
        {groups.length === 0 && <p className="px-2 py-3 text-[13px] text-muted">לא נמצא פריט כזה</p>}
        {groups.map(([category, rows]) => (
          <section key={category} className="pb-2">
            <h3 className="px-1.5 py-1.5 text-xs font-semibold text-muted">{CATEGORY_BY_ID[category]?.label ?? ""}</h3>
            <ul className="flex flex-col gap-1">
              {rows.map((p) => (
                <AddRow key={p.id} product={p} armed={armed} priceOf={priceOf} onArm={onArm} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </SheetPanel>
  );
}

function AddRow({ product: p, armed, priceOf, onArm }: { product: Product; armed: string | null; priceOf: (pick: Pick) => string | null; onArm: (pick: Pick | null) => void }) {
  const table = p.category === "tables";
  const shades = table ? [] : p.variants.filter((v) => !v.archived);
  const inHand = !!armed && (armed === p.id || shades.some((v) => v.id === armed));
  const now: Pick = { product: p, variantId: inHand && armed !== p.id ? armed : defaultVariantId(p) };
  const seats = table ? Number(p.categoryFields?.seats) : 0;
  const line = [seats > 0 && `${seats} מקומות`, !table && priceOf(now)].filter(Boolean).join(" · ");
  return (
    <li className={"rounded-md border transition-colors " + (inHand ? "border-accent-line bg-accent-tint" : "border-transparent hover:border-border hover:bg-bg")}>
      <button
        type="button"
        aria-pressed={inHand}
        onClick={() => onArm(inHand ? null : now)}
        draggable
        onDragStart={(e) => {
          onArm(null);
          e.dataTransfer.setData("text/product", p.id);
          e.dataTransfer.effectAllowed = "copy";
          // The plan cannot ask a drag what it carries until it lands, and draws its lines before.
          carryProduct(p);
        }}
        onDragEnd={dropCarried}
        className={RAIL_ROW_FRAME + " w-full cursor-grab border-transparent text-start active:cursor-grabbing"}
      >
        <span className="h-10 w-10 shrink-0 overflow-hidden rounded-sm bg-inset">
          <ProductImage product={p} />
        </span>
        <span className="min-w-0 flex-1">
          <span className={"block truncate text-sm font-medium " + (inHand ? "text-accent" : "text-ink")}>{p.name}</span>
          {line && <span className="nums block truncate text-xs text-muted">{line}</span>}
        </span>
        {inHand && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-sm bg-surface px-1.5 py-0.5 text-xs font-semibold text-accent">
            <MousePointerClick className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
            מניחים
          </span>
        )}
      </button>
      {shades.length > 1 && (
        <span className="flex flex-wrap gap-1 px-1.5 pb-1.5 ps-[58px]">
          {shades.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={v.id === armed}
              aria-label={`${p.name} · ${v.name}`}
              title={v.name}
              onClick={() => onArm({ product: p, variantId: v.id })}
              className={"flex h-8 items-center gap-1 rounded-md border px-1.5 text-xs " + (v.id === armed ? "border-accent text-accent" : "border-border text-ink-soft hover:border-accent-line")}
            >
              {v.swatch && <Swatch color={v.swatch} size={16} />}
              {(!v.swatch || v.id === armed) && <span className="max-w-24 truncate">{v.name}</span>}
            </button>
          ))}
        </span>
      )}
    </li>
  );
}

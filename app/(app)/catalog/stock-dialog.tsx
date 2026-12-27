"use client";

import { useEffect, useRef, useState } from "react";
import { PackageCheck } from "lucide-react";
import type { Product } from "@/lib/catalog/types";
import { CATEGORY_BY_ID } from "@/lib/catalog/categories";
import { formatDimensions } from "@/lib/catalog/format";
import { Button } from "@/components/button";
import { NumberField } from "@/components/number-field";
import { MODAL_CLASS, ModalFooter, ModalHeader, ModalStatus } from "@/components/modal-frame";

// What a card opens for a role that does not edit the catalog (crew, EVE-182, Ravid 2026-12-25: "crew
// may still change stock counts… the screen should offer crew only the stock control"). The drawer is
// the catalog's editor and crew is offered none of it: this is the item's name, its size and where it
// comes from, and — for a row the studio OWNS — the one number crew may change, saved alone through
// saveStockCount. A rented or bought row, a composite, a supplier's row keep no count: said, and
// nothing to press but סגירה.

/** Does this row keep a count on the shelf — the drawer's own rule: owned, not a composite, a studio's
 *  (a supplier's drawer asks for none). */
export function keepsStockCount(p: Product, supplierOrg: boolean): boolean {
  return !supplierOrg && !p.composition && (p.stockKind ?? "owned") === "owned";
}

/** Why a row keeps no count, in one sentence. */
function noCountReason(p: Product, supplierOrg: boolean): string {
  if (supplierOrg) return "בקטלוג של ספק לא נשמרת ספירת מלאי.";
  if (p.composition) return "פריט מורכב נספר לפי הפריטים שהוא בנוי מהם.";
  return p.stockKind === "rented" ? "הפריט נשכר לכל אירוע, ולכן אין לו ספירה במחסן." : "הפריט נקנה לכל אירוע, ולכן אין לו ספירה במחסן.";
}

export function StockDialog({
  product,
  supplierOrg,
  onSave,
  onClose,
}: {
  /** The row whose card was opened; null = closed. */
  product: Product | null;
  supplierOrg: boolean;
  /** The stock-only save: true once the server has it, else the reason to show. */
  onSave: (productId: string, stockQty: number | null) => Promise<true | string>;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The draft starts from the row each time a card opens it — reset while rendering, not in an effect.
  const [shown, setShown] = useState<string | null>(null);
  if ((product?.id ?? null) !== shown) {
    setShown(product?.id ?? null);
    setCount(product?.stockQty ?? 0);
    setError(null);
    setBusy(false);
  }

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (product && !d.open) d.showModal();
    if (!product && d.open) d.close();
  }, [product]);

  const counts = !!product && keepsStockCount(product, supplierOrg);
  const changed = counts && (count || null) !== (product?.stockQty ?? null);
  const category = product ? CATEGORY_BY_ID[product.category] : undefined;

  const save = async () => {
    if (!product || !changed || busy) return;
    setBusy(true);
    setError(null);
    const answer = await onSave(product.id, count || null);
    setBusy(false);
    if (answer === true) onClose();
    else setError(answer);
  };

  return (
    <dialog ref={ref} onClose={onClose} onCancel={onClose} className={MODAL_CLASS} aria-labelledby="stock-dialog-title">
      {product && (
        <form
          className="w-[min(92vw,25rem)] text-right"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <ModalHeader
            tile={<PackageCheck className="h-[18px] w-[18px]" strokeWidth={1.75} />}
            title={product.name}
            titleId="stock-dialog-title"
            facts={[category?.label, formatDimensions(product.dimensions)].filter(Boolean).join(" · ")}
            onClose={onClose}
            closeTabIndex={-1}
          />
          <div className="flex flex-col gap-3 px-5 pb-5 pt-[18px] text-sm">
            {counts ? (
              <>
                {/* A count, so whole — the drawer's field, word for word: 0 is "לא נספר". */}
                <NumberField
                  id="stock-count"
                  label="כמה יש לכם"
                  className="w-44"
                  min={0}
                  decimals={0}
                  hideZero
                  placeholder="לא נספר"
                  value={count}
                  onChange={(v) => setCount(Math.max(0, Math.round(v)))}
                />
                <p className="text-xs leading-relaxed text-muted">כאן משנים רק את ספירת המלאי. שאר פרטי הפריט נערכים בידי בעלי העסק או המעצבים.</p>
              </>
            ) : (
              <p className="leading-relaxed text-ink-soft">{noCountReason(product, supplierOrg)}</p>
            )}
          </div>
          <ModalFooter>
            {counts && (
              <Button type="submit" size="sm" variant="primary" disabled={!changed || busy}>
                {busy ? "שומר…" : "שמירה"}
              </Button>
            )}
            <Button type="button" size="sm" variant={counts ? "outline" : "primary"} onClick={onClose}>
              {counts ? "ביטול" : "סגירה"}
            </Button>
            {error && <ModalStatus tone="alert">{error}</ModalStatus>}
          </ModalFooter>
        </form>
      )}
    </dialog>
  );
}

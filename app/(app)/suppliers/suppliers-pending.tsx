"use client";

import { PAGE_GUTTER } from "@/components/page-gutter";
import { SupplierCardSkeleton } from "./supplier-card";
import { ProcurementPending } from "./procurement-tab";

// /suppliers before its lists have arrived (spec 2026-11-29 §6). The reads stay in the browser (a
// non-goal of the spec): what changed is that the tab pills are drawn at once, and every tab's text
// loader ("טוען את הספקים…", "מחשב את הרכש…", "טוען הזמנות…") became that tab's own skeleton. This
// file is the pills, the suppliers tab's grid skeleton, and loading.tsx's view — which draws the
// default tab (רכש) and issues no read.

export type SuppliersTab = "suppliers" | "expenses" | "procurement" | "orders";

// The derived tab first, the typed ledger last (2026-10-30): רכש is what the screen is for, and it
// is the one tab that fills itself.
export const SUPPLIERS_TABS: { id: SuppliersTab; label: string }[] = [
  { id: "procurement", label: "רכש" },
  { id: "orders", label: "הזמנות" },
  { id: "suppliers", label: "ספקים" },
  { id: "expenses", label: "הוצאות" },
];

export function SuppliersTabs({ tab, onTab }: { tab: SuppliersTab; onTab: (t: SuppliersTab) => void }) {
  return (
    <div className="flex shrink-0 gap-1 rounded-pill bg-bg p-1">
      {SUPPLIERS_TABS.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => onTab(t.id)}
          aria-pressed={tab === t.id}
          className={
            "rounded-pill px-4 py-1.5 text-sm transition-colors " +
            (tab === t.id ? "bg-surface font-bold text-accent shadow-floating" : "font-semibold text-muted hover:text-accent-hover")
          }
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export const SUPPLIER_GRID = { gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))" };

/** The suppliers tab's grid before the list is here. */
export function SupplierGridSkeleton() {
  return (
    <div className="grid gap-4" style={SUPPLIER_GRID} aria-busy="true">
      {Array.from({ length: 6 }, (_, i) => (
        <SupplierCardSkeleton key={i} />
      ))}
    </div>
  );
}

const noop = () => {};

/** /suppliers' `loading.tsx`: the pills and the default tab's pending view (spec DECIDE 1). */
export function SuppliersPending() {
  return (
    <div className={PAGE_GUTTER} inert aria-busy="true">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SuppliersTabs tab="procurement" onTab={noop} />
      </div>
      <ProcurementPending />
      <span className="sr-only">טוען את הספקים…</span>
    </div>
  );
}

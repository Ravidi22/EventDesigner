"use client";

import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import type { Ledger } from "@/lib/billing/actions";
import { DOCUMENT_KINDS, KIND_LABEL, type DocumentKind } from "@/lib/billing/types";
import { formatPrice } from "@/lib/catalog/format";
import { Button } from "@/components/button";
import { IconButton } from "@/components/icon-button";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { Skeleton, SkeletonText } from "@/components/skeleton";

// The ledger's parts, shared by the screen and its pending view (spec 2026-11-29 §6): the month bar
// (the month comes from the route, so it is real before the documents are — page.tsx hands it down),
// the five tiles (labels real, figures bars), the kind chips (real), and the table's frame (its header
// real, its body rows bars). `loading.tsx` renders BillingPending the instant the link is clicked.

export type KindFilter = DocumentKind | "all";

export const KIND_FILTERS: { id: KindFilter; label: string }[] = [{ id: "all", label: "הכול" }, ...DOCUMENT_KINDS.map((k) => ({ id: k, label: KIND_LABEL[k] }))];

export const monthLabel = (m: string) => new Date(`${m}-01T12:00:00`).toLocaleDateString("he-IL", { month: "long", year: "numeric" });
export const shiftMonth = (m: string, by: number) => {
  const [y, mo] = m.split("-").map(Number);
  const d = new Date(y, mo - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

/** The month and its arrows, and the CSV for the accountant. With no `month` (loading.tsx, which is
 *  drawn before the route's month is read) the name is a bar and the arrows wait. */
export function MonthBar({ month, onGo, csvDisabled, onCsv }: { month?: string; onGo?: (m: string) => void; csvDisabled: boolean; onCsv?: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-1">
        {/* → is the previous month in an RTL app: the arrows point where the months go. */}
        <IconButton label="החודש הקודם" disabled={!month} onClick={() => month && onGo?.(shiftMonth(month, -1))}>
          <ChevronRight className="h-4 w-4" strokeWidth={2} />
        </IconButton>
        <h2 className="min-w-[9rem] text-center font-display text-h2 text-ink">{month ? monthLabel(month) : <SkeletonText width="7rem" />}</h2>
        <IconButton label="החודש הבא" disabled={!month} onClick={() => month && onGo?.(shiftMonth(month, 1))}>
          <ChevronLeft className="h-4 w-4" strokeWidth={2} />
        </IconButton>
      </div>
      <Button variant="outline" size="sm" onClick={onCsv} disabled={csvDisabled}>
        <Download className="h-4 w-4" strokeWidth={2} />
        ייצוא לרואה החשבון (CSV)
      </Button>
    </div>
  );
}

function Tile({ label, value }: { label: string; value?: string }) {
  return (
    <div className="rounded-md border border-border bg-surface px-4 py-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="nums mt-0.5 text-lg font-semibold text-ink">{value ?? <SkeletonText width="5rem" />}</p>
    </div>
  );
}

/** The month's five figures; bars until the ledger is here. */
export function LedgerTiles({ totals }: { totals?: Ledger["totals"] }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
      <Tile label="מסמכים" value={totals && String(totals.count)} />
      <Tile label="לפני מע״מ" value={totals && formatPrice(totals.net)} />
      <Tile label="מע״מ" value={totals && formatPrice(totals.vat)} />
      <Tile label="כולל מע״מ" value={totals && formatPrice(totals.gross)} />
      <Tile label="התקבל בפועל" value={totals && formatPrice(totals.received)} />
    </div>
  );
}

export function KindChips({ kind, onKind }: { kind: KindFilter; onKind: (k: KindFilter) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {KIND_FILTERS.map((f) => (
        <button
          key={f.id}
          type="button"
          onClick={() => onKind(f.id)}
          aria-pressed={kind === f.id}
          className={"rounded-pill border px-3 py-1 text-xs font-medium transition-colors " + (kind === f.id ? "border-accent bg-accent-tint text-accent" : "border-border text-ink-soft hover:border-accent-line hover:text-ink")}
        >
          {f.label}
        </button>
      ))}
    </div>
  );
}

/** The table's frame and its header row; the body is the caller's. */
export function LedgerTable({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-md border border-border bg-surface">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-xs text-muted">
            <th className="px-4 py-2.5 text-start font-medium">תאריך</th>
            <th className="px-4 py-2.5 text-start font-medium">מסמך</th>
            <th className="px-4 py-2.5 text-start font-medium">לקוח</th>
            <th className="px-4 py-2.5 text-end font-medium">לפני מע״מ</th>
            <th className="px-4 py-2.5 text-end font-medium">מע״מ</th>
            <th className="px-4 py-2.5 text-end font-medium">סה״כ</th>
            <th className="px-4 py-2.5 text-start font-medium">מצב</th>
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

/** Eight document rows before the ledger is here — each cell a bar in the cell's own padding, and the
 *  status chip's room, so a row is as tall as a real one. */
export function LedgerSkeletonRows() {
  return (
    <>
      {Array.from({ length: 8 }, (_, i) => (
        <tr key={i} className="border-b border-border-soft last:border-0" aria-hidden data-row-skeleton>
          {["4.5rem", "7rem", "6rem", "3.5rem", "3rem", "4rem"].map((w, j) => (
            <td key={j} className={"px-4 py-2.5 " + (j >= 3 ? "text-end" : "")}>
              <SkeletonText width={w} />
            </td>
          ))}
          <td className="px-4 py-2.5">
            <Skeleton className="h-[27px] w-16 rounded-pill" />
          </td>
        </tr>
      ))}
    </>
  );
}

const noop = () => {};

/** /billing's `loading.tsx` (spec DECIDE 1): the month is not known yet, so its name is a bar. */
export function BillingPending() {
  return (
    <div className={`space-y-4 ${PAGE_GUTTER}`} inert aria-busy="true">
      <MonthBar csvDisabled />
      <LedgerTiles />
      <KindChips kind="all" onKind={noop} />
      <LedgerTable>
        <LedgerSkeletonRows />
      </LedgerTable>
      <span className="sr-only">טוען את החשבונות…</span>
    </div>
  );
}

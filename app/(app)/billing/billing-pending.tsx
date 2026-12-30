"use client";

import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import type { Ledger } from "@/lib/billing/actions";
import { DOCUMENT_KINDS, KIND_LABEL, type DocumentKind } from "@/lib/billing/types";
import { billingOpen } from "@/lib/billing/billing-open";
import { formatPrice } from "@/lib/catalog/format";
import { Button } from "@/components/button";
import { ControlBar, FilterChip } from "@/components/control-bar";
import { IconButton } from "@/components/icon-button";
import { SearchInput } from "@/components/search-input";
import { Skeleton, SkeletonText } from "@/components/skeleton";
import { BillingRail } from "./billing-rail";

// The ledger's parts (יומן חודשי, the "Billing" board's 4b), shared by the screen and its pending
// view: the bar (the rail, the month and its arrows, the search, the "…" with the CSV, מסמך חדש; the
// kind chips under it), the month's five figures as ONE strip, and the table's frame.

export type KindFilter = DocumentKind | "all";

export const KIND_FILTERS: { id: KindFilter; label: string }[] = [{ id: "all", label: "הכול" }, ...DOCUMENT_KINDS.map((k) => ({ id: k, label: KIND_LABEL[k] }))];

export const monthLabel = (m: string) => new Date(`${m}-01T12:00:00`).toLocaleDateString("he-IL", { month: "long", year: "numeric" });
export const shiftMonth = (m: string, by: number) => {
  const [y, mo] = m.split("-").map(Number);
  const d = new Date(y, mo - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

/** The month and its arrows. With no `month` the name is a bar and the arrows wait. */
export function MonthNav({ month, onGo }: { month?: string; onGo?: (m: string) => void }) {
  return (
    <div className="flex shrink-0 items-center gap-0.5">
      {/* → is the previous month in an RTL app: the arrows point where the months go. */}
      <IconButton label="החודש הקודם" disabled={!month} onClick={() => month && onGo?.(shiftMonth(month, -1))}>
        <ChevronRight className="h-4 w-4" strokeWidth={2} />
      </IconButton>
      <span className="min-w-[7.5rem] whitespace-nowrap text-center text-[17px] font-bold text-ink">{month ? monthLabel(month) : <SkeletonText width="6rem" />}</span>
      <IconButton label="החודש הבא" disabled={!month} onClick={() => month && onGo?.(shiftMonth(month, 1))}>
        <ChevronLeft className="h-4 w-4" strokeWidth={2} />
      </IconButton>
    </div>
  );
}

/** The ledger's bar. `end` is the "…" and מסמך חדש (the screen's); a pending bar draws them inert. */
export function LedgerBar({
  month,
  onGo,
  search,
  onSearch,
  kind,
  onKind,
  count,
  end,
}: {
  month?: string;
  onGo?: (m: string) => void;
  search: string;
  onSearch: (v: string) => void;
  kind: KindFilter;
  onKind: (k: KindFilter) => void;
  count?: number;
  end: ReactNode;
}) {
  return (
    <ControlBar
      start={
        <>
          {billingOpen() && <BillingRail tab="ledger" />}
          <MonthNav month={month} onGo={onGo} />
          <SearchInput value={search} onChange={onSearch} placeholder="חיפוש לקוח או מספר מסמך…" aria-label="חיפוש לקוח או מספר מסמך" className="min-w-48 max-w-80 flex-[1_1_224px]" />
        </>
      }
      end={end}
      chips={KIND_FILTERS.map((f) => (
        <FilterChip key={f.id} active={kind === f.id} onClick={() => onKind(f.id)}>
          {f.label}
        </FilterChip>
      ))}
      info={<span className="nums whitespace-nowrap text-sm text-muted">{count === undefined ? <SkeletonText width="4rem" /> : `${count} מסמכים`}</span>}
    />
  );
}

/** The month's five figures, one strip; bars until the ledger is here. */
export function LedgerTiles({ totals }: { totals?: Ledger["totals"] }) {
  const cells: [string, string | undefined][] = [
    ["מסמכים", totals && String(totals.count)],
    ["לפני מע״מ", totals && formatPrice(totals.net)],
    ["מע״מ", totals && formatPrice(totals.vat)],
    ["כולל מע״מ", totals && formatPrice(totals.gross)],
    ["התקבל בפועל", totals && formatPrice(totals.received)],
  ];
  return (
    <div className="grid grid-cols-2 rounded-lg card sm:grid-cols-5">
      {cells.map(([label, value]) => (
        <div key={label} className="border-border-soft px-4 py-2.5 sm:border-e sm:last:border-e-0">
          <p className="text-xs text-muted">{label}</p>
          <p className="nums mt-0.5 text-lg font-semibold text-ink">{value ?? <SkeletonText width="5rem" />}</p>
        </div>
      ))}
    </div>
  );
}

/** The table's frame and its header row; the body is the caller's. */
export function LedgerTable({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-lg card">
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

/** The ledger tab before its month is read. */
export function LedgerPending({ month }: { month?: string }) {
  return (
    <>
      <LedgerBar
        month={month}
        search=""
        onSearch={noop}
        kind="all"
        onKind={noop}
        end={
          <Button size="sm" icon={<Plus className="h-3.5 w-3.5" strokeWidth={2.5} />} disabled>
            מסמך חדש
          </Button>
        }
      />
      <div className="space-y-4">
        <LedgerTiles />
        <LedgerTable>
          <LedgerSkeletonRows />
        </LedgerTable>
      </div>
    </>
  );
}

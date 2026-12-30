"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, Plus, ReceiptText } from "lucide-react";
import { fetchCollections, type Ledger, type LedgerRow } from "@/lib/billing/actions";
import { BILLING_CLOSED, billingOpen } from "@/lib/billing/billing-open";
import { KIND_LABEL, STATUS_LABEL, documentName } from "@/lib/billing/types";
import { formatPrice } from "@/lib/catalog/format";
import { defused } from "@/lib/csv-cell";
import { saveFile } from "@/lib/ui/save-file";
import { formatEventDate } from "@/lib/events/types";
import { Button } from "@/components/button";
import { Menu } from "@/components/menu";
import { EmptyState } from "@/components/empty-state";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { StatusChip } from "@/components/status-chip";
import { useResolved } from "@/components/use-resolved";
import { LedgerBar, LedgerSkeletonRows, LedgerTable, LedgerTiles, type KindFilter } from "./billing-pending";
import { NewDocumentDialog, useBillingAction } from "./billing-action";

// יומן חודשי (/billing?tab=ledger; the "Billing" board's 4b, "kept as it is · five tiles become one
// summary strip · CSV in the corner"). The ledger: one month of documents, newest first, the month's figures above, the CSV the
// accountant wants in the corner. A LIST in the sidebar's register, not a dashboard — the numbers
// that matter are five, and they sit in one row of tiles.
//
// Filters are a lens over the month the server already read (the kind chips, the header search);
// the month itself is a route parameter, so a link to October is a link to October.
//
// The page hands over the ledger as the read it started and did not wait for (spec 2026-11-29 §3.6),
// with the MONTH as a plain prop worked out before it (lib/billing/rules.ts ledgerMonth): until the
// documents land the month bar, the tile labels and the kind chips are real, the figures and the
// table's rows are bars (./billing-pending.tsx).
export function BillingScreen({ data, month }: { data: Ledger | Promise<Ledger>; month: string }) {
  const router = useRouter();
  const { value, error, retry } = useResolved(data);
  const [kind, setKind] = useState<KindFilter>("all");
  const [search, setSearch] = useState("");
  const [newDoc, setNewDoc] = useState<{ id: string; label: string }[] | null>(null);
  const action = useBillingAction();
  const go = (m: string) => router.push(`/billing?tab=ledger&month=${m}`);
  // מסמך חדש asks which event first — the events that have a quote or a document.
  const openNew = async () => {
    try {
      const c = await fetchCollections();
      setNewDoc(c.events.map((e) => ({ id: e.id, label: e.clientName })));
    } catch {
      setNewDoc([]);
    }
  };
  // The ledger shown is the month the address names. Another month is a new QUESTION, not a refresh of
  // this one (spec §3.4 keeps a list only through a re-read of itself): while it is read the bar names
  // it and the figures and rows go back to bars — never last month's documents under this month's name.
  const ledger = value && value.month === month ? value : null;

  const rows = useMemo(() => {
    if (!ledger) return [];
    const q = search.trim().toLowerCase();
    return ledger.rows.filter((r) => (kind === "all" || r.kind === kind) && (!q || r.clientName.toLowerCase().includes(q) || String(r.number).includes(q)));
  }, [ledger, kind, search]);

  // ONE tree for every state — the bar, the tiles and the chips keep their place and their focus when
  // the month lands; only the figures and the rows change.
  return (
    <div className={PAGE_GUTTER} aria-busy={!ledger && !error}>
      <LedgerBar
        month={month}
        onGo={go}
        search={search}
        onSearch={setSearch}
        kind={kind}
        onKind={setKind}
        count={ledger ? rows.length : undefined}
        end={
          <>
            <Menu
              label="עוד פעולות"
              items={[{ label: "ייצוא לרואה החשבון (CSV)", icon: Download, onSelect: () => { if (ledger && ledger.rows.length > 0) downloadCsv(ledger); } }]}
            />
            {billingOpen() && (
              <Button size="sm" icon={<Plus className="h-3.5 w-3.5" strokeWidth={2.5} />} onClick={() => void openNew()}>
                מסמך חדש
              </Button>
            )}
          </>
        }
      />
      <div className="space-y-4">
        {error && (
          <p role="alert" className="flex items-center gap-3 rounded-md border border-alert bg-alert-tint px-4 py-2.5 text-sm text-ink">
            לא ניתן לטעון את החשבונות
            <Button variant="outline" size="sm" className="ms-auto" onClick={retry}>
              נסו שוב
            </Button>
          </p>
        )}
        {(ledger || !error) && <LedgerTiles totals={ledger?.totals} />}
        {/* The tiles add up every issuer's documents (EVE-136): two legal entities are two taxpayers,
            and their VAT is reported apart. Until the ledger is per entity, say so — the CSV's
            "מנפיק" column splits it (PR #99 review). */}
        {ledger && new Set(ledger.rows.map((r) => r.issuer?.entityId ?? "")).size > 1 && (
          <p className="text-sm text-ink-soft">הסכומים כוללים את המסמכים של כל המנפיקים יחד. לדיווח מע״מ של ישות אחת - סננו את קובץ ה־CSV לפי עמודת ״מנפיק״.</p>
        )}
  
        {ledger && (ledger.unsent > 0 || ledger.pendingAllocation > 0) && (
          <p className="text-sm text-warn-ink">
            {[ledger.unsent > 0 && `${ledger.unsent} מסמכים שהמקור שלהם עוד לא הופק`, ledger.pendingAllocation > 0 && `${ledger.pendingAllocation} חשבוניות ללא מספר הקצאה`].filter(Boolean).join(" · ")}
          </p>
        )}
  
        {!ledger ? (
          !error && (
            <LedgerTable>
              <LedgerSkeletonRows />
            </LedgerTable>
          )
        ) : rows.length === 0 ? (
          <EmptyState
            icon={ReceiptText}
            title={ledger.rows.length === 0 ? "אין מסמכים בחודש הזה" : "אין מסמכים שתואמים לסינון"}
            body={ledger.rows.length === 0 ? !billingOpen() ? BILLING_CLOSED : "הזמנות, חשבוניות וקבלות מופקות מהמגירה של כל אירוע - ״הצעת מחיר, הזמנה ותשלומים״." : "נסו סוג אחר או חודש אחר."}
          />
        ) : (
          <LedgerTable>
            {rows.map((r) => (
              <Row key={r.id} row={r} />
            ))}
          </LedgerTable>
        )}
        {!ledger && !error && <span className="sr-only" role="status">טוען את החשבונות…</span>}
      </div>
      <NewDocumentDialog open={newDoc !== null} events={newDoc ?? []} onClose={() => setNewDoc(null)} onPick={action.open} />
      {action.node}
    </div>
  );
}

function Row({ row: r }: { row: LedgerRow }) {
  const dead = r.status === "cancelled" || r.status === "superseded";
  const sign = r.kind === "credit" ? "−" : "";
  return (
    <tr className={"border-b border-border-soft last:border-0 " + (dead ? "text-muted" : "text-ink")}>
      <td className="nums px-4 py-2.5">{formatEventDate(r.documentDate)}</td>
      <td className="px-4 py-2.5">
        <Link href={`/billing/${r.id}`} className={"font-medium hover:text-accent " + (dead ? "line-through" : "")}>
          {documentName(r)}
        </Link>
        {/* Another taxpayer's books (EVE-136): its "חשבונית מס 1" is not the studio's. */}
        {r.issuer?.entityId && <span className="block truncate text-xs text-muted">{r.issuer.name}</span>}
      </td>
      <td className="max-w-[16rem] truncate px-4 py-2.5">{r.clientName}</td>
      <td className="nums px-4 py-2.5 text-end">{r.kind === "order" || r.kind === "payment_request" ? "" : `${sign}${formatPrice(r.totals.net)}`}</td>
      <td className="nums px-4 py-2.5 text-end">{r.kind === "order" || r.kind === "payment_request" ? "" : `${sign}${formatPrice(r.totals.vat)}`}</td>
      <td className="nums px-4 py-2.5 text-end font-medium">
        {sign}
        {formatPrice(r.totals.gross)}
      </td>
      <td className="px-4 py-2.5">
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <StatusChip tone={dead ? "neutral" : r.status === "sent" ? "success" : r.originalAt ? "accent" : "warn"}>{dead ? STATUS_LABEL[r.status] : r.status === "sent" ? "נשלח" : r.originalAt ? "מקור הופק" : "טרם נמסר"}</StatusChip>
          {r.allocationStatus === "pending" && <StatusChip tone="warn">ללא הקצאה</StatusChip>}
        </span>
      </td>
    </tr>
  );
}

/** The month as a spreadsheet: one row per document, every figure a plain number, UTF-8 with a BOM
 *  so Excel reads the Hebrew. Cancelled documents are listed and marked — the books show them. */
function downloadCsv(ledger: Ledger) {
  // The issuer's two columns are LAST (EVE-136), so a sheet the accountant already maps by position
  // keeps its columns. Empty on a document issued before the issuer was frozen — the business's own.
  const head = ["תאריך", "סוג", "מספר", "לקוח", "לפני מע״מ", "מע״מ", "סה״כ", "מצב", "מספר הקצאה", "אמצעי תשלום", "אירוע", "מנפיק", "ע.מ / ח.פ מנפיק"];
  const cell = (v: string | number) => `"${defused(String(v)).replace(/"/g, '""')}"`;
  const lines = ledger.rows.map((r) => {
    const sign = r.kind === "credit" ? -1 : 1;
    return [
      r.documentDate,
      KIND_LABEL[r.kind],
      r.number,
      r.clientName,
      r.kind === "order" || r.kind === "payment_request" ? "" : sign * r.totals.net,
      r.kind === "order" || r.kind === "payment_request" ? "" : sign * r.totals.vat,
      sign * r.totals.gross,
      STATUS_LABEL[r.status],
      r.allocationNumber ?? "",
      r.payment ? r.payment.means : "",
      r.eventId,
      r.issuer?.name ?? "",
      r.issuer?.number ?? "",
    ]
      .map(cell)
      .join(",");
  });
  const csv = ["﻿" + [head.map(cell).join(","), ...lines].join("\r\n")];
  void saveFile(new File(csv, `eve-billing-${ledger.month}.csv`, { type: "text/csv;charset=utf-8" }));
}

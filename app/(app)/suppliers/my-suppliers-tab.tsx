"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { Boxes, Check, Clock, PackageCheck, Pencil, Phone, Plus, ReceiptText, Store, Truck, User } from "lucide-react";
import type { Expense, SupplierSummary } from "@/lib/suppliers/types";
import type { EventSummary } from "@/lib/events/types";
import type { Product } from "@/lib/catalog/types";
import { ORDER_STATUS_LABEL, type Order } from "@/lib/orders/types";
import { formatPrice } from "@/lib/catalog/format";
import { Button } from "@/components/button";
import { CloseButton } from "@/components/close-button";
import { ControlBar, FilterChip } from "@/components/control-bar";
import { EmptyState, NoResults } from "@/components/empty-state";
import { IconButton } from "@/components/icon-button";
import { Menu } from "@/components/menu";
import { SearchInput } from "@/components/search-input";
import { Select } from "@/components/select";
import { SkeletonText } from "@/components/skeleton";
import { Pill, shortDay, shortRange } from "./suppliers-bits";

// הספקים שלי — the board's 2b: the suppliers as a list to scan (not a card grid) and a panel for the
// one chosen — how to reach them, what is open with them, and what was paid them. The old הוצאות tab
// is that panel's ledger: an expense is always somebody's, so it lives with them. A supplier found on
// the marketplace carries a link back to their shop.

type Filter = "all" | "owed" | "archived";
type Sort = "owed" | "name" | "paid" | "open";
const SORT_LABEL: Record<Sort, string> = { owed: "מיון: לתשלום", paid: "מיון: שולם השנה", open: "מיון: הזמנות פתוחות", name: "מיון: שם" };

/** An order still in play — sent, or answered and not yet delivered. */
const isOpen = (o: Order) => o.status === "sent" || o.status === "confirmed" || o.status === "partial";

const money = (n: number, tone = "text-ink") => (n > 0 ? <span className={`nums ${tone}`}>{formatPrice(n)}</span> : <span className="text-muted">—</span>);

export function MySuppliersTab({
  rail,
  ready,
  suppliers,
  expenses,
  orders,
  events,
  products,
  onEditSupplier,
  onNewSupplier,
  onAddExpense,
  onEditExpense,
}: {
  rail: ReactNode;
  ready: boolean;
  suppliers: SupplierSummary[];
  expenses: Expense[];
  orders: Order[] | null;
  events: EventSummary[];
  products: Product[];
  onEditSupplier: (s: SupplierSummary) => void;
  onNewSupplier: () => void;
  onAddExpense: (supplierId?: string) => void;
  onEditExpense: (e: Expense) => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("owed");
  const [search, setSearch] = useState("");
  // undefined = the first row is shown; null = the panel was closed.
  const [chosen, setChosen] = useState<string | null | undefined>(undefined);

  const year = String(new Date().getFullYear());
  const paidThisYear = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of expenses) if (e.paid && e.spentAt.startsWith(year)) m.set(e.supplierId, (m.get(e.supplierId) ?? 0) + e.amount);
    return m;
  }, [expenses, year]);
  const openOrders = useMemo(() => {
    const m = new Map<string, Order[]>();
    for (const o of orders ?? []) if (isOpen(o)) m.set(o.supplierId, [...(m.get(o.supplierId) ?? []), o]);
    return m;
  }, [orders]);

  const live = suppliers.filter((s) => !s.archived);
  const archived = suppliers.length - live.length;
  const owed = live.filter((s) => s.outstanding > 0);
  const totalOwed = live.reduce((t, s) => t + s.outstanding, 0);
  const totalPaid = live.reduce((t, s) => t + (paidThisYear.get(s.id) ?? 0), 0);

  const q = search.trim().toLowerCase();
  const rows = (filter === "archived" ? suppliers.filter((s) => s.archived) : filter === "owed" ? owed : live)
    .filter((s) => !q || `${s.name} ${s.supplies ?? ""} ${s.contactName ?? ""}`.toLowerCase().includes(q))
    .sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name, "he")
        : sort === "paid"
          ? (paidThisYear.get(b.id) ?? 0) - (paidThisYear.get(a.id) ?? 0)
          : sort === "open"
            ? (openOrders.get(b.id)?.length ?? 0) - (openOrders.get(a.id)?.length ?? 0)
            : b.outstanding - a.outstanding || a.name.localeCompare(b.name, "he"),
    );
  const selected = chosen === null ? undefined : (rows.find((s) => s.id === chosen) ?? (chosen === undefined ? rows[0] : undefined));

  const bar = (
    <ControlBar
      start={
        <>
          {rail}
          <SearchInput value={search} onChange={setSearch} placeholder="חיפוש ספק או תחום…" aria-label="חיפוש ספק או תחום" className="min-w-48 max-w-80 flex-[1_1_224px]" />
        </>
      }
      end={
        <>
          <Menu label="עוד פעולות" items={[{ label: "ספק חדש", icon: Plus, onSelect: onNewSupplier }]} />
          <Button size="sm" icon={<ReceiptText className="h-3.5 w-3.5" strokeWidth={2.5} />} disabled={!ready || live.length === 0} onClick={() => onAddExpense(selected?.id)}>
            רישום הוצאה
          </Button>
        </>
      }
      chips={
        <>
          <FilterChip active={filter === "all"} onClick={() => setFilter("all")}>
            הכול
          </FilterChip>
          <FilterChip active={filter === "owed"} count={ready ? owed.length : undefined} onClick={() => setFilter("owed")}>
            יש יתרה לתשלום
          </FilterChip>
          {archived > 0 && (
            <FilterChip active={filter === "archived"} count={archived} onClick={() => setFilter("archived")}>
              ארכיון
            </FilterChip>
          )}
        </>
      }
      info={
        <>
          <span className="nums flex gap-1.5 whitespace-nowrap text-sm text-ink-soft">
            <span>לתשלום</span>
            <b className="text-alert-ink">{ready ? formatPrice(totalOwed) : <SkeletonText width="3.5rem" />}</b>
            <span className="text-faint" aria-hidden>
              ·
            </span>
            <span>שולם השנה</span>
            <b className="text-ink">{ready ? formatPrice(totalPaid) : <SkeletonText width="3.5rem" />}</b>
          </span>
          <Select value={sort} onChange={(v) => setSort(v as Sort)} aria-label="מיון" options={(Object.keys(SORT_LABEL) as Sort[]).map((s) => ({ value: s, label: SORT_LABEL[s] }))} className="w-44 shrink-0" />
        </>
      }
    />
  );

  if (!ready) {
    return (
      <>
        {bar}
        <SuppliersTableSkeleton />
      </>
    );
  }
  if (live.length === 0 && archived === 0) {
    return (
      <>
        {bar}
        <EmptyState
          icon={Truck}
          title="עדיין אין ספקים"
          body="ספק הוא מי שאתם קונים או שוכרים ממנו — פרחים, בדים, כיסאות. אחרי שתוסיפו אותו אפשר לשייך אליו מוצרים בקטלוג, לרשום מה ששולם לו, ולראות בלשונית להזמין מה בדיוק צריך להזמין ממנו. ספק מהשוק נוסף כאן מעצמו כשמוסיפים מוצר שלו."
          action={
            <Button onClick={onNewSupplier}>
              <Plus className="h-4 w-4" strokeWidth={2.5} />
              הוספת ספק ראשון
            </Button>
          }
        />
      </>
    );
  }

  return (
    <>
      {bar}
      {rows.length === 0 ? (
        <NoResults
          title="לא נמצאו ספקים"
          body="נסו חיפוש אחר או סינון אחר."
          onClear={() => {
            setSearch("");
            setFilter("all");
          }}
        />
      ) : (
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
          <div className="min-w-0 flex-1 overflow-hidden rounded-md border border-border bg-surface">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted">
                  <th className="px-4 py-2.5 text-start font-medium">ספק</th>
                  <th className="hidden px-4 py-2.5 text-start font-medium md:table-cell">איש קשר</th>
                  <th className="hidden px-4 py-2.5 text-start font-medium md:table-cell">הזמנות פתוחות</th>
                  <th className="px-4 py-2.5 text-end font-medium">לתשלום</th>
                  <th className="hidden px-4 py-2.5 text-end font-medium sm:table-cell">שולם השנה</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => {
                  const on = selected?.id === s.id;
                  const open = openOrders.get(s.id)?.length ?? 0;
                  return (
                    <tr key={s.id} onClick={() => setChosen(s.id)} className={"cursor-pointer border-b border-border-soft transition-colors last:border-0 " + (on ? "bg-accent-tint" : "hover:bg-inset")}>
                      <td className="px-4 py-[9px]">
                        <button type="button" onClick={() => setChosen(s.id)} aria-pressed={on} className={"flex items-center gap-1.5 text-start font-bold " + (on ? "text-accent-hover" : "text-ink")}>
                          {s.name}
                          {s.linkedOrgId && (
                            <span className="inline-flex items-center gap-[3px] rounded-pill bg-accent-tint px-[7px] py-px text-[11px] font-bold text-accent-hover">
                              <Store className="h-[11px] w-[11px]" strokeWidth={2} />
                              מהשוק
                            </span>
                          )}
                          {s.archived && <span className="text-[11px] font-semibold text-muted">· בארכיון</span>}
                        </button>
                        {s.supplies && <div className="text-xs text-muted">{s.supplies}</div>}
                      </td>
                      <td className="hidden px-4 py-[9px] text-ink-soft md:table-cell">{s.contactName ?? <span className="text-muted">—</span>}</td>
                      <td className="nums hidden px-4 py-[9px] text-ink-soft md:table-cell">{orders === null ? <SkeletonText width="1ch" /> : open || <span className="text-muted">—</span>}</td>
                      <td className="px-4 py-[9px] text-end font-bold">{money(s.outstanding, "text-alert-ink")}</td>
                      <td className="hidden px-4 py-[9px] text-end text-ink-soft sm:table-cell">{money(paidThisYear.get(s.id) ?? 0, "text-ink-soft")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {selected && (
            <SupplierPanel
              supplier={selected}
              paid={paidThisYear.get(selected.id) ?? 0}
              open={orders === null ? null : (openOrders.get(selected.id) ?? [])}
              expenses={expenses.filter((e) => e.supplierId === selected.id)}
              events={events}
              products={products}
              onEdit={() => onEditSupplier(selected)}
              onClose={() => setChosen(null)}
              onAddExpense={() => onAddExpense(selected.id)}
              onEditExpense={onEditExpense}
            />
          )}
        </div>
      )}
    </>
  );
}

const ORDER_PILL = {
  sent: { tone: "warn", icon: Clock },
  confirmed: { tone: "success", icon: Check },
  partial: { tone: "warn", icon: Check },
} as const;

/** One supplier: how to reach them, the two figures, what is open with them and what was paid. */
function SupplierPanel({
  supplier: s,
  paid,
  open,
  expenses,
  events,
  products,
  onEdit,
  onClose,
  onAddExpense,
  onEditExpense,
}: {
  supplier: SupplierSummary;
  paid: number;
  open: Order[] | null;
  expenses: Expense[];
  events: EventSummary[];
  products: Product[];
  onEdit: () => void;
  onClose: () => void;
  onAddExpense: () => void;
  onEditExpense: (e: Expense) => void;
}) {
  const eventName = useMemo(() => new Map(events.map((e) => [e.id, e.clientName])), [events]);
  // A product with no variants places (and is billed) under its own id — both keys resolve.
  const itemName = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of products) {
      m.set(p.id, p.name);
      for (const v of p.variants) m.set(v.id, `${p.name} · ${v.name}`);
    }
    return m;
  }, [products]);

  return (
    <aside className="flex w-full shrink-0 flex-col overflow-hidden rounded-md border border-border bg-surface lg:sticky lg:top-0 lg:w-[400px]" aria-label={`ספק: ${s.name}`}>
      <div className="border-b border-border px-5 py-4">
        <div className="flex items-center gap-2">
          <h2 className="min-w-0 flex-1 truncate text-h2 font-bold text-ink">{s.name}</h2>
          <IconButton label={`עריכת ${s.name}`} onClick={onEdit}>
            <Pencil className="h-4 w-4" strokeWidth={2} />
          </IconButton>
          <CloseButton label="סגירת הספק" onClick={onClose} />
        </div>
        {(s.supplies || s.note) && <p className="text-sm text-ink-soft">{[s.supplies, s.note].filter(Boolean).join(" · ")}</p>}
        <div className="mt-2 flex flex-wrap gap-x-3.5 gap-y-1 text-[13px] text-muted">
          {s.contactName && (
            <span className="inline-flex items-center gap-1">
              <User className="h-3.5 w-3.5" strokeWidth={2} />
              {s.contactName}
            </span>
          )}
          {s.phone && (
            <a href={`tel:${s.phone}`} dir="ltr" className="nums inline-flex items-center gap-1 text-muted hover:text-accent">
              <Phone className="h-3.5 w-3.5" strokeWidth={2} />
              {s.phone}
            </a>
          )}
          <span className="inline-flex items-center gap-1">
            <Boxes className="h-3.5 w-3.5" strokeWidth={2} />
            <span className="nums">{s.productCount}</span> מוצרים בקטלוג שלי
          </span>
          {s.linkedOrgId && (
            <Link href={`/marketplace/${s.linkedOrgId}`} className="inline-flex items-center gap-1 font-semibold text-accent hover:text-accent-hover">
              <Store className="h-3.5 w-3.5" strokeWidth={2} />
              לחנות בשוק
            </Link>
          )}
        </div>
        <div className="mt-3 grid grid-cols-2 rounded-sm border border-inset-border bg-inset">
          <div className="border-e border-inset-border px-3 py-2">
            <div className="text-xs text-muted">לתשלום</div>
            <div className={"nums text-[17px] font-bold " + (s.outstanding > 0 ? "text-alert-ink" : "text-ink")}>{formatPrice(s.outstanding)}</div>
          </div>
          <div className="px-3 py-2">
            <div className="text-xs text-muted">שולם השנה</div>
            <div className="nums text-[17px] font-bold text-ink">{formatPrice(paid)}</div>
          </div>
        </div>
      </div>

      <section className="border-b border-border-soft px-5 py-3">
        <div className="mb-1.5 flex items-baseline gap-1.5">
          <h3 className="text-sm font-bold text-ink">הזמנות פתוחות</h3>
          {open && <span className="nums text-xs text-muted">{open.length}</span>}
        </div>
        {open === null ? (
          <SkeletonText width="60%" />
        ) : open.length === 0 ? (
          <p className="text-[13px] text-muted">אין הזמנות פתוחות.</p>
        ) : (
          <ul className="text-[13px]">
            {open.map((o) => {
              const pill = ORDER_PILL[o.status as keyof typeof ORDER_PILL] ?? { tone: "success", icon: PackageCheck };
              return (
                <li key={o.id} className="flex items-center gap-2 py-1">
                  <span className="nums w-20 shrink-0 text-muted">{o.windowTo !== o.windowFrom ? shortRange(o.windowFrom, o.windowTo) : shortDay(o.windowFrom)}</span>
                  <span className="min-w-0 flex-1 truncate text-ink">{o.lines.length} שורות</span>
                  <span className="nums text-ink-soft">{formatPrice(o.cost)}</span>
                  <Pill tone={pill.tone} icon={pill.icon}>
                    {ORDER_STATUS_LABEL[o.status]}
                  </Pill>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="px-5 py-3">
        <div className="mb-1.5 flex items-baseline">
          <h3 className="text-sm font-bold text-ink">הוצאות</h3>
          <button type="button" onClick={onAddExpense} className="ms-auto whitespace-nowrap text-[13px] font-semibold text-accent transition-colors hover:text-accent-hover">
            + הוצאה לספק
          </button>
        </div>
        {expenses.length === 0 ? (
          <p className="text-[13px] text-muted">עוד לא נרשמו הוצאות לספק הזה.</p>
        ) : (
          <table className="w-full text-[13px]">
            <tbody>
              {expenses.map((e) => {
                const what = e.description || (e.variantId && itemName.get(e.variantId)) || "—";
                return (
                  <tr key={e.id} onClick={() => onEditExpense(e)} className="cursor-pointer border-b border-border-soft last:border-0 hover:bg-inset">
                    <td className="nums w-12 py-1.5 align-top text-muted">{shortDay(e.spentAt)}</td>
                    <td className="px-2 py-1.5">
                      <button type="button" onClick={() => onEditExpense(e)} className="text-start text-ink hover:text-accent-hover" aria-label={`עריכת הוצאה: ${what}`}>
                        {what}
                      </button>
                      <div className="text-xs text-muted">{e.eventId ? (eventName.get(e.eventId) ?? "—") : "כללי"}</div>
                    </td>
                    <td className="nums px-2 py-1.5 text-end font-semibold text-ink">{formatPrice(e.amount)}</td>
                    <td className="w-[72px] py-1.5 text-end">
                      <Pill tone={e.paid ? "success" : "warn"}>{e.paid ? "שולם" : "לתשלום"}</Pill>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </aside>
  );
}

/** The table before the suppliers have arrived. */
function SuppliersTableSkeleton() {
  return (
    <div className="overflow-hidden rounded-md border border-border bg-surface" aria-busy="true">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-xs text-muted">
            <th className="px-4 py-2.5 text-start font-medium">ספק</th>
            <th className="hidden px-4 py-2.5 text-start font-medium md:table-cell">איש קשר</th>
            <th className="hidden px-4 py-2.5 text-start font-medium md:table-cell">הזמנות פתוחות</th>
            <th className="px-4 py-2.5 text-end font-medium">לתשלום</th>
            <th className="hidden px-4 py-2.5 text-end font-medium sm:table-cell">שולם השנה</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: 6 }, (_, i) => (
            <tr key={i} className="border-b border-border-soft last:border-0" aria-hidden data-row-skeleton>
              <td className="px-4 py-[9px]">
                <div className="font-bold">
                  <SkeletonText width="7rem" />
                </div>
                <div className="text-xs">
                  <SkeletonText width="5rem" />
                </div>
              </td>
              <td className="hidden px-4 py-[9px] md:table-cell">
                <SkeletonText width="5rem" />
              </td>
              <td className="hidden px-4 py-[9px] md:table-cell">
                <SkeletonText width="1ch" />
              </td>
              <td className="px-4 py-[9px]">
                <SkeletonText width="3.5rem" />
              </td>
              <td className="hidden px-4 py-[9px] sm:table-cell">
                <SkeletonText width="3.5rem" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

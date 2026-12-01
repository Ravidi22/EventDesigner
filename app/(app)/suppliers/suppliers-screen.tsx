"use client";

import { useMemo, useState } from "react";
import { Plus, Truck } from "lucide-react";
import type { Expense, Supplier } from "@/lib/suppliers/types";
import { useSuppliers } from "@/lib/suppliers/use-suppliers";
import { useCatalog } from "@/lib/catalog/use-catalog";
import { useEvents } from "@/lib/events/use-events";
import { useHeaderSearch } from "@/components/header-search-context";
import { Button } from "@/components/button";
import { EmptyState, NoResults } from "@/components/empty-state";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { SupplierCard } from "./supplier-card";
import { SupplierDrawer, blankSupplier } from "./supplier-drawer";
import { ExpensesSkeleton, ExpensesTab } from "./expenses-tab";
import { ExpenseDrawer, blankExpense } from "./expense-drawer";
import { ProcurementTab } from "./procurement-tab";
import { OrdersTab } from "./orders-tab";
import { SUPPLIER_GRID, SUPPLIERS_TABS, SupplierGridSkeleton, SuppliersTabs, type SuppliersTab } from "./suppliers-pending";

type Tab = SuppliersTab;
const TABS = SUPPLIERS_TABS;

const DEFAULT_TAB: Tab = "procurement";

const isTab = (v: string | undefined): v is Tab => TABS.some((t) => t.id === v);

export function SuppliersScreen({
  initialTab,
  initialEventId = "",
}: {
  /** From `?tab=` — an unknown value falls back to the default rather than showing nothing. */
  initialTab?: string;
  /** From `?event=` — pre-filters the ledger when arriving from one event's margin card. */
  initialEventId?: string;
}) {
  const { suppliers, expenses, ready, error, saveSupplier, removeSupplier, saveExpense, removeExpense } =
    useSuppliers();
  // The catalog and the events are read-only here — the expense form needs their names, and the
  // ledger needs them to render what a row was for.
  const { products } = useCatalog();
  const { events } = useEvents();

  // Arriving with `?event=` is arriving for the ledger.
  const [tab, setTab] = useState<Tab>(isTab(initialTab) ? initialTab : initialEventId ? "expenses" : DEFAULT_TAB);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const { value: search, setValue: setSearch } = useHeaderSearch();

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return suppliers.filter((s) => {
      if (s.archived && !showArchived) return false;
      if (!q) return true;
      return `${s.name} ${s.supplies ?? ""} ${s.contactName ?? ""}`.toLowerCase().includes(q);
    });
  }, [suppliers, search, showArchived]);

  const live = suppliers.filter((s) => !s.archived);
  const archivedCount = suppliers.length - live.length;

  const deleteSupplier = async (id: string) => {
    const { archived } = await removeSupplier(id);
    setNotice(
      archived
        ? "לספק הזה יש הוצאות או מוצרים משויכים, ולכן הוא הועבר לארכיון — ההיסטוריה נשמרה."
        : null,
    );
  };

  // "No suppliers" and "not loaded yet" look identical in the data and mean opposite things — so
  // until `ready` the tabs that need the list draw their skeletons (./suppliers-pending.tsx), never
  // the first-run screen; רכש and הזמנות read for themselves and show their own. The pills are drawn
  // at once, and "הצג ארכיון" / "ספק חדש" wait for the list (they read it — spec §3.3).
  return (
    <div className={PAGE_GUTTER}>
      {error && (
        <p className="mb-4 rounded-md border border-alert bg-alert-tint px-4 py-2.5 text-sm text-ink" role="alert">
          {error}
        </p>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SuppliersTabs tab={tab} onTab={setTab} />

        {tab === "suppliers" && archivedCount > 0 && (
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className="text-sm font-medium text-accent transition-colors hover:text-accent-hover"
          >
            {showArchived ? "הסתר ארכיון" : `הצג ארכיון (${archivedCount})`}
          </button>
        )}

        {tab === "suppliers" && live.length > 0 && (
          <Button size="sm" className="ms-auto" onClick={() => setEditingSupplier(blankSupplier())}>
            <Plus className="h-4 w-4" strokeWidth={2.5} />
            ספק חדש
          </Button>
        )}
      </div>

      {notice && (
        <p className="mb-4 rounded-md border border-border bg-surface px-4 py-2.5 text-sm text-ink-soft" role="status">
          {notice}
        </p>
      )}

      {tab === "suppliers" &&
        (!ready ? (
          <SupplierGridSkeleton />
        ) : live.length === 0 ? (
          <EmptyState
            icon={Truck}
            title="עדיין אין ספקים"
            body="ספק הוא מי שאתה קונה או שוכר ממנו — פרחים, בדים, כיסאות. אחרי שתוסיף אותו תוכל לשייך אליו מוצרים בקטלוג, לרשום מה שילמת, ולראות במסך הרכש מה בדיוק צריך להזמין ממנו לשבועות הקרובים."
            action={
              <Button onClick={() => setEditingSupplier(blankSupplier())}>
                <Plus className="h-4 w-4" strokeWidth={2.5} />
                הוסף ספק ראשון
              </Button>
            }
          />
        ) : visible.length === 0 ? (
          <NoResults
            title="לא נמצאו ספקים"
            body="נסה חיפוש אחר."
            onClear={search ? () => setSearch("") : undefined}
          />
        ) : (
          <div className="grid gap-4" style={SUPPLIER_GRID}>
            {visible.map((s) => (
              <SupplierCard key={s.id} supplier={s} onEdit={setEditingSupplier} />
            ))}
          </div>
        ))}

      {tab === "expenses" &&
        (!ready ? (
          <ExpensesSkeleton />
        ) : suppliers.length === 0 ? (
          <EmptyState
            icon={Truck}
            title="קודם ספק, אחר כך הוצאה"
            body="כל הוצאה נרשמת על שם ספק, כדי שיהיה אפשר לדעת מול מי אתה עומד. הוסף ספק אחד ואפשר להתחיל לרשום."
            action={
              <Button
                onClick={() => {
                  setTab("suppliers");
                  setEditingSupplier(blankSupplier());
                }}
              >
                <Plus className="h-4 w-4" strokeWidth={2.5} />
                הוסף ספק
              </Button>
            }
          />
        ) : (
          <ExpensesTab
            expenses={expenses}
            suppliers={suppliers}
            events={events}
            products={products}
            initialEventId={initialEventId}
            onAdd={() =>
              setEditingExpense({
                ...blankExpense(suppliers.find((s) => !s.archived)?.id ?? ""),
                // Arriving from an event's margin card, the expense being added is that event's.
                eventId: initialEventId || undefined,
              })
            }
            onEdit={setEditingExpense}
          />
        ))}

      {tab === "procurement" && <ProcurementTab />}

      {tab === "orders" && (
        <OrdersTab
          onExpense={(o) =>
            // The order's supplier, its estimated total and a one-line description; the amount is
            // what the invoice says, so it is the field left to correct.
            setEditingExpense({
              ...blankExpense(o.supplierId),
              amount: o.cost,
              description: `הזמנה ל${o.supplierName} — ${o.lines.length} שורות (${o.windowFrom} – ${o.windowTo})`,
            })
          }
        />
      )}

      <SupplierDrawer
        supplier={editingSupplier}
        onSave={(s) => void saveSupplier(s)}
        onDelete={deleteSupplier}
        onClose={() => setEditingSupplier(null)}
      />

      <ExpenseDrawer
        expense={editingExpense}
        suppliers={suppliers}
        events={events}
        products={products}
        onSave={(e) => void saveExpense(e)}
        onDelete={(id) => void removeExpense(id)}
        onClose={() => setEditingExpense(null)}
      />
    </div>
  );
}

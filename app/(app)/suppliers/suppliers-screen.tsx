"use client";

import { useCallback, useEffect, useState } from "react";
import type { Expense, Supplier } from "@/lib/suppliers/types";
import { useSuppliers } from "@/lib/suppliers/use-suppliers";
import { fetchOrders } from "@/lib/orders/actions";
import type { Order } from "@/lib/orders/types";
import { useCatalog } from "@/lib/catalog/use-catalog";
import { useEvents } from "@/lib/events/use-events";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { SupplierDrawer, blankSupplier } from "./supplier-drawer";
import { ExpenseDrawer, blankExpense } from "./expense-drawer";
import { ToOrderTab } from "./to-order-tab";
import { MySuppliersTab } from "./my-suppliers-tab";
import { SuppliersRail, tabOf } from "./suppliers-rail";

// ספקים ורכש — two tabs and the marketplace (2026-12-03, the user's claude.ai/design board
// "Suppliers"; see ./suppliers-pending.tsx for why three and not four). The orders are read HERE:
// both tabs show them — להזמין as the answers to what was sent, הספקים שלי as each supplier's open
// orders.
export function SuppliersScreen({ initialTab }: { initialTab?: string }) {
  const { suppliers, expenses, ready, error, saveSupplier, removeSupplier, saveExpense, removeExpense, reload } = useSuppliers();
  // Read-only here: the expense form names catalog items and events, and the ledger renders them.
  const { products } = useCatalog();
  const { events } = useEvents();

  const [tab, setTab] = useState(() => tabOf(initialTab));
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [orderCount, setOrderCount] = useState<number | undefined>(undefined);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reloadOrders = useCallback(async () => {
    try {
      setOrders(await fetchOrders());
      setOrdersError(null);
    } catch {
      setOrdersError("לא ניתן לטעון את ההזמנות");
    }
  }, []);
  useEffect(() => {
    let live = true;
    fetchOrders()
      .then((list) => live && setOrders(list))
      .catch(() => live && setOrdersError("לא ניתן לטעון את ההזמנות"));
    return () => {
      live = false;
    };
  }, []);

  const switchTab = (t: "order" | "suppliers") => {
    setTab(t);
    // The tab is in the address, so a reload or a shared link lands on it — written without a
    // navigation (the page reads `?tab=` once, on the server).
    window.history.replaceState(null, "", t === "order" ? "/suppliers" : "/suppliers?tab=suppliers");
  };

  const deleteSupplier = async (id: string) => {
    const { archived } = await removeSupplier(id);
    setNotice(archived ? "לספק הזה יש הוצאות או מוצרים משויכים, ולכן הוא הועבר לארכיון — ההיסטוריה נשמרה." : null);
  };

  const firstLive = suppliers.find((s) => !s.archived)?.id ?? "";
  const rail = <SuppliersRail tab={tab} onTab={switchTab} orderCount={orderCount} />;

  return (
    <div className={PAGE_GUTTER}>
      {(error || ordersError) && (
        <p className="mb-4 rounded-md border border-alert bg-alert-tint px-4 py-2.5 text-sm text-ink" role="alert">
          {error ?? ordersError}
        </p>
      )}
      {notice && (
        <p className="mb-4 rounded-md border border-border bg-surface px-4 py-2.5 text-sm text-ink-soft" role="status">
          {notice}
        </p>
      )}

      {tab === "order" ? (
        <ToOrderTab
          rail={rail}
          orders={orders}
          onOrders={setOrders}
          reloadOrders={reloadOrders}
          suppliers={suppliers}
          onCount={setOrderCount}
          onNewSupplier={() => setEditingSupplier(blankSupplier())}
          onSuppliersChanged={() => void reload()}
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
      ) : (
        <MySuppliersTab
          rail={rail}
          ready={ready}
          suppliers={suppliers}
          expenses={expenses}
          orders={orders}
          events={events}
          products={products}
          onEditSupplier={setEditingSupplier}
          onNewSupplier={() => setEditingSupplier(blankSupplier())}
          onAddExpense={(supplierId) => setEditingExpense(blankExpense(supplierId ?? firstLive))}
          onEditExpense={setEditingExpense}
        />
      )}

      <SupplierDrawer supplier={editingSupplier} onSave={(s) => void saveSupplier(s)} onDelete={deleteSupplier} onClose={() => setEditingSupplier(null)} />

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

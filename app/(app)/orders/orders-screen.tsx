"use client";

import { useState, type ReactNode } from "react";
import { Inbox, Phone } from "lucide-react";
import { answerOrder } from "@/lib/orders/actions";
import { ORDER_STATUS_LABEL, type IncomingOrder, type OrderStatus } from "@/lib/orders/types";
import { formatPrice } from "@/lib/catalog/format";
import { Button } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { TextField } from "@/components/text-field";
import { StatusChip } from "../suppliers/order-status-chip";
import { localDay, shortDay, shortRange } from "../suppliers/suppliers-bits";
import { useResolved } from "@/components/use-resolved";
import { useRoleCan } from "@/components/studio-role-context";
import { usePref } from "@/components/use-pref";
import { useMounted } from "@/lib/use-mounted";
import { ORDER_ROW_FRAME, OrdersSkeletonRegion } from "./orders-pending";

/** The day an order arrived, with its year: an inbox keeps last year's orders too. */
const sentDay = (instant: string) => `${shortDay(localDay(instant))}.${localDay(instant).slice(0, 4)}`;
/** The days it is for: "7.12", or "3.12–2.1". */
const windowDays = (from: string, to: string) => (from === to ? shortDay(from) : shortRange(from, to));

const ANSWERS: { status: OrderStatus; label: string; variant: "primary" | "outline" | "danger" }[] = [
  { status: "confirmed", label: "אישור", variant: "primary" },
  { status: "partial", label: "אישור חלקי", variant: "outline" },
  { status: "delivered", label: "סופק", variant: "outline" },
  { status: "declined", label: "דחייה", variant: "danger" },
];

// The page hands over the inbox as the read it started and did not wait for (spec 2026-11-29 §3.6):
// until it lands the screen is order skeletons (./orders-pending.tsx).
/** `notice`: a supplier's first steps (components/first-steps.tsx), above the orders whatever their state. */
export function OrdersScreen({ data, notice }: { data: IncomingOrder[] | Promise<IncomingOrder[]>; notice?: ReactNode }) {
  const { value, error, retry } = useResolved(data);
  if (!value) {
    return (
      <div className={PAGE_GUTTER} aria-busy={!error}>
        {notice}
        {error ? (
          <p role="alert" className="mb-4 flex items-center gap-3 rounded-md border border-alert bg-alert-tint px-4 py-2.5 text-sm text-ink">
            לא ניתן לטעון את ההזמנות
            <Button variant="outline" size="sm" className="ms-auto" onClick={retry}>
              נסו שוב
            </Button>
          </p>
        ) : (
          <OrdersSkeletonRegion />
        )}
      </div>
    );
  }
  return <OrdersBody initial={value} notice={notice} />;
}

function OrdersBody({ initial, notice }: { initial: IncomingOrder[]; notice?: ReactNode }) {
  const [orders, setOrders] = useState(initial);
  // A supplier's crew reads the orders without the prices: the lines come with no unit cost
  // (fetchIncomingOrders, EVE-182), and no total is drawn.
  const money = useRoleCan("money");
  const [reply, setReply] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Whether the first steps' card is ON SCREEN: `notice` is only what the server sent, and the card hides
  // itself on a device that put it away (FirstStepsCard reads the same preference, after mount).
  const mounted = useMounted();
  const [firstSteps] = usePref("first-steps", "shown", ["shown", "hidden"]);
  const cardStands = !!notice && mounted && firstSteps !== "hidden";

  const answer = async (id: string, status: OrderStatus) => {
    setBusy(id);
    setError(null);
    try {
      setOrders(await answerOrder(id, status, reply[id]));
    } catch {
      setError("לא ניתן לעדכן את ההזמנה כרגע");
    } finally {
      setBusy(null);
    }
  };

  if (orders.length === 0) {
    // While the first steps stand above, a centred icon-and-paragraph under them is a second card
    // saying "nothing yet": one quiet line instead (EVE-209). After them, the full empty state.
    // Before mount the card has not decided either: neither stands yet, so nothing flashes.
    if (notice && !mounted) return <div className={PAGE_GUTTER}>{notice}</div>;
    if (cardStands)
      return (
        <div className={PAGE_GUTTER}>
          {notice}
          <p className="text-sm text-ink-soft">עדיין אין הזמנות. הזמנה מסטודיו מגיעה לכאן.</p>
        </div>
      );
    return (
      <div className={PAGE_GUTTER}>
        {notice}
        <EmptyState
          icon={Inbox}
          guide="call"
          title="עדיין אין הזמנות"
          body="כשמעצב מוסיף פריט שלכם לקטלוג שלו ומזמין אותו ממסך הרכש, ההזמנה מגיעה לכאן. ודאו שהפריטים שלכם מפורסמים בקטלוג."
        />
      </div>
    );
  }

  return (
    <div className={PAGE_GUTTER}>
      {notice}
      {error && (
        <p className="mb-4 rounded-md border border-alert bg-alert-tint px-4 py-2.5 text-sm text-ink" role="alert">
          {error}
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {orders.map((o) => {
          const total = o.lines.reduce((s, l) => s + (l.unitCost === undefined ? 0 : l.quantity * l.unitCost), 0);
          const open = o.status === "sent";
          return (
            <li key={o.id} className={`${ORDER_ROW_FRAME} ${busy === o.id ? "opacity-60" : ""}`}>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="w-[96px] shrink-0">
                  <div className="nums text-sm font-bold text-ink">{sentDay(o.sentAt)}</div>
                  <div className="nums text-[11px] text-muted">{windowDays(o.windowFrom, o.windowTo)}</div>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-ink">{o.studioName}</div>
                  {o.studioPhone && (
                    <div className="nums inline-flex items-center gap-1 text-[13px] text-muted" dir="ltr">
                      <Phone className="h-3 w-3" strokeWidth={2} />
                      {o.studioPhone}
                    </div>
                  )}
                </div>
                {money && <span className="nums text-sm font-semibold text-ink-soft">{formatPrice(total)}</span>}
                <StatusChip status={o.status} />
              </div>

              <table className="mt-3 w-full text-sm">
                <tbody>
                  {o.lines.map((l) => (
                    <tr key={l.id} className="border-b border-border-soft last:border-0">
                      <td className="py-1.5 text-ink">{l.description}</td>
                      <td className="nums w-32 py-1.5 text-start font-semibold text-ink">
                        {l.quantity} {l.unitLabel}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {o.note && <p className="mt-2 text-xs text-muted">הערת הסטודיו: {o.note}</p>}

              {open ? (
                <div className="mt-3 flex flex-wrap items-end gap-2">
                  <TextField
                    label="תשובה (לא חובה)"
                    value={reply[o.id] ?? ""}
                    onChange={(v) => setReply((r) => ({ ...r, [o.id]: v }))}
                    placeholder="מועד אספקה, מה חסר…"
                    wrapperClassName="min-w-[240px] flex-1"
                  />
                  {ANSWERS.map((a) => (
                    <Button key={a.status} size="sm" variant={a.variant} disabled={busy === o.id} onClick={() => void answer(o.id, a.status)}>
                      {a.label}
                    </Button>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-[13px] text-ink-soft">
                  {ORDER_STATUS_LABEL[o.status]}
                  {o.reply && ` - ${o.reply}`}
                  {o.status !== "delivered" && o.status !== "declined" && (
                    <Button size="sm" variant="outline" className="ms-3" disabled={busy === o.id} onClick={() => void answer(o.id, "delivered")}>
                      סימון כסופק
                    </Button>
                  )}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

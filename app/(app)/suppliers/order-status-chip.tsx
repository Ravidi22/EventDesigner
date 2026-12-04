import { ORDER_STATUS_LABEL, type OrderStatus } from "@/lib/orders/types";

// An order's answer as a bordered chip — the supplier's inbox (/orders) draws it on every order.

const TONE: Record<OrderStatus, string> = {
  sent: "border-border text-ink-soft",
  confirmed: "border-success bg-success-tint text-success-ink",
  partial: "border-border bg-inset text-ink",
  delivered: "border-success bg-success-tint text-success-ink",
  declined: "border-alert bg-alert-tint text-alert-ink",
};

export function StatusChip({ status }: { status: OrderStatus }) {
  return <span className={`inline-flex rounded-pill border px-2 py-0.5 text-xs font-semibold ${TONE[status]}`}>{ORDER_STATUS_LABEL[status]}</span>;
}

"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { FilePlus } from "lucide-react";
import { fetchEventBilling, type EventBilling } from "@/lib/billing/actions";
import { fetchEvent } from "@/lib/events/actions";
import type { EventSummary } from "@/lib/events/types";
import { Button } from "@/components/button";
import { MODAL_CLASS, ModalFooter, ModalHeader } from "@/components/modal-frame";
import { Select } from "@/components/select";
import { InvoiceDialog, OrderDialog, PaymentDialog, RequestDialog } from "../dashboard/billing-dialogs";

// Issuing from /billing (2026-12-03, the "Billing" board: "the row's button issues the next document
// in the chain, so documents get issued here and not only from the event drawer"). The SAME dialogs
// the event drawer opens (../dashboard/billing-dialogs.tsx) — read the event and its billing first,
// then draw the one asked for. A document issued revalidates /billing; `router.refresh()` reads it.

export type BillingVerb = "order" | "request" | "payment" | "invoice";
export const VERB_LABEL: Record<BillingVerb, string> = { order: "הזמנה", request: "דרישת תשלום", payment: "רישום תשלום", invoice: "חשבונית מס לתשלום" };

export function useBillingAction(): { open: (eventId: string, verb: BillingVerb) => void; node: ReactNode; busy: boolean; error: string | null } {
  const router = useRouter();
  const [want, setWant] = useState<{ eventId: string; verb: BillingVerb } | null>(null);
  const [loaded, setLoaded] = useState<{ event: EventSummary; billing: EventBilling; verb: BillingVerb } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!want) return;
    let live = true;
    Promise.all([fetchEvent(want.eventId), fetchEventBilling(want.eventId)])
      .then(([event, billing]) => {
        if (!live) return;
        if (!event) setError("האירוע לא נמצא");
        else setLoaded({ event, billing, verb: want.verb });
        setWant(null);
      })
      .catch(() => {
        if (live) {
          setError("לא ניתן לפתוח את המסמך כרגע");
          setWant(null);
        }
      });
    return () => {
      live = false;
    };
  }, [want]);

  const close = () => setLoaded(null);
  const done = () => {
    setLoaded(null);
    router.refresh();
  };
  const props = loaded && { event: loaded.event, billing: loaded.billing, onClose: close, onDone: done };
  const node = props && (
    <>
      {loaded.verb === "order" && <OrderDialog {...props} />}
      {loaded.verb === "request" && <RequestDialog {...props} />}
      {loaded.verb === "payment" && <PaymentDialog {...props} />}
      {loaded.verb === "invoice" && <InvoiceDialog {...props} />}
    </>
  );
  return {
    open: (eventId, verb) => {
      setError(null);
      setWant({ eventId, verb });
    },
    node,
    busy: want !== null,
    error,
  };
}

/** "מסמך חדש": which event, which document — then the event's own dialog. */
export function NewDocumentDialog({
  open,
  events,
  onClose,
  onPick,
}: {
  open: boolean;
  events: { id: string; label: string }[];
  onClose: () => void;
  onPick: (eventId: string, verb: BillingVerb) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [eventId, setEventId] = useState("");
  const [verb, setVerb] = useState<BillingVerb>("payment");
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const chosen = eventId || events[0]?.id || "";

  return (
    <dialog ref={ref} aria-label="מסמך חדש" onClose={onClose} onCancel={onClose} className={MODAL_CLASS}>
      <div className="w-[min(92vw,27.5rem)] text-right">
        <ModalHeader tile={<FilePlus className="h-[18px] w-[18px]" strokeWidth={1.75} />} tileClassName="bg-accent-tint text-accent" title="מסמך חדש" facts="מסמך מופק תמיד על אירוע" onClose={onClose} />
        <div className="flex flex-col gap-4 px-5 pb-5 pt-[18px] text-sm">
          {events.length === 0 ? (
            <p className="text-ink-soft">אין עדיין אירוע עם הצעת מחיר. מסמכים מופקים מאירוע שנשלחה לו הצעה.</p>
          ) : (
            <>
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-ink-soft">אירוע</span>
                <Select value={chosen} onChange={setEventId} aria-label="אירוע" options={events.map((e) => ({ value: e.id, label: e.label }))} className="w-full" />
              </label>
              <div className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-ink-soft">מסמך</span>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(VERB_LABEL) as BillingVerb[]).map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setVerb(v)}
                      aria-pressed={verb === v}
                      className={"rounded-sm border px-3 py-2 text-start text-[13px] font-semibold transition-colors " + (verb === v ? "border-accent bg-accent-wash text-accent-deep" : "border-border text-ink-soft hover:border-accent-line")}
                    >
                      {VERB_LABEL[v]}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
        <ModalFooter>
          <Button
            size="sm"
            disabled={!chosen}
            onClick={() => {
              onClose();
              onPick(chosen, verb);
            }}
          >
            המשך
          </Button>
          <Button size="sm" variant="outline" onClick={onClose}>
            ביטול
          </Button>
        </ModalFooter>
      </div>
    </dialog>
  );
}

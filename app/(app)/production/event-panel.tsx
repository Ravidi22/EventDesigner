"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Clock, Flag, Pencil, PenTool, Printer, TriangleAlert } from "lucide-react";
import type { ActionTarget, CheckpointId, RunwayRow } from "@/lib/production/runway";
import { daysBetween } from "@/lib/production/runway";
import { fetchProcurement } from "@/lib/suppliers/actions";
import { toOrder, type EventProgress } from "@/lib/suppliers/to-order";
import type { Order } from "@/lib/orders/types";
import { fetchEventBilling, type EventBilling } from "@/lib/billing/actions";
import { billingOpen } from "@/lib/billing/billing-open";
import { saveSetupDay } from "@/lib/events/actions";
import type { SetupDay } from "@/lib/events/setup-day";
import type { SetupRules } from "@/lib/production/setup-rules";
import { zonesLabelOf } from "@/lib/events/types";
import { formatPrice } from "@/lib/catalog/format";
import { Button } from "@/components/button";
import { CloseButton } from "@/components/close-button";
import { IconButton } from "@/components/icon-button";
import { Menu, type MenuItem } from "@/components/menu";
import { SkeletonText } from "@/components/skeleton";
import { TextField } from "@/components/text-field";
import { TimeField } from "@/components/time-field";
import { daysUntilLabel } from "./view-utils";

// The event panel beside the runway (2026-12-03, the user's "Production" board, 1a: "clicking a row
// fills the side panel instead of opening a drawer · checklist → setup-day logistics → orders →
// payments. That panel joins Production to Suppliers and Billing."). The checklist is the row's own
// checkpoints; the setup day is the one typed record (lib/events/setup-day.ts); the suppliers are
// להזמין's reading of this event (lib/suppliers/to-order.ts); the money is the billing ledger. The
// last two are read when the panel opens, and only for a role that sees money.

const dm = (iso: string) => `${Number(iso.slice(8, 10))}.${Number(iso.slice(5, 7))}`;
const longDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("he-IL", { weekday: "short", day: "numeric", month: "long" });

/** Where each checkpoint is fixed, and the verb on its line. */
const FIX: Partial<Record<CheckpointId, { target: ActionTarget; label: string }>> = {
  zones: { target: "details", label: "בחירת אזורים" },
  gallery: { target: "meeting", label: "לגלריה" },
  design: { target: "studio", label: "לסטודיו" },
  quote: { target: "quote", label: "להצעה" },
  confirm: { target: "confirm", label: "אישור הזמנה" },
  crew: { target: "crew", label: "בחירת צוות" },
  orders: { target: "orders", label: "לרכש" },
  packing: { target: "packing", label: "רשימת ציוד" },
  map: { target: "map", label: "למפות ההצבה" },
};

function lateWords(days: number): string {
  return days === 1 ? "באיחור יום" : days === 2 ? "באיחור יומיים" : `באיחור ${days} ימים`;
}

const STEP_PILL = {
  confirmed: { cls: "bg-success-tint text-success-ink", icon: Check, word: "אושר" },
  waiting: { cls: "bg-warn-tint text-warn-ink", icon: Clock, word: "ממתין" },
  unsent: { cls: "bg-bg text-muted", icon: null, word: "לא נשלח" },
} as const;

export function EventPanel({
  row,
  today,
  money,
  orders,
  setupRules,
  actions,
  onAction,
  onClose,
  onChanged,
}: {
  row: RunwayRow;
  today: string;
  /** The role sees money (ROLE_CAPABILITIES): the suppliers' costs and the payments are read. */
  money: boolean;
  /** Every order the studio sent (read once by the screen). */
  orders: Order[] | null;
  /** The studio's setup-day rules: a new setup day starts from its usual hours; its order lead time. */
  setupRules: SetupRules;
  actions: MenuItem[];
  onAction: (target: ActionTarget) => void;
  onClose: () => void;
  /** The setup day was saved — re-read the runway. */
  onChanged: () => void;
}) {
  const e = row.event;
  const setupDay = e.setupDate ?? e.date;
  const [billing, setBilling] = useState<EventBilling | null>(null);
  const [progress, setProgress] = useState<EventProgress | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!money || !e.date) return;
    let live = true;
    void fetchEventBilling(e.id)
      .then((b) => live && setBilling(b))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [money, e.id, e.date]);

  useEffect(() => {
    if (!money || !e.date || !orders || !e.confirmedAt) return;
    let live = true;
    void fetchProcurement(e.date, e.date)
      .then((report) => live && setProgress(toOrder(report, orders, today, { leadDays: setupRules.orderLeadDays }).byEvent.find((p) => p.event.eventId === e.id) ?? null))
      .catch(() => live && setProgress(null));
    return () => {
      live = false;
    };
  }, [money, e.id, e.date, e.confirmedAt, orders, today, setupRules.orderLeadDays]);

  const done = row.checkpoints.filter((c) => c.done).length;
  const s = e.setupDay;

  return (
    <aside className="flex w-full shrink-0 flex-col self-start overflow-hidden rounded-lg card lg:sticky lg:top-0 lg:w-[380px]" aria-label={`האירוע של ${e.clientName}`}>
      <div className="border-b border-border px-5 py-4">
        <div className="flex items-center gap-1">
          <span className="nums flex-1 text-[13px] text-muted">
            {e.date ? `${longDay(e.date)} · ${daysUntilLabel(row.daysUntil)}` : "בלי תאריך"}
          </span>
          <Menu label={`אפשרויות ל${e.clientName}`} items={actions} />
          <CloseButton label="סגירת הפאנל" onClick={onClose} />
        </div>
        <h2 className="mt-1 text-h2 font-bold text-ink">{e.clientName}</h2>
        <p className="nums text-sm text-ink-soft">
          {zonesLabelOf(e)} · {e.guests || "—"} אורחים
        </p>
        <div className="mt-3 flex gap-2">
          <Button size="sm" variant="outline" onClick={() => onAction("studio")}>
            <PenTool className="h-3.5 w-3.5" strokeWidth={2} />
            פתיחה בסטודיו
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onAction("packing")}>
            <Printer className="h-3.5 w-3.5" strokeWidth={2} />
            פלטים
          </Button>
        </div>
      </div>

      <Section title="הדרך ליום ההקמה" aside={`${done} מתוך ${row.checkpoints.length}`}>
        <ol className="flex flex-col gap-1.5 text-[13px]">
          {row.checkpoints.map((c) => {
            const fix = FIX[c.id];
            return (
              <li key={c.id} className="flex items-start gap-2">
                <span className={"mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full " + (c.done ? "bg-success-tint text-success-ink" : c.late ? "bg-alert-tint text-alert-ink" : "border border-border text-transparent")} aria-hidden>
                  {c.done ? <Check className="h-3 w-3" strokeWidth={2.5} /> : c.late ? <TriangleAlert className="h-3 w-3" strokeWidth={2.25} /> : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={c.done ? "text-muted" : "font-semibold text-ink"}>{c.label}</span>
                  {!c.done && c.dueDate && (
                    <span className={"nums block text-xs " + (c.late ? "font-semibold text-alert-ink" : "text-muted")}>
                      יעד {dm(c.dueDate)}
                      {c.late && ` · ${lateWords(-daysBetween(today, c.dueDate))}`}
                    </span>
                  )}
                </span>
                {!c.done && fix && row.lane !== "closed" && (
                  <button type="button" onClick={() => onAction(fix.target)} className={"inline-flex shrink-0 items-center gap-1 text-xs font-bold " + (c.late ? "text-alert-ink" : "text-accent") + " hover:underline"}>
                    {fix.label}
                    <ArrowLeft className="h-3 w-3" strokeWidth={2.25} aria-hidden />
                  </button>
                )}
              </li>
            );
          })}
          {e.date && (
            <li className="flex items-center gap-2 font-semibold text-ink">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-tint text-accent" aria-hidden>
                <Flag className="h-3 w-3" strokeWidth={2.25} />
              </span>
              יום ההקמה
              <span className="nums font-normal text-muted">
                {dm(setupDay)}
                {s?.arrivalTime && ` · ${s.arrivalTime}`}
              </span>
            </li>
          )}
        </ol>
      </Section>

      <Section
        title="יום ההקמה"
        aside={
          !editing && (
            <IconButton label="עריכת יום ההקמה" onClick={() => setEditing(true)}>
              <Pencil className="h-3.5 w-3.5" strokeWidth={2} />
            </IconButton>
          )
        }
      >
        {editing ? (
          <SetupForm
            // A day nothing was typed for yet starts from the studio's usual hours (settings › יום ההקמה).
            value={s ?? (Object.keys(setupRules.defaults).length > 0 ? setupRules.defaults : undefined)}
            onCancel={() => setEditing(false)}
            onSave={async (next) => {
              await saveSetupDay(e.id, next);
              setEditing(false);
              onChanged();
            }}
          />
        ) : (
          <dl className="grid grid-cols-[88px_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[13px]">
            <dt className="text-muted">העמסה</dt>
            <dd className="nums text-ink">{[s?.loadTime, s?.loadFrom].filter(Boolean).join(" ") || <span className="text-muted">—</span>}{s?.transport && <span className="text-ink-soft"> · {s.transport}</span>}</dd>
            <dt className="text-muted">הגעה למתחם</dt>
            <dd className="nums text-ink">
              {[s?.arrivalTime, e.time && `אירוע ${e.time}`, s?.teardownTime && `פירוק ${s.teardownTime}`].filter(Boolean).join(" · ") || <span className="text-muted">—</span>}
            </dd>
            <dt className="text-muted">צוות</dt>
            <dd className="text-ink">
              {e.crew?.length ? e.crew.map((c) => c.name).join(", ") : <span className="font-semibold text-alert-ink">טרם נבחר</span>}
              {s?.siteContact && <span className="text-ink-soft"> · במתחם: {s.siteContact}</span>}
            </dd>
          </dl>
        )}
      </Section>

      {money && e.confirmedAt && (
        <Section title="ספקים" aside={<Link href="/suppliers" className="text-xs font-semibold text-accent hover:text-accent-hover">לרכש ←</Link>}>
          {progress === undefined ? (
            <SkeletonText width="70%" />
          ) : !progress || progress.suppliers.length === 0 ? (
            <p className="text-[13px] text-muted">אין מה להזמין לאירוע הזה - הכול מהמחסן.</p>
          ) : (
            <ul className="flex flex-col gap-1.5 text-[13px]">
              {progress.suppliers.map((x) => {
                const pill = STEP_PILL[x.step];
                return (
                  <li key={x.key || "none"} className="flex items-center gap-2">
                    <span className={"min-w-0 flex-1 truncate " + (x.key ? "text-ink" : "text-muted")}>{x.name}</span>
                    <span className="nums text-ink-soft">{x.cost > 0 ? formatPrice(x.cost) : "—"}</span>
                    <span className={`inline-flex w-[72px] items-center justify-center gap-1 rounded-pill px-2 py-[3px] text-xs font-semibold ${pill.cls}`}>
                      {pill.icon && <pill.icon className="h-[11px] w-[11px]" strokeWidth={2.5} />}
                      {pill.word}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
      )}

      {/* Billing not open yet (lib/billing/billing-open.ts), and no order from before: the quote alone. */}
      {money && !billingOpen() && !billing?.ledger.order && (
        <Section title="הצעת מחיר" last>
          {!billing ? <SkeletonText width="60%" /> : <p className="text-[13px] text-muted">{billing.quote ? formatPrice(billing.quote.total) : "עוד לא נשלחה הצעת מחיר."}</p>}
        </Section>
      )}

      {money && (billingOpen() || billing?.ledger.order) && (
        <Section title="גבייה" aside={<Link href="/billing" className="text-xs font-semibold text-accent hover:text-accent-hover">למסמכים ←</Link>} last>
          {!billing ? (
            <SkeletonText width="60%" />
          ) : !billing.ledger.order ? (
            <p className="text-[13px] text-muted">{billing.quote ? `הצעה ${formatPrice(billing.quote.total)} - עוד בלי הזמנה.` : "עוד לא הופקה הזמנה."}</p>
          ) : (
            <PaidLine billing={billing} today={today} />
          )}
        </Section>
      )}
    </aside>
  );
}

function PaidLine({ billing, today }: { billing: EventBilling; today: string }) {
  const { ledger } = billing;
  const total = ledger.order!.totals.gross;
  const share = total > 0 ? Math.min(100, Math.round((ledger.paid / total) * 100)) : 0;
  const next = ledger.installments.find((i) => i.state !== "paid");
  return (
    <div className="text-[13px]">
      <div className="flex h-[5px] overflow-hidden rounded-pill bg-bg" aria-hidden>
        <span className="bg-accent" style={{ width: `${share}%` }} />
      </div>
      <div className="nums mt-1.5 flex flex-wrap gap-x-3 text-ink-soft">
        <span>
          שולם <b className="text-ink">{formatPrice(ledger.paid)}</b>
        </span>
        {(ledger.balance ?? 0) > 0 && (
          <span className={next?.state === "late" ? "font-semibold text-alert-ink" : undefined}>
            יתרה {formatPrice(ledger.balance ?? 0)}
            {next && ` · ${next.state === "late" ? "באיחור" : next.dueDate === today ? "היום" : `עד ${dm(next.dueDate)}`}`}
          </span>
        )}
      </div>
    </div>
  );
}

function Section({ title, aside, last, children }: { title: string; aside?: ReactNode; last?: boolean; children: ReactNode }) {
  return (
    <section className={"px-5 py-3.5 " + (last ? "" : "border-b border-border-soft")}>
      <div className="mb-2 flex items-center gap-2">
        <h3 className="flex-1 text-sm font-bold text-ink">{title}</h3>
        {typeof aside === "string" ? <span className="nums text-xs text-muted">{aside}</span> : aside}
      </div>
      {children}
    </section>
  );
}

/** The setup day's six facts, typed. */
function SetupForm({ value, onSave, onCancel }: { value?: SetupDay; onSave: (v: SetupDay) => Promise<void>; onCancel: () => void }) {
  const [v, setV] = useState<SetupDay>(value ?? {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (p: Partial<SetupDay>) => setV((x) => ({ ...x, ...p }));
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={async (ev) => {
        ev.preventDefault();
        setBusy(true);
        setError(null);
        try {
          await onSave(v);
        } catch {
          setError("לא ניתן לשמור כרגע");
          setBusy(false);
        }
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <TimeField label="העמסה" value={v.loadTime ?? ""} onChange={(t) => set({ loadTime: t })} />
        <TextField label="מאיפה" value={v.loadFrom ?? ""} onChange={(t) => set({ loadFrom: t })} placeholder="מחסן" />
        <TimeField label="הגעה למתחם" value={v.arrivalTime ?? ""} onChange={(t) => set({ arrivalTime: t })} />
        <TimeField label="פירוק" value={v.teardownTime ?? ""} onChange={(t) => set({ teardownTime: t })} />
      </div>
      <TextField label="הובלה" value={v.transport ?? ""} onChange={(t) => set({ transport: t })} placeholder="משאית 12 טון, דני הובלות" />
      <TextField label="איש קשר במתחם" value={v.siteContact ?? ""} onChange={(t) => set({ siteContact: t })} />
      {error && (
        <p className="text-sm text-alert-ink" role="alert">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="outline" onClick={onCancel}>
          ביטול
        </Button>
        <Button size="sm" type="submit" disabled={busy}>
          {busy ? "שומרים…" : "שמירה"}
        </Button>
      </div>
    </form>
  );
}

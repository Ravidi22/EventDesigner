"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BellRing, Boxes, Check, Clock, ListChecks, PackageCheck, PackageSearch, Send, TriangleAlert } from "lucide-react";
import { assignSupplier, assignSupplierMany, fetchProcurement, fetchProcurementSetup, type ProcurementSetup } from "@/lib/suppliers/actions";
import { sendOrder, setOrderStatus } from "@/lib/orders/actions";
import { ORDER_STATUS_LABEL, type Order, type OrderStatus } from "@/lib/orders/types";
import type { ProcurementReport, StockLine } from "@/lib/suppliers/procurement";
import { fetchSetupRules } from "@/lib/settings/actions";
import { isRental, orderLinesOf, reminderText, toOrder, waitedWords, type CardLine, type EventProgress, type OrderRow, type SendCard, type Step } from "@/lib/suppliers/to-order";
import { useSupplierPicker } from "@/lib/suppliers/use-suppliers";
import type { SupplierSummary } from "@/lib/suppliers/types";
import { formatPrice } from "@/lib/catalog/format";
import { Button } from "@/components/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ControlBar, FilterChip } from "@/components/control-bar";
import { DateField } from "@/components/date-field";
import { EmptyState, NoResults } from "@/components/empty-state";
import { Menu, type MenuItem } from "@/components/menu";
import { SearchInput } from "@/components/search-input";
import { Select } from "@/components/select";
import { Skeleton, SkeletonText } from "@/components/skeleton";
import { OrderDrawer, type OrderDraft } from "./order-drawer";
import { SupplierSelect } from "./supplier-select";
import { Pill, localDay, shortDay, shortRange, waNumber } from "./suppliers-bits";

// להזמין — the board's 2a. The forecast (derived from the confirmed events' drawings) and the orders
// already sent are ONE list, grouped by where the order stands — לשלוח, ממתינים לתשובה, אושרו — not
// by stock kind: a supplier's rentals and consumables are one card and one order. The matching of an
// order to the lines it holds is lib/suppliers/to-order.ts. The side list says the same thing per
// event; the setup notices that were four strips are one line.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ── The window ─────────────────────────────────────────────────────────────────────────────────
// Local calendar days throughout, never UTC: `toISOString().slice(0,10)` is yesterday for anyone
// working after 9pm in Israel.
const iso = (d: Date) => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const shift = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);

type Preset = "next30" | "week" | "month" | "custom";
const PRESET_LABEL: Record<Preset, string> = { next30: "30 הימים הקרובים", week: "השבוע", month: "החודש", custom: "טווח מותאם" };

function presetRange(preset: Preset): { from: string; to: string } {
  const now = new Date();
  if (preset === "week") {
    // The Israeli week starts on Sunday — getDay() is the offset.
    const start = shift(now, -now.getDay());
    return { from: iso(start), to: iso(shift(start, 6)) };
  }
  if (preset === "month") {
    return { from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), to: iso(new Date(now.getFullYear(), now.getMonth() + 1, 0)) };
  }
  return { from: iso(now), to: iso(shift(now, 30)) };
}

/** "30 הימים הקרובים · 2.12–1.1" — the range said in the select itself. */
const presetOptions = (preset: Preset, range: { from: string; to: string }) =>
  (Object.keys(PRESET_LABEL) as Preset[]).map((p) => {
    const r = p === "custom" ? (preset === "custom" ? range : null) : presetRange(p);
    return { value: p, label: r && r.from && r.to ? `${PRESET_LABEL[p]} · ${shortRange(r.from, r.to)}` : PRESET_LABEL[p] };
  });

type Filter = "all" | "send" | "waiting" | "confirmed" | "unsourced";

// ── Pieces ─────────────────────────────────────────────────────────────────────────────────────

const CARD = "overflow-hidden rounded-md border border-border bg-surface";
const ROW = "border-b border-border-soft last:border-0";

function SectionTitle({ children, count, hint }: { children: ReactNode; count: number; hint?: string }) {
  return (
    <h2 className="mt-1.5 flex items-baseline gap-2 whitespace-nowrap text-[13px] font-bold text-muted first:mt-0">
      {children} <span className="nums font-semibold">{count}</span>
      {hint && <span className="truncate font-medium">— {hint}</span>}
    </h2>
  );
}

const kindWords = (c: SendCard) => (c.consumable && c.rented ? "מתכלים והשכרה" : c.rented ? "השכרה" : "מתכלים");
const eventsWords = (events: { label: string }[]) => (events.length === 1 ? events[0].label : `${events.length} אירועים`);

function SpareNote({ line }: { line: CardLine }) {
  if (isRental(line) || !line.spare || line.spare.units <= 0) return null;
  return (
    <span className="nums ms-1 text-xs font-normal text-muted">
      +{line.spare.units} ({line.spare.rate}% פחת)
    </span>
  );
}

const costCell = (l: CardLine) => (l.cost === undefined ? <span className="text-muted">ללא עלות</span> : formatPrice(l.cost));

/** A card's lines: a rental names its day and event; a consumable line is a sum over the card's
 *  events. Both kinds in one table, the consumable's name spanning the rental's two date columns. */
function CardLines({ card, pick }: { card: SendCard; pick?: (l: CardLine) => ReactNode }) {
  return (
    <table className="w-full text-sm">
      <tbody>
        {card.lines.map((l) =>
          isRental(l) ? (
            <tr key={`${l.eventId}-${l.variantId}`} className={ROW}>
              <td className="nums w-16 px-4 py-[7px] text-ink-soft">{shortDay(l.date)}</td>
              <td className="px-4 py-[7px] text-ink-soft">{l.eventLabel}</td>
              <td className="px-4 py-[7px] text-ink">
                {l.label}
                {pick?.(l)}
              </td>
              <td className="nums w-48 px-4 py-[7px] font-semibold text-ink">
                {l.quantity} {l.unitLabel}
              </td>
              <td className="nums w-24 px-4 py-[7px] text-ink-soft">{costCell(l)}</td>
            </tr>
          ) : (
            <tr key={l.variantId} className={ROW}>
              <td colSpan={card.rented ? 3 : 1} className="px-4 py-[7px] text-ink">
                {l.label}
                {pick?.(l)}
              </td>
              <td className="nums w-48 px-4 py-[7px] font-semibold text-ink">
                {l.quantity} {l.unitLabel}
                <SpareNote line={l} />
              </td>
              <td className="nums w-24 px-4 py-[7px] text-ink-soft">{costCell(l)}</td>
            </tr>
          ),
        )}
      </tbody>
    </table>
  );
}

/** A supplier's lines that no order holds yet, and the one verb: send them. */
function SendCardView({ card, onSend }: { card: SendCard; onSend: () => void }) {
  return (
    <div className={`${CARD} shrink-0`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-border px-4 py-2.5">
        <span className="text-[15px] font-bold text-ink">{card.supplierName}</span>
        <span className="text-[13px] text-muted">
          {kindWords(card)} · {eventsWords(card.events)}
        </span>
        {card.late && card.due && (
          <Pill tone="alert" icon={TriangleAlert}>
            הזמנה ל־{shortDay(card.due)} מאחרת
          </Pill>
        )}
        {card.declined && (
          <Pill tone="alert" icon={TriangleAlert}>
            הזמנה קודמת נדחתה
          </Pill>
        )}
        <span className="ms-auto flex items-baseline gap-1.5">
          <span className="nums text-sm font-bold text-ink">{formatPrice(card.cost)}</span>
          {card.partial && <span className="text-xs text-muted">ומעלה</span>}
        </span>
        <Button size="sm" variant="outline" onClick={onSend}>
          <Send className="h-3.5 w-3.5" strokeWidth={2} />
          שליחת הזמנה
        </Button>
      </div>
      <CardLines card={card} />
    </div>
  );
}

/** The lines no supplier is named on. They reach no order until one is chosen — per line, or for
 *  all of them at once. A derived consumable (candles off a candlestick) has no row to name one on. */
function UnsourcedCard({ card, onPick, onPickMany, onCreated }: { card: SendCard; onPick: (variantId: string, supplierId: string) => void; onPickMany: (variantIds: string[], supplierId: string) => void; onCreated: () => void }) {
  const { suppliers, add } = useSupplierPicker(true);
  const create = async (name: string) => {
    const made = await add(name);
    if (made) onCreated();
    return made;
  };
  const ids = card.lines.map((l) => l.variantId).filter((id) => UUID.test(id));
  return (
    <div className="shrink-0 overflow-hidden rounded-md border border-dashed border-accent-line bg-surface">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-border-soft px-4 py-2.5">
        <span className="text-[15px] font-bold text-muted">ללא ספק</span>
        <span className="text-[13px] text-muted">לא ייכנסו לשום הזמנה עד שתבחרו ספק</span>
        {ids.length > 0 && (
          <span className="ms-auto flex items-center gap-2 text-xs text-muted">
            שיוך כל השורות ל…
            <SupplierSelect aria-label="ספק לכל השורות ללא ספק" value="" suppliers={suppliers} noneLabel={null} placeholder="בחירת ספק…" onChange={(v) => v && onPickMany(ids, v)} onCreate={create} className="w-44" />
          </span>
        )}
      </div>
      <CardLines
        card={card}
        pick={(l) =>
          UUID.test(l.variantId) ? (
            <span className="ms-3 inline-block align-middle">
              <SupplierSelect aria-label={`ספק ל${l.label}`} value="" suppliers={suppliers} noneLabel={null} placeholder="בחירת ספק…" onChange={(v) => v && onPick(l.variantId, v)} onCreate={create} className="w-40" />
            </span>
          ) : (
            <span className="ms-3 text-xs text-muted">נגזר — אין שורה בקטלוג</span>
          )
        }
      />
    </div>
  );
}

/** What an order is for: one event by name, several by count and span, none — its window. */
function orderFor(row: OrderRow): string {
  const e = row.events;
  if (e.length === 1) return `${e[0].label}, ${shortDay(e[0].date)}`;
  if (e.length > 1) return `${e.length} אירועים, ${shortRange(e[0].date, e[e.length - 1].date)}`;
  return shortRange(row.order.windowFrom, row.order.windowTo);
}

const ANSWER: Record<Exclude<OrderStatus, "sent" | "declined">, { tone: "success" | "warn"; icon: typeof Check }> = {
  confirmed: { tone: "success", icon: Check },
  partial: { tone: "warn", icon: Check },
  delivered: { tone: "success", icon: PackageCheck },
};

const ORDER_GRID = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm md:grid-cols-[minmax(0,1fr)_104px_80px_104px_112px_32px]";

/** A sent order: who and what for, when, how much, where it stands, and the act that moves it on —
 *  a reminder while it waits, the expense once it is answered. The rest behind "…". */
function OrderRowView({ row, today, phone, onMark, onExpense }: { row: OrderRow; today: string; phone?: string; onMark: (id: string, s: OrderStatus) => void; onExpense: (o: Order) => void }) {
  const [open, setOpen] = useState(false);
  const o = row.order;
  const sent = o.status === "sent";
  const day = localDay(o.sentAt);
  const items: MenuItem[] = (["confirmed", "delivered", "declined"] as const)
    .filter((s) => s !== o.status)
    .map((s) => ({ label: `סימון: ${ORDER_STATUS_LABEL[s]}`, onSelect: () => onMark(o.id, s) }));
  items.push({ label: open ? "הסתרת השורות" : `הצגת השורות (${o.lines.length})`, onSelect: () => setOpen((v) => !v), separated: true });
  if (!sent) items.push({ label: "רישום הוצאה מההזמנה", onSelect: () => onExpense(o) });
  const wa = phone ? waNumber(phone) : null;
  const answer = o.status === "sent" || o.status === "declined" ? null : ANSWER[o.status];

  return (
    <li className={ROW}>
      <div className={ORDER_GRID}>
        <span className="min-w-0">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            // An unlinked supplier answers by phone; the studio marks it — said where the name is, so
            // the row stays one line.
            title={o.linked ? "הספק עונה ב-Eve" : "ספק ללא חשבון ב-Eve — סימון התשובה ידני, מה״…״"}
            className="font-bold text-ink hover:text-accent-hover"
          >
            {o.supplierName}
          </button>{" "}
          <span className="text-muted">· {orderFor(row)}</span>
        </span>
        <span className="nums hidden text-muted md:block">
          {sent ? "נשלח" : "נענה"} {shortDay(sent ? day : localDay(o.answeredAt ?? o.sentAt))}
        </span>
        <span className="nums hidden font-semibold text-ink md:block">
          {formatPrice(o.cost)}
          {o.costPartial && <span className="text-xs font-normal text-muted"> +</span>}
        </span>
        <span className="flex justify-center">
          {sent ? (
            <Pill tone="warn" icon={Clock}>
              {waitedWords(day, today)}
            </Pill>
          ) : (
            answer && (
              <Pill tone={answer.tone} icon={answer.icon}>
                {ORDER_STATUS_LABEL[o.status]}
              </Pill>
            )
          )}
        </span>
        <span className="hidden justify-center md:flex">
          {sent ? (
            <a
              href={`https://wa.me/${wa ?? ""}?text=${encodeURIComponent(reminderText(o))}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-[30px] items-center gap-1.5 rounded-pill px-3 text-[13px] font-bold text-ink-soft transition-colors hover:bg-accent-tint hover:text-accent"
            >
              <BellRing className="h-[13px] w-[13px]" strokeWidth={2} />
              תזכורת
            </a>
          ) : (
            <button type="button" onClick={() => onExpense(o)} className="text-[13px] font-semibold text-accent transition-colors hover:text-accent-hover">
              רישום הוצאה
            </button>
          )}
        </span>
        <Menu label={`אפשרויות להזמנה ל${o.supplierName}`} items={items} className="hidden md:block" />
      </div>
      {o.reply && <p className="mx-4 mb-2.5 rounded-sm bg-inset px-3 py-2 text-[13px] text-ink-soft">תשובת הספק: {o.reply}</p>}
      {open && (
        <table className="mx-4 mb-2.5 w-[calc(100%-2rem)] text-[13px]">
          <tbody>
            {o.lines.map((l) => (
              <tr key={l.id} className={ROW}>
                <td className="py-1.5 text-ink">{l.description}</td>
                <td className="nums w-36 py-1.5 font-semibold text-ink">
                  {l.quantity} {l.unitLabel}
                </td>
                <td className="nums w-24 py-1.5 text-ink-soft">{l.unitCost === undefined ? "—" : formatPrice(l.quantity * l.unitCost)}</td>
              </tr>
            ))}
            {o.note && (
              <tr>
                <td colSpan={3} className="pt-2 text-xs text-muted">
                  הערה: {o.note}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}
    </li>
  );
}

const STEP: Record<Step, { bar: string; word: string }> = {
  confirmed: { bar: "bg-success", word: "אושר" },
  waiting: { bar: "bg-warn", word: "ממתין" },
  unsent: { bar: "bg-border", word: "לא נשלח" },
};

/** לפי אירוע: each confirmed event in the window, a segment per supplier it needs. A click shows
 *  only that event's lines and orders. */
function EventsAside({ progress, selected, onSelect, stock }: { progress: EventProgress[]; selected: string; onSelect: (id: string) => void; stock: StockLine[] }) {
  const short = stock.filter((s) => s.shortfall !== undefined).slice(0, 3);
  return (
    <aside className="flex w-full shrink-0 flex-col self-start rounded-md border border-border bg-surface lg:sticky lg:top-0 lg:w-[300px]">
      <div className="flex items-baseline gap-2 px-4 pb-2.5 pt-3.5">
        <h3 className="text-sm font-bold text-ink">לפי אירוע</h3>
        <span className="text-xs text-muted">אירועים מאושרים בטווח</span>
      </div>
      {progress.length === 0 ? (
        <p className="border-t border-border-soft px-4 py-3 text-[13px] text-muted">אין אירועים מאושרים בטווח.</p>
      ) : (
        <ul>
          {progress.map(({ event, steps, late }) => {
            const done = steps.filter((s) => s === "confirmed").length;
            const on = selected === event.eventId;
            const tone = steps.length > 0 && done === steps.length ? "text-success-ink" : late ? "text-alert-ink" : "text-muted";
            return (
              <li key={event.eventId} className="border-t border-border-soft">
                <button
                  type="button"
                  onClick={() => onSelect(on ? "" : event.eventId)}
                  aria-pressed={on}
                  className={"block w-full px-4 py-2.5 text-start transition-colors " + (on ? "bg-accent-tint" : "hover:bg-inset")}
                >
                  <span className="flex items-baseline gap-2">
                    <span className="nums w-11 text-[13px] font-bold text-ink">{shortDay(event.date)}</span>
                    <span className="flex-1 truncate text-sm font-semibold text-ink">{event.label}</span>
                    <span className={`nums text-xs font-semibold ${tone}`}>{steps.length === 0 ? "מהמחסן" : `${done}/${steps.length}`}</span>
                  </span>
                  {steps.length > 0 && (
                    <span className="ms-[52px] mt-1.5 flex gap-[3px]" aria-hidden>
                      {steps.map((s, i) => (
                        <span key={i} className={`h-[5px] flex-1 rounded-pill ${STEP[s].bar}`} />
                      ))}
                    </span>
                  )}
                  {on && steps.length > 0 && <span className="ms-[52px] mt-1.5 block text-xs text-muted">{steps.map((s) => STEP[s].word).join(" · ")}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {stock.length > 0 && (
        <div className="border-t border-border px-4 py-3">
          <div className="flex items-center gap-2 text-[13px]">
            <Boxes className="h-[15px] w-[15px] text-accent" strokeWidth={2} />
            <span className="font-bold text-ink">מלאי</span>
            <span className="text-muted">היום העמוס ביותר</span>
          </div>
          {short.length === 0 ? (
            <p className="mt-2 text-[13px] text-muted">אין חוסר — יש מספיק לכל יום בטווח.</p>
          ) : (
            short.map((s) => (
              <div key={s.variantId} className="mt-2">
                <div className="flex items-center gap-2 text-[13px]">
                  <span className="min-w-0 flex-1 truncate text-ink">{s.label}</span>
                  <span className="nums text-muted">
                    צריך {s.peak} · יש {s.stockQty}
                  </span>
                  <Pill tone="alert" icon={TriangleAlert}>
                    {s.shortfall}
                  </Pill>
                </div>
                <div className="nums mt-1 text-xs text-muted">
                  {shortDay(s.peakDate)}
                  {s.peakEvents > 1 && ` · ${s.peakEvents} אירועים באותו יום`}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </aside>
  );
}

/** What stands between the catalog and a forecast that says something, as ONE line — each part
 *  with the place it is fixed. Silent when there is nothing. */
function SetupLine({ setup, report }: { setup: ProcurementSetup | null; report: ProcurementReport }) {
  const parts: { text: string; href?: string; action?: string; warn?: boolean }[] = [];
  const c = report.coverage;
  if (setup && setup.unsourced > 0) parts.push({ text: `${setup.unsourced} פריטים בלי ספק`, href: "/catalog?sourcing=unsourced", action: "שיוך", warn: true });
  if (c.undrawn > 0) parts.push({ text: `${c.undrawn} אירועים בטווח עוד לא תוכננו — לא נספרו`, warn: true });
  if (c.unmeasured > 0) parts.push({ text: `${c.unmeasured} נספרו לפי מידות הקטלוג, לא לפי המתחם — הערכת מינימום`, warn: true });
  if (report.potential.events > 0) {
    parts.push({
      text: `${report.potential.events} אירועים ממתינים לאישור לקוח, לא נכללים${report.potential.cost > 0 ? ` (כ־${formatPrice(report.potential.cost)})` : ""}`,
      href: "/production",
      action: "להפקה",
    });
  }
  if (setup && setup.confirmedBeyond > 0) parts.push({ text: `עוד ${setup.confirmedBeyond} מאושרים אחרי ${shortDay(report.to)}` });
  if (setup && setup.uncounted > 0) parts.push({ text: `${setup.uncounted} פריטי מחסן לא נספרו`, href: "/catalog?sourcing=uncounted", action: "לספור" });
  if (parts.length === 0) return null;
  return (
    <p className="mb-3.5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-border bg-surface px-4 py-2 text-sm text-ink-soft" role="status">
      <ListChecks className="h-4 w-4 shrink-0 text-accent" strokeWidth={2} />
      <span className="font-bold text-ink">לסידור:</span>
      {parts.map((p, i) => (
        <span key={p.text} className="inline-flex items-center gap-2">
          {i > 0 && <span className="text-faint" aria-hidden>·</span>}
          <span className={p.warn ? "text-alert-ink" : undefined}>{p.text}</span>
          {p.href && (
            <Link href={p.href} className="font-semibold text-accent transition-colors hover:text-accent-hover">
              {p.action} ←
            </Link>
          )}
        </span>
      ))}
    </p>
  );
}

// ── The tab ────────────────────────────────────────────────────────────────────────────────────

export function ToOrderTab({
  rail,
  orders,
  onOrders,
  reloadOrders,
  suppliers,
  onExpense,
  onNewSupplier,
  onSuppliersChanged,
  onCount,
}: {
  rail: ReactNode;
  /** Every order the studio sent; null until read. */
  orders: Order[] | null;
  onOrders: (list: Order[]) => void;
  reloadOrders: () => Promise<void>;
  /** For the reminder's phone number. */
  suppliers: SupplierSummary[];
  onExpense: (o: Order) => void;
  onNewSupplier: () => void;
  onSuppliersChanged: () => void;
  /** The להזמין tab's count, for the rail. */
  onCount: (n: number | undefined) => void;
}) {
  const router = useRouter();
  const [preset, setPreset] = useState<Preset>("next30");
  const [range, setRange] = useState(() => presetRange("next30"));
  const [report, setReport] = useState<ProcurementReport | null>(null);
  const [setup, setSetup] = useState<ProcurementSetup | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [draft, setDraft] = useState<OrderDraft | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [eventId, setEventId] = useState("");
  const [askAll, setAskAll] = useState(false);
  const [sending, setSending] = useState(false);
  const today = iso(new Date());
  // The studio's lead time (settings › יום ההקמה); the app's own until it is read, or if it is not.
  const [leadDays, setLeadDays] = useState<number | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void fetchSetupRules()
      .then((r) => live && setLeadDays(r.orderLeadDays))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (range.from === "" || range.to === "" || range.from > range.to) return;
    let live = true;
    void (async () => {
      setLoading(true);
      try {
        // The setup line is a second, cheaper read; a failure there costs the line, not the list.
        const [next, s] = await Promise.all([fetchProcurement(range.from, range.to), fetchProcurementSetup(range.to).catch(() => null)]);
        if (live) {
          setReport(next);
          setSetup(s);
          setError(null);
        }
      } catch {
        if (live) setError("לא ניתן לחשב את הרכש");
      } finally {
        if (live) setLoading(false);
      }
    })();
    return () => {
      live = false;
    };
  }, [range.from, range.to, nonce]);

  // The whole picture (counts, the side list) and the one the chosen event narrows the list to.
  const whole = useMemo(() => (report && orders ? toOrder(report, orders, today, { leadDays }) : null), [report, orders, today, leadDays]);
  const shown = useMemo(() => (report && orders ? (eventId ? toOrder(report, orders, today, { eventId, leadDays }) : whole) : null), [report, orders, today, eventId, whole, leadDays]);
  // An event the new window no longer holds is let go.
  const chosen = eventId && whole?.byEvent.some((p) => p.event.eventId === eventId) ? eventId : "";
  if (chosen !== eventId) setEventId(chosen);

  const toSend = whole ? whole.send.length + (whole.unsourced ? 1 : 0) : undefined;
  useEffect(() => {
    onCount(toSend);
  }, [toSend, onCount]);

  const q = search.trim().toLowerCase();
  const hit = (...texts: string[]) => !q || texts.some((t) => t.toLowerCase().includes(q));
  const cardHit = (c: SendCard) => hit(c.supplierName, ...c.lines.map((l) => l.label), ...c.events.map((e) => e.label));
  const rowHit = (r: OrderRow) => hit(r.order.supplierName, ...r.order.lines.map((l) => l.description), ...r.events.map((e) => e.label));
  const send = shown ? shown.send.filter(cardHit) : [];
  const unsourced = shown?.unsourced && cardHit(shown.unsourced) ? shown.unsourced : undefined;
  const waiting = shown ? shown.waiting.filter(rowHit) : [];
  const confirmed = shown ? shown.confirmed.filter(rowHit) : [];
  const show = (f: Filter) => filter === "all" || filter === f;

  const phoneOf = useMemo(() => new Map(suppliers.map((s) => [s.id, s.phone])), [suppliers]);

  const pick = async (variantId: string, supplierId: string) => {
    try {
      await assignSupplier(variantId, supplierId);
      setNonce((n) => n + 1);
    } catch {
      setError("לא ניתן לשייך ספק");
    }
  };
  const pickMany = async (variantIds: string[], supplierId: string) => {
    try {
      await assignSupplierMany(variantIds, supplierId);
      setNonce((n) => n + 1);
    } catch {
      setError("לא ניתן לשייך ספק");
    }
  };
  const mark = async (id: string, status: OrderStatus) => {
    try {
      onOrders(await setOrderStatus(id, status));
    } catch {
      setError("לא ניתן לעדכן את ההזמנה");
    }
  };
  const draftOf = (c: SendCard): OrderDraft => ({ supplierId: c.supplierId!, supplierName: c.supplierName, lines: c.lines, windowFrom: c.windowFrom, windowTo: c.windowTo });

  // Every card at once, as derived — the drawer is the way to change a quantity or add a note.
  const sendAll = async () => {
    setAskAll(false);
    setSending(true);
    let done = 0;
    try {
      for (const c of send) {
        await sendOrder({ supplierId: c.supplierId!, windowFrom: c.windowFrom, windowTo: c.windowTo, note: "", lines: orderLinesOf(c) });
        done++;
      }
      setNotice(`${done === 1 ? "הזמנה אחת נשלחה" : `${done} הזמנות נשלחו`} — הן עברו ל״ממתינים לתשובה״.`);
    } catch {
      setError(done > 0 ? `${done} הזמנות נשלחו, השאר לא — נסו שוב` : "לא ניתן לשלוח את ההזמנות כרגע");
    } finally {
      setSending(false);
      await reloadOrders().catch(() => {});
    }
  };

  const menu: MenuItem[] = [
    { label: "ספק חדש", onSelect: onNewSupplier },
    { label: "פריטים בלי ספק בקטלוג", onSelect: () => router.push("/catalog?sourcing=unsourced"), separated: true },
    { label: "פריטי מחסן שלא נספרו", onSelect: () => router.push("/catalog?sourcing=uncounted") },
  ];

  const bar = (
    <ControlBar
      start={
        <>
          {rail}
          <SearchInput value={search} onChange={setSearch} placeholder="חיפוש פריט או ספק…" aria-label="חיפוש פריט או ספק" className="min-w-48 max-w-80 flex-[1_1_224px]" />
          <Select
            value={preset}
            onChange={(v) => {
              const p = v as Preset;
              setPreset(p);
              if (p !== "custom") setRange(presetRange(p));
            }}
            aria-label="טווח תאריכים"
            options={presetOptions(preset, range)}
            className="w-[236px] shrink-0"
          />
          {preset === "custom" && (
            <span className="flex items-center gap-2">
              <DateField value={range.from} onChange={(from) => setRange((r) => ({ ...r, from }))} aria-label="מתאריך" className="w-36" />
              <span className="text-sm text-muted">עד</span>
              <DateField value={range.to} min={range.from || undefined} onChange={(to) => setRange((r) => ({ ...r, to }))} aria-label="עד תאריך" className="w-36" />
            </span>
          )}
        </>
      }
      end={
        <>
          <Menu label="עוד פעולות" items={menu} />
          <Button size="sm" icon={<Send className="h-3.5 w-3.5" strokeWidth={2.5} />} disabled={send.length === 0 || sending} onClick={() => setAskAll(true)}>
            {sending ? "שולחים…" : send.length > 0 ? `שליחת ${send.length === 1 ? "הזמנה אחת" : `${send.length} הזמנות`}` : "אין הזמנות לשליחה"}
          </Button>
        </>
      }
      chips={
        <>
          <FilterChip active={filter === "all"} onClick={() => setFilter("all")}>
            הכול
          </FilterChip>
          <FilterChip active={filter === "send"} count={whole ? toSend : undefined} onClick={() => setFilter("send")}>
            לשלוח
          </FilterChip>
          <FilterChip active={filter === "waiting"} count={whole?.waiting.length} onClick={() => setFilter("waiting")}>
            ממתינים לתשובה
          </FilterChip>
          <FilterChip active={filter === "confirmed"} count={whole?.confirmed.length} onClick={() => setFilter("confirmed")}>
            אושרו
          </FilterChip>
          <FilterChip active={filter === "unsourced"} count={whole ? (whole.unsourced?.lines.length ?? 0) : undefined} onClick={() => setFilter("unsourced")}>
            ללא ספק
          </FilterChip>
        </>
      }
      info={
        <span className="flex items-baseline gap-1.5 whitespace-nowrap">
          <span className="text-sm text-muted">הערכת עלות</span>
          <span className="nums text-lg font-bold text-ink">{report ? formatPrice(report.cost) : <SkeletonText width="4.5rem" />}</span>
          {report?.costPartial && <span className="text-xs text-muted">ומעלה</span>}
        </span>
      }
    />
  );

  const nothing = whole && whole.send.length === 0 && !whole.unsourced && whole.waiting.length === 0 && whole.confirmed.length === 0;
  const empty = send.length === 0 && !unsourced && waiting.length === 0 && confirmed.length === 0;
  const sendCount = send.length + (unsourced ? 1 : 0);

  return (
    <>
      {bar}
      {error && (
        <p className="mb-3.5 rounded-md border border-alert bg-alert-tint px-4 py-2.5 text-sm text-ink" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="mb-3.5 rounded-md border border-border bg-surface px-4 py-2.5 text-sm text-ink-soft" role="status">
          {notice}
        </p>
      )}
      {report && <SetupLine setup={setup} report={report} />}

      {!shown || !whole || (loading && !report) ? (
        <ToOrderSkeletonRegion />
      ) : nothing && report?.stock.length === 0 && whole.byEvent.length === 0 ? (
        <EmptyState
          icon={PackageSearch}
          title="אין מה להזמין בטווח הזה"
          body="הרכש נגזר מהתוכניות עצמן: אירוע שהלקוח אישר (הכפתור 'הלקוח אישר' בהפקה) ושיש לו תוכנית מצוירת מזין את הרשימה אוטומטית. אין כאן מה למלא ביד — צריך אירוע מאושר בטווח, ופריטים שאומרים מאיפה הם מגיעים."
        />
      ) : (
        <div className="flex flex-col gap-4 lg:flex-row">
          <div className="flex min-w-0 flex-1 flex-col gap-2.5">
            {empty || (filter !== "all" && !((filter === "send" && sendCount) || (filter === "waiting" && waiting.length) || (filter === "confirmed" && confirmed.length) || (filter === "unsourced" && unsourced))) ? (
              nothing ? (
                <p className="rounded-md border border-border bg-surface px-4 py-6 text-center text-sm text-muted">אין מה להזמין בטווח — כל מה שהאירועים צריכים מגיע מהמחסן.</p>
              ) : (
                <NoResults
                  title="אין כאן כלום בסינון הזה"
                  body="נסו סינון אחר, חיפוש אחר או אירוע אחר."
                  onClear={() => {
                    setFilter("all");
                    setSearch("");
                    setEventId("");
                  }}
                />
              )
            ) : (
              <>
                {(show("send") || show("unsourced")) && sendCount > 0 && (
                  <>
                    {filter !== "unsourced" && (
                      <SectionTitle count={sendCount} hint="נגזר מהתוכניות של אירועים מאושרים">
                        לשלוח
                      </SectionTitle>
                    )}
                    {show("send") && send.map((c) => <SendCardView key={c.key} card={c} onSend={() => setDraft(draftOf(c))} />)}
                    {unsourced && <UnsourcedCard card={unsourced} onPick={pick} onPickMany={pickMany} onCreated={onSuppliersChanged} />}
                  </>
                )}
                {show("waiting") && waiting.length > 0 && (
                  <>
                    <SectionTitle count={waiting.length}>ממתינים לתשובה</SectionTitle>
                    <ul className={CARD}>
                      {waiting.map((r) => (
                        <OrderRowView key={r.order.id} row={r} today={today} phone={phoneOf.get(r.order.supplierId)} onMark={mark} onExpense={onExpense} />
                      ))}
                    </ul>
                  </>
                )}
                {show("confirmed") && confirmed.length > 0 && (
                  <>
                    <SectionTitle count={confirmed.length}>אושרו</SectionTitle>
                    <ul className={CARD}>
                      {confirmed.map((r) => (
                        <OrderRowView key={r.order.id} row={r} today={today} phone={phoneOf.get(r.order.supplierId)} onMark={mark} onExpense={onExpense} />
                      ))}
                    </ul>
                  </>
                )}
              </>
            )}
          </div>
          <EventsAside progress={whole.byEvent} selected={eventId} onSelect={setEventId} stock={report?.stock ?? []} />
        </div>
      )}

      <ConfirmDialog
        open={askAll}
        tone="neutral"
        icon={Send}
        title={`לשלוח ${send.length === 1 ? "הזמנה אחת" : `${send.length} הזמנות`}?`}
        facts={`${send.map((c) => c.supplierName).join(" · ")} — ${formatPrice(send.reduce((s, c) => s + c.cost, 0))}`}
        body="כל הזמנה יוצאת בכמויות שנגזרו מהתוכניות, בלי הערה. ספק עם חשבון ב-Eve מקבל אותה לתיבה שלו; לשאר — העבירו בוואטסאפ וסמנו כשהם עונים. כדי לתקן כמות או להוסיף הערה, שלחו כל ספק מהכרטיס שלו."
        confirmLabel="שליחה"
        confirmIcon={Send}
        wide
        onConfirm={() => void sendAll()}
        onClose={() => setAskAll(false)}
      />

      {draft && (
        <OrderDrawer
          draft={draft}
          onSent={(text) => {
            setNotice(text);
            void reloadOrders().catch(() => {});
          }}
          onClose={() => setDraft(null)}
        />
      )}
    </>
  );
}

// ── Pending ────────────────────────────────────────────────────────────────────────────────────

function CardSkeleton() {
  return (
    <div className={CARD} aria-hidden data-card-skeleton>
      <div className="flex items-center gap-3 border-b border-border px-4 py-2.5">
        <span className="text-[15px] font-bold">
          <SkeletonText width="7rem" />
        </span>
        <span className="text-[13px]">
          <SkeletonText width="5rem" />
        </span>
        <span className="ms-auto text-sm font-bold">
          <SkeletonText width="4rem" />
        </span>
        <Skeleton className="h-9 w-32 rounded-pill" />
      </div>
      {["55%", "40%", "48%"].map((w, i) => (
        <div key={i} className={`${ROW} px-4 py-[7px] text-sm`}>
          <SkeletonText width={w} />
        </div>
      ))}
    </div>
  );
}

function ToOrderSkeletonRegion() {
  return (
    <div className="flex flex-col gap-4 lg:flex-row" aria-busy="true">
      <div className="flex min-w-0 flex-1 flex-col gap-2.5">
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton />
      </div>
      <div className="w-full shrink-0 self-start rounded-md border border-border bg-surface px-4 py-3.5 lg:w-[300px]" aria-hidden>
        <SkeletonText width="40%" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="mt-3 text-sm">
            <SkeletonText width="85%" />
          </div>
        ))}
      </div>
    </div>
  );
}

const noop = () => {};

/** The tab before anything is read: the bar with its controls drawn, the counts and the cost as bars,
 *  the cards and the side list as skeletons. /suppliers' loading.tsx draws it. */
export function ToOrderPending({ rail }: { rail: ReactNode }) {
  const range = presetRange("next30");
  return (
    <>
      <ControlBar
        start={
          <>
            {rail}
            <SearchInput value="" onChange={noop} placeholder="חיפוש פריט או ספק…" aria-label="חיפוש פריט או ספק" className="min-w-48 max-w-80 flex-[1_1_224px]" />
            <Select value="next30" onChange={noop} aria-label="טווח תאריכים" options={presetOptions("next30", range)} className="w-[236px] shrink-0" disabled />
          </>
        }
        end={
          <Button size="sm" icon={<Send className="h-3.5 w-3.5" strokeWidth={2.5} />} disabled>
            שליחת הזמנות
          </Button>
        }
        chips={
          <FilterChip active onClick={noop}>
            הכול
          </FilterChip>
        }
        info={
          <span className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="text-sm text-muted">הערכת עלות</span>
            <span className="text-lg font-bold">
              <SkeletonText width="4.5rem" />
            </span>
          </span>
        }
      />
      <ToOrderSkeletonRegion />
    </>
  );
}

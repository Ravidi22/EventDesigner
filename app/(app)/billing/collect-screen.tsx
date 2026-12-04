"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BellRing, Check, ChevronLeft, FilePlus, FileSignature, Plus, ReceiptText, TriangleAlert, Wallet } from "lucide-react";
import type { Collections } from "@/lib/billing/actions";
import { cashFlow, collectRows, NEXT_LABEL, paymentReminder, type ChainStep, type CollectRow, type NextStep } from "@/lib/billing/collect";
import { formatPrice } from "@/lib/catalog/format";
import { Button } from "@/components/button";
import { ControlBar, FilterChip } from "@/components/control-bar";
import { EmptyState, NoResults } from "@/components/empty-state";
import { Menu, type MenuItem } from "@/components/menu";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { SearchInput } from "@/components/search-input";
import { Select } from "@/components/select";
import { Skeleton, SkeletonText } from "@/components/skeleton";
import { useResolved } from "@/components/use-resolved";
import { BillingRail } from "./billing-rail";
import { NewDocumentDialog, useBillingAction, type BillingVerb } from "./billing-action";

// לגבייה — the board's 4a, /billing's first tab: one row per event that owes the studio, its
// document chain, how much is paid, the next amount and its day, and ONE button that issues the next
// document in the chain (lib/billing/collect.ts decides which). Beside it the expected cash flow:
// the clients' installments against the supplier orders and expenses still open.

type Filter = "all" | "late" | "upcoming" | "issue";
type Sort = "due" | "amount" | "event";
const SORT_LABEL: Record<Sort, string> = { due: "לפי מועד", amount: "לפי סכום", event: "לפי אירוע" };

const shortDay = (iso: string) => `${Number(iso.slice(8, 10))}.${Number(iso.slice(5, 7))}`;
const monthName = (m: string) => new Date(`${m}-01T12:00:00`).toLocaleDateString("he-IL", { month: "long" });

/** "היום" / "מחר" / "בעוד 4 ימים" / "יומיים" (late) — a day said relative to today. */
function relative(days: number): string {
  if (days === 0) return "היום";
  if (days === 1) return "מחר";
  if (days > 1) return `בעוד ${days} ימים`;
  const d = -days;
  return d === 1 ? "אתמול" : d === 2 ? "יומיים" : `${d} ימים`;
}

const VERB_OF: Record<NextStep, BillingVerb | null> = { order: "order", request: "request", payment: "payment", reminder: null };
const ICON_OF = { order: FileSignature, request: FilePlus, payment: Wallet, reminder: BellRing } as const;

function Chain({ steps }: { steps: ChainStep[] }) {
  return (
    <div className="mt-1.5 flex items-center gap-[3px] whitespace-nowrap text-xs">
      {steps.map((s, i) => (
        <span key={s.key} className="inline-flex items-center gap-[3px]">
          {i > 0 && <ChevronLeft className="h-2.5 w-2.5 shrink-0 text-faint" strokeWidth={2} aria-hidden />}
          {s.count ? (
            <span className="rounded-[6px] border border-accent-line px-[7px] py-px font-semibold text-accent-hover">
              {s.label} <span className="nums">{s.count}</span>
            </span>
          ) : s.done ? (
            <span className="inline-flex items-center gap-[3px] rounded-[6px] bg-accent-wash px-[7px] py-0.5 font-semibold text-accent-deep">
              <Check className="h-[11px] w-[11px]" strokeWidth={2.5} />
              {s.label}
            </span>
          ) : (
            <span className="rounded-[6px] border border-dashed border-faint px-[7px] py-px font-semibold text-muted">{s.label}</span>
          )}
        </span>
      ))}
    </div>
  );
}

function RowView({ row, today, onVerb }: { row: CollectRow; today: string; onVerb: (v: BillingVerb) => void }) {
  const router = useRouter();
  const e = row.event;
  const share = row.total > 0 ? Math.min(100, Math.round((row.paid / row.total) * 100)) : 0;
  const Icon = ICON_OF[row.next];
  const verb = VERB_OF[row.next];
  // wa.me wants the number international, digits only: 050-1234567 → 972501234567.
  const wa = (e.phone ?? "").replace(/\D/g, "").replace(/^0/, "972");
  const more: MenuItem[] = [
    { label: "רישום תשלום", icon: Wallet, onSelect: () => onVerb("payment") },
    { label: "דרישת תשלום", icon: FilePlus, onSelect: () => onVerb("request") },
    { label: "חשבונית מס לתשלום", icon: ReceiptText, onSelect: () => onVerb("invoice") },
    { label: "פתיחת האירוע", onSelect: () => router.push(`/dashboard?event=${e.id}`), separated: true },
  ];
  return (
    <li className="grid grid-cols-1 items-center gap-x-3 gap-y-2 rounded-md border border-border bg-surface px-4 py-3 md:grid-cols-[minmax(0,1fr)_140px_120px_auto]">
      <div className="min-w-0">
        <Link href={`/dashboard?event=${e.id}`} className="text-sm font-bold text-ink hover:text-accent-hover">
          {e.clientName}
        </Link>
        <div className="nums text-xs text-muted">{e.date ? `אירוע ${shortDay(e.date)} · ${relativeEvent(e.date, today)}` : "בלי תאריך"}</div>
        <Chain steps={row.chain} />
      </div>
      <div>
        <div className="flex h-[5px] overflow-hidden rounded-pill bg-bg" aria-hidden>
          <span className="bg-accent" style={{ width: `${share}%` }} />
        </div>
        <div className="nums mt-[5px] text-xs text-muted">
          שולם {formatPrice(row.paid)} מתוך {formatPrice(row.total)}
        </div>
      </div>
      <div>
        <div className="nums text-[15px] font-bold text-ink">{formatPrice(row.due?.amount ?? row.outstanding)}</div>
        {row.due && (
          <div className={"nums flex items-center gap-1 text-xs " + (row.due.late ? "font-semibold text-alert-ink" : "text-muted")}>
            {row.due.late && <TriangleAlert className="h-3 w-3" strokeWidth={2.25} />}
            מועד {shortDay(row.due.date)}
            {row.due.days !== 0 || row.due.late ? ` · ${relative(row.due.days)}` : " · היום"}
          </div>
        )}
      </div>
      <div className="flex items-center gap-1">
      {verb ? (
        <Button size="sm" variant="outline" onClick={() => onVerb(verb)} className="flex-1">
          <Icon className="h-3.5 w-3.5" strokeWidth={2} />
          {NEXT_LABEL[row.next]}
        </Button>
      ) : (
        <a
          href={`https://wa.me/${wa}?text=${encodeURIComponent(paymentReminder(row))}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-9 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-pill border-[1.5px] border-accent-line px-4 text-[13px] font-bold text-accent transition-all hover:bg-accent-tint"
        >
          <Icon className="h-3.5 w-3.5" strokeWidth={2} />
          {NEXT_LABEL[row.next]}
        </a>
      )}
      <Menu label={`עוד מסמכים ל${e.clientName}`} items={more} />
      </div>
    </li>
  );
}

/** The event's own day, said from today: "בעוד 4 ימים", or "התקיים" once it is behind us. */
function relativeEvent(date: string, today: string): string {
  const at = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  const days = Math.round((at(date) - at(today)) / 86_400_000);
  return days < 0 ? "התקיים" : relative(days);
}

function Section({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <>
      <h2 className="flex items-baseline gap-2 pt-1.5 text-[13px] font-bold text-muted first:pt-0">
        {title} <span className="nums font-semibold">{count}</span>
      </h2>
      <ul className="flex flex-col gap-2">{children}</ul>
    </>
  );
}

export function CollectScreen({ data }: { data: Collections | Promise<Collections> }) {
  const router = useRouter();
  const { value, error, retry } = useResolved(data);
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("due");
  const [search, setSearch] = useState("");
  const [newDoc, setNewDoc] = useState(false);
  const action = useBillingAction();

  const rows = useMemo(() => (value ? collectRows(value.events, value.today) : null), [value]);
  const flow = useMemo(() => (value ? cashFlow(value.events, value.outflows, value.today) : null), [value]);

  const q = search.trim().toLowerCase();
  const shown = (rows ?? [])
    .filter((r) => !q || r.event.clientName.toLowerCase().includes(q))
    .filter((r) => filter === "all" || (filter === "late" ? r.state === "late" : filter === "upcoming" ? r.state !== "late" : r.toIssue))
    .sort((a, b) => (sort === "amount" ? b.outstanding - a.outstanding : sort === "event" ? (a.event.date || "9999").localeCompare(b.event.date || "9999") : 0));
  const late = shown.filter((r) => r.state === "late");
  const upcoming = shown.filter((r) => r.state === "upcoming");
  const unordered = shown.filter((r) => r.state === "unordered");
  const totalOpen = (rows ?? []).reduce((n, r) => n + r.outstanding, 0);
  const totalLate = (rows ?? []).reduce((n, r) => n + r.overdue, 0);
  const count = (f: Filter) => (rows ? rows.filter((r) => (f === "late" ? r.state === "late" : f === "upcoming" ? r.state !== "late" : r.toIssue)).length : undefined);

  const bar = (
    <ControlBar
      start={
        <>
          <BillingRail tab="collect" count={rows?.length} />
          <SearchInput value={search} onChange={setSearch} placeholder="חיפוש לקוח…" aria-label="חיפוש לקוח" className="min-w-48 max-w-80 flex-[1_1_224px]" />
        </>
      }
      end={
        <>
          <Menu label="עוד פעולות" items={[{ label: "יומן חודשי וייצוא לרואה החשבון", onSelect: () => router.push("/billing?tab=ledger") }]} />
          <Button size="sm" icon={<Plus className="h-3.5 w-3.5" strokeWidth={2.5} />} onClick={() => setNewDoc(true)} disabled={!value}>
            מסמך חדש
          </Button>
        </>
      }
      chips={
        <>
          <FilterChip active={filter === "all"} count={rows?.length} onClick={() => setFilter("all")}>
            הכול
          </FilterChip>
          <FilterChip active={filter === "late"} count={count("late")} onClick={() => setFilter("late")}>
            <TriangleAlert className="h-3.5 w-3.5" strokeWidth={2} />
            באיחור
          </FilterChip>
          <FilterChip active={filter === "upcoming"} count={count("upcoming")} onClick={() => setFilter("upcoming")}>
            לקראת מועד
          </FilterChip>
          <FilterChip active={filter === "issue"} count={count("issue")} onClick={() => setFilter("issue")}>
            ממתין להפקת מסמך
          </FilterChip>
        </>
      }
      info={
        <>
          <span className="nums flex gap-1.5 whitespace-nowrap text-sm text-ink-soft">
            <span>פתוח לגבייה</span>
            <b className="text-ink">{rows ? formatPrice(totalOpen) : <SkeletonText width="4rem" />}</b>
            {totalLate > 0 && (
              <>
                <span className="text-faint" aria-hidden>
                  ·
                </span>
                <span>באיחור</span>
                <b className="text-alert-ink">{formatPrice(totalLate)}</b>
              </>
            )}
          </span>
          <Select value={sort} onChange={(v) => setSort(v as Sort)} aria-label="מיון" options={(Object.keys(SORT_LABEL) as Sort[]).map((s) => ({ value: s, label: SORT_LABEL[s] }))} className="w-36 shrink-0" />
        </>
      }
    />
  );

  return (
    <div className={PAGE_GUTTER} aria-busy={!value && !error}>
      {bar}
      {error && (
        <p role="alert" className="mb-4 flex items-center gap-3 rounded-md border border-alert bg-alert-tint px-4 py-2.5 text-sm text-ink">
          לא ניתן לטעון את הגבייה
          <Button variant="outline" size="sm" className="ms-auto" onClick={retry}>
            נסו שוב
          </Button>
        </p>
      )}
      {action.error && (
        <p role="alert" className="mb-4 rounded-md border border-alert bg-alert-tint px-4 py-2.5 text-sm text-ink">
          {action.error}
        </p>
      )}

      {!rows || !flow ? (
        !error && <CollectSkeleton />
      ) : (
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
          <div className="flex min-w-0 flex-1 flex-col gap-2.5">
            {rows.length === 0 ? (
              <EmptyState icon={Wallet} title="אין כרגע מה לגבות" body="כל אירוע שהלקוח אישר מופיע כאן עד שהוא משולם במלואו: ההזמנה, דרישות התשלום והקבלות שלו, ומה הצעד הבא." />
            ) : shown.length === 0 ? (
              <NoResults
                title="אין כאן כלום בסינון הזה"
                body="נסו סינון אחר או חיפוש אחר."
                onClear={() => {
                  setFilter("all");
                  setSearch("");
                }}
              />
            ) : (
              <>
                {late.length > 0 && (
                  <Section title="באיחור" count={late.length}>
                    {late.map((r) => (
                      <RowView key={r.event.id} row={r} today={value!.today} onVerb={(v) => action.open(r.event.id, v)} />
                    ))}
                  </Section>
                )}
                {upcoming.length > 0 && (
                  <Section title="לקראת מועד" count={upcoming.length}>
                    {upcoming.map((r) => (
                      <RowView key={r.event.id} row={r} today={value!.today} onVerb={(v) => action.open(r.event.id, v)} />
                    ))}
                  </Section>
                )}
                {unordered.length > 0 && (
                  <Section title="אושרו, עוד בלי הזמנה" count={unordered.length}>
                    {unordered.map((r) => (
                      <RowView key={r.event.id} row={r} today={value!.today} onVerb={(v) => action.open(r.event.id, v)} />
                    ))}
                  </Section>
                )}
              </>
            )}
          </div>
          <FlowAside flow={flow} />
        </div>
      )}

      <NewDocumentDialog
        open={newDoc}
        events={(value?.events ?? []).map((e) => ({ id: e.id, label: e.date ? `${e.clientName} · ${shortDay(e.date)}` : e.clientName }))}
        onClose={() => setNewDoc(false)}
        onPick={action.open}
      />
      {action.node}
      {!value && !error && (
        <span className="sr-only" role="status">
          טוען את הגבייה…
        </span>
      )}
    </div>
  );
}

/** תזרים צפוי: the coming four months, in from the clients against out to the suppliers. */
function FlowAside({ flow }: { flow: ReturnType<typeof cashFlow> }) {
  const max = Math.max(1, ...flow.months.map((m) => Math.max(m.incoming, m.outgoing)));
  return (
    <aside className="w-full shrink-0 self-start rounded-md border border-border bg-surface lg:sticky lg:top-0 lg:w-[300px]">
      <div className="px-[18px] pb-2 pt-3.5">
        <h3 className="text-[15px] font-bold text-ink">תזרים צפוי</h3>
        <p className="mt-0.5 text-xs text-muted">{flow.months.length} החודשים הקרובים</p>
      </div>
      <div className="flex gap-3.5 px-[18px] pb-2 text-xs text-ink-soft">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[3px] bg-accent" />
          נכנס מלקוחות
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[3px] bg-indigo-300" />
          יוצא לספקים
        </span>
      </div>
      <ul>
        {flow.months.map((m) => {
          const net = m.incoming - m.outgoing;
          return (
            <li key={m.month} className="border-t border-border-soft px-[18px] py-2.5">
              <div className="flex items-baseline">
                <span className="text-sm font-bold text-ink">{monthName(m.month)}</span>
                {/* The sign reads left of the figure: an LTR span — inside a wrapper, since a logical margin
                    on the LTR span itself would push the wrong way. */}
                <span className="ms-auto">
                  <span className={"nums text-sm font-bold " + (net < 0 ? "text-alert-ink" : "text-ink")} dir="ltr">
                    {net >= 0 ? "+" : "−"}
                    {formatPrice(Math.abs(net))}
                  </span>
                </span>
              </div>
              {[
                { v: m.incoming, c: "bg-accent", label: "נכנס" },
                { v: m.outgoing, c: "bg-indigo-300", label: "יוצא" },
              ].map((b) => (
                <div key={b.label} className="mt-1 flex items-center gap-2 first-of-type:mt-1.5">
                  <span className="flex-1" aria-hidden>
                    <span className={`block h-2 rounded-pill ${b.c}`} style={{ width: `${Math.max(b.v > 0 ? 2 : 0, Math.round((b.v / max) * 100))}%` }} />
                  </span>
                  <span className="nums w-16 shrink-0 text-xs text-ink-soft" aria-label={`${b.label} ${formatPrice(b.v)}`}>
                    {formatPrice(b.v)}
                  </span>
                </div>
              ))}
              {m.overdue > 0 && <p className="nums mt-1 text-xs font-semibold text-alert-ink">כולל {formatPrice(m.overdue)} באיחור</p>}
            </li>
          );
        })}
      </ul>
      <p className="border-t border-border px-[18px] pb-3.5 pt-2.5 text-xs leading-normal text-muted">
        נכנס: לפי מועדי התשלום של כל אירוע. יוצא: הזמנות לספקים והוצאות שעוד לא שולמו.
        {flow.pending.events > 0 && ` לא כולל ${flow.pending.events} הצעות שעוד לא אושרו (${formatPrice(flow.pending.total)}).`}
      </p>
    </aside>
  );
}

function CollectSkeleton() {
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start" aria-hidden>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_140px_120px_160px] items-center gap-3 rounded-md border border-border bg-surface px-4 py-3" data-row-skeleton>
            <div>
              <div className="text-sm font-bold">
                <SkeletonText width="8rem" />
              </div>
              <div className="text-xs">
                <SkeletonText width="6rem" />
              </div>
              <Skeleton className="mt-1.5 h-5 w-56 rounded-[6px]" />
            </div>
            <SkeletonText width="100%" />
            <SkeletonText width="5rem" />
            <Skeleton className="h-9 w-full rounded-pill" />
          </div>
        ))}
      </div>
      <div className="h-80 w-full shrink-0 rounded-md border border-border bg-surface lg:w-[300px]" />
    </div>
  );
}

/** /billing's loading view: the bar and the skeleton. */
export function CollectPending() {
  return (
    <div className={PAGE_GUTTER} inert aria-busy="true">
      <ControlBar
        start={
          <>
            <BillingRail tab="collect" />
            <SearchInput value="" onChange={() => {}} placeholder="חיפוש לקוח…" aria-label="חיפוש לקוח" className="min-w-48 max-w-80 flex-[1_1_224px]" />
          </>
        }
        end={
          <Button size="sm" icon={<Plus className="h-3.5 w-3.5" strokeWidth={2.5} />} disabled>
            מסמך חדש
          </Button>
        }
        chips={
          <FilterChip active onClick={() => {}}>
            הכול
          </FilterChip>
        }
      />
      <CollectSkeleton />
      <span className="sr-only">טוען את הגבייה…</span>
    </div>
  );
}

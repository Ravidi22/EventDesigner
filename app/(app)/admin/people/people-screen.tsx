"use client";
// אנשים (EVE-41, the People board): everyone with an account, clients included. A row's "…" holds
// what Eve's team can do for that person: send the verification mail again (only while unverified),
// view their business as its owner sees it (read-only), disable the account, or restore it (restoring
// asks nothing — it takes nothing away).
import { useEffect, useRef, useState, useTransition } from "react";
import { Ban, Eye, MailCheck, RotateCcw } from "lucide-react";
import { Menu, type MenuItem } from "@/components/menu";
import { SearchInput } from "@/components/search-input";
import { StatusChip } from "@/components/status-chip";
import { fetchPeople, resendVerification, restorePerson, startView } from "@/lib/admin/actions";
import { LIST_CAP, ROLE_WORD, daysWaiting, lastSeenLabel, shortDate, type PeopleFilter, type PeopleWho } from "@/lib/admin/rules";
import type { PersonRow } from "@/lib/admin/types";
import { AdminTabs, FilterGroup } from "../admin-frame";
import { DisableDialog, type DisableTarget } from "../disable-dialog";

const WHO: readonly (readonly [PeopleWho, string])[] = [
  ["all", "כולם"],
  ["studio", "צוותי עסקים"],
  ["client", "לקוחות"],
  ["unverified", "לא אימתו מייל"],
  ["disabled", "מושבתים"],
];

function urlOf(f: PeopleFilter): string {
  const q = new URLSearchParams();
  if (f.who !== "all") q.set("who", f.who);
  if (f.search) q.set("q", f.search);
  const s = q.toString();
  return s ? `/admin/people?${s}` : "/admin/people";
}

function Verification({ p }: { p: PersonRow }) {
  if (p.invited) return <StatusChip tone="warn">הזמנה ממתינה</StatusChip>;
  if (!p.verified) {
    const days = daysWaiting(p.signedUpAt);
    return <StatusChip tone="warn">{days === 0 ? "בהמתנה מהיום" : days === 1 ? "בהמתנה יום אחד" : `בהמתנה ${days} ימים`}</StatusChip>;
  }
  return <StatusChip tone="success">{p.google ? "Google" : "אומת"}</StatusChip>;
}

// The row's "…". Its own component so the list's render only hands over callbacks: building the
// items calls nothing that touches the screen's request counter.
function RowMenu({ p, onResend, onView, onRestore, onDisable }: { p: PersonRow; onResend: () => void; onView: () => void; onRestore: () => void; onDisable: () => void }) {
  const items: MenuItem[] = [];
  if (!p.verified && !p.invited && !p.disabledAt) items.push({ label: "שליחת מייל אימות מחדש", icon: MailCheck, onSelect: onResend });
  // Studio people only: a client has no business to view. The business is shown as its OWNER sees it.
  if (p.kind === "studio" && p.business && !p.isSelf) items.push({ label: "צפייה כעסק של החשבון", icon: Eye, onSelect: onView });
  // Never your own account; never another operator's (they are managed in OPERATOR_EMAILS), though
  // one disabled before that rule is still restored here.
  if (!p.isSelf && p.disabledAt) items.push({ label: "החזרת החשבון", icon: RotateCcw, separated: items.length > 0, onSelect: onRestore });
  else if (!p.isSelf && !p.isOperator) items.push({ label: "השבתת החשבון", icon: Ban, danger: true, separated: items.length > 0, onSelect: onDisable });
  if (items.length === 0) return null;
  return <Menu label={`אפשרויות ל${p.name || p.email}`} items={items} fixed />;
}

export function PeopleScreen({ initialFilter, initial }: { initialFilter: PeopleFilter; initial: PersonRow[] }) {
  const [filter, setFilter] = useState(initialFilter);
  const [typed, setTyped] = useState(initialFilter.search);
  const [rows, setRows] = useState(initial);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const [asking, setAsking] = useState<DisableTarget | null>(null);
  const [status, setStatus] = useState<{ text: string; alert: boolean } | null>(null);
  const seq = useRef(0);

  const load = (next: PeopleFilter) => {
    const mine = ++seq.current;
    window.history.replaceState(null, "", urlOf(next));
    startTransition(async () => {
      try {
        const list = await fetchPeople(next);
        if (mine !== seq.current) return;
        setRows(list);
        setFailed(false);
      } catch {
        if (mine === seq.current) setFailed(true);
      }
    });
  };

  const change = (patch: Partial<PeopleFilter>) => {
    const next = { ...filter, ...patch };
    setFilter(next);
    load(next);
  };

  useEffect(() => {
    if (typed.trim() === filter.search) return;
    const t = setTimeout(() => change({ search: typed.trim() }), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the typed text starts a search; `change` reads the newest filter when it runs
  }, [typed]);

  const say = (text: string, alert = false) => setStatus({ text, alert });

  // On success the action redirects into the business; only a refusal comes back.
  const view = async (p: PersonRow) => {
    if (!p.business) return;
    setStatus(null);
    try {
      const r = await startView({ id: p.business.id });
      if (r && "error" in r) say(r.error, true);
    } catch {
      say("לא ניתן לפתוח צפייה כרגע. נסו שוב.", true);
    }
  };

  const act = async (work: () => Promise<{ ok: true } | { error: string }>, done: string) => {
    setStatus(null);
    try {
      const r = await work();
      if ("error" in r) say(r.error, true);
      else say(done);
    } catch {
      say("לא ניתן לבצע כרגע. נסו שוב.", true);
    }
    load(filter);
  };

  return (
    <>
      <AdminTabs active="people">
        <SearchInput value={typed} onChange={setTyped} placeholder="חיפוש שם, אימייל או עסק" aria-label="חיפוש אנשים" className="min-w-64 max-w-[420px] flex-1" />
        <FilterGroup label="מי" value={filter.who} options={WHO} onChange={(v) => change({ who: v })} />
      </AdminTabs>

      {status && (
        <p role={status.alert ? "alert" : "status"} className={`text-[13px] font-medium ${status.alert ? "text-alert-ink" : "text-ink-soft"}`}>
          {status.text}
        </p>
      )}
      {failed && (
        <p role="alert" className="text-[13px] font-medium text-alert-ink">
          לא ניתן לקרוא את הרשימה כרגע. נסו שוב.
        </p>
      )}

      <div className={`overflow-x-auto rounded-lg border border-border bg-surface transition-opacity ${pending ? "opacity-60" : ""}`} aria-busy={pending}>
        <table className="nums w-full min-w-[960px] border-separate border-spacing-0 text-sm">
          <thead>
            <tr className="text-[13px] text-ink-soft">
              {["שם", "אימייל", "עסק", "הרשמה", "אימות מייל", "פעילות אחרונה"].map((h) => (
                <th key={h} scope="col" className="border-b border-border bg-inset px-3.5 py-3 text-start font-semibold">
                  {h}
                </th>
              ))}
              <th scope="col" className="w-12 border-b border-border bg-inset px-3.5 py-3">
                <span className="sr-only">פעולות</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className="hover:bg-inset [&>*]:border-b [&>*]:border-border-soft last:[&>*]:border-0">
                <th scope="row" className="px-3.5 py-3 text-start font-semibold text-ink">
                  {p.name || <span className="font-normal text-muted">ללא שם</span>}
                </th>
                <td dir="ltr" className="px-3.5 py-3 text-end text-ink-soft">
                  {p.email}
                </td>
                <td className="px-3.5 py-3">
                  {p.kind === "client" ? (
                    <span className="text-ink-soft">לקוח/ה · {p.clientEvents === 1 ? "אירוע אחד" : `${p.clientEvents} אירועים`}</span>
                  ) : p.business ? (
                    `${p.business.name} · ${p.role ? ROLE_WORD[p.role] : ""}`
                  ) : (
                    <span className="text-muted">עדיין אין עסק</span>
                  )}
                </td>
                <td className="px-3.5 py-3">{shortDate(p.signedUpAt)}</td>
                <td className="px-3.5 py-3">
                  <Verification p={p} />
                </td>
                <td className={`px-3.5 py-3 ${p.lastSeenAt || p.disabledAt ? "" : "text-muted"}`}>
                  {p.disabledAt ? (
                    <>
                      <StatusChip tone="alert">מושבת · {shortDate(p.disabledAt)}</StatusChip>
                      {p.disabledReason && <div className="mt-1 max-w-48 text-[12px] text-muted">{p.disabledReason}</div>}
                    </>
                  ) : (
                    lastSeenLabel(p.lastSeenAt)
                  )}
                </td>
                <td className="px-3.5 py-3">
                  <RowMenu
                    p={p}
                    onResend={() => void act(() => resendVerification({ userId: p.id }), `מייל האימות נשלח שוב אל ${p.email}.`)}
                    onView={() => void view(p)}
                    onRestore={() => void act(() => restorePerson({ userId: p.id }), `החשבון של ${p.name || p.email} הוחזר.`)}
                    onDisable={() => setAsking({ kind: "person", person: p })}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="px-4 py-6 text-center text-[13px] text-ink-soft">אין אנשים שמתאימים לסינון הזה.</p>}
      </div>
      <p className="text-[13px] text-ink-soft">
        {rows.length >= LIST_CAP && `מוצגים ${LIST_CAP} האחרונים שנרשמו. אפשר לצמצם בחיפוש או בסינון. `}
        אדם מושבת מקבל בתפריט &quot;החזרת החשבון&quot; במקום &quot;השבתת החשבון&quot;. הסיבה להשבתה נשמרת רק כאן.
      </p>

      <DisableDialog
        target={asking}
        onClose={() => setAsking(null)}
        onDone={({ error }) => {
          say(error ?? "החשבון הושבת.", !!error);
          load(filter);
        }}
      />
    </>
  );
}

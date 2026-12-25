"use client";
// עסקים (EVE-41, the Main board): every business with its owner, sign-up, last seen, halls drawn,
// events, catalog and a state chip. One quiet sentence above the table counts the filter — no
// hero-metric cards. A business's name opens its drawer (./business-drawer.tsx).
import { useEffect, useRef, useState, useTransition } from "react";
import { SearchInput } from "@/components/search-input";
import { StatusChip } from "@/components/status-chip";
import { fetchBusinesses } from "@/lib/admin/actions";
import { KIND_WORD, LIST_CAP, STATE_LABEL, STATE_TONE, drawsHalls, lastSeenLabel, shortDate, summaryLine, type BusinessFilter, type Since } from "@/lib/admin/rules";
import type { BusinessesView } from "@/lib/admin/types";
import type { OrgKind } from "@/lib/auth/kinds";
import { AdminTabs, FilterGroup } from "./admin-frame";
import { BusinessDrawer } from "./business-drawer";

const KINDS: readonly (readonly ["all" | OrgKind, string])[] = [
  ["all", "הכל"],
  ["studio", "מעצבים"],
  ["supplier", "ספקים"],
  ["venue", "אולמות"],
];
const PERIODS: readonly (readonly [Since, string])[] = [
  ["week", "נרשמו השבוע"],
  ["month", "החודש"],
  ["ever", "מאז ומעולם"],
];

/** The filter as the address bar carries it, so a link opens the same list. */
function urlOf(f: BusinessFilter): string {
  const q = new URLSearchParams();
  if (f.since !== "week") q.set("since", f.since);
  if (f.kind) q.set("kind", f.kind);
  if (f.search) q.set("q", f.search);
  const s = q.toString();
  return s ? `/admin?${s}` : "/admin";
}

export function BusinessesScreen({ initialFilter, initial }: { initialFilter: BusinessFilter; initial: BusinessesView }) {
  const [filter, setFilter] = useState(initialFilter);
  const [typed, setTyped] = useState(initialFilter.search);
  const [data, setData] = useState(initial);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState<string | null>(null);
  // An answer for a filter that has since changed arrives late: drop it.
  const seq = useRef(0);

  const load = (next: BusinessFilter) => {
    const mine = ++seq.current;
    window.history.replaceState(null, "", urlOf(next));
    startTransition(async () => {
      try {
        const view = await fetchBusinesses(next);
        if (mine !== seq.current) return;
        setData(view);
        setFailed(false);
      } catch {
        if (mine === seq.current) setFailed(true);
      }
    });
  };

  const change = (patch: Partial<BusinessFilter>) => {
    const next = { ...filter, ...patch };
    setFilter(next);
    load(next);
  };

  // The search waits for a pause in the typing (250 ms) before it asks.
  useEffect(() => {
    if (typed.trim() === filter.search) return;
    const t = setTimeout(() => change({ search: typed.trim() }), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the typed text starts a search; `change` reads the newest filter when it runs
  }, [typed]);

  const reload = () => load(filter);

  return (
    <>
      <AdminTabs active="businesses">
        <SearchInput value={typed} onChange={setTyped} placeholder="חיפוש עסק, בעלים או אימייל" aria-label="חיפוש עסקים" className="min-w-64 max-w-[420px] flex-1" />
        <FilterGroup label="סוג עסק" value={filter.kind ?? "all"} options={KINDS} onChange={(v) => change({ kind: v === "all" ? null : v })} />
        <FilterGroup label="נרשמו" value={filter.since} options={PERIODS} onChange={(v) => change({ since: v })} />
      </AdminTabs>

      <p className="nums text-sm text-ink-soft" aria-live="polite">
        {summaryLine(filter.since, data.summary)}
      </p>

      {failed && (
        <p role="alert" className="text-[13px] font-medium text-alert-ink">
          לא ניתן לקרוא את הרשימה כרגע. נסו שוב.
        </p>
      )}

      <div className={`overflow-x-auto rounded-lg border border-border bg-surface transition-opacity ${pending ? "opacity-60" : ""}`} aria-busy={pending}>
        <table className="nums w-full min-w-[980px] border-separate border-spacing-0 text-sm">
          <thead>
            <tr className="text-start text-[13px] font-semibold text-ink-soft">
              {["עסק", "בעלים", "הרשמה", "פעילות אחרונה", "אולמות משורטטים", "אירועים", "קטלוג", "מצב"].map((h) => (
                <th key={h} scope="col" className="border-b border-border bg-inset px-3.5 py-3 text-start font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((b) => {
              const halls = drawsHalls(b.kind);
              return (
                <tr key={b.id} className="hover:bg-inset [&>*]:border-b [&>*]:border-border-soft last:[&>*]:border-0">
                  <th scope="row" className="px-3.5 py-3 text-start font-normal">
                    <button type="button" onClick={() => setOpen(b.id)} className="text-start font-semibold text-ink hover:text-accent hover:underline">
                      {b.name}
                    </button>
                    <div className="text-[13px] text-muted">{KIND_WORD[b.kind]}</div>
                  </th>
                  <td className="px-3.5 py-3">
                    {b.owner ? (
                      <>
                        {b.owner.name || "ללא שם"}
                        <div dir="ltr" className="text-end text-[13px] text-muted">
                          {b.owner.email}
                        </div>
                      </>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                  <td className="px-3.5 py-3">{shortDate(b.signedUpAt)}</td>
                  <td className={`px-3.5 py-3 ${b.lastSeenAt ? "" : "text-muted"}`}>{lastSeenLabel(b.lastSeenAt)}</td>
                  <td className="px-3.5 py-3">
                    {!halls ? <span className="text-muted">—</span> : b.hallsDrawn === 0 ? <span className="font-semibold text-warn-ink">0</span> : b.hallsDrawn}
                  </td>
                  <td className="px-3.5 py-3">{halls ? b.events : <span className="text-muted">—</span>}</td>
                  <td className="px-3.5 py-3">{b.products}</td>
                  <td className="px-3.5 py-3">
                    <StatusChip tone={STATE_TONE[b.state]}>{STATE_LABEL[b.state]}</StatusChip>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {data.rows.length === 0 && <p className="px-4 py-6 text-center text-[13px] text-ink-soft">אין עסקים שמתאימים לסינון הזה.</p>}
      </div>
      <p className="text-[13px] text-ink-soft">
        {data.capped && `מוצגים ${LIST_CAP} העסקים האחרונים שנרשמו. אפשר לצמצם בחיפוש או בסינון. `}
        לחיצה על שם עסק פותחת את פרטיו. &quot;פעילות אחרונה&quot; מתעדכנת בכל כניסה, ופעם ביום לכל מכשיר מחובר.
      </p>

      {open && <BusinessDrawer id={open} onClose={() => setOpen(null)} onChanged={reload} />}
    </>
  );
}

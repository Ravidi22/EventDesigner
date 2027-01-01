"use client";

import { useState } from "react";
import { ChevronLeft, MailQuestion } from "lucide-react";
import { Button } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { PageTabs } from "@/components/page-tabs";
import { formatPrice } from "@/lib/catalog/format";
import { formatEventDate } from "@/lib/events/types";
import { lineTotal, type Inquiry } from "@/lib/inquiries/rules";
import type { FormView } from "@/lib/inquiries/actions";
import { FormTab } from "./form-tab";
import { InquiryDrawer } from "./inquiry-drawer";

const SHELVES = [
  { id: "new", title: "מחכות לכם", test: (i: Inquiry) => !i.eventId && !i.closed },
  { id: "opened", title: "נפתח מהן אירוע", test: (i: Inquiry) => !!i.eventId && !i.closed },
  { id: "closed", title: "לא רלוונטיות", test: (i: Inquiry) => i.closed },
] as const;

/** "חתונה · 12 במאי · 250 אורחים · חיפה": what they said about the event, and only that. */
export const factsOf = (i: Inquiry): string =>
  [i.eventType, i.date ? formatEventDate(i.date) : "", i.guests ? `${i.guests.toLocaleString("he-IL")} אורחים` : "", i.place].filter(Boolean).join(" · ");

export function InquiriesScreen({ initial, form, owner, initialTab }: { initial: Inquiry[]; form: FormView; owner: boolean; initialTab: "list" | "form" }) {
  const [tab, setTab] = useState(initialTab);
  const [list, setList] = useState(initial);
  const [view, setView] = useState(form);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = list.find((i) => i.id === openId);
  const waiting = list.filter(SHELVES[0].test).length;

  const go = (t: "list" | "form") => {
    setTab(t);
    window.history.replaceState(null, "", t === "form" ? "/inquiries?tab=form" : "/inquiries");
  };

  return (
    <div className={PAGE_GUTTER}>
      <PageTabs
        label="פניות"
        value={tab}
        options={[
          { id: "list", label: "פניות", count: waiting || undefined },
          { id: "form", label: "הטופס" },
        ]}
        onChange={go}
      />

      {tab === "form" ? (
        <FormTab view={view} owner={owner} onSaved={(f) => setView((v) => ({ ...v, form: f }))} />
      ) : list.length === 0 ? (
        <EmptyState
          icon={MailQuestion}
          title="עדיין לא הגיעו פניות"
          body={view.form.enabled ? "הטופס פעיל. כשזוג ימלא אותו, הפנייה תופיע כאן עם טיוטת מחיר." : "זוגות מסמנים באתר שלכם פריטים שאהבו, והפנייה מגיעה לכאן עם טיוטת מחיר. הטופס עדיין כבוי."}
          action={<Button onClick={() => go("form")}>{view.form.enabled ? "לטופס" : "להקמת הטופס"}</Button>}
        />
      ) : (
        SHELVES.map((s) => {
          const rows = list.filter(s.test);
          if (!rows.length) return null;
          return (
            <section key={s.id} aria-labelledby={`inquiries-${s.id}`} className="mt-6">
              <h2 id={`inquiries-${s.id}`} className="mb-2 px-1 text-sm font-bold text-ink">
                {s.title} <span className="nums font-semibold text-muted">{rows.length}</span>
              </h2>
              <ul className="overflow-hidden rounded-lg card">
                {rows.map((i) => (
                  <li key={i.id} className="border-b border-border-soft last:border-0">
                    <InquiryRow i={i} onOpen={() => setOpenId(i.id)} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}

      {open && (
        <InquiryDrawer
          key={open.id}
          inquiry={open}
          onClose={() => setOpenId(null)}
          onChange={(next) => setList((l) => l.map((i) => (i.id === next.id ? next : i)))}
          onDeleted={() => {
            setList((l) => l.filter((i) => i.id !== open.id));
            setOpenId(null);
          }}
        />
      )}
    </div>
  );
}

function InquiryRow({ i, onOpen }: { i: Inquiry; onOpen: () => void }) {
  const total = i.lines.reduce((n, l) => n + lineTotal(l), 0);
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-4 px-5 py-4 text-start transition-colors hover:bg-inset focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-bold text-ink">{i.name}</span>
        <span className="nums block truncate text-[13px] text-ink-soft">{factsOf(i) || "בלי פרטים על האירוע"}</span>
      </span>
      <span className="shrink-0 text-end">
        <span className="nums block text-sm font-semibold text-ink">{total > 0 ? formatPrice(total) : i.lines.length ? "ללא מחיר" : "בלי פריטים"}</span>
        <span className="nums block text-[13px] text-muted">
          {new Date(i.createdAt).toLocaleDateString("he-IL", { day: "numeric", month: "short", timeZone: "Asia/Jerusalem" })}
        </span>
      </span>
      <ChevronLeft aria-hidden className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.8} />
    </button>
  );
}

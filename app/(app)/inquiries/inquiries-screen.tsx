"use client";

import { useState } from "react";
import Link from "next/link";
import { MailQuestion, SlidersHorizontal } from "lucide-react";
import { buttonClass } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { PAGE_GUTTER } from "@/components/page-gutter";
import type { Inquiry } from "@/lib/inquiries/rules";
import { InquiryDrawer } from "./inquiry-drawer";
import { InquiryRow } from "./inquiry-row";

const SHELVES = [
  { id: "new", title: "מחכות לכם", test: (i: Inquiry) => !i.eventId && !i.closed },
  { id: "opened", title: "נפתח מהן אירוע", test: (i: Inquiry) => !!i.eventId && !i.closed },
  { id: "closed", title: "לא רלוונטיות", test: (i: Inquiry) => i.closed },
] as const;

// Every inquiry, the handled ones too. No row in the side menu leads here (taken out 2027-01-02): the dashboard's
// card, the settings' section and the bell do.
export function InquiriesScreen({ initial }: { initial: Inquiry[] }) {
  const [list, setList] = useState(initial);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = list.find((i) => i.id === openId);

  return (
    <div className={PAGE_GUTTER}>
      {list.length === 0 ? (
        <EmptyState
          icon={MailQuestion}
          title="עדיין לא הגיעו פניות"
          body="זוגות מסמנים באתר שלכם פריטים שאהבו, והפנייה מגיעה עם טיוטת מחיר. את הטופס מקימים בהגדרות."
          action={
            <Link href="/settings#inquiries" className={buttonClass("primary", "md")}>
              לטופס הפניות
            </Link>
          }
        />
      ) : (
        <>
          <div className="flex justify-end">
            <Link href="/settings#inquiries" className={buttonClass("outline", "sm")}>
              <SlidersHorizontal aria-hidden className="h-4 w-4" strokeWidth={1.8} />
              הגדרות הטופס
            </Link>
          </div>
          {SHELVES.map((s) => {
            const rows = list.filter(s.test);
            if (!rows.length) return null;
            return (
              <section key={s.id} aria-labelledby={`inquiries-${s.id}`} className="mt-6 first-of-type:mt-3">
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
          })}
        </>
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

"use client";

import { useId, useState } from "react";
import Link from "next/link";
import type { Inquiry } from "@/lib/inquiries/rules";
import { InquiryDrawer } from "../inquiries/inquiry-drawer";
import { InquiryRow } from "../inquiries/inquiry-row";

const SHOWN = 3;

// What couples sent and nobody answered yet, first on the dashboard; nothing at all when none waits. Read with
// the page (page.tsx), so it never pushes the screen down. The older ones: /inquiries, from here or the settings.
export function InquiriesCard({ waiting }: { waiting: Inquiry[] }) {
  const heading = useId();
  // Handled here, before the page's own list says so. The open one is held whole: its row leaves the list while
  // its drawer is still taking the person to the new event.
  const [handled, setHandled] = useState<ReadonlySet<string>>(new Set());
  const [open, setOpen] = useState<Inquiry | null>(null);
  const left = waiting.filter((i) => !handled.has(i.id));
  const done = (id: string) => setHandled((h) => new Set(h).add(id));

  return (
    <>
      {left.length > 0 && (
        <section aria-labelledby={heading} className="mb-6 rounded-lg card">
          <header className="flex items-center justify-between gap-3 px-5 pb-2 pt-4">
            <h2 id={heading} className="font-display text-h2 text-ink">
              {left.length === 1 ? "פנייה חדשה מהאתר" : <><span className="nums">{left.length}</span> פניות חדשות מהאתר</>}
            </h2>
            <Link href="/inquiries" className="inline-flex min-h-9 items-center text-[13px] font-semibold text-accent hover:text-accent-hover">
              לכל הפניות
            </Link>
          </header>
          <ul className="overflow-hidden rounded-b-lg">
            {left.slice(0, SHOWN).map((i) => (
              <li key={i.id} className="border-t border-border-soft">
                <InquiryRow i={i} onOpen={() => setOpen(i)} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {open && (
        <InquiryDrawer
          key={open.id}
          inquiry={open}
          onClose={() => setOpen(null)}
          onChange={(next) => done(next.id)}
          onDeleted={() => {
            done(open.id);
            setOpen(null);
          }}
        />
      )}
    </>
  );
}

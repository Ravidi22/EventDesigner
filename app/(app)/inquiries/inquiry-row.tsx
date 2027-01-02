"use client";

import { ChevronLeft } from "lucide-react";
import { formatPrice } from "@/lib/catalog/format";
import { formatEventDate } from "@/lib/events/types";
import { lineTotal, type Inquiry } from "@/lib/inquiries/rules";

/** "חתונה · 12 במאי · 250 אורחים · חיפה": what they said about the event, and only that. */
export const factsOf = (i: Inquiry): string =>
  [i.eventType, i.date ? formatEventDate(i.date) : "", i.guests ? `${i.guests.toLocaleString("he-IL")} אורחים` : "", i.place].filter(Boolean).join(" · ");

/** One inquiry in a list: the dashboard's card and /inquiries. */
export function InquiryRow({ i, onOpen }: { i: Inquiry; onOpen: () => void }) {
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

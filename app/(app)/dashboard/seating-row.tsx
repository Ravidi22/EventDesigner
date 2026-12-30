"use client";
// The event drawer's way into its guest list (EVE-213, spec §4.3): how many, how many seated, and the
// lock. Counts only, so the same row serves a crew member (who has no list to open).
import { useEffect, useState } from "react";
import Link from "next/link";
import { Armchair, ChevronLeft, Lock } from "lucide-react";
import { fetchSeatedCounts } from "@/lib/seating/actions";
import type { SeatedCounts } from "@/lib/seating/view";

export function SeatingRow({ eventId, names }: { eventId: string; names: boolean }) {
  const [counts, setCounts] = useState<SeatedCounts | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    fetchSeatedCounts(eventId).then(
      (c) => live && setCounts(c),
      () => live && setCounts(null),
    );
    return () => {
      live = false;
    };
  }, [eventId]);
  const waiting = counts ? counts.people - counts.seated : 0;
  const body = (
    <>
      <Armchair className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} />
      <span className="whitespace-nowrap text-sm font-semibold text-ink">הושבה</span>
      <span className="nums flex min-w-0 flex-1 items-center justify-end gap-1.5 truncate text-xs text-muted">
        {counts?.lockedAt && <Lock className="h-3 w-3 shrink-0" strokeWidth={2} role="img" aria-label="נעולה" />}
        {counts && (counts.people === 0 ? "אין עדיין רשימת אורחים" : `${counts.people} אורחים · ${counts.seated} משובצים${waiting > 0 ? ` · ${waiting} ללא שולחן` : ""}`)}
      </span>
      {names && <ChevronLeft className="h-3.5 w-3.5 shrink-0 text-faint" strokeWidth={2} />}
    </>
  );
  const row = "flex w-full items-center gap-2.5 border-t border-border-soft px-4 py-3 text-start";
  return names ? (
    <Link href={`/seating?event=${eventId}`} className={`${row} transition-colors hover:bg-inset`}>
      {body}
    </Link>
  ) : (
    <div className={row}>{body}</div>
  );
}

"use client";

import { Button } from "@/components/button";
import type { Appointment } from "@/lib/appointments/types";
import type { BusyBlock } from "@/lib/google/types";
import { addDays, toISODate } from "./dashboard-view-utils";

// A NEW, EMPTY DIARY IS ONE LINE (EVE-209, DECIDE 2). While the business is new (its first steps stand) and
// nothing is in its diary — no live event on any date, no meeting and no Google block today or in the week
// ahead — the row of today's cards is three empty states saying one fact three times, the icon · heading ·
// sentence grid PRODUCT.md names as an anti-reference. One sentence takes its place; the calendar under it
// is unchanged. The cards come back with the first thing in them. Nothing is stored.

/** The days the cards show: today and the seven after it (the week tile is a rolling week from tomorrow). */
const SPAN = 8;

export function diaryIsQuiet({
  fresh,
  liveEvents,
  appointments,
  busyByDate,
  today = new Date(),
}: {
  fresh: boolean;
  liveEvents: number;
  appointments: readonly Pick<Appointment, "date">[];
  busyByDate: ReadonlyMap<string, readonly BusyBlock[]>;
  today?: Date;
}): boolean {
  if (!fresh || liveEvents > 0) return false;
  const days = Array.from({ length: SPAN }, (_, i) => toISODate(addDays(today, i)));
  const first = days[0];
  const last = days[SPAN - 1];
  if (appointments.some((a) => a.date >= first && a.date <= last)) return false;
  return !days.some((d) => (busyByDate.get(d)?.length ?? 0) > 0);
}

export function QuietDiary({ onBook }: { onBook: () => void }) {
  return (
    <div className="mb-6 flex flex-wrap items-center gap-3">
      <p className="text-sm text-ink-soft">היומן עוד ריק.</p>
      <Button variant="ghost" size="sm" onClick={onBook}>
        קביעת פגישה
      </Button>
    </div>
  );
}

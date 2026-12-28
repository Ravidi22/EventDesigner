"use client";

import { Button } from "@/components/button";
import type { Appointment } from "@/lib/appointments/types";
import type { BusyBlock } from "@/lib/google/types";
import { toISODate } from "./dashboard-view-utils";

// A NEW, EMPTY DIARY IS ONE LINE (EVE-209, DECIDE 2). While the business is new and has no real event yet
// (its first-event step is open, `nudgeWaits`) and nothing at all is in its diary — no live event of ANY of
// its venues or of none, no meeting and no Google block from today on — the row of today's cards is three
// empty states saying one fact three times, the icon · heading · sentence grid PRODUCT.md names as an
// anti-reference. One sentence takes its place; the calendar under it is unchanged. "היומן עוד ריק." must be
// TRUE, so nothing is scoped to the venue on screen or to the week: an event saved with only a client's name
// (the step's own advice) or a meeting next month brings the cards back. Nothing is stored.

export function diaryIsQuiet({
  fresh,
  liveEvents,
  appointments,
  busyByDate,
  today = new Date(),
}: {
  /** New, with its first-event step still open. */
  fresh: boolean;
  /** Every live (not archived) event of the business, whatever its venue. */
  liveEvents: number;
  /** Every diary entry of the business, whatever its venue. */
  appointments: readonly Pick<Appointment, "date">[];
  busyByDate: ReadonlyMap<string, readonly BusyBlock[]>;
  today?: Date;
}): boolean {
  if (!fresh || liveEvents > 0) return false;
  const from = toISODate(today);
  if (appointments.some((a) => a.date >= from)) return false;
  for (const [date, blocks] of busyByDate) if (date >= from && blocks.length > 0) return false;
  return true;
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

// The line under the event's date in the details form (components/event-form.tsx): is the room
// free that day, and who was in it the evening before.
//
// A HINT, NEVER A REFUSAL. Two events at one venue on one day are normal — the חופה at noon and the
// hall at night, two halls of one site — and the studio may have been told something this app was
// not. So the form saves whatever it says; it only makes the clash visible while the date is typed,
// which is the one moment the answer is still cheap to change.
//
// "Taken" is the same PART of the same day (./day-part.ts) AND a zone in common — the only clash the
// app can see — and the line then names the zones that are free in it. The same zone in the other
// part, another zone of the venue, or another venue, is said as information ("ביום הזה גם"): the designer
// may be at both, and the crew is the same crew. The evening before (one or two days back) is named
// because an event is a WINDOW, not a day — the truck is at the hall the afternoon before
// (EventSummary.setupDate), and a wedding the night before in the same hall is the load-in that has
// to wait for its strike. Archived and lost events, and the event being edited, never count.
//
// Pure, so it can be asserted without a browser: `npm run check:availability`.
import { DAY_PART_LABEL, type DayPart } from "./day-part";
import type { EventSummary } from "./types";
import type { Zone } from "@/lib/venues/zone";

export interface Availability {
  tone: "free" | "busy" | "info";
  text: string;
}

const DAY_MS = 86_400_000;

/** A calendar day as a whole number, or null for anything that is not an ISO yyyy-mm-dd. UTC, so a
 *  daylight-saving night never makes two days 23 hours apart. */
function dayNumber(iso: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const t = Date.parse(`${iso}T00:00:00Z`);
  return Number.isNaN(t) ? null : Math.round(t / DAY_MS);
}

/** "10.11" — the day and month the way a Hebrew calendar note writes them. */
function dayMonth(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${Number(d)}.${Number(m)}`;
}

/**
 * @param date    the date the form names ("" = not set yet → null, nothing to say)
 * @param venueId the venue the form names ("" = none picked)
 * @param zoneIds the zones picked on it
 * @param selfId  the event being edited, which never clashes with itself
 * @param part    the part of the day the form's event takes
 * @param partOf  the part another event takes: by its hour for a studio, by its slot for a venue
 * @param events  the studio's events (fetchEvents)
 * @param zones   the venue's zones, null while they load: a shared kitchen is no clash, and the free
 *                ones are named
 * @param place   the picked zones' names joined with " · ", else the venue's name, else ""
 */
export function availabilityLine({
  date,
  venueId,
  zoneIds,
  selfId,
  part,
  partOf,
  events,
  zones,
  place,
}: {
  date: string;
  venueId: string;
  zoneIds: string[];
  selfId?: string;
  part: DayPart;
  partOf: (e: EventSummary) => DayPart;
  events: EventSummary[];
  zones?: readonly Pick<Zone, "id" | "name" | "kind">[] | null;
  place: string;
}): Availability | null {
  const day = dayNumber(date);
  if (day === null) return null;

  const live = events.filter((e) => e.id !== selfId && !e.archived && !e.lostAt);
  const here = (e: EventSummary) => !!venueId && e.venueId === venueId;
  // Who else, in words: the zones they hold when they are at this venue, "another venue" when the
  // form has picked one and they are elsewhere, the name alone when either side has no venue yet.
  const describe = (e: EventSummary) =>
    !venueId || !e.venueId
      ? e.clientName
      : here(e)
        ? e.zonesLabel
          ? `${e.clientName} · ${e.zonesLabel}`
          : e.clientName
        : `${e.clientName} · במתחם אחר`;

  const sameDay = live.filter((e) => e.date === date);
  const service = new Set((zones ?? []).filter((z) => z.kind === "service").map((z) => z.id));
  const mine = zoneIds.filter((z) => !service.has(z));
  const atOnce = sameDay.filter((e) => here(e) && partOf(e) === part);
  const taken = atOnce.filter((e) => e.zoneIds.some((z) => mine.includes(z)));
  const held = new Set(atOnce.flatMap((e) => e.zoneIds));
  const open = (zones ?? []).filter((z) => z.name && !service.has(z.id) && !held.has(z.id)).map((z) => z.name);

  const line: Availability = taken.length
    ? { tone: "busy", text: `ב${DAY_PART_LABEL[part]} הזה כבר: ${taken.map(describe).join(", ")}${open.length ? ` · פנוי: ${open.join(", ")}` : ""}` }
    : sameDay.length
      ? { tone: "info", text: `ביום הזה גם: ${sameDay.map((e) => (partOf(e) === part ? describe(e) : `${describe(e)} · ב${DAY_PART_LABEL[partOf(e)]}`)).join(", ")}` }
      : {
          tone: "free",
          // `place` is several zones exactly when it is a " · " join — the verb agrees with it.
          text: place ? `${place} ${place.includes(" · ") ? "פנויים" : "פנוי"} ביום הזה` : "אין אירוע אחר ביום הזה",
        };

  // The evening before — at this venue, or anywhere while no venue is picked. Nearest first.
  const eves = live
    .flatMap((e) => {
      const d = dayNumber(e.date);
      const back = d === null ? 0 : day - d;
      return back >= 1 && back <= 2 && (!venueId || here(e)) ? [{ e, back }] : [];
    })
    .sort((a, b) => a.back - b.back);
  if (eves.length) line.text += ` · ערב קודם: ${eves.map(({ e }) => `${e.clientName} (${dayMonth(e.date)})`).join(", ")}`;

  return line;
}

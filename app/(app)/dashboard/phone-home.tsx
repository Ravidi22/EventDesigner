"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import type { EventSummary } from "@/lib/events/types";
import { zonesLabelOf } from "@/lib/events/types";
import type { Appointment } from "@/lib/appointments/types";
import { byDate } from "@/lib/appointments/types";
import type { BusyHandle } from "@/lib/google/use-busy";
import { BOOKING_LABEL, calendarDay } from "@/lib/calendar/hebrew";
import { GoogleMark } from "@/components/google-mark";
import { IconButton } from "@/components/icon-button";
import { Menu, type MenuItem } from "@/components/menu";
import { SkeletonText } from "@/components/skeleton";
import { segmentClass, segmentFrameClass } from "@/components/segmented";
import { ZONE_COLOUR_THEME } from "@/components/zone-colour";
import { useEventLook } from "./calendar-card";
import { useZoneLook, type CalendarZones } from "./zone-view";
import { AppointmentChip, BusyChip, EventCard, type EventLook } from "./calendar-cards";
import {
  KIND_DOT,
  NOTE_THEME,
  STATUS_CARD_THEME,
  addDays,
  addMonths,
  monthGrid,
  monthLabel,
  noteTone,
  toISODate,
  weekGrid,
} from "./dashboard-view-utils";
import { quickAddHeading } from "./quick-add";

// THE DASHBOARD ON A PHONE (EVE-215; Ravid: "the phone layout of the actual app needs to be completely
// different"). Not the wide screen's three cards stacked over a month that scrolls sideways: one column in
// the order a phone is taken out for — the event at hand, then a week under the thumb with the chosen
// day's list under it, then what comes after. One card for the calendar; the event is the lit one
// (.hero-card); what follows is plain rows on the page. A studio's and a hall's alike, off the same
// lists and handlers as the wide screen (./dashboard-screen.tsx, ./venue-dashboard.tsx).

const WEEKDAYS = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"];
/** How many rows "בהמשך" has. */
const AHEAD = 4;

const dateOf = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const longDay = (d: Date) => d.toLocaleDateString("he-IL", { weekday: "long", day: "numeric", month: "long" });
const daysTo = (from: string, to: string) => Math.round((dateOf(to).getTime() - dateOf(from).getTime()) / 86_400_000);
const howFar = (n: number) => (n === 1 ? "מחר" : n === 2 ? "בעוד יומיים" : `בעוד ${n} ימים`);

type Ahead = { iso: string; time: string } & ({ event: EventSummary } | { entry: Appointment });

export function PhoneHome({
  events,
  appointments,
  busy,
  look,
  where,
  summary,
  onOpenEvent,
  onOpenAppointment,
  addItems,
  suggestGoogle = false,
  quiet,
  pending = false,
}: {
  events: EventSummary[];
  appointments: Appointment[];
  busy: BusyHandle;
  look?: (e: EventSummary) => EventLook;
  /** What an event is coloured by, as on the wide calendar (./zone-view.ts). */
  where?: CalendarZones;
  /** A hall's line for the month: what is taken, what is held (CalendarCard's own). */
  summary?: (range: { from: string; to: string; events: EventSummary[] }) => ReactNode;
  onOpenEvent: (e: EventSummary) => void;
  onOpenAppointment: (a: Appointment) => void;
  addItems: (iso: string) => MenuItem[];
  suggestGoogle?: boolean;
  /** A new business with nothing in its diary: this one line, in the event's place (./quiet-diary.tsx). */
  quiet?: ReactNode;
  /** The rows are still being read: the calendar's dates are real, everything else is a bar. */
  pending?: boolean;
}) {
  const { lookOf, inOrder } = useZoneLook(events, where, useEventLook(look));
  const todayIso = toISODate(new Date());
  const [chosen, setChosen] = useState(todayIso);
  const [mode, setMode] = useState<"week" | "month">("week");

  // Lost events are no part of today or of what is next; the calendar's days keep them.
  const live = useMemo(() => events.filter((e) => !!e.date && !e.archived && !e.lostAt).sort((a, b) => a.date.localeCompare(b.date)), [events]);
  const today = live.filter((e) => e.date === todayIso);
  const next = live.find((e) => e.date > todayIso && !lookOf(e).struck);
  const hero = today.length > 0 ? today : next ? [next] : [];

  const ahead: Ahead[] = [
    ...live.filter((e) => e.date > todayIso && !hero.includes(e)).map((event) => ({ iso: event.date, time: event.time ?? "", event })),
    ...appointments.filter((a) => a.date > todayIso && !a.done).map((entry) => ({ iso: entry.date, time: entry.time ?? "", entry })),
  ]
    // The chosen day is already read out in full above.
    .filter((x) => x.iso !== chosen)
    .sort((a, b) => a.iso.localeCompare(b.iso) || (a.time || "99").localeCompare(b.time || "99"))
    .slice(0, AHEAD);

  return (
    // A window tall while the rows are out: what comes after it on the page (the first steps) starts under
    // the fold, and is not seen to be pushed down when they land.
    <div className={"flex flex-col gap-4" + (pending ? " min-h-dvh" : "")}>
      {pending ? (
        <div className="h-[116px] rounded-lg bg-inset motion-safe:animate-pulse" aria-hidden data-tile-skeleton />
      ) : (
        quiet ?? (hero.length > 0 && <EventAtHand events={hero} todayIso={todayIso} lookOf={lookOf} onOpen={onOpenEvent} />)
      )}

      <PhoneCalendar
        {...{ events, appointments, busy, lookOf, inOrder, summary, onOpenEvent, onOpenAppointment, addItems, pending, todayIso, chosen, mode }}
        onChoose={setChosen}
        onMode={setMode}
      />

      {ahead.length > 0 && (
        <section>
          <h2 className="px-1 font-display text-h2 text-ink">בהמשך</h2>
          <ul className="mt-2 flex flex-col gap-2">
            {ahead.map((x) => (
              <li key={"event" in x ? x.event.id : x.entry.id} className="flex items-start gap-3">
                <span className="w-11 shrink-0 pt-2 text-center leading-tight text-ink">
                  <span className="block text-[11px] font-semibold text-muted">{WEEKDAYS[dateOf(x.iso).getDay()]}</span>
                  <span className="nums block text-[15px] font-bold" dir="ltr">
                    {Number(x.iso.slice(8))}.{Number(x.iso.slice(5, 7))}
                  </span>
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  {"event" in x ? (
                    <EventCard event={x.event} look={lookOf(x.event)} compact={false} onClick={() => onOpenEvent(x.event)} />
                  ) : (
                    <AppointmentChip appointment={x.entry} compact={false} onClick={() => onOpenAppointment(x.entry)} />
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {suggestGoogle && !pending && (
        <Link href="/settings#calendar" className="flex min-h-11 items-center gap-2 self-start px-1 text-[13px] font-semibold text-ink-soft">
          <GoogleMark className="h-4 w-4" />
          חיבור יומן Google
        </Link>
      )}
    </div>
  );
}

/** Today's event, or the next one: the screen's one lit card, and all of it opens the event. */
function EventAtHand({
  events,
  todayIso,
  lookOf,
  onOpen,
}: {
  events: EventSummary[];
  todayIso: string;
  lookOf: (e: EventSummary) => EventLook;
  onOpen: (e: EventSummary) => void;
}) {
  const isToday = events[0].date === todayIso;
  return (
    <section className="hero-card rounded-lg text-on-hero">
      <h2 className="px-5 pt-4 text-[13px] font-bold">{isToday ? (events.length === 1 ? "האירוע היום" : `${events.length} אירועים היום`) : "האירוע הבא"}</h2>
      <ul className="pb-1.5">
        {events.map((e) => {
          const facts = [isToday ? e.time : longDay(dateOf(e.date)), zonesLabelOf(e), e.guests > 0 ? `${e.guests} אורחים` : ""].filter(Boolean);
          const look = lookOf(e);
          return (
            <li key={e.id}>
              <button type="button" onClick={() => onOpen(e)} className="flex w-full items-center gap-3 px-5 py-2.5 text-start focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-accent">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display text-[1.625rem] leading-[1.2] font-extrabold">{e.clientName}</span>
                  <span className="mt-0.5 block text-[13px] leading-5">{facts.join(" · ")}</span>
                  <span className="mt-1.5 block text-[13px] font-bold">
                    {isToday ? look.label : `${howFar(daysTo(todayIso, e.date))} · ${look.label}`}
                  </span>
                </span>
                <ChevronLeft className="h-5 w-5 shrink-0" strokeWidth={2} aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// A week, or the month, with a mark for what each day has; the chosen day in full under it. Choosing and
// paging are ONE state, the chosen day: a page away from it chooses the same weekday there, so the list is
// always about a day on screen.
function PhoneCalendar({
  events,
  appointments,
  busy,
  lookOf,
  inOrder,
  summary,
  onOpenEvent,
  onOpenAppointment,
  addItems,
  pending,
  todayIso,
  chosen,
  mode,
  onChoose,
  onMode,
}: {
  events: EventSummary[];
  appointments: Appointment[];
  busy: BusyHandle;
  lookOf: (e: EventSummary) => EventLook;
  inOrder: (list: EventSummary[]) => EventSummary[];
  summary?: (range: { from: string; to: string; events: EventSummary[] }) => ReactNode;
  onOpenEvent: (e: EventSummary) => void;
  onOpenAppointment: (a: Appointment) => void;
  addItems: (iso: string) => MenuItem[];
  pending: boolean;
  todayIso: string;
  chosen: string;
  mode: "week" | "month";
  onChoose: (iso: string) => void;
  onMode: (mode: "week" | "month") => void;
}) {
  const day = dateOf(chosen);
  const week = mode === "week";
  const days = week ? weekGrid(day) : monthGrid(day);
  const from = toISODate(days[0]);
  const to = toISODate(days[days.length - 1]);
  useEffect(() => {
    busy.ensureRange(from, to);
  }, [busy, from, to]);

  const entriesOn = useMemo(() => byDate(appointments), [appointments]);
  const eventsOn = useMemo(() => {
    const map = new Map<string, EventSummary[]>();
    for (const e of events) if (e.date) map.set(e.date, [...(map.get(e.date) ?? []), e]);
    return map;
  }, [events]);
  const on = (iso: string) => ({ events: inOrder(eventsOn.get(iso) ?? []), entries: entriesOn.get(iso) ?? [], busy: busy.byDate.get(iso) ?? [] });

  const step = (n: number) => {
    if (week) return onChoose(toISODate(addDays(day, n * 7)));
    // The same date in the next month, or its last where there is none.
    const first = addMonths(day, n);
    const last = addDays(addMonths(first, 1), -1).getDate();
    onChoose(toISODate(addDays(first, Math.min(day.getDate(), last) - 1)));
  };

  const list = on(chosen);
  const about = calendarDay(chosen);
  const note = [...about.holidays.map((h) => h.name), about.booking === "open" ? "" : BOOKING_LABEL[about.booking]].filter(Boolean).join(" · ");
  const month = { from: toISODate(addMonths(day, 0)), to: toISODate(addDays(addMonths(day, 1), -1)) };

  return (
    <section aria-label="היומן" className="rounded-lg card p-3">
      <div className="flex items-center">
        <IconButton label={week ? "השבוע הקודם" : "החודש הקודם"} onClick={() => step(-1)} className="flex h-11 w-11 items-center justify-center">
          <ChevronRight className="h-5 w-5" strokeWidth={2} />
        </IconButton>
        <h2 aria-live="polite" className="min-w-0 flex-1 truncate text-center font-display text-body font-extrabold text-ink">
          {monthLabel(day)}
        </h2>
        <IconButton label={week ? "השבוע הבא" : "החודש הבא"} onClick={() => step(1)} className="flex h-11 w-11 items-center justify-center">
          <ChevronLeft className="h-5 w-5" strokeWidth={2} />
        </IconButton>
        <div role="group" aria-label="תצוגת היומן" className={segmentFrameClass(true) + " ms-1"}>
          {(["week", "month"] as const).map((m) => (
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => onMode(m)} className={segmentClass(mode === m, true) + " min-h-9!"}>
              {m === "week" ? "שבוע" : "חודש"}
            </button>
          ))}
        </div>
      </div>
      {!week && summary && !pending && (
        <p className="nums px-2 pb-1 text-center text-xs text-muted">{summary({ ...month, events: events.filter((e) => e.date >= month.from && e.date <= month.to) })}</p>
      )}

      <div className="-mx-1 mt-1 grid grid-cols-7" aria-hidden>
        {WEEKDAYS.map((w) => (
          <span key={w} className="text-center text-[11px] font-semibold leading-6 text-muted">
            {w}
          </span>
        ))}
      </div>
      <div className="-mx-1 grid grid-cols-7">
        {days.map((d) => {
          const iso = toISODate(d);
          const has = on(iso);
          const picked = iso === chosen;
          const what = [
            has.events.length === 1 ? "אירוע אחד" : has.events.length > 1 ? `${has.events.length} אירועים` : "",
            has.entries.length === 1 ? "רשומה אחת ביומן" : has.entries.length > 1 ? `${has.entries.length} רשומות ביומן` : "",
            has.busy.length > 0 ? "תפוס ביומן Google" : "",
          ].filter(Boolean);
          return (
            <button
              key={iso}
              type="button"
              aria-pressed={picked}
              aria-current={iso === todayIso ? "date" : undefined}
              aria-label={[longDay(d), ...what].join(", ")}
              onClick={() => onChoose(iso)}
              className="flex h-[52px] flex-col items-center gap-0.5 rounded-md pt-1 focus-visible:outline-2 focus-visible:outline-accent"
            >
              <span
                className={
                  "nums flex h-8 w-8 items-center justify-center rounded-full text-[15px] font-bold transition-colors " +
                  (picked
                    ? "bg-cta text-on-cta"
                    : iso === todayIso
                      ? "bg-accent-tint text-accent"
                      : iso < todayIso || (!week && d.getMonth() !== day.getMonth())
                        ? "font-medium text-muted"
                        : "text-ink")
                }
              >
                {d.getDate()}
              </span>
              {/* An event is a dash in its zone's colour (its status's hue with no zones), a diary entry a dot in its kind's. */}
              <span className="flex h-1.5 max-w-full items-center gap-[3px] overflow-hidden" aria-hidden>
                {has.events.slice(0, 2).map((e) => {
                  const { zones, tone } = lookOf(e);
                  const fill = !zones ? STATUS_CARD_THEME[tone].bar : zones[0] ? ZONE_COLOUR_THEME[zones[0].colour].full : "bg-faint";
                  return <span key={e.id} className={"h-1.5 w-3.5 shrink-0 rounded-full " + fill} />;
                })}
                {has.entries.slice(0, 3).map((a) => (
                  <span key={a.id} className={"h-1.5 w-1.5 shrink-0 rounded-full " + (a.done ? "bg-faint" : KIND_DOT[a.kind])} />
                ))}
                {has.busy.length > 0 && <span className="h-1.5 w-1.5 shrink-0 rounded-full border border-faint" />}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-2 border-t border-border-soft px-1 pt-2">
        <div className="flex min-h-11 items-center gap-2">
          <h3 className="min-w-0 flex-1 truncate text-[15px] font-bold text-ink">{chosen === todayIso ? `היום, ${longDay(day)}` : longDay(day)}</h3>
          {chosen !== todayIso && (
            <button type="button" onClick={() => onChoose(todayIso)} className="flex h-11 shrink-0 items-center px-2 text-[13px] font-bold text-accent">
              היום
            </button>
          )}
          {!pending && (
            <Menu
              label={`הוספה ב${longDay(day)}`}
              heading={quickAddHeading(chosen)}
              icon={Plus}
              trigger="link"
              triggerText="הוספה"
              items={addItems(chosen)}
              panelClassName="w-[232px]"
              align="end"
              fixed
              className="shrink-0 [&>button]:h-11 [&>button]:px-2"
            />
          )}
        </div>
        {note && (
          <p className="mb-2">
            <span className={"inline-block rounded-sm px-2 py-0.5 text-xs font-semibold " + NOTE_THEME[noteTone(about.booking, about.peak)].chip}>{note}</span>
          </p>
        )}
        {pending ? (
          <p className="pb-2 text-sm">
            <SkeletonText width="60%" />
          </p>
        ) : list.events.length + list.entries.length + list.busy.length === 0 ? (
          <p className="pb-2 text-sm text-muted">אין אירועים או פגישות.</p>
        ) : (
          <div className="flex flex-col gap-2 pb-1">
            {list.events.map((e) => (
              <EventCard key={e.id} event={e} look={lookOf(e)} compact={false} onClick={() => onOpenEvent(e)} />
            ))}
            {list.entries.map((a) => (
              <AppointmentChip key={a.id} appointment={a} compact={false} onClick={() => onOpenAppointment(a)} />
            ))}
            {list.busy.map((b) => (
              <BusyChip key={b.id} block={b} compact={false} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

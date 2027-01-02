"use client";

import { SkeletonText } from "@/components/skeleton";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, Lock, Plus, Send, Sparkles, TriangleAlert, type LucideIcon } from "lucide-react";
import type { EventSummary } from "@/lib/events/types";
import { STATUS_LABEL, STATUS_TONE, eventProgress, eventStatus } from "@/lib/events/types";
import type { Appointment } from "@/lib/appointments/types";
import { byDate } from "@/lib/appointments/types";
import type { BusyHandle } from "@/lib/google/use-busy";
import { useMeetingFlow } from "@/lib/meeting/use-flow";
import { IconButton } from "@/components/icon-button";
import { Menu, type MenuItem } from "@/components/menu";
import { GoogleMark } from "@/components/google-mark";
import { BOOKING_LABEL, calendarDay } from "@/lib/calendar/hebrew";
import {
  addDays,
  addMonths,
  sameDay,
  sameWeek,
  toISODate,
  weekGrid,
  weekLabel,
  monthGrid,
  monthLabel,
  NOTE_THEME,
  noteTone,
  PAST_DAY_FILL,
  PAST_DAY_HATCH,
} from "./dashboard-view-utils";
import { AppointmentChip, BusyChip, EventCard, type EventLook } from "./calendar-cards";
import { DAY_PART_LABEL } from "@/lib/events/day-part";
import { useZoneLook, type CalendarZones } from "./zone-view";
import { DayPopover } from "./day-popover";
import { quickAddHeading } from "./quick-add";

// The cards live in ./calendar-cards.tsx (the day popover draws them too); the look type is
// re-exported here for the callers that always took it from this file.
export type { EventLook } from "./calendar-cards";

const WEEKDAYS = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"];

// A day's calendar note, resolved for rendering.
//
// The band is drawn on EVERY day inside a period but labelled only where the period starts or
// where a grid row starts — the same rule a multi-day event follows in any calendar app. That is
// what makes ספירת העומר or בין המצרים read as one continuous area rather than as the same words
// stamped into forty consecutive cells.
//
// Only the innermost period gets a band. תשעת הימים sits inside בין המצרים, and stacking both
// would spend a third of the cell's height restating the outer one; the tooltip carries the full
// nesting instead.
function dayNotes(days: Date[]) {
  let previousPeriodId: string | undefined;

  return days.map((d, i) => {
    const iso = toISODate(d);
    const day = calendarDay(iso);
    const period = day.periods[day.periods.length - 1];

    // Label wherever a visual run of band begins: at a row's leading edge (column 0, which RTL
    // lays out on the right — where a Hebrew reader starts), and wherever the band stops being
    // the same period as the cell before it. That second test is doing more than catching a
    // period's first day: ימי הספירה gives way to plain ספירת העומר on ל״ג בעומר mid-row, and
    // without it the bar would keep flying the label of a period that had already ended.
    const startsRun = period !== undefined && (period.id !== previousPeriodId || i % 7 === 0);
    previousPeriodId = period?.id;

    if (day.holidays.length === 0 && period === undefined) return undefined;

    const parts = [...day.holidays.map((h) => h.name), ...day.periods.map((p) => p.name)];
    if (day.booking !== "open") parts.push(BOOKING_LABEL[day.booking]);

    return {
      // Two themes, deliberately. The chip answers for the DAY, so ל״ג בעומר shows accent even
      // though it sits inside the Omer. The band answers for the PERIOD, so it keeps one color
      // along its whole length instead of flaring up on whichever day inside it happens to be
      // peak or blocked.
      chipTheme: NOTE_THEME[noteTone(day.booking, day.peak)],
      bandTheme: period && NOTE_THEME[noteTone(period.booking, period.peak)],
      holiday: day.holidays[0]?.name,
      period,
      showPeriodLabel: startsRun,
      title: parts.join(" · "),
    };
  });
}

type Mode = "week" | "month";

/** How an event reads on the dashboard: the caller's `look` (a hall's booking status), else a
 *  designer's meeting status and progress against the studio's OWN flow. One hook, so the calendar
 *  and the top row's tiles say the same word about the same event. */
export function useEventLook(look?: (e: EventSummary) => EventLook): (e: EventSummary) => EventLook {
  // Read once per surface, not per card: a month view renders dozens of them, all measured against
  // the same configured meeting flow.
  const flow = useMeetingFlow();
  return (e) => {
    if (look) return look(e);
    const status = eventStatus(e, flow);
    return { label: STATUS_LABEL[status], tone: STATUS_TONE[status], progress: eventProgress(e, flow), icon: status === "sent" ? Send : undefined };
  };
}

// WHAT THE GRID DRAWS (board 1b): the events, the diary and the person's Google entries are three
// layers a designer can take off the month one at a time — a delivery-heavy week reads cleaner
// without the deliveries, a busy Google calendar buries the studio's own work. A choice for this
// sitting, not a preference: every visit starts with all three on.
type Layer = "events" | "diary" | "google";
const ALL_LAYERS: Record<Layer, boolean> = { events: true, diary: true, google: true };

function LayerToggle({ on, icon: Icon, label, onToggle }: { on: boolean; icon: LucideIcon; label: string; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      title={on ? `הסתרת ${label} מהיומן` : `הצגת ${label} ביומן`}
      className={
        "inline-flex h-8 items-center gap-1.5 rounded-pill border px-3 text-[13px] font-semibold transition-colors " +
        (on
          ? "border-accent-line bg-accent-wash text-accent-hover"
          : "border-border bg-surface text-ink-soft hover:border-accent-line hover:text-accent-hover")
      }
    >
      <Icon className="h-[13px] w-[13px] shrink-0" strokeWidth={2} aria-hidden />
      {label}
    </button>
  );
}

// "השבוע שלי" / "החודש שלי" (F-1.1): one card, two grids. MONTH is the default: the dashboard
// is the first thing opened in the morning, and the question it gets asked is "what is coming" —
// which a week answers only until Thursday. Week is the toggle now, for the days actually in
// hand. There is no venue filter here anymore — `events` arrives from the parent already scoped
// to whichever venue is active in the sidebar, the one place that scoping decision lives.
// `onOpenEvent` is likewise supplied by the parent, and so is what colours an event (`where`).
//
// TWO KINDS OF THING LAND IN A DAY, and they now wear ONE CARD. An EVENT is the wedding — filled in
// its ZONE's colour, its status on the edge (EventCard). A DIARY ENTRY is an hour in
// a diary, filled in its KIND's colour — a sit-down, an אילוץ, a חופשה, a delivery — because what
// kind of thing it is, is the only fact it has to give. Same radius, same padding, same type sizes:
// a day's contents read as one list of what is happening, not as two competing widget styles.
//
// (This is a deliberate reversal. The diary entry used to be a thin outlined chip, drawn unlike an
// event on purpose so the two could be told apart at arm's length. Both now wear a 3px hue rail and
// a leading glyph — the event's ✦, a diary entry its kind's — and the difference is carried by the
// card's CONTENT rather than by giving one species a second-class shape.)
//
// Clicking an event opens its drawer; clicking a diary card opens it for editing; and the day's own
// "+" books a new one on that date, which is the write this calendar never had.
export function CalendarCard({
  events,
  appointments,
  busy,
  onOpenEvent,
  onOpenAppointment,
  look,
  where,
  summary,
  addItems,
  suggestGoogle = false,
  googleConnected = false,
  eventsLabel = "אירועים",
  jump,
  pending = false,
}: {
  events: EventSummary[];
  appointments: Appointment[];
  /** The designer's own Google entries (lib/google/use-busy.ts). An OVERLAY: it never gains a click
   *  handler and never counts as the studio's work — see BusyChip below. */
  busy: BusyHandle;
  onOpenEvent: (e: EventSummary) => void;
  onOpenAppointment: (a: Appointment) => void;
  /** How an event's card reads. Absent = a designer's: its meeting status and progress. A hall
   *  passes its booking status (app/(app)/dashboard/venue-dashboard.tsx). */
  look?: (e: EventSummary) => EventLook;
  /** The venue's zones and how a day is halved: what an event's card is coloured by (./zone-view.ts).
   *  Absent = by its status. */
  where?: CalendarZones;
  /** The line under the title for the range on screen. Absent = how many events and diary entries. */
  summary?: (range: { from: string; to: string; events: EventSummary[] }) => ReactNode;
  /** What a day's "+" offers — ./quick-add.ts, one menu for both businesses (board 4f). */
  addItems: (iso: string) => MenuItem[];
  /** Google can be connected on this deployment and this person has not (or has the pull off):
   *  the header offers the way to settings → יומן Google. */
  suggestGoogle?: boolean;
  /** This person's Google pull is on — the Google layer gets its toggle even on a month it left empty. */
  googleConnected?: boolean;
  /** The events layer's name: "אירועים" for a designer, a hall's "ערבים". */
  eventsLabel?: string;
  /** Show the week `iso` is in (the week tile's strip, board 1b). A NEW `n` jumps again, so the same
   *  day clicked twice brings the grid back after the designer paged away from it. */
  jump?: { iso: string; n: number } | null;
  /** The rows are still being read (./dashboard-pending.tsx): the grid, its month and its dates are
   *  real, the summary line is a bar, and a day's "+" waits — it opens dialogs the loaded screen owns. */
  pending?: boolean;
}) {
  const [mode, setMode] = useState<Mode>("month");
  const [anchor, setAnchor] = useState(() => new Date());
  // The day whose "+N נוספים" is open, and the pill it hangs from (./day-popover.tsx).
  const [openDay, setOpenDay] = useState<{ iso: string; anchor: HTMLElement } | null>(null);
  // Stable, so the popover's listeners are bound once per opening rather than once per render.
  const closeDay = useCallback(() => setOpenDay(null), []);
  const { lookOf, clashOn, inOrder } = useZoneLook(events, where, useEventLook(look));
  const [layers, setLayers] = useState(ALL_LAYERS);
  const toggleLayer = (l: Layer) => {
    setOpenDay(null);
    setLayers((s) => ({ ...s, [l]: !s[l] }));
  };
  // Only a Google that is there to hide earns its toggle: connected, or blocks already on the grid.
  const hasGoogle = googleConnected || busy.byDate.size > 0;

  // A jump from the week tile: week mode, on that day's week. Adjusted DURING RENDER when the prop
  // brings a new jump (React's pattern for state that follows a prop) — compared by value, so a
  // parent that rebuilds the object on every render cannot loop it.
  const [seenJump, setSeenJump] = useState(jump);
  if (jump?.n !== seenJump?.n || jump?.iso !== seenJump?.iso) {
    setSeenJump(jump);
    if (jump) {
      const [y, m, d] = jump.iso.split("-").map(Number);
      setMode("week");
      setAnchor(new Date(y, m - 1, d));
      setOpenDay(null);
    }
  }
  // ...and the grid is brought on screen: it sits under the top row, and a jump to a week the
  // designer cannot see has done nothing they can tell. `nearest` scrolls only as far as it must.
  const rootRef = useRef<HTMLDivElement>(null);
  const jumpN = jump?.n;
  useEffect(() => {
    if (jumpN !== undefined) rootRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [jumpN]);

  const today = new Date();
  const todayIso = toISODate(today);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, EventSummary[]>();
    for (const e of events) {
      if (!e.date) continue;
      const list = map.get(e.date);
      if (list) list.push(e);
      else map.set(e.date, [e]);
    }
    return map;
  }, [events]);

  // Same shape, but the grouping (and the within-day sort into clock order) is shared logic — a
  // meeting's day is required, so there is no "not set yet" to skip the way an event has.
  const appointmentsByDate = useMemo(() => byDate(appointments), [appointments]);

  const days = mode === "week" ? weekGrid(anchor) : monthGrid(anchor);
  // Ask Google for whatever this grid is showing. In an effect rather than during render, because
  // it can set state; `ensureRange` is idempotent and returns immediately when the range is already
  // loaded, so the cost of running it on every navigation is a string comparison.
  const firstDay = toISODate(days[0]);
  const lastDay = toISODate(days[days.length - 1]);
  useEffect(() => {
    busy.ensureRange(firstDay, lastDay);
  }, [busy, firstDay, lastDay]);
  // One pass for the whole grid, not per cell: a band's label depends on the cell before it.
  const notes = dayNotes(days);
  const rangeLabel = mode === "week" ? weekLabel(days) : monthLabel(anchor);
  const maxVisible = mode === "week" ? Infinity : 3;
  // The range the summary speaks for: the month itself in month mode (not the spill-over days of
  // the weeks either side), the seven days in week mode.
  const rangeDays = mode === "week" ? days : days.filter((d) => d.getMonth() === anchor.getMonth());
  const range = { from: toISODate(rangeDays[0]), to: toISODate(rangeDays[rangeDays.length - 1]) };
  const rangeEvents = events.filter((e) => e.date && e.date >= range.from && e.date <= range.to);
  const rangeMeetings = appointments.filter((a) => a.date >= range.from && a.date <= range.to);
  const summaryLine = summary
    ? summary({ ...range, events: rangeEvents })
    : `${rangeEvents.length} אירועים · ${rangeMeetings.length} רשומות ביומן`;
  const weeks = days.length / 7;

  const step = (n: number) => {
    setOpenDay(null);
    setAnchor((d) => (mode === "week" ? addDays(d, n * 7) : addMonths(d, n)));
  };
  const switchMode = (m: Mode) => {
    setMode(m);
    setOpenDay(null);
  };
  const goToday = () => {
    setOpenDay(null);
    setAnchor(new Date());
  };
  // The popover's "פתיחה בתצוגת שבוע": the week that day is in.
  const openWeek = (iso: string) => {
    const [y, m, d] = iso.split("-").map(Number);
    setOpenDay(null);
    setMode("week");
    setAnchor(new Date(y, m - 1, d));
  };
  // "היום" is dead when today is already on screen. In week mode that is now a same-week test
  // rather than a same-day one: the grid snaps to Sunday, so any anchor inside this week shows it.
  const isCurrentRange =
    mode === "week"
      ? sameWeek(anchor, today)
      : anchor.getMonth() === today.getMonth() && anchor.getFullYear() === today.getFullYear();

  return (
    <div ref={rootRef} className="rounded-lg card px-3 py-5">
      {/* NO TITLE, THE MONTH IS THE HEADING (2026-10-30, the user: "remove the title 'החודש שלי' and
          put the month navigator like in billing"). The range itself stands where the title stood,
          between its two arrows in the /billing screen's own shape (app/(app)/billing/billing-
          screen.tsx) — → is the previous month in an RTL app, the arrows point where the months
          go — with the range's figures under it; the view and "היום" at the other end. */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 px-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1">
            <IconButton label={mode === "week" ? "השבוע הקודם" : "החודש הקודם"} onClick={() => step(-1)}>
              <ChevronRight className="h-4 w-4" strokeWidth={2} />
            </IconButton>
            <h3 className="min-w-[9rem] text-center font-display text-h2 text-ink">{rangeLabel}</h3>
            <IconButton label={mode === "week" ? "השבוע הבא" : "החודש הבא"} onClick={() => step(1)}>
              <ChevronLeft className="h-4 w-4" strokeWidth={2} />
            </IconButton>
          </div>
          <p className="nums mt-0.5 ps-9 text-sm text-muted">{pending ? <SkeletonText width="12rem" /> : summaryLine}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* The layers, before "היום", parted from the view's own controls by a hairline. */}
          <div className="flex flex-wrap items-center gap-1.5 border-e border-border-soft pe-2">
            <LayerToggle on={layers.events} icon={Sparkles} label={eventsLabel} onToggle={() => toggleLayer("events")} />
            <LayerToggle on={layers.diary} icon={CalendarDays} label="יומן" onToggle={() => toggleLayer("diary")} />
            {hasGoogle ? (
              <LayerToggle on={layers.google} icon={Lock} label="Google" onToggle={() => toggleLayer("google")} />
            ) : (
              // The calendar is half a picture until the person's own Google entries are on it (the
              // busy blocks below are how a day that looks free is not quietly double-booked). The
              // way to connect stands in the Google layer's place until the pull is on; never shown
              // where the server has no Google set up — settings would only say so.
              suggestGoogle && (
                <Link
                  href="/settings#calendar"
                  aria-label="חיבור יומן Google"
                  title="חיבור יומן Google - הפגישות שלך יופיעו ביומן הזה, והיומן יופיע ב-Google"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-pill border border-border bg-canvas transition-colors hover:border-accent-line hover:bg-accent-tint"
                >
                  <GoogleMark className="h-4 w-4" />
                </Link>
              )
            )}
          </div>
          <button
            type="button"
            onClick={goToday}
            disabled={isCurrentRange}
            className="rounded-pill border border-border px-3 py-1.5 text-sm font-medium text-ink-soft transition-colors hover:text-accent-hover disabled:cursor-default disabled:opacity-50 disabled:hover:text-ink-soft"
          >
            היום
          </button>
          <div className="flex gap-1 rounded-pill bg-bg p-1">
            {(["week", "month"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => switchMode(m)}
                aria-pressed={mode === m}
                className={
                  "rounded-pill px-3.5 py-1.5 text-sm transition-colors " +
                  (mode === m
                    ? "bg-surface font-semibold text-accent-hover shadow-floating"
                    : "text-ink-soft hover:text-accent-hover")
                }
              >
                {m === "week" ? "שבוע" : "חודש"}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto pb-1">
        {/* ONE GRID OF HAIRLINES (2026-10-30, the user: "why are the calendars different? some of the
            new calendar UI is good and looks clean"). The hall's month grid was the cleaner one —
            the weekday named once over its column instead of in all 42 cells, the days joined by
            hairlines rather than floating as 42 separate wells, one line per card — and the
            designer's had what the hall's lacked: week mode, the Hebrew calendar's periods as bands,
            Google's busy blocks, "היום". This is the two, one component, for both businesses.
            `min-w` holds the columns legible on a tablet; the wrapper scrolls sideways instead. */}
        <div className="min-w-[860px] rounded-md border border-border-soft">
          <div className="grid grid-cols-7 rounded-t-md border-b border-border-soft bg-inset">
            {WEEKDAYS.map((w) => (
              <div key={w} className="py-2 text-center text-xs font-semibold text-muted">
                {w}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {days.map((d, i) => {
              const iso = toISODate(d);
              // A layer taken off is gone from the cell, from its "+N" and from the day popover alike.
              const dayEvents = layers.events ? inOrder(eventsByDate.get(iso) ?? []) : [];
              const dayAppointments = layers.diary ? (appointmentsByDate.get(iso) ?? []) : [];
              const dayBusy = layers.google ? (busy.byDate.get(iso) ?? []) : [];
              const isToday = sameDay(d, today);
              const isPast = !isToday && iso < todayIso;
              const inMonth = mode === "week" || d.getMonth() === anchor.getMonth();
              const col = i % 7;
              const lastRow = Math.floor(i / 7) === weeks - 1;
              // Each kind gets its own allowance rather than sharing one, so a day with three
              // meetings on it can't push the wedding out of its own cell.
              const visible = dayEvents.slice(0, maxVisible);
              const visibleAppointments = dayAppointments.slice(0, mode === "week" ? maxVisible : 2);
              // ONE busy block visible in a month cell. These are the designer's private errands, not
              // the studio's work: they earn a place so a day that looks free is not quietly
              // double-booked, and they must not be the reason a wedding is hidden.
              const visibleBusy = dayBusy.slice(0, mode === "week" ? maxVisible : 1);
              // One "+N נוספים" for the whole day, counting every kind.
              const overflow =
                dayEvents.length - visible.length +
                (dayAppointments.length - visibleAppointments.length) +
                (dayBusy.length - visibleBusy.length);
              const isOpen = openDay?.iso === iso;
              const clash = layers.events ? clashOn(iso) : undefined;
              const note = notes[i];
              const dayLabel = d.toLocaleDateString("he-IL", { day: "numeric", month: "long" });

              return (
                <div
                  key={iso}
                  // A past day is crossed by a faint diagonal hatch — the cell's own background-image,
                  // so it lies UNDER the day's number and whatever the day held (dashboard-view-utils).
                  style={isPast ? PAST_DAY_HATCH : undefined}
                  className={
                    "group relative flex min-w-0 flex-col gap-1 border-border-soft p-1.5 " +
                    (mode === "week" ? "min-h-44 " : "min-h-32 ") +
                    (col !== 6 ? "border-e " : "") +
                    (!lastRow ? "border-b " : "") +
                    // The grid's rounded corners without clipping it: a day's "+" menu has to be
                    // able to open past the cell it stands in.
                    (lastRow && col === 0 ? "rounded-es-md " : "") +
                    (lastRow && col === 6 ? "rounded-ee-md " : "") +
                    // The day whose popover is open is lit, faintly, so the panel says which day it
                    // belongs to without a line drawn to it (today keeps its own, stronger wash).
                    (isToday ? "bg-accent-tint/50" : isOpen ? "bg-accent-tint/35" : !inMonth ? "bg-bg/60" : isPast ? PAST_DAY_FILL : "")
                  }
                >
                  {/* A fixed height: a day that offers "+" (a 28px button, hidden at rest) and a past
                      day that does not would otherwise centre their dates 2px apart. */}
                  <div className="flex h-7 items-center justify-between gap-1">
                    <span
                      className={
                        "nums inline-flex h-6 min-w-6 items-center justify-center rounded-pill px-1 text-xs font-semibold " +
                        (isToday ? "bg-cta font-bold text-on-cta" : inMonth ? "text-ink-soft" : "text-muted")
                      }
                    >
                      {d.getDate()}
                    </span>
                    {clash && (
                      <span
                        title={`${clash.count} אירועים באותו אזור ב${DAY_PART_LABEL[clash.part]}`}
                        className="me-auto flex min-w-0 items-center gap-1 rounded-sm bg-alert-tint px-1.5 py-0.5 text-[11px] leading-4 font-bold text-alert-ink"
                      >
                        <TriangleAlert className="h-3 w-3 shrink-0" strokeWidth={2.25} aria-hidden />
                        {/* A month's cell has room for two words beside its "+"; the whole sentence is said to a reader. */}
                        <span className="truncate" aria-hidden>{mode === "month" ? "אזור תפוס" : `${clash.count} באותו אזור ב${DAY_PART_LABEL[clash.part]}`}</span>
                        <span className="sr-only">{`${clash.count} אירועים באותו אזור ב${DAY_PART_LABEL[clash.part]}`}</span>
                      </span>
                    )}
                    {/* The write, beside the day it writes to. Quiet until the day is hovered so 42
                        plus signs don't compete with the month (shown at rest on every free day of a
                        hall's, they did) — never `hidden`: focus brings it back, and focus-within
                        keeps it while its menu is open. NOT ON A DAY THAT HAS BEEN AND GONE; today
                        still offers it. */}
                    {!isPast && (
                      <span className={pending ? "invisible" : "opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100"} aria-hidden={pending || undefined}>
                        {/* One quick-add menu for both businesses (board 4f, ./quick-add.ts), placed
                            against the window: the grid scrolls sideways, which clips anything hung
                            off a cell, and the menu is nine rows tall. */}
                        <Menu
                          label={`הוספה ב־${dayLabel}`}
                          heading={quickAddHeading(iso)}
                          icon={Plus}
                          items={addItems(iso)}
                          side={lastRow && mode === "month" ? "top" : "bottom"}
                          panelClassName="w-[232px]"
                          align="end"
                          fixed
                        />
                      </span>
                    )}
                  </div>

                  {note?.period && (
                    // Full-bleed against the cell's own p-1.5, so consecutive days join into one bar
                    // across the row. Height stays fixed whether or not this cell carries the label.
                    <div
                      className={"-mx-1.5 flex h-[18px] shrink-0 items-center px-2 " + (note.bandTheme?.band ?? "")}
                      title={note.title}
                    >
                      {note.showPeriodLabel && (
                        <span className="truncate text-[11px] font-bold leading-none">{note.period.short}</span>
                      )}
                    </div>
                  )}

                  {note?.holiday && (
                    <span
                      className={"flex items-center gap-1.5 rounded-sm px-1.5 py-1 " + note.chipTheme.chip}
                      title={note.title}
                    >
                      <span className={"h-1.5 w-1.5 shrink-0 rounded-full " + note.chipTheme.dot} aria-hidden />
                      <span className="truncate text-[11px] font-bold leading-none">{note.holiday}</span>
                    </span>
                  )}

                  {/* A past day's cards fade a little, but only a little: the hatch behind them is
                      already saying "this is behind us". */}
                  <div className={"flex flex-col gap-1.5" + (isPast ? " opacity-85" : "")}>
                    {visible.map((e) => (
                      <EventCard key={e.id} event={e} look={lookOf(e)} compact={mode === "month"} onClick={() => onOpenEvent(e)} />
                    ))}
                    {visibleAppointments.map((a) => (
                      <AppointmentChip
                        key={a.id}
                        appointment={a}
                        compact={mode === "month"}
                        onClick={() => onOpenAppointment(a)}
                      />
                    ))}
                    {visibleBusy.map((b) => (
                      <BusyChip key={b.id} block={b} compact={mode === "month"} />
                    ))}
                    {overflow > 0 && (
                      // Opens the whole day in a popover over the month (./day-popover.tsx); the row
                      // keeps its height. It used to expand IN PLACE, stretching all seven cells of
                      // the row and pushing the month down under the cursor. The popover is
                      // portalled, so the scroller below cannot clip it at the last column.
                      <button
                        type="button"
                        aria-haspopup="dialog"
                        aria-expanded={isOpen}
                        onClick={(ev) => {
                          const pill = ev.currentTarget;
                          setOpenDay((o) => (o?.iso === iso ? null : { iso, anchor: pill }));
                        }}
                        className={
                          "self-start rounded-pill px-2 py-[3px] text-[11px] font-bold transition-colors " +
                          (isOpen
                            ? "bg-accent-wash text-accent-deep outline-[1.5px] outline-accent"
                            : "bg-accent-tint text-accent-hover hover:bg-accent-wash")
                        }
                      >
                        {`+${overflow} נוספים`}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {openDay && (
        <DayPopover
          key={openDay.iso}
          iso={openDay.iso}
          anchor={openDay.anchor}
          events={layers.events ? inOrder(eventsByDate.get(openDay.iso) ?? []) : []}
          appointments={layers.diary ? (appointmentsByDate.get(openDay.iso) ?? []) : []}
          busy={layers.google ? (busy.byDate.get(openDay.iso) ?? []) : []}
          lookOf={lookOf}
          addItems={addItems}
          past={openDay.iso < todayIso}
          onOpenEvent={onOpenEvent}
          onOpenAppointment={onOpenAppointment}
          onWeek={() => openWeek(openDay.iso)}
          onClose={closeDay}
        />
      )}
    </div>
  );
}

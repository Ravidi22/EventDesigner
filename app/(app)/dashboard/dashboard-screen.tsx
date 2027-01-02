"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { EventSummary } from "@/lib/events/types";
import { markEventLost } from "@/lib/events/actions";
import { clearActiveEventId, loadActiveEventId, setActiveEventId } from "@/lib/events/storage";
import { useEvents } from "@/lib/events/use-events";
import type { Appointment, AppointmentKind } from "@/lib/appointments/types";
import { useAppointments } from "@/lib/appointments/use-appointments";
import type { BusyBlock } from "@/lib/google/types";
import { useBusy } from "@/lib/google/use-busy";
import { useVenues } from "@/lib/venues/use-venues";
import { useActiveVenueScope } from "@/lib/venues/use-active-venue-scope";
import { dayPartOf } from "@/lib/events/day-part";
import type { ColouredZone } from "@/lib/venues/zone-colour";
import type { CalendarZones } from "./zone-view";
import { CalendarCard } from "./calendar-card";
import { TodayFocus } from "./today-focus";
import { PhoneHome } from "./phone-home";
import { usePhone } from "@/lib/ui/use-phone";
import { EventDetailDrawer } from "./event-detail-drawer";
import { EventDialog } from "@/components/event-dialog";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { AppointmentDialog } from "./appointment-dialog";
import { EventDeleteDialog } from "./event-delete-dialog";
import { quickAddItems } from "./quick-add";
import { toISODate } from "./dashboard-view-utils";
import { useResolved } from "@/components/use-resolved";
import { DashboardPendingRegion } from "./dashboard-pending";
import { QuietDiary, diaryIsQuiet } from "./quiet-diary";
import { followLink, type LinkState } from "@/lib/events/event-link";

// F-1.1: the Dashboard's old event-card grid (filters, search, sort) moved off this screen — first
// to the Gantt tab, and now to the production runway (/production), which plans backward from each
// event's date instead of listing them.
// This screen is "my week" at a glance — today's events, today's meetings and the week ahead up top
// (three tiles, ./today-focus.tsx; the statistics card was dropped 2026-10-30, the user's call, and
// the week joined them 2026-11-10, board 1b), the week/month calendar below. A venue's invitation
// to design an evening is answered in the bell's sheet now, not in a strip over this page. There's
// no venue picker on this page anymore — every section scopes to whichever venue is active in the
// sidebar (useActiveVenueScope), the one shared source of truth also used by /production, so
// switching venues in the sidebar updates everything.
//
// It is also the only screen in the app that WRITES a meeting. Everything else here navigates:
// clicking an event opens its drawer or jumps into the meeting flow. Booking a meeting happens
// here, on the day it belongs to, because that is where a designer is standing when a client asks
// "can you do the 12th?".
/** What page.tsx reads, together, for a studio's dashboard. */
export interface StudioDashboardData {
  events: EventSummary[];
  appointments: Appointment[];
  busy: BusyBlock[];
  /** What the calendar colours an event by (lib/venues/zone-colours-read.ts), and where its evening starts. */
  zones: ColouredZone[];
  eveningFrom: string;
  googleConnected: boolean;
  suggestGoogle: boolean;
}

// The page hands its reads over as ONE pending promise (spec 2026-11-29 §3.6): until it lands the
// dashboard is its tiles' frames over the real calendar (./dashboard-pending.tsx).
export function DashboardScreen({
  data,
  busyWindow,
  initialEventId,
  notice,
  fresh = false,
}: {
  data: StudioDashboardData | Promise<StudioDashboardData>;
  busyWindow: { from: string; to: string };
  initialEventId?: string;
  notice?: ReactNode;
  /** The business is new and its first-event step is open (EVE-209): an empty diary is then one line. */
  fresh?: boolean;
}) {
  const { value, error, retry } = useResolved(data);
  // The frame and the line above the screen are drawn HERE, for both states: only the region under
  // them switches when the rows land, so nothing above it is mounted twice.
  return (
    <div className={PAGE_GUTTER + " not-print:max-md:flex not-print:max-md:flex-col"} aria-busy={!value && !error}>
      {notice}
      {value ? (
        <DashboardBody
          initialEvents={value.events}
          initialAppointments={value.appointments}
          initialBusy={value.busy}
          zones={value.zones}
          eveningFrom={value.eveningFrom}
          busyWindow={busyWindow}
          googleConnected={value.googleConnected}
          suggestGoogle={value.suggestGoogle}
          initialEventId={initialEventId}
          fresh={fresh}
        />
      ) : (
        <DashboardPendingRegion onRetry={error ? retry : undefined} />
      )}
    </div>
  );
}

function DashboardBody({
  initialEvents,
  initialAppointments,
  initialBusy,
  zones,
  eveningFrom,
  busyWindow,
  googleConnected,
  suggestGoogle = false,
  initialEventId,
  fresh,
}: {
  initialEvents: EventSummary[];
  initialAppointments: Appointment[];
  /** The signed-in designer's own Google entries, read on the server with everything else. */
  initialBusy: BusyBlock[];
  zones: ColouredZone[];
  eveningFrom: string;
  busyWindow: { from: string; to: string };
  /** Whether there is a connection with the pull switched on — see useBusy, which goes inert
   *  without one rather than asking the server the same empty question on every month click. */
  googleConnected: boolean;
  /** Google is set up on this deployment and this person's calendar pull is off — the calendar's
   *  header offers the way to turn it on (CalendarCard). */
  suggestGoogle?: boolean;
  /** `?event=` — a link that names an event (the notifications sheet's group header) opens its
   *  drawer on arrival. */
  initialEventId?: string;
  fresh: boolean;
}) {
  const router = useRouter();
  // Seeded by page.tsx's server-side read, so both lists are here for the first paint. The hooks
  // still own the mutations — booking and deleting a meeting go back through the server and return
  // the whole list, which is what keeps a laptop and a tablet in the same meeting agreeing.
  const { events, remove: removeEvent, reload: reloadEvents } = useEvents(initialEvents);
  const { appointments, save, remove } = useAppointments(initialAppointments);
  // The drawer's event, by id and read off the live list: an edit made from the drawer, a
  // confirmation, a delete — each re-reads the list, and the drawer shows (or leaves with) the row
  // as it now is rather than the snapshot it was opened on.
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    initialEventId && initialEvents.some((e) => e.id === initialEventId) ? initialEventId : null,
  );
  const selectedEvent = useMemo(() => events.find((e) => e.id === selectedId) ?? null, [events, selectedId]);
  const setSelectedEvent = (e: EventSummary | null) => setSelectedId(e?.id ?? null);
  // A second link while the screen is mounted is a new PROP, not a remount (the sheet lives in the
  // shell): adjusted during render when it changes, React's pattern for state that follows a prop.
  // Against the SERVER's list, and the next one too: the link arrives at once while the fresh list
  // still rides in the page's read, and an event created since this tab loaded is in that one only
  // (lib/events/event-link.ts).
  const [link, setLink] = useState<LinkState>({ linked: initialEventId, waiting: null });
  const step = followLink(link, initialEventId, initialEvents);
  if (step) {
    setLink(step.state);
    if (step.open) setSelectedId(step.open);
  }
  // Closing a drawer a link opened takes `?event=` off the address. Otherwise the prop never changes
  // again, and the same link pressed a second time would open nothing; a reload would also reopen it.
  // NOT when the drawer closes because it is navigating away (המשך, סטודיו, a review): a second
  // navigation discards the one in flight, and every way out of a linked drawer led back here.
  const closeDrawer = (reason?: "navigate") => {
    setSelectedId(null);
    if (initialEventId && reason !== "navigate") router.replace("/dashboard", { scroll: false });
  };
  // The details form, opened over the drawer to edit the event in place.
  const [editingEvent, setEditingEvent] = useState<EventSummary | null>(null);
  // The event the drawer has asked to delete. ONE dialog for the whole screen, and it is here
  // rather than inside the drawer because this is where the delete itself lives — the same split
  // the catalog makes between its card menu, its edit drawer and its one ConfirmDialog.
  const [deleting, setDeleting] = useState<EventSummary | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const busy = useBusy(initialBusy, busyWindow, googleConnected);
  const { activeVenueId } = useActiveVenueScope();
  const { venues } = useVenues();

  // The meeting dialog's state: which record it is editing (null = booking a new one) and, for a new
  // one, which day was clicked. Kept as one object so opening for a new meeting can't leave a stale
  // `editing` behind — the bug where clicking "+" on the 12th silently edits the meeting you opened
  // a minute ago.
  const [booking, setBooking] = useState<{
    editing: Appointment | null;
    date: string;
    /** Pre-attach the new meeting to this event — set when booking from an event's own drawer. */
    eventId?: string;
    /** The kind a new entry starts as — the quick-add menu's row. */
    kind?: AppointmentKind;
  } | null>(null);
  // A new event on a day the calendar's quick-add was opened on (board 4f) — the shell's own
  // "+ יצירת אירוע חדש" opens the same dialog without a date.
  const [creatingOn, setCreatingOn] = useState<string | null>(null);
  // The week tile's strip → the calendar shows that day's week. `n` counts the clicks, so the same
  // day pressed again jumps again after the calendar was paged away from it.
  const [jump, setJump] = useState<{ iso: string; n: number } | null>(null);
  const jumpTo = (iso: string) => setJump((j) => ({ iso, n: (j?.n ?? 0) + 1 }));

  // An event names its venue directly now (it occupies zones OF a venue), so scoping to the
  // sidebar's active venue is a field read — no hall→venue lookup table in between. One with no venue
  // yet shows on every venue's calendar, in grey: hidden, it was on none of them.
  const visibleEvents = useMemo(
    () => events.filter((e) => !e.archived && (!e.venueId || e.venueId === activeVenueId)),
    [events, activeVenueId],
  );

  const where = useMemo<CalendarZones>(
    () => ({ zones, venueId: activeVenueId, partOf: (e) => dayPartOf(e.time, eveningFrom) }),
    [zones, activeVenueId, eveningFrom],
  );

  // Meetings scope the same way: a meeting that names NO venue shows
  // on every venue's dashboard rather than on none. That is the prospect case — a first meeting
  // booked before anyone has decided where the wedding will be — and hiding it until a property is
  // chosen would lose exactly the meeting where the property gets chosen.
  const visibleAppointments = useMemo(
    () => appointments.filter((a) => !a.venueId || a.venueId === activeVenueId),
    [appointments, activeVenueId],
  );

  // The drawer's "מעבר לסקיצה", and now the only way into the meeting flow from this screen. Today's
  // Focus used to call this on a plain click, which meant one card on the dashboard navigated the
  // whole screen away while the card beside it opened a panel. EVERY event click here opens the
  // drawer instead — the quick look a day-of glance actually wants (the plan, the phone, the event's
  // own diary) — and the whole-screen jump is a deliberate second click rather than a stray first.
  const openEvent = (e: EventSummary, to: "/meeting" | "/outputs" | "/studio" | "/scene" = "/meeting") => {
    setActiveEventId(e.id);
    router.push(to);
  };

  // Every event reaching the drawer already belongs to activeVenueId (visibleEvents is filtered
  // to it), so there's one venue name to resolve, not one per event.
  // The one venue read in the app that used to happen during render. It is state now, because the
  // list comes from the server — the drawer shows the name once it arrives.
  const activeVenueName = useMemo(
    () => venues.find((v) => v.id === activeVenueId)?.name,
    [venues, activeVenueId],
  );

  // The open event's own diary, for the drawer. Off `appointments` rather than the venue-filtered
  // list: a meeting attached to this event belongs in its drawer whichever venue it was booked
  // under, and the event is the tighter filter anyway.
  const selectedEventAppointments = useMemo(
    () => (selectedEvent ? appointments.filter((a) => a.eventId === selectedEvent.id) : []),
    [appointments, selectedEvent],
  );

  const bookOn = (iso: string, kind?: AppointmentKind) => setBooking({ editing: null, date: iso, kind });
  const phone = usePhone();
  const quiet = diaryIsQuiet({ fresh, liveEvents: events.filter((e) => !e.archived).length, appointments, busyByDate: busy.byDate });
  const addItems = (iso: string) =>
    quickAddItems("studio", {
      kind: (k) => bookOn(iso, k),
      other: () => bookOn(iso),
      event: () => setCreatingOn(iso),
    });
  const bookToday = () => bookOn(toISODate(new Date()));
  const editAppointment = (a: Appointment) => setBooking({ editing: a, date: a.date });

  // From an event's drawer: a new meeting already attached to it. Dated TODAY, not on the event's
  // own day — you book the next sit-down for some time soon; the wedding is months out and is not
  // when you meet about it.
  const bookForEvent = (e: EventSummary) =>
    setBooking({ editing: null, date: toISODate(new Date()), eventId: e.id });
  // The event a booking is FOR may not be in the venue's list — a drawer opened from a notification
  // (`?event=`) can show an event of another venue. The dialog links only to what it is offered, so
  // that event is offered too, and the meeting takes its venue rather than the sidebar's.
  const bookingEvent = booking?.eventId ? events.find((e) => e.id === booking.eventId) : undefined;
  const bookingEvents = bookingEvent && !visibleEvents.includes(bookingEvent) ? [bookingEvent, ...visibleEvents] : visibleEvents;

  const confirmDelete = () => {
    const target = deleting;
    // Closed first and not awaited, like the catalog's: the row leaves the calendar the moment the
    // hook's list comes back, and a dialog still sitting over it reads as an unanswered question.
    setDeleting(null);
    setDeleteError(null);
    if (!target) return;
    // The pointer to "which event is open on this device" can outlive the event itself, and every
    // screen that resolves it would keep asking the server about a row that is gone.
    if (loadActiveEventId() === target.id) clearActiveEventId();
    void removeEvent(target.id).catch((e: unknown) => setDeleteError(e instanceof Error && e.message ? e.message : "מחיקת האירוע נכשלה - נסו שוב"));
  };

  return (
    <>
      {/* The delete is fire-and-forget (see confirmDelete), so a failure has nowhere else to land.
          A line at the top of the screen, the same shape the catalog's notice takes — not a dialog:
          the event is still on the calendar below, which is already the correction. */}
      {deleteError && (
        <p role="status" className="mb-6 rounded-md border border-alert bg-alert-tint px-4 py-2.5 text-sm font-medium text-alert-ink">
          {deleteError}
        </p>
      )}

      {/* A phone's own home (EVE-215). Both are drawn until the browser says which it is (usePhone). */}
      {phone !== false && (
        <div className="not-print:md:hidden">
          <PhoneHome
            events={visibleEvents}
            appointments={visibleAppointments}
            busy={busy}
            where={where}
            onOpenEvent={setSelectedEvent}
            onOpenAppointment={editAppointment}
            addItems={addItems}
            suggestGoogle={suggestGoogle}
            quiet={quiet ? <QuietDiary onBook={bookToday} /> : undefined}
          />
        </div>
      )}

      {phone !== true && (
      <div className="contents not-print:max-md:hidden">
      {/* `lg:`, not `sm:`, and three-up only at `xl:`. The row is measured against the CONTENT width,
          and the sidebar takes a fixed 258px out of it before this grid sees anything — at the sm
          breakpoint (640px viewport) each of two cards got about 147px, and three at lg would be
          about 205px each, narrower than the week's seven-day strip reads. Two-up at lg (the week
          spanning under them), three once there is genuinely room for three. */}
      {quiet ? (
        <QuietDiary onBook={bookToday} />
      ) : (
        <div className="mb-6 grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
          <TodayFocus
            where={where}
            events={visibleEvents}
            appointments={visibleAppointments}
            busy={busy.byDate.get(toISODate(new Date())) ?? []}
            onOpenEvent={setSelectedEvent}
            onOpenAppointment={editAppointment}
            onCreateAppointment={bookToday}
            onJump={jumpTo}
          />
        </div>
      )}

      <CalendarCard
        suggestGoogle={suggestGoogle}
        googleConnected={googleConnected}
        jump={jump}
        events={visibleEvents}
        appointments={visibleAppointments}
        busy={busy}
        where={where}
        onOpenEvent={setSelectedEvent}
        onOpenAppointment={editAppointment}
        addItems={addItems}
      />
      </div>
      )}

      <EventDetailDrawer
        event={selectedEvent}
        venueName={venues.find((v) => v.id === selectedEvent?.venueId)?.name}
        appointments={selectedEventAppointments}
        onClose={closeDrawer}
        onContinue={openEvent}
        onEdit={setEditingEvent}
        onOpenAppointment={editAppointment}
        onCreateAppointment={bookForEvent}
        onDelete={setDeleting}
        onEventChanged={() => void reloadEvents()}
      />

      <EventDeleteDialog
        event={deleting}
        onConfirm={confirmDelete}
        onMarkLost={async () => {
          const target = deleting;
          if (!target) return;
          await markEventLost(target.id);
          setDeleting(null);
          await reloadEvents();
        }}
        onClose={() => setDeleting(null)}
      />

      <EventDialog
        open={editingEvent !== null}
        event={editingEvent}
        onClose={() => setEditingEvent(null)}
        onSaved={() => void reloadEvents()}
      />

      <EventDialog open={creatingOn !== null} defaultDate={creatingOn ?? undefined} onClose={() => setCreatingOn(null)} />

      <AppointmentDialog
        open={booking !== null}
        appointment={booking?.editing ?? null}
        defaultDate={booking?.date ?? ""}
        defaultEventId={booking?.eventId}
        defaultKind={booking?.kind}
        defaultVenueId={bookingEvent?.venueId ?? activeVenueId ?? undefined}
        events={bookingEvents}
        appointments={appointments}
        busyOn={(d) => busy.byDate.get(d) ?? []}
        venueName={activeVenueName}
        googleSync={googleConnected}
        onSave={save}
        onDelete={remove}
        onClose={() => setBooking(null)}
      />
    </>
  );
}

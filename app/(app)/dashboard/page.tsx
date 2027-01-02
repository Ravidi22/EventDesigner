import type { Metadata } from "next";
import { requireHost } from "@/lib/auth/guard";
import { fetchEvents } from "@/lib/events/actions";
import { fetchAppointments } from "@/lib/appointments/actions";
import { fetchGoogleBusy, fetchGoogleStatus } from "@/lib/google/actions";
import { defaultBusyWindow } from "@/lib/google/mapping";
import { fetchBookings } from "@/lib/hosting/actions";
import { fetchMenu } from "@/lib/menus/actions";
import { fetchSetupRules } from "@/lib/settings/actions";
import { readZoneColours } from "@/lib/venues/zone-colours-read";
import { DashboardScreen, type StudioDashboardData } from "./dashboard-screen";
import { VenueDashboard, type VenueDashboardData } from "./venue-dashboard";
import { TwoStepNudge } from "@/components/two-step-nudge";
import { hasPasswordLogin } from "@/lib/auth/logins";
import { FirstStepsCard } from "@/components/first-steps";
import { readFirstSteps } from "@/lib/onboarding/reads";
import { nudgeWaits } from "@/lib/onboarding/steps";
import { readInquiries } from "@/lib/inquiries/reads";
import { ROLE_CAPABILITIES } from "@/lib/team/types";
import { InquiriesCard } from "./inquiries-card";

export const metadata: Metadata = { title: "Dashboard" };

// Both reads happen HERE, on the server, during the request that renders the screen — not in the
// mount effects of the hooks below it.
//
// The difference is not a matter of taste. A server action dispatched from the client is a POST, so
// it cannot begin until React has mounted, it can never be prefetched by <Link>, and Next runs them
// ONE AT A TIME per client — so the two reads this page used to make were strictly sequential, after
// the empty screen had already been painted. Promise.all here is genuine concurrency: one request,
// two queries in flight together.
//
// Venues are absent on purpose: the (app) layout already read them for the sidebar's switcher and
// the dashboard reads that same copy through VenuesProvider. Fetching them a third time here is
// exactly the duplication this change exists to remove.
export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  // Before the reads, not alongside them: the layout's guard runs in parallel with this file and
  // therefore cannot gate it. See lib/auth/guard.ts — it is free, and it is what turns a signed-out
  // visit into a redirect rather than "not signed in" thrown out of fetchEvents.
  const session = await requireHost();
  // `?event=<id>` opens that event's drawer (the notifications sheet links a studio's event here; a
  // venue's go to /bookings, which reads the same parameter).
  const params = await searchParams;
  const eventId = Array.isArray(params.event) ? params.event[0] : params.event;

  // The Google window is computed here so the server's read and the client hook's idea of "what is
  // already loaded" are the same range — see defaultBusyWindow.
  const today = new Date().toISOString().slice(0, 10);
  const busyWindow = defaultBusyWindow(today);
  // An owner whose account is guarded by a password alone (EVE-49): one line above the screen. Not
  // an owner who signs in only with Google — Google guards that account, and settings has no setup
  // to offer it (PR #6 review).
  // Above it, what a new business does first (EVE-37), until it has done it. Read together, and waited
  // for: a card arriving later would push the whole screen down. The reminder waits for the first REAL
  // event (EVE-209, nudgeWaits): on day one there is nothing in the account to protect yet.
  // First of all, a couple who wrote from the studio's own website (lib/inquiries). Names and prices: not crew's.
  const org = session.kind === "studio" && session.organizationKind === "studio" && ROLE_CAPABILITIES[session.role].money ? session.organizationId : null;
  const [passwordOnly, firstSteps, waiting] = await Promise.all([
    session.kind === "studio" && session.role === "owner" && !session.twoFactor ? hasPasswordLogin(session.userId) : false,
    readFirstSteps(session),
    // A failed read costs the card, never the page.
    org ? readInquiries(org, { waiting: true }).catch(() => []) : [],
  ]);
  // Both wait on the same thing: the business's first real event (a studio's event, a venue's booking).
  const waits = nudgeWaits(firstSteps);
  const nudge = passwordOnly && !waits;
  const notice =
    nudge || firstSteps || org ? (
      <>
        {/* Mounted with none waiting too: its drawer outlives the last row. */}
        {org && <InquiriesCard waiting={waiting} />}
        {/* On a phone, once there is a real event, the event and the calendar lead: the reminder and then
            what is left of the steps come after them (EVE-215). */}
        {firstSteps && (
          <div className={"contents" + (waits ? "" : " max-md:order-2 max-md:mt-6 max-md:block")}>
            <FirstStepsCard steps={firstSteps} dismissible />
          </div>
        )}
        {nudge && (
          <div className="contents max-md:order-1 max-md:mt-6 max-md:block">
            <TwoStepNudge />
          </div>
        )}
      </>
    ) : undefined;

  // A venue's home is the same screen on its own rows (./venue-dashboard.tsx): its bookings, the
  // menu they are sold from, the diary's tastings and tours, and the owner's Google busy blocks.
  //
  // The reads go to the screen as ONE pending promise and are NOT waited for (spec 2026-11-29 §3.6):
  // the tiles' frames and the real calendar are drawn at once, the rows when they land.
  if (session.organizationKind === "venue") {
    const data: Promise<VenueDashboardData> = Promise.all([
      fetchBookings(),
      fetchMenu(),
      fetchAppointments(),
      fetchGoogleBusy(busyWindow.from, busyWindow.to),
      fetchGoogleStatus(),
      session.organizationId ? readZoneColours(session.organizationId) : [],
    ]).then(([bookings, menu, appointments, busy, google, zones]) => ({
      bookings,
      appointments,
      busy,
      zones,
      dishes: menu.dishes,
      packages: menu.packages,
      googleConnected: google.connection?.pullEnabled ?? false,
      suggestGoogle: google.configured && !google.connection?.pullEnabled,
    }));
    return <VenueDashboard data={data} busyWindow={busyWindow} notice={notice} fresh={waits} />;
  }

  // Google joins the same Promise.all, and it is the one read here that can be SLOW — it talks to
  // somebody else's servers. It is safe in this position for one reason: fetchGoogleBusy resolves
  // to an empty array on every failure rather than rejecting (lib/google/sync.ts), so a Google
  // outage costs this page its overlay and its patience, never its render.
  // The venues' invitations are not read here any more: they are answered in the bell's sheet,
  // which reads them when it opens.
  const data: Promise<StudioDashboardData> = Promise.all([
    fetchEvents(),
    fetchAppointments(),
    fetchGoogleBusy(busyWindow.from, busyWindow.to),
    fetchGoogleStatus(),
    session.organizationId ? readZoneColours(session.organizationId) : [],
    fetchSetupRules(),
  ]).then(([events, appointments, busy, google, zones, rules]) => ({
    events,
    appointments,
    busy,
    zones,
    eveningFrom: rules.eveningFrom,
    googleConnected: google.connection?.pullEnabled ?? false,
    suggestGoogle: google.configured && !google.connection?.pullEnabled,
  }));

  return <DashboardScreen data={data} busyWindow={busyWindow} initialEventId={eventId} notice={notice} fresh={waits} />;
}

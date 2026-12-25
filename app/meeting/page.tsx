import type { Metadata } from "next";
import { Suspense } from "react";
import { MeetingScreen } from "./meeting-screen";
import { HallMeetingScreen } from "./hall-meeting-screen";
import { requireHost } from "@/lib/auth/guard";
import { fetchBookings } from "@/lib/hosting/actions";
import { fetchMenu } from "@/lib/menus/actions";
import { fetchVenues } from "@/lib/venues/actions";
import { VenuesProvider } from "@/lib/venues/use-venues";
import { ViewOnlyProvider } from "@/components/view-only";
import { StudioRoleProvider } from "@/components/studio-role-context";

export const metadata: Metadata = { title: "Meeting" };

// Meeting mode (docs/01 §3): the guided client-facing flow. Lives outside the (app) group on
// purpose — no management sidebar, no internal data on a screen the client watches. Outside the
// shell means outside the layout that checks the session, so it checks its own.
//
// A hall has one too (2026-10-30): the booking's steps full-screen (./hall-meeting-screen.tsx), on
// `?event=<id>` or a new booking (`?date=` seeds its day). Its reads happen here, like /bookings'.
//
// An Eve operator's read-only view (EVE-41) reaches it too: ViewOnlyProvider turns a refused step into
// the view's toast instead of a raw error (PR #118 review). No band here: the client may be watching.
export default async function MeetingPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const session = await requireHost();
  if (session.organizationKind === "venue") {
    const params = await searchParams;
    const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
    const eventId = one(params.event);
    const date = one(params.date);
    const [bookings, menu, venues] = await Promise.all([fetchBookings(), fetchMenu(), fetchVenues()]);
    const booking = (eventId && bookings.find((b) => b.event.id === eventId)) || null;
    return (
      <ViewOnlyProvider viewing={!!session.viewing}>
        <VenuesProvider initialVenues={venues}>
          <HallMeetingScreen
            booking={booking}
            seed={date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? { date } : undefined}
            dishes={menu.dishes}
            packages={menu.packages}
          />
        </VenuesProvider>
      </ViewOnlyProvider>
    );
  }
  // Outside the (app) layout, so the role goes down from here (components/studio-role-context.tsx):
  // the quote stage draws no quote for crew, the design stage offers crew no studio-wide save (EVE-172).
  return (
    <ViewOnlyProvider viewing={!!session.viewing}>
      <StudioRoleProvider role={session.role}>
        <Suspense>
          <MeetingScreen owner={session.role === "owner"} />
        </Suspense>
      </StudioRoleProvider>
    </ViewOnlyProvider>
  );
}

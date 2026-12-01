import type { Metadata } from "next";
import { requireOrgKind } from "@/lib/auth/guard";
import { fetchBookings } from "@/lib/hosting/actions";
import { fetchMenu } from "@/lib/menus/actions";
import { fetchAppointments } from "@/lib/appointments/actions";
import { BookingsScreen, type BookingsData } from "../bookings-screen";

export const metadata: Metadata = { title: "אירועים · Eve" };

// A venue's book of evenings (lib/hosting). Read here, on the server, in one request: the bookings,
// the menu their packages and dishes are named from, and the diary's sittings for their drawers —
// and NOT waited for (spec 2026-11-29 §3.6): one pending promise, streamed in the same response, so
// the bar is drawn at once and the evenings when they land.
//
// In the (list) route group, with its loading.tsx, so that boundary covers THIS page only — at
// bookings/ it also wrapped ./[id]/sketch, which then opened on the list's skeleton.
export default async function BookingsPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  await requireOrgKind(["venue"]);
  const params = await searchParams;
  const event = Array.isArray(params.event) ? params.event[0] : params.event;
  const data: Promise<BookingsData> = Promise.all([fetchBookings(), fetchMenu(), fetchAppointments()]).then(
    ([bookings, menu, appointments]) => ({ bookings, appointments, dishes: menu.dishes, packages: menu.packages }),
  );
  return <BookingsScreen data={data} openEventId={event} />;
}

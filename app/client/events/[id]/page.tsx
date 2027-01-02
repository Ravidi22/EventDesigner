import type { Metadata, Viewport } from "next";
import { notFound, redirect } from "next/navigation";
import { requireClient } from "@/lib/auth/guard";
import { hasPasswordLogin } from "@/lib/auth/logins";
import { fetchClientSketch, fetchClientStatus, fetchMyEvents } from "@/lib/client-portal/actions";
import { NO_INDEX } from "@/lib/seo/site";
import { StudioClosed, closedStudioEvent } from "../../studio-closed";
import { ClientEvent } from "./client-event";

// A token page: whoever holds the link reads it, and no search engine lists it (EVE-48).
export const metadata: Metadata = { title: "My Event", robots: NO_INDEX };
/** Under a phone's rounded corners and home bar, as the studio (app/(app)/layout.tsx). */
export const viewport: Viewport = { viewportFit: "cover" };

// One event, as its client sees it, in the client's shell (../../client-shell.tsx).
//
// Read on the SERVER (fetchClientSketch: the event_clients join is the permission check; an event that
// is not shared with this person is a 404, not an error page that admits it exists). The screens are
// client components: one of them is a canvas.
export default async function ClientEventPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string | string[]; comment?: string | string[] }> }) {
  const session = await requireClient();
  const { id } = await params;
  const { tab, comment } = await searchParams;
  // A comment's link from before the sketch had an address of its own, in a mail already sent.
  if (typeof comment === "string" && !tab) redirect(`/client/events/${encodeURIComponent(id)}?tab=sketch&comment=${encodeURIComponent(comment)}`);
  const [sketch, status, mine, needsPassword] = await Promise.all([
    fetchClientSketch(id).catch(() => null),
    fetchClientStatus(id).catch(() => null),
    fetchMyEvents(),
    hasPasswordLogin(session.userId),
  ]);
  if (!sketch || !status) {
    // A studio that closed its business answers as for an unknown event; say why (EVE-22).
    const gone = await closedStudioEvent(id);
    if (gone) return <StudioClosed person={{ name: session.name, email: session.email, needsPassword }} studioName={gone.studioName} />;
    notFound();
  }
  return <ClientEvent sketch={sketch} status={status} person={{ name: session.name, email: session.email, needsPassword }} others={mine.length > 1} />;
}

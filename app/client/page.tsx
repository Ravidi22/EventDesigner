import type { Metadata, Viewport } from "next";
import { redirect } from "next/navigation";
import { requireClient } from "@/lib/auth/guard";
import { fetchMyEvents } from "@/lib/client-portal/actions";
import { hasPasswordLogin } from "@/lib/auth/logins";
import { ClientHome } from "./client-home";
import { NO_INDEX } from "@/lib/seo/site";

// A token page: whoever holds the link reads it, and no search engine lists it (EVE-48).
export const metadata: Metadata = { title: "My Event", robots: NO_INDEX };

export const viewport: Viewport = { viewportFit: "cover" };

// The client's way in. With one event there is nothing to choose, so it opens; with none or several, this
// is the list. Read on the SERVER: two or three facts about each event, and no canvas.
export default async function ClientPage() {
  const session = await requireClient();
  const [eventList, needsPassword] = await Promise.all([fetchMyEvents(), hasPasswordLogin(session.userId)]);
  if (eventList.length === 1 && !eventList[0].studioClosed) redirect(`/client/events/${eventList[0].id}`);
  return <ClientHome person={{ name: session.name, email: session.email, needsPassword }} events={eventList} />;
}

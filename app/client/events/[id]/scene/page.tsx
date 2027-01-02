import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { requireClient } from "@/lib/auth/guard";
import { fetchClientScene, fetchClientStatus, fetchMyEvents } from "@/lib/client-portal/actions";
import { StudioClosed, closedStudioEvent } from "../../../studio-closed";
import { hasPasswordLogin } from "@/lib/auth/logins";
import { ClientSceneView } from "@/components/scene/client-scene-view";
import { SURFACE_FRAME } from "@/components/page-gutter";
import { NO_INDEX } from "@/lib/seo/site";
import { EventShell } from "../event-shell";
import { SceneStrip } from "./scene-strip";

// A token page: whoever holds the link reads it, and no search engine lists it (EVE-48).
export const metadata: Metadata = { title: "My Event in 3D", robots: NO_INDEX };
export const viewport: Viewport = { viewportFit: "cover" };

// The client's event in 3D (spec §6.3): the same view the no-login link shows (one component, one
// server assembly — lib/scene/reads.ts), behind the portal's own login. Read on the server; the
// event_clients join in fetchClientScene is the permission check, and an event not shared with
// this person is a 404.
export default async function ClientScenePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ mine?: string | string[] }> }) {
  const session = await requireClient();
  const { id } = await params;
  const { mine } = await searchParams;
  const [scene, status, all, needsPassword] = await Promise.all([
    fetchClientScene(id, mine === "1").catch(() => null),
    fetchClientStatus(id).catch(() => null),
    fetchMyEvents(),
    hasPasswordLogin(session.userId),
  ]);
  if (!scene || !status) {
    // A studio that closed its business answers as for an unknown event; say why (EVE-22).
    const gone = await closedStudioEvent(id);
    if (gone) return <StudioClosed person={{ name: session.name, email: session.email, needsPassword }} studioName={gone.studioName} />;
    notFound();
  }
  const { event, studio, shows } = scene;

  return (
    <EventShell
      person={{ name: session.name, email: session.email, needsPassword }}
      event={{ id: event.id, venueName: event.venueName, date: event.date, studio, others: all.length > 1 }}
      status={status}
      here="scene"
    >
      <div className={SURFACE_FRAME}>
        <div className="phone-canvas h-full">
          {/* A room of its own for each: its catalog is primed once, as it mounts. */}
          <ClientSceneView key={shows ?? "studio"} scene={scene} strip={<SceneStrip eventId={event.id} shows={shows} />} />
        </div>
      </div>
    </EventShell>
  );
}

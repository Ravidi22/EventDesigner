import Link from "next/link";
import { DoorClosed } from "lucide-react";
import { buttonClass } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { fetchMyEvents } from "@/lib/client-portal/actions";
import { named } from "@/lib/account/words";
import { ClientHomeShell, type ClientPerson } from "./client-shell";

// What a client's event page shows once the studio closed its business (EVE-22, spec §5.3): the
// sketch and the 3D answer as for an unknown event, so the page says why instead of a 404.

/** The client's event, when its studio closed — null for an event that is simply not theirs. */
export async function closedStudioEvent(eventId: string) {
  const mine = await fetchMyEvents();
  return mine.find((e) => e.id === eventId && e.studioClosed) ?? null;
}

export function StudioClosed({ person, studioName }: { person: ClientPerson; studioName: string }) {
  return (
    <ClientHomeShell here="events" title="האירוע שלכם" person={person}>
      <div className={PAGE_GUTTER}>
        <div className="rounded-lg card">
          <EmptyState
            icon={DoorClosed}
            title="הסטודיו סגר את החשבון"
            body={`${studioName ? named(studioName) : "הסטודיו"} סגר את החשבון שלו ב־Eve, והסקיצה והתלת־ממד של האירוע כבר לא זמינים כאן. שאלות על האירוע - לסטודיו, ישירות.`}
            action={
              <Link href="/client" className={buttonClass("outline", "md")}>
                חזרה לאירועים שלי
              </Link>
            }
          />
        </div>
      </div>
    </ClientHomeShell>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Armchair } from "lucide-react";
import { requireDesigner } from "@/lib/auth/guard";
import { formatEventDate } from "@/lib/events/types";
import { fetchSeating, fetchSeatingPlan } from "@/lib/seating/actions";
import { buttonClass } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { CANVAS_PAGE } from "@/components/page-gutter";
import { SeatingScreen } from "@/components/seating/seating-screen";

export const metadata: Metadata = { title: "Seating" };

// One event's guest list and who sits where, for the studio (EVE-213, spec §4.3). The event is in the
// URL, not the device's open one: the bell and the event drawer both open a named event. Crew is told
// why there is nothing here (names are for whoever greets the guests, DECIDE 2).
export default async function SeatingPage({ searchParams }: { searchParams: Promise<{ event?: string | string[]; table?: string | string[] }> }) {
  const session = await requireDesigner();
  const { event, table } = await searchParams;
  const id = typeof event === "string" ? event : "";
  const crew = session.role === "crew";
  const view = id && !crew ? await fetchSeating(id).catch(() => null) : null;
  if (!view) {
    return (
      <div className={CANVAS_PAGE}>
        <EmptyState
          icon={Armchair}
          title={crew ? "רשימת האורחים פתוחה לבעלים ולמעצבים" : "לא נבחר אירוע"}
          body={crew ? "מספר האורחים בכל שולחן מופיע בסקיצה." : "פותחים את ההושבה מתוך כרטיס האירוע."}
          action={
            <Link href="/dashboard" className={buttonClass("outline", "sm")}>
              ללוח הבקרה
            </Link>
          }
        />
      </div>
    );
  }
  return (
    <div className={`${CANVAS_PAGE} gap-3`}>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-soft">
        <Link href={`/dashboard?event=${view.eventId}`} className="inline-flex min-h-8 items-center gap-1.5 font-semibold text-accent hover:text-accent-hover">
          <ArrowRight className="h-4 w-4" strokeWidth={2} />
          חזרה לאירוע
        </Link>
        <span>
          <bdi className="font-semibold text-ink">{view.event.title}</bdi>
          {view.event.date && ` · ${formatEventDate(view.event.date)}`}
        </span>
      </p>
      <SeatingScreen key={view.eventId} initial={view} plan={await fetchSeatingPlan(id)} openAt={typeof table === "string" ? table : undefined} />
    </div>
  );
}

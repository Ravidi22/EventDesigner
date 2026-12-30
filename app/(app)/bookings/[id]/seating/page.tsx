import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { requireOrgKind } from "@/lib/auth/guard";
import { fetchHallSeating } from "@/lib/seating/actions";
import { CANVAS_PAGE } from "@/components/page-gutter";
import { SeatingScreen } from "@/components/seating/seating-screen";

export const metadata: Metadata = { title: "Seating" };

// The linked designer's guest list and seating, for the hall (EVE-213, spec §4.4): read only. The action
// proves the booking is this venue's and its link is active; an evening without one is a 404.
export default async function BookingSeatingPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOrgKind(["venue"]);
  const { id } = await params;
  const seating = await fetchHallSeating(id).catch(() => null);
  if (!seating) notFound();
  return (
    <div className={`${CANVAS_PAGE} gap-3`}>
      <div className="flex flex-wrap items-center gap-3">
        <Link href={`/bookings?event=${id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:text-accent-hover">
          <ArrowRight className="h-4 w-4" strokeWidth={2} />
          חזרה לאירוע
        </Link>
        {seating.plan && (
          <p className="text-sm text-ink-soft">
            ההושבה של <span className="font-semibold text-ink">{seating.plan.studioName}</span>
          </p>
        )}
      </div>
      <SeatingScreen initial={seating.view} plan={seating.plan} />
    </div>
  );
}

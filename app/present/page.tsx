import type { Metadata } from "next";
import { PresentScreen } from "./present-screen";
import { requireHost } from "@/lib/auth/guard";
import { ViewOnlyProvider } from "@/components/view-only";

export const metadata: Metadata = { title: "Presentation" };

// Full-screen presentation mode (F-2.4) — deliberately OUTSIDE the app shell. `?p=<id>` opens
// a specific presentation; otherwise the first. `?meeting=1` is set only when opened from the
// meeting flow — that's what turns on the like / "תיק האירוע" affordance (a studio preview of
// the same presentation has no client and no event to save into). searchParams is a promise
// in Next 16.
export default async function PresentPage({ searchParams }: { searchParams: Promise<{ p?: string; meeting?: string }> }) {
  // Outside the (app) group, so it does not inherit that layout's session check — see lib/auth/guard.
  // A venue presents too: its dishes and its hall, dressed, to a couple on a tour or at a tasting.
  // An Eve operator's read-only view (EVE-41): a refused like shows the view's toast (PR #118 review).
  const session = await requireHost();
  const { p, meeting } = await searchParams;
  return (
    <ViewOnlyProvider viewing={!!session.viewing}>
      <PresentScreen presentationId={p ?? null} meeting={meeting === "1"} />
    </ViewOnlyProvider>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { requireHost } from "@/lib/auth/guard";
import { fetchDocument } from "@/lib/billing/actions";
import { withIssuer } from "@/lib/billing/entities";
import { fetchSettings } from "@/lib/settings/actions";
import { fetchVenues } from "@/lib/venues/actions";
import { DocumentView } from "./document-view";
import { DocumentPending } from "./document-pending";

export const metadata: Metadata = { title: "Billing Document" };

// One billing document: the page as it prints, and what may still be done to it (markOriginal,
// markSent, cancel, credit, the allocation number). Owners and designers only, like the ledger.
//
// The crew redirect and the id check run first; the document is then read under a <Suspense> whose
// fallback is the page's own pending view (spec 2026-11-29 §3.6 — a region that is only read), so the
// control card and the A4 sheet are drawn at once and a missing document is still a 404.
export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireHost();
  if (session.role === "crew") redirect("/dashboard");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  return (
    <Suspense fallback={<DocumentPending />}>
      <DocumentLoaded id={id} />
    </Suspense>
  );
}

async function DocumentLoaded({ id }: { id: string }) {
  const [view, settings, venues] = await Promise.all([fetchDocument(id), fetchSettings(), fetchVenues()]);
  if (!view) notFound();
  const venueName = view.event.venueId ? venues.find((v) => v.id === view.event.venueId)?.name : undefined;
  // The seller printed is the document's OWN (its frozen issuer — the studio or one of its legal
  // entities, EVE-136), laid over the studio's brand; one issued before that reads the studio's.
  return <DocumentView view={view} settings={withIssuer(settings, view.issuer)} venueName={venueName} />;
}

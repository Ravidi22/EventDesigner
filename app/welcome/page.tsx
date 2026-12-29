import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/guard";
import { BUSINESS_PARAM, ORG_HOME, businessFrom } from "@/lib/auth/kinds";
import { invitedAddress, requestOf, waitlistActive } from "@/lib/access/gate";
import { acceptedTerms } from "@/lib/auth/new-account";
import { LEGAL_VERSION, legalPublished } from "@/lib/legal/status";
import { waitingLinkInvites } from "@/lib/event-links/sync";
import { WelcomeScreen } from "./welcome-screen";

export const metadata: Metadata = { title: "Welcome" };

// The step between a new studio account and its dashboard: name the business, and the studio
// comes into being (completeOnboarding, lib/auth/actions.ts). The (app) layout sends a studio
// account with no organisation here; anyone else who lands here is sent where they belong.
//
// While the waitlist holds (lib/access/, spec 2026-12-04) the form sends a REQUEST instead, and a
// person whose request waits sees the waiting card on every visit until an operator approves —
// approving opens the business, and the next visit lands in it (the redirect below).
export default async function WelcomePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireSession();
  if (session.kind !== "studio") redirect("/client");
  if (session.organizationId) redirect(ORG_HOME[session.organizationKind ?? "studio"]);

  const held = (await waitlistActive()) && !(await invitedAddress(session.email));
  const request = held ? await requestOf(session.userId) : null;
  const waiting = request && !request.approvedAt ? { studioName: request.studioName, orgKind: request.orgKind } : null;
  // A Google sign-up came in with no form: the terms are asked here (once published).
  const askTerms = legalPublished() && !(await acceptedTerms(session.userId, LEGAL_VERSION));
  // A hall named this address the designer of an evening (EVE-45): the form leads with the studio,
  // and says whose invitation waits — opening a hall or a supplier here would leave it unanswered.
  const invitedBy = await waitingLinkInvites(session.email);
  // The page that led to sign-up said which business it is about (EVE-32).
  const asked = businessFrom((await searchParams)[BUSINESS_PARAM]);
  return <WelcomeScreen name={session.name ?? ""} held={held} waiting={waiting} askTerms={askTerms} invitedBy={invitedBy} asked={asked} />;
}

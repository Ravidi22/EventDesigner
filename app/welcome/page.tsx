import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/guard";
import { ORG_HOME } from "@/lib/auth/kinds";
import { invitedAddress, requestOf, waitlistActive } from "@/lib/access/gate";
import { acceptedTerms } from "@/lib/auth/new-account";
import { LEGAL_VERSION, legalPublished } from "@/lib/legal/status";
import { WelcomeScreen } from "./welcome-screen";

export const metadata: Metadata = { title: "Welcome" };

// The step between a new studio account and its dashboard: name the business, and the studio
// comes into being (completeOnboarding, lib/auth/actions.ts). The (app) layout sends a studio
// account with no organisation here; anyone else who lands here is sent where they belong.
//
// While the waitlist holds (lib/access/, spec 2026-12-04) the form sends a REQUEST instead, and a
// person whose request waits sees the waiting card on every visit until an operator approves —
// approving opens the business, and the next visit lands in it (the redirect below).
export default async function WelcomePage() {
  const session = await requireSession();
  if (session.kind !== "studio") redirect("/client");
  // A business is open already: its own home. EXCEPT in the answer to the very request that opened it —
  // completeOnboarding revalidates, so its response re-renders this page, and a redirect in it would
  // whisk the person off the screen before the doors of their hall have opened. That screen leaves by
  // itself (welcome-screen.tsx, `opened`).
  const opening = (await headers()).has("next-action");
  if (session.organizationId && !opening) redirect(ORG_HOME[session.organizationKind ?? "studio"]);

  const held = (await waitlistActive()) && !(await invitedAddress(session.email));
  const request = held ? await requestOf(session.userId) : null;
  const waiting = request && !request.approvedAt ? { studioName: request.studioName, orgKind: request.orgKind } : null;
  // A Google sign-up came in with no form: the terms are asked here (once published).
  const askTerms = legalPublished() && !(await acceptedTerms(session.userId, LEGAL_VERSION));
  // The date on the sheet's title block, read once here so the server's paint and the browser's agree.
  const today = new Intl.DateTimeFormat("he-IL", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Jerusalem" }).format(new Date());
  return <WelcomeScreen name={session.name ?? ""} today={today} held={held} waiting={waiting} askTerms={askTerms} />;
}

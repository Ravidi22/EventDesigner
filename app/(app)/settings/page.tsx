import type { Metadata } from "next";
import { requireStudio } from "@/lib/auth/guard";
import { fetchCheckpointOffsets, fetchSettings, fetchSetupRules, fetchStageRules } from "@/lib/settings/actions";
import { fetchCurrentMember, fetchMembers } from "@/lib/team/actions";
import { fetchGoogleStatus } from "@/lib/google/actions";
import { fetchCounters } from "@/lib/billing/actions";
import { fetchLegalEntities } from "@/lib/billing/entity-actions";
import { emailEnabled } from "@/lib/email/config";
import { hasPasswordLogin } from "@/lib/auth/logins";
import { twoStepFacts } from "@/lib/auth/two-factor-actions";
import { checkRedirectUri, googleConfig } from "@/lib/google/config";
import { redirectUriBlocks } from "@/lib/google/types";
import { supportFrom } from "@/lib/help/support";
import { readFirstSteps } from "@/lib/onboarding/reads";
import { sampleState } from "@/lib/onboarding/sample-write";
import { showsAiSection } from "@/lib/ai-connections/section";
import { ROLE_CAPABILITIES } from "@/lib/team/types";
import { SettingsScreen, type SettingsData } from "./settings-screen";

export const metadata: Metadata = { title: "Settings" };

// Business details (F-8.1), the studio's people (F-8.2) and venue sharing (F-8.3).
//
// The three reads shared by more than one section happen here, once, in parallel — not in the mount
// effect of whichever section you happened to open. `fetchCurrentMember` in particular was being
// asked for by three separate sections, and `fetchMembers` by two; each pair sat behind its own POST
// because the client dispatches server actions one at a time.
//
// TWO THINGS ARE DELIBERATELY ABSENT. The meeting flow, because the (app) layout already read it and
// every section reads that copy through useMeetingFlow(). The venue list, for the same reason, via
// VenuesProvider. Adding them here would reintroduce exactly the duplication this removes.
//
// The per-venue grants stay where they are: they depend on which property is selected, which is a
// per-device pointer this browser holds, so the server has nothing to resolve them against.
export default async function SettingsPage() {
  // The layout's guard races this file rather than gating it — see lib/auth/guard.ts.
  const session = await requireStudio();
  const kind = session.organizationKind ?? "studio";
  // The sample outlives the checklist: a studio past its first weeks may still want it, or want it gone.
  const draws = kind === "studio" && session.role !== "crew" && !!session.organizationId;
  // NOT waited for (spec 2026-11-29 §3.6): one pending promise, streamed in the same response — the
  // nav is drawn at once, the panel when the reads land.
  const data: Promise<SettingsData> = Promise.all([
    fetchSettings(),
    fetchCurrentMember(),
    fetchMembers(),
    // Joins the same parallel read for the same reason as the other three — and this one would
    // otherwise be the most expensive section to open, since it is the only one whose state lives
    // partly at Google.
    fetchGoogleStatus(),
    // Reads the same studio_settings row fetchSettings already touched, which looks like one query
    // too many — but it is one more column off a row Postgres has in memory, and the alternative is
    // widening BusinessSettings with a field only one section wants. It joins the parallel read
    // rather than the checkpoint section's mount, for the reason above.
    fetchCheckpointOffsets(),
    fetchStageRules(),
    fetchSetupRules(),
    // The document series' next numbers, for the billing section — one small read, same reason. Not
    // for crew: its billing section is one line, and fetchCounters refuses the role (EVE-172).
    ROLE_CAPABILITIES[session.role].money ? fetchCounters() : Promise.resolve([]),
    // Whether the delete question asks for a password (a Google-only account has none).
    hasPasswordLogin(session.userId),
    // Two-step sign-in's facts while it is on (EVE-49): since when, and backup codes left.
    twoStepFacts(),
    // The legal entities (EVE-136), for the billing section. Crew is refused the billing: an empty list.
    fetchLegalEntities().catch(() => []),
    // The help section (EVE-38): what is left of the first steps, and the sample. Neither may cost the
    // settings their page, so a failed read is an absent card.
    readFirstSteps(session),
    draws ? sampleState(session.organizationId!).catch(() => null) : null,
  ]).then(([settings, me, members, google, offsets, stageRules, setupRules, counters, needsPassword, twoStep, entities, firstSteps, sample]) => ({
    settings,
    me,
    members,
    google,
    offsets,
    stageRules,
    setupRules,
    counters,
    needsPassword,
    twoStep,
    entities,
    help: {
      kind,
      support: supportFrom(process.env),
      email: session.email,
      firstSteps,
      sample: sample ? { made: sample.event ? { eventId: sample.ids.eventId, venueId: sample.ids.venueId } : null } : null,
    },
  }));
  // The same test the sign-in page makes before it offers Google.
  const googleAuth = googleConfig();
  const googleSignIn = googleAuth !== null && !redirectUriBlocks(checkRedirectUri(googleAuth));
  return (
    <SettingsScreen
      data={data}
      emailEnabled={emailEnabled()}
      twoFactor={session.twoFactor}
      googleSignIn={googleSignIn}
      // Whoever may connect (the approval page's and /api/mcp's answer: on the beta list, a studio or
      // a supplier, a role that edits the catalog) — and, off the beta, whoever still has a connection
      // to end: ending one never waits on the beta (PR #57 review). A database read only in that case.
      aiConnections={await showsAiSection(session)}
    />
  );
}

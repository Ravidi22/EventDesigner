"use client";

import { useState } from "react";
import { useMounted } from "@/lib/use-mounted";
import type { BusinessSettings } from "@/lib/settings/types";
import type { CheckpointOffsets } from "@/lib/production/runway";
import type { GoogleStatus } from "@/lib/google/actions";
import type { StudioMember } from "@/lib/team/types";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { BusinessSection } from "./business-section";
import { BillingSection } from "./billing-section";
import { BrandingSection } from "./branding-section";
import type { SeriesCounter } from "@/lib/billing/actions";
import { AccountSection } from "./account-section";
import type { TwoStepFacts } from "./two-step-section";
import { MeetingSection } from "./meeting-section";
import { CheckpointsSection } from "./checkpoints-section";
import { StagesSection } from "./stages-section";
import type { StageRules } from "@/lib/settings/actions";
import { TeamSection } from "./team-section";
import { SharingSection } from "./sharing-section";
import { CalendarSection } from "./calendar-section";
import { ExportSection } from "./export-section";
import { AuditSection } from "./audit-section";
import { CloseSection } from "./close-section";
import { useAccountExport } from "@/components/account-export";
import { Button } from "@/components/button";
import { useResolved } from "@/components/use-resolved";
import { SettingsNav, SettingsPanelSkeleton, useSettingsSections, type SectionId } from "./settings-pending";

/** What page.tsx reads, together — the reads more than one section shares (see page.tsx). */
export interface SettingsData {
  settings: BusinessSettings;
  counters: SeriesCounter[];
  me: StudioMember | null;
  members: StudioMember[];
  google: GoogleStatus;
  offsets: CheckpointOffsets;
  stageRules: StageRules;
  /** The signed-in person signs in with a password — the delete question asks for it. */
  needsPassword: boolean;
  /** Two-step sign-in's facts while it is on (EVE-49). */
  twoStep: TwoStepFacts;
}

// The shared reads arrive from page.tsx — as ONE pending promise, not waited for (spec 2026-11-29
// §3.6) — and are handed to whichever section is open. Until they land the nav is real and the panel
// is the business section's frame (./settings-pending.tsx). Sections mount one at a time (only the
// selected one renders below), so seeding them here is also what makes SWITCHING sections instant.
export function SettingsScreen({
  data,
  emailEnabled,
  twoFactor,
  googleSignIn,
}: {
  data: SettingsData | Promise<SettingsData>;
  /** Whether this deployment can send mail — the team section offers "send by email" only then. */
  emailEnabled: boolean;
  /** Two-step sign-in (EVE-49): on or off for this person. */
  twoFactor: boolean;
  /** Google sign-in is offered on this deployment — the two-step note says it asks for no code. */
  googleSignIn: boolean;
}) {
  const { value, error, retry } = useResolved(data);
  // The section lives in the hash rather than in a query param: it makes /settings#sharing
  // linkable from the venue plan editor without pulling this client screen into the
  // useSearchParams / Suspense dance for one string. Read in render after mount; a click wins.
  const mounted = useMounted();
  const owner = value?.me?.role === "owner";
  const sections = useSettingsSections(owner);
  // Held here, not in the export section: switching sections must not stop a download.
  const exporter = useAccountExport();
  const fromHash = mounted ? window.location.hash.slice(1) : "";
  const [picked, setSection] = useState<SectionId | null>(null);
  const section: SectionId = picked ?? (sections.some((s) => s.id === fromHash) ? (fromHash as SectionId) : "business");

  const go = (id: SectionId) => {
    setSection(id);
    try {
      window.history.replaceState(null, "", `#${id}`);
    } catch {
      // non-fatal: the section still switched
    }
  };

  return (
    <div className={`flex items-start gap-3 ${PAGE_GUTTER}`}>
      <SettingsNav sections={sections} section={section} onGo={go} />

      <div className="min-w-0 flex-1">
        {!value ? (
          error ? (
            <p role="alert" className="flex items-center gap-3 rounded-md border border-alert bg-alert-tint px-4 py-2.5 text-sm text-ink">
              לא ניתן לטעון את ההגדרות
              <Button variant="outline" size="sm" className="ms-auto" onClick={retry}>
                נסו שוב
              </Button>
            </p>
          ) : (
            <SettingsPanelSkeleton />
          )
        ) : (
          <SettingsSection
            section={section}
            data={value}
            emailEnabled={emailEnabled}
            twoFactor={twoFactor}
            googleSignIn={googleSignIn}
            exporter={exporter}
            go={go}
          />
        )}
      </div>
    </div>
  );
}

/** The open section, seeded from the shared reads. */
function SettingsSection({
  section,
  data,
  emailEnabled,
  twoFactor,
  googleSignIn,
  exporter,
  go,
}: {
  section: SectionId;
  data: SettingsData;
  emailEnabled: boolean;
  twoFactor: boolean;
  googleSignIn: boolean;
  exporter: ReturnType<typeof useAccountExport>;
  go: (id: SectionId) => void;
}) {
  const { settings: initialSettings, counters: initialCounters, me: initialMe, members: initialMembers, google: initialGoogle, offsets: initialOffsets, stageRules: initialStageRules, needsPassword, twoStep: twoStepFacts } = data;
  return (
    <>
        {section === "business" && <BusinessSection initialSettings={initialSettings} />}
        {section === "billing" && <BillingSection initialSettings={initialSettings} initialCounters={initialCounters} />}
        {section === "branding" && <BrandingSection initialSettings={initialSettings} />}
        {section === "account" && (
          <AccountSection
            initialMe={initialMe}
            needsPassword={needsPassword}
            emailEnabled={emailEnabled}
            twoFactor={twoFactor}
            twoStepFacts={twoStepFacts}
            googleSignIn={googleSignIn}
            studioName={initialSettings.businessName}
            onOpenClose={() => go("close")}
          />
        )}
        {section === "meeting" && <MeetingSection />}
        {section === "checkpoints" && <CheckpointsSection initialOffsets={initialOffsets} />}
        {section === "stages" && <StagesSection initialRules={initialStageRules} />}
        {section === "team" && <TeamSection initialMembers={initialMembers} initialMe={initialMe} emailEnabled={emailEnabled} />}
        {section === "sharing" && <SharingSection initialMembers={initialMembers} initialMe={initialMe} />}
        {section === "calendar" && <CalendarSection initialStatus={initialGoogle} />}
        {section === "export" && <ExportSection exporter={exporter} />}
        {section === "audit" && <AuditSection />}
        {section === "close" && <CloseSection exporter={exporter} />}
    </>
  );
}

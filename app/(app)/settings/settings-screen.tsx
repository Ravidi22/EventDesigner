"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMounted } from "@/lib/use-mounted";
import type { BusinessSettings } from "@/lib/settings/types";
import type { CheckpointOffsets } from "@/lib/production/runway";
import type { GoogleStatus } from "@/lib/google/actions";
import { ROLE_CAPABILITIES, type StudioMember } from "@/lib/team/types";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { BusinessSection } from "./business-section";
import { BillingSection } from "./billing-section";
import { BrandingSection } from "./branding-section";
import type { SeriesCounter } from "@/lib/billing/actions";
import type { LegalEntity } from "@/lib/billing/entities";
import { AccountSection, TwoStepPanel } from "./account-section";
import type { TwoStepFacts } from "@/lib/auth/two-factor-actions";
import { MeetingSection } from "./meeting-section";
import { NotificationsSection } from "./notifications-section";
import { CheckpointsSection } from "./checkpoints-section";
import { SetupSection } from "./setup-section";
import { QuoteSection } from "./quote-section";
import type { SetupRules } from "@/lib/production/setup-rules";
import { saveSettings } from "@/lib/settings/actions";
import { useLetterheadImages } from "./letterhead-images";
import { ClientMessagesSection } from "./client-messages-section";
import { InquiryFormSection } from "./inquiry-form-section";
import { mayLeave } from "@/lib/ui/leave-guard";
import { StagesSection } from "./stages-section";
import type { StageRules } from "@/lib/settings/actions";
import { TeamSection } from "./team-section";
import { SharingSection } from "./sharing-section";
import { CalendarSection } from "./calendar-section";
import { ExportSection } from "./export-section";
import { AuditSection } from "./audit-section";
import { CloseSection } from "./close-section";
import { AiSection } from "./ai-section";
import { HelpSection, type HelpData } from "./help-section";
import { useAccountExport } from "@/components/account-export";
import { Button } from "@/components/button";
import { useResolved } from "@/components/use-resolved";
import { useViewOnly } from "@/components/view-only";
import { SettingsNav, SettingsPanelSkeleton, useSettingsSections, type NavMeta, type SectionId } from "./settings-pending";

/** What page.tsx reads, together — the reads more than one section shares (see page.tsx). */
export interface SettingsData {
  settings: BusinessSettings;
  counters: SeriesCounter[];
  /** The business's legal entities (EVE-136) — empty for crew, who never read the billing. */
  entities: LegalEntity[];
  me: StudioMember | null;
  members: StudioMember[];
  google: GoogleStatus;
  offsets: CheckpointOffsets;
  stageRules: StageRules;
  /** The setup day's studio rules (lib/production/setup-rules.ts). */
  setupRules: SetupRules;
  /** The signed-in person signs in with a password — the delete question asks for it. */
  needsPassword: boolean;
  /** Two-step sign-in's facts while it is on (EVE-49). */
  twoStep: TwoStepFacts;
  /** What the help section shows beside its articles (EVE-38). */
  help: HelpData;
}

// The shared reads arrive from page.tsx — as ONE pending promise, not waited for (spec 2026-11-29
// §3.6) — and are handed to whichever section is open. Until they land the nav is real and the panel
// is the business section's frame (./settings-pending.tsx). Sections mount one at a time, so what a
// section saved is handed back here (`put`) — coming back to it shows what was saved, not the first
// read — and the settings ROW, which three sections edit (פרטי העסק, הצעת מחיר, חיוב ומספור), is held
// and autosaved here once (useBusinessDraft): a section holding its own copy would write the others'
// stale fields straight back.
export function SettingsScreen({
  data,
  emailEnabled,
  twoFactor,
  googleSignIn,
  aiConnections = false,
}: {
  data: SettingsData | Promise<SettingsData>;
  /** Whether this deployment can send mail — the team section offers "send by email" only then. */
  emailEnabled: boolean;
  /** Two-step sign-in (EVE-49): on or off for this person. */
  twoFactor: boolean;
  /** Google sign-in is offered on this deployment — the two-step note says it asks for no code. */
  googleSignIn: boolean;
  /** This person may connect an AI app (connectRefusal, the beta list included) — חיבורי AI is shown. */
  aiConnections?: boolean;
}) {
  const { value: read, error, retry } = useResolved(data);
  const [over, setOver] = useState<Partial<SettingsData>>({});
  const value = read ? { ...read, ...over } : null;
  const put = useCallback((p: Partial<SettingsData>) => setOver((o) => ({ ...o, ...p })), []);
  const owner = value?.me?.role === "owner";
  const draft = useBusinessDraft(value?.settings ?? null, put, owner);
  // The section lives in the hash rather than in a query param: it makes /settings#sharing
  // linkable from the venue plan editor without pulling this client screen into the
  // useSearchParams / Suspense dance for one string. Read in render after mount; a click wins.
  const mounted = useMounted();
  const sections = useSettingsSections(owner, aiConnections);
  // Held here, not in the export section: switching sections must not stop a download.
  const exporter = useAccountExport();
  const fromHash = mounted ? hashSection(window.location.hash.slice(1), window.location.search) : "";
  const [picked, setSection] = useState<SectionId | null>(null);
  const section: SectionId = picked ?? (sections.some((s) => s.id === fromHash) ? (fromHash as SectionId) : "business");

  const go = (id: SectionId) => {
    // The inquiry form is saved by a button: another section would drop what was not saved.
    if (id === section || !mayLeave()) return;
    setSection(id);
    try {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#${id}`);
    } catch {
      // non-fatal: the section still switched
    }
  };

  // Status on a row only when it matters (the board: "calendar connected, two-step off").
  const meta: NavMeta = {};
  if (value) {
    meta.team = { text: String(value.members.length) };
    if (value.google.connection) meta.calendar = { text: "מחובר", tone: "ok" };
    if (!twoFactor && value.needsPassword) meta.twostep = { text: "כבוי", tone: "warn" };
    if (aiConnections) meta.ai = { text: "בטא" };
  }

  return (
    <div className={`flex items-start gap-3 max-md:flex-col max-md:items-stretch ${PAGE_GUTTER}`}>
      <SettingsNav sections={sections} section={section} onGo={go} meta={meta} />

      {!value ? (
        error ? (
          <p role="alert" className="flex min-w-0 flex-1 items-center gap-3 rounded-md border border-alert bg-alert-tint px-4 py-2.5 text-sm text-ink">
            לא ניתן לטעון את ההגדרות
            <Button variant="outline" size="sm" className="ms-auto" onClick={retry}>
              נסו שוב
            </Button>
          </p>
        ) : (
          <SettingsPanelSkeleton />
        )
      ) : (
        <div className="flex min-w-0 flex-1 flex-col">
          <SettingsSection
            section={section}
            has={(id) => sections.some((s) => s.id === id)}
            data={value}
            put={put}
            draft={draft}
            emailEnabled={emailEnabled}
            twoFactor={twoFactor}
            googleSignIn={googleSignIn}
            exporter={exporter}
            go={go}
          />
        </div>
      )}
    </div>
  );
}

/** Old links keep landing: the dashboard's two-step reminder used to open החשבון שלי with
 *  ?setup=two-step — the setup is its own section now. */
function hashSection(hash: string, search: string): string {
  if (hash === "account" && /[?&]setup=two-step/.test(search)) return "twostep";
  return hash;
}

type Draft = ReturnType<typeof useBusinessDraft>;

/** The settings row, edited by three sections and autosaved once: typing stays instant and the write
 *  follows 600ms later (against a database, "שם העסק" would otherwise be one request per character).
 *  The pending write is rescheduled on each keystroke, and SENT on unmount (never dropped).
 *
 *  The two pictures are NOT in that write (EVE-173): `setImage` saves one alone, at once
 *  (saveLetterheadImage), and the copy here is updated so every section shows it; saveSettings
 *  ignores the pictures, so a row save already waiting with the old logo cannot put it back. What
 *  another section saved by its own action (the documents' look) is handed back with `adopt`, which
 *  writes nothing: a section that remounts reads it from here, not from the first read.
 *
 *  The row is the OWNER's (saveSettings, EVE-162): for anyone else the sections are inert, and this
 *  never writes either — a stray patch is dropped rather than sent to be refused. */
function useBusinessDraft(settings: BusinessSettings | null, put: (p: Partial<SettingsData>) => void, owner: boolean) {
  const [saved, setSaved] = useState(false);
  // An Eve operator's read-only view (EVE-41): nothing is sent and nothing flashes "נשמר"; the toast
  // says why. Postgres would refuse the write anyway (lib/db/read-only.ts).
  const viewOnly = useViewOnly();
  const latest = useRef(settings);
  const flashTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // The row save still waiting out its 600ms, sent rather than dropped when the screen goes (the
  // quote panel's rule): leaving /settings a moment after typing kept the change on screen and lost it.
  const pending = useRef<BusinessSettings | null>(null);
  useEffect(() => {
    latest.current = settings;
  });
  useEffect(
    () => () => {
      clearTimeout(saveTimer.current);
      clearTimeout(flashTimer.current);
      // Caught and let go: nobody is left to tell, the screen is gone. A refusal here (signed out,
      // the session over) leaves the row as stored, and the next visit reads it as stored.
      if (pending.current) saveSettings(pending.current).catch(() => {});
    },
    [],
  );
  const flash = useCallback(() => {
    setSaved(true);
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setSaved(false), 1600);
  }, []);
  /** Into the copy every section reads, and nothing written. */
  const adopt = useCallback(
    (p: Partial<BusinessSettings>) => {
      if (!latest.current) return;
      const next = { ...latest.current, ...p };
      latest.current = next;
      put({ settings: next });
    },
    [put],
  );
  const patch = useCallback(
    (p: Partial<BusinessSettings>) => {
      if (!latest.current || !owner) return;
      const next = { ...latest.current, ...p };
      latest.current = next;
      put({ settings: next });
      if (viewOnly.active) return viewOnly.refused();
      clearTimeout(saveTimer.current);
      pending.current = next;
      saveTimer.current = setTimeout(() => {
        pending.current = null;
        void saveSettings(next);
      }, 600);
      flash();
    },
    [put, owner, viewOnly, flash],
  );
  // The pictures, each saved alone (./letterhead-images.ts): the newest change wins, a refused one
  // goes back to the picture stored and says so (`imageError`).
  const current = useCallback(() => latest.current, []);
  const show = useCallback((field: "logoUrl" | "signatureUrl", value: string | undefined) => adopt({ [field]: value }), [adopt]);
  const { save: setImage, error: imageError } = useLetterheadImages({ current, show, enabled: owner, onSaved: flash });
  return { saved, patch, setImage, imageError, adopt };
}

/** The open section, seeded from the shared reads. */
function SettingsSection({
  section,
  has,
  data,
  put,
  draft,
  emailEnabled,
  twoFactor,
  googleSignIn,
  exporter,
  go,
}: {
  section: SectionId;
  /** The section is on this person's nav — a link to it is offered only then. */
  has: (id: SectionId) => boolean;
  data: SettingsData;
  put: (p: Partial<SettingsData>) => void;
  draft: Draft;
  emailEnabled: boolean;
  twoFactor: boolean;
  googleSignIn: boolean;
  exporter: ReturnType<typeof useAccountExport>;
  go: (id: SectionId) => void;
}) {
  const { settings, counters, entities, me, members, google, offsets, stageRules, setupRules, needsPassword, twoStep, help } = data;
  const { saved, patch, setImage, imageError, adopt } = draft;
  // The settings row is the owner's to change (saveSettings), the billing is for a role that sees the
  // money (EVE-162), the studio-wide settings are the owner's and designers' (EVE-172). Unknown person
  // (no row): none of them.
  const owner = me?.role === "owner";
  const money = me ? ROLE_CAPABILITIES[me.role].money : false;
  const studioWide = me ? ROLE_CAPABILITIES[me.role].studioSettings : false;
  return (
    <>
      {section === "business" && (
        <BusinessSection s={settings} patch={patch} onImage={setImage} imageError={imageError} saved={saved} owner={owner} onBranding={has("branding") ? () => go("branding") : undefined} />
      )}
      {section === "quote" && <QuoteSection s={settings} patch={patch} saved={saved} owner={owner} />}
      {section === "billing" && (
        <BillingSection
          s={settings}
          patch={patch}
          saved={saved}
          initialCounters={counters}
          initialEntities={entities}
          onLists={(p) => put(p)}
          owner={owner}
          money={money}
        />
      )}
      {section === "branding" && (
        <BrandingSection settings={settings} onLogo={(url) => setImage("logo", url)} logoError={imageError} onStyle={(docStyle) => adopt({ docStyle })} owner={owner} editable={studioWide} />
      )}
      {section === "account" && (
        <AccountSection initialMe={me} needsPassword={needsPassword} emailEnabled={emailEnabled} studioName={settings.businessName} onOpenClose={() => go("close")} />
      )}
      {section === "twostep" && <TwoStepPanel me={me} twoFactor={twoFactor} twoStepFacts={twoStep} needsPassword={needsPassword} googleSignIn={googleSignIn} />}
      {section === "notifications" && <NotificationsSection />}
      {section === "meeting" && <MeetingSection editable={studioWide} />}
      {section === "checkpoints" && (
        <CheckpointsSection initialOffsets={offsets} onOffsets={(o) => put({ offsets: o })} onSetup={has("setup") ? () => go("setup") : undefined} editable={studioWide} />
      )}
      {section === "setup" && <SetupSection initialRules={setupRules} onRules={(r) => put({ setupRules: r })} editable={studioWide} />}
      {section === "messages" && <ClientMessagesSection owner={owner} />}
      {section === "inquiries" && <InquiryFormSection owner={owner} />}
      {section === "stages" && <StagesSection initialRules={stageRules} onRules={(r) => put({ stageRules: r })} editable={studioWide} />}
      {section === "team" && (
        <TeamSection initialMembers={members} initialMe={me} emailEnabled={emailEnabled} onMembers={(m) => put({ members: m })} onSharing={() => go("sharing")} />
      )}
      {section === "sharing" && <SharingSection initialMembers={members} initialMe={me} />}
      {section === "calendar" && <CalendarSection initialStatus={google} />}
      {section === "export" && <ExportSection exporter={exporter} />}
      {section === "audit" && <AuditSection />}
      {section === "close" && <CloseSection exporter={exporter} />}
      {section === "ai" && <AiSection />}
      {section === "help" && <HelpSection help={help} go={(id) => go(has(id as SectionId) ? (id as SectionId) : "business")} />}
    </>
  );
}

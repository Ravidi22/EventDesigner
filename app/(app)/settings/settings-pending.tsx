"use client";

import { CalendarClock, CalendarSync, DoorClosed, Download, Grid2x2, ListChecks, Palette, ReceiptText, ScrollText, Share2, Store, UserRound, Users } from "lucide-react";
import { useIsSupplier, useIsVenue } from "@/components/org-kind-context";
import { fieldLabelClassName } from "@/components/control";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { Skeleton, SkeletonText } from "@/components/skeleton";

// /settings' nav and its pending panel (spec 2026-11-29 §6). The nav is real at once — it is drawn
// from SECTIONS and the business's kind, which the shell already knows; the owner-only rows join when
// the person's own row says they are the owner (§3.3), at the end of the list, so nothing moves. The
// panel is the business section's frame with bars until the reads land.

// Settings, in sections along the axis each one belongs to:
//
//   העסק / החשבון שלי  — the studio and the person, one letterhead and one profile.
//   מצב פגישה          — the shape of a client meeting (lib/meeting/steps.ts).
//   לוח זמנים להפקה     — when each production checkpoint is due (lib/production/runway.ts).
//   במות               — the stage rules the studio checks against (railings; lib/design-document/stage.ts).
//   צוות והרשאות       — who works in this business (lib/team/types.ts).
//   מתחמים ושיתוף      — who may open a property (lib/venues/access.ts).
//   ייצוא נתונים / יומן פעולות / סגירת העסק — the owner's: the whole business in a zip, who did
//                        what, and the way out (lib/account/, lib/audit/; EVE-22/51/52).
//
// The two people sections are separate on purpose: a studio member and a venue guest are not two
// weights of the same thing. One is inside the business and sees its work; the other is another
// designer standing in a hall you drew, and sees the property alone.
export const SECTIONS = [
  { id: "business", label: "העסק", icon: Store },
  // Straight after the business: what the billing documents read off it (lib/billing).
  { id: "billing", label: "חיוב ומסמכים", icon: ReceiptText },
  // How the quote and the crew sheets look (the Documents board, 2026-11-10).
  { id: "branding", label: "מיתוג מסמכים", icon: Palette },
  { id: "account", label: "החשבון שלי", icon: UserRound },
  { id: "meeting", label: "מצב פגישה", icon: ListChecks },
  // Straight after the meeting, and sharing the nav tab's own icon so the row says which screen it
  // configures: the meeting is what produces an event, and this is the clock that starts running on
  // it the moment it has a date.
  { id: "checkpoints", label: "לוח זמנים להפקה", icon: CalendarClock },
  { id: "stages", label: "במות", icon: Grid2x2 },
  { id: "team", label: "צוות והרשאות", icon: Users },
  { id: "sharing", label: "מתחמים ושיתוף", icon: Share2 },
  { id: "calendar", label: "יומן Google", icon: CalendarSync },
  { id: "export", label: "ייצוא נתונים", icon: Download },
  { id: "audit", label: "יומן פעולות", icon: ScrollText },
  { id: "close", label: "סגירת העסק", icon: DoorClosed },
] as const;

export type SectionId = (typeof SECTIONS)[number]["id"];

/** A designer's own machinery — the meeting flow, the production clock, the stage rules. A venue
 *  runs none of them, so its settings leave them out. */
const DESIGNER_ONLY: ReadonlySet<SectionId> = new Set<SectionId>(["meeting", "checkpoints", "stages", "branding"]);

/** The business as a whole — its data, its log, closing it. The owner's alone (the actions refuse
 *  anyone else too). */
const OWNER_ONLY: ReadonlySet<SectionId> = new Set<SectionId>(["export", "audit", "close"]);

/** The sections this person sees: by the business's kind, and the owner's three once it is known
 *  they are the owner (absent while the person's row is still being read). */
export function useSettingsSections(owner: boolean) {
  const venue = useIsVenue();
  // A supplier issues no quote and prints no crew sheet — its documents have nothing to brand.
  const supplier = useIsSupplier();
  return SECTIONS.filter((s) => (!venue || !DESIGNER_ONLY.has(s.id)) && (!supplier || s.id !== "branding") && (owner || !OWNER_ONLY.has(s.id)));
}

export function SettingsNav({ sections, section, onGo }: { sections: readonly (typeof SECTIONS)[number][]; section: SectionId; onGo: (id: SectionId) => void }) {
  return (
    <nav aria-label="הגדרות" className="sticky top-0 flex w-[228px] shrink-0 flex-col gap-[3px] rounded-md border border-border bg-surface p-2">
      {sections.map(({ id, label, icon: Icon }) => {
        const active = id === section;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onGo(id)}
            aria-current={active ? "page" : undefined}
            className={
              "flex items-center gap-3 rounded-md px-3.5 py-[11px] text-sm transition-colors " +
              (active ? "bg-accent-tint font-bold text-accent" : "font-semibold text-muted hover:bg-accent-tint hover:text-accent")
            }
          >
            <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.4} />
            {label}
          </button>
        );
      })}
    </nav>
  );
}

/** The business section's Panel before the reads land: the header's title and hint as bars, ten
 *  rows of two fields — the business panel runs past the fold, and so does this — in the panel's own
 *  classes (./ui.tsx Panel), so it is the frame that stays. */
export function SettingsPanelSkeleton() {
  return (
    <section className="rounded-md border border-border bg-surface" aria-hidden data-panel-skeleton>
      <header className="flex items-start justify-between gap-4 border-b border-border-soft px-6 py-5">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-h2">
            <SkeletonText width="8rem" />
          </h2>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed">
            <SkeletonText width="70%" />
          </p>
        </div>
      </header>
      <div className="px-6 py-5">
        <div className="grid max-w-3xl grid-cols-2 gap-x-4 gap-y-5">
          {Array.from({ length: 20 }, (_, i) => (
            <div key={i}>
              <span className={fieldLabelClassName}>
                <SkeletonText width="5rem" />
              </span>
              <Skeleton className="h-10 w-full rounded-sm" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

const noop = () => {};

/** /settings' `loading.tsx` (spec DECIDE 1): the nav real, the business panel's frame. */
export function SettingsPending() {
  const sections = useSettingsSections(false);
  return (
    <div className={`flex items-start gap-3 ${PAGE_GUTTER}`} inert aria-busy="true">
      <SettingsNav sections={sections} section="business" onGo={noop} />
      <div className="min-w-0 flex-1">
        <SettingsPanelSkeleton />
      </div>
      <span className="sr-only">טוען את ההגדרות…</span>
    </div>
  );
}

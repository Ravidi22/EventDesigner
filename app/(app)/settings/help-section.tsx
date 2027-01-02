"use client";

import type { MouseEvent } from "react";
import { ArticleList } from "@/components/help/articles";
import { Contact } from "@/components/help/contact-card";
import { ShortcutTable } from "@/components/help/shortcut-table";
import { FirstStepsCard } from "@/components/first-steps";
import { TourButton } from "@/components/guide/tour-start";
import { SampleRow } from "@/components/sample-row";
import { guideOpen } from "@/lib/guide/guide";
import type { Support } from "@/lib/help/support";
import type { FirstSteps } from "@/lib/onboarding/steps";
import type { OrgKind } from "@/lib/auth/kinds";
import { Panel } from "./ui";

// עזרה (EVE-38), for every kind of business: what is left of the first steps, the articles for THIS kind,
// the way to reach us, the shortcuts, and the sample event for as long as the studio wants it. A client's
// help is a page of its own (/client/help): a client has no settings.

export interface HelpData {
  kind: OrgKind;
  support: Support;
  email: string;
  firstSteps: FirstSteps | null;
  /** Null when the sample is not this person's to make: another kind of business, or crew. */
  sample: { made: { eventId: string; venueId: string } | null } | null;
}

export function HelpSection({ help, go }: { help: HelpData; go: (id: string) => void }) {
  const { kind, support, email, firstSteps, sample } = help;
  // A link from here to /settings is a link to the page we are on, which would change the address and
  // leave this section standing. It opens the section instead.
  const stay = (e: MouseEvent) => {
    const a = (e.target as Element).closest("a");
    if (!a || a.target || a.pathname !== "/settings" || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    go(a.hash.slice(1));
  };
  return (
    <div className="flex flex-col gap-3" onClickCapture={stay}>
      {firstSteps && <FirstStepsCard steps={firstSteps} narrow />}
      {/* Whose the sample is, the tour is: it walks it. */}
      {sample && guideOpen() && (
        <Panel title="סיור ב־Eve">
          <TourButton />
        </Panel>
      )}
      <section aria-labelledby="help-articles" className="overflow-hidden rounded-lg card">
        <h2 id="help-articles" className="px-6 py-5 font-display text-h2 text-ink">
          איך עושים
        </h2>
        <ArticleList kind={kind} inset="px-6" />
      </section>
      <Panel title="כתבו לנו">
        <Contact support={support} email={email} />
      </Panel>
      {!firstSteps && sample && (
        <Panel title="אירוע לדוגמה">
          <SampleRow sample={sample.made} />
        </Panel>
      )}
      <Panel title="קיצורי מקלדת" hint="עובדים גם כשהמקלדת בעברית. ב־Mac, המקש ⌘ במקום Ctrl.">
        <ShortcutTable kind={kind} />
      </Panel>
    </div>
  );
}

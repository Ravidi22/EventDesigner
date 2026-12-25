import type { Metadata } from "next";
import { requireStudio } from "@/lib/auth/guard";
import { ContactCard } from "@/components/help/contact-card";
import { HelpArticles } from "@/components/help/articles";
import { ShortcutTable } from "@/components/help/shortcut-table";
import { FirstStepsCard } from "@/components/first-steps";
import { SampleRow } from "@/components/sample-row";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { supportFrom } from "@/lib/help/support";
import { readFirstSteps } from "@/lib/onboarding/reads";
import { sampleState } from "@/lib/onboarding/sample-write";

export const metadata: Metadata = { title: "Help" };

// עזרה (EVE-38), for every kind of business: what is left of the first steps, the articles for THIS kind,
// the shortcuts, and beside them the way to reach us. Rendered on the server; only the form is a client's.
export default async function HelpPage() {
  const session = await requireStudio();
  const kind = session.organizationKind ?? "studio";
  // The sample outlives the checklist: a studio past its first weeks may still want it, or want it gone.
  const draws = kind === "studio" && session.role !== "crew" && !!session.organizationId;
  const [firstSteps, sample] = await Promise.all([readFirstSteps(session), draws ? sampleState(session.organizationId!).catch(() => null) : null]);
  return (
    <div className={PAGE_GUTTER}>
      {firstSteps && <FirstStepsCard steps={firstSteps} />}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-6 max-xl:order-2">
          <HelpArticles kind={kind} />
          <ShortcutTable kind={kind} />
        </div>
        <div className="flex flex-col gap-6 max-xl:order-1 xl:sticky xl:top-0">
          <ContactCard support={supportFrom(process.env)} email={session.email} />
          {!firstSteps && sample && (
            <section aria-labelledby="help-sample" className="rounded-md bg-surface p-5 shadow-floating">
              <h2 id="help-sample" className="mb-2 text-base font-bold text-ink">
                אירוע לדוגמה
              </h2>
              <SampleRow sample={sample.event ? { eventId: sample.ids.eventId, venueId: sample.ids.venueId } : null} />
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

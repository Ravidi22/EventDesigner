import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { requireClient } from "@/lib/auth/guard";
import { hasPasswordLogin } from "@/lib/auth/logins";
import { fetchClientStatus, fetchMyEvents } from "@/lib/client-portal/actions";
import { Contact } from "@/components/help/contact-card";
import { HelpArticles } from "@/components/help/articles";
import { Panel } from "@/components/panel";
import { supportFrom } from "@/lib/help/support";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { NO_INDEX } from "@/lib/seo/site";
import { ClientHomeShell } from "../client-shell";
import { EventShell } from "../events/[id]/event-shell";

export const metadata: Metadata = { title: "Help", robots: NO_INDEX };
export const viewport: Viewport = { viewportFit: "cover" };

// The client's help (EVE-38): how to read the sketch and propose a change, and the way to reach us. Their
// event is still the designer's to answer for, and the last article says so. It stands in the event they
// came from, so the side menu stays as it was; with several and none named, in the shell of the list.
export default async function ClientHelpPage({ searchParams }: { searchParams: Promise<{ event?: string | string[] }> }) {
  const session = await requireClient();
  const [{ event: asked }, needsPassword, mine] = await Promise.all([searchParams, hasPasswordLogin(session.userId), fetchMyEvents()]);
  const person = { name: session.name, email: session.email, needsPassword };
  const open = mine.filter((e) => !e.studioClosed);
  const event = open.find((e) => e.id === asked) ?? (open.length === 1 ? open[0] : undefined);
  const status = event && (await fetchClientStatus(event.id).catch(() => null));
  const page: ReactNode = (
    <div className={PAGE_GUTTER}>
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <HelpArticles kind="client" />
        </div>
        <Panel title="כתבו לנו">
          <Contact support={supportFrom(process.env)} email={session.email} />
        </Panel>
      </div>
    </div>
  );
  return event && status ? (
    <EventShell person={person} event={{ id: event.id, venueName: event.venueName, date: event.date, studio: status.studio, others: mine.length > 1 }} status={status} here="help">
      {page}
    </EventShell>
  ) : (
    <ClientHomeShell here="help" title="עזרה" person={person}>
      {page}
    </ClientHomeShell>
  );
}

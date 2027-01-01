import type { Metadata, Viewport } from "next";
import { requireClient } from "@/lib/auth/guard";
import { hasPasswordLogin } from "@/lib/auth/logins";
import { ContactCard } from "@/components/help/contact-card";
import { HelpArticles } from "@/components/help/articles";
import { supportFrom } from "@/lib/help/support";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { NO_INDEX } from "@/lib/seo/site";
import { ClientHomeShell } from "../client-shell";

export const metadata: Metadata = { title: "Help", robots: NO_INDEX };
export const viewport: Viewport = { viewportFit: "cover" };

// The client's help (EVE-38): how to read the sketch and propose a change, and the way to reach us. Their
// event is still the designer's to answer for, and the last article says so.
export default async function ClientHelpPage() {
  const session = await requireClient();
  const needsPassword = await hasPasswordLogin(session.userId);
  return (
    <ClientHomeShell here="help" title="עזרה" person={{ name: session.name, email: session.email, needsPassword }}>
      <div className={PAGE_GUTTER}>
        <div className="flex w-full max-w-3xl flex-col gap-6">
          <HelpArticles kind="client" />
          <ContactCard support={supportFrom(process.env)} email={session.email} />
        </div>
      </div>
    </ClientHomeShell>
  );
}

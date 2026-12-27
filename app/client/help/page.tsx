import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { requireClient } from "@/lib/auth/guard";
import { hasPasswordLogin } from "@/lib/auth/logins";
import { ClientAccountMenu } from "@/components/client-account-menu";
import { ContactCard } from "@/components/help/contact-card";
import { HelpArticles } from "@/components/help/articles";
import { NotificationBell } from "@/components/notification-bell";
import { Wordmark } from "@/components/wordmark";
import { supportFrom } from "@/lib/help/support";
import { NO_INDEX } from "@/lib/seo/site";

export const metadata: Metadata = { title: "Help", robots: NO_INDEX };

// The client's help (EVE-38): how to read the sketch and propose a change, and the way to reach us. Their
// event is still the designer's to answer for, and the last article says so.
export default async function ClientHelpPage() {
  const session = await requireClient();
  const needsPassword = await hasPasswordLogin(session.userId);
  return (
    <div dir="rtl" className="flex min-h-dvh flex-col page-ground">
      <header className="flex h-16 shrink-0 items-center gap-4 border-b border-border bg-surface px-6">
        <Wordmark tone="mono" className="text-[22px]" />
        <span className="ms-auto" />
        <NotificationBell side="client" />
        <ClientAccountMenu name={session.name} email={session.email} needsPassword={needsPassword} />
      </header>
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-6 py-10">
        <div>
          <Link href="/client" className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent transition-colors hover:text-accent-hover">
            <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden />
            לאירוע שלכם
          </Link>
          <h1 className="mt-3 font-display text-h1 text-ink">עזרה</h1>
        </div>
        <HelpArticles kind="client" />
        <ContactCard support={supportFrom(process.env)} email={session.email} />
      </main>
    </div>
  );
}

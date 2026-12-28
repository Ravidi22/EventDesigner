import Link from "next/link";
import { Wordmark } from "@/components/wordmark";
import type { Point } from "@/lib/marketing/audiences";
import { LEGAL_DOCS } from "@/lib/legal/documents";
import { legalPublished } from "@/lib/legal/status";
import { supportFrom } from "@/lib/help/support";

// What the public pages share: the two link-buttons (components/button.tsx's primary and outline, as
// links), a section's head, a business's points and the foot of the page.

export const inkCta =
  "press inline-flex h-11 items-center justify-center rounded-full bg-cta shadow-cta px-5 text-sm font-bold whitespace-nowrap text-on-cta transition-colors hover:bg-cta-hover";
export const lineCta =
  "press inline-flex h-11 items-center justify-center rounded-full border-[1.5px] border-ink px-5 text-sm font-bold whitespace-nowrap text-ink transition-colors hover:bg-tray";
export const quietLink = "text-sm font-medium text-accent underline-offset-4 transition-colors hover:text-accent-hover hover:underline";

export function SectionHead({ title, body, className = "" }: { title: string; body?: string; className?: string }) {
  return (
    <div className={`max-w-2xl ${className}`}>
      <h2 className="font-display text-h1 text-ink text-balance">{title}</h2>
      {body && <p className="mt-3 leading-relaxed text-ink-soft text-pretty">{body}</p>}
    </div>
  );
}

/** What a business does here, as a list of terms under hairlines: no icons, no cards. */
export function Points({ points, className = "" }: { points: readonly Point[]; className?: string }) {
  return (
    <dl className={`divide-y divide-border border-y border-border ${className}`}>
      {points.map((p) => (
        <div key={p.title} className="py-4">
          <dt className="text-[15px] font-bold text-ink">{p.title}</dt>
          <dd className="mt-1 text-sm leading-relaxed text-ink-soft text-pretty">{p.body}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The foot of a public page. The contact address is SUPPORT_EMAIL's (lib/help/support.ts), read when the
 *  page is built; unset, there is no contact line: an address is never made up here. */
export function SiteFooter({ links }: { links: readonly { href: string; label: string }[] }) {
  const { email } = supportFrom(process.env);
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm text-muted sm:px-6">
        <span className="flex items-center gap-3">
          <Wordmark tone="mono" className="text-[18px]" />
          עיצוב אירועים, ממקור אמת אחד
        </span>
        <nav aria-label="תחתית הדף" className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="transition-colors hover:text-ink">
              {l.label}
            </Link>
          ))}
          {/* The legal documents (EVE-8/9/10) — linked from here only once a lawyer has approved
              them; until then they are drafts nothing points at (lib/legal/status.ts). */}
          {legalPublished() &&
            LEGAL_DOCS.map((d) => (
              <Link key={d.slug} href={d.path} className="transition-colors hover:text-ink">
                {d.title}
              </Link>
            ))}
          <Link href="/login" className="transition-colors hover:text-ink">
            כניסה
          </Link>
          {email && (
            <a href={`mailto:${email}`} className="transition-colors hover:text-ink">
              יצירת קשר: <span dir="ltr">{email}</span>
            </a>
          )}
        </nav>
      </div>
    </footer>
  );
}

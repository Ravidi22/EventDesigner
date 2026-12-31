import Link from "next/link";
import { Wordmark } from "@/components/wordmark";
import { LEGAL_DOCS } from "@/lib/legal/documents";
import { legalPublished } from "@/lib/legal/status";
import { supportFrom } from "@/lib/help/support";

// What the public pages share: the link-buttons (components/button.tsx's primary and outline, as links), the
// type that grows with the window, the head and the foot. Everything stands on `--gutter` (app/globals.css).

export const inkCta =
  "press inline-flex h-11 items-center justify-center rounded-full bg-cta shadow-cta px-5 text-sm font-bold whitespace-nowrap text-on-cta transition-colors hover:bg-cta-hover";
export const lineCta =
  "press inline-flex h-11 items-center justify-center rounded-full border-[1.5px] border-ink px-5 text-sm font-bold whitespace-nowrap text-ink transition-colors hover:bg-tray";
/** A section's headline: it grows with the window, so a wide screen is filled and not framed. */
export const landHead = "font-display text-[clamp(2.125rem,1.2rem+3.4vw,6rem)] leading-[1.06] font-extrabold text-balance";
/** The few words beside it. */
export const landLead = "text-[clamp(1.125rem,0.95rem+0.62vw,1.75rem)] leading-[1.5] text-pretty";
/** Beside a button's own classes: a section's button, which grows a little on a very wide window. */
export const landCta = "h-[clamp(3rem,2.5vw,4rem)] shrink-0 px-[clamp(1.75rem,1.9vw,2.75rem)] text-[clamp(0.9375rem,0.85vw,1.25rem)]";
/** A quiet link beside a button: the page that tells the rest. */
export const landMore =
  "text-[clamp(0.9375rem,0.85vw,1.25rem)] font-bold text-ink underline decoration-(--word-line) decoration-2 underline-offset-[0.4em] transition-colors hover:text-accent";
/** A word of a headline that is a link: the page's blue under it. */
export const wordLink = "underline decoration-(--word-line) decoration-[0.09em] underline-offset-[0.14em] transition-colors hover:text-accent";

/** The head of a public page: the mark, its links (from lg up), the way in and the way to join. On the landing
 *  page the links are its own sections; on a business's page (`current`) they are the three pages. */
export function SiteHeader({
  links,
  current,
  signUp,
  signUpLabel,
}: {
  links: readonly { href: string; label: string }[];
  current?: string;
  signUp: string;
  signUpLabel: string;
}) {
  return (
    <header className="sticky top-0 z-40 bg-bg/95 backdrop-blur-sm">
      <div className="flex h-[68px] w-full items-center gap-3 px-(--gutter) lg:gap-10">
        <Link href={current ? "/" : "#top"} aria-label={current ? "Eve, לדף הבית" : "Eve, לראש הדף"} className="shrink-0">
          <Wordmark tone="solid" className="text-[26px]" />
        </Link>
        <nav aria-label={current ? "למי זה מתאים" : "בדף זה"} className="hidden items-center gap-7 lg:flex">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={l.href === current ? "page" : undefined}
              className="text-[clamp(0.9375rem,0.8vw,1.125rem)] whitespace-nowrap text-ink-soft transition-colors hover:text-ink aria-[current=page]:font-bold aria-[current=page]:text-ink"
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ms-auto flex items-center gap-2">
          <Link href="/login" className={`${lineCta} h-10 px-4`}>
            כניסה
          </Link>
          <Link href={signUp} className={`${inkCta} h-10 px-4`}>
            {signUpLabel}
          </Link>
        </div>
      </div>
    </header>
  );
}

const footLink = "py-1.5 transition-colors hover:text-ink";

/** The foot of a public page: who this is and how to reach them, then the ways on. `inset` is the line the page
 *  itself stands on (the home page's column; elsewhere the gutter). The contact address is SUPPORT_EMAIL's
 *  (lib/help/support.ts), read when the page is built; unset, there is no contact line: an address is never
 *  made up here. */
export function SiteFooter({ links, inset = "w-full px-(--gutter)" }: { links: readonly { href: string; label: string }[]; inset?: string }) {
  const { email } = supportFrom(process.env);
  return (
    <footer className={`${inset} pt-8 pb-10 text-[clamp(0.875rem,0.75vw,1.0625rem)] text-ink-soft`}>
      <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-3">
        <span className="flex items-center gap-3">
          <Wordmark tone="mono" className="text-[22px]" />
          עיצוב אירועים, ממקור אמת אחד
        </span>
        {email && (
          <a href={`mailto:${email}`} className={footLink}>
            יצירת קשר:{" "}
            <span dir="ltr" className="font-bold text-ink">
              {email}
            </span>
          </a>
        )}
      </div>
      <div className="mt-4 flex flex-wrap justify-between gap-x-10 gap-y-1 border-t border-border pt-4">
        <nav aria-label="תחתית הדף" className="flex flex-wrap items-center gap-x-5">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className={footLink}>
              {l.label}
            </Link>
          ))}
          <Link href="/login" className={footLink}>
            כניסה
          </Link>
        </nav>
        {/* The legal documents (EVE-8/9/10) — linked from here only once a lawyer has approved
            them; until then they are drafts nothing points at (lib/legal/status.ts). */}
        {legalPublished() && (
          <nav aria-label="מסמכים משפטיים" className="flex flex-wrap items-center gap-x-5">
            {LEGAL_DOCS.map((d) => (
              <Link key={d.slug} href={d.path} className={footLink}>
                {d.title}
              </Link>
            ))}
          </nav>
        )}
      </div>
    </footer>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { waitlistArmed } from "@/lib/access/rules";
import type { BusinessChoice } from "@/lib/auth/kinds";
import { signUpOf } from "@/lib/marketing/audiences";
import { PAGES, PAGE_LINKS } from "@/lib/marketing/pages";
import { publicPage } from "@/lib/seo/site";
import { SiteFooter, SiteHeader, inkCta, landCta, landHead } from "./parts";

// What the three businesses' pages share (EVE-60): the head, the foot, the sign-up and the last lines. What
// is BETWEEN them is each page's own composition (app/designers, app/venues, app/equipment-suppliers): one
// template with three texts in it is what these pages are not.

/** As on the landing page: read when the page is built. */
const EARLY = waitlistArmed(process.env.ACCESS_WAITLIST);

export function audienceMetadata(business: BusinessChoice): Metadata {
  const p = PAGES[business];
  return publicPage({ path: p.path, title: p.phrase, description: p.description });
}

/** The page's own headline: larger than a section's, and it opens with the words the page is found by. */
export const pageHead = "font-display text-[clamp(2.5rem,1.1rem+4.6vw,7.5rem)] leading-[1.02] font-extrabold text-ink text-balance";

export function SignUpLink({ business, className = "" }: { business: BusinessChoice; className?: string }) {
  const to = signUpOf(business, EARLY);
  return (
    <Link href={to.href} className={`${inkCta} ${landCta} ${className}`}>
      {to.label}
    </Link>
  );
}

export function AudiencePage({ business, last, children }: { business: BusinessChoice; last: string; children: ReactNode }) {
  const p = PAGES[business];
  return (
    <main className="landing flex min-h-dvh flex-col bg-bg">
      <SiteHeader links={PAGE_LINKS} current={p.path} signUp={signUpOf(business, EARLY).href} signUpLabel={EARLY ? "בקשת גישה" : "הרשמה"} />
      {children}
      {/* What a new account opens with, and the way to it. */}
      <div className="page-ground">
        <section className="flex flex-col items-start gap-x-[8vw] gap-y-9 px-(--gutter) pt-[clamp(72px,10vw,180px)] pb-[clamp(72px,10vw,180px)] lg:flex-row lg:items-end lg:justify-between">
          <h2 className={`${landHead} max-w-[17em]`}>{last}</h2>
          <SignUpLink business={business} className="lg:mb-3" />
        </section>
        <SiteFooter links={[{ href: "/", label: "דף הבית" }, ...PAGE_LINKS.filter((l) => l.href !== p.path), { href: "/#faq", label: "שאלות נפוצות" }]} />
      </div>
    </main>
  );
}

// What the landing page tells a machine about itself (EVE-61): JSON-LD, one @graph. PURE.
//
// NO OFFERS: no price is set, and an offer without one is either invented or refused. Google draws its
// "software app" result only with a price or a rating, so until then this names Eve and nothing more.
// The questions are the page's own (lib/marketing/faq.ts), word for word: markup that says what the page
// does not is against the rules it exists for.
//
// CSP: a data block (`application/ld+json`) is never executed, so script-src does not apply to it.
import type { Question } from "@/lib/marketing/faq";
import { SITE_DESCRIPTION, SITE_NAME } from "./site";

export function structuredData(origin: string, faq: readonly Question[], email: string | null) {
  const organization = `${origin}/#organization`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": organization,
        name: SITE_NAME,
        url: origin,
        logo: `${origin}/apple-icon.png`,
        ...(email ? { email } : {}),
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${origin}/#software`,
        name: SITE_NAME,
        url: origin,
        description: SITE_DESCRIPTION,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        inLanguage: "he",
        publisher: { "@id": organization },
      },
      {
        "@type": "FAQPage",
        "@id": `${origin}/#faq`,
        inLanguage: "he",
        mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
      },
    ],
  };
}

/** For a <script> element: "<" escaped, so no text in it can close the element. */
export const jsonLd = (data: unknown): string => JSON.stringify(data).replace(/</g, "\\u003c");

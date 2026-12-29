// The site's face to search engines and link previews (EVE-26–30, EVE-48): where it answers, what it
// is called, which pages may be listed, and the metadata every public page builds from.
//
// The origin is APP_URL, as configured (lib/app-url.ts) — never the request's Host, which the caller
// controls and which would put an attacker's domain in a canonical link or a preview. Until the
// custom domain exists (EVE-15) a deployment without APP_URL falls back to localhost: a preview
// card from it shows no picture, which says loudly that the variable is missing.
import type { Metadata, MetadataRoute } from "next";
import { appOrigin } from "@/lib/app-url";
import { LEGAL_STATUS, legalPublished, type LegalStatus } from "@/lib/legal/status";
import { ALWAYS_INDEXED, AUDIENCE_PATHS, LEGAL_PATHS } from "./paths";

export const SITE_NAME = "Eve";

// THE TAB'S WORDS ARE ENGLISH, like the mark itself, and joined by a bar (2026-12-04, Ravid: Hebrew
// titles with a middle dot read as a draft, not a product). Every page says "<Page> | Eve" through
// `pageTitle`; the landing and a page with no title of its own say what Eve is. The DESCRIPTION
// stays Hebrew — it is the sentence a search result and a WhatsApp preview show to a Hebrew reader.
// THE THREE AUDIENCE PAGES ARE THE EXCEPTION (EVE-60, Ravid 2026-12-29): each exists to be found by a
// Hebrew search, so its title is that search's own words, "<phrase> | Eve" (lib/marketing/pages.ts).
export const SITE_TITLE = "Eve | Event Studio";

/** A page's full title — the root layout's template, and the title a link preview carries. */
export const pageTitle = (page: string) => `${page} | ${SITE_NAME}`;

export const TITLE_TEMPLATE = pageTitle("%s");

export const SITE_DESCRIPTION =
  "מעצבים את האולם פעם אחת, והצעת המחיר, מפת ההצבה ורשימת הציוד נגזרות מאותו שרטוט. למעצבי אירועים, לאולמות ולספקים.";

const DEV_ORIGIN = "http://localhost:3000";

/** The configured origin, or localhost when none is set. */
export function siteOrigin(raw: string | undefined = process.env.APP_URL): string {
  return appOrigin(raw) ?? DEV_ORIGIN;
}

/** Every page a search engine may list, in the order the sitemap gives them. */
export function indexedPaths(status: LegalStatus = LEGAL_STATUS): string[] {
  return [...ALWAYS_INDEXED, ...(legalPublished(status) ? LEGAL_PATHS : [])];
}

/** /robots.txt: everyone may crawl; only the API (no pages there) is off limits; the sitemap's address. */
export function robotsFile(origin: string = siteOrigin()): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: `${origin}/sitemap.xml`,
  };
}

const isAudience = (path: string) => (AUDIENCE_PATHS as readonly string[]).includes(path);

/** /sitemap.xml: one absolute address per indexed page, the landing first and weighted highest. */
export function sitemapEntries(
  origin: string = siteOrigin(),
  status: LegalStatus = LEGAL_STATUS,
): MetadataRoute.Sitemap {
  return indexedPaths(status).map((path) => ({
    url: path === "/" ? origin : `${origin}${path}`,
    changeFrequency: path === "/" ? "weekly" : isAudience(path) ? "monthly" : "yearly",
    priority: path === "/" ? 1 : isAudience(path) ? 0.8 : 0.5,
  }));
}

/** The robots answer for a private page — the root layout's default. */
export const NO_INDEX: Metadata["robots"] = { index: false, follow: false };

/** The robots answer for a page that opted in. */
export const INDEXED: Metadata["robots"] = { index: true, follow: true };

/**
 * The metadata a PUBLIC page adds over the root's: its own description, its canonical address and
 * `index`. The canonical is a path; `metadataBase` in the root layout makes it absolute. A page's
 * `openGraph` replaces the root's whole object (Next merges metadata one key deep), so the shared
 * fields are spelled out again here rather than lost.
 */
export function publicPage({
  path,
  title,
  description,
}: {
  path: string;
  /** Run through the root's "%s | Eve" template unless `absolute`. */
  title: string | { absolute: string };
  description: string;
}): Metadata {
  const ogTitle = typeof title === "string" ? pageTitle(title) : title.absolute;
  return {
    title,
    description,
    alternates: { canonical: path },
    robots: INDEXED,
    openGraph: { ...openGraphBase(), title: ogTitle, description, url: path, images: [PREVIEW_IMAGE] },
    twitter: { card: "summary_large_image", title: ogTitle, description, images: [TWITTER_IMAGE] },
  };
}

/** The Open Graph fields every page shares. */
export function openGraphBase() {
  return { siteName: SITE_NAME, locale: "he_IL", type: "website" as const };
}

/** app/opengraph-image.jpg's words — app/opengraph-image.alt.txt and twitter-image.alt.txt say the
 *  same (check:seo holds them together). */
export const PREVIEW_ALT = "Eve - פלטפורמה לעיצוב והפקת אירועים: מהסקיצה, אל האירוע.";

/**
 * The preview picture, named. The file beside the root layout reaches every page that does not set
 * its own `openGraph` — but a page that does (every `publicPage`) replaces the root's object whole,
 * and the picture went with it: /login and /signup unfurled with no image. Named here, it stays.
 */
const PREVIEW_IMAGE = { url: "/opengraph-image.jpg", width: 1200, height: 630, alt: PREVIEW_ALT, type: "image/jpeg" };
const TWITTER_IMAGE = { url: "/twitter-image.jpg", width: 1200, height: 630, alt: PREVIEW_ALT };

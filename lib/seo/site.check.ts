// npm run check:seo — the self-check of ./site.ts and ./paths.ts (EVE-26–30, EVE-48), and a scan of
// the app's pages: every route has a title of its own, and only the public pages are indexed.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { LEGAL_DOCS } from "@/lib/legal/documents";
import { FAQ } from "@/lib/marketing/faq";
import { PAGES } from "@/lib/marketing/pages";
import { jsonLd, structuredData } from "./structured-data";
import { ALWAYS_INDEXED, AUDIENCE_PATHS, LEGAL_PATHS, NOINDEX_HEADER_ROUTES, NOINDEX_VALUE, noindexHeaderRules } from "./paths";
import { INDEXED, NO_INDEX, PREVIEW_ALT, SITE_NAME, SITE_TITLE, TITLE_TEMPLATE, indexedPaths, pageTitle, publicPage, robotsFile, siteOrigin, sitemapEntries } from "./site";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

const HEBREW = /[֐-׿]/;
/** The site's name as a word of its own — "Events" and "My Event" are not it. */
const NAMED = new RegExp(`\\b${SITE_NAME}\\b`);

// ── The origin is APP_URL's, as configured; nothing usable → localhost. ─────────────────────────────
assert(siteOrigin("https://eve.example/") === "https://eve.example", "the origin, without its slash");
assert(siteOrigin("https://eve.example/some/path") === "https://eve.example", "a path in APP_URL is dropped");
assert(siteOrigin(undefined) === "http://localhost:3000", "unset → localhost");
assert(siteOrigin("eve.example") === "http://localhost:3000", "not an absolute URL → localhost");
assert(siteOrigin("ftp://eve.example") === "http://localhost:3000", "not http(s) → localhost");

// ── Which pages are listed: the landing, the businesses' pages and the account screens always, the legal documents only once published. ─────────────
assert(indexedPaths("draft").join() === "/,/designers,/venues,/equipment-suppliers,/signup,/login", `draft: ${indexedPaths("draft")}`);
assert(indexedPaths("published").join() === "/,/designers,/venues,/equipment-suppliers,/signup,/login,/privacy,/terms,/accessibility", "published");
assert(
  [...LEGAL_PATHS].sort().join() === LEGAL_DOCS.map((d) => `/${d.slug}`).sort().join(),
  "LEGAL_PATHS are the legal documents' own addresses",
);

// ── robots.txt and the sitemap. ──────────────────────────────────────────────────────────────────
const robots = robotsFile("https://eve.example");
assert(robots.sitemap === "https://eve.example/sitemap.xml", "robots names the sitemap");
const rules = Array.isArray(robots.rules) ? robots.rules : [robots.rules];
assert(rules.length === 1 && rules[0].userAgent === "*", "one rule, for every crawler — no AI crawler is shut out");
assert(rules[0].allow === "/" && rules[0].disallow === "/api/", "everything but the API may be crawled");
const map = sitemapEntries("https://eve.example", "draft");
assert(map.map((e) => e.url).join() === "https://eve.example,https://eve.example/designers,https://eve.example/venues,https://eve.example/equipment-suppliers,https://eve.example/signup,https://eve.example/login", "sitemap urls");
assert(map[0].priority === 1, "the landing first");
assert(sitemapEntries("https://eve.example", "published").length === 9, "the legal pages join when published");

// ── A public page: its description, its canonical, index — and the shared Open Graph kept. ─────────
const login = publicPage({ path: "/login", title: "Sign In", description: "d" });
assert(login.alternates?.canonical === "/login", "canonical");
assert(login.robots === INDEXED, "indexed");
assert(login.openGraph?.title === "Sign In | Eve", "og title follows the template");
assert(TITLE_TEMPLATE === "%s | Eve" && pageTitle("Dashboard") === `Dashboard | ${SITE_NAME}`, "the template is <Page> | Eve");
assert(SITE_TITLE.startsWith(`${SITE_NAME} | `) && !HEBREW.test(SITE_TITLE), "the site's own title is English, the name first");
const og = login.openGraph as { siteName?: string; locale?: string; url?: string };
assert(og.siteName === "Eve" && og.locale === "he_IL" && og.url === "/login", "og shared fields");
const ogImages = (login.openGraph as { images?: { url: string; width: number }[] }).images ?? [];
assert(ogImages.length === 1 && ogImages[0].url === "/opengraph-image.jpg" && ogImages[0].width === 1200, "a public page names the preview picture");
const twImages = (login.twitter as { images?: { url: string }[] }).images ?? [];
assert(twImages[0]?.url === "/twitter-image.jpg", "…and the twitter one");
const home = publicPage({ path: "/", title: { absolute: "Eve | x" }, description: "d" });
assert(home.openGraph?.title === "Eve | x", "an absolute title is not templated");

// ── The X-Robots-Tag header covers every page a stranger can reach by a link. ──────────────────────
for (const must of ["/join/:path*", "/v/:path*", "/client", "/client/:path*", "/reset", "/welcome"])
  assert((NOINDEX_HEADER_ROUTES as readonly string[]).includes(must), `noindex header on ${must}`);
assert(noindexHeaderRules().every((r) => r.headers[0].key === "X-Robots-Tag" && r.headers[0].value === NOINDEX_VALUE), "header value");
/** Does a next.config `source` match this path? Exact, or a `/:path*` prefix (which matches the bare prefix too). */
const sourceMatches = (source: string, path: string) => {
  if (!source.endsWith("/:path*")) return source === path;
  const prefix = source.slice(0, -"/:path*".length);
  return path === prefix || path.startsWith(`${prefix}/`);
};
assert(sourceMatches("/client/:path*", "/client") && sourceMatches("/client/:path*", "/client/events/1"), "matcher");
assert(!sourceMatches("/login/code", "/login"), "a sub-page's source is not its parent's");
for (const path of indexedPaths("published"))
  assert(
    !NOINDEX_HEADER_ROUTES.some((r) => sourceMatches(r, path)),
    `an indexed page never carries the noindex header: ${path}`,
  );

// ── The pages themselves. ────────────────────────────────────────────────────────────────────────
const APP = join(process.cwd(), "app");
function pages(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return pages(p);
    return name === "page.tsx" ? [p] : [];
  });
}
/** "/(app)/billing/[id]/page.tsx" → "/billing/[id]": route groups out, the page file off. */
const routeOf = (file: string) =>
  "/" +
  relative(APP, file)
    .split(sep)
    .slice(0, -1)
    .filter((s) => !(s.startsWith("(") && s.endsWith(")")))
    .join("/");

const files = pages(APP);
assert(files.length > 30, `found the pages (${files.length})`);
const root = readFileSync(join(APP, "layout.tsx"), "utf8");
assert(root.includes("robots: NO_INDEX"), "the root layout is noindex by default");
assert(root.includes("template: TITLE_TEMPLATE") && root.includes("metadataBase"), "the root layout has the title template and metadataBase");

const legalPage = readFileSync(join(APP, "(legal)", "legal-page.tsx"), "utf8");
for (const file of files) {
  const src = readFileSync(file, "utf8");
  const route = routeOf(file);
  const legal = (LEGAL_PATHS as readonly string[]).includes(route);
  // Every route names itself — a title, or the legal pages' shared builder.
  const audience = (AUDIENCE_PATHS as readonly string[]).includes(route);
  assert(/title:/.test(src) || (audience && src.includes("audienceMetadata(")) || (legal && src.includes("legalMetadata(")), `${route} has no title of its own`);
  // The tab's words: English (but for the three pages below), and never the site's name by hand — the root's template adds it.
  const declared = /export const metadata[\s\S]*?;\n/.exec(src)?.[0] ?? "";
  for (const [, title] of declared.matchAll(/title: "([^"]*)"/g)) {
    assert(!HEBREW.test(title), `${route}: the tab title "${title}" is Hebrew — tab titles are English (lib/seo/site.ts)`);
    assert(!/[·|—]/.test(title) && !NAMED.test(title), `${route}: "${title}" spells out the site's name or a separator — the template adds them`);
  }
  // Only the public pages opt in to being listed.
  const optsIn = src.includes("publicPage(") || src.includes("robots: INDEXED") || /index:\s*true/.test(src);
  const isPublic = (ALWAYS_INDEXED as readonly string[]).includes(route);
  if (isPublic) assert(src.includes("publicPage(") || (audience && src.includes("audienceMetadata(")), `${route} is public and must use publicPage()`);
  else assert(!optsIn, `${route} is private but opts in to being indexed`);
}
// ── The businesses' pages (EVE-60): each is found by its own Hebrew words, and is open signed out. ─────
const proxy = readFileSync(join(process.cwd(), "proxy.ts"), "utf8");
const llms = readFileSync(join(process.cwd(), "public", "llms.txt"), "utf8");
const landing = readFileSync(join(APP, "page.tsx"), "utf8");
const shared = readFileSync(join(process.cwd(), "components", "marketing", "audience-page.tsx"), "utf8");
assert(shared.includes("publicPage({ path: p.path, title: p.phrase, description: p.description })"), "their metadata is publicPage's, titled by the phrase");
const audiences = Object.entries(PAGES);
assert(audiences.map(([, p]) => p.path).sort().join() === [...AUDIENCE_PATHS].sort().join(), "one page for each address");
const PHRASES: Record<string, string> = { "/designers": "תוכנה למעצבי אירועים", "/venues": "תוכנה לניהול אולם אירועים", "/equipment-suppliers": "קטלוג ציוד לאירועים" };
for (const [business, p] of audiences) {
  const own = files.filter((f) => routeOf(f) === p.path);
  assert(own.length === 1, `${p.path} is one page, and no app screen's`);
  const src = readFileSync(own[0], "utf8");
  assert(src.includes(`audienceMetadata("${business}")`) && src.includes(`<AudiencePage business="${business}"`), `${p.path} is the ${business}'s`);
  assert(p.phrase === PHRASES[p.path], `${p.path} is titled by the words EVE-60 asks for`);
  assert(HEBREW.test(p.phrase) && !/[a-z]/i.test(p.phrase) && !/[·|—]/.test(p.phrase), `${p.path}: the title is Hebrew, and the template adds the name`);
  assert(pageTitle(p.phrase).length <= 60, `${p.path}: the title fits a search result`);
  assert(p.description.startsWith(p.phrase) && p.description.length <= 160, `${p.path}: the description opens with the phrase and fits (${p.description.length})`);
  const h1 = src.match(/<h1[^>]*>([\s\S]*?)<\/h1>/g) ?? [];
  assert(h1.length === 1 && h1[0].replace(/<[^>]*>/g, "").trim().startsWith(p.phrase), `${p.path}: one H1, and it opens with the phrase`);
  assert(proxy.includes(`"${p.path}"`), `${p.path} is public in proxy.ts`);
  assert(landing.includes(`PAGES.${business}.path`), `the landing leads to ${p.path}`);
  assert(llms.includes(`(${p.path})`), `llms.txt names ${p.path}`);
}

// ── A picture named on a public page is there, by day and by night. ─────────────────────────────────
for (const f of [join(APP, "page.tsx"), ...files.filter((x) => (AUDIENCE_PATHS as readonly string[]).includes(routeOf(x)))])
  for (const [shot, name] of readFileSync(f, "utf8").matchAll(/<Shot\s+name="([^"]+)"[\s\S]*?\/>/g))
    for (const file of shot.includes("night={false}") ? [name] : [`${name}-day`, `${name}-night`])
      assert(existsSync(join(process.cwd(), "public", "landing", `${file}.webp`)), `public/landing/${file}.webp is there`);

// ── The structured data (EVE-61): the page's own questions, no price, and nothing that closes the script. ──
const ld = structuredData("https://eve.example", FAQ, null);
const [org, software, faq] = ld["@graph"] as Record<string, unknown>[];
assert(ld["@context"] === "https://schema.org" && org["@type"] === "Organization" && software["@type"] === "SoftwareApplication" && faq["@type"] === "FAQPage", "the three things it says");
assert(!/offers|price|aggregateRating|review/i.test(JSON.stringify([org, software])), "no offer, price or rating while there is none");
assert(!("email" in org) && (structuredData("https://eve.example", FAQ, "help@eve.example")["@graph"][0] as { email?: string }).email === "help@eve.example", "an address only when there is one");
assert((software.publisher as { "@id": string })["@id"] === org["@id"], "the app is published by the organisation");
const asked = faq.mainEntity as { name: string; acceptedAnswer: { text: string } }[];
assert(asked.length === FAQ.length && asked.every((q, n) => q.name === FAQ[n].q && q.acceptedAnswer.text === FAQ[n].a), "the questions are the page's");
const hostile = jsonLd({ a: "</script><script>alert(1)</script>" });
assert(!hostile.includes("<") && (JSON.parse(hostile) as { a: string }).a.startsWith("</script>"), "no text can close the script, and it still reads back");
assert(landing.includes("jsonLd(structuredData("), "the landing carries it");

assert(legalPage.includes("publicPage(") && legalPage.includes("robots: NO_INDEX"), "the legal pages index only once published");
assert(legalPage.includes("TAB_TITLE[slug]") && !legalPage.includes("title: doc.title"), "the legal pages' tab titles are the English ones");
for (const p of ["icon.svg", "apple-icon.png", "favicon.ico", "opengraph-image.jpg", "twitter-image.jpg", "opengraph-image.alt.txt"])
  assert(existsSync(join(APP, p)), `app/${p} is there (scripts/brand/)`);
for (const alt of ["opengraph-image.alt.txt", "twitter-image.alt.txt"])
  assert(readFileSync(join(APP, alt), "utf8").trim() === PREVIEW_ALT, `app/${alt} says PREVIEW_ALT`);
assert(statSync(join(APP, "opengraph-image.jpg")).size < 600 * 1024, "the preview picture stays under WhatsApp's ~600 KB");
assert(NO_INDEX !== INDEXED, "two answers");

console.log(`check:seo ✓ (${files.length} pages)`);

// Which addresses a search engine may list, and which must say "noindex" in their own response
// (EVE-29, EVE-48).
//
// IMPORTS NOTHING. next.config.ts reads NOINDEX_HEADER_ROUTES by relative path at build time, where
// the `@/` alias is out of reach — keep it plain data, like lib/security/headers.ts.
//
// Two layers, because they fail differently:
//
//  - The root layout's metadata is `noindex` by DEFAULT, and only the public pages opt in
//    (`indexedRobots`, lib/seo/site.ts). A page added later is private until someone decides it is
//    not — the safe way round for an app whose every other screen holds a client's event.
//
//  - The routes below also carry an `X-Robots-Tag` HEADER. They are the ones a crawler can actually
//    reach signed out (an invitation link, a 3D link, a reset link pasted somewhere public). The
//    header is on every response the route gives — a dead-link page, an error, a redirect — where a
//    <meta> tag exists only if the page rendered.
//
// Nothing private is listed in robots.txt's Disallow: a disallowed page is never fetched, so its
// noindex is never read, and Google may still list the bare address it saw linked elsewhere.

/** The page of each business (EVE-60). Not "/suppliers": that is the studio's own screen. proxy.ts opens
 *  each by name (check:seo holds the two together). */
export const AUDIENCE_PATHS = ["/designers", "/venues", "/equipment-suppliers"] as const;

/** The marketing and account pages a search engine may list, always. */
export const ALWAYS_INDEXED = ["/", ...AUDIENCE_PATHS, "/signup", "/login"] as const;

/** The legal documents — listed only once LEGAL_STATUS is "published" (lib/legal/status.ts). */
export const LEGAL_PATHS = ["/privacy", "/terms", "/accessibility"] as const;

export const NOINDEX_VALUE = "noindex, nofollow";

/** next.config `headers()` sources that answer `X-Robots-Tag: noindex, nofollow`. */
export const NOINDEX_HEADER_ROUTES = [
  // Token pages: whoever holds the link reads them, nobody else should find them.
  "/join/:path*",
  "/v/:path*",
  // A studio's form is found from the studio's own site.
  "/inquiry/:path*",
  "/client",
  "/client/:path*",
  // Landings of a one-time link or a first sign-in — nothing for a stranger there.
  "/reset",
  "/reset/:path*",
  "/welcome",
  "/login/code",
  // Never a page.
  "/api/:path*",
] as const;

export function noindexHeaderRules(): { source: string; headers: { key: string; value: string }[] }[] {
  return NOINDEX_HEADER_ROUTES.map((source) => ({
    source,
    headers: [{ key: "X-Robots-Tag", value: NOINDEX_VALUE }],
  }));
}

import type { MetadataRoute } from "next";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/seo/site";
import { THEME_GROUND } from "@/lib/theme/script";

// Eve as an icon on a home screen (EVE-81). Served at /manifest.webmanifest, linked from every page by Next.
//
// start_url is /dashboard for EVERYBODY: the guards behind it already know where each kind lands — a
// supplier's orders, a client's event, the sign-in (lib/auth/guard.ts). The manifest is one file for all
// of them, and must not hold a second copy of that rule.
//
// The colours are the day's: a manifest cannot know the lights. They show while the app opens; from the
// first paint the bar follows the page (THEME_SCRIPT).
//
// No service worker: nothing here works offline, and no browser we support asks for one to install.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: SITE_NAME,
    short_name: SITE_NAME,
    description: SITE_DESCRIPTION,
    lang: "he",
    dir: "rtl",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: THEME_GROUND.light,
    theme_color: THEME_GROUND.light,
    // Made by `npm run brand:icons`.
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

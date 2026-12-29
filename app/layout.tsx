import type { Metadata } from "next";
import { Assistant, Space_Grotesk, Urbanist } from "next/font/google";
import { docFontVariables } from "./doc-fonts";
import { NO_INDEX, SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, TITLE_TEMPLATE, openGraphBase, siteOrigin } from "@/lib/seo/site";
import { THEME_SCRIPT } from "@/lib/theme/script";
import { INSTALL_SCRIPT } from "@/lib/install/script";
import "./globals.css";

// The faces (DESIGN.md). Assistant carries every Hebrew word: headlines at 800, the UI and
// running text at 400–700.
const assistant = Assistant({
  variable: "--font-assistant",
  subsets: ["hebrew", "latin"],
  weight: ["400", "500", "600", "700", "800"],
});

// Space Grotesk sets numbers, measurements and the Latin FIG captions on a drawing — never words.
const grotesk = Space_Grotesk({
  variable: "--font-grotesk",
  subsets: ["latin"],
  weight: ["400", "500"],
});

// Urbanist is reserved for the Eve wordmark.
const urbanist = Urbanist({
  variable: "--font-urbanist",
  subsets: ["latin"],
  weight: ["900"],
});

// Every page's title is "<Its Own> | Eve" through the template, in English (lib/seo/site.ts says
// why); a page with none says what Eve is.
// PRIVATE BY DEFAULT: no search engine may list a page unless it opts in with `publicPage()`
// (lib/seo/site.ts) — the landing, sign-in, sign-up and, once published, the legal pages
// (lib/seo/paths.ts). The icons and the link-preview picture are files beside this layout
// (icon.svg, apple-icon.png, favicon.ico, opengraph-image.png, twitter-image.png), made by
// scripts/brand/.
export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin()),
  title: { default: SITE_TITLE, template: TITLE_TEMPLATE },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  // On an iPhone's home screen (EVE-81): the name under the icon, and a status bar in the page's own colour
  // with ink the phone picks to read on it. "black-translucent" would always be white ink, on a cream page.
  appleWebApp: { capable: true, title: SITE_NAME, statusBarStyle: "default" },
  robots: NO_INDEX,
  openGraph: { ...openGraphBase(), title: SITE_TITLE, description: SITE_DESCRIPTION },
  twitter: { card: "summary_large_image", title: SITE_TITLE, description: SITE_DESCRIPTION },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // suppressHydrationWarning on these two only: browser extensions stamp their own attributes on
    // <html>/<body> before React hydrates (ColorZilla's cz-shortcut-listen, Grammarly's data-gr-*,
    // Dark Reader's data-darkreader-*). It silences attribute mismatches on THIS element, not its
    // children — a real mismatch anywhere in the app is still reported.
    <html
      lang="he"
      dir="rtl"
      className={`${assistant.variable} ${grotesk.variable} ${urbanist.variable} ${docFontVariables} h-full antialiased`}
      suppressHydrationWarning
    >
      {/* Light or dark before the first paint (lib/theme): the script sets data-theme on <html>,
          which is why <html> carries suppressHydrationWarning — the server never knows the lights. */}
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: INSTALL_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}

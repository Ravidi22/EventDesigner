import type { Metadata } from "next";
import { Assistant, Urbanist, Space_Grotesk } from "next/font/google";
import { docFontVariables } from "./doc-fonts";
import { NO_INDEX, SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, TITLE_TEMPLATE, openGraphBase, siteOrigin } from "@/lib/seo/site";
import "./globals.css";

// Assistant carries every Hebrew surface — body, UI and display weights alike.
const assistant = Assistant({
  variable: "--font-assistant",
  subsets: ["hebrew", "latin"],
});

// Urbanist is reserved for the Eve wordmark and Latin brand moments.
const urbanist = Urbanist({
  variable: "--font-urbanist",
  subsets: ["latin"],
});

// Space Grotesk sets overlines and kickers only — never running text.
const grotesk = Space_Grotesk({
  variable: "--font-grotesk",
  subsets: ["latin"],
  weight: ["400", "500"],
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
      className={`${assistant.variable} ${urbanist.variable} ${grotesk.variable} ${docFontVariables} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}

import type { MetadataRoute } from "next";
import { sitemapEntries } from "@/lib/seo/site";

// /sitemap.xml (EVE-29): the pages a search engine may list, and only those — the legal documents
// join once they are published (lib/legal/status.ts).
export default function sitemap(): MetadataRoute.Sitemap {
  return sitemapEntries();
}

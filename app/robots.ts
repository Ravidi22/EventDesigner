import type { MetadataRoute } from "next";
import { robotsFile } from "@/lib/seo/site";

// /robots.txt (EVE-29). Every crawler is welcome on the public pages, AI assistants included — when
// someone asks one for "תוכנה למעצבי אירועים", it should be able to have read Eve. What must not be
// listed says so itself (`noindex`, lib/seo/paths.ts), which a Disallow here would hide from it.
export default function robots(): MetadataRoute.Robots {
  return robotsFile();
}

// Each business's own page (EVE-60): its address, what it is found by, and what a search result says of it.
// PURE data; the page itself is app/designers, app/venues, app/equipment-suppliers, each a composition of
// its own. The TITLE is the search's own words, in Hebrew (lib/seo/site.ts says why these three are).
//
// ⚠ /suppliers is the studio's screen (ספקים ורכש), so the suppliers' page has another address.
import type { BusinessChoice } from "@/lib/auth/kinds";
import type { AUDIENCE_PATHS } from "@/lib/seo/paths";

export interface AudiencePage {
  path: (typeof AUDIENCE_PATHS)[number];
  /** What the page is found by: its title, and the start of its headline. */
  phrase: string;
  description: string;
  /** Its word in a menu. */
  short: string;
  /** The link to it from the landing page. */
  more: string;
}

export const PAGES: Record<BusinessChoice, AudiencePage> = {
  designer: {
    path: "/designers",
    phrase: "תוכנה למעצבי אירועים",
    description: "תוכנה למעצבי אירועים: פגישה עם הלקוח, מצגת במסך מלא, סקיצה במידות אמת, הצעת מחיר ולוח הפקה שסופר לאחור מתאריך האירוע.",
    short: "לסטודיו",
    more: "מהפגישה ועד ההקמה",
  },
  venue: {
    path: "/venues",
    phrase: "תוכנה לניהול אולם אירועים",
    description: "תוכנה לניהול אולם אירועים: יומן תפוסה עם אופציות, כרטיס לכל אירוע, חבילות תפריט, לו״ז הערב והסקיצה של הסטודיו שמעצב.",
    short: "לאולמות",
    more: "מה יש בכרטיס של ערב",
  },
  supplier: {
    path: "/equipment-suppliers",
    phrase: "קטלוג ציוד לאירועים",
    description: "קטלוג ציוד לאירועים שסטודיואים לעיצוב מציבים בתוכנית במידות אמת. פרסום בשוק הספקים, ייבוא מקובץ CSV ומענה להזמנות.",
    short: "לספקים",
    more: "איך פריט מגיע לתוכנית",
  },
};

/** The three, in the order a menu gives them. */
export const PAGE_LINKS = (["designer", "venue", "supplier"] as const).map((id) => ({ href: PAGES[id].path, label: PAGES[id].short }));

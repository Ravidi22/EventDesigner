// Who holds personal data for Eve, what of it, and where (EVE-97). The privacy policy's list is drawn from
// here (docs/privacy.ts), and so are the `subprocessors` and `dataRegion` facts (facts.ts). Plain data.
//
// A vendor is here because the app sends it something TODAY: adding, dropping or moving one is an edit here
// in the same change. Where each line was checked, and whether its data agreement is in force, is the table
// in docs/legal/README.md. GitHub is here because the nightly backup
// (.github/workflows/backup.yml) carries a dump of the database through GitHub's own servers.

export interface Subprocessor {
  /** The company, as its own agreement names it. */
  name: string;
  /** What it does for Eve. */
  role: string;
  /** Which personal data reaches it. */
  holds: string;
  where: string;
}

export const SUBPROCESSORS: Subprocessor[] = [
  {
    name: "Vercel",
    role: "הפעלת האתר והמערכת",
    holds: "כל בקשה ששולחים ל־Eve עוברת דרכה, ונשמרים לזמן קצר יומנים טכניים, ובהם כתובת IP",
    where: "המערכת רצה בפרנקפורט שבגרמניה; ייתכן עיבוד גם בארצות הברית",
  },
  {
    name: "Neon (מקבוצת Databricks)",
    role: "מסד הנתונים",
    holds: "החשבונות, האירועים, הלקוחות, האורחים, הקטלוג והמסמכים",
    where: "פרנקפורט שבגרמניה",
  },
  {
    name: "Cloudflare",
    role: "אחסון קבצים, בדיקה נגד בוטים בהרשמה ובאיפוס סיסמה, והעברת מיילים שנשלחים אלינו",
    holds: "תמונות, לוגו וחתימות; עותקי הגיבוי של מסד הנתונים ושל התמונות; כתובת IP ופרטי הדפדפן בזמן הבדיקה; ומיילים שנשלחים לכתובות של Eve, בזמן העברתם",
    where: "הקבצים באיחוד האירופי; הבדיקה והעברת המיילים ברשת העולמית שלה",
  },
  {
    name: "Resend",
    role: "שליחת מיילים מהמערכת",
    holds: "הכתובת של מי שמקבל את המייל, ותוכן המייל",
    where: "ארצות הברית",
  },
  {
    name: "GitHub (מקבוצת Microsoft)",
    role: "הרצת הגיבוי הלילי",
    holds: "עותק של מסד הנתונים ושל התמונות עובר דרך שרת זמני שלה בזמן הגיבוי, ואינו נשמר שם",
    where: "GitHub אינה מתחייבת למיקום; ייתכן עיבוד בארצות הברית",
  },
];

/** Where the data stands, in one line: the same places as the list above. */
export const DATA_REGION =
  "מסד הנתונים והמערכת בפרנקפורט שבגרמניה, התמונות והקבצים באיחוד האירופי, והמיילים שהמערכת שולחת בארצות הברית";

/** Services a person chooses to connect: not Eve's vendors, but the data goes there once they do. */
export const CONNECTED_SERVICES: string[] = [
  "Google: אם נכנסים עם חשבון Google או מחברים את יומן Google. ליומן נכתבות הפגישות שנקבעו ב־Eve, עם שם הלקוח והטלפון שלו.",
  "אפליקציית בינה מלאכותית (Claude, ChatGPT או Gemini): אם מישהו מהעסק חיבר אותה ל־Eve, היא רואה את המידע של העסק שהחיבור מאפשר, ובו גם פרטי אירועים ולקוחות.",
];

/** "A, B, C ו־D", for a sentence. */
export function vendorNames(list: Subprocessor[] = SUBPROCESSORS): string {
  const names = list.map((s) => s.name);
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} ו־${names.at(-1)}`;
}

/** One line of the policy's list for each vendor. */
export const vendorLines = (list: Subprocessor[] = SUBPROCESSORS): string[] =>
  list.map((s) => `${s.name} - ${s.role}. מה מגיע אליה: ${s.holds}. איפה: ${s.where}.`);

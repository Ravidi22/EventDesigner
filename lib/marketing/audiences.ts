// Who Eve is for, as the public pages say it (EVE-32). PURE data: the landing page reads it, and
// check:onboarding holds its voice (no first person, no one "you", no guess at a person's gender).
//
// A business is NAMED as /welcome names it (CHOICE_LABEL): the words on the button's page, the
// sign-up's title and the card it opens on are one name for one thing. An event owner is not a business
// and never signs up: the row says how they come in, and its link is the sign-in.
import { CHOICE_LABEL, withBusiness, type BusinessChoice } from "@/lib/auth/kinds";

export interface Audience {
  id: BusinessChoice;
  label: string;
  /** One sentence: what this business does here. */
  line: string;
  /** The sign-up button, and what it says while production takes requests (ACCESS_WAITLIST). */
  cta: string;
  ctaEarly: string;
  /** The section of the landing page that is about it. */
  section: string;
}

export const AUDIENCES: readonly Audience[] = [
  {
    id: "designer",
    label: CHOICE_LABEL.designer,
    line: "שרטוט האולם, הצעת המחיר, מפת ההצבה ורשימת הציוד של כל אירוע.",
    cta: "פתיחת חשבון סטודיו",
    ctaEarly: "בקשת גישה לסטודיו",
    section: "features",
  },
  {
    id: "venue",
    label: CHOICE_LABEL.venue,
    line: "יומן התפוסה, האירועים והתפריטים, וקישור לסטודיו שמעצב כל ערב.",
    cta: "פתיחת חשבון אולם",
    ctaEarly: "בקשת גישה לאולם",
    section: "venues",
  },
  {
    id: "supplier",
    label: CHOICE_LABEL.supplier,
    line: "קטלוג שסטודיואים מוצאים בשוק הספקים, וההזמנות שמגיעות ממנו.",
    cta: "פתיחת חשבון ספק",
    ctaEarly: "בקשת גישה לספק",
    section: "suppliers",
  },
];

export const CLIENT = {
  label: "בעלי אירוע",
  line: "הסקיצה של האירוע בטלפון, בלי מחירים. נכנסים בהזמנה אישית מהסטודיו.",
  cta: "כניסה לבעלי אירוע",
  href: "/login?kind=client",
} as const;

export const audience = (id: BusinessChoice): Audience => AUDIENCES.find((a) => a.id === id)!;

/** Where a business's button leads, and its words: a request while the waitlist is armed. */
export function signUpOf(id: BusinessChoice, early: boolean): { href: string; label: string } {
  const a = audience(id);
  return { href: withBusiness("/signup", id), label: early ? a.ctaEarly : a.cta };
}

/** What a business's section shows: a name and a sentence, each something the app does today. */
export interface Point {
  title: string;
  body: string;
}

export const VENUE_POINTS: readonly Point[] = [
  { title: "יומן תפוסה", body: "כל תאריך עם האולמות שנתפסו בו. אופציה מסומנת בנפרד, עד היום שנקבע לה." },
  { title: "אירועים", body: "הלקוח, המוזמנים, המנות המיוחדות ולוח הערב בכרטיס אחד. סגירת כמות קובעת את המספר הסופי." },
  { title: "תפריטים", body: "מנות וחבילות לפי שלבי הארוחה. החישוב הוא לפי מספר המנות, ולא פחות מהמינימום שבחבילה." },
  { title: "קישור לסטודיו", body: "הזמנה באימייל פותחת את האירוע גם אצל הסטודיו. שינוי בתאריך או במספר המוזמנים מגיע אליו, והמחירים והתפריט נשארים באולם." },
];

export const SUPPLIER_POINTS: readonly Point[] = [
  { title: "קטלוג", body: "שם, תמונה, מידות ומחיר לכל פריט. רשימה קיימת נכנסת מקובץ CSV." },
  { title: "פרסום", body: "פריט הוא טיוטה עד שמפרסמים אותו, ורק אז סטודיואים מוצאים אותו בשוק הספקים." },
  { title: "הזמנות", body: "כל הזמנה מגיעה עם הפריטים, הכמויות והתאריכים. התשובה היא אישור, אישור חלקי או דחייה, והסטודיו רואה אותה מיד." },
];

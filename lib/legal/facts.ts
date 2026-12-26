// What only the business owner can supply, in ONE place (EVE-8/9/10). Every value is null until Ravid
// provides it; the texts name them as {{key}} and the page draws a missing one as a placeholder, so the
// lawyer and Ravid can see at a glance what is still owed. Filling a value here fills it everywhere.
//
// ⚠ `dataRegion` waits on the owner: the app runs in Frankfurt (vercel.json), but where the database,
// the files and the mail provider keep their data is written in their accounts, not in this repo. A
// new service that receives personal data goes into `subprocessors` — see docs/legal/README.md.

export const FACT_LABELS = {
  legalName: "השם המשפטי של מי שמפעיל את Eve",
  companyNumber: "מספר העסק (ח״פ / ע״מ)",
  address: "כתובת העסק",
  contactEmail: "אימייל לפניות",
  privacyEmail: "אימייל לפניות בנושא פרטיות",
  effectiveDate: "תאריך תחילה",
  subprocessors: "ספקי המשנה (אחסון, מסד נתונים, קבצים, דואר)",
  dataRegion: "המדינה / האזור שבהם נשמר המידע",
  retentionAfterClose: "תקופת השמירה אחרי סגירת חשבון",
  taxRecordsYears: "שנות שמירת מסמכי חיוב",
  pricingNoticeDays: "ימי הודעה מראש לפני חיוב או שינוי מחיר",
  termsNoticeDays: "ימי הודעה מראש לפני שינוי בתנאים",
  courtCity: "העיר של בית המשפט המוסמך",
  accessibilityName: "שם רכז/ת הנגישות",
  accessibilityPhone: "טלפון רכז/ת הנגישות",
  accessibilityEmail: "אימייל רכז/ת הנגישות",
  auditDate: "תאריך בדיקת הנגישות",
  auditScope: "הדפדפנים וטכנולוגיות העזר שנבדקו",
  accessibilityReplyDays: "תוך כמה ימים עונים לפנייה בנושא נגישות",
} as const;

export type FactKey = keyof typeof FACT_LABELS;

export const LEGAL_FACTS: Record<FactKey, string | null> = {
  legalName: null,
  companyNumber: null,
  address: null,
  contactEmail: "support@evestudio.co.il",
  privacyEmail: "privacy@evestudio.co.il",
  effectiveDate: null,
  subprocessors:
    "Vercel (הפעלת האפליקציה), Neon (מסד הנתונים), Cloudflare (קבצים, דומיין, בדיקת בוטים והעברת דואר נכנס), Resend (שליחת אימיילים) ו־Google (תיבת הדואר לפניות, ולמי שבחר בכך גם כניסה עם Google וחיבור יומן)",
  dataRegion: null,
  retentionAfterClose: null,
  taxRecordsYears: null,
  pricingNoticeDays: null,
  termsNoticeDays: null,
  courtCity: null,
  accessibilityName: null,
  accessibilityPhone: null,
  accessibilityEmail: null,
  auditDate: null,
  auditScope: null,
  accessibilityReplyDays: null,
};

export const isFactKey = (key: string): key is FactKey => Object.hasOwn(FACT_LABELS, key);

const EMAIL_FACTS: FactKey[] = ["contactEmail", "privacyEmail", "accessibilityEmail"];
const PHONE_FACTS: FactKey[] = ["accessibilityPhone"];

/** Where a supplied fact links to — decided by WHICH fact it is, never by what its value looks like
 *  (a company number or a date typed 2026-12-01 is digits and dashes too). Null = plain text. */
export function factHref(key: FactKey, value: string): string | null {
  const v = value.trim();
  if (EMAIL_FACTS.includes(key)) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? `mailto:${v}` : null;
  if (PHONE_FACTS.includes(key)) return /^\+?[\d\s-]{7,}$/.test(v) ? `tel:${v.replace(/[\s-]/g, "")}` : null;
  return null;
}

/** The facts still owed — null or blank. */
export function missingFacts(facts: Record<FactKey, string | null> = LEGAL_FACTS): FactKey[] {
  return (Object.keys(FACT_LABELS) as FactKey[]).filter((k) => !facts[k]?.trim());
}

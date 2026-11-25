// What the app cannot yet show of a supplier's product — one entry per missing capability, named
// by the products that need it (ProductDef.gaps). Found by setting each supplier photograph beside
// what the app builds (2026-11-21). The seed's report (scripts/supplier-seed.ts --gaps) prints this
// list with the products under each, so it stays the data's own and never drifts from it.

export interface Gap {
  id: string;
  area: "כיסאות" | "זכוכית וכלים" | "פמוטים" | "תאורה" | "כללי";
  title: string;
  /** What the photograph shows, and what the app draws instead. */
  detail: string;
  /** "missing" = no field or picture says it; "approx" = drawn by the nearest thing the app has;
   *  "planned" = in the 2026-11-21 bug-round spec, not built yet. */
  kind: "missing" | "approx" | "planned";
}

export const GAPS: Gap[] = [
  // ── chairs ──────────────────────────────────────────────────────────────────────────────────
  { id: "chair-bar-height", area: "כיסאות", kind: "missing", title: "כיסא בר (מושב בגובה 75 ס״מ)", detail: "גובה המושב בתלת־ממד מוגבל ל־45 ס״מ (seatHeight), וסגנון ״שרפרף / בר״ הוא פוף עגול בלי גב. כיסא בר עם גב וטבעת רגליים (סן טרופז בר) נבנה ככיסא אוכל עם גב גבוה מאוד." },
  { id: "chair-back-ring", area: "כיסאות", kind: "missing", title: "גב טבעת / אליפסה פתוחה", detail: "ונציה (טבעת אליפסה), וינה וניירובי (אליפסה עם קש). אין סגנון כזה — נבנה כגב מלא של כיסא אוכל." },
  { id: "chair-back-loops", area: "כיסאות", kind: "missing", title: "גב לולאות (פניקס / שאנל) ומעויין", detail: "שאנל (שתי לולאות משולבות), דיימונד (מעויין בתוך עיגול), ארט דקו (אליפסות משולבות). נבנה כגב מלא." },
  { id: "chair-back-napoleon", area: "כיסאות", kind: "approx", title: "נפוליאון ≠ צ׳יברי", detail: "לנפוליאון משענת עליונה מקושתת ושבכה של מוטות אנכיים; באפליקציה ״נפוליאון / טיפאני״ הוא ציור אחד — גב סולם של צ׳יברי." },
  { id: "chair-back-lattice", area: "כיסאות", kind: "approx", title: "גב סריג איקסים", detail: "איקסים: סריג של כמה X על רגלי צ׳יברי. נבנה כקרוס־בק — X אחד בתוך מסגרת עץ." },
  { id: "chair-bentwood", area: "כיסאות", kind: "missing", title: "עץ מכופף (בנטווד / תונט)", detail: "אוסטרלי, ספארי, ניירובי, ביסטרו פריז: גב לולאה מעץ מכופף וטבעת בין הרגליים. אין סגנון — נבנה ככיסא אוכל ישר." },
  { id: "chair-wishbone", area: "כיסאות", kind: "missing", title: "גב Y (ויקינג / וישבון)", detail: "משענת־ידיים מעוגלת ותמיכת Y, מושב קליעת חבל. נבנה ככיסא אוכל." },
  { id: "chair-iron-scroll", area: "כיסאות", kind: "missing", title: "ברזל מעוצב (גב לב / סלסולים)", detail: "רומיאו: גב ברזל עם סלסולי לב ומושב עגול. נבנה ככיסא אוכל במתכת שחורה." },
  { id: "chair-bolster", area: "כיסאות", kind: "missing", title: "גב גליל (בולסטר)", detail: "מדונה: גליל קטיפה על שני לוחות אנכיים. נבנה כגב מלא." },
  { id: "chair-round-seat", area: "כיסאות", kind: "missing", title: "מושב עגול ומשענת כרית", detail: "בלמונד וסן טרופז: מושב כרית עגול ומשענת אליפסה/עגולה מרופדת על מסגרת דקה. המושב בתלת־ממד הוא טרפז ישר והגב לוח." },
  { id: "chair-skirt", area: "כיסאות", kind: "missing", title: "חצאית מושב מסולסלת", detail: "סן טרופז: חצאית בד גלית מתחת לכרית. אין." },
  { id: "chair-fabric-pattern", area: "כיסאות", kind: "missing", title: "דוגמת בד (פסים) וקליעה", detail: "פסים בסן טרופז, קליעת שברון שחור־לבן בביסטרו פריז, רשת קש (cane) בגב של צ׳יברי עץ, ורסאי, ספארי. כיסא נבנה בצבע אחיד; טקסטורה לא מגיעה לתמונת הכיסא." },
  { id: "chair-boucle", area: "כיסאות", kind: "approx", title: "בוקלה", detail: "בד בוקלה מגורען — נבנה כקטיפה חלקה." },
  { id: "chair-folding-detail", area: "כיסאות", kind: "approx", title: "כיסא מתקפל — רגליים מוצלבות", detail: "במבוק ו־ורסאי: רגלי X בצד ומושב/גב קנים. סגנון ״מתקפל״ הוא לוחות ישרים." },

  // ── glass and vessels ──────────────────────────────────────────────────────────────────────
  { id: "glass-relief", area: "זכוכית וכלים", kind: "missing", title: "תבליט בזכוכית — מגש מלבני והוריקן שהתבליט שלו גוון", detail: "תבליט (פסים, חריטת יהלום, נקודות, אונות, ספירלה) בנוי עכשיו בגוף המסובב עצמו — ״זכוכית״ בעורך הצורה (סבב 2 של 2026-11-25), ונכתב על כל כלי הזכוכית של דקור ליין. נשאר: מגש מלבני (אין לו גוף מסובב), והוריקן שה״פסים״ שלו הם גוון אחד מתוך כמה — תבליט לגוון בלבד אין." },
  { id: "glass-rim", area: "זכוכית וכלים", kind: "missing", title: "שפה משוננת במגש מלבני", detail: "שפה משוננת / גלית בנויה עכשיו בגוף המסובב (״זכוכית״ → שפה). נשאר המגש המלבני, שאין לו גוף מסובב." },
  { id: "glass-open-sleeve", area: "זכוכית וכלים", kind: "approx", title: "הוריקן פתוח משני הצדדים", detail: "שרוול זכוכית בלי תחתית. נבנה כצילינדר עם תחתית." },
  { id: "glass-rect-pedestal", area: "זכוכית וכלים", kind: "missing", title: "מגש מלבני על רגל", detail: "גוף מסובב קיים רק לצורה עגולה; מגש מלבני על רגל נבנה מתוך שתי צורות (משטח + רגל) בקטגוריית ״אחר״." },
  { id: "glass-set", area: "זכוכית וכלים", kind: "missing", title: "סט של כמה פריטים בגבהים שונים", detail: "סטים של 2–3 פמוטים בגבהים שונים נמכרים כמוצר אחד. השורה בנויה מצורה לכל פריט (בסיס + צורות נוספות בגובה משלהן), אבל רק לפריט הראשון יש נר, ופריט מורכב (composite) — הדרך לסט — תמיד פרטי ולא מתפרסם בשוק הספקים." },
  { id: "glass-tableware", area: "זכוכית וכלים", kind: "missing", title: "כוסות שתייה — אין קטגוריית כלי שולחן", detail: "כוסות יין, מרטיני, הייבול: נשמרו בקטגוריית ״אגרטלים וכלים״ עם הצללית שלהן. עריכת השולחן בתלת־ממד (place settings) היא איור קבוע שלא קורא את הכוסות של הסטודיו, ואין כוס ״לכל סועד״ שנספרת לפי מספר המקומות." },
  { id: "glass-tint-lustre", area: "זכוכית וכלים", kind: "approx", title: "ברק מתכתי לגוון אחד", detail: "ברק מתכתי בנוי עכשיו (״זכוכית״ → ברק מתכתי) ונכתב בגביעים. בהוריקנים הברק שייך לגוון הדבש והאפור בלבד — זכוכית לגוון אין." },
  { id: "glass-gold-rim", area: "זכוכית וכלים", kind: "missing", title: "פס זהב על הכוס", detail: "כוס 23343-A: שפה וטבעת רגל בזהב. אין חומר שני על גוף מסובב אחד." },

  // ── candlesticks ───────────────────────────────────────────────────────────────────────────
  { id: "candle-guards", area: "פמוטים", kind: "approx", title: "זכוכיות מגן על קני הפמוט", detail: "נבנה בסבב E (CandleSpec.guard — גליל / טוליפ, בגודל משלו) וכתוב בשורות. נשאר: מגן בצורה אחרת (פעמון, צ׳ימני)." },
  { id: "candle-drops", area: "פמוטים", kind: "approx", title: "טיפות קריסטל תלויות מהזרועות", detail: "נבנה בסבב E (CandleSpec.drops) וכתוב בשורות." },
  { id: "candle-tiers", area: "פמוטים", kind: "approx", title: "קנים בגבהים מדורגים", detail: "נבנה בסבב E (CandleSpec.heights: מרכז גבוה / מדורג / לכל קנה) וכתוב בשורות." },
  { id: "candle-arms-shape", area: "פמוטים", kind: "missing", title: "צורת הזרועות (מניפה, מעגל רחב, קני זכוכית)", detail: "זרוע S נבנתה בסבב E וכתובה בשורות; מניפה של 13 קנים, זרועות במעגל רחב בשתי קומות וקני זכוכית/אקריליק שקופים — אין. הזרועות בתלת־ממד הן קשת אחידה בחומר הפמוט." },
  { id: "candle-taper-colour", area: "פמוטים", kind: "missing", title: "נרות צבעוניים", detail: "MIAMI מוצג עם נרות דקים בצבעים שונים. הנר תמיד בצבע שעווה." },
  { id: "candle-holder-height", area: "פמוטים", kind: "approx", title: "גובה הפמוט מול גובה הנר", detail: "פמוט מסובב לפי צללית: הגוף נבנה ב־78% מהגובה והנר ממלא את השאר, כך שגובה הפמוט שהוזן (בלי נר) מצטייר נמוך מהאמת." },

  // ── lighting ───────────────────────────────────────────────────────────────────────────────
  { id: "light-wall", area: "תאורה", kind: "missing", title: "מנורת קיר (אפליקציה)", detail: "אין פריט שנתלה על קיר בגובה. נשמרו כמנורות שולחן עם הערה." },
  { id: "light-floor-lamp", area: "תאורה", kind: "approx", title: "מנורה עומדת (רצפה)", detail: "מנורות ואהילים הן קטגוריית שולחן; מנורה רצפתית נשמרה בשכבת רצפה עם הגובה שלה." },
  { id: "light-straw", area: "תאורה", kind: "approx", title: "אהילי קש / ראטן", detail: "אהיל קלוע — החומר ״ראטן / קש״ כתוב; צורת הקליעה (פתוחה, שקופה לאור) אין." },
  { id: "light-moroccan", area: "תאורה", kind: "missing", title: "פנס מרוקאי (מתכת מחוררת וזכוכית צבעונית)", detail: "חירור בתבנית, זכוכיות צבעוניות, כיפה בצל. נבנה כאהיל/פנס חלק." },
  { id: "light-shape", area: "תאורה", kind: "approx", title: "צורת גוף שאין לה סגנון", detail: "הגוף נבנה מהסגנון הקרוב ביותר; ראה הערת השורה." },
  { id: "light-led-colour", area: "תאורה", kind: "missing", title: "תאורת RGB / צבע אור", detail: "מנורות שמשנות צבע. האור בתלת־ממד תמיד חם." },

  // ── general ────────────────────────────────────────────────────────────────────────────────
  { id: "sizes-estimated", area: "כללי", kind: "missing", title: "מידות לא פורסמו", detail: "הספק לא מפרסם מידות למוצר הזה; המידות בשורה הן הערכה סטנדרטית לסוג, ומסומנות ״מידות משוערות״ במפרט." },
  { id: "one-photo", area: "כללי", kind: "missing", title: "תמונה אחת לשורה (ואחת לגוון)", detail: "לספקים יש גלריה של 2–7 תמונות לכל מוצר; לשורה יש תמונה אחת ולכל גוון אחת." },
];

export const GAP_BY_ID: Record<string, Gap> = Object.fromEntries(GAPS.map((g) => [g.id, g]));

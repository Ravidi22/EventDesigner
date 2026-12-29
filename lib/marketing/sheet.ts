/** The sheet drawn on the suppliers' page (EVE-60): the importer's own column names and five invented rows,
 *  as they would stand in a CSV file. PURE. check:onboarding hands it to the catalog's importer
 *  (lib/catalog/csv.ts), so the page never shows a file the app would refuse. No stock column: a supplier's
 *  catalog keeps no count (EVE-192). */
export const SHEET_HEAD = ["שם", "קטגוריה", "קוטר (ס״מ)", "רוחב (ס״מ)", "עומק (ס״מ)", "גובה (ס״מ)", "מחיר", "תמחור לפי", "מפרט"] as const;

export const SHEET_ROWS: readonly (readonly string[])[] = [
  ["כיסא קרוסבק", "כיסאות", "", "45", "50", "90", "18", "ליחידה", "עץ, מושב מרופד"],
  ["ספה דו־מושבית", "ספות", "", "160", "80", "75", "220", "ליחידה", "בד בגוון שמנת"],
  ["נברשת 12 קנים", "שנדליירים", "110", "", "", "95", "450", "ליחידה", "פליז"],
  ["פמוט חמישה קנים", "פמוטים", "", "40", "40", "70", "45", "ליחידה", "גובה מתכוונן"],
  ["שולחן עגול 160", "שולחנות", "160", "", "", "75", "90", "ליחידה", "רגליים מתקפלות"],
];

export const sheetCsv = (): string => [SHEET_HEAD, ...SHEET_ROWS].map((r) => r.map((c) => (/[",]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")).join("\n");

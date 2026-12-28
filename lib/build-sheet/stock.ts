// DEFAULT STOCK — what a part of this material is cut from when nobody typed otherwise.
//
// A material in the catalog is a LOOK (lib/catalog/material.ts: "מתכת", "עץ"). The workshop needs a
// trade and a stock. These are the common ones a Israeli event workshop buys — plywood 18, a 40×40×2
// tube, tempered glass 10 — and every line that takes one is marked a DEFAULT on the sheet. They are
// starting points the designer overrides per part; none of them is a claim about what the item "is".
//
// PURE. Run: npm run check:build-sheet
import type { Material } from "@/lib/catalog/material";

export type Trade = "carpentry" | "metalwork" | "upholstery" | "glass" | "stone" | "other";

export const TRADE_LABEL: Record<Trade, string> = {
  carpentry: "נגרייה",
  metalwork: "מסגרייה",
  upholstery: "ריפוד",
  glass: "זגגות",
  stone: "אבן ובטון",
  other: "מפעל / כללי",
};

export interface StockDefault {
  trade: Trade;
  /** The stock in the workshop's words. */
  stock: string;
  /** A sheet part's thickness, mm — absent where the stock is not a sheet. */
  thicknessMm?: number;
  /** What to do about it, one line — printed in the part's notes. */
  how?: string;
}

export const STOCK_DEFAULTS: Record<Material, StockDefault> = {
  wood: { trade: "carpentry", stock: "לוח עץ / MDF 18 מ״מ", thicknessMm: 18, how: "חיתוך CNC או מסור פאנל, קנטים בגוון" },
  metal: { trade: "metalwork", stock: "פח פלדה 2 מ״מ / צינור 40×40×2", thicknessMm: 2, how: "ריתוך, השחזה וצבע אלקטרוסטטי" },
  "glass-clear": { trade: "glass", stock: "זכוכית שקופה מחוסמת 10 מ״מ", thicknessMm: 10, how: "קצוות מלוטשים, חיתוך לפני חישול" },
  "glass-frosted": { trade: "glass", stock: "זכוכית חלבית מחוסמת 10 מ״מ", thicknessMm: 10, how: "קצוות מלוטשים, חיתוך לפני חישול" },
  "glass-tinted": { trade: "glass", stock: "זכוכית צבעונית מחוסמת 10 מ״מ", thicknessMm: 10, how: "קצוות מלוטשים, חיתוך לפני חישול" },
  "glass-smoked": { trade: "glass", stock: "זכוכית מעושנת מחוסמת 10 מ״מ", thicknessMm: 10, how: "קצוות מלוטשים, חיתוך לפני חישול" },
  crystal: { trade: "glass", stock: "קריסטל / זכוכית עופרת, ליטוש", how: "פריט מוגמר מספק, לא נחתך בסדנה" },
  acrylic: { trade: "other", stock: "אקריליק שקוף 10 מ״מ", thicknessMm: 10, how: "חיתוך לייזר/CNC, ליטוש קצוות" },
  mirror: { trade: "glass", stock: "מראה 6 מ״מ", thicknessMm: 6, how: "קצוות מלוטשים (פזה) או חסומים" },
  stone: { trade: "stone", stock: "לוח אבן 20 מ״מ", thicknessMm: 20, how: "חיתוך מים, ליטוש קצוות" },
  marble: { trade: "stone", stock: "שיש 20 מ״מ", thicknessMm: 20, how: "חיתוך מים, ליטוש קצוות" },
  concrete: { trade: "stone", stock: "בטון יצוק 30 מ״מ + רשת", thicknessMm: 30, how: "יציקה בתבנית, ימי ייבוש לפי מפרט" },
  ceramic: { trade: "other", stock: "קרמיקה / חרס, פריט מוגמר", how: "פריט מוגמר מספק, לא נחתך בסדנה" },
  velvet: { trade: "upholstery", stock: "ספוג 50 מ״מ + בד קטיפה", thicknessMm: 50, how: "תפירה וניפוח על שלד" },
  linen: { trade: "upholstery", stock: "בד פשתן על שלד", how: "תפירה, מתיחה על שלד" },
  leather: { trade: "upholstery", stock: "עור / דמוי עור על שלד", how: "תפירה, מתיחה על שלד" },
  rattan: { trade: "other", stock: "ראטן / קש, קלוע ידנית", how: "קליעה על שלד" },
  paper: { trade: "other", stock: "קרטון / נייר כבד", how: "חיתוך ושיוף" },
};

/** What a part with NO material is built from: the plain workshop's board. */
export const UNSPECIFIED_STOCK: StockDefault = { trade: "other", stock: "לא הוגדר חומר", how: "יש להגדיר חומר לפני ייצור" };

export const stockDefaultOf = (m: Material | undefined): StockDefault => (m ? STOCK_DEFAULTS[m] : UNSPECIFIED_STOCK);

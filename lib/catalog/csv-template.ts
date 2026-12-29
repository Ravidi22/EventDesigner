// The sheet a catalog can start from (EVE-44): the import's own columns and three lines to write over,
// each named "דוגמה: …" so one left in the file is seen for what it is. Written by the same cell rules as
// the export, with the category names as they are today, so a renamed category never makes a stale file.
// Held by check:csv, which reads it with the importer.
import { csvField } from "../csv-cell";
import { CSV_BOM, type CsvCategory } from "./csv";

export const TEMPLATE_FILE_NAME = "eve-catalog-template.csv";

const EXAMPLES = [
  { name: "כיסא עץ", category: "chairs", stock: "200", width: "45", depth: "50", height: "90", price: "20", unit: "ליחידה", tags: "כפרי", spec: "עץ מלא, מושב מרופד" },
  { name: "שולחן עגול", category: "tables", stock: "30", diameter: "160", height: "75", price: "90", unit: "ליחידה", tags: "קלאסי" },
  { name: "שטיח כניסה", category: "rugs", stock: "6", width: "120", depth: "300", price: "40", unit: "למטר" },
];

/** A supplier's catalog keeps no stock count (EVE-192), so its sheet asks for none. */
export function csvTemplate(categories: readonly CsvCategory[], { isSupplier }: { isSupplier: boolean }): string {
  const label = new Map(categories.map((c) => [c.id, c.label]));
  const columns: [head: string, cell: (e: (typeof EXAMPLES)[number]) => string | undefined][] = [
    ["שם", (e) => `דוגמה: ${e.name}`],
    ["קטגוריה", (e) => label.get(e.category)],
    ...(isSupplier ? [] : [["כמות במלאי", (e) => e.stock] as [string, (e: (typeof EXAMPLES)[number]) => string]]),
    ["קוטר (ס״מ)", (e) => e.diameter],
    ["רוחב (ס״מ)", (e) => e.width],
    ["עומק (ס״מ)", (e) => e.depth],
    ["גובה (ס״מ)", (e) => e.height],
    ["מחיר", (e) => e.price],
    ["תמחור לפי", (e) => e.unit],
    ["תגיות", (e) => e.tags],
    ["מפרט", (e) => e.spec],
  ];
  const lines = [columns.map(([head]) => head), ...EXAMPLES.map((e) => columns.map(([, cell]) => cell(e) ?? ""))];
  return CSV_BOM + lines.map((l) => l.map(csvField).join(",")).join("\r\n") + "\r\n";
}

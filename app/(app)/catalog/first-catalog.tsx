import { FileDown, FileUp, PackagePlus, Plus } from "lucide-react";
import { Button } from "@/components/button";
import { EmptyState } from "@/components/empty-state";

/** The catalog with nothing in it. A supplier meets this on the first day (a studio's opens with the base
 *  items), often with a list already in a spreadsheet: so beside the first item by hand stand the import
 *  and the sheet to fill (EVE-44). What is imported is a draft; publishing is each item's own switch. */
export function FirstCatalog({
  supplier,
  importing,
  onAdd,
  onImport,
  onTemplate,
}: {
  supplier: boolean;
  importing: boolean;
  onAdd: () => void;
  onImport: () => void;
  onTemplate: () => void;
}) {
  return (
    <EmptyState
      icon={PackagePlus}
      guide="paint"
      title="הקטלוג עדיין ריק"
      body={
        supplier
          ? "אפשר להתחיל מפריט אחד, או לייבא רשימה שלמה מקובץ. כל פריט נכנס כטיוטה, וסטודיואים רואים אותו אחרי הפרסום בשוק הספקים."
          : "הקטלוג הוא מאגר הפריטים שאיתם מלבישים כל אירוע - מפות, כיסאות, שנדליירים ועוד. כל פריט שמוסיפים כאן זמין לגרירה על מפת האולם, ומזין אוטומטית את רשימת הציוד ואת הצעת המחיר."
      }
      action={
        <div className="flex flex-col items-center gap-3">
          <div className="flex flex-wrap justify-center gap-2 whitespace-nowrap max-sm:-mx-6">
            <Button onClick={onAdd}>
              <Plus className="h-4 w-4" strokeWidth={2.5} />
              הוספת מוצר ראשון
            </Button>
            <Button variant="outline" onClick={onImport} disabled={importing}>
              <FileUp className="h-4 w-4" strokeWidth={1.8} />
              {importing ? "מייבאים…" : "ייבוא מקובץ CSV"}
            </Button>
          </div>
          <Button variant="ghost" size="sm" onClick={onTemplate}>
            <FileDown className="h-4 w-4" strokeWidth={1.8} />
            הורדת תבנית CSV
          </Button>
          <p className="text-[13px] text-muted">ב־Excel שומרים את הקובץ בסוג CSV UTF-8.</p>
        </div>
      }
    />
  );
}

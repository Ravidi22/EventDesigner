"use client";
// A guest list from a file (2027-01-02): a press opens the device's own picker, and on a computer the file
// can be dropped here. It is read HERE, in the browser (lib/seating/workbook.ts, loaded when a file came):
// only the rows the person approves ever leave it.
import { useRef, useState } from "react";
import { FileSpreadsheet, Loader2 } from "lucide-react";
import type { GuestSheet } from "@/lib/seating/workbook";
import { saveFile } from "@/lib/ui/save-file";

const ACCEPT = ".xlsx,.csv,.txt,.tsv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,text/plain";

export function FileDrop({ onSheets, onProblem, className = "" }: { onSheets: (sheets: GuestSheet[]) => void; onProblem: (why: string | null) => void; className?: string }) {
  const picker = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [reading, setReading] = useState(false);
  const take = async (file: File | null | undefined) => {
    if (!file || reading) return;
    onProblem(null);
    setReading(true);
    try {
      const { MAX_FILE_BYTES, readGuestFile, TOO_BIG } = await import("@/lib/seating/workbook");
      const read = file.size > MAX_FILE_BYTES ? { error: TOO_BIG } : readGuestFile(new Uint8Array(await file.arrayBuffer()));
      if ("error" in read) onProblem(read.error);
      else onSheets(read.sheets);
    } catch {
      onProblem("הקובץ לא נפתח. כדאי לנסות שוב, או להדביק את הרשימה");
    } finally {
      setReading(false);
      if (picker.current) picker.current.value = "";
    }
  };
  return (
    <>
      <button
        type="button"
        aria-busy={reading}
        onClick={() => picker.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void take(e.dataTransfer.files[0]);
        }}
        className={`flex w-full flex-col items-center gap-1.5 rounded-md border border-dashed px-4 py-6 text-center transition-colors ${over ? "border-accent bg-accent-wash" : "border-control-line bg-inset hover:border-accent hover:bg-accent-wash"} ${className}`}
      >
        {reading ? <Loader2 className="h-6 w-6 animate-spin text-accent" strokeWidth={1.5} /> : <FileSpreadsheet className="h-6 w-6 text-accent" strokeWidth={1.5} />}
        <span className="text-sm font-bold text-ink">{reading ? "קוראים את הקובץ…" : "ייבוא מקובץ אקסל"}</span>
        <span className="text-[13px] text-ink-soft">
          <span className="max-md:hidden">גוררים לכאן קובץ, או לוחצים לבחירה. </span>xlsx או csv
        </span>
      </button>
      <input ref={picker} type="file" accept={ACCEPT} className="hidden" aria-label="קובץ של רשימת אורחים" onChange={(e) => void take(e.target.files?.[0])} />
    </>
  );
}

/** A list to fill in, for whoever has none yet. */
export function TemplateLink() {
  return (
    <button
      type="button"
      className="min-h-8 text-[13px] font-semibold text-accent hover:text-accent-hover"
      onClick={async () => {
        const { GUEST_TEMPLATE } = await import("@/lib/seating/workbook");
        await saveFile(new File([GUEST_TEMPLATE], "רשימת אורחים לדוגמה.csv", { type: "text/csv;charset=utf-8" })).catch(() => {});
      }}
    >
      הורדת קובץ לדוגמה
    </button>
  );
}

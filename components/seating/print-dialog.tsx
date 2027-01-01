"use client";
// Printing from the seating screen (EVE-213, spec §4.2): the client's, the studio's and the hall's. The
// pages hang off <body> and only paper shows them; the screen behind prints nothing.
//
// On an iPhone or an iPad they leave as a FILE (EVE-222: iOS prints margins, the address and the time of
// its own): the pages stand beside the screen instead of being put away, so they can be photographed.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Printer, Share2 } from "lucide-react";
import { buildQuotePdf, quoteFileName, shareFile } from "@/app/(app)/outputs/quote-pdf";
import { Button } from "@/components/button";
import { ModalStatus } from "@/components/modal-frame";
import { Segmented } from "@/components/segmented";
import { docTheme } from "@/lib/documents/theme";
import { eventPlan } from "@/lib/events/plan";
import { isAppleTouch } from "@/lib/install/device";
import { makeSheetFile, SheetFileStopped } from "@/lib/outputs/sheet-file";
import { PAGE } from "@/lib/seating/pages";
import { entranceList, seatingSheet } from "@/lib/seating/sheets";
import type { SortBy } from "@/lib/seating/sort";
import { unitsInOrder, type SeatingUnit } from "@/lib/seating/units";
import type { SeatingList, SeatingPlan } from "@/lib/seating/view";
import { SeatingDialog } from "./seating-dialog";
import { EntrancePages, PRINT_CSS, SeatingPages, type SheetFacts } from "./sheets/seating-sheets";

export type SheetKind = "seating" | "entrance";
const noSubscription = () => () => {};

export function PrintDialog({ list, plan, units, seated, title, date, day, onClose }: { list: SeatingList; plan: SeatingPlan | null; units: readonly SeatingUnit[]; seated: ReadonlyMap<string, number>; title: string; date: string; /** The date as stored, for the file's name. */ day?: string; onClose: () => void }) {
  const [kind, setKind] = useState<SheetKind>("seating");
  const [by, setBy] = useState<SortBy>("name");
  const facts: SheetFacts = useMemo(() => ({ theme: docTheme(null, { ink: true }), event: title, date }), [title, date]);
  const sheet = useMemo(() => seatingSheet(list.guests, list.groups, units), [list, units]);
  const names = useMemo(() => entranceList(list.guests, units, by), [list, units, by]);
  const map = useMemo(() => (plan ? { doc: plan.content, plan: eventPlan({ venueId: plan.venueId ?? undefined, zoneIds: plan.zoneIds }, plan.geometry), units: unitsInOrder(units, seated) } : undefined), [plan, units, seated]);
  const apple = useSyncExternalStore(noSubscription, isAppleTouch, () => false);
  const pagesRef = useRef<HTMLDivElement>(null);
  // What is on the pages, as one object: replaced when any of it is, so a file of the old ones is known.
  const shown = useMemo(() => ({ facts, map, ...(kind === "seating" ? { sheet } : { names }) }), [facts, map, kind, sheet, names]);
  const onPages = useRef<object>(shown);
  useLayoutEffect(() => {
    onPages.current = shown;
  }, [shown]);
  // The window closed: what was being made for it is not sent. A new object, so `makeSheetFile` stops.
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      onPages.current = {};
    };
  }, []);
  const kept = useRef<{ of: object; file: File } | null>(null);
  const [making, setMaking] = useState(false);
  const [note, setNote] = useState<{ of: object; text: string; failed?: boolean } | null>(null);
  const said = note?.of === shown ? note : null;
  const share = async () => {
    if (making) return;
    setMaking(true);
    setNote(null);
    const name = kind === "seating" ? "סידור הושבה" : "רשימת כניסה";
    const full = [name, title.trim()].filter(Boolean).join(" - ");
    try {
      // A tap Safari calls too old, or a share that was cancelled, keeps the file for the next one.
      const file =
        kept.current?.of === shown
          ? kept.current.file
          : await makeSheetFile({
              now: () => onPages.current,
              record: async () => void (await document.fonts?.ready),
              pages: () => [...(pagesRef.current?.querySelectorAll<HTMLElement>("article.sheet") ?? [])],
              build: (pages) => buildQuotePdf(pages, quoteFileName(title, day, name), { title: full, trueSize: true, flow: { heightMm: PAGE.heightMm, marginMm: PAGE.marginMm } }),
            });
      if (gone.current) return;
      kept.current = { of: shown, file };
      if ((await shareFile(file, full)) === "blocked") setNote({ of: shown, text: "ה-PDF מוכן. לחצו שוב לשיתוף." });
    } catch (e) {
      if (gone.current) return;
      const changed = e instanceof SheetFileStopped && e.why === "changed";
      // No name in the log: the error's kind alone.
      if (!changed) console.error("seating PDF failed", e instanceof Error ? e.name : "error");
      setNote({ of: onPages.current, text: changed ? "הדף השתנה בזמן ההכנה, ולכן ה-PDF לא נשלח. נסו שוב." : "הפקת ה-PDF נכשלה. נסו שוב.", failed: !changed });
    } finally {
      setMaking(false);
    }
  };
  const print = (
    <Button size="sm" variant={apple ? "ghost" : undefined} onClick={() => window.print()} icon={<Printer className="h-4 w-4" strokeWidth={1.75} />}>
      {apple ? "הדפסה" : "הדפסה / PDF"}
    </Button>
  );
  return (
    <SeatingDialog
      icon={Printer}
      title="הדפסת ההושבה"
      onClose={onClose}
      footer={
        apple ? (
          <>
            {said && <ModalStatus tone={said.failed ? "alert" : undefined}>{said.text}</ModalStatus>}
            {said?.failed && print}
            <Button size="sm" disabled={making} onClick={() => void share()} icon={<Share2 className="h-4 w-4" strokeWidth={1.75} />}>
              {making ? "מכין PDF…" : "שיתוף PDF"}
            </Button>
          </>
        ) : (
          print
        )
      }
    >
      <Segmented<SheetKind>
        label="מה להדפיס"
        value={kind}
        onChange={setKind}
        options={[
          ["seating", "סידור הושבה"],
          ["entrance", "רשימת כניסה"],
        ]}
      />
      {kind === "entrance" && (
        <Segmented<SortBy>
          label="לפי מה למיין"
          value={by}
          onChange={setBy}
          options={[
            ["name", "כמו שנכתב"],
            ["last", "לפי שם משפחה"],
          ]}
        />
      )}
      <p className="text-[13px] leading-relaxed text-ink-soft">{kind === "seating" ? "מפה של מספרי השולחנות, ואחריה מי יושב בכל שולחן. לאולם ולצוות שלו." : "כל האורחים לפי א-ב, עם מספר השולחן. לכניסה לאירוע."}</p>
      {createPortal(
        <div ref={pagesRef} data-seating-print aria-hidden={apple || undefined} className={apple ? "pointer-events-none fixed top-0 -left-[1000mm] w-max print:static" : "hidden print:block"}>
          <style>{`${PRINT_CSS} @media print { body > *:not([data-seating-print]) { display: none !important; } }`}</style>
          {kind === "seating" ? <SeatingPages facts={facts} sheet={sheet} map={map} /> : <EntrancePages facts={facts} list={names} />}
        </div>,
        document.body,
      )}
    </SeatingDialog>
  );
}

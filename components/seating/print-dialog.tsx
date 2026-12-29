"use client";
// Printing from the seating screen (EVE-213, spec §4.2): the client's, the studio's and the hall's. The
// pages hang off <body> and only paper shows them; the screen behind prints nothing.
import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Printer } from "lucide-react";
import { Button } from "@/components/button";
import { Segmented } from "@/components/segmented";
import { docTheme } from "@/lib/documents/theme";
import { eventPlan } from "@/lib/events/plan";
import { entranceList, seatingSheet } from "@/lib/seating/sheets";
import type { SortBy } from "@/lib/seating/sort";
import { unitsInOrder, type SeatingUnit } from "@/lib/seating/units";
import type { SeatingList, SeatingPlan } from "@/lib/seating/view";
import { SeatingDialog } from "./seating-dialog";
import { EntrancePages, PRINT_CSS, SeatingPages, type SheetFacts } from "./sheets/seating-sheets";

export type SheetKind = "seating" | "entrance";

export function PrintDialog({ list, plan, units, seated, title, date, onClose }: { list: SeatingList; plan: SeatingPlan | null; units: readonly SeatingUnit[]; seated: ReadonlyMap<string, number>; title: string; date: string; onClose: () => void }) {
  const [kind, setKind] = useState<SheetKind>("seating");
  const [by, setBy] = useState<SortBy>("name");
  const facts: SheetFacts = useMemo(() => ({ theme: docTheme(null, { ink: true }), event: title, date }), [title, date]);
  const sheet = useMemo(() => seatingSheet(list.guests, list.groups, units), [list, units]);
  const names = useMemo(() => entranceList(list.guests, units, by), [list, units, by]);
  const map = useMemo(() => (plan ? { doc: plan.content, plan: eventPlan({ venueId: plan.venueId ?? undefined, zoneIds: plan.zoneIds }, plan.geometry), units: unitsInOrder(units, seated) } : undefined), [plan, units, seated]);
  return (
    <SeatingDialog
      icon={Printer}
      title="הדפסת ההושבה"
      onClose={onClose}
      footer={
        <Button size="sm" onClick={() => window.print()} icon={<Printer className="h-4 w-4" strokeWidth={1.75} />}>
          הדפסה / PDF
        </Button>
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
        <div data-seating-print className="hidden print:block">
          <style>{`${PRINT_CSS} @media print { body > *:not([data-seating-print]) { display: none !important; } }`}</style>
          {kind === "seating" ? <SeatingPages facts={facts} sheet={sheet} map={map} /> : <EntrancePages facts={facts} list={names} />}
        </div>,
        document.body,
      )}
    </SeatingDialog>
  );
}

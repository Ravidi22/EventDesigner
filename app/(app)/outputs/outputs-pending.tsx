"use client";

import { useSearchParams } from "next/navigation";
import { ClipboardList, Map as MapIcon, Printer, ReceiptText, Share2, Truck, type LucideIcon } from "lucide-react";
import { PendingSurface } from "@/components/event-surface";
import { CanvasPendingCard } from "@/components/canvas-pending";
import { EndPanel, PanelGroupsHeader } from "@/components/end-panel";
import { PanelFoot, PanelSkeleton } from "@/components/doc-shell";
import { SheetLoading } from "@/components/sheet-loading";
import { DocRail, type RailDoc } from "./doc-rail";
import { SheetStage } from "./sheet-stage";
import { isView, TITLES, type View } from "./views";

// /outputs before its page has arrived (spec 2026-11-29 §6), and the parts the loaded screen shares
// with it: the documents on the start rail (their names are not data — their status lines are), the
// pending page at its trim size on the light table, and the end panel's heading over bars with its
// foot's action not yet pressable. Every view opens on A4 portrait (outputs-screen.tsx: the paper's
// default, and "auto" orientation is portrait for every view but the map's own sheets).

/** The documents, in the rail's order. */
export const VIEWS: { id: View; icon: LucideIcon }[] = [
  { id: "quote", icon: ReceiptText },
  { id: "map", icon: MapIcon },
  { id: "packing", icon: ClipboardList },
  { id: "loadin", icon: Truck },
];

/** Each document's heading in the end panel. */
export const HEADS: Record<View, { title: string; sub: string }> = {
  quote: { title: "הצעת מחיר", sub: "ללקוח · נבנית מהעיצוב" },
  map: { title: "מפת הצבה", sub: "חוברת הפקה לצוות" },
  packing: { title: "רשימת ציוד", sub: "לצוות · כמויות בלבד, בלי מחירים" },
  loadin: { title: "דף הקמה", sub: "לצוות · מסכם את כל השאר" },
};

export type Paper = "A4" | "A3";

/** Trim sizes in millimetres. The preview is drawn at these exact dimensions — mm is a real CSS
 *  unit on screen — so what a designer reads here breaks its lines where the PDF will break them.
 *  A preview at "roughly a page's width" is the one thing worse than no preview. */
export const TRIM: Record<Paper, [number, number]> = { A4: [210, 297], A3: [297, 420] };
/** Matches `@page { margin: 16mm }` in globals.css, so the white border around the sheet on screen
 *  is the same white border the printer leaves. Keep the two in step. */
export const MARGIN_MM = 16;

/** The foot before there are parts to act on: what it is waiting for, and the document's action not
 *  yet pressable. */
export function idleFoot(view: View, info: string) {
  return <PanelFoot info={info} action={{ label: view === "quote" ? "שיתוף PDF" : "הדפסה / PDF", icon: view === "quote" ? Share2 : Printer, disabled: true }} />;
}

const noop = () => {};

/** The rail's documents, their status lines still being worked out. */
export function pendingDocs(meeting: boolean): RailDoc<View>[] {
  return VIEWS.filter(({ id }) => !meeting || id !== "loadin").map(({ id, icon }) => ({
    id,
    icon,
    title: TITLES[id],
    audience: id === "quote" ? "client" : "crew",
    meta: "",
    pending: true,
  }));
}

export function OutputsPending() {
  // The document the link asked for (the runway's buttons write `?view=`), as the page will read it.
  const asked = useSearchParams().get("view") ?? undefined;
  const view: View = isView(asked) ? asked : "quote";
  const head = HEADS[view];
  return (
    <PendingSurface active="outputs">
      <CanvasPendingCard
        label="טוען את הפלטים…"
        rail={<DocRail docs={pendingDocs(false)} active={view} onSelect={noop} />}
        endPanel={
          <EndPanel screen="outputs" collapsible puck="top" foot={idleFoot(view, "טוען…")}>
            <PanelGroupsHeader title={head.title} sub={head.sub} />
            <PanelSkeleton />
          </EndPanel>
        }
      >
        <div className="absolute inset-0 flex">
          <SheetStage pageSelector="article.sheet" client={false} onClient={noop} resetKey={view}>
            <SheetLoading widthMm={TRIM.A4[0]} heightMm={TRIM.A4[1]} marginMm={MARGIN_MM} />
          </SheetStage>
        </div>
      </CanvasPendingCard>
    </PendingSurface>
  );
}

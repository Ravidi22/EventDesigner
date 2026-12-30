"use client";

import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { ChevronsDown, ChevronsUp, type LucideIcon } from "lucide-react";
import { LET_GO, SheetHead } from "@/components/bottom-sheet";
import { escapeLeavesField, keyIsDialogs } from "@/lib/keyboard";
import { useBackCloses } from "@/lib/ui/back-closes";
import { closeSheet, closeSheetForWidth, openSheet, setSheetTall, sheetDomId, useSheets, type SheetId } from "@/lib/ui/panel-sheets";
import { usePhone } from "@/lib/ui/use-phone";

// THE DRAWING SCREENS ON A PHONE (EVE-217): /studio, /halls, /outputs and /scene give the card to the
// drawing. What stands beside it on a desktop (the start rail, the end panel) comes up from the foot as
// a sheet, one at a time, from a row of buttons under the drawing.
//
// THE SAME <aside>, never a second copy: from 768px up it is the column it always was, and below it
// app/phone-canvas.css lays it over the foot of the card. So nothing is remounted, a list keeps its
// scroll, and the first paint is right with no script (closed is what the server sends).
//
// NOT A DIALOG. BottomSheet (components/bottom-sheet.tsx) is modal; here the plan above a half-open sheet
// is still panned, pinched and tapped, and the panel follows what is tapped. So the page is not inert and
// focus is not trapped: it moves into the sheet when it opens and back to its button when it closes.

/** A side panel that is a sheet on a phone. Without an `id` it is an ordinary <aside> at every width
 *  (the catalog's rail inside the composition editor). */
export function SheetPanel({ id, title, children, ...aside }: Omit<ComponentProps<"aside">, "id" | "title"> & { id?: SheetId; title: string }) {
  if (!id) return <aside {...aside}>{children}</aside>;
  return (
    <SheetAside id={id} title={title} {...aside}>
      {children}
    </SheetAside>
  );
}

function SheetAside({ id, title, children, ...aside }: Omit<ComponentProps<"aside">, "id" | "title"> & { id: SheetId; title: string }) {
  const phone = usePhone();
  const { open, tall } = useSheets();
  const ref = useRef<HTMLElement>(null);
  const start = useRef<number | null>(null);
  const shown = open === id;

  // The height under the finger is written straight to the element; letting go settles on a state.
  const pull = (by: number, end: boolean) => {
    const el = ref.current;
    if (!el) return;
    const from = (start.current ??= el.offsetHeight);
    if (!end) {
      el.dataset.pulling = "";
      el.style.height = `${Math.max(64, from - by)}px`;
      return;
    }
    start.current = null;
    delete el.dataset.pulling;
    el.style.height = "";
    if (by < -LET_GO / 2) setSheetTall(true);
    else if (by > LET_GO) {
      if (tall && by < from * 0.6) setSheetTall(false);
      else closeSheet();
    }
  };

  const Size = tall ? ChevronsDown : ChevronsUp;
  return (
    <aside aria-label={title} {...aside} ref={ref} id={sheetDomId(id)} tabIndex={phone ? -1 : undefined} data-sheet={shown ? (tall ? "tall" : "half") : "closed"}>
      {phone !== false && (
        <div className="shrink-0 md:hidden">
          <SheetHead title={title} onPull={pull} onClose={closeSheet}>
            <button
              type="button"
              onClick={() => setSheetTall(!tall)}
              aria-label={tall ? "הקטנת הלוח" : "הגדלת הלוח"}
              className="me-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-soft active:bg-tray focus-visible:outline-2 focus-visible:outline-accent"
            >
              <Size className="h-5 w-5" strokeWidth={1.75} aria-hidden />
            </button>
          </SheetHead>
        </div>
      )}
      {children}
    </aside>
  );
}

export interface SheetTab {
  id: SheetId;
  label: string;
  icon: LucideIcon;
}

/** The row under the drawing that opens the sheets, and the room a half-open one takes: the drawing
 *  above gets shorter, so its own bars stay in view. The last child of the card. */
export function SheetDock({ tabs, tool, trailing }: { tabs: SheetTab[]; tool?: string | number | null; trailing?: ReactNode }) {
  const phone = usePhone();
  const { open, tall } = useSheets();
  const was = useRef<SheetId | null>(null);
  useBackCloses(open !== null, closeSheet);

  // Something was taken up to draw or place with: the sheet it came from gives the plan back.
  useEffect(() => {
    if (tool) closeSheet();
  }, [tool]);
  // The client view has no panels: a sheet of the designer's settings must not stay in front of a client.
  const none = tabs.length === 0;
  useEffect(() => {
    if (none) closeSheet();
    else if (phone === false) closeSheetForWidth();
  }, [phone, none]);
  useEffect(() => closeSheet, []);

  useEffect(() => {
    const before = was.current;
    was.current = open;
    if (open === before) return;
    if (open) document.getElementById(sheetDomId(open))?.focus({ preventScroll: true });
    else if (before) {
      const at = document.activeElement;
      if (!at || at === document.body || document.getElementById(sheetDomId(before))?.contains(at)) {
        document.querySelector<HTMLElement>(`[aria-controls="${sheetDomId(before)}"]`)?.focus({ preventScroll: true });
      }
    }
  }, [open]);

  // Escape, with the focus in the sheet or nowhere. On the document in the bubble phase: after what takes
  // its Escape in the capture phase (an open popover, the studio's armed tool), and before the screens'
  // own keys on the window (letting go of the selection; on /halls the armed tool too, so there the sheet
  // goes first). A list that listens as late as this one is asked about by its trigger, below.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || keyIsDialogs(e)) return;
      const sheet = document.getElementById(sheetDomId(open));
      const at = document.activeElement;
      if (at !== document.body && !sheet?.contains(at)) return;
      if (sheet?.querySelector('[aria-haspopup][aria-expanded="true"]') || escapeLeavesField(e)) return;
      e.preventDefault();
      e.stopPropagation();
      closeSheet();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (phone === false) return null;
  return (
    <>
      <div aria-hidden className="sheet-room no-print md:hidden" data-open={open !== null && !tall ? "" : undefined} />
      <div role="group" aria-label="לוחות" className="sheet-dock no-print border-t border-border bg-surface md:hidden">
        {tabs.map(({ id: tab, label, icon: Icon }) => {
          const on = open === tab;
          return (
            <button
              key={tab}
              type="button"
              aria-expanded={on}
              aria-controls={sheetDomId(tab)}
              onClick={() => (on ? closeSheet() : openSheet(tab))}
              className={
                "flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-md px-3 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent " +
                (on ? "bg-accent-wash text-accent-deep" : "text-ink active:bg-tray")
              }
            >
              <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} aria-hidden />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
        {trailing}
      </div>
    </>
  );
}

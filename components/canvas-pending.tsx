"use client";

import type { ReactNode } from "react";
import { EndPanel, PanelGroupsHeader } from "./end-panel";
import { PanelSkeleton } from "./doc-shell";
import { SheetDock, type SheetTab } from "./panel-sheet";

// A canvas screen before its work has landed (spec 2026-11-29 §6, "Canvas screens"): the card's
// columns at their real widths — the start rail the screen draws, a quiet plane where the work goes,
// and the end panel as the screen's own EndPanel (296px, or the 48px column when this device put it
// away — EndPanel reads that itself) holding PanelSkeleton. The frame around it is the caller's: the
// event surface's card (PendingSurface) or the halls screen's own flush `CANVAS_PAGE` card. Inert: nothing in a
// pending view may be pressed, and nothing in it reads.

export function CanvasPendingCard({ rail, endPanel, children, label, sheets }: { rail?: ReactNode; endPanel: ReactNode; children?: ReactNode; label: string; /** The screen's sheet buttons on a phone. */ sheets: SheetTab[] }) {
  return (
    <div className="phone-canvas flex h-full min-h-0 w-full" inert aria-busy="true">
      {rail}
      <div className="relative min-w-0 flex-1">{children}</div>
      {endPanel}
      <SheetDock tabs={sheets} />
      <span className="sr-only">{label}</span>
    </div>
  );
}

/** The end panel before the work has landed: the screen's own heading when it is fixed, then the
 *  groups as bars; a foot (pinned, as the loaded one) and the put-away column's tools when the screen
 *  has them. */
export function PendingEndPanel({
  screen,
  title,
  sub,
  foot,
  collapsedTools,
}: {
  screen: "studio" | "halls" | "outputs" | "scene";
  title?: string;
  sub?: string;
  foot?: ReactNode;
  collapsedTools?: ReactNode;
}) {
  return (
    <EndPanel screen={screen} collapsible foot={foot} collapsedTools={collapsedTools}>
      {title && <PanelGroupsHeader title={title} sub={sub} />}
      <PanelSkeleton />
    </EndPanel>
  );
}

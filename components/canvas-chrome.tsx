"use client";

import type { ReactNode } from "react";
import { Check, Loader2, Eye, TriangleAlert } from "lucide-react";
import { useViewOnly } from "@/components/view-only";

// What floats over a canvas besides the selection's bar (2026-11-09, the user's "Studio + Halls"
// board, top-bar option 1b — "everything floats"): no header bar above the plan. The canvas's own
// tool strip (PlanCanvas) holds history, zoom and the ruler at the top-END corner — and no document
// ⋯ (the user, after Plan 1: the document's questions are end-panel groups shown while nothing is
// selected); the VIEW cluster (which zone, the 3D) stands at the top-START corner; the save state is
// a pill in the bottom-start corner; and what the armed tool is waiting for reads in one row of
// pills under the corners' line, centred.

/** The top-start card: a zone or venue chooser, the 3D toggle. On a phone its chip is an icon beside the strip
 *  (app/phone-canvas.css), so `narrowed`, one zone being worked in, is told by the icon's colour there. */
export function ViewCluster({ narrowed = false, children }: { narrowed?: boolean; children: ReactNode }) {
  return (
    <div data-narrowed={narrowed ? "" : undefined} className="view-cluster absolute start-4 top-4 z-20 flex items-center gap-0.5 rounded-md border border-border bg-surface p-1 shadow-floating">{children}</div>
  );
}

export type SaveState = "saving" | "saved" | "error" | "readonly";

/** Whether the plan is written down — there is no save button on these screens and never was: a
 *  write that fails has to say so itself. In an Eve operator's read-only view (EVE-41) nothing is
 *  written, so it reads "צפייה בלבד", as for a venue viewer. */
export function SavePill({ state: given, onRetry }: { state: SaveState; onRetry?: () => void }) {
  const state: SaveState = useViewOnly().active ? "readonly" : given;
  return (
    <div className="save-pill absolute bottom-4 start-4 z-20 flex h-7 items-center rounded-pill border border-border bg-surface px-2.5 text-xs text-muted shadow-floating" aria-live="polite">
      {state === "readonly" ? (
        <span className="inline-flex items-center gap-1.5">
          <Eye className="h-3.5 w-3.5" strokeWidth={2} />
          צפייה בלבד
        </span>
      ) : state === "saving" ? (
        <span className="inline-flex items-center gap-1.5">
          <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />
          שומר…
        </span>
      ) : state === "error" ? (
        <button type="button" onClick={onRetry} className="inline-flex items-center gap-1.5 font-semibold text-alert-ink hover:underline">
          <TriangleAlert className="h-3.5 w-3.5" strokeWidth={2} />
          לא נשמר · נסו שוב
        </button>
      ) : (
        <span className="inline-flex items-center gap-1.5">
          <Check className="h-3.5 w-3.5 text-accent" strokeWidth={2.5} />
          נשמר
        </span>
      )}
    </div>
  );
}

/** The row the hints stand in: under the corners' line (68px down — the board's), centred. Each
 *  child is one `HintPill`; the row takes no pointer, a pill with a button in it takes its own. */
export function HintRow({ children }: { children: ReactNode }) {
  return <div className="hint-row pointer-events-none absolute inset-x-4 top-[68px] z-10 flex flex-col items-center gap-1.5">{children}</div>;
}

/** One hint: what the armed tool waits for, or a standing notice (a viewer's, a refused delete's).
 *  `interactive`: the pill has a button in it, so the whole pill takes the pointer — a click on its
 *  words must not fall through to the plan under it (with a tool armed, that click would place). */
export function HintPill({ tone = "ink", interactive = false, children }: { tone?: "ink" | "warn" | "quiet"; interactive?: boolean; children: ReactNode }) {
  const look =
    tone === "warn"
      ? "border border-warn/40 bg-warn-tint text-warn-ink"
      : tone === "quiet"
        ? "border border-border bg-surface text-ink-soft"
        : "bg-ink/85 text-canvas";
  return (
    <div className={"hint-pill max-w-[70%] rounded-pill px-4 py-2 text-center text-[13px] leading-snug shadow-floating " + look + (interactive ? " pointer-events-auto" : "")}>{children}</div>
  );
}

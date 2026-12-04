"use client";
// THE ITEM EDITOR'S SHELL (Plan 2, direction B — the user's Claude Design board B1/B9): a header
// naming the item and switching the shade looked at, then three columns — the PARTS at the start
// (right), the VIEW in the middle, the selected part's PANEL at the end (left) — and a footer with
// the status first and the save at the far end. Layout only: what fills each slot is appearance-modal.tsx's.
import type { ReactNode } from "react";
import { Plus, type LucideIcon } from "lucide-react";
import { Button } from "@/components/button";
import { CloseButton } from "@/components/close-button";
import { Popover } from "@/components/popover";

export function EditorShell({
  icon: Icon,
  title,
  subtitle,
  switcher,
  onClose,
  tree,
  addPart,
  view,
  panel,
  onSave,
  saveDisabled,
  onCancel,
  status,
}: {
  /** The category's icon. */
  icon: LucideIcon;
  /** The product's name, or "פריט חדש". */
  title: string;
  /** The category · the size · the shade count. */
  subtitle: string;
  /** The shade switcher — drawn only with two shades or more (it returns null otherwise). */
  switcher: ReactNode;
  onClose: () => void;
  /** The parts column's list, under its "חלקים" heading. */
  tree: ReactNode;
  /** The "+ חלק" popover's body (it gets `close`, for a tile that places and is done); absent = none. */
  addPart?: (close: () => void) => ReactNode;
  view: ReactNode;
  /** The selected part's (or the item's) groups. */
  panel: ReactNode;
  onSave: () => void;
  saveDisabled: boolean;
  onCancel: () => void;
  /** The footer's far end: what is missing, else the size. */
  status: ReactNode;
}) {
  return (
    <div className="flex h-full w-full flex-col">
      <header className="flex shrink-0 items-center gap-4 border-b border-border px-5 py-3.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-accent-tint text-accent">
          <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
        </span>
        <div className="min-w-0">
          <h2 className="truncate text-base font-bold text-ink">{title}</h2>
          <div className="nums truncate text-[13px] text-muted">{subtitle}</div>
        </div>
        <div className="flex-1" />
        {switcher}
        <CloseButton label="סגירת העורך" onClick={onClose} />
      </header>

      <div className="flex min-h-0 flex-1">
        {/* The parts, at the START. */}
        <aside className="flex w-[232px] shrink-0 flex-col border-e border-border bg-surface px-2.5 py-3 min-[1440px]:w-[264px] min-[1440px]:px-3 min-[1440px]:py-3.5">
          <div className="px-1 pb-1.5 text-xs font-bold text-muted">חלקים</div>
          <div className="scroll-slim min-h-0 flex-1 overflow-y-auto">{tree}</div>
          {addPart && (
            <div className="shrink-0 pt-2">
              <Popover
                label="הוספת חלק"
                icon={Plus}
                trigger="pill"
                triggerText="חלק"
                pillClassName="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full border-[1.5px] border-accent/40 px-3.5 text-[13px] font-bold text-accent transition-colors hover:bg-accent-tint"
                panelClassName="w-[268px]"
              >
                {(close) => addPart(close)}
              </Popover>
            </div>
          )}
        </aside>

        {/* The view, in the middle. */}
        <div className="relative min-w-[520px] flex-1 bg-canvas">{view}</div>

        {/* The part's panel, at the END — its own scroll. `data-end-panel` so a picker in it opens
            beside it, into the view (components/popover.tsx side="beside"). */}
        <aside data-end-panel className="flex w-[296px] shrink-0 flex-col border-s border-border bg-surface min-[1440px]:w-[320px]">
          <div className="scroll-slim min-h-0 flex-1 overflow-y-auto">{panel}</div>
        </aside>
      </div>

      <footer className="flex shrink-0 items-center gap-3 border-t border-border px-5 py-3">
        {/* The status at the start, the two buttons at the END with the save at the far edge
            (2026-12-04, the user: "the שמירה / ביטול buttons should be at the other side, flipped"). */}
        <div className="min-w-0 flex-1">{status}</div>
        <Button type="button" variant="outline" onClick={onCancel}>
          ביטול
        </Button>
        <Button type="button" disabled={saveDisabled} onClick={onSave}>
          שמירה
        </Button>
      </footer>
    </div>
  );
}

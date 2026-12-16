import type { ReactNode } from "react";

// A list page's ONE bar (2026-12-03, the user's claude.ai/design boards "Suppliers" 2a/2b and
// "Marketplace" 3a/3b — `data-control-bar` on every board): a white card on the plane holding the
// page's tabs, its search and its range at the start, its "…" and its one filled action at the end;
// under a hairline, the filter chips and what the filter adds up to. It replaced a stack of a pill
// rail, a filter card and loose buttons — one place to look for every control of the list.
export function ControlBar({
  start,
  end,
  chips,
  info,
  className = "",
}: {
  /** The tabs, the search, a range — what chooses WHAT is listed. */
  start: ReactNode;
  /** The "…" and the page's one primary action, at the far end. */
  end?: ReactNode;
  /** The second row's filter chips. No chips and no info = one row. */
  chips?: ReactNode;
  /** The second row's far end — a total, a sort. */
  info?: ReactNode;
  className?: string;
}) {
  return (
    <div data-control-bar className={`mb-4 rounded-lg border border-border bg-surface px-4 py-3 ${className}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-[1_1_352px] flex-wrap items-center gap-2">{start}</div>
        {end && <div className="ms-auto flex h-10 shrink-0 items-center gap-1.5">{end}</div>}
      </div>
      {(chips || info) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border-soft pt-3">
          <div className="flex min-w-0 flex-[1_1_256px] flex-wrap items-center gap-1.5">{chips}</div>
          {info && <div className="ms-auto flex min-h-10 flex-wrap items-center justify-end gap-4">{info}</div>}
        </div>
      )}
    </div>
  );
}

/** A filter chip of the bar's second row: filled accent when chosen, its count beside the word. */
export function FilterChip({
  active,
  count,
  onClick,
  children,
}: {
  active: boolean;
  count?: number;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-pill border px-4 py-1.5 text-sm font-medium transition-colors " +
        (active ? "border-accent-line bg-accent-wash text-accent-deep" : "border-border bg-surface text-ink-soft hover:border-control-line-hover hover:text-ink")
      }
    >
      {children}
      {count !== undefined && <span className={"nums text-xs font-semibold " + (active ? "text-accent-deep" : "text-muted")}>{count}</span>}
    </button>
  );
}

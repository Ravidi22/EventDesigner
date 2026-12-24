"use client";
// ONE TILE of a form card's gallery (Plan 3 Task 9): the turned part's outlines (./part-form-card.tsx),
// an arm's lines and its sections (./rod-form-card.tsx) — a radio in its group, the drawing over its
// name. The tile colours its drawing: every path in it is accent when picked, muted when not, filled
// with the accent's tint — a LINE keeps itself unfilled (`style={{ fill: "none" }}` on its path, which
// no class overrides) — and dashed while not picked when `dashed` ("לפי הציור", "משלכם"); the stroke's
// width and joins stay the drawing's own attributes. A tile that is
// already the one picked does nothing on a click: re-picking it is no undo step. A group that moves
// between its tiles with the arrow keys (the stone picker) gives each its `tabIndex`; a tile that would
// do nothing here is `disabled`, its reason in its `aria-label` only (no `title`). A tile that is no choice of a value (a saved
// shape, which is applied and never stays picked) is a plain button: `radio={false}`.
import type { ReactNode } from "react";
import { Tooltip } from "@/components/tooltip";

export function ShapeTile({
  label,
  on,
  dashed,
  onPick,
  tabIndex,
  disabled,
  title,
  radio = true,
  children,
}: {
  label: string;
  on: boolean;
  dashed?: boolean;
  onPick(): void;
  tabIndex?: number;
  disabled?: boolean;
  /** The tooltip, when it says more than the label. */
  title?: string;
  /** A radio in its group (the default), or a plain button. */
  radio?: boolean;
  children: ReactNode /* the 28×36 drawing */;
}) {
  return (
    <Tooltip label={title ?? label} describe={false}>
    <button
      type="button"
      role={radio ? "radio" : undefined}
      aria-checked={radio ? on : undefined}
      aria-label={title ? `${label} — ${title}` : label}
      tabIndex={tabIndex}
      disabled={disabled}
      onClick={() => {
        if (!on) onPick();
      }}
      className={
        "flex min-w-0 flex-col items-center gap-0.5 rounded-sm border px-0.5 pb-1 pt-1.5 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50 " +
        (on
          ? "border-accent-line bg-accent-wash font-bold text-accent-deep [&_path]:fill-accent/25 [&_path]:stroke-accent"
          : "border-border-soft bg-surface font-semibold text-ink-soft hover:border-accent-line [&_path]:fill-accent-tint [&_path]:stroke-muted") +
        (dashed && !on ? " [&_path]:[stroke-dasharray:3_2]" : "")
      }
    >
      {children}
      <span className="w-full truncate text-center leading-tight">{label}</span>
    </button>
    </Tooltip>
  );
}

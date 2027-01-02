"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { fieldLabelClassName } from "./control";

// One row of mutually exclusive choices, filling its container. Every option gets the SAME width:
// with intrinsic widths the row spread itself unevenly at whatever length the Hebrew words happened
// to be ("אליפסה" three times "שם"), which reads as a broken control rather than as one question
// with four answers. flex-1 + no wrapping is the whole fix. (The 3D tab's light row — יום / ערב /
// לילה with a sun, a sunset and a moon — was a hand-rolled pill of intrinsic widths, and read
// exactly that way; it is one of these now, with the icons.)
//
// Lives here rather than in the catalog drawer because the appearance modal asks one of these too,
// and the drawer already imports the modal — the other direction would be a cycle.
export function Segmented<T extends string>({
  label,
  hideLabel = false,
  value,
  options,
  onChange,
  muted = false,
  floating = false,
}: {
  label: string;
  /** The label is not drawn — a heading above the control already says it. It still names the
   *  group for a screen reader. */
  hideLabel?: boolean;
  value: T;
  /** Value, label, and an optional icon drawn before the label. A label is usually words; it may
   *  carry a count that is still loading (/halls' "מהקטלוג", a skeleton bar in the number's place). */
  options: readonly (readonly [T, ReactNode] | readonly [T, ReactNode, LucideIcon])[];
  onChange: (value: T) => void;
  /** The value shown is not chosen but AS BUILT (the item editor's shell card, until a field is set): it
   *  is drawn in soft ink on a dashed hairline instead of the accent wash, and a click on it sets it. It
   *  is not pressed — nothing is chosen — so a screen reader hears "כפי שנבנה" after its label instead. */
  muted?: boolean;
  /** The row floats over a drawing or the 3D: its frame is the one ground under it (`segmentFloatClass`). */
  floating?: boolean;
}) {
  return (
    <div>
      {/* The one field label the app has (control.ts). This used to default to its own lighter
          `text-muted` version and take a prop to override it back — which one caller did, so the
          same control was labelled two ways on two screens. */}
      {!hideLabel && <span className={fieldLabelClassName}>{label}</span>}
      <div role="group" aria-label={label} className={floating ? segmentFloatClass : segmentFrameClass(false)}>
        {options.map(([v, optionLabel, Icon]) => (
          <button
            key={v}
            type="button"
            aria-pressed={value === v && !muted}
            onClick={() => onChange(v)}
            className={muted && value === v ? MUTED_ON : segmentClass(value === v, false)}
          >
            {Icon && <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden />}
            {optionLabel}
            {muted && value === v && <span className="sr-only"> (כפי שנבנה)</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

/** A `muted` row's shown value: soft ink on a dashed hairline — as built, not chosen. */
const MUTED_ON = "inline-flex min-h-8 flex-1 items-center justify-center gap-1.5 rounded-sm border border-dashed border-border px-2 py-1 text-xs font-bold leading-snug text-ink-soft transition-colors hover:border-accent-line hover:text-accent";

/** The segmented look of the "Studio + Halls" board (2026-11-09, the user: "all the toggles in the side
 *  panel look off" — the chosen option was a filled violet chip): a hairline frame, the chosen option
 *  in the accent WASH with deep ink at 700, the others soft ink at 500. `compact` is the quick bar's
 *  (options as wide as their words, 24px); otherwise every option takes the same width (a panel's).
 *  One look for `Segmented` and plan-canvas's `SegmentedToggle`. */
export function segmentFrameClass(compact: boolean): string {
  return compact
    ? "flex shrink-0 items-center gap-0.5 rounded-full border border-border bg-surface p-0.5"
    : "flex gap-1 rounded-full border border-border bg-surface p-0.5";
}

/** The frame of a row that floats over a drawing or the 3D. It carries the ground and the shadow ITSELF:
 *  a framed row inside a floating card read as two backgrounds (Alik, 2027-01-02). */
export const segmentFloatClass = "flex gap-1 rounded-full border border-border bg-surface p-1 shadow-floating";

export function segmentClass(on: boolean, compact: boolean): string {
  return (
    (compact
      ? "inline-flex min-h-6 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs leading-snug transition-colors "
      : "inline-flex min-h-8 flex-1 items-center justify-center gap-1.5 rounded-full px-2 py-1 text-xs leading-snug transition-colors ") +
    (on ? "bg-accent-wash font-bold text-accent-deep" : "font-medium text-ink-soft hover:bg-tray hover:text-ink")
  );
}

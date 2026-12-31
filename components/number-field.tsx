"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { controlClassName, fieldLabelClassName, inlineLabelClassName } from "./control";

const format = (n: number, decimals?: number) => (decimals != null ? n.toFixed(decimals) : String(n));

/** What a blur (or Enter) commits: NOTHING when nothing was typed or nudged since the field took
 *  the focus (null — the box shows `value` again); else what was typed, clamped to min…max, or
 *  `value` when it does not parse. A blur with no edit is not an edit: tabbing through a field that
 *  shows a value outside its range (a default below its floor, a size the caller derived) must not
 *  write the clamp into the document — the banquette's sofa fields did (QA BQ-1), and a value that
 *  changed under a focused box was written back over with the stale text. */
export function blurValue(text: string, value: number, edited: boolean, clamp: (n: number) => number): number | null {
  if (!edited) return null;
  const parsed = parseFloat(text);
  return Number.isFinite(parsed) ? clamp(parsed) : value;
}

/** What ArrowUp (1) / ArrowDown (-1) commit: a step from the number in the box; in a box with none,
 *  from `emptyValue` when it is empty and one is given, else from `value`. NOTHING (null) in a `mixed`
 *  box with no number typed: the members of a multi-selection differ on it, so there is none to step
 *  from, and stepping from `value` (only a stand-in there) wrote it onto every member (EVE-187's
 *  review). */
export function nudged(text: string, value: number, dir: 1 | -1, step: number, clamp: (n: number) => number, empty: { emptyValue?: number; mixed?: boolean } = {}): number | null {
  const current = parseFloat(text);
  if (Number.isFinite(current)) return clamp(current + dir * step);
  if (empty.mixed) return null;
  return clamp((empty.emptyValue !== undefined && text.trim() === "" ? empty.emptyValue : value) + dir * step);
}

// Tailwind resolves conflicting utilities (e.g. h-10 vs h-7) by their order in the generated
// stylesheet, not by where they land in a className string — so a caller can never shrink
// controlClassName's fixed h-10 by appending a smaller h-* class. A compact variant needs its own
// base rather than layering on top of the default one.
const sizeBase = {
  md: controlClassName,
  sm: "h-7 rounded-sm border border-border bg-canvas text-sm text-ink transition-colors hover:border-accent-line focus-visible:border-accent",
};

// Every numeric field in the app used to bind an <input type="number"> straight to a value derived
// fresh on each render (often through a unit conversion, e.g. mm -> cm) and re-parse it back on
// every keystroke. Since the displayed value is recomputed from the *committed* state, a trailing
// "." or a lone "-" got silently erased mid-edit the instant it round-tripped through the
// conversion — you could never type "12.5" one key at a time. This buffers the raw text locally
// while the field is focused and only reconciles with `value` on blur, so partial input survives
// long enough to finish typing. `type="text"` (not "number") also drops the unstyled native
// spinner, which never matched the EvE pill/hairline treatment anyway.
export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  decimals,
  step = 1,
  commitOnBlur = false,
  hideZero = false,
  layout = "stack",
  size = "md",
  placeholder,
  required,
  error,
  errorMessage,
  id,
  className = "",
  wrapperClassName = "",
  "aria-label": ariaLabel,
  disabled,
  onEmpty,
  emptyValue,
  blank = false,
  mixed = false,
}: {
  label?: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  /** Fixed decimal places for the resting/formatted display (e.g. 2 for "3.40"). Default: plain `String(value)`. */
  decimals?: number;
  /** Amount ArrowUp/ArrowDown nudge the value. Default 1. */
  step?: number;
  /** Only call onChange when the field is blurred (or Enter), instead of on every valid keystroke.
   *  Use for fields that trigger an expensive recompute (e.g. rescaling a whole shape) where a
   *  live update per digit would be jumpy. Default false — most fields want live updates. */
  commitOnBlur?: boolean;
  /** Show an empty box instead of "0" when at rest and unfocused — for counts where 0 reads as "none". */
  hideZero?: boolean;
  /** "stack": label above the input, full width (form fields). "inline": label beside a compact
   *  input (toolbar / inspector rows) — matches the app's existing small numeric controls. */
  layout?: "stack" | "inline";
  /** "md" (default, h-10) matches every other control. "sm" (h-7) is for a dense data table row. */
  size?: "md" | "sm";
  placeholder?: string;
  required?: boolean;
  error?: boolean;
  errorMessage?: string;
  id?: string;
  className?: string;
  /** Classes for the outer box — e.g. `shrink-0` in a toolbar row. */
  wrapperClassName?: string;
  "aria-label"?: string;
  disabled?: boolean;
  /** A box EMPTIED and committed (blur or Enter) — for a field whose empty means "not stated" (its
   *  placeholder says what that is): the caller takes the value back to unset. Without it an emptied
   *  box shows `value` again, as it always has. */
  onEmpty?: () => void;
  /** What an EMPTY box stands for (its placeholder's number, when `value` is only a "not stated"
   *  sentinel): ArrowUp/ArrowDown in an empty box step from it, not from `value`. */
  emptyValue?: number;
  /** `value` is NOT STATED: the box is empty at rest (its placeholder says what stands), and a number
   *  typed is committed even when it equals `value` — for a field where every number, 0 included, is a
   *  real answer (a part's typed rise), so `hideZero`'s 0 cannot be the "not stated" sentinel. */
  blank?: boolean;
  /** The members of a multi-selection differ on this number (EVE-187): the box is empty at rest and
   *  reads "—" (unless a placeholder is given), a number typed reaches every member even when it
   *  equals `value` (a stand-in here, as with `blank`), and ArrowUp/ArrowDown do nothing until one is
   *  typed (`nudged`). */
  mixed?: boolean;
}) {
  const empty = blank || mixed;
  const errorId = useId();
  const failed = layout === "stack" && error && errorMessage ? errorId : undefined;
  const focused = useRef(false);
  // Typed (or nudged) since the focus — only then does a blur commit (blurValue).
  const edited = useRef(false);
  const display = (v: number) => (empty || (hideZero && v === 0) ? "" : format(v, decimals));
  const [text, setText] = useState(() => display(value));

  useEffect(() => {
    if (!focused.current) setText(display(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, decimals, hideZero, empty]);

  const clamp = (n: number) => {
    let v = n;
    if (min != null) v = Math.max(min, v);
    if (max != null) v = Math.min(max, v);
    return v;
  };

  const commit = () => {
    focused.current = false;
    // An emptied box — and, in a `blank` box, anything that is not a number ("-", "."): its `value` is
    // only a stand-in, so a stray sign must not commit it as if it were typed.
    if (edited.current && (onEmpty || empty) && (text.trim() === "" || (empty && !Number.isFinite(parseFloat(text))))) {
      edited.current = false;
      setText("");
      onEmpty?.();
      return;
    }
    const next = blurValue(text, value, edited.current, clamp);
    edited.current = false;
    setText(display(next ?? value));
    if (next !== null && (empty || next !== value)) onChange(next);
  };

  const nudge = (dir: 1 | -1) => {
    const next = nudged(text, value, dir, step, clamp, { emptyValue, mixed });
    if (next === null) return;
    edited.current = true;
    setText(display(next));
    onChange(next);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // Commit, never submit: this field is often inside a <form> (and sometimes inside a nested
    // <dialog> inside one — the catalog shape editor), where implicit submission would save and
    // close the host behind it.
    if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); }
    else if (e.key === "ArrowUp") {
      e.preventDefault();
      nudge(1);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      nudge(-1);
    }
  };

  // A width the caller set wins over the stacked layout's own `w-full`. It never did: the two are
  // one property, and Tailwind settles a conflict by stylesheet order, where `.w-full` comes after
  // every `.w-NN` — so a `className="w-20"` field in an inspector popover rendered as a full-width
  // box, sized itself to the browser's default input width (~20 characters), and squeezed the label
  // beside it down to nothing.
  const sized = /(?:^|\s)(?:[\w-]+:)*w-/.test(className);

  const input = (
    <input
      id={id}
      type="text"
      inputMode="decimal"
      dir="ltr"
      value={text}
      placeholder={placeholder ?? (mixed ? "—" : undefined)}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-invalid={error || undefined}
      aria-describedby={failed}
      onFocus={() => {
        focused.current = true;
        edited.current = false;
      }}
      onChange={(e) => {
        const raw = e.target.value;
        if (!/^-?\d*\.?\d*$/.test(raw)) return;
        focused.current = true;
        edited.current = true;
        setText(raw);
        if (!commitOnBlur && raw !== "" && raw !== "-" && !raw.endsWith(".")) {
          const parsed = parseFloat(raw);
          if (Number.isFinite(parsed)) onChange(clamp(parsed));
        }
      }}
      onBlur={commit}
      onKeyDown={onKeyDown}
      className={`${sizeBase[size]} nums text-end placeholder:text-quiet ${layout === "stack" ? `${sized ? "" : "w-full "}px-2.5` : size === "sm" ? "px-1.5" : "px-2"} ${
        error ? "border-alert hover:border-alert" : ""
      } ${className}`}
    />
  );

  if (layout === "inline") {
    return (
      <label className={`flex items-center gap-1.5 ${inlineLabelClassName} ${wrapperClassName}`}>
        {label}
        {input}
      </label>
    );
  }

  // The message stands beside the <label>, not in it: inside, it was read as part of the field's name.
  return (
    <div className={wrapperClassName}>
      <label className="block">
        {label && (
          <span className={fieldLabelClassName}>
            {label}
            {required && <span className="text-alert-ink"> *</span>}
          </span>
        )}
        {input}
      </label>
      {failed && <p id={errorId} role="alert" className="mt-1 text-xs text-alert-ink">{errorMessage}</p>}
    </div>
  );
}

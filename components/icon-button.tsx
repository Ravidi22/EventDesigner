import type { ButtonHTMLAttributes } from "react";
import { Tooltip } from "./tooltip";

// Icon-only ghost button (close, back, etc.). `label` is required for a11y.
//
// `pressed` is for a button that is a MODE or a toggle — the tape measure, the fill tool, the
// safety halos: while it is on, the button wears the tinted field a selected nav item wears, not
// just a coloured glyph, so a glance at the strip says which tools are live. It is also the
// aria-pressed state, which is what a screen reader says about it.
//
// The label is also the TOOLTIP (components/tooltip.tsx, EVE-141) — never a native `title=`, which is
// why `title` is not a prop here: it would be stripped, so the type refuses it instead of the page
// quietly losing a hint.
//
// A DISABLED button still says what it is (the native title used to): the browser gives a disabled
// control no hover or focus of its own — and not the same ones in every browser — so it is wrapped in
// a span that takes them, and the button under it takes no pointer. Only while disabled: an enabled
// button stays the bare element every caller's layout was drawn around.
export function IconButton({
  label,
  size = "sm",
  pressed,
  className = "",
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "title"> & { label: string; size?: "sm" | "md"; pressed?: boolean }) {
  const button = (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      {...props}
      className={`rounded-pill ${size === "sm" ? "p-1.5" : "p-2"} transition-colors ${
        pressed ? "bg-accent-tint text-accent hover:bg-accent-wash hover:text-accent" : "text-muted hover:bg-accent-tint hover:text-accent-hover"
      } disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-muted ${className}`}
    />
  );
  return (
    <Tooltip label={label}>
      {props.disabled ? <span className="inline-flex cursor-not-allowed [&>button]:pointer-events-none">{button}</span> : button}
    </Tooltip>
  );
}

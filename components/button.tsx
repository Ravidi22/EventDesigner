import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "soft" | "outline" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

// The drawing sheet's button (DESIGN.md, 2026-12-06): a control's 8px corner, a flat fill, a
// hairline — no gradient, no glow, no pill, no white puck. A press gives a little under the finger
// (.press); hover changes a colour and nothing else.
const base =
  "press inline-flex items-center justify-center rounded-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50";

const variants: Record<Variant, string> = {
  // The one filled control on a screen: ink, the colour of the drawing.
  primary: "bg-ink text-canvas hover:bg-ink-hover",
  // Secondary weight without competing: the blue tint behind a deep-blue label.
  soft: "border border-soft-line bg-accent-tint text-accent-deep hover:bg-accent-wash",
  outline: "border border-control-line bg-canvas text-ink hover:border-ink-soft hover:bg-inset",
  ghost: "text-ink-soft hover:bg-inset hover:text-ink",
  danger: "text-muted hover:bg-alert-tint hover:text-alert-ink",
};

const heights: Record<Size, string> = {
  sm: "h-9 gap-2 px-4 text-[13px]",
  md: "h-11 gap-2 px-5 text-sm",
  lg: "h-12 gap-2.5 px-6 text-[15px]",
};

/** The button's look for something that is not a `<Button>`: a `<Link>`, an `<a>`, a submit
 *  inside someone else's markup. One look for every action, so nobody hand-rolls a pill again. */
export function buttonClass(variant: Variant = "primary", size: Size = "md", className = "") {
  return `${base} ${variants[variant]} ${heights[size]} ${className}`;
}

export function Button({
  variant = "primary",
  size = "md",
  icon,
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  /** An icon beside the label, at the start edge. (It used to sit in a white puck; the puck is gone.) */
  icon?: ReactNode;
}) {
  return (
    <button type="button" {...props} className={`${base} ${variants[variant]} ${heights[size]} ${className}`}>
      {icon}
      {children}
    </button>
  );
}

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { ArrowLeft } from "lucide-react";

type Variant = "primary" | "soft" | "outline" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

// Paper & Ink's button (DESIGN.md, 2026-12-09): every action is a pill (999 is for actions only),
// the primary one is INK — "ink for the action, plum for the moment": the plum never fills a
// button. No gradient, no glow, no shadow. A press gives a little under the finger (.press); hover
// changes a colour and nothing else.
const base =
  "press inline-flex items-center justify-center rounded-full font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50";

const variants: Record<Variant, string> = {
  // The one filled control on a screen: ink, the colour of the drawing. In the dark it is the
  // light ink with the dark paper for its label — the same token, turned over.
  primary: "bg-ink text-canvas hover:bg-ink-hover",
  // Secondary weight without competing: a step of paper, not a colour.
  soft: "bg-tray text-ink hover:bg-inset-border",
  // The secondary action: a 1.5px ink line on nothing.
  outline: "border-[1.5px] border-ink bg-transparent text-ink hover:bg-tray",
  ghost: "font-semibold text-ink-soft hover:bg-tray hover:text-ink",
  danger: "font-semibold text-muted hover:bg-alert-tint hover:text-alert-ink",
};

const heights: Record<Size, string> = {
  sm: "h-9 gap-2 px-4 text-[13px]",
  md: "h-11 gap-2 px-5 text-sm",
  lg: "h-[50px] gap-2.5 px-6 text-[15px]",
};

/** The button's look for something that is not a `<Button>`: a `<Link>`, an `<a>`, a submit
 *  inside someone else's markup. One look for every action, so nobody hand-rolls one again. */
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
  /** An icon beside the label, at the start edge. */
  icon?: ReactNode;
}) {
  return (
    <button type="button" {...props} className={`${base} ${variants[variant]} ${heights[size]} ${className}`}>
      {icon}
      {children}
    </button>
  );
}

/** The screen's one way forward, 56px tall: the ink pill with a paper puck at its start holding the
 *  arrow that points onward (left, in Hebrew). The account screens' submit, and any page whose
 *  whole purpose is one step. `running` sets the arrow going — out past the puck's edge and back in
 *  — for as long as the step takes (.arrow-run; reduced motion leaves the label to say it). */
export function ArrowButton({
  running = false,
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { running?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={`press group flex h-14 items-center gap-3 rounded-full bg-ink py-1.5 ps-1.5 pe-[22px] text-[15px] font-bold text-canvas transition-colors hover:bg-ink-hover disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-canvas text-ink">
        <ArrowLeft className={`h-[18px] w-[18px] ${running ? "arrow-run" : "arrow-nudge"}`} strokeWidth={1.8} />
      </span>
      <span className="flex-1 text-start">{children}</span>
    </button>
  );
}

/** A round action beside a pill (the Google door beside "כניסה", a "+" beside a primary): 56px,
 *  a 1.5px rule, paper under the pointer. Give it a `title` and an `aria-label` — it has no words. */
export function RoundButton({ className = "", children, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={`press flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-[1.5px] border-control-line text-ink transition-colors hover:bg-tray disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { ArrowLeft } from "lucide-react";

type Variant = "primary" | "soft" | "outline" | "ghost" | "danger" | "destroy";
type Size = "sm" | "md" | "lg";

// The button (DESIGN.md, 2026-12-25): every action is a pill. The primary one is `cta` — chocolate
// by day, baby blue at night, when a dark button would vanish into the room — and it alone stands off
// the page, on a soft shade of its own colour (shadow-cta). No gradient. A press gives a little under the finger (.press); hover changes a colour and nothing else.
const base =
  "press inline-flex items-center justify-center rounded-full font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50";

const variants: Record<Variant, string> = {
  // The one filled control on a screen.
  primary: "bg-cta text-on-cta shadow-cta hover:bg-cta-hover",
  // Secondary weight without competing: a step of the ground, not a colour.
  soft: "bg-tray text-ink hover:bg-inset-border",
  // The secondary action: a 1.5px ink line on nothing.
  outline: "border-[1.5px] border-ink bg-transparent text-ink hover:bg-tray",
  ghost: "font-semibold text-ink-soft hover:bg-tray hover:text-ink",
  danger: "font-semibold text-muted hover:bg-alert-tint hover:text-alert-ink",
  // The answer that deletes, in the question that asks (ConfirmDialog): filled like a primary, in the
  // alert ink, so it never passes for an ordinary yes. `danger` is the quiet way TO that question.
  destroy: "bg-alert-ink text-on-cta hover:bg-alert",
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
      className={`press group flex h-14 items-center gap-3 rounded-full bg-cta shadow-cta py-1.5 ps-1.5 pe-[22px] text-[15px] font-bold text-on-cta transition-colors hover:bg-cta-hover disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-on-cta text-cta">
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

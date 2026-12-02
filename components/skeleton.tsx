// The shape of a screen before its data lands (spec 2026-11-29 §3, docs/superpowers/specs).
//
// WHAT THESE ARE FOR, WHICH IS NOT "A SPINNER". A screen is drawn the instant its link is clicked
// (`loading.tsx`), and a page whose server read has not answered yet still draws its own bar. Only
// the DATA is a skeleton — the bar, the tabs, the buttons are real at once — and the skeleton is the
// shape of the cards that replace it, so nothing moves when they land.
//
// THE RULE, WHICH REPLACES THE FIVE GENERIC SHAPES THIS FILE USED TO HOLD:
//  - every card or row component exports a `…Skeleton` beside itself, built from the SAME frame
//    classes it exports (PRODUCT_CARD_FRAME and its siblings), so the two cannot drift — one skeleton
//    per card, in the card's own file, not a second copy of a page somewhere else;
//  - every screen has a small `…Pending` view in its folder: its real bar component, fed no data, over
//    its card skeletons. `loading.tsx` renders it (inert — it lives for one round trip); the screen
//    draws the same two parts, live, while its data is pending. A pending view reads nothing;
//  - deliberately dull: bars in the page's inset colour. A count is a small bar in the number's
//    place; a control that only exists with data (a "ספק חדש", an archive toggle) is not drawn until
//    the data says so — a skeleton for a control that may never come is a lie.
//
// `motion-safe:` because a pulse is decoration; someone who has asked their system for less motion
// gets the same bars, still.

/** One placeholder bar. `className` carries the size — these have no intrinsic dimensions. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`motion-safe:animate-pulse rounded-sm bg-inset ${className}`} aria-hidden />;
}

/** A placeholder for one line of TEXT, sized by the text around it: put it inside an element with the
 *  real line's typography (`<p className="mt-1 text-sm">`), and the line keeps its real height — the
 *  bar is an inline block three quarters of the font's size, so the line box is the line-height's. */
export function SkeletonText({ width = "60%", className = "" }: { width?: string; className?: string }) {
  return (
    <span
      className={`inline-block h-[0.75em] max-w-full rounded-sm bg-inset align-middle motion-safe:animate-pulse ${className}`}
      style={{ width }}
      aria-hidden
    />
  );
}

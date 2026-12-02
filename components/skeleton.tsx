import { PAGE_GUTTER } from "@/components/page-gutter";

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
//
// `PageSkeleton` below is the OLD way and is retired screen by screen (round 5 deletes it).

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

/** The layout families above. See the comment for which route uses which. */
export type SkeletonShape = "rows" | "grid" | "split" | "aside" | "canvas";

export interface PageSkeletonProps {
  shape?: SkeletonShape;
  /** How many cards to draw. Ignored by `split`, `aside` and `canvas`, which have a fixed count. */
  count?: number;
  /**
   * An in-content title — only for the one screen that draws one: a title with an action at the far
   * end (the gallery's "תצוגות" + "תצוגה חדשה"). Every other screen's title lives in the top bar,
   * where it is already real, so drawing one here would be inventing content. (The dashboard's
   * greeting + "האירועים שלך" was the other, a `stack` — both went 2026-10-30, and so did the shape.)
   */
  header?: "row";
  /** A filter/search/tab strip above the content. */
  toolbar?: boolean;
  /** `grid` only: the min column width, matching the screen's own auto-fill template. */
  cell?: number;
}

export function PageSkeleton({ shape = "rows", count = 3, header, toolbar, cell = 200 }: PageSkeletonProps) {
  return (
    <div className={shape === "canvas" ? "h-full" : PAGE_GUTTER} role="status" aria-label="טוען">
      {header === "row" && (
        <div className="mb-7 flex items-center gap-4">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="ms-auto h-9 w-32 rounded-pill" />
        </div>
      )}

      {toolbar && shape !== "canvas" && (
        <div className="mb-4 flex items-center gap-3">
          <Skeleton className="h-9 w-52 rounded-pill" />
          <Skeleton className="h-9 w-64 rounded-md" />
          <Skeleton className="ms-auto h-9 w-24 rounded-pill" />
        </div>
      )}

      {shape === "rows" && (
        <div className="flex flex-col gap-2.5">
          {Array.from({ length: count }, (_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-md" />
          ))}
        </div>
      )}

      {shape === "grid" && (
        // The same auto-fill template the screen itself uses, so the cards land in the cells the
        // bars occupied rather than in a different number of columns.
        <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${cell}px, 1fr))` }}>
          {Array.from({ length: count }, (_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <Skeleton className="aspect-[4/3] w-full rounded-md" />
              <Skeleton className="h-3.5 w-2/3" />
            </div>
          ))}
        </div>
      )}

      {shape === "split" && (
        <>
          {/* `lg:` for the same reason the dashboard uses it: the sidebar takes 258px out of the
              content width before this grid sees any of it. */}
          {/* Today's events and today's meetings (app/(app)/dashboard/today-focus.tsx), at the height
              an empty day draws them, then the calendar card — its own radius and roughly its own
              height, so the month lands where the bar stood rather than half a screen lower. */}
          <div className="mb-6 grid gap-6 lg:grid-cols-2">
            <Skeleton className="h-[19rem] rounded-lg" />
            <Skeleton className="h-[19rem] rounded-lg" />
          </div>
          <Skeleton className="h-[56rem] w-full rounded-lg" />
        </>
      )}

      {shape === "aside" && (
        <div className="flex items-start gap-3">
          <Skeleton className="h-[340px] w-[228px] shrink-0 rounded-md" />
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <Skeleton className="h-40 w-full rounded-md" />
            <Skeleton className="h-56 w-full rounded-md" />
          </div>
        </div>
      )}

      {shape === "canvas" && (
        // h-full, no page gutter: these screens run to the edges of <main>, and a padded bar in the
        // middle of one reads as a card that never arrives.
        <div className="flex h-full flex-col gap-3 p-4">
          {toolbar && <Skeleton className="h-11 w-full shrink-0 rounded-md" />}
          <Skeleton className="min-h-0 w-full flex-1 rounded-md" />
        </div>
      )}

      <span className="sr-only">טוען…</span>
    </div>
  );
}

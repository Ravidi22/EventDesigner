"use client";
"use no memo";

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { chunkRows, gridColumns, gridDraw, type ScrollerState } from "@/lib/ui/grid-columns";
import { useMainScroll } from "./main-scroll";

// A long grid or list that draws only the rows on screen (spec 2026-11-29 §4.4), scrolled by the
// shell's <main> like every page.
//
// It lays the items in ROWS of as many cards as the screen's own `auto-fill` template would fit
// (lib/ui/grid-columns.ts), so the cards land exactly where the plain grid put them; each row is
// measured, because cards differ in height (one has tags, the next a flower line).
//
// Three things it is careful about:
//  - Rows are placed with `top`, never `transform`. A transform makes each row a stacking context
//    and the containing block of `position: fixed` — a card's "…" lifts the card `z-30` to hang over
//    the row below, and `Menu fixed` measures against the window; both break under a transform.
//  - Before its width is measured (the server's render, the first client frame) it draws the first
//    items as the plain CSS grid, so a hard reload paints cards in the right columns at once rather
//    than one column and then five. With no shell above it at all (no <main> to scroll) it draws
//    every item that way — never a silent first 24 (lib/ui/grid-columns.ts gridDraw).
//  - `inset-inline: 0`, never `left`: the page is right-to-left.
//
// "use no memo": useVirtualizer hands back functions the React Compiler cannot memoise safely — the
// library's own documented opt-out.

export interface VirtualGridProps<T> {
  items: readonly T[];
  getKey: (item: T, index: number) => string;
  renderItem: (item: T, index: number) => ReactNode;
  /** The template's MIN — `repeat(auto-fill, minmax(minCellPx, 1fr))`. Unread in the list layout. */
  minCellPx: number;
  gapPx: number;
  layout?: "grid" | "list";
  /** A row's height before it is measured. */
  estimateRowPx: number;
  /** When it changes (a filter, the sort) and the page is scrolled below the list's top, the page goes
   *  back to the list's top — the rows under the old scroll position are other rows now (DECIDE 12). */
  resetKey?: string;
  /** How many items the unmeasured first paint draws. */
  initialCount?: number;
  className?: string;
}

export function VirtualGrid<T>({
  items,
  getKey,
  renderItem,
  minCellPx,
  gapPx,
  layout = "grid",
  estimateRowPx,
  resetKey,
  initialCount = 24,
  className = "",
}: VirtualGridProps<T>) {
  const scroller = useMainScroll();
  const scrollerState: ScrollerState = scroller === undefined ? "absent" : scroller ? "ready" : "pending";
  const listRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  // Where the list starts inside the scroller's content — the bar above it is not part of it.
  const [margin, setMargin] = useState(0);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const cols = layout === "list" ? 1 : gridColumns(width, minCellPx, gapPx);
  const rows = chunkRows(items, cols);

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller ?? null,
    estimateSize: () => estimateRowPx,
    overscan: 3,
    gap: gapPx,
    scrollMargin: margin,
    // A row is a different set of cards once the column count changes: its old measurement is stale.
    getItemKey: (i) => `${cols}:${i}`,
  });

  // Re-read after every render: a notice or a wrapped bar above moves the list without resizing it.
  // No dependency list on purpose; the equality check below is what ends the chain. Never while the
  // page scrolls (PR #7 review): the grid re-renders on every range change, and two rect reads right
  // after the virtualizer wrote its rows force a layout each time. Nothing above the list moves in
  // the middle of a scroll, and the scroll's end is a render of its own, which reads once.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (virtualizer.isScrolling) return;
    const el = listRef.current;
    if (!el || !scroller) return;
    const next = Math.round(el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop);
    if (next !== margin) setMargin(next);
  });

  const lastReset = useRef(resetKey);
  useEffect(() => {
    if (lastReset.current === resetKey) return;
    lastReset.current = resetKey;
    if (scroller && scroller.scrollTop > margin) scroller.scrollTop = margin;
  }, [resetKey, scroller, margin]);

  const template = layout === "list" ? "minmax(0, 1fr)" : `repeat(auto-fill, minmax(${minCellPx}px, 1fr))`;

  const draw = gridDraw(width, scrollerState);
  if (draw !== "virtual") {
    const shown = draw === "all" ? items : items.slice(0, initialCount);
    return (
      <div ref={listRef} className={className} style={{ display: "grid", gridTemplateColumns: template, gap: gapPx }}>
        {shown.map((item, i) => (
          <Fragment key={getKey(item, i)}>{renderItem(item, i)}</Fragment>
        ))}
      </div>
    );
  }

  return (
    <div ref={listRef} className={className} style={{ position: "relative", height: virtualizer.getTotalSize() }}>
      {virtualizer.getVirtualItems().map((row) => (
        <div
          key={row.key}
          data-index={row.index}
          ref={virtualizer.measureElement}
          style={{
            position: "absolute",
            insetInline: 0,
            top: row.start - margin,
            display: "grid",
            gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
            columnGap: gapPx,
          }}
        >
          {rows[row.index]?.map((item, j) => {
            const index = row.index * cols + j;
            return <Fragment key={getKey(item, index)}>{renderItem(item, index)}</Fragment>;
          })}
        </div>
      ))}
    </div>
  );
}

"use client";
"use no memo";

import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { flattenSections, type Section, type SectionItem } from "@/lib/ui/section-items";

// A list of headed sections in a scroller of its own — the studio's catalog rail, /halls' "מהקטלוג"
// tab, the studio's swap picker — drawing only the headings and rows on screen (spec 2026-11-29 §5).
//
// Headings and rows are one flat sequence (lib/ui/section-items.ts), each measured. The spacing the
// plain lists had between rows and after a section is padding ON the item, so the measured height
// carries it. `before` is content above the list inside the same scroller (the rail's tools), drawn
// whole; the list starts under it. Rows are placed with `top` and `inset-inline`, for the reasons
// components/virtual-grid.tsx gives. "use no memo": the library's documented opt-out.
//
// SCROLL COST (2026-12-10, the user: "the catalog rail in halls is still slow… it feel laggy").
// The list re-renders whenever the range on screen changes — in a rail of 48px rows that is nearly
// every scroll step. Measured on 600 catalog rows with the CPU throttled 4×, a frame took ~30 ms
// under `next dev` and ~10 ms in a production build, because each re-render did three things it need
// not: it rebuilt EVERY visible row (only one or two had come in), it re-flattened the sections and
// handed the virtualizer new `getItemKey`/`estimateSize` closures (so it re-measured all 600 rows),
// and it ran synchronously inside the scroll event (`flushSync`, the library default). So:
//  - each item is a memo'd `ListItem` whose props stay the same while it stays on screen — a range
//    change renders the rows that came in and nothing else (the caller's `renderRow` must be stable
//    across the LIST's own re-renders, which it is: the caller does not render while the list scrolls);
//  - the flattened items and the two callbacks change only when `sections` does;
//  - `useFlushSync: false` lets React render after the scroll event instead of inside it.

/**
 * CONTRACT: pass `sections` memoised (`useMemo`) and `renderHeading`/`renderRow` stable
 * (`useCallback`, or module-level). A new `sections` array re-flattens and re-measures every row;
 * a new render callback re-renders every visible row — either one and the row memo does nothing.
 */
export interface VirtualSectionListProps<T> {
  /** Memoise it — a new array on every render re-measures the whole list. */
  sections: readonly Section<T>[];
  /** Keep it stable across renders, or every visible row re-renders. */
  renderHeading: (heading: { id: string; label: ReactNode; count?: number }) => ReactNode;
  /** Keep it stable across renders, or every visible row re-renders. */
  renderRow: (item: T, key: string) => ReactNode;
  estimateRowPx: number;
  estimateHeadingPx?: number;
  /** Space under a row inside its section, and under a section's last row. */
  rowGapPx?: number;
  sectionGapPx?: number;
  /** Drawn whole, above the list, inside the scroller. */
  before?: ReactNode;
  /** Drawn whole, under the list (an empty or no-results note). */
  after?: ReactNode;
  /** The scroller's classes — it scrolls itself (`overflow-y-auto` is added). */
  className?: string;
  /** Give the rows list semantics: the list is `role="list"` named by this, and `renderRow` wraps
   *  each row in a `role="listitem"` (the swap picker, which was a `<ul>` before it was virtual). */
  listLabel?: string;
}

export function VirtualSectionList<T>({
  sections,
  renderHeading,
  renderRow,
  estimateRowPx,
  estimateHeadingPx = 28,
  rowGapPx = 4,
  sectionGapPx = 16,
  before,
  after,
  className = "",
  listLabel,
}: VirtualSectionListProps<T>) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const beforeRef = useRef<HTMLDivElement>(null);
  const [margin, setMargin] = useState(0);
  const items = useMemo(() => flattenSections(sections), [sections]);

  // The list starts under `before`; its height changes when a tool card comes or goes.
  useEffect(() => {
    const el = beforeRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setMargin(listRef.current?.offsetTop ?? 0));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const estimateSize = useCallback(
    (i: number) => (items[i]?.kind === "heading" ? estimateHeadingPx : estimateRowPx + rowGapPx),
    [items, estimateHeadingPx, estimateRowPx, rowGapPx],
  );
  const getItemKey = useCallback(
    (i: number) => {
      const it = items[i];
      return it ? (it.kind === "heading" ? `h:${it.id}` : it.key) : i;
    },
    [items],
  );
  const getScrollElement = useCallback(() => scrollRef.current, []);

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement,
    estimateSize,
    overscan: 6,
    scrollMargin: margin,
    getItemKey,
    // If blank frames show on a fast fling, raise `overscan` — do not turn flushSync back on: it
    // puts the render inside the scroll event, which is the lag this list was fixed for.
    useFlushSync: false,
  });

  return (
    <div ref={scrollRef} className={`relative overflow-y-auto ${className}`}>
      <div ref={beforeRef}>{before}</div>
      <div
        ref={listRef}
        role={listLabel ? "list" : undefined}
        aria-label={listLabel}
        style={{ position: "relative", height: virtualizer.getTotalSize() }}
      >
        {virtualizer.getVirtualItems().map((v) => {
          const it = items[v.index];
          if (!it) return null;
          const next = items[v.index + 1];
          const endsSection = it.kind === "row" && (!next || next.kind === "heading");
          return (
            <ListItem
              key={v.key}
              index={v.index}
              item={it}
              top={v.start - margin}
              paddingBottom={it.kind === "heading" ? 0 : endsSection ? sectionGapPx : rowGapPx}
              measure={virtualizer.measureElement}
              renderHeading={renderHeading}
              renderRow={renderRow}
            />
          );
        })}
      </div>
      {after}
    </div>
  );
}

interface ListItemProps<T> {
  index: number;
  item: SectionItem<T>;
  top: number;
  paddingBottom: number;
  measure: (el: Element | null) => void;
  renderHeading: VirtualSectionListProps<T>["renderHeading"];
  renderRow: VirtualSectionListProps<T>["renderRow"];
}

// MEMO: the list re-renders on every range change while it scrolls; a row that stays on screen keeps
// every prop and is not rendered again (see SCROLL COST above).
const ListItem = memo(function ListItem<T>({ index, item, top, paddingBottom, measure, renderHeading, renderRow }: ListItemProps<T>) {
  return (
    <div data-index={index} ref={measure} style={{ position: "absolute", insetInline: 0, top, paddingBottom }}>
      {item.kind === "heading" ? renderHeading(item) : renderRow(item.item, item.key)}
    </div>
  );
}) as <T>(props: ListItemProps<T>) => ReactElement;

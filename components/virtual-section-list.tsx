"use client";
"use no memo";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { flattenSections, type Section } from "@/lib/ui/section-items";

// A list of headed sections in a scroller of its own — the studio's catalog rail, /halls' "מהקטלוג"
// tab — drawing only the headings and rows on screen (spec 2026-11-29 §5).
//
// Headings and rows are one flat sequence (lib/ui/section-items.ts), each measured. The spacing the
// plain lists had between rows and after a section is padding ON the item, so the measured height
// carries it. `before` is content above the list inside the same scroller (the rail's tools), drawn
// whole; the list starts under it. Rows are placed with `top` and `inset-inline`, for the reasons
// components/virtual-grid.tsx gives. "use no memo": the library's documented opt-out.

export interface VirtualSectionListProps<T> {
  sections: readonly Section<T>[];
  renderHeading: (heading: { id: string; label: ReactNode; count?: number }) => ReactNode;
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
  const items = flattenSections(sections);

  // The list starts under `before`; its height changes when a tool card comes or goes.
  useEffect(() => {
    const el = beforeRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setMargin(listRef.current?.offsetTop ?? 0));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (i) => (items[i]?.kind === "heading" ? estimateHeadingPx : estimateRowPx + rowGapPx),
    overscan: 6,
    scrollMargin: margin,
    getItemKey: (i) => {
      const it = items[i];
      return it ? (it.kind === "heading" ? `h:${it.id}` : it.key) : i;
    },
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
            <div
              key={v.key}
              data-index={v.index}
              ref={virtualizer.measureElement}
              style={{
                position: "absolute",
                insetInline: 0,
                top: v.start - margin,
                paddingBottom: it.kind === "heading" ? 0 : endsSection ? sectionGapPx : rowGapPx,
              }}
            >
              {it.kind === "heading" ? renderHeading(it) : renderRow(it.item, it.key)}
            </div>
          );
        })}
      </div>
      {after}
    </div>
  );
}

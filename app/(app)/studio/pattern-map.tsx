"use client";

import { useMemo } from "react";
import type { DesignTable } from "@/lib/design-document/types";
import { FootprintShape, tableBox, tableFootprint } from "@/components/footprint-shape";
import { MIRROR_TRANSFORM } from "@/lib/design-document/mirror";

// Step 3 of the דפוס dialog (EVE-148): the room, with the tables the apply will land on lit BEFORE
// the button is pressed. Every table but the source is a toggle — a click adds one the pattern left
// out or takes out one it took (bug round 2026-11-21 §6). Each wears its number.

export function PatternMap({
  tables,
  keyOf,
  isSource,
  picked,
  fillFor,
  interactive,
  onToggle,
  label,
}: {
  tables: DesignTable[];
  /** A table's key in `picked` — its unit's, or the table's own inside a block. */
  keyOf: (tableId: string) => string;
  isSource: (tableId: string) => boolean;
  picked: ReadonlySet<string>;
  /** The fill of a lit table (and of the source when two shades split the room). */
  fillFor: (key: string) => string;
  /** Tables toggle by hand — not inside a block, where "שאר הבלוק" is every other member. */
  interactive: boolean;
  onToggle: (key: string) => void;
  label: string;
}) {
  // The room's box, padded.
  const box = useMemo(() => {
    if (tables.length === 0) return { x: 0, y: 0, w: 1, h: 1 };
    const half = (t: DesignTable) => {
      const b = tableBox(t);
      return Math.max(b.widthMm, b.depthMm) / 2;
    };
    const minX = Math.min(...tables.map((t) => t.position.x - half(t)));
    const maxX = Math.max(...tables.map((t) => t.position.x + half(t)));
    const minY = Math.min(...tables.map((t) => t.position.y - half(t)));
    const maxY = Math.max(...tables.map((t) => t.position.y + half(t)));
    const pad = Math.max(maxX - minX, maxY - minY) * 0.06 + 200;
    return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 };
  }, [tables]);

  return (
    <svg viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} className="h-[260px] w-full rounded-md border border-border-soft bg-canvas" role="group" aria-label={label}>
      {tables.map((t) => {
        const key = keyOf(t.id);
        const source = isSource(t.id);
        const on = picked.has(key);
        const toggles = interactive && !source;
        const number = t.unnumbered ? "" : String(t.number);
        return (
          <g
            key={t.id}
            role={toggles ? "button" : undefined}
            aria-pressed={toggles ? on : undefined}
            aria-label={toggles ? `שולחן ${number}`.trim() : undefined}
            onClick={toggles ? () => onToggle(key) : undefined}
            className={toggles ? "cursor-pointer" : undefined}
          >
            <g transform={`translate(${t.position.x} ${t.position.y})${t.rotation ? ` rotate(${t.rotation})` : ""}${t.mirrored ? ` ${MIRROR_TRANSFORM}` : ""}`}>
              <FootprintShape
                footprint={tableFootprint(t)}
                fill={source ? "var(--color-accent)" : on ? fillFor(key) : "var(--color-canvas)"}
                stroke={source || on ? "var(--color-accent)" : "var(--color-faint)"}
                strokeWidth={source ? 2 : 1}
                vectorEffect="non-scaling-stroke"
              />
            </g>
            {number && (
              <text
                x={t.position.x}
                y={t.position.y}
                textAnchor="middle"
                dominantBaseline="central"
                className="pointer-events-none nums"
                fontSize={box.w / 26}
                fontWeight={600}
                fill={source ? "var(--color-canvas)" : "var(--color-ink-soft)"}
              >
                {number}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

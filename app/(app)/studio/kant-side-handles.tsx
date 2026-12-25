"use client";

import { memo } from "react";
import { kantSegments, kantStrips, sameKantSides, sideCount, toggleKantSide } from "@/lib/catalog/kant";
import { kantTableOfTable } from "@/components/footprint-shape";
import type { DesignTable } from "@/lib/design-document/types";

// A קאנט's sides, picked ON the plan (EVE-67, lib/catalog/kant.ts): while ONE קאנט is selected,
// every side of its table shows as a line — lit in the accent when the קאנט runs on it, faint and
// dashed when it does not. A click toggles that side through the same `setPlacementEdgeSides` the
// panel's "צדדים" switches use, so it is one undo entry; the last side on cannot be turned off
// (`toggleKantSide`). A round table has one side and shows no lines.
//
// Drawn in the table's own frame, as the band is (no mirror — the band ignores one too), on the
// middle of the band's 9 cm fall, so a lit line lies where the fabric is. Pure SVG, no state:
// hover lights a side through CSS (`group-hover`), a click is the only gesture, so there is no
// per-pointermove work at all. Memoised on the table, the sides and the handler.

/** The hit line's width on screen, px — a finger-wide band that follows the zoom (non-scaling). */
const HIT_PX = 12;

function KantSideHandlesView({
  table,
  placementId,
  edgeSides,
  onSetEdgeSides,
}: {
  table: DesignTable;
  placementId: string;
  /** Placement.edgeSides — absent = every side. */
  edgeSides: readonly number[] | undefined;
  onSetEdgeSides: (placementId: string, sides: number[] | undefined) => void;
}) {
  const kt = kantTableOfTable(table);
  if (sideCount(kt) < 2) return null;
  const sides = kantSegments(kt, undefined);
  // Each side's line, a hand's breadth out from the top's edge — the middle of the band's fall.
  const lines = kantStrips(kt, undefined, 45, 45);
  const transform = `translate(${table.position.x} ${table.position.y})${table.rotation ? ` rotate(${table.rotation})` : ""}`;
  return (
    <g transform={transform} data-kant-sides="">
      {sides.map((_, i) => {
        const [a, b] = lines[i];
        const on = !edgeSides || edgeSides.includes(i);
        return (
          <g key={i} className="group cursor-pointer" role="button" aria-pressed={on} aria-label={`צד ${i + 1}`}>
            {/* Hover lights the side: a wider, softer line under the drawn one. */}
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--color-accent)" strokeOpacity={0.28} strokeWidth={7} strokeLinecap="round" vectorEffect="non-scaling-stroke" className="pointer-events-none opacity-0 group-hover:opacity-100" />
            <line
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              className="pointer-events-none"
              stroke={on ? "var(--color-accent)" : "var(--color-ink-soft)"}
              strokeOpacity={on ? 1 : 0.55}
              strokeWidth={on ? 2 : 1.5}
              strokeDasharray={on ? undefined : "5 4"}
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
            <line
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke="transparent"
              strokeWidth={HIT_PX}
              strokeLinecap="butt"
              vectorEffect="non-scaling-stroke"
              style={{ pointerEvents: "stroke" }}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                // Not a press on the table or the floor under it: no drag, no marquee, no deselect.
                e.stopPropagation();
              }}
              onClick={(e) => {
                e.stopPropagation();
                const next = toggleKantSide(kt, edgeSides, i);
                // Refused (the last side) or nothing to change: no write, no empty undo entry.
                if (!sameKantSides(next, edgeSides)) onSetEdgeSides(placementId, next);
              }}
            />
          </g>
        );
      })}
    </g>
  );
}

export const KantSideHandles = memo(KantSideHandlesView);

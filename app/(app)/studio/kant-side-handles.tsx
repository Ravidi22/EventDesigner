"use client";

import { memo } from "react";
import { kantSideRing, kantStripsOf, sameKantSides, sideCount, toggleKantSide } from "@/lib/catalog/kant";
import type { KantRun } from "@/lib/design-document/block-kant";

// A קאנט's sides, picked ON the plan (EVE-67, lib/catalog/kant.ts): while ONE קאנט is selected,
// every side it may run on shows as a line — lit in the accent when the קאנט runs on it, faint and
// dashed when it does not. A click toggles that side through the same handler the panel's "צדדים"
// switches use, so it is one undo entry; the last side on cannot be turned off (`toggleKantSide`).
// A round table has one side and shows no lines.
//
// The sides are the RUN's (lib/design-document/block-kant.ts, EVE-160): its own table's, or, on a
// block that makes one outline, the outline's — a front of two tables is ONE line, a round end one
// curve, and the seam between the tables is no side at all. Drawn in the run's frame, as the band is
// (no mirror on a lone table — the band ignores one too), on the middle of the band's 9 cm fall, so a
// lit line lies where the fabric is. Pure SVG, no state: hover lights a side through CSS
// (`group-hover`), a click is the only gesture, so there is no per-pointermove work at all.

/** The hit line's width on screen, px — a finger-wide band that follows the zoom (non-scaling). */
const HIT_PX = 12;

function KantSideHandlesView({
  run,
  placementId,
  onSetEdgeSides,
}: {
  /** Where the selected קאנט runs, and on which sides (`KantRun.sides`, absent = every side). */
  run: KantRun;
  placementId: string;
  /** The sides of `run.table` it runs on after the click (undefined = every side). */
  onSetEdgeSides: (placementId: string, sides: number[] | undefined) => void;
}) {
  const kt = run.table;
  const n = sideCount(kt);
  if (n < 2) return null;
  const edgeSides = run.sides;
  // Each side as a line through its segments, a hand's breadth out from the top's edge — the middle
  // of the band's fall.
  const lines = Array.from({ length: n }, (_, i) => {
    const quads = kantStripsOf(kt, kantSideRing(kt, i), 45, 45);
    return quads.length ? [quads[0][0], ...quads.map((q) => q[1])].map((q) => `${q.x},${q.y}`).join(" ") : "";
  });
  const transform = `translate(${run.centre.x} ${run.centre.y})${run.rotation ? ` rotate(${run.rotation})` : ""}`;
  return (
    <g transform={transform} data-kant-sides="">
      {lines.map((points, i) => {
        if (!points) return null;
        const on = !edgeSides || edgeSides.includes(i);
        return (
          <g key={i} className="group cursor-pointer" role="button" aria-pressed={on} aria-label={`צד ${i + 1}`}>
            {/* Hover lights the side: a wider, softer line under the drawn one. */}
            <polyline points={points} fill="none" stroke="var(--color-accent)" strokeOpacity={0.28} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" className="pointer-events-none opacity-0 group-hover:opacity-100" />
            <polyline
              points={points}
              fill="none"
              className="pointer-events-none"
              stroke={on ? "var(--color-accent)" : "var(--color-ink-soft)"}
              strokeOpacity={on ? 1 : 0.55}
              strokeWidth={on ? 2 : 1.5}
              strokeDasharray={on ? undefined : "5 4"}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
            <polyline
              points={points}
              fill="none"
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

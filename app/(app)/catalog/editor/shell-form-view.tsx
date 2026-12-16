"use client";
// A SHELL IN PART MODE (plan docs/superpowers/plans/2026-12-15-part-shapes-5-shells.md Task 7, board S4):
// its side outline under the hand — the turned part's view (./part-form-view.tsx PartFormView: the right
// half dragged about the axis, its mirror faint, the measures in ס״מ) — with what a shell adds: the
// lines its pleats or its facets' edges draw down its face, and its TOP VIEW in the end column
// ("מלמעלה · 6 צדדים"): the polygon, the pleated round or the plain round, its wall inside it.
//
// The outline is the polygon's CORNER radius where it has sides (W10: a hexagon's corners stand on the
// drawn line), so the top view draws its corners on the circle the outline reaches.
import type { ShellPleats, ShellSides } from "@/lib/catalog/part-forms";
import { FIGURE_FRAME } from "./part-form-view";

/** The lines down a shell's face, seen from the front (PartFormView `ribs`): a polygon's edges on the
 *  near right quarter (the lathe turns its first corner to 180/N degrees), else a pleat line every
 *  so often; none on a plain round. Each is sin of its angle — the share of the radius it stands at. */
export function shellRibs(sides: ShellSides, pleats: ShellPleats): number[] {
  if (sides > 0) {
    const out: number[] = [];
    for (let k = 0; k < sides; k++) {
      const a = ((180 / sides + (k * 360) / sides) * Math.PI) / 180;
      if (Math.cos(a) > 1e-6 && Math.sin(a) > 1e-6 && Math.sin(a) < 0.999) out.push(Math.sin(a));
    }
    return out;
  }
  if (pleats === "none") return [];
  const n = pleats === "fine" ? 9 : 4;
  return Array.from({ length: n }, (_, k) => Math.sin((((k + 0.5) / n) * Math.PI) / 2));
}

const S = 112;
const R = 46;

/** How a shell goes round, in words for the top view's caption. */
function roundWords(sides: ShellSides, pleats: ShellPleats): string {
  if (sides > 0) return `${sides} צדדים`;
  if (pleats === "fine") return "קפלים דקים";
  if (pleats === "wide") return "קפלים רחבים";
  return "עגול";
}

/** The shell from above: its outline round (a polygon, a pleated round, a round), its wall's inside a
 *  second line in from it, its top shown open (the inside light) or closed (washed). */
export function ShellTopFigure({ sides, pleats, wallShare, topOpen }: { sides: ShellSides; pleats: ShellPleats; wallShare: number; topOpen: boolean }) {
  const ring = (r: number) => {
    if (sides > 0) {
      const pts = Array.from({ length: sides }, (_, k) => {
        const a = ((180 / sides + (k * 360) / sides) * Math.PI) / 180;
        return `${(S / 2 + r * Math.sin(a)).toFixed(1)},${(S / 2 - r * Math.cos(a)).toFixed(1)}`;
      });
      return `M${pts.join(" L")} Z`;
    }
    const waves = pleats === "fine" ? 36 : pleats === "wide" ? 12 : 0;
    const depth = pleats === "fine" ? 1.6 : 4;
    const n = 144;
    const pts = Array.from({ length: n }, (_, k) => {
      const a = (k / n) * 2 * Math.PI;
      const rr = waves ? r - depth / 2 + (depth / 2) * Math.cos(waves * a) : r;
      return `${(S / 2 + rr * Math.sin(a)).toFixed(1)},${(S / 2 - rr * Math.cos(a)).toFixed(1)}`;
    });
    return `M${pts.join(" L")} Z`;
  };
  // A wall drawn at least 2px thick, so a 2 mm glass still reads as two lines.
  const inner = wallShare > 0 ? Math.max(4, R - Math.max(2, wallShare * R)) : null;
  const words = roundWords(sides, pleats);
  return (
    <figure className={`flex shrink-0 flex-col items-center gap-1 ${FIGURE_FRAME}`} data-shell-top>
      <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} role="img" aria-label={`החלק מלמעלה · ${words}`}>
        <path d={ring(R)} className={topOpen ? "fill-accent-wash stroke-accent" : "fill-accent/30 stroke-accent"} strokeWidth={1.6} strokeLinejoin="round" />
        {inner !== null && <path d={ring(inner)} className={topOpen ? "fill-surface stroke-accent/60" : "fill-none stroke-accent/60"} strokeWidth={1} strokeLinejoin="round" />}
      </svg>
      <figcaption aria-hidden className="text-xs text-muted">{`מלמעלה · ${words}`}</figcaption>
    </figure>
  );
}

// Where a tooltip's bubble goes (EVE-141) — pure, so `npm run check:tooltip` can hold it and the
// browser bundle carries no self-check (tooltip-place.check.ts).
//
// The bubble is drawn `position: fixed` in the top layer, so everything here is viewport pixels.
// `start` / `end` are the LOGICAL sides: in a right-to-left page `start` is the right edge of the
// anchor, which is where a Hebrew reader's eye comes from. A side that does not fit flips to the
// opposite one when that does fit (a toolbar's icon at the top of the window opens downward); when
// neither fits, the preferred side is kept and the bubble is clamped into the window instead.

export type TooltipSide = "top" | "bottom" | "start" | "end";
type Physical = "top" | "bottom" | "left" | "right";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Placement {
  /** The bubble's top-left corner, in viewport pixels. */
  x: number;
  y: number;
  /** The side of the anchor it ended up on — the entrance animation comes FROM this side. */
  side: Physical;
}

/** The gap between the anchor and the bubble, and the margin the bubble keeps from the window's edge. */
export const TOOLTIP_GAP = 8;
export const TOOLTIP_MARGIN = 8;

const physicalOf = (side: TooltipSide, rtl: boolean): Physical =>
  side === "start" ? (rtl ? "right" : "left") : side === "end" ? (rtl ? "left" : "right") : side;

const opposite: Record<Physical, Physical> = { top: "bottom", bottom: "top", left: "right", right: "left" };

export function placeTooltip({
  anchor,
  size,
  viewport,
  side = "top",
  rtl,
  gap = TOOLTIP_GAP,
  margin = TOOLTIP_MARGIN,
}: {
  anchor: Rect;
  size: { w: number; h: number };
  viewport: { w: number; h: number };
  side?: TooltipSide;
  rtl: boolean;
  gap?: number;
  margin?: number;
}): Placement {
  const fits = (s: Physical) =>
    s === "top"
      ? anchor.y - gap - size.h >= margin
      : s === "bottom"
        ? anchor.y + anchor.h + gap + size.h <= viewport.h - margin
        : s === "left"
          ? anchor.x - gap - size.w >= margin
          : anchor.x + anchor.w + gap + size.w <= viewport.w - margin;

  const wanted = physicalOf(side, rtl);
  const used = fits(wanted) || !fits(opposite[wanted]) ? wanted : opposite[wanted];

  // Centred on the anchor along the other axis, then kept inside the window.
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, Math.max(lo, hi)));
  const cx = anchor.x + anchor.w / 2 - size.w / 2;
  const cy = anchor.y + anchor.h / 2 - size.h / 2;
  const x = used === "left" ? anchor.x - gap - size.w : used === "right" ? anchor.x + anchor.w + gap : cx;
  const y = used === "top" ? anchor.y - gap - size.h : used === "bottom" ? anchor.y + anchor.h + gap : cy;
  return {
    x: clamp(x, margin, viewport.w - size.w - margin),
    y: clamp(y, margin, viewport.h - size.h - margin),
    side: used,
  };
}

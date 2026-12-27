// A PRINT ON A RUG, drawn (EVE-129; lib/studio/rug-print.ts): the picture at its place, size and turn
// in the rug's own frame, cut to the rug's shape. One drawing for the studio's plan and the printed
// placement map — the map's black-and-white sheets draw it in grey, lightened, inside a dashed frame,
// so the crew sees where it lies and which way it faces without the picture drowning the ink.
import { memo, useId } from "react";
import type { Point, RugPrint } from "@/lib/design-document/types";
import { printDepthMm, printUrlOk } from "@/lib/studio/rug-print";

export interface RugPrintImageProps {
  print: RugPrint;
  /** The rug's outline in its own frame (rugLocalOutline), what the picture is cut to. */
  clip: readonly Point[];
  /** The B&W sheet: grey, lightened, framed in `frameInk`. */
  mono?: boolean;
  frameInk?: string;
  frameWidth?: number;
  /** The selected rug's print on the plan: its box, dashed, in the accent. */
  outlined?: boolean;
  /** Drawn inside the rug's MIRRORED frame (Placement.mirrored): the print's box goes where the mirror
   *  puts it, but its picture is turned back and reads as printed — a print is never backwards (EVE-184). */
  mirrored?: boolean;
}

function RugPrintImageView({ print, clip, mono = false, frameInk = "#000000", frameWidth = 1, outlined = false, mirrored = false }: RugPrintImageProps) {
  const id = `rp${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  if (!printUrlOk(print.url) || clip.length < 3) return null;
  const w = print.widthMm;
  const d = printDepthMm(print);
  return (
    <g className="pointer-events-none">
      <defs>
        <clipPath id={id}>
          <polygon points={clip.map((q) => `${q.x},${q.y}`).join(" ")} />
        </clipPath>
        {/* The B&W sheet's grey as an SVG filter, not a CSS one: it survives an SVG rendered outside
            a browser (a rasteriser that ignores CSS `filter`). */}
        {mono && (
          <filter id={`${id}g`} colorInterpolationFilters="sRGB">
            <feColorMatrix type="saturate" values="0" />
          </filter>
        )}
      </defs>
      <g clipPath={`url(#${id})`}>
        <g transform={`translate(${print.xMm} ${print.yMm}) rotate(${print.rotation})`}>
          <image href={print.url} x={-w / 2} y={-d / 2} width={w} height={d} preserveAspectRatio="none" opacity={mono ? 0.45 : 1} filter={mono ? `url(#${id}g)` : undefined} transform={mirrored ? "scale(-1 1)" : undefined} />
          {mono && <rect x={-w / 2} y={-d / 2} width={w} height={d} fill="none" stroke={frameInk} strokeWidth={frameWidth} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />}
        </g>
      </g>
      {outlined && (
        <rect
          x={-w / 2}
          y={-d / 2}
          width={w}
          height={d}
          transform={`translate(${print.xMm} ${print.yMm}) rotate(${print.rotation})`}
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth={1.5}
          strokeDasharray="5 3"
          vectorEffect="non-scaling-stroke"
        />
      )}
    </g>
  );
}

const samePoints = (a: readonly Point[], b: readonly Point[]) => a === b || (a.length === b.length && a.every((p, i) => p.x === b[i].x && p.y === b[i].y));

/** Memoised by value: its callers rebuild the clip each render. */
export const RugPrintImage = memo(
  RugPrintImageView,
  (a, b) =>
    a.print === b.print && a.mono === b.mono && a.frameInk === b.frameInk && a.frameWidth === b.frameWidth && a.outlined === b.outlined && a.mirrored === b.mirrored && samePoints(a.clip, b.clip),
);

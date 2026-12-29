import type { ReactNode } from "react";
import { ClothDrape, ItemSymbol } from "@/components/item-symbol";
import type { Footprint } from "@/lib/studio/footprint";

// A supplier's items laid out in one line, drawn by the product: the symbols the studio canvas draws
// (components/item-symbol.tsx), from above and at ONE scale, so a chandelier is as wide beside a chair as it
// is in a hall. Drawn by hand they would be a picture of some other tool, and would stop matching the first
// time a chair is redrawn.

const TABLE: Footprint = { kind: "circle", diameterMm: 1600 };
const CLOTH = "#d3e7ff";

/** Name, size as the catalog prints it, and what is drawn. `w` × `d` in millimetres. */
const ITEMS: { name: string; size: string; w: number; d: number; node: ReactNode }[] = [
  { name: "כיסא קרוסבק", size: "45×50", w: 450, d: 500, node: <ItemSymbol kind="chair" chairStyle="crossback" footprint={{ kind: "rect", widthMm: 450, depthMm: 500 }} count={1} tone="#e9d8c4" /> },
  { name: "ספה", size: "190×85", w: 1900, d: 850, node: <ItemSymbol kind="sofa" footprint={{ kind: "rect", widthMm: 1900, depthMm: 850 }} count={1} tone="#e9d8c4" /> },
  { name: "נברשת", size: "⌀110", w: 1100, d: 1100, node: <ItemSymbol kind="chandelier" footprint={{ kind: "circle", diameterMm: 1100 }} count={12} /> },
  { name: "פמוט", size: "⌀46", w: 460, d: 460, node: <ItemSymbol kind="candlestick" footprint={{ kind: "circle", diameterMm: 460 }} count={5} /> },
  { name: "סידור פרחים", size: "⌀60", w: 600, d: 600, node: <ItemSymbol kind="flowers" footprint={{ kind: "circle", diameterMm: 600 }} count={1} /> },
  {
    name: "שולחן עגול",
    size: "⌀160",
    w: 1600,
    d: 1600,
    node: (
      <>
        <ClothDrape footprint={TABLE} colour={CLOTH} />
        <circle r={800} fill={CLOTH} stroke="var(--color-item-ink-soft)" strokeOpacity={0.25} strokeWidth={1} vectorEffect="non-scaling-stroke" />
      </>
    ),
  },
];

/** The line is a little longer than the screen on purpose: the last item leaves it. The scale is the
 *  window's (`--mm`), so the line is the same composition at 1440 and at 2560. */
export function ItemShelf({ className = "" }: { className?: string }) {
  return (
    <ul className={`flex items-end gap-x-[7vw] overflow-x-clip [--mm:0.031vw] md:gap-x-[4vw] md:[--mm:0.0145vw] ${className}`}>
      {ITEMS.map((it, i) => (
        // A phone sees three; the rest are past its edge, and the tall ones would only push the line down.
        <li key={it.name} className={`shrink-0 ${i > 2 ? "max-md:hidden" : ""}`}>
          {/* A cloth hangs past its table, so the box may be overrun. */}
          <svg
            viewBox={`${-it.w / 2 - 20} ${-it.d / 2 - 20} ${it.w + 40} ${it.d + 40}`}
            aria-hidden
            className="block overflow-visible"
            style={{ width: `calc(${it.w} * var(--mm))` }}
          >
            {it.node}
          </svg>
          <p className="mt-5 text-[clamp(1rem,1vw,1.5rem)] font-bold whitespace-nowrap text-ink lg:mt-7">{it.name}</p>
          <p className="nums text-[clamp(0.875rem,0.85vw,1.25rem)] whitespace-nowrap text-muted">
            <span dir="ltr">{it.size}</span> ס״מ
          </p>
        </li>
      ))}
    </ul>
  );
}

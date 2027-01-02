"use client";
// A table layout as a card: the room with its tables in it, what it is called, how many places it has and
// what does not fit (EVE-212, spec 2026-12-28 §4.1, §4.2). The studio's window and the client's "מאיפה
// להתחיל?" show the same card, so what a studio offered is what the client is shown.
import { memo } from "react";
import { tableFootprint } from "@/components/footprint-shape";
import type { DesignTable } from "@/lib/design-document/types";
import type { StartLayout } from "@/lib/client-portal/layouts";
import type { KeepOut } from "@/lib/studio/keep-out";
import { footprintPolygons, polysBox, type Poly } from "@/lib/studio/proximity";

const PAD_MM = 600;
const points = (poly: Poly) => poly.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(" ");

/** The event's zones from above: what stands in them, what is kept free, and these tables. */
export const LayoutThumb = memo(function LayoutThumb({ room, tables }: { room: KeepOut; tables: readonly DesignTable[] }) {
  const box = polysBox(room.regions);
  return (
    <svg viewBox={`${box.minX - PAD_MM} ${box.minY - PAD_MM} ${box.maxX - box.minX + PAD_MM * 2} ${box.maxY - box.minY + PAD_MM * 2}`} className="h-full w-full" aria-hidden>
      {room.regions.map((r, i) => (
        <polygon key={i} points={points(r)} fill="var(--color-canvas)" stroke="var(--color-muted)" strokeWidth={1.25} vectorEffect="non-scaling-stroke" />
      ))}
      {room.areas.flatMap((a) =>
        a.polys.map((p, i) => (
          <polygon
            key={`${a.key}:${i}`}
            points={points(p)}
            fill={a.meant ? "none" : "var(--color-inset-border)"}
            stroke={a.meant ? "var(--color-quiet)" : "none"}
            strokeDasharray={a.meant ? "3 2" : undefined}
            strokeWidth={0.75}
            vectorEffect="non-scaling-stroke"
          />
        )),
      )}
      {tables.flatMap((t) => footprintPolygons(tableFootprint(t), t.position, t.rotation ?? 0, !!t.mirrored).map((p, i) => <polygon key={`${t.id}:${i}`} points={points(p)} fill="var(--color-accent)" fillOpacity={t.reserve ? 0.4 : 1} />))}
    </svg>
  );
});

const iso = (n: number) => `⁦${n}⁩`;

export function LayoutCard({ layout, room, onPick, disabled = false }: { layout: StartLayout; room: KeepOut; onPick?: () => void; disabled?: boolean }) {
  const spare = layout.tables.filter((t) => t.reserve).length;
  const main = layout.fits - spare;
  const body = (
    <>
      <span className="block h-28 overflow-hidden rounded-sm bg-inset p-1.5">
        <LayoutThumb room={room} tables={layout.tables} />
      </span>
      <span className="mt-2 block text-[13px] font-semibold text-ink">{layout.label}</span>
      {layout.table && <span className="block truncate text-xs text-ink-soft">{layout.table}</span>}
      <span className="mt-0.5 block text-xs text-muted">
        {main === 1 ? "שולחן אחד" : `${iso(main)} שולחנות`} · {iso(layout.seats)} מקומות{spare > 0 && ` · ${iso(spare)} רזרבה`}
      </span>
      {layout.warnings.map((w) => (
        <span key={w} className="mt-0.5 block text-xs font-semibold text-warn-ink">
          {w}
        </span>
      ))}
    </>
  );
  const box = "block w-full rounded-md border border-border bg-surface p-2.5 text-start";
  return onPick ? (
    <button type="button" onClick={onPick} disabled={disabled} className={`${box} transition-colors hover:border-accent-line hover:bg-accent-tint disabled:opacity-50`}>
      {body}
    </button>
  ) : (
    <div className={box}>{body}</div>
  );
}

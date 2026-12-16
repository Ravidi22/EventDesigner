"use client";
// The סידור card's front sketch (plan docs/superpowers/plans/2026-12-16-part-shapes-6-arrange.md L11,
// board S5a): the item's axis, and every level as the room built it seen from the front — a line across
// its ring and a dot where each copy ends — the open level in the accent. Read off the build
// (lib/scene/pieces.ts levelViews), so a typed number shows once the room has laid it.
import type { LevelView } from "@/lib/scene/pieces";

const W = 220;
const H = 120;
const PAD = 10;

export function ArrangeSketch({ levels, heightMm, openId }: { levels: readonly LevelView[]; heightMm: number; openId: string | null }) {
  const top = Math.max(heightMm, ...levels.map((l) => l.z), 1);
  const reach = Math.max(...levels.map((l) => l.r), 1);
  // One scale for both axes, so a ring reads as wide as it is against the item's height.
  const s = Math.min((H - 2 * PAD) / top, (W / 2 - PAD) / reach);
  const cx = W / 2;
  const y = (z: number) => H - PAD - z * s;
  const step = (l: LevelView) => (l.count && l.count > 0 ? 360 / l.count : 0);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full text-muted" role="img" aria-label="הקומות מלפנים">
      <line x1={cx} x2={cx} y1={y(0)} y2={y(top)} stroke="currentColor" strokeOpacity={0.35} strokeWidth={1.5} />
      {levels.map((l) => {
        const open = l.id === openId;
        const n = l.count ?? 0;
        const xs = Array.from({ length: n }, (_, i) => cx + Math.cos(((l.turnDeg + i * step(l)) * Math.PI) / 180) * l.r * s);
        return (
          <g key={l.id} className={open ? "text-accent" : undefined}>
            <line x1={cx - l.r * s} x2={cx + l.r * s} y1={y(l.z)} y2={y(l.z)} stroke="currentColor" strokeOpacity={open ? 1 : 0.55} strokeWidth={open ? 2 : 1.25} strokeLinecap="round" />
            {xs.map((x, i) => (
              <circle key={i} cx={x} cy={y(l.z)} r={open ? 3 : 2.25} fill="currentColor" fillOpacity={open ? 1 : 0.7} />
            ))}
          </g>
        );
      })}
    </svg>
  );
}

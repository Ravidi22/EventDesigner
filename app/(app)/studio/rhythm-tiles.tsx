"use client";

import { RHYTHM_LABEL, type TableRhythm } from "@/lib/studio/table-patterns";

// Step 2's five picture tiles (EVE-148, board 8): each pattern DRAWN on a little 4 × 3 room — a
// zig-zag shown is understood at a glance, a zig-zag named is a guess. "לפי המספור" is a row of
// numbered seats, every other one lit.

export const RHYTHMS: TableRhythm[] = ["all", "checker", "alternate", "rows", "columns"];

function lit(rhythm: TableRhythm, r: number, c: number): boolean {
  if (rhythm === "checker") return (r + c) % 2 === 0;
  if (rhythm === "rows") return r % 2 === 0;
  if (rhythm === "columns") return c % 2 === 0;
  return true;
}

function Drawing({ rhythm }: { rhythm: TableRhythm }) {
  const on = "var(--color-accent)";
  const off = "var(--color-faint)";
  if (rhythm === "alternate")
    return (
      <svg width="52" height="40" viewBox="0 0 52 40" aria-hidden>
        {[6, 16, 26, 36, 46].map((x, i) => (
          <g key={x}>
            <circle cx={x} cy={16} r={4} fill={i % 2 === 0 ? on : "none"} stroke={i % 2 === 0 ? "none" : off} strokeWidth={1.2} />
            <text x={x} y={33} fontSize={8} textAnchor="middle" fill="var(--color-muted)">
              {i + 1}
            </text>
          </g>
        ))}
      </svg>
    );
  const cells = [];
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 4; c++) {
      const yes = lit(rhythm, r, c);
      cells.push(
        <rect key={`${r}${c}`} x={4 + 11 * c} y={4 + 11 * r} width={8} height={8} rx={2} fill={yes ? on : "none"} stroke={yes ? "none" : off} strokeWidth={1.2} />,
      );
    }
  return (
    <svg width="52" height="40" viewBox="0 0 52 40" aria-hidden>
      {cells}
    </svg>
  );
}

export function RhythmTiles({ value, onChange, disabled = false }: { value: TableRhythm; onChange: (r: TableRhythm) => void; disabled?: boolean }) {
  return (
    <div role="group" aria-label="באיזה דפוס" className="grid grid-cols-5 gap-1.5">
      {RHYTHMS.map((r) => {
        const on = r === value && !disabled;
        return (
          <button
            key={r}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={() => onChange(r)}
            className={
              "flex min-w-0 flex-col items-center gap-0.5 rounded-md border px-1 pb-1.5 pt-2 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-40 " +
              (on ? "border-accent bg-accent-tint font-bold text-accent" : "border-border bg-surface text-ink-soft hover:bg-inset")
            }
          >
            <Drawing rhythm={r} />
            <span className="w-full truncate text-center">{RHYTHM_LABEL[r]}</span>
          </button>
        );
      })}
    </div>
  );
}

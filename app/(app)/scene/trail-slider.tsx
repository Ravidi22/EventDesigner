"use client";
// A camera slider in Rendy's look (the CameraControl board, 2026-12-04): a tall pale box with a zero
// tick, a fill from zero to the value, a thin accent thumb — and every change leaves four ghost
// thumbs behind it that fade, so the eye sees which way the number went and how far.
//
// The native range input lies invisible over the box: it is what the keyboard, a screen reader and
// the pointer drive, and the box wears its focus ring. A double-click puts the value back to zero.
import { useEffect, useId, useState, type ReactNode } from "react";

/** The ghosts' opacities, nearest the thumb first. */
const GHOST_OPACITY = [0.42, 0.28, 0.16, 0.07] as const;
/** How long the trail stands before it fades (the fade itself is the ghosts' CSS transition). */
const TRAIL_MS = 220;
/** The narrowest step between two ghosts, in % of the track — a one-notch change still shows. */
const MIN_GAP_PCT = 1.4;

interface Trail {
  /** The value the trail was drawn for. */
  from: number;
  /** The ghosts' places, % of the track. */
  at: number[];
  on: boolean;
}

export function TrailSlider({
  label,
  value,
  min,
  max,
  step,
  text,
  spoken,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  /** The value as it reads in the head. */
  text: ReactNode;
  /** The same for a screen reader. */
  spoken: string;
  onChange: (value: number) => void;
}) {
  const pct = (v: number) => ((v - min) / (max - min)) * 100;
  const id = useId();
  const [trail, setTrail] = useState<Trail>({ from: value, at: [], on: false });
  // A new value — from this slider, a preset, a drag of the frame or איפוס — draws a trail behind
  // it. Derived while rendering (React's "state from a changed prop"), never in an effect.
  if (trail.from !== value) {
    const a = pct(trail.from);
    const b = pct(value);
    const dir = b > a ? 1 : -1;
    const gap = Math.max(Math.abs(b - a) / GHOST_OPACITY.length, MIN_GAP_PCT);
    setTrail({ from: value, at: GHOST_OPACITY.map((_, i) => b - dir * gap * (i + 1)), on: true });
  }
  useEffect(() => {
    if (!trail.on) return;
    const id = setTimeout(() => setTrail((t) => ({ ...t, on: false })), TRAIL_MS);
    return () => clearTimeout(id);
  }, [trail]);

  const p = pct(value);
  const z = pct(Math.min(max, Math.max(min, 0)));
  const zero = value === 0;
  return (
    <div className="flex flex-col gap-1.5">
      <span className="flex items-baseline justify-between text-xs">
        <label htmlFor={id} className="cursor-pointer font-medium text-ink-soft">
          {label}
        </label>
        <span className={"nums transition-colors " + (zero ? "font-medium text-quiet" : "font-semibold text-ink")}>{text}</span>
      </span>
      <div
        dir="ltr"
        className="relative h-[26px] overflow-hidden rounded-sm border border-inset-border bg-[#f8f6fd] transition-colors hover:border-accent-line has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-accent"
      >
        <span aria-hidden className="absolute inset-y-[7px] w-px bg-accent-line opacity-70" style={{ left: `${z}%` }} />
        <span
          aria-hidden
          className="absolute inset-y-0"
          style={{
            left: `${Math.min(p, z)}%`,
            width: `${Math.abs(p - z)}%`,
            background: `linear-gradient(${value >= 0 ? "90deg" : "270deg"}, color-mix(in srgb, var(--color-accent-wash) 0%, transparent), color-mix(in srgb, var(--color-accent-line) 90%, transparent))`,
          }}
        />
        {trail.at.map((x, i) => (
          <span
            key={i}
            aria-hidden
            // Shown at once, faded on the way out only — a fade IN would hide the trail as it is drawn.
            className={"absolute inset-y-1 -ml-[1.5px] w-[3px] rounded-[2px] bg-accent " + (trail.on ? "" : "transition-opacity duration-[280ms] ease-out")}
            style={{ left: `${Math.min(100, Math.max(0, x))}%`, opacity: trail.on ? GHOST_OPACITY[i] : 0 }}
          />
        ))}
        <span aria-hidden className="absolute inset-y-[3px] -ml-[1.5px] w-[3px] rounded-[2px] bg-accent shadow-[0_0_0_2px_rgb(255_255_255/0.85)]" style={{ left: `${p}%` }} />
        <input
          id={id}
          type="range"
          dir="ltr"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-label={`${label} — כמה המצלמה זזה עד הסוף`}
          aria-valuetext={spoken}
          onChange={(e) => onChange(Number(e.target.value))}
          onDoubleClick={() => onChange(0)}
          className="absolute inset-0 m-0 h-full w-full cursor-ew-resize appearance-none opacity-0 focus-visible:outline-none [&::-moz-range-thumb]:h-[26px] [&::-moz-range-thumb]:w-[3px] [&::-moz-range-thumb]:border-0 [&::-webkit-slider-thumb]:h-[26px] [&::-webkit-slider-thumb]:w-[3px] [&::-webkit-slider-thumb]:appearance-none"
        />
      </div>
    </div>
  );
}

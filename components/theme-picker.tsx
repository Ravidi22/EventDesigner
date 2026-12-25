"use client";

import { useId, type KeyboardEvent } from "react";
import { Check } from "lucide-react";
import { setThemeChoice, themeOf, useThemeChoice, type Theme, type ThemeChoice } from "@/lib/theme/theme";
import { useMounted } from "@/lib/use-mounted";

const CHOICES: ThemeChoice[] = ["light", "dark", "system"];

const WORDS: Record<ThemeChoice, { label: string; hint: string }> = {
  light: { label: "יום", hint: "מצב בהיר" },
  dark: { label: "ערב", hint: "מצב כהה" },
  system: { label: "לפי המכשיר", hint: "מתחלף יחד עם המחשב או הטלפון" },
};

/** The room's lights, chosen by LOOKING at them: the same hall by day and in the evening, each drawn
 *  in its own theme (a light island and a dark one side by side), and under them the third choice —
 *  whatever the device says. On /welcome's last step and in /settings › פרופיל וכניסה.
 *
 *  A press turns the lights at once, from the picture that was pressed (lib/theme). One radiogroup:
 *  arrows move in reading order (← is the next in Hebrew) and choose as they go. */
export function ThemePicker({ labelledBy, label }: { labelledBy?: string; label?: string }) {
  const stored = useThemeChoice();
  // The server cannot know the choice; until the browser says, nothing is marked — never the wrong one.
  const mounted = useMounted();
  const choice = mounted ? stored : null;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === "ArrowDown" || e.key === "ArrowLeft" ? 1 : e.key === "ArrowUp" || e.key === "ArrowRight" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const at = CHOICES.indexOf(stored);
    const next = CHOICES[(at + step + CHOICES.length) % CHOICES.length];
    const button = e.currentTarget.querySelector<HTMLElement>(`[data-choice="${next}"]`);
    button?.focus();
    setThemeChoice(next, button);
  };

  const radio = (c: ThemeChoice) => ({
    type: "button" as const,
    role: "radio",
    "data-choice": c,
    "aria-checked": choice === c,
    tabIndex: (choice ?? "light") === c ? 0 : -1,
    onClick: (e: { currentTarget: Element }) => setThemeChoice(c, e.currentTarget),
  });
  const frame = (c: ThemeChoice) =>
    choice === c ? "border-ink" : "border-border hover:border-control-line-hover";

  return (
    <div role="radiogroup" aria-labelledby={labelledBy} aria-label={label} onKeyDown={onKeyDown} className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        {(["light", "dark"] as const).map((c) => (
          <button key={c} {...radio(c)} className={`press overflow-hidden rounded-md border-[1.5px] text-start transition-colors ${frame(c)}`}>
            <HallByLight theme={c} />
            <span className="flex items-center justify-between gap-2 px-3 py-2.5">
              <span className="min-w-0">
                <span className="block text-[15px] leading-snug font-bold text-ink">{WORDS[c].label}</span>
                <span className="block text-[13px] text-ink-soft">{WORDS[c].hint}</span>
              </span>
              <Mark on={choice === c} />
            </span>
          </button>
        ))}
      </div>
      <button {...radio("system")} className={`press flex items-center justify-between gap-3 rounded-md border-[1.5px] px-3 py-2.5 text-start transition-colors ${frame("system")}`}>
        <span className="min-w-0">
          <span className="block text-[15px] leading-snug font-bold text-ink">{WORDS.system.label}</span>
          <span className="block text-[13px] text-ink-soft">
            {WORDS.system.hint}
            {mounted && `. עכשיו: ${WORDS[themeOf("system")].label}`}
          </span>
        </span>
        <Mark on={choice === "system"} />
      </button>
    </div>
  );
}

/** The chosen one's mark: an ink disc with a tick, a bare ring otherwise. */
function Mark({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors ${on ? "border-ink bg-ink text-canvas" : "border-control-line"}`}
    >
      {on && <Check className="h-3 w-3" strokeWidth={3} />}
    </span>
  );
}

const TABLES: [number, number][] = [
  [34, 34],
  [34, 70],
  [66, 52],
  [126, 34],
  [126, 70],
  [94, 52],
];

/** One small hall, by day or in the evening. `data-theme` makes it an island of its own theme, so the
 *  picture is the theme rather than a drawing of it; the evening's has its string of lights on. */
function HallByLight({ theme }: { theme: Theme }) {
  const id = useId();
  return (
    <span data-theme={theme} className="block bg-tray p-2.5" aria-hidden>
      <svg viewBox="0 0 160 104" className="block w-full">
        <rect x={4} y={4} width={152} height={96} rx={2} fill="var(--color-canvas)" stroke="var(--color-ink)" strokeWidth={1.6} />
        <rect x={60} y={9} width={40} height={13} fill="var(--color-tray)" stroke="var(--color-ink)" strokeWidth={0.8} />
        <defs>
          <linearGradient id={`${id}-sun`} gradientUnits="userSpaceOnUse" x1={155} y1={0} x2={40} y2={0}>
            <stop offset={0} stopColor="var(--color-gold)" stopOpacity={0.5} />
            <stop offset={1} stopColor="var(--color-gold)" stopOpacity={0} />
          </linearGradient>
          <radialGradient id={`${id}-glow`}>
            <stop offset={0} stopColor="var(--color-gold)" stopOpacity={0.32} />
            <stop offset={1} stopColor="var(--color-gold)" stopOpacity={0} />
          </radialGradient>
        </defs>
        {theme === "light" ? (
          // Day: the sun through the hall's windows, laid across the floor.
          <g fill={`url(#${id}-sun)`}>
            {[18, 46, 74].map((y) => (
              <path key={y} d={`M155,${y - 8} V${y + 8} L40,${y + 24} V${y + 8} Z`} />
            ))}
          </g>
        ) : (
          <g>
            <ellipse cx={80} cy={56} rx={75} ry={43} fill={`url(#${id}-glow)`} />
            {[30, 78].map((y) => (
              <g key={y}>
                <path d={`M5,${y} Q80,${y + 16} 155,${y}`} fill="none" stroke="var(--color-faint)" strokeWidth={0.6} />
                {[1, 2, 3, 4, 5, 6, 7].map((i) => {
                  const u = i / 8;
                  return <circle key={i} cx={5 + 150 * u} cy={y + 32 * u * (1 - u)} r={1.7} fill="var(--color-gold)" />;
                })}
              </g>
            ))}
          </g>
        )}
        {TABLES.map(([x, y]) => (
          <g key={`${x}-${y}`}>
            {[0, 1, 2, 3, 4, 5].map((k) => (
              <circle key={k} cx={+(x + 11.5 * Math.cos((k * Math.PI) / 3)).toFixed(2)} cy={+(y + 11.5 * Math.sin((k * Math.PI) / 3)).toFixed(2)} r={1.6} fill="var(--color-ink-soft)" />
            ))}
            <circle cx={x} cy={y} r={8} fill="var(--color-surface)" stroke="var(--color-ink)" strokeWidth={0.8} />
            <circle cx={x} cy={y} r={2} fill="var(--color-accent)" />
          </g>
        ))}
      </svg>
    </span>
  );
}

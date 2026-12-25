"use client";

import { Moon, Sun } from "lucide-react";
import { setThemeChoice, useTheme } from "@/lib/theme/theme";

/** Turns the lights: paper ↔ ink. One press flips to the other theme and keeps it on this device;
 *  "follow the device" is the third choice, in /settings and on /welcome (ThemePicker). Round,
 *  because it is an action (DESIGN.md: 999 is for actions).
 *
 *  Both marks are drawn and CSS shows the one that applies (`.theme-mark-*`): chosen in render, a
 *  dark page would show the moon until it hydrated. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const theme = useTheme();
  const next = theme === "dark" ? "light" : "dark";
  const label = next === "dark" ? "מצב כהה" : "מצב בהיר";
  return (
    <button
      type="button"
      onClick={(e) => setThemeChoice(next, e.currentTarget)}
      title={label}
      aria-label={label}
      className={`press grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-tray hover:text-ink ${className}`}
    >
      <Sun className="theme-mark theme-mark-sun h-[18px] w-[18px]" strokeWidth={1.4} aria-hidden />
      <Moon className="theme-mark theme-mark-moon h-[18px] w-[18px]" strokeWidth={1.4} aria-hidden />
    </button>
  );
}

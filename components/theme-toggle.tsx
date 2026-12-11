"use client";

import { Moon, Sun } from "lucide-react";
import { setThemeChoice, useTheme } from "@/lib/theme/theme";

/** Turns the lights: paper ↔ ink. One press flips to the other theme and keeps it on this device;
 *  "follow the device" is the third choice, in /settings (ThemeField). Round, because it is an
 *  action (DESIGN.md: 999 is for actions). */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const theme = useTheme();
  const next = theme === "dark" ? "light" : "dark";
  const label = next === "dark" ? "מצב כהה" : "מצב בהיר";
  return (
    <button
      type="button"
      onClick={() => setThemeChoice(next)}
      title={label}
      aria-label={label}
      className={`press flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-tray hover:text-ink ${className}`}
    >
      {theme === "dark" ? (
        <Sun className="h-[18px] w-[18px]" strokeWidth={1.4} />
      ) : (
        <Moon className="h-[18px] w-[18px]" strokeWidth={1.4} />
      )}
    </button>
  );
}

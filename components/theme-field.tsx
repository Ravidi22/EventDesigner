"use client";

import { ThemePicker } from "@/components/theme-picker";
import { fieldLabelClassName } from "@/components/control";

/** The room's lights, as a setting (/settings › פרופיל וכניסה): the same picker /welcome closes on.
 *  Kept on THIS device (lib/theme), so it says so. */
export function ThemeField() {
  return (
    <div>
      <span id="theme-field" className={fieldLabelClassName}>
        מראה
      </span>
      <ThemePicker labelledBy="theme-field" />
      <p className="mt-2 text-caption text-muted">נשמר במכשיר הזה בלבד.</p>
    </div>
  );
}

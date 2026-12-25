"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { Segmented } from "@/components/segmented";
import { setThemeChoice, useThemeChoice, type ThemeChoice } from "@/lib/theme/theme";

/** The room's lights, as a setting (/settings › פרופיל וכניסה): paper, ink, or whatever the device
 *  says. Kept on THIS device (lib/theme), so it says so. */
export function ThemeField() {
  const choice = useThemeChoice();
  return (
    <div className="flex flex-col gap-1.5">
      <Segmented<ThemeChoice>
        label="מראה"
        value={choice}
        onChange={setThemeChoice}
        options={[
          ["light", "בהיר", Sun],
          ["dark", "כהה", Moon],
          ["system", "לפי המכשיר", Monitor],
        ]}
      />
      <p className="text-caption text-muted">נשמר במכשיר הזה בלבד.</p>
    </div>
  );
}

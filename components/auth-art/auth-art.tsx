"use client";

import { useTheme } from "@/lib/theme/theme";
import { HallScene } from "./hall-scene";
import { SketchToEvent } from "./sketch-to-event";

/** The account screens' drawing, by the room's lights (Ravid's pick, 2026-12-09): on paper, board
 *  1b — the pencil sketch with the event wiped in over it; in the dark, board 2b — the live hall
 *  that draws itself, fills in and stands up in 3D. Both tell the product's story — sketch → plan →
 *  space — and neither decorates. */
export function AuthArt() {
  const theme = useTheme();
  if (theme === "dark") {
    return (
      <div className="relative h-full overflow-hidden rounded-md">
        <HallScene theme="dark" />
      </div>
    );
  }
  return <SketchToEvent />;
}

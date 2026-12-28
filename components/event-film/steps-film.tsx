"use client";

import { useCallback, useRef } from "react";
import { levelBefore, type Level } from "@/lib/event-film/rotation";
import { levelSeen, rememberLevel } from "@/lib/event-film/seen";
import type { Director } from "./director";
import { EVENTS } from "./events";
import { FilmCanvas } from "./film-canvas";

/** The first steps' hall (components/first-steps.tsx): a drawing until something is done, then its cloth, its
 *  tables and flowers, its lights. What was done since this device last looked is watched arriving; opened
 *  again with nothing new, it simply stands there. */
export function StepsFilm({ level, className }: { level: Level; className?: string }) {
  const from = useRef<{ level: Level; fresh: boolean } | null>(null);
  const direct = useCallback(
    (director: Director) => {
      const stored = levelSeen();
      from.current ??= { level: levelBefore(stored, level), fresh: stored === null };
      void director.level(EVENTS[0], from.current.level, level, from.current.fresh).then((playing) => {
        if (playing) rememberLevel(level);
      });
    },
    [level],
  );
  return <FilmCanvas direct={direct} className={className} />;
}

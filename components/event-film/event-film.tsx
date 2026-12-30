"use client";

import { useCallback, useRef, type RefObject } from "react";
import { eventFor, openingFor } from "@/lib/event-film/rotation";
import { countVisit, filmsSeen, rememberFilm } from "@/lib/event-film/seen";
import type { Director, SceneName } from "./director";
import { EVENTS } from "./events";
import type { FilmEvent } from "./events/types";
import { FilmCanvas } from "./film-canvas";

/** An event being made, behind an account screen: the drawing in gold thread, the cloth arriving along its own
 *  folds, the lights rising. Whole on a device's first visit, the lights alone after it.
 *
 *  A new `scene` arrives over the one that is up (/welcome's three businesses). */
export function EventFilm({
  scene,
  lightsOnly = false,
  warm,
  beside,
  className,
}: {
  scene: SceneName;
  /** A screen passed on the way somewhere (a code, a new password) is not the place for a film. */
  lightsOnly?: boolean;
  /** Scenes this screen may turn to. */
  warm?: readonly SceneName[];
  beside?: RefObject<HTMLElement | null>;
  className?: string;
}) {
  // One event for as long as the screen is open.
  const event = useRef<FilmEvent | null>(null);
  const direct = useCallback(
    (director: Director) => {
      event.current ??= EVENTS[eventFor(countVisit(scene), EVENTS.length)];
      const shown = event.current;
      const opening = lightsOnly ? "lights" : openingFor(filmsSeen(), shown.id, scene);
      void director.scene(shown, scene, opening).then((playing) => {
        if (!playing) return;
        // Remembered as it begins, not as it ends: someone whose browser fills the password in is gone in
        // three seconds, and would otherwise meet the same opening every morning.
        if (!lightsOnly) {
          rememberFilm(shown.id, scene);
          // The dive ends in the hall: /welcome, next, does not draw it again from nothing.
          if (scene === "dive") rememberFilm(shown.id, "hall");
        }
        if (warm) director.warm(shown, warm.filter((name) => name !== scene));
      });
    },
    [scene, lightsOnly, warm],
  );
  return <FilmCanvas direct={direct} beside={beside} className={className} />;
}

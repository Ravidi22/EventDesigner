import { HallScene } from "./hall-scene";
import { SketchToEvent } from "./sketch-to-event";

/** The LANDING page's drawing (the account screens play the event films, components/event-film, since
 *  2026-12-26), by the room's lights (Ravid's pick, 2026-12-09): on paper, board
 *  1b — the pencil sketch with the event wiped in over it; in the dark, board 2b — the live hall
 *  that draws itself, fills in and stands up in 3D. Both tell the product's story — sketch → plan →
 *  space — and neither decorates.
 *
 *  Both are rendered and CSS shows the one the lights call for (`.theme-light-only` /
 *  `.theme-dark-only`, app/globals.css): the head script sets `data-theme` on <html> before the
 *  first paint, so a dark visitor never sees the paper board flash first. Choosing in render
 *  (useTheme) could not do that — the server has no theme ("system" lives in the device), and
 *  reading the cookie there would make these static pages dynamic. The hidden hall costs nothing:
 *  its animation loop sleeps while it is not on screen (hall-scene.tsx), and the hidden sketch's
 *  CSS animations do not run under display:none. */
export function AuthArt() {
  return (
    <>
      <div className="theme-light-only h-full">
        <SketchToEvent />
      </div>
      <div className="theme-dark-only relative h-full overflow-hidden rounded-lg">
        <HallScene theme="dark" />
      </div>
    </>
  );
}

"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { createDirector, type Director } from "./director";
import { EVENTS } from "./events";

/** The box a film plays in: its bare ground until the first picture arrives, the canvas over it, and the
 *  finished photograph where WebGL is missing or gave up. Decoration, always: nothing in it is ever the only
 *  place something is said. */
export function FilmCanvas({
  direct,
  beside,
  className,
}: {
  /** Tells the director what to show; runs again whenever it changes identity. */
  direct: (director: Director) => void;
  /** The card that stands over part of the picture. */
  beside?: RefObject<HTMLElement | null>;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const director = useRef<Director | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!canvas.current) return;
    const made = createDirector(canvas.current, { beside: () => beside?.current ?? null, onFail: () => setFailed(true) });
    director.current = made;
    // Asked once the canvas exists; a browser without WebGL2 says so here and nowhere earlier.
    if (!made) queueMicrotask(() => setFailed(true));
    return () => {
      made?.dispose();
      director.current = null;
    };
  }, [beside]);

  useEffect(() => {
    if (director.current) direct(director.current);
  }, [direct]);

  return (
    <div aria-hidden className={`film-ground pointer-events-none overflow-hidden print:hidden ${className ?? ""}`}>
      {failed ? (
        <>
          <div className="theme-light-only h-full w-full bg-cover bg-center" style={{ backgroundImage: `url(${EVENTS[0].hall.photo[1].src})` }} />
          <div className="theme-dark-only h-full w-full bg-cover bg-center" style={{ backgroundImage: `url(${(EVENTS[0].hall.night ?? EVENTS[0].hall.photo)[1].src})` }} />
        </>
      ) : (
        <canvas ref={canvas} className="block h-full w-full opacity-0 transition-opacity duration-500 ease-out" />
      )}
    </div>
  );
}

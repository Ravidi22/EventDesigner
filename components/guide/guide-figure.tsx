"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { guideAllowed, guideMoving, guideOpen, guideRatio, guideStill, type GuideMoment } from "@/lib/guide/guide";

const CALM = "(prefers-reduced-motion: reduce)";
const subscribe = (fn: () => void) => {
  const mq = window.matchMedia(CALM);
  mq.addEventListener("change", fn);
  return () => mq.removeEventListener("change", fn);
};

/** The character, `height` pixels tall, doing one thing. The still picture (under 10 KB) is there at once; the
 *  moving one takes its place when it has arrived, and never for a person who asked for less motion.
 *
 *  `fallback` is what the screen shows without a guide: switched off, on a client's page, or its picture
 *  missing. It is decoration: the words beside it say everything, so it has no name for a screen reader. */
export function GuideFigure({ moment, height, fallback = null, className = "" }: { moment: GuideMoment; height: number; fallback?: ReactNode; className?: string }) {
  const pathname = usePathname() ?? "";
  const calm = useSyncExternalStore(subscribe, () => window.matchMedia(CALM).matches, () => true);
  const [failed, setFailed] = useState<GuideMoment | null>(null);
  const [moving, setMoving] = useState<GuideMoment | null>(null);
  if (!guideOpen() || !guideAllowed(pathname) || failed === moment) return fallback;
  const box = "absolute inset-0 h-full w-full";
  return (
    <span aria-hidden className={"pointer-events-none relative block shrink-0 select-none " + className} style={{ height, width: height * guideRatio(moment) }}>
      {/* Plain images: made at their own size, and a moving one is not for the image optimiser. */}
      {moving !== moment || calm ? (
        // eslint-disable-next-line @next/next/no-img-element -- see above
        <img
          key={moment}
          // A picture that failed before React was listening (the server's HTML, then hydration).
          ref={(img) => {
            if (img?.complete && img.naturalWidth === 0) setFailed(moment);
          }}
          src={guideStill(moment)}
          alt=""
          draggable={false}
          onError={() => setFailed(moment)}
          className={box}
        />
      ) : null}
      {!calm && (
        // eslint-disable-next-line @next/next/no-img-element -- see above
        <img
          key={moment + "-moving"}
          ref={(img) => {
            if (img?.complete && img.naturalWidth > 0) setMoving(moment);
          }}
          src={guideMoving(moment)}
          alt=""
          draggable={false}
          onLoad={() => setMoving(moment)}
          className={box + (moving === moment ? "" : " opacity-0")}
        />
      )}
    </span>
  );
}

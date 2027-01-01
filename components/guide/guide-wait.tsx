"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { GUIDE_WAIT_MS, guideOpen } from "@/lib/guide/guide";
import { GuideFigure } from "./guide-figure";

// The 3D room's wait, with the character walking across it. Only a screen that says so has it (GuideWaits,
// around /scene): the same viewer stands in small cards, on the home page and on a client's link, where the
// wait stays the quiet line it was.
//
// The wait is several components one after another (the plane, the chunk's skeleton, the shaders), so the
// clock is the module's: a piece that takes over goes on, it does not start the second again.

const Waits = createContext(false);
export const GuideWaits = ({ children }: { children: ReactNode }) => <Waits.Provider value={guideOpen()}>{children}</Waits.Provider>;

let since = 0;
let left = 0;

/** What `children` says while it is short; the character once it is long. */
export function GuideWait({ children = null }: { children?: ReactNode }) {
  const on = useContext(Waits);
  return on ? <Walking>{children}</Walking> : children;
}

function Walking({ children }: { children: ReactNode }) {
  const [long, setLong] = useState(false);
  useEffect(() => {
    const now = Date.now();
    if (now - left > 400) since = now;
    const t = setTimeout(() => setLong(true), Math.max(0, since + GUIDE_WAIT_MS - now));
    return () => {
      clearTimeout(t);
      left = Date.now();
    };
  }, []);
  if (!long) return children;
  return (
    <div dir="rtl" role="status" className="absolute inset-0 flex flex-col items-center justify-center bg-inset px-6 text-center">
      <GuideFigure moment="walk" height={220} className="max-w-full" />
      <p className="text-body font-bold text-ink">מקימים את האולם…</p>
      <span aria-hidden className="guide-bar mt-3" />
    </div>
  );
}

"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { GUIDE_FEET } from "@/lib/guide/guide";
import { GuideFigure } from "./guide-figure";

const subscribe = (fn: () => void) => {
  window.addEventListener("online", fn);
  window.addEventListener("offline", fn);
  return () => {
    window.removeEventListener("online", fn);
    window.removeEventListener("offline", fn);
  };
};

const HEIGHT = 130;

/** No connection: a small card at the bottom LEFT (Alik, 2027-01-01), which is the end side in Hebrew. It
 *  takes no focus and covers no button of the phone's bar, and leaves by itself when the connection is back.
 *
 *  ITS PICTURE CANNOT BE FETCHED WHEN IT IS NEEDED, so the card stands ready, unseen, from a few seconds after
 *  the page has settled. */
export function GuideOffline() {
  const offline = useSyncExternalStore(subscribe, () => !navigator.onLine, () => false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 4000);
    return () => clearTimeout(t);
  }, []);
  return (
    <div role="status" aria-live="polite" className="no-print pointer-events-none fixed bottom-6 end-6 z-50 max-md:bottom-[calc(5.25rem+env(safe-area-inset-bottom))] max-md:end-3">
      {(offline || ready) && (
        <div className={"flex flex-col items-end " + (offline ? "guide-in" : "invisible")}>
          <GuideFigure moment="sleep" height={HEIGHT} className="relative z-10 me-4" />
          <div className="w-[300px] max-w-[calc(100vw-1.5rem)] rounded-lg bg-surface px-6 py-4 shadow-dialog" style={{ marginTop: -HEIGHT * GUIDE_FEET }}>
            {/* Words only while it is so: a live region reads what arrives in it. */}
            {offline && (
              <>
                <p className="text-base font-extrabold text-ink">אין חיבור לאינטרנט</p>
                <p className="mt-0.5 text-sm text-ink-soft">נמשיך כשהחיבור יחזור.</p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

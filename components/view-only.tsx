"use client";
// An Eve operator's read-only view of a business (EVE-41): the context a screen asks whether this page
// is one. Kept apart from the band (./view-as-band.tsx) so the shared pieces that ask (the settings
// SavedFlag, the canvas SavePill) pull nothing of the admin console into every bundle.
//
// The database is what makes the view read-only (lib/db/read-only.ts, marked by currentSession()).
// This only spares a screen from trying: `useViewOnly()` tells a screen that saves by itself to skip
// the write, and its flag to say "צפייה בלבד" rather than "נשמר"; and an action a screen forgot to
// hold back still fails in Postgres, and its unhandled failure shows the same toast.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { VIEW_ONLY } from "@/lib/admin/rules";

type ViewOnly = { active: boolean; refused: () => void };
const ViewOnlyContext = createContext<ViewOnly>({ active: false, refused: () => {} });

/** `active` while this page is an operator's view; `refused()` shows "השינוי לא נשמר. זו צפייה בלבד.". */
export function useViewOnly(): ViewOnly {
  return useContext(ViewOnlyContext);
}

/** The view's context and its toast. With `viewing` null it passes its children through untouched. */
export function ViewOnlyProvider({ viewing, children }: { viewing: boolean; children: ReactNode }) {
  const [toast, setToast] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const refused = useCallback(() => {
    setToast(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(false), 4000);
  }, []);
  // An action the screen did not hold back: Postgres refused it, and the screen may not have caught it.
  useEffect(() => {
    if (!viewing) return;
    const onRejection = () => refused();
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("unhandledrejection", onRejection);
      clearTimeout(timer.current);
    };
  }, [viewing, refused]);
  const value = useMemo(() => ({ active: viewing, refused }), [viewing, refused]);
  return (
    <ViewOnlyContext.Provider value={value}>
      {children}
      {viewing && (
        <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 z-50 max-md:bottom-[calc(5.25rem+env(safe-area-inset-bottom))] flex justify-center">
          {toast && <p className="rounded-pill bg-ink px-5 py-2.5 text-sm font-semibold text-surface shadow-floating">{VIEW_ONLY}</p>}
        </div>
      )}
    </ViewOnlyContext.Provider>
  );
}

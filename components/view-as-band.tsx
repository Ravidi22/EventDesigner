"use client";
// While an Eve operator views a business (EVE-41, the ViewAs board): a dark band across the top of the
// app, "צפייה בלבד · <business>", the minutes left and "יציאה מצפייה". At 0 it ends the view itself.
//
// The band only SAYS it. What makes the view read-only is the database (lib/db/read-only.ts, marked by
// currentSession()); this file adds the courtesy of not trying: `useViewOnly()` tells a screen that
// saves by itself (the studio's autosave) to skip the write and show the toast instead, and an action
// a screen forgot to hold back still fails in Postgres, and its unhandled failure shows the same toast.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { Eye } from "lucide-react";
import { endView } from "@/lib/admin/actions";
import { minutesLeft, VIEW_ONLY } from "@/lib/admin/rules";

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
        <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center">
          {toast && <p className="rounded-pill bg-ink px-5 py-2.5 text-sm font-semibold text-surface shadow-floating">{VIEW_ONLY}</p>}
        </div>
      )}
    </ViewOnlyContext.Provider>
  );
}

export function ViewAsBand({ orgName, endsAt }: { orgName: string; endsAt: string }) {
  const [left, setLeft] = useState(() => minutesLeft(endsAt));
  const [leaving, startLeaving] = useTransition();
  const ended = useRef(false);
  const leave = useCallback(() => {
    if (ended.current) return;
    ended.current = true;
    startLeaving(async () => {
      await endView();
    });
  }, []);
  useEffect(() => {
    const tick = () => {
      const now = minutesLeft(endsAt);
      setLeft(now);
      if (now === 0) leave();
    };
    const id = setInterval(tick, 15_000);
    return () => clearInterval(id);
  }, [endsAt, leave]);

  return (
    <section aria-label="צפייה בלבד" className="no-print flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 bg-ink px-6 py-2.5 text-surface">
      <Eye className="h-[18px] w-[18px] shrink-0 text-gold" strokeWidth={1.6} aria-hidden />
      <p className="text-sm font-bold">צפייה בלבד · {orgName}</p>
      <p className="text-[13px] text-faint">כל שינוי חסום, ושום דבר לא נשלח. הצפייה נרשמת ביומן הפעולות של העסק.</p>
      <span className="flex-1" />
      <p className="nums text-[13px] text-faint">{left > 0 ? (left === 1 ? "נותרה דקה אחת" : `נותרו ${left} דק׳`) : "הצפייה הסתיימה"}</p>
      <button
        type="button"
        onClick={leave}
        disabled={leaving}
        className="rounded-pill border border-faint/60 px-4 py-1.5 text-[13px] font-bold text-surface transition-colors hover:bg-surface/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:opacity-50"
      >
        יציאה מצפייה
      </button>
    </section>
  );
}

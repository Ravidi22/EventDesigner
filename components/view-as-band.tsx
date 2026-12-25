"use client";
// While an Eve operator views a business (EVE-41, the ViewAs board): a dark band across the top of the
// app, "צפייה בלבד · <business>", the minutes left and "יציאה מצפייה". At 0 it ends the view itself.
//
// The band only SAYS it. What makes the view read-only is the database (lib/db/read-only.ts, marked by
// currentSession()); what spares a screen from trying is ./view-only.tsx.
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Eye } from "lucide-react";
import { endView } from "@/lib/admin/actions";
import { minutesLeft } from "@/lib/admin/rules";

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

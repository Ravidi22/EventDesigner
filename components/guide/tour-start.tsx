"use client";

import { useEffect } from "react";
import { Button } from "@/components/button";
import { usePref } from "@/components/use-pref";
import { guideOpen } from "@/lib/guide/guide";
import { requestTour } from "@/lib/guide/bus";
import { mayLeave } from "@/lib/ui/leave-guard";

/** Whether this device was offered the tour. Per device, like the event films: nothing the studio has to keep. */
export const useTourSeen = () => usePref("guide-tour", "new", ["new", "seen"]);

/** On the home of a studio that has done nothing yet: the tour opens by itself, once on a device. */
export function TourWelcome() {
  const [seen] = useTourSeen();
  const fresh = guideOpen() && seen === "new";
  useEffect(() => {
    if (!fresh) return;
    // After the shell's own effect is listening, and after the page has been seen for a moment.
    const t = setTimeout(requestTour, 700);
    return () => clearTimeout(t);
  }, [fresh]);
  return null;
}

/** The settings' help: again, whenever they like. */
export function TourButton() {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <p className="min-w-0 flex-1 basis-64 text-[13px] leading-normal text-ink-soft">מאולם ריק ועד הצעת מחיר, על האירוע לדוגמה. שום דבר שלכם לא משתנה.</p>
      <Button size="sm" variant="outline" onClick={() => mayLeave() && requestTour()}>
        לסיור
      </Button>
    </div>
  );
}

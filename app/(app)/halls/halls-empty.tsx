"use client";

import { useState } from "react";
import { Building2, RotateCw } from "lucide-react";
import { Button } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { useVenues } from "@/lib/venues/use-venues";

/** /halls for a business with no property. There is nothing to save a wall TO, so there is no plane to
 *  draw on either: an editable grid here kept a "נשמר" pill up while every stroke was thrown away.
 *  Adding the property opens it (setActiveVenueId, which the screen listens for), pencil in hand. */
export function HallsEmpty({ failed }: { failed: boolean }) {
  const { add } = useVenues();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const open = async () => {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      await add();
    } catch {
      setError(true);
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-1 items-center justify-center">
      {failed ? (
        <EmptyState
          icon={Building2}
          title="לא ניתן לטעון את המתחמים"
          body="התוכניות עצמן שמורות. טעינה מחדש של הדף בדרך כלל פותרת את זה."
          action={
            <Button variant="outline" onClick={() => location.reload()}>
              <RotateCw className="h-4 w-4" strokeWidth={1.6} />
              טעינה מחדש
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon={Building2}
          title="כאן מציירים את האולם הראשון"
          body="קירות, פתחים ואזורים, במידות אמיתיות. מציירים פעם אחת, וכל אירוע במקום הזה מתחיל מהתוכנית."
          action={
            <>
              <Button onClick={open} aria-busy={busy}>
                {busy ? "פותחים…" : "הוספת מתחם ראשון"}
              </Button>
              <p role="status" className="mt-3 min-h-5 text-[13px] text-alert-ink">
                {error && "המתחם לא נוסף. נסו שוב."}
              </p>
            </>
          }
        />
      )}
    </div>
  );
}

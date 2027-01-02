"use client";

import { useState } from "react";
import { Building2 } from "lucide-react";
import { Button } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { useVenues } from "@/lib/venues/use-venues";

// /halls with no venue at all: a studio's first visit. It used to open the whole editor over a blank
// plan with a "נשמר" chip, and nothing drawn there was saved, because there was no venue to save it to.
export function FirstVenue() {
  const { add } = useVenues();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <div className="flex h-full w-full items-center justify-center overflow-auto">
      <EmptyState
        icon={Building2}
        guide="plan"
        title="האולם הראשון שלכם"
        body={
          <>
            משרטטים את הקירות והפתחים פעם אחת, וכל אירוע באולם הזה נפתח על התוכנית שלו.
            <span className="mt-2 block">
              האולם כבר ב־Eve? פותחים את בורר האולמות שבראש התפריט, ובוחרים ״מתחם קיים מהמאגר״.
            </span>
          </>
        }
        action={
          <>
            <Button
              disabled={busy}
              onClick={() => {
                setBusy(true);
                setFailed(false);
                // The new venue becomes the active one, and this screen is listening (onActiveVenueChange).
                add().catch(() => {
                  setBusy(false);
                  setFailed(true);
                });
              }}
            >
              {busy ? "פותח…" : "שרטוט אולם חדש"}
            </Button>
            {failed && (
              <p role="alert" className="mt-3 text-[13px] text-alert-ink">
                לא ניתן להוסיף אולם כרגע. נסו שוב.
              </p>
            )}
          </>
        }
      />
    </div>
  );
}

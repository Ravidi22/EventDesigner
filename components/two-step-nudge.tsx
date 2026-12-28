"use client";

import { useState } from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { Button, buttonClass } from "./button";
import { useMounted } from "@/lib/use-mounted";
import { dismissTwoStepNudge, twoStepNudgeDismissed } from "@/lib/auth/nudge-storage";

// The owner's reminder on the dashboard (EVE-49, spec §5.10): their account opens the billing
// documents and every client's details, and it is protected by a password alone. Rendered by the page
// only for an owner without two-step, and (EVE-209) only once the business has a real event: on day one
// there is nothing in the account to protect, and two "do this" boxes stacked was the complaint
// (`nudgeWaits`, lib/onboarding/steps.ts). "לא עכשיו" puts it away on this device (B6). The settings
// line in החשבון שלי stays whatever is decided here.
//
// A LINE ON THE PAGE, NOT A CARD (EVE-209, DESIGN.md "an alert is ink and a glyph, with one tinted
// button"): the shell's "+ יצירת אירוע חדש" is the screen's one filled control.
export function TwoStepNudge() {
  const mounted = useMounted();
  const [hidden, setHidden] = useState(false);
  // Read after mount: the server cannot know what this browser put away.
  if (!mounted || hidden || twoStepNudgeDismissed()) return null;
  return (
    <div role="status" className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-3">
      {/* The glyph stays beside the words at every width; on a phone the buttons wrap under the words. */}
      <div className="flex min-w-0 flex-1 basis-72 items-start gap-3">
        <ShieldCheck className="mt-0.5 h-[18px] w-[18px] shrink-0 text-ink-soft" strokeWidth={1.75} aria-hidden />
        <div className="min-w-0">
          <p className="text-[15px] leading-snug font-semibold text-ink">החשבון של העסק מוגן בסיסמה בלבד</p>
          <p className="mt-0.5 text-[13px] leading-normal text-ink-soft">
            מסמכי החיוב ופרטי הלקוחות נפתחים מהחשבון הזה. אימות דו־שלבי מוסיף לכניסה קוד מאפליקציה בטלפון.
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1 ps-[30px] md:ps-0">
        <Link href="/settings?setup=two-step#twostep" className={buttonClass("soft", "sm")}>
          הפעלה
        </Link>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            dismissTwoStepNudge();
            setHidden(true);
          }}
        >
          לא עכשיו
        </Button>
      </div>
    </div>
  );
}

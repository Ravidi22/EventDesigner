"use client";

import { useState } from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { Button } from "./button";
import { useMounted } from "@/lib/use-mounted";
import { dismissTwoStepNudge, twoStepNudgeDismissed } from "@/lib/auth/nudge-storage";

// The owner's reminder on the dashboard (EVE-49, spec §5.10): their account opens the billing
// documents and every client's details, and it is protected by a password alone. Rendered by the page
// only for an owner without two-step; "לא עכשיו" puts it away on this device (B6). The settings line
// in החשבון שלי stays whatever is decided here.
export function TwoStepNudge() {
  const mounted = useMounted();
  const [hidden, setHidden] = useState(false);
  // Read after mount: the server cannot know what this browser put away.
  if (!mounted || hidden || twoStepNudgeDismissed()) return null;
  return (
    <div role="status" className="mb-6 flex flex-wrap items-center gap-3.5 rounded-md bg-surface px-[18px] py-3.5 shadow-floating">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-accent-tint text-accent">
        <ShieldCheck className="h-[18px] w-[18px]" strokeWidth={1.75} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold text-ink">החשבון של העסק מוגן בסיסמה בלבד</p>
        <p className="mt-0.5 text-[13px] leading-normal text-ink-soft">
          מסמכי החיוב ופרטי הלקוחות נפתחים מהחשבון הזה. אימות דו־שלבי לוקח דקה, עם אפליקציה בטלפון.
        </p>
      </div>
      <Link
        href="/settings?setup=two-step#twostep"
        className="grad-cta inline-flex h-9 items-center rounded-pill px-4 text-[13px] font-bold text-canvas shadow-cta transition-all hover:brightness-110"
      >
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
  );
}

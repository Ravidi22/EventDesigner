"use client";

import { Download, Share, Smartphone, SquarePlus } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/button";
import { fieldLabelClassName } from "@/components/control";
import { install, useInstallWay } from "@/lib/install/use-install";

/** The three presses on an iPhone or iPad, where a page cannot ask. The names are the ones Apple's Hebrew
 *  shows (support.apple.com/he-il, iphea86e5236); the third line is why it opens signed out: an app on the
 *  home screen keeps its own cookies. */
export function InstallSteps({ className = "" }: { className?: string }) {
  return (
    <div className={"text-sm leading-relaxed text-ink-soft " + className}>
      <ol className="flex flex-col gap-3">
        <Step n={1} icon={<Share className="h-4 w-4" strokeWidth={1.75} aria-hidden />}>
          בדפדפן, לחצו על <b className="font-semibold text-ink">שיתוף</b>. אם הכפתור לא מופיע, הוא בתוך ״תפריט העמוד״.
        </Step>
        <Step n={2} icon={<SquarePlus className="h-4 w-4" strokeWidth={1.75} aria-hidden />}>
          גללו ובחרו <b className="font-semibold text-ink">הוספה למסך הבית</b>.
        </Step>
        <Step n={3}>
          לחצו <b className="font-semibold text-ink">הוסף</b>. אם מופיע ״פתיחה ביישום רשת״, השאירו אותו מופעל.
        </Step>
      </ol>
      <p className="mt-3 text-caption text-muted">בפתיחה הראשונה מהאייקון צריך להיכנס לחשבון שוב.</p>
    </div>
  );
}

function Step({ n, icon, children }: { n: number; icon?: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span aria-hidden className="nums flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-tint text-xs font-semibold text-accent">
        {n}
      </span>
      <span className="min-w-0 flex-1 pt-px">{children}</span>
      {icon && <span className="mt-1 shrink-0 text-accent">{icon}</span>}
    </li>
  );
}

/** Eve on this device's home screen, as a setting beside its lights (/settings › פרופיל וכניסה). Nothing at
 *  all where it is already opened from its icon, or the browser cannot. */
export function InstallField() {
  const way = useInstallWay();
  if (!way) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <span className={fieldLabelClassName}>{way === "computer" ? "Eve כאפליקציה במחשב" : "Eve במסך הבית"}</span>
      {way === "apple" ? (
        <InstallSteps className="rounded-md border border-inset-border bg-inset p-4" />
      ) : (
        <>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void install()}
            icon={way === "computer" ? <Download className="h-4 w-4" strokeWidth={1.75} /> : <Smartphone className="h-4 w-4" strokeWidth={1.75} />}
            className="self-start"
          >
            {way === "computer" ? "התקנה במחשב" : "הוספה למסך הבית"}
          </Button>
          <p className="text-caption text-muted">נפתחת מהאייקון, בחלון משלה.</p>
        </>
      )}
    </div>
  );
}

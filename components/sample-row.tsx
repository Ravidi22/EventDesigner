"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { clearActiveEventId, loadActiveEventId, setActiveEventId } from "@/lib/events/storage";
import { openSample, removeSample } from "@/lib/onboarding/actions";
import { setActiveVenueId } from "@/lib/venues/storage";
import { useVenues } from "@/lib/venues/use-venues";

type Sample = { eventId: string; venueId: string } | null;

// The sample event (EVE-37): open it, and take it away. The first steps' card holds it as a ghost button
// beside its action and a row of its "…" (EVE-209); the settings' help holds it as this one line for as long
// as the studio likes. The first press makes it (lib/onboarding/sample-write.ts), which takes a moment, so
// the button says so. The busy words are plural ("פותחים…"): a singular participle reads as a man.

/** Opening and removing the sample, for whichever surface shows it. `confirm` is the removal's question,
 *  to be put on the page wherever the asking button is. */
export function useSample(sample: Sample) {
  const router = useRouter();
  const { reload } = useVenues();
  const [busy, setBusy] = useState<"open" | "remove" | null>(null);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = async () => {
    setBusy("open");
    setError(null);
    try {
      // Always asked, never opened from `sample` alone: another tab may have removed it since.
      const { eventId, venueId } = await openSample();
      await reload();
      setActiveVenueId(venueId);
      setActiveEventId(eventId);
      router.push("/studio");
    } catch {
      setError("לא ניתן לפתוח את האירוע לדוגמה כרגע. נסו שוב.");
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy("remove");
    setError(null);
    try {
      const result = await removeSample();
      if ("error" in result) setError(result.error);
      if (sample && loadActiveEventId() === sample.eventId) clearActiveEventId();
      await reload();
      router.refresh();
    } catch {
      setError("לא ניתן להסיר את האירוע לדוגמה כרגע. נסו שוב.");
    } finally {
      setBusy(null);
    }
  };

  const confirm = (
    <ConfirmDialog
      open={asking}
      title="להסיר את האירוע לדוגמה?"
      body="האירוע לדוגמה והאולם שלו יימחקו. שום דבר אחר לא משתנה."
      confirmLabel="הסרה"
      confirmIcon={Trash2}
      onConfirm={() => {
        setAsking(false);
        void remove();
      }}
      onClose={() => setAsking(false)}
    />
  );

  return {
    busy,
    error,
    open: () => void open(),
    ask: () => setAsking(true),
    confirm,
    /** The open button's words: it makes the sample, or goes back to it. */
    openLabel: busy === "open" ? "פותחים…" : sample ? "לאירוע לדוגמה" : "פתיחת אירוע לדוגמה",
    removeLabel: busy === "remove" ? "מסירים…" : "הסרת האירוע לדוגמה",
  };
}

/** The settings' help: one sentence and its buttons, once the first steps are done or gone. */
export function SampleRow({ sample }: { sample: Sample }) {
  const s = useSample(sample);
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="min-w-0 flex-1 basis-64 text-[13px] leading-normal text-ink-soft">
          {sample ? "האירוע לדוגמה פתוח בסטודיו, עד שמסירים אותו." : "ערב שלם באולם לדוגמה, עם סקיצה והצעת מחיר. מה שמשנים בו לא נוגע בשום דבר אחר."}
        </p>
        {sample && (
          <Button size="sm" variant="danger" disabled={s.busy !== null} onClick={s.ask}>
            {s.removeLabel}
          </Button>
        )}
        <Button size="sm" variant="outline" disabled={s.busy !== null} onClick={s.open}>
          {s.openLabel}
        </Button>
      </div>
      {s.error && (
        <p role="alert" className="mt-2 text-[13px] text-alert-ink">
          {s.error}
        </p>
      )}
      {s.confirm}
    </>
  );
}

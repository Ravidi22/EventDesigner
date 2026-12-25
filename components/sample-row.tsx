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

// The sample event's one line (EVE-37): open it, and take it away. Under the first steps, and in the settings'
// help for as long as the studio likes. The first press makes it (lib/onboarding/sample-write.ts), which takes a
// moment, so the button says so.
export function SampleRow({ sample }: { sample: { eventId: string; venueId: string } | null }) {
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
      setError("לא ניתן להסיר את הדוגמה כרגע. נסו שוב.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="min-w-0 flex-1 basis-64 text-[13px] leading-normal text-ink-soft">
          {sample
            ? "האירוע לדוגמה מחכה בסטודיו: אולם, גן, שולחנות ערוכים והצעת מחיר. אפשר לשנות בו הכול."
            : "אפשר להתחיל מאירוע מוכן: אולם, גן, שולחנות ערוכים והצעת מחיר. משנים בו הכול, ומסירים בלחיצה."}
        </p>
        {sample && (
          <Button size="sm" variant="danger" disabled={busy !== null} onClick={() => setAsking(true)}>
            {busy === "remove" ? "מסיר…" : "הסרת הדוגמה"}
          </Button>
        )}
        <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void open()}>
          {busy === "open" ? "פותח…" : "פתיחת אירוע לדוגמה"}
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-[13px] text-alert-ink">
          {error}
        </p>
      )}
      <ConfirmDialog
        open={asking}
        title="להסיר את האירוע לדוגמה?"
        body="האירוע, הסקיצה שלו והאולם לדוגמה יימחקו, כולל מה ששיניתם בהם. האירועים והאולמות האחרים שלכם נשארים כמו שהם."
        confirmLabel="הסרה"
        confirmIcon={Trash2}
        onConfirm={() => {
          setAsking(false);
          void remove();
        }}
        onClose={() => setAsking(false)}
      />
    </>
  );
}

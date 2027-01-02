"use client";

import { useEffect, useId, useRef } from "react";
import { Button } from "@/components/button";
import { GUIDE_FEET } from "@/lib/guide/guide";
import { GuideFigure } from "./guide-figure";

const HEIGHT = 170;
const STAYS_MS = 7000;

/** The client said yes: a moment, not a step. It leaves by itself, by Escape, by a press anywhere. */
export function GuideApproved({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    const t = setTimeout(() => d?.close(), STAYS_MS);
    return () => clearTimeout(t);
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={titleId} onClose={onClose} onClick={() => ref.current?.close()} className="modal m-auto max-h-none overflow-visible bg-transparent p-0">
      <div className="flex flex-col items-center">
        <GuideFigure moment="approved" height={HEIGHT} className="relative z-10" />
        <div className="w-[min(92vw,22rem)] rounded-lg bg-surface px-6 py-5 text-center shadow-dialog" style={{ marginTop: -HEIGHT * GUIDE_FEET }}>
          <h2 id={titleId} className="font-display text-h2 text-ink">
            האירוע אושר!
          </h2>
          <p className="mt-1 text-sm text-ink-soft">מכאן: הזמנות מספקים ויום ההקמה.</p>
          <Button size="sm" variant="outline" className="mt-4" onClick={() => ref.current?.close()}>
            ממשיכים
          </Button>
        </div>
      </div>
    </dialog>
  );
}

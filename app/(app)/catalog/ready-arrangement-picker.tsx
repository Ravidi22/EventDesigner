"use client";

import { useMemo } from "react";
import { READY_ARRANGEMENTS, READY_PLACES, readyProduct, type ReadyArrangement } from "@/lib/catalog/ready-arrangements";
import type { Product } from "@/lib/catalog/types";
import { AppearancePreview } from "./appearance-preview";

/** What a new סידור פרחים may start from, by where an event sets it (lib/catalog/ready-arrangements.ts):
 *  each drawn as the plan will draw it, of those that stand where the row stands. A pick fills the draft; everything in it stays the designer's. */
export function ReadyArrangementPicker({ blank, layer, chosen, onPick }: { blank: Product; layer: Product["layer"]; chosen: string | null; onPick: (ready: ReadyArrangement) => void }) {
  // Drawn off an empty row once: typing in the form under it never lays eleven arrangements again.
  const drawn = useMemo(() => {
    let n = 0;
    return new Map(READY_ARRANGEMENTS.map((r) => [r.key, readyProduct(r, blank, () => `ready-${n++}`)]));
  }, [blank]);
  const shown = READY_ARRANGEMENTS.filter((r) => r.layer === layer);
  return (
    <div className="space-y-4">
      <p className="text-xs leading-relaxed text-muted">בחירה ממלאת את השם, הגודל, הפרחים והגוונים. אפשר לשנות הכול אחר כך.</p>
      {READY_PLACES.filter((place) => shown.some((r) => r.place === place.id)).map((place) => (
        <div key={place.id} role="group" aria-label={place.label} className="space-y-2">
          <div className="text-xs font-semibold text-ink-soft">{place.label}</div>
          <div className="grid grid-cols-2 gap-2">
            {shown.filter((r) => r.place === place.id).map((r) => (
              <button
                key={r.key}
                type="button"
                aria-pressed={chosen === r.key}
                onClick={() => onPick(r)}
                className={`flex flex-col gap-1.5 rounded-md border p-2.5 text-start transition-colors ${
                  chosen === r.key ? "border-accent-line bg-accent-wash text-accent-deep" : "border-inset-border bg-inset text-ink hover:border-accent-line hover:bg-accent-tint"
                }`}
              >
                <span aria-hidden className="plan-ground block h-20 w-full overflow-hidden rounded-sm">
                  <AppearancePreview product={drawn.get(r.key)!} className="h-full w-full p-2" />
                </span>
                <span className="text-[13px] font-semibold leading-snug">{r.name}</span>
                <span className="text-xs leading-snug text-muted">{r.hint}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

"use client";

import type { Variant } from "@/lib/catalog/types";
import { segmentClass, segmentFrameClass } from "@/components/segmented";
import { Swatch } from "@/components/swatch-field";

/** The item editor's header switch: which SHADE is being looked at — "כל הגוונים" (the row, what
 *  every shade shares) or one shade, drawn in its swatch with its name. A dot marks a shade whose
 *  finishes differ from the row's (lib/catalog/finish-edit.ts shadesThatDiffer). Drawn only when
 *  there is a choice to make: two live shades or more. */
export function ShadeSwitcher({
  shades,
  value,
  differs,
  onChange,
}: {
  /** The LIVE shades (none archived). */
  shades: readonly Variant[];
  /** The shade looked at; null = כל הגוונים. */
  value: string | null;
  differs: ReadonlySet<string>;
  onChange: (id: string | null) => void;
}) {
  if (shades.length < 2) return null;
  const on = shades.some((v) => v.id === value) ? value : null;
  return (
    <div role="radiogroup" aria-label="גוון בעריכה" className={segmentFrameClass(true) + " min-w-0 overflow-x-auto"}>
      <button type="button" role="radio" aria-checked={on === null} onClick={() => onChange(null)} className={segmentClass(on === null, true)}>
        כל הגוונים
      </button>
      {shades.map((v) => (
        <button key={v.id} type="button" role="radio" aria-checked={on === v.id} onClick={() => onChange(v.id)} className={segmentClass(on === v.id, true)}>
          {v.swatch ? <Swatch color={v.swatch} size={12} /> : <span aria-hidden className="inline-block h-3 w-3 shrink-0 rounded-full border border-dashed border-faint" />}
          {v.name || "ללא שם"}
          {differs.has(v.id) && <span aria-label="שונה מכל הגוונים" title="שונה מכל הגוונים" className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />}
        </button>
      ))}
    </div>
  );
}

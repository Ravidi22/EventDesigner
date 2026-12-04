"use client";

import type { Variant } from "@/lib/catalog/types";
import { segmentClass } from "@/components/segmented";
import { Swatch } from "@/components/swatch-field";
import { Palette } from "lucide-react";
import { Menu } from "@/components/menu";

/** How many shades stand in the row beside "כל הגוונים"; the rest wait behind "עוד N". A row with
 *  eleven shades ran off the dialog's edge (2026-12-04, the user: "the shades toggles on top is too
 *  long — out of the screen"). */
const INLINE_SHADES = 4;

/** The item editor's header switch: which SHADE is being looked at — "כל הגוונים" (the row, what
 *  every shade shares) or one shade, drawn in its swatch with its name. A dot marks a shade whose
 *  finishes differ from the row's (lib/catalog/finish-edit.ts shadesThatDiffer). Drawn only when
 *  there is a choice to make: two live shades or more. Past INLINE_SHADES the rest are a menu, and
 *  the shade being looked at is always one of the row's — it takes the last place when it was in
 *  the menu. */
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
  const { inline, rest } = splitShades(shades, on);
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <div role="radiogroup" aria-label="גוון בעריכה" className="flex min-w-0 items-center gap-0.5 overflow-hidden rounded-[12px] border border-border bg-surface p-0.5">
        <button type="button" role="radio" aria-checked={on === null} onClick={() => onChange(null)} className={segmentClass(on === null, true)}>
          כל הגוונים
        </button>
        {inline.map((v) => (
          <button
            key={v.id}
            type="button"
            role="radio"
            aria-checked={on === v.id}
            onClick={() => onChange(v.id)}
            title={v.name || "ללא שם"}
            className={segmentClass(on === v.id, true) + " min-w-0"}
          >
            {v.swatch ? <Swatch color={v.swatch} size={12} /> : <span aria-hidden className="inline-block h-3 w-3 shrink-0 rounded-full border border-dashed border-faint" />}
            <span className="max-w-[120px] truncate">{v.name || "ללא שם"}</span>
            {differs.has(v.id) && <span aria-label="שונה מכל הגוונים" title="שונה מכל הגוונים" className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />}
          </button>
        ))}
      </div>
      {rest.length > 0 && (
        <Menu
          label="גוונים נוספים"
          trigger="chip"
          icon={Palette}
          triggerText={`עוד ${rest.length}`}
          fixed
          panelClassName="w-[220px]"
          items={rest.map((v) => ({
            label: v.name || "ללא שם",
            hint: differs.has(v.id) ? "שונה מכל הגוונים" : undefined,
            onSelect: () => onChange(v.id),
          }))}
        />
      )}
    </div>
  );
}

/** The shades in the row and the shades in the menu — in the catalog's order, the one looked at
 *  always in the row. */
function splitShades(shades: readonly Variant[], on: string | null): { inline: Variant[]; rest: Variant[] } {
  if (shades.length <= INLINE_SHADES) return { inline: [...shades], rest: [] };
  const at = shades.findIndex((v) => v.id === on);
  const inline = at < 0 || at < INLINE_SHADES ? shades.slice(0, INLINE_SHADES) : [...shades.slice(0, INLINE_SHADES - 1), shades[at]];
  const shown = new Set(inline.map((v) => v.id));
  return { inline, rest: shades.filter((v) => !shown.has(v.id)) };
}

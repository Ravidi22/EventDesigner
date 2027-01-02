"use client";

import type { Variant } from "@/lib/catalog/types";
import { ShadePicker } from "../shade-picker";

/** The item editor's header switch: which SHADE is being looked at — "כל הגוונים" (the row, what
 *  every shade shares) or one shade. A shade whose finishes differ from the row's says so
 *  (lib/catalog/finish-edit.ts shadesThatDiffer). Drawn only when there is a choice to make: two live
 *  shades or more. */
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
  return (
    <ShadePicker
      label="גוון בעריכה"
      options={[
        { id: null, name: "כל הגוונים" },
        ...shades.map((v) => ({ id: v.id, name: v.name || "ללא שם", swatch: v.swatch, note: differs.has(v.id) ? "שונה מכל הגוונים" : undefined })),
      ]}
      value={shades.some((v) => v.id === value) ? value : null}
      onChange={onChange}
    />
  );
}

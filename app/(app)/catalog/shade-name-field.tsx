"use client";

import { useEffect, useMemo, useState } from "react";
import { ComboField, type ComboOption } from "@/components/combo-field";
import { useSavedColours } from "@/components/colour-picker";
import { Swatch } from "@/components/swatch-field";
import { searchColourNames, type NamedColour } from "@/lib/colour/names";
import { catalogNames } from "@/lib/colour/saved-store";

// A shade's NAME doubles as a colour search (EVE-142 follow-up, 2026-12-18): typing "שמנת" offers
// the same colours the picker's name search does — the studio's saved names, its catalog's shades,
// then the built-in list — and taking one writes the name AND the swatch. What is typed stays the
// name whether or not it matches (a shade may be a size or a finish, not a colour); only a pick
// touches the swatch.

export function ShadeNameField({
  value,
  onChange,
  onPickColour,
  className,
}: {
  value: string;
  onChange: (name: string) => void;
  /** A suggestion was taken: its colour, for the shade's swatch. */
  onPickColour: (hex: string) => void;
  className?: string;
}) {
  const [saved] = useSavedColours();
  const [catalog, setCatalog] = useState<NamedColour[]>([]);
  // The catalog's shade names are read once per page (catalogNames caches them).
  useEffect(() => {
    let live = true;
    void catalogNames().then((list) => live && setCatalog(list));
    return () => {
      live = false;
    };
  }, []);

  const hits = useMemo(() => {
    const extra: NamedColour[] = [...saved.flatMap((s) => (s.name ? [{ name: s.name, hex: s.hex }] : [])), ...catalog];
    return searchColourNames(value, extra);
  }, [value, saved, catalog]);

  const options: ComboOption[] = hits.map((c) => ({
    value: c.name,
    icon: <Swatch color={c.hex} size={14} />,
    hint: c.hex.toUpperCase(),
  }));
  const hexOf = new Map(hits.map((c) => [c.name, c.hex]));

  return (
    <ComboField
      matched
      value={value}
      onChange={onChange}
      onPick={(o) => {
        const hex = hexOf.get(o.value);
        if (hex) onPickColour(hex);
      }}
      options={options}
      placeholder="שם הגוון (זהב…)"
      aria-label="שם הגוון"
      className={className}
    />
  );
}

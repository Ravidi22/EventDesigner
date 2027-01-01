"use client";

import { Check, Wand2 } from "lucide-react";
import { ZONE_COLOURS, ZONE_COLOUR_LABEL, type ZoneColour } from "@/lib/venues/zone-colour";

/** A zone's colour as classes, whole words so Tailwind can read them: `tint` is a block's ground, `full`
 *  its dot, its stripe and a phone's mark. */
export const ZONE_COLOUR_THEME: Record<ZoneColour, { tint: string; full: string }> = {
  sky: { tint: "bg-zone-sky-tint", full: "bg-zone-sky" },
  blush: { tint: "bg-zone-blush-tint", full: "bg-zone-blush" },
  mocha: { tint: "bg-zone-mocha-tint", full: "bg-zone-mocha" },
  lilac: { tint: "bg-zone-lilac-tint", full: "bg-zone-lilac" },
  sage: { tint: "bg-zone-sage-tint", full: "bg-zone-sage" },
  peach: { tint: "bg-zone-peach-tint", full: "bg-zone-peach" },
  mist: { tint: "bg-zone-mist-tint", full: "bg-zone-mist" },
  dusk: { tint: "bg-zone-dusk-tint", full: "bg-zone-dusk" },
};

/** The palette, in the zone's own dialog. `chosen` absent = automatic, and `worn` is then what that gives. */
export function ZoneColourPicker({ chosen, worn, onChange }: { chosen?: ZoneColour; worn: ZoneColour; onChange: (c: ZoneColour | undefined) => void }) {
  return (
    <div role="group" aria-label="צבע ביומן" className="flex flex-wrap items-center gap-2">
      <span className="w-full text-xs font-medium text-ink-soft">צבע ביומן</span>
      {ZONE_COLOURS.map((c) => (
        <button
          key={c}
          type="button"
          aria-pressed={worn === c}
          aria-label={ZONE_COLOUR_LABEL[c]}
          title={ZONE_COLOUR_LABEL[c]}
          onClick={() => onChange(c)}
          className={
            "flex h-8 w-8 items-center justify-center rounded-full transition-transform hover:-translate-y-px " +
            ZONE_COLOUR_THEME[c].tint +
            (worn === c ? " outline-2 outline-offset-2 outline-cta" : "")
          }
        >
          {worn === c ? <Check className="h-4 w-4 text-ink" strokeWidth={2.5} aria-hidden /> : <span className={"h-3 w-3 rounded-full " + ZONE_COLOUR_THEME[c].full} aria-hidden />}
        </button>
      ))}
      <button
        type="button"
        aria-pressed={!chosen}
        onClick={() => onChange(undefined)}
        title="Eve בוחרת צבע שונה לכל אזור במתחם"
        className={"inline-flex h-8 items-center gap-1.5 rounded-pill px-3 text-[13px] font-semibold transition-colors " + (chosen ? "text-ink-soft hover:bg-inset" : "bg-accent-wash text-accent-hover")}
      >
        <Wand2 className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
        אוטומטי
      </button>
    </div>
  );
}

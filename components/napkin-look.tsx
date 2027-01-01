"use client";

// A NAPKIN'S COLOUR AND TEXTURE (the user, 2027-01-01: "should be only color and texture"): the shades
// the catalog has, a colour of one's own, and how the cloth feels. The colour is tried in the panel and
// used by its button, because each colour used is a shade of the catalog's row and not a step of a drag.
import { useState } from "react";
import { Check, Palette } from "lucide-react";
import { ColourPicker } from "@/components/colour-picker";
import { Button } from "@/components/button";
import { Popover } from "@/components/popover";
import { Segmented } from "@/components/segmented";
import { fieldLabelClassName } from "@/components/control";
import { isLight } from "@/lib/colour/convert";
import { nearestColourName } from "@/lib/colour/names";
import { NAPKIN_TEXTURES, type NapkinLook } from "@/lib/catalog/napkin";

export interface NapkinShade extends NapkinLook {
  id: string;
  name: string;
}

export function NapkinLookFields({
  look,
  shades,
  current,
  onShade,
  onLook,
}: {
  look: NapkinLook;
  /** The row's shades; none yet = it is laid in the row's own colour. */
  shades: NapkinShade[];
  current: string;
  onShade: (variantId: string) => void;
  /** A colour or a texture the row may not have yet. Absent = only what the catalog has (the crew). */
  onLook?: (look: NapkinLook) => void;
}) {
  return (
    <div className="mt-3 flex flex-col gap-3">
      <div>
        <span className={fieldLabelClassName}>צבע</span>
        <div className="flex flex-wrap items-center gap-2">
          {shades.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-label={s.name}
              title={s.name}
              aria-pressed={s.id === current}
              onClick={() => onShade(s.id)}
              className={`grid h-8 w-8 place-items-center rounded-sm border border-border transition-shadow hover:ring-2 hover:ring-accent-line ${s.id === current ? "ring-2 ring-accent" : ""}`}
              style={{ background: s.hex }}
            >
              {s.id === current && <Check className="h-4 w-4" strokeWidth={2.4} color={isLight(s.hex) ? "#3b2a20" : "#ffffff"} aria-hidden />}
            </button>
          ))}
          {onLook && <OwnColour look={look} onUse={(hex) => onLook({ ...look, hex })} />}
        </div>
        <p className="mt-1.5 text-xs text-muted">{shades.find((s) => s.id === current)?.name ?? nearestColourName(look.hex)}</p>
      </div>
      {onLook && <Segmented label="מרקם" value={look.texture} options={NAPKIN_TEXTURES} onChange={(texture) => onLook({ ...look, texture })} />}
    </div>
  );
}

function OwnColour({ look, onUse }: { look: NapkinLook; onUse: (hex: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? look.hex;
  const pick = (hex: string) => setDraft(hex);
  return (
    <Popover label="צבע אחר למפית" icon={Palette} variant="picker" trigger="pill" triggerText="צבע אחר" side="beside" panelClassName="w-[296px]">
      {(close: () => void) => (
        <>
          <ColourPicker value={shown} label="צבע המפית" onChange={pick} onLive={setDraft} onCommit={setDraft} />
          <Button
            size="sm"
            className="mt-3 w-full"
            disabled={!draft || draft === look.hex}
            onClick={() => {
              if (draft) onUse(draft);
              setDraft(null);
              close();
            }}
          >
            <Check className="h-3.5 w-3.5" strokeWidth={2} />
            {draft ? `שימוש ב${nearestColourName(draft)}` : "בחירת צבע"}
          </Button>
        </>
      )}
    </Popover>
  );
}

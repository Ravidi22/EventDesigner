"use client";

// A worn cloth's THREE PARTS on this plan (EVE-130, lib/catalog/cloth.ts): the top, the קונטור round
// the table's edge (its depth) and the skirt (where it meets the floor, inside the table's outline).
// Each part shows what it is drawn in — this plan's own, else its row's, else the cloth's own fabric
// — and takes its own colour and surface: the colour picker's "טקסטורה" tab holds the built-in
// surfaces and a picture of the designer's own (the same SurfacePicker the catalog's editor uses).
// "כמו בקטלוג" hands the part back to the row. Heights in whole ס״מ, as every height in the app.
// The קונטור and the חצאית each have a switch and are OFF unless turned on (Ravid, 2026-12-24): off,
// the part's fields are hidden, and what was typed is kept for when it is turned on again.
import { RotateCcw } from "lucide-react";
import type { Product } from "@/lib/catalog/types";
import type { Placement } from "@/lib/design-document/types";
import { CLOTH_PARTS, CLOTH_PART_LABEL, CONTOUR_MAX_MM, FRINGE_MAX_MM, SKIRT_INSET_MAX_MM, clothViewOf, type ClothLook, type ClothPart } from "@/lib/catalog/cloth";
import type { Surface } from "@/lib/catalog/textures";
import { ColourPopover } from "@/components/colour-picker";
import { Note, PanelRow } from "@/components/inspector-bar";
import { NumberField } from "@/components/number-field";
import { Button } from "@/components/button";
import { Switch } from "@/components/toggle";
import { fieldLabelClassName } from "@/components/control";
import { SurfacePicker, surfaceLabel } from "../catalog/surface-picker";
import { colourWrites, type PlanWrites } from "@/lib/colour/live-writes";
import { clothColourWrite, type DesignEdit } from "@/lib/studio/colour-writes";

/** A part's edit on this plan: a patch of it. Its colour goes through the studio's colour writes
 *  instead (lib/studio/colour-writes.ts), so a drag in the picker is ONE undo step (EVE-186). */
export type OnCloth = (part: ClothPart, patch: Record<string, unknown>) => void;

/** A cloth whose shade has no swatch and whose row has no fill: the plan's lavender-white (the
 *  room's BARE_CLOTH_TONE). */
const BARE = "#efeafb";

const HINT: Record<ClothPart, string> = {
  top: "הבד שעל פני השולחן.",
  contour: "הפס שיורד ישר משפת השולחן.",
  fringe: "שרוך עם חוטים שזורים, תלוי סביב שפת השולחן.",
  skirt: "נכנסת פנימה מתחת לשפת השולחן ומשם יורדת ישר לרצפה, כדי שהכיסאות ייכנסו מתחת לשפה.",
};

/** "כמו בקטלוג": every field of the part back to its row's (a field the part has not is no change). */
const RESET: Record<string, null> = { on: null, colour: null, texture: null, textureImage: null, heightMm: null, insetMm: null, gathered: null, colour2: null };

const toCm = (mm: number) => Math.round(mm / 10);
const toMm = (cm: number) => Math.round(Math.max(0, cm)) * 10;

/** What a part's surface picker shows as chosen: its look's surface ("ללא" for a flat colour). */
const surfaceOfLook = (look: ClothLook): Surface => (look.image ? { textureImage: look.image } : look.texture ? { texture: look.texture } : {});

/** A pick in the surface picker as a patch: a picture, a built-in surface, or "ללא" — a FLAT colour on
 *  this part even where its row has a picture ("plain"), never "the row's again" (that is the reset). */
function surfacePatch(s: Surface): Record<string, unknown> {
  if (s.textureImage?.url) return { textureImage: s.textureImage, texture: null };
  if (s.texture) return { texture: s.texture, textureImage: null };
  return { texture: "plain", textureImage: null };
}

export function ClothParts({
  cloth,
  product,
  swatch,
  onCloth,
  clothIds,
  writes,
}: {
  cloth: Placement;
  product: Product | undefined;
  swatch: string | undefined;
  onCloth: OnCloth;
  /** The cloths a colour reaches (a block's, at once), and the studio's colour writes. */
  clothIds: string[];
  writes: PlanWrites<DesignEdit>;
}) {
  const view = clothViewOf(cloth, product, swatch, BARE);
  return (
    <div className="space-y-3">
      {CLOTH_PARTS.map((part) => {
        const look = view[part];
        const own = cloth.cloth?.[part];
        // A cloth's OLD contour on this plan (Placement.border) is the plan's own קונטור too: the reset
        // takes it back to the row's as well (the reducer folds it in, then every field goes).
        const planOwn = !!own || (part === "contour" && cloth.border !== undefined);
        const label = CLOTH_PART_LABEL[part];
        const id = `cloth-${cloth.id}-${part}`;
        // The top is always worn; the קונטור and the חצאית only when switched on.
        const on = part === "top" ? true : view[part].on;
        return (
          <section key={part} aria-labelledby={`${id}-title`} className="rounded-md border border-inset-border bg-inset p-2">
            <div className="flex items-center gap-2">
              <span id={`${id}-title`} className={`${fieldLabelClassName} mb-0 flex-1`}>
                {label}
              </span>
              {planOwn && on && (
                <Button size="sm" variant="outline" onClick={() => onCloth(part, RESET)}>
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} />
                  כמו בקטלוג
                </Button>
              )}
              {part !== "top" && <Switch checked={on} onChange={(next) => onCloth(part, { on: next })} label={label} />}
            </div>
            {on && (
              <>
                <PanelRow label={part === "fringe" ? "צבע" : "צבע וטקסטורה"}>
                  <span className="flex items-center gap-2">
                    {part !== "fringe" && <span className="text-xs text-muted">{surfaceLabel(surfaceOfLook(look))}</span>}
                    <ColourPopover
                      label={part === "fringe" ? "צבע הפרנזים" : `צבע ה${label}`}
                      value={look.colour}
                      {...colourWrites(writes, clothColourWrite(clothIds, part))}
                      extraTab={
                        part === "fringe"
                          ? undefined
                          : {
                              label: "טקסטורה",
                              content: <SurfacePicker value={surfaceOfLook(look)} color={look.colour} onChange={(s) => onCloth(part, surfacePatch(s))} idPrefix={`${id}-surface`} />,
                            }
                      }
                    />
                  </span>
                </PanelRow>
                {part === "top" && (
                  <PanelRow label="אסוף מהמרכז">
                    <Switch checked={view.top.gathered} onChange={(next) => onCloth("top", { gathered: next })} label="אסוף מהמרכז" />
                  </PanelRow>
                )}
                {part === "top" && view.top.gathered && (
                  <PanelRow label="גוון שני">
                    <ColourPopover label="הגוון השני של המשטח" value={view.top.colour2} {...colourWrites(writes, clothColourWrite(clothIds, "top", "colour2"))} />
                  </PanelRow>
                )}
                {part === "fringe" && (
                  <PanelRow label="אורך (ס״מ)" htmlFor={`${id}-height`}>
                    <NumberField id={`${id}-height`} decimals={0} min={1} max={FRINGE_MAX_MM / 10} step={1} commitOnBlur value={toCm(view.fringe.heightMm)} onChange={(cm) => onCloth(part, { heightMm: toMm(cm) })} className="w-20" />
                  </PanelRow>
                )}
                {part === "contour" && (
                  <PanelRow label="גובה (ס״מ)" htmlFor={`${id}-height`}>
                    <NumberField id={`${id}-height`} decimals={0} min={0} max={CONTOUR_MAX_MM / 10} step={1} commitOnBlur value={toCm(view.contour.heightMm)} onChange={(cm) => onCloth(part, { heightMm: toMm(cm) })} className="w-20" />
                  </PanelRow>
                )}
                {part === "skirt" && (
                  <PanelRow label="כניסה פנימה (ס״מ)" htmlFor={`${id}-inset`}>
                    <NumberField id={`${id}-inset`} decimals={0} min={0} max={SKIRT_INSET_MAX_MM / 10} step={5} commitOnBlur value={toCm(view.skirt.insetMm)} onChange={(cm) => onCloth(part, { insetMm: toMm(cm) })} className="w-20" />
                  </PanelRow>
                )}
                <Note>{part === "skirt" && view.skirt.insetMm === 0 ? "0 - חצאית ישרה, יורדת ישר משפת השולחן." : part === "top" && view.top.gathered ? "הבד אסוף בקפלים דקים ממרכז השולחן אל השפה, לסירוגין בשני הגוונים." : HINT[part]}</Note>
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}

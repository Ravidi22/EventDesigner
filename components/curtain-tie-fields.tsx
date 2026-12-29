"use client";

// A curtain's tie on its rod (spec 2026-12-25 §3, lib/studio/curtain-tie.ts): where it is gathered,
// at what height from the floor (whole cm), and what holds it. ONE set of fields for the sketch's
// hired curtain and the venue's own on /halls.

import { Segmented } from "@/components/segmented";
import { PanelRow } from "@/components/inspector-bar";
import { NumberField } from "@/components/number-field";
import { TIE_AT, TIE_LOOKS, tieHeightMm, withTie, type CurtainTie, type TieAt, type TieLook } from "@/lib/studio/curtain-tie";

type AtChoice = TieAt | "none";
type LookChoice = TieLook | "cloth";

const AT_OPTIONS: readonly (readonly [AtChoice, string])[] = [["none", "ללא"], ...TIE_AT.map((o) => [o.at, o.label] as const)];
const LOOK_OPTIONS: readonly (readonly [LookChoice, string])[] = TIE_LOOKS.map((o) => [o.look ?? "cloth", o.label] as const);

/** `topMm`/`bottomMm`: the cloth's top and hem as the room reads them — a new tie starts a third of
 *  the way up, and the height shown is the one the room holds it at. */
export function CurtainTieFields({ tie, topMm, bottomMm, onTie, idPrefix }: { tie: CurtainTie | null | undefined; topMm: number; bottomMm: number; onTie: (tie: CurtainTie | null) => void; idPrefix: string }) {
  const at: AtChoice = tie?.at ?? "none";
  return (
    <div className="flex flex-col gap-2">
      <Segmented label="קשירה" value={at} options={AT_OPTIONS} onChange={(v) => onTie(withTie(tie ?? undefined, { at: v === "none" ? null : v }, topMm, bottomMm))} />
      {tie && (
        <>
          <PanelRow label="גובה הקשירה (ס״מ)" htmlFor={`${idPrefix}-tie-h`}>
            <NumberField
              id={`${idPrefix}-tie-h`}
              decimals={0}
              min={Math.round(bottomMm / 10)}
              max={Math.round(topMm / 10)}
              step={10}
              commitOnBlur
              value={Math.round(tieHeightMm(tie, topMm, bottomMm) / 10)}
              onChange={(cm) => onTie(withTie(tie, { heightMm: cm * 10 }, topMm, bottomMm))}
              className="w-24"
            />
          </PanelRow>
          <Segmented label="סוג הקשירה" value={tie.look ?? "cloth"} options={LOOK_OPTIONS} onChange={(v) => onTie(withTie(tie, { look: v === "cloth" ? null : v }, topMm, bottomMm))} />
        </>
      )}
    </div>
  );
}

"use client";

// The "כיסא" group of the shape editor (the supplier gaps rounds 1 and 5, lib/catalog/chair.ts): a
// chair's cushion, its seat height (a bar or counter chair), a round seat, a skirt, folding legs and
// its fabric's pattern. The back is the style (the "ציור" tiles). Nothing set = the chair its style
// always drew.
import type { MapAppearance } from "@/lib/catalog/types";
import {
  BAR_SEAT_MM,
  CHAIR_CUSHIONS,
  CHAIR_CUSHION_LABEL,
  CHAIR_LEGS,
  CHAIR_LEGS_LABEL,
  CHAIR_PATTERNS,
  CHAIR_PATTERN_LABEL,
  CHAIR_SEATS,
  CHAIR_SEAT_LABEL,
  CHAIR_SKIRTS,
  CHAIR_SKIRT_LABEL,
  COUNTER_SEAT_MM,
  chairDesignOf,
  chairDesignPatch,
  cushionOf,
  type ChairCushion,
  type ChairDesign,
  type ChairLegs,
  type ChairPattern,
  type ChairSeat,
  type ChairSkirt,
} from "@/lib/catalog/chair";
import { Segmented } from "@/components/segmented";
import { NumberField } from "@/components/number-field";
import { PanelRow, Note } from "@/components/inspector-bar";
import { ColorField } from "@/components/style-fields";
import { Select } from "@/components/select";
import { SwitchRow } from "@/components/toggle";

export function chairSummary(appearance: MapAppearance | undefined): string {
  const c = chairDesignOf(appearance);
  if (!c) return "רגיל";
  return [
    c.cushion ? CHAIR_CUSHION_LABEL[c.cushion] : null,
    c.seatMm ? `מושב ${Math.round(c.seatMm / 10)} ס״מ` : null,
    c.seat === "round" ? "מושב עגול" : null,
    c.skirt ? `חצאית ${CHAIR_SKIRT_LABEL[c.skirt]}` : null,
    c.legs === "cross" ? "רגליים מוצלבות" : null,
    c.pattern ? CHAIR_PATTERN_LABEL[c.pattern] : null,
    c.backPanel ? "גב מלא" : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function ChairFields({ appearance, onChange }: { appearance: MapAppearance | undefined; onChange: (patch: Partial<MapAppearance>) => void }) {
  const design = chairDesignOf(appearance);
  const set = (patch: Partial<ChairDesign>) => onChange({ chair: chairDesignPatch(design, patch) as MapAppearance["chair"] });
  return (
    <div className="space-y-3">
      <Segmented<ChairCushion> label="כרית" value={cushionOf(design)} options={CHAIR_CUSHIONS.map((c) => [c, CHAIR_CUSHION_LABEL[c]] as [ChairCushion, string])} onChange={(cushion) => set({ cushion })} />
      <PanelRow label="גובה המושב (ס״מ)" htmlFor="chair-seat-height">
        <NumberField id="chair-seat-height" size="sm" className="w-20" min={20} max={100} placeholder="45" hideZero value={design?.seatMm ? Math.round(design.seatMm / 10) : 0} onChange={(v) => set({ seatMm: v ? Math.round(v * 10) : undefined })} />
      </PanelRow>
      <div className="flex gap-1">
        {[
          ["כיסא בר", BAR_SEAT_MM],
          ["כיסא דלפק", COUNTER_SEAT_MM],
          ["רגיל", 0],
        ].map(([label, mm]) => (
          <button key={label} type="button" onClick={() => set({ seatMm: (mm as number) || undefined })} className="rounded-pill border border-border px-2 py-0.5 text-xs text-ink-soft hover:border-accent">
            {label}
          </button>
        ))}
      </div>
      <Segmented<ChairSeat> label="מושב" value={design?.seat ?? "square"} options={CHAIR_SEATS.map((s) => [s, CHAIR_SEAT_LABEL[s]] as [ChairSeat, string])} onChange={(seat) => set({ seat })} />
      <Segmented<ChairSkirt> label="חצאית" value={design?.skirt ?? "none"} options={CHAIR_SKIRTS.map((s) => [s, CHAIR_SKIRT_LABEL[s]] as [ChairSkirt, string])} onChange={(skirt) => set({ skirt })} />
      <Segmented<ChairLegs> label="רגליים" value={design?.legs ?? "straight"} options={CHAIR_LEGS.map((s) => [s, CHAIR_LEGS_LABEL[s]] as [ChairLegs, string])} onChange={(legs) => set({ legs })} />
      <PanelRow label="דוגמת הבד" htmlFor="chair-pattern" stack>
        <Select id="chair-pattern" value={design?.pattern ?? "plain"} onChange={(v) => set({ pattern: v as ChairPattern })} options={CHAIR_PATTERNS.map((p) => ({ value: p, label: CHAIR_PATTERN_LABEL[p] }))} />
      </PanelRow>
      {design?.pattern && design.pattern !== "boucle" && (
        <ColorField label="צבע שני בדוגמה" value={design.patternColour} opacity={undefined} emptyLabel="גוון כהה יותר" onChange={(patternColour) => set({ patternColour })} onClear={() => set({ patternColour: undefined })} />
      )}
      <SwitchRow checked={!!design?.backPanel} onChange={(on) => set({ backPanel: on || undefined })} label="מילוי הגב" hint="מסגרת הגב מלאה בלוח בחומר המושב ובדוגמה שלו — רשת קש בתוך טבעת, לוח בין המוטות." />
      <Note>צורת הגב — בלשונית ״ציור״ (טבעת, לולאות, נפוליאון, סריג, תונט, וישבון, ברזל מסולסל, גליל, כרית מרחפת). צבע וחומר למסגרת, למושב ולכרית — ב״חלקים״.</Note>
    </div>
  );
}

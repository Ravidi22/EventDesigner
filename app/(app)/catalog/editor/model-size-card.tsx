"use client";

// "מידות ומקום" — one part of an AI's design, sized and moved by hand (lib/catalog/model-edit.ts): what it
// measures now, in centimetres to one decimal, and where it stands in the item. What is made to its measure
// goes with it, and the item's own size follows; both are said here. The menu that adds a part is its sibling.
import { Box, Circle, Cylinder, RectangleVertical, Ruler, Torus, type LucideIcon } from "lucide-react";
import { NEW_PART_LABEL, NEW_PARTS, PART_CM, type NewPart, type PartMeasures, type PartPatch } from "@/lib/catalog/model-edit";
import { FoldRow } from "@/components/fold-row";
import { Note, PanelRow } from "@/components/inspector-bar";
import { NumberField } from "@/components/number-field";
import { ToolGrid, ToolTile } from "@/components/tool-tile";

const ICON: Record<NewPart, LucideIcon> = { cylinder: Cylinder, rod: RectangleVertical, box: Box, ball: Circle, ring: Torus };

const fig = (v: number) => String(Math.round(v * 10) / 10);

export function ModelSizeCard({ measures: m, hung, open, onToggle, onChange }: { measures: PartMeasures; hung: boolean; open: boolean; onToggle: () => void; onChange: (patch: PartPatch) => void }) {
  const row = (key: keyof PartPatch, label: string, value: number, [min, max] = [PART_CM.min, PART_CM.max]) => (
    <PanelRow label={`${label} (ס״מ)`} htmlFor={`model-${key}`}>
      <NumberField id={`model-${key}`} size="sm" className="w-20" decimals={1} step={value < 5 ? 0.1 : 1} min={min} max={max} value={value} onChange={(v) => v !== value && onChange({ [key]: v })} commitOnBlur />
    </PanelRow>
  );
  const across = m.round ? `⌀${fig(m.width)}` : `${fig(m.width)} × ${fig(m.depth)}`;
  return (
    <FoldRow open={open} onToggle={onToggle} variant="panel" icon={Ruler} title="מידות ומקום" summary={<bdi dir="ltr">{m.tall ? `${across} × ${fig(m.height)}` : across}</bdi>}>
      <div className="space-y-3">
        {row("width", m.round ? "קוטר" : "רוחב", m.width)}
        {m.free && row("depth", "עומק", m.depth)}
        {m.tall && row("height", "גובה", m.height)}
        {m.thickness !== undefined && row("thickness", "עובי", m.thickness)}
        {row("bottom", hung ? "מתחתית הפריט" : "מהרצפה", m.bottom, [hung ? -PART_CM.max : 0, PART_CM.max])}
        {m.movable && row("x", "ימינה מהאמצע", m.x, [-PART_CM.max, PART_CM.max])}
        {m.movable && row("y", "קדימה מהאמצע", m.y, [-PART_CM.max, PART_CM.max])}
        <Note>{m.round || m.free ? "" : "העומק משתנה יחד עם הרוחב. "}מה שנבנה לפי מידת החלק משתנה איתו, וגודל הפריט מתעדכן.</Note>
      </div>
    </FoldRow>
  );
}

/** "+ חלק" of such an item: a plain solid, then sized, moved and finished like any other part. */
export function AddModelPart({ hung, onAdd }: { hung: boolean; onAdd: (kind: NewPart) => void }) {
  return (
    <div className="space-y-2.5">
      <ToolGrid>
        {NEW_PARTS.map((k) => (
          <ToolTile key={k} icon={ICON[k]} label={NEW_PART_LABEL[k]} onClick={() => onAdd(k)} />
        ))}
      </ToolGrid>
      <p className="px-1 text-xs leading-relaxed text-muted">{hung ? "החלק נוסף מתחת לפריט" : "החלק נוסף מעל הפריט"}, באמצע. את הגודל והמקום משנים אחר כך.</p>
    </div>
  );
}

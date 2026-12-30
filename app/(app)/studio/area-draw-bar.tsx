"use client";

// The dock's bars while a FLOWER AREA is started (EVE-211 step 7): what is drawn and where, and, when the
// studio has no mix yet, the drawn shape waiting for its first one. The pen itself is canvas-stage.tsx's.
import { Ban, Flower2, Plus } from "lucide-react";
import { Button } from "@/components/button";
import { Bar } from "@/components/inspector-bar";
import { SegmentedToggle } from "@/components/plan-canvas";
import type { AreaSurface } from "@/lib/studio/flower-area-tool";
import type { AreaShape } from "@/lib/studio/stage-draw";
import { PenBackButton } from "./pen-back";
import { DRAW_SHAPES } from "./stage-fill-panel";

const SURFACES: { value: AreaSurface; label: string }[] = [
  { value: "floor", label: "רצפה" },
  { value: "ceiling", label: "תקרה" },
];

export function AreaDrawBar({
  surface,
  onSurface,
  shape,
  onShape,
  mix,
  onClose,
}: {
  surface: AreaSurface;
  onSurface: (surface: AreaSurface) => void;
  shape: AreaShape;
  onShape: (shape: AreaShape) => void;
  /** The mix it will be filled with, by name; null = the studio has none yet. */
  mix: string | null;
  onClose: () => void;
}) {
  return (
    <Bar icon={Flower2} title="אזור פרחים" facts={mix ?? "עוד אין מיקס"}>
      <SegmentedToggle value={surface} options={SURFACES} onChange={onSurface} ariaLabel="איפה הפרחים" />
      {/* Four choices: on a canvas narrower than they are, they scroll inside the bar. On a phone they are
          always the second row, or the bar grew a third as the chosen word got wider. */}
      <div className="max-w-full max-md:order-last max-md:basis-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <SegmentedToggle value={shape} options={DRAW_SHAPES.map(([value, label]) => ({ value, label }))} onChange={onShape} ariaLabel="צורת האזור" />
      </div>
      <PenBackButton />
      <div className="min-w-3 flex-1" />
      <Button size="sm" variant="ghost" onClick={onClose} title="יציאה מהכלי · Esc">
        ביטול
      </Button>
    </Bar>
  );
}

/** The pen for an area kept clear of tables (lib/venues/clear-area.ts). */
export function ClearDrawBar({ shape, onShape, onClose }: { shape: AreaShape; onShape: (shape: AreaShape) => void; onClose: () => void }) {
  return (
    <Bar icon={Ban} title="אין שולחנות כאן" facts="סימון השטח על התוכנית">
      <div className="max-w-full max-md:order-last max-md:basis-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <SegmentedToggle value={shape} options={DRAW_SHAPES.map(([value, label]) => ({ value, label }))} onChange={onShape} ariaLabel="צורת השטח" />
      </div>
      <PenBackButton />
      <div className="min-w-3 flex-1" />
      <Button size="sm" variant="ghost" onClick={onClose} title="יציאה מהכלי · Esc">
        ביטול
      </Button>
    </Bar>
  );
}

/** The area is drawn and there is nothing to fill it with. */
export function AreaMixBar({ size, onNewMix, onClose }: { size: string; onNewMix: () => void; onClose: () => void }) {
  return (
    <Bar icon={Flower2} title="אזור פרחים" facts={`${size} · צריך מיקס פרחים כדי למלא אותו`}>
      <Button size="sm" onClick={onNewMix}>
        <Plus className="h-3.5 w-3.5" strokeWidth={2} />
        מיקס חדש
      </Button>
      <div className="min-w-3 flex-1" />
      <Button size="sm" variant="ghost" onClick={onClose} title="ביטול האזור · Esc">
        ביטול
      </Button>
    </Bar>
  );
}

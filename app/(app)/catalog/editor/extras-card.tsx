"use client";

// "תוספות" — what a part of an AI's design may be given beyond its finish (lib/catalog/model-extras.ts): a
// contour at its edges, a fringe, pleats, flat sides, a cord in a padded seam. The same words and the same
// controls as Eve's own lamp and rug have (lamp-fields.tsx, components/border-fields.tsx). A contour and a
// fringe are then parts of their own in the tree, where their colour is: this card only says so.
import { Plus } from "lucide-react";
import { CONTOUR_CM, FRINGE_CM, MODEL_SIDES, PIPING_CM, type Edges, type ModelExtras } from "@/lib/catalog/model-extras";
import { LAMP_SIDES_LABEL } from "@/lib/catalog/lamp";
import { FoldRow } from "@/components/fold-row";
import { Note, PanelRow } from "@/components/inspector-bar";
import { NumberField } from "@/components/number-field";
import { Segmented } from "@/components/segmented";
import { SwitchRow } from "@/components/toggle";

type Patch = { contour?: ModelExtras["contour"]; fringe?: ModelExtras["fringe"]; pleats?: boolean; sides?: number; piping?: number };

const EDGES_LABEL: Record<Edges, string> = { bottom: "למטה", top: "למעלה", both: "בשניהם" };

export function extrasSummary(x: ModelExtras): string {
  return [x.sides ? LAMP_SIDES_LABEL[x.sides as keyof typeof LAMP_SIDES_LABEL] : null, x.contour ? "קונטור" : null, x.fringe ? "פרנזים" : null, x.pleats ? "קפלים" : null, x.piping ? "פייפינג" : null].filter(Boolean).join(" · ") || "ללא";
}

function Cm({ id, label, value, min, max, onChange }: { id: string; label: string; value: number; min: number; max: number; onChange: (cm: number) => void }) {
  return (
    <PanelRow label={`${label} (ס״מ)`} htmlFor={id}>
      <NumberField id={id} size="sm" className="w-20" min={min} max={max} step={max > 5 ? 1 : 0.1} value={value} onChange={onChange} commitOnBlur />
    </PanelRow>
  );
}

export function ExtrasCard({
  part,
  named,
  extras: x,
  open,
  onToggle,
  onChange,
}: {
  part: string;
  /** Say which part they go on: the card is shown for the item, or for something sewn to the part. */
  named: boolean;
  extras: ModelExtras;
  open: boolean;
  onToggle: () => void;
  onChange: (patch: Patch) => void;
}) {
  const edges: [Edges, string][] = [...x.edges, ...(x.edges.length > 1 ? (["both"] as const) : [])].map((e) => [e, EDGES_LABEL[e]]);
  return (
    <FoldRow open={open} onToggle={onToggle} variant="panel" icon={Plus} title={named ? `תוספות - ${part}` : "תוספות"} summary={extrasSummary(x)}>
      <div className="space-y-3">
        {x.sides !== null && (
          <Segmented<string> label="צורה" value={String(x.sides)} options={MODEL_SIDES.map((n) => [String(n), LAMP_SIDES_LABEL[n]] as [string, string])} onChange={(v) => onChange({ sides: Number(v) })} />
        )}
        {x.edges.length > 0 && (
          <SwitchRow checked={!!x.contour} onChange={(on) => onChange({ contour: on ? { width: CONTOUR_CM.usual, edges: x.edges.length > 1 ? "both" : x.edges[0] } : null })} label="קונטור" hint="פס לאורך הקצה, בצבע משלו." />
        )}
        {x.contour && (
          <>
            {edges.length > 1 && <Segmented<Edges> label="מיקום הקונטור" value={x.contour.edges} options={edges} onChange={(e) => onChange({ contour: { ...x.contour!, edges: e } })} />}
            <Cm id="extras-contour" label="רוחב הקונטור" value={x.contour.width} min={CONTOUR_CM.min} max={CONTOUR_CM.max} onChange={(width) => onChange({ contour: { ...x.contour!, width } })} />
          </>
        )}
        {x.fringeMax > 0 && (
          <SwitchRow checked={!!x.fringe} onChange={(on) => onChange({ fringe: on ? { length: Math.min(FRINGE_CM.usual, x.fringeMax) } : null })} label="פרנזים" hint="חוטים תלויים מהקצה התחתון." />
        )}
        {x.fringe && <Cm id="extras-fringe" label="אורך הפרנזים" value={x.fringe.length} min={FRINGE_CM.min} max={x.fringeMax} onChange={(length) => onChange({ fringe: { length } })} />}
        {x.pleats !== null && <SwitchRow checked={x.pleats} onChange={(pleats) => onChange({ pleats })} label="קפלים (פליסה)" hint={x.sides ? "קפלים הופכים את הצורה לעגולה." : undefined} />}
        {x.piping !== null && <SwitchRow checked={x.piping > 0} onChange={(on) => onChange({ piping: on ? PIPING_CM.usual : 0 })} label="פייפינג" hint="חוט תפור לאורך השפה, בבד של החלק." />}
        {!!x.piping && <Cm id="extras-piping" label="עובי הפייפינג" value={x.piping} min={PIPING_CM.min} max={PIPING_CM.max} onChange={(piping) => onChange({ piping })} />}
        {(x.contour || x.fringe) && <Note>הצבע והחומר - בעץ החלקים, מתחת ל{part}.</Note>}
      </div>
    </FoldRow>
  );
}

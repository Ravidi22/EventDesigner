"use client";
// A TURNED PART'S "צורה" (spec docs/superpowers/specs/2026-12-08-part-shapes-design.md §3, Plan 1 Task 5,
// the user's board S1/S2 panel): a FoldRow in the part's panel, above its גימור — the part's gallery as
// tiles ("לפי הציור" first, which clears the form; "משלכם" last, the outline drawn in part mode), the
// way into part mode ("עריכת הצורה"), and the part's measures as the room built them, read-only
// ("מחושב" — typed sizes are Plan 2's). A pick is one undo step; what is stored is the form alone
// (lib/catalog/part-forms.ts), the build reshapes itself (lib/scene/part-forms.ts withForms).
import { Shapes } from "lucide-react";
import type { RevolvePoint } from "@/lib/catalog/types";
import type { PartKey } from "@/lib/catalog/part-registry";
import type { SymbolKind } from "@/lib/catalog/symbols";
import { formWords, turnedGallery, type PartForm } from "@/lib/catalog/part-forms";
import type { PartEnvelope } from "@/lib/scene/pieces";
import { FoldRow } from "@/components/fold-row";
import { Button } from "@/components/button";
import { silhouettePath } from "../revolve-editor";

/** What "לפי הציור" draws, and what "משלכם" starts from with no preset picked: a plain cylinder. */
export const CYLINDER: readonly RevolvePoint[] = [
  { r: 1, z: 0 },
  { r: 1, z: 1 },
];

const TW = 28;
const TH = 36;

/** A length in mm as ס״מ, whole or to one decimal. */
const cm = (mm: number) => String(Math.round(mm) / 10).replace(/\.0$/, "");

export function PartFormCard({
  kind,
  partKey,
  form,
  envelope,
  built,
  open,
  onToggle,
  onPick,
  onEdit,
}: {
  kind: SymbolKind | undefined;
  partKey: PartKey;
  /** The form stored for the part, at the row's level (a form is never per shade). */
  form: PartForm | undefined;
  /** The part's first stack as the room built it (lib/scene/pieces.ts turnableParts), in mm. */
  envelope: PartEnvelope | undefined;
  /** The part's outline as the room built it — what "משלכם" starts from with no preset picked. */
  built?: readonly RevolvePoint[];
  open: boolean;
  onToggle: () => void;
  /** A tile picked: the new form, or null for "לפי הציור". */
  onPick: (form: PartForm | null) => void;
  /** "עריכת הצורה" — the part opens alone, in חזית (part mode). */
  onEdit?: () => void;
}) {
  const gallery = turnedGallery(kind, partKey);
  const drawn = !!form?.profile?.length;
  const preset = gallery.find((p) => p.key === form?.preset);
  const words = formWords(kind, partKey, form);
  // "משלכם" with nothing drawn yet starts from the shape shown: the preset, else the part as built
  // (else a cylinder) — and keeps the preset's name, so the way back to it can be offered.
  const start = preset?.points ?? (built && built.length >= 2 ? built : CYLINDER);
  const own = (): PartForm => ({ ...(preset ? { preset: preset.key } : {}), profile: start.map((p) => ({ ...p })) });
  const tiles: { key: string; label: string; points: readonly RevolvePoint[]; on: boolean; dashed?: boolean; pick: () => void }[] = [
    { key: "__none", label: "לפי הציור", points: CYLINDER, on: !form, dashed: true, pick: () => onPick(null) },
    ...gallery.map((p) => ({ key: p.key, label: p.label, points: p.points, on: !drawn && form?.preset === p.key, pick: () => onPick({ preset: p.key }) })),
    { key: "__own", label: "משלכם", points: drawn ? form!.profile! : start, on: drawn, dashed: true, pick: () => (drawn ? undefined : onPick(own())) },
  ];

  return (
    <FoldRow variant="panel" icon={Shapes} title="צורה" summary={words ?? "לפי הציור"} open={open} onToggle={onToggle}>
      <div className="space-y-3">
        <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="צורת החלק">
          {tiles.map((t) => (
            <button
              key={t.key}
              type="button"
              role="radio"
              aria-checked={t.on}
              title={t.label}
              onClick={t.pick}
              className={
                "flex min-w-0 flex-col items-center gap-0.5 rounded-sm border px-0.5 pb-1 pt-1.5 text-xs transition-colors " +
                (t.on ? "border-accent-line bg-accent-wash font-bold text-accent-deep" : "border-border-soft bg-surface font-semibold text-ink-soft hover:border-accent-line")
              }
            >
              <svg width={TW} height={TH} viewBox={`0 0 ${TW} ${TH}`} aria-hidden>
                <path
                  d={silhouettePath(t.points, TW, TH, 2)}
                  className={t.on ? "fill-accent/25 stroke-accent" : "fill-accent-tint stroke-muted"}
                  strokeWidth={1.4}
                  strokeLinejoin="round"
                  strokeDasharray={t.dashed && !t.on ? "3 2" : undefined}
                />
              </svg>
              <span className="w-full truncate text-center leading-tight">{t.label}</span>
            </button>
          ))}
        </div>
        {onEdit && (
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onEdit}>
              עריכת הצורה
            </Button>
            <span className="text-[13px] text-ink-soft">החלק נפתח לבד, בחזית</span>
          </div>
        )}
        {drawn && preset && (
          <button type="button" className="text-[13px] font-bold text-accent hover:text-accent-hover" onClick={() => onPick({ preset: preset.key })}>
            {`חזרה לצורה ״${preset.label}״ שממנה התחלתם`}
          </button>
        )}
        {envelope && (
          <p className="nums text-[13px] text-muted">{`גובה ${cm(envelope.h)} ס״מ · ⌀ ${cm(2 * envelope.r)} ס״מ · מחושב`}</p>
        )}
      </div>
    </FoldRow>
  );
}

"use client";
// A TURNED PART'S "צורה" (spec docs/superpowers/specs/2026-12-08-part-shapes-design.md §3, Plan 1 Task 5,
// the user's board S1/S2 panel): a FoldRow in the part's panel, above its גימור — the part's gallery as
// tiles ("לפי הציור" first, which clears the form; "משלכם" last, the outline drawn in part mode) and the
// way into part mode ("עריכת הצורה"). Its measures are a group of their own under it (./size-fields.tsx,
// Plan 3: צורה · מידות · גימור). A pick is one undo step; what is stored is the form alone
// (lib/catalog/part-forms.ts), the build reshapes itself (lib/scene/part-forms.ts withForms). Under the
// gallery, "שמורות": the business's saved outlines (./saved-tiles.tsx, part shapes Plan 8), and under
// "עריכת הצורה", "שמירה בספרייה" — never on a ring's section (a rim takes no saved outline).
import { Shapes } from "lucide-react";
import type { RevolvePoint } from "@/lib/catalog/types";
import type { PartKey } from "@/lib/catalog/part-registry";
import type { SymbolKind } from "@/lib/catalog/symbols";
import { formWords, turnedGallery, type PartForm } from "@/lib/catalog/part-forms";
import { FoldRow } from "@/components/fold-row";
import { Button } from "@/components/button";
import { silhouettePath } from "../revolve-editor";
import { ShapeTile } from "./shape-tile";
import { SavedTiles, type FormLibraryProps } from "./saved-tiles";
import { SaveToLibrary } from "./library-save";

/** What "לפי הציור" draws, and what "משלכם" starts from with no preset picked: a plain cylinder. */
export const CYLINDER: readonly RevolvePoint[] = [
  { r: 1, z: 0 },
  { r: 1, z: 1 },
];

const TW = 28;
const TH = 36;

/** A ring's SECTION as a tile (a vase's rim — plan 2026-12-16 part shapes 7, G13): the cut through it on
 *  both sides of its opening, as a section drawing shows a ring — `points` in the band's unit square (u
 *  across from its inside, z up), the right side as drawn and the left mirrored. */
function sectionPath(points: readonly RevolvePoint[], w: number, h: number, pad: number): string {
  const gap = 6;
  const side = (w - 2 * pad - gap) / 2;
  const loop = (sign: 1 | -1) =>
    points.map((p, i) => `${i ? "L" : "M"}${(w / 2 + sign * (gap / 2 + p.r * side)).toFixed(1)},${(h - pad - p.z * (h - 2 * pad)).toFixed(1)}`).join(" ") + " Z";
  return `${loop(1)} ${loop(-1)}`;
}

export function PartFormCard({
  kind,
  partKey,
  form,
  built,
  open,
  onToggle,
  onPick,
  onEdit,
  section = false,
  saved,
  onApply,
  onSave,
  canSave,
  onManage,
  saveName,
}: FormLibraryProps<{ id: string; name: string; form: PartForm }> & {
  kind: SymbolKind | undefined;
  partKey: PartKey;
  /** The form stored for the part, at the row's level (a form is never per shade). */
  form: PartForm | undefined;
  /** The part's outline as the room built it — what "משלכם" starts from with no preset picked. */
  built?: readonly RevolvePoint[];
  open: boolean;
  onToggle: () => void;
  /** A tile picked: the new form, or null for "לפי הציור". */
  onPick: (form: PartForm | null) => void;
  /** "עריכת הצורה" — the part opens alone, in חזית (part mode). */
  onEdit?: () => void;
  /** The part is a RING whose tiles are its section (a vase's rim): drawn as a section, and offered no
   *  "משלכם" and no part mode — part mode draws a line from the axis, which a ring has not. */
  section?: boolean;
}) {
  const gallery = turnedGallery(kind, partKey);
  const drawn = !!form?.profile?.length;
  const preset = gallery.find((p) => p.key === form?.preset);
  const words = formWords(kind, partKey, form);
  // "משלכם" with nothing drawn yet starts from the shape shown: the preset, else the part as built
  // (else a cylinder) — and keeps the preset's name, so the way back to it can be offered.
  const start = preset?.points ?? (built && built.length >= 2 ? built : CYLINDER);
  const own = (): PartForm => ({ ...(preset ? { preset: preset.key } : {}), profile: start.map((p) => ({ ...p })) });
  // A picked tile does nothing on a click (ShapeTile): re-picking is no undo step.
  // A ring as built is its gallery's first section (a rim: the round bead it is built as).
  const tiles: { key: string; label: string; points: readonly RevolvePoint[]; on: boolean; dashed?: boolean; pick: () => void }[] = [
    { key: "__none", label: "לפי הציור", points: section ? (gallery[0]?.points ?? CYLINDER) : CYLINDER, on: !form, dashed: true, pick: () => onPick(null) },
    ...gallery.map((p) => ({ key: p.key, label: p.label, points: p.points, on: !drawn && form?.preset === p.key, pick: () => onPick({ preset: p.key }) })),
    ...(section ? [] : [{ key: "__own", label: "משלכם", points: drawn ? form!.profile! : start, on: drawn, dashed: true, pick: () => onPick(own()) }]),
  ];
  const edit = section ? undefined : onEdit;

  return (
    <FoldRow variant="panel" icon={Shapes} title="צורה" summary={words ?? "לפי הציור"} open={open} onToggle={onToggle}>
      <div className="space-y-3">
        <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="צורת החלק">
          {tiles.map((t) => (
            <ShapeTile key={t.key} label={t.label} on={t.on} dashed={t.dashed} onPick={t.pick}>
              <svg width={TW} height={TH} viewBox={`0 0 ${TW} ${TH}`} aria-hidden>
                <path d={section ? sectionPath(t.points, TW, TH, 2) : silhouettePath(t.points, TW, TH, 2)} strokeWidth={1.4} strokeLinejoin="round" />
              </svg>
            </ShapeTile>
          ))}
        </div>
        {!section && (
          <SavedTiles
            saved={saved}
            cols={4}
            onApply={onApply}
            onManage={onManage}
            draw={(s) => (
              <svg width={TW} height={TH} viewBox={`0 0 ${TW} ${TH}`} aria-hidden>
                <path d={silhouettePath(s.form.profile ?? CYLINDER, TW, TH, 2)} strokeWidth={1.4} strokeLinejoin="round" />
              </svg>
            )}
          />
        )}
        {edit && (
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={edit}>
              עריכת הצורה
            </Button>
            <span className="text-[13px] text-ink-soft">החלק נפתח לבד, בחזית</span>
          </div>
        )}
        {!section && canSave && onSave && <SaveToLibrary defaultName={saveName ?? ""} onSave={onSave} />}
        {drawn && preset && (
          <button type="button" className="text-[13px] font-bold text-accent hover:text-accent-hover" onClick={() => onPick({ preset: preset.key })}>
            {`חזרה לצורה ״${preset.label}״ שממנה התחלתם`}
          </button>
        )}
      </div>
    </FoldRow>
  );
}

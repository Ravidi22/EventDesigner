"use client";
// THE FINISH CARD (Plan 2, board ב) — what one level of one part is finished in: a sample of it as
// built, then its colour, material, shine, pattern, relief and open frame, each only where the 3D
// reads it (lib/catalog/part-fields.ts). The card edits what THIS level states (finish-edit.ts
// `finishAt`); every field it leaves empty shows what it inherits, and every field it states wears a
// reset back to the inheritance — and, in a shade, the accent dot that says it differs there.
// Used on a recipe part or slot, on the root (whose colour is the shade's swatch — `colourField`) and
// on a drawn shape.
//
// THE LIBRARY (part shapes Plan 8, Q3a): "שמירת הגימור" at the card's foot keeps what the sample SHOWS
// (`finishToSave`), and "שמורות" under the sample offers the business's saved finishes, each already
// narrowed by the editor to the fields this part offers. A swatch REPLACES this level's own finish
// with it — one undo step, the editor's (`onApply`).
import type { ReactNode } from "react";
import { Paintbrush, RotateCcw } from "lucide-react";
import { fillFrom, SHINE_LABEL, SHINES, withTone, type Finish, type Shine } from "@/lib/catalog/finish";
import { finishWords } from "@/lib/catalog/finish-edit";
import { isMaterial, MATERIAL_LABEL, MATERIAL_TONE, MATERIALS, type Material } from "@/lib/catalog/material";
import type { FinishField } from "@/lib/catalog/part-fields";
import type { TreeRow } from "@/lib/catalog/editor-tree";
import { FoldRow } from "@/components/fold-row";
import { ColorField } from "@/components/style-fields";
import { Select } from "@/components/select";
import { Segmented } from "@/components/segmented";
import { SwitchRow } from "@/components/toggle";
import { IconButton } from "@/components/icon-button";
import { inlineLabelClassName } from "@/components/control";
import { finishToLibrary } from "@/lib/catalog/library";
import { Tooltip } from "@/components/tooltip";
import { FinishSwatch } from "./finish-swatch";
import { SaveToLibrary } from "./library-save";
import { SavedHeading } from "./library-manage-dialog";
import { ImageCard, PATTERN_NAME, PatternFields, repeatLine } from "./pattern-fields";
import { ReliefFields } from "../glass-fields";

/** A gesture: "live" = a colour picker moving (fold into one step), "commit" = it settled. */
export type FinishGesture = "live" | "commit";

/** What the part is built in: `value` over `inherited`, field by field (a pattern whole), its "tone"
 *  settled to its colour — finish.ts resolveFinish's rule. */
export function resolvedOf(value: Finish, inherited: Finish): Finish {
  const out: Finish = { ...value };
  fillFrom(out, inherited);
  if (out.pattern && out.colour) out.pattern = withTone(out.pattern, out.colour as `#${string}`);
  return out;
}

/** A finish as a swatch's look, its colour falling back to `tone`, then to its material's own tone —
 *  the order the room builds it in. */
export const lookOfFinish = (f: Finish, tone: string | undefined): TreeRow["look"] => ({ colour: f.colour ?? tone ?? (f.material ? MATERIAL_TONE[f.material] : undefined), pattern: f.pattern, material: f.material });

/** What "שמירת הגימור" keeps (Q3a): what the sample SHOWS, so it looks the same on the next part —
 *  the finish as resolved, inherited fields included, and the card's `tone` (the shade's swatch; a
 *  drawn shape's fill) as its colour when it has none of its own: the root's, whose colour is the
 *  swatch, included. Null when it says nothing. Computed ONCE, in the card: the button's state and
 *  the finish handed to `onSave` are the same value. */
export function finishToSave(resolved: Finish, tone: string | undefined): Finish | null {
  return finishToLibrary(tone && !resolved.colour ? { ...resolved, colour: tone as `#${string}` } : resolved);
}

const isGlass = (m: Material | undefined) => !!m && (m.startsWith("glass-") || m === "crystal");

/** The sample's first line: the pattern and its colour count, else the material. */
function sampleHead(f: Finish): string {
  const p = f.pattern;
  if (p && p.kind !== "plain") return p.kind === "stripes" ? `פסים · ${p.colours.length} צבעים` : PATTERN_NAME[p.kind];
  return f.material ? MATERIAL_LABEL[f.material] : "חלק";
}

/** A field under its own label row: the label, the accent dot BESIDE it while the field is stated in
 *  this shade, and at the row's end the reset back to the inheritance while it is stated at this level.
 *  The control under it draws no label of its own. */
function Field({ label, stated, shaded, onReset, children }: { label: string; stated: boolean; shaded: boolean; onReset: () => void; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1 flex min-h-6 items-center gap-1.5">
        <span className="text-xs font-medium text-ink-soft">{label}</span>
        {stated && shaded && <Dot />}
        {stated && <Reset onReset={onReset} />}
      </div>
      {children}
    </div>
  );
}

const Dot = () => <span aria-label="שונה בגוון הזה" title="שונה בגוון הזה" className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />;
const Reset = ({ onReset }: { onReset: () => void }) => (
  <IconButton label="חזרה לירושה" className="ms-auto !p-0.5" onClick={onReset}>
    <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
  </IconButton>
);

export function FinishCard({
  title,
  value,
  inherited,
  fields,
  tone,
  onChange,
  colourField,
  inheritLabel,
  shaded = false,
  glassDefault = false,
  open,
  onToggle,
  saved,
  onApply,
  onSave,
  onManage,
}: {
  title: string;
  /** What this level states (finish-edit.ts finishAt / shapeFinishAt). */
  value: Finish;
  /** What it resolves to without this level — the placeholders. */
  inherited: Finish;
  fields: readonly FinishField[];
  /** The colour the part is built in when nothing says one: the shown shade's swatch. */
  tone?: string;
  /** A patch to this level (a field given as undefined is removed; null clears the level); a
   *  "commit" closes the live gesture and carries nothing to write. */
  onChange: (patch: Partial<Finish> | null, gesture?: FinishGesture) => void;
  /** Replaces the colour row — the root's, which is the shade's swatch. */
  colourField?: ReactNode;
  /** "כמו המסגרת", "לפי הקטגוריה" — what an empty field means here. */
  inheritLabel: string;
  /** The level is one shade: a stated field wears the accent dot. */
  shaded?: boolean;
  /** The part is built as glass or crystal when nothing states a material (a glass vase, a lamp's
   *  glass base) — its relief is offered then too, as the old "זכוכית" group always was. */
  glassDefault?: boolean;
  open: boolean;
  onToggle: () => void;
  /** The library's finishes this part can take, each narrowed to its fields (library.ts
   *  finishForPart) — "שמורות" shows while there is one. */
  saved?: { id: string; name: string; finish: Finish }[];
  /** A saved finish picked: it REPLACES this level's own finish — one undo step (Q3a). */
  onApply?: (finish: Finish) => void;
  /** "שמירת הגימור" — the editor saves `finish` (the card's `finishToSave`) under `name`; true, or
   *  why not. Called only with a finish that says something. */
  onSave?: (name: string, finish: Finish) => Promise<true | string>;
  /** "ניהול הספרייה" from the "…" over "שמורות". */
  onManage?: () => void;
}) {
  const resolved = resolvedOf(value, inherited);
  const has = (f: FinishField) => fields.includes(f);
  const stated = Object.keys(value).length > 0;
  const reset = (field: keyof Finish) => () => onChange({ [field]: undefined });
  const repeat = repeatLine(resolved.pattern);
  const rest = finishWords({ ...resolved, pattern: undefined });
  // What the sample shows, as the library keeps it — the ONE answer to both "may it save" and "what".
  const toSave = onSave ? finishToSave(resolved, tone) : null;
  const summary = (
    <>
      <FinishSwatch look={lookOfFinish(resolved, tone)} size={14} shape="circle" />
      <span className="truncate">{stated ? finishWords(resolved) || "צבע משלו" : inheritLabel}</span>
    </>
  );
  return (
    <FoldRow variant="panel" open={open} onToggle={onToggle} icon={Paintbrush} title={title} summary={summary}>
      <div className="space-y-3">
        {/* The sample: the finish as built, and what it is in words. */}
        <div className="flex items-center gap-3">
          <FinishSwatch look={lookOfFinish(resolved, tone)} size={96} shape="card" />
          <div className="min-w-0 space-y-1 text-xs">
            <div className="font-bold text-ink">{sampleHead(resolved)}</div>
            {repeat && <div className="nums text-muted">{repeat}</div>}
            {rest && <div className="text-muted">{rest}</div>}
          </div>
        </div>

        {/* The business's saved finishes: a swatch replaces this level's finish with it. */}
        {!!saved?.length && (
          <div>
            {onManage ? <SavedHeading title="שמורות" onManage={onManage} /> : <div className={`mb-1 ${inlineLabelClassName}`}>שמורות</div>}
            <div className="flex flex-wrap gap-1.5">
              {saved.map((s) => (
                <Tooltip key={s.id} label={s.name}>
                  <button
                    type="button"
                    aria-label={s.name}
                    onClick={() => onApply?.(s.finish)}
                    className="rounded-full outline-none transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none motion-reduce:hover:scale-100"
                  >
                    <FinishSwatch look={lookOfFinish(s.finish, tone)} size={28} shape="circle" />
                  </button>
                </Tooltip>
              ))}
            </div>
          </div>
        )}

        {colourField ??
          (has("colour") && (
            <Field label="צבע" stated={value.colour !== undefined} shaded={shaded} onReset={reset("colour")}>
              <ColorField
                label="צבע"
                hideLabel
                value={value.colour}
                opacity={undefined}
                emptyLabel={inheritLabel}
                onChange={(colour) => onChange({ colour })}
                onLive={(colour) => onChange({ colour }, "live")}
                onCommit={() => onChange({}, "commit")}
                onClear={() => onChange({ colour: undefined })}
                // A picture NEXT TO the colour (EVE-133): the finish's fabric photo — the same pattern
                // the דוגמה select's "תמונת בד" writes, so the two always agree.
                extraTab={
                  has("pattern")
                    ? {
                        label: "תמונה",
                        content: <ImageCard value={value.pattern?.kind === "image" ? value.pattern : undefined} onChange={(pattern, gesture) => onChange({ pattern }, gesture)} />,
                      }
                    : undefined
                }
              />
            </Field>
          ))}

        {has("material") && (
          <Field label="חומר" stated={value.material !== undefined} shaded={shaded} onReset={reset("material")}>
            <Select
              aria-label="חומר"
              value={value.material ?? ""}
              onChange={(v) => onChange({ material: isMaterial(v) ? v : undefined })}
              options={[
                { value: "", label: inherited.material ? `${inheritLabel} · ${MATERIAL_LABEL[inherited.material]}` : inheritLabel },
                ...MATERIALS.map((m) => ({ value: m, label: MATERIAL_LABEL[m] })),
              ]}
            />
          </Field>
        )}

        {has("shine") && (
          <Field label="ברק" stated={value.shine !== undefined} shaded={shaded} onReset={reset("shine")}>
            {/* Nothing is chosen while the shine is inherited. */}
            <Segmented<Shine> label="ברק" hideLabel value={(value.shine ?? "") as Shine} options={SHINES.map((s) => [s, SHINE_LABEL[s]] as [Shine, string])} onChange={(shine) => onChange({ shine })} />
          </Field>
        )}

        {has("pattern") && (
          <Field label="דוגמה" stated={value.pattern !== undefined} shaded={shaded} onReset={reset("pattern")}>
            <PatternFields value={value.pattern} inherited={inherited.pattern} inheritLabel={inheritLabel} tone={resolved.colour ?? tone} onChange={(pattern, gesture) => onChange({ pattern }, gesture)} />
          </Field>
        )}

        {has("relief") && (isGlass(resolved.material) || (!resolved.material && glassDefault)) && (
          <Field label="תבליט" stated={value.relief !== undefined} shaded={shaded} onReset={reset("relief")}>
            <ReliefFields value={value.relief ?? inherited.relief} onChange={(relief) => onChange({ relief })} />
          </Field>
        )}

        {has("open") && (
          // The switch says its own label: its dot and reset stand after it, never over it.
          <div className="flex items-start gap-1.5">
            <div className="min-w-0 flex-1">
              <SwitchRow checked={!!resolved.open} onChange={(on) => onChange({ open: on ? true : undefined })} label="מסגרת פתוחה" hint="צלעות וטבעות בלבד — כלוב, אהיל במבוק." />
            </div>
            {value.open !== undefined && (
              <span className="flex shrink-0 items-center gap-1.5 pt-1">
                {shaded && <Dot />}
                <Reset onReset={reset("open")} />
              </span>
            )}
          </div>
        )}

        {onSave && (
          <SaveToLibrary
            label="שמירת הגימור"
            defaultName={finishWords(resolved) || "גימור"}
            disabled={toSave ? undefined : "אין גימור לשמור"}
            onSave={(name) => (toSave ? onSave(name, toSave) : Promise.resolve("אין גימור לשמור"))}
          />
        )}
      </div>
    </FoldRow>
  );
}

"use client";
// THE FINISH CARD (Plan 2, board ב) — what one level of one part is finished in: a sample of it as
// built, then its colour, material, shine, pattern, relief and open frame, each only where the 3D
// reads it (lib/catalog/part-fields.ts). The card edits what THIS level states (finish-edit.ts
// `finishAt`); every field it leaves empty shows what it inherits, and every field it states wears a
// reset back to the inheritance — and, in a shade, the accent dot that says it differs there.
// Used on a recipe part or slot, on the root (whose colour is the shade's swatch — `colourField`) and
// on a drawn shape.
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
import { fieldLabelClassName } from "@/components/control";
import { FinishSwatch } from "./finish-swatch";
import { PATTERN_NAME, PatternFields, repeatLine } from "./pattern-fields";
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

const isGlass = (m: Material | undefined) => !!m && (m.startsWith("glass-") || m === "crystal");

/** The sample's first line: the pattern and its colour count, else the material. */
function sampleHead(f: Finish): string {
  const p = f.pattern;
  if (p && p.kind !== "plain") return p.kind === "stripes" ? `פסים · ${p.colours.length} צבעים` : PATTERN_NAME[p.kind];
  return f.material ? MATERIAL_LABEL[f.material] : "חלק";
}

/** A field with its dot (stated in this shade) and its reset (stated at this level) at its top end. */
function Field({ stated, shaded, onReset, children }: { stated: boolean; shaded: boolean; onReset: () => void; children: ReactNode }) {
  return (
    <div className="relative">
      {children}
      {stated && (
        <span className="absolute end-0 top-0 flex items-center gap-1">
          {shaded && <span aria-label="שונה בגוון הזה" title="שונה בגוון הזה" className="h-1.5 w-1.5 rounded-full bg-accent" />}
          <IconButton label="חזרה לירושה" className="!p-0.5" onClick={onReset}>
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
          </IconButton>
        </span>
      )}
    </div>
  );
}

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
  open,
  onToggle,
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
  open: boolean;
  onToggle: () => void;
}) {
  const resolved = resolvedOf(value, inherited);
  const has = (f: FinishField) => fields.includes(f);
  const stated = Object.keys(value).length > 0;
  const reset = (field: keyof Finish) => () => onChange({ [field]: undefined });
  const repeat = repeatLine(resolved.pattern);
  const rest = finishWords({ ...resolved, pattern: undefined });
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

        {colourField ??
          (has("colour") && (
            <Field stated={value.colour !== undefined} shaded={shaded} onReset={reset("colour")}>
              <ColorField
                label="צבע"
                value={value.colour}
                opacity={undefined}
                emptyLabel={inheritLabel}
                onChange={(colour) => onChange({ colour })}
                onLive={(colour) => onChange({ colour }, "live")}
                onCommit={() => onChange({}, "commit")}
                onClear={() => onChange({ colour: undefined })}
              />
            </Field>
          ))}

        {has("material") && (
          <Field stated={value.material !== undefined} shaded={shaded} onReset={reset("material")}>
            <span className={fieldLabelClassName}>חומר</span>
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
          <Field stated={value.shine !== undefined} shaded={shaded} onReset={reset("shine")}>
            {/* Nothing is chosen while the shine is inherited. */}
            <Segmented<Shine> label="ברק" value={(value.shine ?? "") as Shine} options={SHINES.map((s) => [s, SHINE_LABEL[s]] as [Shine, string])} onChange={(shine) => onChange({ shine })} />
          </Field>
        )}

        {has("pattern") && (
          <Field stated={value.pattern !== undefined} shaded={shaded} onReset={reset("pattern")}>
            <span className={fieldLabelClassName}>דוגמה</span>
            <PatternFields value={value.pattern} inherited={inherited.pattern} inheritLabel={inheritLabel} tone={resolved.colour ?? tone} onChange={(pattern, gesture) => onChange({ pattern }, gesture)} />
          </Field>
        )}

        {has("relief") && isGlass(resolved.material) && (
          <Field stated={value.relief !== undefined} shaded={shaded} onReset={reset("relief")}>
            <span className={fieldLabelClassName}>תבליט</span>
            <ReliefFields value={value.relief ?? inherited.relief} onChange={(relief) => onChange({ relief })} />
          </Field>
        )}

        {has("open") && (
          <Field stated={value.open !== undefined} shaded={shaded} onReset={reset("open")}>
            <SwitchRow checked={!!resolved.open} onChange={(on) => onChange({ open: on ? true : undefined })} label="מסגרת פתוחה" hint="צלעות וטבעות בלבד — כלוב, אהיל במבוק." />
          </Field>
        )}
      </div>
    </FoldRow>
  );
}

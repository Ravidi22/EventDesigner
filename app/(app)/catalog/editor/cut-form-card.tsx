"use client";
// A CHAIR'S SEAT OR BACK — ITS "צורה" (plan docs/superpowers/plans/2026-12-11-part-shapes-4-cut.md Task 8,
// C10–C13; board S4's panel): the card of a chair's seat, back and back fill, in the part's panel above
// its גימור.
//
//  1. The outline gallery as tiles in three columns (lib/catalog/part-forms.ts cutGallery), "משלכם" last
//     and dashed — the outline shown, kept as the part's own drawing. The arrows move between the tiles
//     (→ the previous, RTL); Space or Enter picks.
//  2. "עובי (ס״מ)", to one decimal, stored as whole mm (C13).
//  3. שוליים: ישר · מעוגל · גילוף (C12).
//  4. "פתחים N": a row per opening — its glyph, its name, its fill in words — and a bin that takes it out;
//     for the opening picked, מילוי: ריק · קש · שבכה · בד (C11).
//  5. "+ פתח" (an empty אליפסה at the outline's middle) and "עריכת הצורה" (part mode, ./cut-form-view.tsx).
//  6. Under the gallery, "שמורות": the business's saved cuts — outline, thickness, edge and openings
//     (./saved-tiles.tsx, part shapes Plan 8), moved through with the gallery's arrows; under "עריכת
//     הצורה", "שמירה בספרייה".
//
// The cushion has no card: it takes the seat's outline (C10; its tree row reads "כצורת המושב").
// Until the first edit the card shows the part AS BUILT ("כפי שנבנה", ruling T5-c), and the first edit
// writes the shape it starts from explicitly. Every edit is lib/catalog/cut-edit.ts and ONE `onChange` —
// one undo step, refused when it would leave an opening outside its outline (ruling T8-a). A removal is a
// danger bin and asks nothing: the step is undone like any other (ruling T8-b). No price here.
import { useState, type KeyboardEvent } from "react";
import { Plus, Shapes, Trash2 } from "lucide-react";
import type { Point } from "@/lib/design-document/types";
import type { PartKey } from "@/lib/catalog/part-registry";
import type { SymbolKind } from "@/lib/catalog/symbols";
import { CUT_EDGES, EDGE_LABEL, FILL_LABEL, OPENING_FILLS, OPENINGS_MAX, cutGallery, formWords, type CutEdge, type OpeningFill, type PartForm } from "@/lib/catalog/part-forms";
import { addedHole, cutShapeOf, holeName, pickedOwn, pickedTile, withEdge, withFill, withThickness, withoutHole, type CutTake } from "@/lib/catalog/cut-edit";
import { outlineBox } from "@/lib/catalog/cut-outline";
import type { Outline } from "@/lib/catalog/stones";
import type { CutView } from "@/lib/scene/pieces";
import { FoldRow } from "@/components/fold-row";
import { Button } from "@/components/button";
import { NumberField } from "@/components/number-field";
import { Segmented } from "@/components/segmented";
import { fieldLabelClassName } from "@/components/control";
import { tabKeyTarget } from "@/components/tab-keys";
import { ShapeTile } from "./shape-tile";
import { SavedTiles, type FormLibraryProps } from "./saved-tiles";
import { SaveToLibrary } from "./library-save";

const TW = 28;
const TH = 36;
const COLS = 3;

/** An outline (fractions, y up) and its holes as ONE path in a `bw` × `bh` box, fitted with the part's
 *  proportions (`aspect` = its width over its height, mm) kept — the holes cut out (evenodd). */
export function cutPath(o: Outline, holes: readonly Outline[], aspect: number, bw: number, bh: number, pad: number): string {
  const b = outlineBox(o);
  const w = Math.max((b.maxX - b.minX) * aspect, 1e-3);
  const h = Math.max(b.maxY - b.minY, 1e-3);
  const k = Math.min((bw - 2 * pad) / w, (bh - 2 * pad) / h);
  const ox = (bw - w * k) / 2;
  const oy = (bh + h * k) / 2;
  const at = (p: Point) => `${(ox + (p.x - b.minX) * aspect * k).toFixed(1)} ${(oy - (p.y - b.minY) * k).toFixed(1)}`;
  const one = (q: Outline) => {
    const n = q.points.length;
    let d = `M${at(q.points[0])}`;
    for (let e = 0; e < n; e++) {
      const c = q.curves[e];
      const to = q.points[(e + 1) % n];
      d += c ? `C${at(c.c1)} ${at(c.c2)} ${at(to)}` : `L${at(to)}`;
    }
    return d + "Z";
  };
  return [o, ...holes].map(one).join("");
}

/** The tile the arrows move to from tile `i` of `n` in a grid of COLS laid right to left: ← and → as a tab
 *  row reads them (→ the previous), ↑ and ↓ a row. */
function gridKeyTarget(key: string, i: number, n: number): number | null {
  if (key === "ArrowDown") return Math.min(n - 1, i + COLS);
  if (key === "ArrowUp") return Math.max(0, i - COLS);
  return tabKeyTarget(key, i, n);
}

export function CutFormCard({
  kind,
  partKey,
  form,
  view,
  opening,
  onOpening,
  open,
  onToggle,
  onChange,
  onEdit,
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
  /** The part's frame as built and the item round it (lib/scene/pieces.ts cutViewsOf). */
  view: CutView;
  /** The opening picked (its fill shows), or null. */
  opening: number | null;
  onOpening: (i: number | null) => void;
  open: boolean;
  onToggle: () => void;
  /** The new form — one undo step when "changed"; "same" changes nothing and says nothing; "refused"
   *  (it would lose what was asked) is said under the card. */
  onChange: (next: PartForm) => CutTake;
  /** "עריכת הצורה" — the part opens alone (part mode). */
  onEdit: () => void;
}) {
  const [refusal, setRefusal] = useState<string | null>(null);
  const shape = cutShapeOf(kind, partKey, form, view.round);
  const size = { w: view.w, h: view.h };
  const aspect = view.w / Math.max(view.h, 1);
  const change = (next: PartForm | null, why = "אי אפשר לשמור את השינוי הזה") => {
    if (!next) return;
    setRefusal(onChange(next) === "refused" ? why : null);
  };

  // ── the gallery ──
  const tiles = [
    ...cutGallery(kind, partKey).map((p) => ({
      key: p.key,
      label: p.label,
      outline: { points: p.outline, curves: p.edgeCurves },
      holes: (p.openings ?? []).map((o) => ({ points: o.outline, curves: o.edgeCurves ?? o.outline.map(() => null) })),
      on: !shape.asBuilt && !shape.drawn && shape.preset === p.key,
      dashed: false,
      pick: () => {
        // The tile already on: nothing to do (no step, no message).
        if (!shape.asBuilt && !shape.drawn && shape.preset === p.key) return;
        // The openings may change wholesale (a ladder's slots): nothing stays picked.
        onOpening(null);
        change(pickedTile(kind, partKey, form, shape, p));
      },
    })),
    {
      key: "__own",
      label: "משלכם",
      outline: shape.outline,
      holes: shape.openings.map((h) => h.outline),
      on: shape.drawn,
      dashed: true,
      pick: () => {
        if (!shape.drawn) change(pickedOwn(kind, partKey, form, shape));
      },
    },
  ];
  // The picked tile, else the first, is the one Tab reaches; the arrows move the focus (a pick is an undo
  // step, so moving never picks).
  const tabbed = Math.max(0, tiles.findIndex((t) => t.on));
  const onTileKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    const all = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=radio]")];
    const i = all.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    const to = gridKeyTarget(e.key, i, all.length);
    if (to === null) return;
    e.preventDefault();
    all[to].focus();
  };

  // ── thickness and edge ──
  const builtMm = Math.round(view.t);
  const thickMm = form?.thicknessMm ?? builtMm;
  const setThick = (cm: number) => {
    if (Math.round(cm * 10) === thickMm) return;
    change(withThickness(kind, partKey, form, shape, cm));
  };
  const edge: CutEdge = form?.edge ?? "straight";

  // ── the openings ──
  const n = shape.openings.length;
  const sel = opening !== null && opening < n ? opening : null;
  const names = shape.openings.map((h) => holeName(h.outline, size));
  // The opening rows are one radio group: the arrows move AND pick (picking an opening is no undo step).
  const onRowKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!n || (e.target as Element).getAttribute("role") !== "radio") return;
    const i = sel ?? 0;
    const to = e.key === "ArrowDown" ? Math.min(n - 1, i + 1) : e.key === "ArrowUp" ? Math.max(0, i - 1) : tabKeyTarget(e.key, i, n);
    if (to === null) return;
    e.preventDefault();
    onOpening(to);
    e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=radio]")[to]?.focus();
  };
  const addOne = () => {
    const made = addedHole(kind, partKey, form, shape, size);
    if (!made) return setRefusal("אין מקום לפתח באמצע הצורה — בעריכת הצורה, לחיצה כפולה בתוך הצורה פותחת פתח במקום אחר");
    if (onChange(made.form) === "changed") {
      setRefusal(null);
      onOpening(made.index);
    }
  };
  const remove = (i: number) => {
    change(withoutHole(kind, partKey, form, shape, i));
    onOpening(null);
  };

  return (
    <FoldRow variant="panel" icon={Shapes} title="צורה" summary={formWords(kind, partKey, form) ?? "כפי שנבנה"} open={open} onToggle={onToggle}>
      <div className="space-y-3.5">
        <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="קו המתאר" onKeyDown={onTileKeys}>
          {tiles.map((t, i) => (
            <ShapeTile key={t.key} label={t.label} on={t.on} dashed={t.dashed} tabIndex={i === tabbed ? 0 : -1} onPick={t.pick}>
              <svg width={TW} height={TH} viewBox={`0 0 ${TW} ${TH}`} aria-hidden>
                <path d={cutPath(t.outline, t.holes, aspect, TW, TH, 3)} fillRule="evenodd" strokeWidth={1.4} strokeLinejoin="round" />
              </svg>
            </ShapeTile>
          ))}
        </div>
        <SavedTiles
          saved={saved}
          cols={3}
          onApply={
            onApply &&
            ((id) => {
              // The openings may change wholesale, as a tile's do: nothing stays picked.
              const why = onApply(id);
              if (!why) {
                onOpening(null);
                setRefusal(null);
              }
              return why;
            })
          }
          onManage={onManage}
          onKeyDown={onTileKeys}
          draw={(s) => (
            <svg width={TW} height={TH} viewBox={`0 0 ${TW} ${TH}`} aria-hidden>
              <path
                d={cutPath(
                  s.form.outline ? { points: s.form.outline, curves: s.form.edgeCurves ?? s.form.outline.map(() => null) } : shape.outline,
                  (s.form.openings ?? []).map((o) => ({ points: o.outline, curves: o.edgeCurves ?? o.outline.map(() => null) })),
                  aspect,
                  TW,
                  TH,
                  3,
                )}
                fillRule="evenodd"
                strokeWidth={1.4}
                strokeLinejoin="round"
              />
            </svg>
          )}
        />
        {shape.asBuilt && <p className="text-[13px] text-ink-soft">כפי שנבנה — השינוי הראשון קובע את הצורה</p>}

        <NumberField
          layout="inline"
          label="עובי (ס״מ)"
          wrapperClassName="justify-between"
          className="w-16"
          decimals={1}
          min={0.5}
          max={20}
          commitOnBlur
          value={thickMm / 10}
          onChange={setThick}
        />
        <Segmented label="שוליים" value={edge} options={CUT_EDGES.map((e) => [e, EDGE_LABEL[e]] as const)} onChange={(e) => e !== edge && change(withEdge(kind, partKey, form, shape, e))} />

        <div>
          <span className={fieldLabelClassName}>
            פתחים <span className="nums">{n}</span>
          </span>
          {n > 0 && (
            <div role="radiogroup" aria-label="פתחים" className="space-y-1" onKeyDown={onRowKeys}>
              {shape.openings.map((h, i) => {
                const on = i === sel;
                return (
                  <div key={i} className="flex items-center gap-1.5">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={on}
                      tabIndex={i === (sel ?? 0) ? 0 : -1}
                      onClick={() => onOpening(on ? null : i)}
                      className={
                        "flex h-8 min-w-0 flex-1 items-center gap-2 rounded-sm border px-2 text-[13px] transition-colors " +
                        (on ? "border-accent-line bg-accent-wash font-bold text-accent-deep" : "border-border-soft bg-surface text-ink hover:border-accent-line")
                      }
                    >
                      <svg width={16} height={16} viewBox="0 0 16 16" aria-hidden className="shrink-0">
                        <path d={cutPath(h.outline, [], aspect, 16, 16, 1.5)} className={on ? "fill-accent/25 stroke-accent" : "fill-accent-tint stroke-muted"} strokeWidth={1.2} />
                      </svg>
                      <span className="truncate">{names[i]}</span>
                      <span className="ms-auto shrink-0 text-xs font-normal text-ink-soft">{FILL_LABEL[h.fill]}</span>
                    </button>
                    <Button type="button" variant="danger" size="sm" aria-label={`הסרת הפתח ״${names[i]}״ (${i + 1})`} title="הסרת הפתח" icon={<Trash2 className="h-4 w-4" />} onClick={() => remove(i)} />
                  </div>
                );
              })}
            </div>
          )}
          {sel !== null && (
            <div className="mt-2.5">
              <Segmented<OpeningFill>
                label="מילוי"
                value={shape.openings[sel].fill}
                options={OPENING_FILLS.map((f) => [f, FILL_LABEL[f]] as const)}
                onChange={(f) => f !== shape.openings[sel].fill && change(withFill(kind, partKey, form, shape, sel, f))}
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" icon={<Plus className="h-4 w-4" />} disabled={n >= OPENINGS_MAX} title={n >= OPENINGS_MAX ? `אפשר עד ${OPENINGS_MAX} פתחים` : undefined} onClick={addOne}>
            פתח
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={onEdit}>
            עריכת הצורה
          </Button>
        </div>
        {canSave && onSave && <SaveToLibrary defaultName={saveName ?? ""} onSave={onSave} />}
        <p className="text-[13px] text-ink-soft" aria-live="polite">
          {refusal ?? `החלק נפתח לבד, ${view.view === "top" ? "מלמעלה" : "בחזית"}`}
        </p>
      </div>
    </FoldRow>
  );
}

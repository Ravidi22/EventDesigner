"use client";
// AN ARM'S PANEL (spec docs/superpowers/specs/2026-12-08-part-shapes-design.md §3, Plan 2 Task 6, the
// user's board S3 aside): four FoldRows in the part's panel, above its גימור — צורה (the line gallery as
// tiles, "לפי הציור" first, which clears the line alone; "משלכם" last, the line drawn in part mode; the
// way into part mode), חתך ועובי (five sections, the two diameters typed in מ״מ, what runs along it),
// חיבורים (what the arm starts from and what rides its end — READ, never chosen, P5) and מידות (its reach
// and rise as the room built them, "מחושב"). Every pick and every committed number is ONE undo step;
// what is stored is the form alone (lib/catalog/part-forms.ts), cleaned as a save would clean it.
import { useState } from "react";
import { CircleDot, Link2, Ruler, Shapes } from "lucide-react";
import type { PartKey } from "@/lib/catalog/part-registry";
import type { SymbolKind } from "@/lib/catalog/symbols";
import { cleanForms, formWords, ORNAMENT_LABEL, ROD_SECTIONS, rodGallery, SECTION_LABEL, type PartForm, type RodCurve, type RodOrnament, type RodPath, type RodSection } from "@/lib/catalog/part-forms";
import { sampledPath } from "@/lib/catalog/rod-path";
import type { RodView } from "@/lib/scene/pieces";
import { FoldRow } from "@/components/fold-row";
import { Button } from "@/components/button";
import { NumberField } from "@/components/number-field";
import { Segmented } from "@/components/segmented";

const TW = 28;
const TH = 36;
/** The tile's margin around the line (px). */
const PAD = 3;

/** Board S3's section drawings, in a 26-unit box. */
const SECTION_D: Record<RodSection, string> = {
  round: "M13 4a9 9 0 1 1 0 18a9 9 0 1 1 0-18z",
  square: "M5 5h16v16H5z",
  flat: "M3 10h20v6H3z",
  rope: "M9 6a6 6 0 1 1 0 12a6 6 0 1 1 0-12zM17 8a6 6 0 1 1 0 12a6 6 0 1 1 0-12z",
  ornate: "M13 3l3 5 6 1-4 5 1 7-6-3-6 3 1-7-4-5 6-1z",
};

const ORNAMENTS: readonly (readonly ["none" | RodOrnament, string])[] = [
  ["none", "ללא"],
  ["leaves", ORNAMENT_LABEL.leaves],
  ["beads", ORNAMENT_LABEL.beads],
];

/** A line copied — a gallery's arrays are shared, never handed to a form that will be edited. */
const copied = (p: RodPath): Pick<PartForm, "path" | "edgeCurves"> => ({
  path: p.points.map((q) => ({ ...q })),
  edgeCurves: p.curves.map((c): RodCurve | null => (c ? { c1: { ...c.c1 }, c2: { ...c.c2 } } : null)),
});

/** The form without its line: what "לפי הציור" and a gallery pick keep (section, thickness, ornament). */
function withoutLine(form: PartForm | undefined): PartForm {
  const rest: PartForm = { ...form };
  delete rest.path;
  delete rest.edgeCurves;
  delete rest.preset;
  return rest;
}

/** A line drawn in a tile: the chord frame fitted in, its start at the RIGHT reaching left (RTL, as part
 *  mode draws it), up up; and the scale (px per chord length) the thickness is drawn at. */
function tileLine(p: RodPath): { d: string; scale: number } {
  const pts = sampledPath(p, 10);
  const xs = pts.map((q) => q.x);
  const ys = pts.map((q) => q.y);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const scale = Math.min((TW - 2 * PAD) / Math.max(x1 - x0, 1e-3), (TH - 2 * PAD) / Math.max(y1 - y0, 1e-3));
  const ox = (TW + (x1 - x0) * scale) / 2;
  const oy = (TH + (y1 - y0) * scale) / 2;
  const d = pts.map((q, i) => `${i ? "L" : "M"}${(ox - (q.x - x0) * scale).toFixed(1)} ${(oy - (q.y - y0) * scale).toFixed(1)}`).join("");
  return { d, scale };
}

export function RodFormCard({
  kind,
  partKey,
  form,
  view,
  labelOf,
  onPick,
  onEdit,
}: {
  kind: SymbolKind | undefined;
  partKey: PartKey;
  /** The form stored for the arm, at the row's level (a form is never per shade). */
  form: PartForm | undefined;
  /** The arm as the room built it (lib/scene/pieces.ts rodParts) — its longest run. */
  view: RodView;
  /** A part's name as the tree shows it; "" when it has none (a frame, a tier — never shown raw). */
  labelOf: (key: PartKey) => string;
  /** The new form, or null when nothing is left of it — one undo step. */
  onPick: (form: PartForm | null) => void;
  /** "עריכת הצורה" — the arm opens alone, in חזית (part mode). */
  onEdit: () => void;
}) {
  const [open, setOpen] = useState({ shape: true, section: true, joins: true, size: false });
  const toggle = (k: keyof typeof open) => () => setOpen((o) => ({ ...o, [k]: !o[k] }));

  /** A form as a save would keep it (cleanForms: thickness held to 2–60 whole mm), or null when empty. */
  const pick = (next: PartForm) => onPick(cleanForms(kind, { [partKey]: next })?.[partKey] ?? null);

  // ── צורה ──
  const gallery = rodGallery(kind, partKey);
  const drawn = (form?.path?.length ?? 0) >= 2;
  const preset = gallery.find((p) => p.key === form?.preset);
  const seed: RodPath = preset ? { points: preset.path, curves: preset.edgeCurves } : view.builtPath;
  const ownLine: RodPath = drawn ? { points: form!.path!, curves: form!.edgeCurves ?? form!.path!.slice(1).map(() => null) } : seed;
  // The thickness the tiles draw: the arm's mean diameter now, at each tile's own scale.
  const built = view.thickMm;
  const thick = form?.thickMm ?? [built, built];
  const meanFrac = (thick[0] + thick[1]) / 2 / Math.max(Math.hypot(view.len, view.rise), 1);
  const tiles: { key: string; label: string; line: RodPath; on: boolean; dashed?: boolean; pick: () => void }[] = [
    { key: "__none", label: "לפי הציור", line: view.builtPath, on: !drawn && !preset, dashed: true, pick: () => pick(withoutLine(form)) },
    ...gallery.map((p) => ({ key: p.key, label: p.label, line: { points: p.path, curves: p.edgeCurves }, on: !drawn && form?.preset === p.key, pick: () => pick({ ...withoutLine(form), preset: p.key }) })),
    {
      key: "__own",
      label: "משלכם",
      line: ownLine,
      on: drawn,
      dashed: true,
      pick: () => (drawn ? undefined : pick({ ...withoutLine(form), ...(preset ? { preset: preset.key } : {}), ...copied(seed) })),
    },
  ];

  // ── חתך ועובי ──
  const section = form?.section ?? view.section;
  // A section is stored only where it differs from the arm's own: picking the built one says nothing.
  const pickSection = (s: RodSection) => {
    const next = { ...form };
    if (s === view.section) delete next.section;
    else next.section = s;
    pick(next);
  };
  // A side equal to the built diameter is not stated (its field shows the placeholder); a side typed
  // keeps the other as it is, so the pair is whole; both at the built diameter → no thickMm.
  const stated = form?.thickMm;
  const sideOf = (i: 0 | 1) => (stated && stated[i] !== built ? stated[i] : 0);
  const setSide = (i: 0 | 1, v: number) => {
    const pair: [number, number] = [stated?.[0] ?? built, stated?.[1] ?? built];
    pair[i] = Math.round(v);
    const next = { ...form };
    if (pair[0] === built && pair[1] === built) delete next.thickMm;
    else next.thickMm = pair;
    pick(next);
  };
  // START ← END (lib/catalog/part-forms.ts formWords): in a right-to-left line "←" points from the start to the end.
  const thickWords = thick[0] === thick[1] ? `${thick[0]} מ״מ` : `${thick[0]} ← ${thick[1]} מ״מ`;
  const sectionWords = [!form?.section && !stated ? "כמו בציור" : null, SECTION_LABEL[section], thickWords, form?.ornament ? ORNAMENT_LABEL[form.ornament] : null]
    .filter(Boolean)
    .join(" · ");
  const setOrnament = (o: "none" | RodOrnament) => {
    const next = { ...form };
    if (o === "none") delete next.ornament;
    else next.ornament = o;
    pick(next);
  };

  // ── חיבורים ──
  const from = (view.from !== undefined && labelOf(view.from)) || "הגוף";
  const riders = view.ends.map(labelOf).filter((l) => !!l);

  // ── מידות ── (the end as it stands now, whole ס״מ)
  const reach = Math.round(view.end.x / 10);
  const rise = Math.round(view.end.z / 10);

  return (
    <>
      <FoldRow variant="panel" icon={Shapes} title="צורה" summary={formWords(kind, partKey, form) ?? "לפי הציור"} open={open.shape} onToggle={toggle("shape")}>
        <div className="space-y-3">
          <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="צורת הזרוע">
            {tiles.map((t) => {
              const { d, scale } = tileLine(t.line);
              return (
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
                      d={d}
                      fill="none"
                      className={t.on ? "stroke-accent" : "stroke-muted"}
                      strokeWidth={Math.min(4, Math.max(1.4, meanFrac * scale))}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray={t.dashed && !t.on ? "3 2" : undefined}
                    />
                  </svg>
                  <span className="w-full truncate text-center leading-tight">{t.label}</span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onEdit}>
              עריכת הצורה
            </Button>
            <span className="text-[13px] text-ink-soft">הזרוע נפתחת לבד, בחזית</span>
          </div>
        </div>
      </FoldRow>
      <FoldRow variant="panel" icon={CircleDot} title="חתך ועובי" summary={<span className="nums truncate">{sectionWords}</span>} open={open.section} onToggle={toggle("section")}>
        <div className="space-y-3">
          <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="חתך">
            {ROD_SECTIONS.map((s) => {
              const on = section === s;
              return (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => pickSection(s)}
                  className={
                    "flex min-w-0 flex-col items-center gap-0.5 rounded-sm border px-0.5 pb-1 pt-1.5 text-xs transition-colors " +
                    (on ? "border-accent-line bg-accent-wash font-bold text-accent-deep" : "border-border-soft bg-surface font-semibold text-ink-soft hover:border-accent-line")
                  }
                >
                  <svg width={26} height={26} viewBox="0 0 26 26" aria-hidden>
                    <path d={SECTION_D[s]} className={on ? "fill-accent/25 stroke-accent" : "fill-accent-tint stroke-muted"} strokeWidth={1.2} strokeLinejoin="round" />
                  </svg>
                  <span className="w-full truncate text-center leading-tight">{SECTION_LABEL[s]}</span>
                </button>
              );
            })}
          </div>
          {([0, 1] as const).map((i) => (
            <NumberField
              key={`thick${i}`}
              layout="inline"
              label={i === 0 ? "עובי בהתחלה (מ״מ)" : "עובי בקצה (מ״מ)"}
              wrapperClassName="justify-between"
              className="w-16"
              min={2}
              max={60}
              hideZero
              commitOnBlur
              placeholder={String(built)}
              // An empty side stands for the built diameter: an arrow steps from it, never from 0.
              emptyValue={built}
              value={sideOf(i)}
              onChange={(v) => setSide(i, v)}
              onEmpty={() => setSide(i, built)}
            />
          ))}
          <Segmented label="קישוט לאורך" value={form?.ornament ?? "none"} options={ORNAMENTS} onChange={setOrnament} />
        </div>
      </FoldRow>
      <FoldRow variant="panel" icon={Link2} title="חיבורים" summary={riders.length ? `${from} ← ${riders[0]}` : from} open={open.joins} onToggle={toggle("joins")}>
        <div className="space-y-2 text-[13px] text-ink-soft">
          <p className="flex items-center justify-between gap-2">
            <span>מתחילה ב</span>
            <b className="truncate font-semibold text-ink">{from}</b>
          </p>
          <p className="flex items-center justify-between gap-2">
            <span>בקצה</span>
            <b className="truncate font-semibold text-ink">{riders.length ? riders.join(" ← ") : "ללא"}</b>
          </p>
          {riders.length > 0 && <p className="leading-relaxed">מה שבקצה נע עם הזרוע למקום החדש.</p>}
        </div>
      </FoldRow>
      <FoldRow variant="panel" icon={Ruler} title="מידות" summary={<span className="nums">{`שלוחה ${reach} · עלייה ${rise} ס״מ`}</span>} open={open.size} onToggle={toggle("size")}>
        <p className="nums text-[13px] text-muted">{`שלוחה ${reach} · עלייה ${rise} ס״מ · מחושב`}</p>
      </FoldRow>
    </>
  );
}

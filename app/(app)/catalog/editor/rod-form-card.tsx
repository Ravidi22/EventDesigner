"use client";
// AN ARM'S PANEL (spec docs/superpowers/specs/2026-12-08-part-shapes-design.md §3, Plan 2 Task 6, the
// user's board S3 aside): three FoldRows in the part's panel, above its גימור — צורה (the line gallery as
// tiles, "לפי הציור" first, which clears the line alone; "משלכם" last, the line drawn in part mode; the
// way into part mode), חתך ועובי (five sections, the two diameters typed in מ״מ, what runs along it)
// and חיבורים (what the arm starts from and what rides its end — READ, never chosen, P5). Its reach and
// rise are typed in the מידות group the modal sets under it (./size-fields.tsx, Plan 3 Task 5). Every
// pick and every committed number is ONE undo step; what is stored is the form alone
// (lib/catalog/part-forms.ts), cleaned as a save would clean it. A chair's legs (a part read from the top,
// plan 2026-12-16 part shapes 7) are the same card in a leg's words: a leg, its thickness at the top and
// at the foot. Under the line gallery, "שמורות": the business's saved lines — each with its section,
// thickness and ornament (./saved-tiles.tsx, part shapes Plan 8) — and under "עריכת הצורה", "שמירה בספרייה".
import { useState } from "react";
import { CircleDot, Link2, Shapes } from "lucide-react";
import { fromTopOf, type PartKey } from "@/lib/catalog/part-registry";
import type { SymbolKind } from "@/lib/catalog/symbols";
import { cleanForms, formWords, ORNAMENT_LABEL, ROD_SECTIONS, ROD_THICK_MM, ROUND_ARM, ROUND_BOW, ROUND_BOW_MAX, ROUND_BOW_MIN, rodGallery, rodPathOf, roundArmPath, SECTION_LABEL, thickWords, type PartForm, type RodCurve, type RodOrnament, type RodPath, type RodSection } from "@/lib/catalog/part-forms";
import { sampledPath } from "@/lib/catalog/rod-path";
import type { RodView } from "@/lib/scene/pieces";
import { FoldRow } from "@/components/fold-row";
import { Button } from "@/components/button";
import { NumberField } from "@/components/number-field";
import { Segmented } from "@/components/segmented";
import { ShapeTile } from "./shape-tile";
import { CardLibrarySave, SavedTiles, type FormLibraryProps } from "./saved-tiles";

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
  delete rest.bow;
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
  note,
  onPick,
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
  /** The form stored for the arm, at the row's level (a form is never per shade). */
  form: PartForm | undefined;
  /** The arm as the room built it (lib/scene/pieces.ts rodParts) — its longest run. */
  view: RodView;
  /** A part's name as the tree shows it; "" when it has none (a frame, a tier — never shown raw). */
  labelOf: (key: PartKey) => string;
  /** A line under the gallery about what the card does not reach (australian: "הרגליים האחוריות הן חלק
   *  מהמסגרת"). */
  note?: string;
  /** The new form, or null when nothing is left of it — one undo step. */
  onPick: (form: PartForm | null) => void;
  /** "עריכת הצורה" — the arm opens alone, in חזית (part mode). */
  onEdit: () => void;
}) {
  const [open, setOpen] = useState({ shape: true, section: true, joins: true });
  const toggle = (k: keyof typeof open) => () => setOpen((o) => ({ ...o, [k]: !o[k] }));
  // A leg (read from the top, its start where it meets the seat) or an arm.
  const leg = fromTopOf(kind, partKey);
  const noun = leg ? "הרגל" : "הזרוע";

  /** A form as a save would keep it (cleanForms: thickness held to 2–60 whole mm), or null when empty —
   *  and nothing at all when it is the form already there (a re-picked tile, an empty field emptied):
   *  no undo step that changes nothing. */
  const cleaned = (f: PartForm | undefined) => (f ? (cleanForms(kind, { [partKey]: f })?.[partKey] ?? null) : null);
  const pick = (next: PartForm) => {
    const kept = cleaned(next);
    if (JSON.stringify(kept) !== JSON.stringify(cleaned(form))) onPick(kept);
  };

  // ── צורה ──
  const gallery = rodGallery(kind, partKey);
  const drawn = (form?.path?.length ?? 0) >= 2;
  const preset = gallery.find((p) => p.key === form?.preset);
  // The round arm's line is the one its bow makes (rodPathOf), never the tile's default.
  const seed: RodPath = (preset && rodPathOf(kind, partKey, { preset: preset.key, ...(form?.bow !== undefined ? { bow: form.bow } : {}) })) || view.builtPath;
  const round = !drawn && form?.preset === ROUND_ARM;
  const bowNow = form?.bow ?? ROUND_BOW;
  const ownLine: RodPath = drawn ? { points: form!.path!, curves: form!.edgeCurves ?? form!.path!.slice(1).map(() => null) } : seed;
  // The thickness the tiles draw: the arm's mean diameter now, at each tile's own scale.
  const built = view.thickMm;
  // What an empty thickness field SHOWS (its placeholder): the built diameter, held to the thinnest a
  // form may state (ROD_THICK_MM) — so the side kept when the other is typed is the number shown.
  const shown = Math.max(ROD_THICK_MM[0], built);
  const thick = form?.thickMm ?? [built, built];
  const meanFrac = (thick[0] + thick[1]) / 2 / Math.max(Math.hypot(view.len, view.rise), 1);
  const tiles: { key: string; label: string; line: RodPath; on: boolean; dashed?: boolean; pick: () => void }[] = [
    { key: "__none", label: "לפי הציור", line: view.builtPath, on: !drawn && !preset, dashed: true, pick: () => pick(withoutLine(form)) },
    ...gallery.map((p) => ({
      key: p.key,
      label: p.label,
      line: p.key === ROUND_ARM && round ? roundArmPath(bowNow) : { points: p.path, curves: p.edgeCurves },
      on: !drawn && form?.preset === p.key,
      pick: () => pick({ ...withoutLine(form), preset: p.key }),
    })),
    {
      key: "__own",
      label: "משלכם",
      line: ownLine,
      on: drawn,
      dashed: true,
      pick: () => pick({ ...withoutLine(form), ...(preset ? { preset: preset.key } : {}), ...copied(seed) }),
    },
  ];

  /** The round arm's bow, held to its range; the default is stored as nothing (cleanForms drops it). */
  const setBow = (b: number) => {
    if (!Number.isFinite(b) || b === 0) return;
    pick({ ...form, preset: ROUND_ARM, bow: b });
  };

  // ── חתך ועובי ──
  const section = form?.section ?? view.section;
  // A section is stored only where it differs from the arm's own: picking the built one says nothing.
  const pickSection = (s: RodSection) => {
    const next = { ...form };
    if (s === view.section) delete next.section;
    else next.section = s;
    pick(next);
  };
  // A side equal to the built diameter — or to `shown`, on an arm built thinner — is not stated (its
  // field shows the placeholder, the number it stands for). A side typed
  // keeps the other as the field shows it — stated, else `shown` — so the pair is whole; both at the
  // built diameter → no thickMm. A side emptied goes back to what its field shows empty: with the other
  // unstated too, the arm as built (no thickMm); else `shown`.
  const stated = form?.thickMm;
  const sideOf = (i: 0 | 1) => (stated && stated[i] !== built && stated[i] !== shown ? stated[i] : 0);
  const setSide = (i: 0 | 1, v: number | null) => {
    const pair: [number, number] = [stated?.[0] ?? shown, stated?.[1] ?? shown];
    pair[i] = v === null ? shown : Math.round(v);
    const next = { ...form };
    const asBuilt = v === null ? pair[1 - i] === shown : pair[0] === built && pair[1] === built;
    if (asBuilt) delete next.thickMm;
    else next.thickMm = pair;
    pick(next);
  };
  const sectionWords = [!form?.section && !stated ? "כמו בציור" : null, SECTION_LABEL[section], thickWords(thick), form?.ornament ? ORNAMENT_LABEL[form.ornament] : null]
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

  return (
    <>
      <FoldRow variant="panel" icon={Shapes} title="צורה" summary={formWords(kind, partKey, form) ?? "לפי הציור"} open={open.shape} onToggle={toggle("shape")}>
        <div className="space-y-3">
          <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label={`צורת ${noun}`}>
            {tiles.map((t) => {
              const { d, scale } = tileLine(t.line);
              return (
                <ShapeTile key={t.key} label={t.label} on={t.on} dashed={t.dashed} onPick={t.pick}>
                  <svg width={TW} height={TH} viewBox={`0 0 ${TW} ${TH}`} aria-hidden>
                    {/* A line, never filled (the tile fills its drawings). */}
                    <path d={d} style={{ fill: "none" }} strokeWidth={Math.min(4, Math.max(1.4, meanFrac * scale))} strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </ShapeTile>
              );
            })}
          </div>
          <SavedTiles
            saved={saved}
            cols={4}
            onApply={onApply}
            onManage={onManage}
            draw={(s) => {
              const points = s.form.path ?? view.builtPath.points;
              const { d, scale } = tileLine({ points, curves: s.form.edgeCurves ?? points.slice(1).map(() => null) });
              // Its own thickness when it states one, else the arm's now.
              const t = s.form.thickMm ?? thick;
              const frac = (t[0] + t[1]) / 2 / Math.max(Math.hypot(view.len, view.rise), 1);
              return (
                <svg width={TW} height={TH} viewBox={`0 0 ${TW} ${TH}`} aria-hidden>
                  <path d={d} style={{ fill: "none" }} strokeWidth={Math.min(4, Math.max(1.4, frac * scale))} strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              );
            }}
          />
          {round && (
            // The round arm's curve (EVE-139): which way it bows and how far, as a share of its reach.
            <div className="space-y-2 rounded-md bg-inset p-3">
              <Segmented<"up" | "down">
                label="כיוון הקימור"
                value={bowNow < 0 ? "down" : "up"}
                options={[
                  ["up", "למעלה"],
                  ["down", "למטה"],
                ]}
                onChange={(dir) => setBow(dir === "down" ? -Math.abs(bowNow) : Math.abs(bowNow))}
              />
              <NumberField
                layout="inline"
                label="קימור (% מהאורך)"
                wrapperClassName="justify-between"
                className="w-16"
                min={Math.round(ROUND_BOW_MIN * 100)}
                max={Math.round(ROUND_BOW_MAX * 100)}
                commitOnBlur
                value={Math.round(Math.abs(bowNow) * 100)}
                onChange={(v) => setBow((bowNow < 0 ? -1 : 1) * (v / 100))}
              />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onEdit}>
              עריכת הצורה
            </Button>
            <span className="text-[13px] text-ink-soft">{`${noun} נפתחת לבד, בחזית`}</span>
          </div>
          <CardLibrarySave canSave={canSave} onSave={onSave} saveName={saveName} />
          {note && <p className="text-[13px] text-ink-soft">{note}</p>}
        </div>
      </FoldRow>
      <FoldRow variant="panel" icon={CircleDot} title="חתך ועובי" summary={<span className="nums truncate">{sectionWords}</span>} open={open.section} onToggle={toggle("section")}>
        <div className="space-y-3">
          <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="חתך">
            {ROD_SECTIONS.map((s) => (
              <ShapeTile key={s} label={SECTION_LABEL[s]} on={section === s} onPick={() => pickSection(s)}>
                <svg width={26} height={26} viewBox="0 0 26 26" aria-hidden>
                  <path d={SECTION_D[s]} strokeWidth={1.2} strokeLinejoin="round" />
                </svg>
              </ShapeTile>
            ))}
          </div>
          {([0, 1] as const).map((i) => (
            <NumberField
              key={`thick${i}`}
              layout="inline"
              label={leg ? (i === 0 ? "עובי למעלה (מ״מ)" : "עובי למטה (מ״מ)") : i === 0 ? "עובי בהתחלה (מ״מ)" : "עובי בקצה (מ״מ)"}
              wrapperClassName="justify-between"
              className="w-16"
              min={ROD_THICK_MM[0]}
              max={ROD_THICK_MM[1]}
              hideZero
              commitOnBlur
              placeholder={String(shown)}
              // An empty side stands for the number it shows: an arrow steps from it, never from 0.
              emptyValue={shown}
              value={sideOf(i)}
              onChange={(v) => setSide(i, v)}
              onEmpty={() => setSide(i, null)}
            />
          ))}
          {built < ROD_THICK_MM[0] && <p className="text-[13px] text-ink-soft">{`הדק ביותר ${ROD_THICK_MM[0]} מ״מ`}</p>}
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
          {riders.length > 0 && <p className="leading-relaxed">{`מה שבקצה נע עם ${noun} למקום החדש.`}</p>}
        </div>
      </FoldRow>
    </>
  );
}

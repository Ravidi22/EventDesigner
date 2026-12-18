"use client";
// A SHELL'S "צורה" (plan docs/superpowers/plans/2026-12-15-part-shapes-5-shells.md Task 7, board S4's
// panel): the card of a lamp's shade, a chandelier's arm shades, drum and globes, a candlestick's guards
// and shades, a chair's skirt — in the part's panel above its מידות and גימור.
//
//  1. The outline gallery as tiles (lib/catalog/part-forms.ts shellGallery): "לפי הציור" first (the
//     outline as built — every other field kept), "משלכם" last and dashed (the outline drawn in part mode).
//  2. צדדים עגול · 4 · 6 · 8; קפלים ללא · דקים · רחבים — alternatives (W10): sides make a polygon with no
//     pleats, pleats make it round. למעלה / למטה פתוח · סגור; עובי הדופן (מ״מ).
//  3. "עריכת הצורה" — the part opens alone (part mode, ./part-form-view.tsx with its top view).
//
// Under the gallery, "שמורות": the business's saved shells — outline, sides, pleats, ends and wall, each
// kept only where this part offers it (./saved-tiles.tsx, part shapes Plan 8, L3); under "עריכת הצורה",
// "שמירה בספרייה".
//
// Each field shows the build's own value in grey until it is set (W2: lib/scene/pieces.ts shellParts reads
// the build AS BUILT — Part.shellAsBuilt — so "לפי הציור" and the grey stay what taking the form out gives
// back while a form is set); a field the build cannot take is not offered (`ShellView.offered` — a copy of pieces takes
// its outline alone). Every pick is ONE `onChange`, one undo step; a pick of what is already set is none.
import type { RevolvePoint } from "@/lib/catalog/types";
import type { PartKey } from "@/lib/catalog/part-registry";
import type { SymbolKind } from "@/lib/catalog/symbols";
import { formWords, shellGallery, SHELL_WALL_MM, type PartForm, type ShellPleats, type ShellSides } from "@/lib/catalog/part-forms";
import type { ShellView } from "@/lib/scene/pieces";
import { Shapes } from "lucide-react";
import { FoldRow } from "@/components/fold-row";
import { Button } from "@/components/button";
import { NumberField } from "@/components/number-field";
import { Segmented } from "@/components/segmented";
import { silhouettePath } from "../revolve-editor";
import { ShapeTile } from "./shape-tile";
import { SavedTiles, type FormLibraryProps } from "./saved-tiles";
import { SaveToLibrary } from "./library-save";

const TW = 28;
const TH = 36;

const SIDES: readonly (readonly [string, string])[] = [
  ["0", "עגול"],
  ["4", "4"],
  ["6", "6"],
  ["8", "8"],
];
const PLEATS: readonly (readonly [ShellPleats, string])[] = [
  ["none", "ללא"],
  ["fine", "דקים"],
  ["wide", "רחבים"],
];
const ENDS: readonly (readonly ["open" | "closed", string])[] = [
  ["open", "פתוח"],
  ["closed", "סגור"],
];

/** `form` with `key` set to `value` (undefined = taken out) — null when nothing is left (as built). */
function withField<K extends keyof PartForm>(form: PartForm | undefined, key: K, value: PartForm[K] | undefined): PartForm | null {
  const next: PartForm = { ...form };
  if (value === undefined) delete next[key];
  else next[key] = value;
  return Object.keys(next).length ? next : null;
}

export function ShellFormCard({
  kind,
  partKey,
  form,
  view,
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
  /** The part as the room built it before its form (lib/scene/pieces.ts shellParts) — the grey of every
   *  unset field and the "לפי הציור" tile. */
  view: ShellView;
  open: boolean;
  onToggle: () => void;
  /** The new form (null = the part as built) — one undo step. */
  onChange: (form: PartForm | null) => void;
  /** "עריכת הצורה" — the part opens alone, in חזית (part mode). */
  onEdit: () => void;
}) {
  const gallery = shellGallery(kind, partKey);
  const drawn = !!form?.profile?.length;
  const preset = gallery.find((p) => p.key === form?.preset);
  const offered = new Set(view.offered);
  const set = (next: PartForm | null) => {
    if (JSON.stringify(next) !== JSON.stringify(form ?? null)) onChange(next);
  };

  // ── the outline ──
  /** The outline taken out (back to the build's), every other field kept. */
  const asBuilt = () => {
    const next: PartForm = { ...form };
    delete next.preset;
    delete next.profile;
    set(Object.keys(next).length ? next : null);
  };
  /** A tile: its outline, the drawing let go. A tile that has sides of its own (a square shade) takes
   *  them — sides set before would make the square a hexagon — and so has no pleats. */
  const pickTile = (key: string, sides: ShellSides | undefined) => {
    const next: PartForm = { ...form, preset: key };
    delete next.profile;
    if (sides !== undefined) {
      delete next.sides;
      delete next.pleats;
    }
    set(next);
  };
  // "משלכם" with nothing drawn starts from the outline shown: the tile's, else the build's.
  const start: readonly RevolvePoint[] = preset?.points ?? view.outline;
  const own = () => set({ ...form, profile: start.map((p) => ({ ...p })) });
  const tiles: { key: string; label: string; points: readonly RevolvePoint[]; on: boolean; dashed?: boolean; pick: () => void }[] = [
    { key: "__none", label: "לפי הציור", points: view.outline, on: !form?.preset && !drawn, dashed: true, pick: asBuilt },
    ...gallery.map((p) => ({ key: p.key, label: p.label, points: p.points, on: !drawn && form?.preset === p.key, pick: () => pickTile(p.key, p.sides) })),
    ...(offered.has("outline") ? [{ key: "__own", label: "משלכם", points: drawn ? form!.profile! : start, on: drawn, dashed: true, pick: own }] : []),
  ];

  // ── sides and pleats: alternatives (W10) ──
  const tileSides = preset?.sides;
  const sidesSet = form?.sides ?? tileSides;
  // `view` is the part AS BUILT (Part.shellAsBuilt), so the alternatives are read here: pleats set make
  // an unset side count round, and a polygon set makes unset pleats none — as the build makes them.
  const pleatsOn = form?.pleats !== undefined && form.pleats !== "none";
  const sides: ShellSides = sidesSet ?? (pleatsOn ? 0 : view.sides);
  const setSides = (v: ShellSides) => {
    const next: PartForm = { ...form, sides: v };
    if (v > 0) delete next.pleats;
    set(next);
  };
  const pleats: ShellPleats = form?.pleats ?? (sidesSet ? "none" : view.pleats);
  const setPleats = (v: ShellPleats) => {
    const next: PartForm = { ...form, pleats: v };
    // Pleats make it round: a polygon stated before goes — and a tile's own (a square's) is said round.
    if (v !== "none") {
      delete next.sides;
      if (tileSides) next.sides = 0;
    }
    set(next);
  };

  // ── the ends and the wall ──
  const topOpen = form?.topOpen ?? view.topOpen;
  const bottomOpen = form?.bottomOpen ?? view.bottomOpen;
  const wallMm = form?.wallMm;

  return (
    <FoldRow variant="panel" icon={Shapes} title="צורה" summary={formWords(kind, partKey, form) ?? "כפי שנבנה"} open={open} onToggle={onToggle}>
      <div className="space-y-3.5">
        <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="צורת החלק">
          {tiles.map((t) => (
            <ShapeTile key={t.key} label={t.label} on={t.on} dashed={t.dashed} onPick={t.pick}>
              <svg width={TW} height={TH} viewBox={`0 0 ${TW} ${TH}`} aria-hidden>
                <path d={silhouettePath(t.points, TW, TH, 2)} strokeWidth={1.4} strokeLinejoin="round" />
              </svg>
            </ShapeTile>
          ))}
        </div>
        <SavedTiles
          saved={saved}
          cols={4}
          onApply={onApply}
          onManage={onManage}
          draw={(s) => (
            <svg width={TW} height={TH} viewBox={`0 0 ${TW} ${TH}`} aria-hidden>
              <path d={silhouettePath(s.form.profile ?? view.outline, TW, TH, 2)} strokeWidth={1.4} strokeLinejoin="round" />
            </svg>
          )}
        />
        {drawn && preset && (
          <button type="button" className="text-[13px] font-bold text-accent hover:text-accent-hover" onClick={() => pickTile(preset.key, preset.sides)}>
            {`חזרה לצורה ״${preset.label}״ שממנה התחלתם`}
          </button>
        )}

        {offered.has("sides") && (
          <Segmented label="צדדים" value={String(sides)} muted={sidesSet === undefined} options={SIDES} onChange={(v) => setSides(Number(v) as ShellSides)} />
        )}
        {offered.has("pleats") && <Segmented<ShellPleats> label="קפלים" value={pleats} muted={form?.pleats === undefined} options={PLEATS} onChange={setPleats} />}
        {offered.has("ends") && (
          <div className="grid grid-cols-2 gap-2">
            <Segmented
              label="למעלה"
              value={topOpen ? "open" : "closed"}
              muted={form?.topOpen === undefined}
              options={ENDS}
              onChange={(v) => set(withField(form, "topOpen", v === "open"))}
            />
            <Segmented
              label="למטה"
              value={bottomOpen ? "open" : "closed"}
              muted={form?.bottomOpen === undefined}
              options={ENDS}
              onChange={(v) => set(withField(form, "bottomOpen", v === "open"))}
            />
          </div>
        )}
        {offered.has("wall") && (
          <div>
            <NumberField
              layout="inline"
              label="עובי הדופן (מ״מ)"
              wrapperClassName="justify-between"
              className="w-16"
              min={SHELL_WALL_MM[0]}
              max={SHELL_WALL_MM[1]}
              commitOnBlur
              // Not set: the box is empty over the wall as built (to a tenth: a hurricane's 2.5), and any
              // number typed is a thickness — whole mm, as a save keeps it.
              blank={wallMm === undefined}
              value={wallMm ?? Math.round(view.wallMm * 10) / 10}
              emptyValue={Math.round(view.wallMm * 10) / 10}
              placeholder={String(Math.round(view.wallMm * 10) / 10)}
              onChange={(v) => set(withField(form, "wallMm", Math.round(v)))}
              onEmpty={() => set(withField(form, "wallMm", undefined))}
            />
            {/* PR #55 review: a typed 2.5 is kept as 3 — said where the wall as built shows a tenth. */}
            {!Number.isInteger(Math.round(view.wallMm * 10) / 10) && <p className="mt-1 text-[13px] text-ink-soft">עובי שמוקלד נשמר במ״מ שלמים</p>}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onEdit}>
            עריכת הצורה
          </Button>
          <span className="text-[13px] text-ink-soft">החלק נפתח לבד, בחזית</span>
        </div>
        {canSave && onSave && <SaveToLibrary defaultName={saveName ?? ""} onSave={onSave} />}
        {view.copies >= 2 && <p className="text-[13px] text-muted">{`כל ${view.copies} העותקים משתנים יחד`}</p>}
        {!view.wall && <p className="text-[13px] text-ink-soft">בנוי מחלקים — קו המתאר מכופף את כולם</p>}
      </div>
    </FoldRow>
  );
}

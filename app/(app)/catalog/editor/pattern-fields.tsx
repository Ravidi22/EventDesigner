"use client";
// THE PATTERN OF A FINISH (Plan 2, board ב) — the finish card's "דוגמה": which pattern this level
// states (or "כמו <parent>", or ללא = plain), then that pattern's own card: stripes of two to six
// colours, each its own width; checks; chevron; dots; cane and bouclé; a fabric photo. Every length
// is typed in ס״מ and stored in mm (lib/catalog/finish.ts). A width field commits on blur, so Ctrl+Z
// while it has the focus undoes its text only, and an empty or 0 width keeps the last valid one
// (lib/catalog/finish-edit.ts refuses a pattern the cleaner would drop). The fields keep the
// cleaner's own ranges, so what a field shows is what is stored.
import { useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import {
  cleanPattern,
  CRAFT_MM,
  isCraft,
  OPENWORK_MOTIFS,
  PATTERN_DARKER,
  PATTERN_TILE_MM,
  PATTERN_TONE,
  STRIPE_COLOURS,
  STRIPE_MM,
  VITRAGE_COLOURS,
  CHASED_STYLES, QUILT_STYLES, WEAVE_STYLES,
  type CraftPattern,
  type Direction,
  type OpenworkMotif,
  type Pattern,
  type PatternColour,
  type ChasedStyle, type QuiltStyle, type WeaveStyle,
} from "@/lib/catalog/finish";
import { patternRepeatMm } from "@/lib/catalog/finish-edit";
import { patternColour } from "@/lib/scene/pattern";
import { fileProblem, uploadFile } from "@/lib/files/upload";
import { ColorField } from "@/components/style-fields";
import { NumberField } from "@/components/number-field";
import { Segmented } from "@/components/segmented";
import { Select } from "@/components/select";
import { IconButton } from "@/components/icon-button";
import { PanelRow } from "@/components/inspector-bar";
import { FinishSwatch } from "./finish-swatch";

export type PatternKind = Pattern["kind"];

/** The pattern names, as `finishWords` says them. */
export const PATTERN_NAME: Record<PatternKind, string> = {
  plain: "ללא",
  stripes: "פסים",
  checks: "משבצות",
  chevron: "שברון",
  dots: "נקודות",
  cane: "קש",
  boucle: "בוקלה",
  weave: "קליעה",
  openwork: "חיתוך במתכת",
  vitrage: "ויטראז׳",
  vines: "ענפים מצוירים",
  worn: "מיושן",
  pleats: "קפלים",
  chased: "תבליט",
  grain: "עץ טבעי",
  marbled: "זכוכית נוזלית",
  plume: "נוצות",
  quilted: "תפרים",
  brushed: "קטיפה מוברשת",
  image: "תמונת בד",
};
const KINDS: PatternKind[] = ["plain", "stripes", "checks", "chevron", "dots", "cane", "boucle", "quilted", "brushed", "weave", "openwork", "vitrage", "vines", "worn", "pleats", "chased", "grain", "marbled", "plume", "image"];
const WEAVE_NAME: Record<WeaveStyle, string> = { wicker: "נצרים", open: "סבכה פתוחה", hex: "משושים", herringbone: "אידרה", brick: "לבנים", rope: "חבל", braid: "צמה" };
const MOTIF_NAME: Record<OpenworkMotif, string> = { paisley: "פייזלי", ogee: "עיגולים שזורים", leaves: "עלים", stars: "ירח וכוכב", fret: "תחרה", dots: "נקודות", arabesque: "ערבסקות" };
const CHASED_NAME: Record<ChasedStyle, string> = { scrolls: "סלסולים ועלים", hammered: "ריקוע בפטיש", rough: "אבן גסה", pitted: "אבן נקבובית", cast: "אבן יצוקה", acanthus: "עלי אקנתוס", masks: "פנים וזר" };
const QUILT_NAME: Record<QuiltStyle, string> = { diamonds: "מעוינים", squares: "ריבועים", channels: "פסים לגובה" };
const VITRAGE_NAME = ["רקע", "עלי כותרת", "סלסול", "ניצן", "עלה"];
const CRAFT_SIZE_LABEL: Record<CraftPattern["kind"], string> = { weave: "עובי הקליעה (ס״מ)", openwork: "גודל הדוגמה (ס״מ)", vitrage: "גודל הדוגמה (ס״מ)", vines: "גודל הדוגמה (ס״מ)", worn: "גודל הכתמים (ס״מ)", pleats: "רוחב קפל (ס״מ)", chased: "גודל הדוגמה (ס״מ)", grain: "גודל הדוגמה (ס״מ)", marbled: "גודל הדוגמה (ס״מ)", plume: "רוחב נוצה (ס״מ)", quilted: "מתפר לתפר (ס״מ)", brushed: "גודל הדוגמה (ס״מ)" };

/** The ranges a field keeps — the cleaner's own (lib/catalog/finish.ts cleanPattern), in mm. */
const SIZE_MM = { min: 2, max: 1000 };
const DOT_MM = { min: 2, max: 300 };
const GAP_MM = { min: 2, max: 500 };
/** A new stripe, a new check, a new dot — a centimetre or so, the designer's to change. */
const NEW_STRIPE_MM = 10;

const cm = (mm: number) => Math.round(mm) / 10;
const mmOf = (cmValue: number) => Math.round(cmValue * 10);
/** "חוזר כל 5 ס״מ" — one repeat of the pattern; null where it has none. */
export const repeatLine = (p: Pattern | undefined): string | null => {
  const mm = p ? patternRepeatMm(p) : null;
  return mm ? `חוזר כל ${cm(mm)} ס״מ` : null;
};

/** A new pattern of `kind`, its colours taken from what was there (or the part's own tone and a
 *  darker cut of it). Null for a photo — it is stored only once it has a picture. */
function newPattern(kind: PatternKind, from: Pattern | undefined): Pattern | null {
  const was: PatternColour[] =
    from?.kind === "stripes" ? from.colours : from && (from.kind === "checks" || from.kind === "chevron" || from.kind === "dots") ? from.colours : [PATTERN_TONE, PATTERN_DARKER];
  const pair: [PatternColour, PatternColour] = [was[0] ?? PATTERN_TONE, was[1] ?? PATTERN_DARKER];
  const direction: Direction = from && (from.kind === "stripes" || from.kind === "chevron") ? from.direction : "along";
  switch (kind) {
    case "plain":
      return { kind: "plain" };
    case "stripes":
      return { kind: "stripes", colours: [...pair], widthsMm: [NEW_STRIPE_MM, NEW_STRIPE_MM], direction };
    case "checks":
      return { kind: "checks", colours: pair, sizeMm: 40 };
    case "chevron":
      return { kind: "chevron", colours: pair, sizeMm: 60, direction };
    case "dots":
      return { kind: "dots", colours: pair, dotMm: 8, gapMm: 20 };
    case "cane":
    case "boucle":
      return { kind };
    case "weave":
    case "openwork":
    case "vitrage":
    case "vines":
    case "worn":
    case "pleats":
    case "chased":
    case "grain":
    case "marbled":
    case "plume":
    case "quilted":
    case "brushed":
      return cleanPattern({ kind }) ?? null;
    case "image":
      return null;
  }
}

type Change = (p: Pattern | undefined, gesture?: "live" | "commit") => void;

export function PatternFields({
  value,
  inherited,
  onChange,
  inheritLabel = "כמו החלק שמעליו",
  tone,
}: {
  /** What this level states. */
  value: Pattern | undefined;
  /** What it would be without this level. */
  inherited: Pattern | undefined;
  onChange: Change;
  /** The Select's first option — "כמו המסגרת", "לפי הקטגוריה". */
  inheritLabel?: string;
  /** The colour "tone" and "darker" are drawn against in the fields' swatches. */
  tone?: string;
}) {
  // A photo cannot be stored before it has a picture: "תמונת בד" chosen with none shows the upload
  // card and writes nothing until a file goes up.
  const [wantsImage, setWantsImage] = useState(false);
  const shown = value ?? inherited;
  const kind: PatternKind | "" = wantsImage ? "image" : (value?.kind ?? "");
  const pick = (v: string) => {
    if (v === "") {
      setWantsImage(false);
      onChange(undefined);
      return;
    }
    const next = newPattern(v as PatternKind, shown);
    setWantsImage(v === "image" && !next);
    if (next) onChange(next);
  };
  const inheritedName = inherited ? ` · ${PATTERN_NAME[inherited.kind]}` : "";
  return (
    <div className="space-y-2">
      <Select
        aria-label="דוגמה"
        value={kind}
        onChange={pick}
        options={[{ value: "", label: `${inheritLabel}${inheritedName}` }, ...KINDS.map((k) => ({ value: k, label: PATTERN_NAME[k] }))]}
      />
      {(kind === "image" || (!kind && shown?.kind === "image")) && (
        <ImageCard
          value={!wantsImage && shown?.kind === "image" ? shown : undefined}
          onChange={(p, g) => {
            setWantsImage(false);
            onChange(p, g);
          }}
        />
      )}
      {shown && shown.kind !== "plain" && shown.kind !== "image" && (kind === "" || kind === shown.kind) && <KindCard pattern={shown} tone={tone} onChange={onChange} />}
    </div>
  );
}

/** A pattern colour as a field shows it: the word read against the tone. */
const shownColour = (c: PatternColour, tone: string | undefined): string | undefined => (c.startsWith("#") ? c : tone ? patternColour(c, tone) : undefined);

/** One colour of a pattern; ✕ puts back `clearTo` — the part's own colour, or a darker cut of it. */
function ColourSwatchField({ label, value, tone, clearTo, onPick }: { label: string; value: PatternColour; tone?: string; clearTo: PatternColour; onPick: (c: PatternColour, gesture?: "live" | "commit") => void }) {
  return (
    <ColorField
      label={label}
      value={shownColour(value, tone)}
      opacity={undefined}
      emptyLabel={value === PATTERN_DARKER ? "גוון כהה יותר" : "צבע החלק"}
      onChange={(v) => v && onPick(v as PatternColour)}
      onLive={(v) => onPick(v as PatternColour, "live")}
      onCommit={() => onPick(value, "commit")}
      onClear={() => onPick(clearTo)}
    />
  );
}

function DirectionField({ value, onChange }: { value: Direction; onChange: (d: Direction) => void }) {
  const mode = typeof value === "number" ? "angle" : value;
  return (
    <div className="space-y-2">
      <Segmented<"along" | "around" | "angle">
        label="כיוון"
        value={mode}
        options={[
          ["along", "לאורך"],
          ["around", "לרוחב"],
          ["angle", "זווית"],
        ]}
        onChange={(m) => onChange(m === "angle" ? (typeof value === "number" ? value : 45) : m)}
      />
      {typeof value === "number" && (
        <PanelRow label="זווית (°)" htmlFor="pattern-angle">
          <NumberField id="pattern-angle" size="sm" className="w-16" min={0} max={359} commitOnBlur value={value} onChange={(v) => onChange(Math.round(v))} />
        </PanelRow>
      )}
    </div>
  );
}

/** A size in ס״מ, stored in mm inside `range`; empty or 0 keeps the last one. */
function SizeField({ id, label, mm, range, onChange, className = "w-16" }: { id: string; label: string; mm: number; range: { min: number; max: number }; onChange: (mm: number) => void; className?: string }) {
  // A refused 0 changes no value, so the field would keep showing it: a new key draws it again.
  const [redraw, setRedraw] = useState(0);
  return (
    <PanelRow label={label} htmlFor={id}>
      <NumberField
        key={redraw}
        id={id}
        size="sm"
        className={className}
        decimals={1}
        step={0.1}
        min={0}
        max={cm(range.max)}
        commitOnBlur
        value={cm(mm)}
        // 0 or empty keeps the last size; anything else is held in the cleaner's range here.
        onChange={(v) => {
          if (v > 0) onChange(Math.max(range.min, Math.min(range.max, mmOf(v))));
          else setRedraw((n) => n + 1);
        }}
      />
    </PanelRow>
  );
}

function KindCard({ pattern: p, tone, onChange }: { pattern: Exclude<Pattern, { kind: "plain" } | { kind: "image" }>; tone?: string; onChange: Change }) {
  // A refused 0 width changes no value: a new key draws the width fields again with the last one.
  const [redraw, setRedraw] = useState(0);
  const repeat = repeatLine(p);
  const frame = "space-y-3 rounded-md bg-inset p-3";
  if (p.kind === "stripes") {
    const set = (patch: Partial<typeof p>, gesture?: "live" | "commit") => onChange({ ...p, ...patch }, gesture);
    const colourAt = (i: number, c: PatternColour, gesture?: "live" | "commit") => set({ colours: p.colours.map((x, j) => (j === i ? c : x)) }, gesture);
    return (
      <div className={frame}>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs font-bold text-ink">פסים</span>
          {repeat && <span className="nums text-xs text-muted">{repeat}</span>}
        </div>
        <FinishSwatch look={{ colour: tone, pattern: p }} size={14} shape="strip" />
        <div className="space-y-2">
          {p.colours.map((c, i) => (
            <div key={i} className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <ColourSwatchField label={`צבע ${i + 1}`} value={c} tone={tone} clearTo={i === 0 ? PATTERN_TONE : PATTERN_DARKER} onPick={(v, g) => colourAt(i, v, g)} />
              </div>
              <NumberField
                key={`w${i}-${redraw}`}
                size="sm"
                className="w-16"
                aria-label={`רוחב פס ${i + 1} (ס״מ)`}
                decimals={1}
                step={0.1}
                min={0}
                max={cm(STRIPE_MM.max)}
                commitOnBlur
                value={cm(p.widthsMm[i] ?? NEW_STRIPE_MM)}
                onChange={(v) => {
                  // 0 or empty keeps the last width; anything else is held in the cleaner's range.
                  if (v > 0) set({ widthsMm: p.widthsMm.map((w, j) => (j === i ? Math.max(STRIPE_MM.min, Math.min(STRIPE_MM.max, mmOf(v))) : w)) });
                  else setRedraw((n) => n + 1);
                }}
              />
              <span className="pb-1.5 text-xs text-muted">ס״מ</span>
              {p.colours.length > STRIPE_COLOURS.min && (
                <IconButton label="הסרת הצבע" onClick={() => set({ colours: p.colours.filter((_, j) => j !== i), widthsMm: p.widthsMm.filter((_, j) => j !== i) })}>
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                </IconButton>
              )}
            </div>
          ))}
        </div>
        {p.colours.length < STRIPE_COLOURS.max && (
          <button
            type="button"
            className="text-xs font-semibold text-accent hover:text-accent-hover"
            onClick={() => set({ colours: [...p.colours, p.colours[p.colours.length - 1]], widthsMm: [...p.widthsMm, p.widthsMm[p.widthsMm.length - 1] ?? NEW_STRIPE_MM] })}
          >
            + צבע
          </button>
        )}
        <DirectionField value={p.direction} onChange={(direction) => set({ direction })} />
      </div>
    );
  }
  if (p.kind === "checks" || p.kind === "chevron" || p.kind === "dots") {
    const set = (patch: Partial<typeof p>, gesture?: "live" | "commit") => onChange({ ...p, ...patch } as Pattern, gesture);
    const pairAt = (i: 0 | 1, c: PatternColour, gesture?: "live" | "commit") => set({ colours: (i === 0 ? [c, p.colours[1]] : [p.colours[0], c]) as [PatternColour, PatternColour] }, gesture);
    const names = p.kind === "dots" ? ["צבע הרקע", "צבע הנקודות"] : ["צבע 1", "צבע 2"];
    return (
      <div className={frame}>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs font-bold text-ink">{PATTERN_NAME[p.kind]}</span>
          {repeat && <span className="nums text-xs text-muted">{repeat}</span>}
        </div>
        <ColourSwatchField label={names[0]} value={p.colours[0]} tone={tone} clearTo={PATTERN_TONE} onPick={(v, g) => pairAt(0, v, g)} />
        <ColourSwatchField label={names[1]} value={p.colours[1]} tone={tone} clearTo={PATTERN_DARKER} onPick={(v, g) => pairAt(1, v, g)} />
        {p.kind === "dots" ? (
          <>
            <SizeField id="pattern-dot" label="גודל נקודה (ס״מ)" mm={p.dotMm} range={DOT_MM} onChange={(dotMm) => set({ dotMm })} />
            <SizeField id="pattern-gap" label="מרווח (ס״מ)" mm={p.gapMm} range={GAP_MM} onChange={(gapMm) => set({ gapMm })} />
          </>
        ) : (
          <SizeField id="pattern-size" label={p.kind === "checks" ? "גודל משבצת (ס״מ)" : "גודל (ס״מ)"} mm={p.sizeMm} range={SIZE_MM} onChange={(sizeMm) => set({ sizeMm })} />
        )}
        {p.kind === "chevron" && <DirectionField value={p.direction} onChange={(direction) => set({ direction })} />}
      </div>
    );
  }
  if (isCraft(p)) return <CraftCard pattern={p} tone={tone} onChange={onChange} />;
  // Cane and bouclé: the weave's own colour, optional — absent = a darker cut of the part's.
  return (
    <div className={frame}>
      <span className="text-xs font-bold text-ink">{PATTERN_NAME[p.kind]}</span>
      <ColorField
        label="צבע הקליעה"
        value={p.colour && p.colour.startsWith("#") ? p.colour : undefined}
        opacity={undefined}
        emptyLabel="גוון כהה יותר"
        onChange={(colour) => onChange({ kind: p.kind, ...(colour ? { colour: colour as PatternColour } : {}) })}
        onLive={(colour) => onChange({ kind: p.kind, colour: colour as PatternColour }, "live")}
        onCommit={() => onChange(p, "commit")}
        onClear={() => onChange({ kind: p.kind })}
      />
    </div>
  );
}

/** A crafted surface: which weave or motif, how big, and its second colours. */
function CraftCard({ pattern: p, tone, onChange }: { pattern: CraftPattern; tone?: string; onChange: Change }) {
  return (
    <div className="space-y-3 rounded-md bg-inset p-3">
      <span className="text-xs font-bold text-ink">{PATTERN_NAME[p.kind]}</span>
      {p.kind === "weave" && <Select aria-label="סוג הקליעה" value={p.style} onChange={(v) => onChange({ ...p, style: v as WeaveStyle })} options={WEAVE_STYLES.map((w) => ({ value: w, label: WEAVE_NAME[w] }))} />}
      {p.kind === "openwork" && <Select aria-label="הדוגמה בחיתוך" value={p.motif} onChange={(v) => onChange({ ...p, motif: v as OpenworkMotif })} options={OPENWORK_MOTIFS.map((m) => ({ value: m, label: MOTIF_NAME[m] }))} />}
      {p.kind === "chased" && <Select aria-label="סוג התבליט" value={p.style} onChange={(v) => onChange({ ...p, style: v as ChasedStyle })} options={CHASED_STYLES.map((c) => ({ value: c, label: CHASED_NAME[c] }))} />}
      {p.kind === "quilted" && <Select aria-label="צורת התפרים" value={p.style} onChange={(v) => onChange({ ...p, style: v as QuiltStyle })} options={QUILT_STYLES.map((q) => ({ value: q, label: QUILT_NAME[q] }))} />}
      <SizeField id="pattern-craft-size" label={CRAFT_SIZE_LABEL[p.kind]} mm={p.sizeMm} range={CRAFT_MM[p.kind]} onChange={(sizeMm) => onChange({ ...p, sizeMm })} />
      {(p.kind === "weave" || p.kind === "vines" || p.kind === "worn") && (
        <ColourSwatchField label={p.kind === "weave" ? "צבע הקליעה מאחור" : p.kind === "worn" ? "הצבע שמתחת" : "צבע הענפים"} value={p.colour ?? PATTERN_DARKER} tone={tone} clearTo={PATTERN_DARKER} onPick={(colour, g) => onChange({ ...p, colour }, g)} />
      )}
      {p.kind === "vines" && (
        <Segmented<"branches" | "full">
          label="הציור"
          value={p.full ? "full" : "branches"}
          options={[
            ["branches", "ענפים"],
            ["full", "מלא, כמו פורצלן"],
          ]}
          onChange={(v) => onChange({ kind: "vines", sizeMm: p.sizeMm, colour: p.colour, ...(v === "full" ? { full: true as const } : {}) })}
        />
      )}
      {p.kind === "quilted" && (
        <Segmented<"plain" | "brushed">
          label="הבד"
          value={p.brushed ? "brushed" : "plain"}
          options={[
            ["plain", "חלק"],
            ["brushed", "קטיפה מוברשת"],
          ]}
          onChange={(v) => onChange({ kind: "quilted", style: p.style, sizeMm: p.sizeMm, ...(v === "brushed" ? { brushed: true as const } : {}) })}
        />
      )}
      {p.kind === "pleats" && (
        <Segmented<"knife" | "soft">
          label="הקפלים"
          value={p.soft ? "soft" : "knife"}
          options={[
            ["knife", "חדים ושווים"],
            ["soft", "בד אסוף, רכים"],
          ]}
          onChange={(v) => onChange({ kind: "pleats", sizeMm: p.sizeMm, ...(v === "soft" ? { soft: true as const } : {}) })}
        />
      )}
      {p.kind === "vitrage" && (
        <Segmented<"flowers" | "tiles">
          label="הציור"
          value={p.tiles ? "tiles" : "flowers"}
          options={[
            ["flowers", "פרחים"],
            ["tiles", "ריבועים"],
          ]}
          onChange={(v) => onChange({ kind: "vitrage", sizeMm: p.sizeMm, colours: p.colours, ...(v === "tiles" ? { tiles: true as const } : {}) })}
        />
      )}
      {p.kind === "vitrage" &&
        p.colours.map((c, i) => (
          <ColourSwatchField key={i} label={VITRAGE_NAME[i]} value={c as PatternColour} tone={tone} clearTo={VITRAGE_COLOURS[i] as PatternColour} onPick={(v, g) => onChange({ ...p, colours: p.colours.map((x, j) => (j === i ? v : x)) }, g)} />
        ))}
    </div>
  );
}

/** A fabric photo: its thumbnail and name, a file to upload (or replace), its repeat and turn. Also the
 *  finish card's colour picker's "תמונה" tab (EVE-133 — a picture next to the colour). */
export function ImageCard({ value, onChange }: { value: Extract<Pattern, { kind: "image" }> | undefined; onChange: Change }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const upload = async (file: File) => {
    const problem = fileProblem(file);
    if (problem) return setError(problem);
    setError(null);
    setBusy(true);
    try {
      const { url } = await uploadFile(file, "product");
      onChange({ kind: "image", url, tileMm: value?.tileMm ?? 300, rotationDeg: value?.rotationDeg ?? 0 });
    } catch (e) {
      setError(e instanceof Error ? e.message : "ההעלאה נכשלה");
    } finally {
      setBusy(false);
    }
  };
  const name = value ? decodeURIComponent(value.url.split("/").pop() ?? "") : "";
  return (
    <div className="space-y-3 rounded-md bg-inset p-3">
      <div className="flex items-center gap-3">
        {value ? (
          <FinishSwatch look={{ pattern: value }} size={48} shape="card" />
        ) : (
          <span aria-hidden className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-md border border-dashed border-border text-quiet">
            <ImagePlus className="h-5 w-5" strokeWidth={1.5} />
          </span>
        )}
        <div className="min-w-0 flex-1 space-y-1">
          {name && (
            <div className="truncate text-xs text-ink-soft" dir="ltr">
              {name}
            </div>
          )}
          <button type="button" disabled={busy} className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:text-accent-hover disabled:opacity-50" onClick={() => input.current?.click()}>
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {value ? "החלפת התמונה" : "העלאת תמונה"}
          </button>
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void upload(f);
            }}
          />
        </div>
      </div>
      {error && <p role="alert" className="text-xs text-alert-ink">{error}</p>}
      {value && (
        <>
          <SizeField id="pattern-tile" label="גודל החזרה (ס״מ)" mm={value.tileMm} range={PATTERN_TILE_MM} className="w-[72px]" onChange={(tileMm) => onChange({ ...value, tileMm })} />
          <PanelRow label="סיבוב (°)" htmlFor="pattern-turn">
            <NumberField id="pattern-turn" size="sm" className="w-[72px]" min={0} max={359} commitOnBlur value={value.rotationDeg} onChange={(v) => onChange({ ...value, rotationDeg: Math.round(v) })} />
          </PanelRow>
        </>
      )}
    </div>
  );
}

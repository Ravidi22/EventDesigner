"use client";
// A STRAND'S "צורה" (plan docs/superpowers/plans/2026-12-11-part-shapes-4-cut.md Task 6, C2–C3, C7;
// board B4, DECIDE 17: built as designed): the card of a chandelier's crystal (and of a tier's stones,
// which edit the same strand) and of a candlestick's drops, in the part's panel above its גימור.
//
//  1. The strand line as B4 draws it — "מחרוזת היא רצף": a thin line with the stones on it in their
//     shapes and colours, its first stone at the line's INLINE START (the right: the words beside it read
//     from there, "←" pointing onward — ruling T6-a); beside it the strand in words
//     (`strandWords`), "אורך המחרוזת N ס״מ · <the colours in words>", and on a garland B4's line on how
//     it fills.
//  2. One chip per run, "+ אבן" (each opens B4's stone picker, ./stone-picker.tsx) and "בסוף".
//  3. "מרווח (מ״מ)".
//  4. "צבעים": אחד · לסירוגין · פסים · ערבוב, with the swatches; the first defaults to the finish's colour.
//  5. On a tier's stones: "אותה מחרוזת לכל הקומות" (C2).
//
// Before the first edit the card shows the strand AS BUILT (`defaultStrandOf`), greyed, "כפי שנבנה": the
// first edit writes the whole strand. Every change is ONE `onChange` (one undo step) — the edits are
// lib/catalog/strand-edit.ts, clean as a save stores them; the last run removed gives null (the piece as
// built again). No price here.
import { useEffect, useRef, useState } from "react";
import { Gem, Plus } from "lucide-react";
import { STONE_LABEL, STONE_SHAPES, sampledOutline, strandWords, type ColourSequence, type CustomStone, type Stone, type Strand } from "@/lib/catalog/stones";
import { colourAt, END_ENTRY, STRAND_GAP_DEFAULT_MM } from "@/lib/catalog/strand-layout";
import { colourWords, CRYSTAL_TONES, strandLengthMm, withColours, withEnd, withGap, withoutRun, withRun } from "@/lib/catalog/strand-edit";
import { STRAND_GAP_MM, STRAND_RUNS_MAX } from "@/lib/catalog/stones";
import { FoldRow } from "@/components/fold-row";
import { Popover } from "@/components/popover";
import { NumberField } from "@/components/number-field";
import { Segmented } from "@/components/segmented";
import { fieldLabelClassName } from "@/components/control";
import { GLYPH_SPAN, STONE_GLYPH, StoneGlyph, StonePicker } from "./stone-picker";

/** The strand line's box, px. */
const LW = 264;
const LH = 56;
const PAD = 8;
/** The most px a stone's mm is drawn at — a short strand is not blown up past a readable size. */
const MAX_SCALE = 1.6;

type Kind = ColourSequence["kind"];
const KINDS: readonly (readonly [Kind, string])[] = [
  ["one", "אחד"],
  ["alternate", "לסירוגין"],
  ["bands", "פסים"],
  ["mix", "ערבוב"],
];

const num = (v: string | number) => `⁦${v}⁩`;
const drawnOf = (s: Stone, custom: readonly CustomStone[]) => (s.shape === "custom" ? custom.find((c) => c.id === s.customId) : undefined);

/** A stone in a chip's words: a drawn stone by its name, any other its shape and size. */
function chipWords(s: Stone, custom: readonly CustomStone[]): string {
  return drawnOf(s, custom)?.name ?? `${STONE_LABEL[s.shape === "custom" ? "octagon" : s.shape]} ${num(s.sizeMm)}`;
}

/** The colours a sequence of kind `kind` starts from: what the strand had, then the finish's colour, then
 *  the crystal tones that differ from it — alternate two, bands one per run, a mix as many as it had (2–6). */
function coloursFor(kind: Exclude<Kind, "one">, had: readonly string[], finish: string, runs: number): string[] {
  const pool = [...had, finish, ...CRYSTAL_TONES.map(([c]) => c)].filter((c, i, all) => all.indexOf(c) === i);
  const n = kind === "alternate" ? 2 : kind === "bands" ? Math.min(8, Math.max(1, runs)) : Math.min(6, Math.max(2, had.length));
  return pool.slice(0, n);
}

/** One stone along the strand line, its top at `x` and its body running toward the line's END — to the
 *  LEFT: the line reads from its inline start, the right of the right-to-left card. */
function stonePath(stone: Stone, custom: readonly CustomStone[], x: number, len: number): { d?: string; transform?: string; glyph?: string } {
  const drawn = drawnOf(stone, custom);
  if (drawn) {
    const pts = sampledOutline({ points: drawn.outline, curves: drawn.edgeCurves ?? drawn.outline.map(() => null) });
    const ys = pts.map((p) => p.y);
    const top = Math.max(...ys);
    const k = len / Math.max(top - Math.min(...ys), 1e-3);
    // The outline is mm about its hang point, y up: down the stone runs along the line, leftward.
    return { d: pts.map((p, i) => `${i ? "L" : "M"}${(x - (top - p.y) * k).toFixed(1)} ${(LH / 2 + p.x * k).toFixed(1)}`).join("") + "Z" };
  }
  const shape = stone.shape === "custom" ? "octagon" : stone.shape;
  const [y0, y1] = GLYPH_SPAN[shape];
  const k = len / (y1 - y0);
  // The glyph's top to the line at x, turned a quarter so its body runs leftward (its top to the start).
  return { glyph: STONE_GLYPH[shape], transform: `translate(${x.toFixed(1)} ${LH / 2}) rotate(90) scale(${k.toFixed(3)}) translate(-13 ${-y0})` };
}

/** B4's strand line: the stones of the sequence along a thin line, in their shapes and colours. */
function StrandLine({ strand, custom, finish, label }: { strand: Strand; custom: readonly CustomStone[]; finish: string; label: string }) {
  const stones: { stone: Stone; colour: string }[] = [];
  let index = 0;
  strand.run.forEach((r, entry) => {
    for (let k = 0; k < r.count; k++) stones.push({ stone: r.stone, colour: colourAt(strand.colours, index++, entry, 0) ?? finish });
  });
  if (strand.end) stones.push({ stone: strand.end, colour: colourAt(strand.colours, index, END_ENTRY, 0) ?? finish });
  const gap = strand.gapMm ?? STRAND_GAP_DEFAULT_MM;
  const long = strandLengthMm(strand);
  // As wide as the line, never past MAX_SCALE, and never wider across than the box is tall.
  const across = Math.max(...stones.map(({ stone }) => (STONE_SHAPES[stone.shape]?.width ?? 1) * stone.sizeMm), 1);
  const scale = Math.min((LW - 2 * PAD) / Math.max(long, 1), MAX_SCALE, (LH - 10) / across);
  // From the line's inline start, the right, toward its end.
  let x = LW - PAD;
  return (
    <svg viewBox={`0 0 ${LW} ${LH}`} className="h-auto w-full" role="img" aria-label={label}>
      <line x1={PAD / 2} y1={LH / 2} x2={LW - PAD / 2} y2={LH / 2} className="stroke-faint" strokeWidth={1.2} />
      {stones.map(({ stone, colour }, i) => {
        const len = stone.sizeMm * scale;
        const p = stonePath(stone, custom, x, len);
        x -= len + gap * scale;
        const style = { fill: colour, stroke: `color-mix(in oklab, ${colour} 62%, black)` };
        return p.d ? (
          <path key={i} d={p.d} style={style} strokeWidth={1} strokeLinejoin="round" />
        ) : (
          <path key={i} d={p.glyph} transform={p.transform} style={style} strokeWidth={1} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        );
      })}
    </svg>
  );
}

/** A swatch that opens the system's colour picker — committed ONCE, when the colour settles (the native
 *  `change`), never per move of the picker: one undo step. */
function OtherTone({ value, onCommit }: { value: string; onCommit: (hex: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const commit = useRef(onCommit);
  useEffect(() => {
    commit.current = onCommit;
  }, [onCommit]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const settled = () => commit.current(el.value);
    el.addEventListener("change", settled);
    return () => el.removeEventListener("change", settled);
  }, []);
  return (
    <label className="relative inline-flex h-7 cursor-pointer items-center gap-1 rounded-pill border border-border bg-surface px-2 text-xs font-semibold text-ink-soft transition-colors hover:border-accent-line focus-within:border-accent">
      אחר…
      <input ref={ref} type="color" defaultValue={value} aria-label="צבע אחר" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
    </label>
  );
}

export function StrandCard({
  strand,
  built,
  custom,
  finish,
  garland,
  tier,
  open,
  onToggle,
  onChange,
}: {
  /** The strand stored on the part, at the row's level; undefined = the piece as built. */
  strand: Strand | undefined;
  /** The strand the piece hangs today (lib/catalog/strand-layout.ts defaultStrandOf) — shown greyed until the first edit. */
  built: Strand;
  /** The row's drawn stones, cleaned. */
  custom: readonly CustomStone[];
  /** The crystal's colour in its finish (#rrggbb) — the strand line's stones, the first swatch. */
  finish: string;
  /** The piece hangs garlands, light to light (B4's line on how one fills). */
  garland: boolean;
  /** Shown on a tier's stones: one strand for every tier (C2). */
  tier: boolean;
  open: boolean;
  onToggle: () => void;
  /** The new strand, or null when nothing is left of it — one undo step. */
  onChange: (next: Strand | null) => void;
}) {
  const shown = strand ?? built;
  const asBuilt = !strand;
  const [swatch, setSwatch] = useState(0);
  // Which run "+ אבן" added while its picker stays open: the picker goes on editing it.
  const [added, setAdded] = useState<number | null>(null);
  const [draft, setDraft] = useState<{ sizeMm: number; count: number } | null>(null);

  const words = strandWords(shown, custom);
  const [first, ...rest] = words.split(" ← ");
  const colours = shown.colours;
  const lengthCm = Math.max(1, Math.round(strandLengthMm(shown) / 10));
  const kind: Kind = colours?.kind ?? "one";
  const list = colours && colours.kind !== "one" ? colours.colours : [];
  // The swatch picked for a tone, held to the swatches there are.
  const at = Math.min(swatch, Math.max(0, list.length - 1));

  const setKind = (k: Kind) => {
    if (k === kind) return;
    if (k === "one") return onChange(withColours(shown, { kind: "one" }));
    const cs = coloursFor(k, list, finish, shown.run.length);
    onChange(withColours(shown, k === "alternate" ? { kind: k, colours: [cs[0], cs[1]] } : k === "bands" ? { kind: k, colours: cs } : { kind: k, colours: cs, seed: colours?.kind === "mix" ? colours.seed : 0 }));
  };
  const setTone = (hex: string) => {
    if (!colours || colours.kind === "one" || colours.colours[at] === hex.toLowerCase()) return;
    const next = colours.colours.map((c, i) => (i === at ? hex.toLowerCase() : c));
    onChange(withColours(shown, { ...colours, colours: next } as ColourSequence));
  };
  // Bands follow the runs (one per run, the last band past them); a mix takes 2–6.
  const shownSwatches = kind === "bands" ? shown.run.map((_, i) => list[Math.min(i, list.length - 1)]) : list;
  const addMix = () => {
    if (colours?.kind !== "mix" || colours.colours.length >= 6) return;
    // The next crystal tone the mix does not hold yet.
    const next = CRYSTAL_TONES.map(([c]) => c).find((c) => !colours.colours.includes(c)) ?? finish;
    onChange(withColours(shown, { ...colours, colours: [...colours.colours, next] }));
    setSwatch(colours.colours.length);
  };
  const dropMix = () => {
    if (colours?.kind !== "mix" || colours.colours.length <= 2) return;
    onChange(withColours(shown, { ...colours, colours: colours.colours.filter((_, i) => i !== at) }));
  };
  const setBand = (hex: string) => {
    if (colours?.kind !== "bands") return setTone(hex);
    const next = shown.run.map((_, i) => colours.colours[Math.min(i, colours.colours.length - 1)]);
    if (next[at] === hex.toLowerCase()) return;
    next[at] = hex.toLowerCase();
    onChange(withColours(shown, { kind: "bands", colours: next }));
  };
  const pickTone = kind === "bands" ? setBand : setTone;

  const chip = "inline-flex h-[30px] max-w-full items-center gap-1.5 rounded-pill border border-border px-2.5 text-[13px] text-ink transition-colors hover:border-accent-line";
  const runWords = (r: Strand["run"][number]) => `${chipWords(r.stone, custom)}${r.count > 1 ? ` ${num(`×${r.count}`)}` : ""}`;

  return (
    <FoldRow variant="panel" icon={Gem} title="צורה" summary={asBuilt ? "כפי שנבנה" : <span className="nums truncate">{first}</span>} open={open} onToggle={onToggle}>
      <div className="space-y-3">
        {/* 1 — the strand line (B4: "מחרוזת היא רצף — כך היא נבנית בחדר ונספרת במפרט הבנייה"). */}
        <div className="rounded-md border border-border bg-surface p-3">
          <div className={asBuilt ? "opacity-60" : ""}>
            <StrandLine strand={shown} custom={custom} finish={finish} label={`מחרוזת: ${words}`} />
          </div>
          <div className={"nums mt-2 flex flex-col gap-1 text-[13px] leading-snug " + (asBuilt ? "text-muted" : "text-ink-soft")}>
            <span>
              <b className={asBuilt ? "font-semibold" : "font-bold text-ink"}>{first}</b>
              {rest.length > 0 && ` ← ${rest.join(" ← ")}`}
            </span>
            <span>{`אורך המחרוזת ${num(lengthCm)} ס״מ · ${colourWords(colours)}`}</span>
            {garland && <span>חוט בין שני קצוות קבועים (גרלנדה) — הרצף חוזר עד שהמרווח מתמלא</span>}
          </div>
          {asBuilt && <span className="mt-2 inline-flex rounded-pill border border-border bg-inset px-2 py-0.5 text-xs font-semibold text-muted">כפי שנבנה</span>}
        </div>

        {/* 2 — the runs, "+ אבן", the end stone. */}
        <div>
          <span className={fieldLabelClassName}>אבנים</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {shown.run.map((r, i) => (
              <Popover
                key={i}
                label="אבן"
                icon={Gem}
                variant="picker"
                side="beside"
                trigger="pill"
                triggerIcon={false}
                triggerLabel={`אבן ${i + 1}: ${runWords(r)}`}
                chevron={false}
                pillClassName={chip}
                value={
                  <>
                    <StoneGlyph stone={r.stone} custom={custom} size={14} />
                    <span className="nums truncate">{runWords(r)}</span>
                  </>
                }
              >
                <StonePicker
                  stone={r.stone}
                  count={r.count}
                  custom={custom}
                  onStone={(stone) => onChange(withRun(shown, i, { stone, count: r.count }))}
                  onSize={(sizeMm) => sizeMm !== r.stone.sizeMm && onChange(withRun(shown, i, { stone: { ...r.stone, sizeMm }, count: r.count }))}
                  onCount={(count) => count !== r.count && onChange(withRun(shown, i, { stone: r.stone, count }))}
                  // As built with one run, taking it away leaves what is already there (no strand):
                  // never offer what does nothing.
                  onRemove={!asBuilt || shown.run.length > 1 ? () => onChange(withoutRun(shown, i)) : undefined}
                  removeName={chipWords(r.stone, custom)}
                />
              </Popover>
            ))}
            {shown.run.length < STRAND_RUNS_MAX && (
              <Popover
                label="אבן"
                icon={Gem}
                variant="picker"
                side="beside"
                trigger="pill"
                triggerIcon={false}
                triggerLabel="הוספת אבן למחרוזת"
                chevron={false}
                pillClassName="inline-flex h-[30px] items-center gap-1 rounded-pill border border-dashed border-accent-line px-2.5 text-[13px] font-bold text-accent transition-colors hover:bg-accent-tint"
                value={
                  <>
                    <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
                    אבן
                  </>
                }
                onOpenChange={(o) => {
                  setAdded(null);
                  if (o) setDraft(null);
                }}
              >
                {(() => {
                  // Until a tile is picked the picker holds a draft (the last run's size, one stone);
                  // the pick appends it, and from then on the picker edits the run it added.
                  const r = added !== null ? shown.run[added] : undefined;
                  const last = shown.run[shown.run.length - 1];
                  const d = draft ?? { sizeMm: last?.stone.sizeMm ?? 14, count: 1 };
                  if (!r)
                    return (
                      <StonePicker
                        stone={null}
                        draftSize={d.sizeMm}
                        count={d.count}
                        custom={custom}
                        onStone={(stone) => {
                          setAdded(shown.run.length);
                          onChange(withRun(shown, null, { stone: stone.shape === "custom" ? stone : { ...stone, sizeMm: d.sizeMm }, count: d.count }));
                        }}
                        onSize={(sizeMm) => setDraft({ ...d, sizeMm })}
                        onCount={(count) => setDraft({ ...d, count })}
                      />
                    );
                  const i = added!;
                  return (
                    <StonePicker
                      stone={r.stone}
                      count={r.count}
                      custom={custom}
                      onStone={(stone) => onChange(withRun(shown, i, { stone, count: r.count }))}
                      onSize={(sizeMm) => sizeMm !== r.stone.sizeMm && onChange(withRun(shown, i, { stone: { ...r.stone, sizeMm }, count: r.count }))}
                      onCount={(count) => count !== r.count && onChange(withRun(shown, i, { stone: r.stone, count }))}
                    />
                  );
                })()}
              </Popover>
            )}
            <Popover
              label="אבן בסוף"
              icon={Gem}
              variant="picker"
              side="beside"
              trigger="pill"
              triggerIcon={false}
              triggerLabel={`בסוף: ${shown.end ? chipWords(shown.end, custom) : "ללא"}`}
              chevron={false}
              pillClassName={chip}
              value={
                <>
                  <span className="text-muted">בסוף</span>
                  {shown.end && <StoneGlyph stone={shown.end} custom={custom} size={14} />}
                  <span className="nums truncate">{shown.end ? chipWords(shown.end, custom) : "ללא"}</span>
                </>
              }
            >
              {(close) => (
                <StonePicker
                  stone={shown.end ?? null}
                  custom={custom}
                  onStone={(stone) => onChange(withEnd(shown, stone.shape === "custom" || !shown.end ? stone : { ...stone, sizeMm: shown.end.sizeMm }))}
                  onSize={(sizeMm) => shown.end && sizeMm !== shown.end.sizeMm && onChange(withEnd(shown, { ...shown.end, sizeMm }))}
                  onNone={() => {
                    onChange(withEnd(shown, null));
                    close();
                  }}
                />
              )}
            </Popover>
          </div>
        </div>

        {/* 3 — the gap. */}
        <NumberField
          layout="inline"
          label="מרווח (מ״מ)"
          wrapperClassName="justify-between"
          className="w-16"
          min={STRAND_GAP_MM[0]}
          max={STRAND_GAP_MM[1]}
          commitOnBlur
          blank={shown.gapMm === undefined}
          placeholder={String(STRAND_GAP_DEFAULT_MM)}
          emptyValue={STRAND_GAP_DEFAULT_MM}
          value={shown.gapMm ?? STRAND_GAP_DEFAULT_MM}
          onChange={(v) => Math.round(v) !== shown.gapMm && onChange(withGap(shown, v))}
          onEmpty={() => shown.gapMm !== undefined && onChange(withGap(shown, null))}
        />

        {/* 4 — the colours. */}
        <div className="space-y-2">
          <Segmented label="צבעים" value={kind} options={KINDS} onChange={setKind} />
          {kind !== "one" && (
            <>
              <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="הצבע שמשתנה">
                {shownSwatches.map((c, i) => (
                  <button
                    key={i}
                    type="button"
                    role="radio"
                    aria-checked={i === at}
                    aria-label={`צבע ${i + 1}`}
                    onClick={() => setSwatch(i)}
                    className={"rounded-sm p-0.5 transition-colors " + (i === at ? "ring-2 ring-accent" : "ring-1 ring-border hover:ring-accent-line")}
                  >
                    <span aria-hidden className="block h-6 w-6 rounded-[3px] border border-inset-border" style={{ background: c }} />
                  </button>
                ))}
                {kind === "mix" && list.length < 6 && (
                  <button type="button" aria-label="עוד צבע לערבוב" onClick={addMix} className="inline-flex h-7 w-7 items-center justify-center rounded-sm border border-dashed border-accent-line text-accent hover:bg-accent-tint">
                    <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="גוון">
                {CRYSTAL_TONES.map(([hex, name]) => (
                  <button
                    key={hex}
                    type="button"
                    title={name}
                    aria-label={name}
                    aria-pressed={shownSwatches[at] === hex}
                    onClick={() => pickTone(hex)}
                    className={"rounded-full p-0.5 transition-colors " + (shownSwatches[at] === hex ? "ring-2 ring-accent" : "hover:ring-1 hover:ring-accent-line")}
                  >
                    <span aria-hidden className="block h-5 w-5 rounded-full border border-inset-border" style={{ background: hex }} />
                  </button>
                ))}
                <OtherTone value={shownSwatches[at] ?? finish} onCommit={pickTone} />
                {kind === "mix" && list.length > 2 && (
                  <button type="button" onClick={dropMix} className="text-xs font-bold text-accent hover:text-accent-hover">
                    הסרת הצבע
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {tier && <p className="text-[13px] text-ink-soft">אותה מחרוזת לכל הקומות</p>}
      </div>
    </FoldRow>
  );
}

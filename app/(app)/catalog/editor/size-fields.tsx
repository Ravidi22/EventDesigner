"use client";
// A PART'S "מידות" (plan docs/superpowers/plans/2026-12-11-part-shapes-3-sizes.md Task 5, board S1's
// panel — צורה · מידות · גימור): the part's measures TYPED. A turned part's height and widest ⌀, an
// arm's reach (שלוחה) and rise (עלייה) — the end of its longest run, in its arm frame (S2). Each box
// shows what was typed, else nothing over the part as the room built it now (the placeholder), so a
// size is never stated by accident. Heights are whole ס״מ, a ⌀ and a reach ס״מ to one decimal (S5);
// everything is handed back in whole mm. An emptied box clears its own field (both empty → the part
// as built); a number equal to what is stored is no edit. Every copy of a repeated part takes the size
// (S2), and the item grows in the same step when the part no longer fits (S4) — said here, under it.
// A chair's legs (plan 2026-12-16 part shapes 7, G9): their reach is the SPLAY (פישוק, 0 allowed — legs
// set upright), and the seat's height is typed here first — the legs' own height, the row's
// `chair.seatMm`, the item's height moved with it (lib/catalog/part-size-edit.ts seatDraft).
import { Ruler } from "lucide-react";
import type { PartSize } from "@/lib/catalog/part-sizes";
import { SEAT_MM } from "@/lib/catalog/chair";
import { FoldRow } from "@/components/fold-row";
import { NumberField } from "@/components/number-field";

type Field = keyof PartSize;
type FieldSpec = { key: Field; label: string; word: string; decimals: 0 | 1; min: number; max: number; built: number };

/** A length in mm as ס״מ — whole, or to one decimal with a whole number shown bare. A part under half a
 *  ס״מ (a vase's rim bead, 2.2 mm) reads to one decimal, never "0": it is there. Only the readouts —
 *  what is TYPED is still whole ס״מ. */
const cmOf = (mm: number, decimals: 0 | 1) =>
  decimals || (mm > 0 && mm < 5) ? String(Math.max(1, Math.round(mm)) / 10).replace(/\.0$/, "") : String(Math.round(mm / 10));
/** A number in a Hebrew line: a negative one in a left-to-right isolate (LRI … PDI), or the bidi
 *  algorithm prints its minus after it ("8-"). */
const signed = (t: string) => (t.startsWith("-") ? `⁦${t}⁩` : t);

export function SizeFields({
  form,
  skirt = false,
  splay = false,
  seat,
  only,
  size,
  built,
  copies,
  grew,
  open,
  onToggle,
  onChange,
}: {
  form: "turned" | "rod" | "shell";
  /** A chair's skirt: its one measure is its length (אורך) from the seat's edge down. */
  skirt?: boolean;
  /** A chair's legs: the reach is their splay, "פישוק" — 0 allowed (legs set upright). */
  splay?: boolean;
  /** A chair's legs: the seat's height as built (mm), whether the row states one, and the edit — ONE step
   *  that writes the seat and moves the item's height by the same Δ. Absent = no seat field. */
  seat?: { mm: number; stated: boolean; onChange(mm: number): void };
  /** The fields this part takes (lib/catalog/part-sizes.ts sizeFieldsOf — a lantern's cup its ⌀ alone,
   *  ruling R24); absent = both of its form's. */
  only?: readonly Field[];
  /** What was typed (sizes, or a candlestick candle's CandleSpec read as { heightMm, diameterMm }). */
  size: PartSize | undefined;
  /** As built NOW, in mm (the placeholders, the summary's "מחושב"): turned — its first stack's height
   *  and 2r; rod — its longest run's end, x and z; shell — its height, its ⌀ at the top (or its widest:
   *  a globe's) and at the bottom (`c`). */
  built: { a: number; b: number; c?: number };
  /** ×N when the part repeats: "כל N העותקים משתנים יחד". */
  copies: number;
  /** "הפריט גדל: …" after the edit that grew it; null otherwise. */
  grew: string | null;
  open: boolean;
  onToggle(): void;
  /** The part's new size — null when nothing is typed any more (the part as built). One undo step. */
  onChange(size: PartSize | null): void;
}) {
  const turned = form === "turned";
  // The fields, in the order the boards read them: turned גובה then קוטר; rod שלוחה then עלייה; a shell
  // גובה, ⌀ למעלה, ⌀ למטה (a globe גובה and ⌀, a skirt its אורך — `only` picks).
  const both: FieldSpec[] =
    form === "shell"
      ? [
          { key: "heightMm", label: skirt ? "אורך (ס״מ)" : "גובה (ס״מ)", word: skirt ? "אורך" : "גובה", decimals: 0, min: 1, max: 500, built: built.a },
          { key: "diameterMm", label: "קוטר (ס״מ)", word: "⌀", decimals: 1, min: 0.2, max: 500, built: built.b },
          { key: "topDiameterMm", label: "⌀ למעלה (ס״מ)", word: "⌀ למעלה", decimals: 1, min: 0.2, max: 500, built: built.b },
          { key: "bottomDiameterMm", label: "⌀ למטה (ס״מ)", word: "⌀ למטה", decimals: 1, min: 0.2, max: 500, built: built.c ?? built.b },
        ]
      : turned
    ? [
        { key: "heightMm", label: "גובה (ס״מ)", word: "גובה", decimals: 0, min: 1, max: 500, built: built.a },
        { key: "diameterMm", label: "קוטר (ס״מ)", word: "⌀", decimals: 1, min: 0.2, max: 500, built: built.b },
      ]
    : [
        splay
          ? { key: "reachMm", label: "פישוק (ס״מ)", word: "פישוק", decimals: 1, min: 0, max: 500, built: built.a }
          : { key: "reachMm", label: "שלוחה (ס״מ)", word: "שלוחה", decimals: 1, min: 1, max: 500, built: built.a },
        { key: "riseMm", label: "עלייה (ס״מ)", word: "עלייה", decimals: 0, min: -500, max: 500, built: built.b },
      ];
  const fields = both.filter((f) => !only || only.includes(f.key));
  const typed = (!!size && fields.some((f) => size[f.key] !== undefined)) || !!seat?.stated;

  /** Field `key` set to `mm` (undefined = cleared) — no edit when it already says that. */
  const set = (key: Field, mm: number | undefined) => {
    if (size?.[key] === mm) return;
    const next: PartSize = { ...size };
    if (mm === undefined) delete next[key];
    else next[key] = mm;
    onChange(fields.some((f) => next[f.key] !== undefined) ? next : null);
  };
  // A height or a rise is whole ס״מ, a ⌀ or a reach one decimal of it — stored as whole mm (S5).
  const toMm = (v: number, decimals: 0 | 1) => (decimals ? Math.round(v * 10) : Math.round(v) * 10);

  const words = [...(seat ? [`גובה המושב ${cmOf(seat.mm, 0)}`] : []), ...fields.map((f) => `${f.word} ${signed(cmOf(size?.[f.key] ?? f.built, f.decimals))}`)];
  const summary = `${words.join(" · ")} ס״מ${typed ? "" : " · מחושב"}`;

  return (
    <FoldRow variant="panel" icon={Ruler} title="מידות" summary={<span className="nums truncate">{summary}</span>} open={open} onToggle={onToggle}>
      <div className="space-y-3">
        {seat && (
          <NumberField
            layout="inline"
            label="גובה המושב (ס״מ)"
            wrapperClassName="justify-between"
            className="w-16"
            min={SEAT_MM[0] / 10}
            max={SEAT_MM[1] / 10}
            commitOnBlur
            // Not stated: empty over the seat as built. Emptied, it keeps the seat it has — the height
            // moved with it is the row's, so there is no "as built" to go back to but Ctrl+Z.
            blank={!seat.stated}
            value={Math.round(seat.mm / 10)}
            emptyValue={Math.round(seat.mm / 10)}
            placeholder={cmOf(seat.mm, 0)}
            onChange={(v) => seat.onChange(Math.round(v) * 10)}
          />
        )}
        {/* The picture's own "גובה המושב" keeps the item's height; this one moves it (PR #73 review). */}
        {seat && <p className="text-[13px] text-muted">משנה גם את אורך הרגליים ואת גובה הפריט</p>}
        {fields.map((f) => {
          const stored = size?.[f.key];
          const builtCm = f.decimals ? Math.round(f.built) / 10 : Math.round(f.built / 10);
          return (
            <NumberField
              key={f.key}
              layout="inline"
              label={f.label}
              wrapperClassName="justify-between"
              className="w-16"
              decimals={f.decimals || undefined}
              min={f.min}
              max={f.max}
              commitOnBlur
              // Not typed: the box is empty over the part as built, and any number typed is a size —
              // a rise of 0 included (`blank`); an arrow steps from the built value.
              blank={stored === undefined}
              value={stored !== undefined ? (f.decimals ? stored / 10 : Math.round(stored / 10)) : builtCm}
              emptyValue={builtCm}
              placeholder={cmOf(f.built, f.decimals)}
              onChange={(v) => set(f.key, toMm(v, f.decimals))}
              onEmpty={() => set(f.key, undefined)}
            />
          );
        })}
        {copies >= 2 && <p className="text-[13px] text-muted">{`כל ${copies} העותקים משתנים יחד`}</p>}
        {/* Always mounted, so a screen reader hears the growth the moment it is said; out of the flow
            (sr-only) while there is nothing to say. */}
        <p aria-live="polite" className={grew ? "nums text-[13px] font-semibold text-accent-deep" : "sr-only"}>
          {grew}
        </p>
      </div>
    </FoldRow>
  );
}

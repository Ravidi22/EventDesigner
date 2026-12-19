"use client";
// THE STONE PICKER — board B4's "בחירת אבן — נפתח מ״+ אבן״ במחרוזת" (plan docs/superpowers/plans/
// 2026-12-11-part-shapes-4-cut.md Task 6, DECIDE 17: built as designed). The BODY of the 336 px picker
// popover the strand card hangs off each stone's chip (./strand-card.tsx; components/popover.tsx brings
// the card, the gem and "אבן" in its header, the ✕ and Escape): the ten shapes as tiles in a radiogroup
// "צורת האבן" — each B4's glyph over its word, "משלכם" last and dashed — then "שמורות", the row's own
// drawn stones as chips; "גודל (מ״מ)" and "כמה ברצף"; and B4's line on where the colour comes from.
//
// A tile or a chip picked is ONE change (the card makes it one undo step); so is a committed number. The
// arrow keys move between the tiles, flipped under RTL (→ = the previous, ↓ the row below); Space or
// Enter picks. A drawn stone picked takes its drawn height as its size (ruling T2-a); its thickness stays
// its own. "+ אבן משלכם" in שמורות — and the "משלכם" tile while the row holds no drawn stone yet — opens
// Task 7's dialog (./stone-dialog.tsx, ruling P3) through `onDraw`, from the stone shown. A saved stone's
// chip has a bin — a removal is `danger` with a bin, never an ✕ (ui-design-system.md, ruling T7-b): asked
// first (ConfirmDialog), and refused while a strand of the row hangs it ("האבן בשימוש במחרוזת", C8). No price here: lib/catalog/strand-edit.ts is in check:costs' client-facing list.
//
// After the row's stones, "שמורות" lists the business's library (part shapes Plan 8, L5), each chip with a
// small "מהספרייה": a pick hands its id up (`onPickLibrary`) — the item copies the stone into the row and
// sets it here, one step — and why it could not be (the row is full) is said under the chips. A library
// chip is never pressed: once picked, the stone is the ROW's, and the row's chip is the one pressed. The
// heading's "…" opens the library's manage dialog for stones (`onManage`).
import { useState, type KeyboardEvent } from "react";
import { BookmarkPlus, Plus, Trash2 } from "lucide-react";
import { sampledOutline, STONE_COUNT, STONE_LABEL, STONE_SHAPE_KEYS, STONE_SIZE_MM, type CustomStone, type Stone, type StoneShape } from "@/lib/catalog/stones";
import { tabKeyTarget } from "@/components/tab-keys";
import { inlineLabelClassName } from "@/components/control";
import { Tooltip } from "@/components/tooltip";
import { NumberField } from "@/components/number-field";
import { Button } from "@/components/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ShapeTile } from "./shape-tile";
import { SavedHeading } from "./library-manage-dialog";

/** B4's glyphs, in a 26-unit box, the stone's top (where it hangs) up. */
export const STONE_GLYPH: Record<StoneShape, string> = {
  octagon: "M9 3h8l6 6v8l-6 6H9l-6-6V9z",
  pear: "M13 2C19 10 21 15 21 18a8 8 0 0 1-16 0c0-3 2-8 8-16z",
  drop: "M13 2C18 9 19 14 19 17a6 6 0 0 1-12 0c0-3 1-8 6-15z",
  prism: "M10 2h6l2 4v14l-2 4h-6l-2-4V6z",
  ball: "M13 3a10 10 0 1 1 0 20a10 10 0 1 1 0-20z",
  bead: "M13 7a6 6 0 1 1 0 12a6 6 0 1 1 0-12z",
  square: "M5 5h16v16H5z",
  star: "M13 2l3 7h7l-6 5 2 8-6-4-6 4 2-8-6-5h7z",
  k9: "M8 3l9 1 5 7-2 9-8 3-7-5-1-8z",
  custom: "M13 3C20 9 20 17 13 23C6 17 6 9 13 3Z",
};
/** Each glyph's extent from top to bottom in its box — what the strand line scales to the stone's size. */
export const GLYPH_SPAN: Record<StoneShape, readonly [number, number]> = {
  octagon: [3, 23],
  pear: [2, 26],
  drop: [2, 23],
  prism: [2, 24],
  ball: [3, 23],
  bead: [7, 19],
  square: [5, 21],
  star: [2, 22],
  k9: [3, 23],
  custom: [3, 23],
};

/** A drawn stone's outline as a path in a `box`-px square, its top up — the chips' glyph. */
export function drawnPath(c: CustomStone, box: number, pad = 2): string {
  const pts = sampledOutline({ points: c.outline, curves: c.edgeCurves ?? c.outline.map(() => null) });
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x0 = Math.min(...xs);
  const y1 = Math.max(...ys);
  const w = Math.max(...xs) - x0;
  const h = y1 - Math.min(...ys);
  const k = (box - 2 * pad) / Math.max(w, h, 1e-3);
  const ox = (box - w * k) / 2;
  const oy = (box - h * k) / 2;
  // The outline's y is UP (mm about its hang point): the top of the box is its highest point.
  return pts.map((p, i) => `${i ? "L" : "M"}${(ox + (p.x - x0) * k).toFixed(1)} ${(oy + (y1 - p.y) * k).toFixed(1)}`).join("") + "Z";
}

/** A drawn stone's height, whole mm held to a stone's bounds — the size it is picked at (ruling T2-a). */
export function drawnHeightMm(c: CustomStone): number {
  const ys = sampledOutline({ points: c.outline, curves: c.edgeCurves ?? c.outline.map(() => null) }).map((p) => p.y);
  return Math.min(STONE_SIZE_MM[1], Math.max(STONE_SIZE_MM[0], Math.round(Math.max(...ys) - Math.min(...ys))));
}

/** One stone's glyph at `size` px: a drawn stone its own outline, any other B4's glyph. */
export function StoneGlyph({ stone, custom, size = 16 }: { stone: Stone; custom: readonly CustomStone[]; size?: number }) {
  const drawn = stone.shape === "custom" ? custom.find((c) => c.id === stone.customId) : undefined;
  return (
    <svg width={size} height={size} viewBox={drawn ? `0 0 ${size} ${size}` : "0 0 26 26"} aria-hidden className="shrink-0">
      <path d={drawn ? drawnPath(drawn, size, 1) : STONE_GLYPH[stone.shape === "custom" ? "octagon" : stone.shape]} className="fill-accent-tint stroke-muted" strokeWidth={drawn ? 1 : 1.6} strokeLinejoin="round" />
    </svg>
  );
}

/** A drawn stone the library keeps, as the picker lists it. */
export interface LibraryStone {
  id: string;
  name: string;
  stone: Omit<CustomStone, "id">;
}

const COLS = 4;

/** The tile the arrow keys move to from tile `i` of `n` in a grid of COLS, right to left — ← and → as a
 *  tab row reads them (components/tab-keys.ts: → the previous), ↑ and ↓ a row; null for any other key. */
function gridKeyTarget(key: string, i: number, n: number): number | null {
  if (key === "ArrowDown") return Math.min(n - 1, i + COLS);
  if (key === "ArrowUp") return Math.max(0, i - COLS);
  return tabKeyTarget(key, i, n);
}

export function StonePicker({
  stone,
  draftSize,
  count,
  custom,
  onStone,
  onSize,
  onCount,
  onNone,
  onRemove,
  removeName,
  onDraw,
  onForget,
  inUse,
  onSaveLibrary,
  savedInLibrary,
  library,
  onPickLibrary,
  onManage,
}: {
  /** The stone shown — null while nothing is picked yet ("+ אבן" before its first tile). */
  stone: Stone | null;
  /** The size shown while nothing is picked yet. */
  draftSize?: number;
  /** How many in a row; absent for the end stone (one). */
  count?: number;
  /** The row's drawn stones, cleaned — "שמורות". */
  custom: readonly CustomStone[];
  /** A tile or a saved stone picked, at the size it is to be. */
  onStone: (stone: Stone) => void;
  onSize: (sizeMm: number) => void;
  onCount?: (count: number) => void;
  /** The end stone taken away ("ללא"). */
  onNone?: () => void;
  /** This run taken out of the strand — asked first (ConfirmDialog). */
  onRemove?: () => void;
  /** The run in words, for the question. */
  removeName?: string;
  /** "+ אבן משלכם": draw a stone, starting from `from` (the stone shown, a pear when none). */
  onDraw?: (from: Stone) => void;
  /** A drawn stone taken off the row — asked first; never while `inUse` says a strand hangs it. */
  onForget?: (c: CustomStone) => void;
  inUse?: (id: string) => boolean;
  /** A drawn stone of the row kept in the library too; answers why it was not (nothing = kept). */
  onSaveLibrary?: (c: CustomStone) => Promise<string | void>;
  /** The library keeps this drawing already: no save is offered. */
  savedInLibrary?: (c: CustomStone) => boolean;
  /** The library's drawn stones — listed after the row's. */
  library?: readonly LibraryStone[];
  /** A library stone picked; answers why it could not be. */
  onPickLibrary?: (id: string) => string | void;
  /** "ניהול הספרייה" for the library's stones. */
  onManage?: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const [forgetting, setForgetting] = useState<CustomStone | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const [savedNote, setSavedNote] = useState<{ text: string; bad: boolean; row: string } | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  // Why a library stone could not be picked — said of the row's stones as they were: once they change, it goes.
  const rowKey = custom.map((c) => c.id).join("|");
  const [libraryWhy, setLibraryWhy] = useState<{ text: string; row: string } | null>(null);
  const shownSavedNote = savedNote && savedNote.row === rowKey ? savedNote : null;
  const shownLibraryWhy = libraryWhy && libraryWhy.row === rowKey ? libraryWhy.text : null;
  const fromLibrary = onPickLibrary ? (library ?? []) : [];
  const size = stone?.sizeMm ?? draftSize ?? 14;
  const shownShape = stone?.shape ?? null;
  const draw = () => onDraw?.(stone ?? { shape: "pear", sizeMm: size });
  const onTile = (shape: StoneShape) => {
    if (shape !== "custom") return onStone({ shape, sizeMm: size });
    const first = custom[0];
    if (first) onStone({ shape: "custom", sizeMm: drawnHeightMm(first), customId: first.id });
    // None drawn yet: the tile draws one (P3).
    else draw();
  };
  const forget = (c: CustomStone) => {
    if (inUse?.(c.id)) return setRefused(c.id);
    setRefused(null);
    setForgetting(c);
  };
  // The arrow keys move the focus between the tiles; the picked one (else the first) is the one Tab
  // reaches.
  const tabbed = Math.max(0, shownShape ? STONE_SHAPE_KEYS.indexOf(shownShape) : 0);
  const onKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    const tiles = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=radio]")];
    const i = tiles.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    const to = gridKeyTarget(e.key, i, tiles.length);
    if (to === null) return;
    e.preventDefault();
    tiles[to].focus();
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="צורת האבן" onKeyDown={onKeys}>
        {STONE_SHAPE_KEYS.map((shape, i) => {
          const own = shape === "custom";
          return (
            <ShapeTile
              key={shape}
              label={STONE_LABEL[shape]}
              on={shownShape === shape}
              dashed={own}
              tabIndex={i === tabbed ? 0 : -1}
              disabled={own && !custom.length && !onDraw}
              title={own && !custom.length ? (onDraw ? "ציור אבן משלכם" : "אין עדיין אבנים משלכם בפריט") : undefined}
              onPick={() => onTile(shape)}
            >
              <svg width={26} height={26} viewBox="0 0 26 26" aria-hidden>
                <path d={STONE_GLYPH[shape]} strokeWidth={1.2} strokeLinejoin="round" />
              </svg>
            </ShapeTile>
          );
        })}
      </div>
      {(custom.length > 0 || fromLibrary.length > 0 || onDraw) && (
        <div>
          {/* The same heading with its "…" or without (the library unreadable): one look. */}
          {onManage ? <SavedHeading title="שמורות" onManage={onManage} /> : <div className={`mb-1 ${inlineLabelClassName}`}>שמורות</div>}
          <div className="flex flex-wrap gap-1.5">
            {custom.map((c) => {
              const on = stone?.shape === "custom" && stone.customId === c.id;
              return (
                <span
                  key={c.id}
                  className={
                    "inline-flex h-[30px] max-w-full items-center rounded-pill border text-[13px] transition-colors " +
                    (on ? "border-accent-line bg-accent-wash font-bold text-accent-deep" : "border-border bg-inset text-ink hover:border-accent-line")
                  }
                >
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      if (!on) onStone({ shape: "custom", sizeMm: drawnHeightMm(c), customId: c.id });
                    }}
                    className={"inline-flex h-full min-w-0 items-center gap-1.5 rounded-pill ps-2.5 " + (onForget ? "pe-1" : "pe-2.5")}
                  >
                    <StoneGlyph stone={{ shape: "custom", sizeMm: 0, customId: c.id }} custom={custom} size={14} />
                    <span className="truncate">{c.name}</span>
                  </button>
                  {onSaveLibrary && !savedInLibrary?.(c) && (
                    <Tooltip label={`שמירת ״${c.name}״ בספרייה`} describe={false}>
                      <button
                        type="button"
                        aria-label={`שמירת האבן ״${c.name}״ בספרייה`}
                        aria-busy={saving === c.id}
                        onClick={() => {
                          if (saving) return;
                          setSaving(c.id);
                          void onSaveLibrary(c)
                            .then((why) => setSavedNote(why ? { text: why, bad: true, row: rowKey } : { text: `״${c.name}״ נשמרה בספרייה`, bad: false, row: rowKey }))
                            .finally(() => setSaving(null));
                        }}
                        className="me-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-pill text-muted transition-colors hover:bg-accent-tint hover:text-accent"
                      >
                        <BookmarkPlus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                      </button>
                    </Tooltip>
                  )}
                  {onForget && (
                    // Button's `danger` look (components/button.tsx), at the chip's size.
                    <button
                      type="button"
                      aria-label={`הסרת האבן ״${c.name}״ מהפריט`}
                      title={`הסרת האבן ״${c.name}״ מהפריט`}
                      onClick={() => forget(c)}
                      className="me-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-pill text-muted transition-colors hover:bg-alert-tint hover:text-alert-ink"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                    </button>
                  )}
                </span>
              );
            })}
            {fromLibrary.map((l) => (
              // The full name in a tooltip: a long one is cut in the chip. It is already the chip's name.
              <Tooltip key={`library:${l.id}`} label={l.name} describe={false}>
                <button
                  type="button"
                  aria-label={`${l.name} מהספרייה`}
                  onClick={() => {
                    const text = onPickLibrary?.(l.id);
                    setLibraryWhy(text ? { text, row: rowKey } : null);
                  }}
                  className="inline-flex h-[30px] max-w-full items-center gap-1.5 rounded-pill border border-border bg-inset px-2.5 text-[13px] text-ink transition-colors hover:border-accent-line"
                >
                  <svg width={14} height={14} viewBox="0 0 14 14" aria-hidden className="shrink-0">
                    <path d={drawnPath({ ...l.stone, id: l.id }, 14, 1)} className="fill-accent-tint stroke-muted" strokeWidth={1} strokeLinejoin="round" />
                  </svg>
                  <span className="truncate">{l.name}</span>
                  <span aria-hidden className="shrink-0 text-[11px] font-normal text-muted">
                    מהספרייה
                  </span>
                </button>
              </Tooltip>
            ))}
            {onDraw && (
              <button
                type="button"
                onClick={draw}
                className="inline-flex h-[30px] items-center gap-1 rounded-pill border border-dashed border-accent-line px-2.5 text-[13px] font-bold text-accent transition-colors hover:bg-accent-tint"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
                אבן משלכם
              </button>
            )}
          </div>
          {shownSavedNote && (
            <p role={shownSavedNote.bad ? "alert" : "status"} className={"mt-1.5 text-[13px] font-medium " + (shownSavedNote.bad ? "text-alert-ink" : "text-muted")}>
              {shownSavedNote.text}
            </p>
          )}
          {shownLibraryWhy && (
            <p role="alert" className="mt-1.5 text-[13px] font-medium text-alert-ink">
              {shownLibraryWhy}
            </p>
          )}
          {refused && custom.some((c) => c.id === refused) && (
            <p role="alert" className="mt-1.5 text-[13px] font-medium text-alert-ink">
              האבן בשימוש במחרוזת
            </p>
          )}
          {onForget && (
            <ConfirmDialog
              open={!!forgetting}
              title={`להסיר את ${forgetting?.name ?? "האבן"} מהפריט?`}
              body="היא לא תופיע עוד בבחירת האבן. אפשר להחזיר אותה בביטול (Ctrl+Z)."
              confirmLabel="הסרה"
              confirmIcon={Trash2}
              onConfirm={() => {
                const c = forgetting;
                setForgetting(null);
                if (c) onForget(c);
              }}
              onClose={() => setForgetting(null)}
            />
          )}
        </div>
      )}
      <NumberField
        layout="inline"
        label="גודל (מ״מ)"
        wrapperClassName="justify-between"
        className="w-[72px]"
        min={STONE_SIZE_MM[0]}
        max={STONE_SIZE_MM[1]}
        commitOnBlur
        value={size}
        onChange={(v) => onSize(Math.round(v))}
      />
      {count !== undefined && onCount && (
        <NumberField
          layout="inline"
          label="כמה ברצף"
          wrapperClassName="justify-between"
          className="w-[72px]"
          min={STONE_COUNT[0]}
          max={STONE_COUNT[1]}
          commitOnBlur
          value={count}
          onChange={(v) => onCount(Math.round(v))}
        />
      )}
      <p className="text-[13px] leading-[18px] text-ink-soft">הצבע בא מגימור הקריסטל של הקומה, ומשתנה לפי סדר הצבעים.</p>
      {onNone && stone && (
        <Button type="button" variant="outline" size="sm" className="w-full" onClick={onNone}>
          ללא אבן בסוף
        </Button>
      )}
      {onRemove && (
        <>
          <Button type="button" variant="danger" size="sm" className="w-full" icon={<Trash2 className="h-4 w-4" />} onClick={() => setAsking(true)}>
            הסרה מהמחרוזת
          </Button>
          <ConfirmDialog
            open={asking}
            title={`להסיר את ${removeName ?? "האבן"} מהמחרוזת?`}
            body="אפשר להחזיר אותה בביטול (Ctrl+Z)."
            confirmLabel="הסרה"
            confirmIcon={Trash2}
            onConfirm={() => {
              setAsking(false);
              onRemove();
            }}
            onClose={() => setAsking(false)}
          />
        </>
      )}
    </div>
  );
}

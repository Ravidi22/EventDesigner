"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { AlignHorizontalSpaceAround, AlignVerticalSpaceAround, BookmarkPlus, Crosshair, LayoutGrid, Orbit, PaintRoller, AlignHorizontalDistributeCenter, Shuffle, WandSparkles, type LucideIcon } from "lucide-react";
import { Bar, Note, PanelRow } from "@/components/inspector-bar";
import { Popover } from "@/components/popover";
import { Tooltip } from "@/components/tooltip";
import { Button } from "@/components/button";
import { NumberField } from "@/components/number-field";
import { InspectorDivider } from "@/components/plan-canvas";
import { SwitchRow } from "@/components/toggle";
import { Segmented } from "@/components/segmented";
import { DEFAULT_GROUP, EDGE_DEFAULT_MM, GROUP_MAX, GROUP_MIN, SPREAD_KINDS, SPREAD_LABEL, SPREAD_MAX } from "@/lib/design-document/scatter";
import type { PlacementSpread, SpreadKind } from "@/lib/design-document/types";
import type { ArrangeKind } from "@/lib/design-document/dressing";
import type { HeightWave } from "@/lib/studio/hang-over";

// The bar over a table being dressed (its focus mode — see DressingOverlay in canvas-stage.tsx).
// Above the plan rather than in the inspector's place along the bottom: the inspector is still
// there, for whatever is selected ON the table (a candlestick's shade, the cloth), and this is about
// the table as a whole — how its items stand, and which other tables should look like it.

/** The "דפוס" chip's name: its tooltip and what a screen reader says. */
const PATTERN_LABEL = "החלת העיצוב על שולחנות נוספים";

const ACTIONS: { kind: ArrangeKind; icon: LucideIcon; label: string }[] = [
  { kind: "center", icon: Crosshair, label: "למרכז" },
  { kind: "row", icon: AlignHorizontalSpaceAround, label: "בשורה" },
  { kind: "column", icon: AlignVerticalSpaceAround, label: "בטור" },
  { kind: "ring", icon: Orbit, label: "במעגל" },
];

export function DressingBar({
  title,
  count,
  hungCount = 0,
  setting = false,
  selectedCount,
  arranged,
  onArrange,
  onAuto,
  spread,
  onSpread,
  onSpreadArea,
  onAbove,
  onPattern,
  designs,
  onClose,
}: {
  title: string;
  /** Items on the table. */
  count: number;
  /** …and hung over it (Placement.over) — arranged by the same actions, in the same frame. */
  hungCount?: number;
  /** The table (or its block) wears a place setting — a design the דפוס carries too (EVE-132's
   *  carrySetting), so a table dressed with a setting alone has something to apply. */
  setting?: boolean;
  /** Of them, selected — the arrange actions act on these when there are two or more. */
  selectedCount: number;
  arranged: boolean;
  onArrange: (kind: ArrangeKind) => void;
  onAuto: () => void;
  /** The one item selected on or over the table, for "פיזור": its name and how many of it there
   *  are already. Null when none, or more than one, is selected. */
  spread?: SpreadSubject | null;
  /** N of the selected item, evenly along the table's spine; a hung one may rise and fall (wave). */
  onSpread?: SpreadAction;
  /** The AREA the copies keep to, as "פיזור" stands while it is open (the edge typed, mm), for the plan
   *  to draw on the table; null when it closes. */
  onSpreadArea?: (edgeMm: number | null) => void;
  /** One of the selected HUNG item above each item set out on the table. */
  onAbove?: (wave?: HeightWave | null) => void;
  /** Opens the דפוס dialog (ApplyTablesDialog, EVE-148) for this table's whole design. */
  onPattern: () => void;
  /** The saved table designs (TableDesignsPanel), bound to this table. */
  designs: ReactNode;
  onClose: () => void;
}) {
  // What each action acts on, said truly: "to the centre" takes one selected item on its own.
  const scopeOf = (kind: ArrangeKind) =>
    selectedCount >= 2 ? `${selectedCount} הנבחרים` : selectedCount === 1 && kind === "center" ? "הפריט הנבחר" : "כל הפריטים";
  const any = count + hungCount;
  // What the דפוס would carry: what is on and over the table, and its place setting (PR #115
  // review: a table wearing a setting alone was told it had no design).
  const bare = any === 0 && !setting;
  const patternChip = (
    <button
      type="button"
      disabled={bare}
      aria-haspopup="dialog"
      onClick={onPattern}
      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-semibold text-ink-soft transition-colors hover:bg-accent-tint hover:text-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
    >
      <LayoutGrid className="h-4 w-4 shrink-0" strokeWidth={1.75} />
      <span className="sr-only">{PATTERN_LABEL}</span>
      <span>דפוס</span>
    </button>
  );
  return (
    <Bar
      icon={PaintRoller}
      title={title}
      facts={
        any === 0
          ? "גררו פריטי עיצוב מהקטלוג אל השולחן - או מעליו"
          : `${count} על השולחן${hungCount ? ` · ${hungCount} מעליו` : ""} · ${arranged ? "מסודר ביד" : "סידור אוטומטי"} · גרירה או חיצים מזיזים (Shift - צעד גדול) · Esc ליציאה`
      }
      onClose={onClose}
    >
      {ACTIONS.map(({ kind, icon: Icon, label }) => (
        <button
          key={kind}
          type="button"
          disabled={any === 0}
          onClick={() => onArrange(kind)}
          title={`${label} - ${scopeOf(kind)}`}
          className="inline-flex items-center gap-1.5 rounded-sm px-2 py-1 text-xs font-semibold text-ink-soft transition-colors hover:bg-accent-tint hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Icon className="h-3.5 w-3.5" strokeWidth={2} />
          {label}
        </button>
      ))}
      <button
        type="button"
        disabled={!arranged}
        onClick={onAuto}
        title="חזרה לסידור האוטומטי - הפריטים מסתדרים לפי צורת השולחן"
        className="inline-flex items-center gap-1.5 rounded-sm px-2 py-1 text-xs font-semibold text-ink-soft transition-colors hover:bg-accent-tint hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
      >
        <WandSparkles className="h-3.5 w-3.5" strokeWidth={2} />
        אוטומטי
      </button>
      {onSpread && <SpreadPopover spread={spread ?? null} onSpread={onSpread} onArea={onSpreadArea} onAbove={onAbove} />}
      <InspectorDivider />
      <Popover label="עיצובי שולחן" icon={BookmarkPlus} value="עיצובים" panelClassName="w-72" side="bottom">
        {designs}
      </Popover>
      {/* The bar's chip look (Popover's "chip" trigger), opening the dialog rather than a panel.
          Disabled, it still says what it is and why (PR #107 review): a disabled button gets no
          pointer events, so it is wrapped in a span that takes them, as IconButton does. */}
      <Tooltip label={bare ? `${PATTERN_LABEL} - אין עדיין עיצוב על השולחן` : PATTERN_LABEL} describe={false}>
        {bare ? <span className="inline-flex shrink-0 cursor-not-allowed [&>button]:pointer-events-none">{patternChip}</span> : patternChip}
      </Tooltip>
    </Bar>
  );
}

/** The one item selected on or over the table, for "פיזור": its name, how many of it there are
 *  already, whether it hangs (then its height, and how many items stand on the table to hang one
 *  above each of). */
export interface SpreadSubject {
  name: string;
  count: number;
  overhead: boolean;
  heightMm?: number;
  dressed?: number;
  /** It stands ON the table and is laid by a rule (EVE-210): the line, groups and scatter are offered.
   *  False for a hung item and for what lies along the table (a runner). */
  layouts?: boolean;
  /** How it is laid now, when it is a spread already. */
  current?: PlacementSpread;
  /** The deepest edge its table (its block, when laid over one) takes, cm (scatter.ts edgeLimit). */
  edgeMaxCm?: number;
  /** The count did not fit the area as it is laid now: the gap, or the area, gave way. */
  tight?: boolean;
}

/** Two hang heights alternated along a run, typed in cm — the fields shared by every run of
 *  pendants the studio lays (the spread over a table, the row run on the item's own bar). */
export function WaveFields({ on, a, b, onOn, onA, onB }: { on: boolean; a: number; b: number; onOn: (v: boolean) => void; onA: (cm: number) => void; onB: (cm: number) => void }) {
  return (
    <>
      <SwitchRow checked={on} onChange={onOn} label="גבהים לסירוגין" hint="הראשון, השלישי, החמישי… בגובה א׳; השאר בגובה ב׳ - שורה שעולה ויורדת." />
      {on && (
        <PanelRow label="גובה א׳ / ב׳ (ס״מ)">
          <NumberField aria-label="גובה א׳ בס״מ" decimals={0} min={30} max={3000} value={a} onChange={onA} className="w-20" />
          <span className="text-xs text-muted">/</span>
          <NumberField aria-label="גובה ב׳ בס״מ" decimals={0} min={30} max={3000} value={b} onChange={onB} className="w-20" />
        </PanelRow>
      )}
    </>
  );
}

/** The wave as the run takes it, in mm — null when it is off. */
export const waveOf = (on: boolean, aCm: number, bCm: number): HeightWave | null => (on ? { a: aCm * 10, b: bCm * 10 } : null);

/** "פיזור" — N of the selected item on the table (EVE-210): in a line along the table's spine (its long
 *  centre line, or round the band of an arc, lib/studio/spine.ts), in groups of a few, or scattered
 *  as if by hand — each table its own scatter, "ערבוב מחדש" another one. The count starts at how many
 *  there already are. A HUNG item is laid in a line only, may rise and fall along it, and may be hung
 *  once above each item on the table. */
function SpreadPopover({ spread, onSpread, onArea, onAbove }: { spread: SpreadSubject | null; onSpread: SpreadAction; onArea?: (edgeMm: number | null) => void; onAbove?: (wave?: HeightWave | null) => void }) {
  const [typed, setTyped] = useState<number | null>(null);
  const n = typed ?? Math.max(1, spread?.count ?? 1);
  const [waveOn, setWaveOn] = useState(false);
  const base = Math.round((spread?.heightMm ?? 3000) / 10);
  const [a, setA] = useState<number | null>(null);
  const [b, setB] = useState<number | null>(null);
  const aCm = a ?? base;
  const bCm = b ?? Math.max(30, base - 40);
  const wave = spread?.overhead ? waveOf(waveOn, aCm, bCm) : null;
  const [pickedKind, setKind] = useState<SpreadKind | null>(null);
  const [pickedSize, setSize] = useState<number | null>(null);
  const kind: SpreadKind = spread?.layouts ? (pickedKind ?? spread.current?.kind ?? "line") : "line";
  const size = pickedSize ?? spread?.current?.groupSize ?? DEFAULT_GROUP;
  // THE AREA (EVE-210): the table's own shape, this far in from its edge — whole cm, held to what the
  // table leaves; a new spread starts at 20 cm, and so does one laid before the area existed (it keeps
  // its old rules until it is laid again from here).
  const [pickedEdge, setEdge] = useState<number | null>(null);
  // The bar can go while the popover is open (its item deleted, undone, the selection gone) — and a
  // Popover that unmounts never reports its close: the preview would stay and draw its dashed area on
  // the next item chosen (review #197, round 4). So it is cleared when this goes. `onArea` is the
  // studio's state setter, the same every render, so this runs on unmount only.
  useEffect(() => () => onArea?.(null), [onArea]);
  const edgeMax = Math.max(0, spread?.edgeMaxCm ?? EDGE_DEFAULT_MM / 10);
  const edgeCm = Math.min(edgeMax, pickedEdge ?? Math.round((spread?.current?.edgeMm ?? EDGE_DEFAULT_MM) / 10));
  const layout = (more?: { reshuffle: true }) => ({ kind, ...(kind === "groups" ? { groupSize: size } : {}), edgeMm: edgeCm * 10, ...more });
  const where = spread?.overhead ? "מעל השולחן" : "על השולחן";
  const note = !spread
    ? ""
    : kind === "groups"
      ? `${n} × ${spread.name} ${where}, בקבוצות של ${Math.min(size, n)} - כל שולחן מקבל סידור משלו. גרירה של אחד מהם משחררת את כולם לסידור ביד.`
      : kind === "scatter"
        ? `${n} × ${spread.name} ${where}, מפוזרים בחופשיות, הרחק מהכלים - כל שולחן מקבל פיזור משלו. גרירה של אחד מהם משחררת את כולם לסידור ביד.`
        : `${n} × ${spread.name} ${where}, במרווחים שווים לאורך קו האמצע של השולחן - גם סביב קשת. ${spread.layouts ? "גרירה של אחד מהם משחררת את כולם לסידור ביד." : "עותקים נוספים או מוסרים לפי הכמות; שאר הפריטים נשארים במקומם."}`;
  // "ערבוב מחדש" only for what is already laid that way: it lays the same count again, another seed.
  const reshuffle =
    !!spread?.layouts && spread.current?.kind === kind && kind !== "line" && spread.count === n && (kind !== "groups" || (spread.current.groupSize ?? DEFAULT_GROUP) === size) && spread.current.edgeMm === edgeCm * 10;
  return (
    <Popover
      label="פיזור על השולחן"
      icon={AlignHorizontalDistributeCenter}
      value="פיזור"
      panelClassName="w-72"
      side="bottom"
      disabled={!spread}
      onOpenChange={(open) => onArea?.(open && spread?.layouts ? edgeCm * 10 : null)}
    >
      {spread && (
        <>
          <PanelRow label="כמה" htmlFor="spread-count">
            <NumberField id="spread-count" aria-label="כמה" decimals={0} min={1} max={SPREAD_MAX} value={n} onChange={(v) => setTyped(Math.max(1, Math.min(SPREAD_MAX, Math.round(v))))} className="w-20" />
          </PanelRow>
          {spread.layouts && (
            <Segmented label="סידור" value={kind} options={SPREAD_KINDS.map((k) => [k, SPREAD_LABEL[k]] as const)} onChange={setKind} />
          )}
          {kind === "groups" && (
            <PanelRow label="בכל קבוצה" htmlFor="spread-group">
              <NumberField id="spread-group" aria-label="בכל קבוצה" decimals={0} min={GROUP_MIN} max={GROUP_MAX} value={size} onChange={(v) => setSize(Math.max(GROUP_MIN, Math.min(GROUP_MAX, Math.round(v))))} className="w-20" />
            </PanelRow>
          )}
          {spread.layouts && (
            <PanelRow label="מרחק מהקצה (ס״מ)" htmlFor="spread-edge">
              <NumberField
                id="spread-edge"
                aria-label="מרחק מהקצה בס״מ"
                decimals={0}
                min={0}
                max={edgeMax}
                value={edgeCm}
                onChange={(v) => {
                  const cm = Math.max(0, Math.min(edgeMax, Math.round(v)));
                  setEdge(cm);
                  onArea?.(cm * 10);
                }}
                className="w-20"
              />
            </PanelRow>
          )}
          <Note>{note}</Note>
          {spread.tight && spread.layouts && (
            <Note>
              {spread.current?.edgeMm !== undefined
                ? `צפוף - אין מקום ל־${spread.count} בשטח הזה. הם קרובים זה לזה או חורגים ממנו; אפשר להקטין את המרחק מהקצה או את הכמות.`
                : `צפוף - אין מקום ל־${spread.count} על השולחן הזה בסידור הזה; אפשר להקטין את הכמות.`}
            </Note>
          )}
          {spread.overhead && <WaveFields on={waveOn} a={aCm} b={bCm} onOn={setWaveOn} onA={setA} onB={setB} />}
          <Button size="sm" className="mt-2 w-full" onClick={() => onSpread(n, wave, spread.layouts ? layout() : undefined)}>
            {kind === "line" ? `פיזור ${n} לאורך השולחן` : kind === "groups" ? `פיזור ${n} בקבוצות` : `פיזור ${n} בחופשיות`}
          </Button>
          {reshuffle && (
            <Button size="sm" variant="outline" className="mt-2 w-full" onClick={() => onSpread(n, null, layout({ reshuffle: true }))}>
              <Shuffle className="h-3.5 w-3.5" strokeWidth={2} />
              ערבוב מחדש
            </Button>
          )}
          {spread.overhead && onAbove && (
            <Button size="sm" variant="outline" className="mt-2 w-full" disabled={!spread.dressed} onClick={() => onAbove(wave)}>
              {spread.dressed ? `אחד מעל כל פריט שעל השולחן (${spread.dressed})` : "אין פריטים על השולחן לתלות מעליהם"}
            </Button>
          )}
        </>
      )}
    </Popover>
  );
}

/** What "פיזור" asks the studio for: N of the item; a hung run's wave; and, for an item standing on the
 *  table, how they are laid (EVE-210) — `reshuffle` for another scatter of the same. */
export type SpreadAction = (count: number, wave?: HeightWave | null, layout?: { kind: SpreadKind; groupSize?: number; reshuffle?: boolean; edgeMm?: number }) => void;


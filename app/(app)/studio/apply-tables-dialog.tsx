"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Armchair, CircleDot, LayoutGrid, Sparkles, UtensilsCrossed } from "lucide-react";
import type { DesignTable } from "@/lib/design-document/types";
import { Button } from "@/components/button";
import { MODAL_CLASS, ModalFooter, ModalHeader, ModalStatus } from "@/components/modal-frame";
import { Segmented } from "@/components/segmented";
import { SwatchPicker } from "@/components/swatch-field";
import { applyNotice, openingMode, settingChip, type Held } from "@/lib/studio/table-apply";
import { RHYTHM_HINT, scopedPattern, shadeGroups, toggleHandPick, withHandPicks, type PatternTable, type TableRhythm, type TableScope } from "@/lib/studio/table-patterns";
import { isBlock, patternUnits, unitOf, type DressUnit } from "./dressing-units";
import { PatternMap } from "./pattern-map";
import { RhythmTiles } from "./rhythm-tiles";

// THE דפוס DIALOG (EVE-148; spec docs/superpowers/specs/2026-12-24-apply-tables-dialog-design.md,
// boards 7–11 of the canvas "סט כלי שולחן — עורך בקטלוג + החלה על שולחנות"). ONE window behind every
// "apply to other tables" on the sketch — a whole table's design, its chair, its place setting, one
// item — read in three steps: which tables to choose from (a POOL), in which pattern (a RHYTHM read
// on that pool, lib/studio/table-patterns.ts `scopedPattern`), and the map that shows the result
// before the press. Only the header (what travels) and one footer row change with the caller.
//
// It picks UNITS (./dressing-units.ts): a block of grouped tables is one table to every pattern and to
// the count on the button, and it lights whole. The one exception is "שאר הבלוק", offered when the
// source is one member of a block — the block's other tables, each to get what this one has.

/** Who gets what: a set of units (their keys) — or, inside the source's block, of tables — and, when
 *  two shades alternate, the shade they get. The contract the studio's apply actions take. */
export interface PatternGroup {
  keys: string[];
  variantId?: string;
}

/** What is being applied — the caller's kind, and what the header and the footer say about it. */
export type ApplyWhat =
  | {
      kind: "table";
      /** What the apply would carry, as the apply reads it: the whole unit, or — `inBlock`, "שאר
       *  הבלוק" — the source table alone. `items` is "מפה, מרכז שולחן ועוד 2"; `chair` the chair it would
       *  seat the targets in under `mode` (patternChair); `setting` the set's name, if it wears one.
       *  `onTable` and `hung` count what stands on it and hangs over it (lib/studio/table-apply.ts:
       *  a source with nothing on its top empties its targets' tops on "מחליפים"). */
      travels: (mode: "add" | "replace", inBlock: boolean) => { items?: string; chair?: string; setting?: string; onTable: number; hung: number };
      /** What the picked targets hold (the keys as `onApply` takes them): how many have items on
       *  their tops and how many wear a set, so the footer warns only of what one of them would lose. */
      held: (keys: string[], inBlock: boolean) => Held;
    }
  | { kind: "chair"; name: string }
  | { kind: "setting"; name: string; pieces: number }
  | { kind: "item"; name: string; variantId: string; shades: { id: string; name: string; swatch?: string }[] };

const VERB: Record<ApplyWhat["kind"], string> = { table: "העיצוב", chair: "הכיסא", setting: "הסט", item: "הפריט" };

/** The button that opens the dialog, where the inline picker used to sit (board 7). */
export function ApplyTablesButton({ label, onOpen }: { label: string; onOpen: () => void }) {
  return (
    <Button size="sm" variant="outline" className="w-full" onClick={onOpen}>
      <LayoutGrid className="h-3.5 w-3.5" strokeWidth={2} />
      {label}
    </Button>
  );
}

/** "החלת הכיסא על שולחנות נוספים…" — the button's words, per kind. */
export function applyButtonLabel(kind: ApplyWhat["kind"]): string {
  return `החלת ${VERB[kind]} על שולחנות נוספים…`;
}

function Chip({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-pill border border-border bg-surface px-2.5 py-0.5 text-xs text-ink">
      {icon}
      <span className="truncate">{children}</span>
    </span>
  );
}

function Step({ n, title, aside, children }: { n: number; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <span className="nums flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cta text-[11px] font-bold text-on-cta" aria-hidden>
          {n}
        </span>
        <h3 className="flex-1 text-sm font-bold text-ink">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

type Pool = TableScope | "block";

export function ApplyTablesDialog({
  tables,
  units,
  sourceId,
  noBlockMates = false,
  what,
  onApply,
  onClose,
  reserve,
}: {
  tables: DesignTable[];
  /** Every lone table and block on the plan (unitsOf). */
  units: DressUnit[];
  /** The TABLE being applied from — every pattern is read relative to its unit. */
  sourceId: string;
  /** The source is its whole block (the block's own bar), so "שאר הבלוק" means nothing. */
  noBlockMates?: boolean;
  what: ApplyWhat;
  /** `inBlock`: the keys are the source's block-mates (table ids), not units. */
  onApply: (groups: PatternGroup[], mode: "add" | "replace", inBlock: boolean) => void;
  onClose: () => void;
  /** A reserve table's name by table id (reserveLabels, EVE-175): the map and the source wear it. */
  reserve?: ReadonlyMap<string, string>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const poolsRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  // Mounted only while open (the studio renders it under a condition), so it opens on mount.
  // showModal() puts the focus on the first control, the header's ✕ (PR #107 review): it starts at
  // step 1's chosen pool instead, where the dialog's work starts. The ✕ stays in the Tab order.
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) {
      d.showModal();
      poolsRef.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]:enabled')?.focus();
    }
  }, []);
  // Every way out CLOSES the <dialog> first and lets its `close` event tell the studio: a modal closed
  // with close() hands the focus back to the button that opened it, one unmounted while still open
  // drops it on <body> (as library-manage-dialog.tsx). Escape closes it natively.
  const close = () => ref.current?.close();

  const [pool, setPool] = useState<Pool>("all");
  const [rhythm, setRhythm] = useState<TableRhythm>("all");
  const [invert, setInvert] = useState(false);
  // A whole table with nothing on its top (a set alone, a chandelier alone, or both) opens on
  // "מוסיפים" (EVE-183): on "מחליפים" its targets would lose every item on them - the one condition
  // of the footer's warning (lib/studio/table-apply.ts openingMode). Read at opening, for the pool it
  // opens on (every table, not "שאר הבלוק").
  const [mode, setMode] = useState<"replace" | "add">(() => (what.kind === "table" ? openingMode(what.travels("add", false)) : "replace"));
  // One item in two shades (answer 3a): the pattern's OTHER half takes the second shade.
  const [otherShade, setOtherShade] = useState(false);
  const [second, setSecond] = useState(() => (what.kind === "item" ? (what.shades.find((sh) => sh.id !== what.variantId)?.id ?? "") : ""));
  // Tables added or taken out BY HAND over the pattern — by unit key. Any change of pool, rhythm or
  // half clears them: they were picked against the old one (bug round 2026-11-21, DECIDE 5).
  const [handAdded, setHandAdded] = useState<Set<string>>(() => new Set());
  const [handRemoved, setHandRemoved] = useState<Set<string>>(() => new Set());
  const clearHand = () => {
    setHandAdded(new Set());
    setHandRemoved(new Set());
  };
  // "איפוס הבחירה הידנית" is there only while there ARE hand picks, so pressing it unmounts it with
  // the focus on it, and the focus fell to <body> with the dialog still open: the plan behind it then
  // took M, and Delete deleted the source (PR #115 review). It goes to the map's tab stop instead,
  // where the picks being reset were made (else step 1's chosen pool).
  const resetHand = () => {
    clearHand();
    (mapRef.current?.querySelector<SVGGElement>('[tabindex="0"]') ?? poolsRef.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]:enabled'))?.focus();
  };

  const rows: PatternTable[] = useMemo(() => patternUnits(units), [units]);
  const source = unitOf(units, sourceId);
  const sourceKey = source?.key ?? sourceId;
  const sourceTable = tables.find((t) => t.id === sourceId);
  const mates = source && isBlock(source) && !noBlockMates ? source.ids.filter((id) => id !== sourceId) : [];
  const inBlock = pool === "block" && mates.length > 0;

  const read = (scope: TableScope, r: TableRhythm, inv: boolean) => scopedPattern(rows, scope, r, { sourceId: sourceKey, invert: inv });
  const poolCount = (scope: TableScope) => read(scope, "all", false).same.filter((k) => k !== sourceKey).length;
  const halves = rhythm !== "all" && !inBlock;
  const canShade = what.kind === "item" && what.shades.length >= 2 && halves;
  const twoShades = canShade && otherShade && !!second;
  // Two shades read from the SOURCE's half (it keeps the item's shade), so "which half" steps aside.
  const split = inBlock ? { same: mates, other: [] as string[] } : read(pool as TableScope, rhythm, halves && invert && !twoShades);
  const sameHalf = new Set(split.same);
  const byPattern = twoShades ? new Set([...split.same, ...split.other]) : sameHalf;
  const hand = !inBlock && (handAdded.size > 0 || handRemoved.size > 0);
  const picked = hand ? withHandPicks(byPattern, handAdded, handRemoved, sourceKey) : byPattern;
  const togglePick = (key: string) => {
    if (inBlock || key === sourceKey) return;
    const next = toggleHandPick(key, byPattern.has(key), handAdded, handRemoved);
    setHandAdded(next.added);
    setHandRemoved(next.removed);
  };
  // The source is never a target: it already wears what is being applied.
  const targets = inBlock ? [...picked] : [...picked].filter((k) => k !== sourceKey);
  const groups: PatternGroup[] = what.kind === "item" ? shadeGroups(targets, sameHalf, what.variantId, twoShades ? second : undefined) : [{ keys: targets }];
  // The item's own shade, narrowed once — every other kind has none.
  const itemVariant = what.kind === "item" ? what.variantId : undefined;
  const shadeOf = (id: string | undefined) => (what.kind === "item" ? what.shades.find((sh) => sh.id === id) : undefined);
  const fillFor = (key: string) => (twoShades ? (shadeOf(sameHalf.has(key) ? itemVariant : second)?.swatch ?? "var(--color-accent-wash)") : "var(--color-accent-wash)");
  // The same split by name, for a screen reader: the map's colours alone say nothing (EVE-166).
  const shadeName = twoShades ? (key: string) => shadeOf(sameHalf.has(key) ? itemVariant : second)?.name : undefined;

  const keyOf = (tableId: string) => (inBlock ? tableId : (unitOf(units, tableId)?.key ?? tableId));
  const isSource = (tableId: string) => (inBlock ? tableId === sourceId : keyOf(tableId) === sourceKey);

  const num = sourceTable ? (reserve?.get(sourceTable.id) ?? (!sourceTable.unnumbered ? String(sourceTable.number) : "")) : "";
  const sourceName = source && isBlock(source) && noBlockMates ? "הבלוק" : num ? `שולחן ${num}` : "השולחן";
  const noun = inBlock ? (targets.length === 1 ? "שולחן אחד בבלוק" : `${targets.length} שולחנות בבלוק`) : targets.length === 1 ? "שולחן אחד" : `${targets.length} שולחנות`;
  // The verb agrees with the count (PR #115 review): one table "יקבל", more "יקבלו", none at all is
  // said in words (the map's name is what a screen reader says on entering it).
  const gets = targets.length === 1 ? "יקבל" : "יקבלו";
  const mapSays = targets.length === 0 ? `אף שולחן לא יקבל את ${VERB[what.kind]}` : `${noun} ${gets} את ${VERB[what.kind]}`;
  const tablesN = (n: number) => (n === 0 ? "אין" : n === 1 ? "שולחן אחד" : `${n} שולחנות`);

  const travels = what.kind === "table" ? what.travels(mode, inBlock) : undefined;
  const notice = what.kind === "table" && travels ? applyNotice(travels, mode, what.held(targets, inBlock)) : undefined;
  const status = [notice?.text, hand ? "דפוס + בחירה ידנית" : undefined].filter(Boolean).join(" · ");
  const icon = (I: typeof Armchair) => <I className="h-3.5 w-3.5 shrink-0 text-accent" strokeWidth={1.8} aria-hidden />;
  const chips: ReactNode[] =
    what.kind === "table"
      ? [
          travels?.items && <Chip key="i" icon={icon(CircleDot)}>{travels.items}</Chip>,
          travels?.chair && <Chip key="c" icon={icon(Armchair)}>{travels.chair}</Chip>,
          travels?.setting && <Chip key="s" icon={icon(UtensilsCrossed)}>{settingChip(travels.setting, mode)}</Chip>,
        ]
      : what.kind === "chair"
        ? [<Chip key="c" icon={icon(Armchair)}>{what.name}</Chip>]
        : what.kind === "setting"
          ? [<Chip key="s" icon={icon(UtensilsCrossed)}>{`סט ״${what.name}״ · ${what.pieces === 1 ? "חלק אחד" : `${what.pieces} חלקים`}`}</Chip>]
          : [<Chip key="p" icon={icon(Sparkles)}>{what.name}</Chip>];

  const pools: { id: Pool; label: string; sub: string; disabled?: boolean }[] = [
    { id: "all", label: "כל השולחנות", sub: tablesN(poolCount("all")) },
    // Nothing else of the source's type: nothing to choose (QA on #107).
    (() => {
      const n = poolCount("type");
      return { id: "type" as const, label: "אותו סוג", sub: n ? tablesN(n) : "אין עוד מהסוג הזה", disabled: n === 0 };
    })(),
    ...(mates.length ? [{ id: "block" as const, label: "שאר הבלוק", sub: tablesN(mates.length) }] : []),
  ];

  const choosePool = (p: Pool) => {
    setPool(p);
    clearHand();
  };

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby={titleId}
      // ⚠ NEVER PUT A `display` UTILITY ON THE <dialog> ITSELF — see components/event-dialog.tsx.
      className={`${MODAL_CLASS} w-[92vw] max-w-[620px]`}
    >
      {/* Header and footer stay put; only the steps scroll on a short screen. */}
      <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
        <ModalHeader
          tile={<LayoutGrid className="h-4 w-4" strokeWidth={2} aria-hidden />}
          title={`החלת ${VERB[what.kind]} של ${sourceName} על שולחנות נוספים`}
          titleId={titleId}
          facts={
            what.kind === "chair"
              ? "רק הכיסא מתחלף - המפות, הכלים והסט נשארים"
              : what.kind === "setting"
                ? "בכל מקום ישיבה - לפי מספר הכיסאות של כל שולחן"
                : what.kind === "item"
                  ? "פריט אחד - במקום היחסי שלו על כל שולחן"
                  : "מה שעל השולחן עובר - כל אחד במקום היחסי שלו"
          }
          onClose={close}
        />
        <div className="flex shrink-0 flex-wrap gap-1.5 border-b border-border px-5 py-2.5">{chips}</div>

        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto px-5 py-4">
          <Step n={1} title="מאיפה בוחרים">
            <div ref={poolsRef} role="group" aria-label="מאיפה בוחרים" className="grid grid-cols-2 gap-2 sm:flex">
              {pools.map((p) => {
                const on = pool === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={on}
                    disabled={p.disabled}
                    onClick={() => choosePool(p.id)}
                    className={
                      "flex min-w-0 flex-1 flex-col gap-0.5 rounded-md border px-3 py-2 text-start transition-colors disabled:cursor-not-allowed disabled:opacity-45 " +
                      (on ? "border-accent bg-accent-tint" : "border-border bg-surface hover:bg-inset")
                    }
                  >
                    <span className={`truncate text-sm font-bold ${on ? "text-accent" : "text-ink"}`}>{p.label}</span>
                    <span className="nums truncate text-xs text-muted">{p.sub}</span>
                  </button>
                );
              })}
            </div>
          </Step>

          <Step n={2} title="באיזה דפוס">
            <RhythmTiles
              value={rhythm}
              disabled={inBlock}
              onChange={(r) => {
                setRhythm(r);
                clearHand();
              }}
            />
            <div className="flex flex-wrap items-center gap-2.5 rounded-md border border-border-soft bg-inset px-3 py-2">
              <p className="min-w-[14rem] flex-1 text-xs leading-relaxed text-ink-soft">
                {inBlock ? "השולחנות האחרים בבלוק - כל אחד מקבל את מה שעל השולחן הזה, באותו מקום." : RHYTHM_HINT[rhythm]}
              </p>
              {halves && !twoShades && (
                // Never shrunk: when the hint needs the room, the toggle wraps to a line of its own.
                <div className="shrink-0">
                <Segmented
                  label="איזה חצי"
                  hideLabel
                  value={invert ? "other" : "same"}
                  options={[
                    ["same", `כמו ${sourceName}`],
                    ["other", "החצי השני"],
                  ]}
                  onChange={(v) => {
                    setInvert(v === "other");
                    clearHand();
                  }}
                />
                </div>
              )}
            </div>
          </Step>

          {canShade && what.kind === "item" && (
            <div className="flex flex-col gap-2 rounded-md border border-border px-3 py-2.5">
              <Segmented
                label="והחצי השני"
                value={otherShade ? "shade" : "keep"}
                options={[
                  ["keep", "נשאר כמו שהוא"],
                  ["shade", "מקבל גוון אחר"],
                ]}
                onChange={(v) => {
                  setOtherShade(v === "shade");
                  clearHand();
                }}
              />
              {otherShade && (
                <SwatchPicker options={what.shades.filter((sh) => sh.id !== what.variantId)} value={second} onChange={setSecond} label="הגוון השני" />
              )}
            </div>
          )}
          <Step
            n={3}
            title="בודקים על המפה"
            aside={
              hand ? (
                <button type="button" onClick={resetHand} className="shrink-0 text-xs font-medium text-accent hover:text-accent-hover">
                  איפוס הבחירה הידנית
                </button>
              ) : !inBlock ? (
                <span className="text-xs text-muted">לחיצה על שולחן מוסיפה או מוציאה</span>
              ) : undefined
            }
          >
            <div ref={mapRef} className="contents">
              <PatternMap
                tables={tables}
                units={units}
                keyOf={keyOf}
                isSource={isSource}
                picked={picked}
                fillFor={fillFor}
                shadeName={shadeName}
                interactive={!inBlock}
                onToggle={togglePick}
                label={`מפת השולחנות - ${mapSays}`}
                reserve={reserve}
              />
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-full bg-accent" aria-hidden />
                {`${sourceName} (המקור)`}
              </span>
              {twoShades ? (
                [itemVariant, second].map((id) => (
                  <span key={id} className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-full border-[1.5px] border-accent" style={{ background: shadeOf(id)?.swatch ?? "var(--color-accent-wash)" }} aria-hidden />
                    {shadeOf(id)?.name ?? ""}
                  </span>
                ))
              ) : (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full border-[1.5px] border-accent bg-accent-wash" aria-hidden />
                  {`${gets} את ${VERB[what.kind]}`}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-full border border-faint bg-canvas" aria-hidden />
                נשארים כמו שהם
              </span>
            </div>
          </Step>

          {what.kind === "table" && (
            <Segmented
              label="מה שכבר על השולחנות האלה"
              value={mode}
              options={[
                ["replace", "מחליפים"],
                ["add", "מוסיפים"],
              ]}
              onChange={setMode}
            />
          )}
          {/* A set goes "add" only onto a table without one (carrySetting) — said in those words. */}
          {what.kind === "setting" && (
            <Segmented
              label="שולחן שכבר יש עליו סט"
              value={mode}
              options={[
                ["replace", "מחליפים"],
                ["add", "משאירים את שלו"],
              ]}
              onChange={setMode}
            />
          )}
        </div>

        {/* The actions at the far end, the primary outermost (Ravid, EVE-148 answer 6a — as the item
            editor and the 3D export). */}
        <ModalFooter actions="end">
          {/* What the targets keep or lose (EVE-183): a warning when "מחליפים" leaves tops bare, a
              quiet line when it takes sets off. ONE status, always mounted, polite: its text changes
              and is read once; the alert is the colour, never a role flipped on (PR #125 review). */}
          <ModalStatus at="start" live tone={notice?.alert ? "alert" : "default"}>
            {status}
          </ModalStatus>
          <Button variant="outline" onClick={close}>
            ביטול
          </Button>
          <Button
            disabled={targets.length === 0}
            onClick={() => {
              onApply(groups, mode, inBlock);
              close();
            }}
          >
            {targets.length === 0
              ? "אין שולחנות בדפוס הזה"
              : twoShades && groups.length > 1
                ? `החלה על ${noun} · ${groups.map((g) => `${g.keys.length} ${shadeOf(g.variantId)?.name ?? ""}`).join(", ")}`
                : `החלה על ${noun}`}
          </Button>
        </ModalFooter>
      </div>
    </dialog>
  );
}

"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ChevronDown, PenLine } from "lucide-react";
import { addablePartsOf, type AddablePart } from "@/lib/catalog/added-parts";
import { previewOf, type PartDraft } from "@/lib/catalog/part-size-edit";
import type { PartKey } from "@/lib/catalog/part-registry";
import type { SymbolKind } from "@/lib/catalog/symbols";
import { itemScene } from "@/lib/scene/item-scene";
import { builtPieces } from "@/lib/scene/pieces";
import { FORM_NAME, FormGlyph } from "./form-glyph";
import { type MapShape, PICKER_SHAPES, SHAPE_LABEL, type ShapePart, usesDiameter } from "@/lib/catalog/types";
import { spiralOutline } from "@/lib/catalog/flower-cover";
import { customShapeBounds } from "@/lib/studio/footprint";
import { petalOutline, waveOutline } from "@/lib/element/front";
import { outlinePathD } from "@/lib/studio/geometry";
import type { EditorView } from "@/lib/catalog/editor-tree";
import { LINE_MM } from "@/lib/catalog/shape-list";
import { ToolGrid, ToolTile } from "@/components/tool-tile";
import { ShapeIcon } from "@/components/shape-grid";

// ── The shapes drawer ──────────────────────────────────────────────────────────────────────────
//
// The studio's layout (catalog rail | canvas | the selection's bar at the foot of it): every shape
// the app knows as a card — dragged onto the canvas, or clicked and then placed with a click — and
// "draw it yourself" at the top of the drawer. No shape is the "main" one: each is a thing ON the
// canvas, moved, turned and resized by the hall plan's own feature layer (StructureFeatures — the
// same handles, not a look-alike), and the row stores the first of them as its base
// (lib/catalog/shape-list.ts).

/** A shape's picture, at a neutral proportion — the drawer's tiles and the shape picker's. */

/** A shape tile — the drawer's and the shape picker's, one look. */

/** The drawer's names where the full one does not fit a tile; the full one is its tooltip. */
const SHAPE_SHORT: Partial<Record<MapShape, string>> = {
  stadium: "קפסולה",
  crescent: "סהר",
  "rounded-u": "צורת ח",
  "quarter-circle": "רבע עיגול",
  "half-circle": "חצי עיגול",
};

// The picker's shapes (PICKER_SHAPES): a קשת חלולה, a צורת ח and an אליפסה חלולה are a half circle,
// a rectangle and a capsule made hollow on the shape's bar.
type RailShape = Exclude<MapShape, "custom">;
const RAIL_SHAPES = PICKER_SHAPES.filter((s): s is RailShape => s !== "custom");
export const isRailShape = (id: string): id is RailShape => (RAIL_SHAPES as readonly string[]).includes(id);

/** The FRONT-only tools (backdrops S2, lib/element/front.ts): a wave and a petal, placed in the חזית
 *  view as hand-drawn faces the designer then reshapes point by point. */
type FrontPreset = "wave" | "petal";
const FRONT_PRESETS: readonly { id: FrontPreset; label: string; title: string }[] = [
  { id: "wave", label: "גל", title: "גל — שכבה גלית, כמו ״הרים״ בקיר רקע" },
  { id: "petal", label: "עלה", title: "עלה — פאנל בצורת עלה כותרת" },
];
export const isFrontPreset = (id: string): id is FrontPreset => id === "wave" || id === "petal";
/** A SPIRAL (lib/catalog/flower-cover.ts spiralOutline; the user, 2026-11-13: "more shapes — like
 *  spiral"): a band winding out from its middle, laid as a hand-drawn outline in the plan or the חזית
 *  view and reshaped point by point like any other. Flowers follow it; anything else is built as it. */
export const SPIRAL = "spiral";
type SpiralPreset = typeof SPIRAL;
export const SPIRAL_MM = 1400;
/** What a click on the canvas places: a shape of the drawer, a front tool, or the spiral. */
export type Armed = RailShape | FrontPreset | SpiralPreset;
export const armedLabel = (a: Armed) => (a === SPIRAL ? "ספירלה" : isFrontPreset(a) ? FRONT_PRESETS.find((t) => t.id === a)!.label : SHAPE_LABEL[a]);

/** The spiral's picture on its tile: its own centre line. */
function SpiralIcon() {
  const pts = Array.from({ length: 49 }, (_, i) => {
    const a = (i / 48) * 2.5 * 2 * Math.PI;
    const r = 1.5 + (9 * i) / 48;
    return `${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`;
  });
  return (
    <svg viewBox="-12 -12 24 24" className="h-6 w-6" aria-hidden>
      <path d={"M" + pts.join("L")} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A spiral laid on the plan at `at`: a hand-drawn outline about that point. */
export function spiralPart(at: { x: number; y: number }): ShapePart {
  const outline = spiralOutline(SPIRAL_MM).map((v) => ({ x: Math.round(v.x + at.x), y: Math.round(v.y + at.y) }));
  const b = customShapeBounds(outline);
  return { id: crypto.randomUUID(), shape: "custom", outline, x: Math.round(b.cx), y: Math.round(b.cy), rotation: 0, widthMm: Math.round(b.w), depthMm: Math.round(b.h) };
}

/** A front tool's picture on its tile: the preset's own outline. */
function FrontPresetIcon({ id }: { id: FrontPreset }) {
  const o = id === "wave" ? waveOutline(26, 14, 3) : petalOutline(16, 22);
  return (
    <svg viewBox="-14 -12 28 24" className="h-6 w-6" aria-hidden>
      <path d={outlinePathD(o.outline, o.edgeCurves)} fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinejoin="round" />
    </svg>
  );
}

/** The probes' answer per draft (one build, then one per part it lacks), kept while the draft lives: the
 *  popover remounts on every open, and a heavy crystal chandelier should not be probed again for the same
 *  draft (PR #62 review). Keyed by the draft object, which the history replaces on every edit. */
const ADDABLE = new WeakMap<PartDraft, Map<string, AddablePart[]>>();
function addableFor(draft: PartDraft, kind: SymbolKind | undefined, style: string | undefined): AddablePart[] {
  let byKind = ADDABLE.get(draft);
  if (!byKind) ADDABLE.set(draft, (byKind = new Map()));
  const k = `${kind ?? ""}|${style ?? ""}`;
  const hit = byKind.get(k);
  if (hit) return hit;
  const product = previewOf(draft);
  let parts: AddablePart[];
  try {
    parts = addablePartsOf(kind, style, builtPieces(itemScene(product).scene), product);
  } catch {
    parts = [];
  }
  byKind.set(k, parts);
  return parts;
}

/** "+ חלק" (plan 2026-12-16 part shapes 6b, L12, board S5b) — the popover's body for a kind with parts:
 *  "חלקים ל<פריט>" first — every part the row's build lacks that adding builds (lib/catalog/added-parts.ts,
 *  probed once per draft while the popover is open), then the levels a part arranged in levels may take
 *  ("קומת זרועות"), then the parts it already has, dimmed ("כבר בפמוט") — and "צורה חופשית" at the foot,
 *  which opens today's tiles unchanged. A kind with nothing to add shows the tiles alone, as before. */
export function AddPartMenu({
  draft,
  kind,
  style,
  noun,
  levels,
  onAdd,
  onAddLevel,
  tiles,
}: {
  draft: PartDraft;
  kind: SymbolKind | undefined;
  style: string | undefined;
  noun: string | undefined;
  /** "קומת <part>" for each part arranged in levels that may take one more. */
  levels: readonly AddablePart[];
  onAdd: (key: PartKey) => void;
  onAddLevel: (key: PartKey) => void;
  tiles: ReactNode;
}) {
  const [free, setFree] = useState(false);
  const parts = useMemo(() => addableFor(draft, kind, style), [draft, kind, style]);
  const toAdd = parts.filter((p) => !p.has);
  const had = parts.filter((p) => p.has);
  if (!noun || (!toAdd.length && !levels.length && !had.length)) return <>{tiles}</>;
  const row = (p: AddablePart, hint: string) => (
    <>
      <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-sm bg-accent-tint text-accent">{p.form ? <FormGlyph form={p.form} size={18} /> : <PenLine className="h-4 w-4" strokeWidth={1.75} />}</span>
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-bold text-ink">{p.label}</span>
        <span className="truncate text-[13px] text-muted">{hint}</span>
      </span>
      {p.form && <span className="ms-auto whitespace-nowrap ps-1 text-xs font-bold text-accent-deep">{FORM_NAME[p.form] + (p.repeats ? " ×" : "")}</span>}
    </>
  );
  const button = "flex w-full items-center gap-2.5 rounded-sm px-1.5 py-1.5 text-start transition-colors hover:bg-inset";
  return (
    <div className="flex flex-col">
      <div className="px-1.5 pb-1 text-xs font-bold text-muted">{`חלקים ל${noun}`}</div>
      <ul className="flex flex-col gap-0.5">
        {toAdd.map((p) => (
          <li key={p.key}>
            <button type="button" className={button} onClick={() => onAdd(p.key)}>
              {row(p, p.hint)}
            </button>
          </li>
        ))}
        {levels.map((p) => (
          <li key={`level|${p.key}`}>
            <button type="button" className={button} onClick={() => onAddLevel(p.key)}>
              {row(p, p.hint)}
            </button>
          </li>
        ))}
        {had.map((p) => (
          <li key={p.key} className="flex items-center gap-2.5 px-1.5 py-1.5 opacity-50">
            {row(p, `כבר ב${noun}`)}
          </li>
        ))}
      </ul>
      <div className="mt-1.5 border-t border-border-soft pt-1.5">
        <button type="button" className={button} aria-expanded={free} onClick={() => setFree((f) => !f)}>
          <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-sm border border-dashed border-muted text-ink-soft">
            <PenLine className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-sm font-bold text-ink">צורה חופשית</span>
            <span className="text-[13px] text-muted">ציור בתוכנית או בחזית, כמו היום</span>
          </span>
          <ChevronDown className={"ms-auto h-4 w-4 shrink-0 text-muted transition-transform " + (free ? "rotate-180" : "")} strokeWidth={2} aria-hidden />
        </button>
        {free && <div className="pt-2">{tiles}</div>}
      </div>
    </div>
  );
}

/** The "+ חלק" tiles — the body of the tree's popover (./editor-shell.tsx). The plan places plan
 *  shapes; the חזית view places FRONT shapes (backdrops S2) — the same tiles, a free drawing, a wave
 *  and a petal. The צד view places nothing: the tiles say where to go. In the 3D view every tile is
 *  offered, and arming one takes the designer to the plan (to חזית for a front tool) — the host's. */
export function AddPartTiles({ armed, drawing, onArm, onDraw, view }: { armed: Armed | null; drawing: boolean; onArm: (s: Armed | null) => void; onDraw: () => void; view: EditorView }) {
  const disabled = view === "side";
  const front = view === "front";
  // The 3D view offers the front tools beside the plan's: either takes the designer to its view.
  const frontTools = front || view === "3d";
  const why = disabled ? "צורות חדשות — בתוכנית או בחזית" : undefined;
  return (
    <div className={"flex flex-col gap-2.5" + (disabled ? " opacity-50" : "")} title={why}>
      <button
        type="button"
        onClick={onDraw}
        disabled={disabled}
        aria-pressed={drawing}
        title={why ?? (front ? "ציור חופשי בחזית — נקודה אחר נקודה" : "ציור חופשי — נקודה אחר נקודה")}
        className={
          "flex h-9 w-full items-center justify-center gap-2 rounded-sm border px-2.5 text-[13px] font-semibold transition-colors " +
          (drawing ? "border-accent bg-accent-tint text-accent" : "border-border bg-surface text-ink hover:border-accent-line hover:bg-inset")
        }
      >
        <PenLine className="h-4 w-4 shrink-0 text-accent" strokeWidth={1.75} />
        ציור חופשי
      </button>
      <ToolGrid label="צורות" columns={4}>
        {RAIL_SHAPES.map((s) => (
          <ToolTile
            key={s}
            glyph={<ShapeIcon shape={s} />}
            label={SHAPE_SHORT[s] ?? SHAPE_LABEL[s]}
            title={why ?? (front ? `${SHAPE_LABEL[s]} — בחזית` : SHAPE_LABEL[s])}
            armed={armed === s}
            disabled={disabled}
            onClick={() => onArm(armed === s ? null : s)}
            dragId={s}
          />
        ))}
      </ToolGrid>
      {!disabled && (
        <ToolGrid label={front ? "חזית" : "מיוחדות"} columns={4}>
          {frontTools &&
            FRONT_PRESETS.map((t) => (
              <ToolTile key={t.id} glyph={<FrontPresetIcon id={t.id} />} label={t.label} title={t.title} armed={armed === t.id} onClick={() => onArm(armed === t.id ? null : t.id)} dragId={t.id} />
            ))}
          <ToolTile glyph={<SpiralIcon />} label="ספירלה" title={front ? "ספירלה — רצועה מתפתלת, בחזית" : "ספירלה — רצועה מתפתלת מהמרכז החוצה"} armed={armed === SPIRAL} onClick={() => onArm(armed === SPIRAL ? null : SPIRAL)} dragId={SPIRAL} />
        </ToolGrid>
      )}
    </div>
  );
}

/** A new shape's starting size — something a designer can see at the size a catalog item is, and
 *  then drag to what it really is. */
export function newPart(shape: RailShape, at: { x: number; y: number }): ShapePart {
  return {
    id: crypto.randomUUID(),
    shape,
    ...(usesDiameter(shape)
      ? { diameterMm: shape === "arc" ? 2000 : shape === "quarter-circle" ? 1600 : 1200 }
      : shape === "oval-ring"
        ? { widthMm: 2400, depthMm: 1200 }
        : shape === "horseshoe"
          ? { widthMm: 1800, depthMm: 1200 }
          : shape === "rounded-u"
            ? { widthMm: 2400, depthMm: 1200 }
            : shape === "line"
              ? { widthMm: 2000, depthMm: LINE_MM }
              : shape === "square"
                ? // One number, its side (SH-11): placed 120×60 it was drawn 120×120 with its grips and
                  // its rotate knob in the middle of it.
                  { widthMm: 1200, depthMm: 1200 }
                : { widthMm: 1200, depthMm: 600 }),
    x: Math.round(at.x),
    y: Math.round(at.y),
    rotation: 0,
  };
}

"use client";

// THE SET EDITOR — a "סט כלי שולחן" row's drawer (EVE-147, boards 1–2): the layout as picture tiles
// (the four presets, "מאפס"), ONE place drawn at the table's edge where a piece is dragged, nudged by
// the arrows and taken away by Delete, the same place round a table of ten, the pieces numbered with
// their picture, whose they are and their price, and the spare share. Every edit is the sketch's own
// (lib/studio/setting-edit.ts) on the drawer's draft; the save cleans it (withCleanSetting).
import { memo, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Plus, Trash2, UtensilsCrossed } from "lucide-react";
import type { Product } from "@/lib/catalog/types";
import type { PlaceSetting } from "@/lib/design-document/types";
import { DEFAULT_SPARE_RATE, PRESET_LABEL, SETTING_PRESETS, settingPrice, type SettingPreset } from "@/lib/design-document/place-setting";
import { addPiece, laidPreset, movePiece, patchPiece, removePiece, seatDelta, setOursLine, setPieceNote } from "@/lib/studio/setting-edit";
import { defaultVariantId, resolve } from "@/lib/studio/catalog-resolver";
import { loadProducts } from "@/lib/catalog/storage";
import { CATEGORY_BY_ID, isSettingPiece } from "@/lib/catalog/categories";
import { startPointerGesture } from "@/lib/studio/gesture";
import { ONE_PLACE, SetDrawing } from "@/components/set-drawing";
import { UnderlineTabs, tabPanelProps } from "@/components/underline-tabs";
import { NumberField } from "@/components/number-field";
import { Popover } from "@/components/popover";
import { Tooltip } from "@/components/tooltip";
import { fieldLabelClassName } from "@/components/control";

const newId = () => crypto.randomUUID();
/** A preview's ids: stable, never stored (a picked tile is laid again with fresh ones). */
const previewIds = () => {
  let i = 0;
  return () => `preview-${i++}`;
};

/** An arrow's step, mm: 5, Shift 20, Alt 1 — the sketch's nudge, finer for a place's few centimetres. */
const stepOf = (e: KeyboardEvent) => (e.altKey ? 1 : e.shiftKey ? 20 : 5);

type View = "place" | "table";

export function SetEditor({
  setting,
  onChange,
  onOpenPiece,
  openBlocked,
  internal = true,
}: {
  setting: PlaceSetting | undefined;
  onChange: (next: PlaceSetting | undefined) => void;
  /** Opens a piece's own drawer ("עיצוב החלק"). Absent = not offered. */
  onOpenPiece?: (productId: string) => void;
  /** The set has unsaved changes: a piece's drawer would lose them, so it waits for the save. */
  openBlocked?: boolean;
  /** False in front of a client (the meeting): no price of a piece, no sum — whose it is only. */
  internal?: boolean;
}) {
  const [view, setView] = useState<View>("place");
  const [picked, setPicked] = useState<string | undefined>();
  const svg = useRef<SVGSVGElement>(null);
  const products = loadProducts();
  // The layout tiles, laid once per catalog (#86 review): a drag re-renders the editor every frame.
  const layouts = useMemo(() => SETTING_PRESETS.map((k) => ({ k, laid: laidPreset(k, products, previewIds(), defaultVariantId) })), [products]);
  const [layNote, setLayNote] = useState<string | null>(null);
  const pieces = setting?.pieces ?? [];
  const has = pieces.length > 0;
  const live = pieces.some((p) => p.id === picked) ? picked : undefined;

  const write = (next: PlaceSetting | null | undefined) => onChange(next ?? undefined);
  const lay = (kind: SettingPreset | "empty") => {
    setPicked(undefined);
    setLayNote(null);
    if (kind === "empty") return write(undefined);
    const laid = laidPreset(kind, products, newId, defaultVariantId);
    // A layout the catalog has none of the pieces for lays nothing — and never wipes the set (#86).
    if (!laid.pieces.length) return setLayNote("בקטלוג אין עדיין צלחות, כוסות או סכו״ם לפריסה הזו - הסט נשאר כמו שהיה.");
    write({ ...laid, ...(setting?.spareRate != null ? { spareRate: setting.spareRate } : {}) });
  };

  // A drag in the svg's own units — mm of the one place — from the setting as it stood at the press.
  const onPiecePointerDown = (e: ReactPointerEvent<SVGElement>, pieceId: string) => {
    if (e.button !== 0 || !setting) return;
    e.stopPropagation();
    setPicked(pieceId);
    const m = svg.current?.getScreenCTM();
    if (!m) return;
    const inv = m.inverse();
    const at = (x: number, y: number) => new DOMPoint(x, y).matrixTransform(inv);
    const start = at(e.clientX, e.clientY);
    const from = setting;
    startPointerGesture(e, {
      onMove: (ev) => {
        const p = at(ev.clientX, ev.clientY);
        const d = seatDelta(ONE_PLACE, { x: p.x - start.x, y: p.y - start.y });
        write(movePiece(from, pieceId, d.x, d.y));
      },
    });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // Only where the picked piece is shown picked: "על שולחן" draws no selection (#86 review).
    if (!setting || !live || view !== "place") return;
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      setPicked(undefined);
      return write(removePiece(setting, live));
    }
    // The place is drawn unturned: → is +x on the page, ↑ is into the table (seat +y) — RTL does not
    // flip a drawing's own directions.
    const s = stepOf(e);
    const d = e.key === "ArrowRight" ? { x: s, y: 0 } : e.key === "ArrowLeft" ? { x: -s, y: 0 } : e.key === "ArrowUp" ? { x: 0, y: s } : e.key === "ArrowDown" ? { x: 0, y: -s } : null;
    if (!d) return;
    e.preventDefault();
    write(movePiece(setting, live, d.x, d.y));
  };

  const add = (p: Product) => {
    // In front of the plate, a little to the diner's right: where a new piece is easy to find and drag.
    const point = { x: 120, y: -140 };
    write(addPiece(setting, ONE_PLACE, point, defaultVariantId(p), p.category, newId));
  };

  const ours = settingPrice(setting ?? { pieces: [] }, (v) => resolve(v)?.price);
  const addable = products.filter((p) => !p.archived && isSettingPiece(p.category));

  return (
    <div className="space-y-4">
      <div>
        <span className={fieldLabelClassName}>פריסה</span>
        <div role="group" aria-label="פריסה" className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {[...layouts, { k: "empty" as const, laid: undefined }].map(({ k, laid }) => (
            <button
              key={k}
              type="button"
              onClick={() => lay(k)}
              className="flex flex-col items-center gap-1 rounded-md border border-border bg-surface p-1.5 text-xs text-ink transition-colors hover:bg-inset"
            >
              {k === "empty" ? (
                <span className="flex h-12 w-full items-center justify-center text-muted">
                  <Plus className="h-4 w-4" strokeWidth={2} aria-hidden />
                </span>
              ) : (
                <LayoutDrawing setting={laid!} />
              )}
              <span>{k === "empty" ? "מאפס" : PRESET_LABEL[k]}</span>
            </button>
          ))}
        </div>
        {layNote && (
          <p role="status" className="mt-1.5 text-xs text-muted">
            {layNote}
          </p>
        )}
      </div>

      <div>
        <UnderlineTabs
          label="תצוגת הסט"
          idBase="set-view"
          value={view}
          onChange={setView}
          options={[
            { id: "place", label: "מקום אחד" },
            { id: "table", label: "על שולחן" },
          ]}
          className="mb-2"
        />
        <div {...tabPanelProps("set-view", view)} tabIndex={0} onKeyDown={onKeyDown} className="rounded-md border border-inset-border bg-inset p-2 outline-none focus-visible:ring-2 focus-visible:ring-accent">
          {view === "place" ? (
            <SetDrawing setting={setting} svgRef={svg} selectedId={live} onPiecePointerDown={onPiecePointerDown} className="mx-auto block h-56 w-full touch-none" label="מקום אחד של הסט" />
          ) : (
            <SetDrawing setting={setting} mode="table" className="mx-auto block h-56 w-full" label="הסט על שולחן עגול של עשרה" />
          )}
          <p className="mt-1 text-xs text-muted">
            {!has ? "בוחרים פריסה, או מוסיפים חלקים אחד אחד." : view === "place" ? "גוררים חלק כדי להזיז אותו · חצים להזזה עדינה · Delete להסרה" : "כך הסט נראה בכל מקום סביב שולחן עגול."}
          </p>
        </div>
      </div>

      {has && (
        <ol className="flex flex-col gap-1.5">
          {pieces.map((p, i) => {
            const r = resolve(p.variantId);
            const name = r?.label ?? "חלק שנמחק מהקטלוג";
            const on = p.id === live;
            return (
              <li key={p.id} className={`flex items-center gap-2 rounded-md border p-1.5 ${on ? "border-accent bg-accent-tint" : "border-border bg-surface"}`}>
                <button type="button" onClick={() => setPicked(p.id)} className="flex min-w-0 flex-1 items-center gap-2 text-start">
                  <span className="nums w-5 shrink-0 text-center text-xs font-semibold text-muted">{i + 1}</span>
                  <SetDrawing setting={{ pieces: [{ ...p, x: 0, y: 0, rotationDeg: 0, on: undefined }] }} mode="piece" className="h-9 w-9 shrink-0 rounded-sm bg-inset" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{name}</span>
                    <span className="block text-xs text-muted">{setPieceNote(p, r?.price, internal)}</span>
                  </span>
                </button>
                {/* Whose it is, as one press: the line under the name already reads it back. */}
                <button
                  type="button"
                  aria-pressed={!!p.venue}
                  aria-label={`של האולם - ${name}`}
                  onClick={() => setting && write(patchPiece(setting, p.id, { venue: !p.venue }))}
                  className={`shrink-0 whitespace-nowrap rounded-pill border px-2.5 py-1 text-xs font-semibold transition-colors ${p.venue ? "border-accent-line bg-accent-tint text-accent" : "border-border text-muted hover:bg-inset"}`}
                >
                  של האולם
                </button>
                {onOpenPiece && r?.product && (
                  <Tooltip label={openBlocked ? "שומרים קודם את הסט - ואז עורכים את החלק" : "עיצוב החלק"}>
                    <span className="inline-flex">
                      <button
                        type="button"
                        disabled={openBlocked}
                        onClick={() => onOpenPiece(r.product.id)}
                        aria-label={`עיצוב החלק - ${name}`}
                        className="rounded-sm p-1.5 text-muted transition-colors hover:bg-inset hover:text-accent disabled:opacity-40"
                      >
                        <UtensilsCrossed className="h-4 w-4" strokeWidth={1.6} aria-hidden />
                      </button>
                    </span>
                  </Tooltip>
                )}
                <Tooltip label="הסרה מהסט">
                  <button
                    type="button"
                    onClick={() => setting && write(removePiece(setting, p.id))}
                    aria-label={`הסרה מהסט - ${name}`}
                    className="rounded-sm p-1.5 text-muted transition-colors hover:bg-alert-tint hover:text-alert-ink"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.6} aria-hidden />
                  </button>
                </Tooltip>
              </li>
            );
          })}
        </ol>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <Popover label="הוספת חלק" icon={Plus} variant="picker" trigger="pill" triggerText="הוספת חלק">
          {(close: () => void) =>
            addable.length ? (
              <ul className="scroll-slim -mx-1 flex max-h-72 flex-col gap-0.5 overflow-y-auto px-1">
                {addable.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => {
                        add(p);
                        close();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-sm p-1.5 text-start transition-colors hover:bg-bg"
                    >
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{p.name}</span>
                      <span className="shrink-0 text-xs text-muted">{CATEGORY_BY_ID[p.category]?.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">אין עדיין בקטלוג צלחות, כוסות או סכו״ם.</p>
            )
          }
        </Popover>
        {has && (
          <NumberField id="set-spare" label="רזרבה (%)" decimals={0} min={0} max={100} commitOnBlur value={setting?.spareRate ?? DEFAULT_SPARE_RATE} onChange={(v) => setting && write({ ...setting, spareRate: v })} className="w-24" />
        )}
      </div>
      {has && internal && <p className="text-xs text-muted">{setOursLine(ours, internal)}</p>}
    </div>
  );
}

/** A layout tile's drawing, redrawn only when its laid setting changes (#86 review). */
const LayoutDrawing = memo(function LayoutDrawing({ setting }: { setting: PlaceSetting }) {
  return <SetDrawing setting={setting} className="h-12 w-full" />;
});

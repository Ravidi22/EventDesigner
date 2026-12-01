"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Armchair, ArrowUpFromLine, Box, Eye, EyeOff, Frame, Gem, Layers, Paintbrush, Ruler, Shapes, Sparkles, Type } from "lucide-react";
import { FRONT_THICK_MM, type MapAppearance, type MapShape, type Product, ROUND_FIELD, usesDiameter } from "@/lib/catalog/types";
import { CATEGORY_BY_ID } from "@/lib/catalog/categories";
import { resolveFootprint, roundSizeMm } from "@/lib/studio/footprint";
import { useHistory } from "@/lib/studio/use-history";
import { drawnBounds, drawnPieces, lookOf, patchedPart, shapesOf, squareSide } from "@/lib/catalog/shape-list";
import { categoryHasSymbol, curtainStyleOf, drawStyleOf, symbolCount, symbolOf } from "@/lib/catalog/symbols";
import { aisleViewOf } from "@/lib/studio/catalog-resolver";
import { seatsAround } from "@/lib/studio/seating";
import { isShortcut, isTypingTarget } from "@/lib/keyboard";
import { newBorder, takesBorder } from "@/lib/catalog/border";
import { isMaterial, MATERIAL_LABEL, MATERIALS, METAL_FINISHES } from "@/lib/catalog/material";
import { chandelierOf, PROFILED_STYLES } from "@/lib/catalog/chandelier";
import { followsShape } from "@/lib/catalog/flower-spec";
import { BODY_UNREAD } from "@/lib/catalog/body-profiles";
import type { SelectedRef } from "@/lib/studio/use-outline-editor";
import { isGlassy, itemBaseZ, itemScene, itemSceneKey } from "@/lib/scene/item-scene";
import { FoldRow } from "@/components/fold-row";
import { segmentClass, Segmented } from "@/components/segmented";
import { Button } from "@/components/button";
import { SeatSidesPicker } from "@/components/seat-sides-picker";
import { Bar, Note, PanelRow, QuickNumber, QuickSep, QuickTail, QuickUnit } from "@/components/inspector-bar";
import { Swatch } from "@/components/swatch-field";
import { SwitchRow } from "@/components/toggle";
import { BorderFields } from "@/components/border-fields";
import { ColorField, StyleFields } from "@/components/style-fields";
import { Select } from "@/components/select";
import { EndPanel, PanelGroupsHeader, PanelList, PanelListRow } from "@/components/end-panel";
import { IconButton } from "@/components/icon-button";
import { CloseButton } from "@/components/close-button";
import { CurtainStyleTiles } from "@/components/curtain-style-tiles";
import { fieldLabelClassName } from "@/components/control";
import { NumberField } from "@/components/number-field";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { AlignMenu } from "../studio/align-menu";
import { contentOf, type Draft, NUDGE_BIG_MM, NUDGE_MM, shapeOf, useShapeEditor } from "./editor/use-shape-editor";
import { group, type GroupKey, type Groups, GROUPS_OPEN, ShapePanel } from "./editor/shape-panel";
import { DrawingBar, MIN_SIZE_CM, mmToCm, moreItems, PaintSummary, PartGlyph, REPEAT_SHORT, ShapeQuickBar, sizeLabel } from "./editor/shape-bars";
import { AddPartTiles, armedLabel, isFrontPreset, isRailShape, SPIRAL, VIEW_OPTIONS } from "./editor/add-part";
import { bodyTilesOf, CHANDELIER_SILHOUETTES, CHUPPAH_ROOF_TILES, FLOWER_ENVELOPES, PENDANT_GLASS_TILES, PictureFields, pictureLabel } from "./editor/picture-fields";
import { IconPicker } from "./icon-picker";
import { PiecesFields, piecesFor, PiecesSummary } from "./pieces-fields";
import { ChairFields, chairSummary } from "./chair-fields";
import { LampFields, lampSummary } from "./lamp-fields";
import { GlassFields, glassSummary, takesGlass } from "./glass-fields";
import { AppearancePreview } from "./appearance-preview";
import { PlanView, PRODUCT_FRAME } from "./editor/plan-view";
import { ElevationCanvas } from "./elevation-canvas";
import { ScenePane } from "./scene-pane";
import { ElevationQuickBar } from "./elevation-bar";

const CONTENT_OPTIONS = [
  ["none", "ריק"],
  ["icon", "אייקון"],
  ["name", "שם"],
] as const;

/** The size a shape starts at when nothing has been typed for it yet — so a row opened for the first
 *  time draws at once, at a plausible size. Every number is the designer's to change. */
function defaultDims(shape: MapShape): Partial<Product["dimensions"]> {
  switch (shape) {
    case "circle":
    case "half-circle":
    case "quarter-circle":
      return { diameterMm: 1600 };
    case "arc":
      return { diameterMm: 3000 };
    case "u-shape":
      return { widthMm: 2400, depthMm: 1200 };
    case "oval-ring":
      return { widthMm: 4800, depthMm: 2400 };
    case "horseshoe":
      return { widthMm: 3000, depthMm: 2400 };
    case "rounded-u":
      return { widthMm: 3600, depthMm: 1800 };
    default:
      return { widthMm: 1600, depthMm: 900 };
  }
}

/** Fill whatever the shape needs and the row does not have yet. Never overwrites a typed number. */
function withSizeFor(p: Product): Product {
  const shape = shapeOf(p);
  if (shape === "custom" || CATEGORY_BY_ID[p.category]?.sizing === "stretch") return p;
  const d = p.dimensions;
  // Something that stands ON a table (a vase, a candlestick) starts at a table piece's size, 30 cm —
  // not at the 1.6 m a table or a stage starts at (QA VS-10).
  const def = p.layer === "table" ? { diameterMm: 300, widthMm: 300, depthMm: 300 } : defaultDims(shape);
  if (usesDiameter(shape)) return roundSizeMm(shape, d) ? p : { ...p, dimensions: { ...d, diameterMm: def.diameterMm } };
  if (d.widthMm && d.depthMm) return p;
  return { ...p, dimensions: { ...d, widthMm: d.widthMm || def.widthMm, depthMm: d.depthMm || def.depthMm } };
}

/** Everything about how a product is DRAWN, in one place.
 *
 *  The rule: IF IT CHANGES WHAT THE PLAN DRAWS, IT IS IN HERE. Shape, measurements, outline, content,
 *  style. The drawer keeps what the plan never sees — the name, the price, the supplier, the height.
 *
 *  Laid out as the studio is (2026-11-01, the user: "make it like the studio layout, canvas + drawer,
 *  put the shapes in the side drawer + option to free draw"): the shapes drawer, the canvas, and the
 *  bar at the canvas's foot that follows the selection — a shape's, several shapes', or, with nothing
 *  selected, the item's own (its picture, content, seat sides, look). Every shape is equal; one
 *  history takes back every edit (Ctrl+Z / Ctrl+Y); the sketch's keyboard (Ctrl+C/X/V/D/A, Delete,
 *  arrows, Ctrl+[ ]), band selection, יישור and the right-click menu all work here. */
export function AppearanceModal({
  product,
  onSave,
  onClose,
}: {
  /** The drawer's draft, read once — this component is mounted by the act of opening it. */
  product: Product;
  /** `variants` only when a shade's colour was edited here. */
  onSave: (patch: { dimensions: Product["dimensions"]; appearance: MapAppearance; variants?: Product["variants"]; categoryFields?: Product["categoryFields"] }) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const category = CATEGORY_BY_ID[product.category];
  // A stretch category (a drape, a rug) is cut or laid to whatever it has to cover, so it has no
  // shape here — its size is drawn per placement in the studio.
  const stretch = category?.sizing === "stretch";
  // Only tables carry chairs on the plan (the seat count is their count-multiplier).
  const seated = product.category === "tables";
  // A shape being drawn (a new one) or redrawn by hand. While it is, the canvas's outline editor is
  // ITS, with its own Ctrl+Z, and the item's history steps aside.
  // …drawn on the חזית canvas as a FRONT shape (`plane`), standing at plan depth `planY`.
  const [drawingPart, setDrawingPart] = useState<{ id: string; isNew: boolean; open?: boolean; plane?: "front"; planY?: number } | null>(null);
  // Mounted by the act of opening and unmounted on close, so the draft and its history are born and
  // die with one editing session.
  const hist = useHistory<Draft>(
    () => {
      const look = withSizeFor(product);
      return { look, shapes: stretch ? [] : shapesOf(look) };
    },
    { keyboard: !drawingPart },
  );
  const { look: draft, shapes } = hist.present;
  const [pickingIcon, setPickingIcon] = useState(false);
  // Which side-panel groups are open — kept across selections, for the whole editing session.
  const [groupsOpen, setGroupsOpen] = useState<Record<GroupKey, boolean>>(GROUPS_OPEN);
  // Opened on a row with no size yet, the editor drew it at a starting size (withSizeFor) — said over
  // the canvas until the first edit, so a stand-in size is never mistaken for a measured one.
  const [seeded] = useState(() => !stretch && withSizeFor(product) !== product);
  // The 3D pane (./shape-scene.tsx): mounted on its first opening and kept — closing hides it, so
  // its shaders compile once for this editing session.
  const [scene3d, setScene3d] = useState(false);
  const [sceneMounted, setSceneMounted] = useState(false);
  // The quick bar's height, so the 3D pane stands above it and never covers its end and its ✕ — a
  // wide bar wraps to two rows (SH-15). Measured on resize only, never per pointer move.
  const barRef = useRef<HTMLDivElement>(null);
  const [barH, setBarH] = useState(44);
  useEffect(() => {
    const el = barRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setBarH(Math.round(el.getBoundingClientRect().height)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const toggleScene = () => {
    setSceneMounted(true);
    setScene3d((v) => !v);
  };
  const [roomShown, setRoomShown] = useState(true);
  // A transient line over the canvas — why a close was refused, and the like. The studio's own.
  const [hint, setHint] = useState<string | null>(null);
  const hintTimer = useRef<number | null>(null);
  const showHint = (msg: string, ms = 2800) => {
    setHint(msg);
    if (hintTimer.current !== null) window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => setHint(null), ms);
  };
  useEffect(
    () => () => {
      if (hintTimer.current !== null) window.clearTimeout(hintTimer.current);
    },
    [],
  );

  const ed = useShapeEditor(hist, { stretch, seated, showHint, drawingPart, setDrawingPart });
  const {
    partEd,
    setSel,
    armedShape,
    setArmedShape,
    view,
    sideView,
    sideMounted,
    side,
    showView,
    selected,
    selShapes,
    one,
    withShapes,
    editShapes,
    patchShape,
    reshape,
    place,
    removeShapes,
    duplicate,
    copy,
    paste,
    restack,
    flip,
    nudge,
    sideEdit,
    shapeName,
    alignPanel,
    startDrawing,
    shapesWithDrawing,
    finishDrawing,
    cancelDrawing,
    closeDrawn,
    setBase,
    setItemHeight,
  } = ed;

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  // The "close without saving?" question (QA VS-7). While it is up, the editor's own keys stand down
  // so its Escape answers it.
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const discardUp = useRef(false);
  // eslint-disable-next-line react-hooks/refs -- the "latest value" ref the key handler reads; deliberate
  discardUp.current = confirmDiscard;

  // ── Shades (QA VS-1, DECIDE 4) ────────────────────────────────────────────────────────────────
  // A row with shades is drawn in the SHADE's colour everywhere — the plan, the card, the sketch, the
  // room. So is this editor: its previews draw the shade being looked at, and the look's colour row
  // edits THAT shade's swatch (saved back to the drawer with the look). The item's own fill is what a
  // shade with no colour falls back to, and what a row without shades is drawn in.
  const liveShades = draft.variants.filter((v) => !v.archived);
  const [shadeId, setShadeId] = useState<string | null>(() => (liveShades.find((v) => v.swatch) ?? liveShades[0])?.id ?? null);
  const shownShade = liveShades.find((v) => v.id === shadeId) ?? liveShades.find((v) => v.swatch) ?? liveShades[0];
  const shadeTone = shownShade?.swatch ?? draft.appearance?.style?.fill;
  const shadePatched = (id: string, swatch: string | undefined) => (d: Draft): Draft => ({
    ...d,
    look: { ...d.look, variants: d.look.variants.map((v) => (v.id === id ? { ...v, swatch } : v)) },
  });

  const content = contentOf(draft);
  const seatCount = Number(draft.categoryFields?.seats) || 0;
  // The colour the item's surfaces are tinted by: the shade being looked at, else its own fill — the
  // order every other surface draws it in (QA VS-1).
  const itemColor = shadeTone;
  const blocked = draft.appearance?.blockedSides ?? [];



  // What the plan will draw — the row as it would be saved right now.
  const preview: Product = shapes.length ? { ...draft, ...lookOf(draft, shapes) } : draft;
  const footprint = !stretch && shapes.length ? resolveFootprint(preview) : null;
  const previewSymbol = footprint ? symbolOf(preview, footprint) : null;
  // An AISLE's plan is its lining (lib/catalog/aisle.ts) — the piece its row names down both sides,
  // the runner between — laid in the box being drawn, as the sketch will lay it. Before 2026-11-13
  // the plan view showed an empty rectangle while חזית and צד showed the room's pieces.
  const aisleW = preview.dimensions.widthMm;
  const aisleD = preview.dimensions.depthMm;
  const aislePiece = draft.categoryFields?.piece;
  const aisleSpec = draft.appearance?.aisle;
  const aisle = useMemo(
    () => (draft.category === "aisles" ? aisleViewOf({ ...draft, dimensions: { ...draft.dimensions, widthMm: aisleW, depthMm: aisleD } }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [draft.category, aislePiece, aisleSpec, aisleW, aisleD],
  );
  // The item's footprint is centred on the box of everything drawn; on the canvas that box is here.
  const drawn = shapes.length ? drawnBounds(shapes) : null;
  const itemAt = drawn ? { x: drawn.cx, y: drawn.cy } : { x: 0, y: 0 };
  // The copies every repeated shape lays against the first shape (lib/studio/footprint.ts
  // repeatCopies) — drawn faint on the canvas, and what the plan and the room draw of it.
  const copies = shapes.some((s, i) => i > 0 && s.repeat) ? drawnPieces(shapes.filter((s, i) => i === 0 || s.repeat)).slice(1) : [];
  const chairs = seated && footprint && seatCount > 0 ? seatsAround(footprint, seatCount, undefined, blocked) : null;
  // A surface of its own per shape — not where the item is drawn as its picture, nor on a drape.
  const textured = !previewSymbol && category?.anchor !== "wall";

  // ── Edits ─────────────────────────────────────────────────────────────────────────────────────
  const lookPatched = (p: Partial<MapAppearance>) => (d: Draft): Draft => ({ ...d, look: { ...d.look, appearance: { shape: shapeOf(d.look), content: contentOf(d.look), ...d.look.appearance, ...p } } });
  const setAppearance = (p: Partial<MapAppearance>) => hist.set(lookPatched(p));
  // A colour picker being dragged: every move folded into ONE undo step, closed by hist.commit when
  // the colour settles (QA VS-8 — fifty steps per drag pushed every earlier edit out of the history).
  const setAppearanceLive = (p: Partial<MapAppearance>) => hist.amend(lookPatched(p));

  const toggleSide = (i: number) => setAppearance({ blockedSides: blocked.includes(i) ? blocked.filter((x) => x !== i) : [...blocked, i].sort((a, b) => a - b) });


  // ── Keyboard: the sketch's ────────────────────────────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (discardUp.current) return;
      const typing = isTypingTarget();
      if (e.key === "Escape") {
        // ESCAPE NEVER CLOSES THIS MODAL — it steps back one level. The editor closes through its ✕,
        // ביטול or the save alone; a drawing session lost to a reflex Esc is the bug this replaces.
        // A field keeps its own Escape. The canvas has already taken the presses that are its (a tape
        // put down, a half-drawn outline thrown away) and marked them handled — its listener is on the
        // window ahead of this one. preventDefault is what keeps the <dialog>'s close watcher from
        // firing at all: a cancelled `cancel` is honoured only once without user activation, and Esc
        // grants none — so the keydown is where it has to be stopped.
        if (!typing && !e.defaultPrevented) {
          if (drawingPart) {
            if (partEd.selected.length) partEd.setSelected([]);
            else cancelDrawing();
          } else if (armedShape) setArmedShape(null);
          else setSel([]);
        }
        e.preventDefault();
        return;
      }
      if (typing || drawingPart) return; // the outline editor owns the keys while a shape is drawn
      const mod = e.ctrlKey || e.metaKey;
      if (mod && isShortcut(e, "c") && selected.length) {
        e.preventDefault();
        copy(selected);
      } else if (mod && isShortcut(e, "x") && selected.length) {
        e.preventDefault();
        copy(selected);
        removeShapes(selected);
      } else if (mod && isShortcut(e, "v")) {
        e.preventDefault();
        paste();
      } else if (mod && isShortcut(e, "d") && selected.length) {
        e.preventDefault(); // the browser's own Ctrl+D is "bookmark this page"
        duplicate(selected);
      } else if (mod && isShortcut(e, "a")) {
        e.preventDefault();
        setSel(shapes.map((s) => s.id));
      } else if (mod && (e.code === "BracketRight" || e.code === "BracketLeft") && selected.length) {
        e.preventDefault();
        const up = e.code === "BracketRight";
        restack(selected, e.shiftKey ? (up ? "front" : "back") : up ? "forward" : "backward");
      } else if (!mod && (e.key === "Delete" || e.key === "Backspace") && selected.length) {
        e.preventDefault();
        removeShapes(selected);
      } else if (!mod && e.key.startsWith("Arrow") && !e.defaultPrevented && selected.length) {
        // In SCREEN direction: a plan is a picture, and → is to the right of it whatever the page
        // direction.
        const step = e.shiftKey ? NUDGE_BIG_MM : NUDGE_MM;
        const dx = e.key === "ArrowRight" ? step : e.key === "ArrowLeft" ? -step : 0;
        const dy = e.key === "ArrowDown" ? step : e.key === "ArrowUp" ? -step : 0;
        if (dx || dy) {
          e.preventDefault();
          nudge(dx, dy);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const stopThenClose = (e: { stopPropagation: () => void; target: EventTarget; currentTarget: EventTarget }) => {
    e.stopPropagation();
    // The discard question is a <dialog> of its own inside this one, and React carries its close up
    // the fiber tree to here: only this dialog's own close closes the editor.
    if (e.target !== e.currentTarget) return;
    onClose();
  };
  // A `cancel` reaches the <dialog> only when an Escape got past every keydown handler without
  // preventDefault (the window handler above always calls it — this is the belt under it), or from a
  // route that is no key at all. Either way the editor stays open, edits and all.
  const refuseCancel = (e: { preventDefault: () => void; stopPropagation: () => void }) => {
    e.preventDefault();
    e.stopPropagation();
  };

  // The 3D pane sees a shape being redrawn point by point as it is now (SH-4) — it showed the points
  // only after סיום. The pane lets the subject settle before it builds, so a point dragged builds once.
  const sceneShapes = drawingPart && !stretch ? shapesWithDrawing() : shapes;
  const scenePreview: Product = sceneShapes === shapes ? preview : sceneShapes.length ? { ...draft, ...lookOf(draft, sceneShapes) } : draft;
  const missing = !stretch && shapes.length === 0;
  const save = () => {
    const list = drawingPart ? shapesWithDrawing() : shapes;
    const look = stretch || !list.length ? { dimensions: draft.dimensions, appearance: { shape: shapeOf(draft), content, ...draft.appearance } } : lookOf(draft, list);
    // A shade's colour edited here goes back with the look (QA VS-1) — only when one changed.
    const recoloured = draft.variants.some((v) => v.swatch !== product.variants.find((o) => o.id === v.id)?.swatch);
    // …and so does a candlestick's arm count, edited beside its picture (§5.3).
    const armsChanged = draft.categoryFields?.arms !== product.categoryFields?.arms;
    onSave({ ...look, ...(recoloured ? { variants: draft.variants } : {}), ...(armsChanged ? { categoryFields: draft.categoryFields } : {}) });
    onClose();
  };
  // ✕ and ביטול ask before they throw edits away (QA VS-7); with nothing done they just close.
  const requestClose = () => (hist.canUndo ? setConfirmDiscard(true) : onClose());

  // THE FIRST SHAPE'S NUMBERS — the item's box and height, the very ones the drawer's form types under
  // its preview (2026-11-09: "the form and the editor edit the same numbers"). The header names them,
  // the item's quick bar edits them, the footer says they go back to the form.
  const base = shapes[0] ?? null;
  const baseRound = !!base && usesDiameter(base.shape);
  const baseField = (base && ROUND_FIELD[base.shape]) ?? { label: "קוטר", factor: 1 };
  const heightCm = mmToCm(draft.dimensions.heightMm ?? 0);
  const boxText = base
    ? baseRound
      ? `${baseField.label === "רדיוס" ? "R" : "⌀"}${mmToCm((roundSizeMm(base.shape, base) ?? 0) / baseField.factor)}`
      : `${mmToCm(base.widthMm ?? 0)}×${mmToCm(base.plane === "front" ? (base.thicknessMm ?? FRONT_THICK_MM) : (base.depthMm ?? 0))}`
    : null;
  // The figures go in an LRI…PDI isolate: in a Hebrew line "240×120×75" is a run of numbers joined by
  // neutrals, and the bidi algorithm prints it backwards (75×120×240).
  const iso = (t: string) => `⁦${t}⁩`;
  const sizeText = boxText ? (baseRound ? `${iso(boxText)} ס״מ${heightCm ? ` · גובה ${heightCm}` : ""}` : `${iso(`${boxText}${heightCm ? `×${heightCm}` : ""}`)} ס״מ`) : stretch && heightCm ? `גובה ${heightCm} ס״מ` : null;
  const headLine = [draft.name.trim() || "מוצר ללא שם", category?.label, sizeText].filter(Boolean).join(" · ");
  const CategoryIcon = category?.icon ?? Shapes;
  // What to do next, over the canvas — a refusal first, then the armed shape, then the empty canvas,
  // then the size a new row was opened at (withSizeFor), until the first edit says it was seen.
  const canvasHint =
    hint ??
    (drawingPart
      ? null
      : armedShape
        ? `לחצו על הקנבס כדי להניח ${armedLabel(armedShape)}${side === "front" ? " בחזית" : ""} · Esc לביטול`
        : missing
          ? "גררו צורה מהמגירה אל הקנבס, או ״ציור חופשי״"
          : side && !selected.length
            ? preview.layer === "ceiling"
              ? "גררו צורה למעלה או למטה כדי לשנות את גובהה בפריט"
              : "גררו צורה למעלה או למטה כדי לשנות את גובהה מהרצפה"
            : seeded && !hist.canUndo && !selected.length
            ? `גודל התחלתי ל${category?.label ?? "פריט"} — הקלידו את המידות האמיתיות בסרגל למטה`
            : null);

  // ── The side panel: the item's shapes, then the selection's (or the item's) groups ─────────────
  const groups: Groups = { open: groupsOpen, toggle: (k) => setGroupsOpen((g) => ({ ...g, [k]: !g[k] })) };
  const g = (k: GroupKey) => group(groups, k);
  const itemGroups = (
    <>
      {categoryHasSymbol(draft.category) && (
        <FoldRow {...g("picture")} icon={Sparkles} title="ציור" summary={draft.appearance?.symbol === false ? "ללא" : (pictureLabel(preview, previewSymbol) ?? "לפי הקטגוריה")}>
          <PictureFields
            product={draft}
            preview={preview}
            symbol={previewSymbol}
            onChange={setAppearance}
            arms={Number(draft.categoryFields?.arms) || symbolCount(draft, "candlestick")}
            onArms={(arms) => hist.set((d) => ({ ...d, look: { ...d.look, categoryFields: { ...d.look.categoryFields, arms } } }))}
            onEditInView={() => {
              if (shapes[0]) setSel([shapes[0].id]);
              showView("front");
            }}
            onProfile={
              shapes[0] && (shapes[0].shape === "circle" || shapes[0].shape === "ellipse") && !shapes[0].hollow
                ? (revolve) => editShapes((list) => list.map((s, i) => (i === 0 ? { ...s, revolve } : s)))
                : undefined
            }
          />
        </FoldRow>
      )}
      {!previewSymbol && !stretch && (
        <FoldRow {...g("content")} icon={Type} title="תוכן" summary={CONTENT_OPTIONS.find(([v]) => v === content)?.[1] ?? ""}>
          <div className="space-y-3">
            <Segmented
              label="מה כתוב בתוך הצורה"
              value={content}
              options={CONTENT_OPTIONS}
              onChange={(c) => {
                setAppearance({ content: c });
                setPickingIcon(c === "icon");
              }}
            />
            {content === "icon" &&
              (pickingIcon || !draft.appearance?.icon ? (
                <IconPicker
                  value={draft.appearance?.icon}
                  onPick={(icon) => {
                    setAppearance({ content: "icon", icon });
                    setPickingIcon(false);
                  }}
                />
              ) : (
                <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => setPickingIcon(true)}>
                  החלפת אייקון
                </Button>
              ))}
          </div>
        </FoldRow>
      )}
      {/* Which sides are laid with chairs — a drawing of the table to click on. The chairs are on the
          canvas too, where the effect of a click shows at full size. */}
      {seated && footprint && (
        <FoldRow {...g("seats")} icon={Armchair} title="צדדים לישיבה" summary={blocked.length ? `${blocked.length} חסומים` : "הכול"}>
          <SeatSidesPicker footprint={footprint} seats={seatCount} blocked={blocked} onToggle={toggleSide} className="h-44 w-full rounded-md bg-canvas" />
          <Note>
            {blocked.length
              ? "הצדדים המקווקווים חסומים — הכסאות עוברים לצדדים הפתוחים. לחיצה על צד פותחת אותו שוב."
              : "לחצו על צד כדי שלא יוצבו בו כסאות — שולחן ראש, שולחן צמוד לקיר."}
            {seatCount === 0 && " (כמות הכסאות התקנית נקבעת בטופס, תחת ״על התוכנית״.)"}
          </Note>
        </FoldRow>
      )}
      {/* A rug's or a cloth's contour (lib/catalog/border.ts) — the row's; a plan may give a placement
          its own or none. */}
      {takesBorder(draft) && (
        <FoldRow
          {...g("border")}
          icon={Frame}
          title="קונטור"
          summary={
            <>
              {draft.appearance?.border && <Swatch color={draft.appearance.border.colour} size={12} />}
              <span>{draft.appearance?.border ? `${Math.round(draft.appearance.border.widthMm) / 10} ס״מ` : "ללא"}</span>
            </>
          }
        >
          <div className="space-y-2">
            <SwitchRow
              checked={!!draft.appearance?.border}
              onChange={(on) => setAppearance({ border: on ? newBorder(draft.category) : undefined })}
              label="קונטור"
              hint={draft.category === "rugs" ? "פס צבעוני לאורך שולי השטיח, בתוך הקצה." : "פס צבעוני לאורך שולי המפה."}
            />
            {draft.appearance?.border && <BorderFields border={draft.appearance.border} category={draft.category} onChange={(border) => setAppearance({ border })} idPrefix="a-border" />}
          </div>
        </FoldRow>
      )}
      <FoldRow
        {...g("look")}
        icon={Paintbrush}
        title="מראה"
        summary={<PaintSummary style={shownShade ? { ...draft.appearance?.style, fill: shadeTone } : draft.appearance?.style} empty="ברירת מחדל" />}
      >
        {shownShade && (
          // A row with shades is drawn in the shade's colour, so that is the colour edited here — the
          // shade being looked at, picked from its chips (QA VS-1).
          <div className="space-y-2">
            {liveShades.length > 1 && (
              <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="הגוון בתצוגה">
                {liveShades.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    role="radio"
                    aria-checked={v.id === shownShade.id}
                    onClick={() => setShadeId(v.id)}
                    className={`${segmentClass(v.id === shownShade.id, true)} border border-border`}
                  >
                    {v.swatch ? <Swatch color={v.swatch} size={12} /> : <span aria-hidden className="inline-block h-3 w-3 rounded-full border border-dashed border-faint" />}
                    {v.name || "ללא שם"}
                  </button>
                ))}
              </div>
            )}
            <ColorField
              label={`צבע הגוון · ${shownShade.name || "ללא שם"}`}
              value={shownShade.swatch}
              opacity={undefined}
              emptyLabel="ללא — לפי המילוי"
              onChange={(v) => hist.set(shadePatched(shownShade.id, v))}
              onLive={(v) => hist.amend(shadePatched(shownShade.id, v))}
              onCommit={hist.commit}
              onClear={() => hist.set(shadePatched(shownShade.id, undefined))}
            />
          </div>
        )}
        {/* What the item is MADE of (§4) — the room builds it in that; a shade may differ (its row in
            the drawer). A metal's finish is a colour, laid on the shade being looked at. */}
        <PanelRow label="חומר" htmlFor="look-material" stack>
          <Select
            id="look-material"
            value={isMaterial(draft.appearance?.material) ? draft.appearance!.material! : ""}
            onChange={(v) => setAppearance({ material: isMaterial(v) ? v : undefined })}
            options={[{ value: "", label: "לא נבחר — לפי הציור" }, ...MATERIALS.map((m) => ({ value: m, label: MATERIAL_LABEL[m] }))]}
          />
        </PanelRow>
        {draft.appearance?.material === "metal" && (
          <div className="flex flex-wrap gap-1" role="group" aria-label="גימור המתכת">
            {METAL_FINISHES.map((f) => (
              <button
                key={f.name}
                type="button"
                onClick={() => (shownShade ? hist.set(shadePatched(shownShade.id, f.hex)) : setAppearance({ style: { ...draft.appearance?.style, fill: f.hex } }))}
                className={`${segmentClass(shadeTone?.toLowerCase() === f.hex.toLowerCase(), true)} border border-border`}
              >
                <Swatch color={f.hex} size={12} />
                {f.name}
              </button>
            ))}
          </div>
        )}
        <StyleFields
          style={draft.appearance?.style}
          onChange={(style) => setAppearance({ style })}
          onLiveChange={(style) => setAppearanceLive({ style })}
          onCommit={hist.commit}
          strokeWidthDefault={2}
          fillLabel={shownShade ? "מילוי — לגוון בלי צבע" : "מילוי"}
        />
        <Note>
          {shownShade
            ? "הפריט מצויר בצבע הגוון — על התוכנית, בכרטיס ובתלת־ממד. הצבע נשמר בגוון עצמו. צבע לצורה אחת בלבד — בחרו אותה ב״צורות בפריט״."
            : "המילוי צובע את הפריט על התוכנית. צבע לצורה אחת בלבד — בחרו אותה ב״צורות בפריט״."}
        </Note>
      </FoldRow>
      {/* The picture's pieces in their own colour and material (lib/catalog/pieces.ts): a chair's
          frame · seat · cushion, a lamp's base · shade… — the shade being looked at may have its own. */}
      {previewSymbol && draft.appearance?.symbol !== false && piecesFor(previewSymbol).length > 0 && (
        <FoldRow {...g("pieces")} icon={Layers} title="חלקים" summary={<PiecesSummary appearance={draft.appearance} shadeId={shownShade?.id} />}>
          <PiecesFields kind={previewSymbol} appearance={draft.appearance} shade={shownShade ? { id: shownShade.id, name: shownShade.name } : undefined} onChange={setAppearance} />
        </FoldRow>
      )}
      {/* A chair's cushion, seat height, seat, skirt, legs and pattern (lib/catalog/chair.ts). */}
      {previewSymbol === "chair" && draft.appearance?.symbol !== false && (
        <FoldRow {...g("chair")} icon={Armchair} title="כיסא" summary={chairSummary(draft.appearance)}>
          <ChairFields appearance={draft.appearance} onChange={setAppearance} />
        </FoldRow>
      )}
      {/* A lamp's construction (lib/catalog/lamp.ts): sides, fringe, trim, pleats, heads, wall, totem. */}
      {(previewSymbol === "lamp" || (previewSymbol === "chandelier" && (drawStyleOf(preview) === "pendants" || drawStyleOf(preview) === "drums"))) && draft.appearance?.symbol !== false && (
        <FoldRow {...g("lamp")} icon={Sparkles} title={previewSymbol === "lamp" ? "מנורה" : "האהיל"} summary={lampSummary(draft.appearance)}>
          <LampFields appearance={draft.appearance} onChange={setAppearance} pendant={previewSymbol !== "lamp"} sidesOnly={previewSymbol === "chandelier" && drawStyleOf(preview) === "drums"} />
        </FoldRow>
      )}
      {/* A turned glass piece's relief, lip, gold band and lustre (lib/catalog/glass.ts). */}
      {takesGlass(previewSymbol, shapes.some((s) => !!s.revolve)) && (
        <FoldRow {...g("glass")} icon={Gem} title="זכוכית" summary={glassSummary(draft.appearance)}>
          <GlassFields appearance={draft.appearance} onChange={setAppearance} />
        </FoldRow>
      )}
    </>
  );
  const panel = (
    <EndPanel screen="editor">
        {!stretch && (
          <>
            <PanelList title="צורות בפריט" count={shapes.length}>
                {shapes.map((s, i) => (
                  <PanelListRow
                    key={s.id}
                    glyph={<PartGlyph part={s} />}
                    label={shapeName(s).replace(/ \d+$/, "")}
                    badge={i > 0 && s.repeat ? REPEAT_SHORT[s.repeat.along] : undefined}
                    meta={
                      <span className="flex items-center gap-1.5">
                        {i === 0 && <span className="rounded-pill bg-accent-wash px-2 py-px text-[11px] font-semibold text-accent-hover">בסיס</span>}
                        <span dir="ltr">{sizeLabel(s)}</span>
                      </span>
                    }
                    selected={selected.includes(s.id)}
                    onClick={(e) => {
                      if (drawingPart) return;
                      setArmedShape(null);
                      setSel((cur) => (e.shiftKey || e.ctrlKey || e.metaKey ? (cur.includes(s.id) ? cur.filter((x) => x !== s.id) : [...cur, s.id]) : [s.id]));
                    }}
                  />
                ))}
              <p className="mx-1 mt-2 text-xs leading-relaxed text-muted">
                {shapes.length <= 1
                  ? "הוסיפו צורות מהמגירה כדי לבנות פריט מכמה חלקים — עמודים, מדף, במה."
                  : "הצורה הראשונה היא בסיס הפריט: היא קובעת את מידותיו ואת גובהו."}
              </p>
            </PanelList>
            <div className="h-px bg-border" />
          </>
        )}
        <PanelGroupsHeader
          title={drawingPart ? "ציור צורה" : one ? shapeName(one).replace(/ \d+$/, "") : selShapes.length > 1 ? `${selShapes.length} צורות נבחרו` : "הפריט"}
          sub={drawingPart || selShapes.length > 1 ? undefined : one ? "מתקדם" : draft.name.trim() || category?.label || undefined}
        />
        {drawingPart ? (
          <p className="px-4 pb-4 text-xs leading-relaxed text-muted">לחצו על הקנבס נקודה אחר נקודה. לחיצה על הנקודה הראשונה או Enter — סגירת הצורה; ״סיום כקווים״ — בלי לסגור.</p>
        ) : one ? (
          <ShapePanel
            part={one}
            others={(() => {
              const rest = shapes.filter((s) => s.id !== one.id);
              if (!rest.length) return null;
              const b = drawnBounds(rest);
              return { x: b.cx, y: b.cy };
            })()}
            textured={textured}
            color={itemColor}
            base={shapes[0]?.id === one.id}
            shapes={shapes}
            itemHeightMm={draft.dimensions.heightMm ?? 0}
            onItemHeight={setItemHeight}
            onChange={(p) => patchShape(one.id, p)}
            onLive={(p) => hist.amend((d) => withShapes(d, d.shapes.map((x) => (x.id === one.id ? patchedPart(x, p) : x))))}
            onCommit={hist.commit}
            groups={groups}
            onOpenElevation={() => showView("front")}
            bodyTiles={(() => {
              if (shapes[0]?.id !== one.id) return undefined;
              if (previewSymbol === "flowers" || previewSymbol === "centerpiece") return FLOWER_ENVELOPES;
              if (previewSymbol === "chuppah") return drawStyleOf(preview) === "rotunda" ? undefined : CHUPPAH_ROOF_TILES;
              if (previewSymbol !== "chandelier") return bodyTilesOf(previewSymbol);
              const st = chandelierOf(drawStyleOf(preview), undefined).style;
              return st === "pendants" ? PENDANT_GLASS_TILES : PROFILED_STYLES.includes(st) ? CHANDELIER_SILHOUETTES : undefined;
            })()}
            // No body at all where nothing would read it (lib/catalog/body-profiles.ts BODY_UNREAD, and
            // the styles of a profiled kind that are built their own way): a field that silently does
            // nothing is worse than no field. A BAR's recipe builds every one of its shapes as counter
            // or back bar (floor-kinds shapedBar): an added round shape's body was dropped too (SH-2).
            outlineOnlyRead={!previewSymbol || ((previewSymbol === "flowers" || previewSymbol === "centerpiece") && !!footprint && followsShape(footprint))}
            bodyOff={(() => {
              if (previewSymbol === "bar") return true;
              if (shapes[0]?.id !== one.id || !previewSymbol) return false;
              if (BODY_UNREAD.has(previewSymbol)) return true;
              if (previewSymbol === "chuppah") return drawStyleOf(preview) === "rotunda";
              if (previewSymbol === "chandelier") {
                const st = chandelierOf(drawStyleOf(preview), undefined).style;
                return st !== "pendants" && !PROFILED_STYLES.includes(st);
              }
              return false;
            })()}
          />
        ) : selShapes.length > 1 ? (
          <p className="px-4 pb-4 text-xs leading-relaxed text-muted">בחרו צורה אחת כדי לערוך את המאפיינים שלה. יישור, היפוך, שכפול ומחיקה — בסרגל שבתחתית הקנבס.</p>
        ) : (
          itemGroups
        )}
    </EndPanel>
  );

  return (
    // `close`/`cancel` don't bubble in the DOM, but React dispatches them up the FIBER tree anyway —
    // and this modal is rendered INSIDE the product drawer's <dialog>. Without stopPropagation, saving
    // or cancelling ran the drawer's onClose too: the drawer shut and the item being added was thrown
    // away, shape and all.
    <dialog ref={ref} onClose={stopThenClose} onCancel={refuseCancel} className="modal m-auto max-h-none rounded-lg border border-border bg-surface p-0 text-ink shadow-dialog">
      <div className="flex h-[86vh] w-[94vw] max-w-7xl flex-col">
        {/* What is being drawn, named: the category's icon, then the product and the numbers the
            form will get back — so moving between the two never loses which item this is. */}
        <header className="flex shrink-0 items-center gap-3 border-b border-border px-5 py-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-accent-tint text-accent">
            <CategoryIcon className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-ink">מראה על התוכנית</div>
            <div className="nums truncate text-xs text-muted">{headLine}</div>
          </div>
          <div className="flex-1" />
          {!stretch && (
            <IconButton label={scene3d ? "סגירת התלת-ממד" : "תלת-ממד — הפריט בחדר"} pressed={scene3d} onClick={toggleScene}>
              <Box className="h-[18px] w-[18px]" strokeWidth={1.4} />
            </IconButton>
          )}
          <CloseButton onClick={requestClose} />
        </header>

        <div className="flex min-h-0 flex-1">
          {!stretch && <AddPartTiles armed={armedShape} drawing={!!drawingPart?.isNew} onArm={setArmedShape} onDraw={() => startDrawing()} view={view} />}

          <div className="relative min-w-0 flex-1 bg-canvas">
            {/* Why something was refused (an outline that crosses itself), for a moment, over the
                canvas — the studio's own hint line — or what to do on an empty canvas. */}
            <div className="pointer-events-none absolute inset-x-0 top-[68px] z-10 flex justify-center" aria-live="polite">
              {canvasHint && <span className="max-w-[70%] rounded-pill bg-ink/85 px-4 py-2 text-center text-[13px] text-canvas">{canvasHint}</span>}
            </div>
            {stretch ? (
              <div className="flex h-full flex-col items-center justify-center gap-4 p-8 pb-24">
                <AppearancePreview product={preview} className="max-h-[70%] w-full max-w-md" />
                <p className="text-center text-xs text-muted">{`${category?.label ?? "פריטים אלה"} נמדדים על התוכנית — הגודל נקבע כשמותחים אותם באירוע.`}</p>
                {/* A curtain's style (SYMBOL_STYLES.curtain, spec 2026-11-07 §6.5) — the plan and the 3D
                    only; the quote bills its length whatever it is. */}
                {draft.category === "curtains" && (
                  <div className="w-full max-w-md">
                    <CurtainStyleTiles
                      value={curtainStyleOf(preview)}
                      tone={shadeTone}
                      onPick={(symbolStyle) => setAppearance({ symbolStyle })}
                      labelClassName={fieldLabelClassName}
                    />
                  </div>
                )}
              </div>
            ) : (
              <>
              <div className={"absolute inset-0" + (side ? " invisible pointer-events-none" : "")} aria-hidden={!!side}>
              <PlanView
                ed={ed}
                itemAt={itemAt}
                drawn={drawn}
                chairs={chairs}
                copies={copies}
                textured={textured}
                itemColor={itemColor}
                footprint={footprint}
                aisle={aisle}
                previewSymbol={previewSymbol}
                preview={preview}
                shadeTone={shadeTone}
              />
              </div>
              {/* חזית · צד — the shapes as boxes from their bottom to their top, the room under them. */}
              {sideMounted && (
                <div className={"absolute inset-0" + (side ? "" : " invisible pointer-events-none")} aria-hidden={!side}>
                  <ElevationCanvas
                    view={sideView}
                    shapes={drawingPart?.plane === "front" && !drawingPart.isNew ? shapes.filter((s) => s.id !== drawingPart.id) : shapes}
                    onPlace={armedShape && side === "front" ? (at) => place(armedShape, at) : undefined}
                    onDropAt={(e, at) => {
                      const id = e.dataTransfer.getData("text/plain");
                      if (!drawingPart && side === "front" && (isRailShape(id) || isFrontPreset(id) || id === SPIRAL)) place(id, at);
                    }}
                    drawing={
                      drawingPart?.plane === "front"
                        ? {
                            mode: partEd.mode,
                            outline: partEd.outline,
                            edgeCurves: partEd.edgeCurves,
                            lockedEdges: partEd.lockedEdges,
                            selected: partEd.selected,
                            onSelect: (r: SelectedRef | null) => partEd.setSelected(r ? [r] : []),
                            onToggleSelect: partEd.toggleSelected,
                            onSelectMany: partEd.selectMany,
                            onAddVertex: partEd.addVertex,
                            onCloseOutline: closeDrawn,
                            onCancelDraw: cancelDrawing,
                            openEdges: drawingPart.open ? [partEd.outline.length - 1] : undefined,
                            onMoveVertex: partEd.moveVertex,
                            onMoveWall: partEd.moveWall,
                            onInsertVertex: partEd.insertVertexAt,
                            onRemoveVertex: partEd.removeVertex,
                            onMoveWallHandle: partEd.moveWallHandle,
                            onMoveSelection: partEd.moveSelection,
                            onToggleWallLock: partEd.toggleWallLock,
                            cursor: "default",
                            onCanvasClick: () => {},
                            onMarquee: undefined,
                            onCommit: partEd.commit,
                            canUndo: partEd.canUndo,
                            canRedo: partEd.canRedo,
                            onUndo: partEd.undo,
                            onRedo: partEd.redo,
                          }
                        : undefined
                    }
                    itemHeightMm={draft.dimensions.heightMm ?? 0}
                    itemStyle={draft.appearance?.style}
                    selected={selected}
                    onSelect={(ids) => {
                      setArmedShape(null);
                      setSel(ids);
                    }}
                    onEdit={sideEdit}
                    onCommit={hist.commit}
                    history={{ canUndo: hist.canUndo, canRedo: hist.canRedo, onUndo: hist.undo, onRedo: hist.redo }}
                    room={shapes.length ? { subject: { key: itemSceneKey(preview), build: () => itemScene(preview) }, itemAt, baseZMm: itemBaseZ(preview) } : null}
                    roomShown={roomShown}
                    hidden={!side}
                    envelopeIds={shapes[0] && (previewSymbol === "chandelier" || previewSymbol === "flowers" || previewSymbol === "centerpiece" || previewSymbol === "chuppah" || previewSymbol === "lamp" || previewSymbol === "tree") ? [shapes[0].id] : undefined}
                    frame={PRODUCT_FRAME}
                  />
                </div>
              )}
              {/* The view switch — the plan's strip is at the top END, so this takes the START. Not
                  while a shape is being drawn: the drawing is the plan's. */}
              {!drawingPart && (
                <div className="absolute top-4 start-4 z-20 flex items-center gap-1 rounded-md bg-surface p-1 shadow-floating">
                  <Segmented label="מבט" hideLabel value={view} options={VIEW_OPTIONS} onChange={showView} />
                  {side && (
                    <IconButton label="החדר מאחורי השרטוט" pressed={roomShown} onClick={() => setRoomShown((v) => !v)}>
                      {roomShown ? <Eye className="h-[18px] w-[18px]" strokeWidth={1.4} /> : <EyeOff className="h-[18px] w-[18px]" strokeWidth={1.4} />}
                    </IconButton>
                  )}
                </div>
              )}
              </>
            )}

            {/* The item in a room of its own, in the canvas's corner — above the bar's band, under
                its popovers (z-40). Hidden, never unmounted, once opened. */}
            {sceneMounted && !stretch && (
              <ScenePane
                subject={sceneShapes.length ? { key: itemSceneKey(scenePreview), build: () => itemScene(scenePreview) } : null}
                open={scene3d}
                onClose={() => setScene3d(false)}
                emptyText="אין עדיין צורה להציג"
                bottomPx={Math.max(64, 16 + barH + 8)}
                glassy={isGlassy(scenePreview)}
              />
            )}

            {/* The QUICK bar at the canvas's foot follows the selection: the shape being drawn, one
                shape (which shape, its size, its turn), several (align, order), or — with nothing
                selected — the item itself: the first shape's size and the item's height, the same
                numbers as the form. Everything else about a selection is in the side panel. */}
            <div className="pointer-events-none absolute inset-x-4 bottom-4 flex justify-center">
              <div ref={barRef} className="pointer-events-auto max-w-full">
                {drawingPart ? (
                  <DrawingBar ed={partEd} isNew={drawingPart.isNew} onCancel={cancelDrawing} onFinish={finishDrawing} />
                ) : one && side ? (
                  <ElevationQuickBar
                    part={one}
                    base={shapes[0]?.id === one.id}
                    hung={preview.layer === "ceiling"}
                    title={shapeName(one).replace(/ \d+$/, "")}
                    itemHeightMm={draft.dimensions.heightMm ?? 0}
                    onChange={(p) => patchShape(one.id, p)}
                    onItemHeight={setItemHeight}
                    onDuplicate={() => duplicate([one.id])}
                    onRemove={() => removeShapes([one.id])}
                    more={moreItems(
                      (axis) => flip([one.id], axis),
                      (how) => restack([one.id], how),
                    )}
                    onClose={() => setSel([])}
                  />
                ) : one ? (
                  <ShapeQuickBar
                    part={one}
                    base={shapes[0]?.id === one.id}
                    onReshape={(next) => reshape(one, next)}
                    onChange={(p) => patchShape(one.id, p)}
                    onRedraw={() => startDrawing(one)}
                    onDuplicate={() => duplicate([one.id])}
                    onRemove={() => removeShapes([one.id])}
                    more={moreItems(
                      (axis) => flip([one.id], axis),
                      (how) => restack([one.id], how),
                    )}
                    onClose={() => setSel([])}
                  />
                ) : selShapes.length > 1 ? (
                  <Bar icon={Layers} title={`${selShapes.length} צורות`} onClose={() => setSel([])}>
                    <AlignMenu align={alignPanel} />
                    <QuickTail
                      onCopy={() => duplicate(selected)}
                      copyLabel="שכפול הצורות · Ctrl+D"
                      onDelete={() => removeShapes(selected)}
                      deleteLabel="מחיקת הצורות"
                      more={moreItems(
                        (axis) => flip(selected, axis),
                        (how) => restack(selected, how),
                      )}
                      moreLabel="עוד פעולות לנבחרות"
                    />
                  </Bar>
                ) : (
                  <Bar
                    icon={CategoryIcon}
                    title={draft.name.trim() || "הפריט"}
                    facts={stretch ? "נמדד על התוכנית" : base ? `${shapes.length === 1 ? "צורה אחת" : `${shapes.length} צורות`} · בחרו צורה כדי לערוך אותה` : "אין צורות"}
                  >
                    {base && (
                      <>
                        <span title="מידות הצורה הראשונה" className="inline-flex text-muted">
                          <Ruler className="h-4 w-4" strokeWidth={1.75} />
                        </span>
                        {baseRound ? (
                          <>
                            <QuickUnit>{baseField.label === "רדיוס" ? "R" : "⌀"}</QuickUnit>
                            <QuickNumber min={MIN_SIZE_CM}
                              label={`${baseField.label} (ס״מ)`}
                              value={(roundSizeMm(base.shape, base) ?? 0) / baseField.factor / 10}
                              onChange={(v) => setBase({ diameterMm: Math.round(v * 10 * baseField.factor) })}
                            />
                          </>
                        ) : base.shape === "square" && base.plane !== "front" ? (
                          // A square is one number, its side (SH-11).
                          <QuickNumber min={MIN_SIZE_CM} label="צלע (ס״מ)" value={mmToCm(squareSide(base) ?? 0)} onChange={(v) => setBase({ widthMm: Math.round(v * 10) })} />
                        ) : (
                          <>
                            <QuickNumber min={MIN_SIZE_CM} label={base.shape === "line" ? "אורך (ס״מ)" : "רוחב (ס״מ)"} value={mmToCm(base.widthMm ?? 0)} onChange={(v) => setBase({ widthMm: Math.round(v * 10) })} />
                            <QuickUnit>×</QuickUnit>
                            {base.plane === "front" ? (
                              // A front base: its width, its thickness, and its face's height is the item's.
                              <QuickNumber label="עובי (ס״מ)" decimals={1} min={0.1} value={(base.thicknessMm ?? FRONT_THICK_MM) / 10} onChange={(v) => setBase({ thicknessMm: Math.max(1, Math.round(v * 10)) })} />
                            ) : base.shape === "line" ? (
                              <QuickNumber label="עובי (ס״מ)" decimals={1} min={0.1} value={(base.depthMm ?? 0) / 10} onChange={(v) => setBase({ depthMm: Math.max(1, Math.round(v * 10)) })} />
                            ) : (
                              <QuickNumber min={MIN_SIZE_CM} label="עומק (ס״מ)" value={mmToCm(base.depthMm ?? 0)} onChange={(v) => setBase({ depthMm: Math.round(v * 10) })} />
                            )}
                          </>
                        )}
                        <QuickUnit>ס״מ</QuickUnit>
                        <QuickSep />
                      </>
                    )}
                    <span title="גובה הפריט" className="inline-flex text-muted">
                      <ArrowUpFromLine className="h-4 w-4" strokeWidth={1.75} />
                    </span>
                    <NumberField size="sm" aria-label="גובה הפריט (ס״מ)" decimals={0} min={0} hideZero placeholder="—" commitOnBlur value={heightCm} onChange={(v) => setItemHeight(Math.max(0, Math.round(v * 10)))} className="w-14" />
                    <QuickUnit>ס״מ</QuickUnit>
                  </Bar>
                )}
              </div>
            </div>
          </div>
          {panel}
        </div>

        <footer className="flex shrink-0 items-center gap-3 border-t border-border px-5 py-3">
          {missing ? (
            <span className="text-xs text-alert-ink">יש להוסיף לפחות צורה אחת.</span>
          ) : (
            sizeText && <span className="nums text-xs text-muted">{`${sizeText} · יעודכן בטופס בשמירה`}</span>
          )}
          <div className="flex-1" />
          <Button type="button" variant="ghost" onClick={requestClose}>
            ביטול
          </Button>
          <Button type="button" disabled={missing} onClick={save}>
            שמירת המראה
          </Button>
        </footer>
        <ConfirmDialog
          open={confirmDiscard}
          title="לסגור בלי לשמור?"
          body="השינויים במראה מאז שנפתח העורך לא יישמרו."
          confirmLabel="סגירה בלי שמירה"
          onConfirm={() => {
            setConfirmDiscard(false);
            onClose();
          }}
          onClose={() => setConfirmDiscard(false)}
        />
      </div>
    </dialog>
  );
}
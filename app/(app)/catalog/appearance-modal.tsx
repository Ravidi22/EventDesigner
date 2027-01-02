"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Armchair, ArrowUpFromLine, Frame, Layers, Paintbrush, Ruler, Shapes, Sparkles, Trash2, Type } from "lucide-react";
import { FRONT_THICK_MM, type MapAppearance, type MapShape, type Product, ROUND_FIELD, usesDiameter } from "@/lib/catalog/types";
import { CATEGORY_BY_ID } from "@/lib/catalog/categories";
import { footprintBounds, resolveFootprint, roundSizeMm } from "@/lib/studio/footprint";
import { faceSized } from "@/lib/element/elevation";
import { useHistory } from "@/lib/studio/use-history";
import { drawnBounds, drawnPieces, lookOf, patchedPart, shapesOf, squareSide } from "@/lib/catalog/shape-list";
import { categoryHasSymbol, curtainStyleOf, drawStyleOf, symbolCount, symbolOf, type SymbolKind } from "@/lib/catalog/symbols";
import { aisleViewOf } from "@/lib/studio/catalog-resolver";
import { seatsAround } from "@/lib/studio/seating";
import { isShortcut, isTypingTarget } from "@/lib/keyboard";
import { newBorder, takesBorder } from "@/lib/catalog/border";
import { KANT_CATEGORY } from "@/lib/catalog/kant";
import { isMaterial } from "@/lib/catalog/material";
import { CHANDELIER_H_MM, chandelierDrawOf, chandelierOf, PROFILED_STYLES } from "@/lib/catalog/chandelier";
import { arrangedTiers, tieredPartOf } from "@/lib/catalog/chandelier-levels";
import { arrangementPatch, followsShape } from "@/lib/catalog/flower-spec";
import { isStemsKey, lineOfStemsKey, STEMS_PIECE } from "@/lib/catalog/stem-tools";
import type { FlowerStructure } from "@/lib/catalog/types";
import { BODY_UNREAD } from "@/lib/catalog/body-profiles";
import type { SelectedRef } from "@/lib/studio/use-outline-editor";
import { isGlassy, itemBaseZ, opensInStudio, itemScene, itemSceneKey } from "@/lib/scene/item-scene";
import { FoldRow } from "@/components/fold-row";
import { Segmented } from "@/components/segmented";
import { Button } from "@/components/button";
import { SeatSidesPicker } from "@/components/seat-sides-picker";
import { Bar, Note, QuickNumber, QuickSep, QuickTail, QuickUnit } from "@/components/inspector-bar";
import { Swatch } from "@/components/swatch-field";
import { SwitchRow } from "@/components/toggle";
import { BorderFields } from "@/components/border-fields";
import { ColorField, StyleFields } from "@/components/style-fields";
import { PanelGroupsHeader } from "@/components/end-panel";
import { CurtainStyleTiles } from "@/components/curtain-style-tiles";
import { fieldLabelClassName } from "@/components/control";
import { NumberField } from "@/components/number-field";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { AlignMenu } from "../studio/align-menu";
import { contentOf, type Draft, NUDGE_BIG_MM, NUDGE_MM, shapeOf, useShapeEditor } from "./editor/use-shape-editor";
import { group, type GroupKey, type Groups, GROUPS_OPEN, ShapePanel } from "./editor/shape-panel";
import { DrawingBar, MIN_SIZE_CM, mmToCm, moreItems, PaintSummary, ShapeQuickBar } from "./editor/shape-bars";
import { AddModelPart, ModelSizeCard } from "./editor/model-size-card";
import { atSize, canRemovePart, measuresOf, withNewPart, withoutPart, withPart, type Edited, type NewPart } from "@/lib/catalog/model-edit";
import { AddPartMenu, AddPartTiles, type Armed, armedLabel, isFrontPreset, isRailShape, SPIRAL } from "./editor/add-part";
import { bodyTilesOf, CHANDELIER_SILHOUETTES, CHUPPAH_ROOF_TILES, FLOWER_ENVELOPES, PENDANT_GLASS_TILES, PictureFields, pictureLabel } from "./editor/picture-fields";
import { IconPicker } from "./icon-picker";
import { ChairFields, chairSummary } from "./chair-fields";
import { LampFields, lampSummary } from "./lamp-fields";
import { AppearancePreview } from "./appearance-preview";
import { PlanView, PRODUCT_FRAME } from "./editor/plan-view";
import { ElevationCanvas } from "./elevation-canvas";
import { ElevationQuickBar } from "./elevation-bar";
import { EditorShell } from "./editor/editor-shell";
import { StartPointDialog } from "./editor/start-point-dialog";
import { ShadeSwitcher } from "./editor/shade-switcher";
import { ViewTabs } from "./editor/view-tabs";
import { type BuiltParts, ItemSceneView } from "./editor/scene-view";
import { PartHeader, PartsTree } from "./editor/parts-tree";
import { breadcrumb, defaultView, type EditorSelection, type EditorView, editorTree, modelTree, SHAPES_ROW, type TreeRow } from "@/lib/catalog/editor-tree";
import { diffCount, differsInShade, finishAt, finishWords, type Level, patchFinish, patchShapeFinish, shadesThatDiffer, shapeFinishAt, shownShadeOf } from "@/lib/catalog/finish-edit";
import { fillFrom, type Finish, resolveFinish } from "@/lib/catalog/finish";
import { migrateLegacy, shapeMaterialsAsFinishes, withoutOldMaterial } from "@/lib/catalog/finish-migrate";
import { finishFieldsOf, type FinishField } from "@/lib/catalog/part-fields";
import { MODEL_CATEGORIES, storedModel } from "@/lib/catalog/item-model";
import { cleanModelFinishes, designFinish, modelFields, modelFinish, modelGroups } from "@/lib/catalog/model-groups";
import { mainPart, modelExtras, withExtras } from "@/lib/catalog/model-extras";
import { ExtrasCard } from "./editor/extras-card";
import { definiteOf, formOf, fromTopOf, parentOf, partsOf, ROOT, type PartKey } from "@/lib/catalog/part-registry";
import { addPart, KIND_NOUN, removable, removePart, removesPart, type AddablePart } from "@/lib/catalog/added-parts";
import { customisedKeys, customisedParts, startPointLook, startPointSummary, styleLabel } from "@/lib/catalog/start-point";
import { cleanForms, formAt, formWords, patchForm, removedFormPoint, reshapeable, rodPathOf, shellProfileOf, shellSidesOf, takesOutline, takesSection, takesStrand, turnedProfileOf, type PartForm, type RodPath } from "@/lib/catalog/part-forms";
import { cutTake, type CutTake } from "@/lib/catalog/cut-edit";
import type { CutView, LevelView, ShellView } from "@/lib/scene/pieces";
import { typedLevelHeights } from "@/lib/scene/level-heights";
import { CUSTOM_STONES_FULL, CUSTOM_STONES_MAX, cleanCustomStones, stoneOutline, stoneProblemWords, strandWords, type CustomStone, type Strand } from "@/lib/catalog/stones";
import { defaultStrandOf } from "@/lib/catalog/strand-layout";
import { defaultDropsStrand } from "@/lib/catalog/strand-edit";
import { StrandCard } from "./editor/strand-card";
import { CutFormCard } from "./editor/cut-form-card";
import { CutFormView } from "./editor/cut-form-view";
import { removedRodPoint } from "@/lib/catalog/rod-path";
import type { RevolvePoint } from "@/lib/catalog/types";
import { CYLINDER, PartFormCard } from "./editor/part-form-card";
import { RodFormCard } from "./editor/rod-form-card";
import { ShellFormCard } from "./editor/shell-form-card";
import { ShellTopFigure, shellRibs } from "./editor/shell-form-view";
import { SizeFields } from "./editor/size-fields";
import { sizedByCandleSpec, sizeFieldsOf, type PartSize } from "@/lib/catalog/part-sizes";
import { armEndSize, candleBuiltOf, partSizeOf, previewOf as previewOfDraft, seatDraft, sizedDraft, withSize } from "@/lib/catalog/part-size-edit";
import { chairDesignOf, rearLegsInFrame, seatHeightOf } from "@/lib/catalog/chair";
import { candleSpecOf } from "@/lib/catalog/candles";
import { PartFormView, PartModeBanner, type PartFormGesture, type PartModeView } from "./editor/part-form-view";
import { RodFormView } from "./editor/rod-form-view";
import { STEM_TOOL_HINT, StemsCard, StemView, stemLinesOf, type StemGesture, type StemTool } from "./editor/stem-view";
import type { ShapePart } from "@/lib/catalog/types";
import { FinishCard, type FinishGesture } from "./editor/finish-card";
import { ShadeCard } from "./editor/shade-card";
import { ITEM_ID } from "@/lib/scene/item-scene";
import type { PieceHit, RodView } from "@/lib/scene/pieces";
import { ARRANGE_LEVELS_MAX, arrangeableParts, cleanArrange, levelFormAt, levelStrands, nextLevelId, withLevelForm, type Arrangement } from "@/lib/catalog/arrange";
import { arrangedDraft } from "@/lib/catalog/arrange-edit";
import { ArrangeCard, workingLevels } from "./editor/arrange-card";
import { useLibrary } from "@/lib/catalog/use-library";
import { LIBRARY_NAME_MAX, finishForPart, formFamilyOf, formFromLibrary, formToLibrary, sameStone, shapeFromLibrary, shapeToLibrary, stoneFromLibrary, stoneToLibrary, type FormFamily, type LibraryKind } from "@/lib/catalog/library";
import { LibraryManageDialog } from "./editor/library-manage-dialog";

/** Every fold of the parts tree open — the rows a pick and the panel's header are judged against. */
const ALL_OPEN: ReadonlySet<string> = new Set([ROOT, SHAPES_ROW]);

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
  // The business's library (part shapes Plan 8), read once as the editor opens and never waited on
  // (ruling L8). The cards take `library` and open ONE manage dialog through `setManaging`.
  const library = useLibrary();
  const [managing, setManaging] = useState<{ kind: LibraryKind; family?: FormFamily } | null>(null);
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
  // The row's OLD finish fields are rewritten as finishes on open (lib/catalog/finish-migrate.ts) —
  // the history's first state, not a step: every edit writes finishes, and a save sends none of the
  // old fields back.
  const hist = useHistory<Draft>(
    () => {
      const sized = withSizeFor(product);
      const drawnAs = stretch ? [] : shapesOf(sized);
      const pv = drawnAs.length ? { ...sized, ...lookOf(sized, drawnAs) } : sized;
      const fp = drawnAs.length ? resolveFootprint(pv) : null;
      const appearance = migrateLegacy(sized.appearance, (fp ? symbolOf(pv, fp) : null) ?? undefined, sized.variants, drawStyleOf(pv));
      const look = appearance === sized.appearance ? sized : { ...sized, appearance };
      // …and every drawn shape's old `material` its finish's (shapeMaterialsAsFinishes).
      return { look, shapes: stretch ? [] : shapeMaterialsAsFinishes(shapesOf(look)) };
    },
    { keyboard: !drawingPart },
  );
  const { look: draft, shapes } = hist.present;
  const [pickingIcon, setPickingIcon] = useState(false);
  // Which side-panel groups are open — kept across selections, for the whole editing session.
  const [groupsOpen, setGroupsOpen] = useState<Record<GroupKey, boolean>>(GROUPS_OPEN);
  // A turned part's "צורה" card (Plan 1 Task 5) — open by default, as board S1/S2 draw it.
  const [formOpen, setFormOpen] = useState(true);
  // PART MODE (Plan 1 Task 6, board S2): one turned part reshaped alone — which part, what the view
  // shows of it, the picked point of its outline, and the editor view to go back to.
  const [partMode, setPartMode] = useState<PartKey | null>(null);
  const [partView, setPartView] = useState<PartModeView>("front");
  const [partPoint, setPartPoint] = useState<number | null>(null);
  const viewBeforePart = useRef<EditorView>("3d");
  // The last envelope the room reported for the part shown — a rebuild in flight does not blank it.
  const [partEnvelope, setPartEnvelope] = useState<{ key: PartKey; r: number; h: number; x: number; y: number; z0: number; outline: RevolvePoint[] } | null>(null);
  // …and the last view of the arm shown (Plan 2 Task 7), for the same reason.
  const [partRun, setPartRun] = useState<{ key: PartKey; view: RodView } | null>(null);
  // …and of the chair part cut (Plan 4 Task 8) — and which of its openings is picked (card and part mode).
  const [partCut, setPartCut] = useState<{ key: PartKey; view: CutView } | null>(null);
  const [cutHole, setCutHole] = useState<{ key: PartKey; i: number } | null>(null);
  // …and of the shell shown (Plan 5 Task 7).
  const [partShell, setPartShell] = useState<{ key: PartKey; view: ShellView } | null>(null);
  // …and a STRUCTURED ARRANGEMENT's part mode (flower library step 4): the stems picked, the line new
  // ones are laid of, and the tool.
  const [stemSel, setStemSel] = useState<string[]>([]);
  const [stemPalette, setStemPalette] = useState<string | null>(null);
  const [stemTool, setStemTool] = useState<StemTool>("select");
  // Opened on a row with no size yet, the editor drew it at a starting size (withSizeFor) — said over
  // the canvas until the first edit, so a stand-in size is never mistaken for a measured one.
  const [seeded] = useState(() => !stretch && withSizeFor(product) !== product);
  // The view the editor opens on (DECIDE 13): the room for a chair, a lamp, a chandelier, a
  // candlestick, a vase — their look is their body — else the plan. Read once, off the row as opened.
  const [initialView] = useState<EditorView>(() => {
    const pv = shapes.length ? { ...draft, ...lookOf(draft, shapes) } : draft;
    const fp = !stretch && shapes.length ? resolveFootprint(pv) : null;
    return defaultView(fp ? symbolOf(pv, fp) : null, stretch);
  });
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

  const ed = useShapeEditor(hist, { stretch, seated, showHint, drawingPart, setDrawingPart, initialView });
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
    clearDrawing,
    closeDrawn,
    setBase,
    setItemHeight,
  } = ed;
  // The 3D view: mounted on its first visit and then only hidden — one GL context per editing session.
  const [sceneMounted, setSceneMounted] = useState(view === "3d");
  if (view === "3d" && !sceneMounted) setSceneMounted(true);
  // "+ חלק" from the 3D view: a tile is placed on a drawing — the plan, or חזית for a front tool.
  const armFromTiles = (s: Armed | null) => {
    if (s && view === "3d") showView(isFrontPreset(s) ? "front" : "plan");
    setArmedShape(s);
  };
  const drawFromTiles = () => {
    if (view === "3d") showView("plan");
    startDrawing();
  };

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  // The "close without saving?" question (QA VS-7). While it is up, the editor's own keys stand down
  // so its Escape answers it.
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  // ── Shades (QA VS-1, DECIDE 4) ────────────────────────────────────────────────────────────────
  // A row with shades is drawn in the SHADE's colour everywhere — the plan, the card, the sketch, the
  // room. So is this editor: its previews draw the shade being looked at, and the look's colour row
  // edits THAT shade's swatch (saved back to the drawer with the look). The item's own fill is what a
  // shade with no colour falls back to, and what a row without shades is drawn in.
  // The header's switcher picks the shade looked at — null is "כל הגוונים", the row. The room is built
  // in the shade shown (allowed break b: the editor builds it, the room and the hashes the first).
  const liveShades = draft.variants.filter((v) => !v.archived);
  const [shadeId, setShadeId] = useState<string | null>(null);
  // Under "כל הגוונים" the plan, the colour field and the room all show the first live shade.
  const shownShade = liveShades.find((v) => v.id === shadeId) ?? liveShades[0];
  const sceneShade = shownShadeOf(shadeId, liveShades) ?? liveShades[0]?.id ?? null;
  const differs = useMemo(() => shadesThatDiffer(draft.appearance, shapes), [draft.appearance, shapes]);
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
  const preview: Product = previewOfDraft(hist.present);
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

  // ── The tree and the selection (Plan 2, board B1) ─────────────────────────────────────────────
  // What is selected: some shapes (the hook's `sel` — the plan and חזית canvases select them), else
  // one part of the item, the root by default. Selecting shapes lets go of the part.
  const [partKey, setPartKey] = useState<PartKey>(ROOT);
  if (selected.length && partKey !== ROOT) setPartKey(ROOT);
  // Which of the tree's folds are open: the item and its shapes, to begin with.
  const [treeOpen, setTreeOpen] = useState<ReadonlySet<string>>(() => new Set([ROOT, SHAPES_ROW]));
  // What the 3D view's settled room built, in the shade it shows — the tree's absent parts and swatches.
  const [pieces, setPieces] = useState<BuiltParts | null>(null);
  const treeKind = draft.appearance?.symbol === false ? null : previewSymbol;
  const treeStyle = drawStyleOf(preview);
  const treeShade = shownShadeOf(shadeId, liveShades);
  const treeInput = { product: draft, symbol: treeKind, style: treeStyle, shapes, shade: treeShade, built: pieces?.built ?? null, looks: pieces?.looks ?? null };
  // Every row, folds open — what a pick and the header are judged against — and the rows as shown.
  // A DESIGN made of parts by an AI app IS the 3D: its own parts are the tree (lib/catalog/model-groups.ts),
  // and what shapes Eve's picture — its parts, its style, "+ חלק", drawn shapes — is not offered.
  const model = MODEL_CATEGORIES.has(draft.category) ? storedModel(draft.appearance) : null;
  const designed = model ? modelGroups(model, draft.category) : null;
  const rowsOpen = (open: ReadonlySet<string>) => (designed && model ? modelTree({ product: draft, model, groups: designed, shade: treeShade, open }) : editorTree({ ...treeInput, open }));
  const allRows = rowsOpen(ALL_OPEN);
  const treeRows = rowsOpen(treeOpen);
  const isPartRow = (r: TreeRow, key: PartKey) => (r.kind === "part" || r.kind === "slot") && r.key === key;
  // A part the tree no longer lists (another style, a shade rebuilt without it) gives way to the root.
  const shownPart = partKey !== ROOT && allRows.some((r) => isPartRow(r, partKey)) ? partKey : ROOT;
  const selection: EditorSelection = selected.length ? { kind: "shapes", ids: selected } : { kind: "part", key: shownPart };
  const crumb = breadcrumb(allRows, selection);
  const selectPart = (key: PartKey) => {
    if (drawingPart) return;
    setArmedShape(null);
    setSel([]);
    setPartKey(key);
    // In part mode another part that takes a shape is shown in its place; anything else leaves part
    // mode as Escape does — back to the view the designer came from.
    if (partMode !== null) {
      if (shapeable(key)) {
        setPartMode(key);
        setPartPoint(null);
        if (isStemsKey(key)) openStems(key);
      } else leavePartMode();
    }
  };
  // The part outlined in the room: the selected one (never the root), on the body the room built it
  // on — read off each build, since an untagged builder body's id names the shade it was built in.
  // A slot the room built as its part (a lamp shade's lining, until it says something) lights the part.
  const owners = pieces?.owners;
  const litKey = owners && !owners.has(shownPart) && shownPart.includes(".") ? shownPart.slice(0, shownPart.lastIndexOf(".")) : shownPart;
  const litOwner = litKey !== ROOT && !selected.length ? (owners?.get(litKey) ?? ITEM_ID) : null;
  const highlight = useMemo<PieceHit | null>(() => (litOwner ? { piece: litKey, owner: litOwner } : null), [litKey, litOwner]);
  // A click on the model: the part under it when it is the item's (its placement, or a body the room
  // built one of its parts on) and the tree lists it; else — empty space, a part the tree does not
  // offer — the item. The viewer tells an orbit drag from a click and picks nothing on it.
  const ownsHit = (hit: PieceHit) => hit.owner === ITEM_ID || !!owners && [...owners.values()].includes(hit.owner);
  /** A double-click on a part in the room: a part of this item that takes a shape opens alone (its
   *  two clicks already picked it); anything else was only picked. */
  const openInScene = (hit: PieceHit) => {
    if (ownsHit(hit) && allRows.some((r) => isPartRow(r, hit.piece))) enterPartMode(hit.piece);
  };
  const pickInScene = (hit: PieceHit | null) => selectPart(hit && ownsHit(hit) && allRows.some((r) => isPartRow(r, hit.piece)) ? hit.piece : ROOT);
  const onTreeSelect = (row: TreeRow, additive: boolean) => {
    if (drawingPart) return;
    if (row.kind === "shape" && row.shapeId) {
      const id = row.shapeId;
      setArmedShape(null);
      setSel((cur) => (additive ? (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]) : [id]));
    } else if (row.key) selectPart(row.key);
  };
  const toggleFold = (id: string) =>
    setTreeOpen((cur) => {
      const next = new Set(cur);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  // ── Edits ─────────────────────────────────────────────────────────────────────────────────────
  const lookPatched = (p: Partial<MapAppearance>) => (d: Draft): Draft => ({ ...d, look: { ...d.look, appearance: { shape: shapeOf(d.look), content: contentOf(d.look), ...d.look.appearance, ...p } } });
  const setAppearance = (p: Partial<MapAppearance>) => hist.set(lookPatched(p));
  // A colour picker being dragged: every move folded into ONE undo step, closed by hist.commit when
  // the colour settles (QA VS-8 — fifty steps per drag pushed every earlier edit out of the history).
  const setAppearanceLive = (p: Partial<MapAppearance>) => hist.amend(lookPatched(p));

  // ── Finishes (Plan 2, board ב) ───────────────────────────────────────────────────────────────
  // One LEVEL is edited at a time: the row under "כל הגוונים", else the shade shown. A colour picker
  // dragged is ONE step ("live" folds into hist.amend, "commit" closes it); every other edit one set.
  const level: Level = { shade: treeShade };
  const kindU = treeKind ?? undefined;
  const levelShade = treeShade !== null ? liveShades.find((v) => v.id === treeShade) : undefined;
  const step = (gesture: FinishGesture | undefined, edit: (d: Draft) => Draft) => (gesture === "commit" ? hist.commit() : gesture === "live" ? hist.amend(edit) : hist.set(edit));
  const withPartFinish = (key: PartKey, at: Level, patch: Partial<Finish> | null) => (d: Draft): Draft => ({
    ...d,
    look: { ...d.look, appearance: patchFinish({ shape: shapeOf(d.look), content: contentOf(d.look), ...d.look.appearance }, key, at, patch) },
  });
  const withShapeFinish = (id: string, at: Level, patch: Partial<Finish> | null) => (d: Draft): Draft => withShapes(d, d.shapes.map((x) => (x.id === id ? patchShapeFinish(at.shade === null ? withoutOldMaterial(x, patch) : x, at, patch) : x)));
  /** "כמו המסגרת": what an empty field of part `key` means — its parent part, else the item; in a
   *  shade, the part's own answer for every shade when it states one. */
  const inheritLabelOf = (key: PartKey): string => {
    if (treeShade !== null && Object.keys(finishAt(draft.appearance, key, { shade: null })).length) return "כמו כל הגוונים";
    if (key === ROOT) return "לפי הקטגוריה";
    if (designed) return "כמו בעיצוב";
    const parent = parentOf(kindU, key, treeStyle);
    const row = parent && parent !== ROOT ? allRows.find((r) => isPartRow(r, parent)) : undefined;
    return row ? `כמו ${row.definite ?? definiteOf(row)}` : "כמו הפריט";
  };
  /** Whether the room builds part `key` in glass or crystal with no material stated — read off the
   *  settled build (a slot off its part's look while it says nothing of its own); the root when the
   *  row reads as glass (isGlassy) or any part was built in glass. */
  const glassLook = (k: PartKey) => {
    const kind = pieces?.looks.get(k)?.kind;
    return kind === "glass" || kind === "crystal";
  };
  const builtAsGlass = (key: PartKey): boolean =>
    key === ROOT
      ? isGlassy(preview) || [...(pieces?.looks.keys() ?? [])].some(glassLook)
      : glassLook(key) || (key.includes(".") && !pieces?.looks.has(key) && glassLook(key.slice(0, key.lastIndexOf("."))));
  // ── The library's finishes (part shapes Plan 8, Q3a) ──────────────────────────────────────────
  // A card offers each saved finish narrowed to the fields its part takes (one left with none is not
  // offered); a swatch REPLACES the level's own finish — the level cleared, then the saved one
  // written, in ONE hist.set — and "שמירת הגימור" saves the finish the card hands it (finish-card.tsx
  // finishToSave: what the sample shows, its tone included). A library that could not be read offers
  // nothing (ruling L8), and its save answers "הספרייה לא זמינה כרגע" (the hook, use-library.ts).
  const savedFinishes = library.error ? [] : library.items.flatMap((i) => (i.kind === "finish" ? [i] : []));
  const savedFor = (fields: readonly FinishField[]) =>
    savedFinishes.map((i) => ({ id: i.id, name: i.name, finish: finishForPart(i.finish, fields) })).filter((s) => Object.keys(s.finish).length > 0);
  const saveFinish = (name: string, finish: Finish) => library.save(name, { kind: "finish", finish });
  const manageFinishes = () => setManaging({ kind: "finish" });
  /** Part `key` of the AI's design as it is shown, and what is left of it without the level edited. */
  const designedAt = (key: PartKey) => {
    const g = designed?.find((x) => x.key === key);
    if (!g || !model) return null;
    const ofShade = modelFinish({ variants: draft.variants, appearance: undefined }, model, g, sceneShade ?? undefined);
    const row = treeShade !== null ? finishAt(draft.appearance, key, { shade: null }) : {};
    const inherited: Finish = { ...designFinish(g), ...ofShade, ...row };
    const shown: Finish = { ...inherited, ...finishAt(draft.appearance, key, { shade: sceneShade }), ...finishAt(draft.appearance, key, level) };
    return { inherited, shown, fields: modelFields(g, shown) };
  };
  /** What else a part of the design may be given — a contour, a fringe, pleats (lib/catalog/model-extras.ts):
   *  the part's own, a sewn one's through the part it is sewn to, the item's through its main part. */
  const hung = draft.layer === "ceiling";
  /** The design in the centimetres the item has now, for an edit of one of its parts (lib/catalog/model-edit.ts). */
  const sizedModel = () => {
    if (!model || !footprint) return null;
    const b = footprintBounds(footprint);
    return atSize(model, { width: b.w / 10, depth: b.h / 10, height: (draft.dimensions.heightMm || model.sizeCm.height * 10) / 10 });
  };
  const byDiameter = !!draft.dimensions.diameterMm;
  /** A part sized, moved, added or taken off: the design and the size the item has with it, ONE step. */
  const editDesign = (made: Edited): boolean => {
    if ("error" in made) {
      showHint(made.error);
      return false;
    }
    const { width, depth, height } = made.model.sizeCm;
    const [w, d, h] = [width, depth, height].map((v) => Math.round(v * 10));
    hist.set((cur) => {
      const next = lookPatched({ model: made.model })(cur);
      const look: Product = { ...next.look, dimensions: { ...next.look.dimensions, heightMm: h }, appearance: cleanModelFinishes(next.look.appearance!, next.look.category) };
      return withShapes(
        { ...next, look },
        next.shapes.map((s, i) => (i ? s : s.plane === "front" ? { ...s, ...faceSized(s, { widthMm: w, heightMm: h }), thicknessMm: d } : patchedPart(s, usesDiameter(s.shape) ? { diameterMm: Math.max(w, d) } : { widthMm: w, depthMm: d }))),
      );
    });
    return true;
  };
  const designSizeCard = (key: PartKey) => {
    const now = sizedModel();
    const part = designed?.find((x) => x.key === key)?.label;
    const measures = now && part !== undefined ? measuresOf(now, draft.category, part) : null;
    if (!now || part === undefined || !measures) return null;
    return <ModelSizeCard key={key} measures={measures} hung={hung} open={groupsOpen.measures} onToggle={() => setGroupsOpen((o) => ({ ...o, measures: !o.measures }))} onChange={(patch) => void editDesign(withPart(now, draft.category, part, patch, hung, byDiameter))} />;
  };
  const removeDesignPart = (key: PartKey) => {
    const now = sizedModel();
    const part = designed?.find((x) => x.key === key)?.label;
    if (!now || part === undefined || !canRemovePart(now, draft.category, part)) return null;
    return (
      <div className="px-4 py-3">
        <Button type="button" variant="outline" size="sm" onClick={() => editDesign(withoutPart(now, draft.category, part, hung, byDiameter)) && selectPart(ROOT)}>
          <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden />
          הסרת החלק
        </Button>
      </div>
    );
  };
  const addDesignPart = (kind: NewPart) => {
    const now = sizedModel();
    if (!now) return;
    const made = withNewPart(now, draft.category, kind, hung, byDiameter);
    if (editDesign(made) && made.part) selectPart(`model:${made.part}`);
  };
  const extrasCard = (key: PartKey) => {
    if (!model || !designed) return null;
    const g = key === ROOT ? mainPart(model, draft.category, hung) : designed.find((x) => x.key === key);
    const part = g?.sewnTo ?? g?.label;
    const extras = part === undefined ? null : modelExtras(model, draft.category, part, hung);
    if (part === undefined || !extras) return null;
    return (
      <ExtrasCard
        part={part}
        named={key === ROOT || !!g?.sewnTo}
        extras={extras}
        open={groupsOpen.extras}
        onToggle={() => setGroupsOpen((o) => ({ ...o, extras: !o.extras }))}
        onChange={(patch) => {
          const next = withExtras(model, draft.category, part, patch, hung);
          // eslint-disable-next-line react-hooks/refs -- runs on a press, never in render: the rule cannot see that through extrasCard()
          if (!next) return showHint("העיצוב כבר מלא בחלקים - אין מקום לתוספת הזו");
          setAppearance({ model: next });
        }}
      />
    );
  };
  /** The finish card of part `key` (the root included) at the level edited. */
  const partCard = (key: PartKey) => {
    const value = finishAt(draft.appearance, key, level);
    // What the part is without this level: the level cleared, the rest resolved.
    const own = designedAt(key);
    const inherited = own?.inherited ?? resolveFinish(patchFinish(draft.appearance, key, level, null), kindU, key, treeShade ?? undefined, treeStyle);
    const fields = own?.fields ?? finishFieldsOf(kindU, treeStyle, key, draft.category);
    // The root never takes a colour of its own: its colour is the swatch at this level (rootColourTo),
    // so a saved finish's colour goes there — where this level has one swatch to write.
    const rootColour = key === ROOT ? rootColourTo : null;
    const apply = (saved: Finish) => {
      const { colour, ...rest } = saved;
      const finish = rootColour ? rest : saved;
      hist.set((d) => {
        const next = withPartFinish(key, level, finish)(withPartFinish(key, level, null)(d));
        return rootColour && colour ? rootColour(colour)(next) : next;
      });
    };
    return (
      <FinishCard
        key={`${key}|${treeShade ?? ""}`}
        title="גימור"
        value={value}
        inherited={inherited}
        fields={fields}
        tone={shadeTone}
        inheritLabel={inheritLabelOf(key)}
        shaded={treeShade !== null}
        glassDefault={builtAsGlass(key)}
        open={groupsOpen.finish}
        onToggle={() => setGroupsOpen((o) => ({ ...o, finish: !o.finish }))}
        colourField={key === ROOT ? rootColourField : undefined}
        onChange={(patch, gesture) => step(gesture, withPartFinish(key, level, patch))}
        saved={savedFor(rootColour ? [...fields, "colour"] : fields)}
        onApply={apply}
        onSave={saveFinish}
        onManage={manageFinishes}
      />
    );
  };
  // ── סידור (plan 2026-12-16 part shapes 6, L11): the level open in its card, and a level's own form ──
  /** The level open in part `key`'s סידור card, or null — let go when another part is shown. */
  const [openLevel, setOpenLevel] = useState<{ key: PartKey; id: string } | null>(null);
  if (openLevel && openLevel.key !== shownPart) setOpenLevel(null);
  /** The level whose OWN form ("צורה משלה לקומה הזו") the part's צורה card and part mode edit: the open
   *  one, while its form is on. */
  const levelEdit = openLevel && levelFormAt(draft.appearance?.arrange, openLevel.key, openLevel.id) ? openLevel : null;
  const levelOf = (key: PartKey) => (levelEdit?.key === key ? levelEdit.id : null);
  /** The shown part's levels as built, their heights in the frame the card types them in
   *  (lib/scene/level-heights.ts: a candlestick's cups, a chandelier's tiers) — one probe build per
   *  settled build and edit, never per render. */
  const shownLevels = useMemo(() => {
    if (!pieces || !shownPart) return null;
    // Kind and style read off the draft here (the only kinds that arrange — a chandelier, a candlestick —
    // are never stretched), so the memo hangs on the draft alone.
    const p = previewOfDraft(hist.present);
    const style = drawStyleOf(p);
    const kind = p.appearance?.symbol === false ? undefined : (symbolOf(p, resolveFootprint(p)) ?? undefined);
    const part = arrangeableParts(kind, style, p.appearance).find((x) => x.key === shownPart);
    if (!part) return null;
    const of = part.mirrors ?? shownPart;
    const raw = pieces.levelsOf(of, style);
    return { key: shownPart, views: part.fields.includes("height") ? typedLevelHeights(p, of, style, raw) : raw };
  }, [pieces, hist.present, shownPart]);
  /** Part `key`'s levels as built (the סידור card's grey), in the frame they are typed in where shown. */
  const levelsAsBuilt = (key: PartKey, of: PartKey): readonly LevelView[] => (shownLevels?.key === key ? shownLevels.views : (pieces?.levelsOf(of, treeStyle) ?? []));
  /** Part `key`'s form as its cards edit it: the open level's own, else the part's. */
  const formFor = (app: MapAppearance | undefined, key: PartKey): PartForm | undefined => {
    const id = levelOf(key);
    return id !== null ? levelFormAt(app?.arrange, key, id) : formAt(app, key);
  };
  /** The appearance with part `key`'s form written where its cards edit it: the open level's own (cleaned
   *  as a save cleans it — null turns the level's own form off), else the part's. */
  const patchFormFor = (app: MapAppearance, key: PartKey, form: PartForm | null): MapAppearance => {
    const id = levelOf(key);
    if (id === null) return patchForm(app, key, form);
    const arrange = cleanArrange(kindU, app.symbolStyle, withLevelForm(app.arrange, key, id, form), cleanCustomStones(app.stones) ?? [], app);
    const out: MapAppearance = { ...app, arrange };
    if (!arrange) delete out.arrange;
    return out;
  };
  /** Part `key`'s form set, turned or rod (null = back to the picture) — one undo step, at the row's level: a
   *  part's shape is never per shade. While a level's own form is open, THAT is what is set. */
  const setForm = (key: PartKey, form: PartForm | null) =>
    hist.set((d) => ({ ...d, look: { ...d.look, appearance: patchFormFor({ shape: shapeOf(d.look), content: contentOf(d.look), ...d.look.appearance }, key, form) } }));
  /** Whether part `key` takes a turned form here: the product reshapes (a candlestick, a chandelier, a
   *  lamp's base, stem, finial and bulb), the part's kind says so, AND the room built it as a stack. The
   *  room here is built with `seams` (plan 2026-12-16 part shapes 7, G1 b), so a traced lamp's stem is a
   *  stack of its own in the editor before anything is set on it. */
  const turnable = (key: PartKey) => reshapeable(kindU, key) && formOf(kindU, key, treeStyle) === "turned" && !!pieces?.turnable.has(key);
  /** Whether part `key` is an ARM that takes a rod form here (Plan 2): the product reshapes, the part's
   *  kind is a rod, AND the settled room built it as a named run. */
  const rodable = (key: PartKey) => reshapeable(kindU, key) && formOf(kindU, key, treeStyle) === "rod" && !!pieces?.rods.has(key);
  /** Whether part `key` takes a shape of its own — the card, the double-click and part mode. */
  const shapeable = (key: PartKey) => turnable(key) || rodable(key) || !!cutViewAt(key) || !!shellViewAt(key) || stemsOpenable(key);
  /** A shell part (Plan 5: a lamp's shade, a chandelier's arm shades, drum and globes, a candlestick's
   *  guards and shades, a chair's skirt) — its view as the settled room built it — else null: the product
   *  reshapes, the part's kind is a shell, AND the room built it. */
  const shellViewAt = (key: PartKey): ShellView | null => (reshapeable(kindU, key) && formOf(kindU, key, treeStyle) === "shell" ? (pieces?.shells.get(key) ?? null) : null);
  /** A shell's form set (null = as built), cleaned as a save cleans it — ONE undo step; one that changes
   *  nothing adds none. */
  const setShell = (key: PartKey, next: PartForm | null) => {
    const cur = formAt(draft.appearance, key) ?? null;
    const kept = next ? (cleanForms(kindU, { [key]: next })?.[key] ?? null) : null;
    if (JSON.stringify(kept) !== JSON.stringify(cur)) setForm(key, kept);
  };
  /** A structured arrangement's stems, or one line's, open in part mode (flower library step 4). */
  const arrangedStems: FlowerStructure | undefined = kindU === "flowers" || kindU === "centerpiece" ? draft.appearance?.arrangement?.structure : undefined;
  const stemsOpenable = (key: PartKey) => !!arrangedStems && isStemsKey(key);
  /** Part mode on the stems of `key`: a line's row picks that line's stems and lays it; the
   *  arrangement's keeps what was picked. */
  const openStems = (key: PartKey) => {
    const line = lineOfStemsKey(key);
    if (line) {
      setStemSel(arrangedStems?.stems.filter((s) => s.line === line).map((s) => s.id) ?? []);
      setStemPalette(line);
    }
  };
  /** A part's name as the tree shows it — "" for a part the tree does not list (a frame, a tier). */
  const partLabelOf = (key: PartKey) => allRows.find((r) => isPartRow(r, key))?.label ?? "";
  const rodView = (key: PartKey) => (rodable(key) ? pieces?.runs.get(key) : undefined);
  // ── A strand (Plan 4 Task 6, board B4) ──
  /** The part whose form a cut part's card edits: a tier's stones edit the crystal's strand (C2). */
  const formKeyOf = (key: PartKey): PartKey => (/^tier:[^.]+\.stones$/.test(key) ? "crystal" : key);
  /** Whether part `key` is a CUT part that takes a shape here: the product reshapes, the part's kind is
   *  cut, AND the settled room built it — never offer what does nothing. */
  const cuttable = (key: PartKey) => reshapeable(kindU, formKeyOf(key)) && formOf(kindU, formKeyOf(key), treeStyle) === "cut" && !!pieces?.cuts.has(key);
  /** The strand the piece hangs today — the card's grey "כפי שנבנה" — or null where no strand applies
   *  (no crystal, a cascade of prisms: lib/catalog/strand-layout.ts defaultStrandOf). */
  const builtStrandOf = (key: PartKey): Strand | null => {
    const d = preview.dimensions;
    const w = d.diameterMm || d.widthMm || 0;
    const dp = d.diameterMm || d.depthMm || 0;
    const R = Math.max(50, Math.min(w, dp) / 2);
    if (kindU === "chandelier" && formKeyOf(key) === "crystal") {
      const c = chandelierOf(treeStyle, chandelierDrawOf(preview.appearance, preview.variants));
      // The tiers the room lays — arranged ones (סידור) where the row has them, as lib/scene/overhead.ts does.
      const levelsOf = tieredPartOf(c.style);
      const tiers = arrangedTiers(c, symbolCount(preview, "chandelier"), levelsOf ? preview.appearance?.arrange?.[levelsOf] : undefined, R, (d.heightMm ?? 0) > 0 ? (d.heightMm as number) : CHANDELIER_H_MM);
      return defaultStrandOf(c, tiers, R, { widthMm: w, depthMm: dp, heightMm: d.heightMm ?? 0 });
    }
    if (kindU === "candlestick" && key === "drops") {
      const drops = candleSpecOf(preview.appearance)?.drops;
      return drops === "none" ? null : defaultDropsStrand(drops ?? "some", R);
    }
    return null;
  };
  /** Part `key`'s strand set (null = none: the piece as built) — ONE undo step, cleaned as a save cleans
   *  it, on the crystal's form for a tier's stones; one that changes nothing adds no step. */
  const setStrand = (key: PartKey, next: Strand | null) => {
    const k = formKeyOf(key);
    const cur = formFor(draft.appearance, k);
    const form: PartForm = { ...cur };
    delete form.strand;
    if (next) form.strand = next;
    const kept = cleanForms(kindU, { [k]: form }, cleanCustomStones(draft.appearance?.stones) ?? [])?.[k] ?? null;
    if (JSON.stringify(kept) !== JSON.stringify(cur ?? null)) setForm(k, kept);
  };
  // ── A stone of the row's own (Plan 4 Task 7, board B4's "אבן משלכם", C8) ──
  /** The row's drawn stones, as a save keeps them. */
  const stonesNow = () => cleanCustomStones(draft.appearance?.stones) ?? [];
  /** The appearance with part `k`'s form written where its cards edit it (`patchFormFor` — a level's own
   *  form while one is open) and, given, `stones` as the row's drawn stones: what a library pick and a
   *  drawn stone write, in ONE hist.set. */
  const withFormAndStones = (k: PartKey, form: PartForm | null, stones?: CustomStone[]) => (d: Draft): Draft => ({
    ...d,
    look: { ...d.look, appearance: patchFormFor({ shape: shapeOf(d.look), content: contentOf(d.look), ...d.look.appearance, ...(stones ? { stones } : {}) }, k, form) },
  });
  /** Drawn stone `stone` set into part `key`'s strand as `place` puts it, `stones` the row's — ONE step. */
  const placeStone = (key: PartKey, stones: CustomStone[], stone: CustomStone, place: (saved: CustomStone) => Strand) => {
    const k = formKeyOf(key);
    const form: PartForm = { ...formFor(draft.appearance, k) };
    form.strand = place(stone);
    const kept = cleanForms(kindU, { [k]: form }, stones)?.[k] ?? null;
    hist.set(withFormAndStones(k, kept, stones));
  };
  /** A drawn stone saved from the dialog: its id minted here, written to the row's stones AND set into
   *  part `key`'s strand as `place` puts it — ONE undo step. Answers why not, when it cannot be kept; with
   *  `alsoLibrary` ("שמירה גם בספרייה"), once kept, a promise of the library's refusal (or nothing) — a
   *  refusal never undoes the row's stone. */
  /** The library already keeps this drawing (under any name). */
  const stoneInLibrary = (c: CustomStone) => library.items.some((i) => i.kind === "stone" && sameStone(i.stone, c));
  /** Keep a row's stone in the library; nothing when kept, else why not. One copy of a drawing, ever. */
  const saveStoneToLibrary = (c: CustomStone): Promise<string | void> =>
    stoneInLibrary(c) ? Promise.resolve("האבן כבר שמורה בספרייה") : library.save(c.name, { kind: "stone", stone: stoneToLibrary(c) }).then((a) => (a === true ? undefined : a));
  const setStones = (key: PartKey, input: Omit<CustomStone, "id"> & { alsoLibrary: boolean }, place: (saved: CustomStone) => Strand): string | void | Promise<string | void> => {
    const { alsoLibrary, ...stone } = input;
    const had = stonesNow();
    // The row already holds this drawing: its own stone (and id) is reused, nothing appended (as a library pick does).
    const same = had.find((c) => sameStone(c, stone));
    if (same) {
      placeStone(key, had, same, place);
      if (!alsoLibrary) return;
      return saveStoneToLibrary(same);
    }
    if (had.length >= CUSTOM_STONES_MAX) return CUSTOM_STONES_FULL;
    let id = `stone-${crypto.randomUUID()}`;
    while (had.some((c) => c.id === id)) id = `stone-${crypto.randomUUID()}`;
    // Why the drawing cannot be kept, in its own words (a sliver, a crossing, too big…), never a guess.
    const drawn = stoneOutline(stone.outline, stone.edgeCurves);
    if ("problem" in drawn) return stoneProblemWords(drawn.problem);
    const stones = cleanCustomStones([...had, { ...stone, id }]);
    const saved = stones?.find((c) => c.id === id);
    if (!stones || !saved) return "אי אפשר לשמור את האבן הזו";
    placeStone(key, stones, saved, place);
    if (!alsoLibrary) return;
    return saveStoneToLibrary(saved);
  };
  // ── The library's shapes and stones (part shapes Plan 8, Task 6) ──────────────────────────────────
  // The shown part's card offers the business's saved forms of its family, each cleaned FOR THIS PART
  // (formFromLibrary: one that keeps none of its geometry here is not offered — Review Focus 1, a vase's
  // rim takes none) — worked out once per library, part and row stones, never per render or per part. A
  // strand whose stones the row cannot take is still offered, drawn as saved: its pick says why, with
  // nothing written (Review Focus 2). A
  // pick writes the form where `setForm` writes it (a level's own form while one is open) and the stones
  // a strand brings (L4), in ONE hist.set; a `{ problem }` writes nothing and is said on the card. A
  // library that could not be read offers nothing (L8), and its saves answer "הספרייה לא זמינה כרגע" (the hook).
  const mintStone = () => `stone-${crypto.randomUUID()}`;
  const shownFormKey = formKeyOf(shownPart);
  const rowStones = draft.appearance?.stones;
  // The memo hangs on the kind's NAME, a value of its own: `kindU` goes on into calls the compiler
  // cannot see into, so it would not keep a memo on it.
  const savedKind = `${treeKind ?? ""}`;
  const savedForms = useMemo(() => {
    const kind = (savedKind || undefined) as SymbolKind | undefined;
    const family = formFamilyOf(kind, shownFormKey);
    if (!family || library.error) return [];
    const row = cleanCustomStones(rowStones) ?? [];
    // Ids only to draw the tiles with: a pick mints its own.
    let n = 0;
    const mint = () => `preview-${n++}`;
    return library.items.flatMap((i) => {
      if (i.kind !== "form" || i.family !== family) return [];
      const got = formFromLibrary(kind, shownFormKey, i, row, mint);
      if (!got) return [];
      return [{ id: i.id, name: i.name, ...("problem" in got ? { form: i.form, custom: i.stones ?? [] } : { form: got.form, custom: got.stones }) }];
    });
  }, [library.items, library.error, savedKind, shownFormKey, rowStones]);
  /** Saved form `id` picked on part `key` (a tier's stones: on the crystal's strand) — ONE undo step, none
   *  when it is the form already there; or why it could not be used. */
  const applySavedForm = (key: PartKey, id: string): string | void => {
    const k = formKeyOf(key);
    const item = library.items.find((i) => i.id === id);
    if (item?.kind !== "form") return;
    const row = stonesNow();
    const got = formFromLibrary(kindU, k, item, row, mintStone);
    if (!got) return;
    if ("problem" in got) return got.problem;
    const same = got.stones === row && JSON.stringify(got.form) === JSON.stringify(formFor(draft.appearance, k) ?? null);
    if (!same) hist.set(withFormAndStones(k, got.form, got.stones === row ? undefined : got.stones));
  };
  /** Part `key`'s form card's library: its saved shapes, the pick, and "שמירה בספרייה" of the form as it
   *  is now (`formToLibrary` — none when it keeps nothing: no geometry, a ring's section). */
  const formLibraryOf = (key: PartKey) => {
    const k = formKeyOf(key);
    const family = formFamilyOf(kindU, k);
    if (!family) return {};
    const form = formFor(draft.appearance, k);
    const row = stonesNow();
    const toSave = formToLibrary(kindU, k, form, row);
    const words = form?.strand ? strandWords(form.strand, row) : formWords(kindU, k, form);
    return {
      saved: k === shownFormKey ? savedForms : [],
      onApply: (id: string) => applySavedForm(key, id),
      canSave: toSave !== null,
      onSave: (name: string) => (toSave ? library.save(name, { kind: "form", ...toSave }) : Promise.resolve("אין צורה לשמור")),
      onManage: () => setManaging({ kind: "form", family }),
      saveName: [partLabelOf(key) || partLabelOf(k), words].filter(Boolean).join(" · ").slice(0, LIBRARY_NAME_MAX).trim(),
    };
  };
  /** A library stone picked in part `key`'s strand: copied into the row (the row's own when it holds the
   *  same drawing) and set as `place` puts it — ONE undo step (L5); or why not (the row is full). */
  const pickLibraryStone = (key: PartKey, id: string, place: (saved: CustomStone) => Strand): string | void => {
    const item = library.items.find((i) => i.id === id);
    if (item?.kind !== "stone") return;
    const got = stoneFromLibrary(item.stone, stonesNow(), mintStone);
    if ("problem" in got) return got.problem;
    placeStone(key, got.stones, got.stone, place);
  };
  /** Whether any strand of the row hangs drawn stone `id` (its run or its end) — then it stays (C8). */
  const stoneInUse = (id: string) =>
    [...Object.values(draft.appearance?.forms ?? {}).map((f) => f?.strand), ...levelStrands(draft.appearance?.arrange).map((l) => l.strand)].some((s) => !!s && [...s.run.map((r) => r.stone), ...(s.end ? [s.end] : [])].some((st) => st.shape === "custom" && st.customId === id));
  /** A drawn stone taken off the row — one undo step; never one in use (the picker refuses first). */
  const forgetStone = (c: CustomStone) => {
    if (stoneInUse(c.id)) return;
    const rest = stonesNow().filter((x) => x.id !== c.id);
    setAppearance({ stones: rest.length ? rest : undefined });
  };
  /** The crystal's colour in its finish, as the room built it — the strand line's stones and the first swatch. */
  const finishHexOf = (key: PartKey): string => {
    const c = (pieces?.looks.get(key) ?? pieces?.looks.get(formKeyOf(key)))?.colour?.toLowerCase();
    return c && /^#[0-9a-f]{6}$/.test(c) ? c : "#eef3f7";
  };
  const strandCard = (key: PartKey) => {
    const k = formKeyOf(key);
    if (!cuttable(key) || !takesStrand(kindU, k)) return null;
    const built = builtStrandOf(key);
    if (!built) return null;
    const custom = cleanCustomStones(draft.appearance?.stones) ?? [];
    const lib = formLibraryOf(key);
    // The library's drawn stones, none the row already holds (picking it would pick the row's own).
    const libraryStones = library.error ? [] : library.items.flatMap((i) => (i.kind === "stone" && !custom.some((c) => sameStone(c, i.stone)) ? [{ id: i.id, name: i.name, stone: i.stone }] : []));
    return (
      <StrandCard
        key={`strand|${k}`}
        strand={formFor(draft.appearance, k)?.strand}
        built={built}
        custom={custom}
        finish={finishHexOf(key)}
        garland={kindU === "chandelier" && chandelierOf(treeStyle, chandelierDrawOf(preview.appearance, preview.variants)).crystals === "garlands"}
        tier={k !== key}
        open={formOpen}
        onToggle={() => setFormOpen((o) => !o)}
        onChange={(next) => setStrand(key, next)}
        onSaveStone={(stone, place) => setStones(key, stone, place)}
        onForgetStone={forgetStone}
        onSaveStoneToLibrary={library.error ? undefined : saveStoneToLibrary}
        stoneInLibrary={stoneInLibrary}
        stoneInUse={stoneInUse}
        stonesFull={custom.length >= CUSTOM_STONES_MAX ? CUSTOM_STONES_FULL : undefined}
        trimmed={pieces?.stonesTrimmed ?? false}
        {...lib}
        libraryStones={libraryStones}
        onPickLibraryStone={(id, place) => pickLibraryStone(key, id, place)}
        onManageStones={library.error ? undefined : () => setManaging({ kind: "stone" })}
        toLibrary
      />
    );
  };
  // ── A chair's seat and back (Plan 4 Task 8, board S4) ──
  /** A chair's seat, back or back fill that a cut OUTLINE reshapes here — its frame as the settled room
   *  built it — else null: never offer what does nothing (a stool, a back fill once the back is cut). */
  const cutViewAt = (key: PartKey): CutView | null => (cuttable(key) && takesOutline(kindU, key) ? (pieces?.cutViewOf(key) ?? null) : null);
  /** The opening picked on part `key`, or null. */
  const holeOf = (key: PartKey) => (cutHole?.key === key ? cutHole.i : null);
  const pickHole = (key: PartKey) => (i: number | null) => setCutHole(i === null ? null : { key, i });
  /** A cut part's edit: "changed" is one undo step; "same" (a tile already on, a drag back where it was)
   *  and "refused" are none — and only "refused" is a message. A drag compares each move against the
   *  form as it now IS (`cutDrag`, written by the drag itself), never the render the drag began in — and a
   *  drag that ends where it began leaves no step (`hist.cancel`). */
  const cutDrag = useRef<{ key: PartKey; start: PartForm | null; now: PartForm | null } | null>(null);
  const setCut = (key: PartKey, next: PartForm, gesture?: PartFormGesture): CutTake => {
    const live = cutDrag.current?.key === key ? cutDrag.current : null;
    if (gesture === "commit") {
      cutDrag.current = null;
      if (live && JSON.stringify(live.now) === JSON.stringify(live.start)) hist.cancel();
      else hist.commit();
      return "changed";
    }
    const now = live ? live.now ?? undefined : formAt(hist.present.look.appearance, key);
    const t = cutTake(kindU, key, now, next);
    if (t.take !== "changed") return t.take;
    if (gesture === "live") cutDrag.current = { key, start: live ? live.start : (now ?? null), now: t.form };
    else cutDrag.current = null;
    step(gesture === "live" ? "live" : undefined, (d) => ({ ...d, look: { ...d.look, appearance: patchForm({ shape: shapeOf(d.look), content: contentOf(d.look), ...d.look.appearance }, key, t.form) } }));
    return "changed";
  };
  /** A structured arrangement's card, or one of its lines' (./editor/stem-view.tsx StemsCard). */
  const stemsCard = (key: PartKey) => {
    const st = arrangedStems;
    if (!st) return null;
    const line = lineOfStemsKey(key);
    return <StemsCard count={line ? st.stems.filter((s) => s.line === line).length : st.stems.length} base={st.base.kind} line={!!line} partKey={key} onEdit={enterPartMode} />;
  };
  const cutCard = (key: PartKey) => {
    const cv = cutViewAt(key);
    if (!cv) return null;
    return (
      <CutFormCard
        key={`cut|${key}`}
        kind={kindU}
        partKey={key}
        form={formAt(draft.appearance, key)}
        view={cv}
        opening={holeOf(key)}
        onOpening={pickHole(key)}
        open={formOpen}
        onToggle={() => setFormOpen((o) => !o)}
        onChange={(next) => setCut(key, next)}
        onEdit={() => enterPartMode(key)}
        {...formLibraryOf(key)}
      />
    );
  };
  const formCard = (key: PartKey) => {
    const strung = strandCard(key) ?? cutCard(key);
    if (strung) return strung;
    const shell = shellViewAt(key);
    if (shell)
      return (
        <ShellFormCard
          key={`shell|${key}`}
          kind={kindU}
          partKey={key}
          form={formAt(draft.appearance, key)}
          view={shell}
          open={formOpen}
          onToggle={() => setFormOpen((o) => !o)}
          onChange={(form) => setShell(key, form)}
          onEdit={() => enterPartMode(key)}
          {...formLibraryOf(key)}
        />
      );
    const arm = rodView(key);
    if (arm)
      return (
        <RodFormCard
          key={`rod|${key}`}
          kind={kindU}
          partKey={key}
          form={formFor(draft.appearance, key)}
          view={arm}
          labelOf={partLabelOf}
          // A model whose rear legs are its frame (australian's hoop — lib/catalog/chair.ts REAR_LEGS_IN_FRAME, plan 2026-12-16 part shapes 7, G8).
          note={kindU === "chair" && key === "legs" && rearLegsInFrame(chairDesignOf(draft.appearance)) ? "הרגליים האחוריות הן חלק מהמסגרת" : undefined}
          onPick={(form) => setForm(key, form)}
          onEdit={() => enterPartMode(key)}
          {...formLibraryOf(key)}
        />
      );
    if (!turnable(key)) return null;
    return (
      <PartFormCard
        key={`form|${key}`}
        kind={kindU}
        partKey={key}
        form={formAt(draft.appearance, key)}
        built={pieces?.envelopes.get(key)?.outline}
        open={formOpen}
        onToggle={() => setFormOpen((o) => !o)}
        onPick={(form) => setForm(key, form)}
        onEdit={() => enterPartMode(key)}
        section={takesSection(kindU, key)}
        {...formLibraryOf(key)}
      />
    );
  };
  // ── מידות (Plan 3 Task 5): a part's height and ⌀, or an arm's reach and rise, TYPED ──
  // "הפריט גדל: …" — said under the part whose size grew the item, until another part is selected or
  // the history takes any other step (an undo, a redo, the next edit): the draft it was said of.
  const [grewNote, setGrewNote] = useState<{ key: PartKey; words: string; state: Draft } | null>(null);
  if (grewNote && (grewNote.state !== hist.present || grewNote.key !== shownPart)) setGrewNote(null);
  /** Part `key` typed to `size` (null = as built) — ONE undo step that writes the size and, when the
   *  part no longer fits, GROWS the item in the same step and says so (lib/catalog/part-size-edit.ts
   *  sizedDraft: S4, R12; a candlestick's candles R1, R13). An edit that changes nothing adds no step. */
  const setSize = (key: PartKey, size: PartSize | null) => {
    const d = hist.present;
    const candle = sizedByCandleSpec(kindU, key) ? candleBuiltOf(candleSpecOf(d.look.appearance), pieces?.envelopes.get(key)) : undefined;
    const out = sizedDraft(d, key, size, { kind: kindU, shadeId: sceneShade ?? undefined, candle, reshape: withShapes });
    if (!out) return;
    hist.set(out.draft);
    setGrewNote(out.words ? { key, words: out.words, state: out.draft } : null);
  };
  /** A chair's seat typed in its legs' מידות (plan 2026-12-16 part shapes 7, G9): ONE undo step that writes
   *  `chair.seatMm` and moves the item's height by the same Δ (seatDraft) — none when the seat is there. */
  const setSeat = (mm: number) => {
    const next = seatDraft(hist.present, mm);
    if (next) hist.set(next);
  };
  /** Part `key`'s מידות group — only where its form card shows (turnable / rodable: never offer what
   *  does nothing), with the fields the part takes on this style (sizeFieldsOf — a lantern's cup its ⌀
   *  alone, ruling R24); a candlestick's candles take CandleSpec's two. */
  const sizeCard = (key: PartKey) => {
    const arm = rodView(key);
    const shell = arm ? null : shellViewAt(key);
    if (!arm && !turnable(key) && !shell) return null;
    const only = sizedByCandleSpec(kindU, key) ? undefined : sizeFieldsOf(kindU, key, treeStyle);
    if (only && !only.length) return null;
    const env = arm || shell ? undefined : pieces?.envelopes.get(key);
    // A candlestick's candle the room has not reported yet reads its kind's own size.
    const candle = sizedByCandleSpec(kindU, key) ? candleBuiltOf(candleSpecOf(draft.appearance), env) : undefined;
    // A shell: its height, its ⌀ at the top (a globe: its widest) and at the bottom, as built now.
    const built = shell
      ? { a: shell.z1 - shell.z0, b: 2 * (only?.includes("diameterMm") ? shell.r : shell.topR), c: 2 * shell.bottomR }
      : arm ? { a: arm.end.x, b: arm.end.z } : candle ? { a: candle.heightMm, b: candle.diameterMm } : env ? { a: env.h, b: 2 * env.r } : { a: 0, b: 0 };
    return (
      <SizeFields
        key={`size|${key}`}
        form={arm ? "rod" : shell ? "shell" : "turned"}
        skirt={!!shell && kindU === "chair"}
        splay={!!arm && fromTopOf(kindU, key)}
        seat={arm && kindU === "chair" && key === "legs" ? { mm: seatHeightOf(preview), stated: !!chairDesignOf(draft.appearance)?.seatMm, onChange: setSeat } : undefined}
        only={only}
        size={partSizeOf(draft.appearance, kindU, key)}
        built={built}
        copies={arm ? arm.copies.length : shell ? shell.copies : (env?.copies ?? 1)}
        grew={grewNote?.key === key ? grewNote.words : null}
        open={groupsOpen.size}
        onToggle={() => setGroupsOpen((o) => ({ ...o, size: !o.size }))}
        onChange={(next) => setSize(key, next)}
      />
    );
  };
  // ── סידור (plan 2026-12-16 part shapes 6, L11, board S5a) ──
  /** Part `key` arranged as `next` (null = the style's own levels) — ONE undo step that writes it cleaned,
   *  a candlestick's arm count on the row with it (L8), and grows the item when a ⌀ or a height typed
   *  passes its box, saying so (lib/catalog/arrange-edit.ts arrangedDraft). No change, no step. */
  const setArrange = (key: PartKey, next: Arrangement | null) => {
    const out = arrangedDraft(hist.present, key, next, { kind: kindU, shadeId: sceneShade ?? undefined, reshape: withShapes });
    if (!out) return;
    hist.set(out.draft);
    setGrewNote(out.words ? { key, words: out.words, state: out.draft } : null);
  };
  /** The part whose levels part `key` lists: its own, or — a crystal on arms, a candlestick's drops — the
   *  part it mirrors. */
  const arrangeableOf = (key: PartKey) => arrangeableParts(kindU, treeStyle, draft.appearance).find((p) => p.key === key);
  /** "צורה משלה לקומה הזו" for level `id` of part `key` — ONE step. On: the part's form copied into the
   *  level, else the part as built (an arm's line, the strand it hangs), and the level opened so the
   *  part's צורה card and part mode edit it; off: the level's own form gone. */
  const setOwnForm = (key: PartKey, id: string, on: boolean) => {
    const part = arrangeableOf(key);
    if (!part) return;
    const app = draft.appearance;
    let seed: PartForm | null = null;
    if (on) {
      const cur = formAt(app, key);
      if (formOf(kindU, key, treeStyle) === "rod") {
        const built = pieces?.runs.get(key)?.builtPath;
        seed = cur && Object.keys(cur).length ? { ...cur } : built ? { path: built.points.map((q) => ({ ...q })), edgeCurves: built.curves.map((c) => (c ? { c1: { ...c.c1 }, c2: { ...c.c2 } } : null)) } : null;
      } else {
        const strand = cur?.strand ?? builtStrandOf(key);
        seed = strand ? { strand } : null;
      }
      if (!seed) return;
    }
    // The part's own levels are minted first (their ids the derived ones), so the rest of the list stays.
    const base: Record<PartKey, Arrangement> = part.mirrors ? { ...app?.arrange } : { ...app?.arrange, [key]: { ...app?.arrange?.[key], levels: workingLevels(app?.arrange?.[key], levelsAsBuilt(key, key)) } };
    setArrange(key, withLevelForm(base, key, id, seed)?.[key] ?? null);
    if (on) setOpenLevel({ key, id });
  };
  const arrangeCard = (key: PartKey) => {
    const part = arrangeableOf(key);
    if (!part || !pieces) return null;
    const app = draft.appearance;
    const of = part.mirrors ?? key;
    const views = levelsAsBuilt(key, of);
    const list = workingLevels(app?.arrange?.[of], views);
    // A bespoke chandelier (a Sami row built to its photograph) lays none of its style's levels until it
    // is arranged — its card says so and offers the first level (the Bridge Rule, L7).
    const bespoke = kindU === "chandelier" && !!(app?.lamp as { form?: unknown } | undefined)?.form;
    if (!list.length && !(bespoke && !part.mirrors)) return null;
    return (
      <ArrangeCard
        key={`arrange|${key}`}
        kind={kindU}
        style={treeStyle}
        part={part}
        stored={app?.arrange?.[key]}
        levelsOf={list}
        views={views}
        heightMm={preview.dimensions.heightMm ?? 0}
        openId={openLevel?.key === key ? openLevel.id : null}
        onOpen={(id) => setOpenLevel(id === null ? null : { key, id })}
        onChange={(next) => setArrange(key, next)}
        onOwnForm={(id, on) => setOwnForm(key, id, on)}
        bespoke={bespoke}
        grew={grewNote?.key === key ? grewNote.words : null}
        open={groupsOpen.arrange}
        onToggle={() => setGroupsOpen((o) => ({ ...o, arrange: !o.arrange }))}
      />
    );
  };
  // ── "+ חלק" (plan 2026-12-16 part shapes 6b, L12, board S5b) ──
  /** The appearance of draft `d` as an edit reads it. */
  const appearanceIn = (d: Draft): MapAppearance => ({ shape: shapeOf(d.look), content: contentOf(d.look), ...d.look.appearance });
  /** "חזרה לציור של Eve": the AI's design off the row, and what its parts were finished in with it. */
  const dropDesign = () =>
    hist.set((d) => {
      const { model: _design, ...eve } = appearanceIn(d);
      return { ...d, look: { ...d.look, appearance: cleanModelFinishes(eve, d.look.category) } };
    });
  /** Part `key` added — its switch written, or it joins `addedParts` (lib/catalog/added-parts.ts) — ONE
   *  step, and selected in the tree at once. */
  const addPartFromMenu = (key: PartKey) => {
    hist.set((d) => ({ ...d, look: { ...d.look, appearance: addPart(appearanceIn(d), kindU, key, treeStyle) } }));
    selectPart(key);
  };
  /** "הסרת החלק": its switch turned off, or its `addedParts` entry gone — ONE step. */
  const removeShownPart = () => hist.set((d) => ({ ...d, look: { ...d.look, appearance: removePart(appearanceIn(d), kindU, shownPart, treeStyle) } }));
  // Offered only where a probe build shows the part gone (removesPart): a switch a bespoke model ignores
  // would do nothing and still cost an undo step. One build per draft and part shown.
  // Kind and style read off the draft inside (as shownLevels does), so the memo hangs on the draft alone.
  const canRemove = useMemo(() => {
    if (shownPart === ROOT || !pieces?.built.has(shownPart)) return false;
    const p = previewOfDraft(hist.present);
    const { kind, style } = drawnAs(p);
    return removable(p.appearance, kind, shownPart) && removesPart(p, kind, shownPart, style);
  }, [hist.present, shownPart, pieces]);
  // ── The library's free shapes (part shapes Plan 8, Task 7, ruling L6) ──────────────────────────────
  // "+ חלק" offers them under "מהספרייה שלכם"; a pick adds a COPY as the last shape, centred on the box
  // of what is drawn (the item's own centre on the canvas), selected — ONE hist.set. "שמירת החלק" on the
  // shape's panel keeps the selected shape without what is placed or per shade (shapeToLibrary). A
  // library that could not be read offers nothing, and its save answers "הספרייה לא זמינה כרגע" (L8, the
  // hook). Not while a shape is being drawn (the canvas's outline editor holds the history then, as
  // selectPart and onTreeSelect wait); a FRONT shape is shown where its face is — חזית, as armFromTiles
  // goes there for a front tool.
  const savedShapes = library.error ? [] : library.items.flatMap((i) => (i.kind === "shape" ? [{ id: i.id, name: i.name, shape: i.shape }] : []));
  const addSavedShape = (id: string) => {
    if (drawingPart) return;
    const item = library.items.find((i) => i.id === id);
    if (item?.kind !== "shape") return;
    if (item.shape.plane === "front" && view !== "front") showView("front");
    const partId = crypto.randomUUID();
    hist.set((d) => {
      const b = d.shapes.length ? drawnBounds(d.shapes) : null;
      return withShapes(d, [...d.shapes, shapeFromLibrary(item.shape, b ? { x: b.cx, y: b.cy } : { x: 0, y: 0 }, partId)]);
    });
    setSel([partId]);
    setArmedShape(null);
  };
  const saveShape = (part: ShapePart) => (name: string): Promise<true | string> => {
    const shape = shapeToLibrary(part);
    return shape ? library.save(name, { kind: "shape", shape }) : Promise.resolve("אי אפשר לשמור את הצורה הזו בספרייה");
  };
  /** "קומת <part>" — for every part arranged in levels (not a mirror) whose card shows and may take one
   *  more level. Read when the popover opens. */
  const levelChoices = (): AddablePart[] => {
    if (!pieces) return [];
    return arrangeableParts(kindU, treeStyle, draft.appearance).flatMap((p) => {
      if (p.mirrors) return [];
      const list = workingLevels(draft.appearance?.arrange?.[p.key], levelsAsBuilt(p.key, p.key));
      if (!list.length || list.length >= ARRANGE_LEVELS_MAX) return [];
      const label = partsOf(kindU, treeStyle).find((d) => d.key === p.key)?.label ?? p.key;
      const form = formOf(kindU, p.key, treeStyle);
      return [{ key: p.key, label: `קומת ${label}`, hint: "קומה נוספת מעל האחרונה", ...(form ? { form } : {}), repeats: true, has: false }];
    });
  };
  /** A level added over the top one of part `key` (as the card's "+ קומה"), the part selected and the
   *  new level open in its סידור card. */
  const addLevelFromMenu = (key: PartKey) => {
    const stored = draft.appearance?.arrange?.[key];
    const list = workingLevels(stored, levelsAsBuilt(key, key));
    const id = nextLevelId(list);
    setArrange(key, { ...stored, levels: [...list, { id }] });
    selectPart(key);
    setOpenLevel({ key, id });
    setGroupsOpen((o) => ({ ...o, arrange: true }));
  };
  // ── The starting point (plan 2026-12-16 part shapes 6b, L14, board S5c) ──
  /** The style tile picked while parts were shaped by hand — the question open — or null. */
  const [startPick, setStartPick] = useState<{ to: string | undefined } | null>(null);
  const shapedCount = customisedKeys(kindU, treeStyle, draft.appearance).length;
  // The dialog's list: one build (the row in the new style), once per question and draft, not per render.
  const startParts = useMemo(() => {
    if (!startPick) return [];
    const p = previewOfDraft(hist.present);
    return customisedParts(p, drawnAs(p).kind, startPick.to);
  }, [startPick, hist.present]);
  /** On a kind with parts the style group is "נקודת התחלה", with what was shaped by hand. */
  const startPoint = kindU && partsOf(kindU, treeStyle).length ? startPointSummary(kindU, draft.appearance?.symbolStyle, shapedCount) : undefined;
  /** A style tile: switched at once when nothing was shaped by hand, else the question. */
  const onStyle = (to: string | undefined) => {
    // The tile already picked (or any tile while the picture is off) switches nothing: no question —
    // "להחליף הכל" there would wipe the hand-shaped parts and change no style (PR #62 review). Compared
    // with the STORED style: a candlestick's "אוטומטי" and a chair's "dining" are both undefined.
    if (!shapedCount || to === draft.appearance?.symbolStyle) setAppearance({ symbol: undefined, symbolStyle: to });
    else setStartPick({ to });
  };
  /** Either answer: the style and what is kept, ONE step (Ctrl+Z restores everything). */
  const answerStart = (keep: boolean) => {
    if (!startPick) return;
    const to = startPick.to;
    hist.set((d) => ({ ...d, look: { ...d.look, appearance: startPointLook(previewOfDraft(d), kindU, to, keep, appearanceIn(d)) } }));
    setStartPick(null);
  };
  // ── Part mode ──
  /** Opens part `key` alone, in חזית — from the card's "עריכת הצורה" or a double-click on it in 3D. */
  const enterPartMode = (key: PartKey) => {
    // A ring's section (a vase's rim) takes a tile alone: part mode draws a line from the axis.
    if (drawingPart || !shapeable(key) || takesSection(kindU, key)) return;
    if (partMode === null) viewBeforePart.current = view;
    // The editor's own view stands behind as the room (its canvases hidden, their keys off).
    if (view !== "3d") showView("3d");
    setArmedShape(null);
    setSel([]);
    setPartKey(key);
    setPartMode(key);
    setPartView("front");
    setPartPoint(null);
    if (isStemsKey(key)) openStems(key);
  };
  const leavePartMode = () => {
    setPartMode(null);
    setPartPoint(null);
    if (viewBeforePart.current !== "3d") showView(viewBeforePart.current);
  };
  // The part shown alone: only while it is the part selected, still turned and built as a stack or
  // still an arm built as a run (a build in flight keeps it), and no outline is being drawn.
  const shapingForm = partMode !== null && reshapeable(kindU, partMode) ? formOf(kindU, partMode, treeStyle) : undefined;
  const shapingPart =
    partMode !== null &&
    partMode === shownPart &&
    !drawingPart &&
    ((shapingForm === "turned" && (!pieces || pieces.turnable.has(partMode))) ||
      (shapingForm === "rod" && (!pieces || pieces.rods.has(partMode))) ||
      (shapingForm === "cut" && (!pieces || !!cutViewAt(partMode))) ||
      (shapingForm === "shell" && (!pieces || !!shellViewAt(partMode))))
      ? partMode
      : null;
  // A turned part's outline editor, an arm's line editor (Plan 2 Task 7), or a chair part's cut outline
  // (Plan 4 Task 8) — by the part's kind.
  const shapingTurned = shapingPart !== null && shapingForm === "turned" ? shapingPart : null;
  const shapingRod = shapingPart !== null && shapingForm === "rod" ? shapingPart : null;
  const shapingCut = shapingPart !== null && shapingForm === "cut" ? shapingPart : null;
  const shapingShell = shapingPart !== null && shapingForm === "shell" ? shapingPart : null;
  // The shell's last view as the room built it — a rebuild in flight does not blank the drawing.
  const liveShell = shapingShell ? shellViewAt(shapingShell) : null;
  if (shapingShell && liveShell && (partShell?.key !== shapingShell || partShell.view !== liveShell)) setPartShell({ key: shapingShell, view: liveShell });
  const shapingShellView = shapingShell && partShell?.key === shapingShell ? partShell.view : null;
  const shellForm = shapingShell ? formAt(draft.appearance, shapingShell) : undefined;
  // What is edited: the drawn outline, else its tile's, else the outline as the room built it.
  const shellPoints: RevolvePoint[] = shapingShell && shapingShellView ? (shellProfileOf(kindU, shapingShell, shellForm) ?? shapingShellView.outline).map((q) => ({ ...q })) : [];
  // How it goes round, as the drawing shows it: what is set, else as built — sides and pleats alternatives.
  const shellSides = shapingShell && shapingShellView ? (shellSidesOf(kindU, shapingShell, shellForm) ?? (shellForm?.pleats && shellForm.pleats !== "none" ? 0 : shapingShellView.sides)) : 0;
  const shellPleats = shellSides > 0 ? "none" : (shellForm?.pleats ?? shapingShellView?.pleats ?? "none");
  /** Part mode's shell outline changed: drawn as the part's own (`profile`), every other field kept (its
   *  tile's name too, for the way back). A drag is ONE step ("live" amends, "commit" closes it). */
  const setShellOutline = (points: RevolvePoint[], gesture: PartFormGesture) => {
    const key = shapingShell;
    if (!key) return;
    step(gesture === "set" ? undefined : gesture, (d) => {
      const cur = formAt(d.look.appearance, key);
      return { ...d, look: { ...d.look, appearance: patchForm({ shape: shapeOf(d.look), content: contentOf(d.look), ...d.look.appearance }, key, { ...cur, profile: points }) } };
    });
  };
  // The cut part's last view as the room built it — a rebuild in flight does not blank the drawing.
  const liveCut = shapingCut ? cutViewAt(shapingCut) : null;
  if (shapingCut && liveCut && (partCut?.key !== shapingCut || partCut.view !== liveCut)) setPartCut({ key: shapingCut, view: liveCut });
  const shapingCutView = shapingCut && partCut?.key === shapingCut ? partCut.view : null;
  // The last envelope the room reported for it — a rebuild in flight does not blank the drawing.
  const liveEnvelope = shapingTurned ? pieces?.envelopes.get(shapingTurned) : undefined;
  if (shapingTurned && liveEnvelope) {
    const last = partEnvelope;
    if (!last || last.key !== shapingTurned || last.r !== liveEnvelope.unitR || last.h !== liveEnvelope.h || last.z0 !== liveEnvelope.z0 || last.x !== liveEnvelope.x || last.y !== liveEnvelope.y || last.outline !== liveEnvelope.outline)
      setPartEnvelope({ key: shapingTurned, r: liveEnvelope.unitR, h: liveEnvelope.h, x: liveEnvelope.x, y: liveEnvelope.y, z0: liveEnvelope.z0, outline: liveEnvelope.outline });
  }
  const shapingEnvelope = shapingTurned && partEnvelope?.key === shapingTurned ? partEnvelope : null;
  // What is edited: the part's form, else its outline as the room built it (the recipe's column, not a cylinder).
  const shapingPoints: RevolvePoint[] = shapingTurned ? (turnedProfileOf(kindU, shapingTurned, formAt(draft.appearance, shapingTurned)) ?? shapingEnvelope?.outline ?? CYLINDER.map((q) => ({ ...q }))) : [];
  /** Part mode's outline changed: drawn as the part's own (`profile`, the preset it started from kept);
   *  a drag is ONE step ("live" amends, "commit" closes it), a click or a typed number one set. */
  const setPartOutline = (points: RevolvePoint[], gesture: PartFormGesture) => {
    const key = shapingTurned;
    if (!key) return;
    step(gesture === "set" ? undefined : gesture, (d) => {
      const cur = formAt(d.look.appearance, key);
      return { ...d, look: { ...d.look, appearance: patchForm({ shape: shapeOf(d.look), content: contentOf(d.look), ...d.look.appearance }, key, { ...(cur?.preset ? { preset: cur.preset } : {}), profile: points }) } };
    });
  };
  // ── An arm in part mode: its view as the room built it (the last one, while a rebuild is in flight). ──
  const liveRun = shapingRod ? pieces?.runs.get(shapingRod) : undefined;
  if (shapingRod && liveRun && (partRun?.key !== shapingRod || partRun.view !== liveRun)) setPartRun({ key: shapingRod, view: liveRun });
  const shapingRun = shapingRod && partRun?.key === shapingRod ? partRun.view : null;
  const rodForm = shapingRod ? formFor(draft.appearance, shapingRod) : undefined;
  // What is edited: the arm's drawn line, else its preset's, else its line as the room built it. Entering
  // writes nothing — the first edit writes the line (see setRodPath).
  const shapingPath: RodPath | null = shapingRod && shapingRun ? (rodPathOf(kindU, shapingRod, rodForm) ?? shapingRun.builtPath) : null;
  /** Part mode's arm line changed: written as the arm's own (`path` + `edgeCurves`, copied — a preset's
   *  arrays are shared — the preset let go, so the form reads "משלכם"); its section, thickness and
   *  ornament kept. A drag is ONE step ("live" amends, "commit" closes it), a click or a typed number one set. */
  const setRodPath = (path: RodPath, gesture: PartFormGesture) => {
    const key = shapingRod;
    if (!key) return;
    step(gesture === "set" ? undefined : gesture, (d) => {
      const own: PartForm = { ...formFor(d.look.appearance, key), path: path.points.map((q) => ({ ...q })), edgeCurves: path.curves.map((c) => (c ? { c1: { ...c.c1 }, c2: { ...c.c2 } } : null)) };
      delete own.preset;
      return { ...d, look: { ...d.look, appearance: patchFormFor({ shape: shapeOf(d.look), content: contentOf(d.look), ...d.look.appearance }, key, own) } };
    });
  };
  // The draft a sized arm's end drag began on: its release grows the item from there (R19), once.
  const endDragFrom = useRef<Draft | null>(null);
  /** A SIZED arm's end moved in part mode (ruling R22): it writes the arm's reach and rise. A drag is ONE
   *  step — its live frames write the size alone (no growth on a live frame), its release the size and
   *  the growth it makes from the draft the drag began on (sizedDraft) — and a typed end one set. */
  const setRodEnd = (end: { x: number; z: number }, gesture: PartFormGesture) => {
    const key = shapingRod;
    if (!key) return;
    // A chair's legs: the end writes the splay alone, the foot on the floor (plan 2026-12-16 part shapes 7).
    const splay = fromTopOf(kindU, key);
    if (gesture === "set") return setSize(key, armEndSize(partSizeOf(draft.appearance, kindU, key), end, splay));
    const from = endDragFrom.current ?? hist.present;
    const size = armEndSize(partSizeOf(from.look.appearance, kindU, key), end, splay);
    if (gesture === "live") {
      endDragFrom.current = from;
      hist.amend(withSize(from, key, size));
      return;
    }
    endDragFrom.current = null;
    const out = sizedDraft(from, key, size, { kind: kindU, shadeId: sceneShade ?? undefined, reshape: withShapes });
    hist.amend(out ? out.draft : from);
    hist.commit();
    setGrewNote(out?.words ? { key, words: out.words, state: out.draft } : null);
  };
  // The parts standing on the same axis — drawn faint above and below it.
  const partNeighbours = shapingTurned && shapingEnvelope && pieces
    ? [...pieces.envelopes]
        .filter(([k, e]) => k !== shapingTurned && Math.abs(e.x - shapingEnvelope.x) < 1 && Math.abs(e.y - shapingEnvelope.y) < 1 && formOf(kindU, k, treeStyle) === "turned")
        .map(([k, e]) => ({ label: allRows.find((r) => isPartRow(r, k))?.label ?? k, r: e.r, z0: e.z0 - shapingEnvelope.z0, z1: e.z0 + e.h - shapingEnvelope.z0 }))
    : [];
  // …and a shell's: the turned parts on its axis, from its bottom.
  const shellNeighbours = shapingShell && shapingShellView && pieces
    ? [...pieces.envelopes]
        .filter(([, e]) => Math.abs(e.x - shapingShellView.x) < 1 && Math.abs(e.y - shapingShellView.y) < 1)
        .filter(([k]) => formOf(kindU, k, treeStyle) === "turned")
        .map(([k, e]) => ({ label: allRows.find((r) => isPartRow(r, k))?.label ?? k, r: e.r, z0: e.z0 - shapingShellView.z0, z1: e.z0 + e.h - shapingShellView.z0 }))
    : [];
  // A structured arrangement shown alone (flower library step 4): only while it is the part selected,
  // still structured, and nothing is being drawn.
  const shapingStems = partMode !== null && partMode === shownPart && !drawingPart && stemsOpenable(partMode) ? partMode : null;
  const shapingAny = shapingPart ?? shapingStems;
  // While a level's own form is edited, the banner says which level ("זרועות · קומה 2").
  const shapingLevelNo = shapingPart && levelEdit?.key === shapingPart && pieces
    ? workingLevels(draft.appearance?.arrange?.[shapingPart], pieces.levelsOf(shapingPart, treeStyle)).findIndex((l) => l.id === levelEdit.id) + 1
    : 0;
  const shapingLabel = shapingAny ? `${allRows.find((r) => isPartRow(r, shapingAny))?.label ?? shapingAny}${shapingLevelNo > 0 ? ` · קומה ${shapingLevelNo}` : ""}` : "";
  // Its stems as the room has them now: what was picked and is still there, the line laid, the lines drawn.
  const stemIds = useMemo(() => new Set(arrangedStems?.stems.map((s) => s.id)), [arrangedStems]);
  const stemPicked = stemSel.filter((id) => stemIds.has(id));
  const stemLines = shapingStems && footprint ? stemLinesOf(preview, footprint, shadeTone) : [];
  const stemLine = stemPalette && stemLines.some((l) => l.id === stemPalette) ? stemPalette : (stemLines[0]?.id ?? null);
  /** Part mode's stems changed — a drag ONE step ("live" amends, "commit" closes it), a press or a typed
   *  number one set. The counts and the size follow on save (lib/catalog/flower-structure.ts withStructure). */
  const setStems = (next: FlowerStructure, gesture: StemGesture) =>
    step(gesture === "set" ? undefined : gesture, (d) => ({
      ...d,
      look: { ...d.look, appearance: { shape: shapeOf(d.look), content: contentOf(d.look), ...d.look.appearance, arrangement: arrangementPatch(d.look.appearance?.arrangement, { structure: next }) } },
    }));
  // THE ROOT'S COLOUR is the shade's swatch (written into `variants`) — the shade shown, or the one
  // shade there is; with no shades, the item's fill; on "כל הגוונים" every shade has its own.
  const colourShade = levelShade ?? (liveShades.length === 1 ? liveShades[0] : undefined);
  const fillPatched = (fill: string | undefined) => (d: Draft): Draft => lookPatched({ style: { ...d.look.appearance?.style, fill } })(d);
  /** The root's colour at the level edited written as `colour` — the shade's swatch, or the item's fill
   *  with no shades; null on "כל הגוונים" over several shades, each with its own. */
  const rootColourTo: ((colour: string) => (d: Draft) => Draft) | null = colourShade
    ? (colour) => shadePatched(colourShade.id, colour)
    : liveShades.length
      ? null
      : (colour) => fillPatched(colour);
  const rootColourField = colourShade ? (
    <ColorField
      label={`צבע · ${colourShade.name || "ללא שם"}`}
      value={colourShade.swatch}
      opacity={undefined}
      emptyLabel="ללא - לפי המילוי"
      onChange={(v) => hist.set(shadePatched(colourShade.id, v))}
      onLive={(v) => hist.amend(shadePatched(colourShade.id, v))}
      onCommit={hist.commit}
      onClear={() => hist.set(shadePatched(colourShade.id, undefined))}
    />
  ) : liveShades.length ? (
    <div>
      <span className={fieldLabelClassName}>צבע</span>
      <p className="text-xs leading-relaxed text-muted">לכל גוון צבע משלו - בחרו גוון למעלה</p>
    </div>
  ) : (
    <ColorField
      label="צבע"
      value={draft.appearance?.style?.fill}
      opacity={undefined}
      emptyLabel="לפי הקטגוריה"
      onChange={(v) => hist.set(fillPatched(v))}
      onLive={(v) => hist.amend(fillPatched(v))}
      onCommit={hist.commit}
      onClear={() => hist.set(fillPatched(undefined))}
    />
  );
  /** Over a part's card while a shade is shown: which shade, and the way back to every shade's. */
  const shadeCard = (differs: boolean, reset: (d: Draft) => Draft) => levelShade && <ShadeCard shade={levelShade} differs={differs} onReset={() => hist.set(reset)} />;
  /** A drawn shape's card: its own finish at the level, its old material as the placeholder. */
  const shapeCard = (part: ShapePart) => {
    const old: Finish = isMaterial(part.material) ? { material: part.material } : {};
    const inherited: Finish = treeShade !== null ? { ...shapeFinishAt(part, { shade: null }) } : {};
    fillFrom(inherited, old);
    const differs = treeShade !== null && Object.keys(shapeFinishAt(part, { shade: treeShade })).length > 0;
    const value = shapeFinishAt(part, level);
    const fields: FinishField[] = ["colour", "material", "shine", "pattern"];
    return (
      <>
        {treeShade !== null && <div className="border-t border-border-soft pt-3">{shadeCard(differs, withShapeFinish(part.id, { shade: treeShade }, null))}</div>}
        <FinishCard
          key={`${part.id}|${treeShade ?? ""}`}
          title="גימור"
          value={value}
          inherited={inherited}
          fields={fields}
          tone={part.style?.fill ?? shadeTone}
          inheritLabel={treeShade !== null && Object.keys(shapeFinishAt(part, { shade: null })).length ? "כמו כל הגוונים" : "כמו הפריט"}
          shaded={treeShade !== null}
          open={groupsOpen.finish}
          onToggle={() => setGroupsOpen((o) => ({ ...o, finish: !o.finish }))}
          onChange={(patch, gesture) => step(gesture, withShapeFinish(part.id, level, patch))}
          saved={savedFor(fields)}
          // The level cleared (its old material with it, on "כל הגוונים"), then the saved one: ONE set.
          onApply={(saved) => hist.set((d) => withShapeFinish(part.id, level, saved)(withShapeFinish(part.id, level, null)(d)))}
          onSave={saveFinish}
          onManage={manageFinishes}
        />
      </>
    );
  };

  const toggleSide = (i: number) => setAppearance({ blockedSides: blocked.includes(i) ? blocked.filter((x) => x !== i) : [...blocked, i].sort((a, b) => a - b) });


  // ── Keyboard: ONE handler, ONE subscription ───────────────────────────────────────────────────
  // `onKey` is rebuilt every render (it reads the live state) and parked in a ref; the window listener
  // is added once and calls whatever the ref holds, so it never re-subscribes. Ctrl+Z / Y are
  // `useHistory`'s (physical key, off while drawing) and are not handled here.
  const onKey = (e: KeyboardEvent) => {
    if (confirmDiscard) return; // the "close without saving?" question owns its own Escape
    // A <dialog> opened INSIDE the editor — a picker's ConfirmDialog ("הסרה מהמחרוזת", a drawn stone's
    // bin), the stone dialog — answers its own keys. Its Escape belongs to its close watcher, which a
    // preventDefault here would cancel; and the step back below (the part deselected) would unmount the
    // picker, the question and all (ruling T7-c). The editor's own <dialog> is `ref`.
    const inner = e.target instanceof Element ? e.target.closest("dialog") : null;
    if (inner && inner !== ref.current) return;
    if (e.key === "Escape") {
      // ESCAPE NEVER CLOSES THIS MODAL — it steps back one level, the first that applies: a focused
      // field gives up focus · an open Popover (it takes its own Escape in the capture phase and marks
      // it handled — so does the canvas for a tape put down or a half-drawn outline thrown away) ·
      // drawing: the point selection, then the drawing · an armed tile · the shapes' selection · the
      // selected part, back to the item. The editor closes through its ✕, ביטול or the save alone; a
      // drawing session lost to a reflex Esc is the bug this replaces. preventDefault is what keeps the
      // <dialog>'s close watcher from firing at all: a cancelled `cancel` is honoured only once without
      // user activation, and Esc grants none — so the keydown is where it has to be stopped.
      const handled = e.defaultPrevented;
      e.preventDefault();
      if (handled) return;
      if (isTypingTarget()) {
        // escapeLeavesField leaves a field inside a <dialog> to the dialog's own Escape, which this
        // dialog refuses — so the field is let go here, and the selection stays as it was.
        (document.activeElement as HTMLElement | null)?.blur();
      } else if (drawingPart) {
        if (partEd.selected.length) partEd.setSelected([]);
        else cancelDrawing();
      } else if (shapingStems && stemPicked.length) setStemSel([]);
      else if (shapingAny) leavePartMode();
      else if (armedShape) setArmedShape(null);
      else if (selected.length) setSel([]);
      else if (partKey !== ROOT) setPartKey(ROOT);
      return;
    }
    // Part mode: Delete takes the picked point out (never the first or last — an arm's start is fixed, the
    // part itself never goes); nothing else is a key here.
    // The stems' view answers its own keys, while it has the focus (./editor/stem-view.tsx).
    if (shapingStems) return;
    if (shapingPart) {
      // A cut outline's drawing answers its own keys, and only while it has the focus (./editor/cut-form-view.tsx).
      if (shapingCut) return;
      const n = shapingTurned ? shapingPoints.length : shapingShell ? shellPoints.length : (shapingPath?.points.length ?? 0);
      if (!isTypingTarget() && !(e.ctrlKey || e.metaKey) && (e.key === "Delete" || e.key === "Backspace") && partPoint !== null && partPoint > 0 && partPoint < n - 1) {
        e.preventDefault();
        if (shapingTurned) setPartOutline(removedFormPoint(shapingPoints, partPoint), "set");
        else if (shapingShell) setShellOutline(removedFormPoint(shellPoints, partPoint), "set");
        else if (shapingPath) setRodPath(removedRodPoint(shapingPath, partPoint), "set");
        setPartPoint(null);
      }
      return;
    }
    // The shape keys act on shapes — only where shapes are drawn (תוכנית · חזית · צד), never in 3D, never
    // in a field, and not while an outline is being drawn (its editor owns the keys).
    if (view === "3d" || drawingPart || isTypingTarget()) return;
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
  const keysRef = useRef(onKey);
  useEffect(() => {
    keysRef.current = onKey;
  });
  useEffect(() => {
    const onWindowKey = (e: KeyboardEvent) => keysRef.current(e);
    window.addEventListener("keydown", onWindowKey);
    return () => window.removeEventListener("keydown", onWindowKey);
  }, []);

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
  // The header's size: "⌀45 × 72 ס״מ", "44 × 52 × 92 ס״מ" — the box, then the height.
  const headSize = boxText ? `${iso([boxText.replace("×", " × "), heightCm ? String(heightCm) : ""].filter(Boolean).join(" × "))} ס״מ` : stretch && heightCm ? `גובה ${heightCm} ס״מ` : null;
  const shadeCount = liveShades.length === 1 ? "גוון אחד" : liveShades.length > 1 ? `${liveShades.length} גוונים` : null;
  const subtitle = [category?.label, headSize, shadeCount].filter(Boolean).join(" · ");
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
          ? "הוסיפו חלק מ״+ חלק״ - צורה, או ״ציור חופשי״"
          : side && !selected.length
            ? preview.layer === "ceiling"
              ? "גררו צורה למעלה או למטה כדי לשנות את גובהה בפריט"
              : "גררו צורה למעלה או למטה כדי לשנות את גובהה מהרצפה"
            : seeded && !hist.canUndo && !selected.length
            ? `גודל התחלתי ל${category?.label ?? "פריט"} - הקלידו את המידות האמיתיות בסרגל למטה`
            : null);

  // ── The side panel: the item's shapes, then the selection's (or the item's) groups ─────────────
  const groups: Groups = { open: groupsOpen, toggle: (k) => setGroupsOpen((g) => ({ ...g, [k]: !g[k] })) };
  const g = (k: GroupKey) => group(groups, k);
  const itemGroups = (
    <>
      {!designed && categoryHasSymbol(draft.category) && (
        <FoldRow {...g("picture")} icon={Sparkles} title="ציור" summary={draft.appearance?.symbol === false ? "ללא" : (pictureLabel(preview, previewSymbol) ?? "לפי הקטגוריה")}>
          <PictureFields
            product={draft}
            preview={preview}
            symbol={previewSymbol}
            onChange={setAppearance}
            onStyle={onStyle}
            startPoint={startPoint}
            arms={Number(draft.categoryFields?.arms) || symbolCount(draft, "candlestick")}
            onArms={(arms) => hist.set((d) => ({ ...d, look: { ...d.look, categoryFields: { ...d.look.categoryFields, arms } } }))}
            onEditInView={() => {
              if (shapes[0]) setSel([shapes[0].id]);
              showView("front");
            }}
            onEditStems={arrangedStems ? () => enterPartMode(STEMS_PIECE) : undefined}
            onProfile={
              shapes[0] && (shapes[0].shape === "circle" || shapes[0].shape === "ellipse") && !shapes[0].hollow
                ? (revolve) => editShapes((list) => list.map((s, i) => (i === 0 ? { ...s, revolve } : s)))
                : undefined
            }
          />
        </FoldRow>
      )}
      {designed ? extrasCard(ROOT) : partCard(ROOT)}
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
              ? "הצדדים המקווקווים חסומים - הכסאות עוברים לצדדים הפתוחים. לחיצה על צד פותחת אותו שוב."
              : "לחצו על צד כדי שלא יוצבו בו כסאות - שולחן ראש, שולחן צמוד לקיר."}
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
              hint={draft.category === "rugs" ? "פס צבעוני לאורך שולי השטיח, בתוך הקצה." : draft.category === KANT_CATEGORY ? "פס צבעוני בתחתית הקאנט." : "פס צבעוני לאורך שולי המפה."}
            />
            {draft.appearance?.border && <BorderFields border={draft.appearance.border} category={draft.category} onChange={(border) => setAppearance({ border })} idPrefix="a-border" />}
          </div>
        </FoldRow>
      )}
      {/* The PLAN look: fill and line on the plan and the card. What the item is built in — its
          colour (the shade's swatch), material, shine, pattern — is the "גימור" card above. */}
      <FoldRow {...g("look")} icon={Paintbrush} title="מראה על התוכנית" summary={<PaintSummary style={draft.appearance?.style} empty="ברירת מחדל" />}>
        {/* A designed item's shade colours the plan alone: its parts have colours of their own. */}
        {designed && liveShades.length > 0 && <div className="mb-3">{rootColourField}</div>}
        <StyleFields
          style={draft.appearance?.style}
          onChange={(style) => setAppearance({ style })}
          onLiveChange={(style) => setAppearanceLive({ style })}
          onCommit={hist.commit}
          strokeWidthDefault={2}
          fillLabel={liveShades.length ? "מילוי - לגוון בלי צבע" : "מילוי"}
        />
        <Note>
          {liveShades.length
            ? "על התוכנית הפריט מצויר בצבע הגוון; המילוי - לגוון שאין לו צבע. צבע לצורה אחת בלבד - בחרו אותה בעץ החלקים."
            : "המילוי צובע את הפריט על התוכנית. צבע לצורה אחת בלבד - בחרו אותה בעץ החלקים."}
        </Note>
      </FoldRow>
      {/* A chair's cushion, seat height, seat, skirt, legs and pattern (lib/catalog/chair.ts). */}
      {!designed && previewSymbol === "chair" && draft.appearance?.symbol !== false && (
        <FoldRow {...g("chair")} icon={Armchair} title="כיסא" summary={chairSummary(draft.appearance)}>
          <ChairFields appearance={draft.appearance} onChange={setAppearance} />
        </FoldRow>
      )}
      {/* A lamp's construction (lib/catalog/lamp.ts): sides, fringe, trim, pleats, heads, wall, totem. */}
      {!designed && (previewSymbol === "lamp" || (previewSymbol === "chandelier" && (drawStyleOf(preview) === "pendants" || drawStyleOf(preview) === "drums"))) && draft.appearance?.symbol !== false && (
        <FoldRow {...g("lamp")} icon={Sparkles} title={previewSymbol === "lamp" ? "מנורה" : "האהיל"} summary={lampSummary(draft.appearance)}>
          <LampFields appearance={draft.appearance} onChange={setAppearance} pendant={previewSymbol !== "lamp"} sidesOnly={previewSymbol === "chandelier" && drawStyleOf(preview) === "drums"} />
        </FoldRow>
      )}
    </>
  );
  // ── The parts column: the tree — the item, its parts, its shapes ────────────────────────────
  const tree = stretch ? (
    <>
      <PartsTree rows={treeRows} selection={selection} open={treeOpen} onToggle={toggleFold} onSelect={onTreeSelect} />
      <p className="mx-1 mt-2 text-xs leading-relaxed text-muted">{`${category?.label ?? "פריטים אלה"} נמדדים על התוכנית - אין להם צורות.`}</p>
    </>
  ) : (
    <>
      <PartsTree rows={treeRows} selection={selection} open={treeOpen} onToggle={toggleFold} onSelect={onTreeSelect} />
      {!designed && shapes.length <= 1 && <p className="mx-1 mt-2 text-xs leading-relaxed text-muted">הוסיפו חלקים כדי לבנות פריט מכמה צורות - עמודים, מדף, במה.</p>}
    </>
  );

  // ── The part panel: the selection's groups, or the item's ─────────────────────────────────────
  const panel = (
    <>
      {drawingPart ? <PanelGroupsHeader title="ציור צורה" /> : <PartHeader title={crumb.title} sub={crumb.sub} />}
      {/* A design made of parts by an AI app: what is changed here, and what only the AI changes, with
          the way back to Eve's own picture. */}
      {!drawingPart && designed && !one && shownPart === ROOT && (
        <div className="mx-4 mb-4 rounded-[12px] bg-canvas p-3 text-xs leading-relaxed text-ink-soft">
          <p>התלת־ממד של הפריט נבנה דרך חיבור ה־AI. בחרו חלק ברשימה או בדגם כדי לשנות את הצבע, החומר, הברק והדוגמה שלו, את המידות והמקום שלו, ולהוסיף לו קונטור, פרנזים או קפלים. ״+ חלק״ מוסיף גוף פשוט. צורה אחרת לחלק - דרך אפליקציית ה־AI.</p>
          <button type="button" onClick={dropDesign} className="mt-2 font-semibold text-accent-deep underline underline-offset-2">
            חזרה לציור של Eve
          </button>
        </div>
      )}
      {drawingPart ? (
        <p className="px-4 pb-4 text-xs leading-relaxed text-muted">לחצו על הקנבס נקודה אחר נקודה. לחיצה על הנקודה הראשונה או Enter - סגירת הצורה; ״סיום כקווים״ - בלי לסגור.</p>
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
          finish={designed ? undefined : shapeCard(one)}
          onSaveToLibrary={saveShape(one)}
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
            if (designed || previewSymbol === "bar") return true;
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
        <p className="px-4 pb-4 text-xs leading-relaxed text-muted">בחרו צורה אחת כדי לערוך את המאפיינים שלה. יישור, היפוך, שכפול ומחיקה - בסרגל שבתחתית הקנבס.</p>
      ) : (
        <>
          {shadeCard(treeShade !== null && differsInShade(draft.appearance, shownPart, treeShade), withPartFinish(shownPart, level, null))}
          {shownPart !== ROOT && designed ? (
            <>
              {designSizeCard(shownPart)}
              {extrasCard(shownPart)}
              {partCard(shownPart)}
              {removeDesignPart(shownPart)}
            </>
          ) : shownPart !== ROOT ? (
            <>
              {allRows.find((r) => isPartRow(r, shownPart))?.absent && <p className="px-4 pb-3 text-xs leading-relaxed text-muted">החלק לא נבנה בעיצוב הזה</p>}
              {isStemsKey(shownPart) ? (
                stemsCard(shownPart)
              ) : (
                <>
                  {formCard(shownPart)}
                  {sizeCard(shownPart)}
                  {arrangeCard(shownPart)}
                  {partCard(shownPart)}
                  {canRemove && (
                    <div className="px-4 py-3">
                      {/* Outlined, not alert: one undoable step, so no confirmation — the red danger
                          style stays for removals that go through ConfirmDialog (PR #62 review). */}
                      <Button type="button" variant="outline" size="sm" onClick={removeShownPart}>
                        <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                        הסרת החלק
                      </Button>
                    </div>
                  )}
                </>
              )}
            </>
          ) : (
            itemGroups
          )}
        </>
      )}
    </>
  );

  // ── The view: the tabs, the room, the plan, the front and side, the quick bar ──────────────────
  const viewArea = (
    <>
      {/* Why something was refused (an outline that crosses itself), for a moment, over the canvas —
          the studio's own hint line — or what to do on an empty canvas. Not over the room. */}
      <div className="pointer-events-none absolute inset-x-0 top-[68px] z-30 flex justify-center" aria-live="polite">
        {canvasHint && (view !== "3d" || hint) && <span className="max-w-[70%] rounded-pill bg-ink/85 px-4 py-2 text-center text-[13px] text-canvas">{canvasHint}</span>}
      </div>
      {stretch ? (
        <div className="flex h-full flex-col items-center justify-center gap-4 p-8 pb-24">
          <AppearancePreview product={preview} className="max-h-[70%] w-full max-w-md" />
          <p className="text-center text-xs text-muted">{`${category?.label ?? "פריטים אלה"} נמדדים על התוכנית - הגודל נקבע כשמותחים אותם באירוע.`}</p>
          {/* A curtain's style (SYMBOL_STYLES.curtain, spec 2026-11-07 §6.5) — the plan and the 3D
              only; the quote bills its length whatever it is. */}
          {draft.category === "curtains" && (
            <div className="w-full max-w-md">
              <CurtainStyleTiles value={curtainStyleOf(preview)} tone={shadeTone} onPick={(symbolStyle) => setAppearance({ symbolStyle })} labelClassName={fieldLabelClassName} />
            </div>
          )}
        </div>
      ) : (
        <>
          <div className={"absolute inset-0" + (view === "plan" ? "" : " invisible pointer-events-none")} aria-hidden={view !== "plan"}>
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
              shadeId={shownShade?.id}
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
                        onCancelDraw: clearDrawing,
                        onRemoveLastVertex: partEd.removeLastVertex,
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
          {/* The item in a room of its own, filling the view — the shade shown. Hidden, never
              unmounted, once visited. */}
          {sceneMounted && (
            <ItemSceneView
              subject={sceneShapes.length ? { key: itemSceneKey(scenePreview) + "|" + (sceneShade ?? ""), build: () => itemScene(scenePreview, sceneShade ?? undefined, { seams: true }) } : null}
              highlight={highlight}
              onPick={pickInScene}
              onOpen={openInScene}
              onPieces={setPieces}
              hidden={shapingAny ? partView !== "3d" : view !== "3d"}
              studioFirst={opensInStudio(scenePreview)}
              emptyText="אין עדיין צורה להציג"
            />
          )}
          {/* The view tabs — the plan's strip is at the top END, so these take the START. Not while a
              shape is being drawn: the drawing is its view's. */}
          {!drawingPart && !shapingAny && <ViewTabs view={view} onChange={showView} roomShown={roomShown} onRoomShown={setRoomShown} />}
          {/* PART MODE: the part alone over the view, and its strip in place of the tabs. */}
          {shapingTurned && partView === "front" && shapingEnvelope && (
            <PartFormView title={shapingLabel} points={shapingPoints} envelope={shapingEnvelope} neighbours={partNeighbours} picked={partPoint} onPicked={setPartPoint} onChange={setPartOutline} inset={pieces?.insetOf(shapingTurned)} />
          )}
          {shapingShell && partView === "front" && shapingShellView && (
            <PartFormView
              title={shapingLabel}
              points={shellPoints}
              envelope={{ r: shapingShellView.unitR, h: shapingShellView.z1 - shapingShellView.z0 }}
              neighbours={shellNeighbours}
              picked={partPoint}
              onPicked={setPartPoint}
              onChange={setShellOutline}
              inset={pieces?.insetOf(shapingShell)}
              ribs={shellRibs(shellSides, shellPleats)}
              figure={
                <ShellTopFigure
                  sides={shellSides}
                  pleats={shellPleats}
                  wallShare={(shellForm?.wallMm ?? shapingShellView.wallMm) / Math.max(1, shapingShellView.r)}
                  topOpen={shellForm?.topOpen ?? shapingShellView.topOpen}
                />
              }
            />
          )}
          {shapingRod && partView === "front" && shapingRun && shapingPath && (
            <RodFormView
              title={shapingLabel}
              path={shapingPath}
              view={shapingRun}
              thickMm={rodForm?.thickMm ?? [shapingRun.thickMm, shapingRun.thickMm]}
              labelOf={partLabelOf}
              picked={partPoint}
              onPicked={setPartPoint}
              onChange={setRodPath}
              // Drawn as sized only where the style takes a reach (a crystal chandelier's arms take none, R23).
              size={sizeFieldsOf(kindU, shapingRod, treeStyle).length ? partSizeOf(draft.appearance, kindU, shapingRod) : undefined}
              splay={fromTopOf(kindU, shapingRod)}
              onSize={setRodEnd}
              inset={pieces?.insetOf(shapingRod)}
            />
          )}
          {shapingCut && partView === "front" && shapingCutView && (
            <CutFormView
              title={shapingLabel}
              kind={kindU}
              partKey={shapingCut}
              form={formAt(draft.appearance, shapingCut)}
              view={shapingCutView}
              opening={holeOf(shapingCut)}
              onOpening={pickHole(shapingCut)}
              onChange={(next, gesture) => setCut(shapingCut, next, gesture === "set" ? undefined : gesture)}
              onRefused={showHint}
              inset={pieces?.insetOf(shapingCut)}
            />
          )}
          {shapingStems && partView === "front" && arrangedStems && (
            <StemView
              structure={arrangedStems}
              lines={stemLines}
              selected={stemPicked}
              onSelected={setStemSel}
              palette={stemLine}
              onPalette={setStemPalette}
              onChange={setStems}
              onRefused={showHint}
              tool={stemTool}
              onTool={setStemTool}
            />
          )}
          {shapingAny && (
            <PartModeBanner
              title={shapingLabel}
              kind={shapingStems ? "stems" : shapingRod ? "rod" : shapingCut ? "cut" : shapingShell ? "shell" : "turned"}
              drawn={shapingStems ? "שרטוט" : shapingCutView?.view === "top" ? "מלמעלה" : undefined}
              view={partView}
              onView={setPartView}
              onBack={leavePartMode}
            />
          )}
        </>
      )}

      {/* The QUICK bar at the view's foot follows the selection: the shape being drawn, one shape
          (which shape, its size, its turn), several (align, order), or — with nothing selected — the
          item itself: the first shape's size and the item's height, the same numbers as the form.
          Everything else about a selection is in the part panel. */}
      <div className="pointer-events-none absolute inset-x-4 bottom-4 z-20 flex justify-center">
        <div className="pointer-events-auto max-w-full">
          {shapingStems && partView === "front" ? (
            <span className="rounded-pill border border-border bg-inset px-3 py-1.5 text-[13px] text-ink-soft">{STEM_TOOL_HINT[stemTool]}</span>
          ) : (shapingTurned || shapingShell) && partView === "front" ? (
            <span className="rounded-pill border border-border bg-inset px-3 py-1.5 text-[13px] text-ink-soft">לחיצה על הקו מוסיפה נקודה · גרירה מזיזה · Delete מוחק</span>
          ) : shapingCut && partView === "front" ? (
            <span className="rounded-pill border border-border bg-inset px-3 py-1.5 text-[13px] text-ink-soft">לחיצה כפולה בתוך הצורה פותחת פתח</span>
          ) : shapingRod && partView === "front" ? (
            <span className="rounded-pill border border-border bg-inset px-3 py-1.5 text-[13px] text-ink-soft">לחיצה על הקו מוסיפה נקודה · גרירה מזיזה · גרירת ידית מעקלת · Alt - פינה חדה · Delete מוחק</span>
          ) : drawingPart ? (
            <DrawingBar ed={partEd} isNew={drawingPart.isNew} onCancel={cancelDrawing} onFinish={finishDrawing} join={drawingPart.plane !== "front" ? ed.drawJoin : null} />
          ) : view === "3d" && selection.kind === "part" ? (
            <SceneQuickBar label={allRows.find((r) => r.key === selection.key && r.kind !== "shapes" && r.kind !== "shape")?.label ?? crumb.title} words={finishWords(designedAt(selection.key)?.shown ?? resolveFinish(draft.appearance, treeKind ?? undefined, selection.key, sceneShade ?? undefined, treeStyle))} />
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
              onRedraw={() => {
                if (view === "3d") showView("plan");
                startDrawing(one);
              }}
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
                      <QuickNumber
                        min={MIN_SIZE_CM}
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
    </>
  );

  return (
    // `close`/`cancel` don't bubble in the DOM, but React dispatches them up the FIBER tree anyway —
    // and this modal is rendered INSIDE the product drawer's <dialog>. Without stopPropagation, saving
    // or cancelling ran the drawer's onClose too: the drawer shut and the item being added was thrown
    // away, shape and all.
    <dialog
      ref={ref}
      aria-label={draft.name.trim() || "פריט חדש"}
      onClose={stopThenClose}
      onCancel={refuseCancel}
      // The drawer under it is a <form>: Enter in a field here (a colour's code) would submit THAT — the
      // drawer saved and shut, with everything done in this editor thrown away.
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target instanceof HTMLInputElement) e.preventDefault();
      }}
      className="modal m-auto h-[min(852px,94vh)] max-h-none w-[min(1392px,96vw)] max-w-none overflow-hidden rounded-[22px] border border-border bg-surface p-0 text-ink shadow-floating"
    >
      <EditorShell
        icon={CategoryIcon}
        title={draft.name.trim() || "פריט חדש"}
        subtitle={subtitle}
        switcher={<ShadeSwitcher shades={liveShades} value={shadeId} differs={differs} onChange={setShadeId} />}
        onClose={requestClose}
        tree={tree}
        addPart={
          stretch
            ? undefined
            : designed
              ? (close) => (
                  <AddModelPart
                    hung={hung}
                    onAdd={(kind) => {
                      addDesignPart(kind);
                      close();
                    }}
                  />
                )
              : (close) => (
                <AddPartMenu
                  draft={hist.present}
                  kind={kindU}
                  style={treeStyle}
                  noun={kindU && KIND_NOUN[kindU]}
                  levels={levelChoices()}
                  onAdd={(key) => {
                    addPartFromMenu(key);
                    close();
                  }}
                  onAddLevel={(key) => {
                    addLevelFromMenu(key);
                    close();
                  }}
                  // Not offered while a shape is being drawn: a pick would wait for the drawing (addSavedShape).
                  saved={drawingPart ? undefined : savedShapes}
                  onAddSaved={(id) => {
                    addSavedShape(id);
                    close();
                  }}
                  onManageSaved={() => {
                    setManaging({ kind: "shape" });
                    close();
                  }}
                  tiles={
                    <AddPartTiles
                      armed={armedShape}
                      drawing={!!drawingPart?.isNew}
                      onArm={(s) => {
                        armFromTiles(s);
                        if (s) close();
                      }}
                      onDraw={() => {
                        drawFromTiles();
                        close();
                      }}
                      view={view}
                    />
                  }
                />
              )
        }
        view={viewArea}
        panel={panel}
        onSave={save}
        saveDisabled={missing}
        onCancel={requestClose}
        status={
          missing ? (
            <span className="text-[13px] text-alert-ink">יש להוסיף לפחות צורה אחת.</span>
          ) : (
            <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5">
              {levelShade && <span className="text-[13px] font-semibold text-accent-deep">{shadeStatus(levelShade.name, diffCount(draft.appearance, shapes, levelShade.id))}</span>}
              {sizeText && <span className="nums text-[13px] text-ink-soft">{`${sizeText} · יעודכן בטופס בשמירה`}</span>}
            </span>
          )
        }
      />
      <StartPointDialog
        open={!!startPick}
        kind={kindU}
        to={startPick ? styleLabel(kindU, startPick.to) : ""}
        parts={startParts}
        onKeep={() => answerStart(true)}
        onReplace={() => answerStart(false)}
        onClose={() => setStartPick(null)}
      />
      {managing && (
        <LibraryManageDialog
          kind={managing.kind}
          family={managing.family}
          items={library.items}
          onRename={library.rename}
          onDelete={library.remove}
          onClose={() => setManaging(null)}
        />
      )}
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
    </dialog>
  );
}

/** The footer's line in a shade: "גוון ״שמנת״: 2 חלקים שונים מכל הגוונים". */
function shadeStatus(name: string, n: number): string {
  const shade = `גוון ״${name || "ללא שם"}״`;
  return n === 0 ? `${shade}: כמו כל הגוונים` : `${shade}: ${n === 1 ? "חלק אחד שונה" : `${n} חלקים שונים`} מכל הגוונים`;
}

/** The 3D view's quick bar: the part selected and what it is finished in ("קטיפה · סאטן · פסים"). */
function SceneQuickBar({ label, words }: { label: string; words: string }) {
  return (
    <div className="flex items-center gap-3 rounded-md border border-border bg-surface px-4 py-2.5 shadow-lifted">
      <span className="text-sm font-bold text-ink">{label}</span>
      {words && (
        <>
          <span aria-hidden className="h-4 w-px bg-border" />
          <span className="text-[13px] text-muted">{words}</span>
        </>
      )}
    </div>
  );
}

/** What a preview is drawn as — its picture's kind (none when the picture is off) and style — read off the
 *  product alone, for a memo that hangs on the draft. */
function drawnAs(p: Product): { kind: SymbolKind | undefined; style: string | undefined } {
  return { kind: p.appearance?.symbol === false ? undefined : (symbolOf(p, resolveFootprint(p)) ?? undefined), style: drawStyleOf(p) };
}

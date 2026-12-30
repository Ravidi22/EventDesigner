"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { amend, dispatch, initHistory, type Action, type History, type RetypedTable } from "@/lib/design-document/actions";
import { designWrites } from "@/lib/studio/colour-writes";
import { sketchEdits } from "@/lib/studio/sketch-history";
import { prunePerches } from "@/lib/design-document/perch";
import { keepTouching, typedWidth } from "@/lib/design-document/edge-touch";
import { deleteSketchTemplate, fetchSketchTemplateContent, fetchSketchTemplates, saveSketchTemplate, setSketchPhoto } from "@/lib/studio/sketch-actions";
import { uploadFile } from "@/lib/files/upload";
import type { SketchTemplateSummary } from "@/lib/studio/sketches";
import type { BenchSide, BenchSpec, ChairRows, DesignDocumentContent, DesignTable, PlaceSetting, Placement, PlacementSpread, Point as DocPoint, RugPrint, StageBuild, StageEdgeKind, StagePiece, StageStair, StageTemplate } from "@/lib/design-document/types";
import { NEW_BLOCK, chairRowsCount, chairRowsLayout, chairRowsMove, cleanRows } from "@/lib/design-document/chair-rows";
import { carriedRowsOf, rowsTool, rowsToolId } from "@/lib/studio/drag-payload";
import { emptyDocument } from "@/lib/design-document/types";
import { wantsLayout, withLayout } from "@/lib/venues/venue-table";
import { EMPTY_PLAN, eventPlan, type EventPlan } from "@/lib/events/plan";
import { useEventWorkspace } from "@/lib/events/use-workspace";
import { saveDocument } from "@/lib/studio/actions";
import { SaveQueue, type SaveState } from "@/lib/studio/save-queue";
import { DEFAULT_SCENE_PREVIEW, loadScenePreview, loadScratch, saveScenePreview, saveScratch, type ScenePreviewPrefs } from "@/lib/studio/storage";
import { fromLocalFrame, toLocalFrame } from "@/lib/studio/geometry";
import { ALL_PLANES_VISIBLE, PLANES, type Plane } from "@/lib/studio/planes";
import type { Point } from "@/lib/studio/hall";
import { pointInPolygon } from "@/lib/venues/faces";
import { lies, benchOf, coverOn, deckOf, defaultVariantId, firstVariantId, primeEventShades, resolve, shadesOf } from "@/lib/studio/catalog-resolver";
import { BENCH_TABLE_DEPTH_MM, benchIsNumbered, benchSideRows, benchSpecOf, patchBenchSide, sofaFacingTable, standaloneBench, type BenchFrame } from "@/lib/design-document/bench";
import { seatLookups } from "@/lib/studio/catalog-resolver";
import { reservePlaces, seatCount } from "@/lib/design-document/seat-count";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useSeated } from "@/components/seating/use-seated";
import { removalNote, removalQuestion, seatingUnits } from "@/lib/seating/units";
import { productById } from "@/lib/catalog/storage";
import type { Composition, Product, SaveProductOptions } from "@/lib/catalog/types";
import { productCopy } from "@/lib/catalog/product-copy";
import { useCatalog } from "@/lib/catalog/use-catalog";
import { CATEGORIES, CATEGORY_BY_ID, DESIGN_PASS_GROUPS, anchorOf, categoryInPass, isRunner, isSettingPiece, passGroups, placesOnce, type CategoryGroupId } from "@/lib/catalog/categories";
import { builtInRug } from "@/lib/catalog/built-in";
import { doorOpenings, nearestWall } from "@/lib/studio/anchor";
import { hiredInPlace } from "@/lib/venues/curtain";
import { isLedStrip, ledDropRail, ledRunRail, ledSideCandidates } from "@/lib/venues/led";
import { curtainDrop, defaultRailHeight, isRailed, isRodRow, nearestBareRod, nearestSideRail, railOf, rodAt, rodDropLength, rodWithThick, sideCandidates, withNewRodHeight, type Rail } from "@/lib/studio/rail";
import { defaultClothHeight, endHeightAt, isCeilingClothCategory, newCanopy, newRun, newSail, newSwag, redrawnCloth, SAIL_MAX_TIES, starRedrawn, snapTie, tieCandidates } from "@/lib/studio/ceiling-cloth";
import { roofHeightAt, sketchPergolas } from "@/lib/venues/roofs";
import { STAGE_SETTLE_MS, useSettled } from "./use-settled";
import {
  DEFAULT_NUMBERING,
  expandToGroups,
  groupSeated,
  groupSeats,
  numberedUnits,
  membersOf,
  nextTableNumber,
  orderedNumbering,
  refitBlock,
  reserveLabels,
  soleGroupId,
  spreadSeated,
  tableLabel,
  tableNumber,
  spreadSeats,
  type NumberingOptions,
} from "@/lib/design-document/groups";
import { compositeMembers, partsKey, placedComposite, soleCompositeId, tagComposite, taggedOf, touchesComposite } from "@/lib/design-document/composites";
import { arrangedFeature, arrangedStructure, isFeatureMoved, isFeatureRemoved, removedFeatures } from "@/lib/design-document/features";
import { FEATURE_KIND_LABEL, featureMovable } from "@/lib/venues/structure";
import { ALIGN_LABEL, alignedCentres, alignGuide, alignUnits, needsThree, type AlignOp } from "@/lib/studio/align";
import { mirrorFlips, type MirrorAxis, type MirrorSubject } from "@/lib/design-document/mirror";
import { axisGap, clearanceIssues, distributedCentres, footprintPolygons, placeAtGap, polysGap, spacedCentres, spreadAxis, type CentredBox } from "@/lib/studio/proximity";
import { defaultFront, lengthSnapper, polygonsOverlap, resizeRect, signedArea, type DeckType } from "@/lib/studio/stage-fill";
import type { PieceInfo } from "@/lib/studio/stage-rim";
import {
  carryLevels,
  carryPieces,
  scaleStage,
  stageIsRound,
  deckTypeOf,
  layStage,
  railingRuns,
  rectOutline,
  skirtMm,
  autoRisers,
  stairStepOf,
  stageDecksInRoom,
  stageMissingInRoom,
  pieceProduct,
  stageFromArea,
  stageHeight,
  stageOutlineInRoom,
  stageRect,
  stairFits,
  stairShape,
  stageHolesInRoom,
  toRoom,
  toStageFrame,
  mergeStages,
  mergeTouching,
  benchInRoom,
  edgeGaps,
  edgeItemShape,
  edgeKind,
  fillGaps,
  itemAt,
  rehomeEdgeItems,
  tidyEdgeItems,
  stageAreaMm2,
  stageCorners,
  besideNeighbours,
  stageFromPiece,
  trimSeams,
  stickTogether,
  type EdgeRun,
  type StagePlacement,
} from "@/lib/design-document/stage";
import { deleteStageTemplate, fetchStageRules, fetchStageTemplates, saveStageTemplate } from "@/lib/settings/actions";
import { TableDesignsPanel, type WearMode } from "./table-designs-panel";
import { cleanOutline, type AreaShape as DrawShape } from "@/lib/studio/stage-draw";
import { MIN_EDGE_ITEM_MM, separateEdgeItems, isRoundPiece, isShapedPiece, pieceOutline, placeEdgeItem, plainRect, pushTogether, settleEdgeItems, shapedRect, shareSide, stageBox, stageShapeOf, stageSide, type Frame } from "@/lib/design-document/stage";

/** The room as a frame: what a stage's pieces are carried into to stand in room coordinates
 *  (the fill tool keeps its hand-placed decks there, see StageFillState.pieces). */
const ROOM_FRAME: Frame = { position: { x: 0, y: 0 }, rotation: 0 };
/** What the fill tool's layout is laid FROM — a change to any of these lays it afresh. */
const FILL_LAID_FROM = ["polygon", "front", "smooth", "chosen", "exceed", "roundedMm", "roundedAt", "bowMm", "pieces"] as const satisfies readonly (keyof Extract<StageFillState, { phase: "pick" }>)[];
import { DrawHint, StageDrawBar, StageFillPanel, sameDeckRef, type DeckAction, type DeckRef, type PickedDeck, type StageFillPanelProps, type StageFillState } from "./stage-fill-panel";
import { growStage } from "@/lib/studio/stage-grow";
import { EDGE_KIND_LABEL } from "./inspector";
import { boundsOf, deckBox, snapDeck } from "@/lib/studio/deck-move";
import { heldPieces, keepDeckPick } from "@/lib/studio/deck-move";
import { crossesWalls, wallPolylines } from "@/lib/studio/wall-clip";
import { WALL_HUG_MM } from "@/lib/design-document/stage";
import { catalogBox, clampSize, footprintBounds, resizeAxes, resizeSpecOf, sizedFootprint } from "@/lib/studio/footprint";
import { catalogTableHeightMm, hasOwnHeight, hasOwnTableHeight, ownHeightOf, ownMeasureActions, ownSizeOf, placedHeightMm, tableHeightEdit, tableHeightMm } from "@/lib/design-document/placed-size";
import { KANT_LOOK, chipBox, dressBlockOf, dressingSpots, holdSpreadsWhile, kantRunIn, spotsHeldWhileLive, spreadEdgeMaxCm, spreadEpoch, subscribeSpreadEpoch, onePerPlacement, tableBlock, tableBox, tableFootprint, tableHold, tableUnder } from "@/components/footprint-shape";
import { DEFAULT_GROUP, SPREAD_LABEL, SPREAD_MAX } from "@/lib/design-document/scatter";
import { carryKantPick, kantBandDelete } from "@/lib/design-document/block-kant";
import { arrange, clampToTable, fromTableFrame, spineOf, toTableFrame, type ArrangeKind, type TableBox } from "@/lib/design-document/dressing";
import { alongRuns, runsParam, spanAlong } from "@/lib/studio/spine";
import { blockTableBox } from "@/lib/design-document/block";
import { isVessel, takesVessel, vesselOf } from "@/lib/catalog/vessel";
import { hungCopy, relativeSpot, type HeightWave, type OverFrame } from "@/lib/studio/hang-over";
import { setOnly, setOnlyHint } from "@/lib/studio/table-apply";
import { tableLine } from "@/lib/studio/table-patterns";
import { DressingBar, type SpreadAction } from "./dressing-bar";
import { ApplyTablesButton, ApplyTablesDialog, applyButtonLabel, type ApplyWhat, type PatternGroup } from "./apply-tables-dialog";
import { carriedDressing, coverOf, isBlock, landOn, memberAt, patternUnits, tableFrame, unitOf, unitPlaces, unitsOf, type DressUnit } from "./dressing-units";
import { clearanceSubjects, itemGeometry, type ItemGeometry } from "./plan-geometry";
import { adoptHung, hangCentreOf, hangPointOf, hangTargetsOf, positionHungAt, tableUnderHang } from "./hang-targets";
import { COVERABLE_FEATURES, adoptCovers, featureName, layCover, primeCovers } from "@/lib/studio/cover";
import { ellipseOutline, type RugForm } from "@/lib/studio/rug-shape";
import { AREA_MIX_CATEGORY, isAreaMix } from "@/lib/catalog/area-mix";
import { starterMix } from "@/lib/catalog/starter-mix";
import { areaEditProblem, penShape, shapeMm2, shapeRing, type AreaShape as FlowerAreaShape } from "@/lib/studio/flower-area-shape";
import { areaSizeWords } from "@/lib/studio/flower-area";
import { FLOWER_AREAS_OPEN, type FlowerDensity } from "@/lib/design-document/flower-area";
import { areaPanelOf } from "./area-panel";
import { Ban } from "lucide-react";
import { CLEAR_REASON_LABEL, clearReasonOf } from "@/lib/venues/clear-area";
import { keepOutBreaches, meantAreas } from "@/lib/studio/keep-out";
import { AreaDrawBar, AreaMixBar, ClearDrawBar } from "./area-draw-bar";
import { type AreaSurface, areaToolRefusal, closedShape, fillWaiting, mixForNewArea } from "@/lib/studio/flower-area-tool";
import { holdLeaving } from "@/lib/ui/leave-guard";
import { newPrint } from "@/lib/studio/rug-print";
import { pictureAspect } from "@/lib/files/picture-aspect";
import { featureFootprint, type StructureFeature } from "@/lib/venues/structure";
import { Frame as RugIcon, Plus } from "lucide-react";
import { centreOver, hangHeightOf } from "@/lib/studio/hang";
import { autoStack, floorStack, isStackable, landOnTop, restackTo, type StackBox, type StackEntry, type StackKind, type StackRef } from "@/lib/design-document/stacking";
import { clipCount, copyBlocked, copySelection, heldClip, heldClipWasCut, holdClip, nextPasteStep, pasteInto, pasteOffset, type Clip } from "@/lib/studio/clipboard";
import { arrowDelta, arrowsOwnedByControl } from "@/lib/studio/nudge";
import { carryChair, chairNameOf, chairTravels, defaultChair, patternChair } from "@/lib/catalog/chairs";
import { carrySetting, changedFromSet, cleanSetting, nearestSeat, PRESET_LABEL, SETTING_PRESETS, settingName, unitSetting, wornFrom } from "@/lib/design-document/place-setting";
import { addPiece, laidPreset, movePiece, patchPiece, removePiece, retarget, seatDelta } from "@/lib/studio/setting-edit";
import type { PlaceSettingPanel } from "./place-setting-group";
import { escapeLeavesField, hasTextSelection, isShortcut, isTypingTarget, keyIsDialogs } from "@/lib/keyboard";
import { SheetDock } from "@/components/panel-sheet";
import { CatalogRail, studioSheets } from "./catalog-rail";
import { KANT_CATEGORY, kantSidePoints, sideCount } from "@/lib/catalog/kant";
import { HintPill, HintRow, SavePill, ViewCluster } from "@/components/canvas-chrome";
import { isTouch, useTouch } from "@/lib/ui/use-touch";
import { Menu } from "@/components/menu";
import { ProductDrawer, blankProduct } from "../catalog/product-drawer";
import { clipOf, compositeShell, fromSelection, isTableSet, settingRow } from "@/lib/catalog/composition";
import { Inspector, type BenchPanel, type BenchPatch, type BenchSidePatch, type EdgeKindId, type HeightPanel, type InspectorProps, type LockPanel, type SizePanel, type StageEdgeRow, type StageGroupPanel, type StagePanel, type SwapPanel } from "./inspector";
import { AlignCenterVertical, BringToFront, ClipboardPaste, Copy, FlipHorizontal2, Group, Lock, LockOpen, PackagePlus, Pin, PinOff, RotateCw, ScanEye, Scissors, SendToBack, Square, Trash2, Ungroup, X } from "lucide-react";
import { duplicateBeside, edgeClipLabel, edgeClipOf, pasteEdgeAt, type EdgeClip } from "@/lib/design-document/edge-copy";
import { alignItems, type AlignPanel } from "./align-menu";
import { ProposalReview } from "./proposal-review";
import { useComments } from "@/components/comments/use-comments";
import { CommentPins, CommentsButton } from "@/components/comments/comment-pins";
import { CommentsCard } from "@/components/comments/comments-card";
import { fetchSubmittedProposal, resolveProposal, type SubmittedProposal } from "@/lib/proposals/actions";
import { changeRows, diffDocuments } from "@/lib/design-document/delta";
// A plain import now that the canvas is the app's shared SVG one: it renders on the server like any
// other component, so there is nothing left to defer and no "loading the studio" flash to cover.
import { CanvasStage, type SelectionKind, type SelectionRef, type SpinMode } from "./canvas-stage";
import type { CanvasLayerContext, ContextMenuItem, MarqueeMode } from "@/components/plan-canvas";
import { VenueAccessNotice, NoEventNotice, VenueUnsetNotice } from "@/components/venue-access-notice";
import { WorkspaceFailed } from "@/components/workspace-failed";
import { EventPalette } from "@/components/event-palette";
import { ScenePreview } from "./scene-preview";
import { SceneToggleButton } from "@/components/scene-toggle-button";
import { HoldWhileDragging } from "./hold-while-dragging";
import { EndPanel, openEndPanel, PanelGroups, PanelList, PanelListFolded, PanelListHeading, PanelListRow, type PanelGroup } from "@/components/end-panel";
import { Note } from "@/components/inspector-bar";
import { useRoleCan } from "@/components/studio-role-context";
import { listCrumb, planListRows, type PlanListRow } from "@/lib/studio/plan-list";
import { groupMemory } from "@/lib/studio/panel-groups";
import { clearanceRows, keepOutRows, missingRows, type CheckRow } from "@/lib/studio/plan-checks";
import { missingByShape } from "@/lib/design-document/stage";
import { flightCarpeted, surfaceIsCarpet } from "@/lib/design-document/stair-carpet";
import { pieceName } from "@/lib/studio/stage-rim";
import { NumberingFields, ClearAreasList, RemovedFeaturesList, SketchList } from "./document-groups";
import { ArchiveRestore, Armchair, ArrowLeftRight, Circle, Flower2, Lamp, Layers, LayoutTemplate, ListOrdered, Palette, Puzzle, ShieldAlert, TriangleAlert, type LucideIcon } from "lucide-react";
import { useViewOnly } from "@/components/view-only";

/** The end panel's list: a small glyph per plane for a row with no shade of its own. */
const PLANE_ICON: Record<Plane, LucideIcon> = { tables: Circle, table: Flower2, floor: Square, ceiling: Lamp };

/** A row's figure at its end: how many, and what else the list knows about them — "3 · 48 מושבים"
 *  for lone tables of one type. A block's "2 שולחנות", a stage's size and a quantity's "×4" already
 *  say how many, so they stand alone. */
function rowFigure(row: PlanListRow): string | number {
  if (!row.meta) return row.count;
  return row.plane === "tables" && !row.key.startsWith("block:") ? `${row.count} · ${row.meta}` : row.meta;
}

/** A read-only figure in an end-panel group: what it is, and how many. */
function FactRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex min-h-8 items-center justify-between gap-3 text-[13px]">
      <span className="text-ink-soft">{label}</span>
      <span className="nums font-semibold text-ink">{value}</span>
    </div>
  );
}

const uid = () => crypto.randomUUID();

/** How far a paste lands from what it was copied from, in SCREEN pixels — converted through the
 *  canvas's current zoom, so the step reads the same whether the whole hall is on screen or one
 *  table fills it. Far enough that the copy is grabbable, near enough that it is obviously a copy
 *  of the thing beside it. */
const PASTE_STEP_PX = 34;

/** The meeting draws the same document in two passes, so the studio has two narrower faces:
 *
 *  - `hall`    — סקיצת אולם: the furniture. Rail cut to seating / stages / bars.
 *  - `design`  — סקיצה עיצובית: the dressing. Rail cut to the design departments.
 *  - `full`    — /studio, after the meeting: the whole catalog.
 *
 *  One document, one canvas, one autosave underneath all three — a pass is a narrower set of tools
 *  over the same drawing, never a separate drawing.
 *
 *  The passes are a RAIL filter now and nothing else. They used to also switch the toolbar's table
 *  buttons off during the design pass, so that a table could not be dropped in while the tables were
 *  being dressed; those buttons are gone (and the toolbar with them) and the rail enforces the same
 *  thing better — seating is not in DESIGN_PASS_GROUPS, so there is no table on screen to drag. */
export type StudioMode = "full" | "hall" | "design";

const RAIL: Record<StudioMode, { groups?: CategoryGroupId[]; hint?: string }> = {
  full: {},
  hall: { groups: passGroups("hall"), hint: "לחצו על שולחן, כיסא, במה, בר או שטיח ואז על התוכנית - או גררו. העיצוב עצמו - בשלב הבא." },
  design: { groups: DESIGN_PASS_GROUPS, hint: "לחצו על פריט עיצוב ואז על התוכנית - או גררו. פריטי שולחן - על שולחן; רצפה ותקרה - לכל נקודה." },
};

/** The catalog categories a stage may be built from (see deckTypes in the screen below). */
const STAGE_PIECE_CATEGORIES = ["stages", "stage-decks"];

/** What a table takes from its catalog row — on drop, and again when it is swapped for another. */
function tableFields(product: Product): RetypedTable {
  const d = product.dimensions;
  const seats = Number(product.categoryFields?.seats);
  return {
    type: product.name,
    variantId: defaultVariantId(product),
    ...(d.diameterMm ? { diameterMm: d.diameterMm } : { widthMm: d.widthMm ?? 0, depthMm: d.depthMm ?? 0 }),
    ...(seats > 0 ? { seats } : {}),
  };
}

/** Which catalog row a table is, for "every one like this" — its product, or for a table drawn
 *  before tables came from the catalog, the name it was given. */
const tableKind = (t: DesignTable) => (t.variantId ? resolve(t.variantId)?.product.id : undefined) ?? `type:${t.type}`;

/** Design items swap only for rows that sit where they sit: on a table or on the floor, worn as a
 *  cloth or standing, hung on a wall or stretched like a rug. A centrepiece cannot become a drape. */
const swapClass = (p: Product) => {
  const cat = CATEGORY_BY_ID[p.category];
  return `${p.layer}|${anchorOf(p)}|${cat?.sizing ?? "fixed"}`;
};
/** Which kind of floor thing a placement is for the stack (lib/design-document/stacking.ts) — or
 *  none for what is not on the floor at all: a drape hangs on a wall, a cloth or a chip belongs to a
 *  table, a candle on a banquette to the banquette, and a chandelier is overhead and painted last
 *  whatever the stack says. The same answer the canvas paints by (canvas-stage's classify). */
const classifyStack = (p: Placement): StackKind | undefined => {
  const r = resolve(p.variantId);
  if (r?.anchor === "wall") return undefined;
  if (p.layer === "ceiling") return undefined;
  if (p.layer === "table" && p.tableId) return undefined;
  if (p.perch) return undefined;
  return lies(p);
};

/** Never swap targets: tables have their own swap, and stages are built, not picked. */
const unswappable = (p: Product) => p.category === "tables" || CATEGORY_BY_ID[p.category]?.group === "grp-stages" || !!p.composition;

/** One thing the spacing command moves: a loose item, or a whole group as one block. */
type SpacingUnit = {
  key: string;
  label: string;
  centre: Point;
  box: CentredBox;
  polysAt: ItemGeometry["polysAt"];
  members: ItemGeometry[];
};

/** Where a table stands in its block, counted the way Hebrew reads — from the right, along the
 *  block's own length — so the dressing bar can say "שולחן 1 מתוך 2" of a head table's right half. */
function blockMemberIndex(doc: DesignDocumentContent, t: DesignTable): number {
  const members = doc.tables.filter((x) => x.groupId === t.groupId);
  const rad = ((tableBlock(members)?.rotation ?? 0) * Math.PI) / 180;
  const along = (x: DesignTable) => x.position.x * Math.cos(rad) + x.position.y * Math.sin(rad);
  return [...members].sort((a, b) => along(b) - along(a)).findIndex((x) => x.id === t.id);
}

/** A stage, or a piece of one: anything from "במות" / "פלטות במה" standing free on the floor —
 *  archived rows included, so an old platform still on a plan can still become a stage — of ANY
 *  shape whose drawing is one piece: a rectangle, a disc, a half-round, a triangle. (Only the
 *  rectangle and the disc used to be; a half-round set against a stage stayed a plain item, with no
 *  stairs of its own and nothing to merge with.) Reads only the catalog, so it lives outside the
 *  component. */
function isStagePiece(p: Placement | undefined): p is Placement {
  if (!p || p.tableId || p.perch) return false;
  if (p.stage) return true;
  const product = resolve(p.variantId)?.product;
  if (!product || !STAGE_PIECE_CATEGORIES.includes(product.category)) return false;
  if (isRoundPiece(product) || !isShapedPiece(product)) return true;
  return pieceOutline(product, p.sizeMm) !== null;
}


/** The history with its PRESENT rid of the dressing perched on a banquette that went (QA EI-11) —
 *  in place, in whatever entry the edit made; the same object when nothing went. Never on a drag
 *  frame (see lib/design-document/perch.ts). */
/** Each table's — or block's — corners in the room: what a new sofa looks for in front of it (§2.1). */
function tableCorners(doc: DesignDocumentContent): DocPoint[][] {
  return unitsOf(doc).map(({ frame: f }) => {
    const r = ((f.rotation ?? 0) * Math.PI) / 180;
    const c = Math.cos(r);
    const s = Math.sin(r);
    return [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([a, b]) => {
      const x = (a * f.widthMm) / 2;
      const y = (b * f.depthMm) / 2;
      return { x: f.position.x + x * c - y * s, y: f.position.y + x * s + y * c };
    });
  });
}

/** A stage's banquette as it stands in the room — its middle, its own axes (+y its room side) and its
 *  size; null when it is not a banquette. */
function stageBenchFrame(sp: StagePlacement, st: StageStair): BenchFrame | null {
  const shape = edgeItemShape(sp.stage, st, deckOf);
  if (!shape?.bench || shape.midline.length < 2) return null;
  const a = toRoom(sp, shape.midline[0]);
  const b = toRoom(sp, shape.midline[shape.midline.length - 1]);
  const base = toRoom(sp, shape.base);
  const foot = toRoom(sp, shape.foot);
  const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const o = Math.hypot(foot.x - base.x, foot.y - base.y) || 1;
  // Its front (+y) is the side's outward normal: toward its foot, or — an inner one, standing on the
  // deck with its foot inward — away from it.
  const k = shape.inner ? -1 : 1;
  return {
    centre: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    u: { x: (b.x - a.x) / L, y: (b.y - a.y) / L },
    n: { x: (k * (foot.x - base.x)) / o, y: (k * (foot.y - base.y)) / o },
    lengthMm: shape.bench.widthMm,
    depthMm: shape.bench.depthMm,
  };
}

/** A standalone banquette's frame: its own +x along it, +y its front, as drawn. */
function placedBenchFrame(p: Placement, lengthMm: number, depthMm: number): BenchFrame {
  const r = ((p.rotation || 0) * Math.PI) / 180;
  const flip = p.mirrored ? -1 : 1;
  return { centre: p.position, u: { x: flip * Math.cos(r), y: flip * Math.sin(r) }, n: { x: -Math.sin(r), y: Math.cos(r) }, lengthMm, depthMm };
}

/** A side's edit as the bench writes it: a side becoming a SOFA, or "מול השולחן", lays its run in
 *  front of the nearest table on that side (bench.ts sofaFacingTable) unless a run was typed with it. */
function sofaSidePatch(doc: DesignDocumentContent, key: "back" | "front", patch: BenchSidePatch | undefined, was: BenchSide["kind"], frame: BenchFrame | null): BenchSidePatch | undefined {
  if (!patch) return patch;
  const { faceTable, ...rest } = patch;
  const becoming = rest.kind === "sofa" && was !== "sofa" && rest.widthMm === undefined && rest.offsetMm === undefined;
  if (!frame || (!faceTable && !becoming)) return rest;
  const at = sofaFacingTable(frame, key, tableCorners(doc));
  return { ...rest, widthMm: at.widthMm, offsetMm: at.offsetMm || null };
}

/** The דפוס dialog's subject (EVE-148): what is applied, from which table — and, for one item, which. */
type ApplyDialogState = { kind: ApplyWhat["kind"]; sourceId: string; placementId?: string; asBlock?: boolean };

export function StudioScreen({
  mode = "full",
  initialProducts,
  onSaveState,
}: {
  mode?: StudioMode;
  /** From the server, when this screen is a page of its own (app/(app)/studio/page.tsx). Absent
   *  inside the meeting flow, which embeds this screen bare — see app/meeting/meeting-screen.tsx —
   *  and where the hook falls back to fetching for itself. */
  initialProducts?: Product[];
  /** The autosave's state, reported up as it changes. The meeting's footer asks before leaving a
   *  stage whose last edit failed to save — it cannot see this screen's save pill from outside. */
  onSaveState?: (state: "saving" | "saved" | "error") => void;
}) {
  // Held once here, for the whole studio: it fills the rail below AND primes the synchronous cache
  // that the canvas's resolver and dropProduct() read during render and mid-drag.
  const { products: catalog, ready: catalogReady, error: catalogError, installStageBasics, installStageParts, save: saveProduct, saveExplained: saveCatalogRow, remove: removeCatalogRow } = useCatalog(initialProducts);
  // Crew draws and dresses the plan but writes no catalog row (EVE-182; the actions refuse it by a
  // throw): no drawer, no "save as an item / a set / a design", no stage basics installed for it.
  const canCatalog = useRoleCan("catalog");
  const seesMoney = useRoleCan("money");
  // A new catalog item made from the rail (its "+"), so a client asking for something the catalog
  // lacks does not end the meeting. The form is the catalog's own drawer; in the meeting's passes it
  // opens without anything a client must not see, and offers only the categories this pass's rail
  // shows. `addedIds` pins what was made here to the top of the rail, newest first.
  //
  // The same drawer EDITS a row too — from the rail's "…" or the selected item's bar — so a price, a
  // shade or a size wrong on the plan is fixed where it was noticed, not by leaving for /catalog and
  // coming back. `mode` says what a save means: a NEW row is pinned and armed, an EDITED one is
  // simply saved, and a COMPOSITE made from the selection (lib/catalog/composition.ts) is pinned to
  // the rail for the next placing — not armed, since what it was made of is already on the plan. The
  // drawer offers no delete from here (a row placed on this very plan is archived, not deleted — that
  // question belongs to /catalog).
  const [drawer, setDrawer] = useState<{ product: Product; mode: "new" | "edit" | "composite"; priceFrom?: FlowerDensity } | null>(null);
  // The tables a set opened from their "סט חדש" is for (EVE-147): worn once it is saved.
  const newSetFor = useRef<string[] | null>(null);
  const [addedIds, setAddedIds] = useState<string[]>([]);
  const railCategories = useMemo(() => (mode === "hall" || mode === "design" ? CATEGORIES.filter((c) => categoryInPass(c.id, mode)) : CATEGORIES), [mode]);
  /** The categories the drawer offers: the pass's own, plus whatever the row being edited already is —
   *  a row edited from the bar may sit in a department this pass's rail does not show. */
  const drawerCategories = useMemo(() => {
    const own = drawer?.product.category;
    if (!own || railCategories.some((c) => c.id === own)) return railCategories;
    const extra = CATEGORIES.find((c) => c.id === own);
    return extra ? [...railCategories, extra] : railCategories;
  }, [drawer, railCategories]);
  /** Open a catalog row in the drawer — by its product id, or by a variant placed on the plan. */
  const editProduct = useCallback(
    (id: string) => {
      const product = catalog.find((p) => p.id === id) ?? resolve(id)?.product;
      if (product) setDrawer({ product, mode: "edit" });
    },
    [catalog],
  );
  /** A copy of a row, opened as a NEW one, built as the catalog's own "שכפול" builds it
   *  (lib/catalog/product-copy.ts, EVE-196): fresh shade ids, their looks re-keyed, and not public,
   *  not a marketplace copy, not counted on the shelf. It used to copy `...p` whole, so a row counted
   *  40 made a copy counted 40 and procurement counted 80. No id until it is saved: the drawer mints
   *  it (a drawer reads an id as "editing a saved row"). */
  const duplicateProduct = useCallback((p: Product) => {
    setDrawer({ product: productCopy(p, "", uid), mode: p.composition ? "composite" : "new" });
  }, []);
  // Resolved once for this whole event surface — the event, its document and its venue geometry.
  // `failed`: the read did not land — not "no event" (SK-2, see the early return before the canvas).
  const { workspace, ready, failed: workspaceFailed, retry: retryWorkspace } = useEventWorkspace();
  // An EMPTY document, not a fabricated one. The studio used to open on a sample plan built out of
  // sample products — invented tables, invented placements — which the restore effect below then
  // replaced. With the catalog on Postgres that fiction is worse than useless: it would draw items
  // against variant ids the designer's real catalog may not contain, and for one frame it showed a
  // plan nobody drew. An event's real document is loaded below — a new one as beginEvent() wrote it:
  // empty, or the venue's own tables.
  const [history, setHistory] = useState<History>(() => initHistory(emptyDocument()));
  // --- edits, and where one gesture ends ---------------------------------------------------------
  //
  // `act` is a discrete edit, `drag` a frame of a gesture still happening (the first frame opens ONE
  // entry and every later one amends it), `endDrag` its end and what the release settles, in one
  // update (`settleDrag`), `batch` several actions as one entry; `undoStep` / `redoStep` are Ctrl+Z / Ctrl+Y and the strip's
  // pair, and `resetHistory` a drawing read afresh. They are built in lib (`sketchEdits`,
  // lib/studio/sketch-history.ts) over this history and ONE gesture flag, which the colour picker's
  // drags share (`designWrites`), so check:studio-colour-writes and check:sketch-history replay them
  // over the real reducer. Declared here, beside the history, before anything uses them: the restore
  // effects below call `resetHistory` (check:sketch-history reads that off the source).
  const gestureOpen = useRef(false);
  const sketch = useMemo(() => sketchEdits({ update: setHistory, gesture: gestureOpen, tidy: prunePerches }), []);
  // Every spread is HELD while a gesture is open — a centrepiece dragged across a scattered table does
  // not re-lay the scatter on every frame — and lays itself afresh on the render after its release
  // (holdSpreadsWhile, components/footprint-shape.tsx; EVE-210, review #197).
  useEffect(() => {
    holdSpreadsWhile(() => gestureOpen.current);
    return () => holdSpreadsWhile(() => false);
  }, []);
  const { act, drag, endDrag, batch, undo: undoStep, redo: redoStep, reset: resetHistory } = sketch;
  // DERIVED, not state: the plane an event sits on is a pure function of its venue and zones, and
  // nothing on this screen edits it — the designer draws ON the walls, never the walls themselves
  // (that is /halls). Holding it in state meant an effect to fill it and a second copy to keep
  // honest. EMPTY_PLAN until the geometry lands, which is the same blank plane it showed before.
  const plan: EventPlan = useMemo(
    () => (workspace ? eventPlan(workspace.event, workspace.geometry) : EMPTY_PLAN),
    [workspace],
  );
  // An event with no property picked yet draws on a blank plane. Said on screen (VenueUnsetNotice
  // below) rather than left to look like an undrawn hall; a studio with no event at all is the
  // scratch drawing and gets no notice.
  const venueUnset = ready && !!workspace?.event && !workspace.event.venueId;
  // A LIST, not one ref: several tables can be dragged across the room together, and a rubber-band
  // across a corner of the hall is how you get hold of them. One selected thing is the ordinary
  // case and still the only one the inspector has fields for.
  const [selected, setSelected] = useState<SelectionRef[]>([]);
  // The דפוס dialog (EVE-148), open while set — what it applies, from which table.
  const [applyDialog, setApplyDialog] = useState<ApplyDialogState | null>(null);
  // A PLACE-SETTING PIECE picked on the sketch (EVE-132): which table's setting, which piece, and the
  // place it was pressed at (arrows step in that seat's frame). Not a SelectionRef — the selection
  // stays the TABLE (its block), so every table verb still works; the piece is read through
  // `settingPiece` below, which drops it the moment its table is no longer selected or it is gone.
  const [settingPick, setSettingPick] = useState<{ tableId: string; pieceId: string; place: number } | null>(null);
  // The 3D card on the sketch (./scene-preview.tsx) — whether it is up and how wide: this DEVICE's
  // preference (lib/studio/storage.ts), read once the screen is on the client (null until then, so the default is never written over what was stored). `sceneMounted`
  // is a one-way latch: from its first opening the pane stays mounted and closing only hides it,
  // because its viewer's shaders compile once per GL context (see the pane's header).
  const [scenePrefs, setScenePrefs] = useState<ScenePreviewPrefs | null>(null);
  const [sceneMounted, setSceneMounted] = useState(false);
  useEffect(() => {
    const p = loadScenePreview("studio");
    setScenePrefs(p);
    if (p.open) setSceneMounted(true);
  }, []);
  useEffect(() => {
    if (scenePrefs) saveScenePreview(scenePrefs, "studio");
  }, [scenePrefs]);
  const scenePane = scenePrefs ?? DEFAULT_SCENE_PREVIEW;
  // The canvas column: where a drag holds the end panel still (./hold-while-dragging.tsx), and whose
  // start edge — the catalog rail's — the 3D card is never dragged past.
  const columnRef = useRef<HTMLDivElement>(null);
  /** The canvas's "step the selection" (CanvasStage nudgeRef) — what the page's arrow keys call. */
  const canvasNudge = useRef<((dx: number, dy: number) => boolean) | null>(null);
  const patchScene = useCallback((patch: Partial<ScenePreviewPrefs>) => setScenePrefs((cur) => ({ ...(cur ?? DEFAULT_SCENE_PREVIEW), ...patch })), []);
  const toggleScene = useCallback(() => {
    setSceneMounted(true);
    setScenePrefs((cur) => {
      const was = cur ?? DEFAULT_SCENE_PREVIEW;
      return { ...was, open: !was.open };
    });
  }, []);
  /** The table being dressed — its focus mode (see DressingOverlay in canvas-stage.tsx). Screen state,
   *  not the document's: it is where the designer is looking, not a fact about the event. A grouped
   *  table opens its whole BLOCK (`dressingIds`); this is then the member of it the dressing bar is
   *  about, and it follows the selection from one member to the next. */
  const [dressing, setDressing] = useState<string | null>(null);
  /** The edge typed in "פיזור" while it is open (mm) — the plan draws that area on the table (EVE-210). */
  const [spreadAreaEdge, setSpreadAreaEdge] = useState<number | null>(null);
  // FOUR PLANES, not three: the tables are one of their own (lib/studio/planes.ts). A table and a
  // stage both stand on the floor, so "work in the floor layer" used to name them both at once —
  // and the designer who has finished laying the tables and is now placing stages over them had no
  // way to say so. A rubber-band round the stages took the tables underneath with it.
  const [layerVisible, setLayerVisible] = useState<Record<Plane, boolean>>(ALL_PLANES_VISIBLE);
  // WHICH plane is being worked in, as opposed to which are merely visible. null — the default, and
  // exactly how this screen behaved before — means every visible plane is live. Naming one dims the
  // others and takes them out of the pointer's reach, which is the whole of what "lock" would have
  // been: dressing tables without dragging a rug by accident is one click, and there is no second
  // flag to keep honest.
  const [activeLayer, setActiveLayer] = useState<Plane | null>(null);
  // What the rotate handle does with several things at once. A screen-level preference rather than
  // a property of the selection: it is how the designer is working right now, and it has to survive
  // selecting a different six tables. "together" is the behaviour this canvas has always had.
  const [spin, setSpin] = useState<SpinMode>("together");
  // The safety-distance halos (Product.clearanceMm). On by default: the rule is only drawn round the
  // few items that carry one, and a designer who set it wants to see it. Breaches draw either way.
  const [showClearance, setShowClearance] = useState(true);
  // "מילוי במות": null, drawing the area, or choosing which decks fill it (see stage-fill-panel.tsx).
  const [stageFill, setStageFillState] = useState<StageFillState | null>(null);
  /** Every change to the fill tool goes through here: a LAID deck is picked by its index in the
   *  layout on screen, so a change to what the layout is laid from lets that pick go before the
   *  index can name another deck (lib/studio/deck-move.ts keepDeckPick — QA 2026-11-20, ST-8). */
  const setStageFill = useCallback(
    (u: StageFillState | null | ((cur: StageFillState | null) => StageFillState | null)) =>
      setStageFillState((cur) => keepDeckPick(cur, typeof u === "function" ? u(cur) : u, FILL_LAID_FROM)),
    [],
  );
  // "וילון על מוט": the drape whose free-standing rod is being drawn on the canvas, post by post
  // (components/rod-draw-pane.tsx) — null when no rod is being drawn.
  const [rodDraw, setRodDraw] = useState<string | null>(null);
  // THE ROD TOOL (bug round 2026-11-21 §3): the rod row clicked on the rail is DRAWN — a click per
  // post, or a press-drag for one straight line; Enter or a double-click ends; one rod per arming
  // (Shift keeps the tool for the next). `id` re-mounts the pane for each rod. Dragging the row off
  // the rail still lays a fixed rod of the row's length.
  const [rodTool, setRodTool] = useState<{ id: number; productId: string } | null>(null);
  // A sail's ties, a ceiling drape's run or a canopy's area being drawn (lib/studio/ceiling-cloth.ts):
  // for a NEW placement of `productId`, dropped at `start`, or redrawing `placementId`. `id` re-mounts
  // the pane for each drawing. `tool`: the SWAG tool — a ceiling drape armed from the rail (or dropped
  // on the plan), dragged from point to point; its row wears the armed look while it is up.
  const [clothDraw, setClothDraw] = useState<{ id: number; kind: "sail" | "run" | "canopy"; productId?: string; placementId?: string; start?: Point; tool?: boolean } | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [zoneFocus, setZoneFocus] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const hintTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // The canvas's current zoom, in world mm per screen pixel, reported up during its render. The rail
  // reads it once per drag start, to draw the item being dragged at the size it will land at — see
  // catalog-rail.tsx. A ref, not state: nothing on this screen re-renders because of a zoom.
  const mmPerPx = useRef(20);
  // Which event this drawing belongs to. A ref, not state: the autosave reads it when a write FIRES
  // rather than when it was scheduled, so the id cannot go stale in a closure.
  const eventId = useRef<string | null>(null);
  // The autosave queue (lib/studio/save-queue.ts): one write in the air at a time, and when it lands
  // what the server holds is compared with what the screen shows. It outlives this screen — see the
  // autosave effects below.
  // The revision the drawing on screen was read at (StoredDocument.revision), sent with every save:
  // when something else wrote the drawing meanwhile — an AI app (EVE-117 round 2), another device —
  // the save is refused rather than written over it, and the screen reads the drawing again
  // (`conflicted`, set below once the hint exists). Refs: read when a write FIRES.
  const revision = useRef<string | undefined>(undefined);
  const conflicted = useRef<(() => void) | undefined>(undefined);
  // Set by a refused save until the drawing has been read again (the restore effect clears it):
  // meanwhile nothing more is sent (PR #94 review) — a retry, a further edit or the screen's close()
  // would each be refused at the same stale revision and start the reload over again.
  const reloading = useRef(false);
  // An Eve operator's read-only view of this business (EVE-41): the drawing is not sent at all, and the
  // toast says why. Postgres would refuse it anyway (lib/db/read-only.ts); this only does not try.
  const viewOnly = useViewOnly();
  const [saves] = useState(
    () =>
      new SaveQueue<DesignDocumentContent>({
        delayMs: 500,
        write: async (next) => {
          const id = eventId.current;
          if (!id) return saveScratch(next);
          if (viewOnly.active) {
            viewOnly.refused();
            return false;
          }
          if (reloading.current) return false;
          const saved = await saveDocument(id, next, revision.current);
          if (saved.conflict) {
            // Not written. The revision is left as it was, so a retry before the reload lands is
            // refused again rather than written over the newer drawing.
            reloading.current = true;
            conflicted.current?.();
            return false;
          }
          revision.current = saved.revision;
          return saved;
        },
      }),
  );
  // Whether the restore below has finished. It gates the autosave, and it has to: resolving which
  // event we are in is a round trip now, and the 500ms debounce would otherwise beat it — writing
  // the blank starting document under the "default" key (clobbering a scratch drawing) and then
  // racing the restore that is still in flight.
  const [restored, setRestored] = useState(false);

  const doc = history.present;
  // "עדכון הסט" awaits the catalog save (#86 review): the tables it then moves are the drawing's
  // tables AFTER the save, not the ones of the render it was pressed in, and one press at a time.
  const latestTables = useRef(doc.tables);
  useEffect(() => {
    latestTables.current = doc.tables;
  });
  const updatingSet = useRef(false);
  /** What this pass draws. The hall pass (סקיצת אולם) is the furniture alone — tables, chairs,
   *  stages, bars — so the dressing the design pass puts on it is not drawn there: no cloth, no
   *  centrepiece, no chuppah, rug, drape or chandelier, nothing on a banquette. It is still in the
   *  document, counted and quoted, and the design pass shows it as it was; here it is simply not on
   *  the plan, and so not under the pointer, in a band, or in Ctrl+A. A stage is furniture whatever
   *  its catalog row; a row the resolver does not know yet is drawn rather than guessed away. */
  const shownInPass = useCallback(
    (p: Placement): boolean => {
      if (mode !== "hall" || p.stage) return true;
      if (p.tableId || p.perch) return false;
      const product = resolve(p.variantId)?.product;
      return !product || categoryInPass(product.category, "hall");
    },
    // The catalog is in the list because resolve() reads the cache it primes: a pass opened before
    // the catalog landed must re-decide once it has.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, catalog],
  );
  // An event with a guest list (EVE-213) prints ITS people on the tables, not the typed numbers.
  const people = useSeated(workspace?.event?.id ?? null, doc, seatLookups.benchOf);
  const canvasDoc = useMemo(() => {
    const shown = mode === "hall" ? { ...doc, placements: doc.placements.filter(shownInPass) } : doc;
    return people ? people.drawn(shown) : shown;
  }, [mode, doc, shownInPass, people]);
  /** Taking out a table somebody sits at asks first: the guests stay on the list, without a table. */
  const [unseating, setUnseating] = useState<{ title: string; body: string; confirm: string; go: () => void } | null>(null);
  /** The removal being asked about, from the count's reading to the answer. A paste pressed meanwhile waits
   *  for it (`paste`): the clipboard is a cut's only once the cut has happened. */
  const asking = useRef<{ cut: boolean; paste: boolean } | null>(null);
  const [pasteDue, setPasteDue] = useState(0);
  const answered = useCallback((went: boolean) => {
    const was = asking.current;
    asking.current = null;
    // A cut that was called off leaves nothing of its own to paste. The paste runs once the drawing has changed.
    if (was?.paste && (went || !was.cut)) setPasteDue((n) => n + 1);
  }, []);
  const askSeated = useCallback(
    (ids: readonly string[], go: () => void, said: { title?: string; more?: string; confirm?: string; cut?: boolean } = {}) => {
      const units = people ? seatingUnits(doc, seatLookups.benchOf) : [];
      // No guest list, or nothing here anybody could sit at: as fast as it ever was.
      const seats = units.flatMap((u) => (u.placementId ? [u.placementId] : u.tableIds)).filter((id) => ids.includes(id));
      if (!people || seats.length === 0) return go();
      if (asking.current) return showHint("בודקים מי יושב בשולחן. אפשר לנסות שוב עוד רגע");
      asking.current = { cut: !!said.cut, paste: false };
      const event = eventId.current;
      void people
        .peopleAtNow(seats)
        .then((n) => {
          if (event !== eventId.current) {
            asking.current = null;
            return;
          }
          if (n === 0) {
            go();
            return answered(true);
          }
          setUnseating({ title: said.title ?? removalQuestion(units, new Set(seats)), body: `${removalNote(n)}${said.more ? ` ${said.more}` : ""}`, confirm: said.confirm ?? "הסרה", go });
        })
        .catch(() => answered(false));
    },
    [people, doc, answered],
  );

  // Open the editor on the saved drawing, once the one read that resolved this event surface has
  // landed (lib/events/workspace.ts). This used to be a chain of three server actions — resolve the
  // event, then its document, then its venue geometry — each a separate POST that could not start
  // until the previous one returned.
  //
  // This one stays an EFFECT rather than becoming a render-phase adjustment like the others in this
  // change, and the reason is the autosave's state: `eventId` and what the queue holds as saved are
  // read when a write FIRES, and writing them during render is the thing that makes a concurrent re-render see a
  // value from a render that was thrown away. Seeding an editing session with an undo history from
  // data that arrived asynchronously is what an effect is actually for.
  useEffect(() => {
    if (!ready) return;
    const event = workspace?.event ?? null;
    eventId.current = event?.id ?? null;
    // A studio with no events at all has nothing to attach a drawing to, so that one case still
    // reads the local scratch.
    const saved = event ? workspace?.document?.content : loadScratch();
    revision.current = event ? (workspace?.document?.revision ?? "") : undefined;
    reloading.current = false;
    if (saved) {
      // A drawing from before ceiling items were linked to their tables gets its links now, off the
      // drawing (hang-targets.ts adoptHung) — the one edit made on open. The queue is restored with
      // the server's copy, so an adopted link is saved once, and a document with nothing to adopt is
      // the same object and is not written back at all.
      // …and every carpet laid over a surface or a stage is laid again over it (lib/studio/cover.ts
      // adoptCovers): a lawn reshaped at /halls since reshapes its carpet now.
      resetHistory(initHistory(adoptCovers(adoptHung(saved, arrangedStructure(plan.structure, saved)), plan.structure, deckOf)));
    }
    // …and one with nothing saved yet opens EMPTY, whatever the screen's own history picked up before
    // the read landed (or while it had failed): that was drawn against nothing and saved nowhere.
    else resetHistory(initHistory(emptyDocument()));
    // What is already on the server, so the first render after a restore doesn't write it straight
    // back. Against localStorage that redundant save was free; it is a round trip now.
    saves.restore(saved ?? null);
    setRestored(true);
    // `plan` is derived from `workspace` (useMemo above), so it is current whenever this runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, workspace]);

  // THE VENUE'S DEFAULT TABLE LAYOUT (lib/venues/venue-table.ts) for a drawing never offered it — a
  // new event's is seeded with it on the server (beginEvent); this is an event from before that, or
  // one whose venue was picked since. The venue's tables become the drawing's OWN, matched to this
  // studio's rows, in ONE undo entry (Ctrl+Z takes them away), marked underneath too, so a sketch
  // cleared of them on purpose — or undone — is never filled again. Only once the catalog has really
  // been READ (SK-4): matched against one still loading, or one that failed, every table arrived
  // unmatched and the mark kept it from ever being matched again. Once per screen, on the drawing as
  // it stands then. The scratch drawing has no venue's.
  const layoutOffered = useRef(false);
  useEffect(() => {
    if (!restored || layoutOffered.current || !catalogReady || catalogError) return;
    layoutOffered.current = true;
    const event = workspace?.event;
    if (!event || !plan.layoutTables.length || !wantsLayout(doc)) return;
    const { base, content, unmatched } = withLayout(doc, plan.layoutTables, catalog, { newId: uid, shades: event.shades, footprintOf: featureFootprint });
    resetHistory(dispatch(initHistory(base), { type: "loadDocument", content }));
    showHint(`נטענו ${content.tables.length} השולחנות של המקום${unmatched ? ` · ${unmatched} בלי פריט תואם בקטלוג` : ""} - Ctrl+Z מבטל`);
    // Run when the drawing is restored or the catalog lands — not on every edit after.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restored, catalogReady, catalogError]);

  // גווני האירוע: every default shade on this screen (defaultVariantId — a drop, a swap, a table)
  // prefers the event's palette. Cleared on the way out so another event never inherits it.
  // A palette changed in the end panel is the screen's own from then on (the workspace is read once).
  const [pickedShades, setPickedShades] = useState<string[] | null>(null);
  const palette = pickedShades ?? workspace?.event?.shades;
  useEffect(() => {
    primeEventShades(palette);
    return () => primeEventShades(undefined);
  }, [palette]);
  // The venue a carpet laid over one of its surfaces is read against, by the reducer's settle
  // (lib/studio/cover.ts) — primed the same way, and cleared on the way out.
  useEffect(() => {
    primeCovers({ structure: plan.structure, deckOf });
    return () => primeCovers({});
  }, [plan.structure]);

  // What the client and the studio wrote on the sketch, pinned to it (EVE-212, lib/comments/).
  const comments = useComments(workspace?.event?.id ?? null);
  const pins = useCallback((ctx: CanvasLayerContext) => <CommentPins comments={comments} doc={doc} ctx={ctx} />, [comments, doc]);

  // A CLIENT'S PROPOSAL waiting on this event (lib/proposals/, the client side): read when the event
  // resolves and whenever the window comes back into focus — the bell tells the designer, this is
  // what opens on the event itself. `?review=<id>` (the bell's link) opens the review straight away.
  const [proposal, setProposal] = useState<SubmittedProposal | null>(null);
  const [reviewing, setReviewing] = useState(false);
  useEffect(() => {
    const id = workspace?.event?.id;
    if (!id) return;
    let live = true;
    const read = () =>
      fetchSubmittedProposal(id)
        .then((p) => {
          if (!live) return;
          setProposal(p);
          // Withdrawn or answered elsewhere while this screen was away: nothing left to review.
          if (!p) setReviewing(false);
          // The URL is read here, once, rather than through useSearchParams: an effect keyed on that
          // object re-runs after every revalidating action (see .claude/rules/events-dashboard-settings.md, the meeting's stage).
          const want = new URLSearchParams(window.location.search).get("review");
          if (p && want === p.id) {
            setReviewing(true);
            window.history.replaceState(null, "", window.location.pathname);
          }
        })
        .catch(() => {});
    void read();
    window.addEventListener("focus", read);
    return () => {
      live = false;
      window.removeEventListener("focus", read);
    };
  }, [workspace]);

  // Continuous autosave (F-3.5) — debounced, no save button. The indicator only claims "saved" when
  // the write actually landed; a failed write shows an error + retry.
  //
  // ⚠ WRITES ARE SEQUENCED, not just debounced, and what to write is decided by COMPARING what the
  // server holds with what the screen shows (lib/studio/save-queue.ts). An undo puts back the very
  // document the server holds: it is "saved" when nothing is in the air, and written once the save
  // in the air lands when something is (QA 2026-11-20, SK-1 — it used to be dropped, or the undone
  // edit written on the way out). The render that follows a restore is the document just read, and
  // writes nothing.
  useEffect(() => {
    if (!restored) return;
    saves.edit(doc);
  }, [doc, restored, saves]);

  // ⚠ THE DEBOUNCE DOES NOT SURVIVE AN UNMOUNT unless something sends it — and this screen is
  // unmounted constantly: the meeting steps it in and out (hall → gallery → design), and "יציאה"
  // navigates away from it. Place a table, press "השלב הבא" half a second later, and the table was
  // gone, silently, with the client watching. beforeunload never saw any of it — that fires for a
  // closing tab, not for a client-side route change.
  //
  // Closing sends it now rather than lengthening the window: the write outlives the component, and
  // a save that has already been decided on should not depend on the screen staying mounted to
  // finish. The next screen's read waits for it (whenSaved, lib/events/use-workspace.tsx) instead of
  // being queued in front of it and drawing the drawing as it was (SK-7).
  useEffect(() => {
    saves.listen(setSaveState);
    return () => saves.close();
  }, [saves]);

  const retrySave = useCallback(() => saves.retry(), [saves]);

  useEffect(() => {
    onSaveState?.(saveState);
  }, [saveState, onSaveState]);

  // Warn before leaving while a write is still pending or has failed — don't let a plan slip away unsaved.
  useEffect(() => {
    if (saveState === "saved") return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [saveState]);

  /** A קאנט's sides, as the picker on the plan and the panel's "צדדים" pick them: sides of its RUN
   *  (kantRunIn). On a block that makes one outline they are the outline's, stored as shares of its
   *  box on every קאנט of the band at once (setKantBlockSides, EVE-160); on a table alone, its own
   *  (setPlacementEdgeSides). One undo entry either way. */
  const setKantSides = useCallback(
    (id: string, sides: number[] | undefined) => {
      const p = doc.placements.find((x) => x.id === id);
      const run = p ? kantRunIn(doc, p) : undefined;
      if (run?.block) {
        const points = sides ? kantSidePoints(run.table, sides, run.block.widthMm, run.block.depthMm) : null;
        // Taken in the block's frame NOW (its first member's facing): each placement keeps it.
        act({ type: "setKantBlockSides", ids: [...run.block.group], points, frame: run.rotation });
      } else act({ type: "setPlacementEdgeSides", id, sides: sides ?? null });
    },
    [act, doc],
  );
  /** The colour fields' three ways into the history (EVE-186, lib/studio/colour-writes.ts): a pick is
   *  one entry, a drag in the picker ONE entry whatever its length, and its end closes it. Built from
   *  this history and its gesture flag, and handed to the inspector as they are. */
  const docWrites = useMemo(() => designWrites({ update: setHistory, gesture: gestureOpen, tidy: prunePerches }), []);

  // A save refused because the drawing changed elsewhere: say so, and read it again (the restore
  // effect above takes the new drawing, its revision and a fresh undo history).
  useEffect(() => {
    conflicted.current = () => {
      showHint("השרטוט עודכן ממקום אחר - נטען מחדש");
      retryWorkspace();
    };
  });
  const showHint = (msg: string) => {
    setHint(msg);
    clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setHint(null), 2600);
  };

  /** What is overhead on this sketch, as a height (lib/venues/roofs.ts — rail.ts defaultRailHeight's
   *  hook): read when a rod is placed, never per render — the venue as this event arranged it, every
   *  zone on the property, and the pergolas hired into this drawing. */
  const sketchRoofOf = () => roofHeightAt(arrangedStructure(plan.structure, doc), plan.all, sketchPergolas(doc.placements, (v) => resolve(v)?.product));

  /** Begin drawing cloth in the air on the canvas (lib/studio/ceiling-cloth.ts): a new sail or drape
   *  dropped off the rail (its drop is the first point), or a placed one drawn again from its bar.
   *  Nothing is added until the drawing ends — one entry, and Escape leaves the plan untouched. */
  const startClothDraw = (draw: { kind: "sail" | "run" | "canopy"; productId?: string; placementId?: string; start?: Point; tool?: boolean }) => {
    // The armed row lets go (the pane takes every click from here), and so does a rod being drawn.
    // What to do next is said by the standing pill over the canvas (the HintRow's cloth pill).
    setArmedId(null);
    setRodDraw(null);
    // eslint-disable-next-line react-hooks/purity -- runs in a handler, never during render: the id only makes a re-arm a new tool
    setClothDraw({ ...draw, id: Date.now() });
  };
  // THE FLOWER AREA TOOL (EVE-211): the pen, the surface it draws on and the mix it fills with (absent =
  // the one mixForNewArea picks); and a drawn shape waiting for the studio's first mix, never in the document.
  /** The pen for an area kept clear of tables is out, in this shape (lib/venues/clear-area.ts). */
  const [clearTool, setClearTool] = useState<DrawShape | null>(null);
  const [areaTool, setAreaTool] = useState<{ surface: AreaSurface; shape: DrawShape; productId?: string } | null>(null);
  const [areaDraft, setAreaDraft] = useState<{ surface: AreaSurface; shape: FlowerAreaShape } | null>(null);
  /** The drawing ended: the new sail or drape placed on its rail, or the redrawn one's rail replaced
   *  — keeping what was typed for it (heights, width, sag, scallops). */
  /** A rod drawn with the rod tool: a BARE ROD of the row along what was drawn — straight, a ר or
   *  more — at the height of what is overhead, as thick as the row is deep. Shift on the last point
   *  keeps the tool for the next rod. */
  const finishRodTool = (points: Point[], keep?: boolean) => {
    const tool = rodTool;
    // eslint-disable-next-line react-hooks/purity -- runs in a handler, never during render
    setRodTool(tool && keep ? { ...tool, id: Date.now() } : null);
    const product = tool ? productById(tool.productId) : undefined;
    if (!product || points.length < 2) return;
    const id = uid();
    // Under a roof a new rod follows the ceiling (withNewRodHeight — "עד התקרה"); 2.4 m under open sky.
    const rail = withNewRodHeight(rodWithThick({ type: "rod", points, heightMm: defaultRailHeight(points[0], sketchRoofOf()) }, product.dimensions.depthMm || 0), sketchRoofOf());
    const xs = points.map((q) => q.x);
    const ys = points.map((q) => q.y);
    const position = { x: Math.round((Math.min(...xs) + Math.max(...xs)) / 2), y: Math.round((Math.min(...ys) + Math.max(...ys)) / 2) };
    act({ type: "addPlacement", placement: { id, variantId: defaultVariantId(product), layer: product.layer, quantity: 1, rotation: 0, scale: 1, position, rail } });
    landNew([{ kind: "placement", id }]);
    setSelected([{ kind: "placement", id }]);
    showHint("המוט הונח - גוררים עליו וילון, או ״תליית וילון על המוט״ בסרגל");
  };
  const finishClothDraw = (points: Point[], keep?: boolean) => {
    const draw = clothDraw;
    // The swag tool goes on to the next swag while Shift is held (the armed row's "Shift — עוד").
    setClothDraw(draw?.tool && keep ? { ...draw, start: undefined, id: Date.now() } : null);
    if (!draw || points.length < 2) return;
    const roof = sketchRoofOf();
    const was = draw.placementId ? doc.placements.find((x) => x.id === draw.placementId) : undefined;
    let rail: Rail;
    if (draw.kind === "sail") {
      // The pane put every point where its tie lands (a wall, a thing's corner, a post); read each
      // tie back off its point against the same walls and things.
      const tctx = { structure: plan.structure, candidates: tieCandidates(arrangedStructure(plan.structure, doc).features, doc, (v) => resolve(v)?.product) };
      rail = newSail(points.slice(0, SAIL_MAX_TIES).map((q) => snapTie(q, tctx, 3)), (q) => defaultClothHeight(q, roof));
    } else if (draw.kind === "run")
      // A NEW drape is ONE swag from point to point, each end at the height of what is over it (a
      // roof at one end, open sky at the other); one drawn again keeps its own curve (redrawnCloth).
      // An end put on another swag's end hangs from the same hook, at that end's height.
      if (was) rail = newRun(points[0], points[1], defaultClothHeight(points[0], roof));
      else {
        const others = doc.placements.map((x) => railOf(x));
        rail = newSwag(points[0], points[1], endHeightAt(points[0], others) ?? defaultClothHeight(points[0], roof), endHeightAt(points[1], others) ?? defaultClothHeight(points[1], roof));
      }
    else rail = newCanopy(points, defaultClothHeight(points[0], roof));
    const prior = was ? railOf(was) : null;
    // A star drawn again is the swag's drag from its centre out to its rim, and stays a star.
    if (prior?.type === "star" && rail.type === "run") rail = starRedrawn(prior, rail);
    else if (prior) rail = redrawnCloth(prior, rail);
    if (was) {
      act({ type: "setPlacementRail", id: was.id, rail });
      setSelected([{ kind: "placement", id: was.id }]);
      return;
    }
    const product = draw.productId ? productById(draw.productId) : undefined;
    if (!product) return;
    const id = uid();
    const at = { x: Math.round(points.reduce((n, q) => n + q.x, 0) / points.length), y: Math.round(points.reduce((n, q) => n + q.y, 0) / points.length) };
    act({ type: "addPlacement", placement: { id, variantId: defaultVariantId(product), layer: product.layer, quantity: 1, rotation: 0, scale: 1, position: at, rail } });
    setSelected([{ kind: "placement", id }]);
  };

  // F-3.3: auto-running table numbering, editable per table. Off the numbers the plan SHOWS — a
  // block's own number, not the hidden ones of its members, and no unnumbered table (groups.ts).
  // Past every number a table or a seated banquette shows, and every number a banquette holds.
  const nextNumber = useCallback(() => nextTableNumber(doc, benchOf), [doc]);

  // Where a dropped item lands depends on what it is (CategoryDef.anchor), not on where the pointer
  // happened to be: a drape goes onto the nearest wall, a cloth onto the table under it, everything
  // else stays exactly where it was let go.
  /** The banquette under a point, if any: which stage, which of its edge items. */
  const benchAt = (x: number, y: number): { stageId: string; itemId: string } | null => {
    for (const p of doc.placements) {
      if (!p.stage) continue;
      for (const it of p.stage.stairs ?? []) {
        if (edgeKind(it) !== "bench") continue;
        const shape = edgeItemShape(p.stage, it, deckOf);
        if (!shape) continue;
        const poly = shape.polygon.map((q) => toRoom(p as StagePlacement, q));
        if (polygonsOverlap(poly, [
          { x: x - 1, y: y - 1 },
          { x: x + 1, y: y - 1 },
          { x: x + 1, y: y + 1 },
          { x: x - 1, y: y + 1 },
        ]))
          return { stageId: p.id, itemId: it.id };
      }
    }
    return null;
  };

  /** Put one of `productId` down at (x, y). True when something landed — false when the item said
   *  why it could not (a cloth over bare floor, a drape with no wall), which click-to-place needs
   *  to tell a placement from a refusal. */
  /** A TABLE SET (isTableSet) let go over a table: its parts set out on that table — its whole block —
   *  about the point it was let go at, in the table's frame (so a row saved along one table runs
   *  along the next), each kept on the top; a cloth becomes the table's one cloth; what hung over the
   *  table it was saved from hangs over this one. The table is frozen where it was drawn first, so
   *  nothing already on it jumps. One entry; the set is left selected. */
  const dropTableSet = (product: Product, set: Composition, x: number, y: number): boolean => {
    const t = tableUnder(doc.tables, { x, y });
    const s = t ? dressSurface(t.id) : null;
    if (!t || !s) {
      showHint(`״${product.name}״ הוא סט לשולחן - מניחים אותו על שולחן`);
      return false;
    }
    const at = toTableFrame(s.frame, { x, y });
    const actions: Action[] = [];
    const picked: SelectionRef[] = [];
    const placed: { id: string; local: DocPoint }[] = [];
    for (const part of set.placements) {
      const { id: _i, tableId: _t, over: _o, groupId: _g, order: _r, ...rest } = part;
      void _i; void _t; void _o; void _g; void _r;
      const local = { x: at.x + part.position.x, y: at.y + part.position.y };
      if (part.layer === "ceiling") {
        const room = fromTableFrame(s.frame, local);
        const over = tableUnder(s.members, room)?.id ?? t.id;
        const id = uid();
        actions.push({ type: "addPlacement", placement: { ...rest, id, layer: "ceiling", over, position: positionHungAt(part, room) } });
        picked.push({ kind: "placement", id });
        continue;
      }
      if (resolve(part.variantId)?.anchor === "table") {
        for (const m of s.members) {
          const worn = coverOf(doc, m.id);
          if (worn) {
            if (worn.variantId !== part.variantId) actions.push({ type: "setPlacementVariant", id: worn.id, variantId: part.variantId });
          } else actions.push({ type: "addPlacement", placement: { ...rest, id: uid(), layer: "table", tableId: m.id, position: { x: 0, y: 0 } } });
        }
        continue;
      }
      const id = uid();
      const size = chipBox(part);
      const kept = clampToTable(s.box, size, local);
      actions.push({ type: "addPlacement", placement: { ...rest, id, layer: "table", tableId: s.place(kept, size).tableId, position: { x: 0, y: 0 } } });
      placed.push({ id, local: kept });
      picked.push({ kind: "placement", id });
    }
    if (placed.length) actions.push(s.write([...s.chips.map((sp) => ({ id: sp.p.id, local: sp.local })), ...placed]));
    batch(actions);
    setSelected(picked);
    showHint(`״${product.name}״ הונח על ${tableLabel(doc, t)}`);
    return true;
  };

  /** A table set saved off a whole table (Composition.frame — an "עיצוב שולחן"), let go over a
   *  table: worn by it, its whole block, in place of what it wore — the panel's "במקום מה שעליו".
   *  Ctrl+Z gives the old dressing back. */
  const dropDesign = (product: Product, x: number, y: number): boolean => {
    const t = tableUnder(doc.tables, { x, y });
    if (!t) {
      showHint(`״${product.name}״ הוא עיצוב שולחן - מניחים אותו על שולחן`);
      return false;
    }
    return wearSet(product, t.id, "replace");
  };

  const dropProduct = (productId: string, x: number, y: number): boolean => {
    // The rail's "שורות כיסאות" card carries its chair behind a prefix (lib/studio/drag-payload.ts).
    const tool = rowsTool(productId);
    const product = productById(tool.productId);
    if (!product) return false;

    // An area mix is an amount per m², not a thing to put down: letting one go takes up the area tool.
    if (isAreaMix(product)) {
      showHint(`״${product.name}״ ממלא אזור - ציירו את האזור על התוכנית`);
      startAreaTool(product.id);
      return false;
    }

    // Dressing a table: what is let go lands on IT (its block) or hangs over it — never on a table or
    // the floor behind the scrim, where it was added unseen and became the selection.
    if (dressingIds.size > 0) {
      const onDressed =
        product.layer === "table"
          ? (() => {
              const t = tableUnder(doc.tables, { x, y });
              return !!t && dressingIds.has(t.id);
            })()
          : product.layer === "ceiling" && !CATEGORY_BY_ID[product.category]?.anchor
            ? (() => {
                const under = tableUnderHang(doc, hangTargetsOf(doc, arrangedStructure(plan.structure, doc)), { x, y });
                return !!under && dressingIds.has(under);
              })()
            : false;
      if (!onDressed) {
        showHint(product.layer === "table" || product.layer === "ceiling" ? "בעיצוב שולחן - מניחים על השולחן שבעיצוב (Esc ליציאה)" : "בעיצוב שולחן - לצאת (Esc) כדי להניח על התוכנית");
        return false;
      }
    }

    // A COMPOSITE (lib/catalog/composition.ts) lands as its PARTS — pasted about the point it was let
    // go at, re-id'd, renumbered and regrouped exactly as a copied selection pastes — tagged as ONE
    // placed composite (lib/design-document/composites.ts, EVE-125): selected, moved and turned as one,
    // and packed and quoted as the composite row until the designer breaks it apart (״פירוק״), when
    // they are ordinary tables and items counted one by one.
    if (product.composition && isTableSet(product.composition))
      return product.composition.frame ? dropDesign(product, x, y) : dropTableSet(product, product.composition, x, y);
    if (product.composition) {
      const pasted = pasteInto(clipOf(product.composition), { dx: Math.round(x), dy: Math.round(y), firstNumber: nextNumber(), newId: uid });
      if (clipCount(pasted) === 0) {
        showHint(`ב${product.name} אין רכיבים להניח`);
        return false;
      }
      const compositeId = uid();
      addClip({ ...tagComposite(pasted, compositeId), composites: [{ id: compositeId, productId: product.id }] });
      return true;
    }
    // A SAVED PLACE SETTING (״סט כלי שולחן״, EVE-132): worn whole by the table under the pointer — its
    // block too — in place of the setting it had. Off a table it has nowhere to go.
    if (product.category === "place-settings") {
      const t = tableUnder(doc.tables, { x, y });
      const unit = t ? unitOf(units, t.id) : undefined;
      const set = cleanSetting(product.appearance?.setting);
      if (!t || !unit) {
        showHint(`״${product.name}״ הוא סט כלי שולחן - מניחים אותו על שולחן`);
        return false;
      }
      if (!set) {
        showHint(`בסט ״${product.name}״ אין חלקים`);
        return false;
      }
      act({ type: "setTableSetting", ids: unit.ids, setting: wornFrom(set, product.id) });
      setSelected(unit.ids.map((tid) => ({ kind: "table" as const, id: tid })));
      setSettingPick(null);
      showHint(`״${product.name}״ ערוך על ${tableLabel(doc, t)}, בכל המקומות`);
      return true;
    }
    // A SETTING PIECE (a plate, a glass, a fork…) let go on a seated table joins the table's setting
    // where it fell, in front of the nearest place — and so at EVERY place of the table (its block).
    // On a table with no seats, or off every table, it lands as any item does.
    if (isSettingPiece(product.category)) {
      const t = tableUnder(doc.tables, { x, y });
      const unit = t ? unitOf(units, t.id) : undefined;
      const places = unit ? unitPlaces(doc, unit) : [];
      if (t && unit && places.length > 0) {
        const place = nearestSeat(places, { x, y });
        const pieceId = uid();
        act({
          type: "setTableSetting",
          ids: unit.ids,
          setting: addPiece(unitSetting(doc.tables, unit.ids)?.setting, places[place], { x, y }, defaultVariantId(product), product.category, () => pieceId),
        });
        setSelected(unit.ids.map((tid) => ({ kind: "table" as const, id: tid })));
        setSettingPick({ tableId: unit.ids[0], pieceId, place });
        showHint(`״${product.name}״ נוסף לסט - בכל ${places.length} המקומות`);
        return true;
      }
    }
    const cat = CATEGORY_BY_ID[product.category];
    const id = uid();
    const variantId = defaultVariantId(product);
    const base = { id, variantId, layer: product.layer, quantity: 1, rotation: 0, scale: 1 };

    // A BLOCK OF CHAIRS IN ROWS — five rows of five, centred where it was let go, counted as the
    // chairs it is (lib/design-document/chair-rows.ts). Its bar sets the rows.
    if (tool.rows && product.category === "chairs") {
      const rows = cleanRows(NEW_BLOCK);
      act({ type: "addPlacement", placement: { ...base, position: { x, y }, rows, quantity: chairRowsCount(rows) } });
      landNew([{ kind: "placement", id }]);
      setSelected([{ kind: "placement", id }]);
      return true;
    }

    // A TABLE IS NOT A PLACEMENT. Dropping one mints a DesignTable — the thing that carries a
    // number, wears a cloth, groups a smart-apply and prints on the placement map — rather than
    // another object standing on the floor. This is the path the three toolbar buttons used to be,
    // with the difference that matters: the table now knows which catalog row it is, so it is
    // priced, ordered and drawn as the item its own studio owns (see DesignTable.variantId).
    if (product.category === "tables") {
      act({
        type: "addTable",
        table: { id, number: nextNumber(), position: { x, y }, rotation: 0, ...tableFields(product) },
      });
      landNew([{ kind: "table", id }]);
      setSelected([{ kind: "table", id }]);
      return true;
    }

    // A SAIL is drawn tie by tie from the drop (spec 2026-11-07 §6.3) and a CEILING DRAPE is DRAGGED
    // from point to point (2026-11-13: the drop only takes the tool up — where it fell is not an end)
    // — placed when the drawing ends. An area of swags is the drape's bar's "פריסה על שטח".
    if (isCeilingClothCategory(product.category)) {
      if (product.category === "sails") startClothDraw({ kind: "sail", productId: product.id, start: { x, y } });
      else startClothDraw({ kind: "run", productId: product.id, tool: true });
      return true;
    }

    if (cat?.anchor === "wall") {
      // On the nearest WALL, or the nearest SIDE of a thing tall enough to hang from (a building, a
      // tall bar or backdrop, a hired stage — lib/studio/rail.ts sideCandidates), whichever is nearer
      // the drop; the whole of it, which is the normal case and the one worth defaulting to — the two
      // end grips shorten it from there. With neither in the room (an open lawn), it stands on a rod
      // of its own, 3 m along the drop at the rod's height; the bar's "תלייה על מוט" draws any drape
      // a rod post by post (spec §6.1, §6.2).
      // Only the rails the row's CATEGORY takes (CategoryDef.rails — absent = every one).
      const takes = (t: Rail["type"]) => !cat.rails || cat.rails.includes(t);
      // An LED STRIP (spec 2026-11-07 §7.1, lib/venues/led.ts): the nearest wall at the floor line, or
      // the nearest side of anything with height — a 40cm deck's edge, a bar's counter — whichever is
      // nearer; with neither, a run through the drop at a rod's height. Its bar types the rest.
      if (isLedStrip(product)) {
        const led = ledDropRail(
          plan.structure,
          { x, y },
          nearestWall(plan.structure, { x, y }),
          ledSideCandidates(arrangedStructure(plan.structure, doc).features, doc, (v) => resolve(v)?.product),
          defaultRailHeight({ x, y }, sketchRoofOf()),
          takes,
        );
        if (!led) {
          showHint("אין קיר או צד להניח עליו את הפס");
          return false;
        }
        act({ type: "addPlacement", placement: { ...base, position: { x, y }, rail: led } });
        landNew([{ kind: "placement", id }]);
        setSelected([{ kind: "placement", id }]);
        return true;
      }
      // At what is overhead where it lands (lib/venues/roofs.ts): a zone's ceiling, a building's
      // roof, the venue's pergola or a hired one in this sketch — the rod's 2.4 m under open sky.
      const rodHeightMm = defaultRailHeight({ x, y }, sketchRoofOf());
      // THE ROD ITSELF (the built-in מוט וילון — lib/studio/rail.ts isRodRow): a BARE ROD through the
      // drop, as long as its row is wide and as thick as its row is deep (rodDropLength); its bar types both, its posts
      // drag, and a curtain let go on it is hung there (below).
      if (isRodRow(product)) {
        const rail = withNewRodHeight(rodAt({ x, y }, rodDropLength(product.dimensions.widthMm), rodHeightMm, product.dimensions.depthMm || undefined), sketchRoofOf());
        act({ type: "addPlacement", placement: { ...base, position: { x, y }, rail } });
        landNew([{ kind: "placement", id }]);
        setSelected([{ kind: "placement", id }]);
        showHint("המוט הונח - גוררים עמוד כדי להאריך, וגוררים עליו וילון כדי לתלות");
        return true;
      }
      // A CURTAIN goes to what is in reach of the drop (lib/studio/rail.ts curtainDrop): a bare rod it
      // was let go on (it is hung there), else the nearer of the nearest wall and the nearest side
      // within a few metres; in the open it stands on a rod of its own, where it was dropped.
      const landing = curtainDrop({
        p: { x, y },
        wall: nearestWall(plan.structure, { x, y }),
        side: nearestSideRail(sideCandidates(arrangedStructure(plan.structure, doc).features, doc, (v) => resolve(v)?.product), { x, y }),
        rod: nearestBareRod(doc.placements, (v) => isRodRow(resolve(v)?.product), { x, y }),
        takes,
        rodHeightMm,
      });
      if (!landing) {
        showHint("אין קיר לתלות עליו - שרטטו את המתחם ב״אולמות״");
        return false;
      }
      if (landing.kind === "adopt") {
        // ON A BARE ROD: the rod's placement becomes the curtain's — same id, same rail — so there is
        // one thing on the plan, a curtain on its rod, billed with its rod as every rod curtain is
        // (never a remove + add: nothing to re-link, one undo entry).
        act({ type: "setPlacementVariant", id: landing.placementId, variantId });
        setSelected([{ kind: "placement", id: landing.placementId }]);
        showHint(`${product.name} - על המוט`);
        return true;
      }
      act({
        type: "addPlacement",
        placement: { ...base, position: { x, y }, rail: landing.rail.type === "rod" ? withNewRodHeight(landing.rail, sketchRoofOf()) : landing.rail },
      });
    } else if (product.layer === "table") {
      const t = tableUnder(doc.tables, { x, y });
      if (!t) {
        // Not on a table — on a stage's banquette, then? It is a surface to dress, like a table.
        const bench = benchAt(x, y);
        if (bench) {
          act({ type: "addPlacement", placement: { ...base, position: { x, y }, perch: bench } });
          setSelected([{ kind: "placement", id }]);
          return true;
        }
        showHint("הניחו פריט עיצוב על שולחן או על בנקט של במה");
        return false;
      }
      // A table wears ONE cloth: dropping a second onto a dressed table recolours the one that is
      // already there rather than stacking. Not a remove+add — that would record the removal as a
      // deliberate divergence and make the next "on all tables" skip this table (F-5.3).
      // (A runner is not a cloth — it lies on top of one: isRunner, lib/catalog/categories.ts.)
      // A CLOTH goes on the whole table the designer sees — every half of a grouped head table, not
      // the one under the pointer — and in place of whatever cloth each half already wears, of this
      // product or another: recoloured, never a second one (a second cloth is billed and packed, and
      // never drawn). A drop is explicit, so it lands on a table a smart-apply was told to skip too
      // (addPlacement clears that exception).
      if (anchorOf(product) === "table") {
        const members = t.groupId ? doc.tables.filter((x) => x.groupId === t.groupId) : [t];
        batch(
          members.flatMap((m): Action[] => {
            const worn = coverOn(doc, m.id);
            if (worn) return worn.variantId === variantId ? [] : [{ type: "setPlacementVariant", id: worn.id, variantId }];
            return [{ type: "addPlacement", placement: { ...base, id: uid(), tableId: m.id, position: { x: 0, y: 0 } } }];
          }),
        );
        setSelected(expandToGroups(doc, [{ kind: "table", id: t.id }]));
        return true;
      }
      // AN ARRANGEMENT AND ITS VESSEL (lib/catalog/vessel.ts): an arrangement let go over a vase
      // already on the table goes INTO it — the vase's placement becomes the arrangement standing in
      // that vase, at its place — and a vase let go over an arrangement goes under it. One item
      // either way, packed and counted as the two it is.
      {
        const members = t.groupId ? doc.tables.filter((x) => x.groupId === t.groupId) : [t];
        const under = (ok: (q: Placement) => boolean): Placement | undefined => {
          let best: { p: Placement; d: number } | undefined;
          for (const m of members) {
            const local = toTableFrame(m, { x, y });
            for (const sp of spotsOn(m)) {
              if (!ok(sp.p)) continue;
              const d = Math.hypot(local.x - sp.local.x, local.y - sp.local.y);
              if (d <= Math.max(sp.box.widthMm, sp.box.depthMm) / 2 + 40 && (!best || d < best.d)) best = { p: sp.p, d };
            }
          }
          return best?.p;
        };
        if (takesVessel(product)) {
          const vase = under((q) => isVessel(resolve(q.variantId)?.product));
          if (vase) {
            batch([
              { type: "setPlacementVariant", id: vase.id, variantId },
              { type: "setPlacementVessel", ids: [vase.id], vessel: vase.variantId },
              ...((vase.scale || 1) !== 1 ? [{ type: "setPlacementScale" as const, id: vase.id, scale: 1 }] : []),
            ]);
            setSelected([{ kind: "placement", id: vase.id }]);
            showHint(`${product.name} - בתוך ${resolve(vase.variantId)?.label ?? "הכלי"}`);
            return true;
          }
        }
        if (isVessel(product)) {
          const holder = under((q) => takesVessel(resolve(q.variantId)?.product));
          if (holder) {
            act({ type: "setPlacementVessel", ids: [holder.id], vessel: variantId });
            setSelected([{ kind: "placement", id: holder.id }]);
            showHint(`${resolve(holder.variantId)?.label ?? "הסידור"} - בתוך ${product.name}`);
            return true;
          }
        }
      }
      // On the table being dressed, or one already arranged by hand, it stands WHERE IT WAS LET GO —
      // in the table's own frame, kept on its top. The first such drop onto a table still laid out
      // automatically freezes the items already there where they were drawn, in the same history
      // entry, so nothing jumps. Anywhere else the automatic layout finds it a place.
      // A block arranged by hand (any table of it) takes a drop where it is let go too, on the block's
      // top — dropped onto its one still-automatic table, it used to be laid out on that table alone.
      const blockArranged = !!t.groupId && doc.tables.some((x) => x.groupId === t.groupId && x.arranged);
      const surface = (dressingIds.size > 1 && dressingIds.has(t.id)) || blockArranged ? dressSurface(t.id) : null;
      if (surface?.isBlock) {
        // Dressing a BLOCK: it stands where it was let go on the block's top — the seam of a head
        // table included — on the table of the block under it; the block's items freeze in place.
        const local = clampToTable(surface.box, catalogBox(product), toTableFrame(surface.frame, { x, y }));
        batch([
          { type: "addPlacement", placement: { ...base, tableId: surface.place(local).tableId, position: { x: 0, y: 0 } } },
          surface.write([...surface.chips.map((sp) => ({ id: sp.p.id, local: sp.local })), { id, local }]),
        ]);
      } else if (dressingIds.has(t.id) || t.arranged) {
        const position = clampToTable(tableBox(t), catalogBox(product), toTableFrame(t, { x, y }));
        const freeze: Action[] = t.arranged
          ? []
          : [{ type: "arrangeDressing", tableId: t.id, positions: spotsOn(t).map((sp) => ({ id: sp.p.id, position: sp.local })) }];
        batch([...freeze, { type: "addPlacement", placement: { ...base, tableId: t.id, position } }]);
      } else {
        act({ type: "addPlacement", placement: { ...base, tableId: t.id, position: { x: 0, y: 0 } } });
      }
    } else if (product.category === "stages") {
      // A stage from the rail is a STAGE — stairs, height, levels, resizing in whole decks — not a
      // box. A round or shaped one (a disc, a half-round, a triangle) becomes a stage of its own
      // outline, each curve of it one side the stairs follow (stageFromPiece `round` / `shape`).
      const plain: Placement = { ...base, position: { x, y } };
      const sp = asStage(plain);
      act({ type: "addPlacement", placement: sp ?? plain });
      if (sp) ensureStageParts();
    } else if (product.layer === "ceiling") {
      // Over a table or an element, a chandelier is hung from ITS middle — the shape's visual one
      // (lib/studio/hang.ts) — wherever over it it was let go, and over a TABLE it is linked to
      // that table from then on (Placement.over): the table carries it, its focus mode arranges
      // it. Over bare floor, where it was let go, free.
      const plain: Placement = { ...base, position: { x, y } };
      const targets = hangTargetsOf(doc, arrangedStructure(plan.structure, doc));
      // Over the table being DRESSED it hangs where it was let go — three pendants placed along a
      // head table are three places, not three on its middle — and is that table's.
      const dressed = (() => {
        const under = tableUnderHang(doc, targets, { x, y });
        return under && dressingIds.has(under) ? under : null;
      })();
      const over = dressed ? null : centreOver({ x, y }, targets);
      const hung = dressed ? { ...plain, position: positionHungAt(plain, { x, y }) } : over ? { ...plain, position: positionHungAt(plain, over.point) } : plain;
      const tableId = dressed ?? tableUnderHang(doc, targets, hangPointOf(hung));
      act({ type: "addPlacement", placement: tableId ? { ...hung, over: tableId } : hung });
    } else if (product.category === "stage-benches") {
      // A banquette on its own is set like a table (lib/design-document/bench.ts): chairs along its
      // back, and the next table number — optional, cleared from its bar. With chairs at it, it is
      // their table, so a row shallower than a table (45) lands table-deep (BENCH_TABLE_DEPTH_MM).
      const box = catalogBox(product);
      const sizeMm = box.depthMm < BENCH_TABLE_DEPTH_MM ? { widthMm: box.widthMm, depthMm: BENCH_TABLE_DEPTH_MM } : undefined;
      act({ type: "addPlacement", placement: { ...base, position: { x, y }, bench: { number: nextNumber() }, ...(sizeMm ? { sizeMm } : {}) } });
    } else {
      act({ type: "addPlacement", placement: { ...base, position: { x, y } } });
    }
    // Whatever it is, it is seen: on top of what it was dropped on (landNew). A cloth, a drape or a
    // chandelier is in no floor stack, and this does nothing to it.
    landNew([{ kind: "placement", id }]);
    setSelected([{ kind: "placement", id }]);
    return true;
  };

  // --- selection ---------------------------------------------------------------------------------
  // Shift/Ctrl toggles one ref in or out; a plain click replaces the whole list. Same vocabulary as
  // the hall editor's plan (lib/venues/selection.ts), and the same one the canvas assumes.
  //
  // EVERY PATH THROUGH HERE EXPANDS TO WHOLE GROUPS, which is the whole of what grouping costs:
  // touching one member selects all of them, and from that one line the drag, the delete, the copy
  // and the paste all treat a group as one thing without knowing groups exist. They were already
  // written to work on a list.
  /** The selection minus the venue's own features — everything that is actually IN this document.
   *
   *  A feature is the property's, borrowed for the evening. It can be picked up, dragged and turned
   *  (the document records where this event stood it, and nothing more), but it cannot be grouped
   *  with a table, copied onto the clipboard, or deleted: there is no row here to group, no row to
   *  paste, and deleting the venue's bar from inside one event is not a thing an event may do. So
   *  every operation that edits the DOCUMENT's own objects runs through this, and each one that
   *  drops something says so on screen rather than quietly doing less than was asked.
   *
   *  Moving and turning deliberately do NOT go through it — those are the two things a feature is
   *  here for. */
  const docRefs = useCallback(
    (refs: SelectionRef[]) =>
      refs.filter((r): r is { kind: "table" | "placement"; id: string } => r.kind !== "feature"),
    [],
  );
  const featureRefs = useCallback((refs: SelectionRef[]) => refs.filter((r) => r.kind === "feature"), []);

  // --- locking ------------------------------------------------------------------------------------
  /** Pinned on this plan (DesignTable.locked / Placement.locked): what every move, turn, flip,
   *  alignment and delete here passes over — the canvas refuses the drag and the handles itself. */
  const isLockedRef = useCallback(
    (r: SelectionRef) =>
      r.kind === "table" ? !!doc.tables.find((t) => t.id === r.id)?.locked : r.kind === "placement" ? !!doc.placements.find((p) => p.id === r.id)?.locked : false,
    [doc.tables, doc.placements],
  );
  /** The selection less its locked members — what the verbs below act on. */
  const unlocked = useMemo(() => selected.filter((r) => !isLockedRef(r)), [selected, isLockedRef]);
  /** Lock or free every selected table and item (Ctrl+Shift+L, the "…" row, the right-click row):
   *  all locked → freed; anything free → the lot locked. One entry. */
  const toggleLock = useCallback(() => {
    const own = docRefs(selected);
    if (own.length === 0) return;
    const locked = !own.every(isLockedRef);
    act({ type: "setLocked", refs: own, locked });
    showHint(locked ? (own.length === 1 ? "נעול במקום - בלי גרירה, ידיות או מחיקה" : `${own.length} פריטים נעולים במקום`) : own.length === 1 ? "הנעילה שוחררה" : "הנעילה שוחררה");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, docRefs, isLockedRef, act]);
  const lockPanel: LockPanel | null = useMemo(() => {
    const own = docRefs(selected);
    return own.length > 0 ? { locked: own.every(isLockedRef), onToggle: toggleLock } : null;
  }, [selected, docRefs, isLockedRef, toggleLock]);

  // A STAGE GROUP collapses to the member clicked. A group of stages is one thing to drag, but the
  // tools that belong to one stage — its levels, a flight on one of its sides, its outline, an exact
  // size — need that one stage to be the selection; so a plain click on a member of a stage group
  // that is ALREADY the selection picks that stage alone, and its own bar appears (with "חזרה
  // לקבוצה"; Esc does the same). The press that selects a group and the click that follows it both
  // arrive here (plan-canvas.tsx dragHandlers), so "the group is already selected" is not enough to
  // tell a first click from a second: the press remembers that IT selected the group, and the click
  // after it leaves the group be. Decided OUTSIDE the updater — an updater must be pure (StrictMode
  // runs it twice) — against the selection as of the last render.
  const selectedNow = useRef(selected);
  selectedNow.current = selected;
  const pressExpanded = useRef<string | null>(null);
  // Derived, so a table deleted (or undone away) while it was being dressed simply ends the mode.
  const dressingTable = dressing ? doc.tables.find((t) => t.id === dressing) : undefined;
  /** Every table in front of the scrim: the one being dressed, or — a grouped one — its whole block.
   *  Two tables pushed together for a head table are one table to the designer, and opening half of
   *  it alone (its other half and the block's chairs gone behind the scrim) was opening a table
   *  nobody sits at. */
  const dressingIds = useMemo(() => {
    if (!dressingTable) return new Set<string>();
    if (!dressingTable.groupId) return new Set([dressingTable.id]);
    return new Set(doc.tables.filter((t) => t.groupId === dressingTable.groupId).map((t) => t.id));
  }, [doc.tables, dressingTable]);
  // …and which member of the block the bar is about: the one last picked — the table itself (pick
  // sets it directly: the selection is the whole block, see below), or an item standing on it or
  // hanging over it. Set while rendering (the rail's pattern for derived state), so a click on the
  // other half of a head table hands the bar to that half at once.
  const pickedMember = (() => {
    if (dressingIds.size < 2) return null;
    for (const r of selected) {
      if (r.kind !== "placement") continue;
      const p = doc.placements.find((x) => x.id === r.id);
      const owner = p?.layer === "table" ? p.tableId : p?.layer === "ceiling" ? p.over : undefined;
      if (owner && dressingIds.has(owner)) return owner;
    }
    return null;
  })();
  if (pickedMember && pickedMember !== dressing) setDressing(pickedMember);
  // What a replace, an undo or a removal took off the plan leaves the selection too — a stale id
  // made the next Ctrl+C say it had copied nothing. Set while rendering, like the line above.
  const goneFromPlan = selected.some((r) =>
    r.kind === "table" ? !doc.tables.some((t) => t.id === r.id) : r.kind === "placement" ? !doc.placements.some((p) => p.id === r.id) : false,
  );
  if (goneFromPlan)
    setSelected(selected.filter((r) => (r.kind === "table" ? doc.tables.some((t) => t.id === r.id) : r.kind === "placement" ? doc.placements.some((p) => p.id === r.id) : true)));

  const pick = useCallback(
    (ref: SelectionRef | null, additive: boolean) => {
      // Any other press on the sketch lets go of a picked setting piece (a piece's own press never
      // comes here — the setting layer takes it).
      setSettingPick(null);
      let collapse = false;
      if (ref && !additive && ref.kind === "placement") {
        const key = `${ref.kind}:${ref.id}`;
        const cur = selectedNow.current;
        const whole = expandToGroups(doc, [{ kind: ref.kind, id: ref.id }]);
        const wholeSelected = whole.length > 1 && whole.every((w) => cur.some((c) => c.kind === w.kind && c.id === w.id));
        if (!wholeSelected) pressExpanded.current = whole.length > 1 ? key : null;
        else if (pressExpanded.current === key) pressExpanded.current = null;
        else collapse = whole.every((w) => w.kind === "placement" && isStagePiece(doc.placements.find((p) => p.id === w.id)));
      } else pressExpanded.current = null;
      // Dressing a block: a click on one of its tables hands the dressing bar to THAT table — but the
      // selection stays the whole block. Selecting the half alone put the single-table bar up for it,
      // and its rotate, mirror, size, swap, duplicate and delete each acted on half a head table.
      if (ref && !additive && ref.kind === "table" && dressingIds.size > 1 && dressingIds.has(ref.id)) setDressing(ref.id);
      setSelected((cur) => {
        if (!ref) return cur.length ? [] : cur;
        if (collapse) return [ref];
        // A venue feature is in no group and can be in none, so it selects as itself.
        const picked = ref;
        const whole: SelectionRef[] =
          picked.kind === "feature" ? [picked] : expandToGroups(doc, [{ kind: picked.kind, id: picked.id }]);
        if (!additive) return whole;
        // Toggling a member toggles its group: a shift-click that could take one table out of a
        // group-shaped selection would leave a selection no drag could honour.
        const inSelection = cur.some((r) => r.kind === ref.kind && r.id === ref.id);
        if (inSelection) return cur.filter((c) => !whole.some((w) => w.kind === c.kind && w.id === c.id));
        const merged = [...cur];
        for (const w of whole) if (!merged.some((m) => m.kind === w.kind && m.id === w.id)) merged.push(w);
        return merged;
      });
    },
    [doc, dressingIds],
  );

  // A placement on a HIDDEN layer never enters a selection made here — every selection command
  // (below) and the canvas's own marquee both route through this one function, so this is the one
  // place that guarantee has to be written for all of them to inherit it. Without it, a designer
  // could select-similar/select-in-zone/select-layer their way onto something the canvas has
  // stopped drawing entirely (layerVisible off is a hard "not on screen", not a dim — see the
  // render gates in canvas-stage.tsx) and then drag or delete it blind.
  //
  // A table's WORN COVER is the one exception: it draws as the table's own surface regardless of
  // the "on the table" layer's visibility (see the `cloth` prop on TableNode in canvas-stage.tsx,
  // which reads it off `coverByTable` rather than the gated chip list) — so it stays selectable
  // exactly when it stays visible, which now means: when the TABLES plane is on. A venue feature
  // has no chip of its own; only `activeLayer` dims it, which `movable` already excludes on the
  // canvas side.
  const layerHidden = useCallback(
    (r: SelectionRef) => {
      // The tables have a chip of their own now, and it hides the things that belong to a table
      // along with it — a centrepiece left selectable over a table nobody can see is a thing to
      // drag by accident.
      if (r.kind === "table") return !layerVisible.tables;
      // The venue's own furniture stands on the floor and is drawn with it (canvas-stage.tsx), so
      // the floor's eye hides it too — and what is not on screen is not selectable.
      if (r.kind === "feature") return !layerVisible.floor;
      if (r.kind !== "placement") return false;
      const p = doc.placements.find((x) => x.id === r.id);
      if (!p) return false;
      // Keyed the same way canvas-stage.tsx sorts them, so the two cannot disagree about what
      // "belongs to a table" is.
      if (p.layer === "table" && p.tableId)
        return !layerVisible.tables || (resolve(p.variantId)?.anchor !== "table" && !layerVisible.table);
      return !layerVisible[p.layer];
    },
    [doc, layerVisible],
  );

  const pickMany = useCallback(
    (refs: SelectionRef[], additive: boolean, mode: MarqueeMode = additive ? "add" : "replace") => {
      const whole: SelectionRef[] = [...featureRefs(refs), ...expandToGroups(doc, docRefs(refs))].filter(
        (r) => !layerHidden(r),
      );
      const same = (a: SelectionRef, b: SelectionRef) => a.kind === b.kind && a.id === b.id;
      setSelected((cur) => {
        // Ctrl: each thing the band touched flips — in if it was out, out if it was in. A whole
        // group flips together (it was expanded above), so a band across half a block cannot leave
        // a selection no drag could honour.
        if (mode === "toggle") {
          const out = cur.filter((c) => !whole.some((w) => same(w, c)));
          for (const r of whole) if (!cur.some((c) => same(c, r))) out.push(r);
          return out;
        }
        if (mode === "replace") return whole;
        const merged = [...cur];
        for (const r of whole) if (!merged.some((m) => same(m, r))) merged.push(r);
        return merged;
      });
    },
    [doc, docRefs, featureRefs, layerHidden],
  );

  /** Ctrl+A: everything on the plan with a place of its own — the tables, the free-standing items,
   *  the venue's own furniture. Dressing on a table or a banquette belongs to what it stands on and
   *  comes along with it; a drape is in, since a drape can be selected. Hidden planes stay out, as
   *  with every other way of building a selection here. */
  const selectAll = useCallback(() => {
    // Dressing a table: everything on it and over it (its whole block's) — not the room behind the
    // scrim, where a drag of one pendant then moved every table in the hall unseen.
    if (dressingIds.size > 0) {
      pickMany(
        doc.placements
          .filter((p) => (p.layer === "table" && !!p.tableId && dressingIds.has(p.tableId) && resolve(p.variantId)?.anchor !== "table") || (p.layer === "ceiling" && !!p.over && dressingIds.has(p.over)))
          .map((p) => ({ kind: "placement" as const, id: p.id })),
        false,
      );
      return;
    }
    pickMany(
      [
        ...doc.tables.map((t) => ({ kind: "table" as const, id: t.id })),
        ...doc.placements.filter((p) => !p.tableId && !p.perch && shownInPass(p)).map((p) => ({ kind: "placement" as const, id: p.id })),
        // Only what this sketch may move (featureMovable) — a column or the floor is the room.
        ...plan.structure.features.filter((f) => featureMovable(f) && !isFeatureRemoved(doc, f)).map((f) => ({ kind: "feature" as const, id: f.id })),
      ],
      false,
    );
  }, [doc, plan.structure.features, pickMany, shownInPass, dressingIds]);

  // --- selection commands -------------------------------------------------------------------------
  // BULK IS A SELECTION PROBLEM. Every operation this screen has -- drag, rotate, delete, style,
  // restack, copy, paste -- already takes a list of refs. Make the list easy to build and each of
  // them becomes a bulk operation without a line of new code apiece; the alternative was a menu of
  // one-off "apply to..." commands, one per operation, each with its own idea of what it applied to.
  const selectSimilar = useCallback(() => {
    const one = selected[0];
    if (!one) return;
    if (one.kind === "table") {
      const type = doc.tables.find((t) => t.id === one.id)?.type;
      if (!type) return;
      pickMany(doc.tables.filter((t) => t.type === type).map((t) => ({ kind: "table" as const, id: t.id })), false);
    } else if (one.kind === "placement") {
      const variantId = doc.placements.find((p) => p.id === one.id)?.variantId;
      if (!variantId) return;
      pickMany(doc.placements.filter((p) => p.variantId === variantId).map((p) => ({ kind: "placement" as const, id: p.id })), false);
    }
  }, [selected, doc, pickMany]);

  const selectInZone = useCallback(() => {
    const zone = plan.zones.find((r) => r.zone.id === zoneFocus);
    if (!zone || zone.boundary.length < 3) return;
    const inside = (p: Point) => pointInPolygon(p, zone.boundary);
    pickMany(
      [
        ...doc.tables.filter((t) => inside(t.position)).map((t) => ({ kind: "table" as const, id: t.id })),
        ...doc.placements
          .filter((p) => !p.tableId && !isRailed(p) && inside(p.position))
          .map((p) => ({ kind: "placement" as const, id: p.id })),
      ],
      false,
    );
  }, [plan.zones, zoneFocus, doc, pickMany]);

  const selectLayer = useCallback(() => {
    if (!activeLayer) return;
    // The tables are their own plane, so "select this plane" means the tables and nothing else —
    // and the floor means what STANDS on the floor, which is the distinction the chip row exists to
    // make. Selecting the floor used to hand back the tables too.
    if (activeLayer === "tables") {
      pickMany(doc.tables.map((t) => ({ kind: "table" as const, id: t.id })), false);
      return;
    }
    pickMany(doc.placements.filter((p) => p.layer === activeLayer).map((p) => ({ kind: "placement" as const, id: p.id })), false);
  }, [activeLayer, doc, pickMany]);

  const sole = selected.length === 1 ? selected[0] : null;
  /** One stage picked out of its group (see pick): the whole group back as the selection — the bar's
   *  "חזרה לקבוצה", and what Esc does before it clears the selection. */
  const backToGroup = useMemo(() => {
    if (sole?.kind !== "placement") return undefined;
    const p = doc.placements.find((x) => x.id === sole.id);
    if (!p?.stage || !p.groupId) return undefined;
    const whole: SelectionRef[] = expandToGroups(doc, [{ kind: "placement", id: p.id }]);
    return whole.length > 1 ? () => setSelected(whole) : undefined;
  }, [sole, doc]);

  /** The design items standing on a table — not its cloth, which is the table's surface. */
  const chipsOn = (tableId: string) =>
    doc.placements.filter((p) => p.layer === "table" && p.tableId === tableId && resolve(p.variantId)?.anchor !== "table");
  /** Where what stands on a table is DRAWN — its own places, or its block's automatic layout when
   *  the block is laid out as one (dressBlockOf). Every reader of positions goes through this. */
  // Read as the plan reads it (a spread HELD while a drag is live, footprint-shape.tsx) — the bar asks on
  // every frame of a drag, and a fresh lay here was the plan's next frame (the re-check of #197); the
  // release's epoch draws the bar again with the spread as it now is.
  const spotsOn = (t: DesignTable) => spotsHeldWhileLive(() => dressingSpots(t, chipsOn(t.id), dressBlockOf(doc.tables, t, chipsOn), true));
  useSyncExternalStore(subscribeSpreadEpoch, spreadEpoch, spreadEpoch);
  /** What hangs OVER a table (Placement.over) — its ceiling design, arranged and applied like its dressing. */
  const hungOn = (tableId: string) => doc.placements.filter((p) => p.layer === "ceiling" && p.over === tableId);
  /** Every table as the designer sees it — a lone table, or a whole BLOCK (./dressing-units.ts) — for
   *  every "make these look like that one": the pattern picker, the applies, the saved designs. Keyed
   *  on the tables and groups (and the catalog the frames are measured from), so dragging a
   *  centrepiece does not rebuild it. */
  const units = useMemo(
    () => unitsOf(doc),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [doc.tables, doc.groups, catalog],
  );
  /** The canvas's hold on setting pieces (EVE-132): a press picks the piece and selects its table's
   *  whole unit; a drag rewrites the unit's setting every frame as ONE undo entry. */
  const settingPieceHandlers = useMemo(
    () => ({
      press: (tableId: string, pieceId: string, place: number) => {
        const u = unitOf(units, tableId);
        setSelected((u?.ids ?? [tableId]).map((id) => ({ kind: "table" as const, id })));
        setSettingPick({ tableId, pieceId, place });
      },
      drag: (ids: string[], setting: PlaceSetting) => drag({ type: "setTableSetting", ids, setting }),
      end: endDrag,
    }),
    [units, drag, endDrag],
  );
  /** The setting piece being edited — only while its table is (one of) the selection and the piece
   *  is still in the setting; anything else is no piece, with nothing to clear. */
  const settingPiece = useMemo(() => {
    if (!settingPick || !selected.some((r) => r.kind === "table" && r.id === settingPick.tableId)) return null;
    const t = doc.tables.find((x) => x.id === settingPick.tableId);
    const unit = t ? unitOf(units, t.id) : undefined;
    // The unit's setting, read as the sketch draws it (unitSetting) — never only the picked member's.
    const setting = unit ? unitSetting(doc.tables, unit.ids)?.setting : undefined;
    const piece = setting?.pieces.find((p) => p.id === settingPick.pieceId);
    return t && unit && setting && piece ? { ...settingPick, table: t, setting, piece, unit } : null;
  }, [settingPick, selected, doc.tables, units]);
  /** Every CLOTH in the catalog, every shade — what an incoming cloth recolours in place of adding a
   *  second one. A table wears one cloth, whatever product it is: spreading cream over a room where
   *  table 5 wears a different product's gold gave table 5 two cloths, both billed and packed. (A
   *  variantless row is placed under its own product id, so that is in the list too.) */
  // The studio's rod row (its first מוט וילון): what a curtain taken down off its rod leaves standing.
  const rodRowVariant = useMemo(() => {
    const row = catalog.find((p) => isRodRow(p) && !p.archived);
    return row ? firstVariantId(row) : undefined;
  }, [catalog]);
  const coverIds = useMemo(() => catalog.filter((p) => anchorOf(p) === "table").flatMap((p) => [p.id, ...p.variants.map((v) => v.id)]), [catalog]);
  /** What a placement is replaced BY on a table it is applied to: any cloth, for a cloth; the
   *  product's other shades, for anything else. */
  const replacesFor = (variantId: string): string[] => (resolve(variantId)?.anchor === "table" ? coverIds : shadesOf(variantId).map((sh) => sh.id));
  /** A table as a thing to hang over, for carrying a ceiling design across tables
   *  (lib/studio/hang-over.ts hungCopy): a grouped table answers with its BLOCK's frame, so two
   *  halves of a head table are one thing to hang the same chandelier over. */
  const overFrameOf = (tableId: string): OverFrame | null => unitOf(units, tableId)?.frame ?? null;


  // One undo puts the whole selection back, however many things were in it.
  //
  // A venue feature in the selection is skipped, not deleted: the bar belongs to the property and an
  // event may only say where it stood, never that it stopped existing. Saying so out loud matters —
  // a Delete that silently took four of five selected things would read as a bug.
  const deleteSelection = useCallback(() => {
    if (selected.length === 0) return;
    // A locked table or item is left standing (DesignTable.locked) — unlock it first.
    const refs = docRefs(unlocked);
    if (refs.length === 0 && docRefs(selected).length > 0 && featureRefs(selected).length === 0) {
      showHint(docRefs(selected).length === 1 ? "הפריט נעול - שחרור הנעילה (Ctrl+Shift+L) לפני מחיקה" : "הפריטים נעולים - שחרור הנעילה (Ctrl+Shift+L) לפני מחיקה");
      return;
    }
    // The venue's own features go out of THIS event's room only (FeaturePlacement.removed) — and
    // only the ones the venue lets a sketch move, which are the only ones a sketch can select. The
    // property keeps them; the end panel's "פריטי מתחם שהוסרו" brings them back.
    const venueOut = featureRefs(selected)
      .map((r) => plan.structure.features.find((f) => f.id === r.id))
      .filter((f): f is NonNullable<typeof f> => !!f && featureMovable(f))
      .map((f) => f.id);
    if (refs.length === 0 && venueOut.length === 0) return;
    // A קאנט of a block's band is the band (EVE-191): the plan draws ONE, and deleting only the
    // picked one handed it to the next קאנט of the block, still drawn. So every קאנט of the band goes
    // with it, in this same batch (one Ctrl+Z puts the band back), but a locked one, and one whose
    // table this delete removes (it goes with its table). One table's קאנט alone: its own panel.
    const goingTables = new Set(refs.filter((r) => r.kind === "table").map((r) => r.id));
    const goesWithTable = (q: Placement) => !!q.tableId && goingTables.has(q.tableId);
    const picked = refs.filter((r) => r.kind === "placement").map((r) => r.id);
    const others = (keep: (q: Placement) => boolean) => kantBandDelete(doc, KANT_LOOK, picked, keep).filter((id) => !picked.includes(id));
    const band = others((q) => !!q.locked || goesWithTable(q));
    const lockedLeft = others(goesWithTable).length - band.length;
    askSeated(refs.map((r) => r.id), () => {
      setSelected([]);
      batch([
        ...refs.map((r): Action => (r.kind === "table" ? { type: "removeTable", id: r.id } : { type: "removePlacement", id: r.id })),
        ...band.map((id): Action => ({ type: "removePlacement", id })),
        ...(venueOut.length ? [{ type: "removeFeatures", featureIds: venueOut } satisfies Action] : []),
      ]);
      if (venueOut.length > 0) showHint(venueOut.length === 1 ? "פריט המתחם הוסר מהסקיצה של האירוע הזה בלבד" : `${venueOut.length} פריטי מתחם הוסרו מהסקיצה של האירוע הזה בלבד`);
      // Every other קאנט of the band locked: nothing more goes, and the band, drawn by a locked one,
      // looks unchanged; say so rather than leave a Delete that seemed to do nothing.
      else if (band.length > 0 || lockedLeft > 0) showHint(lockedLeft === 0 ? "הפס הוסר מכל הבלוק" : lockedLeft === 1 ? "הפס הוסר, מלבד קאנט נעול שנשאר בבלוק ומצייר אותו" : "הפס הוסר, מלבד קאנטים נעולים שנשארו בבלוק ומציירים אותו");
    });
  }, [selected, unlocked, batch, docRefs, featureRefs, plan.structure, doc, askSeated]);

  /** Bring venue features this event took out back into its room, where it last had them. */
  const restoreFeatures = useCallback(
    (featureIds: string[]) => {
      if (featureIds.length === 0) return;
      act({ type: "restoreFeatures", featureIds });
      showHint(featureIds.length === 1 ? "פריט המתחם חזר לסקיצה" : `${featureIds.length} פריטי מתחם חזרו לסקיצה`);
    },
    [act],
  );
  const venueClear = useMemo(() => plan.structure.features.filter((f) => f.kind === "clear").map((f) => CLEAR_REASON_LABEL[clearReasonOf(f)]), [plan.structure]);
  const removedVenueFeatures = useMemo(() => removedFeatures(plan.structure, doc).map((f) => ({ id: f.id, label: f.label || FEATURE_KIND_LABEL[f.kind] })), [plan.structure, doc]);

  // --- clipboard ---------------------------------------------------------------------------------
  // The rules for what a selection amounts to, and what a paste has to do to it, are in
  // lib/studio/clipboard.ts and self-checked there. This is the wiring: the catalog question that
  // file refuses to ask for itself, the zoom-relative offset, and what the designer is told.
  const clipSelected = useCallback(() => {
    if (selected.length === 0) return null;
    // The venue's own features are dropped here: a copy of the property's bar is not a second bar,
    // and pasting one could only mean adding a row to a venue this screen does not edit.
    const raw = copySelection(doc, docRefs(selected), (variantId) => resolve(variantId)?.anchor === "wall");
    // An item copied off a table without it carries where it is DRAWN (its table's frame), so a paste
    // after a cut — the original gone — still knows its spot on an automatically laid-out table.
    const copiedTables = new Set(raw.tables.map((t) => t.id));
    const clip: Clip = {
      ...raw,
      placements: raw.placements.map((p) => {
        if (!p.tableId || copiedTables.has(p.tableId)) return p;
        const t = doc.tables.find((x) => x.id === p.tableId);
        const sp = t ? spotsOn(t).find((x) => x.p.id === p.id) : undefined;
        return sp ? { ...p, position: { x: Math.round(sp.local.x), y: Math.round(sp.local.y) } } : p;
      }),
    };
    const n = clipCount(clip);
    // Nothing copyable means the selection was drapes and only drapes — say so rather than leaving
    // the old clip in place to be pasted later under the impression it was this one.
    if (n === 0) {
      showHint("וילון נמדד על הקיר שלו - אין לו עותק");
      return null;
    }
    return clip;
    // spotsOn reads only `doc` and the catalog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, selected, docRefs]);
  const copy = useCallback(() => {
    const clip = clipSelected();
    if (!clip) return null;
    holdClip(clip);
    lastCopied.current = "plan";
    const n = clipCount(clip);
    showHint(n === 1 ? "הועתק פריט" : `הועתקו ${n} פריטים`);
    return clip;
  }, [clipSelected]);

  /** Every floor thing's turned box, keyed the way the stacker keys them — what tells it which thing
   *  stands on which (autoStack after a drag, and the cargo "to the front" carries). */
  const stackBoxes = useCallback(
    (present: DesignDocumentContent, s: StackEntry[]) => {
      const arranged = arrangedStructure(plan.structure, present);
      const boxes = new Map<string, StackBox>();
      for (const e of s) {
        const g = itemGeometry(present, arranged, plan.structure, e.ref);
        if (g) boxes.set(`${e.ref.kind}:${e.ref.id}`, g.box);
      }
      return boxes;
    },
    [plan.structure],
  );

  /** Things just ADDED — from the rail, by a click, a stage drawn or placed from a template — go on
   *  top of what they landed on, so nothing new is hidden under something already there
   *  (lib/design-document/stacking.ts landOnTop). Folded into the entry that added them: one Ctrl+Z
   *  takes the item and its place in the stack away together. */
  const landNew = useCallback(
    (refs: StackRef[]) => {
      setHistory((h) => {
        const s = floorStack(h.present, classifyStack);
        const assign = landOnTop(s, stackBoxes(h.present, s), refs);
        return assign.length ? amend(h, { type: "restack", assign }) : h;
      });
    },
    [stackBoxes],
  );

  /** The actions that put a re-id'd fragment on the plan — one batch, so one undo entry. */
  const clipActions = (fresh: Clip): Action[] => [
      ...fresh.tables.map((table) => ({ type: "addTable" as const, table })),
      ...fresh.placements.map((placement) => ({ type: "addPlacement" as const, placement })),
      // The members already carry their new groupId, but the group ROW only exists once something
      // creates it — and this is also what gives the pasted block its own number. A block copied
      // whole pastes as another block; the reducer prunes any that arrived with only one member
      // left (a group whose other half was a drape the copy refused).
      ...fresh.groups.map((g) => ({
        type: "group" as const,
        groupId: g.id,
        refs: [
          ...fresh.tables.filter((t) => t.groupId === g.id).map((t) => ({ kind: "table" as const, id: t.id })),
          ...fresh.placements.filter((x) => x.groupId === g.id).map((x) => ({ kind: "placement" as const, id: x.id })),
        ],
        ...(g.number === undefined ? {} : { number: g.number }),
      })),
      // …and a placed composite's row, the same way (lib/design-document/composites.ts).
      ...(fresh.composites ?? []).map((c) => ({
        type: "composite" as const,
        id: c.id,
        productId: c.productId,
        refs: [
          ...fresh.tables.filter((t) => t.compositeId === c.id).map((t) => ({ kind: "table" as const, id: t.id })),
          ...fresh.placements.filter((x) => x.compositeId === c.id).map((x) => ({ kind: "placement" as const, id: x.id })),
        ],
      })),
    ];
  /** A re-id'd fragment put on the plan and selected — what a paste and a loaded sketch share. */
  const addClip = useCallback((fresh: Clip, extra: { actions: Action[]; selected: SelectionRef[] } = { actions: [], selected: [] }) => {
    batch([...clipActions(fresh), ...extra.actions]);
    // On top of what they land on, like anything new (landNew) — a pasted table is not pasted under
    // the stage it was copied from.
    const added = [
      ...fresh.tables.map((t) => ({ kind: "table" as const, id: t.id })),
      ...fresh.placements.filter((x) => !x.tableId).map((x) => ({ kind: "placement" as const, id: x.id })),
    ];
    landNew(added);
    // Selected, and ready to be dragged where it is actually wanted. Table-layer items are left out:
    // they follow their table, so a group drag would carry them twice — unless they ARE the paste
    // (`extra`: design items pasted onto a table on their own).
    setSelected([...added, ...extra.selected]);
  }, [batch, landNew]);

  /** DESIGN ITEMS PASTED ON THEIR OWN — copied off a table without it — land like a pasted table
   *  does: a step further along each time, on a table top, and selected. Onto the table being
   *  dressed (its whole block), else the one table selected, else the table they came from. On the
   *  table they came from they are offset from their originals; on another, at the same RELATIVE
   *  spot (a third of the way along, a third of the way along). The table is frozen where it was
   *  drawn first (its surface `write` sends every item), so nothing else on it jumps. A cloth goes
   *  on as the table's ONE cloth: recolouring what it wears. */
  const pasteDressing = (pairs: { src: Placement; fresh: Placement }[], step: number, unitPx: number): { actions: Action[]; selected: SelectionRef[]; landed: number } => {
    const out: Action[] = [];
    const picked: SelectionRef[] = [];
    // How many found a table to land on: one whose table is gone, with no table picked to take it,
    // is not pasted at all — and must not be counted as pasted (SK-10).
    let landed = 0;
    const tablesPicked = selected.filter((r) => r.kind === "table");
    const pickedUnits = new Set(tablesPicked.map((r) => unitOf(units, r.id)?.key ?? r.id));
    const chosen = dressing ?? (tablesPicked.length && pickedUnits.size === 1 && selected.every((r) => r.kind === "table") ? tablesPicked[0].id : null);
    const byTarget = new Map<string, { src: Placement; fresh: Placement }[]>();
    for (const pr of pairs) {
      const target = chosen ?? (doc.tables.some((t) => t.id === pr.src.tableId) ? pr.src.tableId! : null);
      if (!target) continue;
      byTarget.set(target, [...(byTarget.get(target) ?? []), pr]);
    }
    for (const [target, list] of byTarget) {
      const s = dressSurface(target);
      const toUnit = unitOf(units, target);
      if (!s || !toUnit) continue;
      landed += list.length;
      const placed: { id: string; local: DocPoint }[] = [];
      for (const { src, fresh } of list) {
        // A cloth: the target's one cloth, on every table of it.
        if (resolve(fresh.variantId)?.anchor === "table") {
          s.members.forEach((m, i) => {
            const worn = coverOf(doc, m.id);
            if (worn) {
              if (worn.variantId !== fresh.variantId) out.push({ type: "setPlacementVariant", id: worn.id, variantId: fresh.variantId });
            } else out.push({ type: "addPlacement", placement: { ...fresh, id: i === 0 ? fresh.id : uid(), tableId: m.id, position: { x: 0, y: 0 } } });
          });
          continue;
        }
        const srcT = doc.tables.find((t) => t.id === src.tableId);
        const srcSpot = srcT ? spotsOn(srcT).find((sp) => sp.p.id === src.id) : undefined;
        let room = srcSpot?.at ?? (srcT ? fromTableFrame(srcT, src.position) : s.frame.position);
        const fromUnit = srcT ? unitOf(units, srcT.id) : undefined;
        const same = !!fromUnit && fromUnit.key === toUnit.key;
        if (fromUnit && !same) room = relativeSpot(fromUnit.frame, toUnit.frame, room);
        // A thumb's width on screen per paste, the way a table steps — the first paste onto another
        // table lands on the spot itself.
        const d = (same ? step : step - 1) * unitPx;
        const local = clampToTable(s.box, chipBox(fresh), toTableFrame(s.frame, { x: room.x + d, y: room.y + d }));
        out.push({ type: "addPlacement", placement: { ...fresh, tableId: s.place(local).tableId, position: { x: 0, y: 0 } } });
        placed.push({ id: fresh.id, local });
        picked.push({ kind: "placement", id: fresh.id });
      }
      if (placed.length) out.push(s.write([...s.chips.map((sp) => ({ id: sp.p.id, local: sp.local })), ...placed]));
    }
    return { actions: out, selected: picked, landed };
  };

  const paste = useCallback(() => {
    if (asking.current) {
      asking.current.paste = true;
      return;
    }
    const clip = heldClip();
    if (clipCount(clip) === 0) return;
    // A screen-relative step, so a paste lands a thumb's width away whether the whole hall is on
    // screen or one table fills it — and each repeat steps one further out, fanning a run of pastes
    // instead of stacking them.
    const k = nextPasteStep();
    const step = k * PASTE_STEP_PX * mmPerPx.current;
    // TABLES are copied BESIDE their originals, 150cm edge to edge (lib/studio/clipboard.ts
    // pasteOffset; 2026-11-30, the test evaluation): to the right, else the first side where the copy
    // crosses no wall and stands on no table's chairs. A cut — its originals gone — and a clip with no
    // tables keep the screen-sized step.
    const beside = (() => {
      if (heldClipWasCut() || clip.tables.length === 0 || clip.tables.some((t) => !doc.tables.some((x) => x.id === t.id))) return null;
      const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
      for (const t of clip.tables) {
        const b = footprintBounds(tableFootprint(t));
        const r = ((t.rotation ?? 0) * Math.PI) / 180;
        const w = b.w * Math.abs(Math.cos(r)) + b.h * Math.abs(Math.sin(r));
        const d = b.w * Math.abs(Math.sin(r)) + b.h * Math.abs(Math.cos(r));
        box.minX = Math.min(box.minX, t.position.x - w / 2);
        box.maxX = Math.max(box.maxX, t.position.x + w / 2);
        box.minY = Math.min(box.minY, t.position.y - d / 2);
        box.maxY = Math.max(box.maxY, t.position.y + d / 2);
      }
      // Free = the copies' seat rings land on no table's and neither cross a wall nor get there
      // THROUGH one (lib/studio/clipboard.ts copyBlocked).
      const blocked = copyBlocked(
        clip.tables.map((t) => tableHold(t)),
        doc.tables.map((t) => tableHold(t)),
        wallPolylines(plan.structure),
      );
      return pasteOffset({ widthMm: box.maxX - box.minX, depthMm: box.maxY - box.minY }, k, blocked);
    })();
    const fresh = pasteInto(clip, { dx: beside?.dx ?? step, dy: beside?.dy ?? step, firstNumber: nextNumber(), newId: uid, ...(heldClipWasCut() ? { taken: new Set([...doc.tables, ...doc.placements].map((x) => x.id)) } : {}) });
    // What stood on a table that was NOT copied with it is pasted onto a table top (pasteDressing),
    // not back over its original where nobody could see it, and not left unselected.
    const pastedTables = new Set(fresh.tables.map((t) => t.id));
    const loose = (p: Placement) => !!p.tableId && !pastedTables.has(p.tableId);
    const pairs = fresh.placements.flatMap((p, i) => (loose(p) ? [{ src: clip.placements[i], fresh: p }] : []));
    const extra = pairs.length ? pasteDressing(pairs, k, PASTE_STEP_PX * mmPerPx.current) : undefined;
    const kept = { ...fresh, placements: fresh.placements.filter((p) => !loose(p)) };
    // What actually lands: design items whose table is gone, with no table picked to put them on,
    // land nowhere — said so, and the selection left as it was (SK-10: this said "הודבק פריט" over
    // a paste that added nothing, and cleared the selection).
    const n = clipCount(kept) + (extra?.landed ?? 0);
    const missed = clipCount(fresh) - n;
    if (n === 0) {
      showHint("אין שולחן להדביק עליו - בחרו שולחן ואז הדביקו");
      return;
    }
    addClip(kept, extra);
    showHint(`${n === 1 ? "הודבק פריט" : `הודבקו ${n} פריטים`}${missed > 0 ? ` · ${missed} בלי שולחן להדביק עליו` : ""}`);
    // pasteDressing reads the document, the selection and the table being dressed — all here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addClip, nextNumber, doc, selected, dressing, units, plan.structure]);

  // The paste that waited for a removal's answer, on the drawing as that answer left it.
  const pasted = useRef(0);
  useEffect(() => {
    if (pasteDue === pasted.current) return;
    pasted.current = pasteDue;
    paste();
  }, [pasteDue, paste]);

  // A cut removes exactly what it TOOK, not what was selected. The two differ by a drape, which
  // copySelection refuses to copy — deleting the selection wholesale would take a curtain off the
  // wall and put nothing on the clipboard to put it back with, which is a cut that loses work.
  //
  // Removing a table already takes its placements with it (see the reducer), so a copied cloth is
  // only removed on its own when its table stayed behind. Doing it twice would be harmless except
  // that removePlacement records a smart-apply exception (F-5.3) against a table about to cease
  // existing — garbage in the document that a later "on all tables" would have to step over.
  const cut = useCallback(() => {
    const clip = clipSelected();
    if (!clip) return;
    // A locked table or item is copied but stays — a cut of it is a copy. What stands on a copied
    // table goes with it (removeTable takes it) or stays with it (a locked one); never on its own.
    const clipTables = new Set(clip.tables.map((t) => t.id));
    const going: SelectionRef[] = [...clip.tables.filter((t) => !t.locked).map((t) => ({ kind: "table" as const, id: t.id })), ...clip.placements.filter((x) => !x.locked).map((x) => ({ kind: "placement" as const, id: x.id }))];
    askSeated(going.map((r) => r.id), () => {
      // Held as a CUT: its originals go, so its paste keeps the small step — a table copy lands 150cm
      // beside its original (pasteOffset), and a cut one has no original to be beside. Only here: a cut
      // that was asked about and called off took nothing, and what was held before it still is.
      holdClip(clip, { cut: true });
      lastCopied.current = "plan";
      setSelected([]);
      batch([
        ...clip.tables.filter((t) => !t.locked).map((t) => ({ type: "removeTable" as const, id: t.id })),
        ...clip.placements
          .filter((x) => !x.locked && (x.tableId === undefined || !clipTables.has(x.tableId)))
          .map((x) => ({ type: "removePlacement" as const, id: x.id })),
      ]);
      const n = clipCount(clip);
      showHint(n === 1 ? "נגזר פריט" : `נגזרו ${n} פריטים`);
    }, { cut: true, more: "הדבקה בסקיצה הזאת מחזירה אותם לשולחן." });
  }, [clipSelected, batch, askSeated]);

  /** "שכפול" — the button form of Ctrl+C, Ctrl+V, and nothing more. It replaced a bespoke
   *  duplicate that rebuilt one table by hand and, in doing so, left its cloth and its centrepiece
   *  behind: a copied table brings what it wears (see copySelection), so going through the
   *  clipboard duplicates the dressed table rather than a bare disc. The guard is the drape case —
   *  a copy that took nothing must not paste whatever was on the clipboard before it. */
  const duplicate = useCallback(() => {
    if (copy()) paste();
  }, [copy, paste]);

  /** "שמירה כפריט מורכב": what is selected — tables with everything they wear and what hangs over
   *  them, and what stands free beside them — as ONE catalog row made of its parts
   *  (lib/catalog/composition.ts), opened in the drawer to be named. Copied exactly as Ctrl+C copies
   *  (copySelection: a drape stays on its wall), and centred on the box the pieces stand in. */
  const composeFromSelection = useCallback(() => {
    if (!canCatalog) return;
    const clip = copySelection(doc, docRefs(selected), (variantId) => resolve(variantId)?.anchor === "wall");
    // Only things that stand ON a table, without the table — a centrepiece and its candlesticks:
    // a TABLE SET (isTableSet), each part's place an offset in the table's frame about the set's
    // middle, so it is laid onto whatever table it is dropped on. They used to count for nothing
    // here (an item on a table left behind dangles), and the save said there was nothing to save.
    const copied = new Set(clip.tables.map((t) => t.id));
    const loose = clip.placements.filter((p) => p.layer === "table" && !!p.tableId && !copied.has(p.tableId));
    if (clip.tables.length === 0 && loose.length > 0) {
      const s = dressSurface(loose[0].tableId!);
      if (!s) return;
      const mine = new Set(s.members.map((m) => m.id));
      const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
      const grow = (at: DocPoint, w: number, d: number) => {
        box.minX = Math.min(box.minX, at.x - w / 2);
        box.maxX = Math.max(box.maxX, at.x + w / 2);
        box.minY = Math.min(box.minY, at.y - d / 2);
        box.maxY = Math.max(box.maxY, at.y + d / 2);
      };
      const parts: { p: Placement; local: DocPoint }[] = [];
      for (const p of loose) {
        if (!mine.has(p.tableId!)) continue;
        if (resolve(p.variantId)?.anchor === "table") {
          parts.push({ p, local: { x: 0, y: 0 } }); // a cloth: the table's own, wherever it lands
          continue;
        }
        const sp = s.chips.find((x) => x.p.id === p.id);
        if (!sp) continue;
        grow(sp.local, sp.box.widthMm, sp.box.depthMm);
        parts.push({ p, local: sp.local });
      }
      for (const p of clip.placements) {
        if (p.layer !== "ceiling" || !p.over || !mine.has(p.over)) continue;
        const local = toTableFrame(s.frame, hangPointOf(p));
        const b = chipBox(p);
        grow(local, b.widthMm, b.depthMm);
        parts.push({ p, local });
      }
      if (!Number.isFinite(box.minX)) {
        showHint("אין כאן מה לשמור כפריט - בחרו שולחנות, או פריטים שעומדים בעצמם או על שולחן");
        return;
      }
      const skipped = clip.placements.length - parts.length;
      const cx = Math.round((box.minX + box.maxX) / 2);
      const cy = Math.round((box.minY + box.maxY) / 2);
      const placements: Placement[] = parts.map(({ p, local }) => {
        const { tableId: _t, over: _o, groupId: _g, order: _r, ...rest } = p;
        void _t; void _o; void _g; void _r;
        const cloth = resolve(p.variantId)?.anchor === "table";
        return { ...rest, position: cloth ? { x: 0, y: 0 } : { x: Math.round(local.x - cx), y: Math.round(local.y - cy) } };
      });
      if (skipped > 0) showHint("נשמרים רק הפריטים שעל השולחן ומעליו - השאר לא נכנסו לסט");
      setDrawer({
        product: {
          id: "",
          name: "",
          styleTags: [],
          ...compositeShell(Math.round(box.maxX - box.minX), Math.round(box.maxY - box.minY)),
          layer: "table",
          composition: { tables: [], placements, groups: [] },
        },
        mode: "composite",
      });
      return;
    }
    const arranged = arrangedStructure(plan.structure, doc);
    const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    const take = (ref: { kind: "table" | "placement"; id: string }) => {
      const g = itemGeometry(doc, arranged, plan.structure, ref);
      if (!g) return;
      box.minX = Math.min(box.minX, g.box.x - g.box.widthMm / 2);
      box.maxX = Math.max(box.maxX, g.box.x + g.box.widthMm / 2);
      box.minY = Math.min(box.minY, g.box.y - g.box.depthMm / 2);
      box.maxY = Math.max(box.maxY, g.box.y + g.box.depthMm / 2);
    };
    for (const t of clip.tables) take({ kind: "table", id: t.id });
    for (const p of clip.placements) if (!p.tableId && !p.perch) take({ kind: "placement", id: p.id });
    if (!Number.isFinite(box.minX)) {
      showHint("אין כאן מה לשמור כפריט - בחרו שולחנות, או פריטים שעומדים בעצמם או על שולחן");
      return;
    }
    const composition = fromSelection(clip, box);
    setDrawer({
      product: { id: "", name: "", styleTags: [], ...compositeShell(Math.round(box.maxX - box.minX), Math.round(box.maxY - box.minY)), composition },
      mode: "composite",
    });
    // dressSurface reads the document and the units, both of which change with `doc`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, selected, docRefs, plan.structure, units, canCatalog]);

  // --- grouping ----------------------------------------------------------------------------------
  // The one group this selection exactly is, if it is one — what the inspector needs in order to
  // show a group's panel rather than a list of things that happen to be selected together.
  const soleGroup = useMemo(
    () => (selected.some((r) => r.kind === "feature") ? undefined : soleGroupId(doc, docRefs(selected))),
    [doc, selected, docRefs],
  );
  /** What the inspector shows for that group — one walk of the members, not three. */
  const groupPanel = useMemo(() => {
    if (!soleGroup) return null;
    const { tables, placements } = membersOf(doc, soleGroup);
    const unit = numberedUnits(doc).find((u) => u.kind === "group" && u.id === soleGroup);
    return {
      id: soleGroup,
      // The number it SHOWS — a block nobody numbered shows its lowest member's, a block of head
      // tables 0 — not only a number stored on the group.
      number: unit?.number,
      tables: tables.length,
      items: placements.length,
      seats: groupSeats(doc, soleGroup),
      seated: people ? (people.byUnit.get(soleGroup) ?? 0) : groupSeated(doc, soleGroup),
      // Counted from the right along the block, as the dressing bar names a member ("שולחן 1 מתוך 2")
      // — the panel's member rows read in this order.
      tableIds: [...tables].sort((a, b) => blockMemberIndex(doc, a) - blockMemberIndex(doc, b)).map((t) => t.id),
      unnumbered: tables.length > 0 && tables.every((t) => t.unnumbered),
      // Its name as a reserve block ("R1"), when every table in it is a reserve table (EVE-175).
      reserve: unit?.reserve,
    };
  }, [doc, soleGroup, people]);

  const groupSelection = useCallback(() => {
    const refs = docRefs(selected);
    if (refs.length < 2) {
      if (selected.some((r) => r.kind === "feature")) showHint("פריטי המתחם לא נכנסים לקבוצה");
      return;
    }
    const groupId = uid();
    // The number the block keeps is the LOWEST its members brought with them. A room numbered 1..12
    // that loses 4 and 5 into one block still reads in order, which is what the number is for; a
    // fresh number off the end would send the crew looking for table 13 in the middle of the room.
    // The number each SHOWS — a table pulled out of another block shows that block's, not the one
    // hidden underneath it — and none from a table out of the numbering.
    const numbers = refs
      .filter((r) => r.kind === "table")
      .map((r) => doc.tables.find((t) => t.id === r.id))
      .filter((t): t is DesignTable => !!t && !t.unnumbered)
      .map((t) => tableNumber(doc, t));
    const positive = numbers.filter((n) => n > 0);
    // Head tables pushed together are the head table still (0), not a block with no name.
    const number = positive.length ? Math.min(...positive) : numbers.length ? 0 : undefined;
    act({ type: "group", groupId, refs, ...(number === undefined ? {} : { number }) });
    // Tables grouped are ONE table — one number, one ring of chairs, one top to dress. Grouped while
    // standing apart, that is rarely what was meant, so it is said.
    const tables = refs.filter((r) => r.kind === "table").map((r) => doc.tables.find((t) => t.id === r.id)).filter((t): t is DesignTable => !!t);
    const polys = tables.map((t) => footprintPolygons(tableFootprint(t), t.position, t.rotation ?? 0, t.mirrored));
    const apart = tables.length > 1 && polys.some((a, i) => polys.every((b, j) => j === i || polysGap(a, b).distance > 50));
    showHint(
      apart
        ? "השולחנות לא צמודים - קובצו בכל זאת לשולחן אחד (מספר אחד, כיסאות סביב כולם). Ctrl+Shift+G מפרק"
        : number === undefined ? "הפריטים קובצו" : number === 0 ? "קובצו לשולחן הראש" : `קובצו לשולחן ${number}`,
    );
  }, [selected, doc, act, docRefs]);

  const ungroupSelection = useCallback(() => {
    if (!soleGroup) return;
    // A block laid out as ONE (dressBlockOf) draws its items over every table of it; taken apart,
    // each table would lay out only its own and they would jump. So each item is first handed to
    // the table it is DRAWN over, at that place, in the same entry.
    const member = doc.tables.find((t) => t.groupId === soleGroup);
    const s = member ? dressSurface(member.id) : null;
    const freeze: Action[] = s?.isBlock && s.chips.length ? [s.write(s.chips.map((sp) => ({ id: sp.p.id, local: sp.local })))] : [];
    batch([...freeze, { type: "ungroup", groupId: soleGroup }]);
    showHint("הקבוצה פורקה - הפריטים נשארו במקומם");
    // dressSurface reads the document and the units, both of which change with `doc`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soleGroup, batch, doc, units]);

  // --- a placed COMPOSITE (lib/design-document/composites.ts, EVE-125) ---------------------------
  // The one composite this selection exactly is — its bar comes before a group's: a composite that is
  // a block of tables and nothing else is the composite first, and its block once it is broken apart.
  const soleComposite = useMemo(
    () => (selected.some((r) => r.kind === "feature") ? undefined : soleCompositeId(doc, docRefs(selected))),
    [doc, selected, docRefs],
  );
  /** What the inspector shows for it: the row's name, what is in it now, and whether that is still
   *  what the catalog row is made of (an item taken off one of its tables, its chairs swapped). */
  const compositePanel = useMemo(() => {
    const row = placedComposite(doc, soleComposite);
    if (!row) return null;
    // The live catalog first, so the name and the "changed" flag follow it as it loads or a row is
    // saved; the module caches only for a row it does not hold.
    const product = catalog.find((p) => p.id === row.productId) ?? productById(row.productId) ?? resolve(row.productId)?.product;
    const now = compositeMembers(doc, row.id);
    const recipe = product?.composition;
    return {
      id: row.id,
      productId: row.productId,
      name: product?.name ?? "מוצר מורכב",
      tables: now.tables.length,
      items: now.placements.reduce((n, p) => n + p.quantity, 0),
      seats: now.tables.reduce((n, t) => n + (t.seats ?? 0), 0),
      placements: now.placements,
      // Ids and places aside, the same rows in the same numbers as the catalog's.
      changed: !!recipe && partsKey(now) !== partsKey(recipe),
      known: !!product,
    };
  }, [doc, soleComposite, catalog]);

  /** ״פירוק״: the composite's row goes and its parts stay exactly where they are — ordinary tables and
   *  items from now on, counted one by one in the packing list and the quote. One undo entry. */
  const uncompositeSelection = useCallback(() => {
    if (!soleComposite) return false;
    act({ type: "uncomposite", id: soleComposite });
    // Still selected, as what it now is: the parts, and whatever groups they are in.
    const { tables, placements } = taggedOf(doc, soleComposite);
    setSelected([...tables.map((t) => ({ kind: "table" as const, id: t.id })), ...placements.map((p) => ({ kind: "placement" as const, id: p.id }))]);
    showHint("המוצר המורכב פורק - כל רכיב נספר מעתה בנפרד בהצעת המחיר וברשימת הציוד");
    return true;
  }, [soleComposite, act, doc]);
  /** Ctrl+Shift+G and every ״פירוק״ that is not the bar's own: a composite first, else a group. */
  const ungroupAny = useCallback(() => {
    if (!uncompositeSelection()) ungroupSelection();
  }, [uncompositeSelection, ungroupSelection]);

  // --- the venue's own features ------------------------------------------------------------------
  // The canvas reports every position in absolute world millimetres, because that is what every
  // other thing on it has. A feature's position is not stored that way — the document holds an
  // OFFSET from wherever /halls puts it (see lib/design-document/features.ts) — and this is the one
  // place that knows both, so this is where the conversion lives. The canvas stays uniform and the
  // reducer stays offsets-only; nothing in between has to hold both ideas at once.
  const featureOffset = useCallback(
    (id: string, abs: { x: number; y: number }) => {
      const f = plan.structure.features.find((x) => x.id === id);
      return f ? { dx: Math.round(abs.x - f.x), dy: Math.round(abs.y - f.y) } : { dx: 0, dy: 0 };
    },
    [plan.structure],
  );
  /** The same for a facing: the document stores the turn ON TOP of the property's own. */
  const featureTurn = useCallback(
    (id: string, absDeg: number) => {
      const f = plan.structure.features.find((x) => x.id === id);
      return absDeg - (f?.rotationDeg ?? 0);
    },
    [plan.structure],
  );

  const moveFeature = useCallback(
    (id: string, pos: { x: number; y: number }) => drag({ type: "arrangeFeature", featureId: id, ...featureOffset(id, pos) }),
    [drag, featureOffset],
  );

  /** A whole selection turned as one. Tables and items take the angle straight; a feature's is
   *  converted to the turn-on-top the document stores. One action, so one undo takes the sweep back
   *  however many frames it took. */
  const rotateMany = useCallback(
    (turns: { kind: SelectionKind; id: string; position: { x: number; y: number }; rotation: number }[]) => {
      drag({
        type: "rotateMany",
        turns: turns.map((t) =>
          t.kind === "feature"
            ? { ...t, position: (({ dx, dy }) => ({ x: dx, y: dy }))(featureOffset(t.id, t.position)), rotation: featureTurn(t.id, t.rotation) }
            : t,
        ),
      });
    },
    [drag, featureOffset, featureTurn],
  );

  /** Put a feature back where the property has it. The inverse of every drag on it, and one row
   *  deleted rather than a number remembered. */
  const resetFeature = useCallback(
    (featureId: string) => {
      act({ type: "resetFeature", featureId });
      showHint("הפריט חזר למקומו בתוכנית המתחם");
    },
    [act],
  );

  /** What the inspector shows for a selected feature: the property's own row, as this event has it,
   *  plus whether this event has moved it at all (which is what the "put it back" button needs). */
  const featurePanel = useMemo(() => {
    if (sole?.kind !== "feature") return null;
    const f = plan.structure.features.find((x) => x.id === sole.id);
    if (!f) return null;
    const here = arrangedFeature(doc, f);
    // A curtain offers the catalog's own curtains to hang in its place (lib/venues/curtain.ts) — the
    // drapes alone: an LED strip, a sail and a ceiling cloth hang on a rail too (anchor "wall"), but
    // none of them is a curtain to swap the venue's for.
    const drapes =
      f.kind === "curtain"
        ? catalog.filter((p) => !p.archived && CATEGORY_BY_ID[p.category]?.anchor === "wall" && !isLedStrip(p) && !isCeilingClothCategory(p.category) && !isRodRow(p))
        : [];
    const curtainSwap: SwapPanel | null = drapes.length ? { kind: "items", count: 1, current: null, similar: 0, options: drapes } : null;
    return { id: f.id, label: f.label, kind: f.kind, rotationDeg: here.rotationDeg ?? 0, moved: isFeatureMoved(doc, f.id), curtainSwap };
  }, [sole, plan.structure, doc, catalog]);

  /** The venue's curtain down for this event, a catalog curtain up on the same stretch of wall —
   *  one entry: the drape is an ordinary placement from here on (quoted, packed, its ends dragged),
   *  and "פריטי מתחם שהוסרו" brings the venue's own back. */
  const swapCurtain = useCallback(
    (featureId: string, productId: string) => {
      const f = plan.structure.features.find((x) => x.id === featureId);
      const product = catalog.find((p) => p.id === productId);
      // The venue curtain's own rail, drop and tie (lib/venues/curtain.ts hiredInPlace — its legacy wall fields
      // read the same way): on a wall the drape hangs on the wall's line as every hired drape does,
      // on a side or a rod exactly where the venue's hung.
      const hung = f?.kind === "curtain" ? hiredInPlace(f) : null;
      if (!f || !hung || !product) return;
      const id = uid();
      batch([
        { type: "removeFeatures", featureIds: [featureId] },
        {
          type: "addPlacement",
          placement: { id, variantId: defaultVariantId(product), layer: product.layer, quantity: 1, rotation: 0, scale: 1, position: { x: f.x, y: f.y }, ...hung },
        },
      ]);
      setSelected([{ kind: "placement", id }]);
      showHint(`${product.name} במקום הווילון של המתחם - הווילון המקורי ב״פריטי מתחם שהוסרו״`);
    },
    [plan.structure, catalog, batch, setSelected, showHint],
  );

  // --- stacking ----------------------------------------------------------------------------------
  // Rugs, tables and free objects are ONE stack over the floor — what a designer overlaps is not
  // sorted by category. The policy is in lib/design-document/stacking.ts (and self-checked there);
  // this is the wiring, plus the catalog question that file refuses to ask for itself.
  //
  // A cloth and a drape are in no stack at all: one is its table's surface, the other is pinned to a
  // wall by both ends. The buttons are simply not offered for them, rather than being offered and
  // doing nothing.
  const stack = useMemo(() => floorStack(doc, classifyStack), [doc]);

  /** The part of a selection that is in the floor stack — tables included. */
  const stackRefs = useCallback(
    (refs: SelectionRef[]) => docRefs(refs).filter((r) => isStackable(stack, r)),
    [stack, docRefs],
  );

  const restack = useCallback(
    (to: "front" | "back") => {
      // With the boxes, "to the front" brings along what stands on the moved things — the head table
      // on a stage comes up with the stage instead of being left underneath it.
      const assign = restackTo(stack, stackRefs(selected), to, stackBoxes(doc, stack));
      // Empty means it is already there — say so, rather than opening a history entry that changes
      // nothing and leaving the designer to wonder whether the button worked.
      if (assign.length === 0) {
        showHint(to === "front" ? "כבר בחזית" : "כבר מאחור");
        return;
      }
      act({ type: "restack", assign });
      showHint(to === "front" ? "הובא לחזית" : "נשלח לאחור");
    },
    [selected, act, stack, stackRefs, stackBoxes, doc],
  );


  /** The end of a canvas gesture: the history entry closes, and what landed on what is settled —
   *  a table carried onto a stage goes above it, a stage dragged over tables leaves them on top
   *  (lib/design-document/stacking.ts autoStack). Worked out INSIDE the history updater, against
   *  the document as it is after the gesture's last frame (the only place that is guaranteed to
   *  hold it), and folded into the gesture's own entry, so one Ctrl+Z takes the move and the lift
   *  back together. Nothing landed on anything: the history is returned untouched.
   *
   *  Only what the gesture CHANGED is settled. The document as it stood before the gesture is
   *  handed over by `endDrag` (`was`: the step under the entry the gesture's first frame opened), so
   *  the moved things' boxes are read from there and handed to autoStack as `before`: a table the
   *  designer sent behind a stage is not brought back up by nudging either of them, only by a new
   *  landing. */
  const settleDrag = useCallback(
    (moved?: SelectionRef[]) => {
      // The release and what it settles are ONE update (`endDrag`'s settle, `released` in
      // lib/studio/sketch-history.ts). When the gesture has no step of its own (a Ctrl+Z, a Ctrl+Y, an
      // edit or a fresh drawing closed it and nothing moved after, or no frame changed anything),
      // `was` is undefined and what it settles is a step of its own, or nothing, never folded into
      // the step under the one taken back (EVE-194). The history's steps are never read here
      // (check:sketch-history).
      const refs = moved ? docRefs(moved) : [];
      endDrag(refs.length === 0 ? undefined : (h, was) => {
        const present = h.present;
        const s = floorStack(present, classifyStack);
        const boxes = stackBoxes(present, s);
        // Where the moved things stood before the gesture (`was`). With no step of the gesture's
        // own, no gesture moved them since the step under, so they stand where they are.
        const before = new Map(boxes);
        if (was) {
          const arrangedWas = arrangedStructure(plan.structure, was);
          for (const r of refs) {
            const g = itemGeometry(was, arrangedWas, plan.structure, r);
            if (g) before.set(`${r.kind}:${r.id}`, g.box);
          }
        }
        const assign = autoStack(s, boxes, refs, before);
        let next = assign.length ? amend(h, { type: "restack", assign }) : h;
        // A stage moved up to a wall: a flight or banquette it carried outside that now has no floor
        // in front of it is set into the stage instead (lib/design-document/stage.ts
        // settleEdgeItems) — in the same history entry as the move.
        for (const r of refs) {
          if (r.kind !== "placement") continue;
          const sp = present.placements.find((x) => x.id === r.id);
          if (!sp?.stage?.stairs?.length) continue;
          const others = present.placements.filter((x) => x.stage && x.id !== sp.id).map((x) => stageOutlineInRoom(x as StagePlacement));
          const wd = others.length ? besideNeighbours(wallDistance, others) : wallDistance;
          // `inner: false`: a MOVE never sinks a flight into the stage by itself — that changes the
          // deck count, the area and the skirt on the quote, and settleEdgeItems leaves an inner
          // flight inner, so dragging the stage back out would not undo it. The bar warns
          // (outerFits) and a click through placeEdgeItem is the one place a flight is set in.
          // …and a stage RESIZED leaves no two of its items standing through each other (QA EI-7).
          const settled = separateEdgeItems({ ...sp.stage, stairs: settleEdgeItems(sp as StagePlacement, sp.stage.stairs, deckOf, uid, wd, { inner: false, otherwise: "keep" }) });
          if (settled.some((it, i) => it !== sp.stage!.stairs![i]) || settled.length !== sp.stage.stairs.length) {
            next = amend(next, { type: "setPlacementStage", id: sp.id, stage: { ...sp.stage, stairs: settled } });
          }
        }
        // …and one the move put AGAINST another stage — a flight climbing into its deck, a banquette
        // under it — is taken away, on either side of the seam (trimSeams, as הצמדה does): above it
        // was only kept, beside a neighbour read as a wall. Only seams the move made: two stages
        // carried together keep whatever stood between them.
        const movedIds = new Set(refs.filter((r) => r.kind === "placement").map((r) => r.id));
        const stagesNow = next.present.placements.filter((x): x is StagePlacement => !!x.stage);
        const trims = new Map<string, StageStair[]>();
        for (const m of stagesNow.filter((x) => movedIds.has(x.id)))
          for (const o of stagesNow.filter((x) => !movedIds.has(x.id)))
            for (const [id, stairs] of trimSeams([m, o], deckOf)) {
              const was = trims.get(id) ?? stagesNow.find((x) => x.id === id)!.stage.stairs ?? [];
              trims.set(id, was.filter((it) => stairs.some((s) => s.id === it.id)));
            }
        for (const [id, stairs] of trims) {
          const sp = stagesNow.find((x) => x.id === id)!;
          next = amend(next, { type: "setPlacementStage", id, stage: { ...sp.stage, stairs } });
        }
        // A ceiling item let go is linked to the table now under its hang point (Placement.over),
        // or freed over bare floor — in the same entry as the move. While its own table is being
        // dressed it stays that table's wherever round it it was slid: a pendant ring outside the
        // rim is still the table's design.
        const hungMoved = refs
          .filter((r) => r.kind === "placement")
          .map((r) => next.present.placements.find((x) => x.id === r.id))
          .filter((p): p is Placement => !!p && p.layer === "ceiling");
        if (hungMoved.length) {
          const targets = hangTargetsOf(next.present, arrangedStructure(plan.structure, next.present));
          const movedTables = new Set(refs.filter((r) => r.kind === "table").map((r) => r.id));
          // Still over its own table's reach — let go a little past the rim, as a pendant ring round a
          // round is. Its table's box (its block's), grown by 40cm each way.
          const nearOwn = (p: Placement): boolean => {
            const t = p.over ? next.present.tables.find((x) => x.id === p.over) : undefined;
            if (!t) return false;
            const blk = t.groupId ? tableBlock(next.present.tables.filter((x) => x.groupId === t.groupId)) : null;
            const f = blk ? { position: blk.centre, rotation: blk.rotation, widthMm: blk.widthMm, depthMm: blk.depthMm } : tableFrame(t);
            const local = toTableFrame({ position: f.position, rotation: f.rotation ?? 0, mirrored: f.mirrored }, hangPointOf(p));
            return Math.abs(local.x) <= f.widthMm / 2 + 400 && Math.abs(local.y) <= f.depthMm / 2 + 400;
          };
          for (const p of hungMoved) {
            if (p.over && dressingIds.has(p.over)) continue;
            // Carried WITH the table it hangs over (both in the drag): it is that table's still.
            if (p.over && movedTables.has(p.over)) continue;
            const over = tableUnderHang(next.present, targets, hangPointOf(p));
            // Over nothing else, and still by its own table: kept. Over ANOTHER table, it was
            // moved to that one.
            if (p.over && over === null && nearOwn(p)) continue;
            if ((p.over ?? null) !== over) next = amend(next, { type: "setPlacementOver", id: p.id, over });
          }
        }
        return prunePerches(next);
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [endDrag, docRefs, plan.structure, stackBoxes, dressingIds],
  );

  // --- bulk edits --------------------------------------------------------------------------------
  /** One number of chairs, laid over every selected table at once. Setting a room of forty tables
   *  from ten places to twelve was forty trips through the inspector; it is one now, and one undo.
   *
   *  The OCCUPANCY is deliberately not offered in bulk. Seats are a property of the furniture and
   *  are genuinely the same across a room; how many of them are spoken for is a different fact per
   *  table, and a control that wrote one number over all of them would only ever be used by
   *  accident. */
  const setSeatsForSelection = useCallback(
    (seats: number) => {
      const ids = docRefs(selected).filter((r) => r.kind === "table").map((r) => r.id);
      if (ids.length === 0) return;
      // A BLOCK is one table here, as it is everywhere else: the number is spread over its members
      // (spreadSeats), never written onto each of them — two tables grouped as a head table seat
      // the number typed between them, not twice it.
      const actions: Action[] = [];
      const blocks = new Set<string>();
      let units = 0;
      for (const id of ids) {
        const t = doc.tables.find((x) => x.id === id);
        if (!t) continue;
        if (t.groupId) {
          if (blocks.has(t.groupId)) continue;
          blocks.add(t.groupId);
          actions.push(...spreadSeats(doc, t.groupId, seats).map((x) => ({ type: "setTableSeats" as const, id: x.id, seats: x.seats })));
        } else actions.push({ type: "setTableSeats" as const, id, seats });
        units++;
      }
      batch(actions);
      showHint(`${units} שולחנות - ${seats} כסאות`);
    },
    [selected, batch, docRefs, doc],
  );

  /** One chair over every selected table (null = the studio's default) — one action, one undo. */
  const setChairForSelection = useCallback(
    (variantId: string | null) => {
      const ids = docRefs(selected).filter((r) => r.kind === "table").map((r) => r.id);
      if (ids.length === 0) return;
      act({ type: "setTableChair", ids, variantId });
      showHint(`${ids.length} שולחנות - ${variantId ? "כיסא הוחלף" : "כיסא ברירת מחדל"}`);
    },
    [selected, act, docRefs],
  );

  /** Where a feature currently stands, absolute — so that turning it in place can restate the offset
   *  it already had rather than dropping it. */
  function arrangedFeatureAt(id: string): { x: number; y: number } {
    const f = plan.structure.features.find((x) => x.id === id);
    if (!f) return { x: 0, y: 0 };
    const here = arrangedFeature(doc, f);
    return { x: here.x, y: here.y };
  }

  /** Turn everything selected to one absolute angle — which is what the inspector's number field
   *  means, as against the canvas handle's sweep about a shared pivot. Each LOOSE thing turns about
   *  its OWN centre: squaring a scattered handful of items to the room is the case, and they do not
   *  move, they all just end up facing the same way. A GROUP turns as the one block it is, about the
   *  block's middle: a head table of two squared to 0° stays a head table, rather than two tables each
   *  spinning on its own spot and opening a gap at the seam (which is what "each about its own centre"
   *  did to it). The block's facing is its first member's — the frame its chairs are laid in. */
  const faceSelection = useCallback(
    (deg: number) => {
      // A locked member keeps its facing; the rest of the selection turns.
      const refs = unlocked;
      if (refs.length === 0) return;
      const turns: { kind: "table" | "placement"; id: string; position: Point; rotation: number }[] = [];
      const features: Action[] = [];
      const byGroup = new Map<string, { kind: "table" | "placement"; id: string }[]>();
      const loose: Placement[] = [];
      // How each table being turned turns — about its own middle, or its block's — so what HANGS
      // over it can turn the same way about the same point. A pendant turned "about its own centre"
      // beside a table turned about the table's span round on the spot and ended up over the floor.
      const tableTurn = new Map<string, { pivot: Point; delta: number }>();
      const turned = (kind: "table" | "placement", m: { id: string; position: Point; rotation?: number }, pivot: Point, delta: number) => {
        const moved = fromLocalFrame(toLocalFrame(m.position, pivot, 0), pivot, delta);
        turns.push({ kind, id: m.id, position: { x: Math.round(moved.x), y: Math.round(moved.y) }, rotation: (m.rotation || 0) + delta });
      };
      for (const r of refs) {
        if (r.kind === "feature") {
          features.push({ type: "arrangeFeature", featureId: r.id, ...featureOffset(r.id, arrangedFeatureAt(r.id)), rotationDeg: featureTurn(r.id, deg) });
          continue;
        }
        const kind: "table" | "placement" = r.kind === "table" ? "table" : "placement";
        const it = kind === "table" ? doc.tables.find((t) => t.id === r.id) : doc.placements.find((p) => p.id === r.id);
        if (!it) continue;
        // A placed composite turns as ONE thing, whatever blocks are inside it (lib/design-document/composites.ts).
        const unit = it.compositeId && placedComposite(doc, it.compositeId) ? `composite:${it.compositeId}` : it.groupId;
        if (unit) byGroup.set(unit, [...(byGroup.get(unit) ?? []), { kind, id: r.id }]);
        else if (kind === "table") {
          turns.push({ kind, id: r.id, position: it.position, rotation: deg });
          tableTurn.set(r.id, { pivot: it.position, delta: deg - (it.rotation || 0) });
        } else loose.push(it as Placement);
      }
      for (const [unit, members] of byGroup) {
        // In the DOCUMENT's order, not the selection's: the block's facing is its first member's,
        // and the member that happened to be clicked must not decide which way the block turns.
        const tables = doc.tables.filter((t) => members.some((m) => m.kind === "table" && m.id === t.id));
        const items = doc.placements.filter((p) => members.some((m) => m.kind === "placement" && m.id === p.id));
        const all: { id: string; position: Point; rotation?: number }[] = [...tables, ...items];
        if (all.length === 0) continue;
        const block = tables.length ? tableBlock(tables) : null;
        const facing = block?.rotation ?? (all[0].rotation || 0);
        // A composite turns about the middle of everything in it — its tables may be a block with its
        // chairs and a bar beside them, and the block's middle would swing the bar round the room.
        const middle = (axis: "x" | "y") => (Math.min(...all.map((m) => m.position[axis])) + Math.max(...all.map((m) => m.position[axis]))) / 2;
        const pivot = unit.startsWith("composite:")
          ? { x: middle("x"), y: middle("y") }
          : (block?.centre ?? { x: all.reduce((t, m) => t + m.position.x, 0) / all.length, y: all.reduce((t, m) => t + m.position.y, 0) / all.length });
        const delta = deg - facing;
        tables.forEach((t) => {
          turned("table", t, pivot, delta);
          tableTurn.set(t.id, { pivot, delta });
        });
        items.forEach((p) => turned("placement", p, pivot, delta));
      }
      for (const p of loose) {
        const with_ = p.layer === "ceiling" && p.over ? tableTurn.get(p.over) : undefined;
        if (with_) turned("placement", p, with_.pivot, with_.delta);
        else turns.push({ kind: "placement", id: p.id, position: p.position, rotation: deg });
      }
      batch([...(turns.length ? [{ type: "rotateMany" as const, turns }] : []), ...features]);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [unlocked, batch, featureOffset, featureTurn, doc, plan.structure],
  );

  /** The one facing a selection shares, or null when they disagree — what the inspector's rotation
   *  field shows, and what stops it from claiming a room of differently-angled items is all at 0°. */
  const sharedFacing = useMemo(() => {
    if (selected.length === 0) return null;
    // A block of tables faces the way the block does — its first table's way, the frame its chairs
    // are laid in — whatever angles its members stand at inside it (a T of two tables).
    // …and a placed composite the way its tables do (its first item's, with none) — faceSelection's rule.
    const c = selected.some((r) => r.kind === "feature") ? undefined : soleCompositeId(doc, docRefs(selected));
    if (c) {
      const own = taggedOf(doc, c);
      const blk = own.tables.length ? tableBlock(own.tables) : null;
      return Math.round((blk?.rotation ?? own.placements[0]?.rotation ?? 0) * 100) / 100;
    }
    const g = soleGroupId(doc, docRefs(selected));
    if (g && !selected.some((r) => r.kind === "feature")) {
      const blk = tableBlock(doc.tables.filter((t) => t.groupId === g));
      if (blk) return Math.round(blk.rotation * 100) / 100;
    }
    const angles = selected.map((r) =>
      r.kind === "table"
        ? (doc.tables.find((t) => t.id === r.id)?.rotation ?? 0)
        : r.kind === "placement"
          ? (doc.placements.find((x) => x.id === r.id)?.rotation ?? 0)
          : (() => {
              const f = plan.structure.features.find((x) => x.id === r.id);
              return f ? (arrangedFeature(doc, f).rotationDeg ?? 0) : 0;
            })(),
    );
    return angles.every((a) => a === angles[0]) ? angles[0] : null;
  }, [selected, doc, plan.structure, docRefs]);

  // --- geometry: safety distance, mirroring, spacing, size ---------------------------------------
  // Every one of these measures things by the outline they are drawn with (./plan-geometry.ts), so
  // the halo, the tape and "1.5m between them" cannot disagree about where an edge is.
  const arranged = useMemo(() => arrangedStructure(plan.structure, doc), [plan.structure, doc]);
  const geometryOf = useCallback(
    (ref: SelectionRef) => itemGeometry(doc, arranged, plan.structure, ref),
    [doc, arranged, plan.structure],
  );

  const clearance = useMemo(() => {
    // What this pass draws — the hall pass warns about the furniture it shows, not about a candle
    // it does not.
    const subjects = clearanceSubjects(canvasDoc, arranged, plan.structure, layerVisible);
    return { subjects, issues: clearanceIssues(subjects) };
  }, [canvasDoc, arranged, plan.structure, layerVisible]);

  /** The breaches the one selected thing is party to — what its bar lists by name. */
  /** The tables standing in floor meant to stay free (lib/studio/keep-out.ts): a venue's or this event's
   *  clear areas, and in front of a door. Told, never stopped. */
  const keepOutHits = useMemo(() => keepOutBreaches(meantAreas(arranged, { clearAreas: doc.clearAreas }), { tables: doc.tables }), [arranged, doc.clearAreas, doc.tables]);
  const keepOut = useMemo(() => (sole?.kind === "table" ? keepOutHits.filter((b) => b.tableIds.includes(sole.id)).map((b) => b.label) : []), [sole, keepOutHits]);
  const breaches = useMemo(() => {
    if (!sole) return [];
    const key = `${sole.kind}:${sole.id}`;
    const label = new Map(clearance.subjects.map((s) => [s.key, s.label]));
    return clearance.issues
      .filter((i) => i.a === key || i.b === key)
      .map((i) => ({ other: label.get(i.a === key ? i.b : i.a) ?? "פריט", distance: i.distance, required: i.required }));
  }, [sole, clearance]);

  /** Can this be turned over? Not a cloth or a centrepiece (they belong to their table, which turns
   *  over with them) and not a drape (a wall has no mirror image). */
  const mirrorable = useCallback(
    (r: SelectionRef) => {
      if (r.kind !== "placement") return true;
      const p = doc.placements.find((x) => x.id === r.id);
      return !!p && !p.tableId && !isRailed(p);
    },
    [doc.placements],
  );

  /** Mirror the selection — one item on its own spot, several about the centre of the box they share
   *  (lib/design-document/mirror.ts has the rule and the proof). One action, one undo. */
  const mirrorSelection = useCallback(
    (axis: MirrorAxis) => {
      const geos = unlocked.filter(mirrorable).map(geometryOf).filter((g): g is ItemGeometry => !!g);
      if (geos.length === 0) {
        showHint(selected.some(isLockedRef) ? "נעול - שחרור הנעילה לפני היפוך" : "אין כאן מה להפוך");
        return;
      }
      const subjects: MirrorSubject<SelectionKind>[] = geos.map(({ ref }) => {
        if (ref.kind === "table") {
          const t = doc.tables.find((x) => x.id === ref.id)!;
          return { kind: "table", id: ref.id, position: t.position, rotation: t.rotation || 0, mirrored: t.mirrored };
        }
        if (ref.kind === "placement") {
          const p = doc.placements.find((x) => x.id === ref.id)!;
          return { kind: "placement", id: ref.id, position: p.position, rotation: p.rotation || 0, mirrored: p.mirrored };
        }
        const here = arrangedFeatureAt(ref.id);
        const f = plan.structure.features.find((x) => x.id === ref.id);
        return { kind: "feature", id: ref.id, position: here, rotation: f ? (arrangedFeature(doc, f).rotationDeg ?? 0) : 0 };
      });
      const boxes = geos.map((g) => g.box);
      const pivot =
        geos.length === 1
          ? geos[0].centre
          : {
              x: (Math.min(...boxes.map((b) => b.x - b.widthMm / 2)) + Math.max(...boxes.map((b) => b.x + b.widthMm / 2))) / 2,
              y: (Math.min(...boxes.map((b) => b.y - b.depthMm / 2)) + Math.max(...boxes.map((b) => b.y + b.depthMm / 2))) / 2,
            };
      act({
        type: "mirrorMany",
        flips: mirrorFlips(subjects, axis, pivot).map((f) =>
          f.kind === "feature"
            ? { ...f, position: (({ dx, dy }) => ({ x: dx, y: dy }))(featureOffset(f.id, f.position)), rotation: featureTurn(f.id, f.rotation) }
            : f,
        ),
      });
      const skipped = selected.length - geos.length;
      showHint(skipped > 0 ? "הבחירה הופכה - מפות ווילונות נשארו כמו שהם" : axis === "horizontal" ? "הופך מצד לצד" : "הופך מלמעלה למטה");
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selected, unlocked, isLockedRef, mirrorable, geometryOf, doc, plan.structure, act, featureOffset, featureTurn],
  );
  const canMirror = selected.some(mirrorable);

  /** Everything selected, measured — or null when there are fewer than two, or one of them has no
   *  free position a spacing could move (a drape, a hung chandelier, a centrepiece). */
  const spacingGeos = useMemo(() => {
    if (selected.length < 2) return null;
    const geos = selected.map(geometryOf);
    if (geos.some((g) => !g || !g.movable)) return null;
    // A GROUP is one unit here, as it is to distribute: spacing two blocks apart must not pull the
    // tables inside each block away from one another. Units keep the order things were selected in,
    // so the first one picked is still the one that stays put.
    const byUnit = new Map<string, ItemGeometry[]>();
    for (const g of geos as ItemGeometry[]) {
      const key = g.groupId ? `group:${g.groupId}` : `${g.ref.kind}:${g.ref.id}`;
      byUnit.set(key, [...(byUnit.get(key) ?? []), g]);
    }
    if (byUnit.size < 2) return null;
    return [...byUnit.entries()].map(([key, members]): SpacingUnit => {
      if (members.length === 1) {
        const g = members[0];
        return { key, label: g.label, centre: g.centre, box: g.box, polysAt: g.polysAt, members };
      }
      const minX = Math.min(...members.map((m) => m.box.x - m.box.widthMm / 2));
      const maxX = Math.max(...members.map((m) => m.box.x + m.box.widthMm / 2));
      const minY = Math.min(...members.map((m) => m.box.y - m.box.depthMm / 2));
      const maxY = Math.max(...members.map((m) => m.box.y + m.box.depthMm / 2));
      const centre = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
      return {
        key,
        label: members[0].label,
        centre,
        box: { ...centre, widthMm: maxX - minX, depthMm: maxY - minY },
        polysAt: (c) => members.flatMap((m) => m.polysAt({ x: m.centre.x + c.x - centre.x, y: m.centre.y + c.y - centre.y })),
        members,
      };
    });
  }, [selected, geometryOf]);

  /** What the spacing panel reads before anything is typed: the air there is now, on each axis and
   *  (for a pair) straight across. A row whose gaps differ has no one number, and says so (null). */
  const spacing = useMemo(() => {
    if (!spacingGeos) return null;
    const boxes = spacingGeos.map((g) => g.box);
    const key = spacingGeos.map((g) => g.key).join("|");
    if (spacingGeos.length === 2) {
      const [a, b] = spacingGeos;
      return {
        key,
        count: 2,
        axis: spreadAxis(boxes),
        x: axisGap(a.box, b.box, "x"),
        y: axisGap(a.box, b.box, "y"),
        direct: polysGap(a.polysAt(a.centre), b.polysAt(b.centre)).distance,
        first: a.label,
      };
    }
    const along = (ax: "x" | "y") => {
      const row = [...boxes].sort((p, q) => p[ax] - q[ax]);
      const gaps = row.slice(1).map((b, i) => axisGap(row[i], b, ax));
      return gaps.every((g) => Math.abs(g - gaps[0]) < 5) ? gaps[0] : null;
    };
    return { key, count: spacingGeos.length, axis: spreadAxis(boxes), x: along("x"), y: along("y"), direct: null, first: spacingGeos[0].label };
  }, [spacingGeos]);

  /** "1.5m between them." The FIRST thing selected stays where it is — it is what the designer is
   *  measuring from — and the rest are set down that far from it: along an axis, a row built outward
   *  from it both ways (edge to edge between the turned boxes, as the snap measures); straight
   *  across, the second walked along the line between their centres until the OUTLINES are that far
   *  apart. One moveMany, one undo. */
  const spaceSelection = useCallback(
    (gapMm: number, mode: "x" | "y" | "direct") => {
      if (!spacingGeos) return;
      const moves: { kind: SelectionKind; id: string; position: Point }[] = [];
      if (mode === "direct") {
        if (spacingGeos.length !== 2) return;
        const [a, b] = spacingGeos;
        const at = placeAtGap(a.polysAt(a.centre), a.centre, b.centre, b.polysAt, gapMm);
        for (const m of b.members) moves.push({ kind: m.ref.kind, id: m.ref.id, position: { x: Math.round(m.centre.x + at.x - b.centre.x), y: Math.round(m.centre.y + at.y - b.centre.y) } });
      } else {
        const anchor = spacingGeos[0];
        const row = [...spacingGeos].sort((p, q) => p.box[mode] - q.box[mode]);
        const k = row.indexOf(anchor);
        for (const run of [row.slice(k), row.slice(0, k + 1).reverse()]) {
          if (run.length < 2) continue;
          const centres = spacedCentres(run.map((g) => g.box), mode, gapMm);
          run.forEach((g, i) => {
            if (i === 0) return;
            // The box moved; the item's own centre moves with it by the same delta (a turned
            // triangle's box is not centred on the point it stands on).
            for (const m of g.members)
              moves.push({
                kind: m.ref.kind,
                id: m.ref.id,
                position: { x: Math.round(m.centre.x + centres[i].x - g.box.x), y: Math.round(m.centre.y + centres[i].y - g.box.y) },
              });
          });
        }
      }
      act({
        type: "moveMany",
        moves: moves.map((m) =>
          m.kind === "feature" ? { ...m, position: (({ dx, dy }) => ({ x: dx, y: dy }))(featureOffset(m.id, m.position)) } : m,
        ),
      });
      showHint(`${spacingGeos[0].label} נשאר במקומו · מרווח ${(gapMm / 1000).toFixed(2)} מ׳`);
    },
    [spacingGeos, act, featureOffset],
  );

  // --- even distribution --------------------------------------------------------------------------
  /** What a distribute moves: each loose thing on its own, and each GROUP as one unit — a block of
   *  four tables pushed into one head table is one thing on the floor, and spacing its members apart
   *  would undo the grouping the designer did on purpose. Null when something selected has no free
   *  position (a cloth, a drape, a hung chandelier) — the command is then not offered at all. */
  const distributeUnits = useMemo(() => {
    const geos = unlocked.map(geometryOf);
    if (geos.length < 3 || geos.some((g) => !g || !g.movable)) return null;
    const units = new Map<string, ItemGeometry[]>();
    for (const g of geos as ItemGeometry[]) {
      const key = g.groupId ?? `${g.ref.kind}:${g.ref.id}`;
      units.set(key, [...(units.get(key) ?? []), g]);
    }
    if (units.size < 3) return null;
    return [...units.values()].map((members) => {
      const minX = Math.min(...members.map((m) => m.box.x - m.box.widthMm / 2));
      const maxX = Math.max(...members.map((m) => m.box.x + m.box.widthMm / 2));
      const minY = Math.min(...members.map((m) => m.box.y - m.box.depthMm / 2));
      const maxY = Math.max(...members.map((m) => m.box.y + m.box.depthMm / 2));
      const box: CentredBox = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, widthMm: maxX - minX, depthMm: maxY - minY };
      return { members, box };
    });
  }, [unlocked, geometryOf]);
  const canDistribute = distributeUnits !== null;

  /** EQUAL AIR between neighbours, measured edge to edge between the real (turned) sizes, along the
   *  axis the selection is spread over; the two end units stay where they are (lib/studio/proximity.ts
   *  distributedCentres). It used to space the CENTRES evenly, which gives a 2.4m table 60cm on one
   *  side and 1.8m on the other — the opposite of even — and it moved grouped tables one by one. */
  const distributeEvenly = useCallback(() => {
    if (!distributeUnits) return;
    const boxes = distributeUnits.map((u) => u.box);
    const axis = spreadAxis(boxes);
    const centres = distributedCentres(boxes, axis);
    const moves: { kind: SelectionKind; id: string; position: Point }[] = [];
    distributeUnits.forEach((u, i) => {
      const dx = centres[i].x - u.box.x;
      const dy = centres[i].y - u.box.y;
      if (!dx && !dy) return;
      for (const m of u.members) moves.push({ kind: m.ref.kind, id: m.ref.id, position: { x: Math.round(m.centre.x + dx), y: Math.round(m.centre.y + dy) } });
    });
    if (moves.length === 0) {
      showHint("כבר מפוזרים באופן אחיד");
      return;
    }
    act({
      type: "moveMany",
      moves: moves.map((m) =>
        m.kind === "feature" ? { ...m, position: (({ dx, dy }) => ({ x: dx, y: dy }))(featureOffset(m.id, m.position)) } : m,
      ),
    });
    showHint(`פוזרו ${distributeUnits.length} פריטים ${axis === "x" ? "לרוחב" : "לאורך"} - רווח שווה ביניהם`);
  }, [distributeUnits, act, featureOffset]);

  // --- alignment (יישור) ----------------------------------------------------------------------------
  /** What an alignment moves: each loose thing on its own and each group as one block, in the order
   *  they were selected (lib/studio/align.ts). Null when fewer than two units, or when something
   *  selected has no free position (a cloth, a drape) — the menu is then not offered. */
  const alignSet = useMemo(() => {
    // A locked member is left out — it is not lined up and nothing lines up with it.
    if (unlocked.length < 2) return null;
    const geos = unlocked.map(geometryOf);
    if (geos.some((g) => !g || !g.movable)) return null;
    const units = alignUnits((geos as ItemGeometry[]).map((g) => ({ ...g, key: `${g.ref.kind}:${g.ref.id}` })));
    return units.length >= 2 ? units : null;
  }, [unlocked, geometryOf]);
  /** The unit the others line up with. Remembered by key, so it survives the alignment moving the
   *  rest; when it is not (or no longer) in the selection, the FIRST selected is the key. */
  const [alignKeyId, setAlignKeyId] = useState<string | null>(null);
  // A selection that can no longer be aligned forgets its key, so the next one starts from its own
  // first-selected rather than from a key chosen for an earlier selection.
  if (!alignSet && alignKeyId !== null) setAlignKeyId(null);
  const alignKey = alignSet ? Math.max(0, alignSet.findIndex((u) => u.key === alignKeyId)) : 0;
  const alignKeyLabel = alignSet ? (alignSet[alignKey].members.length > 1 ? "הקבוצה" : alignSet[alignKey].members[0].label) : "";

  const alignSelection = useCallback(
    (op: AlignOp) => {
      if (!alignSet || (needsThree(op) && alignSet.length < 3)) return;
      const centres = alignedCentres(alignSet.map((u) => u.box), alignKey, op);
      const moves: { kind: SelectionKind; id: string; position: Point }[] = [];
      alignSet.forEach((u, i) => {
        const dx = centres[i].x - u.box.x;
        const dy = centres[i].y - u.box.y;
        if (!dx && !dy) return;
        // The box moved; each member's own centre moves with it by the same delta (a turned item's
        // box is not centred on the point it stands on).
        for (const m of u.members) moves.push({ kind: m.ref.kind, id: m.ref.id, position: { x: Math.round(m.centre.x + dx), y: Math.round(m.centre.y + dy) } });
      });
      if (moves.length === 0) {
        showHint("כבר מיושרים");
        return;
      }
      act({
        type: "moveMany",
        moves: moves.map((m) =>
          m.kind === "feature" ? { ...m, position: (({ dx, dy }) => ({ x: dx, y: dy }))(featureOffset(m.id, m.position)) } : m,
        ),
      });
      showHint(needsThree(op) ? ALIGN_LABEL[op] : `${ALIGN_LABEL[op]} - לפי ${alignKeyLabel}`);
    },
    [alignSet, alignKey, alignKeyLabel, act, featureOffset],
  );
  /** Another unit becomes the key: the next one in selection order, or the last one selected. */
  const pickAlignKey = useCallback(
    (which: "next" | "last") => {
      if (!alignSet) return;
      const i = which === "last" ? alignSet.length - 1 : (alignKey + 1) % alignSet.length;
      setAlignKeyId(alignSet[i].key);
    },
    [alignSet, alignKey],
  );
  /** The יישור row under the pointer, drawn on the plan as the line it would align to — so the
   *  designer sees which edge "לימין" means before anything moves. Cleared by the menus themselves
   *  when the aim leaves the row or the menu closes; a selection that cannot align shows none. */
  const [alignPreview, setAlignPreview] = useState<AlignOp | null>(null);
  const alignGuideLine = useMemo(
    () => (alignSet && alignPreview ? alignGuide(alignSet.map((u) => u.box), alignKey, alignPreview) : null),
    [alignSet, alignKey, alignPreview],
  );
  /** What the bar's יישור menu and the right-click menu's both offer — null when nothing aligns. */
  const alignPanel: AlignPanel | null = alignSet
    ? { units: alignSet.length, keyLabel: alignKeyLabel, onAlign: alignSelection, onPickKey: pickAlignKey, onPreview: setAlignPreview }
    : null;

  // --- stage fill ---------------------------------------------------------------------------------
  /** The pieces the catalog can build a stage from: everything rectangular the studio keeps under
   *  "במות" AND "פלטות במה". A studio's own "במה 400×300" is a real platform it owns and brings, and
   *  building a 7×4 stage out of one of those and a few decks is exactly the arithmetic the tool is
   *  for — the designer narrows the set in "אילו במות" when a piece should not be used. Keyed by
   *  VARIANT id, which is what a stage stores and what the quote counts. */
  const deckTypes = useMemo<(DeckType & { name: string })[]>(
    () =>
      catalog
        .filter((p) => STAGE_PIECE_CATEGORIES.includes(p.category) && !p.archived)
        // Rectangles the fill lays in rows — and every SHAPED piece (a quarter-round, a deck with a
        // curved side, a triangle), which the rim of a curved or angled stage is built of where it
        // fits (lib/studio/stage-rim.ts). A piece made of several added shapes is a stage of its own.
        .filter((p) => !p.appearance?.parts?.length)
        // The FIRST variant, not the event's shade: a deck's id is structural — a stage stores it and
        // is laid from it — and must be the same id whatever event is open (firstVariantId).
        .map((p) => ({ name: p.name, ...deckTypeOf(firstVariantId(p), p) }))
        .filter((t) => t.widthMm > 0 && t.depthMm > 0),
    [catalog],
  );

  /** What already stands where a stage is being drawn — other stages, hired decks, the venue's own
   *  staging — for the one question worth asking before laying another on top: does it overlap. The
   *  stage being edited is not in its own way. */
  const editingStage = stageFill?.editing;
  const stageObstacles = useMemo(() => {
    const out: Point[][] = [];
    for (const p of doc.placements) {
      if (p.tableId || p.id === editingStage || resolve(p.variantId)?.solid !== "stage") continue;
      const g = geometryOf({ kind: "placement", id: p.id });
      if (g) out.push(...g.polysAt(g.centre));
    }
    for (const f of arranged.features) {
      if (f.kind !== "stage") continue;
      const g = geometryOf({ kind: "feature", id: f.id });
      if (g) out.push(...g.polysAt(g.centre));
    }
    return out;
  }, [doc.placements, arranged.features, geometryOf, editingStage]);

  /** The stage the area tool would make — its outline, frame and shape — from the LIVE state: cheap,
   *  so it follows every frame of a grip being dragged. Its decks are laid below, from the state once
   *  it has SETTLED. */
  const stageShape = useMemo(() => {
    if (stageFill?.phase !== "pick") return null;
    // A round area is a curve, not corners to tidy: cleanOutline would square up what it should not.
    // stageFromArea keeps a curved outline's corners in their order, so its smooth corners hold.
    const curved = !!stageFill.smooth?.length;
    const clean = curved ? { outline: stageFill.polygon, front: stageFill.front } : cleanOutline(stageFill.polygon, stageFill.front);
    const at = stageFromArea(clean.outline, clean.front);
    // A rectangle's corners rounded, its front bowed (the "פינות" chip): shaped from the PLAIN
    // rectangle every time, in the stage's own frame, and stood where the rectangle was drawn —
    // the shape pushes its box forward by the bow, so the placement moves by the offset. Only a
    // rectangle is shaped: an area dragged out of square keeps its corners.
    const shape = curved ? null : stageShapeOf(stageFill);
    const rect = shape ? stageRect(at) : null;
    const shaped = shape && rect ? shapedRect(rect.widthMm, rect.depthMm, shape) : null;
    const position = shaped ? (() => {
      const c = toRoom({ position: at.position, rotation: at.rotation }, shaped.offset);
      return { x: Math.round(c.x), y: Math.round(c.y) };
    })() : at.position;
    // The decks put by hand stand in the room; the stage holds them in its own frame — those its
    // outline holds. One it no longer holds (a side typed shorter past it) is set aside: not laid,
    // drawn, counted or billed, on a new stage as on an edited one, and back if the outline grows
    // round it again (lib/studio/deck-move.ts heldPieces — QA 2026-11-20, ST-5). `held` names each
    // kept piece by its place in the fill state, which is how the canvas and the bar pick it.
    const carried = stageFill.pieces?.length ? carryPieces(stageFill.pieces, ROOM_FRAME, { position, rotation: at.rotation }) : undefined;
    const held = carried ? heldPieces(carried, shaped ? shaped.outline : at.outline) : [];
    const pieces = carried ? held.map((k) => carried[k]) : undefined;
    const stage: StageBuild = {
      outline: shaped ? shaped.outline : at.outline,
      front: shaped ? shaped.front : at.front,
      decks: stageFill.chosen,
      ...(curved ? { smooth: [...stageFill.smooth!] } : shaped?.smooth ? { smooth: shaped.smooth } : {}),
      ...(shaped && shape ? { ...(shape.roundedMm ? { roundedMm: shape.roundedMm, roundedAt: shape.roundedAt } : {}), ...(shape.bowMm ? { bowMm: shape.bowMm } : {}) } : {}),
      ...(stageFill.exceed ? { exceed: true } : {}),
      ...(pieces?.length ? { pieces } : {}),
    };
    const placement = {
      id: stageFill.editing ?? "preview",
      variantId: stageFill.chosen[0] ?? "",
      layer: "floor" as const,
      quantity: 1,
      scale: 1,
      position,
      rotation: at.rotation,
      stage,
    };
    return {
      placement,
      overlaps: stageObstacles.some((o) => polygonsOverlap(o, clean.outline)),
      /** The shaped outline where it stands in the room — what the canvas draws instead of the plain
       *  rectangle while a shape is on. */
      shapedOutline: shaped ? stageOutlineInRoom(placement) : null,
      /** Each of the stage's pieces, by its place among the fill state's (the rest are set aside). */
      held,
    };
  }, [stageFill, stageObstacles]);
  /** …and its decks, built by the SAME functions the saved stage is counted with
   *  (lib/design-document/stage.ts) — so what the preview shows is what the quote bills — from the
   *  state as it stood STAGE_SETTLE_MS after it last changed, and never mid-drag (useSettled): laying
   *  a big stage costs tens to hundreds of milliseconds, and a grip dragged across the plan used to
   *  re-lay it on every frame (2026-10-31, the user: "put a debounce on the stage fill-out"). The
   *  canvas draws the live outline over the settled decks, dimmed while they are behind it. */
  const layPreview = useCallback((placement: StagePlacement) => {
    const laid = layStage(placement.stage, deckOf);
    return { ...laid, decks: stageDecksInRoom(placement, deckOf), missing: stageMissingInRoom(placement, deckOf), holes: stageHolesInRoom(placement, deckOf) };
  }, []);
  const settledShape = useSettled(stageShape, STAGE_SETTLE_MS);
  const stagePreview = useMemo(() => {
    if (!settledShape) return null;
    const laid = layPreview(settledShape.placement);
    // The layout numbers the stage's pieces among those its outline holds; the canvas and the bar name
    // each by its place in the fill state (ST-5).
    const home = settledShape.held;
    const layout = {
      ...laid,
      decks: laid.decks.map((d) => (d.piece === undefined ? d : { ...d, piece: home[d.piece] ?? d.piece })),
      holes: laid.holes.map((h) => ({ ...h, piece: home[h.piece] ?? h.piece })),
    };
    return { placement: settledShape.placement, layout };
  }, [settledShape, layPreview]);
  const stageLayout = stagePreview?.layout ?? null;
  const previewStale = !!stageShape && settledShape !== stageShape;
  /** The lengths the decks in hand build exactly — what a side being drawn, or a corner of the
   *  preview being dragged, is pulled to (lib/studio/stage-fill.ts lengthSnapper). */
  const areaLengthSnap = useMemo(() => {
    const ids = stageFill?.chosen;
    const types = ids?.length ? deckTypes.filter((t) => ids.includes(t.id)) : deckTypes;
    return lengthSnapper(types);
  }, [stageFill?.chosen, deckTypes]);

  const startStageFill = useCallback(() => {
    if (stageFill) {
      setStageFill(null);
      return;
    }
    setSelected([]);
    if (deckTypes.length > 0) {
      setStageFill({ phase: "draw" });
      return;
    }
    // A studio with nothing at all to build a stage from. Rather than send the designer off to type
    // a deck in, give the studio the base decks (and the stairs and skirt a stage is finished with)
    // — its own rows, add-only — and carry on. Not for crew, who adds nothing to the catalog.
    if (!canCatalog) {
      showHint("אין בקטלוג במות או פלטות מלבניות - בעלי העסק או המעצבים יכולים להוסיף אותן בקטלוג");
      return;
    }
    void installStageBasics().then((list) => {
      const has = list?.some((p) => STAGE_PIECE_CATEGORIES.includes(p.category) && !p.archived);
      if (!has) {
        showHint("אין בקטלוג במות או פלטות מלבניות, והוספת פלטות הבסיס נכשלה - נסו שוב, או הוסיפו במה בקטלוג");
        return;
      }
      showHint("נוספו לקטלוג פלטות במה 244×122, 244×80, 244×60 ו־244×40, מדרגות וחצאית - אפשר לשנות להן מחיר ושם בקטלוג");
      setStageFill({ phase: "draw" });
    });
  }, [stageFill, deckTypes.length, installStageBasics, canCatalog]);

  /** An area just closed: the decks already chosen (every deck, the first time), and the front is
   *  the side that faces the room — the edge away from the wall the stage is standing against. A
   *  click on another edge changes it. A redraw of a stage being edited stays that stage's edit. */
  /** The decks a new stage starts from: the ones the last stage on this plan was built of — one
   *  system, one height — while the studio still has them; else every deck it has. Choosing every
   *  deck mixed the 40cm sheets with the 60cm ones and the 40×122 step pieces, and the fill picked
   *  between them by geometry alone (a U came out as hundreds of step pieces). */
  const lastStageDecks = useCallback(() => {
    const last = [...doc.placements].reverse().find((p) => p.stage)?.stage?.decks.filter((id) => deckTypes.some((t) => t.id === id));
    return last?.length ? last : deckTypes.map((t) => t.id);
  }, [doc.placements, deckTypes]);

  const openStageFill = useCallback(
    (polygon: Point[], smooth?: number[], joined?: { stageId: string }) =>
      setStageFill((cur) => {
        const wd = (p: Point) => nearestWall(plan.structure, p)?.distanceMm ?? Infinity;
        // A round area faces the room from the stretch of its rim farthest from any wall: a
        // half-round along a wall faces out from its apex, a disc away from the wall nearest it.
        const front = smooth?.length
          ? polygon.reduce((best, a, i) => {
              const b = polygon[(i + 1) % polygon.length];
              const d = wd({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
              return d > best.d + 1 ? { i, d } : best;
            }, { i: 0, d: -Infinity }).i
          : defaultFront(polygon, wd);
        return {
          phase: "pick",
          polygon,
          front,
          ...(smooth?.length ? { smooth } : {}),
          shape: cur?.shape,
          chosen: cur?.chosen ?? lastStageDecks(),
          editing: cur?.editing,
          ...(cur?.pieces?.length ? { pieces: cur.pieces } : {}),
          // Closed along another stage (EVE-205): the finish may grow THAT stage — never while
          // reshaping one.
          ...(joined && !cur?.editing ? { joinedStage: joined.stageId } : {}),
        };
      }),
    [plan.structure, lastStageDecks],
  );

  /** The deck the fill tool has picked, as the bar shows it (PickedDeck): a piece by its index, or a
   *  laid deck by its index in the preview — with its facing relative to the stage and its centre
   *  from the area's left end and its front, in the stage's frame. */
  const pickedDeck = useMemo((): PickedDeck | null => {
    if (stageFill?.phase !== "pick" || !stageFill.picked || !stageShape || !stageLayout) return null;
    const ref = stageFill.picked;
    const frame = stageShape.placement;
    const bounds = boundsOf(frame.stage.outline);
    const rel = (deg: number) => (((deg - (frame.rotation || 0)) % 360) + 360) % 360;
    const at = (centre: DocPoint) => {
      const q = toStageFrame(frame, centre);
      return { xMm: Math.round(q.x - bounds.minX), yMm: Math.round(q.y - bounds.minY) };
    };
    if (ref.kind === "piece") {
      // A piece the outline no longer holds is set aside (ST-5): nothing on the plan to act on.
      const pc = stageShape.held.includes(ref.index) ? stageFill.pieces?.[ref.index] : undefined;
      const t = pc ? deckOf(pc.variantId) : undefined;
      if (!pc || !t) return null;
      return { ref, typeId: pc.variantId, widthMm: t.widthMm, depthMm: t.depthMm, pinned: true, hole: !!pc.hole, shaped: !!(t.round || t.outline), rotationDeg: rel(pc.rotation || 0), ...at(pc.centre) };
    }
    const d = stageLayout.decks[ref.index];
    if (!d) return null;
    const t = deckOf(d.typeId);
    return { ref, typeId: d.typeId, widthMm: d.widthMm, depthMm: d.depthMm, pinned: false, hole: false, shaped: !!(t?.round || t?.outline), rotationDeg: rel(d.rotation), ...at(d.centre) };
  }, [stageFill, stageShape, stageLayout]);

  /** The designer's verbs on a deck of the preview (DeckAction) — from the bar, the deck's right-click
   *  menu and the keys; on `on`, else on the picked one. Every one but a release pins a laid deck
   *  where it stands: it becomes a PIECE of the stage (StageBuild.pieces — the same field a half-round
   *  stands in; a hole is a piece of nothing), held in the fill state in the ROOM's frame, and the fill
   *  lays the rest round it (lib/studio/deck-move.ts). One copy lands flush beside its source. */
  const deckAction = useCallback(
    (action: DeckAction, on?: DeckRef) => {
      const shape = stageShape;
      const layout = stageLayout;
      setStageFill((cur) => {
        if (cur?.phase !== "pick" || !shape || !layout) return cur;
        if (action.type === "releaseAll") {
          const { pieces: _all, picked: _p, ...rest } = cur;
          return rest;
        }
        if (action.type === "unpick") {
          const { picked: _p, ...rest } = cur;
          return rest;
        }
        const ref = on ?? cur.picked;
        if (!ref) return cur;
        const pinned = cur.pieces ?? [];
        const was = ref.kind === "piece" ? pinned[ref.index] : undefined;
        const laid = ref.kind === "deck" ? layout.decks[ref.index] : undefined;
        if (!was && !laid) return cur;
        if (action.type === "release") {
          if (!was) return cur;
          const pieces = pinned.filter((_, k) => k !== ref.index);
          const { pieces: _was, picked: _p, ...rest } = cur;
          return pieces.length ? { ...rest, pieces } : rest;
        }
        const base: StagePiece = was ?? { variantId: laid!.typeId, centre: laid!.centre, rotation: laid!.rotation };
        const frame = shape.placement;
        const inFrame = (c: DocPoint) => toStageFrame(frame, c);
        const bounds = boundsOf(frame.stage.outline);
        const roomRot = (relDeg: number) => (((relDeg + (frame.rotation || 0)) % 360) + 360) % 360;
        const round = (c: DocPoint) => ({ x: Math.round(c.x), y: Math.round(c.y) });
        let next: StagePiece = base;
        let extra: StagePiece | null = null;
        switch (action.type) {
          case "swap":
            next = { ...base, variantId: action.typeId };
            break;
          case "turn":
            next = { ...base, rotation: (((base.rotation || 0) + 90) % 360 + 360) % 360 };
            break;
          case "rotate":
            next = { ...base, rotation: roomRot(action.deg) };
            break;
          case "flip": {
            const { mirrored: _m, ...plain } = base;
            next = base.mirrored ? plain : { ...base, mirrored: true };
            break;
          }
          case "hole": {
            const { hole: _h, ...plain } = base;
            next = action.on ? { ...base, hole: true } : plain;
            break;
          }
          case "place":
            next = { ...base, centre: round(toRoom(frame, { x: bounds.minX + action.xMm, y: bounds.minY + action.yMm })) };
            break;
          case "move":
            next = { ...base, centre: round(action.centre) };
            break;
          case "nudge":
            next = { ...base, centre: round({ x: base.centre.x + action.dx, y: base.centre.y + action.dy }) };
            break;
          case "pin":
            break;
          case "duplicate": {
            // Flush beside it along the stage's front, snapped as a drag would be — the others out of
            // the way of it as snapDeck sees them.
            const t = deckOf(base.variantId);
            const local = inFrame(base.centre);
            const box = t ? deckBox(local, t.widthMm, t.depthMm, (base.rotation || 0) - (frame.rotation || 0)) : null;
            const want = box ? { x: local.x + box.widthMm, y: local.y } : { x: local.x + 1000, y: local.y };
            const others = [...layout.decks, ...layout.holes].flatMap((o) => {
              const b = deckBox(inFrame(o.centre), o.widthMm, o.depthMm, o.rotation - (frame.rotation || 0));
              return b ? [b] : [];
            });
            const at = box ? snapDeck({ ...box, centre: want }, others, bounds, 80) : want;
            extra = { ...base, centre: round(toRoom(frame, at)) };
            break;
          }
        }
        let pieces = was ? pinned.map((pc, k) => (k === ref.index ? next : pc)) : [...pinned, next];
        let picked: DeckRef = was ? ref : { kind: "piece", index: pieces.length - 1 };
        if (extra) {
          pieces = [...pieces, extra];
          picked = { kind: "piece", index: pieces.length - 1 };
        }
        return { ...cur, pieces, picked };
      });
    },
    [stageShape, stageLayout],
  );
  /** A deck clicked: picked, or — picked already — let go of. Null clears the pick. A pick opens the
   *  end panel's ״פלטה״ group, where its verbs are (the chip it replaced was in view in the bar). */
  const pickDeck = useCallback(
    (ref: DeckRef | null) => {
      // A deck picked opens ITS group (פלטה: every verb on it) — and the end panel with it, when the
      // panel was put away: otherwise the pick changed nothing anyone could see. Not on the
      // toggle-off (the picked deck pressed again lets it go).
      if (ref && !(stageFill?.phase === "pick" && sameDeckRef(stageFill.picked, ref))) {
        groupMemory.open("studio:fill", "deck");
        openEndPanel("studio");
      }
      setStageFill((cur) => {
        if (cur?.phase !== "pick") return cur;
        const { picked: _was, ...rest } = cur;
        return ref === null || sameDeckRef(cur.picked, ref) ? rest : { ...rest, picked: ref };
      });
    },
    [stageFill],
  );
  /** The deck's right-click menu: the bar's verbs, the sizes as a submenu. */
  const deckMenu = useCallback(
    (ref: DeckRef): ContextMenuItem[] => {
      const cur = stageFill?.phase === "pick" ? stageFill : null;
      if (!cur || !stageLayout) return [];
      const pc = ref.kind === "piece" ? cur.pieces?.[ref.index] : undefined;
      const d = ref.kind === "deck" ? stageLayout.decks[ref.index] : undefined;
      const typeId = pc?.variantId ?? d?.typeId;
      const t = typeId ? deckOf(typeId) : undefined;
      const shaped = !!(t?.round || t?.outline);
      const act = (action: DeckAction) => () => deckAction(action, ref);
      const sizes = deckTypes.filter((x) => !x.round && !x.outline);
      return [
        { label: "שכפול", icon: Copy, onSelect: act({ type: "duplicate" }) },
        { label: "סיבוב 90°", icon: RotateCw, onSelect: act({ type: "turn" }) },
        ...(shaped ? [{ label: "היפוך", icon: FlipHorizontal2, onSelect: act({ type: "flip" }) }] : []),
        ...(sizes.length > 1
          ? [
              {
                label: "מידה",
                onSelect: () => {},
                children: sizes.map((x) => ({
                  label: `${x.name} · ${Math.round(x.widthMm / 10)}×${Math.round(x.depthMm / 10)}`,
                  disabled: x.id === typeId,
                  onSelect: act({ type: "swap", typeId: x.id }),
                })),
              },
            ]
          : []),
        pc ? { label: "שחרור למילוי", icon: PinOff, onSelect: act({ type: "release" }) } : { label: "נעיצה במקום", icon: Pin, onSelect: act({ type: "pin" }) },
        pc?.hole ? { label: "חזרה לפלטה", icon: Square, onSelect: act({ type: "hole", on: false }) } : { label: "פתח ללא פלטה", icon: Square, onSelect: act({ type: "hole", on: true }) },
      ];
    },
    [stageFill, stageLayout, deckTypes, deckAction],
  );
  /** The keys on the fill tool's picked deck: arrows nudge a centimetre (Shift ten), R turns it a
   *  quarter, Ctrl+D copies it, Delete releases it. True when the key was one of these. */
  const deckKey = useCallback(
    (e: KeyboardEvent): boolean => {
      // The deck the bar shows — never one set aside outside the outline (ST-5).
      if (!pickedDeck) return false;
      const mod = e.ctrlKey || e.metaKey;
      if (!mod && e.key.startsWith("Arrow")) {
        const step = e.shiftKey ? 100 : 10;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        if (!dx && !dy) return false;
        deckAction({ type: "nudge", dx, dy });
        return true;
      }
      if (!mod && isShortcut(e, "r")) {
        deckAction({ type: "turn" });
        return true;
      }
      if (mod && isShortcut(e, "d")) {
        deckAction({ type: "duplicate" });
        return true;
      }
      if (!mod && (e.key === "Delete" || e.key === "Backspace")) {
        deckAction({ type: "release" });
        return true;
      }
      return false;
    },
    [pickedDeck, deckAction],
  );

  /** The venue's walls as polylines in the room — what a stage resized here may not be pushed
   *  through (lib/studio/wall-clip.ts), as the canvas's grips and typed figures may not. */
  const stageWalls = useMemo(() => wallPolylines(plan.structure), [plan.structure]);
  /** Take one of the layout's exact sizes: the area is redrawn at that size, front first — grown or
   *  shrunk along its front from the end that stands against a wall (else about its middle), and
   *  never through a wall: the first of those that fits (QA 2026-11-20, ST-3 — a stage in a corner
   *  "made 7.32" grew about its middle 21cm into the side wall). */
  const resizeStageArea = useCallback(
    (widthMm: number, depthMm: number) => {
      const cur = stageFill;
      if (cur?.phase !== "pick") return;
      const p = cur.polygon;
      const n = p.length;
      const gap = (a: Point, b: Point) => nearestWall(plan.structure, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })?.distanceMm ?? Infinity;
      // The side through the front's first corner, and the side through its second.
      const atStart = gap(p[cur.front], p[(cur.front + n - 1) % n]);
      const atEnd = gap(p[(cur.front + 1) % n], p[(cur.front + 2) % n]);
      const first: "centre" | "start" | "end" = atStart <= WALL_HUG_MM && atStart <= atEnd ? "start" : atEnd <= WALL_HUG_MM ? "end" : "centre";
      const anchors = [first, ...(["centre", "start", "end"] as const).filter((a) => a !== first)];
      const polygon = anchors.map((a) => resizeRect(p, cur.front, widthMm, depthMm, a)).find((q) => !stageWalls.length || !crossesWalls(q, stageWalls, p));
      if (!polygon) {
        showHint("המידה לא נכנסת כאן - הבמה תעבור דרך קיר");
        return;
      }
      setStageFill((c) => (c === cur ? { ...c, polygon, front: 0 } : c));
    },
    [stageFill, plan.structure, stageWalls, setStageFill],
  );

  /** The studio's railing rule (settings → במות). Off until the studio says otherwise — and off while
   *  it is being read, rather than guessing a height for a frame. */
  const [railingAboveMm, setRailingAboveMm] = useState<number | null>(null);
  /** The studio's stair module (settings → במות): the step every NEW stage is built in
   *  (StageBuild.riserMm / treadMm, seeded through `stageParts`). Null = the defaults. */
  const [stairStep, setStairStepRule] = useState<{ riserMm: number | null; treadMm: number | null }>({ riserMm: null, treadMm: null });
  useEffect(() => {
    let live = true;
    fetchStageRules()
      .then((r) => {
        if (!live) return;
        setRailingAboveMm(r.railingAboveMm);
        setStairStepRule({ riserMm: r.stairRiserMm, treadMm: r.stairTreadMm });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  /** How far a point is from the venue's nearest wall — which sides of a stage are against one. */
  const wallDistance = useCallback((p: Point) => nearestWall(plan.structure, p)?.distanceMm ?? Infinity, [plan.structure]);
  /** …and, for one stage, from the other stages too: a side pushed flush against another stage (and
   *  not merged with it) needs no stairs, no skirt, and is not an open edge. Every question asked
   *  about one stage's edges goes through this, whether the stage was drawn or laid by hand. */
  /** The doors' openings in the room: a flight may be set into a stage standing against a wall where
   *  a door is in that wall (lib/design-document/stage.ts baseAtDoor). */
  const doors = useMemo(() => doorOpenings(plan.structure), [plan.structure]);
  const wallDistanceFor = useCallback(
    (stageId: string | undefined) => {
      const others = doc.placements
        .filter((x) => x.stage && x.id !== stageId)
        .map((x) => stageOutlineInRoom(x as StagePlacement));
      return others.length ? besideNeighbours(wallDistance, others) : wallDistance;
    },
    [doc.placements, wallDistance],
  );

  /** A template's own finish rows, so they win over the studio's defaults when it is placed. */
  const templateFinishes = (st: StageBuild): Partial<StageBuild> =>
    Object.fromEntries(
      (["stairsVariant", "skirtVariant", "benchVariant", "barrierVariant", "backdropVariant", "rampVariant"] as const)
        .filter((k) => st[k])
        .map((k) => [k, st[k]]),
    );

  /** The catalog rows a new stage counts its stairs and skirt as — the studio's first of each. */
  const stageParts = useMemo(() => {
    const first = (category: string) => {
      const p = catalog.find((x) => x.category === category && !x.archived);
      // Structural, like a deck's id (see deckTypes): the row a stage COUNTS its stairs as.
      return p ? firstVariantId(p) : undefined;
    };
    return {
      stairsVariant: first("stage-stairs"),
      skirtVariant: first("stage-skirts"),
      benchVariant: first("stage-benches"),
      barrierVariant: first("stage-barriers"),
      backdropVariant: first("stage-backdrops"),
      rampVariant: first("stage-ramps"),
      // The studio's stair module, when it has one: every new stage is built in it from here on
      // (StageBuild.riserMm / treadMm) — and keeps it, whatever the setting says later.
      ...(stairStep.riserMm ? { riserMm: stairStep.riserMm } : {}),
      ...(stairStep.treadMm ? { treadMm: stairStep.treadMm } : {}),
    };
  }, [catalog, stairStep]);
  /** A studio that builds from its own stages may never have had the stairs, skirt, banquette and
   *  barrier rows — give it them (add-only, those four only) the first time a stage needs one, so
   *  the quote can count what the plan shows. */
  const ensureStageParts = useCallback(() => {
    if (canCatalog && Object.values(stageParts).some((v) => !v)) void installStageParts();
  }, [stageParts, installStageParts, canCatalog]);

  /** Put the stage on the plan — ONE placement, whatever it is built of — or, when a stage was being
   *  edited, give that one its new outline. Its variant is the deck it is mostly built from: that is
   *  what the catalog rail and the solid-against-solid rule read it as; the quote never does.
   *
   *  A NEW stage gets its height (its decks'), the studio's stairs and skirt rows, and one flight on
   *  a side that is not against a wall — never a platform nobody can get onto. An EDITED one keeps
   *  all of that, its levels carried to where they stood in the room. */
  const commitStageFill = useCallback(() => {
    if (stageFill?.phase !== "pick" || !stageShape) return;
    // Laid afresh from the LIVE shape: the settled preview may still be a step behind a grip let go
    // a moment ago.
    const { placement } = stageShape;
    const layout = layPreview(placement);
    if (layout.decks.length === 0) return;
    const tally = new Map<string, number>();
    for (const d of layout.decks) tally.set(d.typeId, (tally.get(d.typeId) ?? 0) + 1);
    const variantId = [...tally.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const count = layout.decks.length;
    const old = stageFill.editing ? doc.placements.find((p) => p.id === stageFill.editing) : undefined;
    if (old?.stage) {
      const was = old as StagePlacement;
      const frame = { position: placement.position, rotation: placement.rotation, mirrored: false };
      const levels = carryLevels(old.stage.levels, old, frame);
      // The fill tool's own answers replace the old ones — the decks it may use, and whether they
      // may exceed the line — which is why `exceed` is taken off before the spread rather than
      // overwritten: switching it off has to leave no key behind.
      // …and so do its curve (an area redrawn round, or square) and its pieces — a half-round, and
      // every deck put by hand — which the fill tool held in the room and the preview carried into
      // the new frame; each kept only while it is still on the stage.
      // …and so does the shape (a radius, a bow) the "פינות" chip gave the rectangle, or took off it.
      const { exceed: _wasExceeding, smooth: _wasSmooth, pieces: _wasPieces, roundedMm: _wasRounded, roundedAt: _wasRoundedAt, bowMm: _wasBow, ...keep } = old.stage;
      const pieces = placement.stage.pieces?.filter((pc) => pointInPolygon(pc.centre, placement.stage.outline));
      const now: StagePlacement = {
        ...was,
        ...frame,
        stage: {
          ...keep,
          outline: placement.stage.outline,
          front: placement.stage.front,
          decks: placement.stage.decks,
          levels,
          ...(placement.stage.smooth?.length ? { smooth: placement.stage.smooth } : {}),
          ...(pieces?.length ? { pieces } : {}),
          ...(placement.stage.roundedMm ? { roundedMm: placement.stage.roundedMm, roundedAt: placement.stage.roundedAt } : {}),
          ...(placement.stage.bowMm ? { bowMm: placement.stage.bowMm } : {}),
          ...(placement.stage.exceed ? { exceed: true } : {}),
        },
      };
      // The outline may have new corners, so side numbers mean nothing now: every item goes back to
      // the side it stood on, by where it stood; what the reshape left bare STAYS bare (2026-10-30,
      // the user: a stage gets no flights it was not given) — runs on one side become one.
      const carried = rehomeEdgeItems(was, now, uid).filter((st) => !st.level || levels?.some((l) => l.id === st.level));
      const stairs = tidyEdgeItems({ ...now.stage, stairs: carried });
      const kept = new Set(stairs.map((st) => st.id));
      // Dressing on a banquette the reshape took away goes with it.
      const orphans = doc.placements.filter((x) => x.perch?.stageId === old.id && !kept.has(x.perch.itemId));
      batch([
        ...orphans.map((x) => ({ type: "removePlacement" as const, id: x.id })),
        { type: "setPlacementStage", id: old.id, stage: { ...now.stage, stairs }, ...frame },
      ]);
      setSelected([{ kind: "placement", id: old.id }]);
      showHint(`הבמה עודכנה - ${count} פלטות`);
    } else {
      const id = uid();
      // A new stage carries NO edge items (2026-10-30, the user: "put nothing") — flights, banquettes
      // and barriers are clicked onto its sides, or laid in one go from the bar's "קצוות פתוחים".
      const stage: StageBuild = { ...placement.stage, heightMm: stageHeight(placement.stage, deckOf), ...stageParts, stairs: [] };
      act({ type: "addPlacement", placement: { ...placement, id, variantId, stage } });
      landNew([{ kind: "placement", id }]);
      setSelected([{ kind: "placement", id }]);
      ensureStageParts();
      showHint(`נוספה במה - ${count} פלטות. לחיצה על צד מוסיפה מדרגות, בנקט או מחסום`);
    }
    setStageFill(null);
  }, [stageFill, stageShape, layPreview, act, batch, doc.placements, stageParts, ensureStageParts, landNew]);

  /** "הרחבת הבמה" (connected drawings §3, EVE-205): the stage the area was closed along, grown by it
   *  (lib/studio/stage-grow.ts — mergeStages with that stage first, so it keeps its id, height,
   *  levels, decks and settings), from the LIVE shape like the commit. Null: no grow on offer. */
  const stageGrowth = useMemo(() => {
    if (stageFill?.phase !== "pick" || !stageFill.joinedStage || stageFill.editing || !stageShape) return null;
    const started = doc.placements.find((p) => p.id === stageFill.joinedStage);
    if (!started?.stage) return null;
    const growth = growStage(started as StagePlacement, stageShape.placement as StagePlacement, deckOf);
    return growth ? { started: started as StagePlacement, growth } : null;
  }, [stageFill, stageShape, doc.placements]);
  /** The kinds of edge item the seam takes away, whole or in part ("מדרגות, בנקט"), said before the
   *  click. */
  const growTakes = (() => {
    const gone = stageGrowth?.growth.swallowed ?? [];
    return gone.length ? [...new Set(gone.map((it) => EDGE_KIND_LABEL[edgeKind(it)]))].join(", ") : undefined;
  })();
  /** Grows it: ONE undo entry — the stage's new build, and the dressing that stood on a banquette the
   *  seam took away (as a reshape does). */
  const growStageFill = useCallback(() => {
    if (!stageGrowth) return;
    const { started, growth } = stageGrowth;
    const kept = new Set((growth.stage.stairs ?? []).map((st) => st.id));
    const orphans = doc.placements.filter((x) => x.perch?.stageId === started.id && !kept.has(x.perch.itemId));
    batch([
      ...orphans.map((x) => ({ type: "removePlacement" as const, id: x.id })),
      { type: "setPlacementStage", id: started.id, stage: growth.stage, position: growth.position, rotation: growth.rotation, mirrored: false, scale: 1 },
      // A piece that was never drawn leaves its catalog stretch behind — the outline is the size now.
      ...(started.sizeMm ? [{ type: "resizePlacement" as const, id: started.id, sizeMm: null }] : []),
    ]);
    setSelected([{ kind: "placement", id: started.id }]);
    ensureStageParts();
    setStageFill(null);
    showHint(["הבמה הורחבה", growTakes ? `ההרחבה הסירה מהתפר: ${growTakes}` : null, "Ctrl+Z מחזיר"].filter(Boolean).join(" · "));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- showHint, setSelected and setStageFill are stable setters
  }, [stageGrowth, growTakes, doc.placements, batch, ensureStageParts]);

  /** The one selected stage, if the selection is exactly that. */
  const soleStage = useMemo(() => {
    if (sole?.kind !== "placement") return null;
    const p = doc.placements.find((x) => x.id === sole.id);
    return p?.stage ? (p as StagePlacement) : null;
  }, [sole, doc.placements]);

  /** The stairs / banquette / barrier being edited, on the selected stage. Let go the moment that
   *  stage stops being the selection or the item stops existing — adjusted during render. */
  const [activeEdge, setActiveEdge] = useState<string | null>(null);
  if (activeEdge && !soleStage?.stage.stairs?.some((st) => st.id === activeEdge)) setActiveEdge(null);

  /** Where each stage on the plan needs a railing, by the studio's rule — drawn on the stage. */
  const stageRailings = useMemo(() => {
    if (!railingAboveMm) return undefined;
    const out: Record<string, EdgeRun[]> = {};
    for (const p of doc.placements) if (p.stage) out[p.id] = railingRuns(p as StagePlacement, deckOf, railingAboveMm, wallDistanceFor(p.id));
    return out;
  }, [doc.placements, railingAboveMm, wallDistanceFor]);

  const stagePanel = useMemo<StagePanel | null>(() => {
    if (!soleStage) return null;
    const stage = soleStage.stage;
    const laid = layStage(stage, deckOf);
    const counts = new Map<string, number>();
    for (const d of laid.decks) counts.set(d.typeId, (counts.get(d.typeId) ?? 0) + 1);
    const front = stage.outline[stage.front];
    const frontNext = stage.outline[(stage.front + 1) % stage.outline.length];
    const side = (edge: number) => {
      if (edge === stage.front) return "בחזית";
      const a = stage.outline[edge];
      const b = stage.outline[(edge + 1) % stage.outline.length];
      if (!a || !b || !front || !frontNext) return "בצד";
      const u = { x: b.x - a.x, y: b.y - a.y };
      const f = { x: frontNext.x - front.x, y: frontNext.y - front.y };
      const cos = (u.x * f.x + u.y * f.y) / (Math.hypot(u.x, u.y) * Math.hypot(f.x, f.y) || 1);
      return cos < -0.9 ? "מאחור" : "בצד";
    };
    const railing = railingAboveMm ? (stageRailings?.[soleStage.id] ?? []) : null;
    const wdSole = wallDistanceFor(soleStage.id);
    // A carpet laid as the stage's surface runs down its flights (EVE-126, lib/design-document/stair-carpet.ts).
    const surfaceCarpet = !!stage.surfaceVariant && surfaceIsCarpet(resolve(stage.surfaceVariant)?.product);
    const edges: StageEdgeRow[] = (stage.stairs ?? []).flatMap((st) => {
      const shape = edgeItemShape(stage, st, deckOf);
      if (!shape) return [];
      const k = edgeKind(st);
      const sinkable = k === "stairs" || k === "bench";
      return [
        {
          id: st.id,
          kind: edgeKind(st),
          inner: shape.inner,
          outerFits: sinkable ? stairFits(soleStage, { ...st, inner: undefined }, deckOf, wdSole, doors).ok : true,
          innerFits: sinkable ? stairFits(soleStage, { ...st, inner: true }, deckOf, wdSole, doors).ok : false,
          side: st.level ? "במפלס" : stageSide(stage, undefined, st.edge)?.curved ? "על הקשת" : side(st.edge),
          widthMm: shape.widthMm,
          full: !!st.full,
          carpet: surfaceCarpet && edgeKind(st) === "stairs" ? flightCarpeted(stage, st, true) : null,
          risers: shape.risers,
          riserMm: shape.riserMm,
          autoRisers: autoRisers(shape.riseMm, stairStepOf(stage).riserMm),
          manual: !!st.risers,
          depthMm: shape.depthMm,
          heightMm: shape.heightMm,
          sofaHeightMm: shape.sofaHeightMm,
          seats: shape.seats,
          chairSeats: shape.chairs.length,
          sofaSeats: shape.sofaSeats,
          // The two sides as laid (./bench.ts) — a sofa's run and seat included, and what each seats
          // when nobody typed a count — and whether each count was typed (benchSideRows).
          ...benchSideRows(st, shape.bench),
          dressed: doc.placements.filter((x) => x.perch?.stageId === soleStage.id && x.perch.itemId === st.id).length,
        },
      ];
    });
    return {
      edges,
      activeEdge: edges.find((e) => e.id === activeEdge) ?? null,
      gapsMm: edgeGaps(soleStage, deckOf, wallDistanceFor(soleStage.id)).reduce((t, g) => t + g.lengthMm, 0),
      benchCounted: !!(stage.benchVariant ?? stageParts.benchVariant),
      barrierCounted: !!(stage.barrierVariant ?? stageParts.barrierVariant),
      surface: stage.surfaceVariant ?? null,
      surfaceOptions: catalog
        .filter((x) => x.category === "stage-surfaces" && !x.archived)
        .map((x) => ({ value: firstVariantId(x), label: x.name })),
      areaMm2: stageAreaMm2(stage, deckOf),
      corners: stage.corners !== false,
      exceed: stage.exceed === true,
      cornerCount: stageCorners(stage, deckOf).length,
      // A rounded or bowed rectangle reads its box, like a round stage does.
      size: stageRect(stage) ?? (stageIsRound(stage) || stageShapeOf(stage) ? stageBox(stage) : null),
      round: stageIsRound(stage),
      shaped: !!stageShapeOf(stage),
      deckCount: laid.decks.length,
      coverage: laid.coverage,
      decks: [...counts.entries()].map(([id, count]) => ({ name: resolve(id)?.product.name ?? "פלטה", count })),
      heightMm: stageHeight(stage, deckOf),
      levels: (stage.levels ?? []).map((l) => ({ id: l.id, heightMm: l.heightMm, deckCount: laid.decks.filter((d) => d.level === l.id).length })),
      skirtMm: skirtMm(soleStage, deckOf, wallDistanceFor(soleStage.id)),
      railingMm: railing ? railing.reduce((s, r) => s + r.lengthMm, 0) : null,
      railingAboveMm,
      stairStep: { ...stairStepOf(stage), own: !!(stage.riserMm || stage.treadMm) },
      stairsCounted: !!(stage.stairsVariant ?? stageParts.stairsVariant),
      skirtCounted: !!(stage.skirtVariant ?? stageParts.skirtVariant),
      missing: laid.missing,
      pieceTypes: deckTypes,
      chosen: stage.decks,
    };
  }, [soleStage, railingAboveMm, stageRailings, wallDistanceFor, doors, activeEdge, doc.placements, stageParts, catalog, deckTypes]);

  /** A rectangular stage typed to an exact size: the back stays where it stands and the front moves
   *  toward the room — what pulling its front handle does — with no snapping at all. */
  const setStageSize = useCallback(
    (size: { widthMm: number; depthMm: number }) => {
      if (!soleStage) return;
      if (size.widthMm < 100 || size.depthMm < 100) return;
      const st = soleStage.stage;
      // The new stage, put with its middle `dx` along its front from where it was — the back held where
      // it stands — and never through a wall (QA 2026-11-20, ST-3). Of its middle and its two sides,
      // the side against a wall is held first, so a stage beside a wall grows from it, not into it;
      // the first that fits is taken.
      const was = stageOutlineInRoom(soleStage);
      const place = (widthNow: number, make: (dx: number) => { stage: StageBuild; position: DocPoint }) => {
        const half = widthNow / 2;
        const grow = (size.widthMm - widthNow) / 2;
        const gap = (x: number) => wallDistance(toRoom(soleStage, { x, y: 0 }));
        const order = gap(-half) <= WALL_HUG_MM && gap(-half) <= gap(half) ? [grow, 0, -grow] : gap(half) <= WALL_HUG_MM ? [-grow, 0, grow] : [0, grow, -grow];
        for (const dx of order) {
          const next = make(dx);
          if (stageWalls.length && crossesWalls(next.stage.outline.map((q) => toRoom({ ...soleStage, position: next.position }, q)), stageWalls, was)) continue;
          act({ type: "setPlacementStage", id: soleStage.id, stage: { ...next.stage, stairs: separateEdgeItems(next.stage) }, position: next.position });
          return;
        }
        showHint("המידה לא נכנסת כאן - הבמה תעבור דרך קיר");
      };
      const at = (dx: number, dy: number) => {
        const c = toRoom(soleStage, { x: dx, y: dy });
        return { x: Math.round(c.x), y: Math.round(c.y) };
      };
      const cur = stageRect(st);
      if (cur) {
        place(cur.widthMm, (dx) => {
          const position = at(dx, (cur.depthMm - size.depthMm) / 2);
          const levels = carryLevels(st.levels, soleStage, { ...soleStage, position });
          return { stage: { ...st, outline: rectOutline(size.widthMm, size.depthMm), levels }, position };
        });
        return;
      }
      // A rounded or bowed rectangle: the plain rectangle at the new size, shaped the same way again
      // (the typed size is the BOX, bow included) — the back held where it stands.
      const shape = stageShapeOf(st);
      if (shape && plainRect(st)) {
        const box = stageBox(st);
        const next = shapedRect(size.widthMm, Math.max(100, size.depthMm - shape.bowMm), shape);
        const { smooth: _s, ...rest } = st;
        place(box.widthMm, (dx) => {
          const position = at(dx, (box.depthMm - size.depthMm) / 2);
          const levels = carryLevels(st.levels, soleStage, { ...soleStage, position });
          return { stage: { ...rest, outline: next.outline, front: next.front, ...(next.smooth ? { smooth: next.smooth } : {}), levels }, position };
        });
        return;
      }
      // A stage with a curve — a disc, an oval, a half-round — is SCALED whole: the curve stays the
      // same curve (its corners and their smoothness), its levels scale with it, its stairs keep
      // their places along their sides, and the back stays where it stands. A whole piece is not its
      // own size any more, so the stage is built of decks from here.
      if (!stageIsRound(st)) return;
      const xs = st.outline.map((q) => q.x);
      const ys = st.outline.map((q) => q.y);
      const w = Math.max(...xs) - Math.min(...xs);
      const d = Math.max(...ys) - Math.min(...ys);
      if (!w || !d || (Math.abs(size.widthMm - w) < 1 && Math.abs(size.depthMm - d) < 1)) return;
      place(w, (dx) => ({ stage: scaleStage(st, size), position: at(dx, (d - size.depthMm) / 2) }));
    },
    [soleStage, act, wallDistance, stageWalls],
  );

  /** Back into the area tool with this stage's own outline, front and decks. */
  const editStage = useCallback(() => {
    if (!soleStage) return;
    // Decks archived since the stage was drawn are not offered again; if none of its decks are left,
    // the edit starts from every deck the catalog has now.
    const still = soleStage.stage.decks.filter((id) => deckTypes.some((t) => t.id === id));
    // A rounded or bowed rectangle reopens as the PLAIN rectangle it was made from, with its shape on
    // the "פינות" chip — so the radius can be changed, or taken off, without rounding a rounded line.
    const plain = plainRect(soleStage.stage);
    const shape = stageShapeOf(soleStage.stage);
    setSelected([]);
    setStageFill({
      phase: "pick",
      polygon: (plain ?? soleStage.stage.outline).map((q) => toRoom(soleStage, q)).map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })),
      front: plain ? 0 : soleStage.stage.front,
      ...(!plain && soleStage.stage.smooth?.length ? { smooth: soleStage.stage.smooth } : {}),
      ...(plain && shape ? { roundedMm: shape.roundedMm, roundedAt: shape.roundedAt, bowMm: shape.bowMm } : {}),
      chosen: still.length ? still : deckTypes.map((t) => t.id),
      editing: soleStage.id,
      ...(soleStage.stage.exceed ? { exceed: true } : {}),
      // Its pieces — a half-round, and every deck put by hand — stand in the room while it is edited.
      ...(soleStage.stage.pieces?.length ? { pieces: carryPieces(soleStage.stage.pieces, soleStage, ROOM_FRAME) } : {}),
    });
  }, [soleStage, deckTypes]);

  /** The stage, taken apart into the decks it was built of — loose, grouped, where they stood — and
   *  its flights into loose stairs beside them. One way: the plan holds decks from here on, for the
   *  designer who needs to move one by hand. */
  const explodeOne = (sp: StagePlacement): { actions: Action[]; added: Placement[]; decks: number } | null => {
    const decks = stageDecksInRoom(sp, deckOf);
    if (decks.length === 0) return null;
    const added: Placement[] = decks.map((d) => ({
      id: uid(),
      variantId: d.typeId,
      layer: "floor",
      quantity: 1,
      position: d.centre,
      rotation: d.rotation,
      scale: 1,
      // A whole piece flipped in the stage comes out flipped.
      ...(d.mirrored ? { mirrored: true } : {}),
    }));
    const stairsVariant = sp.stage.stairsVariant;
    if (stairsVariant && resolve(stairsVariant)) {
      for (const st of sp.stage.stairs ?? []) {
        const shape = stairShape(sp.stage, st, deckOf);
        if (!shape) continue;
        // Its middle, and the way its edge runs there (a flight on a curve, along the tangent).
        const a = toRoom(sp, shape.base);
        const c = toRoom(sp, shape.foot);
        const t = (shape.angleDeg * Math.PI) / 180;
        const b = toRoom(sp, { x: shape.base.x + Math.cos(t), y: shape.base.y + Math.sin(t) });
        added.push({
          id: uid(),
          variantId: stairsVariant,
          layer: "floor",
          quantity: 1,
          position: { x: Math.round((a.x + c.x) / 2), y: Math.round((a.y + c.y) / 2) },
          rotation: Math.round(((((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI) % 360) + 360) % 360),
          scale: 1,
        });
      }
    }
    // What stood on its banquettes stays where it stood, free of the stage.
    const dressed = doc.placements.filter((x) => x.perch?.stageId === sp.id);
    const freed = dressed.flatMap((x) => {
      const bench = benchInRoom(sp, x.perch!.itemId, deckOf);
      const mates = dressed.filter((y) => y.perch!.itemId === x.perch!.itemId);
      const f = bench ? (mates.indexOf(x) + 0.5) / mates.length - 0.5 : 0;
      const spot = bench?.along(f);
      const at = spot ? { x: Math.round(spot.x), y: Math.round(spot.y) } : x.position;
      return [
        { type: "setPlacementPerch" as const, id: x.id, perch: null },
        { type: "movePlacement" as const, id: x.id, position: at },
      ];
    });
    const groupId = uid();
    return {
      actions: [
        ...freed,
        { type: "removePlacement", id: sp.id },
        ...added.map((placement) => ({ type: "addPlacement" as const, placement })),
        ...(added.length > 1 ? [{ type: "group" as const, groupId, refs: added.map((p) => ({ kind: "placement" as const, id: p.id })) }] : []),
      ],
      added,
      decks: decks.length,
    };
  };
  const explodeStage = useCallback(() => {
    if (!soleStage) return;
    const taken = explodeOne(soleStage);
    if (!taken) return;
    batch(taken.actions);
    setSelected(taken.added.map((p) => ({ kind: "placement" as const, id: p.id })));
    showHint(`הבמה פורקה ל־${taken.decks} פלטות`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soleStage, batch, doc.placements]);

  // ── A stage's own parts: its height, its levels, its flights ─────────────────────────────────
  /** Level drawing, or stair placing, on one stage. The area tool draws the level; the canvas offers
   *  the stage's sides for a flight. */
  /** `clip`: the stair / banquette copied off a stage (Ctrl+C on it), placed by this click instead of
   *  a fresh one of `edgeKind` (lib/design-document/edge-copy.ts pasteEdgeAt). */
  const [stageTool, setStageTool] = useState<{ kind: "level" | "stair"; stageId: string; edgeKind?: EdgeKindId; clip?: EdgeClip } | null>(null);
  // Either ends the moment the stage it was for stops being the selection (the bar's ✕ is a finger's
  // Escape) — adjusted during render, like the area tool's reset, rather than in an effect a frame later.
  if (stageTool && soleStage?.id !== stageTool.stageId) setStageTool(null);
  // THE RUG PEN (EVE-127): the rug whose FREE shape is being drawn with the area pen — the stage
  // fill's corners, held to the room's 45° and whole 10cm, the walls kept out. Null when none. The
  // drawn outline replaces the rug's shape in one undo entry; Escape leaves the rug as it was.
  const [rugDraw, setRugDraw] = useState<string | null>(null);
  const touch = useTouch();
  // A rug deleted (or undone away) while its pen is up ends the pen — and so does another area tool
  // (the stage fill, a level, a flight) or the selection leaving that rug: the pen is checked first
  // where a drawn area lands, so left up it would take the stage drawn next as the rug's shape.
  if (
    rugDraw &&
    (!doc.placements.some((x) => x.id === rugDraw) ||
      stageFill ||
      stageTool ||
      !selected.some((r) => r.kind === "placement" && r.id === rugDraw))
  )
    setRugDraw(null);
  /** The pen for a rug's free shape, or a flower area's outline drawn again (EVE-211). */
  const startOutline = (id: string, what: string) => {
    setStageFill(null);
    setStageTool(null);
    setRugDraw(id);
    showHint(`ציירו את ${what}: לחיצה בכל פינה, ${isTouch() ? "ולחיצה על הפינה הראשונה לסיום" : "Enter או לחיצה על הפינה הראשונה לסיום, Esc לביטול"}`);
  };
  /** The flower area being drawn again, when that is what the pen is on. */
  const areaDrawn = rugDraw ? doc.placements.find((x) => x.id === rugDraw && !!x.flowerArea) : undefined;
  /** A rug's form picked on its bar (lib/studio/rug-shape.ts RugForm). Round and oval are laid at its
   *  size as drawn — round at the shorter side, so it never grows past where it stood. */
  const setRugForm = (id: string, form: RugForm) => {
    const p = doc.placements.find((x) => x.id === id);
    if (!p) return;
    if (form === "free") {
      startOutline(id, "השטיח");
      return;
    }
    if (form === "rect") {
      act({ type: "setPlacementOutline", id, shape: null });
      return;
    }
    const dims = resolve(p.variantId)?.product.dimensions;
    const size = p.sizeMm ?? (dims ? { widthMm: dims.widthMm, depthMm: dims.depthMm } : null);
    if (!size?.widthMm || !size.depthMm) return;
    const side = Math.min(size.widthMm, size.depthMm);
    const shape = form === "round" ? ellipseOutline(side, side) : ellipseOutline(size.widthMm, size.depthMm);
    act({ type: "setPlacementOutline", id, shape, ownFrame: true });
  };
  /** A picture uploaded onto a rug as its PRINT (EVE-129, lib/studio/rug-print.ts): laid centred at 60%
   *  of the rug the first time; a replacement lies where the old one did, at its width, with its own
   *  proportion. The answer is a Hebrew reason when it could not be uploaded. */
  const uploadRugPrint = async (id: string, file: File): Promise<string | null> => {
    const p = doc.placements.find((x) => x.id === id);
    if (!p) return null;
    const dims = resolve(p.variantId)?.product.dimensions;
    const size = p.sizeMm ?? (dims?.widthMm && dims.depthMm ? { widthMm: dims.widthMm, depthMm: dims.depthMm } : { widthMm: 2000, depthMm: 2000 });
    try {
      const aspect = await pictureAspect(file);
      const { url } = await uploadFile(file, "product");
      // Into the print the rug has when the upload LANDS (the reducer reads the live document) — a
      // print moved or taken off meanwhile is not undone by a copy from before the upload.
      act({ type: "setPlacementPrintImage", id, url, aspect, ...(p.print ? {} : { first: newPrint(url, aspect, size) }) });
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : "לא ניתן להעלות את התמונה";
    }
  };
  /** The pen closed: the drawn outline (room mm) becomes the rug's, the rug standing where it was drawn. */
  const finishRugDraw = (polygon: Point[]) => {
    const id = rugDraw;
    setRugDraw(null);
    if (!id || polygon.length < 3) return;
    act({ type: "setPlacementOutline", id, shape: { outline: polygon }, position: { x: 0, y: 0 }, rotation: 0 });
    setSelected([{ kind: "placement", id }]);
  };
  const toolStage = useMemo(() => {
    if (!stageTool) return null;
    const p = doc.placements.find((x) => x.id === stageTool.stageId);
    return p?.stage ? (p as StagePlacement) : null;
  }, [stageTool, doc.placements]);
  /** …and a level is drawn in lengths its own stage's decks build. */
  const levelDecks = toolStage?.stage.decks;
  const levelLengthSnap = useMemo(() => (levelDecks ? lengthSnapper(deckTypes.filter((t) => levelDecks.includes(t.id))) : undefined), [levelDecks, deckTypes]);

  const patchStage = useCallback(
    (id: string, patch: (stage: StageBuild) => StageBuild) => {
      const p = doc.placements.find((x) => x.id === id);
      if (p?.stage) act({ type: "setPlacementStage", id, stage: patch(p.stage) });
    },
    [doc.placements, act],
  );

  const setStageHeightMm = useCallback(
    (heightMm: number) => soleStage && patchStage(soleStage.id, (s) => ({ ...s, heightMm: Math.round(heightMm) })),
    [soleStage, patchStage],
  );
  /** The step this stage's flights are built in (StageBuild.riserMm / treadMm); null = the default.
   *  Every flight without a typed count re-derives its steps and run from it at once. */
  const setStairStep = useCallback(
    (step: { riserMm?: number | null; treadMm?: number | null }) =>
      soleStage &&
      patchStage(soleStage.id, (s) => {
        const next = { ...s };
        if (step.riserMm !== undefined) {
          if (step.riserMm === null) delete next.riserMm;
          else next.riserMm = Math.round(step.riserMm);
        }
        if (step.treadMm !== undefined) {
          if (step.treadMm === null) delete next.treadMm;
          else next.treadMm = Math.round(step.treadMm);
        }
        return next;
      }),
    [soleStage, patchStage],
  );
  const setLevelHeight = useCallback(
    (levelId: string, heightMm: number) =>
      soleStage &&
      patchStage(soleStage.id, (s) => ({ ...s, levels: (s.levels ?? []).map((l) => (l.id === levelId ? { ...l, heightMm: Math.round(heightMm) } : l)) })),
    [soleStage, patchStage],
  );
  const removeLevel = useCallback(
    (levelId: string) =>
      soleStage &&
      patchStage(soleStage.id, (s) => ({
        ...s,
        levels: (s.levels ?? []).filter((l) => l.id !== levelId),
        stairs: (s.stairs ?? []).filter((st) => st.level !== levelId),
      })),
    [soleStage, patchStage],
  );
  const removeStair = useCallback(
    (stairId: string) => {
      if (!soleStage) return;
      // ONE undo entry: the item and what was perched on it go together, and Ctrl+Z brings both back
      // (QA EI-12 — it took two, the first restoring the banquette bare).
      const carried = doc.placements.filter((x) => x.perch?.stageId === soleStage.id && x.perch.itemId === stairId);
      batch([
        ...carried.map((x) => ({ type: "removePlacement" as const, id: x.id })),
        { type: "setPlacementStage", id: soleStage.id, stage: { ...soleStage.stage, stairs: (soleStage.stage.stairs ?? []).filter((st) => st.id !== stairId) } },
      ]);
    },
    [soleStage, doc.placements, batch],
  );
  const changeStair = useCallback(
    (
      stairId: string,
      patch: {
        kind?: EdgeKindId;
        widthMm?: number;
        risers?: number | null;
        full?: boolean;
        depthMm?: number;
        heightMm?: number;
        sofaHeightMm?: number;
        back?: BenchSidePatch;
        front?: BenchSidePatch;
        inner?: boolean;
        bare?: boolean;
      },
    ) => {
      if (!soleStage) return;
      // Outside or set into the stage: only where it stands (a side too close to a wall has no floor
      // for a flight's run outside; a solid round piece has nothing to sink a flight into).
      if (patch.inner !== undefined) {
        const st = soleStage.stage.stairs?.find((x) => x.id === stairId);
        if (!st) return;
        const next: StageStair = { ...st, inner: patch.inner || undefined };
        const fits = stairFits(soleStage, next, deckOf, wallDistanceFor(soleStage.id));
        if (!fits.ok) {
          showHint(
            fits.reason === "solid"
              ? "הבמה היא חלק עגול אחד - אי אפשר לשקוע בה מדרגות"
              : patch.inner
                ? "הצד הזה צמוד לקיר - אין מאיפה לעלות"
                : "אין מספיק מקום מחוץ לבמה בצד הזה - רק פנימי",
          );
          return;
        }
      }
      // A banquette turned into stairs or a barrier puts down what stood on it — in the SAME undo
      // entry as the change (QA EI-12).
      const carried =
        patch.kind && patch.kind !== "bench" ? doc.placements.filter((x) => x.perch?.stageId === soleStage.id && x.perch.itemId === stairId) : [];
      const nextStage = ((s: StageBuild): StageBuild => {
        const stage = {
        ...s,
        stairs: (s.stairs ?? []).map((st) => {
          if (st.id !== stairId) return st;
          // A banquette's own facts are written in the NEW form (StageStair.bench), read with the
          // legacy fields underneath (benchSpecOf): what was typed before sides existed is its back
          // side's, and a legacy count is carried in before a side is patched so it is not lost.
          const benchOld = st.bench ?? {};
          const legacyBack = benchOld.back ?? (st.seats !== undefined ? { kind: "chairs" as const, seats: st.seats } : undefined);
          let bench: BenchSpec | undefined = st.bench;
          // …a sofa's run and seat written as they will be drawn, against the banquette as laid.
          const laid = patch.back || patch.front ? edgeItemShape(s, st, deckOf)?.bench : undefined;
          // …and a side that becomes a sofa, or is put "מול השולחן", in front of the table (§2.1).
          const frame = patch.back || patch.front ? stageBenchFrame({ ...soleStage, stage: s } as StagePlacement, st) : null;
          const spec0 = benchSpecOf(st);
          const backPatch = sofaSidePatch(doc, "back", patch.back, spec0.back?.kind ?? "chairs", frame);
          const frontPatch = sofaSidePatch(doc, "front", patch.front, spec0.front?.kind ?? "none", frame);
          if (backPatch) bench = patchBenchSide({ ...benchOld, ...(legacyBack ? { back: legacyBack } : {}) }, "back", backPatch, laid);
          if (frontPatch) bench = patchBenchSide({ ...benchOld, ...bench, ...(legacyBack && !bench?.back ? { back: legacyBack } : {}) }, "front", frontPatch, laid);
          if (patch.sofaHeightMm !== undefined) bench = { ...benchOld, ...bench, sofaHeightMm: Math.round(patch.sofaHeightMm) };
          if (patch.heightMm !== undefined) bench = { ...benchOld, ...bench, heightMm: Math.round(patch.heightMm) };
          if (patch.depthMm !== undefined) bench = { ...benchOld, ...bench, depthMm: Math.round(patch.depthMm) };
          const next = {
            ...st,
            ...(patch.kind !== undefined ? { kind: patch.kind } : {}),
            ...(patch.widthMm !== undefined ? { widthMm: Math.max(MIN_EDGE_ITEM_MM, Math.round(patch.widthMm)) } : {}),
            ...(patch.full !== undefined ? { full: patch.full } : {}),
            ...(patch.inner !== undefined ? { inner: patch.inner || undefined } : {}),
            ...(patch.bare !== undefined ? { bare: patch.bare ? (true as const) : undefined } : {}),
            ...(bench ? { bench } : {}),
          };
          if (patch.risers === null) {
            const { risers: _auto, ...rest } = next;
            return rest;
          }
          return patch.risers !== undefined ? { ...next, risers: Math.max(1, Math.round(patch.risers)) } : next;
        }),
        };
        // A width typed, or "the whole side": the item takes that stretch and its neighbours on the
        // side give way (shareSide) — two items never stand through each other.
        // A TYPED width holds the end in a corner, else the end against a neighbour, else its middle
        // (QA EI-13); what it now overlaps is cut and a flush neighbour closes up to it (§2.3).
        if (patch.widthMm !== undefined && !patch.full) {
          const typed = typedWidth(stage, stairId, patch.widthMm);
          const sized = typed
            ? {
                ...stage,
                stairs: stage.stairs.map((x) => {
                  if (x.id !== stairId) return x;
                  const { full: _f, ...rest } = x;
                  return { ...rest, t: typed.t, widthMm: typed.widthMm, ...(typed.full ? { full: true } : {}) };
                }),
              }
            : stage;
          const cut = { ...sized, stairs: shareSide(sized, stairId) };
          return { ...cut, stairs: keepTouching(cut, stairId, s.stairs ?? []) };
        }
        return patch.full ? { ...stage, stairs: shareSide(stage, stairId) } : stage;
      })(soleStage.stage);
      batch([...carried.map((x) => ({ type: "removePlacement" as const, id: x.id })), { type: "setPlacementStage", id: soleStage.id, stage: nextStage }]);
      if (patch.kind) ensureStageParts();
    },
    [soleStage, doc.placements, batch, ensureStageParts, wallDistanceFor],
  );

  const setSurface = useCallback(
    (variantId: string | null) =>
      soleStage &&
      patchStage(soleStage.id, (s) => {
        const { surfaceVariant: _was, ...rest } = s;
        return variantId ? { ...rest, surfaceVariant: variantId } : rest;
      }),
    [soleStage, patchStage],
  );
  const setCorners = useCallback(
    (on: boolean) =>
      soleStage &&
      patchStage(soleStage.id, (s) => {
        const { corners: _was, ...rest } = s;
        return on ? rest : { ...rest, corners: false };
      }),
    [soleStage, patchStage],
  );
  /** Whether this stage's decks may reach past its outline (StageBuild.exceed) — the build follows. */
  const setExceed = useCallback(
    (on: boolean) =>
      soleStage &&
      patchStage(soleStage.id, (s) => {
        const { exceed: _was, ...rest } = s;
        return on ? { ...rest, exceed: true } : rest;
      }),
    [soleStage, patchStage],
  );

  // ── Templates ─────────────────────────────────────────────────────────────────────────────────
  // A template is the studio's settings: crew places them, never saves or deletes one (the actions
  // refuse, EVE-172), so for crew the save groups and the draw bar's bins are not offered.
  const studioWide = useRoleCan("studioSettings");
  const [templates, setTemplates] = useState<StageTemplate[]>([]);
  useEffect(() => {
    let live = true;
    fetchStageTemplates()
      .then((t) => live && setTemplates(t))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  /** A saved stage being placed: it follows the pointer until a click puts it down. */
  const [placing, setPlacing] = useState<StageTemplate | null>(null);

  const saveTemplate = useCallback(
    async (name: string) => {
      if (!soleStage) return;
      const dressing = doc.placements
        .filter((x) => x.perch?.stageId === soleStage.id)
        .map((x) => ({ itemId: x.perch!.itemId, variantId: x.variantId, quantity: x.quantity }));
      const res = await saveStageTemplate({ id: uid(), name, stage: soleStage.stage, ...(dressing.length ? { dressing } : {}) });
      if ("error" in res) {
        showHint(res.error);
        return;
      }
      setTemplates(res);
      showHint(`התבנית ״${name}״ נשמרה - היא מופיעה בכלי ״מילוי במות״`);
    },
    [soleStage, doc.placements],
  );
  const removeTemplate = useCallback(async (id: string) => {
    setTemplates(await deleteStageTemplate(id));
  }, []);

  /** Put a saved stage down at `at`: the stage, facing the page's top, with its own banquette
   *  dressing back on it. Its variant is the deck it is mostly built from, as a drawn stage's is. */
  const placeTemplate = useCallback(
    (at: Point) => {
      const t = placing;
      setPlacing(null);
      if (!t) return;
      const id = uid();
      const tally = new Map<string, number>();
      for (const d of layStage(t.stage, deckOf).decks) tally.set(d.typeId, (tally.get(d.typeId) ?? 0) + 1);
      const variantId = [...tally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? t.stage.decks[0];
      if (!variantId) {
        showHint("הפלטות של התבנית כבר לא בקטלוג");
        return;
      }
      const dressing: Placement[] = (t.dressing ?? []).flatMap((d) => {
        const r = resolve(d.variantId);
        return r
          ? [{ id: uid(), variantId: d.variantId, layer: r.product.layer, quantity: d.quantity, position: at, rotation: 0, scale: 1, perch: { stageId: id, itemId: d.itemId } }]
          : [];
      });
      batch([
        { type: "addPlacement", placement: { id, variantId, layer: "floor", quantity: 1, position: at, rotation: 0, scale: 1, stage: { ...t.stage, ...stageParts, ...templateFinishes(t.stage) } } },
        ...dressing.map((placement) => ({ type: "addPlacement" as const, placement })),
      ]);
      landNew([{ kind: "placement", id }]);
      setSelected([{ kind: "placement", id }]);
      ensureStageParts();
      showHint(`הוצבה במה מתבנית ״${t.name}״`);
    },
    [placing, batch, stageParts, ensureStageParts, landNew],
  );
  // Escape lets go of a template being placed.
  useEffect(() => {
    if (!placing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (escapeLeavesField(e)) return;
      e.preventDefault();
      e.stopPropagation();
      setPlacing(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [placing]);

  // ── Saved sketches ───────────────────────────────────────────────────────────────────────────
  // A whole drawing kept under a name (lib/studio/sketch-actions.ts): saved from here, loaded here —
  // in place of what is drawn, or on top of it — and offered when a new event is opened.
  const [sketches, setSketches] = useState<SketchTemplateSummary[]>([]);
  useEffect(() => {
    let live = true;
    fetchSketchTemplates()
      .then((t) => live && setSketches(t))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const eventVenueId = workspace?.event?.venueId ?? null;
  const saveSketch = useCallback(
    async (name: string) => {
      const res = await saveSketchTemplate({ name, venueId: eventVenueId, content: doc });
      if ("error" in res) {
        showHint(res.error);
        return;
      }
      setSketches(res);
      showHint(`הסקיצה ״${name}״ נשמרה - אפשר לפתוח ממנה אירוע חדש, או לטעון אותה לכל סקיצה`);
    },
    [doc, eventVenueId],
  );
  /** Replace the drawing with a saved sketch (one undo), or add the sketch's things to it — re-id'd
   *  and renumbered on from the room's last table, the way a paste is. What hung on another venue's
   *  walls is already gone (adoptSketch, server side). */
  const loadSketch = useCallback(
    async (id: string, mode: "replace" | "add") => {
      const content = await fetchSketchTemplateContent(id, eventVenueId);
      if (!content) {
        showHint("הסקיצה לא נמצאה - אולי נמחקה");
        setSketches(await fetchSketchTemplates());
        return;
      }
      if (mode === "replace") {
        const stays = new Set([...content.tables, ...content.placements].map((x) => x.id));
        askSeated(
          [...doc.tables, ...doc.placements].map((x) => x.id).filter((x) => !stays.has(x)),
          () => {
            setSelected([]);
            act({ type: "loadDocument", content });
            showHint("הסקיצה נטענה במקום הקיימת - Ctrl+Z מחזיר את הקודמת");
          },
          { title: "לטעון את הסקיצה במקום הקיימת?", confirm: "טעינה" },
        );
        return;
      }
      const fresh = pasteInto(
        // …its placed composites too (EVE-125): added, each is another one of its own.
        { tables: content.tables, placements: content.placements, groups: content.groups ?? [], composites: content.composites ?? [] },
        { dx: 0, dy: 0, firstNumber: nextNumber(), newId: uid },
      );
      addClip(fresh);
      showHint(`נוספו ${clipCount(fresh)} פריטים מהסקיצה - הם נבחרים, ואפשר לגרור אותם למקומם`);
    },
    [eventVenueId, act, addClip, nextNumber, askSeated, doc],
  );
  const deleteSketch = useCallback(async (id: string) => {
    setSketches(await deleteSketchTemplate(id));
    showHint("הסקיצה נמחקה");
  }, []);
  /** The photo a saved sketch wears as its card in the meeting's סקיצת פתיחה (null takes it off). */
  const sketchPhoto = useCallback(async (id: string, file: File | null) => {
    try {
      const url = file ? (await uploadFile(file, "sketch")).url : null;
      setSketches(await setSketchPhoto(id, url));
      showHint(file ? "התמונה נשמרה - היא תוצג בכרטיס הסקיצה בפגישה" : "התמונה הוסרה");
    } catch (err) {
      showHint(err instanceof Error ? err.message : "לא ניתן להעלות את התמונה");
    }
  }, []);

  // ── Click-to-place ───────────────────────────────────────────────────────────────────────────
  // A click on a rail row ARMS that item; every click on the plan then puts one down, until Escape,
  // a right-click, a second click on the row, or the banner's ✕. Forty tables are forty clicks
  // rather than forty drags across the screen. Each one goes through dropProduct — the drop's own
  // path, so a clicked cloth and a dragged one cannot land differently — and is its own undo step.
  // Things an event has one of let go after one (placesOnce); Shift keeps them.
  const [armedId, setArmedId] = useState<string | null>(null);
  const [armedCount, setArmedCount] = useState(0);
  // Read from the live catalog: an item archived while armed simply stops being armed. The rail's
  // "שורות כיסאות" card arms its chair as a BLOCK (rowsTool) — the same chair, placed in rows.
  const armedTool = armedId ? rowsTool(armedId) : null;
  const armed = armedTool ? (catalog.find((p) => p.id === armedTool.productId && !p.archived) ?? null) : null;
  const armedRows = !!armedTool?.rows && armed?.category === "chairs";
  const armedBlock = useMemo(() => (armedRows && armed ? carriedRowsOf(armed, NEW_BLOCK) : null), [armedRows, armed]);
  const arm = (productId: string | null) => {
    // A CEILING DRAPE is not put down, it is DRAGGED from point to point: arming its row takes up the
    // swag tool (a second click on the row, or arming anything else, puts it down).
    const draped = productId ? catalog.find((p) => p.id === productId && !p.archived && p.category === "ceiling-drapes") : undefined;
    if (draped) {
      setPlacing(null);
      setArmedCount(0);
      startClothDraw({ kind: "run", productId: draped.id, tool: true });
      return;
    }
    if (clothDraw?.tool) setClothDraw(null);
    // …and an AREA MIX is drawn: arming its row takes up the area tool with it.
    if (productId && isAreaMix(catalog.find((p) => p.id === productId && !p.archived))) {
      startAreaTool(productId);
      return;
    }
    setAreaTool(null);
    const rodRow = productId ? catalog.find((p) => p.id === productId && !p.archived && isRodRow(p)) : undefined;
    if (rodRow) {
      setPlacing(null);
      setArmedCount(0);
      setArmedId(null);
      // eslint-disable-next-line react-hooks/purity -- runs in a handler, never during render
      setRodTool({ id: Date.now(), productId: rodRow.id });
      return;
    }
    setRodTool(null);
    setArmedId(productId);
    setArmedCount(0);
    // One armed thing at a time: a template half-placed and a catalog item armed would both claim
    // the next click.
    if (productId) setPlacing(null);
  };
  // Any other tool taken up ends the area tool, and lets go of a shape still waiting for its mix.
  if ((areaTool || areaDraft) && (stageFill || stageTool || rugDraw || rodDraw || rodTool || clothDraw || armedId || placing)) {
    setAreaTool(null);
    setAreaDraft(null);
  }
  if (clearTool && (areaTool || areaDraft || stageFill || stageTool || rugDraw || rodDraw || rodTool || clothDraw || armedId || placing)) setClearTool(null);
  const areaMix = areaTool ? mixForNewArea(catalog, doc.placements, areaTool.productId) : null;
  const areaGhost = useMemo(() => (areaDraft ? shapeRing(areaDraft.shape) : null), [areaDraft]);
  // A drawn shape that waits for its mix is not in the drawing yet, so no save keeps it: the first way out
  // says so and stops, the next one leaves (lib/ui/leave-guard.ts).
  useEffect(() => {
    if (!areaDraft) return;
    return holdLeaving(() => {
      setHint("האזור שציירתם עוד לא מולא במיקס, ויימחק אם תמשיכו. לחיצה נוספת ממשיכה בלעדיו");
      clearTimeout(hintTimer.current);
      // Longer than a hint's own time: it is read before the second click.
      hintTimer.current = setTimeout(() => setHint(null), 6000);
    });
  }, [areaDraft]);
  // Escape lets go of a drawn shape that has no mix (the pen's own Escape is the canvas').
  useEffect(() => {
    if (!areaDraft) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || keyIsDialogs(e) || escapeLeavesField(e)) return;
      e.preventDefault();
      e.stopPropagation();
      setAreaDraft(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [areaDraft]);
  const placeArmed = (at: Point, keep: boolean) => {
    if (!armed || !dropProduct(armedRows ? rowsToolId(armed.id) : armed.id, at.x, at.y)) return;
    if (placesOnce(CATEGORY_BY_ID[armed.category]) && !keep) {
      arm(null);
      return;
    }
    setArmedCount((n) => n + 1);
  };
  useEffect(() => {
    if (!armedId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // A dialog over the plan (the add-product form) owns its own Escape (lib/keyboard.ts keyIsDialogs).
      if (keyIsDialogs(e)) return;
      // A field in the end panel has the focus: this Escape leaves the field, the arm stays.
      if (escapeLeavesField(e)) return;
      e.preventDefault();
      e.stopPropagation();
      setArmedId(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [armedId]);

  /** Everyone the plan seats — at its tables, on its banquettes, on its sofas — as every sheet and the
   *  quote count them (lib/design-document/seat-count.ts). */
  const seating = useMemo(() => seatCount(doc, seatLookups, people?.byUnit), [doc, people]);
  /** A reserve table's name ("R", "R1"…) by table id (EVE-175) — for the surfaces that draw tables
   *  outside the canvas (the דפוס dialog's map). */
  const reserveOf = useMemo(() => reserveLabels({ tables: doc.tables, groups: doc.groups }), [doc.tables, doc.groups]);

  /** Every bare stretch of open edge covered with `kind` — a flight or a banquette where there is
   *  floor in front of it, else a barrier. */
  const fillEdges = useCallback(
    (kind: EdgeKindId) => {
      if (!soleStage) return;
      const wd = wallDistanceFor(soleStage.id);
      // Asked for stairs or a banquette: outside where there is floor, set into the stage where a
      // wall leaves none, a barrier only where neither stands. A round stage's open rim too — asked
      // for outright, where the default left it to the skirt.
      const add = settleEdgeItems(soleStage, fillGaps(soleStage, deckOf, kind, uid, wd, { rims: true }), deckOf, uid, wd, { inner: true, otherwise: "barrier", doors });
      if (!add.length) return;
      patchStage(soleStage.id, (s) => ({ ...s, stairs: [...(s.stairs ?? []), ...add] }));
      ensureStageParts();
    },
    [soleStage, wallDistanceFor, doors, patchStage, ensureStageParts],
  );
  /** A stage PIECE standing on its own — a "במה 400×300" dropped from the rail — as a stage: its box
   *  as the outline, every piece the studio has as what it may be built from (so it comes out as
   *  itself, and grows in its own steps), its own height, the studio's stairs and skirt, and no
   *  edge items (2026-10-30). A piece of any other shape — a disc, a half-round, a triangle —
   *  is a stage of its own outline, its curves one side each (so stairs follow them), standing on
   *  the piece itself whole while it is the catalog's size. Null for anything that is not a stage
   *  piece. */
  const asStage = useCallback(
    (p: Placement): StagePlacement | null => {
      if (p.stage) return p as StagePlacement;
      if (!isStagePiece(p)) return null;
      const product = resolve(p.variantId)?.product;
      if (!product) return null;
      const round = isRoundPiece(product);
      const shaped = !round && isShapedPiece(product);
      const box = catalogBox(product);
      const whole = (p.scale || 1) === 1 && (!p.sizeMm || (Math.abs(p.sizeMm.widthMm - box.widthMm) < 2 && Math.abs(p.sizeMm.depthMm - box.depthMm) < 2));
      return stageFromPiece(p, p.sizeMm ?? box, {
        round,
        ...(shaped ? { shape: pieceOutline(product, p.sizeMm) } : {}),
        whole: (round || shaped) && whole,
        decks: deckTypes.map((t) => t.id),
        heightMm: product.dimensions.heightMm,
        parts: stageParts,
        deckOf,
        newId: uid,
        withEdges: false,
        wallDistance: wallDistanceFor(p.id),
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deckTypes, stageParts, wallDistance, doc.placements],
  );
  /** The one selected thing, when it is a stage piece that is not yet a stage. */
  const makeStage = useMemo(() => {
    if (sole?.kind !== "placement") return undefined;
    const p = doc.placements.find((x) => x.id === sole.id);
    if (!p || p.stage || !isStagePiece(p)) return undefined;
    return () => {
      const sp = asStage(p);
      if (!sp) return;
      // Replaced rather than patched: its scale and stretched size become the outline itself.
      batch([
        { type: "removePlacement", id: p.id },
        { type: "addPlacement", placement: sp },
      ]);
      setSelected([{ kind: "placement", id: p.id }]);
      ensureStageParts();
      showHint("הפריט הוא במה עכשיו - מדרגות, גובה ומפלסים בסרגל שלה");
    };
  }, [sole, doc.placements, asStage, batch, ensureStageParts]);

  /** The selected things that are stages, or stage pieces that can become one. */
  const selectedStages = useMemo(
    () =>
      selected
        .filter((r) => r.kind === "placement")
        .map((r) => doc.placements.find((p) => p.id === r.id))
        .filter(isStagePiece),
    [selected, doc.placements],
  );

  /** Several stages selected (or a group of them): the bar speaks of stages, not "items" — and sets
   *  what a stage's bar sets, on all of them. */
  const stageGroup = useMemo<StageGroupPanel | null>(() => {
    if (selected.length < 2 || selected.some((r) => r.kind !== "placement")) return null;
    if (selectedStages.length !== selected.length) return null;
    const groups = new Set(selectedStages.map((p) => p.groupId));
    const real = selectedStages.filter((p): p is StagePlacement => !!p.stage);
    const heights = new Set(real.map((p) => stageHeight(p.stage, deckOf)));
    const surfaces = new Set(real.map((p) => p.stage.surfaceVariant ?? null));
    const sum = (f: (p: StagePlacement) => number) => real.reduce((t, p) => t + f(p), 0);
    const grouped = groups.size === 1 && !groups.has(undefined);
    /** A GROUP of stages: the rest of a stage's bar, counted over every member (StageGroupPanel.whole). */
    const whole = (() => {
      if (!grouped || real.length === 0) return undefined;
      const frame = real[0];
      const pts = real.flatMap((p) => stageOutlineInRoom(p).map((q) => toStageFrame(frame, q)));
      const xs = pts.map((q) => q.x);
      const ys = pts.map((q) => q.y);
      const laid = real.map((p) => ({ p, laid: layStage(p.stage, deckOf) }));
      const counts = new Map<string, number>();
      for (const { laid: l } of laid) for (const d of l.decks) counts.set(d.typeId, (counts.get(d.typeId) ?? 0) + 1);
      const floor = sum((p) => stageAreaMm2(p.stage));
      const shapes = real.flatMap((p) => (p.stage.stairs ?? []).flatMap((st) => { const s = edgeItemShape(p.stage, st, deckOf); return s ? [s] : []; }));
      const run = (k: StageEdgeKind) => shapes.filter((s) => s.kind === k).reduce((t, s) => t + s.widthMm, 0);
      const tri = (f: (s: StageBuild) => boolean) => (real.every((p) => f(p.stage)) ? true : real.every((p) => !f(p.stage)) ? false : undefined);
      const stageSize = (p: StagePlacement) => {
        const r = stageRect(p.stage) ?? (stageShapeOf(p.stage) ? stageBox(p.stage) : null);
        return r ? `${Math.round(r.widthMm / 10) / 100}×${Math.round(r.depthMm / 10) / 100} מ׳` : null;
      };
      return {
        size: { widthMm: Math.round(Math.max(...xs) - Math.min(...xs)), depthMm: Math.round(Math.max(...ys) - Math.min(...ys)) },
        deckCount: laid.reduce((t, { laid: l }) => t + l.decks.length, 0),
        coverage: floor > 0 ? laid.reduce((t, { p, laid: l }) => t + l.coverage * stageAreaMm2(p.stage), 0) / floor : 1,
        decks: [...counts.entries()].map(([id, count]) => ({ name: resolve(id)?.product.name ?? "פלטה", count })),
        stairsMm: run("stairs"),
        flights: shapes.filter((s) => s.kind === "stairs").length,
        benchMm: run("bench"),
        benchSeats: shapes.filter((s) => s.kind === "bench").reduce((t, s) => t + s.seats, 0),
        barrierMm: run("barrier"),
        backdropMm: run("backdrop"),
        ramps: shapes.filter((s) => s.kind === "ramp").length,
        corners: tri((s) => s.corners !== false),
        cornerCount: sum((p) => stageCorners(p.stage, deckOf).length),
        exceed: tri((s) => s.exceed === true),
        railingMm: railingAboveMm ? sum((p) => (stageRailings?.[p.id] ?? []).reduce((t, r) => t + r.lengthMm, 0)) : null,
        railingAboveMm,
        stairsCounted: real.every((p) => !!(p.stage.stairsVariant ?? stageParts.stairsVariant)),
        skirtCounted: real.every((p) => !!(p.stage.skirtVariant ?? stageParts.skirtVariant)),
        benchCounted: real.every((p) => !!(p.stage.benchVariant ?? stageParts.benchVariant)),
        barrierCounted: real.every((p) => !!(p.stage.barrierVariant ?? stageParts.barrierVariant)),
        members: real.map((p, i) => ({ id: p.id, label: `במה ${i + 1}`, size: stageSize(p) })),
      };
    })();
    return {
      count: selectedStages.length,
      grouped,
      stages: real.length,
      pieces: selectedStages.length - real.length,
      heightMm: heights.size === 1 ? [...heights][0] : null,
      gapsMm: sum((p) => edgeGaps(p, deckOf, wallDistanceFor(p.id)).reduce((t, g) => t + g.lengthMm, 0)),
      skirtMm: sum((p) => skirtMm(p, deckOf, wallDistanceFor(p.id))),
      surface: surfaces.size === 1 ? [...surfaces][0] : real.length ? undefined : null,
      surfaceOptions: catalog
        .filter((x) => x.category === "stage-surfaces" && !x.archived)
        .map((x) => ({ value: firstVariantId(x), label: x.name })),
      areaMm2: sum((p) => stageAreaMm2(p.stage, deckOf)),
      whole,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, selectedStages, doc.placements, wallDistance, catalog, railingAboveMm, stageRailings, stageParts]);

  /** The stage tools over a stage group: each sets every stage in it, in one history entry. */
  const groupStagesOf = () => selectedStages.filter((p): p is StagePlacement => !!p.stage);
  const setGroupStageHeight = (heightMm: number) => {
    const list = groupStagesOf();
    if (!list.length) return;
    batch(list.map((p) => ({ type: "setPlacementStage" as const, id: p.id, stage: { ...p.stage, heightMm: Math.round(heightMm) } })));
    showHint(`${list.length} במות - ${Math.round(heightMm / 10)} ס״מ`);
  };
  const fillGroupEdges = (kind: EdgeKindId) => {
    const acts = groupStagesOf().flatMap((p) => {
      const wd = wallDistanceFor(p.id);
      const add = settleEdgeItems(p, fillGaps(p, deckOf, kind, uid, wd, { rims: true }), deckOf, uid, wd, { inner: true, otherwise: "barrier", doors });
      return add.length ? [{ type: "setPlacementStage" as const, id: p.id, stage: { ...p.stage, stairs: [...(p.stage.stairs ?? []), ...add] } }] : [];
    });
    if (!acts.length) return;
    batch(acts);
    ensureStageParts();
  };
  const setGroupSurface = (variantId: string | null) => {
    const list = groupStagesOf();
    if (!list.length) return;
    batch(
      list.map((p) => {
        const { surfaceVariant: _was, ...rest } = p.stage;
        return { type: "setPlacementStage" as const, id: p.id, stage: variantId ? { ...rest, surfaceVariant: variantId } : rest };
      }),
    );
  };
  /** …and the two switches a stage's bar has, on every stage of the group (StageBuild.corners / exceed). */
  const setGroupCorners = (on: boolean) => {
    const list = groupStagesOf();
    if (!list.length) return;
    batch(
      list.map((p) => {
        const { corners: _was, ...rest } = p.stage;
        return { type: "setPlacementStage" as const, id: p.id, stage: on ? rest : { ...rest, corners: false } };
      }),
    );
  };
  const setGroupExceed = (on: boolean) => {
    const list = groupStagesOf();
    if (!list.length) return;
    batch(
      list.map((p) => {
        const { exceed: _was, ...rest } = p.stage;
        return { type: "setPlacementStage" as const, id: p.id, stage: on ? { ...rest, exceed: true } : rest };
      }),
    );
  };
  /** Every stage of the group saved as its own template. A template is ONE outline
   *  (StageTemplate.stage), and a group is stages that did NOT merge — they stand apart — so there is
   *  no one outline to save: each goes under the name given, numbered, with its own banquette dressing. */
  const saveGroupTemplates = async (name: string) => {
    const list = groupStagesOf();
    if (!list.length) return;
    let latestList: StageTemplate[] | null = null;
    for (const [i, p] of list.entries()) {
      const dressing = doc.placements
        .filter((x) => x.perch?.stageId === p.id)
        .map((x) => ({ itemId: x.perch!.itemId, variantId: x.variantId, quantity: x.quantity }));
      const res = await saveStageTemplate({ id: uid(), name: list.length > 1 ? `${name} ${i + 1}` : name, stage: p.stage, ...(dressing.length ? { dressing } : {}) });
      if ("error" in res) {
        showHint(res.error);
        return;
      }
      latestList = res;
    }
    if (latestList) setTemplates(latestList);
    showHint(list.length > 1 ? `נשמרו ${list.length} תבניות - ״${name} 1״ עד ״${name} ${list.length}״, במה לכל תבנית` : `התבנית ״${name}״ נשמרה`);
  };
  /** Every stage of the group taken apart at once (explodeOne) — one entry; each stage's decks grouped
   *  as its own, as a single stage's are. */
  const explodeGroup = () => {
    const parts = groupStagesOf()
      .map(explodeOne)
      .filter((x): x is NonNullable<typeof x> => !!x);
    if (!parts.length) return;
    batch(parts.flatMap((x) => x.actions));
    setSelected(parts.flatMap((x) => x.added.map((p) => ({ kind: "placement" as const, id: p.id }))));
    showHint(`${parts.length} במות פורקו ל־${parts.reduce((t, x) => t + x.decks, 0)} פלטות`);
  };

  /** הצמדה: every gap between the selected stages closed on their real outlines — by angle, then
   *  within a metre of each other (lib/design-document/stage.ts stickTogether); a loose piece as the
   *  stage it would become, moved by as much. What was left where it stood is said, and why. */
  const stickStages = useCallback(() => {
    const before = selectedStages.map((p) => asStage(p)).filter((p): p is StagePlacement => !!p);
    const { parts: after, angled, far } = stickTogether(before);
    const moves = after.flatMap((q, i) => {
      const was = q === before[i] ? undefined : doc.placements.find((x) => x.id === q.id);
      if (!was) return [];
      const position = { x: was.position.x + q.position.x - before[i].position.x, y: was.position.y + q.position.y - before[i].position.y };
      return [{ kind: "placement" as const, id: q.id, position }];
    });
    const left = [
      angled.length ? (angled.length === 1 ? "במה אחת בזווית שונה מהשאר - לא הוזזה" : `${angled.length} במות בזווית שונה מהשאר - לא הוזזו`) : null,
      far.length ? (far.length === 1 ? "במה אחת רחוקה יותר ממטר מכל במה אחרת - לא הוזזה" : `${far.length} במות רחוקות יותר ממטר מכל במה אחרת - לא הוזזו`) : null,
    ].filter(Boolean);
    if (moves.length === 0) {
      showHint(left.length ? left.join(" · ") : "הבמות כבר צמודות");
      return;
    }
    const trimmed = trimSeams(after, deckOf);
    batch([
      { type: "moveMany", moves },
      ...[...trimmed]
        .filter(([id]) => doc.placements.some((x) => x.id === id && x.stage))
        .map(([id, stairs]) => {
          const was = after.find((p) => p.id === id)!;
          return { type: "setPlacementStage" as const, id, stage: { ...was.stage, stairs } };
        }),
    ]);
    showHint([`הבמות הוצמדו - ${moves.length} הוזזו`, ...left, "״איחוד לבמה אחת״ יהפוך אותן לבמה אחת עם קצוות משותפים"].join(" · "));
  }, [selectedStages, asStage, doc.placements, batch]);

  /** Several stages as ONE: pushed together first (so "איחוד" works on stages that merely stand
   *  close), then one outline, one build, one skirt round the outside. The largest keeps its place,
   *  its front and its id. */
  const mergeSelectedStages = useCallback(() => {
    // Pieces become stages WITHOUT a flight each — the merged stage gets its stairs below. Then
    // pushed together (lib/design-document/stage.ts pushTogether): square ones by their boxes, any
    // other shape — a half-round, a disc — by the shortest move that puts it against the rest.
    const parts = pushTogether(selectedStages.map((p) => asStage(p)).filter((p): p is StagePlacement => !!p)).sort((a, b) => {
      const area = (x: StagePlacement) => Math.abs(signedArea(x.stage.outline));
      return area(b) - area(a);
    });
    // Each keeps its height: a higher part becomes a raised level of the one stage (mergeStages).
    const merged = parts.length >= 2 ? mergeStages(parts, deckOf) : null;
    if (!merged) {
      showHint("אי אפשר לאחד - הבמות צריכות לגעת זו בזו לאורך צד, בלי חור באמצע");
      return;
    }
    batch(mergeActions(parts, merged));
    setSelected([{ kind: "placement", id: parts[0].id }]);
    ensureStageParts();
    showHint(`${parts.length} במות אוחדו לבמה אחת${raisedBy(parts, merged.stage) ? " - כל חלק שומר על הגובה שלו, והמדרגות ממשיכות זו לזו" : ""}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStages, asStage, batch, wallDistance, doc.placements, ensureStageParts]);

  /** How many levels a merge raised for parts standing higher than the rest (mergeStages). */
  const raisedBy = (parts: readonly StagePlacement[], stage: StageBuild) => (stage.levels?.length ?? 0) - parts.reduce((n, p) => n + (p.stage.levels?.length ?? 0), 0);

  /** The actions that make `parts` ONE stage, `merged` being what mergeStages made of them (the
   *  first part the anchor): what stood on the others' banquettes moved to the anchor, the others
   *  removed, the anchor given the merged build — its new edges left bare, as a new stage's are
   *  (2026-10-30) — and its catalog stretch dropped.
   *  Shared by "איחוד לבמה אחת" and by Ctrl+G over touching stages (groupStages). */
  const mergeActions = (parts: readonly StagePlacement[], merged: { stage: StageBuild; position: DocPoint; rotation: number }): Action[] => {
    const anchor = parts[0];
    const others = new Set(parts.slice(1).map((p) => p.id));
    const stage: StageBuild = merged.stage;
    return [
      // What stood on the others' banquettes moves to the merged stage — their items kept their ids.
      ...doc.placements
        .filter((x) => x.perch && others.has(x.perch.stageId))
        .map((x) => ({ type: "setPlacementPerch" as const, id: x.id, perch: { stageId: anchor.id, itemId: x.perch!.itemId } })),
      ...[...others].map((id) => ({ type: "removePlacement" as const, id })),
      { type: "setPlacementStage", id: anchor.id, stage, position: merged.position, rotation: merged.rotation, mirrored: false, scale: 1 },
      // A piece that was never a stage leaves its catalog stretch behind — the outline is the size now.
      ...(doc.placements.find((x) => x.id === anchor.id)?.sizeMm ? [{ type: "resizePlacement" as const, id: anchor.id, sizeMm: null }] : []),
    ];
  };

  /** Ctrl+G over a selection made only of stages — TOUCHING → MERGE, APART → A GROUP. A grouped
   *  stage is still N stages (N skirts, stairs on the seams, N builds), which is never what pushing
   *  them together meant; so every cluster of stages standing against each other becomes ONE stage
   *  (lib/design-document/stage.ts mergeTouching: pushed flush, one outline, nothing on the seam), a
   *  piece not yet a stage becomes one, and only when more than one thing is left are those grouped
   *  — a design group, whose bar carries the stage tools. One history entry for the lot. When
   *  everything merged into one, the result is a single stage with its full bar, and no group. */
  const groupStages = useCallback(() => {
    const parts = selectedStages.map((p) => asStage(p)).filter((p): p is StagePlacement => !!p);
    if (parts.length < 2) return;
    const { merged, loose } = mergeTouching(parts, { deckOf });
    const actions: Action[] = merged.flatMap((m) => mergeActions([m.anchor, ...m.others], m));
    // A loose piece that was never a stage becomes one — finished on every open side, as "הפיכה
    // לבמה" does — so the group holds stages only.
    for (const p of loose) {
      const was = doc.placements.find((x) => x.id === p.id);
      const sp = was && !was.stage ? asStage(was) : null;
      if (sp) actions.push({ type: "removePlacement", id: p.id }, { type: "addPlacement", placement: sp });
    }
    const units = [...merged.map((m) => m.anchor.id), ...loose.map((p) => p.id)];
    if (units.length > 1) actions.push({ type: "group", groupId: uid(), refs: units.map((id) => ({ kind: "placement" as const, id })) });
    batch(actions);
    setSelected(units.map((id) => ({ kind: "placement" as const, id })));
    ensureStageParts();
    const joined = merged.reduce((t, m) => t + 1 + m.others.length, 0);
    showHint(
      [
        joined > 0 ? `${joined} במות אוחדו ל${merged.length === 1 ? "במה אחת" : `־${merged.length} במות`}` : null,
        merged.some((m) => raisedBy([m.anchor, ...m.others], m.stage) > 0) ? "כל חלק שומר על הגובה שלו" : null,
        units.length > 1 ? (joined > 0 ? `${units.length} החלקים שנותרו קובצו - אינם צמודים זה לזה` : `${units.length} במות קובצו - אינן צמודות זו לזו`) : null,
      ]
        .filter(Boolean)
        .join(" · "),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStages, asStage, batch, wallDistance, doc.placements, ensureStageParts]);
  /** Ctrl+G, the bar's קיבוץ, the menu's: stages have their own grouping (groupStages); anything
   *  else groups as it always did (groupSelection). */
  const groupAny = useCallback(() => {
    const own = docRefs(selected);
    // A placed composite is ONE thing already, and the block inside it is its own — the reducer
    // refuses to regroup it (lib/design-document/composites.ts regroupsComposite); this says why.
    if (own.length >= 2 && touchesComposite(doc, own)) {
      showHint(
        soleComposite
          ? "זה כבר מוצר אחד - הוא זז ונספר כיחידה אחת"
          : "מוצר מורכב לא נכנס לקבוצה עם פריטים אחרים - אחרי ״פירוק״ (Ctrl+Shift+G) אפשר לקבץ את הרכיבים",
      );
      return;
    }
    if (own.length >= 2 && own.length === selected.length && selectedStages.length === own.length) groupStages();
    else groupSelection();
  }, [selected, selectedStages, docRefs, doc, soleComposite, groupStages, groupSelection]);

  const startLevel = useCallback(() => {
    if (!soleStage) return;
    setStageTool({ kind: "level", stageId: soleStage.id });
  }, [soleStage, setStageTool]);
  const startEdge = useCallback(
    (edgeKind: EdgeKindId) => {
      if (!soleStage) return;
      setActiveEdge(null);
      setStageTool({ kind: "stair", stageId: soleStage.id, edgeKind });
    },
    [soleStage, setStageTool, setActiveEdge],
  );

  /** A level just drawn: into the stage's frame, and 20cm above the base — the ordinary step from a
   *  stage up to a riser, which the designer then changes in the bar. */
  const addLevel = useCallback(
    (room: Point[]) => {
      const p = toolStage;
      setStageTool(null);
      if (!p) return;
      const outline = room.map((r) => {
        const q = toStageFrame(p, r);
        return { x: Math.round(q.x), y: Math.round(q.y) };
      });
      if (!polygonsOverlap(outline, p.stage.outline)) {
        showHint("המפלס סומן מחוץ לבמה - מסמנים אותו על הבמה עצמה");
        setSelected([{ kind: "placement", id: p.id }]);
        return;
      }
      const baseH = stageHeight(p.stage, deckOf);
      const level = { id: uid(), outline, heightMm: baseH + 200 };
      // Its faces onto the base are edges too, and like every other side they start bare (2026-10-30).
      patchStage(p.id, (s) => ({ ...s, levels: [...(s.levels ?? []), level] }));
      setSelected([{ kind: "placement", id: p.id }]);
      showHint("נוסף מפלס מוגבה - את הגובה שלו קובעים בלוח שבצד, תחת ״גובה ומפלסים״");
    },
    [toolStage, patchStage],
  );

  /** The sides a flight may be put against, in the room: the stage's own, and each level's faces
   *  that look onto the base. */
  const stairPick = useMemo(() => {
    if (stageTool?.kind !== "stair" || !toolStage) return null;
    const p = toolStage;
    const out: { level?: string; edge: number; a: Point; b: Point }[] = [];
    const edges = (outline: Point[], level?: string) =>
      outline.forEach((_, i) => out.push({ level, edge: i, a: toRoom(p, outline[i]), b: toRoom(p, outline[(i + 1) % outline.length]) }));
    edges(p.stage.outline);
    for (const l of p.stage.levels ?? []) edges(l.outline, l.id);
    return out;
  }, [stageTool, toolStage]);

  const pickStair = useCallback(
    (level: string | undefined, edge: number, t: number) => {
      const p = toolStage;
      if (!p) return;
      const wd = wallDistanceFor(p.id);
      // Too close to a wall for its run outside, a flight (or banquette) goes INTO the stage — the
      // one way it fits there.
      const clip = stageTool?.clip;
      const fresh = clip ? pasteEdgeAt(p.stage, clip, level, edge, t, uid()) : itemAt(p, deckOf, stageTool?.edgeKind ?? "stairs", level, edge, t, uid(), wd);
      if (!fresh) return;
      const placed = placeEdgeItem(p, fresh, deckOf, wd, doors);
      if (!placed.ok) {
        showHint(
          placed.reason === "wall"
            ? "הצד הזה צמוד לקיר - אין מקום למדרגות. בחרו צד אחר, או לחצו מול דלת שבקיר - שם המדרגות שוקעות לתוך הבמה"
            : placed.reason === "flat"
              ? "המפלס לא גבוה מהבמה - אין לאן לעלות"
              : placed.reason === "solid"
                ? "הבמה היא חלק עגול אחד - אין מקום למדרגות בצד הזה"
                : "הצד קצר מדי לגרם מדרגות",
        );
        return;
      }
      const stair = placed.item;
      if (clip) showHint(`הודבק: ${edgeClipLabel({ ...clip, widthMm: stair.widthMm })}`);
      if (stair.inner) showHint(edgeKind(stair) === "bench" ? "אין מקום לבנקט מחוץ לבמה בצד הזה - הוא עומד על הבמה" : "אין מספיק מקום מחוץ לבמה בצד הזה - המדרגות שוקעות לתוך הבמה");
      setStageTool(null);
      // Clicked onto a side another item already covers, it takes its stretch and the other gives
      // way — a banquette set onto a full flight splits the flight round it (shareSide).
      patchStage(p.id, (s) => {
        const next = { ...s, stairs: [...(s.stairs ?? []), stair] };
        return { ...next, stairs: shareSide(next, stair.id) };
      });
      setSelected([{ kind: "placement", id: p.id }]);
      setActiveEdge(stair.id);
      ensureStageParts();
    },
    [toolStage, wallDistanceFor, doors, patchStage, stageTool, ensureStageParts],
  );

  // --- one stair / banquette on its own clipboard (lib/design-document/edge-copy.ts) -------------------
  // QA EI-3/EI-4/EI-5: with an item picked out on a stage, Ctrl+C copied the WHOLE stage, Ctrl+X cut
  // it, the right-click menu's שכפול/מחיקה acted on the stage, and the item's bar had no copy. An
  // edge item is a stretch of a side, so its copy is a clip of everything but where: Ctrl+D (and the
  // bar's copy) puts one flush beside it, Ctrl+V arms the stage's sides and a click places it.
  /** The last stair/banquette copied — and whether it, not the plan clip, is the newest copy. */
  const edgeClip = useRef<EdgeClip | null>(null);
  const lastCopied = useRef<"plan" | "edge">("plan");
  const pickedEdge = () => (soleStage && activeEdge ? (soleStage.stage.stairs ?? []).find((st) => st.id === activeEdge) ?? null : null);
  const copyEdge = useCallback(() => {
    const it = pickedEdge();
    if (!it || !soleStage) return null;
    const clip = edgeClipOf(soleStage.stage, it);
    edgeClip.current = clip;
    lastCopied.current = "edge";
    showHint(`הועתק: ${edgeClipLabel(clip)} · Ctrl+V ואז לחיצה על צד של במה`);
    return clip;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soleStage, activeEdge]);
  const cutEdge = useCallback(() => {
    const clip = copyEdge();
    if (!clip || !activeEdge) return;
    removeStair(activeEdge);
    setActiveEdge(null);
    showHint(`נגזר: ${edgeClipLabel(clip)} · Ctrl+V ואז לחיצה על צד של במה`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [copyEdge, activeEdge, removeStair]);
  const duplicateEdge = useCallback(() => {
    const it = pickedEdge();
    if (!it || !soleStage) return;
    const next = duplicateBeside(soleStage.stage, it.id, uid());
    if (!next) {
      showHint("אין מקום פנוי בצד הזה - העתיקו (Ctrl+C) והדביקו על צד אחר");
      return;
    }
    const wd = wallDistanceFor(soleStage.id);
    const placed = placeEdgeItem(soleStage, next, deckOf, wd, doors);
    if (!placed.ok) {
      showHint("אין מקום לעותק בצד הזה - העתיקו (Ctrl+C) והדביקו על צד אחר");
      return;
    }
    patchStage(soleStage.id, (s) => {
      const st = { ...s, stairs: [...(s.stairs ?? []), placed.item] };
      return { ...st, stairs: shareSide(st, placed.item.id) };
    });
    setActiveEdge(placed.item.id);
    showHint(`שוכפל: ${edgeClipLabel(edgeClipOf(soleStage.stage, placed.item))}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soleStage, activeEdge, wallDistanceFor, doors, patchStage]);
  /** Ctrl+V with a stair/banquette as the newest copy: the selected stage's sides light up and the
   *  next click places it there. False when the plan clip is the newer one (the ordinary paste). */
  const pasteEdge = useCallback(() => {
    const clip = edgeClip.current;
    if (lastCopied.current !== "edge" || !clip) return false;
    if (!soleStage) {
      showHint(`בחרו במה ואז הדביקו - ${edgeClipLabel(clip)} יונח על הצד שתלחצו עליו`);
      return true;
    }
    setActiveEdge(null);
    setStageTool({ kind: "stair", stageId: soleStage.id, edgeKind: edgeKind(clip), clip });
    return true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soleStage]);
  /** The right-click menu of a stair/banquette on the selected stage — its verbs, never the stage's. */
  const edgeItemMenu = useCallback(
    (stageId: string, itemId: string): ContextMenuItem[] => [
      { label: "העתקה · Ctrl+C", icon: Copy, onSelect: () => latestEdge.current.copy() },
      { label: "גזירה · Ctrl+X", icon: Scissors, onSelect: () => latestEdge.current.cut() },
      { label: "שכפול לצדו · Ctrl+D", icon: Copy, onSelect: () => latestEdge.current.duplicate() },
      // A banquette's two sides traded — the chairs to the room, the sofa to the stage (§2.4).
      ...(latestEdge.current.isBench(stageId, itemId) ? [{ label: "היפוך הצדדים", icon: ArrowLeftRight, onSelect: () => latestEdge.current.flip(stageId, itemId) }] : []),
      { label: "מחיקה", icon: Trash2, onSelect: () => latestEdge.current.remove(itemId) },
    ],
    [],
  );
  const benchItemOf = (stageId: string, itemId: string) => doc.placements.find((x) => x.id === stageId)?.stage?.stairs?.find((st) => st.id === itemId && st.kind === "bench");
  const latestEdge = useRef({
    copy: copyEdge,
    cut: cutEdge,
    duplicate: duplicateEdge,
    remove: (id: string) => removeStair(id),
    isBench: (stageId: string, itemId: string) => !!benchItemOf(stageId, itemId),
    flip: (_stageId: string, _itemId: string) => {},
  });
  latestEdge.current = {
    copy: copyEdge,
    cut: cutEdge,
    duplicate: duplicateEdge,
    remove: (id: string) => {
      removeStair(id);
      setActiveEdge(null);
    },
    isBench: (stageId: string, itemId: string) => !!benchItemOf(stageId, itemId),
    flip: (stageId: string, itemId: string) =>
      patchStage(stageId, (s) => ({
        ...s,
        stairs: (s.stairs ?? []).map((st) => {
          if (st.id !== itemId) return st;
          // Written whole in the new form, the legacy count (a back side's) folded in by benchSpecOf.
          const spec = benchSpecOf(st);
          const { seats: _legacy, ...rest } = st;
          return { ...rest, bench: { ...spec, back: spec.front ?? { kind: "none" }, front: spec.back ?? { kind: "chairs" } } };
        }),
      })),
  };
  const edgeVerbs = useMemo(() => ({ copy: () => latestEdge.current.copy(), cut: () => latestEdge.current.cut(), duplicate: () => latestEdge.current.duplicate() }), []);

  // Escape leaves stair placing (the level drawing has the area tool's own Escape).
  useEffect(() => {
    if (stageTool?.kind !== "stair") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (escapeLeavesField(e)) return;
      e.preventDefault();
      e.stopPropagation();
      setStageTool(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [stageTool]);

  /** The size panel for one selected resizable thing (Product.resize) — a carpet keeps its own — or a
   *  placed copy typed a width × depth of its own (EVE-177, lib/design-document/placed-size.ts
   *  ownSizeOf): a resizable row by its module and range as always, any other free-standing row in
   *  whole centimetres (`free`). Shown at the size it is DRAWN, its drawing scale folded in. */
  const sizePanel = useMemo((): SizePanel | null => {
    if (!sole || sole.kind === "feature") return null;
    if (sole.kind === "table") {
      const t = doc.tables.find((x) => x.id === sole.id);
      const product = t?.variantId ? resolve(t.variantId)?.product : undefined;
      const axes = product ? resizeAxes(product) : null;
      const spec = product ? resizeSpecOf(product) : undefined;
      if (!t || !product || !spec || !axes) return null;
      return { size: t.sizeMm ?? catalogBox(product), catalog: catalogBox(product), axes, spec, custom: !!t.sizeMm };
    }
    const p = doc.placements.find((x) => x.id === sole.id);
    const r = p ? resolve(p.variantId) : undefined;
    if (!p || !r || r.sizing === "stretch" || r.anchor !== "free" || p.rows) return null;
    // The row's own resize, or its category's default (a banquette is laid to length): resizeSpecOf —
    // standing on the floor, as before. On a table, and for any row with none, the copy's typed size.
    const own = ownSizeOf(p, r.product);
    if (!own || (p.tableId && !own.free)) return null;
    const s = own.free ? p.scale || 1 : 1;
    const box = p.sizeMm ?? own.catalog;
    const size = { widthMm: Math.round(box.widthMm * s), depthMm: Math.round(box.depthMm * s) };
    return { size, catalog: own.catalog, axes: own.axes, spec: own.spec, custom: !!p.sizeMm || s !== 1, ...(own.free ? { free: true } : {}) };
  }, [sole, doc]);

  /** The one selected placed copy's own height (EVE-177, ownHeightOf): what it stands at — its drawing
   *  scale folded in, as the room builds it — its row's, and whether it is its own. */
  const heightPanel = useMemo((): HeightPanel | null => {
    // A TABLE's own height for this event (EVE-203) — a lone table's, or a block's: its first member's,
    // `mixed` when its tables stand at different heights.
    const tables = sole?.kind === "table" ? doc.tables.filter((t) => t.id === sole.id) : !sole && groupPanel?.tables ? groupPanel.tableIds.flatMap((id) => doc.tables.filter((t) => t.id === id)) : [];
    if (tables.length) {
      const rowOf = (t: DesignTable) => (t.variantId ? resolve(t.variantId)?.product : undefined);
      const lead = tables[0]!;
      if (!rowOf(lead)) return null;
      const heights = tables.map((t) => tableHeightMm(t, rowOf(t)));
      return {
        heightMm: heights[0]!,
        catalogMm: catalogTableHeightMm(rowOf(lead)),
        custom: tables.some((t) => hasOwnTableHeight(t, rowOf(t))),
        ...(heights.some((h) => h !== heights[0]) ? { mixed: true } : {}),
      };
    }
    if (sole?.kind !== "placement") return null;
    const p = doc.placements.find((x) => x.id === sole.id);
    const product = p ? resolve(p.variantId)?.product : undefined;
    if (!p || !product || !ownHeightOf(p, product)) return null;
    // Its drawing scale is folded in where a typed measure folds it (editOwnMeasures): a copy that
    // takes a free size — every one that takes a height, but a resizable row (which has no scale).
    const s = ownSizeOf(p, product)?.free ? p.scale || 1 : 1;
    return { heightMm: Math.round(placedHeightMm(p, product) * s), catalogMm: product.dimensions.heightMm ?? 0, custom: hasOwnHeight(p, product) || s !== 1 };
  }, [sole, doc.placements, doc.tables, groupPanel]);

  // The same function while the roofs stand where they did, whatever else on the plan changes: a big
  // area asks it of thousands of points, and keeps the answers by it (lib/studio/flower-area.ts).
  const sketchRoofsKey = useMemo(() => JSON.stringify(sketchPergolas(doc.placements, (v) => resolve(v)?.product)), [doc.placements]);
  const areaRoofAt = useMemo(
    () => roofHeightAt(arrangedStructure(plan.structure, { features: doc.features } as DesignDocumentContent), plan.all, JSON.parse(sketchRoofsKey) as ReturnType<typeof sketchPergolas>),
    [plan.structure, plan.all, doc.features, sketchRoofsKey],
  );

  /** The one selected placement as a flower area (./area-panel.tsx), or null. */
  const areaPanel = useMemo(() => {
    if (sole?.kind !== "placement" || !doc.placements.some((p) => p.id === sole.id && p.flowerArea)) return null;
    return areaPanelOf(doc, sole.id, areaRoofAt, mode === "full", seesMoney);
    // `catalog`: its mix is read through the resolver, and a price just typed on it must show here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sole, doc, areaRoofAt, mode, seesMoney, catalog]);

  /** A typed height for the selected table, or every table of the selected block (EVE-203), as ONE
   *  undo entry: whole centimetres, each table's own row's height — or null — takes the field away
   *  (placed-size.ts tableHeightEdit). */
  const editTableHeight = useCallback(
    (ids: readonly string[], heightMm: number | null) => {
      const actions: Action[] = ids.flatMap((id) => {
        const t = doc.tables.find((x) => x.id === id);
        return t ? [{ type: "setTableHeight" as const, id, heightMm: tableHeightEdit(t.variantId ? resolve(t.variantId)?.product : undefined, heightMm) }] : [];
      });
      batch(actions);
    },
    [doc.tables, batch],
  );

  /** A typed height or width × depth for one placed copy (EVE-177), as ONE undo entry — the actions
   *  `ownMeasureActions` (placed-size.ts) makes, the same the AI's `set_item_measures` sends: whole
   *  centimetres, the catalog's own value or null taking the field away, a drawing scale still on the
   *  copy folded in first, so the number typed is the one that stands in the room, on the plan and on
   *  the sheets, and is what a row priced by the m or m² bills. */
  const editOwnMeasures = useCallback(
    (id: string, edit: { heightMm?: number | null; size?: { widthMm: number; depthMm: number } | null }) => {
      const p = doc.placements.find((x) => x.id === id);
      const product = p ? resolve(p.variantId)?.product : undefined;
      if (!p || !product) return;
      batch(ownMeasureActions(p, product, edit));
    },
    [doc.placements, batch],
  );

  /** The one selected STANDALONE banquette (lib/design-document/bench.ts): how it is laid, what the
   *  designer set, and whether it is in the numbering. */
  const benchPanel = useMemo<BenchPanel | null>(() => {
    if (sole?.kind !== "placement") return null;
    const p = doc.placements.find((x) => x.id === sole.id);
    if (!p) return null;
    const layout = standaloneBench(p, benchOf);
    if (!layout) return null;
    return { layout, spec: p.bench, numbered: benchIsNumbered(p, layout) };
  }, [sole, doc.placements]);

  /** One edit to a standalone banquette — a side, a height, its number or its occupancy — as one
   *  history entry: the spec is merged here and replaced whole (setPlacementBench). */
  const changeBench = useCallback(
    (id: string, patch: BenchPatch) => {
      const p = doc.placements.find((x) => x.id === id);
      if (!p) return;
      let bench: BenchSpec = { ...p.bench };
      // …a sofa's run and seat written as they will be drawn, against the banquette as laid.
      const laid = standaloneBench(p, benchOf) ?? undefined;
      // …and a side that becomes a sofa, or is put "מול השולחן", in front of the table (§2.1).
      const frame = laid && (patch.back || patch.front) ? placedBenchFrame(p, laid.widthMm, laid.depthMm) : null;
      const back = sofaSidePatch(doc, "back", patch.back, laid?.back.kind ?? "chairs", frame);
      const front = sofaSidePatch(doc, "front", patch.front, laid?.front.kind ?? "none", frame);
      if (back) bench = patchBenchSide(bench, "back", back, laid);
      if (front) bench = patchBenchSide(bench, "front", front, laid);
      if (patch.heightMm !== undefined) bench.heightMm = Math.round(patch.heightMm);
      if (patch.sofaHeightMm !== undefined) bench.sofaHeightMm = Math.round(patch.sofaHeightMm);
      if (patch.seated !== undefined) bench.seated = Math.max(0, Math.round(patch.seated));
      if (patch.number === null) delete bench.number;
      else if (patch.number !== undefined) bench.number = Math.max(0, Math.round(patch.number));
      const actions: Action[] = [{ type: "setPlacementBench", id, bench: Object.keys(bench).length ? bench : null }];
      // A side given CHAIRS makes the banquette their table, and a table is 60 deep
      // (BENCH_TABLE_DEPTH_MM): a shallower strip is deepened with it, in the same entry. Never the
      // other way — taking the chairs away leaves the depth the designer can see and type.
      const box = benchOf(p);
      const gainsChairs = patch.back?.kind === "chairs" || patch.front?.kind === "chairs";
      if (box && gainsChairs && box.depthMm < BENCH_TABLE_DEPTH_MM) actions.push({ type: "resizePlacement", id, sizeMm: { widthMm: box.widthMm, depthMm: BENCH_TABLE_DEPTH_MM } });
      batch(actions);
    },
    [doc.placements, batch],
  );

  /** A chair set out in rows, re-set, or put back to one chair (lib/design-document/chair-rows.ts):
   *  the count follows the rows, and more rows grow the block BACKWARD — its front row, the one
   *  facing the chuppah, holds still, and so does its middle line (the aisle). One history entry. */
  const changeChairRows = useCallback(
    (id: string, rows: ChairRows | null) => {
      const p = doc.placements.find((x) => x.id === id);
      const r = p ? resolve(p.variantId) : undefined;
      if (!p || !r) return;
      const chair = catalogBox(r.product);
      const before = p.rows ? chairRowsLayout(p.rows, chair) : chair;
      const after = rows ? chairRowsLayout(rows, chair) : chair;
      act({ type: "setChairRows", id, rows, position: chairRowsMove(p.position, p.rotation ?? 0, before, after) });
    },
    [doc.placements, act],
  );

  /** A typed size, snapped to the module and held in range; null goes back to the catalog's. It
   *  grows about the centre — the handles on the plan are for growing from one edge. */
  const resizeSole = useCallback(
    (size: { widthMm: number; depthMm: number } | null) => {
      if (!sole || sole.kind === "feature") return;
      // A placed copy: its module and range, or its own whole centimetres (EVE-177).
      if (sole.kind === "placement") return editOwnMeasures(sole.id, { size });
      const variantId =
        sole.kind === "table" ? doc.tables.find((t) => t.id === sole.id)?.variantId : doc.placements.find((p) => p.id === sole.id)?.variantId;
      const product = variantId ? resolve(variantId)?.product : undefined;
      if (!product) return;
      const next = size ? clampSize(product, size) : null;
      act(sole.kind === "table" ? { type: "resizeTable", id: sole.id, sizeMm: next } : { type: "resizePlacement", id: sole.id, sizeMm: next });
    },
    [sole, doc, act, editOwnMeasures],
  );

  // --- numbering ---------------------------------------------------------------------------------
  // What the plan's numbers WOULD be, put back in order. Held rather than recomputed on click, so
  // the button can be disabled when there is nothing to fix — which is also how the designer learns
  // the numbering is already clean without pressing anything.
  //
  // WHERE it starts and WHICH WAY it runs are the designer's, not ours. The default is still the
  // top-right in rows — a Hebrew reader's eye, and where the head table usually is — but a room
  // whose entrance is at the far corner gets numbered from that corner, and a hall of tables either
  // side of an aisle gets numbered in columns. Held on this screen rather than in the document: it
  // is how the designer wants to READ the room, not a fact about the event, and it is re-applied by
  // pressing the button, never automatically.
  const [numbering, setNumbering] = useState<NumberingOptions>(DEFAULT_NUMBERING);
  // Room by room: each of the event's zones numbered in turn, so a zone's own sheet of the placement
  // set reads as a run rather than every other number.
  const numberingRooms = useMemo(() => plan.zones.filter((z) => z.boundary.length >= 3).map((z) => z.boundary), [plan.zones]);
  // Seated, numbered banquettes are numbered with the tables (lib/design-document/bench.ts).
  const renumbering = useMemo(() => orderedNumbering(doc, numbering, numberingRooms, benchOf), [doc, numbering, numberingRooms]);

  const renumberAll = useCallback(() => {
    if (renumbering.length === 0) return;
    batch(
      renumbering.map((r) =>
        r.kind === "table"
          ? { type: "renumberTable" as const, id: r.id, number: r.number }
          : r.kind === "group"
            ? { type: "renumberGroup" as const, groupId: r.id, number: r.number }
            : { type: "setPlacementBench" as const, id: r.id, bench: { ...doc.placements.find((p) => p.id === r.id)?.bench, number: r.number } },
      ),
    );
    showHint(`${renumbering.length} שולחנות מוספרו מחדש`);
  }, [renumbering, batch, doc.placements]);

  // ── The end panel (components/end-panel.tsx) ─────────────────────────────────────────────────
  // What is on the plan, per plane (lib/studio/plan-list.ts), read off the drawing as it SETTLES
  // (./use-settled.ts): a drag moves things without changing what is on the plan, and the
  // missing-piece check lays every stage's decks — which never runs on the live value (the fill
  // tool's rule). The pass's drawing, not the document: the hall pass lists what it draws.
  const listDoc = useSettled(canvasDoc, STAGE_SETTLE_MS);
  const planRows = useMemo(
    () =>
      // What THIS event put on the plan — never the venue's own bars, pools and stages: they are the
      // property's, already drawn, and listing them crowded out the event's own (the user, 2026-11-10).
      planListRows(listDoc, { resolve }),
    // The catalog: resolve() reads the cache it primes, so a list read before it landed reads again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [listDoc, catalog],
  );
  const planTotal = useMemo(() => PLANES.reduce((n, { id }) => n + planRows[id].reduce((m, r) => m + r.count, 0), 0), [planRows]);
  /** While a table is dressed, the list picks only what is on it or hangs over it (its whole
   *  block's): a row reaching behind the scrim selected room items nobody could see — Ctrl+A cannot
   *  (selectAll) — and Delete then removed them unseen. Such a row is listed, dimmed, and inert. */
  const behindScrim = useCallback(
    (refs: readonly SelectionRef[]) =>
      dressingIds.size > 0 &&
      !refs.every((r) => {
        if (r.kind === "table") return dressingIds.has(r.id);
        if (r.kind !== "placement") return false;
        const p = doc.placements.find((x) => x.id === r.id);
        return !!p && ((p.layer === "table" && !!p.tableId && dressingIds.has(p.tableId)) || (p.layer === "ceiling" && !!p.over && dressingIds.has(p.over)));
      }),
    [dressingIds, doc.placements],
  );
  // The stages' pieces the catalog lacks (layStage `missing`, worded by shape).
  const missingChecks = useMemo(
    () =>
      missingRows(
        listDoc.placements.flatMap((p) =>
          p.stage ? [{ id: p.id, label: "במה", missing: missingByShape(layStage(p.stage, deckOf).missing).map((m) => ({ name: pieceName(m.info), count: m.count })) }] : [],
        ),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [listDoc, catalog],
  );
  // בדיקות: every breach of a safety distance, then every stage with a piece missing — each a row
  // that selects what it describes. A venue feature's own label may be empty; its kind names it.
  const checkRows = useMemo<CheckRow[]>(() => {
    const labels = new Map(clearance.subjects.map((s) => [s.key, s.label]));
    const labelOf = (key: string) => {
      const label = labels.get(key);
      if (label) return label;
      const feature = key.startsWith("feature:") ? plan.structure.features.find((f) => `feature:${f.id}` === key) : undefined;
      return feature ? FEATURE_KIND_LABEL[feature.kind] : undefined;
    };
    const tableName = (id: string) => {
      const t = doc.tables.find((x) => x.id === id);
      return t && tableLabel(doc, t);
    };
    return [...clearanceRows(clearance.issues, labelOf), ...keepOutRows(keepOutHits, tableName), ...missingChecks];
  }, [clearance, keepOutHits, doc, missingChecks, plan.structure]);
  // The list folds to one line while something is selected (the selection's groups go under it);
  // its folded row unfolds it for THAT selection, and a new pick folds it again (halls' pattern).
  const [unfoldedFor, setUnfoldedFor] = useState<SelectionRef[] | null>(null);
  // While the fill tool has an area (its groups take the panel), the list folds as for a selection.
  const listOpen = (selected.length === 0 && stageFill?.phase !== "pick") || unfoldedFor === selected;
  const selectedKeys = useMemo(() => new Set(selected.map((r) => `${r.kind}:${r.id}`)), [selected]);

  const changeQuantity = (id: string, delta: number) => {
    const p = doc.placements.find((x) => x.id === id);
    if (!p) return;
    // A spread's count is its copies (EVE-210): held to what it can lay, so the drawing and the quote agree.
    const quantity = Math.max(1, p.quantity + delta);
    act(p.spread ? { type: "setPlacementSpread", id, quantity: Math.min(SPREAD_MAX, quantity), spread: p.spread } : { type: "setPlacementQuantity", id, quantity });
  };


  // --- dressing a table ------------------------------------------------------------------------------
  // A table's focus mode, its arrange actions, and putting what is on it onto other tables in a
  // pattern (lib/studio/table-patterns.ts). Where things stand on a table is
  // lib/design-document/dressing.ts.

  /** Open a table to dress it: framed, with the table itself selected so its bar (the cloth, the
   *  chairs) is the one along the bottom. */
  const dressTable = useCallback(
    (tableId: string) => {
      setDressing(tableId);
      // A grouped table is selected as its block — the block's bar, with the block's design actions.
      setSelected(expandToGroups(doc, [{ kind: "table", id: tableId }]));
    },
    [doc],
  );

  /** The table being dressed as ONE surface in one frame — the table itself, or its whole BLOCK
   *  (lib/design-document/block.ts's frame and box): what stands on every table of it, where in that
   *  frame, and the action that writes places in that frame back onto the tables. On a block an item
   *  goes to whichever table is under its new place — slid across the seam of a head table, a
   *  candlestick belongs to the other half — and is not held to its own half's top: the block's is
   *  its top, so a centrepiece may stand on the seam. */
  const dressSurface = (tableId: string) => {
    const t = doc.tables.find((x) => x.id === tableId);
    if (!t) return null;
    const unit = unitOf(units, tableId);
    const block = unit && isBlock(unit) ? unit : null;
    const members = block ? block.ids.map((id) => doc.tables.find((x) => x.id === id)).filter((x): x is DesignTable => !!x) : [t];
    const blk = block ? tableBlock(members) : null;
    const frame = blk ? { position: blk.centre, rotation: blk.rotation, mirrored: false } : { position: t.position, rotation: t.rotation, mirrored: t.mirrored };
    // The block's spine runs through its tables (lib/design-document/block.ts blockSkeleton, handed
    // over by blockTableBox): read off its footprint it was the largest member's, and פיזור spread
    // along half a head table; walked along its one outline it bunched at the elbow of an L. A T or a
    // cross has arms besides.
    const box: TableBox = blk ? blockTableBox(blk) : tableBox(t);
    const chips = members.flatMap((m) => spotsOn(m).map((sp) => ({ ...sp, tableId: m.id, local: blk ? toTableFrame(frame, sp.at) : sp.local })));
    const hung = members.flatMap((m) => hungOn(m.id));
    /** A point in the surface's frame: the table it is on, and its place in THAT table's frame. A
     *  point in the AIR of a block — the hollow of a ח, the pinch between two rounds, where its box
     *  says there is table — goes onto the nearest table's top (for an item of `size`): only the
     *  block's box keeps what is held, and its box is not its shape. */
    const place = (local: DocPoint, size?: { widthMm: number; depthMm: number }): { tableId: string; position: DocPoint } => {
      if (!block) return { tableId: t.id, position: local };
      const room = fromTableFrame(frame, local);
      const on = tableUnder(members, room);
      if (on) return { tableId: on.id, position: toTableFrame(on, room) };
      const m = memberAt(doc, block, room) ?? t;
      return { tableId: m.id, position: clampToTable(tableBox(m), size ?? { widthMm: 0, depthMm: 0 }, toTableFrame(m, room)) };
    };
    const sizeOf = (id: string) => {
      const p = doc.placements.find((x) => x.id === id);
      return p ? chipBox(p) : undefined;
    };
    /** The one action that puts these items at these places (surface frame) — send every item. */
    const write = (positions: { id: string; local: DocPoint }[]): Action =>
      blk
        ? { type: "arrangeOnTables", positions: positions.map(({ id, local }) => ({ id, ...place(local, sizeOf(id)) })) }
        : { type: "arrangeDressing", tableId: t.id, positions: positions.map(({ id, local }) => ({ id, position: local })) };
    return { t, members, frame, box, chips, hung, place, write, isBlock: !!blk };
  };

  /** An arrange action on the table being dressed (its whole block) — on the selected items when
   *  there are some (two or more; one is enough for "to the centre"), on all of them otherwise. One
   *  history entry. */
  const arrangeDressed = (kind: ArrangeKind | "auto") => {
    const s = dressing ? dressSurface(dressing) : null;
    if (!s) return;
    // Back to the automatic layout is about what stands ON the tables, whatever is selected — it
    // used to do nothing at all while a chandelier over the table was the selection.
    if (kind === "auto") {
      batch(s.members.filter((m) => m.arranged).map((m) => ({ type: "resetDressing" as const, tableId: m.id })));
      return;
    }
    // What hangs OVER the table is arranged in its frame the way what stands on it is — when hung
    // items are what is selected, or when nothing stands on the table at all. By each item's HANG
    // POINT (its visual centre), never clamped to the top: the ceiling may reach past the rim.
    const pickedHung = s.hung.filter((p) => selected.some((r) => r.kind === "placement" && r.id === p.id));
    // The ceiling only when NOTHING on the table is selected too — a band across the candlesticks
    // that also caught the chandelier over them is about the candlesticks (the arrows' rule).
    const pickedChip = s.chips.some((sp) => selected.some((r) => r.kind === "placement" && r.id === sp.p.id));
    if (s.hung.length && ((pickedHung.length && !pickedChip) || s.chips.length === 0)) {
      const current = new Map(s.hung.map((p) => [p.id, toTableFrame(s.frame, hangPointOf(p))]));
      const subset = pickedHung.length >= (kind === "center" ? 1 : 2) ? pickedHung.map((p) => p.id) : undefined;
      const next = arrange(kind, s.box, s.hung.map(chipBox), current, subset);
      act({ type: "moveMany", moves: s.hung.map((p) => ({ kind: "placement" as const, id: p.id, position: positionHungAt(p, fromTableFrame(s.frame, next.get(p.id)!)) })) });
      return;
    }
    const current = new Map(s.chips.map((sp) => [sp.p.id, sp.local]));
    // A runner stays where it lies — the arrangement is of what is set out ON it — and a spread's
    // copies are laid by their own rule (EVE-210).
    const laid = s.chips.filter((sp) => !sp.runner && !sp.copy);
    const picked = selected.filter((r) => r.kind === "placement" && laid.some((sp) => sp.p.id === r.id)).map((r) => r.id);
    const subset = picked.length >= (kind === "center" ? 1 : 2) ? picked : undefined;
    const next = arrange(kind, s.box, laid.map((sp) => sp.box), current, subset);
    act(s.write(s.chips.map((sp) => ({ id: sp.p.id, local: next.get(sp.p.id) ?? sp.local }))));
  };

  /** "פיזור": N of the one selected item — standing on the table, or hung over it — run evenly
   *  along the table's SPINE (lib/studio/spine.ts: its long axis, or round the band of an arc).
   *  Copies are added, or extras taken away, until there are N of that variant on (or over) the
   *  table; a quantity of three becomes three placements, each with a place of its own; the N are
   *  then laid along the line, the selected one first, and the table's other items stay where they
   *  are. One history entry. */
  /** N of a hung item with their hang points at these points in the ROOM — the body of פיזור over
   *  a table, of a run along a row of tables, and of "one above each item". `pool` is what may be
   *  reused (the source first, then its siblings of the same variant): copies are added or extras
   *  taken away to make N, a quantity of three is exploded into three, then each is put at its
   *  point and linked to the table under it (`over`, null = free). `wave` alternates two hang
   *  heights along the run (HeightWave). One history entry; the run is left selected. */
  const layHung = (src: Placement, pool: Placement[], points: { at: DocPoint; over: string | null }[], wave: HeightWave | null | undefined, hint: string) => {
    const n = points.length;
    if (n === 0) return;
    const ordered = [src, ...pool.filter((p) => p.id !== src.id)];
    const keep = ordered.slice(0, n);
    const drop = ordered.slice(n);
    const ids = keep.map((p) => p.id);
    while (ids.length < n) ids.push(uid());
    const { id: _i, tableId: _t, over: _o, groupId: _g, position: _p, quantity: _q, hangHeightMm: _h, ...rest } = src;
    void _i; void _t; void _o; void _g; void _p; void _q; void _h;
    const heightAt = (i: number): number | undefined => (wave ? (i % 2 === 0 ? wave.a : wave.b) : src.hangHeightMm);
    const actions: Action[] = [];
    ids.forEach((id, i) => {
      const h = heightAt(i);
      if (i >= keep.length) {
        actions.push({
          type: "addPlacement",
          placement: { ...rest, id, layer: "ceiling", quantity: 1, position: { x: 0, y: 0 }, ...(points[i].over ? { over: points[i].over } : {}), ...(h ? { hangHeightMm: h } : {}) },
        });
        return;
      }
      const p = keep[i];
      if (p.quantity !== 1) actions.push({ type: "setPlacementQuantity", id, quantity: 1 });
      if ((p.over ?? null) !== points[i].over) actions.push({ type: "setPlacementOver", id, over: points[i].over });
      if (wave && (p.hangHeightMm ?? 0) !== (h ?? 0)) actions.push({ type: "setPlacementHang", id, heightMm: h ?? null });
    });
    for (const p of drop) actions.push({ type: "removePlacement", id: p.id });
    actions.push({ type: "moveMany", moves: ids.map((id, i) => ({ kind: "placement" as const, id, position: positionHungAt(src, points[i].at) })) });
    batch(actions);
    setSelected(ids.map((id) => ({ kind: "placement" as const, id })));
    showHint(hint);
  };

  const spreadDressed: SpreadAction = (count, wave, layout) => {
    const s = dressing ? dressSurface(dressing) : null;
    const sel = selected.filter((r) => r.kind === "placement");
    if (!s || sel.length !== 1) return;
    const src = doc.placements.find((p) => p.id === sel[0].id);
    if (!src) return;
    const ids0 = new Set(s.members.map((m) => m.id));
    const overhead = src.layer === "ceiling" && !!src.over && ids0.has(src.over);
    const onTop = src.layer === "table" && !!src.tableId && ids0.has(src.tableId) && resolve(src.variantId)?.anchor !== "table";
    if (!overhead && !onTop) return;
    const n = Math.max(1, Math.min(SPREAD_MAX, Math.round(count)));
    // Along the SURFACE's spine: a block's whole length, not one half of it — and along every arm of
    // a T or a cross of tables (EVE-120).
    const line = spineOf(s.box);
    const arms = s.box.arms;
    const pts = alongRuns(line, arms, n, 0.08);
    const along = (p: DocPoint) => runsParam(line, arms, p);
    const name = resolve(src.variantId)?.product.name ?? "הפריט";
    const label = tableLabel(doc, s.t);
    if (overhead) {
      const same = s.hung
        .filter((p) => p.variantId === src.variantId && p.id !== src.id)
        .sort((a, b) => along(toTableFrame(s.frame, hangPointOf(a))) - along(toTableFrame(s.frame, hangPointOf(b))));
      layHung(src, [src, ...same], pts.map((local) => ({ at: fromTableFrame(s.frame, local), over: s.place(local).tableId })), wave, `${n} × ${name} מעל ${label}`);
      return;
    }
    // MANY OF IT (EVE-210): ONE placement — the selected one — counting all of them, laid by its rule
    // over the table (its whole block when the block is laid as one); every other of that item on the
    // surface goes. Its places are derived, so each table it is carried to lays its own.
    if (layout && s.chips.some((sp) => sp.p.id === src.id && !sp.runner)) {
      const others = [...new Set(s.chips.map((sp) => sp.p).filter((p) => p.variantId === src.variantId && p.id !== src.id))];
      const before = src.spread?.kind === layout.kind ? (src.spread.shuffle ?? 0) : 0;
      const shuffle = layout.kind === "line" ? 0 : before + (layout.reshuffle ? 1 : 0);
      const spread: PlacementSpread = {
        kind: layout.kind,
        ...(layout.kind === "groups" ? { groupSize: layout.groupSize ?? DEFAULT_GROUP } : {}),
        ...(shuffle ? { shuffle } : {}),
        ...(layout.edgeMm !== undefined ? { edgeMm: layout.edgeMm } : {}),
      };
      batch([...others.map((p): Action => ({ type: "removePlacement", id: p.id })), { type: "setPlacementSpread", id: src.id, quantity: n, spread }]);
      setSelected([{ kind: "placement", id: src.id }]);
      showHint(layout.reshuffle ? `${name} - ערבוב חדש על ${label}` : `${n} × ${name} על ${label} - ${SPREAD_LABEL[layout.kind]}`);
      return;
    }
    const localOf = (p: Placement) => s.chips.find((sp) => sp.p.id === p.id)?.local ?? { x: 0, y: 0 };
    const same = s.chips.map((sp) => sp.p).filter((p) => p.variantId === src.variantId && p.id !== src.id);
    const ordered = [src, ...same.sort((a, b) => along(localOf(a)) - along(localOf(b)))];
    const keep = ordered.slice(0, n);
    const drop = ordered.slice(n);
    const ids = keep.map((p) => p.id);
    while (ids.length < n) ids.push(uid());
    const { id: _i, tableId: _t, over: _o, groupId: _g, position: _p, quantity: _q, ...rest } = src;
    void _i; void _t; void _o; void _g; void _p; void _q;
    const actions: Action[] = [];
    ids.slice(keep.length).forEach((id, k) => {
      actions.push({ type: "addPlacement", placement: { ...rest, id, layer: "table", tableId: s.place(pts[keep.length + k]).tableId, quantity: 1, position: { x: 0, y: 0 } } });
    });
    for (const p of drop) actions.push({ type: "removePlacement", id: p.id });
    for (const p of keep) if (p.quantity !== 1) actions.push({ type: "setPlacementQuantity", id: p.id, quantity: 1 });
    const dropped = new Set(drop.map((p) => p.id));
    actions.push(
      s.write([
        ...s.chips.filter((sp) => !dropped.has(sp.p.id) && !ids.includes(sp.p.id)).map((sp) => ({ id: sp.p.id, local: sp.local })),
        ...ids.map((id, i) => ({ id, local: pts[i] })),
      ]),
    );
    batch(actions);
    setSelected(ids.map((id) => ({ kind: "placement" as const, id })));
    showHint(`${n} × ${name} לאורך ${label}`);
  };

  /** One of this ceiling item above EACH item set out on the table it hangs over — a pendant over
   *  every candlestick: the dressing's own places (auto or arranged), read up through the table's
   *  frame. The runner is not an item to hang over. */
  const hangOverDressing = (id: string, wave?: HeightWave | null) => {
    const src = doc.placements.find((x) => x.id === id);
    const t = src?.over ? doc.tables.find((x) => x.id === src.over) : undefined;
    if (!src || !t) return;
    // Over every item of the whole table — a block's, for a grouped one — each linked to the table
    // of the block it stands on.
    const s = dressSurface(t.id);
    const spots = (s?.chips ?? []).filter((sp) => !sp.runner);
    if (spots.length === 0) {
      showHint("אין פריטים על השולחן לתלות מעליהם");
      return;
    }
    const same = (s?.hung ?? hungOn(t.id)).filter((p) => p.variantId === src.variantId && p.id !== src.id);
    const name = resolve(src.variantId)?.product.name ?? "הפריט";
    layHung(src, [src, ...same], spots.map((sp) => ({ at: sp.at, over: sp.tableId })), wave, `${spots.length} × ${name} - אחד מעל כל פריט על ${tableLabel(doc, t)}`);
  };

  /** N of this ceiling item in a run along the ROW (or column) of tables its table stands in — a
   *  garland across a row: from the first table's middle to the last's, through every middle on the
   *  way (lib/studio/table-patterns.ts tableLine), N evenly along that line with the ends ON the end
   *  tables. Each lands linked to the table under it, free where it hangs between two. Siblings of
   *  the same variant already over the row's tables are the ones re-laid, so running it again with
   *  another N re-strings the run rather than doubling it. */
  const spreadAlongRow = (id: string, opts: { axis: "row" | "column"; count: number; wave?: HeightWave | null }) => {
    const src = doc.placements.find((x) => x.id === id);
    const t = src?.over ? doc.tables.find((x) => x.id === src.over) : undefined;
    if (!src || !t) return;
    // A block in the row is ONE table of it, strung through its middle (./dressing-units.ts).
    const mine = unitOf(units, t.id);
    const line = mine ? tableLine(patternUnits(units), mine.key, opts.axis) : [];
    if (line.length < 2) {
      showHint(opts.axis === "row" ? "השולחן עומד לבדו בשורה שלו" : "השולחן עומד לבדו בטור שלו");
      return;
    }
    const n = Math.max(1, Math.min(48, Math.round(opts.count)));
    const targets = hangTargetsOf(doc, arrangedStructure(plan.structure, doc));
    const path = line.map((r) => r.position);
    const points = spanAlong(path, n).map((at) => ({ at, over: tableUnderHang(doc, targets, at) }));
    const inLine = new Set(line.flatMap((r) => unitByKey(r.id)?.ids ?? []));
    // What the last run left: over the row's tables, AND the ones it hung free between two tables —
    // left out, a second run with the same count doubled every pendant in the gaps.
    const nearPath = (q: DocPoint) =>
      path.some((a, i) => {
        const b = path[i + 1];
        if (!b) return false;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const l2 = dx * dx + dy * dy || 1;
        const k = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / l2));
        return Math.hypot(q.x - (a.x + k * dx), q.y - (a.y + k * dy)) <= 300;
      });
    const same = doc.placements.filter(
      (p) => p.layer === "ceiling" && p.variantId === src.variantId && p.id !== src.id && (p.over ? inLine.has(p.over) : nearPath(hangPointOf(p))),
    );
    const name = resolve(src.variantId)?.product.name ?? "הפריט";
    layHung(src, [src, ...same], points, opts.wave, `${n} × ${name} לאורך ${opts.axis === "row" ? "השורה" : "הטור"} - ${line.length} שולחנות`);
  };

  /** A ceiling item back over the middle of the table it is linked to (or of what is under it). */
  const centreHung = (id: string) => {
    const p = doc.placements.find((x) => x.id === id);
    if (!p || p.layer !== "ceiling") return;
    const c = hangCentreOf(p, doc, hangTargetsOf(doc, arrangedStructure(plan.structure, doc)));
    if (c) act({ type: "movePlacement", id, position: positionHungAt(p, c) });
  };

  /** The arrow keys on the table being dressed: the selected items on it step 1cm (Shift: 5cm) in
   *  the direction of the key ON SCREEN — carried into the table's frame, so a table turned 90° still
   *  moves its candlestick the way the arrow points — and stay on the table top. True when something
   *  moved, so the key is spent. */
  const nudgeDressing = useCallback(
    (key: string, big: boolean): boolean => {
      const s = dressing ? dressSurface(dressing) : null;
      if (!s) return false;
      const step = big ? 50 : 10;
      const d = key === "ArrowLeft" ? { x: -step, y: 0 } : key === "ArrowRight" ? { x: step, y: 0 } : key === "ArrowUp" ? { x: 0, y: -step } : key === "ArrowDown" ? { x: 0, y: step } : null;
      if (!d) return false;
      const picked = new Set(selected.filter((r) => r.kind === "placement").map((r) => r.id));
      // Hung over the table: a room step, the ceiling is not clamped to the top.
      const hung = s.hung.filter((p) => picked.has(p.id));
      const chipsPicked = s.chips.some((sp) => picked.has(sp.p.id));
      if (hung.length && !chipsPicked) {
        act({ type: "moveMany", moves: hung.map((p) => ({ kind: "placement" as const, id: p.id, position: { x: p.position.x + d.x, y: p.position.y + d.y } })) });
        return true;
      }
      if (!chipsPicked) return false;
      // In the SURFACE's frame (a block's, for a block — an item may step across its seam), from the
      // screen direction of the key.
      const local = toTableFrame({ position: { x: 0, y: 0 }, rotation: s.frame.rotation, mirrored: s.frame.mirrored }, d);
      act(s.write(s.chips.map((sp) => ({ id: sp.p.id, local: picked.has(sp.p.id) ? clampToTable(s.box, sp.box, { x: sp.local.x + local.x, y: sp.local.y + local.y }) : sp.local }))));
      return true;
    },
    // dressSurface reads only `doc`, `units` and the catalog, all of which are here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dressing, doc, units, selected, act],
  );

  // ── putting a design on other tables ───────────────────────────────────────────────────────────
  // Every one of these reads tables as UNITS (./dressing-units.ts): a block of grouped tables is one
  // table — one centrepiece at its middle, one zig-zag square, one count on the button — and a design
  // is carried by RELATIVE SPOT, so what stood a third of the way along a head table stands a third of
  // the way along a round, on its top, rather than at the same millimetre offset off its rim.

  /** A placement as worn on another table: everything but its id, its table and its group. */
  const wornOf = (p: Placement): Omit<Placement, "id" | "tableId"> => {
    const { id: _i, tableId: _t, groupId: _g, ...rest } = p;
    void _i; void _t; void _g;
    return rest;
  };
  /** One table on its own as a unit — the source and targets of "שאר הבלוק", member by member. */
  const soloUnit = (t: DesignTable): DressUnit => ({ key: t.id, ids: [t.id], frame: tableFrame(t), number: t.number, type: t.type });
  const unitByKey = (key: string) => units.find((u) => u.key === key);
  /** A pattern's targets as units: the units it named, or — inside the source's block — its tables. */
  const targetUnits = (keys: string[], inBlock: boolean): DressUnit[] =>
    inBlock
      ? keys.map((id) => doc.tables.find((t) => t.id === id)).filter((t): t is DesignTable => !!t).map(soloUnit)
      : keys.map(unitByKey).filter((u): u is DressUnit => !!u);
  const tablesWord = (n: number) => (n === 1 ? "שולחן אחד" : `${n} שולחנות`);
  /** "4 שולחנות עוצבו מחדש · הכיסא: כיסא נפוליאון" — a whole design applied, and the chair it moved. */
  const dressedHint = (n: number, mode: "add" | "replace", chair?: string) =>
    `${mode === "replace" ? `${tablesWord(n)} עוצבו מחדש` : `העיצוב הוחל על ${tablesWord(n)}`}${chair ? ` · הכיסא: ${chair}` : ""}`;
  /** What hangs over any table of a unit. */
  const hungOver = (u: DressUnit) => doc.placements.filter((p) => p.layer === "ceiling" && !!p.over && u.ids.includes(p.over));

  /** Ceiling items hung again over other units at the same relative spot (lib/studio/hang-over.ts),
   *  each linked to the table of the unit under its hang point. "add" gives a unit what it lacks: a
   *  variant already above any of its tables is not hung twice, and another shade of the same
   *  product above it is RECOLOURED rather than joined by a second chandelier. "replace" takes down
   *  what hung over every table of the target first. */
  const hangCopies = (items: Placement[], from: OverFrame, targets: { unit: DressUnit; variantId?: string }[], mode: "add" | "replace"): Action[] => {
    const actions: Action[] = [];
    const hangs: { tableId: string; items: Omit<Placement, "id" | "over" | "tableId">[] }[] = [];
    for (const { unit, variantId } of targets) {
      const above = hungOver(unit);
      if (mode === "replace") for (const id of unit.ids) hangs.push({ tableId: id, items: [] });
      for (const p of items) {
        const v = variantId ?? p.variantId;
        if (mode === "add") {
          if (above.some((x) => x.variantId === v)) continue;
          const shades = new Set(shadesOf(v).map((sh) => sh.id));
          const other = above.find((x) => shades.has(x.variantId));
          if (other) {
            actions.push({ type: "setPlacementVariant", id: other.id, variantId: v });
            continue;
          }
        }
        const { id: _i, over: _o, tableId: _t, groupId: _g, ...rest } = p;
        void _i; void _o; void _t; void _g;
        const copy = { ...hungCopy(rest, from, unit.frame), variantId: v };
        const over = memberAt(doc, unit, hangPointOf({ ...p, ...copy }))?.id ?? unit.ids[0];
        hangs.push({ tableId: over, items: [copy] });
      }
    }
    if (hangs.length) actions.push({ type: "hangOverTables", hangs, mode });
    return actions;
  };

  /** One item onto a set of tables. A unit already showing it is left alone; one showing another
   *  shade of the same product is recoloured; a CLOTH goes on every table of a block (each in place
   *  of the cloth it wore); anything else lands ONCE per unit, at the same relative spot it has on
   *  its own table, on the member under that spot. A table the designer took it off (an exception,
   *  F-5.3) keeps it off. Two shades in alternation are one history entry. */
  /** An arrangement that stands in a vase, applied to tables that already have that vase standing
   *  loose: it goes INTO the vase — the vase's placement becomes the arrangement in it, as a drop does
   *  — rather than bringing a second vase (two drawn, two packed). Takes the vase out of `pool`.
   *  True when it went in. */
  const intoLooseVase = (item: Pick<Placement, "variantId" | "vessel">, variantId: string, pool: Placement[], actions: Action[]): boolean => {
    const v = vesselOf({ ...item, variantId }, (id) => resolve(id)?.product);
    const i = v ? pool.findIndex((x) => x.variantId === v) : -1;
    if (i < 0) return false;
    const vase = pool.splice(i, 1)[0];
    actions.push({ type: "setPlacementVariant", id: vase.id, variantId });
    if (item.vessel !== undefined) actions.push({ type: "setPlacementVessel", ids: [vase.id], vessel: item.vessel });
    if ((vase.scale || 1) !== 1) actions.push({ type: "setPlacementScale", id: vase.id, scale: 1 });
    return true;
  };
  const looseVasesOn = (ids: readonly string[]) =>
    doc.placements.filter((x) => x.layer === "table" && !!x.tableId && ids.includes(x.tableId) && isVessel(resolve(x.variantId)?.product));

  const applyItemTo = (placementId: string, groups: PatternGroup[], inBlock: boolean) => {
    const p = doc.placements.find((x) => x.id === placementId);
    if (!p) return;
    const name = resolve(p.variantId)?.product.name ?? "הפריט";
    const two = groups.length > 1 ? " בשני גוונים" : "";
    // A ceiling item: hung over each target at the same relative spot, a block once.
    if (p.layer === "ceiling" && p.over) {
      const fromTable = doc.tables.find((t) => t.id === p.over);
      const from = fromTable ? (inBlock ? tableFrame(fromTable) : overFrameOf(fromTable.id)) : null;
      if (!from) return;
      const targets = groups.flatMap((g) => targetUnits(g.keys, inBlock).map((unit) => ({ unit, variantId: g.variantId })));
      const actions = hangCopies([p], from, targets, "add");
      if (actions.length === 0) {
        showHint(`${name} כבר תלוי מעל השולחנות האלה`);
        return;
      }
      batch(actions);
      showHint(`${name} נתלה מעל ${tablesWord(targets.length)}${two}`);
      return;
    }
    const fromTable = p.tableId ? doc.tables.find((t) => t.id === p.tableId) : undefined;
    if (!fromTable) return;
    const from = inBlock ? tableFrame(fromTable) : overFrameOf(fromTable.id);
    const spot = spotsOn(fromTable).find((sp) => sp.p.id === p.id);
    const cover = resolve(p.variantId)?.anchor === "table";
    if (!from || (!cover && !spot)) return;
    const replaces = new Set(replacesFor(p.variantId));
    const excepted = (tableId: string, v: string) => !!doc.exceptions?.some((e) => e.tableId === tableId && (e.variantId === v || replaces.has(e.variantId)));
    const actions: Action[] = [];
    let reached = 0;
    for (const g of groups) {
      const v = g.variantId ?? p.variantId;
      for (const u of targetUnits(g.keys, inBlock)) {
        const on = doc.placements.filter((x) => x.layer === "table" && !!x.tableId && u.ids.includes(x.tableId));
        if (cover) {
          let touched = false;
          for (const id of u.ids) {
            const worn = on.find((x) => x.tableId === id && replaces.has(x.variantId));
            if (worn) {
              if (worn.variantId !== v) {
                actions.push({ type: "setPlacementVariant", id: worn.id, variantId: v });
                touched = true;
              }
              continue;
            }
            if (excepted(id, v)) continue;
            actions.push({ type: "addPlacement", placement: { ...wornOf(p), variantId: v, id: uid(), tableId: id, position: { x: 0, y: 0 } } });
            touched = true;
          }
          if (touched) reached++;
          continue;
        }
        if (on.some((x) => x.variantId === v)) continue;
        const shade = on.find((x) => replaces.has(x.variantId));
        if (shade) {
          actions.push({ type: "setPlacementVariant", id: shade.id, variantId: v });
          reached++;
          continue;
        }
        if (intoLooseVase(p, v, looseVasesOn(u.ids), actions)) {
          reached++;
          continue;
        }
        const landed = landOn(doc, from, u, spot!.at, spot!.box);
        if (!landed || excepted(landed.table.id, v)) continue;
        // A קאנט's block side pick goes only to a block of the same outline (EVE-190, carryKantPick).
        actions.push({ type: "addPlacement", placement: { ...carryKantPick(doc, KANT_LOOK, p, wornOf(p), landed.table.id), variantId: v, id: uid(), tableId: landed.table.id, position: landed.local } });
        reached++;
      }
    }
    if (actions.length === 0) {
      showHint(`${name} כבר על השולחנות האלה`);
      return;
    }
    batch(actions);
    showHint(`${name} הוחל על ${tablesWord(reached)}${two}`);
  };

  /** A unit's whole dressing — what stands on every table of it and what hangs over them — onto other
   *  units (carriedDressing). "replace" makes each target match; "add" gives it what it lacks, a
   *  block judged as one: a candlestick the head table already has on either half is not added to
   *  the other. Answers how many units it dressed and, when it re-seated any of them, the chair's
   *  name — for the hint, the one place "העתקת עיצוב" can say so (it has no panel). */
  const applyUnitDressing = (from: DressUnit, targets: DressUnit[], mode: "add" | "replace"): { count: number; chair?: string; setOn: number } => {
    const actions: Action[] = [];
    // Never onto itself — nor onto the block its source table stands in, which holds it.
    const to = targets.filter((u) => !u.ids.some((id) => from.ids.includes(id)));
    for (const u of to) {
      const has = mode === "add" ? new Set(doc.placements.filter((x) => x.layer === "table" && !!x.tableId && u.ids.includes(x.tableId)).map((x) => x.variantId)) : null;
      // An arrangement in a vase goes into the vase a target already has standing loose (add only —
      // a replace makes the target match the source exactly anyway).
      const pool = mode === "add" ? looseVasesOn(u.ids) : [];
      for (const [tableId, { items, arranged }] of carriedDressing(doc, from, u)) {
        const wear = (has ? items.filter((it) => resolve(it.variantId)?.anchor === "table" || !has.has(it.variantId)) : items).filter(
          (it) => !pool.length || !intoLooseVase(it, it.variantId, pool, actions),
        );
        actions.push({ type: "wearItems", tableId, items: wear, arranged, mode, replaces: coverIds });
      }
    }
    const hung = hungOver(from);
    if (hung.length) actions.push(...hangCopies(hung, from.frame, to.map((unit) => ({ unit })), mode));
    // The chair is part of the table's design (EVE-140): "מחליפים" seats every target in the source's
    // chair, the default included; "מוסיפים" only a chair the source NAMES (lib/catalog/chairs.ts
    // patternChair — Ravid on PR #76's review).
    const source = doc.tables.find((t) => t.id === from.ids[0]);
    const chair = source ? patternChair(source, to.flatMap((u) => u.ids), mode, defaultChair() !== undefined) : null;
    if (chair) actions.push(chair);
    // …and so is the place setting (EVE-132): the chair's rule, "add" only onto a table without one —
    // the unit's setting as the sketch draws it (unitSetting), not only its first member's.
    const setting = source ? carrySetting({ setting: unitSetting(doc.tables, from.ids)?.setting }, to.flatMap((u) => u.ids), mode, doc.tables) : null;
    if (setting) actions.push(setting);
    batch(actions);
    const reseated = !!chair && doc.tables.some((t) => chair.ids.includes(t.id) && (t.chairVariantId ?? null) !== chair.variantId);
    // How many units the set went onto ("add" skips a table with a set of its own), for the hint.
    const setOn = setting ? to.filter((u) => u.ids.some((id) => setting.ids.includes(id))).length : 0;
    return { count: to.length, setOn, ...(reseated && source ? { chair: chairNameOf(source) ?? "כיסא ברירת המחדל" } : {}) };
  };

  /** A table's whole dressing onto the units a pattern picked — the source being the table's whole
   *  block — or, inside its block, onto the block's other tables, each its own. */
  const applyDressingFrom = (fromTableId: string, groups: PatternGroup[], mode: "add" | "replace", inBlock: boolean) => {
    const fromTable = doc.tables.find((t) => t.id === fromTableId);
    const from = fromTable ? (inBlock ? soloUnit(fromTable) : unitOf(units, fromTableId)) : undefined;
    if (!from) return;
    // A source with a set and nothing else, on "מוסיפים" (EVE-183): the set went only where there was
    // none, so the hint says how many got it rather than "applied" to them all.
    const worn = unitSetting(doc.tables, from.ids)?.setting;
    const carried = { onTable: doc.placements.filter((p) => p.layer === "table" && !!p.tableId && from.ids.includes(p.tableId)).length, hung: hungOver(from).length, setting: worn ? settingNameOf(worn) : undefined };
    const { count: n, chair, setOn } = applyUnitDressing(from, targetUnits(groups.flatMap((g) => g.keys), inBlock), mode);
    if (n > 0) showHint(mode === "add" && setOnly(carried) ? setOnlyHint(setOn, n, chair) : dressedHint(n, mode, chair));
  };

  // ── עיצובי שולחן: the catalog's TABLE SETS (lib/catalog/composition.ts isTableSet) ─────────────
  // They were a studio setting of their own (studio_settings.table_designs, adopted into the catalog
  // by lib/catalog/actions.ts) beside the catalog's table sets; one thing now, saved from the panel or
  // from a selection, worn from the panel or dragged off the rail.
  const tableSets = useMemo(() => catalog.filter((p) => !p.archived && !!p.composition && isTableSet(p.composition)), [catalog]);

  /** Everything on a table — or on every table of its block — and what hangs over it, saved under a
   *  name as a table set: ONE cloth, each item where it stands in the unit's own frame, and the unit's
   *  size (Composition.frame), so it is worn by relative spot on any table or block. */
  const saveDesign = async (tableId: string, name: string) => {
    const unit = unitOf(units, tableId);
    if (!unit) return;
    const frameTable = { position: unit.frame.position, rotation: unit.frame.rotation ?? 0, mirrored: unit.frame.mirrored };
    const placements: Placement[] = [];
    const keep = (p: Placement, position: DocPoint, rotation = p.rotation) => {
      const { id: _i, tableId: _t, over: _o, groupId: _g, order: _r, ...rest } = p;
      void _i; void _t; void _o; void _g; void _r;
      placements.push({ ...rest, id: uid(), position: { x: Math.round(position.x), y: Math.round(position.y) }, rotation });
    };
    const firstCover = unit.ids.map((id) => coverOf(doc, id)).find((c) => !!c);
    if (firstCover) keep(firstCover, { x: 0, y: 0 });
    for (const id of unit.ids) {
      const t = doc.tables.find((x) => x.id === id);
      if (!t) continue;
      // A spread is saved ONCE, as the spread it is (EVE-210): worn again, it lays itself anew.
      for (const sp of onePerPlacement(spotsOn(t))) keep(sp.p, toTableFrame(frameTable, sp.copy ? t.position : sp.at));
    }
    // What hangs over it, by its place and facing in the same frame — hangCopies carries it back out.
    for (const p of hungOver(unit)) keep(p, toTableFrame(frameTable, p.position), p.rotation - (unit.frame.rotation ?? 0));
    // …and the place setting it wore (EVE-132) — a table dressed with a setting alone is a design too.
    const setting = unitSetting(doc.tables, unit.ids)?.setting;
    if (!placements.some((p) => p.layer === "table") && !setting?.pieces.length) return;
    const arranged = unit.ids.some((id) => doc.tables.find((x) => x.id === id)?.arranged);
    const lone = !isBlock(unit) ? doc.tables.find((x) => x.id === unit.ids[0]) : undefined;
    const round = !!lone && ["circle", "ellipse"].includes(tableFootprint(lone).kind);
    const frame = { widthMm: Math.round(unit.frame.widthMm), depthMm: Math.round(unit.frame.depthMm), ...(round ? { round: true } : {}) };
    // The chair the table sat in, when it named one — worn "במקום", the design brings it along.
    const chairVariantId = doc.tables.find((x) => x.id === unit.ids[0])?.chairVariantId;
    const product: Product = {
      id: uid(),
      name,
      styleTags: [],
      ...compositeShell(frame.widthMm, frame.depthMm),
      layer: "table",
      composition: { tables: [], placements, groups: [], frame, ...(arranged ? { arranged: true } : {}), ...(chairVariantId ? { chairVariantId } : {}), ...(setting ? { setting } : {}) },
    };
    if (await saveProduct(product)) showHint(`״${name}״ נשמר בקטלוג - מלבישים בו כל שולחן מכאן, או גוררים אותו מהקטלוג`);
    else showHint("השמירה בקטלוג נכשלה - נסו שוב");
  };

  /** A table set onto a table — the whole block, for a grouped one. A set saved off a whole table
   *  (`frame`) lands spot for spot at the same RELATIVE places, so it fits a round as well as the head
   *  table it was dressed on; a set of a few pieces keeps its own size, about the table's middle.
   *  "replace" makes the table exactly the set (what hangs over it too, when the set hangs anything);
   *  "add" gives it what it lacks — its cloth recoloured, never a second one. One history entry. */
  const wearSet = (product: Product, tableId: string, mode: WearMode): boolean => {
    const set = product.composition;
    const unit = unitOf(units, tableId);
    if (!set || !unit) return false;
    const from: OverFrame = {
      position: { x: 0, y: 0 },
      rotation: 0,
      widthMm: set.frame?.widthMm ?? unit.frame.widthMm,
      depthMm: set.frame?.depthMm ?? unit.frame.depthMm,
    };
    const per = new Map<string, Omit<Placement, "id" | "tableId">[]>(unit.ids.map((id) => [id, []]));
    const hung: Placement[] = [];
    for (const part of set.placements) {
      if (part.layer === "ceiling") {
        hung.push(part);
        continue;
      }
      const { id: _i, tableId: _t, over: _o, groupId: _g, order: _r, ...rest } = part;
      void _i; void _t; void _o; void _g; void _r;
      const worn: Omit<Placement, "id" | "tableId"> = { ...rest, layer: "table" };
      if (resolve(part.variantId)?.anchor === "table") {
        for (const id of unit.ids) per.get(id)!.push({ ...worn, position: { x: 0, y: 0 } });
        continue;
      }
      const landed = landOn(doc, from, unit, part.position, chipBox({ ...worn, id: "_" }));
      if (landed) per.get(landed.table.id)?.push({ ...worn, position: landed.local });
    }
    // A set of pieces stands where it was put; a whole table's design as that table did.
    const arranged = set.frame ? !!set.arranged : true;
    const actions: Action[] = [...per].map(([id, items]): Action => ({ type: "wearItems", tableId: id, items, arranged, mode, replaces: coverIds }));
    if (hung.length) actions.push(...hangCopies(hung, from, [{ unit }], mode));
    // A design that names its chair seats the unit in it when worn in place of what was there.
    if (set.chairVariantId) {
      const chair = carryChair({ chairVariantId: set.chairVariantId }, unit.ids, mode);
      if (chair) actions.push(chair);
    }
    // …and its place setting, cleaned on the way in (a catalog row is read, not trusted).
    const setting = cleanSetting(set.setting);
    if (setting) {
      const carried = carrySetting({ setting }, unit.ids, mode, doc.tables);
      if (carried) actions.push(carried);
    }
    batch(actions);
    showHint(
      mode === "replace"
        ? `${isBlock(unit) ? "הבלוק הולבש" : "השולחן הולבש"} ב״${product.name}״ - להחלה על שולחנות נוספים: ״דפוס״`
        : `״${product.name}״ נוסף ל${isBlock(unit) ? "בלוק" : "שולחן"} - להחלה על שולחנות נוספים: ״דפוס״`,
    );
    return true;
  };

  const renderDesigns = (tableId: string) => {
    const unit = unitOf(units, tableId);
    return (
      <TableDesignsPanel
        sets={tableSets}
        canSave={!!unit && (doc.placements.some((p) => p.layer === "table" && !!p.tableId && unit.ids.includes(p.tableId)) || !!unitSetting(doc.tables, unit.ids))}
        onSave={canCatalog ? (name) => void saveDesign(tableId, name) : undefined}
        onApply={(id, mode) => {
          const set = tableSets.find((x) => x.id === id);
          if (set) wearSet(set, tableId, mode);
        }}
        onDelete={
          canCatalog
            ? (id) => {
                const name = tableSets.find((x) => x.id === id)?.name ?? "העיצוב";
                void removeCatalogRow(id)
                  .then(() => showHint(`״${name}״ נמחק מהקטלוג`))
                  .catch(() => showHint("המחיקה נכשלה - נסו שוב"));
              }
            : undefined
        }
      />
    );
  };

  /** The דפוס dialog (EVE-148) — ONE window behind every "apply to other tables": a table's whole
   *  design, its chair, its place setting, one item. The entries only open it (a button where the
   *  inline picker used to sit). Which tables is the dialog's question, on its map. */
  const openApply = (kind: ApplyWhat["kind"], sourceId: string, placementId?: string, asBlock = false) => setApplyDialog({ kind, sourceId, placementId, asBlock });

  /** The button bound to a source table — and to one item on it, when that is what is being applied
   *  rather than the whole table. `asBlock`: the source is the WHOLE block (its bar) rather than one
   *  table of it, so "שאר הבלוק" is not offered. */
  const renderPattern = (sourceTableId: string, placementId?: string, asBlock = false) => (
    <ApplyTablesButton label={applyButtonLabel(placementId ? "item" : "table")} onOpen={() => openApply(placementId ? "item" : "table", sourceTableId, placementId, asBlock)} />
  );

  /** The same for the CHAIR alone (the ישיבה group): this table's chair — the default included — onto
   *  every table the pattern picks, a block whole. In both passes: a chair is the hall's as much as the
   *  design's. `asBlock` as renderPattern's: the block's own bar, so no "שאר הבלוק". */
  const renderChairPattern = (sourceTableId: string, asBlock = false) => (
    <ApplyTablesButton label={applyButtonLabel("chair")} onOpen={() => openApply("chair", sourceTableId, undefined, asBlock)} />
  );

  // The set tiles' drawings (EVE-147): the studio's sets and the presets laid with its rows, ONCE per
  // catalog — a drag frame re-renders the panel, and a fresh setting per tile would redraw every one.
  // The presets also NAME a table's setting worn as laid (settingName, EVE-166), so this stands
  // above the דפוס dialog's applyWhat, which reads it while rendering.
  const setTileSources = useMemo(() => {
    const sets = catalog.filter((c) => !c.archived && c.category === "place-settings" && c.appearance?.setting?.pieces.length);
    let i = 0;
    const previewId = () => `preview-${i++}`;
    const presets = SETTING_PRESETS.map((kind) => ({ kind, laid: laidPreset(kind, catalog, previewId, defaultVariantId) })).filter((p) => p.laid.pieces.length);
    return { sets, presets };
  }, [catalog]);
  /** A setting as the דפוס dialog names it: its saved set's row, the preset it is laid as, or "מותאם". */
  const settingNameOf = (setting: PlaceSetting) => settingName(setting, (id) => catalog.find((c) => c.id === id)?.name, setTileSources.presets);

  /** What the open dialog applies, read from the document NOW — never a name kept from when it opened. */
  const applyWhat = (d: ApplyDialogState): ApplyWhat | null => {
    const source = doc.tables.find((t) => t.id === d.sourceId);
    if (!source) return null;
    const unit = unitOf(units, d.sourceId);
    if (d.kind === "item") {
      const p = d.placementId ? doc.placements.find((x) => x.id === d.placementId) : undefined;
      if (!p) return null;
      const r = resolve(p.variantId);
      const shades = shadesOf(p.variantId);
      const shade = shades.find((sh) => sh.id === p.variantId)?.name;
      return { kind: "item", name: `${r?.product.name ?? "הפריט"}${shade && shades.length > 1 ? ` · ${shade}` : ""}`, variantId: p.variantId, shades };
    }
    if (d.kind === "chair") return { kind: "chair", name: chairNameOf(source) ?? "כיסא ברירת המחדל" };
    const setting = unit ? unitSetting(doc.tables, unit.ids)?.setting : undefined;
    if (d.kind === "setting") return setting ? { kind: "setting", name: settingNameOf(setting), pieces: setting.pieces.length } : null;
    // A whole table: what stands on it and hangs over it, by name; the chair and the set — each read
    // as the apply reads it (applyUnitDressing): from the whole unit and its FIRST table, or, "שאר
    // הבלוק" (inBlock), from the source table alone.
    return {
      kind: "table",
      travels: (mode, inBlock) => {
        const ids = inBlock ? [d.sourceId] : (unit?.ids ?? [d.sourceId]);
        const onTable = doc.placements.filter((x) => x.layer === "table" && !!x.tableId && ids.includes(x.tableId));
        const hung = doc.placements.filter((x) => x.layer === "ceiling" && !!x.over && ids.includes(x.over));
        const names = [...new Set([...onTable, ...hung].map((x) => resolve(x.variantId)?.product.name).filter((n): n is string => !!n))];
        const items = names.length === 0 ? undefined : names.length <= 3 ? names.join(", ") : `${names.slice(0, 2).join(", ")} ועוד ${names.length - 2}`;
        const chairSource = doc.tables.find((t) => t.id === ids[0]) ?? source;
        const chair = chairTravels(chairSource, mode, defaultChair() !== undefined) ? (chairNameOf(chairSource) ?? "כיסא ברירת המחדל") : undefined;
        const worn = unitSetting(doc.tables, ids)?.setting;
        return { items, chair, setting: worn ? settingNameOf(worn) : undefined, onTable: onTable.length, hung: hung.length };
      },
      // The picked targets, by unit (lib/studio/table-apply.ts applyNotice): how many have items on
      // their tops, and how many wear a set, so the footer warns only of what a target would lose.
      held: (keys, inBlock) => {
        const dressed = new Set(doc.placements.filter((x) => x.layer === "table" && !!x.tableId).map((x) => x.tableId));
        const to = targetUnits(keys, inBlock);
        return { withItems: to.filter((u) => u.ids.some((id) => dressed.has(id))).length, withSets: to.filter((u) => !!unitSetting(doc.tables, u.ids)).length };
      },
    };
  };

  /** A unit's place setting alone onto the units a pattern picked (EVE-148) — the chair's rule
   *  (carrySetting): "replace" makes them wear it, "add" gives it only to a table without one. Never
   *  onto the source's own unit. Nothing to do says so and writes nothing. */
  const applySettingTo = (sourceTableId: string, groups: PatternGroup[], mode: "add" | "replace", inBlock: boolean) => {
    const fromTable = doc.tables.find((t) => t.id === sourceTableId);
    const from = fromTable ? (inBlock ? soloUnit(fromTable) : unitOf(units, sourceTableId)) : undefined;
    const setting = from ? unitSetting(doc.tables, from.ids)?.setting : undefined;
    if (!from || !setting) return;
    const to = targetUnits(groups.flatMap((g) => g.keys), inBlock).filter((u) => !u.ids.some((id) => from.ids.includes(id)));
    const action = carrySetting({ setting }, to.flatMap((u) => u.ids), mode, doc.tables);
    if (!action) {
      showHint("לכל השולחנות האלה כבר יש סט");
      return;
    }
    act(action);
    showHint(`הסט הוחל על ${tablesWord(to.filter((u) => u.ids.some((id) => action.ids.includes(id))).length)}`);
  };

  /** The apply behind the dialog, per kind — each one `batch`/`act`, so one undo entry. */
  const applyFromDialog = (d: ApplyDialogState, groups: PatternGroup[], mode: "add" | "replace", inBlock: boolean) => {
    if (d.kind === "item") {
      if (d.placementId) applyItemTo(d.placementId, groups, inBlock);
      return;
    }
    if (d.kind === "table") {
      applyDressingFrom(d.sourceId, groups, mode, inBlock);
      return;
    }
    if (d.kind === "setting") {
      applySettingTo(d.sourceId, groups, mode, inBlock);
      return;
    }
    if (d.kind === "chair") {
      const source = doc.tables.find((t) => t.id === d.sourceId);
      if (!source) return;
      const ids = targetUnits(groups.flatMap((g) => g.keys), inBlock)
        .flatMap((u) => u.ids)
        .filter((id) => id !== d.sourceId);
      const chair = carryChair(source, [...new Set(ids)], "replace");
      if (!chair) return;
      act(chair);
      showHint(`הכיסא הוחל על ${tablesWord(chair.ids.length)}`);
    }
  };

  // The subject left the plan while the dialog was open (a delete or an undo that reached the plan, a
  // change from elsewhere): the dialog is not drawn without it, and its state goes too — kept, it
  // would open again by itself when the subject came back (PR #107 review). The button that opened it
  // went with the subject, so the focus is handed to the plan rather than left on <body>.
  const applyNow = applyDialog ? applyWhat(applyDialog) : null;
  const applyGone = applyDialog !== null && applyNow === null;
  useEffect(() => {
    if (!applyGone) return;
    setApplyDialog(null);
    if (!document.activeElement || document.activeElement === document.body) columnRef.current?.querySelector<SVGSVGElement>('svg[tabindex="-1"]')?.focus();
  }, [applyGone]);

  // "על כל השולחנות" — the whole room in one cloth, whatever each table's type. `replaces` is every
  // cloth in the catalog, so a table already dressed — in another shade or in another cloth
  // altogether — is recoloured rather than given a second one: a table wears one.
  const spreadCloth = (placementId: string) => {
    const p = doc.placements.find((x) => x.id === placementId);
    if (!p) return;
    act({
      type: "applyToTables",
      tableIds: doc.tables.map((t) => t.id),
      placement: { variantId: p.variantId, layer: "table", quantity: p.quantity, position: { x: 0, y: 0 }, rotation: 0, scale: 1 },
      replaces: coverIds,
    });
    showHint(`${resolve(p.variantId)?.product.name ?? "המפה"} הוחלה על כל השולחנות`);
  };

  /** The design the clipboard holds a table (or a whole block) of — the source of "החל על הנבחרים" —
   *  or null when it holds none: no tables, tables from another event, or a table with nothing on it. */
  const copiedDesign = (() => {
    const clip = heldClip();
    if (clip.tables.length === 0) return null;
    const live = clip.tables.map((t) => doc.tables.find((x) => x.id === t.id));
    if (live.some((t) => !t)) return null;
    const first = live[0]!;
    const unit = unitOf(units, first.id);
    // The clip is exactly one unit — a lone table, or a block copied whole — or one table of a block.
    const from = unit && unit.ids.length === clip.tables.length && unit.ids.every((id) => clip.tables.some((t) => t.id === id)) ? unit : clip.tables.length === 1 ? soloUnit(first) : null;
    if (!from) return null;
    const dressed = doc.placements.some((p) => (p.layer === "table" && !!p.tableId && from.ids.includes(p.tableId)) || (p.layer === "ceiling" && !!p.over && from.ids.includes(p.over)));
    return dressed ? from : null;
  })();
  /** The units the copied design would land on: the selected tables', the source's own left out. */
  const copyTargets = copiedDesign
    ? [...new Set(docRefs(selected).filter((r) => r.kind === "table").map((r) => unitOf(units, r.id)).filter((u): u is DressUnit => !!u && !u.ids.some((id) => copiedDesign.ids.includes(id))).map((u) => u.key))]
    : [];

  /** "החל את עיצוב השולחן הזה" — the clipboard's copied table (or block), worn by every other table
   *  (or block) now selected. */
  const copyDressingToSelection = (mode: "add" | "replace") => {
    if (!copiedDesign || copyTargets.length === 0) return;
    const { count: n, chair } = applyUnitDressing(copiedDesign, targetUnits(copyTargets, false), mode);
    if (n > 0) showHint(dressedHint(n, mode, chair));
  };

  // --- swapping for another catalog row ------------------------------------------------------------
  // "Rounds instead of the 180×90s", "the gold candlesticks instead of the silver ones". The thing on
  // the plan stays — its id, place, number, group, dressing — and only which row of the catalog it is
  // changes, so nothing has to be put back where it was. Offered over whatever is selected (one, a
  // block, a rubber-band) and, in the picker, over every one on the plan that is the same row.
  //
  // Only rows this pass's rail offers: the meeting's design pass does not swap the furniture.
  const swapPanel = useMemo((): SwapPanel | null => {
    const refs = docRefs(selected);
    if (refs.length === 0) return null;
    const allowed = new Set(railCategories.map((c) => c.id));
    const live = catalog.filter((p) => !p.archived && allowed.has(p.category));
    const one = <T,>(xs: T[]) => (xs.every((x) => x === xs[0]) ? xs[0] : null);

    // Tables lead: a block of tables with a decoration grouped into it is still a block of tables.
    const tables = doc.tables.filter((t) => refs.some((r) => r.kind === "table" && r.id === t.id));
    if (tables.length > 0) {
      const options = live.filter((p) => p.category === "tables");
      const current = one(tables.map(tableKind));
      if (options.every((p) => p.id === current)) return null;
      return { kind: "tables", count: tables.length, current, similar: current ? doc.tables.filter((t) => tableKind(t) === current).length : 0, options };
    }

    // Design items: every one of them swappable, and all of one class (see swapClass).
    const items = refs.map((r) => doc.placements.find((p) => p.id === r.id));
    const products = items.map((p) => (p && !p.stage ? resolve(p.variantId)?.product : undefined));
    if (products.some((p) => !p || unswappable(p))) return null;
    // A BARE ROD's list is the curtains it can carry: picking one hangs it on the rod, the rod kept
    // (setPlacementVariant keeps the rail — QA CR-3, §3(b)). Its own class (a fixed wall row) matches
    // no curtain (a stretch one).
    if (products.every((p) => isRodRow(p!))) {
      const curtains = live.filter((p) => {
        const cat = CATEGORY_BY_ID[p.category];
        return !unswappable(p) && cat?.anchor === "wall" && !isRodRow(p) && !isLedStrip(p) && !isCeilingClothCategory(p.category) && (!cat.rails || cat.rails.includes("rod"));
      });
      return curtains.length ? { kind: "items", count: items.length, current: products[0]!.id, similar: 0, options: curtains, label: "תליית וילון על המוט" } : null;
    }
    const cls = one(products.map((p) => swapClass(p!)));
    // A FLOWER AREA is filled with a mix and nothing else is (EVE-211): a mix is an amount per m².
    const areas = one(items.map((p) => !!p?.flowerArea));
    if (!cls || areas === null) return null;
    const current = one(products.map((p) => p!.id));
    const options = live.filter((p) => (areas ? isAreaMix(p) : !unswappable(p) && swapClass(p) === cls && (!isAreaMix(p) || p.id === current)));
    if (options.every((p) => p.id === current)) return null;
    const similar = current ? doc.placements.filter((p) => !p.stage && resolve(p.variantId)?.product.id === current).length : 0;
    return { kind: "items", count: items.length, current, similar, options, ...(areas ? { areas } : {}) };
  }, [selected, doc, catalog, railCategories, docRefs]);

  /** Tables to another row. A block swapped whole is re-closed about its middle (refitBlock), so a run
   *  of tables pushed end to end stays end to end at the new length; anything else keeps its centre. */
  const retypeTables = (ids: string[], product: Product) => {
    const fields = tableFields(product);
    const to = footprintBounds(sizedFootprint(product));
    const tables = doc.tables.filter((t) => ids.includes(t.id));
    const blocks = new Map<string, DesignTable[]>();
    for (const t of tables) if (t.groupId) blocks.set(t.groupId, [...(blocks.get(t.groupId) ?? []), t]);
    const at = new Map<string, DocPoint>();
    for (const [groupId, members] of blocks) {
      // Half a block swapped has no one scale to re-close it by — its tables keep their centres.
      if (doc.tables.filter((t) => t.groupId === groupId).length !== members.length) continue;
      const fit = refitBlock(
        members.map((t) => ({ id: t.id, position: t.position, rotation: t.rotation, from: footprintBounds(tableFootprint(t)), to })),
      );
      fit?.forEach((position, id) => at.set(id, position));
    }
    batch(tables.map((t) => ({ type: "retypeTable" as const, id: t.id, table: fields, ...(at.has(t.id) ? { position: at.get(t.id) } : {}) })));
    showHint(tables.length === 1 ? `השולחן הוחלף ל${product.name}` : `${tables.length} שולחנות הוחלפו ל${product.name}`);
  };

  /** Design items to another row. The shade goes back to the new row's first: the old one's colours
   *  are not the new one's. A size typed for the old row goes too — unless both are stretched to the
   *  plan (a rug for a rug), where the size is the room's and not the product's — and so does a
   *  height typed for it (EVE-177): it was that row's copy's. */
  const replaceItems = (ids: string[], product: Product) => {
    const variantId = defaultVariantId(product);
    const keepSize = CATEGORY_BY_ID[product.category]?.sizing === "stretch";
    const items = doc.placements.filter((p) => ids.includes(p.id) && !p.stage);
    // A STANDALONE BANQUETTE (QA BQ-8): one swapped for another keeps the length it was stretched to;
    // one swapped for anything else lets go of its banquette spec — its number with it, never held
    // hidden; and anything swapped INTO a banquette gets what a drop gets — the next number, and
    // table depth when its row is shallower.
    const toBench = product.category === "stage-benches";
    const box = catalogBox(product);
    let nextBench = nextNumber();
    batch(
      items.flatMap((p): Action[] => {
        // A flower area's size, height and hang height are the room's, not the old mix's.
        if (p.flowerArea) return isAreaMix(product) ? [{ type: "setPlacementVariant", id: p.id, variantId }] : [];
        const wasBench = !!benchOf(p);
        // BOTH stretched: a chair typed 60×60 and swapped into a rug had a typed size, not the room's.
        const roomSize = keepSize && resolve(p.variantId)?.sizing === "stretch";
        return [
          { type: "setPlacementVariant", id: p.id, variantId },
          ...(p.sizeMm && !roomSize && !(wasBench && toBench) ? [{ type: "resizePlacement" as const, id: p.id, sizeMm: null }] : []),
          ...(p.heightMm !== undefined ? [{ type: "setPlacementHeight" as const, id: p.id, heightMm: null }] : []),
          ...(wasBench && !toBench && p.bench ? [{ type: "setPlacementBench" as const, id: p.id, bench: null }] : []),
          ...(!wasBench && toBench ? [{ type: "setPlacementBench" as const, id: p.id, bench: { number: nextBench++ } }] : []),
          ...(!wasBench && toBench && box.depthMm < BENCH_TABLE_DEPTH_MM ? [{ type: "resizePlacement" as const, id: p.id, sizeMm: { widthMm: box.widthMm, depthMm: BENCH_TABLE_DEPTH_MM } }] : []),
          // A block of chairs swapped for another chair stays a block; swapped for anything else it is
          // one of that thing — not twenty-five sofas (lib/design-document/chair-rows.ts).
          ...(p.rows && product.category !== "chairs" ? [{ type: "setChairRows" as const, id: p.id, rows: null }] : []),
        ];
      }),
    );
    showHint(items.length === 1 ? `הוחלף ל${product.name}` : `${items.length} ${items.every((p) => p.flowerArea) ? "אזורים" : "פריטים"} הוחלפו ל${product.name}`);
  };

  const swapSelection = (productId: string, all: boolean) => {
    const product = productById(productId);
    if (!product || !swapPanel) return;
    const refs = docRefs(selected);
    const everyLike = all && swapPanel.current;
    if (swapPanel.kind === "tables") {
      retypeTables(
        everyLike ? doc.tables.filter((t) => tableKind(t) === swapPanel.current).map((t) => t.id) : refs.filter((r) => r.kind === "table").map((r) => r.id),
        product,
      );
    } else {
      replaceItems(
        everyLike
          ? doc.placements.filter((p) => !p.stage && resolve(p.variantId)?.product.id === swapPanel.current).map((p) => p.id)
          : refs.map((r) => r.id),
        product,
      );
    }
  };

  /** The cloths a table's own cloth can be swapped for — offered in its cloth panel, since a cloth is
   *  the table's surface and is never selected on its own. */
  const clothOptions = useMemo(
    () => catalog.filter((p) => !p.archived && p.category === "tablecloths" && !isRunner(p)).map((p) => ({ value: p.id, label: p.name })),
    [catalog],
  );

  // Keyboard: undo/redo + delete (ignored while typing in a field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A key pressed inside a dialog over the plan (the rail's product form, a confirm) belongs to
      // the dialog, even when focus is on a button there rather than in a field: Backspace with the
      // category picker focused must not delete the table selected behind the form. So does one
      // pressed with a modal dialog open and the focus fallen to <body> (keyIsDialogs, EVE-166).
      const typing = isTypingTarget() || keyIsDialogs(e);
      const mod = e.ctrlKey || e.metaKey;
      // isShortcut, not e.key: on a Hebrew layout Ctrl+C arrives as "ב" and every one of these
      // stops working the moment the designer switches layout to type a client's name.
      // Every one of these stands down while a field has focus. Undo especially: correcting a table
      // number and pressing Ctrl+Z has to take back the digit, not the whole plan — the field owns
      // its own undo stack and the browser is already about to use it.
      // The fill tool's picked deck takes its keys first (deckKey) — the arrows, R, Ctrl+D, Delete.
      if (e.key === "Escape" && escapeLeavesField(e)) {
        // Field-first: with a field focused, Escape leaves the field and nothing behind it.
        return;
      }
      if (!typing && deckKey(e)) {
        e.preventDefault();
      } else if (mod && !typing && isShortcut(e, "z")) {
        e.preventDefault();
        if (e.shiftKey) redoStep();
        else undoStep();
      } else if (mod && !typing && isShortcut(e, "y")) {
        e.preventDefault();
        redoStep();
      } else if (mod && !typing && (isShortcut(e, "c") || isShortcut(e, "x"))) {
        // Text the designer highlighted somewhere on the page is what Ctrl+C means there, and the
        // browser is already about to do the right thing with it. The plan waits its turn.
        if (hasTextSelection()) return;
        e.preventDefault();
        // A stair or banquette picked out on a stage: THAT item, never the stage under it (QA EI-3).
        if (activeEdge) {
          if (isShortcut(e, "c")) copyEdge();
          else cutEdge();
        } else if (isShortcut(e, "c")) copy();
        else cut();
      } else if (mod && !typing && isShortcut(e, "v")) {
        e.preventDefault();
        if (asking.current?.cut || !pasteEdge()) paste();
      } else if (mod && !typing && !e.shiftKey && !e.altKey && isShortcut(e, "d")) {
        // The quick bar's copy button, on the keyboard (after deckKey, so a picked deck in the
        // fill tool still takes its own Ctrl+D). The browser would bookmark the page. Not with stairs,
        // a banquette or a barrier picked out on a stage: its bar has no copy, and the selection
        // under it is the whole stage — Ctrl+D there doubled the stage (Delete takes the item first
        // for the same reason).
        e.preventDefault();
        if (activeEdge) duplicateEdge();
        else if (docRefs(selected).length > 0) duplicate();
      } else if (mod && !typing && isShortcut(e, "g")) {
        e.preventDefault();
        if (e.shiftKey) ungroupAny();
        else groupAny();
      } else if (mod && e.shiftKey && !typing && e.code === "KeyL" && docRefs(selected).length > 0) {
        // Lock / unlock the selected tables and items — Figma's own chord, and /halls'. e.code: a
        // Hebrew layout types "ך".
        e.preventDefault();
        toggleLock();
      } else if (mod && !typing && isShortcut(e, "a")) {
        if (hasTextSelection()) return;
        e.preventDefault();
        selectAll();
      } else if (mod && !typing && (e.code === "BracketRight" || e.code === "BracketLeft")) {
        // Physical keys, so they are the same two keys on a Hebrew layout (where ] and [ print ך
        // and ף) — the reason every shortcut here reads e.code first (lib/keyboard.ts).
        e.preventDefault();
        restack(e.code === "BracketRight" ? "front" : "back");
      } else if (!typing && (e.key === "Delete" || e.key === "Backspace")) {
        e.preventDefault();
        // Stairs, a banquette, a barrier picked out on a stage: Delete takes THAT, not the stage it
        // stands on (the stage stays selected underneath, which is why this is asked first).
        if (activeEdge) {
          removeStair(activeEdge);
          setActiveEdge(null);
        } else if (settingPiece) {
          // A picked setting piece: THAT piece, at every place — the table stays.
          act({ type: "setTableSetting", ids: settingPiece.unit.ids, setting: removePiece(settingPiece.setting, settingPiece.pieceId) });
          setSettingPick(null);
        } else deleteSelection();
      } else if (!typing && !mod && !e.defaultPrevented && settingPiece && !arrowsOwnedByControl(e.target as Element | null) && arrowDelta(e)) {
        // A picked setting piece steps a tenth of what a table does (1 cm, Shift 5 cm, Alt 1 mm), on
        // the screen's axes read in the frame of the place it was picked at — at every place.
        e.preventDefault();
        const d = arrowDelta(e)!;
        const places = unitPlaces(doc, settingPiece.unit);
        const frame = places[settingPiece.place] ?? places[0];
        if (frame) {
          const step = seatDelta(frame, { x: d.dx / 10, y: d.dy / 10 });
          act({ type: "setTableSetting", ids: settingPiece.unit.ids, setting: movePiece(settingPiece.setting, settingPiece.pieceId, step.x, step.y) });
        }
      } else if (!typing && !mod && !e.defaultPrevented && e.key.startsWith("Arrow") && nudgeDressing(e.key, e.shiftKey)) {
        e.preventDefault();
      } else if (!typing && !mod && !e.defaultPrevented && !dressing && !stageFill && !activeEdge && !arrowsOwnedByControl(e.target as Element | null) && arrowDelta(e)) {
        // (Not while one stair or banquette is picked out — Delete and the clipboard act on THAT item
        // there, and an arrow that moved the whole stage under it would be the wrong thing.)
        // The arrows step WHAT IS SELECTED wherever the keyboard focus is — after a band, Ctrl+A, a
        // pick in the list or a click in the panel, not only while one table's <g> holds the focus
        // (a focused node steps itself and says so with preventDefault, so this does not run twice).
        // preventDefault on every arrow we take, which also keeps Alt+← from going Back.
        const d = arrowDelta(e)!;
        if (canvasNudge.current?.(d.dx, d.dy)) e.preventDefault();
      } else if (!typing && e.key === "Escape" && !e.defaultPrevented) {
        // (Not when the canvas already spent this Escape putting its tape measure away, or ending
        // the area being drawn — both take it in the capture phase.)
        // One step back at a time: a tool first (the fill tool with its area already drawn), then
        // the edge item, then the selection, then — with nothing left selected — the zone eye and
        // the active layer, which are what keep the empty-selection bar on screen.
        if (settingPiece) setSettingPick(null);
        else if (stageFill?.phase === "pick") {
          // A picked deck first; the tool itself on the next Escape.
          if (stageFill.picked) pickDeck(null);
          else setStageFill(null);
        } else if (dressing) setDressing(null);
        else if (activeEdge) setActiveEdge(null);
        // One stage picked out of its group goes back to the group first (see pick).
        else if (backToGroup) backToGroup();
        else if (selected.length > 0) setSelected([]);
        else {
          setZoneFocus(null);
          setActiveLayer(null);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [deleteSelection, copy, cut, paste, duplicate, groupAny, ungroupAny, selectAll, restack, selected, docRefs, toggleLock, activeEdge, removeStair, stageFill, deckKey, pickDeck, dressing, nudgeDressing, backToGroup, copyEdge, cutEdge, duplicateEdge, pasteEdge, settingPiece, act, undoStep, redoStep, doc]);

  // --- the right-click menu ------------------------------------------------------------------------
  // The same verbs the bar offers, where the pointer already is. The menu is built the instant the
  // button goes down, before React has re-rendered with whatever the canvas just selected under it
  // — so each row reaches for the LATEST handlers through a ref rather than closing over this
  // render's, which would act on the selection as it was a click ago.
  const latest = useRef({ restack, duplicate, deleteSelection, groupSelection: groupAny, ungroup: ungroupAny, align: alignPanel, compose: composeFromSelection, lock: lockPanel, paste });
  latest.current = { restack, duplicate, deleteSelection, groupSelection: groupAny, ungroup: ungroupAny, align: alignPanel, compose: composeFromSelection, lock: lockPanel, paste };
  /** A right-click on nothing of the sketch's: paste, while the clip holds something. There is no
   *  header any more and no document ⋯ (the user's note 1) — so besides Ctrl+V this is where a paste
   *  lives: it happens with nothing selected, so it cannot be a verb on any selection's bar. The clip
   *  is a module variable, read the instant the menu opens. */
  const floorMenu = useCallback(
    (): ContextMenuItem[] => (clipCount(heldClip()) > 0 ? [{ label: "הדבקה · Ctrl+V", icon: ClipboardPaste, onSelect: () => latest.current.paste() }] : []),
    [],
  );
  const contextItems = useCallback(
    (refs: SelectionRef[]): ContextMenuItem[] => {
      const own = docRefs(refs);
      const stackable = stackRefs(refs).length > 0;
      return [
        ...(stackable
          ? [
              { label: "לחזית", icon: BringToFront, onSelect: () => latest.current.restack("front") },
              { label: "לאחור", icon: SendToBack, onSelect: () => latest.current.restack("back") },
            ]
          : []),
        ...(own.length > 0 ? [{ label: "שכפול", icon: Copy, onSelect: () => latest.current.duplicate() }] : []),
        // A selection that IS one group is taken apart, not grouped into itself again — and one placed
        // composite is broken into its parts (lib/design-document/composites.ts).
        ...(own.length === refs.length && soleCompositeId(doc, own)
          ? [{ label: "פירוק למוצרים נפרדים", icon: Ungroup, onSelect: () => latest.current.ungroup() }]
          : own.length > 1 && own.length === refs.length && soleGroupId(doc, own)
          ? [{ label: "פירוק הקבוצה", icon: Ungroup, onSelect: () => latest.current.ungroup() }]
          : own.length > 1
            ? [{ label: "קיבוץ", icon: Group, onSelect: () => latest.current.groupSelection() }]
            : []),
        ...(own.length > 0 ? [{ label: "שמירה כפריט מורכב בקטלוג", icon: PackagePlus, onSelect: () => latest.current.compose() }] : []),
        // יישור, as the bar offers it — over the selection the menu was opened on, which is the
        // current one whenever more than one thing is in it (a right-click off the selection picks
        // the one thing under the pointer). Each row reaches for the latest panel when it is chosen.
        ...(refs.length > 1 && latest.current.align
          ? [
              {
                label: "יישור",
                icon: AlignCenterVertical,
                onSelect: () => {},
                children: alignItems(latest.current.align).map((it, i) => ({
                  label: it.label,
                  icon: it.icon,
                  onSelect: () => {
                    const now = latest.current.align;
                    if (now) alignItems(now)[i]?.onSelect();
                  },
                  // The row's preview too — the line it would align to, while the pointer is on it.
                  onHover: it.onHover
                    ? (h: boolean) => {
                        const now = latest.current.align;
                        if (now) alignItems(now)[i]?.onHover?.(h);
                      }
                    : undefined,
                })),
              },
            ]
          : []),
        // Pin in place / free — worded by what it would do to THIS selection, read when chosen.
        ...(own.length > 0 && latest.current.lock
          ? [
              {
                label: latest.current.lock.locked ? "שחרור הנעילה" : "נעילה במקום",
                icon: latest.current.lock.locked ? LockOpen : Lock,
                onSelect: () => latest.current.lock?.onToggle(),
              },
            ]
          : []),
        ...(own.length > 0 ? [{ label: "מחיקה", icon: Trash2, onSelect: () => latest.current.deleteSelection() }] : []),
      ];
    },
    [docRefs, stackRefs, doc],
  );

  // --- a carpet laid over a surface or a stage (lib/studio/cover.ts) -------------------------------
  // A venue surface takes no click in the sketch (it is the room), so the verb is where a POINT is
  // known: the right-click menu over a surface or a stage, and the stage bar's "…". Each lays one of
  // the studio's `rugs` rows over it, or opens the drawer on a fresh one ("שטיח מותאם…") — a one-off
  // unpriced row (spec DECIDE 6), laid over the same thing when it is saved.
  /** What a carpet would be laid over: the link it gets, what to call it, and a first size and place
   *  for a carpet the settle cannot lay yet. */
  type CoverAim = { cover: { stageId?: string; featureId?: string }; kind: "stage" | "surface"; name: string; at: DocPoint; box: { widthMm: number; depthMm: number } };
  // The studio's built-in שטיח (lib/catalog/built-in.ts) IS "שטיח מותאם…": laid to the thing it
  // covers, no new row per use. So it is not listed again among the rows; a studio from before the
  // kit (no built-in yet) keeps today's fresh row from the drawer.
  const kitRug = useMemo(() => builtInRug(catalog), [catalog]);
  // …and the dance floor among them: a floor laid over a surface or a stage the same way.
  const rugRows = useMemo(() => catalog.filter((p) => (p.category === "rugs" || p.category === "dance-floors") && !p.archived && p !== kitRug), [catalog, kitRug]);
  /** The carpet that "שטיח מותאם…" is making a row for — laid over this when the drawer saves. */
  const coverPending = useRef<CoverAim | null>(null);
  const layCarpet = useCallback(
    (aim: CoverAim, variantId: string) => {
      const id = uid();
      const fresh: Placement = { id, variantId, layer: "floor", quantity: 1, position: aim.at, rotation: 0, scale: 1, sizeMm: aim.box, cover: aim.cover };
      act({ type: "addPlacement", placement: layCover(fresh, doc, { structure: plan.structure, deckOf }) });
      landNew([{ kind: "placement", id }]);
      setSelected([{ kind: "placement", id }]);
    },
    [act, doc, plan.structure, landNew],
  );
  const customCarpet = useCallback(
    (aim: CoverAim) => {
      // The built-in rug, laid to the thing's size and outline (layCarpet → layCover) in its first
      // shade — the designer changes the shade on its bar, like any placed rug.
      if (kitRug) {
        layCarpet(aim, defaultVariantId(kitRug));
        return;
      }
      const rugs = CATEGORY_BY_ID.rugs;
      if (!rugs) return;
      // A made-to-size rug is a new catalog row: not crew's.
      if (!canCatalog) {
        showHint("רק בעלי העסק או המעצבים מוסיפים פריטים לקטלוג");
        return;
      }
      const blank = blankProduct(rugs);
      coverPending.current = aim;
      setDrawer({
        product: {
          ...blank,
          name: `שטיח ${aim.kind === "stage" ? "לבמה" : `ל${aim.name}`}`,
          // Its size is the thing's; its colour the designer's to change; no price (DECIDE 6 — the
          // quote line stays partial until it is priced), by the square metre when it is.
          dimensions: { ...blank.dimensions, widthMm: Math.round(aim.box.widthMm), depthMm: Math.round(aim.box.depthMm) },
          appearance: { ...blank.appearance, shape: "rect", content: "none", style: { fill: "#c8b49a" } },
          priceUnit: "m2",
        },
        mode: "new",
      });
    },
    [kitRug, layCarpet, canCatalog],
  );
  const coverLatest = useRef({ layCarpet, customCarpet });
  coverLatest.current = { layCarpet, customCarpet };
  /** The verb's rows for one thing: each rug row, then "שטיח מותאם…". `flat` = for the stage bar's
   *  "…", which has no submenus — the thing named on each row. */
  const coverItems = useCallback(
    (aim: CoverAim, flat = false): ContextMenuItem[] => {
      const on = aim.kind === "stage" ? "על הבמה" : "על המשטח";
      const rows: ContextMenuItem[] = [
        ...rugRows.map((product) => ({
          label: flat ? (product.category === "dance-floors" ? `${product.name} ${on}` : `שטיח ${on}: ${product.name}`) : product.name,
          icon: RugIcon,
          onSelect: () => coverLatest.current.layCarpet(aim, defaultVariantId(product)),
        })),
        { label: flat ? `שטיח מותאם ${on}…` : "שטיח מותאם…", icon: Plus, onSelect: () => coverLatest.current.customCarpet(aim) },
      ];
      return flat ? rows : [{ label: `שטיח ${on}…`, icon: RugIcon, onSelect: () => {}, children: rows }];
    },
    [rugRows],
  );
  /** A stage as something to lay a carpet over. */
  const stageAim = useCallback((s: StagePlacement): CoverAim => {
    const b = footprintBounds({ kind: "custom", outline: s.stage.outline });
    return { cover: { stageId: s.id }, kind: "stage", name: "הבמה", at: s.position, box: { widthMm: b.w, depthMm: b.h } };
  }, []);
  /** Right-click rows about the point: the stage the menu was opened on (or under the pointer), and
   *  the smallest venue surface under the pointer — a bed inside a lawn is the bed. */
  const coverMenuAt = useCallback(
    (point: Point, refs: SelectionRef[]): ContextMenuItem[] => {
      const out: ContextMenuItem[] = [];
      const own = refs.length === 1 && refs[0].kind === "placement" ? doc.placements.find((x) => x.id === refs[0].id) : undefined;
      const stage = (own?.stage ? own : [...doc.placements].reverse().find((x) => x.stage && pointInPolygon(point, stageOutlineInRoom(x as StagePlacement)))) as StagePlacement | undefined;
      if (stage?.stage) out.push(...coverItems(stageAim(stage)));
      const arranged = arrangedStructure(plan.structure, doc);
      let best: { f: StructureFeature; area: number } | null = null;
      for (const f of arranged.features) {
        if (!COVERABLE_FEATURES.includes(f.kind)) continue;
        for (const poly of footprintPolygons(featureFootprint(f), { x: f.x, y: f.y }, f.rotationDeg ?? 0)) {
          if (!pointInPolygon(point, poly)) continue;
          const b = footprintBounds(featureFootprint(f));
          if (!best || b.w * b.h < best.area) best = { f, area: b.w * b.h };
        }
      }
      if (best) {
        const f = best.f;
        out.push(...coverItems({ cover: { featureId: f.id }, kind: f.kind === "stage" ? "stage" : "surface", name: featureName(f), at: { x: f.x, y: f.y }, box: { widthMm: f.widthMm, depthMm: f.depthMm } }));
      }
      return out;
    },
    [doc, plan.structure, coverItems, stageAim],
  );

  // What the eye offers: the zones this event occupies, or — for an event still being booked into
  // one — everything on the property, so the picker is never an empty list next to a drawn plan.
  const zoneOptions = useMemo(() => {
    const list = plan.zones.length ? plan.zones : plan.all;
    return list.filter((r) => r.boundary.length >= 3).map((r) => ({ id: r.zone.id, name: r.zone.name }));
  }, [plan]);
  // A zone the event stopped occupying (or a plan that has not landed yet) is not somewhere to be
  // held: fall back to the whole property rather than framing a box that no longer exists.
  const focusZoneId = zoneOptions.some((z) => z.id === zoneFocus) ? zoneFocus : null;

  // Not memoised, on purpose: `heldClip()` is a module variable read straight off at render, and the
  // render that follows a copy (its only writer) already happens because copy() also sets the hint.
  // What the inspector's dressing button needs is whether the one held table actually brought
  // dressing along, and how many of the currently selected tables that dressing would land on.
  const dressCandidateCount = copyTargets.length;

  // The selection's two parts — the quick bar in the dock and the groups in the end panel — are ONE
  // component rendered twice over this ONE object, so each kind's derived numbers live in one place.
  // THE PLACE SETTING of the selected table — a lone table, or one whole block, and nothing else in
  // the selection (EVE-132). The design pass's only: the hall pass lays tables out, not their plates.
  const settingUnit = (() => {
    if (mode === "hall" || selected.length === 0 || selected.some((r) => r.kind !== "table")) return undefined;
    const u = unitOf(units, selected[0].id);
    return u && u.ids.length === selected.length && selected.every((r) => u.ids.includes(r.id)) ? u : undefined;
  })();
  const placeSettingPanel = ((): PlaceSettingPanel | undefined => {
    if (!settingUnit) return undefined;
    const ids = settingUnit.ids;
    const setting = unitSetting(doc.tables, ids)?.setting;
    const write = (next: PlaceSetting | null) => act({ type: "setTableSetting", ids, setting: next });
    const piece = settingPiece && ids.includes(settingPiece.tableId) ? settingPiece.piece : undefined;
    const row = piece ? resolve(piece.variantId)?.product : undefined;
    const keepSpare = (laid: PlaceSetting): PlaceSetting => (setting?.spareRate !== undefined ? { ...laid, spareRate: setting.spareRate } : laid);
    // The studio's saved sets (EVE-147, board 3), then the presets laid with its rows.
    const { sets, presets } = setTileSources;
    // Changed from its set: DERIVED — against the recipe it was worn with (an older copy of a set
    // edited since is not "changed"), else against the set's row (DECIDE 6).
    const fromRow = setting?.fromId ? catalog.find((c) => c.id === setting.fromId && !c.archived) : undefined;
    const fromRecipe = fromRow?.appearance?.setting;
    return {
      setting,
      places: unitPlaces(doc, settingUnit).length,
      tiles: [
        ...sets.map((c) => ({
          key: c.id,
          label: c.name,
          setting: c.appearance!.setting!,
          on: setting?.fromId === c.id,
          onPick: () => {
            const set = cleanSetting(c.appearance?.setting);
            if (set) write(keepSpare(wornFrom(set, c.id)));
            setSettingPick(null);
          },
        })),
        ...presets.map(({ kind, laid }) => ({
          key: `preset:${kind}`,
          label: PRESET_LABEL[kind],
          setting: laid,
          onPick: () => {
            write(keepSpare(laidPreset(kind, catalog, uid, defaultVariantId)));
            setSettingPick(null);
          },
        })),
      ],
      onNewSet: canCatalog
        ? () => {
            // The catalog's set editor, on this table's setting (or קלאסי): saved, the table wears it.
            newSetFor.current = ids;
            setDrawer({ product: settingRow("", "", setting ?? laidPreset("classic", catalog, uid, defaultVariantId)), mode: "new" });
          }
        : undefined,
      changed:
        canCatalog && setting && fromRow && fromRecipe && changedFromSet(setting, fromRecipe)
          ? {
              name: fromRow.name,
              onUpdate: async () => {
                if (updatingSet.current) return;
                updatingSet.current = true;
                try {
                  const { fromId: _f, fromStamp: _s, spareRate: _r, ...recipe } = setting;
                  void _f;
                  void _s;
                  void _r;
                  // The pieces go back to the set; its own spare % stays the set's (this table's is its own).
                  const saved = fromRecipe.spareRate === undefined ? recipe : { ...recipe, spareRate: fromRecipe.spareRate };
                  const answer = await saveCatalogRow({ ...fromRow, appearance: { ...fromRow.appearance!, setting: saved } });
                  if (answer !== true) {
                    showHint(typeof answer === "string" ? answer : "עדכון הסט נכשל - נסו שוב");
                    return;
                  }
                  const steps = retarget(latestTables.current, fromRow.id, fromRecipe, setting, ids);
                  batch(steps);
                  const others = steps.reduce((n, s) => n + s.ids.length, 0) - ids.length;
                  showHint(`״${fromRow.name}״ עודכן בקטלוג${others > 0 ? ` ובעוד ${others === 1 ? "שולחן אחד" : `${others} שולחנות`} באירוע` : ""}`);
                } finally {
                  updatingSet.current = false;
                }
              },
            }
          : undefined,
      onRemove: () => {
        write(null);
        setSettingPick(null);
      },
      // The set alone onto other tables (EVE-148, answer 5a) — from the whole block when a block is it.
      applyButton: setting?.pieces.length ? (
        <ApplyTablesButton label={applyButtonLabel("setting")} onOpen={() => openApply("setting", ids[0], undefined, isBlock(settingUnit))} />
      ) : undefined,
      onSave: canCatalog && setting?.pieces.length
        ? async (name) => {
            if (await saveProduct(settingRow(uid(), name, setting))) showHint(`״${name}״ נשמר בקטלוג - גוררים אותו על כל שולחן`);
            else showHint("השמירה בקטלוג נכשלה - נסו שוב");
          }
        : undefined,
      onSpare: (pct) => {
        if (setting) write({ ...setting, spareRate: Math.max(0, Math.min(100, Math.round(pct))) });
      },
      piece:
        piece && setting && settingPiece
          ? {
              piece,
              name: row?.name ?? "חלק",
              kind: CATEGORY_BY_ID[row?.category ?? ""]?.label ?? "",
              icon: CATEGORY_BY_ID[row?.category ?? ""]?.icon,
              swatch: shadesOf(piece.variantId).find((sh) => sh.id === piece.variantId)?.swatch,
              options: catalog.filter((c) => !c.archived && c.category === row?.category).map((c) => ({ value: c.id, label: c.name })),
              productId: row?.id ?? "",
              folds: row?.category === "napkins",
              onSwap: (productId) => {
                const next = productById(productId);
                if (next) write(patchPiece(setting, piece.id, { variantId: defaultVariantId(next) }));
              },
              onVenue: (venue) => write(patchPiece(setting, piece.id, { venue })),
              onFold: (fold) => write(patchPiece(setting, piece.id, { fold })),
              onRemove: () => {
                write(removePiece(setting, piece.id));
                setSettingPick(null);
              },
            }
          : undefined,
    };
  })();

  const inspectorProps: Omit<InspectorProps, "part"> = {
    placeSetting: placeSettingPanel,
    selection: sole,
    selectedCount: selected.length,
    feature: featurePanel,
    onResetFeature: resetFeature,
    onSwapCurtain: swapCurtain,
    facing: sharedFacing,
    onFace: faceSelection,
    spin,
    onSpin: setSpin,
    canRestack: stackRefs(selected).length > 0,
    onRestack: restack,
    // A block is one table to the seat count's "ל־N שולחנות", as to setSeatsForSelection.
    selectedTables: new Set(selected.filter((r) => r.kind === "table").map((r) => unitOf(units, r.id)?.key ?? r.id)).size,
    selectedTableIds: selected.filter((r) => r.kind === "table").map((r) => r.id),
    onSeatsForSelection: setSeatsForSelection,
    onChairForSelection: setChairForSelection,
    onChair: (id, variantId) => act({ type: "setTableChair", ids: [id], variantId }),
    group: groupPanel,
    composite: compositePanel,
    onUncomposite: uncompositeSelection,
    onGroup: groupAny,
    onUngroup: ungroupSelection,
    onRenumberGroup: (groupId, number) => act({ type: "renumberGroup", groupId, number }),
    onSeats: (id, seats) => act({ type: "setTableSeats", id, seats }),
    listed: people?.byUnit,
    onSeated: (id, seated) => act({ type: "setTableSeated", id, seated }),
    onBlockedSides: (id, sides) => act({ type: "setTableBlockedSides", id, sides }),
    // One number for the block, laid back over the tables it is made of — one history
    // entry, because from the designer's side it was one number typed once.
    onGroupSeated: (groupId, seated) =>
      batch(spreadSeated(doc, groupId, seated).map((x) => ({ type: "setTableSeated" as const, id: x.id, seated: x.seated }))),
    onGroupSeats: (groupId, seats) =>
      batch(spreadSeats(doc, groupId, seats).map((x) => ({ type: "setTableSeats" as const, id: x.id, seats: x.seats }))),
    doc,
    structure: plan.structure,
    onClose: () => setSelected([]),
    onQuantity: changeQuantity,
    onDelete: deleteSelection,
    onDressTable: mode === "hall" ? undefined : dressTable,
    onTablesNumbered: (tableIds, numbered) => act({ type: "setTablesNumbered", tableIds, numbered }),
    onTablesReserve: (tableIds, reserve) => act({ type: "setTablesReserve", tableIds, reserve }),
    renderPattern,
    renderChairPattern,
    renderDesigns,
    onScale: (id, scale) => act({ type: "setPlacementScale", id, scale }),
    onEdgeSides: (id, sides) => setKantSides(id, sides ?? undefined),
    onHang: (id, heightMm) => act({ type: "setPlacementHang", id, heightMm }),
    roofOf: (pt) => sketchRoofOf()(pt),
    onCentreOver: centreHung,
    onSpreadRow: spreadAlongRow,
    onHangOverDressing: hangOverDressing,
    onVessel: (ids, vessel) => act({ type: "setPlacementVessel", ids, vessel }),
    // A cloth's part (EVE-130); its colour goes through `writes` below.
    onCloth: (ids, part, patch) => act({ type: "setPlacementCloth", ids, part, patch }),
    onAisle: (ids, patch) => act({ type: "setPlacementAisle", ids, patch }),
    // Every colour field's writes (EVE-186): the table look, a contour, an aisle's runner, a cloth part.
    writes: docWrites,
    onClimb: (id, edit) => act({ type: "setPlacementClimb", id, ...edit }),
    onApplyToAllTables: spreadCloth,
    onVariant: (id, variantId) => act({ type: "setPlacementVariant", id, variantId }),
    onSpan: (id, span) => act({ type: "setPlacementSpan", id, span }),
    onRail: (id, rail, dropMm) => act({ type: "setPlacementRail", id, rail, dropMm }),
    onTie: (id, tie) => act({ type: "setPlacementTie", id, tie }),
    // A curtain taken down off its rod, the rod left standing: the placement goes back to being the
    // studio's rod (its first מוט וילון row) on the same rail. Offered only while there is such a row.
    onBareRod: rodRowVariant ? (id) => batch([{ type: "setPlacementVariant", id, variantId: rodRowVariant }, { type: "setPlacementTie", id, tie: null }]) : undefined,
    onDrawRod: (id) => {
      setRodDraw(id);
      // An LED strip is drawn as a free run — its two ends (lib/venues/led.ts ledRunRail).
      const drawn = doc.placements.find((x) => x.id === id);
      if (drawn && isLedStrip(resolve(drawn.variantId)?.product)) return showHint("לחיצה בתחילת הפס ולחיצה בסופו · Esc לביטול");
      showHint("לחיצה לכל עמוד של המוט · Enter או לחיצה כפולה לסיום · Esc לביטול");
    },
    onDrawCloth: (id, kind) => startClothDraw({ kind, placementId: id }),
    onResize: (id, sizeMm) => act({ type: "resizePlacement", id, sizeMm }),
    onBows: (id, bows) => act({ type: "setPlacementBows", id, bows }),
    onCorners: (id, corners) => act({ type: "setPlacementCorners", id, corners }),
    onRugForm: setRugForm,
    penOn: rugDraw ?? (stageTool?.kind === "level" ? stageTool.stageId : null),
    area: areaPanel,
    onAreaDensity: (id, density) => act({ type: "setPlacementDensity", id, density }),
    onAreaPrice: canCatalog
      ? (productId, density) => {
          const product = productById(productId);
          if (product) setDrawer({ product, mode: "edit", priceFrom: density });
        }
      : undefined,
    onRedrawArea: (id) => startOutline(id, "אזור הפרחים"),
    onRugPrintUpload: uploadRugPrint,
    onRugPrint: (id: string, print: RugPrint | null) => act({ type: "setPlacementPrint", id, print }),
    onCoverInset: (id, insetMm) => {
      const cover = doc.placements.find((x) => x.id === id)?.cover;
      if (cover) act({ type: "setPlacementCover", id, cover: { ...cover, insetMm } });
    },
    onDetachCover: (id) => act({ type: "setPlacementCover", id, cover: null }),
    stageCoverItems: soleStage ? coverItems(stageAim(soleStage), true) : undefined,
    onRenumber: (id, number) => act({ type: "renumberTable", id, number }),
    onDuplicate: duplicate,
    onRemovePlacement: (id) => {
      // One table's קאנט out of a block's band (EVE-191): the band stays, so the plan looks the same.
      const q = doc.placements.find((x) => x.id === id);
      const ofBand = !!q && (kantRunIn(doc, q)?.block?.group.length ?? 0) > 1;
      act({ type: "removePlacement", id });
      if (ofBand) showHint("הקאנט הוסר מהשולחן הזה בלבד - הפס נשאר על שאר הבלוק");
    },
    zoneFocused: !!focusZoneId,
    onSelectInZone: selectInZone,
    layerActive: activeLayer !== null,
    onSelectLayer: selectLayer,
    scopeLabel:
      [
        focusZoneId && `אזור: ${zoneOptions.find((z) => z.id === focusZoneId)?.name ?? ""}`,
        activeLayer && `שכבה: ${PLANES.find((pl) => pl.id === activeLayer)?.label ?? ""}`,
      ]
        .filter(Boolean)
        .join(" · ") || undefined,
    onClearScope: () => {
      setZoneFocus(null);
      setActiveLayer(null);
    },
    onSelectSimilar: selectSimilar,
    canDistribute,
    onDistribute: distributeEvenly,
    align: alignPanel,
    lock: lockPanel,
    dressCandidateCount,
    onCopyDressing: copyDressingToSelection,
    onMirror: canMirror ? mirrorSelection : undefined,
    breaches,
    keepOut,
    sizePanel,
    onSize: resizeSole,
    heightPanel,
    onHeight: (heightMm) => {
      if (sole?.kind === "placement") editOwnMeasures(sole.id, { heightMm });
      else if (sole?.kind === "table") editTableHeight([sole.id], heightMm);
      else if (!sole && groupPanel?.tables) editTableHeight(groupPanel.tableIds, heightMm);
    },
    spacing,
    onSpace: spaceSelection,
    stagePanel,
    onEditStage: editStage,
    onExplodeStage: explodeStage,
    onStageHeight: setStageHeightMm,
    onStairStep: setStairStep,
    onStageSize: setStageSize,
    onAddStagePieces: (infos) => {
      if (soleStage) void addStagePieces(infos, soleStage.id);
    },
    onUseStagePieces: (ids) => {
      if (soleStage) patchStage(soleStage.id, (s) => ({ ...s, decks: [...s.decks, ...ids.filter((id) => !s.decks.includes(id))] }));
    },
    onLevelHeight: setLevelHeight,
    onRemoveLevel: removeLevel,
    onAddLevel: startLevel,
    onAddEdge: startEdge,
    onFillEdges: fillEdges,
    onSelectEdge: setActiveEdge,
    onRemoveStair: removeStair,
    edgeVerbs,
    onStairChange: changeStair,
    benchPanel,
    onBench: changeBench,
    onSeating: (ids, counted) => act({ type: "setPlacementSeating", ids, counted }),
    onChairRows: changeChairRows,
    onStageSurface: setSurface,
    onStageCorners: setCorners,
    onStageExceed: setExceed,
    onSaveTemplate: studioWide ? (name) => void saveTemplate(name) : undefined,
    stageGroup,
    onGroupStageHeight: setGroupStageHeight,
    onGroupFillEdges: fillGroupEdges,
    onGroupStageSurface: setGroupSurface,
    onGroupStageCorners: setGroupCorners,
    onGroupStageExceed: setGroupExceed,
    onGroupSaveTemplate: studioWide ? (name) => void saveGroupTemplates(name) : undefined,
    onGroupExplode: explodeGroup,
    onPickStage: (id) => setSelected([{ kind: "placement", id }]),
    onBackToGroup: backToGroup,
    onStickStages: selectedStages.length >= 2 ? stickStages : undefined,
    onMergeStages: selectedStages.length >= 2 ? mergeSelectedStages : undefined,
    onMakeStage: makeStage,
    swap: swapPanel,
    onSwap: swapSelection,
    onEditProduct: canCatalog ? editProduct : undefined,
    onSaveComposite: canCatalog ? composeFromSelection : undefined,
    clothOptions,
    onReplaceCloth: (id, productId) => {
      const product = productById(productId);
      if (product) replaceItems([id], product);
    },
    onBlockCloth: (tableIds, op) => {
      const covers = tableIds.map((id) => coverOn(doc, id)).filter((c): c is Placement => !!c);
      if (op === "remove") batch(covers.map((c) => ({ type: "removePlacement" as const, id: c.id })));
      else if ("variantId" in op) batch(covers.filter((c) => c.variantId !== op.variantId).map((c) => ({ type: "setPlacementVariant" as const, id: c.id, variantId: op.variantId })));
      else {
        const product = productById(op.productId);
        if (product) replaceItems(covers.map((c) => c.id), product);
      }
    },
    onCopy: copy,
    onCut: cut,
    onSelectItems: (refs) => pickMany(refs, false),
  };
  // While the stage fill tool is out its own bars take the dock (StageDrawBar, StageFillPanel), and
  // the selection's groups stand down with the selection's bar.
  // The stage fill's drawing closes along the sketch's other stages too (EVE-205): never a level's
  // (drawn in its stage's frame), nor a rug's; the stage being reshaped is not one of them.
  const stageJoinOn = stageFill?.phase === "draw" && stageTool?.kind !== "level" && !rugDraw;
  const stageJoinExcept = stageFill?.phase === "draw" ? stageFill.editing : undefined;
  const stageJoin = useMemo(() => (stageJoinOn ? { except: stageJoinExcept } : undefined), [stageJoinOn, stageJoinExcept]);
  const fillToolOut = (stageFill?.phase === "draw" && stageTool?.kind !== "level") || stageFill?.phase === "pick" || !!areaTool || !!areaDraft || !!clearTool;
  // The fill tool's pick phase is, like the selection, ONE component rendered twice over ONE object:
  // its quick bar in the dock, its groups in the end panel (in place of the selection's).
  const fillProps: StageFillPanelProps | null =
    stageFill?.phase === "pick"
      ? {
          state: stageFill,
          types: deckTypes,
          layout: stageLayout,
          onChange: setStageFill,
          overlaps: stageShape?.overlaps ?? false,
          onRedraw: () => setStageFill((cur) => ({ phase: "draw", chosen: cur?.chosen, editing: cur?.editing, shape: cur?.shape, pieces: cur?.pieces })),
          onResize: resizeStageArea,
          onCommit: commitStageFill,
          picked: pickedDeck,
          pinnedCount: stageFill.pieces?.length ?? 0,
          onDeck: (action) => deckAction(action),
          onAddPieces: (infos) => void addStagePieces(infos),
          onClose: () => setStageFill(null),
          grow: stageGrowth ? { onGrow: growStageFill, ...(growTakes ? { takes: growTakes } : {}) } : null,
        }
      : null;

  // The event could not be read (SK-2): there is nothing to draw on and nowhere to save — said, with
  // a retry, instead of a canvas that would quietly be this device's scratch drawing. Every hook is
  // above; nothing is restored, so nothing is saved, until a read lands.
  if (workspaceFailed) return <WorkspaceFailed onRetry={retryWorkspace} />;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* No header (the "Studio + Halls" board, 1b — everything floats): history is on the canvas
          strip, the view (zone, 3D) in the top-start cluster, the save state a pill in the
          bottom-start corner, the clipboard on the keys and the right-click menu, and the document's
          own questions — numbering, saved sketches, removed venue features — are end-panel groups.
          The canvas card's three columns: the catalog rail | the canvas (and the 3D pane beside it)
          | the end panel. */}
      <div className="phone-canvas relative flex min-h-0 flex-1">
        <CatalogRail
          sheet="rail"
          products={catalog}
          groups={RAIL[mode].groups}
          pass={mode === "hall" || mode === "design" ? mode : undefined}
          passLabel={mode === "hall" ? "סקיצת אולם" : mode === "design" ? "סקיצה עיצובית" : undefined}
          hint={RAIL[mode].hint}
          mmPerPx={mmPerPx}
          onAddProduct={canCatalog ? () => setDrawer({ product: blankProduct(railCategories[0]), mode: "new" }) : undefined}
          onEditProduct={canCatalog ? editProduct : undefined}
          onDuplicateProduct={canCatalog ? duplicateProduct : undefined}
          addedIds={addedIds}
          armedId={armed ? armedId : clothDraw?.tool ? (clothDraw.productId ?? null) : (rodTool?.productId ?? areaTool?.productId ?? null)}
          onArm={arm}
          onStageFill={startStageFill}
          stageFillActive={stageFill !== null}
          // Flowers are the design's: the hall pass neither draws an area nor shows one.
          onFlowerArea={FLOWER_AREAS_OPEN && mode !== "hall" ? () => (areaTool || areaDraft ? closeAreaTool() : startAreaTool()) : undefined}
          flowerAreaActive={!!areaTool || !!areaDraft}
        />
        {/* `relative`: the 3D card is positioned against this column (its bottom-start corner, above
            the quick bar), so it sits on the canvas whatever the rail and the end panel are doing —
            and its width is held to this column's. */}
        <div ref={columnRef} className="relative min-w-0 flex-1">
          <CanvasStage
            doc={canvasDoc}
            plan={plan}
            selection={selected}
            spreadArea={(() => {
              // The AREA of the one item selected on a table (EVE-210): drawn while "פיזור" is open
              // (the edge typed) or while its spread is selected (the edge it has).
              const sel = selected.filter((r) => r.kind === "placement");
              return sel.length === 1 ? { placementId: sel[0].id, ...(spreadAreaEdge !== null ? { edgeMm: spreadAreaEdge } : {}) } : null;
            })()}
            layerVisible={layerVisible}
            activeLayer={activeLayer}
            spin={spin}
            focusZoneId={focusZoneId}
            onSelect={pick}
            onSelectMany={pickMany}
            onMoveTable={(id, pos) => drag({ type: "moveTable", id, position: pos })}
            onMovePlacement={(id, pos) => drag({ type: "movePlacement", id, position: pos })}
            onMoveFeature={moveFeature}
            onMoveMany={(moves) =>
              drag({
                type: "moveMany",
                // A feature among them arrives absolute like everything else and is converted here —
                // see featureOffset. The other two kinds pass straight through.
                moves: moves.map((m) =>
                  m.kind === "feature"
                    ? { ...m, position: (({ dx, dy }) => ({ x: dx, y: dy }))(featureOffset(m.id, m.position)) }
                    : m,
                ),
              })
            }
            onRotateMany={rotateMany}
            nudgeRef={canvasNudge}
            onEndDrag={(moved) => {
              // A drag is not the click that collapses a stage group to one member (see pick).
              pressExpanded.current = null;
              settleDrag(moved);
            }}
            alignKeyBox={alignSet ? alignSet[alignKey].box : null}
            alignGuide={alignGuideLine}
            onContextMenu={contextItems}
            onContextMenuAt={coverMenuAt}
            onFloorMenu={floorMenu}
            // The strip's own undo/redo pair — the keyboard's Ctrl+Z / Ctrl+Y stay this screen's.
            onUndo={undoStep}
            onRedo={redoStep}
            canUndo={history.past.length > 0}
            canRedo={history.future.length > 0}
            onResizePlacement={(id, sizeMm, position) => {
              // A stage's handles stretch its OUTLINE — the decks follow on their own. A round one is
              // scaled whole (scaleStage): it stays the curve it is.
              const was = doc.placements.find((p) => p.id === id);
              // A frame that would take the stage through a wall — deeper than it already was — is not
              // taken: the handle holds, as an outline grip does (lib/studio/wall-clip.ts, QA 2026-11-20 ST-3).
              const throughWall = (stage: StageBuild) =>
                !!was?.stage && stageWalls.length > 0 && crossesWalls(stage.outline.map((q) => toRoom({ ...was, position }, q)), stageWalls, stageOutlineInRoom(was as StagePlacement));
              if (was?.stage && stageIsRound(was.stage)) {
                const stage = scaleStage(was.stage, sizeMm);
                if (throughWall(stage)) return;
                drag({ type: "setPlacementStage", id, stage, position });
                return;
              }
              // A rounded or bowed rectangle's handles stretch its BOX; the plain rectangle behind it
              // is shaped the same way again at the new size.
              const shape = was?.stage ? stageShapeOf(was.stage) : null;
              if (was?.stage && shape && plainRect(was.stage)) {
                const next = shapedRect(sizeMm.widthMm, Math.max(100, sizeMm.depthMm - shape.bowMm), shape);
                const levels = carryLevels(was.stage.levels, was, { ...was, position });
                const { smooth: _s, ...rest } = was.stage;
                const stage: StageBuild = { ...rest, outline: next.outline, front: next.front, ...(next.smooth ? { smooth: next.smooth } : {}), levels };
                if (throughWall(stage)) return;
                drag({ type: "setPlacementStage", id, stage, position });
                return;
              }
              if (was?.stage) {
                const levels = carryLevels(was.stage.levels, was, { ...was, position });
                const stage = { ...was.stage, outline: rectOutline(sizeMm.widthMm, sizeMm.depthMm), levels };
                if (throughWall(stage)) return;
                drag({ type: "setPlacementStage", id, stage, position });
                return;
              }
              // A flower area is stretched and moved as one: past what it may be, or through a wall, the
              // handle holds.
              if (was?.flowerArea) {
                if (!areaEditProblem(was, { ...was, sizeMm, position }, stageWalls)) drag({ type: "resizePlacement", id, sizeMm, position });
                return;
              }
              drag({ type: "resizePlacement", id, sizeMm });
              drag({ type: "movePlacement", id, position });
            }}
            onBowPlacement={(id, bows) => drag({ type: "setPlacementBows", id, bows })}
            onOutlinePlacement={(id, shape, position, rotation) => drag({ type: "setPlacementOutline", id, shape, position, rotation, ownFrame: true })}
            onPrintPlacement={(id, print) => drag({ type: "setPlacementPrint", id, print })}
            onCornerPlacement={(id, corners) => drag({ type: "setPlacementCorners", id, corners })}
            onSpanPlacement={(id, span) => drag({ type: "setPlacementSpan", id, span })}
            onRailPlacement={(id, rail) => drag({ type: "setPlacementRail", id, rail })}
            settingPieces={mode === "hall" ? undefined : settingPieceHandlers}
            selectedSettingPiece={settingPiece ? { tableId: settingPiece.tableId, pieceId: settingPiece.pieceId } : null}
            onDropProduct={dropProduct}
            onScale={(v) => {
              mmPerPx.current = v;
            }}
            clearance={clearance}
            showClearance={showClearance}
            onToggleClearance={() => setShowClearance((on) => !on)}
            // The room in 3D (./scene-preview.tsx): the strip's last control, NAMED — a lone cube in the
            // top-start corner went unseen (the user, 2026-11-10: "the 3D toggle cannot be seen — also
            // relocate it"). Pressed, in the segment look, while the card is up.
            stripExtras={
              <>
                {workspace?.event && <CommentsButton comments={comments} />}
                <SceneToggleButton
                  open={scenePane.open}
                  onToggle={toggleScene}
                  title={scenePane.open ? "סגירת התלת־ממד" : "התלת־ממד של הסקיצה - עוקב אחרי מה שנבחר"}
                />
              </>
            }
            onResizeTable={(id, sizeMm, position) => {
              drag({ type: "resizeTable", id, sizeMm });
              drag({ type: "moveTable", id, position });
            }}
            drawArea={stageFill?.phase === "draw" || stageTool?.kind === "level" || !!rugDraw || !!areaTool || !!clearTool}
            drawWhat={clearTool ? "clear" : areaDrawn || areaTool ? "area" : rugDraw ? "rug" : "stage"}
            drawPlane={areaTool?.surface ?? areaDrawn?.layer}
            areaGhost={areaGhost}
            rodDraw={
              rodDraw
                ? {
                    onFinish: (points) => {
                      const p = doc.placements.find((x) => x.id === rodDraw);
                      const was = p ? railOf(p) : null;
                      setRodDraw(null);
                      if (!p) return;
                      // An LED strip drawn free is a RUN between the two ends drawn (spec §7.1) — its
                      // height kept when it was a run already.
                      if (isLedStrip(resolve(p.variantId)?.product)) {
                        const run = ledRunRail(points, was?.type === "run" ? was.heightMm : defaultRailHeight(points[0], sketchRoofOf()));
                        if (run) act({ type: "setPlacementRail", id: p.id, rail: run });
                        return;
                      }
                      // The height a rod had stays; a new one starts where a rod does (defaultRailHeight).
                      // …and so do its ר, its thickness, "עד התקרה" and "תלוי": a rod drawn again is the same rod, elsewhere.
                      if (was?.type === "rod") {
                        act({ type: "setPlacementRail", id: p.id, rail: { ...was, points } });
                        return;
                      }
                      act({ type: "setPlacementRail", id: p.id, rail: withNewRodHeight({ type: "rod", points, heightMm: defaultRailHeight(points[0], sketchRoofOf()) }, sketchRoofOf()) });
                    },
                    onCancel: () => setRodDraw(null),
                    // An LED strip's free run is its two ends — the second click ends it.
                    maxPoints: isLedStrip(resolve(doc.placements.find((x) => x.id === rodDraw)?.variantId ?? "")?.product) ? 2 : undefined,
                  }
                : rodTool
                  ? { id: rodTool.id, drag: true, onFinish: finishRodTool, onCancel: () => setRodTool(null) }
                  : undefined
            }
            clothDraw={clothDraw ? { id: clothDraw.id, kind: clothDraw.kind, star: !!clothDraw.placementId && doc.placements.find((x) => x.id === clothDraw.placementId)?.rail?.type === "star", start: clothDraw.start, onFinish: finishClothDraw, onCancel: () => setClothDraw(null) } : undefined}
            areaShape={clearTool ?? (areaTool ? areaTool.shape : !rugDraw && stageFill?.phase === "draw" && stageTool?.kind !== "level" ? (stageFill.shape ?? "corners") : "corners")}
            onArea={clearTool ? finishClearTool : areaTool ? finishAreaTool : rugDraw ? finishRugDraw : stageTool?.kind === "level" ? addLevel : openStageFill}
            stageJoin={stageJoin}
            onCancelArea={() => {
              setStageFill(null);
              setStageTool(null);
              setRugDraw(null);
              setAreaTool(null);
              setClearTool(null);
            }}
            // While a rectangle is rounded or bowed the canvas shows the SHAPED outline (and the decks
            // held to it); the state underneath stays the plain rectangle.
            areaPreview={
              stageFill?.phase === "pick"
                ? {
                    polygon: stageShape?.shapedOutline ?? stageFill.polygon,
                    front: stageShape?.shapedOutline ? stageShape.placement.stage.front : stageFill.front,
                    decks: stageLayout?.decks ?? [],
                    missing: stageLayout?.missing ?? [],
                    curved: !!stageFill.smooth?.length || !!stageShape?.shapedOutline,
                    stale: previewStale,
                    frame: stageShape?.placement ?? ROOM_FRAME,
                    holes: stageLayout?.holes ?? [],
                    picked: stageFill.picked,
                  }
                : null
            }
            onDeckPick={pickDeck}
            onDeckMove={(ref, centre) => deckAction({ type: "move", centre }, ref)}
            deckMenu={deckMenu}
            onPickFront={(front) =>
              setStageFill((cur) => {
                if (cur?.phase !== "pick") return cur;
                // A click on the shaped outline names one of ITS edges: the plain rectangle's side
                // nearest that edge's middle is the one meant.
                const shown = stageShape?.shapedOutline;
                if (!shown) return { ...cur, front };
                const a = shown[front];
                const b = shown[(front + 1) % shown.length];
                const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
                const dist = (i: number) => {
                  const p = cur.polygon[i];
                  const q = cur.polygon[(i + 1) % cur.polygon.length];
                  const dx = q.x - p.x;
                  const dy = q.y - p.y;
                  const l2 = dx * dx + dy * dy || 1;
                  const t = Math.max(0, Math.min(1, ((m.x - p.x) * dx + (m.y - p.y) * dy) / l2));
                  return Math.hypot(m.x - (p.x + t * dx), m.y - (p.y + t * dy));
                };
                const nearest = cur.polygon.map((_, i) => i).reduce((best, i) => (dist(i) < dist(best) ? i : best), 0);
                return { ...cur, front: nearest };
              })
            }
            // A curve is redrawn, not dented: no grips on a round area's dozens of corners — nor on a
            // shaped rectangle's; set the radius to 0 to pull its corners again.
            onAreaReshape={
              stageFill?.phase === "pick" && (stageFill.smooth?.length || stageShape?.shapedOutline)
                ? undefined
                : (polygon, front) => setStageFill((cur) => (cur?.phase === "pick" ? { ...cur, polygon, front } : cur))
            }
            // A rug is cut to any length: the decks' lengths are a stage's.
            areaLengthSnap={rugDraw || areaTool || clearTool ? undefined : stageTool?.kind === "level" ? levelLengthSnap : areaLengthSnap}
            stageRailings={stageRailings}
            activeEdgeItem={activeEdge}
            stageWallDistance={wallDistanceFor}
            placeGhost={placing ? placing.stage.outline : null}
            onPlaceStage={placeTemplate}
            armed={armed}
            armedSize={armedBlock ? { widthMm: armedBlock.widthMm, depthMm: armedBlock.depthMm } : null}
            onPlaceArmed={placeArmed}
            onDisarm={() => arm(null)}
            onEdgeItemMenu={edgeItemMenu}
            onEdgeItemSelect={(stageId, itemId) => {
              setSelected([{ kind: "placement", id: stageId }]);
              setActiveEdge(itemId);
            }}
            onBenchSofa={(id, side, offsetMm) => {
              const p = doc.placements.find((x) => x.id === id);
              const laid = p ? standaloneBench(p, benchOf) : null;
              if (!p || !laid) return;
              drag({ type: "setPlacementBench", id, bench: patchBenchSide(p.bench, side, { offsetMm }, laid) });
            }}
            onEdgeItemChange={(stageId, item, from, alone) => {
              const was = doc.placements.find((x) => x.id === stageId);
              if (!was?.stage) return;
              // A grip pushed into a neighbour divides the side: the neighbour is trimmed against
              // how the items stood when the press began, so pulling back gives it back. A slide
              // (no `from`) was held off its neighbours by the canvas and changes nothing else.
              const base = from ?? was.stage.stairs ?? [];
              const stage = { ...was.stage, stairs: base.map((st) => (st.id === item.id ? item : st)) };
              // …and a neighbour that stood flush against it closes up to it again (§2.3) — unless Alt.
              const cut = from ? { ...stage, stairs: shareSide(stage, item.id) } : stage;
              drag({ type: "setPlacementStage", id: stageId, stage: from && !alone ? { ...cut, stairs: keepTouching(cut, item.id, from) } : cut });
            }}
            onStageOutline={(id, stage, position) => drag({ type: "setPlacementStage", id, stage, position })}
            onAreaRefused={showHint}
            areaRefDeg={stageTool?.kind === "level" && toolStage ? toolStage.rotation || 0 : undefined}
            stairPick={stairPick}
            onPickStair={pickStair}
            dressingTableId={dressingTable?.id ?? null}
            // The table's focus mode belongs to the DESIGN pass (and the full studio): in the hall
            // pass a double-click on a table is an ordinary click, and the bar offers no roller.
            onFocusTable={mode === "hall" ? undefined : dressTable}
            // The number and seat count on each table: the hall pass is ABOUT the numbering and the
            // seating, the design pass is about the dressing and is drawn clean.
            showTableNumbers={mode !== "design"}
            pressOverlay={comments.on ? pins : undefined}
            onExitDressing={() => setDressing(null)}
            onArrangeDressing={(tableId, positions) => drag({ type: "arrangeDressing", tableId, positions })}
            onArrangeBlock={(positions) => drag({ type: "arrangeOnTables", positions })}
            onSetEdgeSides={setKantSides}
          />
          {comments.on && !reviewing && <CommentsCard comments={comments} doc={doc} />}
          {/* A client sent changes: the review over the canvas (the line that says so is in the hint
              row, below). */}
          {proposal && reviewing && (
            <ProposalReview
              proposal={proposal}
              current={doc}
              plan={plan}
              seated={people}
              comments={comments}
              onClose={() => setReviewing(false)}
              onApply={async (merged, accepted, rejected, reply) => {
                // Answered FIRST — resolveProposal writes the merged drawing before it marks the
                // proposal, and refuses one the client withdrew or a colleague answered meanwhile —
                // and only then into this screen's history, as ONE entry (Ctrl+Z takes the approval
                // back). The other way round, a refused answer left the drawing changed anyway.
                const r = await resolveProposal(proposal.id, { accepted, rejected, reply, ...(accepted.length ? { content: merged } : {}) }).catch(
                  () => ({ error: "השינויים לא נשמרו - ההצעה עדיין ממתינה, נסו שוב" }),
                );
                if ("error" in r) {
                  showHint(r.error);
                } else {
                  // The merged drawing was written by resolveProposal: the next autosave goes at the
                  // revision IT left, or this screen would be told its own approval came from
                  // elsewhere, reload, and lose the Ctrl+Z just promised (PR #94 review).
                  if ("revision" in r && r.revision) revision.current = r.revision;
                  if (accepted.length) act({ type: "loadDocument", content: merged });
                  const stays = new Set(merged.tables.map((t) => t.id));
                  const up = accepted.length ? (people?.peopleAt(doc.tables.filter((t) => !stays.has(t.id)).map((t) => t.id)) ?? 0) : 0;
                  showHint(accepted.length ? `השינויים נכנסו לסקיצה${up ? ` · ${up === 1 ? "אורח אחד נשאר" : `${up} אורחים נשארו`} בלי שולחן` : ""} · Ctrl+Z מבטל` : "התשובה נשלחה ללקוח");
                }
                setProposal(null);
                setReviewing(false);
              }}
            />
          )}
          {/* The inspector is a BAR along the bottom of the canvas now, centred — the shape the
              venue plan's inspector already has, and the shape that keeps a selection's controls
              from eating a column of the plan. It is centred rather than tucked into a corner
              because its own popovers open upwards and centred on their chip: from a corner, half
              of them would open past the edge of the plane. The dock is /halls' (`ps-[124px]`
              keeps the bar clear of the save pill in the bottom-start corner). */}
          <div className="quick-dock pointer-events-none absolute inset-x-3 bottom-3 z-10 flex justify-center ps-[124px]">
            <div className="pointer-events-auto flex min-w-0 justify-center">
              {clearTool ? (
                <ClearDrawBar shape={clearTool} onShape={setClearTool} onClose={() => setClearTool(null)} />
              ) : areaTool ? (
                <AreaDrawBar
                  surface={areaTool.surface}
                  onSurface={(surface) => setAreaTool({ ...areaTool, surface })}
                  shape={areaTool.shape}
                  onShape={(shape) => setAreaTool({ ...areaTool, shape })}
                  mix={areaMix?.product.name ?? null}
                  onClose={closeAreaTool}
                />
              ) : areaDraft ? (
                <AreaMixBar size={areaSizeWords(shapeMm2(areaDraft.shape))} onNewMix={newAreaMix} onClose={closeAreaTool} />
              ) : stageFill?.phase === "draw" && stageTool?.kind !== "level" ? (
                <StageDrawBar
                  shape={stageFill.shape ?? "corners"}
                  onShape={(shape: DrawShape) => setStageFill((cur) => (cur?.phase === "draw" ? { ...cur, shape } : cur))}
                  templates={templates}
                  onTemplate={(id) => {
                    const t = templates.find((x) => x.id === id);
                    if (!t) return;
                    setStageFill(null);
                    setPlacing(t);
                  }}
                  onRemoveTemplate={studioWide ? (id) => void removeTemplate(id) : undefined}
                  onClose={() => setStageFill(null)}
                />
              ) : fillProps ? (
                <StageFillPanel part="bar" {...fillProps} />
              ) : (
              <Inspector part="bar" {...inspectorProps} />
              )}
            </div>
          </div>
          {/* Which part of the property to work in — top-start, the canvas strip's twin across the top
              line. It FRAMES rather than filters: the rest of the plan stays drawn and reachable, held
              back so the חופה reads as the thing being designed while the hall it opens onto is still
              visible behind it. A property with one zone has nothing to choose between, so the cluster
              isn't drawn at all. No venue chip (the venue is the event's, chosen in its details); the
              3D toggle is the strip's. */}
          {zoneOptions.length > 1 && (
            <ViewCluster narrowed={!!focusZoneId}>
              {/* The board's "zone ▾": the chip the view cluster is made for (components/menu.tsx), the
                  toolbar's height. The chip names the zone being worked in. */}
              <Menu
                trigger="chip"
                align="start"
                icon={ScanEye}
                label="התמקדות באזור"
                triggerText={focusZoneId ? zoneOptions.find((z) => z.id === focusZoneId)?.name || "אזור ללא שם" : "כל המתחם"}
                items={[
                  { label: "כל המתחם", onSelect: () => setZoneFocus(null) },
                  ...zoneOptions.map((z) => ({ label: z.name || "אזור ללא שם", onSelect: () => setZoneFocus(z.id) })),
                ]}
              />
            </ViewCluster>
          )}
          {/* Everything that is not a tool and not the selection, in ONE row under the corners'
              line: the standing notices first, then what the armed tool waits for. */}
          <HintRow>
            {/* The table being dressed: how its items stand, and which tables should look like it.
                Its bar leads the row (the hint row's own line, top-[68px], centred); the hints and
                notices stack under it. */}
            {dressingTable && (
              <div className="pointer-events-auto flex max-w-full min-w-0 justify-center">
                <DressingBar
                  title={dressingIds.size > 1 ? `עיצוב ${tableLabel(doc, dressingTable)} · שולחן ${blockMemberIndex(doc, dressingTable) + 1} מתוך ${dressingIds.size}` : `עיצוב ${tableLabel(doc, dressingTable)}`}
                  // What the bar counts, arranges and spreads is the WHOLE block being dressed.
                  count={[...dressingIds].reduce((n, id) => n + chipsOn(id).length, 0)}
                  hungCount={[...dressingIds].reduce((n, id) => n + hungOn(id).length, 0)}
                  setting={!!unitSetting(doc.tables, [...dressingIds])}
                  selectedCount={
                    selected.filter((r) => {
                      if (r.kind !== "placement") return false;
                      const p = doc.placements.find((x) => x.id === r.id);
                      return !!p && ((p.layer === "table" && !!p.tableId && dressingIds.has(p.tableId)) || (p.layer === "ceiling" && !!p.over && dressingIds.has(p.over)));
                    }).length
                  }
                  arranged={doc.tables.some((t) => dressingIds.has(t.id) && t.arranged)}
                  onArrange={arrangeDressed}
                  onAuto={() => arrangeDressed("auto")}
                  spread={(() => {
                    const sel = selected.filter((r) => r.kind === "placement");
                    const p = sel.length === 1 ? doc.placements.find((x) => x.id === sel[0].id) : undefined;
                    if (!p) return null;
                    const overhead = p.layer === "ceiling" && !!p.over && dressingIds.has(p.over);
                    const onTop = p.layer === "table" && !!p.tableId && dressingIds.has(p.tableId) && resolve(p.variantId)?.anchor !== "table";
                    if (!overhead && !onTop) return null;
                    const pool = [...dressingIds].flatMap((id) => (overhead ? hungOn(id) : chipsOn(id)));
                    const same = pool.filter((x) => x.variantId === p.variantId);
                    // Laid by a rule only what stands on the top — never what lies along it (a runner, a bed, a קאנט).
                    const laid = onTop && !!spotsOn(doc.tables.find((t) => t.id === p.tableId)!).find((sp) => sp.p.id === p.id && !sp.runner);
                    const home = onTop ? doc.tables.find((t) => t.id === p.tableId) : undefined;
                    return {
                      name: resolve(p.variantId)?.product.name ?? "הפריט",
                      count: same.reduce((n, x) => n + x.quantity, 0),
                      ...(laid && home
                        ? {
                            edgeMaxCm: spreadEdgeMaxCm(home, dressBlockOf(doc.tables, home, chipsOn)),
                            tight: spotsOn(home).some((sp) => sp.p.id === p.id && !!sp.copy?.tight),
                          }
                        : {}),
                      overhead,
                      heightMm: hangHeightOf(p, resolve(p.variantId)?.product),
                      dressed: doc.tables.filter((t) => dressingIds.has(t.id)).reduce((n, t) => n + spotsOn(t).filter((sp) => !sp.runner).length, 0),
                      layouts: laid,
                      ...(laid && p.spread ? { current: p.spread } : {}),
                    };
                  })()}
                  onSpread={spreadDressed}
                  onSpreadArea={setSpreadAreaEdge}
                  onAbove={(wave) => {
                    const sel = selected.filter((r) => r.kind === "placement");
                    if (sel.length === 1) hangOverDressing(sel[0].id, wave);
                  }}
                  onPattern={() => openApply("table", dressingTable.id)}
                  designs={renderDesigns(dressingTable.id)}
                  onClose={() => setDressing(null)}
                />
              </div>
            )}
            {/* The event is booked into a property this designer was never granted. The canvas stays
                usable — items can still be placed and the meeting can go on — but the blank ground
                under them gets a reason instead of being mistaken for an undrawn hall. The notice is
                a card of its own (a heading and a paragraph — the same words on the placement map
                and the quote), so it stands in the row as it is rather than squeezed into a pill. */}
            {plan.access === "denied" && (
              <div className="pointer-events-auto">
                <VenueAccessNotice />
              </div>
            )}
            {/* The other blank plane: an event with no property chosen yet. Common on a first meeting
                (the event is opened before anyone has decided where the wedding is) and, until this
                said so, indistinguishable from a hall nobody had drawn. */}
            {venueUnset && (
              <div className="pointer-events-auto">
                <VenueUnsetNotice />
              </div>
            )}
            {/* No event at all, until something is drawn: a scratch drawing under way is left alone. */}
            {ready && !workspace?.event && doc.tables.length === 0 && doc.placements.length === 0 && (
              <div className="pointer-events-auto">
                <NoEventNotice />
              </div>
            )}
            {/* A client sent changes: the line that says so; the review opens over the canvas. */}
            {proposal && !reviewing && !dressingTable && (
              <HintPill tone="quiet" interactive>
                <span className="flex items-center gap-3">
                  <span className="min-w-0">
                    <span className="font-bold text-ink">{proposal.submittedBy}</span> הציע/ה {changeRows(diffDocuments(proposal.base, proposal.content, { items: true }), proposal.base).length} שינויים בסקיצה
                  </span>
                  <button
                    type="button"
                    onClick={() => setReviewing(true)}
                    className="-my-1 -me-2.5 shrink-0 rounded-pill bg-cta px-3.5 py-1 text-[13px] font-bold text-on-cta transition-colors hover:bg-cta-hover"
                  >
                    לסקירה
                  </button>
                </span>
              </HintPill>
            )}
            {/* What the area tool is waiting for. */}
            {stageFill?.phase === "draw" && (
              <HintPill><DrawHint shape={stageFill.shape ?? "corners"} of="הבמה" /></HintPill>
            )}
            {clearTool && <HintPill><DrawHint shape={clearTool} of="השטח" /></HintPill>}
            {areaTool && <HintPill><DrawHint shape={areaTool.shape} of="האזור" /></HintPill>}
            {stageFill?.phase === "pick" && (
              <HintPill>
                {stageFill.smooth?.length
                  ? "הקו הרציף הוא חזית הבמה · לשינוי הצורה - ״סימון מחדש״, ואחרי ההוספה - הרוחב והעומק בסרגל הבמה, או הידיות"
                  : stageShape?.shapedOutline
                    ? "הקו הרציף הוא חזית הבמה - לחיצה על צד אחר מעבירה אותה · הרדיוס והקימור נקבעים ב״פינות״ בלוח שבצד; רדיוס 0 וחזית 0 מחזירים את ידיות הפינות"
                    : "הקו הרציף הוא חזית הבמה - לחיצה על צד אחר מעבירה אותה · גררו פינה או צד לשינוי הצורה · גררו פלטה למקומה, לחצו עליה להחלפה או סיבוב · Shift שומר על זוויות ישרות · לחיצה כפולה על צד מפצלת אותו, על פינה מוחקת אותה · Alt בלי הצמדה"}
              </HintPill>
            )}
            {stageTool && (
              <HintPill>
                {stageTool.kind === "level"
                  ? touch
                    ? "לחצו על הבמה להוספת פינות המפלס · לחיצה על הפינה הראשונה סוגרת אותו"
                    : "סמנו את פינות המפלס על הבמה · הקלדת מספר ו־Enter קובעת אורך בס״מ · לחיצה כפולה או Enter לסגירה · Esc ליציאה"
                  : stageTool.clip
                    ? `הדבקת ${edgeClipLabel(stageTool.clip)}: לחצו על צד של הבמה או של מפלס${touch ? "" : " · Esc ליציאה"}`
                    : `לחצו על צד של הבמה או של מפלס - שם ${stageTool.edgeKind === "bench" ? "יעמוד הבנקט" : stageTool.edgeKind === "barrier" ? "יעמוד המחסום" : "יעמדו המדרגות"} · לחיצה על קטע פתוח ממלאת את כולו${touch ? "" : " · Esc ליציאה"}`}
              </HintPill>
            )}
            {/* A קאנט picked on a table: its sides are lines on the plan (KantSideHandles). */}
            {!placing &&
              (() => {
                const sel = selected.length === 1 && selected[0].kind === "placement" ? doc.placements.find((x) => x.id === selected[0].id) : undefined;
                if (!sel || sel.stage || sel.locked || !sel.tableId || resolve(sel.variantId)?.product.category !== KANT_CATEGORY) return null;
                const run = kantRunIn(doc, sel);
                return run && sideCount(run.table) > 1 ? <HintPill tone="quiet">לחיצה מוסיפה או מסירה צד</HintPill> : null;
              })()}
            {placing && <HintPill>{`לחיצה על התוכנית מציבה את ״${placing.name}״ · Esc לביטול`}</HintPill>}
            {/* Cloth being drawn in the air — what the next press does, standing while the tool is up. */}
            {rodTool && !rodDraw && (
              <HintPill interactive>
                <span role="status" className="flex items-center gap-2">
                  <span className="min-w-0">ציור מוט: לחיצה לכל עמוד, או גרירה לקו ישר · Enter או לחיצה כפולה לסיום · Shift - ממשיכים למוט הבא · Esc לביטול</span>
                  <button
                    type="button"
                    onClick={() => setRodTool(null)}
                    aria-label="ביטול הציור"
                    title="ביטול הציור"
                    className="-my-1 -me-2 shrink-0 rounded-pill p-1 text-canvas/70 transition-colors hover:bg-canvas/15 hover:text-canvas"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={2} />
                  </button>
                </span>
              </HintPill>
            )}
            {clothDraw && (
              <HintPill interactive>
                <span role="status" className="flex items-center gap-2">
                  <span className="min-w-0">
                    {clothDraw.kind === "sail"
                      ? "לחיצה לכל קשירה - ליד קיר או פינה של מבנה היא נקשרת אליהם, אחרת עמוד · לחיצה על הראשונה, Enter או הרביעית לסיום · Alt - עמוד · Esc לביטול"
                      : clothDraw.kind === "run"
                        ? "גררו מנקודה לנקודה - הבד נמתח ביניהן · הקצה נתפס לקצה של בד אחר, לעמוד או לקיר (Alt - חופשי) · Shift - ממשיכים לבד הבא · Esc לביטול"
                        : "לחיצה לכל פינה של השטח · לחיצה על הראשונה או Enter לסגירה · Esc לביטול"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setClothDraw(null)}
                    aria-label="ביטול הציור"
                    title="ביטול הציור"
                    className="-my-1 -me-2 shrink-0 rounded-pill p-1 text-canvas/70 transition-colors hover:bg-canvas/15 hover:text-canvas"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={2} />
                  </button>
                </span>
              </HintPill>
            )}
            {/* What the next click will do, said where the eye is. The one pill with a button in it,
                so it takes the pointer — the ✕ is the way out for a designer who has never heard of
                Escape, and the one a tablet has. */}
            {armed && !placing && (
              <HintPill interactive>
                {/* The words wrap as one line of text on a narrow canvas; the ✕ stays at its end. */}
                <span role="status" className="flex items-center gap-2">
                  <span className="min-w-0">
                    {"מניחים: "}
                    <span className="font-semibold">{armedRows ? `שורות כיסאות · ${armed.name}` : armed.name}</span>
                    <span className="opacity-60">{" · "}</span>
                    {placesOnce(CATEGORY_BY_ID[armed.category])
                      ? "לחיצה על התוכנית מניחה אחד (Shift - עוד)"
                      : armed.layer === "table"
                        ? "לחיצה על שולחן מניחה עליו"
                        : "כל לחיצה על התוכנית מניחה עוד אחד"}
                    {armedCount > 0 && (
                      <>
                        <span className="opacity-60">{" · "}</span>
                        <span className="nums">{`הונחו ${armedCount}`}</span>
                      </>
                    )}
                    <span className="opacity-60">{" · "}</span>
                    {"Esc לסיום"}
                  </span>
                  <button
                    type="button"
                    onClick={() => arm(null)}
                    aria-label="סיום ההנחה"
                    title="סיום ההנחה"
                    className="-my-1 -me-2 shrink-0 rounded-pill p-1 text-canvas/70 transition-colors hover:bg-canvas/15 hover:text-canvas"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={2} />
                  </button>
                </span>
              </HintPill>
            )}
          </HintRow>
          {/* Whether the drawing is written down — the header's old indicator, in the corner. */}
          <SavePill state={saveState} onRetry={retrySave} />
          {/* Stable live region so the drop hint / smart-apply confirmation is announced, not just shown. */}
          {/* Above the inspector bar, not under it: both are centred along the bottom edge (the dock
              under it is z-10) — and above the 3D card (z-30), which stands in the bottom-start
              corner: a refusal is never read through a picture of the room. `said`: app/phone-canvas.css. */}
          <div
            className="pointer-events-none said absolute inset-x-0 bottom-20 z-40 flex justify-center"
            aria-live="polite"
          >
            {hint && (
              <span className="rounded-md bg-ink px-3 py-1.5 text-sm text-canvas shadow-dialog">{hint}</span>
            )}
          </div>
        </div>
        {/* The end panel (components/end-panel.tsx): what is on the plan, plane by plane, and with
            nothing selected the sketch's own groups under it. */}
        <EndPanel screen="studio" title={selected.length > 0 ? "פרטי הבחירה" : undefined} collapsible>
          {/* Held still while something is dragged on the canvas (./hold-while-dragging.tsx). */}
          <HoldWhileDragging area={columnRef}>
            {/* Nothing selected: the sketch's own groups FIRST, the list under them (the user,
                2026-11-10: "put הסקיצה before בתוכנית") — who it seats, what is wrong with it, how
                its tables are numbered, the saved sketches, and what this event took out of the venue.
                Something selected: the list folds to its line at the top and the selection's groups
                (they arrive with the quick bar) follow it. */}
            {selected.length === 0 && !fillProps && (
              <PanelGroups
                kind="studio:none"
                first
                title="הסקיצה"
                sub={plan.zones.map((z) => z.zone.name).filter(Boolean).join(" · ") || undefined}
                defaultOpen={["seating", "checks"]}
                groups={[
                  {
                    key: "seating",
                    icon: Armchair,
                    title: "ישיבה",
                    summary: `${seating.seated}/${seating.total} מושבים`,
                    body: (
                      <>
                        <FactRow label="מקומות ישיבה" value={seating.total} />
                        {seating.benches > 0 && <FactRow label="מהם על בנקטים" value={seating.benches} />}
                        {seating.sofas > 0 && <FactRow label="מהם על ספות" value={seating.sofas} />}
                        {/* A reserve table's places are not for a guest: out of the count above, said apart (EVE-175). */}
                        {seating.reserveTables > 0 && <FactRow label="רזרבה" value={reservePlaces(seating)} />}
                        {seating.reserveSeated > 0 && <FactRow label="יושבים ברזרבה" value={seating.reserveSeated} />}
                        {/* …and no reserve table in the tables either, as the client and hall sketches count them. */}
                        <FactRow label="שולחנות" value={doc.tables.length - reserveOf.size} />
                      </>
                    ),
                  },
                  {
                    key: "checks",
                    icon: checkRows.length > 0 ? TriangleAlert : ShieldAlert,
                    title: "בדיקות",
                    warn: checkRows.length > 0,
                    summary: checkRows.length === 0 ? "הכול תקין" : checkRows.length === 1 ? "בעיה אחת" : `${checkRows.length} בעיות`,
                    body:
                      checkRows.length === 0 ? (
                        <Note>אין חריגה ממרחק ביטחון, אין שולחן בשטח שנשמר פנוי, ולכל במה יש בקטלוג כל הפלטות.</Note>
                      ) : (
                        <div className="-mx-1.5 flex flex-col gap-px">
                          {checkRows.map((row) => {
                            const RowIcon = row.kind === "clearance" ? ArrowLeftRight : row.kind === "keepout" ? Ban : Puzzle;
                            return (
                              // A row selects what it describes — both sides of a breach, the stage.
                              <button
                                key={row.key}
                                type="button"
                                onClick={() => pickMany(row.refs, false)}
                                className="flex w-full items-start gap-2 rounded-sm px-1.5 py-1.5 text-start text-[13px] leading-snug text-ink transition-colors hover:bg-inset"
                              >
                                <RowIcon aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn-ink" strokeWidth={1.75} />
                                <span className="min-w-0 flex-1">{row.text}</span>
                              </button>
                            );
                          })}
                        </div>
                      ),
                  },
                  ...(workspace?.event
                    ? [
                        {
                          key: "palette",
                          icon: Palette,
                          title: "גווני האירוע",
                          summary: palette?.length ? palette.slice(0, 2).join(", ") + (palette.length > 2 ? ` +${palette.length - 2}` : "") : "לא נבחרו",
                          body: (
                            <>
                              <EventPalette key={workspace.event.id} eventId={workspace.event.id} shades={palette} onPick={setPickedShades} hideLabel />
                              <Note>הגוונים חלים על פריטים שיונחו מעכשיו. מה שכבר בתוכנית לא משתנה.</Note>
                            </>
                          ),
                        } satisfies PanelGroup,
                      ]
                    : []),
                  {
                    key: "numbering",
                    icon: ListOrdered,
                    title: "מספור",
                    summary: renumbering.length > 0 ? `${renumbering.length} לא לפי הסדר` : doc.tables.length > 0 ? "לפי הסדר" : "אין שולחנות",
                    body: <NumberingFields options={numbering} onChange={setNumbering} onRenumber={renumberAll} count={renumbering.length} canRenumber={renumbering.length > 0} />,
                  },
                  {
                    key: "sketches",
                    icon: LayoutTemplate,
                    title: "סקיצות שמורות",
                    summary: sketches.length > 0 ? `${sketches.length} שמורות` : "אין עדיין",
                    body: (
                      <SketchList
                        sketches={sketches}
                        sketchEmpty={doc.tables.length + doc.placements.length === 0}
                        onSave={(name) => void saveSketch(name)}
                        onLoad={(id, how) => void loadSketch(id, how)}
                        onDelete={(id) => void deleteSketch(id)}
                        onPhoto={(id, file) => void sketchPhoto(id, file)}
                      />
                    ),
                  },
                  {
                    key: "clear",
                    icon: Ban,
                    title: "שטחים בלי שולחנות",
                    summary: doc.clearAreas?.length || venueClear.length ? String((doc.clearAreas?.length ?? 0) + venueClear.length) : "לא סומנו",
                    body: (
                      <ClearAreasList
                        areas={doc.clearAreas ?? []}
                        venue={venueClear}
                        drawing={!!clearTool}
                        onDraw={toggleClearTool}
                        onReason={(id, reason) => {
                          const a = doc.clearAreas?.find((c) => c.id === id);
                          if (a) act({ type: "setClearArea", area: { ...a, reason } });
                        }}
                        onRemove={(id) => act({ type: "removeClearArea", id })}
                      />
                    ),
                  } satisfies PanelGroup,
                  ...(removedVenueFeatures.length > 0
                    ? [
                        {
                          key: "removed",
                          icon: ArchiveRestore,
                          title: "פריטי מתחם שהוסרו",
                          summary: removedVenueFeatures.length === 1 ? removedVenueFeatures[0].label : `${removedVenueFeatures.length} פריטים`,
                          body: <RemovedFeaturesList features={removedVenueFeatures} onRestore={restoreFeatures} />,
                        } satisfies PanelGroup,
                      ]
                    : []),
                ]}
              />
            )}
            {selected.length === 0 && !fillProps && <div className="h-px bg-border" aria-hidden />}
            {listOpen ? (
              <PanelList title="בתוכנית" count={planTotal}>
                {PLANES.map(({ id, label }) => {
                  const rows = planRows[id];
                  // A hidden plane is listed but not picked from: nothing hidden enters a selection
                  // (pickMany). What stands on a table goes with the tables.
                  const shown = layerVisible[id] && (id !== "table" || layerVisible.tables);
                  const Icon = PLANE_ICON[id];
                  return (
                    <div key={id}>
                      <PanelListHeading
                        label={label}
                        count={rows.reduce((n, r) => n + r.count, 0)}
                        active={activeLayer === id}
                        visible={layerVisible[id]}
                        onActivate={() => setActiveLayer((cur) => (cur === id ? null : id))}
                        onToggleVisible={() => setLayerVisible((v) => ({ ...v, [id]: !v[id] }))}
                      />
                      {/* Working in one plane lists that plane alone (the board's "פעילה"). */}
                      {(activeLayer === null || activeLayer === id) && rows.length > 0 && (
                        <div className={shown ? undefined : "opacity-50"}>
                          {rows.map((row) => (
                            <PanelListRow
                              key={row.key}
                              glyph={
                                row.swatch ? (
                                  <span aria-hidden className="h-3 w-3 rounded-full border border-border" style={{ backgroundColor: row.swatch }} />
                                ) : (
                                  <Icon aria-hidden className="h-3.5 w-3.5 text-muted" strokeWidth={1.75} />
                                )
                              }
                              label={row.label}
                              meta={rowFigure(row)}
                              selected={row.refs.every((r) => selectedKeys.has(`${r.kind}:${r.id}`))}
                              // Every one of them (D11) — a block as the one table it is.
                              onClick={shown ? () => pickMany(row.refs, false) : undefined}
                              disabled={behindScrim(row.refs)}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
                {planTotal === 0 && <p className="mx-1 mt-2 text-xs leading-relaxed text-muted">התוכנית עדיין ריקה - בוחרים פריט בקטלוג ולוחצים על התוכנית, או גוררים אותו.</p>}
              </PanelList>
            ) : (
              <PanelListFolded
                icon={Layers}
                title="בתוכנית"
                count={planTotal}
                crumb={fillProps ? (fillProps.state.editing ? "עריכת במה" : "מילוי במות") : listCrumb(planRows, selected)}
                badge={
                  checkRows.length > 0 ? (
                    <span title={`בדיקות: ${checkRows.length}`} className="nums inline-flex shrink-0 items-center gap-0.5 rounded-pill bg-warn-tint px-1.5 text-[11px] font-bold text-warn-ink">
                      <TriangleAlert aria-hidden className="h-3 w-3" strokeWidth={2} />
                      {checkRows.length}
                    </span>
                  ) : undefined
                }
                onOpen={() => setUnfoldedFor(selected)}
              />
            )}
            {/* The fill tool with its area drawn: its groups, in place of the selection's and the
                sketch's own, under the folded list — the same props as its quick bar. */}
            {fillProps && <StageFillPanel part="groups" {...fillProps} />}
            {/* The selection's groups — every field it has, under the folded list (or, with a zone or a
                layer scope and nothing selected, the scope's). The same props as the quick bar. */}
            {!fillToolOut && (selected.length > 0 || !!focusZoneId || activeLayer !== null) && <Inspector part="groups" {...inspectorProps} />}
          </HoldWhileDragging>
        </EndPanel>
      {/* The room in 3D on the sketch, off the LIVE document (not the pass's filtered canvasDoc —
          the room is the whole design), following the selection. A child of the canvas card, not
          the column: it opens in the bottom-left corner over the end panel and is dragged anywhere
          over the canvas and the panel — never over the catalog rail (the user, 2026-11-10). Mounted
          from its first opening and kept; closed = hidden (see scene-preview.tsx). */}
        {sceneMounted && (
          <ScenePreview
            doc={doc}
            plan={plan}
            products={catalog}
            selection={selected}
            eventId={workspace?.event?.id ?? null}
            author={mode === "full"}
            railingAboveMm={railingAboveMm}
            open={scenePane.open}
            widthPx={scenePane.widthPx}
            pos={scenePane.pos}
            column={columnRef}
            onClose={() => patchScene({ open: false })}
            onPlace={({ widthPx, pos }) => patchScene({ widthPx, pos })}
          />
        )}
        {/* A phone's: the two panels as sheets, put away when something is taken up to draw or place. */}
        <SheetDock
          tabs={studioSheets(selected.length > 0)}
          tool={armedId ?? (clearTool ? "clear" : null) ?? (areaTool ? `area ${areaTool.productId ?? ""}` : null) ?? clothDraw?.id ?? rodTool?.id ?? rodDraw ?? rugDraw ?? placing?.id ?? (stageTool ? `${stageTool.kind} ${stageTool.edgeKind ?? ""}` : null) ?? (stageFill?.phase === "draw" ? "fill" : null)}
        />
      </div>
      <ConfirmDialog
        open={!!unseating}
        title={unseating?.title ?? ""}
        body={unseating?.body}
        confirmLabel={unseating?.confirm ?? "הסרה"}
        onConfirm={() => {
          unseating?.go();
          setUnseating(null);
          answered(true);
        }}
        onClose={() => {
          setUnseating(null);
          answered(false);
        }}
      />
      {applyDialog && applyNow && (
        <ApplyTablesDialog
          tables={doc.tables}
          units={units}
          sourceId={applyDialog.sourceId}
          noBlockMates={applyDialog.asBlock}
          what={applyNow}
          onApply={(groups, mode, inBlock) => applyFromDialog(applyDialog, groups, mode, inBlock)}
          onClose={() => setApplyDialog(null)}
          reserve={reserveOf}
        />
      )}
      <ProductDrawer
        // Never opened for crew (canCatalog): every way in is left out for them, and this holds it.
        product={canCatalog ? (drawer?.product ?? null) : null}
        internal={mode === "full"}
        priceFrom={drawer?.priceFrom}
        categories={drawerCategories}
        // Answered: the drawer closes once the row is saved, and stays open on the draft with the
        // reason when it is not (QA 2026-11-20, PR-2).
        onSave={(p, options) => (drawer?.mode === "new" ? addProduct(p) : drawer?.mode === "composite" ? addComposite(p) : updateProduct(p, options))}
        // No onDelete: the drawer shows no delete from the studio (see `drawer`).
        onClose={() => {
          setDrawer(null);
          newSetFor.current = null;
          // A "שטיח מותאם…" let go unsaved lays nothing (a save has already taken it — addProduct).
          coverPending.current = null;
        }}
      />
    </div>
  );

  /** An existing row saved from the drawer. The canvas and the rail redraw from the catalog cache the
   *  save updates, so a new size or shade is on the plan the moment the drawer closes. A save that did
   *  not take answers why, and the drawer says it over the draft. A save that landed without a photo
   *  deleted meanwhile (a copy of a row this screen read before another tab replaced its photo,
   *  EVE-198) says that in the hint instead. */
  async function updateProduct(p: Product, options?: SaveProductOptions): Promise<true | string> {
    // Its stock count only when the drawer changed it (EVE-192, saveProduct).
    const said: { note?: string } = {};
    const answer = await saveCatalogRow(p, options, (note) => (said.note = note));
    if (answer === true) showHint(said.note ?? `${p.name} עודכן בקטלוג`);
    return answer;
  }

  /** A composite saved from the drawer: pinned to the head of the rail, to be dragged onto the next
   *  plan — dressed — whenever it is wanted. */
  async function addComposite(p: Product): Promise<true | string> {
    const said: { note?: string } = {};
    const answer = await saveCatalogRow(p, undefined, (note) => (said.note = note));
    if (answer === true) {
      setAddedIds((ids) => [p.id, ...ids]);
      showHint(said.note ?? `${p.name} נשמר בקטלוג כפריט מורכב - גוררים אותו מהרשימה כדי להניח אותו שוב`);
    }
    return answer;
  }

  /** The flower area tool taken up, with `mixId` when a mix was picked for it. It opens on the plane being
   *  worked in, else the one the mix is filed on. */
  function startAreaTool(mixId?: string) {
    const refusal = areaToolRefusal(FLOWER_AREAS_OPEN, canCatalog, mixForNewArea(catalog, doc.placements, mixId));
    if (refusal) {
      showHint(refusal);
      return;
    }
    setStageFill(null);
    setStageTool(null);
    setRugDraw(null);
    setRodDraw(null);
    setRodTool(null);
    setClothDraw(null);
    setArmedId(null);
    setPlacing(null);
    setDressing(null);
    setSelected([]);
    setAreaDraft(null);
    const plane = activeLayer ?? (mixId ? productById(mixId)?.layer : undefined);
    setAreaTool({ surface: plane === "ceiling" ? "ceiling" : "floor", shape: "corners", productId: mixId });
  }
  /** The pen for an area this event keeps clear of tables: taken up, or put away when it is out. */
  function toggleClearTool() {
    const next = clearTool ? null : "corners";
    setStageFill(null);
    setStageTool(null);
    setRugDraw(null);
    setRodDraw(null);
    setRodTool(null);
    setClothDraw(null);
    setArmedId(null);
    setPlacing(null);
    setDressing(null);
    setAreaTool(null);
    setAreaDraft(null);
    setClearTool(next);
  }
  function finishClearTool(outline: Point[]) {
    setClearTool(null);
    if (outline.length < 3) return;
    act({ type: "setClearArea", area: { id: uid(), outline: outline.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })), reason: doc.clearAreas?.some((c) => c.reason === "dance") ? "service" : "dance" } });
    showHint("השטח סומן. את הסיבה בוחרים בפאנל, ב״שטחים בלי שולחנות״.");
  }
  function closeAreaTool() {
    setAreaTool(null);
    setAreaDraft(null);
  }
  /** The pen closed: the shape filled with the mix at once, or waiting for one to be made. */
  function finishAreaTool(polygon: Point[], smooth?: number[]) {
    if (!areaTool) return;
    const shape = penShape(polygon, smooth);
    setAreaTool(null);
    const made = closedShape(uid(), areaTool.surface, shape, areaMix);
    if ("area" in made) placeArea(made.area);
    else setAreaDraft(made.waiting);
  }
  function placeArea(area: Placement) {
    const id = area.id;
    const surface = area.layer;
    act({ type: "addPlacement", placement: area });
    landNew([{ kind: "placement", id }]);
    setAreaDraft(null);
    setSelected([{ kind: "placement", id }]);
    // Drawn on a plane that is hidden, or while another was being worked in, it would land out of reach.
    setLayerVisible((v) => (v[surface] ? v : { ...v, [surface]: true }));
    if (activeLayer && activeLayer !== surface) setActiveLayer(surface);
  }
  function newAreaMix() {
    setDrawer({ product: starterMix(blankProduct(CATEGORY_BY_ID[AREA_MIX_CATEGORY]), uid), mode: "new" });
  }

  async function addProduct(p: Product): Promise<true | string> {
    // "שטיח מותאם…" (lib/studio/cover.ts): the new rug was made for a surface or a stage, and is laid
    // over it once saved — not armed. Read before the save: the drawer's close clears it.
    const aim = coverPending.current;
    coverPending.current = null;
    // A photo the save left out (deleted meanwhile, EVE-198) is what the hint says, over the usual line.
    const said: { note?: string } = {};
    const hint = (line: string) => showHint(said.note ?? line);
    const answer = await saveCatalogRow(p, undefined, (note) => (said.note = note));
    if (answer !== true) {
      // The drawer stays open on the draft — and the surface it was made for still waits for it.
      coverPending.current = aim;
      return answer;
    }
    setAddedIds((ids) => [p.id, ...ids]);
    // The first mix, made for a shape already drawn (EVE-211): it fills it at once. A row saved as
    // anything else leaves the shape waiting.
    if (areaDraft) {
      const area = fillWaiting(uid(), areaDraft, p);
      if (area) placeArea(area);
      hint(area ? `״${p.name}״ נשמר בקטלוג ומילא את האזור` : `${p.name} נוסף לקטלוג, אבל הוא לא מיקס לאזור פרחים`);
      return answer;
    }
    // A set made from a table's "סט חדש" (EVE-147): that table — its block — wears it at once.
    const wearer = newSetFor.current;
    newSetFor.current = null;
    if (p.category === "place-settings" && wearer) {
      const set = cleanSetting(p.appearance?.setting);
      if (set) act({ type: "setTableSetting", ids: wearer, setting: wornFrom(set, p.id) });
      hint(`״${p.name}״ נשמר בקטלוג והשולחן לובש אותו`);
      return answer;
    }
    if (aim) {
      layCarpet(aim, defaultVariantId(p));
      hint(`${p.name} נוסף לקטלוג והונח ${aim.kind === "stage" ? "על הבמה" : `על ${aim.name}`} - המחיר נקבע בקטלוג`);
    } else {
      // Armed straight away: the reason it was made, mid-meeting, is to put it on the plan.
      arm(p.id);
      hint(`${p.name} נוסף לקטלוג - לחצו על התוכנית כדי להניח`);
    }
    return answer;
  }

  /** "הוספה לקטלוג" for the pieces a stage's rim is missing (layStage `missing`): each one a
   *  stage-decks row drawn as its shape (pieceProduct — a quarter-round, a curved deck, a triangle),
   *  at the stage's height, and chosen for the stage at once — the stage being drawn in the fill
   *  tool, or the one on the plan whose bar asked — so the next build stands it where it was missing.
   *  Chosen BEFORE the save: an id the catalog does not know yet is simply not laid
   *  (stageDeckTypes), and the stage picks the piece up the moment its row arrives. Rows of the
   *  studio's own, through the same action every catalog row goes through. */
  async function addStagePieces(infos: PieceInfo[], stageId?: string) {
    if (!infos.length) return;
    if (!canCatalog) {
      showHint("רק בעלי העסק או המעצבים מוסיפים פריטים לקטלוג");
      return;
    }
    const stage = stageId ? (doc.placements.find((x) => x.id === stageId)?.stage ?? null) : (stagePreview?.placement.stage ?? null);
    const heightMm = stage ? stageHeight(stage, deckOf) : (deckTypes[0]?.heightMm ?? 600);
    const products: Product[] = infos.map((info) => ({ id: uid(), category: "stage-decks", layer: "floor", categoryFields: {}, styleTags: [], variants: [], ...pieceProduct(info, heightMm) }));
    const ids = products.map((p) => p.id);
    if (stageId) patchStage(stageId, (s) => ({ ...s, decks: [...s.decks, ...ids] }));
    else setStageFill((cur) => (cur?.phase === "pick" ? { ...cur, chosen: [...cur.chosen, ...ids] } : cur));
    const saved = await Promise.all(products.map((p) => saveProduct(p)));
    const failed = saved.filter((ok) => !ok).length;
    if (failed) showHint(failed === products.length ? "ההוספה לקטלוג נכשלה - נסו שוב" : `${products.length - failed} מתוך ${products.length} נוספו לקטלוג - נסו שוב את השאר`);
    else showHint(products.length === 1 ? `${products[0].name} נוספה לקטלוג ונבחרה לבמה - אפשר לשנות לה מחיר ושם בקטלוג` : `${products.length} פלטות נוספו לקטלוג ונבחרו לבמה - אפשר לשנות להן מחיר ושם בקטלוג`);
  }
}

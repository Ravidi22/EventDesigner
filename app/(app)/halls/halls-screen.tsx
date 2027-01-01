"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { SceneToggleButton } from "@/components/scene-toggle-button";
import { DEFAULT_SETTINGS } from "@/lib/scene/types";
import type { FocusRef } from "@/lib/scene/focus";
import { DEFAULT_SCENE_PREVIEW, loadScenePreview, saveScenePreview, type ScenePreviewPrefs } from "@/lib/studio/storage";
import { followingName, NO_PRODUCTS, sameRefs, VENUE_EMPTY_DOC, venueFocusRefs, venueScenePlan } from "@/lib/venues/venue-scene";
import { EMPTY_PLAN } from "@/lib/events/plan";
import {
  ArrowDown,
  AlignCenterVertical,
  ArrowUp,
  BringToFront,
  ClipboardPaste,
  Copy,
  // `Image` is the DOM constructor here (imageSize uses it), so the icon takes the alias.
  Image as ImageIcon,
  Lock,
  LockOpen,
  MousePointer2,
  Pencil,
  PenLine,
  Plus,
  Ruler,
  SendToBack,
  Shapes,
  SquareDashed,
  Trash2,
  Unlock,
} from "lucide-react";
import { FirstVenue } from "./first-venue";
import { absoluteControlPoints, polygonCentroid, type Cubic } from "@/lib/studio/geometry";
import { doorOpenings } from "@/lib/studio/anchor";
import {
  loadActiveVenueId,
  onActiveVenueChange,
  type Venue,
  type VenueStructure,
  type Zone,
} from "@/lib/venues/storage";
import { fetchVenues, fetchVenuePlan, saveVenuePlan, saveVenue, type BlockedZone } from "@/lib/venues/actions";
import { canEditPlan, type VenueRole } from "@/lib/venues/access";
import { splitWall } from "@/lib/venues/wall-split";
import { deleteNode, dropNode, newFaceAfter, removePoint, sharedWalls, splitAt, wallUnder } from "@/lib/venues/wall-edit";
import { fileProblem, uploadFile } from "@/lib/files/upload";
import {
  calibrateUnderlay,
  placeUnderlay,
  underlayCorners,
  type CalibrationResult,
} from "@/lib/venues/underlay";
import type { PlanUnderlay } from "@/lib/venues/types";
import {
  addEntrance,
  addFeature,
  duplicateFeatures,
  canRestack,
  restackFeatures,
  type Restack,
  addNode,
  addWall,
  bulgeWall,
  emptyStructure,
  moveNode,
  moveWallControlPoint,
  nearestWall,
  newFeature,
  newFeatureFromProduct,
  newItemFeature,
  newTableFeature,
  removeEntrance,
  FEATURE_KIND_LABEL,
  removeFeature,
  removeNode,
  removeWall,
  updateEntrance,
  updateFeature,
  type WallKind,
  SURFACE_MATERIAL_LABEL,
  type StructureFeature,
  type SurfaceMaterial,
  copiedFeature,
  featureEdgeItems,
  featureStage,
  surfaceMaterialPatch,
} from "@/lib/venues/structure";
import { addSurfaceUnder, asOutline, buildingFilling, buildingFromBoundary, buildingInFace, featureWorldOutline, followsWalls, surfaceFilling, surfaceFromBoundary, surfaceInFace, syncFaceSurfaces } from "@/lib/venues/face-surfaces";
import { tidyRegion } from "@/lib/venues/region-edit";
import {
  bowShapeSide,
  carryShape,
  insertShapePoint,
  moveShapePoint,
  removeShapePoint,
  roundShapeCorner,
  smoothShape,
  type OutlineShape,
} from "@/lib/studio/shaped-outline";
import { canEditOutline, featureEditOutline } from "@/lib/venues/face-surfaces";
import { regionShape, regionSource } from "@/lib/venues/zone";
import { newPoolFeature } from "@/lib/venues/pool";
import { OutlineBar } from "./outline-bar";
import type { OutlinePart } from "@/components/venue-plan";
import { PergolaPostHandles } from "@/components/pergola-post-handles";
import { pergolaOf, pergolaPatch, type PergolaPostSpot } from "@/lib/venues/pergola";
import { isGroundFeature, setWallHeight } from "@/lib/venues/structure";
import { structureWrites, zoneWrites } from "@/lib/venues/colour-writes";
import { detectFaces, faceAt, pointInPolygon, type Face } from "@/lib/venues/faces";
import { venueJoinTargets } from "@/lib/venues/join-targets";
import {
  detachedNote,
  isOpenAir,
  newZone,
  resolveZones,
  zoneBounds,
  zoneAreaM2,
  type ZoneKind,
  type ZoneSource,
} from "@/lib/venues/zone";
import { ZONE_MARGIN_MM, featuresBoundary, presentFeatureIds } from "@/lib/venues/feature-zones";
import { newSeatingFeature } from "@/lib/venues/seating";
import { roofHeightAt } from "@/lib/venues/roofs";
import { defineColumns } from "@/lib/venues/column";
import { curtainEndPatch, newCurtain, newRailCurtain, syncCurtains } from "@/lib/venues/curtain";
import { ledDropRail, ledEndPatch, ledRunRail, ledSideCandidates, ledsFollowFeatures, newLedFeature, syncLeds } from "@/lib/venues/led";
import { defaultRailHeight, nearestSideRail, railOver, sideCandidates, withNewRodHeight } from "@/lib/studio/rail";
import { RodDrawPane } from "@/components/rod-draw-pane";
import {
  ZoneRegions,
  StructureFeatures,
  RegionOutlineEditor,
  StructureDoors,
  PlanUnderlayLayer,
  CalibrationOverlay,
  FeatureRotateHandles,
} from "@/components/venue-plan";
import { VenueDims } from "@/components/venue-dims";
import { UnderlayCropModal } from "@/components/underlay-crop-modal";
import { Note, PanelRow } from "@/components/inspector-bar";
import { NumberField } from "@/components/number-field";
import { SheetDock } from "@/components/panel-sheet";
import { HallsRail, hallsSheets } from "./halls-rail";
import { HALLS_CARD, HallsPendingColumns } from "./halls-pending";
import { WallDrawBar } from "./wall-draw-bar";
import { HintPill, HintRow, SavePill } from "@/components/canvas-chrome";
import { EndPanel, PanelGroups, PanelList, PanelListFolded, PanelListRow } from "@/components/end-panel";
import { UnderlayGroupBody, underlaySummary } from "./underlay-group";
import { ZONE_KIND_LABEL } from "@/lib/venues/zone";
import { IconButton } from "@/components/icon-button";
import { withColours } from "@/lib/venues/zone-colour";
import { ZoneDialog } from "./zone-dialog";
import { HallsSelection, type HallsSelectionProps, type ZoneQuick } from "./halls-selection";
import { addEdgeItemAt, changeEdgeItem, fillFeatureEdges, removeEdgeItem, setEdgeItems, wallDistanceOf, type EdgeRefusal, type VenueEdgeKind } from "@/lib/venues/stage-edges";
import { shareSide } from "@/lib/design-document/stage";
import type { StageStair } from "@/lib/design-document/types";
import { ALIGN_LABEL, alignedCentres, alignGuide, needsThree, type AlignOp } from "@/lib/studio/align";
import type { SnapBox } from "@/lib/studio/snap";
import { DRAW_SURFACE_ID, addTools, findAddTool, type AddTool } from "@/lib/venues/add-tools";
import { nextTableNumber } from "@/lib/venues/venue-table";
import { useCatalog } from "@/lib/catalog/use-catalog";
import {
  hitsInBox,
  isSelected,
  mergeSelection,
  toggleSelection,
  type PlanSelection,
  type SelectionBox,
} from "@/lib/venues/selection";
import { PlanCanvas, type CanvasLayerContext, type ContextMenuItem, type MarqueeMode } from "@/components/plan-canvas";
import { CANVAS_PAGE } from "@/components/page-gutter";
import { useHistory } from "@/lib/studio/use-history";
import { isAdditiveClick, isShortcut, isTypingTarget } from "@/lib/keyboard";
import type { EdgeCurve, Point } from "@/lib/studio/hall";
import { closeRefusal } from "@/lib/studio/use-outline-editor";
import { closeJoined, closeTargetsAt, curvedEdges, curvedPath, flatCurved, type JoinedClose, type JoinTarget } from "@/lib/studio/joins";
import { drawClick } from "@/lib/studio/draw-keys";
import type { DraftGrow } from "./halls-selection";
import { useViewOnly } from "@/components/view-only";

/** A side's bow as a cubic in absolute control points (null when straight) — a stored region's
 *  curves read back for its flat preview. */
function cubicOf(a: Point, b: Point, e: EdgeCurve | null | undefined): Cubic | null {
  if (!e) return null;
  const { c1, c2 } = absoluteControlPoints(a, b, e);
  return [a, c1, c2, b];
}

/** Why a close along another drawing is refused (DECIDE 5), in the trace's words — naming the drawing
 *  the refusal is about (`against`): the one started on, or one the trace bridged (EVE-207). */
function joinedRefusal(c: JoinedClose): string {
  if (c.refusal === "crossed") return "הקווים חוצים זה את זה - סמנו את הנקודות לפי הסדר";
  const t = c.against ?? c.on;
  if (c.refusal === "leaves") return `קו חדש יוצא מ${t.label ? `־${t.label}` : "הציור הקיים"} - ציור שמתחיל בפנים נשאר בפנים`;
  if (t !== c.on) return `קו חדש עובר בתוך ${t.label || "ציור קיים"} - סמנו נקודות על הקו שלו כדי ללכת לאורכו`;
  return `קו חדש עובר בתוך ${t.label || "הציור הקיים"} - הציור נסגר רק מבחוץ`;
}

// Everything one Ctrl+Z has to be able to take back, in one snapshot. The structure and the zones
// are edited in the same breath — draw a wall, name the room it just closed — so two separate
// histories would let undo step back through them in an order that never happened.
interface PlanState {
  venueId: string; // travels with the snapshot so a venue switch can't persist the outgoing plan under the incoming id
  structure: VenueStructure;
  zones: Zone[];
}

/** An uploaded image's intrinsic pixel size, so it can be placed at its own proportions.
 *
 *  Resolves rather than rejects on failure: a plan that could not be measured is still placeable
 *  (placeUnderlay falls back to a square), and refusing the upload over it would be a worse answer
 *  than a shape the designer can calibrate anyway. */
function imageSize(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 0, height: 0 });
    img.src = url;
  });
}

/**
 * Why a zone the designer deleted is still on the plan.
 *
 * ⚠ IT NAMES THE EVENTS, and that is the entire reason this function exists rather than a template
 * string at the call site. The old line said "there are events assigned to this area" and stopped
 * there, which is the shape of an answer without being one: an ARCHIVED event is filtered off the
 * dashboard (dashboard-screen.tsx), so a designer who had cleared every event they could find was
 * told, truthfully, that one was still standing on the zone — with no way to learn which, and no
 * screen that would admit the event existed. It reads as the app inventing a reason.
 *
 * So the name comes out, "(בארכיון)" is called out on the ones that are hiding, and when any of
 * them is archived the note says where that event can actually be reached. Three names is the cap —
 * past that it is a list nobody reads, and the count carries the rest.
 */
function blockedZoneNote(b: BlockedZone): string {
  // Blocked, but by a row this studio cannot see (see the left join in saveVenuePlan) — which no
  // designer should ever hit. The old wording is exactly right for it, and inventing a name would
  // be worse than admitting there isn't one.
  if (b.events.length === 0) return `${b.name} - לא נמחק, יש אירועים שמשובצים לשטח הזה`;
  const shown = b.events.slice(0, 3).map((e) => (e.archived ? `״${e.name}״ (בארכיון)` : `״${e.name}״`));
  const rest = b.events.length - shown.length;
  const list = shown.join(", ") + (rest > 0 ? ` ועוד ${rest}` : "");
  const verb = b.events.length === 1 ? "משובץ" : "משובצים";
  const noun = b.events.length === 1 ? "האירוע" : "האירועים";
  const hint = b.events.some((e) => e.archived)
    ? " - אירוע בארכיון לא מופיע בלוח השנה; אפשר להגיע אליו במסך ״הפקה״, בלשונית ״הסתיים״"
    : "";
  return `${b.name} - לא נמחק: ${noun} ${list} ${verb} לשטח הזה${hint}`;
}

type Mode = "select" | "walls" | "zones";

// A solid dot per zone kind, for the sidebar list — a saturated sibling to venue-plan.tsx's own
// ZONE_FILL, which is deliberately pale (it tints a whole room on the plan, not a 12px legend dot
// that pale would just read as grey). Kept local rather than exported/shared: the plan's tint and
// the list's dot are allowed to diverge exactly here, since only one of them has to stay print-safe.
// While something is being PLACED (an armed tool, a calibration mark), no feature takes the
// pointer: the lawn under the whole plan used to catch the click meant to put a bar on it, and
// showed a move cursor over the one spot the designer was trying to click. Module-level so the
// memoised feature nodes see one identity.
const NEVER = () => false;
/** What a viewer's edits do (see `hist` in HallsScreen): nothing. */
const IGNORE_EDIT = () => {};
// A viewer's selection, always: nothing on a plan they may not edit can be picked, so no bar, handle
// or drag ever offers to change it.
const NO_SELECTION: PlanSelection[] = [];

/** How far each successive paste lands from the one before. */
const PASTE_STEP_MM = 400;


/** A surface laid in a closed shape follows the walls round it (lib/venues/face-surfaces.ts): any
 *  edit that moved a wall or a corner re-lays them, inside that same history entry — so a wall drag
 *  carries the floor with it frame by frame, and one undo takes both back. */
function settleWalls(before: VenueStructure, after: VenueStructure): VenueStructure {
  // The venue's LED strips (lib/venues/led.ts) are re-laid on their walls and their features' sides
  // the same way, in the same entry.
  if (after.nodes !== before.nodes || after.walls !== before.walls || (after.features !== before.features && ledsFollowFeatures(after))) after = syncLeds(after);
  // …and the curtains hung on them (lib/venues/curtain.ts), the same way.
  if (after.nodes !== before.nodes || after.walls !== before.walls) return syncCurtains(syncFaceSurfaces(after));
  // A curtain on a SIDE of a feature follows the feature (spec 2026-11-07 §6.6): re-laid when the
  // features changed and one hangs so — the floors are not, nothing they follow moved.
  return after.features !== before.features && after.features.some((f) => f.kind === "curtain" && f.curtain?.rail?.type === "side") ? syncCurtains(after) : after;
}

/** A feature's box as it stands, turned — what alignment and snapping measure. A ROUND one turned is
 *  the same circle, and its box must not grow: a ⌀3m fountain turned 45° snapped as a 4.24m box. */
function featureBox(f: StructureFeature): SnapBox {
  if (f.shape === "circle") return { x: f.x, y: f.y, widthMm: f.widthMm, depthMm: f.widthMm };
  const rad = ((f.rotationDeg ?? 0) * Math.PI) / 180;
  const c = Math.abs(Math.cos(rad));
  const sn = Math.abs(Math.sin(rad));
  return { x: f.x, y: f.y, widthMm: f.widthMm * c + f.depthMm * sn, depthMm: f.widthMm * sn + f.depthMm * c };
}

/** The dot of a zone no event is held in, which has no colour in the calendar. */
const ZONE_DOT_COLOR: Record<ZoneKind, string> = {
  hall: "var(--color-accent)",
  canopy: "#5b9bd5",
  open: "var(--color-success)",
  service: "var(--color-muted)",
};

const MODES: { id: Mode; label: string; icon: typeof MousePointer2; hint: string }[] = [
  {
    id: "select",
    label: "בחירה",
    icon: MousePointer2,
    hint: "לחצו על קיר, פינה, כניסה או אזור כדי לערוך אותו · גררו פינה כדי להזיז את כל הקירות שנוגעים בה · גררו את היהלום שבאמצע הקיר כדי לעקם אותו · הוסיפו אלמנטים מסרגל הכלים בתחתית",
  },
  {
    id: "walls",
    label: "שרטוט קירות",
    icon: PenLine,
    hint: "לחצו להנחת פינה · הקלידו אורך מדויק · Backspace מוחק פינה · Enter או לחיצה כפולה לסיום",
  },
  {
    id: "zones",
    label: "הגדרת אזורים",
    icon: Shapes,
    hint: "לחצו בשטח סגור לשם · לשטח פתוח: ״סימון שטח״",
  },
];

// The venue in 3D (components/scene-preview.tsx): the studio's card, loaded only when it is first
// opened — it imports the whole scene builder (lib/scene/build.ts), which /halls' first load must
// never reach. The strip's button (SceneToggleButton) imports none of it.
const ScenePreview = dynamic(() => import("@/components/scene-preview").then((m) => m.ScenePreview), { ssr: false });

export function HallsScreen() {
  const [venues, setVenues] = useState<Venue[]>([]);
  const [venueId, setVenueId] = useState<string>("");
  // Starts on an EMPTY plane: server and first client render agree on "nothing drawn yet", and the
  // real graph arrives from the server in the effect below. There is no sample property to seed
  // from any more, and a fresh studio genuinely has none.
  // The caller's role on the open property (fetchVenuePlan). Everybody sees every venue; only a
  // grant lets them edit it (lib/venues/access.ts resolveVenueRole). A viewer's plan is READ-ONLY:
  // every edit below goes through `hist`, and for a viewer its three writers do nothing — so a
  // drag, a typed size or a pasted feature leaves the plan as it was, and nothing is ever saved.
  const [role, setRole] = useState<VenueRole>("manager");
  // The property whose plan read FAILED. Nothing drawn on it could ever be saved (writes wait for the
  // plan), so nothing on it can be drawn: the card opens read-only under its warn note — never an
  // editable plane whose save pill says "נשמר" while every stroke is thrown away.
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const readOnly = !canEditPlan(role) || (!!venueId && failedFor === venueId);
  const history = useHistory<PlanState>(
    () => ({ venueId: "", structure: emptyStructure(), zones: [] }),
    { keyboard: true },
  );
  const hist = readOnly ? { ...history, set: IGNORE_EDIT, amend: IGNORE_EDIT } : history;
  const { structure, zones } = hist.present;

  const [mode, setMode] = useState<Mode>("select");
  const [pickedSelection, setSelection] = useState<PlanSelection[]>([]);
  const selection = readOnly ? NO_SELECTION : pickedSelection;
  // The 3D card (components/scene-preview.tsx), the studio's way: whether it is up, how wide and
  // where it was dragged are this DEVICE's preference for /halls (lib/studio/storage.ts), read once
  // on the client (null until then, so the default never overwrites what was stored). `sceneMounted`
  // is a one-way latch: from its first opening the card stays mounted and closing only hides it —
  // its viewer's shaders compile once per GL context. A viewer may open it too: looking edits nothing.
  const [scenePrefs, setScenePrefs] = useState<ScenePreviewPrefs | null>(null);
  const [sceneMounted, setSceneMounted] = useState(false);
  useEffect(() => {
    const p = loadScenePreview("halls");
    setScenePrefs(p);
    if (p.open) setSceneMounted(true);
  }, []);
  useEffect(() => {
    if (scenePrefs) saveScenePreview(scenePrefs, "halls");
  }, [scenePrefs]);
  const scenePane = scenePrefs ?? DEFAULT_SCENE_PREVIEW;
  const patchScene = useCallback((patch: Partial<ScenePreviewPrefs>) => setScenePrefs((cur) => ({ ...(cur ?? DEFAULT_SCENE_PREVIEW), ...patch })), []);
  const toggleScene = useCallback(() => {
    setSceneMounted(true);
    setScenePrefs((cur) => {
      const was = cur ?? DEFAULT_SCENE_PREVIEW;
      return { ...was, open: !was.open };
    });
  }, []);
  const closeScene = useCallback(() => patchScene({ open: false }), [patchScene]);
  const placeScene = useCallback(({ widthPx, pos }: Pick<ScenePreviewPrefs, "widthPx" | "pos">) => patchScene({ widthPx, pos }), [patchScene]);
  // The canvas column: the card's area runs from the canvas card's end edge to this column's start
  // edge — it is never dragged over the rail.
  const columnRef = useRef<HTMLDivElement>(null);
  const [wallKind, setWallKind] = useState<WallKind>("wall");
  // The height each wall drawn from now on takes (the drawing's "קיר חדש" group); null = the room's.
  const [newWallHeightMm, setNewWallHeightMm] = useState<number | null>(null);
  const [runNodeId, setRunNodeId] = useState<string | null>(null); // last corner of the wall run in progress
  // The run's clicks, newest last (spec §6, EVE-156): each corner, the plan before the click and the
  // plan the click left (read after its render). Backspace / Ctrl+Z undo the last click only while the
  // plan is still exactly what it left (K2) — a room named in between is never what gets undone.
  // `after` is read on the click's own render; null = the click left the plan as it was, so a later,
  // unrelated edit never becomes the click's.
  const runTrail = useRef<{ nodeId: string; before: PlanState; after?: PlanState | null }[]>([]);
  useLayoutEffect(() => {
    const top = runTrail.current[runTrail.current.length - 1];
    if (top && top.after === undefined) top.after = hist.present !== top.before ? hist.present : null;
  });
  // The rail's "שרטוט קירות", for the W key — the handler is defined below the effect that reads it.
  const startWallsRef = useRef<() => void>(() => {});
  const [region, setRegion] = useState<Point[] | null>(null); // freehand zone boundary in progress
  // The hand: a plain drag moves the view instead of selecting, over anything on the plan. A toggle
  // beside the modes rather than a mode of its own, so turning it off lands back where you were.
  const [handTool, setHandTool] = useState(false);
  // `intent: "surface"` — traced from the flyout's "ציור חופשי": the bar asks for a material, not a name.
  // `intent: "water"` — a pool traced off a pool (EVE-157): the bar asks "new or grow" only.
  // `join`: the trace closed ALONG another drawing (spec §2) — its points, for the grow answers.
  const [draftZone, setDraftZone] = useState<{ source: ZoneSource; name: string; kind: ZoneKind; intent?: "surface" | "water"; join?: { drawn: Point[] } } | null>(null);
  // Tab while a close along another drawing is shown (spec §2): the other way round — for as many
  // points as the trace had when it was pressed, so the next point starts from the short way again.
  const [flipAt, setFlipAt] = useState<number | null>(null);
  // The zones events are booked into, and how many of this studio's own (fetchVenuePlan, DECIDE 21):
  // a booked zone is never merged into another.
  const [bookedZones, setBookedZones] = useState<ReadonlyMap<string, number>>(() => new Map());
  // What the freehand trace in progress will become once it closes — "water" is the flyout's
  // "בריכה · ציור חופשי": the trace laid straight in the water material, no question asked.
  const [regionFor, setRegionFor] = useState<"zone" | "surface" | "water">("zone");
  // The one free surface whose outline is open for editing point by point (the bar's "עריכת הקווים").
  const [outlineEditId, setOutlineEditId] = useState<string | null>(null);
  // The side or corner of the outline out for editing that the "עריכת הקווים" bar's fields act on
  // (app/(app)/halls/outline-bar.tsx), and the hooks the keyboard reaches it through — refs, so the
  // key handler's long dependency list does not grow by the outline editor's every render.
  const [outlinePart, setOutlinePart] = useState<OutlinePart | null>(null);
  const outlineKeys = useRef<{ part: OutlinePart | null; removePoint: ((i: number) => void) | null }>({ part: null, removePoint: null });
  // Which add-toolbar button is armed, if any — the next click on empty canvas places one of it and
  // disarms, the same one-shot placement the old right-click menu gave (see the toolbar and
  // onCanvasClick below). Only meaningful in "select" mode; every mode switch clears it.
  const [armedToolId, setArmedToolId] = useState<string | null>(null);
  // "וילון על מוט" being drawn: its first post, while the rest are clicked (null = not drawing one).
  const [rodFrom, setRodFrom] = useState<Point | null>(null);
  // The rod pane is drawing an LED strip's free run (two ends), not a curtain's rod.
  const [ledRun, setLedRun] = useState(false);
  // The catalog, for the two departments a venue has BUILT versions of (lib/venues/add-tools.ts).
  // Read-only here, and its own hook rather than a prop: this screen has no server component above
  // it to seed from, and nothing on this plan resolves a product id while rendering, so the list
  // arriving a beat after the walls do costs nothing but a card that isn't offered yet.
  const catalog = useCatalog();
  const tools = useMemo(() => addTools(catalog.products), [catalog.products]);
  const armedTool = findAddTool(tools, armedToolId) ?? null;
  // The add-element flyout — closed by picking a row (which arms it), by Escape, or by a click
  // anywhere else (see the backdrop next to it).
  // The zone whose edit dialog is open (the ✎ on its row in the list) — zone-dialog.tsx.
  const [editingZoneId, setEditingZoneId] = useState<string | null>(null);
  // Which property's plan has been read. Before the open one's arrives nothing is written back.
  const [readyFor, setReadyFor] = useState<string | null>(null);
  const ready = readyFor === venueId;
  // The venue list has been read (a business may have none).
  const [listed, setListed] = useState(false);
  // Not read is not "no venue": the first-venue screen is for a business that has none.
  const [listFailed, setListFailed] = useState(false);
  // The card's columns are drawn as bars (./halls-pending.tsx) until the FIRST answer — a plan, no
  // venue at all, or a read that failed — and never again: a venue switch keeps the live card while
  // the next plan is read (spec 2026-11-29 §3.4, DECIDE 4).
  const [opened, setOpened] = useState(false);
  if (!opened && (ready || (listed && !venueId) || (!!venueId && failedFor === venueId))) setOpened(true);
  // The zone-definition / background-plan panel, collapsible exactly like the app's own sidebar
  // (components/app-shell.tsx) — a designer mid-drawing wants the canvas at full width without
  // losing the panel entirely, the same tradeoff the main nav's own collapse toggle makes.
  // Position, inside the canvas, of the floating instruction tooltip that follows the cursor while a
  // drawing tool is armed — null (and so unrendered) the instant the pointer leaves the canvas or the
  // tool goes back to "select", rather than lingering at its last spot. `w` is the canvas's own
  // measured width, so the tooltip can flip to the cursor's other side near the edge instead of
  // running past it and getting clipped by the canvas's own overflow-hidden.
  // Hover state for the region tool's closing target — the first vertex, once the boundary has
  // enough points to close. Purely cosmetic (a bigger, brighter dot), so a plain boolean is enough.
  const [hoverCloseRegionRaw, setHoverCloseRegion] = useState(false);
  // Whichever of the several setRegion(null) call sites ends a region (Enter, a near-first-vertex
  // click, Esc, the toggle button), the hover ring shouldn't outlive it and greet the next one already lit.
  const hoverCloseRegion = region !== null && hoverCloseRegionRaw;
  // 16 screen px worth of world mm at the current zoom, refreshed every render from inside the
  // canvas's backdrop (the only place a px→mm conversion is available) and read back from onPick,
  // which only ever sees mm points — this is how a click "near" the first vertex gets detected at
  // all zoom levels instead of only at one fixed mm radius.
  const closeSnapMmRef = useRef(16);

  // The autosave queue — the same three refs as the studio's, for the same reason (see flush()).
  // `pending` is the newest plan not yet written, `inFlight` whether a write is in the air, and
  // `persisted` the snapshot last known to be on the server.
  const pending = useRef<PlanState | null>(null);
  const inFlight = useRef(false);
  const persisted = useRef<PlanState | null>(null);
  const [saveState, setSaveState] = useState<"saving" | "saved" | "error">("saved");
  // An Eve operator's read-only view (EVE-41): the plan is not sent (Postgres would refuse it, see
  // lib/db/read-only.ts); the pill reads "צפייה בלבד" and the toast says the change was not saved.
  const viewOnly = useViewOnly();
  // Something the save did differently from what the screen shows — today, only a zone it refused
  // to delete. Not an error: everything else was written.
  const [planNote, setPlanNote] = useState<string | null>(null);

  /**
   * Write the queued plan, and only ever one at a time.
   *
   * ⚠ WRITES ARE SEQUENCED, not merely debounced. A save is a request now, requests overlap, and
   * two overlapping writes to one wall graph land in whatever order the network decides — an older
   * plan overwriting a newer one, silently, with nothing on screen to say so. So at most one is in
   * the air and the newest snapshot waits its turn in `pending`.
   *
   * Every snapshot carries its own venueId, which is what makes it safe to flush across a venue
   * switch: a write still in the air belongs to the property it was drawn on, not to the one now
   * open.
   */
  const flush = useCallback(async function flush() {
    if (inFlight.current) return; // the running save will pick up whatever is pending when it lands
    const next = pending.current;
    if (!next?.venueId) return;
    if (viewOnly.active) return viewOnly.refused();

    inFlight.current = true;
    setSaveState("saving");
    let ok = true;
    try {
      const { blocked } = await saveVenuePlan(next.venueId, next.structure, next.zones);
      // A zone events are booked into stays on the property whatever the editor's history says, so
      // it will be back on the next load. Saying so is the difference between a plan that argued
      // with you and one that looks broken.
      setPlanNote(blocked.length ? blocked.map(blockedZoneNote).join(" · ") : null);
    } catch {
      ok = false;
    }
    inFlight.current = false;

    if (!ok) {
      // `pending` deliberately keeps the snapshot: retrySave and the next edit both resend it.
      setSaveState("error");
      return;
    }
    persisted.current = next;
    if (pending.current === next) {
      pending.current = null;
      setSaveState("saved");
    } else {
      void flush(); // an edit arrived while this write was in the air — send that one too
    }
  }, [viewOnly]);

  useEffect(() => {
    void fetchVenues()
      .catch(() => {
        setListFailed(true);
        return [] as Venue[];
      })
      .then((list) => {
        setVenues(list);
        const stored = loadActiveVenueId();
        setVenueId(list.some((v) => v.id === stored) ? (stored as string) : (list[0]?.id ?? ""));
        setListed(true);
      });
  }, []);
  // The list is re-read on a switch: a venue just added from the directory (followVenue) or made in
  // the switcher is not in the copy read on mount, and its name and logo were missing here.
  useEffect(
    () =>
      onActiveVenueChange((id) => {
        setVenueId(id ?? "");
        void fetchVenues().then(setVenues);
      }),
    [],
  );

  useEffect(() => {
    if (!venueId) return;
    // Whatever the OUTGOING property still had queued goes out now. The debounce below is about to
    // be cleared by its own cleanup, and that is how the last edit before a venue switch was lost.
    if (pending.current) void flush();
    let live = true;
    void fetchVenuePlan(venueId).then(({ structure: loaded, zones: loadedZones, role: loadedRole, booked }) => {
      if (!live) return;
      setRole(loadedRole);
      setBookedZones(new Map(booked.map((b) => [b.zoneId, b.events])));
      const snapshot: PlanState = { venueId, structure: loaded, zones: loadedZones };
      // What is already on the server, so the render that follows a load doesn't write it straight
      // back — a round trip that bought nothing and stamped an empty structure row onto every
      // property merely opened in the editor.
      persisted.current = snapshot;
      pending.current = null;
      setSaveState("saved");
      setPlanNote(null);
      hist.reset(snapshot);
      setSelection([]);
      setRunNodeId(null);
      setRegion(null);
      setDraftZone(null);
      setEditingZoneId(null);
      // A property with nothing drawn on it has nothing to select or name — open on the one tool
      // that can make progress rather than on an empty grid with the wrong tool in hand.
      setMode(loaded.walls.length === 0 && canEditPlan(loadedRole) ? "walls" : "select");
      setReadyFor(venueId);
    }).catch(() => {
      // Said, and the card opens READ-ONLY (`readOnly` above) — never a skeleton that waits for an
      // answer that has already come back wrong.
      if (!live) return;
      setFailedFor(venueId);
      setPlanNote("לא ניתן לטעון את תוכנית המתחם - רעננו את הדף כדי לנסות שוב.");
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [venueId]);

  // Persist whatever the history currently holds — including after an undo, which is the reason
  // zones are written as a whole list (a snapshot has no per-zone delete to replay).
  //
  // DEBOUNCED, because this fires on every history entry: every wall dragged, every node nudged.
  // Against localStorage that was free; against the server it would be a request per mouse-up. The
  // cleanup cancels the TIMER, so a burst of edits sends one save at the end of it — but the
  // snapshot itself is already in `pending` by then, which is what lets the two effects below get
  // it out of the door when this screen is about to stop existing.
  useEffect(() => {
    if (!ready) return;
    const snapshot = hist.present;
    if (!snapshot.venueId) return;
    if (snapshot === persisted.current) return; // the plan this screen has just read
    pending.current = snapshot;
    setSaveState("saving");
    const t = setTimeout(() => void flush(), 600);
    return () => clearTimeout(t);
  }, [ready, hist.present, flush]);

  // ⚠ THE DEBOUNCE DOES NOT SURVIVE AN UNMOUNT. The effect above clears its own timer on the way
  // out, so a wall drawn less than 600ms before leaving /halls was simply dropped — and leaving is
  // a client-side route change, which `beforeunload` never sees. Flushing here rather than
  // lengthening the window: a write already decided on should not depend on the screen staying
  // mounted to finish.
  useEffect(
    () => () => {
      if (pending.current) void flush();
    },
    [flush],
  );

  const retrySave = useCallback(() => {
    pending.current ??= hist.present;
    void flush();
  }, [hist.present, flush]);

  // Closing the tab with a write queued or failed is the one case the flush above cannot cover.
  useEffect(() => {
    if (saveState === "saved") return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [saveState]);

  // Regions are derived from the walls on every change, never stored — that is what makes a zone
  // follow its walls when they move instead of keeping a stale copy of its own outline.
  const faces = useMemo(() => detectFaces(structure), [structure]);
  // A zone made of features follows them the same way (lib/venues/feature-zones.ts).
  const resolved = useMemo(() => resolveZones(zones, faces, structure.features), [zones, faces, structure.features]);
  // Each zone's colour in the calendar (lib/venues/zone-colour.ts): its dot in the list wears it too.
  const zoneColours = useMemo(() => new Map(withColours(zones.map((z) => ({ ...z, chosen: z.calendarColour ?? null }))).map((z) => [z.id, z.colour])), [zones]);
  const zoneDot = (z: Pick<Zone, "id" | "kind">) => {
    const colour = zoneColours.get(z.id);
    return colour ? `var(--color-zone-${colour})` : ZONE_DOT_COLOR[z.kind];
  };
  /** The selection's boxes, for the canvas to keep out from under a phone's details sheet. */
  const keepInView = useMemo(() => {
    const at = (x: number, y: number, w = 0, h = 0) => ({ minX: x - w / 2, minY: y - h / 2, maxX: x + w / 2, maxY: y + h / 2 });
    const corner = (id: string) => structure.nodes.filter((n) => n.id === id).map((n) => at(n.x, n.y));
    const wall = (id: string) => structure.walls.filter((w) => w.id === id).flatMap((w) => [...corner(w.a), ...corner(w.b)]);
    const boxesOf = ({ kind, id }: PlanSelection) => {
      if (kind === "node") return corner(id);
      if (kind === "wall") return wall(id);
      if (kind === "door") return structure.entrances.filter((e) => e.id === id).flatMap((e) => wall(e.wallId));
      if (kind === "zone") return resolved.filter((z) => z.zone.id === id && z.boundary.length > 0).map(zoneBounds);
      return structure.features.filter((f) => f.id === id).map(featureBox).map((b) => at(b.x, b.y, b.widthMm, b.depthMm));
    };
    return { key: selection.map((r) => `${r.kind}:${r.id}`).join(), boxes: selection.flatMap(boxesOf) };
  }, [selection, structure, resolved]);
  // What holds a curtain's rod up: the walls that reach it and what roofs it (lib/studio/rail.ts).
  const curtainOver = useMemo(() => railOver(structure, resolved), [structure, resolved]);
  // What a drawn point, a dragged corner and the tape land on (lib/venues/join-targets.ts, EVE-155):
  // the rooms, the loose walls, the traced zones and the features — cached per structure and zones,
  // read by the canvas once per gesture.
  const joinTargetsNow = useCallback(() => venueJoinTargets(structure, resolved), [structure, resolved]);
  // What the trace in progress started on — the drawings its first point is ON, asked once per first
  // point, so the close a pointer move previews looks at those alone (spec §2, EVE-157).
  const traceFirst = region?.[0];
  const traceStarts = useMemo(() => (traceFirst ? closeTargetsAt(joinTargetsNow(), traceFirst) : []), [traceFirst, joinTargetsNow]);
  const closeFlip = flipAt !== null && region?.length === flipAt;
  /** The close a click at `p` makes along what the trace started on (closeJoined), or null. */
  const traceClose = (p: Point, opts: { grow?: boolean } = {}): JoinedClose | null =>
    region && region.length >= 2 && traceStarts.length ? closeJoined(joinTargetsNow(), [...region, p], { flip: closeFlip, starts: traceStarts, ...opts }) : null;
  // What the 3D card is handed (lib/venues/venue-scene.ts), each memoised over the LIVE plan — unsaved
  // edits included — because the card settles and rebuilds on a change of identity.
  // The plan is read (faces + zones again) ONLY while the card is up: `dragStructure` amends the
  // structure every drag frame, and nobody who never opened the card should pay for it twice. Hidden,
  // the card is handed EMPTY_PLAN — it builds nothing while hidden (its commit waits for `open`) and
  // keeps the room it last built on screen; shown again, it settles on the real plan once.
  const sceneLive = sceneMounted && scenePane.open;
  const scenePlan = useMemo(() => (sceneLive ? venueScenePlan(venueId, structure, zones) : EMPTY_PLAN), [sceneLive, venueId, structure, zones]);
  // The refs by VALUE: a door dragged along its wall gives a new `entrances` every frame, and a new
  // array would hand the card a new selection (and its viewer a new viewpoint list) per frame. The
  // array last handed over is kept while the next one names the same things.
  const lastSceneRefs = useRef<FocusRef[]>([]);
  const sceneRefs = useMemo(() => {
    const next = venueFocusRefs(selection, structure);
    if (sameRefs(lastSceneRefs.current, next)) return lastSceneRefs.current;
    lastSceneRefs.current = next;
    return next;
  }, [selection, structure]);
  const sceneFollowing = useMemo(() => followingName(selection, structure, resolved), [selection, structure, resolved]);
  // What the zone being named will cover, drawn under its naming bar: the room clicked, the trace
  // just closed, or the area round the features picked — whose margin is chosen by looking at it.
  const draftBoundary = useMemo(() => {
    const src = draftZone?.source;
    if (!src) return null;
    if (src.type === "face") return faceAt(faces, src.anchor)?.boundary ?? null;
    if (src.type === "region") return src.edgeCurves?.some(Boolean) ? flatCurved({ outline: src.boundary, cubics: src.boundary.map((a, i) => cubicOf(a, src.boundary[(i + 1) % src.boundary.length], src.edgeCurves?.[i])) }).outline : src.boundary;
    return featuresBoundary(structure.features, src.featureIds, src.marginMm);
  }, [draftZone, faces, structure.features]);

  // The plan's three ways in (lib/venues/colour-writes.ts `structureWrites`): one edit is one undo
  // step; a drag's first move opens the entry, every later one overwrites it, `commit` closes it — so
  // dragging a corner across the plan, or a colour across the picker (EVE-167), is one undo step, not
  // two hundred. The selection bar gets the same three (`selectionProps.writes`).
  const planWrites = useMemo(() => structureWrites(hist, settleWalls), [hist]);
  const editStructure = planWrites.apply;
  const dragStructure = planWrites.live;
  const editZones = useCallback(
    (fn: (z: Zone[]) => Zone[]) => hist.set((p) => ({ ...p, zones: fn(p.zones) })),
    [hist],
  );
  // A freehand zone's outline, rewritten — through `amend` while a corner is being dragged (one
  // undo step per drag, like a wall corner), through `set` for a one-off edit.
  const editRegion = useCallback(
    (id: string, fn: (b: Point[]) => Point[], during: "drag" | "edit" = "edit") => {
      // A region's bows and radii ride on its points (2026-11-07): an edit that only knows points
      // (the tidy) hands them on by where each point stood (carryShape).
      const apply = (zs: Zone[]) =>
        zs.map((z) => (z.id === id && z.source.type === "region" ? { ...z, source: regionSource(carryShape(regionShape(z.source), fn(z.source.boundary))) } : z));
      if (during === "drag") hist.amend((p) => ({ ...p, zones: apply(p.zones) }));
      else hist.set((p) => ({ ...p, zones: apply(p.zones) }));
    },
    [hist],
  );
  // The same, for an edit that knows the bows and radii too — the outline editor's every handle.
  const editRegionShape = useCallback(
    (id: string, fn: (s: OutlineShape) => OutlineShape, during: "drag" | "edit" = "edit") => {
      const apply = (zs: Zone[]) =>
        zs.map((z) => (z.id === id && z.source.type === "region" ? { ...z, source: regionSource(fn(regionShape(z.source))) } : z));
      if (during === "drag") hist.amend((p) => ({ ...p, zones: apply(p.zones) }));
      else hist.set((p) => ({ ...p, zones: apply(p.zones) }));
    },
    [hist],
  );

  // --- selection ---------------------------------------------------------------------------------
  // One list covering every kind of thing on the plan. The canvas owns walls and corners (it draws
  // them) and reports them through onSelectGraph; zones, doors and features are host-drawn layers
  // and report themselves — but they all land here, so a marquee across a room hands back its
  // walls, its tint and its door as one selection. The rules themselves live in lib/venues/selection.
  const pick = useCallback((ref: PlanSelection | null, additive: boolean) => {
    setSelection((cur) => toggleSelection(cur, ref, additive));
  }, []);

  const deleteSelection = useCallback(() => {
    if (selection.length === 0) return;
    const refs = selection;
    setSelection([]);
    const zoneIds = refs.filter((r) => r.kind === "zone").map((r) => r.id);
    if (zoneIds.length) editZones((zs) => zs.filter((z) => !zoneIds.includes(z.id)));
    if (refs.some((r) => r.kind !== "zone")) {
      // A lone corner between two walls is a POINT taken away: its walls join back into one
      // (lib/venues/wall-edit.ts deleteNode). The hint is read off the plan as it stands now.
      const nodeRefs = refs.filter((r) => r.kind === "node");
      const onlyNode = nodeRefs.length === 1 && refs.every((r) => r.kind === "node" || r.kind === "zone") ? nodeRefs[0].id : null;
      const nodeHint = onlyNode ? deleteNode(structure, onlyNode).hint : undefined;
      // Walls first, then corners: removing a corner already takes its walls, and doing it the
      // other way round would leave the wall pass reaching for ids that are no longer there.
      editStructure((st) => {
        let next = st;
        for (const r of refs) if (r.kind === "wall") next = removeWall(next, r.id);
        for (const r of refs) if (r.kind === "door") next = removeEntrance(next, r.id);
        // A locked feature is left standing (StructureFeature.locked) — unlock it first.
        for (const r of refs) if (r.kind === "feature" && !next.features.find((f) => f.id === r.id)?.locked) next = removeFeature(next, r.id);
        if (onlyNode) return deleteNode(next, onlyNode).structure;
        for (const r of refs) if (r.kind === "node") next = removeNode(next, r.id);
        return next;
      });
      if (nodeHint) setHint(nodeHint);
    }
  }, [selection, structure, editStructure, editZones]);

  // Copies of the selected features, which become the selection — so a second Ctrl+D copies the
  // copy, and a row of palms is one palm and a few keystrokes. Walls, corners and doors are part of
  // the connected graph and are not copied; a mixed selection copies just its features.
  const featureSelection = selection.filter((r) => r.kind === "feature").map((r) => r.id);
  // A pergola whose posts are put by hand (lib/venues/pergola.ts PergolaLegs "custom"), alone in the
  // selection and free to edit: its posts get grips on the plan.
  const postsPergola = (() => {
    if (featureSelection.length !== 1) return null;
    const f = structure.features.find((x) => x.id === featureSelection[0]);
    return f && f.kind === "pergola" && !f.locked && pergolaOf(f).legs === "custom" ? f : null;
  })();
  const duplicateSelection = useCallback(() => {
    const ids = selection.filter((r) => r.kind === "feature").map((r) => r.id);
    if (ids.length === 0) return;
    const { structure: next, featureIds } = duplicateFeatures(structure, ids);
    editStructure(() => next);
    setSelection(featureIds.map((id) => ({ kind: "feature" as const, id })));
  }, [selection, structure, editStructure]);

  // Drawing order: which of two overlapping features covers the other (a palm over the shrub at
  // its foot). Also on Ctrl+] / Ctrl+[ (with Shift: all the way), the keys every design tool uses.
  const restackSelection = useCallback(
    (how: Restack, ids = selection.filter((r) => r.kind === "feature").map((r) => r.id)) => {
      if (ids.length === 0) return;
      editStructure((st) => restackFeatures(st, ids, how));
    },
    [selection, editStructure],
  );

  // ── the clipboard ──────────────────────────────────────────────────────────────────────────
  // Features only — a copied wall or corner would be a second, unconnected piece of the graph. Held
  // in state (not a module variable) so the paste button knows when there is something to paste.
  // Each paste lands a step further from the original than the last, so repeated pastes fan out
  // rather than stacking on one spot (the sketch's own rule).
  const [clip, setClip] = useState<StructureFeature[]>([]);
  const pasteStep = useRef(0);
  const copySelection = useCallback(() => {
    const ids = selection.filter((r) => r.kind === "feature").map((r) => r.id);
    const rows = structure.features.filter((f) => ids.includes(f.id));
    if (rows.length === 0) return;
    setClip(rows.map((f) => ({ ...f })));
    pasteStep.current = 0;
  }, [selection, structure]);
  const cutSelection = useCallback(() => {
    const ids = selection.filter((r) => r.kind === "feature").map((r) => r.id);
    const rows = structure.features.filter((f) => ids.includes(f.id) && !f.locked);
    if (rows.length === 0) return;
    setClip(rows.map((f) => ({ ...f })));
    pasteStep.current = 0;
    setSelection((s) => s.filter((r) => !(r.kind === "feature" && rows.some((f) => f.id === r.id))));
    editStructure((st) => rows.reduce((acc, f) => removeFeature(acc, f.id), st));
  }, [selection, structure, editStructure]);
  const pasteClip = useCallback(() => {
    if (clip.length === 0) return;
    pasteStep.current += 1;
    const d = PASTE_STEP_MM * pasteStep.current;
    let next = structure;
    const ids: string[] = [];
    for (const f of clip) {
      // A pasted copy is a new thing: its own id, never born locked, and not in any closed shape.
      const r = addFeature(next, { ...copiedFeature(f), x: f.x + d, y: f.y + d });
      next = r.structure;
      ids.push(r.featureId);
    }
    editStructure(() => next);
    setSelection(ids.map((id) => ({ kind: "feature" as const, id })));
  }, [clip, structure, editStructure]);

  // ── alignment and snapping ─────────────────────────────────────────────────────────────────
  /** Lines the selected features up by the FIRST selected (lib/studio/align.ts) — the key never
   *  moves; a locked member is left out. */
  const alignRows = useMemo(
    () =>
      selection
        .filter((r) => r.kind === "feature")
        .map((r) => structure.features.find((f) => f.id === r.id))
        .filter((f): f is StructureFeature => !!f && !f.locked && !followsWalls(f)),
    [selection, structure],
  );
  const alignFeatures = useCallback(
    (op: AlignOp) => {
      const rows = alignRows;
      if (rows.length < 2 || (needsThree(op) && rows.length < 3)) return;
      const centres = alignedCentres(rows.map(featureBox), 0, op);
      editStructure((st) => rows.reduce((acc, f, i) => updateFeature(acc, f.id, { x: centres[i].x, y: centres[i].y }), st));
    },
    [alignRows, editStructure],
  );
  /** The יישור row under the pointer — drawn as the line it would align to (the first selected's
   *  edge or centre line), so the designer sees which edge before anything moves. The menus clear it. */
  const [alignPreview, setAlignPreview] = useState<AlignOp | null>(null);
  const alignGuideLine = useMemo(
    () => (alignPreview && alignRows.length >= 2 ? alignGuide(alignRows.map(featureBox), 0, alignPreview) : null),
    [alignPreview, alignRows],
  );
  /** A group drag's ONE box: the selected features' box as they stood when the gesture began, and
   *  where the pressed one stood then — frozen on the drag's first snapped frame, cleared when it ends
   *  (endGesture). */
  const groupSnap = useRef<{ anchor: Point; box: SnapBox } | null>(null);
  /** The canvas's own alignment pull for a dragged feature: its edges and centre line up with the
   *  walls, the corners and the other features, and equal gaps are offered (the same guides a
   *  dragged table gets in the sketch). The ground is never a reference — it is under everything.
   *  A GROUP is snapped as ONE BOX round its members, the sketch's rule, and every member takes the
   *  delta: only the pressed feature's edges used to line up, the rest of the group's never. */
  const snapFeatureAt = useCallback(
    (id: string, p: Point, snap: CanvasLayerContext["snap"]): Point => {
      const f = structure.features.find((x) => x.id === id);
      if (!f) return p;
      const group = selection.length > 1 && isSelected(selection, "feature", id);
      const members = group ? structure.features.filter((o) => isSelected(selection, "feature", o.id) && !o.locked && !followsWalls(o)) : [f];
      // A dragged lawn lines up with the walls and with the other GROUND — a paved path butted
      // against a bed — never with the palm standing on it; and nothing else lines up with the ground.
      const ground = members.every(isGroundFeature);
      const boxes = structure.features.filter((o) => o.id !== id && isGroundFeature(o) === ground && !isSelected(selection, "feature", o.id)).map(featureBox);
      if (!group || members.length < 2) {
        const self = featureBox(f);
        return snap(p, { boxes, self: { widthMm: self.widthMm, depthMm: self.depthMm } });
      }
      groupSnap.current ??= (() => {
        const all = members.map(featureBox);
        const minX = Math.min(...all.map((b) => b.x - b.widthMm / 2));
        const maxX = Math.max(...all.map((b) => b.x + b.widthMm / 2));
        const minY = Math.min(...all.map((b) => b.y - b.depthMm / 2));
        const maxY = Math.max(...all.map((b) => b.y + b.depthMm / 2));
        return { anchor: { x: f.x, y: f.y }, box: { x: (minX + maxX) / 2, y: (minY + maxY) / 2, widthMm: maxX - minX, depthMm: maxY - minY } };
      })();
      const g = groupSnap.current;
      const moved = { x: g.box.x + p.x - g.anchor.x, y: g.box.y + p.y - g.anchor.y };
      const s = snap(moved, { boxes, self: { widthMm: g.box.widthMm, depthMm: g.box.depthMm } });
      return { x: Math.round(p.x + s.x - moved.x), y: Math.round(p.y + s.y - moved.y) };
    },
    [structure, selection],
  );

  /** Pins features in place, or frees them (StructureFeature.locked). One history entry. */
  const setLocked = useCallback(
    (ids: string[], locked: boolean) => {
      if (ids.length === 0) return;
      editStructure((st) => ids.reduce((acc, id) => updateFeature(acc, id, { locked }), st));
    },
    [editStructure],
  );

  // A right-click on a feature is reported by the feature layer (which knows what is under the
  // pointer, glyph and all) a moment before the canvas asks for its menu — the event bubbles from
  // one to the other — so the id waits here for that one question and is then cleared.
  const contextFeatureRef = useRef<string | null>(null);
  const featureMenuItems = (): ContextMenuItem[] => {
    const hit = contextFeatureRef.current;
    contextFeatureRef.current = null;
    if (hit && !structure.features.some((f) => f.id === hit)) return [];
    // Right-clicking one of several selected features acts on all of them; right-clicking anything
    // else selects it first, the way a file manager does, so the menu is never about something the
    // designer cannot see is selected. A right-click on EMPTY canvas is about the selection, as in
    // the sketch — so the menu is reachable without having to land on a small thing.
    const selected = selection.filter((r) => r.kind === "feature").map((r) => r.id);
    const ids = hit ? (selected.includes(hit) ? selected : [hit]) : selected;
    // Paste lives here and on Ctrl+V — the canvas strip has no document ⋯ on /halls (2026-11-09,
    // the user: it held nothing else). Offered on empty canvas whenever the clipboard holds features.
    const paste: ContextMenuItem[] = !hit && clip.length > 0 ? [{ label: "הדבקה · Ctrl+V", icon: ClipboardPaste, onSelect: pasteClip }] : [];
    if (ids.length === 0) return paste;
    if (hit && !selected.includes(hit)) setSelection([{ kind: "feature", id: hit }]);
    const unlocked = ids.filter((id) => !structure.features.find((f) => f.id === id)?.locked).length;
    const item = (label: string, icon: ContextMenuItem["icon"], how: Restack): ContextMenuItem => ({
      label,
      icon,
      disabled: !canRestack(structure, ids, how),
      onSelect: () => restackSelection(how, ids),
    });
    const allLocked = ids.every((id) => structure.features.find((f) => f.id === id)?.locked);
    return [
      item("הבאה לחזית", BringToFront, "front"),
      item("הזזה קדימה", ArrowUp, "forward"),
      item("הזזה אחורה", ArrowDown, "backward"),
      item("שליחה לרקע", SendToBack, "back"),
      ...(unlocked > 1
        ? [
            {
              label: "יישור",
              icon: AlignCenterVertical,
              onSelect: () => {},
              children: (["right", "hcenter", "left", "top", "vmiddle", "bottom", "distribute-x", "distribute-y"] as AlignOp[])
                .filter((op) => !needsThree(op) || unlocked > 2)
                .map((op) => ({ label: ALIGN_LABEL[op], onSelect: () => alignFeatures(op), onHover: (h: boolean) => setAlignPreview(h ? op : null) })),
            } satisfies ContextMenuItem,
          ]
        : []),
      {
        label: allLocked ? "שחרור הנעילה" : "נעילה במקום",
        icon: allLocked ? LockOpen : Lock,
        onSelect: () => setLocked(ids, !allLocked),
      },
      {
        label: "הגדרה כאזור",
        icon: SquareDashed,
        onSelect: () => startFeatureZone(ids),
      },
      {
        label: "שכפול",
        icon: Copy,
        onSelect: () => {
          const { structure: next, featureIds } = duplicateFeatures(structure, ids);
          editStructure(() => next);
          setSelection(featureIds.map((id) => ({ kind: "feature" as const, id })));
        },
      },
      {
        label: "מחיקה",
        icon: Trash2,
        onSelect: () => {
          setSelection([]);
          editStructure((st) => ids.reduce((acc, id) => removeFeature(acc, id), st));
        },
      },
      ...paste,
    ];
  };

  // A marquee catches everything on the plan, not just one layer of it. The canvas hands over the
  // box rather than the hits — the graph and the tinted regions are both this screen's data, so
  // this is the only place that could test them.
  const marqueeSelect = useCallback(
    (box: SelectionBox, _additive: boolean, mode: MarqueeMode) =>
      setSelection((cur) => mergeSelection(cur, hitsInBox(structure, resolved, box), mode)),
    [structure, resolved],
  );

  // One live group drag: every selected corner's and feature's position, frozen when the gesture
  // starts, so the whole group is re-derived each frame from one shared delta off fixed origins
  // rather than drifting from repeated relative nudges.
  const groupDrag = useRef<{
    anchor: Point;
    nodes: { id: string; x: number; y: number }[];
    features: { id: string; x: number; y: number }[];
  } | null>(null);
  // The one corner being dragged alone, where the pointer last put it, and whether Alt was held —
  // read when the drag ends. The point is kept because the last move frame may not have rendered
  // yet when the button lifts, and the drop must be judged where the corner really is.
  const nodeDrop = useRef<{ id: string; alt: boolean; p: Point } | null>(null);

  const moveWithGroup = useCallback(
    (kind: "node" | "feature", id: string, p: Point) => {
      if (!(selection.length > 1 && isSelected(selection, kind, id))) {
        dragStructure((s) => (kind === "node" ? moveNode(s, id, p) : updateFeature(s, id, { x: p.x, y: p.y })));
        return;
      }
      if (!groupDrag.current) {
        const nodes = selection.flatMap((r) =>
          r.kind === "node" ? structure.nodes.filter((n) => n.id === r.id).map((n) => ({ id: n.id, x: n.x, y: n.y })) : [],
        );
        // A locked member of the selection stays put while the rest are carried.
        const features = selection.flatMap((r) =>
          r.kind === "feature" ? structure.features.filter((f) => f.id === r.id && !f.locked && !followsWalls(f)).map((f) => ({ id: f.id, x: f.x, y: f.y })) : [],
        );
        const anchor = [...nodes, ...features].find((m) => m.id === id);
        if (!anchor) return;
        groupDrag.current = { anchor: { x: anchor.x, y: anchor.y }, nodes, features };
      }
      const g = groupDrag.current;
      const dx = p.x - g.anchor.x;
      const dy = p.y - g.anchor.y;
      dragStructure((s) => {
        let next = s;
        for (const n of g.nodes) next = moveNode(next, n.id, { x: Math.round(n.x + dx), y: Math.round(n.y + dy) });
        for (const f of g.features) next = updateFeature(next, f.id, { x: Math.round(f.x + dx), y: Math.round(f.y + dy) });
        return next;
      });
    },
    [selection, structure, dragStructure],
  );

  // Dragging a stage's stairs. The layer reports the world point they were dropped on; which edge of
  // the deck that is — and how far along it — is the model's answer, so a flight dragged round a
  // corner re-hangs itself on the side the pointer went out of instead of drifting off the stage.
  // ── the stage's edges: the sketch's own stairs and ramps (lib/venues/stage-edges.ts) ──────
  // The one edge item being edited (its grips on the plan, its bar under the canvas), and the stage
  // whose sides are lit for a new item of `kind`. A short hint for a refusal, as the sketch shows.
  const [activeEdge, setActiveEdge] = useState<{ featureId: string; itemId: string } | null>(null);
  const [edgePick, setEdgePick] = useState<{ featureId: string; kind: VenueEdgeKind } | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const wallDistance = useMemo(() => wallDistanceOf(structure), [structure]);
  /** The doors' openings: a flight may be set into a stage against a wall where a door is. */
  const doors = useMemo(() => doorOpenings(structure), [structure]);
  // An item or a stage that is gone, or no longer selected, takes its editing with it.
  if (activeEdge && !(isSelected(selection, "feature", activeEdge.featureId) && structure.features.some((f) => f.id === activeEdge.featureId && featureEdgeItems(f).some((it) => it.id === activeEdge.itemId)))) setActiveEdge(null);
  if (edgePick && !structure.features.some((f) => f.id === edgePick.featureId)) setEdgePick(null);
  useEffect(() => {
    if (!hint) return;
    const t = setTimeout(() => setHint(null), 3500);
    return () => clearTimeout(t);
  }, [hint]);
  const refusal = (reason: EdgeRefusal, kind: VenueEdgeKind): string =>
    reason === "wall"
      ? "הצד הזה צמוד לקיר - אין מקום. בחרו צד אחר"
      : reason === "flat"
        ? "הבמה לא גבוהה מהרצפה - אין לאן לעלות"
        : reason === "solid"
          ? "אי אפשר לשקוע מדרגות בצד הזה"
          : kind === "ramp"
            ? "הצד קצר מדי לרמפה"
            : "הצד קצר מדי לגרם מדרגות";
  const selectEdgeItem = useCallback((featureId: string, itemId: string | null) => setActiveEdge(itemId ? { featureId, itemId } : null), []);
  /** A slide or a grip, frame by frame: the item as it stands now, and — from a grip — the items as
   *  they stood when the press began, so a neighbour is trimmed against THAT (shareSide). */
  const dragEdgeItem = useCallback(
    (featureId: string, item: StageStair, from?: StageStair[]) => {
      dragStructure((s) => {
        const f = s.features.find((x) => x.id === featureId);
        if (!f) return s;
        const base = from ?? featureEdgeItems(f);
        const replaced = base.map((x) => (x.id === item.id ? item : x));
        return setEdgeItems(s, featureId, from ? shareSide({ ...featureStage(f), stairs: replaced }, item.id) : replaced);
      });
    },
    [dragStructure],
  );
  /** A side clicked while a kind is armed: the item lands there, settled against the walls. */
  const pickEdge = useCallback(
    (featureId: string, edge: number, t: number) => {
      const kind = edgePick?.kind ?? "stairs";
      const r = addEdgeItemAt(structure, featureId, kind, edge, t, wallDistance, doors);
      if (!r.ok) {
        setHint(refusal(r.reason, kind));
        return;
      }
      setEdgePick(null);
      editStructure(() => r.structure);
      setSelection([{ kind: "feature", id: featureId }]);
      setActiveEdge({ featureId, itemId: r.item.id });
      if (r.item.inner) setHint("אין מספיק מקום מחוץ לבמה בצד הזה - המדרגות שוקעות לתוך הבמה");
    },
    [edgePick, structure, wallDistance, doors, editStructure],
  );
  const changeEdge = useCallback(
    (featureId: string, itemId: string, patch: { kind?: VenueEdgeKind; widthMm?: number; risers?: number | null; full?: boolean; inner?: boolean }) => {
      const r = changeEdgeItem(structure, featureId, itemId, patch, wallDistance, doors);
      if (!r.ok) {
        setHint(r.reason === "solid" ? "אי אפשר לשקוע מדרגות בצד הזה" : patch.inner ? "הצד הזה צמוד לקיר ואין בו דלת - אין מאיפה לעלות" : "אין מספיק מקום מחוץ לבמה בצד הזה - רק פנימי");
        return;
      }
      editStructure(() => r.structure);
    },
    [structure, wallDistance, doors, editStructure],
  );
  const removeEdge = useCallback(
    (featureId: string, itemId: string) => {
      setActiveEdge(null);
      editStructure((s) => removeEdgeItem(s, featureId, itemId));
    },
    [editStructure],
  );
  const fillEdges = useCallback((featureId: string, kind: VenueEdgeKind) => editStructure((s) => fillFeatureEdges(s, featureId, kind, wallDistance, doors)), [editStructure, wallDistance, doors]);
  const startEdge = useCallback((featureId: string, kind: VenueEdgeKind) => {
    setActiveEdge(null);
    setEdgePick((cur) => (cur && cur.featureId === featureId && cur.kind === kind ? null : { featureId, kind }));
  }, []);

  // Dragging one of a feature's resize handles — the layer has already done the geometry (which
  // edge stays anchored, whether Shift is locking width:depth together), this just amends it into
  // the live drag's history entry the same way every other in-progress edit on this plan does.
  const resizeFeature = useCallback(
    (id: string, patch: { widthMm: number; depthMm: number; x: number; y: number }) => {
      dragStructure((s) => updateFeature(s, id, patch));
    },
    [dragStructure],
  );

  // One end of a curtain slid along its wall (lib/venues/curtain.ts): the point lands at a fraction
  // of the wall, the span and the box are re-laid from it, amended into the live gesture's entry.
  const curtainEnd = useCallback(
    (id: string, end: "from" | "to", p: Point) => {
      dragStructure((s) => {
        // Along its wall or its side, or a rod's end post moved (lib/venues/curtain.ts curtainEndPatch).
        const f = s.features.find((x) => x.id === id);
        // …or an LED strip's end, along its wall or side, or a run's end point (lib/venues/led.ts).
        if (f?.kind === "led") {
          const led = ledEndPatch(s, f, end, p);
          return Object.keys(led).length ? updateFeature(s, id, led) : s;
        }
        const patch = f ? curtainEndPatch(s, f, end, p) : {};
        return f && Object.keys(patch).length ? updateFeature(s, id, patch) : s;
      });
    },
    [dragStructure],
  );

  // Turning a feature by its knob. The angle arrives absolute and already locked to 15° (or free,
  // if Alt was down) — the handle owns that — so this only has to fold it into the live gesture,
  // exactly as the resize above does. The side panel's rotation field still writes the same
  // property; a number is faster when the client says "square to the terrace", and a handle is
  // faster for everything else.
  const rotateFeature = useCallback(
    (id: string, rotationDeg: number) => {
      dragStructure((s) => updateFeature(s, id, { rotationDeg }));
    },
    [dragStructure],
  );

  // End of one gesture: close the history entry and drop the frozen origins together, so the next
  // drag can't reuse a snapshot taken before this one moved everything.
  const endGesture = useCallback(() => {
    // A corner let go on another corner merges into it; on a wall, splits the wall there and joins
    // it (lib/venues/wall-edit.ts dropNode) — folded into the drag's own entry. Alt: let go free.
    const drop = nodeDrop.current;
    nodeDrop.current = null;
    if (drop && !drop.alt) {
      // Read off the plan as the drag left it; nothing changes unless the corner landed on something.
      // `hist.present` is the last render's — the final move frame may not have rendered yet — so the
      // corner is put where the pointer last put it before the drop is judged; the write recomputes on
      // the latest plan.
      const reach = closeSnapMmRef.current * 0.625;
      const now = moveNode(hist.present.structure, drop.id, drop.p);
      const r = dropNode(now, drop.id, reach);
      if (r.structure !== now) dragStructure((s) => dropNode(s, drop.id, reach).structure);
      // Dropped on a wall the corner keeps its id (still selected); merged, the selection follows it.
      const into = r.into;
      if (into) setSelection((sel) => sel.map((x) => (x.kind === "node" && x.id === drop.id ? { kind: "node", id: into } : x)));
      if (r.hint) setHint(r.hint);
    }
    groupDrag.current = null;
    groupSnap.current = null;
    hist.commit();
  }, [hist, dragStructure]);

  // Shared by Enter and by clicking back near the first vertex (in onPick, below) — the two ways to
  // close a region boundary. Takes the boundary as an argument rather than reading `region` itself so
  // a caller that already has the point-to-close-with in hand doesn't need a redundant state update.
  const finishRegion = useCallback(
    (boundary: Point[]) => {
      // A trace that crosses itself, or has fewer than three points apart, closes nothing: the shape
      // editor's words say why (spec §6, K5) — Enter, a double-click and the click on the first point alike.
      const why = closeRefusal(boundary);
      if (why) {
        setHint(why);
        return;
      }
      // A pool traced by hand asks nothing: it is water, laid as a free surface of that outline.
      if (regionFor === "water") {
        const { structure: next, featureId } = addSurfaceUnder(structure, surfaceFromBoundary(boundary, "water"));
        editStructure(() => next);
        setRegion(null);
        setRegionFor("zone");
        setMode("select");
        setSelection([{ kind: "feature", id: featureId }]);
        return;
      }
      setDraftZone({ source: { type: "region", boundary }, name: "", kind: "open", ...(regionFor === "surface" ? { intent: "surface" as const } : {}) });
      setRegion(null);
    },
    [regionFor, structure, editStructure],
  );

  /** A trace closed along another drawing (spec §2): a NEW piece by default (DECIDE 6), its curves
   *  kept; the draft bar then offers to grow what it joined instead (draftGrow). A pool traced off a
   *  pool asks "new or grow" (G6); one off anything else is laid at once, as a pool trace always was. */
  const finishClosedTrace = (drawn: Point[], close: JoinedClose) => {
    const edgeCurves = close.cubics.some(Boolean) ? curvedEdges(close) : undefined;
    const source: ZoneSource = { type: "region", boundary: close.outline, ...(edgeCurves ? { edgeCurves } : {}) };
    setFlipAt(null);
    if (regionFor === "water") {
      const grown = closeJoined(joinTargetsNow(), drawn, { grow: true });
      if (grown && !grown.refusal && growSubject(grown.on)?.featureKind === "pool") {
        setDraftZone({ source, name: "", kind: "open", intent: "water", join: { drawn } });
        setRegion(null);
        return;
      }
      const { structure: next, featureId } = addSurfaceUnder(structure, surfaceFromBoundary(close.outline, "water", edgeCurves));
      editStructure(() => next);
      setRegion(null);
      setRegionFor("zone");
      setMode("select");
      setSelection([{ kind: "feature", id: featureId }]);
      return;
    }
    setDraftZone({ source, name: "", kind: "open", ...(regionFor === "surface" ? { intent: "surface" as const } : {}), join: { drawn } });
    setRegion(null);
  };

  /** What a grow may take (DECIDE 8, 9; G4): a traced zone, or a free surface, pool or building of one
   *  piece. A room grows in the walls tool only; a face-filling surface grows with its face. */
  const growSubject = (t: JoinTarget): { zoneId?: string; featureId?: string; featureKind?: string; locked?: boolean; label: string } | null => {
    if (t.id.startsWith("zone:")) {
      const z = zones.find((x) => x.id === t.id.slice(5));
      return z && z.source.type === "region" ? { zoneId: z.id, label: z.name || "האזור" } : null;
    }
    if (t.kind !== "feature") return null;
    const f = structure.features.find((x) => x.id === t.id);
    if (!f || followsWalls(f) || !(f.kind === "surface" || f.kind === "pool" || f.kind === "structure")) return null;
    // A hand-traced pool is a water SURFACE ("בריכה · ציור חופשי"): it grows, and merges, as a pool.
    const kind = f.kind === "surface" && f.surface === "water" ? "pool" : f.kind;
    return { featureId: f.id, featureKind: kind, locked: !!f.locked, label: t.label || FEATURE_KIND_LABEL[f.kind] };
  };

  /** Grows what the trace started on by the piece (and merges in what it bridged): the started one
   *  keeps its id, name, kind and material (DECIDE 8); a merged one is deleted, as /halls deletes. */
  const applyGrow = (grown: JoinedClose) => {
    const on = growSubject(grown.on);
    if (!on) return;
    const via = grown.via.map(growSubject).filter((v): v is NonNullable<typeof v> => !!v);
    // A locked feature stays as it is (StructureFeature.locked), as Delete leaves it: draftGrow says so.
    if (on.locked || via.some((v) => v.locked)) return;
    const edgeCurves = grown.cubics.some(Boolean) ? curvedEdges(grown) : undefined;
    if (on.zoneId) {
      const gone = new Set(via.map((v) => v.zoneId));
      const source = regionSource({ outline: grown.outline, ...(edgeCurves ? { edgeCurves } : {}) });
      editZones((list) => list.filter((z) => !gone.has(z.id)).map((z) => (z.id === on.zoneId ? { ...z, source } : z)));
      setSelection([{ kind: "zone", id: on.zoneId }]);
    } else if (on.featureId) {
      const id = on.featureId;
      editStructure((st) => via.reduce((acc, v) => (v.featureId ? removeFeature(acc, v.featureId) : acc), updateFeature(st, id, asOutline(grown.outline, edgeCurves))));
      setSelection([{ kind: "feature", id }]);
    }
    setHint(via.length ? `${[on, ...via].map((v) => v.label).join(" ו־")} אוחדו לצורה אחת` : `השטח החדש צורף ל${on.label}`);
    setDraftZone(null);
    setRegionFor("zone");
    setMode("select");
  };

  // Esc still ends a wall run or abandons a half-drawn region (and always clears the selection) —
  // but Enter is the documented way to finish a wall run now, closer to how Enter closes a region
  // a few lines down than to a "cancel" key. Delete removes whatever is selected. The typing guard
  // is load-bearing on that last one — without it, a Backspace while correcting a zone's name
  // would delete the zone.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A modal open over the plan (a zone's edit dialog, its delete question, the underlay crop)
      // owns the keyboard. The plan behind it is inert, so its shortcuts are too: Delete pressed on
      // a button in the zone dialog would otherwise delete the zone selected behind it, unasked,
      // and Escape would clear the selection as well as closing the dialog.
      if (document.querySelector("dialog[open]")) return;
      if (e.key === "Escape") {
        // A FIELD's own Escape comes first (the shape editor's order: field → canvas → selection).
        // The fields are in the end panel and the quick bar now, no longer inside a popover that
        // swallowed the key: a Select whose open list this closed has said so (defaultPrevented),
        // and a field being typed in only lets go of the caret — the selection, and the group it
        // is typed in, stay where they are.
        if (e.defaultPrevented) return;
        if (isTypingTarget()) {
          (document.activeElement as HTMLElement | null)?.blur();
          return;
        }
        // One step back per press, innermost first — the sketch's cascade. One Escape used to drop
        // everything at once: the tool in hand, the half-drawn room and the selection together.
        if (outlineKeys.current.part) setOutlinePart(null);
        else if (outlineEditId) setOutlineEditId(null);
        else if (edgePick) setEdgePick(null);
        else if (activeEdge) setActiveEdge(null);
        else if (armedToolId) setArmedToolId(null);
        // The drawing in progress, then the tool (spec §6): a trace's points go and the trace stays
        // armed; the next Escape puts the trace down. A wall run ends; the next puts the walls down.
        else if (region && region.length) setRegion([]);
        else if (region) {
          setRegion(null);
          setMode("select");
        } else if (runNodeId) setRunNodeId(null);
        else if (draftZone) setDraftZone(null);
        else if (mode !== "select") setMode("select");
        else if (handTool) setHandTool(false);
        else setSelection([]);
        return;
      }
      if (isTypingTarget()) return;
      // A viewer's keyboard edits nothing — no delete, paste, select-all, nudge or restack.
      if (readOnly) return;
      // The canvas's length box took its own Enter (it laid the typed point) — not a second finish here.
      if (e.key === "Enter" && e.defaultPrevented) return;
      if (e.key === "Enter" && mode === "walls" && runNodeId) {
        e.preventDefault();
        setRunNodeId(null);
      } else if (e.key === "Enter" && region && region.length >= 3) {
        finishRegion(region);
      } else if ((e.key === "Delete" || e.key === "Backspace") && activeEdge) {
        // The edge item being edited goes, not the stage it stands on.
        e.preventDefault();
        removeEdge(activeEdge.featureId, activeEdge.itemId);
      } else if ((e.key === "Delete" || e.key === "Backspace") && outlineKeys.current.part?.kind === "corner" && outlineKeys.current.removePoint) {
        // A point picked on the outline being edited goes — not the pool or zone it is a point of.
        e.preventDefault();
        outlineKeys.current.removePoint(outlineKeys.current.part.index);
      } else if ((e.key === "Delete" || e.key === "Backspace") && selection.length > 0) {
        e.preventDefault();
        deleteSelection();
      } else if (isShortcut(e, "w") && !e.ctrlKey && !e.metaKey && !e.altKey) {
        // The rail's first tool. Physical key, so W on a Hebrew layout draws walls too.
        e.preventDefault();
        startWallsRef.current();
      } else if (e.code === "KeyH" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        // e.code: on a Hebrew layout H types "י". The same key every design tool gives its hand.
        setHandTool((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && isShortcut(e, "c")) {
        copySelection();
      } else if ((e.ctrlKey || e.metaKey) && isShortcut(e, "x")) {
        e.preventDefault();
        cutSelection();
      } else if ((e.ctrlKey || e.metaKey) && isShortcut(e, "v")) {
        e.preventDefault();
        pasteClip();
      } else if ((e.ctrlKey || e.metaKey) && isShortcut(e, "a") && mode === "select") {
        // Everything with a place of its own on the plan.
        e.preventDefault();
        setSelection([
          ...structure.features.map((f) => ({ kind: "feature" as const, id: f.id })),
          ...structure.walls.map((w) => ({ kind: "wall" as const, id: w.id })),
          ...structure.nodes.map((n) => ({ kind: "node" as const, id: n.id })),
          ...structure.entrances.map((d) => ({ kind: "door" as const, id: d.id })),
        ]);
      } else if (e.key.startsWith("Arrow") && !e.defaultPrevented && selection.some((r) => r.kind === "feature" || r.kind === "node")) {
        // 10cm, with Shift 50cm — the sketch's nudge. In SCREEN direction: a plan is a picture, and
        // → is to the right of it whatever the page direction. A locked feature stays put.
        e.preventDefault();
        const step = e.shiftKey ? 500 : 100;
        const dx = e.key === "ArrowRight" ? step : e.key === "ArrowLeft" ? -step : 0;
        const dy = e.key === "ArrowDown" ? step : e.key === "ArrowUp" ? -step : 0;
        if (dx || dy)
          editStructure((st) => {
            let next = st;
            for (const r of selection) {
              if (r.kind === "feature") {
                const f = next.features.find((x) => x.id === r.id);
                if (f && !f.locked && !followsWalls(f)) next = updateFeature(next, r.id, { x: f.x + dx, y: f.y + dy });
              } else if (r.kind === "node") {
                const n = next.nodes.find((x) => x.id === r.id);
                if (n) next = moveNode(next, r.id, { x: n.x + dx, y: n.y + dy });
              }
            }
            return next;
          });
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.code === "KeyL" && selection.some((r) => r.kind === "feature")) {
        // Lock / unlock the selected features — Figma's own chord. e.code: a Hebrew layout types "ך".
        e.preventDefault();
        const ids = selection.filter((r) => r.kind === "feature").map((r) => r.id);
        setLocked(ids, !ids.every((id) => structure.features.find((f) => f.id === id)?.locked));
      } else if ((e.ctrlKey || e.metaKey) && e.code === "KeyD" && selection.some((r) => r.kind === "feature")) {
        // e.code, not e.key: on a Hebrew layout the D key types "ג".
        e.preventDefault(); // the browser's own Ctrl+D is "bookmark this page"
        duplicateSelection();
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.code === "BracketRight" || e.code === "BracketLeft") &&
        selection.some((r) => r.kind === "feature")
      ) {
        e.preventDefault();
        const up = e.code === "BracketRight";
        restackSelection(e.shiftKey ? (up ? "front" : "back") : up ? "forward" : "backward");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [readOnly, mode, runNodeId, region, selection, structure, armedToolId, draftZone, handTool, activeEdge, edgePick, outlineEditId, removeEdge, deleteSelection, duplicateSelection, restackSelection, finishRegion, setLocked, copySelection, cutSelection, pasteClip, editStructure]);

  // PlanCanvas reports an already-snapped point — its own zoom-adaptive grid step plus alignment
  // against every existing corner — so this only decides what a click *means* in the current mode.
  // Nothing re-rounds that point: a length typed into the canvas's value box arrives exact, and a
  // second snap here would quietly throw those digits away.
  /** Backspace, and Ctrl+Z while drawing (spec §6, PlanCanvas onRemoveLastVertex): the trace's last
   *  point goes; a wall run's last click is undone (K2) and the run goes on from the corner before —
   *  at its first corner the run ends. */
  const drawingOpen = !!region?.length || (mode === "walls" && !!runNodeId);
  const removeLastPoint = () => {
    if (region) {
      if (region.length) setRegion(region.slice(0, -1));
      return;
    }
    if (mode !== "walls" || !runNodeId) return;
    const trail = runTrail.current;
    const top = trail[trail.length - 1];
    runTrail.current = trail.slice(0, -1);
    if (top?.after && hist.present === top.after) hist.undo();
    setRunNodeId(runTrail.current[runTrail.current.length - 1]?.nodeId ?? null);
  };

  const onPick = (p: Point, clicks = 1) => {
    // Calibration owns the click while it is running — before the wall tools, so a stray click
    // during it marks a measurement instead of starting a wall nobody asked for.
    if (calib) {
      if (!calib.from) setCalib({ from: p, to: null });
      else if (!calib.to) setCalib({ from: calib.from, to: p });
      return;
    }

    // A burst of clicks (lib/studio/draw-keys.ts drawClick, EVE-204): the second click of a
    // double-click finishes the drawing open, and the third of a triple-click starts nothing.
    const burst = drawClick(clicks, !!region || (mode === "walls" && !!runNodeId));
    if (region) {
      // A double-click finishes the trace (spec §6): its first click put the last point, the second
      // adds none.
      if (burst === "finish") {
        if (region.length >= 3) finishRegion(region);
        return;
      }
      // Clicking back near the first vertex closes the boundary, exactly like Enter — the outline
      // tool elsewhere in this canvas already works this way; this is the same affordance for a
      // freehand region. Distance is compared in mm, using a threshold that itself tracks the current
      // zoom (see closeSnapMmRef), so "near" means the same 16px at any scale.
      if (region.length >= 3 && Math.hypot(p.x - region[0].x, p.y - region[0].y) <= closeSnapMmRef.current) {
        finishRegion(region);
        return;
      }
      // Back on what the trace started on: it closes ALONG it (spec §2, EVE-157) — the click on any of
      // its join points finishes, and only the new sides were drawn. One that would cross itself or go
      // into what it joins is refused (DECIDE 5), the point not added.
      const close = traceClose(p);
      if (close) {
        if (close.refusal) setHint(joinedRefusal(close));
        else finishClosedTrace([...region, p], close);
        return;
      }
      setRegion([...region, p]);
      return;
    }

    if (mode === "walls") {
      // A double-click ends the run (spec §6, "End an open line"): its first click put the corner.
      if (burst === "finish") {
        setRunNodeId(null);
        return;
      }
      // The third click of that burst finds no run open: it starts none on the corner just ended.
      if (burst === "none") return;
      // Clicking an existing corner reuses it rather than stacking a new one on top — this is how
      // walls come to share endpoints, and therefore how enclosed areas ever get detected. A click on
      // a wall's MIDDLE (no corner near) splits that wall there and runs from the new corner — a T,
      // so the room it closes is found like any other (lib/venues/wall-split.ts).
      let base = structure;
      let at = p;
      if (!structure.nodes.some((n) => Math.hypot(n.x - p.x, n.y - p.y) <= 250)) {
        const onWall = wallUnder(structure, p, closeSnapMmRef.current * 0.75);
        const cut = onWall ? splitWall(structure, onWall.wallId, onWall.t) : null;
        if (cut && "error" in cut) {
          // Inside a door: no corner at all — one left loose on the wall's line would close nothing.
          setHint(cut.error);
          return;
        }
        if (cut) {
          base = cut.structure;
          const corner = cut.structure.nodes.find((n) => n.id === cut.nodeId)!;
          at = { x: corner.x, y: corner.y };
        }
      }
      const { structure: withNode, nodeId } = addNode(base, at);
      const walled = runNodeId ? addWall(withNode, runNodeId, nodeId, wallKind) : withNode;
      // The drawing's "קיר חדש" height, written onto the wall just drawn (blank = the room's).
      const fresh = walled.walls.length > withNode.walls.length ? walled.walls[walled.walls.length - 1] : null;
      const nextStructure = fresh && newWallHeightMm ? setWallHeight(walled, fresh.id, newWallHeightMm) : walled;
      editStructure(() => nextStructure);
      const step = { nodeId, before: hist.present };
      runTrail.current = runNodeId ? [...runTrail.current, step] : [step];
      setRunNodeId(nodeId);

      // A wall that just closed a loop back onto itself created a brand new room — offer to name
      // it right away instead of making the designer end the run, switch to "zones" mode, and
      // click inside it separately. Compared against `base` — the plan just before this wall, AFTER
      // any split the click made: a split adds a corner to the room next door, and against the
      // pre-click faces that room would look new (lib/venues/wall-edit.ts newFaceAfter).
      if (!draftZone) {
        const newFace = newFaceAfter(base, nextStructure);
        if (newFace) {
          setDraftZone({ source: { type: "face", anchor: polygonCentroid(newFace.boundary) }, name: "", kind: "hall" });
        }
      }
      return;
    }

    // A trace's double-click finish leaves the mode on "zones" (finishRegion), and so does a close on
    // its first point or along what it started on (EVE-157), made by the FIRST click of a double-click:
    // neither the second click of that burst nor the third may name the room under it in place of the
    // area just traced.
    if (mode === "zones" && burst !== "none" && clicks === 1) tryNameEnclosedFace(p);
  };

  // Clicking an already-enclosed, not-yet-named area starts naming it — pulled out so both the old
  // "zones" mode (still reachable mid-region, or from anywhere else that calls onPick) and a plain
  // select-mode click on the canvas (see onCanvasClick below) share the one rule for what counts as
  // "click a room to name it", instead of a dedicated mode being the only door to it.
  const isZoneFace = (face: Face): boolean =>
    resolved.some((r) => r.zone.source.type === "face" && faceAt(faces, r.zone.source.anchor) === face);
  const tryNameEnclosedFace = (p: Point): boolean => {
    const face = faceAt(faces, p);
    if (!face) return false; // nothing enclosed here — the region tool is the way to name open ground
    if (isZoneFace(face)) return false;
    setDraftZone({ source: { type: "face", anchor: p }, name: "", kind: "hall" });
    return true;
  };

  /** A closed shape laid wall to wall in `material`, WITHOUT naming it a zone (the user, 2026-10-17):
   *  a surface that follows the walls round it. A shape that already has one changes its material
   *  instead of growing a second floor on the first. */
  const layInFace = (face: Face, material: SurfaceMaterial) => {
    const existing = surfaceFilling(structure, face, faces);
    if (existing) {
      editStructure((s) => updateFeature(s, existing.id, surfaceMaterialPatch(existing, material)));
      setSelection([{ kind: "feature", id: existing.id }]);
      return;
    }
    const { structure: next, featureId } = addSurfaceUnder(structure, surfaceInFace(face, material));
    editStructure(() => next);
    setSelection([{ kind: "feature", id: featureId }]);
    setHint(`השטח הסגור נפרש ב${SURFACE_MATERIAL_LABEL[material]} · המשטח צמוד לקירות שסביבו`);
  };

  /** The draft's other answer: not a zone, a surface — the closed shape filled, or the trace laid. */
  const saveDraftSurface = (material: SurfaceMaterial) => {
    if (!draftZone) return;
    const src = draftZone.source;
    if (src.type === "face") {
      const face = faceAt(faces, src.anchor);
      if (face) layInFace(face, material);
      // Mid wall-run (a wall that closed a loop): keep drawing, nothing to select.
      if (mode === "walls") setSelection([]);
    } else {
      // A trace, or the area round the features picked — laid as a free surface of that outline.
      const boundary = src.type === "region" ? src.boundary : (draftBoundary ?? []);
      if (boundary.length >= 3) {
        const { structure: next, featureId } = addSurfaceUnder(structure, surfaceFromBoundary(boundary, material, src.type === "region" ? src.edgeCurves : undefined));
        editStructure(() => next);
        setSelection([{ kind: "feature", id: featureId }]);
      }
      setMode("select");
    }
    setDraftZone(null);
  };

  /** The draft's third answer: a BUILDING — the closed shape (or the trace) as a roofed block of the
   *  typed height, not a zone (lib/venues/face-surfaces.ts; the user, 2026-10-30: the service block
   *  between אמרה's halls). A shape that already holds one gets its height changed instead. */
  const saveDraftBuilding = (heightMm: number) => {
    if (!draftZone) return;
    const src = draftZone.source;
    if (src.type === "face") {
      const face = faceAt(faces, src.anchor);
      if (face) {
        const existing = buildingFilling(structure, face, faces);
        if (existing) {
          editStructure((s) => updateFeature(s, existing.id, { heightMm }));
          setSelection([{ kind: "feature", id: existing.id }]);
        } else {
          const { structure: next, featureId } = addFeature(structure, buildingInFace(face, heightMm));
          editStructure(() => next);
          setSelection([{ kind: "feature", id: featureId }]);
          setHint("השטח הסגור הוא עכשיו מבנה עם תקרה · צמוד לקירות שסביבו, נעול במקומו");
        }
      }
      if (mode === "walls") setSelection([]);
    } else {
      const boundary = src.type === "region" ? src.boundary : (draftBoundary ?? []);
      if (boundary.length >= 3) {
        const { structure: next, featureId } = addFeature(structure, buildingFromBoundary(boundary, heightMm, src.type === "region" ? src.edgeCurves : undefined));
        editStructure(() => next);
        setSelection([{ kind: "feature", id: featureId }]);
      }
      setMode("select");
    }
    setDraftZone(null);
  };

  /** "ציור חופשי" in the flyout's ground section: the freehand trace, for a surface. */
  const startSurfaceDraw = () => {
    setMode("zones");
    setRegionFor("surface");
    setSelection([]);
    setDraftZone(null);
    setArmedToolId(null);
    setRegion([]);
  };

  /** "בריכה · ציור חופשי": the same freehand trace, laid in water the moment it closes. */
  const startPoolDraw = () => {
    startSurfaceDraw();
    setRegionFor("water");
  };

  /** A feature's outline — points, bows and radii — rewritten by the outline editor (2026-11-07):
   *  read off the feature as drawn (featureEditOutline), written back flat and unturned (asOutline),
   *  amended into one entry while a handle is dragged. Any pool, surface or building out for editing,
   *  a rectangle or an oval too: the first edit makes it a drawn outline of the same shape. */
  const editFeatureShape = (id: string, fn: (s: OutlineShape) => OutlineShape, during: "drag" | "edit" = "edit") => {
    const apply = (s: VenueStructure) => {
      const f = s.features.find((x) => x.id === id);
      if (!f) return s;
      const next = fn(featureEditOutline(f));
      return updateFeature(s, id, asOutline(next.outline, next.edgeCurves, next.corners));
    };
    if (during === "drag") dragStructure(apply);
    else editStructure(apply);
  };

  const saveDraftZone = () => {
    if (!draftZone || !draftZone.name.trim()) return;
    const zone = newZone(venueId, draftZone.kind, draftZone.source, draftZone.name.trim());
    editZones((z) => [...z, zone]);
    setDraftZone(null);
    setSelection([{ kind: "zone", id: zone.id }]);
  };

  /** "הגדרה כאזור" — the selected features named as a zone of their own, without drawing round them
   *  (the user, 2026-10-17: the חופות at אמרה). The zone is the area round them, a margin wide, and
   *  follows them (lib/venues/feature-zones.ts). The draft asks its name like any other; the
   *  features stay selected under it, so what it is made of is lit while it is named. */
  const startFeatureZone = (ids: string[]) => {
    if (ids.length === 0) return;
    setSelection(ids.map((id) => ({ kind: "feature" as const, id })));
    setDraftZone({ source: { type: "features", featureIds: ids, marginMm: ZONE_MARGIN_MM }, name: "", kind: "canopy" });
  };

  /** "הגדרה כעמודים": the picked stacks of footprints become columns, one undo step, and the
   *  columns are the selection (each keeps its plinth's id — lib/venues/column.ts). */
  const defineAsColumns = (ids: string[]) => {
    const made = defineColumns(structure, ids).ids;
    if (made.length === 0) return;
    editStructure((s) => defineColumns(s, ids).structure);
    setSelection(made.map((id) => ({ kind: "feature" as const, id })));
    setHint(made.length === 1 ? "הוגדר עמוד" : `הוגדרו ${made.length} עמודים`);
  };

  /** A features zone re-made of the selection — how a feature is added to one, or taken out. */
  const setZoneFeatures = (zoneId: string, ids: string[]) => {
    const zone = zones.find((z) => z.id === zoneId);
    if (!zone || zone.source.type !== "features" || ids.length === 0) return;
    patchZone(zoneId, { source: { ...zone.source, featureIds: ids } });
    setHint(`האזור ״${zone.name || "ללא שם"}״ מוגדר עכשיו לפי ${ids.length === 1 ? "אלמנט אחד" : `${ids.length} אלמנטים`}`);
  };

  const patchZone = (id: string, patch: Partial<Zone>) => zoneWrites(hist, id).apply(patch);
  const removeZone = (id: string) => {
    editZones((zs) => zs.filter((z) => z.id !== id));
    setSelection((s) => s.filter((r) => !(r.kind === "zone" && r.id === id)));
  };

  /** Opens a zone's edit dialog (the ✎ on its row). The zone is selected as well, so the tint
   *  behind the scrim is the one being edited and its outline handles are waiting when it closes. */
  const editZone = (zoneId: string) => {
    if (readOnly) return;
    setSelection([{ kind: "zone", id: zoneId }]);
    setEditingZoneId(zoneId);
  };

  const venue = venues.find((v) => v.id === venueId);

  // ── The traced-over floor plan (F-3.5 / F-3.4) ──────────────────────────────────────────────
  //
  // Held locally as well as on the venue because dragging it fires per pointer-move; the server
  // sees the result of a gesture, not the gesture. Same reason the wall graph has a history.
  const [underlay, setUnderlay] = useState<PlanUnderlay | undefined>(undefined);
  // Locked by default, and that is the whole safety of the feature: once walls have been traced
  // onto the image, nudging the image invalidates every one of them, silently. So moving it is a
  // thing you turn on, not a thing you can do by accident.
  const [underlayUnlocked, setUnderlayUnlocked] = useState(false);
  // null = not calibrating. `from` set, `to` null = one point marked, waiting for the second.
  const [calib, setCalib] = useState<{ from: Point | null; to: Point | null } | null>(null);
  const [calibAnswer, setCalibAnswer] = useState("");
  const [underlayBusy, setUnderlayBusy] = useState(false);
  const [underlayNote, setUnderlayNote] = useState<string | null>(null);
  // A freshly-picked file waiting on the crop modal — null closes it. Set from the file input's
  // onChange instead of uploading straight away, so nothing reaches storage until "סיום".
  const [cropFile, setCropFile] = useState<File | null>(null);
  // The "pick an existing plan instead" list, collapsed by default — only the empty state offers it.
  const [pickerOpen, setPickerOpen] = useState(false);
  // The locked plan is pointer-transparent — that is what keeps it from being nudged — which also
  // left it with no answer at all when clicked: unlocking or removing it was a control in the side
  // panel nobody thought to look for. So a click that lands on the plan and nothing else gets the
  // Canva answer: a small bar with the unlock right there. It docks at the TOP of the canvas, not
  // at the pointer — at the pointer it sat on the very plan (and the walls traced over it) that
  // the designer had just clicked to look at.
  const [underlayChip, setUnderlayChip] = useState(false);
  const underlayChipRef = useRef<HTMLDivElement>(null);

  // Re-seeded when the property or its stored underlay changes — adjusted during render (React's
  // own pattern for state that follows a prop), so the old image never paints for a frame.
  const [underlayFor, setUnderlayFor] = useState<{ venueId: string; underlay: PlanUnderlay | undefined } | null>(null);
  if (underlayFor?.venueId !== venueId || underlayFor.underlay !== venue?.plan.underlay) {
    setUnderlayFor({ venueId, underlay: venue?.plan.underlay });
    setUnderlay(venue?.plan.underlay);
    setUnderlayUnlocked(false);
    setUnderlayChip(false);
    setCalib(null);
    setUnderlayNote(null);
    setCropFile(null);
    setPickerOpen(false);
  }

  // Other venues in the studio that already have a plan photo — reusing one skips a re-upload (and
  // a re-photograph) when two properties share the same source drawing. `venues` already comes from
  // fetchVenues(), already scoped to what this member can see, so no extra fetch or access check.
  const reusableUnderlays = venues.filter((v) => v.id !== venueId && v.plan.underlay?.url);

  /** Write the plan back to the venue. Separate from saveVenuePlan (walls and zones): this is the
   *  venue RECORD, and it needs `manager` where the graph needs `editor`. */
  const persistUnderlay = useCallback(
    async (next: PlanUnderlay | undefined) => {
      if (!venue || readOnly) return;
      try {
        const list = await saveVenue({ ...venue, plan: { ...venue.plan, underlay: next } });
        setVenues(list);
      } catch {
        // Put the stored version back rather than leaving the screen showing a placement that was
        // never saved — a plan that looks moved but reverts on reload is worse than one that never
        // moved, because the walls traced in between would be against a position nobody has.
        setUnderlay(venue.plan.underlay);
        setUnderlayNote("לא ניתן לשמור את תוכנית הרקע - נסו שוב");
      }
    },
    [venue],
  );

  const onUploadUnderlay = async (file: File) => {
    const problem = fileProblem(file);
    if (problem) {
      setUnderlayNote(problem);
      return;
    }
    setUnderlayBusy(true);
    setUnderlayNote(null);
    try {
      const { url } = await uploadFile(file, "underlay");
      // The image's own proportions decide the placement, so it never arrives stretched — and a
      // stretched underlay cannot be made true by any later calibration.
      const { width, height } = await imageSize(url);
      const placed = placeUnderlay(url, file.name, width, height);
      setUnderlay(placed);
      setUnderlayUnlocked(true); // it has just landed in the middle of the plane; it needs placing
      await persistUnderlay(placed);
      setUnderlayNote("כעת כיילו: סמנו קטע שאורכו ידוע לכם");
    } catch {
      setUnderlayNote("ההעלאה נכשלה - נסו שוב");
    } finally {
      setUnderlayBusy(false);
    }
  };

  // Reuse another venue's plan photo instead of uploading again. No upload call at all — the bytes
  // already exist at that URL; only the placement is fresh, since a source venue's x/y/scale/rotation
  // was calibrated for THAT property's plane and means nothing on this one (this venue still needs
  // its own calibration afterward, same as any new underlay).
  const reuseUnderlay = async (source: Venue) => {
    const u = source.plan.underlay;
    if (!u?.url) return;
    setPickerOpen(false);
    setUnderlayBusy(true);
    setUnderlayNote(null);
    try {
      const { width, height } = await imageSize(u.url);
      const placed = placeUnderlay(u.url, u.fileName, width, height);
      setUnderlay(placed);
      setUnderlayUnlocked(true);
      await persistUnderlay(placed);
      setUnderlayNote("כעת כיילו: סמנו קטע שאורכו ידוע לכם");
    } finally {
      setUnderlayBusy(false);
    }
  };

  const patchUnderlay = (patch: Partial<PlanUnderlay>) =>
    setUnderlay((u) => (u ? { ...u, ...patch } : u));

  const removeUnderlay = async () => {
    setUnderlay(undefined);
    setUnderlayUnlocked(false);
    setCalib(null);
    await persistUnderlay(undefined);
  };

  /** Second click of a calibration: ask for the real length, apply it, save. */
  const finishCalibration = (from: Point, to: Point, answer: string) => {
    if (!underlay) return;
    // Entered in metres, because that is the unit a designer reads off a plan and says out loud.
    const metres = Number(answer.replace(",", "."));
    const result: CalibrationResult = calibrateUnderlay(underlay, from, to, metres * 1000);
    if (!result.ok) {
      setUnderlayNote(result.reason);
      return;
    }
    setUnderlay(result.underlay);
    setCalib(null);
    setUnderlayNote(null);
    void persistUnderlay(result.underlay);
  };
  const namedFaces = resolved.filter((r) => r.zone.source.type === "face" && !r.detached).length;
  const unnamed = Math.max(0, faces.length - namedFaces);
  const activeMode = MODES.find((m) => m.id === mode)!;
  const runNode = runNodeId ? structure.nodes.find((n) => n.id === runNodeId) : null;
  const selectedZoneIds = selection.filter((s) => s.kind === "zone").map((s) => s.id);
  const soleZoneId = selection.length === 1 && selection[0].kind === "zone" ? selection[0].id : null;
  // Read live from the resolved list, so the dialog shows every edit as it lands and closes by
  // itself if an undo takes the zone away.
  const editingZone = editingZoneId ? resolved.find((r) => r.zone.id === editingZoneId) : undefined;
  const isSelectMode = mode === "select";
  // Selecting, dragging, resizing, placing — none of it for a viewer (lib/venues/access.ts): the plan
  // is shown, panned and zoomed, and that is all.
  const acts = isSelectMode && !readOnly;
  // Placing something: the next click is the canvas's, not a feature's (see NEVER).
  const placing = !!armedTool || !!calib;
  // The one freehand zone whose outline is open for editing: exactly one zone selected, and drawn
  // freehand (a face zone is reshaped through its walls, which the canvas already hands you).
  const editableRegion =
    isSelectMode && selection.length === 1 && selection[0].kind === "zone"
      ? zones.find((z) => z.id === selection[0].id && z.source.type === "region")
      : undefined;
  // The zones made of features, with the members still on the plan — the bar's "אזור" offers to re-make
  // one of them out of the selection.
  const featureZones = zones.flatMap((z) =>
    z.source.type === "features" ? [{ id: z.id, name: z.name, featureIds: presentFeatureIds(structure.features, z.source.featureIds) }] : [],
  );
  // The free surface open for point editing — gone the moment it is not the one thing selected.
  const outlineSurface =
    outlineEditId && isSelectMode && selection.length === 1 && selection[0].kind === "feature" && selection[0].id === outlineEditId
      ? structure.features.find((f) => f.id === outlineEditId && canEditOutline(f))
      : undefined;
  if (outlineEditId && !outlineSurface) setOutlineEditId(null);
  // The outline out for editing as its points, bows and radii — a feature's read off its drawing,
  // a region's off its source — and which one it is, so a new one starts with nothing picked.
  const surfaceShape = useMemo(() => (outlineSurface ? featureEditOutline(outlineSurface) : null), [outlineSurface]);
  const regionEditShape = editableRegion?.source.type === "region" ? regionShape(editableRegion.source) : null;
  const outlineShapeKey = editableRegion ? `z:${editableRegion.id}` : outlineSurface ? `f:${outlineSurface.id}` : null;
  const [outlinePartFor, setOutlinePartFor] = useState<string | null>(null);
  if (outlinePartFor !== outlineShapeKey) {
    setOutlinePartFor(outlineShapeKey);
    setOutlinePart(null);
  }
  // The outline's handles and its bar, one set of verbs whichever host it is.
  const outlineEdit = editableRegion
    ? (fn: (s: OutlineShape) => OutlineShape, during: "drag" | "edit" = "edit") => editRegionShape(editableRegion.id, fn, during)
    : outlineSurface
      ? (fn: (s: OutlineShape) => OutlineShape, during: "drag" | "edit" = "edit") => editFeatureShape(outlineSurface.id, fn, during)
      : null;
  const outlineShapeNow = regionEditShape ?? surfaceShape;
  useEffect(() => {
    outlineKeys.current = {
      part: outlineShapeNow ? outlinePart : null,
      removePoint: outlineEdit
        ? (i: number) => {
            outlineEdit((s) => removeShapePoint(s, i));
            setOutlinePart(null);
          }
        : null,
    };
  });
  const outlineOfSurface = useMemo(() => (outlineSurface ? featureWorldOutline(outlineSurface) : null), [outlineSurface]);

  // ⚠ NOTHING FRAMES ITSELF ON SELECTION HERE, and that is deliberate. Picking a stage, a bar or a
  // pool on the plan used to travel the view onto it, on the argument that you were about to edit
  // it — but the object was already under the pointer that just clicked it, so the move started
  // from "I can see this" and every one of them was the screen taking the view away from wherever
  // the designer had put it. Ten placements in a row is ten unasked-for journeys.
  //
  // The zone list was the last exception — a click on a row flew the canvas onto the zone — and
  // the user asked for it to go (2026-10-16): a row click now only selects, and the ✎ beside it
  // opens the zone's fields in a dialog. Framing on the row comes back only if asked for.
  const graphSelection = useMemo(
    () =>
      selection
        .filter((s): s is PlanSelection & { kind: "node" | "wall" } => s.kind === "node" || s.kind === "wall")
        .map((s) => ({ kind: s.kind, id: s.id })),
    [selection],
  );

  // One placement path for everything the flyout, a drag and a zone's quick-add can put on the plan.
  // A tool that carries a catalog row places THAT — its name, its shape and its three measurements
  // — rather than the rough box a kind alone can offer; a bar built in the shape of a ח arrives as a
  // ח instead of as a rectangle the designer then has to reshape by hand in every venue they own.
  const placeTool = (tool: AddTool, p: Point) => {
    if (!tool.kind) {
      addOpeningNear(p, tool.id === "window" ? "window" : "door");
      return;
    }
    if (tool.kind === "led") {
      // "פס לד חופשי": this click is its start, the next its end; else the nearest wall or side.
      if (tool.id === "led-run") {
        setLedRun(true);
        setRodFrom(p);
      } else addLedNear(p);
      return;
    }
    if (tool.kind === "curtain") {
      // "וילון על מוט": this click is the first post; the rest are drawn on the canvas.
      if (tool.id === "curtain-rod") setRodFrom(p);
      else addCurtainNear(p);
      return;
    }
    // A ground clicked inside a closed shape that is not a zone fills that shape, wall to wall — the
    // way to pave a path or plant a bed outlined with boundary lines. Inside a zone (its floor is the
    // zone's own "משטח") or on open ground it lays a piece to size, as before.
    if (tool.kind === "surface" && tool.surface) {
      const face = faceAt(faces, p);
      if (face && !isZoneFace(face)) {
        layInFace(face, tool.surface);
        return;
      }
    }
    // A pool is put down in the shape picked (lib/venues/pool.ts) — or, for "ציור חופשי", traced.
    if (tool.kind === "pool" && tool.pool === "free") {
      startPoolDraw();
      return;
    }
    const { structure: next, featureId } = addFeature(
      structure,
      tool.kind === "pool" && tool.pool && tool.pool !== "free"
        ? newPoolFeature(tool.pool, p)
        : tool.kind === "seating"
        ? newSeatingFeature(p, tool.chair)
        : tool.kind === "item" && tool.product
        ? newItemFeature(tool.product, p)
        : tool.kind === "table" && tool.product
        ? newTableFeature(tool.product, p, nextTableNumber(structure.features))
        : tool.product
          ? newFeatureFromProduct(tool.kind, tool.product, p)
          : newFeature(tool.kind, p, tool.plant ?? tool.surface),
    );
    // A stage lands with no flights, as the sketch's does (2026-10-30, the user: "put nothing"):
    // they are clicked onto its sides from the bar.
    editStructure(() => next);
    setSelection([{ kind: "feature", id: featureId }]);
  };

  /** The venue's curtain (lib/venues/curtain.ts) hung along the whole of the nearest wall, on the
   *  side of it the click fell — the bar shortens the stretch. A boundary line takes none; a bowed
   *  wall takes one round its bow. */
  const addCurtainNear = (p: Point) => {
    const hit = nearestWall(structure, p);
    const wall = hit ? structure.walls.find((w) => w.id === hit.wallId) : null;
    // …or the nearest SIDE of a building or a tall feature, when that is nearer (spec 2026-11-07
    // §6.1, lib/studio/rail.ts sideCandidates): hung from its height, on the side the click fell.
    const side = nearestSideRail(sideCandidates(structure.features), p);
    const onWall = !!hit && !!wall && wall.kind !== "edge";
    if (side && (!onWall || side.distanceMm < hit!.distanceMm)) {
      const made = newRailCurtain(structure, side.rail);
      if (!made) return;
      const { structure: next, featureId } = addFeature(structure, made);
      editStructure(() => next);
      setSelection([{ kind: "feature", id: featureId }]);
      return;
    }
    if (!hit || !wall || wall.kind === "edge") {
      setHint("וילון נתלה על קיר או על צד של מבנה - לחצו לידו, או ״וילון על מוט״");
      return;
    }
    const made = newCurtain(structure, wall.id, p);
    if (!made) return;
    const { structure: next, featureId } = addFeature(structure, made);
    editStructure(() => next);
    setSelection([{ kind: "feature", id: featureId }]);
  };

  /** "וילון על מוט" drawn: the venue's curtain on a free-standing rod at the rod's height (spec
   *  2026-11-07 §6.2 — 2.4 m under open sky; the bar types another). */
  /** The venue's LED strip (lib/venues/led.ts) along the nearest wall at the floor line, or the nearest
   *  side of anything with height (a stage's deck edge, a bar's counter, a pergola's beam), whichever is
   *  nearer — the whole of it; the bar shortens it and sets its height. A boundary line takes none. */
  const addLedNear = (p: Point) => {
    const hit = nearestWall(structure, p);
    const wall = hit ? structure.walls.find((w) => w.id === hit.wallId) : null;
    const rail = ledDropRail(structure, p, hit && wall && wall.kind !== "edge" ? hit : null, ledSideCandidates(structure.features), 0, (t) => t !== "run");
    const made = rail ? newLedFeature(structure, rail) : null;
    if (!made) {
      setHint("פס לד רץ לאורך קיר או צד של אלמנט - לחצו לידו, או ״פס לד חופשי״");
      return;
    }
    const { structure: next, featureId } = addFeature(structure, made);
    editStructure(() => next);
    setSelection([{ kind: "feature", id: featureId }]);
  };

  const finishRod = (points: Point[]) => {
    // "פס לד חופשי" drawn: a run between its two ends, under the roof there or at a rod's height.
    if (ledRun) {
      setLedRun(false);
      setRodFrom(null);
      const run = ledRunRail(points, defaultRailHeight(points[0], roofHeightAt(structure, resolved)));
      const made = run ? newLedFeature(structure, run) : null;
      if (!made) return;
      const { structure: next, featureId } = addFeature(structure, made);
      editStructure(() => next);
      setSelection([{ kind: "feature", id: featureId }]);
      return;
    }
    setRodFrom(null);
    // Under a roof the rod starts at it — a zone's ceiling, a building's, the pergola it stands
    // under (lib/venues/roofs.ts); under open sky, the rod's 2.4 m.
    const roof = roofHeightAt(structure, resolved);
    const made = newRailCurtain(structure, withNewRodHeight({ type: "rod", points, heightMm: defaultRailHeight(points[0], roof) }, roof));
    if (!made) return;
    const { structure: next, featureId } = addFeature(structure, made);
    editStructure(() => next);
    setSelection([{ kind: "feature", id: featureId }]);
  };

  /** A door — or a window, the same opening with glass in it (StructureEntrance.kind) — hung on
   *  the nearest wall where the click fell. A new window is a ויטרינה: glass from the floor to the
   *  wall's top, as אמרה's halls are glazed; the bar gives it a sill and a head. */
  const addOpeningNear = (p: Point, kind: "door" | "window") => {
    const hit = nearestWall(structure, p);
    if (!hit) return;
    const wall = structure.walls.find((w) => w.id === hit.wallId);
    if (!wall || wall.kind === "edge") return; // a boundary line is not something you hang a door on
    const { structure: next, entranceId } = addEntrance(
      structure,
      kind === "window"
        ? { wallId: hit.wallId, distanceMm: hit.distanceMm, widthMm: 2000, swingInward: false, doubleDoor: false, kind: "window" }
        : { wallId: hit.wallId, distanceMm: hit.distanceMm, widthMm: 1600, swingInward: true, doubleDoor: true },
    );
    editStructure(() => next);
    setSelection([{ kind: "door", id: entranceId }]);
  };

  // What an armed add-toolbar button means once the next canvas click reports a point — the same
  // placement path the old right-click menu items called, now behind one-shot arming instead of a
  // menu that already had the point in hand. Always disarms after one placement, matching how the
  // menu closed itself the moment you picked something.
  const placeArmedTool = (p: Point) => {
    if (!armedTool) return;
    placeTool(armedTool, p);
    setArmedToolId(null);
  };

  // A plain click on empty canvas, in select mode. With a tool armed it places it (unchanged); with
  // none armed, it's now also how a room gets named — landing inside an enclosed, unnamed area
  // starts naming it, the same thing the old dedicated "zones" mode's own click did. That mode's own
  // top-level toggle is gone (see the header row above); this is what keeps "click a room to name
  // it" reachable without it, straight from the mode you're already in for everything else.
  const onSelectModeCanvasClick = (p: Point) => {
    if (armedTool) { placeArmedTool(p); return; }
    if (tryNameEnclosedFace(p)) return;
    const onLockedPlan =
      !!underlay?.url && !underlayUnlocked && !calib && pointInPolygon(p, underlayCorners(underlay));
    setUnderlayChip(onLockedPlan);
  };

  // The rail's two drawing buttons (app/(app)/halls/halls-rail.tsx) — what the toolbar's "שרטוט"
  // and the zone panel's "שרטוט אזור חדש" did. Pressed again, drawing walls goes back to selecting.
  const startWalls = () => {
    if (mode === "walls") {
      setMode("select");
      setRunNodeId(null);
      return;
    }
    setMode("walls");
    setRunNodeId(null);
    setRegion(null);
    setDraftZone(null);
    setArmedToolId(null);
    setSelection([]);
  };
  startWallsRef.current = startWalls;
  // A lone zone selected: what its quick bar says about it.
  const zoneQuick: ZoneQuick | null = (() => {
    if (!soleZoneId) return null;
    const r = resolved.find((z) => z.zone.id === soleZoneId);
    if (!r) return null;
    const facts = [
      ZONE_KIND_LABEL[r.zone.kind],
      `${Math.round(zoneAreaM2(r))} מ״ר`,
      isOpenAir(r.zone) ? "פתוח לשמיים" : `תקרה ${Math.round(r.zone.ceilingHeightMm / 10)} ס״מ`,
      r.zone.capacity?.seated ? `${r.zone.capacity.seated} מושבים` : null,
    ]
      .filter(Boolean)
      .join(" · ");
    return { id: r.zone.id, name: r.zone.name, kind: r.zone.kind, facts, freehand: r.zone.source.type === "region" };
  })();
  // "בחירת הפריטים באזור": a features zone's own members, any other zone the elements standing in it.
  const selectZoneMembers = (id: string) => {
    const r = resolved.find((z) => z.zone.id === id);
    if (!r) return;
    const ids = r.zone.source.type === "features" ? r.zone.source.featureIds : structure.features.filter((f) => pointInPolygon({ x: f.x, y: f.y }, r.boundary)).map((f) => f.id);
    setSelection(ids.map((fid) => ({ kind: "feature" as const, id: fid })));
  };
  // An outline out for editing takes the quick bar's place once a side or a corner is picked on it —
  // or at once for an element's "עריכת הקווים". A freehand zone shows its grips as soon as it is
  // selected, and keeps its own quick bar until a part of its outline is picked.
  const outlineBarShown = !draftZone && !!outlineEdit && !!outlineShapeNow && (!editableRegion || !!outlinePart);
  // The draft's grow answers (spec §3, EVE-157). A trace closed along a traced zone, a free surface,
  // a pool or a building: "הרחבה של A", or "איחוד של A ו־B" when it bridged a second of the same kind
  // (DECIDE 8) — never a zone an event uses (DECIDE 21). A room closed by the walls tool beside a named
  // room: "הרחבה של A", which removes the walls the two share, node to node (DECIDE 19), and their doors.
  // The grown outline, once per draft (not per render: the plan re-renders on every drag frame).
  const draftJoin = draftZone?.join;
  const draftGrown = useMemo(() => (draftJoin ? closeJoined(joinTargetsNow(), draftJoin.drawn, { grow: true }) : null), [draftJoin, joinTargetsNow]);
  const draftGrow: DraftGrow[] = (() => {
    const d = draftZone;
    if (!d || readOnly) return [];
    if (d.source.type === "region" && d.join) {
      const grown = draftGrown;
      if (!grown || grown.refusal) return [];
      const on = growSubject(grown.on);
      if (!on) return [];
      const via = grown.via.map(growSubject);
      const same = via.every((v) => v && (on.zoneId ? !!v.zoneId : v.featureKind === on.featureKind));
      if (!same) return [];
      const named = via.filter((v): v is NonNullable<typeof v> => !!v);
      const bookedOne = named.find((v) => v.zoneId && bookedZones.has(v.zoneId));
      const n = bookedOne?.zoneId ? (bookedZones.get(bookedOne.zoneId) ?? 0) : 0;
      // A locked feature is never reshaped nor deleted by a grow (applyGrow): the button says why.
      const lockedOne = [on, ...named].find((v) => v.locked);
      return [
        {
          id: "grow",
          label: named.length ? `איחוד של ${[on, ...named].map((v) => v.label).join(" ו־")}` : `הרחבה של ${on.label}`,
          note: named.length ? `${named.map((v) => v.label).join(", ")} ${named.length > 1 ? "יימחקו ויצורפו" : "יימחק ויצורף"} ל${on.label}` : `השטח החדש יצורף ל${on.label}`,
          blocked: lockedOne
            ? `יש נעילה על ${lockedOne.label} - שחררו אותה כדי ${named.length ? "לאחד" : "להרחיב"}`
            : bookedOne
              ? `האזור ${bookedOne.label} משויך ${n === 1 ? "לאירוע אחד" : n > 1 ? `ל־${n} אירועים` : "לאירועים"} - אי אפשר לאחד אותו`
              : undefined,
          onGrow: () => applyGrow(grown),
        },
      ];
    }
    if (d.source.type === "face" && mode === "walls") {
      const face = faceAt(faces, d.source.anchor);
      if (!face) return [];
      return resolved.flatMap((r) => {
        if (r.zone.source.type !== "face") return [];
        const other = faceAt(faces, r.zone.source.anchor);
        if (!other || other === face) return [];
        const wallIds = sharedWalls(structure, face, other);
        if (!wallIds.length) return [];
        const openings = structure.entrances.filter((e) => wallIds.includes(e.wallId)).length;
        const name = r.zone.name || "החדר";
        return [
          {
            id: `walls:${r.zone.id}`,
            label: `הרחבה של ${name}`,
            note: `קירות שיוסרו: ${wallIds.length}${openings ? ` · ${openings === 1 ? "פתח אחד בקיר יוסר" : `${openings} פתחים בקיר יוסרו`}` : ""}`,
            onGrow: () => {
              editStructure((st) => wallIds.reduce((acc, id) => removeWall(acc, id), st));
              setDraftZone(null);
              setHint(`השטח החדש צורף ל${name}`);
            },
          },
        ];
      });
    }
    return [];
  })();

  const selectionProps: Omit<HallsSelectionProps, "part"> = {
    selection,
    structure,
    // Every edit the bar makes, and a colour dragged in its picker as ONE undo step (EVE-167).
    writes: planWrites,
    roofOf: (pt) => roofHeightAt(structure, resolved)(pt),
    onDelete: deleteSelection,
    onDuplicate: featureSelection.length > 0 ? duplicateSelection : undefined,
    onClose: () => setSelection([]),
    onRestack: (how) => restackSelection(how),
    canRestack: (how) => canRestack(structure, featureSelection, how),
    onAlign: alignFeatures,
    onAlignPreview: setAlignPreview,
    onLock: (locked) => setLocked(featureSelection, locked),
    activeEdge,
    edgePick,
    wallDistance,
    doors,
    onSelectEdge: selectEdgeItem,
    onEdgeChange: changeEdge,
    onRemoveEdge: removeEdge,
    onFillEdges: fillEdges,
    onStartEdge: startEdge,
    draftZone,
    draftGrow,
    onDraftZoneChange: (patch) => draftZone && setDraftZone({ ...draftZone, ...patch }),
    featureZones,
    onFeatureZone: startFeatureZone,
    onSetZoneFeatures: setZoneFeatures,
    onSaveDraftZone: saveDraftZone,
    onDraftSurface: saveDraftSurface,
    onDraftBuilding: saveDraftBuilding,
    onCancelDraftZone: () => setDraftZone(null),
    outlineEditId: outlineSurface?.id ?? null,
    onToggleOutline: (id) => setOutlineEditId((cur) => (cur === id ? null : id)),
    onDefineColumns: defineAsColumns,
    onCopy: copySelection,
    onCut: cutSelection,
    onSelectOpening: (id) => setSelection([{ kind: "door", id }]),
    onSplitWallMiddle: (wallId) => {
      const r = splitWall(structure, wallId, 0.5);
      if ("error" in r) {
        setHint(r.error);
        return;
      }
      editStructure(() => r.structure);
      setSelection([{ kind: "node", id: r.nodeId }]);
    },
    onJoinAtNode: (nodeId) => {
      const r = deleteNode(structure, nodeId);
      if (r.structure !== structure) editStructure(() => r.structure);
      if (r.hint) setHint(r.hint);
      setSelection([]);
    },
    zone: zoneQuick,
    onEditZone: readOnly ? undefined : editZone,
    onSelectZoneMembers: selectZoneMembers,
  };
  // The zones list folds to one line while a NON-zone thing is selected; its folded row unfolds
  // it for THAT selection (a new pick folds it again).
  const [unfoldedFor, setUnfoldedFor] = useState<PlanSelection[] | null>(null);
  const listOpen = !selection.some((s) => s.kind !== "zone") || unfoldedFor === selection;
  const startNewZone = () => {
    setArmedToolId(null);
    setMode("zones");
    setRegionFor("zone");
    setSelection([]);
    setDraftZone(null);
    setRegion([]);
  };
  // A rail tile: the flyout's own contract — the free surface and the free pool start tracing now,
  // anything else is armed (pressed again, disarmed).
  const pickRailTool = (toolId: string) => {
    if (toolId === DRAW_SURFACE_ID) {
      startSurfaceDraw();
      return;
    }
    if (findAddTool(tools, toolId)?.pool === "free") {
      startPoolDraw();
      return;
    }
    // The rail is always in view, so a tile can be pressed mid-drawing: drawing ends first — a
    // tool armed while walls are being drawn showed "click to place" while the click drew a wall.
    if (mode !== "select") {
      setMode("select");
      setRunNodeId(null);
      setRegion(null);
    }
    setArmedToolId((id) => (id === toolId ? null : toolId));
  };
  // Stable for the rail: its build tab memoises each line of tiles (halls-rail.tsx BuildLine), and a
  // new onPick on every render of this screen would draw every visible line again.
  const pickRailToolRef = useRef(pickRailTool);
  pickRailToolRef.current = pickRailTool;
  const onPickRailTool = useCallback((toolId: string) => pickRailToolRef.current(toolId), []);
  // What the armed tool is waiting for — one pill under the canvas's corners (it used to follow the
  // cursor, a re-render on every pointer move).
  const canvasHint = armedTool
    ? `לחצו על התוכנית כדי להניח ${armedTool.label} · Esc לביטול`
    : region !== null
      ? regionFor === "water"
        ? "הקיפו את הבריכה בנקודות · Backspace מוחק נקודה · Enter או לחיצה כפולה לסגירה · Esc לביטול"
        : regionFor === "surface"
          ? "הקיפו את המשטח בנקודות · Backspace מוחק נקודה · Enter או לחיצה כפולה לסגירה · Esc לביטול"
          : "הקיפו בנקודות · Backspace מוחק נקודה · Enter או לחיצה כפולה לסגירה · Esc לביטול"
      : mode !== "select"
        ? activeMode.hint
        : null;
  return (
    <div className={CANVAS_PAGE}>
      {/* ONE card, three columns (2026-11-09, the user's "Studio + Halls" board): the draw + add
          rail at the start, the canvas, the end panel — hairlines between them and no header above:
          the canvas's own strip holds history, zoom and the document menu; the venue, the hints and
          the save state float over the plan (components/canvas-chrome.tsx). */}
      <section className={HALLS_CARD}>
        {!opened ? (
          <HallsPendingColumns />
        ) : listed && !listFailed && !venueId ? (
          <FirstVenue />
        ) : (
          <>
        {!readOnly && (
          <HallsRail
            tools={tools}
            catalogReady={catalog.ready}
            structure={structure}
            armedId={armedTool?.id ?? null}
            drawingWalls={mode === "walls"}
            drawingSurface={region !== null && regionFor === "surface"}
            onDrawWalls={startWalls}
            onNewZone={startNewZone}
            onPick={onPickRailTool}
          />
        )}
          <div
          ref={columnRef}
          className="relative min-h-0 min-w-0 flex-1"
          // Any press outside the locked-plan chip dismisses it; a click that lands on the plan again
          // re-opens it at the new spot (onSelectModeCanvasClick).
          onPointerDownCapture={(e) => {
            if (!underlayChipRef.current?.contains(e.target as Node)) setUnderlayChip(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setUnderlayChip(false);
          }}
        >
          {/* Docked top-centre, clear of the plan. It offers the ACTION, not the state: locked shows
              only "שחרור נעילה", unlocked only "נעילה" — a "רקע נעול" label beside an unlock button
              said the same thing twice. While unlocked it stays up on its own (a dragged plan is
              pointer-captured, so no click reaches onSelectModeCanvasClick to open it), which is
              also what keeps the way back to locked in sight for the whole time it is open. */}
          {underlay?.url && !calib && (underlayChip || underlayUnlocked) && (
            <div
              ref={underlayChipRef}
              role="dialog"
              aria-label="תוכנית רקע"
              className="absolute left-1/2 top-4 z-30 flex -translate-x-1/2 items-center gap-1 rounded-md border border-border bg-canvas p-1 text-xs shadow-lifted"
            >
              <button
                autoFocus={!underlayUnlocked}
                onClick={() => {
                  setUnderlayUnlocked((v) => !v);
                  setUnderlayChip(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1.5 font-semibold text-accent hover:bg-accent-tint focus-visible:bg-accent-tint focus-visible:outline-none"
              >
                {underlayUnlocked ? (
                  <Lock className="h-3.5 w-3.5" strokeWidth={1.6} />
                ) : (
                  <Unlock className="h-3.5 w-3.5" strokeWidth={1.6} />
                )}
                {underlayUnlocked ? "נעילה" : "שחרור נעילה"}
              </button>
              <button
                onClick={() => {
                  setUnderlayChip(false);
                  void removeUnderlay();
                }}
                className="inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1.5 font-semibold text-alert-ink hover:bg-inset focus-visible:bg-inset focus-visible:outline-none"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.6} />
                הסרה
              </button>
            </div>
          )}
          {/* A refusal or a note — the sketch's own toast, for the moment it is read. */}
          {hint && (
            <div className="pointer-events-none absolute inset-x-0 bottom-20 z-20 flex justify-center">
              <p className="rounded-md bg-ink px-3 py-1.5 text-sm text-canvas shadow-dialog">{hint}</p>
            </div>
          )}

            {/* The app's one canvas. It owns the viewport, grid, pan/zoom, snapping, undo buttons and
                the wall graph itself; this screen supplies only the zone tints beneath, the doors
                above, and what a click means in the current mode. */}
          <PlanCanvas
            keepInView={keepInView}
            // Mid-drawing the button is the keys' Backspace (spec §6, K2): the trace's last point, the
            // run's last click; a plain history undo would leave the run going on from a gone corner.
            onUndo={readOnly ? undefined : drawingOpen ? removeLastPoint : hist.undo}
            onRedo={readOnly ? undefined : hist.redo}
            canUndo={hist.canUndo || drawingOpen}
            canRedo={hist.canRedo}
            mode={isSelectMode ? "edit" : "draw"}
            panTool={handTool || readOnly}
            outline={[]}
            edgeCurves={[]}
            selected={[]}
            onSelect={() => setSelection([])}
            onAddVertex={readOnly ? IGNORE_EDIT : onPick}
            onRemoveLastVertex={readOnly ? undefined : removeLastPoint}
            closePreview={
              region && region.length >= 2 && traceStarts.length
                ? (p) => {
                    const c = traceClose(p);
                    return c && !c.refusal ? curvedPath(c) : null;
                  }
                : undefined
            }
            onFlipClose={() => setFlipAt(closeFlip ? null : (region?.length ?? null))}
            contextMenuItems={acts ? featureMenuItems : undefined}
            onCloseOutline={() => {}}
            onCancelDraw={() => {
              setRunNodeId(null);
              setRegion(null);
            }}
            onMoveVertex={() => {}}
            onMoveWallHandle={() => {}}
            graph={structure}
            // Calibrating measures the PICTURE under the plan, so nothing of the plan pulls (Q7).
            joinTargets={calib ? undefined : joinTargetsNow}
            onMoveGraphNode={
              acts
                ? (id, p, info) => {
                    // Only a corner DRAGGED on its own merges on drop; a group carries its corners. A
                    // keyboard nudge comes with no `info` and ends no gesture — it must not leave a drop
                    // waiting for the next unrelated drag's end.
                    nodeDrop.current = !info || (selection.length > 1 && isSelected(selection, "node", id)) ? null : { id, alt: info.alt, p };
                    moveWithGroup("node", id, p);
                  }
                : undefined
            }
            // A double-click on a wall adds a point there (it splits); on a corner, takes it away —
            // its two walls join back into one (lib/venues/wall-edit.ts).
            onSplitGraphWall={
              acts
                ? (wallId, p) => {
                    const r = splitAt(structure, wallId, p);
                    if ("error" in r) {
                      setHint(r.error);
                      return;
                    }
                    editStructure(() => r.structure);
                    setSelection([{ kind: "node", id: r.nodeId }]);
                  }
                : undefined
            }
            onRemoveGraphNode={
              acts
                ? (id) => {
                    // A double-click only ever JOINS (spec §5); a T's walls are Delete's to remove.
                    const r = removePoint(structure, id);
                    if (r.hint) setHint(r.hint);
                    if (r.structure === structure) return;
                    editStructure(() => r.structure);
                    setSelection([]);
                  }
                : undefined
            }
            // Bowing a wall is a drag like any other: amended into one history entry, closed by
            // onCommit. A wall is bowed in place — no node moves — so the rooms either side of a
            // shared wall follow the curve together, exactly as they follow a dragged corner.
            onCurveGraphWall={
              acts
                ? (wallId, which, p) =>
                    dragStructure((s) =>
                      which === "bulge" ? bulgeWall(s, wallId, p) : moveWallControlPoint(s, wallId, which, p),
                    )
                : undefined
            }
            graphSelection={graphSelection}
            onSelectGraph={acts ? (ref, additive) => pick(ref, additive) : undefined}
            onMarquee={acts ? marqueeSelect : undefined}
            onCommit={endGesture}
            drawFrom={region?.length ? region[region.length - 1] : runNode ? { x: runNode.x, y: runNode.y } : null}
            // The floating add-toolbar arms one of these instead of a right-click menu handing over
            // a point directly — so placement goes through the same "next empty-canvas click" path
            // every other click-to-place tool on this canvas already uses.
            cursor={armedTool ? "crosshair" : "default"}
            onCanvasClick={acts ? onSelectModeCanvasClick : undefined}
            // The venue in 3D: the strip's last control, named, as on the sketch — for a viewer too
            // (looking edits nothing). Pressed while the card is up.
            toolbarExtras={
              <>
                <div className="mx-0.5 h-5 w-px bg-border" />
                <SceneToggleButton
                  open={scenePane.open}
                  onToggle={toggleScene}
                  title={scenePane.open ? "סגירת התלת־ממד" : "התלת־ממד של המתחם - עוקב אחרי מה שנבחר"}
                />
              </>
            }
            // The grid pattern's own line colour is tuned for the white bg-canvas every other host
            // still uses; against this screen's own light-purple canvas it was nearly invisible
            // (text-border and accent-tint sit a hair apart in value). accent-line is the same
            // family, several steps darker, chosen for contrast against this one background.
            onDropAt={
              acts
                ? (e, p) => {
                    const tool = findAddTool(tools, e.dataTransfer.getData("text/plain"));
                    if (tool) placeTool(tool, p);
                  }
                : undefined
            }
            // The rotate knob, last of all: above the walls' hit lines and every length the canvas
            // writes, so none of them can cover it or take its press (the user, 2026-10-17).
            topmost={(layer) => (
              <>
                {/* "וילון על מוט" being drawn, post by post (components/rod-draw-pane.tsx) — above
                    everything, so every click is a post. */}
                {rodFrom && <RodDrawPane ctx={layer} start={rodFrom} maxPoints={ledRun ? 2 : undefined} onFinish={finishRod} onCancel={() => { setRodFrom(null); setLedRun(false); }} />}
                {acts && !placing && !rodFrom && postsPergola && (
                  <PergolaPostHandles
                    feature={postsPergola}
                    clientToMm={layer.clientToMm}
                    mm={layer.mm}
                    onPosts={(posts: PergolaPostSpot[], during) => {
                      const write = (s: VenueStructure) => {
                        const f = s.features.find((x) => x.id === postsPergola.id);
                        return f ? updateFeature(s, f.id, pergolaPatch(f, { posts })) : s;
                      };
                      if (during === "drag") dragStructure(write);
                      else editStructure(write);
                    }}
                    onCommit={endGesture}
                  />
                )}
                {acts && !placing && !rodFrom ? (
                  <FeatureRotateHandles
                    structure={structure}
                    selectedIds={outlineSurface ? [] : featureSelection}
                    onRotate={rotateFeature}
                    onCommit={endGesture}
                    clientToMm={layer.clientToMm}
                    mm={layer.mm}
                  />
                ) : null}
              </>
            )}
            backdrop={({ clientToMm, mm, snap, join }) => {
              closeSnapMmRef.current = mm(16); // 16px, matching the outline tool's own SNAP_PX
              const closable = region !== null && region.length >= 3;
              return (
                <>
                  {/* FIRST — the traced-over plan sits under the zone tints, the features and the
                      walls the canvas draws itself. Draggable only while explicitly unlocked, and
                      never while a calibration is being marked (the clicks belong to that). */}
                  <PlanUnderlayLayer
                    underlay={underlay}
                    selected={!!underlayChip && !underlayUnlocked}
                    clientToMm={clientToMm}
                    onMove={
                      underlayUnlocked && !calib ? (p) => patchUnderlay({ x: p.x, y: p.y }) : undefined
                    }
                    onCommit={() => void persistUnderlay(underlay)}
                  />
                  <ZoneRegions
                    zones={resolved}
                    selectedIds={selectedZoneIds}
                    // Not while a tool is armed: a zone's click stops at the zone, so the canvas never
                    // heard it and nothing could be laid inside a zone (2026-11-09, found placing a
                    // fountain) — as features take no pointer then either (`interactive={NEVER}`).
                    onSelect={acts && !placing ? (id, additive) => pick({ kind: "zone", id }, additive) : undefined}
                    mm={mm}
                  />
                  {draftBoundary && draftBoundary.length >= 3 && (
                    <polygon
                      points={draftBoundary.map((p) => `${p.x},${p.y}`).join(" ")}
                      fill="var(--color-accent-tint)"
                      fillOpacity={0.55}
                      stroke="var(--color-accent)"
                      strokeWidth={2}
                      strokeDasharray="6 4"
                      vectorEffect="non-scaling-stroke"
                      pointerEvents="none"
                    />
                  )}
                  <StructureFeatures
                    structure={structure}
                    over={curtainOver}
                    mm={mm}
                    interactive={placing || readOnly ? NEVER : undefined}
                    selectedIds={selection.filter((s) => s.kind === "feature").map((s) => s.id)}
                    onSelect={acts ? (id, additive) => pick({ kind: "feature", id }, additive) : undefined}
                    onMove={acts ? (id, p, free) => moveWithGroup("feature", id, free ? p : snapFeatureAt(id, p, snap)) : undefined}
                    onResize={acts && !outlineSurface ? resizeFeature : undefined}
                    onCurtainEnd={acts && !outlineSurface ? curtainEnd : undefined}
                    // The knob is NOT drawn here but in `topmost` below, above every wall and figure.
                    activeEdgeItem={activeEdge}
                    onSelectEdgeItem={acts ? selectEdgeItem : undefined}
                    onEdgeItemChange={acts ? dragEdgeItem : undefined}
                    edgePick={edgePick}
                    onPickEdge={acts ? pickEdge : undefined}
                    wallDistance={wallDistance}
                    onContextMenu={acts ? (id) => (contextFeatureRef.current = id) : undefined}
                    onCommit={endGesture}
                    clientToMm={clientToMm}
                  />
                  {/* The outline out for editing — a freehand zone's, or a pool's, surface's or
                      building's (the bar's "עריכת הקווים"): its points, the bow diamond on every
                      side and the radius grip in every corner (lib/studio/shaped-outline.ts). */}
                  {outlineEdit && outlineShapeNow && (
                    <RegionOutlineEditor
                      boundary={outlineShapeNow.outline}
                      edgeCurves={outlineShapeNow.edgeCurves}
                      corners={outlineShapeNow.corners}
                      mm={mm}
                      clientToMm={clientToMm}
                      onMovePoint={(i, to) => outlineEdit((s) => moveShapePoint(s, i, to), "drag")}
                      onInsertPoint={(i, t) => {
                        // The new corner is part of the drag that made it: undo takes both back at once.
                        outlineEdit((s) => insertShapePoint(s, i, t).shape, "drag");
                        return i + 1;
                      }}
                      onRemovePoint={(i) => {
                        outlineEdit((s) => removeShapePoint(s, i));
                        setOutlinePart(null);
                      }}
                      onBowSide={(i, depth) => outlineEdit((s) => bowShapeSide(s, i, depth), "drag")}
                      onCorner={(i, r) => outlineEdit((s) => roundShapeCorner(s, i, r), "drag")}
                      selected={outlinePart}
                      onSelectPart={setOutlinePart}
                      onCommit={endGesture}
                      // A point dragged lands on the other drawings' join points, never on this
                      // outline's own (EVE-155); Alt frees it.
                      snapPoint={(p, free) => join(p, { free, skip: editableRegion?.id ?? outlineSurface?.id })?.p ?? p}
                    />
                  )}
                  {region && region.length > 1 && (
                    <polyline
                      points={[...region, region[0]].map((p) => `${p.x},${p.y}`).join(" ")}
                      fill="var(--color-accent-tint)"
                      fillOpacity={0.6}
                      stroke="var(--color-accent)"
                      strokeWidth={2}
                      strokeDasharray="6 4"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                  {/* A dot per placed point — without this, a first click gave no feedback at all:
                      one point makes a zero-length polyline (invisible), so the boundary looked like
                      it hadn't registered anything until a second click finally drew a line. The
                      first vertex doubles as the closing target once the boundary can close, with a
                      hover ring — the same "click here to finish" affordance the outline tool gives
                      Studio/catalog shapes, ported to this freehand region. */}
                  {region && region.length > 0 && (
                    <g>
                      {region.map((p, i) => (
                        <circle
                          key={i}
                          cx={p.x}
                          cy={p.y}
                          r={mm(i === 0 && closable ? (hoverCloseRegion ? 10 : 7) : 5)}
                          className="text-accent"
                          fill="currentColor"
                        />
                      ))}
                      {closable && hoverCloseRegion && (
                        <circle
                          cx={region[0].x}
                          cy={region[0].y}
                          r={mm(15)}
                          className="text-accent"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={1.5}
                          vectorEffect="non-scaling-stroke"
                        />
                      )}
                      {closable && (
                        <circle
                          cx={region[0].x}
                          cy={region[0].y}
                          r={mm(16)}
                          fill="transparent"
                          className="cursor-pointer"
                          onPointerEnter={() => setHoverCloseRegion(true)}
                          onPointerLeave={() => setHoverCloseRegion(false)}
                        />
                      )}
                    </g>
                  )}
                </>
              );
            }}
            overlay={({ mm, clientToMm, dims }) => (
              <>
                <StructureDoors
                  structure={structure}
                  selectedIds={selection.filter((s) => s.kind === "door").map((s) => s.id)}
                  onSelect={acts ? (id, additive) => pick({ kind: "door", id }, additive) : undefined}
                  onMove={acts ? (id, distanceMm) => dragStructure((s) => updateEntrance(s, id, { distanceMm })) : undefined}
                  onCommit={endGesture}
                  clientToMm={clientToMm}
                  mm={mm}
                />
                {/* The line the יישור row under the pointer would align to — the first selected's
                    edge or centre line across the selection, while the row is aimed at. */}
                {alignGuideLine && (
                  <line
                    className="pointer-events-none"
                    aria-hidden
                    x1={alignGuideLine.axis === "x" ? alignGuideLine.at : alignGuideLine.from}
                    y1={alignGuideLine.axis === "x" ? alignGuideLine.from : alignGuideLine.at}
                    x2={alignGuideLine.axis === "x" ? alignGuideLine.at : alignGuideLine.to}
                    y2={alignGuideLine.axis === "x" ? alignGuideLine.to : alignGuideLine.at}
                    stroke="var(--color-accent)"
                    strokeWidth={1.5}
                    vectorEffect="non-scaling-stroke"
                  />
                )}
                {/* The editor's own figures under "הצגת מידות" — element sizes, door chains, the
                    selected element's gaps to the walls, freehand zone sides — and the selected
                    door's chain always (components/venue-dims.tsx). */}
                <VenueDims
                  structure={structure}
                  zones={resolved}
                  dims={dims}
                  editingOutline={outlineOfSurface}
                  selectedFeatureIds={featureSelection}
                  selectedDoorIds={selection.filter((s) => s.kind === "door").map((s) => s.id)}
                  mm={mm}
                />
                {/* Above the walls: the span being measured has to stay readable over a dark scan. */}
                <CalibrationOverlay from={calib?.from ?? null} to={calib?.to ?? null} mm={mm} />

              </>
            )}
          />

          {/* An outline out for editing — a freehand zone's, or a feature's "עריכת הקווים" — takes
              the bar's place: the picked side's bow, the picked corner's radius, every corner, and
              "החלקה" (app/(app)/halls/outline-bar.tsx). Its ✕ ends the editing: a feature goes back
              to its own bar, a zone is let go. */}
          {outlineBarShown && outlineShapeNow && (
            <div className="quick-dock pointer-events-none absolute inset-x-3 bottom-3 z-10 flex justify-center ps-[124px]">
              <div className="pointer-events-auto flex min-w-0 justify-center">
                <OutlineBar
                  title={editableRegion ? `עריכת הקווים · ${editableRegion.name || "אזור"}` : "עריכת הקווים"}
                  shape={outlineShapeNow}
                  selected={outlinePart}
                  onBow={(i, depth) => outlineEdit((s) => bowShapeSide(s, i, depth))}
                  onCorner={(i, r) => outlineEdit((s) => roundShapeCorner(s, i, r))}
                  onSmooth={() => outlineEdit((s) => smoothShape(s))}
                  onInsertMiddle={(i) => {
                    outlineEdit((s) => insertShapePoint(s, i, 0.5).shape);
                    setOutlinePart({ kind: "corner", index: i + 1 });
                  }}
                  onClose={() => (editableRegion ? setSelection([]) : setOutlineEditId(null))}
                />
              </div>
            </div>
          )}

          {/* The selection's bar, bottom centre — the sketch's own place for it (app/(app)/studio/
              studio-screen.tsx), built from the same Bar and chips. A lone zone is the one selection
              with nothing to show here: its fields live in its edit dialog (the ✎ on its row). */}
          {(draftZone || selection.length > 0) && !outlineBarShown && !readOnly && (
            <div className="quick-dock pointer-events-none absolute inset-x-3 bottom-3 z-10 flex justify-center ps-[124px]">
              <div className="pointer-events-auto flex min-w-0 justify-center">
                <HallsSelection part="bar" {...selectionProps} />
              </div>
            </div>
          )}
          <HintRow>
            {readOnly && ready && (
              <HintPill tone="quiet">
                צפייה בלבד
                {venue?.ownerName ? ` - המתחם של ${venue.ownerName}` : ""}. רק מי שמנהל את המתחם יכול לאפשר עריכה.
              </HintPill>
            )}
            {planNote && <HintPill tone="warn">{planNote}</HintPill>}
            {canvasHint && <HintPill>{canvasHint}</HintPill>}
          </HintRow>
          <SavePill state={readOnly ? "readonly" : saveState} onRetry={retrySave} />
          {/* Drawing walls: the quick bar is the drawing bar — קיר / גבול שטח, ביטול, סיום. */}
          {mode === "walls" && !readOnly && !draftZone && (
            <div className="quick-dock pointer-events-none absolute inset-x-3 bottom-3 z-10 flex justify-center ps-[124px]">
              <div className="pointer-events-auto flex min-w-0 justify-center">
                <WallDrawBar
                  kind={wallKind}
                  onKind={setWallKind}
                  running={!!runNodeId}
                  onCancel={() => setRunNodeId(null)}
                  onFinish={() => {
                    setRunNodeId(null);
                    setMode("select");
                  }}
                />
              </div>
            </div>
          )}
          </div>

        {/* The end panel (components/end-panel.tsx): the zones, and with nothing selected the traced
            plan; the selection's groups below them. */}
        <EndPanel screen="halls" title={selection.length > 0 ? "פרטי הבחירה" : undefined} collapsible>
          {/* THE LIST: the venue's zones, folded to one line while something that is not a zone is
              selected (its groups below need the room). A zone selected keeps it open, its row lit. */}
          {listOpen ? (
            <PanelList title="אזורים" count={resolved.length}>
              {mode === "zones" && !draftZone && unnamed > 0 && (
                <p className="mx-1 mb-1 rounded-sm bg-accent-tint px-2.5 py-2 text-xs leading-relaxed text-accent-deep">
                  זוהו {faces.length} שטחים סגורים במבנה, {unnamed} מהם עדיין ללא שם. לחצו בתוך שטח כדי להגדיר אותו כאזור.
                </p>
              )}
              {resolved.map((r) => (
                <div key={r.zone.id}>
                  <PanelListRow
                    glyph={<span aria-hidden className="h-3 w-3 rounded-full" style={{ backgroundColor: zoneDot(r.zone) }} />}
                    label={r.zone.name || "ללא שם"}
                    meta={`${ZONE_KIND_LABEL[r.zone.kind]} · ${Math.round(zoneAreaM2(r))} מ״ר`}
                    selected={selectedZoneIds.includes(r.zone.id)}
                    onClick={(e) => pick({ kind: "zone", id: r.zone.id }, isAdditiveClick(e))}
                    trailing={
                      !readOnly && (
                        <IconButton label={`עריכת האזור ${r.zone.name || "ללא שם"}`} onClick={() => editZone(r.zone.id)} className="shrink-0">
                          <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </IconButton>
                      )
                    }
                  />
                  {r.detached && <p className="px-2 pb-1 text-xs text-alert-ink">{detachedNote(r.zone)}</p>}
                </div>
              ))}
              {!readOnly && (
                <button
                  type="button"
                  onClick={startNewZone}
                  className="flex h-8 items-center gap-1.5 rounded-sm px-2 text-xs font-semibold text-accent transition-colors hover:bg-accent-tint"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2.25} />
                  אזור חדש
                </button>
              )}
              {zones.length === 0 && !draftZone && (
                <p className="mx-1 mt-1 text-xs leading-relaxed text-muted">
                  {structure.walls.length === 0
                    ? "המקום עדיין ריק. שרטטו את הקירות, ואז לחצו בתוך שטח סגור כדי לתת לו שם."
                    : "אין עדיין אזורים. לחצו בתוך שטח סגור, או ״אזור חדש״ להקפת שטח פתוח."}
                </p>
              )}
            </PanelList>
          ) : (
            <PanelListFolded
              icon={SquareDashed}
              title="אזורים"
              count={resolved.length}
              crumb={venue?.name}
              onOpen={() => setUnfoldedFor(selection)}
            />
          )}
          {/* Drawing walls: what the next walls are drawn as. */}
          {mode === "walls" && !readOnly && !draftZone && (
            <PanelGroups
              kind="halls:draw"
              title="קיר חדש"
              sub="הגדרות השרטוט"
              defaultOpen={["new"]}
              groups={[
                {
                  key: "new",
                  icon: Ruler,
                  title: "קיר חדש",
                  summary: newWallHeightMm ? `גובה ${Math.round(newWallHeightMm / 10)} ס״מ` : "לפי החדר",
                  body: (
                    <>
                      <PanelRow label="גובה (ס״מ)" htmlFor="new-wall-height">
                        <NumberField id="new-wall-height" decimals={0} min={0} step={10} commitOnBlur hideZero placeholder="לפי החדר" value={newWallHeightMm ? Math.round(newWallHeightMm / 10) : 0} onChange={(cm) => setNewWallHeightMm(cm > 0 ? cm * 10 : null)} className="w-20" />
                      </PanelRow>
                      <Note>הקיר נצמד לפינות קיימות. הגובה חל על הקירות שמשרטטים מעכשיו; ריק - לפי החדר.</Note>
                    </>
                  ),
                },
              ]}
            />
          )}
          {/* The selection's groups — every field it has, under the list. */}
          {(draftZone || selection.length > 0) && !readOnly && <HallsSelection part="groups" {...selectionProps} />}
          {/* Nothing selected: the venue's own group — the traced plan. A viewer has nothing to
              upload, calibrate or move. */}
          {selection.length === 0 && !readOnly && (
            <PanelGroups
              kind="halls:none"
              title="המקום"
              sub={venue?.name}
              defaultOpen={["underlay"]}
              groups={[
                {
                  key: "underlay",
                  icon: ImageIcon,
                  title: "תוכנית רקע",
                  summary: underlaySummary(underlay),
                  body: (
                    <UnderlayGroupBody
                      underlay={underlay}
                      busy={underlayBusy}
                      note={underlayNote}
                      setNote={setUnderlayNote}
                      pickerOpen={pickerOpen}
                      setPickerOpen={setPickerOpen}
                      reusable={reusableUnderlays}
                      onReuse={reuseUnderlay}
                      onFile={setCropFile}
                      calib={calib}
                      setCalib={setCalib}
                      calibAnswer={calibAnswer}
                      setCalibAnswer={setCalibAnswer}
                      onCalibrate={finishCalibration}
                      patch={patchUnderlay}
                      persist={persistUnderlay}
                      unlocked={underlayUnlocked}
                      setUnlocked={setUnderlayUnlocked}
                      onRemove={removeUnderlay}
                    />
                  ),
                },
              ]}
            />
          )}
        </EndPanel>
        {/* The venue in 3D, off the LIVE plan, following the selection — a child of the card (it is
            `relative`), opening bottom-left over the end panel and dragged anywhere over the canvas
            and the panel, never the rail. Mounted from its first opening and kept; closed = hidden. */}
        {sceneMounted && (
          <ScenePreview
            doc={VENUE_EMPTY_DOC}
            plan={scenePlan}
            products={NO_PRODUCTS}
            selection={sceneRefs}
            settings={DEFAULT_SETTINGS}
            emptyText="אין עדיין מה להציג - שרטטו קירות או הוסיפו אלמנט"
            following={sceneFollowing}
            author
            railingAboveMm={null}
            open={scenePane.open}
            widthPx={scenePane.widthPx}
            pos={scenePane.pos}
            column={columnRef}
            onClose={closeScene}
            onPlace={placeScene}
          />
        )}
        {/* A phone's: the two panels as sheets, put away when a tool is taken up. */}
        <SheetDock
          tabs={hallsSheets(!readOnly, selection.length > 0)}
          tool={armedTool?.id ?? (mode !== "select" ? mode : null) ?? (region !== null || rodFrom ? "trace" : null) ?? (calib ? "calib" : null)}
        />
          </>
        )}
      </section>

      <ZoneDialog
        zone={editingZone?.zone ?? null}
        areaM2={editingZone ? zoneAreaM2(editingZone) : 0}
        detached={!!editingZone?.detached}
        dotColor={editingZone ? zoneDot(editingZone.zone) : "transparent"}
        calendarColour={editingZone ? zoneColours.get(editingZone.zone.id) : undefined}
        addTools={tools}
        // Its every edit, and a colour dragged in its picker as ONE undo step (EVE-167). Closed, it
        // has no zone and makes no edit.
        writes={zoneWrites(hist, editingZone?.zone.id ?? "")}
        onDelete={() => {
          if (editingZone) removeZone(editingZone.zone.id);
          setEditingZoneId(null);
        }}
        onTidy={
          editingZone?.zone.source.type === "region"
            ? () => editRegion(editingZone.zone.id, (b) => tidyRegion(b))
            : undefined
        }
        members={editingZone?.zone.source.type === "features" ? presentFeatureIds(structure.features, editingZone.zone.source.featureIds) : undefined}
        // Lights what the zone is made of on the plan — add one with Shift and the bar's "אזור" re-makes it.
        onSelectMembers={(ids) => {
          setEditingZoneId(null);
          setSelection(ids.map((id) => ({ kind: "feature" as const, id })));
        }}
        // Cut loose from its features: a freehand zone of the outline it has now, its corners dragged
        // on the plan from here on.
        onDetach={
          editingZone?.zone.source.type === "features" && editingZone.boundary.length >= 3
            ? () => patchZone(editingZone.zone.id, { source: { type: "region", boundary: editingZone.boundary } })
            : undefined
        }
        // A feature belongs to a zone only by sitting inside its boundary (see resolveZones) —
        // there's no field to set, just a point to drop it at. The boundary's own centroid is the
        // one point guaranteed to read as "inside this zone" for any shape, convex or not. A
        // detached zone (walls no longer close it) has no such point, so it gets no add-element
        // control at all rather than one that would place something in the wrong room. The dialog
        // closes on a pick: the new element is selected on the plan, and that is where it is
        // positioned next.
        onAddElement={
          editingZone && editingZone.boundary.length >= 3
            ? (tool) => {
                setEditingZoneId(null);
                placeTool(tool, polygonCentroid(editingZone.boundary));
              }
            : undefined
        }
        onClose={() => setEditingZoneId(null)}
      />

      <UnderlayCropModal
        file={cropFile}
        onCancel={() => setCropFile(null)}
        onConfirm={(cropped) => {
          setCropFile(null);
          void onUploadUnderlay(cropped);
        }}
      />
    </div>
  );
}

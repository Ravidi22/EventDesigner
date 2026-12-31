"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Crosshair, Ellipsis, Maximize, Minus, Plus, Redo2, Ruler, RulerDimensionLine, Undo2, X, type LucideIcon } from "lucide-react";
import type { Point, EdgeCurve, Entrance, Fixture, Column } from "@/lib/studio/hall";
import { WindowGlazing } from "@/components/window-glazing";
import { DOOR_LEAF_PX, DoorSymbol } from "@/components/door-symbol";
import { doorLookOf, isGlazedLeaf, type DoorLeafStyle } from "@/lib/venues/door-look";
import {
  edgePathD,
  edgeMidpoint,
  absoluteControlPoints,
  doorGeometry,
  wallLengthMm,
  wallAngleDeg,
  pointAtDistance,
  wallSegmentD,
  toLocalFrame,
  fromLocalFrame,
  resizeFromEdge,
  polygonAreaMm2,
  polygonCentroid,
  endpointFromLengthAngle,
  edgeParamAt,
} from "@/lib/studio/geometry";
import { snapPoint, constrainAngleDeg, gridStepMm, type GapGuide, type SnapBox, type SnapResult } from "@/lib/studio/snap";
import { insidePolys } from "@/lib/studio/proximity";
import { JOIN_MARK_PX, JOIN_SIDE_PX, joinIndex, lockOnto, snapJoin, type JoinIndex, type JoinReach, type JoinTarget, type TargetHit } from "@/lib/studio/joins";
import { JoinMarkerLayer, type JoinMarkerHandle } from "@/components/join-marker";
import { addTape, anchorAt, pruneTape, removeTape, resolveTape, tapeId, tapeReadout, type TapeAnchor, type TapeLookup, type TapeMeasurement, type TapeSegment } from "@/lib/studio/tape";
import { isAdditiveClick, isTypingTarget, keyIsDialogs, keyIsPlanSpace, pointerFocusAt, spaceHold } from "@/lib/keyboard";
import { cancelAllGestures, gestureActive, startPointerGesture, swallowNextClick } from "@/lib/studio/gesture";
import { CLOSE_PX, drawKey } from "@/lib/studio/draw-keys";
import { resolveStyle } from "@/lib/element-style";
import { IconButton } from "@/components/icon-button";
import { segmentClass, segmentFrameClass } from "@/components/segmented";
import type { SelectedKind, SelectedRef } from "@/lib/studio/use-outline-editor";

export type StructureDragType = "entrance" | "stage" | "bar";

// The selection lives with the state it points into (lib/studio/use-outline-editor) — re-exported
// here because the canvas and its inspector are where callers meet it.
export type { SelectedKind, SelectedRef } from "@/lib/studio/use-outline-editor";

// One entry in the right-click menu. The host builds them (halls: add entrance/stage/bar);
// the canvas just renders + dispatches — so the shape editor stays domain-agnostic.
export interface ContextMenuItem {
  label: string;
  icon?: LucideIcon;
  disabled?: boolean;
  /** Does nothing itself when `children` is set — the row opens them beside the menu instead. */
  onSelect: () => void;
  /** A submenu: "יישור ›" and its rows. One level deep. */
  children?: ContextMenuItem[];
  /** Told when the row is under the pointer (true) and when the pointer leaves it or the menu
   *  closes (false) — components/menu.tsx's `MenuItem.onHover`, for a row that can show its effect. */
  onHover?: (hovering: boolean) => void;
}

// A connected wall graph the canvas can draw and reshape alongside (or instead of) the single
// `outline`. The outline models ONE closed shape, which cannot express a property where two rooms
// share a wall: the shared wall would have to exist twice, once in each outline, and the two copies
// drift apart the moment either is edited. A graph stores it once — dragging a node moves every
// wall attached to it.
//
// Deliberately structural rather than importing the venue types, so this component keeps knowing
// nothing about venues: anything with ids and coordinates satisfies it.
export interface CanvasGraphNode {
  id: string;
  x: number;
  y: number;
}
export interface CanvasGraphWall {
  id: string;
  a: string; // node id
  b: string; // node id
  kind?: "wall" | "edge"; // built wall vs. a boundary line you can see but not walk into
  // A bow, stored as control-point offsets from this wall's own two nodes (the EdgeCurve convention
  // — see lib/studio/hall). Offsets rather than absolute points is what lets a curved wall keep its
  // shape while a corner it hangs off is dragged. Absent/null = straight.
  curve?: EdgeCurve | null;
}
export interface CanvasGraph {
  nodes: CanvasGraphNode[];
  walls: CanvasGraphWall[];
}
/** What the canvas can hand back as "the thing you clicked" in a graph. Kept apart from
 *  SelectedRef: that one's ids are positions in the `outline` array, these are stable graph ids. */
export interface CanvasGraphRef {
  kind: "node" | "wall";
  id: string;
}

/** A world-space box to frame, plus a nonce the host bumps to ask for it again. Without the nonce,
 *  selecting the same zone twice after panning away would be a no-op — the box hasn't changed, but
 *  the request is real. */
export interface CanvasFocus {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  nonce: number;
  /** Cut to the box instead of travelling to it. For the framing a surface OPENS on: the designer
   *  never asked to see the default frame, so sliding away from it reads as the screen correcting
   *  itself rather than as motion with a meaning. A focus the user asked for (clicking a zone in a
   *  list) leaves this off — there, the travel is what says which of five zones you were taken to. */
  immediate?: boolean;
}

/** Something the tape can measure TO — a host-drawn item, as its outline in world mm. The tape
 *  measures between two of these edge to edge, which is the distance anyone actually means by "how
 *  far is the stage from the first table": the air between them, not the gap between two centres.
 *  Structural, like CanvasGraph: the canvas knows outlines, never what a table is. */
export interface MeasureTarget {
  id: string;
  polys: Point[][];
}

/** What a finished rubber-band does to the selection — see onMarquee. */
export type MarqueeMode = "replace" | "add" | "toggle";

/** A world-space box the centre-line guides are drawn through. */
export interface CanvasGuideBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** DECIDE 1's reach at a zoom: corners and marks JOIN_MARK_PX, sides JOIN_SIDE_PX. */
const joinReachAt = (mmPerPx: number): JoinReach => ({ markMm: JOIN_MARK_PX * mmPerPx, sideMm: JOIN_SIDE_PX * mmPerPx });

/** `keepInView`: the air left round what is brought into sight, and how far a sheet's rounded top laps
 *  over the plan (app/phone-canvas.css, `.sheet-room`). */
const IN_VIEW_PX = 12;
const SHEET_LAP_PX = 22;
/** How far a span has to move to lie between `lo` and `hi`: 0 when it does. One that cannot fit only has
 *  to have its middle there. */
function intoSight(from: number, to: number, lo: number, hi: number): number {
  if (to - from > hi - lo) {
    const mid = (from + to) / 2;
    return mid >= lo && mid <= hi ? 0 : (lo + hi) / 2 - mid;
  }
  return to > hi ? hi - to : from < lo ? lo - from : 0;
}
const FOCUS_MS = 300; // long enough to read as travel between two places, short enough not to wait on
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

// What a host-supplied layer needs from the canvas to be interactive rather than decorative: the
// same pointer→world conversion every handle inside the canvas uses, and the current zoom. A layer
// that only draws can stay plain JSX and ignore all of this.
export interface CanvasLayerContext {
  clientToMm: (clientX: number, clientY: number) => Point;
  /** Screen px → world mm at the current zoom, for hit areas that must stay a constant finger-width. */
  mm: (px: number) => number;
  /** The canvas's OWN alignment pull, offered to a layer that drags its own things (the studio's
   *  tables and placements). It aligns to the walls and corners the canvas already knows about,
   *  plus whatever the layer hands over, and it lights the same accent guide lines a dragged corner
   *  does, because a table lined up with the wall opposite has to say so the same way. Without this
   *  a host layer had no way to snap at all short of reimplementing lib/studio/snap.ts against a
   *  transform it cannot see. */
  snap: (p: Point, opts?: HostSnapOptions) => Point;
  /** Put the guide lines out at the end of a host gesture. The canvas already clears them on its
   *  own pointerup — a layer's pointer events bubble up to it — so this is for a gesture that ends
   *  some other way (a cancel, a key). */
  endSnap: () => void;
  /** Put the guide lines out and leave the join marker lit: for a layer whose own snap lit guides
   *  before it found a join (a join lights no guide), mid-gesture, so the marker never blinks. */
  guidesOff: () => void;
  /** Whether the canvas's "הצגת מידות" is on — a host draws its own figures (an element's size, a
   *  door's distances) under the same switch the walls' lengths answer to. */
  dims: boolean;
  /** Open the canvas's right-click menu at a screen point with these rows — for a thing a layer
   *  draws that has verbs of its own (the fill tool's decks). Nothing opens for no rows. */
  openMenu?: (clientX: number, clientY: number, items: ContextMenuItem[]) => void;
  /** The canvas's JOIN POINTS (lib/studio/joins.ts, EVE-155), for a layer that places a point of its
   *  own (a rod, a stage's corner, a zone's point): where `raw` lands on another drawing's corner,
   *  side middle, quarter point or side, within DECIDE 1's reach — null when none, when `free` (Alt),
   *  or when the canvas has no `joinTargets`. Paints the canvas's one marker (or puts it out) unless
   *  `paint: false`; `note` is added to its pill. `skip` leaves out the target being shaped (its id,
   *  or an id it `uses`). The canvas puts the marker out at the gesture's pointerup and at `endSnap`. */
  join: (raw: Point, opts?: { skip?: string; free?: boolean; note?: string; paint?: boolean }) => TargetHit | null;
  /** Paint a hit the layer found itself (the area tool's landing on its start room); null puts it out. */
  showJoin: (hit: TargetHit | null, note?: string) => void;
  /** DECIDE 1's reach at the settled zoom: corners and marks 10 px, sides 6 px. */
  joinReach: () => JoinReach;
}
export type CanvasLayer = ReactNode | ((ctx: CanvasLayerContext) => ReactNode);

/** What a host layer knows about its own content that the canvas does not.
 *
 *  `boxes` is the strong one: everything the layer drew, with its size. Their centres join the
 *  alignment references for free, AND — paired with `self`, the extent of the thing being moved —
 *  they turn on equal-gap snapping (lib/studio/snap.ts), the guide that says "the same air again".
 *  A layer that only has points passes `refs` and gets alignment alone. */
export interface HostSnapOptions {
  refs?: Point[];
  boxes?: SnapBox[];
  self?: { widthMm: number; depthMm: number };
}

const PAD_MM = 1500;
const DEFAULT_EXTENT = { w: 22000, h: 15000 };
const SNAP_PX = CLOSE_PX; // how close a click has to land on the first vertex to close the shape (16 px, every tool: lib/studio/draw-keys.ts)
const SNAP_TOL_PX = 6; // alignment/inference pull radius
const EDGE_MARGIN_PX = 56; // how far inside the frame a freshly drawn point is kept
const MIN_MM_PER_PX = 0.5; // most zoomed-in (1px ≈ 0.5mm)
const MAX_MM_PER_PX = 300; // most zoomed-out
/** Past this the view is FAR (data-lod on the <svg>): a ⌀60 arrangement is under 50px, and the
 *  detail inside a flower is noise. See components/flower-symbol.tsx. */
const FAR_LOD_MM_PER_PX = 12;
const DRAG_THRESHOLD_PX = 4; // pointer travel before a press turns into a drag
const MIN_FIXTURE_MM = 200; // a stage/bar can't be resized smaller than this

// Keyboard focus has to be *rendered* here: Tailwind's ring/outline utilities don't paint reliably
// on SVG nodes, so every handle suppresses the native outline and carries its own halo shape at
// opacity 0, which this variant reveals when the handle takes focus-visible. Hover, by contrast,
// is just a colour shift, so it stays on the plain `hover:` variant at each shape.
const HANDLE_CLS = "focus:outline-none [&:focus-visible_.halo]:opacity-100";
const HALO = {
  className: "halo pointer-events-none text-accent opacity-0",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  vectorEffect: "non-scaling-stroke",
} as const;

const norm360 = (deg: number) => ((deg % 360) + 360) % 360;

/** A figure written on the plan: screen-sized, semibold, and set in a halo of the canvas's own
 *  surface so it reads over a wall, a lawn or a dark zone tint. Takes no pointer (the class on the
 *  element): a length printed over a handle must never be what the press lands on. */
const DIM_TEXT = (mm: (px: number) => number) => ({
  fontSize: mm(12),
  fontWeight: 600,
  paintOrder: "stroke" as const,
  stroke: "var(--color-surface)",
  strokeWidth: mm(3),
  strokeLinejoin: "round" as const,
});

// The grid pattern's own on-screen cell size, kept roughly constant across zoom levels rather than
// the world-space interval (gridMm) being what's constant. A fixed-mm grid inverts what a designer
// actually wants: zoomed OUT over a whole property, its lines pack together into a dense, near-solid
// wash; zoomed IN on one corner, the same lines spread into one or two squares big enough to lose
// entirely. Stepping the interval itself through a 1-2-5 sequence — the standard axis-tick
// progression — is what keeps each cell landing in a comfortable pixel range at every zoom instead:
// bigger world-space squares once zoomed out, smaller ones once zoomed in. Snapping stays on the
// caller's own fixed gridMm regardless — that one is a precision choice, not a display choice, and
// has no reason to drift with how far the view happens to be zoomed at the moment.
function adaptiveGridMm(mmPerPx: number, targetPx = 64): number {
  const targetMm = targetPx * mmPerPx;
  const magnitude = 10 ** Math.floor(Math.log10(targetMm));
  for (const step of [1, 2, 5, 10]) {
    if (step * magnitude >= targetMm) return step * magnitude;
  }
  return 10 * magnitude;
}

// Frames the closed shape (doors are plain gaps in the wall now, so there's no swing arc to keep
// in view). Only used in edit mode — while drawing we hold a fixed frame instead (see below).
function computeViewBox(outline: Point[], stage: Fixture | undefined, bars: Fixture[], padMm: number, minExtent: { w: number; h: number }, extra: Point[] = []) {
  const points = [...outline, ...(stage ? [stage] : []), ...bars, ...extra];
  if (points.length === 0) return { minX: -padMm, minY: -padMm, w: minExtent.w, h: minExtent.h };
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const w = Math.max(minExtent.w, Math.max(...xs) - minX + padMm * 2);
  const h = Math.max(minExtent.h, Math.max(...ys) - minY + padMm * 2);
  return { minX: minX - padMm, minY: minY - padMm, w, h };
}

function nudge(e: React.KeyboardEvent, x: number, y: number, onMove: (p: Point) => void) {
  const step = e.shiftKey ? 500 : 100;
  if (e.key === "ArrowLeft") onMove({ x: x - step, y });
  else if (e.key === "ArrowRight") onMove({ x: x + step, y });
  else if (e.key === "ArrowUp") onMove({ x, y: y - step });
  else if (e.key === "ArrowDown") onMove({ x, y: y + step });
  else return;
  e.preventDefault();
}

// Set when a graph node's non-additive press has already toggled the selection (so a drag has
// instant visual feedback — see dragHandlers). The click that follows always fires too (that's
// dragHandlers' contract), and re-running the exact same non-additive toggle would immediately flip
// a freshly-solo selection straight back off. Read once by that click; one press-then-click
// sequence is in flight at a time (a single pointer), the same assumption pan/marquee make with
// their own un-keyed refs.
let nodePressAlreadySelected = false;

// Pointer-drag in SVG user-space (mm), via getScreenCTM — robust to zoom/resize/RTL, unlike a
// manually-tracked px-per-mm factor, and unaffected by any nested rotate() transform since it
// always resolves through the world group's own CTM. Shared by every draggable thing on the canvas.
//
// The gesture itself is lib/studio/gesture.ts: the press installs window listeners that carry the
// drag however the element is re-rendered, re-keyed or re-ordered in the meantime, and the click
// that follows a drag is swallowed before React sees it. Geometry only starts moving after
// DRAG_THRESHOLD_PX of travel, so a click meant to select a vertex can't silently nudge it by the
// pixel the pointer drifted under the finger. onDragChange reports the crossing, for handles that
// have to stay mounted for the length of their own drag.
//
// The same crossing is what tells the host's history where one gesture ends: onCommit fires once
// per press that actually moved something, so a drag of fifty onMove calls is one undo step. A
// press that never crossed the threshold changed nothing and stays silent.
//
// onSelect fires twice per plain click — once on pointerdown (so an unselected item you start
// dragging shows as selected immediately, not just once you let go) and once on click (the only
// signal for "this was just a click, no drag") — tagged with which phase it was, so a caller that
// cares (multi-select) can tell them apart; one that doesn't (a plain click-to-select) can ignore it.
function dragHandlers(
  clientToMm: (clientX: number, clientY: number) => Point,
  onMove: (p: Point, mods: { alt: boolean; shift: boolean }) => void,
  onSelect?: (mods: { shift: boolean; phase: "press" | "click" }) => void,
  onDragChange?: (dragging: boolean) => void,
  onCommit?: () => void,
) {
  return {
    onPointerDown: (e: React.PointerEvent) => {
      e.stopPropagation();
      // An additive-modifier press never selects here — only the click phase toggles (see
      // onClick), so a press+drag combined with Shift/Ctrl reads as "drag", not "drag *and*
      // toggle twice".
      if (!isAdditiveClick(e)) onSelect?.({ shift: false, phase: "press" });
      startPointerGesture(e, {
        onStart: () => onDragChange?.(true),
        onMove: (ev) => onMove(clientToMm(ev.clientX, ev.clientY), { alt: ev.altKey, shift: ev.shiftKey }),
        onEnd: (_ev, moved) => {
          if (!moved) return;
          onDragChange?.(false);
          onCommit?.();
        },
      }, { thresholdPx: DRAG_THRESHOLD_PX });
    },
    onClick: (e: React.MouseEvent) => {
      e.stopPropagation();
      onSelect?.({ shift: isAdditiveClick(e), phase: "click" });
    },
  };
}

/** The world group's transform for a view: screen px → `translate` the world origin into the
 *  middle of the container, `scale` by the zoom. One function, so the attribute React renders and
 *  the one a live pan writes straight to the DOM can never disagree. */
function worldTransform(v: { cx: number; cy: number; mmPerPx: number }, w: number, h: number): string {
  return `translate(${w / 2 - v.cx / v.mmPerPx} ${h / 2 - v.cy / v.mmPerPx}) scale(${1 / v.mmPerPx})`;
}

/** The CSS transform that carries the HTML overlays — positioned by React against the SETTLED view
 *  — to where the LIVE view has moved: a pure pan is a translate, a zoom in flight scales them a
 *  little until the view settles and they are laid out again. Identity when the two agree. */
function hudTransform(s: { cx: number; cy: number; mmPerPx: number }, l: { cx: number; cy: number; mmPerPx: number }, w: number, h: number): string {
  if (s.cx === l.cx && s.cy === l.cy && s.mmPerPx === l.mmPerPx) return "";
  const k = s.mmPerPx / l.mmPerPx;
  const tx = (w / 2) * (1 - k) + (s.cx - l.cx) / l.mmPerPx;
  const ty = (h / 2) * (1 - k) + (s.cy - l.cy) / l.mmPerPx;
  return `translate(${tx}px, ${ty}px) scale(${k})`;
}

const sameGaps = (a?: GapGuide[], b?: GapGuide[]) =>
  a === b ||
  (!!a &&
    !!b &&
    a.length === b.length &&
    a.every(
      (g, i) =>
        g.axis === b[i].axis &&
        g.gapMm === b[i].gapMm &&
        g.segments.length === b[i].segments.length &&
        g.segments.every((s, j) => s.from === b[i].segments[j].from && s.to === b[i].segments[j].to && s.at === b[i].segments[j].at),
    ));
type Guides = { x: number | null; y: number | null; gaps?: GapGuide[] };
const sameGuides = (a: Guides, b: Guides) => a.x === b.x && a.y === b.y && sameGaps(a.gaps, b.gaps);

// THE canvas. Every plan, map and footprint surface in the app is this component with different
// layers hung off it — the hall editor, the studio's design surface, the catalog's shape editor —
// so pan, zoom, fit, the grid, snapping and the millimetre world space are written once and behave
// the same everywhere. Extend it; never hand-roll a second SVG next to it.
//
// Direct manipulation: click to draw walls one at a time (mode "draw"), then drag
// vertices/wall-midpoints/bezier handles once the shape is closed (mode "edit"). Stage/bar drop in
// from the StructureRail and can be dragged, rotated and resized in place; entrances drop onto the
// nearest wall and slide along it, rendered as a real door gap + swing symbol.
//
// Everything editable is opt-in, and a host that omits a handler gets a surface that draws but does
// not yield: leave out onSelectGraph/onMoveGraphNode and the walls have no corner handles and take
// no clicks. That is exactly how the studio keeps a venue's structure fixed while an event is
// designed inside it — by asking for less, not by passing a "readOnly" flag.
export function PlanCanvas({
  mode,
  outline,
  edgeCurves,
  lockedEdges = [],
  openEdges,
  columns = [],
  entrances = [],
  stage,
  bars = [],
  selected,
  onSelect,
  onToggleSelect,
  onSelectMany,
  onAddVertex,
  onCloseOutline,
  onCancelDraw,
  onRemoveLastVertex,
  closePreview,
  onFlipClose,
  onMoveVertex,
  onMoveWall,
  onInsertVertex,
  onRemoveVertex,
  onMoveWallHandle,
  onMoveSelection,
  onRotateFixtureGroup,
  onMoveEntrance,
  onMoveStage,
  onMoveBar,
  onUpdateStage,
  onUpdateBar,
  onCommit,
  lengthUnit = "m",
  drawAngleStepDeg = 5,
  drawAngleFromFirstSide = false,
  drawAngleFree = false,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  contextMenuItems,
  panTool = false,
  backdrop,
  overlay,
  topmost,
  underlay,
  graph,
  onMoveGraphNode,
  onSplitGraphWall,
  onRemoveGraphNode,
  onCurveGraphWall,
  graphSelection = [],
  onSelectGraph,
  onMarquee,
  onCanvasClick,
  onDropAt,
  framePoints,
  dropSnap,
  onDragOverAt,
  cursor = "default",
  ariaLabel = "תרשים האולם - עריכה",
  drawFrom,
  focus,
  keepInView,
  padMm = PAD_MM,
  minExtentMm = DEFAULT_EXTENT,
  gridMm = 1000,
  gridColorClassName = "text-border",
  measureTargets,
  measureTargetById,
  joinTargets,
  centerGuides,
  toolbarExtras,
  defaultDims,
}: {
  mode: "draw" | "edit";
  outline: Point[];
  edgeCurves: (EdgeCurve | null)[];
  lockedEdges?: boolean[]; // per-wall length lock, aligned to outline — see lib/studio/geometry's constrainVertexToLocks
  /** Sides that are a guide, not a wall — a hollow shape's open sides (HollowSpec.openSides): drawn
   *  dashed and quiet, still selectable and draggable like any side. */
  openEdges?: readonly number[];
  columns?: Column[];
  entrances?: Entrance[];
  stage?: Fixture | undefined;
  bars?: Fixture[];
  // A plain click replaces the selection (or clears it with null); shift-click toggles one ref via
  // onToggleSelect, and a marquee drag reports every ref it caught via onSelectMany. Walls sit
  // outside all of this — they stay single-select only (see the group-drag/rotate notes below).
  selected: SelectedRef[];
  onSelect: (ref: SelectedRef | null) => void;
  onToggleSelect?: (ref: SelectedRef) => void;
  onSelectMany?: (refs: SelectedRef[], additive: boolean) => void;
  /** A point drawn — `clicks` is the click's count (2 on a double-click's second click), for a host
   *  that keeps its own drawing (the /halls trace finishes on it, a wall run ends on it). */
  onAddVertex: (p: Point, clicks?: number) => void;
  onCloseOutline: () => void;
  onCancelDraw?: () => void; // Escape while drawing — the host throws the in-progress points away (the tool stays)
  /** Backspace, and Ctrl+Z while a drawing is open (spec §6, lib/studio/draw-keys.ts): the host takes
   *  its last point away. Open = the canvas's own outline has points, or the host's `drawFrom` is set. */
  onRemoveLastVertex?: () => void;
  /** The close a click at `p` would make along the drawing it started on (spec §2, EVE-157): an SVG
   *  path in plan mm, drawn dashed in accent under the band, or null. Asked in render (draw mode
   *  re-renders per move already). */
  closePreview?: (p: Point) => string | null;
  /** Tab while a close is shown: the other way round (spec §2, DECIDE 3). */
  onFlipClose?: () => void;
  onMoveVertex: (idx: number, p: Point) => void;
  // A press-and-drag on a side's BODY pushes the whole side along its normal: both ends move
  // together and the neighbouring sides follow (the stage tool's pushSide). Reported as the two
  // ends' absolute points every frame, worked out from where the press started — so the host's
  // undo entry is one gesture, like a vertex drag. Bowing stays on the diamond at the midpoint.
  // Supplying this is what makes a side draggable at all; without it a side only selects.
  onMoveWall?: (edgeIdx: number, a: Point, b: Point) => void;
  // Edit mode: a double-click on a side adds a point where it fell (`t` is the side's own parameter,
  // geometry.ts edgeParamAt), and on a point takes it away (connected drawings §5.1).
  onInsertVertex?: (edgeIdx: number, t: number) => void;
  onRemoveVertex?: (idx: number) => void;
  onMoveWallHandle: (edgeIdx: number, which: "bulge" | "c1" | "c2", p: Point) => void;
  // Fires once per pointermove during a group drag/rotate — every selected ref's next absolute
  // point (or, for rotate, position+facing), batched so the host coalesces it into one undo entry.
  onMoveSelection?: (moves: { ref: SelectedRef; point: Point }[]) => void;
  onRotateFixtureGroup?: (updates: { id: string; x: number; y: number; rotationDeg: number }[]) => void;
  onMoveEntrance?: (id: string, p: Point) => void;
  onMoveStage?: (p: Point) => void;
  onMoveBar?: (id: string, p: Point) => void;
  onUpdateStage?: (patch: Partial<Fixture>) => void;
  onUpdateBar?: (id: string, patch: Partial<Fixture>) => void;
  onToggleWallLock?: (edgeIdx: number) => void;
  // End of a gesture — one drag, however many onMove calls it made. The host closes its history
  // entry here; discrete edits (a placed vertex, a deleted door) need no such marker.
  onCommit?: () => void;
  /** What a typed or shown length is in. A hall is traced in metres; a catalog footprint is a
   *  cm-scale thing and its editor asks and answers in centimetres (metres again from 10m up). */
  lengthUnit?: "m" | "cm";
  /** The angle lock while drawing: the step, and whether it is counted from the shape's FIRST side
   *  (the stage tool's rule — a table drawn at an angle is square to itself) or from the page's own
   *  axes (how a hall is traced). Alt frees it either way — or, with `drawAngleFree`, the lock is OFF
   *  and Alt puts it on: a side then goes where the pointer is, pulled square only by the points
   *  already drawn (the catalog's free draw, 2026-11-01, the user: "it forces the direction"). */
  drawAngleStepDeg?: number;
  drawAngleFromFirstSide?: boolean;
  drawAngleFree?: boolean;
  canUndo?: boolean; // the undo/redo pair only renders when the host offers a history
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  // Right-click builds its menu from these (e.g. the hall's add entrance/stage/bar). No items → no menu.
  contextMenuItems?: (point: Point) => ContextMenuItem[];
  /** The hand tool: a plain left drag moves the view, over anything drawn on the plan. Space held
   *  does the same for the length of the press, whatever this is. */
  panTool?: boolean;
  // World-space content painted under everything the canvas owns (below the walls, above the grid).
  // The venue plan puts its zone tints and fixed features here, so a wall shared by two zones is
  // still drawn once, by the canvas, on top of both — rather than each zone painting its own copy.
  // Either plain JSX, or a function given the canvas's own pointer→world transform — which is what
  // lets a host layer drag something without reimplementing (or mis-implementing) the conversion.
  backdrop?: CanvasLayer;
  // World-space content painted directly ABOVE the walls but below every handle — door openings,
  // which only read as gaps if they overpaint the wall they cut through.
  overlay?: CanvasLayer;
  // World-space content painted LAST, over every figure the canvas draws itself — the wall lengths,
  // the tape, the guides. For the handles a measurement must never cover: the rotate knob sat under
  // a wall's length label (which took its click) and under a hung item's ties (the user, 2026-10-17).
  topmost?: CanvasLayer;
  // HTML drawn BEHIND the plan — a picture of the same world (the shape editor's room seen from the
  // front, components/scene/ortho-underlay.tsx). Laid out against the SETTLED view's world box and
  // carried to the live view by the HUD's CSS transform, so a pan or a zoom re-renders nothing. Pass
  // a stable function (useCallback): it is called again only when it or the settled view changes.
  underlay?: (view: { minX: number; minY: number; w: number; h: number }) => ReactNode;
  // A connected wall graph, drawn and reshaped alongside `outline`. Its nodes join the snap
  // references, so tracing a new wing aligns to the walls already on the plan.
  graph?: CanvasGraph;
  // `alt`: Alt was held on the move — the host lets the corner go free (no merge on drop).
  onMoveGraphNode?: (nodeId: string, p: Point, info?: { alt: boolean }) => void;
  // A double-click on a wall (it splits there — lib/venues/wall-split.ts) and on a corner (it is
  // taken away). Absent = no double-click verb.
  onSplitGraphWall?: (wallId: string, p: Point) => void;
  onRemoveGraphNode?: (nodeId: string) => void;
  // Bowing a wall. "bulge" is the diamond on the wall's middle — drag it and the wall curves through
  // the pointer; "c1"/"c2" are the two bezier points a curved wall exposes for asymmetric shaping.
  // Supplying this is what puts the handles on screen at all, so a host that is mid-draw (or one
  // whose walls are not curvable) leaves it off and gets exactly the straight-wall canvas it had.
  onCurveGraphWall?: (wallId: string, which: "bulge" | "c1" | "c2", p: Point) => void;
  // Graph selection. Supplying onSelectGraph is what makes walls clickable at all — a host that is
  // mid-draw leaves it off, so a click meant to place a corner can't be swallowed by the wall it
  // lands on. Node handles are drawn whenever either this or onMoveGraphNode is present.
  // `additive` is the shift modifier: the host toggles rather than replaces.
  graphSelection?: CanvasGraphRef[];
  onSelectGraph?: (ref: CanvasGraphRef | null, additive: boolean) => void;
  // A marquee drag finished. The canvas reports the box rather than the hits, because everything
  // selectable here belongs to the host — the graph is its data, and so is whatever it drew into
  // backdrop/overlay. Hit-testing it here would mean teaching the canvas what a zone is.
  // `additive` is any modifier (Shift/Ctrl/Cmd held through the release); `mode` says which: Shift
  // ADDS the box's catch to the selection, Ctrl/Cmd TOGGLES it — the one gesture that can take
  // things OUT of a selection in bulk, which a band that only ever added could not.
  onMarquee?: (box: { minX: number; minY: number; maxX: number; maxY: number }, additive: boolean, mode: MarqueeMode) => void;
  // A click on empty canvas in edit mode, in world mm — for a host whose current tool means "put one
  // here" (the studio's click-to-place tables). It fires alongside the selection-clearing onSelect
  // (null), not instead of it: what the click MEANS is the host's business, and a host with no tool
  // armed simply ignores the point.
  onCanvasClick?: (p: Point) => void;
  // Something was dragged onto the canvas from outside it (the studio's catalog rail), reported at
  // the world point it landed on. Supplying this is what turns on dragover/drop handling at all —
  // the canvas never claims a drop a host isn't listening for.
  onDropAt?: (e: React.DragEvent, p: Point) => void;
  /** More points the fitted view must include, beyond the outline — things a host draws in its own
   *  layer (the added shapes of a catalog item) that would otherwise open off-screen. */
  framePoints?: Point[];
  // What a DROP coming in from outside the canvas should align to. Supplying it turns the same
  // alignment and equal-gap pull (and the same guide lines) on for that drag, which otherwise had
  // none: an item dragged off the rail landed wherever the pointer happened to be, so the first
  // thing the designer did after every single drop was nudge it into line with the row beside it.
  //
  // A FUNCTION, not a value: what is being carried is only known once the drag has started, and the
  // canvas has not re-rendered since. It is called on each dragover. Omitted = a raw drop point,
  // which is what a host placing a door on a wall it has already hit-tested wants.
  dropSnap?: () => HostSnapOptions | null;
  /** The raw plan point under an incoming drag, on every dragover — `null` when it leaves or lands.
   *  For a host that lights what the drop will take (a curtain's rod); it must set state only when
   *  what it shows changes. */
  onDragOverAt?: (p: Point | null) => void;
  // Edit-mode cursor. A host holding an armed tool says so here rather than reaching over the
  // canvas with a wrapper class, which the svg's own cursor would win against anyway.
  cursor?: "default" | "crosshair";
  /** What this surface IS, for screen readers — the same canvas is a hall plan on one screen and an
   *  event's design on the next. */
  ariaLabel?: string;
  // Where the rubber-band starts when there is no `outline` to hang it off — a graph host passes
  // the corner its current run reached. Ignored while an outline is being drawn.
  drawFrom?: Point | null;
  // Frame this world-space box. Re-fits every time `nonce` changes, so "show me this zone" works
  // twice in a row. The move is animated: on a property with five zones an instant jump to a
  // different corner of the plan reads as a redraw, not as travel.
  focus?: CanvasFocus | null;
  padMm?: number; // frame padding + minimum extent + grid spacing — hall-scale by default, smaller for
  minExtentMm?: { w: number; h: number }; // product footprints (cm-scale) so a small shape isn't tiny
  gridMm?: number;
  /** The grid's own line colour — a `text-*` class, read via currentColor. Defaults to the
   *  hairline every canvas used against its old white background; a host that paints its own
   *  bg-canvas a colour close to text-border in value (the halls screen's light-purple canvas,
   *  say) needs a line with more contrast against it, or the grid just disappears. */
  gridColorClassName?: string;
  /** What the tape can pick up as a whole — press or release inside one and the measurement runs
   *  from its EDGE. Topmost last, like the drawing order. Omitted = the tape measures between points
   *  only. A FUNCTION is read only while the tape is armed: the outlines of everything on a plan are
   *  not cheap, and a host that hands them over lazily pays for them only when they are measured.
   *  Used for HIT-TESTING — at a press and a release, when nothing else is moving. */
  measureTargets?: MeasureTarget[] | (() => MeasureTarget[]);
  /** One target by id, read off the document AS IT IS IN THIS RENDER. A measurement anchored to an
   *  item is re-resolved every render so it follows the item while it is dragged; the list above is
   *  published after the host's commit, which is one render behind during a drag, and a tape read
   *  off it would lag the table by a frame. A host that can answer synchronously hands this over
   *  (the studio: itemGeometry is cached per item object, so two lookups a frame cost nothing);
   *  without it the list is searched. */
  measureTargetById?: (id: string) => MeasureTarget | undefined;
  /** The other drawings on this canvas, as JOIN TARGETS (lib/studio/joins.ts; EVE-155): a drawn
   *  point, a dragged corner and the tape's ends land exactly on their corners, side middles, quarter
   *  points and sides (Alt: free). Read lazily — at the first ask of a gesture, then kept for it — so
   *  hand a getter over a CACHED list (lib/venues/join-targets.ts, lib/studio/sketch-joins.ts,
   *  lib/catalog/shape-joins.ts): the same array while nothing changed is what keeps the index built
   *  once. Omitted = no joins. */
  joinTargets?: () => readonly JoinTarget[];
  /** The centre-line guides (the crosshair button): `plan` is the area whose middle matters — the
   *  event's zones, the hall — and `items` the selection's own boxes. Supplying this is what puts the
   *  button on the canvas at all. */
  centerGuides?: { plan?: CanvasGuideBox | null; items?: CanvasGuideBox[] };
  /** What is selected, for a phone (EVE-217): the details sheet comes up over the plan's foot, and what it
   *  is about must not be under it. `key` names the selection, so a drag of it asks for nothing. */
  keepInView?: { key: string; boxes: CanvasGuideBox[] };
  /** A host's own view toggles, sitting in the canvas's tool strip beside the ruler and the tape —
   *  one strip of view controls, rather than a second one floating somewhere else. */
  toolbarExtras?: ReactNode;
  /** Whether "הצגת מידות" starts ON in edit mode (it always does while drawing). The catalog's shape
   *  editor figures the selection's size from the first moment (2026-11-09, the user's redesign). */
  defaultDims?: boolean;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  // THE CAMERA. Everything on the plan is drawn in world millimetres inside one <g> (worldRef) whose
  // transform is the view; the <svg> itself is plain screen pixels. Pan and zoom write that one
  // attribute straight to the DOM, frame by frame, and nothing re-renders for it: the hundreds of
  // tables, chairs and textures a plan is made of are the same elements before and after, only
  // transformed. The view used to be the <svg>'s viewBox held in React state, so every wheel step
  // and every pixel of a pan re-rendered the whole scene — every host layer, every node, every
  // texture's filter graph — which is what made a zoom on a full plan stutter and a pan lag behind
  // the hand.
  //
  // `center`/`mmPerPx` below are the SETTLED view — React state, committed when a gesture ends (a
  // pan's release, ~120ms after the last wheel tick, the end of a fly-in). Everything sized by the
  // zoom in render — handles, labels, hit areas, the layers' `mm()` — reads the settled zoom, so a
  // zoom in flight scales them along with the content for a few frames and the commit lays them
  // out again at their proper screen size. That is the trade every transform-based canvas makes,
  // and nobody sees it; what they saw before was the stutter.
  const worldRef = useRef<SVGGElement>(null);
  const gridRef = useRef<SVGPatternElement>(null);
  const gridPathRef = useRef<SVGPathElement>(null);
  const hudRef = useRef<HTMLDivElement>(null);
  // The underlay rides with the HUD: laid out against the settled view, carried by the same transform.
  const underlayRef = useRef<HTMLDivElement>(null);
  const gridId = useId();
  // Last known pointer position in CLIENT px, kept alongside cursorRaw (which is in world mm and
  // only updates on an actual pointermove): the edge-autopan loop below still needs to know where
  // the cursor is sitting on frames where the mouse itself hasn't moved — which is exactly every
  // frame while it is pinned against the canvas edge, the situation it exists to handle.
  const lastClientPos = useRef<{ x: number; y: number } | null>(null);
  const [cursorRaw, setCursorRaw] = useState<Point | null>(null); // unsnapped pointer, in mm — the snap is re-derived per render
  const [menu, setMenu] = useState<{ x: number; y: number; items: ContextMenuItem[] } | null>(null);
  const [rect, setRect] = useState({ w: 0, h: 0 });
  const [center, setCenter] = useState<Point>({ x: DEFAULT_EXTENT.w / 2, y: DEFAULT_EXTENT.h / 2 });
  const [mmPerPx, setMmPerPx] = useState(20); // world mm per screen px — the zoom level
  // The LIVE view: where the camera actually is, this frame. Written by every pan, zoom, fit and
  // fly-in and applied to the DOM at once (applyView); folded into the settled state above by
  // commitView when the gesture is over.
  const live = useRef({ cx: DEFAULT_EXTENT.w / 2, cy: DEFAULT_EXTENT.h / 2, mmPerPx: 20 });
  const rectRef = useRef(rect);
  const settledRef = useRef({ cx: center.x, cy: center.y, mmPerPx });
  const [spaceHeld, setSpaceHeld] = useState(false);
  // Space is the plan's only while nothing else has the focus (EVE-179, lib/keyboard.ts spacePans):
  // whether this press is held (read in the key handlers, which outlive a render), the element the
  // pointer last put the focus on, and whether the pointer is over the plan.
  const spaceHeldRef = useRef(false);
  const pointerFocused = useRef<Element | null>(null);
  const overPlan = useRef(false);
  const [altHeld, setAltHeld] = useState(false); // Alt releases the angle lock (Shift is already the big-step modifier)
  const [hoverClose, setHoverClose] = useState(false);
  // Which wall is live: hovered, or mid-drag on its own bulge handle. Pointer capture swallows the
  // wall's hover events for the length of a drag, so the drag flag is what keeps the handle from
  // disappearing out from under the pointer that is holding it.
  const [hoverWall, setHoverWall] = useState<number | null>(null);
  const [dragWall, setDragWall] = useState<number | null>(null);
  // The same pair for the graph's walls, which are keyed by id rather than by position in an array.
  const [hoverGraphWall, setHoverGraphWall] = useState<string | null>(null);
  const [dragGraphWall, setDragGraphWall] = useState<string | null>(null);
  // A fixture's live rotation, for the angle pill — the fixture lives in SVG, the pill is an HTML
  // overlay, so the marker reports the angle up rather than drawing it itself.
  const [rotating, setRotating] = useState<{ deg: number; locked: boolean; at: Point } | null>(null);
  // The two alignment axes, plus any run of equal gaps the drag landed on. One state, because they
  // are one answer to one question — where this thing is lining up — and they clear together.
  const [guides, setGuidesRaw] = useState<Guides>({ x: null, y: null });
  // Only a CHANGE re-renders. A host drag asks for a snap on every pointermove, and most frames
  // answer with the same guides as the last — handing React the same object back is what lets it
  // bail out instead of re-rendering the canvas per frame for lines that did not move.
  const setGuides = useCallback((next: Guides) => setGuidesRaw((prev) => (sameGuides(prev, next) ? prev : next)), []);
  // Measurements default on while drawing (that's when they're the point) and off once the shape is
  // closed — until the ruler button is pressed, after which the choice is the user's and sticks.
  const [dimsOverride, setDimsOverride] = useState<boolean | null>(null);
  // THE TAPE MEASURE. `tapeOn` is the armed tool. A measurement is DRAGGED out — press on the empty
  // floor (or Alt+press anywhere, an item included), pull to the other point or thing, let go — and
  // then it STAYS: `measurements` is every one taken since the tool was armed, each with its own
  // figure, until Escape or the tool is put down. An end set down inside a MeasureTarget is that
  // whole thing, re-resolved every render (lib/studio/tape.ts), so a tape to a table keeps reading
  // to the table while it is dragged, and a tape to a table since deleted goes with it.
  //
  // It answers the question the wall labels never could: how far is the stage from the first row of
  // tables, is that aisle wide enough for a wheelchair, will the dance floor fit between those two
  // columns. Every one of those is a distance between two points that are not the ends of a wall,
  // and until now the only way to get it was to draw something and delete it again.
  const [tapeOn, setTapeOn] = useState(false);
  const [measurements, setMeasurements] = useState<TapeMeasurement[]>([]);
  // The one being pulled out right now — written once per animation frame from the gesture's own
  // ref (tapeGesture), never per pointermove.
  const [tapeDraft, setTapeDraft] = useState<{ a: TapeAnchor; b: TapeAnchor } | null>(null);
  // The live tape gesture: the fixed end, the latest raw pointer position (and whether Shift is
  // held), and the frame that will paint it. `cancelled` is Escape mid-drag — the release then adds
  // nothing.
  const tapeGesture = useRef<{ a: TapeAnchor; raw: Point | null; shift: boolean; frame: number | null; cancelled: boolean } | null>(null);
  // The centre-line guides. Off by default: a hall with a crosshair through it all evening is noise,
  // and the question "is this centred" is asked in moments, not continuously.
  const [guidesOn, setGuidesOn] = useState(false);
  const [moreTools, setMoreTools] = useState(false);
  // The SketchUp value-control-box: type a length (Tab switches to the angle) and Enter commits the
  // next corner at exactly that dimension instead of wherever the cursor happened to be.
  const [entry, setEntry] = useState<{ field: "length" | "angle"; length: string; angle: string } | null>(null);
  const entryRef = useRef<HTMLInputElement>(null);
  const didInit = useRef(false);
  const followed = useRef(0); // outline length the view last chased, so a point is only followed once
  // `deferred` marks a pan that started as a plain drag on empty canvas rather than with the space
  // key: it holds its anchor and takes no pointer capture until the drag threshold is crossed, so
  // the click that ends a press-without-movement still reaches whatever is underneath.
  const pan = useRef<{ x: number; y: number; moved: boolean; deferred?: boolean; ax: number; ay: number } | null>(null);
  const panMoved = useRef(false); // outlives the pan itself, so the click that ends one can't also drop a vertex
  // Marquee (rubber-band) select: a drag started on empty canvas in edit mode. Corners are tracked
  // in mm (via clientToMm) so the live rectangle renders directly in SVG user space; the client-px
  // anchor is kept alongside just to gate the same DRAG_THRESHOLD_PX a click needs to become a drag.
  const marquee = useRef<{ anchorClientX: number; anchorClientY: number; x0: number; y0: number; x1: number; y1: number; moved: boolean } | null>(null);
  const marqueeMoved = useRef(false); // mirrors panMoved — the click that ends a marquee drag mustn't also clear the selection
  const [marqueeBox, setMarqueeBox] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  // One live group-drag gesture: every selected ref's drag-start position, snapshotted the moment
  // the drag crosses the threshold, so the whole group is re-derived each frame from one shared
  // delta off a fixed origin rather than drifting from repeated relative nudges.
  const groupDrag = useRef<{ start: Point; snapshot: { ref: SelectedRef; origin: Point }[] } | null>(null);
  // A live group-rotate gesture: the pivot and every member's starting position/facing, frozen at
  // the moment the drag crosses the threshold — the angle lock snaps the *sweep* (how far the
  // pointer has turned since then) to a step, not each member's absolute final facing, so a locked
  // group rotation is a clean shared turn rather than each fixture landing on its own nearest step.
  const groupRotate = useRef<{ pivot: Point; handleY: number; startDeg: number; snapshot: { id: string; origin: Point; rotationDeg: number }[] } | null>(null);

  const showDims = dimsOverride ?? (defaultDims || mode === "draw");
  // Every length this canvas shows or takes goes through these, in the host's unit (lengthUnit): a
  // hall in metres to the centimetre, a catalog footprint in centimetres — metres again from 10m up,
  // where "1,240 ס״מ" stops being a number anyone reads.
  const inCm = lengthUnit === "cm";
  const fmtLenBare = (lengthMm: number) => (inCm && lengthMm < 10000 ? `${+(lengthMm / 10).toFixed(1)}` : (lengthMm / 1000).toFixed(2));
  const fmtLen = (lengthMm: number) => `${fmtLenBare(lengthMm)} ${inCm && lengthMm < 10000 ? "ס״מ" : "מ׳"}`;
  const unitLabel = inCm ? "ס״מ" : "מ׳";
  const typedToMm = (v: number) => v * (inCm ? 10 : 1000);
  // Whether a rubber-band drag has anywhere to report to. A host that takes no multi-selection gets
  // drag-to-pan on empty canvas instead of a selection box that selects nothing.
  const canMarquee = !!onSelectMany || !!onMarquee;

  // Where the view should sit when fitted: hug the shape, or hold a fixed frame while first drawing
  // (recomputing to hug a single point would fling it into the corner).
  // A graph host has no outline to hug, so an empty outline is not the same as an empty canvas —
  // fall back to the fixed frame only when there is genuinely nothing drawn yet.
  const graphFramePoints: Point[] = graph ? graph.nodes.map((n) => ({ x: n.x, y: n.y })) : [];
  const contentBox =
    mode === "draw" && outline.length < 3 && graphFramePoints.length === 0
      ? { minX: -padMm, minY: -padMm, w: minExtentMm.w, h: minExtentMm.h }
      : computeViewBox(outline, stage, bars, padMm, minExtentMm, framePoints ? [...graphFramePoints, ...framePoints] : graphFramePoints);

  // The settled view's world box — what the HTML overlays are laid out against (worldToPx) and what
  // the viewport-spanning guide lines take their extent from. 1 screen px == mmPerPx world units
  // everywhere. Until we've measured the container, fall back to the fitted box.
  const hasRect = rect.w > 0 && rect.h > 0;
  const vb = hasRect
    ? { minX: center.x - (rect.w * mmPerPx) / 2, minY: center.y - (rect.h * mmPerPx) / 2, w: rect.w * mmPerPx, h: rect.h * mmPerPx }
    : contentBox;
  // A viewport either side of the settled view: what a line meant to cross the whole screen spans,
  // so it still does while the live view is a pan or a zoom away from the settled one.
  const span = { minX: vb.minX - vb.w, maxX: vb.minX + 2 * vb.w, minY: vb.minY - vb.h, maxY: vb.minY + 2 * vb.h };

  // The view is moving: say so on the <svg> itself (no React state — a re-render per wheel step is
  // the cost being avoided), so the costly texture filters stand down until it settles (globals.css).
  const movingTimer = useRef<number | undefined>(undefined);
  const markMoving = useCallback(() => {
    const svg = svgRef.current;
    if (!svg) return;
    if (!svg.hasAttribute("data-moving")) svg.setAttribute("data-moving", "");
    window.clearTimeout(movingTimer.current);
    movingTimer.current = window.setTimeout(() => svg.removeAttribute("data-moving"), 200);
  }, []);
  useEffect(() => () => window.clearTimeout(movingTimer.current), []);
  // A plan OPENS moving, too: it is painted at the fallback frame, then fitted once measured, then
  // often flown to a zone — three frames nobody looks at, and each one used to rasterise every
  // texture's noise and every plant's filter in full. Before the first paint, so not even that one
  // pays; the grain comes in once, ~200ms after the view has come to rest.
  useLayoutEffect(() => {
    markMoving();
  }, [markMoving]);

  // Put the live camera on the DOM: the world group's transform, the screen-space grid (its cell
  // and phase follow the view so the lines stay put under the plan), and the HTML overlays' carry.
  // No React involved — this is the whole of what a pan or a zoom frame costs.
  const applyView = useCallback(() => {
    const v = live.current;
    const { w, h } = rectRef.current;
    worldRef.current?.setAttribute("transform", worldTransform(v, w, h));
    // How far out the view is, for the drawings that carry two levels of detail (a flower's
    // spiral, components/flower-symbol.tsx): written on the <svg> like data-moving, read by CSS,
    // so crossing the threshold re-renders nothing.
    const svg = svgRef.current;
    if (svg) {
      const lod = v.mmPerPx > FAR_LOD_MM_PER_PX ? "far" : "near";
      if (svg.getAttribute("data-lod") !== lod) svg.setAttribute("data-lod", lod);
    }
    const grid = gridRef.current;
    if (grid) {
      const cell = adaptiveGridMm(v.mmPerPx) / v.mmPerPx;
      const ox = w / 2 - v.cx / v.mmPerPx;
      const oy = h / 2 - v.cy / v.mmPerPx;
      grid.setAttribute("x", String(((ox % cell) + cell) % cell));
      grid.setAttribute("y", String(((oy % cell) + cell) % cell));
      grid.setAttribute("width", String(cell));
      grid.setAttribute("height", String(cell));
      gridPathRef.current?.setAttribute("d", `M ${cell} 0 L 0 0 0 ${cell}`);
    }
    const carry = hudTransform(settledRef.current, v, w, h);
    if (hudRef.current) hudRef.current.style.transform = carry;
    if (underlayRef.current) underlayRef.current.style.transform = carry;
    markMoving();
  }, [markMoving]);
  // Fold the live camera into React state. Only the settled view re-renders anything, so this is
  // called once per GESTURE, never per frame.
  const commitTimer = useRef<number | undefined>(undefined);
  const commitView = useCallback(() => {
    window.clearTimeout(commitTimer.current);
    commitTimer.current = undefined;
    const v = live.current;
    const s = settledRef.current;
    if (s.cx === v.cx && s.cy === v.cy && s.mmPerPx === v.mmPerPx) return;
    setCenter({ x: v.cx, y: v.cy });
    setMmPerPx(v.mmPerPx);
  }, []);
  /** Commit once the gesture has been quiet for `ms` — a wheel sends a tick every few milliseconds,
   *  and the view settles when they stop. */
  const scheduleCommit = useCallback((ms = 120) => {
    window.clearTimeout(commitTimer.current);
    commitTimer.current = window.setTimeout(commitView, ms);
  }, [commitView]);
  useEffect(() => () => window.clearTimeout(commitTimer.current), []);
  // Settled state landed (or the container was resized): remember it for the overlay carry and
  // re-apply, so the DOM and React agree again and the overlays snap back onto their anchors.
  useLayoutEffect(() => {
    rectRef.current = rect;
    settledRef.current = { cx: center.x, cy: center.y, mmPerPx };
    applyView();
  }, [rect, center, mmPerPx, applyView]);

  const clampZoom = (m: number) => Math.min(MAX_MM_PER_PX, Math.max(MIN_MM_PER_PX, m));
  /** Move the live camera and show it, this frame. */
  const setLive = useCallback(
    (next: Partial<{ cx: number; cy: number; mmPerPx: number }>) => {
      Object.assign(live.current, next);
      applyView();
    },
    [applyView],
  );
  const fitTo = (box: { minX: number; minY: number; w: number; h: number }, rw: number, rh: number) => {
    if (rw === 0 || rh === 0) return;
    // Clamped through the same ceiling manual zoom obeys (see clampZoom) — otherwise a plan big
    // enough to need more than MAX_MM_PER_PX to fit lands the view beyond what a manual zoom-out
    // can ever reach, and the first scroll or tap of "-" snaps it back down to the ceiling instead of
    // continuing outward, which reads as "zooming out doesn't work" rather than "already at the limit".
    setLive({ mmPerPx: clampZoom(Math.max(box.w / rw, box.h / rh) * 1.06), cx: box.minX + box.w / 2, cy: box.minY + box.h / 2 });
    commitView();
  };

  const focusAnim = useRef<number | null>(null);
  const cancelFocus = () => {
    if (focusAnim.current !== null) cancelAnimationFrame(focusAnim.current);
    focusAnim.current = null;
  };
  // Where a focused box wants the view to sit — one calculation, so a cut and a tween land in
  // exactly the same place and "show me this" cannot mean two different frames.
  const focusTarget = (box: { minX: number; minY: number; w: number; h: number }, rw: number, rh: number) => ({
    x: box.minX + box.w / 2,
    y: box.minY + box.h / 2,
    mmPerPx: Math.min(MAX_MM_PER_PX, Math.max(MIN_MM_PER_PX, Math.max(box.w / rw, box.h / rh) * 1.18)),
  });

  // Straight to the box, no travel — see CanvasFocus.immediate.
  const jumpTo = (box: { minX: number; minY: number; w: number; h: number }, rw: number, rh: number) => {
    cancelFocus();
    if (rw === 0 || rh === 0 || box.w <= 0 || box.h <= 0) return;
    const to = focusTarget(box, rw, rh);
    setLive({ cx: to.x, cy: to.y, mmPerPx: to.mmPerPx });
    commitView();
  };

  // Eased travel to a box, rather than a cut.
  const animateTo = (box: { minX: number; minY: number; w: number; h: number }, rw: number, rh: number) => {
    if (rw === 0 || rh === 0 || box.w <= 0 || box.h <= 0) return cancelFocus();
    travelTo(focusTarget(box, rw, rh));
  };
  // Any pan or zoom the user starts mid-flight cancels it — the view is theirs the moment they touch it.
  // Every frame is a live write; the settled view is committed once, when the flight lands.
  const travelTo = (to: { x: number; y: number; mmPerPx: number }) => {
    cancelFocus();
    const from = { ...live.current };
    let t0: number | null = null; // the first frame's own timestamp — the clock rAF already hands us
    const step = (now: number) => {
      t0 ??= now;
      const k = easeOutCubic(Math.min(1, (now - t0) / FOCUS_MS));
      setLive({ cx: from.cx + (to.x - from.cx) * k, cy: from.cy + (to.y - from.cy) * k, mmPerPx: from.mmPerPx + (to.mmPerPx - from.mmPerPx) * k });
      if (k < 1) focusAnim.current = requestAnimationFrame(step);
      else {
        focusAnim.current = null;
        commitView();
      }
    };
    focusAnim.current = requestAnimationFrame(step);
  };
  useEffect(() => cancelFocus, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const update = () => {
      const r = svg.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setRect({ w: r.width, h: r.height });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(svg);
    return () => ro.disconnect();
  }, []);

  // Fit once, as soon as the container has been measured.
  useEffect(() => {
    if (!didInit.current && rect.w > 0 && rect.h > 0) {
      didInit.current = true;
      rectRef.current = rect;
      fitTo(contentBox, rect.w, rect.h);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rect.w, rect.h]);

  const mm = (px: number) => px * mmPerPx; // screen px → world mm, for markers that stay a fixed screen size

  // Through the WORLD group's own CTM, which already carries the live camera — so a point read
  // mid-pan is right this frame, not after the next render. Made ONCE (it closes over nothing but
  // the element refs, which never change), so the layer context built on it keeps one identity.
  const [clientToMm] = useState(
    () =>
      (clientX: number, clientY: number): Point => {
        const ctm = worldRef.current?.getScreenCTM();
        if (!ctm) return { x: 0, y: 0 };
        const loc = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
        return { x: loc.x, y: loc.y };
      },
  );
  const mmToClient = (p: Point): { x: number; y: number } => {
    const ctm = worldRef.current?.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const screen = new DOMPoint(p.x, p.y).matrixTransform(ctm);
    return { x: screen.x, y: screen.y };
  };

  const zoomByCenter = (factor: number) => {
    cancelFocus();
    setLive({ mmPerPx: clampZoom(live.current.mmPerPx * factor) });
    commitView();
  };
  const zoomAround = (clientX: number, clientY: number, factor: number) => {
    cancelFocus();
    const svg = svgRef.current;
    if (!svg) return;
    const r = svg.getBoundingClientRect();
    const world = clientToMm(clientX, clientY);
    const next = clampZoom(live.current.mmPerPx * factor);
    const sx = clientX - (r.left + r.width / 2); // cursor offset from viewport centre, px
    const sy = clientY - (r.top + r.height / 2);
    setLive({ cx: world.x - sx * next, cy: world.y - sy * next, mmPerPx: next }); // keep the cursor's world point put
  };
  /** Slide the live camera by a screen delta. */
  const panBy = (dxPx: number, dyPx: number) => {
    const v = live.current;
    setLive({ cx: v.cx + dxPx * v.mmPerPx, cy: v.cy + dyPx * v.mmPerPx });
  };

  // TWO FINGERS ARE THE VIEW — a phone or a tablet has no wheel, no Space and no middle button, and a
  // client looking at their sketch on one is the reason this exists (the client side, 2026-10).
  // Pinch zooms about the fingers and moving them both pans, in one gesture, through the same live
  // camera as the wheel: setLive per move, one commitView when a finger lifts — nothing re-renders
  // per frame. The second finger is taken in the capture phase (onPointerDownCapture below) before
  // any item sees it, and whatever the first finger had started — a table's drag, a marquee, a pan —
  // lets go where it stands.
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ ids: [number, number]; d0: number; world: Point; mm0: number; left: number; top: number; w: number; h: number } | null>(null);
  /** A finger came down. True when it started a pinch — the press is the view's then, not the item's. */
  const touchDown = (e: React.PointerEvent): boolean => {
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // A view on its way somewhere stops under the finger, or what it grabs would slide from under it.
    if (focusAnim.current !== null) {
      cancelFocus();
      commitView();
    }
    const svg = svgRef.current;
    if (touches.current.size !== 2 || pinch.current || !svg) return false;
    cancelAllGestures();
    pan.current = null;
    marquee.current = null;
    setMarqueeBox(null);
    cancelFocus();
    const [[ia, a], [ib, b]] = [...touches.current.entries()];
    const r = svg.getBoundingClientRect();
    const v = live.current;
    const mx = (a.x + b.x) / 2 - r.left;
    const my = (a.y + b.y) / 2 - r.top;
    pinch.current = {
      ids: [ia, ib],
      d0: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      world: { x: v.cx + (mx - r.width / 2) * v.mmPerPx, y: v.cy + (my - r.height / 2) * v.mmPerPx },
      mm0: v.mmPerPx,
      left: r.left,
      top: r.top,
      w: r.width,
      h: r.height,
    };
    return true;
  };
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "touch" || !touches.current.has(e.pointerId)) return;
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const p = pinch.current;
      if (!p) return;
      e.preventDefault();
      const a = touches.current.get(p.ids[0]);
      const b = touches.current.get(p.ids[1]);
      if (!a || !b) return;
      const d = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      const mmPerPx = Math.min(MAX_MM_PER_PX, Math.max(MIN_MM_PER_PX, (p.mm0 * p.d0) / d));
      const mx = (a.x + b.x) / 2 - p.left;
      const my = (a.y + b.y) / 2 - p.top;
      setLive({ cx: p.world.x - (mx - p.w / 2) * mmPerPx, cy: p.world.y - (my - p.h / 2) * mmPerPx, mmPerPx });
    };
    const up = (e: PointerEvent) => {
      if (e.pointerType !== "touch") return;
      touches.current.delete(e.pointerId);
      const p = pinch.current;
      if (p && p.ids.includes(e.pointerId)) {
        pinch.current = null;
        swallowNextClick(); // the lift is not a tap on whatever is under it
        commitView();
      }
    };
    window.addEventListener("pointermove", move, { capture: true, passive: false });
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    return () => {
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
    };
  }, [setLive, commitView]);

  // World mm → container px against the SETTLED view. The overlays are positioned by this during
  // render and carried to the live view by hudTransform in between commits.
  const worldToPx = (p: Point) => ({ x: (p.x - vb.minX) / mmPerPx, y: (p.y - vb.minY) / mmPerPx });

  const fixtureRefs = (excludeId?: string): Point[] =>
    [stage, ...bars].filter((f): f is Fixture => !!f && f.id !== excludeId).map((f) => ({ x: f.x, y: f.y }));

  // --- multi-select -----------------------------------------------------------------------------
  const isSel = (kind: SelectedKind, id: string) => selected.some((r) => r.kind === kind && r.id === id);
  // Every selectable ref's current world position — used to snapshot a group drag's origin and to
  // hit-test a marquee rectangle. Walls are excluded (see the props doc): they have no single point
  // to test, and take no part in group drag/rotate/delete.
  const posOf = (ref: SelectedRef): Point | null => {
    if (ref.kind === "vertex") return outline[Number(ref.id)] ?? null;
    if (ref.kind === "entrance") {
      const en = entrances.find((e) => e.id === ref.id);
      if (!en) return null;
      const a = outline[en.wallIndex];
      const b = outline[(en.wallIndex + 1) % outline.length];
      return a && b ? pointAtDistance(a, b, en.distanceMm) : null;
    }
    if (ref.kind === "stage") return stage ? { x: stage.x, y: stage.y } : null;
    if (ref.kind === "bar") {
      const b = bars.find((x) => x.id === ref.id);
      return b ? { x: b.x, y: b.y } : null;
    }
    return null;
  };
  // A ref's full extent, not just its centre — the group selection outline sizes itself off this,
  // so it actually surrounds a rotated fixture's corners instead of shrinking to the single point
  // posOf tracks (which is all a group *drag* needs, since every member just carries the same delta).
  const boundsOf = (ref: SelectedRef): Point[] => {
    if (ref.kind === "vertex") {
      const p = outline[Number(ref.id)];
      return p ? [p] : [];
    }
    if (ref.kind === "entrance") {
      const en = entrances.find((e) => e.id === ref.id);
      if (!en) return [];
      const a = outline[en.wallIndex];
      const b = outline[(en.wallIndex + 1) % outline.length];
      if (!a || !b) return [];
      const half = en.widthMm / 2;
      return [pointAtDistance(a, b, en.distanceMm - half), pointAtDistance(a, b, en.distanceMm + half)];
    }
    const f = ref.kind === "stage" ? stage : bars.find((x) => x.id === ref.id);
    if (!f) return [];
    const halfW = f.widthMm / 2;
    const halfD = (f.shape === "circle" ? f.widthMm : f.depthMm) / 2;
    const rot = f.rotationDeg ?? 0;
    const center = { x: f.x, y: f.y };
    return [
      { x: -halfW, y: -halfD },
      { x: halfW, y: -halfD },
      { x: halfW, y: halfD },
      { x: -halfW, y: halfD },
    ].map((c) => fromLocalFrame(c, center, rot));
  };
  const collectMarqueeHits = (box: { minX: number; minY: number; maxX: number; maxY: number }): SelectedRef[] => {
    const inBox = (p: Point) => p.x >= box.minX && p.x <= box.maxX && p.y >= box.minY && p.y <= box.maxY;
    const hits: SelectedRef[] = [];
    outline.forEach((v, i) => {
      if (inBox(v)) hits.push({ kind: "vertex", id: String(i) });
    });
    entrances.forEach((en) => {
      const p = posOf({ kind: "entrance", id: en.id });
      if (p && inBox(p)) hits.push({ kind: "entrance", id: en.id });
    });
    if (stage && inBox({ x: stage.x, y: stage.y })) hits.push({ kind: "stage", id: stage.id });
    bars.forEach((b) => {
      if (inBox({ x: b.x, y: b.y })) hits.push({ kind: "bar", id: b.id });
    });
    return hits;
  };
  // When the item a drag started on is part of a live multi-selection, every member translates
  // together by the same raw delta off its own drag-start position — no smart alignment guides
  // during a group drag, just a plain shared offset — instead of only the one item under the
  // pointer. Falls back to the ordinary single-item move (with its own snapping) the rest of the
  // time, which is also what keeps a lone selection's drag exactly as precise as it always was.
  const makeGroupAwareMove = (ref: SelectedRef, singleMove: (p: Point, mods?: { alt: boolean }) => void): ((p: Point, mods?: { alt: boolean }) => void) => {
    if (selected.length <= 1 || !isSel(ref.kind, ref.id) || !onMoveSelection) return singleMove;
    return (p) => {
      if (!groupDrag.current) {
        const snapshot = selected
          .map((r) => ({ ref: r, origin: posOf(r) }))
          .filter((s): s is { ref: SelectedRef; origin: Point } => !!s.origin);
        groupDrag.current = { start: p, snapshot };
      }
      const { start, snapshot } = groupDrag.current;
      const dx = p.x - start.x;
      const dy = p.y - start.y;
      onMoveSelection(snapshot.map((s) => ({ ref: s.ref, point: { x: s.origin.x + dx, y: s.origin.y + dy } })));
    };
  };
  const endGroupDrag = () => {
    groupDrag.current = null;
    onCommit?.();
  };
  // Shift always toggles. A plain press on an item that's already part of a live multi-selection
  // is left alone — dragHandlers' "press" phase would otherwise collapse the group to just this
  // one item before a group-drag even gets a chance to start (see makeGroupAwareMove, which needs
  // selected.length > 1 to still be true once the drag begins). The *click* phase (a press that
  // never turned into a drag) isn't given the same pass, so clicking — not dragging — one member of
  // a selection still does the ordinary thing and collapses down to just that item.
  const selectOrPreserveGroup = (ref: SelectedRef) => (mods: { shift: boolean; phase: "press" | "click" }) => {
    if (mods.shift) { onToggleSelect?.(ref); return; }
    if (mods.phase === "press" && selected.length > 1 && isSel(ref.kind, ref.id)) return;
    onSelect(ref);
  };

  // Dragging: alignment pull only (see lib/studio/snap.ts), and remember the matched x/y so the
  // accent guide lines can be drawn.
  const graphPoints: Point[] = graph ? graph.nodes.map((n) => ({ x: n.x, y: n.y })) : [];
  const graphNodeAt = (id: string) => graph?.nodes.find((n) => n.id === id) ?? null;

  // What a HOST's snap reads, as of the latest render — behind a ref so the snap handed to the
  // layers (layerCtx.snap) keeps one identity across renders and still sees the current plan. Read
  // only when a host gesture calls it, never during render.
  const latest = useRef({ outline, graph, stage, bars, gridMm, mmPerPx, joinTargets });
  useLayoutEffect(() => {
    latest.current = { outline, graph, stage, bars, gridMm, mmPerPx, joinTargets };
  });

  // JOIN POINTS (lib/studio/joins.ts, spec 2026-11-20 §1; EVE-155). The host's targets are indexed
  // once per gesture: the first ask after a press builds the index (joinIndex, itself memoised per
  // array) and the gesture keeps it, so a drag that rewrites the document per frame rebuilds
  // nothing; between gestures (a hover tool) the host's current array is asked. The marker is ONE,
  // painted in place (components/join-marker.tsx) — never a setState per move — and put out at the
  // gesture's pointerup.
  const joinMarker = useRef<JoinMarkerHandle>(null);
  const joinGesture = useRef<{ live: boolean; index: JoinIndex | null }>({ live: false, index: null });
  const joinIndexNow = useCallback((): JoinIndex | null => {
    const get = latest.current.joinTargets;
    if (!get) return null;
    const g = joinGesture.current;
    if (!g.live) return joinIndex(get());
    return (g.index ??= joinIndex(get()));
  }, []);
  const paintJoin = useCallback((hit: TargetHit | null, note?: string) => joinMarker.current?.show(hit, latest.current.mmPerPx, note), []);
  const joinHost = useCallback(
    (raw: Point, opts: { skip?: string; free?: boolean; note?: string; paint?: boolean } = {}): TargetHit | null => {
      const index = opts.free ? null : joinIndexNow();
      const hit = index ? snapJoin(raw, index, { ...joinReachAt(latest.current.mmPerPx), ...(opts.skip ? { skip: opts.skip } : {}) }) : null;
      if (opts.paint !== false) paintJoin(hit, opts.note);
      return hit;
    },
    [joinIndexNow, paintJoin],
  );
  useEffect(() => {
    const end = () => {
      if (!joinGesture.current.live) return;
      joinGesture.current = { live: false, index: null };
      joinMarker.current?.show(null, 1);
    };
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    return () => {
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
  }, []);

  const snapDrag = (p: Point, opts?: { fixtureId?: string; vertexIdx?: number; graphNodeId?: string; alt?: boolean }): Point => {
    // A dragged corner lands on another drawing's join point first (a fixture's body drag never: Q8).
    const hit = opts?.fixtureId ? null : joinHost(p, { free: opts?.alt, ...(opts?.graphNodeId ? { skip: opts.graphNodeId } : {}) });
    if (hit) {
      setGuides({ x: null, y: null });
      return hit.p;
    }
    const r = snapPoint(p, {
      toleranceMm: SNAP_TOL_PX * mmPerPx,
      // The dragged corner is dropped from its own reference list — otherwise it aligns to where it
      // already is and can never be pulled off that line.
      outline: [
        ...outline,
        ...(graph ? graph.nodes.filter((n) => n.id !== opts?.graphNodeId).map((n) => ({ x: n.x, y: n.y })) : []),
      ],
      fixtures: fixtureRefs(opts?.fixtureId),
      gridMm,
      excludeVertexIdx: opts?.vertexIdx,
    });
    setGuides(r.guides);
    return r.point;
  };

  // Drawing: the same references plus the 5°/ortho lock off the previous vertex. Kept pure and
  // re-derived every render (rather than stored) so pressing Alt updates the preview immediately.

  const drawAnchor =
    mode === "draw" ? (outline.length > 0 ? outline[outline.length - 1] : (drawFrom ?? null)) : null;
  const drawOpen = drawAnchor !== null;
  const snapDraw = (p: Point, alt: boolean): SnapResult & { join?: TargetHit } => {
    const r = snapAligned(p, alt);
    // …and then the join points, which win over the grid, the alignment and the angle lock alike —
    // except that a SIDE met while the lock holds is met where the held line crosses it (Q6). Never
    // while a length is typed (Q7), and never with Alt where Alt is the FREE key; where it HOLDS the
    // angle (`drawAngleFree`, the shape editor) the joins hold with it (Q12). Read in render (the
    // band), so the index comes from the host's current array, memoised per array — never the
    // gesture's ref.
    if ((alt && !drawAngleFree) || entry || !joinTargets) return r;
    const index = joinIndex(joinTargets());
    const reach = joinReachAt(mmPerPx);
    const fromRaw = snapJoin(p, index, reach);
    const hit = fromRaw ?? (r.angleLocked ? snapJoin(r.point, index, reach) : null);
    if (!hit) return r;
    const held = r.angleLocked && drawAnchor ? lockOnto(hit, drawAnchor, r.point, fromRaw ? p : r.point, reach.markMm) : null;
    return { point: held ?? hit.p, guides: { x: null, y: null }, join: held ? { ...hit, p: held } : hit };
  };
  const snapAligned = (p: Point, alt: boolean): SnapResult =>
    snapPoint(p, {
      toleranceMm: SNAP_TOL_PX * mmPerPx,
      // Existing graph corners are snap references too — that is what lets a new wing land flush on
      // the wing already drawn, and what makes two runs actually meet at one node instead of at two
      // that merely look coincident (and so enclose nothing).
      outline: [...outline, ...graphPoints],
      fixtures: fixtureRefs(),
      gridMm,
      anchor: drawAnchor ?? undefined,
      constrainAngle: drawAngleFree ? alt : !alt,
      angleStepDeg: drawAngleStepDeg,
      // Counted from the first side once there is one — the second side of a shape drawn at an
      // angle is square to the first, not to the page. The first side itself is held to the page.
      angleRefDeg: drawAngleFromFirstSide && outline.length >= 2 ? wallAngleDeg(outline[0], outline[1]) : 0,
    });

  // The tape's own snap: the same corners, walls and fixtures every other point on this canvas is
  // pulled onto, so measuring FROM a wall really does start at the wall rather than a pixel short of
  // it — but with the angle lock OFF by default, which is the one place this canvas reverses its own
  // convention. Everywhere else a locked angle is a kindness: a wall meant to be square should fall
  // square. A tape is the opposite. It is not drawing anything, it is reporting what is already
  // there, and a measurement that quietly rounds itself onto the nearest 15° is a measurement of
  // something other than what was asked. Shift constrains it, for the times you want to know the
  // distance straight across rather than corner to corner.
  const snapTape = (p: Point, constrain: boolean, from?: Point): Point =>
    snapPoint(p, {
      toleranceMm: SNAP_TOL_PX * mmPerPx,
      outline: [...outline, ...graphPoints],
      fixtures: fixtureRefs(),
      gridMm,
      ...(constrain && from ? { anchor: from, constrainAngle: true } : {}),
    }).point;

  // An end set down inside a measure target is that WHOLE THING, not the point pressed: the tape
  // then runs from the nearest point of its outline — to the other end's point, or to the nearest
  // point of the other thing's outline. So "drag from the stage to the table" reads the clear air
  // between them, which is the measurement the tape was always being used to approximate by eye.
  //
  // Hit-testing (which thing is under the pointer) reads the host's LIST — at a press and a release,
  // when nothing else is moving. Re-resolving an anchored end each render goes through the host's
  // `measureTargetById` when it has one, which reads this render's document, so a measurement
  // follows a dragged table on the same frame (the list is published a render late — see the prop).
  const measureList = useCallback((): MeasureTarget[] => (typeof measureTargets === "function" ? measureTargets() : (measureTargets ?? [])), [measureTargets]);
  const targetAt = (p: Point): MeasureTarget | undefined => {
    const list = measureList();
    for (let i = list.length - 1; i >= 0; i--) if (insidePolys(p, list[i].polys)) return list[i];
    return undefined;
  };
  const targetById = (id?: string): MeasureTarget | undefined =>
    id ? (measureTargetById ? measureTargetById(id) : measureList().find((t) => t.id === id)) : undefined;
  const tapeLookup: TapeLookup = (id) => targetById(id)?.polys;
  // Every measurement as it stands on this render's plan. One whose item is gone resolves to
  // nothing and is not drawn — and comes back with the item if the deletion is undone; the stored
  // list is swept of them when the next measurement is added (beginTape), not by a write in render.
  const shownTapes = tapeOn
    ? measurements.flatMap((m) => {
        const seg = resolveTape(m, tapeLookup);
        return seg ? [{ id: m.id, seg }] : [];
      })
    : [];
  const draftSeg = tapeOn && tapeDraft ? resolveTape(tapeDraft, tapeLookup) : null;
  // The things the draft has hold of: their outlines are drawn dashed while the tape is being
  // pulled, so it is plain that it runs from the thing's edge and not from where the press landed.
  const targetedPolys = tapeOn && tapeDraft ? [targetById(tapeDraft.a.targetId), targetById(tapeDraft.b.targetId)] : null;

  // THE TAPE GESTURE. A press (on the empty floor; with Alt, anywhere) fixes the first end; every
  // move carries the other; the release sets it down — on the thing under the pointer when there is
  // one, else snapped like any other point here (Shift locks the angle). A press that never travels
  // the drag threshold is a click and measures nothing. Window-driven like every other drag on the
  // plan (lib/studio/gesture.ts), and the draft is painted once per animation frame off the
  // gesture's own ref — a setState per pointermove would re-render the canvas faster than it paints.
  const beginTape = (e: React.PointerEvent<SVGSVGElement>) => {
    cancelFocus();
    const raw = clientToMm(e.clientX, e.clientY);
    // An end on a join point is that point exactly — a corner measures from the corner — and that
    // comes before the inside-a-thing rule (Q5): a press on a stage's corner measures from the corner,
    // not from the stage's nearest edge to the other end.
    const ja = joinHost(raw, { paint: false });
    const hit = ja ? undefined : targetAt(raw);
    const a = anchorAt(ja ? ja.p : hit ? raw : snapTape(raw, false), hit?.id);
    const g = { a, raw: null as Point | null, shift: false, frame: null as number | null, cancelled: false };
    tapeGesture.current = g;
    const endAt = (p: Point, shift: boolean, paint: boolean): TapeAnchor => {
      const jb = joinHost(p, { paint });
      if (jb) return anchorAt(jb.p);
      const h = targetAt(p);
      return anchorAt(h ? p : snapTape(p, shift, a.point), h?.id);
    };
    const paint = () => {
      g.frame = null;
      if (g.cancelled || !g.raw) return;
      setTapeDraft({ a, b: endAt(g.raw, g.shift, true) });
    };
    startPointerGesture(e, {
      onMove: (ev) => {
        if (g.cancelled) return;
        g.raw = clientToMm(ev.clientX, ev.clientY);
        g.shift = ev.shiftKey;
        if (g.frame === null) g.frame = requestAnimationFrame(paint);
      },
      onEnd: (_ev, moved) => {
        if (g.frame !== null) cancelAnimationFrame(g.frame);
        g.frame = null;
        if (tapeGesture.current === g) tapeGesture.current = null;
        setTapeDraft(null);
        if (g.cancelled || !moved || !g.raw) return;
        // The new one joins the list; the ones whose items are gone leave it here, at the one moment
        // the list is written anyway. (Nothing moved during this drag, so the press render's lookup
        // is still the plan as it is.)
        paintJoin(null);
        const b = endAt(g.raw, g.shift, false);
        setMeasurements((list) => addTape(pruneTape(list, tapeLookup), { id: tapeId(), a, b }));
      },
    });
  };
  // Escape mid-drag: only the draft goes. The gesture runs on to its release, which then adds nothing.
  const cancelTapeDraft = () => {
    const g = tapeGesture.current;
    if (!g) return false;
    g.cancelled = true;
    if (g.frame !== null) cancelAnimationFrame(g.frame);
    g.frame = null;
    setTapeDraft(null);
    paintJoin(null);
    return true;
  };
  // Putting the tape down takes every measurement with it — on or off, the plan is clean.
  const toggleTape = () => {
    cancelTapeDraft();
    setMeasurements([]);
    setTapeOn((on) => !on);
  };
  // The key handler below is installed per mode, not per render; it reads the tape through this so
  // Escape and M see the tool as it is now, not as it was when the listener went on.
  const tapeNow = useRef({ on: tapeOn, toggleTape });
  useLayoutEffect(() => {
    tapeNow.current = { on: tapeOn, toggleTape };
  });

  const pending = mode === "draw" && cursorRaw ? snapDraw(cursorRaw, altHeld) : null;
  // The band's landing, painted once per render that changed it (draw mode re-renders per move
  // already) — and only then, so a marker a host layer painted is not put out by a render here.
  const drawJoin = pending?.join ?? null;
  const paintedDrawJoin = useRef<TargetHit | null>(null);
  useLayoutEffect(() => {
    if (paintedDrawJoin.current === drawJoin) return;
    paintedDrawJoin.current = drawJoin;
    joinMarker.current?.show(drawJoin, mmPerPx);
  }, [drawJoin, mmPerPx]);
  const closeD = pending && closePreview ? closePreview(pending.point) : null;
  // Tab flips the close while one is shown; the key handler is installed per mode and reads it here.
  const closeFlipNow = useRef<{ shown: boolean; flip?: () => void }>({ shown: false });
  useLayoutEffect(() => {
    closeFlipNow.current = { shown: !!closeD, flip: onFlipClose };
  });
  const pendingLenMm = pending && drawAnchor ? wallLengthMm(drawAnchor, pending.point) : 0;
  const pendingAngleDeg = pending && drawAnchor ? wallAngleDeg(drawAnchor, pending.point) : 0;
  const closable = mode === "draw" && outline.length >= 3;
  const shownGuides: { x: number | null; y: number | null; gaps?: GapGuide[] } =
    mode === "draw" ? (pending?.guides ?? { x: null, y: null }) : guides;
  // Which side of a wall reads as "inward", for a door's swing direction — the outline's own
  // centroid, same reference point the old (and now-restored) doorGeometry always used.
  const interiorHint = outline.length >= 3 ? polygonCentroid(outline) : { x: 0, y: 0 };

  // Edge autopan while a wall/outline run is live: without this, the segment being drawn can only
  // reach as far as the cursor can physically travel inside the canvas element, so a run longer
  // than the current view just stops dead at whichever edge the pointer hit first — the fix isn't
  // to draw further than the mouse moves, it's to keep the mouse's OWN point on the plan advancing
  // by panning the view under a pointer that has stopped moving. Runs for as long as there is an
  // anchor to extend from; Enter (which clears the run) or leaving draw mode ends it.
  const drawGestureActive = mode === "draw" && drawAnchor !== null;
  const autopanFrame = useRef<number | null>(null);
  useEffect(() => {
    if (!drawGestureActive) return;
    const EDGE_PX = 48; // margin from the canvas edge that starts panning
    const MAX_PX_PER_FRAME = 16; // pan speed at full penetration into the margin (cursor pinned at the edge)
    const push = (distanceIntoEdge: number) =>
      distanceIntoEdge >= EDGE_PX ? 0 : MAX_PX_PER_FRAME * (1 - distanceIntoEdge / EDGE_PX);
    const tick = () => {
      const svg = svgRef.current;
      const pos = lastClientPos.current;
      if (svg && pos) {
        const r = svg.getBoundingClientRect();
        const dx = pos.x - r.left < EDGE_PX ? -push(pos.x - r.left) : r.right - pos.x < EDGE_PX ? push(r.right - pos.x) : 0;
        const dy = pos.y - r.top < EDGE_PX ? -push(pos.y - r.top) : r.bottom - pos.y < EDGE_PX ? push(r.bottom - pos.y) : 0;
        if (dx || dy) {
          panBy(dx, dy);
          scheduleCommit();
          setCursorRaw(clientToMm(pos.x, pos.y));
        }
      }
      autopanFrame.current = requestAnimationFrame(tick);
    };
    autopanFrame.current = requestAnimationFrame(tick);
    return () => {
      if (autopanFrame.current !== null) cancelAnimationFrame(autopanFrame.current);
      autopanFrame.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawGestureActive]);

  // Commits the typed segment: exact length along the typed (or currently inferred) direction.
  const commitEntry = () => {
    if (!entry || !drawAnchor) return;
    const typedLen = parseFloat(entry.length);
    const typedAngle = parseFloat(entry.angle);
    const lengthMm = Number.isFinite(typedLen) && typedLen > 0 ? typedToMm(typedLen) : pendingLenMm;
    const angleDeg = Number.isFinite(typedAngle) ? typedAngle : pendingAngleDeg;
    setEntry(null);
    if (!(lengthMm > 0)) return;
    const p = endpointFromLengthAngle(drawAnchor, lengthMm, angleDeg);
    onAddVertex({ x: Math.round(p.x), y: Math.round(p.y) });
    svgRef.current?.focus();
  };

  const handleCanvasClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (spaceHeld || panTool) return; // the hand, or Space: a press here moves the view — never draw/select
    if (panMoved.current) return; // …nor on the click that closes a pan the user let go of space during
    if (marqueeMoved.current) { marqueeMoved.current = false; return; } // …nor on the click that ends a marquee drag
    // An armed tape owns the canvas's clicks, in BOTH modes — "how wide is that gap" comes up
    // mid-trace as often as it does over a finished plan. A measurement is a DRAG (beginTape); a
    // press that never travelled is a click, and with the tool held it does nothing: no stray
    // measurement, no vertex dropped, no selection cleared. (The click that follows a real drag never
    // gets here — the gesture swallows it.)
    if (tapeOn) return;
    if (mode !== "draw") {
      onSelect(null);
      onSelectGraph?.(null, false); // empty canvas clears the graph selection too, not just the outline's
      onCanvasClick?.(clientToMm(e.clientX, e.clientY));
      return;
    }
    svgRef.current?.focus(); // typed lengths and Enter-to-close belong to the canvas from here on
    if (outline.length >= 3) {
      const first = mmToClient(outline[0]);
      // Either the first vertex, or a double-click anywhere. Reading e.detail instead of binding
      // onDoubleClick means the closing click never also drops a stray vertex.
      if (e.detail >= 2 || Math.hypot(e.clientX - first.x, e.clientY - first.y) < SNAP_PX) {
        onCloseOutline();
        return;
      }
    }
    onAddVertex(snapDraw(clientToMm(e.clientX, e.clientY), e.altKey).point, e.detail);
  };

  // Wheel steps arrive far faster than frames (a trackpad sends one every few milliseconds), and
  // each one used to set the view — a full render of every table, chair and texture on the plan per
  // step. They are gathered here and applied once per frame: the zooms multiplied, about the latest
  // cursor; the pans summed.
  const wheelAcc = useRef({ zoom: 1, x: 0, y: 0, dx: 0, dy: 0, frame: null as number | null });
  const flushWheel = useRef<() => void>(() => {});
  useEffect(() => {
    flushWheel.current = () => {
      const w = wheelAcc.current;
      w.frame = null;
      if (w.zoom !== 1) zoomAround(w.x, w.y, w.zoom);
      if (w.dx || w.dy) panBy(w.dx, w.dy);
      w.zoom = 1;
      w.dx = 0;
      w.dy = 0;
      // The settled view follows once the wheel has been quiet for a moment: one re-render per
      // scroll, not one per tick.
      scheduleCommit();
    };
  });
  useEffect(() => () => {
    if (wheelAcc.current.frame !== null) cancelAnimationFrame(wheelAcc.current.frame);
  }, []);

  // Wheel-zoom (non-passive so we can preventDefault the page scroll) + space-to-pan modifier key.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const queue = () => {
      const w = wheelAcc.current;
      if (w.frame === null) w.frame = requestAnimationFrame(() => flushWheel.current());
    };
    const queueZoom = (clientX: number, clientY: number, factor: number) => {
      const w = wheelAcc.current;
      w.zoom *= factor;
      w.x = clientX;
      w.y = clientY;
      queue();
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      // A pinch on a trackpad arrives as a wheel with ctrlKey set (every browser), and Ctrl+wheel on
      // a mouse means zoom everywhere — both zoom, in proportion to how far the fingers moved.
      if (e.ctrlKey || e.metaKey) {
        queueZoom(e.clientX, e.clientY, Math.exp(Math.max(-0.5, Math.min(0.5, e.deltaY * 0.01))));
        return;
      }
      // A two-finger swipe on a trackpad MOVES the view, the way every map and design tool does; a
      // laptop has no middle button and nobody is told about Space. Told apart from a mouse wheel
      // (which keeps zooming, as it always has here) by what a wheel never sends: a sideways
      // component, a fractional step, or a step smaller than one notch. Shift+wheel pans sideways.
      const trackpad = e.deltaMode === 0 && (e.deltaX !== 0 || !Number.isInteger(e.deltaY) || Math.abs(e.deltaY) < 40);
      if (trackpad || e.shiftKey) {
        cancelFocus();
        const px = e.deltaMode === 1 ? 16 : 1; // lines → pixels, for the odd wheel that reports lines
        wheelAcc.current.dx += (e.shiftKey && e.deltaX === 0 ? e.deltaY : e.deltaX) * px;
        wheelAcc.current.dy += (e.shiftKey && e.deltaX === 0 ? 0 : e.deltaY) * px;
        queue();
        return;
      }
      queueZoom(e.clientX, e.clientY, e.deltaY > 0 ? 1.1 : 1 / 1.1);
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, []);

  // Where the mouse is, and whether the pointer brought the focus where it is (EVE-179): refs, read
  // only at a Space keydown. Which way a focus came is read when it ARRIVES (`pointerFocusAt`: no
  // :focus-visible yet, which the first key turns on, or a pointer press as the last input): a click,
  // or a script's focus() after one (a Popover into its panel and back to its trigger, /halls'
  // underlay chip), is the pointer's; a Tab, or a script after a key, the keyboard's. A focus already
  // somewhere when the canvas mounts (the sidebar link clicked to get here) is asked by
  // :focus-visible alone. The listeners are in the CAPTURE phase, so no stopPropagation hides them.
  // Only a mouse or a pen is "over the plan": a touch's enter and leave come with its tap and say
  // nothing about where a hand on the keyboard points.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    let pressedSinceKey = false;
    const active = document.activeElement;
    pointerFocused.current = active && active !== document.body ? pointerFocusAt(active) : null;
    const press = () => {
      pressedSinceKey = true;
    };
    const key = () => {
      pressedSinceKey = false;
    };
    const focusIn = (e: FocusEvent) => {
      pointerFocused.current = pointerFocusAt(e.target, pressedSinceKey);
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType !== "touch") overPlan.current = true;
    };
    const leave = (e: PointerEvent) => {
      if (e.pointerType !== "touch") overPlan.current = false;
    };
    // Back from another window the mouse may be anywhere: over the plan again at its first move. And
    // the focus may come back by a key the page never sees (Tab out of an iframe, or in from the
    // address bar), so a click from before is no longer the last input.
    const blur = () => {
      overPlan.current = false;
      pressedSinceKey = false;
    };
    window.addEventListener("pointerdown", press, true);
    window.addEventListener("keydown", key, true);
    window.addEventListener("focusin", focusIn, true);
    window.addEventListener("blur", blur);
    svg.addEventListener("pointerenter", over);
    svg.addEventListener("pointermove", over);
    svg.addEventListener("pointerleave", leave);
    return () => {
      window.removeEventListener("pointerdown", press, true);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("focusin", focusIn, true);
      window.removeEventListener("blur", blur);
      svg.removeEventListener("pointerenter", over);
      svg.removeEventListener("pointermove", over);
      svg.removeEventListener("pointerleave", leave);
    };
  }, []);

  useEffect(() => {
    const holdSpace = (held: boolean) => {
      spaceHeldRef.current = held;
      setSpaceHeld(held);
    };
    // A canvas its host keeps mounted but hidden (the shape editor's plan while a side view shows,
    // and the side view while the plan does) takes no keys: + would zoom it unseen, M arm its tape.
    const hidden = (svg: SVGSVGElement | null) => !!svg && typeof svg.checkVisibility === "function" && !svg.checkVisibility({ visibilityProperty: true });
    const down = (e: KeyboardEvent) => {
      const svg = svgRef.current;
      if (e.code === "Space") {
        // Space pans only while nothing else has the focus (EVE-179, lib/keyboard.ts spacePans): a
        // focused button, link or field outside the plan, or a control in it, keeps its own Space.
        // A key pressed in a dialog over the plan is the dialog's (EVE-166, keyIsDialogs). Decided at
        // the press's first keydown and held to its keyup (spaceHold), so it never sticks.
        const pans = !e.repeat && !isTypingTarget() && !hidden(svg) && !keyIsDialogs(e, svg) && keyIsPlanSpace(e, svg, pointerFocused.current, overPlan.current);
        const next = spaceHold(spaceHeldRef.current, { type: "keydown", repeat: e.repeat, pans });
        if (next.prevent) e.preventDefault();
        if (next.held !== spaceHeldRef.current) holdSpace(next.held);
        return;
      }
      if (isTypingTarget()) return; // the value box owns its own keys — Backspace there must not eat a vertex
      if (hidden(svg)) return;
      // A key pressed in a dialog over the plan is the dialog's (EVE-166): M, + and - must not reach a
      // plan nobody can see — nor may any key while a modal dialog is open and the focus has fallen
      // to <body> (lib/keyboard.ts keyIsDialogs). A canvas INSIDE that dialog (the shape editor's)
      // still takes them, as the studio's own handlers do.
      if (keyIsDialogs(e, svg)) return;
      // Alt is tracked in both modes — it releases the angle lock while drawing and the 5°
      // rotation lock while editing. preventDefault keeps Chrome's menu bar out of it.
      if (e.key === "Alt") { e.preventDefault(); setAltHeld(true); return; }
      if (e.key === "+" || e.key === "=") { zoomByCenter(1 / 1.2); return; }
      if (e.key === "-" || e.key === "_") { zoomByCenter(1.2); return; }
      // Escape backs out of the tape: a measurement half-pulled is dropped and nothing else changes;
      // otherwise every measurement on screen is cleared and the tool put down. Taken before the
      // draw-mode handler below and before the host's own Escape, for the same reason a half-drawn
      // outline claims it: while a tool is armed, Escape means "put this down", and nothing else.
      if (tapeNow.current.on && e.key === "Escape") {
        e.preventDefault();
        if (!cancelTapeDraft()) tapeNow.current.toggleTape();
        return;
      }
      if (e.key === "m" || e.key === "M" || e.key === "\u05e6") {
        // צ is where M sits on a Hebrew layout — the same reason every shortcut in this app goes
        // through isShortcut rather than reading e.key (see lib/keyboard.ts).
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        e.preventDefault();
        tapeNow.current.toggleTape();
        return;
      }
      if (mode !== "draw") return;
      // The value box's own Enter and Escape (they hand the focus back to the plan, so the guard
      // above no longer sees a field): taken there — a length typed then Enter must not ALSO close
      // the outline, an Escape that dropped the digits must not also throw the drawing away.
      if (e.defaultPrevented) return;
      if (e.key === "Enter") {
        if (outline.length >= 3) { e.preventDefault(); onCloseOutline(); }
        return;
      }
      // Tab while a close along the drawing it started on is shown: the other way round (spec §2).
      if (e.key === "Tab" && !e.ctrlKey && !e.metaKey && !e.altKey && closeFlipNow.current.shown && closeFlipNow.current.flip) {
        e.preventDefault();
        closeFlipNow.current.flip();
        return;
      }
      // The length box opens wherever a point is drawn FROM: the canvas's own outline, or the host's
      // `drawFrom` (/halls' walls and trace keep their drawing themselves — the box was unreachable there).
      if (!drawOpen || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Tab" || /^[0-9.]$/.test(e.key)) {
        e.preventDefault();
        setEntry({ field: "length", length: e.key === "Tab" ? "" : e.key, angle: "" });
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        // Wherever the focus went meanwhile: a button it moved to is not pressed by a held pan's keyup.
        const next = spaceHold(spaceHeldRef.current, { type: "keyup" });
        if (next.prevent) e.preventDefault();
        if (next.held !== spaceHeldRef.current) holdSpace(next.held);
      } else if (e.key === "Alt") setAltHeld(false);
    };
    // The window lost the focus (Alt+Tab, another app): the keyup goes elsewhere, so let go here.
    const blur = () => {
      if (spaceHeldRef.current) holdSpace(spaceHold(true, { type: "blur" }).held);
      setAltHeld(false);
    };
    const hide = () => {
      if (document.visibilityState === "hidden") blur();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      document.removeEventListener("visibilitychange", hide);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, outline.length, drawOpen, onCloseOutline, onCancelDraw]);

  // The drawing's own keys (spec §6, lib/studio/draw-keys.ts): Backspace, and Ctrl+Z while a drawing
  // is open, take its last point away; Escape on a half-drawn outline throws its points away (the
  // digits are the length box's, the tool the host's once no point is left). In the CAPTURE phase and
  // stopped there: the host's own window listeners would read Backspace as "delete the selection",
  // Ctrl+Z as an undo of the plan (/halls' wall run used to lose its wall and go on from the corner
  // that was gone), and Escape as "put the tool down" — the shape editor's modal listens once and
  // ran BEFORE this canvas's re-subscribed listener, so its first Escape dropped the drawing AND the
  // tool. A field keeps its keys (the length box's Backspace edits its digits, its Escape drops them),
  // and so does a dialog over the plan; an armed tape keeps Escape.
  const drawKeysNow = useRef<{ open: boolean; points: number; remove?: () => void; cancel?: () => void }>({ open: false, points: 0 });
  useLayoutEffect(() => {
    drawKeysNow.current = { open: drawOpen, points: outline.length, remove: onRemoveLastVertex, cancel: onCancelDraw };
  });
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const cur = drawKeysNow.current;
      if (!cur.open) return;
      const svg = svgRef.current;
      if (isTypingTarget() || keyIsDialogs(e, svg)) return;
      if (svg && typeof svg.checkVisibility === "function" && !svg.checkVisibility({ visibilityProperty: true })) return;
      const act = drawKey(e, { typed: false, points: Math.max(cur.points, 1), armed: false });
      if (act === "removeLast" && cur.remove) cur.remove();
      else if (act === "dropDrawing" && cur.points > 0 && cur.cancel && !tapeNow.current.on) cur.cancel();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", down, true);
    return () => window.removeEventListener("keydown", down, true);
  }, []);

  // Alignment for host-drawn content. Same references and the same tolerance a dragged corner gets
  // — the graph's nodes and the outline — plus whatever the layer knows about that the canvas
  // doesn't. No angle lock: these are objects being placed, not a wall being drawn from an anchor.
  // Reads the plan through `latest`, so one function serves every render.
  const snapCtx = useCallback((opts?: HostSnapOptions) => {
    const cur = latest.current;
    return {
      toleranceMm: SNAP_TOL_PX * cur.mmPerPx,
      outline: [...cur.outline, ...(cur.graph ? cur.graph.nodes.map((n) => ({ x: n.x, y: n.y })) : []), ...(opts?.refs ?? [])],
      fixtures: [cur.stage, ...cur.bars].filter((f): f is Fixture => !!f).map((f) => ({ x: f.x, y: f.y })),
      gridMm: cur.gridMm,
      // The boxes go over WHOLE — centre and both edges alike — rather than being flattened to their
      // centres on the way in. Handing over the extent is what buys the two rules a point cannot
      // express: an edge to line up with or butt against, and the air between two things
      // (lib/studio/snap.ts). `self` is the moving item's own extent, the other half of both.
      boxes: opts?.boxes,
      self: opts?.self,
    };
  }, []);
  const snapHost = useCallback((p: Point, opts?: HostSnapOptions): Point => {
    const r = snapPoint(p, snapCtx(opts));
    setGuides({ ...r.guides, gaps: r.gaps });
    return r.point;
  }, [snapCtx, setGuides]);
  const guidesOff = useCallback(() => setGuides({ x: null, y: null }), [setGuides]);
  const endSnap = useCallback(() => {
    guidesOff();
    paintJoin(null);
  }, [guidesOff, paintJoin]);

  // ONE context per zoom level. The layers are functions of it, memoised below: a pan changes
  // nothing they can see, so none of them re-render; a settled zoom changes `mm` and they render
  // once. Before this, the context was rebuilt — and every layer re-run — on every render of the
  // canvas, which a drag made happen per frame (each snap lit a guide line).
  const layerCtx = useMemo<CanvasLayerContext>(
    () => ({
      clientToMm,
      mm: (px: number) => px * mmPerPx,
      snap: snapHost,
      endSnap,
      guidesOff,
      dims: showDims,
      openMenu: (x: number, y: number, items: ContextMenuItem[]) => {
        if (items.length) setMenu({ x, y, items });
      },
      join: joinHost,
      showJoin: paintJoin,
      joinReach: () => joinReachAt(mmPerPx),
    }),
    [clientToMm, mmPerPx, snapHost, endSnap, guidesOff, showDims, joinHost, paintJoin],
  );
  const backdropNode = useMemo(() => (typeof backdrop === "function" ? backdrop(layerCtx) : backdrop), [backdrop, layerCtx]);
  const overlayNode = useMemo(() => (typeof overlay === "function" ? overlay(layerCtx) : overlay), [overlay, layerCtx]);
  const topmostNode = useMemo(() => (typeof topmost === "function" ? topmost(layerCtx) : topmost), [topmost, layerCtx]);
  // The underlay, at the settled view's world box — a pan or a zoom carries it by CSS and calls nothing.
  const underlayNode = useMemo(
    () => (underlay && hasRect ? underlay({ minX: vb.minX, minY: vb.minY, w: vb.w, h: vb.h }) : null),
    [underlay, hasRect, vb.minX, vb.minY, vb.w, vb.h],
  );

  const entryOpen = entry !== null;
  useEffect(() => {
    if (entryOpen) entryRef.current?.focus();
  }, [entryOpen]);

  // "Show me this" — the host bumps focus.nonce, the view travels there. Keyed on the nonce alone
  // so a re-render that happens to carry the same box doesn't yank the view back mid-pan.
  //
  // ⚠ SERVED ONCE PER NONCE, and `servedNonce` is the whole of what enforces it. `rect.w`/`rect.h`
  // are in the dependency list for ONE reason — a focus that arrived before the container had been
  // measured has to be retried once it has — and without the ref that same dependency made every
  // later RESIZE replay the last focus box. That is what "it recentres on every click" was: the
  // canvas is a `1fr` grid column, so anything that changes the layout around it (a document
  // scrollbar appearing as a panel grows, the zone sidebar collapsing, the window itself) re-ran
  // this effect and flew the view back to whichever zone was last picked from the list — minutes
  // and many pans later, with nothing on screen connecting the jump to the click that caused it.
  // A resize is not a request to travel; only a new nonce is.
  const focusNonce = focus?.nonce ?? 0;
  const servedNonce = useRef(0);
  useEffect(() => {
    if (!focus || focusNonce === 0 || !hasRect) return;
    if (servedNonce.current === focusNonce) return;
    const w = focus.maxX - focus.minX;
    const h = focus.maxY - focus.minY;
    if (w <= 0 || h <= 0) return; // a degenerate box is not served, so a real one under the same nonce still can be
    servedNonce.current = focusNonce;
    const box = { minX: focus.minX, minY: focus.minY, w, h };
    if (focus.immediate) jumpTo(box, rect.w, rect.h);
    else animateTo(box, rect.w, rect.h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusNonce, rect.w, rect.h]);

  // The details sheet came up over the plan's foot, or something else was selected with it up: what it is
  // about is brought out from under it, by the least the view can move. In sight already, nothing moves;
  // nor while a finger is on the plan, whose view it is, or a drag is running.
  const inViewKey = keepInView?.key ?? "";
  const lastInView = useRef({ key: "", h: 0 });
  useEffect(() => {
    const was = lastInView.current;
    lastInView.current = { key: inViewKey, h: rect.h };
    const svg = svgRef.current;
    if (!svg || !hasRect || !keepInView?.boxes.length || (inViewKey === was.key && rect.h >= was.h)) return;
    if (!document.querySelector('#sheet-panel[data-sheet="half"]') || touches.current.size > 0 || gestureActive() || pan.current || marquee.current) return;
    const v = live.current;
    const px = (mmAt: number, centre: number, size: number) => (mmAt - centre) / v.mmPerPx + size / 2;
    const [left, right] = [px(Math.min(...keepInView.boxes.map((b) => b.minX)), v.cx, rect.w), px(Math.max(...keepInView.boxes.map((b) => b.maxX)), v.cx, rect.w)];
    const [top, bottom] = [px(Math.min(...keepInView.boxes.map((b) => b.minY)), v.cy, rect.h), px(Math.max(...keepInView.boxes.map((b) => b.maxY)), v.cy, rect.h)];
    const dx = intoSight(left, right, IN_VIEW_PX, rect.w - IN_VIEW_PX);
    // The strip lies over the plan's top, but not over all of its width.
    const at = svg.getBoundingClientRect();
    const strip = svg.closest(".phone-canvas")?.querySelector(".canvas-strip")?.getBoundingClientRect();
    const under = strip && left + dx < strip.right - at.left && right + dx > strip.left - at.left;
    const dy = intoSight(top, bottom, under ? strip.bottom - at.top + IN_VIEW_PX : IN_VIEW_PX, rect.h - SHEET_LAP_PX - IN_VIEW_PX);
    if (dx || dy) travelTo({ x: v.cx - dx * v.mmPerPx, y: v.cy - dy * v.mmPerPx, mmPerPx: v.mmPerPx });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- when the sheet or the selection changes, never as the selection is dragged
  }, [inViewKey, rect.h]);

  // The view follows the drawing: nudge the centre when a fresh point lands near the frame's edge,
  // and only re-fit (which changes zoom) once the whole outline no longer fits at all. Draw mode
  // only — in edit mode the frame is the user's to pan and zoom as they like. The ref guard keeps
  // this to one adjustment per committed point, never per render.
  useEffect(() => {
    if (followed.current === outline.length) return;
    followed.current = outline.length;
    if (mode !== "draw" || !hasRect || outline.length === 0) return;
    const p = outline[outline.length - 1];
    const viewW = rect.w * mmPerPx;
    const viewH = rect.h * mmPerPx;
    const drawn = computeViewBox(outline, stage, bars, padMm, { w: 0, h: 0 });
    // The outline is the host's state, so a committed point only reaches us as a prop — following it
    // has to happen from an effect.
    if (drawn.w > viewW || drawn.h > viewH) {
      fitTo(contentBox, rect.w, rect.h);
      return;
    }
    const m = EDGE_MARGIN_PX * mmPerPx;
    const c = { x: live.current.cx, y: live.current.cy };
    let { x, y } = c;
    if (p.x < c.x - viewW / 2 + m) x += p.x - (c.x - viewW / 2 + m);
    else if (p.x > c.x + viewW / 2 - m) x += p.x - (c.x + viewW / 2 - m);
    if (p.y < c.y - viewH / 2 + m) y += p.y - (c.y - viewH / 2 + m);
    else if (p.y > c.y + viewH / 2 - m) y += p.y - (c.y + viewH / 2 - m);
    if (x !== c.x || y !== c.y) {
      setLive({ cx: x, cy: y });
      commitView();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, outline.length]);

  // A wall between two selected corners reads as selected too, even when only its endpoints were ever
  // added to the selection — deleting the corners cascades to delete the wall regardless (removeNode
  // takes its walls with it), so the stroke should already say so before the click that confirms it.
  const selectedNodeIds = new Set(graphSelection.filter((r) => r.kind === "node").map((r) => r.id));

  return (
    <>
    {underlay && (
      <div ref={underlayRef} className="plan-ground pointer-events-none absolute inset-0 bg-canvas" style={{ transformOrigin: "0 0" }}>
        {underlayNode}
      </div>
    )}
    {/* `.plan-ground` (app/globals.css): by day the plan is the card's own ground; at night the hall is
        LIT — a mid-blue floor in a darker room, walls and lines in cream. So everything drawn here
        takes its lines from the tokens, never a fixed near-black. Over an underlay the ground is the
        underlay's instead, so the svg stays clear. */}
    <svg
      ref={svgRef}
      tabIndex={-1}
      // A move with the button down is a drag of something — a node, a handle, the view — and the
      // plan is in motion for it: the grain filters stand down exactly as they do for a pan.
      onPointerMoveCapture={(e) => {
        if (e.buttons & 1) markMoving();
      }}
      className={
        // select-none on the root, not on each <text>: it inherits, so it also covers whatever a
        // host draws into backdrop/overlay. A drawing surface has nothing worth text-selecting, and
        // a drag across a label that highlights it instead of moving the plan reads as broken.
        // Over an underlay the <svg> is positioned too, so it paints above it (a later positioned
        // sibling paints over an earlier one); a host with none keeps the static <svg> it had.
        "plan-ground " + (underlay ? "relative " : "bg-canvas ") +
        "h-full w-full touch-none select-none focus:outline-none " +
        (spaceHeld || panTool
          ? "cursor-grab [&_*]:cursor-grab!"
          : hoverClose && closable
            ? "cursor-pointer"
            : tapeOn || mode === "draw" || cursor === "crosshair"
              ? "cursor-crosshair"
              // Edit mode's resting cursor is an ARROW again. It was briefly a hand, back when a
              // plain drag on empty canvas panned; it doesn't any more (see onPointerDown below —
              // a plain drag rubber-bands, panning is Space or the middle button), and a hand over
              // a surface that no longer pans under it is the cursor lying about the gesture. The
              // hand is still shown while Space is held, at the top of this chain, which is exactly
              // when it is true. Any handle the pointer is actually over still wins — each sets its
              // own cursor-* class directly on itself, which the DOM resolves ahead of this root
              // default regardless.
              : "cursor-default")
      }
      // A group, not an image (EVE-10): its tables and pieces are buttons of their own, and an image hides
      // whatever is inside it from a screen reader.
      role="group"
      aria-label={ariaLabel}
      onClick={handleCanvasClick}
      // The hand (and Space, and the middle button) take the press in the CAPTURE phase, before any
      // layer underneath sees it: over a palm or a zone tint, a drag with the hand is still a drag
      // of the view, not of the palm. Without this a press on anything draggable stopped the event
      // on its way up, and the view could only be moved from the few bare patches between things.
      onPointerDownCapture={(e) => {
        // A new gesture: its first join ask builds the index afresh (the plan may have changed since).
        joinGesture.current = { live: true, index: null };
        // A second finger is a pinch of the view (touchDown, above) — taken before any item sees it.
        if (e.pointerType === "touch" && touchDown(e)) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        // Alt+press with the tape armed measures FROM whatever is under the pointer — taken here, in
        // the capture phase, so an item's own press handler (which would start dragging it) never
        // sees it. Without Alt an item's press is the item's: the tape takes only the empty floor.
        if (tapeOn && e.button === 0 && e.altKey && !panTool && !spaceHeld) {
          e.preventDefault();
          e.stopPropagation();
          beginTape(e);
          return;
        }
        if (!((panTool || spaceHeld) && e.button === 0) && e.button !== 1) return;
        e.preventDefault();
        e.stopPropagation();
        panMoved.current = false;
        cancelFocus();
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
        pan.current = { x: e.clientX, y: e.clientY, moved: false, ax: e.clientX, ay: e.clientY };
      }}
      onPointerDown={(e) => {
        if (pan.current && !pan.current.deferred) return; // already taken by the capture phase above
        panMoved.current = false;
        if (spaceHeld || e.button === 1) {
          e.preventDefault();
          cancelFocus(); // the view is the user's again the instant they grab it
          (e.currentTarget as Element).setPointerCapture(e.pointerId);
          pan.current = { x: e.clientX, y: e.clientY, moved: false, ax: e.clientX, ay: e.clientY };
        } else if (tapeOn && e.button === 0) {
          // An armed tape owns the empty canvas: a press here pulls out a measurement — not a marquee
          // and not a pan (Space and the middle button, above, still pan; the wheel still zooms). A
          // press on an item never gets here (its node stops it) and drags the item as it always
          // did; Alt+press on one is taken in the capture phase above.
          beginTape(e);
        } else if (mode === "edit" && canMarquee && e.pointerType !== "touch") {
          // A PLAIN drag on empty canvas rubber-bands. It spent one release behind the additive
          // modifier, with a plain drag panning instead, and that trade was the wrong way round for
          // this app: panning has two dedicated gestures that cost nothing (Space above, the middle
          // button beside it, and the wheel does the zooming), while rubber-band select has exactly
          // one — so putting the modifier on the marquee left the only way to select several things
          // at once behind a key nobody was told about, and multi-select read as removed.
          //
          // Shift/Ctrl/Cmd still mean what they mean everywhere else on this canvas: held through
          // the release, the box ADDS to the selection rather than replacing it (see onPointerUp).
          //
          // A press that reached the svg missed every *draggable* handle (those stopPropagation),
          // but it may still be a plain click on something selectable in a host layer — a zone
          // tint, a wall, a door — since those have to let the press through or a marquee could
          // never be started over them.
          //
          // Which is why capture is NOT taken here, only once the drag threshold is crossed (see
          // onPointerMove). A captured pointer retargets the click that follows to the capture
          // element, so capturing every press would silently eat the click on everything underneath
          // — the exact reason walls and zones read as unclickable.
          const p = clientToMm(e.clientX, e.clientY);
          marquee.current = { anchorClientX: e.clientX, anchorClientY: e.clientY, x0: p.x, y0: p.y, x1: p.x, y1: p.y, moved: false };
        } else if (mode === "edit") {
          // A FINGER on empty canvas moves the view, even where a mouse would rubber-band: on a phone
          // or a tablet that is what a one-finger drag means everywhere, and a box drawn under a
          // finger hides what it is selecting. Two fingers pinch (touchDown, above).
          //
          // No marquee to draw here — this host takes no multi-selection (the studio's event sketch
          // is the one, see canMarquee) — so a drag on empty canvas means the only other thing it
          // could mean: move the view. A surface with nothing to rubber-band would otherwise answer
          // a drag with nothing at all. Same deferred capture as the marquee, for the same reason —
          // a press that never travels is still a click.
          pan.current = { x: e.clientX, y: e.clientY, moved: false, deferred: true, ax: e.clientX, ay: e.clientY };
        }
      }}
      onPointerMove={(e) => {
        if (pan.current) {
          const p = pan.current;
          if (p.deferred) {
            // A press released off-canvas never reaches our onPointerUp while uncaptured — seeing
            // the button already up is how that stranded gesture gets dropped.
            if (e.buttons !== 1) { pan.current = null; return; }
            if (!p.moved && Math.hypot(e.clientX - p.ax, e.clientY - p.ay) < DRAG_THRESHOLD_PX) return;
            if (!p.moved) {
              cancelFocus();
              (e.currentTarget as Element).setPointerCapture(e.pointerId);
            }
          }
          const dx = e.clientX - p.x;
          const dy = e.clientY - p.y;
          pan.current = { ...p, x: e.clientX, y: e.clientY, moved: true };
          panBy(-dx, -dy); // the live camera only — nothing re-renders until the hand lets go
          return;
        }
        if (marquee.current) {
          // Nothing captures the pointer below the drag threshold, so a press that wandered off the
          // canvas and was released there never reaches our onPointerUp. Seeing the button already
          // up is how that stranded gesture gets cleaned up, instead of a ghost box appearing the
          // next time the pointer crosses back in.
          if (e.buttons !== 1) {
            marquee.current = null;
            setMarqueeBox(null);
            return;
          }
          const p = clientToMm(e.clientX, e.clientY);
          const moved = marquee.current.moved || Math.hypot(e.clientX - marquee.current.anchorClientX, e.clientY - marquee.current.anchorClientY) >= DRAG_THRESHOLD_PX;
          // Capture at the threshold, not at the press: now that this really is a drag, the box
          // should keep tracking past the canvas edge, and swallowing the trailing click is correct
          // rather than destructive.
          if (moved && !marquee.current.moved) (e.currentTarget as Element).setPointerCapture(e.pointerId);
          marquee.current = { ...marquee.current, x1: p.x, y1: p.y, moved };
          setMarqueeBox(moved ? { x0: marquee.current.x0, y0: marquee.current.y0, x1: p.x, y1: p.y } : null);
          return;
        }
        if (e.altKey !== altHeld) setAltHeld(e.altKey); // the modifier can be pressed while the window was unfocused
        // The rubber band needs the live pointer while a shape is being drawn. (The tape does not:
        // its live end rides its own gesture, see beginTape.)
        if (mode === "draw") {
          lastClientPos.current = { x: e.clientX, y: e.clientY };
          setCursorRaw(clientToMm(e.clientX, e.clientY));
        }
      }}
      onPointerUp={(e) => {
        if (pan.current) {
          const el = e.currentTarget as Element;
          if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId); // a deferred pan may never have taken one
          panMoved.current = pan.current.moved;
          if (pan.current.moved) commitView(); // the pan is over: settle the view, once
        } else if (marquee.current) {
          const el = e.currentTarget as Element;
          if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId); // only taken if it became a drag
          if (marquee.current.moved) {
            marqueeMoved.current = true;
            const { x0, y0, x1, y1 } = marquee.current;
            const box = { minX: Math.min(x0, x1), minY: Math.min(y0, y1), maxX: Math.max(x0, x1), maxY: Math.max(y0, y1) };
            onSelectMany?.(collectMarqueeHits(box), isAdditiveClick(e));
            onMarquee?.(box, isAdditiveClick(e), e.ctrlKey || e.metaKey ? "toggle" : e.shiftKey ? "add" : "replace");
          }
          marquee.current = null;
          setMarqueeBox(null);
        }
        pan.current = null;
        setGuides({ x: null, y: null });
      }}
      onPointerLeave={() => {
        if (mode === "draw" && !entry) setCursorRaw(null); // keep the band alive while a length is being typed
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        const items = contextMenuItems?.(clientToMm(e.clientX, e.clientY)) ?? [];
        if (items.length) setMenu({ x: e.clientX, y: e.clientY, items });
      }}
      onDragOver={
        onDropAt
          ? (e) => {
              e.preventDefault(); // without this the browser refuses the drop outright
              e.dataTransfer.dropEffect = "copy";
              // Live guide lines under an incoming drag, from the same snap the canvas's own drags
              // use — so the row this item is about to join, and the gap it is about to match, are
              // both drawn before it is let go.
              const opts = dropSnap?.();
              if (opts) snapHost(clientToMm(e.clientX, e.clientY), opts);
              onDragOverAt?.(clientToMm(e.clientX, e.clientY));
            }
          : undefined
      }
      onDragLeave={
        onDropAt && (dropSnap || onDragOverAt)
          ? () => {
              setGuides({ x: null, y: null });
              onDragOverAt?.(null);
            }
          : undefined
      }
      onDrop={
        onDropAt
          ? (e) => {
              e.preventDefault();
              const p = clientToMm(e.clientX, e.clientY);
              const opts = dropSnap?.();
              setGuides({ x: null, y: null });
              onDragOverAt?.(null);
              onDropAt(e, opts ? snapPoint(p, snapCtx(opts)).point : p);
            }
          : undefined
      }
    >
      <defs>
        {/* The grid lives in SCREEN space: its cell (adaptiveGridMm, a 1-2-5 step that keeps the
            squares a comfortable size at every zoom) and its phase are written by applyView along
            with the camera, so the lines move under the plan without anything re-rendering. */}
        <pattern id={gridId} ref={gridRef} patternUnits="userSpaceOnUse" x={0} y={0} width={64} height={64}>
          <path ref={gridPathRef} d="M 64 0 L 0 0 0 64" fill="none" className={gridColorClassName} stroke="currentColor" strokeWidth={1} />
        </pattern>
      </defs>
      <rect x={0} y={0} width="100%" height="100%" fill={`url(#${gridId})`} />

      {/* THE WORLD. Everything from here to the closing </g> is in plan millimetres; the transform
          is the camera (see `live`). Rendered from the SETTLED view: a re-render mid-gesture sees the
          same prop as the last one and leaves the DOM — where applyView has the live value — alone,
          and a commit renders exactly what applyView already wrote. */}
      {/* `--mm-px`: a focus ring in here is drawn in millimetres, so it takes the zoom (app/globals.css). */}
      <g ref={worldRef} data-world style={{ "--mm-px": mmPerPx } as CSSProperties} transform={worldTransform({ cx: center.x, cy: center.y, mmPerPx }, rect.w, rect.h)}>

      {/* Host-supplied world-space layers (the venue plan's zone tints and fixed features), under
          everything the canvas draws itself. */}
      {backdropNode}

      {/* The wall graph. Drawn after the backdrop and before the outline, so a wall shared by two
          tinted zones is one stroke lying over both — the visual form of it being stored once. */}
      {graph?.walls.map((w) => {
        const a = graphNodeAt(w.a);
        const b = graphNodeAt(w.b);
        if (!a || !b) return null; // wall left dangling by a deleted node
        const isEdge = w.kind === "edge";
        // Explicit membership drives the click toggle (below); the stroke also lights up when both
        // endpoints are selected, even though the wall itself was never added — clicking it must
        // still add *only the wall* rather than reading as "the selected thing" and clearing everything.
        const explicitlySelected = graphSelection.some((r) => r.kind === "wall" && r.id === w.id);
        const isSelected = explicitlySelected || (selectedNodeIds.has(w.a) && selectedNodeIds.has(w.b));
        // One path for both the stroke and the hit area, straight or bowed: edgePathD falls back to
        // a plain line when there is no curve, so a straight wall is exactly the geometry it was.
        const d = edgePathD(a, b, w.curve ?? null);
        return (
          <g key={w.id}>
            <path
              d={d}
              fill="none"
              className={isSelected ? "text-accent" : isEdge ? "text-muted" : "text-ink"}
              stroke="currentColor"
              strokeWidth={isSelected ? 5 : isEdge ? 1.5 : 3.5}
              strokeDasharray={isEdge ? "5 4" : undefined}
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
            {/* A wall is a hairline; the thing you aim at has to be finger-width. Transparent, in
                world units so it stays the same size on screen at any zoom, and only mounted when
                the host is actually taking selections (see onSelectGraph's note). */}
            {onSelectGraph && (
              <path
                d={d}
                fill="none"
                stroke="transparent"
                strokeWidth={mm(11)}
                strokeLinecap="round"
                tabIndex={0}
                role="button"
                aria-label={`${isEdge ? "גבול שטח" : "קיר"} - בחירה לעריכה${onSplitGraphWall ? " · לחיצה כפולה מוסיפה נקודה" : ""}`}
                onDoubleClick={
                  onSplitGraphWall
                    ? (e) => {
                        e.stopPropagation();
                        onSplitGraphWall(w.id, clientToMm(e.clientX, e.clientY));
                      }
                    : undefined
                }
                className={`cursor-pointer touch-none ${HANDLE_CLS}`}
                // Hovering a wall is what surfaces its bow handle (below) — the same rule the
                // outline's walls follow, so a plan of forty walls isn't forty diamonds at once.
                onPointerEnter={() => setHoverGraphWall(w.id)}
                onPointerLeave={() => setHoverGraphWall((h) => (h === w.id ? null : h))}
                // No stopPropagation on the press: a wall is selectable but not draggable, so the
                // press has to reach the <svg> for a marquee to be able to start on top of one.
                // The click below survives that only because the svg defers its pointer capture
                // until a drag really begins — see its onPointerDown.
                onClick={(e) => {
                  e.stopPropagation();
                  const additive = isAdditiveClick(e);
                  onSelectGraph(explicitlySelected && !additive ? null : { kind: "wall", id: w.id }, additive);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    // Once per press: a held Space (a pan, EVE-179) repeats, and must not re-select.
                    if (!e.repeat) onSelectGraph({ kind: "wall", id: w.id }, isAdditiveClick(e));
                  }
                }}
              />
            )}
          </g>
        );
      })}

      {/* Above the walls, below the handles — door gaps overpainting the wall they cut. */}
      {overlayNode}

      {/* A graph wall's bow handle: the diamond on its middle. Same rule as the outline's — a wall
          only surfaces its curve handle once it is live (hovered, selected, or holding the drag),
          because a diamond per wall would be a second full set of handles competing with the
          corners. Drag it and the wall bows through the pointer; once bowed, a selected wall also
          exposes its two bezier points for a curve that leans rather than bulging evenly. */}
      {graph &&
        onCurveGraphWall &&
        graph.walls.map((w) => {
          const isSelected = graphSelection.some((r) => r.kind === "wall" && r.id === w.id);
          if (!isSelected && hoverGraphWall !== w.id && dragGraphWall !== w.id) return null;
          const a = graphNodeAt(w.a);
          const b = graphNodeAt(w.b);
          if (!a || !b) return null;
          const curve = w.curve ?? null;
          // Zoomed out, a short wall is barely longer than its own diamond — surfacing the handle
          // would leave the wall nothing to click but the diamond and its two corners. Bowing a
          // wall that small on screen isn't a real gesture anyway; zooming in brings it back.
          if (!isSelected && dragGraphWall !== w.id && Math.hypot(b.x - a.x, b.y - a.y) < mm(40)) return null;
          const mid = edgeMidpoint(a, b, curve);
          const bulgeDrag = dragHandlers(
            clientToMm,
            (p) => onCurveGraphWall(w.id, "bulge", p),
            // Select on the PRESS only (so a drag bows the wall it is holding), never again on the
            // click that follows: onSelectGraph goes through pick's toggle, so selecting on both
            // phases selected the wall and cleared it again in one click — the "clicking a wall
            // opens nothing" bug, worst zoomed out where the diamond covers most of a short wall.
            // A modifier click skips the press (see dragHandlers) and toggles on the click instead.
            (mods) => {
              if (mods.phase === "press") {
                if (!isSelected) onSelectGraph?.({ kind: "wall", id: w.id }, false);
              } else if (mods.shift) {
                onSelectGraph?.({ kind: "wall", id: w.id }, true);
              }
            },
            (dragging) => setDragGraphWall(dragging ? w.id : null),
            onCommit,
          );
          return (
            <g key={w.id}>
              <g
                {...bulgeDrag}
                tabIndex={0}
                role="button"
                aria-label="עיקום הקיר - גרירה"
                // The diamond covers the wall's own hit stroke, so entering it reads as leaving the
                // wall — it has to hold the hover open itself or it vanishes as the pointer arrives.
                onPointerEnter={() => setHoverGraphWall(w.id)}
                onPointerLeave={() => setHoverGraphWall((h) => (h === w.id ? null : h))}
                className={`cursor-move touch-none ${HANDLE_CLS}`}
              >
                <circle {...HALO} cx={mid.x} cy={mid.y} r={mm(11)} />
                <rect
                  x={mid.x - mm(5)}
                  y={mid.y - mm(5)}
                  width={mm(10)}
                  height={mm(10)}
                  transform={`rotate(45 ${mid.x} ${mid.y})`}
                  className={`hover:text-accent ${isSelected ? "text-accent" : "text-ink-soft/60"}`}
                  fill="currentColor"
                />
              </g>
              {isSelected && curve && (
                <BezierHandles
                  a={a}
                  b={b}
                  curve={curve}
                  mm={mm}
                  clientToMm={clientToMm}
                  onMoveHandle={(which, p) => onCurveGraphWall(w.id, which, p)}
                  onCommit={onCommit}
                />
              )}
            </g>
          );
        })}

      {/* Graph corners. One handle can be shared by several walls, so dragging it reshapes every
          room that meets there at once — the whole reason the structure is a graph. */}
      {graph &&
        (onMoveGraphNode || onSelectGraph) &&
        graph.nodes.map((n) => {
          const isSelected = graphSelection.some((r) => r.kind === "node" && r.id === n.id);
          // A plain press on a corner that is already part of a multi-selection leaves the group
          // alone, so a group drag has something left to drag — the same rule the outline's own
          // handles follow (see selectOrPreserveGroup). Unlike the outline's onSelect, this one goes
          // through pick's toggle (see halls-screen.tsx), which is not idempotent — clicking the same
          // solo selection twice clears it — so the click phase that always follows a handled press
          // has to skip repeating that exact toggle, or a plain click on an unselected corner would
          // select it on press and immediately deselect it again on click. nodePressAlreadySelected
          // carries that "press already handled it" signal across the two phases.
          const select = onSelectGraph
            ? (mods: { shift: boolean; phase: "press" | "click" }) => {
                if (mods.phase === "press") {
                  if (graphSelection.length > 1 && isSelected) {
                    nodePressAlreadySelected = false;
                    return;
                  }
                  nodePressAlreadySelected = true;
                  onSelectGraph({ kind: "node", id: n.id }, mods.shift);
                  return;
                }
                if (!mods.shift && nodePressAlreadySelected) {
                  nodePressAlreadySelected = false;
                  return;
                }
                nodePressAlreadySelected = false;
                onSelectGraph({ kind: "node", id: n.id }, mods.shift);
              }
            : undefined;
          // Without onMoveGraphNode the corner is still clickable (to inspect its coordinates), it
          // just doesn't move — dragHandlers with a no-op mover would swallow the press.
          const drag = onMoveGraphNode
            ? dragHandlers(
                clientToMm,
                (p, mods) => onMoveGraphNode(n.id, snapDrag(p, { graphNodeId: n.id, alt: mods.alt }), { alt: mods.alt }),
                select,
                undefined,
                onCommit,
              )
            : {
                onClick: (e: React.MouseEvent) => {
                  e.stopPropagation();
                  select?.({ shift: isAdditiveClick(e), phase: "click" });
                },
              };
          return (
            <g
              key={n.id}
              {...drag}
              tabIndex={0}
              role="button"
              aria-label={onMoveGraphNode ? "פינה - גרירה לשינוי המבנה · לחיצה כפולה מסירה אותה" : "פינה"}
              onDoubleClick={
                onRemoveGraphNode
                  ? (e) => {
                      e.stopPropagation();
                      onRemoveGraphNode(n.id);
                    }
                  : undefined
              }
              onKeyDown={(e) => onMoveGraphNode && nudge(e, n.x, n.y, (p) => onMoveGraphNode(n.id, p))}
              className={`${onMoveGraphNode ? "cursor-move" : "cursor-pointer"} touch-none ${HANDLE_CLS}`}
            >
              <circle {...HALO} cx={n.x} cy={n.y} r={mm(10)} />
              <circle
                cx={n.x}
                cy={n.y}
                r={mm(isSelected ? 6.5 : 5)}
                className={isSelected ? "text-accent" : "text-ink-soft hover:text-accent"}
                fill="currentColor"
              />
            </g>
          );
        })}

      {/* Walls — solid stubs on either side of each door gap. The wall keeps its curve: the gap is
          cut along the bezier (via wallSegmentD), so a door on a bowed wall no longer flattens it.
          ponytail: the gap's t-range is the door's chord-distance / chord-length — the same chord
          approximation doors already use for placement, fine for a gentle bow. */}
      {outline.map((a, i) => {
        if (mode === "draw" && i === outline.length - 1) return null; // no closing edge until the shape is closed
        const b = outline[(i + 1) % outline.length];
        const curve = edgeCurves[i] ?? null;
        const isSelected = isSel("wall", String(i));
        const isHovered = hoverWall === i;
        const open = !!openEdges?.includes(i) && !isSelected && !isHovered;
        const len = wallLengthMm(a, b) || 1;
        const doorsOnWall = entrances.filter((e) => e.wallIndex === i).sort((x, y) => x.distanceMm - y.distanceMm);
        const solids: [number, number][] = []; // solid-wall t-intervals between the door gaps
        let cursor = 0;
        for (const door of doorsOnWall) {
          const gs = Math.max(0, (door.distanceMm - door.widthMm / 2) / len);
          const ge = Math.min(1, (door.distanceMm + door.widthMm / 2) / len);
          if (gs > cursor) solids.push([cursor, gs]);
          cursor = Math.max(cursor, ge);
        }
        if (cursor < 1) solids.push([cursor, 1]);
        return (
          <g key={i}>
            {solids.map(([t0, t1], si) => (
              <path
                key={si}
                d={wallSegmentD(a, b, curve, t0, t1)}
                fill="none"
                className={isSelected || isHovered ? "text-accent" : open ? "text-muted" : "text-ink"}
                stroke="currentColor"
                strokeWidth={isSelected ? 3 : open ? 1.25 : 2}
                strokeDasharray={open ? "6 5" : undefined}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {mode === "edit" && (
              <path
                d={edgePathD(a, b, edgeCurves[i] ?? null)}
                fill="none"
                stroke="transparent"
                strokeWidth={mm(16)}
                className={onMoveWall ? "cursor-move touch-none" : "cursor-pointer"}
                onPointerEnter={() => setHoverWall(i)}
                onPointerLeave={() => setHoverWall((h) => (h === i ? null : h))}
                // Without this, the press bubbles past this path up to the svg's onPointerDown,
                // which reads an untouched pointerdown as the start of a marquee — capturing the
                // pointer there and leaving the wall's own click to fire (if at all) against the
                // canvas background instead of this wall.
                //
                // With onMoveWall the press is also the start of a PUSH: the side's body dragged
                // moves the whole side along its normal (the diamond on its middle still bows it).
                // The two ends are worked out from where the press began, so the gesture is absolute
                // frame to frame however the outline re-renders under it; the travel is pulled to the
                // zoom's grid step like a vertex drag (on a square side, so the side lands ON a grid
                // line), Alt frees it. A plain click still only selects; an additive click only toggles.
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (!onMoveWall || isAdditiveClick(e)) return;
                  const a0 = a;
                  const b0 = b;
                  const start = clientToMm(e.clientX, e.clientY);
                  const len = wallLengthMm(a0, b0) || 1;
                  const nrm = { x: (b0.y - a0.y) / len, y: -(b0.x - a0.x) / len };
                  const step = gridStepMm(gridMm, SNAP_TOL_PX * mmPerPx);
                  const pull = (d: number) =>
                    Math.abs(nrm.x) > 0.999 ? Math.round((a0.x + d) / step) * step - a0.x
                    : Math.abs(nrm.y) > 0.999 ? Math.round((a0.y + d) / step) * step - a0.y
                    : Math.round(d / step) * step;
                  startPointerGesture(e, {
                    onStart: () => {
                      setDragWall(i);
                      onSelect({ kind: "wall", id: String(i) });
                    },
                    onMove: (ev) => {
                      const p = clientToMm(ev.clientX, ev.clientY);
                      const raw = (p.x - start.x) * nrm.x + (p.y - start.y) * nrm.y;
                      const d = ev.altKey ? raw : pull(raw);
                      onMoveWall(i, { x: Math.round(a0.x + nrm.x * d), y: Math.round(a0.y + nrm.y * d) }, { x: Math.round(b0.x + nrm.x * d), y: Math.round(b0.y + nrm.y * d) });
                    },
                    onEnd: (_ev, moved) => {
                      if (!moved) return;
                      setDragWall(null);
                      onCommit?.();
                    },
                  }, { thresholdPx: DRAG_THRESHOLD_PX });
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect({ kind: "wall", id: String(i) });
                }}
                onDoubleClick={
                  onInsertVertex && mode === "edit"
                    ? (e) => {
                        e.stopPropagation();
                        const t = edgeParamAt(a, b, curve, clientToMm(e.clientX, e.clientY));
                        onInsertVertex(i, Math.min(0.95, Math.max(0.05, t)));
                      }
                    : undefined
                }
              />
            )}
          </g>
        );
      })}

      {/* Locked-wall badge — a small padlock below the wall's midpoint, so a locked length reads at
          a glance without selecting the wall to check the inspector. Drawn as plain SVG primitives
          rather than a nested icon component, matching how everything else on this canvas (doors,
          vertices, handles) is built from basic shapes. */}
      {mode === "edit" &&
        outline.map((a, i) => {
          if (!lockedEdges[i]) return null;
          const b = outline[(i + 1) % outline.length];
          const mid = edgeMidpoint(a, b, edgeCurves[i] ?? null);
          const r = mm(6);
          return (
            <g key={i} transform={`translate(${mid.x} ${mid.y + mm(16)})`} className={isSel("wall", String(i)) ? "text-accent" : "text-ink-soft"}>
              <rect x={-r} y={-r * 0.15} width={r * 2} height={r * 1.5} rx={r * 0.3} fill="currentColor" />
              <path
                d={`M ${-r * 0.55} ${-r * 0.15} V ${-r * 0.9} A ${r * 0.55} ${r * 0.55} 0 0 1 ${r * 0.55} ${-r * 0.9} V ${-r * 0.15}`}
                fill="none"
                stroke="currentColor"
                strokeWidth={r * 0.35}
                vectorEffect="non-scaling-stroke"
              />
            </g>
          );
        })}

      {/* Rubber-band preview of the next wall — drawn to the *snapped* point, so the committed wall
          is exactly the one on screen. It goes accent while the angle is locked to a 5° multiple. */}
      {drawAnchor && pending && (
        <>
          {/* The close a click here makes, along what the drawing started on (spec §2). */}
          {closeD && (
            <path d={closeD} className="pointer-events-none text-accent" fill="currentColor" fillOpacity={0.08} stroke="currentColor" strokeWidth={1.5} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
          )}
          <line
            x1={drawAnchor.x}
            y1={drawAnchor.y}
            x2={pending.point.x}
            y2={pending.point.y}
            className={pending.angleLocked ? "text-accent" : "text-muted"}
            stroke="currentColor"
            strokeWidth={1.5}
            strokeDasharray={6}
            vectorEffect="non-scaling-stroke"
          />
          <circle cx={pending.point.x} cy={pending.point.y} r={mm(3.5)} className="text-accent" fill="currentColor" />
        </>
      )}

      {columns.map((c, i) => (
        <circle key={i} cx={c.x} cy={c.y} r={c.rMm} className="text-muted" fill="currentColor" fillOpacity={0.35} />
      ))}

      {/* Wall bulge handles, and the selected wall's bezier control points. A diamond per wall, on
          screen at all times, is ten handles competing with ten vertices — so a wall only surfaces
          its curve handle once it's live (hovered, selected, or holding a drag), the way Figma and
          Illustrator scope a segment's handles. */}
      {mode === "edit" &&
        outline.map((a, i) => {
          const isSelectedWall = isSel("wall", String(i));
          if (!isSelectedWall && hoverWall !== i && dragWall !== i) return null;
          const b = outline[(i + 1) % outline.length];
          const curve = edgeCurves[i] ?? null;
          const mid = edgeMidpoint(a, b, curve);
          const bulgeDrag = dragHandlers(
            clientToMm,
            (p) => onMoveWallHandle(i, "bulge", p),
            () => onSelect({ kind: "wall", id: String(i) }),
            (dragging) => setDragWall(dragging ? i : null),
            onCommit,
          );
          return (
            <g key={i}>
              <g
                {...bulgeDrag}
                tabIndex={0}
                role="button"
                aria-label="עיקום הקיר - גרירה"
                // The diamond sits on top of the wall's hit stroke, so entering it reads as leaving
                // the wall — it has to hold the hover open itself or it would vanish on approach.
                onPointerEnter={() => setHoverWall(i)}
                onPointerLeave={() => setHoverWall((h) => (h === i ? null : h))}
                className={`cursor-move touch-none ${HANDLE_CLS}`}
              >
                <circle {...HALO} cx={mid.x} cy={mid.y} r={mm(11)} />
                <rect
                  x={mid.x - mm(5)}
                  y={mid.y - mm(5)}
                  width={mm(10)}
                  height={mm(10)}
                  transform={`rotate(45 ${mid.x} ${mid.y})`}
                  className={`hover:text-accent ${isSelectedWall ? "text-accent" : "text-ink-soft/60"}`}
                  fill="currentColor"
                />
              </g>
              {isSelectedWall && curve && (
                <BezierHandles a={a} b={b} curve={curve} mm={mm} clientToMm={clientToMm} onMoveHandle={(which, p) => onMoveWallHandle(i, which, p)} onCommit={onCommit} />
              )}
            </g>
          );
        })}

      {/* Vertices. The first one becomes the closing target once the shape can close: it carries an
          SNAP_PX-wide invisible hit area (matching the click radius handleCanvasClick tests, so the
          target is exactly as big as it behaves) and grows with a ring on hover, rather than sitting
          permanently enlarged and hoping the user guesses. */}
      {outline.map((v, i) => {
        const closeTarget = closable && i === 0;
        const hot = closeTarget && hoverClose;
        const interactive = mode === "edit";
        const ref: SelectedRef = { kind: "vertex", id: String(i) };
        const selectedVertex = isSel("vertex", String(i));
        const drag = dragHandlers(
          clientToMm,
          makeGroupAwareMove(ref, (p, mods) => onMoveVertex(i, snapDrag(p, { vertexIdx: i, alt: mods?.alt }))),
          selectOrPreserveGroup(ref),
          undefined,
          endGroupDrag,
        );
        return (
          <g
            key={i}
            {...(interactive ? drag : {})}
            tabIndex={interactive ? 0 : undefined}
            role={interactive ? "button" : undefined}
            aria-label={interactive ? `נקודה ${i + 1} - גרירה לשינוי צורה${onRemoveVertex ? " · לחיצה כפולה מסירה אותה" : ""}` : undefined}
            onDoubleClick={
              interactive && onRemoveVertex
                ? (e) => {
                    e.stopPropagation();
                    onRemoveVertex(i);
                  }
                : undefined
            }
            onKeyDown={interactive ? (e) => nudge(e, v.x, v.y, (p) => onMoveVertex(i, p)) : undefined}
            className={interactive ? `cursor-move touch-none ${HANDLE_CLS}` : closeTarget ? "cursor-pointer" : undefined}
          >
            {interactive && <circle {...HALO} cx={v.x} cy={v.y} r={mm(10)} />}
            <circle
              cx={v.x}
              cy={v.y}
              r={mm(hot ? 10 : closeTarget ? 7 : selectedVertex ? 7 : 5)}
              className={
                (selectedVertex || closeTarget ? "text-accent" : "text-ink-soft") + (interactive ? " hover:text-accent" : "")
              }
              fill="currentColor"
            />
            {hot && (
              <circle cx={v.x} cy={v.y} r={mm(15)} className="text-accent" fill="none" stroke="currentColor" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
            )}
            {closeTarget && (
              <circle
                cx={v.x}
                cy={v.y}
                r={mm(SNAP_PX)}
                fill="transparent"
                onPointerEnter={() => setHoverClose(true)}
                onPointerLeave={() => setHoverClose(false)}
              />
            )}
          </g>
        );
      })}

      {/* Entrances — the gap is already the absence of wall above; this adds the door leaf(s) +
          swing arc (single/double, in/out — see doorGeometry), the drag handle to slide it along
          the wall, and the selection highlight. */}
      {entrances.map((en) => {
        const a = outline[en.wallIndex];
        const b = outline[(en.wallIndex + 1) % outline.length];
        if (!a || !b) return null;
        const ref: SelectedRef = { kind: "entrance", id: en.id };
        return (
          <EntranceDoor
            key={en.id}
            entrance={en}
            a={a}
            b={b}
            curve={edgeCurves[en.wallIndex] ?? null}
            interiorHint={interiorHint}
            selected={isSel("entrance", en.id)}
            onSelect={selectOrPreserveGroup(ref)}
            onMove={makeGroupAwareMove(ref, (p) => onMoveEntrance?.(en.id, p))}
            onCommit={endGroupDrag}
            clientToMm={clientToMm}
            mm={mm}
          />
        );
      })}
      {stage && (() => {
        const ref: SelectedRef = { kind: "stage", id: stage.id };
        return (
          <FixtureMarker
            fixture={stage}
            selected={isSel("stage", stage.id)}
            onSelect={selectOrPreserveGroup(ref)}
            onMove={makeGroupAwareMove(ref, (p) => onMoveStage?.(snapDrag(p, { fixtureId: stage.id })))}
            onUpdate={(patch) => onUpdateStage?.(patch)}
            onCommit={endGroupDrag}
            onRotating={setRotating}
            altHeld={altHeld}
            clientToMm={clientToMm}
            mm={mm}
          />
        );
      })()}
      {bars.map((b) => {
        const ref: SelectedRef = { kind: "bar", id: b.id };
        return (
          <FixtureMarker
            key={b.id}
            fixture={b}
            selected={isSel("bar", b.id)}
            onSelect={selectOrPreserveGroup(ref)}
            onMove={makeGroupAwareMove(ref, (p) => onMoveBar?.(b.id, snapDrag(p, { fixtureId: b.id })))}
            onUpdate={(patch) => onUpdateBar?.(b.id, patch)}
            onCommit={endGroupDrag}
            onRotating={setRotating}
            altHeld={altHeld}
            clientToMm={clientToMm}
            mm={mm}
          />
        );
      })}

      {/* Group selection — a dashed bbox around every selected ref's point, plus (fixtures-only) a
          rotate handle above it so a homogeneous group of stage/bars can be spun together the same
          way one fixture already can. Mixed selections (vertices/entrances in the mix) still get
          the bbox, for visual feedback, but no rotate handle — a polygon vertex has no "facing" to
          spin, so rotating a mixed group has no well-defined meaning. */}
      {selected.length > 1 &&
        (() => {
          const points = selected.flatMap(boundsOf);
          if (points.length === 0) return null;
          const minX = Math.min(...points.map((p) => p.x));
          const maxX = Math.max(...points.map((p) => p.x));
          const minY = Math.min(...points.map((p) => p.y));
          const maxY = Math.max(...points.map((p) => p.y));
          const padPx = 14;
          const pad = mm(padPx);
          const fixturesOnly = selected.every((r) => r.kind === "stage" || r.kind === "bar");
          const handleGap = mm(20);
          // Frozen for the length of the sweep, for the reason RotateHandle freezes its own frame:
          // this box is re-fitted around the fixtures every frame, so its centre and its top edge
          // move while the block turns, and a knob drawn from them slides away from the pointer.
          const held = groupRotate.current;
          const pivot = held?.pivot ?? { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
          const handleY = held?.handleY ?? minY - pad - handleGap;
          const rotateDrag = fixturesOnly
            ? dragHandlers(
                clientToMm,
                (p, mods) => {
                  if (!groupRotate.current) {
                    const snapshot = selected
                      .map((r) => {
                        const f = r.kind === "stage" ? stage : bars.find((x) => x.id === r.id);
                        return f ? { id: f.id, origin: { x: f.x, y: f.y }, rotationDeg: f.rotationDeg ?? 0 } : null;
                      })
                      .filter((s): s is { id: string; origin: Point; rotationDeg: number } => !!s);
                    const startDeg = (Math.atan2(p.y - pivot.y, p.x - pivot.x) * 180) / Math.PI + 90;
                    groupRotate.current = { pivot, handleY, startDeg, snapshot };
                  }
                  const { pivot: fixedPivot, startDeg, snapshot } = groupRotate.current;
                  const raw = (Math.atan2(p.y - fixedPivot.y, p.x - fixedPivot.x) * 180) / Math.PI + 90;
                  const free = mods.alt || !!altHeld;
                  const rawDelta = raw - startDeg;
                  const deltaDeg = free ? rawDelta : constrainAngleDeg(rawDelta);
                  const updates = snapshot.map((s) => {
                    const moved = fromLocalFrame(toLocalFrame(s.origin, fixedPivot, 0), fixedPivot, deltaDeg);
                    return { id: s.id, x: moved.x, y: moved.y, rotationDeg: norm360(s.rotationDeg + deltaDeg) };
                  });
                  onRotateFixtureGroup?.(updates);
                  setRotating({ deg: norm360(deltaDeg), locked: !free, at: { x: fixedPivot.x, y: handleY } });
                },
                undefined,
                (dragging) => { if (!dragging) { groupRotate.current = null; setRotating(null); } },
                onCommit,
              )
            : null;
          return (
            <g>
              <rect
                x={minX - pad}
                y={minY - pad}
                width={maxX - minX + pad * 2}
                height={maxY - minY + pad * 2}
                fill="none"
                className="text-accent"
                stroke="currentColor"
                strokeWidth={1}
                strokeDasharray="5 3"
                vectorEffect="non-scaling-stroke"
              />
              {rotateDrag && (
                <>
                  <line x1={pivot.x} y1={minY - pad} x2={pivot.x} y2={handleY} className="text-accent/50" stroke="currentColor" strokeWidth={1} vectorEffect="non-scaling-stroke" />
                  <g {...rotateDrag} tabIndex={0} role="button" aria-label="סיבוב הקבוצה - גרירה" className={`cursor-alias touch-none ${HANDLE_CLS}`}>
                    <circle {...HALO} cx={pivot.x} cy={handleY} r={mm(11)} />
                    <circle cx={pivot.x} cy={handleY} r={mm(6)} className="text-accent hover:text-accent-deep" fill="currentColor" />
                  </g>
                </>
              )}
            </g>
          );
        })()}

      {/* Marquee (rubber-band) select — a translucent rectangle while the drag is live; the hit
          test itself runs once, on release (see collectMarqueeHits). */}
      {marqueeBox && (
        <rect
          x={Math.min(marqueeBox.x0, marqueeBox.x1)}
          y={Math.min(marqueeBox.y0, marqueeBox.y1)}
          width={Math.abs(marqueeBox.x1 - marqueeBox.x0)}
          height={Math.abs(marqueeBox.y1 - marqueeBox.y0)}
          className="text-accent"
          fill="currentColor"
          fillOpacity={0.08}
          stroke="currentColor"
          strokeWidth={1}
          strokeDasharray="4 3"
          vectorEffect="non-scaling-stroke"
        />
      )}

      {/* Smart-alignment guides — the accent lines that appear when a drag, or the pending wall,
          lines up with an existing edge/vertex/centre. Drawn a viewport past the settled view on
          either side, so they still reach the edge of the screen while the view is being moved. */}
      {shownGuides.x !== null && (
        <line x1={shownGuides.x} y1={span.minY} x2={shownGuides.x} y2={span.maxY} className="pointer-events-none text-accent" stroke="currentColor" strokeWidth={1} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
      )}
      {shownGuides.y !== null && (
        <line x1={span.minX} y1={shownGuides.y} x2={span.maxX} y2={shownGuides.y} className="pointer-events-none text-accent" stroke="currentColor" strokeWidth={1} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
      )}

      {/* Equal-gap markers — a bar with an end tick drawn INSIDE each matching gap, so the two (or
          three) pieces of air the eye is being told are the same are each measured out. Solid where
          the alignment guides are dashed: they say different things and must not be read as one
          long line. The ticks are sized in screen pixels, so a 200mm gap is still marked legibly
          when the whole hall is on screen. */}
      {shownGuides.gaps?.map((g) =>
        g.segments.map((seg, i) => {
          const tick = mm(4);
          // The bar spanning the gap, then a tick across each of its ends. Built as coordinates
          // rather than as JSX per axis so that vector-effect lands on every line: stroke and
          // stroke-width inherit through a <g>, but vector-effect does NOT, and a 1.5-unit stroke
          // in world millimetres is invisible at any zoom a hall is looked at.
          const lines: [number, number, number, number][] =
            g.axis === "x"
              ? [
                  [seg.from, seg.at, seg.to, seg.at],
                  [seg.from, seg.at - tick, seg.from, seg.at + tick],
                  [seg.to, seg.at - tick, seg.to, seg.at + tick],
                ]
              : [
                  [seg.at, seg.from, seg.at, seg.to],
                  [seg.at - tick, seg.from, seg.at + tick, seg.from],
                  [seg.at - tick, seg.to, seg.at + tick, seg.to],
                ];
          return (
            <g key={`${g.axis}-${i}-${seg.from}`} className="text-accent" stroke="currentColor" strokeWidth={1.5}>
              {lines.map(([x1, y1, x2, y2], j) => (
                <line key={j} x1={x1} y1={y1} x2={x2} y2={y2} vectorEffect="non-scaling-stroke" />
              ))}
            </g>
          );
        }),
      )}

      {/* Measure overlay — each wall's length (in the host's unit) at its midpoint. Live while
          drawing too; the not-yet-drawn closing edge is skipped, exactly as the wall render skips it. */}
      {showDims &&
        outline.map((a, i) => {
          if (mode === "draw" && i === outline.length - 1) return null;
          const b = outline[(i + 1) % outline.length];
          const curve = edgeCurves[i] ?? null;
          const mid = edgeMidpoint(a, b, curve);
          return (
            <text key={i} x={mid.x} y={mid.y} dy={-mm(7)} textAnchor="middle" className="text-accent pointer-events-none" fill="currentColor" style={DIM_TEXT(mm)}>
              {fmtLenBare(wallLengthMm(a, b))}
            </text>
          );
        })}

      {/* The graph's own counterpart to the overlay above — a host built on the wall graph (the
          venue plan) has no `outline` at all, so its walls never got a length label no matter what
          the ruler toggle said. Same toggle, same placement, just reading graph.walls/graphNodeAt
          instead of the outline array. */}
      {showDims &&
        graph?.walls.map((w) => {
          const a = graphNodeAt(w.a);
          const b = graphNodeAt(w.b);
          if (!a || !b) return null;
          const mid = edgeMidpoint(a, b, w.curve ?? null);
          return (
            <text key={w.id} x={mid.x} y={mid.y} dy={-mm(7)} textAnchor="middle" className="text-accent pointer-events-none" fill="currentColor" style={DIM_TEXT(mm)}>
              {fmtLenBare(wallLengthMm(a, b))}
            </text>
          );
        })}
      {/* THE TAPE. Drawn last, so it lies over the walls, the furniture and everything a host put in
          its layers — a measurement half-hidden behind a table is not a measurement. Every
          measurement taken since the tool was armed is drawn, solid; the one being pulled out now is
          dashed. */}
      {shownTapes.map(({ id, seg }) => (
        <TapeLine key={id} seg={seg} tickMm={mm(6)} />
      ))}
      {draftSeg && <TapeLine seg={draftSeg} tickMm={mm(6)} live />}

      {/* What the tape being pulled has hold of: the outline of each thing an end belongs to, so it
          is plain that the measurement runs from that thing's edge and not from where the press
          happened to land. */}
      {targetedPolys &&
        targetedPolys
          .filter((t, i, all): t is MeasureTarget => !!t && all.findIndex((x) => x?.id === t.id) === i)
          .map((t) =>
            t.polys.map((poly, j) => (
              <polygon
                key={`${t.id}-${j}`}
                points={poly.map((p) => `${p.x},${p.y}`).join(" ")}
                fill="none"
                className="text-accent pointer-events-none"
                stroke="currentColor"
                strokeWidth={1.5}
                strokeDasharray="5 3"
                vectorEffect="non-scaling-stroke"
              />
            )),
          )}

      {/* CENTRE-LINE GUIDES. The plan's two centre lines, solid-dashed, and its quarter lines
          fainter — the grid a designer draws in their head to decide whether the stage is in the
          middle of the room and the head table on its axis. Then each selected thing's own centre
          lines, in a second dash, so the eye can run one down to the other. Drawn across the whole
          view: a centre line that stopped at the plan's edge would say nothing about the thing
          standing just outside it. */}
      {guidesOn && centerGuides?.plan && (() => {
        const b = centerGuides.plan;
        const xs = [0.25, 0.5, 0.75].map((f) => b.minX + (b.maxX - b.minX) * f);
        const ys = [0.25, 0.5, 0.75].map((f) => b.minY + (b.maxY - b.minY) * f);
        return (
          <g className="text-accent pointer-events-none">
            {xs.map((x, i) => (
              <line key={`gx${i}`} x1={x} y1={span.minY} x2={x} y2={span.maxY} stroke="currentColor" strokeOpacity={i === 1 ? 0.7 : 0.25} strokeWidth={1} strokeDasharray={i === 1 ? "12 4 2 4" : "3 5"} vectorEffect="non-scaling-stroke" />
            ))}
            {ys.map((y, i) => (
              <line key={`gy${i}`} x1={span.minX} y1={y} x2={span.maxX} y2={y} stroke="currentColor" strokeOpacity={i === 1 ? 0.7 : 0.25} strokeWidth={1} strokeDasharray={i === 1 ? "12 4 2 4" : "3 5"} vectorEffect="non-scaling-stroke" />
            ))}
            <rect x={b.minX} y={b.minY} width={b.maxX - b.minX} height={b.maxY - b.minY} fill="none" stroke="currentColor" strokeOpacity={0.35} strokeWidth={1} strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />
            <circle cx={xs[1]} cy={ys[1]} r={mm(5)} fill="none" stroke="currentColor" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          </g>
        );
      })()}
      {guidesOn &&
        centerGuides?.items?.map((b, i) => {
          const cx = (b.minX + b.maxX) / 2;
          const cy = (b.minY + b.maxY) / 2;
          return (
            <g key={`gi${i}`} className="text-ink-soft pointer-events-none">
              <line x1={cx} y1={span.minY} x2={cx} y2={span.maxY} stroke="currentColor" strokeOpacity={0.6} strokeWidth={1} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
              <line x1={span.minX} y1={cy} x2={span.maxX} y2={cy} stroke="currentColor" strokeOpacity={0.6} strokeWidth={1} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
              <path d={`M ${cx - mm(5)} ${cy} L ${cx + mm(5)} ${cy} M ${cx} ${cy - mm(5)} L ${cx} ${cy + mm(5)}`} stroke="currentColor" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
            </g>
          );
        })}

      {/* The host's handles that no figure may cover (see `topmost`) — after the wall lengths, the
          tape and the guides, so a knob is always on top and always takes its own press. */}
      {topmostNode}
      {/* The join marker over everything, the host's knobs included (EVE-155) — it takes no pointer. */}
      <JoinMarkerLayer ref={joinMarker} />
      </g>

      {/* No pane over the plan while the tape is armed (there was one, swallowing every press so the
          tool worked over items too): the floor takes the tape, an item keeps its own press and
          drag, and a measurement FROM an item is Alt+press — see onPointerDownCapture. */}
    </svg>

    {/* THE HUD: every HTML overlay anchored to a point on the plan. Laid out against the settled
        view; between commits applyView carries the whole layer to the live view with one CSS
        transform (hudTransform), so a readout follows its anchor through a pan with no render. */}
    <div ref={hudRef} className="pointer-events-none absolute inset-0" style={{ transformOrigin: "0 0" }}>

    {/* The tape's readouts — metres to the centimetre, plus the angle each was taken at (or "מקצה
        לקצה" between two things), over the middle of its own line. HTML pills for the same reason
        every other readout on this canvas is one: a fixed screen size and a scrim, so a measurement
        taken across a dark zone tint is still legible. A finished measurement's pill is a button —
        a click on it takes that one measurement away. */}
    {hasRect &&
      shownTapes.map(({ id, seg }) => (
        <TapePill key={id} at={worldToPx({ x: (seg.a.x + seg.b.x) / 2, y: (seg.a.y + seg.b.y) / 2 })} seg={seg} onRemove={() => setMeasurements((list) => removeTape(list, id))} />
      ))}
    {hasRect && draftSeg && <TapePill at={worldToPx({ x: (draftSeg.a.x + draftSeg.b.x) / 2, y: (draftSeg.a.y + draftSeg.b.y) / 2 })} seg={draftSeg} />}

    {/* HTML overlays rather than SVG text: they stay a fixed screen size for free and carry a real
        surface scrim, so nothing sits unbacked on the grid. Positioned with physical left/top —
        these are canvas coordinates, not flow, and SVG user space runs left-to-right whatever the
        document direction is. */}
    {hasRect && showDims && outline.length >= 3 && (() => {
      const c = worldToPx(polygonCentroid(outline));
      const m2 = polygonAreaMm2(outline) / 1e6;
      return (
        <div
          className="pointer-events-none absolute rounded-full border border-border bg-surface/90 px-2.5 py-1 text-xs font-medium text-ink-soft shadow-floating nums"
          style={{ left: c.x, top: c.y, transform: "translate(-50%, -50%)" }}
        >
          {m2 < 10 ? m2.toFixed(2) : m2.toFixed(1)} מ״ר
        </div>
      );
    })()}

    {/* The live rotation angle, in the same pill as the drawing readout — accent while it's locked
        to a 5° step, ink once Alt has released it. Doubles as the group-rotate readout. */}
    {hasRect && rotating && (() => {
      const at = worldToPx(rotating.at);
      return (
        <div
          className="pointer-events-none absolute rounded-full border border-border bg-surface/90 px-2.5 py-1 text-xs font-medium shadow-floating nums"
          style={{ left: at.x, top: at.y, transform: "translate(-50%, -170%)" }}
        >
          <span className={rotating.locked ? "text-accent" : "text-ink"}>{Math.round(rotating.deg)}°</span>
        </div>
      );
    })()}

    {/* The pending wall's readout, and the value box it turns into once a digit is typed. Anchored
        to the moving endpoint (not the segment's midpoint) so it tracks the point the designer is
        actually placing — a small fixed offset off it, never on top of it, so the badge never
        covers the cursor or the vertex it is about to drop. */}
    {hasRect && drawAnchor && (pending || entry) && (() => {
      const at = worldToPx(pending ? pending.point : drawAnchor);
      const lenText = fmtLen(pendingLenMm);
      const angText = `${Math.round(pendingAngleDeg)}°`;
      return (
        <div className="pointer-events-auto absolute" style={{ left: at.x, top: at.y, transform: "translate(12px, -50%)" }}>
          {entry ? (
            <div className="flex items-center gap-1.5 rounded-full border border-accent bg-surface px-2.5 py-1 text-xs shadow-floating">
              <input
                ref={entryRef}
                dir="ltr"
                inputMode="decimal"
                value={entry.field === "length" ? entry.length : entry.angle}
                aria-label={entry.field === "length" ? (lengthUnit === "cm" ? "אורך הקטע בסנטימטרים" : "אורך הקטע במטרים") : "זווית הקטע במעלות"}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (!/^-?\d*\.?\d*$/.test(raw)) return;
                  setEntry((s) => (s ? (s.field === "length" ? { ...s, length: raw } : { ...s, angle: raw }) : s));
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") { e.preventDefault(); commitEntry(); }
                  else if (e.key === "Escape") { e.preventDefault(); setEntry(null); svgRef.current?.focus(); }
                  else if (e.key === "Tab") { e.preventDefault(); setEntry((s) => (s ? { ...s, field: s.field === "length" ? "angle" : "length" } : s)); }
                }}
                onBlur={() => setEntry(null)}
                className="w-16 rounded-full bg-transparent text-center font-medium text-ink focus:outline-none nums"
              />
              <span className="text-muted">{entry.field === "length" ? unitLabel : "°"}</span>
              <div className="h-3.5 w-px bg-border" />
              {/* the other half of the pair, so Tab has something to aim at */}
              <span className="text-muted nums">{entry.field === "length" ? angText : lenText}</span>
            </div>
          ) : (
            <div className="pointer-events-none flex items-center gap-1.5 rounded-full border border-border bg-surface/90 px-2.5 py-1 text-xs font-medium text-ink shadow-floating nums">
              <span>{lenText}</span>
              <span className="text-muted">·</span>
              <span className={pending?.angleLocked ? "text-accent" : "text-muted"}>{angText}</span>
            </div>
          )}
        </div>
      );
    })()}

    </div>

    <div data-more={moreTools ? "" : undefined} className="canvas-strip absolute top-4 end-4 flex items-center gap-0.5 rounded-md border border-border bg-surface p-1 shadow-floating">
      {onUndo && onRedo && (
        <>
          <IconButton label="ביטול פעולה" onClick={onUndo} disabled={!canUndo}>
            <Undo2 className="h-4 w-4" strokeWidth={2} />
          </IconButton>
          <IconButton label="ביצוע חוזר" onClick={onRedo} disabled={!canRedo}>
            <Redo2 className="h-4 w-4" strokeWidth={2} />
          </IconButton>
          <div className="mx-0.5 h-5 w-px bg-border" />
        </>
      )}
      <IconButton label="התרחקות" onClick={() => zoomByCenter(1.2)}>
        <Minus className="h-4 w-4" strokeWidth={2} />
      </IconButton>
      <IconButton label="התקרבות" onClick={() => zoomByCenter(1 / 1.2)}>
        <Plus className="h-4 w-4" strokeWidth={2} />
      </IconButton>
      <IconButton label="התאמת התצוגה לתרשים" onClick={() => { cancelFocus(); fitTo(contentBox, rect.w, rect.h); }}>
        <Maximize className="h-4 w-4" strokeWidth={2} />
      </IconButton>
      {/* The view's switches. A drawing screen on a phone keeps them behind a "…", in a second row of
          the strip (app/phone-canvas.css, EVE-217); everywhere else this wrapper lays nothing out. */}
      <IconButton label="עוד כלי תצוגה" onClick={() => setMoreTools((on) => !on)} pressed={moreTools} aria-pressed={undefined} aria-expanded={moreTools} className="strip-more hidden">
        <Ellipsis className="h-4 w-4" strokeWidth={2} />
      </IconButton>
      <div className="strip-tools contents">
      <div className="mx-0.5 h-5 w-px bg-border" />
      <IconButton label={showDims ? "הסתרת מידות" : "הצגת מידות"} onClick={() => setDimsOverride(!showDims)} pressed={showDims}>
        <Ruler className="h-4 w-4" strokeWidth={2} />
      </IconButton>
      {/* Two different questions, two buttons. The one above turns the WALLS' own labels on and off;
          this one measures between any two points you like. */}
      <IconButton
        label={tapeOn ? "סגירת סרט המדידה · Esc" : "מדידת מרחק - גרירה מנקודה לנקודה · M"}
        onClick={toggleTape}
        pressed={tapeOn}
      >
        <RulerDimensionLine className="h-4 w-4" strokeWidth={2} />
      </IconButton>
      {centerGuides && (
        <IconButton
          label={guidesOn ? "הסתרת קווי מרכז" : "קווי מרכז - אמצע התוכנית והפריט הנבחר"}
          onClick={() => setGuidesOn((on) => !on)}
          pressed={guidesOn}
        >
          <Crosshair className="h-4 w-4" strokeWidth={2} />
        </IconButton>
      )}
      {toolbarExtras}
      </div>
    </div>
    {/* How far the one selected thing's centre sits off the plan's — the number the guides are
        asked for. "במרכז" once it is within a centimetre, which is as centred as a crew can set it. */}
    {hasRect && guidesOn && centerGuides?.plan && centerGuides.items?.length === 1 && (() => {
      const p = centerGuides.plan;
      const it = centerGuides.items[0];
      const ic = { x: (it.minX + it.maxX) / 2, y: (it.minY + it.maxY) / 2 };
      const dx = ic.x - (p.minX + p.maxX) / 2;
      const dy = ic.y - (p.minY + p.maxY) / 2;
      const at = worldToPx({ x: ic.x, y: it.minY });
      const fmt = (v: number) => (Math.abs(v) < 10 ? "במרכז" : `${(Math.abs(v) / 1000).toFixed(2)} מ׳`);
      return (
        <div className="pointer-events-none absolute" style={{ left: at.x, top: at.y, transform: "translate(-50%, calc(-100% - 10px))" }}>
          <div className="flex items-center gap-1.5 rounded-full border border-border bg-surface/95 px-2.5 py-1 text-xs font-medium text-ink shadow-floating nums">
            <span title="מרחק אופקי ממרכז התוכנית">↔ {fmt(dx)}</span>
            <span className="text-muted">·</span>
            <span title="מרחק אנכי ממרכז התוכנית">↕ {fmt(dy)}</span>
          </div>
        </div>
      );
    })()}
    {/* What the armed tool is waiting for. It sits at the top-centre, out of the way of both the
        inspector and the toolbar. */}
    {tapeOn && (
      <div className="pointer-events-none absolute inset-x-0 top-4 flex justify-center">
        <span className="rounded-full border border-border bg-surface/95 px-3 py-1 text-xs font-medium text-ink-soft shadow-floating">
          {tapeDraft
            ? "שחררו על הנקודה או הפריט השני · Shift לזווית ישרה · Esc מבטל"
            : "גררו מנקודה לנקודה למדידה · שחרור על פריט נועל אליו · Alt+גרירה מודד גם מפריט · Esc מנקה"}
        </span>
      </div>
    )}
    {menu && (
      <CanvasMenu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} />
    )}
    </>
  );
}

// One measurement on the plan: its line and the two end ticks, square to it — the pair of marks
// that say where the measurement actually starts and stops, rather than a line whose ends are
// guesses. In world mm, inside the world group; `tickMm` is the tick's half-length at this zoom.
function TapeLine({ seg, tickMm, live = false }: { seg: TapeSegment; tickMm: number; live?: boolean }) {
  const dx = seg.b.x - seg.a.x;
  const dy = seg.b.y - seg.a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * tickMm;
  const ny = (dx / len) * tickMm;
  return (
    <g className="text-accent pointer-events-none">
      <line x1={seg.a.x} y1={seg.a.y} x2={seg.b.x} y2={seg.b.y} stroke="currentColor" strokeWidth={1.5} strokeDasharray={live ? "6 4" : undefined} vectorEffect="non-scaling-stroke" />
      {[seg.a, seg.b].map((e, i) => (
        <line key={i} x1={e.x - nx} y1={e.y - ny} x2={e.x + nx} y2={e.y + ny} stroke="currentColor" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      ))}
    </g>
  );
}

// A measurement's readout, centred on a container-px point in the HUD. With `onRemove` it is a
// button that takes its measurement away; the draft's has none. Nothing to read (two free points on
// top of each other) draws nothing — two things TOUCHING is an answer, "צמודים".
function TapePill({ at, seg, onRemove }: { at: { x: number; y: number }; seg: TapeSegment; onRemove?: () => void }) {
  const r = tapeReadout(seg);
  if (!r) return null;
  const cls = "flex items-center gap-1.5 rounded-full border border-accent bg-surface/95 px-2.5 py-1 text-xs font-semibold text-accent shadow-floating nums";
  const body = (
    <>
      <span>{r.length}</span>
      <span className="text-muted">·</span>
      <span className="font-medium text-muted">{r.detail}</span>
    </>
  );
  return (
    <div className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2" style={{ left: at.x, top: at.y }}>
      {onRemove ? (
        <button type="button" title="הסרת המדידה" aria-label="הסרת המדידה" onClick={onRemove} className={cls + " pointer-events-auto cursor-pointer transition-colors hover:bg-accent-tint"}>
          {body}
          <X className="h-3 w-3 text-muted" strokeWidth={2} />
        </button>
      ) : (
        <div className={cls}>{body}</div>
      )}
    </div>
  );
}

// Generic right-click menu, fixed-positioned at the pointer; a full-screen backdrop closes it on any
// outside click or right-click. Items are supplied by the host (see contextMenuItems). A row with
// `children` opens them in a second panel beside it — on hover or on a click — on whichever side of
// the menu has the room. Both panels are kept inside the window.
function CanvasMenu({ x, y, items, onClose }: { x: number; y: number; items: ContextMenuItem[]; onClose: () => void }) {
  const cls = "flex w-full items-center gap-2.5 px-3 py-2 text-sm text-ink transition-colors hover:bg-bg disabled:cursor-not-allowed disabled:text-muted disabled:hover:bg-transparent";
  const panel = useRef<HTMLDivElement>(null);
  const sub = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<number | null>(null);
  // Where each panel actually goes, once it has been measured — a menu opened near the bottom or the
  // edge of the window would otherwise hang off it.
  const [at, setAt] = useState({ top: y, left: x });
  const [subAt, setSubAt] = useState<{ top: number; left: number } | null>(null);
  // The row whose `onHover(true)` was called last — told `false` when the pointer moves on, and when
  // the menu goes away under it (a choice, a click outside, Escape), so a preview never outlives it.
  const hovered = useRef<ContextMenuItem | null>(null);
  const aim = (it: ContextMenuItem | null) => {
    if (hovered.current === it) return;
    hovered.current?.onHover?.(false);
    hovered.current = it;
    it?.onHover?.(true);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => () => aim(null), []);
  // Escape closes the menu and nothing else: taken in the capture phase and marked handled, so the
  // host's own Escape (deselect, step back) never runs for the same press.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  useLayoutEffect(() => {
    const r = panel.current?.getBoundingClientRect();
    if (!r) return;
    setAt({ top: Math.max(8, Math.min(y, window.innerHeight - r.height - 8)), left: Math.max(8, Math.min(x, window.innerWidth - r.width - 8)) });
  }, [x, y, items]);
  // A closed submenu is not drawn, so where it last stood does not matter: it is measured again,
  // before it is painted, the next time a row opens it.
  useLayoutEffect(() => {
    if (open === null) return;
    const row = panel.current?.querySelector<HTMLElement>(`[data-row="${open}"]`)?.getBoundingClientRect();
    const box = panel.current?.getBoundingClientRect();
    const s = sub.current?.getBoundingClientRect();
    if (!row || !box || !s) return;
    // The inline END of an RTL menu is its left, where the row's ‹ points — the other side only when
    // the window has no room there.
    const left = box.left - 4 - s.width >= 8;
    setSubAt({
      top: Math.max(8, Math.min(row.top - 4, window.innerHeight - s.height - 8)),
      left: left ? box.left - 4 - s.width : Math.min(box.right + 4, window.innerWidth - s.width - 8),
    });
  }, [open, at]);
  const kids = open !== null ? items[open]?.children : undefined;
  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} onContextMenu={(e) => { e.preventDefault(); onClose(); }} />
      <div ref={panel} role="menu" className="fixed z-50 min-w-44 overflow-hidden rounded-md border border-border bg-surface py-1 shadow-floating" style={at}>
        {items.map((it, i) =>
          it.children ? (
            <button
              key={i}
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={open === i}
              data-row={i}
              className={`${cls} ${open === i ? "bg-bg" : ""}`}
              disabled={it.disabled}
              onMouseEnter={() => setOpen(i)}
              onClick={() => setOpen((cur) => (cur === i ? null : i))}
            >
              {it.icon && <it.icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />}
              <span className="flex-1 text-start">{it.label}</span>
              <span aria-hidden className="text-muted">‹</span>
            </button>
          ) : (
            <button
              key={i}
              type="button"
              role="menuitem"
              data-row={i}
              className={cls}
              disabled={it.disabled}
              onMouseEnter={() => { setOpen(null); aim(it); }}
              onMouseLeave={() => aim(null)}
              onClick={() => { it.onSelect(); onClose(); }}
            >
              {it.icon && <it.icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />}
              {it.label}
            </button>
          ),
        )}
      </div>
      {kids && (
        <div
          ref={sub}
          role="menu"
          className="fixed z-50 min-w-44 overflow-hidden rounded-md border border-border bg-surface py-1 shadow-floating"
          // Measured before it is placed: invisible for the one layout pass that finds its size.
          style={subAt ?? { top: 0, left: 0, visibility: "hidden" }}
        >
          {kids.map((it, k) => (
            <button
              key={k}
              type="button"
              role="menuitem"
              className={cls}
              disabled={it.disabled}
              onMouseEnter={() => aim(it)}
              onMouseLeave={() => aim(null)}
              onClick={() => { it.onSelect(); onClose(); }}
            >
              {it.icon && <it.icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />}
              {it.label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function BezierHandles({
  a,
  b,
  curve,
  mm,
  clientToMm,
  onMoveHandle,
  onCommit,
}: {
  a: Point;
  b: Point;
  curve: EdgeCurve;
  mm: (px: number) => number;
  clientToMm: (clientX: number, clientY: number) => Point;
  onMoveHandle: (which: "c1" | "c2", p: Point) => void;
  onCommit?: () => void;
}) {
  const { c1, c2 } = absoluteControlPoints(a, b, curve);
  const drag1 = dragHandlers(clientToMm, (p) => onMoveHandle("c1", p), undefined, undefined, onCommit);
  const drag2 = dragHandlers(clientToMm, (p) => onMoveHandle("c2", p), undefined, undefined, onCommit);
  const r = mm(4);
  return (
    <>
      <line x1={a.x} y1={a.y} x2={c1.x} y2={c1.y} className="text-accent/40" stroke="currentColor" strokeWidth={1} strokeDasharray={4} vectorEffect="non-scaling-stroke" />
      <line x1={b.x} y1={b.y} x2={c2.x} y2={c2.y} className="text-accent/40" stroke="currentColor" strokeWidth={1} strokeDasharray={4} vectorEffect="non-scaling-stroke" />
      <g {...drag1} tabIndex={0} role="button" aria-label="נקודת בקרה 1 - גרירה לעיצוב הקיר" className={`cursor-move touch-none ${HANDLE_CLS}`}>
        <circle {...HALO} cx={c1.x} cy={c1.y} r={r + mm(5)} />
        <circle cx={c1.x} cy={c1.y} r={r} className="text-accent hover:text-accent-deep" fill="currentColor" />
      </g>
      <g {...drag2} tabIndex={0} role="button" aria-label="נקודת בקרה 2 - גרירה לעיצוב הקיר" className={`cursor-move touch-none ${HANDLE_CLS}`}>
        <circle {...HALO} cx={c2.x} cy={c2.y} r={r + mm(5)} />
        <circle cx={c2.x} cy={c2.y} r={r} className="text-accent hover:text-accent-deep" fill="currentColor" />
      </g>
    </>
  );
}

// A door cut into a wall: the gap itself is rendered by the wall above (stub segments in the
// outline system; a canvas-coloured overstrike in the graph system — see venue-plan.tsx's
// StructureDoors, the other caller); this draws the leaf(es) + swing arc — single or double,
// swinging in or out per entrance.swingInward/doubleDoor (see doorGeometry) — and gives the door a
// drag handle that slides it along its wall (world-space drag points get projected back onto the
// wall's chord by the caller). `entrance` only needs the four fields the geometry actually reads —
// not the outline system's own id/wallIndex — so a venue's StructureEntrance satisfies it too.
/**
 * THE rotate handle — a knob on a stalk above a thing, dragged to spin it.
 *
 * Exported, unlike every other handle in this file, because the things that need turning are not
 * all drawn in here: the venue's own features are drawn by components/venue-plan.tsx and the
 * event's tables and items by the studio's canvas-stage, both of them host layers on this canvas.
 * Each grew a rotate handle of its own at one point and each lost it, which is how the app ended up
 * with a `rotation` field on DesignTable that nothing could set and a `rotationDeg` on a venue
 * feature reachable only by typing a number into a side panel.
 *
 * Drawn in WORLD space rather than inside the caller's own rotated group, and given the pivot and
 * the current angle explicitly, so a host can hang it off a table, a carpet, a stage or the bounding
 * box of a whole selection without any of them having to agree on how they draw themselves.
 *
 * Rotation lands on 15° steps unless Alt is held — the same lock, and the same release, that
 * governs drawing a wall. A stage is almost never at 37.4°.
 */
/** Where RotateHandle's knob hangs: 22 screen px past `reachMm` above the pivot, in the thing's own
 *  frame. Exported so a host can keep its own figures off it (the hang ties' labels do). */
export function rotateKnobPoint(pivot: Point, reachMm: number, rotationDeg: number, mm: (px: number) => number): Point {
  return fromLocalFrame({ x: 0, y: -(reachMm + mm(22)) }, pivot, rotationDeg);
}

export function RotateHandle({
  pivot,
  reachMm,
  rotationDeg,
  onRotate,
  onCommit,
  clientToMm,
  mm,
  label,
}: {
  /** What it turns about, in world mm. */
  pivot: Point;
  /** How far above the pivot the knob floats, in the thing's OWN frame — normally half its depth,
   *  so the handle clears the shape it belongs to at every zoom. */
  reachMm: number;
  /** The current facing, so the handle rides round with what it turns rather than staying north. */
  rotationDeg: number;
  /** The new angle, live, once per pointermove. The caller decides what that means for the thing
   *  (or things) being turned — a lone item takes `deg` as its facing, a group takes `raw`,
   *  subtracts where the sweep began and turns its members about this same pivot by the difference.
   *
   *  BOTH angles, because the 15° lock has to be applied to different quantities in those two
   *  cases: to a lone item's absolute bearing (a stage lands square to the room), but to a group's
   *  SWEEP (a set of tables already sitting at 7° turns by exactly 90° and stays the shape it was).
   *  Constraining a group's absolute bearing instead would shear the whole arrangement onto the
   *  grid the moment it was touched. */
  onRotate: (deg: number, mods: { alt: boolean; shift: boolean; raw: number }) => void;
  onCommit?: () => void;
  clientToMm: (clientX: number, clientY: number) => Point;
  mm: (px: number) => number;
  label: string;
}) {
  const [live, setLive] = useState<number | null>(null);
  // WHERE THE KNOB HANGS IS FROZEN FOR THE LENGTH OF THE SWEEP. `pivot` and `reachMm` are re-derived
  // by the host from the selection's bounding box every frame, and the axis-aligned box around a
  // block of tables changes both its centre and its height as the block turns — so a knob drawn
  // from the live box crawls out from under the pointer that is dragging it, and the angle read off
  // it is measured from a pivot that is itself moving. The maths on the other side already freezes
  // its own frame (see rotateSelection); this is the same freeze for the picture and for `raw`, and
  // it is here rather than in either caller because both canvases draw their handle through this.
  // `rotationDeg` stays live on purpose: for a lone item the handle is meant to ride round with it.
  const frame = useRef<{ pivot: Point; reachMm: number } | null>(null);
  const held = frame.current ?? { pivot, reachMm };
  const at = rotateKnobPoint(held.pivot, held.reachMm, rotationDeg, mm);
  const stalkFrom = fromLocalFrame({ x: 0, y: -held.reachMm }, held.pivot, rotationDeg);

  const drag = dragHandlers(
    clientToMm,
    (p, mods) => {
      const from = frame.current ?? { pivot, reachMm };
      const raw = (Math.atan2(p.y - from.pivot.y, p.x - from.pivot.x) * 180) / Math.PI + 90;
      const deg = mods.alt ? norm360(raw) : constrainAngleDeg(raw);
      setLive(deg);
      onRotate(deg, { ...mods, raw });
    },
    undefined,
    // Taken the moment the drag crosses the threshold — before the first onMove — and released on
    // drop, so the handle goes back to answering the settled selection.
    (dragging) => {
      if (dragging) frame.current = { pivot, reachMm };
      else { frame.current = null; setLive(null); }
    },
    onCommit,
  );

  return (
    <g className="text-accent">
      <line
        className="pointer-events-none"
        x1={stalkFrom.x}
        y1={stalkFrom.y}
        x2={at.x}
        y2={at.y}
        stroke="currentColor"
        strokeOpacity={0.5}
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
      <g {...drag} tabIndex={0} role="button" aria-label={label} className={`cursor-alias touch-none ${HANDLE_CLS}`}>
        <circle {...HALO} cx={at.x} cy={at.y} r={mm(11)} />
        <circle cx={at.x} cy={at.y} r={mm(6)} className="hover:text-accent-deep" fill="currentColor" />
      </g>
      {/* The angle, while it is being turned. In SVG rather than an HTML pill because a host layer
          has no overlay of its own to put one in — and it is only on screen during the drag, when
          there is nothing underneath it worth reading anyway. */}
      {live !== null && (
        <text
          x={at.x}
          y={at.y}
          dy={-mm(14)}
          textAnchor="middle"
          fill="currentColor"
          style={{ fontSize: mm(11), fontWeight: 700 }}
          className="pointer-events-none nums"
        >
          {Math.round(live)}°
        </text>
      )}
    </g>
  );
}

export function EntranceDoor({
  entrance,
  a,
  b,
  curve,
  interiorHint,
  selected,
  onSelect,
  onMove,
  onCommit,
  clientToMm,
  mm,
}: {
  /** A window (a venue's StructureEntrance.kind) is the same handle over the same gap, with the
   *  glazing drawn across it instead of a leaf and its swing. */
  entrance: Pick<Entrance, "distanceMm" | "widthMm" | "swingInward" | "doubleDoor"> & { kind?: "door" | "window"; hingeAt?: "a" | "b"; leafStyle?: DoorLeafStyle };
  a: Point;
  b: Point;
  /** The wall's own bow, if any — absent/null for a straight wall. Without this, every point below
   *  would be lerped along the straight a→b chord while the wall itself is drawn bowed away from
   *  it, landing the whole symbol beside the opening instead of in it. */
  curve?: EdgeCurve | null;
  interiorHint: Point; // which side of the wall reads as "inward" — see doorGeometry
  selected: boolean;
  onSelect: (mods: { shift: boolean; phase: "press" | "click" }) => void;
  onMove: (p: Point) => void;
  onCommit?: () => void;
  clientToMm: (clientX: number, clientY: number) => Point;
  mm: (px: number) => number;
}) {
  const half = entrance.widthMm / 2;
  const window = entrance.kind === "window";
  const door = doorGeometry(a, b, entrance.distanceMm, entrance.widthMm, entrance.swingInward, interiorHint, entrance.doubleDoor, curve, entrance.hingeAt);
  // The hitbox/handle and the keyboard nudge still reason in the door's own local jamb-to-jamb
  // frame (gapStart/gapEnd/center), now sourced from the same curve-aware geometry as the leaves —
  // a separate straight-chord copy of these here is exactly how the handle and the symbol it is
  // supposed to sit on used to drift apart on a bowed wall.
  const gapStart = door.gapStart;
  const gapEnd = door.gapEnd;
  const mid = door.center;
  const drag = dragHandlers(clientToMm, onMove, onSelect, undefined, onCommit);

  // The door slides along its wall, but the wall's own direction can run either way — so an arrow
  // key names a *screen* direction, which gets projected onto the wall to pick the sign. (SVG y
  // grows downward, so ↑ is -y.) A wall square to the pressed key has no direction to offer and
  // the key does nothing, rather than sliding the door the way the user didn't point.
  const nudgeAlongWall = (e: React.KeyboardEvent) => {
    const pressed: Record<string, Point> = {
      ArrowRight: { x: 1, y: 0 },
      ArrowLeft: { x: -1, y: 0 },
      ArrowUp: { x: 0, y: -1 },
      ArrowDown: { x: 0, y: 1 },
    };
    const dir = pressed[e.key];
    if (!dir) return;
    e.preventDefault();
    const len = wallLengthMm(a, b) || 1;
    const ux = (b.x - a.x) / len;
    const uy = (b.y - a.y) / len;
    const along = dir.x * ux + dir.y * uy;
    if (Math.abs(along) < 1e-6) return;
    const delta = (e.shiftKey ? 200 : 50) * Math.sign(along);
    onMove({ x: mid.x + ux * delta, y: mid.y + uy * delta });
  };

  // The opening itself is just the missing stretch of wall; this handle sits over the gap to slide
  // it along the wall and show a selection highlight.
  return (
    <g
      {...drag}
      tabIndex={0}
      role="button"
      aria-label={window ? "חלון - גרירה לאורך הקיר" : "פתח - גרירה לאורך הקיר"}
      aria-pressed={selected}
      onKeyDown={nudgeAlongWall}
      className={`group cursor-move touch-none ${HANDLE_CLS}`}
    >
      <rect
        {...HALO}
        x={mid.x - half - mm(4)}
        y={mid.y - mm(9)}
        width={entrance.widthMm + mm(8)}
        height={mm(18)}
        rx={mm(5)}
        transform={`rotate(${wallAngleDeg(gapStart, gapEnd)} ${mid.x} ${mid.y})`}
      />
      <line x1={gapStart.x} y1={gapStart.y} x2={gapEnd.x} y2={gapEnd.y} stroke="transparent" strokeWidth={mm(14)} />
      {/* The door leaf(es) — a straight line from hinge to the open tip — and the quarter-circle
          swing arc from that tip back to the wall (or, on a double door, to the opening's centre).
          Ink by default, same as a wall; accent on hover/selection, same as everything else here. */}
      <g className={selected ? "text-accent" : "text-ink-soft group-hover:text-accent"}>
        {window && <WindowGlazing a={gapStart} b={gapEnd} offsetMm={mm(2.5)} strokeWidth={selected ? 1.6 : 1.2} glassWidth={1} />}
        {!window && (
          <DoorSymbol
            leaves={door.leaves}
            glazed={isGlazedLeaf(doorLookOf(entrance).leafStyle)}
            leafMm={mm(DOOR_LEAF_PX)}
            strokeWidth={selected ? 1.6 : 1.2}
            paper="var(--color-canvas)"
            arcWidth={selected ? 1.4 : 1}
            arcDash={3}
          />
        )}
      </g>
    </g>
  );
}

// Stage/bar: draggable to move, plus (when selected) a rotate handle above and a resize handle on
// each edge. Handles sit inside the same rotated group so they turn with the shape for free; their
// drag math always works in world mm (via clientToMm) and converts through the fixture's own
// rotation, so resizing along "its" width/depth is correct at any angle. Every edge handle anchors
// the edge opposite it (see resizeFromEdge) — grabbing one side must never push the other out.
function FixtureMarker({
  fixture,
  selected,
  onSelect,
  onMove,
  onUpdate,
  onCommit,
  onRotating,
  altHeld,
  clientToMm,
  mm,
}: {
  fixture: Fixture;
  selected: boolean;
  onSelect: (mods: { shift: boolean; phase: "press" | "click" }) => void;
  onMove: (p: Point) => void;
  onUpdate: (patch: Partial<Fixture>) => void;
  onCommit?: () => void;
  onRotating?: (state: { deg: number; locked: boolean; at: Point } | null) => void;
  altHeld?: boolean;
  clientToMm: (clientX: number, clientY: number) => Point;
  mm: (px: number) => number;
}) {
  const drag = dragHandlers(clientToMm, onMove, onSelect, undefined, onCommit);
  const shape = fixture.shape ?? "rect";
  const rot = fixture.rotationDeg ?? 0;
  const center = { x: fixture.x, y: fixture.y };
  const halfW = fixture.widthMm / 2;
  const halfD = fixture.depthMm / 2;
  // A circle is drawn from widthMm alone, so that's its vertical extent as well — its depthMm can
  // be left over from whatever shape it was toggled out of. Anything hanging off the top edge (the
  // rotate handle, the focus halo) measures from here rather than from depthMm.
  const halfV = shape === "circle" ? halfW : halfD;
  const colorClass = selected ? "text-accent" : "text-ink-soft";
  // "currentColor" as the default fill/stroke is the pass-through case: with no style set,
  // resolveStyle hands it straight back and colorClass still drives it exactly as before.
  // Selection is also shown by the separate rotate/resize handles below, so a custom colour is
  // free to fully override the body without losing the selected affordance.
  const resolved = resolveStyle(fixture.style, "screen", {
    fill: "currentColor",
    fillOpacity: selected ? 0.22 : 0.1,
    stroke: "currentColor",
    strokeWidth: 1.5,
  });
  const shared = {
    className: colorClass,
    fill: resolved.fill,
    fillOpacity: resolved.fillOpacity,
    stroke: resolved.stroke,
    strokeOpacity: resolved.strokeOpacity,
    strokeWidth: resolved.strokeWidth,
    strokeDasharray: resolved.dashArray.length ? resolved.dashArray.join(" ") : undefined,
    vectorEffect: "non-scaling-stroke" as const,
  };

  const handleGap = mm(20);
  const handleSize = mm(10);

  // Rotation lands on 15° steps by default — a stage is almost never at 37.4°, and the same lock
  // (and the same Alt release) already governs drawing a wall. The angle rides up to the canvas so
  // it can be read out in a pill beside the handle.
  const rotateDrag = dragHandlers(
    clientToMm,
    (p, mods) => {
      const raw = (Math.atan2(p.y - center.y, p.x - center.x) * 180) / Math.PI + 90;
      const free = mods.alt || !!altHeld;
      const deg = free ? norm360(raw) : constrainAngleDeg(raw);
      onUpdate({ rotationDeg: deg });
      onRotating?.({ deg, locked: !free, at: fromLocalFrame({ x: 0, y: -halfV - handleGap }, center, deg) });
    },
    undefined,
    (dragging) => { if (!dragging) onRotating?.(null); },
    onCommit,
  );
  // The width:depth ratio the fixture had the instant this drag started — read once, on the first
  // move past the drag threshold (see the resizeEdgeDrag's onDragChange below), and held fixed for
  // the rest of the gesture. Computing it fresh from `fixture` on every move would still be correct
  // (each move's patch already reflects the previous one), but pinning it here is what makes the
  // lock a property of *this drag*, immune to the rounding a repeated widthMm/depthMm division could
  // accumulate over hundreds of move events.
  const aspectAtDragStart = useRef<number | null>(null);
  // sign is which of the two opposing edges this handle sits on, in the fixture's own frame.
  // Holding Shift locks the fixture's proportions: the perpendicular dimension is resized right
  // alongside the dragged one, by the same ratio, matching the Shift-to-constrain convention every
  // design tool gives its own resize handles (Figma, Illustrator, Photoshop) — including on an edge
  // handle, not just a corner. Because a fixture is stored as centre+size, growing the perpendicular
  // dimension without touching its centre coordinate already expands it evenly on both sides for
  // free; only the dragged axis needs resizeFromEdge's anchor-the-opposite-edge math.
  const resizeEdgeDrag = (axis: "width" | "depth", sign: 1 | -1) =>
    dragHandlers(
      clientToMm,
      (p, mods) => {
        const { sizeMm, center: next } = resizeFromEdge(fixture, axis, sign, p, MIN_FIXTURE_MM);
        const patch: Partial<Fixture> = { x: next.x, y: next.y };
        if (axis === "width") patch.widthMm = sizeMm; else patch.depthMm = sizeMm;
        if (mods.shift && aspectAtDragStart.current) {
          const otherMm = Math.max(MIN_FIXTURE_MM, Math.round(
            axis === "width" ? sizeMm / aspectAtDragStart.current : sizeMm * aspectAtDragStart.current,
          ));
          if (axis === "width") patch.depthMm = otherMm; else patch.widthMm = otherMm;
        }
        onUpdate(patch); // one patch: the new size(s) and the centre the dragged edge implies
      },
      undefined,
      (dragging) => {
        if (dragging) aspectAtDragStart.current = fixture.widthMm / fixture.depthMm;
      },
      onCommit,
    );
  const resizeRadiusDrag = dragHandlers(
    clientToMm,
    (p) => {
      // A circle's handle is a radius, not an edge: it stays centre-anchored so a round bar grows
      // evenly about the spot it was placed on instead of walking sideways as it's resized.
      const local = toLocalFrame(p, center, rot);
      const d = Math.max(MIN_FIXTURE_MM, Math.round(Math.hypot(local.x, local.y) * 2));
      onUpdate({ widthMm: d, depthMm: d });
    },
    undefined,
    undefined,
    onCommit,
  );

  return (
    <g transform={`rotate(${rot} ${fixture.x} ${fixture.y})`}>
      <g
        {...drag}
        tabIndex={0}
        role="button"
        aria-label={`${fixture.label} - גרירה למיקום`}
        aria-pressed={selected}
        onKeyDown={(e) => nudge(e, fixture.x, fixture.y, onMove)}
        className={`cursor-move touch-none ${HANDLE_CLS}`}
      >
        <rect
          {...HALO}
          x={fixture.x - halfW - mm(5)}
          y={fixture.y - halfV - mm(5)}
          width={fixture.widthMm + mm(10)}
          height={halfV * 2 + mm(10)}
          rx={mm(5)}
        />
        {shape === "circle" ? (
          <circle cx={fixture.x} cy={fixture.y} r={halfW} {...shared} />
        ) : shape === "ellipse" ? (
          <ellipse cx={fixture.x} cy={fixture.y} rx={halfW} ry={halfD} {...shared} />
        ) : (
          <rect x={fixture.x - halfW} y={fixture.y - halfD} width={fixture.widthMm} height={fixture.depthMm} {...shared} />
        )}
        <text x={fixture.x} y={fixture.y} textAnchor="middle" dominantBaseline="central" className="text-ink-soft" fill="currentColor" style={{ fontSize: mm(12) }}>
          {fixture.label}
        </text>
      </g>

      {selected && (
        <>
          <line
            x1={fixture.x}
            y1={fixture.y - halfV}
            x2={fixture.x}
            y2={fixture.y - halfV - handleGap}
            className="text-accent/50"
            stroke="currentColor"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
          <g {...rotateDrag} tabIndex={0} role="button" aria-label="סיבוב - גרירה" className={`cursor-alias touch-none ${HANDLE_CLS}`}>
            <circle {...HALO} cx={fixture.x} cy={fixture.y - halfV - handleGap} r={mm(11)} />
            <circle cx={fixture.x} cy={fixture.y - halfV - handleGap} r={mm(6)} className="text-accent hover:text-accent-deep" fill="currentColor" />
          </g>

          {shape === "circle" ? (
            <ResizeHandle
              {...resizeRadiusDrag}
              label="שינוי קוטר - גרירה"
              cursor="cursor-nesw-resize"
              cx={fixture.x + halfW}
              cy={fixture.y}
              size={handleSize}
              mm={mm}
            />
          ) : (
            // Both edges of each axis, so either side can be pulled — each anchors the one opposite.
            <>
              {([1, -1] as const).map((sign) => (
                <ResizeHandle
                  key={`w${sign}`}
                  {...resizeEdgeDrag("width", sign)}
                  label="שינוי רוחב - גרירה · Shift לשמירה על יחס הממדים"
                  cursor="cursor-ew-resize"
                  cx={fixture.x + sign * halfW}
                  cy={fixture.y}
                  size={handleSize}
                  mm={mm}
                />
              ))}
              {([1, -1] as const).map((sign) => (
                <ResizeHandle
                  key={`d${sign}`}
                  {...resizeEdgeDrag("depth", sign)}
                  label="שינוי עומק - גרירה · Shift לשמירה על יחס הממדים"
                  cursor="cursor-ns-resize"
                  cx={fixture.x}
                  cy={fixture.y + sign * halfD}
                  size={handleSize}
                  mm={mm}
                />
              ))}
            </>
          )}
        </>
      )}
    </g>
  );
}

// One resize handle — the square, its focus halo and its hit area — since a fixture now carries up
// to four of them. The drag props are spread in by the caller, which owns the maths.
function ResizeHandle({
  label,
  cursor,
  cx,
  cy,
  size,
  mm,
  ...drag
}: ReturnType<typeof dragHandlers> & {
  label: string;
  cursor: string;
  cx: number;
  cy: number;
  size: number;
  mm: (px: number) => number;
}) {
  return (
    <g {...drag} tabIndex={0} role="button" aria-label={label} className={`${cursor} touch-none ${HANDLE_CLS}`}>
      <circle {...HALO} cx={cx} cy={cy} r={mm(10)} />
      <rect x={cx - size / 2} y={cy - size / 2} width={size} height={size} className="text-accent hover:text-accent-deep" fill="currentColor" />
    </g>
  );
}

// The floating inspector's shell. Exported so a second inspector over the same canvas (the venue
// plan's walls/doors/features) is the same object, not a lookalike that drifts.
export const INSPECTOR_WRAP =
  "flex max-w-4xl flex-wrap items-center gap-2 rounded-md border border-border bg-surface px-2.5 py-2 shadow-floating";

// A cluster of related fields (dimensions, transform, style...) — kept as one flex item so the
// wrap's flex-wrap breaks between groups, never in the middle of one. flex-wrap on the group itself
// is what lets a group too wide for its wrap (a narrow side panel, say) break onto a second line
// internally instead of forcing the whole row to overflow — a no-op wherever there's already room.
export function InspectorGroup({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`flex flex-wrap shrink-0 items-center gap-2 ${className}`}>{children}</div>;
}

// A thin rule between sections. "row" (default) is a vertical hairline, for INSPECTOR_WRAP's own
// horizontal flex-wrap bar. "column" is a horizontal hairline spanning the full width instead — for
// an inspector a host has stacked into a vertical panel, where a tall vertical tick between two
// stacked rows would read as noise rather than a separator.
export function InspectorDivider({ orientation = "row" }: { orientation?: "row" | "column" }) {
  return orientation === "column" ? (
    <div aria-hidden className="my-0.5 h-px w-full shrink-0 bg-border" />
  ) : (
    <div aria-hidden className="mx-0.5 h-6 w-px shrink-0 bg-border" />
  );
}

// The identity chip every inspector opens with — an icon so the selected kind reads at a glance,
// matching the object-inspector convention of other plan/design tools.
export function InspectorHeader({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <div className="flex shrink-0 items-center gap-1.5 ps-0.5">
      <Icon className="h-4 w-4 text-accent" strokeWidth={1.75} />
      <span className="text-sm font-semibold text-ink nums">{label}</span>
    </div>
  );
}

// One segmented control, sized to the fields' own h-10 so a toggle beside a NumberField lands on
// the same baseline instead of reading a size smaller.
export function SegmentedToggle<T extends string | number | boolean>({
  value,
  options,
  onChange,
  ariaLabel,
  fill = false,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  ariaLabel?: string;
  /** In a panel group: the full width, every option the same width. Otherwise the quick bar's
   *  compact row. Both wear components/segmented.tsx's look. */
  fill?: boolean;
}) {
  return (
    <div role="group" aria-label={ariaLabel} className={segmentFrameClass(!fill)}>
      {options.map((o) => (
        <button key={String(o.value)} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)} className={segmentClass(o.value === value, !fill)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

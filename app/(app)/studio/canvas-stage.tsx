"use client";

import { candleSpecOf } from "@/lib/catalog/candles";
import { fireSpecOf } from "@/lib/catalog/fire";
import { Fragment, createContext, createElement, memo, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { chandelierDrawOf } from "@/lib/catalog/chandelier";
import { chairDrawOf, lampDrawOf } from "@/lib/catalog/plan-draw";
import { planDesignOf, planSymbolOf } from "@/lib/catalog/model-plan";
import { chuppahDrawOf } from "@/lib/catalog/chuppah";
import type { DesignDocumentContent, DesignTable, Placement, PlaceSetting, RugPrint, WallSpan } from "@/lib/design-document/types";
import type { Plane } from "@/lib/studio/planes";
import { groupSeated, groupSeats, reserveLabels } from "@/lib/design-document/groups";
import { seatTransform, CHAIR_D_MM, CHAIR_W_MM, type Seat } from "@/lib/studio/seating";
import { arrowDelta } from "@/lib/studio/nudge";
import { blockSeats, type BlockFrame } from "@/lib/design-document/block";
import { flowerAreaIn, lies, aisleOf, benchOf, chairBlockOf, clothDraw, deckOf, holdKindOf, planRugJoins, resolve, TABLE_SOLID, type Resolved } from "@/lib/studio/catalog-resolver";
import { ChairBlock } from "@/components/chair-block";
import { AisleDrawing } from "@/components/placed-piece";
import { aisleWords } from "@/lib/catalog/aisle";
import { CompositionPieces } from "@/components/composition-drawing";
import { benchIsNumbered, looseBenchMember, standaloneBench, type BenchLayout } from "@/lib/design-document/bench";
import { catalogVersion } from "@/lib/catalog/storage";
import { framesInRoom, ringFrames, type SeatFrame } from "@/lib/design-document/place-setting";
import { blockSettingCache, settingLookUnion, type BlockSettingView, type PieceLookSpec } from "@/lib/studio/setting-draw";
import { PlaceSettingLayer, SettingLookDefs } from "./place-setting-layer";
import { doorOpenings, wallSegment, wallTrack, nearestWall } from "@/lib/studio/anchor";
import { curtainDrop, type CurtainDrop, isRailed, isRodRow, nearestBareRod, nearestSideRail, rodAt, rodDropLength, railClothLine, railLines, railMoved, railOf, rodPath, rodPointMoved, rodPostMm, rodThickMm, sideCandidates, sketchRailContext, type Rail, type RailLine } from "@/lib/studio/rail";
import { RodMarks, TieMarks } from "@/components/curtain-cloth";
import { curtainTieOf, tieLabel } from "@/lib/studio/curtain-tie";
import { RodDrawPane } from "@/components/rod-draw-pane";
import { LedStripNode } from "./led-strip-node";
import { isLedStrip, ledSideCandidates } from "@/lib/venues/led";
import { CeilingClothNode, CHANDELIER_SNAP_PX, TIE_SNAP_PX, useClothTies } from "./ceiling-cloth-node";
import { clothView, isCeilingClothCategory, SAIL_MAX_TIES } from "@/lib/studio/ceiling-cloth";
import { CATEGORY_BY_ID } from "@/lib/catalog/categories";
import { curtainStyleOf } from "@/lib/catalog/symbols";
import { bulgeToCurve, edgeMidpoint, toLocalFrame, fromLocalFrame, outlinePathD, rotatedExtent } from "@/lib/studio/geometry";
import { bowFromPoint, bowHandle, cornerFromPoint, cornerHandle, inwardOf, rugFormOf, rugOutline, rugShapeOf, withBow, withCorner, type RugBows, type RugCorners } from "@/lib/studio/rug-shape";
import { holdOnRug, rugLocalOutline } from "@/lib/studio/rug-print";
import { RugPrintImage } from "@/components/rug-print-image";
import { carpetFootprint, carpetPathD, carpetShape } from "@/lib/studio/cover";
import { FLOOR_COVER, mayOverlap, nudgeApart, overlappingAtStart, pushApart, wallSolids, type SolidBox } from "@/lib/studio/collide";
import { ringInRoom, seatRing } from "@/lib/studio/seat-ring";
import { featureFootprint, featureMovable, isGroundFeature, type VenueStructure } from "@/lib/venues/structure";
import { resolveFootprint, resolveContent, footprintBounds, catalogBox, clampSize, resizeAxes, type Footprint } from "@/lib/studio/footprint";
import type { EdgeCurve, Point } from "@/lib/studio/hall";
import type { EventPlan } from "@/lib/events/plan";
import { zoneBounds } from "@/lib/venues/zone";
import { isDark, resolveStyle } from "@/lib/element-style";
import { isAdditiveClick, isTypingTarget, keyIsDialogs, pointerFocusAt } from "@/lib/keyboard";
import { ICON_BY_NAME } from "@/lib/catalog/map-icons";
import { KantSideHandles } from "./kant-side-handles";
import { KANT_CATEGORY } from "@/lib/catalog/kant";
import { FlowerAreaDrawing, FlowerAreaName } from "@/components/flower-area-mark";
import { FootprintShape, OutlinePath, blockClothOf, blockDressingSpots, blockSpotsEach, canvasSpots, releaseSpreads, spotsHeldWhileLive, spreadAreaOf, spreadEpoch, subscribeSpreadEpoch, type SpreadArea, blockLabelRoom, dressBlockOf, dressingSpots, kantRunIn, paintOrder, pointOnTable, type BlockClothView, type DressBlock, sameFootprint, tableBlock, tableBox, tableFootprint, tableHold as holdOfTable, tableSeats, tableUnder, placementFootprint, productStyle, spotKey, type DressingSpot } from "@/components/footprint-shape";
import { parseCopyKey } from "@/lib/design-document/scatter";
import { chairLookOf, type ChairLook } from "@/lib/catalog/chairs";
import { startPointerGesture } from "@/lib/studio/gesture";
import { vesselOf } from "@/lib/catalog/vessel";
import { VesselMark } from "@/components/vessel-mark";
import { endpointFromLengthAngle, tableAreaMm2 } from "@/lib/studio/geometry";
import { CLOSE_PX, drawKey, EMPTY_ENTRY, entryAngle, entryKey, entryOpen, type TypedEntry } from "@/lib/studio/draw-keys";
import { clampToTable, fromTableFrame, toTableFrame } from "@/lib/design-document/dressing";
import { ClothDrape, DEFAULT_TONE, ItemSymbol, RugPattern, SeatChair, SofaCushions } from "@/components/item-symbol";
import { DanceFloorPattern } from "@/components/dance-floor";
import { borderOf } from "@/lib/catalog/border";
import type { RugJoin } from "@/lib/studio/rug-join";
import { DrapePleatsAlong } from "@/components/curtain-cloth";
import { WalkingLine, slopeTextSize } from "@/components/climb-glyph";
import { EdgeItemHandles } from "@/components/stage-edge-handles";
import { ItemSurface, edgeFootprint } from "@/components/surface-fill";
import { anySurface } from "@/lib/catalog/textures";
import { materialLook } from "@/lib/catalog/material-look";
import { chairStyleOf, drawStyleOf, symbolCount } from "@/lib/catalog/symbols";
import { pergolaFromStyle, pergolaGeometry, pergolaPostOf, postSquare, type Pergola } from "@/lib/venues/pergola";
import { flowerDrawSpecOf } from "@/lib/catalog/flower-spec";
import { climbRise } from "@/lib/studio/climb-item";
import { labelAnchor } from "@/lib/studio/label-anchor";
import { PlanCanvas, RotateHandle, rotateKnobPoint, type CanvasFocus, type CanvasLayerContext, type ContextMenuItem, type MarqueeMode, type MeasureTarget } from "@/components/plan-canvas";
import { IconButton } from "@/components/icon-button";
import { ClearAreaMark } from "@/components/clear-area-mark";
import { ShieldAlert } from "lucide-react";
import { lengthSnapper, type LengthSnap, type MissingPiece } from "@/lib/studio/stage-fill";
import { clipToWalls, crossesWalls, wallAt, wallPolylines } from "@/lib/studio/wall-clip";
import { AreaSideGrips } from "./area-side-grips";
import { penBackName, usePenCorners } from "./pen-back";
import { AREA_MAX_WORDS, areaShapeProblem, penShape } from "@/lib/studio/flower-area-shape";
import { AREA_MAX_POINTS, AREA_MIN_WORDS } from "@/lib/design-document/flower-area";
import { boundsOf, deckBox, snapDeck } from "@/lib/studio/deck-move";
import { sameDeckRef, type DeckRef } from "./stage-fill-panel";
import type { StageDeck, StageHole } from "@/lib/design-document/stage";
import { cornerCarpeted, flightCarpeted, surfaceIsCarpet } from "@/lib/design-document/stair-carpet";
import { STAGE_SETTLE_MS, useSettled } from "./use-settled";
import { constrainNext, cornerAngle, DRAW_ANGLE_STEP_DEG, ellipseArea, firstSideAngles, halfRoundArea, laterSideAngles, moveVertex, pushSide, removeVertex, selfIntersects, setCornerAngle, setSideLength, splitSide, squareUp, typedSideLength, wallFrameDeg, type AreaShape, type DrawAngles } from "@/lib/studio/stage-draw";
import {
  benchInRoom,
  edgeGaps,
  edgeItemShape,
  edgeItemStrokes,
  stageCorners,
  layStage,
  plainRect,
  reframeStage,
  stageBox,
  stageDeckTypes,
  stageRect,
  stageIsRound,
  stageShapeOf,
  toRoom,
  toStageFrame,
  stageSides,
  WALL_HUG_MM,
  type EdgeRun,
  type StagePlacement,
} from "@/lib/design-document/stage";
import { inkClassOn, isStageRow, STAGE_TONE, stageToneOf } from "@/lib/studio/stage-tone";
import { joinBenches, joinedItemsByStage, stageEdgeMembers, type AcrossCorner, type EdgeRunMember, type JoinedRun } from "@/lib/design-document/edge-runs";
import type { StageBuild, StageStair } from "@/lib/design-document/types";
import { signedArea } from "@/lib/studio/stage-fill";
import { MIRROR_TRANSFORM, uprightTransform } from "@/lib/design-document/mirror";
import { polysBox, type ClearanceIssue, type ClearanceSubject } from "@/lib/studio/proximity";
import { itemGeometry } from "./plan-geometry";
import { constrainAngleDeg, snapTurned, type BoxShape, type FlushExtent, type SnapBox } from "@/lib/studio/snap";
import type { AlignGuide } from "@/lib/studio/align";
import { carriedItem, carriedOf, type CarriedItem } from "@/lib/studio/drag-payload";
import type { Product } from "@/lib/catalog/types";
import { ZoneRegions, StructureFeatures, StructureDoors } from "@/components/venue-plan";
import { arrangedStructure } from "@/lib/design-document/features";
import { floorStack, type StackKind } from "@/lib/design-document/stacking";
import { targetUnder, wallRuns } from "@/lib/studio/hang";
import { hangCentreOf, hangPointOf, hangTargetsCache, overKeyOf, positionHungAt } from "./hang-targets";
import { HangAxes, HangTies, type HangAxisGuide } from "./hang-ties";
import { areaRefusal, closeAlong, closeJoined, closeTargetsAt, flatCurved, landingOrder, lockOnto, reachesJoin, snapJoin, startTarget, tidyOutline, type JoinRef, type JoinTarget, type TargetHit } from "@/lib/studio/joins";
import { sketchJoinTargets, stageTarget } from "@/lib/studio/sketch-joins";
import { namedRoomTargets } from "@/lib/venues/join-targets";
import { ShowJoin } from "@/components/join-marker";

/** What the area pen draws, as its messages name it. */
export type AreaSubject = "stage" | "rug" | "area" | "clear";
const AREA_WORDS: Record<AreaSubject, { the: string; she: string; around: string }> = {
  stage: { the: "הבמה", she: "ת", around: "לבמה" },
  rug: { the: "השטיח", she: "", around: "לשטיח" },
  area: { the: "אזור הפרחים", she: "", around: "לאזור הפרחים" },
  clear: { the: "השטח", she: "", around: "לשטח" },
};
const AREA_TOO_SMALL = `האזור קטן מדי לפרחים: צריך לפחות ${AREA_MIN_WORDS}.`;
const AREA_TOO_BIG = `האזור גדול מדי: אזור פרחים אחד הוא עד ${AREA_MAX_WORDS} לכל כיוון, ועד ${AREA_MAX_POINTS} פינות.`;
/** Where the corners tool's next click lands, and the join point it lands on (lib/studio/joins.ts,
 *  EVE-66, EVE-155) — with the drawing's start as a ref on that same room when it lands on the room
 *  the drawing started on. */
type AreaLanding = { p: Point; hit: TargetHit | null; start?: JoinRef };
const roundAll = (pts: readonly Point[]) => pts.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }));
/** The pill under the pointer while it is on a room's wall (EVE-66 D7). */

// The studio's design surface — the app's one canvas (components/plan-canvas.tsx) with the design
// document drawn into its layers.
//
// It owns the viewport, grid, pan/zoom, fit and the wall graph itself; this file supplies the venue
// plan underneath (the same ZoneRegions / StructureFeatures / StructureDoors the hall editor uses,
// so the two screens cannot drift into drawing the same property two different ways) and the
// tables and placements on top.
//
// THE WALLS ARE NOT EDITABLE HERE. Walls, corners, doors and zones are a property of the PROPERTY,
// drawn once at /halls — an event is designed inside them, never by moving them. That is enforced by
// omission rather than by a flag: the canvas only draws corner handles and takes wall clicks when
// given onMoveGraphNode/onSelectGraph, and the zone layer is only interactive when given onSelect.
// None of those are passed.
//
// ITS FURNITURE IS. A venue FEATURE — the bar, a staging deck, a marquee — can be dragged and turned
// here, and the one thing that makes that safe is that it does not write to the venue. The document
// stores an offset for this event only (lib/design-document/features.ts), so the same bar stands
// against the far wall for a wedding and in the middle of the room for a launch, neither event
// disturbs the other, and a property re-surveyed at /halls carries both arrangements with it. The
// pool moves too — it is the designer's judgement, not ours, and putting it back is one button.
//
// WHAT THIS SURFACE CAN DO THAT IT COULD NOT: select several things at once (shift-click, or a
// rubber-band across the room), drag the lot by one delta, and align a dragged item to the walls
// and to the other items with the same accent guide lines the hall editor draws. Those were never
// deliberate omissions — they live in PlanCanvas for the things PlanCanvas itself draws, and
// everything on THIS screen is host-drawn, so each one had to be met on this side of the seam.
// Passing onMarquee is also what settles the pan gesture: a canvas with a rubber-band pans on Space
// (or the middle button) and rubber-bands on a plain drag, which is the one this screen wanted.
/** The three kinds of thing on this surface that can be picked up. `feature` is the venue's own —
 *  see the note at the top of this file about what moving one does and does not mean. */
// ── Per-item caches ────────────────────────────────────────────────────────────────────────────
//
// A drag writes the document every frame, and the document is what every derived list below is
// memoised on — so each frame used to lay out every table's dressing, seat every table's chairs and
// outline every item again, for one table that moved. These remember the answer PER ITEM, keyed on
// the item object itself (a reducer copies only what changed, so an untouched table keeps its
// identity across the frame) and on the catalog's version (the same table seats differently once
// its row has loaded).

const EMPTY_CHIPS: Placement[] = [];
const EMPTY_PLACEMENTS: Placement[] = [];
const sameItems = <T,>(a: readonly T[], b: readonly T[]) => a === b || (a.length === b.length && a.every((x, i) => x === b[i]));
/** A spread's area on the plan (EVE-210): its outline, faint and dashed, set in the room by its frame. */
function SpreadAreaLine({ area }: { area: SpreadArea }) {
  const { position, rotation, mirrored } = area.frame;
  return (
    <g transform={`translate(${position.x} ${position.y}) rotate(${rotation})${mirrored ? " scale(-1 1)" : ""}`} pointerEvents="none" data-spread-area={area.edgeMm}>
      {area.outlines.map((o, i) => (
        <OutlinePath key={i} outline={o.outline} edgeCurves={o.edgeCurves} fill="none" stroke="var(--color-accent)" strokeWidth={1.25} strokeDasharray="6 5" opacity={0.7} vectorEffect="non-scaling-stroke" />
      ))}
    </g>
  );
}

/** The spreads' epoch (footprint-shape.tsx releaseSpreads): it moves on when a drag that drew a HELD
 *  spread has ended — the canvas draws again then, with every spread as it now is. A release is a
 *  pointer let go (or a key up, or the window left), read once the gesture's own handlers have run;
 *  and after any render, for a gesture ended some other way. */
function useSpreadRelease(): number {
  useEffect(() => {
    const later = () => window.setTimeout(releaseSpreads, 0);
    const ends = ["pointerup", "pointercancel", "keyup", "blur"] as const;
    for (const e of ends) window.addEventListener(e, later);
    return () => {
      for (const e of ends) window.removeEventListener(e, later);
    };
  }, []);
  useEffect(() => {
    releaseSpreads();
  });
  return useSyncExternalStore(subscribeSpreadEpoch, spreadEpoch, spreadEpoch);
}

// A LOOSE banquette as an edge item of the room (EVE-67 D6), remembered per placement object like the
// rest: a drag frame of something else re-lays no banquette. Null for anything that is not a plain
// strip on the floor.
const looseCache = new WeakMap<Placement, { version: number; member: EdgeRunMember | null }>();
function cachedLooseBench(p: Placement): EdgeRunMember | null {
  if (p.stage || p.perch || p.tableId || p.layer !== "floor") return null;
  const hit = looseCache.get(p);
  if (hit && hit.version === catalogVersion) return hit.member;
  const lay = standaloneBench(p, benchOf);
  const member = lay && !lay.shaped && lay.widthMm > 0 && lay.depthMm > 0 ? looseBenchMember(p, lay) : null;
  looseCache.set(p, { version: catalogVersion, member });
  return member;
}
// What a set of members join to, remembered while the members (cached objects) stay the same — so a
// pan, or a drag of an unrelated thing, joins nothing again. One memo per canvas (`joinMemos`).
interface BenchJoins {
  runs: JoinedRun[];
  corners: AcrossCorner[];
  /** The banquettes the joins were made of, by placement id (loose ones) — what a drawing of them needs. */
  ids: string[];
}
const NO_JOINS: BenchJoins = { runs: [], corners: [], ids: [] };
function joinsMemo(loose: boolean): (members: EdgeRunMember[]) => BenchJoins {
  let last: EdgeRunMember[] | null = null;
  let out = NO_JOINS;
  return (members) => {
    if (last && sameItems(last, members)) return out;
    last = members;
    const { runs, corners } = joinBenches(members, loose);
    if (runs.length === 0 && corners.length === 0) return (out = NO_JOINS);
    out = { runs, corners, ids: loose ? [...new Set([...runs.flatMap((r) => r.members), ...corners.flatMap((c) => c.members)].map((m) => m.stageId))] : [] };
    return out;
  };
}
// A table's ring AND the chair it is laid in, remembered together per table object: the chair look
// is one object for as long as the ring is, so the memo'd SeatRing it is handed holds.
const seatsCache = new WeakMap<DesignTable, { version: number; seats: Seat[]; look: ChairLook }>();
function cachedRing(t: DesignTable): { seats: Seat[]; look: ChairLook } {
  const hit = seatsCache.get(t);
  if (hit && hit.version === catalogVersion) return hit;
  const entry = { version: catalogVersion, seats: tableSeats(t), look: chairLookOf(t) };
  seatsCache.set(t, entry);
  return entry;
}
const cachedSeats = (t: DesignTable): Seat[] => cachedRing(t).seats;
// A lone table's PLACES for its setting (EVE-132), carried into the room — remembered per table
// object like its ring, so a drag frame re-lays only the table it moved.
const settingFramesCache = new WeakMap<DesignTable, { version: number; frames: SeatFrame[] }>();
function cachedSettingFrames(t: DesignTable): SeatFrame[] {
  const hit = settingFramesCache.get(t);
  if (hit && hit.version === catalogVersion) return hit.frames;
  const frames = framesInRoom(ringFrames(tableFootprint(t), cachedSeats(t)), t);
  settingFramesCache.set(t, { version: catalogVersion, frames });
  return frames;
}
// A setting's distinct looks (EVE-147), remembered per setting object: the canvas's ONE <defs> is the
// union of these, so a drag frame merges a few small maps instead of re-deriving every piece.
const settingLooksCache = new WeakMap<PlaceSetting, { version: number; looks: Map<string, PieceLookSpec> }>();
function cachedSettingLooks(s: PlaceSetting): Map<string, PieceLookSpec> {
  const hit = settingLooksCache.get(s);
  if (hit && hit.version === catalogVersion) return hit.looks;
  const looks = settingLookUnion([s], (v) => resolve(v));
  settingLooksCache.set(s, { version: catalogVersion, looks });
  return looks;
}
// A block's ONE cloth (blockClothOf, EVE-131), remembered under its first member: re-derived only when
// one of its tables or covers is a new object, so a drag frame re-drapes the block it moved and the
// memo'd BlockClothNode of every other block skips the frame.
const clothCache = new WeakMap<DesignTable, { version: number; members: DesignTable[]; covers: (Placement | undefined)[]; view: BlockClothView | null }>();
function cachedBlockCloth(members: DesignTable[], coverOf: (tableId: string) => Placement | undefined, block: BlockFrame | null): BlockClothView | null {
  const first = members[0];
  if (!first) return null;
  const covers = members.map((m) => coverOf(m.id));
  const hit = clothCache.get(first);
  if (hit && hit.version === catalogVersion && sameItems(hit.members, members) && sameItems(hit.covers, covers)) return hit.view;
  const view = blockClothOf(members, coverOf, block);
  clothCache.set(first, { version: catalogVersion, members, covers, view });
  return view;
}
// A block's place setting on the plan (EVE-132): its ring in the room, laid again only when one of
// its tables, its seats, its chair or the catalog changed (lib/studio/setting-draw.ts).
const blockSettingView = blockSettingCache<ChairLook | undefined>((members, seats, chair) => {
  const block = tableBlock(members);
  return block ? framesInRoom(ringFrames(block.footprint, blockSeats(block, seats, chair)), { position: block.centre, rotation: block.rotation }) : [];
});
/** The chair a block's ring is laid in — its first member's, as the frame is — remembered per member. */
const blockChair = (first: DesignTable | undefined): ChairLook | undefined => (first ? cachedRing(first).look : undefined);
/** The room a lone table and its chairs take up together, in the room (lib/studio/seat-ring.ts) —
 *  remembered per table object like its seats, so a drag frame re-derives only the table it moved. */
type HoldBox = ReturnType<typeof ringInRoom>;
const holdCache = new WeakMap<DesignTable, { version: number; hold: HoldBox }>();
function cachedHold(t: DesignTable): HoldBox {
  const hit = holdCache.get(t);
  if (hit && hit.version === catalogVersion) return hit.hold;
  const hold = holdOfTable(t, cachedSeats(t));
  holdCache.set(t, { version: catalogVersion, hold });
  return hold;
}
/** …and a BLOCK's, off the ring its group's chairs make (remembered per seats array). */
const blockHoldCache = new WeakMap<readonly Seat[], HoldBox>();
function blockHold(g: { centre: Point; rotation: number; widthMm: number; depthMm: number }, seats: readonly Seat[], chair?: ChairLook): HoldBox {
  const hit = blockHoldCache.get(seats);
  if (hit) return hit;
  const hold = ringInRoom(seatRing({ widthMm: g.widthMm, depthMm: g.depthMm }, seats, chair), g.centre, g.rotation);
  blockHoldCache.set(seats, hold);
  return hold;
}
/** A hold box as the flush extent of the thing at `centre` (snap.ts FlushExtent). */
const flushAbout = (hold: { x: number; y: number; widthMm: number; depthMm: number }, centre: Point): FlushExtent => ({
  dx: hold.x - centre.x,
  dy: hold.y - centre.y,
  widthMm: hold.widthMm,
  depthMm: hold.depthMm,
});
/** The placement as it faces on its table — the same object back for the same turn, so a memoised
 *  node on a turned table is not handed a fresh copy every frame. */
// Kept per turn: the copies of a scattered spread (EVE-210) are ONE placement drawn at many turns, and
// one slot per placement handed each copy a fresh object every render.
const turnedCache = new WeakMap<Placement, Map<number, Placement>>();
function turned(p: Placement, rotation: number): Placement {
  if (rotation === p.rotation) return p;
  let byTurn = turnedCache.get(p);
  if (!byTurn) turnedCache.set(p, (byTurn = new Map()));
  const hit = byTurn.get(rotation);
  if (hit) return hit;
  const next = { ...p, rotation };
  byTurn.set(rotation, next);
  return next;
}

/** A memo that is only PAID FOR when read: the factory runs on the first call after its deps
 *  changed, never on render. For the tape's outlines of everything on the plan — asked for while
 *  the tape is armed, and not on every frame of a drag that happens to change the document. */
function useLazyMemo<T>(factory: () => T, deps: readonly unknown[]): () => T {
  // The latest factory and deps are published after each commit; the getter reads them when it is
  // called, compares the deps with the ones it last computed for, and recomputes only on a change.
  const latest = useRef({ factory, deps });
  useLayoutEffect(() => {
    latest.current = { factory, deps };
  });
  const cache = useRef<{ deps: readonly unknown[]; value: T } | null>(null);
  return useCallback(() => {
    const { factory: make, deps: now } = latest.current;
    const hit = cache.current;
    if (hit && hit.deps.length === now.length && hit.deps.every((d, i) => Object.is(d, now[i]))) return hit.value;
    const value = make();
    cache.current = { deps: now, value };
    return value;
  }, []);
}

export type SelectionKind = "table" | "placement" | "feature";
export interface SelectionRef {
  kind: SelectionKind;
  id: string;
}
/** What the inspector edits: exactly one thing, or nothing. A selection of six has no fields to
 *  show — see the studio screen, which narrows the list down to this before handing it over. */
export type Selection = SelectionRef | null;

/** What the rotate handle does with a selection of SEVERAL — the one question a single item never
 *  has to answer.
 *
 *   together — the lot swings about the one centre they share. Right for a block: four decks pushed
 *              into one platform are one object and turn like one, corner sweeping round.
 *   each     — every item turns where it stands, about its own centre, by the same angle. Right for
 *              a room of tables: "turn them all a quarter turn" means each of them, not all of them
 *              orbiting the middle of the hall and landing somewhere else entirely.
 *
 *  Both are real gestures and neither is a default the other can be reached from, which is why this
 *  is a choice on screen (the inspector's מה הידית מסובבת) rather than a modifier key nobody finds. */
export type SpinMode = "together" | "each";

const sameRef = (a: SelectionRef, b: SelectionRef) => a.kind === b.kind && a.id === b.id;

export function CanvasStage({
  doc,
  plan,
  selection,
  spreadArea,
  layerVisible,
  spin,
  activeLayer,
  reach,
  focusZoneId,
  onSelect,
  onSelectMany,
  onMoveTable,
  onMovePlacement,
  onMoveFeature,
  onMoveMany,
  onRotateMany,
  onEndDrag,
  nudgeRef,
  alignKeyBox,
  alignGuide,
  onResizePlacement,
  onBowPlacement,
  onOutlinePlacement,
  onPrintPlacement,
  onCornerPlacement,
  onSpanPlacement,
  onRailPlacement,
  settingPieces,
  selectedSettingPiece,
  onDropProduct,
  onScale,
  clearance,
  showClearance,
  onToggleClearance,
  stripExtras,
  onResizeTable,
  drawArea,
  rodDraw,
  clothDraw,
  areaShape = "corners",
  onArea,
  onCancelArea,
  onAreaRefused,
  stageJoin,
  drawWhat = "stage",
  drawPlane = "floor",
  areaRefDeg,
  areaPreview,
  onDeckPick,
  onDeckMove,
  deckMenu,
  onPickFront,
  onAreaReshape,
  areaLengthSnap,
  stageRailings,
  onStageOutline,
  placeGhost,
  areaGhost,
  onPlaceStage,
  armed,
  armedSize,
  onPlaceArmed,
  onDisarm,
  stageWallDistance,
  activeEdgeItem,
  onEdgeItemSelect,
  onEdgeItemMenu,
  onEdgeItemChange,
  onBenchSofa,
  stairPick,
  onPickStair,
  onContextMenu,
  onContextMenuAt,
  onFloorMenu,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  dressingTableId,
  onFocusTable,
  onExitDressing,
  onArrangeDressing,
  onSetEdgeSides,
  onArrangeBlock,
  showTableNumbers = false,
  extraOverlay,
  raised,
  pressOverlay,
}: {
  doc: DesignDocumentContent;
  plan: EventPlan;
  /** Everything selected right now — one item, or a whole group. */
  selection: SelectionRef[];
  layerVisible: Record<Plane, boolean>;
  /** What the rotate handle does with several things at once — see SpinMode. */
  spin: SpinMode;
  /** The layer being worked in, or null for "all of them" — see the note on `isLive` below. */
  activeLayer: Plane | null;
  /** Which placements the pointer may take: a client's canvas, where the studio opened some items and
   *  not others (EVE-212). The rest are drawn as they are and pressed through, the venue's own movable
   *  things with them. Absent = every one, as in the studio. The tables are not asked about. */
  reach?: (placementId: string) => boolean;
  /** The zone the designer asked to be shown (the view cluster's zone chip). Frames it and holds everything
   *  else back; null = the whole event, which is what the surface opens on. */
  focusZoneId: string | null;
  /** A plain click replaces the selection (null clears it); `additive` is shift/ctrl, which toggles. */
  onSelect: (ref: SelectionRef | null, additive: boolean) => void;
  /** A rubber-band drag finished — everything its box touched. `mode` is what the band does with
   *  them (plan-canvas's MarqueeMode): replace the selection, add to it, or toggle each one. */
  onSelectMany: (refs: SelectionRef[], additive: boolean, mode?: MarqueeMode) => void;
  onMoveTable: (id: string, pos: Point) => void;
  onMovePlacement: (id: string, pos: Point) => void;
  /** A venue feature pushed somewhere for THIS event. Absolute world mm, like everything else on
   *  this surface — the screen converts it to the offset the document actually stores, because only
   *  it knows where the property has the thing. */
  onMoveFeature: (id: string, pos: Point) => void;
  /** A whole selection dragged by one shared delta — one action, so one undo step. */
  onMoveMany: (moves: { kind: SelectionKind; id: string; position: Point }[]) => void;
  /** Filled with "step the selection by (dx, dy) mm" — what the PAGE's arrow keys call (studio-screen),
   *  so an arrow moves what is selected wherever the keyboard focus is, not only while one node holds
   *  it. Answers false when nothing selected can move. */
  nudgeRef?: { current: ((dx: number, dy: number) => boolean) | null };
  /** A whole selection turned about one pivot: each member's new centre AND new facing, absolute.
   *  One item turns about itself; several turn about the box they share, which is what makes a
   *  block of tables swing round the room without coming apart. */
  onRotateMany: (turns: { kind: SelectionKind; id: string; position: Point; rotation: number }[]) => void;
  /** The end of a drag, however many frames it took: the host closes its history entry here.
   *  `moved` is what the gesture actually carried (a drag's cargo, a rotate's members), for the
   *  host to settle what now stands on what; absent for a gesture that moved nothing in particular. */
  onEndDrag: (moved?: SelectionRef[]) => void;
  /** The KEY of a multi-selection — what יישור lines the others up with (lib/studio/align.ts) —
   *  as its turned box. Marked on the plan so the designer can see which one stays put. */
  alignKeyBox?: SnapBox | null;
  /** The line the יישור row under the pointer would align to (`alignGuide`), drawn while the row
   *  is aimed at — so "לימין" shows which right before it moves anything. */
  alignGuide?: AlignGuide | null;
  /** A carpet stretched by its corner: the new size, and the centre it moved to (the opposite
   *  corner stays put, which is what dragging one corner means). */
  onResizePlacement: (id: string, sizeMm: { widthMm: number; depthMm: number }, position: Point) => void;
  /** A rug's side pulled out or pushed in by its middle (null = all straight again). Absent on a host
   *  that only looks, which draws the curves but offers no handles. */
  onBowPlacement?: (id: string, bows: RugBows | null) => void;
  /** A rug's corner rounded by its grip; null squares them all. */
  onCornerPlacement?: (id: string, corners: RugCorners | null) => void;
  /** A FREE rug's side bent by its middle grip (EVE-127): the whole outline, in the rug's frame about
   *  `position` (the centre the gesture began at) turned `rotation`. */
  onOutlinePlacement?: (id: string, shape: { outline: Point[]; edgeCurves: (EdgeCurve | null)[]; holes?: Point[][] }, position: Point, rotation: number) => void;
  /** A rug's print dragged by its centre grip (EVE-129, lib/studio/rug-print.ts). */
  onPrintPlacement?: (id: string, print: RugPrint) => void;
  /** A drape's run along its wall, after dragging one of its ends. */
  onSpanPlacement: (id: string, span: WallSpan) => void;
  /** A drape's RAIL after dragging one of its grips (lib/studio/rail.ts) — a wall's or a side's
   *  stretch, a rod's post. Absent = a host that only knows walls: a wall rail goes to
   *  onSpanPlacement, any other is not offered grips. */
  onRailPlacement?: (id: string, rail: Rail) => void;
  /** A place setting's pieces on the sketch (EVE-132): a press picks the piece (and its table), a
   *  drag writes the whole setting to every table of the unit each frame (one undo entry, closed by
   *  `end`). Absent = settings are drawn but take no pointer (the hall pass, the meeting). */
  settingPieces?: {
    press: (tableId: string, pieceId: string, place: number) => void;
    drag: (tableIds: string[], setting: PlaceSetting) => void;
    end: () => void;
  };
  /** The piece selected on the sketch — drawn in accent at every seat of its table. */
  selectedSettingPiece?: { tableId: string; pieceId: string } | null;
  onDropProduct: (productId: string, x: number, y: number) => void;
  /** The current zoom, in world mm per screen pixel. Reported up so the catalog rail can draw the
   *  thing being dragged at the size it will actually land — see catalog-rail.tsx. */
  onScale?: (mmPerPx: number) => void;
  /** The safety-distance picture (Product.clearanceMm), worked out by the screen — which also hands
   *  the breaches to the inspector, so the two are one computation rather than two that could drift. */
  clearance: { subjects: ClearanceSubject[]; issues: ClearanceIssue[] };
  /** Whether the halos are drawn. Breaches are drawn whatever this says: a warning the designer can
   *  switch off by switching off the view it lives in is not a warning. */
  showClearance: boolean;
  onToggleClearance: () => void;
  /** The host's own view controls at the strip's end, after a hairline — the studio's 3D toggle. */
  stripExtras?: ReactNode;
  /** A resizable table stretched by a handle: its new size, and the centre that keeps the edge
   *  opposite the handle where it was. */
  onResizeTable: (id: string, sizeMm: { widthMm: number; depthMm: number }, position: Point) => void;
  /** Drawing the area: every click on the plan is a corner, whatever is under it. */
  drawArea: boolean;
  /** Drawing a drape's free-standing ROD ("וילון על מוט", components/rod-draw-pane.tsx): every click
   *  a post, Enter or a double-click ends it. Absent = not drawing one. */
  /** `maxPoints` ends the drawing at that many clicks — an LED strip's free run is two. */
  /** `drag`: a press-drag lays a straight line (the rod tool); `id` re-mounts the pane for the next rod. */
  rodDraw?: { onFinish: (points: Point[], keep?: boolean) => void; onCancel: () => void; maxPoints?: number; drag?: boolean; id?: number };
  /** Drawing a SAIL's ties (snapped to walls and corners), a ceiling drape's RUN (two clicks) or a
   *  CANOPY's area (closed) — the rod tool's pane with its options (lib/studio/ceiling-cloth.ts).
   *  `id` re-mounts the pane for a new drawing; `start` is the drop that began it. */
  /** `star`: a star tent drawn again — its first point is its centre, caught by a chandelier. */
  clothDraw?: { id: number; kind: "sail" | "run" | "canopy"; star?: boolean; start?: Point; onFinish: (points: Point[], keep?: boolean) => void; onCancel: () => void };
  /** …or, for a round stage, a centre and a size (a disc), a box (an oval), or a chord and a side (a
   *  half-round). Absent = corners. */
  areaShape?: AreaShape;
  /** The area drawn — with the corners a curve runs through, when it was drawn round — and, when
   *  it closed along another stage (`stageJoin`), which one. */
  onArea: (polygon: Point[], smooth?: number[], joined?: { stageId: string }) => void;
  /** A NEW stage's drawing may close along another stage of the sketch (connected drawings §2–§3,
   *  EVE-205), every one but `except` (the stage being reshaped). Absent: along the rooms only. */
  stageJoin?: { except?: string };
  onCancelArea: () => void;
  /** An outline that could not be a stage (it crosses itself) — the screen says so. */
  onAreaRefused?: (message: string) => void;
  /** What the area pen is drawing — a stage (the fill, a level) or a rug's free shape (EVE-127) — for
   *  the words of its refusals. Absent = a stage. */
  drawWhat?: AreaSubject;
  /** The plane the area pen works in: a ceiling flower area is drawn with the ceiling lit. */
  drawPlane?: Placement["layer"];
  /** The angle the area tool squares its sides to — a level is square to its stage. Absent = square
   *  to the wall nearest the first corner (a stage along an angled wall is square to THAT wall). */
  areaRefDeg?: number;
  /** The drawn area and the decks it would get — a preview, drawn over everything, taking no clicks.
   *  `curved`: a round area, whose dozens of chords are no sides to label. */
  areaPreview: {
    polygon: Point[];
    front: number;
    /** The decks as laid, in the room — a piece (put by hand, or whole) says which (StageDeck.piece). */
    decks: StageDeck[];
    missing?: MissingPiece[];
    curved?: boolean;
    /** The decks are a step behind the outline (laid once it settles): drawn dimmed. */
    stale?: boolean;
    /** The stage's own frame in the room — what a dragged deck is snapped in (lib/studio/deck-move.ts). */
    frame: { position: Point; rotation: number };
    /** The spots left bare on purpose (StagePiece.hole), in the room; and which deck or hole is picked. */
    holes?: StageHole[];
    picked?: DeckRef;
  } | null;
  /** A deck of the preview clicked (picked for the bar's "פלטה" chip) or dragged to a new centre
   *  in the room; and the rows of its right-click menu. Absent = the decks are a picture. */
  onDeckPick?: (ref: DeckRef | null) => void;
  onDeckMove?: (ref: DeckRef, centre: Point) => void;
  deckMenu?: (ref: DeckRef) => ContextMenuItem[];
  /** A click on one of the preview's edges: that edge is the stage's front now. */
  onPickFront: (edge: number) => void;
  /** The preview's outline re-shaped by its grips (corners dragged, sides pushed, split, removed). */
  onAreaReshape?: (polygon: Point[], front: number) => void;
  /** What lengths the decks being drawn with build exactly — drawn sides are pulled to them. */
  areaLengthSnap?: LengthSnap;
  /** Where each stage needs a railing (the studio's rule, lib/design-document/stage.ts), by
   *  placement id — drawn on the stage while the rule is on. */
  stageRailings?: Record<string, EdgeRun[]>;
  /** A stage re-shaped by the grips on its sides: its new build and where it now stands. */
  onStageOutline?: (id: string, stage: StageBuild, position: Point) => void;
  /** Placing a saved stage: its outline (in its own frame) follows the pointer; a click puts it down. */
  placeGhost?: Point[] | null;
  /** A drawn flower area waiting for its first mix (EVE-211): its outline in the room, a picture only. */
  areaGhost?: Point[] | null;
  /** The catalog item armed on the rail (click-to-place): it follows the pointer, at true scale,
   *  and every click on the plan puts one down where it shows. */
  armed?: Product | null;
  /** The size the armed item lands at when it is not its catalog's — a chair armed as a BLOCK OF
   *  ROWS (the rail's "שורות כיסאות"), whose ghost and snapping are the block's. */
  armedSize?: { widthMm: number; depthMm: number } | null;
  /** A click with an item armed — the point already snapped and cleared exactly as a drop's is.
   *  `keep` is Shift: stay armed even for an item that lets go after one (placesOnce). */
  onPlaceArmed?: (at: Point, keep: boolean) => void;
  /** Right-click while armed: put the item down without placing it. */
  onDisarm?: () => void;
  /** How far a point is from a wall or another stage, for one stage — what "open edge" means. */
  stageWallDistance?: (stageId: string) => (p: Point) => number;
  onPlaceStage?: (at: Point) => void;
  /** The stairs / banquette / barrier being edited on the selected stage. */
  activeEdgeItem?: string | null;
  onEdgeItemSelect?: (stageId: string, itemId: string | null) => void;
  /** The right-click menu of ONE stair / banquette / barrier on the selected stage (QA EI-4): its
   *  own copy, duplicate and delete — the stage's menu would act on the whole stage. */
  onEdgeItemMenu?: (stageId: string, itemId: string) => ContextMenuItem[];
  /** An edge item slid along its side or resized by its grips. */
  /** `from`: the stage's items when the gesture began — a resize trims its neighbours against them
   *  (shareSide); a slide passes nothing and trims nothing. */
  onEdgeItemChange?: (stageId: string, item: StageStair, from?: StageStair[], alone?: boolean) => void;
  /** A standalone banquette's sofa slid along it (BenchSide.offsetMm, §2.1) — every frame of the drag;
   *  the release ends it through onEndDrag. */
  onBenchSofa?: (placementId: string, side: "back" | "front", offsetMm: number) => void;
  /** Placing a flight of stairs: the sides it may stand against, in room coordinates. A click on one
   *  reports which side and how far along it. */
  stairPick?: { level?: string; edge: number; a: Point; b: Point }[] | null;
  onPickStair?: (level: string | undefined, edge: number, t: number) => void;
  /** The right-click menu for a set of things: the thing under the pointer (selected first, when
   *  it was not), or the whole selection when it was one of them or the click landed on floor. */
  onContextMenu?: (refs: SelectionRef[]) => ContextMenuItem[];
  /** Rows about WHERE the right-click landed, whatever is selected — a venue surface takes no click
   *  in the sketch, so "a carpet on this lawn" is only reachable through the point (lib/studio/
   *  cover.ts). Put before the selection's rows; the menu opens on bare floor too when it has any. */
  onContextMenuAt?: (point: Point, refs: SelectionRef[]) => ContextMenuItem[];
  /** Rows for a right-click that landed on nothing of the sketch's own — bare floor, a venue surface
   *  — whatever is selected: the document's verbs (paste). Put first; the menu opens with nothing
   *  selected too when it has any. */
  onFloorMenu?: (point: Point) => ContextMenuItem[];
  /** The history, on the canvas strip's own undo/redo pair (PlanCanvas draws it only when both
   *  handlers are given). The keyboard's Ctrl+Z / Ctrl+Y are the host's, as before. */
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  /** The table being dressed (its focus mode): framed, the room held back behind a scrim, and the
   *  items on it free to be dragged about its top. Null = the whole plan, as usual. A table in a
   *  GROUP brings the whole block with it — framed as the one table the block is, every member and
   *  its items in front of the scrim and in hand — and this id names the member the bar's arrange
   *  actions are about (its centre lines are the ones drawn). */
  dressingTableId?: string | null;
  /** The one item whose spread's AREA is drawn (EVE-210): the item selected on a table, and the edge
   *  typed in "פיזור" while it is open — else the edge its spread has. */
  spreadArea?: { placementId: string; edgeMm?: number } | null;
  /** A double-click on a table (or on an item on it): dress THAT table. */
  onFocusTable?: (tableId: string) => void;
  /** A click on the room around the table being dressed — back to the plan. */
  onExitDressing?: () => void;
  /** Items dragged on the table being dressed: where every item on it now stands, in the table's own
   *  frame — one frame of a gesture, closed by onEndDrag. */
  onArrangeDressing?: (tableId: string, positions: { id: string; position: Point; turn?: number }[]) => void;
  /** A קאנט's sides picked on the plan — sides of its RUN (kantRunIn: its table's, or its block's
   *  outline's, EVE-160); undefined = every side — one undo entry. */
  onSetEdgeSides?: (placementId: string, sides: number[] | undefined) => void;
  /** The same over a BLOCK being dressed — each item on the table of the block it now stands on. */
  onArrangeBlock?: (positions: { id: string; tableId: string; position: Point; turn?: number }[]) => void;
  /** Write each table's number and its `seated/seats` on it (a block's once, on the block) — the
   *  hall pass and the full studio. The design pass draws the room clean: one switch for both lines. */
  showTableNumbers?: boolean;
  /** Drawn over the plan, in world mm, above everything this stage draws and taking no pointer —
   *  the delta of a client's proposal (components/sketch-delta.tsx), for its two hosts. */
  extraOverlay?: (ctx: CanvasLayerContext) => ReactNode;
  /** What is drawn over the rest of the floor whatever its place in the stack (`table:<id>`,
   *  `placement:<id>`): in the review, the things a client changed. Nothing is restacked. */
  raised?: readonly string[];
  /** Drawn LAST, over the tables themselves, and pressed instead of them: the seating plan's drop targets
   *  (components/seating/seat-plan.tsx, EVE-213). For a read-only host. */
  pressOverlay?: (ctx: CanvasLayerContext) => ReactNode;
}) {
  // THE PLANES FOLLOW THE HAND. With no plane chosen (the end panel's list), the one being worked in is read
  // off the gesture: dragging a table (or a stage, a rug — anything standing on the floor) holds
  // back the ceiling and what is laid on tables; carrying a centrepiece holds back the floor and the
  // ceiling, since only a table can take it; placing a chandelier holds back everything below it;
  // drawing a stage, placing stairs or a saved stage are floor work. The planes that cannot be the
  // gesture's target dim and stop taking the pointer, exactly as choosing one in the list does —
  // and come back the moment the pointer lifts. A plane chosen in the list still wins: that is
  // the designer saying so, this is the canvas guessing well.
  const [gesturePlane, setGesturePlane] = useState<Plane | null>(null);
  /** What a drag is carrying, keyed `kind:id` — PAINTED LAST in the floor pass, over everything it
   *  crosses, whatever its own place in the stack, so a table carried across a stage stays in sight
   *  all the way. Its real place is settled when it lands (the host's autoStack). State rather than
   *  the ref below, because the paint order is read during render. */
  const [lifted, setLifted] = useState<string[]>([]);
  const autoPlane: Plane | null = gesturePlane ?? (armed ? armed.layer : drawArea ? drawPlane : stairPick || placeGhost ? "floor" : null);
  const relevant = (p: Plane): readonly Plane[] => (p === "ceiling" ? ["ceiling"] : p === "table" ? ["tables", "table"] : ["tables", "floor"]);
  const livePlanes = activeLayer !== null ? [activeLayer] : autoPlane ? relevant(autoPlane) : null;
  /** Is this plane accepting the pointer? With nothing chosen and no gesture under way every
   *  visible one is, which is how this canvas has always behaved. */
  const isLive = (l: Plane) => livePlanes === null || livePlanes.includes(l);
  /** Which plane a thing is worked in — what a drag of it sets `gesturePlane` to. */
  const planeOf = (ref: SelectionRef): Plane => {
    if (ref.kind === "table") return "tables";
    if (ref.kind === "feature") return "floor";
    const p = doc.placements.find((x) => x.id === ref.id);
    return p?.layer ?? "floor";
  };
  /** What a plane's <g> wears when it is visible but not the one being worked in. */
  const layerAttrs = (l: Plane) =>
    isLive(l) ? undefined : { opacity: 0.35, style: { pointerEvents: "none" as const } };
  /** …and what one item's wears: drawn as it is, but out of reach. */
  const itemAttrs = (l: Plane, id: string) => layerAttrs(l) ?? (reach && !reach(id) ? { style: { pointerEvents: "none" as const } } : undefined);

  // Frame the event's zones — or the one zone the eye picked — and only once there is something to
  // frame: the plan resolves from the server after mount, so framing on the first render would
  // spend the move on an empty box and leave the event off-screen.
  //
  // Keyed on the BOX, not on a "have I framed yet" flag. The box is a pure function of the event,
  // the zones it occupies and the zone being focused, so it changes exactly when the answer to
  // "what am I looking at" changes — another event opened from the sidebar, the designer editing
  // which zones this one occupies, or the eye pointed at the חופה. It does NOT change while
  // drawing, so the designer's own panning is still never yanked back mid-work.
  //
  // The first framing CUTS and every later one TRAVELS (CanvasFocus.immediate): opening a stage is
  // not a journey from a default frame nobody asked to see, but being moved from the חופה to the
  // hall is a journey, and the travel is what says so.
  const [focus, setFocus] = useState<CanvasFocus | null>(null);
  const framedBox = useRef<string | null>(null);
  const nonce = useRef(0);
  const focused = focusZoneId ? plan.all.find((r) => r.zone.id === focusZoneId) : undefined;
  const box = focused && focused.boundary.length >= 3 ? zoneBounds(focused) : plan.bounds;
  const { minX, minY, maxX, maxY, widthMm, heightMm } = box;
  useEffect(() => {
    // widthMm OR heightMm: a zone drawn as a narrow strip is degenerate on one axis and still a real
    // place to be taken to.
    if (!widthMm && !heightMm) return;
    const key = `${minX},${minY},${maxX},${maxY}`;
    if (framedBox.current === key) return;
    const first = framedBox.current === null;
    framedBox.current = key;
    nonce.current += 1;
    setFocus({ minX, minY, maxX, maxY, nonce: nonce.current, immediate: first });
  }, [minX, minY, maxX, maxY, widthMm, heightMm]);

  // Dressing a table: travel in close enough that the table fills the view with its chairs round
  // it, and back out to the event when it is let go — the same two moves a designer makes by hand,
  // made for them, so a candlestick 25cm across is something the pointer can actually take hold of.
  const dressingTable = dressingTableId ? doc.tables.find((t) => t.id === dressingTableId) : undefined;
  // A grouped table is dressed AS ITS BLOCK: two tables pushed together for a head table are one
  // table to the designer, and opening one half of it alone — the other half and the block's chairs
  // gone behind the scrim — was opening a table nobody sits at.
  const dressingGroupId = dressingTable?.groupId;
  const dressingMembers = useMemo(
    () => (!dressingTable ? [] : dressingGroupId ? doc.tables.filter((t) => t.groupId === dressingGroupId) : [dressingTable]),
    [doc.tables, dressingTable, dressingGroupId],
  );
  const dressingIds = useMemo(() => new Set(dressingMembers.map((t) => t.id)), [dressingMembers]);
  // What is framed: the block, not the member — so picking another member of it to arrange does not
  // fly the view across to it.
  const dressingFrame = dressingTable ? (dressingGroupId ? `group:${dressingGroupId}` : `table:${dressingTable.id}`) : null;
  const wasDressing = useRef(false);
  useEffect(() => {
    if (!dressingTable) {
      if (!wasDressing.current) return;
      wasDressing.current = false;
      if (!widthMm && !heightMm) return;
      nonce.current += 1;
      setFocus({ minX, minY, maxX, maxY, nonce: nonce.current });
      return;
    }
    wasDressing.current = true;
    const blk = dressingGroupId ? tableBlock(dressingMembers) : null;
    const b = blk ?? tableBox(dressingTable);
    const at = blk ? blk.centre : dressingTable.position;
    const reach = Math.max(b.widthMm, b.depthMm) / 2 + 900; // the chairs, and a little room round them
    nonce.current += 1;
    setFocus({ minX: at.x - reach, minY: at.y - reach, maxX: at.x + reach, maxY: at.y + reach, nonce: nonce.current });
    // Only when what is being dressed changes — not every time the document does, or every drag on
    // the table would re-frame it under the pointer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dressingFrame]);

  // The property as THIS event has arranged it. Every reference to the venue's geometry below goes
  // through this rather than through plan.structure, so a bar the designer pushed across the room is
  // drawn where they put it — and a drape still measures itself against the WALL, which nothing here
  // can move. Identity-stable when the event arranged nothing, which is most events.
  const structure = useMemo(() => arrangedStructure(plan.structure, doc), [plan.structure, doc]);
  // What a drape's rail is read against (lib/studio/rail.ts): the property's walls, and a side rail's
  // thing — a hired stage or backdrop of this document, else the venue's feature as arranged here.
  const railCtx = useMemo(() => sketchRailContext(doc, plan.structure, structure, (v) => resolve(v)?.product, plan.all), [doc, plan.structure, plan.all, structure]);
  // What a sail's ties are snapped against while one is dragged or drawn (./ceiling-cloth-node.tsx):
  // stable, read at the moment of the gesture.
  const clothTies = useClothTies(doc, plan.structure, structure);

  // Three bands rather than two, once the eye is pointed somewhere: the zone being worked in, the
  // event's other zones, and the property around them. Held back by opacity, never hidden — placing
  // just outside a zone stays possible, and the designer still needs to see what the חופה opens on.
  // Identity-stable lists, so the memoised ZoneRegions drawing each band skips a render that only
  // moved a table.
  const { focusedZones, eventZones, otherZones } = useMemo(
    () => ({
      focusedZones: focused ? [focused] : [],
      eventZones: plan.zones.filter((r) => r.zone.id !== focusZoneId),
      otherZones: plan.all.filter((r) => r.zone.id !== focusZoneId && !plan.zones.some((z) => z.zone.id === r.zone.id)),
    }),
    [plan, focused, focusZoneId],
  );

  // Sort the placements by what they ARE before drawing any of them: a drape hangs on a wall, a
  // cloth is a table's surface, a carpet is a rectangle on the floor, and everything else is an
  // object standing somewhere. Which is which comes from the product's category (CategoryDef
  // anchor/sizing, lifted onto the resolver), never from guessing at whichever fields are set.
  const sorted = useMemo(() => {
    const drapes: Placement[] = [];
    const carpets: Placement[] = [];
    const items: Placement[] = [];
    const ceiling: Placement[] = [];
    const coverByTable = new Map<string, Placement>();
    const chipsByTable = new Map<string, Placement[]>();
    const perched: Placement[] = [];

    for (const p of doc.placements) {
      const r = resolve(p.variantId);
      if (p.perch) {
        perched.push(p);
      } else if (r?.anchor === "wall") {
        drapes.push(p);
      } else if (p.layer === "table" && p.tableId) {
        if (r?.anchor === "table") coverByTable.set(p.tableId, p);
        else chipsByTable.set(p.tableId, [...(chipsByTable.get(p.tableId) ?? []), p]);
      } else if (p.layer === "ceiling") {
        ceiling.push(p);
      } else if (r?.sizing === "stretch") {
        carpets.push(p);
      } else {
        items.push(p);
      }
    }
    // These buckets say what a thing IS. They no longer say what order it is drawn in — that is one
    // stack over the whole floor now (see `stack` below and lib/design-document/stacking.ts).
    return { drapes, carpets, items, ceiling, coverByTable, chipsByTable, perched };
  }, [doc.placements]);

  /** Where each design item on a banquette is drawn: the items on one banquette spread evenly along
   *  it, in the order they were put there — the way a table's dressing clusters on its table. */
  const perchedSpots = useMemo(() => {
    const byBench = new Map<string, Placement[]>();
    for (const p of sorted.perched) {
      const k = `${p.perch!.stageId}|${p.perch!.itemId}`;
      byBench.set(k, [...(byBench.get(k) ?? []), p]);
    }
    const out: { p: Placement; at: Point }[] = [];
    for (const [k, list] of byBench) {
      const [stageId, itemId] = k.split("|");
      const stage = doc.placements.find((x) => x.id === stageId);
      const bench = stage?.stage ? benchInRoom(stage as StagePlacement, itemId, deckOf) : null;
      if (!bench) continue;
      // Spread along it — round a curved one too.
      list.forEach((p, i) => out.push({ p, at: bench.along((i + 0.5) / list.length - 0.5) }));
    }
    return out;
  }, [sorted.perched, doc.placements]);

  /** Which kind of floor thing a placement is, for the stacker — undefined for the two that are not
   *  on the floor at all. The same question `sorted` above answers, asked in the shape stacking.ts
   *  needs, so there is one definition of "a rug" on this screen and not two. */
  const classify = useCallback((p: Placement): StackKind | undefined => {
    const r = resolve(p.variantId);
    if (r?.anchor === "wall") return undefined; // a drape hangs on a wall
    // Overhead. It is not standing on the floor, so it is in no floor stack and nothing on the
    // floor can be in front of it — it draws in its own pass, last. Before this, a chandelier was
    // sorted among the rugs and tables and could be occluded by one.
    if (p.layer === "ceiling") return undefined;
    if (p.layer === "table" && p.tableId) return undefined; // a cloth or a chip belongs to a table
    if (p.perch) return undefined; // …and a candle on a banquette to the banquette
    return lies(p);
  }, []);

  // EVERYTHING ON THE FLOOR, BACK TO FRONT — rugs, tables and objects in one order, so that "bring
  // to front" can put a table over a rug or an object under a table. A plan nobody has restacked
  // comes out of here in exactly the order the three separate passes used to draw it in.
  const stack = useMemo(() => floorStack(doc, classify), [doc, classify]);
  // Where each table's items stand — laid out once per change of the plan, not once per frame of a
  // pan or a zoom (the layer below re-renders on every one).
  //
  // While a drag is live a spread on a table is HELD where it was drawn (footprint-shape.tsx, "Kept
  // per table"): only these reads of the canvas's own are served one (spotsHeldWhileLive), and the
  // release moves the spreads' EPOCH on — the memo below is keyed on it, so the plan draws every
  // spread laid afresh the moment the drag ends, though the release itself changes nothing in the
  // document (the review's re-check of #197).
  const heldEpoch = useSpreadRelease();
  const spotsByTable = useMemo(
    () => {
      void heldEpoch;
      const chipsOf = (id: string) => sorted.chipsByTable.get(id) ?? EMPTY_CHIPS;
      return spotsHeldWhileLive(() => new Map(doc.tables.map((t) => [t.id, canvasSpots(t, chipsOf(t.id), dressBlockOf(doc.tables, t, chipsOf))])));
    },
    [doc.tables, sorted, heldEpoch],
  );
  // …and every table's items in ONE paint order (paintOrder): what lies on a top under what stands on
  // it, across tables too — a block's one garden bed is drawn by its first member, and a block-mate's
  // runner must not lie over it nor its centrepiece under it (EVE-161).
  const orderedSpots = useMemo(
    () => paintOrder(doc.tables.flatMap((t) => (spotsByTable.get(t.id) ?? []).map((spot) => ({ spot, t }))), (x) => x.spot),
    [doc.tables, spotsByTable],
  );

  /** The lookups the merged pass needs: a table or placement by id, without walking a list per entry. */
  const tableById = useMemo(() => new Map(doc.tables.map((t) => [t.id, t])), [doc.tables]);
  const placementById = useMemo(() => new Map(doc.placements.map((p) => [p.id, p])), [doc.placements]);
  /** What is pinned on this plan (DesignTable.locked / Placement.locked), as "kind:id". A locked
   *  thing still selects and stays on `movable` (a band takes it, so it can be unlocked with the
   *  rest), but gets no drag, nudge, handle or knob, and a group drag leaves it standing. */
  const lockedKeys = useMemo(() => {
    const s = new Set<string>();
    for (const t of doc.tables) if (t.locked) s.add(`table:${t.id}`);
    for (const p of doc.placements) if (p.locked) s.add(`placement:${p.id}`);
    // A carpet laid over a surface or a stage goes where that goes (lib/studio/cover.ts): no knob, no
    // resize, never carried by a group drag of its own.
    for (const p of doc.placements) if (p.cover) s.add(`placement:${p.id}`);
    return s;
  }, [doc.tables, doc.placements]);
  const isLocked = (r: SelectionRef) => lockedKeys.has(`${r.kind}:${r.id}`);
  /** How much of each table's top its items take (catalog-resolver's tableUtilization, summed in
   *  ONE pass over the placements rather than one pass per table per render). >1 is overflow. */
  const usedByTable = useMemo(() => {
    const used = new Map<string, number>();
    for (const p of doc.placements) {
      if (p.layer !== "table" || !p.tableId) continue;
      used.set(p.tableId, (used.get(p.tableId) ?? 0) + (resolve(p.variantId)?.footprintMm2 ?? 0) * p.quantity);
    }
    return used;
  }, [doc.placements]);
  // A table of a BLOCK is as full as its block: its items may be drawn over the other half (a block
  // laid out as one), and four arrangements on one half of a head table are not an overflowing half.
  const utilOf = (t: DesignTable) => {
    const members = t.groupId ? doc.tables.filter((x) => x.groupId === t.groupId) : [t];
    const area = members.reduce((n, m) => n + tableAreaMm2(m), 0);
    return area === 0 ? 0 : members.reduce((n, m) => n + (usedByTable.get(m.id) ?? 0), 0) / area;
  };

  // Everything with a free position of its own, boxed — the list a rubber-band catches from, the one
  // a group drag carries, and the one a drag aligns itself against. The two ANCHORED kinds are on
  // none of them: a cloth is its table's surface and a drape belongs to a wall, so neither has a
  // centre a shared delta could move.
  //
  // Each one is a BOX, not a point. Alignment only ever needed the centre, but equal-gap snapping
  // measures the air BETWEEN items, and edge snapping puts one item's edge against another's — and
  // air, like an edge, is a thing a centre cannot describe: a 2.44m table and a candlestick sitting
  // on the same centre line are nowhere near the same distance apart.
  //
  // `reach` is the one question that differs between the two lists below, asked once per plane.
  const boxesOn = useCallback(
    (reach: (p: Plane) => boolean) => {
      // Every box is the box the item TURNED occupies (rotatedExtent) — a 4×2 deck stood on end is
      // 2×4 of floor, and a rule about whether two things fit in one room cannot be measured off
      // the size the deck would have had if nobody had turned it.
      const out: { ref: SelectionRef; box: SnapBox; solid?: string }[] = reach("tables")
        ? doc.tables.map((t) => ({
            ref: { kind: "table" as const, id: t.id },
            box: { ...t.position, ...turnedExtent(tableFootprint(t), t.rotation ?? 0) },
            solid: TABLE_SOLID,
          }))
        : [];
      const placed = [
        ...(reach("floor") ? sorted.carpets : []),
        ...sorted.items.filter((p) => reach(p.layer)),
        ...(reach("ceiling") ? sorted.ceiling : []),
      ];
      for (const p of placed) {
        out.push({
          ref: { kind: "placement", id: p.id },
          box: { ...p.position, ...placementExtent(p) },
          solid: solidKindOf(p),
        });
      }
      // The venue's own furniture is on the list too, which is what gives it everything the list is
      // for at once: a rubber-band catches it, a group drag carries it, and a table dragged past it
      // lines up on its edges. A bar you can move but cannot align to would be the worse half of the
      // feature — the reason to move it at all is usually to line it up with something. It stands on
      // the floor, so it answers to the floor plane.
      if (reach("floor")) {
        for (const f of structure.features) {
          // The ground is not furniture: a band drawn round three tables on a lawn must not take
          // the whole lawn along with them, and a table dragged across it is not "near" its edge.
          if (isGroundFeature(f)) continue;
          // Nor a curtain: it is the wall's face, not a thing to align a table to.
          if (f.kind === "curtain") continue;
          // …nor an LED strip: a line of light on a wall or an edge, not furniture.
          if (f.kind === "led") continue;
          out.push({
            ref: { kind: "feature", id: f.id },
            // Through its real shape, like everything else here: the venue's round bar is a
            // circle and a circle turned is the same circle.
            box: { x: f.x, y: f.y, ...turnedExtent(featureFootprint(f), f.rotationDeg ?? 0) },
            // The venue's own stage is a stage, its bar a bar, its column a column (featureSolid):
            // a deck dropped on the house staging is the same mistake as one on another deck.
            solid: featureSolid(f),
          });
        }
      }
      return out;
    },
    [doc.tables, sorted, structure],
  );

  /** What the pointer may TAKE: a rubber-band's catch and a group drag's cargo. A hidden plane is
   *  not on it — a marquee must not sweep up what the designer cannot see — and neither is a plane
   *  that is visible but not the one being worked in, which is the whole of what activating one
   *  buys: lay the tables, switch to רצפה, and a band round three stages standing on top of them
   *  takes the three stages. */
  // A venue feature is on it only when /halls lets it move in a sketch (featureMovable) — a column
  // or the hall's own floor is something to line up WITH (it stays on `alignTo`), never cargo.
  const movable = useMemo(
    () =>
      boxesOn((p) => layerVisible[p] && isLive(p)).filter((m) => {
        if (m.ref.kind === "placement" && reach && !reach(m.ref.id)) return false;
        if (m.ref.kind !== "feature") return true;
        if (reach) return false;
        const f = structure.features.find((x) => x.id === m.ref.id);
        return !!f && featureMovable(f);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [boxesOn, layerVisible, activeLayer, autoPlane, reach],
  );

  /** What a drag LINES UP WITH — everything on screen, whether or not its plane is the live one.
   *  The two lists part company here on purpose: reaching a dimmed item and referring to one are
   *  different acts. A stage being pushed into place while the tables are held back still has to
   *  land square with the row of tables it is going in front of — you can see them, so lining up
   *  with them is the whole point. A HIDDEN plane is on neither list: an item nobody can see is not
   *  an alignment the designer could have meant. */
  const alignTo = useMemo(() => boxesOn((p) => layerVisible[p]), [boxesOn, layerVisible]);

  // THE ONE CEILING ITEM selected (or being carried — a press selects it): measured live off the
  // walls and off what it hangs over (HangTies), and pulled to that thing's middle as it is dragged
  // across it (lib/studio/hang.ts). Only worked out while there is one, so a plan with nothing
  // overhead selected pays nothing for it.
  const hangSubject = useMemo(() => {
    if (selection.length !== 1 || selection[0].kind !== "placement" || !layerVisible.ceiling) return null;
    const p = placementById.get(selection[0].id);
    return p && sorted.ceiling.includes(p) ? p : null;
  }, [selection, placementById, sorted.ceiling, layerVisible.ceiling]);
  // What it could hang over — remembered against what THAT reads (hang-targets.ts hangTargetsCache:
  // the tables, the floor's rows, the venue), not against `doc`: every frame of the item's own drag
  // writes the document, and nothing on the floor has moved.
  const [targetsOf] = useState(hangTargetsCache);
  const hangTargets = useMemo(() => (hangSubject ? targetsOf(doc, plan.structure, structure) : []), [hangSubject, targetsOf, doc, plan.structure, structure]);
  // The zone outlines are walls here too — a lawn has no walls, and its edge is what a rigger
  // measures to — exactly as measurements() adds the sheet's `boundaries` for the printed ceiling
  // plan, so the sketch's live figure and the printed one are the same figure.
  const hangWalls = useMemo(
    () => (hangSubject ? [...wallRuns(plan.structure), ...plan.zones.filter((z) => z.boundary.length >= 3).flatMap((z) => z.boundary.map((q, i) => [q, z.boundary[(i + 1) % z.boundary.length]] as [Point, Point]))] : []),
    [hangSubject, plan.structure, plan.zones],
  );

  /** The axes the carried ceiling item is being held on, while it is — drawn by HangAxes. Set only
   *  when the answer changes (a frame of a drag along one axis is the same guide as the last), so a
   *  drag is not a re-render of this per frame. */
  const [hangGuide, setHangGuideRaw] = useState<HangAxisGuide | null>(null);
  const setHangGuide = useCallback((next: HangAxisGuide | null) => {
    setHangGuideRaw((prev) => {
      if (prev === next) return prev;
      if (!prev || !next) return next;
      const same =
        prev.position.x === next.position.x && prev.position.y === next.position.y && (prev.rotation ?? 0) === (next.rotation ?? 0) && !!prev.mirrored === !!next.mirrored &&
        prev.widthMm === next.widthMm && prev.depthMm === next.depthMm && prev.x === next.x && prev.y === next.y;
      return same ? prev : next;
    });
  }, []);
  /** The frame a ceiling item is pulled onto the axes of: the table under its hang point (a block's
   *  frame when the table is grouped), the table it is LINKED to while that table is being dressed
   *  (so a pendant can be slid out past the rim and still held on the table's axis), or, over a
   *  stage, a bar or the venue's own furniture, that thing's box about its middle. */
  const hangFrameAt = (p: Placement, hang: Point): Omit<HangAxisGuide, "x" | "y"> | null => {
    const frameOf = (key: string): Omit<HangAxisGuide, "x" | "y"> | null => {
      if (key.startsWith("table:")) {
        const t = doc.tables.find((x) => x.id === key.slice("table:".length));
        if (!t) return null;
        const b = tableBox(t);
        return { position: t.position, rotation: t.rotation ?? 0, mirrored: t.mirrored, widthMm: b.widthMm, depthMm: b.depthMm };
      }
      if (key.startsWith("group:")) {
        const blk = tableBlock(doc.tables.filter((x) => x.groupId === key.slice("group:".length)));
        return blk ? { position: blk.centre, rotation: blk.rotation, widthMm: blk.widthMm, depthMm: blk.depthMm } : null;
      }
      const t = hangTargets.find((x) => x.key === key);
      if (!t) return null;
      const b = polysBox(t.polys);
      return { position: t.centre, rotation: 0, widthMm: b.maxX - b.minX, depthMm: b.maxY - b.minY };
    };
    if (p.over && dressingIds.has(p.over)) return frameOf(overKeyOf(doc, p.over));
    const under = targetUnder(hang, hangTargets);
    return under ? frameOf(under.key) : null;
  };

  // ── The area tool ────────────────────────────────────────────────────────────────────────────
  // Corners so far, and where the next one would land. Local: nothing outside this canvas cares
  // about a half-drawn outline, and throwing it away is what Escape does.
  /** Where a template being placed would land — the pointer. */
  const [ghostAt, setGhostAt] = useState<Point | null>(null);
  /** Where the armed item would land — the pointer, snapped as a drop would be. Null off the plan. */
  const [armedAt, setArmedAt] = useState<Point | null>(null);
  const [areaPts, setAreaPts] = useState<Point[]>([]);
  const [areaCursor, setAreaCursor] = useState<AreaLanding | null>(null);
  /** The room join the drawing STARTED on — its first corner on a wall — and whether the close along
   *  that room takes the other way round (Tab). */
  const [areaStart, setAreaStart] = useState<JoinRef | null>(null);
  const [closeFlip, setCloseFlip] = useState(false);
  /** A length being typed, in cm — "340" then Enter lays the next side 3.40m along the pointer. */
  // A side typed while drawing (spec §6): its length, Tab, its angle (lib/studio/draw-keys.ts).
  const [areaEntry, setAreaEntry] = useState<TypedEntry>(EMPTY_ENTRY);
  const areaTyped = areaEntry.length;
  const areaCtx = useRef<CanvasLayerContext | null>(null);
  /** The venue's walls as polylines in the room — what a stage being drawn or reshaped may not cross. */
  const walls = useMemo(() => wallPolylines(plan.structure), [plan.structure]);
  /** …and as the hold's thin segments (collide.ts wallSolids), each doorway cut out — what every
   *  floor thing is held against during a drag, a drop and a click-to-place. Per venue, not per
   *  frame: the walls are the property's and a sketch never moves them. */
  const wallObstacles = useMemo(() => wallSolids(walls, doorOpenings(plan.structure)), [walls, plan.structure]);
  /** The venue's walled rooms, named by their zones — what a drawing started on a wall closes along
   *  (lib/studio/joins.ts, EVE-66). */
  const rooms = useMemo(() => namedRoomTargets(plan.structure, plan.all), [plan.structure, plan.all]);
  /** Every drawing a point lands on (lib/studio/sketch-joins.ts, EVE-155): the rooms, loose walls and
   *  zones, the features as this event arranged them, the stages. Cached per source object. */
  const joinTargetsNow = useCallback(() => sketchJoinTargets(plan.structure, structure, doc.placements, plan.all), [plan.structure, structure, doc.placements, plan.all]);
  /** The sketch's stages a NEW stage's drawing closes along (EVE-205): every stage but the one being
   *  reshaped; and those the first corner is ON, asked once per first corner (closeTargetsAt). */
  const stageJoinOn = !!stageJoin;
  const stageJoinExcept = stageJoin?.except;
  const stageJoins = useMemo(
    () => (stageJoinOn ? doc.placements.filter((p) => p.stage && p.id !== stageJoinExcept).map(stageTarget).filter((t): t is JoinTarget => !!t) : []),
    [stageJoinOn, stageJoinExcept, doc.placements],
  );
  const areaFirst = areaPts[0];
  const stageStarts = useMemo(() => (areaFirst && stageJoins.length ? closeTargetsAt(stageJoins, areaFirst) : []), [areaFirst, stageJoins]);
  const finishArea = useCallback(
    /** `along`: the outline closed ALONG a room's walls (closeAlong) or another stage (closeJoined,
     *  `stageId`) — taken as it is. */
    (pts: Point[], along?: { outline: Point[]; smooth: number[]; stageId?: string }) => {
      if (!along && pts.length < 3) return;
      // A shape that is square to within a few degrees is MADE square — the closing side is the one
      // the designer never draws, and it is the one that comes out 2° off. Not one closed along the
      // walls: there the walls ARE the closing side, and squaring would pull corners off them (D4).
      const { outline: clean, smooth } = tidyOutline(along ? roundAll(along.outline) : squareUp(pts), along?.smooth);
      if (clean.length < 3) return;
      // The same two tests closeFor puts to a close along the walls before it offers one (areaRefusal).
      // A flower area asks its own: one that only touches itself is fine (a garden round a dance floor),
      // and one too small is not. Here alone, once: it is too slow to ask as the pointer moves.
      const refused = drawWhat === "area" ? areaShapeProblem(penShape(clean, smooth), walls) : areaRefusal(clean, walls);
      if (refused === "small") {
        onAreaRefused?.(`${AREA_TOO_SMALL} ${penBackName()} מחזיר את הפינה האחרונה`);
        return;
      }
      if (refused === "big") {
        onAreaRefused?.(`${AREA_TOO_BIG} ${penBackName()} מחזיר את הפינה האחרונה`);
        return;
      }
      if (refused === "crossed") {
        onAreaRefused?.(`הקווים חוצים זה את זה - סמנו את הפינות לפי הסדר, מסביב ${AREA_WORDS[drawWhat].around}`);
        return;
      }
      // The closed area is judged against the walls as a whole (lib/studio/wall-clip.ts): the closing
      // side is never clipped, nor a wall meeting the first side from the stage's side — the drawing
      // did not yet know which side that was.
      if (refused === "wall") {
        onAreaRefused?.(`${AREA_WORDS[drawWhat].the} עובר${AREA_WORDS[drawWhat].she} דרך קיר - ${penBackName()} מחזיר את הפינה האחרונה, והקיר נשאר מחוץ ${AREA_WORDS[drawWhat].around}`);
        return;
      }
      areaCtx.current?.endSnap();
      setAreaPts([]);
      setAreaCursor(null);
      setAreaEntry(EMPTY_ENTRY);
      setAreaStart(null);
      setCloseFlip(false);
      onArea(clean, smooth.length ? smooth : undefined, along?.stageId ? { stageId: along.stageId } : undefined);
    },
    [onArea, onAreaRefused, walls, drawWhat],
  );
  /** The round shape the pointer is drawing (areaShape other than corners), and its size in words. */
  const [roundDraft, setRoundDraft] = useState<{ outline: Point[]; smooth: number[]; label: string } | null>(null);
  // Leaving the tool by any door (the button, a finished area, Escape) starts the next one clean —
  // and so does changing the shape half way. Adjusted during render when the prop flips, rather than
  // in an effect a frame later.
  const [wasDrawing, setWasDrawing] = useState(`${drawArea}|${areaShape}`);
  if (wasDrawing !== `${drawArea}|${areaShape}`) {
    setWasDrawing(`${drawArea}|${areaShape}`);
    setAreaPts([]);
    setAreaCursor(null);
    setAreaEntry(EMPTY_ENTRY);
    setRoundDraft(null);
    setAreaStart(null);
    setCloseFlip(false);
  }
  /** The last corner taken back. The first one going takes the join it started on with it; any corner going
   *  takes the flip: the next close shown starts from the short way round again. */
  const oneCorner = areaPts.length <= 1;
  const dropCorner = useCallback(() => {
    if (oneCorner) setAreaStart(null);
    setCloseFlip(false);
    setAreaPts((p) => p.slice(0, -1));
    setRoundDraft(null);
  }, [oneCorner]);
  // …by the bar's button: what was typed goes too, and the side still drawn to where the finger last was.
  const penBack = useCallback(() => {
    dropCorner();
    setAreaEntry(EMPTY_ENTRY);
    setAreaCursor(null);
  }, [dropCorner]);
  usePenCorners(drawArea, areaPts.length, penBack);
  /** Where the next corner goes, from the pointer: the first corner snaps to walls and items like
   *  any drag; the first SIDE is held to the room's 45° grid (and along or square to a genuinely
   *  angled wall beside it — firstSideLock), every later one to that grid and along or square to
   *  the FIRST side (laterSideLock), and all to whole 10cm (lib/studio/stage-draw.ts) — unless the
   *  snap found a wall or an item edge right on that line, in which case it ends exactly there. Alt
   *  draws freely. Near the first corner, it closes. */
  const nextCorner = (ctx: CanvasLayerContext, clientX: number, clientY: number, free: boolean, typedMm?: number, angleDeg?: number): Point => {
    const raw = ctx.clientToMm(clientX, clientY);
    const snapped = ctx.snap(raw, { boxes: alignTo.map((m) => m.box) });
    const last = areaPts[areaPts.length - 1];
    if (!last) return { x: Math.round(snapped.x), y: Math.round(snapped.y) };
    const first = areaPts[0];
    if (!typedMm && angleDeg === undefined && areaPts.length >= 3 && Math.hypot(raw.x - first.x, raw.y - first.y) < ctx.mm(CLOSE_PX)) return first;
    const ref = areaPts.length >= 2 ? laterSideLock(first, areaPts[1]) : firstSideLock(first);
    // A typed angle (Tab, spec §6) sets the side's direction outright; its length is the typed one, or
    // the pointer's distance.
    const aimed = angleDeg !== undefined ? endpointFromLengthAngle(last, typedMm ?? Math.hypot(raw.x - last.x, raw.y - last.y), angleDeg) : null;
    const c = aimed
      ? { x: Math.round(aimed.x), y: Math.round(aimed.y) }
      : constrainNext(last, raw, ref, {
          free,
          typedMm,
          snapLength: areaLengthSnap ? (mm) => areaLengthSnap(mm, { magnetMm: ctx.mm(8), gridMm: 100 }) : undefined,
        });
    // A side never crosses a wall: it stops on the first one in its way (lib/studio/wall-clip.ts) —
    // a typed length and an Alt-drawn side too; a stage through a wall is never meant. Once the
    // corners so far enclose an area, its sign says which side of this side the stage is on, and a
    // wall meeting the side from THERE (a partition) stops it too; one meeting it from beyond (where
    // a garden wall meets the hall) does not.
    const enclosed = areaPts.length >= 2 ? signedArea([...areaPts, c]) : 0;
    const inside = enclosed > 0 ? 1 : enclosed < 0 ? -1 : undefined;
    const inRoom = (q: Point) => (walls.length ? clipToWalls(last, q, walls, inside) : q);
    if (free || typedMm || aimed) return inRoom(c);
    const len = Math.hypot(c.x - last.x, c.y - last.y) || 1;
    const u = { x: (c.x - last.x) / len, y: (c.y - last.y) / len };
    const moved = Math.hypot(snapped.x - raw.x, snapped.y - raw.y) > 0.5;
    const along = (snapped.x - last.x) * u.x + (snapped.y - last.y) * u.y;
    const off = Math.abs((snapped.x - last.x) * u.y - (snapped.y - last.y) * u.x);
    return inRoom(moved && along > 0 && off < ctx.mm(10) ? { x: Math.round(last.x + u.x * along), y: Math.round(last.y + u.y * along) } : c);
  };
  /** Where a click of the corners tool lands: nextCorner — unless the pointer is on a join point
   *  (lib/studio/joins.ts, EVE-66, EVE-155), then exactly on it: a corner, a side's middle or a round
   *  shape's quarter point, anywhere on a side (10 / 10 / 6 screen px — spec DECIDE 1). The room the
   *  drawing STARTED on comes first (startTarget — which also carries the start onto that room's
   *  outline): its hit is what the close along it needs (DECIDE 18, landingOrder); then every other
   *  drawing (ctx.join: rooms, loose walls, zones, features, the other stages). A side met under the
   *  45° steps is met where the held side crosses it (Q6). Never for a level (drawn in its stage's
   *  frame, D6) and never with Alt. */
  const landAt = (ctx: CanvasLayerContext, clientX: number, clientY: number, free: boolean): AreaLanding => {
    const p = nextCorner(ctx, clientX, clientY, free);
    if (free || areaRefDeg !== undefined) return { p, hit: null };
    const started = areaPts.length && areaStart ? startTarget(rooms, areaStart, areaPts[1] ?? p) : null;
    const raw = ctx.clientToMm(clientX, clientY);
    const reach = ctx.joinReach();
    const ask = (q: Point) => landingOrder(started ? snapJoin(q, [started.target], reach) : null, ctx.join(q, { paint: false }));
    const atRaw = ask(raw);
    const found = atRaw ?? (areaPts.length ? ask(p) : null);
    if (!found) return { p, hit: null };
    const last = areaPts[areaPts.length - 1];
    const held = last ? lockOnto(found, last, p, atRaw ? raw : p, reach.markMm) : null;
    // Moved onto the held line's crossing: the ref is re-read there, so a close along the room cuts
    // its border at the point drawn.
    const hit = held ? (snapJoin(held, [found.target], { markMm: 0.5, sideMm: 0.5 }) ?? found) : found;
    const at = { x: Math.round(hit.p.x), y: Math.round(hit.p.y) };
    // A side that would pass THROUGH a partition to reach the wall beyond is no landing — nextCorner's
    // point stops at the partition. The wall it lands on never stops it, at any slant (reachesJoin).
    if (!reachesJoin(areaPts, at, walls)) return { p, hit: null };
    // No alignment guide while a join holds (the plan's rule) — nextCorner's snap lit them. The
    // marker stays lit (guidesOff, not endSnap): ShowJoin repaints it only after the render.
    ctx.guidesOff();
    return { p: at, hit, ...(started && hit.target.id === started.target.id ? { start: started.ref } : {}) };
  };
  /** The close along the started room a click on this landing would make — null when it would not
   *  close (not on that room, back on the first corner, or no corner off the walls yet: D3), and when
   *  finishArea would refuse it (round a partition, or crossing itself): the preview never offers what
   *  the click refuses. `flip`: the other way round from the one Tab has picked. */
  const roomCloseFor = (land: AreaLanding | null, flip = closeFlip) => {
    const hit = land?.hit;
    if (!hit || !land.start || areaPts.length < 2) return null;
    const first = areaPts[0];
    if (Math.hypot(hit.p.x - first.x, hit.p.y - first.y) < 1) return null;
    const close = closeAlong(hit.target, [...areaPts, hit.p], land.start, hit.ref, flip);
    if (!close) return null;
    const { outline } = tidyOutline(roundAll(close.outline));
    return outline.length >= 3 && !areaRefusal(outline, walls) ? close : null;
  };
  /** The close along the STAGE the drawing started on that a click on this landing makes (EVE-205;
   *  closeJoined, spec §2): the piece outside it, the smaller way round, its sides following a second
   *  stage clicked twice in a row (a bridge). Never flipped: the other way round would be a stage on
   *  top of it, and "הרחבת הבמה" is how to take it in. Only a piece OUTSIDE the stage: one drawn on
   *  top of it closes nothing, as before. Kept with its refusal, for the click to say. */
  const stageCloseAt = (land: AreaLanding | null) => {
    const hit = land?.hit;
    if (!hit || land.start || !stageStarts.length || areaPts.length < 2) return null;
    const c = closeJoined(stageJoins, [...areaPts, hit.p], { starts: stageStarts });
    return c && c.outside ? c : null;
  };
  const stageCloseFor = (land: AreaLanding | null) => {
    const c = stageCloseAt(land);
    if (!c || c.refusal) return null;
    const flat = flatCurved(c);
    const { outline } = tidyOutline(roundAll(flat.outline), flat.smooth);
    // A grow is offered for ONE stage; a piece that bridged a second is a new stage between them.
    return outline.length >= 3 && !areaRefusal(outline, walls) ? { outline: flat.outline, smooth: flat.smooth, ...(c.via.length ? {} : { stageId: c.on.id }) } : null;
  };
  /** What a click on this landing closes: along the room it started on, else along the stage. */
  const closeFor = (land: AreaLanding | null, flip = closeFlip) => (land?.start ? roomCloseFor(land, flip) : stageCloseFor(land));
  /** The angle of the wall nearest the first corner, when one stands within 3m; null otherwise. */
  const nearWallDeg = (first: Point): number | null => {
    const near = nearestWall(plan.structure, first);
    const seg = near ? wallSegment(plan.structure, near.wallId) : null;
    if (!seg || near!.distanceMm > 3000) return null;
    return (Math.atan2(seg.b.y - seg.a.y, seg.b.x - seg.a.x) * 180) / Math.PI;
  };
  /** What the FIRST side may be held to: 45° steps from the level's stage; or the room's own 45°
   *  grid — plus, when the wall nearest the first corner genuinely stands at an angle, along that
   *  wall or square to it (firstSideAngles in lib/studio/stage-draw.ts; a wall a few degrees off
   *  square is read as square, so a stage beside it is not tilted with it). */
  const firstSideLock = (first: Point): DrawAngles[] => {
    if (areaRefDeg !== undefined) return [{ refDeg: areaRefDeg, stepDeg: DRAW_ANGLE_STEP_DEG }];
    return firstSideAngles(nearWallDeg(first));
  };
  /** What every side after the first may be held to: 45° steps from the first side when drawing a
   *  level (its frame is the stage's, and the room is not in it); otherwise the room's own 45° grid
   *  plus along or square to the first side — a stage laid along an angled wall then goes straight
   *  down the room's wall, or square to the angled one, as the pointer says (laterSideAngles). */
  const laterSideLock = (first: Point, second: Point): number | DrawAngles[] => {
    const firstDeg = (Math.atan2(second.y - first.y, second.x - first.x) * 180) / Math.PI;
    return areaRefDeg !== undefined ? firstDeg : laterSideAngles(firstDeg);
  };
  /** The frame an oval's box is drawn in: the level's stage; a genuinely angled wall beside its first
   *  corner; else the room's. Alt frees it to the room's. */
  const ovalFrameDeg = (first: Point, free: boolean): number => {
    if (areaRefDeg !== undefined) return areaRefDeg;
    return free ? 0 : (wallFrameDeg(nearWallDeg(first)) ?? 0);
  };
  const areaPointer = useRef<{ x: number; y: number; alt: boolean; shift?: boolean } | null>(null);

  /** The half-round's side when nothing says otherwise: away from the nearest wall — a half-round
   *  is drawn along a wall, and bulges into the room. */
  const awayFromWall = (a: Point, b: Point): 1 | -1 => {
    const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const R = L / 2;
    const at = (s: number) => nearestWall(plan.structure, { x: m.x - (s * (b.y - a.y) * R) / L, y: m.y + (s * (b.x - a.x) * R) / L })?.distanceMm ?? Infinity;
    return at(1) >= at(-1) ? 1 : -1;
  };
  /** Where the round tool is, with the pointer here (or a size typed): the point a click would add,
   *  and the shape it would make. A DISC: its centre, then its size (a typed number is its diameter
   *  in cm). An OVAL: one corner of its box, then the other, square to the nearest wall (Shift for a
   *  circle). A HALF-ROUND: its chord drawn like a side (45° steps, lengths the decks build, a typed
   *  length), then which side it bulges to — the side the pointer is on. Whole 10cm, unless Alt. */
  const roundAt = (ctx: CanvasLayerContext, clientX: number, clientY: number, free: boolean, square: boolean, typedMm?: number) => {
    const raw = ctx.clientToMm(clientX, clientY);
    const tenth = (v: number) => (free ? Math.round(v) : Math.max(100, Math.round(v / 100) * 100));
    const m2 = (mm: number) => `${(mm / 1000).toFixed(2)} מ׳`;
    const [a, b] = areaPts;
    if (!a) {
      const s = ctx.snap(raw, { boxes: alignTo.map((x) => x.box) });
      return { point: { x: Math.round(s.x), y: Math.round(s.y) }, shape: null };
    }
    if (areaShape === "circle") {
      const d = typedMm ?? tenth(2 * Math.hypot(raw.x - a.x, raw.y - a.y));
      return { point: null, shape: { ...ellipseArea(a, d, d), label: `קוטר ${m2(d)}` } };
    }
    if (areaShape === "ellipse") {
      const ref = ovalFrameDeg(a, free);
      const t = (-ref * Math.PI) / 180;
      const dx = (raw.x - a.x) * Math.cos(t) - (raw.y - a.y) * Math.sin(t);
      const dy = (raw.x - a.x) * Math.sin(t) + (raw.y - a.y) * Math.cos(t);
      let w = tenth(Math.abs(dx));
      let h = tenth(Math.abs(dy));
      if (square) w = h = Math.max(w, h);
      const lx = ((dx < 0 ? -1 : 1) * w) / 2;
      const ly = ((dy < 0 ? -1 : 1) * h) / 2;
      const r = (ref * Math.PI) / 180;
      const centre = { x: a.x + lx * Math.cos(r) - ly * Math.sin(r), y: a.y + lx * Math.sin(r) + ly * Math.cos(r) };
      return { point: null, shape: { ...ellipseArea(centre, w, h, ref), label: w === h ? `קוטר ${m2(w)}` : `${m2(w)} × ${m2(h)}` } };
    }
    if (!b) {
      const end = nextCorner(ctx, clientX, clientY, free, typedMm);
      const L = Math.hypot(end.x - a.x, end.y - a.y);
      return { point: end, shape: L < 100 ? null : { ...halfRoundArea(a, end, awayFromWall(a, end)), label: `קוטר ${m2(L)}` } };
    }
    const cross = (b.x - a.x) * (raw.y - a.y) - (b.y - a.y) * (raw.x - a.x);
    const side: 1 | -1 = Math.abs(cross) < 1 ? awayFromWall(a, b) : cross > 0 ? 1 : -1;
    return { point: null, shape: { ...halfRoundArea(a, b, side), label: `קוטר ${m2(Math.hypot(b.x - a.x, b.y - a.y))}` } };
  };
  /** A click (or Enter) of the round tool: the next point, or the shape it finishes. */
  const roundStep = (ctx: CanvasLayerContext, clientX: number, clientY: number, free: boolean, square: boolean, typedMm?: number) => {
    const r = roundAt(ctx, clientX, clientY, free, square, typedMm);
    setAreaEntry(EMPTY_ENTRY);
    const finishing = areaShape === "half" ? areaPts.length === 2 : areaPts.length === 1;
    if (finishing) {
      if (!r.shape) return;
      const refused = drawWhat === "area" ? areaShapeProblem(penShape(r.shape.outline, r.shape.smooth), walls) : walls.length && crossesWalls(r.shape.outline, walls) ? "wall" : null;
      if (refused === "small" || refused === "big") {
        onAreaRefused?.(refused === "small" ? AREA_TOO_SMALL : AREA_TOO_BIG);
        return;
      }
      if (refused) {
        onAreaRefused?.(`${AREA_WORDS[drawWhat].the} עובר${AREA_WORDS[drawWhat].she} דרך קיר - הקיר צריך להישאר מחוץ ${AREA_WORDS[drawWhat].around}`);
        return;
      }
      ctx.endSnap();
      setAreaPts([]);
      setRoundDraft(null);
      onArea(r.shape.outline.map((q) => ({ x: Math.round(q.x), y: Math.round(q.y) })), r.shape.smooth);
      return;
    }
    // The chord's second end must be somewhere: a half-round of nothing is not drawn.
    if (r.point && (areaShape !== "half" || areaPts.length === 0 || r.shape)) setAreaPts((cur) => [...cur, r.point!]);
  };

  /** What a key brought the focus to while the pen is up; a press anywhere ends it. */
  const tabbedTo = useRef<EventTarget | null>(null);
  useEffect(() => {
    if (!drawArea) return;
    tabbedTo.current = null;
    let pressedSinceKey = false;
    const onFocus = (e: FocusEvent) => {
      tabbedTo.current = pointerFocusAt(e.target, pressedSinceKey) ? null : e.target;
    };
    const onPress = () => {
      pressedSinceKey = true;
      tabbedTo.current = null;
    };
    // Back from another window the focus may come by a key the page never saw (PlanCanvas does the same).
    const onKeyOrBlur = () => {
      pressedSinceKey = false;
    };
    window.addEventListener("focusin", onFocus, true);
    window.addEventListener("pointerdown", onPress, true);
    window.addEventListener("keydown", onKeyOrBlur, true);
    window.addEventListener("blur", onKeyOrBlur);
    return () => {
      window.removeEventListener("focusin", onFocus, true);
      window.removeEventListener("pointerdown", onPress, true);
      window.removeEventListener("keydown", onKeyOrBlur, true);
      window.removeEventListener("blur", onKeyOrBlur);
    };
  }, [drawArea]);
  // Taken in the CAPTURE phase and stopped there: the studio's own window listener would otherwise
  // read the same Backspace as "delete the selection" and Escape as "deselect".
  useEffect(() => {
    if (!drawArea) return;
    const onKey = (e: KeyboardEvent) => {
      // A field has the keys (the end panel's groups stay up while the tool draws — the sketch's
      // name, numbering's start, a level's height) and so does a dialog over the plan: digits are
      // typed, Backspace takes a character, Enter is the field's. Escape goes on to the studio's
      // handler, which only blurs the field (lib/keyboard.ts escapeLeavesField); the next one is the
      // tool's.
      if (isTypingTarget() || keyIsDialogs(e)) return;
      // Enter on a button TABBED to presses it ("פינה אחורה", "ביטול"). One a click left the focus on (the
      // tool's own card) is not being asked: there Enter closes the drawing, as ever.
      if (e.key === "Enter" && e.target instanceof HTMLButtonElement && e.target === tabbedTo.current) return;
      // The contract (spec §6, lib/studio/draw-keys.ts): Escape drops the digits, then the corners,
      // then the tool; Backspace and Ctrl+Z take the last corner (a character of the digits first).
      const act = drawKey(e, { typed: entryOpen(areaEntry), points: areaPts.length });
      // The typed side: digits, and in the corners tool Tab between its length and its angle (a round
      // shape has no angle to type — its Tab stays the page's).
      const typing = areaPts.length > 0 && !e.ctrlKey && !e.metaKey && !e.altKey && (areaShape === "corners" || e.key !== "Tab") ? entryKey(areaEntry, e.key) : null;
      if (act === "dropDigits") setAreaEntry(EMPTY_ENTRY);
      else if (act === "dropDrawing") {
        areaCtx.current?.endSnap();
        setAreaPts([]);
        setAreaStart(null);
        setCloseFlip(false);
        setRoundDraft(null);
      } else if (act === "dropTool") {
        areaCtx.current?.endSnap();
        onCancelArea();
      } else if (act === "removeLast") {
        dropCorner();
      } else if (typing) {
        setAreaEntry(typing);
      } else if (e.key === "Enter" && areaShape !== "corners") {
        // Centimetres, or metres for a number no stage is in centimetres ("5.5") — the same reading
        // as a side's typed length (lib/studio/stage-draw.ts typedSideLength), said as it is typed.
        const typed = typedSideLength(areaTyped);
        const at = areaPointer.current;
        if (at && areaCtx.current) roundStep(areaCtx.current, at.x, at.y, at.alt, !!at.shift, typed?.mm);
      } else if (e.key === "Enter") {
        const typed = typedSideLength(areaTyped);
        const angle = entryAngle(areaEntry);
        const at = areaPointer.current;
        if ((typed || angle !== null) && at && areaCtx.current) {
          const p = nextCorner(areaCtx.current, at.x, at.y, at.alt, typed?.mm, angle ?? undefined);
          setAreaPts((cur) => [...cur, p]);
          setAreaEntry(EMPTY_ENTRY);
          setCloseFlip(false);
        } else {
          // What the preview shows is what Enter makes: the close along the walls when the pointer is
          // on the started room's wall, else the straight closing side (EVE-66).
          finishArea(areaPts, closeFor(areaCursor) ?? undefined);
        }
      } else if (e.key === "Tab" && areaShape === "corners" && (roomCloseFor(areaCursor) || roomCloseFor(areaCursor, !closeFlip))) {
        // The close along the room takes the other way round (EVE-66 D2) — only while one is shown
        // ("Tab להפוך" on the pill), or the other way round could be (this way is refused — a
        // partition in it — and Tab must still bring the other back); otherwise Tab is the page's.
        setCloseFlip((f) => !f);
      } else if (e.key === "Backspace" || e.key === "Delete") {
        // Every Backspace and Delete is the tool's while it is armed, even with nothing left to take
        // (PR #174 review): the studio's own handler would read one as "delete the selection", and
        // the selection is often what is being drawn on (a level on the selected stage, a rug's
        // outline). Delete is Backspace here, as it always was.
        if (entryOpen(areaEntry)) setAreaEntry(entryKey(areaEntry, "Backspace") ?? EMPTY_ENTRY);
        else if (areaPts.length) dropCorner();
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
    // nextCorner and roundStep read areaPts, closeFor areaPts, areaCursor and closeFlip — all in the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawArea, areaShape, areaPts, areaEntry, areaCursor, closeFlip, finishArea, onCancelArea, dropCorner]);

  /** What the tape can pick up whole — everything on a visible plane that has a place of its own on
   *  the floor, as the outline it is drawn with (./plan-geometry.ts). A drape is on it though it is
   *  in no drag list: "how far is the candle table from the curtain" is exactly what gets measured. */
  // LAZY: worked out when the tape first asks after a change, not on every frame of a drag — the
  // outline of every item on the plan is the dearest thing on this screen to recompute.
  const measureTargets = useLazyMemo<MeasureTarget[]>(() => {
    // Bottom to top, the way they are drawn — the tape takes the TOPMOST outline under the click, so
    // a table standing on a rug is the table, and a rug is only picked where nothing stands on it.
    const carpetIds = new Set(sorted.carpets.map((p) => p.id));
    const rank = (r: SelectionRef) => (r.kind === "feature" ? 0 : r.kind === "placement" && carpetIds.has(r.id) ? 1 : r.kind === "table" ? 2 : 3);
    const refs = [
      ...alignTo.map((m) => m.ref).sort((a, b) => rank(a) - rank(b)),
      ...(layerVisible.ceiling ? sorted.drapes.map((p) => ({ kind: "placement" as const, id: p.id })) : []),
    ];
    const out: MeasureTarget[] = [];
    for (const ref of refs) {
      const g = itemGeometry(doc, structure, plan.structure, ref);
      if (g) out.push({ id: `${ref.kind}:${ref.id}`, polys: g.polysAt(g.centre) });
    }
    return out;
  }, [alignTo, layerVisible.ceiling, sorted.drapes, sorted.carpets, doc, structure, plan.structure]);
  /** One target by id, off THIS render's document — what a measurement anchored to a table is
   *  re-resolved against on every frame of the table's drag (the lazy list above is published after
   *  the commit, one render behind during one). itemGeometry is cached per item object, so this is
   *  two map lookups a frame and one outline for the thing that moved. Visibility is not consulted:
   *  a measurement to an item on a plane since hidden keeps following the item. */
  const measureTargetById = useCallback(
    (id: string): MeasureTarget | undefined => {
      const i = id.indexOf(":");
      if (i < 0) return undefined;
      const g = itemGeometry(doc, structure, plan.structure, { kind: id.slice(0, i) as SelectionKind, id: id.slice(i + 1) });
      return g ? { id, polys: g.polysAt(g.centre) } : undefined;
    },
    [doc, structure, plan.structure],
  );

  /** The selection's own boxes, for the centre-line guides — one crosshair per selected thing. */
  const guideItems = useMemo(
    () =>
      selection
        .map((ref) => itemGeometry(doc, structure, plan.structure, ref))
        .filter((g): g is NonNullable<typeof g> => !!g)
        .map((g) => polysBox(g.polysAt(g.centre))),
    [selection, doc, structure, plan.structure],
  );

  /** Whose safety distance each breach broke — the item wearing the rule, which is the one whose halo
   *  turns to the warning ink. Both, when they asked for the same. */
  const brokenKeys = useMemo(() => {
    const byKey = new Map(clearance.subjects.map((s) => [s.key, s]));
    const out = new Set<string>();
    for (const i of clearance.issues) {
      if ((byKey.get(i.a)?.clearanceMm ?? 0) >= i.required) out.add(i.a);
      if ((byKey.get(i.b)?.clearanceMm ?? 0) >= i.required) out.add(i.b);
    }
    return out;
  }, [clearance]);

  /** The one selected thing's resize handles, when its catalog row lets it be stretched. One
   *  selection only: several things of different sizes have no one edge to pull. */
  const resizing = useMemo(() => {
    // A locked thing offers no handles — the whole of what the lock is for.
    if (selection.length !== 1 || isLocked(selection[0])) return null;
    const ref = selection[0];
    if (ref.kind === "table") {
      const t = doc.tables.find((x) => x.id === ref.id);
      const product = t?.variantId ? resolve(t.variantId)?.product : undefined;
      const axes = product ? resizeAxes(product) : null;
      if (!t || !product || !axes || t.groupId) return null;
      const clamp = (s: { widthMm: number; depthMm: number }) => clampSize(product, s);
      return { ref, axes, clamp, centre: t.position, rotation: t.rotation || 0, size: t.sizeMm ?? catalogBox(product) };
    }
    // A client's item keeps the size it has: no proposal carries one (lib/design-document/item-delta.ts).
    if (ref.kind !== "placement" || reach) return null;
    const p = doc.placements.find((x) => x.id === ref.id);
    // A STAGE that is a rectangle stretches like any resizable item, in whole modules of the decks it
    // is built from — so a pull from its front grows it by a row of decks, not by 37cm. An L or a T
    // has no box to pull; it is re-drawn in the area tool instead. (One stage picked out of its
    // group is the selection on purpose — the host collapses to it on a click — so it gets its
    // handles like any other.)
    if (p?.stage) {
      // A round stage — a disc, an oval, a half-round — is scaled whole by its box (scaleStage), in
      // whole 10cm; a disc stays a disc whichever grip is pulled.
      if (stageIsRound(p.stage)) {
        const xs = p.stage.outline.map((q) => q.x);
        const ys = p.stage.outline.map((q) => q.y);
        const box = { widthMm: Math.round(Math.max(...xs) - Math.min(...xs)), depthMm: Math.round(Math.max(...ys) - Math.min(...ys)) };
        const disc = Math.abs(box.widthMm - box.depthMm) < 2;
        const tenth = (mm: number, magnetMm: number) => Math.max(500, magnetMm ? Math.round(mm / 100) * 100 : Math.round(mm));
        const clamp = (s: { widthMm: number; depthMm: number }, magnetMm = 0) => {
          if (!disc) return { widthMm: tenth(s.widthMm, magnetMm), depthMm: tenth(s.depthMm, magnetMm) };
          const v = tenth(Math.abs(s.widthMm - box.widthMm) >= Math.abs(s.depthMm - box.depthMm) ? s.widthMm : s.depthMm, magnetMm);
          return { widthMm: v, depthMm: v };
        };
        return { ref, axes: { width: true, depth: true, uniform: disc }, clamp, centre: p.position, rotation: p.rotation || 0, size: box, outset: stageGripOutset(p.stage, box) };
      }
      // A rounded or bowed rectangle stretches by its BOX (the host shapes the plain rectangle again
      // at the new size); any other shape is re-drawn in the area tool.
      const size = stageRect(p.stage) ?? (stageShapeOf(p.stage) && plainRect(p.stage) ? stageBox(p.stage) : null);
      if (!size) return null;
      const pullTo = lengthSnapper(stageDeckTypes(p.stage, deckOf));
      const snap = (mm: number, magnetMm: number) => Math.max(100, pullTo(mm, { magnetMm }));
      const clamp = (s: { widthMm: number; depthMm: number }, magnetMm = 0) => ({ widthMm: snap(s.widthMm, magnetMm), depthMm: snap(s.depthMm, magnetMm) });
      return { ref, axes: { width: true, depth: true, uniform: false }, clamp, centre: p.position, rotation: p.rotation || 0, size, outset: stageGripOutset(p.stage, size) };
    }
    // A flower area is any size, in whole centimetres; its outline stretches with its box.
    if (p && flowerAreaIn(p)) {
      const whole = (mm: number) => Math.max(100, Math.round(mm / 10) * 10);
      const box = footprintBounds(placementFootprint(p));
      // By its box's corners, as a rug: the middle of a side is where it bends (./area-side-grips.tsx).
      return { ref, axes: { width: true, depth: true, uniform: false, corners: true }, clamp: (s: { widthMm: number; depthMm: number }) => ({ widthMm: whole(s.widthMm), depthMm: whole(s.depthMm) }), centre: p.position, rotation: p.rotation || 0, size: p.sizeMm ?? { widthMm: box.w, depthMm: box.h } };
    }
    const r = p ? resolve(p.variantId) : undefined;
    // Not a stretch item (a carpet has corners of its own), nothing on a table, nothing on a wall —
    // and not a block of chairs, whose size is its rows (its bar's "שורות").
    if (!p || !r || r.sizing === "stretch" || r.anchor !== "free" || p.tableId || p.rows) return null;
    const axes = resizeAxes(r.product);
    if (!axes) return null;
    const product = r.product;
    const clamp = (s: { widthMm: number; depthMm: number }) => clampSize(product, s);
    return { ref, axes, clamp, centre: p.position, rotation: p.rotation || 0, size: p.sizeMm ?? catalogBox(product) };
  }, [selection, doc, reach]);

  /** The one selected flower area, whose sides bend: not a locked one, nor while its outline is drawn again. */
  const bendingArea = useMemo(() => {
    if (drawArea || selection.length !== 1 || selection[0].kind !== "placement") return null;
    const p = doc.placements.find((x) => x.id === selection[0].id);
    return p && !p.locked && flowerAreaIn(p) ? p : null;
  }, [drawArea, selection, doc.placements]);
  /** The one selected stage, for its edge items' grips and its bare stretches. */
  // A lone STANDALONE banquette picked, with a sofa on a side: its sofa slides along it (§2.1). Not a
  // banquette laid along a shape (its cushions follow the shape's spine), nor a locked one.
  const sofaBench = useMemo(() => {
    if (selection.length !== 1 || selection[0].kind !== "placement") return null;
    const p = doc.placements.find((x) => x.id === selection[0].id);
    if (!p || p.locked || p.stage || (p.scale ?? 1) !== 1) return null;
    const lay = standaloneBench(p, benchOf);
    if (!lay || lay.shaped) return null;
    return lay.back.kind === "sofa" || lay.front.kind === "sofa" ? { p, lay } : null;
  }, [selection, doc]);
  // A lone קאנט picked on a table with more than one side: its sides are drawn as lines to click —
  // its table's, or its block's outline's (EVE-160, kantRunIn).
  const kantSides = useMemo(() => {
    if (!onSetEdgeSides || selection.length !== 1 || selection[0].kind !== "placement") return null;
    const p = placementById.get(selection[0].id);
    if (!p || p.locked || p.stage || !p.tableId) return null;
    if (resolve(p.variantId)?.product.category !== KANT_CATEGORY) return null;
    const run = kantRunIn(doc, p);
    return run ? { p, run } : null;
  }, [selection, placementById, doc, onSetEdgeSides]);
  const edgingStage = useMemo(() => {
    if (selection.length !== 1 || selection[0].kind !== "placement") return null;
    const p = doc.placements.find((x) => x.id === selection[0].id);
    // A locked stage's flights are not slid either (the /halls rule: "no stairs drag").
    return p?.stage && !p.locked ? (p as StagePlacement) : null;
  }, [selection, doc]);
  const edgingGaps = useMemo(
    () =>
      edgingStage
        ? edgeGaps(edgingStage, deckOf, stageWallDistance?.(edgingStage.id) ?? ((q) => nearestWall(plan.structure, q)?.distanceMm ?? Infinity))
        : [],
    [edgingStage, plan.structure, stageWallDistance],
  );

  /** Stairs (banquettes, barriers) of DIFFERENT stages that run on into each other along one line —
   *  two stages pushed flush and grouped — drawn as ONE run (lib/design-document/edge-runs.ts): the
   *  runs, in room coordinates, and the items each stage then leaves out of its own drawing. Nothing
   *  to join with one stage. */
  // The corners banquettes of two stages make between them (an outside corner's seat, an inside corner's
  // mitre), and the loose banquettes that touch (D6) — both derived per placement object.
  // One memo per canvas: the studio's and a drawer's or a proposal's canvas, open together, would otherwise
  // keep replacing each other's.
  const [joinMemos] = useState(() => ({ stage: joinsMemo(false), loose: joinsMemo(true) }));
  const benchJoins = useMemo(() => {
    const stages = doc.placements.filter((p): p is StagePlacement => !!p.stage);
    const stageMembers = stages.length > 1 ? stages.flatMap((p) => stageEdgeMembers(p, deckOf)) : [];
    const loose = doc.placements.flatMap((p) => {
      const m = cachedLooseBench(p);
      return m ? [m] : [];
    });
    const joins = joinMemos.loose(loose);
    // What the loose drawing needs of the placements it covers, held while those objects are the same.
    const ids = new Set(joins.ids);
    return { stage: joinMemos.stage(stageMembers), loose: joins, looseMembers: loose.filter((m) => ids.has(m.stageId)), loosePlacements: ids.size ? doc.placements.filter((p) => ids.has(p.id)) : EMPTY_PLACEMENTS };
  }, [doc.placements, joinMemos]);
  const joinedRuns = benchJoins.stage.runs;
  const joinedIds = useMemo(() => joinedItemsByStage(joinedRuns, benchJoins.stage.corners), [joinedRuns, benchJoins.stage.corners]);

  const shapingStage = useMemo(() => {
    if (selection.length !== 1 || selection[0].kind !== "placement") return null;
    const p = doc.placements.find((x) => x.id === selection[0].id);
    // Not a round stage: its rim is dozens of chords, and a grip on each would only dent the curve.
    // Not a locked one: no handles.
    return p?.stage && !p.locked && !stageRect(p.stage) && !p.stage.smooth?.length ? (p as StagePlacement) : null;
  }, [selection, doc]);
  /** The stage as it stood when a drag of its corner or side began. */
  const shapingFrom = useRef<StagePlacement | null>(null);
  // Keyed on the deck list, which a reshape carries over untouched — not on the stage, which is a new
  // object every frame of a drag.
  const shapingDecks = shapingStage?.stage.decks;
  const shapingSnap = useMemo(() => {
    if (!shapingDecks) return null;
    const pullTo = lengthSnapper(stageDeckTypes({ outline: [], front: 0, decks: shapingDecks }, deckOf));
    return (mm: number, magnetMm: number) => pullTo(mm, { magnetMm });
  }, [shapingDecks]);

  const isSel = (kind: SelectionKind, id: string) => selection.some((r) => r.kind === kind && r.id === id);

  // A reserve table's name ("R", "R1"… — reserveLabels, EVE-175), by table id: it is drawn where a
  // number would be. Off the tables and groups alone, so a placement's drag never recomputes it.
  const reserveOf = useMemo(() => reserveLabels({ tables: doc.tables, groups: doc.groups }), [doc.tables, doc.groups]);

  // A group of tables read as the ONE larger table the designer said it is: its frame (its first
  // member's facing), the box its members occupy between them in that frame, the number they share,
  // and the chairs that go round the outside of the lot — round the members' REAL shapes where they
  // stand (lib/design-document/block.ts), the seams between them left empty, their blocked sides
  // kept, the whole ring turning with the block.
  /** What a table standing alone writes on itself: a reserve table's name, its number, or nothing. */
  const numberOf = (t: DesignTable) => reserveOf.get(t.id) ?? (!t.unnumbered && t.number > 0 ? t.number : null);
  /** Something is drawn standing on this table, so its label goes over the dressing. */
  const isDressed = (tableId: string) => layerVisible.table && (sorted.chipsByTable.get(tableId)?.length ?? 0) > 0;
  const tableGroups = useMemo(() => {
    return (doc.groups ?? [])
      .map((g) => {
        const tables = doc.tables.filter((t) => t.groupId === g.id);
        const block = tableBlock(tables);
        if (!block) return null; // a group of stages is not a table and carries no number
        // The number it SHOWS (numberedUnits' rule): the group's, else its lowest numbered member's;
        // none at all when every table in it is out of the numbering.
        const numbered = tables.filter((t) => !t.unnumbered);
        return {
          id: g.id,
          number: numbered.length === 0 ? null : (g.number ?? Math.min(...numbered.map((t) => t.number))),
          /** A block of reserve tables is named R (or R1…) where its number would be. */
          reserve: reserveOf.get(tables[0].id),
          centre: block.centre,
          /** Where its ONE number goes: on the tables, not the box's middle (blockLabelRoom). */
          label: blockLabelRoom(block),
          // The number is sized by a TABLE's short side, not the block's box: the box of a ח of three
          // is two metres deep and its band is ninety centimetres.
          shortMm: Math.max(...tables.map((t) => {
            const b = footprintBounds(tableFootprint(t));
            return Math.min(b.w, b.h);
          })),
          rotation: block.rotation,
          widthMm: block.widthMm,
          depthMm: block.depthMm,
          block,
          tables,
          /** The chair its ring is laid in — its first member's, as its frame is. */
          chair: blockChair(tables[0]),
          seats: groupSeats(doc, g.id),
          seated: groupSeated(doc, g.id),
          selected: tables.some((t) => isSel("table", t.id)),
        };
      })
      .filter((g): g is NonNullable<typeof g> => g !== null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, selection, reserveOf]);

  // Every ring of chairs on the plan, in the frame it is drawn in. A grouped table's chairs belong
  // to the GROUP — the seam between two tables pushed together is not a place anyone sits, and the
  // seats it would have held move to the outside where they really are.
  const seating = useMemo(() => {
    // `forTable` is what lets the merged pass below draw a table's own chairs immediately under that
    // table, wherever in the stack it has been put. A GROUP's ring belongs to no single member, so it
    // keeps a pass of its own.
    const rings: { key: string; transform: string; seats: Seat[]; look?: ChairLook; forTable: boolean }[] = [];
    for (const t of doc.tables) {
      if (t.groupId || !t.seats) continue;
      // Remembered per table: a moved table is a new object and seats itself again; the rest keep
      // their rings (and the one chair-look object each), and the memoised SeatRing skips the frame.
      const { seats, look } = cachedRing(t);
      rings.push({
        key: t.id,
        // Flipped with its table: the chairs are drawn in the table's own frame, so a mirrored ח
        // seats the side it is actually open on.
        transform: `translate(${t.position.x} ${t.position.y})${t.rotation ? ` rotate(${t.rotation})` : ""}${t.mirrored ? ` ${MIRROR_TRANSFORM}` : ""}`,
        seats,
        look,
        forTable: true,
      });
    }
    for (const g of tableGroups) {
      if (!g.seats) continue;
      rings.push({
        key: g.id,
        // In the block's own frame, so the ring turns with the block.
        transform: `translate(${g.centre.x} ${g.centre.y})${g.rotation ? ` rotate(${g.rotation})` : ""}`,
        seats: blockSeats(g.block, g.seats, g.chair),
        look: g.chair,
        forTable: false,
      });
    }
    return rings;
  }, [doc.tables, tableGroups]);

  /** Each table's ring of chairs, by table id — the rings for GROUPS are drawn in their own pass,
   *  since a group's chairs belong to no single one of its members. */
  const seatRingByTable = useMemo(
    () => new Map(seating.filter((r) => r.forTable).map((r) => [r.key, r])),
    [seating],
  );
  /** Each group's ring of chairs, by group id… */
  const groupRingById = useMemo(
    () => new Map(seating.filter((r) => !r.forTable).map((r) => [r.key, r])),
    [seating],
  );
  /** Each block's ONE cloth, by group id — only the blocks dressed alike (blockClothOf). */
  // Read off tableGroups, whose frame each block already has (PR #75 review: no second blockFrame).
  const blockClothById = useMemo(() => {
    const out = new Map<string, BlockClothView>();
    for (const g of tableGroups) {
      const view = cachedBlockCloth(g.tables, (id) => sorted.coverByTable.get(id), g.block);
      if (view) out.set(g.id, view);
    }
    return out;
  }, [tableGroups, sorted]);
  // A block's place settings, laid round the block's ring in the room (EVE-132) — drawn over its LAST
  // member in the stack (`lastOfGroup` below), so no member's top paints over the settings laid on it.
  // Each view is remembered under its block's first member (blockSettingView): a drag frame hands
  // every other block's memo'd layer the same one.
  const groupSettingById = useMemo(() => {
    const out = new Map<string, BlockSettingView>();
    for (const g of tableGroups) {
      const view = blockSettingView(g.tables, g.seats, g.chair, catalogVersion);
      if (view) out.set(g.id, view);
    }
    return out;
  }, [tableGroups]);
  // A lone table's id as the one-element list its setting layer is handed — one array per id, so the
  // memo'd layer is not re-rendered by a fresh one every pass.
  const soloIdsCache = useRef(new Map<string, readonly string[]>());
  const soloIds = (id: string): readonly string[] => {
    let ids = soloIdsCache.current.get(id);
    if (!ids) soloIdsCache.current.set(id, (ids = [id]));
    return ids;
  };
  /** Where place settings are drawn on the plan: with no plane chosen and in the עיצוב שולחן plane — a
   *  napkin let go on a table used to join its set and show NOTHING until that plane was picked (Alik,
   *  2027-01-01). The table being dressed draws its own over the scrim (DressingOverlay's `setting`). */
  const settingsShown = (tableId: string) => layerVisible.table && (!activeLayer || activeLayer === "table") && !dressingIds.has(tableId);
  /** How a setting layer stands: seen from afar while its table is one of a few selected, and outside
   *  the עיצוב שולחן plane taking the pointer on the picked piece alone. */
  const fewSelected = selection.length <= 12;
  const settingStance = (ids: readonly string[]) => ({
    always: fewSelected && ids.some((id) => isSel("table", id)),
    pickedOnly: activeLayer !== "table",
  });
  // Every look any table's setting draws, defined ONCE for the canvas (SettingLookDefs).
  const settingDefsPrefix = "eve-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const allSettingLooks = new Map<string, PieceLookSpec>();
  for (const t of doc.tables) if (t.setting?.pieces.length) for (const [k, v] of cachedSettingLooks(t.setting)) allSettingLooks.set(k, v);
  for (const g of groupSettingById.values()) for (const [k, v] of cachedSettingLooks(g.setting)) allSettingLooks.set(k, v);
  const settingLooksKey = [...allSettingLooks.keys()].join("\n");

  // JOINED RUGS (EVE-128, lib/studio/rug-join.ts): grouped rugs that touch are one surface — each
  // member drawn as its plain fill, the join once over the LAST of them in the DRAWN order (lastOfJoin,
  // beside `drawOrder` below). planRugJoins keeps them per placements array and catalog version, and
  // rugJoins per group by its members' identity, so a drag frame re-derives one join, not every one.
  const joins = planRugJoins(doc.placements);
  /** …and the member it is drawn under: the group's lowest table in the floor stack, so the whole
   *  block stands on its chairs rather than the chairs standing on it. */
  const firstOfGroup = useMemo(() => {
    const out = new Map<string, string>();
    for (const entry of stack) {
      if (entry.ref.kind !== "table") continue;
      const g = tableById.get(entry.ref.id)?.groupId;
      if (g && !out.has(g)) out.set(g, entry.ref.id);
    }
    return out;
  }, [stack, tableById]);
  /** …and the member after which its one cloth's outer crease is drawn (BlockClothEdge): its highest
   *  table in the stack — over every top of the block, under whatever the designer stacked above it
   *  (PR #75 review: drawn after the whole stack it ran through a neighbour's fabric). The block's
   *  place settings go in there too (EVE-132). */
  const lastOfGroup = useMemo(() => {
    const out = new Map<string, string>();
    for (const entry of stack) {
      if (entry.ref.kind !== "table") continue;
      const g = tableById.get(entry.ref.id)?.groupId;
      if (g) out.set(g, entry.ref.id);
    }
    return out;
  }, [stack, tableById]);

  // One live group drag: every selected item's position, frozen the moment the gesture crosses the
  // threshold, so the whole group is re-derived each frame from one shared delta off fixed origins
  // rather than drifting from repeated relative nudges. Mirrors PlanCanvas's own group drag.
  //
  // `box` is the whole selection's own bounding box, frozen with the origins — and it is what makes
  // a group drag SNAP. The omission this used to carry ("no alignment pull while several things
  // move together") had the right reason and drew the wrong conclusion: snapping each MEMBER would
  // indeed shear the group apart, so nothing was snapped and a block of four stages could not be
  // put against a wall or in line with anything. Snapping the BOX cannot shear anything — it yields
  // one delta, every member takes it, and the arrangement inside the box is untouched.
  const groupDrag = useRef<{
    start: Point;
    box: SnapBox;
    turned?: { x: number; y: number; shape: BoxShape };
    solid?: string;
    /** A block of TABLES meets the next table at their chairs: the room its members' rings take up,
     *  about the box's centre (tableHold, snap.ts FlushExtent). */
    flush?: FlushExtent;
    snapshot: { ref: SelectionRef; origin: Point }[];
  } | null>(null);

  /** Each table group by id, for its ring (tableHold). */
  const tableGroupById = useMemo(() => new Map(tableGroups.map((g) => [g.id, g])), [tableGroups]);
  /** A table's HOLD (QA MG-16): the room it and its chairs take up together (lib/studio/seat-ring.ts)
   *  — a lone table's own ring, a grouped table's its BLOCK's — or undefined for one with no chairs,
   *  whose top is its hold. What the magnet holds a table off everything by, and where the flush
   *  snap between two tables meets: where their chairs meet. The spacing tool, the tape, the
   *  clearance halos and the printed figures still measure table edge to table edge. */
  const tableHold = (t: DesignTable): HoldBox | undefined => {
    if (t.groupId) {
      const g = tableGroupById.get(t.groupId);
      const ring = g ? groupRingById.get(g.id) : undefined;
      return g && ring?.seats.length ? blockHold(g, ring.seats, g.chair) : undefined;
    }
    return t.seats ? cachedHold(t) : undefined;
  };
  const holdOfRef = (r: SelectionRef): HoldBox | undefined => {
    if (r.kind !== "table") return undefined;
    const t = tableById.get(r.id);
    return t ? tableHold(t) : undefined;
  };

  /** What a drag of `cargo` lines up WITH: everything on screen but the cargo itself — and nothing
   *  OVERHEAD unless overhead things are being carried. A chandelier is not on the floor: a table has
   *  no business squaring up to one, and the one hung over the table being dragged is carried to the
   *  table's new place every frame (the reducer's settleHung), so as a reference it stood exactly
   *  where the table had just been and held it there — the table moved in 6px jumps and landed short
   *  of where it was let go. A pendant over a table in the cargo is never a reference either.
   *
   *  `solid` is the cargo's own kind (collide.ts): a box of that kind is marked `flush`, and meeting
   *  it edge to edge is claimed before any other line within reach (snap.ts snapPoint) — a stage
   *  dragged a few centimetres short of the stage beside it no longer snaps to a table's edge
   *  across the room instead, leaving the gap. */
  const snapBoxesFor = (cargo: readonly SelectionRef[], solid?: string): SnapBox[] => {
    const inCargo = (r: SelectionRef) => cargo.some((x) => sameRef(x, r));
    const overheadCargo = cargo.some((r) => r.kind === "placement" && placementById.get(r.id)?.layer === "ceiling");
    const cargoTables = new Set(cargo.filter((r) => r.kind === "table").map((r) => r.id));
    // A carpet laid OVER something carried (Placement.cover, lib/studio/cover.ts) is re-laid onto it
    // every frame (the reducer's settleCovers) — as a reference it stood where its stage had just
    // been, and the stage lurched in steps and stopped short of its neighbour, held by its own carpet.
    const cargoIds = new Set(cargo.filter((r) => r.kind !== "table").map((r) => r.id));
    // A banquette on the floor carried alone meets a STAGE's banquettes end to end or at a right angle
    // — the stage's banquette continued off the stage, or a ר (bug round 2026-11-21 §2.2): each of
    // their strips is a flush reference, as another loose banquette already is.
    const loneBench = cargo.length === 1 && cargo[0].kind === "placement" ? placementById.get(cargo[0].id) : undefined;
    const stageBenchBoxes: SnapBox[] =
      loneBench && !loneBench.stage && standaloneBench(loneBench, benchOf)
        ? doc.placements.flatMap((sp) =>
            sp.stage
              ? (sp.stage.stairs ?? []).flatMap((st) => {
                  const sh = st.kind === "bench" ? edgeItemShape(sp.stage!, st, deckOf) : null;
                  if (!sh) return [];
                  const pts = sh.polygon.map((q) => toRoom(sp as StagePlacement, q));
                  const xs = pts.map((q) => q.x);
                  const ys = pts.map((q) => q.y);
                  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
                  return [{ x: (x0 + x1) / 2, y: (y0 + y1) / 2, widthMm: x1 - x0, depthMm: y1 - y0, flush: true }];
                })
              : [],
          )
        : [];
    return [...stageBenchBoxes, ...alignTo
      .filter((m) => {
        if (inCargo(m.ref)) return false;
        if (m.ref.kind !== "placement") return true;
        const p = placementById.get(m.ref.id);
        if (p?.cover && cargoIds.has(p.cover.stageId ?? p.cover.featureId ?? "")) return false;
        if (p?.layer !== "ceiling") return true;
        return overheadCargo && !(p.over && cargoTables.has(p.over));
      })
      .map((m) => {
        if (!solid || m.solid !== solid) return m.box;
        // A table is met at its chairs (tableHold): its ring is the edge the next table goes to.
        const hold = holdOfRef(m.ref);
        return { ...m.box, flush: true, ...(hold ? { flushBox: hold } : {}) };
      })];
  };

  /** The canvas's snap for a box being dragged — or, for a thing standing AT AN ANGLE among things
   *  at the same angle, the snap in their common frame on their true sizes (snap.ts snapTurned): by
   *  its turned box, a 30° stage snapped "flush" stood 232mm off the 30° stage beside it. No guide
   *  lines for that one — the canvas draws them along the room's axes. */
  const snapBox = (ctx: CanvasLayerContext, p: Point, self: SnapBox | undefined, boxes: SnapBox[], flush?: FlushExtent): Point => {
    const turned = self?.shape;
    if (!freeDrag.current && turned && !turned.round) {
      const at = snapTurned(p, turned, boxes, ctx.mm(SNAP_TOL_PX));
      if (at) {
        ctx.endSnap();
        return at;
      }
    }
    return snapUnlessFree(ctx, p, { boxes, self: self && { widthMm: self.widthMm, depthMm: self.depthMm, ...(flush ? { flush } : {}) } });
  };

  /** Whether this gesture has travelled far enough to be a deliberate move: until then nothing
   *  snaps, pulls or magnets. A click is rarely still — a few pixels of wobble crossed the drag
   *  threshold, and the snap then pulled the item up to 6px (the hang pull 14px) onto the line of
   *  the table next to it, so a click on a chandelier relinked it to another table. Latched: once
   *  past, the snaps stay on for the rest of the gesture, even back near where it started. */
  const travelled = useRef(false);
  const TRAVEL_PX = 10;

  /** THE NO-OVERLAP RULE, frozen for one gesture: the movers as they stood when it began, the
   *  obstacles they must stay out of, and the pairs that were already overlapping and are therefore
   *  none of this rule's business (lib/studio/collide.ts). Frozen because all three answers have to
   *  be the ones from the start of the drag: the movers are moving, and re-asking "what was already
   *  wrong here" against a position the drag itself just wrote would answer "everything".
   *
   *  Rebuilt per gesture, cleared in endDrag alongside groupDrag. Null when the thing being dragged
   *  is not solid at all — a rug, a centrepiece, a chandelier — which is most of a plan's decor and
   *  costs nothing at all to drag. */
  const solids = useRef<{
    /** Where the gesture began — the dragged item's centre, or the whole selection's. Every delta
     *  below is measured from HERE and not from the live position, which the drag itself is
     *  rewriting frame by frame. */
    origin: Point;
    movers: SolidBox[];
    obstacles: SolidBox[];
    ignore: ReturnType<typeof overlappingAtStart>;
  } | null>(null);

  /** Freeze the collision sets for whatever this gesture is about to move. `refs` is the mover set —
   *  one item, or a whole selection — and `origin` is what its position is measured against. */
  const asSolid = (e: { ref: SelectionRef; box: SnapBox; solid?: string }): SolidBox | null => {
    if (!e.solid) return null;
    // A table is held by its chairs, not its top (tableHold).
    const hold = holdOfRef(e.ref);
    return hold ? { ...hold, solid: e.solid } : { ...e.box, solid: e.solid };
  };

  /** Everything solid on the plan except `exclude` — what a gesture must keep its cargo out of.
   *  Drawn from `alignTo`, not `movable`: a plane held back from the pointer is still furniture
   *  standing in the room, and dropping a deck into the house bar because the bar's plane happened
   *  to be dimmed would be the plan lying about the room. Only a HIDDEN plane is absent, and an item
   *  nobody can see is one nobody is arranging around. */
  const solidObstacles = (exclude: SelectionRef[]): SolidBox[] =>
    alignTo
      .filter((m) => !exclude.some((x) => sameRef(x, m.ref)))
      .map(asSolid)
      .filter((b): b is SolidBox => !!b);

  /** Where a freshly dropped item actually lands: where it was let go, moved off anything solid it
   *  would have been inside. The size and kind come from the rail's drag payload — `dataTransfer`
   *  cannot be read until the drop, which is the whole reason that payload exists. A fresh item has
   *  no history, so nothing is exempt: it may not land overlapping at all. */
  // The bare rod a curtain dragged off the rail would hang on, lit under the drag (QA CR-2) — the
  // armed click's ArmedPane already lit it. Set only when it CHANGES: a dragover fires every few
  // frames, and an equal value is no render.
  const [dragRodId, setDragRodId] = useState<string | null>(null);
  const dragOverAt = (p: Point | null) => {
    const carried = p ? carriedItem() : null;
    const product = carried?.landing === "wall" ? resolve(carried.productId)?.product : undefined;
    const drop = p && product && isCurtainRow(product) ? curtainDropAt(product, p, doc, plan.structure, structure) : null;
    setDragRodId(drop?.kind === "adopt" ? drop.placementId : null);
  };
  const clearedDrop = (p: Point, carried: CarriedItem | null = carriedItem(), free = freeDrag.current): Point => {
    if (!carried?.solid || free) return p;
    const solid = carried.solid;
    // A table with chairs lands where its chairs meet the next table's (QA MG-16).
    const box: SolidBox = carried.ring
      ? { ...ringInRoom(carried.ring, p), solid }
      : {
          x: p.x,
          y: p.y,
          widthMm: carried.widthMm,
          depthMm: carried.depthMm,
          solid,
          // A round one is held off as the circle it is, not as the square round it.
          ...(carried.round ? { shape: { round: true, rotation: 0, widthMm: carried.widthMm, depthMm: carried.depthMm } } : {}),
        };
    // Everything it may not stand in (collide.ts mayOverlap), and the walls.
    const obstacles = [...solidObstacles([]), ...wallObstacles].filter((o) => !mayOverlap(solid, o.solid));
    const clear = pushApart([box], obstacles);
    return { x: p.x + clear.x, y: p.y + clear.y };
  };

  const beginSolids = (refs: SelectionRef[], origin: Point) => {
    const inSet = (r: SelectionRef) => refs.some((x) => sameRef(x, r));
    const movers = movable.filter((m) => inSet(m.ref)).map(asSolid).filter((b): b is SolidBox => !!b);
    // Everything solid and every wall — less what none of the movers is held off, so a frame never
    // looks at a pair that may overlap. Collected ONCE, here: a frame costs a box test per pair.
    const obstacles = movers.length ? [...solidObstacles(refs), ...wallObstacles].filter((o) => movers.some((m) => !mayOverlap(m.solid, o.solid))) : [];
    return { origin, movers, obstacles, ignore: overlappingAtStart(movers, obstacles) };
  };

  /** The delta that keeps this gesture's movers out of everything solid, given where the drag has
   *  taken them. Zero when nothing being dragged is solid, or nothing is in the way — which is the
   *  usual frame, and costs one empty loop. */
  const clearOf = (target: Point, reachMm: number): Point => {
    const s = solids.current;
    if (!s || s.movers.length === 0 || freeDrag.current) return { x: 0, y: 0 };
    const dx = target.x - s.origin.x;
    const dy = target.y - s.origin.y;
    const moved = s.movers.map((m) => ({ ...m, x: m.x + dx, y: m.y + dy }));
    // A pair that overlapped when the drag began is exempt only until the drag takes it clear.
    s.ignore.release(moved, s.obstacles);
    // A MAGNET, not a wall (collide.ts nudgeApart): held flush only while the overlap is a few
    // pixels deep, so a drag is never trapped behind the thing it brushed past.
    return nudgeApart(moved, s.obstacles, reachMm, s.ignore);
  };

  /** Alt held during a drag: no snap, no magnet — the item goes exactly where the pointer is. Read
   *  off every pointer move (capture phase, so it is current before any node's own handler runs);
   *  the feature layer's drag hands over no event of its own to read it from. */
  const freeDrag = useRef(false);
  useEffect(() => {
    const read = (e: PointerEvent) => {
      freeDrag.current = e.altKey;
    };
    window.addEventListener("pointermove", read, true);
    window.addEventListener("pointerdown", read, true);
    return () => {
      window.removeEventListener("pointermove", read, true);
      window.removeEventListener("pointerdown", read, true);
    };
  }, []);
  /** The canvas's snap, unless Alt says otherwise — then the guides go out and the point is kept. */
  const snapUnlessFree = (ctx: CanvasLayerContext, p: Point, opts: Parameters<CanvasLayerContext["snap"]>[1]): Point => {
    if (!freeDrag.current) return ctx.snap(p, opts);
    ctx.endSnap();
    return { x: Math.round(p.x), y: Math.round(p.y) };
  };

  /** Everything a drag in progress is moving right now — the pressed item alone on a solo drag, or
   *  the whole snapshot on a group one. Set in moveFor below, the one place that dispatches a move
   *  and therefore knows which things it is about to move, and cleared in endDrag. Read by the floor
   *  pass: what is being dragged is painted LAST, over everything it crosses, so a table carried
   *  across a stage never vanishes under it on the way (see `lifted` below). Handed to the host when
   *  the gesture ends, so it can settle what landed on what (studio-screen's autoStack). */
  const draggingRefs = useRef<SelectionRef[]>([]);

  /** The move handler for one item: the group's shared delta when it is part of a live
   *  multi-selection, otherwise its own snapped move. */
  const moveFor = (ref: SelectionRef, ctx: CanvasLayerContext) => (p: Point, mods?: { alt: boolean }) => {
    // The first frame of a gesture: from here on the planes the gesture cannot be about are held
    // back (see autoPlane) and what it carries is painted on top (see `lifted`). `solids` is set on
    // this same first frame below, so it is the marker.
    if (solids.current === null) {
      setGesturePlane(planeOf(ref));
      const cargo = selection.length > 1 && isSel(ref.kind, ref.id) ? selection : [ref];
      setLifted(cargo.map((r) => `${r.kind}:${r.id}`));
    }
    if (selection.length > 1 && isSel(ref.kind, ref.id)) {
      // The pressed item is selected and draggable, so it is on `movable` and this is never empty —
      // which is what lets the box below be taken without a guard. A locked member of the selection
      // stays where it is: the others move round it.
      const picked = movable.filter((m) => isSel(m.ref.kind, m.ref.id) && !isLocked(m.ref));
      // `start` is the PRESS: the pressed item's own centre as it stood, which is what `p` is the
      // pointer's delta from. The first move's `p` is already past the drag threshold — anchored
      // there, the whole group lagged the pointer by that first step for the rest of the drag.
      const pressed = picked.find((m) => sameRef(m.ref, ref))?.box;
      groupDrag.current ??= {
        start: pressed ? { x: pressed.x, y: pressed.y } : p,
        box: unionBox(picked.map((m) => m.box)),
        // …and, every member standing at one angle, the box they take up in THEIR frame (snapTurned).
        turned: commonFrameBox(picked.map((m) => m.box)),
        // The one solid kind they are (collide.ts) — what they go flush against first.
        solid: new Set(picked.map((m) => m.solid)).size === 1 ? picked[0]?.solid : undefined,
        flush: picked.some((m) => holdOfRef(m.ref)) ? flushAbout(unionBox(picked.map((m) => holdOfRef(m.ref) ?? m.box)), unionBox(picked.map((m) => m.box))) : undefined,
        snapshot: picked.map((m) => ({ ref: m.ref, origin: { x: m.box.x, y: m.box.y } })),
      };
      const { start, box, turned, solid, flush, snapshot } = groupDrag.current;
      solids.current ??= beginSolids(snapshot.map((sn) => sn.ref), { x: box.x, y: box.y });
      draggingRefs.current = snapshot.map((sn) => sn.ref);
      // ONE BOX, SNAPPED ONCE, and the delta it comes back with is handed to every member. That is
      // what keeps the arrangement rigid: the guides light up for the block's own edges and centre —
      // four stages pushed together go against the wall as one deck — and no member is ever pulled
      // off the others. The rest of the selection is dropped from the references, or the block would
      // align to itself and never move at all.
      const moved = { x: box.x + (p.x - start.x), y: box.y + (p.y - start.y) };
      if (!travelled.current && Math.hypot(p.x - start.x, p.y - start.y) >= ctx.mm(TRAVEL_PX)) travelled.current = true;
      let snapped: Point;
      if (!travelled.current) {
        ctx.endSnap();
        snapped = { x: Math.round(moved.x), y: Math.round(moved.y) };
      } else {
        const boxes = snapBoxesFor(snapshot.map((sn) => sn.ref), solid);
        // A block standing at an angle is snapped as the box it is in its OWN frame (snapTurned), the
        // delta carried onto the room's box; anything else as the room's box.
        const at = turned && !freeDrag.current ? { x: turned.x + (p.x - start.x), y: turned.y + (p.y - start.y) } : null;
        const inFrame = at && turned ? snapTurned(at, turned.shape, boxes, ctx.mm(SNAP_TOL_PX)) : null;
        if (at && inFrame) {
          ctx.endSnap();
          snapped = { x: Math.round(moved.x + inFrame.x - at.x), y: Math.round(moved.y + inFrame.y - at.y) };
        } else snapped = snapUnlessFree(ctx, moved, { boxes, self: { widthMm: box.widthMm, depthMm: box.depthMm, ...(flush ? { flush } : {}) } });
      }
      // …and then held flush against anything solid it has only just touched. The snap already
      // offers flush; this keeps it there for the last few pixels without trapping the drag.
      const clear = clearOf(snapped, ctx.mm(NUDGE_REACH_PX));
      const dx = snapped.x - box.x + clear.x;
      const dy = snapped.y - box.y + clear.y;
      onMoveMany(
        snapshot.map((sn) => ({
          kind: sn.ref.kind,
          id: sn.ref.id,
          position: { x: Math.round(sn.origin.x + dx), y: Math.round(sn.origin.y + dy) },
        })),
      );
      return;
    }
    // Aligned against the walls (PlanCanvas's own references) and every OTHER item on the plan —
    // itself excluded, or it would align to where it already is and could never be pulled off. Its
    // own extent goes along too: that is what lets the gap either side of it be measured.
    const own = alignTo.find((m) => sameRef(m.ref, ref));
    const self = own?.box;
    // Two of a kind touching are held FLUSH rather than one sliding a pixel into the other — but
    // only within a few pixels (nudgeApart): push on and the item follows the pointer, overlap and
    // all. Same-kind only, and an overlap that was already there when the drag began is left alone
    // (lib/studio/collide.ts). `self` is this item's box as it stood when the gesture began:
    // beginSolids runs on the first move frame only (??=), before any of this drag's writes landed.
    solids.current ??= beginSolids([ref], self ? { x: self.x, y: self.y } : { x: Math.round(p.x), y: Math.round(p.y) });
    // The travel is measured from that ORIGIN, never from `self`: `self` is the box the previous
    // frame of this same drag wrote, so it asked whether one FRAME had moved 10px — a slow or a
    // corrective drag never snapped or held at all.
    const from = solids.current.origin;
    if (!travelled.current && (!self || Math.hypot(p.x - from.x, p.y - from.y) >= ctx.mm(TRAVEL_PX))) travelled.current = true;
    const early = !travelled.current;
    const hold = self ? holdOfRef(ref) : undefined;
    const snapped = early ? (ctx.endSnap(), { x: Math.round(p.x), y: Math.round(p.y) }) : snapBox(ctx, p, self, snapBoxesFor([ref], own?.solid), hold && self ? flushAbout(hold, self) : undefined);
    const clear = early ? { x: 0, y: 0 } : clearOf(snapped, ctx.mm(NUDGE_REACH_PX));
    let at = { x: snapped.x + clear.x, y: snapped.y + clear.y };
    draggingRefs.current = [ref];
    // A ceiling item carried over a table is held on the table's AXES: its hang point pulls onto
    // the table's centre line along, or across, or both — the middle — when it comes within a few
    // pixels of one, and the line it is on is drawn (HangAxes). Being on the long axis is what a
    // pendant slid along a head table wants; the middle is one place on it, not the only one. Alt
    // lets go, as it does every other pull.
    if (hangSubject && ref.kind === "placement" && ref.id === hangSubject.id) {
      let guide: HangAxisGuide | null = null;
      if (!mods?.alt && !freeDrag.current && !early) {
        const hang = hangPointOf({ ...hangSubject, position: p });
        const frame = hangFrameAt(hangSubject, hang);
        if (frame) {
          const reach = ctx.mm(14);
          const asTable = { position: frame.position, rotation: frame.rotation ?? 0, mirrored: frame.mirrored };
          const local = toTableFrame(asTable, hang);
          const onX = Math.abs(local.x) <= reach;
          const onY = Math.abs(local.y) <= reach;
          if (onX || onY) {
            at = positionHungAt(hangSubject, fromTableFrame(asTable, { x: onX ? 0 : local.x, y: onY ? 0 : local.y }));
            ctx.endSnap();
            guide = { ...frame, x: onX, y: onY };
          }
        }
      }
      setHangGuide(guide);
    }

    if (ref.kind === "table") onMoveTable(ref.id, at);
    else if (ref.kind === "feature") onMoveFeature(ref.id, at);
    else onMovePlacement(ref.id, at);
  };

  const endDrag = (ctx: CanvasLayerContext) => () => {
    // Read BEFORE the reset: these are the things the gesture actually moved. The selection is not
    // the same list — something merely selected alongside a live drag was never moved by it.
    const moved = draggingRefs.current;
    groupDrag.current = null;
    solids.current = null;
    travelled.current = false;
    draggingRefs.current = [];
    setGesturePlane(null);
    setLifted([]);
    setHangGuide(null);
    ctx.endSnap();
    onEndDrag(moved);
  };

  // One live rotate gesture: the pivot, where the sweep began, and every member's starting centre
  // and facing — frozen the moment the drag crosses the threshold, for exactly the reason the group
  // DRAG freezes its origins. Each frame re-derives the whole arrangement from one shared delta off
  // fixed origins; accumulating per-frame deltas instead drifts, and a set of tables that comes back
  // from a 360° sweep no longer square to the room it started square to is drift you cannot undo.
  const rotateGesture = useRef<{
    pivot: Point;
    startDeg: number;
    snapshot: { ref: SelectionRef; origin: Point; rotation: number; own: Point }[];
  } | null>(null);

  /** Everything in the selection that HAS a facing — see the note where the handle is drawn. */
  const rotatableRefs = useMemo(
    () => selection.filter((r) => !lockedKeys.has(`${r.kind}:${r.id}`) && (r.kind !== "placement" || movable.some((m) => sameRef(m.ref, r)))),
    [selection, movable, lockedKeys],
  );

  /** Where the handle goes, and what it says it will turn. Null when there is nothing coherent to
   *  turn — an empty selection, or one holding a cloth or a drape. A locked thing is not turned;
   *  the knob turns the rest of the selection round it. */
  const rotatable = useMemo(() => {
    const turnable = selection.filter((r) => !isLocked(r)).length;
    if (rotatableRefs.length === 0 || rotatableRefs.length !== turnable) return null;
    const boxes = rotatableRefs
      .map((r) => movable.find((m) => sameRef(m.ref, r))?.box)
      .filter((b): b is SnapBox => !!b);
    if (boxes.length !== rotatableRefs.length) return null;
    const b = unionBox(boxes);
    // A lone item's handle rides round with the item, so it stays over the same corner of the thing
    // as it turns — which is what makes the knob feel attached to it. A group's stays north: the box
    // is axis-aligned and has no facing to ride, and a handle that jumped as the box re-fitted
    // itself each frame would be chasing the pointer rather than answering it.
    const only = rotatableRefs.length === 1 ? facingOf(rotatableRefs[0]) : 0;
    // A lone stage's knob stands past whatever stands out from its −y side — its front flight, a
    // banquette — never on it: at the box's edge it sat on the front stairs, and the click meant to
    // pick them turned the stage instead (QA EI-8). The edge items are in the stage's frame, which
    // is the knob's own (it rides round with the stage).
    const lone = rotatableRefs.length === 1 && rotatableRefs[0].kind === "placement" ? doc.placements.find((x) => x.id === rotatableRefs[0].id) : undefined;
    const out = lone?.stage ? -edgeItemReach(lone.stage).minY : 0;
    return {
      pivot: { x: b.x, y: b.y },
      reachMm: Math.max(b.depthMm / 2, out),
      rotationDeg: only,
      count: rotatableRefs.length,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rotatableRefs, selection, movable, doc, structure]);

  /** This ref's current facing, whatever kind of thing it is. */
  function facingOf(ref: SelectionRef): number {
    if (ref.kind === "table") return doc.tables.find((t) => t.id === ref.id)?.rotation ?? 0;
    if (ref.kind === "placement") return doc.placements.find((x) => x.id === ref.id)?.rotation ?? 0;
    return structure.features.find((f) => f.id === ref.id)?.rotationDeg ?? 0;
  }

  const rotateSelection = (deg: number, mods: { alt: boolean; raw: number }) => {
    if (!rotatable) return;
    // ONE item takes the handle's absolute bearing: dragging the knob to the top of the screen
    // points the stage up the room, which is the whole of what a designer means by turning one
    // thing. Nothing has to be frozen for that — the answer depends only on where the pointer is.
    if (rotatableRefs.length === 1) {
      const ref = rotatableRefs[0];
      onRotateMany([{ kind: ref.kind, id: ref.id, position: rotatable.pivot, rotation: deg }]);
      return;
    }
    // SEVERAL take the sweep instead — how far the pointer has travelled since the drag began —
    // because a group has no single bearing to set. The lock therefore goes on the DELTA (see the
    // note on RotateHandle's onRotate): a block already sitting at 7° turns by exactly 90° and is
    // still the block it was, rather than being sheared square to the grid the instant it is
    // touched.
    rotateGesture.current ??= (() => {
      // A GROUP is one unit of "each": a block turned about itself turns about the block's middle,
      // never each member about its own spot (which pulls a head table of two apart at the seam).
      const unitOf = (ref: SelectionRef) => (ref.kind === "table" ? tableById.get(ref.id)?.groupId : ref.kind === "placement" ? placementById.get(ref.id)?.groupId : undefined);
      const unitBoxes = new Map<string, SnapBox[]>();
      for (const ref of rotatableRefs) {
        const u = unitOf(ref);
        const box = movable.find((m) => sameRef(m.ref, ref))?.box;
        if (u && box) unitBoxes.set(u, [...(unitBoxes.get(u) ?? []), box]);
      }
      const unitPivot = new Map([...unitBoxes].map(([u, boxes]) => [u, (({ x, y }) => ({ x, y }))(unionBox(boxes))]));
      // What a TABLE turns about — so a pendant hung over it, turned with it, turns about the same
      // point and stays over it, rather than spinning where it hangs and ending over the floor.
      const tablePivot = new Map<string, Point>();
      for (const ref of rotatableRefs) {
        if (ref.kind !== "table") continue;
        const box = movable.find((m) => sameRef(m.ref, ref))?.box;
        const u = unitOf(ref);
        if (box) tablePivot.set(ref.id, (u && unitPivot.get(u)) || { x: box.x, y: box.y });
      }
      return {
        pivot: rotatable.pivot,
        startDeg: mods.raw,
        snapshot: rotatableRefs.map((ref) => {
          const box = movable.find((m) => sameRef(m.ref, ref))!.box;
          const origin = { x: box.x, y: box.y };
          const u = unitOf(ref);
          const hungOver = ref.kind === "placement" ? placementById.get(ref.id) : undefined;
          const overPivot = hungOver?.layer === "ceiling" && hungOver.over ? tablePivot.get(hungOver.over) : undefined;
          return { ref, origin, rotation: facingOf(ref), own: overPivot ?? ((u && unitPivot.get(u)) || origin) };
        }),
      };
    })();
    const { pivot, startDeg, snapshot } = rotateGesture.current;
    const delta = mods.alt ? mods.raw - startDeg : constrainAngleDeg(mods.raw - startDeg);
    onRotateMany(
      snapshot.map((sn) => {
        // EACH ABOUT ITSELF: a loose item's position is the one it started at, untouched, and a
        // block's members swing about the block's own middle. A room of tables turned a quarter
        // turn is a room of tables each facing a new way — not a room whose tables have all been
        // swept round the middle of the hall onto somebody else's spot. Same delta, same one undo,
        // and the only difference is what each thing turns about.
        const about = spin === "each" ? sn.own : pivot;
        const moved = fromLocalFrame(toLocalFrame(sn.origin, about, 0), about, delta);
        return {
          kind: sn.ref.kind,
          id: sn.ref.id,
          position: { x: Math.round(moved.x), y: Math.round(moved.y) },
          rotation: sn.rotation + delta,
        };
      }),
    );
  };

  /** Press and click, with the group-preserving rules PlanCanvas settled on: shift toggles, a plain
   *  PRESS on something already in a multi-selection leaves the group alone (or the drag it is about
   *  to start would find a selection of one), and the CLICK that follows a press which never moved
   *  collapses back to just that item. */
  const pressFor = (ref: SelectionRef) => (additive: boolean) => {
    if (additive) return; // the click phase toggles — a shift-press must not toggle twice
    if (selection.length > 1 && isSel(ref.kind, ref.id)) return;
    onSelect(ref, false);
  };
  const clickFor = (ref: SelectionRef) => (additive: boolean) => onSelect(ref, additive);

  /** What a right-click on a node is about: the selection when the node is in it, else the node
   *  alone — selected on the spot, so the menu and the plan agree about what is being acted on.
   *  Held in a ref for the canvas's own contextmenu handler, which fires on the same event, before
   *  the selection it just changed has rendered. */
  const contextRefs = useRef<SelectionRef[] | null>(null);
  /** …and when the right-click landed on an edge item of the selected stage, which one. */
  const edgeContext = useRef<{ stageId: string; itemId: string } | null>(null);
  const contextFor = (ref: SelectionRef) => () => {
    if (isSel(ref.kind, ref.id)) contextRefs.current = selection;
    else {
      contextRefs.current = [ref];
      onSelect(ref, false);
    }
  };

  // THE NODES' HANDLERS NEVER CHANGE IDENTITY. Every node on the plan is memoised, and a prop that
  // is a fresh closure each render would undo that — so each node is handed ONE DragProps object for
  // its lifetime (nodeProps, below), whose methods read this render's closures through `hostRef` at
  // call time. A node that skipped a render still drives the current gesture, and a frame of a drag
  // re-renders the thing being dragged and nothing else.
  const ctxRef = useRef<CanvasLayerContext | null>(null);
  /** Where a nudgeable thing stands now (a feature by its absolute place, like a drag). */
  const nudgeAt = (r: SelectionRef): Point | undefined =>
    r.kind === "table"
      ? tableById.get(r.id)?.position
      : r.kind === "placement"
        ? placementById.get(r.id)?.position
        : (() => {
            const f = structure.features.find((x) => x.id === r.id);
            return f ? { x: f.x, y: f.y } : undefined;
          })();
  /** Step everything selected that a drag would move — live plane, unlocked — by (dx, dy): one
   *  moveMany, one settle, one undo entry. False when nothing selected can move. The page's arrows
   *  reach it through `nudgeRef`; a focused node's arrows through `hostNow.nudge`. */
  const nudgeSelection = (dx: number, dy: number): boolean => {
    const moves = movable
      .filter((m) => isSel(m.ref.kind, m.ref.id) && !isLocked(m.ref))
      .flatMap((m) => {
        const p = nudgeAt(m.ref);
        return p ? [{ kind: m.ref.kind, id: m.ref.id, position: { x: Math.round(p.x + dx), y: Math.round(p.y + dy) } }] : [];
      });
    if (moves.length === 0) return false;
    onMoveMany(moves);
    onEndDrag(moves.map((m) => ({ kind: m.kind, id: m.id })));
    return true;
  };
  const hostNow = {
    press: pressFor,
    click: clickFor,
    context: contextFor,
    move: (ref: SelectionRef, p: Point, mods?: { alt: boolean }) => {
      const c = ctxRef.current;
      if (c) moveFor(ref, c)(p, mods);
    },
    end: () => {
      const c = ctxRef.current;
      if (c) endDrag(c)();
    },
    /** An arrow-key step. Discrete, so it closes its own history entry immediately. */
    nudge: (ref: SelectionRef, pos: Point) => {
      // A step of something selected steps the whole selection — a block of tables is one thing,
      // and an arrow that moved only the focused half pulled it apart.
      const from = nudgeAt(ref);
      if (from && isSel(ref.kind, ref.id) && nudgeSelection(pos.x - from.x, pos.y - from.y)) return;
      if (ref.kind === "table") onMoveTable(ref.id, pos);
      else if (ref.kind === "feature") onMoveFeature(ref.id, pos);
      else onMovePlacement(ref.id, pos);
      onEndDrag();
    },
    endGesture: (moved?: SelectionRef[]) => onEndDrag(moved),
    focusTable: (id: string) => onFocusTable?.(id),
    resizePlacement: (id: string, sizeMm: { widthMm: number; depthMm: number }, position: Point) => onResizePlacement(id, sizeMm, position),
    bowPlacement: (id: string, bows: RugBows | null) => onBowPlacement?.(id, bows),
    cornerPlacement: (id: string, corners: RugCorners | null) => onCornerPlacement?.(id, corners),
    outlinePlacement: (id: string, shape: { outline: Point[]; edgeCurves: (EdgeCurve | null)[]; holes?: Point[][] }, position: Point, rotation: number) => onOutlinePlacement?.(id, shape, position, rotation),
    printPlacement: (id: string, print: RugPrint) => onPrintPlacement?.(id, print),
    selectPlacement: (id: string, additive: boolean) => onSelect({ kind: "placement", id }, additive),
    spanPlacement: (id: string, span: WallSpan) => onSpanPlacement(id, span),
    railPlacement: (id: string, rail: Rail) => {
      if (onRailPlacement) onRailPlacement(id, rail);
      else if (rail.type === "wall") onSpanPlacement(id, { wallId: rail.wallId, from: rail.from, to: rail.to });
    },
    settingPress: (tableId: string, pieceId: string, place: number) => settingPieces?.press(tableId, pieceId, place),
    settingDrag: (tableIds: string[], setting: PlaceSetting) => settingPieces?.drag(tableIds, setting),
    settingEnd: () => settingPieces?.end(),
  };
  const hostRef = useRef(hostNow);
  useLayoutEffect(() => {
    hostRef.current = hostNow;
    if (nudgeRef) nudgeRef.current = nudgeSelection;
  });
  /** The host's own callbacks with one identity each, for the node props that are not a drag. */
  const stable = useMemo(
    () => ({
      endGesture: (moved?: SelectionRef[]) => hostRef.current.endGesture(moved),
      focusTable: (id: string) => hostRef.current.focusTable(id),
      resizePlacement: (id: string, sizeMm: { widthMm: number; depthMm: number }, position: Point) => hostRef.current.resizePlacement(id, sizeMm, position),
      bowPlacement: (id: string, bows: RugBows | null) => hostRef.current.bowPlacement(id, bows),
      cornerPlacement: (id: string, corners: RugCorners | null) => hostRef.current.cornerPlacement(id, corners),
      outlinePlacement: (id: string, shape: { outline: Point[]; edgeCurves: (EdgeCurve | null)[]; holes?: Point[][] }, position: Point, rotation: number) => hostRef.current.outlinePlacement(id, shape, position, rotation),
      printPlacement: (id: string, print: RugPrint) => hostRef.current.printPlacement(id, print),
      selectPlacement: (id: string, additive: boolean) => hostRef.current.selectPlacement(id, additive),
      spanPlacement: (id: string, span: WallSpan) => hostRef.current.spanPlacement(id, span),
      railPlacement: (id: string, rail: Rail) => hostRef.current.railPlacement(id, rail),
      settingPress: (tableId: string, pieceId: string, place: number) => hostRef.current.settingPress(tableId, pieceId, place),
      settingDrag: (tableIds: string[], setting: PlaceSetting) => hostRef.current.settingDrag(tableIds, setting),
      settingEnd: () => hostRef.current.settingEnd(),
    }),
    [],
  );
  // The handlers every setting layer gets, one identity each (memo'd layers); none when the host
  // takes no setting edits (the hall pass, the meeting).
  const settingHandlersOf = (c: CanvasLayerContext) =>
    settingPieces ? { clientToMm: c.clientToMm, onPress: stable.settingPress, onDrag: stable.settingDrag, onEnd: stable.settingEnd } : {};
  // Present only when the host takes a double-click — the nodes read its presence as the affordance.
  const focusTable = onFocusTable ? stable.focusTable : undefined;
  const dragCache = useRef(new Map<string, DragProps>());
  const nodeProps = (ref: SelectionRef, movableItem = true): DragProps => {
    const key = `${ref.kind}:${ref.id}:${movableItem ? "m" : "s"}`;
    let d = dragCache.current.get(key);
    if (!d) {
      const r: SelectionRef = { kind: ref.kind, id: ref.id };
      d = {
        onPress: (additive) => hostRef.current.press(r)(additive),
        onClick: (additive) => hostRef.current.click(r)(additive),
        onContext: () => hostRef.current.context(r)(),
        ...(movableItem
          ? {
              onMove: (p: Point, mods?: { alt: boolean }) => hostRef.current.move(r, p, mods),
              onEnd: () => hostRef.current.end(),
              onNudge: (pos: Point) => hostRef.current.nudge(r, pos),
            }
          : {}),
      };
      dragCache.current.set(key, d);
    }
    return d;
  };

  /** An item on a table, outside its focus mode: pressed, it takes hold of its table; clicked, it is
   *  picked itself (see the chips layer). One object per item for its lifetime, like nodeProps. */
  const chipProps = (chipId: string, tableId: string): DragProps => {
    const key = `chip:${chipId}:${tableId}`;
    let d = dragCache.current.get(key);
    if (!d) {
      const chip: SelectionRef = { kind: "placement", id: chipId };
      const table: SelectionRef = { kind: "table", id: tableId };
      d = {
        onPress: (additive) => hostRef.current.press(table)(additive),
        onClick: (additive) => hostRef.current.click(chip)(additive),
        onContext: () => hostRef.current.context(chip)(),
        onMove: (p: Point, mods?: { alt: boolean }) => hostRef.current.move(table, p, mods),
        onEnd: () => hostRef.current.end(),
      };
      dragCache.current.set(key, d);
    }
    return d;
  };

  const liftedKeys = new Set(raised ? [...raised, ...lifted] : lifted);
  // The floor in the order it is DRAWN: what is being dragged (`lifted`) or `raised` after the rest.
  const drawOrder = liftedKeys.size ? [...stack.filter((e) => !liftedKeys.has(`${e.ref.kind}:${e.ref.id}`)), ...stack.filter((e) => liftedKeys.has(`${e.ref.kind}:${e.ref.id}`))] : stack;
  // A join is drawn over its member painted LAST in that order — never under a member lifted for a drag.
  const lastOfJoin = new Map<string, string>();
  if (joins.size)
    for (const entry of drawOrder) {
      const j = entry.ref.kind === "placement" ? joins.get(entry.ref.id) : undefined;
      if (j) lastOfJoin.set(j.groupId, entry.ref.id);
    }

  return (
    <PlanCanvas
      mode="edit"
      ariaLabel="סקיצת האירוע - שולחנות ופריטי עיצוב על תוכנית המתחם"
      outline={[]}
      edgeCurves={[]}
      selected={[]}
      onSelect={() => onSelect(null, false)}
      contextMenuItems={
        onContextMenu || onContextMenuAt || onFloorMenu || onEdgeItemMenu
          ? (point: Point) => {
              // A node's own contextmenu (contextFor) runs first on the same event and names what it
              // is about; nothing named = the press landed on no thing of the sketch's.
              const hit = contextRefs.current;
              const refs = hit ?? selection;
              contextRefs.current = null;
              const edge = edgeContext.current;
              edgeContext.current = null;
              if (edge && onEdgeItemMenu) return onEdgeItemMenu(edge.stageId, edge.itemId);
              return [
                ...(hit ? [] : (onFloorMenu?.(point) ?? [])),
                ...(onContextMenuAt?.(point, refs) ?? []),
                ...(refs.length && onContextMenu ? onContextMenu(refs) : []),
              ];
            }
          : undefined
      }
      onUndo={onUndo}
      onRedo={onRedo}
      canUndo={canUndo}
      canRedo={canRedo}
      onAddVertex={() => {}}
      onCloseOutline={() => {}}
      onMoveVertex={() => {}}
      onMoveWallHandle={() => {}}
      graph={plan.structure}
      focus={focus}
      joinTargets={joinTargetsNow}
      measureTargets={measureTargets}
      measureTargetById={measureTargetById}
      // The middle that matters is the event's — the zones it is held in, or the one the eye is on —
      // not the whole property's: a stage centred on the ballroom is what the designer is checking,
      // and the property's centre may be in the car park.
      centerGuides={{ plan: widthMm || heightMm ? { minX, minY, maxX, maxY } : null, items: guideItems }}
      keepInView={{ key: selection.map((r) => `${r.kind}:${r.id}`).join(), boxes: guideItems }}
      toolbarExtras={
        <>
          <IconButton
            label={showClearance ? "הסתרת מרחקי ביטחון" : "הצגת מרחקי ביטחון"}
            onClick={onToggleClearance}
            pressed={showClearance}
            className={!showClearance && clearance.issues.length ? "text-warn-ink" : undefined}
          >
            <ShieldAlert className="h-4 w-4" strokeWidth={2} />
          </IconButton>
          {stripExtras && (
            <>
              <div className="mx-0.5 h-5 w-px bg-border" />
              {stripExtras}
            </>
          )}
        </>
      }
      // The box, not the hits: everything selectable on this surface is drawn by this file, so this
      // is the only place that could test it. Supplying it at all is also what stops a plain drag on
      // empty canvas from panning — the view moves with Space (or the middle button) and the wheel,
      // and a bare drag draws a selection box.
      onMarquee={(b, additive, mode) =>
        onSelectMany(
          movable
            // TOUCHED, not enclosed. The band takes everything it crosses, however little of it: a
            // row of forty tables is caught by a stroke across the row, without having to clear the
            // last chair of the last table. It used to demand the whole box inside the band — exact,
            // and exactly what nobody drawing a quick band wants — and the designer asked for this
            // instead. What the band swept up by accident is one Ctrl+band (or Ctrl+click) away from
            // being let go again, which is the other half of the same request.
            .filter(
              (m) =>
                m.box.x + m.box.widthMm / 2 >= b.minX &&
                m.box.x - m.box.widthMm / 2 <= b.maxX &&
                m.box.y + m.box.depthMm / 2 >= b.minY &&
                m.box.y - m.box.depthMm / 2 <= b.maxY,
            )
            .map((m) => m.ref),
          additive,
          mode,
        )
      }
      // The point is already snapped and the guide lines were already drawn under the incoming drag
      // — see PlanCanvas's dropSnap. An item off the rail lands in line with the row it is joining
      // and at the same gap that row already keeps, which is where the designer was about to drag it
      // to anyway. The size of the thing in flight comes from the rail (lib/studio/drag-payload):
      // a drop cannot ask dataTransfer what it is carrying until it has landed.
      onDragOverAt={dragOverAt}
      onDropAt={(e, p) => {
        const productId = e.dataTransfer.getData("text/product");
        if (!productId) return;
        // A deck must not LAND on another deck either. The point arrives already snapped (the guides
        // were drawn under the incoming drag), so this only bites when the designer let go somewhere
        // that would have put one solid thing inside another — and it puts it against it instead.
        const at = clearedDrop(p, carriedItem(), e.altKey);
        onDropProduct(productId, at.x, at.y);
      }}
      dropSnap={() => {
        const carried = carriedItem();
        // An item that lands ON a table (or on a wall) is placed by what is under the pointer, so the
        // raw point is the one to hand over — the click-to-place pane does the same (ArmedPane).
        // Snapped, a candlestick let go by a table's edge was pulled onto the next table's line.
        if (carried && carried.landing !== "free") return null;
        return {
          boxes: snapBoxesFor([], carried?.solid),
          self: carried ? { widthMm: carried.widthMm, depthMm: carried.depthMm, ...(carried.ring ? { flush: flushAbout(ringInRoom(carried.ring, { x: 0, y: 0 }), { x: 0, y: 0 }) } : {}) } : undefined,
        };
      }}
      backdrop={(ctx) => {
        const { mm } = ctx;
        // The context the stable node handlers drive their gestures through (see hostRef).
        ctxRef.current = ctx;
        // The zoom, reported up during render the way the hall editor reports its own close radius.
        // The rail is a sibling of this canvas and has no other way to learn the scale it is
        // dragging at; a ref write costs nothing and nothing re-renders on it.
        onScale?.(mm(1));
        return (
          <>
            {/* Zones stay drawn whatever the eye is pointed at, held back rather than hidden: the
                designer needs to see what the חופה opens onto, and placing just outside a zone
                stays possible. Their NAMES are off — see ZoneRegions' `labels`. */}
            <g opacity={focusZoneId ? 0.2 : 0.45}>
              <ZoneRegions zones={otherZones} mm={mm} labels={false} />
            </g>
            <g opacity={focusZoneId ? 0.35 : 1}>
              <ZoneRegions zones={eventZones} mm={mm} labels={false} />
            </g>
            <ZoneRegions zones={focusedZones} mm={mm} labels={false} />
            {/* The venue's furniture, as this event has arranged it — and selectable, so it can be
                arranged. Deliberately WITHOUT onResize: an event may push the bar across the room,
                it may not decide the bar is four metres long. That is the property's fact and it is
                measured at /halls.
                It stands on the FLOOR, so it answers to the floor plane in both ways the plane can
                be asked: it dims and stops taking the pointer when another plane is being worked in,
                and the eye hides it along with everything else standing down there. Drawn but
                unselectable was the one state worth ruling out — `movable` gates it on both, and a
                thing on screen that nothing can pick up is a bug report waiting to be written. */}
            {layerVisible.floor && (
            <g {...(layerAttrs("floor") ?? (reach ? { style: { pointerEvents: "none" as const } } : undefined))}>
              <StructureFeatures
                structure={structure}
                over={railCtx.over}
                mm={mm}
                selectedIds={selection.filter((r) => r.kind === "feature").map((r) => r.id)}
                onSelect={(id, additive) => onSelect({ kind: "feature", id }, additive)}
                onMove={(id, pos) => moveFor({ kind: "feature", id }, ctx)(pos)}
                // endDrag, NOT onEndDrag: the gesture's frozen state (groupDrag, solids, the lifted
                // cargo, the gesture plane) has to be cleared here exactly as a table's drag clears
                // it. Handing the end straight to the host left all of it behind, so the NEXT drag
                // anywhere reused this one's snapshot — a later group drag moved the bar and table
                // from before, untouched, and a single drag was pushed off phantom boxes.
                onCommit={endDrag(ctx)}
                interactive={featureMovable}
                clientToMm={ctx.clientToMm}
              />
              {/* This event's own areas kept clear of tables (lib/venues/clear-area.ts): marks on the
                  floor, managed in the panel and never picked up here. */}
              {doc.clearAreas?.map((c) => (
                <g key={c.id} className="pointer-events-none">
                  <ClearAreaMark outline={c.outline} reason={c.reason} id={c.id} labelPx={mm(12)} />
                </g>
              ))}
            </g>
            )}
          </>
        );
      }}
      // THE ROTATE KNOB is painted last of all (PlanCanvas's `topmost`): a hung item's ties, a
      // breach's figure and the walls' lengths are all drawn after the overlay, and every one of
      // them used to land on the knob — the user found it hidden "in some cases" (2026-10-17).
      topmost={(tctx) => (
        <>
          {/* ONE rotate handle for whatever is selected, rather than a knob on every node. A table
              turned on its own and six turned together are the same gesture about a different
              pivot, and a handle per item would put six of them on screen for one selection —
              overlapping each other, each promising to turn only its own table.

              Not offered for a cloth or a drape: one is its table's surface (it turns when the
              table does) and the other is pinned to a wall by both its ends, so neither has a
              facing of its own to spin. A selection holding one is a selection with nothing
              coherent to turn, so the handle stays away rather than turning half of it.
              Not while a tool owns every click (placing, drawing an area, picking a stage's side):
              those panes used to cover the knob, and above them it would steal their click. */}
          {/* Nor while a table is being dressed: in front of the scrim the tables stand still, and
              the knob above the block turned it from inside its own focus mode. */}
          {rotatable && !placeGhost && !drawArea && !stairPick && !(armed && onPlaceArmed) && !dressingTable && (
            <RotateHandle
              pivot={rotatable.pivot}
              reachMm={rotatable.reachMm}
              rotationDeg={rotatable.rotationDeg}
              onRotate={(deg, mods) => rotateSelection(deg, mods)}
              onCommit={() => {
                rotateGesture.current = null;
                onEndDrag(rotatableRefs);
              }}
              clientToMm={tctx.clientToMm}
              mm={tctx.mm}
              // The label says which of the two gestures this handle is about to be, because they
              // look identical until the pointer moves and only one of them keeps everything where
              // it is.
              label={
                rotatable.count === 1
                  ? "סיבוב הפריט - גרירה · Alt לזווית חופשית"
                  : spin === "each"
                    ? `סיבוב ${rotatable.count} הפריטים, כל אחד סביב עצמו - גרירה · Alt לזווית חופשית`
                    : `סיבוב ${rotatable.count} הפריטים יחד סביב מרכז משותף - גרירה · Alt לזווית חופשית`
              }
            />
          )}
        </>
      )}
      overlay={(ctx) => (
        <>
          {/* The settled zoom's `mm`: a door's leaf is drawn a few screen px thick, as on /halls. */}
          <StructureDoors structure={plan.structure} mm={ctx.mm} />

          {/* The alignment KEY of a multi-selection: the one יישור lines the rest up with, and the
              one that stays put. A dashed frame a little outside its box and the word on it — drawn
              only while several things are selected, which is the only time there is a key. */}
          {alignKeyBox && selection.length > 1 && (
            <g className="pointer-events-none" aria-hidden>
              <rect
                x={alignKeyBox.x - alignKeyBox.widthMm / 2 - ctx.mm(6)}
                y={alignKeyBox.y - alignKeyBox.depthMm / 2 - ctx.mm(6)}
                width={alignKeyBox.widthMm + ctx.mm(12)}
                height={alignKeyBox.depthMm + ctx.mm(12)}
                rx={ctx.mm(4)}
                fill="none"
                stroke="var(--color-accent)"
                strokeWidth={1.5}
                strokeDasharray="6 3"
                vectorEffect="non-scaling-stroke"
              />
              <text
                x={alignKeyBox.x}
                y={alignKeyBox.y - alignKeyBox.depthMm / 2 - ctx.mm(10)}
                textAnchor="middle"
                fill="var(--color-accent-deep)"
                style={{ fontSize: ctx.mm(11), fontWeight: 600 }}
              >
                מפתח ליישור
              </text>
            </g>
          )}
          {/* The padlock on a locked table or item once it is selected and someone is looking for
              the handles that are not there — /halls' own badge (components/venue-plan.tsx), over
              the top of its turned box. */}
          {selection.some(isLocked) && (
            <g className="pointer-events-none" aria-hidden>
              {selection.filter(isLocked).map((r) => {
                const b = alignTo.find((m) => sameRef(m.ref, r))?.box;
                if (!b) return null;
                return (
                  <g key={`${r.kind}:${r.id}`} transform={`translate(${b.x} ${b.y - b.depthMm / 2 - ctx.mm(16)})`}>
                    <circle r={ctx.mm(11)} fill="#ffffff" stroke="var(--color-accent)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
                    <rect x={-ctx.mm(4.5)} y={-ctx.mm(1)} width={ctx.mm(9)} height={ctx.mm(6.5)} rx={ctx.mm(1.2)} fill="var(--color-accent)" />
                    <path
                      d={`M ${-ctx.mm(2.8)} ${-ctx.mm(1)} v ${-ctx.mm(1.6)} a ${ctx.mm(2.8)} ${ctx.mm(2.8)} 0 0 1 ${ctx.mm(5.6)} 0 v ${ctx.mm(1.6)}`}
                      fill="none"
                      stroke="var(--color-accent)"
                      strokeWidth={1.5}
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
                );
              })}
            </g>
          )}
          {/* The line a יישור row would align to, while the row is under the pointer: the key's
              edge or centre line, drawn across the whole selection in the smart guides' accent
              (solid — it is a line things will GO to, not one they are already on). */}
          {alignGuide && selection.length > 1 && (
            <line
              className="pointer-events-none"
              aria-hidden
              x1={alignGuide.axis === "x" ? alignGuide.at : alignGuide.from}
              y1={alignGuide.axis === "x" ? alignGuide.from : alignGuide.at}
              x2={alignGuide.axis === "x" ? alignGuide.at : alignGuide.to}
              y2={alignGuide.axis === "x" ? alignGuide.to : alignGuide.at}
              stroke="var(--color-accent)"
              strokeWidth={1.5}
              vectorEffect="non-scaling-stroke"
            />
          )}

          {/* SAFETY DISTANCES, under everything they belong to. A halo is the item's own outline
              grown by its rule (a round-joined stroke twice the distance wide, which is exactly the
              outline offset outward) — accent while the rule is kept, the warning ink once something
              is inside it. One group opacity each, so the fill and the stroke's inner half do not
              stack into a darker ring. */}
          <g className="pointer-events-none">
            {clearance.subjects.map((s) => {
              const broken = brokenKeys.has(s.key);
              if (s.clearanceMm <= 0 || (!showClearance && !broken)) return null;
              const colour = broken ? "var(--color-warn)" : "var(--color-accent)";
              return (
                <g key={`halo-${s.key}`} opacity={broken ? 0.2 : 0.09}>
                  {s.polys.map((poly, i) => (
                    <polygon
                      key={i}
                      points={poly.map((p) => `${p.x},${p.y}`).join(" ")}
                      fill={colour}
                      stroke={colour}
                      strokeWidth={s.clearanceMm * 2}
                      strokeLinejoin="round"
                    />
                  ))}
                </g>
              );
            })}
          </g>

          {/* ONE PASS OVER THE WHOLE FLOOR, back to front.

              Rugs, tables and free objects used to be three fixed passes in that order, and
              reordering was only possible inside each — which meant a "bring to front" could never
              put a table over a rug or a plinth under a table, i.e. could never fix any of the
              overlaps a designer actually has. `stack` is the single order now
              (lib/design-document/stacking.ts); with nothing restacked it comes out identical to
              the three passes it replaced.

              A table's own chairs are drawn as part of ITS entry, immediately under it: wherever
              the table has been put in the stack, the chairs it tucks under go with it. They never
              take a click meant for the table (pointer-events-none on the ring).

              THE PLANE ATTRS GO ON EACH ENTRY, not round the pass. A table and a stage are on two
              different planes now and in ONE stack — that is the whole point of the stack, that a
              designer can put a plinth under a table — so a <g> per plane would have to break the
              order to gather them, which is the one thing this pass exists not to do. Dimming a
              plane is an opacity per node instead of one over the group; overlapping items held
              back at 35% each read a shade darker where they cross, which is a fair price for
              keeping the z-order the designer set. */}
          <SettingLookDefs prefix={settingDefsPrefix} looks={allSettingLooks} looksKey={settingLooksKey} />
          {drawOrder.map((entry) => {
            if (entry.ref.kind === "table") {
              if (!layerVisible.tables) return null;
              const t = tableById.get(entry.ref.id);
              if (!t) return null;
              const ring = seatRingByTable.get(t.id);
              // A GROUP's ring goes in under its FIRST member in the stack — under every table of the
              // block, the way a lone table's chairs tuck under its own edge. Drawn after the tables,
              // as it used to be, the chairs sat on top of the block.
              const groupRing = t.groupId && firstOfGroup.get(t.groupId) === t.id ? groupRingById.get(t.groupId) : undefined;
              // …and its ONE cloth over it, under the same first member: on the chairs, under every top.
              const groupCloth = t.groupId ? blockClothById.get(t.groupId) : undefined;
              const groupSetting = t.groupId && lastOfGroup.get(t.groupId) === t.id ? groupSettingById.get(t.groupId) : undefined;
              // The table (its plane, dimmed outside it) and then its place setting — the עיצוב שולחן
              // plane's, so OUTSIDE the table's <g>: at full strength and taking the pointer there.
              return (
                <Fragment key={`t-${t.id}`}>
                <g {...layerAttrs("tables")}>
                  {groupRing && <SeatRing transform={groupRing.transform} seats={groupRing.seats} look={groupRing.look} />}
                  {groupCloth && firstOfGroup.get(t.groupId!) === t.id && <BlockClothNode cloth={groupCloth} />}
                  {ring && <SeatRing transform={ring.transform} seats={ring.seats} look={ring.look} />}
                  <TableNode
                    table={t}
                    selected={isSel("table", t.id)}
                    util={utilOf(t)}
                    // The cloth IS the table's surface — a table wears one, so it is drawn as the
                    // table's own fill rather than as an object sitting on top of it, and is
                    // selected from the table's inspector. (catalog-resolver gives tablecloths zero
                    // footprint for the same reason: a cover consumes no room on the table it covers.)
                    cloth={sorted.coverByTable.get(t.id)}
                    blockCloth={!!groupCloth}
                    ctx={ctx}
                    // A locked table (DesignTable.locked) still presses, clicks and opens — it
                    // just does not go anywhere.
                    drag={nodeProps({ kind: "table", id: t.id }, !t.locked)}
                    onOpen={focusTable}
                    // A grouped table draws neither a number nor a count of its own — its block draws
                    // the one of each they share. A reserve table draws its R where the number goes.
                    number={showTableNumbers && !t.groupId ? numberOf(t) : null}
                    showSeats={showTableNumbers && !t.groupId}
                    labelAbove={isDressed(t.id)}
                  />
                  {groupCloth && lastOfGroup.get(t.groupId!) === t.id && (
                    <g className="pointer-events-none">
                      <BlockClothEdge cloth={groupCloth} />
                    </g>
                  )}
                </g>
                {!t.groupId && t.setting?.pieces.length && settingsShown(t.id) ? (
                  <PlaceSettingLayer
                    defsPrefix={settingDefsPrefix}
                    setting={t.setting}
                    frames={cachedSettingFrames(t)}
                    tableIds={soloIds(t.id)}
                    selectedPieceId={selectedSettingPiece?.tableId === t.id ? selectedSettingPiece.pieceId : undefined}
                    {...settingStance([t.id])}
                    {...settingHandlersOf(ctx)}
                  />
                ) : null}
                {groupSetting && settingsShown(t.id) && (
                  <PlaceSettingLayer
                    defsPrefix={settingDefsPrefix}
                    setting={groupSetting.setting}
                    frames={groupSetting.frames}
                    tableIds={groupSetting.ids}
                    selectedPieceId={selectedSettingPiece && groupSetting.ids.includes(selectedSettingPiece.tableId) ? selectedSettingPiece.pieceId : undefined}
                    {...settingStance(groupSetting.ids)}
                    {...settingHandlersOf(ctx)}
                  />
                )}
                </Fragment>
              );
            }
            const p = placementById.get(entry.ref.id);
            const plane = entry.kind === "carpet" ? "floor" : p?.layer;
            if (!p || !plane || !layerVisible[plane]) return null;
            return entry.kind === "carpet" && !flowerAreaIn(p) ? (
              <g key={`c-${p.id}`} {...itemAttrs(plane, p.id)}>
                <CarpetNode
                  placement={p}
                  selected={isSel("placement", p.id)}
                  // A carpet laid OVER a surface or a stage (Placement.cover) is where that is: it
                  // selects and opens like a pinned one, and takes no drag or grip.
                  locked={p.locked || !!p.cover || !!reach}
                  ctx={ctx}
                  drag={nodeProps({ kind: "placement", id: p.id }, !p.locked && !p.cover)}
                  onResize={stable.resizePlacement}
                  onBow={onBowPlacement ? stable.bowPlacement : undefined}
                  onCorner={onCornerPlacement ? stable.cornerPlacement : undefined}
                  onOutline={onOutlinePlacement ? stable.outlinePlacement : undefined}
                  onPrint={onPrintPlacement ? stable.printPlacement : undefined}
                  onEndResize={stable.endGesture}
                  joined={joins.has(p.id) ? (isSel("placement", p.id) && !joins.get(p.id)!.members.every((id) => isSel("placement", id)) ? "picked" : "plain") : undefined}
                />
                {(() => {
                  const j = joins.get(p.id);
                  return j && lastOfJoin.get(j.groupId) === p.id ? <RugJoinNode join={j} selected={j.members.some((id) => isSel("placement", id))} /> : null;
                })()}
              </g>
            ) : (
              <g key={`p-${p.id}`} {...itemAttrs(plane, p.id)}>
                <PlacementNode
                  placement={p}
                  x={p.position.x}
                  y={p.position.y}
                  selected={isSel("placement", p.id)}
                  ctx={ctx}
                  drag={nodeProps({ kind: "placement", id: p.id }, !p.locked)}
                  railing={p.stage ? stageRailings?.[p.id] : undefined}
                  gaps={edgingStage?.id === p.id ? edgingGaps : undefined}
                  activeItem={edgingStage?.id === p.id ? activeEdgeItem : undefined}
                  // A standalone banquette's number and count, in the passes that write the tables'.
                  showLabel={showTableNumbers}
                  skipItems={p.stage ? joinedIds.get(p.id) : undefined}
                />
              </g>
            );
          })}

          {/* Edge items that run on from one stage onto the next, drawn once as the one run they are
              (each stage left its share out above). On the floor plane with the stages. */}
          {(joinedRuns.length > 0 || benchJoins.stage.corners.length > 0) && layerVisible.floor && (
            <g {...layerAttrs("floor")}>
              <JoinedRuns runs={joinedRuns} active={activeEdgeItem} />
              {/* …and where banquettes of two stages turn a corner: the seat at an outside one, the
                  mitred pair at an inside one (edge-runs.ts edgeCornersAcross). */}
              <AcrossCorners corners={benchJoins.stage.corners} active={activeEdgeItem} />
            </g>
          )}
          {/* LOOSE banquettes that touch are drawn as one (D6) — over their bodies so no end line shows
              at the joint, and below the selection layer: a picked one still wears its own outline and
              grips. Two pieces all the same: the quote counts each, and nothing is counted for a square. */}
          {(benchJoins.loose.runs.length > 0 || benchJoins.loose.corners.length > 0) && layerVisible.floor && (
            <g {...layerAttrs("floor")}>
              <LooseBenchJoins joins={benchJoins.loose} members={benchJoins.looseMembers} placements={benchJoins.loosePlacements} selection={selection} showLabel={showTableNumbers} ctx={ctx} />
            </g>
          )}

          {/* The group, drawn once over its members: the outline that says where the one larger
              table ends, while it is selected. (Its CHAIRS are drawn in the stack, under its first
              table; its ONE label below, over the dressing.) */}
          {layerVisible.tables && tableGroups.map((g) => (
            <g key={`group-${g.id}`} className="pointer-events-none" {...layerAttrs("tables")}>
              {/* Only while the block is selected. At rest a block of tables reads as the one table it
                  is — a dashed box round it all evening ran straight through its own chairs. */}
              {g.selected && (
                <rect
                  transform={`translate(${g.centre.x} ${g.centre.y})${g.rotation ? ` rotate(${g.rotation})` : ""}`}
                  x={-g.widthMm / 2 - GROUP_PAD_MM}
                  y={-g.depthMm / 2 - GROUP_PAD_MM}
                  width={g.widthMm + GROUP_PAD_MM * 2}
                  height={g.depthMm + GROUP_PAD_MM * 2}
                  rx={GROUP_PAD_MM}
                  fill="none"
                  stroke="var(--color-accent)"
                  strokeWidth={2}
                  strokeDasharray="10 7"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </g>
          ))}

          {/* Items ON a table — clustered on the table they belong to. Covers are excluded: they
              were drawn as the table itself just above. Gated on the TABLES plane as well as their
              own: a centrepiece hanging in the air where the table it stands on has been hidden is
              a thing to drag by accident, and says nothing true about the room. */}
          <g {...layerAttrs("table")}>
            {layerVisible.table &&
              layerVisible.tables &&
              orderedSpots.map(({ spot, t }) => {
                // The table being dressed (its whole block) draws its items over the scrim, below —
                // not twice.
                if (dressingIds.has(t.id)) return null;
                // Where each stands on its table (lib/design-document/dressing.ts): as the designer
                // arranged it, or laid out automatically — and turned with the table.
                // A press on an item standing on a table is a press on the TABLE — the drag moves
                // the table (its whole block) from where it stands — and a click that never moved
                // picks the item. Not draggable on their own outside the focus mode, the items used
                // to catch every press on a table's middle and move nothing.
                const { p, at, rotation, footprint } = spot;
                return (
                  <g key={spotKey(spot)} {...(reach && !reach(p.id) ? { style: { pointerEvents: "none" as const } } : {})}>
                  <PlacementNode
                    shape={footprint}
                    placement={turned(p, rotation)}
                    x={at.x}
                    y={at.y}
                    selected={isSel("placement", p.id)}
                    ctx={ctx}
                    // …unless the tables plane is held back (only the dressing worked in): then the
                    // item is picked and the table stays where it is.
                    drag={isLive("tables") ? chipProps(p.id, t.id) : nodeProps({ kind: "placement", id: p.id }, false)}
                    dragOrigin={isLive("tables") ? t.position : undefined}
                    onOpen={focusTable}
                    openId={t.id}
                  />
                  <SpotTrim spot={spot} />
                  </g>
                );
              })}
            {/* …and on a stage's banquettes, spread along each one. Not dragged — they belong to the
                banquette, as a centrepiece belongs to its table. */}
            {layerVisible.table &&
              perchedSpots.map(({ p, at }) => (
                <PlacementNode
                  key={p.id}
                  placement={p}
                  x={at.x}
                  y={at.y}
                  selected={isSel("placement", p.id)}
                  ctx={ctx}
                  drag={nodeProps({ kind: "placement", id: p.id }, false)}
                />
              ))}
          </g>

          {/* The labels that stand over the dressing. A lone table's only when something is on it (an
              empty table writes its own, in TableNode); a block's always: its ONE number over its ONE
              occupancy — what its tables hold between them (groupSeated): nobody seated at a block of
              four thinks of themselves as being at the second table of it. Haloed, because the middle of
              a block is exactly where two of its tables meet and a seam would run through the digits. */}
          {layerVisible.tables && showTableNumbers && (
            <g className="pointer-events-none" {...layerAttrs("tables")}>
              {doc.tables.map((t) =>
                !t.groupId && isDressed(t.id) ? (
                  <DressedLabel key={t.id} table={t} number={numberOf(t)} selected={isSel("table", t.id)} onItem={sorted.coverByTable.has(t.id) || utilOf(t) > 1} ctx={ctx} />
                ) : null,
              )}
              {tableGroups.map((g) => (
                <TableLabel
                  key={g.id}
                  x={g.label.x}
                  y={g.label.y}
                  number={g.reserve ?? (g.number !== null && g.number > 0 ? g.number : null)}
                  seated={g.seated}
                  seats={g.seats}
                  shortSideMm={Math.min(g.widthMm, g.depthMm, g.shortMm)}
                  ctx={ctx}
                  ink={g.selected ? "var(--color-accent)" : g.tables.some((t) => isDressed(t.id)) ? "var(--color-ink)" : "var(--color-muted)"}
                  halo
                />
              ))}
            </g>
          )}

          {dressingTable && (
            <DressingOverlay
              members={dressingMembers.map((t) => ({
                table: t,
                chips: sorted.chipsByTable.get(t.id) ?? [],
                cloth: sorted.coverByTable.get(t.id),
                ring: seatRingByTable.get(t.id),
                util: utilOf(t),
                drag: nodeProps({ kind: "table", id: t.id }, false),
              }))}
              activeId={dressingTable.id}
              // A block's chairs go round the block, not round any one of its tables.
              groupRing={dressingGroupId ? groupRingById.get(dressingGroupId) : undefined}
              ctx={ctx}
              isSelected={(id) => isSel("placement", id)}
              selectedIds={selection.filter((r) => r.kind === "placement").map((r) => r.id)}
              chipDrag={(id) => nodeProps({ kind: "placement", id }, false)}
              onArrange={(tableId, positions) => onArrangeDressing?.(tableId, positions)}
              onArrangeBlock={(positions) => onArrangeBlock?.(positions)}
              onEnd={() => {
                ctx.endSnap();
                onEndDrag();
              }}
              onExit={() => onExitDressing?.()}
              hung={doc.placements.filter((p) => p.layer === "ceiling" && !!p.over && dressingIds.has(p.over))}
              setting={(() => {
                // The setting of what is being dressed — a block's round its ring, a lone table's round it.
                if (!layerVisible.table) return null;
                const gs = dressingGroupId ? groupSettingById.get(dressingGroupId) : undefined;
                const picked = selectedSettingPiece && dressingIds.has(selectedSettingPiece.tableId) ? selectedSettingPiece.pieceId : undefined;
                if (gs) return <PlaceSettingLayer defsPrefix={settingDefsPrefix} setting={gs.setting} frames={gs.frames} tableIds={gs.ids} selectedPieceId={picked} {...settingHandlersOf(ctx)} />;
                const t = dressingMembers.length === 1 ? dressingMembers[0] : undefined;
                if (!t?.setting?.pieces.length) return null;
                return <PlaceSettingLayer defsPrefix={settingDefsPrefix} setting={t.setting} frames={cachedSettingFrames(t)} tableIds={soloIds(t.id)} selectedPieceId={picked} {...settingHandlersOf(ctx)} />;
              })()}
              onBand={(ids, mode) => onSelectMany(ids.map((id) => ({ kind: "placement" as const, id })), mode !== "replace", mode)}
            />
          )}

          {(() => {
            // THE AREA a spread keeps to (EVE-210): the table's own shape drawn in by its edge, a faint
            // dashed line over the table while "פיזור" is open or the spread is selected. The plan's
            // only — never a sheet, never the room.
            if (!spreadArea || !layerVisible.table) return null;
            const p = doc.placements.find((x) => x.id === spreadArea.placementId);
            const t = p?.tableId ? doc.tables.find((x) => x.id === p.tableId) : undefined;
            if (!p || !t) return null;
            const chipsOf = (id: string) => sorted.chipsByTable.get(id) ?? EMPTY_CHIPS;
            const area = spreadAreaOf(t, p, dressBlockOf(doc.tables, t, chipsOf), spreadArea.edgeMm);
            return area ? <SpreadAreaLine area={area} /> : null;
          })()}

          {edgingStage && onEdgeItemSelect && onEdgeItemChange && (
            <EdgeItemHandles
              p={edgingStage}
              deckOf={deckOf}
              clientToMm={ctx.clientToMm}
              mm={ctx.mm}
              active={activeEdgeItem ?? null}
              onSelect={(itemId) => onEdgeItemSelect(edgingStage.id, itemId)}
              onChange={(item, from, alone) => onEdgeItemChange(edgingStage.id, item, from, alone)}
              onEnd={onEndDrag}
              onContext={(itemId) => {
                edgeContext.current = { stageId: edgingStage.id, itemId };
                onEdgeItemSelect(edgingStage.id, itemId);
              }}
            />
          )}

          {kantSides && onSetEdgeSides && <KantSideHandles run={kantSides.run} placementId={kantSides.p.id} onSetEdgeSides={onSetEdgeSides} />}

          {sofaBench && onBenchSofa && (
            <BenchSofaHandles
              p={sofaBench.p}
              lay={sofaBench.lay}
              ctx={ctx}
              onMove={(side, offsetMm) => onBenchSofa(sofaBench.p.id, side, offsetMm)}
              onEnd={() => onEndDrag([{ kind: "placement", id: sofaBench.p.id }])}
            />
          )}

          {shapingStage && onStageOutline && (
            <OutlineHandles
              outline={shapingStage.stage.outline}
              refDeg={0}
              front={shapingStage.stage.front}
              toRoom={(q) => toRoom(shapingStage, q)}
              fromRoom={(q) => toStageFrame(shapingStage, q)}
              ctx={ctx}
              snap={shapingSnap ?? undefined}
              wallDistance={(q) => nearestWall(plan.structure, q)?.distanceMm ?? Infinity}
              walls={walls}
              // A corner lands on the other drawings' join points, never on this stage's own.
              join={(raw, free) => ctx.join(raw, { free, skip: shapingStage.id })?.p ?? null}
              onBegin={() => {
                shapingFrom.current = shapingStage;
              }}
              onChange={(next) => {
                // Worked out against the stage as it stood when the drag BEGAN (the outline is in that
                // frame), then re-centred, so nothing else on it moves. Re-framing against the stage
                // as it is now — already re-centred by the last frame — walks it off under the pointer.
                const was = shapingFrom.current ?? shapingStage;
                const { stage, position } = reframeStage(was, next);
                onStageOutline(shapingStage.id, stage, position);
              }}
              onEnd={() => {
                shapingFrom.current = null;
                onEndDrag();
              }}
              onRefused={onAreaRefused}
            />
          )}

          {/* Under the box's corners: a finger's catch round a side must not take a corner's press. */}
          {bendingArea && onOutlinePlacement && (
            <AreaSideGrips key={bendingArea.id} placement={bendingArea} walls={walls} ctx={ctx} onBend={stable.outlinePlacement} onEnd={() => onEndDrag([{ kind: "placement", id: bendingArea.id }])} onRefused={onAreaRefused} />
          )}
          {resizing && (
            <ResizeHandles
              centre={resizing.centre}
              rotation={resizing.rotation}
              size={resizing.size}
              axes={resizing.axes}
              clamp={resizing.clamp}
              outset={"outset" in resizing ? resizing.outset : undefined}
              ctx={ctx}
              onResize={(size, centre) =>
                resizing.ref.kind === "table"
                  ? onResizeTable(resizing.ref.id, size, centre)
                  : onResizePlacement(resizing.ref.id, size, centre)
              }
              // Named, so the host settles what the resize did (a stage's edge items, QA EI-7).
              onEnd={() => onEndDrag([resizing.ref])}
            />
          )}

          {/* THE CEILING LAYER, one <g> for the whole of it — drapes and the overhead pass share it
              rather than each wearing its own dim/lock wrapper. */}
          <g {...layerAttrs("ceiling")}>
            {/* Drapes, over the wall they hang on — they are overhead (the ceiling layer), and a
                wall drawn on top of a curtain would read as the curtain being behind it. */}
            <g {...(reach ? { style: { pointerEvents: "none" as const } } : {})}>
            {layerVisible.ceiling &&
              sorted.drapes.map((p) => {
                const rail = railOf(p);
                if (!rail) return null;
                // An LED strip rides the same rail but is a line of light, not cloth (spec §7.1).
                if (isLedStrip(resolve(p.variantId)?.product))
                  return (
                    <LedStripNode
                      key={p.id}
                      placement={p}
                      rail={rail}
                      lines={railLines(rail, railCtx)}
                      selected={isSel("placement", p.id)}
                      locked={p.locked || !onRailPlacement}
                      ctx={ctx}
                      onSelect={stable.selectPlacement}
                      onRail={stable.railPlacement}
                      onEndSpan={stable.endGesture}
                    />
                  );
                // A SAIL or a CEILING DRAPE (lib/studio/ceiling-cloth.ts) — its own node, by its category.
                const cloth = clothView(resolve(p.variantId)?.product.category, rail, railCtx);
                if (cloth)
                  return (
                    <CeilingClothNode
                      key={p.id}
                      placement={p}
                      rail={rail}
                      cloth={cloth}
                      selected={isSel("placement", p.id)}
                      grabbable={activeLayer === "ceiling"}
                      locked={p.locked || !onRailPlacement}
                      ctx={ctx}
                      ties={clothTies}
                      onSelect={stable.selectPlacement}
                      onRail={stable.railPlacement}
                      onEnd={stable.endGesture}
                    />
                  );
                return (
                  <DrapeNode
                    key={p.id}
                    placement={p}
                    rail={rail}
                    // Read against the property's own walls, NOT the arranged copy (no arrangement
                    // on this surface moves a wall), and a side rail's thing where this event stood
                    // it (railCtx). Remembered per rail, so an untouched drape keeps its lines.
                    lines={railLines(rail, railCtx)}
                    selected={isSel("placement", p.id)}
                    // A host that knows only walls (onSpanPlacement) is offered no grips on any other rail.
                    locked={p.locked || (!onRailPlacement && rail.type !== "wall")}
                    ctx={ctx}
                    onSelect={stable.selectPlacement}
                    onRail={stable.railPlacement}
                    onEndSpan={stable.endGesture}
                  />
                );
              })}
            </g>

            {/* OVERHEAD, and therefore last. A chandelier is not standing on the floor: nothing down
                there can be in front of it, so it is drawn after everything, outside the floor stack.
                See lib/design-document/stacking.ts. */}
            {layerVisible.ceiling &&
              sorted.ceiling.map((p) => {
                // Dressing a table: what hangs over THAT table stays in front of the scrim and in
                // hand; the rest of the room's ceiling is held back with the room.
                const held = !!dressingTable && !(p.over && dressingIds.has(p.over));
                return (
                  <g key={p.id} {...(held ? { opacity: 0.25, style: { pointerEvents: "none" as const } } : reach && !reach(p.id) ? { style: { pointerEvents: "none" as const } } : {})}>
                    <PlacementNode
                      placement={p}
                      x={p.position.x}
                      y={p.position.y}
                      selected={isSel("placement", p.id)}
                      ctx={ctx}
                      drag={nodeProps({ kind: "placement", id: p.id }, !p.locked)}
                      // Whole-body only when it is what is being worked on — and never in front of a
                      // dressed table, where the centrepiece under it must stay in reach.
                      grabbable={activeLayer === "ceiling" || (!dressingTable && isSel("placement", p.id))}
                      rimOnly={!!dressingTable && activeLayer !== "ceiling"}
                      overhead
                      // A double-click on a chandelier opens the table it hangs over, as one on a
                      // centrepiece opens the table it stands on.
                      onOpen={p.over ? focusTable : undefined}
                      openId={p.over}
                    />
                  </g>
                );
              })}

            {/* The axis the carried ceiling item is held on, while it is. */}
            {hangGuide && <HangAxes guide={hangGuide} mm={ctx.mm} />}

            {/* The selected ceiling item, measured: off the walls, and off the middle of what it
                hangs over — the table it is linked to, else what is under it (hang-ties.tsx). */}
            {hangSubject && <HangTies at={hangPointOf(hangSubject)} walls={hangWalls} over={hangCentreOf(hangSubject, doc, hangTargets)} mm={ctx.mm} avoid={rotatable ? [rotateKnobPoint(rotatable.pivot, rotatable.reachMm, rotatable.rotationDeg, ctx.mm)] : []} />}
          </g>

          {/* THE AREA TOOL. A pane over the whole plan while corners are being placed — every click
              is a corner, whatever it lands on, for the reason the tape has its own pane — then the
              outline so far and the rubber band to the pointer. Corners snap to the walls and to the
              other items like any drag does. */}
          {placeGhost && onPlaceStage && (
            <g>
              <rect
                x={-1e7}
                y={-1e7}
                width={2e7}
                height={2e7}
                fill="transparent"
                className="cursor-copy"
                onPointerDown={(e) => e.stopPropagation()}
                onPointerMove={(e) => setGhostAt(ctx.clientToMm(e.clientX, e.clientY))}
                onClick={(e) => {
                  e.stopPropagation();
                  const at = ctx.clientToMm(e.clientX, e.clientY);
                  onPlaceStage({ x: Math.round(at.x), y: Math.round(at.y) });
                }}
              />
              {ghostAt && (
                <polygon
                  className="pointer-events-none"
                  points={placeGhost.map((q) => `${q.x + ghostAt.x},${q.y + ghostAt.y}`).join(" ")}
                  fill="var(--color-accent)"
                  fillOpacity={0.12}
                  stroke="var(--color-accent)"
                  strokeWidth={2}
                  strokeDasharray="6 4"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </g>
          )}

          {areaGhost && (
            <polygon
              className="pointer-events-none"
              points={areaGhost.map((q) => `${q.x},${q.y}`).join(" ")}
              fill="var(--color-accent)"
              fillOpacity={0.12}
              stroke="var(--color-accent)"
              strokeWidth={2}
              strokeDasharray="6 4"
              vectorEffect="non-scaling-stroke"
            />
          )}

          {rodDraw && <RodDrawPane key={rodDraw.id ?? 0} ctx={ctx} maxPoints={rodDraw.maxPoints} drag={rodDraw.drag} onFinish={rodDraw.onFinish} onCancel={rodDraw.onCancel} />}
          {clothDraw && (
            <RodDrawPane
              key={clothDraw.id}
              ctx={ctx}
              start={clothDraw.start}
              onFinish={clothDraw.onFinish}
              onCancel={clothDraw.onCancel}
              closed={clothDraw.kind !== "run"}
              maxPoints={clothDraw.kind === "run" ? 2 : clothDraw.kind === "sail" ? SAIL_MAX_TIES : undefined}
              // A swag is DRAGGED from point to point (two clicks draw it too), each end catching what
              // it may hang from — another swag's end, a column, a wall — and free in the open.
              drag={clothDraw.kind === "run"}
              snap={
                clothDraw.kind === "sail"
                  ? (raw, free) => {
                      const tie = clothTies.snap(raw, ctx.mm(TIE_SNAP_PX), free);
                      return { p: tie.p, tied: tie.to.kind !== "post", hit: tie.hit ?? null };
                    }
                  : clothDraw.kind === "run"
                    ? (raw, free, index) => {
                        // A star's centre catches a chandelier's hang point first (spec 2026-12-25 §1C).
                        const hung = clothDraw.star && index === 0 && !free ? clothTies.chandelierAt(raw, ctx.mm(CHANDELIER_SNAP_PX)) : null;
                        return hung ? { p: hung, tied: true } : clothTies.swagEnd(raw, ctx.mm(TIE_SNAP_PX), free);
                      }
                    : undefined
              }
            />
          )}

          {dragRodId &&
            (() => {
              const rail = doc.placements.find((x) => x.id === dragRodId)?.rail;
              return rail?.type === "rod" ? (
                <polyline
                  className="pointer-events-none"
                  points={rodPath(rail)
                    .map((q) => `${q.x},${q.y}`)
                    .join(" ")}
                  fill="none"
                  stroke="var(--color-accent)"
                  strokeOpacity={0.55}
                  strokeWidth={10}
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              ) : null;
            })()}

          {armed && onPlaceArmed && !placeGhost && !drawArea && !stairPick && !rodDraw && (
            <ArmedPane
              product={armed}
              size={armedSize ?? undefined}
              ctx={ctx}
              at={armedAt}
              onAt={setArmedAt}
              doc={doc}
              structure={plan.structure}
              // The same pull a drop gets: in line with the row it is joining, at the gap that row
              // keeps — against the same references (snapBoxesFor): only a FREE item is snapped
              // here, which stands on the floor, and it has no business squaring up to a chandelier.
              snapOptions={(item) => ({
                boxes: snapBoxesFor([], item.solid),
                self: { widthMm: item.widthMm, depthMm: item.depthMm, ...(item.ring ? { flush: flushAbout(ringInRoom(item.ring, { x: 0, y: 0 }), { x: 0, y: 0 }) } : {}) },
              })}
              clear={clearedDrop}
              onPlace={onPlaceArmed}
              dressingTableIds={dressingIds}
              onDisarm={onDisarm}
            />
          )}

          {drawArea &&
            areaShape !== "corners" &&
            (() => {
              areaCtx.current = ctx;
              const font = ctx.mm(11);
              const track = (e: React.PointerEvent | React.MouseEvent) => {
                areaPointer.current = { x: e.clientX, y: e.clientY, alt: e.altKey, shift: e.shiftKey };
              };
              const shape = roundDraft;
              const xs = shape?.outline.map((q) => q.x) ?? [];
              const ys = shape?.outline.map((q) => q.y) ?? [];
              const mid = shape ? { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 } : null;
              const text = areaTyped ? `${areaTyped} ${typedSideLength(areaTyped)?.metres ? "מ׳" : "ס״מ"}` : (shape?.label ?? "");
              const w = font * (text.length * 0.62 + 1.2);
              return (
                <g>
                  <rect
                    x={-1e7}
                    y={-1e7}
                    width={2e7}
                    height={2e7}
                    fill="transparent"
                    className="cursor-crosshair"
                    onPointerDown={(e) => e.stopPropagation()}
                    onPointerMove={(e) => {
                      track(e);
                      const r = roundAt(ctx, e.clientX, e.clientY, e.altKey, e.shiftKey, areaTyped && parseFloat(areaTyped) > 0 && areaShape !== "ellipse" ? parseFloat(areaTyped) * 10 : undefined);
                      setRoundDraft(r.shape);
                      setAreaCursor(r.point ? { p: r.point, hit: null } : null);
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      track(e);
                      roundStep(ctx, e.clientX, e.clientY, e.altKey, e.shiftKey);
                    }}
                  />
                  {shape && (
                    <polygon
                      points={shape.outline.map((p) => `${p.x},${p.y}`).join(" ")}
                      fill="var(--color-accent)"
                      fillOpacity={0.08}
                      stroke="var(--color-accent)"
                      strokeWidth={2}
                      strokeDasharray="6 4"
                      vectorEffect="non-scaling-stroke"
                      className="pointer-events-none"
                    />
                  )}
                  {areaShape === "half" && areaPts.length === 1 && areaCursor && !shape && (
                    <line x1={areaPts[0].x} y1={areaPts[0].y} x2={areaCursor.p.x} y2={areaCursor.p.y} stroke="var(--color-accent)" strokeWidth={2} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" className="pointer-events-none" />
                  )}
                  {areaPts.map((p, i) => (
                    <circle key={i} cx={p.x} cy={p.y} r={ctx.mm(4)} fill="var(--color-canvas)" stroke="var(--color-accent)" strokeWidth={2} vectorEffect="non-scaling-stroke" className="pointer-events-none" />
                  ))}
                  {mid && text && (
                    <g className="pointer-events-none" transform={`translate(${mid.x} ${mid.y})`}>
                      <rect x={-w / 2} y={-font * 0.85} width={w} height={font * 1.7} rx={font * 0.85} fill="var(--color-accent)" stroke="var(--color-accent)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
                      <text textAnchor="middle" dominantBaseline="central" fill="var(--color-canvas)" style={{ fontSize: font, fontWeight: 600 }} className="nums">
                        {text}
                      </text>
                    </g>
                  )}
                </g>
              );
            })()}

          {drawArea &&
            areaShape === "corners" &&
            (() => {
              areaCtx.current = ctx;
              const pts = areaCursor ? [...areaPts, areaCursor.p] : areaPts;
              const closeR = ctx.mm(CLOSE_PX);
              const track = (e: React.PointerEvent | React.MouseEvent) => {
                areaPointer.current = { x: e.clientX, y: e.clientY, alt: e.altKey };
                return landAt(ctx, e.clientX, e.clientY, e.altKey);
              };
              // Clicked here, the drawing would close along the room's walls (EVE-66).
              const along = closeFor(areaCursor);
              const hit = areaCursor?.hit;
              // Every side's length, on a small pill beside its middle — the one number a designer
              // is drawing TO ("4 metres along the wall"), live on the side still being drawn.
              const font = ctx.mm(11);
              const labels = pts.slice(1).map((b, i) => {
                const a = pts[i];
                const L = Math.hypot(b.x - a.x, b.y - a.y);
                if (L < 1) return null;
                const live = i === pts.length - 2 && !!areaCursor;
                // What is typed, as it is typed: the length in its unit, and after Tab the angle (spec §6).
                const typedText = [areaTyped ? `${areaTyped} ${typedSideLength(areaTyped)?.metres ? "מ׳" : "ס״מ"}` : "", areaEntry.field === "angle" || areaEntry.angle ? `${areaEntry.angle}°` : ""].filter(Boolean).join(" · ");
                const text = live && typedText ? typedText : `${(L / 1000).toFixed(2)} מ׳`;
                const n = { x: -(b.y - a.y) / L, y: (b.x - a.x) / L };
                const at = { x: (a.x + b.x) / 2 + n.x * ctx.mm(14), y: (a.y + b.y) / 2 + n.y * ctx.mm(14) };
                const w = font * (text.length * 0.62 + 1.2);
                return (
                  <g key={i} className="pointer-events-none" transform={`translate(${at.x} ${at.y})`}>
                    <rect x={-w / 2} y={-font * 0.85} width={w} height={font * 1.7} rx={font * 0.85} fill={live ? "var(--color-accent)" : "var(--color-surface)"} stroke="var(--color-accent)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
                    <text textAnchor="middle" dominantBaseline="central" fill={live ? "var(--color-canvas)" : "var(--color-ink)"} style={{ fontSize: font, fontWeight: 600 }} className="nums">
                      {text}
                    </text>
                  </g>
                );
              });
              return (
                <g>
                  <rect
                    x={-1e7}
                    y={-1e7}
                    width={2e7}
                    height={2e7}
                    fill="transparent"
                    className="cursor-crosshair"
                    onPointerDown={(e) => e.stopPropagation()}
                    onPointerMove={(e) => setAreaCursor(track(e))}
                    onClick={(e) => {
                      e.stopPropagation();
                      const land = track(e);
                      const p = land.p;
                      const closing = closeFor(land);
                      if (closing) {
                        finishArea(areaPts, closing);
                        return;
                      }
                      // Back on the stage it started on, a close that crosses itself or cuts into a
                      // stage is refused (DECIDE 5): said, and no corner added.
                      const refused = stageCloseAt(land)?.refusal;
                      if (refused) {
                        onAreaRefused?.(refused === "crossed" ? `הקווים חוצים זה את זה - סמנו את הפינות לפי הסדר, מסביב ${AREA_WORDS[drawWhat].around}` : "קו חדש עובר בתוך במה - הבמה החדשה נסגרת רק מבחוץ");
                        return;
                      }
                      const first = areaPts[0];
                      if (areaPts.length >= 3 && (e.detail >= 2 || (first && Math.hypot(p.x - first.x, p.y - first.y) < closeR))) {
                        finishArea(areaPts);
                        return;
                      }
                      // A click ON the corner just put adds nothing — it is the first half of the
                      // double-click that finishes there, and a side is never shorter than 10cm, so it
                      // used to add a 10cm stub at 45° the close then refused (QA 2026-11-20, ST-6).
                      const last = areaPts[areaPts.length - 1];
                      const raw = ctx.clientToMm(e.clientX, e.clientY);
                      if (last && Math.hypot(raw.x - last.x, raw.y - last.y) < ctx.mm(6)) return;
                      setAreaEntry(EMPTY_ENTRY);
                      setCloseFlip(false);
                      // Kept whatever won the first landing: a stage, a rug or a zone met where it
                      // touches a wall wins over the room's side, yet the drawing still closes along
                      // the room (EVE-66). startTarget keeps only rooms whose border passes within
                      // 1 mm of the point, so a start away from every wall closes along nothing.
                      if (!areaPts.length) setAreaStart(land.hit?.ref ?? null);
                      setAreaPts((cur) => [...cur, p]);
                    }}
                  />
                  {(along || pts.length >= 2) && (
                    <polygon
                      points={(along?.outline ?? pts).map((p) => `${p.x},${p.y}`).join(" ")}
                      fill="var(--color-accent)"
                      fillOpacity={along || pts.length >= 3 ? 0.08 : 0}
                      stroke="var(--color-accent)"
                      strokeWidth={2}
                      strokeDasharray="6 4"
                      vectorEffect="non-scaling-stroke"
                      className="pointer-events-none"
                    />
                  )}
                  {areaPts.map((p, i) => (
                    <circle
                      key={i}
                      cx={p.x}
                      cy={p.y}
                      r={i === 0 && areaPts.length >= 3 ? closeR : ctx.mm(4)}
                      fill={i === 0 && areaPts.length >= 3 ? "var(--color-accent-tint)" : "var(--color-canvas)"}
                      stroke="var(--color-accent)"
                      strokeWidth={2}
                      vectorEffect="non-scaling-stroke"
                      className="pointer-events-none"
                    />
                  ))}
                  {labels}
                  {/* The canvas's one join marker, over everything (components/join-marker.tsx). Its
                      "Tab להפוך" only while Tab flips: with digits typed, Tab is the box's and goes
                      to the angle (entryKey), which the side's pill shows as it is typed (EVE-204);
                      and only on a close along a ROOM: one along a stage never flips (EVE-205). */}
                  <ShowJoin show={ctx.showJoin} hit={hit ?? null} note={hit && along && areaCursor?.start && !entryOpen(areaEntry) ? "Tab להפוך" : undefined} />
                </g>
              );
            })()}

          {/* …and what it would lay: the area, and every deck in it, in the accent tint. The decks
              take no clicks — the bar at the bottom is where the layout is kept or thrown away — but
              the EDGES do: the solid one is the front the rows are laid from, and a click on any
              other moves the front there. */}
          {/* Placing a flight of stairs: every side it may stand against, as a fat hit line; a click
              reports the side and how far along it, and the screen decides whether it fits. */}
          {stairPick && onPickStair && (
            <g>
              {stairPick.map((e, i) => (
                <g key={i}>
                  <line
                    className="pointer-events-none"
                    x1={e.a.x}
                    y1={e.a.y}
                    x2={e.b.x}
                    y2={e.b.y}
                    stroke="var(--color-accent)"
                    strokeWidth={3}
                    strokeDasharray="6 4"
                    vectorEffect="non-scaling-stroke"
                  />
                  <line
                    x1={e.a.x}
                    y1={e.a.y}
                    x2={e.b.x}
                    y2={e.b.y}
                    stroke="transparent"
                    strokeWidth={18}
                    vectorEffect="non-scaling-stroke"
                    className="cursor-pointer"
                    style={{ pointerEvents: "stroke" }}
                    onPointerDown={(ev) => ev.stopPropagation()}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      const p = ctx.clientToMm(ev.clientX, ev.clientY);
                      const dx = e.b.x - e.a.x;
                      const dy = e.b.y - e.a.y;
                      const l2 = dx * dx + dy * dy || 1;
                      const t = Math.max(0, Math.min(1, ((p.x - e.a.x) * dx + (p.y - e.a.y) * dy) / l2));
                      onPickStair(e.level, e.edge, t);
                    }}
                  >
                    <title>להציב כאן מדרגות</title>
                  </line>
                </g>
              ))}
            </g>
          )}

          {areaPreview && (
            <g>
              <polygon
                className="pointer-events-none"
                points={areaPreview.polygon.map((p) => `${p.x},${p.y}`).join(" ")}
                fill="none"
                stroke="var(--color-accent)"
                strokeWidth={2}
                strokeDasharray="6 4"
                vectorEffect="non-scaling-stroke"
              />
              <g className={onDeckMove ? undefined : "pointer-events-none"} opacity={areaPreview.stale ? 0.35 : 1}>
                {(() => {
                  // The decks and the holes, each as what the fill state knows it by (DeckRef): a
                  // piece by its index, a laid deck by its place in the layout.
                  type Geom = { centre: Point; rotation: number; widthMm: number; depthMm: number; outline?: Point[] };
                  const all: { ref: DeckRef; g: Geom; hole: boolean }[] = [
                    ...areaPreview.decks.map((d, i) => ({ ref: d.piece !== undefined ? { kind: "piece" as const, index: d.piece } : { kind: "deck" as const, index: i }, g: d as Geom, hole: false })),
                    ...(areaPreview.holes ?? []).map((h) => ({ ref: { kind: "piece" as const, index: h.piece }, g: h as Geom, hole: true })),
                  ];
                  const frame = areaPreview.frame;
                  const boxOf = (g: Geom) => deckBox(toStageFrame(frame, g.centre), g.widthMm, g.depthMm, g.rotation - frame.rotation);
                  return all.map(({ ref, g: d, hole }, k) => {
                    const pinnedDeck = ref.kind === "piece";
                    const picked = sameDeckRef(areaPreview.picked, ref);
                    const look = hole
                      ? {
                          fill: "var(--color-canvas)",
                          fillOpacity: 0.9,
                          stroke: picked ? "var(--color-accent)" : "var(--color-ink-soft)",
                          strokeWidth: picked ? 3 : 1.5,
                          strokeDasharray: "5 3",
                          vectorEffect: "non-scaling-stroke" as const,
                        }
                      : {
                          fill: "var(--color-accent-tint)",
                          fillOpacity: pinnedDeck ? 1 : 0.85,
                          stroke: "var(--color-accent)",
                          strokeWidth: picked ? 3 : 1.5,
                          vectorEffect: "non-scaling-stroke" as const,
                        };
                    /** A press on a deck: a click picks it; a drag carries it, snapped flush to its
                     *  neighbours and the line in the STAGE's frame, and pins it where it is let go.
                     *  The element itself is moved by a transform per frame — no render per move. */
                    const press = onDeckMove
                      ? (e: React.PointerEvent<SVGGElement>) => {
                          e.stopPropagation();
                          const el = e.currentTarget;
                          const start = toStageFrame(frame, ctx.clientToMm(e.clientX, e.clientY));
                          const local = toStageFrame(frame, d.centre);
                          const box = boxOf(d);
                          const others = all.flatMap((o, j) => {
                            if (j === k) return [];
                            const b = boxOf(o.g);
                            return b ? [b] : [];
                          });
                          const bounds = boundsOf(areaPreview.polygon.map((q) => toStageFrame(frame, q)));
                          let landed: Point | null = null;
                          startPointerGesture(e, {
                            onMove: (ev) => {
                              const now = toStageFrame(frame, ctx.clientToMm(ev.clientX, ev.clientY));
                              const want = { x: local.x + now.x - start.x, y: local.y + now.y - start.y };
                              const at = box && !ev.altKey ? snapDeck({ ...box, centre: want }, others, bounds, ctx.mm(8)) : { x: Math.round(want.x), y: Math.round(want.y) };
                              const room = toRoom(frame, at);
                              landed = { x: Math.round(room.x), y: Math.round(room.y) };
                              el.setAttribute("transform", `translate(${landed.x - d.centre.x} ${landed.y - d.centre.y})`);
                            },
                            onEnd: (_ev, moved) => {
                              el.removeAttribute("transform");
                              if (moved && landed) onDeckMove(ref, landed);
                              else onDeckPick?.(ref);
                            },
                          });
                        }
                      : undefined;
                    /** Right-click: the deck's own verbs (studio-screen deckMenu), on the deck picked. */
                    const menu = deckMenu
                      ? (e: React.MouseEvent<SVGGElement>) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (!picked) onDeckPick?.(ref);
                          ctx.openMenu?.(e.clientX, e.clientY, deckMenu(ref));
                        }
                      : undefined;
                    const size = `${Math.round(d.widthMm / 10)}×${Math.round(d.depthMm / 10)}`;
                    return (
                      <g
                        key={`${ref.kind}-${ref.index}`}
                        className={onDeckMove ? "cursor-move touch-none" : undefined}
                        style={onDeckMove ? { pointerEvents: "visiblePainted" } : undefined}
                        role={onDeckMove ? "button" : undefined}
                        aria-label={onDeckMove ? `${hole ? "פתח ללא פלטה" : "פלטה"} ${size} - גרירה למקום, לחיצה לבחירה, לחיצה ימנית לפעולות` : undefined}
                        onPointerDown={press}
                        onClick={onDeckMove ? (e) => e.stopPropagation() : undefined}
                        onContextMenu={menu}
                      >
                        {/* A whole piece — a quarter-round in a corner, a curved deck on the rim, a deck
                            put by hand, a hole — is drawn as its own outline. */}
                        {d.outline ? (
                          <polygon points={d.outline.map((q) => `${q.x},${q.y}`).join(" ")} {...look} />
                        ) : (
                          <rect x={-d.widthMm / 2} y={-d.depthMm / 2} width={d.widthMm} height={d.depthMm} transform={`translate(${d.centre.x} ${d.centre.y}) rotate(${d.rotation})`} {...look} />
                        )}
                        {/* A hole is crossed out: nothing is laid there. */}
                        {hole && d.outline && d.outline.length >= 4 && (
                          <g className="pointer-events-none" stroke="var(--color-muted)" strokeWidth={1} vectorEffect="non-scaling-stroke">
                            <line x1={d.outline[0].x} y1={d.outline[0].y} x2={d.outline[2].x} y2={d.outline[2].y} vectorEffect="non-scaling-stroke" />
                            <line x1={d.outline[1].x} y1={d.outline[1].y} x2={d.outline[3].x} y2={d.outline[3].y} vectorEffect="non-scaling-stroke" />
                          </g>
                        )}
                        {/* A deck put by hand wears a pin at its middle. */}
                        {pinnedDeck && !hole && <circle cx={d.centre.x} cy={d.centre.y} r={ctx.mm(3.5)} fill="var(--color-accent)" stroke="var(--color-canvas)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" className="pointer-events-none" />}
                      </g>
                    );
                  });
                })()}
                {/* What the catalog does not have — a quarter-round, a curved deck — where it goes:
                    the panel's "חסר בקטלוג" names it and adds it. */}
                {areaPreview.missing?.map((m, i) => <MissingPieceShape key={`m${i}`} outline={m.outline} />)}
              </g>
              {areaPreview.polygon.map((a, i) => {
                const b = areaPreview.polygon[(i + 1) % areaPreview.polygon.length];
                const L = Math.hypot(b.x - a.x, b.y - a.y);
                // With grips on, each side's length is OutlineHandles' own pill — typed into, not just read.
                if (L < 1 || areaPreview.curved || onAreaReshape) return null;
                const font = ctx.mm(11);
                const sgn = signedArea(areaPreview.polygon) >= 0 ? 1 : -1;
                const at = { x: (a.x + b.x) / 2 + ((sgn * (b.y - a.y)) / L) * font * 1.5, y: (a.y + b.y) / 2 + ((-sgn * (b.x - a.x)) / L) * font * 1.5 };
                return (
                  <text
                    key={`len-${i}`}
                    x={at.x}
                    y={at.y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="var(--color-accent)"
                    stroke="var(--color-canvas)"
                    strokeWidth={font * 0.35}
                    paintOrder="stroke"
                    style={{ fontSize: font, fontWeight: 600 }}
                    className="nums pointer-events-none"
                  >
                    {`${(L / 1000).toFixed(2)} מ׳`}
                  </text>
                );
              })}
              {areaPreview.polygon.map((a, i) => {
                const b = areaPreview.polygon[(i + 1) % areaPreview.polygon.length];
                const isFront = i === areaPreview.front;
                return (
                  <g key={i}>
                    {isFront && (
                      <line
                        className="pointer-events-none"
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        stroke="var(--color-accent)"
                        strokeWidth={2}
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                    <line
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke="transparent"
                      strokeWidth={16}
                      vectorEffect="non-scaling-stroke"
                      className={isFront ? undefined : "cursor-pointer"}
                      style={{ pointerEvents: "stroke" }}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onPickFront(i);
                      }}
                    >
                      <title>{isFront ? "חזית הבמה" : "לקבוע כחזית הבמה"}</title>
                    </line>
                  </g>
                );
              })}
              {onAreaReshape &&
                (() => {
                  const poly = areaPreview.polygon;
                  const fa = poly[areaPreview.front];
                  const fb = poly[(areaPreview.front + 1) % poly.length];
                  const refDeg = fa && fb ? (Math.atan2(fb.y - fa.y, fb.x - fa.x) * 180) / Math.PI : 0;
                  const same = (q: Point) => q;
                  return (
                    <OutlineHandles
                      outline={poly}
                      refDeg={refDeg}
                      front={areaPreview.front}
                      toRoom={same}
                      fromRoom={same}
                      ctx={ctx}
                      snap={areaLengthSnap ? (mm, magnetMm) => areaLengthSnap(mm, { magnetMm }) : undefined}
                      wallDistance={(q) => nearestWall(plan.structure, q)?.distanceMm ?? Infinity}
                      walls={walls}
                      // Not a level's: it is drawn in its stage's frame (EVE-66 D6).
                      join={areaRefDeg === undefined ? (raw, free) => ctx.join(raw, { free })?.p ?? null : undefined}
                      onChange={(next) => onAreaReshape(next, areaPreview.front)}
                      onSplit={(i) => {
                        const r = splitSide(poly, areaPreview.front, i);
                        onAreaReshape(r.outline, r.front);
                      }}
                      onRemove={(k) => {
                        const r = removeVertex(poly, areaPreview.front, k);
                        if (r.outline.length < 3) return;
                        if (selfIntersects(r.outline)) onAreaRefused?.("קווי הבמה יחצו זה את זה");
                        // The side the two corners make may cut through a wall the corner went round.
                        else if (walls.length && crossesWalls(r.outline, walls, poly)) onAreaRefused?.("הבמה תעבור דרך קיר");
                        else onAreaReshape(r.outline, r.front);
                      }}
                      onRefused={onAreaRefused}
                    />
                  );
                })()}
            </g>
          )}

          {/* Every breach, on top of everything: a dashed line across the air that is too narrow,
              and how much there is against how much was asked for. Drawn whatever the halo toggle
              says — see showClearance. */}
          {clearance.issues.map((iss) => {
            const mid = { x: (iss.from.x + iss.to.x) / 2, y: (iss.from.y + iss.to.y) / 2 };
            return (
              <g key={`breach-${iss.a}-${iss.b}`} className="pointer-events-none">
                <line
                  x1={iss.from.x}
                  y1={iss.from.y}
                  x2={iss.to.x}
                  y2={iss.to.y}
                  stroke="var(--color-warn)"
                  strokeWidth={2}
                  strokeDasharray="4 3"
                  vectorEffect="non-scaling-stroke"
                />
                <circle cx={iss.from.x} cy={iss.from.y} r={ctx.mm(3)} fill="var(--color-warn)" />
                <circle cx={iss.to.x} cy={iss.to.y} r={ctx.mm(3)} fill="var(--color-warn)" />
                <text
                  x={mid.x}
                  y={mid.y}
                  dy={-ctx.mm(8)}
                  textAnchor="middle"
                  fill="var(--color-warn-ink)"
                  style={{ fontSize: ctx.mm(11), fontWeight: 600, direction: "ltr", paintOrder: "stroke", stroke: "var(--color-surface)", strokeWidth: ctx.mm(3), strokeLinejoin: "round" }}
                  className="nums"
                >
                  {iss.distance < 1 ? "0" : (iss.distance / 1000).toFixed(2)} / {(iss.required / 1000).toFixed(2)} מ׳
                </text>
              </g>
            );
          })}
          {/* What a client changed on the sketch (SketchDelta), over everything that stands on it: drawn
              under the floor pass, a stage laid over a moved table hid the change being decided. */}
          {extraOverlay?.(ctx)}
          {pressOverlay?.(ctx)}
        </>
      )}
    />
  );
}

/** The colour a placed item is drawn in: the shade the designer picked, or the neutral surface for
 *  a product whose shades carry no colour (or that has none at all). */
function swatchOf(r: Resolved | undefined, fallback = "var(--color-surface)"): string {
  return r?.swatch ?? fallback;
}

// A drape hung on its RAIL (F: curtains; lib/studio/rail.ts): a wall's stretch as it always was, a
// stretch of one side of a tall thing, or a free-standing rod. Drawn as a band lying along the line,
// thick enough to read at plan scale — a curtain is a surface you see, not a hairline — on the wall's
// own line (a sketch drape has always straddled it), on the side it hangs out to for a side rail, and
// under its rod for a rod, the rod's posts marked. Selecting it puts a grip on each end: on a wall or
// a side the end slides along it, on a rod each post moves (a ר's arm held to its reach). Its other
// dimension is the line's, and its height the rail's.
const DRAPE_MM = 220; // drawn thickness of the band, in plan millimetres

/** Where a dragged grip of a drape puts its rail — the one vocabulary the end grips need. */
function railGripped(rail: Rail, line: RailLine, which: number, p: Point): Rail | null {
  if (rail.type === "wall" && line.wall) {
    const t = line.wall.track.nearestT(p);
    const lo = Math.min(rail.from, rail.to);
    const hi = Math.max(rail.from, rail.to);
    return which === 0 ? { ...rail, from: t, to: hi } : { ...rail, from: lo, to: t };
  }
  if (rail.type === "side" && line.side) {
    const side = line.side.side;
    let best = { d: Infinity, s: 0 };
    for (let k = 0; k < side.points.length - 1; k++) {
      const a = side.points[k];
      const b = side.points[k + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const l2 = dx * dx + dy * dy;
      const u = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
      const d = Math.hypot(p.x - (a.x + dx * u), p.y - (a.y + dy * u));
      if (d < best.d) best = { d, s: side.cum[k] + u * Math.sqrt(l2) };
    }
    const t = side.L > 0 ? best.s / side.L : 0;
    const lo = Math.min(rail.from, rail.to);
    const hi = Math.max(rail.from, rail.to);
    return which === 0 ? { ...rail, from: t, to: hi } : { ...rail, from: lo, to: t };
  }
  if (rail.type === "rod") return rodPointMoved(rail, which, p);
  return null;
}

const DrapeNode = memo(function DrapeNode({
  placement,
  rail,
  lines,
  selected,
  locked,
  ctx,
  onSelect,
  onRail,
  onEndSpan,
}: {
  placement: Placement;
  /** Its rail, read once (railOf) — the legacy span as a wall rail. */
  rail: Rail;
  /** The rail resolved (lib/studio/rail.ts) — remembered per rail, so a drape that did not move is
   *  handed the same array frame after frame and this node is not redrawn. */
  lines: RailLine[];
  selected: boolean;
  /** Pinned on this plan (Placement.locked): selected, but its end grips are not offered. */
  locked?: boolean;
  ctx: CanvasLayerContext;
  onSelect: (id: string, additive: boolean) => void;
  onRail: (id: string, rail: Rail) => void;
  /** The end of one slide along the wall — the host closes its history entry here. */
  onEndSpan: () => void;
}) {
  const still = useContext(StillPlan);
  // A drape whose wall (or thing) was deleted draws nothing. It is not lost — it still lists and
  // prices, and the inspector says so — but there is no honest place to put it here.
  const line = lines[0];
  if (!line) return null;

  const r = resolve(placement.variantId);
  // A BARE ROD (the built-in מוט וילון placed by itself — lib/studio/rail.ts isRodRow): the rod and
  // its posts, with no cloth on it. It takes the pointer along a band as wide as a curtain's, so it is
  // as easy to pick up as one.
  const bare = isRodRow(r?.product);
  const colour = swatchOf(r, bare ? "var(--color-ink-soft)" : "var(--color-accent-tint)");
  const style = curtainStyleOf(r?.product);
  // The cloth's middle line: the rail's own line when it straddles it, a half band out on its side.
  const cloth = railClothLine(line, DRAPE_MM);
  // A ROD is carried by its body — the curtain on it, or the bare rod itself: every post moves
  // together (railMoved). A drape on a wall or a side has no body to carry; its ends slide.
  const carries = rail.type === "rod" && !locked;
  const pressBody = (e: React.PointerEvent) => {
    e.stopPropagation();
    if (!carries || e.button !== 0) return;
    const from = rail;
    const start = ctx.clientToMm(e.clientX, e.clientY);
    startPointerGesture(e, {
      onStart: () => onSelect(placement.id, false),
      onMove: (ev) => {
        const at = ctx.clientToMm(ev.clientX, ev.clientY);
        onRail(placement.id, railMoved(from, Math.round(at.x - start.x), Math.round(at.y - start.y)));
      },
      onEnd: (_ev, moved) => {
        if (moved) onEndSpan();
      },
    });
  };
  // The grips: the two ends of the stretch on a wall or a side; every post (and a cantilevered tip)
  // on a rod.
  const grips: Point[] = rail.type === "rod" ? rodPath(rail) : [line.path[0], line.path[line.path.length - 1]];

  const dragGrip = (which: number) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.stopPropagation();
      onSelect(placement.id, false);
      startPointerGesture(e, {
        onMove: (ev) => {
          // Slid along the wall itself — round the bow on a curved one, round a curved side — or a
          // rod's post carried to the pointer.
          const next = railGripped(rail, line, which, ctx.clientToMm(ev.clientX, ev.clientY));
          if (next) onRail(placement.id, next);
        },
        onEnd: (_ev, moved) => {
          if (moved) onEndSpan();
        },
      });
    },
    onClick: (e: React.MouseEvent) => e.stopPropagation(),
  });

  const run = cloth.map((q) => `${q.x},${q.y}`).join(" ");
  const where = bare ? "בלי וילון" : rail.type === "wall" ? "על הקיר" : rail.type === "side" ? "על הצד" : "על מוט";
  // The rod as it is: its thickness to scale (never thinner than a few pixels, or a 3 cm bar is a
  // hair at hall scale), its posts likewise.
  const rodMm = rail.type === "rod" ? Math.max(rodThickMm(rail), bare ? ctx.mm(3.5) : 0) : 0;
  const postMm = rail.type === "rod" ? Math.max(rodPostMm(rail), ctx.mm(6)) : ctx.mm(6);
  // Tied on its rod (lib/studio/curtain-tie.ts): a dot at each tie and the height beside the first.
  const tie = curtainTieOf(placement, rail, bare);
  return (
    <g>
      <polyline
        points={run}
        fill="none"
        stroke={bare ? "transparent" : colour}
        strokeWidth={DRAPE_MM}
        strokeLinecap="butt"
        strokeLinejoin="round"
        opacity={0.9}
        pointerEvents="stroke"
        {...pressable(still, `${r?.label ?? (bare ? "מוט וילון" : "וילון")} - ${(line.lengthMm / 1000).toFixed(1)} מטר ${where}`)}
        className={(carries ? "cursor-move" : "cursor-pointer") + " touch-none focus:outline-none"}
        onPointerDown={pressBody}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(placement.id, isAdditiveClick(e));
        }}
      />
      {/* Its pleats — the fabric gathered on the rail, in the row's style — so a drape reads as
          cloth, not as paint. */}
      {!bare && <DrapePleatsAlong line={cloth} depthMm={DRAPE_MM} ink={isDark(colour) ? "#ffffff" : "var(--color-item-ink)"} opacity={isDark(colour) ? 0.45 : 0.35} style={style} />}
      {/* A rod's own marks: the rod and a post at every end and bend but a cantilevered tip — a bare
          rod in its own shade, at its thickness. */}
      {line.posts && <RodMarks path={line.path} posts={line.posts} brackets={line.brackets} hangers={line.hangers} postMm={postMm} ink={bare ? "var(--color-ink)" : "var(--color-ink-soft)"} rodMm={bare ? rodMm : undefined} fill={bare ? colour : undefined} />}
      {tie && <TieMarks path={line.path} tie={tie} r={ctx.mm(5)} fill={colour} labelMm={ctx.mm(11)} label={line.topMm ? tieLabel(tie, line.topMm, placement.dropMm) : undefined} />}
      {/* The selection outline is a second stroke rather than a colour change: a drape's whole
          point is the colour it is, and highlighting must not repaint it. */}
      <polyline
        points={run}
        fill="none"
        stroke={selected ? "var(--color-accent)" : "var(--color-ink-soft)"}
        strokeWidth={selected ? 3 : 1}
        strokeOpacity={selected ? 1 : 0.5}
        vectorEffect="non-scaling-stroke"
        className="pointer-events-none"
      />
      {selected && !locked &&
        grips.map((p, which) => (
          <circle
            key={which}
            cx={p.x}
            cy={p.y}
            r={ctx.mm(7)}
            fill="var(--color-canvas)"
            stroke="var(--color-accent)"
            strokeWidth={2.5}
            vectorEffect="non-scaling-stroke"
            tabIndex={0}
            role="slider"
            aria-label={rail.type === "rod" ? `עמוד ${which + 1} של המוט` : which === 0 ? "תחילת הווילון" : "סוף הווילון"}
            className="cursor-ew-resize touch-none focus:outline-none"
            onKeyDown={(e) => {
              // On a wall the arrows slide the end along it, as before (2% a step, 10% with Shift).
              if (rail.type !== "wall" || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
              e.preventDefault();
              const step = (e.shiftKey ? 0.1 : 0.02) * (e.key === "ArrowLeft" ? -1 : 1);
              const lo = Math.min(rail.from, rail.to);
              const hi = Math.max(rail.from, rail.to);
              const at = which === 0 ? lo : hi;
              const next = Math.max(0, Math.min(1, at + step));
              onRail(placement.id, which === 0 ? { ...rail, from: next, to: hi } : { ...rail, from: lo, to: next });
              onEndSpan();
            }}
            {...dragGrip(which)}
          />
        ))}
    </g>
  );
});

// A JOIN of rugs (EVE-128, lib/studio/rug-join.ts): its union outline stroked once, and the weave or
// its largest member's contour along that outline — over the members, which draw only their fills.
// Takes no pointer: a press goes through to the member under it, which drags the whole group.
const RugJoinNode = memo(function RugJoinNode({ join, selected }: { join: RugJoin; selected: boolean }) {
  const footprint = useMemo<Footprint>(() => ({ kind: "custom", outline: join.local }), [join]);
  return (
    <g transform={`translate(${join.centre.x} ${join.centre.y})`} className="pointer-events-none">
      <RugPattern w={join.widthMm} h={join.depthMm} weaveMm={join.narrowMm} border={join.border} footprint={footprint} />
      <path
        d={outlinePathD(join.local)}
        fill="none"
        stroke={selected ? "var(--color-accent)" : "var(--color-border)"}
        strokeWidth={selected ? 3 : 1.5}
        vectorEffect="non-scaling-stroke"
      />
    </g>
  );
});

// A carpet laid on the floor: a rectangle in its own colour, sized on the plan rather than in the
// catalog. Dragging a corner stretches it, keeping the opposite corner where it is — which is what
// grabbing a corner of a rug means, and why the resize reports a new centre alongside a new size.
/** A printed rug's outline in its own frame (EVE-129), cached per placement object: a pan or a zoom
 *  re-renders the node without sampling its curves again. */
// Kept per placement object WITH the size it was laid at: a rug sized by its row (no sizeMm of its
// own) changes size when the row does, and the same placement must not keep the old outline.
const printClips = new WeakMap<Placement, { w: number; d: number; clip: Point[] }>();
function printClipOf(p: Placement, size: { widthMm: number; depthMm: number }): Point[] {
  const hit = printClips.get(p);
  if (hit && hit.w === size.widthMm && hit.d === size.depthMm) return hit.clip;
  const clip = rugLocalOutline(p, size);
  printClips.set(p, { w: size.widthMm, d: size.depthMm, clip });
  return clip;
}

const CarpetNode = memo(function CarpetNode({
  placement,
  selected,
  locked,
  ctx,
  drag,
  onResize,
  onBow,
  onCorner,
  onOutline,
  onPrint,
  onEndResize,
  joined,
}: {
  placement: Placement;
  selected: boolean;
  /** Pinned on this plan (Placement.locked): selected, but no corner, side or bow grips. */
  locked?: boolean;
  ctx: CanvasLayerContext;
  drag: DragProps;
  onResize: (id: string, sizeMm: { widthMm: number; depthMm: number }, position: Point) => void;
  /** A side pulled out or pushed in; null = every side straight again. Absent on a host that only looks. */
  onBow?: (id: string, bows: RugBows | null) => void;
  /** A corner rounded; null = every corner square again. */
  onCorner?: (id: string, corners: RugCorners | null) => void;
  /** A FREE rug's side bent (EVE-127): its whole outline, about the centre the gesture began at. */
  onOutline?: (id: string, shape: { outline: Point[]; edgeCurves: (EdgeCurve | null)[]; holes?: Point[][] }, position: Point, rotation: number) => void;
  /** Its print moved by the grip at its middle (EVE-129). */
  onPrint?: (id: string, print: RugPrint) => void;
  onEndResize: () => void;
  /** One of a JOIN's rugs (EVE-128): drawn as its plain fill — no stroke, weave, contour or fringe;
   *  the join draws those once round the outside (RugJoinNode). */
  joined?: "plain" | "picked";
}) {
  const still = useContext(StillPlan);
  const r = resolve(placement.variantId);
  const size = placement.sizeMm ?? fallbackSize(r);
  const { x, y } = placement.position;
  const halfW = size.widthMm / 2;
  const halfD = size.depthMm / 2;
  const rot = placement.rotation || 0;
  // MIRRORED (Placement.mirrored, EVE-184): its SHAPE is drawn turned over — a half-moon's curve on the
  // other side, as the 3D room and the printed map draw it — and its pictures (its surface, its print)
  // are turned back inside so they read as printed. Everything it stores stays in its own unmirrored
  // frame: a grip is drawn at `own(q)` and a pointer read back through `toOwn`.
  const flip = !!placement.mirrored;
  const own = (q: Point): Point => ({ x: x + (flip ? -q.x : q.x), y: y + q.y });
  const toOwn = (client: Point, centre: Point): Point => {
    const local = toLocalFrame(client, centre, rot);
    return flip ? { x: -local.x, y: local.y } : local;
  };
  // A carpet laid to an OUTLINE — over a surface or a stage, or let go from one (lib/studio/cover.ts):
  // that shape, its holes cut, centred on its box; no bows or rounded corners of its own (those are a
  // rectangle's), and while it is laid OVER something no grip at all — its caller passes `locked`.
  const carpet = carpetShape(placement);
  const carpetFp = carpet ? carpetFootprint(carpet) : undefined;
  // Curved sides and rounded corners (lib/studio/rug-shape.ts): the same rug, about the same centre,
  // with the outline's sides bowed and its corners cut to arcs. The surface and picture are drawn
  // through a footprint the seams recentre on its bounds, so they are carried back by `centre`.
  const rugShape = carpet ? undefined : rugShapeOf(placement);
  const bows = rugShape?.bows;
  const corners = rugShape?.corners;
  const bowed = rugShape ? rugOutline(size.widthMm, size.depthMm, rugShape) : null;
  // Its form (EVE-127): a ROUND rug stays round when a corner is dragged; a FREE one (drawn with the
  // area pen) bends a side by its middle grip, as a rectangle's bows do.
  const form = r?.product.category === "rugs" ? rugFormOf(placement, size) : "rect";
  // Its PRINT (EVE-129): cut to the rug's own outline, sampled once per shape.
  const print = placement.print;
  const printClipTo = print ? printClipOf(placement, size) : null;
  // Its shade, else the fill its catalog row was given in the appearance editor, else the neutral
  // inset — translucent by default, so whatever stands on the rug still reads through it.
  const style = resolveStyle(productStyle(r?.product), "screen", {
    fill: "var(--color-inset)",
    fillOpacity: 0.85,
    stroke: "var(--color-border)",
    strokeWidth: 1.5,
  });

  // What it is woven of: its own texture, else its row's material (lib/catalog/material-look.ts), tinted by its shade.
  const rugLook = materialLook(r?.product.appearance, placement.variantId, r?.swatch ?? r?.product.appearance?.style?.fill);

  const shape = {
    ...draggable(placement.position, ctx, drag),
    fill: swatchOf(r, style.fill),
    fillOpacity: style.fillOpacity,
    // A join's member draws no edge of its own — the join's outline is its edge — except, thin and
    // dashed, when it is picked WITHOUT the rest of its join: which rug its side grips belong to.
    stroke: joined === "plain" ? "none" : selected ? "var(--color-accent)" : style.stroke,
    strokeOpacity: selected ? 1 : style.strokeOpacity,
    strokeWidth: joined === "picked" ? 1.5 : selected ? 3 : style.strokeWidth,
    strokeDasharray: joined === "picked" ? "6 4" : style.dashArray.length ? style.dashArray.join(" ") : undefined,
    vectorEffect: "non-scaling-stroke" as const,
    ...pressable(still, `${r?.label ?? "שטיח"} - ${(size.widthMm / 1000).toFixed(1)}×${(size.depthMm / 1000).toFixed(1)} מטר`),
    className: "cursor-move touch-none focus:outline-none",
  };

  return (
    <g transform={rot ? `rotate(${rot} ${x} ${y})` : undefined}>
      <g transform={flip ? `translate(${x} ${y}) ${MIRROR_TRANSFORM} translate(${-x} ${-y})` : undefined}>
      {carpet ? (
        <path {...shape} transform={`translate(${x} ${y})`} d={carpetPathD(carpet)} fillRule="evenodd" />
      ) : bowed ? (
        <path {...shape} transform={`translate(${x} ${y})`} d={outlinePathD(bowed.outline, bowed.edgeCurves)} />
      ) : (
        <rect {...shape} x={x - halfW} y={y - halfD} width={size.widthMm} height={size.depthMm} rx={r?.product.category === "dance-floors" ? 0 : Math.min(size.widthMm, size.depthMm) * 0.03} />
      )}
      {/* A lawn runner, a sisal mat, a printed rug: what it is woven of (or the designer's own
          picture of it), tinted by its shade. Over the rect (which keeps the pointer), under the
          border and the handles. */}
      {anySurface(rugLook) && (
        <g transform={`translate(${x + (bowed?.centre.x ?? 0)} ${y + (bowed?.centre.y ?? 0)})`} className="pointer-events-none">
          <ItemSurface appearance={rugLook} footprint={carpetFp ?? bowed?.footprint ?? { kind: "rect", widthMm: size.widthMm, depthMm: size.depthMm }} color={r?.swatch ?? r?.product.appearance?.style?.fill} seed={placement.id} mirrored={flip} />
        </g>
      )}
      {/* A rug's border and fringe — the two things that make a rectangle on the floor a rug. On a
          rug with curved sides they follow the curves. */}
      {r?.product.category === "rugs" && !joined && (
        <g transform={`translate(${x} ${y})`}>
          {/* Its contour (lib/catalog/border.ts) — this plan's, else its row's — in place of the woven
              line; on a plain rug laid inside the rectangle's own rounded corners. */}
          <RugPattern w={size.widthMm} h={size.depthMm} shape={rugShape} border={borderOf(placement, r?.product)} rx={Math.min(size.widthMm, size.depthMm) * 0.03} footprint={carpetFp} />
        </g>
      )}
      {/* Its PRINT (EVE-129): the picture over the fill and the contour, cut to the rug. */}
      {print && printClipTo && (
        <g transform={`translate(${x} ${y})`}>
          <RugPrintImage print={print} clip={printClipTo} outlined={selected} mirrored={flip} />
        </g>
      )}
      {/* A dance floor (lib/catalog/dance-floor.ts): its panels over its fill, cut to its outline —
          bowed, rounded, or laid over a surface or a stage with its holes. Its row's picture switch
          (MapAppearance.symbol) brings back the plain fill, as the card shows. */}
      {r?.product.category === "dance-floors" && r.product.appearance?.symbol !== false && (
        <g transform={`translate(${x} ${y})`}>
          <DanceFloorPattern w={size.widthMm} h={size.depthMm} shape={rugShape} footprint={carpetFp} holes={carpet?.holes} tone={swatchOf(r, style.fill)} />
        </g>
      )}
      </g>
      {/* …moved by the grip at its middle, held on the rug (holdOnRug). */}
      {selected && !locked && onPrint && print && (
        <circle
          cx={own({ x: print.xMm, y: print.yMm }).x}
          cy={y + print.yMm}
          r={ctx.mm(6)}
          fill="var(--color-canvas)"
          stroke="var(--color-accent)"
          strokeWidth={2.5}
          vectorEffect="non-scaling-stroke"
          className="cursor-move touch-none focus:outline-none"
          tabIndex={0}
          role="button"
          aria-label="ההדפס - גרירה או חיצים להזזה על השטיח"
          onPointerDown={(e) => {
            e.stopPropagation();
            drag.onPress(false);
            const centre = { x, y };
            const from = toOwn(ctx.clientToMm(e.clientX, e.clientY), centre);
            startPointerGesture(e, {
              onMove: (ev) => {
                const local = toOwn(ctx.clientToMm(ev.clientX, ev.clientY), centre);
                onPrint(placement.id, holdOnRug({ ...print, xMm: Math.round(print.xMm + local.x - from.x), yMm: Math.round(print.yMm + local.y - from.y) }, printClipOf(placement, size)));
              },
              onEnd: (_ev, moved) => {
                if (moved) onEndResize();
              },
            });
          }}
          onKeyDown={(e) => {
            // The sketch's own arrow step (lib/studio/nudge.ts: 10cm, Shift 50cm, Alt 1cm) in SCREEN
            // direction, turned into the rug's frame (and back across a mirror) — the print moves, not the rug.
            const d = arrowDelta(e);
            if (!d) return;
            e.preventDefault();
            e.stopPropagation();
            const t = (-rot * Math.PI) / 180;
            const dx = (flip ? -1 : 1) * (d.dx * Math.cos(t) - d.dy * Math.sin(t));
            const dy = d.dx * Math.sin(t) + d.dy * Math.cos(t);
            onPrint(placement.id, holdOnRug({ ...print, xMm: Math.round(print.xMm + dx), yMm: Math.round(print.yMm + dy) }, printClipOf(placement, size)));
            onEndResize();
          }}
          onClick={(e) => e.stopPropagation()}
        />
      )}
      {/* The middle of each side: pull it and the side curves, like the shape canvas's diamond. A
          double-click straightens that side again. */}
      {selected && !locked &&
        onBow && !carpet &&
        [0, 1, 2, 3].map((side) => {
          const at = own(bowHandle(size.widthMm, size.depthMm, rugShape, side));
          return (
            <g
              key={side}
              transform={`rotate(45 ${at.x} ${at.y})`}
              className="cursor-move touch-none focus:outline-none"
              tabIndex={0}
              role="button"
              aria-label="צד השטיח - גרירה לעיקום, לחיצה כפולה ליישור"
              onPointerDown={(e) => {
                e.stopPropagation();
                drag.onPress(false);
                const centre = { x, y };
                startPointerGesture(e, {
                  onMove: (ev) => {
                    const local = toOwn(ctx.clientToMm(ev.clientX, ev.clientY), centre);
                    onBow(placement.id, withBow(bows, side, bowFromPoint(size.widthMm, size.depthMm, side, local)) ?? null);
                  },
                  onEnd: (_ev, moved) => {
                    if (moved) onEndResize();
                  },
                });
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                if (bows?.[side]) {
                  onBow(placement.id, withBow(bows, side, 0) ?? null);
                  onEndResize();
                }
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <rect
                x={at.x - ctx.mm(5)}
                y={at.y - ctx.mm(5)}
                width={ctx.mm(10)}
                height={ctx.mm(10)}
                rx={ctx.mm(2)}
                fill={bows?.[side] ? "var(--color-accent)" : "var(--color-canvas)"}
                stroke="var(--color-accent)"
                strokeWidth={2.5}
                vectorEffect="non-scaling-stroke"
              />
            </g>
          );
        })}
      {/* A FREE rug's sides (EVE-127): the middle of each, pulled, bends it — the rectangle's bow grip
          on any outline; a double-click straightens it. Never on a carpet laid over a stage or a
          surface: that one is `locked`, its shape the thing's. */}
      {selected && !locked &&
        onOutline && carpet && form === "free" &&
        carpet.outline.map((a, side) => {
          const n = carpet.outline.length;
          const b = carpet.outline[(side + 1) % n];
          const curve = carpet.edgeCurves?.[side] ?? null;
          const at = own(edgeMidpoint(a, b, curve));
          // In its own frame, so a mirrored rug stays mirrored (setPlacementOutline `ownFrame`).
          const write = (next: EdgeCurve | null) => {
            const edgeCurves = carpet.outline.map((_, i) => (i === side ? next : (carpet.edgeCurves?.[i] ?? null)));
            onOutline(placement.id, { outline: carpet.outline, edgeCurves, ...(carpet.holes.length ? { holes: carpet.holes } : {}) }, { x, y }, rot);
          };
          return (
            <g
              key={`side-${side}`}
              transform={`rotate(45 ${at.x} ${at.y})`}
              className="cursor-move touch-none focus:outline-none"
              tabIndex={0}
              role="button"
              aria-label="צד השטיח - גרירה לעיקום, לחיצה כפולה ליישור"
              onPointerDown={(e) => {
                e.stopPropagation();
                drag.onPress(false);
                const centre = { x, y };
                startPointerGesture(e, {
                  onMove: (ev) => {
                    const local = toOwn(ctx.clientToMm(ev.clientX, ev.clientY), centre);
                    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
                    write(Math.hypot(local.x - mid.x, local.y - mid.y) < ctx.mm(4) ? null : bulgeToCurve(a, b, local));
                  },
                  onEnd: (_ev, moved) => {
                    if (moved) onEndResize();
                  },
                });
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                if (curve) {
                  write(null);
                  onEndResize();
                }
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <rect
                x={at.x - ctx.mm(5)}
                y={at.y - ctx.mm(5)}
                width={ctx.mm(10)}
                height={ctx.mm(10)}
                rx={ctx.mm(2)}
                fill={curve ? "var(--color-accent)" : "var(--color-canvas)"}
                stroke="var(--color-accent)"
                strokeWidth={2.5}
                vectorEffect="non-scaling-stroke"
              />
            </g>
          );
        })}
      {/* Inside each corner, on its diagonal: a round grip that pulls THAT corner's radius — a rug
          may be rounded on two corners and square on the other two (2026-10-31, the user: "dragging
          one should not do all of them") — and every corner's at once with Alt. A double-click
          squares that corner. It rides the arc's middle, a few pixels in, clear of the resize grip
          on the corner itself. */}
      {selected && !locked &&
        onCorner && !carpet &&
        [0, 1, 2, 3].map((i) => {
          const inset = ctx.mm(14);
          const g = inwardOf(i);
          const h = cornerHandle(size.widthMm, size.depthMm, corners, i);
          const at = own({ x: h.x + g.x * inset, y: h.y + g.y * inset });
          const rounded = !!corners?.[i];
          return (
            <circle
              key={`corner-${i}`}
              cx={at.x}
              cy={at.y}
              r={ctx.mm(5)}
              fill={rounded ? "var(--color-accent)" : "var(--color-canvas)"}
              stroke="var(--color-accent)"
              strokeWidth={2.5}
              vectorEffect="non-scaling-stroke"
              className="cursor-move touch-none focus:outline-none"
              tabIndex={0}
              role="button"
              aria-label="פינת השטיח - גרירה לעיגול הפינה (Alt - כל הפינות יחד), לחיצה כפולה ליישור"
              onPointerDown={(e) => {
                e.stopPropagation();
                drag.onPress(false);
                const centre = { x, y };
                startPointerGesture(e, {
                  onMove: (ev) => {
                    const local = toOwn(ctx.clientToMm(ev.clientX, ev.clientY), centre);
                    const r = cornerFromPoint(size.widthMm, size.depthMm, i, local, inset);
                    onCorner(placement.id, withCorner(corners, ev.altKey ? "all" : i, r) ?? null);
                  },
                  onEnd: (_ev, moved) => {
                    if (moved) onEndResize();
                  },
                });
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                if (corners?.[i]) {
                  onCorner(placement.id, withCorner(corners, i, 0) ?? null);
                  onEndResize();
                }
              }}
              onClick={(e) => e.stopPropagation()}
            />
          );
        })}
      {selected && !locked &&
        CORNERS.map(([sx, sy]) => {
          const corner = own({ x: sx * halfW, y: sy * halfD });
          return (
            <rect
              key={`${sx},${sy}`}
              x={corner.x - ctx.mm(5)}
              y={corner.y - ctx.mm(5)}
              width={ctx.mm(10)}
              height={ctx.mm(10)}
              fill="var(--color-canvas)"
              stroke="var(--color-accent)"
              strokeWidth={2.5}
              vectorEffect="non-scaling-stroke"
              className={((flip ? -sx : sx) === sy ? "cursor-nwse-resize" : "cursor-nesw-resize") + " touch-none focus:outline-none"}
              tabIndex={0}
              role="button"
              aria-label="פינה - גרירה לשינוי הגודל"
              onPointerDown={(e) => {
                e.stopPropagation();
                drag.onPress(false);
                // The frame the gesture began in: the opposite corner is held where it WAS, whatever
                // the rug's centre becomes as it is stretched.
                const centre = { x, y };
                const fixed = { x: -sx * halfW, y: -sy * halfD };
                startPointerGesture(e, {
                  onMove: (ev) => {
                    // Work in the carpet's own frame so a rotated one still stretches along its edges
                    // rather than along the world axes.
                    const local = toOwn(ctx.clientToMm(ev.clientX, ev.clientY), centre);
                    let widthMm = Math.max(MIN_CARPET_MM, Math.abs(local.x - fixed.x));
                    let depthMm = Math.max(MIN_CARPET_MM, Math.abs(local.y - fixed.y));
                    if (form === "round") widthMm = depthMm = Math.max(widthMm, depthMm);
                    const centreLocal = { x: fixed.x + (sx * widthMm) / 2, y: fixed.y + (sy * depthMm) / 2 };
                    onResize(placement.id, { widthMm: Math.round(widthMm), depthMm: Math.round(depthMm) }, fromLocalFrame({ x: flip ? -centreLocal.x : centreLocal.x, y: centreLocal.y }, centre, rot));
                  },
                  onEnd: (_ev, moved) => {
                    if (moved) onEndResize();
                  },
                });
              }}
              onClick={(e) => e.stopPropagation()}
            />
          );
        })}
    </g>
  );
});

/** One chair, seen from above, drawn in the seat's own frame: after its rotation the +x axis points
 *  at the table, so the backrest goes at the far end and the seat runs in under the edge.
 *
 *  Two shapes, not one. A single rounded rectangle is a lozenge — it says "something is here" and
 *  nothing about which way it faces or what it is. The bar across the outer end is the backrest, and
 *  it is the whole difference between a ring of chairs and a ring of dots.
 *
 *  Sized in world millimetres, so chairs shrink with the plan like the tables they belong to; only
 *  the hairline holds a constant screen width, which is what keeps a room of 400 legible zoomed out. */
function Chair({ seat, look }: { seat: Seat; look?: ChairLook }) {
  return (
    <g transform={seatTransform(seat)}>
      {/* The table's own chair (chairLookOf) at its real size, in its style and shade — or the
          standard chair where none is handed (a banquette's). */}
      <SeatChair widthMm={look?.widthMm ?? CHAIR_W_MM} depthMm={look?.depthMm ?? CHAIR_D_MM} style={look?.style} chair={look?.draw} tone={look?.tone} />
    </g>
  );
}

/** A table's (or a block's) ring of chairs, in the frame it is drawn in. Memoised on its plain
 *  props: the seats and the chair look are cached per table (cachedRing), so a ring whose table did
 *  not move is the same `seats` array, the same `look` and the same transform string, and a drag
 *  frame skips every ring but one. */
const SeatRing = memo(function SeatRing({ transform, seats, look }: { transform: string; seats: Seat[]; look?: ChairLook }) {
  return (
    <g transform={transform} className="pointer-events-none">
      {seats.map((seat, i) => (
        <Chair key={i} seat={seat} look={look} />
      ))}
    </g>
  );
});

/** How far a group's dashed outline stands off the tables inside it. */
const GROUP_PAD_MM = 260;

/** A table number's size, in plan mm: true scale (TABLE_NUMBER_MM, no more than half the table's
 *  short side) while that reads at between 11 and 26 screen pixels — so it never shrinks to a speck
 *  zoomed out, nor fills the screen zoomed in on one table. */
const TABLE_NUMBER_MM = 450;
function numberSizeMm(ctx: CanvasLayerContext, shortSideMm: number): number {
  const scale = Math.min(TABLE_NUMBER_MM, shortSideMm > 0 ? shortSideMm * 0.5 : TABLE_NUMBER_MM);
  return Math.max(ctx.mm(11), Math.min(scale, ctx.mm(26)));
}
/** A knocked-out ring of the plan's surface under a block's label, so the seam between two of its
 *  tables stops at the digits instead of running through them. */
const NUMBER_HALO = { paintOrder: "stroke" as const, stroke: "var(--color-surface)", strokeLinejoin: "round" as const };
/** The halo for a label of this size — scaled with the glyphs, so it is a ring and not a blob. */
const haloFor = (sizeMm: number) => ({ ...NUMBER_HALO, strokeWidth: sizeMm * 0.16 });
/** The seat count's size under a number: a step smaller than it (CAPACITY_STEP), but never under 9
 *  screen pixels — a number held at its 11px floor would otherwise carry a count nobody can read.
 *  Always the smaller of the two, since its floor is below the number's. */
const CAPACITY_STEP = 0.6;
function capacitySizeMm(ctx: CanvasLayerContext, numberMm: number): number {
  return Math.max(ctx.mm(9), numberMm * CAPACITY_STEP);
}
/** Where the two lines of a table's label sit: the NUMBER over the COUNT, centred together on the
 *  label's point. A line of digits is about 0.7em high, not the em box, most of which is the descender
 *  space digits never use; the rest is the gap between the two (at 0.78 they touched on screen). */
const LINE = 0.95;
const labelStack = (numberMm: number, capacityMm: number) => ({
  number: -(capacityMm * LINE) / 2,
  capacity: (numberMm * LINE) / 2,
});

const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;
const MIN_CARPET_MM = 300; // a rug you can still grab a corner of

/** What KIND of solid thing a placement is, for the hold (lib/studio/collide.ts: every pair holds
 *  but the ones its MAY_OVERLAP lists) — or undefined for what is not standing on the floor.
 *
 *  The catalog answers the KIND (solidKind, lib/studio/catalog-resolver.ts, which is also what the
 *  rail's drag payload asks); a rug or a dance floor is FLOOR_COVER, which overlaps everything but a
 *  wall. This adds what only a PLACEMENT knows — that it has been put on a table, perched on a
 *  banquette or hung on a rail, and is therefore not standing on the floor whatever its category
 *  says. */
function solidKindOf(p: Placement): string | undefined {
  if (p.tableId || p.perch || isRailed(p)) return undefined;
  const r = resolve(p.variantId);
  if (!r) return undefined;
  if (r.solid) return r.solid;
  return p.layer === "floor" && lies(p) === "carpet" && r.anchor === "free" ? FLOOR_COVER : undefined;
}

/** The hold's kind for a venue feature (collide.ts) — a catalog category's where there is one, so the
 *  house column and a hired column are the same thing to the floor. The ground, a plant, a pergola
 *  (its box is its roof), a built structure or platform (floor to stand on, or a building whose
 *  walls hold already), a curtain and an LED strip are none. */
function featureSolid(f: VenueStructure["features"][number]): string | undefined {
  switch (f.kind) {
    case "stage":
    case "bar":
    case "pool":
      return f.kind;
    case "column":
      return "columns";
    case "fountain":
      return "fountains";
    case "seating":
      return "chairs";
    case "screen":
      return "led-screens";
    case "stairs":
      return "stage-stairs";
    case "ramp":
      return "stage-ramps";
    case "item":
      return f.item ? holdKindOf(f.item.category, f.item.layer) : undefined;
    default:
      return undefined;
  }
}

/** The one box a set of boxes sits inside. What a group drag snaps as, and what a group rotate
 *  turns about — the selection's own extent, axis-aligned, which is the only shape a multi-selection
 *  of a round table and a 4×2 stage has in common. */
function unionBox(boxes: SnapBox[]): SnapBox {
  const minX = Math.min(...boxes.map((b) => b.x - b.widthMm / 2));
  const maxX = Math.max(...boxes.map((b) => b.x + b.widthMm / 2));
  const minY = Math.min(...boxes.map((b) => b.y - b.depthMm / 2));
  const maxY = Math.max(...boxes.map((b) => b.y + b.depthMm / 2));
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2, widthMm: maxX - minX, depthMm: maxY - minY };
}

/** The box a set of things standing at ONE ANGLE (a quarter turn apart at most, and not a whole
 *  quarter turn from the room) take up in THEIR frame — its centre in the room and its shape — or
 *  undefined when they do not. What a group of turned stages is snapped as (snapTurned), as a group
 *  of square ones is snapped as the room's box round them (unionBox). */
function commonFrameBox(boxes: SnapBox[]): { x: number; y: number; shape: BoxShape } | undefined {
  const first = boxes[0]?.shape;
  if (!first || first.round) return undefined;
  const r = first.rotation;
  const off = (deg: number) => {
    const d = (((deg % 90) + 90) % 90) / 90;
    return Math.min(d, 1 - d) * 90;
  };
  if (off(r) < 0.5) return undefined;
  const t = (r * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const b of boxes) {
    const sh = b.shape;
    if (!sh || sh.round || off(sh.rotation - r) >= 0.5) return undefined;
    const across = Math.round((((sh.rotation - r) % 360) + 360) % 360 / 90) % 2 === 1;
    const w = (across ? sh.depthMm : sh.widthMm) / 2;
    const d = (across ? sh.widthMm : sh.depthMm) / 2;
    const fx = b.x * c + b.y * s;
    const fy = -b.x * s + b.y * c;
    minX = Math.min(minX, fx - w);
    maxX = Math.max(maxX, fx + w);
    minY = Math.min(minY, fy - d);
    maxY = Math.max(maxY, fy + d);
  }
  const fx = (minX + maxX) / 2;
  const fy = (minY + maxY) / 2;
  return { x: fx * c - fy * s, y: fx * s + fy * c, shape: { rotation: r, widthMm: maxX - minX, depthMm: maxY - minY } };
}

/** The axis-aligned room a shape takes up once it has been TURNED — what every box on this canvas
 *  is measured with.
 *
 *  A ROUND SHAPE IS THE EXCEPTION AND IT MATTERS: a circle turned is the same circle, so its box
 *  must not grow. It would have, by 41% at 45°, and round tables carry an angle all the time — a
 *  group rotate writes one onto every member — so a hall of 1.80m rounds would each have started
 *  claiming 2.55m of floor for snapping and for the no-overlap rule. Everything else is measured as
 *  the rectangle enclosing it, which is exact at a right angle and generous in between — so the
 *  box carries the true SHAPE along (SnapBox.shape: the circle, or the rectangle at its angle), and
 *  the magnet (lib/studio/collide.ts) and the snap between things at one angle (snapTurned) read
 *  that instead: two 30° decks held apart by their enclosing boxes stood 232mm short of flush. */
function turnedExtent(footprint: Footprint, rotationDeg: number, scale = 1): { widthMm: number; depthMm: number; shape?: BoxShape } {
  const b = footprintBounds(footprint);
  const w = b.w * scale;
  const d = b.h * scale;
  if (footprint.kind === "circle") return { widthMm: w, depthMm: d, shape: { round: true, rotation: 0, widthMm: w, depthMm: d } };
  return withShape(w, d, rotationDeg);
}

/** A w×d rectangle turned `rotationDeg`: the room it takes up, and — turned at all — itself. */
function withShape(w: number, d: number, rotationDeg: number): { widthMm: number; depthMm: number; shape?: BoxShape } {
  return { ...rotatedExtent(w, d, rotationDeg), ...(rotationDeg % 360 ? { shape: { rotation: rotationDeg, widthMm: w, depthMm: d } } : {}) };
}

/** How much room a placed item takes on the plan — its drawn footprint at whatever scale and angle
 *  it was given. A carpet answers with the size it was stretched to rather than the catalog's,
 *  because that is the rectangle actually lying on the floor. */
function placementExtent(p: Placement): { widthMm: number; depthMm: number; shape?: BoxShape } {
  const r = resolve(p.variantId);
  const turn = p.rotation ?? 0;
  if (r?.sizing === "stretch") {
    const s = p.sizeMm ?? fallbackSize(r);
    return withShape(s.widthMm, s.depthMm, turn);
  }
  return turnedExtent(placementFootprint(p), turn, p.scale || 1);
}

/** The size a stretch item gets before anyone has stretched it: whatever the catalog footprint
 *  says, so a freshly dropped carpet is a real rectangle rather than a point. */
function fallbackSize(r: Resolved | undefined): { widthMm: number; depthMm: number } {
  const b = r ? footprintBounds(resolveFootprint(r.product)) : null;
  return { widthMm: b?.w || 2000, depthMm: b?.h || 1400 };
}

/** True around a plan that is only a picture, with something else drawn over it to press (the seating
 *  plan's tables): what stands on it is then no button, for Tab or for a screen reader. */
export const StillPlan = createContext(false);
const pressable = (still: boolean, label: string) => (still ? { "aria-hidden": true as const } : { tabIndex: 0, role: "button", "aria-label": label });

/** What one selectable, usually draggable thing on this canvas needs from the host — built once per
 *  node per render by CanvasStage's `nodeProps`, which is where the group rules live. `onMove` and
 *  `onEnd` are absent for the anchored kinds (a cloth's chips follow their table). */
export interface DragProps {
  /** The pointer went down on this item. Selection happens HERE, not on release, so what you are
   *  about to drag is already lit. */
  onPress: (additive: boolean) => void;
  /** A press that never became a drag — the only signal for "this was a click". */
  onClick: (additive: boolean) => void;
  /** A right-click. The canvas's own handler opens the menu on the same event; this says what for. */
  onContext?: () => void;
  /** `mods.alt`: Alt is held — every pull lets go (a ceiling item's pull to a table's middle). */
  onMove?: (p: Point, mods?: { alt: boolean }) => void;
  onEnd?: () => void;
  /** An arrow-key step. Discrete — the host closes its history entry at once. */
  onNudge?: (pos: Point) => void;
}

/** How deep (in screen px) a dragged item may overlap one of its own kind and still be held flush
 *  against it — past this it lets go and follows the pointer (collide.ts nudgeApart). A little more
 *  than the snap's own 6px pull, so a flush snap and the hold that keeps it agree. */
const NUDGE_REACH_PX = 8;
/** PlanCanvas's own snap pull (its SNAP_TOL_PX), for the snap this canvas works out itself — at an
 *  angle, in the frame of the things it is lined up with (snapTurned). */
const SNAP_TOL_PX = 6;

// A node's drag: the press takes the gesture (lib/studio/gesture.ts — window listeners, so the node
// may be re-ordered to paint on top, re-rendered or re-keyed mid-drag and the drag goes on), and
// every move is measured off the gesture's OWN origin, not off the last position: repeated relative
// nudges drift, and the grab point would slide out from under the pointer. The click that follows a
// drag is swallowed by the gesture itself; a press that never moved still clicks, which is the one
// signal for "select just this".
function draggable(at: Point, ctx: CanvasLayerContext, h: DragProps) {
  return {
    onPointerDown: (e: React.PointerEvent) => {
      e.stopPropagation();
      h.onPress(isAdditiveClick(e));
      if (!h.onMove) return;
      const origin = { cx: e.clientX, cy: e.clientY, ox: at.x, oy: at.y };
      startPointerGesture(e, {
        onMove: (ev) => {
          const from = ctx.clientToMm(origin.cx, origin.cy);
          const to = ctx.clientToMm(ev.clientX, ev.clientY);
          h.onMove?.({ x: Math.round(origin.ox + to.x - from.x), y: Math.round(origin.oy + to.y - from.y) }, { alt: ev.altKey });
        },
        onEnd: (_ev, moved) => {
          if (moved) h.onEnd?.();
        },
      });
    },
    // Not stopped: the canvas's own contextmenu handler is what opens the menu.
    onContextMenu: () => h.onContext?.(),
    // Always stopped: a click that reached the canvas would be read as "empty canvas" and clear the
    // selection the press just made.
    onClick: (e: React.MouseEvent) => {
      e.stopPropagation();
      h.onClick(isAdditiveClick(e));
    },
    onKeyDown: (e: React.KeyboardEvent) => enterPicks(e, h),
  };
}

/** Enter on a focused item is a click on it: it is a button to a screen reader, and only the arrows did
 *  anything (EVE-10). Not Space, which is the plan's hand (lib/keyboard.ts). True when it took the key. */
function enterPicks(e: React.KeyboardEvent, h: DragProps): boolean {
  if (e.key !== "Enter" || e.target !== e.currentTarget) return false;
  e.preventDefault();
  e.stopPropagation();
  h.onPress(isAdditiveClick(e));
  h.onClick(isAdditiveClick(e));
  return true;
}

/** A table's own look: its row's, under what the inspector set on it. */
const tableStyle = (table: DesignTable) =>
  resolveStyle(productStyle(table.variantId ? resolve(table.variantId)?.product : undefined, table.style), "screen", {
    fill: "var(--color-surface)",
    stroke: "var(--color-ink)",
    strokeWidth: 2.5,
  });
/** Painted by its row or by hand, rather than in the plan's own surface. */
const hasOwnFill = (style: ReturnType<typeof tableStyle>) => !style.fill.startsWith("var(") && style.fillOpacity > 0.5;

/** The label of a table with something standing on it, drawn OVER the dressing: under it, a candlestick
 *  or a bowl of flowers in the middle of the table hid the number the crew and the client look for.
 *  Haloed and in the full ink, since what is behind it can be any colour. Never takes the pointer: a
 *  press on it is a press on the item or the table below. */
const DressedLabel = memo(function DressedLabel({
  table,
  number,
  selected,
  onItem,
  ctx,
}: {
  table: DesignTable;
  number: number | string | null;
  selected: boolean;
  /** The table wears a cloth or a warning, which keep their day colours at night (`.on-item`). */
  onItem: boolean;
  ctx: CanvasLayerContext;
}) {
  const footprint = tableFootprint(table);
  const at = labelAnchor(footprint);
  const box = footprintBounds(footprint);
  const upright = uprightTransform(table.rotation, table.mirrored);
  return (
    <g
      transform={`translate(${table.position.x} ${table.position.y})${table.rotation ? ` rotate(${table.rotation})` : ""}${table.mirrored ? ` ${MIRROR_TRANSFORM}` : ""} translate(${at.x} ${at.y})${upright ? ` ${upright}` : ""}`}
      className={"pointer-events-none" + (onItem || hasOwnFill(tableStyle(table)) ? " on-item" : "")}
      aria-hidden
    >
      <TableLabel x={0} y={0} number={number} seated={table.seated ?? 0} seats={table.seats ?? 0} shortSideMm={Math.min(box.w, box.h)} ctx={ctx} ink={selected ? "var(--color-accent)" : "var(--color-ink)"} halo />
    </g>
  );
});

// MEMOISED, like every node on the plan: its props are the table object (a new one only when THIS
// table changed), plain values, and handlers with one identity for the table's lifetime (nodeProps,
// `stable`) — so a frame of a drag re-renders the table being dragged and no other.
const TableNode = memo(function TableNode({
  table,
  selected,
  util,
  cloth,
  ctx,
  drag,
  onOpen,
  number = null,
  showSeats = false,
  labelAbove = false,
  blockCloth = false,
}: {
  table: DesignTable;
  selected: boolean;
  util: number;
  /** The cover this table wears, if any — drawn as fabric round and over the table (ClothDrape). */
  cloth?: Placement;
  /** Its block wears ONE cloth over all its tables (blockClothOf, EVE-131), drawn under the block:
   *  this table draws no fall of its own and no crease at its edge — a seam where it meets the next
   *  table is exactly what the one cloth is for. Selection and the overflow warning still show. */
  blockCloth?: boolean;
  ctx: CanvasLayerContext;
  drag: DragProps;
  /** Double-click: dress this table (its focus mode). Given the table's id. */
  onOpen?: (tableId: string) => void;
  /** The number to write on it — or a reserve table's name, "R1" (reserveLabels) — or null for none
   *  (a block's member, an unnumbered table, the head table, the design pass). */
  number?: number | string | null;
  /** Write its `seated/seats` under the number — centred alone on a head table or an unnumbered
   *  one, which have the count without the number. The same passes as the number; a block's member
   *  leaves it to the block. */
  showSeats?: boolean;
  /** Something stands on this table: its label is drawn over that (DressedLabel), not here. */
  labelAbove?: boolean;
}) {
  const still = useContext(StillPlan);
  const overflow = util > 1;
  // The cover's top colour, and its קונטור as the hem when it looks different (EVE-130).
  const clothLook = clothDraw(cloth, "var(--color-accent-tint)");
  const clothColour = clothLook?.colour;
  // The catalog row's look (its appearance editor) is the table's base, and the table's own style —
  // set in the inspector — overrides it key by key (productStyle); selection and the overflow
  // warning are functional states that must stay legible regardless, so they still override
  // stroke/fill on top of that (mirrors the hall editor's fixtures, whose selection works the same way).
  const style = tableStyle(table);
  const shape = {
    // A dressed table shows its cloth. The overflow warning still wins over it: that one is a
    // problem to notice, not a colour choice, and it has to stay legible whatever is on the table.
    fill: overflow ? "var(--color-warn-tint)" : (clothColour ?? style.fill),
    fillOpacity: overflow || !clothColour ? style.fillOpacity : 1,
    // Under a cloth the table's own edge is only a crease in the fabric — still there, so the
    // tabletop reads, but quiet. Selection and overflow keep their full weight.
    stroke: selected ? "var(--color-accent)" : overflow ? "var(--color-warn)" : clothColour ? (blockCloth ? "none" : "var(--color-item-ink)") : style.stroke,
    strokeOpacity: selected || overflow || !clothColour ? style.strokeOpacity : 0.22,
    strokeWidth: selected ? 4 : clothColour && !overflow ? 1 : style.strokeWidth,
    strokeDasharray: style.dashArray.length ? style.dashArray.join(" ") : undefined,
    vectorEffect: "non-scaling-stroke" as const,
  };
  const footprint = tableFootprint(table);
  const seats = table.seats ?? 0;
  // A label when there is a number to write, or a seat count the pass shows (a head table and an
  // unnumbered one have the count without the number).
  const labelled = !labelAbove && (number !== null || (showSeats && seats > 0));
  const labelAt = labelled ? labelAnchor(footprint) : { x: 0, y: 0 };
  const upright = uprightTransform(table.rotation, table.mirrored);
  const darkCloth = !!clothColour && isDark(clothColour);
  // A bare table painted by its row or by hand keeps its colour at night, as a cloth does (`.on-item`).
  const ownFill = hasOwnFill(style);
  const tableProduct = table.variantId ? resolve(table.variantId)?.product : undefined;
  // What it is made of (its row's material too — lib/catalog/material-look.ts). Under a cloth, or on an
  // overflow warning, the top is not seen: no look is asked for, so none can paint over either.
  const tableLook = clothColour || overflow ? undefined : materialLook(tableProduct?.appearance, table.variantId, table.style?.fill ?? (table.variantId ? resolve(table.variantId)?.swatch : undefined) ?? tableProduct?.appearance?.style?.fill);
  const tableSurface = anySurface(tableLook) ? tableLook : undefined;

  return (
    <g
      {...draggable(table.position, ctx, drag)}
      transform={`translate(${table.position.x} ${table.position.y})${table.rotation ? ` rotate(${table.rotation})` : ""}${table.mirrored ? ` ${MIRROR_TRANSFORM}` : ""}`}
      {...pressable(still, `${typeof number === "string" ? `שולחן ${number}` : table.reserve && table.unnumbered ? "שולחן רזרבה" : table.unnumbered ? "שולחן ללא מספר" : `שולחן ${table.number || "ראש"}`}${seats > 0 ? ` - ${table.seated ?? 0} מתוך ${seats} מקומות` : ""} - גרירה להזזה${onOpen ? " · לחיצה כפולה לעיצוב השולחן" : ""}`)}
      className="cursor-move touch-none focus:outline-none"
      onDoubleClick={
        onOpen
          ? (e) => {
              e.stopPropagation();
              onOpen(table.id);
            }
          : undefined
      }
      onKeyDown={(e) => {
        if (enterPicks(e, drag)) return;
        const onNudge = drag.onNudge;
        const d = onNudge ? arrowDelta(e) : null;
        if (!d || !onNudge) return;
        onNudge({ x: table.position.x + d.dx, y: table.position.y + d.dy });
        e.preventDefault();
      }}
    >
      {clothColour && !overflow && !blockCloth && <ClothDrape footprint={footprint} colour={clothColour} border={clothLook?.border} />}
      <FootprintShape footprint={footprint} {...shape} />
      {/* Bare (no cloth, no overflow warning) a table shows what it is made of — a farm table's
          planks, a marble top, each of its shapes in its own — over its fill, and its edge drawn
          again on top so the selection still reads. */}
      {tableSurface && (
        <>
          <g className="pointer-events-none">
            <ItemSurface appearance={tableSurface} footprint={footprint} color={table.style?.fill ?? tableProduct?.appearance?.style?.fill} seed={table.id} mirrored={table.mirrored} />
          </g>
          {/* Selected, the whole edge says so; at rest a shape with a line of its own keeps it. */}
          {(() => {
            const edged = selected ? footprint : edgeFootprint(tableSurface, footprint);
            return edged && <FootprintShape footprint={edged} {...shape} fill="none" className="pointer-events-none" />;
          })()}
        </>
      )}
      {/* The LABEL, when the pass asks for it (the hall pass and the full studio — never the design
          pass, which is drawn clean): the number over the `seated/seats`, stacked as ONE label
          (TableLabel), either alone dead centre. At the shape's visual centre (labelAnchor — the
          middle of the band on an arc) and UPRIGHT whatever way the table turns or flips: a 6 that
          reads as a 9 at 180° is worse than none. Sized in plan mm but held between a legible and a
          quiet size on screen (numberSizeMm), in the muted ink — light on a dark cloth, where the
          count also gives up its full/over colours (neither reads on it; the bar still says which) —
          accent while selected. */}
      {labelled && (
        <g transform={`translate(${labelAt.x} ${labelAt.y})${upright ? ` ${upright}` : ""}`} className={"pointer-events-none" + (clothColour || overflow || ownFill ? " on-item" : "")}>
          <TableLabel
            x={0}
            y={0}
            number={number}
            seated={table.seated ?? 0}
            seats={showSeats ? seats : 0}
            shortSideMm={Math.min(footprintBounds(footprint).w, footprintBounds(footprint).h)}
            ctx={ctx}
            ink={selected ? "var(--color-accent)" : darkCloth ? "var(--color-canvas)" : "var(--color-muted)"}
            semantic={!darkCloth}
          />
        </g>
      )}
    </g>
  );
});

/** A block's ONE cloth (blockClothOf, EVE-131): the fabric, its fall, folds and contour round the
 *  outline its tables make together — drawn once, under every top of the block, where a lone table
 *  draws its own (TableNode). The members wear it as their fill, with no crease of their own. */
const BlockClothNode = memo(function BlockClothNode({ cloth }: { cloth: BlockClothView }) {
  const look = clothDraw(cloth.cover, "var(--color-accent-tint)")!;
  return (
    <g transform={blockClothTransform(cloth)} className="pointer-events-none">
      <ClothDrape footprint={cloth.footprint} colour={look.colour} border={look.border} />
    </g>
  );
});

/** The one cloth's edge, over the tops — the crease a lone table's cloth shows at its own edge
 *  (TableNode), here only round the OUTSIDE of the block: where its tables meet there is none. */
function BlockClothEdge({ cloth }: { cloth: BlockClothView }) {
  return (
    <g transform={blockClothTransform(cloth)}>
      <FootprintShape footprint={cloth.footprint} fill="none" stroke="var(--color-item-ink)" strokeOpacity={0.22} strokeWidth={1} vectorEffect="non-scaling-stroke" />
    </g>
  );
}

const blockClothTransform = (cloth: BlockClothView) => `translate(${cloth.centre.x} ${cloth.centre.y})${cloth.rotation ? ` rotate(${cloth.rotation})` : ""}`;

/** A table's label — its NUMBER over its `seated/seats` — centred together as ONE label on the point
 *  it is given: the shape's visual centre (labelAnchor) for a table, the block's centre for a group.
 *  Either line alone sits dead centre: a head table or an unnumbered one has a count but no number,
 *  a table with no seats has a number but no count; nothing to write draws nothing.
 *
 *  Stacked as one label, not as a number at dead centre with a second line hung off the bottom of
 *  it. Hung, the pair reads bottom-heavy — and on anything shallow (a block of two 180×120s is only
 *  1200 deep) the count ends up sitting on the table's own edge. The number is sized by numberSizeMm
 *  (true scale, held legible on screen) and the count a step under it (capacitySizeMm); both wear
 *  the halo when asked (a block — see NUMBER_HALO). Plain props, so a memoised caller stays cheap. */
function TableLabel({
  x,
  y,
  number,
  seated,
  seats,
  shortSideMm,
  ctx,
  ink,
  semantic = true,
  halo = false,
}: {
  x: number;
  y: number;
  /** The number to write — or a reserve table's name ("R1") — or null for none. */
  number: number | string | null;
  seated: number;
  /** 0 writes no count. */
  seats: number;
  /** The short side of what the label sits on — the number never takes more than half of it. */
  shortSideMm: number;
  ctx: CanvasLayerContext;
  /** The number's ink, and the count's when it has nothing to say (CapacityLabel). */
  ink: string;
  /** Whether the count takes its full/over colours — off on a dark cloth, where neither reads. */
  semantic?: boolean;
  /** Knock the surface out from around the glyphs — a block, whose centre is a seam. */
  halo?: boolean;
}) {
  const numberMm = numberSizeMm(ctx, shortSideMm);
  const capacityMm = capacitySizeMm(ctx, numberMm);
  const stack = labelStack(numberMm, capacityMm);
  const showNumber = number !== null;
  const showCapacity = seats > 0;
  return (
    <>
      {showNumber && (
        <text
          x={x}
          // Lifted by half a count line when one hangs under it, so that the PAIR is what sits in the
          // middle. Alone, it is still dead centre.
          y={y + (showCapacity ? stack.number : 0)}
          textAnchor="middle"
          dominantBaseline="central"
          fill={ink}
          style={{ fontSize: numberMm, fontWeight: 600, ...(halo ? haloFor(numberMm) : {}) }}
        >
          {number}
        </text>
      )}
      {showCapacity && (
        <CapacityLabel
          x={x}
          y={y + (showNumber ? stack.capacity : 0)}
          seated={seated}
          seats={seats}
          size={capacityMm}
          baseInk={ink}
          semantic={semantic}
          halo={halo}
        />
      )}
    </>
  );
}

/** `4/12` — how many of a table's chairs are spoken for, out of how many it has. `0/12` on purpose:
 *  the designer reads it as "people at this table / places", and a 0 says nobody has been seated
 *  yet, which a bare 12 would not.
 *
 *  Written LEFT TO RIGHT explicitly. This page is RTL, and in an RTL paragraph the slash between two
 *  numbers is a neutral character that takes the paragraph's direction: `0/12` comes out reading
 *  `12/0`, which is not a typographic nuisance but a different and wrong fact. Same reason
 *  TimeField's columns are the app's other deliberate LTR island.
 *
 *  Colour carries the only two states worth interrupting for: full, and over. Everything between
 *  takes the number's own ink, because a table that is half laid is not news. */
function CapacityLabel({
  x,
  y,
  seated,
  seats,
  size,
  baseInk,
  semantic = true,
  halo = false,
}: {
  x: number;
  y: number;
  seated: number;
  seats: number;
  size: number;
  baseInk: string;
  semantic?: boolean;
  /** Knock the surface out from around the glyphs — see NUMBER_HALO. */
  halo?: boolean;
}) {
  const ink =
    !semantic || seated < seats
      ? baseInk
      : seated > seats
        ? "var(--color-alert-ink)"
        : "var(--color-success-ink)";
  return (
    <text
      x={x}
      y={y}
      textAnchor="middle"
      dominantBaseline="central"
      fill={ink}
      style={{ fontSize: size, fontWeight: 600, direction: "ltr", ...(halo ? haloFor(size) : {}) }}
      className="pointer-events-none nums"
    >
      {`${seated}/${seats}`}
    </text>
  );
}

/** THE TABLE BEING DRESSED — its focus mode. The room is held back behind a scrim (a click on it
 *  goes back to the plan) and the table is drawn again above it, with its chairs, its two centre
 *  lines, and its items free to be dragged about its top.
 *
 *  A table in a GROUP is dressed as its block: every member is drawn above the scrim with its items,
 *  the block's one ring of chairs round the lot, and each member's items dragged in THAT member's
 *  frame. The centre lines are the ACTIVE member's — the one the bar's arrange actions act on — and
 *  it is outlined, so the designer can see which half of a head table the bar is about; a click on
 *  another member (or on an item on it) makes that one the active one.
 *
 *  A drag here moves items IN THE TABLE'S OWN FRAME (lib/design-document/dressing.ts): the pointer's
 *  room point is carried into the frame, clamped to the table top, and pulled onto a centre line
 *  within a few pixels of it — which is how a pair of candlesticks ends up exactly symmetric without
 *  typing a number. Several selected items move together by the one delta. Every frame sends EVERY
 *  item's place, so the first drag on an automatically laid-out table freezes the others where they
 *  were drawn instead of letting them jump. */
function DressingOverlay({
  members,
  activeId,
  groupRing,
  ctx,
  isSelected,
  selectedIds,
  chipDrag,
  onArrange,
  onArrangeBlock,
  onEnd,
  onExit,
  hung = [],
  setting,
  onBand,
}: {
  members: { table: DesignTable; chips: Placement[]; cloth?: Placement; ring?: { transform: string; seats: Seat[]; look?: ChairLook }; util: number; drag: DragProps }[];
  activeId: string;
  groupRing?: { transform: string; seats: Seat[]; look?: ChairLook };
  ctx: CanvasLayerContext;
  isSelected: (placementId: string) => boolean;
  selectedIds: string[];
  chipDrag: (placementId: string) => DragProps;
  onArrange: (tableId: string, positions: { id: string; position: Point; turn?: number }[]) => void;
  onArrangeBlock: (positions: { id: string; tableId: string; position: Point; turn?: number }[]) => void;
  onEnd: () => void;
  onExit: () => void;
  /** What hangs over the tables being dressed — a band catches it too. */
  hung?: Placement[];
  /** The place setting of what is being dressed (PlaceSettingLayer) — over the cloth, under the items. */
  setting?: ReactNode;
  /** A band drawn on the table top or the scrim finished: the items it touched. */
  onBand?: (ids: string[], mode: MarqueeMode) => void;
}) {
  const grouped = members.length > 1;
  // The block the items are laid out in, when it is laid out automatically as one (dressBlockOf).
  const dressBlock: DressBlock | undefined = grouped
    ? { members: members.map((m) => m.table), chipsOf: (id) => members.find((m) => m.table.id === id)?.chips ?? EMPTY_CHIPS }
    : undefined;
  // A BAND across the table: a plain drag from the table top or the room behind the scrim selects
  // every item it touches (Shift adds, Ctrl toggles — the plan's own marquee rules), so several
  // candlesticks are taken at once without Ctrl-clicking each. A press that never travels is still
  // the click it was: on the scrim it leaves, on a table it picks that table. The box is written
  // straight onto its <rect> — no render per pointer move.
  const bandRef = useRef<SVGRectElement>(null);
  const startBand = (e: React.PointerEvent) => {
    if (!onBand || e.button !== 0 || e.pointerType === "touch") return;
    const a = ctx.clientToMm(e.clientX, e.clientY);
    const box = (b: Point) => ({ minX: Math.min(a.x, b.x), minY: Math.min(a.y, b.y), maxX: Math.max(a.x, b.x), maxY: Math.max(a.y, b.y) });
    startPointerGesture(
      e,
      {
        onMove: (ev) => {
          const r = bandRef.current;
          if (!r) return;
          const b = box(ctx.clientToMm(ev.clientX, ev.clientY));
          r.setAttribute("x", String(b.minX));
          r.setAttribute("y", String(b.minY));
          r.setAttribute("width", String(b.maxX - b.minX));
          r.setAttribute("height", String(b.maxY - b.minY));
          r.style.display = "";
        },
        onEnd: (ev, moved) => {
          if (bandRef.current) bandRef.current.style.display = "none";
          if (!moved) return;
          const b = box(ctx.clientToMm(ev.clientX, ev.clientY));
          // Each item's box in the room — its size on the table turned with the table — TOUCHED by
          // the band, as on the plan.
          const touches = (at: Point, w: number, d: number, deg: number) => {
            const r = (deg * Math.PI) / 180;
            const hx = Math.abs((w / 2) * Math.cos(r)) + Math.abs((d / 2) * Math.sin(r));
            const hy = Math.abs((w / 2) * Math.sin(r)) + Math.abs((d / 2) * Math.cos(r));
            return at.x + hx >= b.minX && at.x - hx <= b.maxX && at.y + hy >= b.minY && at.y - hy <= b.maxY;
          };
          const ids = [
            ...members.flatMap((m) =>
              dressingSpots(m.table, m.chips, dressBlock, true)
                .filter((sp) => touches(sp.at, sp.box.widthMm, sp.box.depthMm, m.table.rotation ?? 0))
                .map((sp) => sp.p.id),
            ),
            ...hung
              .filter((p) => {
                const f = footprintBounds(placementFootprint(p));
                const k = p.scale || 1;
                return touches(p.position, f.w * k, f.h * k, p.rotation ?? 0);
              })
              .map((p) => p.id),
          ];
          const mode: MarqueeMode = ev.ctrlKey || ev.metaKey ? "toggle" : ev.shiftKey ? "add" : "replace";
          if (ids.length || mode !== "replace") onBand(ids, mode);
        },
      },
      // No capture: a press that stays a click must still reach the table (or the scrim) it was on.
      { thresholdPx: 4, capture: null },
    );
  };
  // A BLOCK is dressed as the one table it is: an item is dragged in the BLOCK's frame, kept on the
  // block's top (not its own half's — a centrepiece belongs on the seam of a head table), snapped to
  // the block's centre lines and to its mirror across the whole block, and handed to whichever table
  // of the block it is let go over. Held to its own half, nothing could sit in the middle of a head
  // table, and a candlestick could not be slid from one half to the other.
  const blk = grouped ? tableBlock(members.map((m) => m.table)) : null;
  const bf = blk ? { position: blk.centre, rotation: blk.rotation, mirrored: false } : null;
  // Dressed alike, the block wears its ONE cloth here too (EVE-131).
  const blockCloth = blk ? cachedBlockCloth(members.map((m) => m.table), (id) => members.find((m) => m.table.id === id)?.cloth, blk) : null;
  const gesture = useRef<{
    pressed: string;
    origins: Map<string, { local: Point; own: Point; box: { widthMm: number; depthMm: number }; tableId: string; turn?: number }>;
    /** Where each spot is DRAWN, in the block's frame: the lines a held item snaps to. */
    drawn: Map<string, Point>;
    moving: Set<string>;
  } | null>(null);
  const [snapped, setSnapped] = useState<{ x?: number; y?: number } | null>(null);
  const snapMm = ctx.mm(8);
  const blockMove =
    blk && bf
      ? (pressed: string) => (world: Point) => {
          if (!gesture.current) {
            // Read back per table (eachBed): an item that does not move keeps the place it has, and
            // the block's one band or bed never hands the block's middle to the קאנט or bed under it.
            const spots = blockSpotsEach(members, dressBlock);
            const picked = selectedIds.filter((id) => spots.some((s) => spotKey(s.sp) === id));
            const drawn = new Map(members.flatMap((m) => dressingSpots(m.table, m.chips, dressBlock).map((sp) => [spotKey(sp), toTableFrame(bf, sp.at)] as const)));
            gesture.current = {
              pressed,
              origins: new Map(spots.map((s) => [spotKey(s.sp), { local: toTableFrame(bf, s.sp.at), own: s.sp.local, box: s.sp.box, tableId: s.tableId, turn: s.sp.copy?.turn }])),
              drawn,
              moving: new Set(picked.includes(pressed) ? picked : [pressed]),
            };
          }
          const g = gesture.current;
          // The pointer is held against where the pressed thing is DRAWN (a band at the block's middle).
          const o = g.drawn.get(pressed) ?? g.origins.get(pressed)?.local ?? { x: 0, y: 0 };
          const local = toTableFrame(bf, world);
          let dx = local.x - o.x;
          let dy = local.y - o.y;
          const still = [...g.drawn].filter(([id]) => !g.moving.has(id)).map(([, at]) => at);
          const nearest = (v: number, options: number[]) => {
            let best: number | undefined;
            for (const c of options) if (Math.abs(v - c) < snapMm && (best === undefined || Math.abs(v - c) < Math.abs(v - best))) best = c;
            return best;
          };
          const sx = nearest(o.x + dx, [0, ...still.flatMap((a) => [a.x, -a.x])]);
          const sy = nearest(o.y + dy, [0, ...still.flatMap((a) => [a.y, -a.y])]);
          if (sx !== undefined) dx = sx - o.x;
          if (sy !== undefined) dy = sy - o.y;
          setSnapped(sx === undefined && sy === undefined ? null : { x: sx, y: sy });
          const top = { widthMm: blk.widthMm, depthMm: blk.depthMm, round: false };
          onArrangeBlock(
            [...g.origins].filter(([id]) => handsBack(id, g.moving)).map(([id, v]) => {
              // A freed copy keeps its own turn (EVE-210).
              const turn = v.turn === undefined ? {} : { turn: v.turn };
              if (!g.moving.has(id)) return { id, tableId: v.tableId, position: v.own, ...turn };
              const room = fromTableFrame(bf, clampToTable(top, v.box, { x: v.local.x + dx, y: v.local.y + dy }));
              const on = members.find((m) => pointOnTable(m.table, room))?.table;
              if (on) return { id, tableId: on.id, position: toTableFrame(on, room), ...turn };
              // In the air of the block (the hollow of a ח, the pinch between two rounds): onto the
              // nearest table's top — the block's box is not its shape.
              const near = [...members].sort((a, b) => Math.hypot(a.table.position.x - room.x, a.table.position.y - room.y) - Math.hypot(b.table.position.x - room.x, b.table.position.y - room.y))[0].table;
              return { id, tableId: near.id, position: clampToTable(tableBox(near), v.box, toTableFrame(near, room)), ...turn };
            }),
          );
        }
      : undefined;
  const endBlockMove = () => {
    gesture.current = null;
    setSnapped(null);
    onEnd();
  };
  const guide = { stroke: "var(--color-accent)", strokeOpacity: 0.4, strokeWidth: 1, strokeDasharray: "4 4", vectorEffect: "non-scaling-stroke" as const };
  return (
    <g>
      {/* The room, held back. Pan (Space, the middle button) is taken before this sees the press. */}
      <rect
        x={-1e7}
        y={-1e7}
        width={2e7}
        height={2e7}
        fill="var(--color-canvas)"
        fillOpacity={0.8}
        onPointerDown={(e) => {
          e.stopPropagation();
          startBand(e);
        }}
        onClick={(e) => {
          e.stopPropagation();
          onExit();
        }}
        aria-hidden
      />
      {groupRing && <SeatRing transform={groupRing.transform} seats={groupRing.seats} look={groupRing.look} />}
      {members.map((m) => m.ring && <SeatRing key={`ring-${m.table.id}`} transform={m.ring.transform} seats={m.ring.seats} look={m.ring.look} />)}
      {blockCloth && <BlockClothNode cloth={blockCloth} />}
      {/* The tables take the press first (a click picks one), and a drag from their top draws the band. */}
      <g onPointerDownCapture={startBand}>
        {members.map((m) => (
          <TableNode key={`table-${m.table.id}`} table={m.table} selected={false} util={m.util} cloth={m.cloth} blockCloth={!!blockCloth} ctx={ctx} drag={m.drag} />
        ))}
      </g>
      {blockCloth && (
        <g className="pointer-events-none">
          <BlockClothEdge cloth={blockCloth} />
        </g>
      )}
      {setting}
      {/* The BLOCK's centre lines, and what the held item snapped to — in the block's frame. */}
      {blk && bf && (
        <g transform={`translate(${bf.position.x} ${bf.position.y})${bf.rotation ? ` rotate(${bf.rotation})` : ""}`} className="pointer-events-none">
          <line x1={-blk.widthMm / 2} y1={0} x2={blk.widthMm / 2} y2={0} {...guide} />
          <line x1={0} y1={-blk.depthMm / 2} x2={0} y2={blk.depthMm / 2} {...guide} />
          {snapped?.x !== undefined && (
            <line x1={snapped.x} y1={-blk.depthMm / 2} x2={snapped.x} y2={blk.depthMm / 2} stroke="var(--color-accent)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          )}
          {snapped?.y !== undefined && (
            <line x1={-blk.widthMm / 2} y1={snapped.y} x2={blk.widthMm / 2} y2={snapped.y} stroke="var(--color-accent)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          )}
        </g>
      )}
      {/* A BLOCK is drawn as the one table it is (blockDressingSpots): every member's spots laid once,
          in paintOrder across the block — every קאנט, every runner, the beds, the items — so the
          block's one bed (its first member draws it) lies over every runner and under every item
          (EVE-161). Each is dragged in the block's frame; the active member's outline goes on top. */}
      {grouped && blockMove ? (
        <>
          {spotsHeldWhileLive(() => blockDressingSpots(members, dressBlock)).map(({ spot }) => (
            <DressedSpot
              key={spotKey(spot)}
              spot={spot}
              selected={isSelected(spot.p.id)}
              ctx={ctx}
              drag={{ ...chipDrag(spot.p.id), onMove: blockMove(spotKey(spot)), onEnd: endBlockMove }}
            />
          ))}
          {members.map(
            (m) =>
              m.table.id === activeId && (
                <g key={`active-${m.table.id}`} transform={tableTransform(m.table)} className="pointer-events-none">
                  <FootprintShape footprint={tableFootprint(m.table)} fill="none" stroke="var(--color-accent)" strokeOpacity={0.7} strokeWidth={2} vectorEffect="non-scaling-stroke" />
                </g>
              ),
          )}
        </>
      ) : (
        members.map((m) => (
          <DressedTable
            key={`dressed-${m.table.id}`}
            table={m.table}
            chips={m.chips}
            active={m.table.id === activeId}
            ctx={ctx}
            isSelected={isSelected}
            selectedIds={selectedIds}
            chipDrag={chipDrag}
            onArrange={(positions) => onArrange(m.table.id, positions)}
            onEnd={onEnd}
          />
        ))
      )}
      <rect
        ref={bandRef}
        style={{ display: "none" }}
        fill="var(--color-accent)"
        fillOpacity={0.08}
        stroke="var(--color-accent)"
        strokeWidth={1}
        strokeDasharray="4 3"
        vectorEffect="non-scaling-stroke"
        className="pointer-events-none"
      />
    </g>
  );
}

/** A table's own frame on the plan, for what is drawn in it (its centre lines, its outline). */
const tableTransform = (table: DesignTable) =>
  `translate(${table.position.x} ${table.position.y})${table.rotation ? ` rotate(${table.rotation})` : ""}${table.mirrored ? ` ${MIRROR_TRANSFORM}` : ""}`;

/** What a drag in the focus mode hands back: every single item, and the copies of a spread (EVE-210)
 *  only when one of THEM is in hand — their keys free the spread (lib/design-document/scatter.ts
 *  freeSpreads); a spread nobody touched stays laid by its rule. */
function handsBack(key: string, moving: ReadonlySet<string>): boolean {
  const copy = parseCopyKey(key);
  if (!copy) return true;
  for (const m of moving) if (parseCopyKey(m)?.id === copy.id) return true;
  return false;
}

/** One spot of what is being dressed: its node, at the place its layout gives it, and its contour. */
function DressedSpot({ spot, selected, ctx, drag }: { spot: DressingSpot; selected: boolean; ctx: CanvasLayerContext; drag: DragProps }) {
  const { p, at, rotation, footprint } = spot;
  return (
    <>
      <PlacementNode shape={footprint} placement={turned(p, rotation)} x={at.x} y={at.y} selected={selected} ctx={ctx} drag={drag} />
      <SpotTrim spot={spot} />
    </>
  );
}

/** One table of what is being dressed, on its own (a block is drawn by the overlay, as one): its
 *  centre lines when it is the active one, and its items in paint order, dragged in its own frame. */
function DressedTable({
  table,
  chips,
  active,
  ctx,
  isSelected,
  selectedIds,
  chipDrag,
  onArrange,
  onEnd,
}: {
  table: DesignTable;
  chips: Placement[];
  active: boolean;
  ctx: CanvasLayerContext;
  isSelected: (placementId: string) => boolean;
  selectedIds: string[];
  chipDrag: (placementId: string) => DragProps;
  onArrange: (positions: { id: string; position: Point; turn?: number }[]) => void;
  onEnd: () => void;
}) {
  const gesture = useRef<{ pressed: string; origins: Map<string, Point>; moving: Set<string> } | null>(null);
  /** The lines the held item has just snapped to, in the table's frame — drawn while it is held. */
  const [snapped, setSnapped] = useState<{ x?: number; y?: number } | null>(null);
  // Already in paint order (dressingSpots lists קאנט, runners, beds, then items).
  const spots = spotsHeldWhileLive(() => dressingSpots(table, chips));
  const box = tableBox(table);
  const sizes = new Map(spots.map((sp) => [spotKey(sp), sp.box]));
  const turns = new Map(spots.flatMap((sp) => (sp.copy ? [[spotKey(sp), sp.copy.turn] as const] : [])));
  const transform = tableTransform(table);
  const snapMm = ctx.mm(8);

  const moveFrom = (pressed: string) => (world: Point) => {
    if (!gesture.current) {
      const picked = selectedIds.filter((id) => sizes.has(id));
      gesture.current = {
        pressed,
        origins: new Map(spots.map((s) => [spotKey(s), s.local])),
        moving: new Set(picked.includes(pressed) ? picked : [pressed]),
      };
    }
    const g = gesture.current;
    const o = g.origins.get(pressed) ?? { x: 0, y: 0 };
    const local = toTableFrame(table, world);
    let dx = local.x - o.x;
    let dy = local.y - o.y;
    // The item being held is pulled, within a few pixels, onto a line worth being on: the table's
    // centre lines, in line with another item, or MIRRORED across the centre from another item —
    // which is how a pair of candlesticks ends up exactly symmetric without typing a number.
    const still = [...g.origins].filter(([id]) => !g.moving.has(id)).map(([, at]) => at);
    const nearest = (v: number, options: number[]) => {
      let best: number | undefined;
      for (const c of options) if (Math.abs(v - c) < snapMm && (best === undefined || Math.abs(v - c) < Math.abs(v - best))) best = c;
      return best;
    };
    const sx = nearest(o.x + dx, [0, ...still.flatMap((a) => [a.x, -a.x])]);
    const sy = nearest(o.y + dy, [0, ...still.flatMap((a) => [a.y, -a.y])]);
    if (sx !== undefined) dx = sx - o.x;
    if (sy !== undefined) dy = sy - o.y;
    setSnapped(sx === undefined && sy === undefined ? null : { x: sx, y: sy });
    onArrange(
      [...g.origins].filter(([id]) => handsBack(id, g.moving)).map(([id, at]) => ({
        id,
        position: g.moving.has(id) ? clampToTable(box, sizes.get(id) ?? { widthMm: 0, depthMm: 0 }, { x: at.x + dx, y: at.y + dy }) : at,
        // A freed copy keeps its own turn (EVE-210).
        ...(turns.has(id) ? { turn: turns.get(id) } : {}),
      })),
    );
  };

  const guide = { stroke: "var(--color-accent)", strokeOpacity: 0.4, strokeWidth: 1, strokeDasharray: "4 4", vectorEffect: "non-scaling-stroke" as const };
  return (
    <>
      <g transform={transform} className="pointer-events-none">
        {active && (
          <>
            <line x1={-box.widthMm / 2} y1={0} x2={box.widthMm / 2} y2={0} {...guide} />
            <line x1={0} y1={-box.depthMm / 2} x2={0} y2={box.depthMm / 2} {...guide} />
          </>
        )}
        {/* What the held item snapped to, solid, for as long as it is held. */}
        {snapped?.x !== undefined && (
          <line x1={snapped.x} y1={-box.depthMm / 2} x2={snapped.x} y2={box.depthMm / 2} stroke="var(--color-accent)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        )}
        {snapped?.y !== undefined && (
          <line x1={-box.widthMm / 2} y1={snapped.y} x2={box.widthMm / 2} y2={snapped.y} stroke="var(--color-accent)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        )}
      </g>
      {spots.map((spot) => (
        <DressedSpot
          key={spotKey(spot)}
          spot={spot}
          selected={isSelected(spot.p.id)}
          ctx={ctx}
          drag={{
            ...chipDrag(spot.p.id),
            onMove: moveFrom(spotKey(spot)),
            onEnd: () => {
              gesture.current = null;
              setSnapped(null);
              onEnd();
            },
          }}
        />
      ))}
    </>
  );
}

/** A קאנט's contour on the plan (lib/catalog/border.ts, `DressingSpot.trim`): the outer strip of its
 *  band in the contour's colour, over the band and under nothing — it takes no pointer. */
const SpotTrim = memo(function SpotTrim({ spot }: { spot: DressingSpot }) {
  if (!spot.trim) return null;
  return (
    <g transform={`translate(${spot.at.x} ${spot.at.y})${spot.rotation ? ` rotate(${spot.rotation})` : ""}`} className="pointer-events-none">
      <FootprintShape footprint={spot.trim} fill={spot.trimColour} stroke="none" />
    </g>
  );
});

/** React.memo's comparison for a node: every prop by identity, a `shape` by value — the trimmed
 *  footprint of a runner is rebuilt per layout, and two equal ones must not re-render the node. */
function samePlacementProps<P extends object>(a: P, b: P): boolean {
  const ka = Object.keys(a) as (keyof P)[];
  if (ka.length !== Object.keys(b).length) return false;
  for (const k of ka) {
    const x = a[k];
    const y = b[k];
    if (Object.is(x, y)) continue;
    if (k === "shape" && x && y && sameFootprint(x as unknown as Footprint, y as unknown as Footprint)) continue;
    return false;
  }
  return true;
}

const PlacementNode = memo(PlacementNodeView, samePlacementProps);

/** What takes the pointer on an unselected pergola: a band along its outline and its posts. */
function PergolaHit({ footprint, pergola }: { footprint: Footprint; pergola: Pergola }) {
  const g = pergolaGeometry(footprint, pergola);
  return (
    <>
      <FootprintShape footprint={footprint} fill="none" stroke="transparent" strokeWidth={14} vectorEffect="non-scaling-stroke" style={{ pointerEvents: "stroke" }} />
      {g?.posts.map((p, i) => (
        <polygon key={i} points={postSquare(p, g.postMm).map((q) => `${q.x},${q.y}`).join(" ")} fill="transparent" stroke="transparent" strokeWidth={10} vectorEffect="non-scaling-stroke" />
      ))}
    </>
  );
}

function PlacementNodeView({
  placement,
  x,
  y,
  selected,
  ctx,
  drag,
  overhead,
  railing,
  gaps,
  activeItem,
  skipItems,
  onOpen,
  openId,
  shape,
  showLabel,
  grabbable = true,
  rimOnly = false,
  dragOrigin,
}: {
  placement: Placement;
  /** An OVERHEAD item takes the pointer on its whole footprint only when this is set — selected, or
   *  the ceiling plane worked in. Otherwise it is taken by its outline and its hang point alone, so
   *  a press on the table under a chandelier is a press on the TABLE: the halo covered the table's
   *  middle, a drag of the table picked up the chandelier instead, and the drag's end relinked it to
   *  whatever table it was dropped near. */
  grabbable?: boolean;
  /** …and not by its hang point either — in a table's focus mode, where the dot sits on the
   *  centrepiece under it and would take every press meant for it. */
  rimOnly?: boolean;
  /** What the drag is measured from, when it moves something else — an item on a table drags its
   *  table, from the table's own place. */
  dragOrigin?: Point;
  /** Draw it with this shape rather than its catalog footprint — a runner trimmed to its table. */
  shape?: Footprint;
  /** Write a standalone banquette's number and `seated/seats` — the passes that write the tables'
   *  (CanvasStage.showTableNumbers); the design pass is drawn clean. */
  showLabel?: boolean;
  /** A stage's edge items drawn elsewhere, as part of a run with another stage's (JoinedRuns). */
  skipItems?: ReadonlySet<string>;
  x: number;
  y: number;
  selected: boolean;
  ctx: CanvasLayerContext;
  drag: DragProps;
  /** Double-click — on an item on a table, dress that table. Given `openId`. */
  onOpen?: (id: string) => void;
  /** What a double-click opens — the table this item stands on. */
  openId?: string;
  overhead?: boolean;
  railing?: EdgeRun[];
  gaps?: EdgeRun[];
  activeItem?: string | null;
}) {
  const still = useContext(StillPlan);
  const r = resolve(placement.variantId);
  const product = r?.product;
  // A stage whose surface is a CARPET runs it down its flights (EVE-126): their treads wear its colour —
  // the shade picked for the surface first, as the placement map paints it, then the row's fill.
  const surface = placement.stage?.surfaceVariant ? resolve(placement.stage.surfaceVariant) : undefined;
  const carpetFill = surfaceIsCarpet(surface?.product) ? (surface?.swatch ?? productStyle(surface?.product)?.fill ?? "var(--color-accent-tint)") : undefined;
  // The item's own look, from the catalog's appearance editor. The shade picked for THIS placement
  // wins over the row's fill, the way a cloth wins over a table's style — and both show through
  // selection, which says "selected" in the stroke alone, so an item does not lose its colour the
  // moment it is picked up to be edited. A stage is drawn in its own one colour (stageToneOf), day and
  // night, and what is drawn on it takes the ink that reads there (StageMarks).
  const style = resolveStyle(placement.stage ? undefined : productStyle(product), "screen", {
    fill: "var(--color-surface)",
    stroke: "var(--color-border)",
    strokeWidth: 2,
  });
  const shade = placement.stage ? undefined : r?.swatch;
  const stageTone = placement.stage ? stageToneOf(placement.stage.surfaceVariant ?? placement.variantId) : isStageRow(product) ? STAGE_TONE : undefined;
  const own = shade ?? (placement.stage ? stageTone : (product?.appearance?.style?.fill ?? stageTone));
  const fill = own ?? (selected ? "var(--color-accent-tint)" : style.fill);
  const fillOpacity = shade ? 1 : style.fillOpacity;
  // What is written inside has to stay readable on whatever the fill is (TableNode's rule for a
  // cloth): dark ink on a light fill, light on a dark one. An overhead item is never filled.
  const onOwn = !overhead && !!own && fillOpacity > 0.5;
  const dark = onOwn && isDark(own);
  // At the size it was stretched to, when its row is resizable (Product.resize).
  const footprint: Footprint = shape ?? placementFootprint(placement);
  // A stage writes nothing inside itself — its outline, front and stairs already say what it is,
  // and a word across the middle sat on top of the levels and the seams.
  // Its category's picture — a candelabrum, a bunch of flowers, a sofa — rather than its outline with
  // a word in it (lib/catalog/symbols.ts). The picture says what it is, so nothing is written inside.
  // A BLOCK OF CHAIRS IN ROWS is its chairs, each drawn at its own size where its row puts it — not
  // one chair stretched over the block (lib/design-document/chair-rows.ts).
  const block = chairBlockOf(placement);
  // AN AISLE is its lining — the piece its row names, at every spot down both sides, and its runner
  // (lib/catalog/aisle.ts) — never a box with a name in it.
  const aisle = block ? null : aisleOf(placement);
  // A drawn FLOWER AREA (EVE-211) is its flowers, or under the ceiling a light layer: never a picture in a box.
  const area = shape ? null : flowerAreaIn(placement);
  const symbol = placement.stage || block || aisle || area ? null : planSymbolOf(product, footprint);
  // A flight or a ramp on its own draws its steps from the step it covers on THIS plan, and writes
  // its slope at a screen size — passed to it alone, since a zoom-sized prop re-draws every frame.
  const rise = symbol === "stairs" || symbol === "ramp" ? climbRise(product, placement.climb) : undefined;
  // What it is made of (MapAppearance.texture) — timber, marble, a lawn — as its fill. A picture is
  // its own fill, and an overhead item is never filled at all.
  // A stage and a deck are drawn empty (the user asked), so they are never given a look from a material.
  const look = placement.stage || symbol || block || aisle || area || overhead ? undefined : materialLook(product?.appearance, placement.variantId, own);
  const surfaced = anySurface(look);
  const content = placement.stage || symbol || block || aisle || area
    ? { mode: "none" as const }
    : product
      ? resolveContent(product)
      : { mode: "name" as const, name: r?.label ?? "פריט" };
  const bounds = footprintBounds(footprint);
  const scale = placement.scale || 1;
  const edge = {
    stroke: selected ? "var(--color-accent)" : style.stroke,
    strokeOpacity: selected ? 1 : style.strokeOpacity,
    // A stage is large: the 4px a small item is selected with reads as a heavy frame round a
    // platform, so it keeps its resting weight and says "selected" in colour alone.
    strokeWidth: selected && !placement.stage ? 4 : style.strokeWidth,
    strokeDasharray: style.dashArray.length ? style.dashArray.join(" ") : undefined,
    vectorEffect: "non-scaling-stroke" as const,
  };
  const label = content.mode === "name" ? content.name : "";
  // No ellipsis in SVG text: size the type to the footprint the way Konva did, then clip the string
  // to what that box can hold rather than letting it run out past the shape's edge.
  const fontSize = Math.max(140, Math.min(bounds.h * 0.4, bounds.w * 0.22));
  const maxChars = Math.max(3, Math.floor((bounds.w * 0.84) / (fontSize * 0.55)));
  const shown = label.length > maxChars ? label.slice(0, maxChars - 1) + "…" : label;
  const Icon = content.mode === "icon" && content.icon ? ICON_BY_NAME[content.icon] : undefined;
  const iconSize = Math.min(bounds.w, bounds.h) * 0.6;
  // Where the name or icon sits: the shape's visual centre (labelAnchor), which on a curved bar is
  // the middle of the band rather than the box centre out in the air. Nothing to place for an item
  // that writes nothing, so a stage's outline is never measured for it.
  const labelAt = content.mode === "none" ? { x: 0, y: 0 } : labelAnchor(footprint);
  const upright = uprightTransform(placement.rotation, placement.mirrored);
  const badge = 340;
  // A STANDALONE BANQUETTE is set like a table (lib/design-document/bench.ts): the picture draws its
  // chairs along its back and a sofa side inside its strip as THIS plan laid them, and — like a
  // table — it wears its number and its `seated/seats` in the middle, upright at every angle.
  const bench = symbol === "bench" ? standaloneBench(placement, benchOf) : null;
  const benchNumber = benchIsNumbered(placement, bench) ? placement.bench!.number! : null;
  const benchSeats = bench?.seats ?? 0;
  // The vase or jug an arrangement stands in (lib/catalog/vessel.ts) — under the flowers, its rim
  // dashed over them where they hide it.
  const vessel = symbol === "flowers" || symbol === "centerpiece" ? vesselOf(placement, (id) => resolve(id)?.product) : undefined;

  return (
    <g
      {...draggable(dragOrigin ?? { x, y }, ctx, drag)}
      transform={`translate(${x} ${y})${placement.rotation ? ` rotate(${placement.rotation})` : ""}${placement.mirrored ? ` ${MIRROR_TRANSFORM}` : ""}${scale !== 1 ? ` scale(${scale})` : ""}`}
      {...pressable(still, `${r?.label ?? "פריט"}${block ? ` - ${block.spec.rows} שורות × ${block.spec.perRow}, ${placement.quantity} כיסאות` : ""}${aisle ? ` - ${aisleWords(aisle.layout)}` : ""}${bench ? `${benchNumber ? ` ${benchNumber}` : ""}${benchSeats > 0 ? ` - ${placement.bench?.seated ?? 0} מתוך ${benchSeats} מקומות` : ""}` : ""}${drag.onMove ? " - גרירה להזזה" : ""}`)}
      className={(drag.onMove ? "cursor-move" : "cursor-pointer") + " touch-none focus:outline-none"}
      onDoubleClick={
        onOpen
          ? (e) => {
              e.stopPropagation();
              onOpen(openId ?? placement.id);
            }
          : undefined
      }
      // The arrows step it, as they step a table (TableNode) — 10cm, Shift 50cm, Alt 1cm
      // (lib/studio/nudge.ts). Only what moves on its own takes them: an item on a table is moved in
      // its table's focus mode.
      onKeyDown={(e) => {
        if (enterPicks(e, drag)) return;
        const onNudge = drag.onNudge;
        const d = onNudge && !dragOrigin ? arrowDelta(e) : null;
        if (!d || !onNudge) return;
        onNudge({ x: placement.position.x + d.dx, y: placement.position.y + d.dy });
        e.preventDefault();
      }}
    >
      {/* OVERHEAD: a halo under the drawing, and the hang point. The convention draws a ceiling
          item unfilled (FootprintShape `overhead`) — which also meant it took the pointer on its
          hairlines alone, so a chandelier could not be picked up once placed, and that it vanished
          into whatever table it hung over. The halo is a translucent disc of the plan's own surface
          colour with a soft edge: the item reads as floating above the table, the footprint is a
          thing a finger can take hold of, and the dashed outline is still the outline. The dot is
          the HANG POINT — the shape's visual centre, where the rigger's mark goes (lib/studio/hang.ts). */}
      {overhead && !placement.stage && !area && (
        <>
          <FootprintShape
            footprint={footprint}
            fill="var(--color-surface)"
            fillOpacity={0.62}
            stroke="var(--color-ink)"
            strokeOpacity={0.09}
            strokeWidth={7}
            vectorEffect="non-scaling-stroke"
            className={grabbable ? undefined : "pointer-events-none"}
          />
          {/* Not grabbable by its body: a band along its outline and a disc round its hang point are
              what take it, a finger's width each — enough to pick it up, never the table under it. */}
          {!grabbable && (
            <>
              <FootprintShape footprint={footprint} fill="none" stroke="transparent" strokeWidth={14} vectorEffect="non-scaling-stroke" style={{ pointerEvents: "stroke" }} />
              {!rimOnly && <circle cx={labelAnchor(footprint).x} cy={labelAnchor(footprint).y} r={ctx.mm(9)} fill="transparent" />}
            </>
          )}
          <circle cx={labelAnchor(footprint).x} cy={labelAnchor(footprint).y} r={ctx.mm(2.6)} fill={selected ? "var(--color-accent)" : "var(--color-ink-soft)"} className="pointer-events-none" />
        </>
      )}
      {vessel && <VesselMark variantId={vessel} pass="under" holder={footprint} />}
      {symbol && product && (
        <ItemSymbol
          kind={symbol}
          footprint={footprint}
          count={symbolCount(product, symbol)}
          // Which flowers, in what form, in this placement's shade — one object per row/size/shade
          // (lib/catalog/flower-spec.ts), so the memo above holds.
          flowers={symbol === "flowers" || symbol === "centerpiece" ? flowerDrawSpecOf(product, footprint, own) : undefined}
          tone={own}
          overhead={overhead}
          chairStyle={chairStyleOf(product)}
          chair={chairDrawOf(product, placement.variantId)}
          lamp={lampDrawOf(product, placement.variantId)}
          design={planDesignOf(product, placement.variantId)}
          drawStyle={drawStyleOf(product)}
          chandelier={chandelierDrawOf(product.appearance, product.variants)} chuppah={chuppahDrawOf(product.appearance)} candles={candleSpecOf(product.appearance)} fire={fireSpecOf(product.appearance)}
          postMm={pergolaPostOf(product)}
          rise={rise}
          turnDeg={rise ? placement.rotation : undefined}
          mirrored={rise ? placement.mirrored : undefined}
          textMm={rise ? ctx.mm(11) : undefined}
          bench={bench ?? undefined}
          border={symbol === "runner" ? borderOf(placement, product) : undefined}
          // An LED screen writes its row's name behind it (components/led-glyph.tsx).
          label={symbol === "screen" ? product.name : undefined}
        />
      )}
      {vessel && <VesselMark variantId={vessel} pass="over" holder={footprint} />}
      {/* A PERGOLA (lib/venues/pergola.ts) has tables standing under it: until it is selected it is
          taken by its posts and a finger-wide band along its outline alone, never by the floor
          inside it — the chandelier's rule (`grabbable`), for the same reason. Selected, its whole
          footprint is its handle again (the invisible fill below). */}
      {symbol === "pergola" && !selected && product && <PergolaHit footprint={footprint} pergola={pergolaFromStyle(drawStyleOf(product), pergolaPostOf(product))} />}
      {bench && showLabel && (benchNumber !== null || benchSeats > 0) && (
        // At the band's own label point for a shaped banquette (mid-band on a crescent, not the box
        // centre in the air it curves round) — a straight strip's is (0,0).
        <g transform={`${bench.shaped ? `translate(${labelAnchor(footprint).x} ${labelAnchor(footprint).y}) ` : ""}${upright ?? ""}`.trim() || undefined} className="pointer-events-none">
          <TableLabel
            x={0}
            y={0}
            number={benchNumber !== null && benchNumber > 0 ? benchNumber : null}
            seated={placement.bench?.seated ?? 0}
            seats={benchSeats}
            shortSideMm={Math.min(bounds.w, bounds.h)}
            ctx={ctx}
            ink={selected ? "var(--color-accent)" : "var(--color-muted)"}
          />
        </g>
      )}
      {block && <ChairBlock product={block.product} variantId={placement.variantId} spec={block.spec} tone={own} />}
      {aisle && <AisleDrawing view={aisle} />}
      {area && <FlowerAreaDrawing view={area} overhead={overhead} tone={own} />}
      {symbol || block || aisle || area ? (
        // The picture is the item; its footprint stays as the thing that takes the pointer (an
        // invisible fill) and, once selected, as the accent outline that says how much room it takes.
        <FootprintShape
          footprint={footprint}
          // An area under the ceiling has drawn its own dashed edge.
          overhead={overhead && !area}
          fill="#ffffff"
          fillOpacity={0}
          className={(overhead && !grabbable) || (symbol === "pergola" && !selected) ? "pointer-events-none" : undefined}
          stroke={selected ? "var(--color-accent)" : overhead && !area ? style.stroke : "none"}
          strokeOpacity={selected ? 1 : style.strokeOpacity}
          strokeWidth={selected ? 2 : 1}
          strokeDasharray={selected && (!overhead || area) ? "5 3" : undefined}
          vectorEffect="non-scaling-stroke"
        />
      ) : (
      <>
      <FootprintShape
        footprint={footprint}
        overhead={overhead}
        // fill is passed unconditionally — FootprintShape itself overrides it to "none" when
        // overhead is set, so the convention lives in one place instead of being re-decided at
        // every call site.
        fill={fill}
        fillOpacity={fillOpacity}
        {...edge}
      />
      {/* What each of its shapes is made of (a material, or a picture of the designer's own), over
          the fill, and the edge again on top of it so a selected item still says so. */}
      {surfaced && (
        <>
          <g className="pointer-events-none">
            <ItemSurface appearance={look} footprint={footprint} color={own} seed={placement.id} mirrored={placement.mirrored} />
          </g>
          {(() => {
            const edged = selected ? footprint : edgeFootprint(look, footprint);
            return edged && <FootprintShape footprint={edged} fill="none" {...edge} className="pointer-events-none" />;
          })()}
        </>
      )}
      </>
      )}
      {area && <FlowerAreaName view={area} placement={placement} />}
      {placement.stage && (
        <StageMarks
          stage={placement.stage}
          selected={selected}
          railing={railing}
          gaps={gaps}
          activeItem={activeItem}
          skip={skipItems}
          tone={stageTone ?? STAGE_TONE}
          carpetFill={carpetFill}
          rotation={placement.rotation}
          mirrored={placement.mirrored}
          labelMm={ctx.mm(11)}
        />
      )}

      {/* Upright at every angle, for the reason a table's number is (TableNode above): the caption
          NAMES the thing, it is not painted on it, and a turned stage whose במה reads upside down is
          a caption the plan has stopped delivering. Counter-turned about the label's own point, so
          only its lean changes — a uniform scale commutes with the turn. */}
      {content.mode === "name" && (
        <text
          transform={`translate(${labelAt.x} ${labelAt.y})${upright ? ` ${upright}` : ""}`}
          textAnchor="middle"
          dominantBaseline="central"
          fill={dark ? "var(--color-canvas)" : "var(--color-ink)"}
          style={{ fontSize }}
          className={"pointer-events-none" + (onOwn ? " on-item" : "")}
        >
          {shown}
        </text>
      )}

      {/* The same lucide glyph the catalog picker shows, drawn straight into the plan — its 24-unit
          viewBox scaled to the footprint and re-centred. */}
      {Icon && (
        <g
          transform={`translate(${labelAt.x - iconSize / 2} ${labelAt.y - iconSize / 2}) scale(${iconSize / 24})`}
          className={"pointer-events-none" + (onOwn ? " on-item" : "")}
        >
          {createElement(Icon, {
            width: 24,
            height: 24,
            color: dark ? "var(--color-canvas)" : selected ? "var(--color-accent)" : "var(--color-ink-soft)",
            strokeWidth: 1.5,
          })}
        </g>
      )}
      {/* content.mode "none" renders nothing */}

      {/* A block's quantity IS its chairs, and they are drawn — no "×25" pill over them. */}
      {placement.quantity > 1 && !block && !placement.spread && (
        <g className="pointer-events-none">
          <rect
            x={-bounds.w / 2 + 40}
            y={bounds.h / 2 - badge - 40}
            width={badge}
            height={badge}
            rx={70}
            fill="var(--color-accent)"
          />
          {/* The pill is pinned to the item's own corner and turns with it — it is part of the
              drawing. The count inside it is READ, so it is counter-turned about the pill's own
              centre and stays inside it. */}
          <text
            x={-bounds.w / 2 + 40 + badge / 2}
            y={bounds.h / 2 - badge / 2 - 40}
            transform={(() => {
              const cx = -bounds.w / 2 + 40 + badge / 2;
              const cy = bounds.h / 2 - badge / 2 - 40;
              const upright = uprightTransform(placement.rotation, placement.mirrored);
              return upright ? `translate(${cx} ${cy}) ${upright} translate(${-cx} ${-cy})` : undefined;
            })()}
            textAnchor="middle"
            dominantBaseline="central"
            fill="var(--color-canvas)"
            style={{ fontSize: 220, fontWeight: 600 }}
          >
            ×{placement.quantity}
          </text>
        </g>
      )}
    </g>
  );
}

/** What a stage shows over its outline, in its own frame. Its FRONT, always — the one edge the
 *  audience sees, and the one the decks are laid from — and while it is selected, the decks it is
 *  built of, as seams: the plan holds one stage, and the build is there to be looked at, not handled.
 *  Unselected there are no seams, so the room reads as a room with a stage in it rather than a
 *  crew's diagram. */
/** A rim piece the catalog does not have, where it goes — warn-tinted and dashed: the stage bar's
 *  and the fill panel's "חסר בקטלוג" name it and add it. */
function MissingPieceShape({ outline }: { outline: Point[] }) {
  return (
    <polygon
      points={outline.map((q) => `${q.x},${q.y}`).join(" ")}
      fill="var(--color-warn-tint)"
      fillOpacity={0.9}
      stroke="var(--color-warn)"
      strokeWidth={1.5}
      strokeDasharray="5 3"
      vectorEffect="non-scaling-stroke"
    />
  );
}

function StageMarks({
  stage,
  selected,
  railing,
  rotation,
  mirrored,
  labelMm,
  gaps,
  activeItem,
  skip,
  tone,
  carpetFill,
}: {
  stage: StageBuild;
  /** The stage's own colour (stageToneOf): what is drawn on the decks takes the ink that reads on it. */
  tone: string;
  selected: boolean;
  /** The colour of the stage's carpet when its surface is a rug row (EVE-126): carpeted flights'
   *  treads are filled with it (lib/design-document/stair-carpet.ts). */
  carpetFill?: string;
  railing?: EdgeRun[];
  gaps?: EdgeRun[];
  activeItem?: string | null;
  /** Items drawn as part of a run with another stage's (JoinedRuns): only their chairs, and an
   *  invisible hit area so a click on the run is still a click on the stage, are drawn here. */
  skip?: ReadonlySet<string>;
  rotation: number;
  mirrored?: boolean;
  /** The size of the side-length labels, in world mm (a fixed size on screen). */
  labelMm: number;
}) {
  // Every side at one weight — the front is not marked on the plan; the area tool shows it while it
  // is being chosen, and the printed stage plan writes "קהל" in front of it.
  // The decks are laid from the stage as it stood once it SETTLED (use-settled.ts): a side dragged
  // by its grip reshapes the stage on every frame, and laying the decks each time is what made the
  // drag heavy. Drawn dimmed while they are behind the outline.
  const settledStage = useSettled(stage, STAGE_SETTLE_MS);
  const stale = settledStage !== stage;
  const laid = selected ? layStage(settledStage, deckOf) : null;
  const decks = laid?.decks ?? [];
  const upright = uprightTransform(rotation, mirrored);
  const deckInk = inkClassOn(tone);
  return (
    <g className="pointer-events-none">
      <g className={deckInk}>
      {/* Levels stand on the plan as what they are — a raised part of the stage, with its height. */}
      {(stage.levels ?? []).map((l) => {
        const xs = l.outline.map((q) => q.x);
        const ys = l.outline.map((q) => q.y);
        const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
        const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
        return (
          <g key={l.id}>
            <polygon
              points={l.outline.map((q) => `${q.x},${q.y}`).join(" ")}
              fill={tone === STAGE_TONE ? "var(--color-accent-tint)" : "var(--color-ink)"}
              fillOpacity={tone === STAGE_TONE ? 0.6 : 0.12}
              stroke={selected ? "var(--color-accent)" : "var(--color-ink-soft)"}
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
            <g transform={`translate(${cx} ${cy})`}>
              <text transform={upright} textAnchor="middle" dominantBaseline="central" fill="var(--color-ink-soft)" style={{ fontSize: 220 }}>
                {`${Math.round(l.heightMm / 10)} ס״מ`}
              </text>
            </g>
          </g>
        );
      })}
      <g opacity={stale ? 0.3 : 1}>
        {decks.map((d, i) =>
          // A piece standing whole is its own shape — a half-round apron, a disc — not a box.
          d.outline ? (
            <polygon
              key={i}
              points={d.outline.map((q) => `${q.x},${q.y}`).join(" ")}
              fill="none"
              stroke="var(--color-accent)"
              strokeOpacity={0.55}
              strokeWidth={1}
              strokeDasharray="4 3"
              vectorEffect="non-scaling-stroke"
            />
          ) : d.round ? null : (
            <rect
              key={i}
              x={-d.widthMm / 2}
              y={-d.depthMm / 2}
              width={d.widthMm}
              height={d.depthMm}
              transform={`translate(${d.centre.x} ${d.centre.y}) rotate(${d.rotation})`}
              fill="none"
              stroke="var(--color-accent)"
              strokeOpacity={0.55}
              strokeWidth={1}
              strokeDasharray="4 3"
              vectorEffect="non-scaling-stroke"
            />
          ),
        )}
        {laid?.missing.map((m, i) => <MissingPieceShape key={`missing-${i}`} outline={m.outline} />)}
      </g>
      </g>
      {/* Stairs, banquettes and barriers are part of the stage on the floor — drawn always: a flight
          with a line across each tread, a banquette as a seat-coloured strip, a barrier as a heavy
          line along the inside of its edge. The one being edited is in the accent. */}
      {(stage.stairs ?? []).map((st) => {
        const shape = edgeItemShape(stage, st, deckOf);
        if (!shape) return null;
        if (skip?.has(st.id)) {
          return (
            <g key={st.id} style={{ pointerEvents: "visiblePainted" }}>
              {shape.chairs.map((seat, k) => (
                <Chair key={`chair-${k}`} seat={seat} />
              ))}
              <polygon points={shape.polygon.map((q) => `${q.x},${q.y}`).join(" ")} fill="transparent" stroke="none" />
            </g>
          );
        }
        const on = st.id === activeItem;
        const stroke = on ? "var(--color-accent)" : "var(--color-ink-soft)";
        const carpeted = !!carpetFill && flightCarpeted(stage, st, true);
        const fill = shape.kind === "bench" ? "var(--color-accent-tint)" : carpeted ? carpetFill : "var(--color-surface)";
        if (shape.kind === "barrier" || shape.kind === "backdrop") {
          // On the edge: a barrier a thin rail, a backdrop a solid wall.
          return (
            <polygon
              key={st.id}
              className={deckInk}
              points={shape.polygon.map((q) => `${q.x},${q.y}`).join(" ")}
              fill={on ? "var(--color-accent)" : shape.kind === "backdrop" ? "var(--color-ink)" : "var(--color-ink-soft)"}
              fillOpacity={shape.kind === "backdrop" && !on ? 0.75 : 1}
              stroke={stroke}
              strokeWidth={1.5}
              vectorEffect="non-scaling-stroke"
            />
          );
        }
        return (
          // Outside the stage's outline, so its own hit area: a click on the stairs is a click on the
          // stage (select it, drag it) — not on the floor behind.
          <g key={st.id} className={inkClassOn(fill)} style={{ pointerEvents: "visiblePainted" }}>
            {shape.chairs.map((seat, k) => (
              <Chair key={`chair-${k}`} seat={seat} />
            ))}
            {/* Filled, then outlined without the end lines where it runs on into another item of the
                stage — flush, or mitred round an inside corner (edgeItemStrokes) — so two read as one run. */}
            <polygon points={shape.polygon.map((q) => `${q.x},${q.y}`).join(" ")} fill={fill} fillOpacity={carpeted ? 0.85 : 1} stroke="none" />
            {edgeItemStrokes(shape).map((l, k) => (
              <polyline
                key={`o${k}`}
                points={l.map((q) => `${q.x},${q.y}`).join(" ")}
                fill="none"
                stroke={on ? "var(--color-accent)" : "var(--color-border)"}
                strokeWidth={on ? 2.5 : 1.5}
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {shape.treads.map(([u, v], k) => (
              <line key={k} x1={u.x} y1={u.y} x2={v.x} y2={v.y} stroke="var(--color-ink-soft)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
            ))}
            {/* A flight's or a ramp's walking line — the dot at the foot, the arrowhead onto the deck,
                a ramp's slope on it — the same picture a flight from the catalog is drawn with
                (components/climb-glyph.tsx), in the stage's frame; the stage's own turn and flip are
                handed over so the slope reads upright. The slope at the same fixed screen size the
                catalog's ramp writes its own (PlacementNode's ctx.mm(11)), unless the ramp has no
                room for it, and not at all once it would be too small to read. */}
            {shape.climb && (
              <WalkingLine
                arrow={shape.climb.arrow}
                slope={shape.climb.slope}
                ink={stroke}
                lineWidth={1}
                fill={fill}
                textSize={Math.min(labelMm, slopeTextSize(shape.widthMm, shape.depthMm)) >= labelMm * 0.6 ? Math.min(labelMm, slopeTextSize(shape.widthMm, shape.depthMm)) : undefined}
                textFill={stroke}
                alertFill="var(--color-alert-ink)"
                turnDeg={rotation}
                mirrored={mirrored}
              />
            )}
            {/* A banquette's sofa side: cushions inside the strip, backrest toward its other half. */}
            {shape.kind === "bench" && <SofaCushions cushions={shape.cushions} backs={shape.backs} />}
          </g>
        );
      })}
      {/* Corner pieces where two runs of stairs (or two banquettes) meet outside a corner. */}
      {stageCorners(stage, deckOf).map((c, i) => (
        <g key={`corner-${i}`} className={inkClassOn(carpetFill && cornerCarpeted(stage, c, true) ? carpetFill : STAGE_TONE)}>
          <polygon
            points={c.polygon.map((q) => `${q.x},${q.y}`).join(" ")}
            fill={c.kind === "bench" ? "var(--color-accent-tint)" : carpetFill && cornerCarpeted(stage, c, true) ? carpetFill : "var(--color-surface)"}
            fillOpacity={c.kind === "bench" ? 0.7 : carpetFill && cornerCarpeted(stage, c, true) ? 0.85 : 1}
            stroke="var(--color-border)"
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
          />
          {c.treads.map(([u, v], k) => (
            <line key={k} x1={u.x} y1={u.y} x2={v.x} y2={v.y} stroke="var(--color-ink-soft)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          ))}
        </g>
      ))}
      {/* What nothing covers yet — an edge somebody can walk off. Only while the stage is selected,
          where the bar offers to finish it. */}
      {(gaps ?? []).map((g, i) => (
        <polyline
          key={`gap-${i}`}
          points={g.path.map((q) => `${q.x},${q.y}`).join(" ")}
          fill="none"
          stroke="var(--color-alert)"
          strokeWidth={3}
          strokeDasharray="5 4"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {/* While selected, every side's length just outside it — what a designer checks against the
          room before moving on ("is that 6 metres?"). */}
      {selected &&
        stage.outline.map((a, i) => {
          const b = stage.outline[(i + 1) % stage.outline.length];
          const L = Math.hypot(b.x - a.x, b.y - a.y);
          // A chord of a curved rim is not a side anyone measures.
          if (L < 1 || (stage.smooth?.length && stageSides(stage).some((s) => s.curved && s.edges.includes(i)))) return null;
          const s = signedArea(stage.outline) >= 0 ? 1 : -1;
          const out = { x: (s * (b.y - a.y)) / L, y: (-s * (b.x - a.x)) / L };
          const at = { x: (a.x + b.x) / 2 + out.x * labelMm * 1.4, y: (a.y + b.y) / 2 + out.y * labelMm * 1.4 };
          return (
            <g key={`len-${i}`} transform={`translate(${at.x} ${at.y})`}>
              <text
                transform={upright}
                textAnchor="middle"
                dominantBaseline="central"
                fill="var(--color-accent)"
                stroke="var(--color-canvas)"
                strokeWidth={labelMm * 0.35}
                paintOrder="stroke"
                style={{ fontSize: labelMm, fontWeight: 600 }}
                className="nums"
              >
                {`${(L / 1000).toFixed(2)} מ׳`}
              </text>
            </g>
          );
        })}
      {/* A railing the studio's rule asks for: a heavy dotted line along the side that needs it. */}
      {(railing ?? []).map((r, i) => (
        <polyline
          key={`rail-${i}`}
          points={r.path.map((q) => `${q.x},${q.y}`).join(" ")}
          fill="none"
          stroke="var(--color-alert)"
          strokeWidth={4}
          strokeDasharray="2 5"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </g>
  );
}

/** Edge items of DIFFERENT stages that run on into each other along one line (lib/design-document/
 *  edge-runs.ts), drawn once as the one run they read as: one outline, each tread one line across the
 *  lot, nothing drawn where the stages meet. In room coordinates, over the stages, which leave their
 *  own share out (StageMarks `skip`). In the accent while one of its items is being edited. */
function JoinedRuns({ runs, active }: { runs: JoinedRun[]; active?: string | null }) {
  return (
    <g className="on-item pointer-events-none">
      {runs.map((r, i) => {
        const on = !!active && r.members.some((m) => m.itemId === active);
        const points = r.polygon.map((q) => `${q.x},${q.y}`).join(" ");
        if (r.kind === "barrier" || r.kind === "backdrop") {
          return (
            <polygon
              key={i}
              points={points}
              fill={on ? "var(--color-accent)" : r.kind === "backdrop" ? "var(--color-ink)" : "var(--color-ink-soft)"}
              fillOpacity={r.kind === "backdrop" && !on ? 0.75 : 1}
              stroke={on ? "var(--color-accent)" : "var(--color-ink-soft)"}
              strokeWidth={1.5}
              vectorEffect="non-scaling-stroke"
            />
          );
        }
        return (
          <g key={i}>
            <polygon
              points={points}
              fill={r.kind === "bench" ? "var(--color-accent-tint)" : "var(--color-surface)"}
              stroke={on ? "var(--color-accent)" : "var(--color-border)"}
              strokeWidth={on ? 2.5 : 1.5}
              vectorEffect="non-scaling-stroke"
            />
            {r.treads.map(([u, v], k) => (
              <line key={k} x1={u.x} y1={u.y} x2={v.x} y2={v.y} stroke="var(--color-ink-soft)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
            ))}
            {/* One walking line up the whole run (stairs carry no slope, so nothing is written). */}
            {r.arrow && <WalkingLine arrow={r.arrow} ink={on ? "var(--color-accent)" : "var(--color-ink-soft)"} lineWidth={1} fill="var(--color-surface)" textFill="var(--color-ink-soft)" alertFill="var(--color-alert-ink)" />}
            {/* A banquette run's sofa sides — each stage's own cushions, over the run (QA BQ-7). */}
            {r.kind === "bench" && <SofaCushions cushions={r.cushions} backs={r.backs} />}
          </g>
        );
      })}
    </g>
  );
}

/** Corners banquettes of two stages make between them (edge-runs.ts edgeCornersAcross), in room
 *  coordinates: an OUTSIDE corner's seat, filled as a stage's own corner seat is; an INSIDE corner's two
 *  banquettes cut on the mitre, replacing what each stage drew of them (joinedItemsByStage). */
function AcrossCorners({ corners, active }: { corners: AcrossCorner[]; active?: string | null }) {
  if (corners.length === 0) return null;
  return (
    <g className="on-item pointer-events-none">
      {corners.map((c, i) => (
        <g key={i}>
          {c.seat && (
            <polygon points={c.seat.map((q) => `${q.x},${q.y}`).join(" ")} fill="var(--color-accent-tint)" fillOpacity={0.7} stroke="var(--color-border)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          )}
          {c.mitred?.map((m) => {
            const on = !!active && active === m.itemId;
            return (
              <g key={m.stageId + m.itemId}>
                <polygon points={m.polygon.map((q) => `${q.x},${q.y}`).join(" ")} fill="var(--color-accent-tint)" stroke={on ? "var(--color-accent)" : "var(--color-border)"} strokeWidth={on ? 2.5 : 1.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                <SofaCushions cushions={m.cushions} backs={m.backs} />
              </g>
            );
          })}
        </g>
      ))}
    </g>
  );
}

/** The colour a loose banquette's top is drawn in — what its own picture uses (ItemSymbol's `tone`: the
 *  shade picked for this placement, else the row's fill, else the picture's quiet default). A banquette is a
 *  symbol item, which never wears a material look (see PlacementNode's `look`), so this is all of its look. */
const looseToneOf = (p: Placement): string => {
  const r = resolve(p.variantId);
  return r?.swatch ?? r?.product.appearance?.style?.fill ?? DEFAULT_TONE.bench;
};
/** The look of a loose banquette's top outline, as its own picture draws it (ItemSymbol `line`). */
const LOOSE_EDGE = { stroke: "var(--color-ink-soft)", strokeOpacity: 0.6, strokeWidth: 1, vectorEffect: "non-scaling-stroke" } as const;

/** Loose banquettes that stand end to end along one line, drawn as ONE run, and a square filled where
 *  two meet at a corner (D6) — over their bodies, under the selection layer. Each member keeps ITS OWN
 *  colour (the product's, as its own drawing paints it), the run's outline lies over them with no end line
 *  between, and a corner square wears the first member's. A picked one is outlined again in the accent
 *  (its own outline lies under the run), and a numbered one's number and count are written again over it. */
const LooseBenchJoins = memo(
  function LooseBenchJoins({
    joins,
    members,
    placements,
    selection,
    showLabel,
    ctx,
  }: {
    joins: BenchJoins;
    members: EdgeRunMember[];
    placements: readonly Placement[];
    selection: readonly { kind: string; id: string }[];
    showLabel: boolean;
    ctx: CanvasLayerContext;
  }) {
    const byId = new Map(members.map((m) => [m.stageId, m]));
    const placeOf = new Map(placements.map((p) => [p.id, p]));
    const pts = (q: Point[]) => q.map((u) => `${u.x},${u.y}`).join(" ");
    const inRun = joins.runs.flatMap((r) => r.members.map((m) => byId.get(m.stageId))).filter((m): m is EdgeRunMember => !!m);
    return (
      <g className="pointer-events-none">
        {/* Every member's own colour, its seam covered by a same-coloured hairline… */}
        {inRun.map((m) => {
          const p = placeOf.get(m.stageId);
          return p ? <polygon key={`fill-${p.id}`} points={pts(m.shape.polygon)} fill={looseToneOf(p)} stroke={looseToneOf(p)} strokeWidth={1} vectorEffect="non-scaling-stroke" /> : null;
        })}
        {/* …the run's outline over them, end to end… */}
        {joins.runs.map((r, i) => (
          <g key={`run-${i}`}>
            <polygon points={pts(r.polygon)} fill="none" {...LOOSE_EDGE} strokeLinejoin="round" />
            <SofaCushions cushions={r.cushions} backs={r.backs} />
          </g>
        ))}
        {/* …and a corner's square in the first member's colour, outlined on its two OUTER sides only (the
            other two are the members' own end faces — the L reads as one piece, no seam between). */}
        {joins.corners.map((c, i) => {
          const p = placeOf.get(c.members[0].stageId);
          if (!c.seat || !p) return null;
          const tone = looseToneOf(p);
          return (
            <g key={`corner-${i}`}>
              <polygon points={pts(c.seat)} fill={tone} stroke={tone} strokeWidth={1} vectorEffect="non-scaling-stroke" />
              <polyline points={pts(c.seat.slice(1))} fill="none" {...LOOSE_EDGE} strokeLinejoin="round" />
            </g>
          );
        })}
        {inRun.map((m) => {
          const p = placeOf.get(m.stageId);
          if (!p) return null;
          const picked = selection.some((r) => r.kind === "placement" && r.id === p.id);
          const lay = m.shape.bench;
          const number = lay && benchIsNumbered(p, lay) ? p.bench!.number! : null;
          const seats = lay?.seats ?? 0;
          const write = showLabel && (number !== null || seats > 0);
          return (
            <g key={p.id}>
              {picked && <polygon points={pts(m.shape.polygon)} fill="none" stroke="var(--color-accent)" strokeWidth={3} vectorEffect="non-scaling-stroke" />}
              {write && (
                <g transform={`translate(${p.position.x} ${p.position.y}) ${uprightTransform(p.rotation, p.mirrored) ?? ""}`.trim()}>
                  <TableLabel
                    x={0}
                    y={0}
                    number={number !== null && number > 0 ? number : null}
                    seated={p.bench?.seated ?? 0}
                    seats={seats}
                    shortSideMm={Math.min(m.shape.widthMm, m.shape.depthMm)}
                    ctx={ctx}
                    ink={picked ? "var(--color-accent)" : "var(--color-muted)"}
                  />
                </g>
              )}
            </g>
          );
        })}
      </g>
    );
  },
  (a, b) => a.joins === b.joins && sameItems(a.members, b.members) && a.selection === b.selection && a.showLabel === b.showLabel && a.ctx === b.ctx && sameItems(a.placements, b.placements),
);

/** The stairs, banquettes and barriers of the selected stage, as things to take hold of. A click
 *  selects one (the bar then edits it); a drag on it slides it along its side; the selected one has a
 *  grip at each end for its width and, a banquette, one on its outer side for its depth. Everything
 *  snaps to the side's ends and middle — a flight is nearly always centred or into a corner — and
 *  otherwise to 5cm. Worked out against the item as it was when the drag began.
 *
 *  A press on the body can never resize: the grips stand a few screen px PAST the item's ends (and
 *  past a banquette's foot), clear of the body's own hit area, drawn as the canvas's other pucks are
 *  and painted after every body so no neighbour covers them. A gesture has to travel DRAG_PX first,
 *  as every drag on this canvas does, so a click on a grip or on the body only selects and opens no
 *  undo entry. A round stage's closed rim has no corners: an item on it slides round, across the
 *  seam at edge 0, and its `t` wraps (itemSpan already reads it so). */
/** A figure on the plan that is a button — a side's length, a corner's angle — drawn in screen pixels
 *  at `at` (room mm). `accent` is the length (the figure the designer reads first), `quiet` the angle. */
function FigurePill({ at, px, label, tone, aria, title, onOpen }: { at: Point; px: number; label: string; tone: "accent" | "quiet"; aria: string; title: string; onOpen: () => void }) {
  const ink = tone === "accent" ? "var(--color-accent)" : "var(--color-ink)";
  const size = tone === "accent" ? 12 : 11;
  const w = label.length * size * 0.6 + 18;
  return (
    <g
      transform={`translate(${at.x} ${at.y}) scale(${px})`}
      role="button"
      tabIndex={0}
      aria-label={aria}
      className="cursor-text focus:outline-none [&:focus-visible>rect]:stroke-[2.5]"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.stopPropagation();
          onOpen();
        }
      }}
    >
      <title>{title}</title>
      <rect x={-w / 2} y={-10.5} width={w} height={21} rx={10.5} fill="var(--color-surface)" stroke={tone === "accent" ? "var(--color-accent)" : "var(--color-border)"} strokeWidth={1} vectorEffect="non-scaling-stroke" />
      {/* A figure with its unit ("6.00 מ׳") reads right to left, as the area tool's side labels do;
          a bare angle stays left to right, or "90°" would print as "°90". */}
      <text textAnchor="middle" dominantBaseline="central" direction={/[֐-׿]/.test(label) ? "rtl" : "ltr"} fill={ink} className="nums" style={{ fontSize: size, fontWeight: 600 }}>
        {label}
      </text>
    </g>
  );
}

/** The box a figure is typed into, in place of its pill. Enter takes it, Tab takes it and moves on
 *  (`onCommit(viaTab, backward)`), Escape closes; a refused figure is marked and the box stays — and
 *  says WHY under it (QA 2026-11-20, ST-4: a box that only turned red was the user's "I type a stage
 *  length and it turns red, I don't know why"). */
function TypedBox({ at, px, unit, label, text, refused, reason, onText, onCommit, onClose, onBlur }: {
  at: Point;
  px: number;
  unit: string;
  label: string;
  text: string;
  refused?: boolean;
  /** Why the figure was refused, in words — under the box. */
  reason?: string;
  onText: (text: string) => void;
  onCommit: (viaTab: boolean, backward: boolean) => void;
  onClose: () => void;
  onBlur: () => void;
}) {
  return (
    <g transform={`translate(${at.x} ${at.y}) scale(${px})`}>
      {/* Wider than the box, for the reason under it; only the box and the reason take the pointer. */}
      <foreignObject x={-110} y={-15} width={220} height={reason ? 58 : 30} className="pointer-events-none">
        <div className="flex flex-col items-center gap-1">
        <div
          dir="ltr"
          className={`control-group pointer-events-auto flex h-[30px] w-[116px] items-center gap-1 rounded-full border bg-surface px-2.5 shadow-floating ${refused ? "border-alert" : "border-accent"}`}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <input
            autoFocus
            inputMode="decimal"
            aria-label={label}
            aria-invalid={refused || undefined}
            value={text}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => {
              const v = e.target.value;
              if (/^\d*[.,]?\d*$/.test(v)) onText(v);
            }}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              } else if (e.key === "Enter" || e.key === "Tab") {
                e.preventDefault();
                onCommit(e.key === "Tab", e.shiftKey);
              }
            }}
            onBlur={onBlur}
            className={`nums w-14 bg-transparent text-center text-[13px] font-semibold ${refused ? "text-alert-ink" : "text-ink"}`}
          />
          <span className="text-[11px] text-muted">{unit}</span>
        </div>
        {reason && (
          <div role="alert" dir="rtl" title={reason} className="pointer-events-auto max-w-[220px] truncate rounded-full border border-alert bg-surface px-2 py-0.5 text-[11px] font-semibold text-alert-ink shadow-floating">
            {reason}
          </div>
        )}
        </div>
      </foreignObject>
    </g>
  );
}

/** The corners and sides of an outline, as grips — what editing a stage's SHAPE is. A corner drags
 *  where it is put and nothing else moves (Shift makes the square sides meeting it follow, so they
 *  stay square); a side pushes straight out or in. Lengths are pulled to what the decks build (`snap`, a magnet a few pixels wide) and are
 *  otherwise exact to the centimetre; Alt lets go of the pull. With `onSplit`/`onRemove` (the area
 *  tool's "עריכת הבמה"), a double-click on a side splits it in two — then half of it pushes out into
 *  an L — and on a corner takes it away. A move that would fold the outline over itself, or leave a
 *  side shorter than 10cm, is not taken.
 *
 *  `outline` is in its own frame (a stage's, or the room's): `toRoom` draws it, and `fromRoom` — read
 *  when a drag BEGINS, so a stage re-centred under the pointer does not slide its own frame — takes
 *  the pointer back into it. `refDeg` is the direction of the front in that frame.
 *
 *  Every side also wears its LENGTH, outside it, and the length is a button: click it (or Enter on
 *  it), type centimetres — or metres, for a number no side is in centimetres ("6", "5.5":
 *  typedSideLength; the box says which it read as it is typed) — Enter, and the side is that long
 *  (setSideLength). Tab takes the typed length and opens the next side, so a whole outline can be
 *  typed round. The end that stays is the one whose side beyond is nearer a wall (`wallDistance`) —
 *  a stage beside a wall grows away from it — else the side's first corner; and when the outline
 *  cannot take the length that way, the other end moves instead (QA 2026-11-20, ST-2: which end
 *  moved hung on the order the corners were clicked in).
 *
 *  And every corner wears its ANGLE — the angle inside the outline, 90° at a square corner — which
 *  is a button the same way (2026-10-30, the user: "define the angles of the sides"): type degrees,
 *  Enter, and one of the two sides meeting the corner turns about it to make that angle, its length
 *  kept (setCornerAngle) — unless its far corner stands on a wall, which it then slides along (ST-7).
 *  The side that turns is the one leaving the corner, unless that side is the `front` or stands
 *  against a wall and the one arriving does not — so a trapezoid is typed from its front corners
 *  without the front moving. Tab goes round the corners.
 *
 *  A figure or a grip the outline cannot take says why (`onRefused`, once per gesture for a grip; and
 *  under the box for a typed figure): through a wall, a side under 10cm, or the lines crossing. */
function OutlineHandles({
  outline,
  refDeg,
  front,
  toRoom: toRoomOf,
  fromRoom,
  ctx,
  snap,
  wallDistance,
  walls,
  onChange,
  onSplit,
  onRemove,
  onBegin,
  onEnd,
  onRefused,
  join,
}: {
  outline: Point[];
  refDeg: number;
  /** The side that is the front — the one a typed corner angle never turns when it can turn the other. */
  front?: number;
  toRoom: (q: Point) => Point;
  fromRoom: (q: Point) => Point;
  ctx: CanvasLayerContext;
  snap?: (mm: number, magnetMm: number) => number;
  /** How far a point in the ROOM is from the nearest wall — which end a typed length keeps, and
   *  which side a typed angle turns. */
  wallDistance?: (q: Point) => number;
  /** The walls as polylines in the room: an outline a grip or a typed figure would put through one
   *  is refused — the grip holds, the box is marked (lib/studio/wall-clip.ts). */
  walls?: readonly (readonly Point[])[];
  onChange: (outline: Point[]) => void;
  onSplit?: (side: number) => void;
  onRemove?: (corner: number) => void;
  /** A drag starting — the owner keeps what the outline belonged to then, since `onChange` reports
   *  outlines in THAT frame (a stage re-centres under the pointer as it is reshaped). */
  onBegin?: () => void;
  onEnd?: () => void;
  /** Why a grip held or a typed figure was refused, in words (the studio's hint). */
  onRefused?: (why: string) => void;
  /** Where a dragged corner lands on another drawing's join point, in the ROOM (ctx.join, EVE-155):
   *  there exactly, past the deck lengths — the refusals still judge the outline. Null = none. */
  join?: (raw: Point, free: boolean) => Point | null;
}) {
  const start = useRef<{ outline: Point[]; fromRoom: (q: Point) => Point } | null>(null);
  /** The grip being dragged has already said why it holds — once a gesture, never once a frame. */
  const saidWhy = useRef(false);
  /** The one box open for typing: a side's length or a corner's angle (degrees) — and, once refused,
   *  why. */
  const [typing, setTyping] = useState<{ kind: "length" | "angle"; at: number; text: string; refused?: boolean; why?: string } | null>(null);
  const s = ctx.mm(5);
  const px = ctx.mm(1);
  const pull = (e: { altKey: boolean }) => (snap && !e.altKey ? (mm: number) => snap(mm, ctx.mm(8)) : (mm: number) => Math.max(10, Math.round(mm / 10) * 10));
  /** Why `next` — an edit of `base`, in the same frame — is not an outline to take; null when it is.
   *  A wall is judged on what the edit made WORSE (lib/studio/wall-clip.ts): an outline already
   *  touching or reaching into a wall is never refused for it again, only for going deeper. */
  const refusal = (next: readonly Point[], base: readonly Point[]): string | null => {
    const short = next.some((v, k) => {
      const w = next[(k + 1) % next.length];
      const L = Math.hypot(w.x - v.x, w.y - v.y);
      return L >= 1 && L < 100;
    });
    if (short) return "צד של הבמה יהיה קצר מ־10 ס״מ";
    if (selfIntersects(next)) return "קווי הבמה יחצו זה את זה";
    if (walls?.length && crossesWalls(next.map(toRoomOf), walls, base.map(toRoomOf))) return "הבמה תעבור דרך קיר";
    return null;
  };
  /** A grip's frame: taken — or, refused, the grip holds where the last good outline was and says why
   *  (once a gesture). */
  const take = (next: Point[], base: readonly Point[]) => {
    const why = refusal(next, base);
    if (!why) return onChange(next);
    if (saidWhy.current) return;
    saidWhy.current = true;
    onRefused?.(why);
  };
  const n = outline.length;
  const sideLength = (i: number) => {
    const a = outline[i];
    const b = outline[(i + 1) % n];
    return Math.hypot(b.x - a.x, b.y - a.y);
  };
  /** How far side `k`'s middle stands from the nearest wall. */
  const wallGap = (k: number) => {
    if (!wallDistance) return Infinity;
    const a = outline[k];
    const b = outline[(k + 1) % n];
    return wallDistance(toRoomOf({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }));
  };
  /** Side `k` stands against a wall — a side a typed figure keeps where it is when it can. */
  const hugs = (k: number) => wallGap(k) <= WALL_HUG_MM;
  type Typed = { outline: Point[] } | { why: string };
  /** A typed figure applied: the first of `tries` the outline can take — or, when it can take none,
   *  why the first could not (the box then stays open, marked, saying so). */
  const applyTyped = (tries: Point[][]): Typed => {
    let why: string | null = null;
    for (const next of tries) {
      const no = refusal(next, outline);
      if (no) {
        why ??= no;
        continue;
      }
      onBegin?.();
      onChange(next);
      onEnd?.();
      return { outline: next };
    }
    return { why: why ?? "הבמה לא יכולה לקבל את המידה הזו" };
  };
  /** Side `i` typed as `text` (centimetres, or metres for a number no side is in centimetres —
   *  typedSideLength). The end kept is the one whose side beyond is nearer a wall; when the outline
   *  cannot take that, the other end moves (ST-2). */
  const typedLength = (i: number, text: string): Typed => {
    const typed = typedSideLength(text);
    if (!typed) return { why: "הקלידו אורך - 600 (ס״מ) או 6 (מ׳)" };
    if (Math.abs(typed.mm - sideLength(i)) < 1) return { outline };
    const first = wallGap((i + 1) % n) < wallGap((i - 1 + n) % n) ? "end" : "start";
    const ends = first === "end" ? (["end", "start"] as const) : (["start", "end"] as const);
    return applyTyped(ends.map((keep) => setSideLength(outline, i, typed.mm, keep)));
  };
  /** Corner `k` typed `text` degrees inside. The side leaving the corner turns, unless it is the front
   *  or stands against a wall and the side arriving does not — then that one turns instead. The far
   *  corner of the side that turns, standing on a wall, slides along it (ST-7). */
  const typedAngle = (k: number, text: string): Typed => {
    const a = Number(text.replace(",", "."));
    if (!(a > 0 && a < 360)) return { why: "זווית בין 0° ל־360°" };
    if (Math.abs(a - cornerAngle(outline, k)) < 0.05) return { outline };
    const fixed = (i: number) => i === front || hugs(i);
    const turn = fixed(k) && !fixed((k - 1 + n) % n) ? "prev" : "next";
    const far = turn === "next" ? (k + 1) % n : (k - 1 + n) % n;
    const beyond = turn === "next" ? (far + 1) % n : (far - 1 + n) % n;
    const rf = toRoomOf(outline[far]);
    const rb = toRoomOf(outline[beyond]);
    // The wall the far corner stands on — of two (a corner of the room), the one its other side runs along.
    const wall = walls?.length ? wallAt(rf, walls, { x: rb.x - rf.x, y: rb.y - rf.y }) : null;
    return applyTyped([setCornerAngle(outline, k, a, turn, wall ? [fromRoom(wall[0]), fromRoom(wall[1])] : undefined)]);
  };
  const openLength = (i: number, on: readonly Point[] = outline) => {
    const a = on[i];
    const b = on[(i + 1) % n];
    setTyping({ kind: "length", at: i, text: String(Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 10)) });
  };
  const openAngle = (k: number, on: readonly Point[] = outline) => setTyping({ kind: "angle", at: k, text: String(Math.round(cornerAngle(on, k))) });
  /** Enter or Tab in the open box: the figure taken, then the box closed — or, on Tab, the next side's
   *  or corner's opened (Shift+Tab the one before), read off the outline as it is NOW. Refused, the box
   *  stays, marked, with the reason under it and in the hint. */
  const commitTyping = (t: NonNullable<typeof typing>, viaTab: boolean, backward: boolean) => {
    const r = t.kind === "length" ? typedLength(t.at, t.text) : typedAngle(t.at, t.text);
    if ("why" in r) {
      onRefused?.(r.why);
      return setTyping({ ...t, refused: true, why: r.why });
    }
    if (!viaTab) return setTyping(null);
    const at = (t.at + (backward ? n - 1 : 1)) % n;
    if (t.kind === "length") openLength(at, r.outline);
    else openAngle(at, r.outline);
  };
  const roomOutline = outline.map(toRoomOf);
  const outward = signedArea(roomOutline) >= 0 ? 1 : -1;
  /** A grip taking hold: the outline as it stands is the frame every move of this gesture is read
   *  in, and `onMove` is what each move does with the pointer. */
  const grab = (e: React.PointerEvent, onMove: (ev: PointerEvent, was: NonNullable<typeof start.current>) => void) => {
    e.stopPropagation();
    const was = { outline, fromRoom };
    start.current = was;
    saidWhy.current = false;
    onBegin?.();
    startPointerGesture(e, {
      onMove: (ev) => onMove(ev, was),
      onEnd: () => {
        start.current = null;
        onEnd?.();
      },
    });
  };
  return (
    <g>
      {outline.map((a, i) => {
        const b = outline[(i + 1) % outline.length];
        const L = Math.hypot(b.x - a.x, b.y - a.y);
        if (L < 1) return null;
        const at = toRoomOf({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        const ra = toRoomOf(a);
        const rb = toRoomOf(b);
        const angle = (Math.atan2(rb.y - ra.y, rb.x - ra.x) * 180) / Math.PI;
        return (
          <rect
            key={`side-${i}`}
            x={at.x - s * 1.6}
            y={at.y - s * 0.7}
            width={s * 3.2}
            height={s * 1.4}
            rx={s * 0.7}
            transform={`rotate(${angle} ${at.x} ${at.y})`}
            fill="var(--color-canvas)"
            stroke="var(--color-accent)"
            strokeWidth={2.5}
            vectorEffect="non-scaling-stroke"
            className="cursor-move touch-none focus:outline-none"
            role="button"
            tabIndex={0}
            aria-label={onSplit ? "צד הבמה - גרירה פנימה או החוצה, לחיצה כפולה מפצלת אותו" : "צד הבמה - גרירה להזזת הצד פנימה או החוצה"}
            onPointerDown={(e) =>
              grab(e, (ev, was) => {
                const base = was.outline;
                const ea = base[i];
                const eb = base[(i + 1) % base.length];
                const len = Math.hypot(eb.x - ea.x, eb.y - ea.y) || 1;
                const sgn = signedArea(base) >= 0 ? 1 : -1;
                const n = { x: (sgn * (eb.y - ea.y)) / len, y: (-sgn * (eb.x - ea.x)) / len };
                const q = was.fromRoom(ctx.clientToMm(ev.clientX, ev.clientY));
                const d = (q.x - (ea.x + eb.x) / 2) * n.x + (q.y - (ea.y + eb.y) / 2) * n.y;
                take(pushSide(base, i, Math.round(d / 10) * 10, pull(ev)), base);
              })
            }
            onDoubleClick={(e) => {
              e.stopPropagation();
              onSplit?.(i);
            }}
            onClick={(e) => e.stopPropagation()}
          />
        );
      })}
      {outline.map((a, i) => {
        const L = sideLength(i);
        if (L < 1) return null;
        const ra = roomOutline[i];
        const rb = roomOutline[(i + 1) % n];
        const rl = Math.hypot(rb.x - ra.x, rb.y - ra.y) || 1;
        // Outside the side, clear of its grip: the pill is drawn in screen pixels (scale px).
        const at = { x: (ra.x + rb.x) / 2 + ((outward * (rb.y - ra.y)) / rl) * px * 22, y: (ra.y + rb.y) / 2 + ((-outward * (rb.x - ra.x)) / rl) * px * 22 };
        // The figure says its unit, and the box says how it reads what is typed — centimetres, or metres
        // for a number no side is in centimetres (QA 2026-11-20, ST-4: the pill said "6.00", the box
        // took 600, and "6" was read as six centimetres and refused).
        const label = `${(L / 1000).toFixed(2)} מ׳`;
        if (typing?.kind === "length" && typing.at === i)
          return (
            <TypedBox
              key={`len-${i}`}
              at={at}
              px={px}
              unit={typedSideLength(typing.text)?.metres ? "מ׳" : "ס״מ"}
              label="אורך הצד - בסנטימטרים, או במטרים (6 או 5.5)"
              text={typing.text}
              refused={typing.refused}
              reason={typing.why}
              onText={(text) => setTyping({ ...typing, text })}
              onCommit={(viaTab, backward) => commitTyping(typing, viaTab, backward)}
              onClose={() => setTyping(null)}
              onBlur={() => setTyping((t) => (t?.kind === "length" && t.at === i ? null : t))}
            />
          );
        return (
          <FigurePill
            key={`len-${i}`}
            at={at}
            px={px}
            label={label}
            tone="accent"
            aria={`אורך הצד ${label} - לחיצה להקלדת אורך`}
            title="לחיצה להקלדת אורך הצד"
            onOpen={() => openLength(i)}
          />
        );
      })}
      {outline.map((_, k) => {
        // The corner's angle, outside the corner on the bisector of its two sides' outward normals —
        // which points out of a convex corner and into the air of a notch.
        const rc = roomOutline[k];
        const rp = roomOutline[(k - 1 + n) % n];
        const rq = roomOutline[(k + 1) % n];
        const l1 = Math.hypot(rc.x - rp.x, rc.y - rp.y);
        const l2 = Math.hypot(rq.x - rc.x, rq.y - rc.y);
        if (l1 < 1 || l2 < 1) return null;
        const n1 = { x: (outward * (rc.y - rp.y)) / l1, y: (-outward * (rc.x - rp.x)) / l1 };
        const n2 = { x: (outward * (rq.y - rc.y)) / l2, y: (-outward * (rq.x - rc.x)) / l2 };
        let bx = n1.x + n2.x;
        let by = n1.y + n2.y;
        const bl = Math.hypot(bx, by);
        if (bl < 1e-6) [bx, by] = [n1.x, n1.y];
        else [bx, by] = [bx / bl, by / bl];
        const at = { x: rc.x + bx * px * 26, y: rc.y + by * px * 26 };
        const angle = cornerAngle(outline, k);
        const label = `${Math.round(angle)}°`;
        if (typing?.kind === "angle" && typing.at === k)
          return (
            <TypedBox
              key={`ang-${k}`}
              at={at}
              px={px}
              unit="°"
              label="הזווית בפינה במעלות"
              text={typing.text}
              refused={typing.refused}
              reason={typing.why}
              onText={(text) => setTyping({ ...typing, text })}
              onCommit={(viaTab, backward) => commitTyping(typing, viaTab, backward)}
              onClose={() => setTyping(null)}
              onBlur={() => setTyping((t) => (t?.kind === "angle" && t.at === k ? null : t))}
            />
          );
        return (
          <FigurePill
            key={`ang-${k}`}
            at={at}
            px={px}
            label={label}
            tone="quiet"
            aria={`זווית הפינה ${label} - לחיצה להקלדת זווית`}
            title="לחיצה להקלדת הזווית בפינה"
            onOpen={() => openAngle(k)}
          />
        );
      })}
      {outline.map((v, i) => {
        const at = toRoomOf(v);
        return (
          <circle
            key={`corner-${i}`}
            cx={at.x}
            cy={at.y}
            r={s * 0.85}
            fill="var(--color-accent)"
            stroke="var(--color-canvas)"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
            className="cursor-grab touch-none focus:outline-none"
            role="button"
            tabIndex={0}
            aria-label={onRemove ? "פינת הבמה - גרירה מזיזה אותה (Shift שומר על זוויות ישרות), לחיצה כפולה מוחקת אותה" : "פינת הבמה - גרירה מזיזה אותה (Shift שומר על זוויות ישרות)"}
            onPointerDown={(e) =>
              grab(e, (ev, was) => {
                const raw = ctx.clientToMm(ev.clientX, ev.clientY);
                // Shift keeps the right angles, which a join would break: it wins, and the marker
                // goes out (a free join paints none).
                const on = join ? join(raw, ev.altKey || ev.shiftKey) : null;
                if (on) {
                  const at = was.fromRoom(on);
                  take(
                    was.outline.map((v, k) => (k === i ? { x: Math.round(at.x), y: Math.round(at.y) } : v)),
                    was.outline,
                  );
                  return;
                }
                const q = was.fromRoom(raw);
                take(moveVertex(was.outline, i, q, refDeg, pull(ev), ev.shiftKey), was.outline);
              })
            }
            onDoubleClick={(e) => {
              e.stopPropagation();
              onRemove?.(i);
            }}
            onClick={(e) => e.stopPropagation()}
          />
        );
      })}
    </g>
  );
}

/** Handles for stretching a resizable item (Product.resize) — one on each edge that may move, and on
 *  each corner when both may. Pulling one keeps the OPPOSITE edge where it is, which is what grabbing
 *  an edge means, so a stage pulled from its front grows towards the room and not into the wall
 *  behind it.
 *
 *  Every frame is put through `clamp` before it is reported — the item's own module and range
 *  (lib/studio/footprint.ts clampSize) — so the size under the pointer steps from 4m to 5m to 6m the
 *  way the decks are actually built, and the edge that does not move is re-derived from the snapped
 *  size rather than the raw one. Drawn in the item's own frame (its turn, never its flip: the box is
 *  the same either way round), at a fixed screen size like every other handle on this canvas. */
/** How far a stage's edge items (flights, banquettes, barriers…) reach in its own frame, each way —
 *  0 on a side where nothing stands out past the box's centre line. What the rotate knob and the
 *  middle grips stand past, so neither sits on an item (QA EI-8). */
function edgeItemReach(stage: NonNullable<Placement["stage"]>): { minX: number; maxX: number; minY: number; maxY: number } {
  const r = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
  for (const st of stage.stairs ?? [])
    for (const q of edgeItemShape(stage, st, deckOf)?.polygon ?? []) {
      r.minX = Math.min(r.minX, q.x);
      r.maxX = Math.max(r.maxX, q.x);
      r.minY = Math.min(r.minY, q.y);
      r.maxY = Math.max(r.maxY, q.y);
    }
  return r;
}

/** The outward push of each SIDE grip of a stage's box: past whatever stands out on that side. */
function stageGripOutset(stage: NonNullable<Placement["stage"]>, size: { widthMm: number; depthMm: number }): (sx: number, sy: number) => number {
  const r = edgeItemReach(stage);
  const halfW = size.widthMm / 2;
  const halfD = size.depthMm / 2;
  return (sx, sy) => Math.max(0, sx > 0 ? r.maxX - halfW : sx < 0 ? -r.minX - halfW : sy > 0 ? r.maxY - halfD : -r.minY - halfD);
}

function ResizeHandles({
  centre,
  rotation,
  size,
  axes,
  clamp,
  outset,
  ctx,
  onResize,
  onEnd,
}: {
  centre: Point;
  rotation: number;
  size: { widthMm: number; depthMm: number };
  /** `corners`: no side grips, the corners alone. */
  axes: { width: boolean; depth: boolean; uniform: boolean; corners?: boolean };
  /** `magnetMm`: how far a length is pulled to one the item is built in (a stage's decks). */
  clamp: (size: { widthMm: number; depthMm: number }, magnetMm?: number) => { widthMm: number; depthMm: number };
  /** How much further out a SIDE grip is drawn (mm) — a stage's grip stands past the flight or
   *  banquette on that side rather than on it. The gesture takes it off again, so a press never
   *  jumps the edge. Corners stay at the corners. */
  outset?: (sx: number, sy: number) => number;
  ctx: CanvasLayerContext;
  onResize: (size: { widthMm: number; depthMm: number }, centre: Point) => void;
  onEnd: () => void;
}) {
  const halfW = size.widthMm / 2;
  const halfD = size.depthMm / 2;
  // Past an item, and a grip's own radius clear of it.
  const pushOf = (sx: number, sy: number) => {
    if (!outset || (sx !== 0 && sy !== 0)) return 0;
    const o = outset(sx, sy);
    return o > 0 ? o + ctx.mm(10) : 0;
  };
  const grips: [number, number][] = [
    ...(axes.width && !axes.corners ? ([[-1, 0], [1, 0]] as [number, number][]) : []),
    ...(axes.depth && !axes.corners ? ([[0, -1], [0, 1]] as [number, number][]) : []),
    ...(axes.width && axes.depth ? (CORNERS.map(([a, b]) => [a, b]) as [number, number][]) : []),
  ];
  const s = ctx.mm(5);
  return (
    <g>
      {grips.map(([sx, sy]) => {
        const push = pushOf(sx, sy);
        const at = fromLocalFrame({ x: sx * (halfW + push), y: sy * (halfD + push) }, centre, rotation);
        const corner = sx !== 0 && sy !== 0;
        return (
          <rect
            key={`${sx},${sy}`}
            x={at.x - s}
            y={at.y - s}
            width={s * 2}
            height={s * 2}
            rx={corner ? 0 : s}
            transform={rotation ? `rotate(${rotation} ${at.x} ${at.y})` : undefined}
            fill="var(--color-canvas)"
            stroke="var(--color-accent)"
            strokeWidth={2.5}
            vectorEffect="non-scaling-stroke"
            className={(corner ? (sx === sy ? "cursor-nwse-resize" : "cursor-nesw-resize") : sx !== 0 ? "cursor-ew-resize" : "cursor-ns-resize") + " touch-none focus:outline-none"}
            role="button"
            tabIndex={0}
            aria-label={`${sx !== 0 && sy === 0 ? "רוחב" : sx === 0 ? "עומק" : "פינה"} - גרירה לשינוי הגודל`}
            onPointerDown={(e) => {
              e.stopPropagation();
              // The item's frame as the gesture began: the opposite edge is held where it WAS, so a
              // centre moving under the pointer frame by frame cannot walk the fixed edge along.
              const from = { centre, rotation, size, halfW, halfD };
              startPointerGesture(e, {
                onMove: (ev) => {
                  const local = toLocalFrame(ctx.clientToMm(ev.clientX, ev.clientY), from.centre, from.rotation);
                  // The edge (or corner) opposite the grip, held still.
                  const fixed = { x: -sx * from.halfW, y: -sy * from.halfD };
                  const raw = {
                    widthMm: sx !== 0 ? Math.abs(local.x - fixed.x) - push : from.size.widthMm,
                    depthMm: sy !== 0 ? Math.abs(local.y - fixed.y) - push : from.size.depthMm,
                  };
                  const next = clamp(raw, ev.altKey ? 0 : ctx.mm(8));
                  // A round shape grows about the axis it was not pulled on — its depth follows its
                  // width, and there is no edge on that side to hold still.
                  const centreLocal = {
                    x: sx !== 0 ? fixed.x + (sx * next.widthMm) / 2 : 0,
                    y: sy !== 0 ? fixed.y + (sy * next.depthMm) / 2 : 0,
                  };
                  const c = fromLocalFrame(centreLocal, from.centre, from.rotation);
                  onResize(next, { x: Math.round(c.x), y: Math.round(c.y) });
                },
                onEnd: () => onEnd(),
              });
            }}
            onClick={(e) => e.stopPropagation()}
          />
        );
      })}
    </g>
  );
}

/** A CURTAIN (a wall-landing row that is not the rod itself, an LED strip or a ceiling cloth). */
function isCurtainRow(product: Product): boolean {
  return !isRodRow(product) && !isLedStrip(product) && !isCeilingClothCategory(product.category);
}

/** Where a curtain let go at `at` hangs — what the armed ghost draws and what a drag off the rail
 *  lights (QA CR-2): a bare rod it is over, the nearer of the wall and the side in reach, else a rod
 *  of its own. lib/studio/rail.ts curtainDrop is the one rule; the studio's dropProduct reads it too.
 *  `structure` is the venue as drawn, `arranged` as this event has arranged it. */
function curtainDropAt(product: Product, at: Point, doc: DesignDocumentContent, structure: VenueStructure, arranged: VenueStructure): CurtainDrop | null {
  const near = nearestWall(structure, at);
  const side = nearestSideRail(sideCandidates(arranged.features, doc, (v) => resolve(v)?.product), at);
  const rails = CATEGORY_BY_ID[product.category]?.rails;
  return curtainDrop({ p: at, wall: near, side, rod: nearestBareRod(doc.placements, (v) => isRodRow(resolve(v)?.product), at), takes: (t) => !rails || rails.includes(t), rodHeightMm: 0 });
}

/** A standalone banquette's sofa runs, held by a dashed outline: a press slides the run along the
 *  banquette (BenchSide.offsetMm), held on it by the layout; a press anywhere else on the banquette
 *  still moves the banquette (§2.1). Drawn in the banquette's own frame, as PlacementNode draws it. */
function BenchSofaHandles({
  p,
  lay,
  ctx,
  onMove,
  onEnd,
}: {
  p: Placement;
  lay: BenchLayout;
  ctx: CanvasLayerContext;
  onMove: (side: "back" | "front", offsetMm: number) => void;
  onEnd: () => void;
}) {
  const r = ((p.rotation || 0) * Math.PI) / 180;
  const flip = p.mirrored ? -1 : 1;
  /** A pointer as mm along the banquette, from its middle. */
  const alongOf = (clientX: number, clientY: number) => {
    const w = ctx.clientToMm(clientX, clientY);
    return flip * ((w.x - p.position.x) * Math.cos(r) + (w.y - p.position.y) * Math.sin(r));
  };
  const half = lay.depthMm / 2;
  return (
    <g transform={`translate(${p.position.x} ${p.position.y})${p.rotation ? ` rotate(${p.rotation})` : ""}${p.mirrored ? ` ${MIRROR_TRANSFORM}` : ""}`}>
      {(["back", "front"] as const).map((key) => {
        const sd = lay[key];
        if (sd.kind !== "sofa" || sd.seats <= 0) return null;
        const run = sd.widthMm ?? lay.widthMm;
        const c = sd.offsetMm ?? 0;
        const sign = key === "back" ? -1 : 1;
        const y0 = sign * half;
        const y1 = sign * (half - (sd.depthMm ?? half));
        return (
          <rect
            key={key}
            x={c - run / 2}
            y={Math.min(y0, y1)}
            width={run}
            height={Math.abs(y1 - y0)}
            fill="transparent"
            stroke="var(--color-accent)"
            strokeWidth={1.5}
            strokeDasharray="5 3"
            vectorEffect="non-scaling-stroke"
            className="cursor-ew-resize touch-none"
            aria-label="ספה - גרירה לאורך הבנקט"
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              const s0 = alongOf(e.clientX, e.clientY);
              const at0 = { x: e.clientX, y: e.clientY };
              let moved = false;
              startPointerGesture(e, {
                onMove: (m) => {
                  if (!moved && Math.hypot(m.clientX - at0.x, m.clientY - at0.y) < 4) return;
                  moved = true;
                  onMove(key, Math.round((c + alongOf(m.clientX, m.clientY) - s0) / 10) * 10);
                },
                onEnd: () => {
                  if (moved) onEnd();
                },
              });
            }}
            onClick={(e) => e.stopPropagation()}
          />
        );
      })}
    </g>
  );
}

/** The plan while a catalog item is armed on the rail. A pane over everything, like the template
 *  ghost's and the tape's, because a click here means "put one HERE" whatever it lands on — a
 *  centrepiece is placed by clicking the very table that would otherwise take the click and select
 *  itself.
 *
 *  What follows the pointer says what the click will do, by where the item goes:
 *    - on a table (cloths, centrepieces, candlesticks): the table under the pointer is ringed and the
 *      item drawn at its centre; over bare floor, a faint copy at the pointer — the click will say
 *      it needs a table, and stay armed.
 *    - on a wall (drapes): the wall it will hang on, lit.
 *    - anywhere else: the item itself at true scale, snapped exactly as a drop is, so what is shown
 *      is where it lands. */
function ArmedPane({
  product,
  size,
  ctx,
  at,
  onAt,
  doc,
  structure,
  snapOptions,
  clear,
  onPlace,
  onDisarm,
  dressingTableIds,
}: {
  product: Product;
  /** Lands at this size, not the catalog's (a block of chairs in rows). */
  size?: { widthMm: number; depthMm: number };
  ctx: CanvasLayerContext;
  at: Point | null;
  onAt: (p: Point | null) => void;
  doc: DesignDocumentContent;
  structure: VenueStructure;
  snapOptions: (item: CarriedItem) => Parameters<CanvasLayerContext["snap"]>[1];
  clear: (p: Point, item: CarriedItem) => Point;
  onPlace: (at: Point, keep: boolean) => void;
  onDisarm?: () => void;
  /** The tables being dressed, if any (a grouped one's whole block) — they take items where they
   *  are put. */
  dressingTableIds?: ReadonlySet<string>;
}) {
  const item = size ? { ...carriedOf(product), ...size } : carriedOf(product);
  // Table and wall items are hit-tested on the raw point (which table, which wall); pulling that
  // point toward an alignment line could carry it off the table the pointer is plainly over. The
  // same reading the rail's drop makes (CarriedItem.landing).
  const onWall = item.landing === "wall";
  const onTable = item.landing === "table";
  const free = item.landing === "free";
  const landing = (e: React.PointerEvent | React.MouseEvent): Point => {
    const raw = ctx.clientToMm(e.clientX, e.clientY);
    const p = free ? clear(ctx.snap(raw, snapOptions(item)), item) : raw;
    return { x: Math.round(p.x), y: Math.round(p.y) };
  };

  const footprint: Footprint = size ? { kind: "rect", ...size } : resolveFootprint(product);
  const table = onTable && at ? tableUnder(doc.tables, at) : undefined;
  // THE ROD ITSELF (the built-in מוט וילון) lands as a rod through the pointer; a CURTAIN goes where
  // the studio's dropProduct will put it (lib/studio/rail.ts curtainDrop — the one rule both read): a
  // bare rod it is over, the nearer of the wall and the side in reach, else a rod of its own.
  const rodRow = onWall && isRodRow(product);
  const curtainLike = onWall && isCurtainRow(product);
  const near = onWall && at && !rodRow ? nearestWall(structure, at) : null;
  // …or the side of a tall thing, when that is nearer — where the drop will hang it (lib/studio/rail.ts,
  // the studio's dropProduct reads the same two).
  const arrangedNow = onWall && at && !rodRow ? arrangedStructure(structure, doc) : null;
  // A strip runs along any side with height (a 40cm deck's edge); a curtain needs a tall one.
  const sidesOf = isLedStrip(product) ? ledSideCandidates : sideCandidates;
  const side = arrangedNow && at ? nearestSideRail(sidesOf(arrangedNow.features, doc, (v) => resolve(v)?.product), at) : null;
  const drop = curtainLike && at && arrangedNow ? curtainDropAt(product, at, doc, structure, arrangedNow) : null;
  const dropRail = drop?.kind === "rail" ? drop.rail : null;
  const sideRail = curtainLike ? (dropRail?.type === "side" ? dropRail : null) : side && (!near || side.distanceMm < near.distanceMm) ? side.rail : null;
  const sideLine = sideRail && arrangedNow ? railLines(sideRail, sketchRailContext(doc, structure, arrangedNow, (v) => resolve(v)?.product))[0] : undefined;
  const wall = curtainLike ? (dropRail?.type === "wall" ? wallTrack(structure, dropRail.wallId) : null) : near && !sideLine ? wallTrack(structure, near.wallId) : null;
  // The rod that will be laid (dashed) — or the bare rod the curtain will be hung on (lit).
  const adopted = drop?.kind === "adopt" ? doc.placements.find((q) => q.id === drop.placementId)?.rail : undefined;
  const newRod = rodRow && at ? rodAt(at, rodDropLength(product.dimensions.widthMm), 0).points : dropRail?.type === "rod" ? dropRail.points : null;
  const litRod = adopted?.type === "rod" ? rodPath(adopted) : null;
  const ghost = (p: Point, faint = false) => (
    <g className="pointer-events-none" transform={`translate(${p.x} ${p.y})`} opacity={faint ? 0.45 : 1}>
      {/* A composite lands as its parts, about this point: they are what follows the pointer. */}
      {product.composition && (
        <g opacity={0.8}>
          <CompositionPieces composition={product.composition} />
        </g>
      )}
      <FootprintShape
        footprint={footprint}
        overhead={product.layer === "ceiling"}
        fill="var(--color-accent)"
        fillOpacity={0.14}
        stroke="var(--color-accent)"
        strokeWidth={2}
        strokeDasharray="6 4"
        vectorEffect="non-scaling-stroke"
      />
    </g>
  );

  return (
    <g>
      <rect
        x={-1e7}
        y={-1e7}
        width={2e7}
        height={2e7}
        fill="transparent"
        className="cursor-copy"
        // The left button is a placement and nothing else (no marquee starts under it). The middle
        // button still reaches the canvas, so the view can be panned mid-run without letting go.
        onPointerDown={(e) => {
          if (e.button === 0) e.stopPropagation();
        }}
        onPointerMove={(e) => onAt(landing(e))}
        onPointerLeave={() => {
          onAt(null);
          ctx.endSnap();
        }}
        onClick={(e) => {
          e.stopPropagation();
          onPlace(landing(e), e.shiftKey);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          ctx.endSnap();
          onDisarm?.();
        }}
      />
      {at && onTable && table && (
        <>
          <g
            className="pointer-events-none"
            transform={`translate(${table.position.x} ${table.position.y})${table.rotation ? ` rotate(${table.rotation})` : ""}${table.mirrored ? ` ${MIRROR_TRANSFORM}` : ""}`}
          >
            <FootprintShape
              footprint={tableFootprint(table)}
              fill="none"
              stroke="var(--color-accent)"
              strokeWidth={3}
              vectorEffect="non-scaling-stroke"
            />
          </g>
          {/* A table dressed by hand takes the item where it is let go (the studio's dropProduct); one
              laid out automatically finds it a place, so the ghost waits at its centre. */}
          {ghost(table.arranged || dressingTableIds?.has(table.id) ? at : table.position)}
        </>
      )}
      {at && onTable && !table && ghost(at, true)}
      {at && onWall && sideLine && (
        <polyline
          className="pointer-events-none"
          points={sideLine.path.map((q) => `${q.x},${q.y}`).join(" ")}
          fill="none"
          stroke="var(--color-accent)"
          strokeOpacity={0.55}
          strokeWidth={10}
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      )}
      {at && onWall && wall && (
        <polyline
          className="pointer-events-none"
          points={wall.path(0, 1).map((q) => `${q.x},${q.y}`).join(" ")}
          fill="none"
          stroke="var(--color-accent)"
          strokeOpacity={0.55}
          strokeWidth={10}
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      )}
      {at && onWall && (newRod || litRod) && (
        <polyline
          className="pointer-events-none"
          points={(litRod ?? newRod ?? []).map((q) => `${q.x},${q.y}`).join(" ")}
          fill="none"
          stroke="var(--color-accent)"
          strokeOpacity={litRod ? 0.55 : 0.9}
          strokeWidth={litRod ? 10 : 3}
          strokeDasharray={litRod ? undefined : "6 4"}
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      )}
      {at && (free || item.landing === "hang") && ghost(at)}
    </g>
  );
}

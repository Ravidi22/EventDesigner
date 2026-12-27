// What stands on what. Nothing in the document stores an elevation: a table carried onto a stage
// is drawn above it on the plan by the floor stack (lib/design-document/stacking.ts), which is
// PAINT order, and the crew knows what that means. In 3D a table on a stage has to stand on the
// deck, so the height is read off geometry: a thing MOST of whose footprint lies on a platform
// stands on that platform's top (a raised level's, when on the level too); on a rug it stands a
// rug's thickness higher; perched on a banquette (Placement.perch) it stands on the banquette's
// top. Spec §3.8.
//
// "Most of its footprint", not "its centre" (Ravid, 2026-10-24: "object placed on top of stage
// should look above"): plan A's round podium stands in the mouth of a stage's curved front with its
// centre a hand inside the outline, and stood on the deck it floated 40cm over the dance floor.
// The platforms are every stage (the sketch's and the venue's, with their levels), a stage piece
// or a low wide item set down loose (a deck, a podium — `platformRow`), and the venue's own low
// built platforms (a מבנה 30–150cm high, the rule `takesEdgeItems` reads a platform by). A loose
// platform stands on whatever is under IT, so a podium on a stage tops out above the deck.
//
// A RUG is the one thing read by the plan's PAINT order (EVE-124, 2026-12-16: "a rug cannot go
// under a stage, and sometimes it needs to"). A rug may run under a stage, so a rug lies on a
// sketch stage or a loose platform only when the plan paints it ABOVE that one in the floor stack —
// brought to the front, or laid on the stage (`Placement.cover`) — and otherwise lies on the floor
// beneath it, the stage standing over it. The venue's own stages and platforms are painted under
// every placement, so a rug over one lies on it. A thing on a stage over a rug that runs under the
// stage stands on the deck, never a rug's thickness above it: the rug counts only at its own level.
//
// Keep this the ONE reader of "how high is the floor here" — tables, free items and chair rings
// all ask it, a rug asks `rugBase`, and a perched item asks `perchOf`.
import type { Point } from "@/lib/studio/hall";
import type { Product } from "@/lib/catalog/types";
import { placementFootprint } from "@/components/footprint-shape";
import { footprintPolygons } from "@/lib/studio/proximity";
import { featureFootprint } from "@/lib/venues/structure";
import type { DesignDocumentContent, Placement, StageBuild } from "@/lib/design-document/types";
import { benchInRoom, edgeItemShape, stageHeight, toRoom, type StagePlacement } from "@/lib/design-document/stage";
import { BENCH_TOP_MM } from "@/lib/design-document/bench";
import { featureStage, type VenueStructure } from "@/lib/venues/structure";
import { pointInPolygon } from "@/lib/venues/faces";
import { deckOf, resolve } from "@/lib/studio/catalog-resolver";
import { catalogBox } from "@/lib/studio/footprint";
import { rugPolygon, rugShapeOf } from "@/lib/studio/rug-shape";
import { carpetFootprint, carpetPolygon, carpetShape } from "@/lib/studio/cover";
import { turn } from "./frame";
import { isRailed } from "@/lib/studio/rail";
import { floorStack, type StackKind } from "@/lib/design-document/stacking";
import { placedHeightMm } from "@/lib/design-document/placed-size";

/** A rug is this much higher than the floor it lies on. */
export const RUG_MM = 12;
/** A thing stands on a platform when at least this share of its footprint is on it. */
export const ON_SHARE = 0.5;
/** A loose item is a platform to stand things on when it is this low and this wide both ways (a
 *  podium, a riser) — or a stage piece of any size. The venue's own built platforms follow
 *  lib/venues/stage-edges.ts `takesEdgeItems`: 30–150cm high, 1.2m across both ways. */
const PLATFORM_MAX_MM = 1200;
const PLATFORM_MIN_SIDE_MM = 800;
const VENUE_PLATFORM = { minH: 300, maxH: 1500, minSide: 1200 } as const;

interface Platform {
  id: string;
  /** The placement this platform IS — a sketch stage (and its levels), a loose podium — which the
   *  floor stack orders a rug against. Absent for the venue's own, which every rug lies on. */
  owner?: string;
  outline: Point[];
  topMm: number;
}

/** A rug or a dance floor where it lies: its outline in the room and its underside. */
interface Rug {
  outline: Point[];
  box: Box;
  baseMm: number;
}

/** Two floors this close are one level — a rug lies at the level of the platform under it. */
const LEVEL_MM = 1;

/** Where a perched item stands: its room point along the banquette and the banquette's top. */
export interface Perch {
  at: Point;
  zMm: number;
  /** The banquette's direction on the plan, for the item's facing. */
  angleDeg: number;
}

export interface Elevation {
  /** The height of the floor under a point in the room: a stage's top, a level's, a rug's, else 0. */
  floorZ(p: Point): number;
  /** The floor under a FOOTPRINT (its outlines in the room): the highest platform that holds at
   *  least ON_SHARE of it, a rug's thickness more on a rug lying at that level — never the thing's
   *  own top (`selfId`). */
  floorUnder(outlines: readonly Point[][], selfId?: string): number;
  /** The floor a rug or dance floor of this sketch lies on — its underside; undefined for anything
   *  else. Under a stage the plan paints over it, that is the floor beneath the stage. */
  rugBase(id: string): number | undefined;
  /** The items perched on banquettes, spread along each as the canvas spreads them
   *  (canvas-stage.tsx perchedSpots); null for a perch whose banquette is gone. */
  perchOf(p: Placement): Perch | null;
  platforms: Platform[];
}

function stagePlatforms(id: string, p: StagePlacement, stage: StageBuild): Platform[] {
  const top = stageHeight(stage, deckOf);
  const out: Platform[] = [{ id, outline: stage.outline.map((q) => toRoom(p, q)), topMm: top }];
  for (const level of stage.levels ?? []) {
    out.push({ id: `${id}:${level.id}`, outline: level.outline.map((q) => toRoom(p, q)), topMm: level.heightMm });
  }
  return out;
}

/** A loose item that is something to stand on: a stage piece or a deck set down whole, or a low
 *  wide thing — a podium, a riser. Its height is its row's, or the copy's own (`heightMm`, EVE-177). */
export function platformRow(product: Product | undefined, heightMm?: number): boolean {
  if (!product) return false;
  const h = heightMm ?? product.dimensions.heightMm ?? 0;
  if (product.category === "stages" || product.category === "stage-decks") return h > 0;
  if (product.category !== "other") return false;
  const box = catalogBox(product);
  return h > 0 && h <= PLATFORM_MAX_MM && Math.min(box.widthMm, box.depthMm) >= PLATFORM_MIN_SIDE_MM;
}

interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function boxOf(points: readonly Point[]): Box {
  const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const p of points) {
    if (p.x < b.minX) b.minX = p.x;
    if (p.x > b.maxX) b.maxX = p.x;
    if (p.y < b.minY) b.minY = p.y;
    if (p.y > b.maxY) b.maxY = p.y;
  }
  return b;
}

/** Whether two boxes come within BOX_SLACK_MM of each other. The slack is wider than any rounding
 *  in pointInPolygon's crossing, so a "no" here is a "no" there for every point of `a`. */
const BOX_SLACK_MM = 1;
function meetsBox(a: Box, b: Box): boolean {
  return a.minX <= b.maxX + BOX_SLACK_MM && b.minX <= a.maxX + BOX_SLACK_MM && a.minY <= b.maxY + BOX_SLACK_MM && b.minY <= a.maxY + BOX_SLACK_MM;
}

const platformBoxes = new WeakMap<Platform, Box>();
function platformBox(s: Platform): Box {
  let b = platformBoxes.get(s);
  if (!b) {
    b = boxOf(s.outline);
    platformBoxes.set(s, b);
  }
  return b;
}

/** Points spread over a footprint (its outlines in the room): a grid inside it and its first
 *  outline's middle — what "how much of it is on that platform" is counted over. */
function samplesOf(outlines: readonly Point[][]): Point[] {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const o of outlines)
    for (const p of o) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
  if (!Number.isFinite(minX)) return [];
  const out: Point[] = [];
  const N = 6;
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const p = { x: minX + ((i + 0.5) / N) * (maxX - minX), y: minY + ((j + 0.5) / N) * (maxY - minY) };
      if (outlines.some((o) => pointInPolygon(p, o as Point[]))) out.push(p);
    }
  if (!out.length) out.push({ x: (minX + maxX) / 2, y: (minY + maxY) / 2 });
  return out;
}

/** A rug's outline where it lies in the room — mirrored when the rug is, as the room and the plan
 *  draw it (EVE-184): a chair on a mirrored rug's bowed side stands on it. */
function rugOutline(p: Placement): Point[] | null {
  const product = resolve(p.variantId)?.product;
  // A dance floor lies as a rug does, one rug's thickness high (lib/scene/dance-floor.ts).
  if (!product || (product.category !== "rugs" && product.category !== "dance-floors")) return null;
  const m = p.mirrored ? -1 : 1;
  const place = (c: Point): Point => {
    const t = turn({ x: m * c.x, y: c.y }, p.rotation ?? 0);
    return { x: p.position.x + t.x, y: p.position.y + t.y };
  };
  // A carpet laid to an outline (over a stage, a lawn — lib/studio/cover.ts): that outline.
  const carpet = carpetShape(p);
  if (carpet) return carpetPolygon(carpet).map(place);
  const { widthMm, depthMm } = p.sizeMm ?? catalogBox(product);
  // The four corners, or — with curved sides — the outline flattened (lib/studio/rug-shape.ts).
  return rugPolygon(widthMm, depthMm, rugShapeOf(p)).map(place);
}

/** Which kind of floor thing a placement is for the floor stack — the classifier the printed map
 *  uses (placement-map.tsx): what stands loose on the floor, a rug by its stretch row. */
function floorKind(p: Placement): StackKind | undefined {
  if (p.tableId || p.layer !== "floor" || p.perch || isRailed(p)) return undefined;
  return resolve(p.variantId)?.sizing === "stretch" ? "carpet" : "item";
}

export function elevationOf(doc: DesignDocumentContent, structure: VenueStructure): Elevation {
  const platforms: Platform[] = [];
  const stages = new Map<string, StagePlacement>();
  for (const p of doc.placements) {
    if (!p.stage) continue;
    stages.set(p.id, p as StagePlacement);
    for (const s of stagePlatforms(p.id, p as StagePlacement, p.stage)) platforms.push({ ...s, owner: p.id });
  }
  for (const f of structure.features) {
    if (f.kind !== "stage") continue;
    const stage = featureStage(f);
    const frame: StagePlacement = {
      id: f.id,
      variantId: "",
      layer: "floor",
      quantity: 1,
      position: { x: f.x, y: f.y },
      rotation: f.rotationDeg ?? 0,
      scale: 1,
      stage,
    } satisfies Placement & { stage: StageBuild };
    platforms.push(...stagePlatforms(`feature:${f.id}`, frame, stage));
  }
  // The venue's own low built platforms — a raised terrace, a dais built in.
  for (const f of structure.features) {
    if (f.kind !== "structure" && f.kind !== "other") continue;
    const h = f.heightMm || 0;
    if (h < VENUE_PLATFORM.minH || h > VENUE_PLATFORM.maxH || Math.min(f.widthMm, f.depthMm) < VENUE_PLATFORM.minSide) continue;
    for (const outline of footprintPolygons(featureFootprint(f), { x: f.x, y: f.y }, f.rotationDeg ?? 0)) platforms.push({ id: `feature:${f.id}`, outline, topMm: h });
  }

  const shareOn = (samples: readonly Point[], outline: Point[]) => samples.filter((q) => pointInPolygon(q, outline)).length / samples.length;
  // Rugs in the order the plan paints them, back to front — so a rug on a dance floor comes after
  // it, and one pass climbs the pile (`onRugs`).
  const rugs: Rug[] = [];
  const rugBases = new Map<string, number>();
  /** The top of the pile of rugs at level `z` that `holds`: a rug counts only where it lies AT that
   *  level — a rug running under a stage never lifts what stands on the deck above it. */
  const onRugs = (z: number, holds: (r: Rug) => boolean): number => {
    for (const r of rugs) if (Math.abs(r.baseMm - z) <= LEVEL_MM && holds(r)) z = r.baseMm + RUG_MM;
    return z;
  };
  // A footprint whose samples all lie clear of an outline's box is on none of it — pointInPolygon
  // says "out" for every point past the box — so the box is asked first and the polygon only near
  // it. A hall's every chair and table asked every platform point by point (2026-12-11, EVE-116).
  /** The floor under a footprint's samples, over the platforms `takes` allows. */
  const floorOver = (samples: readonly Point[], takes: (s: Platform) => boolean): number => {
    const near = boxOf(samples);
    let z = 0;
    for (const s of platforms) if (s.topMm > z && takes(s) && meetsBox(near, platformBox(s)) && shareOn(samples, s.outline) >= ON_SHARE) z = s.topMm;
    return onRugs(z, (r) => meetsBox(near, r.box) && shareOn(samples, r.outline) >= ON_SHARE);
  };
  /** The floor under one point, over the platforms `takes` allows. A level lies inside its stage,
   *  so the HIGHEST platform containing the point wins. */
  const floorAt = (p: Point, takes: (s: Platform) => boolean): number => {
    const at = { minX: p.x, minY: p.y, maxX: p.x, maxY: p.y };
    let z = 0;
    for (const s of platforms) if (s.topMm > z && takes(s) && meetsBox(at, platformBox(s)) && pointInPolygon(p, s.outline)) z = s.topMm;
    return onRugs(z, (r) => meetsBox(at, r.box) && pointInPolygon(p, r.outline));
  };
  const any = () => true;

  // The rugs and the loose platforms (a podium, a riser) are settled in the plan's paint order. A
  // rug lies on what the plan paints it OVER — the venue's own, a stage or a podium it is in front
  // of, the stage it is laid on, a rug below it — never on a stage painted over it (EVE-124). A loose
  // platform stands on whatever is under it, as anything not a rug does.
  const stack = floorStack(doc, floorKind);
  const rank = new Map(stack.map((e, i) => [`${e.ref.kind}:${e.ref.id}`, i]));
  const byId = new Map(doc.placements.map((p) => [p.id, p]));
  for (const e of stack) {
    const p = e.ref.kind === "placement" ? byId.get(e.ref.id) : undefined;
    if (!p || p.stage) continue;
    const outline = rugOutline(p);
    if (outline) {
      const mine = rank.get(`placement:${p.id}`)!;
      const laidOn = p.cover?.stageId;
      const takes = (s: Platform) => !s.owner || s.owner === laidOn || (rank.get(`placement:${s.owner}`) ?? Infinity) < mine;
      // A carpet laid to an outline (over a stage, a lawn — lib/studio/cover.ts) is read by its whole
      // footprint, as anything standing on a platform is: its middle may be over a hole, or in a
      // ring's hollow. A loose rug by its centre.
      const carpet = carpetShape(p);
      const base = carpet ? floorOver(samplesOf(footprintPolygons(carpetFootprint(carpet), p.position, p.rotation ?? 0)), takes) : floorAt(p.position, takes);
      rugBases.set(p.id, base);
      rugs.push({ outline, box: boxOf(outline), baseMm: base });
      continue;
    }
    const product = resolve(p.variantId)?.product;
    const height = placedHeightMm(p, product);
    if (!platformRow(product, height)) continue;
    // A loose platform stands on what is under it (a podium on a stage).
    const outlines = footprintPolygons(placementFootprint(p), p.position, p.rotation ?? 0, !!p.mirrored, p.scale || 1);
    const samples = samplesOf(outlines);
    const base = samples.length ? floorOver(samples, (s) => s.id !== p.id) : 0;
    for (const o of outlines) platforms.push({ id: p.id, owner: p.id, outline: o, topMm: base + height });
  }

  const floorUnder = (outlines: readonly Point[][], selfId?: string): number => {
    const samples = samplesOf(outlines);
    if (!samples.length) return 0;
    return floorOver(samples, selfId === undefined ? any : (s) => s.id !== selfId);
  };

  // The items on one banquette spread evenly along it, in the order they were put there — the
  // canvas's rule (perchedSpots), so the room and the plan agree about which end a vase is at.
  const perchedByBench = new Map<string, Placement[]>();
  for (const p of doc.placements) {
    if (!p.perch) continue;
    const k = `${p.perch.stageId}|${p.perch.itemId}`;
    perchedByBench.set(k, [...(perchedByBench.get(k) ?? []), p]);
  }
  const perches = new Map<string, Perch>();
  for (const [k, list] of perchedByBench) {
    const [stageId, itemId] = k.split("|");
    const stage = stages.get(stageId);
    const bench = stage ? benchInRoom(stage, itemId, deckOf) : null;
    if (!stage || !bench) continue;
    const item = stage.stage.stairs?.find((x) => x.id === itemId);
    const shape = item ? edgeItemShape(stage.stage, item, deckOf) : null;
    // An outer banquette's top is BENCH_TOP_MM above the deck its chairs stand on; the shape
    // carries the real figure when the designer set one (lib/design-document/bench.ts).
    const zMm = stageHeight(stage.stage, deckOf) + (shape?.heightMm ?? BENCH_TOP_MM);
    list.forEach((p, i) => perches.set(p.id, { at: bench.along((i + 0.5) / list.length - 0.5), zMm, angleDeg: bench.angle }));
  }

  return {
    platforms,
    floorUnder,
    rugBase: (id) => rugBases.get(id),
    // A rug lying at the platform's level adds its thickness to it.
    floorZ: (p) => floorAt(p, any),
    perchOf(p) {
      return perches.get(p.id) ?? null;
    },
  };
}

// WHAT ONE EDIT OF THE SKETCH COMES TO, as the reducer's actions: a table swapped for another, a block
// turned, one table's design worn by others. PLAIN: a document in, `Action[]` out, no React and no
// screen state. The studio's bar and menus (./studio-screen.tsx) and the tools an AI app has
// (lib/mcp/tools-tables.ts, tools-items.ts, tools-dressing.ts, tools-fixtures.ts — EVE-224) call the
// SAME functions, so an edit asked for in words lands as the one made by hand. What an edit SAYS (the
// hint) and what it leaves selected stay with the caller.
//
// It reads the catalog through the synchronous resolver, like ./dressing-units.ts and ./hang-targets.ts:
// on the server a caller runs it inside `inCatalog` (lib/mcp/catalog-scope.ts).
import type { Action, RetypedTable } from "@/lib/design-document/actions";
import type { ChairRows, DesignDocumentContent, DesignTable, Placement, Point } from "@/lib/design-document/types";
import type { Product } from "@/lib/catalog/types";
import type { VenueStructure } from "@/lib/venues/structure";
import { CATEGORY_BY_ID, anchorOf } from "@/lib/catalog/categories";
import { isAreaMix } from "@/lib/catalog/area-mix";
import { isVessel, vesselOf } from "@/lib/catalog/vessel";
import { carryChair, defaultChair, patternChair } from "@/lib/catalog/chairs";
import { benchOf, defaultVariantId, lies, resolve, shadesOf } from "@/lib/studio/catalog-resolver";
import { catalogBox, footprintBounds, sizedFootprint } from "@/lib/studio/footprint";
import { fromLocalFrame, toLocalFrame } from "@/lib/studio/geometry";
import { hungCopy, type OverFrame } from "@/lib/studio/hang-over";
import { BENCH_TABLE_DEPTH_MM } from "@/lib/design-document/bench";
import { blockTableBox } from "@/lib/design-document/block";
import { chairRowsLayout, chairRowsMove } from "@/lib/design-document/chair-rows";
import { placedComposite } from "@/lib/design-document/composites";
import { arrangedFeature, arrangedStructure } from "@/lib/design-document/features";
import { refitBlock, spreadSeats, tableNumber, type GroupRef, type Renumbering } from "@/lib/design-document/groups";
import { mirrorFlips, type MirrorAxis, type MirrorSubject } from "@/lib/design-document/mirror";
import { clampToTable, fromTableFrame, toTableFrame, type TableBox } from "@/lib/design-document/dressing";
import { carrySetting, cleanSetting, unitSetting } from "@/lib/design-document/place-setting";
import { tableHeightEdit } from "@/lib/design-document/placed-size";
import { floorStack, isStackable, restackTo, type StackBox, type StackEntry, type StackKind } from "@/lib/design-document/stacking";
import type { Clip } from "@/lib/studio/clipboard";
import { chipBox, dressBlockOf, dressingSpots, tableBlock, tableBox, tableFootprint, tableUnder, type DressingSpot } from "@/components/footprint-shape";
import { carriedDressing, isBlock, landOn, memberAt, unitOf, type DressUnit } from "./dressing-units";
import { hangPointOf } from "./hang-targets";
import { itemGeometry, type ItemGeometry } from "./plan-geometry";

/** A table, an item or one of the venue's own fixtures. */
export interface MoveRef {
  kind: "table" | "placement" | "feature";
  id: string;
}

// ── tables ──────────────────────────────────────────────────────────────────────────────────────

/** What a table takes from its catalog row — on drop, and again when it is swapped for another. */
export function tableFields(product: Product): RetypedTable {
  const d = product.dimensions;
  const seats = Number(product.categoryFields?.seats);
  return {
    type: product.name,
    variantId: defaultVariantId(product),
    ...(d.diameterMm ? { diameterMm: d.diameterMm } : { widthMm: d.widthMm ?? 0, depthMm: d.depthMm ?? 0 }),
    ...(seats > 0 ? { seats } : {}),
  };
}

/** Tables to another row. A block swapped whole is re-closed about its middle (refitBlock), so a run
 *  of tables pushed end to end stays end to end at the new length; anything else keeps its centre. */
export function retypeActions(doc: DesignDocumentContent, ids: readonly string[], product: Product): Action[] {
  const fields = tableFields(product);
  const to = footprintBounds(sizedFootprint(product));
  const tables = doc.tables.filter((t) => ids.includes(t.id));
  const blocks = new Map<string, DesignTable[]>();
  for (const t of tables) if (t.groupId) blocks.set(t.groupId, [...(blocks.get(t.groupId) ?? []), t]);
  const at = new Map<string, Point>();
  for (const [groupId, members] of blocks) {
    // Half a block swapped has no one scale to re-close it by — its tables keep their centres.
    if (doc.tables.filter((t) => t.groupId === groupId).length !== members.length) continue;
    const fit = refitBlock(members.map((t) => ({ id: t.id, position: t.position, rotation: t.rotation, from: footprintBounds(tableFootprint(t)), to })));
    fit?.forEach((position, id) => at.set(id, position));
  }
  return tables.map((t) => ({ type: "retypeTable" as const, id: t.id, table: fields, ...(at.has(t.id) ? { position: at.get(t.id) } : {}) }));
}

/** A number of seats over these tables. A BLOCK is one table here, as it is everywhere else: the
 *  number is spread over its members (spreadSeats), never written onto each of them — two tables
 *  grouped as a head table seat the number typed between them, not twice it. */
export function seatActions(doc: DesignDocumentContent, ids: readonly string[], seats: number): { actions: Action[]; units: number } {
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
    } else actions.push({ type: "setTableSeats", id, seats });
    units++;
  }
  return { actions, units };
}

/** A typed height over these tables (EVE-203): whole centimetres, each table's own row's height — or
 *  null — takes the field away (placed-size.ts tableHeightEdit). */
export function tableHeightActions(doc: DesignDocumentContent, ids: readonly string[], heightMm: number | null): Action[] {
  return ids.flatMap((id) => {
    const t = doc.tables.find((x) => x.id === id);
    return t ? [{ type: "setTableHeight" as const, id, heightMm: tableHeightEdit(t.variantId ? resolve(t.variantId)?.product : undefined, heightMm) }] : [];
  });
}

/** What putting the numbers in order comes to (groups.ts orderedNumbering). */
export function renumberActions(doc: DesignDocumentContent, numbers: readonly Renumbering[]): Action[] {
  return numbers.map((r) =>
    r.kind === "table"
      ? { type: "renumberTable" as const, id: r.id, number: r.number }
      : r.kind === "group"
        ? { type: "renumberGroup" as const, groupId: r.id, number: r.number }
        : { type: "setPlacementBench" as const, id: r.id, bench: { ...doc.placements.find((p) => p.id === r.id)?.bench, number: r.number } },
  );
}

/** Things joined into one group. The number a block keeps is the LOWEST its members brought with
 *  them: a room numbered 1..12 that loses 4 and 5 into one block still reads in order, which is what
 *  the number is for; a fresh number off the end would send the crew looking for table 13 in the
 *  middle of the room. The number each SHOWS — a table pulled out of another block shows that block's,
 *  not the one hidden underneath it — and none from a table out of the numbering. */
export function groupAction(doc: DesignDocumentContent, refs: GroupRef[], groupId: string): Extract<Action, { type: "group" }> {
  const numbers = refs
    .filter((r) => r.kind === "table")
    .map((r) => doc.tables.find((t) => t.id === r.id))
    .filter((t): t is DesignTable => !!t && !t.unnumbered)
    .map((t) => tableNumber(doc, t));
  const positive = numbers.filter((n) => n > 0);
  // Head tables pushed together are the head table still (0), not a block with no name.
  const number = positive.length ? Math.min(...positive) : numbers.length ? 0 : undefined;
  return { type: "group", groupId, refs, ...(number === undefined ? {} : { number }) };
}

/** A block taken apart. One laid out as ONE (dressBlockOf) draws its items over every table of it;
 *  taken apart, each table would lay out only its own and they would jump. So each item is first handed
 *  to the table it is DRAWN over, at that place, in the same entry. */
export function ungroupActions(doc: DesignDocumentContent, units: readonly DressUnit[], groupId: string): Action[] {
  const member = doc.tables.find((t) => t.groupId === groupId);
  const s = member ? dressSurface(doc, units, member.id) : null;
  const freeze: Action[] = s?.isBlock && s.chips.length ? [s.write(s.chips.map((sp) => ({ id: sp.p.id, local: sp.local })))] : [];
  return [...freeze, { type: "ungroup", groupId }];
}

// ── turning, mirroring, stacking ────────────────────────────────────────────────────────────────

/** Where the PROPERTY has a fixture, against an absolute point: the offset the document stores. */
export function featureOffset(property: VenueStructure, id: string, abs: Point): { dx: number; dy: number } {
  const f = property.features.find((x) => x.id === id);
  return f ? { dx: Math.round(abs.x - f.x), dy: Math.round(abs.y - f.y) } : { dx: 0, dy: 0 };
}

/** The same for a facing: the document stores the turn ON TOP of the property's own. */
export function featureTurn(property: VenueStructure, id: string, absDeg: number): number {
  return absDeg - (property.features.find((x) => x.id === id)?.rotationDeg ?? 0);
}

/** Where a fixture stands now, absolute — so turning it in place restates the offset it had. */
function featureAt(doc: DesignDocumentContent, property: VenueStructure, id: string): Point {
  const f = property.features.find((x) => x.id === id);
  if (!f) return { x: 0, y: 0 };
  const here = arrangedFeature(doc, f);
  return { x: here.x, y: here.y };
}

/** Turn these to one absolute angle. Each LOOSE thing turns about its OWN centre: squaring a scattered
 *  handful of items to the room is the case, and they do not move, they all just end up facing the
 *  same way. A GROUP turns as the one block it is, about the block's middle: a head table of two
 *  squared to 0° stays a head table, rather than two tables each spinning on its own spot and opening a
 *  gap at the seam. The block's facing is its first member's — the frame its chairs are laid in. */
export function faceActions(doc: DesignDocumentContent, property: VenueStructure, refs: readonly MoveRef[], deg: number): Action[] {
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
      features.push({ type: "arrangeFeature", featureId: r.id, ...featureOffset(property, r.id, featureAt(doc, property, r.id)), rotationDeg: featureTurn(property, r.id, deg) });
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
  return [...(turns.length ? [{ type: "rotateMany" as const, turns }] : []), ...features];
}

/** Mirror what these outlines are — one item on its own spot, several about the centre of the box they
 *  share (lib/design-document/mirror.ts has the rule and the proof). The caller leaves out what has no
 *  mirror image: a cloth or a centrepiece (its table turns over with it), a drape (its wall's). */
export function mirrorAction(doc: DesignDocumentContent, property: VenueStructure, geos: readonly ItemGeometry[], axis: MirrorAxis): Action {
  const subjects: MirrorSubject<MoveRef["kind"]>[] = geos.map(({ ref }) => {
    if (ref.kind === "table") {
      const t = doc.tables.find((x) => x.id === ref.id)!;
      return { kind: "table", id: ref.id, position: t.position, rotation: t.rotation || 0, mirrored: t.mirrored };
    }
    if (ref.kind === "placement") {
      const p = doc.placements.find((x) => x.id === ref.id)!;
      return { kind: "placement", id: ref.id, position: p.position, rotation: p.rotation || 0, mirrored: p.mirrored };
    }
    const f = property.features.find((x) => x.id === ref.id);
    return { kind: "feature", id: ref.id, position: featureAt(doc, property, ref.id), rotation: f ? (arrangedFeature(doc, f).rotationDeg ?? 0) : 0 };
  });
  const boxes = geos.map((g) => g.box);
  const pivot =
    geos.length === 1
      ? geos[0].centre
      : {
          x: (Math.min(...boxes.map((b) => b.x - b.widthMm / 2)) + Math.max(...boxes.map((b) => b.x + b.widthMm / 2))) / 2,
          y: (Math.min(...boxes.map((b) => b.y - b.depthMm / 2)) + Math.max(...boxes.map((b) => b.y + b.depthMm / 2))) / 2,
        };
  return {
    type: "mirrorMany",
    flips: mirrorFlips(subjects, axis, pivot).map((f) => {
      if (f.kind !== "feature") return f;
      const { dx, dy } = featureOffset(property, f.id, f.position);
      return { ...f, position: { x: dx, y: dy }, rotation: featureTurn(property, f.id, f.rotation) };
    }),
  };
}

/** Which kind of floor thing a placement is for the stack (lib/design-document/stacking.ts) — or
 *  none for what is not on the floor at all: a drape hangs on a wall, a cloth or a chip belongs to a
 *  table, a candle on a banquette to the banquette, and a chandelier is overhead and painted last
 *  whatever the stack says. The same answer the canvas paints by (canvas-stage's classify). */
export const classifyStack = (p: Placement): StackKind | undefined => {
  const r = resolve(p.variantId);
  if (r?.anchor === "wall") return undefined;
  if (p.layer === "ceiling") return undefined;
  if (p.layer === "table" && p.tableId) return undefined;
  if (p.perch) return undefined;
  return lies(p);
};

/** Every floor thing's turned box, keyed the way the stacker keys them — what tells it which thing
 *  stands on which (autoStack after a drag, and the cargo "to the front" carries). */
export function stackBoxesOf(doc: DesignDocumentContent, property: VenueStructure, stack: readonly StackEntry[]): Map<string, StackBox> {
  const arranged = arrangedStructure(property, doc);
  const boxes = new Map<string, StackBox>();
  for (const e of stack) {
    const g = itemGeometry(doc, arranged, property, e.ref);
    if (g) boxes.set(`${e.ref.kind}:${e.ref.id}`, g.box);
  }
  return boxes;
}

/** What bringing these to the front, or sending them back, comes to — null when they are there already.
 *  With the boxes, "to the front" brings along what stands on the moved things: the head table on a
 *  stage comes up with the stage instead of being left underneath it. */
export function restackAction(doc: DesignDocumentContent, property: VenueStructure, refs: readonly GroupRef[], to: "front" | "back"): Action | null {
  const stack = floorStack(doc, classifyStack);
  const assign = restackTo(stack, refs.filter((r) => isStackable(stack, r)), to, stackBoxesOf(doc, property, stack));
  return assign.length ? { type: "restack", assign } : null;
}

// ── items ───────────────────────────────────────────────────────────────────────────────────────

/** Design items swap only for rows that sit where they sit: on a table or on the floor, worn as a
 *  cloth or standing, hung on a wall or stretched like a rug. A centrepiece cannot become a drape. */
export const swapClass = (p: Product) => {
  const cat = CATEGORY_BY_ID[p.category];
  return `${p.layer}|${anchorOf(p)}|${cat?.sizing ?? "fixed"}`;
};

/** Never swap targets: tables have their own swap, and stages are built, not picked. */
export const unswappable = (p: Product) => p.category === "tables" || CATEGORY_BY_ID[p.category]?.group === "grp-stages" || !!p.composition;

/** Design items to another row. The shade goes back to the new row's first: the old one's colours
 *  are not the new one's. A size typed for the old row goes too — unless both are stretched to the
 *  plan (a rug for a rug), where the size is the room's and not the product's — and so does a
 *  height typed for it (EVE-177): it was that row's copy's. */
export function swapActions(doc: DesignDocumentContent, ids: readonly string[], product: Product, firstNumber: number): { actions: Action[]; items: Placement[] } {
  const variantId = defaultVariantId(product);
  const keepSize = CATEGORY_BY_ID[product.category]?.sizing === "stretch";
  const items = doc.placements.filter((p) => ids.includes(p.id) && !p.stage);
  // A STANDALONE BANQUETTE (QA BQ-8): one swapped for another keeps the length it was stretched to;
  // one swapped for anything else lets go of its banquette spec — its number with it, never held
  // hidden; and anything swapped INTO a banquette gets what a drop gets — the next number, and
  // table depth when its row is shallower.
  const toBench = product.category === "stage-benches";
  const box = catalogBox(product);
  let nextBench = firstNumber;
  const actions = items.flatMap((p): Action[] => {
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
  });
  return { actions, items };
}

/** A chair set out in rows, re-set, or put back to one chair (lib/design-document/chair-rows.ts):
 *  the count follows the rows, and more rows grow the block BACKWARD — its front row, the one
 *  facing the chuppah, holds still, and so does its middle line (the aisle). */
export function chairRowsAction(doc: DesignDocumentContent, id: string, rows: ChairRows | null): Action | null {
  const p = doc.placements.find((x) => x.id === id);
  const r = p ? resolve(p.variantId) : undefined;
  if (!p || !r) return null;
  const chair = catalogBox(r.product);
  const before = p.rows ? chairRowsLayout(p.rows, chair) : chair;
  const after = rows ? chairRowsLayout(rows, chair) : chair;
  return { type: "setChairRows", id, rows, position: chairRowsMove(p.position, p.rotation ?? 0, before, after) };
}

/** The actions that put a re-id'd fragment on the plan — a paste, a composite's parts. */
export const clipActions = (fresh: Clip): Action[] => [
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

// ── dressing a table, and putting a design on others ────────────────────────────────────────────
// Every one of these reads tables as UNITS (./dressing-units.ts): a block of grouped tables is one
// table — one centrepiece at its middle, one zig-zag square, one count on the button — and a design
// is carried by RELATIVE SPOT, so what stood a third of the way along a head table stands a third of
// the way along a round, on its top, rather than at the same millimetre offset off its rim.

/** Every CLOTH in the catalog, every shade — what an incoming cloth recolours in place of adding a
 *  second one. A table wears one cloth, whatever product it is: spreading cream over a room where
 *  table 5 wears a different product's gold gave table 5 two cloths, both billed and packed. (A
 *  variantless row is placed under its own product id, so that is in the list too.) */
export const coverIdsOf = (catalog: readonly Product[]): string[] => catalog.filter((p) => anchorOf(p) === "table").flatMap((p) => [p.id, ...p.variants.map((v) => v.id)]);

/** The design items standing on a table — not its cloth, which is the table's surface. */
export const chipsOn = (doc: DesignDocumentContent, tableId: string): Placement[] =>
  doc.placements.filter((p) => p.layer === "table" && p.tableId === tableId && resolve(p.variantId)?.anchor !== "table");

/** Where what stands on a table is DRAWN — its own places, or its block's automatic layout when the
 *  block is laid out as one (dressBlockOf). */
export const spotsOf = (doc: DesignDocumentContent, t: DesignTable): DressingSpot[] => {
  const chips = (tableId: string) => chipsOn(doc, tableId);
  return dressingSpots(t, chips(t.id), dressBlockOf(doc.tables, t, chips), true);
};

/** The table being dressed as ONE surface in one frame — the table itself, or its whole BLOCK
 *  (lib/design-document/block.ts's frame and box): what stands on every table of it, where in that
 *  frame, and the action that writes places in that frame back onto the tables. On a block an item
 *  goes to whichever table is under its new place — slid across the seam of a head table, a
 *  candlestick belongs to the other half — and is not held to its own half's top: the block's is
 *  its top, so a centrepiece may stand on the seam. `spots`: how the plan reads them now (the screen
 *  holds a spread while a drag is live). */
export function dressSurface(doc: DesignDocumentContent, units: readonly DressUnit[], tableId: string, spots: (t: DesignTable) => DressingSpot[] = (t) => spotsOf(doc, t)) {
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
  const chips = members.flatMap((m) => spots(m).map((sp) => ({ ...sp, tableId: m.id, local: blk ? toTableFrame(frame, sp.at) : sp.local })));
  const hung = members.flatMap((m) => doc.placements.filter((p) => p.layer === "ceiling" && p.over === m.id));
  /** A point in the surface's frame: the table it is on, and its place in THAT table's frame. A
   *  point in the AIR of a block — the hollow of a ח, the pinch between two rounds, where its box
   *  says there is table — goes onto the nearest table's top (for an item of `size`): only the
   *  block's box keeps what is held, and its box is not its shape. */
  const place = (local: Point, size?: { widthMm: number; depthMm: number }): { tableId: string; position: Point } => {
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
  const write = (positions: { id: string; local: Point }[]): Action =>
    blk
      ? { type: "arrangeOnTables", positions: positions.map(({ id, local }) => ({ id, ...place(local, sizeOf(id)) })) }
      : { type: "arrangeDressing", tableId: t.id, positions: positions.map(({ id, local }) => ({ id, position: local })) };
  return { t, members, frame, box, chips, hung, place, write, isBlock: !!blk };
}

/** What hangs over any table of a unit. */
export const hungOver = (doc: DesignDocumentContent, u: DressUnit): Placement[] => doc.placements.filter((p) => p.layer === "ceiling" && !!p.over && u.ids.includes(p.over));

/** Ceiling items hung again over other units at the same relative spot (lib/studio/hang-over.ts),
 *  each linked to the table of the unit under its hang point. "add" gives a unit what it lacks: a
 *  variant already above any of its tables is not hung twice, and another shade of the same
 *  product above it is RECOLOURED rather than joined by a second chandelier. "replace" takes down
 *  what hung over every table of the target first. */
export function hangCopies(doc: DesignDocumentContent, items: readonly Placement[], from: OverFrame, targets: readonly { unit: DressUnit; variantId?: string }[], mode: "add" | "replace"): Action[] {
  const actions: Action[] = [];
  const hangs: { tableId: string; items: Omit<Placement, "id" | "over" | "tableId">[] }[] = [];
  for (const { unit, variantId } of targets) {
    const above = hungOver(doc, unit);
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
}

/** An arrangement that stands in a vase, applied to tables that already have that vase standing
 *  loose: it goes INTO the vase — the vase's placement becomes the arrangement in it, as a drop does
 *  — rather than bringing a second vase (two drawn, two packed). Takes the vase out of `pool`.
 *  True when it went in. */
export function intoLooseVase(item: Pick<Placement, "variantId" | "vessel">, variantId: string, pool: Placement[], actions: Action[]): boolean {
  const v = vesselOf({ ...item, variantId }, (id) => resolve(id)?.product);
  const i = v ? pool.findIndex((x) => x.variantId === v) : -1;
  if (i < 0) return false;
  const vase = pool.splice(i, 1)[0];
  actions.push({ type: "setPlacementVariant", id: vase.id, variantId });
  if (item.vessel !== undefined) actions.push({ type: "setPlacementVessel", ids: [vase.id], vessel: item.vessel });
  if ((vase.scale || 1) !== 1) actions.push({ type: "setPlacementScale", id: vase.id, scale: 1 });
  return true;
}

export const looseVasesOn = (doc: DesignDocumentContent, ids: readonly string[]): Placement[] =>
  doc.placements.filter((x) => x.layer === "table" && !!x.tableId && ids.includes(x.tableId) && isVessel(resolve(x.variantId)?.product));

/** A unit's whole dressing — what stands on every table of it and what hangs over them — onto other
 *  units (carriedDressing). "replace" makes each target match; "add" gives it what it lacks, a
 *  block judged as one: a candlestick the head table already has on either half is not added to
 *  the other. `to` is the units it dressed, `chair` and `setting` what it wrote of each, for the
 *  caller's words. */
export function unitDressingActions(doc: DesignDocumentContent, from: DressUnit, targets: readonly DressUnit[], mode: "add" | "replace", coverIds: string[]) {
  const actions: Action[] = [];
  // Never onto itself — nor onto the block its source table stands in, which holds it.
  const to = targets.filter((u) => !u.ids.some((id) => from.ids.includes(id)));
  for (const u of to) {
    const has = mode === "add" ? new Set(doc.placements.filter((x) => x.layer === "table" && !!x.tableId && u.ids.includes(x.tableId)).map((x) => x.variantId)) : null;
    // An arrangement in a vase goes into the vase a target already has standing loose (add only —
    // a replace makes the target match the source exactly anyway).
    const pool = mode === "add" ? looseVasesOn(doc, u.ids) : [];
    for (const [tableId, { items, arranged }] of carriedDressing(doc, from, u)) {
      const wear = (has ? items.filter((it) => resolve(it.variantId)?.anchor === "table" || !has.has(it.variantId)) : items).filter(
        (it) => !pool.length || !intoLooseVase(it, it.variantId, pool, actions),
      );
      actions.push({ type: "wearItems", tableId, items: wear, arranged, mode, replaces: coverIds });
    }
  }
  const hung = hungOver(doc, from);
  if (hung.length) actions.push(...hangCopies(doc, hung, from.frame, to.map((unit) => ({ unit })), mode));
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
  return { actions, to, source, chair, setting };
}

/** A table set (lib/catalog/composition.ts isTableSet) onto a table — the whole block, for a grouped
 *  one. A set saved off a whole table (`frame`) lands spot for spot at the same RELATIVE places, so it
 *  fits a round as well as the head table it was dressed on; a set of a few pieces keeps its own size,
 *  about the table's middle. "replace" makes the table exactly the set (what hangs over it too, when
 *  the set hangs anything); "add" gives it what it lacks — its cloth recoloured, never a second one. */
export function wearSetActions(doc: DesignDocumentContent, unit: DressUnit, set: NonNullable<Product["composition"]>, mode: "add" | "replace", coverIds: string[]): Action[] {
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
  if (hung.length) actions.push(...hangCopies(doc, hung, from, [{ unit }], mode));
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
  return actions;
}

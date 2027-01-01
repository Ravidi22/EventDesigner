// What an AI app is shown of the studio's events, drawings, venues and packing lists (EVE-117 round 2,
// stage 2). PLAIN and pure — the tools in ./tools-events.ts hand it what the app's own reads returned,
// and check:mcp-tools runs it.
//
// Sizes in CENTIMETRES as people type them, plan lengths in metres (CLAUDE.md). Never a ת.ז, a
// billing detail, a cost or a margin (DECIDE 7). A drawing is read as a LIST — tables by number,
// items by name, each in its zone — never as coordinates (D5); the one position given is `atCm`, an
// item's centre from its zone's top-left corner, the same frame place_items' `at` takes.
import { CLEAR_REASON_LABEL } from "@/lib/venues/clear-area";
import type { DesignDocumentContent, DesignTable, Placement, Point } from "@/lib/design-document/types";
import type { EventSummary } from "@/lib/events/types";
import { eventStatus, STATUS_LABEL } from "@/lib/events/types";
import { peopleOf } from "@/lib/events/people";
import type { EventPlan } from "@/lib/events/plan";
import type { ResolvedZone } from "@/lib/venues/zone";
import { featureMovable, isWindow, nodeMap, wallPoints, type StructureFeature } from "@/lib/venues/structure";
import { arrangedFeature, isFeatureMoved, isFeatureRemoved } from "@/lib/design-document/features";
import type { PackGroup } from "@/lib/outputs/aggregate";
import { pointInPolygon } from "@/lib/venues/faces";
import { isUnnumbered, reserveLabels, tableNumber } from "@/lib/design-document/groups";
import { cleanTableHeight } from "@/lib/design-document/placed-size";
import type { Product } from "@/lib/catalog/types";
import { areaOutline, areaStemsPerM2, flowerAreaOf } from "@/lib/studio/flower-area";
import { isEllipseOutline } from "@/lib/studio/rug-shape";

const cm = (mm: number | undefined): number | undefined => (typeof mm === "number" && Number.isFinite(mm) ? Math.round(mm / 10) : undefined);
const m2 = (mm: number) => Math.round(mm / 10) / 100;

// ── events ──

export interface EventRow {
  id: string;
  name: string;
  date: string;
  time?: string;
  setupDate?: string;
  venue?: string;
  zones: string;
  guests: number;
  type?: string;
  status: string;
}

export function eventRow(e: EventSummary, venueName: (id: string) => string | undefined): EventRow {
  return {
    id: e.id,
    name: e.clientName,
    date: e.date,
    ...(e.time ? { time: e.time } : {}),
    ...(e.setupDate ? { setupDate: e.setupDate } : {}),
    ...(e.venueId && venueName(e.venueId) ? { venue: venueName(e.venueId) } : {}),
    zones: e.zonesLabel,
    guests: e.guests,
    ...(e.eventType ? { type: e.eventType } : {}),
    status: STATUS_LABEL[eventStatus(e)],
  };
}

export interface EventFilter {
  from?: string;
  to?: string;
  query?: string;
  status?: string;
  archived?: boolean;
}

const fold = (s: string) => s.normalize("NFKC").toLocaleLowerCase("he").replace(/\s+/g, " ").trim();

/** The events that match, soonest first; an event with no date last. */
export function filterEvents(list: readonly EventSummary[], f: EventFilter, venueName: (id: string) => string | undefined): EventSummary[] {
  const words = fold(f.query ?? "").split(" ").filter(Boolean);
  return list
    .filter((e) => (f.archived ? true : !e.archived))
    .filter((e) => !f.from || (!!e.date && e.date >= f.from))
    .filter((e) => !f.to || (!!e.date && e.date <= f.to))
    .filter((e) => !f.status || STATUS_LABEL[eventStatus(e)] === f.status || eventStatus(e) === f.status)
    .filter((e) => {
      if (!words.length) return true;
      const hay = fold([e.clientName, e.zonesLabel, e.eventType ?? "", (e.venueId && venueName(e.venueId)) || "", ...peopleOf(e).clients.map((c) => c.name)].join(" "));
      return words.every((w) => hay.includes(w));
    })
    // Soonest first, and by start time within a day (PR #92 review); an event with no date or time last.
    .sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999") || (a.time || "99").localeCompare(b.time || "99"));
}

/** One event, in full — names and phones of its people, never a ת.ז or a billing detail. */
export function eventDetail(e: EventSummary, venueName: (id: string) => string | undefined) {
  const people = peopleOf(e);
  return {
    ...eventRow(e, venueName),
    clients: people.clients.map((c) => ({ name: c.name, ...(c.phone ? { phone: c.phone } : {}) })),
    contacts: people.contacts.map((c) => ({ name: c.name, ...(c.role ? { role: c.role } : {}), ...(c.phone ? { phone: c.phone } : {}) })),
    ...(e.setupDay ? { setupDay: e.setupDay } : {}),
    ...(e.shades?.length ? { palette: e.shades } : {}),
    ...(e.confirmedAt ? { confirmedAt: new Date(e.confirmedAt).toISOString().slice(0, 10) } : {}),
    ...(e.quoteSentAt ? { quoteSentAt: new Date(e.quoteSentAt).toISOString().slice(0, 10) } : {}),
  };
}

// ── zones: where a point of the drawing stands ──

/** A zone's box in mm: its top-left corner (the frame `atCm` and place_items' `at` measure from). */
export interface ZoneBox {
  id: string;
  name: string;
  polygon: Point[];
  minX: number;
  minY: number;
  widthMm: number;
  depthMm: number;
}

export function zoneBoxes(zones: readonly ResolvedZone[], mmPerUnit: number): ZoneBox[] {
  return zones.flatMap((z) => {
    if (z.detached || z.boundary.length < 3) return [];
    const polygon = z.boundary.map((p) => ({ x: p.x * mmPerUnit, y: p.y * mmPerUnit }));
    const xs = polygon.map((p) => p.x);
    const ys = polygon.map((p) => p.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    return [{ id: z.zone.id, name: z.zone.name, polygon, minX, minY, widthMm: Math.max(...xs) - minX, depthMm: Math.max(...ys) - minY }];
  });
}

/** The zone a point (mm) stands in — the event's own first, then any of the venue's. */
export function zoneAt(p: Point, own: readonly ZoneBox[], all: readonly ZoneBox[]): ZoneBox | undefined {
  return own.find((z) => pointInPolygon(p, z.polygon)) ?? all.find((z) => pointInPolygon(p, z.polygon));
}

/** The polygon's area, mm² (shoelace). */
export function polygonAreaMm2(poly: readonly Point[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}

// ── the drawing, as a list ──

/** What the view needs to know about a catalog id, resolved by the caller (inside inCatalog). */
export interface ItemNames {
  label: (variantId: string) => string | undefined;
  category: (variantId: string) => string | undefined;
  /** The chair round a table, its catalog id — chairOf with the studio's default. */
  chairOf: (t: DesignTable) => string | undefined;
  /** A placed copy's OWN measures, mm, where they are its own (placed-size.ts ownMeasuresShown, EVE-203). */
  /** The row of a catalog id, for what is a drawn FLOWER AREA (EVE-211). */
  product?: (variantId: string) => Product | undefined;
  measures?: (p: Placement) => { heightMm?: number; sizeMm?: { widthMm: number; depthMm: number }; uniform?: boolean };
  /** Where each thing standing on a table is drawn, cm from the table's middle (./tools-dressing.ts). */
  places?: ReadonlyMap<string, { x: number; y: number }>;
  /** The vase an arrangement stands in, by name (lib/catalog/vessel.ts). */
  vaseOf?: (p: Placement) => string | undefined;
}

/** A copy's own height and width × depth in cm, only where set — a round item's one measurement as its
 *  diameter, as the tables' `sizeCm` reads. */
function ownMeasuresCm(m: ReturnType<NonNullable<ItemNames["measures"]>> | undefined) {
  if (!m) return {};
  return {
    ...(m.heightMm !== undefined ? { heightCm: cm(m.heightMm) } : {}),
    ...(m.sizeMm ? { sizeCm: m.uniform ? { diameter: cm(m.sizeMm.widthMm) } : { width: cm(m.sizeMm.widthMm), depth: cm(m.sizeMm.depthMm) } } : {}),
  };
}

const AREA_POINTS = 60;

/** An area's shape in its zone's frame, as draw_flower_area and set_flower_area take one. A bent side is
 *  read as points along it (`curved`). */
function areaShapeView(p: Placement, zone: ZoneBox) {
  const cmAt = (q: Point) => ({ x: Math.round((q.x - zone.minX) / 10), y: Math.round((q.y - zone.minY) / 10) });
  if (isEllipseOutline(p.outline, p.edgeCurves) && (p.rotation || 0) % 180 === 0 && p.sizeMm)
    return { kind: "ellipse", atCm: cmAt(p.position), widthCm: cm(p.sizeMm.widthMm), depthCm: cm(p.sizeMm.depthMm) };
  const ring = areaOutline(p);
  const step = Math.max(1, Math.ceil(ring.length / AREA_POINTS));
  return { kind: "points", pointsCm: ring.filter((_, i) => i % step === 0).map(cmAt), ...(p.edgeCurves?.some(Boolean) || step > 1 ? { curved: true } : {}) };
}

/** A flower area as the AI reads it (its position in mm), or {} for what is not one. Its density never
 *  touches its m² or its price. */
export function areaView(p: Placement, product: Product | undefined, zone?: ZoneBox): Record<string, unknown> {
  const area = flowerAreaOf(p, product);
  if (!area || !product) return {};
  return {
    surface: p.layer === "ceiling" ? "ceiling" : "floor",
    areaM2: Math.round(area.mm2 / 1e4) / 100,
    density: area.density,
    stemsPerM2: areaStemsPerM2(product, area.density),
    heightCm: cm(area.heightMm),
    ...(p.layer === "ceiling" ? { hangCm: p.hangHeightMm ? cm(p.hangHeightMm) : null } : {}),
    ...(zone ? { shape: areaShapeView(p, zone) } : {}),
  };
}

export function designView(doc: DesignDocumentContent, plan: Pick<EventPlan, "zones" | "all" | "mmPerUnit">, names: ItemNames) {
  const mmPer = doc.calibration?.mmPerUnit || 1;
  const own = zoneBoxes(plan.zones, plan.mmPerUnit);
  const all = zoneBoxes(plan.all, plan.mmPerUnit);
  const at = (p: Point) => {
    const mm = { x: p.x * mmPer, y: p.y * mmPer };
    const z = zoneAt(mm, own, all);
    return z ? { zone: z.name, atCm: { x: Math.round((mm.x - z.minX) / 10), y: Math.round((mm.y - z.minY) / 10) } } : {};
  };
  // A reserve table (EVE-175) has no number: it is named R (R1, R2… with several), as the plan says.
  const reserve = reserveLabels(doc);
  // The number the plan SHOWS: a joined table's is its block's (EVE-224), never the one kept under it.
  const shown = (t: DesignTable) => (isUnnumbered(doc, t) ? null : tableNumber(doc, t));
  const tableNo = new Map<string, number | string | null>(doc.tables.map((t) => [t.id, reserve.get(t.id) ?? shown(t)]));
  const groupNo = new Map((doc.groups ?? []).map((g) => [g.id, g.number]));
  const onTable = new Map<string, Placement[]>();
  for (const p of doc.placements) if (p.tableId) onTable.set(p.tableId, [...(onTable.get(p.tableId) ?? []), p]);
  const facts = (p: Placement) => {
    const vase = names.vaseOf?.(p);
    const at = names.places?.get(p.id);
    return {
      ...(p.rotation ? { degrees: Math.round(p.rotation) } : {}),
      ...(p.hangHeightMm && !p.flowerArea ? { hangCm: cm(p.hangHeightMm) } : {}),
      ...(vase ? { vase } : {}),
      ...(p.notSeating ? { countsAsSeats: false } : {}),
      ...(p.compositeId && doc.composites?.some((c) => c.id === p.compositeId) ? { composite: p.compositeId } : {}),
      ...(at ? { fromMiddleCm: at } : {}),
    };
  };
  const item = (p: Placement) => ({ id: p.id, name: names.label(p.variantId) ?? "פריט שאינו בקטלוג", quantity: p.quantity, ...ownMeasuresCm(names.measures?.(p)), ...facts(p) });

  const tables = [...doc.tables]
    .sort((a, b) => (shown(a) ?? a.number) - (shown(b) ?? b.number))
    .map((t) => {
      const chair = names.chairOf(t);
      return {
        id: t.id,
        number: shown(t),
        ...(reserve.has(t.id) ? { reserve: reserve.get(t.id) } : {}),
        ...(t.variantId && names.label(t.variantId) ? { row: names.label(t.variantId) } : {}),
        shape: t.type,
        sizeCm: t.sizeMm
          ? { width: cm(t.sizeMm.widthMm), depth: cm(t.sizeMm.depthMm) }
          : t.diameterMm
            ? { diameter: cm(t.diameterMm) }
            : { width: cm(t.widthMm), depth: cm(t.depthMm) },
        // Its own height (EVE-203), where it has one: absent = its catalog row's.
        ...(cleanTableHeight(t.heightMm) !== null ? { heightCm: cm(cleanTableHeight(t.heightMm)!) } : {}),
        seats: t.seats ?? 0,
        ...(t.seated !== undefined ? { seated: t.seated } : {}),
        ...(chair && names.label(chair) ? { chair: names.label(chair) } : {}),
        ...(t.setting ? { placeSetting: t.setting.fromId ? (names.label(t.setting.fromId) ?? "סט כלי שולחן") : "סט כלי שולחן", settingPieces: t.setting.pieces.length } : {}),
        ...(t.groupId ? { block: groupNo.get(t.groupId) ?? true, blockId: t.groupId } : {}),
        ...(t.compositeId && doc.composites?.some((c) => c.id === t.compositeId) ? { composite: t.compositeId } : {}),
        ...(t.rotation ? { degrees: Math.round(t.rotation) } : {}),
        ...(t.locked ? { locked: true } : {}),
        ...at(t.position),
        items: (onTable.get(t.id) ?? []).map(item),
      };
    });

  const areaOf = (p: Placement) => {
    if (!p.flowerArea) return {};
    const mm = { ...p, position: { x: p.position.x * mmPer, y: p.position.y * mmPer } };
    const area = areaView(mm, names.product?.(p.variantId), zoneAt(mm.position, own, all));
    return "surface" in area ? { flowerArea: area } : {};
  };
  const loose = doc.placements.filter((p) => !p.tableId);
  const items = loose.map((p) => ({
    ...item(p),
    category: names.category(p.variantId) ?? "",
    layer: p.layer,
    ...(p.over && tableNo.get(p.over) !== undefined ? { overTable: tableNo.get(p.over) } : {}),
    ...(p.groupId ? { blockId: p.groupId } : {}),
    ...(p.rows ? { chairRows: { rows: p.rows.rows, perRow: p.rows.perRow } } : {}),
    ...(p.stage ? { stage: true } : {}),
    ...(p.perch ? { onBanquette: true } : {}),
    ...(p.locked ? { locked: true } : {}),
    ...(p.perch ? {} : at(p.position)),
    ...areaOf(p),
  }));

  // The areas this event keeps free of tables (EVE-212), each by its middle and its size. World mm.
  const clearAreas = (doc.clearAreas ?? []).map((a) => {
    const xs = a.outline.map((p) => p.x);
    const ys = a.outline.map((p) => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    return { id: a.id, reason: CLEAR_REASON_LABEL[a.reason], ...at({ x: (x0 + x1) / 2 / mmPer, y: (y0 + y1) / 2 / mmPer }), sizeCm: { width: cm(x1 - x0), depth: cm(y1 - y0) } };
  });

  return {
    tables,
    items,
    ...(clearAreas.length ? { clearAreas } : {}),
    totals: {
      tables: doc.tables.length,
      // The reserve tables' places are counted apart, as on every sheet (seat-count.ts).
      seats: doc.tables.reduce((n, t) => n + (reserve.has(t.id) ? 0 : (t.seats ?? 0)), 0),
      ...(reserve.size ? { reserveSeats: doc.tables.reduce((n, t) => n + (reserve.has(t.id) ? (t.seats ?? 0) : 0), 0) } : {}),
      items: doc.placements.reduce((n, p) => n + (p.quantity || 1), 0),
    },
  };
}

// ── venues ──

const FEATURE_WORD: Partial<Record<StructureFeature["kind"], string>> = {
  pool: "בריכה",
  stage: "במה",
  bar: "בר",
  structure: "מבנה",
  column: "עמוד",
  plant: "צמחייה",
  surface: "משטח",
  stairs: "מדרגות",
  ramp: "רמפה",
  seating: "ישיבה",
  fountain: "מזרקה",
  curtain: "וילון",
  pergola: "פרגולה",
  led: "תאורת לד",
  screen: "מסך",
  item: "פריט",
  table: "שולחן",
  other: "אחר",
  clear: "אין שולחנות כאן",
};

const MAX_FEATURES = 150;
const MAX_FIXTURES = 80;

/** Pinned to its wall or edge: an event may take it down, never move it. */
export const staysPut = (f: Pick<StructureFeature, "kind">): boolean => f.kind === "curtain" || f.kind === "led";

/** The venue's own fixtures an event may arrange (featureMovable), as THIS event has them. */
export function fixtureViews(doc: DesignDocumentContent, plan: Pick<EventPlan, "all" | "structure" | "mmPerUnit">) {
  const boxes = zoneBoxes(plan.all, plan.mmPerUnit);
  return plan.structure.features
    .filter((f) => f.kind !== "table" && featureMovable(f))
    .slice(0, MAX_FIXTURES)
    .map((f) => {
      const here = arrangedFeature(doc, f);
      const mm = { x: here.x * plan.mmPerUnit, y: here.y * plan.mmPerUnit };
      const z = zoneAt(mm, boxes, []);
      return {
        fixtureId: f.id,
        kind: FEATURE_WORD[f.kind] ?? f.kind,
        ...(f.label ? { label: f.label } : {}),
        sizeCm: { width: cm(f.widthMm), depth: cm(f.depthMm) },
        ...(isFeatureRemoved(doc, f)
          ? { inRoom: false }
          : {
              ...(z ? { zone: z.name, atCm: { x: Math.round((mm.x - z.minX) / 10), y: Math.round((mm.y - z.minY) / 10) } } : {}),
              ...(here.rotationDeg ? { degrees: Math.round(here.rotationDeg) } : {}),
              ...(isFeatureMoved(doc, f.id) ? { movedForThisEvent: true } : {}),
              ...(staysPut(f) ? { staysPut: true } : {}),
            }),
      };
    });
}

const MAX_OUTLINE = 60;
/** A point of the plan (mm) in its zone's frame: cm from the zone's top-left corner. */
const inZone = (p: Point, z: ZoneBox) => ({ x: Math.round((p.x - z.minX) / 10), y: Math.round((p.y - z.minY) / 10) });

/** The doors and windows, each in the zone it opens from: what tells which way round a sketch of the
 *  hall lies. A wall between two zones names both. */
function openingsView(plan: Pick<EventPlan, "structure" | "mmPerUnit">, boxes: readonly ZoneBox[]) {
  const nodes = nodeMap(plan.structure);
  return plan.structure.entrances.slice(0, MAX_FEATURES).flatMap((e) => {
    const wall = plan.structure.walls.find((w) => w.id === e.wallId);
    const ends = wall && wallPoints(plan.structure, wall, nodes);
    if (!ends) return [];
    const a = { x: ends.a.x * plan.mmPerUnit, y: ends.a.y * plan.mmPerUnit };
    const b = { x: ends.b.x * plan.mmPerUnit, y: ends.b.y * plan.mmPerUnit };
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
    const mid = { x: a.x + u.x * e.distanceMm, y: a.y + u.y * e.distanceMm };
    const sides = [300, -300].flatMap((d) => zoneAt({ x: mid.x - u.y * d, y: mid.y + u.x * d }, boxes, []) ?? []);
    return [...new Set(sides)].map((z) => ({ kind: isWindow(e) ? "window" : "door", widthCm: cm(e.widthMm), zone: z.name, atCm: inZone(mid, z) }));
  });
}

export function venueView(venue: { id: string; name: string; owned?: boolean; ownerName?: string }, plan: Pick<EventPlan, "all" | "structure" | "mmPerUnit">) {
  const boxes = zoneBoxes(plan.all, plan.mmPerUnit);
  const zones = plan.all.map((z) => {
    const box = boxes.find((b) => b.id === z.zone.id);
    return {
      id: z.zone.id,
      name: z.zone.name,
      kind: z.zone.kind,
      ...(box ? { widthM: m2(box.widthMm), depthM: m2(box.depthMm), areaM2: Math.round(polygonAreaMm2(box.polygon) / 1e6), outlineCm: box.polygon.slice(0, MAX_OUTLINE).map((p) => inZone(p, box)) } : {}),
      ceilingHeightCm: z.zone.ceilingHeightMm ? cm(z.zone.ceilingHeightMm) : null,
      ...(z.zone.capacity ? { capacity: z.zone.capacity } : {}),
      ...(z.detached ? { detached: true } : {}),
    };
  });
  const features = plan.structure.features.filter((f) => f.kind !== "table");
  const tables = plan.structure.features.length - features.length;
  return {
    id: venue.id,
    name: venue.name,
    ...(venue.owned ? { owned: true } : venue.ownerName ? { owner: venue.ownerName } : {}),
    zones,
    features: features.slice(0, MAX_FEATURES).map((f) => {
      const z = zoneAt({ x: f.x * plan.mmPerUnit, y: f.y * plan.mmPerUnit }, boxes, []);
      return {
        kind: FEATURE_WORD[f.kind] ?? f.kind,
        ...(f.label ? { label: f.label } : {}),
        sizeCm: { width: cm(f.widthMm), depth: cm(f.depthMm), ...(f.heightMm ? { height: cm(f.heightMm) } : {}) },
        ...(z ? { zone: z.name, atCm: inZone({ x: f.x * plan.mmPerUnit, y: f.y * plan.mmPerUnit }, z) } : {}),
      };
    }),
    openings: openingsView(plan, boxes),
    ...(features.length > MAX_FEATURES ? { moreFeatures: features.length - MAX_FEATURES } : {}),
    ...(tables ? { defaultTables: tables } : {}),
  };
}

// ── the packing list ──

/** `extra`: the spare quantities typed on the list, by row. Only a catalog row can have one. */
export function packingView(groups: readonly PackGroup[], extra: Readonly<Record<string, number>> = {}) {
  return groups.map((g) => ({
    group: g.label,
    rows: g.rows.map((r) => ({
      ...(/^[0-9a-f]{8}-/i.test(r.variantId) ? { rowId: r.variantId } : {}),
      item: r.label,
      quantity: r.quantity,
      unit: r.unit === "unit" ? "יח׳" : r.unit === "m" ? "מ׳" : "מ״ר",
      ...(r.derived ? { derived: r.derived } : {}),
      ...(r.breakdown?.length ? { breakdown: r.breakdown } : {}),
      ...(r.parts?.length ? { parts: r.parts } : {}),
      // How much of a flower mix belongs to which composite (EVE-211): counted in `quantity` here.
      ...(r.inside?.length ? { inComposites: r.inside.map((i) => ({ composite: i.label, quantity: i.m2 })) } : {}),
      ...(r.settingSpare ? { spare: r.settingSpare } : {}),
      ...(extra[r.variantId] ? { extra: extra[r.variantId] } : {}),
      ...(r.ties ? { ties: r.ties } : {}),
    })),
  }));
}

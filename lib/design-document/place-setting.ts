// THE PLACE SETTING (EVE-132, spec docs/superpowers/specs/2026-12-18-table-setting-design.md): what
// stands in front of one chair, laid again in front of every chair of the table.
//
// A setting is stored ONCE per table (DesignTable.setting), in the SEAT FRAME: origin = the point of
// the table's edge straight ahead of the chair, +y into the table, +x the diner's right. Every
// surface — the sketch, the room, the packing list, the crew's card — lays it through `seatFrames`
// (or `ringFrames` for a block's ring), so the settings follow the chairs: add a chair and a setting
// appears in front of it, with nothing to keep in step.
//
// Measured from the EDGE, not from the chair (DECIDE 3): a setting keeps its distance from the edge
// whatever the chair's size, and the room's fit (lib/scene/tableware.ts) already measures from there.
import type { Seat } from "../studio/seating";
import { footprintOutlines, type Footprint } from "../studio/footprint";
import { flatOutline } from "../studio/cover";
import { venueByDefault } from "../catalog/categories";
import { tableFootprint, tableSeats } from "@/components/footprint-shape";
import type { Action } from "./actions";
import type { DesignTable, PlaceSetting, Point, SettingPiece } from "./types";

/** How far the charger's near rim stands in from the edge, in the presets (DECIDE 13 — the user: "the
 *  current placement is a bit far from the edge"; the room's illustration stood 35 mm in). */
export const EDGE_MM = 15;
/** The packing list's פחת for a setting that names none (DECIDE 8). */
export const DEFAULT_SPARE_RATE = 5;

/** One place: where it starts (the edge in front of the chair) and which way the diner looks, both
 *  in the frame the ring was laid in (a lone table's own frame, or a block's). */
export interface SeatFrame {
  origin: Point;
  /** The diner's line of sight, degrees, 0 = +x (the seat's `facingDeg`). */
  angleDeg: number;
}

const RAD = Math.PI / 180;

/** The nearest crossing of the ray from `o` along `u` with any edge of `polys`, as a distance. */
function rayHit(o: Point, u: Point, polys: readonly Point[][]): number | null {
  let best: number | null = null;
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const ex = b.x - a.x;
      const ey = b.y - a.y;
      const den = u.x * ey - u.y * ex;
      if (Math.abs(den) < 1e-9) continue;
      const wx = a.x - o.x;
      const wy = a.y - o.y;
      const t = (wx * ey - wy * ex) / den;
      const s = (wx * u.y - wy * u.x) / den;
      if (t > 1e-6 && s >= -1e-9 && s <= 1 + 1e-9 && (best === null || t < best)) best = t;
    }
  }
  return best;
}

/** The places of a ring of `seats` round `footprint`, in the frame both are in: each seat's line of
 *  sight carried onto the outline. A seat whose line meets no edge has no place. */
export function ringFrames(footprint: Footprint, seats: readonly Seat[]): SeatFrame[] {
  if (!seats.length) return [];
  const polys = footprintOutlines(footprint).map((o) => flatOutline(o));
  const out: SeatFrame[] = [];
  for (const seat of seats) {
    const u = { x: Math.cos(seat.facingDeg * RAD), y: Math.sin(seat.facingDeg * RAD) };
    const t = rayHit({ x: seat.x, y: seat.y }, u, polys);
    if (t === null) continue;
    out.push({ origin: { x: seat.x + u.x * t, y: seat.y + u.y * t }, angleDeg: seat.facingDeg });
  }
  return out;
}

/** The places round one table that is in no block, in the table's own frame. A block's ring is
 *  `ringFrames(block.footprint, blockSeats(…))`, in the block's frame. */
export function seatFrames(t: DesignTable): SeatFrame[] {
  return ringFrames(tableFootprint(t), tableSeats(t));
}

/** A ring's places carried into the room through the frame they were laid in — a table's (or a
 *  block's) position, turn and mirror. The frame is REBUILT in the room from its origin and line of
 *  sight, never mirrored with the table: on a mirrored table the fork is still at the diner's left. */
export function framesInRoom(frames: readonly SeatFrame[], at: { position: Point; rotation: number; mirrored?: boolean }): SeatFrame[] {
  const c = Math.cos(at.rotation * RAD);
  const s = Math.sin(at.rotation * RAD);
  const place = (p: Point): Point => {
    const x = at.mirrored ? -p.x : p.x;
    return { x: at.position.x + x * c - p.y * s, y: at.position.y + x * s + p.y * c };
  };
  return frames.map((f) => {
    const dx = Math.cos(f.angleDeg * RAD) * (at.mirrored ? -1 : 1);
    const dy = Math.sin(f.angleDeg * RAD);
    return { origin: place(f.origin), angleDeg: Math.atan2(dx * s + dy * c, dx * c - dy * s) / RAD };
  });
}

/** The seat frame's axes in the ring's frame: F into the table, R the diner's right. On the plan's
 *  y-down page a diner looking along F has their right hand at F turned a quarter clockwise. */
function axes(f: SeatFrame): { F: Point; R: Point } {
  const F = { x: Math.cos(f.angleDeg * RAD), y: Math.sin(f.angleDeg * RAD) };
  return { F, R: { x: -F.y, y: F.x } };
}

/** A point of the ring's frame in the seat frame. */
export function toSeat(f: SeatFrame, p: Point): Point {
  const { F, R } = axes(f);
  const dx = p.x - f.origin.x;
  const dy = p.y - f.origin.y;
  return { x: dx * R.x + dy * R.y, y: dx * F.x + dy * F.y };
}

/** A point of the seat frame in the ring's frame. */
export function fromSeat(f: SeatFrame, p: Point): Point {
  const { F, R } = axes(f);
  return { x: f.origin.x + p.x * R.x + p.y * F.x, y: f.origin.y + p.x * R.y + p.y * F.y };
}

/** A piece's turn in the ring's frame, plan degrees: its front (+y as drawn) toward the diner. */
export function pieceRotation(f: SeatFrame, piece: Pick<SettingPiece, "rotationDeg">): number {
  return (((f.angleDeg + 90 + piece.rotationDeg) % 360) + 360) % 360;
}

/** The place whose edge point is nearest `p` (ring frame); −1 when there is none. */
export function nearestSeat(frames: readonly SeatFrame[], p: Point): number {
  let best = -1;
  let d = Infinity;
  frames.forEach((f, i) => {
    const e = Math.hypot(f.origin.x - p.x, f.origin.y - p.y);
    if (e < d) {
      d = e;
      best = i;
    }
  });
  return best;
}

/** How many settings a lone table lays: one per place, when it wears a setting with any piece. */
export function settingCount(t: DesignTable): number {
  return t.setting?.pieces.length ? seatFrames(t).length : 0;
}

// ── Presets (4a) ────────────────────────────────────────────────────────────────────────────────

export type SettingPreset = "classic" | "american" | "minimal" | "menu";
export const SETTING_PRESETS: readonly SettingPreset[] = ["classic", "american", "minimal", "menu"];
export const PRESET_LABEL: Record<SettingPreset, string> = { classic: "קלאסי", american: "אמריקאי", minimal: "מינימלי", menu: "עם תפריט" };

/** The piece a preset asks the studio's catalog for. */
export type PresetRole = "charger" | "dinner" | "side" | "fork" | "knife" | "spoon" | "dessert-spoon" | "water" | "wine" | "napkin" | "ring" | "menu";

type Slot = { role: PresetRole; x: number; y: number; rotationDeg?: number; on?: PresetRole; fold?: SettingPiece["fold"] };

/** A plate's radius when the catalog does not say: the starter rows' sizes. */
const PLATE_R: Partial<Record<PresetRole, number>> = { charger: 165, dinner: 135, side: 90 };

function slots(kind: SettingPreset, r: (role: PresetRole) => number): Slot[] {
  // The plate's middle sits its radius in from EDGE_MM, the cutlery beside its rim, the glasses
  // above it to the diner's right.
  if (kind === "american") {
    const R = r("dinner");
    const cy = EDGE_MM + R;
    return [
      { role: "dinner", x: 0, y: cy },
      { role: "napkin", x: -(R + 90), y: cy },
      { role: "fork", x: -(R + 90), y: cy, on: "napkin" },
      { role: "knife", x: R + 35, y: cy },
      { role: "spoon", x: R + 75, y: cy },
      { role: "water", x: R - 10, y: cy + R + 60 },
      { role: "wine", x: R + 70, y: cy + R + 20 },
    ];
  }
  if (kind === "minimal") {
    const R = r("dinner");
    const cy = EDGE_MM + R;
    return [
      { role: "dinner", x: 0, y: cy },
      { role: "napkin", x: 0, y: cy, on: "dinner", fold: "ring" },
      { role: "ring", x: 0, y: cy, on: "napkin" },
      { role: "fork", x: -(R + 30), y: cy },
      { role: "knife", x: R + 30, y: cy },
      { role: "water", x: R - 10, y: cy + R + 60 },
    ];
  }
  const R = r("charger");
  const cy = EDGE_MM + R;
  const classic: Slot[] = [
    { role: "charger", x: 0, y: cy },
    { role: "dinner", x: 0, y: cy, on: "charger" },
    { role: "napkin", x: 0, y: cy, on: "dinner" },
    { role: "fork", x: -(R + 30), y: cy },
    { role: "knife", x: R + 30, y: cy },
    { role: "spoon", x: R + 70, y: cy },
    { role: "dessert-spoon", x: 0, y: cy + R + 25, rotationDeg: 90 },
    { role: "water", x: R - 40, y: cy + R + 60 },
    { role: "wine", x: R + 40, y: cy + R + 20 },
  ];
  return kind === "menu" ? [...classic, { role: "menu", x: 0, y: cy, on: "napkin" }] : classic;
}

/**
 * A preset laid with the studio's rows: `pick` names the row for a role (nothing = that piece is left
 * out), `radiusOf` a plate row's radius in mm when known. Each piece starts של האולם by its category
 * (venueByDefault — DECIDE 9).
 */
export function presetSetting(
  kind: SettingPreset,
  pick: (role: PresetRole) => { variantId: string; categoryId: string } | undefined,
  newId: () => string,
  diameterOf?: (variantId: string) => number | undefined,
): PlaceSetting {
  const rowOf = new Map<PresetRole, { variantId: string; categoryId: string }>();
  const r = (role: PresetRole): number => {
    const row = rowOf.get(role) ?? pick(role);
    const d = row ? diameterOf?.(row.variantId) : undefined;
    return d ? d / 2 : (PLATE_R[role] ?? 135);
  };
  const ids = new Map<PresetRole, string>();
  const pieces: SettingPiece[] = [];
  for (const s of slots(kind, r)) {
    const row = pick(s.role);
    if (!row) continue;
    rowOf.set(s.role, row);
    const id = newId();
    ids.set(s.role, id);
    const on = s.on ? ids.get(s.on) : undefined;
    pieces.push({
      id,
      variantId: row.variantId,
      x: Math.round(s.x),
      y: Math.round(s.y),
      rotationDeg: s.rotationDeg ?? 0,
      ...(venueByDefault(row.categoryId) ? { venue: true } : {}),
      ...(s.fold && s.fold !== "flat" ? { fold: s.fold } : {}),
      ...(on ? { on } : {}),
    });
  }
  return { pieces };
}

/** One place's worth of the set at the studio's prices — the pieces it brings, never the venue's
 *  (SettingPiece.venue). A piece with no price counts nothing. A saved set's own price, when it has
 *  none typed (spec DECIDE 6). */
export function settingPrice(setting: PlaceSetting, priceOf: (variantId: string) => number | undefined): number {
  let sum = 0;
  for (const p of setting.pieces) if (!p.venue) sum += priceOf(p.variantId) ?? 0;
  return sum;
}

// ── The cleaner — a setting reaches the server from a browser ─────────────────────────────────

const MAX_PIECES = 40;
const MAX_MM = 1500;
const FOLDS = new Set(["flat", "ring", "pocket"]);
const id64 = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 64;
const clampMm = (v: number) => Math.max(-MAX_MM, Math.min(MAX_MM, Math.round(v)));

/** A setting as a browser may have sent it, made safe: pieces with a string id and row, finite
 *  numbers held to ±1.5 m, at most 40 of them; anything unknown dropped. None left = no setting. */
export function cleanSetting(v: unknown): PlaceSetting | undefined {
  if (!v || typeof v !== "object" || !Array.isArray((v as PlaceSetting).pieces)) return undefined;
  const raw = v as Record<string, unknown> & { pieces: unknown[] };
  const pieces: SettingPiece[] = [];
  for (const q of raw.pieces) {
    if (pieces.length >= MAX_PIECES) break;
    if (!q || typeof q !== "object") continue;
    const p = q as Record<string, unknown>;
    if (!id64(p.id) || !id64(p.variantId)) continue;
    const x = Number(p.x);
    const y = Number(p.y);
    const rot = Number(p.rotationDeg ?? 0);
    if (typeof p.x !== "number" || typeof p.y !== "number" || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(rot)) continue;
    pieces.push({
      id: p.id,
      variantId: p.variantId,
      x: clampMm(x),
      y: clampMm(y),
      rotationDeg: (((Math.round(rot) % 360) + 360) % 360),
      ...(p.venue === true ? { venue: true } : {}),
      ...(typeof p.fold === "string" && FOLDS.has(p.fold) && p.fold !== "flat" ? { fold: p.fold as SettingPiece["fold"] } : {}),
      ...(id64(p.on) ? { on: p.on } : {}),
    });
  }
  if (!pieces.length) return undefined;
  const ids = new Set(pieces.map((p) => p.id));
  for (const p of pieces) if (p.on && !ids.has(p.on)) delete p.on;
  const spare = raw.spareRate;
  return {
    pieces,
    ...(id64(raw.fromId) ? { fromId: raw.fromId } : {}),
    ...(typeof spare === "number" && Number.isInteger(spare) && spare >= 0 && spare <= 100 ? { spareRate: spare } : {}),
  };
}

// ── Carrying a setting from one table to others ────────────────────────────────────────────────

/** What a pattern, a copy or a worn table set does to the targets' settings — the chair's rule
 *  (carryChair, lib/catalog/chairs.ts): "replace" makes them wear the source's (or none, when it has
 *  none); "add" gives it only to a table without one. Null = nothing to do. */
export function carrySetting(
  from: Pick<DesignTable, "setting">,
  targetIds: string[],
  mode: "add" | "replace",
  targets: readonly Pick<DesignTable, "id" | "setting">[],
): Extract<Action, { type: "setTableSetting" }> | null {
  if (mode === "replace") return targetIds.length ? { type: "setTableSetting", ids: targetIds, setting: from.setting ?? null } : null;
  if (!from.setting) return null;
  const bare = targetIds.filter((id) => !targets.find((t) => t.id === id)?.setting);
  return bare.length ? { type: "setTableSetting", ids: bare, setting: from.setting } : null;
}

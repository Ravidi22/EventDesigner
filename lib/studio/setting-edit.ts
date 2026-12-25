// The edits a designer makes to a PLACE SETTING on the sketch (EVE-132): drop a piece at a seat,
// drag it, swap it, flag it, take it away. Each returns a whole new setting, written to every table
// of the unit by ONE setTableSetting — one undo entry — and laid again at every seat, so what is done
// at one place is done at all of them. Pure; the studio wires them to its gestures.
import { venueByDefault } from "../catalog/categories";
import { formatPrice } from "../catalog/format";
import { changedFromSet, presetSetting, toSeat, wornFrom, type PresetRole, type SeatFrame, type SettingPreset } from "../design-document/place-setting";
import type { Action } from "../design-document/actions";
import type { Product } from "../catalog/types";
import type { DesignTable, PlaceSetting, Point, SettingPiece } from "../design-document/types";

/** A step in the ring's frame as a step in the seat frame (no origin: a delta). */
export function seatDelta(f: SeatFrame, d: Point): Point {
  const o = toSeat(f, f.origin);
  const q = toSeat(f, { x: f.origin.x + d.x, y: f.origin.y + d.y });
  return { x: q.x - o.x, y: q.y - o.y };
}

/** A row dropped at `point` (the ring's frame) in front of the place `frame`. */
export function addPiece(setting: PlaceSetting | undefined, frame: SeatFrame, point: Point, variantId: string, categoryId: string, newId: () => string): PlaceSetting {
  const at = toSeat(frame, point);
  const piece: SettingPiece = { id: newId(), variantId, x: Math.round(at.x), y: Math.round(at.y), rotationDeg: 0, ...(venueByDefault(categoryId) ? { venue: true } : {}) };
  return { ...(setting ?? {}), pieces: [...(setting?.pieces ?? []), piece] };
}

/** Everything standing on `id`, at any depth. */
function carriedBy(pieces: readonly SettingPiece[], id: string): Set<string> {
  const out = new Set<string>([id]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const p of pieces) {
      if (p.on && out.has(p.on) && !out.has(p.id)) {
        out.add(p.id);
        grew = true;
      }
    }
  }
  return out;
}

/** A piece moved by a seat-frame step — with whatever stands on it. */
export function movePiece(setting: PlaceSetting, pieceId: string, dx: number, dy: number): PlaceSetting {
  const moving = carriedBy(setting.pieces, pieceId);
  return { ...setting, pieces: setting.pieces.map((p) => (moving.has(p.id) ? { ...p, x: Math.round(p.x + dx), y: Math.round(p.y + dy) } : p)) };
}

/** A piece taken away; what stood on it stays, on the table. Null when it was the last. */
export function removePiece(setting: PlaceSetting, pieceId: string): PlaceSetting | null {
  const pieces = setting.pieces
    .filter((p) => p.id !== pieceId)
    .map((p) => {
      if (p.on !== pieceId) return p;
      const { on: _, ...rest } = p;
      void _;
      return rest;
    });
  return pieces.length ? { ...setting, pieces } : null;
}

/** A piece's row, flag, fold or turn changed, its place kept. Off and flat are stored as nothing. */
export function patchPiece(setting: PlaceSetting, pieceId: string, patch: Partial<Pick<SettingPiece, "variantId" | "venue" | "fold" | "rotationDeg">>): PlaceSetting {
  return {
    ...setting,
    pieces: setting.pieces.map((p) => {
      if (p.id !== pieceId) return p;
      const next: SettingPiece = { ...p, ...patch };
      if (!next.venue) delete next.venue;
      if (!next.fold || next.fold === "flat") delete next.fold;
      if (patch.rotationDeg !== undefined) next.rotationDeg = ((Math.round(patch.rotationDeg) % 360) + 360) % 360;
      return next;
    }),
  };
}

const across = (p: Product) => p.dimensions.diameterMm ?? p.dimensions.widthMm ?? 0;
const isCharger = (p: Product) => /^תחתי(ת|ות)/.test(p.name.trim()) || across(p) >= 300;
/** The row nearest a size, among those that pass. */
function nearest(rows: readonly Product[], mm: number): Product | undefined {
  return [...rows].sort((a, b) => Math.abs(across(a) - mm) - Math.abs(across(b) - mm))[0];
}

/**
 * The studio's row for a piece a preset asks for (presetSetting's `pick`) — undefined leaves that
 * piece out. Plates by size (a charger is named תחתית or is 30 cm across; a side plate is under
 * 23 cm), cutlery by its kind (MapAppearance.symbolStyle), glasses by name, the rest the first row.
 */
export function presetRow(products: readonly Product[], role: PresetRole): Product | undefined {
  const of = (category: string) => products.filter((p) => p.category === category);
  switch (role) {
    case "charger":
      return nearest(of("plates").filter(isCharger), 330);
    case "dinner":
      return nearest(of("plates").filter((p) => !isCharger(p) && across(p) >= 230), 270) ?? nearest(of("plates").filter((p) => !isCharger(p)), 270);
    case "side":
      return nearest(of("plates").filter((p) => !isCharger(p) && across(p) > 0 && across(p) < 230), 180);
    case "fork":
    case "knife":
    case "spoon":
    case "dessert-spoon":
      return of("cutlery").find((p) => p.appearance?.symbolStyle === role);
    case "water":
      return of("tableware").find((p) => p.name.includes("מים")) ?? of("tableware").find((p) => !p.name.includes("יין"));
    case "wine":
      return of("tableware").find((p) => p.name.includes("יין"));
    case "napkin":
      return of("napkins")[0];
    case "ring":
      return of("napkin-rings")[0];
    case "menu":
      return of("menus")[0];
  }
}

/**
 * A preset laid with the catalog's LIVE rows (EVE-147) — what the sketch's "סט מוכן" and the catalog's
 * set editor both lay. `variantOf` names the variant a row is placed as (the studio's
 * defaultVariantId); a plate's size is its row's. Empty when the catalog has none of the pieces.
 */
export function laidPreset(kind: SettingPreset, products: readonly Product[], newId: () => string, variantOf: (p: Product) => string = (p) => p.id): PlaceSetting {
  const live = products.filter((p) => !p.archived);
  const byVariant = new Map<string, Product>();
  return presetSetting(
    kind,
    (role) => {
      const p = presetRow(live, role);
      if (!p) return undefined;
      const variantId = variantOf(p);
      byVariant.set(variantId, p);
      return { variantId, categoryId: p.category };
    },
    newId,
    (v) => byVariant.get(v)?.dimensions.diameterMm,
  );
}

/**
 * "עדכון הסט" on the sketch (EVE-147, DECIDE 6): the set's row now holds `next`, and the tables of THIS
 * drawing that follow it are `alsoIds` (the table it was changed on, its block) and every table wearing
 * the set unchanged — its recipe before, or an older copy (`changedFromSet`). A table changed on its own
 * keeps its change; another event's tables are in another document. Each follower keeps ITS OWN spare %
 * (review): one setTableSetting per spare, for ONE batch — one undo entry. Empty when nothing follows.
 */
export function retarget(
  tables: readonly Pick<DesignTable, "id" | "setting">[],
  fromId: string,
  oldRecipe: Pick<PlaceSetting, "pieces">,
  next: PlaceSetting,
  alsoIds: readonly string[],
): Extract<Action, { type: "setTableSetting" }>[] {
  const { spareRate: _spare, fromId: _from, fromStamp: _stamp, ...recipe } = next;
  void _spare;
  void _from;
  void _stamp;
  const bySpare = new Map<number | undefined, string[]>();
  for (const t of tables) {
    const also = alsoIds.includes(t.id);
    if (!also && !(t.setting?.fromId === fromId && !changedFromSet(t.setting, oldRecipe))) continue;
    const spare = also ? next.spareRate : t.setting?.spareRate;
    bySpare.set(spare, [...(bySpare.get(spare) ?? []), t.id]);
  }
  return [...bySpare].map(([spare, ids]) => ({
    type: "setTableSetting",
    ids,
    setting: { ...wornFrom(recipe, fromId), ...(spare === undefined ? {} : { spareRate: spare }) },
  }));
}

/** A piece's line in the set editor: whose it is, and — only where no client is looking — its price. */
export function setPieceNote(piece: { venue?: boolean }, price: number | undefined, internal: boolean): string {
  if (piece.venue) return "של האולם";
  if (!internal) return "שלנו";
  return price ? formatPrice(price) : "ללא מחיר";
}

/** The set editor's sum of our pieces per place — null in front of a client (the meeting). */
export function setOursLine(ours: number, internal: boolean): string | null {
  if (!internal) return null;
  return ours > 0 ? `החלקים שלנו: ${formatPrice(ours)} למקום - המחיר כשלא נקבע אחר.` : "לחלקים שלנו אין עדיין מחיר בקטלוג.";
}

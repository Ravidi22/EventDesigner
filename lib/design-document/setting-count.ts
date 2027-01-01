// How many of each piece the place settings bring (EVE-132, spec §Packing and §The quote): the
// packing list, procurement and the quote read the settings through here. Free of geometry and of
// the catalog — a setting is counted by the SEATS its table is set for (DECIDE 10), never by where
// its pieces are drawn — so the pure outputs modules (lib/outputs/aggregate.ts, quote-sections.ts)
// and the server's demand reduction import it without the sketch's footprint code.
import type { DesignDocumentContent, DesignTable, PlaceSetting } from "./types";

/** The packing list's פחת for a setting that names none (DECIDE 8). */
export const DEFAULT_SPARE_RATE = 5;

/** One place's worth of the set at the studio's prices — the pieces it brings, never the venue's
 *  (SettingPiece.venue). A piece with no price counts nothing. A saved set's own price, when it has
 *  none typed (spec DECIDE 6). */
export function settingPrice(setting: PlaceSetting, priceOf: (variantId: string) => number | undefined): number {
  let sum = 0;
  for (const p of setting.pieces) if (!p.venue) sum += priceOf(p.variantId) ?? 0;
  return sum;
}

// ── Counting — the packing list, procurement and the quote (spec §Packing, §The quote) ──────────

/** One ring that wears a setting: a lone table, or a BLOCK once — its first member's copy (as the
 *  sketch draws it), the seats of all its members between them. */
export interface SettingUnit {
  setting: PlaceSetting;
  seats: number;
  tableIds: string[];
}

/** By the seats the table is set for (DECIDE 10, 8a) — the chairs drawn, as the chairs are packed. */
const seatsOfTable = (t: DesignTable): number => Math.max(0, t.seats ?? 0);

/** The setting a ring wears and the member that carries it: the FIRST of its tables, in document
 *  order, with a piece. ONE rule for the sketch, the room, the count and every editor — an editor
 *  that read the unit's first id instead found nothing on a block whose first member was bare, and
 *  a piece dropped there wrote a setting of one piece over the one drawn (review, EVE-132). */
export function unitSetting(tables: readonly DesignTable[], ids: readonly string[]): { setting: PlaceSetting; carrierId: string } | undefined {
  const t = tables.find((x) => ids.includes(x.id) && !!x.setting?.pieces.length);
  return t?.setting ? { setting: t.setting, carrierId: t.id } : undefined;
}

/** Every ring that wears a setting with any piece and seats anyone. */
export function settingUnits(doc: Pick<DesignDocumentContent, "tables">, seatsOf: (t: DesignTable) => number = seatsOfTable): SettingUnit[] {
  const out: SettingUnit[] = [];
  const blocks = new Map<string, DesignTable[]>();
  for (const t of doc.tables) {
    if (!t.groupId) {
      const seats = seatsOf(t);
      if (t.setting?.pieces.length && seats > 0) out.push({ setting: t.setting, seats, tableIds: [t.id] });
      continue;
    }
    const list = blocks.get(t.groupId);
    if (list) list.push(t);
    else blocks.set(t.groupId, [t]);
  }
  for (const members of blocks.values()) {
    const setting = unitSetting(members, members.map((t) => t.id))?.setting;
    const seats = members.reduce((n, t) => n + seatsOf(t), 0);
    if (setting && seats > 0) out.push({ setting, seats, tableIds: members.map((t) => t.id) });
  }
  return out;
}

const addTo = (m: Map<string, number>, k: string, n: number) => m.set(k, (m.get(k) ?? 0) + n);

/** What the settings bring, per catalog row: `pieces` the studio packs (seats × each piece),
 *  `spares` on top of them — the setting's spare % of each row, per ring, rounded up — and `venue`
 *  what the hall lays (never packed, ordered or quoted; the crew card lists it). */
export function settingTotals(
  doc: Pick<DesignDocumentContent, "tables">,
  seatsOf?: (t: DesignTable) => number,
): { pieces: Map<string, number>; spares: Map<string, number>; venue: Map<string, number> } {
  const pieces = new Map<string, number>();
  const spares = new Map<string, number>();
  const venue = new Map<string, number>();
  for (const u of settingUnits(doc, seatsOf)) {
    const own = new Map<string, number>();
    for (const p of u.setting.pieces) addTo(p.venue ? venue : own, p.variantId, u.seats);
    // A venue row's count was added straight into `venue` above; own rows get their spare here.
    const rate = u.setting.spareRate ?? DEFAULT_SPARE_RATE;
    for (const [v, n] of own) {
      addTo(pieces, v, n);
      const extra = Math.ceil((n * rate) / 100);
      if (extra > 0) addTo(spares, v, extra);
    }
  }
  return { pieces, spares, venue };
}

/** What procurement buys for the settings: each studio row, pieces and spares together. */
export function settingRows(doc: Pick<DesignDocumentContent, "tables">, seatsOf?: (t: DesignTable) => number): { variantId: string; quantity: number }[] {
  const { pieces, spares } = settingTotals(doc, seatsOf);
  return [...pieces].map(([variantId, n]) => ({ variantId, quantity: n + (spares.get(variantId) ?? 0) }));
}

/** A setting's pieces as words, ids and the order they were laid in left out: two copies that lay
 *  the same rows at the same spots are the same set. The spare % is no part of it. */
function settingSignature(s: Pick<PlaceSetting, "pieces">): string {
  return s.pieces
    .map((p) => [p.variantId, p.x, p.y, p.rotationDeg, p.venue ? 1 : 0, p.fold ?? "flat"].join(","))
    .sort()
    .join(";");
}

/** Two settings laid the same: the same rows at the same spots, turned, flagged and folded alike — ids,
 *  stacking, the spare share and where it came from aside. The quote's own test of "as saved". */
export function sameSetting(a: Pick<PlaceSetting, "pieces"> | undefined, b: Pick<PlaceSetting, "pieces"> | undefined): boolean {
  if (!a || !b) return a === b;
  return settingSignature(a) === settingSignature(b);
}

/** A short stable name for a signature (FNV-1a), for a line's key. */
function hashOf(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

/** The stamp of a recipe: its signature, hashed — what a worn copy keeps of the set it came from. */
export function settingStamp(s: Pick<PlaceSetting, "pieces">): string {
  return hashOf(settingSignature(s));
}

/** A copy of a saved set, as a table wears it: named by the row and stamped with the recipe worn. */
export function wornFrom(recipe: PlaceSetting, fromId: string): PlaceSetting {
  return { ...recipe, fromId, fromStamp: settingStamp(recipe) };
}

/** Whether a worn copy was CHANGED where it is worn (EVE-147): against the stamp it was worn with, so
 *  an older copy of a set edited since is not "changed"; a copy with no stamp, against `row` now. */
export function changedFromSet(s: Pick<PlaceSetting, "pieces" | "fromStamp" | "fromId">, row: Pick<PlaceSetting, "pieces"> | undefined): boolean {
  if (s.fromStamp) return settingStamp(s) !== s.fromStamp;
  return !sameSetting(s, row);
}

/** The distinct settings of the event, each with the rings that wear it — the crew's cards (one per
 *  kind). Two copies are one kind when they lay the same rows at the same spots; the spare % and
 *  which saved set they came from do not split them. In the order they first appear. */
export function settingKinds(doc: Pick<DesignDocumentContent, "tables">): { key: string; setting: PlaceSetting; units: SettingUnit[]; seats: number }[] {
  const kinds = new Map<string, { key: string; setting: PlaceSetting; units: SettingUnit[]; seats: number }>();
  for (const u of settingUnits(doc)) {
    const key = hashOf(settingSignature(u.setting));
    const k = kinds.get(key);
    if (k) {
      k.units.push(u);
      k.seats += u.seats;
    } else kinds.set(key, { key, setting: u.setting, units: [u], seats: u.seats });
  }
  return [...kinds.values()];
}

/** A saved set (a `place-settings` row) as the quote reads it. */
export interface SettingRowInfo {
  name: string;
  unitPrice?: number;
  setting?: Pick<PlaceSetting, "pieces">;
}

export interface SettingLine {
  /** `set:<row id>` for a set worn as saved, else `set:<hash of its pieces>` — stable while the
   *  setting is, so a quote's hidden/gift choice holds across edits elsewhere. */
  key: string;
  name: string;
  /** The saved set, when worn unchanged. */
  fromId?: string;
  seats: number;
  /** Per place: the set's package price when worn unchanged and it has one, else the sum of the
   *  studio's pieces (`settingPrice`). 0 = nothing priced yet (the line still shows). */
  unitPrice: number;
  /** The one piece it is of the studio's, when it has no other (a napkin and nothing else) and no name. */
  only?: string;
}

/** What of the place settings a quote lists: every set with its napkins inside it ("sets" — how every
 *  quote read before 2027-01-01), the napkins alone, or the napkins AND the rest of each set. */
export type QuotedSettings = "sets" | "napkins" | "both";

/**
 * ONE rule for every reader of the quote (the outputs screen, the client's copy, the AI's): the user,
 * 2027-01-01, "napkins have color that can be picked and should written in the quote the others not must".
 * `chosen` is the quote's own switch (QuoteLayout.sets), untouched = null. Untouched, a drawing begun
 * under the default sets lists its napkins alone, and an OLDER one what it always listed, by the
 * studio's switch — so no price already given moves. Null = nothing of them.
 */
export function quotedSettings(doc: Pick<DesignDocumentContent, "defaultSets">, chosen: boolean | null | undefined, studioOn: boolean): QuotedSettings | null {
  if (chosen === true) return "both";
  if (chosen === false || doc.defaultSets) return "napkins";
  return studioOn ? "sets" : null;
}

/** The quote's lines (5a): ONE per distinct setting worn, × the seats that wear it. A setting of the
 *  venue's pieces only brings nothing to quote and makes no line. `apart` names the pieces that have
 *  lines of their own (the napkins): they are out of a set's sum, and a set of nothing else has a line
 *  only for its package price. */
export function settingLines(
  doc: Pick<DesignDocumentContent, "tables">,
  rowOf: (id: string) => SettingRowInfo | undefined,
  priceOf: (variantId: string) => number | undefined,
  seatsOf?: (t: DesignTable) => number,
  apart: (variantId: string) => boolean = () => false,
): SettingLine[] {
  const lines = new Map<string, SettingLine>();
  let unnamed = 0;
  for (const u of settingUnits(doc, seatsOf)) {
    const ours = u.setting.pieces.filter((p) => !p.venue);
    const { current, worn, row, sig } = wornAs(u.setting, rowOf);
    if (!ours.some((p) => !apart(p.variantId)) && !(ours.length && packageOf(current, row))) continue;
    // Two sets that differ in the napkin alone are ONE line when the napkins have lines of their own.
    const rest = ours.some((p) => apart(p.variantId)) ? settingSignature({ pieces: u.setting.pieces.filter((p) => !apart(p.variantId)) }) : sig;
    const key = current ? `set:${u.setting.fromId}` : worn ? `set:${u.setting.fromId}:${hashOf(rest)}` : `set:${hashOf(rest)}`;
    const line = lines.get(key);
    if (line) {
      line.seats += u.seats;
      continue;
    }
    lines.set(key, {
      key,
      name: current ? row!.name : worn ? `${row!.name} (גרסה קודמת)` : `סט כלי שולחן${unnamed++ ? ` ${unnamed}` : ""}`,
      ...(current ? { fromId: u.setting.fromId } : {}),
      ...(!worn && ours.length === 1 ? { only: ours[0].variantId } : {}),
      seats: u.seats,
      unitPrice: packageOf(current, row) ?? settingPrice({ pieces: u.setting.pieces.filter((p) => !apart(p.variantId)) }, priceOf),
    });
  }
  return [...lines.values()];
}

/** How a worn copy stands to its saved set. Worn unchanged: the set's CURRENT recipe is the set — its
 *  name and package price; an OLDER copy (the row edited since) is priced by its own pieces and named
 *  apart (#86 review), so a quote holding both never shows two lines of one name, nor a package price
 *  for pieces it no longer has. */
function wornAs(setting: PlaceSetting, rowOf: (id: string) => SettingRowInfo | undefined) {
  const sig = settingSignature(setting);
  const row = setting.fromId ? rowOf(setting.fromId) : undefined;
  const worn = !!row?.setting && !changedFromSet(setting, row.setting);
  return { sig, row, worn, current: worn && settingSignature(row!.setting!) === sig };
}

const packageOf = (current: boolean, row: SettingRowInfo | undefined) => (current && row!.unitPrice && row!.unitPrice > 0 ? row!.unitPrice : undefined);

export interface NapkinLine {
  variantId: string;
  quantity: number;
  /** Paid for in its set's package price, which the quote lists beside it. */
  included: boolean;
}

/** The napkins the settings lay, one line a shade: as many as the seats, the spares left out as they are
 *  from every line. `withSets`: the sets are quoted too, so a napkin of a package-priced set is paid
 *  for there. The hall's own napkins (של האולם) are not the studio's to quote. */
export function napkinLines(
  doc: Pick<DesignDocumentContent, "tables">,
  rowOf: (id: string) => SettingRowInfo | undefined,
  isNapkin: (variantId: string) => boolean,
  withSets: boolean,
  seatsOf?: (t: DesignTable) => number,
): NapkinLine[] {
  const lines = new Map<string, NapkinLine>();
  for (const u of settingUnits(doc, seatsOf)) {
    const { current, row } = wornAs(u.setting, rowOf);
    const included = withSets && packageOf(current, row) !== undefined;
    for (const p of u.setting.pieces) {
      if (p.venue || !isNapkin(p.variantId)) continue;
      const key = `${p.variantId}|${included}`;
      const line = lines.get(key);
      if (line) line.quantity += u.seats;
      else lines.set(key, { variantId: p.variantId, quantity: u.seats, included });
    }
  }
  return [...lines.values()];
}

/** A drawing put in place of `was` (a saved sketch loaded, a version brought back), under the rule the
 *  EVENT is under (DesignDocumentContent.defaultSets): one that had tables keeps its own; one that had
 *  none begins now, when what came has tables. */
export function underEventRule(was: Pick<DesignDocumentContent, "tables" | "defaultSets"> | null | undefined, content: DesignDocumentContent): DesignDocumentContent {
  const { defaultSets: _theirs, ...rest } = content;
  void _theirs;
  return (was?.tables.length ? was.defaultSets : content.tables.length > 0) ? { ...rest, defaultSets: true } : rest;
}

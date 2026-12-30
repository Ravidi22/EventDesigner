// AN ADDED TABLE, as a client's proposal may bring it (EVE-225): what the client's own screen can make
// and nothing else. That screen (app/client/events/[id]/client-sketch.tsx) makes a table two ways: a bare
// one of the studio's types, or "one more like this one", a copy of a table of the drawing with what it
// wears. So everything a copy carries (its dressing, what hangs over it, its chairs, its place setting,
// its height) is READ OFF THE STUDIO'S DRAWING. What was sent only says which table it is a copy of,
// which things came with it, and where they stand. A thing no table of the drawing has exactly so is left
// behind, never swapped for one like it (`missing` says so).
//
// Pure, shared by the server (the portal's filter) and the browser (the review) through ./delta.ts,
// and checked there: `npm run check:delta`.
import { ownsItsRail } from "../studio/clipboard";
import { railMoved, type Rail } from "../studio/rail";
import { cleanSetting } from "./setting-clean";
import type { DesignDocumentContent, DesignTable, Placement, Point } from "./types";

/** What the client sets on a table they add. Its type, its size and its counts are held to the catalog
 *  by the portal (lib/client-portal/studio-tables.ts), which has the rows. */
const CLIENT_FIELDS = ["id", "type", "variantId", "number", "position", "rotation", "diameterMm", "widthMm", "depthMm", "sizeMm", "seats", "seated", "unnumbered", "reserve"] as const;
/** What a copy takes from the table it is a copy of, and is known by: one that has any of it otherwise is
 *  not its table. A new field of a table is not carried until it is listed here or in LOOSE_FIELDS. */
const OWN_FIELDS = ["chairVariantId", "setting", "heightMm", "footprint"] as const;
/** …and what it takes as the studio has it now: a look, a place in the stack, a closed side. The studio
 *  changing one of these does not make the copy another table's. */
const LOOSE_FIELDS = ["style", "mirrored", "arranged", "order", "blockedSides"] as const;
type Field = (typeof OWN_FIELDS)[number] | (typeof LOOSE_FIELDS)[number];
/** Read only while it is still the same kind of table: a retype drops them. */
const SHAPE_FIELDS: readonly Field[] = ["blockedSides", "footprint"];

/** Plain data as one string, whatever order its keys are in; an undefined field is no field. */
const textOf = (v: unknown): string =>
  JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x)) ?? "";

/** A thing as its copy has it: without what ties the original to its own place (its table, its group, its
 *  lock, the surface it is laid over), as the studio's paste lets go of them (lib/studio/clipboard.ts). */
function untied(p: Placement): Omit<Placement, "id"> {
  const { id: _i, tableId: _t, over: _o, groupId: _g, compositeId: _c, locked: _l, cover: _v, ...rest } = p;
  void [_i, _t, _o, _g, _c, _l, _v];
  return rest;
}

/** What a thing is, as text: everything about it but where it stands (its place, its turn, its order in the
 *  stack), which the studio may nudge without making it another thing. Nor the frame a trim's sides were
 *  picked in (`blockSidesTurns`): it is kept by table id, and a copy has its own. A rail is compared by its
 *  shape (sameRail). */
function labelOf(p: Placement): string {
  const { position: _p, rotation: _r, mirrored: _m, order: _o, blockSidesTurns: _b, rail: _l, ...rest } = untied(p);
  void [_p, _r, _m, _o, _b, _l];
  return `${p.tableId !== undefined ? "on" : "over"}:${textOf(rest)}`;
}
const spotOf = (p: Placement) => textOf([p.position, p.rotation, !!p.mirrored]);

/** Where a rail of its own points starts: a copy's is the original's, moved. */
function railStart(rail: Rail): Point | null {
  switch (rail.type) {
    case "rod":
      return rail.points[0] ?? null;
    case "run":
      return rail.a;
    case "canopy":
      return rail.outline[0] ?? null;
    case "star":
      return rail.centre;
    case "sail":
      return rail.ties[0]?.p ?? null;
    default:
      return null;
  }
}

/** The studio's rail laid where the sent one starts. */
function railAt(own: Rail, sent: Rail): Rail | null {
  if (own.type !== sent.type) return null;
  const from = railStart(own);
  const to = railStart(sent);
  if (!from || !to || !isPlace(to)) return null;
  return railMoved(own, to.x - from.x, to.y - from.y);
}

/** Two plain values alike, numbers within a millimetre (a moved rail's points are sums). */
function near(a: unknown, b: unknown): boolean {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) <= 1;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return a === b;
  const of = (x: object) => Object.keys(x).filter((k) => (x as Record<string, unknown>)[k] !== undefined);
  const keys = of(a);
  return keys.length === of(b).length && keys.every((k) => near((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

function sameRail(sent: Placement, own: Placement): boolean {
  if (!sent.rail || !own.rail) return !sent.rail && !own.rail;
  try {
    const moved = railAt(own.rail, sent.rail);
    return !!moved && near(moved, sent.rail);
  } catch {
    return false; // a sent rail that is not one
  }
}

interface Worn {
  p: Placement;
  exact: string;
  spot: string;
}
interface Source {
  table: DesignTable;
  worn: Worn[];
}

/** Every table of a drawing with what a copy of it would bring. Never a FLOWER AREA (EVE-211), nor an item
 *  of a row the drawing's areas are filled with; nor a thing on a wall or another thing's side, which no copy takes. */
const sources = new WeakMap<DesignDocumentContent, { tables: Source[]; mixes: Set<string> }>();
const stays = (p: Placement, mixes: ReadonlySet<string>) => "flowerArea" in p || mixes.has(p.variantId) || !!p.span || (!!p.rail && !ownsItsRail(p));
function sourcesOf(doc: DesignDocumentContent): { tables: Source[]; mixes: Set<string> } {
  const kept = sources.get(doc);
  if (kept) return kept;
  const mixes = new Set(doc.placements.filter((p) => p.flowerArea).map((p) => p.variantId));
  const byTable = new Map<string, Worn[]>();
  for (const p of doc.placements) {
    const on = p.tableId ?? p.over;
    if (on === undefined || stays(p, mixes)) continue;
    byTable.set(on, [...(byTable.get(on) ?? []), { p, exact: labelOf(p), spot: spotOf(p) }]);
  }
  const out = { tables: doc.tables.map((table) => ({ table, worn: byTable.get(table.id) ?? [] })), mixes };
  sources.set(doc, out);
  return out;
}

/** Which of a table's things each sent one is: the same thing where it was sent, else the same thing
 *  elsewhere on the table. Each is used once, so a copy never brings more of anything than its table has.
 *  `inPlace`: how many stand where they were sent. */
function pair(sent: readonly Worn[], worn: readonly Worn[]): { of: Map<Worn, Placement>; inPlace: number } {
  const left = [...worn];
  const of = new Map<Worn, Placement>();
  const take = (same: (s: Worn, w: Worn) => boolean) => {
    for (const s of sent) {
      if (left.length === 0) return;
      if (of.has(s)) continue;
      const i = left.findIndex((w) => s.exact === w.exact && same(s, w));
      if (i >= 0) of.set(s, left.splice(i, 1)[0].p);
    }
  };
  take((s, w) => s.spot === w.spot && sameRail(s.p, w.p));
  const inPlace = of.size;
  take((s, w) => sameRail(s.p, w.p));
  return { of, inPlace };
}

/** Further than any plan reaches, mm (a thousand kilometres): past it a number is not a place on one. */
const FAR_MM = 1e9;
export const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
/** A point a thing can stand at. */
export const isPlace = (v: unknown): v is Point => {
  const p = v as Point | null | undefined;
  return !!p && finite(p.x) && finite(p.y) && Math.abs(p.x) <= FAR_MM && Math.abs(p.y) <= FAR_MM;
};
/** A turn, in degrees. */
export const isTurn = (v: unknown): v is number => finite(v) && Math.abs(v) <= 1e6;

/** The table `sent` (one `proposed` adds) and what comes with it, as copies of what `base` has. `missing`:
 *  it was sent wearing something no one table of `base` accounts for, which stays behind — a copy of a
 *  table the studio has since changed or taken away. */
export function addedTable(base: DesignDocumentContent, proposed: DesignDocumentContent, sent: DesignTable): { table: DesignTable; placements: Placement[]; missing: boolean } {
  const { tables: candidates, mixes } = sourcesOf(base);
  const seen = new Set<string>();
  const asked: Worn[] = [];
  for (const p of proposed.placements) {
    if (p.tableId !== sent.id && p.over !== sent.id) continue;
    if (typeof p.id !== "string" || !p.id || seen.has(p.id) || stays(p, mixes)) continue;
    seen.add(p.id);
    asked.push({ p, exact: labelOf(p), spot: spotOf(p) });
  }
  const textIn = (t: DesignTable, f: Field) => textOf(f === "setting" ? cleanSetting(t.setting) : t[f]);
  const sentFields = (list: readonly Field[]) => list.filter((f) => sent[f] !== undefined).map((f) => ({ f, text: textIn(sent, f) }));
  const own = sentFields(OWN_FIELDS);
  const loose = sentFields(LOOSE_FIELDS);
  const offers = (t: DesignTable, f: Field) => t[f] !== undefined && (t.variantId === sent.variantId || !SHAPE_FIELDS.includes(f));
  const has = (t: DesignTable, { f, text }: { f: Field; text: string }) => offers(t, f) && textIn(t, f) === text;

  // The table it is a copy of: the one that wears the most of what was sent, then the most like it.
  let best: { source: Source; of: Map<Worn, Placement>; score: number[] } | null = null;
  for (const source of candidates) {
    const { of, inPlace } = pair(asked, source.worn);
    const count = (list: typeof own) => list.filter((x) => has(source.table, x)).length;
    const score = [of.size, count(own), inPlace + count(loose)];
    const at = best ? score.findIndex((n, i) => n !== best!.score[i]) : 0;
    if (!best || (at >= 0 && score[at] > best.score[at])) best = { source, of, score };
  }

  const table: Record<string, unknown> = {};
  for (const f of CLIENT_FIELDS) if (sent[f] !== undefined) table[f] = sent[f];
  const from = best?.source.table;
  let missing = asked.length > (best?.of.size ?? 0);
  for (const x of own) {
    if (from && has(from, x)) table[x.f] = from[x.f];
    else missing = true;
  }
  // The looser ones as its table has them now — if it is known to be its table by something it wears.
  const known = !missing && asked.length + own.length > 0;
  for (const x of loose) if (from && (known ? offers(from, x.f) : has(from, x))) table[x.f] = from[x.f];
  // Where its things stand is the studio's too, and so is whether they stand there by hand.
  if (from && [...(best?.of.values() ?? [])].some((p) => p.tableId !== undefined)) {
    delete table.arranged;
    if (from.arranged !== undefined) table.arranged = from.arranged;
  }

  const placements = asked.flatMap((s): Placement[] => {
    const own = best?.of.get(s);
    if (!own) return [];
    const { p } = s;
    if (own.tableId !== undefined) {
      // A trim's frame names tables by id: the copy's for its own, as the clipboard has it.
      const turns = own.blockSidesTurns && Object.fromEntries(Object.entries(own.blockSidesTurns).map(([id, t]) => [id === own.tableId ? sent.id : id, t]));
      return [{ ...untied(own), id: p.id, tableId: sent.id, ...(turns ? { blockSidesTurns: turns } : {}) }];
    }
    // Where it hangs is a point in the room, which the client's screen moved with the table.
    const { mirrored: _m, ...rest } = untied(own);
    void _m;
    const position = isPlace(p.position) ? { x: p.position.x, y: p.position.y } : sent.position;
    const rail = own.rail && p.rail ? railAt(own.rail, p.rail) : null;
    return [{ ...rest, id: p.id, over: sent.id, position, rotation: isTurn(p.rotation) ? p.rotation : own.rotation, ...(p.mirrored === true ? { mirrored: true } : {}), ...(rail ? { rail } : {}) }];
  });
  return { table: table as unknown as DesignTable, placements, missing };
}

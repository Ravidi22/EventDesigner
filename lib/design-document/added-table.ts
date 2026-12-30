// AN ADDED TABLE, as a client's proposal may bring it (EVE-225): what the client's own screen can make
// and nothing else. That screen (app/client/events/[id]/client-sketch.tsx) makes a table two ways: a bare
// one of the studio's types, or "one more like this one", a copy of a table of the drawing with what it
// wears. So everything a copy carries (its dressing, what hangs over it, its chairs, its place setting,
// its height) is READ OFF THE STUDIO'S DRAWING. What was sent only says which table it is a copy of,
// which things came with it, and where they stand.
//
// Pure, shared by the server (the portal's filter) and the browser (the review) through ./delta.ts,
// and checked there: `npm run check:delta`.
import type { DesignDocumentContent, DesignTable, Placement } from "./types";

/** What the client sets on a table they add. Its type, its size and its counts are held to the catalog
 *  by the portal (lib/client-portal/studio-tables.ts), which has the rows. */
const CLIENT_FIELDS = ["id", "type", "variantId", "number", "position", "rotation", "diameterMm", "widthMm", "depthMm", "sizeMm", "seats", "seated"] as const;
/** What a copy takes from the table it is a copy of. A new field of a table is not carried until it is
 *  listed here. */
const COPIED_FIELDS = ["unnumbered", "reserve", "chairVariantId", "style", "mirrored", "heightMm", "arranged", "setting", "order"] as const;
/** …and these only while it is still the same kind of table: a retype drops them. */
const SHAPE_FIELDS = ["blockedSides", "footprint"] as const;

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

/** Which thing it is, and exactly how it is. What hangs over a table goes where the table goes, so its
 *  place says nothing about which table it was copied with. */
function labelOf(p: Placement): { kind: string; exact: string } {
  const kind = `${p.tableId !== undefined ? "on" : "over"}:${p.variantId}`;
  const { position, rotation, mirrored, ...rest } = untied(p);
  return { kind, exact: kind + textOf(p.tableId !== undefined ? { position, rotation, mirrored, ...rest } : rest) };
}

interface Worn {
  p: Placement;
  kind: string;
  exact: string;
}
interface Source {
  table: DesignTable;
  worn: Worn[];
}

/** Every table of a drawing with what a copy of it would bring. Never a FLOWER AREA (EVE-211), nor an item
 *  of a row the drawing's areas are filled with; nor a thing on a wall or a rail, which no copy takes. */
const sources = new WeakMap<DesignDocumentContent, Source[]>();
function sourcesOf(doc: DesignDocumentContent): Source[] {
  const kept = sources.get(doc);
  if (kept) return kept;
  const mixes = new Set(doc.placements.filter((p) => p.flowerArea).map((p) => p.variantId));
  const byTable = new Map<string, Worn[]>();
  for (const p of doc.placements) {
    const on = p.tableId ?? p.over;
    if (on === undefined || mixes.has(p.variantId) || p.rail || p.span) continue;
    byTable.set(on, [...(byTable.get(on) ?? []), { p, ...labelOf(p) }]);
  }
  const out = doc.tables.map((table) => ({ table, worn: byTable.get(table.id) ?? [] }));
  sources.set(doc, out);
  return out;
}

/** Which of a table's things each sent one is: the very same one first, else one of the same row. Each is
 *  used once, so a copy never brings more of anything than its table has. */
function pair(sent: readonly Worn[], worn: readonly Worn[]): { of: Map<Worn, Placement>; exact: number } {
  const left = [...worn];
  const of = new Map<Worn, Placement>();
  const take = (same: (s: Worn, w: Worn) => boolean) => {
    for (const s of sent) {
      if (left.length === 0) return;
      if (of.has(s)) continue;
      const i = left.findIndex((w) => same(s, w));
      if (i >= 0) of.set(s, left.splice(i, 1)[0].p);
    }
  };
  take((s, w) => s.exact === w.exact);
  const exact = of.size;
  take((s, w) => s.kind === w.kind);
  return { of, exact };
}

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** The table `sent` (one `proposed` adds) and what comes with it, as copies of what `base` has. */
export function addedTable(base: DesignDocumentContent, proposed: DesignDocumentContent, sent: DesignTable): { table: DesignTable; placements: Placement[] } {
  const seen = new Set<string>();
  const asked: Worn[] = [];
  for (const p of proposed.placements) {
    if (p.tableId !== sent.id && p.over !== sent.id) continue;
    if (typeof p.id !== "string" || seen.has(p.id)) continue;
    seen.add(p.id);
    asked.push({ p, ...labelOf(p) });
  }
  const fields = [...COPIED_FIELDS, ...SHAPE_FIELDS].filter((f) => sent[f] !== undefined).map((f) => ({ f, text: textOf(sent[f]) }));

  // The table it is a copy of: the one that wears the most of what was sent, then the most like it.
  let best: { source: Source; of: Map<Worn, Placement>; score: number[] } | null = null;
  for (const source of sourcesOf(base)) {
    const { of, exact } = pair(asked, source.worn);
    const alike = fields.filter(({ f, text }) => textOf(source.table[f]) === text).length;
    const score = [exact, of.size, alike, source.table.variantId === sent.variantId ? 1 : 0];
    const at = best ? score.findIndex((n, i) => n !== best!.score[i]) : 0;
    if (!best || (at >= 0 && score[at] > best.score[at])) best = { source, of, score };
  }

  const table: Record<string, unknown> = {};
  for (const f of CLIENT_FIELDS) if (sent[f] !== undefined) table[f] = sent[f];
  const from = best?.source.table;
  const sameKind = from?.variantId === sent.variantId;
  for (const { f } of fields) {
    if (from?.[f] !== undefined && (sameKind || !(SHAPE_FIELDS as readonly string[]).includes(f))) table[f] = from[f];
  }

  const placements = asked.flatMap((s): Placement[] => {
    const own = best?.of.get(s);
    if (!own) return [];
    const { p } = s;
    if (own.tableId !== undefined) return [{ ...untied(own), id: p.id, tableId: sent.id }];
    // Where it hangs is a point in the room, which the client's screen moved with the table.
    const { mirrored: _m, ...rest } = untied(own);
    void _m;
    const position = finite(p.position?.x) && finite(p.position?.y) ? { x: p.position.x, y: p.position.y } : sent.position;
    return [{ ...rest, id: p.id, over: sent.id, position, rotation: finite(p.rotation) ? p.rotation : own.rotation, ...(p.mirrored === true ? { mirrored: true } : {}) }];
  });
  return { table: table as unknown as DesignTable, placements };
}

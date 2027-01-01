// THE QUOTE IS READ BY AREA, NOT BY CATALOG CATEGORY — and in the client's words, not the catalog's.
//
// A client reads a quote the way the designer walks them through the event: the חופה, the path, the
// seventeen rectangular tables and what stands on each, the bar, the ceiling, the chairs. The first
// quote this app printed grouped everything by catalog category (מפות, פמוטים, כיסאות…) — an
// inventory, in which a client could not find "the round tables" anywhere. The studios' own Word
// quotes are organised the other way and always were.
//
// Every section is DERIVED from the drawing, so it cannot drift from the plan — which is the one
// thing a hand-typed quote always gets wrong (two entrance tables in the spec, four in the prices):
//
//   • a zone the event occupies other than its main room (the חופה, the path) → one section, all of it
//   • in the main room, one section per TABLE KIT — units carrying identical dressing on the same
//     kind of table (lib/outputs/table-kits.ts) — titled by count and shape ("17 שולחנות מלבניים"),
//     listing what ONE table carries, and naming the chairs round it
//   • the room's own floor items (bars, rugs, curtains) and its ceiling
//   • the chairs, one line per kind, summed over the whole event
//   • a COMPOSITE placed as one thing (EVE-125) is ONE line of its catalog row, at the row's own price,
//     standing where it stands — its tables, items and chairs are in it, never in a kit or the chairs
//
// What a CLIENT does not read, and so is not here:
//   • the tables themselves — the venue's furniture, not the design. A table's catalog name is also
//     its size ("שולחן מלבן 240×120"), and sizes mean nothing to a couple.
//   • a stage's decks, stairs and skirt — a stage is ONE line, "תוספת במה", priced as the sum of
//     everything it is built from (lib/design-document/stage.ts), with what it includes in words.
import type { DesignDocumentContent, DesignTable, Placement } from "@/lib/design-document/types";
import { broughtRodMm, measureTotals, type MeasureContext, type MeasureUnit } from "@/lib/design-document/measure";
import { layStage } from "@/lib/design-document/stage";
import type { NumberedUnit } from "@/lib/design-document/groups";
import { tableKits } from "./table-kits";
import { partsKey, splitComposites, type CountedComposite } from "@/lib/design-document/composites";
import { compositeParts, compositionDoc, partsDifference, pricedParts, roomless } from "./composites";
import type { QuoteLookup } from "./quote";
import { settingLines, napkinLines, type QuotedSettings, type SettingRowInfo } from "@/lib/design-document/setting-count";

export type SectionKind = "zone" | "kit" | "floor" | "ceiling" | "settings" | "chairs" | "extras" | "category";

export interface SectionLine {
  /** `${section}|${variant}` — what the designer's hide/gift choices name. */
  key: string;
  variantId: string;
  productId: string;
  label: string;
  /** The whole event's amount of it in this section. */
  quantity: number;
  /** In a kit: what ONE table carries. The bullet reads per table; the price multiplies the total. */
  perUnit?: number;
  priceUnit: MeasureUnit;
  unitPrice?: number;
  lineTotal: number;
  priced: boolean;
  /** Priced, but some of what it sums has no price (a stage whose skirt row has none). */
  partial?: boolean;
  /** Said after the label, in words: "כולל מדרגות וחצאית". */
  detail?: string;
  /** What the studio wrote that it includes (Product.quoteIncludes); read instead of `detail`. */
  includes?: string;
  /** Its catalog category, for the quote by category (lib/quotes/by-category.ts). */
  categoryId?: string;
  categoryOrder: number;
}

export interface QuoteSection {
  /** Stable across edits: zone:<id>, kit:<first table id>, floor, ceiling, chairs, extras. The
   *  designer's titles, notes and photos are keyed on it. */
  key: string;
  kind: SectionKind;
  title: string;
  lines: SectionLine[];
  /** A kit's lines are what ONE table carries ("על כל שולחן:"). */
  perTable?: boolean;
  /** A kit's chairs, by name — "נפוליאון · זהב". Said, not priced: the chairs section prices them. */
  seating?: string[];
}

export interface SectionZone {
  id: string;
  name: string;
  /** The event's document narrowed to what stands in this zone (lib/outputs/zone-sheets.ts). */
  doc: DesignDocumentContent;
}

export interface SectionOptions {
  lookup: QuoteLookup;
  ctx?: MeasureContext;
  /** One per zone with something in it. Absent or one → the whole event is one room. */
  zones?: SectionZone[];
  /** The chair round a table (lib/catalog/chairs.ts) — injected so this file stays catalog-free. */
  chairOf?: (table: DesignTable) => string | undefined;
  /** The place settings (EVE-132): the saved sets and the pieces' prices, and what of them is listed
   *  (setting-count.ts quotedSettings). ABSENT = nothing — no setting line reaches the quote. */
  settings?: { rowOf: (id: string) => SettingRowInfo | undefined; priceOf: (variantId: string) => number | undefined; show?: QuotedSettings };
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Category id of the hung items that read as part of the ROOM, not the ceiling: a curtain is
 *  drawn on the ceiling layer because it hangs, but a client thinks of it beside the bar and rug. */
const ROOM_ON_CEILING = new Set(["curtains"]);
// An LED strip rides a rail as a curtain does (spec 2026-11-07 §7.1) and lights the room's walls and
// edges — the client reads it with the room, by the metre of its lines.
ROOM_ON_CEILING.add("led-strips");

/** What a stage includes, said in words, by the catalog category of its parts. */
const STAGE_PARTS: Record<string, string> = {
  "stage-stairs": "מדרגות",
  "stage-skirts": "חצאית",
  "stage-benches": "בנקט",
  "stage-barriers": "מעקה",
  "stage-backdrops": "קיר רקע",
  "stage-ramps": "רמפה",
  "stage-surfaces": "ציפוי",
};

// ── Table words ────────────────────────────────────────────────────────────────────────────────

/** Singular and plural adjective for a table's shape. Keys are what is left of a table type or name
 *  once its size and the word "שולחן" are taken off. */
const SHAPES: Record<string, [string, string]> = {
  round: ["עגול", "עגולים"],
  rectangle: ["מלבני", "מלבניים"],
  square: ["מרובע", "מרובעים"],
  עגול: ["עגול", "עגולים"],
  מלבן: ["מלבני", "מלבניים"],
  מלבני: ["מלבני", "מלבניים"],
  מרובע: ["מרובע", "מרובעים"],
  ריבועי: ["מרובע", "מרובעים"],
  מעוגל: ["מעוגל", "מעוגלים"],
  "מעוגל צד": ["מעוגל צד", "מעוגלי צד"],
  אובלי: ["אובלי", "אובליים"],
  אליפסה: ["אליפסה", "אליפסה"],
};

/** "שולחן מלבן 240×120" → ["מלבני", "מלבניים"]; an unknown word is kept as it is, size removed. */
export function tableShapeWords(type: string): [string, string] {
  const bare = type
    .replace(/[\d.,]+\s*[×xX*/]\s*[\d.,]+/g, " ")
    .replace(/\d+([.,]\d+)?\s*(ס["״]?מ|מ["׳']|cm|m)?/gi, " ")
    .replace(/^\s*(שולחן|שולחנות)(?=\s|$)\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!bare) return ["", ""];
  return SHAPES[bare] ?? SHAPES[bare.toLowerCase()] ?? [bare, bare];
}

/** "17 שולחנות מלבניים", "שולחן אביר", "שולחן ראש", "שולחן עגול". */
export function kitName(units: readonly NumberedUnit[], tables: readonly DesignTable[]): string {
  const n = units.length;
  // A head table first: two tables pushed together for the couple are their head table, not a
  // knights' table.
  if (n === 1 && !units[0].unnumbered && units[0].number === 0) return "שולחן ראש";
  if (units.every((u) => u.tableIds.length > 1)) return n === 1 ? "שולחן אביר" : `${n} שולחנות אביר`;
  const [one, many] = tableShapeWords(tables[0]?.type ?? "");
  if (n === 1) return one ? `שולחן ${one}` : "שולחן";
  return many ? `${n} שולחנות ${many}` : `${n} שולחנות`;
}

// ── Lines ──────────────────────────────────────────────────────────────────────────────────────

function linesOf(sectionKey: string, totals: Map<string, number>, opts: SectionOptions, units = 1): SectionLine[] {
  const out: SectionLine[] = [];
  for (const [variantId, quantity] of totals) {
    if (quantity <= 0) continue;
    const info = opts.lookup(variantId);
    if (!info) continue;
    out.push({
      key: `${sectionKey}|${variantId}`,
      variantId,
      productId: info.productId,
      label: info.label,
      quantity,
      perUnit: units > 1 ? round2(quantity / units) : undefined,
      priceUnit: info.priceUnit ?? "unit",
      unitPrice: info.unitPrice,
      lineTotal: round2((info.unitPrice ?? 0) * quantity),
      priced: typeof info.unitPrice === "number",
      ...(info.includes ? { includes: info.includes } : {}),
      categoryId: info.categoryId,
      categoryOrder: info.categoryOrder,
    });
  }
  return out.sort((a, b) => a.categoryOrder - b.categoryOrder || a.label.localeCompare(b.label, "he"));
}

function addTo(map: Map<string, number>, variantId: string, amount: number) {
  map.set(variantId, round2((map.get(variantId) ?? 0) + amount));
}

const ctxOf = (opts: SectionOptions): MeasureContext => opts.ctx ?? { unitOf: (v) => opts.lookup(v)?.priceUnit ?? "unit" };

/** Every stage among `placements` as ONE line: "תוספת במה", priced as the sum of the decks, stairs,
 *  skirt and finishes it is built from, saying what it includes. */
function stagesLine(sectionKey: string, doc: DesignDocumentContent, stages: Placement[], opts: SectionOptions): SectionLine | null {
  if (stages.length === 0) return null;
  const parts = measureTotals({ ...doc, tables: [], placements: stages }, ctxOf(opts));
  let total = 0;
  let priced = 0;
  let unpriced = 0;
  const includes = new Set<string>();
  for (const [variantId, quantity] of parts) {
    const info = opts.lookup(variantId);
    if (!info) continue;
    const word = STAGE_PARTS[info.categoryId];
    if (word) includes.add(word);
    if (typeof info.unitPrice === "number") {
      total += info.unitPrice * quantity;
      priced++;
    } else unpriced++;
  }
  // A rim piece the studio does not have yet (a quarter-round, a curved deck) has no price either:
  // the line is a partial sum until the piece is in the catalog.
  const deckOf = ctxOf(opts).deckOf;
  if (deckOf && stages.some((p) => p.stage && layStage(p.stage, deckOf).missing.length > 0)) unpriced++;
  const n = stages.reduce((s, p) => s + p.quantity, 0);
  const words = [...includes];
  const detail = words.length ? `כולל ${words.length === 1 ? words[0] : `${words.slice(0, -1).join(", ")} ו${words[words.length - 1]}`}` : undefined;
  return {
    key: `${sectionKey}|stages`,
    variantId: stages[0].variantId,
    productId: opts.lookup(stages[0].variantId)?.productId ?? "",
    label: n === 1 ? "תוספת במה" : "תוספת במות",
    quantity: n,
    priceUnit: "unit",
    unitPrice: priced ? round2(total / n) : undefined,
    lineTotal: round2(total),
    priced: priced > 0,
    partial: priced > 0 && unpriced > 0,
    detail,
    categoryId: "stages",
    categoryOrder: -1,
  };
}

/** Lines for loose things standing in a place (not on a table): stages folded into one line. */
function placeLines(sectionKey: string, doc: DesignDocumentContent, placements: Placement[], opts: SectionOptions): SectionLine[] {
  const stages = placements.filter((p) => p.stage);
  const rest = placements.filter((p) => !p.stage);
  const lines = withAisles(withRods(linesOf(sectionKey, measureTotals({ ...doc, tables: [], placements: rest }, ctxOf(opts)), opts), rest, opts), rest, opts);
  const stage = stagesLine(sectionKey, doc, stages, opts);
  return stage ? [stage, ...lines] : lines;
}

/** A curtain on a free-standing ROD brings its rod (spec 2026-11-07 §6.2, the stage's skirt
 *  pattern): measureTotals billed the rod's metres to the studio's rod row; here they are folded into
 *  the CURTAIN's line — its total, and "כולל מוט 6 מ׳" in words — and the rod row's own line goes.
 *  With no rod row (or one with no price) the curtain's line says it is partial. */
function withRods(lines: SectionLine[], placements: Placement[], opts: SectionOptions): SectionLine[] {
  const ctx = ctxOf(opts);
  // What each curtain BRINGS — a bare rod (a placement of the rod's own row) is its own line.
  const rodMm = new Map<string, number>();
  for (const p of placements) {
    const mm = broughtRodMm(p, ctx) * p.quantity;
    if (mm > 0) rodMm.set(p.variantId, (rodMm.get(p.variantId) ?? 0) + mm);
  }
  if (rodMm.size === 0) return lines;
  const rod = ctx.rodOf?.();
  const rodInfo = rod ? opts.lookup(rod) : undefined;
  const rodUnit = rod ? ctx.unitOf(rod) : "m";
  const price = typeof rodInfo?.unitPrice === "number" ? rodInfo.unitPrice : undefined;
  let folded = 0;
  const out = lines.map((l) => {
    const mm = rodMm.get(l.variantId);
    if (!mm || l.variantId === rod) return l;
    const count = placements.filter((p) => p.variantId === l.variantId && broughtRodMm(p, ctx) > 0).reduce((n, p) => n + p.quantity, 0);
    const amount = rodUnit === "unit" ? count : round2(mm / 1000);
    if (rod) folded += amount;
    const metres = (mm / 1000).toFixed(mm % 1000 === 0 ? 0 : 1);
    return {
      ...l,
      lineTotal: round2(l.lineTotal + (price ?? 0) * (rod ? amount : 0)),
      partial: l.partial || !rod || price === undefined,
      detail: [l.detail, `כולל מוט ${metres} מ׳`].filter(Boolean).join(" · "),
    };
  });
  // The rod row's own line keeps only what was NOT folded (a rod someone placed on its own).
  return out.flatMap((l) => {
    if (!rod || l.variantId !== rod || folded <= 0) return [l];
    const quantity = round2(l.quantity - folded);
    return quantity > 0 ? [{ ...l, quantity, lineTotal: round2((l.unitPrice ?? 0) * quantity) }] : [];
  });
}

/** AN AISLE is one line (lib/catalog/aisle.ts — the stage's pattern, and the rod's): measureTotals
 *  counted N of the piece that lines it (and of that piece's vase) under those rows; here they are
 *  folded into the AISLE's line — its total, and "14 × קופסת ורדים" in words — and the piece's own line
 *  keeps only what stands on the plan by itself. An aisle whose row has no price of its own is priced
 *  by what lines it; a piece with no price leaves the line partial. */
function withAisles(lines: SectionLine[], placements: Placement[], opts: SectionOptions): SectionLine[] {
  const ctx = ctxOf(opts);
  if (!ctx.aisleOf) return lines;
  // Per aisle row: what its placements bring, by the row brought.
  const brought = new Map<string, Map<string, number>>();
  for (const p of placements) {
    for (const part of ctx.aisleOf(p) ?? []) {
      const mine = brought.get(p.variantId) ?? new Map<string, number>();
      mine.set(part.variantId, (mine.get(part.variantId) ?? 0) + part.count * p.quantity);
      brought.set(p.variantId, mine);
    }
  }
  if (brought.size === 0) return lines;
  const folded = new Map<string, number>();
  const out = lines.map((l) => {
    const parts = brought.get(l.variantId);
    if (!parts) return l;
    let extra = 0;
    let unpriced = 0;
    const words: string[] = [];
    for (const [variantId, count] of parts) {
      const info = opts.lookup(variantId);
      folded.set(variantId, (folded.get(variantId) ?? 0) + count);
      if (typeof info?.unitPrice === "number") extra += info.unitPrice * count;
      else unpriced++;
      if (info) words.push(`${count} × ${info.label}`);
    }
    const lineTotal = round2(l.lineTotal + extra);
    const priced = l.priced || unpriced < parts.size;
    return {
      ...l,
      lineTotal,
      priced,
      // The price of one (or of a metre) is the whole of it over its amount — what an itemised quote prints.
      unitPrice: priced && l.quantity > 0 ? round2(lineTotal / l.quantity) : l.unitPrice,
      partial: l.partial || (priced && unpriced > 0) || undefined,
      detail: [l.detail, ...words].filter(Boolean).join(" · "),
    };
  });
  // A piece's own line keeps only what was NOT folded into an aisle.
  return out.flatMap((l) => {
    const taken = brought.has(l.variantId) ? 0 : (folded.get(l.variantId) ?? 0);
    if (taken <= 0) return [l];
    const quantity = round2(l.quantity - taken);
    return quantity > 0 ? [{ ...l, quantity, lineTotal: round2((l.unitPrice ?? 0) * quantity) }] : [];
  });
}

/** What a composite line says it includes: its parts in words, the tables aside — a client never reads a
 *  table row, and its name is a size (see the head of this file). The first ten, then "ועוד". */
const INCLUDES_MAX = 10;

/**
 * Placed COMPOSITES as lines (EVE-125; lib/design-document/composites.ts): ONE line per composite row,
 * its copies counted — at the row's own price (the package price the studio typed), or, with none, at
 * what its parts add up to. What stands in a copy NOW is what it is: one changed since it was placed (a
 * candle taken off its table, its chairs swapped) is still the row, at its price plus or minus what
 * changed at the parts' prices, on a line of its own. The difference is taken with both sides standing
 * in no room (`roomless`), so what nobody changed cancels exactly.
 */
function compositeLines(sectionKey: string, list: readonly CountedComposite[], opts: SectionOptions): SectionLine[] {
  const ctx = ctxOf(opts);
  const bare = roomless(ctx);
  const priceOf = (v: string) => opts.lookup(v)?.unitPrice;
  const lines = new Map<string, SectionLine>();
  for (const c of list) {
    const info = opts.lookup(c.productId);
    const recipe = info?.composition;
    if (!info || !recipe) continue;
    const changed = partsKey(c.doc) !== partsKey(recipe);
    // A changed copy's line is keyed by the copy itself, not by what it holds: the layout's hidden and
    // מתנה marks are stored by line key (lib/quotes/layout.ts), and moving a lamp on that copy must not
    // drop them. Two copies changed alike are two lines — each is its own thing now.
    const key = `${sectionKey}|composite:${c.productId}${changed ? `:${c.id}` : ""}`;
    const hit = lines.get(key);
    if (hit) {
      hit.quantity += 1;
      hit.lineTotal = round2((hit.unitPrice ?? 0) * hit.quantity);
      continue;
    }
    const now = compositeParts(c.doc, ctx, opts.chairOf);
    let unitPrice: number | undefined;
    let partial = false;
    if (info.unitPrice !== undefined) {
      unitPrice = info.unitPrice;
      if (changed) {
        const was = compositeParts(compositionDoc(recipe), bare, opts.chairOf).parts;
        const diff = pricedParts(partsDifference(compositeParts(c.doc, bare, opts.chairOf).parts, was), priceOf);
        unitPrice = round2(unitPrice + diff.total);
        partial = diff.partial;
      }
    } else {
      // Priced standing in no room too, as the package difference is: what a part stretched along a
      // wall measures here is the crew's business (the packing list), not the price of the row — and
      // the copies merged on one line must all cost what the first one did.
      const sum = pricedParts(compositeParts(c.doc, bare, opts.chairOf).parts, priceOf);
      unitPrice = sum.priced ? sum.total : undefined;
      partial = sum.priced && (sum.partial || now.untypedChairs > 0);
    }
    const words = [...now.parts]
      .flatMap(([v, amount]) => {
        const part = opts.lookup(v);
        if (!part || amount <= 0 || part.categoryId === "tables") return [];
        return [{ order: part.categoryOrder, word: (part.priceUnit ?? "unit") === "unit" ? `${round2(amount)} × ${part.label}` : part.label }];
      })
      .sort((a, b) => a.order - b.order || a.word.localeCompare(b.word, "he"))
      .map((w) => w.word);
    if (now.untypedChairs > 0) words.push(`${now.untypedChairs} × כיסא`);
    const said = words.length > INCLUDES_MAX ? [...words.slice(0, INCLUDES_MAX), "ועוד"] : words;
    lines.set(key, {
      key,
      variantId: c.productId,
      productId: info.productId,
      label: info.label,
      quantity: 1,
      priceUnit: "unit",
      unitPrice,
      lineTotal: round2(unitPrice ?? 0),
      priced: unitPrice !== undefined,
      ...(partial ? { partial: true } : {}),
      ...(said.length ? { detail: `כולל ${said.join(", ")}` } : {}),
      ...(info.includes ? { includes: info.includes } : {}),
      categoryId: info.categoryId,
      categoryOrder: info.categoryOrder,
    });
  }
  return [...lines.values()];
}

/** The sections of one ROOM: kits, floor, ceiling — and its chairs, returned apart so the caller
 *  can gather every room's chairs into one section. */
function roomSections(doc: DesignDocumentContent, opts: SectionOptions, chairs: Map<string, number>): QuoteSection[] {
  const sections: QuoteSection[] = [];
  const tableById = new Map(doc.tables.map((t) => [t.id, t]));
  const seat = (tables: readonly DesignTable[]) => {
    const kinds = new Set<string>();
    if (!opts.chairOf) return kinds;
    for (const t of tables) {
      const seats = t.seats ?? 0;
      const chair = seats > 0 ? opts.chairOf(t) : undefined;
      if (!chair) continue;
      addTo(chairs, chair, seats);
      kinds.add(chair);
    }
    return kinds;
  };

  // Kits, split once more by the KIND of table: tableKits compares dressing only, and a round and a
  // rectangular table carrying the same centrepiece are two different things to a client. Split by
  // the shape WORD, not the catalog row — a 240 and a 480 rectangle are both "מלבניים" to a couple.
  const dressed = new Set<string>();
  for (const kit of tableKits(doc, opts.ctx?.vesselOf, opts.ctx?.absorbed)) {
    const byShape = new Map<string, NumberedUnit[]>();
    for (const u of kit.units) {
      const members = u.tableIds.map((id) => tableById.get(id)).filter((t): t is DesignTable => !!t);
      const shape = u.tableIds.length > 1 ? "block" : tableShapeWords(members[0]?.type ?? "")[1];
      byShape.set(shape, [...(byShape.get(shape) ?? []), u]);
    }
    for (const group of byShape.values()) {
      const ids = new Set(group.flatMap((u) => u.tableIds));
      for (const id of ids) dressed.add(id);
      const tables = doc.tables.filter((t) => ids.has(t.id));
      const key = `kit:${group[0].tableIds[0]}`;
      // tables: [] — the tables themselves are the venue's furniture, not part of the design.
      const sub: DesignDocumentContent = {
        ...doc,
        tables: [],
        placements: doc.placements.filter((p) => p.layer === "table" && p.tableId && ids.has(p.tableId)),
      };
      const lines = linesOf(key, measureTotals(sub, ctxOf(opts)), opts, group.length);
      const kinds = seat(tables);
      if (lines.length === 0) continue;
      sections.push({
        key,
        kind: "kit",
        title: `עיצוב ${kitName(group, tables)}`,
        lines,
        perTable: group.length > 1,
        seating: [...kinds].map((c) => opts.lookup(c)?.label ?? "").filter(Boolean),
      });
    }
  }
  // Undressed tables seat people too.
  seat(doc.tables.filter((t) => !dressed.has(t.id)));

  // Everything that is not on a dressed table. A table item whose table is gone is still billed —
  // in the room, never dropped.
  const rest = doc.placements.filter((p) => !(p.layer === "table" && p.tableId && dressed.has(p.tableId)));
  const ceilingOf = (p: Placement) => p.layer === "ceiling" && !ROOM_ON_CEILING.has(opts.lookup(p.variantId)?.categoryId ?? "");
  const floor = placeLines("floor", doc, rest.filter((p) => !ceilingOf(p)), opts);
  if (floor.length) sections.push({ key: "floor", kind: "floor", title: "עיצוב האולם", lines: floor });
  const ceiling = placeLines("ceiling", doc, rest.filter(ceilingOf), opts);
  if (ceiling.length) sections.push({ key: "ceiling", kind: "ceiling", title: "עיצוב תקרה", lines: ceiling });
  return sections;
}

/** The quote's sections, in reading order: the event's other zones first (a ceremony comes before
 *  dinner), then the main room, then the chairs. */
export function quoteSections(doc: DesignDocumentContent, opts: SectionOptions): QuoteSection[] {
  // A COMPOSITE placed as one thing is its row's ONE line (compositeLines), in the section it stands
  // in — taken out of the drawing before anything else reads it, so no kit, floor line or chair count
  // sees its parts. A copy whose row is gone from the catalog stays in, counted as its parts.
  const split = splitComposites(doc, (productId) => !!opts.lookup(productId)?.composition);
  const inComposite = { tables: new Set<string>(), placements: new Set<string>() };
  for (const c of split.composites) {
    for (const t of c.doc.tables) inComposite.tables.add(t.id);
    for (const p of c.doc.placements) inComposite.placements.add(p.id);
  }
  const loose = (d: DesignDocumentContent): DesignDocumentContent =>
    split.composites.length === 0
      ? d
      : { ...d, tables: d.tables.filter((t) => !inComposite.tables.has(t.id)), placements: d.placements.filter((p) => !inComposite.placements.has(p.id)) };
  const zones = opts.zones && opts.zones.length > 1 ? opts.zones : null;
  // The main room is the zone with the most tables. With no tables anywhere every zone is a
  // section of its own — there is no room to break down.
  let hall: SectionZone | null = null;
  if (zones) for (const z of zones) if (z.doc.tables.length > 0 && (!hall || z.doc.tables.length > hall.doc.tables.length)) hall = z;
  // Each composite stands in the zone that holds MOST of its parts (the first such zone on a tie) — one
  // straddling a zone's edge goes where it mostly is, not where its first-drawn part happens to be. One
  // the main room holds, or no zone does, is the room's.
  const zoneIds = new Map((zones ?? []).map((z) => [z, new Set([...z.doc.tables.map((t) => t.id), ...z.doc.placements.map((p) => p.id)])] as const));
  const standsIn = new Map<SectionZone | null, CountedComposite[]>();
  for (const c of split.composites) {
    const ids = [...c.doc.tables.map((t) => t.id), ...c.doc.placements.map((p) => p.id)];
    let most: SectionZone | null = null;
    let held = 0;
    for (const [z, own] of zoneIds) {
      const n = ids.filter((id) => own.has(id)).length;
      if (n > held) [most, held] = [z, n];
    }
    const z = most === hall ? null : most;
    standsIn.set(z, [...(standsIn.get(z) ?? []), c]);
  }

  const sections: QuoteSection[] = [];
  const chairs = new Map<string, number>();
  if (zones) {
    for (const z of zones) {
      if (z === hall) continue;
      const key = `zone:${z.id}`;
      // A zone's own tables seat people; their chairs join the event's chairs.
      if (opts.chairOf) for (const t of loose(z.doc).tables) {
        const chair = (t.seats ?? 0) > 0 ? opts.chairOf(t) : undefined;
        if (chair) addTo(chairs, chair, t.seats!);
      }
      const own = loose(z.doc);
      const lines = [...compositeLines(key, standsIn.get(z) ?? [], opts), ...placeLines(key, own, own.placements, opts)];
      if (lines.length) sections.push({ key, kind: "zone", title: `עיצוב ${z.name || "אזור"}`, lines });
    }
  }
  const room = hall ? loose(hall.doc) : zones ? null : split.rest;
  // The room's composites stand on its floor: first in "עיצוב האולם", which they open if it is not there
  // (and so do any no zone holds, in an event of zones with no room).
  const placed = compositeLines("floor", standsIn.get(null) ?? [], opts);
  if (!room && placed.length) sections.push({ key: "floor", kind: "floor", title: "עיצוב האולם", lines: placed });
  if (room) {
    const roomSecs = roomSections(room, opts, chairs);
    if (placed.length) {
      const floor = roomSecs.find((x) => x.key === "floor");
      if (floor) floor.lines = [...placed, ...floor.lines];
      else {
        const ceiling = roomSecs.findIndex((x) => x.key === "ceiling");
        roomSecs.splice(ceiling < 0 ? roomSecs.length : ceiling, 0, { key: "floor", kind: "floor", title: "עיצוב האולם", lines: placed });
      }
    }
    sections.push(...roomSecs);
  }
  // The place settings, one line per distinct setting across the event (spec §The quote, 5a) — the
  // table's, never a composite's (its package price is its own).
  if (opts.settings) {
    const { rowOf, priceOf, show = "sets" } = opts.settings;
    const isNapkin = (v: string) => opts.lookup(v)?.categoryId === "napkins";
    const sets = show === "napkins" ? [] : settingLines(loose(doc), rowOf, priceOf, undefined, show === "both" ? isNapkin : undefined);
    const napkins = show === "sets" ? [] : napkinLines(loose(doc), rowOf, isNapkin, show === "both");
    const lines: SectionLine[] = sets.map((l) => ({
      key: `settings|${l.key}`,
      variantId: l.fromId ?? l.key,
      productId: l.fromId ?? "",
      // A napkin laid alone is written as the napkin it is, colour and all, also in an older drawing.
      label: (l.only && isNapkin(l.only) && opts.lookup(l.only)?.label) || l.name,
      quantity: l.seats,
      priceUnit: "unit",
      ...(l.unitPrice > 0 ? { unitPrice: l.unitPrice } : {}),
      lineTotal: round2(l.unitPrice * l.seats),
      priced: l.unitPrice > 0,
      ...(l.fromId && opts.lookup(l.fromId)?.includes ? { includes: opts.lookup(l.fromId)!.includes } : {}),
      categoryId: "place-settings",
      categoryOrder: 0,
    }));
    // A napkin is named by its colour ("מפית בד · בורדו"), on a line of its own.
    for (const n of napkins) {
      const row = opts.lookup(n.variantId);
      const price = n.included ? 0 : priceOf(n.variantId);
      lines.push({
        key: `settings|napkin:${n.variantId}${n.included ? ":in" : ""}`,
        variantId: n.variantId,
        productId: row?.productId ?? "",
        label: row?.label ?? "מפית",
        quantity: n.quantity,
        priceUnit: "unit",
        ...(price ? { unitPrice: price } : {}),
        lineTotal: round2((price ?? 0) * n.quantity),
        priced: n.included || !!price,
        ...(n.included ? { detail: "כלול במחיר הסט" } : row?.includes ? { includes: row.includes } : {}),
        categoryId: "napkins",
        categoryOrder: row?.categoryOrder ?? 0,
      });
    }
    if (lines.length) sections.push({ key: "settings", kind: "settings", title: sets.length ? "כלי שולחן" : "מפיות", lines });
  }
  const chairLines = linesOf("chairs", chairs, opts);
  if (chairLines.length) sections.push({ key: "chairs", kind: "chairs", title: "כסאות", lines: chairLines });
  return sections;
}

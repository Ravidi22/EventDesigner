// סידור — A REPEATED PART'S COPIES IN LEVELS (spec docs/superpowers/specs/2026-12-08-part-shapes-design.md
// §1–2, board S5a; plan docs/superpowers/plans/2026-12-16-part-shapes-6-arrange.md L1–L5). How many
// copies of a part there are and where: a chandelier's tiers of arms, the rings of an empire's bag, the
// bands of a prism cascade, a candlestick's rings (or fan) of arms. `MapAppearance.arrange[key]` stores
// IDS AND ONLY WHAT WAS TYPED (spec 2026-11-29 §2.5): an untyped field of a level follows the style's
// formula over the current list, so resizing the item still moves it. Absent = the recipe's own levels,
// to the digit.
//
// NOT `MapAppearance.arrangement` — that is the FLOWER arrangement's spec (ArrangementSpec).
//
// Levels are laid by the RECIPE (L1), never by a pass: a level added is more arms and everything that
// rides them, which the recipe already builds. A browser chose what a saved row holds, so it is cleaned
// on save (lib/catalog/product-write.ts) and on read (lib/scene/items.ts): `cleanArrange`.
//
// Pure: no React, no three, no price. Run: npm run check:arrange
import { cleanForms, type PartForm } from "./part-forms";
import type { PartKey } from "./part-registry";
import type { CustomStone } from "./stones";
import type { SymbolKind } from "./symbols";

/** How a level's copies stand: round the axis, or in one plane (a candelabrum's fan). */
export type Layout = "ring" | "fan";
/** A level's turn: its first copy where level 1's first copy is, or half its own step past it. */
export type LevelTurn = "same" | "half";
export type LevelField = "count" | "height" | "turn" | "diameter" | "form";

/** One level as STORED: its id and only what was typed. */
export interface LevelSpec {
  /** A whole number as text. The first edit mints the derived levels' indexes ("0", "1", …), so a finish
   *  stored on `tier:0` stays on its tier; a level added takes the next unused number. */
  id: string;
  /** Its copies — arms, strands, rods. Whole, 1..LEVEL_COUNT_MAX. */
  count?: number;
  /** Where its copies stand (a candle's cup, a ring of the bag), mm above the item's bottom. */
  heightMm?: number;
  turn?: LevelTurn;
  /** The ring its copies stand on, mm across (a fan: its span). */
  diameterMm?: number;
  /** "צורה משלה לקומה הזו": this level's own form of the part (an arm's line, a strand). Absent = the
   *  part's form, as every other level. */
  form?: PartForm;
}

/** One part's arrangement as STORED. */
export interface Arrangement {
  /** Absent = the style's (a fan candlestick's is "fan", every other "ring"). */
  layout?: Layout;
  /** Absent = the style's levels. Once present, its length IS the level count. Never empty. */
  levels?: LevelSpec[];
}

/** What a part's סידור offers (`arrangeableParts`): the layouts it may take, its level fields, and —
 *  for a part whose levels are another part's (a chandelier's crystal hangs from its arm tiers) — that
 *  part: its levels are the same ids, and it takes its own form alone. */
export interface ArrangeablePart {
  key: PartKey;
  layouts: readonly Layout[];
  fields: readonly LevelField[];
  mirrors?: PartKey;
}

/** The most levels a part has (as a chandelier's tiers, lib/catalog/chandelier.ts CHANDELIER_TIERS_MAX). */
export const ARRANGE_LEVELS_MAX = 10;
/** The most copies on one level. */
export const LEVEL_COUNT_MAX = 24;
/** The most copies of a part on one item — the candlestick's arm field's max (picture-fields.tsx). */
export const ITEM_COPIES_MAX = 49;
/** A level's height, mm: from the item's bottom to 10 m. */
export const LEVEL_HEIGHT_MM: readonly [number, number] = [0, 10000];
/** A level's ring, mm across. */
export const LEVEL_DIAMETER_MM: readonly [number, number] = [40, 10000];

const LEVEL_FIELDS: readonly LevelField[] = ["count", "height", "turn", "diameter", "form"];
const FORM_ONLY: readonly LevelField[] = ["form"];

/** Which parts of a picture of `kind` in `style` are arranged in levels (plan L5) — the one table the
 *  סידור card, `cleanArrange` and the probes read. Ruled out this round: hoop, drums, rings, pendants,
 *  linear, sputnik, floral and the spiral (Q3a); the chain; a lamp, a chair, a vase. */
export function arrangeableParts(kind: SymbolKind | undefined, style: string | undefined, look?: { lamp?: Record<string, unknown> }): readonly ArrangeablePart[] {
  if (kind === "chandelier") {
    const s = style ?? "arms";
    if (s === "arms" || s === "crystal")
      return [
        { key: "arms", layouts: [], fields: LEVEL_FIELDS },
        { key: "crystal", layouts: [], fields: FORM_ONLY, mirrors: "arms" },
      ];
    if (s === "empire") return [{ key: "crystal", layouts: [], fields: ["count", "height", "diameter", "form"] }];
    // A DENSE cascade (LampSpec.dense) is a wall of fluted crystal, not rods: no count to type.
    if (s === "prisms") return [{ key: "crystal", layouts: [], fields: look?.lamp?.dense === true ? ["height", "diameter"] : ["count", "height", "diameter"] }];
    return [];
  }
  if (kind === "candlestick") {
    // An absent style is a ring (a long piece's absent style is a row, which has no arms — the recipe
    // decides; the card shows only where the build has arms).
    const s = style ?? "ring";
    if (s === "fan") return [{ key: "arms", layouts: ["ring", "fan"], fields: LEVEL_FIELDS }];
    if (s === "ring" || s === "sleeves" || s === "tiered")
      return [
        { key: "arms", layouts: ["ring", "fan"], fields: LEVEL_FIELDS },
        { key: "drops", layouts: [], fields: FORM_ONLY, mirrors: "arms" },
      ];
  }
  return [];
}

/** The layout a part of a picture of `kind` in `style` stands in when its arrangement says none. */
export function styleLayout(kind: SymbolKind | undefined, style: string | undefined): Layout {
  return kind === "candlestick" && style === "fan" ? "fan" : "ring";
}

/** The fields a level of `part` takes under `layout`: a fan's copies stand in one plane, so it has no
 *  turn. */
export function levelFieldsOf(part: ArrangeablePart, layout: Layout): readonly LevelField[] {
  return layout === "fan" ? part.fields.filter((f) => f !== "turn") : part.fields;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const ID = /^\d{1,3}$/;

/** A level's own form, cleaned by the PART's kind — as `forms[key]` would be (an arm's rod form, a
 *  crystal's strand). */
function cleanLevelForm(kind: SymbolKind | undefined, key: PartKey, raw: unknown, stones: readonly CustomStone[]): PartForm | undefined {
  return cleanForms(kind, { [key]: raw }, stones)?.[key];
}

/**
 * A row's arrangement as stored, cleaned (plan L4): only the parts `arrangeableParts` gives for its kind
 * and style; a layout the part takes; at most ARRANGE_LEVELS_MAX levels, each with a whole-number id
 * (a duplicate dropped) and only its part's fields, each in bounds (a count whole 1..LEVEL_COUNT_MAX, a
 * height whole mm, a ⌀ whole mm, a form cleaned by the part's kind); copies past ITEM_COPIES_MAX taken off
 * the top levels' counts. An empty list is dropped (a part always has a level); nothing left = undefined.
 *
 * `look` is the row's appearance, read for what the card reads (a DENSE prism cascade types no count —
 * `arrangeableParts`), so the card and the cleaner never disagree. A mirrored part (a chandelier's
 * crystal, a candlestick's drops) keeps a level only while the part it mirrors lists that id: a level
 * removed from the arms takes its crystal's own strand with it, and the next "+ קומה", which reuses the
 * id, starts clean (PR #60 review). With no stored arms the ids are the style's own and are kept.
 */
export function cleanArrange(
  kind: SymbolKind | undefined,
  style: string | undefined,
  raw: unknown,
  stones: readonly CustomStone[] = [],
  look?: { lamp?: Record<string, unknown> },
): Record<PartKey, Arrangement> | undefined {
  if (!isRecord(raw)) return undefined;
  const out: Record<PartKey, Arrangement> = {};
  // arrangeableParts lists a mirrored part AFTER the part it mirrors, so that part is cleaned first.
  for (const part of arrangeableParts(kind, style, look)) {
    const a = raw[part.key];
    if (!isRecord(a)) continue;
    const next: Arrangement = {};
    const layout = part.layouts.find((l) => l === a.layout);
    if (layout) next.layout = layout;
    const fields = levelFieldsOf(part, layout ?? styleLayout(kind, style));
    const master = part.mirrors ? out[part.mirrors]?.levels : undefined;
    const mirrored = master ? new Set(master.map((l) => l.id)) : null;
    if (Array.isArray(a.levels)) {
      const seen = new Set<string>();
      const levels: LevelSpec[] = [];
      for (const l of a.levels) {
        if (levels.length >= ARRANGE_LEVELS_MAX) break;
        if (!isRecord(l) || typeof l.id !== "string" || !ID.test(l.id) || seen.has(l.id)) continue;
        if (mirrored && !mirrored.has(l.id)) continue;
        seen.add(l.id);
        const level: LevelSpec = { id: l.id };
        if (fields.includes("count") && finite(l.count) && l.count >= 0.5) level.count = Math.round(clamp(l.count, 1, LEVEL_COUNT_MAX));
        if (fields.includes("height") && finite(l.heightMm) && l.heightMm >= 0) level.heightMm = Math.round(clamp(l.heightMm, LEVEL_HEIGHT_MM[0], LEVEL_HEIGHT_MM[1]));
        if (fields.includes("turn") && (l.turn === "same" || l.turn === "half")) level.turn = l.turn;
        if (fields.includes("diameter") && finite(l.diameterMm) && l.diameterMm > 0) level.diameterMm = Math.round(clamp(l.diameterMm, LEVEL_DIAMETER_MM[0], LEVEL_DIAMETER_MM[1]));
        if (fields.includes("form") && l.form !== undefined) {
          const form = cleanLevelForm(kind, part.key, l.form, stones);
          if (form) level.form = form;
        }
        levels.push(level);
      }
      // The item's copies held to ITEM_COPIES_MAX. An untyped count follows the formula and is not
      // counted here — the recipe holds that one (resolvedLevels, below).
      const held = cappedCopies(levels, ITEM_COPIES_MAX);
      if (held.length) next.levels = held;
    }
    if (Object.keys(next).length) out[part.key] = next;
  }
  return Object.keys(out).length ? out : undefined;
}

/** The id a level added over `list` takes — one past the highest — the ONE minting the סידור card's
 *  "+ קומה" and "+ חלק"'s "קומת …" share (PR #62 review). An id that is not a whole number is passed
 *  over, so the answer is never "NaN". */
export function nextLevelId(list: readonly { id: string }[]): string {
  return String(Math.max(-1, ...list.map((l) => Number(l.id)).filter((n) => Number.isInteger(n) && n >= 0)) + 1);
}

/** `levels` with their typed counts summing to at most `max`, taken off the top levels first (never below
 *  one a level). An untyped count is not counted. The SAME array when nothing is cut. */
export function cappedCopies(levels: LevelSpec[], max: number): LevelSpec[] {
  let total = levels.reduce((s, l) => s + (l.count ?? 0), 0);
  if (total <= max) return levels;
  const out = levels.slice();
  for (let i = out.length - 1; i >= 0 && total > max; i--) {
    const c = out[i].count;
    if (c === undefined) continue;
    const cut = Math.min(c - 1, total - max);
    out[i] = { ...out[i], count: c - cut };
    total -= cut;
  }
  return out;
}

/** The arrangement of part `key`, as a reader should take it: undefined when the row says none. */
export const arrangeAt = (arrange: Record<PartKey, Arrangement> | undefined, key: PartKey): Arrangement | undefined => arrange?.[key];

/**
 * The levels a recipe lays (plan L3): with no stored levels, the style's own (`own`, the SAME array —
 * the recipe's code path is today's); with them, the style's formula over a list of THAT many levels
 * (`derivedFor(m)` — "from then on the list's length IS the level count", spec 2026-11-29 §2.5), level
 * j taking what level j of the list typed (`overlay`; `first` is level 0 as resolved, for a "same" turn).
 * A level's untyped field follows its position, so a level added re-spaces the untyped ones.
 */
export function resolvedLevels<L>(a: Arrangement | undefined, own: L[], derivedFor: (m: number) => L[], overlay: (base: L, spec: LevelSpec, j: number, first: L | undefined) => L): L[] {
  const specs = a?.levels;
  if (!specs?.length) return own;
  const base = derivedFor(specs.length);
  const out: L[] = [];
  specs.forEach((spec, j) => out.push(overlay(base[Math.min(j, base.length - 1)], spec, j, out[0])));
  return out;
}

/** The first turn a level's copies start at, in degrees, by its `turn` (plan L4): "same" — where level 1's
 *  first copy is (`firstDeg`); "half" — half its own step past that; untyped — `ownDeg`, the style's. */
export function levelTurnDeg(spec: LevelSpec, count: number, firstDeg: number, ownDeg: number): number {
  if (spec.turn === "same") return firstDeg;
  if (spec.turn === "half") return firstDeg + 180 / Math.max(1, count);
  return ownDeg;
}

/** The stones a row's levels name, besides its forms' (a level's own strand may name a drawn stone). */
export function levelStrands(arrange: Record<PartKey, Arrangement> | undefined): { key: PartKey; id: string; strand: NonNullable<PartForm["strand"]> }[] {
  const out: { key: PartKey; id: string; strand: NonNullable<PartForm["strand"]> }[] = [];
  for (const [key, a] of Object.entries(arrange ?? {})) for (const l of a.levels ?? []) if (l.form?.strand) out.push({ key, id: l.id, strand: l.form.strand });
  return out;
}

// ── The סידור card's words and a level's own form (plan L11) ─────────────────────────────────────────

export const LAYOUT_LABEL: Record<Layout, string> = { ring: "טבעת", fan: "מניפה" };

/** A number of levels in words: "קומה אחת", "שתי קומות", "3 קומות". */
export const levelsWord = (n: number): string => (n === 1 ? "קומה אחת" : n === 2 ? "שתי קומות" : `${n} קומות`);

/** `n` copies of part `key` in words: an arm's "4 זרועות", an empire's "12 מחרוזות", a cascade's "6 מוטות". */
export function copiesWord(style: string | undefined, key: PartKey, n: number): string {
  if (key === "crystal" && style === "prisms") return n === 1 ? "מוט אחד" : `${n} מוטות`;
  if (key === "crystal") return n === 1 ? "מחרוזת אחת" : `${n} מחרוזות`;
  return n === 1 ? "זרוע אחת" : `${n} זרועות`;
}

/** The card's header (board S5a): "8 זרועות · שתי קומות · טבעת" — the copies where every level's count is
 *  known, the levels, the layout where the part takes one. */
export function arrangeSummary(style: string | undefined, key: PartKey, counts: readonly (number | undefined)[], layout?: Layout): string {
  const known = counts.every((c) => c !== undefined) && counts.length > 0;
  const total = counts.reduce<number>((s, c) => s + (c ?? 0), 0);
  return [known ? copiesWord(style, key, total) : null, levelsWord(Math.max(1, counts.length)), layout ? LAYOUT_LABEL[layout] : null].filter((w): w is string => !!w).join(" · ");
}

/** A level's line, numbered from the bottom by ORDER (L10): "קומה 1 · 4 זרועות · גובה 38 ס״מ". */
export function levelLine(style: string | undefined, key: PartKey, j: number, count: number | undefined, zMm: number | undefined): string {
  return [`קומה ${j + 1}`, count !== undefined ? copiesWord(style, key, count) : null, zMm !== undefined ? `גובה ${Math.round(zMm / 10)} ס״מ` : null].filter((w): w is string => !!w).join(" · ");
}

/** The tree's word for an arranged part's levels, after its form's: "2 קומות" — null when it lays the
 *  style's own, and null when the row's style does not arrange that part (an arms chandelier's levels,
 *  kept on a row switched to an empire, are not what it builds). */
export function treeLevelsWords(arrange: Record<PartKey, Arrangement> | undefined, key: PartKey, kind?: SymbolKind, style?: string, look?: { lamp?: Record<string, unknown> }): string | null {
  const n = arrange?.[key]?.levels?.length;
  if (!n || !arrangeableParts(kind, style, look).some((p) => p.key === key && !p.mirrors)) return null;
  return levelsWord(n);
}

/** Level `id`'s own form of part `key` — "צורה משלה לקומה הזו" — or undefined (the part's form). */
export function levelFormAt(arrange: Record<PartKey, Arrangement> | undefined, key: PartKey, id: string): PartForm | undefined {
  return arrange?.[key]?.levels?.find((l) => l.id === id)?.form;
}

/** The arrangement with level `id`'s own form of part `key` set (null = none: the part's form again). A
 *  level the part has not listed (a mirrored part's — a crystal's or drops' level of the arms' id) is
 *  added with its form alone. Unclean: the caller cleans it (`cleanArrange`) as a save does. */
export function withLevelForm(arrange: Record<PartKey, Arrangement> | undefined, key: PartKey, id: string, form: PartForm | null): Record<PartKey, Arrangement> | undefined {
  const a = arrange?.[key];
  const levels = (a?.levels ?? []).slice();
  const i = levels.findIndex((l) => l.id === id);
  if (i >= 0) {
    const next: LevelSpec = { ...levels[i] };
    if (form) next.form = form;
    else delete next.form;
    levels[i] = next;
  } else if (form) levels.push({ id, form });
  const out: Record<PartKey, Arrangement> = { ...arrange };
  // A mirrored part's level with nothing left of it is no level.
  const kept = levels.filter((l) => Object.keys(l).length > 1 || !!a?.levels?.some((x) => x.id === l.id && Object.keys(x).length === 1));
  if (kept.length) out[key] = { ...a, levels: kept };
  else if (a?.layout) out[key] = { layout: a.layout };
  else delete out[key];
  return Object.keys(out).length ? out : undefined;
}

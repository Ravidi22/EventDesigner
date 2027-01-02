// EDITING A FINISH AT A LEVEL — the item editor's one way to read and write a finish (2026-11-30,
// plan 2 task 1; spec docs/superpowers/specs/2026-11-29-item-editor-parts-and-finishes-design.md).
//
// A finish is stored at one of two LEVELS: the row ("כל הגוונים" — `{ shade: null }`) or one shade,
// on a part of the item (`MapAppearance.finishes[part]` / `shadeFinishes[shade][part]`) or on a drawn
// shape (`ShapePart.finish` / `ShapePart.shadeFinishes[shade]`). The editor shows and edits ONE level
// at a time, so it reads what a level states ITSELF (`finishAt`, never the inherited answer —
// finish.ts `resolveFinish` is that) and writes a patch to it. Every write goes through `cleanFinish`
// (an emptied finish removes its key, an emptied map its map), and every colour is lower-cased first:
// a colour field may hand back `#AABBCC` and the cleaner keeps only `#rrggbb` lower-case. A pattern
// the cleaner would drop (one stripe colour, a width out of range) is REFUSED — the pattern that was
// there stays, so a half-typed field never wipes the pattern.
//
// Pure: no React, no three. Run: npm run check:finish-edit
import type { MapAppearance, ShapePart, Variant } from "./types";
import { cleanFinish, SHINE_LABEL, STRIPE_MM, withFinish, withShadeFinish, type Finish, type Pattern } from "./finish";
import { MATERIAL_LABEL } from "./material";
import type { PartKey } from "./part-registry";

/** The level a finish is edited at: null = the row ("כל הגוונים"), else one shade's variant id. */
export type Level = { shade: string | null };

// ── Reading ──────────────────────────────────────────────────────────────────────────────────────

/** What the part states at EXACTLY this level — no inheritance from its parent or from the row. */
export function finishAt(appearance: MapAppearance | undefined, key: PartKey, level: Level): Finish {
  const raw = level.shade === null ? appearance?.finishes?.[key] : appearance?.shadeFinishes?.[level.shade]?.[key];
  return cleanFinish(raw) ?? {};
}

/** What a drawn shape states at exactly this level. */
export function shapeFinishAt(part: ShapePart, level: Level): Finish {
  return cleanFinish(level.shade === null ? part.finish : part.shadeFinishes?.[level.shade]) ?? {};
}

// ── Writing ──────────────────────────────────────────────────────────────────────────────────────

const lower = <T extends string>(c: T): T => (c.startsWith("#") ? (c.toLowerCase() as T) : c);

/** A pattern with every colour lower-cased (the words "tone" and "darker" already are). */
function lowerPattern(p: Pattern): Pattern {
  if (p.kind === "stripes") return { ...p, colours: p.colours.map(lower) };
  if (p.kind === "checks" || p.kind === "chevron" || p.kind === "dots") return { ...p, colours: [lower(p.colours[0]), lower(p.colours[1])] } as Pattern;
  if ((p.kind === "cane" || p.kind === "boucle" || p.kind === "weave" || p.kind === "vines" || p.kind === "worn") && p.colour) return { ...p, colour: lower(p.colour) } as Pattern;
  if (p.kind === "vitrage") return { ...p, colours: p.colours.map(lower) };
  return p;
}

/** A pattern patch that would be dropped — or, for stripes, clamped silently: a width the cleaner
 *  would pull into 2–500 mm is typed wrong, and keeping the old pattern tells the field so. */
const refused = (p: Pattern): boolean =>
  !cleanFinish({ pattern: p }) || (p.kind === "stripes" && p.widthsMm.some((w) => !Number.isFinite(w) || w < STRIPE_MM.min || w > STRIPE_MM.max));

/** The finish `current` becomes under `patch`: a field given as undefined is removed, the rest are
 *  set, colours lower-cased, and a pattern the cleaner would drop is refused (the old one stays). */
function patched(current: Finish, patch: Partial<Finish>): Finish {
  const next: Record<string, unknown> = { ...current };
  for (const [field, value] of Object.entries(patch)) {
    if (value === undefined) delete next[field];
    else next[field] = field === "colour" ? lower(value as string) : field === "pattern" ? lowerPattern(value as Pattern) : value;
  }
  if (patch.pattern !== undefined && refused(next.pattern as Pattern)) {
    if (current.pattern) next.pattern = current.pattern;
    else delete next.pattern;
  }
  return next as Finish;
}

/** `appearance` with the part's finish at `level` patched. `null` clears it; a finish left empty
 *  removes its key, and a map left empty its map. A new object — the argument is never touched. */
export function patchFinish(appearance: MapAppearance | undefined, key: PartKey, level: Level, patch: Partial<Finish> | null): MapAppearance {
  // A bare row has no shape yet: the cast says the finish maps are all this writes.
  const next = { ...appearance } as MapAppearance;
  const finish = patch ? patched(finishAt(appearance, key, level), patch) : null;
  if (level.shade === null) {
    const map = withFinish(appearance?.finishes, key, finish);
    if (map) next.finishes = map;
    else delete next.finishes;
  } else {
    const map = withShadeFinish(appearance?.shadeFinishes, level.shade, key, finish);
    if (map) next.shadeFinishes = map;
    else delete next.shadeFinishes;
  }
  return next;
}

/** A drawn shape with its finish at `level` patched — the same rules, on `finish` / `shadeFinishes`. */
export function patchShapeFinish(part: ShapePart, level: Level, patch: Partial<Finish> | null): ShapePart {
  const next: ShapePart = { ...part };
  const finish = patch ? cleanFinish(patched(shapeFinishAt(part, level), patch)) : undefined;
  if (level.shade === null) {
    if (finish) next.finish = finish as Record<string, unknown>;
    else delete next.finish;
  } else {
    const map = { ...(part.shadeFinishes ?? {}) };
    if (finish) map[level.shade] = finish as Record<string, unknown>;
    else delete map[level.shade];
    if (Object.keys(map).length) next.shadeFinishes = map;
    else delete next.shadeFinishes;
  }
  return next;
}

// ── Which shades differ ──────────────────────────────────────────────────────────────────────────

/** The part has a finish of its own in that shade. */
export function differsInShade(appearance: MapAppearance | undefined, key: PartKey, shade: string): boolean {
  return Object.keys(finishAt(appearance, key, { shade })).length > 0;
}

/** How many parts of the row and shapes say something in `shade` — the footer's count. */
export function diffCount(appearance: MapAppearance | undefined, shapes: readonly ShapePart[], shade: string): number {
  const parts = Object.keys(appearance?.shadeFinishes?.[shade] ?? {}).filter((key) => differsInShade(appearance, key, shade)).length;
  return parts + shapes.filter((s) => Object.keys(shapeFinishAt(s, { shade })).length > 0).length;
}

/** The variant ids with any shade finish, on a part or on a shape. (The first shape's own
 *  `baseShadeFinishes` is not read: the editor's `shapes` list carries it as that shape's.) */
export function shadesThatDiffer(appearance: MapAppearance | undefined, shapes: readonly ShapePart[]): Set<string> {
  const ids = new Set<string>([...Object.keys(appearance?.shadeFinishes ?? {}), ...shapes.flatMap((s) => Object.keys(s.shadeFinishes ?? {}))]);
  return new Set([...ids].filter((shade) => diffCount(appearance, shapes, shade) > 0));
}

/** The shade the editor shows: `wanted` when it is one of the live shades and there is a choice to
 *  make (two or more); otherwise null, the row. */
export function shownShadeOf(wanted: string | null, live: readonly Variant[]): string | null {
  return live.length >= 2 && wanted !== null && live.some((v) => v.id === wanted) ? wanted : null;
}

// ── In words ─────────────────────────────────────────────────────────────────────────────────────

const patternWord = (p: Pattern): string => {
  switch (p.kind) {
    case "stripes":
      return `פסים ${p.colours.length} צבעים`;
    case "checks":
      return "משבצות";
    case "chevron":
      return "שברון";
    case "dots":
      return "נקודות";
    case "cane":
      return "קש";
    case "boucle":
      return "בוקלה";
    case "weave":
      return "קליעה";
    case "openwork":
      return "חיתוך במתכת";
    case "vitrage":
      return "ויטראז׳";
    case "vines":
      return "ענפים מצוירים";
    case "worn":
      return "מיושן";
    case "pleats":
      return "קפלים";
    case "chased":
      return "תבליט";
    case "grain":
      return "עץ טבעי";
    case "marbled":
      return "זכוכית נוזלית";
    case "plume":
      return "נוצות";
    case "quilted":
      return "תפרים";
    case "brushed":
      return "קטיפה מוברשת";
    case "image":
      return "תמונת בד";
    case "plain":
      return "חלק";
  }
};

/** "קטיפה · סאטן · פסים 3 צבעים": the material (its short name — "קטיפה / בד" is "קטיפה"), the shine,
 *  the pattern; what is absent is left out; "" for an empty finish. */
export function finishWords(f: Finish): string {
  const words: string[] = [];
  if (f.material) words.push(MATERIAL_LABEL[f.material].split(" / ")[0]);
  if (f.shine) words.push(SHINE_LABEL[f.shine]);
  if (f.pattern) words.push(patternWord(f.pattern));
  return words.join(" · ");
}

/** One repeat of a pattern, mm: the stripes' widths together, a check's or chevron's size, an image's
 *  tile, a dot and its gap; null where there is no repeat to speak of (plain, cane, bouclé). */
export function patternRepeatMm(p: Pattern): number | null {
  switch (p.kind) {
    case "stripes":
      return p.widthsMm.reduce((sum, w) => sum + w, 0);
    case "checks":
    case "chevron":
      return p.sizeMm;
    case "image":
      return p.tileMm;
    case "dots":
      return p.dotMm + p.gapMm;
    case "openwork":
    case "vines":
    case "worn":
    case "vitrage":
    case "pleats":
    case "chased":
    case "grain":
    case "marbled":
    case "plume":
    case "quilted":
    case "brushed":
      return p.sizeMm;
    default:
      return null;
  }
}

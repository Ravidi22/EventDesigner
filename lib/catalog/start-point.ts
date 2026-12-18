// THE STARTING POINT (plan 2026-12-16 part shapes 6b, L14, board S5c): on a kind with parts, its style is
// where the item STARTS — the recipe fills every part from it — and what the designer shaped by hand
// (a part's own form, its typed size, its levels, a part added) is theirs. Switching the style asks what
// to do with that: keep every entry the new style can take ("להחליף ולשמור את שלי"), or start over
// ("להחליף הכל"). Finishes and the panels' switches are never asked about: they are kept either way.
//
// Pure: no React, no three. Run: npm run check:start-point
import type { MapAppearance, Product } from "./types";
import { CANDLE_STYLE_LABEL, CHAIR_STYLE_LABEL, drawStyleOf, SYMBOL_STYLES, type CandleStyle, type ChairStyle, type SymbolKind } from "./symbols";
import { cleanAddedParts, formOf, partsOf, type PartKey } from "./part-registry";
import { formWords } from "./part-forms";
import { cleanSizes, type PartSize } from "./part-sizes";
import { arrangeableParts, cleanArrange, treeLevelsWords } from "./arrange";
import { cleanCustomStones } from "./stones";
import { itemScene } from "@/lib/scene/item-scene";
import { builtPieces } from "@/lib/scene/pieces";

/** One part the designer shaped by hand: its name, what was done to it in words — each entry
 *  "להחליף ולשמור את שלי" cannot carry over marked "(לא נשמר)" — whether the new style builds it at all
 *  (`gone` — "לא קיים ב״X״", dropped by either answer), and whether keep-mine loses any of it (`lost`). */
export interface Customised {
  key: PartKey;
  label: string;
  words: string;
  gone: boolean;
  lost: boolean;
}

/** Marks a word keep-mine does not carry over. */
export const NOT_KEPT = "(לא נשמר)";

/** The four fields that hold what was shaped by hand (L14). */
const SHAPED = ["forms", "sizes", "arrange", "addedParts"] as const;

/** The parts the look shaped by hand — by its own form, its size, its levels or as added — once each, in
 *  the order the registry lists them (any other after). Cheap: no build. */
export function customisedKeys(kind: SymbolKind | undefined, style: string | undefined, look: MapAppearance | undefined): PartKey[] {
  if (!look) return [];
  const keys = new Set<PartKey>([...Object.keys(look.forms ?? {}), ...Object.keys(look.sizes ?? {}), ...Object.keys(look.arrange ?? {}), ...(look.addedParts ?? [])]);
  const order = partsOf(kind, style).map((p) => p.key);
  return [...keys].sort((a, b) => (order.indexOf(a) + 1 || 999) - (order.indexOf(b) + 1 || 999));
}

const cm = (mm: number) => (Math.round(mm / 10) === mm / 10 ? String(mm / 10) : (mm / 10).toFixed(1));
/** "גובה 12 · ⌀ 8 ס״מ" — a typed size in words. */
function sizeWords(s: PartSize | undefined): string | null {
  if (!s) return null;
  const w = [
    s.heightMm !== undefined ? `גובה ${cm(s.heightMm)}` : null,
    s.diameterMm !== undefined ? `⌀ ${cm(s.diameterMm)}` : null,
    s.topDiameterMm !== undefined || s.bottomDiameterMm !== undefined ? `⌀ ${s.topDiameterMm !== undefined ? cm(s.topDiameterMm) : "…"} → ${s.bottomDiameterMm !== undefined ? cm(s.bottomDiameterMm) : "…"}` : null,
    s.reachMm !== undefined ? `טווח ${cm(s.reachMm)}` : null,
    s.riseMm !== undefined ? `הגבהה ${cm(s.riseMm)}` : null,
  ].filter((x): x is string => !!x);
  return w.length ? `${w.join(" · ")} ס״מ` : null;
}

/** The style `look` is drawn in once switched to `to` (the tile's pick: undefined = the kind's first). */
const switched = (look: MapAppearance, to: string | undefined): MapAppearance => {
  const next = { ...look, symbol: undefined, symbolStyle: to } as MapAppearance & { symbol?: unknown };
  delete next.symbol;
  if (to === undefined) delete next.symbolStyle;
  return next;
};

/** Whether part `key` is in a build's pieces — itself or a slot of it. */
const builds = (built: ReadonlySet<PartKey>, key: PartKey) => built.has(key) || [...built].some((b) => b.startsWith(`${key}.`));

/** What the row's build in the NEW style has — every shaped entry kept as it is, so an added part shows
 *  where the new style can build it. Null when it cannot be built (never a throw). */
function builtAfter(product: Product, to: string | undefined): ReadonlySet<PartKey> | null {
  try {
    return builtPieces(itemScene({ ...product, appearance: switched(product.appearance!, to) }).scene);
  } catch {
    return null;
  }
}

/** The style's name, as its tile says it — a chair's and a candlestick's from their own tiles. */
export function styleLabel(kind: SymbolKind | undefined, style: string | undefined): string {
  if (kind === "chair") return CHAIR_STYLE_LABEL[(style ?? "dining") as ChairStyle] ?? style ?? "";
  if (kind === "candlestick") return style ? (CANDLE_STYLE_LABEL[style as CandleStyle] ?? style) : "אוטומטי";
  const set = kind ? SYMBOL_STYLES[kind] : undefined;
  const s = style ?? set?.styles[0];
  return (s && (set?.label as Partial<Record<string, string>> | undefined)?.[s]) || s || "";
}

/** What "להחליף ולשמור את שלי" carries over to style `to` — the ONE rule the dialog's list and
 *  `startPointLook` both read (PR #62 review): an entry is kept only for a part the new style still
 *  builds, a form only where the part keeps its kind of shape, a size as the new style's `cleanSizes`
 *  takes it, levels only where the new style lays that part in levels (cleaned by it), an added part only
 *  where it is still built. `look` is what is switched (the editor's draft look, or the row's own). */
interface Kept {
  forms?: MapAppearance["forms"];
  sizes?: MapAppearance["sizes"];
  arrange?: MapAppearance["arrange"];
  addedParts?: MapAppearance["addedParts"];
  /** The part's own build in the new style — null when it could not be built (then nothing is "gone"). */
  built: ReadonlySet<PartKey> | null;
}
function keptEntries(product: Product, kind: SymbolKind | undefined, to: string | undefined, look: MapAppearance): Kept {
  const next = switched(look, to);
  const from = drawStyleOf(product);
  const toStyle = drawStyleOf({ ...product, appearance: next });
  const built = builtAfter(product, to);
  const stays = (key: PartKey) => !built || builds(built, key);
  const forms = Object.fromEntries(Object.entries(look.forms ?? {}).filter(([key]) => stays(key) && formOf(kind, key, toStyle) === formOf(kind, key, from)));
  const sizes = cleanSizes(kind, Object.fromEntries(Object.entries(look.sizes ?? {}).filter(([key]) => stays(key))), toStyle);
  const levelled = new Set(arrangeableParts(kind, toStyle, next).map((p) => p.key));
  const arrange = cleanArrange(kind, toStyle, Object.fromEntries(Object.entries(look.arrange ?? {}).filter(([key]) => levelled.has(key) && stays(key))), cleanCustomStones(look.stones) ?? [], next);
  const addedParts = cleanAddedParts(kind, (look.addedParts ?? []).filter(stays));
  return { ...(Object.keys(forms).length ? { forms } : {}), ...(sizes ? { sizes } : {}), ...(arrange ? { arrange } : {}), ...(addedParts ? { addedParts } : {}), built };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** The parts `product` shaped by hand, in words, each marked when the style `to` does not build it, and
 *  each entry keep-mine would not carry over marked NOT_KEPT — the dialog's list. One build (the row in
 *  the new style). */
export function customisedParts(product: Product, kind: SymbolKind | undefined, to: string | undefined): Customised[] {
  const look = product.appearance;
  const from = drawStyleOf(product);
  const keys = customisedKeys(kind, from, look);
  if (!look || !keys.length) return [];
  const toStyle = drawStyleOf({ ...product, appearance: switched(look, to) });
  const kept = keptEntries(product, kind, to, look);
  const label = (key: PartKey) => [...partsOf(kind, from), ...partsOf(kind, toStyle)].find((p) => p.key === key)?.label ?? key;
  return keys.map((key) => {
    // Each entry in words, and whether keep-mine carries it over as it is.
    const entries: [string | null, boolean][] = [
      [look.forms?.[key] ? (formWords(kind, key, look.forms[key]) ?? "צורה משלכם") : null, same(kept.forms?.[key], look.forms?.[key])],
      [sizeWords(look.sizes?.[key]), same(kept.sizes?.[key], look.sizes?.[key])],
      [look.arrange?.[key] ? (treeLevelsWords(look.arrange, key, kind, from, look) ?? "בקומות") : null, same(kept.arrange?.[key], look.arrange?.[key])],
      [look.addedParts?.includes(key) ? "נוסף" : null, !!kept.addedParts?.includes(key)],
    ];
    const shown = entries.filter((e): e is [string, boolean] => !!e[0]);
    return {
      key,
      label: label(key),
      words: shown.map(([w, k]) => (k ? w : `${w} ${NOT_KEPT}`)).join(" · "),
      gone: !!kept.built && !builds(kept.built, key),
      lost: shown.some(([, k]) => !k),
    };
  });
}

/** The look switched to style `to`, ONE edit — `keep`: every shaped entry the new style can take
 *  (`keptEntries`, the rule the dialog's list reads too); else ("להחליף הכל") forms, sizes, levels and
 *  added parts cleared. Finishes, the panels' switches and the row's drawn stones are kept either way:
 *  the dialog lists none of them, and a stone nothing strings any more draws nothing (PR #62 review). */
export function startPointLook(product: Product, kind: SymbolKind | undefined, to: string | undefined, keep: boolean, base?: MapAppearance): MapAppearance {
  // The look switched: the row's own, or `base` — the editor's draft look, which the preview `product`
  // (built for the probe) carries its shapes over.
  const look = base ?? product.appearance!;
  const next = switched(look, to);
  for (const f of SHAPED) delete next[f];
  if (!keep) return next;
  const { built: _built, ...kept } = keptEntries(product, kind, to, look);
  return { ...next, ...kept };
}

/** "ברוק · 3 חלקים שונו" — the starting point's group heading summary; the style alone when nothing was
 *  shaped by hand. */
export function startPointSummary(kind: SymbolKind | undefined, style: string | undefined, n: number): string {
  const name = styleLabel(kind, style);
  if (!n) return name;
  return `${name} · ${n === 1 ? "חלק אחד שונה" : `${n} חלקים שונו`}`;
}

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

/** One part the designer shaped by hand: its name, what was done to it in words, and whether the new
 *  style builds it at all (`gone` — "לא קיים ב״X״", dropped by either answer). */
export interface Customised {
  key: PartKey;
  label: string;
  words: string;
  gone: boolean;
}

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

/** The parts `product` shaped by hand, in words, each marked when the style `to` does not build it — the
 *  dialog's list. One build (the row in the new style). */
export function customisedParts(product: Product, kind: SymbolKind | undefined, to: string | undefined): Customised[] {
  const look = product.appearance;
  const from = drawStyleOf(product);
  const keys = customisedKeys(kind, from, look);
  if (!look || !keys.length) return [];
  const toStyle = drawStyleOf({ ...product, appearance: switched(look, to) });
  const built = builtAfter(product, to);
  const label = (key: PartKey) => [...partsOf(kind, from), ...partsOf(kind, toStyle)].find((p) => p.key === key)?.label ?? key;
  return keys.map((key) => {
    const words = [
      formWords(kind, key, look.forms?.[key]) ?? (look.forms?.[key] ? "צורה משלכם" : null),
      sizeWords(look.sizes?.[key]),
      look.arrange?.[key] ? (treeLevelsWords(look.arrange, key, kind, from, look) ?? "בקומות") : null,
      look.addedParts?.includes(key) ? "נוסף" : null,
    ].filter((w): w is string => !!w);
    return { key, label: label(key), words: words.join(" · "), gone: !!built && !builds(built, key) };
  });
}

/** The look switched to style `to`, ONE edit — `keep`: every shaped entry the new style can take (the
 *  same part built, the same kind of shape; levels only where the new style lays that part in levels,
 *  a layout it cannot lay dropped — cleanArrange; an added part only where it is still built); else
 *  ("להחליף הכל") forms, sizes, levels and added parts cleared, and the drawn stones with them. Finishes
 *  and the panels' switches are kept either way. */
export function startPointLook(product: Product, kind: SymbolKind | undefined, to: string | undefined, keep: boolean, base?: MapAppearance): MapAppearance {
  // The look switched: the row's own, or `base` — the editor's draft look, which the preview `product`
  // (built for the probe) carries its shapes over.
  const look = base ?? product.appearance!;
  const next = switched(look, to);
  if (!keep) {
    for (const f of SHAPED) delete next[f];
    delete next.stones;
    return next;
  }
  const from = drawStyleOf(product);
  const toStyle = drawStyleOf({ ...product, appearance: next });
  const built = builtAfter(product, to);
  const stays = (key: PartKey) => !built || builds(built, key);
  const forms = Object.fromEntries(Object.entries(look.forms ?? {}).filter(([key]) => stays(key) && formOf(kind, key, toStyle) === formOf(kind, key, from)));
  if (Object.keys(forms).length) next.forms = forms;
  else delete next.forms;
  const sizes = cleanSizes(kind, Object.fromEntries(Object.entries(look.sizes ?? {}).filter(([key]) => stays(key))), toStyle);
  if (sizes) next.sizes = sizes;
  else delete next.sizes;
  const levelled = new Set(arrangeableParts(kind, toStyle, next).map((p) => p.key));
  const arrange = cleanArrange(kind, toStyle, Object.fromEntries(Object.entries(look.arrange ?? {}).filter(([key]) => levelled.has(key) && stays(key))), cleanCustomStones(look.stones) ?? [], next);
  if (arrange) next.arrange = arrange;
  else delete next.arrange;
  const added = cleanAddedParts(kind, (look.addedParts ?? []).filter(stays));
  if (added) next.addedParts = added;
  else delete next.addedParts;
  return next;
}

/** "ברוק · 3 חלקים שונו" — the starting point's group heading summary; the style alone when nothing was
 *  shaped by hand. */
export function startPointSummary(kind: SymbolKind | undefined, style: string | undefined, n: number): string {
  const name = styleLabel(kind, style);
  if (!n) return name;
  return `${name} · ${n === 1 ? "חלק אחד שונה" : `${n} חלקים שונו`}`;
}

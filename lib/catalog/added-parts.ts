// "+ חלק" (plan 2026-12-16 part shapes 6b, L12/L13): the parts a style does not build that the row may
// ADD — and how each is added. A part a panel already switches on (a candlestick's guards, a chair's
// cushion, a lamp's fringe) is added by WRITING THAT SWITCH, through the panel's own patch, so the part's
// panel shows it and there is one truth (Q6a); `addedParts` holds only what no switch builds — a
// candlestick's finial (./part-registry.ts ADDED_ONLY).
//
// What is offered is what a build SHOWS: switches are per row, not per style (a bespoke chair ignores its
// skirt, a Sami chandelier may or may not hang arm shades), so `addablePartsOf` probes the row's own
// build with the part added and offers it only where the part appears (the census, plan 6b Task 11).
//
// Pure: no React, no three. Run: npm run check:added-parts
import type { MapAppearance, Product } from "./types";
import type { SymbolKind } from "./symbols";
import { addedOnlyOf, cleanAddedParts, partsOf, type FormKind, type PartKey } from "./part-registry";
import { candlePatch, candleSpecOf, styleDrops, styleGuard } from "./candles";
import { chandelierPatch } from "./chandelier";
import { chairDesignOf, chairDesignPatch } from "./chair";
import { FRINGE_MM, lampPatch, lampSpecOf } from "./lamp";
import { trimPatch } from "./finish";
import { itemScene } from "@/lib/scene/item-scene";
import { builtPieces } from "@/lib/scene/pieces";

export { cleanAddedParts };

/** One part "+ חלק" lists: its name and hint, its kind of shape and whether it repeats (the glyph), and
 *  whether the build already HAS it (listed dimmed, "כבר ב…"). */
export interface AddablePart {
  key: PartKey;
  label: string;
  hint: string;
  form?: FormKind;
  repeats: boolean;
  has: boolean;
}

type Patch = Partial<MapAppearance>;
/** A part's switch: the patch that turns it on and the one that turns it off, each through its panel's
 *  own patch function (so what is stored is what the panel would store), by the style built. */
interface Switch {
  on: (a: MapAppearance, style: string | undefined) => Patch;
  off: (a: MapAppearance, style: string | undefined) => Patch;
}

const candles = (a: MapAppearance, patch: Parameters<typeof candlePatch>[1], style?: string): Patch => ({ candles: candlePatch(candleSpecOf(a), patch, style) as MapAppearance["candles"] });

const SWITCHED: Partial<Record<SymbolKind, Record<PartKey, Switch>>> = {
  candlestick: {
    // A bare holder's candles (CandleSpec.bare).
    // Off against the style's own answer (candles.ts styleGuard / styleDrops — the panel's and the
    // recipe's): explicit "none" only where the style would build the part unasked.
    candles: { on: (a, s) => candles(a, { bare: null }, s), off: (a, s) => candles(a, { bare: true }, s) },
    guards: { on: (a, s) => candles(a, { guard: "cylinder" }, s), off: (a, s) => candles(a, { guard: styleGuard(s) !== "none" ? "none" : null }, s) },
    shades: { on: (a, s) => candles(a, { shades: true }, s), off: (a, s) => candles(a, { shades: null }, s) },
    drops: { on: (a, s) => candles(a, { drops: "some" }, s), off: (a, s) => candles(a, { drops: styleDrops(s) !== "none" ? "none" : null }, s) },
  },
  chandelier: {
    armShades: {
      on: (a, s) => ({ chandelier: chandelierPatch(s, a.chandelier, { armShades: true }) }),
      off: (a, s) => ({ chandelier: chandelierPatch(s, a.chandelier, { armShades: undefined }) }),
    },
  },
  chair: {
    cushion: { on: (a) => ({ chair: chairDesignPatch(chairDesignOf(a), { cushion: "seat" }) as MapAppearance["chair"] }), off: (a) => ({ chair: chairDesignPatch(chairDesignOf(a), { cushion: "none" }) as MapAppearance["chair"] }) },
    skirt: { on: (a) => ({ chair: chairDesignPatch(chairDesignOf(a), { skirt: "straight" }) as MapAppearance["chair"] }), off: (a) => ({ chair: chairDesignPatch(chairDesignOf(a), { skirt: "none" }) as MapAppearance["chair"] }) },
  },
  lamp: {
    fringe: { on: (a) => ({ lamp: lampPatch(lampSpecOf(a), { fringe: { lengthMm: FRINGE_MM } }) as MapAppearance["lamp"] }), off: (a) => ({ lamp: lampPatch(lampSpecOf(a), { fringe: undefined }) as MapAppearance["lamp"] }) },
    trim: { on: (a) => trimPatch(a, true), off: (a) => trimPatch(a, false) },
  },
};

/** What each addable part does, in a few words — the line under its name. */
const HINT: Partial<Record<SymbolKind, Record<PartKey, string>>> = {
  candlestick: {
    candles: "נר בכל כוס",
    guards: "זכוכית סביב כל נר",
    shades: "אהילון קטן על כל נר",
    drops: "טיפות קריסטל בין הזרועות",
    finial: "קישוט מחורט בראש הגוף",
  },
  chandelier: { armShades: "אהילון על כל זרוע" },
  chair: { cushion: "כרית על המושב", skirt: "חצאית בד סביב המושב" },
  lamp: { fringe: "פרנזים בשולי האהיל", trim: "פס מתכת בשפת האהיל" },
};

/** Each kind's name, as "+ חלק" says it: "חלקים לפמוט", "כבר בפמוט". */
export const KIND_NOUN: Partial<Record<SymbolKind, string>> = { candlestick: "פמוט", chandelier: "נברשת", chair: "כיסא", lamp: "מנורה", vase: "כלי" };

/** Whether part `key` can be taken away by "הסרת החלק": a part its switch builds, or one the row added. */
export function removable(look: MapAppearance | undefined, kind: SymbolKind | undefined, key: PartKey): boolean {
  return !!kind && (!!SWITCHED[kind]?.[key] || !!look?.addedParts?.includes(key));
}

/** Whether `key` is a part "+ חלק" can add to `kind` at all — by its switch or as an added part. */
export function addsPart(kind: SymbolKind | undefined, key: PartKey): boolean {
  return !!kind && (!!SWITCHED[kind]?.[key] || addedOnlyOf(kind).includes(key));
}

/** The appearance with every key a patch sets to undefined taken away (a field nothing is left in). */
function applied(look: MapAppearance, patch: Patch): MapAppearance {
  const next = { ...look, ...patch } as Record<string, unknown>;
  for (const [k, v] of Object.entries(patch)) if (v === undefined) delete next[k];
  return next as unknown as MapAppearance;
}

/** The look with part `key` added: its switch written (by `style`), or it joins `addedParts`. A part
 *  "+ חלק" cannot add = the same look. */
export function addPart(look: MapAppearance, kind: SymbolKind | undefined, key: PartKey, style?: string): MapAppearance {
  if (!kind) return look;
  const sw = SWITCHED[kind]?.[key];
  if (sw) return applied(look, sw.on(look, style));
  if (!addedOnlyOf(kind).includes(key)) return look;
  return { ...look, addedParts: cleanAddedParts(kind, [...(look.addedParts ?? []), key]) };
}

/** The look with part `key` taken away ("הסרת החלק"): its switch turned off — to nothing where the
 *  style's own answer is off, else to an explicit off — or its `addedParts` entry dropped. Add then
 *  remove gives back the look it started from. */
export function removePart(look: MapAppearance, kind: SymbolKind | undefined, key: PartKey, style?: string): MapAppearance {
  if (!kind) return look;
  const sw = SWITCHED[kind]?.[key];
  if (sw) return applied(look, sw.off(look, style));
  if (!look.addedParts?.includes(key)) return look;
  return applied(look, { addedParts: cleanAddedParts(kind, look.addedParts.filter((k) => k !== key)) });
}

/** Whether part `key` is in `built` (the build's pieces, lib/scene/pieces.ts builtPieces) — itself or a
 *  slot of it. */
const builds = (built: ReadonlySet<PartKey>, key: PartKey) => built.has(key) || [...built].some((b) => b.startsWith(`${key}.`));

/** The pieces `product` builds, or null when it cannot be built (never a throw). */
function piecesOf(product: Product): ReadonlySet<PartKey> | null {
  try {
    return builtPieces(itemScene(product).scene);
  } catch {
    return null;
  }
}

/** Whether "הסרת החלק" really takes part `key` out of `product`'s build — probed, one build, as adding
 *  is: a switch a bespoke model ignores (a Sami chandelier's own arm shades, a modelled chair's cushion)
 *  removes nothing, so the button is not offered there (PR #62 review). False on a part the build lacks,
 *  one with no switch, or a build that fails. */
export function removesPart(product: Product, kind: SymbolKind | undefined, key: PartKey, style: string | undefined): boolean {
  const look = product.appearance;
  if (!look || !removable(look, kind, key)) return false;
  const before = piecesOf(product);
  if (!before || !builds(before, key)) return false;
  const after = piecesOf({ ...product, appearance: removePart(look, kind, key, style) });
  return !!after && !builds(after, key);
}

/** Every part "+ חלק" lists for `product` drawn as `kind` in `style`, in the registry's order: the parts
 *  `built` already has, dimmed (`has`), and the parts it lacks that the row's build SHOWS once added —
 *  probed, one build each (a switch a bespoke model ignores adds nothing, so is not offered). */
export function addablePartsOf(kind: SymbolKind | undefined, style: string | undefined, built: ReadonlySet<PartKey>, product: Product): AddablePart[] {
  if (!kind) return [];
  const out: AddablePart[] = [];
  for (const def of partsOf(kind, style)) {
    if (!addsPart(kind, def.key)) continue;
    const has = builds(built, def.key);
    if (!has) {
      const after = piecesOf({ ...product, appearance: addPart(product.appearance ?? ({} as unknown as MapAppearance), kind, def.key, style) });
      if (!after || !builds(after, def.key)) continue;
    }
    out.push({ key: def.key, label: def.label, hint: HINT[kind]?.[def.key] ?? "", ...(def.form ? { form: def.form } : {}), repeats: !!def.repeats, has });
  }
  return out;
}

// A PART'S סידור EDITED IN THE ITEM EDITOR — the pure half of the סידור card (plan
// docs/superpowers/plans/2026-12-16-part-shapes-6-arrange.md L8, L9, Task 5): the draft one edit of a
// part's levels makes, for ONE `hist.set` — the arrangement written (cleaned, as saving cleans it), the
// item GROWN to fit a ⌀ or a height typed past its box (./part-fit.ts, by what THIS edit added — R19), and
// a candlestick's arm count following its levels (L8), with the words that say so.
//
// The count on the row (L8): an arranged candlestick's `categoryFields.arms` is Σ of its levels' arms, plus
// the centre candle where the piece had one (the row counted more candles than it laid arms). An untyped
// level's count follows the style's formula OVER that number — so writing Σ would move Σ. Every level of
// a candlestick's arms therefore STORES its count, read off the build (the arms its runs `${id}:${i}`
// name): the number on the row and the number in the room are the same, edit after edit.
//
// Pure: no React, no three, no price. Run: npm run check:arrange-edit
import { cappedCopies, cleanArrange, ITEM_COPIES_MAX, type Arrangement } from "./arrange";
import { fitDimensions } from "./part-fit";
import { grownTo, previewOf, statedOf, type PartDraft, type Reshape } from "./part-size-edit";
import type { PartKey } from "./part-registry";
import { growthWords } from "./part-sizes";
import { cleanCustomStones } from "./stones";
import { drawStyleOf, type SymbolKind } from "./symbols";
import { usesDiameter, type MapAppearance, type Product } from "./types";
import { itemScene } from "@/lib/scene/item-scene";
import { typedLevelHeights } from "@/lib/scene/level-heights";
import { levelViews } from "@/lib/scene/pieces";

/** The arms the room builds for `product`, by level: a run named `${id}:${i}` is level `id`'s; a legacy
 *  run (`i`, `o<i>`) is counted under "". */
export function builtArms(product: Product, shadeId?: string): Map<string, number> {
  const runs = new Set<string>();
  for (const n of itemScene(product, shadeId).scene.nodes) if (n.kind === "body") for (const p of n.parts) if (p.piece === "arms" && p.run !== undefined) runs.add(p.run);
  const out = new Map<string, number>();
  for (const r of runs) {
    const c = r.indexOf(":");
    const id = c > 0 ? r.slice(0, c) : "";
    out.set(id, (out.get(id) ?? 0) + 1);
  }
  return out;
}

const total = (m: Map<string, number>) => [...m.values()].reduce((s, v) => s + v, 0);

/** Did the edit type a level's ⌀ or height anew (L9 — only those grow the item)? */
function typedPlace(before: Arrangement | undefined, after: Arrangement | undefined): boolean {
  const was = new Map((before?.levels ?? []).map((l) => [l.id, l]));
  return (after?.levels ?? []).some((l) => {
    const o = was.get(l.id);
    return (l.heightMm !== undefined && l.heightMm !== o?.heightMm) || (l.diameterMm !== undefined && l.diameterMm !== o?.diameterMm);
  });
}

/**
 * The draft with part `key` arranged as `next` (null = the style's own levels), for ONE history step:
 * cleaned by the row's kind and style; on a candlestick's arms, every level's count stamped from the build
 * and `categoryFields.arms` = Σ (+ the centre candle it had) — held to ITEM_COPIES_MAX; grown to fit when
 * the edit typed a level's ⌀ or height past the box, with "הפריט גדל: …". Null when nothing changes.
 */
export function arrangedDraft(
  d: PartDraft,
  key: PartKey,
  next: Arrangement | null,
  opts: { kind: SymbolKind | undefined; shadeId?: string; reshape?: Reshape },
): { draft: PartDraft; words: string | null } | null {
  const app = statedOf(d);
  const style = app.symbolStyle;
  const stones = cleanCustomStones(app.stones) ?? [];
  const merged = { ...(app.arrange ?? {}) } as Record<string, unknown>;
  if (next) merged[key] = next;
  else delete merged[key];
  let arrange = cleanArrange(opts.kind, style, merged, stones, app);
  if (JSON.stringify(arrange ?? null) === JSON.stringify(app.arrange ?? null)) return null;
  const withArrange = (a: typeof arrange): MapAppearance => {
    const out: MapAppearance = { ...app, arrange: a };
    if (!a) delete out.arrange;
    return out;
  };
  let look: Product = { ...d.look, appearance: withArrange(arrange) };

  // L8: a candlestick's arms — every level's count as built, and the row's count their sum.
  if (opts.kind === "candlestick" && key === "arms") {
    const beforeRow = previewOf({ ...d, look: { ...d.look, appearance: app } });
    const n0 = Number(d.look.categoryFields?.arms) || 0;
    const hadCentre = n0 > total(builtArms(beforeRow, opts.shadeId));
    const levels = arrange?.arms?.levels;
    if (levels?.length) {
      const built = builtArms(previewOf({ ...d, look }), opts.shadeId);
      // The centre candle is read off the row as "more candles than arms" (n > Σ), so its place is held
      // under the cap: levels summing to ITEM_COPIES_MAX with a centre would lose it (PR #60 review).
      const stamped = cappedCopies(levels.map((l) => ({ ...l, count: l.count ?? built.get(l.id) ?? 1 })), ITEM_COPIES_MAX - (hadCentre ? 1 : 0));
      arrange = cleanArrange(opts.kind, style, { ...arrange, arms: { ...arrange!.arms, levels: stamped } }, stones, app);
      const sum = (arrange?.arms?.levels ?? []).reduce((s, l) => s + (l.count ?? 0), 0);
      const n = Math.min(ITEM_COPIES_MAX, sum + (hadCentre ? 1 : 0));
      look = { ...look, appearance: withArrange(arrange), categoryFields: { ...d.look.categoryFields, arms: n } };
    }
  }

  const drafted: PartDraft = { ...d, look };
  if (!typedPlace(app.arrange?.[key], arrange?.[key])) return { draft: drafted, words: null };
  const after = previewOf(drafted);
  const fit = fitDimensions(after, opts.shadeId, previewOf({ ...d, look: { ...d.look, appearance: app } }));
  if (!fit) return { draft: drafted, words: null };
  const grown = pinnedLevels(grownTo(drafted, fit, opts.reshape), after, key, opts.kind, stones);
  const base = grown.shapes[0];
  return { draft: grown, words: growthWords(after.dimensions, previewOf(grown).dimensions, !!base && usesDiameter(base.shape)) };
}

/**
 * `grown` with part `key`'s other levels where they stood in `before` (the row before it grew): an
 * untyped level's height is a share of the item's, so the growth would carry it up with the box — each
 * is stamped with its height as built, in the frame heights are typed in (@/lib/scene/level-heights.ts).
 * Typing one level past the box moves that level and grows the item; it never moves the others.
 */
function pinnedLevels(grown: PartDraft, before: Product, key: PartKey, kind: SymbolKind | undefined, stones: NonNullable<ReturnType<typeof cleanCustomStones>>): PartDraft {
  const app = grown.look.appearance;
  const levels = app?.arrange?.[key]?.levels;
  if (!levels?.some((l) => l.heightMm === undefined)) return grown;
  const style = drawStyleOf(before);
  const stood = new Map(typedLevelHeights(before, key, style, levelViews(itemScene(before).scene, key, style)).map((v) => [v.id, Math.round(v.z)]));
  const pinned = levels.map((l) => (l.heightMm === undefined && stood.has(l.id) ? { ...l, heightMm: stood.get(l.id) } : l));
  const arrange = cleanArrange(kind, app!.symbolStyle, { ...app!.arrange, [key]: { ...app!.arrange![key], levels: pinned } }, stones, app);
  return { ...grown, look: { ...grown.look, appearance: { ...app!, ...(arrange ? { arrange } : {}) } } };
}

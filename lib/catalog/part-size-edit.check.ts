// npm run check:part-size-edit — the self-check of ./part-size-edit.ts (the item editor's מידות door,
// plan docs/superpowers/plans/2026-12-11-part-shapes-3-sizes.md Task 5): the draft one typed size makes,
// the growth written as the quick bar writes the base, the no-op guards, and a candlestick's candle
// written raw (ruling R13). Kept beside it so it never ships in the browser bundle (EVE-54).
import { itemScene } from "@/lib/scene/item-scene";
import { turnableParts } from "@/lib/scene/pieces";
import { candleSpecOf, type CandleSpec } from "./candles";
import { armEndSize, candleBuiltOf, candleSized, grownTo, partSizeOf, previewOf, seatDraft, sizedDraft, withSize, type PartDraft } from "./part-size-edit";
import { chairDesignOf, seatHeightOf } from "./chair";
import { shapesOf } from "./shape-list";
import type { MapAppearance, Product, ShapePart } from "./types";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};

/** A ring candlestick, ⌀40 × 50 cm, as the editor drafts it. */
const row = (appearance: Record<string, unknown> = {}): Product => ({
  id: "edit-row",
  name: "פמוט",
  category: "candlesticks",
  layer: "table",
  dimensions: { diameterMm: 400, heightMm: 500 },
  categoryFields: { arms: 5 },
  styleTags: [],
  variants: [],
  appearance: { shape: "circle", content: "none", symbolStyle: "ring", ...appearance } as unknown as MapAppearance,
} as Product);
const draftOf = (p: Product): PartDraft => ({ look: p, shapes: shapesOf(p) });
const KIND = { kind: "candlestick" as const };

// ── the growth, written as the quick bar writes the base ──
{
  const d = draftOf(row());
  const tall = sizedDraft(d, "body", { heightMm: 600 }, KIND);
  assert(!!tall && tall.draft.look.dimensions.heightMm! > 500 && tall.draft.look.appearance?.sizes?.body?.heightMm === 600, `a body typed past the item writes its size and grows the item's height, in one draft (${tall?.draft.look.dimensions.heightMm})`);
  assert(!!tall?.words?.startsWith("הפריט גדל: ") && tall.words.includes("גובה"), `…and says so (${tall?.words})`);
  assert(tall?.draft.shapes[0] === d.shapes[0], "…a height growth leaves the base shape as it was");
  const wide = sizedDraft(d, "arms", { reachMm: 300 }, KIND);
  const base = wide?.draft.shapes[0];
  assert(!!base && base.diameterMm! > 400 && previewOf(wide!.draft).dimensions.diameterMm === base.diameterMm, `a reach past the box grows a ROUND base's diameter, as the bar's ⌀ does (${base?.diameterMm})`);
  assert(!!wide?.words?.includes("קוטר"), `…said as its ⌀ (${wide?.words})`);
  const small = sizedDraft(d, "body", { heightMm: 100 }, KIND);
  assert(!!small && small.words === null && small.draft.look.dimensions.heightMm === 500 && small.draft.shapes === d.shapes, "a smaller size is written and grows nothing");
}
{
  const d = draftOf(row());
  const fit = { ...d.look.dimensions, heightMm: 500 };
  const at = (s: Partial<ShapePart>): PartDraft => ({ ...d, shapes: [{ ...d.shapes[0], diameterMm: undefined, ...s }, ...d.shapes.slice(1)] });
  const sq = grownTo(at({ shape: "square", widthMm: 400, depthMm: 400 }), { ...fit, widthMm: 700, depthMm: 700 });
  assert(sq.shapes[0].widthMm === 700 && sq.shapes[0].depthMm === 700, `a SQUARE base grows its one side (${sq.shapes[0].widthMm} × ${sq.shapes[0].depthMm})`);
  const rect = grownTo(at({ shape: "rect", widthMm: 400, depthMm: 300 }), { ...fit, widthMm: 400, depthMm: 650 });
  assert(rect.shapes[0].widthMm === 400 && rect.shapes[0].depthMm === 650, `a RECTANGLE grows only the axis that grew (${rect.shapes[0].widthMm} × ${rect.shapes[0].depthMm})`);
  const front = at({ shape: "rect", plane: "front", widthMm: 400, depthMm: 500 });
  const fr = grownTo(front, { ...fit, widthMm: 900, heightMm: 800 });
  assert(fr.shapes === front.shapes && fr.look.dimensions.heightMm === 800, "a FRONT base takes only the height — its depth is a thickness, its face the item's height");
  const same = grownTo(d, { ...d.look.dimensions });
  assert(same.shapes === d.shapes, "a base already at the grown size is not rewritten");
  let reshaped = 0;
  grownTo(at({ shape: "rect", widthMm: 400, depthMm: 300 }), { ...fit, widthMm: 500 }, (x, shapes) => (reshaped++, { ...x, shapes }));
  assert(reshaped === 1, "a grown base goes through the editor's own reshape (its withShapes)");
}

// ── growth by what THIS edit added (ruling R19): no ratchet after a height growth ──
{
  const d = draftOf(row());
  const tall = sizedDraft(d, "body", { heightMm: 600 }, KIND)!;
  const h = tall.draft.look.dimensions.heightMm;
  assert(h === 830, `body 60 cm in one edit grows the item to 83 cm, as R12 measured it (${h})`);
  const cup = sizedDraft(tall.draft, "cup", { diameterMm: 40 }, KIND);
  assert(!!cup && cup.words === null && cup.draft.look.dimensions.heightMm === h && cup.draft.shapes === tall.draft.shapes, `after a height growth, a cup ⌀ edit leaves the dimensions alone (${cup?.draft.look.dimensions.heightMm}, ${cup?.words})`);
  let nudged = tall.draft;
  for (const cm of [61, 62, 63, 64, 65]) nudged = sizedDraft(nudged, "body", { heightMm: cm * 10 }, KIND)?.draft ?? nudged;
  const once = sizedDraft(d, "body", { heightMm: 650 }, KIND)!.draft;
  const a = once.look.dimensions.heightMm;
  const b = nudged.look.dimensions.heightMm;
  assert(Math.abs(a - b) <= 10, `body typed 65 in one go (${a}) and nudged 60 → 65 (${b}) end within 1 cm`);
}

// ── a sized arm's END dragged in part mode writes its size (ruling R22) ──
{
  assert(JSON.stringify(armEndSize({ reachMm: 250, riseMm: 80 }, { x: 301.4, z: 46 })) === JSON.stringify({ reachMm: 301, riseMm: 50 }), "the end's reach to 1 mm, its rise to whole cm");
  assert(armEndSize(undefined, { x: 3, z: -4 }).reachMm === 10 && armEndSize(undefined, { x: 3, z: -4 }).riseMm === 0, "…a reach dragged onto the start is held to 1 cm; a rise under half a cm is level (never −0)");
  const d = draftOf(row());
  const live = withSize(d, "arms", { reachMm: 300 });
  assert(live.look.appearance?.sizes?.arms?.reachMm === 300 && live.look.dimensions === d.look.dimensions && live.shapes === d.shapes, "a live frame writes the size and grows nothing");
  const done = sizedDraft(d, "arms", { reachMm: 300 }, KIND);
  assert(!!done && done.draft.shapes[0].diameterMm === 630, `the release, from the draft the drag began on, grows it once (${done?.draft.shapes[0].diameterMm})`);
}

// ── no edit, no step ──
{
  const d = draftOf(row({ sizes: { body: { heightMm: 300 } } }));
  assert(sizedDraft(d, "body", { heightMm: 300 }, KIND) === null, "a size equal to the stored one is no edit (null)");
  assert(sizedDraft(draftOf(row()), "body", null, KIND) === null, "clearing a part that has no size is no edit");
  const cleared = sizedDraft(d, "body", null, KIND);
  assert(!!cleared && cleared.draft.look.appearance?.sizes === undefined, "clearing the one size leaves no `sizes` at all");
}

// ── a candlestick's candle: CandleSpec, raw (R13), never growing the item (R1) ──
{
  const built = { heightMm: 280, diameterMm: 24 };
  const spec = (d: PartDraft) => d.look.appearance?.candles as CandleSpec | undefined;
  const d = draftOf(row({ candles: { guard: "cylinder" } }));
  const std = sizedDraft(d, "candles", { heightMm: 250 }, { ...KIND, candle: built });
  assert(spec(std!.draft)?.heightMm === 250, `a candle typed to the taper's own 25 cm is KEPT, never folded away (${JSON.stringify(spec(std!.draft))})`);
  assert(spec(std!.draft)?.diameterMm === 24, "…and its untyped ⌀ is the candle as BUILT (2.4), not the kind's 2.2");
  assert(spec(std!.draft)?.guard === "cylinder", "…every other CandleSpec field untouched");
  assert(std!.words === null && std!.draft.look.dimensions === d.look.dimensions && std!.draft.shapes === d.shapes, "a candle edit never grows the item");
  const huge = sizedDraft(d, "candles", { heightMm: 2000 }, { ...KIND, candle: built });
  assert(huge!.words === null && huge!.draft.look.dimensions.heightMm === 500, "…not even a candle taller than the item");
  assert(sizedDraft(std!.draft, "candles", { heightMm: 250, diameterMm: 24 }, { ...KIND, candle: built }) === null, "the same candle typed again is no edit");
  const both = sizedDraft(std!.draft, "candles", null, { ...KIND, candle: built });
  assert(!!both && spec(both.draft)?.heightMm === undefined && spec(both.draft)?.diameterMm === undefined && spec(both.draft)?.guard === "cylinder", "both emptied → both gone, back to the recipe's candle; the guard stays");
  const one = sizedDraft(std!.draft, "candles", { diameterMm: 24 }, { ...KIND, candle: built });
  assert(!!one && spec(one.draft)?.heightMm === undefined && spec(one.draft)?.diameterMm === undefined, "one box emptied clears the pair (one size alone would let the recipe default the other)");
  const bare = sizedDraft(draftOf(row()), "candles", { diameterMm: 30 }, { ...KIND, candle: built });
  assert(JSON.stringify(spec(bare!.draft)) === JSON.stringify({ heightMm: 280, diameterMm: 30 }), `a candle with no spec yet takes the typed ⌀ and the built height (${JSON.stringify(spec(bare!.draft))})`);
  const cleared = sizedDraft(bare!.draft, "candles", null, { ...KIND, candle: built });
  assert(!!cleared && cleared.draft.look.appearance?.candles === undefined, "…and cleared, no CandleSpec is left at all");
  assert(JSON.stringify(partSizeOf(std!.draft.look.appearance, "candlestick", "candles")) === JSON.stringify({ heightMm: 250, diameterMm: 24 }), "the door reads the CandleSpec back as the candle's size");
  assert(partSizeOf(std!.draft.look.appearance, "chandelier", "candles") === undefined, "…a chandelier's candles are `sizes`, never the CandleSpec");
  assert(candleSized(undefined, null, built) === undefined, "nothing typed, nothing stored");
  const fb = candleBuiltOf({ kind: "pillar" });
  assert(fb.heightMm === 150 && fb.diameterMm === 70 && candleBuiltOf(undefined, { h: 180, r: 12 }).diameterMm === 24, "a candle the room has not reported reads its kind's size; one it has, its envelope");
}

// ── the candle door in CandleSpec's terms (ruling R20): one typed field never moves the other ──
// Through the room: what the door reads as built, a ⌀ alone or a height alone typed over it, and the
// candle rebuilt — its wax height (the "candles" envelope) or its ⌀ as before, its kind as it was.
{
  const envOf = (p: Product) => turnableParts(itemScene(p).scene).envelopes.get("candles");
  const cases: [string, Record<string, unknown>][] = [
    ["the recipe's own candle (ring)", {}],
    ["the recipe's own candle (sleeves)", { symbolStyle: "sleeves" }],
    ["the recipe's own candle, guarded", { candles: { guard: "cylinder" } }],
    ...(["taper", "pillar", "hadorit", "led", "floating"] as const).map((k): [string, Record<string, unknown>] => [`a ${k}`, { candles: { kind: k } }]),
  ];
  for (const [what, app] of cases) {
    const p = row(app);
    const env = envOf(p)!;
    const cur = candleSpecOf(p.appearance);
    const built = candleBuiltOf(cur, env);
    const ctx = { ...KIND, candle: built };
    const thick = sizedDraft(draftOf(p), "candles", { diameterMm: Math.round(built.diameterMm) + 6 }, ctx)!;
    const after = envOf(previewOf(thick.draft))!;
    const kindAfter = (thick.draft.look.appearance?.candles as CandleSpec | undefined)?.kind;
    console.log(`  ${what}: built ${built.heightMm.toFixed(1)} × ⌀${built.diameterMm.toFixed(1)}; wax ${env.h.toFixed(1)} → ${after.h.toFixed(1)} with only the ⌀ typed`);
    assert(Math.abs(after.h - env.h) <= 1, `${what}: only the ⌀ typed, the wax stands as high as before (${env.h.toFixed(1)} → ${after.h.toFixed(1)})`);
    assert(kindAfter === cur?.kind, `${what}: …and its kind is not switched (${cur?.kind} → ${kindAfter})`);
    const tall = sizedDraft(draftOf(p), "candles", { heightMm: Math.round(built.heightMm) + 20 }, ctx)!;
    const after2 = envOf(previewOf(tall.draft))!;
    assert(Math.abs(2 * after2.r - 2 * env.r) <= 1, `${what}: only the height typed, the ⌀ stays (${(2 * env.r).toFixed(1)} → ${(2 * after2.r).toFixed(1)})`);
  }
}

// ── a chair (plan 2026-12-16 part shapes 7, G9): the splay grows nothing; the seat height moves the item ──
{
  const chair = (style: string, more: Record<string, unknown> = {}): Product => ({ id: "chair-row", name: "כיסא", category: "chairs", layer: "floor", dimensions: { widthMm: 450, depthMm: 500, heightMm: 900 }, categoryFields: {}, styleTags: [], variants: [], appearance: { shape: "rect", content: "none", symbolStyle: style, ...more } as unknown as MapAppearance }) as Product;
  for (const style of ["dining", "chiavari", "crossback"]) {
    const d = draftOf(chair(style));
    const out = sizedDraft(d, "legs", { reachMm: 60 }, { kind: "chair" });
    assert(!!out && out.words === null && JSON.stringify(previewOf(out.draft).dimensions) === JSON.stringify(previewOf(d).dimensions) && out.draft.look.appearance?.sizes?.legs?.reachMm === 60, `${style}: a 6 cm splay is written and grows nothing — a wider box would re-lay a wider seat`);
  }
  const d = draftOf(chair("chiavari"));
  const low = seatDraft(d, 400)!;
  assert(!!low && chairDesignOf(low.look.appearance)?.seatMm === 400 && low.look.dimensions.heightMm === 850 && seatHeightOf(previewOf(low)) === 400, `the seat at 40 cm (was ${seatHeightOf(previewOf(d))}): seatMm 400 and the height 90 → ${(low.look.dimensions.heightMm ?? 0) / 10} cm, in ONE draft`);
  assert(low.shapes === d.shapes, "…the base shape untouched");
  const high = seatDraft(d, 600)!;
  assert(high.look.dimensions.heightMm === 1050 && chairDesignOf(high.look.appearance)?.seatMm === 600, "a seat at 60 cm: the height 105 cm");
  assert(seatDraft(d, 450) === null && seatDraft(low, 400) === null, "the seat already there: no draft, no step");
  const bar = seatDraft(draftOf(chair("dining")), 5000)!;
  assert(chairDesignOf(bar.look.appearance)?.seatMm === 1000 && bar.look.dimensions.heightMm === 1450, "past 100 cm the seat is held at 100, the height moved by the same Δ");
}

console.log("check:part-size-edit — ok");

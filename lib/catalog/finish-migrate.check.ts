// npm run check:finish-migrate — the self-check of ./finish-migrate.ts, kept beside it so it never ships in the browser bundle (EVE-54).
// One case per old field, each read back as the new one and gone from where it was; every case
// idempotent, free of legacy afterwards, and RESOLVED exactly as before — every part of its kind, in
// the row and in every shade (the row check, scripts/finish-migrate.check.ts, proves the same of the
// real catalog by building it).
import type { MapAppearance, Variant } from "./types";
import type { SymbolKind } from "./symbols";
import { hasLegacy, migrateLegacy, shapeMaterialsAsFinishes, withoutOldMaterial } from "./finish-migrate";
import { lookOf, shapesOf } from "./shape-list";
import { patchShapeFinish } from "./finish-edit";
import { itemScene } from "../scene/item-scene";
import { sceneHash } from "../scene/parity";
import type { Product } from "./types";
import { chairPatternOf, ownFinish, partKeysOf, resolveFinish, statedFinish } from "./finish";
import { finishAt, patchFinish } from "./finish-edit";
import { glassSpecOf } from "./glass";
import { lampSpecOf } from "./lamp";
import { ROOT } from "./part-registry";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
/** A key-sorted copy, so two objects that say the same compare equal whatever order they were built in. */
const sorted = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(sorted) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, sorted((v as Record<string, unknown>)[k])])) : v;
const same = (a: unknown, b: unknown): boolean => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

const variants: Variant[] = [
  { id: "v1", name: "זהב" },
  { id: "v2", name: "שחור" },
  // A placed shade is archived, never deleted (F-4.5): its placements still wear its look.
  { id: "v3", name: "כסף", archived: true },
  // A shade with a swatch: its tone is the swatch, never its old material's.
  { id: "v4", name: "ירוק", swatch: "#00aa00" },
];
const plain: MapAppearance = { shape: "rect", content: "none" };

/** Every case: the appearance, the kind it is drawn as, and what is said of it. */
const cases: { what: string; kind: SymbolKind | undefined; a: MapAppearance; asWas?: MapAppearance }[] = [];
/** `asWas`: the row as the 3D read it where the migration drops an old root material nothing built in
 *  (it is no part of "resolves as it did"). */
const add = (what: string, kind: SymbolKind | undefined, a: MapAppearance, asWas?: MapAppearance): MapAppearance => {
  cases.push({ what, kind, a, asWas });
  return migrateLegacy(a, kind, variants);
};

// ── `pieces` / `shadePieces` → `finishes` / `shadeFinishes`, under the registry keys ─────────────────
{
  const a: MapAppearance = {
    ...plain,
    pieces: { seat: { colour: "#AA0000", material: "velvet" }, frame: { material: "metal" }, cushion: { colour: "#ffffff" } },
    shadePieces: { v1: { seat: { colour: "#111111" } }, v3: { frame: { colour: "#c0c0c0" } }, gone: { seat: { colour: "#222222" } } },
  };
  const m = add("a chair's pieces, row and shades", "chair", a);
  assert(!("pieces" in m) && !("shadePieces" in m), "pieces / shadePieces: the old maps are gone");
  assert(
    same(m.finishes?.seat, { colour: "#aa0000", material: "velvet" }) && same(m.finishes?.frame, { material: "metal" }) && same(m.finishes?.cushion, { colour: "#ffffff" }),
    "pieces: each piece's look is the part's finish under the same key, its colour lower-cased",
  );
  assert(same(m.shadeFinishes?.v1?.seat, { colour: "#111111" }) && same(m.shadeFinishes?.v3?.frame, { colour: "#c0c0c0" }), "shadePieces: each shade's pieces are that shade's finishes — an archived shade's too");
  assert(!m.shadeFinishes?.gone, "shadePieces: a shade id that is no variant of the row is dropped");
}
{
  const a: MapAppearance = { ...plain, pieces: { shade: { colour: "#FFFFFF", open: true }, candles: { colour: "#eeeeee" } }, shadePieces: { v2: { shade: { material: "paper" } } } };
  const m = add("a candlestick's small shades", "candlestick", a);
  assert(same(m.finishes?.shades, { colour: "#ffffff", open: true }) && !m.finishes?.shade, "candlestick: the old `shade` piece is its part `shades`, never a `shade`");
  assert(same(m.shadeFinishes?.v2?.shades, { material: "paper" }) && same(m.finishes?.candles, { colour: "#eeeeee" }), "candlestick: a shade's `shade` piece is its `shades` too; the candles keep their key");
}
add("a chandelier's pieces", "chandelier", { ...plain, pieces: { shade: { colour: "#e0c080" }, crystal: { material: "crystal" }, arms: { colour: "#c9a24a" } } });

// ── `chair.pattern` / `patternColour` → the seat's pattern ───────────────────────────────────────────
{
  const a: MapAppearance = { ...plain, chair: { pattern: "stripes", patternColour: "#F4F2EE", cushion: "seat", backPanel: true } };
  const m = add("a chair's woven stripes", "chair", a);
  assert(same(m.chair, { cushion: "seat", backPanel: true }), "chair: pattern and patternColour leave the design, every other field stays");
  assert(same(m.finishes?.seat?.pattern, chairPatternOf({ pattern: "stripes", patternColour: "#f4f2ee" })), "chair: the weave is the seat's pattern — its own colour (tone) and the row's second");
}
{
  const m = add("a chair whose design is its weave alone", "chair", { ...plain, chair: { pattern: "cane" } });
  assert(!("chair" in m) && same(m.finishes?.seat?.pattern, { kind: "cane" }), "chair: a design that was only its weave leaves no empty `chair`; cane is the seat's");
}
{
  const m = add("a plain weave", "chair", { ...plain, chair: { pattern: "plain", patternColour: "#123456", cushion: "seat-back" } });
  assert(same(m.chair, { cushion: "seat-back" }) && !m.finishes, "chair: a plain weave said nothing — it goes, and no pattern is written (plain would stop the seat's inheritance)");
}

// ── the row's `glass` → `item.relief` ────────────────────────────────────────────────────────────────
{
  const a: MapAppearance = { ...plain, glass: { relief: "ribbed", rimBand: "#C9A24A", lustre: true } };
  const m = add("a pressed glass", "vase", a);
  assert(!("glass" in m) && same(m.finishes?.[ROOT]?.relief, glassSpecOf(a)), "glass: the row's relief is the root's (item.relief), and `glass` is gone");
}

// ── a lamp's trim and fringe colours → its `trim` / `fringe` parts ───────────────────────────────────
{
  const a: MapAppearance = { ...plain, lamp: { trim: "#C9A24A", fringe: { lengthMm: 80, colour: "#112233" }, sides: 6 } };
  const m = add("a lamp's trim and fringe", "lamp", a);
  assert(same(m.finishes?.trim, { colour: "#c9a24a" }) && same(m.finishes?.fringe, { colour: "#112233" }), "lamp: the trim's and the fringe's colours are those parts' finishes");
  assert(same(m.lamp, { trim: "#C9A24A", fringe: { lengthMm: 80 }, sides: 6 }), "lamp: the fringe's colour leaves the spec; `trim` and the fringe's length stay — they decide what is BUILT");
  const bare = migrateLegacy({ ...plain, lamp: { fringe: { colour: "#112233" } } }, "lamp", variants);
  assert(lampSpecOf(bare)?.fringe?.lengthMm === 60, "lamp: a fringe that said only its colour keeps its (empty) object — it is still built, at the default length");
}
{
  // R17: an old gold band keeps its gold against an old trim — the band wears what the trim STATES in
  // the new fields (statedFinish), so a trim colour written there would recolour it.
  const a: MapAppearance = { ...plain, glass: { relief: "ribbed", rimBand: "#c9a24a" }, lamp: { trim: "#112233" } };
  const m = add("a lamp with a gold band and a trim", "lamp", a);
  assert(!m.finishes?.trim && m.lamp?.trim === "#112233" && same(statedFinish(m, "trim"), statedFinish(a, "trim")), "R17: under a gold band the trim's colour stays in `lamp.trim` alone, and the trim states nothing new");
  const b: MapAppearance = { ...plain, shadeFinishes: { v2: { "shade.outside": { relief: { relief: "cut", rimBand: "#d4af37" } } } }, lamp: { trim: "#112233", fringe: { colour: "#445566" } } };
  const mb = add("a lamp whose shade's own relief draws a band, in one shade", "lamp", b);
  assert(!mb.finishes?.trim && same(mb.finishes?.fringe, { colour: "#445566" }) && same(statedFinish(mb, "trim", "v2"), statedFinish(b, "trim", "v2")), "R17: a band a new relief draws, in any shade, keeps the trim's colour off the new fields too — the fringe's still moves");
}
{
  const a: MapAppearance = { ...plain, lamp: { trim: "#c9a24a", fringe: { lengthMm: 80, colour: "#112233" } } };
  const m = add("a chandelier's lamp spec", "chandelier", a);
  assert(same(m.lamp, a.lamp) && !m.finishes, "lamp: on a chandelier the spec's colours stay where its pendants and drums read them (the finish model reads them for a lamp only)");
  assert(!hasLegacy(a, "chandelier") && hasLegacy({ ...a }, "lamp"), "hasLegacy: a lamp spec's fringe colour is legacy on a lamp, and not on a chandelier");
}

// ── `material`, `shadeMaterials`, `baseMaterial` ─────────────────────────────────────────────────────
{
  const a: MapAppearance = { ...plain, baseMaterial: "wood", material: "metal", shadeMaterials: { v1: "glass-clear" } };
  const m = add("a first shape's material over the row's and a shade's", undefined, a);
  assert(m.baseMaterial === "wood" && !m.finishes && resolveFinish(m, undefined, ROOT, "v1").material === "wood", "baseMaterial: it stays where it is, never copied into the root's finish — R12 reads it there, in every shade");
  assert(!("material" in m) && !("shadeMaterials" in m) && !m.shadeFinishes, "baseMaterial: the row's material and every shade's are dropped — neither ever won over it");
  // The shape editor still writes the first shape's material to `baseMaterial`: after a migration a
  // change there reaches the item, because nothing new stands over it.
  assert(resolveFinish({ ...m, baseMaterial: "stone" }, undefined, ROOT).material === "stone", "baseMaterial: changed after the migration, the first shape's material still reaches the item");
  // The drawer's row material over it, then cleared: the base again, and a second migration writes
  // nothing back over it.
  const set = patchFinish(m, ROOT, { shade: null }, { material: "metal" });
  const cleared = patchFinish(set, ROOT, { shade: null }, { material: undefined });
  assert(resolveFinish(set, undefined, ROOT).material === "metal" && resolveFinish(cleared, undefined, ROOT).material === "wood", "baseMaterial: a row material stated over it wins, and cleared, the first shape's is back");
  assert(finishAt(migrateLegacy(cleared, undefined, variants), ROOT, { shade: null }).material === undefined, "baseMaterial: a cleared row material stays cleared — the migration copies nothing back");
}
// An unconverted kind's old root material was never built in — the root's new material now dresses such
// a body, so promoting it would change how the row looks: dropped. Except where the item's TONE comes
// from it (a shade with no swatch, a row with no fill): there it stays, as it is, unpromoted. A bar, a
// column and a row with no picture built in it (or keep their own): promoted as above.
{
  const swatchless: MapAppearance = { ...plain, material: "marble", shadeMaterials: { v1: "wood" }, finishes: { item: { shine: "gloss" } } };
  for (const kind of ["sofa", "pergola", "tree"] as const) {
    const m = add(`a ${kind}'s old root material, no swatch and no fill`, kind, swatchless);
    assert(m.material === "marble" && same(m.shadeMaterials, { v1: "wood" }) && same(m.finishes, { item: { shine: "gloss" } }) && !m.shadeFinishes, `${kind}: where the tone comes from the old root material it is kept as it is, and promoted nowhere`);
    assert(hasLegacy(m, kind, variants) === false && hasLegacy(swatchless, kind, variants) === false, `${kind}: a kept old root material is not left to migrate`);
  }
  const filled: MapAppearance = { ...swatchless, style: { fill: "#aabbcc" } };
  const mf = add("a sofa's old root material under a row fill", "sofa", filled, (({ material: _m, shadeMaterials: _s, ...rest }) => rest)(filled));
  assert(!("material" in mf) && !("shadeMaterials" in mf) && same(mf.finishes, { item: { shine: "gloss" } }) && !mf.shadeFinishes, "sofa: a row with a fill takes its tone from it — the old root materials are dropped");
  const mixed: MapAppearance = { ...plain, shadeMaterials: { v1: "wood", v4: "marble" } };
  const mm = add("a sofa's shade materials, one shade with a swatch", "sofa", mixed, { ...plain, shadeMaterials: { v1: "wood" } });
  assert(same(mm.shadeMaterials, { v1: "wood" }) && !mm.shadeFinishes, "sofa: the swatched shade's old material is dropped, the swatchless shade's kept");
  for (const kind of ["bar", "column", undefined] as const) {
    const m = add(`a ${kind ?? "no-picture"} row's old root material`, kind, swatchless);
    assert(m.finishes?.item?.material === "marble" && m.finishes.item.shine === "gloss" && m.shadeFinishes?.v1?.item?.material === "wood" && !("material" in m), `${kind ?? "no picture"}: its recipe builds in the old material, so it is promoted`);
  }
}
{
  const a: MapAppearance = { ...plain, material: "metal", shadeMaterials: { v1: "glass-clear", v2: "ceramic", v3: "stone", gone: "wood", v4: "nonsense" } };
  const m = add("a row's material and its shades'", undefined, a);
  assert(m.finishes?.[ROOT]?.material === "metal" && !("material" in m) && !("shadeMaterials" in m), "material: the row's is the root's finish, and both old fields are gone");
  assert(
    m.shadeFinishes?.v1?.[ROOT]?.material === "glass-clear" && m.shadeFinishes?.v2?.[ROOT]?.material === "ceramic" && m.shadeFinishes?.v3?.[ROOT]?.material === "stone",
    "shadeMaterials: each shade's is that shade's root finish",
  );
  assert(!m.shadeFinishes?.gone && !m.shadeFinishes?.v4, "shadeMaterials: a shade that is no variant, and a word that is no material, are dropped");
}

// ── a field the new map already states wins ──────────────────────────────────────────────────────────
{
  const a: MapAppearance = {
    ...plain,
    pieces: { seat: { colour: "#aa0000", material: "velvet" } },
    finishes: { seat: { colour: "#00aa00" } },
    shadePieces: { v1: { seat: { colour: "#0000aa", material: "linen" } } },
    shadeFinishes: { v1: { seat: { material: "leather" } } },
  };
  const m = add("new fields beside old ones", "chair", a);
  assert(same(m.finishes?.seat, { colour: "#00aa00", material: "velvet" }), "new beats old: the row's stated colour stays, the old piece fills the material");
  assert(same(m.shadeFinishes?.v1?.seat, { material: "leather" }), "new beats old: the shade's stated material stays, and its old colour — which the row's new colour beat (R12) — is not written");
}
{
  const a: MapAppearance = { ...plain, finishes: { [ROOT]: { material: "wood" } }, shadeMaterials: { v1: "glass-clear" } };
  const m = add("a half-migrated row: a new row material beside old shade materials", undefined, a);
  assert(resolveFinish(a, undefined, ROOT, "v1").material === "wood" && resolveFinish(m, undefined, ROOT, "v1").material === "wood", "R12: a new row material beat every old shade material, so v1 is still wood");
  assert(!m.shadeFinishes && !("shadeMaterials" in m), "R12: the shade materials it beat are dropped, never promoted over it");
}
{
  // A shade that states its own material keeps it whatever the row's old fields say.
  add("a shade's new material beside a row's old one", undefined, { ...plain, material: "metal", shadeFinishes: { v2: { [ROOT]: { material: "glass-tinted", shine: "gloss" } } } });
  add("nothing old at all", "chair", { ...plain, finishes: { seat: { colour: "#123456" } }, shadeFinishes: { v1: { frame: { material: "metal" } } }, chair: { cushion: "seat" } });
}

// ── every case: idempotent, legacy-free, resolved as before, the argument untouched ──────────────────
const shades = [undefined, ...variants.map((v) => v.id)];
for (const { what, kind, a, asWas: wasGiven } of cases) {
  const before = JSON.stringify(a);
  const asWas: MapAppearance = wasGiven ?? a;
  const m = migrateLegacy(a, kind, variants);
  assert(JSON.stringify(a) === before, `${what}: the argument is never touched`);
  assert(same(migrateLegacy(m, kind, variants), m), `${what}: migrating twice is migrating once`);
  assert(!hasLegacy(m, kind, variants) && (m.material !== undefined || m.shadeMaterials !== undefined || !hasLegacy(m, undefined, variants)), `${what}: nothing old is left, for its kind and with no kind known`);
  let resolved = true;
  for (const v of shades)
    for (const key of new Set([...partKeysOf(a, kind, v), ...partKeysOf(m, kind, v)]))
      if (!same(resolveFinish(asWas, kind, key, v), resolveFinish(m, kind, key, v)) || !same(ownFinish(asWas, kind, key, v), ownFinish(m, kind, key, v))) {
        resolved = false;
        console.error(`  ${what}: ${key} in ${v ?? "the row"} was ${JSON.stringify(resolveFinish(asWas, kind, key, v))}, now ${JSON.stringify(resolveFinish(m, kind, key, v))}`);
      }
  assert(resolved, `${what}: every part resolves as it did, in the row and in every shade`);
}
assert(cases.filter((c) => hasLegacy(c.a, c.kind)).length === cases.length - 2, "hasLegacy: every case but the two with nothing old (a chandelier's lamp colours, new fields alone) says it has legacy");
assert(migrateLegacy(undefined, "chair", variants) === undefined && !hasLegacy(undefined, "chair"), "no appearance: nothing to migrate (undefined back, never a shapeless look), nothing old");

// ── Review Focus 1: the drawer writes a row material on a row whose shades have their own ────────────
{
  const a: MapAppearance = { ...plain, shadeMaterials: { v1: "glass-clear", v2: "metal" } };
  const written = patchFinish(migrateLegacy(a, undefined, variants), ROOT, { shade: null }, { material: "wood" });
  assert(
    resolveFinish(written, undefined, ROOT, "v1").material === "glass-clear" && resolveFinish(written, undefined, ROOT, "v2").material === "metal" && resolveFinish(written, undefined, ROOT).material === "wood",
    "Review Focus 1: migrated first, a row material of wood leaves v1 in clear glass and v2 in metal",
  );
  const unmigrated = patchFinish(a, ROOT, { shade: null }, { material: "wood" });
  assert(resolveFinish(unmigrated, undefined, ROOT, "v1").material === "wood", "…which is why it migrates first: written beside the old fields, the new row material beats every shade's (R12)");
}

// ── A drawn shape's old material is its finish's (the final review of plan 2) ─────────────────────────
{
  const row = (appearance: MapAppearance): Product =>
    ({ id: "shp", name: "בסיס ועיגול", category: "other", layer: "floor", dimensions: { widthMm: 1200, depthMm: 600, heightMm: 900 }, variants: [], appearance }) as unknown as Product;
  const p = row({ ...plain, baseMaterial: "marble", parts: [{ id: "q", shape: "circle", diameterMm: 500, x: 900, y: 0, rotation: 0, material: "metal" }] });
  const saved = (shapes: ReturnType<typeof shapesOf>): Product => ({ ...p, ...lookOf(p, shapes) });
  const hash = (x: Product) => sceneHash(itemScene(x).scene);
  const moved = shapeMaterialsAsFinishes(shapesOf(p));
  assert(moved.every((s) => s.material === undefined) && moved[0].finish?.material === "marble" && moved[1].finish?.material === "metal", "shapes: an old material is moved into the shape's row finish and the old field dropped");
  assert(hash(saved(moved)) === hash(p) && hash(saved(shapesOf(p))) === hash(p), "shapes: the row builds exactly as it did after the move (scene hash)");
  assert(saved(moved).appearance?.baseMaterial === undefined && saved(moved).appearance?.baseFinish?.material === "marble", "shapes: the first shape's moved material is saved as baseFinish, no baseMaterial");
  const cleared = moved.map((s) => patchShapeFinish(withoutOldMaterial(s, { material: undefined }), { shade: null }, { material: undefined }));
  const out = saved(cleared);
  assert(!JSON.stringify(out.appearance).includes('"marble"') && !JSON.stringify(out.appearance).includes('"metal"'), "shapes: a cleared material is gone everywhere — baseMaterial, baseFinish and the part");
  assert(shapesOf(out).every((s) => s.material === undefined && !s.finish?.material), "shapes: …and stays cleared on reopen");
  assert(hash(out) !== hash(p), "shapes: clearing the materials changes the build (the test is not vacuous)");
  assert(shapeMaterialsAsFinishes(moved) === moved, "shapes: a second pass changes nothing");
  // A finish that states a material already: the old field never won — dropped, the finish untouched.
  const stated = shapeMaterialsAsFinishes([{ ...moved[1], finish: { material: "wood" }, material: "metal" }]);
  assert(stated[0].material === undefined && stated[0].finish?.material === "wood", "shapes: an old material under a stated one is dropped");
  // A textured shape keeps its old material (a finish material would let the texture go) until edited.
  const textured = { ...moved[1], finish: undefined, material: "metal", texture: "wood" as const };
  assert(shapeMaterialsAsFinishes([textured])[0].material === "metal", "shapes: a textured shape keeps its old material on open");
  assert(withoutOldMaterial(textured, { material: undefined }).material === undefined && withoutOldMaterial(textured, { shine: "gloss" } as never).material === "metal", "shapes: …and loses it when its row material is edited, not another field");
}

console.log("check:finish-migrate — all ok");

// THE OLD FIELDS REWRITTEN AS FINISHES, IN ONE STEP (2026-11-30, the item editor plan 2 task 3; spec
// docs/superpowers/specs/2026-11-29-item-editor-parts-and-finishes-design.md §2.3, plan 1's "Plan 2
// must").
//
// lib/catalog/finish.ts reads the OLD fields as finishes, under the new ones, in the level order R12:
// the shade's new finish → the row's new finish → `baseMaterial` → the shade's old fields → the row's.
// A row that holds both vocabularies is therefore ambiguous to edit: a new ROW material written beside
// old SHADE materials beats every one of them. `migrateLegacy` moves every old field into the new
// maps at once, so the drawer and the editor only ever hold one vocabulary — and it moves them so that
// every part resolves EXACTLY as it did, in the row and in every shade (checked part by part in
// ./finish-migrate.check.ts, and by building every real row in scripts/finish-migrate.check.ts):
//   - `pieces` / `shadePieces` → `finishes` / `shadeFinishes`, each piece under the part it is read as
//     (finish.ts partOfPiece — a candlestick's `shade` piece is its part `shades`): its colour,
//     material and open frame;
//   - `chair.pattern` / `patternColour` → the `seat`'s pattern (finish.ts chairPatternOf); every other
//     chair field stays, and a design that was only its weave leaves no empty `chair`;
//   - the row's `glass` → `item.relief`;
//   - on a LAMP, `lamp.trim` / `lamp.fringe.colour` → the `trim` / `fringe` colours; the fringe's
//     colour leaves the spec, while `lamp.trim` and the fringe itself stay, because they decide what is
//     BUILT. One exception: on a row that draws a gold band round a pressed glass lip anywhere (an old
//     `glass.rimBand`, or a relief's in any finish), the trim's colour is NOT written as the trim's
//     finish — ruling R17 keeps an old band's gold against an old trim, and the band wears what its
//     part (the trim) states in the NEW fields (finish.ts statedFinish), so a trim colour written there
//     would recolour the band. It stays in `lamp.trim`, read as the trim's colour under the new fields
//     as it always was. On any other kind the spec's colours stay where they are: the finish model reads
//     them for a lamp only, and a chandelier's pendants and drums read them off the spec
//     (lib/scene/overhead.ts);
//   - `baseMaterial` set → the row's `material` and every `shadeMaterials` are dropped (none ever won
//     over it, R9) and `baseMaterial` stays where it is: R12 reads it between the row's new finish and
//     every old field, so nothing moves. It is NOT copied into the root's finish: the root's finish owns
//     the item's material from now on, and a copy there would beat the first shape's material — which
//     the item editor now writes as the base shape's own finish (`baseFinish` / `baseShadeFinishes`,
//     plan 2 task 12), read by finish.ts `legacyShape` in the same R12 slot, ahead of `baseMaterial` —
//     and would come back after the drawer's row material was cleared;
//   - else the row's `material` → `item.material`, each `shadeMaterials[v]` → `shadeFinishes[v].item`;
//   - `material` and `shadeMaterials` are removed either way — and on a kind with no parts of its own
//     whose recipe never built in an old root material (a sofa, a tree, a pergola…: everything but a bar,
//     a column and a row with no picture, part-fields.ts ROOT_MATERIAL_ELSEWHERE), they are DROPPED, not
//     promoted: the root's new material now dresses such a body, and promoting a field that never did
//     anything would change how the row looks (the 3D reads the root of those kinds in the new fields
//     alone, lib/scene/items.ts rootDressed). The one exception is where the item's TONE comes from the
//     old material (ItemContext.tone: the shade's swatch, else the row's style.fill, else the material's
//     own tone): there the old field is KEPT, as it is and unpromoted — dropping it would change the
//     colour the row is built in. A shade with a swatch, or a row with a fill, has no such need.
// A field the new maps already state wins, field by field (a pattern whole) — so a second migration
// changes nothing. And an old SHADE field is written only where nothing above it in R12 answered: a
// shade's old field that the row's new finish (or `baseMaterial`) beat is dropped, never promoted over
// it. A shade that is no variant of the row is dropped; an archived one is kept (its placements still
// wear it — removeVariant archives exactly the shades that are placed).
//
// Pure: no React, no three. Run: npm run check:finish-migrate (and check:finish-migrate-rows).
import type { MapAppearance, ShapePart, Variant } from "./types";
import type { SymbolKind } from "./symbols";
import { chairPatternOf, cleanFinish, fillFrom, partOfPiece, pieceFinish, withFinish, withShadeFinish, type Finish } from "./finish";
import { chairDesignOf } from "./chair";
import { glassSpecOf } from "./glass";
import { lampSpecOf } from "./lamp";
import { isMaterial } from "./material";
import { hasSurface } from "./textures";
import { PIECE_KEYS } from "./pieces";
import { ROOT, type PartKey } from "./part-registry";
import { isUnconverted, ROOT_MATERIAL_ELSEWHERE } from "./part-fields";

type Said = Record<PartKey, Finish>;

const isPiece = (k: string): boolean => (PIECE_KEYS as string[]).includes(k);
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** `f` added to what `out` says of `key`. */
function put(out: Said, key: PartKey, f: Finish | undefined): void {
  if (f && Object.keys(f).length) out[key] = { ...out[key], ...f };
}

/** Whether the row draws a gold band round a pressed glass lip anywhere: its old `glass`, or a relief
 *  stated in any finish — the row's or a shade's, the root's or a part's. */
function drawsBand(a: MapAppearance): boolean {
  if (glassSpecOf(a)?.rimBand) return true;
  return [a.finishes, ...Object.values(a.shadeFinishes ?? {})].some((map) => isObject(map) && Object.values(map).some((f) => !!cleanFinish(f)?.relief?.rimBand));
}

/** What the row's OLD fields say, part by part — what finish.ts reads them as (legacyRow), the weave
 *  on any kind (where nothing is drawn as a chair it is read nowhere, and it is the seat's once it is). */
function oldRow(a: MapAppearance, kind: SymbolKind | undefined, material: boolean): Said {
  const out: Said = {};
  if (isObject(a.pieces)) for (const [piece, raw] of Object.entries(a.pieces)) if (isPiece(piece)) put(out, partOfPiece(kind, piece), pieceFinish(raw));
  put(out, ROOT, { ...(material && isMaterial(a.material) ? { material: a.material } : {}), ...(glassSpecOf(a) ? { relief: glassSpecOf(a) } : {}) });
  const weave = chairPatternOf(chairDesignOf(a));
  if (weave) put(out, "seat", { pattern: weave });
  if (kind === "lamp") {
    const lamp = lampSpecOf(a);
    if (lamp?.trim && !drawsBand(a)) put(out, "trim", { colour: lamp.trim });
    if (lamp?.fringe?.colour) put(out, "fringe", { colour: lamp.fringe.colour });
  }
  return out;
}

/** What one shade's OLD fields say, part by part (legacyShade). */
function oldShade(a: MapAppearance, kind: SymbolKind | undefined, variantId: string, material: boolean): Said {
  const out: Said = {};
  const pieces = a.shadePieces?.[variantId];
  if (isObject(pieces)) for (const [piece, raw] of Object.entries(pieces)) if (isPiece(piece)) put(out, partOfPiece(kind, piece), pieceFinish(raw));
  const m = a.shadeMaterials?.[variantId];
  if (material && isMaterial(m)) put(out, ROOT, { material: m });
  return out;
}

const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * The old root materials an UNCONVERTED kind (one whose recipe never built in them — see the head of
 * this file) keeps because its tone comes from them: the row's `material` when the row has no fill
 * (`style.fill`), and a shade's when it has no swatch of its own either. Nothing is kept on any other
 * kind (promoted, then removed) nor — when the row has a fill — anywhere.
 */
function keptRoot(a: MapAppearance, kind: SymbolKind | undefined, variants: readonly Variant[], style: string | undefined): { row: boolean; shades: string[] } {
  const none = { row: false, shades: [] as string[] };
  if (!isUnconverted(kind, style) || ROOT_MATERIAL_ELSEWHERE.has(kind ?? null) || HEX.test(a.style?.fill ?? "")) return none;
  const shades = variants.filter((v) => !HEX.test(v.swatch ?? "") && isMaterial(a.shadeMaterials?.[v.id])).map((v) => v.id);
  return { row: isMaterial(a.material), shades: [...new Set(shades)] };
}

/** `from` without the fields `stated` sets (a pattern as one field). */
function unstated(from: Finish, stated: Finish): Finish {
  const out: Finish = { ...from };
  for (const field of Object.keys(stated) as (keyof Finish)[]) delete out[field];
  return out;
}

/**
 * `appearance` with every old field rewritten as finishes (see the head of this file): the row's
 * and each shade's in `variants` (a shade id that is none of them is dropped). `kind` is the picture it
 * is drawn as (symbolOf) — it decides a candlestick's `shades` and whether the lamp spec's colours are
 * a lamp's parts. `style` says whether the kind has parts (isUnconverted); the old fields map key for
 * key whatever the style. A new object; the argument is never touched. Idempotent. A row with no
 * appearance has nothing to rewrite: undefined.
 */
export function migrateLegacy(appearance: MapAppearance, kind: SymbolKind | undefined, variants: readonly Variant[], style?: string): MapAppearance;
export function migrateLegacy(appearance: MapAppearance | undefined, kind: SymbolKind | undefined, variants: readonly Variant[], style?: string): MapAppearance | undefined;
export function migrateLegacy(appearance: MapAppearance | undefined, kind: SymbolKind | undefined, variants: readonly Variant[], style?: string): MapAppearance | undefined {
  if (!appearance) return undefined;
  const a = appearance;
  const next: MapAppearance = { ...a };
  const stated = (key: PartKey): Finish => cleanFinish(a.finishes?.[key]) ?? {};
  // `baseMaterial`: the root's material between the row's new finish and every old field (R12).
  const base: Said = isMaterial(a.baseMaterial) ? { [ROOT]: { material: a.baseMaterial } } : {};
  /** What answers a part in the row before any shade's old field: its new finish, then the base. */
  const above = (key: PartKey): Finish => {
    const f = stated(key);
    fillFrom(f, base[key]);
    return f;
  };

  // The row: its new finish, then whatever of its old fields the base did not beat — the base itself
  // stays where it is, read by R12 between the two.
  let finishes = a.finishes;
  // The row's old root material and each shade's: promoted into the root's finish only where the room
  // ever built in them. A kind with no parts of its own whose recipe keeps no material of its own (a sofa,
  // a tree, an arch…) NEVER did — and the new finish now dresses such a body — so promoting them would
  // change the look: they are dropped (DECIDE 23). `baseMaterial` stays where it is, read by nothing.
  const built = !isUnconverted(kind, style) || ROOT_MATERIAL_ELSEWHERE.has(kind ?? null);
  const row = oldRow(a, kind, built);
  for (const key of Object.keys(row)) {
    const f = stated(key);
    fillFrom(f, unstated(row[key], base[key] ?? {}));
    if (Object.keys(f).length) finishes = withFinish(finishes, key, f);
  }

  // Each shade: its new finish, then whatever of its old fields nothing above it in R12 answered.
  let shadeFinishes = a.shadeFinishes;
  for (const v of new Set(variants.map((x) => x.id))) {
    const old = oldShade(a, kind, v, built);
    for (const key of Object.keys(old)) {
      const f = cleanFinish(a.shadeFinishes?.[v]?.[key]) ?? {};
      fillFrom(f, unstated(old[key], above(key)));
      if (Object.keys(f).length) shadeFinishes = withShadeFinish(shadeFinishes, v, key, f);
    }
  }

  if (finishes) next.finishes = finishes;
  else delete next.finishes;
  if (shadeFinishes) next.shadeFinishes = shadeFinishes;
  else delete next.shadeFinishes;
  delete next.pieces;
  delete next.shadePieces;
  const kept = keptRoot(a, kind, variants, style);
  if (kept.row) next.material = a.material;
  else delete next.material;
  if (kept.shades.length) next.shadeMaterials = Object.fromEntries(kept.shades.map((v) => [v, a.shadeMaterials![v]]));
  else delete next.shadeMaterials;
  delete next.glass;
  if (isObject(a.chair) && (a.chair.pattern !== undefined || a.chair.patternColour !== undefined)) {
    const { pattern: _pattern, patternColour: _colour, ...chair } = a.chair;
    if (Object.keys(chair).length) next.chair = chair;
    else delete next.chair;
  }
  if (kind === "lamp" && isObject(a.lamp) && isObject(a.lamp.fringe) && a.lamp.fringe.colour !== undefined) {
    // The fringe stays — an empty one is still built, at its default length.
    const { colour: _colour, ...fringe } = a.lamp.fringe;
    next.lamp = { ...a.lamp, fringe };
  }
  return next;
}

/**
 * Whether `appearance` still holds an old field migrateLegacy rewrites: `pieces`, `shadePieces`,
 * `material`, `shadeMaterials`, `glass`, a chair's `pattern` / `patternColour` — and, on a LAMP
 * (`kind`), its fringe's colour (on any other kind, or with no kind known, the lamp spec's colours
 * are the spec's own). `lamp.trim` and `baseMaterial` are never old: they stay; nor is an old root
 * material the migration keeps for the tone's sake (`variants` say which shades have a swatch).
 */
export function hasLegacy(appearance: MapAppearance | undefined, kind: SymbolKind | undefined, variants: readonly Variant[] = [], style?: string): boolean {
  if (!appearance) return false;
  const a = appearance;
  // An old root material the migration keeps (keptRoot — the tone reads it) is not left to migrate.
  const kept = keptRoot(a, kind, variants, style);
  const materials = (a.material !== undefined && !kept.row) || Object.keys(a.shadeMaterials ?? {}).some((v) => !kept.shades.includes(v));
  if (a.pieces !== undefined || a.shadePieces !== undefined || materials || a.glass !== undefined) return true;
  if (isObject(a.chair) && (a.chair.pattern !== undefined || a.chair.patternColour !== undefined)) return true;
  return kind === "lamp" && isObject(a.lamp) && isObject(a.lamp.fringe) && a.lamp.fringe.colour !== undefined;
}

/**
 * A DRAWN SHAPE'S old `material` moved into its own finish (2026-12-01, the final review of plan 2): the
 * item editor's shapes hold one vocabulary too, so the finish card's material — the only one the editor
 * offers — is the shape's material, and clearing it clears it (the old field, shown as the card's
 * placeholder, came back in 3D, and on the first shape as `baseMaterial` through shape-list.ts lookOf).
 * Applied to the editor's shape list on open (`shapesOf`), beside `migrateLegacy`. Every shape resolves
 * as it did: the old field sits in the SAME slot as the row's finish — R12's `baseMaterial`, read by
 * finish.ts `legacyShape` right under `baseFinish`, and lib/scene/element-body.ts `partMaterial`, which
 * reads the finish first — so it is moved where the row's finish states no material, and dropped where
 * it does (it never won there). One exception: a shape with a texture or a picture of its own keeps
 * it, because a finish material lets the texture go (partMaterial) while the old field laid it on —
 * there the editor drops the old field the moment the row's material is edited (`withoutOldMaterial`).
 */
export function shapeMaterialsAsFinishes(shapes: readonly ShapePart[]): ShapePart[] {
  let changed = false;
  const out = shapes.map((s) => {
    if (s.material === undefined) return s;
    const row = cleanFinish(s.finish);
    if (isMaterial(s.material) && !row?.material && hasSurface(s)) return s;
    changed = true;
    const next: ShapePart = { ...s };
    delete next.material;
    if (isMaterial(s.material) && !row?.material) next.finish = { ...(s.finish ?? {}), material: s.material };
    return next;
  });
  return changed ? out : (shapes as ShapePart[]);
}

/** `part` without its old `material` — when its row-level finish material is edited, set or cleared:
 *  the field the card shows as its placeholder goes with the edit (shapeMaterialsAsFinishes). */
export function withoutOldMaterial(part: ShapePart, patch: Partial<Finish> | null): ShapePart {
  if (part.material === undefined || (patch && !("material" in patch))) return part;
  const next = { ...part };
  delete next.material;
  return next;
}

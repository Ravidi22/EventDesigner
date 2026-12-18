// THE LIBRARY (part shapes Plan 8) — what a business keeps to use again: a finish, a part's form, a
// drawn stone, a free shape. The pure data layer: the types, the cleaner a stored `data` passes
// through, and the conversions between a library entry and the item it is dropped on. No React, no
// I/O; the table and the actions are lib/catalog/library-actions.ts. Run: npm run check:library
//
// A saved FORM is geometry, never a gallery key (ruling L1): `formToLibrary` resolves a tile into its
// points through the part's own readers, so it can go onto any part of its FAMILY (turned · rod · cut ·
// shell · strand — `formFamilyOf`), whose own cleaner then keeps what that part offers (L3). A stored
// form is re-cleaned through one CARRIER part per family — the first part that keeps every field of it:
//
//   | family | carrier              |
//   |--------|----------------------|
//   | turned | candlestick / body   |
//   | rod    | chandelier / arms    |
//   | cut    | chair / back         |
//   | shell  | lamp / shade         |
//   | strand | chandelier / crystal |
//
// (check:library asserts each keeps a full form of its family unchanged.)
import { cleanFinish, type Finish } from "./finish";
import type { FinishField } from "./part-fields";
import { mapFinishFile, mapTextureFile } from "./appearance-files";
import { CUSTOM_STONES_FULL, CUSTOM_STONES_MAX, cleanCustomStones, type CustomStone, type Stone, type Strand } from "./stones";
import { cleanForms, cutGallery, rodOrnamentOf, rodPathOf, shellProfileOf, shellSidesOf, takesOutline, takesSection, takesStrand, turnedProfileOf, type PartForm } from "./part-forms";
import { formOf, type PartKey } from "./part-registry";
import type { SymbolKind } from "./symbols";
import type { ShapePart } from "./types";

export type LibraryKind = "finish" | "form" | "stone" | "shape";
/** The part families a saved form belongs to: a form only goes onto a part of its own family. */
export type FormFamily = "turned" | "rod" | "cut" | "shell" | "strand";
/** A free shape with what is placed (id, position, pin) and per-shade answers left off. */
export type SavedShape = Omit<ShapePart, "id" | "x" | "y" | "pin" | "shadeFinishes">;

export type LibraryData =
  | { kind: "finish"; finish: Finish }
  | { kind: "form"; family: FormFamily; form: PartForm; stones?: CustomStone[] }
  | { kind: "stone"; stone: Omit<CustomStone, "id"> }
  | { kind: "shape"; shape: SavedShape };
export type LibraryItem = LibraryData & { id: string; name: string; createdAt: number };

export const LIBRARY_MAX = 400;
export const LIBRARY_NAME_MAX = 60;
/** Bytes of JSON.stringify(data), UTF-8: a hostile jsonb is refused before it is walked. */
export const LIBRARY_DATA_MAX = 65_536;
export const LIBRARY_FULL = `הספרייה מלאה — אפשר עד ${LIBRARY_MAX} פריטים שמורים`;

/** A name as it may be stored: trimmed, at most LIBRARY_NAME_MAX characters, never empty. */
export function cleanLibraryName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  return raw.trim().slice(0, LIBRARY_NAME_MAX).trim() || null;
}

const utf8 = new TextEncoder();

/** A stored `data`, cleaned by kind; null when it is nothing the library can hold. The shape branch
 *  arrives with its task (7). */
export function cleanLibraryData(raw: unknown): LibraryData | null {
  if (!raw || typeof raw !== "object") return null;
  let size: number;
  try {
    // Bytes, not UTF-16 units: a Hebrew name is two bytes a letter.
    size = utf8.encode(JSON.stringify(raw)).length;
  } catch {
    return null;
  }
  if (size > LIBRARY_DATA_MAX) return null;
  const r = raw as Record<string, unknown>;
  switch (r.kind) {
    case "finish": {
      const finish = cleanFinish(r.finish);
      return finish ? { kind: "finish", finish } : null;
    }
    case "stone": {
      // Through the row's own cleaner, with a stand-in id it strips again: one definition of a valid stone.
      const kept = r.stone && typeof r.stone === "object" ? cleanCustomStones([{ ...(r.stone as object), id: "x" }]) : undefined;
      if (!kept) return null;
      const { id: _id, ...stone } = kept[0];
      return { kind: "stone", stone };
    }
    case "form": {
      const family = FORM_FAMILIES.find((f) => f === r.family);
      if (!family) return null;
      const [kind, key] = CARRIER[family];
      const stones = family === "strand" ? (cleanCustomStones(r.stones) ?? []) : [];
      const form = cleanForms(kind, { [key]: withoutPreset(r.form) }, stones)?.[key];
      if (!form || !formGeometry(form, family)) return null;
      const held = form.strand ? hung(form.strand, stones) : [];
      return held.length ? { kind: "form", family, form, stones: held } : { kind: "form", family, form };
    }
    default:
      return null;
  }
}

/** The entry with every file it names run through `f` (the URL to name instead, or null to drop the
 *  picture); the same object when nothing changed. */
export function mapLibraryFiles(data: LibraryData, f: (url: string) => string | null): LibraryData {
  if (data.kind === "finish") {
    const finish = mapFinishFile(data.finish, f) as Finish;
    return finish === data.finish ? data : { ...data, finish };
  }
  if (data.kind === "shape") {
    let shape = mapTextureFile({ ...data.shape }, f);
    if (data.shape.finish) shape.finish = mapFinishFile(data.shape.finish, f) as SavedShape["finish"];
    if (JSON.stringify(shape) === JSON.stringify(data.shape)) shape = data.shape;
    return shape === data.shape ? data : { ...data, shape };
  }
  return data;
}

/** A resolved finish as the library keeps it: cleaned, null when it says nothing. */
export const finishToLibrary = (resolved: Finish): Finish | null => cleanFinish(resolved) ?? null;

/** A saved finish as a part takes it: only the fields that part offers (a cushion has no relief). */
export function finishForPart(saved: Finish, fields: readonly FinishField[]): Finish {
  const out: Finish = {};
  for (const k of fields) if (saved[k] !== undefined) (out as Record<string, unknown>)[k] = saved[k];
  return out;
}

export const stoneToLibrary = (c: CustomStone): Omit<CustomStone, "id"> => {
  const { id: _id, ...rest } = c;
  return rest;
};

const bare = (s: Omit<CustomStone, "id">) => JSON.stringify([s.name, s.outline, s.edgeCurves ?? null, s.thicknessMm, s.facet, s.hang]);
/** The same drawn stone: everything but the id. */
export const sameStone = (a: Omit<CustomStone, "id">, b: Omit<CustomStone, "id">): boolean => bare(a) === bare(b);

/** A saved stone onto an item's row: the row's own copy when it already holds that drawing (nothing
 *  added twice), else a new one under `mint()` — or why it cannot be added. */
export function stoneFromLibrary(
  saved: Omit<CustomStone, "id">,
  row: readonly CustomStone[],
  mint: () => string,
): { stone: CustomStone; stones: CustomStone[] } | { problem: string } {
  const have = row.find((c) => sameStone(c, saved));
  if (have) return { stone: have, stones: row as CustomStone[] };
  if (row.length >= CUSTOM_STONES_MAX) return { problem: CUSTOM_STONES_FULL };
  let id = mint();
  while (row.some((c) => c.id === id)) id = mint();
  const stone = { ...saved, id };
  return { stone, stones: [...row, stone] };
}

// ── a part's form ────────────────────────────────────────────────────────────────────────────────────

const FORM_FAMILIES: readonly FormFamily[] = ["turned", "rod", "cut", "shell", "strand"];
/** The part a stored form of each family is re-cleaned through (the module header's table). */
const CARRIER: Record<FormFamily, [SymbolKind, PartKey]> = {
  turned: ["candlestick", "body"],
  rod: ["chandelier", "arms"],
  cut: ["chair", "back"],
  shell: ["lamp", "shade"],
  strand: ["chandelier", "crystal"],
};

/** A raw form without its gallery key: a saved form is its geometry (L1). */
function withoutPreset(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  const { preset: _preset, ...rest } = raw as Record<string, unknown>;
  return rest;
}

/** The stones a strand hangs, by the ids its run and end name. */
const stonesOf = (s: Strand): Stone[] => [...s.run.map((e) => e.stone), ...(s.end ? [s.end] : [])];
const customIds = (s: Strand): Set<string> => new Set(stonesOf(s).flatMap((t) => (t.shape === "custom" && t.customId ? [t.customId] : [])));
/** Of `row`, the drawn stones `s` hangs — in the row's order. */
const hung = (s: Strand, row: readonly CustomStone[]): CustomStone[] => {
  const ids = customIds(s);
  return row.filter((c) => ids.has(c.id));
};

/** The family part `key` of `kind` takes a saved form of — a stone part's strand, else its kind
 *  (`formOf`); null for a part that takes none: a ring's section (a vase's rim — a tile alone), a cut
 *  part with no outline (a chair's cushion), a key the kind does not have. */
export function formFamilyOf(kind: SymbolKind | undefined, key: PartKey): FormFamily | null {
  if (takesStrand(kind, key)) return "strand";
  if (takesSection(kind, key)) return null;
  const form = formOf(kind, key);
  if (form === "cut") return takesOutline(kind, key) ? "cut" : null;
  return form ?? null;
}

/** Whether `form` holds its family's GEOMETRY — a turned or shell outline, a rod line, a cut outline, a
 *  strand. Only such a form is saved or offered: thickness alone, sides alone, is no shape. */
export function formGeometry(form: PartForm, family: FormFamily): boolean {
  switch (family) {
    case "turned":
    case "shell":
      return (form.profile?.length ?? 0) >= 2;
    case "rod":
      return (form.path?.length ?? 0) >= 2;
    case "cut":
      return (form.outline?.length ?? 0) >= 3;
    case "strand":
      return (form.strand?.run.length ?? 0) > 0;
  }
}

/** Part `key`'s form as the library keeps it: a tile resolved into its points through the part's own
 *  readers (a cut tile's outline and openings from `cutGallery`), no `preset`, cleaned as the part
 *  cleans it; a strand with the drawn stones it hangs (only those, from `row`). Null when the part takes
 *  no saved form or the form has no geometry (a rod's thickness alone: its line as built lives in the
 *  room, not in the form). */
export function formToLibrary(
  kind: SymbolKind | undefined,
  key: PartKey,
  form: PartForm | undefined,
  row: readonly CustomStone[],
): { family: FormFamily; form: PartForm; stones?: CustomStone[] } | null {
  const family = formFamilyOf(kind, key);
  if (!family || !form) return null;
  const out: PartForm = {};
  let stones: CustomStone[] = [];
  switch (family) {
    case "turned": {
      const profile = turnedProfileOf(kind, key, form);
      if (profile) out.profile = profile;
      break;
    }
    case "rod": {
      const line = rodPathOf(kind, key, form);
      if (line) {
        out.path = line.points;
        out.edgeCurves = line.curves;
      }
      if (form.section) out.section = form.section;
      if (form.thickMm) out.thickMm = form.thickMm;
      const ornament = rodOrnamentOf(kind, key, form);
      if (ornament) out.ornament = ornament;
      break;
    }
    case "cut": {
      const tile = form.preset ? cutGallery(kind, key).find((p) => p.key === form.preset) : undefined;
      // As the cut pass reads it (lib/scene/cut-forms.ts cutOf): a drawn outline wins, and the tile's
      // openings come only with the tile's outline, only when the form states none.
      const drawn = !!form.outline;
      const outline = drawn ? form.outline : tile?.outline;
      const curves = drawn ? form.edgeCurves : tile?.edgeCurves;
      const openings = form.openings ?? (drawn ? undefined : tile?.openings);
      if (outline) out.outline = outline;
      if (outline && curves) out.edgeCurves = curves;
      if (form.thicknessMm !== undefined) out.thicknessMm = form.thicknessMm;
      if (form.edge) out.edge = form.edge;
      if (openings) out.openings = openings;
      break;
    }
    case "shell": {
      const profile = shellProfileOf(kind, key, form);
      if (profile) out.profile = profile;
      const sides = shellSidesOf(kind, key, form);
      if (sides !== undefined) out.sides = sides;
      if (form.pleats) out.pleats = form.pleats;
      if (form.topOpen !== undefined) out.topOpen = form.topOpen;
      if (form.bottomOpen !== undefined) out.bottomOpen = form.bottomOpen;
      if (form.wallMm !== undefined) out.wallMm = form.wallMm;
      break;
    }
    case "strand": {
      if (!form.strand) return null;
      out.strand = form.strand;
      stones = cleanCustomStones(hung(form.strand, row)) ?? [];
      break;
    }
  }
  const kept = cleanForms(kind, { [key]: out }, stones)?.[key];
  if (!kept || !formGeometry(kept, family)) return null;
  const held = kept.strand ? hung(kept.strand, stones) : [];
  return held.length ? { family, form: kept, stones: held } : { family, form: kept };
}

/** A saved form onto part `key` of `kind`: null when the part is not of its family or keeps none of its
 *  geometry (not offered here); else the form as this part cleans it — what it does not offer dropped
 *  (L3) — and the row's drawn stones. A strand copies its stones into the row (`stoneFromLibrary`: the
 *  row's own copy when it holds the same drawing, else a fresh id) and names them by their row ids; when
 *  the row cannot take them all it answers `{ problem }` with nothing written — the row is never touched,
 *  `stones` is a new array or `row` itself. */
export function formFromLibrary(
  kind: SymbolKind | undefined,
  key: PartKey,
  saved: Extract<LibraryData, { kind: "form" }>,
  row: readonly CustomStone[],
  mint: () => string,
): { form: PartForm; stones: CustomStone[] } | { problem: string } | null {
  const family = formFamilyOf(kind, key);
  if (!family || family !== saved.family) return null;
  let form = withoutPreset(saved.form) as PartForm;
  let stones = row as CustomStone[];
  if (family === "strand") {
    const strand = form.strand;
    if (!strand) return null;
    const ids = customIds(strand);
    const renamed = new Map<string, string>();
    for (const c of saved.stones ?? []) {
      if (!ids.has(c.id) || renamed.has(c.id)) continue;
      const got = stoneFromLibrary(stoneToLibrary(c), stones, mint);
      // Before anything is written: the caller writes `stones` only on success.
      if ("problem" in got) return { problem: got.problem };
      stones = got.stones;
      renamed.set(c.id, got.stone.id);
    }
    const remap = (t: Stone): Stone => (t.shape === "custom" && t.customId && renamed.has(t.customId) ? { ...t, customId: renamed.get(t.customId) } : t);
    const next: Strand = { ...strand, run: strand.run.map((e) => ({ ...e, stone: remap(e.stone) })) };
    if (strand.end) next.end = remap(strand.end);
    form = { strand: next };
  }
  const kept = cleanForms(kind, { [key]: form }, stones)?.[key];
  if (!kept || !formGeometry(kept, family)) return null;
  return { form: kept, stones };
}

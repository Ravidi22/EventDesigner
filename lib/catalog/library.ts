// THE LIBRARY (part shapes Plan 8) — what a business keeps to use again: a finish, a part's form, a
// drawn stone, a free shape. The pure data layer: the types, the cleaner a stored `data` passes
// through, and the conversions between a library entry and the item it is dropped on. No React, no
// I/O; the table and the actions come in later tasks. Run: npm run check:library
import { cleanFinish, type Finish } from "./finish";
import type { FinishField } from "./part-fields";
import { mapFinishFile, mapTextureFile } from "./appearance-files";
import { CUSTOM_STONES_FULL, CUSTOM_STONES_MAX, cleanCustomStones, type CustomStone } from "./stones";
import type { PartForm } from "./part-forms";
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
/** Bytes of JSON.stringify(data): a hostile jsonb is refused before it is walked. */
export const LIBRARY_DATA_MAX = 65_536;
export const LIBRARY_FULL = `הספרייה מלאה — אפשר עד ${LIBRARY_MAX} פריטים שמורים`;

/** A name as it may be stored: trimmed, at most LIBRARY_NAME_MAX characters, never empty. */
export function cleanLibraryName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  return raw.trim().slice(0, LIBRARY_NAME_MAX).trim() || null;
}

/** A stored `data`, cleaned by kind; null when it is nothing the library can hold. The form and
 *  shape branches arrive with their tasks (3 and 7). */
export function cleanLibraryData(raw: unknown): LibraryData | null {
  if (!raw || typeof raw !== "object") return null;
  let size: number;
  try {
    size = JSON.stringify(raw).length;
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

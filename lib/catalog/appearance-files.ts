// THE FILES AN APPEARANCE HOLDS (2026-11-30, the item editor round). A row's look can name uploaded
// pictures in three places: a surface's `textureImage` (the base's and every part's), a plate's `piece.patternImage` (EVE-147), and a finish's
// IMAGE pattern (a fabric photo — lib/catalog/finish.ts), which lives in any of `finishes`,
// `shadeFinishes`, `baseFinish`, `baseShadeFinishes` and each part's `finish` / `shadeFinishes`.
// They sit inside `products.appearance` (jsonb), so nothing in the schema says they are files; this
// module is the one place that knows where to look. `saveProduct` / `importProducts` keep only the
// ones this studio owns, and the marketplace copy brings each one across under the studio's own
// prefix (the key prefix IS the tenant boundary — lib/files/keys.ts).
//
// Pure: no I/O. Run: npm run check:appearance-files
import type { MapAppearance } from "./types";

type Loose = Record<string, unknown>;
type Mapper = (url: string) => string | null;
const isObject = (v: unknown): v is Loose => !!v && typeof v === "object" && !Array.isArray(v);

/** One finish with its image pattern mapped; the pattern goes (the part falls back to its colour)
 *  when `f` answers null. Anything that is not an image pattern is left as it is. */
export function mapFinishFile(finish: unknown, f: Mapper): unknown {
  if (!isObject(finish) || !isObject(finish.pattern) || finish.pattern.kind !== "image" || typeof finish.pattern.url !== "string") return finish;
  const url = f(finish.pattern.url);
  if (url === null) {
    const { pattern: _dropped, ...rest } = finish;
    return rest;
  }
  return url === finish.pattern.url ? finish : { ...finish, pattern: { ...finish.pattern, url } };
}

/** part path → finish. */
function mapFinishes(map: unknown, f: Mapper): unknown {
  if (!isObject(map)) return map;
  return Object.fromEntries(Object.entries(map).map(([key, finish]) => [key, mapFinishFile(finish, f)]));
}

/** variant id → part path → finish. */
function mapShadeFinishes(map: unknown, f: Mapper): unknown {
  if (!isObject(map)) return map;
  return Object.fromEntries(Object.entries(map).map(([shade, finishes]) => [shade, mapFinishes(finishes, f)]));
}

/** variant id → finish (a shape's own, per shade). */
function mapShapeShadeFinishes(map: unknown, f: Mapper): unknown {
  if (!isObject(map)) return map;
  return Object.fromEntries(Object.entries(map).map(([shade, finish]) => [shade, mapFinishFile(finish, f)]));
}

/** A surface's picture, mapped; removed when `f` answers null. */
export function mapTextureFile<T extends { textureImage?: { url: string } }>(surface: T, f: Mapper): T {
  const image = surface.textureImage;
  if (!image || typeof image.url !== "string") return surface;
  const url = f(image.url);
  if (url === null) {
    const { textureImage: _dropped, ...rest } = surface;
    return rest as T;
  }
  return url === image.url ? surface : { ...surface, textureImage: { ...image, url } };
}

/**
 * The appearance with every file it names run through `f` — the URL it should name instead, or null
 * to take the picture away (an image pattern is removed so the part falls back to its colour; a
 * `textureImage` is removed). Every other field is kept; the input is never changed.
 * `undefined` in, `undefined` out.
 */
export function mapAppearanceFiles(appearance: MapAppearance | undefined, f: Mapper): MapAppearance | undefined {
  if (!appearance) return appearance;
  const next: MapAppearance = mapTextureFile({ ...appearance }, f);
  if (appearance.finishes) next.finishes = mapFinishes(appearance.finishes, f) as MapAppearance["finishes"];
  if (appearance.shadeFinishes) next.shadeFinishes = mapShadeFinishes(appearance.shadeFinishes, f) as MapAppearance["shadeFinishes"];
  if (appearance.baseFinish) next.baseFinish = mapFinishFile(appearance.baseFinish, f) as MapAppearance["baseFinish"];
  if (appearance.baseShadeFinishes) next.baseShadeFinishes = mapShapeShadeFinishes(appearance.baseShadeFinishes, f) as MapAppearance["baseShadeFinishes"];
  // A corrupt jsonb `parts` (not a list, or a list holding something that is no shape) is kept as it is
  // rather than thrown on inside saveProduct: nothing in it names a file the app could read.
  if (Array.isArray(appearance.parts))
    next.parts = appearance.parts.map((part) => {
      if (!part || typeof part !== "object") return part;
      const mapped = mapTextureFile({ ...part }, f);
      if (part.finish) mapped.finish = mapFinishFile(part.finish, f) as typeof part.finish;
      if (part.shadeFinishes) mapped.shadeFinishes = mapShapeShadeFinishes(part.shadeFinishes, f) as typeof part.shadeFinishes;
      return mapped;
    });
  // A plate's own pattern picture (EVE-147, ./piece-look.ts): taken away, its "image" pattern goes too.
  const piece = appearance.piece;
  if (isObject(piece) && typeof piece.patternImage === "string") {
    const url = f(piece.patternImage);
    if (url) next.piece = { ...piece, patternImage: url };
    else {
      // Its "image" pattern goes with it; a pattern never set stays unset, and nothing left = no piece (#85).
      const { patternImage: _gone, pattern, ...rest } = piece;
      const left = pattern === undefined || pattern === "image" ? rest : { ...rest, pattern };
      if (Object.keys(left).length) next.piece = left;
      else delete next.piece;
    }
  }
  // A cloth's parts, each its own surface (EVE-130, ./cloth.ts): a picture taken away leaves the part
  // its colour.
  if (isObject(appearance.cloth)) {
    const cloth: Loose = { ...appearance.cloth };
    for (const part of ["top", "contour", "skirt"] as const) if (isObject(cloth[part])) cloth[part] = mapTextureFile({ ...(cloth[part] as Loose) } as { textureImage?: { url: string } }, f);
    next.cloth = cloth as MapAppearance["cloth"];
  }
  return next;
}

/** Every file URL the appearance names (duplicates kept — a caller that copies them de-duplicates). */
export function appearanceFileUrls(appearance: MapAppearance | undefined): string[] {
  const urls: string[] = [];
  mapAppearanceFiles(appearance, (url) => {
    urls.push(url);
    return url;
  });
  return urls;
}

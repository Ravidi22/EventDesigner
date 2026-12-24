// npm run check:appearance-files — the self-check of ./appearance-files.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { MapAppearance } from "./types";
import { appearanceFileUrls, mapAppearanceFiles } from "./appearance-files";

const assert = (c: unknown, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const image = (url: string) => ({ kind: "image", url, tileMm: 300, rotationDeg: 0 });
const tex = (url: string) => ({ url, fit: "tile" as const, tileMm: 400 });

// One URL in every place a file can live.
const full = {
  shape: "rect",
  content: "none",
  textureImage: tex("u:base-texture"),
  finishes: { item: { colour: "#112233", shine: "satin", pattern: image("u:finishes") }, seat: { colour: "#445566" } },
  shadeFinishes: { v1: { seat: { colour: "#778899", pattern: image("u:shade-finishes") } } },
  baseFinish: { colour: "#aabbcc", pattern: image("u:base-finish") },
  baseShadeFinishes: { v1: { pattern: image("u:base-shade-finishes") } },
  parts: [
    { shape: "rect", widthMm: 100, depthMm: 100, x: 0, y: 0, textureImage: tex("u:part-texture"), finish: { pattern: image("u:part-finish") }, shadeFinishes: { v1: { colour: "#010203", pattern: image("u:part-shade-finish") } } },
    { shape: "rect", widthMm: 100, depthMm: 100, x: 0, y: 0 },
  ],
} as unknown as MapAppearance;
const WANT = ["u:base-texture", "u:finishes", "u:shade-finishes", "u:base-finish", "u:base-shade-finishes", "u:part-texture", "u:part-finish", "u:part-shade-finish"];

assert(appearanceFileUrls(undefined).length === 0, "nothing to list on no appearance");
assert(appearanceFileUrls({ shape: "rect", content: "none" } as MapAppearance).length === 0, "nothing to list on a plain appearance");
const found = appearanceFileUrls(full).sort();
assert(JSON.stringify(found) === JSON.stringify([...WANT].sort()), "every place is listed: " + found.join(","));

// A mapper that prefixes rewrites every one, and nothing else changes.
const moved = mapAppearanceFiles(full, (u) => "x" + u)!;
assert(JSON.stringify(appearanceFileUrls(moved).sort()) === JSON.stringify(WANT.map((u) => "x" + u).sort()), "all rewritten");
assert(JSON.stringify(full).includes('"u:base-texture"'), "the input is never changed");
assert((moved.finishes as Record<string, Record<string, unknown>>).item.shine === "satin", "other finish fields are kept when a url moves");
assert(JSON.stringify(moved.parts![1]) === JSON.stringify(full.parts![1]), "a part with no file is untouched");

// A mapper that says null leaves no pattern and no texture, and keeps every other field.
const bare = mapAppearanceFiles(full, () => null)!;
assert(appearanceFileUrls(bare).length === 0, "no file left");
const text = JSON.stringify(bare);
assert(!text.includes('"pattern"') && !text.includes("textureImage") && !text.includes('"image"'), "no image pattern or textureImage anywhere");
const fin = bare.finishes as Record<string, Record<string, unknown>>;
assert(fin.item.colour === "#112233" && fin.item.shine === "satin" && fin.seat.colour === "#445566", "the other finish fields survive");
assert((bare.shadeFinishes as Record<string, Record<string, Record<string, unknown>>>).v1.seat.colour === "#778899", "a shade's colour survives");
assert((bare.baseFinish as Record<string, unknown>).colour === "#aabbcc", "the base finish colour survives");
assert((bare.parts![0].shadeFinishes as Record<string, Record<string, unknown>>).v1.colour === "#010203", "a part's shade colour survives");

// Patterns that are not images are never touched.
const stripes = { shape: "rect", content: "none", finishes: { item: { pattern: { kind: "stripes", colours: ["#000000", "#ffffff"], widthsMm: [10, 10], direction: "along" } } } } as unknown as MapAppearance;
assert(JSON.stringify(mapAppearanceFiles(stripes, () => null)) === JSON.stringify(stripes), "stripes are not files");
assert(appearanceFileUrls(stripes).length === 0, "stripes are not listed");

// A corrupt jsonb `parts` is kept, never thrown on (it is read on the save path, inside saveProduct).
for (const parts of [{ a: 1 }, "x", 7, [null, 3, "y"]]) {
  const corrupt = { shape: "rect", content: "none", parts } as unknown as MapAppearance;
  let out: MapAppearance | undefined;
  try {
    out = mapAppearanceFiles(corrupt, (u) => "x" + u);
  } catch {
    assert(false, `a corrupt parts (${JSON.stringify(parts)}) does not throw`);
  }
  assert(JSON.stringify(out) === JSON.stringify(corrupt) && appearanceFileUrls(corrupt).length === 0, `a corrupt parts (${JSON.stringify(parts)}) is kept as it is`);
}

// A plate's own pattern picture (EVE-147, review Important 3): listed, moved, and taken away with
// its "image" pattern — the plate falls back to no pattern, its other fields kept.
const plate = { shape: "circle", content: "none", piece: { role: "dinner", pattern: "image", patternImage: "u:plate", band: "gold" } } as unknown as MapAppearance;
assert(JSON.stringify(appearanceFileUrls(plate)) === JSON.stringify(["u:plate"]), "a plate's pattern picture is listed");
assert((mapAppearanceFiles(plate, (u) => "x" + u)!.piece as Record<string, unknown>).patternImage === "xu:plate", "…and moved");
const gone = mapAppearanceFiles(plate, () => null)!.piece as Record<string, unknown>;
assert(gone.patternImage === undefined && gone.pattern === undefined && gone.band === "gold" && gone.role === "dinner", "…and taken away with its pattern, the rest kept");
assert(appearanceFileUrls({ shape: "circle", content: "none", piece: "x" } as unknown as MapAppearance).length === 0, "a corrupt piece is no file");

// #85 review: no `pattern: undefined` key, and a piece of nothing but its picture goes whole.
{
  const only = mapAppearanceFiles({ shape: "circle", content: "none", piece: { patternImage: "u:p" } } as unknown as MapAppearance, () => null)!;
  assert(!("piece" in only), `a piece of only a picture, taken away: no piece left (${JSON.stringify(only.piece)})`);
  const noPat = mapAppearanceFiles({ shape: "circle", content: "none", piece: { patternImage: "u:p", rim: "beaded" } } as unknown as MapAppearance, () => null)!.piece as Record<string, unknown>;
  assert(!("pattern" in noPat) && noPat.rim === "beaded", "…and no pattern key that was never set");
}

// EVE-130: a cloth's parts each name their own picture — listed, moved, and taken away to the colour.
{
  const cloth = { shape: "rect", content: "none", cloth: { top: { textureImage: { url: "u:top", fit: "tile" } }, skirt: { colour: "#112233", textureImage: { url: "u:skirt", fit: "stretch" }, insetMm: 600 } } } as unknown as MapAppearance;
  assert(JSON.stringify(appearanceFileUrls(cloth)) === JSON.stringify(["u:top", "u:skirt"]), "a cloth's part pictures are listed");
  assert(mapAppearanceFiles(cloth, (u) => "x" + u)!.cloth?.skirt?.textureImage?.url === "xu:skirt", "…and moved");
  const bare = mapAppearanceFiles(cloth, () => null)!.cloth!;
  assert(!bare.top?.textureImage && !bare.skirt?.textureImage && bare.skirt?.colour === "#112233" && bare.skirt?.insetMm === 600, "…and taken away, the part keeping its colour and inset");
}
console.log("appearance-files: ok");

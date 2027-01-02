// npm run check:cloth — the self-check of ./cloth.ts (EVE-130), kept beside it so it never ships in the browser bundle.
import type { Product } from "./types";
import { CONTOUR_HEIGHT_MM, SKIRT_INSET_MM, cleanCloth, clothBuildSizes, clothPlanLook, clothViewOf, patchCloth, sameCloth } from "./cloth";

const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    console.error("FAIL", msg);
    process.exit(1);
  }
};

const pic = { url: "https://x.test/damask.jpg", fit: "tile" as const, tileMm: 400 };
const row = (appearance: Record<string, unknown> = {}): Product =>
  ({ id: "c", name: "מפה", category: "tablecloths", layer: "table", dimensions: { heightMm: 0 }, categoryFields: {}, styleTags: [], variants: [], appearance: { shape: "circle", content: "none", ...appearance } }) as unknown as Product;

// Nothing stored anywhere: every part is the cloth's own fabric, and the קונטור and the חצאית are OFF —
// the plain cloth (Ravid, 2026-12-24: "the default is without קונטור and חצאית").
{
  const v = clothViewOf({}, row(), "#4B3A6E", "#efeafb");
  assert(v.top.colour === "#4b3a6e" && v.contour.colour === "#4b3a6e" && v.skirt.colour === "#4b3a6e", "no spec: every part in the shade's swatch");
  assert(!v.contour.on && !v.skirt.on, "…no קונטור, no חצאית");
  assert(v.contour.heightMm === CONTOUR_HEIGHT_MM && CONTOUR_HEIGHT_MM === 80 && v.skirt.insetMm === SKIRT_INSET_MM && SKIRT_INSET_MM === 750, "…the sizes they take when turned on: the קונטור 8 cm, the skirt in 75 cm");
  assert(sameCloth(clothBuildSizes(v), { contourMm: 0, insetMm: 0 }), "…so the room builds the plain cloth");
  assert(clothPlanLook(clothViewOf({ cloth: { contour: { colour: "#000001" } } }, row(), "#ffffff", "#000000")).border === undefined, "…and the plan draws no hem for a קונטור that is off");
  assert(clothViewOf(undefined, undefined, undefined, "#efeafb").top.colour === "#efeafb", "no swatch, no fill: the fallback");
  assert(clothViewOf(undefined, row({ textureImage: pic }), "#ffffff", "#000000").skirt.image?.url === pic.url, "the row's picture (EVE-133) is every part's until one says otherwise");
}

// A plan's field over the row's over the fabric — field by field.
{
  const r = row({ cloth: { contour: { colour: "#C9A24A", heightMm: 120 }, skirt: { texture: "marble" } } });
  const v = clothViewOf({ cloth: { contour: { heightMm: 60 }, skirt: { colour: "#112233", on: true } } }, r, "#ffffff", "#000000");
  assert(!v.contour.on && v.skirt.on, "on/off field by field: the plan turns the skirt on, the קונטור stays off");
  assert(clothViewOf({ cloth: { contour: { on: false } } }, row({ cloth: { contour: { on: true } } }), "#ffffff", "#000000").contour.on === false, "…a plan turns off what its row turns on");
  assert(cleanCloth({ skirt: { on: "yes" } }, true) === undefined && cleanCloth({ skirt: { on: false } }, true)?.skirt?.on === false, "…`on` only as a boolean");
  assert(patchCloth({ skirt: { insetMm: 500 } }, "skirt", { on: true })?.skirt?.insetMm === 500 && patchCloth({ skirt: { on: true, insetMm: 500 } }, "skirt", { on: false })?.skirt?.insetMm === 500, "…switching keeps the typed size");
  assert(v.contour.colour === "#c9a24a" && v.contour.heightMm === 60, "the plan's קונטור depth over the row's, the row's colour still in force");
  assert(v.skirt.colour === "#112233" && v.skirt.texture === "marble" && v.skirt.insetMm === 750, "the plan's skirt colour over the row's surface, the default inset");
  assert(v.top.colour === "#ffffff" && !v.top.texture, "the top untouched");
  const flat = clothViewOf({ cloth: { skirt: { texture: "plain" } } }, row({ textureImage: pic }), "#ffffff", "#000000");
  assert(!flat.skirt.image && !flat.skirt.texture && flat.top.image?.url === pic.url, '"plain" on a part: a flat colour there, the picture kept elsewhere');
}

// The OLD contour of a cloth is its קונטור's colour (Ravid, 2026-12-20: replace it), flat — where
// neither the plan nor the row states a קונטור colour.
{
  const gold = { widthMm: 30, colour: "#c9a24a", inner: { widthMm: 10, gapMm: 10, colour: "#ffffff" }, fringe: true };
  const v = clothViewOf({}, row({ border: gold, textureImage: pic }), "#ffffff", "#000000");
  assert(v.contour.colour === "#c9a24a" && !v.contour.image && v.skirt.image?.url === pic.url, "a row's old contour: the קונטור in its gold, flat; the rest the cloth's");
  assert(v.contour.on && !v.skirt.on, "…and a cloth that had the old contour wears the קונטור ON — the skirt still off");
  assert(clothViewOf({ border: gold }, row(), "#ffffff", "#000000").contour.colour === "#c9a24a", "…a plan's old contour too");
  assert(clothViewOf({ border: null }, row({ border: gold }), "#ffffff", "#000000").contour.colour === "#ffffff", "…and one switched off on the plan is no colour");
  assert(clothViewOf({ cloth: { contour: { colour: "#000001" } } }, row({ border: gold }), "#ffffff", "#000000").contour.colour === "#000001", "…a stated קונטור colour wins over it");
}

// Cleaning: colours, known surfaces, whole millimetres in range; a picture only where asked.
{
  assert(cleanCloth({ top: { colour: "red" }, skirt: { texture: "velvet" } }, true) === undefined, "nothing valid: nothing");
  const c = cleanCloth({ contour: { heightMm: 80.6 }, skirt: { insetMm: -5, textureImage: pic } }, false)!;
  assert(c.contour?.heightMm === 81 && c.skirt?.insetMm === 0 && !c.skirt?.textureImage, "whole mm, held at 0, no picture where none is asked for");
  assert(clothViewOf({ cloth: { skirt: { textureImage: pic } } }, row(), "#ffffff", "#000000").skirt.image?.url === pic.url, "a plan's own picture on one part (vetted by the save, not here)");
  assert(cleanCloth({ skirt: { insetMm: 99999 } }, true)!.skirt!.insetMm === 3000, "…held under the guard");
  assert(cleanCloth({ top: { textureImage: pic } }, true)!.top!.textureImage!.url === pic.url, "a row's picture is kept");
  const clean = { top: { colour: "#112233" } };
  assert(cleanCloth(clean, false) === clean, "a clean spec comes back as the SAME object");
  assert(sameCloth({ top: { colour: "#1", texture: undefined } }, { top: { colour: "#1" } }) && !sameCloth({ top: { colour: "#1" } }, { top: { colour: "#2" } }), "sameCloth: by value, an undefined key is no key");
}

// Gathered and fringed: off unless said, the plan's word over the row's, one tone until a second is given.
{
  const plain = clothViewOf({}, row(), "#ffffff", "#000000");
  assert(!plain.top.gathered && plain.top.colour2 === "#ffffff" && !plain.fringe.on && plain.fringe.heightMm === 100, "a cloth is flat and has no fringe until turned on");
  const r = row({ cloth: { top: { gathered: true, colour2: "#7d564c" }, fringe: { on: true, colour: "#c9a24a" } } });
  const v = clothViewOf({ cloth: { top: { gathered: false }, fringe: { heightMm: 60 } } }, r, "#ffffff", "#000000");
  assert(!v.top.gathered && v.top.colour2 === "#7d564c" && v.fringe.on && v.fringe.colour === "#c9a24a" && v.fringe.heightMm === 60, "field by field over the row");
  assert(cleanCloth({ top: { gathered: "yes", colour2: "red" }, fringe: { on: 1, heightMm: 9999, textureImage: pic } }, true)?.fringe?.heightMm === 400, "held to its range");
  assert(JSON.stringify(cleanCloth({ top: { gathered: "yes", colour2: "red" }, fringe: { on: 1, textureImage: pic } }, true)) === undefined, "…and nothing else gets in, a picture least of all");
}

// Patching one part: a value sets, null takes the field back, a surface replaces the other kind.
{
  let s = patchCloth(undefined, "skirt", { insetMm: 600 });
  assert(s?.skirt?.insetMm === 600, "a patch sets a field");
  s = patchCloth(s, "skirt", { colour: "#abcdef" });
  assert(s?.skirt?.insetMm === 600 && s.skirt.colour === "#abcdef", "…and keeps the others");
  s = patchCloth(s, "skirt", { insetMm: null, colour: null });
  assert(s === undefined, "null takes each field back; an empty spec is none");
  const r = patchCloth({ top: { textureImage: pic } }, "top", { texture: "marble" });
  assert(r?.top?.texture === "marble" && !r.top.textureImage, "a built-in surface takes the picture's place");
}

// On the plan: the top's colour, and the קונטור as a hem in the drop when it looks different.
{
  const same = clothPlanLook(clothViewOf({}, row(), "#ffffff", "#000000"));
  assert(same.colour === "#ffffff" && !same.border, "a cloth in one fabric: no hem drawn");
  const hem = clothPlanLook(clothViewOf({ cloth: { contour: { colour: "#c9a24a", on: true } } }, row(), "#ffffff", "#000000"));
  assert(hem.border?.colour === "#c9a24a" && hem.border.widthMm === 80 && hem.border.fringe === false && !hem.border.inner, "a gold קונטור: a hem, no second band, no fringe");
  const top = clothPlanLook(clothViewOf({ cloth: { top: { colour: "#000002" }, contour: { on: true } } }, row(), "#ffffff", "#000000"));
  assert(top.colour === "#000002" && top.border?.colour === "#ffffff", "the top's own colour is the plan's fill; the rest shows as the hem");
}

console.log("cloth ok");

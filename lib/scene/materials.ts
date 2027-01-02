// What a body is made of, resolved the way the plan resolves colour: the placement's shade (its
// variant's swatch), else the row's own fill, else the kind's tone — canvas-stage.tsx:3924 `own`,
// the printed map's `productStyle`. A texture rides along only for an item drawn as its outline
// (a table, a stage, a bar, a rug — never a chair or a candlestick, which are their picture), the
// same rule lib/catalog/textures.ts states for the plan.
//
// The viewer draws a known texture PROCEDURALLY (a canvas pattern at the real repeat below), so
// there is no texture asset to ship or host; a designer's own picture (`image`) is fetched through
// the file route like every other photo. SURFACE_BASE is the plan's own tint table — imported, not
// copied, so a venue laid in "tile" is the same near-black in both.
import { SURFACE_BASE } from "@/components/surface-fill";
import type { Texture } from "@/lib/catalog/textures";
import type { Product } from "@/lib/catalog/types";
import type { Resolved } from "@/lib/studio/catalog-resolver";
import type { GlassKind, MaterialKind, MaterialRef, Part, SceneTexture } from "./types";
import { MATERIAL_TONE, type Material } from "@/lib/catalog/material";
import { drawnPattern, type Finish } from "@/lib/catalog/finish";

/** The real size of one repeat of each material, in mm — the plan's `LaidPattern` sizes
 *  (components/surface-fill.tsx): planks, slabs in a running bond, deck boards, large tiles. */
export const TEXTURE_REPEAT_MM: Record<SceneTexture, { w: number; h: number }> = {
  wood: { w: 180, h: 1800 },
  // Solid wood: a narrow repeat so a 30 mm leg shows a few lines of grain, long so they run on.
  timber: { w: 120, h: 900 },
  marble: { w: 1200, h: 1200 },
  grass: { w: 2000, h: 2000 },
  paving: { w: 600, h: 400 },
  deck: { w: 150, h: 2400 },
  gravel: { w: 500, h: 500 },
  sand: { w: 500, h: 500 },
  soil: { w: 500, h: 500 },
  tile: { w: 1200, h: 1200 },
  plain: { w: 1000, h: 1000 },
  water: { w: 450, h: 450 },
};

/** Only a #rrggbb is a colour here (a swatch may hold anything the designer typed). */
export function hexOf(c: string | undefined): string | undefined {
  return c && /^#[0-9a-fA-F]{6}$/.test(c) ? c.toLowerCase() : undefined;
}

/** A placed item's colour and, when asked, its texture. `surfaced` is for the outline-drawn kinds
 *  (tables, stages, bars, rugs, decks, "other"); a symbol kind passes nothing and gets its colour. */
export function swatchMaterial(
  resolved: Resolved | undefined,
  product: Product | undefined,
  fallback: string,
  kind: MaterialKind = "matte",
  surfaced = false,
): MaterialRef {
  const colour = hexOf(resolved?.swatch) ?? hexOf(product?.appearance?.style?.fill) ?? fallback;
  const ref: MaterialRef = { colour, kind };
  if (surfaced) {
    const a = product?.appearance;
    if (a?.textureImage?.url) ref.image = a.textureImage;
    else if (a?.texture) ref.texture = a.texture;
  }
  return ref;
}

/** A floor or ground in one of the venue's materials, tinted by the zone's/feature's own fill. */
export function surfaceMaterial(texture: Texture, tint?: string): MaterialRef {
  return { colour: hexOf(tint) ?? SURFACE_BASE[texture], kind: texture === "water" ? "water" : "matte", texture };
}

export const clothMaterial = (colour: string): MaterialRef => ({ colour, kind: "fabric" });
export const fabricMaterial = clothMaterial;
/** Cloth that hangs in folds (./hanging.ts), each point of it with its own shade; a `sheer` one is seen through. */
export const hungMaterial = (colour: string, sheer = false): MaterialRef => ({ ...clothMaterial(colour), twoSided: undefined, shaded: true, ...(sheer ? { opacity: SHEER_OPACITY } : {}) });
const SHEER_OPACITY = 0.62;
/** …and one overhead, a roof or a swag, seen from below against the light: some of it comes through. */
export const airyMaterial = (colour: string, sheer = false): MaterialRef => ({ ...hungMaterial(colour, sheer), hung: true });
/** Clear glass: barely there, its edges and reflections doing the work (0.35 read as frosted). */
export const glassMaterial = (colour = "#e8f0f5"): MaterialRef => ({ colour, kind: "glass", opacity: 0.22 });
export const metalMaterial = (colour: string): MaterialRef => ({ colour, kind: "metal" });
/** Cut crystal — a chandelier's beads, drops and rods (types.ts MaterialKind `crystal`). */
export const crystalMaterial = (colour = "#f4f8fc"): MaterialRef => ({ colour, kind: "crystal", opacity: 0.78 });
export const glossMaterial = (colour: string): MaterialRef => ({ colour, kind: "gloss" });
export const foliageMaterial = (colour: string): MaterialRef => ({ colour, kind: "foliage" });
export const waterMaterial = (): MaterialRef => ({ colour: SURFACE_BASE.water, kind: "water", texture: "water", opacity: 0.8 });
export const emissiveMaterial = (colour: string): MaterialRef => ({ colour, kind: "emissive" });
/** A face that lights by the mood — an LED strip, a screen (./led.ts). */
export const glowMaterial = (colour: string): MaterialRef => ({ colour, kind: "glow" });

/** The part a piece of glass plays in its recipe — a STRUCTURAL fact the builder knows: a vessel's or a
 *  shade's thin WALL, a SOLID (a candlestick's column, a block, a knop), a strung or studded BEAD. */
export type GlassRole = "wall" | "solid" | "bead";

/** The kind of glass (types.ts GlassKind) a part of `role` is when it is made of `material` — the row's
 *  own, stated, never a guess: undefined when the material is not glass (the recipe's own guess at
 *  glass stays untagged, drawn as it always was). A bead is beads in any glass. Never read off a colour
 *  or an opacity (Track G, glass-kinds-data.md §1). Frosted glass round a bulb is the caller's to say
 *  (`aroundBulb`). */
export function glassKindOf(material: Material | undefined, role: GlassRole, aroundBulb = false): GlassKind | undefined {
  switch (material) {
    case "mirror":
      return "mirror";
    case "glass-clear":
    case "crystal":
    case "acrylic":
      return role === "bead" ? "beads" : role === "wall" && material !== "acrylic" ? "clear-wall" : "clear-solid";
    case "glass-tinted":
      return role === "bead" ? "beads" : "tinted";
    case "glass-smoked":
      return role === "bead" ? "beads" : "smoked";
    case "glass-frosted":
      return role === "bead" ? "beads" : role === "wall" && aroundBulb ? "frosted-lit" : "frosted";
    default:
      return undefined;
  }
}

/** `ref` tagged with the kind of glass it is (`glassKindOf`), or `ref` itself when no kind is stated. */
export function withGlassKind(ref: MaterialRef, kind: GlassKind | undefined): MaterialRef {
  return kind ? { ...ref, glass: kind } : ref;
}

/** A lamp's clear or lightly tinted glass as BLOWN glass, read by the light its outline holds: as an even sheet
 *  it was a flat grey bell on a dark wall (2026-12-31). Pressed glass (`ribbed`) keeps its lit ribs. Smoked, dark
 *  and frosted glass, and glass a finish already named, stay as they are. */
export function lampGlass(ref: MaterialRef, ribbed = false): MaterialRef {
  if (ref.kind !== "glass" || ref.pattern || ref.image || (ref.opacity ?? 0.35) > 0.45) return ref;
  if (ref.glass && ref.glass !== "clear-wall" && ref.glass !== "tinted" && ref.glass !== "bulb") return ref;
  const n = Number.parseInt(ref.colour.replace("#", ""), 16);
  if (!Number.isFinite(n) || Math.max(n >> 16, (n >> 8) & 255, n & 255) < 150) return ref;
  const blown: MaterialRef = { ...ref, glass: ref.glass === "bulb" || !ref.glass ? "clear-wall" : ref.glass };
  return ribbed ? { ...blown, kind: "crystal", opacity: 0.34 } : { ...blown, thin: true };
}

const channels = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const towards = (a: string, b: string, t: number) => {
  const [p, q] = [channels(a), channels(b)];
  return p.some(Number.isNaN) ? b : `#${p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
};
/** A lit shade with its bulb showing: warmest at the middle of its height, falling off to its own colour at the
 *  rims, where one even glow read as a paper cut-out (2026-12-31). `z0`…`z1` is the shade, in the body's own frame. */
export function bulbThrough(ref: MaterialRef, z0: number, z1: number): MaterialRef {
  if (ref.kind !== "lit" || ref.hot || ref.side === "back" || ref.pattern?.kind === "pierced" || z1 - z0 < 60) return ref;
  const rgb = channels(ref.colour);
  // A dark cloth keeps its lamp to itself: only its open ends are lit.
  if (rgb.some(Number.isNaN) || Math.max(...rgb) < 110) return ref;
  // A pale cloth takes the lamp's own warmth; a dyed one only grows brighter in its own colour.
  const top = Math.max(...rgb);
  const pale = 1 - (top - Math.min(...rgb)) / top;
  return { ...ref, colour: towards(ref.colour, "#e0a060", 0.06 + 0.16 * pale), hot: { colour: towards(ref.colour, "#ffc878", 0.06 + 0.6 * pale), zMm: Math.round(z0 + (z1 - z0) * 0.45), mm: Math.round((z1 - z0) * 0.36) } };
}

/** A lamp part's surface as it hangs in the room: clear glass blown, a lit shade with its bulb showing. */
export function lampSurface(p: Part): Part {
  // A table lamp's foot is thick coloured glass, not a blown shade; a bulb's envelope is a bulb (withGlassKinds).
  if (p.piece !== "bulb" && p.material?.kind === "glass" && p.piece !== "base" && p.piece !== "stem") return { ...p, material: lampGlass(p.material, p.shape === "lathe" && !!p.relief) };
  if (p.material?.kind !== "lit" || (p.shape !== "lathe" && p.shape !== "cylinder")) return p;
  const zs = p.shape === "lathe" ? p.profile.map((q) => q.z) : [0, p.h];
  return { ...p, material: bulbThrough(p.material, p.at.z + Math.min(...zs), p.at.z + Math.max(...zs)) };
}

/** What a chosen MATERIAL is built in (lib/catalog/material.ts, bug round 2026-11-21 §4), in
 *  `colour` — the shade's or the row's — else the material's own tone. Clear glass and crystal keep
 *  their own near-white whatever the colour says (a tint is "glass-tinted"); a mirror is always a
 *  mirror. A texture is the material's grain, never the plan's texture (DECIDE 8). */
export function materialRefOf(material: Material, colour?: string, role?: GlassRole): MaterialRef {
  // A builder that says which part of its recipe this is gets the ref TAGGED with its kind of glass;
  // without a role nothing is tagged (the item's glass is tagged by piece afterwards — items.ts
  // withGlassKinds), so every caller that says none builds the ref it always did.
  const ref = refOfMaterial(material, colour);
  return role ? withGlassKind(ref, glassKindOf(material, role)) : ref;
}

function refOfMaterial(material: Material, colour?: string): MaterialRef {
  const c = hexOf(colour) ?? MATERIAL_TONE[material];
  switch (material) {
    case "metal":
      return metalMaterial(c);
    case "mirror":
      return metalMaterial(MATERIAL_TONE.mirror);
    case "glass-clear":
      return glassMaterial();
    case "glass-frosted":
      return { colour: hexOf(colour) ?? MATERIAL_TONE["glass-frosted"], kind: "glass", opacity: 0.72 };
    case "glass-tinted":
      return { colour: c, kind: "glass", opacity: 0.45 };
    // Smoked glass is built as tinted glass in its own (dark) colour until its round (G5) gives it its
    // own look: no row uses it yet (R-1, 2026-12-26).
    case "glass-smoked":
      return { colour: c, kind: "glass", opacity: 0.45 };
    case "crystal":
      return crystalMaterial();
    // Acrylic reads as the bright, edged block it is — cut-glass's surface, a little less clear
    // (plain glass at a third opacity vanished in the room — the skill's decision 6).
    case "acrylic":
      return { colour: hexOf(colour) ?? MATERIAL_TONE.acrylic, kind: "crystal", opacity: 0.62 };
    case "stone":
      return { colour: c, kind: "matte", texture: "paving" };
    case "marble":
      return { colour: c, kind: "gloss", texture: "marble" };
    case "concrete":
      return { colour: c, kind: "matte" };
    case "wood":
      return { colour: c, kind: "matte", texture: "wood" };
    case "ceramic":
      return glossMaterial(c);
    case "velvet":
      return clothMaterial(c);
    // The item editor round (DECIDE 5). Linen is cloth, with cloth's sheen; leather and paper are
    // matte surfaces in their colour (a leather's polish is the finish's shine, not the material's).
    case "linen":
      return clothMaterial(c);
    case "leather":
    case "paper":
      return { colour: c, kind: "matte" };
    case "rattan":
      // Woven (the supplier gaps round 5): a basket weave in its own colour, not a flat cloth.
      return { colour: c, kind: "fabric", pattern: { kind: "basket" } };
  }
}

/** `ref` dressed in a finish's pattern, shine and — on solid timber only — grain, where it has them (a
 *  copy; `ref` is untouched). A PLAIN pattern takes any pattern `ref` carries away: the part is drawn in
 *  no pattern at all. */
export function dressedIn(ref: MaterialRef, f: Finish): MaterialRef {
  const grain = ref.texture === "timber" ? f.grain : undefined;
  if (!f.pattern && !f.shine && !grain) return ref;
  const out: MaterialRef = { ...ref, ...(f.shine ? { shine: f.shine } : {}), ...(grain ? { grain } : {}) };
  const pattern = drawnPattern(f.pattern);
  if (pattern) out.pattern = pattern;
  else if (f.pattern) delete out.pattern;
  return out;
}

/** The envelope's own tones: not the designer's to choose, so not tokens either. */
export const ENVELOPE = {
  wall: "#efece6",
  ceiling: "#f7f5f1",
  /** A dark hall's walls and ceiling (SceneSettings.darkHall). */
  dark: "#17110e",
  kerb: "#cfc9bd",
  doorFrame: "#d9d2c6",
  doorLeaf: "#b8a48a",
  ground: "#d9d3c7",
  trunk: "#8a6a4f",
  deckUnderside: "#5a5048",
  flame: "#f2b544",
  bulb: "#ffe9b8",
} as const;

// What an item's MATERIAL looks like on the plan (EVE-67, D1). The material is what a thing is made of
// (lib/catalog/material.ts, chosen for the 3D room); this turns it into the plan's own vocabulary — a
// grain, a sheen or a tone — at DRAW time. Nothing is ever written: choosing a material never stores a
// texture (bug round 2026-11-21, DECIDE 8), so a row with none draws exactly as it always did.
//
//   wood, marble                      the catalog textures (lib/catalog/textures.ts);
//   metal, mirror                     a diagonal sheen over the fill;
//   the glasses, crystal, acrylic     the same sheen, and — on a shape nothing else colours — their tone at 55%;
//   everything else                   its MATERIAL_TONE as the fill — only where the item has no colour of
//                                     its own (a shade's swatch, the row's fill, the shape's own).
//
// A shape's own texture or picture always wins: that shape is left as it is. Symbol items, overhead items,
// stages and decks are never asked — the callers' existing rules keep them out (components/surface-fill.tsx).
import { materialOf, MATERIAL_TONE, type Material } from "./material";
import type { MapAppearance } from "./types";
import type { LayeredLook, Texture } from "./textures";
import type { ElementStyle } from "@/lib/element-style";

export type PlanLook = { texture?: Texture; sheen?: "metal" | "glass"; tone: string };

/** How much of the colour a glass shows through. */
export const GLASS_FILL_OPACITY = 0.55;

export function planLookOf(material: Material): PlanLook {
  const tone = MATERIAL_TONE[material];
  switch (material) {
    case "wood":
    case "marble":
      return { texture: material, tone };
    case "metal":
    case "mirror":
      return { sheen: "metal", tone };
    case "glass-clear":
    case "glass-frosted":
    case "glass-tinted":
    case "glass-smoked":
    case "crystal":
    case "acrylic":
      return { sheen: "glass", tone };
    default:
      return { tone };
  }
}

/** One shape's layer after its material: the look, and the style it is drawn in. `undefined` = untouched. */
function layerOf(material: Material | undefined, own: { texture?: Texture; textureImage?: unknown }, ownStyle: ElementStyle | undefined, tinted: boolean): { texture?: Texture; sheen?: "metal" | "glass"; style?: ElementStyle } | undefined {
  if (!material || own.texture || own.textureImage) return undefined;
  const look = planLookOf(material);
  let style = ownStyle;
  // The tone paints only a shape nothing else has coloured; a wood or marble keeps its own base. A glass's
  // tone shows through — only the tone laid here: a colour someone chose stays as it was, opaque.
  if (!look.texture && !style?.fill && !tinted) {
    style = { ...style, fill: look.tone };
    if (look.sheen === "glass" && style.fillOpacity === undefined) style = { ...style, fillOpacity: GLASS_FILL_OPACITY };
  }
  if (!look.texture && !look.sheen && style === ownStyle) return undefined;
  return { texture: look.texture, sheen: look.sheen, style };
}

const cache = new WeakMap<MapAppearance, Map<string, LayeredLook>>();

/** The appearance the plan draws: every shape without a texture or picture of its own wears the look of
 *  its material (the shape's own, else the shade's, else the row's — `materialOf`). `colour` is the
 *  item's own colour where the caller has one (the shade's swatch): with it, no tone is laid. The very
 *  same object when nothing changes; cached per appearance × shade × colour, so a draw is a lookup. */
export function materialLook(appearance: MapAppearance | undefined, variantId?: string, colour?: string): LayeredLook | undefined {
  if (!appearance) return undefined;
  const key = `${variantId ?? ""}|${colour ?? ""}`;
  let byKey = cache.get(appearance);
  const hit = byKey?.get(key);
  if (hit) return hit;
  const tinted = !!colour || !!appearance.style?.fill;
  const parts = appearance.parts ?? [];
  const base = layerOf(materialOf(appearance, variantId, 0), appearance, appearance.baseStyle, tinted);
  let changed = !!base;
  const nextParts = parts.map((p, k) => {
    const l = layerOf(materialOf(appearance, variantId, k + 1), p, p.style, tinted);
    if (!l) return p;
    changed = true;
    return { ...p, texture: l.texture ?? p.texture, sheen: l.sheen, style: l.style };
  });
  const out: LayeredLook = changed
    ? { ...appearance, ...(base ? { texture: base.texture ?? appearance.texture, sheen: base.sheen, baseStyle: base.style } : {}), parts: nextParts }
    : appearance;
  if (!byKey) cache.set(appearance, (byKey = new Map()));
  byKey.set(key, out);
  return out;
}

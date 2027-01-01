// A NAPKIN IS A COLOUR AND A TEXTURE (the user, 2027-01-01: "the napkins size isnt relevant - should be
// only color and texture"). Both are a SHADE of the napkin's catalog row: picking בורדו in velvet finds
// that shade or adds it, so the plan, the room, the packing list, the orders and the quote all name the
// napkin by what every other item is named by — its variant. Pure: the studio saves the row it returns.
import { normaliseHex } from "../colour/convert";
import { COLOUR_NAMES, nearestColourName, normaliseColourWords } from "../colour/names";
import { withShadeFinish } from "./finish";
import { ROOT } from "./part-registry";
import { pieceDesignOf, WEAVE_FINISH, WEAVES, type Weave } from "./piece-look";
import { pieceValueLabel } from "./piece-form";
import type { Product, Variant } from "./types";

export const NAPKIN_CATEGORY = "napkins";

/** What a napkin row with no colour of its own is drawn in. */
const PLAIN_NAPKIN = "#f6f3ee";

export interface NapkinLook {
  hex: string;
  texture: Weave;
}

export const NAPKIN_TEXTURES: [Weave, string][] = WEAVES.map((w) => [w, pieceValueLabel("napkin", "weave", w)]);

/** The colour and the texture a napkin is laid in, under a shade or under the row itself. */
export function napkinLook(product: Product, variantId?: string): NapkinLook {
  const v = product.variants.find((x) => x.id === variantId);
  const design = pieceDesignOf(product, v?.swatch, v?.id);
  return {
    hex: normaliseHex(v?.swatch ?? product.appearance?.style?.fill) ?? PLAIN_NAPKIN,
    texture: design?.kind === "napkin" ? design.weave : "linen",
  };
}

const sameLook = (a: NapkinLook, b: NapkinLook) => a.texture === b.texture && a.hex === normaliseHex(b.hex);

/** "בורדו", or "בורדו סאטן" when the texture is not the row's own. */
function shadeName(look: NapkinLook, rowTexture: Weave): string {
  const colour = nearestColourName(look.hex) ?? look.hex;
  return look.texture === rowTexture ? colour : `${colour} ${pieceValueLabel("napkin", "weave", look.texture)}`;
}

/** A name no other shade of the row has: a second בורדו, a little darker, is "בורדו 2". */
function freeName(name: string, taken: readonly Variant[]): string {
  const names = new Set(taken.map((v) => v.name));
  if (!names.has(name)) return name;
  let n = 2;
  while (names.has(`${name} ${n}`)) n++;
  return `${name} ${n}`;
}

/**
 * The shade of `product` in this colour and texture: one it has (`product` comes back the same object),
 * or the row with that shade added. A row with no shades yet first gets one for the colour it IS, and
 * FIRST in the list: a new table's napkin is the row's first shade, and adding a bordeaux for one event
 * must not turn the next event's white napkins bordeaux.
 */
export function withNapkinLook(product: Product, look: NapkinLook, newId: () => string): { product: Product; variantId: string } {
  const live = product.variants.filter((v) => !v.archived);
  const hit = live.find((v) => sameLook(napkinLook(product, v.id), look));
  if (hit) return { product, variantId: hit.id };
  const own = napkinLook(product);
  if (!product.variants.length && sameLook(own, look)) return { product, variantId: product.id };
  let next = product;
  const add = (one: NapkinLook): string => {
    const id = newId();
    const a = next.appearance ?? { shape: "rect" as const, content: "none" as const };
    next = {
      ...next,
      variants: [...next.variants, { id, name: freeName(shadeName(one, own.texture), next.variants), swatch: normaliseHex(one.hex) ?? one.hex }],
      appearance: { ...a, shadeFinishes: withShadeFinish(a.shadeFinishes, id, ROOT, WEAVE_FINISH[one.texture]) },
    };
    return id;
  };
  if (!product.variants.length) add(own);
  const variantId = add(look); // before `next` is read: add() replaces it
  return { product: next, variantId };
}

/** Every word a colour is said in, and its feminine ("לבן", "לבנה"), as normaliseColourWords spells it. */
const COLOUR_WORDS: ReadonlySet<string> = new Set(
  COLOUR_NAMES.flatMap((c) => normaliseColourWords(c.name).split(" ")).flatMap((w) => [w, `${w}ה`]),
);

/** The row's name beside a shade: "מפית בד לבנה" in בורדו is a "מפית בד · בורדו", so the colour words at
 *  the end of the row's own name are left out. A name that is nothing else stays as it is. */
export function napkinRowName(name: string): string {
  const words = name.trim().split(/\s+/);
  let n = words.length;
  while (n > 1 && COLOUR_WORDS.has(normaliseColourWords(words[n - 1]))) n--;
  return words.slice(0, n).join(" ");
}

/** What a row is called in one of its shades — one rule for the packing list, the orders and the quote. */
export function shadeLabel(product: Pick<Product, "name" | "category">, variant: Pick<Variant, "name">): string {
  return `${product.category === NAPKIN_CATEGORY ? napkinRowName(product.name) : product.name} · ${variant.name}`;
}

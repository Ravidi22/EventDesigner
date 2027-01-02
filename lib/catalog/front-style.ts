// THE FACE OF A BUILT PIECE (2027-01-02, Alik: "more texture"): how a backdrop wall's or a straight bar's
// front is made. A photographed event wall is joinery — frames of moulding, a round-headed niche, a run of
// reeds — and the room built a bare board. `MapAppearance.frontStyle`; absent = the plain front it was.
//
// The ROOM alone draws it (lib/scene/front-relief.ts): from above, a moulding is the line of its own front.
import { MATERIAL_LABEL, type Material } from "./material";
import type { MapAppearance, Product } from "./types";

export type FrontStyle = "panels" | "arch" | "flutes";
export const FRONT_STYLE_LABEL: Record<FrontStyle | "plain", string> = { plain: "חלק", panels: "מסגרות", arch: "נישה", flutes: "מחורץ" };

/** What each category's front may be made as. A bar is too low for a niche a person stands in. */
const OFFERED: Readonly<Record<string, readonly FrontStyle[]>> = { backdrops: ["panels", "arch", "flutes"], bars: ["panels", "flutes"] };
export const frontStylesOf = (category: string): readonly FrontStyle[] => OFFERED[category] ?? [];

export function frontStyleOf(product: { category: string; appearance?: Pick<MapAppearance, "frontStyle"> } | undefined): FrontStyle | undefined {
  const s = product?.appearance?.frontStyle as FrontStyle | undefined;
  return s && product && frontStylesOf(product.category).includes(s) ? s : undefined;
}

/** Whether the row's own shape can take one: a flat rectangle, drawn from the front (a wall) or from above (a
 *  straight bar). A bent wall, a drawn outline and a round bar keep the plain front. */
export function takesFrontStyle(product: Pick<Product, "category" | "appearance">): boolean {
  const a = product.appearance;
  if (!frontStylesOf(product.category).length || a?.shape !== "rect" || a.hollow) return false;
  return product.category === "bars" ? a.plane !== "front" : a.plane === "front" && !a.bendDeg && !a.faceTurnDeg;
}

/** What a bar's counter top may be made of, each in its usual tone: pale oak, white marble, sand stone, brass. */
export const COUNTER_TONE = { wood: "#cbaa80", marble: "#f3f1ed", stone: "#cdbfa8", metal: "#c2a064" } as const satisfies Partial<Record<Material, string>>;
export type CounterMaterial = keyof typeof COUNTER_TONE;
export const COUNTER_OPTIONS = [{ value: "", label: "בגוון הבר" }, ...(Object.keys(COUNTER_TONE) as CounterMaterial[]).map((m) => ({ value: m as string, label: MATERIAL_LABEL[m] }))];

export function counterMaterialOf(product: { category: string; appearance?: Pick<MapAppearance, "counterMaterial"> } | undefined): CounterMaterial | undefined {
  const m = product?.category === "bars" ? product.appearance?.counterMaterial : undefined;
  return m && Object.hasOwn(COUNTER_TONE, m) ? (m as CounterMaterial) : undefined;
}

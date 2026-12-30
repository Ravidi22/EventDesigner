// Glass in the room: clear, tinted and frosted glass, crystal, and the KINDS of glass a part is tagged
// with (MaterialRef.glass — Track G, QA fix cycle 4). Split out of ./scene-materials.ts (round G0) so
// the glass rounds change this file alone: MaterialCache asks `glassMaterialOf` before its own
// branches, `sheetGlass` for the translucent sheet, and `glassOrderOf` for a glass's draw order.
//
// G0 is structure only: the builders tag every glass and bulb part with its kind, and GLASS_KINDS
// holds each kind's PLANNED values (glass-kinds.md §1.2) — but nothing reads them yet. Every ref, tagged
// or not, is built exactly as before. One exception stands outside this file: a clear CRYSTAL vessel is
// drawn by ./cut-crystal.ts (isCutVessel), before this module is asked.
import { BackSide, Color, DoubleSide, MeshPhysicalMaterial, type MeshStandardMaterial } from "three";
import type { GlassKind, MaterialRef } from "@/lib/scene/types";
import { drawnOpacity, GLASS_OPACITY, SEE_THROUGH, seeThrough } from "./scene-rules";

// --- the kinds, planned (no consumer yet) -------------------------------------------------------------

/** A kind's reflection boost, face (N·V = 1) to rim (N·V → 0) by pow(1 − N·V, pow): the reflection
 *  patch's uniforms (glass-kinds.md §1.1). A kind with no boost carries none (null). */
export interface GlassBoost {
  face: number;
  rim: number;
  pow: number;
}

/** One kind of glass as it WILL be built in a product's own room on a capable device (glass-kinds.md
 *  §1.2, starting values; a round tunes only inside the panel's range). `colour`: "white" ignores the
 *  stored colour; "swatch" is the part's own; "accent" a mirror's metal; "bulb" by the bulb's type. */
export interface GlassKindPlan {
  material: "physical" | "standard";
  transmission?: number;
  /** Metres. */
  thickness?: number;
  ior?: number;
  roughness: number;
  colour: "white" | "swatch" | "accent" | "bulb";
  /** Infinity for every physical kind: no kind tints twice (the transmission chunk's `diffuseColor`
   *  already carries the colour once). */
  attenuationDistance?: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  specularIntensity?: number;
  metalness?: number;
  flatShading?: boolean;
  /** Drawn at this opacity (a standard kind); a physical kind keeps 1 and transmits. */
  opacity?: number;
  /** The `lit` program (a glow from within, by the mood): frosted round a bulb, a bulb's envelope. */
  lit?: boolean;
  /** Emissive, as a share of the swatch. */
  emissive?: number;
  boost: GlassBoost | null;
}

/** Every kind's planned values (glass-kinds.md §1.2). NOT READ by any material in round G0: each kind's
 *  round (G1 bulbs, G2 clear-wall, G3 clear-solid, G4 tinted, G5 smoked, G6 frosted, G7 beads, G8
 *  mirror) starts consuming its own entry, through `glassMaterialOf` / `sheetGlass` below.
 *  `check:scene-viewer` asserts the record, and that no material reads it yet. */
export const GLASS_KINDS: Record<GlassKind, GlassKindPlan> = {
  "clear-wall": { material: "physical", transmission: 1, thickness: 0.002, ior: 1.5, roughness: 0.02, colour: "white", attenuationDistance: Infinity, clearcoat: 0, specularIntensity: 1, boost: { face: 1, rim: 3.5, pow: 2 } },
  "clear-solid": { material: "physical", transmission: 1, thickness: 0.02, ior: 1.55, roughness: 0.005, colour: "white", attenuationDistance: Infinity, clearcoat: 0.3, clearcoatRoughness: 0.02, specularIntensity: 1, boost: { face: 1.3, rim: 4, pow: 1.5 } },
  tinted: { material: "physical", transmission: 0.55, thickness: 0.004, ior: 1.5, roughness: 0.03, colour: "swatch", attenuationDistance: Infinity, clearcoat: 0.5, clearcoatRoughness: 0.03, specularIntensity: 0.7, emissive: 0.06, boost: null },
  smoked: { material: "physical", transmission: 0.2, thickness: 0.004, ior: 1.5, roughness: 0.03, colour: "swatch", attenuationDistance: Infinity, clearcoat: 1, clearcoatRoughness: 0.03, specularIntensity: 1, boost: null },
  frosted: { material: "standard", roughness: 0.45, colour: "swatch", opacity: 0.92, boost: null },
  "frosted-lit": { material: "standard", roughness: 0.3, colour: "swatch", lit: true, boost: null },
  beads: { material: "standard", roughness: 0.04, colour: "swatch", metalness: 0.5, flatShading: true, opacity: 0.92, emissive: 0.12, boost: { face: 2.2, rim: 2.2, pow: 1 } },
  mirror: { material: "standard", roughness: 0.03, colour: "accent", metalness: 1, boost: { face: 1.3, rim: 1.3, pow: 1 } },
  bulb: { material: "standard", roughness: 0.15, colour: "bulb", lit: true, boost: null },
};

// --- today's glass -----------------------------------------------------------------------------------

/** How cloudy a see-through glass is, 0 (clear, at GLASS_OPACITY or under) to 1 (at SEE_THROUGH): the
 *  stored opacity still parts clear glass from cloudy once the glass is physical (PR #96 review —
 *  frosted holophane globes stored under 0.6 read as smoked when every glass was transmission 1,
 *  roughness 0.04). Smoothstep, so a clear glass is exactly as it was. */
export function glassCloud(ref: Pick<MaterialRef, "kind" | "opacity">): number {
  const t = Math.min(1, Math.max(0, (drawnOpacity(ref) - GLASS_OPACITY) / (SEE_THROUGH - GLASS_OPACITY)));
  return t * t * (3 - 2 * t);
}

/** Clear and tinted glass and a crystal vessel as glass: transmission through a thin wall, mirror-
 *  smooth, its tint carried by the light that passes it. Opaque in three's sense — the transmission
 *  pass draws what is behind (one extra draw of the room's opaque things a frame, while any is seen). */
function physicalGlass(ref: MaterialRef, colour: Color): MeshPhysicalMaterial {
  // Tinted when the colour is one (amber, smoke, green): it deepens through the wall; near-white is clear.
  const hsl = colour.getHSL({ h: 0, s: 0, l: 0 });
  const tinted = hsl.s > 0.25 && hsl.l < 0.85;
  // Cloudier glass scatters what it passes (a rougher transmission blurs it, as frosting does) and
  // passes a little less of it.
  const cloud = glassCloud(ref);
  const mat = new MeshPhysicalMaterial({
    color: colour,
    metalness: 0,
    roughness: 0.04 + 0.36 * cloud,
    transmission: 1 - 0.25 * cloud,
    // Cut glass (a crystal vessel) is denser than window glass: it bends and throws back more.
    ior: ref.kind === "crystal" ? 1.6 : 1.5,
    thickness: 0.006,
    attenuationColor: colour.clone(),
    attenuationDistance: tinted ? 0.03 : 0.6,
    specularIntensity: 1,
    // A second, glossy layer: clear glass in front of a dark wall is read by its EDGES — the room
    // caught in them at a grazing angle — and one Fresnel layer left a trumpet vase near-black (Decor 016).
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    envMapIntensity: ref.kind === "crystal" ? 2.6 : 2.2,
  });
  // Smooth, even for crystal: flat shading turned a turned bowl's rows into horizontal low-poly bands
  // (Decor 094, tried in round 2a) — its flutes are the relief's to draw, not the shading's.
  // It writes NO depth (PR #96 review). three draws opaque, then transmissive, then transparent, and the
  // transmission pass samples only the opaque: a glass writing depth culled every transparent thing
  // behind or inside it — a float vase's water, an emitter's halo in a clear globe, frosted glass or a
  // bead behind clear. Now they draw over it (unrefracted, but there); an opaque thing behind is still
  // refracted and in front still hides it (the glass depth-TESTS). A vessel's inside wall draws before
  // its outside (`glassOrderOf`), so the near wall is the one seen.
  mat.depthWrite = false;
  // FINISH and `shine` are not read here: glass is mirror-smooth by what it is; its cloud is its opacity.
  if (ref.twoSided) mat.side = DoubleSide;
  if (ref.side === "back") mat.side = BackSide;
  return mat;
}

/** Glass and crystal seen THROUGH (opacity under SEE_THROUGH: clear and tinted glass, a crystal vessel)
 *  are physical in a product's own room (supplier fidelity round 2a, DECIDE 3b — MaterialCache): they
 *  transmit what stands behind them, so a bell or a vase reads as clear glass on any backdrop instead
 *  of a milky grey sheet. Frosted glass and a crystal bead (opacity SEE_THROUGH and over) stay the
 *  translucent, sparkling sheet they were. */
export const isPhysicalGlass = (ref: Pick<MaterialRef, "kind" | "opacity">): boolean => (ref.kind === "glass" || ref.kind === "crystal") && seeThrough(ref);

/** A physical glass's inside wall's renderOrder (`glassOrderOf`): before every outside wall. */
export const INSIDE_GLASS_ORDER = -1;

/** The draw order a mesh in `ref` takes among the room's glass, or undefined for its body's own: a
 *  PHYSICAL glass's inside wall draws before its outside, since physical glass writes no depth and the
 *  last drawn wins — the near wall, as with depth. An inside wall is a back-faced ref (`side: "back"`)
 *  OR a vessel's inside piece (`body.inside`, any `….inside`): a vessel's inside takes its outside's
 *  own ref (lib/scene/items.ts vesselLookOf), so only its piece says which wall it is — without it the
 *  inside and its floor drew LAST, over the pressed outside (the lost flutes and white floor discs since
 *  80045a63; decor-shape-vases.md §0.1 D0). `physical`: the cache draws physical glass (a product's own
 *  room). */
export function glassOrderOf(ref: MaterialRef, physical: boolean, piece?: string | null): number | undefined {
  const inside = ref.side === "back" || insidePiece(piece);
  return physical && inside && isPhysicalGlass(ref) ? INSIDE_GLASS_ORDER : undefined;
}

const insidePiece = (piece: string | null | undefined): boolean => piece === "body.inside" || !!piece?.endsWith(".inside");

/** Whether a mesh is a physical-glass vessel's INSIDE piece, drawn in a twin of its material that
 *  WRITES depth (MaterialCache.insideGlass) — D0, try 2. Order alone cannot part the walls: three's
 *  transmission never shows one glass through another, so where two overlap the last drawn wins
 *  whole. Drawn last, the inside hid the pressed outside (the lost flutes, the white floor disc);
 *  drawn first (try 1), the outside's faces BEHIND it won instead (a tray's foot over its floor, a far
 *  rim's scallops across a bowl). The inside's faces look inward, so all it draws is its far wall and
 *  floor: written to depth first, they hide what of the outside lies behind them, while the outside's
 *  near wall, in front, still draws over them — the near wall wins, as with depth. Water, a halo or a
 *  bead inside stands in front of that far wall and floor, so it still draws (the reason 80045a63
 *  took depth off glass). The outside, a back-faced inside, a vessel with no inside and an event's
 *  room are untouched. */
export function insideWritesDepth(ref: MaterialRef, physical: boolean, piece?: string | null): boolean {
  return physical && insidePiece(piece) && ref.side !== "back" && isPhysicalGlass(ref);
}

/** The material a glass ref is built as INSTEAD of the cache's own branches, or null when the cache's
 *  own path builds it (every ref but physical glass, today). The ONE seam the glass kinds will come
 *  through: in G0 no ref's glass tag is read, so a tagged ref is built exactly as its untagged twin. */
export function glassMaterialOf(ref: MaterialRef, colour: Color, physical: boolean): MeshStandardMaterial | null {
  return physical && isPhysicalGlass(ref) ? physicalGlass(ref, colour) : null;
}

/** The translucent SHEET glass and crystal are drawn as wherever they are not physical (an event's room,
 *  a phone, a frosted glass, a bead): `mat` is the cache's standard material in `colour`, made by its
 *  baseMaterial, dressed here as glass. False for any other kind (the cache's own). */
export function sheetGlass(mat: MeshStandardMaterial, ref: MaterialRef, colour: Color): boolean {
  switch (ref.kind) {
    case "glass":
      mat.transparent = true;
      mat.opacity = drawnOpacity(ref);
      mat.depthWrite = false;
      mat.roughness = 0.04;
      mat.envMapIntensity = 1.8;
      return true;
    case "crystal": {
      // Cut glass: flat-shaded so every facet catches the room on its own (a six-segment sphere is
      // an octagon bead), mirror-smooth, a little metallic so the environment shows in it like a
      // prism's, and lit from within a touch — a crystal in a lit hall is never darker than the air.
      mat.transparent = true;
      mat.opacity = drawnOpacity(ref);
      mat.depthWrite = false;
      mat.flatShading = true;
      mat.roughness = 0.02;
      // A crystal VESSEL (opacity under SEE_THROUGH — lib/scene/items.ts VESSEL_CRYSTAL) is seen through:
      // less metal and less glow, or a cut-glass vase read as opaque white plastic (the hard pass of
      // 2026-11-26); a bead keeps the mirror-bright metal that makes it sparkle.
      const vessel = seeThrough(ref);
      mat.metalness = vessel ? 0.15 : 0.45;
      mat.envMapIntensity = vessel ? 2 : 3;
      mat.emissive = colour.clone();
      mat.emissiveIntensity = vessel ? 0.05 : 0.18;
      return true;
    }
    default:
      return false;
  }
}

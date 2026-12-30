// Contact shadows — what grounds a thing in the room (the 3D realism plan, round 1, EVE-105).
//
// The room has no ambient occlusion: a chair's legs, a table's foot and the floor under a cloth get
// as much light as the open floor, so everything looks set down a hair above it. A real room darkens
// where things meet what they stand on. The builder knows every footprint, so it lays that darkening
// itself: a soft dark plane under each standing thing, a little larger than its footprint, at the
// height of what it stands on — the floor, a stage's deck, a rug, a table's top. No screen-space
// pass, nothing the phone cannot draw, one more program in the whole room.
//
// A contact is an INSTANCED plane, keyed by its size rounded up to CONTACT_STEP_MM, so a room of
// four hundred chairs and fifty tables is a handful of bodies. Its frame is the thing's own: the
// request's `at` is the thing's transform, so it turns, mirrors and scales with it, and its plane
// lies CONTACT_LIFT_MM over that transform's floor. The viewer draws `contact` as a black, unlit,
// transparent sheet whose alpha falls off from its middle (components/scene/scene-materials.ts),
// its strength one value per mood (components/scene/scene-rules.ts CONTACT_BY_MOOD).
//
// Where it goes is the callers' call (./build.ts, ./tables.ts, ./stage.ts, ./envelope.ts): every
// table, every chair, everything standing on the floor, a deck or a banquette, and what is set out
// on a table — never a wall, a ceiling, a hung piece, a place setting or a flat cover (`casts`).
import type { InstanceRequest } from "./collect";
import type { SymbolKind } from "@/lib/catalog/symbols";
import { customShapeBounds, footprintBounds, sampledBounds, type Footprint } from "@/lib/studio/footprint";
import { type MaterialRef, type Transform, transform, vec3 } from "./types";

/** How far over what it stands on the plane lies, mm — over the floor, under any foot. */
export const CONTACT_LIFT_MM = 2;
/** Contacts are sized in steps of this, so things of nearly one size share a body. */
export const CONTACT_STEP_MM = 50;
/** How far past its footprint a contact reaches, each way: a hand (never more than CONTACT_HAND_SHARE
 *  of its smaller side — a small vase's shadow is small), and a share of its smaller side. */
export const CONTACT_MARGIN_MM = 80;
export const CONTACT_HAND_SHARE = 0.25;
export const CONTACT_MARGIN_SHARE = 0.15;
/** A footprint narrower than this both ways casts none: a stem, a bud vase, a single candle grounds
 *  itself — a 20 cm dark patch under a 7 cm stem read as a stain (seen headless, 2026-12-10). */
export const CONTACT_MIN_MM = 150;
/** A vessel's contact is as wide as its foot (./items.ts vesselBaseShare), so a slim one keeps its small one. */
export const VESSEL_CONTACT_MIN_MM = 40;

export const CONTACT_MATERIAL: MaterialRef = { colour: "#000000", kind: "contact" };

/** The kinds that cast none: what is not a mass on the floor — hung, an outline overhead, a cover
 *  laid flat, a line of light, a cloth on a rail, a frame one walks through. */
const NO_CONTACT: ReadonlySet<SymbolKind> = new Set<SymbolKind>(["chandelier", "arch", "chuppah", "gate", "pergola", "runner", "led", "curtain", "sail", "ceiling-drape", "dance-floor"]);

/** Whether a thing drawn as `kind` gets a contact. `null` (no picture: an outline-only item, a box)
 *  does — it is a mass standing on the floor. */
export function casts(kind: SymbolKind | null): boolean {
  return kind === null || !NO_CONTACT.has(kind);
}

/** A footprint's box in its own frame: its size and where its middle is (a drawn outline's box need
 *  not be centred on the item's origin). `share` shrinks it about that middle — a candelabrum's arms
 *  spread far over its small foot. */
export function footprintBox(f: Footprint, share = 1): { w: number; d: number; centre: { x: number; y: number } } {
  if (f.kind === "custom" || f.kind === "multi") {
    const b = f.kind === "custom" ? customShapeBounds(f.outline, f.edgeCurves) : sampledBounds(f.parts);
    return { w: b.w * share, d: b.h * share, centre: { x: b.cx, y: b.cy } };
  }
  const b = footprintBounds(f);
  return { w: b.w * share, d: b.h * share, centre: { x: 0, y: 0 } };
}

/** The plane's size for a footprint `widthMm` × `depthMm`: grown by the margin, rounded UP to the step. */
export function contactSize(widthMm: number, depthMm: number): { w: number; d: number } {
  const small = Math.min(widthMm, depthMm);
  const margin = Math.min(CONTACT_MARGIN_MM, CONTACT_HAND_SHARE * small) + CONTACT_MARGIN_SHARE * small;
  const up = (v: number) => Math.max(CONTACT_STEP_MM, Math.ceil((v + 2 * margin) / CONTACT_STEP_MM) * CONTACT_STEP_MM);
  return { w: up(widthMm), d: up(depthMm) };
}

/** What the thing stands on. On the room's FLOOR its shadow is drawn before every standing thing, so nothing
 *  is darkened by the shadow it stands in; on a TABLE it lies exactly where it is put; on a deck it is
 *  pulled over the deck's face. Each its own body. */
export type ContactOn = "floor" | "table" | "platform";

/** A contact under a footprint `widthMm` × `depthMm` centred on the thing's origin, at `at` (in the
 *  frame the caller hands the collector — the thing's own transform, or one inside it). Null when the
 *  footprint is nothing, or under `minMm` both ways (a vessel's foot is measured, so it says less). */
export function contactRequest(widthMm: number, depthMm: number, at: Transform = transform(vec3(0, 0, 0)), on: ContactOn = "platform", minMm = CONTACT_MIN_MM): InstanceRequest | null {
  if (!(widthMm > 0) || !(depthMm > 0)) return null;
  if (Math.max(widthMm, depthMm) < minMm) return null;
  const { w, d } = contactSize(widthMm, depthMm);
  const hw = w / 2;
  const hd = d / 2;
  const outline = [
    { x: -hw, y: -hd },
    { x: hw, y: -hd },
    { x: hw, y: hd },
    { x: -hw, y: hd },
  ];
  return {
    key: `contact:${on === "platform" ? "" : `${on}:`}${w}x${d}`,
    parts: [{ shape: "plane", outline: { outline }, at: vec3(0, 0, CONTACT_LIFT_MM) }],
    material: on === "platform" ? CONTACT_MATERIAL : { ...CONTACT_MATERIAL, [on === "table" ? "laid" : "floor"]: true },
    tag: { type: "contact" },
    castShadow: false,
    at,
  };
}

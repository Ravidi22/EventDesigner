// The viewer's decisions that are arithmetic, kept out of the React/three files so
// `check:scene-viewer` can hold them under Node: how an emitter's strength becomes a light, which
// emitters get a real light, when a body's level of detail flips, and which flat bodies are
// coplanar floors that must not z-fight, how rough a finish's shine makes a surface and on which, and
// which instances of a body are drawn as a mirrored set. No three here, no DOM.
import type { BodyNode, MaterialKind, MaterialRef, Mood, Transform } from "@/lib/scene/types";
import type { Shine } from "@/lib/catalog/finish";

// --- emitters -------------------------------------------------------------------------------------

/** How much of an emitter's halo shows: nothing by day, most of it in the evening, all at night. */
export const HALO_BY_MOOD: Record<Mood, number> = { day: 0, evening: 0.6, night: 1, studio: 0.4 };

/** How strongly an LED face (a strip, a screen — MaterialKind `glow`) shines: faint by day, when an
 *  LED barely reads against the sun; most of it in the evening; full at night. Written as a uniform,
 *  never a light — the pool's size never changes (spec 2026-11-07 §7). */
export const GLOW_BY_MOOD: Record<Mood, number> = { day: 0.35, evening: 1.3, night: 2, studio: 1 };
/** A shade lit from within (MaterialKind `lit`), by mood: how strongly it `glow`s, and how much of the
 *  room's light it reflects (`albedo`, a fraction of its colour). By day it is mostly cloth in the sun;
 *  in a dark hall or the photo studio mostly the light it passes — the studio's key alone took a linen
 *  drum to 250 of 255 at full albedo, leaving the glow nothing to shape (round 2a, Sami 065). Both are
 *  uniforms (MaterialCache.setLit), never a recompile. */
export const LIT_BY_MOOD: Record<Mood, { glow: number; albedo: number }> = {
  day: { glow: 0.25, albedo: 0.9 },
  evening: { glow: 0.55, albedo: 0.5 },
  night: { glow: 0.8, albedo: 0.3 },
  studio: { glow: 0.74, albedo: 0.2 },
};
/** How much of their own colour petals hung overhead give back (MaterialRef.hung): the light through them
 *  and off the floor, which the room's one sky does not reach. A uniform (MaterialCache.setBounce). */
export const BOUNCE_BY_MOOD: Record<Mood, number> = { day: 0.34, evening: 0.42, night: 0.14, studio: 0.3 };
/** How strong the up-lights on the curtains are (lib/scene/wash.ts), by mood: off by day and in the photo
 *  studio. A uniform (MaterialCache.setWash), never a light in the room. */
export const WASH_BY_MOOD: Record<Mood, number> = { day: 0, evening: 0.8, night: 1, studio: 0 };
/** How much of the ceiling lamps' beams the haze shows, by mood (./ceiling-rig.tsx); 0 = no lamps drawn. */
export const BEAM_BY_MOOD: Record<Mood, number> = { day: 0, evening: 0.1, night: 0.15, studio: 0 };
/** How dark a contact shadow is at its middle (lib/scene/contact.ts), by mood — the material's
 *  opacity, a uniform: lighter by day, where the sun already casts a real shadow outdoors, darkest at
 *  night, when nothing else grounds a thing (the point lights cast none). */
export const CONTACT_BY_MOOD: Record<Mood, number> = { day: 0.5, evening: 0.62, night: 0.7, studio: 0.45 };

/** How much of an emitter's real light shows (spec §4: evening at half). */
export const LIGHT_BY_MOOD: Record<Mood, number> = { day: 0, evening: 0.5, night: 1, studio: 0.2 };

/** A strength at or above this is a bulb or a lamp — lit before any candle. */
export const LAMP_CLASS = 0.7;

/** A point light's intensity in candela from the builder's 0–1 strength: a candle (0.4) 1.5, a
 *  chandelier bulb (0.7) 5, a lamp (1) 7.5 — piecewise linear between them, clamped past 1. Seen in
 *  a browser on 2026-10-23: at a third of this a candle lit nothing a metre away, and a hall at
 *  night was black between its bulbs. */
export function intensityOf(strength: number): number {
  const s = Math.max(0, Math.min(1, strength));
  if (s <= 0.4) return (s / 0.4) * 1.5;
  if (s <= LAMP_CLASS) return 1.5 + ((s - 0.4) / (LAMP_CLASS - 0.4)) * 3.5;
  return 5 + ((s - LAMP_CLASS) / (1 - LAMP_CLASS)) * 2.5;
}

/** In the photo studio a small lamp is seen from 40 cm, not across a hall: at a hall's candela its own bulb, ten
 *  centimetres off, burned its shade and its foot to one flat white (2026-12-31). A lamp under 30 cm across the
 *  glow keeps a share of it that falls with its size. */
export function closeLampShare(radiusM: number): number {
  const s = Math.min(1, Math.max(0, radiusM) / 0.3);
  return Math.max(0.04, s * s);
}

/** How far a light reaches, in metres: four times the emitter's radius, plus a metre and a half —
 *  a pool round its table, not a wash across the floor. */
export function lightDistanceM(radiusM: number): number {
  return 4 * radiusM + 1.5;
}

export interface LitCandidate {
  index: number;
  lamp: boolean;
  /** Any monotone measure of distance to the camera (squared is fine). */
  distance: number;
}

/** Which `n` emitters get a real light: every lamp-class one nearest first, then the nearest
 *  candles. Returns their indices, nearest lamp first. */
export function pickLit(candidates: LitCandidate[], n: number): number[] {
  if (n <= 0 || candidates.length === 0) return [];
  const byDistance = (a: LitCandidate, b: LitCandidate) => a.distance - b.distance;
  const lamps = candidates.filter((c) => c.lamp).sort(byDistance);
  const candles = candidates.filter((c) => !c.lamp).sort(byDistance);
  return [...lamps, ...candles].slice(0, n).map((c) => c.index);
}

// --- level of detail ------------------------------------------------------------------------------

/** Past this a chair is drawn as its box (spec §8). 25 m until EVE-228: a far chair's own form
 *  (./scene-forms.ts) costs little more than the box did. */
export const CHAIR_BOX_MM = 40000;

export interface LodVisibility {
  /** The body as built. */
  main: boolean;
  /** The body's far box, where it has one. */
  far: boolean;
}

/** What shows at `distMm` from the camera: a `near` body up to its threshold, a `far` one past it,
 *  and a body with a box stand-in swaps to the box past CHAIR_BOX_MM. `lodScale` multiplies every
 *  threshold (a phone's 0.5 drops detail twice as near), `areaScale` a drawn flower area's again. Never both, never neither when the body
 *  itself is in range. */
export function lodVisibility(lod: BodyNode["lod"], hasBox: boolean, distMm: number, lodScale: number, areaScale = 1): LodVisibility {
  let main = true;
  if (lod) {
    const beyond = lod.beyondMm * lodScale * (lod.area ? areaScale : 1);
    main = lod.tier === "near" ? distMm <= beyond : distMm > beyond;
  }
  let far = false;
  if (hasBox && main && distMm > CHAIR_BOX_MM * lodScale) {
    far = true;
    main = false;
  }
  return { main, far };
}

/** Which bodies get a box stand-in at distance. */
export function hasFarBox(body: BodyNode): boolean {
  return body.tag.type === "chair";
}

/** Whether the body takes part in the distance evaluation at all. */
export function lodMatters(body: BodyNode): boolean {
  return !!body.lod || hasFarBox(body);
}

// --- coplanar floors ------------------------------------------------------------------------------

export const GROUND_RANK = -2;
export const FLOOR_RANK = 0;
export const MAX_SURFACE_RANK = 8;

/** The stacking rank of a flat floor body, or null for anything that is not one. The builder lays
 *  the ground a millimetre under the zone floors and the surface features a millimetre each over
 *  them (lib/scene/envelope.ts): the ground is −2, a floor 0, a surface feature 1… by its own
 *  height above the floor. A higher rank is drawn later and pulled a hair toward the camera
 *  (a negative polygon offset), so three planes a millimetre apart never z-fight at distance. Only
 *  a body made of planes alone ranks — a pool's well, a plant, an extruded structure do not. */
export function floorRank(body: BodyNode): number | null {
  if (body.parts.length === 0 || !body.parts.every((p) => p.shape === "plane")) return null;
  switch (body.tag.type) {
    case "ground":
      return GROUND_RANK;
    case "floor":
      return FLOOR_RANK;
    case "feature": {
      let z = Infinity;
      for (const p of body.parts) z = Math.min(z, p.at.z);
      return Math.max(1, Math.min(MAX_SURFACE_RANK, Math.round(z)));
    }
    default:
      return null;
  }
}

/** The polygon offset (factor = units) a rank gets: the ground pushed back, a surface pulled in. */
export function polygonOffsetOf(rank: number): number {
  return -rank;
}

/** Where a ranked floor goes in the draw order: every floor before the furniture, in rank order,
 *  so a later (higher) plane wins a depth tie under LessEqual as well as by its offset. */
export function renderOrderOf(rank: number): number {
  return rank - 10;
}

/** A contact shadow on the room's floor: after every floor (rank ≤ MAX_SURFACE_RANK), before anything that
 *  stands — so it darkens the floor alone. Pulled over the floors by its polygon offset, it used to be
 *  drawn over the last 2 cm of every hem and chair foot too: a grey band under each cloth. */
export const CONTACT_ORDER = -0.5;

/** The room's walls and ceiling go LAST of the solid things. They stand behind everything, and three sorts
 *  a body by its middle, so a wall was often drawn whole first and then hidden under a curtain of its own
 *  width: every one of its pixels was lit for nothing. Before the sky (1000). A wall one sees through keeps
 *  its place among the see-through things, where the order does show. */
export const SHELL_ORDER = 5;
export function shellOrder(body: Pick<BodyNode, "tag" | "material">): number | undefined {
  const shell = body.tag.type === "wall" || body.tag.type === "ceiling";
  return shell && body.material.opacity === undefined && body.material.kind !== "glass" ? SHELL_ORDER : undefined;
}

// --- picking --------------------------------------------------------------------------------------

/** A press that travels less than this, down to up, is a CLICK and picks a part; anything further
 *  was an orbit, a pan or a look round, and picks nothing. */
export const CLICK_TRAVEL_PX = 4;

/** Whether a press that went down at `down` and was let go at `up` (client px) was a click. */
export function isClick(down: { x: number; y: number }, up: { x: number; y: number }): boolean {
  return Math.hypot(up.x - down.x, up.y - down.y) < CLICK_TRAVEL_PX;
}

/** The longest gap between the two clicks of a double-click on a part (ms). */
export const DOUBLE_CLICK_MS = 300;

/** The first click of a possible double-click: when, and what it landed on. */
export interface PendingClick {
  t: number;
  hit: { piece: string; owner: string } | null;
}

/** One release of the primary button over the model: a CLICK at `t` (ms) on `hit` (isClick held), or a
 *  DRAG (the press travelled — an orbit, a pan). */
export type ModelRelease = { kind: "click"; t: number; hit: { piece: string; owner: string } | null } | { kind: "drag" };

/** A double-click on a part (the item editor's "open this part", spec 2026-12-08 §3): the SECOND click
 *  of a pair within DOUBLE_CLICK_MS on the same part of the same body opens it. A drag between them
 *  breaks the pair; a click on empty space opens nothing; a pair that opened starts afresh, so a third
 *  click is the first of a new pair. Returns whether this release opens a part and the pending click
 *  to remember. Pure — ./scene-viewer.tsx Picker drives it. */
export function nextClick(pending: PendingClick | null, r: ModelRelease): { open: boolean; pending: PendingClick | null } {
  if (r.kind === "drag") return { open: false, pending: null };
  const same = !!pending?.hit && !!r.hit && pending.hit.piece === r.hit.piece && pending.hit.owner === r.hit.owner;
  if (pending && same && r.t - pending.t <= DOUBLE_CLICK_MS) return { open: true, pending: null };
  return { open: false, pending: { t: r.t, hit: r.hit } };
}

/** How wide the picked part's outline is, in CSS px (drei's Outlines takes drawing-buffer px: the
 *  viewer multiplies by the pixel ratio). */
export const OUTLINE_PX = 2.5;

// --- surfaces -------------------------------------------------------------------------------------

/** How rough a surface is by its SHINE (MaterialRef.shine, the finish's מט · סאטן · מבריק): a matte
 *  cloth or a brushed metal scatters, satin glows, gloss mirrors. Written over the material kind's own
 *  roughness (and a texture's finish) only when the finish says it and the kind takes one
 *  (`shineApplies`); absent = the kind's own. */
export const SHINE_ROUGHNESS: Record<Shine, number> = { matte: 0.9, satin: 0.55, gloss: 0.2 };

/** The kinds a shine means nothing on — each IS its finish: water's mirror, a lit surface (`emissive`,
 *  a bulb or a shade lit from within) and an LED's face (`glow`), which are their own light, and cut
 *  crystal (`crystal`, mirror-smooth and glowing a touch), which a matte shine would turn to milk. A
 *  shine the finish tree carries onto one of these is ignored. */
const UNSHINED: ReadonlySet<MaterialKind> = new Set<MaterialKind>(["water", "emissive", "lit", "glow", "crystal"]);

/** Whether a surface of this kind takes a finish's shine. */
export function shineApplies(kind: MaterialKind): boolean {
  return !UNSHINED.has(kind);
}

/** The opacity a glass with none is drawn at (scene-materials.ts baseMaterial). */
export const GLASS_OPACITY = 0.35;
/** The opacity a crystal with none is drawn at — a bead; a crystal VESSEL says its own (under SEE_THROUGH). */
export const CRYSTAL_OPACITY = 0.78;
/** Under this opacity a surface is SEEN THROUGH: a crystal is a vessel, not a bead (baseMaterial), and
 *  the surface's shadow is partial, not solid (`shadowShare`). */
export const SEE_THROUGH = 0.6;

/** The opacity a surface is DRAWN at: its own, else glass and crystal's defaults, else 1. The ONE place
 *  baseMaterial and the shadow rule read it, so what is drawn and what is cast never part. */
export function drawnOpacity(m: Pick<MaterialRef, "kind" | "opacity">): number {
  if (m.opacity !== undefined) return m.opacity;
  if (m.kind === "glass") return GLASS_OPACITY;
  if (m.kind === "crystal") return CRYSTAL_OPACITY;
  return 1;
}

/** Whether a surface is seen through (drawn under SEE_THROUGH). */
export function seeThrough(m: Pick<MaterialRef, "kind" | "opacity">): boolean {
  return drawnOpacity(m) < SEE_THROUGH;
}

/** Whether a mesh in this material casts into the shadow map. A leaf card's shadow would be its square
 *  (the crown's clumps cast the tree's); the contact sheet IS a shadow. Everything else casts — a
 *  see-through one only partly (`shadowShare`). */
export function castsShadow(m: Pick<MaterialRef, "kind" | "opacity" | "noShadow">): boolean {
  return !m.noShadow && m.kind !== "leaves" && m.kind !== "contact";
}

/** How much of the light a mesh in this material stops in the shadow map: null = all of it (a solid
 *  shadow), else a share in (0, 1). A see-through surface (any kind under SEE_THROUGH) casts a PARTIAL
 *  shadow as dense as it is drawn — alpha-hashed into the depth map (scene-materials.ts `shadowDepth`)
 *  and softened by the PCF filter — never the solid disc that showed behind a vase's stem through the
 *  glass (Decor 16–19, 22, 23; fix cycle 2 R1), and never none: a goblet, a bud vase or a wine glass
 *  at a place setting gets no contact shadow (lib/scene/contact.ts: under CONTACT_MIN_MM, place
 *  settings), so the shadow map is its only grounding (PR #89 review). At or over SEE_THROUGH (frosted
 *  glass, a bead, Sami's metallised melted-glass shell at 0.7) the shadow is solid, as the surface
 *  reads mostly opaque. Rounded to SHADOW_SHARE_STEP so a room shares a handful of depth materials. */
export const SHADOW_SHARE_STEP = 0.05;
export function shadowShare(m: Pick<MaterialRef, "kind" | "opacity">): number | null {
  if (!seeThrough(m)) return null;
  const steps = Math.round(1 / SHADOW_SHARE_STEP);
  const share = Math.round(drawnOpacity(m) * steps);
  return Math.min(steps - 1, Math.max(1, share)) / steps;
}

// --- mirrored instances ---------------------------------------------------------------------------

/** The determinant of a transform's instance matrix as the viewer composes it (three's T·R·S, ./drawn-
 *  bodies.ts instanceMatrix): the turn, the lean and the spin are proper rotations and the move none,
 *  so it is the scale's — (mirrored ? −s : s) across, 1 up, s along. */
function instanceDeterminant(t: Transform): number {
  const s = t.scale ?? 1;
  return (t.mirrored ? -s : s) * s;
}

/** A body's instances in the two sets the viewer draws them in: `plain`, and `mirrored` — every one
 *  whose instance matrix has a negative determinant, i.e. turns the geometry's winding inside out.
 *  Three flips the front faces per OBJECT, never per instance, so a mirrored instance among plain ones
 *  would show its back faces (a lined lamp its lining outside); drawn as their own set, in a mesh that
 *  is itself mirrored, they come out right side out. Each set keeps its transforms in their order. */
export function splitMirrored(transforms: readonly Transform[]): { plain: Transform[]; mirrored: Transform[] } {
  const plain: Transform[] = [];
  const mirrored: Transform[] = [];
  for (const t of transforms) (instanceDeterminant(t) < 0 ? mirrored : plain).push(t);
  return { plain, mirrored };
}

// --- surface detail (EVE-111) ---------------------------------------------------------------------

/** A large plain surface's fine relief, one shared tileable map per kind (scene-materials.ts): a
 *  wall's and a ceiling's PLASTER (a stipple and a soft mottle, in the bump and the roughness — what
 *  stops a big plain wall reading as plastic under a raking light), a tablecloth's WEAVE (fine
 *  crossed threads in the bump alone), a rug's PILE (tufts, and the nap brushed in soft patches). */
export type SurfaceDetail = "plaster" | "weave" | "pile";

/** Which detail a body's material gets — only where nothing of the designer's already covers it: a
 *  plain matte wall or ceiling (never a texture, a photo or a pattern — a tiled wall is its tiles),
 *  and any tablecloth (a pattern or a photo keeps its weave under it). Everything else: none, and
 *  its program is the one it always had. */
export function surfaceDetailOf(type: BodyNode["tag"]["type"], ref: MaterialRef): SurfaceDetail | null {
  if ((type === "wall" || type === "ceiling") && ref.kind === "matte" && !ref.texture && !ref.image && !ref.pattern) return "plaster";
  if ((type === "cloth" || (ref.shaded && !ref.opacity)) && ref.kind === "fabric") return "weave";
  if (ref.pile) return "pile";
  return null;
}

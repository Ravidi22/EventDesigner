// The light rig's arithmetic, kept out of the React/three file (scene-lights.tsx) so
// `check:scene-viewer` can hold it under Node: each mood's numbers, the HOUSE LIGHT a roofed hall is
// lit by, where the camera stands (under a roof or not), the half-second fade between the two, and
// what the one directional light, the two hemisphere fills, the environment and the ceilings do at
// any point of that fade. No three here, no DOM.
//
// Round 2 of the 3D realism plan (EVE-109, EVE-110; DECIDE 3a and 4a — the plan's questions were not
// answered): inside a roofed zone the ONE directional light stops being the sun and becomes the hall's
// house light — steep from above, the room's own colour — and the ceilings stop casting, so a hall is
// lit from somewhere and its tables throw short soft shadows (until now everything inside sat in the
// ceiling's shadow, lit by two hemisphere fills). The rig follows the CAMERA: under a roof the house
// light, out in the garden the sun, fading over INDOOR_FADE_S — position, colour and intensity are
// uniforms, so nothing is added, removed or recompiled. Outdoors the environment is the mood's own sky
// (a PMREM baked from the dome) instead of the white studio box every mood reflected; under a roof it
// stays the studio box (RoomEnvironment), which reads as a lit hall.
import { pointInPolygon } from "@/lib/venues/faces";
import type { Point } from "@/lib/studio/hall";
import type { Mood, Scene, Vec3 } from "@/lib/scene/types";
import type { RoomLevels } from "./room-light";

export interface Rig {
  sky: string;
  ground: string;
  hemisphere: number;
  /** How strongly the studio box (RoomEnvironment) is reflected — under a roof, and in every mood
   *  that keeps it outdoors too (`skyEnvironment` null). */
  environment: number;
  /** How strongly the mood's own SKY is reflected outdoors (a PMREM baked from the dome and a ground
   *  disc, scene-lights.tsx). null = this mood keeps the studio box outdoors too (the catalog's photo
   *  studio: glass is photographed against bright panels, not a dark sweep). */
  skyEnvironment: number | null;
  /** A warm fill standing for the room's own lighting where it is roofed: chandeliers, uplights, the
   *  house lights an event is held under. Mounted on every plan with a ceiling, wherever the camera. */
  interior: { colour: string; intensity: number };
  /** The renderer's exposure under neutral tone mapping. */
  exposure: number;
  /** The directional light: the sun by day and in the evening, the MOON at night. */
  sun: DirectionalSpec;
  /** The same directional light under a roof: the hall's house light. */
  house: HouseSpec;
  dome: Dome;
  /** The fog's colour: the dome's horizon, so the far ground melts into the sky. */
  fog: string;
}

export interface DirectionalSpec {
  colour: string;
  intensity: number;
  elevationDeg: number;
}

export interface HouseSpec extends DirectionalSpec {
  /** How much of the outdoor sky's hemisphere fill is kept under a roof (the rest is the interior
   *  fill's): a blue sky does not fill a hall. */
  skyShare: number;
}

/** The sky dome of one mood (the sky shader's uniforms). Colours are the plan's hex, read linear. */
export interface Dome {
  zenith: string;
  /** The band a quarter of the way up — a sunset's rose, a day's mid-blue. */
  mid: string;
  horizon: string;
  /** How much brighter the band hugging the horizon is, 0..1. */
  haze: number;
  /** The disc's angular radius in radians — drawn larger than life, as the eye remembers it. */
  discRad: number;
  /** The glow round the disc, 0..~1.5. */
  glow: number;
  /** A moon (seas, no hot core) instead of a sun. */
  moon: boolean;
  /** Cloud cover 0..1, the side facing the light and the side away. */
  clouds: number;
  cloudLit: string;
  cloudShade: string;
  /** Starlight 0..1. */
  stars: number;
}

export const RIGS: Record<Mood, Rig> = {
  day: {
    sky: "#dfe8f3",
    ground: "#b9b3a6",
    hemisphere: 0.6,
    environment: 0.9,
    skyEnvironment: 1.6,
    interior: { colour: "#fff4e6", intensity: 0.55 },
    exposure: 1.0,
    sun: { colour: "#fff2dd", intensity: 2.2, elevationDeg: 52 },
    // A daylit hall: the house lights on, the windows' light mixed in — white, from high up.
    house: { colour: "#fff6ea", intensity: 1.35, elevationDeg: 72, skyShare: 0.45 },
    dome: { zenith: "#3f78c9", mid: "#8cb6e6", horizon: "#dfeaf4", haze: 0.55, discRad: 0.011, glow: 0.7, moon: false, clouds: 0.5, cloudLit: "#ffffff", cloudShade: "#c4cfdc", stars: 0 },
    fog: "#dfeaf4",
  },
  evening: {
    sky: "#e6c4a8",
    ground: "#7d6e66",
    hemisphere: 0.35,
    // Under a roof only (outdoors the sky's own environment, skyEnvironment, lights it): the white
    // room reflections at 0.55 washed the warm house light out to the day's cream.
    environment: 0.42,
    skyEnvironment: 1.1,
    interior: { colour: "#ffcf98", intensity: 0.6 },
    exposure: 1.1,
    sun: { colour: "#ffb070", intensity: 1.2, elevationDeg: 14 },
    // The house lights at dusk: warmer and lower than by day (seen headless at 1.15 / #ffd9aa, the
    // evening hall read as the day's).
    house: { colour: "#ffc488", intensity: 0.9, elevationDeg: 74, skyShare: 0.35 },
    dome: { zenith: "#33366e", mid: "#d98a8c", horizon: "#f7a45c", haze: 0.7, discRad: 0.014, glow: 1.25, moon: false, clouds: 0.35, cloudLit: "#ffc38a", cloudShade: "#7a5878", stars: 0 },
    fog: "#ec9f72",
  },
  night: {
    sky: "#334466",
    ground: "#1a1a2a",
    hemisphere: 0.07,
    environment: 0.16,
    skyEnvironment: 0.9,
    interior: { colour: "#ffb066", intensity: 0.36 },
    exposure: 1.2,
    // Moonlight: cool, dim, high enough that its shadows stay short.
    sun: { colour: "#b4c6ea", intensity: 0.32, elevationDeg: 38 },
    // An event at night: warm house lights over the tables, dimmer than by day — the candles and the
    // chandeliers (EmitterLights) carry the rest.
    house: { colour: "#ffc68c", intensity: 0.75, elevationDeg: 76, skyShare: 0.5 },
    dome: { zenith: "#040819", mid: "#0c1636", horizon: "#232c55", haze: 0.45, discRad: 0.02, glow: 0.35, moon: true, clouds: 0.18, cloudLit: "#3a4670", cloudShade: "#10162e", stars: 1 },
    fog: "#151b3d",
  },
  // The catalog pane's photo studio (the supplier gaps round 2): glass is photographed on black, so a
  // midnight-blue sweep with a strong key light and a bright environment for the reflections — clear
  // glass and crystal read by their edges and highlights, as in the suppliers' pictures. Its item
  // room is roofed: the house light IS the key light, so nothing moves when the camera enters it.
  studio: {
    sky: "#4a4039",
    ground: "#1a1410",
    hemisphere: 0.15,
    environment: 0.6,
    skyEnvironment: null,
    interior: { colour: "#ffe6c8", intensity: 0.25 },
    exposure: 1.05,
    sun: { colour: "#ffeedb", intensity: 0.8, elevationDeg: 48 },
    house: { colour: "#ffeedb", intensity: 0.8, elevationDeg: 48, skyShare: 1 },
    // The sweep itself is a midnight blue, the night theme's own family and the cool that warm lamps and
    // clear crystal stand out on (Alik, 2027-01-02: not the brown it was). The LIGHT above stays warm:
    // a backdrop is a colour behind the piece and must not tint it.
    dome: { zenith: "#0b1424", mid: "#14203a", horizon: "#243450", haze: 0.2, discRad: 0.0001, glow: 0, moon: false, clouds: 0, cloudLit: "#243450", cloudShade: "#131e31", stars: 0 },
    fog: "#243450",
  },
};

/**
 * A PRODUCT's own room by day: the catalog's 3D dialog and the item editor (`SceneLights skyEnvironment`
 * false, `PaneViewer`), never an event's room. The same sky and floor as `day`, lit as the suppliers
 * photograph a piece: a white key and a soft, even fill, so a face turned to the light shows the
 * colour the row stores. The event day lit a product's room far too brightly (supplier QA cycle 3,
 * Round 6: Kiss's grey-taupe oak `#A69788` came out a pale peach, mid-brown Chiavari wood orange, white
 * upholstery clipped flat). Mostly by a slip: `blendRig` reads `skyEnvironment` (1.6) whenever the rig
 * has one, so a room that bakes no sky reflected the bright studio box at 1.6, under a warm 2.2 sun.
 * `skyEnvironment: null` says what this room is: the studio box outdoors, at `environment`.
 */
export const PRODUCT_DAY: Rig = {
  ...RIGS.day,
  sky: "#f3f5f8",
  ground: "#d6d2cb",
  hemisphere: 0.42,
  environment: 0.55,
  skyEnvironment: null,
  sun: { colour: "#ffffff", intensity: 0.9, elevationDeg: 45 },
};

/** How a hall is lit for an event (room-light.ts, docs/decisions/scene-3d.md "A hall is lit as an event is
 *  lit"). Its key is nearly WHITE and its candles amber: in a photograph of a hall that difference is most of
 *  what reads as real, and a warm key over warm candles was one brown. */
export interface HallLight {
  house: HouseSpec;
  interior: Rig["interior"];
  environment: number;
  levels: RoomLevels;
}
export const HALL_LIGHT: Record<"day" | "evening" | "night", HallLight> = {
  day: {
    house: { colour: "#fff8ef", intensity: 1.4, elevationDeg: 60, skyShare: 0.3 },
    interior: { colour: "#fff6ec", intensity: 0.7 },
    environment: 0.45,
    levels: { between: 0.6, betweenFill: 0.95, floor: 0.9, ceiling: 4.5, outside: 0, warm: 0.12, walls: 20 },
  },
  evening: {
    house: { colour: "#fdf8f2", intensity: 2.3, elevationDeg: 52, skyShare: 0.15 },
    interior: { colour: "#cdd0ee", intensity: 0.62 },
    environment: 0.2,
    levels: { between: 0.2, betweenFill: 0.75, floor: 0.75, ceiling: 1.6, outside: 0.9, warm: 0.65, walls: 26 },
  },
  night: {
    house: { colour: "#f9f7f8", intensity: 2.9, elevationDeg: 48, skyShare: 0.1 },
    interior: { colour: "#ecebf2", intensity: 0.36 },
    environment: 0.1,
    levels: { between: 0.03, betweenFill: 0.22, floor: 0.75, ceiling: 1.5, outside: 2, warm: 0.7, walls: 30 },
  },
};
/** No hall light: every lit program as if the map were not there. */
const EVEN: RoomLevels = { between: 1, betweenFill: 1, floor: 1, ceiling: 0, outside: 0, warm: 0, walls: 0 };

/** The rig a viewer lights with: an event mood's own, or a product's day (`ownRoom`). `hall`: the room is an
 *  event's, lit as one under its roof. */
export function rigOf(mood: Mood, ownRoom: boolean, hall = false): Rig {
  if (hall && mood !== "studio") return HALL_RIGS[mood];
  return ownRoom && mood === "day" ? PRODUCT_DAY : RIGS[mood];
}
const HALL_RIGS = Object.fromEntries((["day", "evening", "night"] as const).map((m) => [m, { ...RIGS[m], house: HALL_LIGHT[m].house, interior: HALL_LIGHT[m].interior, environment: HALL_LIGHT[m].environment }])) as Record<"day" | "evening" | "night", Rig>;

/** The room's levels at `t` (0 = the camera under the sky, 1 = under a roof). The candles and the walls are lit
 *  wherever the camera stands; only how the one directional light is shared out follows it. */
export function roomLevelsAt(mood: Mood, t: number): RoomLevels {
  if (mood === "studio") return EVEN;
  const l = HALL_LIGHT[mood].levels;
  return { ...l, outside: l.outside * (1 - t), between: lerp(1, l.between, t), betweenFill: lerp(1, l.betweenFill, t) };
}

/** How long the rig takes to cross from the sun to the house light (or back) as the camera passes
 *  under a roof or out from under one: long enough not to read as a cut, short enough to be done by
 *  the time a walk through a door is. */
export const INDOOR_FADE_S = 0.5;

/** One roofed zone: its outline on the plan and its ceiling's height, read off the ceiling bodies the
 *  builder made (lib/scene/envelope.ts — one per zone with a ceiling). */
export interface Roof {
  outline: Point[];
  ceilingMm: number;
}

/** Every roof in a built scene. */
export function roofsOf(scene: Pick<Scene, "nodes">): Roof[] {
  const roofs: Roof[] = [];
  for (const node of scene.nodes) {
    if (node.kind !== "body" || node.tag.type !== "ceiling") continue;
    for (const part of node.parts) {
      if (part.shape !== "plane" || part.outline.outline.length < 3) continue;
      // A ceiling is laid at the plan's origin (envelope.ts `here()`); its instances say where.
      for (const t of node.instances) {
        const s = t.scale ?? 1;
        const rad = (t.rotationDeg * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const outline = part.outline.outline.map((p) => {
          const x = (part.at.x + p.x) * s;
          const y = (part.at.y + p.y) * s;
          return { x: t.at.x + x * cos - y * sin, y: t.at.y + x * sin + y * cos };
        });
        roofs.push({ outline, ceilingMm: t.at.z + part.at.z * s });
      }
    }
  }
  return roofs;
}

/** Under a roof: inside its outline and below its ceiling. */
export function isUnder(p: Vec3, roof: Roof): boolean {
  return p.z < roof.ceilingMm && pointInPolygon(p, roof.outline);
}

/** Where the rig wants to be for a camera at `eye` looking along `forward` (both on the plan, mm and a
 *  direction, z up): 1 = the house light, 0 = the sky's light.
 *
 *  - The eye UNDER a roof: indoors.
 *  - The eye ABOVE every roof it stands over or beside (an aerial view, the overview) and looking down
 *    INTO a roofed zone — the floor point it looks at is under a roof: indoors too. The ceiling of a
 *    hall seen from above is not drawn (it faces down), so this is the dollhouse view of the hall, and
 *    it should look as lit as the hall does from inside.
 *  - Anything else — the garden, a terrace, a view from the lawn through a door — the sky's light.
 *    Seen through a door, the hall is then lit by the sun's rig (DECIDE 4a: each view right where the
 *    camera stands). */
export function indoorTarget(eye: Vec3, forward: Vec3, roofs: Roof[], prev?: 0 | 1): 0 | 1 {
  if (roofs.length === 0) return 0;
  if (roofs.some((r) => isUnder(eye, r))) return 1;
  if (forward.z >= -1e-6) return 0;
  const tallest = Math.max(...roofs.map((r) => r.ceilingMm));
  if (eye.z < tallest) return 0;
  const k = -eye.z / forward.z;
  const floor = { x: eye.x + forward.x * k, y: eye.y + forward.y * k, z: 0 };
  const inside = roofs.some((r) => isUnder(floor, r));
  // An aerial pan whose look point runs along a roof's edge would flip the rig every few frames: within
  // AERIAL_HYSTERESIS_MM of an edge the rig keeps what it had (`prev`, the live camera's last answer).
  if (prev !== undefined && (inside ? 1 : 0) !== prev && roofs.some((r) => nearOutline(floor, r.outline, AERIAL_HYSTERESIS_MM))) return prev;
  return inside ? 1 : 0;
}

/** How far (mm, on the floor) an aerial look point must pass a roof's edge before the rig follows it. */
export const AERIAL_HYSTERESIS_MM = 600;

function nearOutline(p: { x: number; y: number }, outline: { x: number; y: number }[], within: number): boolean {
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i];
    const b = outline[(i + 1) % outline.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
    if (Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t)) < within) return true;
  }
  return false;
}

/** One frame's step of the fade toward `target`, `dtS` seconds after the last. */
export function fadeStep(t: number, target: number, dtS: number): number {
  const step = Math.max(0, dtS) / INDOOR_FADE_S;
  if (t < target) return Math.min(target, t + step);
  if (t > target) return Math.max(target, t - step);
  return t;
}

/** What the rig is at `t` (0 = the sky's light, 1 = the house light). */
export interface RigBlend {
  /** The directional light. */
  elevationDeg: number;
  colour: string;
  intensity: number;
  /** The sky's hemisphere fill. (The interior's warm fill stays as it always was: mounted on a roofed
   *  plan, at its mood's strength.) */
  skyHemisphere: number;
  /** The environment: the sky's PMREM outdoors (when the mood has one), the studio box otherwise. The
   *  swap is made at the middle of the fade, where the two strengths meet. */
  useSky: boolean;
  environmentIntensity: number;
  /** Whether the ceilings cast: outdoors they do (the sun never shines into a hall), under a roof they
   *  must not (the house light comes from above them). */
  ceilingsCast: boolean;
}

export function blendRig(rig: Rig, t: number): RigBlend {
  const k = Math.max(0, Math.min(1, t));
  const indoors = k >= 0.5;
  const useSky = !indoors && rig.skyEnvironment !== null;
  return {
    elevationDeg: lerp(rig.sun.elevationDeg, rig.house.elevationDeg, k),
    colour: mixHex(rig.sun.colour, rig.house.colour, k),
    intensity: lerp(rig.sun.intensity, rig.house.intensity, k),
    skyHemisphere: rig.hemisphere * lerp(1, rig.house.skyShare, k),
    useSky,
    environmentIntensity: useSky ? (rig.skyEnvironment ?? rig.environment) : rig.environment,
    ceilingsCast: !indoors,
  };
}

/** The unit direction TOWARD the directional light on the plan (z up), standing off the plan's
 *  south-west corner (plan −x, +y) `elevationDeg` up — where the sun has always stood. */
export function toLightPlan(elevationDeg: number): Vec3 {
  const el = (elevationDeg * Math.PI) / 180;
  const flat = Math.cos(el) / Math.SQRT2;
  return { x: -flat, y: flat, z: Math.sin(el) };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Two `#rrggbb` colours mixed `t` of the way from `a` to `b`. */
export function mixHex(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  let out = 0;
  for (const shift of [16, 8, 0]) {
    const ca = (pa >> shift) & 255;
    const cb = (pb >> shift) & 255;
    out |= Math.round(lerp(ca, cb, t)) << shift;
  }
  return `#${out.toString(16).padStart(6, "0")}`;
}

// What this device can afford (spec §8, plan D4; EVE-227): one of three profiles.
//   MODEST  a phone or a tablet — a touch screen, or fewer than six cores: no shadow map, a pixel ratio
//           capped at 1.25, no real point lights (the emitters' halos alone), LOD thresholds halved, the
//           fog brought nearer, a phone's share of flowers.
//   LIGHT   a computer whose graphics are inside the processor (./gpu.ts reads the card's name): the same
//           room and the same light, with fewer pixels, a drawn flower area's petals given up nearer, and
//           the shadow map drawn when the picture changes and not on every frame of a turn. Laid
//           tables, chairs and flowers keep the full distances: a hall opens 15 m from its tables.
//   CAPABLE everything else: shadows, 1.5, eight lights and the full distances.
// Read once by the screen that mounts the viewer. No three here — plain DOM.
//
// LIGHT DIFFERS FROM CAPABLE ONLY IN WHAT COMPILES NOTHING. Whether there is a shadow map and how many
// lights there are is part of every program, so changing either while a room is open compiles it all
// again (seconds of freeze) — and the export draws the viewer's own lights and bodies, so a room without
// them would be exported without them. Pixels, distances and WHEN the map is drawn are free to change:
// that is what lets a slow machine step down in the middle (`easedProfile`), and what keeps a picture or
// a video from a light machine the same as from a strong one.
//
// EIGHT lights, not sixteen (2026-10-27): three unrolls every point light into every lit shader, and on
// Windows (ANGLE → D3D11) a cold compile of plan A's 45 programs with sixteen froze the page for
// 7.6 s; each light is also paid per pixel. Eight nearest, lamps first, light a table's candles.
import { gpuClass, gpuName } from "./gpu";

export interface DeviceProfile {
  shadows: boolean;
  /** The shadow map is drawn again only when something other than the camera changed (scene-lights.tsx). */
  stillShadows: boolean;
  /** Cap on the pixel ratio. Under 1 the room is drawn smaller than the screen and stretched. */
  maxDpr: number;
  /** How many emitters get a REAL point light in the evening and at night (the nearest to the
   *  camera, chandeliers and lamps first). 0 = halos only. */
  pointLights: number;
  /** Multiplies every LOD distance: 0.5 halves them, so a phone drops detail twice as near. */
  lodScale: number;
  /** Multiplies a drawn flower area's distance again: its petals are the one thing whose number has no end. */
  areaScale: number;
  /** Multiplies where the fog starts and ends: under 1 it closes in and hides the far venue. */
  fogScale: number;
  touch: boolean;
  /** Whether a product's own room may draw see-through glass as PHYSICAL glass (scene-materials.ts,
   *  DECIDE 3b): its transmission pass draws every opaque thing a second time (+60 % a frame on an RTX
   *  3060), so a phone or a small machine keeps the translucent sheet (PR #96 review). */
  transmission: boolean;
  /** The room is BUILT with a phone's share of the heavy things (SceneInput.phone). Not a light computer's:
   *  what was not built could not be exported. */
  phone: boolean;
  /** Its real frames are timed, and it steps down once if they stay slow (`slowWatch`). */
  watch: boolean;
}

export const CAPABLE: DeviceProfile = { shadows: true, stillShadows: false, maxDpr: 1.5, pointLights: 8, lodScale: 1, areaScale: 1, fogScale: 1, touch: false, transmission: true, phone: false, watch: false };
export const LIGHT: DeviceProfile = { ...CAPABLE, stillShadows: true, maxDpr: 1, areaScale: 0.5, watch: true };
export const MODEST: DeviceProfile = { shadows: false, stillShadows: false, maxDpr: 1.25, pointLights: 0, lodScale: 0.5, areaScale: 1, fogScale: 0.6, touch: true, transmission: false, phone: true, watch: false };

/** Whether this machine is given a phone's share of the heavy things (SceneInput.phone). */
export const isModest = (d: Partial<DeviceProfile> | undefined): boolean => d?.phone ?? false;

export interface Decision {
  profile: DeviceProfile;
  /** For the console: which profile, and what decided it. */
  tier: "full" | "light" | "phone";
  why: string;
}

/** The decision, from the facts alone. `renderer`: ./gpu.ts gpuName(), asked for only when it matters. */
export function decide(facts: { touch: boolean; cores: number; renderer: () => string | null; force?: string | null }): Decision {
  const { touch, cores, force } = facts;
  if (force === "full") return { tier: "full", why: "forced", profile: { ...CAPABLE, touch } };
  if (force === "light") return { tier: "light", why: "forced", profile: { ...LIGHT, touch, watch: false } };
  // Phones first, and as they always were: their graphics' name is never asked for.
  if (touch || cores < 6) return { tier: "phone", why: touch ? "touch" : `${cores} cores`, profile: { ...MODEST, touch } };
  const gpu = gpuClass(facts.renderer());
  switch (gpu) {
    // A card of its own: today's picture exactly, and nobody times it.
    case "discrete":
      return { tier: "full", why: gpu, profile: { ...CAPABLE, touch } };
    // Inside the processor, sharing its memory: pixels and vertices are what it runs out of. Intel's Arc
    // in a Core Ultra too — twice an Iris Xe, and usually behind a 2.8K screen that asks for more than
    // twice the pixels. A light picture on a machine that could do more costs little; a full one on a
    // machine that cannot is seconds of stutter before the watch steps in.
    case "integrated":
    case "software":
      return { tier: "light", why: gpu, profile: { ...LIGHT, touch } };
    // An M-series Mac is integrated by name only: the weakest of them draws like a small card, with
    // memory to spare. Full, and watched — a big hall on a fanless one may still be too much.
    case "apple":
    // A card of its own no faster than the graphics inside a processor: it has its own memory, so the same.
    case "weak":
    // A hidden or unheard-of name says nothing of the machine: it keeps what it had until its own frames
    // say otherwise. Lowering every privacy-minded Mac and strong PC would be the worse guess.
    case "unknown":
      return { tier: "full", why: gpu, profile: { ...CAPABLE, touch, watch: true } };
  }
}

// --- the safety net ---------------------------------------------------------------------------------

/** One step down from where a watched machine started. Nothing in it compiles a program. It gives up
 *  pixels and a flower area's petals, never `lodScale`: at any less of it the place settings the designer
 *  laid are gone from an ordinary hall's opening view.
 *  The pixels come down from the ratio IN USE, the cap or the screen's own where that is less: at 100 %
 *  scaling a cap of 1.5 draws at 1, and a step to 1 would change nothing (EVE-228); from 110 % it would change next to nothing. */
export function easedProfile(p: DeviceProfile, screenRatio = Infinity): DeviceProfile {
  return { ...p, stillShadows: true, maxDpr: Math.min(p.maxDpr, screenRatio) >= 1.25 ? 1 : 0.75, areaScale: p.areaScale * 0.5, watch: false };
}

/** A frame slower than this (under 22 a second) is slow. Over a browser's own 30-a-second battery saver. */
export const SLOW_MS = 45;
/** Moving time judged at once, and how many such stretches in a row must be slow. */
export const SLOW_STRETCH_MS = 2000;
export const SLOW_STRETCHES = 2;
/** Longer than this is a stall (a tab put away, a compile), not a frame. */
const STALL_MS = 2000;

/** Told the time of each frame drawn while the camera moves; true once, when the machine has been slow
 *  for a while. The AVERAGE of a stretch, its longest frame left out: a machine that draws two quick frames
 *  and stops for the third is as slow as one that is late every time, and one hitch is not a slow machine. */
export function slowWatch(): (ms: number) => boolean {
  let stretch: number[] = [];
  let sum = 0;
  let slow = 0;
  let done = false;
  return (ms) => {
    if (done || !(ms > 0) || ms > STALL_MS) return false;
    stretch.push(ms);
    sum += ms;
    if (sum < SLOW_STRETCH_MS) return false;
    const longest = Math.max(...stretch);
    const average = stretch.length > 1 ? (sum - longest) / (stretch.length - 1) : longest;
    slow = average > SLOW_MS ? slow + 1 : 0;
    stretch = [];
    sum = 0;
    done = slow >= SLOW_STRETCHES;
    return done;
  };
}

/** Whether this page has stepped down: every viewer opened after it starts there. Never back up, and
 *  forgotten with the page. */
let eased = false;
export const hasSteppedDown = (): boolean => eased;
/** What a viewer draws by: its own profile, a step down from it once the page has taken one. Only a watched
 *  one steps: a profile already eased (detectDevice, after the step), or set by hand, stays as it is. */
export const shownProfile = (own: DeviceProfile, stepped: boolean): DeviceProfile => (stepped && own.watch ? easedProfile(own, screenRatio()) : own);
/** The screen's own pixel ratio: 1 at 100 % scaling. */
const screenRatio = (): number => (typeof window === "undefined" ? undefined : window.devicePixelRatio) || Infinity;
export function stepDown(): void {
  eased = true;
  // For support, not for the client: nothing is shown on the page.
  console.info("[3D] frames stayed slow: stepped down once (fewer pixels, a flower area's petals nearer)");
}

// --- this machine ------------------------------------------------------------------------------------

let told = false;

/** `?gpu=light` or `?gpu=full` on the page's address: the profile by hand, to compare the two on one
 *  machine. */
function forced(): string | null {
  try {
    return new URLSearchParams(window.location.search).get("gpu");
  } catch {
    return null;
  }
}

export function detectDevice(): DeviceProfile {
  if (typeof window === "undefined" || typeof navigator === "undefined") return CAPABLE;
  let touch = false;
  try {
    touch = navigator.maxTouchPoints > 0 || window.matchMedia?.("(pointer: coarse)")?.matches === true;
  } catch {
    touch = false;
  }
  let renderer: string | null = null;
  const { profile, tier, why } = decide({ touch, cores: navigator.hardwareConcurrency ?? 8, renderer: () => (renderer = gpuName()), force: forced() });
  if (!told) {
    told = true;
    console.info(`[3D] profile: ${tier} (${why})${renderer ? ` · ${renderer}` : ""}`);
  }
  return shownProfile(profile, eased);
}

/** A caller's partial profile (an older screen passes shadows and dpr alone) filled from CAPABLE. */
export function resolveDevice(device: Partial<DeviceProfile> | undefined): DeviceProfile {
  return { ...CAPABLE, ...device };
}

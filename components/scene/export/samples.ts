// The export's samples, the arithmetic half (round 3 of the 3D realism plan, EVE-112): which small
// changes each of a still's many draws makes, how a video frame's draws spread over its time, how the
// one directional light stands in for the sky on the draws that darken corners, where the shadow map
// is fitted, and the tone curve the average is taken under. Plain — no three, no React — so
// `npm run check:export-samples` holds it under Node; the accumulator (accumulate.ts) and the export
// renderer only read it.
//
// THE IDEA. A still is drawn `STILL_SAMPLES` times and averaged. Between draws only uniforms change:
//   - the camera moves by less than a pixel (`jitter`) — smooth edges;
//   - the sun (or the hall's house light) moves inside a small disc (`disc`) — soft shadow edges;
//   - on half the draws (`sky`) the ONE directional light comes from across the sky instead, in the
//     sky's colour, while the unshadowed fills are dimmed on every draw by the same share (`AO`). Where
//     the sky is hidden — a corner, the floor under a table, between chairs — fewer of those draws
//     reach, so it darkens as it does in a photograph. That is the still's ambient occlusion, with no
//     new pass and no new program in the live view.
// A video frame in "final" quality is a few draws spread across the frame's time (`MOTION_SAMPLES`,
// `SHUTTER`): smooth edges, and motion blur on a moving camera. Video gets no sky draws.

export type Vec2 = readonly [number, number];
/** World metres, y up (three's frame). */
export type Dir3 = readonly [number, number, number];

export interface Sample {
  /** The camera's shift, in pixels, each in [-0.5, 0.5). */
  jitter: Vec2;
  /** Where in the light's disc this draw puts it: a point in the unit disc (scaled by the disc's radius). */
  disc: Vec2;
  /** Null: the sun (or the house light). Otherwise the sky direction this draw lights from (unit, up). */
  sky: Dir3 | null;
  /** A video frame's draws: the share of the frame's time, in [0, SHUTTER). A still's: 0. */
  time: number;
}

/** A still's draws. 64 on the RTX 3060 at 1080×1920 is about 0.4 s (6–7 ms a draw: a shadow pass and
 *  the room). Half of them light from the sky. */
export const STILL_SAMPLES = 64;
/** The share of a still's draws that light from the sky. */
export const SKY_SHARE = 0.5;
/** A "final" video frame's draws. */
export const MOTION_SAMPLES = 6;
/** The share of a frame's time the shutter is open (a film camera's 180° shutter). */
export const SHUTTER = 0.5;
/** No sky draw comes from lower than this: a light raking along the floor from the horizon draws a
 *  long hard shadow, not an occlusion. */
export const SKY_MIN_ELEVATION_DEG = 15;

/** How strong the still's occlusion is: the share of the fills' light the sky draws carry instead.
 *  Under a roof the house lights and the walls make the room's light mostly ambient; outdoors the sun
 *  dominates and the sky's share matters less. */
export const AO = { indoor: 0.6, outdoor: 0.45 } as const;

/** The light's disc, as an angle (radians) from its centre: the sun (and the moon) a little wider than
 *  it is, for the shadow map's sake; a hall's house light is a ceiling full of fittings. */
export const DISC_RAD = { sun: (1.6 * Math.PI) / 180, house: (7 * Math.PI) / 180 } as const;

/** The radical inverse in `base` (Halton): a sequence that fills [0, 1) evenly. */
export function halton(index: number, base: number): number {
  let f = 1;
  let r = 0;
  let i = index;
  while (i > 0) {
    f /= base;
    r += f * (i % base);
    i = Math.floor(i / base);
  }
  return r;
}

/** A point in the unit square to the unit disc, area kept (Shirley–Chiu's concentric map). */
export function toDisc(u: number, v: number): Vec2 {
  const a = 2 * u - 1;
  const b = 2 * v - 1;
  if (a === 0 && b === 0) return [0, 0];
  let r: number;
  let phi: number;
  if (Math.abs(a) > Math.abs(b)) {
    r = a;
    phi = (Math.PI / 4) * (b / a);
  } else {
    r = b;
    phi = Math.PI / 2 - (Math.PI / 4) * (a / b);
  }
  return [r * Math.cos(phi), r * Math.sin(phi)];
}

/** `count` sky directions spread over the dome by a golden-angle spiral, cosine-weighted (more from
 *  overhead, as a sky lights a floor), none under `SKY_MIN_ELEVATION_DEG`. */
export function skyDirections(count: number): Dir3[] {
  const out: Dir3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  // Cosine-weighted: sin²θ (θ from the zenith) is uniform; it stops at the lowest elevation allowed.
  const maxSin2 = Math.cos((SKY_MIN_ELEVATION_DEG * Math.PI) / 180) ** 2;
  for (let i = 0; i < count; i++) {
    const s2 = ((i + 0.5) / count) * maxSin2;
    const sinT = Math.sqrt(s2);
    const cosT = Math.sqrt(1 - s2);
    const phi = i * golden;
    out.push([sinT * Math.cos(phi), cosT, sinT * Math.sin(phi)]);
  }
  return out;
}

/** A still's draws: every one jittered and on the light's disc, every other one from the sky. The same
 *  every time, so a still is reproducible. */
export function stillSamples(count = STILL_SAMPLES, skyShare = SKY_SHARE): Sample[] {
  const skyCount = Math.round(count * skyShare);
  const sky = skyDirections(skyCount);
  const out: Sample[] = [];
  let k = 0;
  for (let i = 0; i < count; i++) {
    // The sky's draws interleaved with the sun's, so a still cut short is still balanced.
    const isSky = skyCount > 0 && Math.floor(((i + 1) * skyCount) / count) > Math.floor((i * skyCount) / count);
    out.push({
      jitter: [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5],
      disc: toDisc(halton(i + 1, 5), halton(i + 1, 7)),
      sky: isSky ? sky[k++] : null,
      time: 0,
    });
  }
  return out;
}

/** A "final" video frame's draws: jittered, on the light's disc, spread evenly across the open shutter. */
export function motionSamples(count = MOTION_SAMPLES): Sample[] {
  return Array.from({ length: count }, (_, i) => ({
    jitter: [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5] as Vec2,
    disc: toDisc(halton(i + 1, 5), halton(i + 1, 7)),
    sky: null,
    time: ((i + 0.5) / count) * SHUTTER,
  }));
}

/** The lights of one draw, as multiples of the rig's own. Over a still the average comes back to the
 *  rig: the sun's draws carry the sun at 1/(1−share) so its average is the sun; the hemisphere fills
 *  are dimmed by `ao` on every draw; the sky's draws carry what was taken from the fills, as a
 *  directional light whose cosine-weighted average over the dome lights an upward face as the fills
 *  did (three lights a face by a hemisphere's intensity and by a directional light's intensity × its
 *  cosine through the same Lambert term).
 *
 *  `ambient` is the fills' summed intensity. The environment is NOT dimmed: it is also every
 *  reflection in glass, metal and polished tile, and the sky's draws could not give that back. */
export function drawWeights(
  kind: "sun" | "sky",
  opts: { ao: number; skyShare: number; ambient: number },
): { sun: number; sky: number; fills: number } {
  const { ao, skyShare, ambient } = opts;
  const fills = 1 - ao;
  if (skyShare <= 0 || skyShare >= 1) return { sun: 1, sky: 0, fills: 1 };
  if (kind === "sun") return { sun: 1 / (1 - skyShare), sky: 0, fills };
  // A cosine-weighted direction lights an upward face by 2/3 of its intensity on average.
  return { sun: 0, sky: (ao * ambient * 1.5) / skyShare, fills };
}

/** How much a still's average differs from a single draw where nothing is hidden — 0 by construction;
 *  `check:export-samples` reads it over the real directions. */
export function upwardBalance(samples: Sample[], opts: { ao: number; skyShare: number; ambient: number; sun: number }): number {
  let sum = 0;
  for (const s of samples) {
    const w = drawWeights(s.sky ? "sky" : "sun", opts);
    // An upward face, nothing in the way: the sun at its own cosine (1 here), the sky's at its y, the
    // fills as an ambient of `ambient`.
    sum += w.sun * opts.sun + (s.sky ? w.sky * s.sky[1] : 0) + w.fills * opts.ambient;
  }
  return sum / samples.length - (opts.sun + opts.ambient);
}

// --- the shadow map fitted to the picture --------------------------------------------------------

export interface Box3 {
  min: Dir3;
  max: Dir3;
}

/** The box of `points`, cut to `room`; the room itself when they miss it (a camera outside looking
 *  away). What the picture sees, within what casts or takes a shadow. */
export function seenBox(points: readonly Dir3[], room: Box3): Box3 {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const p of points)
    for (let a = 0; a < 3; a++) {
      min[a] = Math.min(min[a], p[a]);
      max[a] = Math.max(max[a], p[a]);
    }
  const lo = [0, 1, 2].map((a) => Math.max(min[a], room.min[a]));
  const hi = [0, 1, 2].map((a) => Math.min(max[a], room.max[a]));
  if (lo.some((v, a) => !(v < hi[a]))) return room;
  return { min: lo as unknown as Dir3, max: hi as unknown as Dir3 };
}

export const corners = (b: Box3): Dir3[] => {
  const out: Dir3[] = [];
  for (const x of [b.min[0], b.max[0]]) for (const y of [b.min[1], b.max[1]]) for (const z of [b.min[2], b.max[2]]) out.push([x, y, z]);
  return out;
};

/** An orthographic shadow camera's bounds from points already in the light's view space (looking down
 *  −z): the picture's box gives the sides, the whole room the depth — a caster between the light and
 *  the picture still casts into it. A metre's margin on each side. */
export function shadowBounds(seen: readonly Dir3[], room: readonly Dir3[]): { left: number; right: number; bottom: number; top: number; near: number; far: number } {
  const M = 1;
  let left = Infinity;
  let right = -Infinity;
  let bottom = Infinity;
  let top = -Infinity;
  for (const [x, y] of seen) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    bottom = Math.min(bottom, y);
    top = Math.max(top, y);
  }
  let near = Infinity;
  let far = -Infinity;
  for (const [, , z] of room) {
    near = Math.min(near, -z);
    far = Math.max(far, -z);
  }
  return { left: left - M, right: right + M, bottom: bottom - M, top: top + M, near: Math.max(0.05, near - M), far: far + M };
}

// --- the tone curve ------------------------------------------------------------------------------
// Each draw goes to the export canvas exactly as a live frame does (three's Neutral tone mapping, sRGB
// out), so the sky, the halos and the colours are the live view's. The average is taken in the light
// BEFORE the curve's highlight compression: a sun draw carries the sun at twice its strength and a sky
// draw none, and averaged after the compression a sunlit cloth would come out darker. So the
// accumulator reads each draw back through `expand`, averages, and writes the average back through
// `compress`.
//
// The pair is Neutral's peak compression — the brightest channel compressed, the colour scaled with
// it, the hue kept — without its offset and desaturation. Not Neutral's exact inverse: a halo, the
// sun's disc and the sky are drawn with no tone mapping at all, and their bright saturated colours are
// none Neutral could output; its exact inverse sent them to negative light and they came back as white
// blots (seen headless, 2026-12-10). Compressing each channel on its own instead pulled a sunlit
// cloth's lower channels apart (a third too dark). This pair takes every displayed colour out and back
// unchanged, and averages a lit surface's highlights as light. The GLSL in accumulate.ts is this, line
// for line.

const START = 0.8 - 0.04;
const D = 1 - START;
/** The brightest light `expand` returns: an 8-bit white is "very bright", not infinite. */
export const MAX_LIGHT = 16;

/** Neutral's highlight compression of one value: light → displayed (linear), below 1. */
export const compressPeak = (v: number) => (v < START ? v : 1 - (D * D) / (v + D - START));
/** Its inverse: displayed (linear) → light, at most MAX_LIGHT. */
export const expandPeak = (o: number) => (o < START ? o : Math.min(MAX_LIGHT, (D * D) / Math.max(1 - o, 1e-6) - D + START));

/** Light → displayed: the colour scaled so its brightest channel is compressed. */
export function compress(c: readonly number[]): number[] {
  const peak = Math.max(c[0], c[1], c[2]);
  if (!(peak >= START)) return [...c];
  const k = compressPeak(peak) / peak;
  return c.map((v) => v * k);
}

/** Displayed → light: the inverse of `compress`. */
export function expand(o: readonly number[]): number[] {
  const peak = Math.max(o[0], o[1], o[2]);
  if (!(peak >= START)) return [...o];
  const k = expandPeak(peak) / peak;
  return o.map((v) => v * k);
}

/** three's NeutralToneMapping (r186, tonemapping_pars_fragment), exposure already applied — what the
 *  canvas holds; the check measures the per-channel pair against it. */
export function neutral(c: readonly number[]): number[] {
  let [r, g, b] = c;
  const x = Math.min(r, g, b);
  const offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  r -= offset;
  g -= offset;
  b -= offset;
  const peak = Math.max(r, g, b);
  if (peak < START) return [r, g, b];
  const newPeak = 1 - (D * D) / (peak + D - START);
  const k = newPeak / peak;
  r *= k;
  g *= k;
  b *= k;
  const t = 1 - 1 / (0.15 * (peak - newPeak) + 1);
  return [r + (newPeak - r) * t, g + (newPeak - g) * t, b + (newPeak - b) * t];
}

export const srgbToLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const linearToSrgb = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

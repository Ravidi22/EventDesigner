// npm run check:export-samples — the self-check of ./samples.ts: a still's draws, a video frame's
// draws, the sky's directions and weights, the shadow fit and the tone curve's inverse.
import {
  AO,
  MOTION_SAMPLES,
  SHUTTER,
  SKY_MIN_ELEVATION_DEG,
  SKY_SHARE,
  STILL_SAMPLES,
  corners,
  drawWeights,
  halton,
  compress,
  compressPeak,
  expand,
  expandPeak,
  linearToSrgb,
  MAX_LIGHT,
  motionSamples,
  neutral,
  seenBox,
  shadowBounds,
  skyDirections,
  srgbToLinear,
  stillSamples,
  toDisc,
  upwardBalance,
} from "./samples";

const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    console.error("FAIL", msg);
    process.exit(1);
  }
};
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;

// --- Halton and the disc -----------------------------------------------------------------------
assert(halton(1, 2) === 0.5 && halton(2, 2) === 0.25 && halton(3, 2) === 0.75, "Halton base 2");
assert(near(halton(1, 3), 1 / 3) && near(halton(2, 3), 2 / 3) && near(halton(3, 3), 1 / 9), "Halton base 3");
for (let i = 0; i < 200; i++) {
  const [x, y] = toDisc(halton(i + 1, 5), halton(i + 1, 7));
  assert(x * x + y * y <= 1 + 1e-9, "the disc map stays in the unit disc");
}
assert(near(toDisc(1, 0.5)[0], 1) && near(toDisc(0.5, 0.5)[0], 0), "the disc map's edge and centre");

// --- a still's draws ---------------------------------------------------------------------------
const still = stillSamples();
assert(still.length === STILL_SAMPLES, "a still is STILL_SAMPLES draws");
const skyDraws = still.filter((s) => s.sky);
assert(skyDraws.length === Math.round(STILL_SAMPLES * SKY_SHARE), "half a still's draws light from the sky");
for (let n = 8; n <= STILL_SAMPLES; n += 8) {
  const k = still.slice(0, n).filter((s) => s.sky).length;
  assert(Math.abs(k - n * SKY_SHARE) <= 1, `the sky's draws are interleaved — ${k} of the first ${n}`);
}
let jx = 0;
let jy = 0;
for (const s of still) {
  assert(s.jitter[0] >= -0.5 && s.jitter[0] < 0.5 && s.jitter[1] >= -0.5 && s.jitter[1] < 0.5, "a jitter is under half a pixel");
  assert(s.time === 0, "a still has no time");
  jx += s.jitter[0];
  jy += s.jitter[1];
}
assert(Math.abs(jx / still.length) < 0.02 && Math.abs(jy / still.length) < 0.02, "the jitter is centred on the pixel (the picture does not shift)");
assert(JSON.stringify(stillSamples()) === JSON.stringify(still), "a still's draws are the same every time");

// --- the sky's directions ----------------------------------------------------------------------
const dirs = skyDirections(32);
const minY = Math.sin((SKY_MIN_ELEVATION_DEG * Math.PI) / 180);
let meanY = 0;
let mx = 0;
let mz = 0;
for (const d of dirs) {
  assert(near(Math.hypot(d[0], d[1], d[2]), 1), "a sky direction is a unit vector");
  assert(d[1] >= minY - 1e-9, `no sky direction under ${SKY_MIN_ELEVATION_DEG}°`);
  meanY += d[1] / dirs.length;
  mx += d[0] / dirs.length;
  mz += d[2] / dirs.length;
}
// Cosine-weighted down to 15°: the mean of cos θ is (1 − cos³θmax)/(1.5·(1 − cos²θmax))… ≈ 0.69.
assert(meanY > 0.62 && meanY < 0.76, `the directions are cosine-weighted (mean height ${meanY.toFixed(3)})`);
assert(Math.hypot(mx, mz) < 0.08, "the directions come from all round the sky");

// --- the weights bring the average back to the rig ---------------------------------------------
for (const ao of [AO.indoor, AO.outdoor]) {
  const opts = { ao, skyShare: SKY_SHARE, ambient: 1.3, sun: 2.2 };
  const off = upwardBalance(still, opts);
  // The sky's directions are a finite spiral, not the integral: within 5% of the fills.
  assert(Math.abs(off) < 0.05 * opts.ambient, `an open upward face keeps its light (ao ${ao}: off by ${off.toFixed(3)})`);
  const sun = drawWeights("sun", opts);
  assert(near(sun.sun * (1 - SKY_SHARE), 1) && sun.sky === 0 && near(sun.fills, 1 - ao), "a sun draw: the sun at 1/(1−share), the fills dimmed");
  const sky = drawWeights("sky", opts);
  assert(sky.sun === 0 && sky.sky > 0 && near(sky.fills, 1 - ao), "a sky draw: no sun, the sky, the fills dimmed");
}
assert(JSON.stringify(drawWeights("sky", { ao: 0.5, skyShare: 0, ambient: 1 })) === JSON.stringify({ sun: 1, sky: 0, fills: 1 }), "no sky share: the rig as it is");

// --- a video frame's draws ---------------------------------------------------------------------
const motion = motionSamples();
assert(motion.length === MOTION_SAMPLES, "a final frame is MOTION_SAMPLES draws");
assert(motion.every((s) => s.sky === null), "video has no sky draws");
assert(motion.every((s, i) => s.time >= 0 && s.time < SHUTTER && (i === 0 || s.time > motion[i - 1].time)), "the draws spread across the open shutter, in order");

// --- the shadow fit ----------------------------------------------------------------------------
{
  const room = { min: [0, 0, 0] as const, max: [90, 8, 40] as const };
  const close = seenBox(
    [
      [10, 0, 10],
      [14, 3, 16],
    ],
    room,
  );
  assert(close.min[0] === 10 && close.max[0] === 14 && close.max[2] === 16, "a close picture's box is what it sees");
  const wide = seenBox(
    [
      [-50, -5, -50],
      [200, 30, 200],
    ],
    room,
  );
  assert(JSON.stringify(wide) === JSON.stringify({ min: [0, 0, 0], max: [90, 8, 40] }), "a picture past the room is cut to the room");
  assert(seenBox([[200, 0, 200], [300, 1, 300]], room) === room, "a picture that misses the room fits the room");
  assert(corners(room).length === 8, "a box has eight corners");
  // Straight down (the light's view looks along −y, so view z = world y): the sides from the picture,
  // the depth from the room.
  const toView = (p: readonly number[]) => [p[0], -p[2], p[1] - 100] as const;
  const b = shadowBounds(corners(close).map(toView), corners(room).map(toView));
  assert(b.left === 9 && b.right === 15 && b.bottom === -17 && b.top === -9, "the sides are the picture's, a metre out");
  assert(near(b.near, 91) && near(b.far, 101), "the depth is the whole room's, a metre out");
}

// --- the tone curve and its inverse ------------------------------------------------------------
for (let v = 0; v <= 12; v += 0.05) assert(near(expandPeak(compressPeak(v)), v, 1e-6 * Math.max(1, v * v)), `expand undoes compress at ${v.toFixed(2)}`);
assert(expandPeak(1) === MAX_LIGHT && expandPeak(0.9999999) <= MAX_LIGHT, "a displayed white is MAX_LIGHT, never infinite");
// Every colour a canvas can hold — a halo's saturated orange, the sun's disc, a dark wall — comes back
// out of one draw through the accumulator as it went in (the exact Neutral inverse made them white).
for (let r = 0; r < 256; r += 15)
  for (let g = 0; g < 256; g += 15)
    for (let b = 0; b < 256; b += 15) {
      const o = [r, g, b].map((v) => v / 255);
      const light = expand(o.map(srgbToLinear));
      assert(light.every((v) => v >= 0), `${r},${g},${b} is never negative light`);
      const again = compress(light).map(linearToSrgb);
      assert(again.every((v, i) => Math.abs(v - o[i]) < 0.5 / 255), `${r},${g},${b} comes back unchanged (got ${again.map((v) => (v * 255).toFixed(1)).join(",")})`);
    }
// Averaged under the curve, a sun draw at twice the sun and a dark sky draw come back to the sun's own
// brightness, near enough — averaged after the curve, a sunlit cloth would come out darker.
for (const sunlit of [
  [0.9, 0.85, 0.8],
  [0.7, 0.55, 0.4],
  [1.2, 1.1, 0.9],
]) {
  const twice = neutral(sunlit.map((v) => 2 * v));
  const none = neutral([0, 0, 0]);
  const truth = neutral(sunlit);
  const ex = [expand(twice), expand(none)];
  const under = compress(ex[0].map((v, i) => (v + ex[1][i]) / 2));
  const after = twice.map((v, i) => (v + none[i]) / 2);
  const errUnder = Math.max(...under.map((v, i) => Math.abs(v - truth[i])));
  const errAfter = Math.max(...after.map((v, i) => Math.abs(v - truth[i])));
  // Not exact: the pair skips Neutral's offset and desaturation (a saturated warm colour is ~0.04 off).
  assert(errUnder < 0.05, `averaged under the curve the light is near right at ${sunlit.join(",")} (off by ${errUnder.toFixed(3)})`);
  assert(errUnder < errAfter / 2, `and much nearer than averaged after it (${errUnder.toFixed(3)} vs ${errAfter.toFixed(3)})`);
}
assert(near(linearToSrgb(srgbToLinear(0.5)), 0.5) && near(srgbToLinear(1), 1), "the sRGB pair");

console.log("export samples: ok");

// npm run check:export-run — the self-check of ./export-run.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { Bounds } from "@/lib/studio/geometry";
import { fitFov } from "@/components/scene/camera-rules";
import { DEFAULT_EXPORT, MAX_VIDEO_MS, type ExportSetup } from "./export-setup";
import {
  PROGRESS_EVERY_MS,
  THUMB_EVERY,
  chosenViewpointId,
  frameCount,
  livePose,
  maxFrames,
  picturePoses,
  progressDue,
  thumbSize,
  tooLong,
  withLiveStart,
} from "./export-run";
import { NO_OFFSETS, startPose, type ShotContext, type ShotPose } from "./shots";
import { overview, type Sight } from "./viewpoints";
import { vec3, type Viewpoint } from "./types";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol;

const bounds: Bounds = { minX: -10000, minY: -10000, maxX: 10000, maxY: 10000, widthMm: 20000, heightMm: 20000 };
const OPEN: Sight = { standsAt: () => true, clear: () => true };
const vpA: Viewpoint = { id: "a", name: "A", eye: vec3(0, 0, 1600), look: vec3(1000, 0, 1600) };
const vpB: Viewpoint = { id: "b", name: "B", eye: vec3(0, 4000, 1600), look: vec3(1000, 4000, 1600) };
const ctx: ShotContext = { viewpoints: [vpA, vpB], tour: null, zones: [], bounds, sight: OPEN };
const none: ShotContext = { ...ctx, viewpoints: [] };
const withSetup = (p: Partial<ExportSetup>): ExportSetup => ({ ...DEFAULT_EXPORT, ...p });
const current: ShotPose = { eye: vec3(10, 20, 1500), look: vec3(900, 20, 1400), fovDeg: 55, rollDeg: 0 };

// --- the live pose
{
  const ov = overview(bounds);
  const none0 = livePose(null, ctx);
  assert(same(none0.eye, ov.eye) && same(none0.look, ov.look) && none0.rollDeg === 0, "no live pose is the overview");
  const raw = { eye: vec3(1, 2, 3), look: vec3(4, 5, 6), fovDeg: 50 };
  const wide = livePose(raw, ctx, 16 / 9);
  assert(wide.fovDeg === 50 && wide.rollDeg === 0 && same(wide.eye, raw.eye), "a wide live canvas hands its fov as it is, no roll");
  // Square: a fit under fitFov's ceiling (an upright 0.8 reaches it since EVE-108, and is not recoverable).
  const tall = 1;
  const fitted = fitFov(50, tall);
  assert(fitted > 50, "a portrait canvas widens the fov (the case below means something)");
  assert(near(livePose({ ...raw, fovDeg: fitted }, ctx, tall).fovDeg, 50, 1e-6), "a portrait live fov is un-fitted back to what was composed");
  assert(livePose({ ...raw, fovDeg: fitted }, ctx).fovDeg === fitted, "no aspect, no un-fitting");
}

// --- the cap
assert(maxFrames(30) === 900 && maxFrames(24) === 720, "30 s at 30 and 24 fps");
assert(!tooLong(DEFAULT_EXPORT, ctx), "the default move is under the cap");
{
  const longTour = { ...ctx, tour: { loop: false, stops: [{ viewpointId: "a", dwellMs: 20_000, travelMs: 1000 }, { viewpointId: "b", dwellMs: 20_000, travelMs: 1000 }] } };
  assert(tooLong(withSetup({ shot: { kind: "tour" } }), longTour), "a 41 s tour is past the cap");
  assert(!tooLong(withSetup({ tab: "picture", shot: { kind: "tour" } }), longTour), "…but a picture is never too long");
  assert(MAX_VIDEO_MS === 30_000, "the cap is 30 s");
}

// --- frames
assert(frameCount(withSetup({ fps: 30, shot: { kind: "move", from: { id: "" }, offsets: NO_OFFSETS, durationMs: 5000, ease: "soft" } }), ctx) === 150, "5 s at 30 fps is 150 frames");
assert(frameCount(withSetup({ fps: 24, shot: { kind: "move", from: { id: "" }, offsets: NO_OFFSETS, durationMs: 8000, ease: "soft" } }), ctx) === 192, "8 s at 24 fps is 192 frames");
assert(frameCount(withSetup({ shot: { kind: "tour" } }), ctx) === 0, "no tour, no frames");

// --- which viewpoint, which pictures
assert(chosenViewpointId(withSetup({ what: "one", viewpointId: "b" }), ctx) === "b", "the chosen viewpoint");
assert(chosenViewpointId(withSetup({ what: "one", viewpointId: "gone" }), ctx) === "a", "a deleted choice is the first viewpoint");
assert(chosenViewpointId(withSetup({ what: "one" }), none) === null, "no viewpoints, none chosen");
assert(same(picturePoses(withSetup({ what: "current" }), ctx, current), [current]), "the current view is one picture of the live pose");
assert(same(picturePoses(withSetup({ what: "all" }), ctx, current), [startPose({ id: "a" }, ctx), startPose({ id: "b" }, ctx)]), "every viewpoint, in order");
assert(same(picturePoses(withSetup({ what: "all" }), none, current), [current]), "every viewpoint with none saved is the current view");
assert(same(picturePoses(withSetup({ what: "one", viewpointId: "b" }), ctx, current), [startPose({ id: "b" }, ctx)]), "one viewpoint");
assert(same(picturePoses(withSetup({ what: "one" }), none, current), [current]), "one viewpoint with none saved is the current view");

// --- a start at the live camera follows the camera as it stands now
{
  const old = { eye: vec3(9, 9, 9), look: vec3(8, 8, 8), fovDeg: 40 };
  const saved = withSetup({ shot: { kind: "move", from: { pose: old }, offsets: NO_OFFSETS, durationMs: 5000, ease: "soft" } });
  const now = withLiveStart(saved, current);
  assert(now.shot.kind === "move" && same(now.shot.from, { pose: { eye: current.eye, look: current.look, fovDeg: current.fovDeg } }), "a saved 'current camera' start is the camera now");
  const byId = withSetup({ shot: { kind: "orbit", from: { id: "a" }, around: "room", arcDeg: 90, dir: 1, durationMs: 5000 } });
  assert(withLiveStart(byId, current) === byId, "a viewpoint start is left as it is");
  const tour = withSetup({ shot: { kind: "tour" } });
  assert(withLiveStart(tour, current) === tour, "a tour is left as it is");
}

// --- progress paints about eight times a second, the first and the last always
assert(PROGRESS_EVERY_MS === 125, "eight paints a second");
assert(progressDue(1, 150, 0, null), "the first report is painted");
assert(!progressDue(2, 150, 50, 0), "a report 50 ms later is not");
assert(progressDue(3, 150, 130, 0), "a report 130 ms later is");
assert(progressDue(150, 150, 10, 0), "the last report is always painted");
{
  // 150 frames at 7 ms: about 1 s, so about eight paints and the last.
  let last: number | null = null;
  let paints = 0;
  for (let i = 1; i <= 150; i++) {
    const now = i * 7;
    if (progressDue(i, 150, now, last)) {
      paints++;
      last = now;
    }
  }
  assert(paints >= 8 && paints <= 11, `a fast run paints a handful of times, not 150 (got ${paints})`);
}

// --- the thumbnail
assert(THUMB_EVERY === 10, "the thumbnail is copied every ten frames");
assert(same(thumbSize({ w: 1080, h: 1920 }, { w: 120, h: 160 }, 1), { w: 90, h: 160 }), "a story fits the box by its height");
assert(same(thumbSize({ w: 1920, h: 1080 }, { w: 120, h: 160 }, 2), { w: 240, h: 135 }), "a wide picture by its width, at two device pixels");
assert(same(thumbSize({ w: 1080, h: 1080 }, { w: 120, h: 160 }, 3), { w: 240, h: 240 }), "never past two device pixels");

console.log("check:export-run ok");

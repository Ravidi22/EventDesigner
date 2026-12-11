// npm run check:shadow-fit — the self-check of ./shadow-fit.ts: the box a picture or the live view sees,
// the shadow camera's bounds from it, and how far the live view's fit reaches.
import { PerspectiveCamera, Vector3 } from "three";
import { LIVE_FIT_GAIN, LIVE_REACH_M, LOOK_FALLBACK_M, corners, coversRoom, fitGains, fitPlacement, liveFar, liveSeen, roomBox, seenBox, shadowBounds } from "./shadow-fit";

let failed = 0;
const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    failed++;
    console.error("FAIL", msg);
  } else console.log("ok  ", msg);
};
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;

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

// --- how far the live fit reaches -------------------------------------------------------------
assert(near(liveFar(1.6, -0.32, 200), 5 + LIVE_REACH_M), "eye height over the view's drop: it looks 5 m ahead, and the fit reaches LIVE_REACH_M past that");
assert(near(liveFar(1.6, 0, 200), LOOK_FALLBACK_M + LIVE_REACH_M), "a level gaze looks LOOK_FALLBACK_M ahead");
assert(near(liveFar(1.6, 0.2, 200), LOOK_FALLBACK_M + LIVE_REACH_M), "looking up never meets the floor either");
assert(near(liveFar(60, -0.6, 70), 70), "never past the room's farthest corner");

// --- what the live view sees ------------------------------------------------------------------
{
  // A 90 m × 40 m plan (plan mm), its world box from the floor to 6 m.
  const room = roomBox({ minX: 0, minY: 0, maxX: 90000, maxY: 40000 }, 6);
  assert(near(room.min[0], -2) && near(room.max[0], 92) && near(room.max[1], 6) && near(room.min[1], -0.5), "the room box is the plan, two metres out, floor to the top");
  assert(roomBox({ minX: 0, minY: 0, maxX: 1000, maxY: 1000 }, 80).max[1] === 30 && roomBox({ minX: 0, minY: 0, maxX: 1000, maxY: 1000 }, 0).max[1] === 3, "the top is held between 3 m and 30 m");
  assert(coversRoom(room, room) && !coversRoom({ min: [0, 0, 0], max: [20, 6, 20] }, room), "a fit over (nearly) the whole room is no fit");

  // A guest at a table: eye height, looking a little down, near one end.
  const cam = new PerspectiveCamera(45, 16 / 9, 0.05, 800);
  cam.position.set(10, 1.6, 10);
  cam.lookAt(18, 0.8, 16);
  cam.updateMatrixWorld();
  const seen = liveSeen(cam, room);
  assert(seen !== null, "an eye-level view near one end gets a fit");
  if (seen) {
    const w = seen.max[0] - seen.min[0];
    const d = seen.max[2] - seen.min[2];
    assert(w < 50 && d < 50, `it covers the near part only (${w.toFixed(1)} × ${d.toFixed(1)} m, not 94 × 44)`);
    assert(seen.min[0] <= 10.1 && seen.max[0] >= 18 && seen.min[2] <= 10.1 && seen.max[2] >= 16, "it holds the eye (to its near plane) and the point it looks at");
    // The shadow map's texel against the plan-wide fit's diagonal (diag / 2 + 1 a side, scene-lights.tsx).
    const side = Math.max(w, d) + 2;
    const wide = 2 * (Math.hypot(90, 40) / 2 + 1);
    const sun = new Vector3(-0.5, 0.7, 0.5).normalize();
    assert(fitGains(fitPlacement(sun, room, seen).bounds, wide), "in the light's own view it is tighter than the plan-wide fit, so it is kept");
    assert(side < wide / 2, `its texel is under half the plan-wide one (${((side / 2048) * 100).toFixed(1)} cm vs ${((wide / 2048) * 100).toFixed(1)} cm)`);
  }

  // From high above the middle, looking straight down at the whole plan: no gain, no fit.
  const over = new PerspectiveCamera(45, 16 / 9, 0.05, 800);
  over.position.set(45, 80, 20.01);
  over.lookAt(45, 0, 20);
  over.updateMatrixWorld();
  assert(liveSeen(over, room) === null, "a view of the whole room keeps the plan-wide fit");
}

// --- a fit that gains nothing is dropped ---------------------------------------------------------
{
  // A 13 m room seen from one corner at the light's slant: the fitted bounds come out as wide as the
  // plan-wide ones (headless 2026-12-11, the preview room: 18 m against 14.8 m).
  const small = roomBox({ minX: 0, minY: 0, maxX: 13000, maxY: 9000 }, 6);
  const wide = 2 * (Math.hypot(13, 9) / 2 + 1);
  const sun = new Vector3(-0.5, 0.7, 0.5).normalize();
  const most = { min: [-1, -0.5, -1] as const, max: [13, 6, 9] as const };
  assert(!fitGains(fitPlacement(sun, small, most).bounds, wide), "most of a small room fits no tighter than the plan: the plan-wide fit stays");
  assert(fitGains({ left: 0, right: LIVE_FIT_GAIN * 10 - 0.01, bottom: 0, top: 1 }, 10) && !fitGains({ left: 0, right: LIVE_FIT_GAIN * 10, bottom: 0, top: 1 }, 10), "the gain is the longer side against LIVE_FIT_GAIN of the plan-wide side");
}

if (failed) {
  console.error(`\n${failed} failed`);
  process.exit(1);
}
console.log("\nshadow-fit: all ok");

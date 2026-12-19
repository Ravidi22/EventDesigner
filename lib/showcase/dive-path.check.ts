// npm run check:dive-path — the self-check of ./dive-path.ts, kept beside it so it never ships in the browser bundle.
import { fitFov, uprightReach } from "@/components/scene/camera-rules";
import { EYE_MM } from "@/lib/scene/types";
import { FILM, LIGHTS_OFF_MOOD, LIGHTS_ON_MOOD, TABLE_TOP_MM, WELCOME_ASPECT, WELCOME_SHOTS, diveAt, planEyeMm, planFrame, type DiveFrame } from "./dive-path";
import { SHOWCASE_BOUNDS, SHOWCASE_CEILING_MM, SHOWCASE_COUNTS } from "./event";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol;

for (const set of ["wide", "tall"] as const) {
  const f = FILM[set],
    n = f.frames;
  const at = (i: number) => diveAt(set, i);
  assert(at(0).phase === 1 && at(n - 1).phase === 4, `${set}: phases run 1→4`);
  for (let i = 1; i < n; i++) {
    const a = at(i - 1),
      b = at(i);
    assert(b.phase >= a.phase, `${set}: phase never goes back at ${i}`);
    assert(b.state.dressed >= a.state.dressed && b.state.wallsMm >= a.state.wallsMm && b.lights >= a.lights, `${set}: the scene only grows at ${i}`);
    const step = Math.hypot(b.pose.eye.x - a.pose.eye.x, b.pose.eye.y - a.pose.eye.y, b.pose.eye.z - a.pose.eye.z);
    assert(step < 1500, `${set}: no jump at ${i} (${step} mm)`);
  }
  for (let i = 0; i < f.phaseStart[2]; i++) {
    const p = at(i).pose;
    assert(p.eye.x === p.look.x && Math.abs(p.eye.y - p.look.y - 1) < 1e-9, `${set}: straight down with the 1 mm nudge at ${i}`);
    assert(at(i).state.wallsMm === 0 && at(i).lights === 0, `${set}: no walls, no lights before the dive at ${i}`);
  }
  assert(at(f.phaseStart[1] - 1).state.dressed === 0 && at(f.phaseStart[2]).state.dressed === 1, `${set}: phase 2 dresses everything`);
  const last = at(n - 1);
  assert(Math.abs(last.pose.eye.z - EYE_MM) < 1 && last.lights === 1 && last.state.wallsMm === SHOWCASE_CEILING_MM, `${set}: ends at eye level, lit, walls up`);
  assert(same(last.hud, SHOWCASE_COUNTS), `${set}: the HUD ends on the true counts`);
  // The plan rectangle is exactly what frame 0's camera sees of the floor. `fovDeg` is the pose's
  // composed fov; the export draws it at fitFov's (renderer.ts aim()), so the check fits it too.
  const p0 = at(0).pose,
    {
      viewBox: [, , w, h],
      rotateDeg,
    } = planFrame(set);
  const half = Math.tan((fitFov(p0.fovDeg, f.w / f.h) * Math.PI) / 360) * p0.eye.z; // vertical half-extent on the floor
  const screenH = rotateDeg === -90 ? w : h;
  assert(near(screenH / 2, half, 1), `${set}: plan rect matches frame 0`);
  assert(rotateDeg === (set === "tall" ? -90 : 0), `${set}: the roll`);

  // --- beyond the brief's shape ---
  // The rect has the frame's shape, and the whole hall is inside it.
  const [x, y] = planFrame(set).viewBox;
  const screenW = rotateDeg === -90 ? h : w;
  assert(near(screenW / screenH, f.w / f.h, 1e-9), `${set}: the plan rect has the frame's aspect`);
  assert(x < SHOWCASE_BOUNDS.minX && y < SHOWCASE_BOUNDS.minY && x + w > SHOWCASE_BOUNDS.maxX && y + h > SHOWCASE_BOUNDS.maxY, `${set}: frame 0 holds the whole hall`);
  for (let i = 0; i < n; i++) {
    const fr = at(i);
    // aim() steps an upright eye back when fitFov hits its ceiling: that would move frame 0 off the plan.
    assert(uprightReach(fr.pose.fovDeg, f.w / f.h) <= 1 + 1e-9, `${set}: aim() never moves the eye at ${i}`);
    assert(fr.state.mood === (fr.lights === 1 ? LIGHTS_ON_MOOD : LIGHTS_OFF_MOOD), `${set}: the mood follows the lights at ${i}`);
    assert(fr.pose.rollDeg === 0 || fr.phase < 4, `${set}: no roll at eye level at ${i}`);
    assert(fr.hud.lights === (fr.lights >= 0.5 ? SHOWCASE_COUNTS.lights : 0), `${set}: the lights count at the dissolve's half way, not its first frame, at ${i}`);
    assert(fr.phase === 4 ? near(fr.pose.eye.z, EYE_MM, 1e-9) : true, `${set}: phase 4 is at eye level at ${i}`);
  }
  assert(at(0).pose.rollDeg === (set === "tall" ? -90 : 0) && at(f.phaseStart[3]).pose.rollDeg === 0, `${set}: the roll is planFrame's, unwound by phase 4`);
  // The dissolve is phase 3's last 12 frames, ending fully lit.
  const dissolve = Array.from({ length: n }, (_, i) => at(i)).filter((fr) => fr.lights > 0 && fr.lights < 1);
  assert(dissolve.length === 11 && dissolve.every((fr) => fr.phase === 3) && at(f.phaseStart[3] - 1).lights === 1, `${set}: a 12-frame dissolve at the end of phase 3`);
  // The dressing: whole tables, and the HUD counts what is dressed.
  for (let i = 0; i < n; i++) {
    const { state, hud } = at(i);
    assert(near(state.dressed * 15, Math.round(state.dressed * 15), 1e-9), `${set}: whole tables at ${i}`);
    assert(hud.seats === Math.round(state.dressed * 15) * 10 && hud.arrangements === Math.round(state.dressed * 15), `${set}: the HUD counts dressed tables at ${i}`);
  }
  // A scroll film never freezes: from the dive on, no run of more than 2 frames whose eye moves under
  // 5 mm (the very last frame, where the push comes to rest, excepted)…
  const stepAt = (i: number) => {
    const a = at(i - 1).pose.eye,
      b = at(i).pose.eye;
    return { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z, len: Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) };
  };
  let still = 0;
  for (let i = f.phaseStart[2] + 1; i < n - 1; i++) {
    still = stepAt(i).len < 5 ? still + 1 : 0;
    assert(still <= 2, `${set}: the camera stands still at ${i}`);
  }
  // …and the dive runs into the push at one speed (frame to frame within 20%), and along its line:
  // the curve lands moving +x, the way the push leaves (its bend before that is the swoop's own).
  const handoff = f.phaseStart[3];
  for (let i = handoff - 2; i <= handoff + 2; i++) {
    const ratio = stepAt(i + 1).len / stepAt(i).len;
    assert(ratio > 0.8 && ratio < 1.25, `${set}: the hand-off keeps its speed at ${i + 1} (×${ratio.toFixed(2)})`);
  }
  const into = stepAt(handoff),
    out = stepAt(handoff + 1);
  assert((into.x * out.x + into.y * out.y + into.z * out.z) / (into.len * out.len) > 0.99, `${set}: the hand-off keeps its heading`);
  assert(planEyeMm(set) === at(0).pose.eye.z, `${set}: planEyeMm is frame 0's eye`);
  let threw = false;
  try {
    diveAt(set, n);
  } catch {
    threw = true;
  }
  assert(threw, `${set}: a frame past the film is an error, not a clamp`);
}

// The welcome stills: 4:5, never moved by aim(), fully dressed except the venue's.
const all: [string, DiveFrame][] = [["venue", WELCOME_SHOTS.venue], ...WELCOME_SHOTS.designer.map((d, i): [string, DiveFrame] => [`designer ${i}`, d]), ["supplier", WELCOME_SHOTS.supplier]];
assert(WELCOME_SHOTS.designer.length === 3, "three designer drift poses");
for (const [name, fr] of all) assert(uprightReach(fr.pose.fovDeg, WELCOME_ASPECT) <= 1 + 1e-9, `welcome ${name}: aim() never moves the eye`);
assert(WELCOME_SHOTS.venue.state.dressed === 0 && near(WELCOME_SHOTS.venue.pose.eye.z, EYE_MM) && WELCOME_SHOTS.venue.state.wallsMm === SHOWCASE_CEILING_MM, "welcome venue: the empty hall at eye level");
assert(near(WELCOME_SHOTS.supplier.pose.eye.z, 1200) && WELCOME_SHOTS.supplier.state.dressed === 1 && WELCOME_SHOTS.supplier.lights === 1, "welcome supplier: a dressed table from 1.2 m");
assert(WELCOME_SHOTS.designer.every((d) => d.phase === 4 && d.state.dressed === 1 && d.lights === 1), "welcome designer: phase-4 poses of the finished hall");
assert(new Set(WELCOME_SHOTS.designer.map((d) => d.pose.eye.x)).size === 3, "welcome designer: three different poses");

assert(TABLE_TOP_MM === 750, "the bare table top is the round table's 750 mm");

console.log("dive-path: ok");

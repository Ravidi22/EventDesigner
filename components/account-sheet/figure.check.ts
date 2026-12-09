// npm run check:account-sheet — the self-check of ./figure.ts (the account screens' drawing sheet).
import { ACTS, OPEN_ACT, POSES, REST_ACT, TOUR_MS, VIEW_H, VIEW_W, drawPose, mixPose, tourAt } from "./figure";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const finite = (d: string) => !/NaN|Infinity/.test(d);

assert(ACTS.length === POSES.length, "one sheet name per pose");
assert(OPEN_ACT === 0 && REST_ACT >= 0 && REST_ACT < POSES.length, "the opening and resting acts exist");

// Every pose, and every frame of the tour, draws finite paths with a stable set of parts — the
// engine writes into nodes React drew once, keyed by part id.
const ids = drawPose(POSES[OPEN_ACT]).parts.map((p) => p.id).sort().join(",");
const frames = [...POSES];
for (let ms = 0; ms <= TOUR_MS + 500; ms += 97) frames.push(tourAt(ms).pose);
for (let i = 0; i < POSES.length - 1; i++) frames.push(mixPose(POSES[i], POSES[i + 1], 0.5));
for (const pose of frames) {
  const f = drawPose(pose);
  assert(f.parts.map((p) => p.id).sort().join(",") === ids, "the same parts in every frame");
  assert(f.parts.every((p) => finite(p.d)), "every part has a finite path");
  // Only the cloth's folds may vanish: looking straight down on the plan there is no side to fold.
  assert(f.parts.every((p) => p.d.length > 0 || p.id === "cloth-folds"), "every solid is drawn");
  assert(
    f.dims.every((d) => [...d.a, ...d.b, ...d.figure].every(Number.isFinite)) &&
      f.callouts.every((c) => [...c.at, ...c.text].every(Number.isFinite)),
    "dimensions and callouts are finite",
  );
}

// The tour opens on the plan and ends at rest, and the drawing at rest sits inside the sheet.
assert(tourAt(0).act === OPEN_ACT, "the tour opens on the plan");
assert(tourAt(TOUR_MS + 1).act === REST_ACT, "the tour ends on the resting act");
const rest = drawPose(POSES[REST_ACT]);
const xs: number[] = [];
const ys: number[] = [];
// The flames are drawn with relative curves; their stems are checked through the candles.
for (const p of rest.parts.filter((q) => !/q/.test(q.d))) {
  const nums = p.d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    xs.push(nums[i]);
    ys.push(nums[i + 1]);
  }
}
assert(Math.min(...xs) >= 0 && Math.max(...xs) <= VIEW_W, "the resting drawing fits the sheet's width");
assert(Math.min(...ys) >= 0 && Math.max(...ys) <= VIEW_H, "the resting drawing fits the sheet's height");

console.log("account-sheet: ok");

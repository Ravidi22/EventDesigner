import assert from "node:assert/strict";
import { MOTION_FLOOR, motionQuality } from "./motion-quality";

const run = (q: ReturnType<typeof motionQuality>, ms: (ratio: number) => number, frames: number, full: number, most?: number) => {
  for (let i = 0; i < frames; i++) q.frame(ms(q.ratio(full, most)), most);
};

{
  const q = motionQuality();
  run(q, () => 16, 400, 1.5);
  assert.equal(q.ratio(1.5), 1.5, "a machine that keeps up never goes soft");
}
{
  const q = motionQuality();
  assert.equal(q.ratio(1.5), 1.5, "the first moving frame is whole");
  run(q, (r) => 80 * r * r, 60, 1.5);
  assert.equal(q.ratio(1.5), 0.75, "a slow machine steps down twice");
  q.rest();
  assert.equal(q.ratio(1.5), 0.75, "and the next move starts there");
}
{
  const q = motionQuality();
  run(q, (r) => 16 * r * r, 60, 1.5);
  assert.equal(q.ratio(1.5), 1.5 * 0.7, "one step is enough: it goes no further");
}
{
  const q = motionQuality();
  run(q, () => 33.3, 400, 1.25);
  assert.equal(q.ratio(1.25), 1.25, "a capped 30 a second gains nothing from fewer pixels, and gets them back");
}
{
  const q = motionQuality();
  run(q, (r) => 200 * r * r, 60, 1, 1);
  assert.equal(q.ratio(1, 1), 0.7, "a tour stops at the first step");
}
{
  const q = motionQuality();
  run(q, (r) => 200 * r, 60, 1);
  assert.equal(q.ratio(1), MOTION_FLOOR, "never under the floor");
  assert.equal(q.ratio(0.5), 0.5, "and never above the full ratio");
}
{
  const q = motionQuality();
  for (let i = 0; i < 100; i++) q.frame(i % 20 === 0 ? 120 : 12);
  assert.equal(q.ratio(1), 1, "a hitch now and then is not a slow machine");
}
console.log("motion-quality: ok");

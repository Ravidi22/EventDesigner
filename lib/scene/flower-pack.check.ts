// npm run check:flower-pack — the self-check of ./flower-pack.ts, kept beside it so it never ships in the browser bundle.
import { garland, packedOnce, packSurface, revolved, type Packed } from "./flower-pack";

const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    console.error("FAIL", msg);
    process.exit(1);
  }
};
// A ball of 300 mm: two kinds of flower, big and small.
const ball = revolved(Array.from({ length: 25 }, (_, i) => ({ r: 300 * Math.sin((Math.PI * i) / 24), z: 300 - 300 * Math.cos((Math.PI * i) / 24) })));
assert(Math.abs(ball.area - 4 * Math.PI * 300 * 300) / ball.area < 0.02, "a ball's surface is a ball's");
const kinds = [{ src: "big", r: 80, share: 1 }, { src: "small", r: 30, share: 5 }];
const heads = packSurface(ball, kinds, 7, 700);
const nearest = (all: readonly Packed<string>[]) => Math.min(...all.flatMap((a, i) => all.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) / (a.r + b.r))));
assert(heads.length > 80 && heads.some((h) => h.src === "big") && heads.some((h) => h.src === "small"), `a mix is packed of all it has (${heads.length})`);
assert(nearest(heads) > 0.45, `no head stands in another (${nearest(heads).toFixed(2)})`);
assert(heads.every((h) => Math.abs(Math.hypot(h.x, h.y, h.z - 300) - 300) < h.r + 105), "every head is near the surface: standing out of it by less than itself, its lobes at most 10 cm");
// No bare green: from every way out, a head is near.
// Against the ball itself, 3 cm in: where a hollow lies under it, or a head lies back among the others, they do too.
let bare = 0;
for (let i = 0; i < 400; i++) {
  const q = ball.at((i + 0.5) / 400, (i * 0.618034) % 1);
  if (!heads.some((h) => Math.hypot(h.x - q.x, h.y - q.y, h.z - q.z) < h.r * 1.25 + 30)) bare++;
}
assert(bare / 400 < 0.1, `…and next to nothing of it is bare (${bare} of 400)`);
const top = heads.reduce((a, b) => (b.z > a.z ? b : a));
const side = heads.reduce((a, b) => (Math.abs(b.z - 300) < Math.abs(a.z - 300) ? b : a));
assert(top.tiltDeg < 45 && side.tiltDeg > 70 && side.tiltDeg < 110, "a head looks out: up at the top, sideways at the side");
assert(JSON.stringify(packSurface(ball, kinds, 7, 700)) === JSON.stringify(heads), "the same seed packs the same");
assert(packSurface(ball, kinds, 7, 20).length === 20, "never more than it may");
assert(packSurface(ball, [], 7, 20).length === 0, "no flowers, no heads");

const along = packSurface(garland(1800, 300, 180, false, 3), kinds, 3, 700);
const across = packSurface(garland(1800, 300, 180, true, 3), kinds, 3, 700);
assert(along.every((h) => Math.abs(h.x) <= 950 && Math.abs(h.y) <= 235 && h.z > -60 && h.z < 200), "a garland keeps to its length, its width and its height");
assert(along.some((h) => h.x > 700) && along.some((h) => h.x < -700), "…and runs from end to end");
assert(across.some((h) => h.y > 700) && across.every((h) => Math.abs(h.x) <= 235), "…turned, along the other way");

// The gaps are filled by the mix: a few small berries among many roses stay a few.
const bunch = packSurface(ball, [{ src: "mophead", r: 80, share: 4 }, { src: "rose", r: 38, share: 40 }, { src: "berry", r: 28, share: 8 }], 7, 700);
const many = (what: string) => bunch.filter((h) => h.src === what).length;
assert(many("rose") > 1.5 * many("berry") && many("berry") > 0, `forty roses outnumber eight berries (${many("rose")} to ${many("berry")})`);

const owner = {};
let made = 0;
const make = () => (made++, heads);
assert(packedOnce(owner, "a", make) === packedOnce(owner, "a", make) && made === 1, "one drawing is packed once");
console.log("flower pack ok");

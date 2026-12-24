// npm run check:scene-cloth — the self-check of ./cloth.ts (EVE-130's tapered skirt), kept beside it so it never ships in the browser bundle.
import { footprintOutlines } from "@/lib/studio/footprint";
import { SKIRT_TURN_MM, nearestOnLoop, skirtAt, skirtEase, skirtFoot, skirtInsetFor, skirtTurnShare } from "./cloth";

const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    console.error("FAIL", msg);
    process.exit(1);
  }
};
const near = (a: number, b: number, eps = 1) => Math.abs(a - b) < eps;
const outlineOf = (f: Parameters<typeof footprintOutlines>[0]) => footprintOutlines(f)[0];

// The ease: from the rim at the top to the floor line at the floor, in fast, upright at the floor.
assert(skirtEase(0) === 0 && skirtEase(1) === 1 && skirtEase(0.5) === 0.75 && skirtEase(-1) === 0 && skirtEase(2) === 1, "skirtEase runs 0 → 1, held at its ends, ahead of a straight line");
// The turn, then the column (Ravid, 2026-12-24: "75 cm in, then straight down to the floor").
const turn = skirtTurnShare(670);
assert(near(turn, SKIRT_TURN_MM / 670, 1e-9) && skirtTurnShare(100) === 1 && skirtTurnShare(0) === 1, "the turn takes the top SKIRT_TURN_MM of the skirt, all of a shorter one");
assert(skirtEase(turn, turn) === 1 && skirtEase(0.5, turn) === 1 && skirtEase(1, turn) === 1, "…below it the skirt is a column at the inset line");
assert(skirtEase(turn / 2, turn) === 0.75, "…the turn itself eases in");

// The inset: the one asked for while the table holds it, else the deepest that leaves a floor line.
const r180 = outlineOf({ kind: "circle", diameterMm: 1800 });
assert(skirtInsetFor(r180, 750) === 750, "a ⌀180 keeps the whole 75 cm (no margin of our own)");
assert(skirtInsetFor(r180, 0) === 0, "inset 0 is 0");
const r60 = outlineOf({ kind: "circle", diameterMm: 600 });
const held = skirtInsetFor(r60, 750);
assert(held > 200 && held < 300, `a ⌀60 is clamped short of its centre (${held})`);
const rect = outlineOf({ kind: "rect", widthMm: 1800, depthMm: 1200 });
const heldR = skirtInsetFor(rect, 750);
assert(heldR > 500 && heldR < 600, `a 180×120 is clamped by its depth (${heldR})`);

// The floor line: every point the inset inside the outline.
const f180 = skirtFoot(r180, 750)!;
assert(f180.insetMm === 750 && f180.foot.every((p) => near(Math.hypot(p.x, p.y), 150, 2)), "a ⌀180's floor line: a ring of 15 cm radius");
assert(skirtFoot(r180, 0) === null, "inset 0: no floor line — the straight fall");
const fr = skirtFoot(rect, 750)!;
assert(fr.foot.every((p) => Math.abs(p.x) <= 900 - fr.insetMm + 1 && Math.abs(p.y) <= 600 - fr.insetMm + 1), "a rectangle's floor line: the inset from every side");
const fsmall = skirtFoot(r60, 750)!;
assert(fsmall.foot.every((p) => Math.hypot(p.x, p.y) > 5), "a clamped floor line never closes on the centre");

// Nearest point and the fall between.
const sq = [{ x: -1, y: -1 }, { x: 1, y: -1 }, { x: 1, y: 1 }, { x: -1, y: 1 }];
const n = nearestOnLoop({ x: 5, y: 0.5 }, sq);
assert(near(n.x, 1, 1e-9) && near(n.y, 0.5, 1e-9), "nearestOnLoop: the foot of the perpendicular on the nearest side");
const c = nearestOnLoop({ x: 5, y: 5 }, sq);
assert(near(c.x, 1, 1e-9) && near(c.y, 1, 1e-9), "…or the corner");
const mid = skirtAt({ x: 1000, y: 0 }, { x: 200, y: 0 }, 0.5);
assert(near(mid.x, 400, 1e-9) && mid.y === 0, "skirtAt: half way down, three quarters of the way in");
const col = skirtAt({ x: 1000, y: 0 }, { x: 200, y: 0 }, 0.5, 0.2);
assert(near(col.x, 200, 1e-9), "skirtAt with a turn: half way down, already on the column");

console.log("scene cloth ok");

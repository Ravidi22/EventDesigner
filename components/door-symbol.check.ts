// npm run check:door-symbol — the self-check of ./door-symbol.tsx's arithmetic (EVE-135, PR #98
// review): a leaf's rectangle stands on its hinge → tip line with its thickness laid INTO the opening,
// as the 3D room hangs it (lib/scene/envelope.ts doorBodies), and is never fatter than a fifth of the leaf.
import { doorGeometry } from "@/lib/studio/geometry";
import { leafCorners } from "./door-symbol";

// ponytail: self-check. Run: npm run check:door-symbol
const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

// A wall along +x, a 1000 opening at 2000 swinging toward +y: hinge jambs at x 1500 (a) and 2500 (b).
const wall = [{ x: 0, y: 0 }, { x: 4000, y: 0 }] as const;
const inside = { x: 2000, y: 3000 };
const cases = [
  ["a single leaf on jamb a", doorGeometry(wall[0], wall[1], 2000, 1000, true, inside, false, null, "a").leaves],
  ["a single leaf on jamb b", doorGeometry(wall[0], wall[1], 2000, 1000, true, inside, false, null, "b").leaves],
  ["a double door's two leaves", doorGeometry(wall[0], wall[1], 2000, 1000, false, inside, true, null).leaves],
] as const;

for (const [name, leaves] of cases) {
  for (const leaf of leaves) {
    const [h, tip, tipIn, hIn] = leafCorners(leaf, 30);
    assert(h === leaf.hinge && tip === leaf.tip, `${name}: the rectangle stands on the leaf's hinge → tip line`);
    const into = { x: hIn.x - h.x, y: hIn.y - h.y };
    const toArc = { x: leaf.arcTo.x - leaf.hinge.x, y: leaf.arcTo.y - leaf.hinge.y };
    assert(into.x * toArc.x + into.y * toArc.y > 0 && near(Math.hypot(into.x, into.y), 30), `${name}: its thickness laid INTO the opening (toward where the arc meets the wall), as 3D hangs it`);
    assert(near(tipIn.x - tip.x, into.x) && near(tipIn.y - tip.y, into.y), `${name}: …the same at the tip — a rectangle, not a wedge`);
    // Far out, a few screen px are many room mm: the leaf is held to a fifth of its own length.
    const [fh, , , fhIn] = leafCorners(leaf, 10_000);
    assert(near(Math.hypot(fhIn.x - fh.x, fhIn.y - fh.y), leaf.lenMm / 5), `${name}: never fatter than a fifth of the leaf (${leaf.lenMm / 5})`);
  }
}

console.log("door symbol ok");

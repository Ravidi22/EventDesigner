// npm run check:curtain-tie — the self-check of ./curtain-tie.ts (spec 2026-12-25 §1B, §4), kept
// beside it so it never ships in the browser bundle.
import { clothSpanAt, curtainTieOf, defaultTieHeightMm, tieGatherMm, tieHeightMm, tieLabel, tiePointsU, tiedCloths, tiesCount, withTie, type CurtainTie, type TieAt } from "./curtain-tie";
import type { Rail } from "./rail";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const near = (a: number, b: number, tol = 0.5) => Math.abs(a - b) <= tol;
const same = (s: readonly [number, number], lo: number, hi: number) => near(s[0], lo) && near(s[1], hi);

const tie: CurtainTie = { at: "start", heightMm: 1200 };
const rod: Rail = { type: "rod", points: [{ x: 0, y: 0 }, { x: 3000, y: 0 }], heightMm: 2400 };
const wall: Rail = { type: "wall", wallId: "w", from: 0, to: 1 };

// THE reader: a rod, cloth.
assert(curtainTieOf({ tie }, rod) === tie, "a curtain on a rod reads its tie");
assert(curtainTieOf({ tie }, wall) === null, "a tie on a curtain moved to a wall is kept but not read");
assert(curtainTieOf({ tie }, rod, true) === null, "a bare rod has no cloth to tie");
assert(curtainTieOf({}, rod) === null && curtainTieOf(null, rod) === null && curtainTieOf({ tie }, null) === null, "nothing stored, nothing read");

// Its height: a third of the drop to 10 cm, held off the hem and the rod.
assert(defaultTieHeightMm(3000) === 1000 && defaultTieHeightMm(4000) === 1300 && defaultTieHeightMm(3000, 600) === 1400, "a new tie: a third of the drop above the hem, to 10 cm");
assert(tieHeightMm({ heightMm: 50 }, 3000) === 100 && tieHeightMm({ heightMm: 2900 }, 3000) === 2700 && tieHeightMm({ heightMm: 1200 }, 3000) === 1200, "held between the hem + 10 cm and the rod − 30 cm");
assert(tieHeightMm({ heightMm: 50 }, 3000, 1000) === 1100, "…above a short curtain's hem");
assert(tieHeightMm({ heightMm: 50 }, 300) === 150, "a curtain too short for both: halfway");

// The gathered width: 12% of the rod, 15–45 cm.
assert(tieGatherMm(3000) === 360 && tieGatherMm(500) === 150 && tieGatherMm(10000) === 450, "the bunch is 12% of the rod, 15 to 45 cm");

// The §1B table, on a 3 m rod (W = 360).
const L = 3000;
const W = 360;
const [s] = tiedCloths(L, "start");
assert(same(s.top, 0, L) && same(s.tie, 0, W) && same(s.bottom, 0, 1.6 * W), "לצד א׳: closed at the rod, gathered to the first point, a foot of 1.6 W");
const [e] = tiedCloths(L, "end");
assert(same(e.top, 0, L) && same(e.tie, L - W, L) && same(e.bottom, L - 1.6 * W, L), "לצד ב׳: to the last point");
const both = tiedCloths(L, "both");
assert(both.length === 2 && same(both[0].top, 0, L / 2) && same(both[1].top, L / 2, L) && same(both[0].tie, 0, W) && same(both[1].tie, L - W, L), "לשני הצדדים: two halves meeting at the middle, each gathered to its end");
const [m] = tiedCloths(L, "middle");
assert(same(m.top, 0, L) && same(m.tie, L / 2 - W / 2, L / 2 + W / 2) && same(m.bottom, L / 2 - 0.3 * L, L / 2 + 0.3 * L), "באמצע: an hourglass, its foot 0.6 of the rod");

// The span by height: the rod's at the top, the bunch at the tie, the foot at the hem; the free edge
// sweeps on a square root — still more than half way out at a quarter of the way down.
const T = 3000;
const H = 1200;
assert(same(clothSpanAt(s, T, T, H, 0), 0, L) && same(clothSpanAt(s, H, T, H, 0), 0, W) && same(clothSpanAt(s, 0, T, H, 0), 0, 1.6 * W), "the span at the rod, the tie and the floor");
const quarter = clothSpanAt(s, T - (T - H) / 4, T, H, 0)[1];
assert(quarter > W + (L - W) * 0.8, `a quarter of the way down the edge is still far out (${Math.round(quarter)})`);
for (const at of ["start", "end", "both", "middle"] as TieAt[]) {
  for (const c of tiedCloths(L, at)) {
    for (let z = 0; z <= T; z += 50) {
      const [lo, hi] = clothSpanAt(c, z, T, H, 0);
      assert(lo >= -0.5 && hi <= L + 0.5 && hi > lo, `${at}: the cloth stays on the rod, never inside out, at ${z}`);
    }
  }
}

// On a bent rod `u` runs along the bends: the table is the same in length terms.
assert(tiedCloths(7000, "end")[0].tie[1] === 7000, "an L rod 7 m along its bends gathers at 7 m");

// Where the ties hold, and how many.
assert(tiePointsU(L, "start")[0] === W / 2 && tiePointsU(L, "both").length === 2 && tiePointsU(L, "middle")[0] === L / 2, "a tie at the middle of every bunch");
assert(tiesCount({ at: "both" }) === 2 && tiesCount({ at: "start" }) === 1 && tiesCount({ at: "middle" }) === 1, "two ties for both sides, one otherwise");

// Writing it.
const fresh = withTie(undefined, { at: "end" }, 3000);
assert(fresh?.at === "end" && fresh.heightMm === 1000 && !("look" in fresh), "a new tie starts at a third, in the cloth's own look");
const brass = withTie(fresh!, { look: "brass" }, 3000);
assert(brass?.look === "brass" && brass.heightMm === 1000 && brass.at === "end", "a look keeps the rest");
assert(!("look" in withTie(brass!, { look: null }, 3000)!), "back to the cloth drops the key");
assert(withTie(brass!, { at: null }, 3000) === null, "ללא unties it");
assert(withTie(brass!, { at: "middle" }, 3000)?.heightMm === 1000, "changing where keeps the height");

assert(tieLabel({ heightMm: 1200 }, 2400) === "קשור 1.20" && tieLabel({ heightMm: 2300 }, 2400) === "קשור 2.10" && tieLabel({ heightMm: 300 }, 2400, 1400) === "קשור 1.10", "the plan's label is where the room holds it: under the rod, over a short cloth's hem");
// A tie that is not one (a forged or half-written row) is no tie: reading it threw for every viewer.
{
  const rodRail = { type: "rod" as const, points: [{ x: 0, y: 0 }, { x: 3000, y: 0 }], heightMm: 2400 };
  const forged = (tie: unknown) => curtainTieOf({ tie } as unknown as { tie?: CurtainTie }, rodRail);
  assert(forged({ at: "sideways", heightMm: 1200 }) === null && forged({ at: "start" }) === null && forged("start") === null && forged({ at: "start", heightMm: "1200" }) === null, "a tie with no such place, or no height, is not read");
  assert(forged({ at: "start", heightMm: 1200 }) !== null, "…a real one is");
}
console.log("curtain-tie self-check passed");

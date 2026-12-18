// npm run check:rug-join — the self-check of ./rug-join.ts (EVE-128), kept beside it so it never ships in the browser bundle.
import type { Placement } from "../design-document/types";
import { joinOfGroup, rugInRoom, rugJoins, type JoinMember } from "./rug-join";
import { ellipseOutline } from "./rug-shape";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const near = (a: number, b: number, tol = 2) => Math.abs(a - b) <= tol;

const rug = (id: string, x: number, y: number, extra: Partial<Placement> = {}): Placement =>
  ({ id, variantId: "rug", layer: "floor", quantity: 1, position: { x, y }, rotation: 0, scale: 1, sizeMm: { widthMm: 2000, depthMm: 1000 }, groupId: "g", ...extra }) as Placement;
const member = (p: Placement): JoinMember | null => (p.variantId === "rug" ? { size: p.sizeMm!, ...(p.id === "big" ? { border: { widthMm: 80, colour: "#123" } } : {}) } : null);

// Two 2×1m rugs side by side, flush: one 4×1m surface.
{
  const a = rug("a", 0, 0);
  const b = rug("b", 2000, 0);
  const j = joinOfGroup("g", [a, b], member)!;
  assert(!!j, "two flush rugs join");
  assert(near(j.widthMm, 4000) && near(j.depthMm, 1000), `the union is 4×1 (${j.widthMm}×${j.depthMm})`);
  assert(j.outline.length === 4, `the seam leaves no corner behind (${j.outline.length})`);
  assert(near(j.centre.x, 1000) && near(j.centre.y, 0), "its centre is the union's middle");
  assert(j.border === undefined, "no member with a contour: the weave");
}
// Apart, they are a group, not a join.
assert(joinOfGroup("g", [rug("a", 0, 0), rug("b", 3000, 0)], member) === null, "rugs apart do not join");
// Overlapping joins too.
assert(!!joinOfGroup("g", [rug("a", 0, 0), rug("b", 1500, 0)], member), "overlapping rugs join");
// Anything that is not a joinable rug in the group: no join (DECIDE 5).
assert(joinOfGroup("g", [rug("a", 0, 0), rug("b", 2000, 0, { variantId: "dance" })], member) === null, "a dance floor in the group: no join");
assert(joinOfGroup("g", [rug("a", 0, 0), rug("b", 2000, 0, { cover: { stageId: "s" } })], member) === null, "a carpet laid on a stage does not join");
assert(joinOfGroup("g", [rug("a", 0, 0)], member) === null, "one rug is no join");
// The largest member's contour (DECIDE 2).
{
  const j = joinOfGroup("g", [rug("a", 0, 0), rug("big", 0, 1500, { sizeMm: { widthMm: 3000, depthMm: 2000 } })], member)!;
  assert(!!j && j.border?.widthMm === 80, "the join wears its largest member's contour");
}
// A round rug against a rectangle: still one piece, its curve kept.
{
  const ov = ellipseOutline(1000, 1000);
  const disc = rug("d", 1400, 0, { sizeMm: { widthMm: 1000, depthMm: 1000 }, outline: ov.outline, edgeCurves: ov.edgeCurves });
  const poly = rugInRoom(disc, disc.sizeMm!);
  assert(poly.length > 8 && poly.every((q) => near(Math.hypot(q.x - 1400, q.y), 500, 5)), "a round rug in the room is its circle");
  const j = joinOfGroup("g", [rug("a", 0, 0), disc], member)!;
  assert(!!j && near(j.widthMm, 2900, 3), `a disc overlapping the rug's end joins it (${j?.widthMm})`);
  assert(joinOfGroup("g", [rug("a", 0, 0), { ...disc, position: { x: 1500, y: 0 } }], member) === null, "touching at a single point is not one piece");
}
// Turned rugs: their outline turns with them.
{
  const t = rugInRoom(rug("t", 0, 0, { rotation: 90 }), { widthMm: 2000, depthMm: 1000 });
  const xs = t.map((q) => q.x);
  assert(near(Math.max(...xs) - Math.min(...xs), 1000), "a rug turned 90° is 1m across");
}
// rugJoins: by member, cached while the members are the same objects.
{
  const a = rug("a", 0, 0);
  const b = rug("b", 2000, 0);
  const lone = rug("c", 9000, 0, { groupId: undefined });
  const m1 = rugJoins([a, b, lone], member);
  assert(m1.get("a") === m1.get("b") && !!m1.get("a") && !m1.has("c"), "both members map to their join; a lone rug to none");
  const m2 = rugJoins([a, b, lone], member);
  assert(m2.get("a") === m1.get("a"), "the same members give back the same join");
  const moved = rugJoins([{ ...a, position: { x: -5000, y: 0 } }, b], member);
  assert(!moved.has("b"), "a member dragged away: no longer a join");
}
console.log("rug-join: ok");

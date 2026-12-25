// npm run check:scene-door — the self-check of ./door.ts (EVE-135): a leaf built as a real door is
// made, in its own frame — every style inside the leaf's outline, glass only where glass belongs, and
// a handle on both faces at the free edge.
import { DETAIL_MIN_MM, HANDLE_Z_MM, doorLeafMaterial, doorLeafPieces, type LeafPiece } from "./door";
import { DOOR_LEAF_STYLES } from "@/lib/venues/door-look";
import { DOOR_LEAF_MM } from "./types";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const W = 900;
const H = 2100;
const of = (pieces: LeafPiece[], kind: LeafPiece["kind"]) => pieces.filter((p) => p.kind === kind);

for (const style of DOOR_LEAF_STYLES) {
  const pieces = doorLeafPieces(style, W, H);
  const body = [...of(pieces, "solid"), ...of(pieces, "glass")];
  assert(body.every((p) => p.t0 >= 0 && p.t1 <= W && p.z0 >= 0 && p.z1 <= H && p.t1 > p.t0 && p.z1 > p.z0), `${style}: every piece inside the leaf`);
  const hw = of(pieces, "handle");
  assert(hw.length > 0 && hw.some((p) => p.f > DOOR_LEAF_MM / 2) && hw.some((p) => p.f < -DOOR_LEAF_MM / 2), `${style}: hardware on both faces`);
  assert(hw.every((p) => p.t1 > W / 2), `${style}: the handle at the free edge, away from the hinge`);
  // The hardware is fixed TO the leaf (PR #98 review): on each side its innermost face lies on the
  // leaf's face — the stile's, which every style has bare at the free edge — never floating off it
  // (a panel leaf's handles once stood a panel's 10 mm proud of the stile they are screwed to).
  for (const sgn of [1, -1]) {
    const inner = Math.min(...hw.filter((p) => Math.sign(p.f) === sgn).map((p) => Math.abs(p.f) - p.depth / 2));
    assert(inner === DOOR_LEAF_MM / 2, `${style}: the hardware on the ${sgn > 0 ? "+" : "−"} face sits on the leaf's face (${inner} from the middle, the face is ${DOOR_LEAF_MM / 2})`);
  }
}

// Flush: one slab — the shape every door had before (the room's checks count on it).
const flush = doorLeafPieces("flush", W, H);
assert(of(flush, "solid").length === 1 && of(flush, "solid")[0].t1 - of(flush, "solid")[0].t0 === W && of(flush, "glass").length === 0, "a flush leaf is one slab, the leaf wide, with no glass");
const lever = of(flush, "handle");
assert(lever.length === 6 && lever.every((p) => p.z0 < HANDLE_Z_MM && p.z1 > HANDLE_Z_MM - 30), "a lever, rose and spindle each side, at handle height");

// Panels: the slab first, then raised panels proud of it — four on a wide leaf, two on a narrow one.
const panel = of(doorLeafPieces("panel", W, H), "solid");
assert(panel[0].t1 - panel[0].t0 === W && panel.length === 5 && panel.slice(1).every((p) => p.depth > DOOR_LEAF_MM && !!p.bevelMm), "a panel leaf: its slab and four raised, rounded panels");
assert(of(doorLeafPieces("panel", 600, H), "solid").length === 3, "…two on a narrow leaf");
// …and the handle, sitting on the stile, never runs into a raised panel: wherever a piece of it lies
// over a panel, it stands off beyond the panel's face (the lever reaching back toward the hinge).
for (const w of [W, 800]) {
  const all = doorLeafPieces("panel", w, H);
  const raised = of(all, "solid").slice(1);
  const over = (a: LeafPiece, b: LeafPiece) => a.t0 < b.t1 && b.t0 < a.t1 && a.z0 < b.z1 && b.z0 < a.z1;
  assert(of(all, "handle").every((p) => raised.every((r) => !over(p, r) || Math.abs(p.f) - p.depth / 2 >= r.depth / 2)), `a ${w} mm panel leaf's handle clears its raised panels`);
}

// Glass: one pane through most of the leaf; half glass, a pane only over the lock rail.
const pane = of(doorLeafPieces("glass", W, H), "glass");
assert(pane.length === 1 && pane[0].z1 - pane[0].z0 > H * 0.7, "a glass leaf is mostly glass");
const half = of(doorLeafPieces("halfGlass", W, H), "glass");
assert(half.length === 1 && half[0].z0 >= 900 && half[0].z1 < H, "a half-glazed leaf's glass starts at the lock rail");
assert(of(doorLeafPieces("glass", W, H), "handle").every((p) => p.z1 - p.z0 >= 16) && of(doorLeafPieces("glass", W, H), "handle").some((p) => p.z1 - p.z0 >= 400), "a glazed leaf has a tall pull bar");

// A sliver of a door: a slab and nothing else.
const sliver = doorLeafPieces("panel", DETAIL_MIN_MM - 1, H);
assert(sliver.length === 1 && sliver[0].kind === "solid", "a leaf too narrow for detail is a slab alone, no handle");

// Low gate: the handle stays on the leaf.
const gate = doorLeafPieces("halfGlass", W, 1200);
assert(gate.every((p) => p.z1 <= 1200), "a low gate's pieces and handle stay under its top");

// Materials: wood grain, a satin paint, a metal.
assert(doorLeafMaterial({ finish: "wood", colour: "#8a6a4a" }).texture === "wood", "wood wears its grain");
assert(doorLeafMaterial({ finish: "painted", colour: "#ffffff" }).shine === "satin" && doorLeafMaterial({ finish: "painted", colour: "#ffffff" }).kind === "matte", "paint is a satin coat");
assert(doorLeafMaterial({ finish: "metal", colour: "#333333" }).kind === "metal", "metal is metal");

console.log("scene door ok");

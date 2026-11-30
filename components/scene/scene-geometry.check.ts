// The viewer's geometry grouping: the room merges every part of one material into one geometry; the
// one-item scene (BodyNode.keepPieces) keeps the parts a recipe named apart, so a later click can
// say which part it hit. Node-side, no GPU. Run: npm run check:scene-geometry
import { bodyGeometry, geometrySignature, partGeometry } from "@/components/scene/scene-geometry";
import { mergeBodies } from "@/components/scene/drawn-bodies";
import { vec3, type BodyNode, type Part } from "@/lib/scene/types";
import { rod } from "@/lib/scene/cage";

let failed = 0;
const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    failed++;
    console.error("FAIL", msg);
  } else console.log("ok  ", msg);
};

const box = (piece: string, x = 0): Part => ({ shape: "box", w: 100, d: 100, h: 100, at: vec3(x, 0, 0), piece });
const body = {
  kind: "body",
  id: "x",
  parts: [box("seat"), box("back", 500)],
  material: { kind: "matte", colour: "#ffffff" },
  instances: [{ at: vec3(0, 0, 0), rotationDeg: 0 }],
  tag: { type: "placement" },
} as unknown as BodyNode;

assert(bodyGeometry(body).length === 1, "the room merges two pieces of one material");
const kept = bodyGeometry({ ...body, keepPieces: true });
assert(kept.map((b) => b.piece).sort().join() === "back,seat", "the one-item scene keeps them apart");
assert(kept.every((b) => b.geometry.getAttribute("position").count === 36), "each kept piece is its own box");
assert(bodyGeometry(body)[0].piece === undefined, "a merged group names no piece");
assert(geometrySignature(body) !== geometrySignature({ ...body, keepPieces: true }), "the cache tells them apart");
const untagged = { ...body, parts: [{ ...box("a"), piece: undefined }, { ...box("b", 500), piece: undefined }], keepPieces: true } as BodyNode;
assert(bodyGeometry(untagged).length === 1, "parts nothing named still merge together");
const twin = { ...body, id: "y" } as BodyNode;
assert(mergeBodies([body, twin]).length === 1, "the room merges identical bodies into one instanced mesh");
assert(mergeBodies([{ ...body, keepPieces: true }, { ...twin, keepPieces: true }]).length === 2, "a keepPieces body is never merged with another");

// UVs are in metres on every part kind, so a pattern's repeat (1000 / period in mm) lies at its real size.
const range = (g: ReturnType<typeof partGeometry>, axis: "x" | "y") => {
  const uv = g.getAttribute("uv");
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < uv.count; i++) {
    const t = axis === "x" ? uv.getX(i) : uv.getY(i);
    lo = Math.min(lo, t);
    hi = Math.max(hi, t);
  }
  return [lo, hi];
};
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
{
  const [u0, u1] = range(partGeometry({ shape: "sphere", r: 500, at: vec3(0, 0, 0) } as Part), "x");
  assert(near(u0, 0) && near(u1, Math.PI), `a sphere of r 0.5 m runs u 0..pi round (${u0}..${u1})`);
  const [v0, v1] = range(partGeometry({ shape: "sphere", r: 500, at: vec3(0, 0, 0) } as Part), "y");
  assert(near(v0, 0) && near(v1, Math.PI / 2), `and v 0..pi/2 pole to pole (${v0}..${v1})`);
  const lathe = partGeometry({ shape: "lathe", profile: [{ r: 300, z: 0 }, { r: 200, z: 400 }], at: vec3(0, 0, 0) } as Part);
  const [lv0, lv1] = range(lathe, "y");
  assert(near(lv0, 0) && near(lv1, Math.hypot(0.1, 0.4)), `a lathe's top ring is its slant length up (${lv1})`);
  const [lu0, lu1] = range(lathe, "x");
  assert(near(lu0, 0) && near(lu1, 2 * Math.PI * 0.3), `a lathe's u is the widest circumference (${lu1})`);
  const three = partGeometry({ shape: "lathe", profile: [{ r: 100, z: 0 }, { r: 100, z: 300 }, { r: 100, z: 1000 }], at: vec3(0, 0, 0) } as Part);
  assert(near(range(three, "y")[1], 1), "a lathe's v is cumulative over several segments");
  const cyl = partGeometry({ shape: "cylinder", rTop: 200, rBottom: 300, h: 400, at: vec3(0, 0, 0) } as Part);
  assert(near(range(cyl, "y")[1], Math.hypot(0.1, 0.4)), `a cylinder's torso v reaches its slant (${range(cyl, "y")[1]})`);
  const straight = partGeometry({ shape: "cylinder", rTop: 100, rBottom: 100, h: 700, at: vec3(0, 0, 0) } as Part);
  assert(near(range(straight, "y")[1], 0.7), "a straight cylinder's v is its height");
}

// WHICH WAY u AND v RUN — pinned as they are today (2026-11-30). A pattern's "along" lays its bands
// across u and "around" across v (lib/scene/pattern.ts patternAngle), so these axes decide which way
// a seeded pattern's stripes run on a real row: כיס-אות's San Tropez (scripts/data/suppliers/kiss.ts,
// stSeat — direction "around") reads its front-to-back stripes off exactly these three — the round
// seat (a cylinder's top cap), a box's faces, and the rolled back pad (a rod lying across). A change
// to the UVs that swaps an axis here turns those stripes 90° with every other check green: change
// the seed's direction (and check:kiss-stripes) with it. Axes are three's — x across, y up, z the
// plan's +y (toward a chair's front); a sign is not pinned (a flipped stripe is the same stripe).
{
  type Axis = "x" | "y" | "z";
  /** The axis a UV coordinate (0 = u, 1 = v) follows over the vertices `keep` takes — the one it is
   *  linear in (|r| > 0.999) — or "none" (it runs round, or follows no single axis). */
  const follows = (b: BodyNode, which: 0 | 1, keep: (n: [number, number, number]) => boolean): Axis | "none" => {
    const g = bodyGeometry(b)[0].geometry;
    const pos = g.getAttribute("position");
    const nor = g.getAttribute("normal");
    const uv = g.getAttribute("uv");
    const rows: { p: Record<Axis, number>; t: number }[] = [];
    for (let i = 0; i < pos.count; i++) {
      if (!keep([nor.getX(i), nor.getY(i), nor.getZ(i)])) continue;
      rows.push({ p: { x: pos.getX(i), y: pos.getY(i), z: pos.getZ(i) }, t: which === 0 ? uv.getX(i) : uv.getY(i) });
    }
    const corr = (axis: Axis) => {
      const n = rows.length;
      const mx = rows.reduce((s, r) => s + r.p[axis], 0) / n;
      const mt = rows.reduce((s, r) => s + r.t, 0) / n;
      let sxy = 0;
      let sxx = 0;
      let syy = 0;
      for (const r of rows) {
        sxy += (r.p[axis] - mx) * (r.t - mt);
        sxx += (r.p[axis] - mx) ** 2;
        syy += (r.t - mt) ** 2;
      }
      return sxx > 1e-12 && syy > 1e-12 ? sxy / Math.sqrt(sxx * syy) : 0;
    };
    const best = (["x", "y", "z"] as Axis[]).find((a) => Math.abs(corr(a)) > 0.999);
    return rows.length >= 3 && best ? best : "none";
  };
  const one = (part: Part): BodyNode => ({ ...body, parts: [{ ...part, piece: undefined }], keepPieces: false }) as BodyNode;
  const up = (n: [number, number, number]) => n[1] > 0.9;
  const front = (n: [number, number, number]) => n[2] > 0.9;
  // A round seat: a cylinder's TOP CAP takes u front to back and v side to side.
  const seat = one({ shape: "cylinder", rTop: 200, rBottom: 200, h: 50, at: vec3(0, 0, 400), segments: 32 } as Part);
  assert(follows(seat, 0, up) === "z" && follows(seat, 1, up) === "x", `a cylinder's top cap: u front to back (z), v side to side (x) — got u ${follows(seat, 0, up)}, v ${follows(seat, 1, up)}`);
  // A box: its front face u across and v up; its top u across and v front to back.
  const slab = one({ shape: "box", w: 400, d: 300, h: 200, at: vec3(0, 0, 0) } as Part);
  assert(follows(slab, 0, front) === "x" && follows(slab, 1, front) === "y", `a box's front face: u across (x), v up (y) — got u ${follows(slab, 0, front)}, v ${follows(slab, 1, front)}`);
  assert(follows(slab, 0, up) === "x" && follows(slab, 1, up) === "z", `a box's top: u across (x), v front to back (z) — got u ${follows(slab, 0, up)}, v ${follows(slab, 1, up)}`);
  // A rod lying across (the pad chair's rolled back, lib/scene/cage.ts rod from −x to +x): v runs
  // along the rod, u round it.
  const pad = one(rod(vec3(-180, -200, 800), vec3(180, -200, 800), 80, { colour: "#ffffff", kind: "fabric" }, 20));
  const side = (n: [number, number, number]) => Math.abs(n[0]) < 0.1;
  assert(follows(pad, 1, side) === "x" && follows(pad, 0, side) === "none", `a lying rod's side: v along the rod (x), u round it — got v ${follows(pad, 1, side)}, u ${follows(pad, 0, side)}`);
}

if (failed) {
  console.error(`${failed} check(s) failed`);
  process.exit(1);
}
console.log("check:scene-geometry — ok");
// Done: leave now. tsx runs this file as CommonJS, so three is loaded through its CJS entry, which
// queues a deprecation notice for the next tick — exiting first keeps the output the check's own
// (as smoke.check.ts does).
process.exit(0);

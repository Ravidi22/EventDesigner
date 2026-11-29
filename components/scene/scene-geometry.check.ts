// The viewer's geometry grouping: the room merges every part of one material into one geometry; the
// one-item scene (BodyNode.keepPieces) keeps the parts a recipe named apart, so a later click can
// say which part it hit. Node-side, no GPU. Run: npm run check:scene-geometry
import { bodyGeometry, geometrySignature, partGeometry } from "@/components/scene/scene-geometry";
import { mergeBodies } from "@/components/scene/scene-nodes";
import { vec3, type BodyNode, type Part } from "@/lib/scene/types";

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

if (failed) {
  console.error(`${failed} check(s) failed`);
  process.exit(1);
}
console.log("check:scene-geometry — ok");

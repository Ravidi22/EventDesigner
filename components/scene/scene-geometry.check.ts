// The viewer's geometry grouping: the room merges every part of one material into one geometry; the
// one-item scene (BodyNode.keepPieces) keeps the parts a recipe named apart, so a later click can
// say which part it hit. Node-side, no GPU. Run: npm run check:scene-geometry
import { bodyGeometry, geometrySignature } from "@/components/scene/scene-geometry";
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

if (failed) {
  console.error(`${failed} check(s) failed`);
  process.exit(1);
}
console.log("check:scene-geometry — ok");

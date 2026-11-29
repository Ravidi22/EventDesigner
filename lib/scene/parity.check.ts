// npm run check:scene-parity — the self-check of ./parity.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { BodyNode, Part, Scene, SceneNode } from "./types";
import { normalizeScene, sceneHash } from "./parity";

const assert = (cond: unknown, msg: string) => {
  if (!cond) {
    console.error(`check:scene-parity FAILED — ${msg}`);
    process.exit(1);
  }
};

const mat = { colour: "#aa8866", kind: "matte" as const };
const box = (x: number, extra: Record<string, unknown> = {}): Part =>
  ({ shape: "box", w: 100, d: 100, h: 400, at: { x, y: 0, z: 0 }, ...extra }) as Part;
const body = (id: string, parts: Part[], instances: BodyNode["instances"], extra: Partial<BodyNode> = {}): BodyNode => ({
  kind: "body",
  id,
  parts,
  material: mat,
  instances,
  tag: { type: "item", id },
  ...extra,
});
const at = (x: number) => ({ at: { x, y: 0, z: 0 }, rotationDeg: 0 });
const scene = (nodes: SceneNode[]): Scene => ({
  nodes,
  bounds: { minX: 0, minY: 0, maxX: 1, maxY: 1, widthMm: 1, heightMm: 1 },
  roofedMm: null,
  stats: { bodies: nodes.length, instances: 0, emitters: 0 },
});

const a = scene([
  body("leg", [box(0), box(300)], [at(0)]),
  body("top", [box(150, { h: 20 })], [at(0)]),
  { kind: "emitter", id: "flame", at: { x: 0, y: 0, z: 700 }, radiusMm: 20, colour: "#ffcc66", strength: 0.4 },
]);

// Piece tags are stripped (a later task adds them to every part).
const withPieces = scene(a.nodes.map((n) => (n.kind === "body" ? { ...n, parts: n.parts.map((p, i) => ({ ...p, piece: `p${i}` }) as unknown as Part) } : n)));
assert(sceneHash(a) === sceneHash(withPieces), "piece tags are stripped");
assert(!normalizeScene(withPieces).includes("piece"), "no piece key survives normalising");

// Instancing is expanded: one body at two places = two bodies at one place each.
const twoInstances = scene([body("c", [box(0)], [at(0), at(900)])]);
const twoBodies = scene([body("c1", [box(0)], [at(0)]), body("c2", [box(0)], [at(900)])]);
assert(sceneHash(twoInstances) === sceneHash(twoBodies), "instances are expanded");

// Order does not matter.
assert(sceneHash(a) === sceneHash(scene([...a.nodes].reverse())), "node order does not matter");
assert(sceneHash(twoInstances) === sceneHash(scene([body("c", [box(0)], [at(900), at(0)])])), "instance order does not matter");

// A real change shows.
const movedPart = scene(a.nodes.map((n) => (n.kind === "body" && n.id === "top" ? { ...n, parts: [box(151, { h: 20 })] } : n)));
const recoloured = scene(a.nodes.map((n) => (n.kind === "body" && n.id === "top" ? { ...n, material: { ...mat, colour: "#112233" } } : n)));
const movedInstance = scene(a.nodes.map((n) => (n.kind === "body" && n.id === "top" ? { ...n, instances: [at(5)] } : n)));
const movedEmitter = scene(a.nodes.map((n) => (n.kind === "emitter" ? { ...n, strength: 0.5 } : n)));
const droppedPart = scene(a.nodes.map((n) => (n.kind === "body" && n.id === "leg" ? { ...n, parts: [box(0)] } : n)));
for (const [name, s] of Object.entries({ movedPart, recoloured, movedInstance, movedEmitter, droppedPart })) {
  assert(sceneHash(a) !== sceneHash(s), `a real change shows: ${name}`);
}

// Noise below a tenth of a micron is not a change; a hash is a 64-char hex.
assert(sceneHash(a) === sceneHash(scene(a.nodes.map((n) => (n.kind === "body" && n.id === "top" ? { ...n, parts: [box(150.00001, { h: 20 })] } : n)))), "float noise is rounded away");
assert(/^[0-9a-f]{64}$/.test(sceneHash(a)), "sha256 hex");

console.log("check:scene-parity ok");

// npm run check:picking — a click in the viewer names the part it landed on (./drawn-bodies.ts
// pieceOfHit, over the userData every body mesh carries), a drag never does (./scene-rules.ts
// isClick), and only the one-item scene keeps its parts apart to be picked (lib/scene/item-scene.ts
// keepingPieces). Three's objects in Node — no renderer, no GPU.
import { Group, Mesh } from "three";
import { pieceOfHit, mergeBodies } from "@/components/scene/drawn-bodies";
import { DOUBLE_CLICK_MS, isClick, nextClick } from "@/components/scene/scene-rules";
import { keepingPieces } from "@/lib/scene/item-scene";
import { body, vec3, type BodyNode, type MaterialRef, type Part, type Scene } from "@/lib/scene/types";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// ── what a hit names ──
{
  const group = new Group();
  group.userData = { piece: "seat", owner: "a" };
  const inside = new Mesh();
  group.add(inside);
  assert(same(pieceOfHit(inside), { piece: "seat", owner: "a" }), "a mesh under a group tagged seat/a is the seat of a");

  const untagged = new Mesh();
  untagged.userData = { piece: null, owner: "a" };
  assert(pieceOfHit(untagged) === null, "a mesh of a part no recipe named is no part");
  const underTagged = new Mesh();
  underTagged.userData = { piece: null, owner: "a" };
  group.add(underTagged);
  assert(pieceOfHit(underTagged) === null, "…even under a tagged group: the nearest answer is the one");

  const sky = new Mesh();
  sky.userData = { noPick: true };
  assert(pieceOfHit(sky) === null, "the sky (noPick) is nothing");
  const skyChild = new Mesh();
  skyChild.userData = { piece: "seat", owner: "a" };
  const dome = new Group();
  dome.userData = { noPick: true };
  dome.add(skyChild);
  assert(same(pieceOfHit(skyChild), { piece: "seat", owner: "a" }), "a tagged mesh answers before anything above it is asked");

  assert(pieceOfHit(new Mesh()) === null, "a bare mesh is nothing");
  const orphan = new Mesh();
  orphan.userData = { piece: "seat" };
  assert(pieceOfHit(orphan) === null, "a part nobody owns cannot be matched again, so it is nothing");
}

// ── a click, not a drag ──
assert(isClick({ x: 100, y: 100 }, { x: 103, y: 100 }), "a press let go 3 px from where it went down is a click");
assert(!isClick({ x: 100, y: 100 }, { x: 105, y: 100 }), "…5 px away it was a drag");
assert(!isClick({ x: 100, y: 100 }, { x: 103, y: 103 }), "…and the travel is measured straight, not per axis");

// ── a double-click opens a part (nextClick, Plan 1 Task 4) ──
{
  const stem = { piece: "body", owner: "i:c" };
  const cup = { piece: "cup", owner: "i:c" };
  let r = nextClick(null, { kind: "click", t: 1000, hit: stem });
  assert(!r.open, "a first click on the stem picks it and opens nothing");
  r = nextClick(r.pending, { kind: "click", t: 1200, hit: stem });
  assert(r.open, "a second click on the stem 200 ms later opens it");
  r = nextClick(r.pending, { kind: "click", t: 1350, hit: stem });
  assert(!r.open, "…and a third click is the first of a new pair");

  let q = nextClick(null, { kind: "click", t: 0, hit: stem });
  q = nextClick(q.pending, { kind: "click", t: 150, hit: cup });
  assert(!q.open, "two clicks on two parts pick twice and open nothing");
  q = nextClick(null, { kind: "click", t: 0, hit: stem });
  q = nextClick(q.pending, { kind: "click", t: 150, hit: { piece: "body", owner: "i:other" } });
  assert(!q.open, "…nor the same part of another body");

  let d = nextClick(null, { kind: "click", t: 0, hit: stem });
  d = nextClick(d.pending, { kind: "drag" });
  d = nextClick(d.pending, { kind: "click", t: 120, hit: stem });
  assert(!d.open, "a drag between the two clicks opens nothing");

  let s = nextClick(null, { kind: "click", t: 0, hit: stem });
  s = nextClick(s.pending, { kind: "click", t: DOUBLE_CLICK_MS + 1, hit: stem });
  assert(!s.open, `two clicks more than ${DOUBLE_CLICK_MS} ms apart open nothing`);
  let e = nextClick(null, { kind: "click", t: 0, hit: null });
  e = nextClick(e.pending, { kind: "click", t: 100, hit: null });
  assert(!e.open, "a double-click on empty space opens nothing");
}

// ── which bodies keep their parts apart, and who owns them ──
{
  const m: MaterialRef = { colour: "#ffffff", kind: "matte" };
  const box = (piece?: string): Part => ({ shape: "box", w: 100, d: 100, h: 100, at: vec3(0, 0, 0), ...(piece === undefined ? {} : { piece }) });
  const once = [{ at: vec3(0, 0, 0), rotationDeg: 0 }];
  const chair = body("i:chair:x", { type: "chair" }, m, [box("seat"), box()], once);
  const item = body("shape-editor-item", { type: "item", id: "shape-editor-item" }, m, [box("frame")], once);
  const ground = body("ground", { type: "ground" }, m, [box()], once);
  const scene: Scene = { nodes: [chair, item, ground, { kind: "emitter", id: "e", at: vec3(0, 0, 0), radiusMm: 10, colour: "#ffffff", strength: 0.4 }], bounds: { minX: 0, minY: 0, maxX: 1, maxY: 1, widthMm: 1, heightMm: 1 }, roofedMm: null, stats: { bodies: 3, instances: 3, emitters: 1 } };
  const kept = keepingPieces(scene).nodes;
  const k = (i: number) => (kept[i] as BodyNode).keepPieces;
  assert(k(0) === true && k(1) === true, "a body with a part a recipe named keeps its parts apart");
  assert(k(2) === undefined, "a body nothing in which is named is left as it was");
  assert(kept[3] === scene.nodes[3], "anything but a body is left alone");

  const drawn = mergeBodies(keepingPieces(scene).nodes.filter((n): n is BodyNode => n.kind === "body"));
  assert(drawn.map((b) => b.owner).join() === "i:chair:x,shape-editor-item,ground", `a drawn body's owner is the builder's tag id, else its own id — read before the merge renames it (${drawn.map((b) => b.owner).join()})`);
  assert(drawn.every((b) => b.id.startsWith("m:")), "…while the drawn id is the merge's");
}

console.log("check:picking — ok");
// Done: leave now. tsx runs this file as CommonJS, so three is loaded through its CJS entry, which
// queues a deprecation notice for the next tick — exiting first keeps the output the check's own
// (as smoke.check.ts does).
process.exit(0);

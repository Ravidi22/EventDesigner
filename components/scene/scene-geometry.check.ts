// The viewer's geometry grouping: the room merges every part of one material into one geometry; the
// one-item scene (BodyNode.keepPieces) keeps the parts a recipe named apart, so a later click can
// say which part it hit. Node-side, no GPU. Run: npm run check:scene-geometry
import { BufferGeometry as Geometry, Float32BufferAttribute, Matrix4, Vector3, type BufferGeometry } from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bevelFor, bodyGeometry, geometrySignature, outlineGeometry, partGeometry, splitTees } from "@/components/scene/scene-geometry";
import { instanceMatrix, mergeBodies } from "@/components/scene/drawn-bodies";
import { vec3, type BodyNode, type LatheRelief, type MaterialRef, type Part } from "@/lib/scene/types";
import { rod } from "@/lib/scene/cage";
import { fittedRound, patternRepeat } from "@/lib/scene/pattern";
import { blobBox, stoneParts } from "@/lib/scene/stone-parts";
import type { CustomStone, StoneShape } from "@/lib/catalog/stones";
import { clothBuild, clothLookMaterial } from "@/lib/scene/tables";
import { ITEM_SCENE_SETTINGS, itemDocument, itemPlan, itemScene } from "@/lib/scene/item-scene";
import { buildScene } from "@/lib/scene/build";
import { withResolved } from "@/lib/studio/catalog-resolver";
import { printBody } from "@/lib/scene/rug-print";
import type { Product } from "@/lib/catalog/types";
import type { Placement } from "@/lib/design-document/types";
import { SKIRT_INSET_MM } from "@/lib/catalog/cloth";
import { SKIRT_FOLD_CLEAR_MM } from "@/lib/scene/cloth";
import { SceneCollector } from "@/lib/scene/collect";
import { envelopeNodes } from "@/lib/scene/envelope";
import { DEFAULT_SETTINGS } from "@/lib/scene/types";
import { eventPlan } from "@/lib/events/plan";
import { emptyDocument } from "@/lib/design-document/types";
import type { VenueStructure } from "@/lib/venues/structure";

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
  // A sweep: a 0.3 m rod along plan +x lies along three's x, 5 mm round, v along it in metres.
  const swept = partGeometry({ shape: "sweep", path: [vec3(0, 0, 0), vec3(300, 0, 0)], r: [5, 5], section: "round", at: vec3(0, 0, 0) });
  swept.computeBoundingBox();
  const sb = swept.boundingBox!;
  assert(near(sb.min.x, 0) && near(sb.max.x, 0.3) && near(sb.max.y, 0.005) && near(sb.max.z, 0.005), "a sweep is a rod in metres, plan x along three x");
  assert(near(range(swept, "y")[1], 0.3), "…its v runs along it in metres");
  assert(swept.getAttribute("normal").count === swept.getAttribute("position").count, "…with normals");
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

// WHICH WAY u AND v RUN ON A PATTERNED PART — the item editor's definition (plan 2, task 7), read in
// the ITEM's frame
// (the body's: three's x across, y up, z the plan's +y — toward a chair's front). A texture's stripes
// are drawn as lines along its v (components/scene/scene-materials.ts fabricTexture), and a pattern's
// "along" is that texture unturned, "around" turned 90° (lib/scene/pattern.ts patternAngle). So v IS
// "along" on every part:
//   - a standing turned part's side: v up (a drum's gores), u round it;
//   - a HORIZONTAL face — a box's top, a cylinder's cap, an extrude's top, a lathe's flat ring: v front
//     to back (z), u side to side (x), planar in the item's frame, so a cap reads straight lines, not
//     rings, and two parts' tops carry one continuous stripe;
//   - a vertical face of a box: v up, u across it;
//   - a lying rod (lib/scene/cage.ts rod): v along its length, u round it — and a torus, a rod bent
//     into a ring, the same: v round the ring, u round the tube.
// A sign is not pinned (a flipped stripe is the same stripe). Only a part in a PATTERNED surface is
// laid this way; every other surface keeps its old UVs exactly (pinned at the end of this block). כיס-אות's San Tropez (scripts/data/
// suppliers/kiss.ts, stSeat — direction "around") reads its stripes off exactly these: its round seat
// (a cylinder's top cap) and its rolled back pad (a rod lying across).
{
  type Axis = "x" | "y" | "z";
  type N = [number, number, number];
  /** The axis a UV coordinate (0 = u, 1 = v) follows over the vertices `keep` takes — the one it is
   *  linear in (|r| > 0.999) — or "none" (it runs round, or follows no single axis). */
  const follows = (b: BodyNode, which: 0 | 1, keep: (n: N, p: N, tri: N) => boolean): Axis | "none" => {
    const g = bodyGeometry(b)[0].geometry;
    const pos = g.getAttribute("position");
    const nor = g.getAttribute("normal");
    const uv = g.getAttribute("uv");
    const rows: { p: Record<Axis, number>; t: number }[] = [];
    for (let i = 0; i < pos.count; i++) {
      const t0 = i - (i % 3); // the body's geometry is non-indexed: a triangle is three vertices in a row
      const tri: N = [pos.getY(t0), pos.getY(t0 + 1), pos.getY(t0 + 2)];
      if (!keep([nor.getX(i), nor.getY(i), nor.getZ(i)], [pos.getX(i), pos.getY(i), pos.getZ(i)], tri)) continue;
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
  const STRIPED: MaterialRef = { colour: "#ffffff", kind: "fabric", pattern: { kind: "stripes", colours: ["#000000", "#ffffff"], widthsMm: [30, 40], direction: "along" } };
  /** One part alone in a body drawn in a striped surface (`material` to draw it in another). */
  const one = (part: Part, material: MaterialRef = STRIPED): BodyNode => ({ ...body, material, parts: [{ ...part, piece: undefined, material: undefined }], keepPieces: false }) as BodyNode;
  const up = (n: N) => n[1] > 0.999;
  const down = (n: N) => n[1] < -0.999;
  const front = (n: N) => n[2] > 0.9;
  const right = (n: N) => n[0] > 0.9;
  /** "u … v …" as the pins word it. */
  const uvOf = (b: BodyNode, keep: (n: N, p: N, tri: N) => boolean) => `u ${follows(b, 0, keep)}, v ${follows(b, 1, keep)}`;
  const pin = (b: BodyNode, keep: (n: N, p: N, tri: N) => boolean, want: string, what: string) => {
    const got = uvOf(b, keep);
    assert(got === want, `${what}: ${want} — got ${got}`);
  };
  // A cylinder's caps are horizontal faces: v front to back (along), u side to side (around).
  const seat = one({ shape: "cylinder", rTop: 200, rBottom: 200, h: 50, at: vec3(0, 0, 400), segments: 32 } as Part);
  pin(seat, up, "u x, v z", "a cylinder's top cap reads as a horizontal face");
  pin(seat, down, "u x, v z", "…and its bottom cap");
  // …in the ITEM's frame: a part turned on the plan keeps its top's stripes front to back.
  const turnedSeat = one({ shape: "cylinder", rTop: 200, rBottom: 200, h: 50, at: vec3(300, 100, 400), rotDeg: 30, segments: 32 } as Part);
  pin(turnedSeat, up, "u x, v z", "a cap of a part turned 30° and moved still runs front to back of the item");
  // A standing cylinder's side: v up (along = gores), u round it (around = rings).
  const side = (n: N) => Math.abs(n[1]) < 0.1;
  pin(seat, side, "u none, v y", "a standing cylinder's side: u round it, v up");
  // A box: its top (and bottom) as the cap; its front and side faces v up, u across.
  const slab = one({ shape: "box", w: 400, d: 300, h: 200, at: vec3(0, 0, 0) } as Part);
  pin(slab, up, "u x, v z", "a box's top: u side to side, v front to back");
  pin(slab, down, "u x, v z", "a box's bottom: the same");
  pin(one({ shape: "box", w: 400, d: 300, h: 200, at: vec3(0, 0, 0), rotDeg: 90 } as Part), up, "u x, v z", "a box turned a quarter on the plan: its top still front to back of the item");
  pin(slab, front, "u x, v y", "a box's front face: u across, v up");
  pin(slab, right, "u z, v y", "a box's side face: u across it, v up");
  // An extrude's top and a lathe's flat top are horizontal faces too.
  const prism = one({ shape: "extrude", outline: { outline: [{ x: -200, y: -150 }, { x: 200, y: -150 }, { x: 0, y: 150 }] }, h: 100, at: vec3(0, 0, 0) } as unknown as Part);
  pin(prism, up, "u x, v z", "an extrude's top: u side to side, v front to back");
  const drum = one({ shape: "lathe", profile: [{ r: 0, z: 0 }, { r: 300, z: 0 }, { r: 300, z: 400 }, { r: 0, z: 400 }], at: vec3(0, 0, 0), segments: 32 } as Part);
  // (the top disc's TRIANGLES: its rim vertices are shared with the side, which keeps v up)
  const topDisc = (_n: N, _p: N, tri: N) => tri.every((y) => Math.abs(y - 0.4) < 1e-6);
  pin(drum, topDisc, "u x, v z", "a lathe's flat top: a horizontal face, straight lines — not rings");
  // A rod lying across (the pad chair's rolled back, from −x to +x): v along the rod, u round it.
  const pad = one(rod(vec3(-180, -200, 800), vec3(180, -200, 800), 80, STRIPED, 20));
  const padSide = (n: N) => Math.abs(n[0]) < 0.1;
  pin(pad, padSide, "u none, v x", "a lying rod's side: v along the rod, u round it");
  // …and lying the other way (front to back): v still along it.
  const rail = one(rod(vec3(0, -200, 500), vec3(0, 200, 500), 30, STRIPED, 20));
  pin(rail, (n) => Math.abs(n[2]) < 0.1, "u none, v z", "a rod lying front to back: v along the rod");
  // An ODD count round a lying rod puts one facet flat on top (a cage's rings, lib/scene/cage.ts —
  // rod(…, 5)): its two triangles are level, but it is the rod's SIDE — v stays along the rod.
  const wire = one(rod(vec3(-180, 0, 500), vec3(180, 0, 500), 20, STRIPED, 5));
  const topFacet = (_n: N, p: N, tri: N) => p[1] > 0.5 && tri.every((y) => Math.abs(y - tri[0]) < 1e-6);
  // (across one flat facet "round the rod" is a straight run across it — front to back here)
  pin(wire, topFacet, "u z, v x", "a 5-sided rod lying across: its level top facet is side — v along the rod, u round it");
  // A torus is a rod bent into a ring: v round the ring (its length), u round the tube.
  const hoop = bodyGeometry(one({ shape: "torus", r: 400, tube: 30, at: vec3(0, 0, 0), segments: 48 } as Part))[0].geometry;
  const [, hv1] = range(hoop, "y");
  const [, hu1] = range(hoop, "x");
  assert(near(hv1, 2 * Math.PI * 0.4) && near(hu1, 2 * Math.PI * 0.03), `a torus: v round the ring (${hv1}), u round the tube (${hu1})`);

  // The repeat stays a whole number round a turned part: a stripe fitted round a lathe
  // (lib/scene/pattern.ts fittedRound, at its widest circle) goes a whole number of times round the
  // lathe's u — so the seam falls between two repeats. (A LATHE only: a cylinder's or a rod's stripes
  // are not fitted — fittedPart takes lathes alone — so `along` on one may show a seam.)
  const profile = [{ r: 150, z: 0 }, { r: 230, z: 300 }, { r: 120, z: 450 }];
  const gores: MaterialRef = { colour: "#ffffff", kind: "fabric", pattern: { kind: "stripes", colours: ["#000000", "#ffffff"], widthsMm: [30, 40], direction: "along" } };
  const fitted = fittedRound(gores, profile);
  const repeatM = fitted.pattern?.kind === "stripes" ? fitted.pattern.widthsMm.reduce((a, b) => a + b, 0) / 1000 : 0;
  const [lu0, lu1] = range(partGeometry({ shape: "lathe", profile, at: vec3(0, 0, 0) } as Part), "x");
  const turns = (lu1 - lu0) / repeatM;
  assert(repeatM > 0 && Math.abs(turns - Math.round(turns)) < 1e-6, `a fitted stripe goes round a lathe a whole number of times (${turns})`);

  // A surface with NO pattern — wood, marble, a photo, a colour — keeps the UVs it always had, axes
  // and origin: a cylinder's cap three's polar map (u front to back, v side to side, centred on the
  // cap, ±r), a box's top u across from its corner (0..w) and v front to back (0..d), a torus u round
  // the ring — even on a part turned on the plan.
  const WOOD: MaterialRef = { colour: "#8b5a2b", kind: "matte", texture: "wood" };
  const plainSeat = one({ shape: "cylinder", rTop: 200, rBottom: 200, h: 50, at: vec3(300, 100, 400), segments: 32 } as Part, WOOD);
  pin(plainSeat, up, "u z, v x", "a plain cylinder's top cap keeps three's polar axes");
  const capUv = (b: BodyNode) => {
    const g = bodyGeometry(b)[0].geometry;
    const nor = g.getAttribute("normal");
    const uv = g.getAttribute("uv");
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let i = 0; i < uv.count; i++) {
      if (nor.getY(i) < 0.999) continue;
      u0 = Math.min(u0, uv.getX(i)); u1 = Math.max(u1, uv.getX(i)); v0 = Math.min(v0, uv.getY(i)); v1 = Math.max(v1, uv.getY(i));
    }
    return [u0, u1, v0, v1];
  };
  const [cu0, cu1, cv0, cv1] = capUv(plainSeat);
  assert(near(cu0, -0.2) && near(cu1, 0.2) && Math.abs(cv0 + 0.2) < 1e-3 && Math.abs(cv1 - 0.2) < 1e-3, `…and its origin: centred on the cap, ±r (${cu0}..${cu1}, ${cv0}..${cv1})`);
  const plainSlab = one({ shape: "box", w: 400, d: 300, h: 200, at: vec3(500, 200, 0), rotDeg: 90 } as Part, WOOD);
  pin(plainSlab, (n) => Math.abs(n[1]) > 0.999 && n[1] > 0, "u z, v x", "a plain box turned a quarter keeps its top's own axes (its grain along its own width)");
  const [bu0, bu1, bv0, bv1] = capUv(plainSlab);
  assert(near(bu0, 0) && near(bu1, 0.4) && near(bv0, 0) && near(bv1, 0.3), `…and its origin: 0..w across, 0..d deep, from its corner (${bu0}..${bu1}, ${bv0}..${bv1})`);
  const plainHoop = bodyGeometry(one({ shape: "torus", r: 400, tube: 30, at: vec3(0, 0, 0), segments: 48 } as Part, WOOD))[0].geometry;
  assert(near(range(plainHoop, "x")[1], 2 * Math.PI * 0.4) && near(range(plainHoop, "y")[1], 2 * Math.PI * 0.03), "a plain torus keeps u round the ring, v round the tube");
}

// HOLES AND BEVELS ON A PANEL, A BEVEL ON AN EXTRUDE (plan 2026-12-11 part shapes 4, Task 2): a bevel
// chamfers the two faces and keeps the silhouette as drawn and the thickness as given; a FLAT panel cuts
// its holes. Read in the part's own frame (three: x across, y up, z the thickness — the front +z).
{
  type PanelPart = Extract<Part, { shape: "panel" }>;
  type Box = { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } };
  const bbox = (g: ReturnType<typeof partGeometry>): Box => {
    g.computeBoundingBox();
    return g.boundingBox as Box;
  };
  const sameBox = (a: Box, b: Box, tol = 1e-6) => (["x", "y", "z"] as const).every((k) => Math.abs(a.min[k] - b.min[k]) < tol && Math.abs(a.max[k] - b.max[k]) < tol);
  /** The front (or back) cap's triangles: every vertex on the face's outermost plane. */
  const capTriangles = (g: ReturnType<typeof partGeometry>, which: "front" | "back") => {
    const flat = g.index ? g.toNonIndexed() : g;
    const pos = flat.getAttribute("position");
    const z = which === "front" ? bbox(flat).max.z : bbox(flat).min.z;
    const tris: [number, number, number][][] = [];
    for (let i = 0; i + 2 < pos.count; i += 3) {
      const t = [0, 1, 2].map((k) => [pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k)] as [number, number, number]);
      if (t.every((p) => Math.abs(p[2] - z) < 1e-9)) tris.push(t);
    }
    return tris;
  };
  const area2 = (t: [number, number, number][]) => (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]);
  const square = (half: number) => [{ x: -half, y: -half }, { x: half, y: -half }, { x: half, y: half }, { x: -half, y: half }];
  const plate: PanelPart = { shape: "panel", face: [{ outline: square(50) }], widthMm: 100, faceHeightMm: 100, thicknessMm: 20, bendDeg: 0, at: vec3(0, 0, 0) };
  const plain = partGeometry(plate);
  const bevelled = partGeometry({ ...plate, bevel: { mm: 5, segments: 1 } });
  assert(sameBox(bbox(plain), bbox(bevelled)), "a bevelled panel keeps its silhouette and its thickness (the same box)");
  const front = capTriangles(bevelled, "front").flat();
  const capW = Math.max(...front.map((p) => p[0])) - Math.min(...front.map((p) => p[0]));
  assert(Math.abs(capW - 0.09) < 1e-6, `…its front face is the outline 5 mm in (${(capW * 1000).toFixed(2)} mm of 100)`);
  const rounded = partGeometry({ ...plate, bevel: { mm: 5, segments: 3 } });
  assert(sameBox(bbox(plain), bbox(rounded)) && rounded.getAttribute("position").count > bevelled.getAttribute("position").count, "a rounded bevel: the same box, more segments");
  const over = partGeometry({ ...plate, bevel: { mm: 15, segments: 1 } });
  assert(sameBox(bbox(plain), bbox(over)), "a bevel deeper than half the thickness is cut back: the thickness stays");
  // A hole in a flat panel: the front cap is the square less the hole.
  const holed = partGeometry({ ...plate, holes: [{ outline: square(20) }] });
  const capArea = capTriangles(holed, "front").reduce((s, t) => s + Math.abs(area2(t)) / 2, 0);
  assert(Math.abs(capArea - (0.1 * 0.1 - 0.04 * 0.04)) < 1e-8, `a panel's hole is cut out of its face (${(capArea * 1e6).toFixed(0)} mm² of ${(0.1 * 0.1 - 0.04 * 0.04) * 1e6})`);
  assert(sameBox(bbox(plain), bbox(holed)), "…and the panel keeps its box");
  const both = partGeometry({ ...plate, holes: [{ outline: square(20) }], bevel: { mm: 3, segments: 2 } });
  assert(sameBox(bbox(plain), bbox(both)) && capTriangles(both, "front").length > 0, "a panel with a hole and a bevel");
  // Two face outlines: each hole is cut from the outline round it.
  const pair = partGeometry({ ...plate, face: [{ outline: square(50).map((p) => ({ x: p.x - 100, y: p.y })) }, { outline: square(50).map((p) => ({ x: p.x + 100, y: p.y })) }], holes: [{ outline: square(20).map((p) => ({ x: p.x + 100, y: p.y })) }] });
  const pairArea = capTriangles(pair, "front").reduce((s, t) => s + Math.abs(area2(t)) / 2, 0);
  assert(Math.abs(pairArea - (2 * 0.01 - 0.0016)) < 1e-8, `two face outlines: the hole cut from the one round it only (${(pairArea * 1e6).toFixed(0)} mm²)`);
  // A bent panel ignores both (its slabs would be chamfered at every cut across it).
  const bent: PanelPart = { ...plate, bendDeg: 40, widthMm: 100 };
  const bentPlain = partGeometry(bent).getAttribute("position").array;
  const bentBoth = partGeometry({ ...bent, holes: [{ outline: square(20) }], bevel: { mm: 5, segments: 2 } }).getAttribute("position").array;
  assert(bentPlain.length === bentBoth.length && bentPlain.every((v, i) => v === bentBoth[i]), "a bent panel ignores its holes and bevel");
  // The cache key tells them apart, and an absent field keys as today.
  const sig = (parts: Part[]) => geometrySignature({ ...body, parts } as BodyNode);
  assert(sig([plate]) === sig([{ ...plate, holes: undefined, bevel: undefined }]), "absent holes and bevel key as today");
  assert(sig([plate]) !== sig([{ ...plate, bevel: { mm: 5, segments: 1 } }]) && sig([plate]) !== sig([{ ...plate, holes: [{ outline: square(20) }] }]), "a bevel or a hole is in the cache key");

  // An extrude's bevel: the plan outline and the height kept, its top the outline moved in.
  const slabPart = { shape: "extrude", outline: { outline: square(50) }, h: 40, at: vec3(0, 0, 0) } as Part;
  const slabBev = { ...slabPart, bevel: { mm: 4, segments: 3 } } as Part;
  const sb0 = bbox(partGeometry(slabPart));
  const sb1 = bbox(partGeometry(slabBev));
  assert(sameBox(sb0, sb1) && Math.abs(sb1.min.y) < 1e-9 && Math.abs(sb1.max.y - 0.04) < 1e-9, "a bevelled extrude: the same box, from 0 to its height");
  const topXs: number[] = [];
  {
    const pos = partGeometry(slabBev).getAttribute("position");
    for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getY(i) - 0.04) < 1e-9) topXs.push(pos.getX(i));
  }
  assert(Math.abs(Math.max(...topXs) - Math.min(...topXs) - 0.092) < 1e-6, "…its top the outline 4 mm in");
  assert(sig([slabPart]) !== sig([slabBev]), "…and the bevel is in the cache key");

  // EVERY STONE's cap: no triangle turned over (three triangulates the outline as drawn and moves its
  // corners in — lib/scene/stone-parts.ts capFits), and its box the stone's.
  const CRYSTAL: MaterialRef = { colour: "#f4f6ff", kind: "crystal" };
  const leaf: CustomStone = { id: "leaf", name: "עלה", outline: [{ x: 0, y: 0 }, { x: 15, y: -20 }, { x: 0, y: -60 }, { x: -15, y: -20 }], thicknessMm: 6, facet: "cut", hang: "top" };
  for (const shape of ["octagon", "pear", "drop", "square", "star", "custom"] as StoneShape[]) {
    for (const size of [14, 80]) {
      const p = stoneParts(shape === "custom" ? { shape, sizeMm: size, customId: "leaf" } : { shape, sizeMm: size }, vec3(0, 0, 0), 0, 0, CRYSTAL, [leaf], 0)[0] as PanelPart;
      const g = partGeometry(p);
      const fr = capTriangles(g, "front");
      const bk = capTriangles(g, "back");
      assert(!!p.bevel && fr.length > 0 && fr.every((t) => area2(t) > 0) && bk.every((t) => area2(t) < 0), `${shape} ${size}: a bevelled stone's caps face out, none turned over (${fr.length} + ${bk.length})`);
      const b = bbox(g);
      assert(Math.abs((b.max.y - b.min.y) * 1000 - size) < 0.01 && Math.abs((b.max.z - b.min.z) * 1000 - p.thicknessMm) < 0.01, `${shape} ${size}: built ${((b.max.y - b.min.y) * 1000).toFixed(2)} high, ${((b.max.z - b.min.z) * 1000).toFixed(2)} thick`);
    }
  }
  // A k9's box as lib/scene reads it (blobBox) is three's own, to a thousandth of a millimetre.
  for (const seed of [1, 2, 7, 99]) {
    for (const detail of [1, 3]) {
      const part = { shape: "blob", r: 30, at: vec3(0, 0, 0), seed, lumps: 4, rough: 0.3, squash: 1.2, detail } as Extract<Part, { shape: "blob" }>;
      const tb = bbox(partGeometry(part));
      const lb = blobBox(part);
      // three (x, y up, z) is the plan's (x, z up, y).
      const d = Math.max(
        Math.abs(tb.min.x * 1000 - lb.min.x), Math.abs(tb.max.x * 1000 - lb.max.x),
        Math.abs(tb.min.z * 1000 - lb.min.y), Math.abs(tb.max.z * 1000 - lb.max.y),
        Math.abs(tb.min.y * 1000 - lb.min.z), Math.abs(tb.max.y * 1000 - lb.max.z),
      );
      assert(d < 1e-3, `a blob (seed ${seed}, detail ${detail}): blobBox is three's box (off by ${d.toExponential(1)} mm)`);
    }
  }
  const lat = patternRepeat({ kind: "lattice" });
  assert(lat.wMm === 40 && lat.hMm === 40, "a lattice repeats every 40 mm");
}

// ── the picked part's outline shell (outlineGeometry) ───────────────────────────────────────────
// drei's Outlines pushes every corner of a BackSide copy a few screen pixels along its normal as
// projected; a face triangle that faces the camera before the push and away after it is drawn ON the
// face, at the face's own depth — the dotted line Task 8 saw on a round back with an opening. Seen
// orthographically, pitched down and turned: count the flat face's triangles that fold.
{
  const folds = (g: BufferGeometry, pushMm: number): number => {
    const pos = g.getAttribute("position");
    const nor = g.getAttribute("normal");
    const v = new Vector3();
    const nv = new Vector3();
    let n = 0;
    for (const pitch of [-20, 0, 10, 20, 30, 45, 70])
      for (const yaw of [0, 25, -40, 70, 180]) {
        const view = new Matrix4().makeRotationX((pitch * Math.PI) / 180).multiply(new Matrix4().makeRotationY((yaw * Math.PI) / 180));
        for (let k = 0; k + 2 < pos.count; k += 3) {
          // The flat faces only: a slab cut in three's x/y, its faces at one z.
          if (Math.abs(pos.getZ(k) - pos.getZ(k + 1)) > 1e-7 || Math.abs(pos.getZ(k) - pos.getZ(k + 2)) > 1e-7) continue;
          const at: number[][] = [];
          const pushed: number[][] = [];
          for (let j = 0; j < 3; j++) {
            v.fromBufferAttribute(pos, k + j).applyMatrix4(view).multiplyScalar(1000);
            nv.fromBufferAttribute(nor, k + j).transformDirection(view);
            const l = Math.hypot(nv.x, nv.y) || 1;
            at.push([v.x, v.y]);
            pushed.push([v.x + (nv.x / l) * pushMm, v.y + (nv.y / l) * pushMm]);
          }
          const cross = (q: number[][]) => (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]);
          if (cross(at) > 0 && cross(pushed) < 0) n++;
        }
      }
    return n;
  };
  // A round back 450 across, 40 thick, a rounded edge, an oval opening low in it: earcut fans the face
  // from a corner at the bottom up to the opening.
  const ring = (cx: number, cy: number, rx: number, ry: number, k: number) => Array.from({ length: k }, (_, i) => ({ x: cx + rx * Math.cos((2 * Math.PI * i) / k), y: cy + ry * Math.sin((2 * Math.PI * i) / k) }));
  const back: Part = { shape: "panel", face: [{ outline: ring(0, -225, 225, 225, 48) }], holes: [{ outline: ring(0, -270, 40, 68, 24) }], widthMm: 450, faceHeightMm: 450, thicknessMm: 40, bendDeg: 0, bevel: { mm: 8, segments: 3 }, at: vec3(0, 0, 0) };
  const g = partGeometry(back);
  const before = g.getAttribute("normal").array.slice();
  const creased = toCreasedNormals(g.clone(), Math.PI);
  const shell = outlineGeometry(g);
  assert(folds(creased, 4) > 0, `(the fixture shows it: on three's creased normals ${folds(creased, 4)} slivers fold)`);
  assert(folds(shell, 3) === 0 && folds(shell, 6) === 0 && folds(shell, 12) === 0, "a round back with an opening: no triangle of its face folds in the outline shell, from any side");
  const seat = outlineGeometry(partGeometry({ shape: "extrude", outline: { outline: ring(0, 0, 225, 225, 48) }, h: 40, bevel: { mm: 8, segments: 3 }, at: vec3(0, 0, 0) }).rotateX(Math.PI / 2));
  assert(folds(seat, 6) === 0, "…nor a round seat's, from above");
  assert(shell !== g && g.getAttribute("normal").array.every((x, i) => x === before[i]), "the part's own geometry is left as it was (the shell is a new one)");
  assert(shell.getAttribute("position").count === g.getAttribute("position").count && !shell.index, "…the same triangles, unindexed");
  const cube = outlineGeometry(partGeometry({ shape: "box", w: 100, d: 100, h: 100, at: vec3(0, 0, 0) }));
  const cp = cube.getAttribute("position");
  const cn = cube.getAttribute("normal");
  let corners = true;
  for (let i = 0; i < cp.count; i++) {
    const want = new Vector3(Math.sign(cp.getX(i)), Math.sign(cp.getY(i) - 0.05), Math.sign(cp.getZ(i))).normalize();
    if (new Vector3().fromBufferAttribute(cn, i).distanceTo(want) > 1e-6) corners = false;
  }
  assert(corners, "a box: every corner pushed straight out along its diagonal (the shell closes over a hard edge)");
  const empty = outlineGeometry(partGeometry({ shape: "extrude", outline: { outline: [] }, h: 10, at: vec3(0, 0, 0) }));
  assert(!empty.getAttribute("position"), "nothing to outline: an empty shell");
}

// A relief across a seam (PR #70 review, #4): a lamp's traced base split into its foot and its stem keeps
// the WHOLE body's frame on both halves (LatheRelief.whole), so the pattern runs on across the seam as
// the one lathe pressed it — every vertex of each half where the joined lathe puts it.
{
  const profile = [{ r: 0, z: 0 }, { r: 90, z: 0 }, { r: 92, z: 40 }, { r: 60, z: 120 }, { r: 28, z: 200 }, { r: 22, z: 300 }, { r: 30, z: 420 }, { r: 0, z: 420 }];
  const seam = 4;
  for (const kind of ["ribbed", "fluted", "cut", "hobnail", "swirl"] as const) {
    const relief = { kind, count: 12, depthMm: 5 };
    const lathe = (q: typeof profile, r: object): Part => ({ shape: "lathe", profile: q, at: vec3(0, 0, 0), segments: 32, relief: r as never });
    const whole = { z0: 0, height: 420, rMax: 92 };
    const pos = (p: Part) => {
      const a = partGeometry(p).getAttribute("position");
      return Array.from({ length: a.count }, (_, i) => [a.getX(i), a.getY(i), a.getZ(i)]);
    };
    // The joined lathe's vertices by (angle, height) — the halves' rows are its rows (resampled per segment).
    // (Two points of the profile at one height — a flat foot's centre and its rim — share a key: left out.)
    const joined = new Map<string, number[]>();
    const twice = new Set<string>();
    const keyOf = (v: number[]) => `${Math.round(Math.atan2(v[0], v[2]) * 1e4)}|${Math.round(v[1] * 1e6)}`;
    for (const v of pos(lathe(profile, relief))) {
      const k = keyOf(v);
      if (joined.has(k) && Math.hypot(...joined.get(k)!.map((x, i) => x - v[i])) > 1e-9) twice.add(k);
      joined.set(k, v);
    }
    let worst = 0;
    let missing = 0;
    for (const half of [profile.slice(0, seam + 1), profile.slice(seam)]) {
      for (const v of pos(lathe(half, { ...relief, whole }))) {
        if (twice.has(keyOf(v))) continue;
        const j = joined.get(keyOf(v));
        if (!j) {
          missing++;
          continue;
        }
        worst = Math.max(worst, Math.hypot(v[0] - j[0], v[1] - j[1], v[2] - j[2]));
      }
    }
    assert(missing === 0 && worst < 1e-6, `relief ${kind}: the foot and the stem split at a seam, each pressed in the whole body's frame, are the joined lathe vertex for vertex (worst ${(worst * 1000).toFixed(4)} mm, ${missing} unmatched)`);
  }
  const plainBody = { ...body, parts: [{ shape: "lathe", profile, at: vec3(0, 0, 0), relief: { kind: "swirl", count: 12, depthMm: 5 } }] } as BodyNode;
  const framedBody = { ...body, parts: [{ shape: "lathe", profile, at: vec3(0, 0, 0), relief: { kind: "swirl", count: 12, depthMm: 5, whole: { z0: 0, height: 840, rMax: 92 } } }] } as BodyNode;
  assert(geometrySignature(plainBody) !== geometrySignature(framedBody), "relief: the cache tells a half pressed in its whole body's frame from a lathe pressed in its own");
}

// --- bevels (EVE-106): an edge rounded, the outline and the height kept exactly ---
{
  const sizeOf = (p: Part) => {
    const g = partGeometry(p);
    g.computeBoundingBox();
    const b = g.boundingBox!;
    const tris = (g.index ? g.index.count : g.getAttribute("position").count) / 3;
    return { x: b.max.x - b.min.x, y: b.max.y - b.min.y, z: b.max.z - b.min.z, y0: b.min.y, tris };
  };
  const close = (a: number, b: number) => Math.abs(a - b) < 1e-5;
  const rect = { outline: [{ x: -900, y: -400 }, { x: 900, y: -400 }, { x: 900, y: 400 }, { x: -900, y: 400 }] };
  const sharpTop = sizeOf({ shape: "extrude", outline: rect, h: 30, at: vec3(0, 0, 0) });
  const roundTop = sizeOf({ shape: "extrude", outline: rect, h: 30, at: vec3(0, 0, 0), bevelMm: 8 });
  assert(close(roundTop.x, 1.8) && close(roundTop.z, 0.8) && close(roundTop.y, 0.03) && close(roundTop.y0, 0), `bevel: a table top keeps its 1800 × 800 × 30 and its base at 0 (${roundTop.x} × ${roundTop.z} × ${roundTop.y} from ${roundTop.y0})`);
  assert(roundTop.tris > sharpTop.tris && roundTop.tris < sharpTop.tris * 8, `bevel: a rounded top costs a few more triangles (${sharpTop.tris} → ${roundTop.tris})`);
  const box = sizeOf({ shape: "box", w: 2000, d: 500, h: 40, at: vec3(0, 0, 0), bevelMm: 12 });
  assert(close(box.x, 2) && close(box.z, 0.5) && close(box.y, 0.04) && close(box.y0, 0), `bevel: a bar counter box keeps its size (${box.x} × ${box.z} × ${box.y})`);
  const holed = sizeOf({ shape: "extrude", outline: rect, holes: [{ outline: [{ x: -100, y: -100 }, { x: 100, y: -100 }, { x: 100, y: 100 }, { x: -100, y: 100 }] }], h: 40, at: vec3(0, 0, 0), bevelMm: 12 });
  const holedSharp = sizeOf({ shape: "extrude", outline: rect, holes: [{ outline: [{ x: -100, y: -100 }, { x: 100, y: -100 }, { x: 100, y: 100 }, { x: -100, y: 100 }] }], h: 40, at: vec3(0, 0, 0) });
  assert(holed.tris === holedSharp.tris, "bevel: a part with a hole is built sharp");
  assert(bevelFor(12, 40, 2000) === 12 && near(bevelFor(12, 30, 2000), 10) && bevelFor(12, 40, 20) === 5 && bevelFor(undefined, 40, 2000) === 0 && bevelFor(12, 2, 2000) === 0, "bevel: held to a third of the height, a quarter of the narrower side, none under 1 mm");
  const top: Part = { shape: "extrude", outline: rect, h: 30, at: vec3(0, 0, 0) };
  const sharpBody = { ...body, parts: [top] } as BodyNode;
  const roundBody = { ...body, parts: [{ ...top, bevelMm: 8 }] } as BodyNode;
  assert(geometrySignature(sharpBody) !== geometrySignature(roundBody), "bevel: the cache tells a rounded top from a sharp one");
}

// A lathe split out of one (a vase's foot and its outside — LatheRelief.whole, plan 2026-12-16 part shapes 7,
// G11): each half pressed in the whole's frame gives exactly the vertices of the whole with the seam's ring
// added — its zones, its pattern and its lip where they were, the lip shaped on the upper half alone.
{
  const goblet = [{ r: 0, z: 0 }, { r: 62, z: 0 }, { r: 62, z: 2 }, { r: 20, z: 6 }, { r: 9, z: 10 }, { r: 7, z: 60 }, { r: 12, z: 64 }, { r: 8, z: 70 }, { r: 30, z: 90 }, { r: 62, z: 120 }, { r: 100, z: 150 }, { r: 94, z: 150 }];
  // The seam's ring, read off the line between z 70 and z 90.
  const ring = { r: 8 + (22 * (80 - 70)) / 20, z: 80 };
  const ringed = [...goblet.slice(0, 8), ring, ...goblet.slice(8)];
  const foot = ringed.slice(0, 9);
  const bowl = ringed.slice(8);
  const frame = { z0: 0, height: 150, rMax: 100 };
  const points = (g: BufferGeometry): Set<string> => {
    const pos = g.getAttribute("position");
    const out = new Set<string>();
    for (let i = 0; i < pos.count; i++) out.add(`${pos.getX(i).toFixed(6)},${pos.getY(i).toFixed(6)},${pos.getZ(i).toFixed(6)}`);
    return out;
  };
  const lathe = (profile: { r: number; z: number }[], relief: LatheRelief): Part => ({ shape: "lathe", profile, at: vec3(0, 0, 0), segments: 48, relief });
  for (const relief of [
    { kind: "ribbed", count: 24, depthMm: 1.8, zMin: 0.45, zMax: 0.96, rim: "scalloped", rimCount: 12 },
    { kind: "cut", count: 14, depthMm: 2 },
    { kind: "hobnail", count: 18, depthMm: 2.4, zMin: 0.05 },
  ] as LatheRelief[]) {
    const whole = points(partGeometry(lathe(ringed, relief)));
    const halves = new Set([...points(partGeometry(lathe(foot, { ...relief, whole: frame }))), ...points(partGeometry(lathe(bowl, { ...relief, whole: frame })))]);
    const missing = [...whole].filter((p) => !halves.has(p)).length;
    const extra = [...halves].filter((p) => !whole.has(p)).length;
    assert(missing === 0 && extra === 0, `a ${relief.kind}${relief.rim ? ` ${relief.rim}` : ""} lathe split at a ring and pressed in the whole's frame IS the whole with that ring (${whole.size} points; ${missing} missing, ${extra} extra)`);
    const own = points(partGeometry(lathe(foot, relief)));
    assert([...own].some((p) => !whole.has(p)), `…which the foot pressed in its OWN frame is not (${relief.kind})`);
  }
  const framed = { ...body, parts: [lathe(foot, { kind: "ribbed", count: 24, depthMm: 1.8, whole: frame })] } as BodyNode;
  const unframed = { ...body, parts: [lathe(foot, { kind: "ribbed", count: 24, depthMm: 1.8 })] } as BodyNode;
  assert(geometrySignature(framed) !== geometrySignature(unframed), "the cache tells a half pressed in its whole's frame from one pressed in its own");
}

{
  // A zoned relief on a profile whose only points sit on the zone's ends (Decor 002's bottle, fix cycle
  // 2 R1): the ribs must still be pressed between them, not faded to nothing at both rows.
  const bottle: Part = { shape: "lathe", profile: [{ r: 40, z: 0 }, { r: 40, z: 300 }], at: vec3(0, 0, 0), segments: 48, relief: { kind: "ribbed", count: 12, depthMm: 3, zMin: 0, zMax: 1 } } as Part;
  const pos = partGeometry(bottle).getAttribute("position");
  let most = 0;
  for (let i = 0; i < pos.count; i++) most = Math.max(most, Math.hypot(pos.getX(i), pos.getZ(i)) * 1000 - 40);
  assert(most > 2, `a zoned rib on a two-point profile is pressed (${most.toFixed(2)} mm out at most)`);
}

{
  // …and its resampling adds no row inside the lip's own last segment: a 9 mm scalloped crown on a
  // zoned bowl (Decor J251011) dropped by less than 2 mm when a row landed just under the rim (R3).
  const bowl: Part = {
    shape: "lathe", profile: [{ r: 0, z: 0 }, { r: 60, z: 10 }, { r: 140, z: 60 }, { r: 145, z: 90 }], at: vec3(0, 0, 0), segments: 48,
    relief: { kind: "fluted", count: 24, depthMm: 3.2, rim: "scalloped", rimCount: 24, rimDepthMm: 9, zMin: 0.06, zMax: 0.98 },
  } as Part;
  const pos = partGeometry(bowl).getAttribute("position");
  let low = Infinity;
  for (let i = 0; i < pos.count; i++) if (Math.hypot(pos.getX(i), pos.getZ(i)) * 1000 > 144) low = Math.min(low, pos.getY(i) * 1000);
  assert(90 - low > 8, `a zoned bowl's scalloped crown keeps its depth (${(90 - low).toFixed(2)} mm of 9)`);
}

{
  // The same bowl listed TOP-DOWN (PR #89 review): its lip is its FIRST segment, and the resampling
  // must leave it whole too, or the crown flattens as J251011's did.
  const bowl: Part = {
    shape: "lathe", profile: [{ r: 145, z: 90 }, { r: 140, z: 60 }, { r: 60, z: 10 }, { r: 0, z: 0 }], at: vec3(0, 0, 0), segments: 48,
    relief: { kind: "fluted", count: 24, depthMm: 3.2, rim: "scalloped", rimCount: 24, rimDepthMm: 9, zMin: 0.06, zMax: 0.98 },
  } as Part;
  const pos = partGeometry(bowl).getAttribute("position");
  let low = Infinity;
  for (let i = 0; i < pos.count; i++) if (Math.hypot(pos.getX(i), pos.getZ(i)) * 1000 > 144) low = Math.min(low, pos.getY(i) * 1000);
  assert(90 - low > 8, `a zoned bowl listed top-down keeps its scalloped crown (${(90 - low).toFixed(2)} mm of 9)`);
}

{
  // A lathe and a blob in one cloth (Sami 224's feather drum, fix cycle 2 R1): the blob brings a
  // vertex colour, the lathe none — the merge must keep both, never fall back to an empty geometry.
  const drum = {
    kind: "body",
    id: "feathers",
    material: { colour: "#ffffff", kind: "fabric" },
    instances: [],
    tag: { type: "item" },
    parts: [
      { shape: "lathe", profile: [{ r: 100, z: 0 }, { r: 100, z: 200 }], at: vec3(0, 0, 0) },
      { shape: "blob", r: 30, at: vec3(100, 0, 100), seed: 3, lumps: 4, rough: 0.3, squash: 1.2 },
    ],
  } as unknown as BodyNode;
  const lone = partGeometry(drum.parts[0]);
  const lathePoints = (lone.index ? lone.toNonIndexed() : lone).getAttribute("position").count;
  const built = bodyGeometry(drum);
  const count = built[0]?.geometry.getAttribute("position")?.count ?? 0;
  assert(built.length === 1 && count > lathePoints, `a lathe and a coloured blob in one material merge into one geometry holding both (${count} points, the lathe alone ${lathePoints})`);
}

{
  // A tapered skirt's FOLDED surface (EVE-130, PR #97 review): the folds push the cloth in as well as
  // out, so on a clamped table — a 120-deep banquet table's floor line is a thin loop — the front and
  // back of the skirt must still never pass through each other (nor a small round's, its centre).
  // Read off the built geometry, folds and all: row 0 of each column is its rim point.
  const skirtPoints = (fp: Parameters<typeof clothBuild>[0]) => {
    const part = clothBuild(fp, 750, 0, SKIRT_INSET_MM).skirt[0];
    assert(part?.shape === "drape" && !!part.foot, `a ${JSON.stringify(fp)} has a tapered skirt`);
    return partGeometry(part).getAttribute("position");
  };
  const crossing = (fp: Parameters<typeof clothBuild>[0], side: (rim: { x: number; y: number }, p: { x: number; y: number }) => number | null) => {
    const pos = skirtPoints(fp);
    // The grid is (rows + 1) × (N + 1); the first row is the rim, and its last point repeats its first.
    let N = 1;
    while (N < pos.count && !(Math.abs(pos.getX(N) - pos.getX(0)) < 1e-9 && Math.abs(pos.getZ(N) - pos.getZ(0)) < 1e-9 && Math.abs(pos.getY(N) - pos.getY(0)) < 1e-9)) N++;
    const W = N + 1;
    let worst = Infinity;
    for (let i = 0; i < N; i++) {
      const rim = { x: pos.getX(i) * 1000, y: pos.getZ(i) * 1000 };
      for (let j = 1; j * W + i < pos.count; j++) {
        const s = side(rim, { x: pos.getX(j * W + i) * 1000, y: pos.getZ(j * W + i) * 1000 });
        if (s !== null) worst = Math.min(worst, s);
      }
    }
    return worst;
  };
  // 240×120: the long sides' cloth stays on its own side of the centre line.
  const banquet = crossing({ kind: "rect", widthMm: 2400, depthMm: 1200 }, (rim, p) => (Math.abs(rim.y) > 300 ? p.y * Math.sign(rim.y) : null));
  assert(banquet > SKIRT_FOLD_CLEAR_MM / 2, `a 240×120's clamped skirt never folds through its other side (closest ${banquet.toFixed(1)} mm from the centre line)`);
  // A small round: no fold reaches past the centre.
  for (const d of [600, 300]) {
    const round = crossing({ kind: "circle", diameterMm: d }, (rim, p) => (p.x * rim.x + p.y * rim.y) / Math.hypot(rim.x, rim.y));
    assert(round > SKIRT_FOLD_CLEAR_MM / 2, `a ⌀${d / 10}'s clamped skirt never folds through its centre (closest ${round.toFixed(1)} mm)`);
  }
}

// EVE-180: a STRETCHED picture reads as the plan lays it (components/surface-fill.tsx ImageFill): its
// top toward plan −y, its left toward plan −x. A texture's v runs UP the picture (flipY) and plan +y is
// three's +z, so seen from above v is 1 at the shape's −z edge and 0 at its +z edge, u 0 at −x and 1 at
// +x. A catalog rug whose own picture held "R & E" read it backwards in the room and in the product's
// 3D view: v ran with +z. Every kind that wears one is built here through its own builder.
{
  const PIC = "/api/files/0b6f3a52-1c1e-4b52-9f53-1e0c7a1d2b3c/product/7d2a9e14-5b6c-4f1a-8e3d-2c1b0a9f8e7d.png";
  const stretch = { url: PIC, fit: "stretch" as const };
  type Uv = { u: number; v: number };
  const at = (g: BufferGeometry, i: number): Uv => ({ u: g.getAttribute("uv").getX(i), v: g.getAttribute("uv").getY(i) });
  /** Seen from above: the UV at the topmost face's −z, +z, −x and +x extremes (its own vertices — a
   *  box's side faces share its top corners with UVs of their own). */
  const fromAbove = (g: BufferGeometry) => {
    const pos = g.getAttribute("position");
    const nrm = g.getAttribute("normal");
    const up = (i: number) => nrm.getY(i) > 0.99;
    let top = -Infinity;
    for (let i = 0; i < pos.count; i++) if (up(i)) top = Math.max(top, pos.getY(i));
    let far = -1, nearest = -1, left = -1, right = -1;
    for (let i = 0; i < pos.count; i++) {
      if (!up(i) || Math.abs(pos.getY(i) - top) > 1e-6) continue;
      if (far < 0 || pos.getZ(i) < pos.getZ(far)) far = i;
      if (nearest < 0 || pos.getZ(i) > pos.getZ(nearest)) nearest = i;
      if (left < 0 || pos.getX(i) < pos.getX(left)) left = i;
      if (right < 0 || pos.getX(i) > pos.getX(right)) right = i;
    }
    return { far: at(g, far), near: at(g, nearest), left: at(g, left), right: at(g, right) };
  };
  const close = (a: number, b: number) => Math.abs(a - b) < 1e-3;
  /** The plan's reading from above: its far (plan −y) edge toward the picture's top, its left toward the
   *  picture's left — `whole` when the face is the whole box the picture is spread over (a rounded
   *  edge or a smaller top face shows less of it, the same way round). */
  const readsFromAbove = (g: BufferGeometry, what: string, whole = false) => {
    const c = fromAbove(g);
    const turned = c.far.v - c.near.v > 0.3 && c.right.u - c.left.u > 0.3;
    const exact = !whole || (close(c.far.v, 1) && close(c.near.v, 0) && close(c.left.u, 0) && close(c.right.u, 1));
    assert(turned && exact, `${what} reads as the plan draws it: top toward plan −y, left toward −x (v ${c.far.v.toFixed(2)} at −y, ${c.near.v.toFixed(2)} at +y; u ${c.left.u.toFixed(2)} at −x, ${c.right.u.toFixed(2)} at +x)`);
  };
  const pictured = (b: BodyNode, url = PIC) => bodyGeometry(b).find((x) => x.material.image?.url === url)?.geometry;
  const bodyOf = (parts: Part[], material: MaterialRef): BodyNode => ({ kind: "body", id: "p", parts, material, instances: [{ at: vec3(0, 0, 0), rotationDeg: 0 }], tag: { type: "placement" } }) as unknown as BodyNode;
  const row = (over: Partial<Product>): Product => ({ id: "eve180", name: "פריט", category: "other", layer: "floor", dimensions: { widthMm: 3000, depthMm: 2000, heightMm: 10 }, categoryFields: {}, styleTags: [], variants: [], ...over }) as Product;
  const roomBodies = (p: Product) => itemScene(p).scene.nodes.filter((n): n is BodyNode => n.kind === "body");
  const withPicture = (p: Product) => roomBodies(p).map((b) => pictured(b)).find((g) => !!g);

  // 1. A catalog rug's OWN picture (appearance.textureImage, swatchMaterial surfaced) — the bug.
  const rug = withPicture(row({ category: "rugs", appearance: { shape: "rect", content: "none", textureImage: stretch } }));
  assert(!!rug, "a catalog rug's own stretched picture reaches its room");
  if (rug) readsFromAbove(rug, "a catalog rug's own picture", true);
  // 2. A table top's (the outline-drawn kinds share swatchMaterial's surface).
  const table = withPicture(row({ category: "tables", dimensions: { widthMm: 1800, depthMm: 900, heightMm: 750 }, appearance: { shape: "rect", content: "none", textureImage: stretch } }));
  assert(!!table, "a table's own stretched picture reaches its room");
  if (table) readsFromAbove(table, "a table top's picture");
  // 3. An added shape's own picture (the element model's partMaterial).
  const shaped = withPicture(row({ dimensions: { widthMm: 3000, depthMm: 2000, heightMm: 400 }, appearance: { shape: "rect", content: "none", parts: [{ id: "s", shape: "rect", widthMm: 1200, depthMm: 800, x: 600, y: 300, rotation: 0, zMm: 400, heightMm: 20, textureImage: stretch }] } }));
  assert(!!shaped, "an added shape's own stretched picture reaches its room");
  if (shaped) readsFromAbove(shaped, "an added shape's own picture", true);
  // 4. A tablecloth's (clothLookMaterial), on its top.
  const cloth = pictured(bodyOf(clothBuild({ kind: "rect", widthMm: 1800, depthMm: 900 }, 750).top, clothLookMaterial({ colour: "#f2e6e9", image: stretch })));
  assert(!!cloth, "a tablecloth's stretched picture is on its top");
  if (cloth) readsFromAbove(cloth, "a tablecloth's picture", true);
  // 5. A rug's PRINT (the film, in its own frame — right since #101): unchanged.
  const rect = { id: "r", variantId: "rug", layer: "floor", quantity: 1, scale: 1, position: { x: 0, y: 0 }, rotation: 0, print: { url: PIC, xMm: 0, yMm: 0, widthMm: 2000, aspect: 1, rotation: 0 } } as Placement;
  const film = printBody(rect, { widthMm: 2000, depthMm: 2000 }, { at: vec3(0, 0, 0), rotationDeg: 0 }, 12);
  const filmG = film ? pictured(bodyOf(film.parts, film.material)) : undefined;
  assert(!!filmG, "a rug's print is a film with its picture");
  if (filmG) readsFromAbove(filmG, "a rug's print", true);
  // 5b. A print that OVERHANGS the rug is spread over its own frame (imageFrameMm), never over the part
  // the rug clips it to (PR #124's review: a centred print the rug's own size could not tell the two
  // apart). Moved half its width toward +x and half its depth toward +y, only its top-left quarter lies
  // on the rug: u 0 → 0.5 and v 1 → 0.5, not the whole picture squeezed into the quarter.
  const over = printBody({ ...rect, print: { ...rect.print!, xMm: 1000, yMm: 1000 } }, { widthMm: 2000, depthMm: 2000 }, { at: vec3(0, 0, 0), rotationDeg: 0 }, 12);
  const overG = over ? pictured(bodyOf(over.parts, over.material)) : undefined;
  const oc = overG ? fromAbove(overG) : null;
  assert(
    !!oc && close(oc.far.v, 1) && close(oc.near.v, 0.5) && close(oc.left.u, 0) && close(oc.right.u, 0.5),
    `a print half off the rug keeps its own frame: v 1 → 0.5, u 0 → 0.5 (got v ${oc ? `${oc.far.v.toFixed(2)} → ${oc.near.v.toFixed(2)}` : "-"}, u ${oc ? `${oc.left.u.toFixed(2)} → ${oc.right.u.toFixed(2)}` : "-"})`,
  );
  // 6. An item drawn by the element model's fallback in the row's PHOTO (item-context.ts fallbackBody).
  const photo = withPicture(row({ dimensions: { widthMm: 1200, depthMm: 800, heightMm: 900 }, imageUrl: PIC, appearance: { shape: "rect", content: "none", parts: [{ id: "q", shape: "rect", widthMm: 400, depthMm: 400, x: 0, y: 0, rotation: 0, zMm: 900, heightMm: 300 }] } }));
  assert(!!photo, "a fallback item wears its row's photo stretched");
  if (photo) readsFromAbove(photo, "a fallback item's photo, from above");

  // 7. A FRONT panel (a backdrop) — laid from above, its whole face was ONE row of the picture. It is
  // laid on its face, read from its front (plan +y, three +z): top-left u 0 v 1, bottom-right u 1 v 0.
  const fromFront = (g: BufferGeometry) => {
    const pos = g.getAttribute("position");
    const nrm = g.getAttribute("normal");
    let tl = -1, br = -1;
    for (let i = 0; i < pos.count; i++) {
      if (nrm.getZ(i) < 0.99) continue;
      if (tl < 0 || pos.getX(i) - pos.getY(i) < pos.getX(tl) - pos.getY(tl)) tl = i;
      if (br < 0 || pos.getX(i) - pos.getY(i) > pos.getX(br) - pos.getY(br)) br = i;
    }
    return tl < 0 ? null : { tl: at(g, tl), br: at(g, br) };
  };
  const backdrop = (over: Partial<Product["appearance"]>) =>
    withPicture(row({ dimensions: { widthMm: 4000, depthMm: 30, heightMm: 2600 }, appearance: { shape: "rect", content: "none", plane: "front", ...over } }));
  for (const [what, over] of [
    ["a backdrop's own picture", { textureImage: stretch }],
    ["a backdrop layer's own picture", { parts: [{ id: "l", plane: "front", shape: "rect", widthMm: 3200, depthMm: 1600, thicknessMm: 30, x: 0, y: 300, rotation: 0, zMm: 200, textureImage: stretch }] }],
  ] as const) {
    const g = backdrop(over as Partial<Product["appearance"]>);
    const face = g ? fromFront(g) : null;
    assert(!!face && close(face.tl.u, 0) && close(face.tl.v, 1) && close(face.br.u, 1) && close(face.br.v, 0), `${what} reads from the front: top-left u 0 v 1, bottom-right u 1 v 0 (got ${face ? `${face.tl.u.toFixed(2)},${face.tl.v.toFixed(2)} / ${face.br.u.toFixed(2)},${face.br.v.toFixed(2)}` : "no face"})`);
  }
  // 7b. A face whose CURVE bulges past its vertices (a hand-drawn bowed side, a face turned by
  // faceTurnDeg) is spread over the box round its curve, not its corners: a 2 × 2 m face whose top
  // edge bows 400 mm up reached v 1.2 at the bow, and the repeating texture showed a strip of the
  // picture's bottom there (PR #124's review). Every UV on either face stays in 0..1, the bow's top at 1.
  {
    const bow = { x: 0, y: -1600 / 3 }; // a cubic's middle sits ¾ of the way to its control points: 400 mm
    const bowed: Part = {
      shape: "panel",
      face: [{ outline: [{ x: -1000, y: -1000 }, { x: 1000, y: -1000 }, { x: 1000, y: 1000 }, { x: -1000, y: 1000 }], edgeCurves: [{ c1: bow, c2: bow }, null, null, null] }],
      widthMm: 2000,
      faceHeightMm: 2400,
      thicknessMm: 30,
      bendDeg: 0,
      at: vec3(0, 0, 0),
    };
    const g = pictured(bodyOf([bowed], { colour: "#ffffff", kind: "matte", image: stretch }));
    let lo = Infinity, hi = -Infinity, vTop = -Infinity, faces = 0;
    if (g) {
      const nrm = g.getAttribute("normal");
      const uv = g.getAttribute("uv");
      for (let i = 0; i < uv.count; i++) {
        if (Math.abs(nrm.getZ(i)) < 0.99) continue;
        faces++;
        lo = Math.min(lo, uv.getX(i), uv.getY(i));
        hi = Math.max(hi, uv.getX(i), uv.getY(i));
        vTop = Math.max(vTop, uv.getY(i));
      }
    }
    assert(!!g && faces > 0 && lo > -1e-6 && hi < 1 + 1e-6 && close(vTop, 1), `a bowed face's picture stays on it: every UV in 0..1, the bow's top at v 1 (got ${lo.toFixed(3)}..${hi.toFixed(3)}, top v ${vTop.toFixed(3)})`);
  }

  // Unchanged: a TILED picture keeps its UVs in metres (its repeat is laid by the texture), on a rug's
  // top and on a panel's face; a contact shadow's falloff keeps v along +z.
  const tiled = withPicture(row({ category: "rugs", appearance: { shape: "rect", content: "none", textureImage: { url: PIC, fit: "tile", tileMm: 400 } } }));
  const tc = tiled ? fromAbove(tiled) : null;
  assert(!!tc && close(tc.right.u - tc.left.u, 3) && close(tc.far.v - tc.near.v, 2), `a tiled rug picture keeps its UVs in metres, its top toward plan −y as before (u spans ${tc ? (tc.right.u - tc.left.u).toFixed(2) : "-"} over 3 m, v ${tc ? (tc.far.v - tc.near.v).toFixed(2) : "-"} over 2 m)`);
  const tiledPanel = backdrop({ textureImage: { url: PIC, fit: "tile", tileMm: 400 } });
  const tf = tiledPanel ? fromFront(tiledPanel) : null;
  assert(!!tf && close(tf.br.u - tf.tl.u, 4) && close(tf.tl.v - tf.br.v, 2.6), `a tiled backdrop keeps its face's metres (u ${tf ? (tf.br.u - tf.tl.u).toFixed(2) : "-"} over 4 m, v ${tf ? (tf.tl.v - tf.br.v).toFixed(2) : "-"} over 2.6 m)`);
  const shadow = roomBodies(row({ category: "rugs", appearance: { shape: "rect", content: "none", textureImage: stretch } }))
    .concat(roomBodies(row({ category: "tables", dimensions: { widthMm: 1800, depthMm: 900, heightMm: 750 } })))
    .map((b) => bodyGeometry(b).find((x) => x.material.kind === "contact")?.geometry)
    .find((g) => !!g);
  const sc = shadow ? fromAbove(shadow) : null;
  assert(!!sc && close(sc.far.v, 0) && close(sc.near.v, 1), `a contact shadow keeps its own UVs, v along +z (v ${sc ? sc.far.v.toFixed(2) : "-"} at −y)`);

  // EVE-184 (Ravid, 2026-12-26): a picture is printed on ONE face, so a MIRRORED thing's picture still
  // reads as printed — only its SHAPE turns over. Built through the room's own builder with the thing
  // mirrored (Placement.mirrored, DesignTable.mirrored), each body put where its instance stands (the
  // viewer's own instanceMatrix: three's −1 across), then read from above / from the front in the ROOM.
  // On master a mirrored rug lettered "R & E" read "Ǝ & Я": u ran 1 → 0 from −x to +x.
  {
    const mirroredRoom = (p: Product, over: Partial<Placement> = { mirrored: true }) => {
      const doc = itemDocument(p);
      doc.placements = doc.placements.map((q) => ({ ...q, ...over }));
      doc.tables = doc.tables.map((t) => ({ ...t, mirrored: !!over.mirrored }));
      const plan = itemPlan(p);
      return withResolved([p], () => buildScene({ doc, plan, structure: plan.structure, settings: ITEM_SCENE_SETTINGS, author: true, railingAboveMm: null })).nodes.filter((n): n is BodyNode => n.kind === "body");
    };
    /** The body's pictured geometry where its (first) instance stands in the room. */
    const placedPicture = (b: BodyNode) => {
      const g = pictured(b);
      if (!g) return undefined;
      g.applyMatrix4(instanceMatrix(b.instances[0], new Matrix4()));
      return g;
    };
    const roomPicture = (bodies: BodyNode[]) => bodies.map((b) => ({ b, g: placedPicture(b) })).find((x) => !!x.g);
    const xBox = (g: BufferGeometry) => {
      g.computeBoundingBox();
      return { min: g.boundingBox!.min.x * 1000, max: g.boundingBox!.max.x * 1000 };
    };

    // 1. A mirrored catalog rug's own stretched picture reads as printed, in the room.
    const lettered = row({ category: "rugs", appearance: { shape: "rect", content: "none", textureImage: stretch } });
    const rugM = roomPicture(mirroredRoom(lettered));
    assert(!!rugM && !!rugM.b.instances[0].mirrored, "a mirrored rug stands mirrored in the room");
    if (rugM?.g) readsFromAbove(rugM.g, "a MIRRORED rug's own picture, in the room", true);
    // 2. …and its asymmetric outline is still mirrored: one side bowed out (a half-moon's curve) lies on
    // the other side of the rug in the room.
    const bowed = { bows: [0, 0.25, 0, 0] as [number, number, number, number] };
    const plainBow = roomPicture(mirroredRoom(lettered, bowed));
    const mirrorBow = roomPicture(mirroredRoom(lettered, { ...bowed, mirrored: true }));
    const pb = plainBow?.g ? xBox(plainBow.g) : null;
    const mb = mirrorBow?.g ? xBox(mirrorBow.g) : null;
    assert(
      !!pb && !!mb && Math.abs(Math.abs(pb.max) - Math.abs(pb.min)) > 100 && Math.abs(mb.min + pb.max) < 2 && Math.abs(mb.max + pb.min) < 2,
      `a bowed rug's outline is mirrored in the room (plain x ${pb ? `${pb.min.toFixed(0)}..${pb.max.toFixed(0)}` : "-"}, mirrored ${mb ? `${mb.min.toFixed(0)}..${mb.max.toFixed(0)}` : "-"})`,
    );
    if (mirrorBow?.g) readsFromAbove(mirrorBow.g, "a mirrored bowed rug's picture, in the room");
    // 3. Its PRINT: the frame goes where the mirror puts it (+600 mm in the rug's frame lies at −600 in
    // the room), and the print reads as printed over that frame.
    const printed = mirroredRoom(row({ category: "rugs", appearance: { shape: "rect", content: "none" } }), { mirrored: true, print: { url: PIC, xMm: 600, yMm: 0, widthMm: 1000, aspect: 1, rotation: 0 } });
    const film = printed.find((b) => b.id.endsWith("~print"));
    const filmG = film ? placedPicture(film) : undefined;
    const fb = filmG ? xBox(filmG) : null;
    assert(!!fb && Math.abs((fb.min + fb.max) / 2 + 600) < 2, `a mirrored rug's print lies where the mirror puts it: centre x −600 (got ${fb ? ((fb.min + fb.max) / 2).toFixed(0) : "-"})`);
    if (filmG) readsFromAbove(filmG, "a mirrored rug's PRINT, in the room", true);
    // 4. A mirrored table's own top picture, an added shape's on a mirrored item, a fallback photo on a
    // mirrored item: every builder's picture passes the same door (collect.ts readRight).
    const tableM = roomPicture(mirroredRoom(row({ category: "tables", dimensions: { widthMm: 1800, depthMm: 900, heightMm: 750 }, appearance: { shape: "rect", content: "none", textureImage: stretch } })));
    assert(!!tableM?.g && !!tableM.b.instances[0].mirrored, "a mirrored table's top stands mirrored with its picture");
    if (tableM?.g) readsFromAbove(tableM.g, "a MIRRORED table top's picture, in the room");
    const shapedM = roomPicture(mirroredRoom(row({ dimensions: { widthMm: 3000, depthMm: 2000, heightMm: 400 }, appearance: { shape: "rect", content: "none", parts: [{ id: "s", shape: "rect", widthMm: 1200, depthMm: 800, x: 600, y: 300, rotation: 0, zMm: 400, heightMm: 20, textureImage: stretch }] } })));
    if (shapedM?.g) readsFromAbove(shapedM.g, "a mirrored item's added shape's picture, in the room", true);
    assert(!!shapedM?.g, "a mirrored item's added shape keeps its picture");
    const photoM = roomPicture(mirroredRoom(row({ dimensions: { widthMm: 1200, depthMm: 800, heightMm: 900 }, imageUrl: PIC, appearance: { shape: "rect", content: "none", parts: [{ id: "q", shape: "rect", widthMm: 400, depthMm: 400, x: 0, y: 0, rotation: 0, zMm: 900, heightMm: 300 }] } })));
    if (photoM?.g) readsFromAbove(photoM.g, "a mirrored fallback item's photo, from above, in the room");
    assert(!!photoM?.g, "a mirrored fallback item keeps its photo");
    // 5. A mirrored BACKDROP reads from its front as printed: top-left u 0 v 1, bottom-right u 1 v 0.
    const panelM = roomPicture(mirroredRoom(row({ dimensions: { widthMm: 4000, depthMm: 30, heightMm: 2600 }, appearance: { shape: "rect", content: "none", plane: "front", textureImage: stretch } })));
    const face = panelM?.g ? fromFront(panelM.g) : null;
    assert(!!face && close(face.tl.u, 0) && close(face.tl.v, 1) && close(face.br.u, 1) && close(face.br.v, 0), `a MIRRORED backdrop reads from the front as printed (got ${face ? `${face.tl.u.toFixed(2)},${face.tl.v.toFixed(2)} / ${face.br.u.toFixed(2)},${face.br.v.toFixed(2)}` : "no face"})`);
    // 6. A TILED picture on a mirrored rug: each tile reads as printed — u still grows toward +x.
    const tiledM = roomPicture(mirroredRoom(row({ category: "rugs", appearance: { shape: "rect", content: "none", textureImage: { url: PIC, fit: "tile", tileMm: 400 } } })));
    const tm = tiledM?.g ? fromAbove(tiledM.g) : null;
    assert(!!tm && close(tm.right.u - tm.left.u, 3) && close(tm.far.v - tm.near.v, 2), `a mirrored rug's TILED picture reads as printed: u grows 3 toward +x (got ${tm ? (tm.right.u - tm.left.u).toFixed(2) : "-"}), v 2 toward −y`);
    // 7. The product's own 3D view (never mirrored) is untouched: no picture there is flipped.
    assert(roomBodies(lettered).every((b) => !b.material.pictureFlipped && b.parts.every((q) => !q.material?.pictureFlipped)), "the product's own 3D view flips no picture");
    // 8. The door itself (collect.ts readRight): a body standing both ways is split — its plain copies
    // keep their material and id, its mirrored ones go to `<id>|read` flipped; a body with no picture,
    // or none mirrored, is the same object.
    const mat: MaterialRef = { colour: "#ffffff", kind: "fabric", image: stretch };
    const both = new SceneCollector();
    both.body("b", { type: "item" }, mat, [box("top")], [{ at: vec3(0, 0, 0), rotationDeg: 0 }, { at: vec3(5000, 0, 0), rotationDeg: 0, mirrored: true }]);
    both.body("c", { type: "item" }, { colour: "#ffffff", kind: "matte" }, [box("top")], [{ at: vec3(0, 0, 0), rotationDeg: 0, mirrored: true }]);
    const split = both.nodes().filter((n): n is BodyNode => n.kind === "body");
    const plainB = split.find((n) => n.id === "b");
    const readB = split.find((n) => n.id === "b|read");
    assert(
      !!plainB && !!readB && plainB.instances.length === 1 && !plainB.instances[0].mirrored && !plainB.material.pictureFlipped && readB.instances.length === 1 && !!readB.instances[0].mirrored && readB.material.pictureFlipped === true,
      "a pictured body standing both ways is split: plain as it was, the mirrored half flipped under <id>|read",
    );
    assert(!split.find((n) => n.id === "c")?.material.pictureFlipped && split.filter((n) => n.id.startsWith("c")).length === 1, "a mirrored body with no picture is left alone");
    // 9. Flipped is not the same geometry (the cache tells them apart).
    const one = bodyOf([box("top")], mat);
    assert(geometrySignature(one) !== geometrySignature({ ...one, material: { ...mat, pictureFlipped: true } }), "a flipped picture is its own geometry in the cache");
  }
}

// EVE-168: the wall over a door or a window was a box of its own, butted against two full-height
// jambs. Its lower corner sat in the middle of the jambs' edges (a T-junction: pixels fell between the
// two edges) and the jambs' end faces stood inside the wall, lit from the side, so a hairline showed
// up each side of the wall over every opening. A hall's north wall, 12 m along +x and 3.2 m high, with
// its openings, built by the room's own builder: what it draws in the wall's material must be
// watertight, every face on the wall's outside, and on BOTH faces no corner part way along an edge.
// Windows in a row at one sill (the usual hall) are cases of their own (PR #126 review): the face's
// triangulation laid one long edge along the sill line, through the other windows' corners.
function wallWithOpenings(what: string, entrances: VenueStructure["entrances"]): void {
  const structure: VenueStructure = {
    nodes: [
      { id: "n1", x: 0, y: 0 },
      { id: "n2", x: 12000, y: 0 },
      { id: "n3", x: 12000, y: 8000 },
      { id: "n4", x: 0, y: 8000 },
    ],
    walls: [
      { id: "w-n", a: "n1", b: "n2", kind: "wall" },
      { id: "w-e", a: "n2", b: "n3", kind: "wall" },
      { id: "w-s", a: "n3", b: "n4", kind: "wall" },
      { id: "w-w", a: "n4", b: "n1", kind: "wall" },
    ],
    entrances,
    features: [],
  };
  const plan = eventPlan({ venueId: "v", zoneIds: ["z"] }, { structure, zones: [{ id: "z", venueId: "v", name: "אולם", kind: "hall", source: { type: "face", anchor: { x: 6000, y: 4000 } }, ceilingHeightMm: 3200, createdAt: 0 }], mmPerUnit: 1, access: "granted" });
  const out = new SceneCollector();
  envelopeNodes({ doc: emptyDocument(), plan, structure, settings: DEFAULT_SETTINGS, author: true }, out);
  // The wall, and whatever else is drawn in the wall's own material for its openings (before
  // EVE-168, a box over each, tagged door or window).
  const drawn = out.nodes().filter((n): n is BodyNode => n.kind === "body" && (n.id === "wall:w-n" || n.id.startsWith("door:")));
  const tris: Vector3[][] = [];
  const uvs: [number, number][][] = [];
  for (const b of drawn) {
    for (const { geometry } of bodyGeometry(b)) {
      const pos = geometry.getAttribute("position");
      const uv = geometry.getAttribute("uv");
      for (let i = 0; i + 2 < pos.count; i += 3) {
        tris.push([0, 1, 2].map((k) => new Vector3(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k))));
        uvs.push([0, 1, 2].map((k) => [uv.getX(i + k), uv.getY(i + k)] as [number, number]));
      }
      geometry.dispose();
    }
  }
  // The wall in three's metres: x along it, y up, z across (+z toward plan +y, into the hall).
  const H = 3.2;
  const T = 0.1;
  const openings = entrances.map((e) => ({
    s: (e.distanceMm - e.widthMm / 2) / 1000,
    e: (e.distanceMm + e.widthMm / 2) / 1000,
    lo: e.kind === "window" ? (e.sillMm ?? 0) / 1000 : 0,
    hi: e.kind === "window" ? (e.headMm ?? 0) / 1000 : 2.1,
  }));
  const inWall = (p: Vector3) => p.x > 0 && p.x < 12 && p.y > 0 && p.y < H && Math.abs(p.z) < T && !openings.some((o) => p.x > o.s && p.x < o.e && p.y > o.lo && p.y < o.hi);
  let inside = 0;
  let inverted = 0;
  for (const [a, b, c] of tris) {
    const n = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a));
    if (n.length() < 1e-12) continue;
    n.normalize();
    const mid = new Vector3().add(a).add(b).add(c).multiplyScalar(1 / 3);
    if (inWall(mid.clone().addScaledVector(n, 1e-3))) inside++; // a face with wall in FRONT of it: hidden inside
    if (!inWall(mid.clone().addScaledVector(n, -1e-3))) inverted++; // nothing behind it: not on the wall
  }
  assert(tris.length > 0 && inside === 0 && inverted === 0, `${what}: every face on the wall's outside, facing out (${inside} inside it, ${inverted} with no wall behind)`);
  // Each face (toward the hall, and away from it): what it covers is the wall's own area (no overlap,
  // no gap), and no corner of it lies part way along another's edge.
  const wallArea = 12 * H - openings.reduce((t, o) => t + (o.e - o.s) * (o.hi - o.lo), 0);
  for (const [side, z] of [["toward the hall", T], ["away from it", -T]] as const) {
    const face = tris.filter(([a, b, c]) => [a, b, c].every((v) => Math.abs(v.z - z) < 1e-6));
    const area = face.reduce((t, [a, b, c]) => t + new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a)).length() / 2, 0);
    const corners = face.flat();
    let tees = 0;
    for (const t of face)
      for (let k = 0; k < 3; k++) {
        const a = t[k];
        const b = t[(k + 1) % 3];
        const ab = new Vector3().subVectors(b, a);
        const len2 = ab.lengthSq();
        for (const v of corners) {
          const u = new Vector3().subVectors(v, a).dot(ab) / len2;
          if (u <= 1e-6 || u >= 1 - 1e-6) continue;
          if (new Vector3().subVectors(v, a).addScaledVector(ab, -u).length() < 1e-6) tees++;
        }
      }
    assert(Math.abs(area - wallArea) < 1e-4 && tees === 0, `${what}: the face ${side} is watertight: ${area.toFixed(4)} m² drawn of ${wallArea.toFixed(4)}, ${tees} corners part way along an edge`);
  }
  assert(!out.nodes().some((n) => n.kind === "body" && n.id.startsWith("door:")), `${what}: nothing over an opening is a body of its own: it is the wall's face`);
  // Its uv is a box's (PR #126 review): metres from the wall's start and its base, each face read from
  // outside, so the plaster lies the same with an opening cut in the wall and without (the case with
  // no opening IS a box, and holds this same rule).
  const x0 = Math.min(...tris.flat().map((v) => v.x));
  const x1 = Math.max(...tris.flat().map((v) => v.x));
  const want = (n: Vector3, p: Vector3): [number, number] => {
    const [ax, ay, az] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
    if (az >= ax && az >= ay) return [n.z > 0 ? p.x - x0 : x1 - p.x, p.y];
    if (ay >= ax) return [p.x - x0, n.y > 0 ? T - p.z : p.z + T];
    return [n.x > 0 ? T - p.z : p.z + T, p.y];
  };
  let offUv = 0;
  tris.forEach(([a, b, c], i) => {
    const n = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a));
    if (n.length() < 1e-12) return;
    [a, b, c].forEach((p, k) => {
      const [u, v] = want(n, p);
      if (Math.abs(uvs[i][k][0] - u) > 1e-4 || Math.abs(uvs[i][k][1] - v) > 1e-4) offUv++;
    });
  });
  assert(offUv === 0, `${what}: the wall's uv is laid as a box's, metres from its start and its base (${offUv} corners off)`);
}
// The cut keeps the order the triangles came in, each cut one's halves where it stood, so a
// see-through panel draws as it did (PR #126 re-check): the first triangle here is cut at the
// second's corner (1, 0), the others are not.
{
  const g = new Geometry();
  g.setAttribute("position", new Float32BufferAttribute([0, 0, 0, 2, 0, 0, 0, 1, 0, 1, 0, 0, 1, -1, 0, 0.5, -1, 0, 5, 5, 0, 6, 5, 0, 5, 6, 0], 3));
  const cut = splitTees(g);
  const pos = cut.getAttribute("position");
  const seq: string[] = [];
  for (let i = 0; i < pos.count; i += 3) seq.push([0, 1, 2].map((k) => `${pos.getX(i + k)},${pos.getY(i + k)}`).join(" "));
  assert(seq.join(" | ") === "0,0 1,0 0,1 | 1,0 2,0 0,1 | 1,0 1,-1 0.5,-1 | 5,5 6,5 5,6", `splitTees keeps the triangles in order, a cut one's halves where it stood (${seq.join(" | ")})`);
}
const door = (id: string, at: number, w: number, doubleDoor = false) => ({ id, wallId: "w-n", distanceMm: at, widthMm: w, swingInward: true, doubleDoor });
const win = (id: string, at: number, w: number, sillMm = 900, headMm = 2200) => ({ id, wallId: "w-n", distanceMm: at, widthMm: w, swingInward: false, doubleDoor: false, kind: "window" as const, sillMm, headMm });
wallWithOpenings("no opening (the box a wall always was)", []);
wallWithOpenings("a door, a double door and a window", [door("d1", 3000, 1000), door("d2", 8000, 1800, true), win("win", 10500, 1400)]);
wallWithOpenings("two windows at one sill beside two doors", [win("a", 1500, 1400), win("b", 4000, 1400), door("c", 7000, 1000), door("d", 9000, 1000)]);
wallWithOpenings("three windows at one sill", [win("a", 2500, 1400), win("b", 6000, 1400), win("c", 9500, 1400)]);
wallWithOpenings("five windows at one sill and head", [1500, 3750, 6000, 8250, 10500].map((at, i) => win(`w${i}`, at, 1400, 1000, 2600)));

// A cut rod is closed: both its ends face OUT along it (drawn one-sided, an end turned in is a hole).
{
  const g = partGeometry({ shape: "tube", r: 20, smooth: false, radialSegments: 8, points: [vec3(0, 0, 0), vec3(0, 0, 500)], at: vec3(0, 0, 0) });
  const pos = g.getAttribute("position");
  const at = (k: number) => new Vector3().fromBufferAttribute(pos, g.index!.getX(k));
  let [up, down] = [0, 0];
  for (let i = 0; i < g.index!.count; i += 3) {
    const [a, b, c] = [at(i), at(i + 1), at(i + 2)];
    const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    if (Math.min(a.y, b.y, c.y) > 0.499) up += n.y > 0.99 ? 1 : -99;
    if (Math.max(a.y, b.y, c.y) < 0.001) down += n.y < -0.99 ? 1 : -99;
  }
  assert(up === 8 && down === 8, `a tube's two ends face outward (${up}, ${down})`);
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

// Node-side smoke test of components/scene without a GPU: geometry counts, NaN-freedom, the
// frame mapping (plan +y → three +z, extrusion up), winding (signed volume positive = outward
// faces), plane facing, holes, the tilt rule, the torus, the cache and its far box, the materials
// table (with the floors' polygon offset), the viewer's pure rules (lights, LOD, floor ranks) and
// the camera's inverse mapping.
import { AddEquation, BackSide, CustomBlending, DoubleSide, FrontSide, Matrix4, OneFactor, OneMinusSrcAlphaFactor, ShaderChunk, ShaderLib, SRGBColorSpace, Texture, Vector3, ZeroFactor, type DataTexture, type Material } from "three";
import { GeometryCache, bodyGeometry, geometrySignature, partGeometry, proxyGeometry } from "@/components/scene/scene-geometry";
import { previewScene } from "@/components/scene/preview-scene";
import { bleedClear, MaterialCache, refsOf, SHADOW_SHARE_ANCHOR, SURFACE_LONG_SIDE, tint, wearPhoto, withLitFalloff, withShadowShare, withWash, type PictureLoader } from "@/components/scene/scene-materials";
import { GLASS_KINDS, glassCloud, INSIDE_GLASS_ORDER, isPhysicalGlass } from "@/components/scene/glass-materials";
import { GLASS_KIND_NAMES } from "@/lib/scene/types";
import { bulbKindOf } from "@/lib/catalog/types";
import { GLOW_BY_MOOD, LIT_BY_MOOD, SHINE_ROUGHNESS, shineApplies, splitMirrored } from "@/components/scene/scene-rules";
import { SET_MIRROR, instanceMatrix, instanceMatrixIn } from "@/components/scene/drawn-bodies";
import { CHAIR_BOX_MM, floorRank, intensityOf, lightDistanceM, lodVisibility, pickLit, polygonOffsetOf, renderOrderOf, shellOrder } from "@/components/scene/scene-rules";
import { CAPABLE, MODEST, resolveDevice } from "@/components/scene/device";
import { COMPOSED_ASPECT, FIT_FOV_MAX_DEG, UPRIGHT_REACH_MAX, UPRIGHT_CEILING_CLEAR_MM, UPRIGHT_WALL_CLEAR_MM, FOCUS_LOW_PITCH_DEG, FOCUS_PITCH_MAX_DEG, FOCUS_PITCH_MIN_DEG, focusPitchDeg, fitFov, unfitFov, uprightEye, uprightReach,
  CENTRED,
  FOV_MAX_DEG,
  FOV_MIN_DEG,
  HEAD_PITCH_MAX_DEG,
  HEAD_YAW_MAX_DEG,
  RECENTRE_MS,
  dragHead,
  easedHead,
  pinchHead,
  resumeStop,
  samePose,
  tourFrom,
  turnedLook,
  walkKeysLive,
  walkKeyRoute,
  wheelHead,
  zoomedFov,
  arrivalPose,
  keyOwnedByControl,
  MOVED,
  OPENING,
  chosenView,
  standingViewpoint,
  nextChip,
} from "@/components/scene/camera-rules";
import { readFileSync } from "node:fs";
import { toWorld } from "@/lib/scene/frame";
import { blendRig, fadeStep, INDOOR_FADE_S, indoorTarget, mixHex, PRODUCT_DAY, RIGS, rigOf, roofsOf, toLightPlan, type Roof } from "@/components/scene/light-rig";
import { castsShadow, CRYSTAL_OPACITY, drawnOpacity, GLASS_OPACITY, seeThrough, shadowShare, surfaceDetailOf } from "@/components/scene/scene-rules";
import { MOODS } from "@/lib/scene/types";
import { DEFAULT_FOV_DEG, vec3, type BodyNode, type MaterialKind, type MaterialRef, type Part, type Transform } from "@/lib/scene/types";

let failed = 0;
const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    failed++;
    console.error("FAIL", msg);
  } else console.log("ok  ", msg);
};
const near = (a: number, b: number, eps = 1e-4) => Math.abs(a - b) < eps;

function bbox(g: ReturnType<typeof partGeometry>) {
  g.computeBoundingBox();
  const b = g.boundingBox!;
  return { minX: b.min.x, maxX: b.max.x, minY: b.min.y, maxY: b.max.y, minZ: b.min.z, maxZ: b.max.z };
}

function signedVolume(g: ReturnType<typeof partGeometry>): number {
  const flat = g.index ? g.toNonIndexed() : g;
  const p = flat.getAttribute("position");
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  let v = 0;
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    c.fromBufferAttribute(p, i + 2);
    v += a.dot(b.clone().cross(c)) / 6;
  }
  return v;
}

function windingNormalY(g: ReturnType<typeof partGeometry>): number {
  const flat = g.index ? g.toNonIndexed() : g;
  const p = flat.getAttribute("position");
  const a = new Vector3().fromBufferAttribute(p, 0);
  const b = new Vector3().fromBufferAttribute(p, 1);
  const c = new Vector3().fromBufferAttribute(p, 2);
  return b.sub(a).cross(c.sub(a)).normalize().y;
}

function noNaN(g: ReturnType<typeof partGeometry>): boolean {
  for (const name of ["position", "normal", "uv"]) {
    const att = g.getAttribute(name);
    if (!att) return false;
    const arr = att.array as ArrayLike<number>;
    for (let i = 0; i < arr.length; i++) if (!Number.isFinite(arr[i])) return false;
  }
  return true;
}

/** The summed area of every triangle, in m². */
function triangleArea(g: ReturnType<typeof partGeometry>): number {
  const flat = g.index ? g.toNonIndexed() : g;
  const p = flat.getAttribute("position");
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  let area = 0;
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    c.fromBufferAttribute(p, i + 2);
    area += b.sub(a).cross(c.sub(a)).length() / 2;
  }
  return area;
}

/** The mean of the vertices `pick` accepts. */
function centroidWhere(g: ReturnType<typeof partGeometry>, pick: (v: Vector3) => boolean): Vector3 {
  const p = g.getAttribute("position");
  const v = new Vector3();
  const sum = new Vector3();
  let n = 0;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    if (!pick(v)) continue;
    sum.add(v);
    n++;
  }
  return n ? sum.divideScalar(n) : sum;
}

const square = (s: number, cx = 0, cy = 0) => ({
  outline: [
    { x: cx - s / 2, y: cy - s / 2 },
    { x: cx + s / 2, y: cy - s / 2 },
    { x: cx + s / 2, y: cy + s / 2 },
    { x: cx - s / 2, y: cy + s / 2 },
  ],
});
const reversed = (o: { outline: { x: number; y: number }[] }) => ({ outline: [...o.outline].reverse() });

// --- parts ---
const box = partGeometry({ shape: "box", w: 1000, d: 500, h: 200, at: vec3(0, 0, 0) });
const bb = bbox(box);
assert(near(bb.minX, -0.5) && near(bb.maxX, 0.5) && near(bb.minY, 0) && near(bb.maxY, 0.2) && near(bb.minZ, -0.25) && near(bb.maxZ, 0.25), "box: metres, base on y=0, plan depth along three z");
assert(near(signedVolume(box), 0.1, 1e-6), "box: outward winding (signed volume +0.1 m³)");

const ext = partGeometry({ shape: "extrude", outline: { outline: [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 2000 }, { x: 0, y: 2000 }] }, h: 300, at: vec3(0, 0, 0) });
const eb = bbox(ext);
assert(near(eb.minX, 0) && near(eb.maxX, 1) && near(eb.minZ, 0) && near(eb.maxZ, 2) && near(eb.minY, 0) && near(eb.maxY, 0.3), "extrude: plan (x, y) lands on three (x, z), extruded UP 0.3 m");
assert(near(signedVolume(ext), 0.6, 1e-6), "extrude: outward winding after the mirror + −90° turn (signed volume +0.6 m³)");
assert(noNaN(ext), "extrude: finite attributes");

const bowed = partGeometry({ shape: "extrude", outline: { outline: [{ x: -500, y: -500 }, { x: 500, y: -500 }, { x: 500, y: 500 }, { x: -500, y: 500 }], edgeCurves: [null, { c1: { x: 400, y: 0 }, c2: { x: 400, y: 0 } }, null, null] }, h: 100, at: vec3(0, 0, 0) });
assert(bbox(bowed).maxX > 0.7, "extrude: a bezier edge bows the outline past the square (absoluteControlPoints honoured)");

const up = partGeometry({ shape: "plane", outline: { outline: [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 1000 }, { x: 0, y: 1000 }] }, at: vec3(0, 0, 0), side: "up" });
assert(windingNormalY(up) > 0.99 && near(up.getAttribute("normal").getY(0), 1), "plane up: faces +y by winding and by normal");
const down = partGeometry({ shape: "plane", outline: { outline: [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 1000 }, { x: 0, y: 1000 }] }, at: vec3(0, 0, 0), side: "down" });
assert(windingNormalY(down) < -0.99 && near(down.getAttribute("normal").getY(0), -1), "plane down: faces −y by winding and by normal");
const db = bbox(down);
assert(near(db.minZ, 0) && near(db.maxZ, 1) && near(db.minX, 0) && near(db.maxX, 1), "plane down: still lies on plan (x, y) → three (x, z)");
const both = partGeometry({ shape: "plane", outline: { outline: [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 500, y: 1000 }] }, at: vec3(0, 0, 0), side: "both" });
assert(both.getAttribute("position").count === 6, "plane both: two faces");

const cyl = partGeometry({ shape: "cylinder", rTop: 100, rBottom: 300, h: 700, at: vec3(0, 0, 0) });
const cb = bbox(cyl);
assert(near(cb.minY, 0) && near(cb.maxY, 0.7) && near(cb.maxX, 0.3, 1e-3), "cylinder: base at 0, bottom radius 0.3");

// --- holes ---
const solid = partGeometry({ shape: "plane", outline: square(1000), at: vec3(0, 0, 0) });
const holed = partGeometry({ shape: "plane", outline: square(1000), holes: [square(400)], at: vec3(0, 0, 0) });
assert(near(triangleArea(solid), 1) && near(triangleArea(holed), 0.84), "plane: a 400 square hole takes 0.16 m² off a 1000 square (0.84 left)");
const sameWinding = partGeometry({ shape: "plane", outline: square(1000), holes: [reversed(square(400))], at: vec3(0, 0, 0) });
assert(near(triangleArea(sameWinding), 0.84), "plane: a hole handed in the outline's own winding is normalised and still cut");
assert(windingNormalY(holed) > 0.99 && noNaN(holed), "plane with a hole: still faces +y, finite");
const twoHoles = partGeometry({ shape: "plane", outline: square(2000), holes: [square(400, -500, 0), square(400, 500, 0)], at: vec3(0, 0, 0), side: "down" });
assert(near(triangleArea(twoHoles), 4 - 0.32) && windingNormalY(twoHoles) < -0.99, "plane down with two holes: both cut, still faces −y");
const degenerateHole = partGeometry({ shape: "plane", outline: square(1000), holes: [{ outline: [{ x: 0, y: 0 }, { x: 100, y: 0 }] }, { outline: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 200, y: 0 }] }], at: vec3(0, 0, 0) });
assert(near(triangleArea(degenerateHole), 1), "plane: a two-point hole and a zero-area hole are ignored");
const holedExtrude = partGeometry({ shape: "extrude", outline: square(1000), holes: [square(400)], h: 300, at: vec3(0, 0, 0) });
assert(near(signedVolume(holedExtrude), 0.84 * 0.3, 1e-6) && noNaN(holedExtrude), "extrude with a hole: outward winding, volume = 0.84 × 0.3 m³ (the well's walls are built)");
const holedBowed = partGeometry({ shape: "extrude", outline: square(1000), holes: [{ outline: square(400).outline, edgeCurves: [null, { c1: { x: 100, y: 0 }, c2: { x: 100, y: 0 } }, null, null] }], h: 100, at: vec3(0, 0, 0) });
assert(signedVolume(holedBowed) < 0.084 - 1e-4 && signedVolume(holedBowed) > 0, "extrude: a hole's bezier edge bows it bigger (less volume left) — the curve is honoured on the hole");

// --- the tilt rule ---
const leaning = partGeometry({ shape: "box", w: 100, d: 100, h: 1000, at: vec3(0, 0, 0), tiltDeg: 45 });
const topOf = centroidWhere(leaning, (v) => v.y > 0.5);
const baseOf = centroidWhere(leaning, (v) => v.y < 0.1);
assert(near(topOf.x, 0, 1e-3) && near(topOf.y, 0.7071, 1e-3) && near(topOf.z, 0.7071, 1e-3), "tilt: a box 1000 high leaned 45° has its top 707 up and 707 toward three +z = plan +y");
assert(near(baseOf.x, 0, 1e-3) && near(baseOf.y, 0, 1e-3) && near(baseOf.z, 0, 1e-3), "tilt: …and its base centre stays put");
const leaningBack = partGeometry({ shape: "cylinder", rTop: 10, rBottom: 10, h: 1000, at: vec3(0, 0, 0), segments: 8, tiltDeg: -30 });
const topBack = centroidWhere(leaningBack, (v) => v.y > 0.5);
assert(near(topBack.y, 0.866, 2e-3) && near(topBack.z, -0.5, 2e-3), "tilt: a negative tilt leans the top toward plan −y");
const turnedLean = bodyGeometry({ ...previewScene().nodes.find((n): n is BodyNode => n.kind === "body" && n.id === "chairs")!, parts: [{ shape: "box", w: 100, d: 100, h: 1000, at: vec3(0, 0, 0), rotDeg: 90, tiltDeg: 45 }] })[0].geometry;
const turnedTop = centroidWhere(turnedLean, (v) => v.y > 0.5);
assert(near(turnedTop.x, -0.7071, 1e-3) && near(turnedTop.z, 0, 1e-3), "tilt + rotDeg 90: the lean follows the turn — the top goes toward plan −x (the part's own +y after a clockwise quarter turn)");
assert(near(signedVolume(leaning), 0.01, 1e-6), "tilt: a proper rotation — the winding stays outward");

// --- torus ---
const ring = partGeometry({ shape: "torus", r: 500, tube: 50, at: vec3(0, 0, 0) });
const rbx = bbox(ring);
assert(near(rbx.maxX - rbx.minX, 1.1, 1e-3) && near(rbx.maxZ - rbx.minZ, 1.1, 1e-3), "torus: 2(r + tube) wide both ways on the floor");
assert(near(rbx.minY, 0, 1e-6) && near(rbx.maxY, 0.1, 1e-3), "torus: 2·tube high with its BASE at 0, like every other part");
assert(noNaN(ring) && ring.getAttribute("position").count === (12 + 1) * (48 + 1), "torus: 12 round the tube × 48 round the ring, finite");
const uvRing = ring.getAttribute("uv");
let uMax = 0;
for (let i = 0; i < uvRing.count; i++) uMax = Math.max(uMax, uvRing.getX(i));
assert(near(uMax, 2 * Math.PI * 0.5, 1e-3), "torus: u runs the ring's circumference in metres, like every other UV");
const coarse = partGeometry({ shape: "torus", r: 500, tube: 50, at: vec3(0, 0, 0), segments: 16 });
assert(coarse.getAttribute("position").count === 13 * 17, "torus: segments is the count round the ring");

const lathe = partGeometry({ shape: "lathe", profile: [{ r: 500, z: 0 }, { r: 400, z: 700 }, { r: 0, z: 720 }], at: vec3(0, 0, 0) });
const lb = bbox(lathe);
assert(near(lb.minY, 0) && near(lb.maxY, 0.72) && near(lb.maxX, 0.5, 1e-3), "lathe: (r, z) revolved about the vertical");

const sphere = partGeometry({ shape: "sphere", r: 250, at: vec3(0, 0, 0) });
const sb = bbox(sphere);
assert(near(sb.minY, -0.25) && near(sb.maxY, 0.25), "sphere: centred");

const ribbon = partGeometry({ shape: "ribbon", path: [{ x: 0, y: 0 }, { x: 3000, y: 0 }], h: 600, at: vec3(0, 0, 0), pleatMm: 150, amplitudeMm: 40 });
const rb = bbox(ribbon);
assert(ribbon.getAttribute("position").count === 12 * 80 && noNaN(ribbon), "ribbon: a pleat every 150 sampled every 37.5 → 80 quads × 12 vertices, finite");
assert(near(rb.minY, 0) && near(rb.maxY, 0.6) && rb.maxZ > 0.03 && rb.minZ < -0.03, "ribbon: 0.6 high, swung ±40 mm by the sine");
const flatRibbon = partGeometry({ shape: "ribbon", path: [{ x: 0, y: 0 }, { x: 0, y: 2000 }], h: 1000, at: vec3(0, 0, 0) });
assert(flatRibbon.getAttribute("position").count === 12 && near(bbox(flatRibbon).maxZ, 2), "ribbon: flat = one quad both faces, along plan y → three z");

// --- bodies ---
const scene = previewScene();
const bodies = scene.nodes.filter((n): n is BodyNode => n.kind === "body");
for (const b of bodies) {
  const built = bodyGeometry(b);
  assert(built.length > 0 && built.every((g) => g.geometry.getAttribute("position").count > 0 && noNaN(g.geometry)), `body ${b.id}: ${built.length} material group(s), finite`);
}
const table = bodies.find((b) => b.id === "table")!;
const tableBuilt = bodyGeometry(table);
assert(tableBuilt.length === 2, "table: wood top and brass stem/foot merge into two groups");
const top = tableBuilt.find((g) => g.material.texture === "wood")!.geometry;
const tb = bbox(top);
assert(near(tb.minY, 0.72) && near(tb.maxY, 0.75), "table top: at 720–750 mm");
const chairs = bodies.find((b) => b.id === "chairs")!;
assert(chairs.instances.length === 8 && chairs.instances[4].mirrored === true, "chairs: 8 instances, one mirrored");
const chairBuilt = bodyGeometry(chairs);
assert(chairBuilt.length === 1 && chairBuilt[0].geometry.getAttribute("position").count === 6 * 36, "chairs: six boxes merged into one geometry (36 vertices each, non-indexed)");
const partAt = bodyGeometry({ ...chairs, parts: [{ shape: "box", w: 100, d: 100, h: 100, at: vec3(1000, 2000, 300), rotDeg: 90 }] })[0].geometry;
const pb = bbox(partAt);
assert(near(pb.minX, 0.95) && near(pb.maxX, 1.05) && near(pb.minZ, 1.95) && near(pb.maxZ, 2.05) && near(pb.minY, 0.3) && near(pb.maxY, 0.4), "a part's at is its base centre, through toWorld");
const turned = bodyGeometry({ ...chairs, parts: [{ shape: "box", w: 1000, d: 100, h: 100, at: vec3(0, 0, 0), rotDeg: 90 }] })[0].geometry;
const tt = bbox(turned);
assert(near(tt.minZ, -0.5) && near(tt.maxZ, 0.5) && near(tt.minX, -0.05) && near(tt.maxX, 0.05), "a part turned 90° clockwise on the plan lays its width along plan +y = three z");

// --- signature + cache ---
const sig1 = geometrySignature(chairs);
const sig2 = geometrySignature({ ...chairs, instances: [] });
assert(sig1 === sig2, "signature ignores instances (they are matrices, not geometry)");
const sig3 = geometrySignature({ ...chairs, parts: [{ ...chairs.parts[0], h: 41 } as BodyNode["parts"][number], ...chairs.parts.slice(1)] });
assert(sig1 !== sig3, "signature changes with a part's number");
const tiltedPart: Part = { ...(chairs.parts[0] as Extract<Part, { shape: "box" }>), tiltDeg: 10 };
assert(geometrySignature({ ...chairs, parts: [tiltedPart, ...chairs.parts.slice(1)] }) !== sig1, "signature changes with a tilt");
const floorPlain: BodyNode = { ...chairs, parts: [{ shape: "plane", outline: square(1000), at: vec3(0, 0, 0) }] };
const floorHoled: BodyNode = { ...chairs, parts: [{ shape: "plane", outline: square(1000), holes: [square(300)], at: vec3(0, 0, 0) }] };
assert(geometrySignature(floorPlain) !== geometrySignature(floorHoled), "signature changes with a hole");
const ringBody: BodyNode = { ...chairs, parts: [{ shape: "torus", r: 300, tube: 20, at: vec3(0, 0, 0) }] };
assert(geometrySignature(ringBody) !== geometrySignature({ ...ringBody, parts: [{ shape: "torus", r: 300, tube: 25, at: vec3(0, 0, 0) }] }), "signature changes with a torus's tube");
const cache = new GeometryCache();
const first = cache.get(chairs);
assert(cache.get({ ...chairs }) === first, "cache: an equal body hits");
const chairBox = cache.proxy(chairs);
assert(cache.proxy({ ...chairs }) === chairBox, "cache: the far box is kept beside the geometry");
const cbx = bbox(chairBox);
assert(near(cbx.minX, -0.22) && near(cbx.maxX, 0.22) && near(cbx.minY, 0) && near(cbx.maxY, 0.9) && near(cbx.minZ, -0.22) && near(cbx.maxZ, 0.22), "far box: the chair's bounding box — 440 wide, 900 high, 440 deep, on the floor");
assert(chairBox.getAttribute("position").count === 24, "far box: one BoxGeometry, twelve triangles");
assert(cache.get({ ...chairs, parts: chairs.parts.slice(1) }) !== first, "cache: a changed body rebuilds");
assert(cache.proxy({ ...chairs, parts: chairs.parts.slice(1) }) !== chairBox, "cache: …and its box with it");
cache.sweep(new Set());
assert(cache.get(chairs) !== first, "cache: sweep drops what is not live");
cache.dispose();
assert(proxyGeometry([]).getAttribute("position") === undefined, "far box of nothing: an empty geometry, no NaN box");

// --- the phone's field of view ---
{
  assert(fitFov(55, COMPOSED_ASPECT) === 55 && fitFov(55, 2) === 55, "fov: a canvas as wide as the view was composed for, or wider, keeps it");
  const tall = fitFov(55, 390 / 700);
  assert(tall === FIT_FOV_MAX_DEG, `fov: a phone held upright widens it, but never past the ${FIT_FOV_MAX_DEG}° ceiling (${tall.toFixed(1)}°)`);
  assert(fitFov(30, 0.8, 0.7) === 30 && fitFov(30, 0.6, 0.7) < fitFov(30, 0.6), "fov: a tall piece that says its breadth keeps its lens in a narrower pane, and opens it less than a hall would");
  const story = fitFov(DEFAULT_FOV_DEG, 9 / 16);
  assert(story === FIT_FOV_MAX_DEG, `fov: a 9:16 story at the default ${DEFAULT_FOV_DEG}° is drawn at the ceiling, not ~99° (${story.toFixed(1)}°)`);
  const square = fitFov(DEFAULT_FOV_DEG, 1);
  assert(square > DEFAULT_FOV_DEG && square < FIT_FOV_MAX_DEG, `fov: a square canvas widens under the ceiling (${square.toFixed(1)}°)`);
  assert(fitFov(80, 0.5) === 80, "fov: a viewpoint saved wider than the ceiling keeps its own fov");
  // unfitFov undoes the widening, so the export fits a live pose once, not twice.
  assert(unfitFov(55, COMPOSED_ASPECT) === 55 && unfitFov(70, 2) === 70, "unfit: a canvas as wide as the composition (or wider) keeps the fov");
  for (const aspect of [1, 1.25, 1.4]) {
    const fitted = fitFov(50, aspect);
    assert(near(unfitFov(fitted, aspect), 50, 1e-6), `unfit: fitFov(50°) on ${aspect} comes back as 50° (${unfitFov(fitted, aspect).toFixed(3)}°)`);
  }
  assert(near(fitFov(unfitFov(tall, 390 / 700), 390 / 700), tall, 1e-6), "unfit: fitting the unfitted fov on the same canvas gives the live fov back");
  // Past fitFov's ceiling the composed fov is not recoverable: the one that reaches the ceiling comes back.
  const capped = unfitFov(fitFov(50, 0.5625), 0.5625);
  assert(capped < 50 && near(fitFov(capped, 0.5625), FIT_FOV_MAX_DEG, 1e-6), `unfit: a fov held at the ceiling comes back as the composed fov that reaches it (${capped.toFixed(1)}°)`);
  assert(unfitFov(40, 1) <= 40 && unfitFov(40, 1) > 0, "unfit: never wider than it was handed");
  assert(unfitFov(55, 0) === 55, "unfit: no aspect, no change");
}

// --- an upright canvas steps the eye back instead of stretching (EVE-108) ---
{
  const rad = (d: number) => (d * Math.PI) / 180;
  assert(uprightReach(DEFAULT_FOV_DEG, COMPOSED_ASPECT) === 1 && uprightReach(DEFAULT_FOV_DEG, 2) === 1, "upright: a wide canvas does not move the eye");
  assert(uprightReach(DEFAULT_FOV_DEG, 1) === 1, "upright: a fit under the ceiling does not move the eye");
  const reach = uprightReach(DEFAULT_FOV_DEG, 9 / 16);
  // The composed breadth at the look point, kept: reach × tan(capped horizontal half) = tan(composed horizontal half).
  const composedHalf = Math.tan(rad(DEFAULT_FOV_DEG) / 2) * COMPOSED_ASPECT;
  const cappedHalf = Math.tan(rad(FIT_FOV_MAX_DEG) / 2) * (9 / 16);
  assert(reach > 1 && near(reach * cappedHalf, composedHalf, 1e-9), `upright: a story steps back far enough to hold the composed breadth (×${reach.toFixed(2)})`);
  assert(uprightReach(DEFAULT_FOV_DEG, 9 / 16, 0.9) === 1, "upright: a table, narrower than the whole breadth, keeps the eye by it");
  assert(uprightReach(DEFAULT_FOV_DEG, 0.2) === UPRIGHT_REACH_MAX, "upright: never past UPRIGHT_REACH_MAX");

  const room = { minX: 0, maxX: 20000, minY: 0, maxY: 12000 };
  const look = vec3(10000, 6000, 760);
  // Room to spare: the eye goes the whole way, along its own line (the look direction unchanged).
  const free = uprightEye(vec3(10000, 3000, 1600), look, 1.5, room);
  assert(near(free.x, 10000, 1e-9) && near(free.y, 1500, 1e-9) && near(free.z, 1600 + 840 * 0.5, 1e-9), `upright: steps back 1.5× its distance (${free.y}, ${free.z})`);
  // Near a wall: it stops UPRIGHT_WALL_CLEAR_MM inside the frame, still on its line.
  const walled = uprightEye(vec3(10000, 1000, 1600), look, 2, room);
  assert(near(walled.y, UPRIGHT_WALL_CLEAR_MM, 1e-9) && near(walled.x, 10000, 1e-9), `upright: stops ${UPRIGHT_WALL_CLEAR_MM} mm inside the room (${walled.y})`);
  const dirA = Math.atan2(look.z - 1600, look.y - 1000);
  const dirB = Math.atan2(look.z - walled.z, look.y - walled.y);
  assert(near(dirA, dirB, 1e-9), "upright: the step is shortened, never bent");
  // Already in the clear band by the wall: it stays where it is.
  const tight = vec3(10000, 100, 1600);
  assert(uprightEye(tight, look, 2, room) === tight, "upright: an eye already by the wall does not move");
  // Outside the room (the overview, high over the plan): the whole way.
  const over = uprightEye(vec3(10000, -8000, 9000), vec3(10000, 6000, 0), 1.5, room);
  assert(near(over.y, -15000, 1e-9) && near(over.z, 13500, 1e-9), `upright: an eye outside the room steps the whole way (${over.y}, ${over.z})`);
  // Looking up at a chandelier: never steps under the floor's sane height.
  const low = uprightEye(vec3(10000, 5000, 1000), vec3(10000, 6000, 4000), 2, null);
  assert(low.z >= 300 - 1e-9 && low.z < 1000, `upright: looking up steps back toward the floor, never under it (${low.z.toFixed(0)})`);
  assert(uprightEye(look, look, 1, room) === look, "upright: reach 1 = the eye as it is");

  // A hall beside its garden: the frame holds both, and the wall between them stands well inside it.
  const between = (topMm: number) => ({ ...room, walls: [{ a: { x: 0, y: 2500 }, b: { x: 20000, y: 2500 }, topMm }] });
  const eye = vec3(10000, 3000, 1600);
  const held = uprightEye(eye, look, 2, between(4000));
  assert(near(held.y, 2500 + UPRIGHT_WALL_CLEAR_MM, 1e-6) && held.z > eye.z && held.z < 1600 + 840, `upright: stops ${UPRIGHT_WALL_CLEAR_MM} mm short of a wall across its way (${held.y})`);
  assert(near(uprightEye(eye, look, 2, between(1000)).y, UPRIGHT_WALL_CLEAR_MM, 1e-6), "upright: a garden wall under the eye does not hold it");
  const aside = { ...room, walls: [{ a: { x: 0, y: 2500 }, b: { x: 9000, y: 2500 }, topMm: 4000 }, { a: { x: 0, y: 9000 }, b: { x: 20000, y: 9000 }, topMm: 4000 }] };
  assert(near(uprightEye(eye, look, 2, aside).y, UPRIGHT_WALL_CLEAR_MM, 1e-6), "upright: a wall beside its way, or ahead of it, does not hold it");
  const close = vec3(10000, 2700, 1600);
  assert(uprightEye(close, look, 2, between(4000)) === close, "upright: an eye already by such a wall does not move");
  // Slantwise the clearance is still measured square to the wall.
  const slant = uprightEye(vec3(12000, 4000, 1600), look, 2.5, { ...room, walls: [{ a: { x: 13000, y: 0 }, b: { x: 13000, y: 12000 }, topMm: 4000 }] });
  assert(near(slant.x, 13000 - UPRIGHT_WALL_CLEAR_MM, 1e-6), `upright: slantwise it still stands clear of the wall (${slant.x})`);
}

// --- materials ---
assert(tint("#ffffff", "#000000", 0.5) === "#808080", "tint: halfway to black");
const materials = new MaterialCache();
const metal = materials.get({ colour: "#ff0000", kind: "metal" }, true);
assert(metal.side === DoubleSide && near(metal.metalness, 0.92) && near(metal.roughness, 0.24), "metal, mirrored: two-sided and polished (reflects the environment)");
const cloth = materials.get({ colour: "#4b3a6e", kind: "fabric" }, false) as { sheen?: number };
assert((cloth.sheen ?? 0) > 0, "fabric: physical, with a sheen");
assert(near(materials.get({ colour: "#2b2a2e", kind: "matte", texture: "tile" }, false).roughness, 0.27), "a tiled floor is polished");
assert(materials.get({ colour: "#ff0000", kind: "metal" }, true) === metal, "materials: cached by (ref, mirrored)");
assert(materials.get({ colour: "#ff0000", kind: "metal" }, false) !== metal, "materials: the unmirrored one is another material");
// A lamp shade finished inside and out (lib/scene/items.ts): the inner shell is drawn from its back
// faces only (three flips their normals), the outside from its front only — mirrored or not, or the
// two would fight over the same faces.
assert(materials.get({ colour: "#c9a24a", kind: "metal", side: "back" }, false).side === BackSide, "an inner shell: its back faces only");
assert(materials.get({ colour: "#c9a24a", kind: "metal", side: "back" }, true).side === BackSide, "…on a mirrored copy too");
assert(materials.get({ colour: "#f4efe6", kind: "fabric", side: "front" }, true).side === FrontSide, "the outside over a shell: its front only, even mirrored");
const glass = materials.get({ colour: "#e8f0f5", kind: "glass", opacity: 0.35 }, false);
assert(glass.transparent && near(glass.opacity, 0.35) && glass.depthWrite === false, "glass: transparent, no depth write");
// Supplier fidelity round 2a (DECIDE 3b): a product's own room draws see-through glass and a crystal
// vessel as PHYSICAL glass; an event's room keeps the sheet; frosted glass and a bead never transmit.
{
  const own = new MaterialCache(undefined, 4, true);
  const transmits = (m: unknown) => ((m as { transmission?: number }).transmission ?? 0) > 0;
  assert(transmits(own.get({ colour: "#e8f0f5", kind: "glass", opacity: 0.22 }, false)) && transmits(own.get({ colour: "#f4f8fc", kind: "crystal", opacity: 0.28 }, false)), "glass: a product's room — clear glass and a crystal vessel transmit");
  assert(!transmits(own.get({ colour: "#f4efe6", kind: "glass", opacity: 0.72 }, false)) && !transmits(own.get({ colour: "#ffffff", kind: "crystal" }, false)), "glass: …frosted glass and a crystal bead do not");
  assert(!transmits(materials.get({ colour: "#e8f0f5", kind: "glass", opacity: 0.22 }, false)), "glass: an event's room never transmits (the hall's frame — DECIDE 3b)");
  // A shade lit from within (`lit`): opaque, its glow and albedo the mood's, as uniforms on the SAME material.
  const lit = own.get({ colour: "#e8c49a", kind: "lit", twoSided: true }, false);
  assert(!lit.transparent && lit.side === DoubleSide && lit.emissive.r > 0, "lit: an opaque shade, glowing in its own colour");
  own.setLit({ glow: 0.25, albedo: 0.9 });
  const dayR = lit.color.r, dayGlow = lit.emissiveIntensity;
  own.setLit({ glow: 0.7, albedo: 0.22 });
  assert(own.get({ colour: "#e8c49a", kind: "lit", twoSided: true }, false) === lit && lit.color.r < dayR && lit.emissiveIntensity > dayGlow, "lit: a darker hall dims its albedo and raises its glow, on the same material");
  // PR #96 review: physical glass writes no depth, so a float vase's water, a halo in a clear globe and
  // frosted glass behind clear still draw; a vessel's inside wall draws before its outside.
  const clearGlass = own.get({ colour: "#e8f0f5", kind: "glass", opacity: 0.22 }, false);
  assert(clearGlass.depthWrite === false && clearGlass.depthTest, "physical glass: no depth write (what is inside or behind still draws), depth-tested");
  assert(own.glassOrder({ colour: "#e8f0f5", kind: "glass", opacity: 0.22, side: "back" }) === INSIDE_GLASS_ORDER && own.glassOrder({ colour: "#e8f0f5", kind: "glass", opacity: 0.22 }) === undefined, "physical glass: the inside wall draws first, the outside keeps its body's order");
  // A vessel's inside takes its outside's own ref (no side): its PIECE makes it the inside wall, so
  // it and its floor draw before the pressed outside (decor-shape-vases.md §0.1 D0) — the outside, a
  // non-glass inside and an event's room keep their order.
  const vessel = { colour: "#f4f8fc", kind: "crystal", opacity: 0.28 } as const;
  assert(own.glassOrder(vessel, "body.inside") === INSIDE_GLASS_ORDER && own.glassOrder(vessel, "cup.inside") === INSIDE_GLASS_ORDER && own.glassOrder(vessel, "body.outside") === undefined && own.glassOrder(vessel, null) === undefined && own.glassOrder(vessel) === undefined, "physical glass: a vessel's inside piece draws before its outside, in the outside's own ref");
  assert(materials.glassOrder(vessel, "body.inside") === undefined && own.glassOrder({ colour: "#ffffff", kind: "matte" }, "body.inside") === undefined, "physical glass: …but not in an event's room, nor an inside that is not glass");
  // D0 try 2: order alone lets the outside's faces BEHIND the inside win (a tray's foot over its
  // floor), so the inside draws in a twin that WRITES depth — the same twin each time, the source's
  // look, freed with it — and nothing else changes: the outside, an event's room, a back-faced inside.
  const vesselMat = own.get(vessel, false);
  const insideTwin = own.insideGlass(vesselMat, vessel, "body.inside");
  assert(insideTwin !== vesselMat && insideTwin.depthWrite === true && vesselMat.depthWrite === false && own.insideGlass(vesselMat, vessel, "cup.inside") === insideTwin && insideTwin.type === vesselMat.type && (insideTwin as unknown as { transmission: number }).transmission === (vesselMat as unknown as { transmission: number }).transmission, "physical glass: a vessel's inside draws in a depth-writing twin of its own material, one per material");
  const eventMat = materials.get(vessel, false);
  const backRef = { ...vessel, side: "back" as const };
  const backMat = own.get(backRef, false);
  assert(own.insideGlass(vesselMat, vessel, "body.outside") === vesselMat && own.insideGlass(vesselMat, vessel, null) === vesselMat && materials.insideGlass(eventMat, vessel, "body.inside") === eventMat && own.insideGlass(backMat, backRef, "body.inside") === backMat, "physical glass: the outside, an event's room and a back-faced inside draw in their own material, as before");
  let freed = false;
  insideTwin.addEventListener("dispose", () => { freed = true; });
  vesselMat.dispose();
  assert(freed, "physical glass: the inside's twin is freed with its material");
  assert(materials.glassOrder({ colour: "#e8f0f5", kind: "glass", opacity: 0.22, side: "back" }) === undefined && own.glassOrder({ colour: "#ffffff", kind: "matte", side: "back" }) === undefined, "physical glass: an event's room and anything not physical glass keep their order");
  // …and its stored opacity still parts clear from cloudy: clear exactly as before, cloudier rougher.
  const cloudy = own.get({ colour: "#e8f0f5", kind: "glass", opacity: 0.55 }, false) as unknown as { roughness: number; transmission: number };
  const clear = clearGlass as unknown as { roughness: number; transmission: number };
  assert(near(clear.roughness, 0.04) && clear.transmission === 1 && glassCloud({ kind: "glass" }) === 0, "physical glass: clear glass (at GLASS_OPACITY or under) is as it was");
  assert(cloudy.roughness > clear.roughness + 0.2 && cloudy.transmission < 1 && glassCloud({ kind: "glass", opacity: 0.6 }) === 1, "physical glass: a cloudier stored opacity is rougher and passes less");
  // The ONE see-through rule (scene-rules.ts seeThrough) gates the physical glass, the drawn opacity and the shadow.
  for (const ref of [{ kind: "glass" }, { kind: "glass", opacity: 0.59 }, { kind: "glass", opacity: 0.6 }, { kind: "crystal" }, { kind: "crystal", opacity: 0.28 }] as const)
    assert(isPhysicalGlass(ref) === seeThrough(ref) && (shadowShare(ref) !== null) === seeThrough(ref), `see-through: physical glass and the partial shadow agree (${ref.kind} ${"opacity" in ref ? ref.opacity : "default"})`);
  // The lit falloff's anchor must be in three's physical shader, or every lit shade goes flat.
  const litPatched = withLitFalloff(ShaderLib.physical.fragmentShader);
  assert(litPatched !== null && litPatched.includes("totalEmissiveRadiance *= mix("), "lit: three's physical shader still has the emissive-map anchor");
  // …and so must the up-lights' two, or every curtain loses its light.
  const washPatched = withWash({ vertexShader: ShaderLib.physical.vertexShader, fragmentShader: ShaderLib.physical.fragmentShader });
  assert(!!washPatched && washPatched.fragmentShader.includes("washPool") && washPatched.vertexShader.includes("vWashAt ="), "up-lights: three's physical shader still has both anchors");
  const washCache = new MaterialCache();
  const cloth = (atMm: number) => washCache.get({ colour: "#4e372c", kind: "fabric", wash: { kind: "line", x: 1, y: 0, atMm, everyMm: 2800 } }, false);
  assert(cloth(0) !== cloth(900) && cloth(0).customProgramCacheKey() === cloth(900).customProgramCacheKey(), "up-lights: lamps elsewhere are another material and the same program");
  assert(cloth(0).emissiveIntensity === 0 && washCache.setWash(1) && cloth(0).emissiveIntensity === 1 && !washCache.setWash(1), "up-lights: off in the studio, and the mood's strength is a uniform");
  washCache.dispose();
  // The cache starts at the studio's level (the dialog's default mood): no hand-copied literal to drift.
  const fresh = new MaterialCache(undefined, 4, true);
  fresh.get({ colour: "#e8c49a", kind: "lit" }, false);
  assert(!fresh.setLit(LIT_BY_MOOD.studio) && fresh.setLit(LIT_BY_MOOD.day), "lit: a new cache is at LIT_BY_MOOD.studio already");
  fresh.dispose();
  // A phone keeps the sheet whatever a product's room asks (device.ts transmission).
  assert(CAPABLE.transmission && !MODEST.transmission && resolveDevice({ shadows: false }).transmission, "device: physical glass on a capable machine only");
}
const wood = materials.get({ colour: "#b98a5e", kind: "matte", texture: "wood" }, false);
assert(wood.map === null && wood.color.getHexString() !== "ffffff", "textured ref without a document: no map, the colour kept");
const paving = { colour: "#d9d3c7", kind: "matte", texture: "paving" } as const;
const groundMat = materials.get(paving, false, -2);
const floorMat = materials.get(paving, false, 0);
const surfaceMat = materials.get(paving, false, 1);
assert(groundMat !== floorMat && floorMat !== surfaceMat, "materials: the same paving at three floor ranks is three materials");
assert(groundMat.polygonOffset && groundMat.polygonOffsetFactor === 2 && groundMat.polygonOffsetUnits === 2, "ground (rank −2): pushed back by a polygon offset of +2");
assert(!floorMat.polygonOffset, "floor (rank 0): no offset — the reference plane");
assert(surfaceMat.polygonOffset && surfaceMat.polygonOffsetFactor === -1, "a surface on the floor (rank 1): pulled toward the camera by −1");
// An LED face (spec 2026-11-07 §7): emissive in its colour, brightened by the mood as a uniform.
{
  const led = materials.get({ colour: "#ff8800", kind: "glow" }, false);
  assert(led.emissive.getHexString() === "ff8800" && near(led.emissiveIntensity, 1), "glow: emissive in its own colour");
  assert(materials.setGlow(GLOW_BY_MOOD.night) && near(led.emissiveIntensity, GLOW_BY_MOOD.night) && !materials.setGlow(GLOW_BY_MOOD.night), "glow: the mood writes its strength in place, once");
  assert(near(materials.get({ colour: "#00ff00", kind: "glow" }, false).emissiveIntensity, GLOW_BY_MOOD.night), "glow: a face made later starts at the mood's strength");
  assert(GLOW_BY_MOOD.day < GLOW_BY_MOOD.evening && GLOW_BY_MOOD.evening < GLOW_BY_MOOD.night, "glow: faint by day, full at night");
  materials.setGlow(1);
}
assert(materials.get(paving, false) === floorMat, "materials: rank 0 is the plain material");
// Shine (the item editor round): מט · סאטן · מבריק as roughness, absent = the kind's own.
{
  assert(SHINE_ROUGHNESS.matte === 0.9 && SHINE_ROUGHNESS.satin === 0.55 && SHINE_ROUGHNESS.gloss === 0.2, "shine: matte 0.9, satin 0.55, gloss 0.2");
  assert(near(materials.get({ colour: "#4b3a6e", kind: "fabric" }, false).roughness, 0.82), "shine absent: a cloth keeps its own roughness");
  assert(near(materials.get({ colour: "#4b3a6e", kind: "fabric", shine: "gloss" }, false).roughness, SHINE_ROUGHNESS.gloss), "shine: a glossy cloth (satin ribbon) is smooth");
  assert(near(materials.get({ colour: "#ff0000", kind: "metal", shine: "matte" }, false).roughness, SHINE_ROUGHNESS.matte), "shine: a brushed (matte) metal is rough");
  assert(near(materials.get({ colour: "#b98a5e", kind: "matte", texture: "wood", shine: "satin" }, false).roughness, SHINE_ROUGHNESS.satin), "shine: beats a texture's own finish");
  assert(materials.get({ colour: "#ff0000", kind: "metal", shine: "matte" }, false) !== materials.get({ colour: "#ff0000", kind: "metal" }, false), "shine: part of the material's key");
  // …only where it means something: a surface that is its own light, or water, or cut crystal, is
  // what it is — a shine on it is ignored (the builder may still carry one up the finish tree).
  assert(!shineApplies("glow") && shineApplies("fabric"), "shineApplies: not on a glowing face, yes on a cloth");
  assert(!shineApplies("water") && !shineApplies("emissive") && !shineApplies("crystal"), "shineApplies: not on water, a lit (emissive) surface or cut crystal");
  const shone: MaterialKind[] = ["matte", "fabric", "gloss", "glass", "metal", "foliage", "leaves", "petal"];
  assert(shone.every(shineApplies), "shineApplies: every other kind takes it");
  assert(near(materials.get({ colour: "#ff8800", kind: "glow", shine: "matte" }, false).roughness, 0.5), "shine on a glowing face: its own roughness kept");
  assert(near(materials.get({ colour: "#3b6e8f", kind: "water", shine: "matte" }, false).roughness, 0.08), "shine on water: its own roughness kept");
  assert(near(materials.get({ colour: "#ffd27a", kind: "emissive", shine: "gloss" }, false).roughness, 0.6), "shine on a lit surface: its own roughness kept");
  assert(near(materials.get({ colour: "#eef4f8", kind: "crystal", shine: "matte" }, false).roughness, 0.02), "shine on cut crystal: mirror-smooth as ever");
}
// Patterns: without a document there is no canvas — no map, the plain colour kept; a fabric photo
// that has not loaded (or never will) leaves the part in its colour, never black, never white.
{
  const striped = materials.get({ colour: "#8b2d3a", kind: "fabric", pattern: { kind: "stripes", colours: ["tone", "darker"], widthsMm: [45, 45], direction: "along" } }, false);
  assert(striped.map === null && striped.color.getHexString() === "8b2d3a", "a pattern without a document: no map, the colour kept");
  const photoRef = { colour: "#8b2d3a", kind: "fabric", pattern: { kind: "image", url: "/api/files/org/product/a.jpg", tileMm: 300, rotationDeg: 30 } } as const;
  const photo = materials.get(photoRef, false);
  const swatch = photo.map as DataTexture | null;
  assert(
    !!swatch?.isDataTexture && swatch.image.width === 1 && swatch.image.height === 1 && Array.from(swatch.image.data as Uint8Array).join() === "139,45,58,255" && swatch.colorSpace === SRGBColorSpace,
    "a fabric photo not (yet) loaded: a 1×1 map of its own colour, in sRGB — the program is compiled with its map from the start",
  );
  assert(photo.color.getHexString() === "ffffff", "…over white, so the part shows exactly its colour (never black, never white) until the photo is in — and for good if it never comes");
  assert(materials.get({ ...photoRef, shine: "gloss" }, false).map === swatch, "…one 1×1 map per colour, shared");
  const version = photo.version;
  const arrived = new Texture();
  wearPhoto(photo, arrived);
  assert(photo.map === arrived && photo.version === version && photo.color.getHexString() === "ffffff", "the photo, once in, takes the 1×1 map's place — no needsUpdate, so the program stays the one compiled behind the gate");
  const basket = materials.get({ colour: "#c8a165", kind: "fabric", pattern: { kind: "basket" } }, false);
  assert(basket !== materials.get({ colour: "#c8a165", kind: "fabric" }, false), "a woven surface is its own material");
}
// A rug's print with clear pixels (MaterialRef.imageAlpha, lib/scene/rug-print.ts — a logo on a clear
// PNG): CUT OUT, as the leaf cards are. Never `transparent`: that put the film in three's sorted pass
// with glass and crystal, which write no depth, so a vase on the rug could be painted over (PR #101's
// review). Until the picture is in it wears a CLEAR 1×1 map — nothing drawn, never a black square.
{
  const printRef = { colour: "#ffffff", kind: "fabric", image: { url: "/api/files/org/product/logo.png", fit: "stretch" }, imageAlpha: true } as const;
  const film = materials.get(printRef, false);
  assert(!film.transparent && film.depthWrite && near(film.alphaTest, 0.5) && film.alphaToCoverage, "a print with clear pixels: cut out at half cover in the opaque pass, writing depth — never sorted against glass");
  const clear = film.map as DataTexture | null;
  assert(
    !!clear?.isDataTexture && clear.image.width === 1 && clear.image.height === 1 && Array.from(clear.image.data as Uint8Array).join() === "0,0,0,0" && film.color.getHexString() === "ffffff",
    "…a clear 1×1 map over white until the picture is in: nothing drawn while it loads (it drew black), and for good if it never comes",
  );
  const version = film.version;
  const logo = new Texture();
  wearPhoto(film, logo);
  assert(film.map === logo && film.version === version && near(film.alphaTest, 0.5), "…the picture takes its place on arrival — no needsUpdate, the program compiled behind the gate stays");
}
// A cut-out's ALPHA is laid over what is under it (EVE-169): coverage leaves the smoothed alpha in the
// pixel, and the live canvas is see-through, so a cut edge under 1 showed the PAGE — a light, dotted rim
// round a print on a white page (green on a green one). Its colour replaces what is under it, as an
// opaque thing's does; its alpha is a + under × (1 − a): 1 over the rug or the sky. The leaf cards too.
{
  const alphaOver = (m: Material) =>
    m.blending === CustomBlending &&
    m.blendEquation === AddEquation && m.blendSrc === OneFactor && m.blendDst === ZeroFactor &&
    m.blendEquationAlpha === AddEquation && m.blendSrcAlpha === OneFactor && m.blendDstAlpha === OneMinusSrcAlphaFactor &&
    !m.transparent && m.alphaToCoverage;
  const film = materials.get({ colour: "#ffffff", kind: "fabric", image: { url: "/api/files/org/product/logo.png", fit: "stretch" }, imageAlpha: true }, false);
  assert(alphaOver(film), "a print's film: colour replaced, alpha laid over the rug's — never the page through its cut edge");
  const leaves = materials.get({ colour: "#5d7a4a", kind: "leaves" }, false);
  assert(alphaOver(leaves) && near(leaves.alphaTest, 0.5), "a leaf card: cut the same way, its alpha over the sky's");
  // A JPEG print (EVE-169 #3): a film over the rug like any print — CLEAR until its picture is in (it
  // drew a near-black rectangle while it loaded), then the photo, which has no clear pixel to cut.
  const jpeg = materials.get({ colour: "#ffffff", kind: "fabric", image: { url: "/api/files/org/product/photo.jpg", fit: "stretch" }, imageAlpha: true }, false);
  const held = jpeg.map as DataTexture | null;
  assert(alphaOver(jpeg) && !!held?.isDataTexture && Array.from(held.image.data as Uint8Array).join() === "0,0,0,0", "a JPEG print: the rug shows through it until the photo is in, never black");
  // …and what is under it is opaque whatever the draw order: the sky is drawn LAST (renderOrder 1000),
  // and three sorts the opaque pass by material, so a leaf card against the sky, or a print whose
  // material is older than its rug's, is drawn over the CLEAR. The live viewer clears opaque (the sky
  // covers every pixel anyway); headless, a leaf edge against the sky still let the page through.
  // Read as CODE: comments out first, so a commented-out call is no call (PR #114's review).
  const viewer = readFileSync("components/scene/scene-viewer.tsx", "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  const createdAt = viewer.indexOf("onCreated={({ gl }) => {");
  const created = createdAt < 0 ? "" : viewer.slice(createdAt, viewer.indexOf("}}", createdAt));
  assert(/^\s*gl\.setClearAlpha\(1\);/m.test(created), "the live viewer clears to an opaque alpha: a cut edge drawn before the sky is laid over 1, never the page");
}
// A SURFACE'S own picture (MaterialRef.image without imageAlpha — a catalog rug's, a tablecloth's, a
// part's; EVE-165) lies over the surface's OWN colour: nothing is under a surface to show, so a clear
// PNG's clear pixels (stored black) show the colour, as on the plan — never a black square, never cut.
// Until the picture is in (and in Node, for good) it is the colour's 1×1 swatch, a JPEG's too.
{
  const rugRef = { colour: "#d8c7a4", kind: "fabric", image: { url: "/api/files/org/product/rug.png", fit: "stretch" } } as const;
  const rug = materials.get(rugRef, false);
  const swatch = rug.map as DataTexture | null;
  assert(
    !!swatch?.isDataTexture && Array.from(swatch.image.data as Uint8Array).join() === "216,199,164,255" && rug.color.getHexString() === "ffffff",
    "a clear PNG on a rug's surface: its colour's 1×1 map over white until the picture (laid over that colour) is in — it drew black",
  );
  assert(!rug.transparent && rug.alphaTest === 0 && !rug.alphaToCoverage && rug.blending !== CustomBlending, "…opaque, never cut out: nothing is under a surface");
  const cloth = materials.get({ colour: "#f2e6e9", kind: "fabric", image: { url: "/api/files/org/product/damask.png", fit: "tile", tileMm: 400 } }, false);
  assert(Array.from((cloth.map as DataTexture).image.data as Uint8Array).join() === "242,230,233,255", "a tablecloth's clear PNG tile: the cloth's colour until it is in");
  const photo = materials.get({ colour: "#8b2d3a", kind: "matte", image: { url: "/api/files/org/product/wood.jpg", fit: "tile", tileMm: 600 } }, false);
  assert(Array.from((photo.map as DataTexture).image.data as Uint8Array).join() === "139,45,58,255", "a JPEG surface: its colour until it is in (it drew black while it loaded)");
  const version = rug.version;
  const arrived = new Texture();
  wearPhoto(rug, arrived);
  assert(rug.map === arrived && rug.version === version, "…the picture takes the swatch's place on arrival, no recompile");
}
// A print's picture is laid with its clear texels' colour BLED in from the logo (`bleedClear`), every
// alpha kept: the GPU's filtering and mipmaps no longer mix the stored black into the cut edge — the
// dark rim at a distance and at grazing angles (PR #101's review).
{
  const W = 4;
  const px = new Uint8ClampedArray(W * W * 4);
  const at = (x: number, y: number) => (y * W + x) * 4;
  px.set([200, 40, 20, 255], at(1, 1));
  px.set([10, 220, 30, 128], at(2, 1));
  bleedClear(px, W, W);
  const clearOk = [0, 1, 2, 3].every((y) => [0, 1, 2, 3].every((x) => (x === 1 || x === 2) && y === 1 ? true : px[at(x, y) + 3] === 0 && px[at(x, y)] > 0));
  assert(clearOk, "bleed: every clear texel takes a colour from the covered ones, and stays clear");
  assert(px.slice(at(1, 1), at(1, 1) + 4).join() === "200,40,20,255" && px.slice(at(2, 1), at(2, 1) + 4).join() === "10,220,30,128", "bleed: a covered texel, whole or partly, keeps its own colour and alpha");
  const near1 = px.slice(at(0, 1), at(0, 1) + 3);
  assert(near1[0] > near1[1], `bleed: a clear texel beside the red one leans red (got ${near1.join()})`);
  const blank = new Uint8ClampedArray(16);
  bleedClear(blank, 2, 2);
  assert(blank.every((v) => v === 0), "bleed: a picture with no cover at all is left as it is");
  const solid = new Uint8ClampedArray([1, 2, 3, 255, 4, 5, 6, 255]);
  bleedClear(solid, 2, 1);
  assert(solid.join() === "1,2,3,255,4,5,6,255", "bleed: a picture with no clear texel is left as it is");
}
materials.dispose();

// --- the BROWSER path of a designer's picture (PR #114's review): a stand-in `document` (a canvas
// whose 2D context really fills, composites and reads its pixels) and a stand-in loader, so what a
// picture is MADE into is seen, not only the 1×1 swatch Node wears for good ---
{
  type Px = { width: number; height: number; data?: Uint8ClampedArray };
  const hex = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  let canvases = 0;
  class FakeCtx {
    fillStyle = "#000000";
    readonly px: Uint8ClampedArray;
    constructor(readonly canvas: FakeCanvas) {
      this.px = new Uint8ClampedArray(canvas.width * canvas.height * 4);
    }
    fillRect(): void {
      // A colour no device can draw — the check's stand-in for a canvas that throws (#4).
      if (this.fillStyle === "#ff00ff") throw new Error("no canvas");
      const [r, g, b] = hex(this.fillStyle);
      for (let i = 0; i < this.px.length; i += 4) this.px.set([r, g, b, 255], i);
    }
    drawImage(image: Px, _x: number, _y: number, w: number, h: number): void {
      if (!image.data || image.width !== w || image.height !== h) return;
      for (let i = 0; i < this.px.length; i += 4) {
        const a = image.data[i + 3] / 255;
        const da = this.px[i + 3] / 255;
        const oa = a + da * (1 - a);
        for (let k = 0; k < 3; k++) this.px[i + k] = oa === 0 ? 0 : Math.round((image.data[i + k] * a + this.px[i + k] * da * (1 - a)) / oa);
        this.px[i + 3] = Math.round(oa * 255);
      }
    }
    getImageData(_x: number, _y: number, w: number, h: number) {
      return { data: this.px.slice(), width: w, height: h };
    }
  }
  class FakeCanvas {
    width = 0;
    height = 0;
    ctx: FakeCtx | null = null;
    getContext(): FakeCtx {
      this.ctx ??= new FakeCtx(this);
      return this.ctx;
    }
  }
  const host = globalThis as { document?: unknown };
  host.document = {
    createElement: () => {
      canvases++;
      return new FakeCanvas();
    },
  };
  // Pictures by name: a clear PNG tile (one covered texel, one half, two clear), a logo, a photo.
  const tile: Px = { width: 2, height: 2, data: new Uint8ClampedArray([200, 30, 30, 255, 0, 0, 0, 0, 0, 0, 200, 128, 0, 0, 0, 0]) };
  const logo: Px = { width: 4, height: 4, data: new Uint8ClampedArray(64) };
  logo.data!.set([240, 230, 210, 255], (1 * 4 + 1) * 4);
  const pictures: Record<string, Px> = { "damask.png": tile, "logo.png": logo, "wood.jpg": { width: 2, height: 2 }, "big.png": { width: 4096, height: 2048 }, "bigtile.png": { width: 4096, height: 2048 } };
  const loads: { url: string; texture: Texture; arrive: () => void; fail: () => void }[] = [];
  const loader = {
    load(url: string, onLoad?: (t: Texture) => void, _progress?: unknown, onError?: (e: unknown) => void): Texture {
      const texture = new Texture();
      const name = url.slice(url.lastIndexOf("/") + 1);
      loads.push({ url, texture, arrive: () => ((texture.image = pictures[name]), onLoad?.(texture)), fail: () => onError?.(new Error("404")) });
      return texture;
    },
  } as unknown as PictureLoader;
  const loadOf = (name: string) => loads.find((l) => l.url.endsWith(`/${name}`))!;
  let redraws = 0;
  const browser = new MaterialCache(() => redraws++, 4, false, loader);
  const at = (c: FakeCanvas, x: number, y: number) => Array.from(c.ctx!.px.slice((y * c.width + x) * 4, (y * c.width + x) * 4 + 4)).join();
  const swatchOf = (m: { map: Texture | null }) => Array.from(((m.map as DataTexture | null)?.image.data as Uint8Array | undefined) ?? []).join();

  // A clear PNG tile on a cloth: its colour's swatch while it loads, then the picture laid OVER the
  // colour — a clear texel IS the colour, never the black it stores — on the same program.
  const clothRef = (colour: string) => ({ colour, kind: "fabric", image: { url: "/api/files/org/product/damask.png", fit: "tile", tileMm: 400 } }) as const;
  const cloth = browser.get(clothRef("#f2e6e9"), false);
  assert(swatchOf(cloth) === "242,230,233,255", "browser: a clear PNG on a cloth wears its colour's swatch while it loads");
  const version = cloth.version;
  loadOf("damask.png").arrive();
  const over = cloth.map?.image instanceof FakeCanvas ? cloth.map.image : undefined;
  assert(!!over && cloth.version === version && redraws === 1, "browser: …then the picture made over its colour takes the swatch's place, no recompile, and the frame is redrawn");
  assert(!!over && at(over, 1, 0) === "242,230,233,255" && at(over, 1, 1) === "242,230,233,255", `browser: a clear texel is the cloth's colour, never black (got ${over ? at(over, 1, 0) : "none"})`);
  assert(!!over && at(over, 0, 0) === "200,30,30,255" && at(over, 0, 1) === "121,115,216,255", `browser: a covered texel is the picture's, a half one laid over the colour (got ${over ? `${at(over, 0, 0)} / ${at(over, 0, 1)}` : "none"})`);
  assert(cloth.map!.colorSpace === SRGBColorSpace && near(cloth.map!.repeat.x, 2.5), "browser: …laid at its tile (40 cm) in sRGB");
  // A JPEG on a surface has no clear pixel: worn as it is, no canvas made.
  const made = canvases;
  const wood = browser.get({ colour: "#8b2d3a", kind: "matte", image: { url: "/api/files/org/product/wood.jpg", fit: "tile", tileMm: 600 } }, false);
  loadOf("wood.jpg").arrive();
  assert(wood.map === loadOf("wood.jpg").texture && canvases === made, "browser: a JPEG surface wears the photo as it is, no canvas");
  // A picture that never comes leaves the colour for good.
  const lost = browser.get({ colour: "#334455", kind: "fabric", image: { url: "/api/files/org/product/gone.png", fit: "stretch" } }, false);
  loadOf("gone.png").fail();
  assert(swatchOf(lost) === "51,68,85,255", "browser: a picture that fails to load leaves the surface its colour");
  // A print: a film cut over the rug; once in, its CLEAR texels carry the logo's colour (bled), their
  // alpha still 0, uploaded straight and the right way up as a loaded picture is.
  const printRef: MaterialRef = { colour: "#ffffff", kind: "fabric", image: { url: "/api/files/org/product/logo.png", fit: "stretch" }, imageAlpha: true };
  const film = browser.get(printRef, false);
  assert(swatchOf(film) === "0,0,0,0", "browser: a print wears the clear swatch while it loads");
  loadOf("logo.png").arrive();
  const bledImage = film.map?.image as { data?: Uint8ClampedArray } | undefined;
  const bled = bledImage?.data ? { data: bledImage.data } : undefined;
  assert(!!bled?.data && film.map!.flipY && !film.map!.premultiplyAlpha, "browser: a print's picture goes up as its bytes, flipped and unpremultiplied (a canvas would premultiply the bleed away)");
  assert(!!bled && bled.data[3] === 0 && bled.data[0] === 240 && bled.data[1] === 230 && bled.data[2] === 210, `browser: a print's clear texel carries the logo's colour, still clear (got ${bled ? Array.from(bled.data.slice(0, 4)).join() : "none"})`);
  // A picture larger than the room needs: a surface's at most SURFACE_LONG_SIDE by how it is laid — a
  // stretched one is ONE copy over the whole shape, a 4 m rug ~4 mm a texel at 1024 (EVE-180), so it
  // keeps more than a tile does — a print's the upload's.
  assert(SURFACE_LONG_SIDE.stretch === 2048 && SURFACE_LONG_SIDE.tile === 1024, "browser: a stretched surface picture is redrawn at up to 2048, a tile at 1024");
  browser.get({ colour: "#ffffff", kind: "fabric", image: { url: "/api/files/org/product/big.png", fit: "stretch" } }, false);
  browser.get({ colour: "#ffffff", kind: "fabric", image: { url: "/api/files/org/product/big.png", fit: "stretch" }, imageAlpha: true }, false);
  browser.get({ colour: "#ffffff", kind: "fabric", image: { url: "/api/files/org/product/bigtile.png", fit: "tile", tileMm: 400 } }, false);
  const sized: FakeCanvas[] = [];
  const createElement = (host.document as { createElement: () => FakeCanvas }).createElement;
  (host.document as { createElement: () => FakeCanvas }).createElement = () => {
    const c = createElement();
    sized.push(c);
    return c;
  };
  loadOf("big.png").arrive();
  loadOf("bigtile.png").arrive();
  (host.document as { createElement: () => FakeCanvas }).createElement = createElement;
  const sizes = sized.map((c) => `${c.width}×${c.height}`).join(", ");
  assert(sized.length === 3 && sized[0].width === SURFACE_LONG_SIDE.stretch && sized[0].height === SURFACE_LONG_SIDE.stretch / 2 && sized[1].width === 2400, `browser: a big stretched surface picture is redrawn at ${SURFACE_LONG_SIDE.stretch}, a print at the upload's 2400 (got ${sizes})`);
  assert(sized[2]?.width === SURFACE_LONG_SIDE.tile && sized[2].height === SURFACE_LONG_SIDE.tile / 2, `browser: a big TILED surface picture is redrawn at ${SURFACE_LONG_SIDE.tile} (got ${sizes})`);

  // The SWEEP (PR #114's review): a colour tried on a cloth and left made a picture of its own, kept for
  // the viewer's life. After each build, what the scene no longer wears goes — canvas, GPU copy, the
  // materials made for it — and what it still wears stays, the same objects.
  let freed = 0;
  let current = cloth;
  let currentRef: MaterialRef = clothRef("#f2e6e9");
  const live = (...refs: MaterialRef[]) => refs;
  browser.sweepPictures(live(currentRef, printRef));
  assert(browser.get(printRef, false) === film && film.map?.image === bledImage, "browser sweep: a picture the scene still wears is kept, the same objects");
  const before = canvases;
  let sweptOk = true;
  for (let i = 0; i < 20; i++) {
    const ref = clothRef(`#${(0x204060 + i * 0x0a0b0c).toString(16).padStart(6, "0").slice(-6)}`);
    const mat = browser.get(ref, false);
    const was = current.map!;
    was.addEventListener("dispose", () => freed++);
    const canvas = was.image as FakeCanvas;
    const gone = browser.sweepPictures(live(ref, printRef));
    if (gone !== 1 || canvas.width !== 0 || browser.get(ref, false) !== mat) sweptOk = false;
    current = mat;
    currentRef = ref;
  }
  assert(sweptOk && freed === 20 && canvases - before === 20, `browser sweep: 20 colours tried on a cloth leave ONE picture made — each left one freed, its canvas emptied, its material let go; the live one kept (freed ${freed})`);
  const first = browser.get(clothRef("#f2e6e9"), false);
  assert(first !== cloth && first.map?.image instanceof FakeCanvas && first.map !== cloth.map, "browser sweep: a colour let go is made afresh when it comes back — its material was let go with its picture");
  assert(loadOf("damask.png").texture.image === tile && browser.sweepPictures(live(currentRef, printRef)) === 1, "browser sweep: the source picture stays, for the next colour");
  // A picture swept before its source is in draws nothing when it lands.
  browser.get({ colour: "#abcdef", kind: "fabric", image: { url: "/api/files/org/product/late.png", fit: "stretch" } }, false);
  browser.sweepPictures(live(currentRef));
  pictures["late.png"] = tile;
  const beforeLate = canvases;
  loadOf("late.png").arrive();
  assert(canvases === beforeLate, "browser sweep: a picture swept while its source loads makes nothing when the source lands");
  // The scene's refs, as the sweep is handed them: every body's and every part's.
  const body = { kind: "body", id: "b", material: clothRef("#111111"), instances: [], tag: { type: "tables" }, parts: [{ shape: "sphere", r: 1, at: vec3(0, 0, 0), material: clothRef("#222222") }, { shape: "sphere", r: 1, at: vec3(0, 0, 0) }] } as unknown as BodyNode;
  assert([...refsOf([body])].map((r) => r.colour).join() === "#111111,#222222", "refsOf: a body's own ref and each part's own");
  const nodes = readFileSync("components/scene/scene-nodes.tsx", "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  assert(/caches\.material\.sweepPictures\(refsOf\(bodies\)\)/.test(nodes), "scene-nodes: the picture sweep runs after every build, beside the geometry's");

  // A make that throws (a canvas the device cannot give) fails ITS picture alone: the source's other
  // makes still run and the frame is still redrawn.
  const warn = console.warn;
  console.warn = () => {};
  const broken = browser.get({ colour: "#ff00ff", kind: "fabric", image: { url: "/api/files/org/product/two.png", fit: "stretch" } }, false);
  const fine = browser.get({ colour: "#00aa00", kind: "fabric", image: { url: "/api/files/org/product/two.png", fit: "stretch" } }, false);
  pictures["two.png"] = tile;
  const redrawn = redraws;
  let escaped = false;
  try {
    loadOf("two.png").arrive();
  } catch {
    escaped = true;
  }
  console.warn = warn;
  assert(!escaped && swatchOf(broken) === "255,0,255,255" && fine.map?.image instanceof FakeCanvas && redraws === redrawn + 1, "browser: a picture that cannot be drawn keeps its swatch, alone — the others are made and the frame redrawn");

  // A viewer that unmounts before a picture lands makes nothing from it: no canvas, no bleed.
  const gone = new MaterialCache(undefined, 4, false, loader);
  gone.get({ colour: "#ffffff", kind: "fabric", image: { url: "/api/files/org/product/after.png", fit: "stretch" }, imageAlpha: true }, false);
  gone.dispose();
  pictures["after.png"] = logo;
  const beforeAfter = canvases;
  loadOf("after.png").arrive();
  assert(canvases === beforeAfter, "browser: a picture landing after the viewer is gone makes nothing (dispose clears the makes)");
  browser.dispose();
  delete host.document;
}

// --- mirrored instances: drawn as a set of their own, right side out ---
{
  const identity: Transform = { at: vec3(0, 0, 0), rotationDeg: 0 };
  const flipped: Transform = { at: vec3(0, 0, 0), rotationDeg: 0, mirrored: true };
  const quarter: Transform = { at: vec3(0, 0, 0), rotationDeg: 90 };
  const sets = splitMirrored([identity, flipped, quarter]);
  assert(sets.plain.length === 2 && sets.mirrored.length === 1, "splitMirrored: [identity, a mirror, a quarter turn] is 2 plain and 1 mirrored");
  assert(sets.plain[0] === identity && sets.plain[1] === quarter && sets.mirrored[0] === flipped, "…the transforms themselves, each set in its order");
  // Every other way a transform is written: by the sign of its instance matrix's determinant, as three
  // composes it (./drawn-bodies.ts instanceMatrix) — a lean and a spin are proper turns, a negative
  // scale on its own scales both plan axes (a half turn, not a mirror).
  const sweep: Transform[] = [
    { at: vec3(1200, -300, 50), rotationDeg: 37 },
    { at: vec3(1200, -300, 50), rotationDeg: 37, mirrored: true, scale: 0.6 },
    { at: vec3(0, 0, 0), rotationDeg: 0, scale: -1 },
    { at: vec3(0, 0, 0), rotationDeg: 0, scale: -1, mirrored: true },
    { at: vec3(-50, 80, 900), rotationDeg: 200, tiltDeg: 35, spinDeg: 70 },
    { at: vec3(-50, 80, 900), rotationDeg: 200, tiltDeg: 35, spinDeg: 70, mirrored: true },
  ];
  const swept = splitMirrored(sweep);
  const det = (t: Transform) => instanceMatrix(t, new Matrix4()).determinant();
  assert(sweep.every((t) => (det(t) < 0) === swept.mirrored.includes(t)) && swept.plain.length + swept.mirrored.length === sweep.length, "splitMirrored: by the sign of each instance matrix's determinant (tilt, spin, scale, a negative scale)");
  // The mirrored set's mesh wears the mirror itself (three then winds its front faces clockwise, as it
  // does for one mirrored mesh): each instance inside it is a PROPER matrix, and the two together are
  // the instance where it stands.
  const mirror = new Matrix4().makeScale(...SET_MIRROR);
  assert(mirror.determinant() < 0, "a mirrored set's mesh is itself mirrored (a negative determinant: three flips its front faces)");
  const placed = swept.mirrored.every((t) => {
    const inSet = instanceMatrixIn(t, true, new Matrix4());
    const whole = mirror.clone().multiply(inSet);
    const own = instanceMatrix(t, new Matrix4());
    return inSet.determinant() > 0 && whole.elements.every((e, i) => near(e, own.elements[i], 1e-9));
  });
  assert(placed, "…each instance in it a proper matrix, the set's mirror × it = the instance as it stands");
  assert(swept.plain.every((t) => instanceMatrixIn(t, false, new Matrix4()).equals(instanceMatrix(t, new Matrix4()))), "a plain set's instance is its own matrix");
}

// --- the viewer's rules ---
assert(near(intensityOf(0.4), 1.5) && near(intensityOf(0.7), 5) && near(intensityOf(1), 7.5), "lights: a candle 1.5 cd, a bulb 5, a lamp 7.5");
assert(near(intensityOf(0.5), 1.5 + 3.5 / 3) && near(intensityOf(0), 0) && near(intensityOf(2), 7.5), "lights: linear between, clamped past 1");
assert(near(lightDistanceM(0.025), 1.6) && near(lightDistanceM(0.1), 1.9), "lights: a flame reaches 1.6 m, a lamp's bulb 1.9");
const lit = pickLit(
  [
    { index: 0, lamp: false, distance: 1 },
    { index: 1, lamp: true, distance: 50 },
    { index: 2, lamp: false, distance: 4 },
    { index: 3, lamp: true, distance: 9 },
    { index: 4, lamp: false, distance: 2 },
  ],
  3,
);
assert(lit.join() === "3,1,0", "lights: both lamps first (nearest first), then the nearest candle");
assert(pickLit([{ index: 0, lamp: false, distance: 1 }], 0).length === 0 && pickLit([], 5).length === 0, "lights: none asked or none there = none");
assert(pickLit([{ index: 7, lamp: false, distance: 1 }], 16).join() === "7", "lights: fewer emitters than the pool = all of them");
const fill: BodyNode["lod"] = { tier: "near", beyondMm: 15000 };
assert(lodVisibility(fill, false, 14000, 1).main && !lodVisibility(fill, false, 16000, 1).main, "lod: a near body shows up to its threshold and hides past it");
assert(!lodVisibility(fill, false, 8000, 0.5).main && lodVisibility(fill, false, 7000, 0.5).main, "lod: a phone's 0.5 halves the threshold");
const farBody: BodyNode["lod"] = { tier: "far", beyondMm: 15000 };
assert(!lodVisibility(farBody, false, 14000, 1).main && lodVisibility(farBody, false, 16000, 1).main, "lod: a far body is the complement");
assert(lodVisibility(undefined, true, CHAIR_BOX_MM - 1, 1).main && !lodVisibility(undefined, true, CHAIR_BOX_MM - 1, 1).far, "lod: a chair within 40 m is itself");
const boxed = lodVisibility(undefined, true, CHAIR_BOX_MM + 1, 1);
assert(!boxed.main && boxed.far, "lod: a chair past 40 m is its box, never both");
assert(!lodVisibility(undefined, true, CHAIR_BOX_MM * 0.5 + 1, 0.5).main && lodVisibility(undefined, true, CHAIR_BOX_MM * 0.5 + 1, 0.5).far, "lod: …at half that on a phone");
const gone = lodVisibility(fill, true, 30000, 1);
assert(!gone.main && !gone.far, "lod: a near body out of range shows neither itself nor a box");
assert(lodVisibility(undefined, false, 1e9, 1).main, "lod: a body with no lod and no box is always drawn");
const sceneBodies = previewScene().nodes.filter((n): n is BodyNode => n.kind === "body");
const rankOf = (id: string) => floorRank(sceneBodies.find((b) => b.id === id)!);
assert(rankOf("ground") === -2 && rankOf("floor") === 0, "floors: the ground ranks −2, a zone floor 0");
assert(rankOf("table") === null && rankOf("ceiling") === null && rankOf("leaves") === null, "floors: a table, a ceiling and a leaf (planes, but not a floor) do not rank");
const lawn: BodyNode = { ...sceneBodies[0], tag: { type: "feature" }, parts: [{ shape: "plane", outline: square(2000), at: vec3(0, 0, 1) }, { shape: "plane", outline: square(500), at: vec3(0, 0, 3) }] };
assert(floorRank(lawn) === 1, "floors: a surface feature ranks by its lowest plane's height over the floor (1 mm → 1)");
assert(floorRank({ ...lawn, parts: [{ shape: "plane", outline: square(2000), at: vec3(0, 0, 40) }] }) === 8, "floors: …capped at 8");
assert(floorRank({ ...lawn, parts: [...lawn.parts, { shape: "box", w: 100, d: 100, h: 100, at: vec3(0, 0, 0) }] }) === null, "floors: a feature with anything but planes is not a floor");
assert(polygonOffsetOf(-2) === 2 && polygonOffsetOf(3) === -3 && renderOrderOf(-2) < renderOrderOf(0) && renderOrderOf(0) < renderOrderOf(1) && renderOrderOf(8) < 0, "floors: offset is minus the rank; draw order follows the rank and every floor goes before the furniture");
{
  const of = (type: BodyNode["tag"]["type"], material: BodyNode["material"] = { colour: "#ffffff", kind: "matte" }) => shellOrder({ tag: { type }, material });
  assert(of("wall")! > 0 && of("ceiling")! > 0 && of("wall")! < 1000, "the room's walls and ceiling draw after what stands before them, and before the sky");
  assert(of("table") === undefined && of("wall", { colour: "#ffffff", kind: "glass" }) === undefined && of("wall", { colour: "#ffffff", kind: "matte", opacity: 0.4 }) === undefined, "…a wall one sees through keeps its place");
}
assert(CAPABLE.pointLights === 8 && CAPABLE.lodScale === 1 && CAPABLE.shadows && MODEST.pointLights === 0 && MODEST.lodScale === 0.5 && !MODEST.shadows && MODEST.maxDpr <= 1.25 && MODEST.fogScale < 1, "device: the two profiles as spec §8 states them");
const partial = resolveDevice({ shadows: false, maxDpr: 1.25 });
assert(!partial.shadows && partial.maxDpr === 1.25 && partial.pointLights === 8 && partial.lodScale === 1, "device: a partial profile is filled from CAPABLE");

// --- frame round trip (the camera's inverse) ---
const w = toWorld(vec3(1000, 2000, 750));
assert(near(w[0], 1) && near(w[1], 0.75) && near(w[2], 2), "toWorld as frame.ts states it");

// --- the curated camera (./camera-rules.ts): the head, the zoom, the tour's resume ---
{
  const eye = vec3(0, 0, 1600);
  const ahead = vec3(5000, 0, 1600); // facing plan +x, level
  const same = turnedLook(eye, ahead, 0, 0);
  assert(same.x === ahead.x && same.y === ahead.y && same.z === ahead.z, "head: a centred head looks where the viewpoint looks");
  const left = turnedLook(eye, ahead, 90, 0);
  assert(near(left.x, 0, 1e-6) && near(left.y, -5000, 1e-6) && near(left.z, 1600, 1e-6), "head: +90° of yaw from facing plan +x faces plan −y, at the same distance and height");
  // …and that is a LEFT turn for the camera: three's +rotation about +y of the same direction.
  const w0 = toWorld(vec3(ahead.x - eye.x, ahead.y - eye.y, 0));
  const turned = new Vector3(w0[0], w0[1], w0[2]).applyAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
  const w1 = toWorld(vec3(left.x - eye.x, left.y - eye.y, 0));
  assert(near(turned.x, w1[0], 1e-6) && near(turned.z, w1[2], 1e-6), "head: plan yaw +θ is three's +θ about +y — a left turn, as a camera sees it");
  const up = turnedLook(eye, ahead, 0, 20);
  assert(up.z > ahead.z && near(Math.atan2(up.z - eye.z, up.x - eye.x), (20 * Math.PI) / 180, 1e-9), "head: +20° of pitch looks 20° up");
  const steep = turnedLook(eye, vec3(0, 1, -100000), 0, -20);
  assert(steep.z - eye.z < 0 && Math.hypot(steep.x - eye.x, steep.y - eye.y) > 0, "head: a tilt never flips the view over the pole");
  // A pixel of drag is a pixel of the room: 550 px tall at 55° is 0.1° a pixel.
  const d = dragHead(CENTRED, 10, -10, 550, 55, 55);
  assert(near(d.yawDeg, 1, 1e-9) && near(d.pitchDeg, -1, 1e-9) && d.fovDeltaDeg === 0, "drag: right turns the head left (yaw +), up tilts it down (pitch −) — the room follows the finger");
  const far = dragHead(CENTRED, 10000, 10000, 550, 55, 55);
  assert(far.yawDeg === HEAD_YAW_MAX_DEG && far.pitchDeg === HEAD_PITCH_MAX_DEG, "drag: the head stops at ±35° of yaw and ±20° of pitch");
  assert(zoomedFov(55, 100) === FOV_MAX_DEG && zoomedFov(55, -100) === FOV_MIN_DEG, "zoom: between 40° and 70°");
  assert(zoomedFov(30, 0) === 30 && zoomedFov(30, -10) === 30 && zoomedFov(30, 100) === FOV_MAX_DEG, "zoom: a viewpoint saved at 30° keeps it, and the zoom only widens it back toward the range");
  assert(wheelHead(CENTRED, 100, 55).fovDeltaDeg > 0 && wheelHead(CENTRED, -100, 55).fovDeltaDeg < 0, "wheel: down widens the view, up narrows it");
  const pinched = pinchHead(CENTRED, 100, 110, 55);
  assert(near(55 + pinched.fovDeltaDeg, 50, 1e-9), "pinch: fingers 10% apart narrow 55° to 50°");
  assert(near(55 + pinchHead(CENTRED, 100, 1000, 55).fovDeltaDeg, FOV_MIN_DEG, 1e-9), "pinch: …and never past 40°");
  const turnedHead = { yawDeg: 30, pitchDeg: -10, fovDeltaDeg: 6 };
  const half = easedHead(turnedHead, RECENTRE_MS / 2);
  assert(easedHead(turnedHead, 0).yawDeg === 30 && near(half.yawDeg, 15, 1e-9) && near(half.pitchDeg, -5, 1e-9), "recentre: eased, half way at half time");
  const home = easedHead(turnedHead, RECENTRE_MS);
  assert(home.yawDeg === 0 && home.pitchDeg === 0 && home.fovDeltaDeg === 0, "recentre: centred at 600 ms");
  const vp = { id: "a", name: "a", eye: vec3(0, 0, 1600), look: vec3(1000, 0, 1000) };
  assert(samePose(vp, { ...vp, eye: vec3(0.4, 0, 1600) }) && !samePose(vp, { ...vp, eye: vec3(5, 0, 1600) }) && !samePose(vp, { ...vp, fovDeg: 60 }), "fly: a pose within a millimetre is not worth a fly");

  const stops = ["a", "b", "c"].map((viewpointId) => ({ viewpointId, dwellMs: 4000, travelMs: 1500 }));
  const loop = { stops, loop: true };
  assert(resumeStop(loop, { stop: 1, viewpointId: "b", arrived: true }) === 2, "tour: ▶ after ⏸ at a stop goes on to the next");
  assert(resumeStop(loop, { stop: 1, viewpointId: "b", arrived: false }) === 1, "tour: ▶ after ⏸ mid-air finishes the leg it was on");
  assert(resumeStop(loop, { stop: 2, viewpointId: "c", arrived: true }) === 0, "tour: from the last stop a loop goes round");
  assert(resumeStop({ stops, loop: false }, { stop: 2, viewpointId: "c", arrived: true }) === 0, "tour: a finished one-way tour starts again");
  assert(resumeStop(loop, { stop: null, viewpointId: "c", arrived: true }) === 0 && resumeStop(loop, { stop: null, viewpointId: "b", arrived: true }) === 2, "tour: standing at a chip's viewpoint, ▶ goes on from it");
  assert(resumeStop(loop, { stop: null, viewpointId: null, arrived: true }) === 0, "tour: from anywhere else it starts at the first stop");
  const r = tourFrom(loop, 1);
  assert(r.tour.stops.map((s) => s.viewpointId).join() === "b,c,a" && r.indexOf(0) === 1 && r.indexOf(2) === 0, "tour: a loop played from stop 1 is b, c, a — and lights the designer's indices");
  const o = tourFrom({ stops, loop: false }, 1);
  assert(o.tour.stops.map((s) => s.viewpointId).join() === "b,c" && o.indexOf(1) === 2, "tour: a one-way tour played from stop 1 is b, c");
  assert(tourFrom(loop, 0).tour === loop, "tour: from the first stop it is the tour itself");
}

// --- the light rig (EVE-109, EVE-110): the house light under a roof, the fade, the environment ----------
{
  const moods = Object.keys(RIGS) as (keyof typeof RIGS)[];
  for (const m of moods) {
    const r = RIGS[m];
    assert(r.house.elevationDeg >= r.sun.elevationDeg, `rig ${m}: the house light stands at least as high as the sun`);
    assert(r.house.skyShare > 0 && r.house.skyShare <= 1, `rig ${m}: a roof keeps some of the sky's fill, never more than all`);
  }
  for (const m of MOODS) assert(RIGS[m].skyEnvironment !== null, `rig ${m}: an event mood reflects its own sky outdoors`);
  assert(RIGS.studio.skyEnvironment === null, "rig studio: the photo studio keeps the studio box");
  const studio = RIGS.studio;
  const s0 = blendRig(studio, 0);
  const s1 = blendRig(studio, 1);
  assert(s0.elevationDeg === s1.elevationDeg && s0.colour === s1.colour && s0.intensity === s1.intensity && s0.skyHemisphere === s1.skyHemisphere, "rig studio: the house light IS the key light — nothing moves under the item room's roof");

  // A product's own room by day (supplier QA cycle 3, Round 7): its own rig, and it reflects the studio
  // box at `environment` — never the event day's `skyEnvironment` 1.6 over a room that bakes no sky.
  assert(rigOf("day", true) === PRODUCT_DAY && rigOf("day", false) === RIGS.day, "rig: a product's room by day is PRODUCT_DAY, an event's day is the day");
  for (const m of [...MOODS.filter((x) => x !== "day"), "studio"] as const) assert(rigOf(m, true) === RIGS[m] && rigOf(m, false) === RIGS[m], `rig ${m}: the product room changes only the day`);
  assert(PRODUCT_DAY.skyEnvironment === null && blendRig(PRODUCT_DAY, 0).environmentIntensity === PRODUCT_DAY.environment, "rig product day: the studio box at its own strength");
  assert(PRODUCT_DAY.sun.colour === "#ffffff" && PRODUCT_DAY.sun.intensity < RIGS.day.sun.intensity && PRODUCT_DAY.environment < RIGS.day.skyEnvironment!, "rig product day: a white key, dimmer than the event sun, reflections far under the sky's");
  assert(PRODUCT_DAY.dome === RIGS.day.dome && PRODUCT_DAY.exposure === RIGS.day.exposure, "rig product day: the same sky and exposure as the day — only the light changes");

  const day = RIGS.day;
  const out = blendRig(day, 0);
  const inn = blendRig(day, 1);
  assert(out.elevationDeg === day.sun.elevationDeg && out.colour === day.sun.colour && out.intensity === day.sun.intensity, "blend: at 0 the light is the sun as it always was");
  assert(inn.elevationDeg === day.house.elevationDeg && inn.colour === day.house.colour && inn.intensity === day.house.intensity, "blend: at 1 it is the house light");
  assert(out.useSky && !inn.useSky && out.environmentIntensity === day.skyEnvironment && inn.environmentIntensity === day.environment, "blend: the sky outdoors, the studio box under a roof");
  assert(out.ceilingsCast && !inn.ceilingsCast, "blend: ceilings cast outdoors (no sun in a hall), not under a roof (the house light is above them)");
  assert(near(out.skyHemisphere, day.hemisphere) && near(inn.skyHemisphere, day.hemisphere * day.house.skyShare), "blend: a roof keeps only its share of the sky's fill");
  const mid = blendRig(day, 0.25);
  assert(mid.elevationDeg > out.elevationDeg && mid.elevationDeg < inn.elevationDeg && mid.useSky && mid.ceilingsCast, "blend: a quarter of the way the light is between, the swaps not yet made");
  assert(!blendRig(day, 0.5).useSky && !blendRig(day, 0.5).ceilingsCast, "blend: the environment and the ceilings swap at the middle of the fade");
  assert(mixHex("#000000", "#ffffff", 0.5) === "#808080" && mixHex("#ff0000", "#0000ff", 0) === "#ff0000" && mixHex("#ff0000", "#0000ff", 1) === "#0000ff", "blend: colours mix by channel");

  const v = toLightPlan(52);
  assert(near(Math.hypot(v.x, v.y, v.z), 1) && v.x < 0 && v.y > 0 && v.z > 0, "light: a unit vector off the plan's south-west corner, up");
  assert(near(toLightPlan(90).z, 1), "light: at 90° it stands overhead");

  assert(fadeStep(0, 1, INDOOR_FADE_S / 2) === 0.5 && fadeStep(0.5, 1, INDOOR_FADE_S) === 1, "fade: half the fade's time is half the way, and it stops at the target");
  assert(fadeStep(1, 0, INDOOR_FADE_S / 4) === 0.75 && fadeStep(0.2, 0, 10) === 0 && fadeStep(1, 1, 1) === 1, "fade: back down, never past 0, still at the target");

  // A 20 × 10 m hall (4 m ceiling) beside an open lawn.
  const hall: Roof = { outline: [{ x: 0, y: 0 }, { x: 20000, y: 0 }, { x: 20000, y: 10000 }, { x: 0, y: 10000 }], ceilingMm: 4000 };
  const roofs = [hall];
  const level = { x: 1, y: 0, z: 0 };
  const down = { x: 0, y: 0.5, z: -1 };
  assert(indoorTarget({ x: 5000, y: 5000, z: 1600 }, level, roofs) === 1, "indoors: standing in the hall");
  assert(indoorTarget({ x: 5000, y: 15000, z: 1600 }, level, roofs) === 0, "indoors: standing on the lawn — the sky's light");
  assert(indoorTarget({ x: 5000, y: 15000, z: 1600 }, { x: 0, y: -1, z: -0.05 }, roofs) === 0, "indoors: on the lawn looking in through the door — still the sky's (4a)");
  assert(indoorTarget({ x: 5000, y: -3000, z: 12000 }, down, roofs) === 1, "indoors: an aerial view looking down into the hall — the house light (its ceiling is not drawn from above)");
  assert(indoorTarget({ x: 5000, y: -3000, z: 12000 }, { x: 0, y: -0.2, z: -1 }, roofs) === 0, "indoors: an aerial view looking down at the lawn — the sky's");
  assert(indoorTarget({ x: 5000, y: 5000, z: 3000 }, { x: 0, y: 1, z: -0.1 }, roofs) === 1, "indoors: under the ceiling whatever the eye looks at");
  assert(indoorTarget({ x: 5000, y: 5000, z: 1600 }, level, []) === 0, "indoors: no roof on the plan — always the sky's");
  // An aerial look point 300 mm past the hall's south edge (y = 0): without a history, the lawn's; with
  // one, whatever the rig had — the edge is inside the hysteresis band. 1 m past, it follows.
  const edge = (yMm: number) => ({ x: 5000, y: yMm - 12000 * 0.5, z: 12000 });
  assert(indoorTarget(edge(-300), down, roofs) === 0 && indoorTarget(edge(-300), down, roofs, 1) === 1 && indoorTarget(edge(-300), down, roofs, 0) === 0, "indoors: an aerial look point near a roof's edge keeps the rig it had (no flicker on a pan)");
  assert(indoorTarget(edge(-1000), down, roofs, 1) === 0 && indoorTarget(edge(1000), down, roofs, 0) === 1, "indoors: …and follows once it is past the band");
  assert(indoorTarget({ x: 5000, y: 200, z: 1600 }, level, roofs, 0) === 1, "indoors: the hysteresis is the aerial view's only — an eye under the roof is indoors at once");

  // Read off the built scene: one ceiling per roofed zone, where the builder put it.
  const preview = roofsOf(previewScene());
  assert(preview.length === 1 && preview[0].ceilingMm === 3000 && preview[0].outline.length >= 4, "roofs: the preview room's one ceiling, at 3 m");
}

// --- surface detail (EVE-111) -------------------------------------------------------------------------
{
  const plain = { colour: "#efece6", kind: "matte" as const };
  assert(surfaceDetailOf("wall", plain) === "plaster" && surfaceDetailOf("ceiling", plain) === "plaster", "detail: a plain wall and ceiling are plaster");
  assert(surfaceDetailOf("wall", { ...plain, texture: "marble" }) === null && surfaceDetailOf("wall", { ...plain, kind: "gloss" }) === null, "detail: a textured or glossy wall keeps its own look");
  assert(surfaceDetailOf("cloth", { colour: "#ffffff", kind: "fabric" }) === "weave", "detail: a tablecloth has a weave");
  // Shadows (fix cycle 2 R1; PR #89 review): clear glass and vessel crystal cast a PARTIAL shadow as
  // dense as they are drawn — never none (a goblet or a place setting's glass has no contact shadow,
  // lib/scene/contact.ts, so this is its only grounding) and never the solid disc; beads, frosted glass,
  // a metallised shell at 0.7 and every opaque material cast solid; a leaf card never.
  assert(castsShadow({ kind: "glass", opacity: 0.22 }) && castsShadow({ kind: "glass" }) && castsShadow({ kind: "crystal", opacity: 0.28 }), "shadow: clear glass and a crystal vessel still cast — they float without it");
  assert(shadowShare({ kind: "glass" }) === GLASS_OPACITY && shadowShare({ kind: "glass", opacity: 0.22 }) === 0.2 && shadowShare({ kind: "crystal", opacity: 0.28 }) === 0.3, "shadow: a see-through surface's shadow is as dense as it is drawn");
  assert(shadowShare({ kind: "crystal" }) === null && shadowShare({ kind: "glass", opacity: 0.72 }) === null && shadowShare({ kind: "metal", opacity: 0.7 }) === null && shadowShare({ kind: "matte" }) === null, "shadow: beads, frosted glass, a metallised shell and opaque things cast solid");
  assert(shadowShare({ kind: "metal", opacity: 0.48 }) === 0.5, "shadow: ANY see-through kind casts partial, not only glass");
  assert(castsShadow({ kind: "matte" }) && !castsShadow({ kind: "leaves" }), "shadow: opaque things cast; leaf cards never");
  // One source for what is drawn and what is cast (PR #89 review): baseMaterial's opacity is drawnOpacity.
  assert(drawnOpacity({ kind: "glass" }) === 0.35 && drawnOpacity({ kind: "crystal" }) === 0.78 && seeThrough({ kind: "crystal", opacity: 0.28 }) && !seeThrough({ kind: "crystal" }), "see-through: the defaults and the cut-off live in scene-rules");
  {
    const shadows = new MaterialCache();
    assert(shadows.get({ colour: "#ffffff", kind: "glass" }, false).opacity === drawnOpacity({ kind: "glass" }) && shadows.get({ colour: "#ffffff", kind: "crystal" }, false).opacity === CRYSTAL_OPACITY, "see-through: the drawn opacity is scene-rules' default");
    const depth = shadows.shadowDepth({ colour: "#ffffff", kind: "glass" });
    assert(depth !== undefined && depth.alphaHash && depth.userData.shadowShare === GLASS_OPACITY && depth === shadows.shadowDepth({ colour: "#88aacc", kind: "glass" }), "shadow: clear glass casts through ONE shared alpha-hashed depth material per share");
    assert(shadows.shadowDepth({ colour: "#ffffff", kind: "matte" }) === undefined && shadows.shadowDepth({ colour: "#ffffff", kind: "crystal" }) === undefined, "shadow: a solid caster keeps three's own depth material");
    assert(depth!.customProgramCacheKey() === shadows.shadowDepth({ colour: "#ffffff", kind: "glass", opacity: 0.2 })!.customProgramCacheKey(), "shadow: every share is one program (the share is a uniform)");
    // The anchor the share is written at must be in three's depth shader, or the shadow goes solid.
    const patched = withShadowShare(ShaderLib.depth.fragmentShader);
    assert(patched !== null && patched.includes("diffuseColor.a = shadowShare;") && patched.includes("uniform float shadowShare;") && patched.indexOf("diffuseColor.a = shadowShare;") < patched.indexOf(SHADOW_SHARE_ANCHOR), "shadow: three's depth shader still has the alpha-hash anchor");
    const shader = { fragmentShader: ShaderLib.depth.fragmentShader, vertexShader: ShaderLib.depth.vertexShader, uniforms: {} as Record<string, { value: unknown }> };
    depth!.onBeforeCompile(shader as never, undefined as never);
    assert(shader.uniforms.shadowShare?.value === GLASS_OPACITY && shader.fragmentShader === patched, "shadow: the depth material writes its share into the shader");
    shadows.dispose();
  }
  assert(surfaceDetailOf("chair", plain) === null && surfaceDetailOf("table", { colour: "#ffffff", kind: "fabric" }) === null, "detail: nothing else gets one — its program is unchanged");
  const cache = new MaterialCache();
  assert(cache.get(plain, false, 0, "plaster") !== cache.get(plain, false, 0) && cache.get(plain, false, 0, "plaster") === cache.get(plain, false, 0, "plaster"), "detail: a wall's plaster is its own material, one per colour");
}

// --- whose keys the arrows are (2026-11-30 review): the studio's 3D card stays mounted when closed, and
// its camera took every arrow on the page — the sketch's arrows, which move the selection, went dead.
assert(walkKeysLive({ hidden: false, onlyWhileOver: false, over: false }), "walk keys: a viewer that is not compact (the client's room: the portal, /v) walks wherever the pointer is");
assert(!walkKeysLive({ hidden: true, onlyWhileOver: false, over: true }), "walk keys: a hidden viewer takes no key");
assert(!walkKeysLive({ hidden: false, onlyWhileOver: true, over: false }), "walk keys: the studio card leaves the arrows to the sketch unless the pointer is on it");
assert(walkKeysLive({ hidden: false, onlyWhileOver: true, over: true }), "walk keys: …and walks while the pointer is on it");

// A key that went to a control is the control's (EVE-47 review, 2026-12-24): the client's bar is a
// role=toolbar whose ←/→ move between viewpoints and fly there; the camera's window listener took the
// same press, cancelled the fly the chip had just started and strafed the camera.
{
  const inside = (...selectors: string[]) => ({ closest: (q: string) => (selectors.some((s) => q.split(",").map((x) => x.trim()).includes(s)) ? {} : null) });
  assert(keyOwnedByControl("ArrowLeft", inside("[role='toolbar']")) && keyOwnedByControl("ArrowRight", inside("[role='toolbar']")), "walk keys: ←/→ on the 3D bar's chips are the bar's");
  assert(!keyOwnedByControl("ArrowUp", inside("[role='toolbar']")) && !keyOwnedByControl("KeyW", inside("[role='toolbar']")), "walk keys: …↑/↓ and WASD still walk from a chip just clicked");
  assert(keyOwnedByControl("KeyW", inside("input")) && keyOwnedByControl("ArrowLeft", inside("[role='radiogroup']")) && keyOwnedByControl("KeyA", inside("dialog")), "walk keys: a field, a radio row, a dialog take every key");
  assert(!keyOwnedByControl("ArrowLeft", inside()) && !keyOwnedByControl("ArrowLeft", null), "walk keys: a key on the page (the canvas, the body) walks");
  // A control with arrows of its own keeps them (PR #126 review): the camera now STOPS what it takes,
  // so a slider, a tab row, a select's combobox or a number's spinbutton under it lost its arrows
  // while the pointer rested on the card.
  for (const role of ["slider", "tablist", "tab", "combobox", "spinbutton"])
    assert(keyOwnedByControl("ArrowUp", inside(`[role='${role}']`)) && keyOwnedByControl("ArrowLeft", inside(`[role='${role}']`)), `walk keys: a ${role} keeps its arrows`);
}

// A walking key the camera takes is the camera's ALONE (EVE-168): its listener ran on the window in the
// bubble phase and only called preventDefault, so the same press also reached the screen behind the
// card: /halls' W started or stopped wall drawing, and the studio's fill tool moved its picked deck
// with the arrows (deckKey never asks defaultPrevented).
{
  const live = { hidden: false, onlyWhileOver: true, over: true };
  const press = { walkKey: true, modifier: false, owned: false, held: false };
  assert(walkKeyRoute(press, live) === "walk", "walk route: W over the card is the camera's");
  assert(walkKeyRoute({ ...press, walkKey: false }, live) === "pass", "walk route: a key the camera does not walk with (H, Space, Delete) is the page's");
  assert(walkKeyRoute({ ...press, modifier: true }, live) === "pass", "walk route: Ctrl, Cmd or Alt with a walk key is the page's shortcut");
  assert(walkKeyRoute({ ...press, owned: true }, live) === "pass", "walk route: a key a field or a toolbar owns is not the camera's");
  assert(walkKeyRoute(press, { ...live, over: false }) === "pass", "walk route: off the card, the sketch's");
  assert(walkKeyRoute({ ...press, held: true }, { ...live, over: false }) === "walk", "walk route: a key held for a walk stays the camera's (its repeats) after the pointer leaves");
  assert(walkKeyRoute({ ...press, held: true }, { ...live, hidden: true }) === "pass" && walkKeyRoute(press, { ...live, hidden: true }) === "pass", "walk route: a hidden card takes nothing, held or not");
  assert(walkKeyRoute(press, { hidden: false, onlyWhileOver: false, over: false }) === "walk", "walk route: a viewer that is not compact (the client's room: the portal, /v) walks wherever the pointer is");
  const camera = readFileSync("components/scene/scene-camera.tsx", "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  const at = camera.indexOf("const down = (e: KeyboardEvent)");
  const down = at >= 0 ? camera.slice(at, camera.indexOf("const up = (e: KeyboardEvent)", at)) : "";
  assert(/window\.addEventListener\("keydown", down, true\)/.test(camera) && /window\.removeEventListener\("keydown", down, true\)/.test(camera), "camera: the walk keys are read on the window in the CAPTURE phase, ahead of every screen's shortcut");
  assert(/window\.addEventListener\("keyup", up, true\)/.test(camera) && /window\.removeEventListener\("keyup", up, true\)/.test(camera), "camera: …and let go of there too, added and removed in the same phase");
  assert(down.includes("walkKeyRoute(") && /e\.preventDefault\(\);\s*e\.stopPropagation\(\);/.test(down), "camera: a key it walks with goes no further (preventDefault and stopPropagation)");
  assert(/held:\s*held\.current\.has\(e\.code\)/.test(down), "camera: the route is told whether THIS key is already held for a walk");
  assert(/const owned = [^;]*keyOwnedByControl\([^)]*\)\s*\|\|\s*keyIsDialogs\(e, el\)/.test(down) && /\bowned,/.test(down), "camera: a key behind an open modal is the modal's (keyIsDialogs), as a field's is the field's");
}

// The client's free camera ARRIVES stepped back on an upright canvas (EVE-47 review): the curated eye
// used to; the designer's free camera never is (it does not ask).
{
  const room = { minX: 0, maxX: 20000, minY: 0, maxY: 12000 };
  const v = { id: "vp", name: "החופה", eye: vec3(10000, 3000, 1600), look: vec3(10000, 6000, 760), fovDeg: DEFAULT_FOV_DEG };
  assert(arrivalPose(v, COMPOSED_ASPECT, room) === v && arrivalPose(v, 1, room) === v, "arrival: a laptop's or a square canvas lands on the viewpoint itself");
  const phone = arrivalPose(v, 390 / 844, room);
  const was = Math.hypot(v.eye.x - v.look.x, v.eye.y - v.look.y, v.eye.z - v.look.z);
  const now = Math.hypot(phone.eye.x - v.look.x, phone.eye.y - v.look.y, phone.eye.z - v.look.z);
  assert(now > was * 1.2 && phone.look === v.look && phone.fovDeg === v.fovDeg && phone.id === v.id, `arrival: an upright phone lands farther back on the same line, same look and fov (${(now / was).toFixed(2)}×)`);
  const e = uprightEye(v.eye, v.look, uprightReach(DEFAULT_FOV_DEG, 390 / 844), room);
  assert(near(phone.eye.x, e.x, 1e-9) && near(phone.eye.y, e.y, 1e-9) && near(phone.eye.z, e.z, 1e-9), "arrival: the same eye the curated camera stood at");
  const hall = arrivalPose(v, 390 / 844, { ...room, walls: [{ a: { x: 0, y: 2600 }, b: { x: 20000, y: 2600 }, topMm: 4000 }] });
  // A table looked down at: the step back rises, and stops under the ceiling over it.
  const table = { ...v, eye: vec3(10000, 3000, 2700) };
  const roof = { outline: [{ x: 0, y: 0 }, { x: 20000, y: 0 }, { x: 20000, y: 12000 }, { x: 0, y: 12000 }], ceilingMm: 3300 };
  const open = arrivalPose(table, 390 / 844, room);
  const roofed = arrivalPose(table, 390 / 844, { ...room, roofs: [roof] });
  assert(open.eye.z > 3300 && near(roofed.eye.z, 3300 - UPRIGHT_CEILING_CLEAR_MM, 1e-6), `arrival: a phone looking down at a table stays under the hall's ceiling (${roofed.eye.z}, ${open.eye.z} in the open)`);
  assert(focusPitchDeg(5, 760) === FOCUS_LOW_PITCH_DEG && focusPitchDeg(5, 2600) === FOCUS_PITCH_MIN_DEG && focusPitchDeg(45, 760) === 45 && focusPitchDeg(89, 0) === FOCUS_PITCH_MAX_DEG, "double-click: a table is looked down at, a steeper camera keeps its slope");
  assert(near(hall.eye.y, 2600 + UPRIGHT_WALL_CLEAR_MM, 1e-6), `arrival: a phone lands inside the hall, not in the garden behind its wall (${hall.eye.y})`);
}

// The client's view stays the free camera without the designer's marks — "never back to curated
// only" is held here, not only in the docs (EVE-47 review).
{
  const src = readFileSync("components/scene/client-scene-view.tsx", "utf8");
  const viewer = src.slice(src.indexOf("<LazySceneViewer"), src.indexOf("/>", src.indexOf("<LazySceneViewer")));
  assert(viewer.includes('mode="author"') && !src.includes('mode="curated"'), "client view: the free camera (mode=\"author\"), never curated");
  assert(viewer.includes("author={false}"), "client view: author={false} — no designer marks in the client's room");
  assert(viewer.includes("stepBackUpright"), "client view: an upright phone lands stepped back (stepBackUpright)");
}

// A camera moved off its viewpoint by hand stands at NONE (EVE-170, Ravid 2026-12-24): its chip goes
// dark in every client view (the portal, `/v`, /scene's "תצוגת לקוח", the meeting) as in the
// designer's. The client view's "the first viewpoint when none is chosen" is the OPENING only — the
// camera told null after a hand move flies nowhere; told the first viewpoint, it flew there.
{
  const vps = [{ id: "vp1" }, { id: "vp2" }, { id: "vp3" }];
  assert(standingViewpoint(OPENING, vps, true) === "vp1" && standingViewpoint(OPENING, vps, false) === null, "standing: a client view opens on the first viewpoint, the designer's on none");
  assert(standingViewpoint(chosenView("vp3"), vps, true) === "vp3" && standingViewpoint(chosenView("vp3"), vps, false) === "vp3", "standing: a chosen viewpoint is lit in both");
  assert(standingViewpoint(MOVED, vps, true) === null && standingViewpoint(MOVED, vps, false) === null, "standing: moved by hand, NO chip is lit — and the client view is never sent to viewpoint 1");
  assert(standingViewpoint(chosenView("gone"), vps, true) === "vp1" && standingViewpoint(chosenView("gone"), vps, false) === null, "standing: a chosen viewpoint deleted from the list is the opening again");
  assert(standingViewpoint(OPENING, [], true) === null && standingViewpoint(chosenView("vp1"), [], true) === null, "standing: no viewpoints, nothing to stand at");

  // Every client view hands its viewer `onHandMove` and reads ONE rule; the first-viewpoint fallback is
  // written nowhere else (a second copy is what flew the preview back to viewpoint 1). The handler is
  // held to what it SETS (review of #111): one that set OPENING passed a "has a handler" check, and in
  // a client view OPENING reads as viewpoint 1 — every hand move flew the camera back there.
  const viewerOf = (src: string) => src.slice(src.indexOf("<LazySceneViewer"), src.indexOf("/>", src.indexOf("<LazySceneViewer")));
  const portal = readFileSync("components/scene/client-scene-view.tsx", "utf8");
  const screen = readFileSync("app/(app)/scene/scene-screen.tsx", "utf8");
  assert(/onHandMove=\{\(\) => setChoice\(MOVED\)\}/.test(viewerOf(portal)), "client view (/v, the portal): a hand move sets MOVED (onHandMove)");
  assert(/const onHandMove = useCallback\(\(\) => setChoice\(MOVED\), \[\]\)/.test(screen) && /onHandMove=\{onHandMove\}/.test(viewerOf(screen)), "/scene (its client view and the meeting too): a hand move sets MOVED, in every view");
  for (const [name, src] of [["client-scene-view", portal], ["scene-screen", screen]] as const) {
    assert(src.includes("standingViewpoint(") && !/viewpoints\[0\]/.test(src), `${name}: the lit chip is standingViewpoint's — no first-viewpoint fallback of its own`);
    assert(!src.includes("setChoice(OPENING)"), `${name}: nothing sets the choice back to the OPENING (in a client view that is viewpoint 1)`);
  }

  // A hand move is reported WHEREVER the camera stands (review of #111): `onLeave` fires only off a
  // viewpoint, so a designer who orbited from /scene's overview (standing at none) was still at the
  // OPENING and the client view's switch flew them to viewpoint 1. Every hand path — the controls'
  // press or wheel, the first walking key, a double-click focus — goes through `handMove`, which tells
  // the screen before anything can return, and only then leaves the viewpoint.
  const camera = readFileSync("components/scene/scene-camera.tsx", "utf8");
  const handMove = camera.slice(camera.indexOf("const handMove = () => {"), camera.indexOf("};", camera.indexOf("const handMove = () => {")));
  assert(handMove.length > 0 && handMove.indexOf("latest.current.onHandMove?.()") >= 0 && !handMove.includes("return"), "camera: handMove tells the screen first, wherever the camera stands");
  assert(/const onStart = handMove;/.test(camera), "camera: the orbit controls' press and wheel are a hand move");
  assert((camera.match(/\bleave\(\)/g) ?? []).length === 1 && handMove.includes("leave()"), "camera: every other path leaves through handMove (the walk keys, the double-click focus)");
}

// The 3D bar's ←/→ with no chip lit go on from the chip that has focus (review of #111): a client who
// pressed chip 3 and walked away keeps chip 3 focused, and ← (onward in RTL) jumped to chip 1.
{
  assert(nextChip(5, -1, 2, true) === 3 && nextChip(5, -1, 2, false) === 1, "bar arrows: no chip lit, one on from the focused chip");
  assert(nextChip(5, 2, 4, true) === 3, "bar arrows: a lit chip still comes first");
  assert(nextChip(5, -1, null, true) === 0 && nextChip(5, -1, null, false) === 4, "bar arrows: nothing lit or focused, the first onward, the last back");
  assert(nextChip(5, 4, null, true) === 0 && nextChip(5, -1, 0, false) === 4, "bar arrows: round the ends");
  assert(nextChip(5, -1, 7, true) === 0 && nextChip(5, -1, -1, true) === 0, "bar arrows: a focus outside the strip counts as none");
  assert(nextChip(0, -1, null, true) === -1, "bar arrows: no chips, nowhere to go");
  const bar = readFileSync("components/scene/scene-bar.tsx", "utf8");
  assert(bar.includes("nextChip(") && !/activeIndex < 0 \? \(forward \? 0 : n - 1\)/.test(bar), "bar arrows: the bar asks nextChip");
}

// --- the glass kinds, round G0 (Track G, QA fix cycle 4 — glass-kinds.md §1.5, §3.4) -----------------
// G0 TAGS every glass and bulb part with its kind (MaterialRef.glass / .bulb) and builds every one of
// them exactly as before: the record of planned values is asserted, and nothing reads it yet.
{
  // The record holds every kind, and only the kinds.
  assert(GLASS_KIND_NAMES.every((k) => k in GLASS_KINDS) && Object.keys(GLASS_KINDS).length === GLASS_KIND_NAMES.length, "glass kinds: GLASS_KINDS holds every kind");
  // No kind tints twice (attenuation off on every physical kind); tinted, smoked, frosted and a bulb carry
  // no reflection boost (the R18 guard: a boost turned coloured glass and bulbs silver); a clear face is
  // never chrome (face boost at most 1.3 — R18's 055/061).
  const plans = Object.entries(GLASS_KINDS);
  assert(plans.every(([, k]) => k.material !== "physical" || k.attenuationDistance === Infinity), "glass kinds: every physical kind has attenuation off (the tint applied once)");
  assert((["tinted", "smoked", "frosted", "frosted-lit", "bulb"] as const).every((k) => GLASS_KINDS[k].boost === null), "glass kinds: tinted, smoked, frosted and a bulb carry no reflection boost");
  assert((["clear-wall", "clear-solid"] as const).every((k) => (GLASS_KINDS[k].boost?.face ?? 1) <= 1.3), "glass kinds: a clear face's boost is at most 1.3 (never chrome)");

  // No material reads a kind yet, but for the glow a filament bulb holds in its glass: a TAGGED ref builds the very material its untagged twin does — in a
  // product's own room and in an event's, for every kind and bulb type, on clear, frosted and tinted
  // glass, a crystal vessel, a crystal bead and a glowing core.
  const snap = (m: Material) => {
    const o = m as unknown as Record<string, unknown> & { color?: { getHex(): number }; emissive?: { getHex(): number }; attenuationColor?: { getHex(): number } };
    return JSON.stringify({
      type: o.type,
      ...Object.fromEntries(["transparent", "opacity", "depthWrite", "side", "roughness", "metalness", "envMapIntensity", "flatShading", "emissiveIntensity", "toneMapped", "transmission", "thickness", "ior", "attenuationDistance", "clearcoat", "clearcoatRoughness", "specularIntensity"].map((k) => [k, o[k]])),
      color: o.color?.getHex(),
      emissive: o.emissive?.getHex(),
      attenuation: o.attenuationColor?.getHex(),
      program: typeof (m as { customProgramCacheKey?: () => string }).customProgramCacheKey === "function" ? (m as { customProgramCacheKey: () => string }).customProgramCacheKey() : "",
    });
  };
  const twins: MaterialRef[] = [
    { colour: "#e8f0f5", kind: "glass", opacity: 0.22 },
    { colour: "#eef2f4", kind: "glass", opacity: 0.72 },
    { colour: "#7a5562", kind: "glass", opacity: 0.45 },
    { colour: "#f4f8fc", kind: "crystal", opacity: 0.28 },
    { colour: "#f4f8fc", kind: "crystal", opacity: 0.78 },
    { colour: "#ffd99c", kind: "emissive", opacity: 0.88 },
  ];
  for (const physical of [true, false]) {
    const cache = new MaterialCache(undefined, 4, physical);
    let same = true;
    for (const ref of twins) {
      const plain = snap(cache.get(ref, false));
      // A glass bulb's shader alone differs (its heart); everything else about it is its untagged twin's.
      const body = (text: string) => (ref.kind === "glass" ? JSON.stringify({ ...JSON.parse(text), program: "" }) : text);
      for (const glass of GLASS_KIND_NAMES) if (glass !== "bulb" && snap(cache.get({ ...ref, glass }, false)) !== plain) same = false;
      for (const bulb of [undefined, "amber", "clear", "warm"] as const) if (body(snap(cache.get({ ...ref, glass: "bulb", bulb }, false))) !== body(plain)) same = false;
      // (physical glass is asked before the sheet, and holds no heart)
      if (ref.kind === "glass" && JSON.parse(plain).type === "MeshStandardMaterial" && snap(cache.get({ ...ref, glass: "bulb" }, false)) === plain) same = false;
    }
    assert(same, `glass kinds: only a bulb's glass reads its kind, for its glow — every other tagged ref builds its untagged twin's material (${physical ? "a product's room" : "an event's room"})`);
    cache.dispose();
  }
  // …and no other code does: the glass module's own source never reads `.glass` or `.bulb` off a ref, nor
  // indexes GLASS_KINDS, and the cache asks only whether a glass is a bulb's.
  const glassSrc = readFileSync("components/scene/glass-materials.ts", "utf8");
  const cacheSrc = readFileSync("components/scene/scene-materials.ts", "utf8");
  assert(![glassSrc, cacheSrc.replaceAll('ref.glass === "bulb"', "")].some((src) => /ref\.glass|ref\.bulb|GLASS_KINDS\[/.test(src)) && !cacheSrc.includes("GLASS_KINDS"), "glass kinds: no material code reads a kind's values yet (G0), only whether a glass is a bulb's");

  // appearance.bulb is cleaned: a junk type is no type (the panel rows: scripts/glass-kinds.check.ts).
  assert(bulbKindOf({ bulb: "amber" }) === "amber" && bulbKindOf({ bulb: "neon" as never }) === undefined && bulbKindOf(undefined) === undefined, "glass kinds: appearance.bulb is read amber | clear | warm, anything else as none");
  // The anchor the clear kinds' reflection patch will write at (glass-kinds.md §1.1) is in three's
  // getIBLRadiance — a three upgrade that moves it would silently drop the patch. three 0.186 has it
  // TWICE: getIBLRadiance, and getIBLRetroRadiance under USE_RETROREFLECTION (not "exactly once", as
  // the spec has it); the patch's round (G2) must patch the first, or both.
  const radiance = "return envMapColor.rgb * envMapIntensity;";
  const chunk = ShaderChunk.envmap_physical_pars_fragment;
  const ibl = chunk.slice(chunk.indexOf("vec3 getIBLRadiance("), chunk.indexOf("#ifdef USE_RETROREFLECTION"));
  assert(ibl.split(radiance).length === 2, "glass kinds: three's getIBLRadiance has the reflection anchor once");
  // The light count is never the bulbs' (scene-3d rule): the pool stays the profile's.
  assert(CAPABLE.pointLights === 8 && MODEST.pointLights === 0, "glass kinds: the point-light pool is unchanged (8 on a capable device, none on a modest one)");
}

console.log(failed ? `\n${failed} FAILED` : "\nscene viewer smoke ok");
process.exit(failed ? 1 : 0);

// A body's parts → three.js geometry, in METRES. This module (and scene-nodes, through `toWorld`)
// is where millimetres become metres; nothing else in the viewer divides by a thousand.
//
// Every part is built about its own base: a box/cylinder/extrude/lathe/ribbon stands on y = 0 and
// grows up, a sphere is centred, a plane lies at y = 0 — then the part's `at`/`rotDeg` is applied
// as a local matrix, and every part sharing one material is merged into ONE geometry (one draw call
// per material per body, whatever the part count). The plan's (x, y) lands on three's (x, z): the
// plan frame is left-handed (y down, z up), so a shape built in three's xy plane is mirrored in y
// first and then turned −90° about x — a proper rotation, so winding and outward normals survive
// (a bare axis swap would flip every face inside out).
//
// WHICH WAY A PATTERN RUNS is read off the UVs, the same on every part (lib/scene/pattern.ts
// patternAngle): on a part in a PATTERNED surface v runs ALONG the part as the item stands — up a
// standing side, along a lying rod (and round a torus's ring), front to back on a horizontal face —
// and u across it. A horizontal face (a box's top, a cylinder's cap, a lathe's flat ring) is laid flat
// in the item's frame by patternFrame, so a cap reads straight lines, never rings. Every other
// surface keeps the UVs below untouched. `check:scene-geometry` pins each.
//
// UVs are in METRES on every geometry — a box's, cylinder's, sphere's and lathe's 0–1 faces are
// rescaled by their real size (a cylinder's and a lathe's v is the slant length up the side); an extrude's and a plane's are three's own world units, which are metres here — so a
// material's texture repeat is one number per material (1 / its repeat size) and the same wood
// material serves every table in the room. The one exception is a stretched image, whose group's
// UVs are normalised to 0–1 over its footprint, because "one copy over the whole shape" is a
// per-body fact — laid from above as the plan lays it, its top toward plan −y (`stretchedUv`), or
// on a front panel's face, read from its front (`panelFaceUv`).
//
// THE TILT RULE (box and cylinder `tiltDeg`): the part is leaned about ITS OWN x axis, about its
// base centre, before `rotDeg` turns it on the plan — so the base stays put and the part's own x
// axis is the turned one. Positive tilt moves the TOP toward the part's own +y: with rotDeg 0 that
// is plan +y (down the plan), which is three's +z; a tilt of 45° on a part 1000 high puts its top
// at 707 up and 707 toward +y. A mirrored instance (x → −x) leaves the lean alone, because a turn
// about x commutes with a mirror across x. `check:scene-viewer` holds the 707/707 case.
import {
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Matrix4,
  Path,
  Quaternion,
  Shape,
  ShapeGeometry,
  ShapeUtils,
  SphereGeometry,
  Vector2,
  Vector3,
  TorusGeometry,
  IcosahedronGeometry,
} from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { frondTriangles, lumpField } from "@/lib/scene/organic";
import { sweepTriangles } from "@/lib/scene/sweep";
import { foldTurn, foldsOf, hangingCloth } from "@/lib/scene/hanging";
import { nearestOnLoop, skirtAt, skirtTurnShare } from "@/lib/scene/cloth";
import { bloomMesh } from "@/lib/scene/flowers";
import type { Point } from "@/lib/studio/hall";
import { flattenEdge, sampledBounds, type BuiltOutline } from "@/lib/studio/footprint";
import { bendCuts, clipSlab, panelPoint } from "@/lib/element/front";
import { absoluteControlPoints } from "@/lib/studio/geometry";
import { MM_PER_M, toWorld, worldRotationY } from "@/lib/scene/frame";
import type { PartKey } from "@/lib/catalog/part-registry";
import type { Bevel, BodyNode, LatheRelief, MaterialRef, Part, RibbonScallop, Vec3 } from "@/lib/scene/types";

const m = (mm: number) => mm / MM_PER_M;
const rad = (deg: number) => (deg * Math.PI) / 180;
const CURVE_SEGMENTS = 8;
const DEFAULT_RADIAL = 24;
const DEFAULT_SPHERE = 16;
const DEFAULT_TORUS_RADIAL = 12;
const DEFAULT_TORUS_TUBULAR = 48;
const DEFAULT_AMPLITUDE_MM = 40;
const UP = new Vector3(0, 1, 0);

/** One merged geometry and what it is made of. */
export interface Built {
  geometry: BufferGeometry;
  material: MaterialRef;
  /** The part this geometry is, when its body keeps pieces apart (`BodyNode.keepPieces`). */
  piece?: PartKey;
}

// --- shapes ---------------------------------------------------------------------------------------

/** Walk a closed outline into `path` in metres, bezier edges honoured, forward or — `reverse` —
 *  backward (each edge from its end to its start, its control points swapped), so a hole can be
 *  given the winding opposite to its outline's without touching the outline it came from. */
function walkOutline(path: Path, o: BuiltOutline, ySign: 1 | -1, reverse: boolean): void {
  const pts = o.outline;
  const n = pts.length;
  const X = (p: Point) => m(p.x);
  const Y = (p: Point) => ySign * m(p.y);
  if (!reverse) {
    path.moveTo(X(pts[0]), Y(pts[0]));
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      const curve = o.edgeCurves?.[i];
      if (curve) {
        const { c1, c2 } = absoluteControlPoints(a, b, curve);
        path.bezierCurveTo(X(c1), Y(c1), X(c2), Y(c2), X(b), Y(b));
      } else {
        path.lineTo(X(b), Y(b));
      }
    }
  } else {
    path.moveTo(X(pts[0]), Y(pts[0]));
    // Edge i runs pts[i] → pts[i+1]; walked backward from pts[0] the first edge taken is n−1.
    for (let k = 0; k < n; k++) {
      const i = (n - 1 - k + n) % n;
      const a = pts[i];
      const b = pts[(i + 1) % n];
      const curve = o.edgeCurves?.[i];
      if (curve) {
        const { c1, c2 } = absoluteControlPoints(a, b, curve);
        path.bezierCurveTo(X(c2), Y(c2), X(c1), Y(c1), X(a), Y(a));
      } else {
        path.lineTo(X(a), Y(a));
      }
    }
  }
  path.closePath();
}

/** The sign of an outline's winding by its polygon's signed area (its curves bow, never cross,
 *  so the points decide); 0 for a degenerate one. */
function windingOf(o: BuiltOutline): number {
  return Math.sign(ShapeUtils.area(o.outline));
}

/** A closed outline as a three Shape in metres, bezier edges honoured. `ySign` mirrors the plan's
 *  y so that the −90° turn about x afterwards lands plan +y on three +z (an up-facing face) — or
 *  keeps it for the +90° turn that makes a down-facing one. `holes` are cut out: each is walked
 *  with the winding OPPOSITE to the outline's (normalised by signed area — a builder may hand the
 *  pool's rim in either direction), which is what three's triangulation reads a hole by. A hole
 *  with fewer than three points, or no area, is ignored. */
function shapeOf(o: BuiltOutline, ySign: 1 | -1, holes?: BuiltOutline[]): Shape | null {
  if (o.outline.length < 3) return null;
  const s = new Shape();
  walkOutline(s, o, ySign, false);
  if (holes) {
    const outer = windingOf(o);
    for (const h of holes) {
      if (h.outline.length < 3) continue;
      const inner = windingOf(h);
      if (inner === 0) continue;
      const path = new Path();
      walkOutline(path, h, ySign, outer !== 0 && inner === outer);
      s.holes.push(path);
    }
  }
  return s;
}

function scaleUv(g: BufferGeometry, f: (i: number, u: number, v: number) => [number, number]): void {
  const uv = g.getAttribute("uv");
  if (!uv) return;
  for (let i = 0; i < uv.count; i++) {
    const [u, v] = f(i, uv.getX(i), uv.getY(i));
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

function boxGeometry(w: number, d: number, h: number): BufferGeometry {
  const W = m(w);
  const D = m(d);
  const H = m(h);
  const g = new BoxGeometry(W, H, D);
  // BoxGeometry lays its faces px, nx, py, ny, pz, nz, four vertices each: metres per face.
  const dims: [number, number][] = [[D, H], [D, H], [W, D], [W, D], [W, H], [W, H]];
  scaleUv(g, (i, u, v) => {
    const [su, sv] = dims[Math.min(5, Math.floor(i / 4))];
    return [u * su, v * sv];
  });
  g.translate(0, H / 2, 0);
  return g;
}

function cylinderGeometry(rTop: number, rBottom: number, h: number, segments: number): BufferGeometry {
  const RT = m(rTop);
  const RB = m(rBottom);
  const H = m(h);
  const g = new CylinderGeometry(RT, RB, H, segments, 1, false);
  const torso = 2 * (segments + 1);
  const around = Math.PI * (RT + RB);
  const slant = Math.hypot(RB - RT, H); // metres up the SIDE, so a cone's pattern is not stretched
  const rMax = Math.max(RT, RB);
  scaleUv(g, (i, u, v) => (i < torso ? [u * around, v * slant] : [(u - 0.5) * 2 * rMax, (v - 0.5) * 2 * rMax]));
  g.translate(0, H / 2, 0);
  return g;
}

function sphereGeometry(r: number, segments: number): BufferGeometry {
  const R = m(r);
  const g = new SphereGeometry(R, segments, Math.max(6, Math.ceil(segments / 2)));
  // u metres round the equator (2πR), v metres pole to pole (πR). three offsets the pole rows by half a
  // segment; they are held inside 0–1 so the span is exactly the circumference.
  const clamp = (t: number) => Math.min(1, Math.max(0, t));
  scaleUv(g, (_i, u, v) => [clamp(u) * 2 * Math.PI * R, clamp(v) * Math.PI * R]);
  return g;
}

/** A ring lying flat with its BASE at y = 0: three's torus stands in the x/y plane, so it is
 *  turned onto the floor and lifted by its tube. `segments` is the count round the ring; the
 *  tube's own cross-section keeps 12. UVs: u metres round the ring, v metres round the tube (a
 *  PATTERNED torus has them swapped — patternFrame). */
function torusGeometry(r: number, tube: number, segments: number): BufferGeometry {
  const R = m(r);
  const T = m(tube);
  const g = new TorusGeometry(R, T, DEFAULT_TORUS_RADIAL, Math.max(3, segments));
  scaleUv(g, (_i, u, v) => [u * 2 * Math.PI * R, v * 2 * Math.PI * T]);
  g.rotateX(Math.PI / 2);
  g.translate(0, T, 0);
  return g;
}

/** The thinnest core a bevel leaves between its two chamfers, mm. */
const BEVEL_CORE_MM = 0.1;

/** A bevel on a slab `t` thick as three's extrude takes it: at most what leaves BEVEL_CORE_MM between
 *  the two chamfers (a deeper one is cut back), 1–8 segments — null when none is left. */
function bevelOn(b: Bevel | undefined, t: number): Bevel | null {
  if (!b || !Number.isFinite(b.mm) || b.mm <= 0) return null;
  const mm = Math.min(b.mm, (t - BEVEL_CORE_MM) / 2);
  if (!(mm > 0)) return null;
  return { mm, segments: Math.max(1, Math.min(8, Math.round(Number.isFinite(b.segments) ? b.segments : 1))) };
}

/** `shape` extruded `t` along three's +z with its two faces chamfered by `b`: the silhouette is the
 *  outline as drawn (three moves a bevel's contour out by bevelSize + bevelOffset = 0 at the middle)
 *  and the faces the outline `b.mm` in; it spans z 0..t — the core `t − 2·b.mm` deep, lifted by the
 *  chamfer three hangs below z 0. */
function bevelledExtrude(shape: Shape, t: number, b: Bevel): ExtrudeGeometry {
  const g = new ExtrudeGeometry(shape, {
    depth: m(t - 2 * b.mm),
    bevelEnabled: true,
    bevelThickness: m(b.mm),
    bevelSize: m(b.mm),
    bevelOffset: -m(b.mm),
    bevelSegments: b.segments,
    curveSegments: CURVE_SEGMENTS,
  });
  g.translate(0, 0, m(b.mm));
  return g;
}

/** How many facets a bevel's quarter-round is cut into (EVE-106): enough for a lit edge, few
 *  enough that a bevelled top costs little more than a sharp one. */
export const BEVEL_SEGMENTS = 3;

/** The bevel a part of height `h` and smaller plan side `minSide` really gets (mm): never more than
 *  a third of its height or a quarter of its smaller side, so a thin slab or a narrow strip is not
 *  rounded through. 0 = sharp. */
export function bevelFor(bevelMm: number | undefined, h: number, minSide: number): number {
  if (!bevelMm || !(bevelMm > 0) || !(h > 0) || !(minSide > 0)) return 0;
  const b = Math.min(bevelMm, h / 3, minSide / 4);
  return b >= 1 ? b : 0;
}

function outlineMinSide(o: BuiltOutline): number {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of o.outline) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  return Math.min(maxX - minX, maxY - minY);
}

function extrudeGeometry(outline: BuiltOutline, h: number, holes?: BuiltOutline[], bevelAsked?: Bevel, bevelMm?: number): BufferGeometry {
  if (h <= 0) return planeGeometry(outline, "up", holes);
  const shape = shapeOf(outline, -1, holes);
  if (!shape) return new BufferGeometry();
  // An exact `bevel` (a cut form's edge, a stone's facets — fitted to its holes by its builder) is
  // taken as asked; otherwise a `bevelMm` rounds the edges (EVE-106), never with holes: a stage's
  // recess is cut 3 mm inside its rim (lib/scene/stage.ts recessHole), and a bevel's offset there
  // would cross the outline.
  const bevel = bevelOn(bevelAsked, h);
  const b = bevel || holes?.length ? 0 : m(bevelFor(bevelMm, h, bevelMm ? outlineMinSide(outline) : 0));
  const sharp = () => new ExtrudeGeometry(shape, { depth: m(h), bevelEnabled: false, curveSegments: CURVE_SEGMENTS });
  try {
    let g: ExtrudeGeometry;
    if (bevel) g = bevelledExtrude(shape, h, bevel);
    else if (b > 0) {
      // three's bevel grows OUT of the depth on both caps and out of the outline by bevelSize; the
      // offset pulls it back in and the depth gives up both caps, so the part keeps its outline and
      // its height exactly — only its edges are rounded.
      try {
        g = new ExtrudeGeometry(shape, { depth: m(h) - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: BEVEL_SEGMENTS, curveSegments: CURVE_SEGMENTS });
        g.translate(0, 0, b);
      } catch {
        g = sharp();
      }
    } else g = sharp();
    g.clearGroups();
    g.rotateX(-Math.PI / 2);
    shadeCurves(g);
    return g;
  } catch {
    return new BufferGeometry();
  }
}

/** Two facets that meet at less than this are one curve cut into steps; past it they meet at an edge. */
const CURVE_COS = Math.cos(rad(36));

/** The shading of a cut body (three gives every facet its own flat normal, so a rounded corner read as a
 *  row of planes): each corner takes the facets round it that bend less than CURVE_COS from its own,
 *  weighted by their SIZE, so a flat top stays flat right up to its rounded edge. In place, non-indexed. */
function shadeCurves(g: BufferGeometry): void {
  const pos = g.getAttribute("position");
  if (!pos || g.index) return;
  const n = pos.count - (pos.count % 3);
  const face = new Float64Array(n);
  const unit = new Float64Array(n);
  const at = new Map<string, number[]>();
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  for (let t = 0; t < n; t += 3) {
    a.fromBufferAttribute(pos, t);
    b.fromBufferAttribute(pos, t + 1).sub(a);
    c.fromBufferAttribute(pos, t + 2).sub(a);
    b.cross(c).toArray(face, t);
    const l = b.length() || 1;
    for (let k = 0; k < 3; k++) {
      unit[t + k] = face[t + k] / l;
      const key = `${Math.round(pos.getX(t + k) / OUTLINE_WELD_M)},${Math.round(pos.getY(t + k) / OUTLINE_WELD_M)},${Math.round(pos.getZ(t + k) / OUTLINE_WELD_M)}`;
      const list = at.get(key);
      if (list) list.push(t);
      else at.set(key, [t]);
    }
  }
  const normal = new Float32Array(pos.count * 3);
  for (let t = 0; t < n; t += 3)
    for (let k = 0; k < 3; k++) {
      const key = `${Math.round(pos.getX(t + k) / OUTLINE_WELD_M)},${Math.round(pos.getY(t + k) / OUTLINE_WELD_M)},${Math.round(pos.getZ(t + k) / OUTLINE_WELD_M)}`;
      let [x, y, z] = [0, 0, 0];
      for (const f of at.get(key)!)
        if (unit[f] * unit[t] + unit[f + 1] * unit[t + 1] + unit[f + 2] * unit[t + 2] > CURVE_COS) {
          x += face[f];
          y += face[f + 1];
          z += face[f + 2];
        }
      const l = Math.hypot(x, y, z) || 1;
      normal.set([x / l, y / l, z / l], (t + k) * 3);
    }
  g.setAttribute("normal", new Float32BufferAttribute(normal, 3));
}

/** Whether `p` lies inside the polygon `pts` (its curves read as straight — enough to say which face
 *  outline a hole is cut from). */
function insidePoints(p: { x: number; y: number }, pts: readonly { x: number; y: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i];
    const b = pts[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** How near a corner must lie to a triangle's edge to be ON it, metres (a panel is split in its own
 *  frame, about its middle, where float32 holds far finer than this). */
const TEE_EPS_M = 1e-5;

/** A non-indexed geometry with every T-junction taken out (EVE-168, PR #126 review): a triangle
 *  whose edge passes through a corner of another is cut in two at that corner, so every corner is a
 *  vertex of every edge it lies on. three's triangulation (earcut) lays an edge straight along a line
 *  several corners share — a row of windows at one sill: one edge from the first window's sill to
 *  the last's, through the others' corners — and there the rasterizer leaves a crack. Every
 *  attribute is carried along the edge (position, normal and uv are linear on a flat triangle); the
 *  point itself is the corner's, exactly. The same geometry when there is nothing to cut. */
export function splitTees(g: BufferGeometry): BufferGeometry {
  const pos = g.getAttribute("position");
  if (!pos || g.index || pos.count < 6) return g;
  const names = Object.keys(g.attributes);
  const attrs = names.map((n) => g.getAttribute(n));
  // Each vertex as its attribute values, one after another (position's first).
  const comp = (a: (typeof attrs)[number], i: number, k: number) => (k === 0 ? a.getX(i) : k === 1 ? a.getY(i) : k === 2 ? a.getZ(i) : a.getW(i));
  const verts: number[][] = [];
  for (let i = 0; i < pos.count; i++) {
    const v: number[] = [];
    for (const a of attrs) for (let k = 0; k < a.itemSize; k++) v.push(comp(a, i, k));
    verts.push(v);
  }
  const P = (i: number): [number, number, number] => [pos.getX(i), pos.getY(i), pos.getZ(i)];
  // The corners, once each, sorted along x so an edge asks only those within its own x range.
  const seen = new Map<string, [number, number, number]>();
  for (let i = 0; i < pos.count; i++) {
    const p = P(i);
    seen.set(`${Math.round(p[0] / TEE_EPS_M)},${Math.round(p[1] / TEE_EPS_M)},${Math.round(p[2] / TEE_EPS_M)}`, p);
  }
  const corners = [...seen.values()].sort((a, b) => a[0] - b[0]);
  const firstAtOrPast = (x: number) => {
    let lo = 0;
    let hi = corners.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (corners[mid][0] < x) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  // The first corner strictly inside edge a→b, as its share along the edge and its point.
  const onEdge = (a: [number, number, number], b: [number, number, number]): { u: number; p: [number, number, number] } | null => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const len2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
    if (len2 < TEE_EPS_M * TEE_EPS_M) return null;
    const x0 = Math.min(a[0], b[0]) - TEE_EPS_M;
    const x1 = Math.max(a[0], b[0]) + TEE_EPS_M;
    for (let k = firstAtOrPast(x0); k < corners.length && corners[k][0] <= x1; k++) {
      const c = corners[k];
      const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const u = (w[0] * d[0] + w[1] * d[1] + w[2] * d[2]) / len2;
      if (!(u > 0 && u < 1)) continue;
      const off = Math.hypot(w[0] - u * d[0], w[1] - u * d[1], w[2] - u * d[2]);
      const along = Math.sqrt(len2);
      if (off < TEE_EPS_M && u * along > TEE_EPS_M && (1 - u) * along > TEE_EPS_M) return { u, p: c };
    }
    return null;
  };
  // Where each attribute's values start in a vertex; position is found by name.
  const at = names.indexOf("position");
  const offs: number[] = [];
  let o = 0;
  for (const a of attrs) {
    offs.push(o);
    o += a.itemSize;
  }
  const P3 = (v: number[]): [number, number, number] => [v[offs[at]], v[offs[at] + 1], v[offs[at] + 2]];
  const out: number[][] = [];
  let cut = false;
  // A stack taken from its end, filled last triangle first, and a cut triangle's two halves pushed
  // second half first: the triangles come out in the order they went in, each cut one's halves where
  // it stood (a see-through panel draws as it did). The halves go back on it, as they may cross
  // further corners.
  const todo: number[][][] = [];
  for (let i = pos.count - pos.count % 3 - 3; i >= 0; i -= 3) todo.push([verts[i], verts[i + 1], verts[i + 2]]);
  for (let guard = 0; todo.length; guard++) {
    // A degenerate input that keeps cutting: the geometry as it came, never one with triangles lost.
    if (guard >= 200000) return g;
    const tri = todo.pop()!;
    let split = false;
    for (let k = 0; k < 3 && !split; k++) {
      const a = tri[k];
      const b = tri[(k + 1) % 3];
      const c = tri[(k + 2) % 3];
      const hit = onEdge(P3(a), P3(b));
      if (!hit) continue;
      const m = a.map((x, j) => x + (b[j] - x) * hit.u);
      m[offs[at]] = hit.p[0];
      m[offs[at] + 1] = hit.p[1];
      m[offs[at] + 2] = hit.p[2];
      todo.push([m, b, c], [a, m, c]);
      split = cut = true;
    }
    if (!split) out.push(...tri);
  }
  if (!cut) return g;
  const next = new BufferGeometry();
  attrs.forEach((a, n) => {
    const arr = new Float32Array(out.length * a.itemSize);
    out.forEach((v, i) => {
      for (let k = 0; k < a.itemSize; k++) arr[i * a.itemSize + k] = v[offs[n] + k];
    });
    next.setAttribute(names[n], new Float32BufferAttribute(arr, a.itemSize));
  });
  return next;
}

/** A flat panel's uv laid as boxGeometry lays a box's (`boxUv`: a wall's face round its openings),
 *  metres in the panel's own frame — x across about its middle, y up from its base, z across its
 *  thickness about the middle (panelGeometry, before it is placed). Each triangle by the way it
 *  faces: front (+z) u from its −x end, back (−z) u from its +x end, both v up from the base; a top
 *  (+y) or an underside (−y) u from the −x end, v across (top: from the +z side, underside: from the
 *  −z); an end or a jamb facing +x u from the +z side, facing −x from the −z, v up. So a stretch reads
 *  the same with a door cut in it and without, and where it meets a plain one. */
function boxLaidUv(g: BufferGeometry, widthMm: number, thicknessMm: number): void {
  const pos = g.getAttribute("position");
  const uv = g.getAttribute("uv");
  if (!pos || !uv || g.index) return;
  const W = m(widthMm) / 2;
  const D = m(thicknessMm) / 2;
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  for (let i = 0; i + 2 < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    const n = b.sub(a).cross(c.sub(a));
    const [ax, ay, az] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
    for (let k = i; k < i + 3; k++) {
      const x = pos.getX(k);
      const y = pos.getY(k);
      const z = pos.getZ(k);
      if (az >= ax && az >= ay) uv.setXY(k, n.z > 0 ? x + W : W - x, y);
      else if (ay >= ax) uv.setXY(k, x + W, n.y > 0 ? D - z : z + D);
      else uv.setXY(k, n.x > 0 ? D - z : z + D, y);
    }
  }
  uv.needsUpdate = true;
}

/** A box with rounded edges: the extrude of its rectangle, bevelled (base centre at 0, as boxGeometry). */
function bevelledBox(w: number, d: number, h: number, bevelMm: number): BufferGeometry {
  const x = w / 2;
  const y = d / 2;
  return extrudeGeometry({ outline: [{ x: -x, y: -y }, { x, y: -y }, { x, y }, { x: -x, y }] }, h, undefined, undefined, bevelMm);
}

/** A FRONT shape's panel (lib/scene/types.ts Part "panel"), about its plan band's box centre with
 *  its bottom at 0: each face outline laid in three's x/y (x across, y up — its y is −up, so it is
 *  mirrored), extruded `thickness` along +z (the face toward plan +y, which is three's +z) and
 *  centred on it. A bent one is cut into slabs across (bendCuts), each slab extruded flat and every
 *  vertex carried onto the arc through panelPoint — the plan's own arithmetic, so the panel stands on
 *  the band the plan draws. */
function panelGeometry(part: Extract<Part, { shape: "panel" }>): BufferGeometry {
  const t = Math.max(1, part.thicknessMm);
  const lift = m(part.faceHeightMm / 2);
  const cuts = bendCuts(part.widthMm, part.bendDeg);
  const flat = cuts.length === 2 && Math.abs(part.bendDeg || 0) < 0.5;
  // Holes and a bevel are a FLAT panel's only: a bent one is cut across into slabs, and a slab's bevel
  // would chamfer every cut (a seam per slab) — a bent panel ignores both.
  const bevel = flat ? bevelOn(part.bevel, t) : null;
  const holes = flat && part.holes?.length ? part.holes : undefined;
  const pieces: BufferGeometry[] = [];
  const extrude = (shape: Shape | null): BufferGeometry | null => {
    if (!shape) return null;
    try {
      if (bevel) {
        const b = bevelledExtrude(shape, t, bevel);
        b.clearGroups();
        b.translate(0, lift, -m(t / 2));
        return b;
      }
      const g = new ExtrudeGeometry(shape, { depth: m(t), bevelEnabled: false, curveSegments: CURVE_SEGMENTS });
      g.clearGroups();
      g.translate(0, lift, -m(t / 2));
      return g;
    } catch {
      return null;
    }
  };
  for (const o of part.face) {
    if (flat) {
      // Each hole is cut from the face outline round it (one outline: every hole).
      const mine = holes && (part.face.length === 1 ? holes : holes.filter((h) => h.outline.length > 0 && insidePoints(h.outline[0], o.outline)));
      const g = extrude(mine?.length ? shapeOf(o, -1, mine) : shapeOf(o, -1));
      if (!g) continue;
      // Only a face that can have a T-junction pays for the search: one with holes (a corner of one
      // ring in line with another's) or a wall's (`boxUv`, every stretch round its openings).
      const whole = part.boxUv || mine?.length ? splitTees(g) : g;
      if (whole !== g) g.dispose();
      if (part.boxUv) boxLaidUv(whole, part.widthMm, t);
      pieces.push(whole);
      continue;
    }
    // The face as a polygon, its curves sampled, then cut across into slabs.
    const poly = o.outline.flatMap((a, i) => flattenEdge(a, o.outline[(i + 1) % o.outline.length], o.edgeCurves?.[i]).slice(0, -1));
    for (let k = 0; k < cuts.length - 1; k++) {
      const slab = clipSlab(poly, cuts[k], cuts[k + 1]);
      if (slab.length < 3) continue;
      const g = extrude(shapeOf({ outline: slab }, -1));
      if (!g) continue;
      const pos = g.getAttribute("position");
      for (let i = 0; i < pos.count; i++) {
        const q = panelPoint(pos.getX(i) * MM_PER_M, pos.getZ(i) * MM_PER_M, part.widthMm, t, part.bendDeg);
        pos.setX(i, m(q.x));
        pos.setZ(i, m(q.y));
      }
      pos.needsUpdate = true;
      g.computeVertexNormals();
      pieces.push(g);
    }
  }
  const out = mergeNonIndexed(pieces);
  for (const g of pieces) g.dispose();
  return out;
}

function latheGeometry(profile: { r: number; z: number }[], segments: number, phiStart = 0): BufferGeometry {
  if (profile.length < 2) return new BufferGeometry();
  const pts = profile.map((p) => new Vector2(Math.max(0, m(p.r)), m(p.z)));
  const g = new LatheGeometry(pts, segments, phiStart);
  const rMax = Math.max(...pts.map((p) => p.x));
  // v is the cumulative slant length up the profile (metres): LatheGeometry lays its vertices ring by
  // ring, `pts.length` to a ring, and gives v = point index / (n − 1) — a pattern up a flared bowl
  // would otherwise be squeezed or stretched by how the profile is sampled.
  const along = [0];
  for (let j = 1; j < pts.length; j++) along.push(along[j - 1] + pts[j].distanceTo(pts[j - 1]));
  scaleUv(g, (i, u) => [u * 2 * Math.PI * rMax, along[i % pts.length]]);
  return g;
}

/** A profile resampled every `stepMm` along its length (a relief that varies with height needs rows). */
function resampled(profile: { r: number; z: number }[], stepMm: number): { r: number; z: number }[] {
  const out: { r: number; z: number }[] = [profile[0]];
  for (let i = 1; i < profile.length; i++) {
    const a = profile[i - 1];
    const b = profile[i];
    const n = Math.max(1, Math.ceil(Math.hypot(b.r - a.r, b.z - a.z) / stepMm));
    for (let k = 1; k <= n; k++) out.push({ r: a.r + ((b.r - a.r) * k) / n, z: a.z + ((b.z - a.z) * k) / n });
  }
  return out;
}

const frac = (v: number) => v - Math.floor(v);

/** How far the surface is pushed OUT at angle `phi` and height `y` (mm), for a body whose widest
 *  radius is `R` — a fraction of `depth` (negative = in). */
export function reliefAt(kind: NonNullable<LatheRelief["kind"]>, n: number, phi: number, y: number, R: number, height: number): number {
  const cell = (2 * Math.PI * R) / n;
  switch (kind) {
    case "ribbed":
      // Narrow raised ribs, `n` round it.
      return Math.pow(Math.max(0, Math.cos(n * phi)), 4);
    case "fluted":
      // Rounded lobes meeting in sharp grooves (a fluted column, a lobed bowl).
      return Math.abs(Math.sin((n * phi) / 2)) - 1;
    case "swirl": {
      // Ribs that turn a third of a circle over the height.
      const t = height > 0 ? y / height : 0;
      return Math.pow(Math.max(0, Math.cos(n * (phi + t * (Math.PI * 0.66)))), 4);
    }
    case "cut": {
      // Diamonds on a 45° grid, square on the surface: pyramids, flat-faced.
      const u = (phi * n) / (2 * Math.PI);
      const v = y / cell;
      const a = frac(u + v) - 0.5;
      const b = frac(u - v) - 0.5;
      return 1 - 2 * Math.max(Math.abs(a), Math.abs(b));
    }
    case "hobnail": {
      // Round bumps on a staggered grid.
      const v = y / cell;
      const row = Math.floor(v);
      const u = (phi * n) / (2 * Math.PI) + (row % 2 ? 0.5 : 0);
      const d = Math.hypot(frac(u) - 0.5, frac(v) - 0.5) / 0.42;
      return d < 1 ? Math.sqrt(1 - d * d) : 0;
    }
  }
}

/** A lathe with its surface pressed (LatheRelief): built at enough segments and rows for the pattern,
 *  every vertex pushed out along its radius by reliefAt (faded to nothing near the axis), the lip's
 *  ring scalloped or waved; cut glass is faceted (each face its own normal). */
function reliefLathe(profile: { r: number; z: number }[], segments: number, relief: LatheRelief): BufferGeometry {
  if (profile.length < 2) return new BufferGeometry();
  const kind = relief.kind;
  const n = Math.max(3, Math.round(relief.count));
  // One half of a body split at a seam (a lamp's foot and stem, a vase's foot and its outside) is pressed
  // in the WHOLE body's frame (LatheRelief.whole) — its zones, its pattern and its lip where they were — so
  // the halves read as the whole; else the lathe's own.
  const frame = relief.whole;
  const rMax = frame?.rMax ?? Math.max(...profile.map((p) => p.r));
  const zs = profile.map((p) => p.z);
  const z0 = frame?.z0 ?? Math.min(...zs);
  const height = frame?.height ?? Math.max(...zs) - z0;
  // A zone [zMin, zMax] fades the relief by height, read at the rows: a profile whose only points sit
  // on the zone's ends pressed nothing at all (Decor 002, a bottle's ribs 0 mm deep — fix cycle 2 R1),
  // so a zoned relief gets rows up its whole length.
  const zoned = relief.zMin !== undefined || relief.zMax !== undefined;
  // …but never inside the lip's own last segment: a scalloped lip drops at most to the next row down
  // (`below`), so a row added 2 mm under the rim flattened a 9 mm crown (Decor J251011 and the footed
  // bowls — fix cycle 2, Round 3). The lip segment is found in EITHER direction: a profile listed
  // top-down starts at the rim, so its lip is its FIRST segment, not one ending at the top (PR #89 review).
  const lipZ = (frame ? frame.z0 + frame.height : Math.max(...zs)) - 0.5;
  const atLip = (p: { z: number }) => p.z >= lipZ;
  const zonedRows = (step: number) => {
    const at = relief.rim ? profile.findIndex(atLip) : -1;
    // Bottom-up: everything under the first point at the top is resampled, the lip's segment kept whole.
    if (at > 0) return [...resampled(profile.slice(0, at), step), ...profile.slice(at)];
    if (at === 0) {
      // Top-down: the run of points at the top is kept, then the lip's segment down to the next point
      // whole, and only what lies under that is resampled.
      let last = 0;
      while (last + 1 < profile.length && atLip(profile[last + 1])) last++;
      return last + 1 < profile.length ? [...profile.slice(0, last + 1), ...resampled(profile.slice(last + 1), step)] : profile;
    }
    return resampled(profile, step);
  };
  const rows =
    kind === "cut" || kind === "hobnail" || kind === "swirl"
      ? resampled(profile, Math.max(2, (2 * Math.PI * rMax) / n / 6))
      : zoned
        ? zonedRows(Math.max(2, height / 60))
        : profile;
  const segs = Math.min(320, Math.max(segments, kind || relief.rim ? n * (kind === "cut" || kind === "hobnail" ? 8 : 10) : segments));
  const g = latheGeometry(rows, segs);
  const pos = g.getAttribute("position");
  const per = rows.length;
  const top = frame ? frame.z0 + frame.height : Math.max(...rows.map((p) => p.z));
  // The lip may drop at most to just above the next point down, so it never folds.
  const below = Math.max(z0, ...rows.filter((p) => p.z < top - 0.5).map((p) => p.z));
  const rimN = Math.max(3, Math.round(relief.rimCount ?? n));
  // A scalloped lip is a gentle sawtooth, not a crown of spikes (the hard pass of 2026-11-26).
  const rimD = Math.min(relief.rimDepthMm ?? Math.min(height * 0.03, rMax * 0.09), (top - below) * 0.8);
  // The relief is pressed into the BODY: it fades out over the foot (the lowest 12 %) and under the
  // lip, so a goblet's flat foot and a holder's top plate stay smooth — or over an explicit [zMin, zMax].
  const zLo = relief.zMin ?? 0.1;
  const zHi = relief.zMax ?? 0.985;
  const bodyFade = (zz: number) => {
    const t = height > 0 ? (zz - z0) / height : 1;
    const loFade = zLo <= 0 ? 1 : Math.min(1, Math.max(0, (t - zLo) / 0.08));
    const hiFade = zHi >= 1 ? 1 : Math.min(1, Math.max(0, (zHi - t) / 0.03));
    return loFade * hiFade;
  };
  for (let i = 0; i <= segs; i++) {
    const phi = (i / segs) * Math.PI * 2;
    for (let j = 0; j < per; j++) {
      const k = i * per + j;
      const p = rows[j];
      let r = p.r;
      let z = p.z;
      if (kind && r > 0) r += relief.depthMm * reliefAt(kind, n, phi, z - z0, rMax, height) * Math.min(1, r / (0.18 * rMax)) * bodyFade(z);
      if (relief.rim && z >= top - 0.5) z -= relief.rim === "scalloped" ? rimD * (1 - Math.sin(Math.PI * frac((rimN * phi) / (2 * Math.PI)))) : rimD * (0.5 - 0.5 * Math.cos(rimN * phi));
      pos.setXYZ(k, m(r) * Math.sin(phi), m(z), m(r) * Math.cos(phi));
    }
  }
  pos.needsUpdate = true;
  if (kind === "cut") {
    const flat = g.toNonIndexed();
    g.dispose();
    flat.computeVertexNormals();
    return flat;
  }
  g.computeVertexNormals();
  return g;
}

function flatGeometry(outline: BuiltOutline, side: "up" | "down", holes?: BuiltOutline[]): BufferGeometry {
  const shape = shapeOf(outline, side === "up" ? -1 : 1, holes);
  if (!shape) return new BufferGeometry();
  try {
    const g = new ShapeGeometry(shape, CURVE_SEGMENTS);
    g.rotateX(side === "up" ? -Math.PI / 2 : Math.PI / 2);
    return g;
  } catch {
    return new BufferGeometry();
  }
}

function planeGeometry(outline: BuiltOutline, side: "up" | "down" | "both", holes?: BuiltOutline[]): BufferGeometry {
  if (side !== "both") return flatGeometry(outline, side, holes);
  const up = flatGeometry(outline, "up", holes);
  const down = flatGeometry(outline, "down", holes);
  const both = mergeNonIndexed([up, down]);
  up.dispose();
  down.dispose();
  return both;
}

/** The path, resampled every quarter-wavelength and swung perpendicular by a sine, when pleated. */
function pleated(path: Point[], pleatMm: number, amplitudeMm: number): Point[] {
  if (!(pleatMm > 0) || path.length < 2) return path;
  const step = pleatMm / 4;
  const out: Point[] = [];
  let s = 0;
  let last: { ux: number; uy: number } = { ux: 1, uy: 0 };
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i];
    const b = path[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len === 0) continue;
    const ux = (b.x - a.x) / len;
    const uy = (b.y - a.y) / len;
    last = { ux, uy };
    const n = Math.max(1, Math.ceil(len / step));
    for (let k = 0; k < n; k++) {
      const d = (k / n) * len;
      const off = amplitudeMm * Math.sin((2 * Math.PI * (s + d)) / pleatMm);
      out.push({ x: a.x + ux * d - uy * off, y: a.y + uy * d + ux * off });
    }
    s += len;
  }
  const end = path[path.length - 1];
  const off = amplitudeMm * Math.sin((2 * Math.PI * s) / pleatMm);
  out.push({ x: end.x - last.uy * off, y: end.y + last.ux * off });
  return out;
}

/** A vertical strip along the path, both faces (a skirt is seen from outside, a curtain from
 *  inside, and the builder's path runs whichever way the edge does). UV: u metres along, v up. */
/** A cloth in the air (Part "sheet" — a sail, a swag): its grid as given, plan mm into three metres,
 *  stitched into quads and smooth-shaded — and stitched AGAIN with the winding reversed over its own
 *  copy of the points, so it is lit from below as well as above whatever the material's side. */
function sheetGeometry(rows: Vec3[][], own = false, laid?: Point[][]): BufferGeometry {
  const R = rows.length;
  const C = R ? rows[0].length : 0;
  const g = new BufferGeometry();
  if (R < 2 || C < 2 || rows.some((r) => r.length !== C)) return g;
  const solid = isSolidBar(rows);
  const pos: number[] = [];
  const uv: number[] = [];
  // Its `own` measure: across a row and up from row to row, each along the cloth itself (a petal that hangs).
  const step = (a: Vec3, b: Vec3) => Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  const mid = Math.floor(C / 2);
  const across = rows.map((row) => row.map((_, i) => (i < mid ? -1 : 1) * row.slice(Math.min(i, mid), Math.max(i, mid)).reduce((sum, q, k) => sum + step(q, row[Math.min(i, mid) + k + 1]), 0)));
  const up = rows.map((_, j) => rows.slice(0, j).reduce((sum, row, k) => sum + step(row[mid], rows[k + 1][mid]), 0));
  for (let face = 0; face < (solid ? 1 : 2); face++)
    rows.forEach((row, j) =>
      row.forEach((q, i) => {
        pos.push(m(q.x), m(q.z), m(q.y));
        const on = laid?.[j]?.[i];
        uv.push(m(on ? on.x : own ? across[j][i] : q.x), m(on ? on.y : own ? up[j] : q.y));
      }),
    );
  const idx: number[] = [];
  const N = R * C;
  for (let j = 0; j < R - 1; j++) {
    for (let i = 0; i < C - 1; i++) {
      const a = j * C + i;
      const b = a + 1;
      const c = a + C;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
      if (!solid) idx.push(N + a, N + b, N + c, N + b, N + d, N + c);
    }
  }
  if (solid && volumeOf(pos, idx) < 0) for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]];
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Whether a sheet is the skin of a BAR (lib/scene/bar-line.ts): its last row comes back to its first, and
 *  each of its ends is drawn in to a point or they meet. Nothing sees inside it, so it is drawn once, from
 *  outside: half the triangles, and a surface the far forms can fold (lib/scene/simplify.ts), which two
 *  faces on the same points are not. */
function isSolidBar(rows: Vec3[][]): boolean {
  const [R, C] = [rows.length, rows[0].length];
  const same = (p: Vec3, q: Vec3, mm: number) => Math.abs(p.x - q.x) <= mm && Math.abs(p.y - q.y) <= mm && Math.abs(p.z - q.z) <= mm;
  if (R < 5 || !rows[0].every((p, i) => same(p, rows[R - 1][i], 1e-6))) return false;
  const point = (i: number) => rows.every((row) => same(row[i], rows[0][i], 0.05));
  return (point(0) && point(C - 1)) || rows.every((row) => same(row[0], row[C - 1], 1e-6));
}

/** Six times the volume the triangles close in, positive where they face out (three's axes). */
function volumeOf(pos: readonly number[], idx: readonly number[]): number {
  let v = 0;
  for (let k = 0; k < idx.length; k += 3) {
    const [a, b, c] = [idx[k] * 3, idx[k + 1] * 3, idx[k + 2] * 3];
    v += pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) + pos[a + 1] * (pos[b + 2] * pos[c] - pos[b] * pos[c + 2]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]);
  }
  return v;
}

/** The skin of a solid (Part "sheet", `closed`): each row a loop, joined to itself with no seam in the
 *  shading, and turned outward whichever way the rows were given. */
function skinGeometry(rows: Vec3[][], facing?: "front", laid?: Point[][], only?: boolean[][]): BufferGeometry {
  const R = rows.length;
  const C = R ? rows[0].length : 0;
  const g = new BufferGeometry();
  if (R < 2 || C < 3 || rows.some((r) => r.length !== C)) return g;
  const pos: number[] = [];
  const uv: number[] = [];
  rows.forEach((row, j) =>
    row.forEach((q, i) => {
      pos.push(m(q.x), m(q.z), m(q.y));
      const on = laid?.[j]?.[i];
      uv.push(m(on ? on.x : q.x), m(on ? on.y : facing === "front" ? q.z : q.y));
    }),
  );
  const idx: number[] = [];
  let volume = 0;
  const cells: [number, number][] = [];
  const tri = (a: number, b: number, c: number, cell = a) => {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = [a, b, c].flatMap((k) => pos.slice(k * 3, k * 3 + 3));
    volume += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
    // A row drawn in to a point makes slivers of no size: left out.
    const ux = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
    const uy = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    const uz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (ux * ux + uy * uy + uz * uz > 1e-18) {
      idx.push(a, b, c);
      cells.push([Math.floor(cell / C), cell % C]);
    }
  };
  for (let j = 0; j < R - 1; j++)
    for (let i = 0; i < C; i++) {
      const n = (i + 1) % C;
      const [a, b, c, d] = [j * C + i, j * C + n, (j + 1) * C + i, (j + 1) * C + n];
      tri(a, c, b);
      tri(b, c, d, a);
    }
  if (volume < 0) for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]];
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (laid) oneNormal(g);
  if (only) {
    // Shaded whole, drawn in part.
    const shown = idx.filter((_, k) => only[cells[Math.floor(k / 3)][0]]?.[cells[Math.floor(k / 3)][1]]);
    g.setIndex(shown);
  }
  return g;
}

/** Corners standing in one place shaded as one, whichever cloth each belongs to. */
function oneNormal(g: BufferGeometry): void {
  const [pos, nor] = [g.getAttribute("position"), g.getAttribute("normal")];
  const sums = new Map<string, Vector3>();
  const keys = Array.from({ length: pos.count }, (_, i) => [pos.getX(i), pos.getY(i), pos.getZ(i)].map((v) => Math.round(v * 1e5)).join());
  keys.forEach((k, i) => sums.set(k, (sums.get(k) ?? new Vector3()).add(new Vector3(nor.getX(i), nor.getY(i), nor.getZ(i)))));
  for (const v of sums.values()) v.normalize();
  keys.forEach((k, i) => nor.setXYZ(i, ...sums.get(k)!.toArray()));
}

/** A cloth in folds (lib/scene/hanging.ts): one sheet for both faces, each point as light as
 *  its place in the fold leaves it from either (red its left side, green its right: scene-materials.ts facedShade). Its texture is measured along the cloth itself, in and out of the folds. */
function clothGeometry(rows: Vec3[][], shade: { left: number[][]; right: number[][] }): BufferGeometry {
  const g = new BufferGeometry();
  const [R, C] = [rows.length, rows[0]?.length ?? 0];
  if (R < 2 || C < 2) return g;
  const N = R * C;
  const [pos, uv, colour] = [new Float32Array(N * 3), new Float32Array(N * 2), new Float32Array(N * 3)];
  // Measured once, half way down: a thread runs from the heading to the hem.
  const middle = rows[R >> 1];
  const along = [0];
  for (let i = 1; i < C; i++) along.push(along[i - 1] + Math.hypot(middle[i].x - middle[i - 1].x, middle[i].y - middle[i - 1].y));
  const drop = [0];
  for (let j = 1; j < R; j++) drop.push(drop[j - 1] + Math.hypot(...(["x", "y", "z"] as const).map((k) => rows[j][C >> 1][k] - rows[j - 1][C >> 1][k])));
  const idx: number[] = [];
  for (let j = 0; j < R; j++)
    for (let i = 0; i < C; i++) {
      const k = j * C + i;
      const q = rows[j][i];
      pos.set([m(q.x), m(q.z), m(q.y)], k * 3);
      uv.set([m(along[i]), -m(drop[j])], k * 2);
      colour.set([shade.left[j][i], shade.right[j][i], 1], k * 3);
      if (j < R - 1 && i < C - 1) idx.push(k, k + C, k + 1, k + 1, k + C, k + C + 1);
    }
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new Float32BufferAttribute(colour, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function ribbonGeometry(path: Point[], h: number, pleatMm: number | undefined, amplitudeMm: number | undefined, scallop?: RibbonScallop): BufferGeometry {
  const pts = pleated(path, pleatMm ?? 0, amplitudeMm ?? DEFAULT_AMPLITUDE_MM);
  const H = m(h);
  // Cut in waves (RibbonScallop): each point's dip by how far along the strip it lies; none = 0 everywhere.
  const dipAt = ribbonDips(pts, scallop);
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  let s = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const ax = m(a.x);
    const az = m(a.y);
    const bx = m(b.x);
    const bz = m(b.y);
    const len = Math.hypot(bx - ax, bz - az);
    if (len <= 1e-6) continue;
    // (b0 − a0) × (b1 − a0) for the quad's front face is (−dz·h, 0, dx·h).
    const nx = -(bz - az) / len;
    const nz = (bx - ax) / len;
    const u0 = s;
    const u1 = s + len;
    const da = dipAt[i];
    const db = dipAt[i + 1];
    // Top and bottom of each end: a level strip keeps its top and drops its hem; a following one drops
    // both, its texture's v still from its own hem (0) to its top (H). Unscalloped: 0 and H, as always.
    const level = !!scallop?.level;
    const aLo = -da;
    const bLo = -db;
    const aHi = level ? H : H - da;
    const bHi = level ? H : H - db;
    const vLo = (lo: number) => (level ? lo : 0);
    const push = (x: number, y: number, z: number, u: number, v: number, sign: number) => {
      pos.push(x, y, z);
      nor.push(nx * sign, 0, nz * sign);
      uv.push(u, v);
    };
    push(ax, aLo, az, u0, vLo(aLo), 1);
    push(bx, bLo, bz, u1, vLo(bLo), 1);
    push(bx, bHi, bz, u1, H, 1);
    push(ax, aLo, az, u0, vLo(aLo), 1);
    push(bx, bHi, bz, u1, H, 1);
    push(ax, aHi, az, u0, H, 1);
    push(ax, aLo, az, u0, vLo(aLo), -1);
    push(bx, bHi, bz, u1, H, -1);
    push(bx, bLo, bz, u1, vLo(bLo), -1);
    push(ax, aLo, az, u0, vLo(aLo), -1);
    push(ax, aHi, az, u0, H, -1);
    push(bx, bHi, bz, u1, H, -1);
    s = u1;
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  return g;
}

/** A ribbon's dip at each of its (pleated) points, metres (RibbonScallop): `count` waves along its
 *  length, each `depthMm` deep at its middle, a point (no dip) at the start and between every two.
 *  No scallop = all 0, so a plain ribbon builds as it always did. */
function ribbonDips(pts: Point[], scallop: RibbonScallop | undefined): number[] {
  if (!scallop || !(scallop.count > 0) || !(scallop.depthMm > 0)) return pts.map(() => 0);
  const along = [0];
  for (let i = 1; i < pts.length; i++) along.push(along[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const total = along[along.length - 1] || 1;
  return along.map((d) => m(scallop.depthMm) * Math.abs(Math.sin((d / total) * Math.PI * scallop.count)));
}

/** A cloth falling from a closed rim (Part "drape"). The rim is resampled every DRAPE_STEP_MM; each
 *  sample is pushed out along its outward normal by the hem's flare (growing as t² toward the floor)
 *  and by a fold — a sine along the rim whose depth grows with t, so the cloth lies flat where it
 *  leaves the table and folds as it falls. With a `foot` (a tapered skirt, lib/scene/cloth.ts) each
 *  sample first turns in toward its nearest point on the inset line along `skirtEase` — over the top
 *  `SKIRT_TURN_MM`, then straight down as a column. A grid of rows,
 *  smooth normals: fabric, not facets. Built outward-facing whatever way the outline winds. */
const DRAPE_STEP_MM = 14;
const DRAPE_ROWS = 7;
/** How unlike one another a tablecloth's folds are. */
const DRAPE_UNEVEN = 0.7;
/** A skirt that turns in: rows packed into the turn (it bends hard), then the straight column's. */
const DRAPE_TURN_ROWS = 10;
const DRAPE_COLUMN_ROWS = 12;
function drapeGeometry(outline: Point[], h: number, pitchMm: number, depthMm: number, flareMm: number, foot?: Point[], roundMm = 0): BufferGeometry {
  // Resample the closed rim.
  const rim: Point[] = [];
  const along: number[] = [];
  let s = 0;
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i];
    const b = outline[(i + 1) % outline.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(1, Math.ceil(len / DRAPE_STEP_MM));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      rim.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      along.push(s + len * t);
    }
    s += len;
  }
  const N = rim.length;
  if (N < 3) return new BufferGeometry();
  // Outward normals: the rim's winding decides which side of each edge is out.
  let area = 0;
  for (let i = 0; i < N; i++) {
    const a = rim[i];
    const b = rim[(i + 1) % N];
    area += a.x * b.y - b.x * a.y;
  }
  const out = area > 0 ? 1 : -1;
  const normal = (i: number): Point => {
    const p0 = rim[(i - 1 + N) % N];
    const p1 = rim[(i + 1) % N];
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const L = Math.hypot(dx, dy) || 1;
    // For a CCW rim (positive area, y up) the outside of an edge is its right: (dy, −dx).
    return { x: (dy / L) * out, y: (-dx / L) * out };
  };
  // Where each rim sample meets the floor, on a tapered skirt.
  const feet = foot && foot.length >= 3 ? rim.map((p) => nearestOnLoop(p, foot)) : null;
  // A whole number of folds round the rim, no two alike (lib/scene/hanging.ts), so the seam meets.
  const folds = depthMm > 0 ? foldsOf(s, { pitchMm: Math.max(60, pitchMm), uneven: DRAPE_UNEVEN }, 17) : [];
  // A straight side hangs nearly flat; the cloth's slack gathers where the rim turns.
  const TURN_MM = 320;
  const bend = (i: number): number => {
    const k = Math.max(1, Math.round((TURN_MM / s) * N));
    const [p, q] = [normal((i - k + N) % N), normal((i + k) % N)];
    return Math.acos(Math.max(-1, Math.min(1, p.x * q.x + p.y * q.y)));
  };
  let f = 0;
  const gathered = rim.map((_, i) => {
    const share = along[i] / s;
    while (f < folds.length - 1 && share >= folds[f + 1].at) f++;
    const fold = folds[f];
    if (!fold) return { push: 0, back: 0, deep: 0, opens: 0, tight: 0 };
    const rel = fold.wide * folds.length;
    const { turn, a } = foldTurn(Math.min(1, (share - fold.at) / fold.wide), rel);
    const slack = 0.42 + 0.58 * Math.min(1, bend(i) / 0.55);
    return { push: turn, back: 0.07 * fold.wide * s * Math.sin(2 * a), deep: fold.deep * slack, opens: fold.opens, tight: Math.min(1, (depthMm * fold.deep * slack) / (fold.wide * s * 0.3)) };
  });
  const pos: number[] = [];
  const uv: number[] = [];
  const shade: number[] = [];
  const turn = skirtTurnShare(h);
  const turnRows = turn >= 1 ? DRAPE_TURN_ROWS + DRAPE_COLUMN_ROWS : DRAPE_TURN_ROWS;
  const rows = feet ? turnRows + (turn >= 1 ? 0 : DRAPE_COLUMN_ROWS) : DRAPE_ROWS;
  // Down the skirt: evenly, or — turning in — `turnRows` over the turn and the rest over the column.
  const tAt = (j: number): number => (!feet ? j / rows : j <= turnRows ? (turn * j) / turnRows : turn + ((1 - turn) * (j - turnRows)) / (rows - turnRows));
  // Over the edge first: a quarter turn from level to straight down, `roundMm` in from the rim.
  const BEND = roundMm > 0 && h > roundMm * 2 ? 3 : 0;
  for (let j = 0; j < BEND; j++) {
    const a = (j / BEND) * (Math.PI / 2);
    for (let i = 0; i <= N; i++) {
      const k = i % N;
      const nrm = normal(k);
      const back = roundMm * (1 - Math.sin(a));
      pos.push(m(rim[k].x - nrm.x * back), m(h - roundMm * (1 - Math.cos(a))), m(rim[k].y - nrm.y * back));
      uv.push(m(i === N ? s : along[k]), m(h + roundMm * (Math.PI / 2 - 1) - roundMm * a));
      shade.push(1);
    }
  }
  const drop = BEND ? h - roundMm : h;
  for (let j = 0; j <= rows; j++) {
    const t = h > 0 ? tAt(j) : 0;
    const z = drop - drop * t;
    for (let i = 0; i <= N; i++) {
      const k = i % N;
      const nrm = normal(k);
      // A fold is born just under the edge and keeps its line to the floor; its hollow is dark.
      const g = gathered[k];
      const grown = Math.pow(t, 0.62) * Math.min(1.25, g.deep * (1 + 0.5 * g.opens * t));
      const push = flareMm * Math.pow(t, 1.4) + depthMm * grown * g.push;
      const back = -g.back * Math.pow(t, 0.62) * g.tight;
      shade.push(1 - 0.62 * g.tight * Math.min(1, t * 4) * Math.pow((1 - g.push) / 2, 1.5));
      const at = feet ? skirtAt(rim[k], feet[k], t, turn) : rim[k];
      pos.push(m(at.x + nrm.x * push - nrm.y * out * back), m(z), m(at.y + nrm.y * push + nrm.x * out * back));
      uv.push(m(i === N ? s : along[k]), m(z));
    }
  }
  const idx: number[] = [];
  const W = N + 1;
  for (let j = 0; j < rows + BEND; j++) {
    for (let i = 0; i < N; i++) {
      const a = j * W + i;
      const b = a + 1;
      const c = a + W;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Faces outward? Compare the first column's normal half way down with its outward direction
  // (plan (x, y) is three (x, z)); flip the winding if it points in.
  const nAttr = g.getAttribute("normal");
  const probe = (BEND + Math.floor(rows / 2)) * W;
  const n0 = normal(0);
  if (nAttr.getX(probe) * n0.x + nAttr.getZ(probe) * n0.y < 0) {
    const flipped: number[] = [];
    for (let q = 0; q < idx.length; q += 3) flipped.push(idx[q], idx[q + 2], idx[q + 1]);
    g.setIndex(flipped);
    g.computeVertexNormals();
  }
  // The seam's two columns are one line of cloth: they share their normal, and no crease shows.
  const nrm = g.getAttribute("normal");
  for (let j = 0; j <= rows + BEND; j++) {
    const [p, q] = [j * W, j * W + N];
    const v = new Vector3(nrm.getX(p) + nrm.getX(q), nrm.getY(p) + nrm.getY(q), nrm.getZ(p) + nrm.getZ(q)).normalize();
    for (const at of [p, q]) nrm.setXYZ(at, v.x, v.y, v.z);
  }
  g.setAttribute("color", new Float32BufferAttribute(shade.flatMap((v) => [v, v, v]), 3));
  return g;
}

/** A blob (Part "blob"): an icosphere in metres, every vertex pushed out along its direction by
 *  the seeded lump field (lib/scene/organic.ts), its height scaled by `squash`, welded and smooth-
 *  shaded so the lumps read as one living surface; a spherical UV so it merges with the rest. */
function blobGeometry(r: number, seed: number, lumps: number, rough: number, squash: number, detail: number, flatUv?: boolean): BufferGeometry {
  const ico = new IcosahedronGeometry(1, Math.max(1, Math.min(4, detail)));
  ico.deleteAttribute("uv");
  ico.deleteAttribute("normal");
  const g = mergeVertices(ico);
  ico.dispose();
  const field = lumpField(seed, lumps, rough);
  const pos = g.getAttribute("position");
  const uv: number[] = [];
  const colour: number[] = [];
  const R = m(r);
  const deep = Math.max(0.05, rough);
  for (let i = 0; i < pos.count; i++) {
    // three's y is up: the lump field reads plan (x, y, z-up) = three (x, z, y).
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const f = field({ x, y: z, z: y });
    const k = R * f;
    const X = x * k;
    const Y = y * k * squash;
    const Z = z * k;
    pos.setXYZ(i, X, Y, Z);
    // An oblique projection in metres: no seam (a wrapped longitude crushed the leaf pattern into
    // a stripe down every clump — seen 2026-10-24), stretched only where a face lies along it.
    // Laid from above by how far round it a point is, not how far out: no leaf is drawn out down its side.
    const round = Math.min(2, Math.acos(Math.max(-1, Math.min(1, y)))) / Math.max(0.5, Math.hypot(x, z) || 1);
    if (flatUv) uv.push(X * Math.max(1, round), Z * Math.max(1, round));
    else uv.push(X * 0.8 + Z * 0.6, Y * 0.9 + X * 0.25 - Z * 0.3);
    // Light where the clump bulges and on top, dark in its hollows and underneath — the shade
    // between leaves that makes a mass of them read as a tree, not as felt.
    const shade = (0.84 + 0.14 * Math.max(-1.4, Math.min(1.4, (f - 1) / deep))) * (0.72 + 0.28 * (y * 0.5 + 0.5));
    colour.push(shade, shade, shade);
  }
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new Float32BufferAttribute(colour, 3));
  g.computeVertexNormals();
  return g;
}

/** A frond (Part "frond"): its triangles from lib/scene/organic.ts, plan mm (x across, y along,
 *  z up) into three metres (x, z-up → y, along → +z, then turned onto the plan by the part's
 *  rotation like every other part). Flat-shaded leaflets; the foliage material is two-sided. */
function frondGeometry(part: Extract<Part, { shape: "frond" }>): BufferGeometry {
  const tris = frondTriangles(part);
  const pos: number[] = [];
  const uv: number[] = [];
  const colour: number[] = [];
  for (const p of tris) {
    // Plan frame: +y is DOWN the plan, which is three's +z (see the note at the top).
    pos.push(m(p.x), m(p.z), m(p.y));
    uv.push(m(p.x), m(p.y));
    // Darker at the stem, lighter toward the tips.
    const c = 0.72 + 0.36 * Math.min(1, Math.hypot(p.x, p.y, p.z) / Math.max(1, part.len));
    colour.push(c, c, c);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new Float32BufferAttribute(colour, 3));
  g.computeVertexNormals();
  return g;
}

/** A swept rod (Part "sweep"): its triangles from lib/scene/sweep.ts, plan mm about the part's `at`,
 *  into three metres — plan (x, y, z-up) → three (x, z, y) as a frond's are — smooth-shaded, its uv
 *  u round the section and v along the rod. */
function sweepGeometry(part: Extract<Part, { shape: "sweep" }>): BufferGeometry {
  const mesh = sweepTriangles(part);
  const pos: number[] = [];
  for (let i = 0; i < mesh.positions.length; i += 3) pos.push(m(mesh.positions[i]), m(mesh.positions[i + 2]), m(mesh.positions[i + 1]));
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(mesh.uv.map(m), 2));
  g.setIndex(mesh.indices);
  g.computeVertexNormals();
  return g;
}

/** A crown's leaf cards (Part "leaves"): one quad per card in metres, about the part's own `at` —
 *  upright, tipped back `pitchDeg` about its own x, turned `yawDeg` on the plan — its UVs one cell of
 *  the 2×2 leaf atlas (scene-materials.ts leafCardTexture), its NORMAL pointing away from the
 *  crown's `centre` and a little up whichever way the card faces, so a crown of flat cards is lit
 *  as one round mass, and its colour the card's `shade`, a touch darker at its foot. */
function leavesGeometry(part: Extract<Part, { shape: "leaves" }>): BufferGeometry {
  const pos: number[] = [];
  const nrm: number[] = [];
  const uv: number[] = [];
  const colour: number[] = [];
  const corners: [number, number][] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, -1],
    [1, 1],
    [-1, 1],
  ];
  for (const c of part.cards) {
    const half = c.size / 2;
    const p = rad(c.pitchDeg);
    const y0 = rad(c.yawDeg);
    const u0 = (c.tile % 2) * 0.5;
    const v0 = (Math.floor(c.tile / 2) % 2) * 0.5;
    let nx = c.x - part.centre.x;
    let ny = c.y - part.centre.y;
    let nz = c.z - part.centre.z;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz = nz / len + 0.25;
    const nl2 = Math.hypot(nx, ny, nz) || 1;
    for (const [u, v] of corners) {
      // Plan frame: a card's width along x, its height along z, then tipped and turned.
      const lx = u * half;
      const lz = v * half;
      const ly = lz * Math.sin(p);
      const lzz = lz * Math.cos(p);
      const x = c.x + lx * Math.cos(y0) - ly * Math.sin(y0);
      const y = c.y + lx * Math.sin(y0) + ly * Math.cos(y0);
      const z = c.z + lzz;
      pos.push(m(x), m(z), m(y));
      nrm.push(nx / nl2, nz / nl2, ny / nl2);
      uv.push(u0 + 0.25 * (u + 1), v0 + 0.25 * (v + 1));
      const k = c.shade * (v < 0 ? 0.86 : 1);
      colour.push(k, k, k);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new Float32BufferAttribute(nrm, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new Float32BufferAttribute(colour, 3));
  return g;
}

/** A flower head (Part "bloom"): its petals from lib/scene/flowers.ts bloomMesh, plan mm (x, y, z
 *  up) into three metres (x, z-up → y, y → z), indexed so each petal is smooth-shaded, shaded by its
 *  vertex colours (the petal material is two-sided — a petal is seen from both faces). */
function bloomGeometry(part: Extract<Part, { shape: "bloom" }>): BufferGeometry {
  const mesh = bloomMesh(part.form, part.r, part.seed, { petals: part.petals, disc: part.disc, plant: part.plant, bendDeg: part.bendDeg, leanDeg: part.leanDeg });
  const pos = new Float32Array(mesh.positions.length);
  const uv = new Float32Array((mesh.positions.length / 3) * 2);
  for (let i = 0; i < mesh.positions.length; i += 3) {
    pos[i] = m(mesh.positions[i]);
    pos[i + 1] = m(mesh.positions[i + 2]);
    pos[i + 2] = m(mesh.positions[i + 1]);
    uv[(i / 3) * 2] = pos[i];
    uv[(i / 3) * 2 + 1] = pos[i + 2];
  }
  // A head that wears a picture of its flower says where each vertex lies in it.
  if (mesh.uvs) uv.set(mesh.uvs);
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new Float32BufferAttribute(mesh.colours, 3));
  g.setIndex(mesh.indices);
  g.computeVertexNormals();
  // A mophead is lit as the round thing it is: each sepal by its own face alone, it was a ball of torn paper.
  if (part.plant === "hydrangea" && part.form === "plant-head") {
    const nrm = g.getAttribute("normal");
    for (let i = 0; i < nrm.count; i++) {
      const [x, y, z] = [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]];
      const l = Math.hypot(x, y, z) || 1;
      // Seen from behind, a sepal's own normal is turned over by the two-sided material; here it must not be.
      const s = nrm.getX(i) * x + nrm.getY(i) * y + nrm.getZ(i) * z < 0 ? -1 : 1;
      const v = new Vector3(s * nrm.getX(i) + x / l, s * nrm.getY(i) + y / l, s * nrm.getZ(i) + z / l).normalize();
      nrm.setXYZ(i, v.x, v.y, v.z);
    }
  }
  return g;
}

/** The tilt (see the rule at the top): a turn about the part's own x axis through its base
 *  centre, which is the origin the part was built about. three's rotateX is the right-handed
 *  turn, so +tilt carries the top (0, h, 0) to (0, h·cos, h·sin): toward +z, plan +y. */
function tilted(g: BufferGeometry, tiltDeg: number | undefined): BufferGeometry {
  if (tiltDeg) g.rotateX(rad(tiltDeg));
  return g;
}

/** A turned tube's groove sharper than this is an edge, not a curve. */
const TURNED_GROOVE = rad(22);

/** A 3D swept tube along `part.points` (plan mm, z up) using Rotation-Minimizing Frames so planar
 *  S-curves and hoops never kink or twist. Supports per-point radius tapering and optional end caps. */
function tubeGeometry(part: Extract<Part, { shape: "tube" }>): BufferGeometry {
  if (part.points.length < 2) return new BufferGeometry();
  const closed = !!part.closed;
  const smooth = part.smooth !== false;
  const radialSegs = Math.max(4, Math.round(part.radialSegments ?? 10));
  const rawPts = part.points.map((p) => new Vector3(m(p.x), m(p.z), m(p.y)));
  const nRaw = rawPts.length;
  const rawRadii = part.radii && part.radii.length === nRaw ? part.radii.map(m) : null;
  const defaultR = Math.max(0.0005, m(part.r));

  // Sample curve points and radii.
  let pts: Vector3[];
  let radii: number[];
  if (smooth && nRaw >= 3) {
    const curve = new CatmullRomCurve3(rawPts, closed, "centripetal", 0.5);
    const segs = Math.max(nRaw * 3, Math.round(part.tubularSegments ?? nRaw * 6));
    pts = [];
    radii = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      pts.push(curve.getPoint(closed && i === segs ? 0 : t));
      if (rawRadii) {
        const f = t * (closed ? nRaw : nRaw - 1);
        const i0 = Math.floor(f) % nRaw;
        const i1 = (i0 + 1) % nRaw;
        const fracT = f - Math.floor(f);
        radii.push(Math.max(0.0003, rawRadii[i0] + (rawRadii[i1] - rawRadii[i0]) * fracT));
      } else {
        radii.push(defaultR);
      }
    }
  } else {
    pts = closed ? [...rawPts, rawPts[0].clone()] : rawPts;
    radii = rawRadii ? (closed ? [...rawRadii, rawRadii[0]] : rawRadii) : pts.map(() => defaultR);
  }

  const count = pts.length;
  if (count < 2) return new BufferGeometry();

  // Compute tangents.
  const tangents: Vector3[] = [];
  for (let i = 0; i < count; i++) {
    const t = new Vector3();
    if (i === 0) t.subVectors(pts[1], pts[0]);
    else if (i === count - 1) t.subVectors(pts[count - 1], pts[count - 2]);
    else t.subVectors(pts[i + 1], pts[i - 1]);
    if (t.lengthSq() < 1e-12) t.set(0, 1, 0);
    else t.normalize();
    tangents.push(t);
  }
  if (closed && count > 2) {
    const avg = new Vector3().addVectors(tangents[0], tangents[count - 1]);
    if (avg.lengthSq() > 1e-12) {
      avg.normalize();
      tangents[0].copy(avg);
      tangents[count - 1].copy(avg);
    }
  }

  // Rotation-Minimizing Frames (parallel transport).
  const normals: Vector3[] = [];
  const binormals: Vector3[] = [];
  const t0 = tangents[0];
  const ref = Math.abs(t0.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
  const n0 = new Vector3().crossVectors(t0, ref).normalize();
  const b0 = new Vector3().crossVectors(t0, n0).normalize();
  normals.push(n0);
  binormals.push(b0);
  for (let i = 1; i < count; i++) {
    const prevT = tangents[i - 1];
    const currT = tangents[i];
    const axis = new Vector3().crossVectors(prevT, currT);
    const n = normals[i - 1].clone();
    if (axis.lengthSq() > 1e-12) {
      axis.normalize();
      const angle = Math.acos(Math.max(-1, Math.min(1, prevT.dot(currT))));
      n.applyAxisAngle(axis, angle);
    }
    // Re-orthogonalize against currT.
    n.addScaledVector(currT, -n.dot(currT));
    if (n.lengthSq() < 1e-12) n.copy(normals[i - 1]);
    else n.normalize();
    normals.push(n);
    binormals.push(new Vector3().crossVectors(currT, n).normalize());
  }

  // For closed loops, distribute any closure twist smoothly around the loop.
  if (closed && count > 2) {
    const nStart = normals[0];
    const nEnd = normals[count - 1];
    const cosA = Math.max(-1, Math.min(1, nStart.dot(nEnd)));
    let twist = Math.acos(cosA);
    if (binormals[0].dot(nEnd) < 0) twist = -twist;
    if (Math.abs(twist) > 1e-4) {
      for (let i = 1; i < count; i++) {
        const a = -twist * (i / (count - 1));
        normals[i].applyAxisAngle(tangents[i], a).normalize();
        binormals[i].crossVectors(tangents[i], normals[i]).normalize();
      }
    }
  }

  // Cumulative arc length for metre UVs.
  const arcLen = [m(part.startMm ?? 0)];
  for (let i = 1; i < count; i++) arcLen.push(arcLen[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const rMax = Math.max(...radii);

  // How the surface leans between one station and the next, and at each: a rounded swell is shaded as one
  // curve, but the bottom of a groove (a ring's foot, the cut between two beads) is an EDGE. Averaged
  // there, as three's own normals are, a turned ring melted into its rod (TURNED_GROOVE_DEG).
  const lean = pts.map((p, i) => (i + 1 < count ? Math.atan2(radii[i + 1] - radii[i], Math.max(1e-7, p.distanceTo(pts[i + 1]))) : 0));
  const area = pts.map((p, i) => (i + 1 < count ? p.distanceTo(pts[i + 1]) * (radii[i] + radii[i + 1]) + 1e-12 : 0));
  const leansAt = (i: number): number[] => {
    const before = i > 0 ? i - 1 : closed ? count - 2 : -1;
    const after = i < count - 1 ? i : closed ? 0 : -1;
    if (before < 0) return [lean[after]];
    if (after < 0) return [lean[before]];
    if (lean[after] - lean[before] > TURNED_GROOVE) return [lean[before], lean[after]];
    return [(lean[before] * area[before] + lean[after] * area[after]) / (area[before] + area[after])];
  };

  const positions: number[] = [];
  const shading: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const ringStride = radialSegs + 1;
  /** Each station's ring as the stretch before it and the stretch after it use it (one, but at a groove). */
  const rings: { into: number; out: number }[] = [];

  for (let i = 0; i < count; i++) {
    const p = pts[i];
    const r = radii[i];
    const n = normals[i];
    const b = binormals[i];
    const t = tangents[i];
    const first = positions.length / 3;
    const leans = leansAt(i);
    for (const a of leans) {
      const [ca, sa] = [Math.cos(a), Math.sin(a)];
      for (let j = 0; j <= radialSegs; j++) {
        const phi = (j / radialSegs) * Math.PI * 2;
        const c = Math.cos(phi);
        const s = Math.sin(phi);
        const [ox, oy, oz] = [c * n.x + s * b.x, c * n.y + s * b.y, c * n.z + s * b.z];
        positions.push(p.x + r * ox, p.y + r * oy, p.z + r * oz);
        shading.push(ox * ca - t.x * sa, oy * ca - t.y * sa, oz * ca - t.z * sa);
        uvs.push((j / radialSegs) * 2 * Math.PI * rMax, arcLen[i]);
      }
    }
    rings.push({ into: first, out: first + (leans.length - 1) * ringStride });
  }
  for (let i = 0; i < count - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = rings[i].out + j;
      const b = rings[i + 1].into + j;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }

  // Flat end caps on open tubes, each facing out along the tube (turned in, a cut rod was seen into), on
  // points of their own: shared with the side, a cut end was shaded round.
  if (!closed) {
    for (const [i, way] of [[0, -1], [count - 1, 1]] as const) {
      const ring = rings[i].into;
      const t = tangents[i];
      const centre = positions.length / 3;
      positions.push(pts[i].x, pts[i].y, pts[i].z);
      uvs.push(0, arcLen[i]);
      for (let j = 0; j < radialSegs; j++) {
        positions.push(positions[(ring + j) * 3], positions[(ring + j) * 3 + 1], positions[(ring + j) * 3 + 2]);
        uvs.push(uvs[(ring + j) * 2], uvs[(ring + j) * 2 + 1]);
      }
      for (let j = 0; j <= radialSegs; j++) shading.push(t.x * way, t.y * way, t.z * way);
      for (let j = 0; j < radialSegs; j++) {
        const [q, k] = [centre + 1 + j, centre + 1 + ((j + 1) % radialSegs)];
        if (way < 0) indices.push(centre, k, q);
        else indices.push(centre, q, k);
      }
    }
  }

  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  g.setAttribute("normal", new Float32BufferAttribute(shading, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  return g;
}

/** One part, in metres, about its own base — before its `at`/`rotDeg` is applied. */
export function partGeometry(part: Part): BufferGeometry {
  switch (part.shape) {
    case "box":
      return tilted(bevelFor(part.bevelMm, part.h, Math.min(part.w, part.d)) > 0 ? bevelledBox(part.w, part.d, part.h, part.bevelMm!) : boxGeometry(part.w, part.d, part.h), part.tiltDeg);
    case "cylinder":
      return tilted(cylinderGeometry(part.rTop, part.rBottom, part.h, part.segments ?? DEFAULT_RADIAL), part.tiltDeg);
    case "sphere":
      return sphereGeometry(part.r, part.segments ?? DEFAULT_SPHERE);
    case "blob":
      return blobGeometry(part.r, part.seed, part.lumps ?? 4, part.rough ?? 0.2, part.squash ?? 1, part.detail ?? 3, part.flatUv);
    case "frond":
      return frondGeometry(part);
    case "sweep":
      return sweepGeometry(part);
    case "leaves":
      return leavesGeometry(part);
    case "bloom":
      return tilted(bloomGeometry(part), part.tiltDeg);
    case "extrude":
      return extrudeGeometry(part.outline, part.h, part.holes, part.bevel, part.bevelMm);
    case "lathe": {
      let g = part.relief ? reliefLathe(part.profile, part.segments ?? DEFAULT_RADIAL, part.relief) : latheGeometry(part.profile, part.segments ?? DEFAULT_RADIAL, ((part.phiStartDeg ?? 0) * Math.PI) / 180);
      if (part.faceted && !part.relief) {
        const flat = g.toNonIndexed();
        g.dispose();
        flat.computeVertexNormals();
        g = flat;
      }
      // The plan's y is three's z.
      if (part.scaleY && part.scaleY !== 1) g.scale(1, 1, part.scaleY);
      return g;
    }
    case "drape":
      return drapeGeometry(part.outline, part.h, part.foldPitchMm ?? 230, part.foldDepthMm ?? 20, part.flareMm ?? 40, part.foot, part.roundMm);
    case "torus":
      // Built about its centre, so the lean turns it about its own middle.
      return tilted(torusGeometry(part.r, part.tube, part.segments ?? DEFAULT_TORUS_TUBULAR), part.tiltDeg);
    case "plane":
      return planeGeometry(part.outline, part.side ?? "up", part.holes);
    case "ribbon":
      if (part.hung && part.path.length > 1) {
        const cloth = hangingCloth(part.path, part.h, part.hung);
        return clothGeometry(cloth.rows, cloth);
      }
      return ribbonGeometry(part.path, part.h, part.pleatMm, part.amplitudeMm, part.scallop);
    case "sheet":
      if (part.shade && !part.closed) return clothGeometry(part.rows, part.shade);
      return part.closed ? skinGeometry(part.rows, part.facing === "front" ? "front" : undefined, part.laid, part.only) : sheetGeometry(part.rows, part.facing === "own", part.laid);
    case "panel":
      return panelGeometry(part);
    case "tube":
      return tubeGeometry(part);
  }
}

// --- bodies ---------------------------------------------------------------------------------------

const scratchM = new Matrix4();
const scratchP = new Vector3();
const scratchQ = new Quaternion();
const ONE = new Vector3(1, 1, 1);

/** The part's place in its body: translate to `at` (base centre; a sphere's centre), turn `rotDeg`. */
function partMatrix(at: Vec3, rotDeg: number | undefined): Matrix4 {
  const [x, y, z] = toWorld(at);
  scratchP.set(x, y, z);
  scratchQ.setFromAxisAngle(UP, worldRotationY(rotDeg ?? 0));
  return scratchM.compose(scratchP, scratchQ, ONE);
}

function rotDegOf(part: Part): number | undefined {
  return "rotDeg" in part ? part.rotDeg : undefined;
}

/** Merge, with every piece made non-indexed first — ExtrudeGeometry is non-indexed and the
 *  parametric shapes are indexed, and mergeGeometries refuses a mix. The pieces are left for the
 *  caller to dispose. */
/** Every merge of pieces WITH vertices that came back empty — three's mergeGeometries refuses pieces
 *  whose attributes differ (a colour, a uv set, normals) and returns null, and the body vanished
 *  without a word (Sami 224, fix cycle 2 R1). Counted so a sweep can fail on one
 *  (scripts/scene-geometry-sweep.check.ts) and warned of in development. */
export const mergeFailures: { count: number; last: string | null } = { count: 0, last: null };

function mergeNonIndexed(pieces: BufferGeometry[]): BufferGeometry {
  const flat = pieces.map((g) => (g.index ? g.toNonIndexed() : g));
  const live = flat.filter((g) => (g.getAttribute("position")?.count ?? 0) > 0);
  let out: BufferGeometry;
  if (live.length === 0) out = new BufferGeometry();
  else if (live.length === 1) out = live[0].clone();
  else {
    const merged = mergeGeometries(live, false);
    if (!merged) {
      mergeFailures.count++;
      mergeFailures.last = live.map((g) => Object.keys(g.attributes).sort().join("+")).join(" | ");
      if (process.env.NODE_ENV !== "production") console.warn(`scene-geometry: ${live.length} pieces did not merge (attributes ${mergeFailures.last}) - the body is drawn empty`);
    }
    out = merged ?? new BufferGeometry();
  }
  out.clearGroups();
  for (let i = 0; i < flat.length; i++) if (flat[i] !== pieces[i]) flat[i].dispose();
  return out;
}

/** A white vertex colour on a geometry that has none. */
function withColour(g: BufferGeometry): void {
  if (g.getAttribute("color")) return;
  const n = g.getAttribute("position")?.count ?? 0;
  g.setAttribute("color", new Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
}

/** A contact shadow's UVs as fractions of its own plane, so its falloff is one copy over it (the
 *  falloff is round: which way v runs does not show). */
function normaliseUv(g: BufferGeometry): void {
  g.computeBoundingBox();
  const box = g.boundingBox;
  if (!box) return;
  const w = Math.max(1e-6, box.max.x - box.min.x);
  const d = Math.max(1e-6, box.max.z - box.min.z);
  const pos = g.getAttribute("position");
  const uv = g.getAttribute("uv");
  if (!pos || !uv) return;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) - box.min.x) / w, (pos.getZ(i) - box.min.z) / d);
  uv.needsUpdate = true;
}

/** A STRETCHED picture laid from above over a group's pieces: one copy over the box round them — or,
 *  given a `frame` (MaterialRef.imageFrameMm, a print's), over that box about the body's origin — as
 *  the plan lays it (components/surface-fill.tsx ImageFill): the picture's TOP toward plan −y, its
 *  left toward −x. A texture's v runs UP the picture (flipY) and plan +y is world +z, so v = 1 is the
 *  box's −z edge. Laid with v along +z, a rug's own picture, a table's top, a cloth's, a shape's own
 *  read as their mirror in 3D (EVE-180; the print was turned the right way in #101). A side face
 *  (a rug's edge) takes the row its top edge has. */
function stretchedUv(pieces: readonly BufferGeometry[], frame?: { w: number; d: number }): void {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  if (frame) {
    minX = -frame.w / 2 / MM_PER_M;
    maxX = frame.w / 2 / MM_PER_M;
    minZ = -frame.d / 2 / MM_PER_M;
    maxZ = frame.d / 2 / MM_PER_M;
  } else {
    for (const g of pieces) {
      g.computeBoundingBox();
      const b = g.boundingBox;
      if (!b || b.isEmpty()) continue;
      minX = Math.min(minX, b.min.x);
      maxX = Math.max(maxX, b.max.x);
      minZ = Math.min(minZ, b.min.z);
      maxZ = Math.max(maxZ, b.max.z);
    }
    if (!(maxX >= minX && maxZ >= minZ)) return;
  }
  const w = Math.max(1e-6, maxX - minX);
  const d = Math.max(1e-6, maxZ - minZ);
  for (const g of pieces) {
    const pos = g.getAttribute("position");
    const uv = g.getAttribute("uv");
    if (!pos || !uv) continue;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) - minX) / w, (maxZ - pos.getZ(i)) / d);
    uv.needsUpdate = true;
  }
}

/** A FRONT panel's stretched picture: one copy over its own FACE, read from its front (plan +y, three
 *  +z), as a tiled picture already lies on it — panelGeometry's faces keep the face's own x across and
 *  its height up in metres (`walkOutline`'s (x, −y); a bent panel's from before it is bent), taken
 *  here to 0..1 over the face's box: its top v = 1, its left (−x) u = 0. Laid from above
 *  (`stretchedUv`), a panel's whole face was ONE row of the picture drawn down it (EVE-180). Its
 *  edges take what the same map gives them; seen from behind, the picture is its mirror, as a tile's.
 *  The box is the CURVES' (`sampledBounds`), not the corners': a bowed side or a face turned by
 *  faceTurnDeg bulges past its vertices, and there v ran past 1 and the repeating texture drew a strip
 *  of the picture's far edge (PR #124's review). Its 16 steps a curve hold every point the extrude's
 *  `CURVE_SEGMENTS` 8 take, and a bent face is cut from those same samples. */
function panelFaceUv(g: BufferGeometry, part: Extract<Part, { shape: "panel" }>): void {
  const { minX, maxX, minY, maxY } = sampledBounds(part.face);
  const uv = g.getAttribute("uv");
  if (!uv || !(maxX > minX && maxY > minY)) return;
  // The face's y is −up: its top is minY, at uv.y = −m(minY).
  const u0 = m(minX);
  const v0 = -m(maxY);
  const w = m(maxX - minX);
  const h = m(maxY - minY);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - u0) / w, (uv.getY(i) - v0) / h);
  uv.needsUpdate = true;
}

const isStretched = (ref: MaterialRef) => ref.image?.fit === "stretch";

/** A MIRRORED body's picture laid flipped across (MaterialRef.pictureFlipped, lib/scene/collect.ts
 *  readRight; EVE-184): the instance's mirror turns it back, so the picture reads as it was printed
 *  while the shape stays mirrored. A mirror reverses every face's handedness, so u alone runs the
 *  other way on all of them — a top seen from above, a panel's face seen from its front, an edge:
 *  1 − u for a picture stretched once over 0..1, −u for one tiled in metres. Out of scope (their
 *  pictures are not read across): a cylinder's caps, a patterned torus, a tiled part turned in its body. */
function flipPictureUv(pieces: readonly BufferGeometry[], stretched: boolean): void {
  for (const g of pieces) {
    const uv = g.getAttribute("uv");
    if (!uv) continue;
    for (let i = 0; i < uv.count; i++) uv.setX(i, stretched ? 1 - uv.getX(i) : -uv.getX(i));
    uv.needsUpdate = true;
  }
}

/** A triangle (or a cap) is level when its corners are this close in height, metres. */
const LEVEL_EPS_M = 1e-6;

/** Every vertex in `vertices` laid flat where it lies in the item's frame: u = x (side to side),
 *  v = z (the plan's +y, front to back), metres. */
function planar(pos: BufferGeometry["attributes"][string], uv: BufferGeometry["attributes"][string], vertices: Iterable<number>): void {
  for (const k of vertices) uv.setXY(k, pos.getX(k), pos.getZ(k));
  uv.needsUpdate = true;
}

/** A box's, an extrude's or a lathe's LEVEL triangles — its top and bottom, a lathe's flat rings —
 *  laid flat (`planar`). Non-indexed out (a lathe's rim vertex is shared by its side and its flat
 *  top, so it is split first — the body merges non-indexed anyway); the geometry handed in is
 *  disposed when a new one is made. */
function levelTrianglesPlanar(g: BufferGeometry): BufferGeometry {
  let flat = g;
  if (g.index) {
    flat = g.toNonIndexed();
    g.dispose();
  }
  const pos = flat.getAttribute("position");
  const uv = flat.getAttribute("uv");
  if (!pos || !uv) return flat;
  const level: number[] = [];
  for (let i = 0; i + 2 < pos.count; i += 3) {
    const y = pos.getY(i);
    if (Math.abs(pos.getY(i + 1) - y) <= LEVEL_EPS_M && Math.abs(pos.getY(i + 2) - y) <= LEVEL_EPS_M) level.push(i, i + 1, i + 2);
  }
  planar(pos, uv, level);
  return flat;
}

/** A cylinder's CAPS laid flat (`planar`) when they lie level — by their role, three's cap groups
 *  (materialIndex 1 and 2), never by height: a lying rod's side has level facets too (an odd count
 *  round it puts one flat on top), and those keep v along the rod. A tilted cylinder's caps are its
 *  ends and keep their own. The cap vertices are its own, so the geometry stays indexed. */
function capsPlanar(g: BufferGeometry): BufferGeometry {
  const pos = g.getAttribute("position");
  const uv = g.getAttribute("uv");
  const index = g.index;
  if (!pos || !uv || !index) return g;
  for (const group of g.groups) {
    if (group.materialIndex !== 1 && group.materialIndex !== 2) continue;
    const cap = new Set<number>();
    for (let i = group.start; i < group.start + group.count; i++) cap.add(index.getX(i));
    const ys = [...cap].map((k) => pos.getY(k));
    if (ys.length && Math.max(...ys) - Math.min(...ys) <= LEVEL_EPS_M) planar(pos, uv, cap);
  }
  return g;
}

/**
 * THE PATTERN DIRECTION RULE in the UVs (lib/scene/pattern.ts patternAngle: a texture's stripes are
 * lines along v, `along` unturned) — for a part drawn in a PATTERNED surface only, the part already
 * placed in its body (the item's frame). Every other surface — wood, marble, a photo, a plain colour —
 * keeps the UVs it always had, to the digit (the geometry cache tells the two apart: its key holds the
 * material, pattern and all).
 *   - A horizontal face — a box's or an extrude's top and bottom, a cylinder's level caps, a lathe's
 *     flat rings — is laid flat: v front to back, u side to side. So a cap reads straight lines, not
 *     rings; a part turned on the plan keeps its top's stripes front to back of the item; two parts'
 *     tops carry one continuous stripe.
 *   - A torus is a rod bent into a ring: u and v swapped, so v runs round the ring (its length), as a
 *     lying rod's v runs along the rod.
 *   - Everything else keeps its own: v up a standing side, v along a lying rod, u across.
 */
function patternFrame(g: BufferGeometry, shape: Part["shape"]): BufferGeometry {
  switch (shape) {
    case "box":
    case "extrude":
    case "lathe":
      return levelTrianglesPlanar(g);
    case "cylinder":
      return capsPlanar(g);
    case "torus":
      scaleUv(g, (_i, u, v) => [v, u]);
      return g;
    default:
      return g;
  }
}

/**
 * A chair's solid TIMBER ("timber", lib/scene/types.ts SceneTexture) runs its grain along each flat
 * part's LONG side (Kiss fix cycle 3, round 8). The plain UVs keep v up every standing side, so a
 * seat's rim — an extrude's walls, 40 mm high — read the 900 mm grain as stripes straight up the
 * edge, and a lying box rail's sides the same. Each flat triangle of a box or an extrude takes, in
 * the part's own frame before it is placed (so a tilted or turned part keeps its grain), the part's
 * longest extent that lies in its face as v — up a post, along a rail, along a seat's front rim — and the face's other in-plane axis as u, both in metres as `planar` is.
 * A cylinder or a lathe lays its level faces flat; a DISC of one (lower than it is wide: a round
 * seat, its rim 34 mm high) runs v round its rim, a tall one keeps v up its side. A torus is
 * swapped as a pattern's is: v round the ring. Sweeps already run v along the rod. A SHEET (a
 * moulded band: an oval back's frame, a crest rail) runs v along its path and u across its profile,
 * where its plain UVs are a view from above — straight stripes across an upright oval (round 8's
 * reviewers). A level face of a box or an extrude runs front to back, as the supplier's seats
 * do laid flat off their photographs (2027-01-02), unless the part is clearly wider than deep (a bench). Only timber comes here: every other surface
 * keeps its UVs.
 */
function timberFrame(g: BufferGeometry, part: Part): BufferGeometry {
  const shape = part.shape;
  if (part.shape === "sheet") return sheetAlongUv(g, part.rows);
  if (shape === "torus") {
    scaleUv(g, (_i, u, v) => [v, u]);
    return g;
  }
  const turned = shape === "lathe" || shape === "cylinder";
  if (shape !== "box" && shape !== "extrude" && !turned) return g;
  let flat = g;
  if (g.index) {
    flat = g.toNonIndexed();
    g.dispose();
  }
  const pos = flat.getAttribute("position");
  const uv = flat.getAttribute("uv");
  if (!pos || !uv) return flat;
  flat.computeBoundingBox();
  const box = flat.boundingBox!;
  const ext = [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z];
  if (turned) {
    // A turned part's grain runs along its length: a tall one (a leg, a post) keeps v up its side;
    // a DISC (lower than it is wide, a round seat) runs v round its rim. Its level faces lie flat.
    const disc = ext[1] < Math.max(ext[0], ext[2]);
    const level: number[] = [];
    for (let i = 0; i + 2 < pos.count; i += 3) {
      const y = pos.getY(i);
      if (Math.abs(pos.getY(i + 1) - y) <= LEVEL_EPS_M && Math.abs(pos.getY(i + 2) - y) <= LEVEL_EPS_M) level.push(i, i + 1, i + 2);
      else if (disc) for (let k = i; k < i + 3; k++) uv.setXY(k, uv.getY(k), uv.getX(k));
    }
    planar(pos, uv, level);
    return flat;
  }
  const axes = [0, 1, 2].sort((p, q) => ext[q] - ext[p]);
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const n = new Vector3();
  const along = new Vector3();
  const across = new Vector3();
  for (let i = 0; i + 2 < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    n.subVectors(c, b).cross(along.subVectors(a, b));
    if (n.lengthSq() === 0) continue;
    n.normalize();
    // The longest of the part's own axes that lies in this face (not along its normal).
    const level = Math.abs(n.y) >= 0.9;
    const axis = level ? (ext[0] > ext[2] * 1.33 ? 0 : 2) : (axes.find((k) => Math.abs(n.getComponent(k)) < 0.9) ?? axes[0]);
    along.set(0, 0, 0).setComponent(axis, 1);
    along.addScaledVector(n, -along.dot(n)).normalize();
    across.crossVectors(n, along);
    for (let k = i; k < i + 3; k++) {
      a.fromBufferAttribute(pos, k);
      uv.setXY(k, a.dot(across), a.dot(along));
    }
  }
  uv.needsUpdate = true;
  return flat;
}

/** A sheet laid out ON itself: v the distance along its middle row (the path), u the distance down
 *  its first column (the profile), in metres; both faces alike (sheetGeometry's vertex order). Its
 *  plain UVs are a view from above, which smears a texture up an upright sheet. Timber wears it
 *  (`timberFrame`), and so does cane (`bodyGeometry`, round 10: Sami's RIVA shade, a curved sheet
 *  of Viennese cane, read as vertical streaks). */
function sheetAlongUv(g: BufferGeometry, rows: Vec3[][]): BufferGeometry {
  const uv = g.getAttribute("uv");
  const R = rows.length;
  const C = R ? rows[0].length : 0;
  if (!uv || R < 2 || C < 2 || (uv.count !== 2 * R * C && uv.count !== R * C)) return g;
  const dist = (p: Vec3, q: Vec3) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) / MM_PER_M;
  const mid = rows[Math.floor(R / 2)];
  const along = [0];
  for (let i = 1; i < C; i++) along.push(along[i - 1] + dist(mid[i - 1], mid[i]));
  // Across it, by its middle: a bar's first and last columns are its closed ends, no width at all.
  const half = Math.floor(C / 2);
  const across = [0];
  for (let j = 1; j < R; j++) across.push(across[j - 1] + dist(rows[j - 1][half], rows[j][half]));
  for (let face = 0; face < uv.count / (R * C); face++)
    for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) uv.setXY(face * R * C + j * C + i, across[j], along[i]);
  uv.needsUpdate = true;
  return g;
}

/** Every part placed in the body's frame and merged per effective material (a part's own, else the
 *  body's) — and, for a `keepPieces` body, per named part too. The caller owns the geometries. */
export function bodyGeometry(body: BodyNode): Built[] {
  const groups = new Map<string, { material: MaterialRef; piece?: PartKey; pieces: BufferGeometry[]; fromAbove: BufferGeometry[] }>();
  for (const part of body.parts) {
    const material = part.material ?? body.material;
    const piece = body.keepPieces ? part.piece : undefined;
    const key = JSON.stringify(material) + (piece === undefined ? "" : `|${piece}`);
    let group = groups.get(key);
    if (!group) {
      group = { material, piece, pieces: [], fromAbove: [] };
      groups.set(key, group);
    }
    let g = partGeometry(part);
    // A stretched picture lies on a front panel's FACE (`panelFaceUv`), on every other piece from
    // above over the group (`stretchedUv`, below).
    const onFace = part.shape === "panel" && isStretched(material);
    if (onFace) panelFaceUv(g, part);
    if (material.texture === "timber" && !material.pattern) g = timberFrame(g, part);
    g.applyMatrix4(partMatrix(part.at, rotDegOf(part)));
    if (material.pattern) g = part.shape === "sheet" && !part.closed && (material.pattern.kind === "cane" || material.pattern.kind === "cord") ? (part.facing === "own" || part.laid ? g : sheetAlongUv(g, part.rows)) : patternFrame(g, part.shape);
    group.pieces.push(g);
    if (!onFace) group.fromAbove.push(g);
  }
  const out: Built[] = [];
  for (const { material, piece, pieces, fromAbove } of groups.values()) {
    if (isStretched(material)) stretchedUv(fromAbove, material.imageFrameMm);
    if (material.pictureFlipped) flipPictureUv(pieces, isStretched(material));
    // Foliage and petals are vertex-shaded (a blob's hollows, a frond's stem, a petal's heart): every
    // piece of either carries a colour, white where its shape has none (a hedge's core box, a bed's
    // heads) — a merge of pieces with and without one would drop them all. The same holds for ANY
    // group where one piece brings a colour (a feather drum: a lathe and its blobs in one cloth —
    // Sami 224's shade vanished, fix cycle 2 R1): white is what a material that ignores it never reads.
    if (material.kind === "foliage" || material.kind === "petal" || material.shaded || pieces.some((p) => p.getAttribute("color"))) for (const p of pieces) withColour(p);
    const geometry = mergeNonIndexed(pieces);
    for (const p of pieces) p.dispose();
    // A contact shadow's falloff is stretched once over its plane, as a stretched picture is.
    if (material.kind === "contact" && !isStretched(material)) normaliseUv(geometry);
    geometry.computeBoundingSphere();
    out.push(piece === undefined ? { geometry, material } : { geometry, material, piece });
  }
  return out;
}

// --- the cache ------------------------------------------------------------------------------------

/** A cheap fingerprint of what the geometry depends on — every number in every part and the
 *  materials that decide the grouping — so a rebuilt scene reuses the geometry of a body that did
 *  not change and rebuilds only what did. Two independent 32-bit folds plus the count. */
export function geometrySignature(body: BodyNode): string {
  let a = 0x811c9dc5 | 0;
  let b = 0x1b873593 | 0;
  let n = 0;
  const num = (v: number) => {
    const x = Math.round(v * 4) | 0;
    a = Math.imul(a ^ x, 16777619);
    b = (Math.imul(b, 31) + x) | 0;
    n++;
  };
  const str = (s: string) => {
    for (let i = 0; i < s.length; i++) num(s.charCodeAt(i));
  };
  const pt = (p: Point) => {
    num(p.x);
    num(p.y);
  };
  const v3 = (v: Vec3) => {
    num(v.x);
    num(v.y);
    num(v.z);
  };
  const outline = (o: BuiltOutline) => {
    num(o.outline.length);
    for (const p of o.outline) pt(p);
    if (o.edgeCurves) {
      for (const c of o.edgeCurves) {
        if (c) {
          pt(c.c1);
          pt(c.c2);
        } else num(-1);
      }
    }
  };
  str(JSON.stringify(body.material));
  if (body.keepPieces) str("keep");
  for (const p of body.parts) {
    if (body.keepPieces) str(p.piece ?? "");
    str(p.shape);
    v3(p.at);
    if (p.material) str(JSON.stringify(p.material));
    switch (p.shape) {
      case "box":
        num(p.w);
        num(p.d);
        num(p.h);
        num(p.rotDeg ?? 0);
        num(p.tiltDeg ?? 0);
        num(p.bevelMm ?? 0);
        break;
      case "cylinder":
        num(p.rTop);
        num(p.rBottom);
        num(p.h);
        num(p.segments ?? 0);
        num(p.rotDeg ?? 0);
        num(p.tiltDeg ?? 0);
        break;
      case "sphere":
        num(p.r);
        num(p.segments ?? 0);
        break;
      case "blob":
        num(p.r);
        num(p.seed);
        num(p.lumps ?? 0);
        num((p.rough ?? 0) * 1000);
        num((p.squash ?? 1) * 1000);
        num(p.detail ?? 0);
        num(p.flatUv ? 1 : 0);
        break;
      case "frond":
        num(p.len);
        num(p.w);
        num(p.rotDeg ?? 0);
        num(p.liftDeg ?? 0);
        num(p.droopDeg ?? 0);
        num(p.leaflets ?? 0);
        num(p.foldDeg ?? 0);
        break;
      case "sweep":
        num(p.r[0]);
        num(p.r[1]);
        str(p.section);
        num(p.segments ?? 0);
        num(p.path.length);
        for (const q of p.path) v3(q);
        break;
      case "torus":
        num(p.r);
        num(p.tube);
        num(p.segments ?? 0);
        num(p.rotDeg ?? 0);
        num(p.tiltDeg ?? 0);
        break;
      case "bloom":
        str(p.form);
        num(p.r);
        num(p.seed);
        num(p.petals ?? 0);
        str(p.disc ?? "");
        if (p.plant) str(p.plant);
        if (p.bendDeg) num(p.bendDeg);
        // Marked, so a lean never reads as a bend.
        if (p.leanDeg) str(`lean${p.leanDeg}`);
        if (p.tiltDeg || p.rotDeg) str(`set${p.tiltDeg ?? 0},${p.rotDeg ?? 0}`);
        break;
      case "leaves":
        v3(p.centre);
        num(p.cards.length);
        for (const c of p.cards) {
          num(c.x);
          num(c.y);
          num(c.z);
          num(c.size);
          num(c.yawDeg);
          num(c.pitchDeg);
          num(c.tile);
          num(c.shade * 1000);
        }
        break;
      case "extrude":
        num(p.h);
        num(p.rotDeg ?? 0);
        num(p.bevelMm ?? 0);
        outline(p.outline);
        num(p.holes?.length ?? 0);
        for (const h of p.holes ?? []) outline(h);
        // Only when set, so every part without one keys as it always did.
        if (p.bevel) {
          str("bevel");
          num(p.bevel.mm * 1000);
          num(p.bevel.segments);
        }
        break;
      case "lathe":
        num(p.segments ?? 0);
        num((p.scaleY ?? 1) * 1000);
        str(p.relief ? `${p.relief.kind ?? ""}:${p.relief.count}:${p.relief.depthMm}:${p.relief.rim ?? ""}:${p.relief.rimCount ?? 0}:${p.relief.rimDepthMm ?? 0}${p.relief.zMin !== undefined || p.relief.zMax !== undefined ? `:${p.relief.zMin ?? ""}:${p.relief.zMax ?? ""}` : ""}${p.relief.whole ? `:w${p.relief.whole.z0}:${p.relief.whole.height}:${p.relief.whole.rMax}` : ""}` : "");
        num(p.phiStartDeg ?? 0);
        str(p.faceted ? "f" : "");
        for (const q of p.profile) {
          num(q.r);
          num(q.z);
        }
        break;
      case "plane":
        str(p.side ?? "up");
        num(p.rotDeg ?? 0);
        outline(p.outline);
        num(p.holes?.length ?? 0);
        for (const h of p.holes ?? []) outline(h);
        break;
      case "ribbon":
        num(p.h);
        num(p.pleatMm ?? 0);
        num(p.amplitudeMm ?? 0);
        for (const q of p.path) pt(q);
        // Real cloth, in its folds.
        if (p.hung) str(`hung:${p.hung.style ?? ""}:${p.hung.side ?? ""}`);
        // Only when cut in waves, so every straight ribbon keys as it always did.
        if (p.scallop) {
          str("scallop");
          num(p.scallop.count);
          num(p.scallop.depthMm);
          num(p.scallop.level ? 1 : 0);
        }
        break;
      case "drape":
        num(p.h);
        num(p.foldPitchMm ?? 0);
        num(p.foldDepthMm ?? 0);
        num(p.flareMm ?? 0);
        num(p.outline.length);
        for (const q of p.outline) pt(q);
        // Only when set, so every straight fall keys as it always did.
        if (p.roundMm) num(-1000 - p.roundMm);
        if (p.foot?.length) {
          num(p.foot.length);
          for (const q of p.foot) pt(q);
        }
        break;
      case "sheet":
        if (p.closed) num(1);
        if (p.shade) num(-2);
        num(p.rows.length);
        for (const row of p.rows) {
          num(row.length);
          for (const q of row) v3(q);
        }
        for (const row of p.laid ?? []) for (const q of row) pt(q);
        for (const row of p.only ?? []) for (const on of row) num(on ? 1 : 0);
        break;
      case "panel":
        num(p.widthMm);
        num(p.faceHeightMm);
        num(p.thicknessMm);
        num(p.bendDeg * 1000);
        num(p.rotDeg ?? 0);
        num(p.face.length);
        for (const o of p.face) outline(o);
        // Only when set, so every panel without them keys as it always did.
        if (p.holes?.length) {
          str("holes");
          num(p.holes.length);
          for (const h of p.holes) outline(h);
        }
        if (p.bevel) {
          str("bevel");
          num(p.bevel.mm * 1000);
          num(p.bevel.segments);
        }
        if (p.boxUv) str("boxUv");
        break;
      case "tube":
        num(p.r);
        num(p.radialSegments ?? 0);
        num(p.tubularSegments ?? 0);
        num(p.closed ? 1 : 0);
        num(p.smooth === false ? 0 : 1);
        num(p.startMm ?? 0);
        num(p.rotDeg ?? 0);
        num(p.points.length);
        for (const q of p.points) v3(q);
        if (p.radii) for (const rr of p.radii) num(rr);
        break;
    }
  }
  return `${n}:${(a >>> 0).toString(36)}:${(b >>> 0).toString(36)}`;
}

/** The far stand-in for a body: one box over the bounding box of everything it is made of, in the
 *  body's own frame (a chair past 40 m is its box — the shape still reads as a chair's size at
 *  that distance, and six hundred of them are one instanced draw of twelve triangles). */
export function proxyGeometry(built: Built[]): BufferGeometry {
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (const b of built) {
    b.geometry.computeBoundingBox();
    const box = b.geometry.boundingBox;
    if (!box || box.isEmpty()) continue;
    minX = Math.min(minX, box.min.x);
    minY = Math.min(minY, box.min.y);
    minZ = Math.min(minZ, box.min.z);
    maxX = Math.max(maxX, box.max.x);
    maxY = Math.max(maxY, box.max.y);
    maxZ = Math.max(maxZ, box.max.z);
  }
  if (!Number.isFinite(minX) || !Number.isFinite(maxX)) return new BufferGeometry();
  const g = new BoxGeometry(Math.max(1e-3, maxX - minX), Math.max(1e-3, maxY - minY), Math.max(1e-3, maxZ - minZ));
  g.translate((minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2);
  g.computeBoundingSphere();
  return g;
}

/** Positions closer than this (metres) are one corner to `outlineGeometry`. */
const OUTLINE_WELD_M = 1e-5;

/** The shell a picked part's outline is pushed out from (./scene-nodes.tsx PieceOutline): the part's
 *  triangles, a NEW geometry (the part's own is never touched), each corner's normal the average of
 *  every face meeting at that point weighted by the face's ANGLE there — smooth across hard edges, so
 *  the shell closes round a pad's end seen edge-on. The angle weighting is the point: drei pushes each
 *  corner a few screen pixels along its normal as projected, and a plain average (three's
 *  toCreasedNormals) counts faces, so a corner that earcut made the apex of a fan — the bottom of a
 *  round back, a seat's front, twenty slivers reaching up to an opening — got the flat face's own
 *  normal, nearly at the camera, its push then set by the camera's tilt and not by the outline. A
 *  sliver whose other corners went outward folded over to face away, and the back-face shell drew it
 *  ON the face, at the face's own depth: a dotted accent line from the opening to the edge. Weighted
 *  by angle, a corner's normal does not depend on how its face was cut into triangles. */
export function outlineGeometry(geometry: BufferGeometry): BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const src = flat.getAttribute("position");
  const out = new BufferGeometry();
  if (!src || src.count < 3) {
    if (flat !== geometry) flat.dispose();
    return out;
  }
  const n = src.count - (src.count % 3);
  const position = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    position[i * 3] = src.getX(i);
    position[i * 3 + 1] = src.getY(i);
    position[i * 3 + 2] = src.getZ(i);
  }
  if (flat !== geometry) flat.dispose();
  // One slot per welded point, its weighted normal summed there.
  const slotOf = new Map<string, number>();
  const slots = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(position[i * 3] / OUTLINE_WELD_M)},${Math.round(position[i * 3 + 1] / OUTLINE_WELD_M)},${Math.round(position[i * 3 + 2] / OUTLINE_WELD_M)}`;
    let s = slotOf.get(k);
    if (s === undefined) {
      s = slotOf.size;
      slotOf.set(k, s);
    }
    slots[i] = s;
  }
  const sums = new Float64Array(slotOf.size * 3);
  const p = [new Vector3(), new Vector3(), new Vector3()];
  const face = new Vector3();
  const e1 = new Vector3();
  const e2 = new Vector3();
  for (let t = 0; t < n; t += 3) {
    for (let j = 0; j < 3; j++) p[j].fromArray(position, (t + j) * 3);
    face.subVectors(p[2], p[1]).cross(e1.subVectors(p[0], p[1]));
    if (face.lengthSq() === 0) continue; // no area, no direction
    face.normalize();
    for (let j = 0; j < 3; j++) {
      const angle = e1.subVectors(p[(j + 1) % 3], p[j]).angleTo(e2.subVectors(p[(j + 2) % 3], p[j]));
      const s = slots[t + j] * 3;
      sums[s] += face.x * angle;
      sums[s + 1] += face.y * angle;
      sums[s + 2] += face.z * angle;
    }
  }
  const normal = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const s = slots[i] * 3;
    const len = Math.hypot(sums[s], sums[s + 1], sums[s + 2]);
    if (len > 0) {
      normal[i * 3] = sums[s] / len;
      normal[i * 3 + 1] = sums[s + 1] / len;
      normal[i * 3 + 2] = sums[s + 2] / len;
    } else normal[i * 3 + 1] = 1; // a point on no face with area: pushed nowhere in particular
  }
  out.setAttribute("position", new Float32BufferAttribute(position, 3));
  out.setAttribute("normal", new Float32BufferAttribute(normal, 3));
  out.computeBoundingSphere();
  return out;
}

interface CacheEntry {
  signature: string;
  built: Built[];
  /** Built on first ask, by `proxy()`; disposed with the entry. */
  proxy?: BufferGeometry;
}

function disposeEntry(entry: CacheEntry): void {
  for (const b of entry.built) b.geometry.dispose();
  entry.proxy?.dispose();
}

/** Built geometries by body id, kept across rebuilds while the body's signature holds. One per
 *  mounted viewer: `sweep` drops the bodies a new scene no longer has, `dispose` everything. */
export class GeometryCache {
  private entries = new Map<string, CacheEntry>();

  private entry(body: BodyNode): CacheEntry {
    const signature = geometrySignature(body);
    const hit = this.entries.get(body.id);
    if (hit && hit.signature === signature) return hit;
    if (hit) disposeEntry(hit);
    const entry: CacheEntry = { signature, built: bodyGeometry(body) };
    this.entries.set(body.id, entry);
    return entry;
  }

  get(body: BodyNode): Built[] {
    return this.entry(body).built;
  }

  /** The body's far box (proxyGeometry), kept beside its geometry under the same signature. */
  proxy(body: BodyNode): BufferGeometry {
    const entry = this.entry(body);
    entry.proxy ??= proxyGeometry(entry.built);
    return entry.proxy;
  }

  sweep(live: ReadonlySet<string>): void {
    for (const [id, entry] of this.entries) {
      if (live.has(id)) continue;
      disposeEntry(entry);
      this.entries.delete(id);
    }
  }

  dispose(): void {
    for (const entry of this.entries.values()) disposeEntry(entry);
    this.entries.clear();
  }
}

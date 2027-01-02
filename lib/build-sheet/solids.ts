// THE ITEM AS SOLIDS — the manufacturing sheet reads the SAME 3D build the client sees (2026-12-05,
// Ravid: "the rectangles are not valid… should look like an IKEA product PDF with the actual products
// and sizes"; spec docs/superpowers/specs/2026-12-05-build-sheet-real-drawing-design.md).
//
// A chair, a table, a lamp is built by its category's RECIPE in the room (lib/scene/items.ts…): its row
// has no drawn shapes, so the element model alone saw one block. `itemScene` already knows every leg,
// ring and seat in millimetres; here each primitive of the item's bodies becomes a SOLID in the item's
// frame (plan x right, plan y toward the front, z up — the room's own), carried as:
//   · hulls — convex point clouds; a view projects each and takes its hull (a box, a cylinder, a slice
//     of a torus or a lathe, a ball), so a ring seen face-on stays a ring;
//   · faces — flat polygons projected as they are (an extrusion's top, bottom and sides);
//   · rims — edge loops drawn thin where their face looks at the viewer (a seat's top circle).
// The transforms are scene-geometry's (components/scene/scene-geometry.ts): a part leans `tiltDeg` about
// its own x axis (top toward its +y), turns `rotDeg` on the plan, stands at `at`; an instance mirrors,
// scales across, leans, turns and moves the same way.
//
// PURE. Run: npm run check:build-sheet
import type { PartKey } from "@/lib/catalog/part-registry";
import { panelPoint } from "@/lib/element/front";
import { flattenEdge } from "@/lib/studio/footprint";
import type { BuiltOutline } from "@/lib/studio/footprint";
import type { Point } from "@/lib/studio/hall";
import { barStock } from "@/lib/scene/bar-line";
import type { BodyNode, MaterialRef, Part, Scene, Transform } from "@/lib/scene/types";

export interface V3 {
  x: number;
  y: number;
  z: number;
}

export interface Rim {
  pts: V3[];
  /** The face's outward normal (world) — the rim is drawn only where it looks at the viewer. */
  normal: V3;
  open?: boolean;
}

export interface Solid {
  /** The part of its item the recipe named (a chair's "seat"), absent for a drawn shape's body. */
  piece?: PartKey;
  /** The primitive as the recipe built it, in its own frame — what a part card measures. */
  part: Part;
  material: MaterialRef;
  hulls: V3[][];
  faces: V3[][];
  rims: Rim[];
  /** Flowers, leaves, cloth — drawn faint, counted, never dimensioned. */
  organic: boolean;
  /** Its world box. */
  box: { min: V3; max: V3 };
}

/** Bodies that are the room, not the item — and the contact shadow under it (lib/scene/contact.ts),
 *  which is light, not a part to make. */
const ROOM = new Set(["ground", "floor", "wall", "door", "window", "ceiling", "contact"]);
const ORGANIC = new Set(["blob", "bloom", "frond", "leaves", "drape", "ribbon", "sheet"]);
const RING = 28;

const rad = (d: number) => (d * Math.PI) / 180;
const v = (x: number, y: number, z: number): V3 => ({ x, y, z });

/** A lean about the x axis through the origin: the top goes toward +y. */
const lean = (p: V3, deg: number | undefined): V3 => {
  if (!deg) return p;
  const t = rad(deg);
  return v(p.x, p.y * Math.cos(t) + p.z * Math.sin(t), -p.y * Math.sin(t) + p.z * Math.cos(t));
};
/** A turn on the plan (the plan's own rotate: y is down the screen). */
const turn = (p: V3, deg: number | undefined): V3 => {
  if (!deg) return p;
  const t = rad(deg);
  return v(p.x * Math.cos(t) - p.y * Math.sin(t), p.x * Math.sin(t) + p.y * Math.cos(t), p.z);
};
const add = (a: V3, b: V3): V3 => v(a.x + b.x, a.y + b.y, a.z + b.z);

/** A circle of `r` (× `sy` along y) at height z. */
const circle = (r: number, z: number, n = RING, sy = 1): V3[] => Array.from({ length: n }, (_, i) => v(r * Math.cos((2 * Math.PI * i) / n), sy * r * Math.sin((2 * Math.PI * i) / n), z));

/** A closed outline with its bezier sides sampled, in its own frame. */
export function flatOutline(o: { outline: Point[]; edgeCurves?: BuiltOutline["edgeCurves"] }): Point[] {
  const pts = o.outline;
  if (pts.length < 2) return pts.slice();
  return pts.flatMap((a, i) => flattenEdge(a, pts[(i + 1) % pts.length], o.edgeCurves?.[i] ?? null).slice(0, -1));
}

/** A prism of `loop` from z0 to z1: its top and bottom and a quad per side. */
function prism(loop: Point[], z0: number, z1: number): { faces: V3[][]; rims: Rim[] } {
  const bottom = loop.map((p) => v(p.x, p.y, z0));
  const top = loop.map((p) => v(p.x, p.y, z1));
  const faces: V3[][] = [bottom, top];
  for (let i = 0; i < loop.length; i++) {
    const j = (i + 1) % loop.length;
    faces.push([bottom[i], bottom[j], top[j], top[i]]);
  }
  return { faces, rims: [{ pts: top, normal: v(0, 0, 1) }, { pts: bottom, normal: v(0, 0, -1) }] };
}

interface Local {
  hulls: V3[][];
  faces: V3[][];
  rims: Rim[];
}

/** One part about its own base (a sphere's, a torus's, a blob's: its centre), before its lean and turn. */
function localOf(part: Part): Local {
  const out: Local = { hulls: [], faces: [], rims: [] };
  switch (part.shape) {
    case "box": {
      const { w, d, h } = part;
      const xs = [-w / 2, w / 2];
      const ys = [-d / 2, d / 2];
      const c = (i: number, j: number, z: number) => v(xs[i], ys[j], z);
      out.hulls.push([0, h].flatMap((z) => [c(0, 0, z), c(1, 0, z), c(1, 1, z), c(0, 1, z)]));
      const quad = (pts: V3[], n: V3) => out.rims.push({ pts, normal: n });
      quad([c(0, 0, h), c(1, 0, h), c(1, 1, h), c(0, 1, h)], v(0, 0, 1));
      quad([c(0, 0, 0), c(1, 0, 0), c(1, 1, 0), c(0, 1, 0)], v(0, 0, -1));
      quad([c(0, 1, 0), c(1, 1, 0), c(1, 1, h), c(0, 1, h)], v(0, 1, 0));
      quad([c(0, 0, 0), c(1, 0, 0), c(1, 0, h), c(0, 0, h)], v(0, -1, 0));
      quad([c(1, 0, 0), c(1, 1, 0), c(1, 1, h), c(1, 0, h)], v(1, 0, 0));
      quad([c(0, 0, 0), c(0, 1, 0), c(0, 1, h), c(0, 0, h)], v(-1, 0, 0));
      return out;
    }
    case "cylinder": {
      const bottom = circle(part.rBottom, 0);
      const top = circle(part.rTop, part.h);
      out.hulls.push([...bottom, ...top]);
      if (part.rTop > 0.5) out.rims.push({ pts: top, normal: v(0, 0, 1) });
      if (part.rBottom > 0.5) out.rims.push({ pts: bottom, normal: v(0, 0, -1) });
      return out;
    }
    case "sphere": {
      const pts: V3[] = [];
      for (let k = 1; k < 8; k++) {
        const a = (Math.PI * k) / 8;
        pts.push(...circle(part.r * Math.sin(a), -part.r * Math.cos(a), 20));
      }
      pts.push(v(0, 0, part.r), v(0, 0, -part.r));
      out.hulls.push(pts);
      return out;
    }
    case "torus": {
      // A tube swept round a circle: a hull per slice, so the hole shows face-on.
      const n = 40;
      const section = (a: number): V3[] => {
        const c = v(part.r * Math.cos(a), part.r * Math.sin(a), 0);
        const u = v(Math.cos(a), Math.sin(a), 0);
        return Array.from({ length: 12 }, (_, k) => {
          const f = (2 * Math.PI * k) / 12;
          return v(c.x + part.tube * Math.cos(f) * u.x, c.y + part.tube * Math.cos(f) * u.y, part.tube * Math.sin(f));
        });
      };
      for (let i = 0; i < n; i++) out.hulls.push([...section((2 * Math.PI * i) / n), ...section((2 * Math.PI * (i + 1)) / n)]);
      return out;
    }
    case "lathe": {
      const sy = part.scaleY ?? 1;
      const prof = part.profile;
      for (let i = 0; i + 1 < prof.length; i++) out.hulls.push([...circle(Math.max(0, prof[i].r), prof[i].z, RING, sy), ...circle(Math.max(0, prof[i + 1].r), prof[i + 1].z, RING, sy)]);
      const last = prof[prof.length - 1];
      const first = prof[0];
      if (last && last.r > 0.5) out.rims.push({ pts: circle(last.r, last.z, RING, sy), normal: v(0, 0, 1) });
      if (first && first.r > 0.5) out.rims.push({ pts: circle(first.r, first.z, RING, sy), normal: v(0, 0, -1) });
      return out;
    }
    case "extrude": {
      const loop = flatOutline(part.outline);
      const pr = prism(loop, 0, part.h);
      out.faces.push(...pr.faces);
      out.rims.push(...pr.rims);
      for (const h of part.holes ?? []) {
        const hl = flatOutline(h);
        out.rims.push({ pts: hl.map((p) => v(p.x, p.y, part.h)), normal: v(0, 0, 1) }, { pts: hl.map((p) => v(p.x, p.y, 0)), normal: v(0, 0, -1) });
      }
      return out;
    }
    case "plane": {
      const loop = flatOutline(part.outline).map((p) => v(p.x, p.y, 0));
      out.faces.push(loop);
      out.rims.push({ pts: loop, normal: v(0, 0, part.side === "down" ? -1 : 1) });
      return out;
    }
    case "panel": {
      const t = Math.max(1, part.thicknessMm);
      for (const o of part.face) {
        const loop = flatOutline(o);
        const at = (p: Point, w: number) => {
          const q = panelPoint(p.x, w, part.widthMm, t, part.bendDeg);
          return v(q.x, q.y, part.faceHeightMm / 2 - p.y);
        };
        const front = loop.map((p) => at(p, t / 2));
        const back = loop.map((p) => at(p, -t / 2));
        out.faces.push(front, back);
        for (let i = 0; i < loop.length; i++) {
          const j = (i + 1) % loop.length;
          out.faces.push([front[i], front[j], back[j], back[i]]);
        }
        out.rims.push({ pts: front, normal: v(0, 1, 0) }, { pts: back, normal: v(0, -1, 0) });
      }
      // A flat panel's openings (a ladder back's slots, a medallion's cane): each one's front and back rim,
      // as the extrude's — the sheet draws the holes the room cuts (a bent panel builds none).
      if (!part.bendDeg)
        for (const h of part.holes ?? []) {
          const hl = flatOutline(h);
          const at = (p: Point, w: number) => {
            const q = panelPoint(p.x, w, part.widthMm, t, 0);
            return v(q.x, q.y, part.faceHeightMm / 2 - p.y);
          };
          out.rims.push({ pts: hl.map((p) => at(p, t / 2)), normal: v(0, 1, 0) }, { pts: hl.map((p) => at(p, -t / 2)), normal: v(0, -1, 0) });
        }
      return out;
    }
    case "ribbon": {
      for (let i = 0; i + 1 < part.path.length; i++) {
        const a = part.path[i];
        const b = part.path[i + 1];
        out.faces.push([v(a.x, a.y, 0), v(b.x, b.y, 0), v(b.x, b.y, part.h), v(a.x, a.y, part.h)]);
      }
      return out;
    }
    case "drape": {
      const flare = part.flareMm ?? 0;
      const c = part.outline.reduce((s, p) => ({ x: s.x + p.x / part.outline.length, y: s.y + p.y / part.outline.length }), { x: 0, y: 0 });
      // A tapered skirt (lib/scene/cloth.ts) stands on its own floor line.
      const foot = part.foot?.length ? part.foot.map((p) => v(p.x, p.y, 0)) : part.outline.map((p) => {
        const dx = p.x - c.x;
        const dy = p.y - c.y;
        const l = Math.hypot(dx, dy) || 1;
        return v(p.x + (dx / l) * flare, p.y + (dy / l) * flare, 0);
      });
      out.hulls.push([...part.outline.map((p) => v(p.x, p.y, part.h)), ...foot]);
      return out;
    }
    case "blob":
    case "bloom": {
      const sq = part.shape === "blob" ? (part.squash ?? 1) : 0.55;
      const pts: V3[] = [];
      for (let k = 1; k < 6; k++) {
        const a = (Math.PI * k) / 6;
        pts.push(...circle(part.r * Math.sin(a), -part.r * Math.cos(a) * sq, 12));
      }
      out.hulls.push(pts);
      return out;
    }
    case "frond": {
      const lift = rad(part.liftDeg ?? 0);
      const tip = v(0, part.len * Math.cos(lift), part.len * Math.sin(lift));
      const mid = v(0, tip.y / 2, tip.z / 2);
      out.hulls.push([v(0, 0, 0), v(-part.w / 2, mid.y, mid.z), v(part.w / 2, mid.y, mid.z), tip]);
      return out;
    }
    case "sweep": {
      // A rod bent along its line: a hull per segment (its radius running from r[0] at the start to r[1]
      // at the end by the length gone), so a bend shows as the chain it is — a small ball round each BEND,
      // and the rod's two ENDS closed flat across the line as the room closes them (lib/scene/sweep.ts),
      // never a ball: a leg's foot ends ON the floor, not r under it (plan 2026-12-16 part shapes 7, the
      // legs' sheet and part-fit). The section (square, flat, rope) is not drawn apart: the sheet
      // dimensions the line.
      const path = part.path;
      const gone = [0];
      for (let i = 1; i < path.length; i++) gone.push(gone[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y, path[i].z - path[i - 1].z));
      const total = gone[gone.length - 1] || 1;
      const ball = (c: V3, r: number): V3[] => {
        const pts: V3[] = [v(c.x, c.y, c.z + r), v(c.x, c.y, c.z - r)];
        for (let k = 1; k < 4; k++) {
          const a = (Math.PI * k) / 4;
          pts.push(...circle(r * Math.sin(a), -r * Math.cos(a), 12).map((q) => v(c.x + q.x, c.y + q.y, c.z + q.z)));
        }
        return pts;
      };
      const rAt = (i: number) => Math.max(0, part.r[0] + (part.r[1] - part.r[0]) * (gone[i] / total));
      for (let i = 0; i + 1 < path.length; i++) {
        const a = path[i];
        const b = path[i + 1];
        const d = v(b.x - a.x, b.y - a.y, b.z - a.z);
        // A bend's ball covers the mitre where two segments meet; an end is the flat disc alone.
        const at = (p: V3, j: number, bend: boolean) => [...disc(p, d, rAt(j)), ...(bend ? ball(p, rAt(j)) : [])];
        out.hulls.push([...at(a, i, i > 0), ...at(b, i + 1, i + 2 < path.length)]);
      }
      return out;
    }
    case "leaves": {
      for (const c of part.cards) {
        const h = c.size / 2;
        out.hulls.push([v(c.x - h, c.y, c.z - h), v(c.x + h, c.y, c.z - h), v(c.x + h, c.y, c.z + h), v(c.x - h, c.y, c.z + h)]);
      }
      return out;
    }
    case "sheet": {
      const rows = part.rows;
      for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < rows[i].length; j++) out.faces.push([rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]]);
      return out;
    }
    case "tube": {
      const pts = part.points;
      const r = part.r;
      const step = (i: number) => {
        const p = pts[i];
        const ri = part.radii?.[i] ?? r;
        // An end is cut flat across the rod, as a sweep's: a leg stands ON the floor, not r under it.
        const to = i === 0 ? pts[1] : i === pts.length - 1 ? pts[i - 1] : null;
        if (to && !part.closed) return disc(p, v(to.x - p.x, to.y - p.y, to.z - p.z), ri);
        return [
          v(p.x - ri, p.y, p.z),
          v(p.x + ri, p.y, p.z),
          v(p.x, p.y - ri, p.z),
          v(p.x, p.y + ri, p.z),
          v(p.x, p.y, p.z - ri),
          v(p.x, p.y, p.z + ri),
        ];
      };
      for (let i = 0; i + 1 < pts.length; i++) out.hulls.push([...step(i), ...step(i + 1)]);
      if (part.closed && pts.length > 2) out.hulls.push([...step(pts.length - 1), ...step(0)]);
      return out;
    }
  }
}

/** A ring of radius r round `c`, square to direction `d` — a flat end. */
function disc(c: V3, d: V3, r: number): V3[] {
  const l = Math.hypot(d.x, d.y, d.z) || 1;
  const n = v(d.x / l, d.y / l, d.z / l);
  const a = Math.abs(n.z) < 0.9 ? v(0, 0, 1) : v(1, 0, 0);
  const u0 = v(a.y * n.z - a.z * n.y, a.z * n.x - a.x * n.z, a.x * n.y - a.y * n.x);
  const ul = Math.hypot(u0.x, u0.y, u0.z) || 1;
  const u = v(u0.x / ul, u0.y / ul, u0.z / ul);
  const w = v(n.y * u.z - n.z * u.y, n.z * u.x - n.x * u.z, n.x * u.y - n.y * u.x);
  return Array.from({ length: RING }, (_, k) => {
    const t = (2 * Math.PI * k) / RING;
    return v(c.x + r * (Math.cos(t) * u.x + Math.sin(t) * w.x), c.y + r * (Math.cos(t) * u.y + Math.sin(t) * w.y), c.z + r * (Math.cos(t) * u.z + Math.sin(t) * w.z));
  });
}

/** A part's point in its body: leaned, turned, at its place. */
export function partPoint(part: Part, p: V3): V3 {
  const tilt = "tiltDeg" in part ? part.tiltDeg : undefined;
  const rot = "rotDeg" in part ? part.rotDeg : undefined;
  return add(turn(lean(p, tilt), rot), part.at);
}
/** A body's point where its instance stands. */
export function instancePoint(t: Transform, p: V3): V3 {
  const s = t.scale ?? 1;
  const q = v((t.mirrored ? -1 : 1) * s * p.x, s * p.y, p.z);
  return add(turn(lean(q, t.tiltDeg), t.rotationDeg), t.at);
}
const partNormal = (part: Part, n: V3): V3 => turn(lean(n, "tiltDeg" in part ? part.tiltDeg : undefined), "rotDeg" in part ? part.rotDeg : undefined);
const instanceNormal = (t: Transform, n: V3): V3 => turn(lean(v(t.mirrored ? -n.x : n.x, n.y, n.z), t.tiltDeg), t.rotationDeg);

/** The box round points — null for none. */
function boxAround(all: readonly V3[]): { min: V3; max: V3 } | null {
  if (!all.length) return null;
  const min = v(Infinity, Infinity, Infinity);
  const max = v(-Infinity, -Infinity, -Infinity);
  for (const p of all) {
    min.x = Math.min(min.x, p.x);
    min.y = Math.min(min.y, p.y);
    min.z = Math.min(min.z, p.z);
    max.x = Math.max(max.x, p.x);
    max.y = Math.max(max.y, p.y);
    max.z = Math.max(max.z, p.z);
  }
  return { min, max };
}

/** One primitive's points (its hulls and faces as the sheet samples them) in its body's own frame —
 *  leaned, turned, at its place. What the shell pass (lib/scene/shell-copies.ts) reads a shell built of
 *  pieces off: its outer edge at each height. */
export function partSamples(part: Part): V3[] {
  const local = localOf(part);
  return [...local.hulls.flat(), ...local.faces.flat()].map((p) => partPoint(part, p));
}

/** One primitive's box in its body's own frame — leaned, turned, at its place: a solid's `box` before
 *  any instance moves it (the cut pass, lib/scene/cut-forms.ts, reads a part's envelope off it). Null for
 *  a primitive with no points. */
export function partBox(part: Part): { min: V3; max: V3 } | null {
  const local = localOf(part);
  return boxAround([...local.hulls.flat(), ...local.faces.flat()].map((p) => partPoint(part, p)));
}

/** The bodies of the item in an item scene: drawn, near, not the room. */
export function itemBodies(scene: Scene): BodyNode[] {
  return scene.nodes.filter((n): n is BodyNode => n.kind === "body" && n.instances.length > 0 && !ROOM.has(n.tag.type) && n.lod?.tier !== "far");
}

/** Every primitive of the item's bodies, one solid per instance, in the item's frame. */
export function solidsOf(scene: Scene): Solid[] {
  const out: Solid[] = [];
  for (const body of itemBodies(scene)) {
    for (const inst of body.instances) {
      for (const part of body.parts) {
        const local = localOf(part);
        const w = (p: V3) => instancePoint(inst, partPoint(part, p));
        const hulls = local.hulls.map((h) => h.map(w));
        const faces = local.faces.map((f) => f.map(w));
        const rims = local.rims.map((r) => ({ ...r, pts: r.pts.map(w), normal: instanceNormal(inst, partNormal(part, r.normal)) }));
        const box = boxAround([...hulls.flat(), ...faces.flat()]);
        if (!box) continue;
        out.push({ ...(part.piece !== undefined ? { piece: part.piece } : {}), part, material: part.material ?? body.material, hulls, faces, rims, organic: ORGANIC.has(part.shape) && !(part.shape === "sheet" && barStock(part)), box });
      }
    }
  }
  return out;
}

/** The solids moved so the item stands on z 0 and is centred on its plan box. */
export function grounded(solids: Solid[]): Solid[] {
  if (!solids.length) return solids;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity;
  for (const s of solids) {
    minX = Math.min(minX, s.box.min.x);
    maxX = Math.max(maxX, s.box.max.x);
    minY = Math.min(minY, s.box.min.y);
    maxY = Math.max(maxY, s.box.max.y);
    minZ = Math.min(minZ, s.box.min.z);
  }
  const d = v(-(minX + maxX) / 2, -(minY + maxY) / 2, -minZ);
  const m = (p: V3) => add(p, d);
  return solids.map((s) => ({
    ...s,
    hulls: s.hulls.map((h) => h.map(m)),
    faces: s.faces.map((f) => f.map(m)),
    rims: s.rims.map((r) => ({ ...r, pts: r.pts.map(m) })),
    box: { min: m(s.box.min), max: m(s.box.max) },
  }));
}

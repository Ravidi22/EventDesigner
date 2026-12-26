// The pencil plan: the hall drawn as thin lines that draw themselves on (spec docs/superpowers/specs/
// 2026-12-11-landing-dive-design.md §2), then crossfade into the film's first frame. Its lines must sit
// ON that frame, so it is not the placement-map sheet (fills, chairs, labels cannot draw on as pencil)
// but its own stroke-only drawing from the showcase's geometry — walls, columns, doors, the bare
// tables, and the four fixed pieces frame 0 shows (dance floor, aisle runner, chuppah and rug, bar).
//
// ONE SVG per film set, in the screen's own coordinates (see ./dive-path.ts's header):
//   wide — viewBox = planFrame("wide").viewBox: plan mm, no rotation.
//   tall — the plan turned by `rotate(-90)` about the plan frame's centre, (x, y) → (y, −x): the viewBox is
//          that plan rectangle turned (its width and height swapped, the same centre), so a 1080×1920
//          viewport shows the hall upright, the chuppah at the top.
// `preserveAspectRatio="xMidYMid slice"` — the same crop the renderer's frame has, so a page that stretches
// the SVG over the film's box (`object-fit: cover`) lands every line on its frame.
//
// A bare table is drawn at its top: frame 0 is a perspective view, and a point at height z over plan
// point p shows where the floor point c + (p − c) · E / (E − z) would (dive-path.ts's header), so a
// table's top is a circle of radius r · E / (E − z) about its projected centre. The walls, columns, doors
// and floor pieces stand at (or within a few mm of) the floor and are drawn there; the bar at its top.
//
// Every shape is stroke-only (`fill="none"`, `currentColor`), `pathLength="1"` so one dash length draws
// any of them on, `vector-effect="non-scaling-stroke"`, and carries `data-order` — the order the page
// draws them in: 0 walls, 1 columns and doors, 2 tables, 3 dance floor, aisle, chuppah, rug and bar.
// No text. Pure: a function of its argument.
import type { Placement } from "@/lib/design-document/types";
import { nodeMap, wallPoints } from "@/lib/venues/structure";
import { TABLE_TOP_MM, planEyeMm, planFrame, type FilmSet } from "./dive-path";
import { SHOWCASE_BOUNDS, SHOWCASE_DOC, SHOWCASE_PRODUCTS, SHOWCASE_STRUCTURE } from "./event";

export type PencilOrder = 0 | 1 | 2 | 3;

const rad = (deg: number) => (deg * Math.PI) / 180;
/** A coordinate as the file writes it: a tenth of a millimetre. */
const n = (v: number) => String(Math.round(v * 10) / 10);

interface Pt {
  x: number;
  y: number;
}

/** What the SVG for `set` is made of: the view over the plan, and the projection onto the floor. */
function viewOf(set: FilmSet) {
  const { viewBox, rotateDeg } = planFrame(set);
  const [x, y, w, h] = viewBox;
  const c: Pt = { x: x + w / 2, y: y + h / 2 };
  const eye = planEyeMm(set);
  /** Where a point at height `z` over plan point `p` shows on the floor plane. */
  const lift = (p: Pt, z: number): Pt => {
    const k = eye / (eye - z);
    return { x: c.x + (p.x - c.x) * k, y: c.y + (p.y - c.y) * k };
  };
  /** The viewBox the SVG carries: the plan rectangle, turned with the plan when the set is rolled. */
  const box: [number, number, number, number] = rotateDeg === -90 ? [c.x - h / 2, c.y - w / 2, h, w] : viewBox;
  return { c, eye, lift, box, rotateDeg };
}

/** Where plan point `p` lands in the SVG's own coordinates — the plan itself, or turned by rotate(-90)
 *  about the plan frame's centre. What the check uses to prove a corner lands where frame 0 shows it. */
export function pencilPoint(set: FilmSet, p: Pt): Pt {
  const { c, rotateDeg } = viewOf(set);
  return rotateDeg === -90 ? { x: c.x + (p.y - c.y), y: c.y - (p.x - c.x) } : p;
}

interface Shape {
  order: PencilOrder;
  /** A `<path d>` or `<circle cx cy r>` body. */
  el: string;
}

const path = (order: PencilOrder, d: string): Shape => ({ order, el: `<path d="${d}"` });
const circle = (order: PencilOrder, c: Pt, r: number): Shape => ({ order, el: `<circle cx="${n(c.x)}" cy="${n(c.y)}" r="${n(r)}"` });
const poly = (pts: Pt[], close: boolean) => `M${pts.map((p) => `${n(p.x)} ${n(p.y)}`).join(" L")}${close ? " Z" : ""}`;

function productOf(variantId: string) {
  return SHOWCASE_PRODUCTS.find((p) => p.id === variantId || p.variants.some((v) => v.id === variantId));
}

/** A fixed placement's rectangle: its own size, or its product's. */
function boxOf(id: string): { at: Pt; w: number; d: number; z: number } {
  const p: Placement | undefined = SHOWCASE_DOC.placements.find((q) => q.id === id);
  if (!p) throw new Error(`pencil: no placement ${id}`);
  const prod = productOf(p.variantId);
  const w = p.sizeMm?.widthMm ?? prod?.dimensions.widthMm;
  const d = p.sizeMm?.depthMm ?? prod?.dimensions.depthMm;
  if (w === undefined || d === undefined) throw new Error(`pencil: ${id} has no size`);
  return { at: p.position, w, d, z: prod?.dimensions.heightMm ?? 0 };
}

function rectAt(at: Pt, w: number, d: number, rotationDeg: number, z: number, lift: (p: Pt, z: number) => Pt): Pt[] {
  const cos = Math.cos(rad(rotationDeg)),
    sin = Math.sin(rad(rotationDeg));
  return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([sx, sy]) => {
    const lx = (sx * w) / 2,
      ly = (sy * d) / 2;
    return lift({ x: at.x + lx * cos - ly * sin, y: at.y + lx * sin + ly * cos }, z);
  });
}

/** A door's leaves in plan mm: each a leaf line from its hinge into the room and the arc it sweeps. */
function doorLeaves(a: Pt, b: Pt, centreMm: number, widthMm: number, double: boolean, inward: Pt): string[] {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
  const at = (s: number): Pt => ({ x: a.x + u.x * s, y: a.y + u.y * s });
  const s0 = centreMm - widthMm / 2,
    s1 = centreMm + widthMm / 2;
  // A leaf: hinge H, closed along the wall toward `dir` (±u), open straight into the room.
  const leaf = (hinge: Pt, dir: number, l: number) => {
    const open = { x: hinge.x + inward.x * l, y: hinge.y + inward.y * l };
    const shut = { x: hinge.x + u.x * dir * l, y: hinge.y + u.y * dir * l };
    const sweep = inward.x * (u.y * dir) - inward.y * (u.x * dir) > 0 ? 1 : 0;
    return `${poly([hinge, open], false)} A${n(l)} ${n(l)} 0 0 ${sweep} ${n(shut.x)} ${n(shut.y)}`;
  };
  return double ? [leaf(at(s0), 1, widthMm / 2), leaf(at(s1), -1, widthMm / 2)] : [leaf(at(s0), 1, widthMm)];
}

function shapesOf(set: FilmSet): Shape[] {
  const { lift } = viewOf(set);
  const out: Shape[] = [];
  const s = SHOWCASE_STRUCTURE;
  const nodes = nodeMap(s);
  const hall: Pt = { x: (SHOWCASE_BOUNDS.minX + SHOWCASE_BOUNDS.maxX) / 2, y: (SHOWCASE_BOUNDS.minY + SHOWCASE_BOUNDS.maxY) / 2 };

  // Walls (0): each wall in runs between its openings; doors (1): the leaf and its swing.
  for (const wall of s.walls) {
    const pts = wallPoints(s, wall, nodes);
    if (!pts) continue;
    const { a, b } = pts;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
    const at = (v: number): Pt => ({ x: a.x + u.x * v, y: a.y + u.y * v });
    // The normal pointing into the hall.
    const mid = at(len / 2);
    let nrm = { x: -u.y, y: u.x };
    if (nrm.x * (hall.x - mid.x) + nrm.y * (hall.y - mid.y) < 0) nrm = { x: -nrm.x, y: -nrm.y };
    const gaps = s.entrances
      .filter((e) => e.wallId === wall.id)
      .map((e) => ({ e, s0: e.distanceMm - e.widthMm / 2, s1: e.distanceMm + e.widthMm / 2 }))
      .sort((p, q) => p.s0 - q.s0);
    let from = 0;
    for (const g of gaps) {
      if (g.s0 > from) out.push(path(0, poly([at(from), at(g.s0)].map((p) => lift(p, 0)), false)));
      from = g.s1;
      if ((g.e.kind ?? "door") === "door") {
        for (const d of doorLeaves(a, b, g.e.distanceMm, g.e.widthMm, g.e.doubleDoor, g.e.swingInward ? nrm : { x: -nrm.x, y: -nrm.y })) out.push(path(1, d));
      }
    }
    if (from < len) out.push(path(0, poly([at(from), at(len)].map((p) => lift(p, 0)), false)));
  }

  // Columns (1): the plinth, at the floor.
  for (const f of s.features) {
    if (f.kind !== "column") continue;
    out.push(path(1, poly(rectAt({ x: f.x, y: f.y }, f.widthMm, f.depthMm, f.rotationDeg, 0, lift), true)));
  }

  // Tables (2): the bare table's top, projected (see the header).
  for (const t of SHOWCASE_DOC.tables) {
    const k = planEyeMm(set) / (planEyeMm(set) - TABLE_TOP_MM);
    out.push(circle(2, lift(t.position, TABLE_TOP_MM), ((t.diameterMm ?? 1800) / 2) * k));
  }

  // The pieces frame 0 shows (3).
  const dance = boxOf("p-dance");
  out.push(path(3, poly(rectAt(dance.at, dance.w, dance.d, 0, 0, lift), true)));
  const aisle = boxOf("p-aisle");
  out.push(path(3, poly(rectAt(aisle.at, aisle.w, aisle.d, 0, 0, lift), true)));
  const rug = boxOf("p-rug");
  out.push(path(3, poly(rectAt(rug.at, rug.w, rug.d, 0, 0, lift), true)));
  const chuppah = boxOf("p-chuppah");
  out.push(path(3, poly(rectAt(chuppah.at, chuppah.w, chuppah.d, 0, 0, lift), true)));
  const bar = boxOf("p-bar");
  out.push(path(3, poly(rectAt(bar.at, bar.w, bar.d, 0, bar.z, lift), true)));
  return out;
}

/** The pencil plan for `set`: one standalone `<svg>` (see the header). */
export function pencilPlan(set: FilmSet): string {
  const { box, c, rotateDeg } = viewOf(set);
  const body = shapesOf(set)
    .map((s) => `${s.el} data-order="${s.order}" pathLength="1" fill="none" vector-effect="non-scaling-stroke"/>`)
    .join("\n    ");
  const turn = rotateDeg === -90 ? ` transform="rotate(-90 ${n(c.x)} ${n(c.y)})"` : "";
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.map(n).join(" ")}" preserveAspectRatio="xMidYMid slice" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">`,
    `  <g${turn}>`,
    `    ${body}`,
    `  </g>`,
    `</svg>`,
    ``,
  ].join("\n");
}

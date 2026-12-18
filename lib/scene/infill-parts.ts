// A SHAPE'S FILL PATTERN IN THE ROOM (EVE-134; the spec lib/catalog/infill.ts, the geometry
// lib/element/infill.ts). Built by the element model's body (./element-body.ts) for a part that has
// one — a plan shape (op `extrude`) or a front shape (op `panel`):
//
//  - DIAMOND: the shape keeps its solid; its VISIBLE FACE — a plan shape's top, a front shape's face —
//    takes raised piping along both diagonal families (thin `tube`s, `reliefMm` proud) clipped to the
//    face's outline, and a button (a sphere) at every crossing inside. On a BENT panel every run is
//    sampled along its line and each point carried onto the arc through lib/element/front.ts panelPoint
//    — the panel builder's own arithmetic — so the piping lies on the bent face. In the part's own
//    material (`material`, else the body's).
//  - DRIPS (נטיפים): no solid. A thin plate (a plan shape: its outline, 2 cm thick, at its top) or a rail
//    (a front shape: a 2 cm rod along its top edge — an arch's follows the arch) in its own material,
//    and under it strands of crystal drops at REAL size through the stone machinery (./stone-parts.ts
//    strungParts: each a `drop` stone tagged `Part.stone`, which the build sheet counts, a link between
//    two). An item hangs at most STONES_MAX drops (`InfillBudget`, lib/element/infill.ts dripBudget):
//    the strands widen, then are cut from the bottom, the cut stones tagged `trimmed`.
//
// PURE: no three. Run: npm run check:scene-infill
import { STONES_MAX, type StonePlace } from "@/lib/catalog/strand-layout";
import { DRIP_DROP_MM, diamondRelief } from "@/lib/catalog/infill";
import type { ShapeInfill } from "@/lib/catalog/types";
import { frontBand, frontFace } from "@/lib/studio/footprint";
import { panelPoint } from "@/lib/element/front";
import { DROP_PITCH, diamondLattice, dripBudget, dripColumns, dripGrid, dropsOn, polygonsOf, type Lattice } from "@/lib/element/infill";
import type { ResolvedPart } from "@/lib/element/geometry";
import type { PartOp } from "@/lib/element/types";
import { crystalMaterial } from "./materials";
import { strungParts } from "./stone-parts";
import { type MaterialRef, type Part, type Vec3, vec3 } from "./types";

/** The drops still to hang in one item — shared by every shape of it. */
export interface InfillBudget {
  stones: number;
}
/** A fresh budget: STONES_MAX less the stones the item already hangs (`used` — its picture's strands). */
export const newInfillBudget = (used = 0): InfillBudget => ({ stones: Math.max(0, STONES_MAX - Math.max(0, Math.floor(used) || 0)) });

/** A drip fill's plate (plan) or rail (front): 2 cm. */
export const DRIP_RAIL_MM = 20;
/** A run of piping on a bent face is sampled at least this often (mm). */
const BENT_STEP_MM = 60;
/** The least a part rises (./element-body.ts MIN_PART_MM). */
const MIN_PART_MM = 10;

/** What a part's infill adds in the room, and whether it takes the place of the part's solid. */
export interface InfillBuild {
  parts: Part[];
  /** Drips: the strands ARE the shape — no solid is built under them. */
  replacesSolid: boolean;
}

const NONE: InfillBuild = { parts: [], replacesSolid: false };

const withMaterial = <P extends Part>(p: P, material: MaterialRef | undefined): P => (material ? { ...p, material } : p);

/** A tube through `pts` (at least two), its `at` its first point, its points about it. */
function tubeThrough(pts: Vec3[], r: number, material: MaterialRef | undefined): Part {
  const at = pts[0];
  return withMaterial({ shape: "tube", points: pts.map((p) => vec3(p.x - at.x, p.y - at.y, p.z - at.z)), r, radialSegments: 6, smooth: pts.length > 2, at }, material);
}

/** A strand's places: `n` drops hung from `top` down, a strand `strand` of the item. */
function dropPlaces(hangAt: (along: number) => Vec3, n: number, dropMm: number, turnDeg: number, strand: number, trimmed: boolean): StonePlace[] {
  return Array.from({ length: n }, (_, k) => ({
    hang: hangAt(k * DROP_PITCH * dropMm),
    stone: { shape: "drop" as const, sizeMm: dropMm },
    strand,
    turnDeg,
    rollDeg: 0,
    ...(trimmed ? { trimmed: true as const } : {}),
  }));
}

/** The drops strung (links between them), untagged by any part key — the element model's shapes have none. */
function strung(places: StonePlace[]): Part[] {
  if (!places.length) return [];
  return strungParts(places, crystalMaterial(), [], () => "").map((p) => {
    const out = { ...p };
    delete out.piece;
    return out;
  });
}

/** The piping and buttons of a lattice, each point of it carried into the room by `place` (a face
 *  point → the room; `lift` how far proud of the face its centre stands). */
function latticeParts(l: Lattice, relief: number, place: (p: { x: number; y: number }, lift: number) => Vec3, bent: boolean, material: MaterialRef | undefined): Part[] {
  const out: Part[] = [];
  const pipeR = Math.max(0.6, 0.6 * relief);
  const lift = 0.4 * relief;
  for (const [a, b] of l.segments) {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const n = bent ? Math.max(1, Math.ceil(len / BENT_STEP_MM)) : 1;
    const pts = Array.from({ length: n + 1 }, (_, k) => place({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n }, lift));
    out.push(tubeThrough(pts, pipeR, material));
  }
  const buttonR = Math.max(1, 0.8 * relief);
  for (const p of l.buttons) out.push(withMaterial({ shape: "sphere", r: buttonR, at: place(p, lift), segments: 10 }, material));
  return out;
}

/** A plan shape's fill: on its top (diamond) or hanging in it (drips). `pieces` in the element's frame. */
function planInfill(p: ResolvedPart, infill: ShapeInfill, material: MaterialRef | undefined, budget: InfillBudget): InfillBuild {
  const polys = polygonsOf(p.pieces);
  if (!polys.length) return NONE;
  const h = Math.max(MIN_PART_MM, p.heightMm);
  const top = p.zMm + h;
  const turn = p.part.rotation || 0;
  if (infill.kind === "diamond") {
    const relief = diamondRelief(infill);
    const l = diamondLattice(polys, infill.sizeMm, { angleDeg: turn });
    return { parts: latticeParts(l, relief, (q, lift) => vec3(q.x, q.y, top + lift), false, material), replacesSolid: false };
  }
  const plate = Math.min(DRIP_RAIL_MM, h);
  const parts: Part[] = p.pieces.filter((o) => !o.open).map((outline): Part => withMaterial({ shape: "extrude", outline, h: plate, at: vec3(0, 0, top - plate) }, material));
  const from = top - plate;
  const length = from - p.zMm;
  const dropMm = infill.dropMm || DRIP_DROP_MM.default;
  const lay = dripBudget((s) => dripGrid(polys, s, turn), () => length, infill.spacingMm, dropMm, budget.stones);
  const places: StonePlace[] = [];
  lay.strands.forEach((q, i) => {
    const n = Math.min(lay.perStrand ?? Infinity, dropsOn(length, dropMm));
    places.push(...dropPlaces((along) => vec3(q.x, q.y, from - along), n, dropMm, turn, i, lay.trimmed));
  });
  budget.stones = Math.max(0, budget.stones - places.length);
  return { parts: [...parts, ...strung(places)], replacesSolid: true };
}

/** A front shape's fill, on its face (diamond) or hanging in it (drips), through the panel's own
 *  arithmetic (./element-body.ts panelParts): the face's points (x across, y down about its middle)
 *  carried onto its plan band, `w` through it (+t/2 its face), its bottom at the part's z. */
function panelInfill(p: ResolvedPart, op: Extract<PartOp, { kind: "panel" }>, infill: ShapeInfill, material: MaterialRef | undefined, budget: InfillBudget): InfillBuild {
  const face = frontFace(p.part.profile.shape, { ...p.part.profile, faceTurnDeg: op.faceTurnDeg });
  const polys = polygonsOf(face.pieces);
  const piece = p.pieces[0];
  if (!polys.length || !piece) return NONE;
  const t = Math.max(1, op.thicknessMm);
  const band = frontBand(face.w, t, op.bendDeg);
  const turnDeg = p.part.rotation || 0;
  const turn = (turnDeg * Math.PI) / 180;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const c0 = band.outline[0];
  const q0 = piece.outline[0];
  const cx = q0.x - (c0.x * cos - c0.y * sin);
  const cy = q0.y - (c0.x * sin + c0.y * cos);
  const bent = Math.abs(op.bendDeg || 0) >= 0.5;
  const at = (u: number, fy: number, w: number): Vec3 => {
    const q = panelPoint(u, w, face.w, t, op.bendDeg);
    return vec3(cx + q.x * cos - q.y * sin, cy + q.x * sin + q.y * cos, p.zMm + face.h / 2 - fy);
  };
  if (infill.kind === "diamond") {
    const relief = diamondRelief(infill);
    const l = diamondLattice(polys, infill.sizeMm);
    return { parts: latticeParts(l, relief, (q, lift) => at(q.x, q.y, t / 2 + lift), bent, material), replacesSolid: false };
  }
  const dropMm = infill.dropMm || DRIP_DROP_MM.default;
  const parts: Part[] = [];
  // The rail along every top edge, sampled finely and chained column to column.
  const step = Math.min(infill.spacingMm, 40);
  const chains: { x: number; y: number }[][] = [];
  let open: { x: number; y: number }[][] = [];
  for (const col of dripColumns(polys, step)) {
    const next: { x: number; y: number }[][] = [];
    for (const [topY] of col.spans) {
      const pt = { x: col.x, y: topY + DRIP_RAIL_MM / 2 };
      const near = open.find((ch) => Math.abs(ch[ch.length - 1].x - col.x) <= step * 1.01 && Math.abs(ch[ch.length - 1].y - pt.y) <= step * 3 && !next.includes(ch));
      if (near) {
        near.push(pt);
        next.push(near);
      } else {
        const ch = [pt];
        chains.push(ch);
        next.push(ch);
      }
    }
    open = next;
  }
  for (const ch of chains) if (ch.length >= 2) parts.push(tubeThrough(ch.map((q) => at(q.x, q.y, 0)), DRIP_RAIL_MM / 2, material));
  // The strands: one per column and span, from under the rail to the span's foot.
  type Strand = { x: number; top: number; bottom: number };
  const strandsAt = (s: number): Strand[] => dripColumns(polys, s).flatMap((col) => col.spans.map(([a, b]) => ({ x: col.x, top: a + DRIP_RAIL_MM, bottom: b })));
  const lay = dripBudget(strandsAt, (s) => s.bottom - s.top, infill.spacingMm, dropMm, budget.stones);
  const places: StonePlace[] = [];
  lay.strands.forEach((s, i) => {
    const n = Math.min(lay.perStrand ?? Infinity, dropsOn(s.bottom - s.top, dropMm));
    // The drop faces the way the face runs at its column (a bent panel's tangent).
    const a = at(s.x - 1, 0, 0);
    const b = at(s.x + 1, 0, 0);
    const facing = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    places.push(...dropPlaces((along) => at(s.x, s.top + along, 0), n, dropMm, facing, i, lay.trimmed));
  });
  budget.stones = Math.max(0, budget.stones - places.length);
  return { parts: [...parts, ...strung(places)], replacesSolid: true };
}

/** What part `p`'s fill pattern builds in the room (none when it has none, is lines only, or is not
 *  an extrude or a panel). `material` is the part's own (./element-body.ts partMaterial), absent = the
 *  body's; the drops are crystal. */
export function infillParts(p: ResolvedPart, material: MaterialRef | undefined, budget: InfillBudget): InfillBuild {
  const infill = p.part.infill;
  if (!infill || p.part.profile.open) return NONE;
  const op = p.part.op;
  if (op.kind === "panel") return panelInfill(p, op, infill, material, budget);
  if (op.kind === "extrude") return planInfill(p, infill, material, budget);
  return NONE;
}


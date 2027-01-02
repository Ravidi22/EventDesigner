// WHAT IS DONE TO A TABLECLOTH (2027-01-02, off a real event's tables): a top GATHERED from the middle of
// the table to its edge, in wedges of two tones, and a corded FRINGE round the edge (lib/catalog/cloth.ts).
//
// Gathered: folds run from the table's middle — a point on a round table, a line along a long one — to the
// edge. They are a millimetre or two high, so plates stand on them; what shows them is each point's own shade
// (./hanging.ts), light on a crest and dark beside it. A fold starts somewhere on its way out, so the middle
// is not a knot of lines. Pure. Self-checked: npm run check:cloth-trim.
import type { Point } from "@/lib/design-document/types";
import { type MaterialRef, type Part, type Vec3, vec3 } from "./types";

/** A fold's width where it meets the edge, mm (uneven about it). */
const FOLD_MM = 30;
/** How high a hollow and a crest stand over the cloth's own turn at the edge, which would show through
 *  the hollows; a crest stays under a plate's foot. */
const HOLLOW_MM = 0.6;
const CREST_MM = 2;
/** A wedge's width at the edge, mm (uneven about it). */
const WEDGE_MM = 560;
/** How far out each row of a fold stands, 0 the middle … 1 the edge. */
const ROWS = [0, 0.12, 0.24, 0.36, 0.48, 0.6, 0.72, 0.83, 0.93, 1];
/** The cord over a fringe. */
export const FRINGE_CORD_MM = 5;
/** How far outside the cloth's edge the fringe hangs, its two layers apart. */
const FRINGE_OUT_MM = 3;
const LAYER_MM = 5;

/** A steady 0…1 for the `i`th of a kind. */
const chance = (i: number, k: number): number => {
  const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** The line a top is gathered to: a point for a square or a round one, else along its longer side. */
function spineOf(rim: readonly Point[]): [Point, Point] {
  const xs = rim.map((p) => p.x);
  const ys = rim.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const half = Math.abs(x1 - x0 - (y1 - y0)) / 2;
  const c = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
  return x1 - x0 >= y1 - y0 ? [{ x: c.x - half, y: c.y }, { x: c.x + half, y: c.y }] : [{ x: c.x, y: c.y - half }, { x: c.x, y: c.y + half }];
}

/** A table whose every edge point sees its middle: a round, a long or a square one, not a curved bank. */
function gathers(rim: readonly Point[]): boolean {
  let sign = 0;
  for (let i = 0; i < rim.length; i++) {
    const [a, b, c] = [rim[i], rim[(i + 1) % rim.length], rim[(i + 2) % rim.length]];
    const [l1, l2] = [Math.hypot(b.x - a.x, b.y - a.y), Math.hypot(c.x - b.x, c.y - b.y)];
    const turn = ((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)) / (l1 * l2 || 1);
    if (Math.abs(turn) < 1e-3) continue;
    if (sign && Math.sign(turn) !== sign) return false;
    sign = Math.sign(turn);
  }
  return rim.length > 2;
}

/** Points along a closed line by how far along it they lie. */
function walker(rim: readonly Point[]): { length: number; at: (s: number) => Point } {
  const along = [0];
  for (let i = 0; i < rim.length; i++) along.push(along[i] + Math.hypot(rim[(i + 1) % rim.length].x - rim[i].x, rim[(i + 1) % rim.length].y - rim[i].y));
  const length = along[rim.length];
  return {
    length,
    at: (s) => {
      const d = ((s % length) + length) % length;
      let i = 0;
      while (i < rim.length - 1 && along[i + 1] < d) i++;
      const t = (d - along[i]) / (along[i + 1] - along[i] || 1);
      const [a, b] = [rim[i], rim[(i + 1) % rim.length]];
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    },
  };
}

/** The gathered top inside `rim` at height `z`: its wedges, every other one in the second tone. `undefined`
 *  for a table it can't be gathered on — its top stays flat. */
export function gatheredTop(rim: readonly Point[], z: number): { first: Part[]; second: Part[] } | undefined {
  if (!gathers(rim)) return undefined;
  const walk = walker(rim);
  const [a, b] = spineOf(rim);
  const long = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  const inner = (p: Point): Point => {
    const t = long ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / long)) : 0;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  };
  // An even number of wedges, each a whole number of folds, so a colour changes in a hollow.
  const wedges = Math.max(4, 2 * Math.round(walk.length / WEDGE_MM / 2));
  const folds = Array.from({ length: wedges }, (_, w) => Math.max(4, Math.round((walk.length / wedges / FOLD_MM) * (0.7 + chance(w, 1) * 0.6))));
  const widths = folds.map((n, w) => Array.from({ length: n }, (_, i) => 0.3 + 1.5 * chance(w * 64 + i, 2) ** 2));
  // Along a long table the two sides answer each other: what lies across the line from a wedge is its own tone.
  if (long) for (let w = 1; w < wedges / 2; w++) widths[wedges - w] = [...widths[w]].reverse();
  const total = widths.flat().reduce((s, v) => s + v, 0);
  const out = { first: [] as Part[], second: [] as Part[] };
  let s = 0;
  if (long) {
    const reach = { x: a.x + (a.x - b.x) * 9, y: a.y + (a.y - b.y) * 9 };
    const off = (k: number) => Math.hypot(walk.at((k / 720) * walk.length).x - reach.x, walk.at((k / 720) * walk.length).y - reach.y);
    let end = 0;
    for (let k = 1; k < 720; k++) if (off(k) < off(end)) end = k;
    s = (end / 720) * walk.length - (widths[0].reduce((n, v) => n + v, 0) / total / 2) * walk.length;
  }
  widths.forEach((run, w) => {
    const rows: Vec3[][] = ROWS.map(() => []);
    const lit: number[][] = ROWS.map(() => []);
    const column = (at: number, up: number, id: number) => {
      const p = walk.at(at);
      const q = inner(p);
      const from = chance(id, 3) * 0.55;
      ROWS.forEach((t, j) => {
        // Each fold opens where it begins, and no two are as deep all the way.
        const open = Math.min(1, Math.max(0, (t - from) / 0.2 + 0.35)) * (0.7 + 0.3 * chance(id * 8 + j, 4));
        // A crease wanders a little on its way: crushed cloth, not a pressed fan.
        const wander = Math.sin(t * Math.PI) * (chance(id * 16 + j, 7) - 0.5) * 6;
        const far = Math.hypot(p.x - q.x, p.y - q.y) || 1;
        rows[j].push(vec3(q.x + (p.x - q.x) * t - ((p.y - q.y) / far) * wander, q.y + (p.y - q.y) * t + ((p.x - q.x) / far) * wander, HOLLOW_MM + ((up + 1) / 2) * (CREST_MM - HOLLOW_MM) * open));
        // The pile lies this way and that: patches a hand wide, lighter and darker, over the folds.
        const pile = Math.sin(id * 0.9 + t * 7) * Math.sin(id * 0.37 - t * 11 + 2);
        lit[j].push(Math.max(0.3, 0.8 + up * 0.36 * open + pile * 0.13 + (chance(id * 16 + j, 5) - 0.5) * 0.26));
      });
    };
    run.forEach((width, i) => {
      const wide = (width / total) * walk.length;
      const id = w * 64 + i;
      column(s, -1, id);
      // The crest leans to one side, as a pressed fold lies.
      column(s + wide * (0.25 + 0.2 * chance(id, 6)), 1, id);
      column(s + wide * 0.7, 0.1, id);
      s += wide;
    });
    column(s, -1, (((w + 1) % wedges) * 64));
    out[w % 2 ? "second" : "first"].push({ shape: "sheet", rows, shade: { left: lit, right: lit }, at: vec3(0, 0, z) });
  });
  return out;
}

/** The strands' cloth. */
export function fringeMaterial(colour: string, lengthMm: number): MaterialRef {
  return { colour, kind: "fabric", twoSided: true, pattern: { kind: "fringe", lengthMm: Math.round(lengthMm), cords: true } };
}

/** A cord along `edge(outMm)`, a closed line that far outside the cloth's edge, and two layers of strands
 *  hanging from it, `lengthMm` from the cord's top. */
export function fringeTrim(edge: (outMm: number) => Point[], topZ: number, lengthMm: number): { cord: Part[]; strands: Part[] } {
  const r = Math.min(FRINGE_CORD_MM, lengthMm / 4);
  const loop = (out: number): Point[] => edge(out);
  const hang = lengthMm - r;
  const layer = (out: number, from: number): Part => {
    const line = loop(out);
    const turned = [...line.slice(from), ...line.slice(0, from)];
    return { shape: "ribbon", path: [...turned, turned[0]], h: hang, at: vec3(0, 0, topZ - r - hang) };
  };
  const line = loop(FRINGE_OUT_MM);
  return {
    cord: [{ shape: "tube", points: line.map((p) => vec3(p.x, p.y, 0)), r, radialSegments: 6, tubularSegments: Math.max(48, line.length), closed: true, smooth: false, at: vec3(0, 0, topZ - r) }],
    strands: [layer(FRINGE_OUT_MM, 0), layer(FRINGE_OUT_MM - LAYER_MM, Math.floor(line.length / 3))],
  };
}

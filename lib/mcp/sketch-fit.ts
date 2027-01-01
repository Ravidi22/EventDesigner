// Where a point of a PICTURE of a hall's sketch is in the room. PURE: check:mcp-drawing runs it.
//
// An AI that looks at a sketch is good at saying where a thing is in the picture and poor at the sums
// that turn it into the room, above all for a page photographed at an angle. So it hands over what it
// saw, in the picture's own units, with a few points it knows in both, and the sums are done here.
//
//   2 points → turn, scale and shift (a straight picture)
//   3 points → affine (also stretched or skewed)
//   4 or more → perspective (a photo at an angle), least squares over all of them
import type { Point } from "@/lib/design-document/types";

export interface FitPoint {
  picture: Point;
  /** The same point in the room, any unit: answers come back in it. */
  room: Point;
}

export type Fit = { at: (p: Point) => Point | null; /** The worst of the given points, in room units. */ error: number };
export type FitProblem = "line" | "mirrored";

/** Solves A·x = b by elimination with pivoting; null when the rows do not decide x. */
function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const m = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    if (Math.abs(m[p][c]) < 1e-9) return null;
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const k = m[r][c] / m[c][c];
      for (let j = c; j <= n; j++) m[r][j] -= k * m[c][j];
    }
  }
  return m.map((row, i) => row[n] / row[i]);
}

/** Least squares: AᵀA·x = Aᵀb. */
function least(A: number[][], b: number[]): number[] | null {
  const n = A[0].length;
  const left = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => A.reduce((s, row) => s + row[i] * row[j], 0)));
  return solve(left, Array.from({ length: n }, (_, i) => A.reduce((s, row, k) => s + row[i] * b[k], 0)));
}

/** Points about their middle at a spread of about 1, so pixels and centimetres weigh alike. */
function normal(points: readonly Point[]) {
  const mid = { x: points.reduce((s, p) => s + p.x, 0) / points.length, y: points.reduce((s, p) => s + p.y, 0) / points.length };
  const size = points.reduce((s, p) => s + Math.hypot(p.x - mid.x, p.y - mid.y), 0) / points.length || 1;
  return { to: (p: Point) => ({ x: (p.x - mid.x) / size, y: (p.y - mid.y) / size }), from: (p: Point) => ({ x: p.x * size + mid.x, y: p.y * size + mid.y }) };
}

/** Whether some three of them make a real triangle: a fit from points on one line decides nothing. */
function spread(points: readonly Point[]): boolean {
  const { to } = normal(points);
  const q = points.map(to);
  return q.some((a, i) => q.some((b, j) => j > i && q.some((c, k) => k > j && Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) > 0.05)));
}

export function fitPicture(points: readonly FitPoint[]): Fit | { problem: FitProblem } {
  const pic = normal(points.map((p) => p.picture));
  const room = normal(points.map((p) => p.room));
  const pairs = points.map((p) => ({ a: pic.to(p.picture), b: room.to(p.room) }));
  if (points.length < 2 || points.some((p, i) => points.some((q, j) => j > i && (Math.hypot(p.picture.x - q.picture.x, p.picture.y - q.picture.y) === 0 || Math.hypot(p.room.x - q.room.x, p.room.y - q.room.y) === 0)))) return { problem: "line" };
  if (points.length > 2 && !(spread(points.map((p) => p.picture)) && spread(points.map((p) => p.room)))) return { problem: "line" };

  // h: x' = (h0x + h1y + h2) / w, y' = (h3x + h4y + h5) / w, w = h6x + h7y + 1.
  let h: number[] | null;
  if (points.length === 2) {
    const s = least(pairs.flatMap(({ a }) => [[a.x, -a.y, 1, 0], [a.y, a.x, 0, 1]]), pairs.flatMap(({ b }) => [b.x, b.y]));
    h = s && [s[0], -s[1], s[2], s[1], s[0], s[3], 0, 0];
  } else if (points.length === 3) {
    const s = least(pairs.flatMap(({ a }) => [[a.x, a.y, 1, 0, 0, 0], [0, 0, 0, a.x, a.y, 1]]), pairs.flatMap(({ b }) => [b.x, b.y]));
    h = s && [...s, 0, 0];
  } else {
    h = least(
      pairs.flatMap(({ a, b }) => [[a.x, a.y, 1, 0, 0, 0, -b.x * a.x, -b.x * a.y], [0, 0, 0, a.x, a.y, 1, -b.y * a.x, -b.y * a.y]]),
      pairs.flatMap(({ b }) => [b.x, b.y]),
    );
  }
  if (!h) return { problem: "line" };
  const k = h;
  const weight = (p: Point) => k[6] * p.x + k[7] * p.y + 1;
  // A picture of a plan is never its mirror image, and never folds: one turning sense at every point.
  const det = k[0] * (k[4] - k[5] * k[7]) - k[1] * (k[3] - k[5] * k[6]) + k[2] * (k[3] * k[7] - k[4] * k[6]);
  if (det <= 0 || pairs.some(({ a }) => weight(a) <= 0)) return { problem: "mirrored" };
  const at = (p: Point): Point | null => {
    const q = pic.to(p);
    const w = weight(q);
    if (w <= 1e-6) return null; // beyond the photo's horizon
    return room.from({ x: (k[0] * q.x + k[1] * q.y + k[2]) / w, y: (k[3] * q.x + k[4] * q.y + k[5]) / w });
  };
  const error = Math.max(...points.map((p) => { const q = at(p.picture); return q ? Math.hypot(q.x - p.room.x, q.y - p.room.y) : Infinity; }));
  return { at, error };
}

/** Which way a one-sided table's outline points (a drop, a triangle, a half round), in degrees before it is
 *  turned: away from where most of it is. Null for one that looks the same from both ends. Turning such a
 *  table half way round is a different table, so its `edge` is this end and never "either short side". */
export function pointsTo(outline: Point[]): number | null {
  const xs = outline.map((p) => p.x), ys = outline.map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  let twice = 0, x = 0, y = 0;
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length];
    const c = a.x * b.y - b.x * a.y;
    twice += c;
    x += (a.x + b.x) * c;
    y += (a.y + b.y) * c;
  });
  if (!twice || maxX === minX || maxY === minY) return null;
  // How far the middle of its area is from the middle of its box, as a part of the box.
  const dx = (x / (3 * twice) - (minX + maxX) / 2) / (maxX - minX);
  const dy = (y / (3 * twice) - (minY + maxY) / 2) / (maxY - minY);
  if (Math.max(Math.abs(dx), Math.abs(dy)) < ONE_SIDED) return null;
  return Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 180 : 0) : dy > 0 ? -90 : 90;
}
const ONE_SIDED = 0.02;

/** A turn read off a picture, in whole degrees: square to the room when nearly so, else to the nearest 5.
 *  `every`: the turn that looks the same again (360 a one-sided table, 180 a long one, 90 a square one). */
export function readTurn(degrees: number, every: 90 | 180 | 360): number {
  const d = ((degrees % every) + every) % every;
  const square = Math.round(d / 90) * 90;
  return (Math.abs(d - square) <= 6 ? square : Math.round(d / 5) * 5) % every;
}

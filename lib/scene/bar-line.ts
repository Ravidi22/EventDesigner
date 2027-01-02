// A BAR read back from its skin. A squared member that bends or tapers — a sabre leg, a plank, a chair's
// crest — is an open `sheet` whose last row comes back to its first (./chair-kit.ts `bandAlong`): each
// column of it is a ring round the bar. What reads a build's rods (./rod-forms.ts, the build sheet) reads
// its line and its stock here. Pure: no React, no three.
import { type Part, type Vec3, vec3 } from "./types";

type Sheet = Extract<Part, { shape: "sheet" }>;
const dist = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** A ring this small (mm across) is the point a bar's end is closed to. */
const END_MM = 1;

/** The line down the middle of a bar, or null for any other skin. */
export function barLine(p: Sheet): Vec3[] | null {
  const n = p.rows.length - 1;
  if (p.closed || n < 4 || p.rows[0].length < 2 || p.rows[0].some((q, i) => dist(q, p.rows[n][i]) > 1e-6)) return null;
  return p.rows[0].map((_, i) => {
    let [x, y, z] = [0, 0, 0];
    for (let j = 0; j < n; j++) {
      x += p.rows[j][i].x;
      y += p.rows[j][i].y;
      z += p.rows[j][i].z;
    }
    return vec3(p.at.x + x / n, p.at.y + y / n, p.at.z + z / n);
  });
}

/** A bar's stock: its length along its line, and its section where it is fullest (`w` the broader side) —
 *  null for any other skin, and for a bar that closes on itself (an oval's ring). */
export function barStock(p: Sheet): { l: number; w: number; t: number } | null {
  const line = barLine(p);
  if (!line || dist(line[0], line[line.length - 1]) < END_MM) return null;
  const n = p.rows.length - 1;
  let [l, w, t] = [0, 0, 0];
  for (let i = 1; i < line.length; i++) l += dist(line[i - 1], line[i]);
  p.rows[0].forEach((_, i) => {
    const ring = Array.from({ length: n }, (_, j) => p.rows[j][i]);
    // The thin side is the narrowest the ring measures between two lines along one of its edges.
    let [thin, broad] = [Infinity, 0];
    for (let j = 0; j < n; j++) {
      const a = ring[j];
      const b = ring[(j + 1) % n];
      const e = dist(a, b);
      if (e < 1e-3) continue;
      const u = vec3((b.x - a.x) / e, (b.y - a.y) / e, (b.z - a.z) / e);
      const along = ring.map((q) => (q.x - a.x) * u.x + (q.y - a.y) * u.y + (q.z - a.z) * u.z);
      const off = ring.map((q, k) => Math.sqrt(Math.max(0, dist(q, a) ** 2 - along[k] ** 2)));
      const [x, y] = [Math.max(...along) - Math.min(...along), Math.max(...off)];
      if (Math.min(x, y) < thin) [thin, broad] = [Math.min(x, y), Math.max(x, y)];
    }
    if (thin < Infinity) [w, t] = [Math.max(w, broad), Math.max(t, thin)];
  });
  return t > END_MM && l > w ? { l, w, t } : null;
}

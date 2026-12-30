// WHAT A HAND PICKS UP AT THE TABLE: a fork, a knife, a spoon, a folded napkin, the ring round it, a
// plate and its glass — each a body with a thickness and a curve, because cutlery and porcelain are read
// by the light that runs along them, and a flat plate of metal shows none. One place for the setting the
// designer laid (./setting-pieces.ts) and for the illustration at every seat (./tableware.ts).
//
// Every piece in its own frame: its middle at the origin, the table at z 0, +y toward the diner. In plan
// a piece keeps the outline the sketch draws (lib/catalog/piece-look.ts). Pure.
import { cutleryHandle, type CutleryLine, type CutleryPiece, type RingForm } from "@/lib/catalog/piece-look";
import type { SettingPiece } from "@/lib/design-document/types";
import { CONTACT_MATERIAL } from "./contact";
import { crystalMaterial } from "./materials";
import { type MaterialRef, type Part, type Vec3, vec3 } from "./types";

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const ease = (t: number) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** A curve through its points (`[at, value]`, rising), with no overshoot between them. */
function through(points: readonly (readonly [number, number])[]): (x: number) => number {
  const n = points.length;
  const d = points.slice(1).map((p, i) => (p[1] - points[i][1]) / Math.max(1e-9, p[0] - points[i][0]));
  const m = points.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return (x) => {
    if (x <= points[0][0]) return points[0][1];
    if (x >= points[n - 1][0]) return points[n - 1][1];
    let i = 0;
    while (x > points[i + 1][0]) i++;
    const h = points[i + 1][0] - points[i][0];
    const t = (x - points[i][0]) / h;
    return points[i][1] * (1 + 2 * t) * (1 - t) ** 2 + points[i + 1][1] * t * t * (3 - 2 * t) + h * (m[i] * t * (1 - t) ** 2 - m[i + 1] * t * t * (1 - t));
  };
}

/** The skin of a solid: loops along its length, drawn in to a point at both ends. */
const solid = (rows: Vec3[][], material: MaterialRef): Part => ({ shape: "sheet", rows, closed: true, at: vec3(0, 0, 0), material });
const point = (row: Vec3[]): Vec3[] => {
  const c = row.reduce((a, q) => vec3(a.x + q.x / row.length, a.y + q.y / row.length, a.z + q.z / row.length), vec3(0, 0, 0));
  return row.map(() => c);
};

// ── cutlery ─────────────────────────────────────────────────────────────────────────────────────────

/** A bar's section: domed above, flatter below, `half` wide and `t` thick, its underside at `z`. */
function bar(x: number, y: number, z: number, half: number, t: number, n = 10): Vec3[] {
  return Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    const s = Math.sin(a);
    return vec3(x + half * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.75, y, z + t * (s < 0 ? 0.3 * (1 + s) : 0.3 + 0.7 * s));
  });
}

/** The handle's half width along the piece (shares of the length → mm), from the sketch's own outline. */
function handleWidth(line: CutleryLine, v0: number, u0: number, k: number, w: number): (v: number) => number {
  const pts = cutleryHandle(line, v0, u0, k).map(([u, v]) => [v, u * w] as const);
  // The end is rounded off by the last rows, never by a corner of the outline.
  return through(pts.slice(0, -1));
}

const HANDLE_STOPS = [0.5, 0.492, 0.475, 0.44, 0.38, 0.3, 0.2, 0.1, 0.03];
const endRound = (v: number) => v <= 0.44 ? 1 : Math.sqrt(clamp(1 - ((v - 0.44) / 0.0605) ** 2, 0.02, 1));

/** How thick each line's handle is, mm. */
const HANDLE_T: Record<CutleryLine, number> = { classic: 3.4, modern: 3, bistro: 6 };

/** A piece of cutlery `W` across and `L` long, its head toward −y. */
export function cutleryParts(piece: CutleryPiece, line: CutleryLine, W: number, L: number, material: MaterialRef): Part[] {
  const w = W > 0 ? W : 25;
  const l = L > 0 ? L : 200;
  const k = Math.min(1, 25 / w);
  const T = HANDLE_T[line] * clamp(l / 200, 0.7, 1.15);
  if (piece === "knife" || piece === "butter-knife") {
    const butter = piece === "butter-knife";
    const neck = butter ? -0.08 : 0;
    const half = handleWidth(line, neck + 0.03, 0.2 * k, k, w);
    const right = through(butter ? [[-0.5, 0.02], [-0.47, 0.3], [-0.38, 0.42], [neck, 0.4]] : [[-0.5, 0.1], [-0.44, 0.34], [-0.3, 0.42], [neck, 0.4]]);
    const left = through(butter ? [[-0.5, 0], [-0.48, 0.25], [-0.4, 0.4], [neck, 0.38]] : [[-0.5, -0.06], [-0.485, 0.28], [-0.45, 0.42], [neck, 0.4]]);
    const rows: Vec3[][] = [];
    for (const v of HANDLE_STOPS.filter((q) => q > neck + 0.045)) rows.push(bar(0, v * l, 0, half(v) * endRound(v), T * 1.9 * lerp(0.72, 1, ease((v - neck) / 0.35)) * lerp(0.6, 1, endRound(v))));
    // The bolster, then the blade: a wedge, thick along its back and drawn to its edge on the plate's side.
    rows.push(bar(0, (neck + 0.035) * l, 0.2, half(neck + 0.05) * 1.05, T * 1.5));
    for (const v of [neck + 0.015, neck, neck - 0.05, -0.2, -0.34, -0.42, -0.455, -0.48, -0.493, -0.5].filter((q, i, a) => !i || q < a[i - 1])) {
      const r = right(v) * w;
      const f = left(v) * w;
      const back = lerp(2.2, 1.1, ease((neck - v) / 0.5));
      const at = (x: number, z: number) => vec3(x, v * l, 1.4 + z);
      rows.push([at(0, 0), at(r * 0.6, 0), at(r, back * 0.2), at(r, back * 0.8), at(r * 0.6, back), at(0, back * 0.86), at(-f * 0.45, back * 0.7), at(-f, back * 0.42), at(-f, back * 0.34), at(-f * 0.45, back * 0.1)]);
    }
    return [solid([point(rows[0]), ...rows, point(rows[rows.length - 1])], material)];
  }
  const spoon = piece === "spoon" || piece === "dessert-spoon";
  if (spoon) {
    const len = piece === "spoon" ? 0.34 : 0.3;
    const root = -0.5 + len;
    const half = handleWidth(line, root + 0.04, 0.1 * k, k, w);
    const deep = clamp(w * 0.2, 4, 9);
    // The underside's height: resting on the end of the handle and on the bowl, arched between.
    const under = through([[root - 0.03, deep * 0.95], [root + 0.03, deep * 1.25], [root + 0.12, deep * 1.3], [0.2, deep * 0.62], [0.42, 0], [0.5, 0.6]]);
    const rows = [...HANDLE_STOPS.filter((v) => v > root + 0.05), root + 0.03, root, root - 0.03].map((v) => bar(0, v * l, under(v), (v < root + 0.04 ? half(root + 0.05) * lerp(1.7, 1, ease((v - root + 0.03) / 0.07)) : half(v)) * endRound(v), T * lerp(0.75, 1, ease((v - root) / 0.4)) * lerp(0.6, 1, endRound(v))));
    const N = 13;
    const bowl: Vec3[][] = [];
    for (let i = 0; i <= N; i++) {
      const a = lerp(0.03, 0.985, i / N) * Math.PI;
      const s = (1 - Math.cos(a)) / 2; // 0 at the tip, 1 at the handle
      const h = 0.5 * w * Math.sin(a) ** 0.86 * (s < 0.5 ? 0.96 : 1);
      const rim = deep * lerp(0.86, 1.05, s) + 0.6;
      const d = deep * Math.sin(a) ** 0.8;
      const y = (-0.5 + len * s) * l;
      const at = (u: number, up: number) => vec3(u * h, y, rim - d * (1 - Math.abs(u) ** 2.3) + up);
      bowl.push([...[-0.94, -0.6, -0.25, 0.25, 0.6, 0.94].map((u) => at(u, 0)), at(1, 0.5), at(0.96, 1.2), ...[0.7, 0.4, 0, -0.4, -0.7].map((u) => at(u, 1.1)), at(-0.96, 1.2), at(-1, 0.5)]);
    }
    return [solid([point(rows[0]), ...rows, point(rows[rows.length - 1])], material), solid([point(bowl[0]), ...bowl, point(bowl[N])], material)];
  }
  const tines = piece === "fork" ? 4 : 3;
  const up = clamp(w * 0.3, 4, 8);
  const half = handleWidth(line, -0.05, 0.12 * k, k, w);
  const shoulder = through([[-0.3, 0.5 * w], [-0.255, 0.49 * w], [-0.2, 0.37 * w], [-0.14, 0.2 * w], [-0.06, Math.max(half(-0.03), 0.12 * w)]]);
  const under = through([[-0.5, up], [-0.42, up * 0.32], [-0.33, 0], [-0.26, up * 0.25], [-0.16, up * 1.05], [-0.06, up * 1.3], [0.2, up * 0.6], [0.42, 0], [0.5, 0.6]]);
  const thick = (v: number) => (v < -0.06 ? lerp(1.9, T * 0.85, ease((v + 0.3) / 0.24)) : T * lerp(0.85, 1, ease((v + 0.06) / 0.4)));
  const rows = [...HANDLE_STOPS, -0.03, -0.07, -0.11, -0.15, -0.19, -0.23, -0.265, -0.295].map((v) => bar(0, v * l, under(v), (v < -0.05 ? shoulder(v) : half(v)) * endRound(v), thick(v) * lerp(0.6, 1, endRound(v))));
  const out = [solid([point(rows[0]), ...rows, point(rows[rows.length - 1])], material)];
  const t = tines === 4 ? 0.16 : 0.22;
  const gap = (1 - tines * t) / (tines - 1);
  for (let i = 0; i < tines; i++) {
    const x = (-0.5 + t / 2 + i * (t + gap)) * w;
    const tine = [-0.28, -0.31, -0.36, -0.41, -0.46, -0.488, -0.499].map((v) => bar(x, v * l, under(v), t * w * 0.5 * lerp(1, 0.42, ease((-0.34 - v) / 0.16)), lerp(1.9, 1, ease((-0.3 - v) / 0.2)), 6));
    out.push(solid([point(tine[0]), ...tine, point(tine[tine.length - 1])], material));
  }
  return out;
}

// ── the napkin ──────────────────────────────────────────────────────────────────────────────────────

/** One fold of cloth lying flat: soft edges, a hem a finger in from them, a little air in its middle. */
function fold(w: number, d: number, h: number, at: Vec3, material: MaterialRef, hem: boolean): Part {
  const hw = w / 2;
  const hd = d / 2;
  const r = Math.min(3.5, hw * 0.2, hd * 0.2);
  const inset = hem ? Math.min(9, hw * 0.3) : 0;
  const groove = hem ? 0.9 : 0;
  const ys = [hd, hd - r * 0.15, hd - r * 0.5, hd - r, ...(hem ? [hd - inset + 0.8, hd - inset, hd - inset - 1.6] : []), hd * 0.4, 0];
  const all = [...ys, ...ys.slice(0, -1).reverse().map((y) => -y)];
  const rows = all.map((y) => {
    const e = Math.sqrt(clamp(1 - ((Math.abs(y) - (hd - r)) / r) ** 2, 0, 1));
    const k = Math.abs(y) <= hd - r ? 1 : e;
    const x1 = hw - r * 0.6 * (1 - k);
    const dip = hem && Math.abs(Math.abs(y) - (hd - inset)) < 0.1 ? groove : 0;
    const air = (u: number) => 1.6 * (1 - u * u) * (1 - (y / hd) ** 2);
    const top = (x: number, dent = 0) => vec3(at.x + x, at.y + y, at.z + h / 2 + (h / 2) * k + (air(x / hw) - (Math.abs(x) <= hw - inset ? Math.max(dent, dip) : dent)) * k);
    const mid = (x: number, s: number) => vec3(at.x + x, at.y + y, at.z + h / 2 + (h / 2) * s * k);
    const right = [mid(x1, -0.5), mid(hw - (hw - x1), 0.4), top(x1 - r * 0.8), ...(hem ? [top(hw - inset + 0.8), top(hw - inset, groove), top(hw - inset - 1.6)] : []), top(hw * 0.35)];
    const mirror = (q: Vec3) => vec3(2 * at.x - q.x, q.y, q.z);
    return [vec3(at.x + x1 - r, at.y + y, at.z + h / 2 - (h / 2) * k), ...right, ...right.slice().reverse().map(mirror), vec3(at.x - x1 + r, at.y + y, at.z + h / 2 - (h / 2) * k)];
  });
  return solid(rows, material);
}

/** How high a napkin's gathered waist stands: what a ring goes round. */
export const WAIST_MM = 40;
/** …and how far off the plate it is held there: the ring's own thickness passes under it. */
const WAIST_LIFT_MM = 6;
/** The middle of the waist: where a ring's own middle comes. */
export const WAIST_AT_MM = (WAIST_MM + WAIST_LIFT_MM) / 2;

/** Drawn through a ring: pleats gathered at its middle and opened like a fan to both ends. */
function gathered(W: number, L: number, material: MaterialRef): Part {
  const n = 40;
  const stops = [-1, -0.985, -0.9, -0.7, -0.5, -0.34, -0.2, -0.09, 0, 0.09, 0.2, 0.34, 0.5, 0.7, 0.9, 0.985, 1];
  const rows = stops.map((t) => {
    const open = ease((Math.abs(t) - 0.08) / 0.92) ** 0.85;
    const half = lerp(WAIST_MM * 0.41, W * 0.56, open);
    const h = lerp(WAIST_MM - WAIST_LIFT_MM, 17, open) * (Math.abs(t) > 0.99 ? 0.8 : 1);
    return Array.from({ length: n }, (_, i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      const c = Math.cos(a);
      const s = Math.sin(a);
      // The pleats: sharp ridges with soft valleys, deeper as the cloth opens; none on the plate.
      const u = c * half;
      const ridge = s > 0 ? Math.abs(Math.cos(((c * 0.5 + 0.5) * 7 + 0.13) * Math.PI)) : 0;
      const z = s < 0 ? h * 0.3 * (1 + s) : h * (0.3 + 0.7 * s ** lerp(1, 0.55, open)) - (1 - ridge) * lerp(2.5, 9, open) * Math.min(1, s * 2.4);
      // The ends are not cut straight: each pleat reaches its own length.
      const y = t * L * 0.5 * (1 - 0.05 * Math.abs(t) * (1 - ridge) - 0.1 * open * c * c);
      return vec3(u, y, Math.max(0, z) + WAIST_LIFT_MM * (1 - open) ** 3);
    });
  });
  const shut = (row: Vec3[]) => row.map((q) => vec3(q.x * 0.98, q.y * 0.985, 3 + (q.z - 3) * 0.12));
  return solid([shut(rows[0]), ...rows, shut(rows[rows.length - 1])], material);
}

export function napkinParts(how: SettingPiece["fold"], W: number, L: number, H: number, material: MaterialRef, hem = true): Part[] {
  if (how === "ring") return [gathered(W, L * 0.98, material)];
  if (how === "pocket") {
    // Three folds, each stepped down from the one under it: what is slipped in shows above them.
    const d = L * 0.96;
    const steps = [1, 0.72, 0.5];
    return steps.map((s, i) => fold(W * 0.92 - i * 0.8, d * s, 4.6, vec3(0, (d * (1 - s)) / 2, i * 4.4), material, hem && i > 0));
  }
  const h = clamp(H || 12, 8, 12) / 3;
  return [0, 1, 2].map((i) => fold(W - (2 - i) * 1.2, L - (i === 1 ? 3 : 0), h + 0.4, vec3(i === 1 ? 1 : 0, i === 1 ? -1.4 : 0, i * h), material, hem && i === 2));
}
/** The height of a napkin folded this way: what stands on it stands here. */
export const napkinTop = (how: SettingPiece["fold"], H: number): number => (how === "ring" ? WAIST_MM : how === "pocket" ? 14 : clamp(H || 12, 8, 12) + 1.6);

// ── its ring ────────────────────────────────────────────────────────────────────────────────────────

/** A hoop standing on edge about its middle `R` up, its hole along the diner's line: a band's section
 *  (`across` = along the hole, `out` = away from it) carried round. */
function hoop(R: number, section: readonly (readonly [number, number])[], material: MaterialRef, n = 36): Part {
  const rows = Array.from({ length: n + 1 }, (_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return section.map(([y, r]) => vec3(Math.cos(a) * r, y, R + Math.sin(a) * r));
  });
  return solid(rows, material);
}

/** Beads side by side round a circle, as ONE skin that swells and narrows: far off it simplifies to a
 *  plain ring, where a sphere for each bead never gets lighter (scene-forms.ts). `at` places a point `out`
 *  from the middle of the bead's circle and `up` over it, `a` round. */
export function beadedLine(n: number, bead: number, at: (a: number, out: number, up: number) => Vec3, material: MaterialRef): Part {
  const rows = Array.from({ length: n * 4 + 1 }, (_, i) => {
    const r = bead * [0.42, 0.88, 1.04, 0.88][i % 4];
    const a = ((i % (n * 4)) * 2 * Math.PI) / (n * 4);
    return Array.from({ length: 6 }, (_, k) => at(a, Math.cos((k * Math.PI) / 3) * r, Math.sin((k * Math.PI) / 3) * r));
  });
  return solid(rows, material);
}

/** A leaf lying over the band, its tip at `len` along `dir` (−1 or 1). */
function leaf(R: number, dir: number, len: number, wide: number, material: MaterialRef): Part {
  const rows = [0.02, 0.15, 0.35, 0.55, 0.75, 0.9, 0.985].map((t) => {
    const a = Math.PI / 2 - (dir * (t * len - len * 0.12)) / R;
    const half = wide * Math.sin(Math.PI * t ** 0.8) ** 0.8;
    const lift = R + 1.6 + 5 * t * t;
    const at = (v: number, r: number) => vec3(Math.cos(a) * (lift + r), v * half + dir * t * 5, R + Math.sin(a) * (lift + r));
    return [at(-1, 1), at(-0.5, 0.2), at(0, -0.6), at(0.5, 0.2), at(1, 1), at(0.5, 1.4), at(0, 0.7), at(-0.5, 1.4)];
  });
  return solid([point(rows[0]), ...rows, point(rows[rows.length - 1])], material);
}

export function ringParts(form: RingForm, R: number, H: number, material: MaterialRef): Part[] {
  const w = clamp(H * 0.42, R * 0.35, R * 0.85); // half its width
  if (form === "beaded") {
    const bead = clamp(R * 0.15, 2.4, 5);
    const n = Math.max(12, Math.floor((2 * Math.PI * (R - bead)) / (bead * 2.2)));
    const out: Part[] = [hoop(R, [[-bead * 2, R - bead * 1.5], [bead * 2, R - bead * 1.5], [bead * 2, R - bead * 1.05], [-bead * 2, R - bead * 1.05]], material, 24)];
    for (const [row, y] of [-bead, bead].entries())
      out.push(beadedLine(n, bead, (a, o, u) => vec3(Math.cos(a + (row * Math.PI) / n) * (R - bead + o), y + u, R + Math.sin(a + (row * Math.PI) / n) * (R - bead + o)), material));
    return out;
  }
  const t = clamp(R * 0.09, 1.6, 3);
  const thin = form === "band" ? 1 : 0.5;
  const half = w * thin;
  // A band with a rolled lip at each edge and a soft belly: three lines of light, not one flat stripe.
  const band = hoop(
    R,
    [
      [-half, R - t],
      [half, R - t],
      [half + t * 0.35, R - t * 0.4],
      [half, R + t * 0.1],
      [half - t * 0.9, R - t * 0.1],
      [half - t * 1.3, R - t * 0.5],
      [half * 0.4, R - t * 0.12],
      [0, R],
      [-half * 0.4, R - t * 0.12],
      [-half + t * 1.3, R - t * 0.5],
      [-half + t * 0.9, R - t * 0.1],
      [-half, R + t * 0.1],
      [-half - t * 0.35, R - t * 0.4],
    ],
    material,
  );
  if (form === "leaf") return [band, leaf(R, 1, R * 1.15, R * 0.34, material), leaf(R, -1, R * 1.15, R * 0.34, material), { shape: "sphere", r: t * 1.3, at: vec3(0, 0, R * 2 + t), segments: 12, material }];
  if (form === "knot") {
    const k = R * 0.3;
    const loop = (side: number): Part => {
      const path = Array.from({ length: 19 }, (_, i) => {
        const a = (i * 2 * Math.PI) / 18;
        return vec3(side * k * 0.55 + Math.cos(a) * k, Math.sin(a) * k * 0.72, R * 2 + t + side * Math.sin(a) * t * 1.2);
      });
      return { shape: "sweep", path, r: [t * 0.95, t * 0.95], section: "round", at: vec3(0, 0, 0), segments: 8, material };
    };
    return [band, loop(-1), loop(1)];
  }
  return [band];
}

// ── plates and glasses ───────────────────────────────────────────────────────────────────────────────────────────

/** A turned section with its curves drawn as curves: points added along every bend, the sharp corners
 *  (a foot, a lip) kept as they are. */
export function rounded(profile: readonly { r: number; z: number }[], per = 2): { r: number; z: number }[] {
  const p = profile;
  const n = p.length;
  if (n < 4) return [...p];
  const sharp = p.map((q, i) => {
    if (!i || i === n - 1) return true;
    const [ax, az, bx, bz] = [q.r - p[i - 1].r, q.z - p[i - 1].z, p[i + 1].r - q.r, p[i + 1].z - q.z];
    return ax * bx + az * bz < 0.45 * Math.hypot(ax, az) * Math.hypot(bx, bz);
  });
  const out = [{ ...p[0] }];
  for (let i = 0; i + 1 < n; i++) {
    const [a, b, c, d] = [sharp[i] ? p[i] : p[i - 1], p[i], p[i + 1], sharp[i + 1] ? p[i + 1] : p[i + 2]];
    // Each tangent no longer than this stretch asks for: a long neighbour never bows a short one.
    const len = Math.hypot(c.r - b.r, c.z - b.z);
    const turnAt = (u: { r: number; z: number }, v: { r: number; z: number }, w: { r: number; z: number }) => Math.abs(Math.atan2((v.r - u.r) * (w.z - v.z) - (v.z - u.z) * (w.r - v.r), (v.r - u.r) * (w.r - v.r) + (v.z - u.z) * (w.z - v.z)));
    const bends = (sharp[i] ? 0 : turnAt(a, b, c)) + (sharp[i + 1] ? 0 : turnAt(b, c, d)) > 0.2;
    const tan = (u: { r: number; z: number }, v: { r: number; z: number }) => {
      const l = Math.hypot(v.r - u.r, v.z - u.z) || 1;
      return { r: ((v.r - u.r) / l) * len, z: ((v.z - u.z) / l) * len };
    };
    const [s, e] = [tan(a, c), tan(b, d)];
    if (len > 0 && bends)
      for (let k = 1; k < per + 1; k++) {
        const t = k / (per + 1);
        const [h1, h2, h3, h4] = [(1 + 2 * t) * (1 - t) ** 2, t * (1 - t) ** 2, t * t * (3 - 2 * t), t * t * (t - 1)];
        out.push({ r: Math.max(0, b.r * h1 + s.r * h2 + c.r * h3 + e.r * h4), z: b.z * h1 + s.z * h2 + c.z * h3 + e.z * h4 });
      }
    out.push({ ...c });
  }
  return out;
}

/** The soft dark a piece leaves on what it lies on, `w` × `d` its size (./contact.ts): white porcelain on
 *  a white cloth is seen by it. */
export function underneath(w: number, d: number, spread = 1.3): Part {
  const [x, y] = [(w * spread) / 2, (d * spread) / 2];
  return { shape: "plane", outline: { outline: [{ x: -x, y: -y }, { x, y: -y }, { x, y }, { x: -x, y }] }, at: vec3(0, 0, 1.5), material: { ...CONTACT_MATERIAL, laid: true } };
}

/** Clear glass at a place: thin, drawn by its lit lines and its darker outline (components/scene/
 *  cut-crystal.ts), with no transmission pass however many stand in the room. A tinted glass keeps its colour. */
export const drinkingGlass = (own?: MaterialRef): MaterialRef => {
  if (own && own.kind === "glass" && (own.opacity ?? 0) > 0.3) return own;
  return { ...crystalMaterial("#fafcfd"), opacity: 0.28, glass: "clear-wall", thin: true };
};

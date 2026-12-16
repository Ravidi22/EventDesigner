// A SHELL'S WALL AS ONE LATHE (plan docs/superpowers/plans/2026-12-15-part-shapes-5-shells.md Task 3,
// decisions W10–W11). The shell pass (./shell-forms.ts) rebuilds a copy's wall from its form: the new
// outline, its sides, its pleats, its wall's thickness and its two ends — every field the form leaves
// out read off the wall AS BUILT (`wallAsBuilt`), so a smocked shade stays smocked under a new outline and
// a glass hurricane keeps its 2.2 mm wall and its floor.
//
// A wall is a lathe whose profile is one curve about its axis:
//   - a single surface (a cloth shade, wallMm 0): up its outline, from the axis when its bottom is closed
//     and to the axis when its top is;
//   - a wall of a thickness: up the outline, across the top (to the axis when closed, down by the wall),
//     down the outline offset in by the wall, across the floor (when closed) — and, when the bottom is open,
//     back to where it began, so the rim is closed.
// Sides and pleats are alternatives: the room presses pleats (a relief) into a ROUND lathe only, so a
// polygon has none and pleats make the wall round (W10).
//
// Pure: no React, no three, no price. Run: npm run check:scene-shell-wall
import type { ShellPleats, ShellSides } from "@/lib/catalog/part-forms";
import type { RevolvePoint } from "@/lib/catalog/types";
import type { LatheRelief, Part } from "./types";

export type Lathe = Extract<Part, { shape: "lathe" }>;

/** What a wall is as built, in its own frame (mm, z from its bottom). */
export interface WallFacts {
  /** Its outer outline, bottom to top, no point on the axis. */
  outer: RevolvePoint[];
  /** Its thickness (0 = one surface). */
  wallMm: number;
  bottomOpen: boolean;
  topOpen: boolean;
  sides: ShellSides;
  pleats: ShellPleats;
}

const EPS = 1e-6;
/** A point this close to the axis (share of the widest) is ON it. */
const AXIS_SHARE = 0.02;
const r3 = (v: number) => Math.round(v * 1000) / 1000;

/** The sides a lathe is built with: its facets when 4, 6 or 8, else round. */
export function sidesOf(p: Lathe): ShellSides {
  return p.faceted && (p.segments === 4 || p.segments === 6 || p.segments === 8) ? p.segments : 0;
}

/** Its pleats: a fluted relief is pleats — fewer than 28 of them wide, else fine; anything else none. */
export function pleatsOf(p: Lathe): ShellPleats {
  if (p.relief?.kind !== "fluted" || !(p.relief.depthMm > 0)) return "none";
  return p.relief.count < 28 ? "wide" : "fine";
}

/** A primitive as a lathe about its own axis — a cylinder its four corners, a sphere a half circle of 13
 *  points — in the frame of its own `at` (a sphere's lathe stands on its bottom). Null for anything else. */
export function asLathe(p: Part): Lathe | null {
  switch (p.shape) {
    case "lathe":
      return p;
    case "cylinder": {
      if (p.tiltDeg) return null;
      const { tiltDeg: _t, rotDeg: _r, rTop, rBottom, h, ...rest } = p;
      void _t;
      void _r;
      return { ...rest, shape: "lathe", profile: [{ r: 0, z: 0 }, { r: rBottom, z: 0 }, { r: rTop, z: h }, { r: 0, z: h }], segments: p.segments ?? 32 };
    }
    case "sphere": {
      const { r, ...rest } = p;
      const profile = Array.from({ length: 13 }, (_, k) => {
        const a = (k / 12) * Math.PI;
        return { r: r3(r * Math.sin(a)), z: r3(r * (1 - Math.cos(a))) };
      });
      return { ...rest, shape: "lathe", at: { ...p.at, z: p.at.z - r }, profile, segments: p.segments ?? 32 };
    }
    case "box": {
      // A box shade (a fabric cube, a street lamp's head) is a four-sided lathe: its corners w/√2 out, square
      // to the plan (phiStartDeg 45), stretched to its depth (scaleY). Turned a quarter, its sides swap;
      // turned otherwise, or tilted, it is no wall.
      const turn = (((p.rotDeg ?? 0) % 180) + 180) % 180;
      if (p.tiltDeg || (turn > EPS && Math.abs(turn - 90) > EPS)) return null;
      const [w, d] = Math.abs(turn - 90) <= EPS ? [p.d, p.w] : [p.w, p.d];
      const R = r3(w / Math.SQRT2);
      const { rotDeg: _r, tiltDeg: _t, bevelMm: _b, w: _w, d: _d, h, ...rest } = p;
      void _r;
      void _t;
      void _b;
      void _w;
      void _d;
      return { ...rest, shape: "lathe", profile: [{ r: 0, z: 0 }, { r: R, z: 0 }, { r: R, z: h }, { r: 0, z: h }], segments: 4, phiStartDeg: 45, faceted: true, ...(Math.abs(d - w) > EPS ? { scaleY: r3(d / w) } : {}) };
    }
    default:
      return null;
  }
}

/** A wall as built (W11): its outer outline, its thickness, which ends are closed, its sides, its pleats.
 *  A profile that rises and comes back down is a wall of a thickness (a hurricane's 2.2 mm, its floor at
 *  the axis); one that only rises is one surface, closed where it starts or ends on the axis. */
export function wallAsBuilt(p: Lathe): WallFacts {
  const pts = p.profile;
  const R = Math.max(EPS, ...pts.map((q) => q.r));
  const zmin = Math.min(...pts.map((q) => q.z));
  const zmax = Math.max(...pts.map((q) => q.z));
  const H = Math.max(EPS, zmax - zmin);
  const onAxis = (q: RevolvePoint) => q.r <= AXIS_SHARE * R;
  const tol = 0.02 * H;
  // The outer's end: the widest point at the top.
  let m = 0;
  for (let i = 0; i < pts.length; i++) if (pts[i].z >= zmax - tol && (pts[m].z < zmax - tol || pts[i].r > pts[m].r)) m = i;
  const back = pts.slice(m + 1).some((q) => q.z < zmax - 0.1 * H);
  const rel = (q: RevolvePoint) => ({ r: q.r, z: q.z - zmin });
  let outer: RevolvePoint[];
  let wallMm = 0;
  let bottomOpen: boolean;
  let topOpen: boolean;
  if (back) {
    outer = pts.slice(0, m + 1).filter((q) => !onAxis(q)).map(rel);
    const inner = pts.slice(m + 1).filter((q) => !onAxis(q));
    const gaps = inner
      .filter((q) => q.z > zmin + 0.1 * H && q.z < zmax - 0.1 * H)
      .map((q) => outerAt(outer, q.z - zmin) - q.r)
      .filter((g) => g > 0);
    const g = gaps.length ? gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)] : inner.length ? Math.max(0, outerAt(outer, inner[0].z - zmin) - inner[0].r) : 0;
    wallMm = r3(g);
    bottomOpen = !pts.some((q) => onAxis(q) && q.z <= zmin + 0.15 * H);
    topOpen = !pts.some((q) => onAxis(q) && q.z >= zmax - 0.15 * H);
  } else {
    bottomOpen = !onAxis(pts[0]);
    topOpen = !onAxis(pts[pts.length - 1]);
    outer = pts.filter((q) => !onAxis(q)).map(rel);
  }
  if (outer.length < 2) outer = [{ r: R, z: 0 }, { r: R, z: H }];
  return { outer, wallMm, bottomOpen, topOpen, sides: sidesOf(p), pleats: pleatsOf(p) };
}

/** An outline's radius at height z (its own frame), held to its ends. */
export function outerAt(outer: readonly RevolvePoint[], z: number): number {
  if (!outer.length) return 0;
  if (z <= outer[0].z) return outer[0].r;
  for (let i = 1; i < outer.length; i++) {
    if (z <= outer[i].z) {
      const a = outer[i - 1];
      const b = outer[i];
      return b.z - a.z < EPS ? Math.max(a.r, b.r) : a.r + ((b.r - a.r) * (z - a.z)) / (b.z - a.z);
    }
  }
  return outer[outer.length - 1].r;
}

/** The relief of pleats on a wall `r` mm at its widest (W10): fine — today's pleated shade; wide — deep
 *  folds; none — no relief, keeping a rim the wall was built with (a tulip's wavy lip). */
export function pleatRelief(pleats: ShellPleats, r: number, asBuilt: LatheRelief | undefined): LatheRelief | undefined {
  const rim = asBuilt?.rim ? { rim: asBuilt.rim, ...(asBuilt.rimCount !== undefined ? { rimCount: asBuilt.rimCount } : {}), ...(asBuilt.rimDepthMm !== undefined ? { rimDepthMm: asBuilt.rimDepthMm } : {}) } : {};
  if (pleats === "fine") return { kind: "fluted", count: Math.min(90, Math.max(28, Math.round((2 * Math.PI * r) / 22))), depthMm: r3(Math.min(r * 0.1, Math.min(9, Math.max(3.5, r * 0.032)))), ...rim };
  if (pleats === "wide") return { kind: "fluted", count: Math.min(24, Math.max(8, Math.round((2 * Math.PI * r) / 90))), depthMm: r3(Math.min(r * 0.2, Math.min(25, Math.max(6, r * 0.07)))), ...rim };
  return asBuilt?.rim ? { count: asBuilt.count, depthMm: 0, ...rim } : undefined;
}

/** What the form asks of a wall; every field absent = as built. `outer` in mm, z from the wall's bottom. */
export interface WallAsk {
  outer: RevolvePoint[];
  sides?: ShellSides;
  pleats?: ShellPleats;
  wallMm?: number;
  topOpen?: boolean;
  bottomOpen?: boolean;
}

/**
 * A wall's inside face (PR #55 review): every point of the outer line moved IN along its normal by the
 * wall — mitred where the line turns (held to 2× the wall at a sharp turn) — so a sloped stretch (a cone,
 * an empire, a globe's shoulder) is as thick as typed, not w·cos(slope) as an offset straight in made it.
 * Held between `zLo` and `zHi` (an end slides along its stretch to it, so an open rim is cut level), never
 * nearer the axis than 0.5 mm, and never out past the outer line where the outline closes in sharply.
 * Bottom to top, as the outer.
 */
function innerFace(outer: readonly RevolvePoint[], w: number, zLo: number, zHi: number): RevolvePoint[] {
  // Each stretch's outward normal in (r, z): the line runs bottom to top with the outside on its right.
  const normals = outer.slice(1).map((b, i) => {
    const a = outer[i];
    const dr = b.r - a.r;
    const dz = b.z - a.z;
    const len = Math.hypot(dr, dz) || 1;
    return { r: dz / len, z: -dr / len, dr: dr / len, dz: dz / len };
  });
  return outer.map((q, i) => {
    const n0 = normals[Math.max(0, i - 1)];
    const n1 = normals[Math.min(normals.length - 1, i)];
    let mr = n0.r + n1.r;
    let mz = n0.z + n1.z;
    const ml = Math.hypot(mr, mz);
    if (ml < EPS) {
      mr = n1.r;
      mz = n1.z;
    } else {
      mr /= ml;
      mz /= ml;
    }
    const k = Math.min(2, 1 / Math.max(0.5, mr * n1.r + mz * n1.z));
    let r = q.r - w * k * mr;
    let z = q.z - w * k * mz;
    // An end past its bound slides back along its own stretch to it: an open rim is cut level.
    const end = i === 0 ? n1 : i === outer.length - 1 ? n0 : null;
    const bound = z > zHi ? zHi : z < zLo ? zLo : null;
    if (end && bound !== null && Math.abs(end.dz) > EPS) {
      r += ((bound - z) / end.dz) * end.dr;
      z = bound;
    }
    z = Math.min(zHi, Math.max(zLo, z));
    return { r: Math.max(0.5, Math.min(r, outerAt(outer, z))), z };
  });
}

/** The wall rebuilt as ONE lathe (W10–W11), standing where `asBuilt` stood (its `at`, its material, its
 *  `scaleY`, its other fields), its profile from `ask.outer`, every field `ask` leaves out as built. */
export function wallLathe(ask: WallAsk, asBuilt: Lathe): Lathe {
  const was = wallAsBuilt(asBuilt);
  const zmin = Math.min(...asBuilt.profile.map((q) => q.z));
  const outer = ask.outer.filter((q, i, a) => i === 0 || Math.abs(q.z - a[i - 1].z) > EPS || Math.abs(q.r - a[i - 1].r) > EPS);
  const H = Math.max(EPS, outer[outer.length - 1].z - outer[0].z);
  const w = Math.min(ask.wallMm ?? was.wallMm, 0.45 * Math.max(...outer.map((q) => q.r)), 0.45 * H);
  const topOpen = ask.topOpen ?? was.topOpen;
  const bottomOpen = ask.bottomOpen ?? was.bottomOpen;
  // Sides and pleats are alternatives: a stated polygon has no pleats; stated pleats make it round.
  const pleatsAsked = ask.pleats !== undefined && ask.pleats !== "none";
  const sides: ShellSides = ask.sides !== undefined ? ask.sides : pleatsAsked ? 0 : was.sides;
  const pleats: ShellPleats = sides ? "none" : (ask.pleats ?? was.pleats);
  const z0 = outer[0].z;
  const z1 = outer[outer.length - 1].z;
  let profile: RevolvePoint[];
  if (w > EPS) {
    const inner = innerFace(outer, w, bottomOpen ? z0 : z0 + w, topOpen ? z1 : z1 - w).reverse();
    profile = [
      ...(bottomOpen ? [] : [{ r: 0, z: z0 }]),
      ...outer,
      ...(topOpen ? [] : [{ r: 0, z: z1 }, { r: 0, z: z1 - w }]),
      ...inner,
      ...(bottomOpen ? [outer[0]] : [{ r: 0, z: z0 + w }]),
    ];
  } else {
    profile = [...(bottomOpen ? [] : [{ r: 0, z: z0 }]), ...outer, ...(topOpen ? [] : [{ r: 0, z: z1 }])];
  }
  profile = profile
    .map((q) => ({ r: r3(q.r), z: r3(q.z + zmin) }))
    .filter((q, i, a) => i === 0 || q.r !== a[i - 1].r || q.z !== a[i - 1].z);
  const out: Lathe = { ...asBuilt, profile };
  const widest = Math.max(...outer.map((q) => q.r));
  if (ask.sides !== undefined || pleatsAsked) {
    // The form says how the wall goes round: a polygon, or round with its pleats.
    delete out.relief;
    delete out.phiStartDeg;
    delete out.faceted;
    if (sides) {
      out.segments = sides;
      out.phiStartDeg = 180 / sides;
      out.faceted = true;
    } else {
      out.segments = was.sides ? 48 : (asBuilt.segments ?? 48);
      const relief = pleatRelief(pleats, widest, asBuilt.relief);
      if (relief) out.relief = relief;
    }
  } else if (ask.pleats === "none") {
    // No pleats: the relief goes (a rim it had stays); the facets stay as built.
    delete out.relief;
    const relief = pleatRelief("none", widest, asBuilt.relief);
    if (relief) out.relief = relief;
  }
  // Nothing said of its sides or pleats: segments, facets and relief exactly as built.
  return out;
}

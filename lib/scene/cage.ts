// An OPEN FRAME turned to a profile (2026-11-25, the supplier gaps round 3 — spec §5): a wire cage, a
// geometric pendant, a bamboo or rope shade. Where a closed lathe hides the bulb and the light, a cage
// is RIBS running up the profile and RINGS across it, in the piece's material — the bulb inside is
// seen, and the light comes out between the wires. Read for a pendant's shade and a lamp's shade when
// their `shade` piece is `open` (lib/catalog/pieces.ts).
import type { MaterialRef, Part, Vec3 } from "./types";
import { vec3 } from "./types";

const deg = (rad: number) => (rad * 180) / Math.PI;

/** A round bar from `a` to `c` (body frame): a cylinder standing on `a`, turned toward `c` on the
 *  plan and leaned to reach it (types.ts tiltDeg: the top toward its own +y after rotDeg). */
export function rod(a: Vec3, c: Vec3, r: number, material: MaterialRef, segments = 6): Part {
  const dx = c.x - a.x;
  const dy = c.y - a.y;
  const dz = c.z - a.z;
  const len = Math.max(1, Math.hypot(dx, dy, dz));
  const across = Math.hypot(dx, dy);
  const p: Part = { shape: "cylinder", rTop: r, rBottom: r, h: len, at: a, segments, material };
  if (across > 1e-6) {
    p.rotDeg = deg(Math.atan2(dy, dx)) - 90;
    p.tiltDeg = deg(Math.atan2(across, dz));
  } else if (dz < 0) p.tiltDeg = 180;
  return p;
}

/** How thick a cage's wire is for a frame of widest radius `R` (mm): a fine wire on a small pendant,
 *  a bamboo stick on a big shade (the hard pass of 2026-11-26: at 1.6 mm a ⌀40 bamboo egg's dark
 *  strips vanished into the sky — a strip is 3–5 mm wide). */
export const wireOf = (R: number): number => Math.min(5, Math.max(1.5, R * 0.014));

/** The cage of `profile` (mm, bottom to top, r ≥ 0) standing at `at`: `ribs` meridians each a run of
 *  rods from point to point, and a ring at every point whose radius is more than a few wires — the
 *  bottom and top rims, the waist. A point on the axis closes the ribs there (a globe's bottom). */
export function cageParts(profile: readonly { r: number; z: number }[], at: Vec3, ribs: number, wire: number, material: MaterialRef): Part[] {
  const out: Part[] = [];
  const n = Math.max(3, Math.round(ribs));
  if (profile.length < 2) return out;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    for (let i = 1; i < profile.length; i++) {
      const p = profile[i - 1];
      const q = profile[i];
      out.push(rod(vec3(at.x + p.r * c, at.y + p.r * s, at.z + p.z), vec3(at.x + q.r * c, at.y + q.r * s, at.z + q.z), wire, material, 5));
    }
  }
  for (const p of profile) if (p.r > wire * 3) out.push({ shape: "torus", r: p.r, tube: wire, at: vec3(at.x, at.y, at.z + p.z), segments: 40, material });
  return out;
}

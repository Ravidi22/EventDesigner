// THE SHELL PASS — a shell part takes its own shape and size (plan docs/superpowers/plans/2026-12-15-part-
// shapes-5-shells.md Task 4, decisions W3–W16; spec docs/superpowers/specs/2026-12-08-part-shapes-design.md
// §3 "shell → a lathe wall with sides, pleats and open ends"). The fifth pass of `withForms` (./part-
// forms.ts), after the cut pass: what rides an arm (an arm shade, a wind guard, a candle's shade) is where
// the rod pass put it, and a chair's seat is what the cut pass made of it.
//
// Every COPY of a reshaped or sized shell part (./shell-copies.ts) is redrawn in place:
//  - its WALL is rebuilt as one lathe (./shell-wall.ts) from the new outline — the form's (fractions of
//    the copy's widest and height), else as built — with the form's sides, pleats, wall and ends, every
//    one it leaves out as built; a lamp's inside face follows the wall;
//  - every other primitive of the copy — what is drawn on it (trim, fringe, bands, ribs, tassels) and, in
//    a copy of pieces, every piece (wires, slats, rattan, feathers) — BENDS with the outline: moved out
//    from the axis by the new radius over the old at its height (W5);
//  - a SIZE is the same bend (W12): the radius scaled from its bottom's ratio to its top's (a globe's by its
//    widest), the height about the copy's ANCHOR — a standing shell (a lamp shade, an arm shade, a candle's
//    shade, a wind guard) keeps its bottom and lifts what sits on its top (a lamp's finial, and what sits
//    on that); a hanging one (globes, a drum, a skirt — and a shade of a standing kind whose COPY hangs
//    from an arm: LISA's drum, the rope-arc's, an architect lamp's cone, a sconce's coolie) keeps its top.
// A CHAIR'S SKIRT follows its seat (W14): when the seat is cut, or the skirt is given pleats, or a skirt
// built as a ribbon (which cannot flare) is given an outline, it is rebuilt as ONE sheet from the seat's
// edge — the cut seat's outline where the seat is cut — down to its hem, flared by the outline, waved by
// its pleats (a sheet's own hem — San Tropez's scallops — kept, and no pleats unless asked). A skirt
// built as a sheet given only an outline or a length bends.
// What is tagged a shell but is none of it (`Part.notShell` — a הידורית's cup, a floating bowl, a lantern's
// panes, a pendant's tassel) is left as built (W13).
//
// A request the pass changed takes `${key}:w:${hash}` (W15). No shell form, no shell size and no cut seat
// under a skirt = the SAME build object (`check:item-parity`).
//
// Pure: no React, no three, no price. Run: npm run check:scene-shell-forms
import type { PartKey } from "@/lib/catalog/part-registry";
import { shellProfileOf, shellSidesOf, takesOutline, type PartForm, type ShellPleats } from "@/lib/catalog/part-forms";
import type { PartSize } from "@/lib/catalog/part-sizes";
import type { SymbolKind } from "@/lib/catalog/symbols";
import type { RevolvePoint } from "@/lib/catalog/types";
import type { Point } from "@/lib/design-document/types";
import { flatOutline, partBox, partSamples } from "@/lib/build-sheet/solids";
import type { InstanceRequest, ItemBuild } from "./collect";
import { hashOf } from "./part-forms";
import { bentPart, copyOutline, END_SHARE, endRadii, oldRadius, shellCopies, type Bend, type CopyKeys, type ShellCopy } from "./shell-copies";
import { asLathe, outerAt, wallAsBuilt, wallLathe } from "./shell-wall";
import { vec3, type Part, type Vec3 } from "./types";

/** How a shell part is read off a build of its kind, and where it holds when it is sized. */
interface ShellRole {
  own: readonly PartKey[];
  wallKeys?: readonly PartKey[];
  innerKey?: PartKey;
  riders?: readonly PartKey[];
  anchor: "bottom" | "top";
}
const ROLES: Partial<Record<SymbolKind, Record<PartKey, ShellRole>>> = {
  lamp: { shade: { own: ["shade.outside", "shade.inside", "shade"], wallKeys: ["shade.outside", "shade"], innerKey: "shade.inside", riders: ["trim", "fringe"], anchor: "bottom" } },
  chandelier: {
    armShades: { own: ["armShades"], anchor: "bottom" },
    drum: { own: ["drum"], anchor: "top" },
    globes: { own: ["globes"], anchor: "top" },
  },
  candlestick: {
    guards: { own: ["guards"], anchor: "bottom" },
    shades: { own: ["shades"], anchor: "bottom" },
  },
  chair: { skirt: { own: ["skirt"], anchor: "top" } },
};

/** The shell parts of a kind — each one ROLES reads (a lamp's shade; a chandelier's arm shades, drum and
 *  globes…). */
export const shellPartsOf = (kind: SymbolKind | null | undefined): PartKey[] => Object.keys((kind && ROLES[kind]) || {});

/** How the copies of shell part `key` of `kind` are read (./shell-copies.ts) — null for a part that is no
 *  shell. The editor reads the build the same way (./pieces.ts shellParts). */
export function shellKeysOf(kind: SymbolKind | null | undefined, key: PartKey): CopyKeys | null {
  const role = kind ? ROLES[kind]?.[key] : undefined;
  if (!role) return null;
  return {
    piece: key,
    own: role.own,
    ...(role.wallKeys ? { wallKeys: role.wallKeys } : {}),
    ...(role.innerKey ? { innerKey: role.innerKey } : {}),
    ...(role.riders ? { riders: role.riders } : {}),
  };
}

/** How near (mm) a part must come to a copy's end to touch it, for the anchor and the lift. */
const TOUCH_END_MM = 12;
/** What never holds a shell up from below, whatever it touches: what HANGS under it (a finial's drop,
 *  fringe, trim, a bare bulb under a coolie). */
const HANGERS: ReadonlySet<string> = new Set(["finial", "fringe", "trim", "bulb"]);

/**
 * Whether a copy HANGS (PR #55 review): something not of it reaches its top near its axis from outside
 * it — an arm's end, a drop rod, a crook a little over it — and nothing holds it from below near its
 * axis: no stem or leg rising into it, no plinth under its foot. On the supplier rows: LISA's drum, the
 * rope-arc's drum, basket and dome, UNITY's globes and lanterns, the gooseneck's globes, the Moroccan
 * lantern, the double empire's baskets, the architect spider's cones and the sconces' coolies. A lamp's
 * shade with a finial on top stands on its stem; a tripod's shade on its hub.
 */
function hangs(parts: readonly Part[], c: ShellCopy, own: readonly PartKey[]): boolean {
  const axisR = Math.max(25, 0.35 * c.r);
  const H = c.z1 - c.z0;
  const T = TOUCH_END_MM;
  const nearAxis = (q: { x: number; y: number }) => Math.hypot(q.x - c.x, q.y - c.y) <= axisR;
  const mine = new Set(c.indices);
  let above = false;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (mine.has(i) || (p.piece !== undefined && own.includes(p.piece))) continue;
    const box = partBox(p);
    if (!box) continue;
    const coversAxis = box.min.x <= c.x && box.max.x >= c.x && box.min.y <= c.y && box.max.y >= c.y;
    // Held from below: rising from under its foot into it (a stem, a leg's top at the hub), or a plinth
    // its foot stands on — never what hangs under it.
    if (box.min.z < c.z0 - T && !(p.piece && HANGERS.has(p.piece))) {
      const narrow = box.max.x - box.min.x <= 2 * axisR && box.max.y - box.min.y <= 2 * axisR;
      if (coversAxis && (Math.abs(box.max.z - c.z0) <= T || (narrow && box.max.z > c.z0 + T))) return false;
      if (box.max.z >= c.z0 - T && partSamples(p).some((q) => nearAxis(q) && q.z >= c.z0 - T && q.z <= c.z0 + H / 2)) return false;
    }
    // Held at its top: it reaches the top near the axis (an arm's end may sit a little inside it) from
    // OUTSIDE the shell — over it, or out past its rim on the plan (an architect arm rising to its cone).
    if (above) continue;
    const outside = box.max.z > c.z1 + T || Math.max(Math.abs(box.min.x - c.x), Math.abs(box.max.x - c.x), Math.abs(box.min.y - c.y), Math.abs(box.max.y - c.y)) > c.r + T;
    if (outside && partSamples(p).some((q) => nearAxis(q) && q.z <= c.z1 + Math.max(T, 0.25 * H) && q.z >= c.z1 - Math.max(T, 0.2 * H))) above = true;
  }
  return above;
}

/** Where a sized copy holds: its bottom (it stands) or its top (it hangs) — a part that stands by its
 *  kind (a lamp's shade, an arm shade) hangs where its copy hangs from an arm. */
function anchorOf(kind: SymbolKind, key: PartKey, parts: readonly Part[], c: ShellCopy, own: readonly PartKey[]): "bottom" | "top" {
  const anchor = ROLES[kind]?.[key]?.anchor ?? "bottom";
  return anchor === "bottom" && hangs(parts, c, own) ? "top" : anchor;
}

/** A sized part's scales: its height (kz) and its radius at the bottom (kb) and the top (kt). */
interface Scales {
  kz: number;
  kb: number;
  kt: number;
}
const ONE: Scales = { kz: 1, kb: 1, kt: 1 };
const EPS = 1e-6;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const positive = (v: number) => (Number.isFinite(v) && v > EPS ? v : 1);

/** An outline with a point added at each height of `at` (fractions) that it has none at — on its line. */
function withKnots(pts: readonly RevolvePoint[], at: readonly number[]): RevolvePoint[] {
  const out = [...pts];
  for (const z of at) {
    if (out.some((q) => Math.abs(q.z - z) < 1e-4)) continue;
    const i = out.findIndex((q) => q.z > z);
    if (i <= 0) continue;
    out.splice(i, 0, { r: outerAt(out, z), z });
  }
  return out;
}

/** What the form and the size ask of one shell part. */
interface Ask {
  key: PartKey;
  form?: PartForm;
  size?: PartSize;
  profile: RevolvePoint[] | null;
}

/** The copy's new outline radius over its widest, at fraction t of its height: the form's outline, else
 *  null (as built). */
const fracOf = (ask: Ask) => (ask.profile ? (t: number) => outerAt(ask.profile!, t) : null);

/** A part's scales, read off its FIRST copy as the form leaves it (as Plan 3 reads a turned part's): the
 *  typed height over the frame's height, the typed ⌀s over the outline's ends (`endRadii` — the widest
 *  within a tenth of the height from each end) — a globe's ⌀ over its widest, for both. A field not typed
 *  = 1. */
function scalesOf(parts: readonly Part[], c: ShellCopy, keys: CopyKeys, ask: Ask): Scales {
  const s = ask.size;
  if (!s) return ONE;
  const H = c.z1 - c.z0;
  const frac = fracOf(ask);
  const R0 = oldRadius(parts, c, keys.own);
  const rAt = (t: number) => (frac ? frac(t) * c.r : R0(c.z0 + t * H));
  const kz = s.heightMm !== undefined && H > EPS ? positive(s.heightMm / H) : 1;
  if (s.diameterMm !== undefined) {
    let widest = 0;
    for (let k = 0; k <= 48; k++) widest = Math.max(widest, rAt(k / 48));
    const kr = widest > EPS ? positive(s.diameterMm / 2 / widest) : 1;
    return { kz, kb: kr, kt: kr };
  }
  const ends = endRadii(rAt);
  const kb = s.bottomDiameterMm !== undefined ? positive(s.bottomDiameterMm / 2 / Math.max(EPS, ends.bottom)) : 1;
  const kt = s.topDiameterMm !== undefined ? positive(s.topDiameterMm / 2 / Math.max(EPS, ends.top)) : 1;
  return { kz, kb, kt };
}

/** The height map of a copy sized by kz about its anchor: the frame stretched, what lies past its moving
 *  end moved with it, what lies past its fixed end left. */
function zMapOf(c: ShellCopy, kz: number, anchor: "bottom" | "top"): (z: number) => number {
  if (Math.abs(kz - 1) < EPS) return (z) => z;
  const H = c.z1 - c.z0;
  if (anchor === "bottom") return (z) => (z <= c.z0 ? z : z >= c.z1 ? z + H * (kz - 1) : c.z0 + (z - c.z0) * kz);
  return (z) => (z >= c.z1 ? z : z <= c.z0 ? z - H * (kz - 1) : c.z1 - (c.z1 - z) * kz);
}

const PLEAT_WAVE: Record<ShellPleats, { pleatMm: number; amplitudeMm: number }> = { none: { pleatMm: 0, amplitudeMm: 0 }, fine: { pleatMm: 70, amplitudeMm: 9 }, wide: { pleatMm: 120, amplitudeMm: 18 } };
/** The most columns a rebuilt skirt has. */
const SKIRT_COLUMNS = 360;
const SKIRT_ROWS = 8;

/** The seat's edge on the plan, as the build has it: the cut seat's outline (the cut pass's extrude), else
 *  the skirt's own top — a ribbon's path, a sheet's highest row. Absolute, a closed loop, unrepeated. */
function seatEdge(parts: readonly Part[], c: ShellCopy, seatCut: boolean): Point[] | null {
  if (seatCut) {
    const seat = parts.find((p): p is Extract<Part, { shape: "extrude" }> & Part => p.shape === "extrude" && p.piece === "seat" && !!p.cutFrame);
    if (seat) {
      const a = ((seat.rotDeg ?? 0) * Math.PI) / 180;
      const cs = Math.cos(a);
      const sn = Math.sin(a);
      return flatOutline(seat.outline).map((q) => ({ x: seat.at.x + q.x * cs - q.y * sn, y: seat.at.y + q.x * sn + q.y * cs }));
    }
  }
  for (const i of c.indices) {
    const p = parts[i];
    if (p.shape === "ribbon") return p.path.map((q) => ({ x: p.at.x + q.x, y: p.at.y + q.y }));
    if (p.shape === "sheet" && p.rows.length) {
      const top = p.rows.reduce((a, r) => (Math.max(...r.map((q) => q.z)) > Math.max(...a.map((q) => q.z)) ? r : a));
      return top.map((q) => ({ x: p.at.x + q.x, y: p.at.y + q.y }));
    }
  }
  return null;
}

/** A closed loop resampled every `step` mm, at most SKIRT_COLUMNS points, the first repeated at the end. */
function resampledLoop(pts: readonly Point[], step: number): Point[] {
  const loop = pts.length > 1 && Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) < 0.5 ? pts.slice(0, -1) : pts.slice();
  if (loop.length < 3) return [...loop, loop[0]];
  let total = 0;
  for (let i = 0; i < loop.length; i++) total += Math.hypot(loop[(i + 1) % loop.length].x - loop[i].x, loop[(i + 1) % loop.length].y - loop[i].y);
  const n = Math.max(loop.length, Math.min(SKIRT_COLUMNS, Math.round(total / Math.max(1, step))));
  const out: Point[] = [];
  let seg = 0;
  let segStart = 0;
  for (let k = 0; k < n; k++) {
    const s = (k / n) * total;
    for (;;) {
      const a = loop[seg % loop.length];
      const b = loop[(seg + 1) % loop.length];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (s <= segStart + len || seg >= loop.length - 1) {
        const f = len > EPS ? clamp((s - segStart) / len, 0, 1) : 0;
        out.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
        break;
      }
      segStart += len;
      seg++;
    }
  }
  return [...out, out[0]];
}

/** A sheet skirt's drop (its top to its hem, mm) at each angle about the middle of its top — its
 *  scallops' lobes (PR #55 review: a rebuilt San Tropez skirt kept one length and lost them). */
function hemOf(sheet: Extract<Part, { shape: "sheet" }>): ((angle: number) => number) | null {
  const rows = sheet.rows;
  if (rows.length < 2 || rows.some((r) => r.length !== rows[0].length) || rows[0].length < 3) return null;
  const topOf = (r: readonly Vec3[]) => r.reduce((a, q) => a + q.z, 0) / r.length;
  const top = rows.reduce((a, r) => (topOf(r) > topOf(a) ? r : a));
  const bottom = rows.reduce((a, r) => (topOf(r) < topOf(a) ? r : a));
  const cx = top.reduce((a, q) => a + q.x, 0) / top.length;
  const cy = top.reduce((a, q) => a + q.y, 0) / top.length;
  const cols = top
    .map((q, i) => ({ a: Math.atan2(q.y - cy, q.x - cx), d: Math.max(0, q.z - bottom[i].z) }))
    .sort((p, q) => p.a - q.a);
  return (angle) => {
    const a = Math.atan2(Math.sin(angle), Math.cos(angle));
    const j = cols.findIndex((q) => q.a >= a);
    const hi = cols[j < 0 ? 0 : j];
    const lo = cols[j <= 0 ? cols.length - 1 : j - 1];
    let span = hi.a - lo.a;
    let at = a - lo.a;
    if (span <= 0) span += 2 * Math.PI;
    if (at < 0) at += 2 * Math.PI;
    return lo.d + (hi.d - lo.d) * clamp(span > EPS ? at / span : 0, 0, 1);
  };
}

/** A skirt rebuilt as one sheet (W14): from the seat's edge at its top down to its hem, flared by the
 *  outline, waved by its pleats — in the first skirt primitive's material, seen from both sides. */
function skirtSheet(parts: readonly Part[], c: ShellCopy, ask: Ask, scales: Scales, seatCut: boolean): Part | null {
  const edge = seatEdge(parts, c, seatCut);
  if (!edge || edge.length < 3) return null;
  const first = parts[c.indices.find((i) => parts[i].piece === "skirt") ?? c.indices[0]];
  const ribbon = c.indices.map((i) => parts[i]).find((p): p is Extract<Part, { shape: "ribbon" }> & Part => p.shape === "ribbon");
  const sheet = ribbon ? undefined : c.indices.map((i) => parts[i]).find((p): p is Extract<Part, { shape: "sheet" }> & Part => p.shape === "sheet" && p.piece === "skirt");
  // Its pleats: the form's, else a ribbon's own; a sheet (San Tropez's scallops) has none unless asked.
  const wave = ask.form?.pleats ? PLEAT_WAVE[ask.form.pleats] : ribbon ? { pleatMm: ribbon.pleatMm ?? 0, amplitudeMm: ribbon.amplitudeMm ?? 0 } : PLEAT_WAVE.none;
  // A sheet's own hem: its drop at each angle about its middle, as built (its scallops' lobes).
  const hem = sheet ? hemOf(sheet) : null;
  const loop = resampledLoop(edge, wave.pleatMm > 0 ? Math.min(15, wave.pleatMm / 6) : 15);
  const cx = (Math.min(...loop.map((q) => q.x)) + Math.max(...loop.map((q) => q.x))) / 2;
  const cy = (Math.min(...loop.map((q) => q.y)) + Math.max(...loop.map((q) => q.y))) / 2;
  // The wave: whole pleats round the edge, each its pleat's length.
  let total = 0;
  for (let i = 1; i < loop.length; i++) total += Math.hypot(loop[i].x - loop[i - 1].x, loop[i].y - loop[i - 1].y);
  const pleats = wave.pleatMm > 0 ? Math.max(3, Math.round(total / wave.pleatMm)) : 0;
  let s = 0;
  const cols = loop.map((q, i) => {
    if (i > 0) s += Math.hypot(q.x - loop[i - 1].x, q.y - loop[i - 1].y);
    const d = Math.hypot(q.x - cx, q.y - cy) || 1;
    const w = pleats ? wave.amplitudeMm * Math.sin((2 * Math.PI * pleats * s) / (total || 1)) : 0;
    // Its length here: the sheet's own drop at this angle where it had a hem of its own, else its length.
    const L = Math.max(10, (hem ? hem(Math.atan2(q.y - cy, q.x - cx)) : c.z1 - c.z0) * scales.kz);
    return { dx: q.x - cx, dy: q.y - cy, nx: (q.x - cx) / d, ny: (q.y - cy) / d, w, L };
  });
  const frac = fracOf(ask);
  const ts = [...new Set([...Array.from({ length: SKIRT_ROWS + 1 }, (_, k) => k / SKIRT_ROWS), ...(ask.profile?.map((q) => q.z) ?? [])])].sort((a, b) => a - b);
  const rows: Vec3[][] = ts.map((t) => {
    const f = frac ? frac(t) : 1;
    // The wave fades to nothing at the seat's edge, full at the hem.
    const fade = 1 - t;
    return cols.map((q) => vec3(Math.round((q.dx * f + q.nx * q.w * fade) * 1e4) / 1e4, Math.round((q.dy * f + q.ny * q.w * fade) * 1e4) / 1e4, Math.round((c.z1 - (1 - t) * q.L) * 1e4) / 1e4));
  });
  return { shape: "sheet", rows, at: vec3(cx, cy, 0), material: { ...(first.material ?? { colour: "#ffffff", kind: "fabric" }), twoSided: true }, piece: "skirt" };
}

/** A copy AS BUILT, before the pass redraws it (Part.shellAsBuilt): its outline in fractions, and its
 *  wall's sides, pleats, ends and thickness — a copy of pieces round, unpleated, open, no wall — read as
 *  the editor's card reads a build (./pieces.ts shellParts). */
function shellFactsOf(parts: readonly Part[], c: ShellCopy, own: readonly PartKey[]): NonNullable<Part["shellAsBuilt"]> {
  const asL = c.wall !== null ? asLathe(parts[c.wall]) : null;
  const was = asL ? wallAsBuilt(asL) : null;
  return {
    outline: copyOutline(parts, c, own),
    sides: was?.sides ?? 0,
    pleats: was?.pleats ?? "none",
    topOpen: was?.topOpen ?? true,
    bottomOpen: was?.bottomOpen ?? true,
    wallMm: was?.wallMm ?? 0,
  };
}

/**
 * What a standing shell sized taller carries up with its top (PR #55 review): what SITS on its old top —
 * on its plan within its radius, its foot at the top (to TOUCH_END_MM) and no lower than the shell's
 * middle (a lamp's finial, a harp's ring), never what rises through it from below — and, in turn, what
 * sits on anything so lifted (a finial's tip). Not whatever is higher up over its footprint: another
 * tier, a cord, a canopy stay. Each index → the rise it takes.
 */
function liftedOver(parts: readonly Part[], skip: ReadonlySet<number>, lifts: readonly { x: number; y: number; r: number; z1: number; dz: number }[]): Map<number, number> {
  const out = new Map<number, number>();
  if (!lifts.length) return out;
  const T = TOUCH_END_MM;
  const boxes = parts.map((p, i) => (skip.has(i) ? null : partBox(p)));
  const queue: number[] = [];
  boxes.forEach((b, i) => {
    if (!b) return;
    const cx = (b.min.x + b.max.x) / 2;
    const cy = (b.min.y + b.max.y) / 2;
    const l = lifts.find((l) => Math.hypot(cx - l.x, cy - l.y) <= l.r && b.min.z <= l.z1 + T && b.max.z >= l.z1 && b.min.z >= l.z1 - Math.max(T, (b.max.z - b.min.z) / 2));
    if (l && Math.abs(l.dz) > EPS) {
      out.set(i, l.dz);
      queue.push(i);
    }
  });
  // What sits on a lifted part rides with it.
  while (queue.length) {
    const j = queue.pop()!;
    const bj = boxes[j]!;
    boxes.forEach((b, i) => {
      if (!b || out.has(i)) return;
      const overlaps = b.min.x <= bj.max.x && b.max.x >= bj.min.x && b.min.y <= bj.max.y && b.max.y >= bj.min.y;
      if (overlaps && b.min.z >= bj.max.z - T && b.min.z <= bj.max.z + T) {
        out.set(i, out.get(j)!);
        queue.push(i);
      }
    });
  }
  return out;
}

/** One list's copies of every asked part redrawn (or the same list when nothing changed); `used` gathers
 *  the parts it changed. */
function shelledList(parts: Part[], kind: SymbolKind, asks: readonly Ask[], scales: ReadonlyMap<PartKey, Scales>, seatCut: boolean, used: Set<PartKey>): Part[] {
  let out = parts;
  for (const ask of asks) {
    const keys = shellKeysOf(kind, ask.key)!;
    const copies = shellCopies(out, keys);
    if (!copies.length) continue;
    const sc = scales.get(ask.key) ?? ONE;
    const replace = new Map<number, Part>();
    const drop = new Set<number>();
    // r 1 of each copy's form, in mm — stamped on what it redraws (Part.shellR) for the editor's drawing.
    const unit = new Map<number, number>();
    // Each redrawn copy as built, on its first redrawn primitive (Part.shellAsBuilt) for the editor's card.
    const facts = new Map<number, NonNullable<Part["shellAsBuilt"]>>();
    const lifts: { x: number; y: number; r: number; z1: number; dz: number }[] = [];
    for (const c of copies) {
      const H = Math.max(EPS, c.z1 - c.z0);
      const anchor = Math.abs(sc.kz - 1) > EPS ? anchorOf(kind, ask.key, out, c, keys.own) : "bottom";
      const zMap = zMapOf(c, sc.kz, anchor);
      // Read lazily — `out` is not changed until every copy is done.
      const asBuilt = () => shellFactsOf(out, c, keys.own);
      // ── a chair's skirt: rebuilt from its seat's edge where it must be (W14) ──
      if (ask.key === "skirt") {
        const ribbon = c.indices.some((i) => out[i].shape === "ribbon");
        if (seatCut || ask.form?.pleats !== undefined || (ribbon && !!ask.profile)) {
          const sheet = skirtSheet(out, c, ask, sc, seatCut);
          if (sheet) {
            const own = c.indices.filter((i) => out[i].piece === "skirt");
            replace.set(own[0], sheet);
            facts.set(own[0], asBuilt());
            for (const i of own.slice(1)) drop.add(i);
            used.add(ask.key);
            continue;
          }
        }
      }
      const R0 = oldRadius(out, c, keys.own);
      const frac = fracOf(ask);
      // The radius scale: the bottom's over its end tenth, the top's over its, blended between — so a typed
      // ⌀ is met where it is measured (endRadii).
      const sAt = (t: number) => sc.kb + (sc.kt - sc.kb) * clamp((t - END_SHARE) / (1 - 2 * END_SHARE), 0, 1);
      const tOf = (z: number) => clamp((z - c.z0) / H, 0, 1);
      const bend: Bend = {
        x: c.x,
        y: c.y,
        k: (z) => {
          const zc = clamp(z, c.z0, c.z1);
          const t = tOf(zc);
          const want = (frac ? frac(t) * c.r : R0(zc)) * sAt(t);
          // R0 is floored at 5 % of the widest (oldRadius) and the new outline held to 1.5 of it, so a point
          // inside the old outline lands inside the new one; the clamp only keeps the numbers finite.
          return clamp(want / R0(zc), 0.01, 50);
        },
        zMap,
        r0: (z) => R0(clamp(z, c.z0, c.z1)),
      };
      // ── the wall, rebuilt ──
      if (c.wall !== null) {
        const asL = asLathe(out[c.wall]);
        if (asL) {
          const was = wallAsBuilt(asL);
          // In fractions (r of the widest, z of the height), with a point where the scale turns.
          const unitOutline = ask.profile ?? was.outer.map((q) => ({ r: q.r / c.r, z: q.z / H }));
          const knotted = Math.abs(sc.kb - sc.kt) > EPS ? withKnots(unitOutline, [END_SHARE, 1 - END_SHARE]) : unitOutline;
          const outer: RevolvePoint[] = knotted.map((q) => ({ r: q.r * c.r * sAt(q.z), z: q.z * H * sc.kz }));
          const f = ask.form;
          const sides = shellSidesOf(kind, ask.key, f);
          const rebuilt = wallLathe(
            {
              outer,
              ...(sides !== undefined ? { sides } : {}),
              ...(f?.pleats !== undefined ? { pleats: f.pleats } : {}),
              ...(f?.wallMm !== undefined ? { wallMm: f.wallMm } : {}),
              ...(f?.topOpen !== undefined ? { topOpen: f.topOpen } : {}),
              ...(f?.bottomOpen !== undefined ? { bottomOpen: f.bottomOpen } : {}),
            },
            asL,
          );
          const dz0 = zMap(c.z0) - c.z0;
          const wall: Part = { ...rebuilt, at: vec3(rebuilt.at.x, rebuilt.at.y, Math.round((rebuilt.at.z + dz0) * 1e4) / 1e4) };
          replace.set(c.wall, wall);
          if (c.inner !== null) {
            const inner = out[c.inner];
            replace.set(c.inner, { ...wall, ...(inner.material ? { material: inner.material } : {}), piece: inner.piece });
          }
        }
      }
      for (const i of c.indices) {
        if (i === c.wall || i === c.inner) continue;
        const next = bentPart(out[i], bend);
        if (next !== out[i]) replace.set(i, next);
      }
      for (const i of c.indices) unit.set(i, Math.round(c.r * ((sc.kb + sc.kt) / 2) * 1e4) / 1e4);
      const firstRedrawn = c.indices.find((i) => replace.has(i));
      if (firstRedrawn !== undefined) facts.set(firstRedrawn, asBuilt());
      if (replace.size) used.add(ask.key);
      if (anchor === "bottom" && Math.abs(sc.kz - 1) > EPS) lifts.push({ x: c.x, y: c.y, r: c.r, z1: c.z1, dz: zMap(c.z1) - c.z1 });
    }
    if (!replace.size && !drop.size) continue;
    const inCopy = new Set(copies.flatMap((c) => c.indices));
    const raised = liftedOver(out, inCopy, lifts);
    const next: Part[] = [];
    out.forEach((p, i) => {
      if (drop.has(i)) return;
      let q = replace.get(i) ?? p;
      if (q !== p && unit.has(i)) q = { ...q, shellR: unit.get(i) };
      const fact = facts.get(i);
      if (fact && q !== p) q = { ...q, shellAsBuilt: p.shellAsBuilt ?? fact };
      const dz = raised.get(i);
      if (dz !== undefined) q = { ...q, at: vec3(q.at.x, q.at.y, Math.round((q.at.z + dz) * 1e4) / 1e4) };
      next.push(q);
    });
    out = next;
  }
  return out;
}

/**
 * The build with every shell part that has a form or a size redrawn (W3–W16) — loose and in every
 * instanced request (a request that changed keyed `:w:${hash}`) — and a chair's skirt following a cut
 * seat. The SAME object when nothing applies.
 */
export function shellPass(b: ItemBuild, kind: SymbolKind, forms: Record<PartKey, PartForm> | undefined, sizes: ReadonlyMap<PartKey, PartSize> | undefined): ItemBuild {
  const roles = ROLES[kind];
  if (!roles) return b;
  const seatCut = kind === "chair" && !!forms?.seat && takesOutline(kind, "seat");
  const asks: Ask[] = [];
  for (const key of Object.keys(roles)) {
    const form = forms?.[key];
    const size = sizes?.get(key);
    if (form || size || (key === "skirt" && seatCut)) asks.push({ key, ...(form ? { form } : {}), ...(size ? { size } : {}), profile: shellProfileOf(kind, key, form) });
  }
  if (!asks.length) return b;
  // Each sized part's scales, off its first copy — loose, else the first request's.
  const scales = new Map<PartKey, Scales>();
  for (const ask of asks) {
    if (!ask.size) continue;
    const keys = shellKeysOf(kind, ask.key)!;
    for (const list of [b.parts, ...b.instanced.map((r) => r.parts)]) {
      const c = shellCopies(list, keys)[0];
      if (c) {
        scales.set(ask.key, scalesOf(list, c, keys, ask));
        break;
      }
    }
  }
  const parts = shelledList(b.parts, kind, asks, scales, seatCut, new Set());
  let changed = parts !== b.parts;
  const instanced = b.instanced.map((r): InstanceRequest => {
    const mine = new Set<PartKey>();
    const next = shelledList(r.parts, kind, asks, scales, seatCut, mine);
    if (next === r.parts) return r;
    changed = true;
    const said = asks.filter((a) => mine.has(a.key)).map((a) => [a.key, a.form ?? null, scales.get(a.key) ?? null]);
    return { ...r, key: `${r.key}:w:${hashOf(JSON.stringify([said, seatCut]))}`, parts: next };
  });
  return changed ? { ...b, parts, instanced } : b;
}

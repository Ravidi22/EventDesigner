// PART MODE'S TOOLS for a structured arrangement (spec docs/superpowers/specs/2026-12-15-flower-library-design.md
// §3 "The item editor", step 4; DECIDEs 7, 17, 20). Each tool takes the structure as it was when the
// gesture began and returns the structure it leaves — so a drag re-runs from the same start on every
// move (one gesture = one undo step), and the same input always lays the same stems.
//
//   place     — one stem of a line, its head where the pointer is, set into the base aimed out from its pivot
//   brush     — a line scattered along a stroke, spaced by its head, never on top of a head already there
//   group     — a cluster of N, one `group` id
//   repeat ×N — the selection copied round the centre
//   move      — the insertion points slid over the base (each re-seated on its surface, its aim kept)
//   aim       — the heads moved, the stems re-aimed and re-cut to reach them (tilt, direction, length)
//   patch     — typed numbers: line, direction, tilt, length, turn, bend
//   delete    — never the last stem (an empty structure IS the automatic layout — the panel's own switch)
//   fill      — greens into the gaps, each a stem, counted
//
// At most MAX_STEMS (DECIDE 17): a tool that would pass it lays what fits and says so with the number.
// Pure, no React. `npm run check:stem-tools`.
import type { FlowerStructure, PlacedStem, StemBase } from "./types";
import { stemPoint } from "./flower-draw";
import { MAX_STEMS } from "./flower-structure";

type V3 = [number, number, number];
export interface XY {
  x: number;
  y: number;
}

/** A tool's result: the structure it leaves, and why it stopped short (the cap, the last stem). */
export interface StemEdit {
  structure: FlowerStructure;
  refused?: string;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const r1 = (v: number) => Math.round(v * 10) / 10;
const turnOf = (v: number) => r1(((v % 360) + 360) % 360);
const DEG = 180 / Math.PI;
const unit = (a: V3): V3 => {
  const L = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / L, a[1] / L, a[2] / L];
};

/** The words when the cap stops a tool. */
export const capWords = (n: number) => `עד ${MAX_STEMS} גבעולים בסידור - יש בו ${n}.`;

// ── the base ────────────────────────────────────────────────────────────────────────────────────

/** Where a stem set in at (x, y) from above goes into the base — on its top surface, inside its
 *  outline (a point outside it comes in to the rim) — and the pivot it is aimed out from: low in a
 *  foam dome, under a vessel's mouth, on a brick's long axis, at a ball's centre — as the templates
 *  aim theirs (flower-structure.ts templateStructure). */
export function seatOf(base: StemBase, x: number, y: number): { at: V3; pivot: V3 } {
  const a = base.wMm / 2;
  const b = base.dMm / 2;
  const h = base.hMm;
  if (base.kind === "foam" && base.shape === "brick") {
    const px = clamp(x, -a * 0.97, a * 0.97);
    const py = clamp(y, -b * 0.97, b * 0.97);
    const alongX = a >= b;
    return { at: [px, py, h], pivot: [alongX ? clamp(px, -a * 0.95, a * 0.95) : 0, alongX ? 0 : clamp(py, -b * 0.95, b * 0.95), h * 0.3] };
  }
  // Round outlines: inside the ellipse, a point outside brought in to the rim.
  const rimAt = base.kind === "vessel" ? 0.92 : 0.98;
  const q = Math.hypot(x / a, y / b);
  const k = q > rimAt ? rimAt / q : 1;
  const px = x * k;
  const py = y * k;
  const qq = Math.min(1, (px / a) ** 2 + (py / b) ** 2);
  if (base.kind === "vessel") return { at: [px, py, 0], pivot: [0, 0, -Math.min(h * 0.45, 160)] };
  if (base.kind === "ball") {
    const R = Math.min(a, b, h / 2);
    return { at: [px, py, h / 2 + R * Math.sqrt(1 - qq)], pivot: [0, 0, h / 2] };
  }
  if (base.shape === "cylinder") return { at: [px, py, h], pivot: [0, 0, h * 0.25] };
  return { at: [px, py, h * Math.sqrt(1 - qq)], pivot: [0, 0, h * 0.25] };
}

// ── ids ─────────────────────────────────────────────────────────────────────────────────────────

/** `n` stem ids no stem has: s<base 36>, after the highest there is. */
export function newStemIds(st: FlowerStructure, n: number): string[] {
  let top = -1;
  for (const s of st.stems) {
    const m = /^s([0-9a-z]+)$/.exec(s.id);
    if (m) top = Math.max(top, parseInt(m[1], 36));
  }
  return Array.from({ length: n }, (_, i) => `s${(top + 1 + i).toString(36)}`);
}

/** A group id no stem has. */
export function newGroupId(st: FlowerStructure): string {
  let top = 0;
  for (const s of st.stems) {
    const m = s.group && /^g(\d+)/.exec(s.group);
    if (m) top = Math.max(top, Number(m[1]));
  }
  return `g${top + 1}`;
}

// ── reading a stem ──────────────────────────────────────────────────────────────────────────────

/** A stem's head centre (its end less the head's radius `r`), mm in the item's frame. */
export const headOfStem = (s: PlacedStem, r: number): V3 => stemPoint(s, Math.max(0, s.cutMm - r));

/** A stem pointing from `at` along `u`, `cut` long. */
function aimed(id: string, line: string, at: V3, u: V3, cut: number, spin = 0, extra?: Partial<PlacedStem>): PlacedStem {
  const s: PlacedStem = {
    id,
    line,
    at: at.map(r1) as V3,
    az: turnOf(Math.atan2(u[1], u[0]) * DEG),
    tilt: r1(Math.acos(clamp(u[2], -1, 1)) * DEG),
    cutMm: Math.round(clamp(cut, 30, 2500)),
    spin: turnOf(spin),
  };
  return { ...s, ...extra };
}

/** A new stem of `line` set in at (x, y), aimed out from the base's pivot. */
function placed(base: StemBase, id: string, line: string, x: number, y: number, cutMm: number, spin: number, extra?: Partial<PlacedStem>): PlacedStem {
  const { at, pivot } = seatOf(base, x, y);
  let u = unit([at[0] - pivot[0], at[1] - pivot[1], at[2] - pivot[2]]);
  if (extra?.tilt !== undefined) {
    const az = Math.atan2(u[1], u[0]);
    const t = extra.tilt / DEG;
    u = [Math.sin(t) * Math.cos(az), Math.sin(t) * Math.sin(az), Math.cos(t)];
  }
  const { tilt: _t, ...rest } = extra ?? {};
  void _t;
  return aimed(id, line, at, u, cutMm, spin, rest);
}

/**
 * A new stem of `line` whose HEAD lands over (x, y) from above — where a press of a laying tool says
 * the flower goes: the stem is set into the base on the line from its pivot out toward that point, as
 * far out as it takes for a stem `cutMm` long (its head `r` back from its end) to reach there. A
 * point further than such a stem can reach from the rim gets the rim; the pivot's own point, a stem
 * straight up. So the length typed is kept, and the flower is where it was put.
 */
function headedAt(base: StemBase, id: string, line: string, x: number, y: number, cutMm: number, r: number, spin: number, extra?: Partial<PlacedStem>): PlacedStem {
  const { pivot } = seatOf(base, x, y);
  const dx = x - pivot[0];
  const dy = y - pivot[1];
  const want = Math.hypot(dx, dy);
  if (want < 1) return placed(base, id, line, x, y, cutMm, spin, extra);
  const ux = dx / want;
  const uy = dy / want;
  const reach = Math.max(0, cutMm - r);
  /** How far out from the pivot (along the press's way) the head of a stem set in `t` out lands. */
  const out = (t: number) => {
    const s = seatOf(base, pivot[0] + ux * t, pivot[1] + uy * t);
    const u = unit([s.at[0] - s.pivot[0], s.at[1] - s.pivot[1], s.at[2] - s.pivot[2]]);
    return (s.at[0] + u[0] * reach - pivot[0]) * ux + (s.at[1] + u[1] * reach - pivot[1]) * uy;
  };
  const far = Math.max(base.wMm, base.dMm);
  let lo = 0;
  let hi = far;
  if (out(hi) <= want) lo = hi;
  else
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (out(mid) < want) lo = mid;
      else hi = mid;
    }
  return placed(base, id, line, pivot[0] + ux * lo, pivot[1] + uy * lo, cutMm, spin, extra);
}

/** Room for `n` more stems: how many fit under the cap. */
const room = (st: FlowerStructure) => Math.max(0, MAX_STEMS - st.stems.length);

/** A spin that varies stem to stem without a random source: the golden angle. */
const spinOf = (i: number) => (i * 137.508) % 360;

// ── the tools ───────────────────────────────────────────────────────────────────────────────────

/** PLACE: one stem of `line`, `cutMm` long, its head (radius `r`) over (x, y) from above. */
export function addStem(st: FlowerStructure, line: string, x: number, y: number, cutMm: number, r = 0): StemEdit {
  if (!room(st)) return { structure: st, refused: capWords(st.stems.length) };
  const [id] = newStemIds(st, 1);
  return { structure: { ...st, stems: [...st.stems, headedAt(st.base, id, line, x, y, cutMm, r, spinOf(st.stems.length))] } };
}

/**
 * BRUSH: `line` scattered along a stroke drawn from above, a stem every `spacing` mm of it (its head's
 * width), none closer than that to a head already there or just laid — so brushing over a full place
 * adds nothing. `headOf` = a line's head radius.
 */
export function brushStems(st: FlowerStructure, line: string, path: readonly XY[], cutMm: number, spacing: number, headOf: (line: string) => number): StemEdit {
  if (!path.length) return { structure: st };
  const gap = Math.max(20, spacing);
  const heads = st.stems.map((s) => headOfStem(s, headOf(s.line)));
  const free = (p: XY) => heads.every((h) => Math.hypot(h[0] - p.x, h[1] - p.y) >= gap * 0.8);
  const ids = newStemIds(st, Math.min(room(st), 400));
  const out: PlacedStem[] = [];
  let refused: string | undefined;
  const r = headOf(line);
  const tryAt = (p: XY) => {
    if (refused) return;
    // Where its head would land, not where it goes in, is what must be clear.
    const probe = headedAt(st.base, "probe", line, p.x, p.y, cutMm, r, 0);
    const h = headOfStem(probe, r);
    if (!free({ x: h[0], y: h[1] })) return;
    if (out.length >= ids.length) {
      refused = capWords(st.stems.length + out.length);
      return;
    }
    const s = headedAt(st.base, ids[out.length], line, p.x, p.y, cutMm, r, spinOf(st.stems.length + out.length));
    out.push(s);
    heads.push(headOfStem(s, r));
  };
  tryAt(path[0]);
  let carry = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    let d = gap - carry;
    while (d <= L) {
      tryAt({ x: a.x + ((b.x - a.x) * d) / L, y: a.y + ((b.y - a.y) * d) / L });
      d += gap;
    }
    carry = L - (d - gap);
  }
  return { structure: out.length ? { ...st, stems: [...st.stems, ...out] } : st, ...(refused ? { refused } : {}) };
}

/** GROUP: `n` stems of `line` clustered round (x, y), heads `spacing` apart, one group id — a florist's
 *  bunch of three or five. Lengths step a little so the heads do not sit in one plane. */
export function groupStems(st: FlowerStructure, line: string, x: number, y: number, n: number, cutMm: number, spacing: number, r = 0): StemEdit {
  const want = Math.max(1, Math.round(n));
  const fit = Math.min(want, room(st));
  if (!fit) return { structure: st, refused: capWords(st.stems.length) };
  const ids = newStemIds(st, fit);
  const group = newGroupId(st);
  const g = Math.max(15, spacing) * 0.62;
  const stems = ids.map((id, k) => {
    const rr = g * Math.sqrt(k);
    const a = k * 2.39996;
    return headedAt(st.base, id, line, x + rr * Math.cos(a), y + rr * Math.sin(a), cutMm * (1 - 0.04 * (k % 3)), r, spinOf(st.stems.length + k), { group });
  });
  return { structure: { ...st, stems: [...st.stems, ...stems] }, ...(fit < want ? { refused: capWords(st.stems.length + fit) } : {}) };
}

/** REPEAT ×N: the stems `ids` copied n − 1 times round the base's centre, evenly — a quarter, a third,
 *  a sixth of the way round each. The turn is made in the base's OWN proportions (x over its half
 *  width, y over its half depth) and each copy re-seated on its surface (`seatOf`, as a move is): on a
 *  round base that is the plain turn, and on a runner's brick or an oval dome a copy stays on it — a
 *  plain turn put a brick's copies 20 cm off its side, in mid-air, and the saved size grew with them
 *  (PR #61 review). Copies take new ids; each group's copies in each turn are a group of their own. */
export function repeatAround(st: FlowerStructure, ids: readonly string[], n: number): StemEdit {
  const times = clamp(Math.round(n), 2, 24);
  const pick = new Set(ids);
  const from = st.stems.filter((s) => pick.has(s.id));
  if (!from.length) return { structure: st };
  const want = from.length * (times - 1);
  const fit = Math.min(want, room(st));
  if (!fit) return { structure: st, refused: capWords(st.stems.length) };
  const newIds = newStemIds(st, fit);
  let nextGroup = Number(newGroupId(st).slice(1));
  const ha = Math.max(1, st.base.wMm / 2);
  const hb = Math.max(1, st.base.dMm / 2);
  const out: PlacedStem[] = [];
  for (let k = 1; k < times && out.length < fit; k++) {
    const t = (k * 2 * Math.PI) / times;
    const c = Math.cos(t);
    const sn = Math.sin(t);
    // This turn's group for each source group: two bunches repeated together stay two bunches.
    const groups = new Map<string, string>();
    for (const s of from) {
      if (out.length >= fit) break;
      const u = s.at[0] / ha;
      const v = s.at[1] / hb;
      const { at } = seatOf(st.base, (u * c - v * sn) * ha, (u * sn + v * c) * hb);
      const copy: PlacedStem = {
        ...s,
        id: newIds[out.length],
        at: at.map(r1) as V3,
        az: turnOf(s.az + t * DEG),
        spin: turnOf(s.spin + t * DEG),
      };
      if (s.group) {
        if (!groups.has(s.group)) groups.set(s.group, `g${nextGroup++}`);
        copy.group = groups.get(s.group)!;
      } else delete copy.group;
      out.push(copy);
    }
  }
  return { structure: { ...st, stems: [...st.stems, ...out] }, ...(fit < want ? { refused: capWords(st.stems.length + fit) } : {}) };
}

/** MOVE: the stems `ids` slid (dx, dy) mm from above — each re-seated on the base's surface there,
 *  its aim and length kept. */
export function movedStems(st: FlowerStructure, ids: readonly string[], dx: number, dy: number): FlowerStructure {
  const pick = new Set(ids);
  return {
    ...st,
    stems: st.stems.map((s) => {
      if (!pick.has(s.id)) return s;
      const { at } = seatOf(st.base, s.at[0] + dx, s.at[1] + dy);
      return { ...s, at: at.map(r1) as V3 };
    }),
  };
}

/**
 * AIM: the heads of `ids` moved by (dx, dy, dz) mm, each stem turned, tilted and cut to reach its head
 * there from where it goes in — dragging a head in the front view tilts and lengthens, from above it
 * swings round. Its bend is kept; a head never comes nearer its insertion than 30 mm.
 */
export function aimedStems(st: FlowerStructure, ids: readonly string[], d: V3, headOf: (line: string) => number): FlowerStructure {
  const pick = new Set(ids);
  return {
    ...st,
    stems: st.stems.map((s) => {
      if (!pick.has(s.id)) return s;
      const r = headOf(s.line);
      const h = headOfStem(s, r);
      const v: V3 = [h[0] + d[0] - s.at[0], h[1] + d[1] - s.at[1], h[2] + d[2] - s.at[2]];
      // A bent stem's head is not on its first direction: aim the chord, then give the bend back.
      const L = Math.hypot(v[0], v[1], v[2]);
      if (L < 1) return s;
      const u = unit(v);
      const bendBack = s.bend ? s.bend / 2 : 0;
      const az = Math.atan2(u[1], u[0]) * DEG;
      const tilt = clamp(Math.acos(clamp(u[2], -1, 1)) * DEG - bendBack, 0, 180);
      return { ...s, az: turnOf(az), tilt: r1(tilt), cutMm: Math.round(clamp(Math.max(30, L) + r, 30, 2500)) };
    }),
  };
}

/** What the card types for the selection. */
export type StemPatch = Partial<Pick<PlacedStem, "line" | "az" | "tilt" | "cutMm" | "spin" | "bend">>;

/** PATCH: the typed fields set on every stem of `ids` — a bend of 0 is no bend. */
export function patchedStems(st: FlowerStructure, ids: readonly string[], p: StemPatch): FlowerStructure {
  const pick = new Set(ids);
  return {
    ...st,
    stems: st.stems.map((s) => {
      if (!pick.has(s.id)) return s;
      const out: PlacedStem = { ...s };
      if (p.line !== undefined) out.line = p.line;
      if (p.az !== undefined) out.az = turnOf(p.az);
      if (p.tilt !== undefined) out.tilt = r1(clamp(p.tilt, 0, 180));
      if (p.cutMm !== undefined) out.cutMm = Math.round(clamp(p.cutMm, 30, 2500));
      if (p.spin !== undefined) out.spin = turnOf(p.spin);
      if (p.bend !== undefined) {
        const b = r1(clamp(p.bend, -90, 90));
        if (Math.abs(b) >= 0.5) out.bend = b;
        else delete out.bend;
      }
      return out;
    }),
  };
}

/** DELETE: the stems `ids` taken out — never every stem: an arrangement with none is the automatic
 *  one, which is the panel's "חזרה לסידור אוטומטי", behind its own question. */
export function deletedStems(st: FlowerStructure, ids: readonly string[]): StemEdit {
  const pick = new Set(ids);
  const stems = st.stems.filter((s) => !pick.has(s.id));
  if (!stems.length) return { structure: st, refused: "סידור חופשי צריך לפחות גבעול אחד. חזרה לסידור אוטומטי - בפאנל שבצד." };
  return { structure: stems.length === st.stems.length ? st : { ...st, stems } };
}

/**
 * FILL GREENS: stems of the green `line` set into the gaps — rings over the base's top, from its rim
 * in, a stem wherever its leaves would land clear of every head (`spacing` mm, the flowers' own width).
 * Those at the rim lie out (no steeper than 78°), as a florist collars an arrangement. Each one a stem,
 * counted with the rest; at most up to the cap.
 */
export function filledGreens(st: FlowerStructure, line: string, cutMm: number, spacing: number, headOf: (line: string) => number): StemEdit {
  const s0 = Math.max(30, spacing);
  const a = st.base.wMm / 2;
  const b = st.base.dMm / 2;
  const heads = st.stems.map((s) => headOfStem(s, headOf(s.line)));
  const r = headOf(line);
  // Leaves tuck between heads: clear of each one's middle, not of its whole width.
  const free = (h: V3) => heads.every((q) => Math.hypot(q[0] - h[0], q[1] - h[1]) >= s0 * 0.65);
  const ids = newStemIds(st, Math.min(room(st), 300));
  if (!ids.length) return { structure: st, refused: capWords(st.stems.length) };
  const out: PlacedStem[] = [];
  let refused: string | undefined;
  const brick = st.base.kind === "foam" && st.base.shape === "brick";
  for (const f of [1, 0.78, 0.56, 0.34, 0.12]) {
    const n = Math.max(1, Math.round((2 * Math.PI * f * Math.max(a, b)) / s0));
    const off = f * 1.7;
    for (let i = 0; i < n; i++) {
      const t = off + (i / n) * 2 * Math.PI;
      // A brick is ringed by its rectangle's own edge, not an ellipse inside it.
      const ex = Math.cos(t);
      const ey = Math.sin(t);
      const m = brick ? 1 / Math.max(Math.abs(ex), Math.abs(ey)) : 1;
      const x = f * a * ex * m;
      const y = f * b * ey * m;
      const rim = f >= 0.75;
      const probe = placed(st.base, "probe", line, x, y, cutMm, 0);
      const extra = rim ? { tilt: Math.max(probe.tilt, 78) } : undefined;
      const s = extra ? placed(st.base, "probe", line, x, y, cutMm, 0, extra) : probe;
      const h = headOfStem(s, r);
      if (!free(h)) continue;
      if (out.length >= ids.length) {
        refused = capWords(st.stems.length + out.length);
        break;
      }
      const made = placed(st.base, ids[out.length], line, x, y, cutMm, spinOf(st.stems.length + out.length), extra);
      out.push(made);
      heads.push(headOfStem(made, r));
    }
    if (refused) break;
  }
  return { structure: out.length ? { ...st, stems: [...st.stems, ...out] } : st, ...(refused ? { refused } : {}) };
}

// ── selecting ───────────────────────────────────────────────────────────────────────────────────

/** The stems whose heads fall inside a box drawn in one of part mode's views: from above (x, y) or
 *  from the front (x, z). */
export function stemsInBox(st: FlowerStructure, view: "top" | "front", box: { x0: number; y0: number; x1: number; y1: number }, headOf: (line: string) => number): string[] {
  const [lx, hx] = [Math.min(box.x0, box.x1), Math.max(box.x0, box.x1)];
  const [ly, hy] = [Math.min(box.y0, box.y1), Math.max(box.y0, box.y1)];
  return st.stems
    .filter((s) => {
      const h = headOfStem(s, headOf(s.line));
      const v = view === "top" ? h[1] : h[2];
      return h[0] >= lx && h[0] <= hx && v >= ly && v <= hy;
    })
    .map((s) => s.id);
}

/** A typical length for a new stem of `line`: the middle one of its stems, else of all, else 150 mm. */
export function typicalCut(st: FlowerStructure | undefined, line: string): number {
  const of = (list: readonly PlacedStem[]) => {
    if (!list.length) return null;
    const c = list.map((s) => s.cutMm).sort((p, q) => p - q);
    return c[Math.floor(c.length / 2)];
  };
  return (st && (of(st.stems.filter((s) => s.line === line)) ?? of(st.stems))) ?? 150;
}

// ── the arrangement as parts of the item (the editor's tree) ────────────────────────────────────

/** The arrangement's part key: its stems as the room tags them, and the tree's "סידור הפרחים". */
export const STEMS_PIECE = "stems";
/** A line's row under it: "stems:<line id>". */
export const stemsLineKey = (line: string) => `${STEMS_PIECE}:${line}`;
/** Whether a part key is the arrangement's or one of its lines'. */
export const isStemsKey = (key: string) => key === STEMS_PIECE || key.startsWith(`${STEMS_PIECE}:`);
/** The line a key names, or null for the arrangement itself. */
export const lineOfStemsKey = (key: string): string | null => (key.startsWith(`${STEMS_PIECE}:`) ? key.slice(STEMS_PIECE.length + 1) : null);

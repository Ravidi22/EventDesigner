// A STRUCTURED arrangement — stems put into a base, one by one, the way a florist works (spec
// docs/superpowers/specs/2026-12-15-flower-library-design.md §1–§2, step 3; DECIDEs 5, 6, 9, 13–18).
//
// The row stores `appearance.arrangement.structure`: its base (foam, a vessel's mouth, a hung ball)
// and its stems — each a line of the row's spec, an insertion point, a way out (`az`, `tilt`), a cut
// length and a turn. THE STEMS ARE THE SPEC: a line's count is its stems, and the row's width × depth
// × height follow them — both written on save (withStructure), so the packing list, procurement and
// the quote, which read the lines and the size, never meet a second truth.
//
// Today's forms become TEMPLATES (templateStructure): the plan's own layout of the form
// (composeFlowers), each head lifted by the form's law and given a stem aimed from a pivot low in the
// base — so a converted row, seen from above, is the row it was. The plan draws a structured row from
// its stems (flower-draw.ts composeStructure), the room builds each stem as its plant's model
// (lib/scene/flowers.ts). No migration: all of it lives in the appearance jsonb.
//
// Pure, no React. `npm run check:flower-structure`.
import type { FlowerLine, FlowerStructure, PlacedStem, Product, StemBase } from "./types";
import { composeFlowers, FORMS, lineHeadRadius, stemPoint, TAU, type FlowerDrawSpec, type FlowerForm, type FlowerItem } from "./flower-draw";
import { FLOWER_KIND_BY_ID, type FlowerKindId } from "./flower-kinds";
import { drawKindOfLine } from "./flower-spec";

/** At most this many stems in one arrangement (DECIDE 17). */
export const MAX_STEMS = 600;

/** The forms a structure can be laid from ("התחלה מתבנית"). */
export const TEMPLATE_FORMS = ["dome", "cushion", "garden", "cascade", "runner"] as const;
export type TemplateForm = (typeof TEMPLATE_FORMS)[number];
export const isTemplateForm = (f: unknown): f is TemplateForm => typeof f === "string" && (TEMPLATE_FORMS as readonly string[]).includes(f);

// ── cleaning (a browser chose the payload) ──────────────────────────────────────────────────────

const BASE_KINDS: ReadonlySet<string> = new Set(["foam", "vessel", "ball"]);
const BASE_SHAPES: ReadonlySet<string> = new Set(["dome", "brick", "cylinder"]);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const r1 = (v: number) => Math.round(v * 10) / 10;
const turnOf = (v: number) => r1(((v % 360) + 360) % 360);
const idOk = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 64;

/** A base as stored: a known kind and shape, each size whole mm in 20–3000. */
function cleanBase(raw: unknown): StemBase | null {
  if (!raw || typeof raw !== "object") return null;
  const b = raw as Record<string, unknown>;
  const kind = typeof b.kind === "string" && BASE_KINDS.has(b.kind) ? (b.kind as StemBase["kind"]) : null;
  const w = num(b.wMm);
  const d = num(b.dMm);
  const h = num(b.hMm);
  if (!kind || w === null || d === null || h === null) return null;
  const size = (v: number) => Math.round(clamp(v, 20, 3000));
  const base: StemBase = { kind, wMm: size(w), dMm: size(d), hMm: size(h) };
  if (typeof b.shape === "string" && BASE_SHAPES.has(b.shape) && kind !== "vessel") base.shape = b.shape as StemBase["shape"];
  return base;
}

/** One stem as stored, or null when it is no stem: every number in its range, its line one the row has. */
function cleanStem(raw: unknown, lines: ReadonlySet<string> | undefined): PlacedStem | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  if (!idOk(s.id) || !idOk(s.line) || (lines && !lines.has(s.line))) return null;
  const at = Array.isArray(s.at) && s.at.length === 3 ? s.at.map(num) : null;
  const az = num(s.az);
  const tilt = num(s.tilt);
  const cut = num(s.cutMm);
  const spin = num(s.spin);
  if (!at || at.some((v) => v === null) || az === null || tilt === null || cut === null || spin === null) return null;
  const out: PlacedStem = {
    id: s.id,
    line: s.line,
    at: at.map((v) => r1(clamp(v!, -3000, 3000))) as [number, number, number],
    az: turnOf(az),
    tilt: r1(clamp(tilt, 0, 180)),
    cutMm: Math.round(clamp(cut, 30, 2500)),
    spin: turnOf(spin),
  };
  const bend = num(s.bend);
  if (bend !== null && Math.abs(bend) >= 0.5) out.bend = r1(clamp(bend, -90, 90));
  if (idOk(s.group)) out.group = s.group;
  return out;
}

/**
 * A structure safe to store: its base cleaned, every stem in its ranges, a stem whose line the row no
 * longer has (or whose id repeats) dropped, at most MAX_STEMS. Nothing left = undefined — absent IS
 * "the automatic layout". `lines` = the row's line ids (absent = not checked).
 */
export function cleanStructure(raw: unknown, lines?: ReadonlySet<string>): FlowerStructure | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const base = cleanBase(r.base);
  if (!base || !Array.isArray(r.stems)) return undefined;
  const seen = new Set<string>();
  const stems: PlacedStem[] = [];
  for (const one of r.stems) {
    if (stems.length >= MAX_STEMS) break;
    const s = cleanStem(one, lines);
    if (!s || seen.has(s.id)) continue;
    seen.add(s.id);
    stems.push(s);
  }
  return stems.length ? { base, stems } : undefined;
}

// ── what is derived from it ─────────────────────────────────────────────────────────────────────

/** Stems per line id. */
export function structureCounts(st: FlowerStructure): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of st.stems) out.set(s.line, (out.get(s.line) ?? 0) + 1);
  return out;
}

const up10 = (v: number) => Math.max(10, Math.ceil(v / 10) * 10);

/**
 * The size a structure takes, whole cm (DECIDE 16): its footprint CENTRED ON THE BASE — the
 * placement's origin is where its vessel or foam stands — twice its furthest reach each way, and its
 * height the highest head's top above where it stands. What is under the mouth (stems inside the
 * vessel) is not counted. `headOf` = a line's head radius, mm (a green's 0).
 */
export function structureBounds(st: FlowerStructure, headOf: (line: string) => number): { wMm: number; dMm: number; hMm: number } {
  const e = structureExtent(st, headOf);
  return { wMm: up10(e.wMm), dMm: up10(e.dMm), hMm: up10(e.hMm) };
}

/** `structureBounds` before it is rounded up to whole cm — what a template fits itself against. */
function structureExtent(st: FlowerStructure, headOf: (line: string) => number): { wMm: number; dMm: number; hMm: number } {
  const b = st.base;
  let x = b.wMm / 2;
  let y = b.dMm / 2;
  let z = b.kind === "vessel" ? 0 : b.hMm;
  for (const s of st.stems) {
    const r = headOf(s.line);
    for (const p of [stemPoint(s, s.cutMm / 2), stemPoint(s, Math.max(0, s.cutMm - r))]) {
      x = Math.max(x, Math.abs(p[0]) + r);
      y = Math.max(y, Math.abs(p[1]) + r);
      z = Math.max(z, p[2] + r);
    }
  }
  return { wMm: 2 * x, dMm: 2 * y, hMm: z };
}

/** A line's head radius for its size: its kind's head (a green, an orchid spray: a sprig's half width). */
export function lineReach(l: Pick<FlowerLine, "name" | "kind" | "plant">): number {
  return kindReach(drawKindOfLine(l));
}

/** A drawn kind's head radius for the size — `lineReach` once the line's kind is known. */
function kindReach(kind: FlowerKindId): number {
  const role = FLOWER_KIND_BY_ID[kind].role;
  return role === "green" || role === "trail" ? 20 : lineHeadRadius({ kind });
}

/**
 * What a save writes for a structured row (and nothing for any other): its structure cleaned against
 * its lines; each line with stems counted from them (a line added since, with none yet, keeps its
 * typed count — it is ordered, and laid with the next template); the stem total into its stems field;
 * its size from the stems' bounds — a diameter where the row is sized by one. The same function runs
 * in the drawer and in saveProduct.
 */
export function withStructure<P extends Pick<Product, "appearance" | "flowers" | "categoryFields" | "dimensions">>(p: P): P {
  const arrangement = p.appearance?.arrangement;
  if (!arrangement?.structure) return p;
  const lines = p.flowers ?? [];
  const st = cleanStructure(arrangement.structure, new Set(lines.map((l) => l.id)));
  const { structure: _old, ...restArr } = arrangement;
  void _old;
  if (!st) {
    const appearance = { ...p.appearance, arrangement: Object.keys(restArr).length ? restArr : undefined };
    if (!appearance.arrangement) delete appearance.arrangement;
    return { ...p, appearance };
  }
  const counts = structureCounts(st);
  const flowers = lines.map((l) => (counts.has(l.id) ? { ...l, qty: counts.get(l.id)! } : l));
  const stems = flowers.reduce((n, l) => n + (l.qty > 0 ? l.qty : 0), 0);
  const reach = new Map(lines.map((l) => [l.id, lineReach(l)]));
  const size = structureBounds(st, (id) => reach.get(id) ?? 0);
  const dimensions = { ...p.dimensions, heightMm: size.hMm };
  if (p.dimensions.diameterMm !== undefined) dimensions.diameterMm = Math.max(size.wMm, size.dMm);
  else {
    dimensions.widthMm = size.wMm;
    dimensions.depthMm = size.dMm;
  }
  return { ...p, appearance: { ...p.appearance, arrangement: { ...restArr, structure: st } }, flowers, categoryFields: { ...p.categoryFields, stems }, dimensions };
}

// ── templates (DECIDE 9) ────────────────────────────────────────────────────────────────────────

type V3 = [number, number, number];
const unit = (a: V3): V3 => {
  const L = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / L, a[1] / L, a[2] / L];
};
const dirOf = (azRad: number, tiltDeg: number): V3 => {
  const t = (tiltDeg * Math.PI) / 180;
  return [Math.sin(t) * Math.cos(azRad), Math.sin(t) * Math.sin(azRad), Math.cos(t)];
};
const deg = (rad: number) => (rad * 180) / Math.PI;

function mulberry32(a: number) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Where a ray from `c` (inside) along `u` leaves a half ellipsoid of radii a, a, h standing on z = 0. */
function exitDome(c: V3, u: V3, a: number, h: number): number {
  const A = (u[0] ** 2 + u[1] ** 2) / a ** 2 + u[2] ** 2 / h ** 2;
  const B = (2 * (c[0] * u[0] + c[1] * u[1])) / a ** 2 + (2 * c[2] * u[2]) / h ** 2;
  const C = (c[0] ** 2 + c[1] ** 2) / a ** 2 + c[2] ** 2 / h ** 2 - 1;
  const disc = B * B - 4 * A * C;
  let t = disc > 0 ? (-B + Math.sqrt(disc)) / (2 * A) : 0;
  // Out through its flat foot instead: on the table.
  if (u[2] < 0) t = Math.min(t, -c[2] / u[2]);
  return Math.max(0, t);
}

/** Where a ray from `c` (inside) along `u` leaves a box ±hx, ±hy, 0…hz. */
function exitBox(c: V3, u: V3, hx: number, hy: number, hz: number): number {
  let t = Infinity;
  const lim: [number, number][] = [
    [-hx, hx],
    [-hy, hy],
    [0, hz],
  ];
  for (let i = 0; i < 3; i++) {
    if (u[i] > 1e-9) t = Math.min(t, (lim[i][1] - c[i]) / u[i]);
    else if (u[i] < -1e-9) t = Math.min(t, (lim[i][0] - c[i]) / u[i]);
  }
  return Number.isFinite(t) ? Math.max(0, t) : 0;
}

export interface TemplateInput {
  /** The form to lay. */
  form: TemplateForm;
  /** The row's AUTOMATIC drawing at its size (flowerDrawSpecOf, any structure ignored): its lines —
   *  each with its id — shade, fullness and seed. */
  spec: FlowerDrawSpec;
  /** The row's height, mm: the top of its highest head's centre, as the room reads it. */
  heightMm: number;
  /** The vessel it is made in, when it is: its outer size, mm. Its mouth becomes the base. */
  vessel?: { wMm: number; dMm: number; hMm: number };
}

/** A runner's fall and a bud vase's bottles have no stems of their own here; the rest do. */
type Laid = Extract<FlowerItem, { t: "head" | "fill" | "green" | "trail" }>;
type HeadItem = Extract<FlowerItem, { t: "head" | "fill" }>;
const isHead = (it: FlowerItem): it is HeadItem => it.t === "head" || it.t === "fill";
const laid = (it: FlowerItem): it is Laid => (it.t === "head" || it.t === "fill" ? it.fall === undefined : it.t === "green" || it.t === "trail");

/** The ring of the main mix down a full round form's side, as the room dresses it (lib/scene/flowers.ts
 *  LEVEL_STEP / LEVEL_SPACING / TUCK_*). */
const LEVEL_STEP = 1.45;
const LEVEL_SPACING = 1.75;
const TUCK_FROM = 0.34;
const TUCK_TO = 0.66;

/**
 * The stems a form lays — the template — from the row's lines at its size. The plan's layout of the
 * form (composeFlowers) is kept: each head and filler stays where the plan put it, lifted by the form's
 * law (a dome's root, a cushion's flatter one, a garden's long stems standing proud, a cascade's fall,
 * a runner's mound), and given a stem aimed at it from a pivot low in the base, so they radiate as a
 * florist sets them. A full round form's side gets the room's rings of the mix; greens leave the base
 * low, orchids arch out and down. Seeded by the row: the same stems every time. At most MAX_STEMS.
 */
export function templateStructure(input: TemplateInput): FlowerStructure | undefined {
  // The template FITS the row's size, so a save writes back exactly the size it was laid at (PR #59
  // review: the layout read the height as a head's CENTRE and laid heads out to the footprint's edge,
  // while the save measures head TOPS plus a head's reach, rounded up — so every "התחלה מתבנית" +
  // save grew the row, and its counts with it: a cascade 860 → 1180 → 1750 → 2520 mm). The plan's
  // layout is laid ONCE at the row's size (DECIDE 13), then its stems are scaled — never re-laid, which
  // would jump as heads come and go — until the save's own measure, rounded up to whole cm, gives the
  // size back exactly. Deterministic, so laying again at the saved size lays the same stems.
  const laidOut = layTemplate(input);
  if (!laidOut) return laidOut;
  const target = (v: number) => Math.max(10, Math.floor(v / 10) * 10);
  const want = { w: target(input.spec.w), d: target(input.spec.h), h: target(Math.max(60, input.heightMm)) };
  const reach = new Map(input.spec.lines.filter((l) => l.id).map((l) => [l.id!, kindReach(l.kind)]));
  const extent = (st: FlowerStructure) => structureExtent(st, (id) => reach.get(id) ?? 0);
  const fits = (got: number, w: number) => got <= w && got > w - 10;
  const k: V3 = [1, 1, 1];
  let st = laidOut;
  let best: { st: FlowerStructure; miss: number } | undefined;
  for (let i = 0; i < FIT_ROUNDS; i++) {
    const e = extent(st);
    const ok = [fits(e.wMm, want.w), fits(e.dMm, want.d), fits(e.hMm, want.h)];
    if (ok.every(Boolean)) return st;
    // Never past the size: of the rounds that stay inside it, keep the nearest.
    if (e.wMm <= want.w && e.dMm <= want.d && e.hMm <= want.h) {
      const miss = want.w - e.wMm + (want.d - e.dMm) + (want.h - e.hMm);
      if (!best || miss < best.miss) best = { st, miss };
    }
    // Only an axis that is off is scaled: one already right keeps the plan's own layout.
    const got = [e.wMm, e.dMm, e.hMm];
    const aim = [want.w, want.d, want.h];
    for (let a = 0; a < 3; a++) if (!ok[a]) k[a] *= (aim[a] - 5) / Math.max(1, got[a]);
    st = { base: laidOut.base, stems: laidOut.stems.map((s) => scaledStem(s, k)) };
  }
  return best?.st ?? st;
}

/** How many measure-and-scale rounds a template takes to fit its size; two or three in practice. */
const FIT_ROUNDS = 12;

/** A stem with its insertion point and its end scaled by `k` about the base's foot: aimed and cut to
 *  reach the scaled end (a bent stem keeps its bend, so it is scaled near enough). */
function scaledStem(s: PlacedStem, k: V3): PlacedStem {
  const end = stemPoint(s, s.cutMm);
  const at: V3 = [s.at[0] * k[0], s.at[1] * k[1], s.at[2] * k[2]];
  const to: V3 = [end[0] * k[0], end[1] * k[1], end[2] * k[2]];
  const chord: V3 = [end[0] - s.at[0], end[1] - s.at[1], end[2] - s.at[2]];
  const scaled: V3 = [to[0] - at[0], to[1] - at[1], to[2] - at[2]];
  // The stem's own direction, scaled as its chord is: straight, that is exact.
  const u0 = dirOf((s.az * Math.PI) / 180, s.tilt);
  const u = unit([u0[0] * k[0], u0[1] * k[1], u0[2] * k[2]]);
  const ratio = Math.hypot(...scaled) / Math.max(1e-6, Math.hypot(...chord));
  const out: PlacedStem = { ...s, at: at.map(r1) as V3, az: turnOf(deg(Math.atan2(u[1], u[0]))), tilt: r1(deg(Math.acos(clamp(u[2], -1, 1)))), cutMm: Math.round(clamp(s.cutMm * ratio, 30, 2500)) };
  return out;
}

/** The template's stems at the size it is handed — `templateStructure` fits that size to the row's. */
function layTemplate({ form, spec, heightMm, vessel }: TemplateInput): FlowerStructure | undefined {
  const { structure: _s, profile: _p, cover: _c, ...rest } = spec;
  void _s;
  void _p;
  void _c;
  const auto: FlowerDrawSpec = { ...rest, form: form as FlowerForm };
  const items = composeFlowers(auto).filter(laid);
  const byLine = new Map(spec.lines.filter((l) => l.id).map((l) => [l.id!, l]));
  const rnd = mulberry32(spec.seed ^ 0x51ed27);
  const H = Math.max(60, heightMm);
  const full = !spec.sparse;
  const stems: PlacedStem[] = [];
  const push = (line: string, at: V3, u: V3, cut: number, spin: number, bend?: number) => {
    const s: PlacedStem = { id: `s${stems.length.toString(36)}`, line, at: at.map(r1) as V3, az: turnOf(deg(Math.atan2(u[1], u[0]))), tilt: r1(deg(Math.acos(clamp(u[2], -1, 1)))), cutMm: Math.round(clamp(cut, 30, 2500)), spin: turnOf(spin) };
    if (bend) s.bend = r1(bend);
    stems.push(s);
  };

  if (form === "runner") {
    const alongX = spec.w >= spec.h;
    const L = Math.max(spec.w, spec.h);
    const D = Math.min(spec.w, spec.h);
    const bl = L * 0.85;
    const bw = clamp(D * 0.3, 60, 200);
    const bh = clamp(H * 0.3, 50, 120);
    const base: StemBase = { kind: "foam", shape: "brick", wMm: Math.round(alongX ? bl : bw), dMm: Math.round(alongX ? bw : bl), hMm: Math.round(bh) };
    const [hx, hy] = [base.wMm / 2, base.dMm / 2];
    const pivot = (x: number, y: number): V3 => [alongX ? clamp(x, -hx * 0.95, hx * 0.95) : 0, alongX ? 0 : clamp(y, -hy * 0.95, hy * 0.95), bh * 0.3];
    for (const it of items) {
      if (!it.ln || !byLine.has(it.ln)) continue;
      if (isHead(it)) {
        const across = alongX ? it.y : it.x;
        const q = Math.min(1, Math.abs(across) / (D * 0.42));
        const z = full ? H * (0.3 + 0.5 * Math.sqrt(1 - q * q)) * (it.t === "head" ? 1 : 0.9) : H * (it.t === "head" ? 0.5 : 0.42);
        const P: V3 = [it.x, it.y, z];
        const c = pivot(it.x, it.y);
        const u = unit([P[0] - c[0], P[1] - c[1], P[2] - c[2]]);
        const dist = Math.hypot(P[0] - c[0], P[1] - c[1], P[2] - c[2]);
        const t = Math.min(exitBox(c, u, hx, hy, bh), Math.max(0, dist - it.r - 10));
        const at: V3 = [c[0] + u[0] * t, c[1] + u[1] * t, c[2] + u[2] * t];
        push(it.ln, at, u, dist - t + it.r, deg(it.rot));
      } else {
        const tilt = it.t === "green" ? 76 + rnd() * 12 : 100 + rnd() * 12;
        const u = dirOf(it.ang, tilt);
        const c = pivot(it.x, it.y);
        const t = exitBox(c, u, hx, hy, bh);
        const at: V3 = [c[0] + u[0] * t, c[1] + u[1] * t, c[2] + u[2] * t];
        push(it.ln, at, u, Math.max(60, it.len) / Math.max(0.3, Math.sin((tilt * Math.PI) / 180)), rnd() * 360, it.t === "trail" ? 25 : undefined);
      }
    }
    // A line the layout found no room for still goes in, its typed count, scattered down the strip.
    for (const [id, line, n] of unlaid(spec, stems)) {
      const role = FLOWER_KIND_BY_ID[line.kind].role;
      for (let i = 0; i < n; i++) {
        const along = (rnd() - 0.5) * L * 0.8;
        const acrossV = (rnd() - 0.5) * D * 0.5;
        const [x, y] = alongX ? [along, acrossV] : [acrossV, along];
        const c = pivot(x, y);
        if (role === "green" || role === "trail") {
          const ang = (acrossV >= 0 ? 1 : -1) * (Math.PI / 2) * (alongX ? 1 : -1) + (rnd() - 0.5);
          const tilt = role === "green" ? 80 : 104;
          const u = dirOf(alongX ? ang : ang + Math.PI / 2, tilt);
          const t = exitBox(c, u, hx, hy, bh);
          push(id, [c[0] + u[0] * t, c[1] + u[1] * t, c[2] + u[2] * t], u, D * 0.4, rnd() * 360, role === "trail" ? 25 : undefined);
          continue;
        }
        const r = lineHeadRadius(line);
        const P: V3 = [x, y, H * (0.3 + 0.5 * Math.sqrt(Math.max(0, 1 - (Math.abs(acrossV) / (D * 0.42)) ** 2))) * 0.95];
        const u = unit([P[0] - c[0], P[1] - c[1], P[2] - c[2]]);
        const dist = Math.hypot(P[0] - c[0], P[1] - c[1], P[2] - c[2]);
        const t = Math.min(exitBox(c, u, hx, hy, bh), Math.max(0, dist - r - 10));
        push(id, [c[0] + u[0] * t, c[1] + u[1] * t, c[2] + u[2] * t], u, dist - t + r, rnd() * 360);
      }
    }
    return cleanStructure({ base, stems: thinTo(stems, MAX_STEMS) });
  }

  // A round form: dome, cushion, garden, cascade.
  const F = FORMS[form];
  const R = Math.min(spec.w, spec.h) / 2;
  const cx = (F.shift ?? 0) * R;
  const rim = R * F.core * 1.1;
  const fallFrom = F.fall ? cx + R * F.core * 0.85 : Infinity;
  let base: StemBase;
  /** Where a stem from the pivot along `u` goes into the base. */
  let insert: (u: V3) => V3;
  let pivot: V3;
  if (vessel) {
    // The vessel's MOUTH is the base: the stems cross a little under it.
    const m = (Math.min(vessel.wMm, vessel.dMm) / 2) * 0.8;
    base = { kind: "vessel", wMm: Math.round(2 * m), dMm: Math.round(2 * m), hMm: Math.round(vessel.hMm) };
    const c: V3 = [0, 0, -Math.min(vessel.hMm * 0.45, 160)];
    pivot = c;
    insert = (u) => {
      if (u[2] > 0.08) {
        const t = -c[2] / u[2];
        const x = c[0] + u[0] * t;
        const y = c[1] + u[1] * t;
        const k = Math.hypot(x, y) > m * 0.92 ? (m * 0.92) / Math.hypot(x, y) : 1;
        return [x * k, y * k, 0];
      }
      const a = Math.atan2(u[1], u[0]);
      return [m * 0.85 * Math.cos(a), m * 0.85 * Math.sin(a), 0];
    };
  } else {
    const a = clamp(rim * 0.45, 30, 250);
    const h = clamp(H * 0.35, 30, a * 1.2);
    base = { kind: "foam", shape: "dome", wMm: Math.round(2 * a), dMm: Math.round(2 * a), hMm: Math.round(h) };
    const c: V3 = [0, 0, h * 0.25];
    pivot = c;
    insert = (u) => {
      const t = exitDome(c, u, a, h);
      return [c[0] + u[0] * t, c[1] + u[1] * t, c[2] + u[2] * t];
    };
  }
  /** A stem from the base to a head centred at P, `r` its radius: aimed from the pivot, set in where
   *  that line leaves the foam (or crosses the mouth) — never past the head itself. */
  const toHead = (line: string, P: V3, r: number, spin: number) => {
    const u0 = unit([P[0] - pivot[0], P[1] - pivot[1], P[2] - pivot[2]]);
    let at = insert(u0);
    const far = Math.hypot(P[0] - pivot[0], P[1] - pivot[1], P[2] - pivot[2]) - r - 10;
    if (!vessel && Math.hypot(at[0] - pivot[0], at[1] - pivot[1], at[2] - pivot[2]) > far) at = [pivot[0] + u0[0] * Math.max(0, far), pivot[1] + u0[1] * Math.max(0, far), pivot[2] + u0[2] * Math.max(0, far)];
    const u = unit([P[0] - at[0], P[1] - at[1], P[2] - at[2]]);
    push(line, at, u, Math.hypot(P[0] - at[0], P[1] - at[1], P[2] - at[2]) + r, spin);
  };
  /** A stem leaving the base along (az, tilt), reaching `reach` out seen from above. */
  const outward = (line: string, azRad: number, tilt: number, reach: number, spin: number, bend?: number) => {
    const u = dirOf(azRad, tilt);
    const at = insert(u);
    const sin = Math.max(0.3, Math.sin((tilt * Math.PI) / 180));
    const out = Math.max(40, reach - Math.hypot(at[0], at[1]));
    push(line, at, u, out / sin, spin, bend);
  };

  const headZ = (it: HeadItem, onStem: boolean): number => {
    if (onStem) return H * 1.1;
    if (it.x >= fallFrom - R * 0.06) {
      const start = H * Math.sqrt(1 - (0.85 / 1.1) ** 2);
      return start + (H * 0.2 - start) * clamp((it.x - fallFrom) / (R * 0.72), 0, 1);
    }
    const z = H * Math.sqrt(Math.max(0, 1 - (Math.hypot(it.x - cx, it.y) / rim) ** 2));
    return form === "cushion" ? H - (H - z) * 0.6 : z;
  };
  // The plan's own layout: its heads, its greens, its orchids. A garden's "stem" item stands the head
  // after it proud — composeFlowers' order, as the room reads it.
  let afterStem = false;
  let lowest = Infinity;
  const all = composeFlowers(auto);
  const heads: string[] = [];
  for (const it of all) {
    if (it.t === "stem") {
      afterStem = true;
      continue;
    }
    if (!laid(it) || !it.ln || !byLine.has(it.ln)) {
      afterStem = false;
      continue;
    }
    if (isHead(it)) {
      const z = headZ(it, afterStem);
      toHead(it.ln, [it.x, it.y, z], it.r, deg(it.rot));
      if (!afterStem && it.x < fallFrom - R * 0.06) lowest = Math.min(lowest, z);
      if (it.t === "head") heads.push(it.ln);
    } else if (it.t === "green") {
      outward(it.ln, it.ang, 74 + rnd() * 18, Math.hypot(it.x + Math.cos(it.ang) * it.len, it.y + Math.sin(it.ang) * it.len), rnd() * 360);
    } else {
      outward(it.ln, it.ang, 102 + rnd() * 14, Math.hypot(it.x, it.y) + it.len, rnd() * 360, 25);
    }
    afterStem = false;
  }
  // FULL: the side down to the base, in rings of the mix, where the plan (seen from above) laid none.
  const ringLines = heads.length ? heads : all.filter((it): it is HeadItem => it.t === "fill" && !!it.ln && byLine.has(it.ln)).map((it) => it.ln!);
  if (full && form !== "cascade" && ringLines.length && Number.isFinite(lowest)) {
    const rbar = ringLines.reduce((s, id) => s + lineHeadRadius(byLine.get(id)!), 0) / ringLines.length;
    const flat = form === "cushion" ? 0.6 : 1;
    const rho = (z: number) => {
      const q = 1 - (1 - z / H) / flat;
      const dome = q <= 0 ? 1 : Math.sqrt(Math.max(0, 1 - q * q));
      const zw = H * TUCK_FROM;
      const tuck = z >= zw ? 1 : Math.sqrt(1 - (1 - TUCK_TO * TUCK_TO) * ((zw - z) / zw) ** 2);
      return rim * Math.min(0.96, dome) * tuck;
    };
    const floor = vessel ? rbar * 0.3 : Math.max(rbar * 0.5, base.hMm * 0.3);
    let level = 0;
    for (let z = lowest - LEVEL_STEP * rbar; z > floor && level < 6; z -= LEVEL_STEP * rbar, level++) {
      const p = rho(z);
      const n = clamp(Math.floor((TAU * p) / (LEVEL_SPACING * rbar)), 5, 64);
      const phase = (level % 2) * 0.5;
      for (let k = 0; k < n; k++) {
        const a = (TAU * (k + phase)) / n;
        toHead(ringLines[(k * 5 + level * 3 + (spec.seed % 7)) % ringLines.length], [cx + p * Math.cos(a), p * Math.sin(a), z], rbar, deg(a * 3.7 + k));
      }
    }
  }
  // A line the layout found no room for (a filler crowded out by the heads) still goes in, its typed
  // count: in among the heads, or — a green, an orchid — out round the rim.
  for (const [id, line, n] of unlaid(spec, stems)) {
    const role = FLOWER_KIND_BY_ID[line.kind].role;
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU;
      if (role === "green" || role === "trail") {
        outward(id, a, role === "green" ? 80 + rnd() * 12 : 104 + rnd() * 10, R * (0.9 + rnd() * 0.15), rnd() * 360, role === "trail" ? 25 : undefined);
        continue;
      }
      const d = Math.sqrt(rnd()) * rim * 0.85;
      const it = { x: cx + d * Math.cos(a), y: d * Math.sin(a) } as HeadItem;
      toHead(id, [it.x, it.y, headZ(it, false) * 0.97], lineHeadRadius(line), rnd() * 360);
    }
  }
  return cleanStructure({ base, stems: thinTo(stems, MAX_STEMS) });
}

/** The row's lines the layout laid no stem of, each with how many its spec says (at least one). */
function unlaid(spec: FlowerDrawSpec, stems: readonly PlacedStem[]): [string, FlowerDrawSpec["lines"][number], number][] {
  const have = new Set(stems.map((s) => s.line));
  return spec.lines.filter((l) => l.id && !have.has(l.id)).map((l) => [l.id!, l, Math.max(1, Math.min(MAX_STEMS, Math.round(l.qty)))]);
}

/** At most `max` of `list`, dropped evenly so the mix survives. */
function thinTo<T>(list: T[], max: number): T[] {
  if (list.length <= max) return list;
  const out: T[] = [];
  for (let i = 0; i < max; i++) out.push(list[Math.floor((i * list.length) / max)]);
  return out;
}

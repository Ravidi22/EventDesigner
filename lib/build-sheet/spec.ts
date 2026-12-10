// THE BUILD SPEC — what a workshop must be told that the item's look does not say (2026-12-05, the
// manufacturing drawing: "everything they need to create it").
//
// The catalog knows what an item LOOKS like (a shape, a height, a colour, a material word). It does not
// know that the top is 18 mm birch ply, that the frame is a 40×40×2 tube, that the paint is RAL 9005 or
// that two parts are dowelled. Those are typed per part, in `MapAppearance.build`, and every one of them
// is optional: a part that says nothing is built from its material's DEFAULT stock (./stock.ts), and the
// sheet marks such a line "ברירת מחדל" so the workshop knows it is an assumption, not an instruction.
//
// PURE. Run: npm run check:build-sheet
import type { MapAppearance } from "@/lib/catalog/types";

/** What is typed for one part. */
export interface PartBuild {
  /** The stock it is cut from, in the workshop's words — "לוח אורן 18 מ״מ", "צינור 40×40×2". */
  stock?: string;
  /** The stock's thickness, mm — what a sheet part is cut at. */
  thicknessMm?: number;
  /** The finish by its code — "RAL 9005 מט", "לכה שקופה". */
  finishCode?: string;
  /** How it joins what it touches — "ברגים נסתרים", "ריתוך רציף". */
  joint?: string;
  note?: string;
}

/** A screw, a bolt, a hinge: what the build cannot draw and the workshop must buy (DECIDE 3). */
export interface Hardware {
  name: string;
  /** "M8 × 40", "4 × 30" — words, as the workshop writes them. */
  size?: string;
  qty: number;
}

/** What is typed for the sheet. `parts` is keyed by the part's key (lib/build-sheet/derive.ts:
 *  "<piece>:<n>", "shape:<n>"). */
export interface BuildSpec {
  parts?: Record<string, PartBuild>;
  hardware?: Hardware[];
  code?: string;
  revision?: string;
  tolerance?: string;
  notes?: string;
}

/** The tolerance a sheet states when nobody typed one (ISO 2768-m is what a general workshop reads). */
export const DEFAULT_TOLERANCE = "מידות ±1 מ״מ · זוויות ±0.5°";

const text = (v: unknown, max: number): string | undefined => {
  if (typeof v !== "string") return undefined;
  const t = v.replace(/\s+/g, " ").trim().slice(0, max);
  return t || undefined;
};
const mm = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) && v > 0 && v <= 2000 ? Math.round(v * 10) / 10 : undefined);

export function cleanPartBuild(raw: unknown): PartBuild | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const out: PartBuild = {};
  const stock = text(r.stock, 80);
  const thicknessMm = mm(r.thicknessMm);
  const finishCode = text(r.finishCode, 60);
  const joint = text(r.joint, 80);
  const note = text(r.note, 240);
  if (stock) out.stock = stock;
  if (thicknessMm) out.thicknessMm = thicknessMm;
  if (finishCode) out.finishCode = finishCode;
  if (joint) out.joint = joint;
  if (note) out.note = note;
  return Object.keys(out).length ? out : undefined;
}

/** A stored spec, cleaned: only the words and numbers a sheet may print. Undefined = nothing typed. */
export function cleanBuildSpec(raw: unknown): BuildSpec | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const out: BuildSpec = {};
  const parts: Record<string, PartBuild> = {};
  if (r.parts && typeof r.parts === "object") {
    for (const [id, v] of Object.entries(r.parts as Record<string, unknown>)) {
      const p = cleanPartBuild(v);
      if (p) parts[id] = p;
    }
  }
  if (Object.keys(parts).length) out.parts = parts;
  if (Array.isArray(r.hardware)) {
    const hw = r.hardware.flatMap((h): Hardware[] => {
      if (!h || typeof h !== "object") return [];
      const o = h as Record<string, unknown>;
      const name = text(o.name, 80);
      const qty = typeof o.qty === "number" && Number.isFinite(o.qty) ? Math.round(o.qty) : NaN;
      if (!name || !(qty >= 1 && qty <= 9999)) return [];
      const size = text(o.size, 40);
      return [{ name, qty, ...(size ? { size } : {}) }];
    });
    if (hw.length) out.hardware = hw.slice(0, 40);
  }
  const code = text(r.code, 40);
  const revision = text(r.revision, 12);
  const tolerance = text(r.tolerance, 80);
  const notes = text(r.notes, 600);
  if (code) out.code = code;
  if (revision) out.revision = revision;
  if (tolerance) out.tolerance = tolerance;
  if (notes) out.notes = notes;
  return Object.keys(out).length ? out : undefined;
}

export const buildSpecOf = (a: MapAppearance | undefined): BuildSpec => cleanBuildSpec(a?.build) ?? {};

/** The appearance with `spec` written as its build spec (nothing typed = the key removed). */
export function withBuildSpec(a: MapAppearance, spec: BuildSpec | undefined): MapAppearance {
  const clean = cleanBuildSpec(spec);
  const { build: _old, ...rest } = a;
  void _old;
  return clean ? { ...rest, build: clean as unknown as Record<string, unknown> } : rest;
}

/** One part's typed answers changed (undefined/empty patch fields removed). */
export function withPartBuild(spec: BuildSpec, id: string, patch: Partial<PartBuild>): BuildSpec {
  const merged = { ...(spec.parts?.[id] ?? {}), ...patch };
  const next = cleanPartBuild(merged);
  const parts = { ...(spec.parts ?? {}) };
  if (next) parts[id] = next;
  else delete parts[id];
  return { ...spec, parts: Object.keys(parts).length ? parts : undefined };
}

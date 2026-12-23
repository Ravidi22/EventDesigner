// A SHAPE'S FILL PATTERN (EVE-134) — the "דוגמת מילוי" of the item editor's מילוי fold: a quilted
// DIAMOND lattice across the shape's visible face, or נטיפים — hanging strands of crystal drops filling
// the shape instead of a solid (lib/catalog/types.ts ShapeInfill).
//
// What is stored is whole millimetres, read ONLY through `cleanInfill`: anything else — an unknown kind,
// a size that is no number — is no infill at all, and a number out of range is held to its range. The
// geometry (where the lattice and the strands go) is lib/element/infill.ts, shared by the 3D room and
// the editor's drawings.
//
// PURE. Run: npm run check:infill
import type { ShapeInfill } from "./types";

export type InfillKind = ShapeInfill["kind"];

/** A diamond's width (mm) — from one side point to the other. */
export const DIAMOND_SIZE_MM = { min: 40, max: 600, default: 150 } as const;
/** How far the piping stands proud of the face (mm). */
export const DIAMOND_RELIEF_MM = { min: 2, max: 40, default: 10 } as const;
/** Between two strands of drops (mm). */
export const DRIP_SPACING_MM = { min: 20, max: 300, default: 60 } as const;
/** One drop's length (mm). */
export const DRIP_DROP_MM = { min: 8, max: 60, default: 20 } as const;

const held = (v: unknown, r: { min: number; max: number }): number | undefined =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(r.max, Math.max(r.min, Math.round(v))) : undefined;

/** A stored infill as the readers may trust it, or undefined for none. */
export function cleanInfill(raw: unknown): ShapeInfill | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as Record<string, unknown>;
  if (o.kind === "diamond") {
    const sizeMm = held(o.sizeMm, DIAMOND_SIZE_MM) ?? DIAMOND_SIZE_MM.default;
    const reliefMm = held(o.reliefMm, DIAMOND_RELIEF_MM);
    return { kind: "diamond", sizeMm, ...(reliefMm !== undefined ? { reliefMm } : {}) };
  }
  if (o.kind === "drips") {
    return { kind: "drips", spacingMm: held(o.spacingMm, DRIP_SPACING_MM) ?? DRIP_SPACING_MM.default, dropMm: held(o.dropMm, DRIP_DROP_MM) ?? DRIP_DROP_MM.default };
  }
  return undefined;
}

/** The infill a pick of `kind` starts with — its defaults; "plain" is none. */
export function defaultInfill(kind: InfillKind | "plain"): ShapeInfill | undefined {
  if (kind === "diamond") return { kind: "diamond", sizeMm: DIAMOND_SIZE_MM.default };
  if (kind === "drips") return { kind: "drips", spacingMm: DRIP_SPACING_MM.default, dropMm: DRIP_DROP_MM.default };
  return undefined;
}

/** A diamond's relief, its default when none was typed. */
export const diamondRelief = (i: Extract<ShapeInfill, { kind: "diamond" }>): number => i.reliefMm ?? DIAMOND_RELIEF_MM.default;

const cm = (mm: number) => {
  const v = Math.round(mm) / 10;
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
};

/** What the מילוי fold's summary says of an infill: "יהלום 15 ס״מ", "נטיפים כל 6 ס״מ". */
export function infillLabel(i: ShapeInfill | undefined): string | null {
  const c = cleanInfill(i);
  if (!c) return null;
  return c.kind === "diamond" ? `יהלום ${cm(c.sizeMm)} ס״מ` : `נטיפים כל ${cm(c.spacingMm)} ס״מ`;
}

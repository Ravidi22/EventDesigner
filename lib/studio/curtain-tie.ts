// A curtain TIED on its rod (spec docs/superpowers/specs/2026-12-25-star-tent-and-rod-ties-design.md
// §1B): the cloth closed at the rod over its whole length, gathered at a height from the floor to one
// end, to both, or to the middle (an hourglass), then falling to the floor or its drop. Pure: the
// plan, the print and the 3D room all read the shape from here, so the three never disagree.
//
// ONE reader decides whether a curtain is tied at all: `curtainTieOf`. A tie is read only on a ROD
// rail and only on cloth (never a bare rod); one kept on a curtain moved to a wall is left in place
// and not read, so moving it back restores it (DECIDE 9a).

import type { Rail } from "./rail";

/** Where the cloth is gathered: to the rod's first point (לצד א׳), its last (לצד ב׳), each half to its
 *  own end (לשני הצדדים), or the middle (באמצע). */
export type TieAt = "start" | "end" | "both" | "middle";
/** What holds it: absent = a band of the curtain's own cloth; brass = a holdback; rope = a cord with
 *  a tassel. */
export type TieLook = "brass" | "rope";

export interface CurtainTie {
  at: TieAt;
  /** The tie's height from the floor, mm (typed in cm). Clamped on read (`tieHeightMm`). */
  heightMm: number;
  look?: TieLook;
}

export const TIE_AT: readonly { at: TieAt; label: string }[] = [
  { at: "start", label: "לצד א׳" },
  { at: "end", label: "לצד ב׳" },
  { at: "both", label: "לשני הצדדים" },
  { at: "middle", label: "באמצע" },
];
export const TIE_LOOKS: readonly { look: TieLook | undefined; label: string }[] = [
  { look: undefined, label: "בד" },
  { look: "brass", label: "פליז" },
  { look: "rope", label: "חבל" },
];

/** The tie is never closer than this to the hem, nor than TIE_BELOW_TOP_MM to the rod. */
export const TIE_ABOVE_HEM_MM = 100;
export const TIE_BELOW_TOP_MM = 300;
/** How wide the cloth is gathered at the tie: 12% of the rod, 15–45 cm. */
const GATHER_SHARE = 0.12;
const GATHER_MIN_MM = 150;
const GATHER_MAX_MM = 450;
/** A side tie's foot flares to this many gathered widths; the hourglass's to this share of the rod. */
const SIDE_FOOT = 1.6;
const MIDDLE_FOOT = 0.6;

/** THE reader: the tie a curtain carries, or null — only on a rod, only on cloth, and only a tie that
 *  is one: a place nobody offers, or no height, is a forged row, and drawing it threw for every
 *  viewer of the plan. */
export function curtainTieOf(holder: { tie?: CurtainTie } | null | undefined, rail: Rail | null | undefined, bare = false): CurtainTie | null {
  const tie = holder?.tie;
  if (!tie || bare || rail?.type !== "rod") return null;
  if (!TIE_AT.some((o) => o.at === tie.at) || !Number.isFinite(tie.heightMm)) return null;
  return tie;
}

/** A new tie's height: a third of the drop above the hem, rounded to 10 cm (PR 100's door rule). */
export function defaultTieHeightMm(topMm: number, bottomMm = 0): number {
  const drop = Math.max(0, topMm - bottomMm);
  return clampTie(Math.round((bottomMm + drop / 3) / 100) * 100, topMm, bottomMm);
}

/** The tie's height as read: held between the hem + 10 cm and the rod − 30 cm (a curtain too short
 *  for both: halfway). */
export function tieHeightMm(tie: Pick<CurtainTie, "heightMm">, topMm: number, bottomMm = 0): number {
  return clampTie(tie.heightMm, topMm, bottomMm);
}
function clampTie(h: number, top: number, bottom: number): number {
  const lo = bottom + TIE_ABOVE_HEM_MM;
  const hi = top - TIE_BELOW_TOP_MM;
  if (hi < lo) return Math.round((top + bottom) / 2);
  return Math.round(Math.max(lo, Math.min(hi, h)));
}

/** A curtain's hem, mm from the floor: 0, or the top less a drop shorter than it. */
export function hemMm(topMm: number, dropMm: number | undefined): number {
  return dropMm && dropMm > 0 && dropMm < topMm ? topMm - dropMm : 0;
}

/** The plan's words for a tie — "קשור 1.20", metres as every figure drawn on a plan — at the height the
 *  room holds it (`tieHeightMm`), never the typed one a lower rod has since clamped. */
export function tieLabel(tie: Pick<CurtainTie, "heightMm">, topMm: number, dropMm?: number): string {
  return `קשור ${(tieHeightMm(tie, topMm, hemMm(topMm, dropMm)) / 1000).toFixed(2)}`;
}

/** How wide the cloth is gathered at the tie, mm, on a rod `lengthMm` long. */
export function tieGatherMm(lengthMm: number): number {
  return Math.max(GATHER_MIN_MM, Math.min(GATHER_MAX_MM, GATHER_SHARE * lengthMm));
}

/** How many ties hold it — the packing list counts them (`PackRow.ties`). */
export function tiesCount(tie: Pick<CurtainTie, "at">): number {
  return tie.at === "both" ? 2 : 1;
}

/** One cloth of a tied curtain, as stretches ALONG the rod (`u` mm from its first point) at the rod,
 *  at the tie and at the hem. A tie to both sides is two cloths meeting at the middle. */
export interface TiedCloth {
  top: readonly [number, number];
  tie: readonly [number, number];
  bottom: readonly [number, number];
}

/** The cloths of a curtain on a rod `L` long tied as `tie` (the §1B table). */
export function tiedCloths(L: number, at: TieAt): TiedCloth[] {
  const W = Math.min(tieGatherMm(L), L);
  const foot = Math.min(SIDE_FOOT * W, L);
  switch (at) {
    case "start":
      return [{ top: [0, L], tie: [0, W], bottom: [0, foot] }];
    case "end":
      return [{ top: [0, L], tie: [L - W, L], bottom: [L - foot, L] }];
    case "both": {
      const w = Math.min(W, L / 2);
      const f = Math.min(foot, L / 2);
      return [
        { top: [0, L / 2], tie: [0, w], bottom: [0, f] },
        { top: [L / 2, L], tie: [L - w, L], bottom: [L - f, L] },
      ];
    }
    case "middle": {
      const m = MIDDLE_FOOT * L;
      return [{ top: [0, L], tie: [L / 2 - W / 2, L / 2 + W / 2], bottom: [L / 2 - m / 2, L / 2 + m / 2] }];
    }
  }
}

/** A cloth's stretch along the rod at height `z`: from the rod down to the tie its edges sweep on a
 *  square root (wide for long, then quickly in — the curve the openings' tie-back uses); from the
 *  tie to the hem, straight out to the foot. */
export function clothSpanAt(c: TiedCloth, z: number, topMm: number, tieMm: number, bottomMm: number): [number, number] {
  if (z >= tieMm) {
    const s = topMm > tieMm ? Math.sqrt(Math.max(0, Math.min(1, (z - tieMm) / (topMm - tieMm)))) : 1;
    return [c.tie[0] + (c.top[0] - c.tie[0]) * s, c.tie[1] + (c.top[1] - c.tie[1]) * s];
  }
  const s = tieMm > bottomMm ? Math.max(0, Math.min(1, (tieMm - z) / (tieMm - bottomMm))) : 1;
  return [c.tie[0] + (c.bottom[0] - c.tie[0]) * s, c.tie[1] + (c.bottom[1] - c.tie[1]) * s];
}

/** Where each tie holds the cloth, mm along the rod: the middle of each gathered bunch. */
export function tiePointsU(L: number, at: TieAt): number[] {
  return tiedCloths(L, at).map((c) => (c.tie[0] + c.tie[1]) / 2);
}

/** A tie as stored after a change: `at` null takes it off; a new tie starts at the default height. */
export function withTie(prev: CurtainTie | undefined, patch: { at?: TieAt | null; heightMm?: number; look?: TieLook | null }, topMm: number, bottomMm = 0): CurtainTie | null {
  if (patch.at === null) return null;
  const at = patch.at ?? prev?.at;
  if (!at) return null;
  const heightMm = Math.round(patch.heightMm ?? prev?.heightMm ?? defaultTieHeightMm(topMm, bottomMm));
  const look = patch.look === null ? undefined : (patch.look ?? prev?.look);
  return { at, heightMm, ...(look ? { look } : {}) };
}

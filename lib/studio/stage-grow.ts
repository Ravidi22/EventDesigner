// The stage tool's "הרחבת הבמה" (connected drawings, spec docs/superpowers/specs/2026-11-20-connected-
// drawings-design.md §3, DECIDEs 8 and 14; EVE-205). A stage drawn off another stage closes along its
// border (closeJoined, lib/studio/joins.ts) and is then either a NEW stage flush against it, or the
// stage it started on GROWN by it: the existing mergeStages, with the started stage as the anchor.
// Pure, no DOM, self-checked: `npm run check:stage-grow`.
import { itemSpan, mergeStages, stageHeight, type DeckLookup, type StagePlacement } from "@/lib/design-document/stage";
import type { Point, StageBuild, StageStair } from "@/lib/design-document/types";

export interface StageGrowth {
  /** The grown stage, in its own new frame (mergeStages): set all three. */
  stage: StageBuild;
  position: Point;
  rotation: number;
  /** The started stage's edge items that stood, whole or in part, on the stretch the piece now
   *  covers: a seam takes what stands on it, as in every merge (homeItem) — gone, or cut short or in
   *  two round the piece. Named before the click (Ctrl+Z brings them back). */
  swallowed: StageStair[];
}

/** `started` grown by `piece` (a stage drawn flush against it). The grown stage keeps the started
 *  one's id, frame of reference, settings, levels and decks (DECIDE 8): the piece stands at the
 *  started stage's HEIGHT, on its decks, with no edge items, levels or shape fields of its own. So a
 *  grow never raises a level. Only the decks put by hand in the piece (StageBuild.pieces) come across.
 *  Null when the two do not make one stage without a hole. */
export function growStage(started: StagePlacement, piece: StagePlacement, deckOf: DeckLookup): StageGrowth | null {
  const heightMm = started.stage.heightMm && started.stage.heightMm > 0 ? started.stage.heightMm : stageHeight(started.stage, deckOf);
  const { roundedMm: _r, roundedAt: _ra, bowMm: _b, levels: _l, stairs: _s, exceed: _e, ...own } = piece.stage;
  const part: StagePlacement = { ...piece, stage: { ...own, decks: started.stage.decks, ...(heightMm > 0 ? { heightMm } : {}), stairs: [] } };
  const merged = mergeStages([started, part], deckOf);
  if (!merged) return null;
  // An item goes on clamped to the merged sides, in as many pieces as sides it meets (`<id>~k`,
  // homeItem): what it lost is its stretch less the pieces' widths. A level's items are kept whole.
  const carried = new Map<string, number>();
  for (const it of merged.stage.stairs ?? []) {
    const id = it.id.split("~")[0];
    carried.set(id, (carried.get(id) ?? 0) + it.widthMm);
  }
  const swallowed = (started.stage.stairs ?? []).filter((it) => {
    if (it.level) return false;
    const sp = itemSpan(started.stage, it);
    return (carried.get(it.id) ?? 0) < (sp ? sp.to - sp.from : it.widthMm) - 5;
  });
  return { ...merged, swallowed };
}

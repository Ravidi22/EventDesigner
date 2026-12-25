"use client";
// THE ITEM EDITOR'S 3D VIEW — the item in a room of its own, filling the view (Plan 2, direction B:
// "תלת־ממד" is a tab beside תוכנית · חזית · צד, no longer a pane in the canvas's corner). The same
// room as the old pane (../scene-pane.tsx): the build settles before it runs, the camera follows the
// subject's focus until the designer orbits away, glass opens on the dark studio backdrop. The host
// mounts it on the first visit to the tab and then only HIDES it — shaders compile once per GL
// context, so one context per editing session.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { builtPieces, cutParts, cutViewsOf, levelViews, pieceLooks, pieceOwners, rodParts, shellParts, turnableParts, type CutView, type LevelView, type PartEnvelope, type PieceHit, type RodView, type ShellView } from "@/lib/scene/pieces";
import type { PartKey } from "@/lib/catalog/part-registry";
import type { MaterialRef, Scene } from "@/lib/scene/types";
import { partInset, type PartInset } from "@/lib/build-sheet/inset";
import { detectDevice } from "@/components/scene/device";
import { BackdropSwitch, NO_ZONES, PaneViewer, type SceneSubject, useFollowedFocus, useSceneBackdrop, useSettledScene } from "../scene-pane";

/** The parts a room built, and the look each was drawn in (lib/scene/pieces.ts). */
export interface BuiltParts {
  built: ReadonlySet<PartKey>;
  looks: ReadonlyMap<PartKey, MaterialRef>;
  /** The body each part was built on — what a pick names as its owner and a highlight must name. */
  owners: ReadonlyMap<PartKey, string>;
  /** The parts that stand on an axis and can take a turned form (lib/scene/pieces.ts turnableParts). */
  turnable: ReadonlySet<PartKey>;
  /** Each turnable part's first envelope in mm — part mode's proportions and the "צורה" card's מידות. */
  envelopes: ReadonlyMap<PartKey, PartEnvelope>;
  /** The parts built as named arms, which can take a rod form (lib/scene/pieces.ts rodParts). */
  rods: ReadonlySet<PartKey>;
  /** Each arm part's view: its longest run as built, its end now, what it starts from and carries, its copies. */
  runs: ReadonlyMap<PartKey, RodView>;
  /** The CUT parts the room built (lib/scene/pieces.ts cutParts) — a chandelier's crystal and every
   *  tier's stones, a candlestick's drops, a chair's seat and back: the strand card shows only where the
   *  build has its part. */
  cuts: ReadonlySet<PartKey>;
  /** The item's strands were laid shorter to keep within STONES_MAX (ruling F-a): the strand card notes it. */
  stonesTrimmed: boolean;
  /** A chair's seat, back or back fill as its cut card and part mode measure and draw it — its frame as
   *  built and the item round it (lib/scene/pieces.ts cutViewsOf); null where the build has none to cut. */
  cutViewOf(piece: PartKey): CutView | null;
  /** Each shell part the room built, as its card reads it (lib/scene/pieces.ts shellParts): its copies,
   *  its wall as built (grey until set), and the fields the card offers on this build. */
  shells: ReadonlyMap<PartKey, ShellView>;
  /** Part mode's inset: the whole item from the front with `piece` marked (lib/build-sheet/inset.ts),
   *  drawn once per settled build and part, on first asking. */
  insetOf(piece: PartKey): PartInset | null;
  /** A part's levels as built, bottom first (lib/scene/pieces.ts levelViews) — the סידור card's grey. */
  levelsOf(piece: PartKey, style?: string): readonly LevelView[];
}

/** A part's levels off one settled build, each part read once and kept for the build's life. */
function levelsOfScene(scene: Scene): (piece: PartKey, style?: string) => readonly LevelView[] {
  const read = new Map<string, readonly LevelView[]>();
  return (piece, style) => {
    const k = `${piece}|${style ?? ""}`;
    if (!read.has(k)) read.set(k, levelViews(scene, piece, style));
    return read.get(k)!;
  };
}

/** A part's inset off one settled build, each part drawn once and kept for the build's life. */
function insetsOf(scene: Scene): (piece: PartKey) => PartInset | null {
  const drawn = new Map<PartKey, PartInset | null>();
  return (piece) => {
    if (!drawn.has(piece)) drawn.set(piece, partInset(scene, piece));
    return drawn.get(piece) ?? null;
  };
}

export function ItemSceneView({
  subject,
  highlight,
  onPick,
  onOpen,
  hidden,
  studioFirst,
  emptyText,
  onPieces,
}: {
  /** Null while there is nothing to stand in the room. */
  subject: SceneSubject | null;
  /** The part outlined in the room (Task 11 names it from the tree's selection). */
  highlight: PieceHit | null;
  /** A click on the model: the part under it, or null for empty space. */
  onPick: (hit: PieceHit | null) => void;
  /** A double-click on a part (after its two picks): the editor opens a turnable part alone. */
  onOpen?: (hit: PieceHit) => void;
  hidden: boolean;
  /** Opens on the studio backdrop: glass, crystal or a light (lib/scene/item-scene.ts opensInStudio). */
  studioFirst: boolean;
  emptyText: string;
  /** What the settled room built — the parts and the look of each (the tree's absent parts and its
   *  swatches); null while nothing is built. Told once per build, never per frame. */
  onPieces?: (pieces: BuiltParts | null) => void;
}) {
  const { scene: built, focus, pending } = useSettledScene(subject);
  const { scene, backdrop, pickBackdrop, settings } = useSceneBackdrop(built, studioFirst);
  // Read off the settled build itself (not the backdrop's copy, which only re-lays the floor).
  const pieces = useMemo<BuiltParts | null>(
    () => (built ? { built: builtPieces(built), looks: pieceLooks(built), owners: pieceOwners(built), ...turnableParts(built), ...rodParts(built), ...cutParts(built), cutViewOf: cutViewsOf(built), shells: shellParts(built), insetOf: insetsOf(built), levelsOf: levelsOfScene(built) } : null),
    [built],
  );
  const onPiecesRef = useRef(onPieces);
  useEffect(() => {
    onPiecesRef.current = onPieces;
  }, [onPieces]);
  useEffect(() => {
    onPiecesRef.current?.(pieces);
  }, [pieces]);
  const [device] = useState(() => (typeof window !== "undefined" ? detectDevice() : undefined));
  const { viewpoints, activeId, recentre, onLeave } = useFollowedFocus(focus);
  // The hint says how a part is picked — until the first pick shows it was understood.
  const [picked, setPicked] = useState(false);
  // ONE pick for the viewer's lifetime, reading the host's latest through a ref: a new function per
  // render would defeat PaneViewer's memo, and the hidden viewer would reconcile its whole tree on
  // every plan drag frame.
  const onPickRef = useRef(onPick);
  useEffect(() => {
    onPickRef.current = onPick;
  }, [onPick]);
  const pick = useCallback((hit: PieceHit | null) => {
    if (hit) setPicked(true);
    onPickRef.current(hit);
  }, []);
  const onOpenRef = useRef(onOpen);
  useEffect(() => {
    onOpenRef.current = onOpen;
  }, [onOpen]);
  const open = useCallback((hit: PieceHit) => onOpenRef.current?.(hit), []);

  return (
    <div className={"absolute inset-0 bg-inset " + (hidden ? "invisible pointer-events-none" : "")} aria-hidden={hidden} data-scene-view={hidden ? "hidden" : "shown"}>
      {scene ? (
        <PaneViewer
          scene={scene}
          settings={settings}
          mode="author"
          author
          device={device}
          viewpoints={viewpoints}
          zones={NO_ZONES}
          activeId={activeId}
          recentre={recentre}
          tour={null}
          playing={false}
          onLeave={onLeave}
          hidden={hidden}
          compact
          onPick={pick}
          onOpen={open}
          highlight={highlight}
          className="h-full w-full"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center px-4 text-center text-caption text-muted">{pending ? "בונה את החלל…" : emptyText}</div>
      )}
      {/* The tabs hold the top-start corner, the bar the foot's middle: the backdrop takes the top end. */}
      <BackdropSwitch value={backdrop} onChange={pickBackdrop} tabbable={!hidden} className="absolute top-4 end-4 z-10" />
      {scene && !picked && (
        // Above the quick bar's band (two rows at 1280), never beside it.
        <div className="pointer-events-none absolute bottom-[112px] start-4 z-10">
          <span className="rounded-pill bg-ink/85 px-3 py-1.5 text-[13px] text-canvas">לחיצה על חלק בדגם בוחרת אותו</span>
        </div>
      )}
    </div>
  );
}

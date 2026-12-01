"use client";
// THE ITEM EDITOR'S 3D VIEW — the item in a room of its own, filling the view (Plan 2, direction B:
// "תלת־ממד" is a tab beside תוכנית · חזית · צד, no longer a pane in the canvas's corner). The same
// room as the old pane (../scene-pane.tsx): the build settles before it runs, the camera follows the
// subject's focus until the designer orbits away, glass opens on the dark studio backdrop. The host
// mounts it on the first visit to the tab and then only HIDES it — shaders compile once per GL
// context, so one context per editing session.
import { useCallback, useEffect, useRef, useState } from "react";
import type { PieceHit } from "@/lib/scene/pieces";
import { detectDevice } from "@/components/scene/device";
import { BackdropSwitch, NO_ZONES, PaneViewer, type SceneSubject, useFollowedFocus, useSceneBackdrop, useSettledScene } from "../scene-pane";

export function ItemSceneView({
  subject,
  highlight,
  onPick,
  hidden,
  glassy,
  emptyText,
}: {
  /** Null while there is nothing to stand in the room. */
  subject: SceneSubject | null;
  /** The part outlined in the room (Task 11 names it from the tree's selection). */
  highlight: PieceHit | null;
  /** A click on the model: the part under it, or null for empty space. */
  onPick: (hit: PieceHit | null) => void;
  hidden: boolean;
  /** Mostly clear glass or crystal (lib/scene/item-scene.ts isGlassy). */
  glassy: boolean;
  emptyText: string;
}) {
  const { scene: built, focus, pending } = useSettledScene(subject);
  const { scene, backdrop, pickBackdrop, settings } = useSceneBackdrop(built, glassy);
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

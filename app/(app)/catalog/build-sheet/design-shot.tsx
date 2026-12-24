"use client";
// THE DESIGN PICTURE ON THE SHEET (2026-12-05, Ravid: "might be good to put the design on the PDF —
// for colour and pattern"). A drawing says how big and at what angle; it cannot say what the piece
// looks like finished. This is a small live 3D view of the item in its chosen shade — the same room
// the product's 3D dialog stands it in — and a still of it, drawn by the 3D export's own renderer
// (components/scene/export), that the sheet prints beside the dimensions. The designer turns the item
// and the picture follows; nothing is stored.
//
// The still is read in the SAME task as its render (the export renderer keeps no drawing buffer).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Product } from "@/lib/catalog/types";
import { clientProduct } from "@/lib/client-portal/safe-product";
import { isGlassy, itemScene } from "@/lib/scene/item-scene";
import type { ShotPose } from "@/lib/scene/shots";
import { detectDevice } from "@/components/scene/device";
import type { ViewerHandle } from "@/components/scene/viewer-handle";
import { useExportRenderer } from "../../scene/use-export";
import { productViewerKey } from "../product-viewer-key";
import { NO_ZONES, PaneViewer, useFollowedFocus, useSceneBackdrop, useSettledScene, type SceneSubject } from "../scene-pane";

/** The still's size — the sheet's picture box is about 1.6 : 1. */
const SHOT = { w: 1200, h: 744 };
/** The camera flies to the item on arrival; the first still waits for it to land. */
const FIRST_SHOT_MS = 2400;
/** After the designer lets go of the item (or stops zooming) the picture is taken again. */
const AFTER_TURN_MS = 450;

/** The live camera as a plan-space pose (plan mm, z up — the export renderer's own frame). */
function poseOf(handle: ViewerHandle): ShotPose {
  const cam = handle.camera;
  const p = cam.position;
  const d = cam.getWorldDirection(cam.position.clone());
  const eye = { x: p.x * 1000, y: p.z * 1000, z: p.y * 1000 };
  return {
    eye,
    look: { x: eye.x + d.x * 1000, y: eye.y + d.z * 1000, z: eye.z + d.y * 1000 },
    fovDeg: (cam as { fov?: number }).fov ?? 40,
    rollDeg: 0,
  };
}

export function DesignShotPane({ product, shade, onShot }: { product: Product; shade: string | undefined; onShot: (dataUrl: string | null) => void }) {
  const safe = useMemo(() => clientProduct(product), [product]);
  const subject: SceneSubject = useMemo(() => ({ key: productViewerKey(product, shade), build: () => itemScene(safe, shade) }), [product, safe, shade]);
  const studioFirst = useMemo(() => isGlassy(safe), [safe]);
  const { scene: built, focus, pending } = useSettledScene(subject);
  const { scene, settings } = useSceneBackdrop(built, studioFirst);
  // The camera flies to the item when the focus BECOMES active after the viewer is up (the product
  // dialog ties its focus id to the room on show for the same reason); a focus there from the first
  // frame is never flown to.
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!scene) return;
    const t = window.setTimeout(() => setShown(true), 60);
    return () => window.clearTimeout(t);
  }, [scene]);
  const shownFocus = useMemo(() => (shown && focus ? { ...focus, id: focus.id + ":sheet" } : null), [shown, focus]);
  const { viewpoints, activeId, recentre, onLeave } = useFollowedFocus(shownFocus);
  const [device] = useState(() => (typeof window !== "undefined" ? detectDevice() : undefined));

  const [handle, setHandle] = useState<ViewerHandle | null>(null);
  const { renderer, failed } = useExportRenderer(handle, SHOT);

  const shoot = useCallback(() => {
    if (!handle || !renderer) return;
    try {
      renderer.render(poseOf(handle));
      const c = document.createElement("canvas");
      c.width = SHOT.w;
      c.height = SHOT.h;
      const g = c.getContext("2d");
      if (!g) return onShot(null);
      g.fillStyle = "#fff";
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(renderer.canvas, 0, 0, c.width, c.height);
      onShot(c.toDataURL("image/jpeg", 0.92));
    } catch (e) {
      console.error("[build-sheet] the design picture could not be taken", e);
      onShot(null);
    }
  }, [handle, renderer, onShot]);

  // The first picture, once the room is built, the renderer is up and the camera has landed; again
  // when the shade (so the room) changes.
  useEffect(() => {
    if (!scene || pending || !renderer) return;
    const t = window.setTimeout(shoot, FIRST_SHOT_MS);
    return () => window.clearTimeout(t);
  }, [scene, pending, renderer, shoot]);

  const later = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(later.current), []);
  const afterTurn = () => {
    window.clearTimeout(later.current);
    later.current = window.setTimeout(shoot, AFTER_TURN_MS);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="relative h-[190px] shrink-0 overflow-hidden rounded-md bg-inset" onPointerUp={afterTurn} onWheel={afterTurn}>
        {scene && (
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
            onHandle={setHandle}
            hidden={false}
            compact
            className="h-full w-full"
          />
        )}
        {!scene && (
          <div className="absolute inset-0 flex items-center justify-center px-4 text-center text-caption text-muted">{pending ? "בונה את הדגם…" : "אין מה להציג בתלת־ממד"}</div>
        )}
      </div>
      <p className="text-xs text-muted">{failed ? "לא ניתן לצלם את הדגם בדפדפן הזה. הגיליון ייצא בלי הדמיה." : "ההדמיה בגיליון היא הזווית שרואים כאן. גררו כדי לסובב."}</p>
    </div>
  );
}

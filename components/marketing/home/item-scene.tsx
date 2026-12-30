"use client";

import { useCallback, useMemo, useState } from "react";
import { fitFov } from "@/components/scene/camera-rules";
import { detectDevice } from "@/components/scene/device";
import { LazySceneViewer } from "@/components/scene/lazy";
import type { Product } from "@/lib/catalog/types";
import PRODUCTS from "@/lib/marketing/supplier-products.json";
import type { Scene, Viewpoint } from "@/lib/scene/types";
import { ITEM_STUDIO_SETTINGS, itemScene } from "@/lib/scene/item-scene";
import { whenDrawn } from "./room-frame";

const NO_ZONES: never[] = [];

/** The dark studio with no floor in it: everything here hangs. */
const hung = (scene: Scene): Scene => ({ ...scene, nodes: scene.nodes.filter((n) => n.kind !== "body" || n.tag.type !== "ground") });

/** The eye brought to where the whole piece fills most of the window, `aspect` its width over its height. */
function filling(view: Viewpoint, { diameterMm = 0, heightMm = 0 }: Product["dimensions"], aspect: number): Viewpoint {
  const fovDeg = 40;
  // The viewer opens its angle for a window less wide than it was composed for.
  const half = Math.tan((fitFov(fovDeg, aspect) * Math.PI) / 360);
  // Its near edge is half its width closer than its middle.
  const away = Math.max(heightMm / 2, diameterMm / 2 / aspect) / half / 0.64 + diameterMm / 4;
  const [dx, dy] = [view.eye.x - view.look.x, view.eye.y - view.look.y];
  const k = away / Math.max(1, Math.hypot(dx, dy));
  return { ...view, fovDeg, eye: { x: view.look.x + dx * k, y: view.look.y + dy * k, z: view.look.z - heightMm * 0.12 } };
}

/** One product of the supplier row in a dark photo studio, built from the row its supplier's catalog holds. */
export default function ItemScene({ item, aspect, onDrawn }: { item: string; aspect: number; onDrawn: () => void }) {
  const { scene, view } = useMemo(() => {
    const product = (PRODUCTS as unknown as Record<string, Product>)[item];
    const built = itemScene(product);
    return { scene: hung(built.scene), view: built.focus && filling(built.focus, product.dimensions, aspect) };
  }, [item, aspect]);
  const [device] = useState(detectDevice);
  const views = useMemo(() => (view ? [view] : []), [view]);
  const onHandle = useCallback((h: Parameters<typeof whenDrawn>[0]) => whenDrawn(h, onDrawn), [onDrawn]);
  return (
    <LazySceneViewer
      scene={scene}
      settings={ITEM_STUDIO_SETTINGS}
      mode="author"
      author={false}
      compact
      skyEnvironment={false}
      device={device}
      viewpoints={views}
      zones={NO_ZONES}
      activeId={view?.id ?? null}
      tour={null}
      playing={false}
      onHandle={onHandle}
      className="h-full w-full"
    />
  );
}

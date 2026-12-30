"use client";

import { useCallback, useMemo, useState } from "react";
import { detectDevice } from "@/components/scene/device";
import { LazySceneViewer } from "@/components/scene/lazy";
import type { HallChoice } from "@/lib/marketing/hall/choices";
import { HALL_SETTINGS, hallScene } from "@/lib/marketing/hall/hall";
import { HALL_VIEWS } from "@/lib/marketing/hall/views";
import { whenDrawn } from "./room-frame";

const NO_ZONES: never[] = [];

export default function HallScene({ choice, at, again, onHandMove, onDrawn }: { choice: HallChoice; at: string | null; again: number; onHandMove: () => void; onDrawn: () => void }) {
  const scene = useMemo(() => hallScene(choice), [choice]);
  // The curtains and the flowers carry their own light, so nothing here waits for a shadow map; and the hall
  // is seen from end to end, so a phone keeps its far flowers and its far wall.
  const [device] = useState(() => ({ ...detectDevice(), shadows: false, lodScale: 4, fogScale: 3 }));
  const onHandle = useCallback((h: Parameters<typeof whenDrawn>[0]) => whenDrawn(h, onDrawn), [onDrawn]);
  return (
    <LazySceneViewer
      scene={scene}
      settings={HALL_SETTINGS}
      mode="author"
      author={false}
      compact
      stepBackUpright
      device={device}
      viewpoints={HALL_VIEWS}
      zones={NO_ZONES}
      activeId={at}
      recentre={again}
      tour={null}
      playing={false}
      onHandMove={onHandMove}
      onHandle={onHandle}
      className="h-full w-full"
    />
  );
}

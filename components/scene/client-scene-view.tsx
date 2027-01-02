"use client";

// The client's 3D view — the same on the client portal's scene page and on the no-login link
// (spec §6.3–6.4): the scene built from what the server handed over (lib/scene/client.ts —
// allow-listed products, the live drawing, the designer's camera work), a FREE camera, and the bar.
// The client walks the room as the designer does (2026-12-24, the user: a client on a phone could
// only stand at the first viewpoint, "let him move freely"): a drag orbits, a pinch zooms, two
// fingers pan, a mouse has the wheel and WASD. The designer's viewpoints (or the plan's defaults)
// and the guided tour stay as shortcuts: a chip flies there, the lit chip tapped again flies back,
// and a camera moved by hand stands at none, so its chip goes dark (EVE-170, as in the designer's
// /scene: ./camera-rules.ts standingViewpoint). `author={false}` still keeps the designer's marks
// (labels, missing pieces) out of the room.
//
// `?vp=<viewpoint id>` opens on that viewpoint — a link that lands on "the chuppah" rather than the
// first view. No three here: the viewer is lazy (./lazy.tsx).
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { ClientScene } from "@/lib/scene/client";
import { primeCatalog } from "@/lib/catalog/storage";
import { eventPlan } from "@/lib/events/plan";
import { arrangedStructure } from "@/lib/design-document/features";
import { buildScene } from "@/lib/scene/build";
import { defaultViewpoints, tourOf, viewpointsOf } from "@/lib/scene/viewpoints";
import type { Mood } from "@/lib/scene/types";
import { LazySceneViewer } from "./lazy";
import { MOVED, OPENING, chosenView, standingViewpoint, type ViewChoice } from "./camera-rules";
import { SceneBar } from "./scene-bar";
import { detectDevice, isModest } from "./device";

/** `strip`: the portal's page has a strip over the room, as the studio's /scene, and it says how the camera
 *  moves; a link with no login has the viewer's own hint. */
export function ClientSceneView({ scene: given, strip }: { scene: ClientScene; strip?: ReactNode }) {
  // The rows the builder resolves every placement against, primed before anything is built (the
  // client sketch's rule — lib/catalog/storage.ts).
  useState(() => {
    primeCatalog(given.products);
    return true;
  });
  const plan = useMemo(() => eventPlan({ venueId: given.venueId ?? undefined, zoneIds: given.zoneIds }, given.geometry), [given]);
  const structure = useMemo(() => arrangedStructure(plan.structure, given.document), [plan, given.document]);
  const [device] = useState(() => (typeof window !== "undefined" ? detectDevice() : undefined));
  const scene = useMemo(
    () => buildScene({ doc: given.document, plan, structure, settings: given.settings, author: false, phone: isModest(device) }),
    [given.document, given.settings, plan, structure, device],
  );
  const defaults = useMemo(
    () => defaultViewpoints({ doc: given.document, structure, zones: plan.zones, bounds: plan.bounds }),
    [given.document, structure, plan],
  );
  const viewpoints = useMemo(() => viewpointsOf(given.settings, defaults), [given.settings, defaults]);
  const tour = useMemo(() => tourOf(given.settings, viewpoints), [given.settings, viewpoints]);

  const [mood, setMood] = useState<Mood>(given.settings.mood);
  // Opens on the first viewpoint (or `?vp=`'s); moved by hand, none is lit and nothing flies.
  const [choice, setChoice] = useState<ViewChoice>(OPENING);
  const activeId = standingViewpoint(choice, viewpoints, true);
  const [recentre, setRecentre] = useState(0);
  const [playing, setPlaying] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  // A deep link to one viewpoint: read once, on the client.
  useEffect(() => {
    const want = new URLSearchParams(window.location.search).get("vp");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the URL is only readable after mount; once, on mount
    if (want && viewpoints.some((v) => v.id === want)) setChoice(chosenView(want));
    // Only on mount: a later change of the list must not yank the camera back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const settings = useMemo(() => ({ ...given.settings, mood }), [given.settings, mood]);

  return (
    <div ref={box} className="relative h-full w-full bg-surface">
      <LazySceneViewer
        scene={scene}
        settings={settings}
        mode="author"
        author={false}
        // An upright phone opens on the composed breadth: a fly or a jump lands stepped back.
        stepBackUpright
        device={device}
        viewpoints={viewpoints}
        zones={plan.all}
        activeId={activeId}
        recentre={recentre}
        tour={tour}
        playing={playing}
        onTourStep={(_, id) => setChoice(chosenView(id))}
        onTourEnd={() => setPlaying(false)}
        // Moved by hand: the chip goes dark; tapping one flies there. As /scene's preview hears it.
        onHandMove={() => setChoice(MOVED)}
        compact={!!strip}
        className="h-full w-full"
      />
      {strip}
      <SceneBar
        viewpoints={viewpoints}
        activeId={activeId}
        onActive={(id) => {
          setPlaying(false);
          if (id === activeId) setRecentre((n) => n + 1);
          else setChoice(chosenView(id));
        }}
        playing={playing}
        onPlay={() => setPlaying((p) => !p)}
        canPlay={tour.stops.length > 1}
        mood={mood}
        onMood={setMood}
        fullscreenTarget={box}
      />
    </div>
  );
}

import type { Metadata } from "next";
import { requireDesigner } from "@/lib/auth/guard";
import { fetchProducts } from "@/lib/catalog/actions";
import { EventSurface } from "@/components/event-surface";
import { GuideWaits } from "@/components/guide/guide-wait";
import { SceneScreen } from "./scene-screen";

export const metadata: Metadata = { title: "3D View" };

// The catalog is read here on the server for the reason /outputs reads it: the scene is built from
// the document against the catalog while rendering, and the catalog does not depend on which event
// this device has open (lib/events/workspace.ts resolves that part, through EventSurface).
export default async function ScenePage() {
  const session = await requireDesigner();
  return (
    <EventSurface active="scene">
      {/* Crew may look but not curate: saveSceneSettings refuses them, and the export's choices are
          scene settings — so they get no export doors. */}
      <GuideWaits>
        <SceneScreen initialProducts={await fetchProducts()} crew={session.role === "crew"} />
      </GuideWaits>
    </EventSurface>
  );
}

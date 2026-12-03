"use client";
// The studio's 3D card — a thin wrapper over components/scene-preview.tsx (the body moved there on
// 2026-12-03 so /halls can wear the same card). Everything that is the STUDIO's stays here: the
// event's saved scene settings (the tab's mood and place settings, `useSceneSettings` — `components/`
// may not import `app/`), the empty-room line, and the selection handed through as it is (canvas-stage's
// `SelectionRef` is a `FocusRef` by shape). The card's three rules and where it sits are described
// at the top of the shared file.
import type { RefObject } from "react";
import type { Product } from "@/lib/catalog/types";
import type { DesignDocumentContent } from "@/lib/design-document/types";
import type { EventPlan } from "@/lib/events/plan";
import type { SceneCardPos } from "@/lib/studio/storage";
import { ScenePreview as ScenePreviewCard } from "@/components/scene-preview";
import { useSceneSettings } from "../scene/use-scene-settings";
import type { SelectionRef } from "./canvas-stage";

export { SETTLE_MS, FOLLOW_MM } from "@/components/scene-preview";

export interface ScenePreviewProps {
  /** The studio's document, live — every edit, every drag frame. The pane decides when to build. */
  doc: DesignDocumentContent;
  plan: EventPlan;
  /** The catalog's rows: a dependency of the build (a shade or a size edited under the plan). */
  products: readonly Product[];
  selection: readonly SelectionRef[];
  /** The event, for the tab's saved mood; null for the scratch drawing. */
  eventId: string | null;
  /** The designer's view (labels, missing stage pieces). The meeting's passes show the client the
   *  room as the tab's client view does. */
  author: boolean;
  /** The studio's stage railing rule, as the studio already holds it. */
  railingAboveMm: number | null;
  open: boolean;
  /** The stored width and corner; the card draws them held inside its area (`placeCard`). */
  widthPx: number;
  pos?: SceneCardPos;
  /** The canvas column: the card's area runs from the canvas card's end edge to this column's start
   *  edge — where the catalog rail begins. The card is a child of the canvas card itself. */
  column: RefObject<HTMLElement | null>;
  onClose: () => void;
  /** The card let go after a drag or a resize — written once, on release. */
  onPlace: (place: { widthPx: number; pos: SceneCardPos }) => void;
}

export function ScenePreview({ eventId, ...rest }: ScenePreviewProps) {
  const { settings } = useSceneSettings(eventId);
  return <ScenePreviewCard {...rest} settings={settings} emptyText="אין עדיין מה להציג — הניחו שולחן או פריט על התוכנית" />;
}

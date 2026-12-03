// The venue in 3D on /halls (2026-12-03): what the shared 3D card (components/scene-preview.tsx) is
// handed there. /halls has no event, so the card is fed the venue's plan as an event with NO zones
// sees it — the whole property, its default tables taken out (lib/events/plan.ts: they are what a new
// sketch starts with, not the room) — over an empty design document and no catalog.
//
// Pure: no React, no builder. The screen memoises each of these over its LIVE history state (unsaved
// edits included), so the card's settle-then-build sees every change and nothing else. `npm run
// check:venue-scene` holds it.
import { emptyDocument, type DesignDocumentContent } from "@/lib/design-document/types";
import { eventPlan, type EventPlan } from "@/lib/events/plan";
import type { Product } from "@/lib/catalog/types";
import type { FocusRef } from "@/lib/scene/focus";
import { FEATURE_KIND_LABEL, type VenueStructure } from "./structure";
import type { PlanSelection } from "./selection";
import type { ResolvedZone, Zone } from "./zone";

/** ONE empty document for every render — a new object per render would rebuild the room. */
export const VENUE_EMPTY_DOC: DesignDocumentContent = emptyDocument();
/** No catalog: nothing on a venue plan resolves a product id. */
export const NO_PRODUCTS: readonly Product[] = [];

/** The venue's plan as the scene reads it — an event with no zones on it (every zone resolved into
 *  `all`, the default tables out of the room). `access: "granted"`: the screen already read the plan,
 *  so the caller may look at it. */
export function venueScenePlan(venueId: string, structure: VenueStructure, zones: Zone[]): EventPlan {
  return eventPlan({ venueId, zoneIds: [] }, { structure, zones, mmPerUnit: 1, access: "granted" });
}

/** What the card's camera follows for a /halls selection: a feature, a zone and a wall as
 *  themselves; a door or a window as the wall it is in; a corner as nothing. Each once. */
export function venueFocusRefs(selection: readonly PlanSelection[], structure: Pick<VenueStructure, "entrances">): FocusRef[] {
  const out: FocusRef[] = [];
  const seen = new Set<string>();
  const add = (kind: FocusRef["kind"], id: string) => {
    const key = `${kind}:${id}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ kind, id });
  };
  for (const s of selection) {
    if (s.kind === "feature" || s.kind === "zone" || s.kind === "wall") add(s.kind, s.id);
    else if (s.kind === "door") {
      const wallId = structure.entrances.find((e) => e.id === s.id)?.wallId;
      if (wallId) add("wall", wallId);
    }
  }
  return out;
}

/** Two ref lists that name the same things in the same order — what lets the screen hand the card the
 *  SAME array while a drag rebuilds the structure every frame. */
export function sameRefs(a: readonly FocusRef[], b: readonly FocusRef[]): boolean {
  return a.length === b.length && a.every((r, i) => r.kind === b[i].kind && r.id === b[i].id);
}

/** The card header's "עוקב אחרי: …" — read off what the camera FOLLOWS (venueFocusRefs), so the
 *  words and the camera never disagree: null when it follows nothing (a corner, a door that is gone);
 *  one thing by its name — a feature's label, else its kind's word as the /halls bar words it
 *  (FEATURE_KIND_LABEL), a zone's name, a wall "קיר" (a door followed as its wall, with the wall
 *  itself not selected, "פתח"); several as a count of what is followed. */
export function followingName(selection: readonly PlanSelection[], structure: VenueStructure, zones: readonly ResolvedZone[]): string | null {
  const refs = venueFocusRefs(selection, structure);
  if (!refs.length) return null;
  if (refs.length > 1) return `${refs.length} פריטים`;
  const one = refs[0];
  if (one.kind === "feature") {
    const f = structure.features.find((x) => x.id === one.id);
    return f ? f.label || FEATURE_KIND_LABEL[f.kind] : null;
  }
  if (one.kind === "zone") return zones.find((z) => z.zone.id === one.id)?.zone.name || null;
  return selection.some((s) => s.kind === "wall" && s.id === one.id) ? "קיר" : "פתח";
}

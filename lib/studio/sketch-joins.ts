// What the STUDIO SKETCH offers as join targets (connected drawings, spec
// docs/superpowers/specs/2026-11-20-connected-drawings-design.md §1.1; EVE-155): the property's
// rooms, loose walls and traced zones (lib/venues/join-targets.ts), the venue's features AS THIS
// EVENT ARRANGED THEM (a bar pushed across the room is met where it stands now, a feature taken out
// is not there), and every stage of the sketch. The area tool and the stage's grips skip the stage
// they are shaping by its id.
//
// Cached per source object: a stage's target per placement object, the venue's per structure, so a
// gesture's read is a concat of cached pieces. Pure, no DOM, self-checked: `npm run check:sketch-joins`.
import type { Placement } from "@/lib/design-document/types";
import { stageOutlineInRoom, type StagePlacement } from "@/lib/design-document/stage";
import { featuresTargets, looseWallTargets, namedRoomTargets, zoneTarget } from "@/lib/venues/join-targets";
import type { VenueStructure } from "@/lib/venues/structure";
import type { ResolvedZone } from "@/lib/venues/zone";
import { outlineTarget, type JoinTarget } from "./joins";

const stageCache = new WeakMap<Placement, JoinTarget | null>();

/** A stage of the sketch as it stands in the room — its samples' smooth runs read as curves. */
export function stageTarget(p: Placement): JoinTarget | null {
  const hit = stageCache.get(p);
  if (hit !== undefined) return hit;
  const s = p as StagePlacement;
  const out =
    s.stage && s.stage.outline.length >= 3
      ? outlineTarget({ id: p.id, kind: "stage", label: "במה", outline: stageOutlineInRoom(s), smooth: s.stage.smooth, frameDeg: p.rotation || 0, uses: [p.id] })
      : null;
  stageCache.set(p, out);
  return out;
}

const sketchCache = new WeakMap<VenueStructure, { arranged: VenueStructure; placements: readonly Placement[]; zones: readonly ResolvedZone[]; out: JoinTarget[] }>();

/** Every join target of the sketch. `property` is the venue's own structure (its walls and rooms),
 *  `arranged` the same as this event arranged it (arrangedStructure), `zones` the property's. */
export function sketchJoinTargets(property: VenueStructure, arranged: VenueStructure, placements: readonly Placement[], zones: readonly ResolvedZone[]): JoinTarget[] {
  const hit = sketchCache.get(property);
  if (hit && hit.arranged === arranged && hit.placements === placements && hit.zones === zones) return hit.out;
  const out = [
    ...namedRoomTargets(property, zones),
    ...looseWallTargets(property),
    ...zones.map(zoneTarget).filter((t): t is JoinTarget => !!t),
    ...featuresTargets(arranged.features),
    ...placements.map(stageTarget).filter((t): t is JoinTarget => !!t),
  ];
  sketchCache.set(property, { arranged, placements, zones, out });
  return out;
}

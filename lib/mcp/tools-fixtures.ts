// The venue's own movable fixtures (a rolling bar, a stage, a sofa), stood where THIS event wants them
// (EVE-224, events:write, studios only): arrange_venue_fixtures. The venue is never written (D3): the
// drawing keeps an offset from where the property has the thing (lib/design-document/features.ts), as a
// drag of it in the studio does. Only what the venue lets a sketch move.
//
// ⚠ SERVER ONLY.
import * as z from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { featureOffset, featureTurn } from "@/app/(app)/studio/moves";
import type { Action } from "@/lib/design-document/actions";
import type { DesignDocumentContent, FeaturePlacement } from "@/lib/design-document/types";
import { arrangedFeature, isFeatureMoved, isFeatureRemoved } from "@/lib/design-document/features";
import { featureMovable } from "@/lib/venues/structure";
import { applied, changeDesign, type Planned } from "./design-change";
import { answer, EVENT_ID, WRITE, zoneOf } from "./design-shared";
import { layoutPoints } from "./design-input";
import { fixtureViews, staysPut, zoneAt, zoneBoxes } from "./event-view";
import type { EventScope } from "./event-read";
import { floorBoxes, inTheWay } from "./tools-design";

type Register = (server: McpServer) => void;

export const FIXTURE_TOOLS = {
  arrange_venue_fixtures: (server) =>
    server.registerTool(
      "arrange_venue_fixtures",
      {
        title: "Arrange the venue's movable fixtures for this event",
        description:
          "Moves, turns, takes out or brings back the venue's OWN movable fixtures (its bar, stage, sofas...) for this event alone: get_event_design lists them as venueFixtures with their ids. The venue itself never changes, and other events see it as it was. atCm is the fixture's middle, cm from the zone's top-left corner; toDegrees its facing; inRoom false takes it out of this event's room and true brings it back; asInVenue puts it back where and how the venue has it. A curtain or an LED strip can only be taken out or brought back. All or none.",
        inputSchema: {
          eventId: EVENT_ID,
          fixtures: z
            .array(
              z
                .object({
                  fixtureId: z.string().min(1).max(100).describe("From venueFixtures in get_event_design."),
                  zone: z.string().max(120).optional().describe("The zone atCm is measured in; default the one it stands in."),
                  atCm: z.object({ x: z.number().min(0).max(100_000), y: z.number().min(0).max(100_000) }).optional(),
                  toDegrees: z.number().min(-360).max(360).optional(),
                  inRoom: z.boolean().optional(),
                  asInVenue: z.literal(true).optional(),
                })
                .strict(),
            )
            .min(1)
            .max(60),
        },
        annotations: { ...WRITE, idempotentHint: true },
      },
      async (input) => answer(await changeDesign(input.eventId, "arrange_venue_fixtures", (scope) => planFixtures(scope, input))),
    ),
} satisfies Record<string, Register>;

export interface FixturesInput {
  fixtures: { fixtureId: string; zone?: string; atCm?: { x: number; y: number }; toDegrees?: number; inRoom?: boolean; asInVenue?: true }[];
}

export function planFixtures(scope: EventScope, input: FixturesInput): Planned {
  const property = scope.plan.structure;
  const unit = scope.plan.mmPerUnit || 1;
  const actions: Action[] = [];
  const arrangements: FeaturePlacement[] = [];
  const out: string[] = [];
  const back: string[] = [];
  const seen = new Set<string>();
  let doc: DesignDocumentContent = scope.doc;
  for (const it of input.fixtures) {
    const f = property.features.find((x) => x.id === it.fixtureId);
    if (!f || f.kind === "table") return { error: `אין במתחם פריט ${it.fixtureId} - קראו את venueFixtures ב־get_event_design.` };
    const name = f.label || "פריט המתחם";
    if (seen.has(f.id)) return { error: `״${name}״ מופיע פעמיים.` };
    seen.add(f.id);
    if (!featureMovable(f)) return { error: `״${name}״ קבוע במתחם - אי אפשר להזיז אותו לאירוע אחד.` };
    const places = it.atCm !== undefined || it.toDegrees !== undefined;
    if (!places && it.inRoom === undefined && !it.asInVenue) return { error: `לא נשלח מה לשנות ב״${name}״.` };
    if (it.asInVenue && (places || it.inRoom !== undefined)) return { error: `״${name}״: asInVenue בא לבדו.` };
    if (it.inRoom === false && places) return { error: `״${name}״ יוצא מהאירוע - אין לו מקום או כיוון.` };
    if (it.zone && !it.atCm) return { error: `״${name}״: zone בא עם atCm.` };
    if (it.asInVenue) {
      actions.push({ type: "resetFeature", featureId: f.id });
      continue;
    }
    if (it.inRoom === false) out.push(f.id);
    if (it.inRoom === true) back.push(f.id);
    if (!places) continue;
    if (staysPut(f)) return { error: `״${name}״ צמוד לקיר או לקצה שלו - אפשר רק להוציא אותו מהאירוע או להחזיר.` };
    if (isFeatureRemoved(scope.doc, f) && it.inRoom !== true) return { error: `״${name}״ הוצא מהאירוע הזה - החזירו אותו (inRoom: true) כדי להזיז אותו.` };
    const here = arrangedFeature(scope.doc, f);
    let position = { x: here.x, y: here.y };
    if (it.atCm) {
      const all = zoneBoxes(scope.plan.all, unit);
      const zone = zoneOf(scope, it.zone ?? zoneAt({ x: here.x * unit, y: here.y * unit }, [], all)?.name);
      if ("error" in zone) return zone;
      const laid = layoutPoints({
        count: 1,
        layout: "at",
        at: [{ xCm: it.atCm.x, yCm: it.atCm.y }],
        zone,
        widthMm: f.widthMm || 0,
        depthMm: f.depthMm || 0,
        gapMm: 0,
        marginMm: 0,
        // Tables stand ON a stage; anything else keeps clear of what is on the floor.
        occupied: f.kind === "stage" ? [] : inTheWay(floorBoxes(scope), true),
      });
      if ("error" in laid) return { error: laid.error };
      position = { x: laid.points[0].x / unit, y: laid.points[0].y / unit };
    }
    arrangements.push({ featureId: f.id, ...featureOffset(property, f.id, position), rotationDeg: featureTurn(property, f.id, it.toDegrees ?? here.rotationDeg ?? 0) });
  }
  if (back.length) actions.push({ type: "restoreFeatures", featureIds: back });
  if (arrangements.length) actions.push({ type: "arrangeFeatures", arrangements });
  if (out.length) actions.push({ type: "removeFeatures", featureIds: out });
  doc = applied(doc, actions);
  const changed = property.features.filter((f) => seen.has(f.id));
  return {
    actions,
    what: `סידור ${changed.length === 1 ? "פריט מתחם" : `${changed.length} פריטי מתחם`}`,
    answer: { fixtures: fixtureViews(doc, { ...scope.plan, structure: { ...property, features: changed } }), movedFromVenue: changed.filter((f) => isFeatureMoved(doc, f.id)).length },
  };
}

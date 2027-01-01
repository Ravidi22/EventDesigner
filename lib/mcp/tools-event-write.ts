// The studio's events, written by an AI app (EVE-117 round 2, stage 3 — scope events:write, studios
// only): create_event, update_event, set_setup_day. Through the event's own plain writes
// (lib/events/event-write.ts) with the audit row in the same transaction, as the catalog's tools do.
// What may be written, and how names become ids, is ./event-input.ts. Never a status, a quote, a ת.ז
// or the billing address (DECIDE 6–7); never a delete.
//
// ⚠ SERVER ONLY. Runs inside runAsAiConnection: currentActor() here IS the person who connected.
import * as z from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { assertPlacement, readEvent, readEventsOn, writeEvent, writeSetupDay } from "@/lib/events/event-write";
import type { EventSummary } from "@/lib/events/types";
import { EVENT_TYPE_MAX } from "@/lib/events/db-mapping";
import { fetchVenueGeometry, fetchVenues } from "@/lib/venues/actions";
import { eventPlan } from "@/lib/events/plan";
import { fetchDocument, saveDocument } from "@/lib/studio/actions";
import { emptyDocument } from "@/lib/design-document/types";
import { featureFootprint } from "@/lib/venues/structure";
import { wantsLayout } from "@/lib/venues/venue-table";
import { withLaidLayout } from "@/lib/studio/default-set";
import { appNameOf } from "@/lib/ai-connections/audit";
import { peopleOf as auditPeople, recordAudit } from "@/lib/audit/write";
import { auditText } from "@/lib/audit/render";
import { readLiveProducts } from "./catalog-read";
import { byName, changedEvent, fold, isMiss, changedSetupDay, newEventFrom, type EventInput, type PlaceContext } from "./event-input";
import { eventDetail } from "./event-view";
import { NO_EVENT } from "./tools-events";
import { spendLimit } from "./rate-limit";
import { revalidateEvents } from "@/lib/db/revalidate";
import { caller, FAILED, json, refused, type Caller } from "./tool-kit";

type Register = (server: McpServer) => void;
const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } as const;
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "yyyy-mm-dd");
const CLOCK = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "HH:mm");
const PERSON = z.object({
  name: z.string().min(1).max(120),
  phone: z.string().max(40).optional().describe("\"\" clears it."),
  role: z.string().max(80).optional().describe("A contact's role to the event (אמא של הכלה, מפיק/ה); \"\" clears it."),
});

/** The fields create_event takes; update_event's `changes` is the same, every one optional. */
export const EVENT_FIELDS = {
  name: z.string().min(1).max(120).describe("The event's name as the studio calls it - usually the client's (״נועה ואיתי״)."),
  date: DAY.describe("The event day."),
  time: CLOCK.optional().describe("When it starts."),
  guests: z.number().int().min(0).max(20_000).optional(),
  venue: z.string().max(120).optional().describe("A venue by its name, from list_venues."),
  zones: z.array(z.string().max(120)).max(20).optional().describe("Zones of that venue by name (get_venue) - where the event stands."),
  type: z.string().max(EVENT_TYPE_MAX).optional().describe("חתונה, בר מצווה, אירוע חברה…"),
  setupDate: DAY.optional().describe("The load-in day, when it is not the event day."),
  clients: z.array(PERSON).max(6).optional().describe("The clients (the couple, the company) - names and phones. On an edit: matched by name; a new name is added; nobody is removed."),
  contacts: z.array(PERSON).max(12).optional().describe("Other people to reach (a parent, a planner), with their role. Same rule as clients."),
} as const;

const SETUP_FIELDS = {
  loadTime: CLOCK.or(z.literal("")).optional().describe("When the truck is loaded."),
  loadFrom: z.string().max(200).optional().describe("Where it is loaded (the warehouse)."),
  arrivalTime: CLOCK.or(z.literal("")).optional().describe("When the crew reaches the venue."),
  teardownTime: CLOCK.or(z.literal("")).optional().describe("When the set is struck (00:30 is after midnight)."),
  transport: z.string().max(200).optional().describe("The truck and who drives it."),
  siteContact: z.string().max(200).optional().describe("Who receives the crew at the venue."),
} as const;

/** Venues by name, and the zones of the ONE venue a call names (or the event already stands in). */
async function placeContext(venueName: string | undefined, currentVenueId?: string): Promise<PlaceContext> {
  const venues = (await fetchVenues()).map((v) => ({ id: v.id, name: v.name }));
  const named = venueName ? byName(venues, venueName) : null;
  const venueId = named && !isMiss(named) ? named.id : currentVenueId;
  const zones = new Map<string, { id: string; name: string }[]>();
  if (venueId) {
    const plan = eventPlan({ venueId, zoneIds: [] }, await fetchVenueGeometry(venueId));
    zones.set(venueId, plan.all.filter((r) => !r.detached).map((r) => ({ id: r.zone.id, name: r.zone.name })));
  }
  return { venues, zonesOf: (id) => zones.get(id) ?? [] };
}

/** A new event's drawing: empty at the venue's scale, with the venue's default tables when it has
 *  them — what the details form's seed does (lib/studio/sketch-actions.ts seedEventDocument), over
 *  readLiveProducts rather than fetchProducts (lib/mcp/catalog-read.ts says why). */
async function seedDrawing(event: EventSummary): Promise<number> {
  if (await fetchDocument(event.id)) return 0;
  const geometry = await fetchVenueGeometry(event.venueId);
  let content = emptyDocument(geometry.mmPerUnit || 1);
  let tables = 0;
  if (event.venueId && geometry.access === "granted" && wantsLayout(content)) {
    const plan = eventPlan(event, geometry);
    if (plan.layoutTables.length) {
      const laid = withLaidLayout(content, plan.layoutTables, await readLiveProducts(), { newId: () => crypto.randomUUID(), shades: event.shades, footprintOf: featureFootprint });
      content = laid.content;
      tables = content.tables.length;
    }
  }
  await saveDocument(event.id, content);
  return tables;
}

async function writeAs(c: Caller, event: EventSummary, kind: "created" | "updated", changed: string[] = []) {
  await writeEvent(c.organizationId, event, async (tx) => {
    const app = await appNameOf(tx, c.clientId);
    if (kind === "created") {
      await recordAudit(tx, {
        organizationId: c.organizationId,
        actorUserId: c.userId,
        action: "ai.event_created",
        target: { kind: "event", id: event.id },
        summary: `דרך ${app}: אירוע חדש - ״${auditText(event.clientName)}״${event.date ? ` (${event.date})` : ""}`,
        people: await auditPeople(tx, [c.userId]),
        details: { clientId: c.clientId, app, eventId: event.id },
      });
    } else {
      await recordAudit(tx, {
        organizationId: c.organizationId,
        actorUserId: c.userId,
        action: "ai.event_updated",
        target: { kind: "event", id: event.id },
        summary: `דרך ${app}: עריכת האירוע ״${auditText(event.clientName)}״`,
        people: await auditPeople(tx, [c.userId]),
        details: { clientId: c.clientId, app, eventId: event.id, changed },
      });
    }
    // An edit never writes back the status, the stamps, the step, the palette or the billing address
    // it read: update_event awaits the venue lookups between its read and this write (PR #93 review).
  }, { keepDesignerOwned: kind === "updated" });
}


export const EVENT_WRITE_TOOLS = {
  create_event: (server) =>
    server.registerTool(
      "create_event",
      {
        title: "Create an event",
        description:
          "Opens a new event, as the details form in Eve does: name and date are required; the venue and its zones by name; clients and contacts with phones. Its drawing is started at the venue's scale, with the venue's default tables when it has them. An event of the same name on the same day is refused unless `allowSameDay` - check list_events first. The event opens with status ״פרטים״: confirming, sending a quote or archiving is done in Eve.",
        inputSchema: { ...EVENT_FIELDS, allowSameDay: z.boolean().optional().describe("Create even though an event of this name is already on this day.") },
        annotations: WRITE,
      },
      async ({ allowSameDay, ...input }) => {
        const c = await caller();
        const limit = await spendLimit("create_event", c);
        if ("retryAfter" in limit) return refused({ error: `יותר מדי אירועים חדשים בדקה. נסו שוב בעוד ${limit.retryAfter} שניות.` });
        if (!allowSameDay) {
          // That one day's events only, not the studio's whole list (PR #93 review).
          const twin = (await readEventsOn(c.organizationId, input.date)).find((e) => fold(e.clientName) === fold(input.name));
          if (twin) return refused({ error: `כבר יש אירוע ״${twin.clientName}״ ב־${twin.date}.`, eventId: twin.id });
        }
        const built = newEventFrom(input as EventInput, await placeContext(input.venue), { id: crypto.randomUUID(), newId: () => crypto.randomUUID(), now: Date.now() });
        if ("error" in built) return refused({ error: built.error });
        const event = built.event;
        const placement = await assertPlacement(c.organizationId, event.venueId, event.zoneIds, event.id);
        if (placement) return refused({ error: placement });
        try {
          await writeAs(c, event, "created");
        } catch (err) {
          console.error("[mcp] create_event could not save:", err instanceof Error ? err.name : "error");
          return refused({ error: FAILED });
        }
        revalidateEvents();
        // The event stands; a drawing that failed to seed is made by Eve on its first open.
        const tables = await seedDrawing(event).catch((err) => {
          console.error("[mcp] create_event could not seed the drawing:", err instanceof Error ? err.name : "error");
          return 0;
        });
        const names = new Map((await fetchVenues()).map((v) => [v.id, v.name]));
        return json({ created: eventDetail(event, (id) => names.get(id)), eventId: event.id, ...(tables ? { defaultTables: tables } : {}) });
      },
    ),

  update_event: (server) =>
    server.registerTool(
      "update_event",
      {
        title: "Edit an event",
        description:
          "Changes only what `changes` names: name, date, time, guests, type, setup date, the venue and zones (by name - a new venue starts with no zones unless they are named), and clients/contacts (matched by name: a phone or role changed, a new person added; nobody is removed, and ID numbers are never touched). Never the status, a quote or billing details - those are done in Eve. \"\" clears an optional field.",
        inputSchema: {
          eventId: z.string().uuid().describe("The event's id from list_events."),
          changes: z
            .object({
              name: EVENT_FIELDS.name.optional(),
              date: EVENT_FIELDS.date.optional(),
              time: CLOCK.or(z.literal("")).optional(),
              guests: EVENT_FIELDS.guests,
              venue: EVENT_FIELDS.venue,
              zones: EVENT_FIELDS.zones,
              type: EVENT_FIELDS.type,
              setupDate: DAY.or(z.literal("")).optional(),
              clients: EVENT_FIELDS.clients,
              contacts: EVENT_FIELDS.contacts,
            })
            .strict(),
        },
        annotations: { ...WRITE, idempotentHint: true },
      },
      async ({ eventId, changes }) => {
        const c = await caller();
        const current = await readEvent(c.organizationId, eventId);
        if (!current) return refused({ error: NO_EVENT });
        const next = changedEvent(current, changes, await placeContext(changes.venue || undefined, current.venueId), () => crypto.randomUUID());
        if ("error" in next) return refused({ error: next.error });
        if (!next.changed.length) return refused({ error: "לא נשלח שום שינוי." });
        const placement = await assertPlacement(c.organizationId, next.event.venueId, next.event.zoneIds, eventId);
        if (placement) return refused({ error: placement });
        try {
          await writeAs(c, next.event, "updated", next.changed);
        } catch (err) {
          console.error("[mcp] update_event could not save:", err instanceof Error ? err.name : "error");
          return refused({ error: FAILED });
        }
        revalidateEvents();
        const names = new Map((await fetchVenues()).map((v) => [v.id, v.name]));
        return json({ updated: eventDetail(next.event, (id) => names.get(id)), changed: next.changed });
      },
    ),

  set_setup_day: (server) =>
    server.registerTool(
      "set_setup_day",
      {
        title: "Set the setup day's logistics",
        description:
          "The setup day's logistics for the crew: when and where the truck is loaded, the transport, when the crew arrives, when the set is struck, and who receives them at the venue. Only the fields named change; \"\" clears one. The DAY itself is the event's setupDate (update_event).",
        inputSchema: { eventId: z.string().uuid().describe("The event's id from list_events."), ...SETUP_FIELDS },
        annotations: { ...WRITE, idempotentHint: true },
      },
      async ({ eventId, ...fields }) => {
        const c = await caller();
        const current = await readEvent(c.organizationId, eventId);
        if (!current) return refused({ error: NO_EVENT });
        const next = changedSetupDay(current.setupDay, fields);
        if ("error" in next) return refused({ error: next.error });
        if (JSON.stringify(next.setupDay ?? null) === JSON.stringify(current.setupDay ?? null)) return refused({ error: "לא נשלח שום שינוי." });
        try {
          await writeSetupDay(c.organizationId, eventId, next.setupDay, async (tx) => {
            const app = await appNameOf(tx, c.clientId);
            await recordAudit(tx, {
              organizationId: c.organizationId,
              actorUserId: c.userId,
              action: "ai.event_updated",
              target: { kind: "event", id: eventId },
              summary: `דרך ${app}: יום ההקמה של ״${auditText(current.clientName)}״`,
              people: await auditPeople(tx, [c.userId]),
              details: { clientId: c.clientId, app, eventId, changed: ["setupDay"] },
            });
          });
        } catch (err) {
          console.error("[mcp] set_setup_day could not save:", err instanceof Error ? err.name : "error");
          return refused({ error: FAILED });
        }
        revalidateEvents();
        return json({ eventId, setupDay: next.setupDay });
      },
    ),
} satisfies Record<string, Register>;

"use server";
// The STUDIO's say in what its client may do on an event's sketch (EVE-212, spec 2026-12-28 §4.1): which
// items are open, whether prices show, and what a proposal may start from. The client reads none of this
// directly; it decides what lib/client-portal/actions.ts sends them and what the filter keeps.
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { currentActor } from "@/lib/db/org";
import { events, eventZones, sketchTemplates, studioSettings, venues } from "@/lib/db/schema";
import { eventClientRecipients, notify } from "@/lib/notifications/write";
import { ROLE_CAPABILITIES } from "@/lib/team/types";
import { canOpen, type ClientAccess, cleanAccess, opensMore } from "./access";
import { readAccess, writeAccess } from "./access-store";
import { catalogOf, designerDocument, eventGeometry } from "./reads";
import { guestsOf, savedTables } from "./start-read";
import { clientProduct } from "./safe-product";
import type { Product } from "@/lib/catalog/types";
import type { DesignDocumentContent } from "@/lib/design-document/types";
import type { VenueGeometry } from "@/lib/venues/types";
import type { SavedTables } from "./layouts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A row as its client would get it: enough to draw it, and none of the studio's figures. */
export type AccessRow = Product;

/** Everything the card "מה אפשר לשנות בסקיצה" shows. */
export interface AccessView {
  access: ClientAccess;
  /** The rows that can be opened, by category. */
  rows: AccessRow[];
  tables: AccessRow[];
  /** The studio's saved sketches of this venue, for a layout to start from. */
  sketches: { id: string; name: string }[];
}

/** The event, proven the studio's, and the person, who is not crew. */
async function ownEvent(eventId: unknown) {
  if (typeof eventId !== "string" || !UUID_RE.test(eventId)) throw new Error("eventId must be a uuid");
  const actor = await currentActor();
  if (actor.role === "crew") throw new Error("crew cannot share events");
  const [event] = await db()
    .select({ id: events.id, venueId: events.venueId, venueName: venues.name })
    .from(events)
    .leftJoin(venues, eq(venues.id, events.venueId))
    .where(and(eq(events.id, eventId), eq(events.organizationId, actor.organizationId)))
    .limit(1);
  if (!event) throw new Error("no such event");
  return { actor, event };
}

async function choices(organizationId: string, venueId: string | null) {
  const [products, sketches] = await Promise.all([
    catalogOf(organizationId),
    venueId
      ? db()
          .select({ id: sketchTemplates.id, name: sketchTemplates.name })
          .from(sketchTemplates)
          .where(and(eq(sketchTemplates.organizationId, organizationId), eq(sketchTemplates.venueId, venueId)))
          .orderBy(asc(sketchTemplates.name))
      : [],
  ]);
  const live = products.filter((p) => !p.archived);
  return { openable: live.filter(canOpen), tables: live.filter((p) => p.category === "tables"), sketches };
}

export async function fetchClientAccess(eventId: string): Promise<AccessView> {
  const { actor, event } = await ownEvent(eventId);
  const [access, { openable, tables, sketches }] = await Promise.all([readAccess(actor.organizationId, event.id), choices(actor.organizationId, event.venueId)]);
  return { access, rows: openable.map(clientProduct), tables: tables.map(clientProduct), sketches };
}

/** What the card shows the layouts on: the event's plan, its drawing, its guests and the tables of the
 *  saved sketches of its venue. The layouts are worked out on the screen, as the client's are. */
export interface StartPreview {
  venueId: string | null;
  geometry: VenueGeometry;
  zoneIds: string[];
  base: DesignDocumentContent;
  guests: number | null;
  saved: SavedTables[];
}

export async function fetchStartPreview(eventId: string): Promise<StartPreview> {
  const { actor, event } = await ownEvent(eventId);
  const org = actor.organizationId;
  const [geometry, zoneRows, designer, guests, saved] = await Promise.all([
    eventGeometry(org, event.venueId),
    db().select({ id: eventZones.zoneId }).from(eventZones).where(eq(eventZones.eventId, event.id)).orderBy(asc(eventZones.position)),
    designerDocument(org, event.id),
    guestsOf(org, event.id),
    savedTables(org, event.venueId),
  ]);
  return { venueId: event.venueId, geometry, zoneIds: zoneRows.map((z) => z.id), base: designer.content, guests, saved };
}

/** Save it. `asDefault` keeps it for the studio's next events too (never applied to one already set). */
export async function saveClientAccess(eventId: string, sent: unknown, asDefault = false): Promise<{ access: ClientAccess } | { error: string }> {
  const { actor, event } = await ownEvent(eventId);
  const [before, { openable, tables, sketches }] = await Promise.all([readAccess(actor.organizationId, event.id), choices(actor.organizationId, event.venueId)]);
  const access = cleanAccess(sent, {
    owned: new Map(openable.map((p) => [p.id, p])),
    tables: new Set(tables.map((t) => t.id)),
    sketches: new Set(sketches.map((s) => s.id)),
  });
  // Showing a client prices is a decision about money (EVE-172).
  if (access.prices !== before.prices && !ROLE_CAPABILITIES[actor.role].money) throw new Error("not allowed: this role does not handle the money");
  await writeAccess(actor.organizationId, event.id, access, actor.userId, before);
  if (asDefault === true) {
    // Saved sketches are one venue's: they do not follow to the next event.
    const start = access.start?.templates ? { ...access.start, templates: { ...access.start.templates, savedSketchIds: [] } } : access.start;
    const clientAccessDefault = { ...access, start };
    await db().insert(studioSettings).values({ organizationId: actor.organizationId, clientAccessDefault }).onConflictDoUpdate({ target: studioSettings.organizationId, set: { clientAccessDefault } });
  }
  const more = opensMore(before, access);
  const opened = (["items", "prices"] as const).filter((k) => more[k]);
  if (opened.length) {
    await notify(await eventClientRecipients(event.id), {
      kind: "client.access_changed",
      organizationId: actor.organizationId,
      eventId: event.id,
      payload: { eventLabel: event.venueName ?? "", opened: [...opened] },
    });
  }
  return { access };
}

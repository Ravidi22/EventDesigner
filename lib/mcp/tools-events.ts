// The studio's events, drawings, venues, packing lists and quotes, read by an AI app (EVE-117 round 2,
// stage 2 — scope events:read, studios only). Thin wrappers over the app's own reads; what is shown
// is shaped in ./event-view.ts. Descriptions English, data Hebrew (DECIDE-10).
//
// ⚠ SERVER ONLY. Runs inside runAsAiConnection: currentActor() here IS the person who connected.
import * as z from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { seatingActor } from "@/lib/seating/access";
import { readCounts } from "@/lib/seating/reads";
import { fetchEvents } from "@/lib/events/actions";
import { fetchSpares } from "@/lib/outputs/actions";
import { fetchVenueGeometry, fetchVenues } from "@/lib/venues/actions";
import { eventPlan } from "@/lib/events/plan";
import { fetchIssuedQuote, fetchQuoteDraft } from "@/lib/quotes/actions";
import { fetchSettings } from "@/lib/settings/actions";
import { STATUS_LABEL } from "@/lib/events/types";
import { designOf, packingOf, quoteOf, readEventScope, venueNames } from "./event-read";
import { eventDetail, eventRow, filterEvents, venueView } from "./event-view";
import { caller, json, NO_MONEY, refused } from "./tool-kit";

type Register = (server: McpServer) => void;
const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;
export const NO_EVENT = "אין אירוע עם המזהה הזה - חפשו אותו ב־list_events.";
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "yyyy-mm-dd");
const EVENT_ID = z.string().uuid().describe("The event's id from list_events.");

export const EVENT_READ_TOOLS = {
  list_events: (server) =>
    server.registerTool(
      "list_events",
      {
        title: "List events",
        description: `The business's events, soonest first: id, name (the client's), date, time, setup day, venue, zones, guests, type and status (${Object.values(STATUS_LABEL).join(" / ")}). Filter by a date range, words (client, venue, zone, type) or a status; archived events only when asked.`,
        inputSchema: {
          from: DAY.optional().describe("First day, yyyy-mm-dd."),
          to: DAY.optional().describe("Last day, yyyy-mm-dd."),
          query: z.string().max(200).optional(),
          status: z.string().max(40).optional().describe("A status as listed above."),
          archived: z.boolean().optional().describe("Include archived events."),
          limit: z.number().int().min(1).max(100).optional().describe("Default 30."),
          offset: z.number().int().min(0).max(100_000).optional(),
        },
        annotations: READ_ONLY,
      },
      async ({ from, to, query, status, archived, limit, offset }) => {
        const [list, names] = await Promise.all([fetchEvents(), venueNames()]);
        const found = filterEvents(list, { from, to, query, status, archived }, names);
        const start = offset ?? 0;
        const page = found.slice(start, start + (limit ?? 30));
        return json({ total: found.length, events: page.map((e) => eventRow(e, names)), ...(start + page.length < found.length ? { nextOffset: start + page.length } : {}) });
      },
    ),

  get_event: (server) =>
    server.registerTool(
      "get_event",
      {
        title: "Read one event",
        description:
          "One event: its details, the clients and contacts (names, phones, roles - never ID numbers or billing details), the setup day's logistics, the palette, when a quote was sent or the client confirmed, and a count of what is drawn.",
        inputSchema: { eventId: EVENT_ID },
        annotations: READ_ONLY,
      },
      async ({ eventId }) => {
        // Independent reads, side by side (PR #92 review); each checks its own access.
        const [scope, names] = await Promise.all([readEventScope(eventId), venueNames()]);
        if (!scope) return refused({ error: NO_EVENT });
        const design = designOf(scope);
        return json({ event: { ...eventDetail(scope.event, names), drawing: { ...design.totals, version: scope.stored?.version ?? null } } });
      },
    ),

  get_event_design: (server) =>
    server.registerTool(
      "get_event_design",
      {
        title: "Read an event's drawing",
        description:
          "What is drawn for an event, as a list: every table (id, number - null for a table out of the numbering, catalog row, shape, size in cm, heightCm = its OWN height when it has one (otherwise the row's), seats, seated, chair, place setting, block, zone, atCm = its centre in cm from its zone's top-left corner, and the items standing on it (each with heightCm/sizeCm as below, and fromMiddleCm = where it stands from the table's middle, as arrange_table takes it); tables with one blockId are joined into ONE table and share its number; a reserve table has no number and says reserve: R, or R1, R2… when there are several, and its seats are left out of totals.seats and counted in totals.reserveSeats), every other item (id, name, category, layer floor/ceiling/table, quantity, heightCm and sizeCm = its OWN height and width x depth (or diameter) when this copy has them - otherwise the catalog row's, zone, atCm, overTable = the table it hangs over: its number, or a reserve name such as R1, chair rows, stage), degrees = its turn, hangCm = how high a ceiling item hangs when that is its own, vase = what an arrangement stands in, composite = the placed composite it is a part of (listed under composites); venueFixtures = the venue's own movable fixtures as THIS event has them (inRoom: false = taken out), which arrange_venue_fixtures moves; clearAreas = the areas of this event kept free of tables (id, reason, zone, atCm = the middle); and totals. The ids are what the tools that change the drawing take.",
        inputSchema: { eventId: EVENT_ID },
        annotations: READ_ONLY,
      },
      async ({ eventId }) => {
        const scope = await readEventScope(eventId);
        if (!scope) return refused({ error: NO_EVENT });
        return json({
          event: scope.event.clientName,
          version: scope.stored?.version ?? null,
          zones: scope.plan.zones.map((zn) => zn.zone.name),
          // A count and never a name, so it needs no permission for the guests.
          ...designOf(scope, await readCounts(await seatingActor(eventId))),
        });
      },
    ),

  get_packing_list: (server) =>
    server.registerTool(
      "get_packing_list",
      {
        title: "Read an event's packing list",
        description:
          "What goes out for an event, from its drawing - grouped as the printed list: each item with its count and unit, derived counts (candles, stems), composite parts, the place settings' own spare, and extra = the spare the studio typed on top of the count (set_spares, by rowId). The crew's list: no prices.",
        inputSchema: { eventId: EVENT_ID },
        annotations: READ_ONLY,
      },
      async ({ eventId }) => {
        const scope = await readEventScope(eventId);
        if (!scope) return refused({ error: NO_EVENT });
        return json({ event: scope.event.clientName, groups: packingOf(scope, await fetchSpares(eventId)) });
      },
    ),

  list_venues: (server) =>
    server.registerTool(
      "list_venues",
      {
        title: "List venues",
        description: "The venues the business can open - its own, ones shared with it, and ones its events stand in: id, name, whether it is the business's own.",
        annotations: READ_ONLY,
      },
      async () => {
        const list = await fetchVenues();
        return json({ venues: list.map((v) => ({ id: v.id, name: v.name, ...(v.owned ? { owned: true } : v.ownerName ? { owner: v.ownerName } : {}) })) });
      },
    ),

  get_venue: (server) =>
    server.registerTool(
      "get_venue",
      {
        title: "Read a venue",
        description:
          "One venue: its zones (name, kind, width × depth in metres, area in m², ceiling height in cm, capacity, outlineCm = its corners), its fixed features (stages, bars, columns, pools… with sizes in cm, their zone and atCm = the middle), its openings (doors and windows, atCm = the middle), and how many default tables it has. Every atCm and outlineCm is cm from that zone's top-left corner. Read-only: a venue is edited in Eve.",
        inputSchema: { venueId: z.string().uuid().describe("The venue's id from list_venues.") },
        annotations: READ_ONLY,
      },
      async ({ venueId }) => {
        // Side by side (PR #92 review): each read checks access on its own, so the order adds nothing.
        const [venues, geometry] = await Promise.all([fetchVenues(), fetchVenueGeometry(venueId)]);
        const venue = venues.find((v) => v.id === venueId);
        if (!venue || geometry.access !== "granted") return refused({ error: "אין מתחם עם המזהה הזה - חפשו אותו ב־list_venues." });
        const plan = eventPlan({ venueId, zoneIds: [] }, geometry);
        return json({ venue: venueView(venue, plan) });
      },
    ),

  get_quote: (server) =>
    server.registerTool(
      "get_quote",
      {
        title: "Read an event's quote",
        description:
          "The quote as Eve builds it from the drawing and the draft: sections (by area) with their lines (item, quantity, unit price, total, gift), subtotals, the catalog sum, the agreed price, discount, VAT and total; the draft's own choices; and the issued quote, if any (when, its total, and whether the drawing changed since). Roles without money access are refused.",
        inputSchema: { eventId: EVENT_ID },
        annotations: READ_ONLY,
      },
      async ({ eventId }) => {
        const c = await caller();
        if (!c.seesMoney) return refused({ error: NO_MONEY });
        const scope = await readEventScope(eventId);
        if (!scope) return refused({ error: NO_EVENT });
        const [draft, issued, settings] = await Promise.all([fetchQuoteDraft(eventId).then((d) => d?.layout ?? null), fetchIssuedQuote(eventId), fetchSettings()]);
        const quote = quoteOf(scope, draft, settings);
        const { layout } = quote;
        return json({
          event: scope.event.clientName,
          sections: quote.sections,
          figures: quote.figures,
          draft: {
            priceMode: layout.priceMode,
            agreedPrice: layout.finalPrice,
            showDiscount: layout.showDiscount,
            extras: layout.extras.map((x) => ({ label: x.label, price: x.price })),
            hidden: layout.hidden,
            gifts: layout.gifts,
            titles: layout.titles,
            notes: layout.notes,
            tableSets: layout.sets,
            concept: layout.concept,
            paletteNote: layout.paletteNote,
            closing: layout.closing,
            sketch: layout.sketch,
          },
          issued: issued
            ? {
                issuedAt: new Date(issued.issuedAt).toISOString(),
                total: issued.total,
                designChangedSince: (scope.stored?.version ?? 0) !== issued.documentVersion,
              }
            : null,
        });
      },
    ),
} satisfies Record<string, Register>;

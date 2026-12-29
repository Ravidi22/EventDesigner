// An event's guest list and seating, for an AI app (EVE-213, spec §5): get_seating (events:read),
// import_guests, seat_guests and update_guest (events:write), studios only. Through the seating's own
// actions, so every rule of the screen holds here; ./seating-input.ts turns names into rows.
//
// The audit row and the lock are lib/seating/write.ts's: a write made as an AI connection leaves one
// `ai.seating_changed`, and none is taken once the studio locked the seating. There is no tool that
// deletes the list, locks it or unlocks it: those are a person's, on the screen.
//
// ⚠ SERVER ONLY. Runs inside runAsAiConnection: currentActor() here IS the person who connected.
import * as z from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { SPECIAL_MEALS } from "@/lib/hosting/types";
import { readEvent } from "@/lib/events/event-write";
import { seatingActor, type SeatingActor } from "@/lib/seating/access";
import { importGuests, saveGuest, seatGuests } from "@/lib/seating/actions";
import { previewRows } from "@/lib/seating/import-plan";
import { CONTACTS_NOTE, parseGuestList } from "@/lib/seating/parse";
import { readList, readUnits } from "@/lib/seating/reads";
import { MAX_COUNT, MAX_GROUP_NAME, MAX_NAME, MAX_NOTE } from "@/lib/seating/types";
import { spendLimit } from "./rate-limit";
import { categoryNamed, isMissing, partiesToSeat, partyNamed, seatingView, tableNamed } from "./seating-input";
import { NO_EVENT } from "./tools-events";
import { caller, FAILED, json, refused } from "./tool-kit";

type Register = (server: McpServer) => void;
const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } as const;
const EVENT_ID = z.string().uuid().describe("The event's id from list_events.");
const NAMES = "Returns guests' names: read it only when the person asks about the guests or the seating.";
const NO_NAMES = "לתפקיד שלך בעסק אין גישה לרשימת האורחים.";

/** The event in the caller's own business, for someone who may read names. */
async function opened(eventId: string): Promise<{ actor: SeatingActor; name: string } | { error: string }> {
  const c = await caller();
  const event = await readEvent(c.organizationId, eventId);
  if (!event) return { error: NO_EVENT };
  const actor = await seatingActor(eventId);
  return actor.names ? { actor, name: event.clientName } : { error: NO_NAMES };
}

/** A refusal is an answer; anything thrown is logged (its class alone: a message could carry a name). */
async function attempt<T>(tool: string, work: () => Promise<T | { error: string }>): Promise<T | { error: string }> {
  try {
    return await work();
  } catch (err) {
    console.error(`[mcp] ${tool} could not save:`, err instanceof Error ? err.name : "error");
    return { error: FAILED };
  }
}

export const SEATING_TOOLS = {
  get_seating: (server) =>
    server.registerTool(
      "get_seating",
      {
        title: "Read an event's guest list and seating",
        description: `Who sits where: every table of the drawing with its seats and its parties (name, how many people, category, special meal, note), the parties with no table, the ones whose table was taken off the drawing, and the totals in people. ${NAMES}`,
        inputSchema: { eventId: EVENT_ID },
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      async ({ eventId }) => {
        const at = await opened(eventId);
        if ("error" in at) return refused(at);
        const [list, units] = await Promise.all([readList(at.actor), readUnits(at.actor)]);
        return json({ event: at.name, ...seatingView(list, units) });
      },
    ),

  import_guests: (server) =>
    server.registerTool(
      "import_guests",
      {
        title: "Add guests to an event's list",
        description:
          "Adds parties from text, all of them or none: one party a line, with how many people (\"דני ורותי לוי 2\", \"משפחת כהן - 5\"), a category as a heading line ending in a colon, or a table pasted from a spreadsheet with a heading row (name, count, category, side, meal, note). Phone numbers and mail addresses are dropped. A name already on the list is left as it is and returned in `alreadyListed`. Tell the person what is in `inferred` (a count Eve worked out) and `skipped` (lines it could not read). Returns guests' names.",
        inputSchema: { eventId: EVENT_ID, text: z.string().min(1).max(200_000).describe("The list as the person gave it, line breaks kept.") },
        annotations: WRITE,
      },
      async ({ eventId, text }) => {
        const c = await caller();
        const at = await opened(eventId);
        if ("error" in at) return refused(at);
        const limit = await spendLimit("import_guests", c);
        if ("retryAfter" in limit) return refused({ error: `יותר מדי ייבואים בדקה. נסו שוב בעוד ${limit.retryAfter} שניות.` });
        const parsed = parseGuestList(text);
        if (parsed.refused) return refused({ error: parsed.refused });
        const rows = previewRows(parsed.rows, (await readList(at.actor)).guests);
        const adding = rows.filter((r) => r.act === "add");
        const told = {
          inferred: adding.filter((r) => r.inferred).map((r) => ({ name: r.name, count: r.count })),
          repeated: adding.filter((r) => r.twice).map((r) => r.name),
          alreadyListed: rows.filter((r) => r.existing).map((r) => r.name),
          skipped: parsed.skipped,
          ...(parsed.contactsDropped ? { notice: CONTACTS_NOTE } : {}),
        };
        if (!adding.length) return refused({ error: "אין בטקסט רשומות חדשות להוסיף.", ...told });
        const done = await attempt("import_guests", () => importGuests(eventId, adding.map(({ name, count, group, side, meal, note }) => ({ name, count, group, side, meal, note }))));
        if ("error" in done) return refused(done);
        return json({ event: at.name, added: done.added, people: adding.reduce((n, r) => n + r.count, 0), ...told, ...(done.sidesLost.length ? { sidesNotKept: done.sidesLost } : {}) });
      },
    ),

  seat_guests: (server) =>
    server.registerTool(
      "seat_guests",
      {
        title: "Seat guests at a table",
        description:
          "Seats parties, by name or a whole category, at one table of the drawing by its number (\"7\", \"R1\"), or takes them off theirs (table: null). Several parties fill the table in list order and the ones that do not fit stay where they were, in `notSeated`; one party alone always sits, over the seats if it must - say so when `seated` passes `seats`. A party moves whole: splitting one between tables is done in Eve. Refused once the studio locked the seating. Returns guests' names.",
        inputSchema: {
          eventId: EVENT_ID,
          guests: z.array(z.string().min(1).max(MAX_NAME)).max(200).optional().describe("Parties by name as get_seating has them, or by the id a refusal offered."),
          category: z.string().min(1).max(MAX_GROUP_NAME).optional().describe("Instead of guests: a category's parties that have no table yet (all of them when each has one)."),
          table: z.string().min(1).max(40).nullable().describe("The table as the plan numbers it; null takes them off their table."),
        },
        annotations: { ...WRITE, idempotentHint: true },
      },
      async ({ eventId, guests, category, table }) => {
        const at = await opened(eventId);
        if ("error" in at) return refused(at);
        const [list, units] = await Promise.all([readList(at.actor), readUnits(at.actor)]);
        const unit = table === null ? null : tableNamed(units, table);
        if (unit && isMissing(unit)) return refused(unit);
        const who = partiesToSeat(list, units, { guests, category }, unit === null);
        if (isMissing(who)) return refused(who);
        const done = await attempt("seat_guests", () => seatGuests(eventId, who.ids, unit?.ref ?? null));
        if ("error" in done) return refused(done);
        const after = seatingView(await readList(at.actor), units);
        const names = (ids: readonly string[]) => ids.map((id) => list.guests.find((g) => g.id === id)?.name ?? "");
        const now = unit ? after.tables.find((t) => t.table === unit.label) : undefined;
        return json({ event: at.name, moved: names(done.seated), notSeated: names(done.left), ...(now ? { table: now.table, seated: now.seated, seats: now.seats } : {}), totals: after.totals });
      },
    ),

  update_guest: (server) =>
    server.registerTool(
      "update_guest",
      {
        title: "Edit one party on the guest list",
        description:
          "Changes only what `changes` names of one party: how many people, its category (one the list has), its special meal (for the whole party) or its note. Refused with the options when the name fits two parties. A name is corrected, and a party taken off the list, in Eve. Returns guests' names.",
        inputSchema: {
          eventId: EVENT_ID,
          guest: z.string().min(1).max(MAX_NAME).describe("The party's name as get_seating has it, or the id a refusal offered."),
          changes: z
            .object({
              count: z.number().int().min(1).max(MAX_COUNT).optional(),
              category: z.string().max(MAX_GROUP_NAME).optional().describe("A category by name; \"\" takes it out of its category."),
              meal: z.enum([...SPECIAL_MEALS, ""]).optional().describe("\"\" clears it."),
              note: z.string().max(MAX_NOTE).optional().describe("\"\" clears it."),
            })
            .strict(),
        },
        annotations: { ...WRITE, idempotentHint: true },
      },
      async ({ eventId, guest, changes }) => {
        const at = await opened(eventId);
        if ("error" in at) return refused(at);
        if (!Object.values(changes).some((v) => v !== undefined)) return refused({ error: "לא נשלח שום שינוי." });
        const list = await readList(at.actor);
        const party = partyNamed(list, guest);
        if (isMissing(party)) return refused(party);
        const group = changes.category ? categoryNamed(list.groups, changes.category) : null;
        if (group && isMissing(group)) return refused(group);
        const next = {
          id: party.id,
          name: party.name,
          count: changes.count ?? party.count,
          groupId: changes.category === undefined ? party.groupId : (group?.id ?? null),
          meal: changes.meal === undefined ? party.meal : changes.meal || null,
          note: changes.note ?? party.note,
        };
        const done = await attempt("update_guest", () => saveGuest(eventId, next));
        if ("error" in done) return refused(done);
        const category = list.groups.find((g) => g.id === next.groupId)?.name;
        return json({ event: at.name, updated: { name: next.name, count: next.count, ...(category ? { category } : {}), ...(next.meal ? { meal: next.meal } : {}), ...(next.note ? { note: next.note } : {}) } });
      },
    ),
} satisfies Record<string, Register>;

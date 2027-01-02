// What a flow needs to stand on before its first click, written by the app's own actions (EVE-56).
//
//   tsx e2e/seed.ts <scenario>     → one line of JSON on stdout: who was made, and the names to look for
//
// Run by the `seed` fixture (./fixtures.ts), once per test, as a process of its own: the actions are asked
// directly, as lib/db/isolation/fixture.ts does (`actAsUserForScript`, which refuses to exist in a production
// build), so the server under test holds no way in that a real one does not. A scenario seeds only what
// ANOTHER flow already walks through the screens; what a flow is about is never seeded for it.
//
// Every call makes new businesses, under a new stamp: tests share nothing and leave nothing to clean, since
// the database is thrown away.
import { refusal } from "@/lib/db/isolation/env"; // FIRST: turns every outside service off
import { randomBytes, randomUUID } from "node:crypto";
import { writeSync } from "node:fs";
import { actAsUserForScript } from "@/lib/auth/session";
import { openBusiness } from "@/lib/auth/open-business";
import { hashPassword } from "@/lib/auth/password";
import type { OrgKind } from "@/lib/auth/kinds";
import { fetchProducts, saveProduct } from "@/lib/catalog/actions";
import { standardProductId } from "@/lib/catalog/standard/id";
import type { Product } from "@/lib/catalog/types";
import { db } from "@/lib/db";
import { authAccounts, authRateLimits, eventClients, users, venues, zones } from "@/lib/db/schema";
import { emptyDocument, type DesignDocumentContent } from "@/lib/design-document/types";
import { confirmEvent, patchEvent, saveEvent } from "@/lib/events/actions";
import type { EventSummary } from "@/lib/events/types";
import { addToCatalog } from "@/lib/marketplace/actions";
import { issueQuote } from "@/lib/quotes/actions";
import { DEFAULT_LAYOUT } from "@/lib/quotes/layout";
import { saveDocument } from "@/lib/studio/actions";

export interface Person {
  email: string;
  password: string;
  name: string;
  business: string;
}

export interface Scenarios {
  /** A studio with one event, its hall drawn with one table: what a client is invited to. */
  "shared-event": { studio: Person; event: { id: string; name: string } };
  /** A supplier with a published piece; a studio that took it into its catalog, drew it at a confirmed
   *  event two weeks away, and has ordered nothing yet. */
  "supplier-order": { studio: Person; supplier: Person; event: { id: string; name: string }; piece: string; quantity: number };
  /** A venue with one hall, and a designer with an event of their own that names no venue. */
  "venue-booking": { venue: Person; hall: string; studio: Person; event: { id: string; name: string } };
  /** A studio with an event whose quote went out, and no billing document yet. */
  "quoted-event": { studio: Person; event: { id: string; name: string }; total: number };
  /** A studio with an event in its own hall, twelve numbered tables drawn, shared with a client who can sign
   *  in already; no guest yet. */
  "seating-event": { studio: Person; client: Person; event: { id: string; name: string }; tables: number };
}

const stamp = randomBytes(4).toString("hex");

/** Throw if an action answered with a refusal: a flow over a half-made seed proves nothing. */
function ok<T>(value: T | { error: string }, what: string): T {
  const error = value && typeof value === "object" && "error" in value ? value.error : undefined;
  if (error) throw new Error(`seed: ${what} - ${error}`);
  return value as T;
}

/** A calendar day this many days from now, in the machine's own zone. Never "today": the run's browser is in
 *  Israel and its server in UTC, and the two disagree about today for three hours of every night. */
function inDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** An owner who can sign in, and their business opened the way /welcome opens it. */
async function business(kind: OrgKind, label: string): Promise<Person & { userId: string; organizationId: string; venueId?: string }> {
  const userId = randomUUID();
  const person: Person = { email: `${kind}-${stamp}@example.test`, password: randomBytes(12).toString("hex"), name: `בעלים ${stamp}`, business: `${label} ${stamp}` };
  await db().insert(users).values({ id: userId, email: person.email, name: person.name, kind: "studio", role: "owner", state: "active", emailVerified: true });
  await db().insert(authAccounts).values({ userId, accountId: userId, providerId: "credential", password: await hashPassword(person.password) });
  const opened = await openBusiness({ userId, email: person.email, name: person.name }, { studioName: person.business, phone: "050-0000000", orgKind: kind });
  actAsUserForScript(userId);
  const [row] = await db().query.users.findMany({ where: (u, { eq }) => eq(u.id, userId), columns: { organizationId: true } });
  if (!row?.organizationId) throw new Error(`seed: ${label} was not opened`);
  return { ...person, userId, organizationId: row.organizationId, venueId: opened.venueId };
}

const publicPart = ({ email, password, name, business }: Person): Person => ({ email, password, name, business });

async function event(name: string, days: number, extra: Partial<EventSummary> = {}): Promise<{ id: string; name: string }> {
  const id = randomUUID();
  const clientName = `${name} ${stamp}`;
  await saveEvent({ id, clientName, phone: "050-0000000", date: inDays(days), zoneIds: [], zonesLabel: "", guests: 120, step: 0, createdAt: Date.now(), ...extra });
  return { id, name: clientName };
}

/** The studio's own round table, from the base catalog every studio opens with. */
async function roundTable(organizationId: string): Promise<Product> {
  const id = standardProductId(organizationId, "table-round-180");
  const table = (await fetchProducts()).find((p) => p.id === id);
  if (!table) throw new Error("seed: the base catalog has no table-round-180 (lib/catalog/standard/items.ts)");
  return table;
}

function withTable(table: Product): DesignDocumentContent {
  return {
    ...emptyDocument(),
    tables: [{ id: "t-1", type: table.name, variantId: table.variants[0]?.id ?? table.id, number: 1, position: { x: 0, y: 0 }, rotation: 0, diameterMm: 1800, seats: 10 }],
  };
}

/** A quote out of the door: issued on the event's drawing, and stamped sent as the outputs screen stamps it. */
async function quote(eventId: string, total: number) {
  const issued = await issueQuote(eventId, { layout: { ...DEFAULT_LAYOUT, finalPrice: total }, total, discount: 0 }, "");
  if (issued.conflict) throw new Error("seed: the quote was not issued");
  ok(await patchEvent(eventId, { quoteSentAt: Date.now() }), "stamping the quote as sent");
}

const SCENARIOS: { [K in keyof Scenarios]: () => Promise<Scenarios[K]> } = {
  "shared-event": async () => {
    const studio = await business("studio", "סטודיו");
    const made = await event("נועה ואיתי", 30);
    await saveDocument(made.id, withTable(await roundTable(studio.organizationId)));
    return { studio: publicPart(studio), event: made };
  },

  "supplier-order": async () => {
    const supplier = await business("supplier", "ספק");
    const piece = `אגרטל זכוכית ${stamp}`;
    const source: Product = {
      id: randomUUID(),
      name: piece,
      category: "centerpieces",
      layer: "table",
      dimensions: { widthMm: 300, depthMm: 300, heightMm: 400 },
      categoryFields: {},
      unitPrice: 80,
      styleTags: [],
      variants: [],
      visibility: "public",
    };
    ok(await saveProduct(source), "the supplier's published piece");

    const studio = await business("studio", "סטודיו");
    const { productId } = ok(await addToCatalog(source.id), "taking the piece from the marketplace");
    const made = await event("משפחת לוי", 14);
    const quantity = 6;
    await saveDocument(made.id, {
      ...emptyDocument(),
      placements: [{ id: randomUUID(), variantId: productId, layer: "table", quantity, position: { x: 0, y: 0 }, rotation: 0, scale: 1 }],
    });
    await quote(made.id, 5_000);
    ok(await confirmEvent(made.id), "the client's yes");
    return { studio: publicPart(studio), supplier: publicPart(supplier), event: made, piece, quantity };
  },

  "venue-booking": async () => {
    const venue = await business("venue", "אולם");
    if (!venue.venueId) throw new Error("seed: the venue opened with no property");
    const hall = `האולם הגדול ${stamp}`;
    await db().insert(zones).values({
      id: randomUUID(),
      organizationId: venue.organizationId,
      venueId: venue.venueId,
      name: hall,
      kind: "hall",
      source: { type: "region", boundary: [{ x: 0, y: 0 }, { x: 20_000, y: 0 }, { x: 20_000, y: 14_000 }, { x: 0, y: 14_000 }] },
      ceilingHeightMm: 5_000,
    });
    const studio = await business("studio", "סטודיו");
    return { venue: publicPart(venue), hall, studio: publicPart(studio), event: await event("דנה ויואב", 60, { guests: 80 }) };
  },

  "quoted-event": async () => {
    const studio = await business("studio", "סטודיו");
    const made = await event("משפחת כהן", 45, { eventType: "חתונה" });
    await saveDocument(made.id, withTable(await roundTable(studio.organizationId)));
    const total = 4_720;
    await quote(made.id, total);
    return { studio: publicPart(studio), event: made, total };
  },

  "seating-event": async () => {
    const studio = await business("studio", "סטודיו");
    const { organizationId } = studio;
    const [venueId, zoneId] = [randomUUID(), randomUUID()];
    await db().insert(venues).values({ id: venueId, organizationId, name: `גן האירועים ${stamp}`, plan: { mmPerUnit: 1 } as never });
    await db().insert(zones).values({
      id: zoneId,
      organizationId,
      venueId,
      name: "האולם",
      kind: "hall",
      source: { type: "region", boundary: [{ x: 0, y: 0 }, { x: 20_000, y: 0 }, { x: 20_000, y: 14_000 }, { x: 0, y: 14_000 }] },
      ceilingHeightMm: 5_000,
    });
    const made = await event("נועה ואיתי", 40, { eventType: "חתונה", venueId, zoneIds: [zoneId], zonesLabel: "האולם" } as Partial<EventSummary>);
    const round = withTable(await roundTable(organizationId));
    const tables = Array.from({ length: 12 }, (_, i) => ({ ...round.tables[0], id: `t-${i + 1}`, number: i + 1, position: { x: 3_000 + (i % 4) * 4_600, y: 2_600 + Math.floor(i / 4) * 4_300 } }));
    await saveDocument(made.id, { ...round, tables });
    const userId = randomUUID();
    const client: Person = { email: `client-${stamp}@example.test`, password: randomBytes(12).toString("hex"), name: "איתי לוי", business: "" };
    await db().insert(users).values({ id: userId, email: client.email, name: client.name, kind: "client", state: "active", emailVerified: true });
    await db().insert(authAccounts).values({ userId, accountId: userId, providerId: "credential", password: await hashPassword(client.password) });
    await db().insert(eventClients).values({ eventId: made.id, userId, role: "editor" });
    return { studio: publicPart(studio), client, event: made, tables: tables.length };
  },
};

async function main() {
  const why = refusal(process.env.DATABASE_URL, !!process.env.CI);
  if (why) throw new Error(why);
  const name = process.argv[2] as keyof Scenarios;
  if (!SCENARIOS[name]) throw new Error(`seed: no scenario "${name}" (${Object.keys(SCENARIOS).join(", ")})`);
  // On a Worker every browser of the run has one address (./playwright.config.ts), and the flows together
  // sign in more than five times a minute. Each flow starts the count again; within one it still holds.
  if (process.env.E2E_ON === "workers") await db().delete(authRateLimits);
  const made = await SCENARIOS[name]();
  // Written whole before the exit: process.stdout is asynchronous on a pipe.
  writeSync(1, JSON.stringify(made));
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);

// npm run db:verify:onboarding — the first steps and the sample against a real Postgres (EVE-37, EVE-38).
//
//   DATABASE_URL=postgres://eve:eve@127.0.0.1:55432/eve npm run db:verify:onboarding
//
// Makes businesses of its own and deletes them; refuses any database that is not this machine's.
import { refusal } from "@/lib/db/isolation/env";
import { randomUUID } from "node:crypto";
import { and, eq, inArray, like } from "drizzle-orm";
import { db } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { actAsUserForScript, currentSession } from "@/lib/auth/session";
import type { OrgKind } from "@/lib/auth/kinds";
import { cleanup } from "@/lib/db/isolation/fixture";
import type { Product } from "@/lib/catalog/types";
import { toProductRow } from "@/lib/catalog/db-mapping";
import { STANDARD_ITEMS, standardProduct } from "@/lib/catalog/standard/items";
import { installStandardCatalog } from "@/lib/catalog/standard/install";
import { toStructureRow, toVenueRow } from "@/lib/venues/db-mapping";
import { emptyPlan } from "@/lib/venues/types";
import { fetchVenueDirectory, fetchVenues } from "@/lib/venues/actions";
import { fetchEvents, saveEvent, saveEventShades } from "@/lib/events/actions";
import { fetchDocument } from "@/lib/studio/actions";
import { fetchQuoteDraft } from "@/lib/quotes/actions";
import { sendHelpMessage } from "@/lib/help/actions";
import { MESSAGES_PER_HOUR } from "@/lib/help/support";
import { openSample, removeSample } from "./actions";
import { readFirstSteps } from "./reads";
import { sampleIds } from "./sample-id";
import { nudgeWaits } from "./steps";
import { sampleStructure } from "./sample-content";

const assert = (ok: unknown, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log("  ok   " + what);
};
const orgs: string[] = [];

async function business(kind: OrgKind, role: "owner" | "crew" = "owner", org?: string) {
  const id = org ?? randomUUID();
  if (!org) {
    orgs.push(id);
    await db().insert(schema.organizations).values({ id, name: `onboarding ${kind}`, kind });
  }
  const userId = randomUUID();
  await db().insert(schema.users).values({ id: userId, organizationId: id, kind: "studio", role, state: "active", email: `onboarding-${userId}@example.test`, name: "בדיקה" });
  return { id, userId };
}
const steps = async () => readFirstSteps((await currentSession())!);
const refused = (p: Promise<unknown>) => p.then(() => false, () => true);

async function run() {
  const a = await business("studio");
  const b = await business("studio");
  await installStandardCatalog(a.id);

  actAsUserForScript(a.userId);
  const fresh = await steps();
  assert(fresh && fresh.sample === null && Object.values(fresh.done).every((d) => !d), "a new studio sees the steps, none of them ticked (its base catalog ticks nothing)");

  const [one, two] = await Promise.all([openSample(), openSample()]);
  const again = await openSample();
  assert(one.eventId === two.eventId && one.eventId === again.eventId && again.venueId === sampleIds(a.id).venueId, "two presses at once and a third find one sample");
  assert((await fetchEvents()).length === 1 && (await fetchVenues()).length === 1, "…one event and one venue");
  const doc = await fetchDocument(one.eventId);
  assert(doc && JSON.stringify(doc).includes('"setting"') && (await fetchQuoteDraft(one.eventId)), "…with its drawing, its laid tables and its quote draft");
  const versions = await db().select({ id: schema.designDocuments.id }).from(schema.designDocuments).where(eq(schema.designDocuments.eventId, one.eventId));
  assert(versions.length === 1, "…and one version of the drawing");
  const after = await steps();
  assert(after?.sample?.eventId === one.eventId && Object.values(after.done).every((d) => !d), "the sample ticks nothing");
  assert(nudgeWaits(after), "…so the two-step reminder still waits: the sample is not an event (EVE-209)");

  // Playing with it is safe: opening it again writes over nothing.
  await db().update(schema.venues).set({ name: "שיניתי" }).where(eq(schema.venues.id, one.venueId));
  await openSample();
  assert((await fetchVenues())[0].name === "שיניתי", "opening it again leaves what was changed in it");

  actAsUserForScript(b.userId);
  assert(!(await fetchVenueDirectory()).some((v) => v.id === one.venueId), "another business's directory does not list the sample");

  // ── the work itself ticks the steps ──
  actAsUserForScript(a.userId);
  const venueId = randomUUID();
  await db().insert(schema.venues).values(toVenueRow({ id: venueId, name: "אולם אמיתי", plan: emptyPlan() }, a.id));
  await db().insert(schema.venueStructures).values(toStructureRow(venueId, { nodes: [], walls: [], entrances: [], features: [] }, a.id));
  assert(!(await steps())?.done.venue, "a venue with no walls is not a drawn venue");
  await db().update(schema.venueStructures).set({ structure: sampleStructure() }).where(eq(schema.venueStructures.venueId, venueId));
  assert((await steps())?.done.venue, "a drawn venue ticks");
  const [base] = await db().select({ id: schema.products.id }).from(schema.products).where(eq(schema.products.organizationId, a.id)).limit(1);
  await db().update(schema.products).set({ unitPrice: "120" as never }).where(eq(schema.products.id, base.id));
  assert((await steps())?.done.catalog, "a price on a base item ticks the catalog");
  const eventId = randomUUID();
  await saveEvent({ id: eventId, clientName: "לקוח", phone: "", date: "2027-05-06", time: "19:00", venueId, zoneIds: [], zonesLabel: "", guests: 200, step: 0, createdAt: Date.now() });
  const three = await steps();
  assert(three?.done.event && !three.done.quote, "an event ticks, and the quote is still to do");
  assert(!nudgeWaits(three), "…and with a real event the two-step reminder shows");

  // Sending the SAMPLE's quote is practice; sending a real event's is the step.
  const sent = (id: string) => ({ organizationId: a.id, eventId: id, documentVersion: 1, total: "1000" });
  await db().insert(schema.issuedQuotes).values(sent(one.eventId));
  assert(!(await steps())?.done.quote, "the sample's quote ticks nothing");
  await db().insert(schema.issuedQuotes).values(sent(eventId));
  assert((await steps()) === null, "a real quote ticks the last step, and the card is gone");
  await db().delete(schema.issuedQuotes).where(eq(schema.issuedQuotes.organizationId, a.id));

  // ── the palette (EVE-40) ──
  assert(!("error" in ((await saveEventShades(eventId, ["זהב", " זהב ", "לבן"])) ?? {})), "the event's palette is saved");
  assert((await fetchEvents()).find((e) => e.id === eventId)?.shades?.join("|") === "זהב|לבן", "…cleaned, in the order it was picked");

  // ── who the sample is not for ──
  const crew = await business("studio", "crew", a.id);
  actAsUserForScript(crew.userId);
  assert((await steps()) === null && (await refused(openSample())) && (await refused(removeSample())), "the crew sees no steps and makes no sample");
  for (const kind of ["venue", "supplier"] as const) {
    const other = await business(kind);
    actAsUserForScript(other.userId);
    const theirs = await steps();
    assert(theirs?.kind === kind && theirs.sample === null && Object.values(theirs.done).every((d) => !d), `a new ${kind} business gets its own steps`);
    assert(await refused(openSample()), `…and a ${kind} business has no sample`);
    if (kind === "venue") {
      await db().insert(schema.menuPackages).values({ organizationId: other.id, name: "חבילה" } as never);
      const menu = await steps();
      assert(menu?.done.menu && nudgeWaits(menu), "a menu package ticks the hall's menu; with no evening booked the reminder still waits");
    } else {
      const [item] = STANDARD_ITEMS;
      const row = toProductRow({ ...standardProduct(item, randomUUID()), visibility: "private" } as Product, other.id);
      await db().insert(schema.products).values(row);
      const draft = await steps();
      assert(draft?.done.items && !draft.done.publish, "a draft item ticks the first step and not the second");
      await db().update(schema.products).set({ visibility: "public" }).where(eq(schema.products.id, row.id!));
      assert((await steps())?.done.publish, "publishing it ticks the second");
      await db().insert(schema.studioSettings).values({ organizationId: other.id, phone: "050-1234567" }).onConflictDoUpdate({ target: schema.studioSettings.organizationId, set: { phone: "050-1234567" } });
      assert((await steps()) === null, "with the phone all three are done, and the card is gone");
    }
  }

  // ── taking it away ──
  actAsUserForScript(a.userId);
  await db().update(schema.events).set({ venueId: one.venueId }).where(eq(schema.events.id, eventId));
  const kept = await removeSample();
  assert("error" in kept && (await fetchVenues()).some((v) => v.id === one.venueId), "a sample venue a real event stands in is kept, and the answer says so");
  await db().update(schema.events).set({ venueId }).where(eq(schema.events.id, eventId));
  assert("ok" in (await removeSample()), "then it goes");
  assert((await fetchEvents()).every((e) => e.id === eventId) && (await fetchVenues()).every((v) => v.id === venueId), "…leaving the studio's own event and venue");
  assert("ok" in (await removeSample()), "removing what is gone is not an error");
  assert((await openSample()).eventId === one.eventId && (await fetchDocument(one.eventId)), "and it can be made again");

  await db().update(schema.organizations).set({ createdAt: new Date(Date.now() - 61 * 86_400_000) }).where(eq(schema.organizations.id, a.id));
  assert((await steps()) === null, "after sixty days the steps go away by themselves");

  // ── help (EVE-38) ──
  const help = `help:%`;
  await db().delete(schema.authRateLimits).where(like(schema.authRateLimits.key, help));
  const operator = await business("studio");
  const [{ email }] = await db().select({ email: schema.users.email }).from(schema.users).where(eq(schema.users.id, operator.userId));
  assert("error" in (await sendHelpMessage("  ")), "an empty message is refused");
  delete process.env.OPERATOR_EMAILS;
  assert("error" in (await sendHelpMessage("משהו לא עובד")), "with nobody to read it, it is not called sent");
  process.env.OPERATOR_EMAILS = email;
  assert("ok" in (await sendHelpMessage("משהו לא עובד")), "a message reaches the operator");
  const bells = await db().select().from(schema.notifications).where(and(eq(schema.notifications.userId, operator.userId), eq(schema.notifications.kind, "help.message")));
  assert(bells.length === 1 && JSON.stringify(bells[0].payload).includes("משהו לא עובד") && !JSON.stringify(bells[0].payload).includes("@"), "…on their bell, with no address in it");
  for (let i = 2; i < MESSAGES_PER_HOUR; i++) await sendHelpMessage("עוד הודעה");
  assert("error" in (await sendHelpMessage("אחת יותר מדי")), `the ${MESSAGES_PER_HOUR + 1}th message in an hour is refused`);
  await db().delete(schema.authRateLimits).where(like(schema.authRateLimits.key, help));
}

async function main() {
  const no = refusal(process.env.DATABASE_URL, process.env.CI === "true");
  if (no) {
    console.error(no);
    process.exit(1);
  }
  let failed = false;
  try {
    await run();
    console.log("db:verify:onboarding ok");
  } catch (err) {
    failed = true;
    console.error(err instanceof Error ? err.message : err);
  } finally {
    actAsUserForScript(null);
    const left = orgs.length ? await db().select({ id: schema.organizations.id }).from(schema.organizations).where(inArray(schema.organizations.id, orgs)) : [];
    await cleanup(left.map((o) => o.id));
  }
  process.exit(failed ? 1 : 0);
}
void main();

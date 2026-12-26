"use server";
// Legal entities, written (EVE-136) — the identities other than its own that a business issues
// documents under, and which venue's events go under which. The rule is lib/billing/entities.ts;
// the reads are ./entity-reads.ts (plain, trusting).
//
// WHO: reading is for whoever reads the billing (owners and designers — crew never sees the money);
// every write is the OWNER's. An entity carries the bank account a payment request sends the client
// to, and the name and number a tax invoice is filed under: changing it is changing whose books the
// next document lands in, and whose account the next transfer goes to. Every write is audited.
// The one read every member makes, fetchEventIssuer (the quote, the crew sheets), is a LETTERHEAD:
// no bank account, for anyone.
//
// RACES (PR #99 review): a save that renumbers an entity and a delete both lock its row FOR UPDATE
// and ask entityUsed INSIDE that transaction; an issue under the entity takes the same row FOR SHARE
// before its number (actions.ts insertDocument). So a document is never numbered under an entity
// that is being deleted, or under a number that is changing.
//
// Deliberately NOT importing lib/billing/actions.ts: the quote (app/(app)/outputs, a client-facing
// area) calls fetchEventIssuer, and that module reaches the supplier side (check:costs).
import { and, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { currentActor, currentOrg, type Actor } from "@/lib/db/org";
import { revalidateBilling, revalidateSettings } from "@/lib/db/revalidate";
import { billingDocuments, events, legalEntities, venueBillingEntities, venues } from "@/lib/db/schema";
import { ownedFileUrl } from "@/lib/files/owned";
import { removeReplacedFile } from "@/lib/files/release";
import { peopleOf, recordAudit } from "@/lib/audit/write";
import { cleanEntityInput, entityIdForEvent, entityProblem, letterheadOf, seriesOf, type LegalEntity } from "./entities";
import { entitiesOf, issuerFor, issuerSettingsOf, mappedEntityId } from "./entity-reads";
import { DOCUMENT_KINDS, type DocumentKind, type DocumentStatus, type IssuerLetterhead } from "./types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertId(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string" || !UUID.test(value)) throw new Error(`${field} must be a uuid`);
}

async function reader(): Promise<Actor> {
  const actor = await currentActor();
  if (actor.role === "crew") throw new Error("not allowed");
  return actor;
}

async function owner(): Promise<Actor> {
  const actor = await currentActor();
  if (actor.role !== "owner") throw new Error("only the owner manages the business's legal entities");
  return actor;
}

type Tx = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];

/** Whether any document — of any kind, cancelled ones included — was numbered in this entity's
 *  series. Once one was, its number is a taxpayer's books and the entity can neither be deleted nor
 *  become another taxpayer. Asked INSIDE the transaction that holds the entity's row lock (see
 *  RACES above); the series are named (seriesOf), so the (organisation, series, number) index
 *  answers it. */
async function entityUsed(tx: Tx, organizationId: string, entityId: string): Promise<boolean> {
  const [row] = await tx
    .select({ id: billingDocuments.id })
    .from(billingDocuments)
    .where(
      and(
        eq(billingDocuments.organizationId, organizationId),
        inArray(
          billingDocuments.series,
          DOCUMENT_KINDS.map((k) => seriesOf(k, entityId)),
        ),
      ),
    )
    .limit(1);
  return !!row;
}

/** The entity's row, locked for this transaction — undefined when it is not this business's. */
async function lockEntity(tx: Tx, organizationId: string, entityId: string): Promise<{ number: string } | undefined> {
  const [row] = await tx
    .select({ number: legalEntities.number })
    .from(legalEntities)
    .where(and(eq(legalEntities.id, entityId), eq(legalEntities.organizationId, organizationId)))
    .for("update");
  return row;
}

const USED_NUMBER = "כבר הופקו מסמכים בשם הישות הזו - אי אפשר לשנות את המספר שלה. ישות עם מספר אחר היא ישות חדשה.";
const USED_DELETE = "כבר הופקו מסמכים בשם הישות הזו - היא נשמרת עם הספרים שלה ואי אפשר למחוק אותה.";

/** The business's legal entities, each with the venues it bills. */
export async function fetchLegalEntities(): Promise<LegalEntity[]> {
  const actor = await reader();
  return entitiesOf(actor.organizationId);
}

/**
 * Add an entity (`id` null) or edit one. Refused while the name is missing, the number is not nine
 * digits, it is the business's own number or another entity's (entities.ts entityProblem) — and,
 * once a document was numbered under the entity, a change of NUMBER: the series is that taxpayer's
 * books, and a new number is a new entity. The name, address and bank may change (a company renamed,
 * moved, changed bank); documents already issued keep the copy they froze.
 */
export async function saveLegalEntity(id: string | null, input: unknown): Promise<LegalEntity[] | { error: string }> {
  if (id !== null) assertId(id, "id");
  const actor = await owner();
  const organizationId = actor.organizationId;
  const e = cleanEntityInput(input);
  const [settings, others] = await Promise.all([issuerSettingsOf(organizationId), entitiesOf(organizationId)]);
  const before = id ? others.find((o) => o.id === id) : undefined;
  if (id && !before) throw new Error("entity not found");
  const problem = entityProblem(
    e,
    settings.businessNumber,
    others.filter((o) => o.id !== id),
  );
  if (problem) return { error: problem };
  const logoUrl = ownedFileUrl(e.logoUrl, organizationId);
  const values = { ...e, logoUrl, updatedAt: new Date() };

  const refused = await db().transaction(async (tx) => {
    let target = id;
    if (id) {
      const locked = await lockEntity(tx, organizationId, id);
      if (!locked) throw new Error("entity not found");
      // Under the lock: an issue under the entity either finished first (and is seen here) or waits.
      if (locked.number !== e.number && (await entityUsed(tx, organizationId, id))) return USED_NUMBER;
      await tx
        .update(legalEntities)
        .set(values)
        .where(and(eq(legalEntities.id, id), eq(legalEntities.organizationId, organizationId)));
    } else {
      const [row] = await tx
        .insert(legalEntities)
        .values({ ...values, organizationId })
        .returning({ id: legalEntities.id });
      target = row.id;
    }
    await recordAudit(tx, {
      organizationId,
      actorUserId: actor.userId,
      action: "billing.entity_changed",
      target: { kind: "legal_entity", id: target! },
      summary: id ? `עדכון ישות משפטית: ${e.name}` : `ישות משפטית חדשה: ${e.name}`,
      people: await peopleOf(tx, [actor.userId]),
    });
    return null;
  });
  if (refused) return { error: refused };
  await removeReplacedFile(before?.logoUrl, logoUrl, organizationId);
  revalidateSettings();
  revalidateBilling();
  return entitiesOf(organizationId);
}

/** Remove an entity no document was ever numbered under. Its venues go back to the business's own
 *  details (the mapping rows cascade). */
export async function deleteLegalEntity(id: string): Promise<LegalEntity[] | { error: string }> {
  assertId(id, "id");
  const actor = await owner();
  const organizationId = actor.organizationId;
  const gone = await db().transaction(async (tx) => {
    if (!(await lockEntity(tx, organizationId, id))) return null;
    // Under the lock (see RACES above): no document can be numbered under it from here to the delete.
    if (await entityUsed(tx, organizationId, id)) return "used" as const;
    const [row] = await tx
      .delete(legalEntities)
      .where(and(eq(legalEntities.id, id), eq(legalEntities.organizationId, organizationId)))
      .returning({ name: legalEntities.name, logoUrl: legalEntities.logoUrl });
    if (!row) return null;
    await recordAudit(tx, {
      organizationId,
      actorUserId: actor.userId,
      action: "billing.entity_changed",
      target: { kind: "legal_entity", id },
      summary: `מחיקת ישות משפטית: ${row.name}`,
      people: await peopleOf(tx, [actor.userId]),
    });
    return row;
  });
  if (!gone) throw new Error("entity not found");
  if (gone === "used") return { error: USED_DELETE };
  await removeReplacedFile(gone.logoUrl, null, organizationId);
  revalidateSettings();
  revalidateBilling();
  return entitiesOf(organizationId);
}

/**
 * Bill this business's events at a venue under one of its entities — or, `entityId` null, under its
 * own details again. Any venue the business can open (every one: lib/venues/access.ts), owned or
 * not: the choice is the issuing business's row, never the venue's.
 *
 * Applies to documents issued FROM NOW ON, and only to events with no live order yet — an event's
 * order fixes its issuer (entities.ts entityIdForEvent). Nothing issued changes.
 */
export async function setVenueEntity(venueId: string, entityId: string | null): Promise<LegalEntity[]> {
  assertId(venueId, "venueId");
  if (entityId !== null) assertId(entityId, "entityId");
  const actor = await owner();
  const organizationId = actor.organizationId;
  const [venue] = await db().select({ name: venues.name }).from(venues).where(eq(venues.id, venueId)).limit(1);
  if (!venue) throw new Error("venue not found");
  const entities = await entitiesOf(organizationId);
  const entity = entityId ? entities.find((e) => e.id === entityId) : undefined;
  if (entityId && !entity) throw new Error("entity not found");

  await db().transaction(async (tx) => {
    const scope = and(eq(venueBillingEntities.organizationId, organizationId), eq(venueBillingEntities.venueId, venueId));
    if (entity) {
      await tx
        .insert(venueBillingEntities)
        .values({ organizationId, venueId, entityId: entity.id })
        .onConflictDoUpdate({ target: [venueBillingEntities.organizationId, venueBillingEntities.venueId], set: { entityId: entity.id } });
    } else {
      await tx.delete(venueBillingEntities).where(scope);
    }
    await recordAudit(tx, {
      organizationId,
      actorUserId: actor.userId,
      action: "billing.entity_changed",
      target: { kind: "venue", id: venueId },
      summary: entity ? `${venue.name}: המסמכים יופקו בשם ${entity.name}` : `${venue.name}: המסמכים יופקו בפרטי העסק`,
      people: await peopleOf(tx, [actor.userId]),
    });
  });
  revalidateSettings();
  revalidateBilling();
  return entitiesOf(organizationId);
}

/**
 * Who an event's quote and documents are issued by — the same resolution an issue makes
 * (entities.ts entityIdForEvent): its live order's issuer, else the entity named for its venue, else
 * the business's own details. The quote lays it over the letterhead (entities.ts withIssuer).
 *
 * Any member may ask (the quote and the crew sheets are drawn by whoever opens /outputs, crew
 * included). So what comes back is a LETTERHEAD (entities.ts letterheadOf) — the legal identity the
 * client sees printed anyway, and never the bank account: crew never sees the money, and neither
 * screen that reads this prints one (PR #99 review). The payment request's bank is read by the
 * billing actions, which keep it from crew.
 */
export async function fetchEventIssuer(eventId: string): Promise<IssuerLetterhead> {
  assertId(eventId, "eventId");
  const organizationId = await currentOrg();
  const [event] = await db()
    .select({ venueId: events.venueId })
    .from(events)
    .where(and(eq(events.id, eventId), eq(events.organizationId, organizationId)))
    .limit(1);
  if (!event) throw new Error("event not found");
  // Every live order (normally one), and entityIdForEvent picks — the ledger's own ordering
  // (rules.ts latestLiveOrder), never a second one here.
  const [orders, mapped] = await Promise.all([
    db()
      .select({ kind: billingDocuments.kind, status: billingDocuments.status, series: billingDocuments.series, number: billingDocuments.number, issuedAt: billingDocuments.issuedAt })
      .from(billingDocuments)
      .where(
        and(
          eq(billingDocuments.organizationId, organizationId),
          eq(billingDocuments.eventId, eventId),
          eq(billingDocuments.kind, "order"),
          ne(billingDocuments.status, "cancelled"),
          ne(billingDocuments.status, "superseded"),
        ),
      ),
    mappedEntityId(organizationId, event.venueId),
  ]);
  const docs = orders.map((o) => ({ kind: o.kind as DocumentKind, status: o.status as DocumentStatus, series: o.series, number: o.number, issuedAt: o.issuedAt.getTime() }));
  return letterheadOf(await issuerFor(organizationId, entityIdForEvent(docs, mapped)));
}

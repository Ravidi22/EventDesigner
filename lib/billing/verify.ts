// The billing documents against a real Postgres, on this machine:
//
//   DATABASE_URL=postgres://eve:eve@127.0.0.1:55432/eve_billing npm run db:verify:billing
//
// Walks the whole chain through the REAL actions — an event, an issued quote, the order (which
// confirms the event), a payment (a חשבונית מס/קבלה), an invoice on terms and its receipt, a credit
// note, a cancellation and its refusal — and asserts the two things `check:billing` cannot: that
// the counter hands out consecutive numbers under the row lock, and that the database trigger
// refuses an UPDATE to a frozen column (and, EVE-163, a venue mapped to another business's legal
// entity: the composite foreign key of 0043). And WHO may touch the money, with real crew, designer and
// owner users: the billing (EVE-162), then the rest of an event's money — the drawer's read, the
// series, the quote, the expenses and the margin, the supplier orders and the forecast — and the
// studio-wide settings (EVE-172).
//
// ⚠ IN A THROWAWAY ORGANISATION, created and deleted here. Every other verify script acts as
// SINGLE_ORG_ID, which is a real studio: a billing run there would consume real document numbers
// and then delete the documents, leaving a gap in the studio's books — the one thing the series
// must never have. So this script mints its own studio, and removes it (documents, then events,
// then the organisation — `billing_documents.event_id` is RESTRICT) whatever happens.
//
// Local databases only (lib/db/isolation/env.ts, imported FIRST: no mail, no bucket, no calendar):
// the database is the one DATABASE_URL names, and a host that is not this machine is refused. It
// used to read `.env.local`, which names a Neon database (PR #110 review). CI's isolation job runs it
// against the Postgres that job starts on localhost (npm run db:local, EVE-174).
import { refusal } from "@/lib/db/isolation/env";
import { BILLING_CLOSED } from "./billing-open";
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { actAsOrgForScript } from "@/lib/db/org";

const ORG = randomUUID();
actAsOrgForScript(ORG);

import { db } from "@/lib/db";
import { actAsUserForScript } from "@/lib/auth/session";
import { auditLog, billingDocuments, documentCounters, events, expenses, legalEntities, orders, organizations, studioSettings, suppliers, users, venueBillingEntities, venues } from "@/lib/db/schema";
import { saveEvent as saveEventAction } from "@/lib/events/actions";
const saveEvent = async (...a: Parameters<typeof saveEventAction>) => {
  const r = await saveEventAction(...a);
  if (!Array.isArray(r)) throw new Error(r.error);
  return r;
};
import { fetchIssuedQuote, fetchQuoteDraft, fetchQuoteMail, issueQuote, saveQuoteDraft } from "@/lib/quotes/actions";
import { DEFAULT_LAYOUT } from "@/lib/quotes/layout";
import { fetchEventMargin, fetchExpenses, fetchProcurement, fetchSuppliers, removeExpense, saveExpense, saveSupplier } from "@/lib/suppliers/actions";
import type { Expense, SupplierSummary } from "@/lib/suppliers/types";
import { fetchOrders, sendOrder, setOrderStatus } from "@/lib/orders/actions";
import { addSavedColour, fetchSavedColours, removeSavedColour } from "@/lib/colour/actions";
import {
  type EventBilling,
  cancelDocument,
  creditDocument,
  fetchCounters,
  fetchDocument,
  fetchEventBilling,
  fetchLedger,
  issueInvoice,
  issueOrder,
  issuePaymentRequest,
  markOriginal,
  markSent,
  recordPayment,
  setAllocationNumber,
  setCounterStart,
} from "./actions";
import { deleteLegalEntity, fetchEventIssuer, saveLegalEntity, setVenueEntity } from "./entity-actions";
import {
  deleteStageTemplate,
  fetchCheckpointOffsets,
  fetchMeetingFlow,
  fetchSettings,
  fetchSetupRules,
  fetchStageRules,
  fetchStageTemplates,
  resetCheckpointOffsets,
  resetMeetingFlow,
  saveCheckpointOffsets,
  saveDocStyle,
  saveMeetingFlow,
  saveSettings,
  saveSetupRules,
  saveStageRules,
  saveStageTemplate,
} from "@/lib/settings/actions";
import { defaultSchedule } from "./rules";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ok   ${label}`);
  else {
    failures++;
    console.error(`  FAIL ${label}${detail ? ` - ${detail}` : ""}`);
  }
}
const isError = (v: unknown): v is { error: string } => !!v && typeof v === "object" && "error" in v;

async function main() {
  const why = refusal(process.env.DATABASE_URL, process.env.CI === "true");
  if (why) {
    console.error(why);
    process.exit(2);
  }
  const database = db();
  await database.insert(organizations).values({ id: ORG, name: "בדיקת חיוב (זמני)" });
  await database.insert(studioSettings).values({ organizationId: ORG, businessName: "סטודיו בדיקה", businessNumber: "123456789", address: "רחוב הבדיקה 1", vatRate: "0.18", pricesIncludeVat: true });
  console.log(`org ${ORG} created`);

  try {
    const today = new Date().toISOString().slice(0, 10);
    const eventId = randomUUID();
    const [event] = await saveEvent({ id: eventId, clientName: "לקוח בדיקה", phone: "050-0000000", date: "2027-06-01", zoneIds: [], zonesLabel: "", guests: 100, step: 0, createdAt: Date.now() } as never).then((l) => l.filter((e) => e.id === eventId));
    check("event created", !!event);

    // The series may start anywhere while it is empty.
    const started = await setCounterStart("order", 1000);
    check("a series start can be typed while empty", !isError(started) && started.find((c) => c.series === "order")?.next === 1000);

    // Closed (./billing-open.ts), nothing is issued by any of the four, whoever asks and whatever is sent.
    process.env.NEXT_PUBLIC_BILLING_OPEN = "";
    const shut = [
      await issueOrder(eventId, { customer: { name: "x", address: "" }, lines: [], schedule: [] }),
      await recordPayment(eventId, { payment: { means: "transfer", amount: 100, date: today } }),
      await issueInvoice(eventId, { amount: 100 }),
      await issuePaymentRequest(eventId, { amount: 100, dueDate: today }),
    ];
    check("billing closed: the four that issue refuse, saying so", shut.every((o) => isError(o) && o.error === BILLING_CLOSED), JSON.stringify(shut));
    check("…and no document was made", (await fetchEventBilling(eventId)).documents.length === 0);
    process.env.NEXT_PUBLIC_BILLING_OPEN = "1";

    // No order before a quote.
    const early = await issueOrder(eventId, { customer: { name: "לקוח בדיקה", address: "" }, lines: [], schedule: [] });
    check("an order before a quote is refused", isError(early), JSON.stringify(early));

    // A fresh event has no draft: issued at "" (lib/quotes/actions.ts issueQuote).
    await issueQuote(eventId, { layout: { ...DEFAULT_LAYOUT, finalPrice: 11800 }, total: 11800, discount: 0 }, "");
    const line = { key: "design", label: "עיצוב החתונה לפי הצעת מחיר", quantity: 1, unit: "unit" as const, unitPrice: 11800, total: 11800 };
    const short = await issueOrder(eventId, { customer: { name: "לקוח בדיקה", address: "רחוב 2", number: "012345678" }, lines: [line], schedule: [{ id: "a", label: "מקדמה", amount: 100, dueDate: today }] });
    check("a schedule that does not add up is refused", isError(short) && short.error.includes("לוח התשלומים"), JSON.stringify(short));
    // 2026-11-30: an order names the client in full — no ת.ז, no order (lib/billing/rules.ts needsIdentity).
    const noId = await issueOrder(eventId, { customer: { name: "לקוח בדיקה", address: "רחוב 2" }, lines: [line], schedule: defaultSchedule(11800, "2027-06-01", today) });
    check("an order without the client's ת.ז is refused, saying so", isError(noId) && noId.error.includes("ת.ז"), JSON.stringify(noId));

    const order = await issueOrder(eventId, { customer: { name: "לקוח בדיקה", address: "רחוב 2", number: "012345678" }, lines: [line], schedule: defaultSchedule(11800, "2027-06-01", today) });
    if (isError(order)) throw new Error(order.error);
    check("the order takes the typed start number", order.number === 1000, String(order.number));
    check("the order's VAT is inside its gross", order.totals.gross === 11800 && order.totals.net === 10000 && order.totals.vat === 1800, JSON.stringify(order.totals));
    const [evRow] = await database.select({ confirmedAt: events.confirmedAt, billingName: events.billingName }).from(events).where(eq(events.id, eventId));
    check("the order confirms the event and keeps the client's legal name", !!evRow.confirmedAt && evRow.billingName === "לקוח בדיקה");

    // The trigger: a frozen column cannot move.
    let refused = false;
    try {
      await database.update(billingDocuments).set({ note: "edited" }).where(eq(billingDocuments.id, order.id));
    } catch (e) {
      // Drizzle wraps the driver's error ("Failed query: …") and keeps Postgres' own message in `cause`.
      refused = /frozen/.test(`${String(e)} ${String((e as { cause?: unknown }).cause ?? "")}`);
    }
    check("the database refuses an edit to a frozen column", refused);
    await database.update(billingDocuments).set({ sentTo: "בדיקה" }).where(eq(billingDocuments.id, order.id));
    check("…but lets the after-issue columns move", true);

    // A second order supersedes the first.
    const order2 = await issueOrder(eventId, { customer: order.customer, lines: [line], schedule: defaultSchedule(11800, "2027-06-01", today) });
    if (isError(order2)) throw new Error(order2.error);
    check("numbers are consecutive", order2.number === 1001 && order2.followsId === order.id);
    const afterSupersede = await fetchEventBilling(eventId);
    check("the first order is superseded and the second is live", afterSupersede.documents.find((d) => d.id === order.id)?.status === "superseded" && afterSupersede.ledger.order?.id === order2.id);

    // Money: a cash payment over the cap is refused; a transfer makes a tax invoice-receipt.
    const tooMuchCash = await recordPayment(eventId, { payment: { means: "cash", amount: 6000, date: today } });
    check("cash over the cap is refused", isError(tooMuchCash), JSON.stringify(tooMuchCash));
    const deposit = await recordPayment(eventId, { payment: { means: "transfer", amount: 5900, date: today, reference: "77", scheduleItemId: "deposit" } });
    if (isError(deposit)) throw new Error(deposit.error);
    check("a payment makes a חשבונית מס/קבלה", deposit.kind === "tax_invoice_receipt" && deposit.number === 1 && deposit.totals.vat === 900, JSON.stringify(deposit.totals));
    check("5,000 net needs no allocation number; 5,001 would", deposit.allocationStatus === "n/a");
    const mid = await fetchEventBilling(eventId);
    check("the ledger reads the deposit as paid and the balance as the rest", mid.ledger.paid === 5900 && mid.ledger.balance === 5900 && mid.ledger.installments[0].state === "paid", JSON.stringify(mid.ledger));

    // An invoice on terms, then its receipt.
    const invoice = await issueInvoice(eventId, { amount: 5900, label: "יתרה" });
    if (isError(invoice)) throw new Error(invoice.error);
    check("an invoice to be paid later", invoice.kind === "tax_invoice" && invoice.number === 1);
    const open = await fetchEventBilling(eventId);
    check("…is open until a receipt follows it", open.ledger.invoicedOpen === 5900);
    const receipt = await recordPayment(eventId, { payment: { means: "cheque", amount: 5900, date: today, chequeNumber: "4421", bank: "לאומי" }, againstInvoiceId: invoice.id });
    if (isError(receipt)) throw new Error(receipt.error);
    check("a payment on an invoice is a plain receipt that follows it", receipt.kind === "receipt" && receipt.followsId === invoice.id && receipt.totals.vat === 0);
    const settled = await fetchEventBilling(eventId);
    check("paid in full", settled.ledger.balance === 0 && settled.ledger.invoicedOpen === 0 && settled.ledger.installments.every((i) => i.state === "paid"), JSON.stringify(settled.ledger));

    // Cancelling: allowed while unsent, refused once the original is out; then a credit.
    const cancelled = await cancelDocument(invoice.id, "בדיקה");
    check("an unsent invoice of this month may be cancelled in place", !isError(cancelled) && cancelled.status === "cancelled");
    await markOriginal(deposit.id);
    const kept = await cancelDocument(deposit.id, "");
    check("…but not one whose original was produced", isError(kept), JSON.stringify(kept));
    const credit = await creditDocument(deposit.id, { amount: 1180, reason: "שינוי בהזמנה", refund: { means: "transfer", amount: 1180, date: today } });
    if (isError(credit)) throw new Error(credit.error);
    check("a credit note names the invoice and carries the refund", credit.kind === "credit" && credit.credit?.againstNumber === "1" && credit.totals.vat === 180);
    const tooMuch = await creditDocument(deposit.id, { amount: 5000, reason: "x" });
    check("a credit cannot exceed what is left", isError(tooMuch));
    const after = await fetchEventBilling(eventId);
    check("the refund comes off what was paid", after.ledger.paid === 5900 + 5900 - 1180, String(after.ledger.paid));

    const ledger = await fetchLedger(today.slice(0, 7));
    check("the month's ledger lists every live document and sums the VAT kinds", ledger.rows.length >= 6 && ledger.totals.vat === 900 - 180, JSON.stringify(ledger.totals));
    check("a document issued now freezes the business's own details as its issuer", deposit.issuer?.name === "סטודיו בדיקה" && deposit.issuer.entityId === undefined && deposit.series === "tax_invoice_receipt");

    // ── EVE-136: a venue billed under a legal entity ──────────────────────────────────────────────
    console.log("legal entity");
    const venueId = randomUUID();
    await database.insert(venues).values({ id: venueId, organizationId: ORG, name: "אולם הבדיקה", plan: { mmPerUnit: 1 } });
    const sameNumber = await saveLegalEntity(null, { name: "כפולה", vatStatus: "company", number: "123456789" });
    check("an entity with the business's own number is refused", isError(sameNumber), JSON.stringify(sameNumber));
    const made = await saveLegalEntity(null, { name: "אמרה - שותפות", vatStatus: "partnership", number: "55-1234567", address: "המושבה 3", bankDetails: "בנק השותפות" });
    if (isError(made)) throw new Error(made.error);
    const entity = made[0];
    check("the entity is saved with its number as digits", entity.number === "551234567" && entity.vatStatus === "partnership");
    await setVenueEntity(venueId, entity.id);

    const atVenue = randomUUID();
    await saveEvent({ id: atVenue, clientName: "לקוח באולם", phone: "050-0000001", date: "2027-07-01", venueId, zoneIds: [], zonesLabel: "", guests: 80, step: 0, createdAt: Date.now() } as never);
    check("the quote's issuer is the venue's entity", (await fetchEventIssuer(atVenue)).entityId === entity.id);
    const drawer = await fetchEventBilling(atVenue);
    check("the drawer says the documents go out under the entity", drawer.basis.issuer.name === entity.name && drawer.basis.vatStatus === "partnership");
    await issueQuote(atVenue, { layout: { ...DEFAULT_LAYOUT, finalPrice: 11800 }, total: 11800, discount: 0 }, "");
    const eOrder = await issueOrder(atVenue, { customer: { name: "לקוח באולם", address: "רחוב 4", number: "012345678" }, lines: [line], schedule: defaultSchedule(11800, "2027-07-01", today) });
    if (isError(eOrder)) throw new Error(eOrder.error);
    check("the order is the entity's: its own series, from 1, its name and number frozen on it", eOrder.series === `order@${entity.id}` && eOrder.number === 1 && eOrder.issuer?.name === entity.name && eOrder.issuer?.number === "551234567", JSON.stringify({ s: eOrder.series, n: eOrder.number, i: eOrder.issuer }));
    const ePay = await recordPayment(atVenue, { payment: { means: "transfer", amount: 1000, date: today } });
    if (isError(ePay)) throw new Error(ePay.error);
    check("the entity's receipts number on their own (the business's own series is already at 1)", ePay.series === `tax_invoice_receipt@${entity.id}` && ePay.number === 1, `${ePay.series} ${ePay.number}`);

    // The venue goes back to the business's own details: THIS event stays the entity's (its order is),
    // a new event at the venue does not.
    await setVenueEntity(venueId, null);
    const ePay2 = await recordPayment(atVenue, { payment: { means: "transfer", amount: 1000, date: today } });
    if (isError(ePay2)) throw new Error(ePay2.error);
    check("an event whose order is the entity's stays in the entity's books", ePay2.series === ePay.series && ePay2.number === 2 && ePay2.issuer?.entityId === entity.id);
    const later = randomUUID();
    await saveEvent({ id: later, clientName: "לקוח חדש", phone: "050-0000002", date: "2027-08-01", venueId, zoneIds: [], zonesLabel: "", guests: 50, step: 0, createdAt: Date.now() } as never);
    check("a new event at the venue goes under the business's own details again", (await fetchEventIssuer(later)).entityId === undefined);
    const credit2 = await creditDocument(ePay.id, { amount: 100, reason: "בדיקה" });
    if (isError(credit2)) throw new Error(credit2.error);
    check("a credit is issued by the invoice's own issuer", credit2.series === `credit@${entity.id}` && credit2.number === 1 && credit2.issuer?.entityId === entity.id);
    const request = await issuePaymentRequest(atVenue, { amount: 500, dueDate: "2027-06-01" });
    if (isError(request)) throw new Error(request.error);
    check("a payment request carries the ENTITY's bank", request.issuer?.bankDetails === "בנק השותפות");

    let issuerRefused = false;
    try {
      await database.update(billingDocuments).set({ issuer: { ...eOrder.issuer!, name: "אחר" } }).where(eq(billingDocuments.id, eOrder.id));
    } catch (e) {
      issuerRefused = /frozen/.test(`${String(e)} ${String((e as { cause?: unknown }).cause ?? "")}`);
    }
    check("the database refuses an edit to the frozen issuer", issuerRefused);

    const renumber = await saveLegalEntity(entity.id, { ...entity, number: "559999999" });
    check("a used entity's number cannot change", isError(renumber), JSON.stringify(renumber));
    const renamed = await saveLegalEntity(entity.id, { ...entity, name: "אמרה - שם חדש" });
    check("…its name can", !isError(renamed) && renamed[0].name === "אמרה - שם חדש");
    const reread = await fetchDocument(eOrder.id);
    check("an issued document still prints the name it was issued under", reread?.issuer.name === "אמרה - שותפות");
    const removed = await deleteLegalEntity(entity.id);
    check("a used entity cannot be deleted", isError(removed), JSON.stringify(removed));

    // ── EVE-163: the DATABASE keeps a venue's entity the business's own ──────────────────────────
    // `setVenueEntity` checks the entity is the caller's and `issuerFor` reads under the caller's
    // organisation; since 0043 the composite foreign key (organization_id, entity_id) →
    // legal_entities (organization_id, id) refuses, whatever code writes it, a row that maps a venue
    // to ANOTHER business's entity. Written straight to the table here, past the action's check.
    console.log("a venue's entity is the business's own, in the database (EVE-163)");
    const pgCode = (e: unknown): string => {
      const own = (e as { code?: unknown })?.code;
      const cause = (e as { cause?: { code?: unknown } })?.cause?.code;
      return typeof own === "string" ? own : typeof cause === "string" ? cause : String(e);
    };
    const OTHER = randomUUID();
    await database.insert(organizations).values({ id: OTHER, name: "בדיקת חיוב - עסק אחר (זמני)" });
    try {
      const [theirs] = await database.insert(legalEntities).values({ organizationId: OTHER, name: "ישות של עסק אחר", vatStatus: "company", number: "516666666" }).returning({ id: legalEntities.id });
      const venue3 = randomUUID();
      await database.insert(venues).values({ id: venue3, organizationId: ORG, name: "אולם שלישי", plan: { mmPerUnit: 1 } });
      const vbeOf = (venue: string) => and(eq(venueBillingEntities.organizationId, ORG), eq(venueBillingEntities.venueId, venue));
      let crossInsert = "inserted";
      try {
        await database.insert(venueBillingEntities).values({ organizationId: ORG, venueId: venue3, entityId: theirs.id });
      } catch (e) {
        crossInsert = pgCode(e);
      }
      check("a row mapping a venue to ANOTHER business's entity is refused by the database (foreign key, 23503)", crossInsert === "23503", crossInsert);
      // An upsert, so that without the key (the row above went in) this still reports, not crashes.
      await database
        .insert(venueBillingEntities)
        .values({ organizationId: ORG, venueId: venue3, entityId: entity.id })
        .onConflictDoUpdate({ target: [venueBillingEntities.organizationId, venueBillingEntities.venueId], set: { entityId: entity.id } });
      const [mapped] = await database.select({ entityId: venueBillingEntities.entityId }).from(venueBillingEntities).where(vbeOf(venue3));
      check("…while one mapping it to the business's OWN entity is stored", mapped?.entityId === entity.id, JSON.stringify(mapped));
      let crossUpdate = "updated";
      try {
        await database.update(venueBillingEntities).set({ entityId: theirs.id }).where(vbeOf(venue3));
      } catch (e) {
        crossUpdate = pgCode(e);
      }
      const [still] = await database.select({ entityId: venueBillingEntities.entityId }).from(venueBillingEntities).where(vbeOf(venue3));
      check("…and an UPDATE moving that row onto another business's entity is refused too", crossUpdate === "23503" && still?.entityId === entity.id, `${crossUpdate} ${JSON.stringify(still)}`);
      // ON DELETE CASCADE kept, as 0041 had it: a deleted entity takes its venue rows with it.
      const spare = await saveLegalEntity(null, { name: "ישות זמנית", vatStatus: "company", number: "517777777" });
      if (isError(spare)) throw new Error(spare.error);
      const spareId = spare.find((e) => e.number === "517777777")!.id;
      await setVenueEntity(venue3, spareId);
      await database.delete(legalEntities).where(and(eq(legalEntities.organizationId, ORG), eq(legalEntities.id, spareId)));
      const gone = await database.select({ entityId: venueBillingEntities.entityId }).from(venueBillingEntities).where(vbeOf(venue3));
      check("…and deleting an entity still deletes the venue rows that name it (ON DELETE CASCADE)", gone.length === 0, JSON.stringify(gone));
    } finally {
      await database.delete(legalEntities).where(eq(legalEntities.organizationId, OTHER));
      await database.delete(organizations).where(eq(organizations.id, OTHER));
    }

    // ── The races (PR #99 review) ─────────────────────────────────────────────────────────────────
    // An issue under an entity holds the entity's row FOR SHARE from before its number until it
    // commits; a renumber or a delete locks the row FOR UPDATE and asks "used?" only under that lock.
    // Each side is played here by hand, in a transaction held open while the real action runs.
    // The held side waits until the action's backend is QUEUED behind its lock (pg_blocking_pids, read
    // on another connection of the pool), never a fixed sleep a slow CI runner could outrun: had the
    // action not reached the lock yet, the race would not be played and the check would pass blind.
    const queuedBehind = async (holder: number, other: Promise<unknown>) => {
      let settled = false;
      void other.then(() => (settled = true));
      for (const until = Date.now() + 20_000; Date.now() < until && !settled; ) {
        const waiting = await database.execute(sql`select pid from pg_stat_activity where ${holder} = any(pg_blocking_pids(pid))`);
        if (waiting.length > 0) return;
        await new Promise((r) => setTimeout(r, 20));
      }
      if (!settled) throw new Error(`nothing queued behind backend ${holder} in 20 s`);
      // What the action answered, readable (PR #110 re-review): an Error by its message, anything else
      // as JSON — String() of a returned document printed "[object Object]".
      const answered = await other;
      throw new Error(`the action finished without waiting on backend ${holder}'s lock: ${answered instanceof Error ? answered.message : JSON.stringify(answered)}`);
    };
    const backendOf = async (tx: Parameters<Parameters<typeof database.transaction>[0]>[0]) =>
      Number((await tx.execute<{ pid: number }>(sql`select pg_backend_pid() as pid`))[0].pid);
    const two = await saveLegalEntity(null, { name: "ישות לשינוי מספר", vatStatus: "company", number: "512222222" });
    if (isError(two)) throw new Error(two.error);
    const three = await saveLegalEntity(null, { name: "ישות למחיקה", vatStatus: "company", number: "513333333" });
    if (isError(three)) throw new Error(three.error);
    const renumbered = three.find((e) => e.number === "512222222")!;
    const doomed = three.find((e) => e.number === "513333333")!;

    // 1. A renumber of a still-unused entity commits while an issue under it is in flight: the issue
    //    resolved the old number before its transaction, so it must refuse rather than freeze it.
    const venue2 = randomUUID();
    await database.insert(venues).values({ id: venue2, organizationId: ORG, name: "אולם שני", plan: { mmPerUnit: 1 } });
    await setVenueEntity(venue2, renumbered.id);
    const atVenue2 = randomUUID();
    await saveEvent({ id: atVenue2, clientName: "לקוח באולם השני", phone: "050-0000003", date: "2027-09-01", venueId: venue2, zoneIds: [], zonesLabel: "", guests: 60, step: 0, createdAt: Date.now() } as never);
    let issuing: Promise<unknown> | undefined;
    await database.transaction(async (tx) => {
      await tx.select({ id: legalEntities.id }).from(legalEntities).where(eq(legalEntities.id, renumbered.id)).for("update");
      issuing = issuePaymentRequest(atVenue2, { amount: 100, dueDate: "2027-08-01" }).catch((e: unknown) => e);
      await queuedBehind(await backendOf(tx), issuing); // the issue has read the entity and now waits on its row
      await tx.update(legalEntities).set({ number: "514444444" }).where(eq(legalEntities.id, renumbered.id));
    });
    const midway = await issuing;
    const underIt = await database.select({ id: billingDocuments.id }).from(billingDocuments).where(eq(billingDocuments.series, `payment_request@${renumbered.id}`));
    check("an issue whose entity was renumbered mid-way refuses, and numbers nothing", midway instanceof Error && underIt.length === 0, midway instanceof Error ? midway.message : JSON.stringify(midway));

    // 2. A delete runs while a document is being numbered under the entity: it waits for the issue,
    //    then sees the document and refuses — the entity keeps its books.
    let deleting: Promise<unknown> | undefined;
    await database.transaction(async (tx) => {
      await tx.select({ id: legalEntities.id }).from(legalEntities).where(eq(legalEntities.id, doomed.id)).for("share");
      deleting = deleteLegalEntity(doomed.id).catch((e: unknown) => e);
      await queuedBehind(await backendOf(tx), deleting); // the delete now waits on the row
      // The issue's own insert, copied off a real row into the doomed entity's series.
      await tx.execute(
        sql`insert into billing_documents select (jsonb_populate_record(null::billing_documents, to_jsonb(b) || jsonb_build_object('id', gen_random_uuid(), 'kind', 'receipt', 'series', ${`receipt@${doomed.id}`}::text, 'number', 1))).* from billing_documents b where b.id = ${ePay.id}`,
      );
    });
    const raced = await deleting;
    const stillThere = await database.select({ id: legalEntities.id }).from(legalEntities).where(eq(legalEntities.id, doomed.id));
    check("a delete racing an issue under the entity waits for it, then refuses", isError(raced) && stillThere.length === 1, raced instanceof Error ? raced.message : JSON.stringify(raced));

    const counters = await fetchCounters();
    check("the counters list the entity's series beside the business's", counters.some((c) => c.entityId === entity.id && c.kind === "order" && c.used && c.next === 2) && counters.some((c) => !c.entityId && c.kind === "order" && c.next === 1002));
    const typedStart = await setCounterStart(`receipt@${entity.id}`, 300);
    check("an entity's empty series may start anywhere", !isError(typedStart) && typedStart.find((c) => c.series === `receipt@${entity.id}`)?.next === 300);
    let foreign = false;
    try {
      await setCounterStart(`receipt@${randomUUID()}`, 5);
    } catch {
      foreign = true;
    }
    check("a series of an entity that is not this business's is refused", foreign);
    const startAudited = await database
      .select({ id: auditLog.id })
      .from(auditLog)
      .where(and(eq(auditLog.organizationId, ORG), eq(auditLog.action, "billing.entity_changed"), eq(auditLog.targetId, entity.id)));
    check("an entity series' start is audited with the entity's other writes", startAudited.length >= 3, String(startAudited.length));
    const ownerDrawer = await fetchEventBilling(atVenue);
    check("the owner's drawer carries the entity's bank, for the payment request dialog", ownerDrawer.basis.bankDetails === "בנק השותפות");

    // ── Who may read an entity's bank account and write its books (PR #99 review) ──────────────────
    // Crew never sees the money (ROLE_CAPABILITIES): the quote and the crew sheets read the issuer as
    // a LETTERHEAD, with no bank account, and an entity's series is the owner's to start.
    console.log("roles");
    const crewId = randomUUID();
    const designerId = randomUUID();
    for (const [uid, role] of [[crewId, "crew"], [designerId, "designer"]] as const) {
      await database.insert(users).values({ id: uid, email: `billing-verify-${uid}@example.test`, name: "בדיקת חיוב", kind: "studio", organizationId: ORG, role, state: "active", emailVerified: true });
    }
    const refusedAs = async (userId: string, work: () => Promise<unknown>): Promise<boolean> => {
      actAsUserForScript(userId);
      try {
        const out = await work();
        return isError(out);
      } catch {
        return true;
      } finally {
        actAsUserForScript(null);
      }
    };
    // People from here: a script business would otherwise answer for them (currentActor).
    actAsOrgForScript("");
    try {
      actAsUserForScript(crewId);
      const crewIssuer = await fetchEventIssuer(atVenue);
      check("crew reads the event's issuer as a letterhead - the entity's name and number…", crewIssuer.entityId === entity.id && crewIssuer.number === "551234567");
      check("…and never its bank account", !("bankDetails" in crewIssuer) && !JSON.stringify(crewIssuer).includes("בנק השותפות"), JSON.stringify(crewIssuer));
      const crewDrawer = await fetchEventBilling(atVenue).catch((e: unknown) => e);
      // Since EVE-172 the read refuses crew outright (it used to answer with every bank stripped).
      check(
        "the drawer's read hands crew no bank account either - it refuses crew (EVE-172)",
        crewDrawer instanceof Error && crewDrawer.message === "not allowed: this role does not handle the money" && !JSON.stringify(crewDrawer).includes("בנק השותפות"),
        crewDrawer instanceof Error ? crewDrawer.message : JSON.stringify(crewDrawer),
      );
      actAsUserForScript(null);
      check("crew is refused a document's page data (the page redirects crew)", await refusedAs(crewId, () => fetchDocument(request.id)));
      // receipt@entity is still empty (the owner typed 300 above), so only the role can refuse these.
      check("crew cannot set where an entity's series starts", await refusedAs(crewId, () => setCounterStart(`receipt@${entity.id}`, 50)));
      check("crew cannot set where the business's own series starts", await refusedAs(crewId, () => setCounterStart("payment_request", 50)));
      check("a designer cannot set where an entity's series starts - the owner's", await refusedAs(designerId, () => setCounterStart(`receipt@${entity.id}`, 50)));
      actAsUserForScript(designerId);
      const designerIssuer = await fetchEventIssuer(atVenue);
      check("the quote's issuer read carries no bank account for anyone - no screen that reads it prints one", !("bankDetails" in designerIssuer));
      const designerDrawer = await fetchEventBilling(atVenue);
      check("a designer's drawer still has the entity's bank (designers see the money)", designerDrawer.basis.bankDetails === "בנק השותפות");
    } finally {
      actAsUserForScript(null);
      actAsOrgForScript(ORG);
    }
    const after2 = await fetchCounters();
    const entityStart = after2.find((c) => c.series === `receipt@${entity.id}`);
    const ownStart = after2.find((c) => c.series === "payment_request");
    check("…and the refused starts moved nothing", entityStart?.next === 300 && ownStart?.next === 1, JSON.stringify({ entityStart, ownStart }));

    // ── Crew never touches the money; the business settings are the owner's (EVE-162) ─────────────
    // Every export of a "use server" module is a public POST endpoint: a verb the UI does not offer
    // crew is refused only if the action refuses it. Each write crew is refused here, a designer then
    // makes and it WORKS (designers keep every billing write), so the refusal is the role's and never
    // a bad input's. The settings row is the owner's alone (Ravid, 2026-12-25): a designer is refused
    // it too, and a signed-in owner is not.
    console.log("money (EVE-162)");
    const ownerId = randomUUID();
    await database.insert(users).values({ id: ownerId, email: `billing-verify-${ownerId}@example.test`, name: "בדיקת חיוב", kind: "studio", organizationId: ORG, role: "owner", state: "active", emailVerified: true });
    await database.update(studioSettings).set({ bankDetails: "בנק העסק 12-345" }).where(eq(studioSettings.organizationId, ORG));
    // An unsent invoice of this month, no original, no allocation number: every after-issue verb —
    // credit, cancel, original, sent, allocation — would go through on it.
    const spare = await issueInvoice(eventId, { amount: 100, label: "בדיקת הרשאות" });
    if (isError(spare)) throw new Error(spare.error);
    const documentCount = async () => (await database.select({ id: billingDocuments.id }).from(billingDocuments).where(eq(billingDocuments.organizationId, ORG))).length;
    const docsBefore = await documentCount();
    const settingsBefore = await fetchSettings();
    /** Refused BY A THROW — an authorization failure is not a correction a person can make, so it is
     *  never an `{ error }` (which would also pass for, say, a cancel refused by the calendar) — and
     *  by one of the role guards' OWN throws (PR #110 review; the studio-wide settings' since EVE-172):
     *  a bad id, a closed business or a
     *  broken query throws too, and must not keep these checks green. */
    const ROLE_REFUSED =
      /^(not allowed: this role does not handle the money|not allowed: this role does not change the studio's settings|only the owner changes the business settings|only the owner sets where a document series starts)$/;
    const throwsAs = async (userId: string, work: () => Promise<unknown>): Promise<boolean> => {
      actAsUserForScript(userId);
      try {
        await work();
        return false;
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        if (ROLE_REFUSED.test(message)) return true;
        console.error(`       threw, but not the role's refusal: ${message}`);
        return false;
      } finally {
        actAsUserForScript(null);
      }
    };
    /** The call's answer as this person, or the Error it threw. */
    const as = async (userId: string, work: () => Promise<unknown>): Promise<unknown> => {
      actAsUserForScript(userId);
      try {
        return await work();
      } catch (e) {
        return e instanceof Error ? e : new Error(String(e));
      } finally {
        actAsUserForScript(null);
      }
    };
    const worked = (out: unknown) => !!out && typeof out === "object" && !(out instanceof Error) && !isError(out);
    const said = (out: unknown) => (out instanceof Error ? out.message : JSON.stringify(out));
    const orderAgain = { customer: order.customer, lines: [line], schedule: defaultSchedule(11800, "2027-06-01", today) };
    const crewWrites: [string, () => Promise<unknown>][] = [
      ["issueOrder", () => issueOrder(eventId, orderAgain)],
      ["recordPayment", () => recordPayment(eventId, { payment: { means: "transfer", amount: 100, date: today } })],
      ["issueInvoice", () => issueInvoice(eventId, { amount: 100 })],
      ["issuePaymentRequest", () => issuePaymentRequest(eventId, { amount: 100, dueDate: "2027-05-01" })],
      ["creditDocument", () => creditDocument(spare.id, { amount: 10, reason: "בדיקה" })],
      ["cancelDocument", () => cancelDocument(spare.id, "בדיקה")],
      ["markOriginal", () => markOriginal(spare.id)],
      ["markSent", () => markSent(spare.id, "לקוח בדיקה")],
      ["setAllocationNumber", () => setAllocationNumber(spare.id, "123456789")],
    ];
    actAsOrgForScript("");
    try {
      // Where a series starts is the owner's, the business's own as well as an entity's (Ravid,
      // 2026-12-25). payment_request is still empty here, so only the role can refuse it.
      check("a designer is refused setting where the business's own series starts, by a throw - the owner's", await throwsAs(designerId, () => setCounterStart("payment_request", 50)));
      const ownerStart = await as(ownerId, () => setCounterStart("payment_request", 40));
      check(
        "a signed-in owner still sets where the business's own series starts",
        Array.isArray(ownerStart) && ownerStart.find((c: { series: string }) => c.series === "payment_request")?.next === 40,
        said(ownerStart),
      );
      // …and leaves a row in the audit log, like an entity series' start (PR #110 review).
      const ownStartAudited = await database
        .select({ kind: auditLog.targetKind, summary: auditLog.summary })
        .from(auditLog)
        .where(and(eq(auditLog.organizationId, ORG), eq(auditLog.action, "billing.entity_changed"), eq(auditLog.targetId, ORG), eq(auditLog.actorUserId, ownerId)));
      check(
        "…and the business's own series' start is audited, named to the owner who set it",
        ownStartAudited.length === 1 && ownStartAudited[0].kind === "organization" && ownStartAudited[0].summary.includes("המספור מתחיל מ־40"),
        JSON.stringify(ownStartAudited),
      );
      // Two starts of the business's own series went through (the script's "order" at 1000, the
      // owner's here); the refused ones left no row.
      const ownStarts = await database
        .select({ id: auditLog.id })
        .from(auditLog)
        .where(and(eq(auditLog.organizationId, ORG), eq(auditLog.action, "billing.entity_changed"), eq(auditLog.targetId, ORG)));
      check("…and a refused start leaves no row", ownStarts.length === 2, String(ownStarts.length));

      for (const [name, work] of crewWrites) check(`crew is refused ${name}, by a throw`, await throwsAs(crewId, work));
      const [spareAfter] = await database.select().from(billingDocuments).where(eq(billingDocuments.id, spare.id));
      check(
        "…and crew's refused writes numbered nothing and moved nothing",
        (await documentCount()) === docsBefore && spareAfter.status === "issued" && !spareAfter.originalAt && !spareAfter.sentAt && !spareAfter.allocationNumber,
        JSON.stringify({ docs: await documentCount(), docsBefore, status: spareAfter.status, original: spareAfter.originalAt, sent: spareAfter.sentAt, allocation: spareAfter.allocationNumber }),
      );
      const ownerView = await as(ownerId, () => fetchEventBilling(eventId));
      const stillLive = worked(ownerView) ? (ownerView as Awaited<ReturnType<typeof fetchEventBilling>>).ledger.order?.id : undefined;
      check("…the event's live order is still the owner's", stillLive === order2.id, String(stillLive));

      // A designer keeps every one of them — the same calls, in an order the rules allow.
      const dOrder = await as(designerId, () => issueOrder(eventId, orderAgain));
      check("a designer still issues an order", worked(dOrder) && (dOrder as { kind?: string }).kind === "order", said(dOrder));
      const dPay = await as(designerId, () => recordPayment(eventId, { payment: { means: "transfer", amount: 100, date: today } }));
      check("a designer still records a payment", worked(dPay), said(dPay));
      const dInvoice = await as(designerId, () => issueInvoice(eventId, { amount: 100 }));
      check("a designer still issues an invoice", worked(dInvoice), said(dInvoice));
      const dRequest = await as(designerId, () => issuePaymentRequest(eventId, { amount: 100, dueDate: "2027-05-01" }));
      check("a designer still issues a payment request", worked(dRequest), said(dRequest));
      const dCredit = await as(designerId, () => creditDocument(spare.id, { amount: 10, reason: "בדיקה" }));
      check("a designer still credits an invoice", worked(dCredit), said(dCredit));
      const dCancel = worked(dRequest) ? await as(designerId, () => cancelDocument((dRequest as { id: string }).id, "בדיקה")) : dRequest;
      check("a designer still cancels a document", worked(dCancel) && (dCancel as { status?: string }).status === "cancelled", said(dCancel));
      const dAllocation = await as(designerId, () => setAllocationNumber(spare.id, "123456789"));
      check("a designer still types an allocation number", worked(dAllocation) && (dAllocation as { allocationNumber?: string }).allocationNumber === "123456789", said(dAllocation));
      const dOriginal = worked(dInvoice) ? await as(designerId, () => markOriginal((dInvoice as { id: string }).id)) : dInvoice;
      check("a designer still marks an original", worked(dOriginal) && !!(dOriginal as { originalAt?: number }).originalAt, said(dOriginal));
      const dSent = worked(dInvoice) ? await as(designerId, () => markSent((dInvoice as { id: string }).id, "לקוח בדיקה")) : dInvoice;
      check("a designer still marks a document sent", worked(dSent) && !!(dSent as { sentAt?: number }).sentAt, said(dSent));

      // The settings row: the bank only to a role that sees the money; the write only to the owner.
      const crewSettings = await as(crewId, () => fetchSettings());
      check(
        "crew reads the letterhead from the settings, never the bank account",
        worked(crewSettings) && (crewSettings as { bankDetails: string }).bankDetails === "" && (crewSettings as { businessName: string }).businessName === "סטודיו בדיקה",
        said(crewSettings),
      );
      const designerSettings = await as(designerId, () => fetchSettings());
      check("a designer still reads the bank account (designers see the money)", (designerSettings as { bankDetails?: string }).bankDetails === "בנק העסק 12-345", said(designerSettings));
      const ownerSettings = await as(ownerId, () => fetchSettings());
      check("the owner reads the bank account", (ownerSettings as { bankDetails?: string }).bankDetails === "בנק העסק 12-345", said(ownerSettings));
      check("crew is refused saving the business settings, by a throw", await throwsAs(crewId, () => saveSettings({ ...settingsBefore, businessName: "צוות היה כאן", bankDetails: "בנק של הצוות", vatRate: 0, vatStatus: "exempt" })));
      check("a designer is refused saving the business settings, by a throw - they are the owner's", await throwsAs(designerId, () => saveSettings({ ...settingsBefore, businessName: "מעצב היה כאן", bankDetails: "בנק של המעצב" })));
      const untouched = await as(ownerId, () => fetchSettings());
      check(
        "…and the refused saves moved nothing",
        (untouched as { businessName?: string }).businessName === "סטודיו בדיקה" && (untouched as { bankDetails?: string }).bankDetails === "בנק העסק 12-345" && (untouched as { vatRate?: number }).vatRate === 0.18 && (untouched as { vatStatus?: string }).vatStatus === settingsBefore.vatStatus,
        said(untouched),
      );
      const ownerSave = await as(ownerId, () => saveSettings({ ...settingsBefore, phone: "03-1234567" }));
      check("a signed-in owner still saves the business settings", worked(ownerSave) && (ownerSave as { phone?: string }).phone === "03-1234567" && (ownerSave as { bankDetails?: string }).bankDetails === "בנק העסק 12-345", said(ownerSave));
    } finally {
      actAsUserForScript(null);
      actAsOrgForScript(ORG);
    }

    // ── The rest of the money, and the studio-wide settings (EVE-172) ─────────────────────────────
    // Crew sees no money for an event (Ravid, 2026-12-25): the drawer's billing read, the series, the
    // quote's draft and issue, the expenses and the margin, the supplier orders and the forecast's
    // costs are refused to crew by a THROW (the money guard's own message), and each one WORKS for a
    // designer and for the owner, so the refusal is the role's and never a bad input's. The
    // studio-wide settings (the documents' look, the meeting's stages, the checkpoints, the setup and
    // stage rules, the stage templates, the saved colours) are changed by the owner AND designers;
    // crew is refused each write by a throw, and still READS every one of them.
    console.log("the rest of the money and the studio-wide settings (EVE-172)");
    const ids = { crew: crewId, designer: designerId, owner: ownerId } as const;
    type Who = keyof typeof ids;
    const supplierId = randomUUID();
    await saveSupplier({ id: supplierId, name: "ספק בדיקה" });
    const expenseOf = (id: string, amount: number): Expense => ({ id, supplierId, eventId, description: "בדיקת הרשאות", amount, spentAt: today, paid: false });
    // removeExpense's target per person: crew's must still be there after its refused call.
    const spareExpense: Record<Who, string> = { crew: randomUUID(), designer: randomUUID(), owner: randomUUID() };
    for (const id of Object.values(spareExpense)) await saveExpense(expenseOf(id, 500));
    const orderLine = { variantId: randomUUID(), description: "פרחים לבדיקה", quantity: 2, unitLabel: "יח׳", unitCost: 40 };
    const window = { supplierId, windowFrom: "2027-05-30", windowTo: "2027-06-01" };
    const [placed] = await sendOrder({ ...window, lines: [orderLine] });
    // A stage template and a saved colour per person to remove, and a studio that has said something
    // in every setting, so a refused write would show.
    const templateOf = (id: string) => ({ id, name: `תבנית ${id}`, stage: { outline: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }], decks: [], front: 0 } }) as never;
    const spareTemplate: Record<Who, string> = { crew: "eve172-kept", designer: "eve172-designer", owner: "eve172-owner" };
    for (const id of Object.values(spareTemplate)) await saveStageTemplate(templateOf(id));
    const spareColour: Record<Who, string> = { crew: "#123456", designer: "#22aa22", owner: "#33bb33" };
    for (const hex of Object.values(spareColour)) await addSavedColour({ hex });
    await saveStageRules({ railingAboveMm: 1111, stairRiserMm: null, stairTreadMm: null });
    await saveCheckpointOffsets({ zones: 33 });
    await saveSetupRules({ quoteWaitDays: 9 });
    await saveMeetingFlow((await fetchMeetingFlow()).filter((s) => s !== "gallery"));
    const studioWide = async () =>
      JSON.stringify([(await fetchSettings()).docStyle, await fetchMeetingFlow(), await fetchCheckpointOffsets(), await fetchSetupRules(), await fetchStageRules(), await fetchStageTemplates(), await fetchSavedColours()]);
    const settingsSnapshot = await studioWide();
    // What crew's refused calls would have read or moved: the drawer's ledger, the draft's revision
    // (read as the owner, so crew's draft save and issue would have gone through but for the guard).
    const quoteBefore = await fetchIssuedQuote(eventId);
    const draftBefore = await fetchQuoteDraft(eventId);
    const crewRevision = draftBefore?.revision ?? "";
    const crewLayout = { ...(draftBefore?.layout ?? DEFAULT_LAYOUT), paletteNote: "הצוות היה כאן" };
    const ordersBefore = (await database.select({ id: orders.id }).from(orders).where(eq(orders.organizationId, ORG))).length;

    const isList = (o: unknown): o is unknown[] => Array.isArray(o);
    const hasId = (o: unknown, id: string) => isList(o) && o.some((x) => (x as { id?: string }).id === id);
    /** [name, the call as this person, what a working answer looks like]. Crew's call is made with the
     *  inputs that would go through for anyone else (crew's own targets, the revision as it stands). */
    const moneyCalls: [string, (who: Who) => Promise<unknown>, (out: unknown, who: Who) => boolean][] = [
      ["fetchEventBilling", () => fetchEventBilling(eventId), (o) => isList((o as EventBilling).documents) && (o as EventBilling).documents.length > 0],
      ["fetchCounters", () => fetchCounters(), (o) => isList(o) && o.length > 0],
      ["fetchIssuedQuote", () => fetchIssuedQuote(eventId), (o) => typeof (o as { total?: unknown }).total === "number"],
      ["fetchQuoteDraft", () => fetchQuoteDraft(eventId), (o) => typeof (o as { revision?: unknown }).revision === "string"],
      ["fetchQuoteMail", () => fetchQuoteMail(eventId), (o) => typeof (o as { enabled?: unknown }).enabled === "boolean"],
      [
        "saveQuoteDraft",
        async (who) => {
          if (who === "crew") return saveQuoteDraft(eventId, crewLayout, crewRevision);
          const d = await fetchQuoteDraft(eventId);
          return saveQuoteDraft(eventId, { ...(d?.layout ?? DEFAULT_LAYOUT), paletteNote: who }, d?.revision ?? "");
        },
        (o, who) => !(o as { conflict?: boolean }).conflict && (o as { layout?: { paletteNote?: string } }).layout?.paletteNote === who,
      ],
      [
        "issueQuote",
        async (who) => {
          if (who === "crew") return issueQuote(eventId, { layout: crewLayout, total: 1, discount: 0 }, crewRevision);
          const d = await fetchQuoteDraft(eventId);
          return issueQuote(eventId, { layout: d?.layout ?? DEFAULT_LAYOUT, total: who === "owner" ? 11800 : 11700, discount: 0 }, d?.revision ?? "");
        },
        (o, who) => (o as { issued?: { total?: number } }).issued?.total === (who === "owner" ? 11800 : 11700),
      ],
      ["fetchExpenses", () => fetchExpenses(), (o) => hasId(o, spareExpense.crew)],
      ["saveExpense", () => saveExpense(expenseOf(spareExpense.crew, 501)), (o) => hasId(o, spareExpense.crew)],
      ["removeExpense", (who) => removeExpense(spareExpense[who]), (o, who) => isList(o) && !hasId(o, spareExpense[who])],
      ["fetchEventMargin", () => fetchEventMargin(eventId), (o) => typeof (o as { spent?: unknown }).spent === "number"],
      ["fetchOrders", () => fetchOrders(), (o) => hasId(o, placed.id)],
      ["sendOrder", () => sendOrder({ ...window, lines: [orderLine] }), (o) => isList(o) && o.length > 0],
      ["setOrderStatus", (who) => setOrderStatus(placed.id, who === "owner" ? "delivered" : "confirmed"), (o, who) => isList(o) && (o.find((x) => (x as { id: string }).id === placed.id) as { status?: string })?.status === (who === "owner" ? "delivered" : "confirmed")],
      ["fetchProcurement", () => fetchProcurement(today, "2027-12-31"), (o) => !!o && typeof o === "object" && "coverage" in o],
    ];
    const settingsCalls: [string, (who: Who) => Promise<unknown>, (out: unknown, who: Who) => boolean][] = [
      ["saveDocStyle", () => saveDocStyle({ overrides: { footer: "contact" } }), (o) => !!o && typeof o === "object"],
      ["saveMeetingFlow", () => saveMeetingFlow(["details", "quote"]), (o) => isList(o) && o.join() === "details,quote"],
      ["resetMeetingFlow", () => resetMeetingFlow(), (o) => isList(o) && o.length > 2],
      ["saveCheckpointOffsets", () => saveCheckpointOffsets({ zones: 1 }), (o) => (o as { zones?: number }).zones === 1],
      ["resetCheckpointOffsets", () => resetCheckpointOffsets(), (o) => !!o && typeof o === "object"],
      ["saveSetupRules", () => saveSetupRules({ quoteWaitDays: 2 }), (o) => (o as { quoteWaitDays?: number }).quoteWaitDays === 2],
      ["saveStageRules", () => saveStageRules({ railingAboveMm: 500, stairRiserMm: null, stairTreadMm: null }), (o) => (o as { railingAboveMm?: number }).railingAboveMm === 500],
      ["saveStageTemplate", (who) => saveStageTemplate(templateOf(`eve172-new-${who}`)), (o, who) => hasId(o, `eve172-new-${who}`)],
      ["deleteStageTemplate", (who) => deleteStageTemplate(spareTemplate[who]), (o, who) => isList(o) && !hasId(o, spareTemplate[who])],
      ["addSavedColour", (who) => addSavedColour({ hex: who === "crew" ? "#999999" : who === "owner" ? "#aa0002" : "#aa0001" }), (o, who) => isList(o) && o.some((c) => (c as { hex: string }).hex === (who === "owner" ? "#aa0002" : "#aa0001"))],
      ["removeSavedColour", (who) => removeSavedColour(spareColour[who]), (o, who) => isList(o) && !o.some((c) => (c as { hex: string }).hex === spareColour[who])],
    ];

    actAsOrgForScript("");
    try {
      for (const [name, call] of moneyCalls) check(`crew is refused ${name}, by a throw`, await throwsAs(crewId, () => call("crew")));
      for (const [name, call] of settingsCalls) check(`crew is refused ${name}, by a throw`, await throwsAs(crewId, () => call("crew")));
      actAsUserForScript(ownerId);
      const quoteAfter = await fetchIssuedQuote(eventId);
      const draftAfter = await fetchQuoteDraft(eventId);
      const expensesAfter = await fetchExpenses();
      const placedAfter = (await fetchOrders()).find((o) => o.id === placed.id);
      const studioWideAfter = await studioWide();
      actAsUserForScript(null);
      const ordersAfter = (await database.select({ id: orders.id }).from(orders).where(eq(orders.organizationId, ORG))).length;
      check(
        "…and crew's refused money calls issued, saved, removed and sent nothing",
        JSON.stringify(quoteAfter) === JSON.stringify(quoteBefore) &&
          draftAfter?.revision === crewRevision &&
          expensesAfter.find((e) => e.id === spareExpense.crew)?.amount === 500 &&
          placedAfter?.status === "sent" &&
          ordersAfter === ordersBefore,
        JSON.stringify({ quote: [quoteBefore?.total, quoteAfter?.total], revision: [crewRevision, draftAfter?.revision], expense: expensesAfter.find((e) => e.id === spareExpense.crew)?.amount, order: placedAfter?.status, orders: [ordersBefore, ordersAfter] }),
      );
      check("…and crew's refused settings writes moved none of the studio-wide settings", studioWideAfter === settingsSnapshot, `${settingsSnapshot} -> ${studioWideAfter}`);

      // Crew still READS every studio-wide setting a screen needs (the studio draws the railing, the
      // runway counts the checkpoints, the sheets wear the documents' look, the picker the swatches).
      const reads: [string, () => Promise<unknown>][] = [
        ["fetchMeetingFlow", () => fetchMeetingFlow()],
        ["fetchCheckpointOffsets", () => fetchCheckpointOffsets()],
        ["fetchSetupRules", () => fetchSetupRules()],
        ["fetchStageRules", () => fetchStageRules()],
        ["fetchStageTemplates", () => fetchStageTemplates()],
        ["fetchSavedColours", () => fetchSavedColours()],
      ];
      for (const [name, read] of reads) {
        const out = await as(crewId, read);
        check(`crew still reads ${name}`, !(out instanceof Error) && out !== null && out !== undefined, said(out));
      }
      // The suppliers' list stays readable to crew (the catalog's sheet names a product's supplier),
      // without what was paid to them.
      const crewSuppliers = await as(crewId, () => fetchSuppliers());
      const crewSupplier = isList(crewSuppliers) ? (crewSuppliers as SupplierSummary[]).find((s) => s.id === supplierId) : undefined;
      check("crew reads the suppliers' names, never what was spent with them", !!crewSupplier && crewSupplier.spent === 0 && crewSupplier.outstanding === 0, said(crewSuppliers));
      const designerSuppliers = await as(designerId, () => fetchSuppliers());
      const designerSupplier = isList(designerSuppliers) ? (designerSuppliers as SupplierSummary[]).find((s) => s.id === supplierId) : undefined;
      check("a designer still reads what was spent with a supplier", !!designerSupplier && designerSupplier.spent > 0, said(designerSuppliers));

      // The positive control: every one of them works for a designer and for the owner.
      for (const who of ["designer", "owner"] as const) {
        const person = who === "owner" ? "the owner" : "a designer";
        for (const [name, call, ok] of [...moneyCalls, ...settingsCalls]) {
          const out = await as(ids[who], () => call(who));
          check(`${person} still calls ${name}`, worked(out) && ok(out, who), said(out));
        }
      }
    } finally {
      actAsUserForScript(null);
      actAsOrgForScript(ORG);
    }
  } finally {
    await database.delete(billingDocuments).where(eq(billingDocuments.organizationId, ORG));
    await database.delete(documentCounters).where(eq(documentCounters.organizationId, ORG));
    // The supplier side (EVE-172): orders and expenses before their supplier (RESTRICT); an order's
    // lines go with it.
    await database.delete(orders).where(eq(orders.organizationId, ORG));
    await database.delete(expenses).where(eq(expenses.organizationId, ORG));
    await database.delete(suppliers).where(eq(suppliers.organizationId, ORG));
    await database.delete(events).where(and(eq(events.organizationId, ORG)));
    await database.delete(venueBillingEntities).where(eq(venueBillingEntities.organizationId, ORG));
    await database.delete(legalEntities).where(eq(legalEntities.organizationId, ORG));
    await database.delete(venues).where(eq(venues.organizationId, ORG));
    await database.delete(users).where(eq(users.organizationId, ORG));
    // audit_log has no foreign key (a record outlives its people): its rows go by hand.
    await database.delete(auditLog).where(eq(auditLog.organizationId, ORG));
    await database.delete(organizations).where(eq(organizations.id, ORG));
    console.log("org removed");
  }

  if (failures) {
    console.error(`\n${failures} check(s) failed`);
    process.exit(1);
  }
  console.log("\nbilling verify passed");
  process.exit(0);
}

main().catch((err) => {
  console.error("billing verify failed:", err);
  process.exit(1);
});

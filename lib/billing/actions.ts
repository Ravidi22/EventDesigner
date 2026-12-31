"use server";
// The billing documents, in Postgres — הזמנה, דרישת תשלום, חשבונית מס, קבלה, חשבונית מס-קבלה,
// חשבונית זיכוי. The rules every write obeys are ./rules.ts; the shape is ./types.ts; the legal frame
// is docs/superpowers/specs/2026-10-30-billing-documents-design.md.
//
// ── THREE THINGS EVERY ISSUE DOES, IN ONE TRANSACTION ──────────────────────────────────────────
//   1. Takes the next number of the kind's series with SELECT … FOR UPDATE (document_counters) —
//      the only way "no gaps, no duplicates" (ניהול ספרים s.18) survives two designers at once. A
//      failed insert rolls the counter back with it; a number is never handed out and then lost.
//   2. COPIES every figure, line, name and address into the row (nothing is recomputed from the
//      quote or the event later) and hashes the frozen text.
//   3. Writes whatever the document means for the event: an order sets `confirmedAt` and keeps the
//      client's legal details; a superseding order marks the old one.
//
// After that the row is frozen by a database trigger (migration 0023): only the allocation
// number, the status stamps and the superseding link may ever change. A mistake is a NEW document.
//
// Same rules as every action module: every export starts with currentOrg()/currentActor(), nothing
// trusts an id it was handed, user-correctable failures return `{ error }`. Here EVERY export starts
// with moneyActor() (lib/team/role-guard.ts) instead: crew never touches the money (EVE-162, writes
// and the books; EVE-172, the drawer's read and the series' counters too), and a role refusal THROWS.
// A series' start is the owner's alone (setCounterStart).
import { createHash } from "node:crypto";
import { and, asc, desc, eq, gte, lte, sql } from "drizzle-orm";
import { lastApproval } from "@/lib/client-portal/approval";
import { approvalStands } from "@/lib/client-portal/quote-answer";
import { db } from "@/lib/db";
import { currentActor } from "@/lib/db/org";
import { revalidateBilling } from "@/lib/db/revalidate";
import { billingDocuments, documentCounters, events, issuedQuotes, legalEntities, studioSettings } from "@/lib/db/schema";
import { moneyActor } from "@/lib/team/role-guard";
import { assertEventOwned } from "@/lib/events/ownership";
import { fetchEvent } from "@/lib/events/actions";
import type { EventSummary } from "@/lib/events/types";
import { numberOntoPerson, peopleOf as eventPeopleOf, primaryPhone, type EventPerson } from "@/lib/events/people";
import { toDocument } from "./db-mapping";
import { entityIdForEvent, seriesEntity, seriesKind, seriesOf } from "./entities";
import { entitiesOf, issuerFor, mappedEntityId } from "./entity-reads";
import type { CollectEvent, Outflow } from "./collect";
import { collectEventsOf } from "./reads";
import { fetchOrders } from "@/lib/orders/actions";
import { fetchExpenses } from "@/lib/suppliers/actions";
import { peopleOf, recordAudit } from "@/lib/audit/write";
import { BILLING_CLOSED, billingOpen } from "./billing-open";
import {
  allocationRequired,
  amountLine,
  cancelRefusal,
  computeTotals,
  creditable,
  customerFrom,
  eventLedger,
  frozenText,
  israelToday,
  kindsFor,
  ledgerMonth,
  missingFields,
  money,
  paymentRefusal,
  paymentsOf,
  rateFor,
  receiptKindFor,
  scheduleGap,
  toAgorot,
  validAllocationNumber,
  type EventLedger,
} from "./rules";
import {
  DOCUMENT_KINDS,
  KIND_LABEL,
  PAYMENT_MEANS,
  type AllocationStatus,
  type BillingDocument,
  type DocumentCredit,
  type DocumentCustomer,
  type DocumentIssuer,
  type DocumentKind,
  type DocumentLine,
  type DocumentPayment,
  type DocumentTotals,
  type ScheduleItem,
  type VatStatus,
} from "./types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function assertId(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string" || !UUID.test(value)) throw new Error(`${field} must be a uuid`);
}

const str = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? money(v) : 0);
const today = (): string => israelToday();
const day = (v: unknown): string => (typeof v === "string" && ISO_DATE.test(v) ? v : today());

/** Everything a document needs from the studio and its issuer, read once per write.
 *
 *  The standing with VAT and the bank details are the ISSUER's (EVE-136) — a legal entity's when the
 *  event is billed under one, else the studio's own. The VAT rate, the price basis and the currency
 *  stay the studio's: they are the country's and the catalog's, not a taxpayer's. */
interface Basis {
  vatStatus: VatStatus;
  vatRate: number;
  pricesIncludeVat: boolean;
  currency: string;
  bankDetails: string;
  /** Who the next document is issued by — copied onto it at issue. */
  issuer: DocumentIssuer;
}

async function basisOf(organizationId: string, entityId?: string): Promise<Basis> {
  const [[row], issuer] = await Promise.all([
    db()
      .select({ vatRate: studioSettings.vatRate, pricesIncludeVat: studioSettings.pricesIncludeVat, currency: studioSettings.currency })
      .from(studioSettings)
      .where(eq(studioSettings.organizationId, organizationId))
      .limit(1),
    issuerFor(organizationId, entityId),
  ]);
  const rate = Number(row?.vatRate);
  return {
    vatStatus: issuer.vatStatus,
    vatRate: Number.isFinite(rate) ? rate : 0.18,
    pricesIncludeVat: row?.pricesIncludeVat ?? true,
    currency: row?.currency ?? "₪",
    bankDetails: issuer.bankDetails,
    issuer,
  };
}

/** The basis for an event's next document: issued by whoever its live order was issued by, or — no
 *  order yet — by the entity this business named for the event's venue (entities.ts
 *  entityIdForEvent). `against` = the invoice a credit or a receipt answers: its issuer, always. */
async function eventBasis(
  organizationId: string,
  event: Pick<EventSummary, "venueId">,
  docs: readonly BillingDocument[],
  against?: Pick<BillingDocument, "series">,
): Promise<Basis> {
  const mapped = against ? undefined : await mappedEntityId(organizationId, event.venueId);
  return basisOf(organizationId, entityIdForEvent(docs, mapped, against));
}

function cleanCustomer(v: unknown): DocumentCustomer {
  const c = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  return {
    name: str(c.name, 200),
    address: str(c.address, 300),
    number: str(c.number, 40) || undefined,
    phone: str(c.phone, 40) || undefined,
    email: str(c.email, 120) || undefined,
  };
}

function cleanLines(v: unknown): DocumentLine[] {
  if (!Array.isArray(v)) return [];
  return v
    .slice(0, 200)
    .map((x, i): DocumentLine | null => {
      const l = x && typeof x === "object" ? (x as Record<string, unknown>) : {};
      const label = str(l.label, 200);
      if (!label) return null;
      const quantity = typeof l.quantity === "number" && Number.isFinite(l.quantity) && l.quantity > 0 ? l.quantity : 1;
      const unitPrice = num(l.unitPrice);
      const total = typeof l.total === "number" ? num(l.total) : money(unitPrice * quantity);
      return {
        key: str(l.key, 60) || `line-${i}`,
        label,
        quantity,
        unit: l.unit === "m" || l.unit === "m2" ? l.unit : "unit",
        unitPrice,
        total,
        gift: l.gift === true || undefined,
      };
    })
    .filter((l): l is DocumentLine => !!l);
}

function cleanSchedule(v: unknown): ScheduleItem[] {
  if (!Array.isArray(v)) return [];
  return v
    .slice(0, 24)
    .map((x, i): ScheduleItem | null => {
      const s = x && typeof x === "object" ? (x as Record<string, unknown>) : {};
      const amount = num(s.amount);
      if (!(amount > 0)) return null;
      return { id: str(s.id, 40) || `s${i}`, label: str(s.label, 80) || `תשלום ${i + 1}`, amount, dueDate: day(s.dueDate) };
    })
    .filter((s): s is ScheduleItem => !!s);
}

function cleanPayment(v: unknown): DocumentPayment | null {
  const p = v && typeof v === "object" ? (v as Record<string, unknown>) : null;
  if (!p) return null;
  const means = PAYMENT_MEANS.includes(p.means as never) ? (p.means as DocumentPayment["means"]) : "transfer";
  const opt = (k: string, max = 60) => str(p[k], max) || undefined;
  return {
    means,
    amount: num(p.amount),
    date: day(p.date),
    bank: opt("bank"),
    branch: opt("branch", 20),
    account: opt("account", 30),
    chequeNumber: opt("chequeNumber", 30),
    chequeDate: typeof p.chequeDate === "string" && ISO_DATE.test(p.chequeDate) ? p.chequeDate : undefined,
    cardType: opt("cardType", 30),
    last4: opt("last4", 4),
    reference: opt("reference", 80),
    scheduleItemId: opt("scheduleItemId", 40),
  };
}

/** The next number of a series, taken under a row lock inside the caller's transaction. */
type Tx = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];

async function takeNumber(tx: Tx, organizationId: string, series: string): Promise<number> {
  await tx.insert(documentCounters).values({ organizationId, series, next: 1 }).onConflictDoNothing();
  const [row] = await tx
    .select({ next: documentCounters.next })
    .from(documentCounters)
    .where(and(eq(documentCounters.organizationId, organizationId), eq(documentCounters.series, series)))
    .for("update");
  const number = row!.next;
  await tx
    .update(documentCounters)
    .set({ next: number + 1 })
    .where(and(eq(documentCounters.organizationId, organizationId), eq(documentCounters.series, series)));
  return number;
}

/** What every issue has in common, from the allocation question onward. Called INSIDE the
 *  transaction that decided the document's content; the number is the last thing taken. */
interface Draft {
  eventId: string;
  kind: DocumentKind;
  /** The seller — Basis.issuer. Decides the series (one per kind per issuer) and is frozen on the row. */
  issuer: DocumentIssuer;
  documentDate: string;
  followsId?: string;
  designDocumentId?: string;
  documentVersion?: number;
  customer: DocumentCustomer;
  lines: DocumentLine[];
  totals: DocumentTotals;
  schedule?: ScheduleItem[];
  payment?: DocumentPayment;
  credit?: DocumentCredit;
  allocationNumber?: string;
  note: string;
}

async function insertDocument(tx: Tx, organizationId: string, issuedBy: string | null, d: Draft): Promise<BillingDocument> {
  // Each legal entity is its own taxpayer with its own consecutive books (entities.ts seriesOf).
  const series = seriesOf(d.kind, d.issuer.entityId);
  if (d.issuer.entityId) {
    // The issuer was resolved before this transaction. Hold the entity's row (FOR SHARE — issues under
    // one entity still run side by side; a delete or a renumber takes it FOR UPDATE and waits, then
    // sees this document: entity-actions.ts RACES) and refuse if it went, or its number moved, in
    // between — else a document lands in the series of an entity that no longer exists, or under a
    // number that is no longer the entity's (PR #99 review). Taken BEFORE the counter's lock, always.
    const [entity] = await tx
      .select({ number: legalEntities.number })
      .from(legalEntities)
      .where(and(eq(legalEntities.id, d.issuer.entityId), eq(legalEntities.organizationId, organizationId)))
      .for("share");
    if (!entity || entity.number !== d.issuer.number) throw new Error("the legal entity changed while the document was being issued - try again");
  }
  const number = await takeNumber(tx, organizationId, series);
  const issuedAt = new Date();
  const required = allocationRequired(d.kind, d.totals.net, d.documentDate);
  const typed = d.allocationNumber && validAllocationNumber(d.allocationNumber) ? d.allocationNumber.trim() : undefined;
  const allocationStatus: AllocationStatus = typed ? "manual" : required ? "pending" : "n/a";
  const frozen = frozenText({
    eventId: d.eventId,
    kind: d.kind,
    series,
    number,
    issuedAt: issuedAt.getTime(),
    documentDate: d.documentDate,
    followsId: d.followsId,
    documentVersion: d.documentVersion,
    customer: d.customer,
    lines: d.lines,
    totals: d.totals,
    schedule: d.schedule,
    payment: d.payment,
    credit: d.credit,
    note: d.note,
    issuer: d.issuer,
  });
  const [row] = await tx
    .insert(billingDocuments)
    .values({
      organizationId,
      eventId: d.eventId,
      kind: d.kind,
      series,
      number,
      status: "issued",
      issuedAt,
      issuedBy,
      documentDate: d.documentDate,
      followsId: d.followsId ?? null,
      designDocumentId: d.designDocumentId ?? null,
      documentVersion: d.documentVersion ?? null,
      customer: d.customer,
      lines: d.lines,
      totals: d.totals,
      schedule: d.schedule ?? null,
      payment: d.payment ?? null,
      credit: d.credit ?? null,
      issuer: d.issuer,
      allocationNumber: typed ?? null,
      allocationStatus,
      note: d.note,
      contentHash: createHash("sha256").update(frozen).digest("hex"),
    })
    .returning();
  // Every issue passes here, so one audit row covers them all — inside the transaction that took the
  // number: a document nobody can trace is not issued.
  await recordAudit(tx, {
    organizationId,
    actorUserId: issuedBy,
    action: d.kind === "credit" ? "billing.credited" : "billing.issued",
    target: { kind: "billing_document", id: row.id },
    summary:
      d.kind === "credit"
        ? `זיכוי ${number}${d.credit?.againstNumber ? ` · נגד ${d.credit.againstNumber}` : ""}`
        : `הפקת ${KIND_LABEL[d.kind]} ${number} · ${d.customer.name}`,
    people: await peopleOf(tx, [issuedBy]),
  });
  return toDocument(row);
}

async function documentsOf(organizationId: string, eventId: string): Promise<BillingDocument[]> {
  const rows = await db()
    .select()
    .from(billingDocuments)
    .where(and(eq(billingDocuments.organizationId, organizationId), eq(billingDocuments.eventId, eventId)))
    .orderBy(asc(billingDocuments.issuedAt));
  return rows.map(toDocument);
}

async function ownedDocument(organizationId: string, id: string): Promise<BillingDocument> {
  assertId(id, "id");
  const [row] = await db()
    .select()
    .from(billingDocuments)
    .where(and(eq(billingDocuments.id, id), eq(billingDocuments.organizationId, organizationId)))
    .limit(1);
  if (!row) throw new Error("document not found");
  return toDocument(row);
}

// ── Reads ──────────────────────────────────────────────────────────────────────────────────────

export interface EventBilling {
  documents: BillingDocument[];
  ledger: EventLedger;
  /** The issued quote, when one went out — what an order is made from. */
  quote: { total: number; issuedAt: number; documentVersion: number; reference: string; extras: { label: string; price: number }[]; eventType?: string } | null;
  /** The client's own approval, given in their area (EVE-74), while it stands. `current`: of the quote that
   *  is out now, not of one sent before it. */
  approval: { by: string | null; at: number; total: number; current: boolean } | null;
  basis: Basis;
  today: string;
}

/** Everything the event drawer's billing section shows, in one call.
 *
 *  Owners and designers only (EVE-172, Ravid 2026-12-25): crew sees no money for an event. The drawer
 *  does not draw its "הצעת מחיר ותשלומים" fold for crew and never calls this; a call that arrives
 *  anyway is refused by a throw. (Until then crew was answered with the bank stripped, PR #99.) */
export async function fetchEventBilling(eventId: string): Promise<EventBilling> {
  const actor = await moneyActor();
  assertId(eventId, "eventId");
  const organizationId = actor.organizationId;
  const [documents, approval, quoteRow, event] = await Promise.all([
    documentsOf(organizationId, eventId),
    lastApproval(organizationId, eventId),
    db()
      .select({ total: issuedQuotes.total, issuedAt: issuedQuotes.issuedAt, documentVersion: issuedQuotes.documentVersion, layout: issuedQuotes.layout })
      .from(issuedQuotes)
      .where(and(eq(issuedQuotes.eventId, eventId), eq(issuedQuotes.organizationId, organizationId)))
      .limit(1)
      .then((r) => r[0]),
    fetchEvent(eventId),
  ]);
  // Whose name the drawer's next document goes out under — the same resolution the issue makes.
  const basis = event ? await eventBasis(organizationId, event, documents) : await basisOf(organizationId);
  const now = today();
  return {
    documents,
    ledger: eventLedger(documents, now),
    quote: quoteRow
      ? {
          total: Number(quoteRow.total) || 0,
          issuedAt: quoteRow.issuedAt.getTime(),
          documentVersion: quoteRow.documentVersion,
          reference: `${eventId.slice(0, 6).toUpperCase()}-${quoteRow.documentVersion}`,
          extras: (quoteRow.layout?.extras ?? []).filter((e) => e.label.trim()).map((e) => ({ label: e.label.trim(), price: e.price })),
          eventType: event?.eventType,
        }
      : null,
    approval: approvalStands(approval, event?.confirmedAt) ? { by: approval.by, at: approval.at, total: approval.total, current: approval.issuedAt === quoteRow?.issuedAt.getTime() } : null,
    basis,
    today: now,
  };
}

export interface DocumentView {
  document: BillingDocument;
  event: Pick<EventSummary, "id" | "clientName" | "date" | "eventType" | "zonesLabel" | "venueId">;
  /** The invoice a credit note or receipt follows, for its number on the page. */
  follows?: Pick<BillingDocument, "id" | "kind" | "number" | "documentDate" | "allocationNumber">;
  /** Credits taken against this invoice, for what is left to credit. */
  credits: BillingDocument[];
  /** Who the page prints as the seller: the document's own frozen issuer, or — a document issued
   *  before EVE-136 froze it — the studio's own details as they stand. */
  issuer: DocumentIssuer;
  bankDetails: string;
  today: string;
}

/** One document with what its page prints beside it. Owners and designers only, like its page (which
 *  redirects crew) — it carries the issuer's bank account. */
export async function fetchDocument(id: string): Promise<DocumentView | null> {
  assertId(id, "id");
  const actor = await moneyActor();
  const organizationId = actor.organizationId;
  const [row] = await db()
    .select()
    .from(billingDocuments)
    .where(and(eq(billingDocuments.id, id), eq(billingDocuments.organizationId, organizationId)))
    .limit(1);
  if (!row) return null;
  const document = toDocument(row);
  const [event, follows, creditRows, ownIssuer] = await Promise.all([
    fetchEvent(document.eventId),
    document.followsId ? ownedDocument(organizationId, document.followsId).catch(() => undefined) : Promise.resolve(undefined),
    db()
      .select()
      .from(billingDocuments)
      .where(and(eq(billingDocuments.organizationId, organizationId), eq(billingDocuments.followsId, id), eq(billingDocuments.kind, "credit"))),
    document.issuer ? Promise.resolve(document.issuer) : issuerFor(organizationId, undefined),
  ]);
  const issuer = document.issuer ?? ownIssuer;
  if (!event) return null;
  return {
    document,
    event: { id: event.id, clientName: event.clientName, date: event.date, eventType: event.eventType, zonesLabel: event.zonesLabel, venueId: event.venueId },
    follows: follows ? { id: follows.id, kind: follows.kind, number: follows.number, documentDate: follows.documentDate, allocationNumber: follows.allocationNumber } : undefined,
    credits: creditRows.map(toDocument),
    issuer,
    bankDetails: issuer.bankDetails,
    today: today(),
  };
}

export interface LedgerRow extends BillingDocument {
  clientName: string;
}

export interface Ledger {
  /** "yyyy-mm" */
  month: string;
  rows: LedgerRow[];
  totals: { count: number; net: number; vat: number; gross: number; received: number };
  /** Issued fiscal documents whose original has not been produced, and invoices awaiting an
   *  allocation number — the two things the accountant will ask about. */
  unsent: number;
  pendingAllocation: number;
}

/** The studio's documents over one month, newest first, with the month's totals. */
export async function fetchLedger(month?: string): Promise<Ledger> {
  const actor = await moneyActor();
  const m = ledgerMonth(month, today());
  const from = `${m}-01`;
  const [y, mo] = m.split("-").map(Number);
  const to = new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10);
  const rows = await db()
    .select({ doc: billingDocuments, clientName: events.clientName })
    .from(billingDocuments)
    .innerJoin(events, eq(events.id, billingDocuments.eventId))
    .where(and(eq(billingDocuments.organizationId, actor.organizationId), gte(billingDocuments.documentDate, from), lte(billingDocuments.documentDate, to)))
    .orderBy(desc(billingDocuments.documentDate), desc(billingDocuments.issuedAt));
  const list: LedgerRow[] = rows.map((r) => ({ ...toDocument(r.doc), clientName: r.clientName }));
  const live = list.filter((d) => d.status !== "cancelled" && d.status !== "superseded");
  const fiscal = live.filter((d) => d.kind === "tax_invoice" || d.kind === "tax_invoice_receipt" || d.kind === "credit");
  const sign = (d: BillingDocument) => (d.kind === "credit" ? -1 : 1);
  const sum = (f: (d: BillingDocument) => number) => fiscal.reduce((n, d) => n + sign(d) * toAgorot(f(d)), 0) / 100;
  const received = paymentsOf(live).reduce((n, p) => n + toAgorot(p.amount), 0) / 100;
  return {
    month: m,
    rows: list,
    totals: { count: live.length, net: sum((d) => d.totals.net), vat: sum((d) => d.totals.vat), gross: sum((d) => d.totals.gross), received },
    unsent: live.filter((d) => (d.kind === "tax_invoice" || d.kind === "tax_invoice_receipt" || d.kind === "receipt" || d.kind === "credit") && !d.originalAt && !d.sentAt).length,
    pendingAllocation: live.filter((d) => d.allocationStatus === "pending").length,
  };
}

export interface Collections {
  today: string;
  /** Every live event with a quote or a document, with its documents (lib/billing/collect.ts reads
   *  them into rows and the cash flow). */
  events: CollectEvent[];
  /** What the studio owes OUT: open supplier orders and unpaid expenses, on their days. */
  outflows: Outflow[];
}

/** לגבייה (the "Billing" board, 4a): who owes the studio and what it owes. Owners and designers
 *  only, like the ledger. */
export async function fetchCollections(): Promise<Collections> {
  const actor = await moneyActor();
  const [collectEvents, orders, expenses] = await Promise.all([collectEventsOf(actor.organizationId), fetchOrders(), fetchExpenses()]);
  return {
    today: today(),
    events: collectEvents,
    outflows: [
      ...orders.filter((o) => o.status === "sent" || o.status === "confirmed" || o.status === "partial").map((o) => ({ amount: o.cost, date: o.windowFrom })),
      ...expenses.filter((x) => !x.paid).map((x) => ({ amount: x.amount, date: x.spentAt })),
    ],
  };
}

export interface SeriesCounter {
  /** `kind`, or `kind@entityId` (entities.ts seriesOf). */
  series: string;
  kind: DocumentKind;
  /** The legal entity whose books this series is; absent = the studio's own. */
  entityId?: string;
  next: number;
  /** A document exists in this series, so the next number can no longer be chosen. */
  used: boolean;
}

/** The series' next numbers, for settings → חיוב ומספור. Owners and designers only (EVE-172): the
 *  section is one line for crew, and /settings does not read this for them. */
export async function fetchCounters(): Promise<SeriesCounter[]> {
  const { organizationId } = await moneyActor();
  const [rows, used, entities] = await Promise.all([
    db().select().from(documentCounters).where(eq(documentCounters.organizationId, organizationId)),
    db()
      .selectDistinct({ series: billingDocuments.series })
      .from(billingDocuments)
      .where(eq(billingDocuments.organizationId, organizationId)),
    entitiesOf(organizationId),
  ]);
  const next = new Map(rows.map((r) => [r.series, r.next]));
  const taken = new Set(used.map((u) => u.series));
  // The studio's own series first, then each entity's (EVE-136) — every issuer numbers on its own.
  const scopes: (string | undefined)[] = [undefined, ...entities.map((e) => e.id)];
  return scopes.flatMap((entityId) =>
    DOCUMENT_KINDS.map((kind) => {
      const series = seriesOf(kind, entityId);
      return { series, kind, ...(entityId ? { entityId } : {}), next: next.get(series) ?? 1, used: taken.has(series) };
    }),
  );
}

/** Where a series starts — a studio moving from another program continues its own sequence.
 *  Allowed only while the series has no document: after that the counter is the law's.
 *
 *  WHO: the OWNER's, every series (Ravid, 2026-12-25, EVE-162) — where a series starts is where a
 *  taxpayer's books begin. Until then a designer could set the business's own series and crew could
 *  set any (refused since the PR #99 review). Every start is audited as `billing.entity_changed`: a
 *  legal entity's like every other write on it (EVE-136 decision 6), the business's own against the
 *  organisation (the business is the default issuer; PR #110 review).
 *
 *  Taken under the counter's own row lock, the one an issue takes (takeNumber): a document numbered
 *  between "is the series empty?" and the write would otherwise be followed by a jump — a gap. */
export async function setCounterStart(series: string, next: number): Promise<SeriesCounter[] | { error: string }> {
  const actor = await currentActor();
  if (actor.role !== "owner") throw new Error("only the owner sets where a document series starts");
  const organizationId = actor.organizationId;
  // A series is a kind, or a kind of one of THIS business's entities — never a name a browser made up
  // (it would become a counter row nobody numbers from), never another business's entity.
  const kind = typeof series === "string" ? seriesKind(series) : undefined;
  const entityId = kind ? seriesEntity(series) : undefined;
  if (!kind || series !== seriesOf(kind, entityId)) throw new Error("unknown series");
  const entity = entityId ? (await entitiesOf(organizationId)).find((e) => e.id === entityId) : undefined;
  if (entityId && !entity) throw new Error("unknown series");
  const n = Math.round(Number(next));
  if (!Number.isFinite(n) || n < 1 || n > 99_999_999) return { error: "מספר התחלה לא תקין" };
  const refused = await db().transaction(async (tx) => {
    await tx.insert(documentCounters).values({ organizationId, series, next: 1 }).onConflictDoNothing();
    await tx
      .select({ next: documentCounters.next })
      .from(documentCounters)
      .where(and(eq(documentCounters.organizationId, organizationId), eq(documentCounters.series, series)))
      .for("update");
    const [used] = await tx
      .select({ id: billingDocuments.id })
      .from(billingDocuments)
      .where(and(eq(billingDocuments.organizationId, organizationId), eq(billingDocuments.series, series)))
      .limit(1);
    if (used) return "כבר הופקו מסמכים בסדרה הזו - המספור ממשיך מעצמו";
    await tx
      .update(documentCounters)
      .set({ next: n })
      .where(and(eq(documentCounters.organizationId, organizationId), eq(documentCounters.series, series)));
    // Every series' start leaves a row, the business's own as well as an entity's (PR #110 review):
    // both are where a taxpayer's books begin, and the owner is the only one who may set either.
    await recordAudit(tx, {
      organizationId,
      actorUserId: actor.userId,
      action: "billing.entity_changed",
      target: entity ? { kind: "legal_entity", id: entity.id } : { kind: "organization", id: organizationId },
      summary: `${entity ? entity.name : "פרטי העסק"}: ${KIND_LABEL[kind]} - המספור מתחיל מ־${n}`,
      people: await peopleOf(tx, [actor.userId]),
    });
    return null;
  });
  if (refused) return { error: refused };
  revalidateBilling();
  return fetchCounters();
}

// ── Writes ─────────────────────────────────────────────────────────────────────────────────────

export interface OrderInput {
  customer: DocumentCustomer;
  /** The client (lib/events/people.ts EventPerson.id) the order is issued to — its ת.ז is written back
   *  onto that person, so the details form shows it next time (asked once). Absent = "אחר", a name
   *  typed for the document alone (a company). */
  personId?: string;
  /** GROSS amounts — what the client pays, as the quote's total is — whatever the catalog's basis. */
  lines: DocumentLine[];
  schedule: ScheduleItem[];
  note?: string;
  documentDate?: string;
}

/**
 * The client's yes, written down: an הזמנה over the issued quote.
 *
 * A designer's order needs a quote to have gone out (the order seals the drawing version the quote
 * names, which is how "העיצוב השתנה מאז ההזמנה" stays an integer comparison). A VENUE's does not: it
 * sells a menu package, not a drawing, and its order is written from the package figure
 * (lib/hosting packageLines) with no drawing version to seal. Sets `events.confirmedAt` the way
 * confirmEvent does (COALESCE — a second order must not move the day the client said yes), keeps
 * the client's legal details on the event, and marks the previous live order superseded.
 */
export async function issueOrder(eventId: string, input: OrderInput): Promise<BillingDocument | { error: string }> {
  const actor = await moneyActor();
  if (!billingOpen()) return { error: BILLING_CLOSED };
  assertId(eventId, "eventId");
  if (!input || typeof input !== "object") throw new Error("order must be an object");
  const organizationId = actor.organizationId;
  await assertEventOwned(organizationId, eventId);

  const [quote] = await db()
    .select({ designDocumentId: issuedQuotes.designDocumentId, documentVersion: issuedQuotes.documentVersion })
    .from(issuedQuotes)
    .where(and(eq(issuedQuotes.eventId, eventId), eq(issuedQuotes.organizationId, organizationId)))
    .limit(1);
  if (!quote && actor.organizationKind !== "venue") return { error: "אי אפשר להפיק הזמנה לפני שנשלחה הצעת מחיר." };

  const [docs, event] = await Promise.all([documentsOf(organizationId, eventId), fetchEvent(eventId)]);
  if (!event) throw new Error("event not found");
  const basis = await eventBasis(organizationId, event, docs);
  const customer = cleanCustomer(input.customer);
  const lines = cleanLines(input.lines);
  // Every document types GROSS amounts: the quote's total is what the client pays, and an order that
  // re-read it in the catalog's basis would add VAT to a price that already carries it.
  const totals = computeTotals(lines, { vatRate: rateFor(basis.vatStatus, basis.vatRate), pricesIncludeVat: true, currency: basis.currency });
  const schedule = cleanSchedule(input.schedule);
  const draft: Draft = {
    eventId,
    kind: "order",
    issuer: basis.issuer,
    documentDate: day(input.documentDate),
    designDocumentId: quote?.designDocumentId ?? undefined,
    documentVersion: quote?.documentVersion,
    customer,
    lines,
    totals,
    schedule,
    note: str(input.note, 1000),
  };
  const missing = missingFields(draft);
  if (missing.length) return { error: `חסר בהזמנה: ${missing.join(", ")}` };
  if (!(totals.gross > 0)) return { error: "סכום ההזמנה חייב להיות חיובי" };
  const gap = scheduleGap(schedule, totals.gross);
  if (Math.abs(gap) > 0.005) return { error: `לוח התשלומים לא מסתכם לסכום ההזמנה (הפרש ${gap.toLocaleString("he-IL")} ₪)` };

  const previous = docs.filter((d) => d.kind === "order" && d.status !== "cancelled" && d.status !== "superseded");
  const personId = typeof input.personId === "string" ? input.personId.slice(0, 64) : undefined;
  const doc = await db().transaction(async (tx) => {
    const created = await insertDocument(tx, organizationId, actor.userId, { ...draft, followsId: previous[0]?.id });
    const people = personId && customer.number ? await peopleWithNumber(tx, organizationId, eventId, personId, customer.number) : null;
    for (const p of previous) {
      await tx
        .update(billingDocuments)
        .set({ status: "superseded", supersededById: created.id })
        .where(and(eq(billingDocuments.id, p.id), eq(billingDocuments.organizationId, organizationId)));
    }
    await tx
      .update(events)
      .set({
        confirmedAt: sql`coalesce(${events.confirmedAt}, now())`,
        lostAt: null,
        billingName: customer.name,
        billingAddress: customer.address,
        billingNumber: customer.number ?? null,
        ...(people ?? {}),
      })
      .where(and(eq(events.id, eventId), eq(events.organizationId, organizationId)));
    return created;
  });
  revalidateBilling();
  return doc;
}

/** The event's clients with `number` written onto `personId` — the list to store, or null to write
 *  nothing (lib/events/people.ts numberOntoPerson): only an event ALREADY saved as lists. One never
 *  saved as lists — every venue booking — keeps its single columns; the order's number is on its
 *  billing columns either way. */
async function peopleWithNumber(tx: Tx, organizationId: string, eventId: string, personId: string, number: string): Promise<{ clients: EventPerson[] } | null> {
  const [row] = await tx
    .select({ clients: events.clients })
    .from(events)
    .where(and(eq(events.id, eventId), eq(events.organizationId, organizationId)))
    .limit(1);
  const clients = numberOntoPerson(row?.clients, personId, number);
  return clients ? { clients } : null;
}

/** Whom a document after the order is issued to, field by field (customerFrom): what the dialog typed
 *  when it had to ask, the live order's, the event's billing details, its first client (name and
 *  ת.ז), its display name and first phone. An order issued before the identity rule (2026-11-30) may
 *  lack a ת.ז the event has since been given — this is where it is picked up. */
function documentCustomer(event: EventSummary, order: { customer: DocumentCustomer } | undefined, typed?: unknown): DocumentCustomer {
  const first = eventPeopleOf(event).clients[0];
  return customerFrom(
    typed ? cleanCustomer(typed) : undefined,
    order?.customer,
    { name: event.billingName, address: event.billingAddress, number: event.billingNumber },
    { name: first?.name, number: first?.idNumber },
    { name: event.clientName, phone: primaryPhone(event) },
  );
}

export interface PaymentInput {
  /** The client's details, typed in the dialog because the order and the event lacked some of them —
   *  a receipt names the client in full (missingFields). Absent = from the order and the event. */
  customer?: DocumentCustomer;
  payment: DocumentPayment;
  /** What it is for, printed: "מקדמה", "יתרה". */
  label?: string;
  /** A tax invoice issued earlier that this payment settles — the document is then a plain receipt. */
  againstInvoiceId?: string;
  allocationNumber?: string;
  note?: string;
  documentDate?: string;
}

/**
 * Money arrived: a חשבונית מס-קבלה (a VAT-registered studio paid now), or a קבלה (an exempt
 * studio, or a payment on an invoice issued earlier). The means and its details are what
 * ניהול ספרים s.5 asks a receipt to record; the cash law is applied at the door.
 */
export async function recordPayment(eventId: string, input: PaymentInput): Promise<BillingDocument | { error: string }> {
  const actor = await moneyActor();
  if (!billingOpen()) return { error: BILLING_CLOSED };
  assertId(eventId, "eventId");
  if (!input || typeof input !== "object") throw new Error("payment must be an object");
  const organizationId = actor.organizationId;
  await assertEventOwned(organizationId, eventId);
  const payment = cleanPayment(input.payment);
  if (!payment) return { error: "חסרים פרטי התשלום" };

  const [docs, event] = await Promise.all([documentsOf(organizationId, eventId), fetchEvent(eventId)]);
  if (!event) throw new Error("event not found");
  const ledger = eventLedger(docs, today());
  const transaction = ledger.order?.totals.gross ?? payment.amount;
  const cashSoFar = paymentsOf(docs).filter((p) => p.means === "cash").reduce((n, p) => n + p.amount, 0);
  const refusal = paymentRefusal(payment, transaction, cashSoFar);
  if (refusal) return { error: refusal };

  let against: BillingDocument | undefined;
  if (input.againstInvoiceId) {
    assertId(input.againstInvoiceId, "againstInvoiceId");
    against = docs.find((d) => d.id === input.againstInvoiceId && d.kind === "tax_invoice" && d.status !== "cancelled");
    if (!against) return { error: "החשבונית שצוינה לא נמצאה" };
  }
  // A receipt on an invoice is that invoice's issuer's; any other follows the event's order.
  const basis = await eventBasis(organizationId, event, docs, against);
  const kind = receiptKindFor(basis.vatStatus, !!against);
  if (!kindsFor(basis.vatStatus).includes(kind)) return { error: "סוג המסמך אינו זמין לעסק הזה" };
  const rate = kind === "receipt" ? 0 : rateFor(basis.vatStatus, basis.vatRate);
  const label = str(input.label, 120) || (ledger.order ? `תשלום על חשבון הזמנה ${ledger.order.number}` : "תשלום");
  const line = amountLine(label, payment.amount, "payment");
  const customer = documentCustomer(event, ledger.order, input.customer);
  const draft: Draft = {
    eventId,
    kind,
    issuer: basis.issuer,
    documentDate: day(input.documentDate ?? payment.date),
    followsId: against?.id ?? ledger.order?.id,
    customer,
    lines: [line],
    totals: computeTotals([line], { vatRate: rate, pricesIncludeVat: true, currency: basis.currency }),
    payment,
    allocationNumber: str(input.allocationNumber, 12) || undefined,
    note: str(input.note, 1000),
  };
  const missing = missingFields(draft);
  if (missing.length) return { error: `חסר בקבלה: ${missing.join(", ")}` };

  const doc = await db().transaction((tx) => insertDocument(tx, organizationId, actor.userId, draft));
  revalidateBilling();
  return doc;
}

export interface InvoiceInput {
  /** As PaymentInput.customer. */
  customer?: DocumentCustomer;
  amount: number;
  label?: string;
  scheduleItemId?: string;
  allocationNumber?: string;
  note?: string;
  documentDate?: string;
}

/** A חשבונית מס to be paid later — a business client on terms. A receipt follows when the money
 *  arrives (recordPayment with `againstInvoiceId`). Not offered to an exempt studio. */
export async function issueInvoice(eventId: string, input: InvoiceInput): Promise<BillingDocument | { error: string }> {
  const actor = await moneyActor();
  if (!billingOpen()) return { error: BILLING_CLOSED };
  assertId(eventId, "eventId");
  if (!input || typeof input !== "object") throw new Error("invoice must be an object");
  const organizationId = actor.organizationId;
  await assertEventOwned(organizationId, eventId);
  const [docs, event] = await Promise.all([documentsOf(organizationId, eventId), fetchEvent(eventId)]);
  if (!event) throw new Error("event not found");
  const basis = await eventBasis(organizationId, event, docs);
  if (!kindsFor(basis.vatStatus).includes("tax_invoice")) return { error: "עוסק פטור אינו מפיק חשבונית מס - הפיקו קבלה" };
  const amount = num(input.amount);
  if (!(amount > 0)) return { error: "סכום החשבונית חייב להיות חיובי" };
  const order = eventLedger(docs, today()).order;
  const label = str(input.label, 120) || (order ? `על חשבון הזמנה ${order.number}` : "עיצוב האירוע");
  const line = amountLine(label, amount, "invoice");
  const draft: Draft = {
    eventId,
    kind: "tax_invoice",
    issuer: basis.issuer,
    documentDate: day(input.documentDate),
    followsId: order?.id,
    customer: documentCustomer(event, order, input.customer),
    lines: [line],
    totals: computeTotals([line], { vatRate: rateFor(basis.vatStatus, basis.vatRate), pricesIncludeVat: true, currency: basis.currency }),
    allocationNumber: str(input.allocationNumber, 12) || undefined,
    note: str(input.note, 1000),
  };
  const missing = missingFields(draft);
  if (missing.length) return { error: `חסר בחשבונית: ${missing.join(", ")}` };
  const doc = await db().transaction((tx) => insertDocument(tx, organizationId, actor.userId, draft));
  revalidateBilling();
  return doc;
}

export interface RequestInput {
  amount: number;
  label?: string;
  dueDate: string;
  scheduleItemId?: string;
  note?: string;
}

/** A דרישת תשלום for one installment — not fiscal, carries the bank details, titled so it can
 *  never be mistaken for an invoice. */
export async function issuePaymentRequest(eventId: string, input: RequestInput): Promise<BillingDocument | { error: string }> {
  const actor = await moneyActor();
  if (!billingOpen()) return { error: BILLING_CLOSED };
  assertId(eventId, "eventId");
  if (!input || typeof input !== "object") throw new Error("request must be an object");
  const organizationId = actor.organizationId;
  await assertEventOwned(organizationId, eventId);
  const [docs, event] = await Promise.all([documentsOf(organizationId, eventId), fetchEvent(eventId)]);
  if (!event) throw new Error("event not found");
  const basis = await eventBasis(organizationId, event, docs);
  const amount = num(input.amount);
  if (!(amount > 0)) return { error: "סכום הדרישה חייב להיות חיובי" };
  const order = eventLedger(docs, today()).order;
  const label = str(input.label, 120) || "תשלום";
  const line = amountLine(label, amount, "request");
  const dueDate = day(input.dueDate);
  const draft: Draft = {
    eventId,
    kind: "payment_request",
    issuer: basis.issuer,
    documentDate: today(),
    followsId: order?.id,
    customer: documentCustomer(event, order),
    lines: [line],
    totals: computeTotals([line], { vatRate: rateFor(basis.vatStatus, basis.vatRate), pricesIncludeVat: true, currency: basis.currency }),
    schedule: [{ id: str(input.scheduleItemId, 40) || "due", label, amount, dueDate }],
    note: str(input.note, 1000),
  };
  const doc = await db().transaction((tx) => insertDocument(tx, organizationId, actor.userId, draft));
  revalidateBilling();
  return doc;
}

export interface CreditInput {
  /** Gross to reverse; absent = everything still creditable. */
  amount?: number;
  reason: string;
  refund?: DocumentPayment;
  documentDate?: string;
  note?: string;
}

/** A חשבונית זיכוי against an invoice (or an invoice-receipt): the invoice's number, date and
 *  allocation number printed, the reason required (ניהול ספרים s.9(ה)), the refund recorded
 *  when money went back. */
export async function creditDocument(invoiceId: string, input: CreditInput): Promise<BillingDocument | { error: string }> {
  const actor = await moneyActor();
  if (!input || typeof input !== "object") throw new Error("credit must be an object");
  const organizationId = actor.organizationId;
  const invoice = await ownedDocument(organizationId, invoiceId);
  if (invoice.kind !== "tax_invoice" && invoice.kind !== "tax_invoice_receipt" && invoice.kind !== "receipt") return { error: "אפשר לזכות רק חשבונית או קבלה" };
  if (invoice.status === "cancelled") return { error: "החשבונית מבוטלת" };
  const docs = await documentsOf(organizationId, invoice.eventId);
  // Only the invoice's own issuer may correct it: the credit goes into the same books, as it stands
  // now (a renamed company credits under its new name; the number is the same taxpayer's).
  const basis = await basisOf(organizationId, seriesEntity(invoice.series));
  const left = creditable(invoice, docs);
  const amount = input.amount === undefined ? left : num(input.amount);
  if (!(amount > 0)) return { error: "סכום הזיכוי חייב להיות חיובי" };
  if (amount > left + 0.005) return { error: `אפשר לזכות עד ${left.toLocaleString("he-IL")} ₪ מהחשבונית הזו` };
  const refund = input.refund ? cleanPayment(input.refund) : null;
  if (refund && refund.amount > amount + 0.005) return { error: "ההחזר גדול מסכום הזיכוי" };
  const line = amountLine(`זיכוי על ${invoice.kind === "receipt" ? "קבלה" : "חשבונית"} ${invoice.number}`, amount, "credit");
  const draft: Draft = {
    eventId: invoice.eventId,
    kind: "credit",
    issuer: basis.issuer,
    documentDate: day(input.documentDate),
    followsId: invoice.id,
    customer: invoice.customer,
    lines: [line],
    totals: computeTotals([line], { vatRate: invoice.totals.vatRate, pricesIncludeVat: true, currency: basis.currency }),
    credit: {
      reason: str(input.reason, 300),
      againstNumber: String(invoice.number),
      againstDate: invoice.documentDate,
      againstAllocation: invoice.allocationNumber,
      refund: refund ?? undefined,
    },
    note: str(input.note, 1000),
  };
  const missing = missingFields(draft);
  if (missing.length) return { error: `חסר בזיכוי: ${missing.join(", ")}` };
  const doc = await db().transaction((tx) => insertDocument(tx, organizationId, actor.userId, draft));
  revalidateBilling();
  return doc;
}

/** מבוטל — in place, number kept, under the narrow rule in rules.ts cancelRefusal. */
export async function cancelDocument(id: string, reason: string): Promise<BillingDocument | { error: string }> {
  const actor = await moneyActor();
  const organizationId = actor.organizationId;
  const doc = await ownedDocument(organizationId, id);
  const refusal = cancelRefusal(doc, today());
  if (refusal) return { error: refusal };
  const row = await db().transaction(async (tx) => {
    const [updated] = await tx
      .update(billingDocuments)
      .set({ status: "cancelled", cancelledAt: new Date(), cancelReason: str(reason, 300) || null })
      .where(and(eq(billingDocuments.id, id), eq(billingDocuments.organizationId, organizationId)))
      .returning();
    await recordAudit(tx, {
      organizationId,
      actorUserId: actor.userId,
      action: "billing.cancelled",
      target: { kind: "billing_document", id },
      summary: `ביטול ${KIND_LABEL[doc.kind]} ${doc.number}`,
      people: await peopleOf(tx, [actor.userId]),
    });
    return updated;
  });
  revalidateBilling();
  return toDocument(row);
}

/** The ORIGINAL is being produced — printed as מקור or shared as the file. Once, ever: after this
 *  every print says העתק and the document can no longer be cancelled in place. */
export async function markOriginal(id: string): Promise<BillingDocument> {
  const actor = await moneyActor();
  const organizationId = actor.organizationId;
  const doc = await ownedDocument(organizationId, id);
  if (doc.originalAt) return doc;
  const row = await db().transaction(async (tx) => {
    const [updated] = await tx
      .update(billingDocuments)
      .set({ originalAt: new Date() })
      .where(and(eq(billingDocuments.id, id), eq(billingDocuments.organizationId, organizationId)))
      .returning();
    await recordAudit(tx, {
      organizationId,
      actorUserId: actor.userId,
      action: "billing.original_marked",
      target: { kind: "billing_document", id },
      summary: `הדפסת מקור: ${KIND_LABEL[doc.kind]} ${doc.number}`,
      people: await peopleOf(tx, [actor.userId]),
    });
    return updated;
  });
  return toDocument(row);
}

/** The document left the studio — by hand, WhatsApp or mail — and to whom. */
export async function markSent(id: string, to: string): Promise<BillingDocument> {
  const { organizationId } = await moneyActor();
  const doc = await ownedDocument(organizationId, id);
  const [row] = await db()
    .update(billingDocuments)
    .set({
      sentAt: new Date(),
      sentTo: str(to, 120) || null,
      status: doc.status === "issued" ? "sent" : doc.status,
      originalAt: doc.originalAt ? new Date(doc.originalAt) : new Date(),
    })
    .where(and(eq(billingDocuments.id, id), eq(billingDocuments.organizationId, organizationId)))
    .returning();
  revalidateBilling();
  return toDocument(row);
}

/** The allocation number, typed off the Tax Authority's site (חשבוניות ישראל) — nine digits. The
 *  API that obtains it automatically is a later phase; the field is the law's today. */
export async function setAllocationNumber(id: string, value: string): Promise<BillingDocument | { error: string }> {
  const { organizationId } = await moneyActor();
  const doc = await ownedDocument(organizationId, id);
  const v = str(value, 12);
  if (!validAllocationNumber(v)) return { error: "מספר הקצאה הוא תשע ספרות" };
  if (doc.allocationNumber) return { error: "כבר נרשם מספר הקצאה למסמך" };
  const [row] = await db()
    .update(billingDocuments)
    .set({ allocationNumber: v, allocationStatus: "manual" })
    .where(and(eq(billingDocuments.id, id), eq(billingDocuments.organizationId, organizationId)))
    .returning();
  revalidateBilling();
  return toDocument(row);
}

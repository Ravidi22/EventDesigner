"use server";
// Issued quotes (F-7.4), in Postgres — and the end of the mock version lock.
//
// ── WHAT CHANGED, AND WHY IT MATTERED ──────────────────────────────────────────────────────────
// The old record stored the whole design document as a JSON STRING and answered "has the design
// changed since?" by comparing that string to a fresh serialisation of the current one. It worked,
// and it was wrong in two ways that only show up in a real studio:
//
//   • It was comparing FORMATTING as much as content. Two documents identical in every placement
//     compare unequal if a key order or a float's rendering differs — so the warning could light on
//     a drawing nobody had touched, which is worse than not warning at all, because a designer who
//     learns to ignore the indicator has lost the feature.
//   • The snapshot was the only copy of what was quoted, and it lived in the browser that issued
//     it. "The design changed" could never be followed by "…changed from WHAT".
//
// Now the drawing is sealed in place (lib/studio/actions.ts `sealDocument`) and the quote points at
// it: `documentVersion` is an integer, the comparison is `!==`, and the drawing that was quoted is
// still on disk, still readable, still the thing the client was shown.
//
// ONE ROW PER EVENT, matching what the app does: re-issuing overwrites. The history that matters —
// which drawings were ever issued — lives in the sealed document versions, not in a pile of quotes.
//
// WHO (EVE-172, Ravid 2026-12-25): a quote is money, so every export starts with moneyActor()
// (lib/team/role-guard.ts) — owners and designers; crew ("בלי מחירים ובלי הצעות מחיר") is refused by
// a throw. /outputs and the meeting draw no quote document for crew, and never make these calls.
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { moneyActor } from "@/lib/team/role-guard";
import { issuedQuotes } from "@/lib/db/schema";
import { assertEventOwned } from "@/lib/events/ownership";
import { sealDocument } from "@/lib/studio/actions";
import { mailingsOf, type QuoteMailing, type QuoteMailOptions } from "./email";
import { quoteMailOptions } from "./email-write";
import { normalizeLayout, type QuoteLayout } from "./layout";
import { DRAFT_REVISION, readQuoteDraft, writeQuoteDraft, type DraftWrite, type QuoteDraft } from "./draft-write";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertId(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string" || !UUID.test(value)) throw new Error(`${field} must be a uuid`);
}

/** A quote as the screen holds it. `documentVersion` is what replaced the serialised snapshot. */
export interface IssuedQuote {
  issuedAt: number;
  /** The design-document version this quote was produced from, sealed and unchangeable. */
  documentVersion: number;
  /** What the client was shown (lib/quotes/layout.ts). Null on a quote issued before layouts. */
  layout: QuoteLayout | null;
  total: number;
  /** Whom this issue was emailed to, the newest last (EVE-64). */
  emailed: QuoteMailing[];
}

/** What the caller decides. The version is NOT among them — it is whatever the drawing is when the
 *  quote is issued, decided here, because a quote that could name its own version is a quote that
 *  could claim to match a design it was not made from. */
export interface QuoteInput {
  layout: QuoteLayout;
  /** What the client pays, as the sheet printed it. */
  total: number;
  /** The catalog sum minus the agreed price — kept in the old discount column so a report over
   *  issued quotes can still read it. Never below zero there. */
  discount: number;
}

/** Postgres `numeric` arrives as a string — arbitrary precision, so the driver will not narrow it
 *  behind your back. These are shekels; a double holds them exactly at any total a quote reaches. */
const toNumber = (v: string | null): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const MONEY_CEILING = 1e9;

function assertMoney(value: unknown, field: string): asserts value is number {
  if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > MONEY_CEILING) {
    throw new Error(`${field} must be an amount`);
  }
}

export async function fetchIssuedQuote(eventId: string): Promise<IssuedQuote | null> {
  const { organizationId } = await moneyActor();
  assertId(eventId, "eventId");
  const [row] = await db()
    .select()
    .from(issuedQuotes)
    .where(and(eq(issuedQuotes.eventId, eventId), eq(issuedQuotes.organizationId, organizationId)))
    .limit(1);
  if (!row) return null;

  return {
    issuedAt: row.issuedAt.getTime(),
    documentVersion: row.documentVersion,
    layout: row.layout ? normalizeLayout(row.layout) : null,
    total: toNumber(row.total),
    emailed: mailingsOf(row.layout),
  };
}

/** What "שליחה במייל" opens with: whether mail is on, the clients' addresses, and who a reply reaches. */
export async function fetchQuoteMail(eventId: string): Promise<QuoteMailOptions> {
  const { organizationId } = await moneyActor();
  assertId(eventId, "eventId");
  await assertEventOwned(organizationId, eventId);
  return quoteMailOptions(organizationId, eventId);
}

/** The quote being worked on — the designer's choices so far — and its revision (EVE-154), which
 *  the screen sends back with every save. Null when none were ever made; the screen then starts from
 *  the issued quote's layout, else the defaults. */
export async function fetchQuoteDraft(eventId: string): Promise<QuoteDraft | null> {
  const { organizationId } = await moneyActor();
  assertId(eventId, "eventId");
  return readQuoteDraft(organizationId, eventId);
}

/**
 * Store the designer's choices. ⚠ Callers debounce — a note is typed one character at a time.
 * Never touches issued_quotes: a draft is not a quote that went out (see the table's note).
 *
 * `since` — the revision the screen's draft was read at ("" = there was none). REQUIRED: the save is
 * refused with `conflict` and the draft as it now stands when anything else wrote it in between (an
 * AI app's update_quote_draft, another device), and the screen reloads it and says so. A public
 * endpoint must not offer the unguarded last-write-wins write (PR #104 review); only the isolation
 * fixture writes that way, through the plain writeQuoteDraft.
 */
export async function saveQuoteDraft(eventId: string, layout: QuoteLayout, since: string): Promise<DraftWrite> {
  const { organizationId } = await moneyActor();
  assertId(eventId, "eventId");
  if (typeof since !== "string" || !DRAFT_REVISION.test(since)) throw new Error("since must be a revision");
  await assertEventOwned(organizationId, eventId);
  return writeQuoteDraft(organizationId, eventId, layout, since);
}

/** What issuing answers (EVE-154, PR #104 QA): the issued quote, with the draft's revision after it
 *  — or `conflict` and the draft as it now stands, when the draft changed since the screen last read
 *  or saved it. Then nothing was issued. */
export type IssueResult =
  | { layout: QuoteLayout; revision: string; issued: IssuedQuote; conflict?: undefined }
  | { layout: QuoteLayout; revision: string; conflict: true; issued?: undefined };

/**
 * Issue (or re-issue) the quote for an event.
 *
 * Seals the current drawing first — that is the whole mechanism. From this moment the version the
 * quote names can never be edited, so the client's copy and the studio's agree forever, and the
 * next edit opens a new version whose number no longer matches: the indicator lights, correctly,
 * and only for a real change.
 *
 * `draftRevision` — the revision of the draft the issued layout was saved or read at ("" = there
 * was none), REQUIRED (PR #104 QA). The layout issued IS the draft: it is written as the draft AT
 * that revision, in one transaction with the issued row. When the draft changed since (an AI app's
 * update_quote_draft, another tab's save) the write is refused, nothing is issued, and the answer is
 * the draft as it stands. A tab that had not seen the change used to issue its old layout and total
 * while the client got whatever it printed.
 */
export async function issueQuote(eventId: string, input: QuoteInput, draftRevision: string): Promise<IssueResult> {
  const { organizationId } = await moneyActor();
  assertId(eventId, "eventId");
  if (!input || typeof input !== "object") throw new Error("quote must be an object");
  assertMoney(input.total, "total");
  assertMoney(input.discount, "discount");
  if (typeof draftRevision !== "string" || !DRAFT_REVISION.test(draftRevision)) throw new Error("draftRevision must be a revision");
  const layout = normalizeLayout(input.layout);

  await assertEventOwned(organizationId, eventId);
  // Moved already (the usual clash): refused before anything is sealed.
  const before = await readQuoteDraft(organizationId, eventId);
  if ((before?.revision ?? "") !== draftRevision) return { layout: before?.layout ?? layout, revision: before?.revision ?? "", conflict: true };
  const sealed = await sealDocument(eventId);

  const values = {
    designDocumentId: sealed.id,
    documentVersion: sealed.version,
    discountType: "amount" as const,
    discountValue: String(Math.max(0, input.discount)),
    // The old hide/merge columns. Hidden lines live in the layout now, keyed by section.
    hiddenVariantIds: [],
    mergedCategoryIds: [],
    layout,
    total: String(input.total),
    issuedAt: new Date(),
  };

  // The guarded draft write and the issued row, together: a write that lands in the moment between
  // the read above and this still refuses the issue (the seal it leaves is harmless, a version no
  // quote names).
  const written = await writeQuoteDraft(organizationId, eventId, layout, draftRevision, async (tx) => {
    await tx
      .insert(issuedQuotes)
      .values({ eventId, organizationId, ...values })
      .onConflictDoUpdate({
        target: issuedQuotes.eventId,
        setWhere: eq(issuedQuotes.organizationId, organizationId),
        set: values,
      });
  });
  if (written.conflict) return { layout: written.layout, revision: written.revision, conflict: true };
  return { layout: written.layout, revision: written.revision, issued: (await fetchIssuedQuote(eventId))! };
}

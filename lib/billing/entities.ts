// Legal entities — one business issuing under more than one legal identity (EVE-136).
//
// PURE: no I/O, imported by the actions, the document page and the quote. `check:billing-entities`
// holds it (./entities.check.ts).
//
// ── THE IDEA ─────────────────────────────────────────────────────────────────────────────────────
// A business can trade under several legal entities — אמרה is a partnership, a hall it also runs is a
// company. Each venue the business works at may name the entity its events are billed under; an
// event at a venue with none, or with no venue at all, bills under the organisation's own details
// (studio_settings) exactly as before.
//
// ⚠ THE ENTITY IS THE ISSUING BUSINESS'S, NOT THE VENUE'S. Every business may open every venue
// (lib/venues/access.ts), so an entity stored on the venue row would print the venue owner's ח.פ on a
// guest studio's invoice — another taxpayer's books. The mapping is (organisation, venue) → entity,
// written by the organisation that issues, for any venue it works at, owned or shared.
//
// ⚠ EACH ENTITY HAS ITS OWN NUMBERING. Every legal entity is a separate taxpayer keeping its own books
// (הוראות ניהול ספרים), so its documents run in their own consecutive series — a series shared by two
// entities would leave gaps in each one's books. The entity is carried in the SERIES name
// (`seriesOf`), so the counter, its row lock and the unique (organisation, series, number) index that
// already guaranteed "no gaps, no duplicates" now guarantee it per entity, unchanged.
// docs/decisions/billing.md, "Legal entity per venue".
import type { BusinessSettings } from "@/lib/settings/types";
import { latestLiveOrder } from "./rules";
import { DOCUMENT_KINDS, VAT_STATUSES, type BillingDocument, type DocumentIssuer, type DocumentKind, type IssuerLetterhead, type VatStatus } from "./types";

export interface LegalEntity {
  id: string;
  name: string;
  vatStatus: VatStatus;
  /** ע.מ / ח.פ / מספר שותפות — nine digits. */
  number: string;
  address: string;
  /** Blank = the studio's own phone/email/logo are printed (contact and brand, not identity). */
  phone: string;
  email: string;
  logoUrl?: string;
  /** NEVER falls back to the studio's: a payment request for a company must not send the client to a
   *  partnership's account. Blank = the request prints no bank details. */
  bankDetails: string;
  /** The venues this business bills under it. */
  venueIds: string[];
}

/** What a form hands the save — everything but the id and the venues (set on their own). */
export type LegalEntityInput = Omit<LegalEntity, "id" | "venueIds">;

// ── Series ───────────────────────────────────────────────────────────────────────────────────────

const SEP = "@";

/** The series a document of `kind` takes its number from: the kind alone for the organisation's own
 *  details (every series issued before EVE-136 is one of these), `kind@entityId` for an entity. */
export function seriesOf(kind: DocumentKind, entityId?: string): string {
  return entityId ? `${kind}${SEP}${entityId}` : kind;
}

/** The entity a series belongs to; undefined for the organisation's own. */
export function seriesEntity(series: string): string | undefined {
  const at = series.indexOf(SEP);
  return at < 0 ? undefined : series.slice(at + 1) || undefined;
}

/** The kind a series numbers. */
export function seriesKind(series: string): DocumentKind | undefined {
  const at = series.indexOf(SEP);
  const kind = (at < 0 ? series : series.slice(0, at)) as DocumentKind;
  return DOCUMENT_KINDS.includes(kind) ? kind : undefined;
}

// ── The issuer ───────────────────────────────────────────────────────────────────────────────────

type IssuerSettings = Pick<BusinessSettings, "businessName" | "vatStatus" | "businessNumber" | "address" | "phone" | "email" | "logoUrl" | "bankDetails">;

/** The organisation's own details as a document's issuer. */
export function issuerFromSettings(s: IssuerSettings): DocumentIssuer {
  return {
    name: s.businessName,
    vatStatus: s.vatStatus,
    number: s.businessNumber,
    address: s.address,
    phone: s.phone,
    email: s.email,
    logoUrl: s.logoUrl || undefined,
    bankDetails: s.bankDetails,
  };
}

/** An entity as a document's issuer. The legal identity — name, standing, number, address, bank — is
 *  the entity's alone; the phone, email and logo fall back to the studio's when the entity has none
 *  (the same people answer the phone, and one studio's logo may front several entities). */
export function issuerFromEntity(e: LegalEntity, s: IssuerSettings): DocumentIssuer {
  return {
    entityId: e.id,
    name: e.name,
    vatStatus: e.vatStatus,
    number: e.number,
    address: e.address,
    phone: e.phone || s.phone,
    email: e.email || s.email,
    logoUrl: e.logoUrl || s.logoUrl || undefined,
    bankDetails: e.bankDetails,
  };
}

/** An issuer as a letterhead — everything a page prints at its head, never the bank account (the
 *  quote and the crew sheets; crew never sees the money). An ALLOWLIST, not "all but the bank": a
 *  field added to DocumentIssuer later stays out until it is named here. */
export function letterheadOf(i: DocumentIssuer | IssuerLetterhead): IssuerLetterhead {
  return {
    ...(i.entityId ? { entityId: i.entityId } : {}),
    name: i.name,
    vatStatus: i.vatStatus,
    number: i.number,
    address: i.address,
    phone: i.phone,
    email: i.email,
    ...(i.logoUrl ? { logoUrl: i.logoUrl } : {}),
  };
}

/** The entity an event is billed under: its venue's, when this business named one, else none. */
export function entityForVenue(entities: readonly LegalEntity[], venueId: string | undefined): LegalEntity | undefined {
  return venueId ? entities.find((e) => e.venueIds.includes(venueId)) : undefined;
}

/**
 * Whose books an event's NEXT document goes into — an entity id, or undefined for the organisation's
 * own details.
 *
 * ⚠ DECIDED ONCE PER EVENT, by its live order. The client contracted with whoever issued the order,
 * so every receipt, invoice and request after it is that issuer's, even if the venue's entity is
 * changed later or the event moves hall — otherwise one sale is split across two taxpayers' books.
 * A credit note or a receipt against an invoice goes further and follows THAT invoice (`against`):
 * only the issuer of an invoice may correct or settle it. Before any order, the venue's current
 * choice (`mapped`) decides.
 */
export function entityIdForEvent(
  docs: readonly (Pick<BillingDocument, "kind" | "status" | "series" | "issuedAt"> & { number?: number })[],
  mapped: string | undefined,
  against?: Pick<BillingDocument, "series">,
): string | undefined {
  if (against) return seriesEntity(against.series);
  // The SAME live order the ledger reads (rules.ts latestLiveOrder) — never a second ordering, or the
  // balance and the issuer could come from two taxpayers' books.
  const order = latestLiveOrder(docs);
  return order ? seriesEntity(order.series) : mapped;
}

/** The studio's settings with an issuer's legal identity laid over them — what the quote and a
 *  document page print. Brand fields (instagram, signature, owner, בס״ד, the direction) are untouched.
 *  No issuer = the settings as they are. A LETTERHEAD (no bank) prints no bank account — never the
 *  studio's own in its place. */
export function withIssuer<S extends IssuerSettings>(settings: S, issuer: DocumentIssuer | IssuerLetterhead | undefined): S {
  if (!issuer) return settings;
  return {
    ...settings,
    businessName: issuer.name,
    vatStatus: issuer.vatStatus,
    businessNumber: issuer.number,
    address: issuer.address,
    phone: issuer.phone,
    email: issuer.email,
    logoUrl: issuer.logoUrl,
    bankDetails: "bankDetails" in issuer ? issuer.bankDetails : "",
  };
}

// ── Validation ───────────────────────────────────────────────────────────────────────────────────

/** Digits only — "51-234567-8" and "512345678" are one number. */
export const digitsOf = (v: string): string => v.replace(/\D/g, "");

const text = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** A form's input, cleaned as if a browser chose it. The logo is checked for ownership by the action
 *  (ownedFileUrl), not here. */
export function cleanEntityInput(v: unknown): LegalEntityInput {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  const status = VAT_STATUSES.includes(o.vatStatus as VatStatus) ? (o.vatStatus as VatStatus) : "licensed";
  return {
    name: text(o.name, 120),
    vatStatus: status,
    number: digitsOf(text(o.number, 20)),
    address: text(o.address, 300),
    phone: text(o.phone, 40),
    email: text(o.email, 120),
    logoUrl: text(o.logoUrl, 1000) || undefined,
    bankDetails: text(o.bankDetails, 500),
  };
}

/** Why an entity may not be saved, or null. `ownNumber` is the organisation's own ע.מ/ח.פ; `others`
 *  the business's other entities (the one being edited excluded). */
export function entityProblem(e: LegalEntityInput, ownNumber: string, others: readonly Pick<LegalEntity, "number">[]): string | null {
  if (!e.name) return "חסר שם הישות";
  if (!/^\d{9}$/.test(e.number)) return "מספר ע.מ / ח.פ הוא תשע ספרות";
  // One taxpayer, one series: an entity with the business's own number would split its books in two.
  if (digitsOf(ownNumber) === e.number) return "זה מספר העסק עצמו - מסמכים בפרטי העסק אינם צריכים ישות נפרדת";
  if (others.some((o) => o.number === e.number)) return "כבר קיימת ישות עם המספר הזה";
  return null;
}

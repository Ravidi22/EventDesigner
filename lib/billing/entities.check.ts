// npm run check:billing-entities — the self-check of ./entities.ts (EVE-136), kept beside it so it never
// ships in the browser bundle.
import { cleanEntityInput, entityIdForEvent, entityProblem, issuerFromEntity, issuerFromSettings, seriesEntity, seriesKind, seriesOf, withIssuer, type LegalEntity } from "./entities";
import { frozenText } from "./rules";
import type { BillingDocument, VatStatus } from "./types";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

const E = "11111111-2222-4333-8444-555555555555";
const F = "66666666-7777-4888-8999-000000000000";

// ── Series: one per kind per issuer, and the old ones unchanged ──
assert(seriesOf("tax_invoice") === "tax_invoice", "the business's own series is the kind alone — every series before EVE-136");
assert(seriesOf("tax_invoice", E) === `tax_invoice@${E}`, "an entity's series names it");
assert(seriesEntity(seriesOf("receipt", E)) === E && seriesEntity("receipt") === undefined, "the entity is read back off the series");
assert(seriesKind(seriesOf("credit", E)) === "credit" && seriesKind("order") === "order", "so is the kind");
assert(seriesKind("nonsense@x") === undefined && seriesKind("") === undefined, "a made-up series has no kind");
assert(seriesOf("order", E) !== seriesOf("order", F) && seriesOf("order", E) !== seriesOf("order"), "two issuers never share a series");

// ── Whose books an event's next document goes into ──
type D = Pick<BillingDocument, "kind" | "status" | "series" | "issuedAt">;
const order = (series: string, issuedAt: number, status: D["status"] = "issued"): D => ({ kind: "order", status, series, issuedAt });
assert(entityIdForEvent([], E) === E, "no order yet: the venue's entity");
assert(entityIdForEvent([], undefined) === undefined, "no order, no entity: the business's own");
assert(entityIdForEvent([order("order", 1)], E) === undefined, "an order issued under the business's own details keeps the event there, even after the venue moved to an entity");
assert(entityIdForEvent([order(seriesOf("order", F), 1)], E) === F, "an order under one entity keeps the event there, whatever the venue says now");
assert(entityIdForEvent([order(seriesOf("order", F), 1, "superseded"), order(seriesOf("order", E), 2)], undefined) === E, "the LIVE order decides, not a superseded one");
assert(entityIdForEvent([order(seriesOf("order", F), 1, "cancelled")], E) === E, "a cancelled order decides nothing");
assert(entityIdForEvent([order(seriesOf("order", F), 1)], undefined, { series: "tax_invoice_receipt" }) === undefined, "a credit or receipt follows ITS invoice's issuer, not the order's");
assert(entityIdForEvent([], E, { series: seriesOf("tax_invoice", F) }) === F, "…an entity's invoice is credited by that entity");

// ── The issuer ──
const settings = {
  businessName: "סטודיו רונית",
  vatStatus: "licensed" as VatStatus,
  businessNumber: "012345678",
  address: "הרצל 1",
  phone: "050-0000000",
  email: "studio@example.test",
  logoUrl: "https://files/logo.png",
  bankDetails: "בנק הסטודיו",
  instagram: "ronit",
};
const entity: LegalEntity = { id: E, name: "אמרה — שותפות", vatStatus: "partnership", number: "551234567", address: "המושבה 3", phone: "", email: "", bankDetails: "", venueIds: [] };
const byEntity = issuerFromEntity(entity, settings);
assert(byEntity.entityId === E && byEntity.name === entity.name && byEntity.number === entity.number && byEntity.vatStatus === "partnership", "the legal identity is the entity's");
assert(byEntity.phone === settings.phone && byEntity.email === settings.email && byEntity.logoUrl === settings.logoUrl, "contact and logo fall back to the studio's");
assert(byEntity.bankDetails === "", "the bank NEVER falls back: a company's payment request must not send money to the studio's account");
assert(issuerFromSettings(settings).entityId === undefined && issuerFromSettings(settings).name === settings.businessName, "the business's own details as an issuer");

const printed = withIssuer(settings, byEntity);
assert(printed.businessName === entity.name && printed.businessNumber === entity.number && printed.vatStatus === "partnership" && printed.address === entity.address, "the letterhead takes the entity's identity");
assert(printed.instagram === "ronit", "the brand stays the studio's");
assert(withIssuer(settings, undefined) === settings, "no issuer: the settings untouched");

// ── Input and refusals ──
const clean = cleanEntityInput({ name: "  חברה  ", vatStatus: "llc", number: "51-234567-8", logoUrl: 7 });
assert(clean.name === "חברה" && clean.number === "512345678" && clean.vatStatus === "licensed" && clean.logoUrl === undefined, "input is cleaned as if a browser chose it");
assert(cleanEntityInput(null).name === "", "garbage is an empty entity, not a crash");
const ok = { ...clean, name: "חברה" };
assert(entityProblem(ok, "012345678", []) === null, "a whole entity passes");
assert(entityProblem({ ...ok, name: "" }, "", []) !== null, "a name is required");
assert(entityProblem({ ...ok, number: "12345678" }, "", []) !== null, "the number is nine digits");
assert(entityProblem(ok, "51-2345678", []) !== null, "the business's own number is refused — one taxpayer, one series");
assert(entityProblem(ok, "", [{ number: "512345678" }]) !== null, "two entities never share a number");

// ── The hash: unchanged for a document without an issuer ──
const doc = {
  eventId: "e",
  kind: "order",
  series: "order",
  number: 1,
  issuedAt: 1,
  documentDate: "2026-12-20",
  customer: { name: "c", address: "a" },
  lines: [],
  totals: { beforeDiscount: 0, discount: 0, net: 0, vatRate: 0.18, vat: 0, gross: 0, currency: "₪", pricesIncludeVat: true },
  note: "",
} as unknown as BillingDocument;
const old = frozenText(doc);
assert(!old.includes("issuer") && old === frozenText({ ...doc, issuer: undefined }), "a document from before the issuer hashes as it always did");
assert(frozenText({ ...doc, issuer: byEntity }) !== old, "the issuer is in the hash of a document that has one");

console.log("check:billing-entities — ok");

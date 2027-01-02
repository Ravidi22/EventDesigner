// The two sides of the isolation test (EVE-23): everything "A" owns, built through the real actions as
// A's own people, and the "B" businesses that will try to reach it.
//
// A's side is a studio with a venue, an event and everything that hangs off one — a drawing, a quote,
// a billing document, a client and her proposal, crew, gallery, procurement, an order to a linked
// supplier — plus that supplier (a published and a private product) and a venue owner (a booking,
// a menu, a designer invitation to studio A). B's side is one business of each kind, and a client of
// B's own event.
//
// Throwaway: every organisation is minted here and deleted in `cleanup`, by organisation, in an order
// the foreign keys accept. Names carry "(בדיקת בידוד)" so a leftover is obvious.
import { mkdirSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { eq, inArray, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { actAsUserForScript } from "@/lib/auth/session";
import { emptyStructure } from "@/lib/venues/structure";
import type { Zone } from "@/lib/venues/zone";
import { saveProduct } from "@/lib/catalog/actions";
import type { Product } from "@/lib/catalog/types";
import { fetchEvents, saveEvent } from "@/lib/events/actions";
import type { EventSummary } from "@/lib/events/types";
import { saveDocument } from "@/lib/studio/actions";
import { issueQuote } from "@/lib/quotes/actions";
import { writeQuoteDraft } from "@/lib/quotes/draft-write";
import { DEFAULT_LAYOUT } from "@/lib/quotes/layout";
import { issueOrder } from "@/lib/billing/actions";
import { defaultSchedule } from "@/lib/billing/rules";
import { saveLegalEntity, setVenueEntity } from "@/lib/billing/entity-actions";
import { saveAppointment } from "@/lib/appointments/actions";
import type { Appointment } from "@/lib/appointments/types";
import { saveImage, savePresentation, toggleLike } from "@/lib/gallery/actions";
import type { GalleryImage, Presentation } from "@/lib/gallery/types";
import { saveExpense, saveSupplier } from "@/lib/suppliers/actions";
import type { Expense, Supplier } from "@/lib/suppliers/types";
import { fetchOrders, sendOrder } from "@/lib/orders/actions";
import { recordExport, saveSpare } from "@/lib/outputs/actions";
import { mintSceneLink, saveSceneSettings } from "@/lib/scene/actions";
import { saveSketchTemplate } from "@/lib/studio/sketch-actions";
import { saveLibraryItem } from "@/lib/catalog/library-actions";
import { setEventCrew } from "@/lib/production/actions";
import { inviteMember } from "@/lib/team/actions";
import { shareEventWithClient } from "@/lib/events/client-actions";
import { addComment } from "@/lib/comments/actions";
import { saveClientAccess } from "@/lib/client-portal/access-actions";
import { NO_ACCESS } from "@/lib/client-portal/access";
import { saveProposal, startProposal, submitProposal } from "@/lib/client-portal/actions";
import { fetchPendingProposals } from "@/lib/proposals/actions";
import { saveBooking } from "@/lib/hosting/actions";
import { emptyHosting } from "@/lib/hosting/types";
import { saveDish, saveMenuPackage } from "@/lib/menus/actions";
import type { Dish, MenuPackage } from "@/lib/menus/types";
import { acceptLinkInvite, inviteDesigner } from "@/lib/event-links/actions";
import type { DesignDocumentContent } from "@/lib/design-document/types";
import { fetchVenues } from "@/lib/venues/actions";
import type { Venue } from "@/lib/venues/types";
import { issuePaymentRequest, recordPayment } from "@/lib/billing/actions";
import { addToCatalog } from "@/lib/marketplace/actions";
import { saveCheckpointOffsets, saveMeetingFlow, saveStageRules, saveSetupRules, fetchMeetingFlow } from "@/lib/settings/actions";
import { addSavedColour } from "@/lib/colour/actions";
import { fetchGuestList, importGuests, seatGuests } from "@/lib/seating/actions";
import { refsOf, stable } from "./judge";

export type Actor = "studioB" | "supplierB" | "venueB" | "clientB";

export interface Fixture {
  // ── A's side ──
  /** An AI app A's owner connected to A (Settings › חיבורי AI). */
  aiClientId: string;
  orgA: string;
  orgS: string;
  orgV: string;
  ownerA: string;
  ownerAEmail: string;
  memberA: string;
  pendingMemberA: string;
  supplierUserS: string;
  venueUserV: string;
  clientC: string;
  venueId: string;
  zoneId: string;
  grantId: string;
  eventId: string;
  event: EventSummary;
  linkedEventId: string;
  bookingEventId: string;
  booking: EventSummary;
  linkId: string;
  product: Product;
  productId: string;
  variantId: string;
  publicProductS: string;
  publicVariantS: string;
  /** A uuid written into A's rows that carry no id of their own (the quote draft's palette note), so
   *  a leak of one is still seen by the judge. */
  marker: string;
  privateProductS: string;
  appointment: Appointment;
  image: GalleryImage;
  presentation: Presentation;
  supplier: Supplier;
  expense: Expense;
  orderId: string;
  billingDocId: string;
  proposalId: string;
  /** A comment A's owner pinned to the main event's sketch, and one A's client pinned to the draft event's. */
  commentId: string;
  clientCommentId: string;
  sceneLinkId: string;
  sketchTemplateId: string;
  /** A finish in A's library (part shapes Plan 8). */
  libraryItemId: string;
  notificationIds: string[];
  dish: Dish;
  pkg: MenuPackage;
  fileKey: string;
  filePath: string;
  /** A LOGO of A's (kind `logo`): the letterhead takes only a file uploaded as its own picture (EVE-173). */
  logoKey: string;
  logoPath: string;
  // ── targets the positive control needs: each a thing A itself COULD act on (round-1 review) ──
  /** A tax invoice-receipt (a payment recorded), to credit. */
  invoiceId: string;
  /** An unsent payment request, cancellable in place. */
  paymentRequestId: string;
  /** A's marketplace copy of the supplier's published row — whose source price has since moved. */
  copyProductId: string;
  /** A's events by what hangs off them: a DRAFT proposal (to save and send), another draft (to
   *  discard), a SENT proposal (to withdraw), and a bare event (no drawing, no billing: to seed, delete). */
  draftEventId: string;
  discardEventId: string;
  withdrawEventId: string;
  bareEventId: string;
  /** A venue of A's with no events on it, to delete; A's main venue as the client holds it. */
  spareVenueId: string;
  /** Inquiries from A's public form: to set aside, to delete, to open as an event. */
  inquiryId: string;
  deleteInquiryId: string;
  openInquiryId: string;
  /** A's legal entities (EVE-136): one to edit, one with no documents to delete. A's main venue is
   *  billed under the first — A's events there with an order stay under A's own details (their order
   *  was), and `entityEventId`, an event there with no order yet, is the entity's. */
  entityId: string;
  spareEntityId: string;
  entityEventId: string;
  venue: Venue;
  /** A's guest list on its main event (EVE-213): a party of four with no table, one seated at the
   *  drawing's table, one to delete, and their category. The event linked to V's evening has one too. */
  guestId: string;
  seatedGuestId: string;
  spareGuestId: string;
  guestGroupId: string;
  /** …and on the event her draft is on, where A's client stays an editor: the main event's own cases
   *  make her a viewer there. */
  clientGuestId: string;
  clientGroupId: string;
  /** V's invitations to A: one pending (to accept, then V cancels its evening), one pending (to
   *  decline); V's booking of the first; a booking with no designer yet (to invite one). */
  pendingLinkId: string;
  pendingBookingId: string;
  declineLinkId: string;
  freeBookingId: string;
  // ── B's side ──
  orgB: string;
  orgB2: string;
  orgB3: string;
  users: Record<Actor, string>;
  eventB: string;
  // ── for the judge ──
  aOrgs: string[];
  aIds: string[];
  /** A's private TEXT: the marker on its private names, and its people's email addresses. */
  aText: string[];
  /** A's ids every business may see BY DESIGN: its venues and their zones (every business opens every
   *  venue's plan since 2026-10-30). Neither the judge nor the B-side scan counts them. */
  shared: string[];
}

const TAG = "(בדיקת בידוד)";
const ISO = (d: Date) => d.toISOString().slice(0, 10);

function square(x: number) {
  return [
    { x, y: 0 },
    { x: x + 10000, y: 0 },
    { x: x + 10000, y: 8000 },
    { x, y: 8000 },
  ];
}

function anEvent(id: string, name: string, extra: Partial<EventSummary> = {}): EventSummary {
  return {
    id,
    clientName: `${name} ${TAG}`,
    phone: "050-0000000",
    date: "2027-06-01",
    zoneIds: [],
    zonesLabel: "",
    guests: 120,
    step: 0,
    createdAt: Date.now(),
    ...extra,
  } as EventSummary;
}

function aProduct(name: string, extra: Partial<Product> = {}): Product {
  return {
    id: randomUUID(),
    name: `${name} ${TAG}`,
    category: "tablecloths",
    layer: "table",
    dimensions: { widthMm: 3200, depthMm: 3200, heightMm: 5 },
    unitPrice: 45,
    styleTags: [],
    variants: [{ id: randomUUID(), name: "זהב", swatch: "#c9a227" }],
    ...extra,
  } as Product;
}

/** Throw if an action answered with an error while SEEDING — a broken fixture proves nothing. */
function ok<T>(value: T | { error: string }, what: string): T {
  if (value && typeof value === "object" && "error" in value && typeof (value as { error: unknown }).error === "string") {
    throw new Error(`fixture: ${what} - ${(value as { error: string }).error}`);
  }
  return value as T;
}

const step = (name: string) => {
  if (process.env.ISOLATION_DEBUG) console.log(`seed: ${name}`);
};

export async function seed(): Promise<Fixture> {
  const database = db();
  const stamp = Date.now();
  const mail = (who: string) => `isolation-${who}-${stamp}@example.test`;
  const id = () => randomUUID();
  const marker = randomUUID();
  /** On A's PRIVATE records only — shared things (a venue, an organisation's name, a published row)
   *  carry none — so a leak of one shows even when no id comes back with it (round-1 review). LETTERS only: a run of
   *  eight digits that opens with 0 is a phone to lib/seating/contacts.ts, which took the marker off a guest's
   *  name, and one run in four hundred failed for it. */
  const M = marker.slice(0, 8).replace(/\d/g, (d) => "ghijklmnop"[Number(d)]);

  const orgA = id(), orgS = id(), orgV = id(), orgB = id(), orgB2 = id(), orgB3 = id();
  await database.insert(schema.organizations).values([
    { id: orgA, name: `סטודיו א ${TAG}`, kind: "studio" },
    { id: orgS, name: `ספק א ${TAG}`, kind: "supplier" },
    { id: orgV, name: `אולם א ${TAG}`, kind: "venue" },
    { id: orgB, name: `סטודיו ב ${TAG}`, kind: "studio" },
    { id: orgB2, name: `ספק ב ${TAG}`, kind: "supplier" },
    { id: orgB3, name: `אולם ב ${TAG}`, kind: "venue" },
  ]);
  await database.insert(schema.studioSettings).values([
    { organizationId: orgA, businessName: `סטודיו א ${TAG}`, businessNumber: "123456789", address: "רחוב א 1", vatRate: "0.18", pricesIncludeVat: true },
    { organizationId: orgB, businessName: `סטודיו ב ${TAG}`, businessNumber: "987654321", address: "רחוב ב 2", vatRate: "0.18", pricesIncludeVat: true },
  ]);

  const ownerA = id(), memberA = id(), supplierUserS = id(), venueUserV = id();
  const ownerB = id(), supplierUserB = id(), venueUserB = id();
  const person = (uid: string, org: string, who: string, role: "owner" | "designer") =>
    ({ id: uid, organizationId: org, kind: "studio" as const, email: mail(who), name: who, role, state: "active" as const });
  await database.insert(schema.users).values([
    person(ownerA, orgA, "owner-a", "owner"),
    person(memberA, orgA, "member-a", "designer"),
    person(supplierUserS, orgS, "supplier-s", "owner"),
    person(venueUserV, orgV, "venue-v", "owner"),
    person(ownerB, orgB, "owner-b", "owner"),
    person(supplierUserB, orgB2, "supplier-b", "owner"),
    person(venueUserB, orgB3, "venue-b", "owner"),
  ]);
  // A's owner approved an AI app for A (the owner: an earlier control removes A's member, and the
  // consent would go with them) (EVE-117 step 6): the connection Settings › חיבורי AI lists
  // and ends. Written as Better Auth writes it — the consent's reference is the business.
  const aiClientId = `isolation-ai-${stamp}`;
  await database.insert(schema.oauthClients).values({ clientId: aiClientId, name: "Isolation AI", redirectUris: ["https://ai.example.test/cb"], tokenEndpointAuthMethod: "none" });
  await database.insert(schema.oauthConsents).values({ clientId: aiClientId, userId: ownerA, referenceId: orgA, scopes: ["catalog:read", "catalog:write"] });

  step("supplier catalog");
  // ── the supplier's catalog: one published row, one private ──
  actAsUserForScript(supplierUserS);
  const publicS = aProduct("מפה מפורסמת", { visibility: "public" } as Partial<Product>);
  const privateS = aProduct(`מפה פרטית ${M}`, { visibility: "private" } as Partial<Product>);
  ok(await saveProduct(publicS), "the supplier's public row");
  ok(await saveProduct(privateS), "the supplier's private row");

  step("studio A venue");
  // ── studio A ──
  actAsUserForScript(ownerA);
  // Inserted as lib/event-links/verify.ts does: the venue actions are the CASES here, not the seed.
  const venueId = id();
  const zone = { id: id(), venueId, name: `אולם ${TAG}`, kind: "hall", source: { type: "region", boundary: square(0) }, ceilingHeightMm: 0 } as unknown as Zone;
  await database.insert(schema.venues).values({ id: venueId, organizationId: orgA, name: `מתחם ${TAG}`, plan: { mmPerUnit: 1 } } as never);
  await database.insert(schema.venueStructures).values({ venueId, organizationId: orgA, structure: emptyStructure() } as never);
  await database.insert(schema.zones).values({ id: zone.id, organizationId: orgA, venueId, name: zone.name, kind: zone.kind, source: zone.source, ceilingHeightMm: 0 } as never);

  step("A product");
  // The shade's name carries the marker too: the catalog's shade list has no id to give a leak away.
  const product = aProduct(`מפת קטיפה ${M}`, { variants: [{ id: id(), name: `זהב ${M}`, swatch: "#c9a227" }] } as Partial<Product>);
  ok(await saveProduct(product), "A's product");
  const variantId = product.variants![0].id;
  // A table row, placed under its own id: a client's proposal can only move TABLES.
  const table = aProduct(`שולחן עגול ${M}`, { category: "tables", layer: "floor", dimensions: { widthMm: 1800, depthMm: 1800, heightMm: 750 }, variants: [] } as Partial<Product>);
  ok(await saveProduct(table), "A's table row");

  step("A event");
  const eventId = id();
  await saveEvent(anEvent(eventId, `אירוע א ${M}`, { venueId, zoneIds: [zone.id] } as Partial<EventSummary>));
  const drawing = (x: number) =>
    ({
      calibration: { mmPerUnit: 1 },
      tables: [{ id: "t-1", type: table.name, variantId: table.id, number: 1, position: { x, y: 0 }, rotation: 0, diameterMm: 1800, seats: 10 }],
      placements: [{ id: id(), variantId, layer: "floor", quantity: 1, position: { x: 1000, y: 1000 }, rotation: 0, scale: 1 }],
    }) as unknown as DesignDocumentContent;
  const content = drawing(0);
  await saveDocument(eventId, content);
  step("quote");
  // No draft yet (""): issuing writes the first one, with the layout it issues.
  const quoted = await issueQuote(eventId, { layout: { ...DEFAULT_LAYOUT, finalPrice: 11800, paletteNote: `סימון ${M}` }, total: 11800, discount: 0 } as never, "");
  if (quoted.conflict) throw new Error("fixture: A's quote was not issued (its draft had moved)");

  // The plain writer, last-write-wins: saveQuoteDraft takes a revision, and this draft is the first.
  await writeQuoteDraft(orgA, eventId, { ...DEFAULT_LAYOUT, paletteNote: `סימון ${marker}` });
  step("inquiries");
  // What three couples sent A's public form: one to set aside, one to delete, one to open as an event.
  const [inquiryId, deleteInquiryId, openInquiryId] = [id(), id(), id()];
  await database.insert(schema.inquiryForms).values({ organizationId: orgA, code: `a${Array.from(id().replace(/[^2-9a-f]/g, "")).slice(0, 9).join("")}`.padEnd(10, "x"), enabled: true, productIds: [product.id] });
  await database.insert(schema.inquiries).values(
    [inquiryId, deleteInquiryId, openInquiryId].map((i) => ({ id: i, organizationId: orgA, name: `זוג ${M}`, phone: "050-2222222", guests: 120, picks: [{ productId: product.id, name: product.name }] })),
  );

  step("billing order");
  const today = ISO(new Date());
  const line = { key: "design", label: "עיצוב", quantity: 1, unit: "unit" as const, unitPrice: 11800, total: 11800 };
  const order = ok(
    await issueOrder(eventId, { customer: { name: "לקוח א", address: "רחוב 2", number: "012345678" }, lines: [line], schedule: defaultSchedule(11800, "2027-06-01", today) } as never),
    "A's billing order",
  );
  const billingDocId = (order as { id: string }).id;
  const paid = ok(await recordPayment(eventId, { payment: { means: "transfer", amount: 1000, date: today }, label: "מקדמה" } as never), "A's payment");
  const invoiceId = (paid as { id: string }).id;
  const requested = ok(await issuePaymentRequest(eventId, { amount: 2000, dueDate: "2027-05-01", label: "תשלום שני" } as never), "A's payment request");
  const paymentRequestId = (requested as { id: string }).id;

  step("appointment");
  const appointment: Appointment = { id: id(), eventId, clientName: `פגישה ${TAG} ${M}`, phone: "050-0000000", date: "2027-01-10", time: "10:00", durationMin: 60, kind: "consultation", note: "", createdAt: Date.now() };
  await saveAppointment(appointment);

  step("gallery");
  const image: GalleryImage = { id: id(), name: `תמונה ${TAG} ${M}`, productId: product.id, productName: product.name };
  await saveImage(image);
  const presentation: Presentation = { id: id(), name: `מצגת ${TAG} ${M}`, imageIds: [image.id], createdAt: Date.now() };
  await savePresentation(presentation);
  await toggleLike(eventId, image.id);

  step("supplier + expense");
  const supplier: Supplier = { id: id(), name: `ספק של א ${TAG} ${M}`, phone: "050-1111111" };
  await saveSupplier(supplier);
  await database.update(schema.suppliers).set({ linkedOrgId: orgS } as never).where(eq(schema.suppliers.id, supplier.id));
  const expense: Expense = { id: id(), supplierId: supplier.id, eventId, description: `הוצאה ${TAG} ${M}`, amount: 500, spentAt: today, paid: false };
  await saveExpense(expense);
  step("order");
  await sendOrder({ supplierId: supplier.id, windowFrom: "2027-05-01", windowTo: "2027-06-30", lines: [{ variantId, description: "מפות", quantity: 10, unitLabel: "יח׳", unitCost: 20 }] });
  const orderId = (await fetchOrders()).find((o) => o.supplierId === supplier.id)?.id;
  if (!orderId) throw new Error("fixture: A's order to its supplier was not written");

  step("export, spares, scene, sketch, library, crew, invite");
  await recordExport(eventId, "quote" as never);
  await saveSpare(eventId, variantId, 2);
  await saveSceneSettings(eventId, { tableware: false });
  const { links } = await mintSceneLink(eventId);
  const sceneLinkId = links[0]?.id;
  const sketches = ok(await saveSketchTemplate({ name: `סקיצה ${TAG} ${M}`, venueId, content }), "A's saved sketch");
  const sketchTemplateId = sketches[0]?.id;
  const library = ok(await saveLibraryItem({ name: `גימור ${TAG} ${M}`, data: { kind: "finish", finish: { colour: "#c9a227" } } }), "A's library finish");
  const libraryItemId = library[0]?.id;
  await setEventCrew(eventId, [memberA]);
  const invited = await inviteMember(`מוזמנת ${TAG} ${M}`, mail("pending-a"), "designer");
  const pendingMemberA = invited.members.find((m) => m.status === "invited")?.id;

  step("grant");
  const grantId = id();
  await database.insert(schema.venueGrants).values({ id: grantId, venueId, grantorOrgId: orgA, granteeOrgId: orgS, granteeEmail: mail("supplier-s"), granteeName: "ספק א", kind: "guest", role: "viewer", state: "active" } as never);
  // A's designer holds a MEMBER grant on A's venue, so the team list's venue count (fetchTeamLoad) has
  // something of A's to count — and B's answer something to leak.
  await database.insert(schema.venueGrants).values({ id: id(), venueId, grantorOrgId: orgA, granteeOrgId: orgA, granteeUserId: memberA, granteeEmail: mail("member-a"), granteeName: "חברת צוות א", kind: "member", role: "editor", state: "active" } as never);

  step("client + proposal");
  // A's client — an EDITOR, so her proposals are real — on four of A's events: the main one with a
  // SENT proposal (A's people answer it), one with a draft to save and send, one with a draft to
  // discard, one with a sent proposal to withdraw. Each drawing has a table she moves.
  const share = await shareEventWithClient(eventId, { name: `לקוחה ${TAG} ${M}`, email: mail("client-c"), role: "editor" as never });
  // The client reads the issued quote only once the studio shows prices (EVE-212).
  await saveClientAccess(eventId, { ...NO_ACCESS, prices: "quote" });
  const clientC = share.userId ?? share.clients[0]?.userId;
  if (!clientC) throw new Error(`fixture: A's client was not shared (${share.error ?? "no id"})`);
  await database.update(schema.users).set({ state: "active" }).where(eq(schema.users.id, clientC));
  const draftEventId = id(), discardEventId = id(), withdrawEventId = id();
  for (const [eid, name] of [[draftEventId, "טיוטה"], [discardEventId, "לביטול"], [withdrawEventId, "למשיכה"]] as const) {
    await saveEvent(anEvent(eid, `${name} ${M}`));
    await saveDocument(eid, content);
    await shareEventWithClient(eid, { name: `לקוחה ${TAG} ${M}`, email: mail("client-c"), role: "editor" as never });
  }
  // …and that last one has a quote nobody has answered, for her to approve (EVE-74): the main event is
  // confirmed by its order.
  await saveClientAccess(withdrawEventId, { ...NO_ACCESS, prices: "quote" });
  const unanswered = await issueQuote(withdrawEventId, { layout: DEFAULT_LAYOUT, total: 100, discount: 0 }, "");
  if (unanswered.conflict) throw new Error("fixture: the unanswered quote was not issued");
  actAsUserForScript(clientC);
  const propose = async (eid: string, send: boolean) => {
    const draft = await startProposal(eid);
    if ("error" in draft) throw new Error(`fixture: proposal - ${draft.error}`);
    const saved = ok(await saveProposal(eid, drawing(1500), draft.revision), "a client's proposal");
    if (send) ok(await submitProposal(eid, "נא לאשר", (saved as { revision: number }).revision), "sending a client's proposal");
  };
  await propose(eventId, true);
  await propose(withdrawEventId, true);
  await propose(draftEventId, false);
  await propose(discardEventId, false);
  const pin = async (eid: string) => {
    const threads = await addComment(eid, { at: { x: 10, y: 10 } }, `תגובה ${M}`);
    if ("error" in threads) throw new Error(`fixture: comment - ${threads.error}`);
    return threads.at(-1)!.id;
  };
  const clientCommentId = await pin(draftEventId);
  actAsUserForScript(ownerA);
  const commentId = await pin(eventId);
  const proposalId = (await fetchPendingProposals()).find((p) => p.eventId === eventId)?.id;

  step("venue V");
  // ── venue V: a booking, a menu, and studio A invited onto the evening ──
  actAsUserForScript(venueUserV);
  const bookingEventId = id();
  const booking = anEvent(bookingEventId, `הזמנה באולם ${M}`);
  await saveBooking(booking, emptyHosting());
  const dish: Dish = { id: id(), name: `מנה ${TAG} ${M}`, course: "main" as Dish["course"], description: "", tags: [], position: 0 };
  await saveDish(dish);
  const pkg: MenuPackage = { id: id(), name: `חבילה ${TAG} ${M}`, description: "", priceAdult: 300, priceChild: 150, priceVendor: 100, minGuests: 100, courses: [], extras: [] };
  await saveMenuPackage(pkg);
  const invite = async (booked: string) => (ok(await inviteDesigner(booked, mail("owner-a")), "V's invitation to studio A") as { id: string }).id;
  const evening = async (name: string) => {
    const eid = id();
    await saveBooking(anEvent(eid, `${name} ${M}`), emptyHosting());
    return eid;
  };
  const linkId = await invite(bookingEventId);
  const pendingBookingId = await evening("ערב ממתין");
  const pendingLinkId = await invite(pendingBookingId);
  const declineBookingId = await evening("ערב לסירוב");
  const declineLinkId = await invite(declineBookingId);
  const freeBookingId = await evening("ערב בלי מעצב");
  actAsUserForScript(ownerA);
  const accepted = ok(await acceptLinkInvite(linkId, null), "studio A accepting V's invitation");
  const linkedEventId = accepted.eventId;
  const event = (await fetchEvents()).find((e) => e.id === eventId)!;

  step("A's other targets");
  // A venue with no events (to delete), an event with no drawing and no billing (to seed and delete).
  const spareVenueId = id();
  await database.insert(schema.venues).values({ id: spareVenueId, organizationId: orgA, name: `מתחם נוסף ${TAG}`, plan: { mmPerUnit: 1 } } as never);
  await database.insert(schema.venueStructures).values({ venueId: spareVenueId, organizationId: orgA, structure: emptyStructure() } as never);
  // One automatic mail that went to A's client: what the event card lists (EVE-233).
  await database.insert(schema.clientMessageLog).values({ organizationId: orgA, eventId, kind: "guests", subjectKey: "2027-01-01", email: `to-${M}@example.test`, sentAt: new Date() });
  const venue = (await fetchVenues()).find((v) => v.id === venueId);
  if (!venue) throw new Error("fixture: A's venue is not on A's list");
  const bareEventId = id();
  await saveEvent(anEvent(bareEventId, `אירוע ריק ${M}`));
  // A's legal entities (EVE-136), and its MAIN venue (`venueId`) billed under the first — the events
  // there that already have an order stay under A's own details (the order fixes the issuer).
  const entities = ok(await saveLegalEntity(null, { name: `שותפות ${M}`, vatStatus: "partnership", number: "551234567", address: "רחוב 3" }), "A's legal entity");
  const withSpare = ok(await saveLegalEntity(null, { name: `חברה ${M}`, vatStatus: "company", number: "511234567" }), "A's second legal entity");
  const entityId = entities[0].id;
  const spareEntityId = withSpare.find((e) => e.id !== entityId)!.id;
  await setVenueEntity(venueId, entityId);
  const entityEventId = id();
  await saveEvent(anEvent(entityEventId, `אירוע בישות ${M}`, { venueId, zoneIds: [zone.id] } as Partial<EventSummary>));
  // A's copy of the supplier's published row — and then the supplier moves its price, so A has a
  // newer price to take.
  const copied = ok(await addToCatalog(publicS.id), "A's marketplace copy");
  const copyProductId = copied.productId;
  actAsUserForScript(supplierUserS);
  ok(await saveProduct({ ...publicS, unitPrice: 99 }), "the supplier's new price");
  actAsUserForScript(ownerA);
  // Settings no default answers: an outsider reading them must not see these.
  await saveStageRules({ railingAboveMm: 777, stairRiserMm: null, stairTreadMm: null });
  await saveCheckpointOffsets({ zones: 77 });
  await saveSetupRules({ quoteWaitDays: 23 });
  await addSavedColour({ hex: "#a1b2c3", name: "הזהב של א" });
  await saveMeetingFlow((await fetchMeetingFlow()).filter((s) => s !== "gallery"));

  step("guest lists");
  const party = (name: string, count: number) => ({ name: `${name} ${M}`, count, group: `משפחה ${M}`, side: "צד הכלה", meal: "vegan", note: "", update: null });
  ok(await importGuests(eventId, [party("משפחת כהן", 4), party("דני לוי", 2), party("רות", 1)]), "A's guest list");
  ok(await importGuests(linkedEventId, [party("משפחת לוי", 3)]), "the linked event's guest list");
  const guestList = await fetchGuestList(eventId);
  const [guestId, seatedGuestId, spareGuestId] = guestList.guests.map((g) => g.id);
  const guestGroupId = guestList.groups[0].id;
  ok(await seatGuests(eventId, [seatedGuestId], "t-1"), "seating A's guest");
  const linkedList = await fetchGuestList(linkedEventId);
  ok(await importGuests(draftEventId, [party("משפחת גל", 3)]), "the guest list A's client edits");
  const clientList = await fetchGuestList(draftEventId);
  const clientGuestId = clientList.guests[0].id;
  const clientGroupId = clientList.groups[0].id;

  step("file");
  // A file of A's on the local driver (the run has no bucket).
  const fileKey = `${orgA}/gallery/${id()}.jpg`;
  const filePath = resolve(process.cwd(), ".uploads", fileKey);
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
  const logoKey = `${orgA}/logo/${id()}.png`;
  const logoPath = resolve(process.cwd(), ".uploads", logoKey);
  mkdirSync(dirname(logoPath), { recursive: true });
  writeFileSync(logoPath, Buffer.from([0x89, 0x50, 0x4e, 0x47]));

  step("B side");
  // ── B's side: its own event and its own client ──
  actAsUserForScript(ownerB);
  const eventB = id();
  await saveEvent(anEvent(eventB, "אירוע ב"));
  const shareB = await shareEventWithClient(eventB, { name: `לקוח ב ${TAG}`, email: mail("client-b") });
  const clientB = shareB.userId ?? shareB.clients[0]?.userId;
  if (!clientB) throw new Error("fixture: B's client was not shared");
  await database.update(schema.users).set({ state: "active" }).where(eq(schema.users.id, clientB));
  actAsUserForScript(null);

  const notificationIds = (
    await database.select({ id: schema.notifications.id }).from(schema.notifications).where(inArray(schema.notifications.organizationId, [orgA, orgS, orgV]))
  ).map((r) => r.id);

  const required = { pendingMemberA, sceneLinkId, sketchTemplateId, libraryItemId, proposalId };
  for (const [name, value] of Object.entries(required)) if (!value) throw new Error(`fixture: ${name} was not created`);

  // Every seeded row really exists — a seed call that failed quietly would make its cases vacuous.
  const expectRows: [string, string][] = [
    ["events", eventId], ["events", linkedEventId], ["events", bookingEventId], ["events", pendingBookingId], ["events", declineBookingId],
    ["events", freeBookingId], ["events", draftEventId], ["events", discardEventId], ["events", withdrawEventId], ["events", bareEventId],
    ["products", product.id], ["products", table.id], ["products", copyProductId], ["products", publicS.id], ["products", privateS.id],
    ["appointments", appointment.id], ["gallery_images", image.id], ["presentations", presentation.id], ["suppliers", supplier.id],
    ["expenses", expense.id], ["orders", orderId], ["billing_documents", billingDocId], ["billing_documents", invoiceId],
    ["billing_documents", paymentRequestId], ["venues", venueId], ["venues", spareVenueId], ["zones", zone.id], ["venue_grants", grantId],
    ["event_links", linkId], ["event_links", pendingLinkId], ["event_links", declineLinkId], ["menu_dishes", dish.id], ["menu_packages", pkg.id],
    ["scene_links", sceneLinkId!], ["sketch_templates", sketchTemplateId!], ["sketch_proposals", proposalId!], ["users", pendingMemberA!],
    ["guests", guestId], ["guests", seatedGuestId], ["guests", spareGuestId], ["guest_groups", guestGroupId], ["guests", clientGuestId], ["guest_groups", clientGroupId],
    ["inquiries", inquiryId], ["inquiries", deleteInquiryId], ["inquiries", openInquiryId], ["library_items", libraryItemId!], ["legal_entities", entityId], ["legal_entities", spareEntityId], ["events", entityEventId],
  ];
  for (const [table, rowId] of expectRows) {
    const found = (await database.execute(sql.raw(`select 1 from "${table}" where id = '${rowId}'`))) as unknown as unknown[];
    if (found.length !== 1) throw new Error(`fixture: ${table} ${rowId} was not written`);
  }
  const proposals = (await database.execute(sql.raw(`select event_id, status from sketch_proposals where event_id in ('${eventId}','${withdrawEventId}','${draftEventId}','${discardEventId}')`))) as unknown as { event_id: string; status: string }[];
  const statusOf = (eid: string) => proposals.find((p) => p.event_id === eid)?.status;
  if (statusOf(eventId) !== "submitted" || statusOf(withdrawEventId) !== "submitted" || statusOf(draftEventId) !== "draft" || statusOf(discardEventId) !== "draft") {
    throw new Error(`fixture: the client's proposals are not where the cases need them (${JSON.stringify(proposals)})`);
  }

  const aOrgs = [orgA, orgS, orgV];
  const aIds = [
    ...aOrgs,
    ownerA, memberA, pendingMemberA!, supplierUserS, venueUserV, clientC,
    venueId, zone.id, grantId, eventId, linkedEventId, bookingEventId, linkId,
    marker, product.id, variantId, table.id, publicS.id, publicS.variants![0].id, privateS.id, privateS.variants![0].id,
    appointment.id, image.id, presentation.id, supplier.id, expense.id, orderId, billingDocId,
    commentId, clientCommentId, proposalId!, sceneLinkId!, sketchTemplateId!, libraryItemId!, dish.id, pkg.id, ...notificationIds,
    invoiceId, paymentRequestId, copyProductId, draftEventId, discardEventId, withdrawEventId, bareEventId,
    spareVenueId, pendingLinkId, pendingBookingId, declineLinkId, declineBookingId, freeBookingId,
    entityId, spareEntityId, entityEventId, inquiryId, deleteInquiryId, openInquiryId,
    guestId, seatedGuestId, spareGuestId, guestGroupId, clientGuestId, clientGroupId, ...linkedList.guests.map((g) => g.id), ...linkedList.groups.map((g) => g.id),
    ...proposals.map((p) => p.event_id),
  ];

  return {
    aiClientId,
    guestId, seatedGuestId, spareGuestId, guestGroupId, clientGuestId, clientGroupId,
    orgA, orgS, orgV, ownerA, ownerAEmail: mail("owner-a"), memberA, pendingMemberA: pendingMemberA!, supplierUserS, venueUserV, clientC,
    venueId, zoneId: zone.id, grantId, eventId, event, linkedEventId, bookingEventId, booking, linkId,
    product, productId: product.id, variantId, publicProductS: publicS.id, publicVariantS: publicS.variants![0].id, marker, privateProductS: privateS.id,
    appointment, image, presentation, supplier, expense, orderId, billingDocId,
    commentId, clientCommentId, proposalId: proposalId!, sceneLinkId: sceneLinkId!, sketchTemplateId: sketchTemplateId!, libraryItemId: libraryItemId!, notificationIds,
    dish, pkg, fileKey, filePath, logoKey, logoPath,
    invoiceId, paymentRequestId, copyProductId, draftEventId, discardEventId, withdrawEventId, bareEventId,
    spareVenueId, venue, pendingLinkId, pendingBookingId, declineLinkId, freeBookingId,
    entityId, spareEntityId, entityEventId, inquiryId, deleteInquiryId, openInquiryId,
    orgB, orgB2, orgB3, users: { studioB: ownerB, supplierB: supplierUserB, venueB: venueUserB, clientB }, eventB,
    aOrgs, aIds,
    aText: [M, ...["owner-a", "member-a", "pending-a", "supplier-s", "venue-v", "client-c"].map(mail)],
    shared: [venueId, spareVenueId, zone.id],
  };
}

/** Tables with no organization_id: which column ties a row to its owner's side. */
const OWNED_BY: Record<string, string[]> = {
  event_clients: ["event_id"],
  event_liked_images: ["event_id"],
  event_zones: ["event_id"],
  packing_spares: ["event_id"],
  presentation_images: ["presentation_id"],
  order_lines: ["order_id"],
  event_links: ["id", "venue_event_id", "studio_event_id"],
  organizations: ["id"],
  // An AI connection is its person's and its business's (reference_id) — lib/ai-connections/list.ts.
  oauth_consents: ["user_id", "reference_id"],
  oauth_access_tokens: ["user_id", "reference_id"],
  oauth_refresh_tokens: ["user_id", "reference_id"],
};

/**
 * A fingerprint of everything on A's side: every row owned by A's organisations, and the link rows that
 * hang off A's events, orders and presentations. A grant on A's venue is A's too — except a VIEWER
 * grant one of B's businesses gave itself by following the venue, which is open to everyone by design.
 *
 * And every reference the REST of the database holds to A's ids — B linking its own rows to A's product,
 * image or template changes nothing of A's and returns nothing, yet is a leak (round-1 review).
 */
export interface Snapshot {
  /** A fingerprint of A's side. */
  a: string;
  /** "<table> <row> → <A id>" for every row outside A's side that names one of A's ids. */
  bRefs: Set<string>;
}

export async function snapshot(f: Fixture): Promise<Snapshot> {
  const database = db();
  const tables = (await database.execute(sql`
    select table_name, bool_or(column_name = 'organization_id') as owned
    from information_schema.columns
    where table_schema = 'public'
    group by table_name order by table_name`)) as unknown as { table_name: string; owned: boolean }[];
  const ids = new Set(f.aIds);
  const orgs = new Set(f.aOrgs);
  const bOrgs = new Set([f.orgB, f.orgB2, f.orgB3]);
  const lines: string[] = [];
  const bRefs = new Set<string>();
  for (const { table_name: table, owned } of tables) {
    if (table.startsWith("auth_")) continue;
    const rows = (await database.execute(sql.raw(`select * from "${table}"`))) as unknown as Record<string, unknown>[];
    for (const row of rows) {
      let mine: boolean;
      // A row of B's that points at one of A's EVENTS is a leak as well (a crew row, a scene link) —
      // events are never shared; venues are, so a reference to A's venue is not counted.
      if (owned) mine = orgs.has(String(row.organization_id)) || ids.has(String(row.id)) || ids.has(String(row.event_id));
      else if (table === "venue_grants") {
        mine = ids.has(String(row.venue_id)) && !(bOrgs.has(String(row.grantee_org_id)) && row.role === "viewer");
      } else mine = (OWNED_BY[table] ?? []).some((col) => ids.has(String(row[col])));
      if (mine) lines.push(`${table} ${stable(row)}`);
      else for (const ref of refsOf(table, row, f.aIds)) bRefs.add(ref);
    }
  }
  lines.sort();
  return { a: createHash("sha256").update(lines.join("\n")).digest("hex"), bRefs };
}

/** A readable list of A's rows, for the report when a snapshot changes. */
export async function rowsOfA(f: Fixture): Promise<string[]> {
  const database = db();
  const out: string[] = [];
  for (const table of ["events", "products", "venues", "zones", "billing_documents", "orders", "users", "suppliers", "expenses"]) {
    const rows = (await database.execute(sql.raw(`select * from "${table}" where organization_id in (${f.aOrgs.map((o) => `'${o}'`).join(",")})`))) as unknown as Record<string, unknown>[];
    for (const row of rows) out.push(`${table} ${JSON.stringify(row)}`);
  }
  return out;
}

/** Removes what an earlier run left — a seed that threw half-way never reached `cleanup`. Its
 *  organisations carry the tag in their name, its people an isolation-…@example.test address. */
export async function sweep(): Promise<number> {
  const database = db();
  const orgs = (await database.execute(sql`select id from organizations where name like ${`%${TAG}%`}`)) as unknown as { id: string }[];
  const strays = (await database.execute(sql`select id from users where email like 'isolation-%@example.test'`)) as unknown as { id: string }[];
  if (orgs.length || strays.length) await cleanup(orgs.map((o) => o.id), strays.map((u) => u.id));
  return orgs.length;
}

/** Deletes every throwaway organisation and what hangs off it. Never throws. */
export async function cleanup(orgIds: string[], extraUserIds: string[] = [], filePaths: readonly string[] = []): Promise<void> {
  const database = db();
  for (const filePath of filePaths) if (existsSync(filePath)) rmSync(filePath, { force: true });
  // One transaction: `set local` holds for its statements only, on the one connection they share — a
  // plain `set` would land on whichever pooled connection ran it. Replica mode lets the deletes go in
  // any order past the foreign keys (billing documents RESTRICT their event).
  await database.transaction(async (tx) => {
    await tx.execute(sql`set local session_replication_role = replica`);
    await purge(tx as unknown as ReturnType<typeof db>, orgIds, extraUserIds);
  }).catch((e) => console.error("cleanup failed:", e));
}

async function purge(database: ReturnType<typeof db>, orgIds: string[], extraUserIds: string[]): Promise<void> {
  {
    const tables = (await database.execute(sql`
      select table_name from information_schema.columns
      where table_schema = 'public' and column_name = 'organization_id' group by table_name`)) as unknown as { table_name: string }[];
    const users = (
      await database.select({ id: schema.users.id }).from(schema.users).where(or(inArray(schema.users.organizationId, orgIds), inArray(schema.users.id, extraUserIds.length ? extraUserIds : [randomUUID()])))
    ).map((u) => u.id);
    const events = (await database.select({ id: schema.events.id }).from(schema.events).where(inArray(schema.events.organizationId, orgIds))).map((e) => e.id);
    const list = (xs: string[]) => (xs.length ? xs.map((x) => `'${x}'`).join(",") : "null");
    for (const stmt of [
      `delete from event_clients where event_id in (${list(events)}) or user_id in (${list(users)})`,
      `delete from event_liked_images where event_id in (${list(events)})`,
      `delete from event_zones where event_id in (${list(events)})`,
      `delete from packing_spares where event_id in (${list(events)})`,
      `delete from event_links where venue_org_id in (${list(orgIds)}) or studio_org_id in (${list(orgIds)})`,
      `delete from venue_grants where grantor_org_id in (${list(orgIds)}) or grantee_org_id in (${list(orgIds)})`,
      `delete from order_lines where order_id in (select id from orders where organization_id in (${list(orgIds)}))`,
      `delete from presentation_images where presentation_id in (select id from presentations where organization_id in (${list(orgIds)}))`,
      `delete from auth_sessions where user_id in (${list(users)})`,
      // Replica mode switches the foreign keys' cascades off with their checks: AI connections by hand.
      `delete from oauth_access_tokens where user_id in (${list(users)})`,
      `delete from oauth_refresh_tokens where user_id in (${list(users)})`,
      `delete from oauth_consents where user_id in (${list(users)})`,
      `delete from oauth_clients where client_id like 'isolation-ai-%'`,
      `delete from auth_accounts where user_id in (${list(users)})`,
    ]) await database.execute(sql.raw(stmt));
    for (const { table_name } of tables) {
      if (table_name === "users") continue;
      await database.execute(sql.raw(`delete from "${table_name}" where organization_id in (${list(orgIds)})`));
    }
    await database.execute(sql.raw(`delete from users where id in (${list(users)})`));
    await database.execute(sql.raw(`delete from organizations where id in (${list(orgIds)})`));
  }
}

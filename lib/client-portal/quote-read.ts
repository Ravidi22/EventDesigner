// The issued quote, read for the client it was sent to (EVE-212, spec 2026-12-28 §4.2).
//
// ⚠ A PLAIN module, never "use server": it takes an organisation id and trusts it. ./actions.ts proves
// first that the event is shared with the person asking and that its studio shows prices.
import { and, desc, eq, ne } from "drizzle-orm";
import { issuerFor, mappedEntityId } from "@/lib/billing/entity-reads";
import { entityIdForEvent, letterheadOf, withIssuer } from "@/lib/billing/entities";
import type { DocumentKind, DocumentStatus } from "@/lib/billing/types";
import { db } from "@/lib/db";
import { billingDocuments, designDocuments, eventLikedImages, events, galleryImages, issuedQuotes, products, studioSettings } from "@/lib/db/schema";
import { normalizeDocStyle } from "@/lib/documents/style";
import { eventPlan } from "@/lib/events/plan";
import { fileUrlFor } from "@/lib/files/private-url";
import type { GalleryImage } from "@/lib/gallery/types";
import { inCatalog } from "@/lib/mcp/catalog-scope";
import { zoneSheets } from "@/lib/outputs/zone-sheets";
import { CLOSING_PHOTO, CONCEPT_PHOTO, COVER_PHOTO, normalizeLayout, quoteTitle } from "@/lib/quotes/layout";
import { eventPhotosOf, pagePhotoOf, photoPoolOf, quotePalette, sectionPhotos } from "@/lib/quotes/pictures";
import { DEFAULT_SETTINGS, type BusinessSettings } from "@/lib/settings/types";
import type { VenueGeometry } from "@/lib/venues/types";
import { listedSections, quoteAsSent } from "./prices";
import { catalogOf, clientRows, designerDocument } from "./reads";
import type { ClientQuote, ClientQuotePhoto } from "./types";

/** The two things about its money a proposal's estimate needs. */
export async function taxOf(organizationId: string): Promise<{ vatRate: number; vatIncluded: boolean; placeSettings: boolean }> {
  const [s] = await db()
    .select({ vatRate: studioSettings.vatRate, included: studioSettings.pricesIncludeVat, sets: studioSettings.quotePlaceSettings })
    .from(studioSettings)
    .where(eq(studioSettings.organizationId, organizationId))
    .limit(1);
  const rate = Number(s?.vatRate);
  return { vatRate: s && Number.isFinite(rate) ? rate : DEFAULT_SETTINGS.vatRate, vatIncluded: s?.included ?? true, placeSettings: s?.sets ?? true };
}

/** The studio's letterhead as the quote prints it, under the entity the event is billed by (EVE-136). The
 *  bank account and the owner's name are not on a quote and are not sent. */
async function letterhead(organizationId: string, eventId: string, venueId: string | null): Promise<BusinessSettings> {
  const [[row], orders, mapped] = await Promise.all([
    db().select().from(studioSettings).where(eq(studioSettings.organizationId, organizationId)).limit(1),
    db()
      .select({ kind: billingDocuments.kind, status: billingDocuments.status, series: billingDocuments.series, number: billingDocuments.number, issuedAt: billingDocuments.issuedAt })
      .from(billingDocuments)
      .where(and(eq(billingDocuments.organizationId, organizationId), eq(billingDocuments.eventId, eventId), eq(billingDocuments.kind, "order"), ne(billingDocuments.status, "cancelled"), ne(billingDocuments.status, "superseded"))),
    mappedEntityId(organizationId, venueId),
  ]);
  const docs = orders.map((o) => ({ kind: o.kind as DocumentKind, status: o.status as DocumentStatus, series: o.series, number: o.number, issuedAt: o.issuedAt.getTime() }));
  const issuer = letterheadOf(await issuerFor(organizationId, entityIdForEvent(docs, mapped)));
  const own: BusinessSettings = row
    ? {
        ...DEFAULT_SETTINGS,
        businessName: row.businessName,
        phone: row.phone,
        address: row.address,
        businessNumber: row.businessNumber,
        email: row.email,
        instagram: row.instagram,
        logoUrl: row.logoUrl ?? undefined,
        signatureUrl: fileUrlFor(row.signatureUrl, organizationId) ?? undefined,
        showBsd: row.showBsd,
        quoteValidityDays: row.quoteValidityDays,
        quoteTerms: row.quoteTerms,
        vatStatus: row.vatStatus,
        docStyle: normalizeDocStyle(row.docStyle),
      }
    : DEFAULT_SETTINGS;
  return { ...(issuer.entityId ? withIssuer(own, issuer) : own), ownerName: "", bankDetails: "" };
}

/** The quote that was issued, on the drawing it was made from, or null when none was. */
export async function issuedQuoteFor(event: { id: string; organizationId: string; venueId: string | null }, geometry: VenueGeometry, zoneIds: string[]): Promise<Omit<ClientQuote, "answer"> | null> {
  const { organizationId } = event;
  const [issued] = await db()
    .select()
    .from(issuedQuotes)
    .where(and(eq(issuedQuotes.eventId, event.id), eq(issuedQuotes.organizationId, organizationId)))
    .limit(1);
  if (!issued) return null;
  const [catalog, current, [sealed], [about], settings, tax, images, liked] = await Promise.all([
    catalogOf(organizationId),
    designerDocument(organizationId, event.id),
    db()
      .select({ content: designDocuments.content })
      .from(designDocuments)
      .where(and(eq(designDocuments.eventId, event.id), eq(designDocuments.organizationId, organizationId), eq(designDocuments.version, issued.documentVersion)))
      .limit(1),
    db().select({ clientName: events.clientName, eventType: events.eventType, shades: events.shades }).from(events).where(and(eq(events.id, event.id), eq(events.organizationId, organizationId))).limit(1),
    letterhead(organizationId, event.id, event.venueId),
    taxOf(organizationId),
    db()
      .select({ id: galleryImages.id, name: galleryImages.name, productId: galleryImages.productId, productName: products.name, productImageUrl: products.imageUrl, imageUrl: galleryImages.imageUrl })
      .from(galleryImages)
      .leftJoin(products, eq(products.id, galleryImages.productId))
      .where(eq(galleryImages.organizationId, organizationId))
      .orderBy(desc(galleryImages.createdAt)),
    db().select({ id: eventLikedImages.imageId }).from(eventLikedImages).where(eq(eventLikedImages.eventId, event.id)),
  ]);
  const content = sealed?.content ?? current.content;
  const plan = eventPlan({ venueId: event.venueId ?? undefined, zoneIds }, geometry);
  const layout = issued.layout ? normalizeLayout(issued.layout) : null;
  const likedIds = liked.map((l) => l.id);
  const gallery: GalleryImage[] = images.map((i) => ({ id: i.id, name: i.name, productId: i.productId ?? "", productName: i.productName ?? "", productImageUrl: i.productImageUrl ?? undefined, imageUrl: i.imageUrl ?? undefined }));
  const photo = (p: { id: string; src: string; name: string }): ClientQuotePhoto => ({ id: p.id, src: p.src, name: p.name });

  const made = inCatalog(
    catalog,
    () => {
      const raw = listedSections(content, plan.structure, zoneSheets(content, plan), tax.placeSettings, layout?.sets);
      const sent = quoteAsSent(raw, { layout, total: Number(issued.total) }, tax);
      const pool = photoPoolOf(gallery, catalog);
      const own = eventPhotosOf(raw, pool, likedIds);
      const photos: Record<string, ClientQuotePhoto[]> = {};
      const chosen = layout ?? sent.layout;
      for (const s of sent.sections) photos[s.key] = sectionPhotos(s, chosen, pool, new Set(likedIds)).map(photo);
      for (const key of [COVER_PHOTO, CONCEPT_PHOTO, CLOSING_PHOTO]) {
        const p = pagePhotoOf(key, chosen, pool, own);
        if (p) photos[key] = [photo(p)];
      }
      return { ...sent, photos, palette: quotePalette(catalog, about?.shades, content) };
    },
    about?.shades,
  );
  return {
    ...made,
    issuedAt: issued.issuedAt.getTime(),
    reference: `${event.id.slice(0, 6).toUpperCase()}-${issued.documentVersion}`,
    // The studio drew on since: the quote is still the one that was sent, and says so.
    moved: current.version > issued.documentVersion,
    clientName: about?.clientName ?? "",
    eventType: about?.eventType ?? undefined,
    title: quoteTitle(about?.eventType ?? undefined),
    settings,
    content,
    products: clientRows(catalog, () => false, content),
  };
}

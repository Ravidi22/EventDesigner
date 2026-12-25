// Legal entities, read (EVE-136). A PLAIN module: it takes an organisation id and TRUSTS it, so it is
// never a "use server" export and never imported by a client component — the billing actions and the
// entity actions call it after they have proved who is asking (currentActor / currentOrg).
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { legalEntities, studioSettings, venueBillingEntities } from "@/lib/db/schema";
import { DEFAULT_SETTINGS } from "@/lib/settings/types";
import { issuerFromEntity, issuerFromSettings, type LegalEntity } from "./entities";
import type { DocumentIssuer } from "./types";

type EntityRow = typeof legalEntities.$inferSelect;

function toEntity(row: EntityRow, venueIds: string[]): LegalEntity {
  return {
    id: row.id,
    name: row.name,
    vatStatus: row.vatStatus,
    number: row.number,
    address: row.address,
    phone: row.phone,
    email: row.email,
    logoUrl: row.logoUrl ?? undefined,
    bankDetails: row.bankDetails,
    venueIds,
  };
}

/** The business's entities, oldest first, each with the venues it bills. */
export async function entitiesOf(organizationId: string): Promise<LegalEntity[]> {
  const [rows, maps] = await Promise.all([
    db().select().from(legalEntities).where(eq(legalEntities.organizationId, organizationId)).orderBy(asc(legalEntities.createdAt)),
    db()
      .select({ venueId: venueBillingEntities.venueId, entityId: venueBillingEntities.entityId })
      .from(venueBillingEntities)
      .where(eq(venueBillingEntities.organizationId, organizationId)),
  ]);
  return rows.map((r) => toEntity(r, maps.filter((m) => m.entityId === r.id).map((m) => m.venueId)));
}

/** One of the business's entities, or undefined. */
export async function entityOf(organizationId: string, entityId: string): Promise<LegalEntity | undefined> {
  const [row] = await db()
    .select()
    .from(legalEntities)
    .where(and(eq(legalEntities.id, entityId), eq(legalEntities.organizationId, organizationId)))
    .limit(1);
  return row ? toEntity(row, []) : undefined;
}

/** The entity this business named for a venue, or undefined (its own details). */
export async function mappedEntityId(organizationId: string, venueId: string | null | undefined): Promise<string | undefined> {
  if (!venueId) return undefined;
  const [row] = await db()
    .select({ entityId: venueBillingEntities.entityId })
    .from(venueBillingEntities)
    .where(and(eq(venueBillingEntities.organizationId, organizationId), eq(venueBillingEntities.venueId, venueId)))
    .limit(1);
  return row?.entityId;
}

/** The studio_settings fields an issuer is built from, defaults when the row is missing. */
export async function issuerSettingsOf(organizationId: string) {
  const [row] = await db()
    .select({
      businessName: studioSettings.businessName,
      vatStatus: studioSettings.vatStatus,
      businessNumber: studioSettings.businessNumber,
      address: studioSettings.address,
      phone: studioSettings.phone,
      email: studioSettings.email,
      logoUrl: studioSettings.logoUrl,
      bankDetails: studioSettings.bankDetails,
    })
    .from(studioSettings)
    .where(eq(studioSettings.organizationId, organizationId))
    .limit(1);
  const s = row ?? DEFAULT_SETTINGS;
  return { ...s, logoUrl: s.logoUrl ?? undefined };
}

/** The issuer for an entity id (undefined = the organisation's own details), as it stands NOW. An
 *  entity id that is not this business's reads as its own details — never another business's. */
export async function issuerFor(organizationId: string, entityId: string | undefined): Promise<DocumentIssuer> {
  const [settings, entity] = await Promise.all([issuerSettingsOf(organizationId), entityId ? entityOf(organizationId, entityId) : Promise.resolve(undefined)]);
  return entity ? issuerFromEntity(entity, settings) : issuerFromSettings(settings);
}

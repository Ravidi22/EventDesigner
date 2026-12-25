// What a new business already has — the facts behind its first steps (./first-steps.ts).
//
// A PLAIN server module, not "use server": it takes an organisation id and trusts it, so it is called
// only by pages that have resolved the session (the dashboard, a supplier's /orders) and is never an
// endpoint.
import { cookies } from "next/headers";
import { and, eq, inArray, notInArray, sql, type SQL } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import type { Session } from "@/lib/auth/session";
import { hasPasswordLogin } from "@/lib/auth/logins";
import { STANDARD_ITEMS } from "@/lib/catalog/standard/items";
import { standardProductId } from "@/lib/catalog/standard/id";
import { db } from "@/lib/db";
import { events, menuDishes, menuPackages, organizations, products, studioSettings, venueGrants, venueStructures } from "@/lib/db/schema";
import { firstSteps, isNew, PUT_AWAY_COOKIE, type FirstStep } from "./first-steps";

export interface FirstStepsList {
  organizationId: string;
  businessName: string;
  steps: FirstStep[];
}

/** The signed-in owner's list, or null: not an owner, not a new business, nothing left to do, or put
 *  away on this device. An established business costs one read by primary key. */
export async function firstStepsOf(session: Session): Promise<FirstStepsList | null> {
  const organizationId = session.organizationId;
  if (session.kind !== "studio" || session.role !== "owner" || !organizationId) return null;
  if ((await cookies()).get(PUT_AWAY_COOKIE)?.value === organizationId) return null;

  const database = db();
  const [org] = await database
    .select({ name: organizations.name, kind: organizations.kind, createdAt: organizations.createdAt, businessNumber: studioSettings.businessNumber })
    .from(organizations)
    .leftJoin(studioSettings, eq(studioSettings.organizationId, organizations.id))
    .where(eq(organizations.id, organizationId))
    .limit(1);
  if (!org || !isNew(org.createdAt, new Date())) return null;

  const has = async (table: PgTable, where: SQL | undefined) =>
    (await database.select({ one: sql`1` }).from(table).where(where).limit(1)).length > 0;
  const base = STANDARD_ITEMS.map((item) => standardProductId(organizationId, item.key));
  const supplier = org.kind === "supplier";

  const [drawn, granted, item, event, dish, menuPackage, password] = await Promise.all([
    has(venueStructures, and(eq(venueStructures.organizationId, organizationId), sql`jsonb_array_length(${venueStructures.structure}->'walls') > 0`)),
    has(venueGrants, and(eq(venueGrants.granteeOrgId, organizationId), eq(venueGrants.state, "active"))),
    has(
      products,
      and(
        eq(products.organizationId, organizationId),
        eq(products.archived, false),
        supplier ? inArray(products.visibility, ["public"]) : notInArray(products.id, base),
      ),
    ),
    has(events, eq(events.organizationId, organizationId)),
    has(menuDishes, eq(menuDishes.organizationId, organizationId)),
    has(menuPackages, eq(menuPackages.organizationId, organizationId)),
    hasPasswordLogin(session.userId),
  ]);

  const steps = firstSteps({
    kind: org.kind,
    hall: drawn || granted,
    item,
    event,
    menu: dish || menuPackage,
    details: !!org.businessNumber?.trim(),
    twoStep: password ? session.twoFactor : null,
  });
  return steps && { organizationId, businessName: org.name, steps };
}

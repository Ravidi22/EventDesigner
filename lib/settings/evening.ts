// Where a business's evening starts (SetupRules.eveningFrom), for the server code that splits a day in
// two (lib/events/day-part.ts).
//
// ⚠ SERVER ONLY, and NOT a "use server" module: it takes an organisation id and trusts it.
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { studioSettings } from "@/lib/db/schema";
import { cleanSetupRules } from "@/lib/production/setup-rules";

export async function readEveningFrom(organizationId: string): Promise<string> {
  const [row] = await db().select({ rules: studioSettings.setupRules }).from(studioSettings).where(eq(studioSettings.organizationId, organizationId)).limit(1);
  return cleanSetupRules(row?.rules).eveningFrom;
}

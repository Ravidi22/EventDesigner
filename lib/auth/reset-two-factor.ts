// The operator's reset of a person's two-step sign-in (EVE-49): a lost phone and no backup codes.
// PLAIN and server-only — it takes an address and trusts it; only scripts/reset-two-factor.ts calls
// it, run by Eve's own team after they have satisfied themselves who is asking.
//
// One transaction: the second step goes, the flag goes off, and — when the person belongs to a
// business — its log says that Eve's team did it (actor null, the person by token).
import { eq, sql } from "drizzle-orm";
import type { db } from "@/lib/db";
import { authTwoFactors, users } from "@/lib/db/schema";
import { personToken } from "@/lib/audit/render";
import { peopleOf, recordAudit } from "@/lib/audit/write";
import { forgetTrustedDevices } from "./other-sessions";

type Database = ReturnType<typeof db>;

/** Null when no account has this address. */
export async function resetTwoFactor(
  database: Database,
  email: string,
): Promise<{ userId: string; organizationId: string | null; wasOn: boolean } | null> {
  const address = email.trim().toLowerCase();
  return database.transaction(async (tx) => {
    const [person] = await tx
      .select({ id: users.id, organizationId: users.organizationId, kind: users.kind, on: users.twoFactorEnabled })
      .from(users)
      .where(eq(sql`lower(${users.email})`, address))
      .limit(1);
    if (!person) return null;
    await tx.delete(authTwoFactors).where(eq(authTwoFactors.userId, person.id));
    await tx.update(users).set({ twoFactorEnabled: false }).where(eq(users.id, person.id));
    await forgetTrustedDevices(tx, person.id);
    const organizationId = person.kind === "studio" ? person.organizationId : null;
    if (organizationId) {
      await recordAudit(tx, {
        organizationId,
        actorUserId: null,
        action: "security.2fa_off",
        summary: `אימות דו־שלבי של ${personToken(person.id)} בוטל על ידי צוות Eve`,
        people: await peopleOf(tx, [person.id]),
      });
    }
    return { userId: person.id, organizationId, wasOn: person.on };
  });
}

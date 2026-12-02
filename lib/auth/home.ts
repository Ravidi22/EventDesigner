// Where an account lands after signing in — PLAIN and server-only, shared by the password step
// (lib/auth/actions.ts) and the code step (lib/auth/two-factor-actions.ts). It takes a user id and
// trusts it: both callers have just been told by Better Auth who signed in.
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { organizations, users } from "@/lib/db/schema";
import { HOME_FOR, ORG_HOME } from "./kinds";

/** The client side, a designer's dashboard, or a supplier's order inbox. Read from the rows rather
 *  than guessed from the account kind alone. */
export async function homeOf(userId: string): Promise<string> {
  const [row] = await db()
    .select({ kind: users.kind, orgKind: organizations.kind })
    .from(users)
    .leftJoin(organizations, eq(organizations.id, users.organizationId))
    .where(eq(users.id, userId))
    .limit(1);
  return row?.kind === "studio" ? ORG_HOME[row.orgKind ?? "studio"] : HOME_FOR.client;
}

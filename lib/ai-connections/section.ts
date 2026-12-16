// Whether Settings shows חיבורי AI (EVE-117 step 6, PR #57 review). PLAIN, server only: the settings
// page hands in the session it already holds; never an action, never imported by a client component.
//
// The rule is ./rules.ts `aiSectionShown`: whoever may connect sees it, and — when only the beta
// refuses them — so does whoever still has a connection to end (the owner: anyone's in the business;
// anyone else: their own, the same split as the list itself, ./actions.ts).
import { db } from "@/lib/db";
import type { Session } from "@/lib/auth/session";
import { hasConnections } from "./list";
import { aiSectionShown } from "./rules";

export function showsAiSection(session: Session): Promise<boolean> {
  const organizationId = session.organizationId;
  return aiSectionShown(session, process.env.AI_CONNECTIONS_BETA, async () =>
    organizationId ? hasConnections(db(), organizationId, session.role === "owner" ? undefined : session.userId) : false,
  );
}

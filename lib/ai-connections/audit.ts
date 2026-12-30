// The audit rows an AI connection leaves (EVE-117). PLAIN, server only — the same rule as
// lib/audit/write.ts: callers have already proved who is acting.
//
// The app is named as it registered itself (oauth_clients.name — its own words, so cut short and
// shown as text, never markup); a person only as a {{p:<id>}} token.
import { eq } from "drizzle-orm";
import type { Database } from "@/lib/audit/write";
import { peopleOf, recordAudit } from "@/lib/audit/write";
import { auditText, personToken } from "@/lib/audit/render";
import { oauthClients } from "@/lib/db/schema";
import { actingAiConnection } from "@/lib/auth/acting-person";
import type { AuditAction } from "@/lib/audit/types";

const UNNAMED = "אפליקציית AI";

/** The name the app registered with, at most 60 characters — or a generic one. */
export async function appNameOf(database: Database, clientId: string): Promise<string> {
  const [row] = await database.select({ name: oauthClients.name }).from(oauthClients).where(eq(oauthClients.clientId, clientId)).limit(1);
  const name = row?.name?.replace(/\s+/g, " ").trim();
  return name ? auditText(name.slice(0, 60)) : UNNAMED;
}

/** The row a write leaves when an AI connection made it (EVE-224), and nothing when a person did: called
 *  by the write itself, in its own transaction, so neither stands without the other. `what` is the Hebrew
 *  line after the app's name; text a person or an app typed enters it through auditText. */
export async function auditAiWrite(database: Database, organizationId: string, entry: { action: AuditAction; target?: { kind: string; id: string }; what: string; details?: Record<string, unknown> }): Promise<void> {
  const ai = actingAiConnection();
  if (!ai) return;
  const app = await appNameOf(database, ai.clientId);
  await recordAudit(database, {
    organizationId,
    actorUserId: ai.userId,
    action: entry.action,
    ...(entry.target ? { target: entry.target } : {}),
    summary: `דרך ${app}: ${entry.what}`,
    people: await peopleOf(database, [ai.userId]),
    details: { clientId: ai.clientId, app, ...entry.details },
  });
}

/** A person approved an app (lib/ai-connections/actions.ts decideConnection). */
export async function recordConnected(database: Database, who: { userId: string; organizationId: string; clientId: string }): Promise<void> {
  const app = await appNameOf(database, who.clientId);
  await recordAudit(database, {
    organizationId: who.organizationId,
    actorUserId: who.userId,
    action: "ai.connected",
    target: { kind: "oauth_client", id: who.clientId },
    summary: `חיבור AI: ${app} · ${personToken(who.userId)}`,
    people: await peopleOf(database, [who.userId]),
    details: { clientId: who.clientId, app },
  });
}

/** A connection was ended from Settings › חיבורי AI — by the person who made it, or by the owner
 *  (`by` differs from `of` then, and the row names both). */
export async function recordDisconnected(database: Database, who: { organizationId: string; by: string; of: string; clientId: string }): Promise<void> {
  const app = await appNameOf(database, who.clientId);
  await recordAudit(database, {
    organizationId: who.organizationId,
    actorUserId: who.by,
    action: "ai.disconnected",
    target: { kind: "oauth_client", id: who.clientId },
    summary: who.by === who.of ? `ניתוק חיבור AI: ${app} · ${personToken(who.of)}` : `ניתוק חיבור AI: ${app} של ${personToken(who.of)}`,
    people: await peopleOf(database, [...new Set([who.by, who.of])]),
    details: { clientId: who.clientId, app, of: who.of },
  });
}

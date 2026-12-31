// What every AI tool shares (EVE-117, round 2): how an answer and a refusal are shaped, and who is
// calling. PLAIN, server only — runs inside runAsAiConnection (lib/auth/acting-person.ts), so
// currentActor() here IS the person who approved the connection.
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { actingAiConnection } from "@/lib/auth/acting-person";
import { currentActor } from "@/lib/db/org";
import { ROLE_CAPABILITIES } from "@/lib/team/types";

export const json = (value: unknown): CallToolResult => ({ content: [{ type: "text", text: JSON.stringify(value) }] });
/** A refusal the person can act on — the AI reads it back to them (Hebrew, DECIDE-10). */
export const refused = (value: unknown): CallToolResult => ({ isError: true, content: [{ type: "text", text: JSON.stringify(value) }] });
export const FAILED = "השמירה נכשלה. נסו שוב בעוד רגע.";
export const NO_MONEY = "לתפקיד שלך בעסק אין גישה למחירים ולספקים.";

/** A refusal is an answer; anything thrown is logged by its class alone (a message could carry a name)
 *  and answered in words. */
export async function attempt<T>(tool: string, work: () => Promise<T | { error: string }>): Promise<T | { error: string }> {
  try {
    return await work();
  } catch (err) {
    console.error(`[mcp] ${tool} could not save:`, err instanceof Error ? err.name : "error");
    return { error: FAILED };
  }
}

/** The person and app behind one call, and what their role may see. */
export interface Caller {
  organizationId: string;
  organizationKind: string | null;
  userId: string;
  clientId: string;
  /** What the connection was approved for. */
  scopes: readonly string[];
  seesMoney: boolean;
}

export async function caller(): Promise<Caller> {
  const actor = await currentActor();
  const person = actingAiConnection();
  if (!person) throw new Error("an AI tool ran outside an AI connection");
  return {
    organizationId: actor.organizationId,
    organizationKind: actor.organizationKind ?? null,
    userId: person.userId,
    clientId: person.clientId,
    scopes: person.scopes,
    seesMoney: ROLE_CAPABILITIES[actor.role].money,
  };
}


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

/** The person and app behind one call, and what their role may see. */
export interface Caller {
  organizationId: string;
  organizationKind: string | null;
  userId: string;
  clientId: string;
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
    seesMoney: ROLE_CAPABILITIES[actor.role].money,
  };
}

/** A whole-number cm figure as the AI reads it: mm → cm, one decimal. */
export const toCm = (mm: number | undefined): number | undefined => (typeof mm === "number" && Number.isFinite(mm) ? Math.round(mm) / 10 : undefined);

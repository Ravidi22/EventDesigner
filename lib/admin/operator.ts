// The operator gate of every /admin action and read (EVE-41) — a PLAIN module: it decides who may
// reach the platform's own desk, and is never an endpoint itself.
//
// An operator is `operatorOf(session)` (lib/access/gate.ts): an address on OPERATOR_EMAILS with an
// open business of its own. Anything else THROWS — an authorization failure is never a `{ error }`
// (CLAUDE.md, server actions) — and every page under /admin answers the 404 of a page that does not
// exist (app/(app)/admin/layout.tsx).
import { currentSession, type Session } from "@/lib/auth/session";
import { operatorOf } from "@/lib/access/gate";

export async function requireOperator(): Promise<Session> {
  const session = await currentSession();
  if (!operatorOf(session)) throw new Error("not an operator");
  return session;
}

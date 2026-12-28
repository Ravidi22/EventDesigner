// The gate of every /admin page (EVE-41): an operator, or the 404 of a page that does not exist.
// ⚠ A layout's guard does not gate its pages (lib/auth/guard.ts): layout and page render in parallel,
// so EVERY page calls this itself before it reads anything. The actions it then calls check again.
import { notFound } from "next/navigation";
import { requireStudio } from "@/lib/auth/guard";
import { operatorOf } from "@/lib/access/gate";
import type { Session } from "@/lib/auth/session";

export async function operatorPage(): Promise<Session> {
  const session = await requireStudio();
  if (!operatorOf(session)) notFound();
  return session;
}

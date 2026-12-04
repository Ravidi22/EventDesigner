import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStudio } from "@/lib/auth/guard";
import { operatorOf } from "@/lib/access/gate";
import { fetchAccessAdmin } from "@/lib/access/actions";
import { AccessScreen } from "./access-screen";

export const metadata: Metadata = { title: "רשימת המתנה · Eve" };

// The operator's desk (lib/access/, spec docs/superpowers/specs/2026-12-04-waitlist-design.md): who
// is waiting to open a business, the approve button, and the switch that opens Eve to everyone.
// Anyone who is not on OPERATOR_EMAILS gets the same 404 as a page that does not exist.
export default async function AccessPage() {
  const session = await requireStudio();
  if (!operatorOf(session)) notFound();
  return <AccessScreen initial={await fetchAccessAdmin()} />;
}

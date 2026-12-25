import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireDesigner } from "@/lib/auth/guard";
import { ROLE_CAPABILITIES } from "@/lib/team/types";
import { SuppliersScreen } from "./suppliers-screen";

export const metadata: Metadata = { title: "Suppliers" };

// ספקים ורכש — להזמין and הספקים שלי, read through lib/suppliers/ and lib/orders/ from the client.
//
// `?tab=` is read HERE rather than with useSearchParams in the screen, which is what Next's own
// reference recommends: it keeps the client tree out of the prerender bail-out that hook causes. The
// old tab names (procurement, orders, expenses) still land where their content went (`tabOf`).
//
// Owners and designers only (EVE-172): it is the studio's costs (orders, the forecast, the spend), and
// crew sees no money. Its reads refuse crew too (moneyActor); this sends them home instead of to a
// screen of refusals, as /billing does.
export default async function SuppliersPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const session = await requireDesigner();
  if (!ROLE_CAPABILITIES[session.role].money) redirect("/dashboard");
  const params = await searchParams;
  const tab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  return <SuppliersScreen initialTab={tab} />;
}

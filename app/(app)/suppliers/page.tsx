import type { Metadata } from "next";
import { requireDesigner } from "@/lib/auth/guard";
import { SuppliersScreen } from "./suppliers-screen";

export const metadata: Metadata = { title: "ספקים ורכש" };

// ספקים ורכש — להזמין and הספקים שלי, read through lib/suppliers/ and lib/orders/ from the client.
//
// `?tab=` is read HERE rather than with useSearchParams in the screen, which is what Next's own
// reference recommends: it keeps the client tree out of the prerender bail-out that hook causes. The
// old tab names (procurement, orders, expenses) still land where their content went (`tabOf`).
export default async function SuppliersPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requireDesigner();
  const params = await searchParams;
  const tab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  return <SuppliersScreen initialTab={tab} />;
}

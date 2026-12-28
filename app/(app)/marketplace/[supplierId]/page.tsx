import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireDesigner } from "@/lib/auth/guard";
import { ROLE_CAPABILITIES } from "@/lib/team/types";
import { fetchMarketplace } from "@/lib/marketplace/actions";
import { SupplierShop } from "./supplier-shop";

export const metadata: Metadata = { title: "Marketplace" };

// One supplier's shop: their profile and every row they publish. The rows are read here and NOT
// waited for (spec 2026-11-29 §5) — the shop draws its bar at once and its cards when they land, from
// the same response. A malformed id is still a 404, decided before anything is sent; a supplier with
// nothing published is said in place, since by then the page has already answered.
export default async function SupplierShopPage({
  params,
  searchParams,
}: {
  params: Promise<{ supplierId: string }>;
  searchParams: Promise<{ q?: string; category?: string }>;
}) {
  // Not crew's (EVE-182) — see ../(shops)/page.tsx.
  const session = await requireDesigner();
  if (!ROLE_CAPABILITIES[session.role].catalog) redirect("/dashboard");
  const [{ supplierId }, { q, category }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(supplierId)) notFound();
  return (
    <SupplierShop
      items={fetchMarketplace(supplierId)}
      initialQuery={typeof q === "string" ? q : ""}
      initialCategory={typeof category === "string" ? category : ""}
    />
  );
}

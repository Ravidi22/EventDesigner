import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireDesigner } from "@/lib/auth/guard";
import { fetchMarketplace } from "@/lib/marketplace/actions";
import { SupplierShop } from "./supplier-shop";

export const metadata: Metadata = { title: "שוק הספקים · Eve" };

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
  await requireDesigner();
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

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireDesigner } from "@/lib/auth/guard";
import { ROLE_CAPABILITIES } from "@/lib/team/types";
import { fetchMarketShops } from "@/lib/marketplace/actions";
import { MarketplaceScreen } from "../marketplace-screen";

export const metadata: Metadata = { title: "Marketplace" };

// Read on the server, like the catalog: the list is the whole page, and a server read is
// prefetchable by <Link> where a mount-time action is not — and NOT waited for (spec 2026-11-29
// §3.6): "כל הספקים" is drawn at once and the shops when they land.
//
// In the (shops) route group, with its loading.tsx, so that boundary covers THIS page only. At
// marketplace/ it wrapped every shop too, and clicking a shop flashed the front page's shop-card
// skeletons for a frame before the shop's own (./[supplierId]/loading.tsx).
//
// Owners and designers only (EVE-182), like /suppliers whose third tab it is: a supplier's price is a
// cost and adding is a catalog write, neither crew's. The reads leave the price out for crew and the
// add refuses them; this sends them home instead of to a shop they could only look at.
export default async function MarketplacePage() {
  const session = await requireDesigner();
  if (!ROLE_CAPABILITIES[session.role].catalog) redirect("/dashboard");
  return <MarketplaceScreen data={fetchMarketShops()} />;
}

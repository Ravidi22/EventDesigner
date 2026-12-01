import type { Metadata } from "next";
import { requireDesigner } from "@/lib/auth/guard";
import { fetchMarketShops } from "@/lib/marketplace/actions";
import { MarketplaceScreen } from "../marketplace-screen";

export const metadata: Metadata = { title: "שוק הספקים · Eve" };

// Read on the server, like the catalog: the list is the whole page, and a server read is
// prefetchable by <Link> where a mount-time action is not — and NOT waited for (spec 2026-11-29
// §3.6): "כל הספקים" is drawn at once and the shops when they land.
//
// In the (shops) route group, with its loading.tsx, so that boundary covers THIS page only. At
// marketplace/ it wrapped every shop too, and clicking a shop flashed the front page's shop-card
// skeletons for a frame before the shop's own (./[supplierId]/loading.tsx).
export default async function MarketplacePage() {
  await requireDesigner();
  return <MarketplaceScreen data={fetchMarketShops()} />;
}

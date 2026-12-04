import type { Metadata } from "next";
import { requireOrgKind } from "@/lib/auth/guard";
import { fetchProducts } from "@/lib/catalog/actions";
import { fetchMarketFlowers } from "@/lib/marketplace/actions";
import { CatalogScreen } from "./catalog-screen";
import { SOURCING_FILTERS, type SourcingFilter } from "./sourcing";

export const metadata: Metadata = { title: "קטלוג מוצרים" };

// The catalog is read here, on the server — and NOT waited for (spec 2026-11-29 §3.6). The page hands
// the screen the pending read; Next streams its result in the same response, so the screen draws its
// real bar at once and its cards when they land, with no second request (lib/catalog/use-catalog.ts
// adopts it). The marketplace's stems ride along the same way for the drawer's flower rows (names,
// kinds, colours), and a marketplace that cannot be read costs the suggestions, not the catalog.
//
// `?sourcing=unsourced|uncounted|…` lands with the רכש lens already set — the procurement tab's
// setup strip sends the designer here to fix "12 פריטים ללא ספק" in one go. Read in the server
// page rather than with useSearchParams, for the reason app/(app)/suppliers/page.tsx gives.
export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  // The layout's guard races this file rather than gating it — see lib/auth/guard.ts.
  await requireOrgKind(["studio", "supplier"]);
  const params = await searchParams;
  const raw = Array.isArray(params.sourcing) ? params.sourcing[0] : params.sourcing;
  const sourcing = (SOURCING_FILTERS as readonly string[]).includes(raw ?? "") ? (raw as SourcingFilter) : null;
  return (
    <CatalogScreen
      products={fetchProducts()}
      marketFlowers={fetchMarketFlowers().catch(() => [])}
      initialSourcing={sourcing}
    />
  );
}

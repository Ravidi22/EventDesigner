// WHAT THE PRODUCT DIALOG'S ROOM IS BUILT FROM (./product-viewer.tsx) — the row as a client may see
// it (lib/client-portal/safe-product.ts: no price, cost, supplier or stock), which row it is, and the
// shade it is drawn in. A change to anything else builds nothing. Pure.
//
// It reads lib/scene/item-scene.ts, which reaches the scene builder: only the lazily loaded dialog may
// import this file — never a card, a chip or the hook that opens it.
//
// Run: npm run check:product-viewer
import type { Product } from "@/lib/catalog/types";
import { clientProduct } from "@/lib/client-portal/safe-product";
import { itemSceneKey } from "@/lib/scene/item-scene";

export function productViewerKey(p: Product, shade: string | undefined): string {
  return itemSceneKey(clientProduct(p)) + "|" + p.id + "|" + (shade ?? "");
}

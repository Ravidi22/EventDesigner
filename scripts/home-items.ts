// Writes lib/marketing/supplier-products.json: the few supplier products the home page opens in 3D, without
// anything the public page has no use for. Run after their shapes change: npx tsx scripts/home-items.ts
import { writeFileSync } from "node:fs";
import { homeProducts } from "./home-products";

writeFileSync("lib/marketing/supplier-products.json", JSON.stringify(homeProducts(), null, 1) + "\n");

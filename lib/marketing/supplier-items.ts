// The products in the home page's supplier row (components/marketing/home/supplier-row.tsx): real items of one
// supplier who agreed to their photographs being public (Alik, 2026-12-30). No other supplier's item is added
// before its owner agrees too. The supplier's name, the catalog number and any price stay off the page.
//
// The photographs are public/landing/suppliers/<key>.webp. The products themselves, for the 3D, are
// ./supplier-products.json, written by `npx tsx scripts/home-items.ts` and held to the supplier's catalog by
// `npm run check:home-page`. Keep that file out of this one: it is fetched with the 3D, never with the page.
export interface SupplierItem {
  key: string;
  name: string;
  /** As the catalog prints it, in centimetres. */
  size: string;
}

export const SUPPLIER_ITEMS: readonly SupplierItem[] = [
  { key: "46180", name: "נברשת מריה תרזה, 41 קנים", size: "⌀200 × 200" },
  { key: "46016", name: "נברשת רנסנס זהב", size: "⌀125 × 200" },
  { key: "46339", name: "אהיל כיפה עם פרנזים", size: "⌀80 × 55" },
  { key: "46168", name: "נברשת יהלום קריסטל", size: "⌀120 × 150" },
  { key: "46216", name: "נברשת קריסטל כחולה", size: "⌀180 × 300" },
  { key: "46193", name: "אהיל קטיפה אדום", size: "⌀60 × 60" },
  { key: "34928", name: "טבעת זהב תלויה", size: "⌀400 × 250" },
  { key: "46190", name: "נברשת סל קריסטל", size: "⌀60 × 130" },
];

export const itemPhoto = (key: string): string => `/landing/suppliers/${key}.webp`;

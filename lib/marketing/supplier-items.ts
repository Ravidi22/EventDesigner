// The products in the home page's supplier row (components/marketing/home/supplier-row.tsx): real items of one
// supplier who agreed to their photographs being public (Alik, 2026-12-30). No other supplier's item is added
// before its owner agrees too. The supplier's name, the catalog number and any price stay off the page.
//
// The photographs are public/landing/suppliers/<key>.webp, each WHOLE, as the supplier's site has it: the card
// crops it in CSS, and the window it opens into shows all of it. Never save one already cropped. The products themselves, for the 3D, are
// ./supplier-products.json, written by `npx tsx scripts/home-items.ts` and held to the supplier's catalog by
// `npm run check:home-page`. Keep that file out of this one: it is fetched with the 3D, never with the page.
export interface SupplierItem {
  key: string;
  name: string;
  /** As the catalog prints it, in centimetres. */
  size: string;
  /** Which part of the photograph the card shows (object-position): the card is 3:4 and crops, the window never does. */
  focus: string;
}

export const SUPPLIER_ITEMS: readonly SupplierItem[] = [
  { key: "46180", name: "נברשת מריה תרזה, 41 קנים", size: "⌀200 × 200", focus: "50% 50%" },
  { key: "46016", name: "נברשת רנסנס זהב", size: "⌀125 × 200", focus: "50% 12%" },
  { key: "46339", name: "אהיל כיפה עם פרנזים", size: "⌀80 × 55", focus: "50% 35%" },
  { key: "46168", name: "נברשת יהלום קריסטל", size: "⌀120 × 150", focus: "89% 50%" },
  { key: "46216", name: "נברשת קריסטל כחולה", size: "⌀180 × 300", focus: "50% 25%" },
  { key: "46193", name: "אהיל קטיפה אדום", size: "⌀60 × 60", focus: "50% 30%" },
  { key: "34928", name: "טבעת זהב תלויה", size: "⌀400 × 250", focus: "50% 10%" },
  { key: "46190", name: "נברשת סל קריסטל", size: "⌀60 × 130", focus: "49% 50%" },
];

export const itemPhoto = (key: string): string => `/landing/suppliers/${key}.webp`;

import { CatalogPending } from "./catalog-pending";

// The catalog's real bar over card skeletons, the instant the link is clicked — see catalog-pending.tsx.
export default function Loading() {
  return <CatalogPending />;
}

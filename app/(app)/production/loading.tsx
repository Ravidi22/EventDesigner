import { ProductionPending } from "./production-pending";

// The lane filter and search over row skeletons, the instant the link is clicked — see production-pending.tsx.
export default function Loading() {
  return <ProductionPending />;
}

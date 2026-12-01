import { Skeleton } from "./skeleton";

/** A printed sheet before its data lands: the page at its own trim size with a few bars on it,
 *  pulsing — "it is arriving" and nothing that reads as content (components/skeleton.tsx's rule).
 *  Shared by /outputs (every sheet's pending page) and /billing/[id] (the A4 document). */
export function SheetLoading({ widthMm, heightMm, marginMm = 16, label = "טוען את האירוע" }: { widthMm: number; heightMm: number; marginMm?: number; label?: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      className="no-print flex flex-col gap-3 bg-canvas shadow-lifted"
      style={{ width: `${widthMm}mm`, height: `${heightMm}mm`, padding: `${marginMm}mm` }}
    >
      <Skeleton className="h-6 w-1/3" />
      <Skeleton className="h-3.5 w-1/2" />
      <Skeleton className="mt-6 h-48 w-full rounded-md" />
      <Skeleton className="mt-2 h-3.5 w-full" />
      <Skeleton className="h-3.5 w-5/6" />
      <Skeleton className="h-3.5 w-2/3" />
    </div>
  );
}

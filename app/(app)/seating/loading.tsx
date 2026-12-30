import { CANVAS_PAGE } from "@/components/page-gutter";
import { SeatingPending } from "@/components/seating/seating-pending";
import { SkeletonText } from "@/components/skeleton";

export default function Loading() {
  return (
    <div className={`${CANVAS_PAGE} gap-3`}>
      <p className="flex min-h-8 items-center text-sm">
        <SkeletonText width="16rem" />
      </p>
      <SeatingPending />
    </div>
  );
}

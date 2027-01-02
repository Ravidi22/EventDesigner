import { PAGE_GUTTER } from "@/components/page-gutter";
import { Skeleton } from "@/components/skeleton";

export default function Loading() {
  return (
    <div className={PAGE_GUTTER} inert aria-busy="true">
      <Skeleton className="ms-auto h-9 w-36 rounded-pill" />
      <div className="mt-5 flex flex-col gap-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-20 w-full rounded-lg" />
        ))}
      </div>
      <span className="sr-only">טוען את הפניות…</span>
    </div>
  );
}

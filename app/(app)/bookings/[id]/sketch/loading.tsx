import { CANVAS_PAGE } from "@/components/page-gutter";
import { SkeletonText } from "@/components/skeleton";

// The designer's hall sketch before it has arrived: the back link's line and the sketch's own card
// as a quiet plane (spec 2026-11-29 §6: a canvas is never drawn as bars). See ./page.tsx.
export default function Loading() {
  return (
    <div className={`${CANVAS_PAGE} gap-3`} aria-busy="true">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <SkeletonText width="6rem" />
        <SkeletonText width="14rem" />
      </div>
      <div className="relative min-h-[70dvh] flex-1 rounded-md bg-surface shadow-floating" />
      <span className="sr-only">טוען את הסקיצה…</span>
    </div>
  );
}

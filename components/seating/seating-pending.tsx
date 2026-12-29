import { SkeletonText } from "@/components/skeleton";

/** The seating before it has arrived: its bar and its list, as quiet planes. */
export function SeatingPending() {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3" aria-busy="true">
      <div className="flex min-h-[60px] items-center rounded-lg bg-surface px-4 shadow-card">
        <SkeletonText width="14rem" />
      </div>
      <div className="min-h-[50dvh] flex-1 rounded-lg bg-surface shadow-card" />
      <span className="sr-only">טוען את רשימת האורחים…</span>
    </div>
  );
}

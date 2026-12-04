import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { SheetLoading } from "@/components/sheet-loading";
import { SkeletonText } from "@/components/skeleton";

// A billing document before it has arrived (spec 2026-11-29 §6): the control card in its own frame —
// the back link "חשבונות" real, the document's name and its facts line as bars — over the A4 page at
// its trim size (the outputs' SheetLoading). The page's <Suspense> fallback and its loading.tsx are both
// this, so the swap from one to the other moves nothing.
export function DocumentPending() {
  return (
    <div className={`flex w-full flex-col items-center gap-5 ${PAGE_GUTTER}`} aria-busy="true">
      <div className="no-print w-full space-y-3 rounded-md border border-border bg-surface px-5 py-4 shadow-floating" style={{ maxWidth: "210mm" }}>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/billing" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
            חשבונות
          </Link>
          <h2 className="font-display text-h2">
            <SkeletonText width="9rem" />
          </h2>
        </div>
        <div className="border-t border-border pt-3 text-caption">
          <SkeletonText width="45%" />
        </div>
      </div>
      <SheetLoading widthMm={210} heightMm={297} label="טוען את המסמך" />
    </div>
  );
}

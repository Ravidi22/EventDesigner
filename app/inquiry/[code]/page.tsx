import type { Metadata } from "next";
import { connection } from "next/server";
import { Wordmark } from "@/components/wordmark";
import { botCheckSiteKey } from "@/lib/bot-check/config";
import { israelDay } from "@/lib/client-messages/rules";
import { publicForm } from "@/lib/inquiries/public-read";
import { NO_INDEX } from "@/lib/seo/site";
import { InquiryForm } from "./inquiry-form";

// A studio's public inquiry form (lib/inquiries): what a couple opens from the studio's own website. No
// account and no shell. PUBLIC in proxy.ts, and the one page another site may frame (lib/security/headers.ts).
// `?embed=1` is the address the studio pastes into its site: the page around it already has the studio's name.
export const metadata: Metadata = { title: "Inquiry", robots: NO_INDEX };

export default async function InquiryPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ embed?: string | string[] }> }) {
  await connection();
  const [{ code }, { embed }] = await Promise.all([params, searchParams]);
  const form = await publicForm(code);

  // One sentence for a code that never was, a form turned off and a closed business: a guesser learns nothing.
  if (!form) {
    return (
      <main dir="rtl" className="page-ground flex min-h-dvh items-center justify-center p-4">
        <div className="flex max-w-sm flex-col items-center gap-3 rounded-lg bg-surface p-6 text-center shadow-card">
          <Wordmark tone="mono" className="text-[26px]" />
          <h1 className="text-sm text-ink">הטופס אינו פעיל.</h1>
          <p className="text-[13px] text-muted">אפשר לפנות ישירות לסטודיו.</p>
        </div>
      </main>
    );
  }
  return <InquiryForm code={code} form={form} embedded={embed === "1"} botCheckKey={botCheckSiteKey()} today={israelDay(new Date())} />;
}

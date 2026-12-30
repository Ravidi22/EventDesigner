"use client";
// The issued quote, as the studio sent it, read by its client (EVE-212, spec 2026-12-28 §4.2). The pages
// are the studio's own (app/(app)/outputs/quote-document.tsx), handed only what lib/client-portal/prices.ts
// let through. Nothing here is edited or approved.
import { useMemo, useRef, useState } from "react";
import { Download } from "lucide-react";
import { buildQuotePdf, quoteFileName } from "@/app/(app)/outputs/quote-pdf";
import { QuoteDocument } from "@/app/(app)/outputs/quote-document";
import { quoteSketches } from "@/app/(app)/outputs/quote-sketches";
import { SheetStage } from "@/app/(app)/outputs/sheet-stage";
import { Button } from "@/components/button";
import { primeCatalogToo } from "@/lib/catalog/storage";
import type { ClientQuote, ClientSketch } from "@/lib/client-portal/types";
import { numberedUnits, reserveLabels } from "@/lib/design-document/groups";
import { reserveLine, seatCount } from "@/lib/design-document/seat-count";
import { eventPlan } from "@/lib/events/plan";
import type { EventSummary } from "@/lib/events/types";
import { zoneSheets } from "@/lib/outputs/zone-sheets";
import { quoteTitle } from "@/lib/quotes/layout";
import { seatLookups } from "@/lib/studio/catalog-resolver";
import { saveFile } from "@/lib/ui/save-file";

export function ClientQuoteView({ quote, sketch }: { quote: ClientQuote; sketch: ClientSketch }) {
  const { event, venueId, zoneIds, geometry } = sketch;
  // The sealed drawing may use a row today's sketch does not. In render, before anything resolves one.
  const [primed, setPrimed] = useState<ClientQuote | null>(null);
  if (primed !== quote) {
    primeCatalogToo(quote.products);
    setPrimed(quote);
  }
  const plan = useMemo(() => eventPlan({ venueId: venueId ?? undefined, zoneIds }, geometry), [venueId, zoneIds, geometry]);
  const sketches = useMemo(() => quoteSketches(zoneSheets(quote.content, plan), plan, reserveLabels(quote.content)), [quote.content, plan]);
  const seating = useMemo(() => {
    const c = seatCount(quote.content, seatLookups);
    return { tables: numberedUnits(quote.content).filter((u) => !u.reserve).length, seats: c.total, reserve: reserveLine(c) };
  }, [quote.content]);
  const summary: EventSummary = {
    id: event.id,
    clientName: quote.clientName,
    phone: "",
    date: event.date,
    time: event.time,
    eventType: quote.eventType,
    zoneIds,
    zonesLabel: event.where,
    guests: event.guests,
    step: 0,
    createdAt: quote.issuedAt,
  };

  const pagesRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"idle" | "making" | "failed" | "blocked">("idle");
  const download = async () => {
    setState("making");
    try {
      await document.fonts?.ready;
      const pages = [...(pagesRef.current?.querySelectorAll<HTMLElement>("[data-quote-page]") ?? [])];
      const file = await buildQuotePdf(pages, quoteFileName(quote.clientName, event.date), { title: quoteTitle(quote.eventType), author: quote.settings.businessName });
      setState((await saveFile(file)) === "blocked" ? "blocked" : "idle");
    } catch (e) {
      console.error("quote PDF failed", e);
      setState("failed");
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-lg bg-surface px-4 py-3 shadow-card">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">
            הצעה <span className="nums" dir="ltr">{quote.reference}</span> · נשלחה ב־<span className="nums">{new Date(quote.issuedAt).toLocaleDateString("he-IL")}</span>
          </p>
          {quote.moved && <p className="mt-0.5 text-[13px] text-warn-ink">הסקיצה עודכנה אחרי ההצעה. לשאלות על המחיר כדאי לפנות לסטודיו.</p>}
          <p role="status" className={"text-[13px] font-semibold " + (state === "failed" ? "text-alert-ink" : "text-muted")}>
            {state === "failed" ? "הפקת ה־PDF נכשלה. אפשר לנסות שוב." : state === "blocked" ? "ה־PDF מוכן. לחצו שוב על הורדה." : ""}
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => void download()} disabled={state === "making"}>
          <Download className="h-4 w-4" strokeWidth={1.8} aria-hidden />
          {state === "making" ? "מכין PDF…" : "הורדת PDF"}
        </Button>
      </div>
      <div className="flex min-h-0 flex-1 overflow-hidden rounded-lg shadow-card">
        <SheetStage pageSelector="[data-quote-page]" resetKey={quote.reference}>
          <QuoteDocument
            pagesRef={pagesRef}
            settings={quote.settings}
            event={summary}
            venueName={event.venueName}
            layout={quote.layout}
            sections={quote.sections}
            figures={quote.figures}
            photosOf={(s) => quote.photos[s.key] ?? []}
            pagePhoto={(key) => quote.photos[key]?.[0] ?? null}
            palette={quote.palette}
            seating={seating}
            sketches={sketches}
            reference={quote.reference}
            issuedAt={quote.issuedAt}
          />
        </SheetStage>
      </div>
    </div>
  );
}

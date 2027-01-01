"use client";
// The issued quote, as the studio sent it, read by its client (EVE-212, spec 2026-12-28 §4.2). The pages
// are the studio's own (app/(app)/outputs/quote-document.tsx), handed only what lib/client-portal/prices.ts
// let through. Nothing here is edited; the one thing to press is the approval (EVE-74).
import { useMemo, useRef, useState } from "react";
import { BadgeCheck, Download } from "lucide-react";
import { buildQuotePdf, quoteFileName } from "@/app/(app)/outputs/quote-pdf";
import { QuoteDocument } from "@/app/(app)/outputs/quote-document";
import { quoteSketches } from "@/app/(app)/outputs/quote-sketches";
import { SheetStage } from "@/app/(app)/outputs/sheet-stage";
import { Button } from "@/components/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { formatPrice } from "@/lib/catalog/format";
import { primeCatalogToo } from "@/lib/catalog/storage";
import { approveQuote } from "@/lib/client-portal/actions";
import type { QuoteAnswer } from "@/lib/client-portal/quote-answer";
import type { ClientQuote, ClientSketch } from "@/lib/client-portal/types";
import { numberedUnits, reserveLabels } from "@/lib/design-document/groups";
import { reserveLine, seatCount } from "@/lib/design-document/seat-count";
import { eventPlan } from "@/lib/events/plan";
import type { EventSummary } from "@/lib/events/types";
import { zoneSheets } from "@/lib/outputs/zone-sheets";
import { seatLookups } from "@/lib/studio/catalog-resolver";
import { saveFile } from "@/lib/ui/save-file";

const day = (ms: number) => new Date(ms).toLocaleDateString("he-IL");

/** Why there is no button, or what became of it. */
function answerLine(a: QuoteAnswer): string {
  switch (a.state) {
    case "approved":
      return `ההצעה אושרה ב־${day(a.at)}${a.by ? ` · ${a.by}` : ""}`;
    case "studio":
      return `הסטודיו רשם שההצעה אושרה ב־${day(a.at)}`;
    case "expired":
      return "תוקף ההצעה הסתיים. לאישור כדאי לפנות לסטודיו.";
    case "closed":
      return "לשאלות על ההצעה כדאי לפנות לסטודיו.";
    case "viewer":
      return "ההצעה פתוחה לכם לצפייה בלבד.";
    case "open":
      return a.earlier ? `הצעה קודמת אושרה ב־${day(a.earlier)}. זאת הצעה חדשה, והיא מחכה לאישור.` : "";
  }
}

/** `onStale`: the quote on the screen is no longer the one that stands, and is read again; the message says why. */
export function ClientQuoteView({ quote, sketch, onStale, onAnswered }: { quote: ClientQuote; sketch: ClientSketch; onStale: (message: string) => void; onAnswered: () => void }) {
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

  const [answer, setAnswer] = useState(quote.answer);
  const [asking, setAsking] = useState(false);
  const [sending, setSending] = useState(false);
  const [refused, setRefused] = useState("");
  const approve = async () => {
    setAsking(false);
    setSending(true);
    setRefused("");
    try {
      const done = await approveQuote(event.id, quote.issuedAt);
      if ("answer" in done) {
        setAnswer(done.answer);
        onAnswered();
      }
      else if (done.stale) onStale(done.error);
      else setRefused(done.error);
    } catch {
      setRefused("לא התקבל אישור שהתשובה נשמרה. אפשר ללחוץ שוב.");
    } finally {
      setSending(false);
    }
  };
  const agreed = answer.state === "approved" || answer.state === "studio";

  const pagesRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"idle" | "making" | "failed" | "blocked">("idle");
  const download = async () => {
    setState("making");
    try {
      await document.fonts?.ready;
      const pages = [...(pagesRef.current?.querySelectorAll<HTMLElement>("[data-quote-page]") ?? [])];
      const file = await buildQuotePdf(pages, quoteFileName(quote.clientName, event.date), { title: quote.title, author: quote.settings.businessName });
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
          <p role="status" className={"mt-0.5 flex items-center gap-1.5 text-[13px] " + (refused ? "font-semibold text-alert-ink" : agreed ? "font-semibold text-success-ink" : "text-ink-soft")}>
            {!refused && agreed && <BadgeCheck className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />}
            {refused || answerLine(answer)}
          </p>
          <p role="status" className={"text-[13px] font-semibold " + (state === "failed" ? "text-alert-ink" : "text-muted")}>
            {state === "failed" ? "הפקת ה־PDF נכשלה. אפשר לנסות שוב." : state === "blocked" ? "ה־PDF מוכן. לחצו שוב על הורדה." : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {answer.state === "open" && (
            <Button size="sm" onClick={() => setAsking(true)} disabled={sending}>
              <BadgeCheck className="h-4 w-4" strokeWidth={2} aria-hidden />
              {sending ? "שולח…" : "אישור ההצעה"}
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => void download()} disabled={state === "making"}>
            <Download className="h-4 w-4" strokeWidth={1.8} aria-hidden />
            {state === "making" ? "מכין PDF…" : "הורדת PDF"}
          </Button>
        </div>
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
      <ConfirmDialog
        open={asking}
        tone="neutral"
        icon={BadgeCheck}
        title="לאשר את הצעת המחיר?"
        facts={<>הצעה <span dir="ltr">{quote.reference}</span></>}
        body={
          <>
            <p>האישור הוא להצעה הזאת, בסך <strong className="nums text-ink">{formatPrice(quote.figures.total)}</strong>, כפי שנשלחה ב־{day(quote.issuedAt)}. הסטודיו יקבל עליו הודעה.</p>
            {quote.moved && <p className="text-warn-ink">הסקיצה עודכנה אחרי שההצעה נשלחה, והשינויים שבה לא כלולים במחיר הזה.</p>}
            <p>אם נדרשים גם הסכם או חתימה, הסטודיו יפנה אליכם בנפרד.</p>
          </>
        }
        confirmLabel="אישור ההצעה"
        confirmIcon={BadgeCheck}
        confirmFilled
        onConfirm={() => void approve()}
        onClose={() => setAsking(false)}
      />
    </div>
  );
}

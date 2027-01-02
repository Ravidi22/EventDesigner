"use client";
// The client's event, one screen at a time (EVE-213, EVE-212 §4.2). The screen is in the address, so Back
// goes to the one before. The sketch stays mounted once it has been opened: its autosave waits 700 ms, and
// leaving it must not drop what was just drawn. Hidden it keeps its size, so the plan is where it was left,
// and it hears no keys.
import { useCallback, useEffect, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { ReceiptText } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { SeatingPending } from "@/components/seating/seating-pending";
import { SeatingScreen } from "@/components/seating/seating-screen";
import { CanvasPendingCard, PendingEndPanel } from "@/components/canvas-pending";
import { PanelFoot } from "@/components/doc-shell";
import { EmptyState } from "@/components/empty-state";
import { PAGE_GUTTER, SURFACE_FRAME } from "@/components/page-gutter";
import { primeCatalog } from "@/lib/catalog/storage";
import { fetchClientQuote, fetchClientStatus } from "@/lib/client-portal/actions";
import type { ClientQuote, ClientSketch, ClientStatus } from "@/lib/client-portal/types";
import { fetchSeating, fetchSeatingPlan } from "@/lib/seating/actions";
import type { SeatingPlan, SeatingView } from "@/lib/seating/view";
import type { ClientPerson } from "../../client-shell";
import { ClientSketchView, type SketchMode } from "./client-sketch";
import { EventHome } from "./event-home";
import { QUOTE_SHEETS } from "./quote-sheets";
import { EventShell, hrefOf, tabOf, type Tab } from "./event-shell";

// The quote's pages are the studio's own document: a client whose studio shows no price never loads them.
const ClientQuoteView = dynamic(() => import("./client-quote").then((m) => m.ClientQuoteView), { loading: () => <QuotePending /> });

const POLL_MS = 60_000;

/** What the studio shows them now: a page that stands open hears of a quote that was opened or sent since. */
function useStatus(eventId: string, first: ClientStatus) {
  const [status, setStatus] = useState(first);
  const refresh = useCallback(
    () =>
      fetchClientStatus(eventId).then(setStatus, () => {
        // Unread, it stays as it was: every screen asks the server for itself anyway.
      }),
    [eventId],
  );
  useEffect(() => {
    const ask = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", ask);
    const t = window.setInterval(ask, POLL_MS);
    return () => {
      window.removeEventListener("focus", ask);
      window.clearInterval(t);
    };
  }, [refresh]);
  return { status, refresh };
}

export function ClientEvent({ sketch, person, others, status: first }: { sketch: ClientSketch; person: ClientPerson; others: boolean; status: ClientStatus }) {
  const { event } = sketch;
  // Before anything draws the plan, here or in the sketch (lib/catalog/storage.ts).
  useState(() => {
    primeCatalog(sketch.products);
    return true;
  });
  const { status, refresh } = useStatus(event.id, first);
  const tab = tabOf(useSearchParams().get("tab"), status.prices);
  const [drawn, setDrawn] = useState(tab === "sketch");
  if (tab === "sketch" && !drawn) setDrawn(true);
  const [mode, setMode] = useState<SketchMode>(!sketch.proposal ? "view" : sketch.proposal.status === "submitted" ? "sent" : "edit");
  const open = (next: Tab) => {
    if (next === tab) return;
    window.history.pushState(null, "", hrefOf(event.id, next));
    document.getElementById("main")?.scrollTo(0, 0);
    void refresh();
  };
  return (
    <EventShell
      person={person}
      event={{ id: event.id, venueName: event.venueName, date: event.date, studio: event.studio, others }}
      status={status}
      here={tab}
      onOpen={open}
    >
      <div className={"relative flex flex-col " + (tab === "home" ? "min-h-full" : "h-full")}>
        {drawn && (
          <section aria-label="סקיצה" inert={tab !== "sketch"} className={tab === "sketch" ? "flex min-h-0 flex-1 flex-col" : "invisible absolute inset-0 flex flex-col overflow-hidden"}>
            <ClientSketchView sketch={sketch} active={tab === "sketch"} onMode={setMode} />
          </section>
        )}
        {tab === "home" && (
          <div className={PAGE_GUTTER}>
            <EventHome sketch={sketch} status={status} mode={mode} onOpen={open} />
          </div>
        )}
        {tab === "seating" && (
          <section aria-label="הושבה" className="flex min-h-[26rem] flex-1 flex-col">
            <ClientSeating eventId={event.id} />
          </section>
        )}
        {tab === "quote" && (
          <section aria-label="הצעת מחיר" className="flex min-h-[26rem] flex-1 flex-col">
            <ClientQuoteTab sketch={sketch} issuedAt={status.quote?.issuedAt} onAnswered={() => void refresh()} />
          </section>
        )}
      </div>
    </EventShell>
  );
}

function ClientSeating({ eventId }: { eventId: string }) {
  const [read, setRead] = useState<{ view: SeatingView; plan: SeatingPlan | null } | "failed" | null>(null);
  useEffect(() => {
    let live = true;
    Promise.all([fetchSeating(eventId), fetchSeatingPlan(eventId)]).then(
      ([view, plan]) => live && setRead({ view, plan }),
      () => live && setRead("failed"),
    );
    return () => {
      live = false;
    };
  }, [eventId]);
  if (read === "failed") return <p className="rounded-lg bg-surface px-5 py-10 text-center text-sm text-ink-soft shadow-card">רשימת האורחים לא נטענה. כדאי לרענן את העמוד.</p>;
  return read ? <SeatingScreen initial={read.view} plan={read.plan} /> : <SeatingPending />;
}

/** The quote's card with no quote in it: none was sent, or it was not read. */
function QuoteMessage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={SURFACE_FRAME + " flex items-center justify-center"}>
      <EmptyState icon={ReceiptText} title={title} body={children} />
    </div>
  );
}

/** …and while it is read: the card's two columns, as /outputs draws its own. */
function QuotePending() {
  return (
    <div className={SURFACE_FRAME}>
      <CanvasPendingCard label="טוען את ההצעה…" sheets={QUOTE_SHEETS} endPanel={<PendingEndPanel screen="client-quote" title="הצעת מחיר" foot={<PanelFoot info="טוען…" />} />} />
    </div>
  );
}

/** `issuedAt`: the newest quote known of. One sent while the page is open is read in its place. */
function ClientQuoteTab({ sketch, issuedAt, onAnswered }: { sketch: ClientSketch; issuedAt?: number; onAnswered: () => void }) {
  const eventId = sketch.event.id;
  const [quote, setQuote] = useState<ClientQuote | "none" | "failed" | null>(null);
  // The quote changed under the client's press: read again, under the words that say so.
  const [notice, setNotice] = useState("");
  const [reads, setReads] = useState(0);
  useEffect(() => {
    let live = true;
    fetchClientQuote(eventId).then(
      (q) => live && setQuote(q ?? "none"),
      () => live && setQuote("failed"),
    );
    return () => {
      live = false;
    };
  }, [eventId, reads, issuedAt]);
  const again = (message: string) => {
    setNotice(message);
    setReads((n) => n + 1);
  };
  const said = (page: ReactNode) => (
    <>
      {notice && (
        <p role="alert" className="shrink-0 rounded-md bg-warn-tint px-4 py-3 text-[13px] font-semibold text-warn-ink md:mb-3">
          {notice}
        </p>
      )}
      {page}
    </>
  );
  if (quote === "failed") return <QuoteMessage title="הצעת המחיר לא נטענה">כדאי לרענן את העמוד.</QuoteMessage>;
  if (quote === "none") return said(<QuoteMessage title={notice ? "אין כרגע הצעת מחיר פתוחה" : "הסטודיו עוד לא שלח הצעת מחיר"}>כשתישלח, היא תופיע כאן ותקבלו הודעה.</QuoteMessage>);
  if (!quote) return <QuotePending />;
  return said(
    // A fresh screen whenever what was read says otherwise.
    <ClientQuoteView key={`${quote.issuedAt}-${JSON.stringify(quote.answer)}`} quote={quote} sketch={sketch} onStale={again} onAnswered={onAnswered} />,
  );
}

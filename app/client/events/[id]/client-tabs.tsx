"use client";
// The client's event, one tab at a time (EVE-213; EVE-212 §4.2 adds its own beside these). The sketch
// stays mounted once it has been opened: its autosave waits 700 ms, and a tab switch must not drop what
// was just drawn. Hidden it keeps its size, so the plan is where it was left, and it hears no keys.
import { useEffect, useState, type ReactNode } from "react";
import { tabPanelProps, UnderlineTabs } from "@/components/underline-tabs";
import { SeatingPending } from "@/components/seating/seating-pending";
import { SeatingScreen } from "@/components/seating/seating-screen";
import type { ClientQuote, ClientSketch } from "@/lib/client-portal/types";
import { fetchSeating, fetchSeatingPlan } from "@/lib/seating/actions";
import type { SeatingPlan, SeatingView } from "@/lib/seating/view";
import { fetchClientQuote } from "@/lib/client-portal/actions";
import dynamic from "next/dynamic";
import { ClientSketchView } from "./client-sketch";

// The quote's pages are the studio's own document: a client whose studio shows no price never loads them.
const ClientQuoteView = dynamic(() => import("./client-quote").then((m) => m.ClientQuoteView), { loading: () => <QuoteMessage>טוען את ההצעה…</QuoteMessage> });

export type Tab = "sketch" | "seating" | "quote";
const ID = "client-event";

export function ClientTabs({ sketch, initialTab }: { sketch: ClientSketch; initialTab: Tab }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [drawn, setDrawn] = useState(initialTab === "sketch");
  const open = (next: Tab) => {
    setTab(next);
    if (next === "sketch") setDrawn(true);
    const url = new URL(window.location.href);
    if (next === "sketch") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.replaceState(window.history.state, "", url);
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <UnderlineTabs
        label="האירוע"
        idBase={ID}
        value={tab}
        onChange={open}
        options={[
          { id: "sketch", label: "סקיצה" },
          { id: "seating", label: "הושבה" },
          ...(sketch.prices !== "off" ? [{ id: "quote" as const, label: "הצעת מחיר" }] : []),
        ]}
      />
      <div className="relative flex min-h-0 flex-1 flex-col">
        {drawn && (
          <div {...tabPanelProps(ID, "sketch")} inert={tab !== "sketch"} className={tab === "sketch" ? "flex min-h-0 flex-1 flex-col" : "invisible absolute inset-0 flex flex-col overflow-hidden"}>
            <ClientSketchView sketch={sketch} active={tab === "sketch"} />
          </div>
        )}
        {tab === "seating" && (
          <div {...tabPanelProps(ID, "seating")} className="flex h-[calc(100dvh-9.5rem)] min-h-[30rem] flex-col">
            <ClientSeating eventId={sketch.event.id} />
          </div>
        )}
        {tab === "quote" && (
          <div {...tabPanelProps(ID, "quote")} className="flex h-[calc(100dvh-9.5rem)] min-h-[30rem] flex-col">
            <ClientQuoteTab sketch={sketch} />
          </div>
        )}
      </div>
    </div>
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

function QuoteMessage({ children }: { children: ReactNode }) {
  return <p className="rounded-lg bg-surface px-5 py-10 text-center text-sm text-ink-soft shadow-card">{children}</p>;
}

function ClientQuoteTab({ sketch }: { sketch: ClientSketch }) {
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
  }, [eventId, reads]);
  const again = (message: string) => {
    setNotice(message);
    setReads((n) => n + 1);
  };
  const said = (page: ReactNode) => (
    <>
      {notice && (
        <p role="alert" className="mb-3 shrink-0 rounded-md bg-surface px-4 py-3 text-[13px] font-semibold text-warn-ink shadow-card">
          {notice}
        </p>
      )}
      {page}
    </>
  );
  if (quote === "failed") return <QuoteMessage>הצעת המחיר לא נטענה. כדאי לרענן את העמוד.</QuoteMessage>;
  if (quote === "none") return said(<QuoteMessage>{notice ? "אין כרגע הצעת מחיר פתוחה." : "הסטודיו עוד לא שלח הצעת מחיר. כשתישלח, היא תופיע כאן."}</QuoteMessage>);
  if (!quote) return <QuoteMessage>טוען את ההצעה…</QuoteMessage>;
  return said(
    // A fresh screen whenever what was read says otherwise.
    <ClientQuoteView key={`${quote.issuedAt}-${JSON.stringify(quote.answer)}`} quote={quote} sketch={sketch} onStale={again} />,
  );
}

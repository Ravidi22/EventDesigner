"use client";
// The event's opening page: when and where, what waits for the client, and a way into each screen that says
// how things stand there. Counts only: no guest's name and no price is read for it.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Armchair, BadgeCheck, Box, ChevronLeft, PenTool, Phone, ReceiptText, type LucideIcon } from "lucide-react";
import { LayoutThumb } from "@/components/layout-card";
import { startRoom } from "@/lib/client-portal/layouts";
import type { ClientSketch, ClientStatus } from "@/lib/client-portal/types";
import { reserveLabels } from "@/lib/design-document/groups";
import { seatCount } from "@/lib/design-document/seat-count";
import { eventPlan } from "@/lib/events/plan";
import { israelDay } from "@/lib/client-messages/rules";
import { fetchSeatedCounts } from "@/lib/seating/actions";
import type { SeatedCounts } from "@/lib/seating/view";
import { seatLookups } from "@/lib/studio/catalog-resolver";
import type { SketchMode } from "./client-sketch";
import type { Tab } from "./event-shell";

const noon = (iso: string) => new Date(`${iso}T12:00:00`);
const longDate = (iso: string) => noon(iso).toLocaleDateString("he-IL", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const daysTo = (iso: string) => Math.round((noon(iso).getTime() - noon(israelDay(new Date())).getTime()) / 86_400_000);
const howFar = (days: number) => (days === 0 ? "היום!" : days === 1 ? "מחר" : days === 2 ? "בעוד יומיים" : days > 0 ? `בעוד ${days} ימים` : "");
const guestsWords = (n: number) => (n === 1 ? "אורח אחד" : `${n} אורחים`);

interface Step {
  key: string;
  icon: LucideIcon;
  title: string;
  body: string;
  tab: Tab;
}

export function EventHome({ sketch, status, mode, onOpen }: { sketch: ClientSketch; status: ClientStatus; mode: SketchMode; onOpen: (tab: Tab) => void }) {
  const { event, designer, outcome } = sketch;
  const editor = event.role === "editor";
  const plan = useMemo(() => eventPlan({ venueId: sketch.venueId ?? undefined, zoneIds: sketch.zoneIds }, sketch.geometry), [sketch]);
  // An event with no zone chosen yet is anywhere in the venue.
  const room = useMemo(() => startRoom(plan.zones.length ? plan : { ...plan, zones: plan.all }, designer.content), [plan, designer.content]);
  const tables = designer.content.tables.length - reserveLabels(designer.content).size;
  const seats = useMemo(() => seatCount(designer.content, seatLookups).total, [designer.content]);

  const [counts, setCounts] = useState<SeatedCounts | "failed" | null>(null);
  useEffect(() => {
    let live = true;
    fetchSeatedCounts(event.id).then(
      (c) => live && setCounts(c),
      () => live && setCounts("failed"),
    );
    return () => {
      live = false;
    };
  }, [event.id]);
  const guests = counts && counts !== "failed" ? counts : null;
  const waiting = guests ? guests.people - guests.seated : 0;

  const answer = status.quote?.answer;
  const steps: Step[] = [
    ...(answer?.state === "open" ? [{ key: "quote", icon: ReceiptText, title: "הצעת המחיר מחכה לאישור שלכם", body: "לעבור עליה ולאשר", tab: "quote" as const }] : []),
    ...(mode === "edit" ? [{ key: "draft", icon: PenTool, title: "התחלתם להציע שינויים בסקיצה", body: "הם נשמרו, ועוד לא נשלחו למעצב", tab: "sketch" as const }] : []),
    ...(mode === "view" && outcome
      ? [
          {
            key: "outcome",
            icon: BadgeCheck,
            title: outcome.accepted === 0 ? "המעצב השיב על השינויים שהצעתם" : outcome.accepted === outcome.total ? "המעצב אישר את השינויים שהצעתם" : `המעצב אישר ${outcome.accepted} מתוך ${outcome.total} שינויים`,
            body: outcome.reply || "לסקיצה המעודכנת",
            tab: "sketch" as const,
          },
        ]
      : []),
    ...(editor && guests && !guests.lockedAt && guests.people === 0 ? [{ key: "list", icon: Armchair, title: "להוסיף את רשימת האורחים", body: "מדביקים אותה כמו שהיא, מאקסל או מוואטסאפ", tab: "seating" as const }] : []),
    ...(editor && guests && !guests.lockedAt && waiting > 0 ? [{ key: "seats", icon: Armchair, title: waiting === 1 ? "אורח אחד עוד בלי שולחן" : `${waiting} אורחים עוד בלי שולחן`, body: "לשבץ אותם בהושבה", tab: "seating" as const }] : []),
  ];

  const far = event.date ? howFar(daysTo(event.date)) : "";
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-4 lg:grid-cols-3">
      <section className="hero-card flex flex-col justify-between gap-8 rounded-lg p-6 text-on-hero max-md:p-5 lg:col-span-2">
        <div>
          <h2 className="font-display text-[2.25rem] leading-[1.1] font-extrabold text-balance max-md:text-[1.75rem]">{event.venueName ?? "המתחם טרם נבחר"}</h2>
          <p className="nums mt-2 text-[15px] font-semibold">
            {event.date ? longDate(event.date) : "התאריך טרם נקבע"}
            {event.time && ` · ${event.time}`}
          </p>
          {(event.where || event.guests > 0) && <p className="nums mt-1 text-[15px]">{[event.where, event.guests > 0 && guestsWords(event.guests)].filter(Boolean).join(" · ")}</p>}
        </div>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          {far && <p className="nums font-display text-h1 font-extrabold">{far}</p>}
          <p className="text-[13px] leading-relaxed">
            העיצוב של <strong className="font-bold">{event.studio.name || event.studioName}</strong>
            {event.studio.phone && (
              <a href={`tel:${event.studio.phone}`} className="ms-3 inline-flex min-h-8 items-center gap-1.5 font-bold hover:underline">
                <Phone className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
                <bdi dir="ltr" className="nums">
                  {event.studio.phone}
                </bdi>
              </a>
            )}
          </p>
        </div>
      </section>

      <section className="card flex flex-col rounded-lg p-5">
        <h2 className="text-base font-bold text-ink">מה מחכה לכם</h2>
        {steps.length > 0 ? (
          <ul className="mt-2 flex flex-col">
            {steps.map((s) => (
              <li key={s.key} className="border-b border-border-soft last:border-b-0">
                <button type="button" onClick={() => onOpen(s.tab)} className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-md px-2 py-3 text-start transition-colors hover:bg-accent-tint">
                  <s.icon className="h-5 w-5 shrink-0 text-accent" strokeWidth={1.6} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-ink">{s.title}</span>
                    <span className="block text-[13px] text-muted">{s.body}</span>
                  </span>
                  <ChevronLeft className="h-4 w-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">{counts === null ? "טוען…" : mode === "sent" ? "השינויים שלכם אצל המעצב. תקבלו הודעה כשיענה." : "אין כרגע משהו שמחכה לכם. כשיהיה חדש, הפעמון למעלה יגיד."}</p>
        )}
      </section>

      <Card icon={PenTool} title="סקיצה" onOpen={() => onOpen("sketch")} className="lg:col-span-2" line={tables > 0 ? `${tables === 1 ? "שולחן אחד" : `${tables} שולחנות`} · ${seats} מקומות` : "עוד אין שולחנות בסקיצה"} note={mode === "sent" ? "השינויים שלכם מחכים למעצב" : mode === "edit" ? "יש לכם שינויים שלא נשלחו" : editor ? "לצפייה ולהצעת שינויים" : "לצפייה"}>
        {room.regions.length > 0 && (
          <span className="absolute inset-0 block overflow-hidden rounded-md bg-inset p-2">
            <LayoutThumb room={room} tables={designer.content.tables} />
          </span>
        )}
      </Card>
      <div className="flex flex-col gap-4">
      <Card
        icon={Armchair}
        title="הושבה"
        onOpen={() => onOpen("seating")}
        line={counts === null ? "טוען…" : !guests ? "לא ניתן לטעון כרגע" : guests.people === 0 ? "עוד אין רשימת אורחים" : `${guests.seated} מתוך ${guestsWords(guests.people)} משובצים`}
        note={guests?.lockedAt ? "ההושבה ננעלה על ידי הסטודיו" : "רשימת האורחים ומי יושב איפה"}
      >
        {guests && guests.people > 0 && (
          <span aria-hidden className="block h-2 overflow-hidden rounded-full bg-tray">
            <span className="block h-full rounded-full bg-cta" style={{ width: `${Math.round((guests.seated / guests.people) * 100)}%` }} />
          </span>
        )}
      </Card>
        {status.prices !== "off" && (
          <Card
            icon={ReceiptText}
            title="הצעת מחיר"
            onOpen={() => onOpen("quote")}
            line={!answer ? "הסטודיו עוד לא שלח הצעה" : answer.state === "open" ? "מחכה לאישור שלכם" : answer.state === "approved" || answer.state === "studio" ? "ההצעה אושרה" : answer.state === "expired" ? "תוקף ההצעה הסתיים" : "לצפייה בהצעה"}
            note={answer ? "ההצעה כפי שנשלחה, עם הורדה ל־PDF" : "כשתישלח, היא תופיע כאן"}
          />
        )}
        <Card icon={Box} title="תלת-ממד" href={`/client/events/${event.id}/scene`} line="להסתובב באירוע שלכם" note="האולם כמו שהמעצב תכנן אותו" />
      </div>
    </div>
  );
}

function Card({ icon: Icon, title, line, note, onOpen, href, className: outer = "", children }: { className?: string; icon: LucideIcon; title: string; line: string; note: string; onOpen?: () => void; href?: string; children?: ReactNode }) {
  const className = "group card flex flex-1 flex-col gap-4 rounded-lg p-5 text-start transition-shadow hover:shadow-floating focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " + outer;
  const body = (
    <>
      <span className="flex w-full items-center gap-3">
        <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent-wash text-accent-deep">
          <Icon className="h-5 w-5" strokeWidth={1.6} />
        </span>
        <span className="min-w-0 flex-1 text-base font-bold text-ink">{title}</span>
        <ChevronLeft className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:-translate-x-0.5" strokeWidth={1.75} aria-hidden />
      </span>
      {children && <span className={"block w-full" + (outer ? " relative min-h-44 flex-1" : "")}>{children}</span>}
      <span className="block">
        <span className="nums block text-sm font-semibold text-ink">{line}</span>
        <span className="mt-0.5 block text-[13px] text-muted">{note}</span>
      </span>
    </>
  );
  // The 3D is a page of its own, and always loaded whole (./../../client-shell.tsx says why).
  return href ? (
    <a href={href} className={className}>
      {body}
    </a>
  ) : (
    <button type="button" onClick={onOpen} className={className}>
      {body}
    </button>
  );
}

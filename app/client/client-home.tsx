"use client";

import Link from "next/link";
import { CalendarDays, CalendarHeart, ChevronLeft, MapPin, Palette, Users } from "lucide-react";
import { formatEventDate } from "@/lib/events/types";
import type { ClientEvent } from "@/lib/client-portal/types";
import { EmptyState } from "@/components/empty-state";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { ClientHomeShell, type ClientPerson } from "./client-shell";

// The client's events, in their shell. Seen with none or with several: one event opens by itself (./page.tsx).
//
// THE EMPTY STATE IS THE HONEST ONE. Sharing an event is a deliberate act by the designer, so an account
// with no shared event says exactly that, rather than showing a skeleton of a plan that is coming.
export function ClientHome({ person, events }: { person: ClientPerson; events: ClientEvent[] }) {
  return (
    <ClientHomeShell here="events" title={events.length > 1 ? "האירועים שלכם" : "האירוע שלכם"} person={person}>
      <div className={PAGE_GUTTER}>{events.length === 0 ? <NothingShared /> : <EventList events={events} />}</div>
    </ClientHomeShell>
  );
}

function NothingShared() {
  return (
    <div className="rounded-lg card">
      <EmptyState
        icon={CalendarHeart}
        title="החשבון שלכם מוכן"
        body={
          <>
            עדיין לא שותף איתכם אירוע. כשהמעצב ישתף את האירוע שלכם, הוא יופיע כאן: התאריך, המתחם, והסקיצה שאפשר להזיז בה שולחנות ולשלוח למעצב לאישור.
            <span className="mt-3 block text-[13px] text-muted">אם כבר יש לכם אירוע בתכנון, בקשו מהמעצב לשתף אותו עם כתובת האימייל שאיתה נרשמתם.</span>
          </>
        }
      />
    </div>
  );
}

function EventList({ events }: { events: ClientEvent[] }) {
  return (
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,22rem),1fr))] gap-4">
        {events.map((e) =>
          // A closed studio's event stays on the list, saying so (EVE-22) — it opens nothing any more.
          e.studioClosed ? (
            <div key={e.id} className="block rounded-lg card p-6">
              <EventFacts event={e} />
              <p className="mt-5 border-t border-border pt-4 text-sm text-ink-soft">
                הסטודיו סגר את החשבון ב־Eve, והסקיצה כבר לא זמינה כאן. שאלות על האירוע - לסטודיו.
              </p>
            </div>
          ) : (
            <Link
              key={e.id}
              href={`/client/events/${e.id}`}
              className="group block rounded-lg card p-6 transition-shadow hover:shadow-floating focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <EventFacts event={e} />
              <p className="mt-5 flex items-center justify-between gap-3 border-t border-border pt-4 text-sm font-semibold text-accent">
                לאירוע: הסקיצה, ההושבה והתלת-ממד
                <ChevronLeft className="h-4 w-4 shrink-0 transition-transform group-hover:-translate-x-0.5" strokeWidth={1.75} />
              </p>
            </Link>
          ),
        )}
      </div>
  );
}

function EventFacts({ event: e }: { event: ClientEvent }) {
  return (
    <>
      <h2 className="font-display text-h2 text-ink">{e.venueName ?? "המתחם טרם נבחר"}</h2>
      <dl className="mt-4 flex flex-col gap-2.5 text-sm text-ink-soft">
        <Row icon={CalendarDays} label="תאריך">
          {formatEventDate(e.date)}
          {e.time ? ` · ${e.time}` : ""}
        </Row>
        {e.where && (
          <Row icon={MapPin} label="איפה">
            {e.where}
          </Row>
        )}
        {e.guests > 0 && (
          <Row icon={Users} label="אורחים">
            <span className="nums">{e.guests}</span> אורחים
          </Row>
        )}
        {e.studioName && (
          <Row icon={Palette} label="העיצוב">
            העיצוב של {e.studioName}
          </Row>
        )}
      </dl>
    </>
  );
}

function Row({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof CalendarDays;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <Icon className="h-[18px] w-[18px] shrink-0 text-muted" strokeWidth={1.4} />
      <dt className="sr-only">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

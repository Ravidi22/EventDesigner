"use client";

import Link from "next/link";
import { CalendarDays, ChevronLeft, MapPin, Users } from "lucide-react";
import { formatEventDate } from "@/lib/events/types";
import type { ClientEvent } from "@/lib/client-portal/types";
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
    <div className="mx-auto max-w-2xl rounded-lg card p-8 text-center">
      <h2 className="font-display text-h2 text-ink text-balance">החשבון שלכם מוכן</h2>
      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-ink-soft">
        עדיין לא שותף איתכם אירוע. כשהמעצב ישתף את האירוע שלכם, הוא יופיע כאן - עם התאריך, המתחם
        והסקיצה שהוכנה עבורכם, שאפשר להזיז בה שולחנות ולשלוח למעצב לאישור.
      </p>
      <p className="mx-auto mt-5 max-w-md text-xs leading-relaxed text-muted">
        אם כבר יש לכם אירוע בתכנון, בקשו מהמעצב לשתף אותו עם כתובת האימייל שאיתה נרשמתם.
      </p>
    </div>
  );
}

function EventList({ events }: { events: ClientEvent[] }) {
  return (
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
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
      <p className="font-label text-[10px] font-medium uppercase tracking-[3px] text-quiet" dir="ltr">
        {e.studioName}
      </p>
      <h2 className="mt-2 font-display text-h2 text-ink">{e.venueName ?? "המתחם טרם נבחר"}</h2>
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
            <span className="nums">{e.guests}</span>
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

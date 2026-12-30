"use client";

import { type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Box, PenTool, Presentation, Printer } from "lucide-react";
import { EventWorkspaceProvider, useEventWorkspace } from "@/lib/events/use-workspace";
import { formatEventDate, zonesLabelOf, type EventSummary } from "@/lib/events/types";
import { HeaderSlot, PhoneTabsSlot } from "@/components/header-slot";
import { PhoneTab } from "@/components/phone-tabs";
import { SkeletonText } from "@/components/skeleton";

// The studio and the operational outputs are surfaces OF an event, not pages of the app — which is
// why neither sits in the sidebar. You arrive by opening an event (from the flow, or from the
// production runway afterwards), and the top bar is what says which event you are inside and lets
// you cross between the two without going back out to a list first.
//
// ONE bar, the shell's own (HeaderSlot), laid out as the meeting's header is: the event's name in
// the title's place with its zones and date under it, the way across in the middle, the way out at
// the end — and the work under it in the same white card the meeting puts it in. It used to be a
// second, flat strip under the shell's card, under a title that said what the tab beside it said.
//
// `no-print` throughout: the outputs underneath are the deliverable, and app chrome on a page the
// crew carries around the hall is noise.
export type EventSurfaceTab = "studio" | "outputs" | "scene";

const SCREENS: readonly { tab: EventSurfaceTab; href: string; label: string; icon: typeof PenTool }[] = [
  { tab: "studio", href: "/studio", label: "סטודיו", icon: PenTool },
  { tab: "outputs", href: "/outputs", label: "פלטים", icon: Printer },
  { tab: "scene", href: "/scene", label: "תלת-ממד", icon: Box },
];

/** The white card the work sits in — the meeting's own, shared with the pending view so the two
 *  cannot drift. */
const SURFACE_FRAME =
  "h-full overflow-hidden rounded-lg max-md:rounded-b-none bg-surface shadow-card print:block print:h-auto print:overflow-visible print:rounded-none print:bg-transparent print:shadow-none";

export function EventSurface({ active, children }: { active: EventSurfaceTab; children: ReactNode }) {
  // THE surface's one read, for the header AND for the screen inside it — see lib/events/
  // use-workspace.tsx. The header used to resolve the event for itself while the screen resolved
  // the same event again a moment later, which was two round trips for one answer.
  return (
    <EventWorkspaceProvider>
      <SurfaceHeader active={active} />
      <div className={SURFACE_FRAME}>{children}</div>
    </EventWorkspaceProvider>
  );
}

/** The surface before its page has arrived (the routes' loading.tsx, spec 2026-11-29 §6): the same
 *  bar with the event's name still being read, and the same card. No provider — a pending view reads
 *  nothing. */
export function PendingSurface({ active, children }: { active: EventSurfaceTab; children: ReactNode }) {
  return (
    <>
      <SurfaceBar active={active} event={null} state="pending" />
      <div className={SURFACE_FRAME}>{children}</div>
    </>
  );
}

function SurfaceHeader({ active }: { active: EventSurfaceTab }) {
  // Three answers, never confused: still reading (a bar where the name goes), read and there is none
  // ("אין אירוע פעיל"), and the read FAILED — no answer at all (SK-2). The bar used to say "אין אירוע
  // פעיל" for the second the read was out, which was false for every event that exists.
  const { workspace, ready, failed } = useEventWorkspace();
  return <SurfaceBar active={active} event={workspace?.event ?? null} state={failed ? "failed" : ready ? "ready" : "pending"} />;
}

function SurfaceBar({ active, event, state }: { active: EventSurfaceTab; event: EventSummary | null; state: "pending" | "ready" | "failed" }) {
  const reading = !event && state === "pending";
  return (
    <>
    {/* On a phone the event's three screens are the bar at the foot, where the app's own tabs stand
        outside an event (EVE-215). */}
    <PhoneTabsSlot>
      <nav className="flex flex-1 items-stretch" aria-label="מסכי האירוע">
        {SCREENS.map((s) => (
          <PhoneTab key={s.tab} href={s.href} icon={s.icon} label={s.label} active={active === s.tab} />
        ))}
      </nav>
    </PhoneTabsSlot>
    <HeaderSlot>
      <Link
        href="/production"
        title="חזרה להפקה"
        aria-label="חזרה להפקה"
        className="-ms-2 flex h-9 w-9 shrink-0 max-md:-ms-1 max-md:h-11 max-md:w-11 items-center justify-center rounded-md text-muted transition-colors hover:bg-accent-tint hover:text-accent-hover"
      >
        <ArrowRight className="h-[18px] w-[18px]" strokeWidth={1.75} />
      </Link>

      <div className="flex min-w-0 flex-1 flex-col justify-center leading-tight">
        <h1 className="truncate font-display text-[1.625rem] leading-[1.15] font-extrabold text-ink max-md:text-[1.25rem]">
          {event?.clientName ??
            (reading ? (
              <>
                <SkeletonText width="12rem" />
                <span className="sr-only">טוען את האירוע…</span>
              </>
            ) : state === "failed" ? (
              "האירוע לא נטען"
            ) : (
              "אין אירוע פעיל"
            ))}
        </h1>
        {/* While reading, the facts line is a bar too: nearly every surface has an event, and the name
            would otherwise rise half a line when its facts arrive under it. */}
        {(event || reading) && (
          <span className="truncate text-xs text-muted">
            {event ? (
              <>
                {zonesLabelOf(event)} · {formatEventDate(event.date)}
              </>
            ) : (
              <SkeletonText width="8rem" />
            )}
          </span>
        )}
      </div>

      {/* The meeting's stepper rail, holding the event's three working screens. */}
      <nav className="flex shrink-0 items-center gap-0.5 rounded-pill bg-inset p-1 max-md:hidden" aria-label="מסכי האירוע">
        {SCREENS.map((s) => (
          <Tab key={s.tab} href={s.href} icon={s.icon} active={active === s.tab}>
            {s.label}
          </Tab>
        ))}
      </nav>

      <div className="flex flex-1 justify-end max-md:flex-none">
        {event && (
          <Link
            href="/meeting"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 max-md:h-11 max-md:w-11 max-md:justify-center max-md:px-0 text-sm font-medium text-ink-soft transition-colors hover:bg-accent-tint hover:text-accent-hover"
          >
            <Presentation className="h-4 w-4" strokeWidth={1.75} />
            <span className="max-md:sr-only">מצב פגישה</span>
          </Link>
        )}
      </div>
    </HeaderSlot>
    </>
  );
}

function Tab({
  href,
  icon: Icon,
  active,
  children,
}: {
  href: string;
  icon: typeof PenTool;
  active: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={
        "inline-flex items-center gap-1.5 rounded-pill px-3.5 py-1.5 text-caption transition-colors " +
        (active ? "bg-accent-tint font-bold text-accent" : "font-semibold text-ink-soft hover:bg-surface hover:text-ink")
      }
    >
      <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
      {children}
    </Link>
  );
}

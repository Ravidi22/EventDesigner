"use client";

import type { ReactNode } from "react";
import { Package, TriangleAlert, Truck, Warehouse } from "lucide-react";
import type { Runway, RunwayRow } from "@/lib/production/runway";
import { shiftDays } from "@/lib/production/runway";

// The week view (2026-12-03, the user's "Production" board, 1b: "Two weeks, no side-scroll · setup
// and event times, deliveries, crew load per day · collisions shown in the grid"). The same rows as
// the list, laid on the days they occupy: the event itself on its day, its setup (load time, arrival)
// on its setup day, the suppliers delivering for it, and how many of the studio's people are out.
// Fourteen cells, seven across — the screen still never scrolls sideways.

export const WEEK_DAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
const dm = (iso: string) => `${Number(iso.slice(8, 10))}.${Number(iso.slice(5, 7))}`;

/** The Sunday on or before `iso`. */
export function sundayOf(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return shiftDays(iso, -d.getUTCDay());
}

export function rangeLabel(from: string): string {
  const to = shiftDays(from, 13);
  const f = (iso: string, month: boolean) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("he-IL", { day: "numeric", ...(month ? { month: "long" } : {}), timeZone: "UTC" });
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  return `⁧${sameMonth ? f(from, false) : f(from, true)} – ${f(to, true)}⁩`;
}

export interface WeekLayers {
  confirmed: boolean;
  pending: boolean;
  deliveries: boolean;
  crew: boolean;
}

export function WeekView({
  from,
  today,
  rows,
  runway,
  layers,
  selectedId,
  onOpen,
}: {
  /** The first Sunday shown. */
  from: string;
  today: string;
  /** The rows the search leaves. */
  rows: readonly RunwayRow[];
  runway: Runway;
  layers: WeekLayers;
  selectedId: string | null;
  onOpen: (id: string) => void;
}) {
  const days = Array.from({ length: 14 }, (_, i) => shiftDays(from, i));
  const shown = rows.filter((r) => r.event.date && (r.lane === "production" ? layers.confirmed : r.lane === "proposal" ? layers.pending : r.lane === "closed"));
  const onDay = (day: string) => shown.filter((r) => r.event.date === day);
  const setupOn = (day: string) => shown.filter((r) => r.event.setupDate && r.event.setupDate !== r.event.date && r.event.setupDate === day);
  // One line per supplier a day — two orders from one shop are one truck at the door.
  const deliveriesOn = (day: string) => {
    const by = new Map<string, boolean>();
    for (const r of shown) {
      if ((r.event.setupDate ?? r.event.date) !== day || r.lane === "closed") continue;
      for (const d of r.event.deliveries ?? []) by.set(d.supplier, (by.get(d.supplier) ?? false) || d.answered);
    }
    return [...by].map(([supplier, answered]) => ({ supplier, answered }));
  };
  const inRange = new Set(days);
  const collisions = runway.collisions.filter((c) => c.eventIds.some((id) => {
    const r = runway.rows.find((x) => x.event.id === id);
    return r && inRange.has(r.event.date);
  }));

  return (
    <div className="overflow-hidden rounded-md border border-border bg-surface">
      <div className="grid grid-cols-7 border-b border-border text-xs font-semibold text-muted">
        {WEEK_DAYS.map((d) => (
          <div key={d} className="px-2.5 py-2">
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((day, i) => {
          const events = onDay(day);
          const setups = setupOn(day);
          const deliveries = layers.deliveries ? deliveriesOn(day) : [];
          const out = new Set([...events, ...setups].filter((r) => r.lane !== "closed").flatMap((r) => (r.event.crew ?? []).map((c) => c.id)));
          const working = [...events, ...setups].some((r) => r.lane === "production");
          const isToday = day === today;
          return (
            <div key={day} className={"flex min-h-[128px] flex-col gap-1 border-border-soft p-1.5 " + (i % 7 !== 6 ? "border-e " : "") + (i < 7 ? "border-b " : "") + (day < today ? "bg-inset/60" : "")}>
              <div className="flex items-center gap-1.5 px-1 text-xs">
                <span className={"nums font-bold " + (isToday ? "rounded-pill bg-accent px-1.5 text-canvas" : "text-ink-soft")}>{dm(day)}</span>
                {isToday && <span className="font-semibold text-accent">היום</span>}
              </div>
              {deliveries.map((d, k) => (
                <Line key={`d${k}`} icon={<Package className="h-3 w-3" strokeWidth={2} />} muted={!d.answered}>
                  {d.supplier}
                  {!d.answered && " · ממתין"}
                </Line>
              ))}
              {setups.map((r) => (
                <Line key={`s${r.event.id}`} icon={<Warehouse className="h-3 w-3" strokeWidth={2} />}>
                  הקמה ל{r.event.clientName}
                  {r.event.setupDay?.arrivalTime && ` · ${r.event.setupDay.arrivalTime}`}
                </Line>
              ))}
              {events.map((r) => (
                <EventCell key={r.event.id} row={r} selected={selectedId === r.event.id} onOpen={() => onOpen(r.event.id)} />
              ))}
              {layers.crew && working && runway.teamSize ? (
                <span className={"nums mt-auto px-1 text-[11px] font-semibold " + (out.size === 0 ? "text-alert-ink" : "text-muted")}>
                  צוות {out.size} מתוך {runway.teamSize}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
      {collisions.map((c) => (
        <p key={c.eventIds.join()} className="flex items-center gap-2 border-t border-border-soft bg-alert-tint px-4 py-2 text-[13px] font-semibold text-alert-ink" role="note">
          <TriangleAlert className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden />
          {c.message}
        </p>
      ))}
    </div>
  );
}

function Line({ icon, muted, children }: { icon: ReactNode; muted?: boolean; children: ReactNode }) {
  return (
    <span className={"flex items-center gap-1 truncate rounded-[6px] bg-bg px-1.5 py-0.5 text-[11px] " + (muted ? "text-muted" : "text-ink-soft")}>
      <span className="shrink-0">{icon}</span>
      <span className="truncate">{children}</span>
    </span>
  );
}

function EventCell({ row: r, selected, onOpen }: { row: RunwayRow; selected: boolean; onOpen: () => void }) {
  const e = r.event;
  const closed = r.lane === "closed";
  const pending = r.lane === "proposal";
  const late = r.checkpoints.filter((c) => c.late);
  const times = [e.setupDay?.arrivalTime && `הקמה ${e.setupDay.arrivalTime}`, e.time && `אירוע ${e.time}`].filter(Boolean).join(" · ");
  return (
    <button
      type="button"
      onClick={onOpen}
      className={
        "flex flex-col gap-0.5 rounded-sm border px-2 py-1.5 text-start text-[12px] transition-colors " +
        (selected ? "border-accent bg-accent-tint" : closed ? "border-border bg-inset text-muted" : pending ? "border-dashed border-accent-line bg-surface" : "border-accent-line bg-accent-tint/50 hover:bg-accent-tint")
      }
    >
      <span className={"truncate font-bold " + (closed ? "text-muted" : "text-ink")}>{e.clientName}</span>
      {closed ? (
        <span className="text-[11px]">התקיים</span>
      ) : pending ? (
        <span className="text-[11px] text-muted">ממתין לאישור</span>
      ) : (
        <>
          {times && <span className="nums truncate text-[11px] text-ink-soft">{times}</span>}
          {e.crew?.length ? (
            <span className="flex items-center gap-1 truncate text-[11px] text-ink-soft">
              <Truck className="h-3 w-3 shrink-0" strokeWidth={2} />
              {e.crew.map((c) => c.name).join(", ")}
            </span>
          ) : (
            <span className="flex items-center gap-1 text-[11px] font-semibold text-alert-ink">
              <TriangleAlert className="h-3 w-3 shrink-0" strokeWidth={2.25} />
              אין צוות
            </span>
          )}
          {late.length > 0 && (
            <span className="flex flex-wrap gap-1">
              {late.map((c) => (
                <span key={c.id} className="inline-flex items-center gap-0.5 rounded-[5px] bg-alert-tint px-1 text-[10px] font-semibold text-alert-ink">
                  <TriangleAlert className="h-2.5 w-2.5" strokeWidth={2.25} />
                  {c.label}
                </span>
              ))}
            </span>
          )}
        </>
      )}
    </button>
  );
}

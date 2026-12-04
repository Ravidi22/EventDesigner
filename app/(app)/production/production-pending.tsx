"use client";

import { useState, type ReactNode } from "react";
import { BellRing, CalendarDays, ChevronLeft, ChevronRight, List, Phone, Plus, Send, TriangleAlert, Truck, User, Users } from "lucide-react";
import { LANE_LABEL, type LaneId, type Runway } from "@/lib/production/runway";
import { CHASE_KIND_LABEL, type ChaseItem, type ChaseKind } from "@/lib/production/chase";
import { Button } from "@/components/button";
import { ControlBar, FilterChip } from "@/components/control-bar";
import { IconButton } from "@/components/icon-button";
import { Menu, type MenuItem } from "@/components/menu";
import { PAGE_GUTTER } from "@/components/page-gutter";
import { SearchInput } from "@/components/search-input";
import { SkeletonText } from "@/components/skeleton";
import { RunwayRowSkeleton } from "./runway-row";

// /production's bar, its "who to chase" card and its pending view (2026-12-03, the user's
// "Production" board 1a/1b). The bar is the shared ControlBar: the search (and, in the week view,
// the two weeks and their arrows) at the start, "…" and אירוע חדש at the end; under the hairline the
// lanes as chips — plus "דורשים טיפול", which counts across every lane — or, in the week view, the
// layers; at the far end the count and the list | week toggle.

/** What the list is currently showing. The four lanes, plus the one cross-lane view. */
export type FilterId = LaneId | "attention";
export type ProductionView = "list" | "week";

const LANES: LaneId[] = ["production", "proposal", "early", "closed"];

export function ProductionBar({
  view,
  onView,
  filter,
  onFilter,
  counts,
  needsAttention,
  query,
  onQuery,
  shown,
  menu,
  onNew,
  week,
  layers,
}: {
  view: ProductionView;
  onView: (v: ProductionView) => void;
  filter: FilterId | null;
  onFilter: (next: FilterId) => void;
  counts?: Runway["counts"];
  needsAttention?: number;
  query: string;
  onQuery: (q: string) => void;
  /** How many rows the list shows; absent while pending. */
  shown?: number;
  menu?: MenuItem[];
  onNew?: () => void;
  /** The week view's range control. */
  week?: { label: string; onPrev: () => void; onNext: () => void; onToday: () => void };
  /** The week view's layer chips. */
  layers?: ReactNode;
}) {
  return (
    <ControlBar
      className="shrink-0"
      start={
        <>
          {view === "week" && week && (
            <div className="flex shrink-0 items-center gap-0.5">
              {/* → is the earlier fortnight in an RTL app. */}
              <IconButton label="השבועיים הקודמים" onClick={week.onPrev}>
                <ChevronRight className="h-4 w-4" strokeWidth={2} />
              </IconButton>
              <span className="nums min-w-[11rem] whitespace-nowrap text-center text-[15px] font-bold text-ink">{week.label}</span>
              <IconButton label="השבועיים הבאים" onClick={week.onNext}>
                <ChevronLeft className="h-4 w-4" strokeWidth={2} />
              </IconButton>
              <Button size="sm" variant="outline" onClick={week.onToday} className="ms-1">
                היום
              </Button>
            </div>
          )}
          <SearchInput className="min-w-48 max-w-80 flex-[1_1_224px]" value={query} onChange={onQuery} placeholder="חיפוש לפי לקוח או אזור…" aria-label="חיפוש אירועים ברשימת ההפקה" />
        </>
      }
      end={
        <>
          {menu && <Menu label="עוד פעולות" items={menu} />}
          <Button size="sm" icon={<Plus className="h-3.5 w-3.5" strokeWidth={2.5} />} onClick={onNew} disabled={!onNew}>
            אירוע חדש
          </Button>
        </>
      }
      chips={
        view === "week" && layers ? (
          layers
        ) : (
          <>
            {LANES.map((id) => (
              <FilterChip key={id} active={filter === id} count={counts?.[id]} onClick={() => onFilter(id)}>
                {LANE_LABEL[id]}
              </FilterChip>
            ))}
            <span className="mx-1 h-5 w-px bg-border" aria-hidden />
            <FilterChip active={filter === "attention"} count={needsAttention} onClick={() => onFilter("attention")}>
              {!!needsAttention && <TriangleAlert className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />}
              דורשים טיפול
            </FilterChip>
          </>
        )
      }
      info={
        <>
          <span className="nums shrink-0 text-sm text-muted" aria-live="polite">
            {shown === undefined ? <SkeletonText width="4rem" /> : `${shown} אירועים`}
          </span>
          <div role="group" aria-label="תצוגה" className="flex shrink-0 gap-1 rounded-pill bg-bg p-1">
            {(
              [
                { id: "list", label: "רשימה", Icon: List },
                { id: "week", label: "שבועיים", Icon: CalendarDays },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                title={label}
                aria-label={label}
                aria-pressed={view === id}
                onClick={() => onView(id)}
                className={"flex rounded-pill p-1.5 transition-colors " + (view === id ? "bg-surface text-accent-hover shadow-floating" : "text-ink-soft hover:text-accent-hover")}
              >
                <Icon className="h-4 w-4" strokeWidth={2} />
              </button>
            ))}
          </div>
        </>
      }
    />
  );
}

const KIND_ICON = { client: User, supplier: Truck, crew: Users } as const;
const SHOWN = 4;

/** למי לחזור היום — the alerts, sorted by person (lib/production/chase.ts). Silent when nobody is
 *  waiting. `act` reaches the person: a call, a reminder, the order, the crew dialog. */
export function ChaseCard({ items, action }: { items: ChaseItem[]; action: (item: ChaseItem) => ReactNode }) {
  const [kind, setKind] = useState<ChaseKind | "all">("all");
  const [all, setAll] = useState(false);
  if (items.length === 0) return null;
  const count = (k: ChaseKind) => items.filter((i) => i.kind === k).length;
  const shown = items.filter((i) => kind === "all" || i.kind === kind);
  const list = all ? shown : shown.slice(0, SHOWN);
  return (
    <section className="mb-4 shrink-0 rounded-md border border-border bg-surface" aria-label="למי לחזור היום">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 pb-2 pt-3">
        <h2 className="text-[15px] font-bold text-ink">למי לחזור היום</h2>
        <span className="nums text-xs font-semibold text-muted">{items.length}</span>
        <div className="ms-auto flex flex-wrap gap-1">
          {(["all", "client", "supplier", "crew"] as const).map((k) => {
            const n = k === "all" ? undefined : count(k);
            if (n === 0) return null;
            return (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
                className={"rounded-pill px-3 py-1 text-xs font-semibold transition-colors " + (kind === k ? "bg-accent-wash text-accent-deep" : "text-muted hover:text-accent-hover")}
              >
                {k === "all" ? "הכול" : `${k === "client" ? "לקוחות" : k === "supplier" ? "ספקים" : "צוות"} ${n}`}
              </button>
            );
          })}
        </div>
      </div>
      <ul>
        {list.map((i) => {
          const Icon = KIND_ICON[i.kind];
          return (
            <li key={i.key} className="grid grid-cols-[72px_minmax(0,1fr)_auto_auto] items-center gap-3 border-t border-border-soft px-4 py-2 text-sm">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
                <Icon className="h-3.5 w-3.5" strokeWidth={2} />
                {CHASE_KIND_LABEL[i.kind]}
              </span>
              <span className="min-w-0 truncate">
                <b className="text-ink">{i.who}</b> <span className="text-ink-soft">· {i.what}</span>
              </span>
              <span className={"nums inline-flex items-center gap-1 whitespace-nowrap rounded-pill px-2.5 py-[3px] text-xs font-semibold " + (i.late ? "bg-alert-tint text-alert-ink" : "bg-warn-tint text-warn-ink")}>
                {i.late && <TriangleAlert className="h-[11px] w-[11px]" strokeWidth={2.25} />}
                {i.age}
              </span>
              <span className="flex justify-end">{action(i)}</span>
            </li>
          );
        })}
      </ul>
      {shown.length > SHOWN && (
        <button type="button" onClick={() => setAll((v) => !v)} className="w-full border-t border-border-soft px-4 py-2 text-start text-[13px] font-semibold text-accent hover:text-accent-hover">
          {all ? "פחות" : `עוד ${shown.length - SHOWN}`}
        </button>
      )}
    </section>
  );
}

/** The verb on a chase line, drawn as the board draws it — a quiet text button with its glyph. */
export const CHASE_VERB = {
  call: { label: "התקשרות", Icon: Phone },
  remind: { label: "תזכורת", Icon: BellRing },
  send: { label: "שליחה", Icon: Send },
  crew: { label: "בחירת צוות", Icon: Users },
} as const;
export const CHASE_VERB_CLASS = "inline-flex h-[30px] items-center gap-1.5 whitespace-nowrap rounded-pill px-3 text-[13px] font-bold text-ink-soft transition-colors hover:bg-accent-tint hover:text-accent";

/** One month heading and four row skeletons, in the list's own frame — the region the rows fill. */
export function ProductionSkeletonRegion() {
  return (
    <section aria-hidden>
      <h2 className="flex items-baseline gap-2 py-2 text-caption font-bold">
        <span>
          <SkeletonText width="6rem" />
        </span>
      </h2>
      <ul className="flex flex-col gap-2.5 pb-4">
        {Array.from({ length: 4 }, (_, i) => (
          <RunwayRowSkeleton key={i} />
        ))}
      </ul>
    </section>
  );
}

const noop = () => {};

/** /production's `loading.tsx`: inert, because it lives for one round trip (spec DECIDE 1). */
export function ProductionPending() {
  return (
    <div className={`flex h-full flex-col ${PAGE_GUTTER}`} inert aria-busy="true">
      <ProductionBar view="list" onView={noop} filter={null} onFilter={noop} query="" onQuery={noop} />
      <div className="min-h-0 flex-1 overflow-hidden">
        <ProductionSkeletonRegion />
      </div>
      <span className="sr-only">טוען את ההפקה…</span>
    </div>
  );
}

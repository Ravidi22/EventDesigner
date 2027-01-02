"use client";
// The tables as cards (EVE-213, spec §4.2), in number order: what a phone gets in place of a plan too
// small to press, and anyone may choose. A card takes guests the way its table on the plan does.
import { useMemo } from "react";
import type { Guest } from "@/lib/seating/types";
import { unitOf, type SeatingUnit } from "@/lib/seating/units";
import { useIsOver, type OverUnit } from "./use-seat-drag";

const SHOWN = 4;
const NOBODY: readonly Guest[] = [];

/** `n/seats` in the plan's own inks: over in alert, full in success. */
function Places({ people, seats }: { people: number; seats: number }) {
  return (
    <span dir="ltr" className={`nums shrink-0 text-[13px] font-semibold ${people > seats ? "text-alert-ink" : people > 0 && people === seats ? "text-success-ink" : "text-ink-soft"}`}>
      {people}/{seats}
    </span>
  );
}

export function UnitCards({
  units,
  guests,
  index,
  seated,
  over,
  choosing,
  onUnit,
}: {
  units: readonly SeatingUnit[];
  guests: readonly Guest[];
  index: ReadonlyMap<string, SeatingUnit>;
  seated: ReadonlyMap<string, number>;
  over: OverUnit;
  choosing: boolean;
  onUnit: (unit: SeatingUnit) => void;
}) {
  const at = useMemo(() => {
    const out = new Map<string, Guest[]>();
    for (const g of guests) {
      const u = unitOf(g.seatAt, index);
      if (!u || u === "orphan") continue;
      const list = out.get(u.id);
      if (list) list.push(g);
      else out.set(u.id, [g]);
    }
    return out;
  }, [guests, index]);
  return (
    <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-2 overflow-y-auto p-3">
      {units.map((u) => (
        <UnitCard key={u.id} unit={u} here={at.get(u.id) ?? NOBODY} people={seated.get(u.id) ?? 0} over={over} choosing={choosing} onUnit={onUnit} />
      ))}
    </div>
  );
}

function UnitCard({ unit, here, people, over, choosing, onUnit }: { unit: SeatingUnit; here: readonly Guest[]; people: number; over: OverUnit; choosing: boolean; onUnit: (unit: SeatingUnit) => void }) {
  const hot = useIsOver(over, unit.id);
  return (
    <button
      type="button"
      data-seat-unit={unit.id}
      onClick={() => onUnit(unit)}
      className={`flex min-h-[4.5rem] flex-col gap-1 rounded-md border p-3 text-start transition-colors ${hot ? "border-accent bg-accent-wash" : choosing ? "border-dashed border-accent hover:bg-accent-wash" : "border-border hover:bg-tray"}`}
    >
      <span className="flex w-full items-baseline justify-between gap-2">
        <span className="truncate text-sm font-bold text-ink">{unit.label}</span>
        <Places people={people} seats={unit.seats} />
      </span>
      {here.slice(0, SHOWN).map((g) => (
        <span key={g.id} className="w-full truncate text-[13px] text-ink-soft">
          <bdi>{g.name}</bdi>
          {g.count > 1 && <span className="nums"> ×{g.count}</span>}
        </span>
      ))}
      {here.length > SHOWN && <span className="nums text-xs text-muted">ועוד {here.length - SHOWN}</span>}
      {here.length === 0 && <span className="text-[13px] text-muted">פנוי</span>}
    </button>
  );
}

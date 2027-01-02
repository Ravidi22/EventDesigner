"use client";
// One table, opened by a press on it (EVE-213; 2027-01-02): who sits at it, and the place to seat more. A
// name is looked for among the guests, those with no table first, and a press on it seats it here; a name
// nobody has becomes a new guest at this table. The window stays open, so a table is filled in one go.
import { useMemo, useRef, useState } from "react";
import { Armchair, ArrowLeftRight, Plus, UserMinus, UserPlus } from "lucide-react";
import { Button } from "@/components/button";
import { IconButton } from "@/components/icon-button";
import { ModalStatus } from "@/components/modal-frame";
import { SearchInput } from "@/components/search-input";
import { SPECIAL_MEAL_LABEL } from "@/lib/hosting/types";
import { parseGuestList, type ParsedParty } from "@/lib/seating/parse";
import { foldName } from "@/lib/seating/sort";
import type { Guest, GuestGroup } from "@/lib/seating/types";
import { unitOf, type SeatingUnit } from "@/lib/seating/units";
import { guestFinder, Hint, PhoneLink } from "./fields";
import { SeatingDialog } from "./seating-dialog";

const SHOWN = 40;

export type NewParty = Pick<ParsedParty, "name" | "count" | "phone" | "meal">;

export function UnitDialog({
  unit,
  guests,
  groups,
  index,
  people,
  canEdit,
  error,
  onSeat,
  onAdd,
  onEdit,
  onMove,
  onUnseat,
  onClose,
}: {
  unit: SeatingUnit;
  /** The whole list. */
  guests: readonly Guest[];
  groups: readonly GuestGroup[];
  index: ReadonlyMap<string, SeatingUnit>;
  people: number;
  canEdit: boolean;
  /** The last write here failed, in words. */
  error?: string | null;
  onSeat: (guest: Guest) => void;
  /** A guest the list does not have, at this table. */
  onAdd: (party: NewParty) => void;
  onEdit: (guest: Guest) => void;
  /** Choose another table for this one. */
  onMove: (guest: Guest) => void;
  onUnseat: (ids: string[]) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const field = useRef<HTMLDivElement>(null);
  const here = useMemo(() => guests.filter((g) => index.get(g.seatAt ?? "") === unit), [guests, index, unit]);
  const groupName = useMemo(() => new Map(groups.map((g) => [g.id, g.name])), [groups]);
  const typed = query.trim();

  // Who can come: with no table first. Somebody seated elsewhere is offered only once their name is typed.
  const found = useMemo(() => {
    const fits = guestFinder(typed);
    const waiting: { guest: Guest; from: string | null }[] = [];
    const seated: { guest: Guest; from: string | null }[] = [];
    for (const guest of guests) {
      if (!fits(guest)) continue;
      const at = unitOf(guest.seatAt, index);
      if (at === unit) continue;
      if (at === null || at === "orphan") waiting.push({ guest, from: null });
      else if (typed) seated.push({ guest, from: at.label });
    }
    return [...waiting, ...seated];
  }, [guests, index, typed, unit]);
  // "דני לוי 2" is a name and a count, as it is in a pasted list.
  const fresh = useMemo<NewParty | null>(() => {
    if (!typed) return null;
    const { rows } = parseGuestList(typed.replace(/[,:\n\t]/g, " "));
    const party = rows.length === 1 ? rows[0] : null;
    return party && !guests.some((g) => foldName(g.name) === foldName(party.name)) ? party : null;
  }, [typed, guests]);

  const done = () => {
    setQuery("");
    field.current?.querySelector("input")?.focus();
  };
  const seat = (guest: Guest) => {
    onSeat(guest);
    done();
  };
  const add = (party: NewParty) => {
    onAdd(party);
    done();
  };
  const free = unit.seats - people;
  const off = unit.kind === "bench" ? "מהבנקט" : "מהשולחן";

  return (
    <SeatingDialog
      icon={Armchair}
      title={unit.label}
      facts={`${people} מתוך ${unit.seats} מקומות${free > 0 ? ` · ${free === 1 ? "מקום אחד פנוי" : `${free} פנויים`}` : ""}`}
      onClose={onClose}
      footer={
        <>
          {canEdit && here.length > 0 && (
            <Button size="sm" variant="ghost" className="me-auto" onClick={() => onUnseat(here.map((g) => g.id))} icon={<UserMinus className="h-4 w-4" strokeWidth={1.75} />}>
              {unit.kind === "bench" ? "פינוי הבנקט" : "פינוי השולחן"}
            </Button>
          )}
          {error && <ModalStatus tone="alert">{error}</ModalStatus>}
          <Button size="sm" onClick={onClose}>
            {canEdit ? "סיום" : "סגירה"}
          </Button>
        </>
      }
    >
      {free < 0 && <p className="text-[13px] font-semibold text-alert-ink">יושבים כאן {-free} יותר ממספר המקומות</p>}
      {here.length === 0 ? (
        <p className="text-sm text-ink-soft">עוד לא יושב כאן אף אחד.</p>
      ) : (
        <ul aria-label={`יושבים ב${unit.label}`} className="flex flex-col">
          {here.map((g) => (
            <li key={g.id} className="flex min-h-11 items-center gap-2 border-b border-border py-1 text-sm last:border-0">
              <span className="flex min-w-0 flex-1 flex-col items-start">
                <span className="flex max-w-full items-center gap-1.5">
                  {canEdit ? (
                    <button type="button" onClick={() => onEdit(g)} className="min-w-0 truncate py-0.5 font-medium text-ink hover:text-accent-hover" aria-label={`עריכת ${g.name}`}>
                      <bdi>{g.name}</bdi>
                    </button>
                  ) : (
                    <bdi className="min-w-0 truncate font-medium text-ink">{g.name}</bdi>
                  )}
                  {g.count > 1 && <span className="nums shrink-0 text-[13px] text-ink-soft">×{g.count}</span>}
                  {g.meal && <Hint tone="plain">{SPECIAL_MEAL_LABEL[g.meal]}</Hint>}
                </span>
                <PhoneLink phone={g.phone} name={g.name} />
              </span>
              {canEdit && (
                <span className="flex shrink-0">
                  <IconButton size="md" label={`מעבר של ${g.name} לשולחן אחר`} onClick={() => onMove(g)}>
                    <ArrowLeftRight className="h-4 w-4" strokeWidth={1.75} />
                  </IconButton>
                  <IconButton size="md" label={`הסרה של ${g.name} ${off}`} onClick={() => onUnseat([g.id])}>
                    <UserMinus className="h-4 w-4" strokeWidth={1.75} />
                  </IconButton>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <section aria-label="הוספה לשולחן" className="flex flex-col gap-1.5 rounded-md bg-inset p-3">
          <h3 className="text-sm font-bold text-ink">{unit.kind === "bench" ? "הוספה לבנקט" : "הוספה לשולחן"}</h3>
          <div ref={field}>
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="שם מהרשימה, או אורח חדש"
              aria-label="שם מהרשימה, או אורח חדש"
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                // The name as typed, if somebody has it; else the one that is left; else a new guest.
                const key = foldName(typed);
                const hit = typed ? (found.find((f) => foldName(f.guest.name) === key) ?? (fresh && found.length !== 1 ? undefined : found[0])) : undefined;
                if (hit) seat(hit.guest);
                else if (fresh) add(fresh);
              }}
            />
          </div>
          <ul aria-label="אפשר להושיב כאן" className="scroll-slim -mx-1.5 flex h-56 flex-col overflow-y-auto">
            {found.slice(0, SHOWN).map(({ guest, from }) => (
              <li key={guest.id}>
                <button type="button" onClick={() => seat(guest)} className="flex min-h-11 w-full items-center gap-2 rounded-md px-1.5 text-start text-sm transition-colors hover:bg-tray">
                  <Plus className="h-4 w-4 shrink-0 text-accent" strokeWidth={2} aria-hidden />
                  <bdi className="min-w-0 truncate font-medium text-ink">{guest.name}</bdi>
                  {guest.count > 1 && <span className="nums shrink-0 text-[13px] text-ink-soft">×{guest.count}</span>}
                  <span className="ms-auto max-w-[45%] shrink-0 truncate text-xs text-muted">{from ? `עכשיו ב${from}` : guest.groupId ? groupName.get(guest.groupId) : ""}</span>
                </button>
              </li>
            ))}
            {fresh && (
              <li>
                <button type="button" onClick={() => add(fresh)} className="flex min-h-11 w-full items-center gap-2 rounded-md px-1.5 text-start text-sm font-semibold text-accent transition-colors hover:bg-tray">
                  <UserPlus className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
                  <span className="min-w-0 truncate">
                    אורח חדש: <bdi>{fresh.name}</bdi>
                    {fresh.count > 1 && <span className="nums"> ×{fresh.count}</span>}
                  </span>
                </button>
              </li>
            )}
            {found.length === 0 && !fresh && <li className="px-1.5 py-2 text-[13px] text-muted">{typed ? "השם הזה כבר כאן" : "לכל מי שברשימה יש שולחן. אפשר לכתוב שם כדי להעביר לכאן, או להוסיף אורח חדש."}</li>}
            {found.length > SHOWN && <li className="nums px-1.5 py-2 text-xs text-muted">ועוד {found.length - SHOWN}. אפשר לכתוב שם כדי למצוא.</li>}
          </ul>
          <p className="text-[13px] text-muted">לאורח חדש כותבים שם וכמות, למשל: דני לוי 2</p>
        </section>
      )}
    </SeatingDialog>
  );
}

"use client";
// The guest list (EVE-213, spec §4.2): the categories in the couple's order, each with its parties. A
// party is one row: its name as written, how many, and its table. What is ticked is the screen's
// (./seating-screen.tsx), so the plan beside it can seat it.
import { memo, useCallback, useMemo, useState, type ReactNode } from "react";
import { Armchair, ChevronDown, FolderInput, FolderPen, MessageSquareText, Pencil, Split, Trash2, UserMinus, UserPlus } from "lucide-react";
import { Menu, type MenuItem } from "@/components/menu";
import { SearchInput } from "@/components/search-input";
import { Select } from "@/components/select";
import { Tooltip } from "@/components/tooltip";
import { SPECIAL_MEAL_LABEL } from "@/lib/hosting/types";
import { asksHowMany, foldName } from "@/lib/seating/sort";
import { people, sideName, type Guest, type GuestGroup } from "@/lib/seating/types";
import { unitOf, type SeatingUnit } from "@/lib/seating/units";
import type { SeatingList } from "@/lib/seating/view";
import { guestFinder, Hint, PhoneLink, Tick } from "./fields";

export type ListFilter = "all" | "waiting" | "side-1" | "side-2" | "shared";

export interface GuestActions {
  /** Choose a table for these. */
  seat: (ids: string[]) => void;
  /** A press that may become carrying it onto a table. */
  carry: (e: React.PointerEvent, g: Guest) => void;
  carryGroup: (e: React.PointerEvent, name: string, guests: readonly Guest[]) => void;
  edit: (g: Guest) => void;
  /** A new guest, in this category. */
  add: (group: GuestGroup) => void;
  /** Open the table somebody sits at. */
  open: (unit: SeatingUnit) => void;
  split: (g: Guest) => void;
  unseat: (ids: string[]) => void;
  remove: (ids: string[]) => void;
  move: (ids: string[]) => void;
  editGroup: (g: GuestGroup) => void;
  removeGroup: (g: GuestGroup) => void;
  orderGroup: (g: GuestGroup, by: -1 | 1) => void;
}

interface Section {
  id: string;
  group: GuestGroup | null;
  guests: Guest[];
}

export const GuestList = memo(function GuestList({
  list,
  index,
  canEdit,
  selected,
  onSelect,
  actions,
  footer,
}: {
  list: SeatingList;
  index: ReadonlyMap<string, SeatingUnit>;
  canEdit: boolean;
  selected: ReadonlySet<string>;
  /** Tick or untick these. */
  onSelect: (ids: readonly string[], on: boolean) => void;
  actions: GuestActions;
  /** What the ticked parties can be told to do. */
  footer?: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ListFilter>("all");
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());

  const sections = useMemo<Section[]>(() => {
    const byGroup = new Map<string, Guest[]>();
    const side = new Map(list.groups.map((g) => [g.id, g.side]));
    const finds = guestFinder(query);
    const shown = (g: Guest) => {
      if (!finds(g)) return false;
      const at = g.groupId ? (side.get(g.groupId) ?? null) : null;
      if (filter === "waiting") {
        const unit = unitOf(g.seatAt, index);
        return unit === null || unit === "orphan";
      }
      if (filter === "side-1") return at === 1;
      if (filter === "side-2") return at === 2;
      if (filter === "shared") return at === null;
      return true;
    };
    for (const g of list.guests) {
      if (!shown(g)) continue;
      const key = g.groupId && side.has(g.groupId) ? g.groupId : "none";
      const at = byGroup.get(key);
      if (at) at.push(g);
      else byGroup.set(key, [g]);
    }
    const filtered = filter !== "all" || !!query.trim();
    return [...list.groups.map((group) => ({ id: group.id, group, guests: byGroup.get(group.id) ?? [] })), { id: "none", group: null, guests: byGroup.get("none") ?? [] }].filter(
      (s) => s.guests.length > 0 || (s.group !== null && !filtered),
    );
  }, [list, index, query, filter]);

  const twice = useMemo(() => {
    const times = new Map<string, number>();
    for (const g of list.guests) times.set(foldName(g.name), (times.get(foldName(g.name)) ?? 0) + 1);
    return new Set(list.guests.filter((g) => (times.get(foldName(g.name)) ?? 0) > 1).map((g) => g.id));
  }, [list.guests]);

  const toggleSection = (id: string) =>
    setClosed((cur) => {
      const next = new Set(cur);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <section aria-label="רשימת האורחים" className="flex min-h-0 flex-col rounded-lg bg-surface shadow-card">
      <div className="flex shrink-0 items-center gap-2 p-3">
        <SearchInput value={query} onChange={setQuery} placeholder="חיפוש אורח" aria-label="חיפוש אורח, לפי שם או טלפון" className="min-w-0 flex-1" />
        <Select
          aria-label="מה להציג"
          className="w-36 shrink-0"
          value={filter}
          onChange={(v) => setFilter(v as ListFilter)}
          options={[
            { value: "all", label: "כולם" },
            { value: "waiting", label: "ללא שולחן" },
            { value: "side-1", label: sideName(list.sideLabels, 1) },
            { value: "side-2", label: sideName(list.sideLabels, 2) },
            { value: "shared", label: "משותף" },
          ]}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-3">
        {sections.length === 0 && <p className="px-4 py-10 text-center text-sm text-muted">{query.trim() ? "לא נמצא אורח כזה" : "אין אורחים להצגה"}</p>}
        {sections.map((s) => (
          <SectionBlock key={s.id} section={s} list={list} index={index} twice={twice} canEdit={canEdit} open={!closed.has(s.id)} onToggle={() => toggleSection(s.id)} selected={selected} onSelect={onSelect} actions={actions} />
        ))}
      </div>
      {footer}
    </section>
  );
});

function SectionBlock({
  section,
  list,
  index,
  twice,
  canEdit,
  open,
  onToggle,
  selected,
  onSelect,
  actions,
}: {
  section: Section;
  list: SeatingList;
  index: ReadonlyMap<string, SeatingUnit>;
  twice: ReadonlySet<string>;
  canEdit: boolean;
  open: boolean;
  onToggle: () => void;
  selected: ReadonlySet<string>;
  onSelect: (ids: readonly string[], on: boolean) => void;
  actions: GuestActions;
}) {
  const { group, guests } = section;
  const name = group?.name ?? "ללא קבוצה";
  const ids = guests.map((g) => g.id);
  const on = ids.filter((id) => selected.has(id)).length;
  const seated = guests.reduce((n, g) => {
    const u = unitOf(g.seatAt, index);
    return u && u !== "orphan" ? n + g.count : n;
  }, 0);
  const at = group ? list.groups.findIndex((g) => g.id === group.id) : -1;
  const items: MenuItem[] = group
    ? [
        { label: "הוספת אורח לקבוצה", icon: UserPlus, onSelect: () => actions.add(group) },
        { label: "עריכת הקבוצה", icon: FolderPen, onSelect: () => actions.editGroup(group) },
        ...(at > 0 ? [{ label: "למעלה", onSelect: () => actions.orderGroup(group, -1) }] : []),
        ...(at < list.groups.length - 1 ? [{ label: "למטה", onSelect: () => actions.orderGroup(group, 1) }] : []),
        { label: "מחיקת הקבוצה", icon: Trash2, danger: true, separated: true, onSelect: () => actions.removeGroup(group) },
      ]
    : [];
  return (
    <section aria-label={name} className="mb-1">
      <header className="sticky top-0 z-10 flex items-center gap-1 rounded-md bg-inset pe-1.5 text-[13px]">
        {canEdit && ids.length > 0 ? <Tick on={on === ids.length} some={on > 0} label={`לסמן את כל ${name}`} onToggle={() => onSelect(ids, on !== ids.length)} /> : <span className="w-3" />}
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          onPointerDown={canEdit ? (e) => actions.carryGroup(e, name, guests) : undefined}
          className="flex min-h-11 select-none min-w-0 flex-1 items-center gap-2 text-start">
          <span className="min-w-0 truncate font-bold text-ink">
            <bdi>{name}</bdi>
          </span>
          {group?.side && <Hint tone="plain">{sideName(list.sideLabels, group.side)}</Hint>}
          <span className="nums ms-auto shrink-0 text-xs text-muted">
            {people(guests)}
            {seated > 0 && ` · ${seated} משובצים`}
          </span>
          <ChevronDown className={`h-4 w-4 shrink-0 text-muted transition-transform ${open ? "" : "rotate-90"}`} strokeWidth={1.75} />
        </button>
        {canEdit && items.length > 0 && <Menu label={`אפשרויות לקבוצה ${name}`} items={items} fixed />}
      </header>
      {open && (
        <ul>
          {guests.map((g) => (
            <GuestRow key={g.id} guest={g} unit={unitOf(g.seatAt, index)} twice={twice.has(g.id)} canEdit={canEdit} on={selected.has(g.id)} onSelect={onSelect} actions={actions} />
          ))}
          {guests.length === 0 && <li className="px-4 py-2.5 text-[13px] text-muted">אין עדיין אורחים בקבוצה</li>}
        </ul>
      )}
    </section>
  );
}

const GuestRow = memo(function GuestRow({
  guest,
  unit,
  twice,
  canEdit,
  on,
  onSelect,
  actions,
}: {
  guest: Guest;
  unit: SeatingUnit | "orphan" | null;
  twice: boolean;
  canEdit: boolean;
  on: boolean;
  onSelect: (ids: readonly string[], on: boolean) => void;
  actions: GuestActions;
}) {
  const where = unit === "orphan" ? "שולחן שהוסר" : unit ? unit.label : "ללא שולחן";
  const whereClass = `nums shrink-0 text-[13px] ${unit === "orphan" ? "font-semibold text-alert-ink" : unit ? "font-semibold text-ink" : "text-muted"}`;
  const toggle = useCallback(() => onSelect([guest.id], !on), [onSelect, guest.id, on]);
  const items: MenuItem[] = [
    { label: guest.seatAt ? "מעבר לשולחן אחר" : "שיבוץ לשולחן", icon: Armchair, onSelect: () => actions.seat([guest.id]) },
    { label: "עריכה", icon: Pencil, onSelect: () => actions.edit(guest) },
    ...(guest.count > 1 ? [{ label: "פיצול לשתי רשומות", icon: Split, onSelect: () => actions.split(guest) }] : []),
    { label: "העברה לקבוצה", icon: FolderInput, onSelect: () => actions.move([guest.id]) },
    ...(guest.seatAt ? [{ label: "הסרה מהשולחן", icon: UserMinus, onSelect: () => actions.unseat([guest.id]) }] : []),
    { label: "מחיקה", icon: Trash2, danger: true, separated: true, onSelect: () => actions.remove([guest.id]) },
  ];
  // An off-screen row is not drawn (a list runs to 2000). Such a box also CLIPS what is placed over it, so
  // a row being pointed at, or with its menu open, is an ordinary one: its menu and tooltip hang outside it.
  return (
    <li
      onPointerDown={canEdit ? (e) => !(e.target as Element).closest("button:not([data-carry]), a") && actions.carry(e, guest) : undefined}
      className={`flex min-h-11 items-center gap-1 rounded-md pe-1.5 text-sm transition-colors [contain-intrinsic-size:auto_44px] [content-visibility:auto] has-[[aria-expanded=true]]:[content-visibility:visible] hover:[content-visibility:visible] focus-within:[content-visibility:visible] ${canEdit ? "md:cursor-grab md:select-none" : ""} ${on ? "bg-accent-wash" : "hover:bg-tray"}`}
    >
      {canEdit ? <Tick on={on} label={`לסמן את ${guest.name}`} onToggle={toggle} /> : <span className="w-3" />}
      <span className="flex min-w-0 flex-1 flex-col items-start">
       <span className="flex max-w-full items-center gap-1.5">
        {/* A press opens the guest; carried, it goes to a table (the click after a drag is swallowed). */}
        {canEdit ? (
          <button type="button" data-carry onClick={() => actions.edit(guest)} className="min-w-0 truncate py-0.5 text-start font-medium text-ink hover:text-accent-hover md:cursor-[inherit]" aria-label={`עריכת ${guest.name}`}>
            <bdi>{guest.name}</bdi>
          </button>
        ) : (
          <bdi className="truncate font-medium text-ink">{guest.name}</bdi>
        )}
        {guest.count > 1 && <span className="nums shrink-0 text-[13px] text-ink-soft">×{guest.count}</span>}
        {canEdit && asksHowMany(guest) && (
          <button type="button" onClick={() => actions.edit(guest)} aria-label={`כמה אנשים ברשומה ${guest.name}?`}>
            <Hint>כמה?</Hint>
          </button>
        )}
        {canEdit && twice && <Hint>כפול?</Hint>}
        {guest.meal && <Hint tone="plain">{SPECIAL_MEAL_LABEL[guest.meal]}</Hint>}
        {guest.note && (
          <Tooltip label={guest.note}>
            <span className="shrink-0 text-muted" role="img" aria-label={`הערה: ${guest.note}`} tabIndex={0}>
              <MessageSquareText className="h-3.5 w-3.5" strokeWidth={1.75} />
            </span>
          </Tooltip>
        )}
       </span>
       <PhoneLink phone={guest.phone} name={guest.name} />
      </span>
      {canEdit ? (
        <button type="button" onClick={() => (unit && unit !== "orphan" ? actions.open(unit) : actions.seat([guest.id]))} aria-label={`${guest.name}: ${where}. ${unit && unit !== "orphan" ? "פתיחת השולחן" : "שיבוץ לשולחן"}`} className={`${whereClass} min-h-9 rounded-md px-1.5 hover:bg-inset hover:text-accent-hover`}>
          {where}
        </button>
      ) : (
        <span className={whereClass}>{where}</span>
      )}
      {canEdit && <Menu label={`אפשרויות ל${guest.name}`} items={items} fixed />}
    </li>
  );
});

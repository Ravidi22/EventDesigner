"use client";
// The seating of one event (EVE-213, spec §4.2, §4.3): one screen for the studio (/seating), the client
// (the הושבה tab of their event) and the linked hall (/bookings/<id>/seating). What each may do comes
// with the view (`side`, `mayWrite`, `canManage`); the server asks again on every write.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Armchair, ClipboardPaste, FileSpreadsheet, FolderInput, FolderPlus, Lock, LockOpen, Printer, Send, Trash2, UserMinus, UserPlus, UsersRound, X } from "lucide-react";
import { Button } from "@/components/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { EmptyState } from "@/components/empty-state";
import { IconButton } from "@/components/icon-button";
import { Menu, type MenuItem } from "@/components/menu";
import { Segmented } from "@/components/segmented";
import { StatusChip } from "@/components/status-chip";
import {
  addGroup,
  addGuest,
  applyGuestCount,
  clearGuestList,
  deleteGroup,
  deleteGuests,
  exportGuestsCsv,
  importGuests,
  lockSeating,
  moveGuests,
  reorderGroups,
  saveGroup,
  saveGuest,
  seatGuests,
  sendSeating,
  setSideLabels,
  splitGuest,
  unlockSeating,
} from "@/lib/seating/actions";
import { formatEventDate } from "@/lib/events/types";
import { dropContacts } from "@/lib/seating/contacts";
import { CONTACTS_NOTE } from "@/lib/seating/parse";
import { foldText } from "@/lib/seating/sort";
import { fitParties, inListOrder, seatedByUnit, unitOf, unitsInOrder, type SeatingUnit } from "@/lib/seating/units";
import { people, type Guest, type GuestGroup } from "@/lib/seating/types";
import type { SeatingList, SeatingPlan, SeatingView } from "@/lib/seating/view";
import { isTypingTarget, keyIsDialogs } from "@/lib/keyboard";
import { saveFile } from "@/lib/ui/save-file";
import { usePhone } from "@/lib/ui/use-phone";
import { guestsText, partiesText, toGuestsText, unitsText } from "./fields";
import { ClearDialog, GroupDialog, GuestDialog, MoveDialog, SidesDialog, SplitDialog } from "./guest-dialogs";
import { GuestList, type GuestActions } from "./guest-list";
import { ImportDialog, PasteBox } from "./import-dialog";
import { PrintDialog } from "./print-dialog";
import { SeatPlan } from "./seat-plan";
import { UnitCards, UnitDialog } from "./unit-cards";
import { useSeatDrag } from "./use-seat-drag";
import { useSeating } from "./use-seating";

type Open =
  | { kind: "import"; text?: string }
  | { kind: "guest"; guest: Guest | null }
  | { kind: "split"; guest: Guest }
  | { kind: "group"; group: GuestGroup | null }
  | { kind: "move"; ids: string[] }
  | { kind: "remove"; ids: string[] }
  | { kind: "removeGroup"; group: GuestGroup }
  | { kind: "sides" }
  | { kind: "lock" }
  | { kind: "clear" }
  | { kind: "print" };

type GuestFacts = Pick<Guest, "name" | "count" | "groupId" | "meal" | "note">;

const EMPTY: ReadonlySet<string> = new Set();
const uid = () => crypto.randomUUID();
const guestsOf = (list: SeatingList, change: (g: Guest) => Guest): SeatingList => ({ ...list, guests: list.guests.map(change) });

/** Whom an import left out because the list has them, by name: the first few, and how many more. */
/** What came of "סיימנו". The studio and the hall are told apart, and one may fail alone. */
function sentWords({ told, hall }: { told: boolean; hall?: "told" | "lately" | "failed" }): string {
  const studio = told ? "נשלח. אפשר להמשיך לערוך עד שהסטודיו ינעל" : "הסטודיו כבר קיבל הודעה בדקות האחרונות. השינויים מופיעים אצלו ברשימה.";
  if (hall === "failed") return `${told ? "נשלח לסטודיו" : "הסטודיו כבר קיבל הודעה בדקות האחרונות"}, אבל ההודעה לאולם לא נשלחה. כדאי ללחוץ שוב על השליחה`;
  return !told && hall === "told" ? `${studio} האולם קיבל הודעה עכשיו.` : studio;
}

function skippedNames(rows: readonly { id?: string; name: string }[], skipped: readonly string[], already: number): string {
  const ids = new Set(skipped);
  const names = rows.flatMap((r) => (r.id && ids.has(r.id) ? r.name : [])).slice(0, 5);
  if (names.length === 0) return partiesText(already);
  return `${names.join(", ")}${already > names.length ? ` ועוד ${already - names.length}` : ""}`;
}

export function SeatingScreen({ initial, plan: initialPlan }: { initial: SeatingView; plan: SeatingPlan | null }) {
  const s = useSeating(initial, initialPlan);
  const { view, canEdit, units, index, totals, write, reload } = s;
  const { eventId, list, event, side } = view;
  const [selected, setSelected] = useState<ReadonlySet<string>>(EMPTY);
  const [open, setOpen] = useState<Open | null>(null);
  const [pasted, setPasted] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const close = useCallback(() => setOpen(null), []);
  const sheet = useRef<{ revision: number; file: File } | null>(null);

  // What is ticked and still on the list: another phone may have deleted some.
  const picked = useMemo(() => list.guests.filter((g) => selected.has(g.id)), [list.guests, selected]);
  const onSelect = useCallback(
    (ids: readonly string[], on: boolean) =>
      setSelected((cur) => {
        const next = new Set(cur);
        for (const id of ids) {
          if (on) next.add(id);
          else next.delete(id);
        }
        return next;
      }),
    [],
  );

  const unseat = useCallback(
    (ids: string[]) => {
      const off = new Set(ids);
      void write((l) => guestsOf(l, (g) => (off.has(g.id) ? { ...g, seatAt: null } : g)), () => seatGuests(eventId, ids, null));
    },
    [write, eventId],
  );
  // ── onto a table ──
  /** Guests picked, their table not yet: the next unit pressed takes them. */
  const [choosing, setChoosing] = useState<string[] | null>(null);
  const [unitId, setUnitId] = useState<string | null>(null);
  const phone = usePhone();
  const [pane, setPane] = useState<"list" | "tables">("list");
  const [look, setLook] = useState<"plan" | "cards" | null>(null);
  const seat = async (ids: readonly string[], unit: SeatingUnit) => {
    const wanted = new Set(ids);
    const parties = inListOrder(list.guests, list.groups).filter((g) => wanted.has(g.id));
    const from = new Map(parties.map((g) => [g.id, g.seatAt]));
    setChoosing(null);
    if (parties.length === 0) return;
    // Drawn as the server will answer: the same rule over the same list. The answer decides all the same:
    // somebody else may have taken a chair since this list was read.
    const others = seatedByUnit(list.guests.filter((g) => !wanted.has(g.id)), index).get(unit.id) ?? 0;
    const going = new Set(fitParties(parties, unit.seats, others).fit.map((g) => g.id));
    setNotice(null);
    const answer = await write(
      going.size ? (l) => guestsOf(l, (g) => (going.has(g.id) ? { ...g, seatAt: unit.ref } : g)) : null,
      () => seatGuests(eventId, [...ids], unit.ref),
      (l, { seated, left }) => guestsOf(l, (g) => (seated.includes(g.id) ? { ...g, seatAt: unit.ref } : left.includes(g.id) ? { ...g, seatAt: from.get(g.id) ?? null } : g)),
    );
    if (!answer) return;
    const left = parties.filter((g) => answer.left.includes(g.id));
    setSelected((cur) => new Set([...[...cur].filter((id) => !wanted.has(id)), ...left.map((g) => g.id)]));
    if (left.length === 0) return;
    // Never overfilled in silence: what did not fit stays picked, and the next table takes it.
    setChoosing(left.map((g) => g.id));
    const all = people(parties);
    const stay = people(left);
    setNotice(stay === all ? `אין ב${unit.label} מקום לאף אחד מהם. לבחור שולחן אחר` : `נכנסו ${all - stay} מתוך ${all}. לבחור שולחן לשאר`);
  };
  // Escape lets go of a choice, unless a dialog or a field has the key.
  useEffect(() => {
    if (!choosing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || keyIsDialogs(e) || isTypingTarget()) return;
      setChoosing(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choosing]);
  const { start: startDrag, ghost: dragGhost, over: dragOver, carrying } = useSeatDrag((ids, id) => {
    const unit = units.find((u) => u.id === id);
    if (unit) void seat(ids, unit);
  });
  const tables = useMemo(() => unitsInOrder(units, s.seated), [units, s.seated]);
  const pressUnit = useRef<(unit: SeatingUnit) => void>(() => {});
  useEffect(() => {
    pressUnit.current = (unit) => {
      if (canEdit && choosing) void seat(choosing, unit);
      else setUnitId(unit.id);
    };
  });
  const onUnit = useCallback((unit: SeatingUnit) => pressUnit.current(unit), []);
  // What is ticked, read by a press without making every row a new one.
  const ticked = useRef<Guest[]>(picked);
  useEffect(() => {
    ticked.current = picked;
  });

  const actions = useMemo<GuestActions>(
    () => ({
      seat: (ids) => {
        setChoosing(ids);
        setPane("tables");
      },
      carry: (e, guest) => {
        // One of the ticked carries them all.
        const all = ticked.current.some((g) => g.id === guest.id) ? ticked.current : [guest];
        startDrag(e, all.map((g) => g.id), all.length === 1 ? guest.name : guestsText(people(all)));
      },
      carryGroup: (e, name, guests) => {
        // A category carries those with no table yet; once all of them have one, all of them.
        const waiting = guests.filter((g) => !g.seatAt || unitOf(g.seatAt, index) === "orphan");
        const all = waiting.length ? waiting : guests;
        startDrag(e, all.map((g) => g.id), `${name} · ${guestsText(people(all))}`);
      },
      edit: (guest) => setOpen({ kind: "guest", guest }),
      split: (guest) => setOpen({ kind: "split", guest }),
      unseat,
      remove: (ids) => setOpen({ kind: "remove", ids }),
      move: (ids) => setOpen({ kind: "move", ids }),
      editGroup: (group) => setOpen({ kind: "group", group }),
      removeGroup: (group) => setOpen({ kind: "removeGroup", group }),
      orderGroup: (group, by) => {
        const ids = list.groups.map((g) => g.id);
        const at = ids.indexOf(group.id);
        const to = at + by;
        if (at < 0 || to < 0 || to >= ids.length) return;
        [ids[at], ids[to]] = [ids[to], ids[at]];
        const rank = new Map(ids.map((id, i) => [id, i]));
        void write(
          (l) => {
            const groups = [...l.groups].sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
            return { ...l, groups, guests: inListOrder(l.guests, groups) };
          },
          () => reorderGroups(eventId, ids),
        );
      },
    }),
    [unseat, list.groups, write, eventId, index, startDrag],
  );

  const footer = useMemo(
    () =>
      canEdit && picked.length > 0 ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-border px-3 py-2.5">
          <span className="nums text-[13px] font-semibold text-ink">
            <span className="max-md:hidden">סומנו {partiesText(picked.length)} · </span>
            {guestsText(people(picked))}
          </span>
          <Button size="sm" className="ms-auto" onClick={() => actions.seat(picked.map((g) => g.id))} icon={<Armchair className="h-4 w-4" strokeWidth={1.75} />}>
            שיבוץ לשולחן
          </Button>
          {/* One line on a phone, where a second one took two guests' room: the rarer actions in a menu. */}
          <span className="flex items-center gap-1 md:hidden">
            <Menu
              label="עוד פעולות על המסומנים"
              fixed
              items={[
                { label: "העברה לקבוצה", icon: FolderInput, onSelect: () => setOpen({ kind: "move", ids: picked.map((g) => g.id) }) },
                ...(picked.some((g) => g.seatAt) ? [{ label: "הסרה מהשולחן", icon: UserMinus, onSelect: () => unseat(picked.map((g) => g.id)) }] : []),
                { label: "מחיקה", icon: Trash2, danger: true, separated: true, onSelect: () => setOpen({ kind: "remove", ids: picked.map((g) => g.id) }) },
              ]}
            />
            <IconButton size="md" label="ביטול הסימון" onClick={() => setSelected(EMPTY)}>
              <X className="h-[18px] w-[18px]" strokeWidth={1.6} />
            </IconButton>
          </span>
          <span className="flex items-center gap-1 max-md:hidden">
            <IconButton size="md" label="העברה לקבוצה" onClick={() => setOpen({ kind: "move", ids: picked.map((g) => g.id) })}>
              <FolderInput className="h-[18px] w-[18px]" strokeWidth={1.6} />
            </IconButton>
            {picked.some((g) => g.seatAt) && (
              <IconButton size="md" label="הסרה מהשולחן" onClick={() => unseat(picked.map((g) => g.id))}>
                <UserMinus className="h-[18px] w-[18px]" strokeWidth={1.6} />
              </IconButton>
            )}
            <IconButton size="md" label="מחיקה" onClick={() => setOpen({ kind: "remove", ids: picked.map((g) => g.id) })}>
              <Trash2 className="h-[18px] w-[18px]" strokeWidth={1.6} />
            </IconButton>
            <IconButton size="md" label="ביטול הסימון" onClick={() => setSelected(EMPTY)}>
              <X className="h-[18px] w-[18px]" strokeWidth={1.6} />
            </IconButton>
          </span>
        </div>
      ) : null,
    [canEdit, picked, actions, unseat],
  );

  // What the server will store, so the screen never shows a number that was not kept.
  const kept = (text: string) => {
    const { text: out, found } = dropContacts(text);
    if (found) setNotice(CONTACTS_NOTE);
    return out;
  };
  const saveParty = (guest: Guest | null, typed: GuestFacts) => {
    const facts = { ...typed, name: kept(typed.name), note: kept(typed.note) };
    const id = guest?.id ?? uid();
    // Only what was changed: the rest may have been corrected on another screen since this one opened.
    const change = guest ? (Object.fromEntries(Object.entries(facts).filter(([k, v]) => v !== guest[k as keyof GuestFacts])) as Partial<GuestFacts>) : null;
    if (change && Object.keys(change).length === 0) return;
    void write(
      (l) => (guest ? guestsOf(l, (g) => (g.id === id ? { ...g, ...change } : g)) : { ...l, guests: [...l.guests, { id, seatAt: null, position: Math.max(-1, ...l.guests.map((g) => g.position)) + 1, ...facts }] }),
      () => (change ? saveGuest(eventId, id, change) : addGuest(eventId, { id, ...facts })),
    );
  };
  const act = async <T extends object>(run: () => Promise<{ error: string } | T>, done?: string | ((answer: T) => string)) => {
    setBusy(true);
    setNotice(null);
    try {
      const answer = await run();
      setNotice("error" in answer ? String(answer.error) : typeof done === "function" ? done(answer as T) : (done ?? null));
      return !("error" in answer);
    } catch {
      setNotice("הפעולה לא הושלמה. כדאי לבדוק את החיבור ולנסות שוב");
      return false;
    } finally {
      setBusy(false);
    }
  };
  /** A fetch that fails here is the poll's to repeat: what was asked for did happen. */
  const refetch = () => reload().catch(() => {});
  const setLock = (locked: boolean) =>
    void act(async () => {
      const answer = await (locked ? lockSeating(eventId) : unlockSeating(eventId));
      await refetch();
      return answer;
    });
  // An installed iPhone app shares the file, and only straight from a press: a sheet that came too late is
  // kept for the next one.
  const download = () =>
    void act(async () => {
      const held = sheet.current?.revision === list.revision ? sheet.current.file : null;
      const file = held ?? new File([await exportGuestsCsv(eventId)], `רשימת אורחים - ${event.title || "אירוע"}.csv`, { type: "text/csv;charset=utf-8" });
      const blocked = (await saveFile(file)) === "blocked";
      sheet.current = blocked ? { revision: list.revision, file } : null;
      return blocked ? { error: "הקובץ מוכן. כדי לשמור אותו, לבחור שוב בייצוא לאקסל" } : {};
    });

  const dialogs = (
    <>
      {open?.kind === "import" && (
        <ImportDialog
          initialText={open.text}
          guests={list.guests}
          groups={list.groups}
          sideLabels={list.sideLabels}
          onClose={close}
          onImport={async (rows) => {
            try {
              const answer = await importGuests(eventId, rows);
              await refetch();
              if ("error" in answer) return answer.error;
              setPasted("");
              const said = [answer.added ? `נוספו ${partiesText(answer.added)}` : "", answer.updated ? `עודכנו ${partiesText(answer.updated)}` : "", answer.already ? `כבר ברשימה ולא נוספו: ${skippedNames(rows, answer.skipped, answer.already)}` : "", answer.sidesLost.length ? `לאירוע יש שני צדדים, ולכן ${answer.sidesLost.join(", ")} נכנסו כמשותף` : ""];
              setNotice(said.filter(Boolean).join(" · "));
              return null;
            } catch {
              // It may have landed all the same: the list says, and sending it again adds nothing twice.
              await refetch();
              return "לא ידוע אם הרשימה נשמרה. כדאי לבדוק את החיבור ולנסות שוב";
            }
          }}
        />
      )}
      {open?.kind === "guest" && <GuestDialog guest={open.guest} groups={list.groups} onClose={close} onSave={(facts) => saveParty(open.guest, facts)} />}
      {open?.kind === "split" && (
        <SplitDialog
          guest={open.guest}
          onClose={close}
          onSplit={(take, typed) => {
            const name = kept(typed);
            const { guest } = open;
            const id = uid();
            void write(
              (l) => ({ ...l, guests: l.guests.flatMap((g) => (g.id === guest.id ? [{ ...g, count: g.count - take }, { ...g, id, name, count: take, seatAt: null }] : [g])) }),
              () => splitGuest(eventId, guest.id, take, id, name),
            );
          }}
        />
      )}
      {open?.kind === "group" && (
        <GroupDialog
          group={open.group}
          labels={list.sideLabels}
          taken={(name) => list.groups.some((g) => g.id !== open.group?.id && foldText(g.name) === foldText(name))}
          onClose={close}
          onSave={(typed, at) => {
            const { group } = open;
            const name = kept(typed);
            const id = group?.id ?? uid();
            void write(
              (l) => ({ ...l, groups: open.group ? l.groups.map((g) => (g.id === id ? { ...g, name, side: at } : g)) : [...l.groups, { id, name, side: at, position: l.groups.length }] }),
              () => (group ? saveGroup(eventId, id, { ...(name === group.name ? {} : { name }), ...(at === group.side ? {} : { side: at }) }) : addGroup(eventId, { id, name, side: at })),
            );
          }}
        />
      )}
      {open?.kind === "move" && (
        <MoveDialog
          groups={list.groups}
          count={open.ids.length}
          onClose={close}
          onMove={(groupId) => {
            const moving = new Set(open.ids);
            void write((l) => guestsOf(l, (g) => (moving.has(g.id) ? { ...g, groupId } : g)), () => moveGuests(eventId, open.ids, groupId));
            setSelected(EMPTY);
          }}
        />
      )}
      {open?.kind === "sides" && <SidesDialog labels={list.sideLabels} eventType={event.eventType} onClose={close} onSave={(typed) => {
        const labels = typed.map(kept);
        void write((l) => ({ ...l, sideLabels: labels }), () => setSideLabels(eventId, labels));
      }} />}
      {open?.kind === "clear" && (
        <ClearDialog
          total={totals.people}
          locked={!!list.lockedAt}
          onClose={close}
          onClear={async () => {
            try {
              const answer = await clearGuestList(eventId, totals.people);
              await refetch();
              setSelected(EMPTY);
              return "error" in answer ? answer.error : null;
            } catch {
              return "הרשימה לא נמחקה";
            }
          }}
        />
      )}
      <ConfirmDialog
        open={open?.kind === "remove"}
        title={open?.kind === "remove" && open.ids.length > 1 ? `למחוק ${open.ids.length} רשומות מהרשימה?` : "למחוק את הרשומה מהרשימה?"}
        facts={open?.kind === "remove" ? guestsText(people(list.guests.filter((g) => open.ids.includes(g.id)))) : undefined}
        confirmLabel="מחיקה"
        confirmIcon={Trash2}
        icon={Trash2}
        onClose={close}
        onConfirm={() => {
          if (open?.kind === "remove") {
            const gone = new Set(open.ids);
            void write((l) => ({ ...l, guests: l.guests.filter((g) => !gone.has(g.id)) }), () => deleteGuests(eventId, [...gone]));
            onSelect(open.ids, false);
          }
          close();
        }}
      />
      <ConfirmDialog
        open={open?.kind === "removeGroup"}
        title={open?.kind === "removeGroup" ? `למחוק את הקבוצה ${open.group.name}?` : ""}
        body="האורחים שבה נשארים ברשימה ובשולחנות שלהם, בלי קבוצה."
        confirmLabel="מחיקת הקבוצה"
        confirmIcon={Trash2}
        icon={Trash2}
        onClose={close}
        onConfirm={() => {
          if (open?.kind === "removeGroup") {
            const { id } = open.group;
            void write((l) => ({ ...l, groups: l.groups.filter((g) => g.id !== id), guests: l.guests.map((g) => (g.groupId === id ? { ...g, groupId: null } : g)) }), () => deleteGroup(eventId, id));
          }
          close();
        }}
      />
      <ConfirmDialog
        open={open?.kind === "lock"}
        title="לנעול את ההושבה?"
        body="הלקוחות יוכלו לצפות ולהדפיס, אבל לא לשנות. אפשר לפתוח שוב בכל רגע."
        confirmLabel="נעילה"
        confirmIcon={Lock}
        icon={Lock}
        tone="neutral"
        onClose={close}
        onConfirm={() => {
          close();
          setLock(true);
        }}
      />
    </>
  );

  const said = s.error ?? notice;
  const status = said && (
    <p role="status" className={`flex items-center gap-2 rounded-md bg-surface px-3 py-2 text-[13px] shadow-card ${s.error ? "text-alert-ink" : "text-ink"}`}>
      <span className="min-w-0 flex-1">{said}</span>
      <IconButton
        label="סגירה"
        onClick={() => {
          s.clearError();
          setNotice(null);
        }}
      >
        <X className="h-4 w-4" strokeWidth={1.75} />
      </IconButton>
    </p>
  );

  if (s.closed) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center rounded-lg bg-surface px-5 py-10 shadow-card">
        <EmptyState icon={Lock} title="אין יותר גישה לרשימה הזאת" body="ההרשאה לאירוע השתנתה. מי ששיתף אותו יכול לפתוח אותה שוב." />
      </div>
    );
  }

  if (list.guests.length === 0 && list.groups.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        {status}
        <div className="flex flex-1 flex-col items-center justify-center rounded-lg bg-surface px-5 py-10 shadow-card">
          {canEdit ? (
            <div className="flex w-full max-w-xl flex-col gap-5">
              <header>
                <h2 className="text-lg font-bold text-ink">עוד אין רשימת אורחים</h2>
                <p className="mt-1 text-sm text-ink-soft">מדביקים את הרשימה כמו שהיא. לפני השמירה רואים מה הובן ממנה, ואפשר לתקן.</p>
              </header>
              <PasteBox value={pasted} onChange={setPasted} />
              <div className="flex flex-wrap items-center gap-2">
                <Button disabled={!pasted.trim()} onClick={() => setOpen({ kind: "import", text: pasted })}>
                  לבדיקת הרשימה
                </Button>
                <Button variant="ghost" onClick={() => setOpen({ kind: "guest", guest: null })} icon={<UserPlus className="h-4 w-4" strokeWidth={1.75} />}>
                  הוספת אורח
                </Button>
              </div>
            </div>
          ) : (
            <EmptyState icon={Armchair} title="עוד אין רשימת אורחים" body={side === "venue" ? "הרשימה תופיע כאן כשהסטודיו או הלקוחות יכניסו אותה." : "הרשימה תופיע כאן כשתתווסף."} />
          )}
        </div>
        {dialogs}
      </div>
    );
  }

  const more: MenuItem[] = [
    ...(canEdit && phone ? [{ label: "הדבקת רשימה", icon: ClipboardPaste, onSelect: () => setOpen({ kind: "import" }) }] : []),
    ...(canEdit ? [{ label: "קבוצה חדשה", icon: FolderPlus, onSelect: () => setOpen({ kind: "group", group: null }) }, { label: "שמות הצדדים", icon: UsersRound, onSelect: () => setOpen({ kind: "sides" }) }] : []),
    { label: "הדפסה", icon: Printer, separated: canEdit, onSelect: () => setOpen({ kind: "print" }) },
    { label: "ייצוא לאקסל", icon: FileSpreadsheet, onSelect: download },
    ...(canEdit ? [{ label: "מחיקת רשימת האורחים", icon: Trash2, danger: true, separated: true, onSelect: () => setOpen({ kind: "clear" }) }] : []),
  ];
  const shown = look ?? (phone ? "cards" : "plan");
  const unit = unitId ? units.find((u) => u.id === unitId) : undefined;
  const gap = view.canManage && totals.people !== event.guests;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="md:hidden">
        <Segmented
          label="מה להציג"
          hideLabel
          value={pane}
          onChange={setPane}
          options={[
            ["list", "רשימה"],
            ["tables", "שולחנות"],
          ]}
        />
      </div>
      {/* On a phone: the totals with the menu beside them, and the actions in one line under them.
          They are the list's, so the tables have the screen to themselves. */}
      <header className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-surface px-4 py-3 shadow-card max-md:gap-x-2 ${pane === "list" ? "" : "max-md:hidden"}`}>
        <p className="nums max-md:-order-2 max-md:basis-[calc(100%-3rem)] text-[15px] font-bold text-ink">
          {guestsText(totals.people)}
          <span className="font-medium text-ink-soft">
            {" · "}
            {totals.seated} משובצים{totals.waiting > 0 && ` · ${totals.waiting} ללא שולחן`}
          </span>
        </p>
        {list.lockedAt && (
          <StatusChip icon={<Lock className="h-3.5 w-3.5" strokeWidth={2} />}>{side === "client" ? "ההושבה ננעלה על ידי הסטודיו" : "ההושבה נעולה ללקוחות"}</StatusChip>
        )}
        {event.finalClosed && !list.lockedAt && <span className="text-[13px] text-muted">האולם סגר מספר סופי</span>}
        <div className="ms-auto flex flex-wrap items-center gap-2 max-md:contents">
          {canEdit && (
            <>
              <Button size="sm" variant="outline" onClick={() => setOpen({ kind: "guest", guest: null })} icon={<UserPlus className="h-4 w-4" strokeWidth={1.75} />}>
                הוספת אורח
              </Button>
              <Button size="sm" variant="outline" className="max-md:hidden" onClick={() => setOpen({ kind: "import" })} icon={<ClipboardPaste className="h-4 w-4" strokeWidth={1.75} />}>
                הדבקת רשימה
              </Button>
            </>
          )}
          {canEdit && side === "client" && (
            <Button size="sm" disabled={busy} onClick={() => void act(() => sendSeating(eventId), (a) => ("ok" in a ? sentWords(a) : ""))} icon={<Send className="h-4 w-4" strokeWidth={1.75} />}>
              סיימנו - לשלוח לסטודיו
            </Button>
          )}
          {view.canManage && (
            <Button size="sm" disabled={busy} variant={list.lockedAt ? "outline" : "primary"} onClick={() => (list.lockedAt ? setLock(false) : setOpen({ kind: "lock" }))} icon={list.lockedAt ? <LockOpen className="h-4 w-4" strokeWidth={1.75} /> : <Lock className="h-4 w-4" strokeWidth={1.75} />}>
              {list.lockedAt ? "ביטול הנעילה" : "נעילת ההושבה"}
            </Button>
          )}
          <span className="max-md:-order-1">
            <Menu label="עוד פעולות ברשימה" items={more} />
          </span>
        </div>
        {gap && (
          <p className="nums w-full text-[13px] text-ink-soft">
            באירוע רשומים {guestsText(event.guests)}{event.linked ? " (המספר מגיע מהאולם)." : ". "}
            {!event.linked && (
              <button
                type="button"
                disabled={busy}
                className="font-bold text-accent hover:text-accent-hover"
                onClick={() =>
                  void act(async () => {
                    const answer = await applyGuestCount(eventId);
                    if (!("error" in answer)) s.setGuestTotal(answer.guests);
                    return answer;
                  })
                }
              >
                עדכון מספר המוזמנים באירוע ל־{totals.people}
              </button>
            )}
          </p>
        )}
      </header>
      {status}
      <div className="flex min-h-0 flex-1 gap-3">
        <div className={`flex min-h-0 min-w-0 flex-1 flex-col md:max-w-[24rem] [&>section]:flex-1 ${pane === "list" ? "" : "max-md:hidden"}`}>
          <GuestList
            list={list}
            index={index}
            canEdit={canEdit}
            selected={selected}
            onSelect={onSelect}
            actions={actions}
            footer={footer}
          />
        </div>
        <section aria-label="השולחנות" className={`flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-lg bg-surface shadow-card ${pane === "tables" ? "" : "max-md:hidden"}`}>
          <header className="flex min-h-[3.25rem] shrink-0 flex-wrap items-center gap-2 border-b border-border px-3 py-2">
            {canEdit && choosing ? (
              <>
                <p className="nums text-sm font-bold text-ink">לבחור שולחן {toGuestsText(people(list.guests.filter((g) => choosing.includes(g.id))))}</p>
                <Button size="sm" variant="ghost" onClick={() => setChoosing(null)}>
                  ביטול
                </Button>
              </>
            ) : (
              <p className="nums text-sm font-semibold text-ink-soft">{unitsText(tables)}</p>
            )}
            <div className="ms-auto w-44">
              <Segmented
                label="איך להציג את השולחנות"
                hideLabel
                value={shown}
                onChange={setLook}
                options={[
                  ["plan", "תוכנית"],
                  ["cards", "כרטיסים"],
                ]}
              />
            </div>
          </header>
          {tables.length === 0 ? (
            <EmptyState icon={Armchair} title="עוד אין שולחנות בסקיצה" body="אפשר לעבוד על הרשימה, ולשבץ כשהשולחנות יעלו על התוכנית." />
          ) : shown === "cards" ? (
            <UnitCards units={tables} guests={list.guests} index={index} seated={s.seated} over={dragOver} choosing={canEdit && !!choosing} onUnit={onUnit} />
          ) : (
            // The canvas measures the box it is mounted in, so it waits until that box is on screen.
            phone !== undefined && (!phone || pane === "tables") && s.plan && (
              <div className="phone-canvas relative min-h-0 flex-1">
                <div className="relative h-full">
                  <SeatPlan phone={phone} plan={s.plan} units={tables} seated={s.seated} over={dragOver} choosing={canEdit && !!choosing} onUnit={onUnit} />
                </div>
              </div>
            )
          )}
        </section>
      </div>
      {carrying && (
        <div ref={dragGhost} aria-hidden className="nums pointer-events-none fixed left-0 top-0 z-50 max-w-60 truncate rounded-full bg-cta px-3 py-1.5 text-[13px] font-bold text-on-cta shadow-lifted">
          {carrying.text}
        </div>
      )}
      {unit && (
        <UnitDialog
          key={unit.id}
          unit={unit}
          guests={list.guests.filter((g) => index.get(g.seatAt ?? "") === unit)}
          people={s.seated.get(unit.id) ?? 0}
          canEdit={canEdit}
          onUnseat={unseat}
          onClose={() => setUnitId(null)}
        />
      )}
      {open?.kind === "print" && <PrintDialog list={list} plan={s.plan} units={units} seated={s.seated} title={event.title} date={event.date ? formatEventDate(event.date) : ""} day={event.date || undefined} onClose={close} />}
      {dialogs}
    </div>
  );
}
